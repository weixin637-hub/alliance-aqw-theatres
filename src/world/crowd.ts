import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAX_PEOPLE } from '../../shared/protocol.ts';
import { merge, paint, place } from './util';

/**
 * Everyone's avatars. Each body part is drawn once for the whole crowd, so 58
 * people cost about a dozen draw calls. Avatars face -Z and are 1.75 m tall.
 */
const SKIN = ['#f6d3bd', '#e8b48f', '#cf9268', '#a86f49', '#7c4c33', '#573527'];
const HAIR = ['#231a22', '#4a2d24', '#8a5230', '#d9a458', '#b5432f', '#4c5f9e', '#3f9a93', '#d9799a'];
const TOPS = ['#d9503f', '#2f9e9b', '#e9b84e', '#7a5bb5', '#3d6fb0', '#e58fa3', '#f0e4d0', '#4d8a5b', '#a83252'];
const LEGS = ['#2b3a5c', '#3a2f45', '#6a5a52', '#4a6a86', '#2c2733', '#8a7c68'];

interface Look { skin: string; hair: string; top: string; legs: string; style: number; hat: boolean; height: number }
function lookOf(seed: number): Look {
  const pick = <T>(list: T[], shift: number) => list[Math.floor(seed / shift) % list.length];
  return { skin: pick(SKIN, 1), hair: pick(HAIR, 7), top: pick(TOPS, 61), legs: pick(LEGS, 577), style: Math.floor(seed / 3511) % 4, hat: Math.floor(seed / 14_033) % 4 === 0, height: 0.95 + (Math.floor(seed / 56_131) % 11) / 100 };
}

const ball = (r: number, color: string, at: THREE.Vector3Tuple, scale: THREE.Vector3Tuple = [1, 1, 1], w = 14, h = 10) => place(paint(new THREE.SphereGeometry(r, w, h), color), { at, scale });
const limb = (r: number, len: number, color: string, y: number) => place(paint(new THREE.CapsuleGeometry(r, len, 4, 10), color), { at: [0, y, 0] });

function shapes() {
  const head = merge([
    ball(0.15, '#ffffff', [0, 0, 0], [0.94, 1.08, 0.98], 20, 14),
    ball(0.045, '#ffffff', [0, -0.16, 0.01], [1.1, 1.6, 1.1], 10, 8),
    ...[-1, 1].flatMap((s) => [
      ball(0.021, '#17111c', [s * 0.055, 0.012, -0.139], [0.85, 1.25, 0.5], 8, 6),
      ball(0.033, '#ffffff', [s * 0.145, -0.005, 0.005], [0.5, 1, 0.8], 8, 6),
      place(paint(new THREE.BoxGeometry(0.045, 0.011, 0.012), '#4a3038'), { at: [s * 0.056, 0.062, -0.139], turn: [0, 0, s * -0.1] }),
    ]),
    ball(0.02, '#f4cfc4', [0, -0.02, -0.15], [0.9, 0.9, 0.9], 8, 6),
    place(paint(new THREE.TorusGeometry(0.034, 0.006, 5, 10, Math.PI), '#7a3b3f'), { at: [0, -0.052, -0.137], turn: [0.15, 0, Math.PI] }),
  ]);
  const cap = (cut: number, grow = 1.1) => place(paint(new THREE.SphereGeometry(0.15 * grow, 18, 10, 0, Math.PI * 2, 0, cut), '#ffffff'), { at: [0, 0.018, 0.016], scale: [0.97, 1.08, 1.02], turn: [0.32, 0, 0] });
  const hair = [
    // Short, with a swept fringe.
    merge([cap(1.5), ball(0.075, '#ffffff', [0.045, 0.125, -0.1], [1.35, 0.6, 0.8]), ball(0.06, '#ffffff', [-0.055, 0.12, -0.105], [1, 0.55, 0.7])]),
    // Long, over the shoulders.
    merge([cap(1.62, 1.13), place(paint(new RoundedBoxGeometry(0.29, 0.34, 0.1, 3, 0.05), '#ffffff'), { at: [0, -0.12, 0.1] }), ball(0.05, '#ffffff', [-0.14, -0.06, 0.02], [0.7, 2, 1]), ball(0.05, '#ffffff', [0.14, -0.06, 0.02], [0.7, 2, 1])]),
    // Ponytail.
    merge([cap(1.5), ball(0.05, '#ffffff', [0, 0.09, 0.17]), ball(0.06, '#ffffff', [0, -0.03, 0.21], [0.85, 2, 0.8])]),
    // Curly.
    merge(Array.from({ length: 17 }, (_, i) => {
      const y = 1 - (i / 17) * 0.95;
      const q = Math.sqrt(1 - y * y);
      return ball(0.07, '#ffffff', [Math.cos(i * 2.4) * q * 0.135, 0.035 + y * 0.125, 0.03 + Math.sin(i * 2.4) * q * 0.13], [1, 1, 1], 8, 6);
    })),
  ];
  const hat = merge([
    place(paint(new THREE.SphereGeometry(0.168, 18, 8, 0, Math.PI * 2, 0, 1.45), '#ffffff'), { at: [0, 0.055, 0.01], scale: [0.98, 0.9, 1.03] }),
    place(paint(new THREE.CylinderGeometry(0.115, 0.12, 0.018, 18), '#d8cfd6'), { at: [0, 0.068, -0.145], scale: [1, 1, 0.95], turn: [0.12, 0, 0] }),
    ball(0.02, '#ffffff', [0, 0.208, 0.01], [1, 0.6, 1], 8, 6),
  ]);
  const torso = merge([
    place(paint(new RoundedBoxGeometry(0.42, 0.5, 0.235, 4, 0.1), '#ffffff'), { at: [0, 0.27, 0] }),
    // Shirt, zip and ribbed hem of a 1950s bomber jacket.
    place(paint(new RoundedBoxGeometry(0.13, 0.2, 0.03, 2, 0.014), '#f6eee2'), { at: [0, 0.4, -0.109] }),
    place(paint(new THREE.BoxGeometry(0.014, 0.26, 0.01), '#4a4250'), { at: [0, 0.19, -0.119] }),
    place(paint(new RoundedBoxGeometry(0.4, 0.07, 0.225, 2, 0.03), '#8a8490'), { at: [0, 0.035, 0] }),
    ball(0.085, '#b9b2bd', [0, 0.515, 0.01], [1.15, 0.5, 1]),
  ]);
  const leg = merge([limb(0.083, 0.58, '#ffffff', -0.37), place(paint(new RoundedBoxGeometry(0.135, 0.1, 0.27, 2, 0.045), '#3b3340'), { at: [0, -0.79, -0.045] }), place(paint(new THREE.BoxGeometry(0.13, 0.022, 0.26), '#ffffff'), { at: [0, -0.832, -0.045] })]);
  const arm = merge([limb(0.06, 0.4, '#ffffff', -0.24), place(paint(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 10), '#8a8490'), { at: [0, -0.475, 0] })]);
  const hand = ball(0.055, '#ffffff', [0, -0.535, -0.005], [0.85, 1.15, 1], 10, 8);
  return { head, hair, hat, torso, leg, arm, hand };
}

interface Body {
  look: Look;
  at: THREE.Vector3;
  yaw: number;
  speed: number;
  /** Where the walk cycle is, and how strongly it shows. */
  phase: number;
  stride: number;
  /** Recent positions, replayed slightly late so movement looks smooth. */
  path: { t: number; x: number; z: number; r: number; w: boolean }[];
  own: boolean;
}
/** Others are shown this far in the past, so there is always a next step to move towards. */
const REPLAY_MS = 300;

export class Crowd {
  readonly group = new THREE.Group();
  readonly bodies = new Map<number, Body>();
  /** The visitor's own avatar hides when the camera is right behind their eyes. */
  hideOwn = false;
  private readonly parts: Record<string, THREE.InstancedMesh> = {};
  private readonly shade: THREE.InstancedMesh;
  private readonly floorAt: (x: number, z: number) => number;

  constructor(floorAt: (x: number, z: number) => number) {
    this.floorAt = floorAt;
    const s = shapes();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
    const make = (name: string, geo: THREE.BufferGeometry, each = 1) => {
      const mesh = new THREE.InstancedMesh(geo, mat, MAX_PEOPLE * each);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color('#fff'));
      mesh.receiveShadow = true;
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, GONE);
      this.parts[name] = mesh;
      this.group.add(mesh);
    };
    make('head', s.head);
    s.hair.forEach((h, i) => make(`hair${i}`, h));
    make('hat', s.hat);
    make('torso', s.torso);
    make('leg', s.leg, 2);
    make('arm', s.arm, 2);
    make('hand', s.hand, 2);
    this.shade = new THREE.InstancedMesh(new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0d0716', transparent: true, opacity: 0.42, depthWrite: false }), MAX_PEOPLE);
    this.shade.frustumCulled = false;
    this.shade.renderOrder = 2;
    for (let i = 0; i < MAX_PEOPLE; i++) this.shade.setMatrixAt(i, GONE);
    this.group.add(this.shade);
  }

  add(n: number, seed: number, x: number, z: number, r: number, own: boolean) {
    const look = lookOf(seed);
    this.bodies.set(n, { look, at: new THREE.Vector3(x, this.floorAt(x, z), z), yaw: r, speed: 0, phase: seed % 6, stride: 0, path: [], own });
    const color = (name: string, hex: string, each = 1) => {
      const c = new THREE.Color(hex);
      for (let i = 0; i < each; i++) this.parts[name].setColorAt(n * each + i, c);
      this.parts[name].instanceColor!.needsUpdate = true;
    };
    color('head', look.skin);
    for (let i = 0; i < 4; i++) color(`hair${i}`, look.hair);
    color('hat', look.top);
    color('torso', look.top);
    color('leg', look.legs, 2);
    color('arm', look.top, 2);
    color('hand', look.skin, 2);
  }
  remove(n: number) {
    this.bodies.delete(n);
    this.hide(n);
  }
  private hide(n: number) {
    for (const [name, mesh] of Object.entries(this.parts)) {
      const each = mesh.count / MAX_PEOPLE;
      for (let i = 0; i < each; i++) mesh.setMatrixAt(n * each + i, GONE);
      void name;
    }
    this.shade.setMatrixAt(n, GONE);
  }
  clear() {
    for (const n of [...this.bodies.keys()]) this.remove(n);
  }

  /** A new position from the room, for someone else. */
  step(n: number, x: number, z: number, r: number, w: boolean, now: number) {
    const b = this.bodies.get(n);
    if (!b || b.own) return;
    if (!b.path.length || now - b.path[b.path.length - 1].t > 700) b.path = [{ t: now - REPLAY_MS / 2, x: b.at.x, z: b.at.z, r: b.yaw, w }];
    b.path.push({ t: now, x, z, r, w });
    if (b.path.length > 12) b.path.shift();
  }
  /** The visitor's own position, taken straight from the controls. */
  placeOwn(n: number, at: THREE.Vector3, yaw: number, speed: number) {
    const b = this.bodies.get(n);
    if (!b) return;
    b.at.copy(at);
    b.yaw = yaw;
    b.speed = speed;
  }

  update(now: number, dt: number) {
    for (const [n, b] of this.bodies) {
      if (!b.own) this.follow(b, now - REPLAY_MS, dt);
      if (b.own && this.hideOwn) {
        this.hide(n);
        continue;
      }
      b.stride += ((b.speed > 0.15 ? 1 : 0) - b.stride) * (1 - Math.exp(-dt * 10));
      b.phase += b.speed * dt * 2.15 + dt * 0.001;
      this.pose(n, b, now);
    }
    for (const mesh of Object.values(this.parts)) mesh.instanceMatrix.needsUpdate = true;
    this.shade.instanceMatrix.needsUpdate = true;
  }

  private follow(b: Body, t: number, dt: number) {
    const p = b.path;
    while (p.length > 1 && p[1].t <= t) p.shift();
    if (!p.length) return void (b.speed = 0);
    const from = p[0];
    const to = p[1] ?? from;
    const k = to === from ? 0 : Math.min(1, Math.max(0, (t - from.t) / (to.t - from.t)));
    const x = from.x + (to.x - from.x) * k;
    const z = from.z + (to.z - from.z) * k;
    const moved = Math.hypot(x - b.at.x, z - b.at.z) / Math.max(dt, 0.001);
    b.speed += (Math.min(moved, 6) - b.speed) * (1 - Math.exp(-dt * 12));
    b.at.x = x;
    b.at.z = z;
    b.at.y += (this.floorAt(x, z) - b.at.y) * (1 - Math.exp(-dt * 12));
    const turn = from.r + wrap(to.r - from.r) * k;
    b.yaw += wrap(turn - b.yaw) * (1 - Math.exp(-dt * 14));
  }

  private pose(n: number, b: Body, now: number) {
    const h = b.look.height;
    const swing = Math.sin(b.phase) * 0.62 * b.stride;
    const bob = Math.abs(Math.cos(b.phase)) * 0.035 * b.stride;
    const breathe = Math.sin(now * 0.0017 + n) * 0.004;
    root.compose(b.at, quat.setFromAxisAngle(UP, b.yaw), size.setScalar(h));
    const put = (name: string, index: number, x: number, y: number, z: number, pitch = 0, roll = 0) => {
      local.compose(spot.set(x, y, z), turn.setFromEuler(angles.set(pitch, 0, roll)), ONE);
      this.parts[name].setMatrixAt(index, local.premultiply(root));
    };
    const hip = 0.845 - bob * 0.4;
    put('leg', n * 2, -0.1, hip, 0, swing);
    put('leg', n * 2 + 1, 0.1, hip, 0, -swing);
    put('torso', n, 0, hip - 0.03 + bob * 0.5, 0, -0.05 * b.stride);
    const shoulder = hip + 0.435 + bob * 0.5 + breathe;
    for (const s of [0, 1]) {
      const side = s ? 1 : -1;
      const lift = side * swing * 0.85;
      put('arm', n * 2 + s, side * 0.245, shoulder, 0, lift, side * 0.11);
      put('hand', n * 2 + s, side * 0.245, shoulder, 0, lift, side * 0.11);
    }
    const head = hip + 0.72 + bob * 0.5 + breathe;
    put('head', n, 0, head, -0.01);
    for (let i = 0; i < 4; i++) {
      if (i === b.look.style && !(b.look.hat && i === 3)) put(`hair${i}`, n, 0, head, -0.01);
      else this.parts[`hair${i}`].setMatrixAt(n, GONE);
    }
    if (b.look.hat) put('hat', n, 0, head, -0.01);
    else this.parts.hat.setMatrixAt(n, GONE);
    this.shade.setMatrixAt(n, local.compose(spot.set(b.at.x, b.at.y + 0.025, b.at.z), turn.identity(), ONE));
  }
  /** Where a name tag belongs. */
  top(n: number, out: THREE.Vector3) {
    const b = this.bodies.get(n);
    return b ? out.set(b.at.x, b.at.y + 1.82 * b.look.height, b.at.z) : undefined;
  }
}

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const root = new THREE.Matrix4();
const local = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const angles = new THREE.Euler();
const spot = new THREE.Vector3();
const size = new THREE.Vector3();
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
