import * as THREE from 'three';
import { EYE_HEIGHT, WALK_RADIUS } from './config';
import { pushOut, type Block } from './world/room';
import type { Circle } from './world/world';

export interface View {
  name: string;
  from: THREE.Vector3Tuple;
  to: THREE.Vector3Tuple;
}

const WALK_SPEED = 4.2;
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
}

/**
 * Looking, walking and gliding between viewpoints.
 *
 * With a mouse, one click hides the cursor and the view then follows every
 * movement; Esc brings the cursor back. Browsers only allow this after a click.
 * Where it is refused, the view follows the visible cursor instead and keeps
 * turning while the cursor rests at an edge. Touch screens drag.
 */
export class Controls {
  onMove?: () => void;
  /** Told whenever the mouse starts or stops steering the view. */
  onSteer?: (steering: boolean) => void;
  private steering = false;
  private follow = false;
  private readonly edge = new THREE.Vector2();
  private yaw = 0;
  private pitch = 0;
  private zoom = 1;
  private readonly held = new Set<string>();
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
      if (e.ctrlKey || e.metaKey || e.altKey || !(e.code in KEYS)) return;
      this.held.add(e.code);
      this.moved();
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') {
        this.steer();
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
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.setZoom(this.zoom * (gap / this.pinch));
        this.pinch = gap;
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
      this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.0011));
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
  async steer() {
    if (this.steering && !this.follow) return;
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

  /** Give the cursor back, for people who press Esc without a captured mouse. */
  release() {
    if (document.pointerLockElement) document.exitPointerLock();
    else this.setSteering(false);
  }

  private everSteered = false;
  private setSteering(on: boolean) {
    this.steering = on;
    this.edge.set(0, 0);
    if (on) this.everSteered = true;
    else this.follow = false;
    this.onSteer?.(on);
  }

  goTo(view: View, seconds = 2.2) {
    const to = new THREE.Vector3(...view.from);
    const b = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(to, new THREE.Vector3(...view.to), new THREE.Vector3(0, 1, 0)));
    this.setZoom(1);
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
    this.onMove?.();
  }

  private look(dx: number, dy: number) {
    this.moved();
    this.yaw += dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy, -1.2, 1.35);
  }

  private setZoom(z: number) {
    this.zoom = THREE.MathUtils.clamp(z, 1, 3);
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
    camera.rotation.set(this.pitch, this.yaw, 0);

    const want = this.stick.clone();
    for (const code of this.held) want.add(new THREE.Vector2(...KEYS[code]));
    want.clampLength(0, 1).multiplyScalar(WALK_SPEED);
    this.speed.lerp(want, 1 - Math.exp(-dt * 10));
    if (this.speed.lengthSq() < 0.0004) return;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const p = camera.position;
    p.x += (this.speed.x * c - this.speed.y * s) * dt;
    p.z += (-this.speed.x * s - this.speed.y * c) * dt;
    // Anyone who starts walking from a high viewpoint comes back to eye level.
    p.y += (EYE_HEIGHT + this.ground.floorAt(p.x, p.z) - p.y) * (1 - Math.exp(-dt * (p.y > 3 ? 3 : 10)));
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
    const out = Math.hypot(p.x, p.z);
    if (out > WALK_RADIUS) {
      p.x *= WALK_RADIUS / out;
      p.z *= WALK_RADIUS / out;
    }
  }
}
