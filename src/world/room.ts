import * as THREE from 'three';
import type { Room } from '../access';
import { canvasTexture, clamp01, lerp, merge, paint, place, smoothstep, type Placement } from './util';

/** A solid block nobody can walk through, in metres. `hx` and `hz` are half sizes. */
export interface Block { x: number; z: number; hx: number; hz: number; turn: number; open?: boolean }
/** A raised floor. */
export interface Floor extends Block { lift: number }
export interface Door {
  room: Room;
  /** Moving panels and how far each one slides when open. */
  panels: { mesh: THREE.Object3D; slide: THREE.Vector3; home: THREE.Vector3 }[];
  block: Block;
  amount: number;
}
export interface Building {
  group: THREE.Group;
  blocks: Block[];
  floors: Floor[];
  doors: Door[];
  /** Covered areas, where rain must not fall. */
  roofs: Block[];
  tick?: (time: number) => void;
}

/** Move a block from a building's own coordinates into the world. */
export function toWorld<T extends Block>(b: T, x: number, z: number, turn: number): T {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return { ...b, x: x + b.x * c + b.z * s, z: z - b.x * s + b.z * c, turn: turn + b.turn };
}
export const block = (x: number, z: number, w: number, d: number): Block => ({ x, z, hx: w / 2, hz: d / 2, turn: 0 });

/** The point in a block's own coordinates. */
function local(b: Block, x: number, z: number): [number, number] {
  const dx = x - b.x;
  const dz = z - b.z;
  const c = Math.cos(b.turn);
  const s = Math.sin(b.turn);
  return [dx * c - dz * s, dx * s + dz * c];
}
export function inside(b: Block, x: number, z: number) {
  const [lx, lz] = local(b, x, z);
  return Math.abs(lx) < b.hx && Math.abs(lz) < b.hz;
}
/** Distance from a point to the edge of a block; 0 when inside it. */
export function gap(b: Block, x: number, z: number) {
  const [lx, lz] = local(b, x, z);
  return Math.hypot(Math.max(0, Math.abs(lx) - b.hx), Math.max(0, Math.abs(lz) - b.hz));
}
/** Push a person of radius `r` out of a block. */
export function pushOut(b: Block, p: THREE.Vector3, r: number) {
  const [lx, lz] = local(b, p.x, p.z);
  const ox = b.hx + r - Math.abs(lx);
  const oz = b.hz + r - Math.abs(lz);
  if (ox <= 0 || oz <= 0) return;
  let nx = lx;
  let nz = lz;
  if (ox < oz) nx = (lx < 0 ? -1 : 1) * (b.hx + r);
  else nz = (lz < 0 ? -1 : 1) * (b.hz + r);
  const c = Math.cos(b.turn);
  const s = Math.sin(b.turn);
  p.x = b.x + nx * c + nz * s;
  p.z = b.z - nx * s + nz * c;
}

export interface Lamp { at: THREE.Vector3Tuple; color: string; power: number }
interface Bounds { x: number; z: number; y0: number; y1: number }

/**
 * Join a room's shapes and work its lighting into their colours once. Lit rooms
 * then cost phones nothing extra, however many lamps they have.
 */
export function bakeRoom(parts: THREE.BufferGeometry[], lamps: Lamp[], ambient: string, bounds: Bounds) {
  const geo = merge(parts);
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const col = geo.getAttribute('color');
  const base = new THREE.Color(ambient);
  const lit = lamps.map((l) => ({ at: new THREE.Vector3(...l.at), color: new THREE.Color(l.color), power: l.power }));
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const to = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    let [r, g, b] = base.toArray();
    for (const l of lit) {
      to.copy(l.at).sub(p);
      const d2 = to.lengthSq();
      const face = Math.max(0, to.normalize().dot(n)) * 0.85 + 0.15;
      const k = (l.power * face) / (1 + d2 * 0.32);
      r += l.color.r * k;
      g += l.color.g * k;
      b += l.color.b * k;
    }
    // Corners, where two surfaces meet, collect shade.
    const near = [bounds.x - Math.abs(p.x), bounds.z - Math.abs(p.z), p.y - bounds.y0, bounds.y1 - p.y].map(Math.abs).sort((a, c) => a - c)[1];
    const shade = lerp(0.58, 1, smoothstep(0, 1, near));
    col.setXYZ(i, col.getX(i) * r * shade, col.getY(i) * g * shade, col.getZ(i) * b * shade);
  }
  return geo;
}

/** A flat panel split into small squares, so baked light can fade across it. Faces +Z before turning. */
export function panel(w: number, h: number, color: THREE.ColorRepresentation, p: Placement = {}, cell = 0.45) {
  return place(paint(new THREE.PlaneGeometry(w, h, Math.ceil(w / cell), Math.ceil(h / cell)), color), p);
}

/** Checkerboard floor, with its top at height `y`. */
export function tiles(w: number, d: number, y: number, a: string, b: string, size = 0.6) {
  const nx = Math.round(w / size);
  const nz = Math.round(d / size);
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const t = paint(new THREE.PlaneGeometry(w / nx, d / nz), (i + k) % 2 ? a : b);
      out.push(place(t, { at: [-w / 2 + ((i + 0.5) * w) / nx, y, -d / 2 + ((k + 0.5) * d) / nz], turn: [-Math.PI / 2, 0, 0] }));
    }
  }
  return out;
}

/** A hanging lamp: shade for the room, bulb for the glow. */
export function pendant(x: number, y: number, z: number, top: number, color: string) {
  return {
    shade: [
      place(paint(new THREE.CylinderGeometry(0.06, 0.27, 0.24, 16, 1, true), color), { at: [x, y + 0.06, z] }),
      place(paint(new THREE.CylinderGeometry(0.012, 0.012, top - y - 0.18, 5), '#2a2030'), { at: [x, (top + y + 0.18) / 2, z] }),
    ],
    bulb: place(paint(new THREE.SphereGeometry(0.085, 12, 8), '#ffe2ae', 1.9), { at: [x, y - 0.02, z] }),
  };
}

/** A printed sign, menu or poster. Small print can ask to be drawn `sharp` times finer. */
export function poster(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, p: Placement, brightness = 0.85, sharp = 1) {
  const W = Math.round(w * 220);
  const H = Math.round(h * 220);
  const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(W * sharp, H * sharp, (g) => {
    g.scale(sharp, sharp);
    draw(g, W, H);
  }) });
  mat.color.setScalar(brightness);
  return new THREE.Mesh(place(new THREE.PlaneGeometry(w, h), p), mat);
}

/** A rounded rectangle as a flat shape. */
export function rounded<T extends THREE.Path>(s: T, w: number, h: number, r: number) {
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(w / 2, h / 2 - r);
  s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, h / 2);
  s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-w / 2, -h / 2 + r);
  s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  s.closePath();
  return s;
}
/** A picture frame with rounded corners, facing +Z. */
export function frame(w: number, h: number, edge: number, depth: number, r: number, color: string, bevel = 0.04) {
  const s = rounded(new THREE.Shape(), w + edge * 2, h + edge * 2, r + edge);
  s.holes.push(rounded(new THREE.Path(), w, h, r));
  return paint(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -depth / 2), color);
}

export function glassPane(w: number, h: number, p: Placement) {
  const mat = new THREE.MeshBasicMaterial({ color: '#bfd4ff', transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide });
  return new THREE.Mesh(place(new THREE.PlaneGeometry(w, h), p), mat);
}

/** Slide doors open for people who may pass. Returns a room whose door refused someone. */
export function moveDoors(doors: Door[], who: THREE.Vector3, may: (room: Room) => boolean, dt: number): Room | undefined {
  let refused: Room | undefined;
  for (const d of doors) {
    const near = gap(d.block, who.x, who.z) < 1.9 && who.y < 4;
    const allowed = may(d.room);
    if (near && !allowed) refused = d.room;
    const goal = near && allowed ? 1 : 0;
    if (d.amount === goal) continue;
    d.amount = clamp01(d.amount + Math.sign(goal - d.amount) * dt * 2.6);
    d.block.open = d.amount > 0.45;
    const k = smoothstep(0, 1, d.amount);
    for (const q of d.panels) {
      q.mesh.position.copy(q.home).addScaledVector(q.slide, k);
      q.mesh.updateMatrix();
      q.mesh.updateMatrixWorld(true);
    }
  }
  return refused;
}
