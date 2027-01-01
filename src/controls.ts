import * as THREE from 'three';
import { EYE_HEIGHT, RUN_SPEED, WALK_RADIUS, WALK_SPEED } from './config';
import { gap, pushOut, type Block } from './world/room';
import type { Circle } from './world/world';

export interface View {
  name: string;
  from: THREE.Vector3Tuple;
  to: THREE.Vector3Tuple;
}

/** The camera looks over the right shoulder, this far back at first. */
const BEHIND = 3.4;
const FARTHEST = 6.5;
const SHOULDER = 0.62;
/** Radians turned for each pixel the mouse moves. */
const MOUSE_TURN = 0.0021;
const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const ease = (t: number) => t * t * (3 - 2 * t);

export interface Ground {
  blocked: Circle[];
  walls: Block[];
  floorAt: (x: number, z: number) => number;
  indoors: (x: number, z: number) => boolean;
}

/**
 * Looking, walking and gliding between viewpoints.
 *
 * With a mouse, one click hides the cursor and the view then follows every
 * movement. Holding Alt brings the cursor out until it is let go, and Esc brings
 * it back for good. Browsers only allow capturing the mouse after a click.
 * Where it is refused, the view follows the visible cursor instead and keeps
 * turning while the cursor rests at an edge. Touch screens drag.
 */
export class Controls {
  /** Where the visitor's own avatar stands, and how fast it is walking. */
  readonly body = new THREE.Vector3();
  pace = 0;
  /** True while the camera tours the viewpoints without the avatar. */
  touring = false;
  /** True while the movie fills the display: keys and the mouse do nothing here. */
  away = false;
  /** Set while sitting down: nothing walks, and the first walking key calls `onStand`. */
  private seated = false;
  /** Inside a car the view is always from the seat. */
  private inside = false;
  onStand?: () => void;
  private back = BEHIND;
  private shown = BEHIND;
  /** Told whenever the mouse starts or stops steering the view. `brief` means it was a quick switch that needs no explaining. */
  onSteer?: (steering: boolean, brief: boolean) => void;
  /** After Alt, the mouse steers again only if this agrees. */
  mayReturn?: () => boolean;
  private steering = false;
  private brief = false;
  /** Alt is down and the cursor is out. */
  private lent = false;
  private follow = false;
  private readonly edge = new THREE.Vector2();
  yaw = 0;
  private pitch = 0;
  private zoom = 1;
  private readonly held = new Set<string>();
  /** Shift is down. */
  private hurry = false;
  private readonly stick = new THREE.Vector2();
  private readonly speed = new THREE.Vector2();
  private readonly touches = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private glide?: { from: THREE.Vector3; to: THREE.Vector3; a: THREE.Quaternion; b: THREE.Quaternion; t: number; time: number };

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly canvas: HTMLElement,
    stick: HTMLElement,
    private readonly ground: Ground,
    private readonly calm: boolean,
  ) {
    camera.rotation.order = 'YXZ';
    addEventListener('keydown', (e) => {
      if (this.away) return;
      this.hurry = e.shiftKey;
      if (e.key === 'Alt' && (this.steering || this.lent)) {
        // Otherwise the browser would jump to its own menu.
        e.preventDefault();
        if (this.steering) {
          this.release(true);
          this.lent = true;
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || (e.altKey && !this.lent) || !(e.code in KEYS)) return;
      // Walking goes on while Alt is held, without shortcuts such as Alt + Left.
      if (this.lent) e.preventDefault();
      this.held.add(e.code);
      this.moved();
    });
    addEventListener('keyup', (e) => {
      this.hurry = e.shiftKey;
      this.held.delete(e.code);
      if (e.key !== 'Alt' || !this.lent) return;
      e.preventDefault();
      this.lent = false;
      if (this.mayReturn?.() !== false) this.takeBack();
    });
    addEventListener('blur', () => {
      this.hurry = false;
      this.held.clear();
      // Alt + Tab: the cursor stays out until the next click.
      this.lent = false;
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') {
        if (!this.lent) this.steer();
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pinch = 0;
    });
    canvas.addEventListener('pointermove', (e) => {
      const last = this.touches.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touches.size === 2) {
        const [a, b] = [...this.touches.values()];
        const wide = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.zoomBy(wide / this.pinch);
        this.pinch = wide;
        return;
      }
      const k = ((camera.fov * Math.PI) / 180 / innerHeight) * 1.15;
      // Look the way the finger moves, the same as the mouse.
      this.look(-dx * k, -dy * k);
    });
    document.addEventListener('pointerlockchange', () => this.setSteering(document.pointerLockElement === canvas));
    document.addEventListener('mousemove', (e) => {
      if (!this.steering || this.glide) return;
      if (this.follow) {
        if (e.target !== canvas) {
          this.edge.set(0, 0);
          return;
        }
        const push = (v: number) => Math.sign(v) * Math.max(0, (Math.abs(v) - 0.8) / 0.2);
        this.edge.set(push((e.clientX / innerWidth) * 2 - 1), push((e.clientY / innerHeight) * 2 - 1));
      }
      // A few browsers report one huge jump as the cursor is captured.
      const jump = (v: number) => THREE.MathUtils.clamp(v, -160, 160);
      const k = (MOUSE_TURN * camera.fov) / 54;
      this.look(-jump(e.movementX) * k, -jump(e.movementY) * k);
    });
    document.addEventListener('mouseleave', () => this.edge.set(0, 0));
    const lift = (e: PointerEvent) => {
      this.touches.delete(e.pointerId);
      this.pinch = 0;
    };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomBy(Math.exp(-e.deltaY * 0.0011));
    }, { passive: false });

    const knob = stick.firstElementChild as HTMLElement;
    const push = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      const reach = r.width / 2 - 20;
      this.stick.set((e.clientX - r.left - r.width / 2) / reach, -(e.clientY - r.top - r.height / 2) / reach).clampLength(0, 1);
      knob.style.transform = `translate(${this.stick.x * reach}px, ${-this.stick.y * reach}px)`;
      this.moved();
    };
    const release = () => {
      this.stick.set(0, 0);
      knob.style.transform = '';
    };
    stick.addEventListener('pointerdown', (e) => {
      stick.setPointerCapture(e.pointerId);
      push(e);
    });
    stick.addEventListener('pointermove', (e) => stick.hasPointerCapture(e.pointerId) && push(e));
    stick.addEventListener('pointerup', release);
    stick.addEventListener('pointercancel', release);
  }

  /** Let the mouse steer. Must be called from a click or a key press. */
  async steer(brief = false) {
    if (this.away) return;
    if (this.steering && !this.follow) return;
    this.brief = brief;
    try {
      await this.canvas.requestPointerLock();
      this.follow = false;
    } catch (error) {
      // Right after Esc, browsers refuse for about a second: the next click works.
      if (error instanceof DOMException && error.name === 'SecurityError' && this.everSteered) return;
      this.follow = true;
      this.setSteering(true);
    }
  }

  /** True while the mouse turns the view. */
  get steers() {
    return this.steering;
  }

  /** Give the cursor back, for people who press Esc without a captured mouse. */
  release(brief = false) {
    this.lent = false;
    this.brief = brief;
    if (document.pointerLockElement) document.exitPointerLock();
    else if (this.steering) this.setSteering(false);
  }

  /** Alt was let go. A quick tap can end before the browser has finished letting the mouse out. */
  private takeBack() {
    if (document.pointerLockElement) document.addEventListener('pointerlockchange', () => void this.steer(true), { once: true });
    else void this.steer(true);
    // If the browser refuses, explain how to go on.
    setTimeout(() => !this.steering && !this.lent && this.mayReturn?.() !== false && this.onSteer?.(false, false), 600);
  }

  private everSteered = false;
  private setSteering(on: boolean) {
    this.steering = on;
    this.edge.set(0, 0);
    if (on) this.everSteered = true;
    else this.follow = false;
    this.onSteer?.(on, this.brief);
    this.brief = false;
  }

  goTo(view: View, seconds = 2.2) {
    const to = new THREE.Vector3(...view.from);
    const b = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(to, new THREE.Vector3(...view.to), new THREE.Vector3(0, 1, 0)));
    this.zoom = 1;
    if (this.calm || seconds === 0) {
      this.camera.position.copy(to);
      this.camera.quaternion.copy(b);
      this.glide = undefined;
      this.readAngles();
      return;
    }
    this.glide = { from: this.camera.position.clone(), to, a: this.camera.quaternion.clone(), b, t: 0, time: seconds };
  }

  private moved() {
    if (this.glide) {
      this.glide = undefined;
      this.readAngles();
    }
  }

  private look(dx: number, dy: number) {
    this.moved();
    this.yaw += dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy, -1.2, 1.35);
  }

  /** Zooming in first brings the camera to the avatar's eyes, then magnifies. */
  private zoomBy(k: number) {
    if (this.zoom > 1 || (k > 1 && this.back === 0)) this.zoom = THREE.MathUtils.clamp(this.zoom * k, 1, 3);
    else if (k > 1) this.back = this.back / k < 1.1 ? 0 : this.back / k;
    else this.back = Math.min(FARTHEST, Math.max(this.back, 1.1) / k);
  }
  get firstPerson() {
    return !this.touring && this.shown < 0.7;
  }

  /** Put the avatar somewhere, such as its place in the room. */
  stand(x: number, z: number, yaw: number) {
    this.body.set(x, this.ground.floorAt(x, z), z);
    this.yaw = yaw;
    this.speed.set(0, 0);
    this.seated = false;
  }

  /** Sit at a spot, looking along `yaw` at first. The view still turns freely. */
  sit(at: THREE.Vector3, yaw: number, inside: boolean) {
    this.inside = inside;
    this.body.copy(at);
    this.yaw = yaw;
    this.pitch = 0;
    this.speed.set(0, 0);
    this.held.clear();
    this.pace = 0;
    this.seated = true;
  }

  get tilt() {
    return this.pitch;
  }
  /** Look a certain way at once. */
  face(yaw: number, pitch: number) {
    this.glide = undefined;
    this.yaw = yaw;
    this.pitch = pitch;
  }

  private readAngles() {
    const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = e.y;
    this.pitch = e.x;
  }

  update(dt: number) {
    const { camera } = this;
    // Tall phone screens need a wider angle to fit the movie screen in.
    const base = camera.aspect < 1 ? 80 : 54;
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(base) / 2) / this.zoom));
    if (Math.abs(fov - camera.fov) > 0.01) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 14));
      camera.updateProjectionMatrix();
    }
    const g = this.glide;
    if (g) {
      g.t = Math.min(1, g.t + dt / g.time);
      const k = ease(g.t);
      camera.position.lerpVectors(g.from, g.to, k);
      camera.position.y += Math.sin(k * Math.PI) * Math.min(3, g.from.distanceTo(g.to) * 0.08);
      camera.quaternion.slerpQuaternions(g.a, g.b, k);
      if (g.t === 1) {
        this.glide = undefined;
        this.readAngles();
      }
      return;
    }
    if (this.edge.lengthSq() > 0) this.look(-this.edge.x * dt * 1.9, -this.edge.y * dt * 1.1);
    if (this.touring) return;

    const want = this.stick.clone();
    for (const code of this.held) want.add(new THREE.Vector2(...KEYS[code]));
    if (this.seated) {
      if (want.length() > 0.5) this.onStand?.();
      this.followBody(dt);
      return;
    }
    const run = this.hurry || this.stick.length() > 0.95;
    want.clampLength(0, 1).multiplyScalar(run ? RUN_SPEED : WALK_SPEED);
    this.speed.lerp(want, 1 - Math.exp(-dt * 10));
    if (this.speed.lengthSq() < 0.0025 && !want.lengthSq()) this.speed.set(0, 0);
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const p = this.body;
    const beforeX = p.x;
    const beforeZ = p.z;
    if (this.speed.lengthSq()) {
      // Small steps, so nobody runs through a thin wall on a slow device.
      const steps = Math.ceil((this.speed.length() * dt) / 0.15);
      const part = dt / steps;
      for (let i = 0; i < steps; i++) {
        p.x += (this.speed.x * c - this.speed.y * s) * part;
        p.z += (-this.speed.x * s - this.speed.y * c) * part;
        for (const w of this.ground.walls) if (!w.open) pushOut(w, p, 0.3);
        for (const b of this.ground.blocked) {
          const dx = p.x - b.x;
          const dz = p.z - b.z;
          const d = Math.hypot(dx, dz) || 0.001;
          const r = b.r + 0.3;
          if (d < r) {
            p.x = b.x + (dx / d) * r;
            p.z = b.z + (dz / d) * r;
          }
        }
      }
      const out = Math.hypot(p.x, p.z);
      if (out > WALK_RADIUS) {
        p.x *= WALK_RADIUS / out;
        p.z *= WALK_RADIUS / out;
      }
    }
    this.pace = Math.hypot(p.x - beforeX, p.z - beforeZ) / Math.max(dt, 0.001);
    p.y += (this.ground.floorAt(p.x, p.z) - p.y) * (1 - Math.exp(-dt * 10));
    this.followBody(dt);
  }

  /** Place the camera over the avatar's shoulder, closer when a wall is in the way. */
  private followBody(dt: number) {
    const { camera, body } = this;
    camera.rotation.set(this.pitch, this.yaw, 0);
    const back = this.seated && this.inside ? 0 : this.back;
    const near = Math.min(1, back / 1.5);
    const eye = pivot.set(body.x, body.y + (this.seated ? 1.13 : EYE_HEIGHT) - 0.08 * near, body.z);
    const aside = SHOULDER * near;
    const step = dir.set(1, 0, 0).applyEuler(flat.set(0, this.yaw, 0));
    let side = 0;
    while (side < aside && !this.blocks(eye.x + step.x * (side + 0.1), eye.y, eye.z + step.z * (side + 0.1))) side += 0.1;
    eye.addScaledVector(step, Math.min(side, aside));
    const away = dir.set(0, 0, 1).applyQuaternion(camera.quaternion);
    let far = 0;
    while (far < back && !this.blocks(eye.x + away.x * (far + 0.15), eye.y + away.y * (far + 0.15), eye.z + away.z * (far + 0.15))) far += 0.15;
    far = Math.min(far, back);
    // Come in at once, ease back out.
    this.shown = far < this.shown ? far : this.shown + (far - this.shown) * (1 - Math.exp(-dt * 5));
    camera.position.copy(eye).addScaledVector(away, this.shown);
  }
  private blocks(x: number, y: number, z: number) {
    const floor = this.ground.floorAt(x, z);
    if (y < floor + 0.25) return true;
    const indoors = this.ground.indoors(this.body.x, this.body.z);
    if (indoors && y > floor + 2.85) return true;
    return y < 3.6 && this.ground.walls.some((w) => !w.open && gap(w, x, z) < 0.18);
  }
}

const pivot = new THREE.Vector3();
const dir = new THREE.Vector3();
const flat = new THREE.Euler();
