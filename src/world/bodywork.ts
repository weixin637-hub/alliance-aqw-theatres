import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { curve, join, lerp, matrixOf } from './util';

/**
 * Tools for building cars. A body is one skin described by ten lines that run from
 * nose to tail; panels, windows and openings are the strips between those lines, so
 * every edge is crisp and every surface between them is smooth.
 * Cars point towards -Z. Units are meters.
 */
export type Curve = [number, number][];
/** The lines, from the middle of the floor up to the middle of the roof. */
export const LINES = ['floor', 'sill', 'edge', 'low', 'waist', 'belt', 'shoulder', 'deck', 'rail', 'top'] as const;
export type Line = (typeof LINES)[number];
/** What a strip of the body is made of: paint, a trim color, window glass, or nothing. */
export type Skin = 'paint' | 'glass' | '' | Finish;
/** `coat` is lacquer like the paint, but in its own color. */
export interface Finish { color: string; rough: number; metal?: boolean; coat?: boolean }

export const RUBBER: Finish = { color: '#131118', rough: 0.85 };
export const BLACK: Finish = { color: '#0c0b10', rough: 0.35 };
export const CARBON: Finish = { color: '#17161d', rough: 0.28 };
export const VOID: Finish = { color: '#050407', rough: 0.95 };
export const CHROME: Finish = { color: '#dcdae6', rough: 0.12, metal: true };
export const STEEL: Finish = { color: '#8d8996', rough: 0.35, metal: true };
export const GOLD: Finish = { color: '#d79a35', rough: 0.24, metal: true };
export const finish = (color: string, rough = 0.6, metal = false): Finish => ({ color, rough, metal });

export interface BodySpec {
  length: number;
  lines: Record<Line, { x: Curve; y: Curve }>;
  /** Lines where the surface folds sharply. */
  sharp: Line[];
  /** How far each corner sweeps back, in meters at one meter from the middle. */
  plan: Curve;
  wheels: { r: number; arch: number; z: [number, number] };
  /** Places along the car where a panel starts or ends. */
  cuts: number[];
  /** What the strip above a line is made of at one place. */
  skin: (above: Line, z: number) => Skin;
  front: Skin;
  back: Skin;
}

type Point = [number, number];
/** Smooth path from b to c that also knows its neighbors a and d, whatever their distances. */
function between(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const len = (p: Point, q: Point) => Math.sqrt(Math.hypot(p[0] - q[0], p[1] - q[1]));
  const bc = len(b, c);
  if (bc < 0.02) return [lerp(b[0], c[0], t), lerp(b[1], c[1], t)];
  const ab = Math.max(len(a, b), 0.02);
  const cd = Math.max(len(c, d), 0.02);
  const out: Point = [0, 0];
  for (const k of [0, 1] as const) {
    const m1 = a === b ? c[k] - b[k] : (c[k] - b[k]) + bc * ((b[k] - a[k]) / ab - (c[k] - a[k]) / (ab + bc));
    const m2 = c === d ? c[k] - b[k] : (c[k] - b[k]) + bc * ((d[k] - c[k]) / cd - (d[k] - b[k]) / (bc + cd));
    const t2 = t * t;
    const t3 = t2 * t;
    out[k] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m2;
  }
  return out;
}

/** A box with soft edges. The thinner it is, the fewer corners it gets, since nobody sees them. */
export function block(w: number, h: number, d: number, r: number, fine: boolean) {
  const thin = Math.min(w, h, d);
  if (!fine || thin < 0.018) return new THREE.BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, thin < 0.09 ? 1 : 2, Math.min(r, thin / 2.01));
}

/** Parts of one car, sorted by material. */
export class Parts {
  private readonly list: Record<'paint' | 'trim' | 'glass' | 'glow', THREE.BufferGeometry[]> = { paint: [], trim: [], glass: [], glow: [] };
  /** `q` from 0 to 1 sets how finely curves are divided; small pieces are left out below 0.5. */
  constructor(readonly q: number) {}
  get fine() {
    return this.q >= 0.5;
  }
  n(sides: number, least = 5) {
    return Math.max(least, Math.round(sides * this.q));
  }
  raw(kind: 'paint' | 'trim' | 'glass' | 'glow', geo: THREE.BufferGeometry) {
    this.list[kind].push(geo);
  }
  /** Adds a shape in paint or in a finish. */
  put(geo: THREE.BufferGeometry, skin: 'paint' | Finish, at: THREE.Vector3Tuple = [0, 0, 0], turn: THREE.Vector3Tuple = [0, 0, 0], scale: number | THREE.Vector3Tuple = 1) {
    geo.applyMatrix4(matrixOf({ at, turn, scale }));
    this.list[skin === 'paint' || skin.coat ? 'paint' : 'trim'].push(tint(geo, skin));
  }
  /** Adds a light. */
  light(geo: THREE.BufferGeometry, color: string, power: number, at: THREE.Vector3Tuple = [0, 0, 0], turn: THREE.Vector3Tuple = [0, 0, 0]) {
    geo.applyMatrix4(matrixOf({ at, turn }));
    const c = new THREE.Color(color).multiplyScalar(power);
    geo.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: geo.getAttribute('position').count * 3 }, (_, i) => c.toArray()[i % 3]), 3));
    this.list.glow.push(geo);
  }
  box(w: number, h: number, d: number, r: number, skin: 'paint' | Finish, at: THREE.Vector3Tuple, turn?: THREE.Vector3Tuple) {
    this.put(block(w, h, d, r, this.fine), skin, at, turn);
  }
  /** A round bar through any number of points. */
  rod(points: THREE.Vector3Tuple[], r: number, skin: 'paint' | Finish, sides = 6, steps = 0) {
    const v = points.map((p) => new THREE.Vector3(...p));
    const path = v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v, false, 'centripetal');
    this.put(new THREE.TubeGeometry(path, v.length === 2 ? 1 : this.n(steps || v.length * 3, v.length), r, Math.max(3, this.fine ? sides : 4)), skin);
  }
  /** A disc or drum lying across the car, for wheels and pipes. */
  drum(r: number, wide: number, skin: Finish, at: THREE.Vector3Tuple, sides = 28) {
    this.put(new THREE.CylinderGeometry(r, r, wide, this.n(sides, 9)), skin, at, [0, 0, Math.PI / 2]);
  }
  done() {
    const joined = (list: THREE.BufferGeometry[]) => join(list, ['position', 'normal', 'color']);
    return { paint: joined(this.list.paint), trim: joined(this.list.trim), glass: joined(this.list.glass), glow: joined(this.list.glow) };
  }
}

/** Gives a shape one finish. How rough and how metallic it is travels in the fourth color number. */
function tint(geo: THREE.BufferGeometry, skin: 'paint' | Finish) {
  const count = geo.getAttribute('position').count;
  const c = new THREE.Color(skin === 'paint' ? '#ffffff' : skin.color);
  const a = skin === 'paint' ? 1 : code(skin);
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) data.set([c.r, c.g, c.b, a], i * 4);
  geo.setAttribute('color', new THREE.BufferAttribute(data, 4));
  return geo;
}
/** A finish as the four numbers stored at each corner. */
export const colorOf = (f: Finish) => [...new THREE.Color(f.color).toArray(), code(f)];
const code = (f: Finish) => (f.coat ? 0 : f.rough * 0.49 + (f.metal ? 0 : 0.5));

export interface Body {
  spec: BodySpec;
  /** A spot on the right-hand skin: `up` counts lines from the floor, and parts between them. */
  on: (z: number, up: number, out?: number) => THREE.Vector3;
  half: number;
  line: (name: Line, z: number) => Point;
  rowFor: (z: number) => number;
}

/** Stretches the skin over the lines and adds it to `parts`. */
export function bodywork(spec: BodySpec, parts: Parts): Body {
  const half = spec.length / 2;
  const at = LINES.map((name) => ({ x: curve(spec.lines[name].x), y: curve(spec.lines[name].y) }));
  const plan = curve(spec.plan);
  const { arch, r: wheel } = spec.wheels;
  const archAt = (z: number) => spec.wheels.z.reduce((h, w) => (Math.abs(z - w) < arch ? Math.max(h, wheel + Math.sqrt(arch * arch - (z - w) ** 2)) : h), 0);
  /** Where the widest line really is, once its corner has swept back. */
  const swept = (z: number) => z + plan(z) * at[5].x(z) ** 2;
  /** The row whose widest point ends up at `z`. */
  const rowFor = (z: number) => {
    let row = z;
    for (let i = 0; i < 12; i++) row += z - swept(row);
    return row;
  };
  const keys = (z: number, cut = true): Point[] => {
    const open = cut ? archAt(swept(z)) : 0;
    return at.map((l, i) => [l.x(z), i < 6 ? Math.max(l.y(z), Math.min(open, at[6].y(z) - 0.03)) : l.y(z)]);
  };
  const sharp = new Set(spec.sharp.map((n) => LINES.indexOf(n)));
  const path = (k: Point[], i: number, t: number) => between(sharp.has(i) || i === 0 ? k[i] : k[i - 1], k[i], k[i + 1], sharp.has(i + 1) || i === 8 ? k[i + 1] : k[i + 2], t);

  const on = (z: number, up: number, out = 0) => {
    const i = Math.min(8, Math.floor(up));
    const k = keys(z, false);
    const p = path(k, i, up - i);
    const v = new THREE.Vector3(p[0], p[1], z + plan(z) * p[0] * p[0]);
    if (out) {
      const e = 0.01;
      const a = on(z, Math.max(0, up - e));
      const b = on(z, Math.min(8.999, up + e));
      const c = on(z + e, up);
      const n = b.sub(a).cross(c.sub(v)).normalize();
      if (n.x * p[0] + n.y * (p[1] - 0.45) < 0) n.negate();
      v.addScaledVector(n, out);
    }
    return v;
  };

  // Rows along the car: evenly spaced, and extra ones at panel ends and around the wheels.
  const rows = parts.n(92, 26);
  const wanted = [...spec.cuts.map((z) => [z, 2]), ...spec.wheels.z.flatMap((w) => Array.from({ length: parts.n(15, 7) }, (_, i) => [rowFor(w - Math.cos((i / (parts.n(15, 7) - 1)) * Math.PI) * arch), 1]))] as [number, number][];
  const close = spec.length / rows / 2.2;
  const fixed: number[] = [];
  for (const [z] of wanted.sort((a, b) => b[1] - a[1])) if (Math.abs(z) < half && fixed.every((f) => Math.abs(f - z) > 0.004)) fixed.push(z);
  const zs = [...fixed, ...Array.from({ length: rows + 1 }, (_, i) => -half + (spec.length * i) / rows).filter((z) => Math.abs(z) === half || fixed.every((f) => Math.abs(f - z) > close))].sort((a, b) => a - b);

  // Columns around the half section. A sharp line gets two, so light breaks there.
  const share = [1, 1, 2, 3, 4, 5, 5, 6, 8].map((n) => (n < 3 ? n : parts.n(n, 2)));
  const columns: { up: number; seg: number }[] = [];
  share.forEach((n, seg) => {
    for (let i = seg === 0 || sharp.has(seg) ? 0 : 1; i <= n; i++) columns.push({ up: seg + i / n, seg: i === 0 ? seg : seg });
  });
  const wide = columns.length;
  const pos: number[] = [];
  const push = (ring: Point[], z: number, bend: number) => {
    for (const side of [1, -1]) for (const p of ring) pos.push(side * p[0], p[1], z + bend * p[0] * p[0]);
  };
  const rings = zs.map((z) => {
    const k = keys(z);
    return columns.map(({ up, seg }) => path(k, seg, up - seg));
  });
  // Rounded ends.
  const ends = (ring: Point[], z: number, dir: number) => {
    const ys = ring.map((p) => p[1]);
    const mid = (Math.min(...ys) + Math.max(...ys)) / 2;
    return [[0.985, 0.018], [0.9, 0.03], [0, 0.034]].map(([s, d]) => ({ ring: ring.map(([x, y]) => [x * s, mid + (y - mid) * s] as Point), z: z + dir * d, end: true }));
  };
  const all = [...ends(rings[0], -half, -1).reverse(), ...rings.map((ring, i) => ({ ring, z: zs[i], end: false })), ...ends(rings[rings.length - 1], half, 1)];
  for (const a of all) push(a.ring, a.z, plan(THREE.MathUtils.clamp(a.z, -half, half)));

  const faces: Record<string, number[]> = {};
  const finishes = new Map<string, Skin>();
  for (let r = 0; r < all.length - 1; r++) {
    const ending = all[r].end && all[r + 1].end ? (r < 3 ? spec.front : spec.back) : undefined;
    const mid = (THREE.MathUtils.clamp(all[r].z, -half, half) + THREE.MathUtils.clamp(all[r + 1].z, -half, half)) / 2;
    for (let c = 0; c < wide - 1; c++) {
      if (columns[c].up === columns[c + 1].up) continue;
      const skin = ending ?? spec.skin(LINES[columns[c + 1].seg], mid);
      if (!skin) continue;
      const id = typeof skin === 'string' ? skin : JSON.stringify(skin);
      finishes.set(id, skin);
      const list = (faces[id] ??= []);
      for (const s of [0, 1]) {
        const a = (r * 2 + s) * wide + c;
        const b = a + 1;
        const d = a + wide * 2;
        const e = d + 1;
        if (s) list.push(a, d, b, b, d, e);
        else list.push(a, b, d, b, e, d);
      }
    }
  }
  // Light first rolls over the whole skin; then it is taken apart by material.
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  whole.setIndex(Object.values(faces).flat());
  whole.computeVertexNormals();
  const normal = whole.getAttribute('normal');
  // Both halves meet in the middle, so their light must agree there.
  for (let r = 0; r < all.length; r++) for (const c of [0, wide - 1]) for (const s of [0, 1]) {
    const i = (r * 2 + s) * wide + c;
    const v = new THREE.Vector3().fromBufferAttribute(normal, i).setX(0).normalize();
    if (all[r].end && v.lengthSq() < 0.1) continue;
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  for (const [id, index] of Object.entries(faces)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', whole.getAttribute('position').clone());
    g.setAttribute('normal', normal.clone());
    g.setIndex(index);
    const skin = finishes.get(id)!;
    const loose = tint(g.toNonIndexed(), skin === 'glass' ? CARBON : (skin as 'paint' | Finish));
    parts.raw(skin === 'glass' ? 'glass' : skin === 'paint' || (skin as Finish).coat ? 'paint' : 'trim', loose);
  }

  // Dark wells behind the wheels, and a rolled lip around each opening.
  for (const w of spec.wheels.z) for (const s of [1, -1]) {
    const x = at[5].x(rowFor(w));
    const well = new THREE.CylinderGeometry(arch, arch, 0.42, parts.n(26, 10), 1, true, -0.25, Math.PI + 0.5);
    parts.put(flip(well), VOID, [s * (x - 0.24), wheel, w], [0, 0, Math.PI / 2]);
    parts.put(new THREE.CircleGeometry(arch, parts.n(22, 10)), VOID, [s * (x - 0.44), wheel, w], [0, (s * Math.PI) / 2, 0]);
  }
  return { spec, on, half, rowFor, line: (name, z) => [at[LINES.indexOf(name)].x(z), at[LINES.indexOf(name)].y(z)] };
}
/** A strip of skin between two rows of points. */
export function ribbon(a: THREE.Vector3Tuple[], b: THREE.Vector3Tuple[], turned = false) {
  const g = new THREE.BufferGeometry();
  const idx: number[] = [];
  const n = a.length;
  for (let i = 0; i < n - 1; i++) idx.push(...(turned ? [i, i + n, i + 1, i + 1, i + n, i + n + 1] : [i, i + 1, i + n, i + 1, i + n + 1, i + n]));
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b].flat(), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Turns a shape inside out. */
function flip(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i += 3) for (const a of [p, n]) {
    const [x, y, z] = [a.getX(i), a.getY(i), a.getZ(i)];
    a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1));
    a.setXYZ(i + 1, x, y, z);
  }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/** A thin gap or strip that follows the skin, on both sides of the car. */
export function seam(parts: Parts, body: Body, points: [z: number, up: number][], skin: 'paint' | Finish = VOID, r = 0.0045, out = 0.001, sides: readonly number[] = [1, -1]) {
  for (const s of sides) parts.rod(points.map(([z, up]) => { const p = body.on(z, up, out); return [s * p.x, p.y, p.z] as THREE.Vector3Tuple; }), r, skin, 5, points.length * 4);
}
/** Points in a row along one line of the body. */
export const along = (from: number, to: number, up: number | ((t: number) => number), count = 12): [number, number][] => Array.from({ length: count }, (_, i) => [lerp(from, to, i / (count - 1)), typeof up === 'number' ? up : up(i / (count - 1))]);

// ---- Wheels ----
export type WheelStyle = 'white' | 'blade' | 'spoke' | 'wire';
export function wheels(parts: Parts, body: Body, style: WheelStyle, metal: Finish, caliper = '#e0a83e', wide = 0.25) {
  const { r, z: axles } = body.spec.wheels;
  for (const z of axles) for (const s of [1, -1]) {
    const edge = body.line('belt', body.rowFor(z))[0] - 0.03;
    const x = s * (edge - wide / 2);
    const face = (out: number) => x + s * (wide / 2 + out);
    const rim = style === 'white' ? r * 0.64 : r * 0.76;
    // Tyre: rounded shoulders and a groove or two.
    const tyre = [[rim, -0.48], [r * 0.9, -0.5], [r * 0.975, -0.44], [r, -0.34], [r, -0.16], [r - 0.008, -0.15], [r - 0.008, -0.11], [r, -0.1], [r, 0.1], [r - 0.008, 0.11], [r - 0.008, 0.15], [r, 0.16], [r, 0.34], [r * 0.975, 0.44], [r * 0.9, 0.5], [rim, 0.48]].map(([a, b]) => new THREE.Vector2(a, b * wide));
    parts.put(new THREE.LatheGeometry(parts.fine ? tyre : tyre.filter((_, i) => i < 4 || i > 11), parts.n(40, 14)), RUBBER, [x, r, z], [0, 0, Math.PI / 2]);
    if (style === 'white') parts.put(new THREE.RingGeometry(r * 0.67, r * 0.85, parts.n(40, 14)), finish('#e9dfd6', 0.7), [face(0.0015), r, z], [0, (s * Math.PI) / 2, 0]);
    // Rim barrel and lip.
    const deep = style === 'white' ? 0.3 : 0.1;
    parts.put(new THREE.LatheGeometry([[rim * 0.3, deep - 0.02], [rim * 0.93, deep], [rim * 0.95, 0.44], [rim, 0.5], [rim * 1.035, 0.49]].map(([a, b]) => new THREE.Vector2(a, b * wide)), parts.n(36, 14)), style === 'white' ? metal : finish('#2b2930', 0.45, true), [x, r, z], [0, 0, (-s * Math.PI) / 2]);
    if (parts.fine) parts.put(new THREE.TorusGeometry(rim * 0.985, 0.008, 6, parts.n(40)), metal, [face(-0.002), r, z], [0, Math.PI / 2, 0]);
    if (style === 'white') {
      // A domed cap with a star pressed into it.
      parts.put(new THREE.SphereGeometry(r * 0.5, parts.n(26, 10), parts.n(10, 5), 0, Math.PI * 2, 0, Math.PI / 2), metal, [face(-0.045), r, z], [0, 0, (-s * Math.PI) / 2], [1, 0.2, 1]);
      if (parts.fine) {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          parts.rod([[face(-0.012), r + Math.sin(a) * r * 0.13, z + Math.cos(a) * r * 0.13], [face(-0.03), r + Math.sin(a) * r * 0.44, z + Math.cos(a) * r * 0.44]], 0.008, metal, 4);
        }
        parts.drum(r * 0.11, 0.03, finish('#c2362f', 0.3), [face(-0.005), r, z], 18);
      }
      continue;
    }
    // Brake disc and caliper, seen through the spokes.
    parts.drum(rim * 0.72, 0.022, STEEL, [face(-0.115), r, z], 30);
    if (parts.fine) parts.drum(rim * 0.34, 0.03, finish('#3a3840', 0.5, true), [face(-0.11), r, z], 20);
    parts.box(0.06, rim * 0.62, rim * 0.3, 0.02, finish(caliper, 0.35), [face(-0.1), r + rim * 0.08, z + rim * 0.58], [-0.15, 0, 0]);
    const spokes = style === 'blade' ? 10 : style === 'wire' ? 16 : 12;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const bend = style === 'blade' ? (i % 2 ? 0.17 : -0.17) : 0;
      const spot = (k: number, turn: number, out: number): THREE.Vector3Tuple => [face(out), r + Math.sin(a + turn) * rim * k, z + Math.cos(a + turn) * rim * k];
      const base = style === 'blade' ? -bend * 0.55 : 0;
      parts.rod(parts.fine ? [spot(0.16, base, -0.018), spot(0.55, bend * 0.25, -0.006), spot(0.97, bend * 0.55, -0.012)] : [spot(0.14, base, -0.02), spot(0.97, bend * 0.55, -0.012)], style === 'wire' ? 0.0065 : style === 'blade' ? 0.0135 : 0.012, metal, 5, 5);
    }
    parts.drum(rim * 0.2, 0.05, metal, [face(-0.02), r, z], 20);
    if (parts.fine) {
      parts.drum(rim * 0.12, 0.02, finish('#15141a', 0.3), [face(0.006), r, z], 16);
      for (let i = 0; i < 5; i++) parts.drum(0.009, 0.014, CHROME, [face(0.004), r + Math.sin(i * 1.2566) * rim * 0.16, z + Math.cos(i * 1.2566) * rim * 0.16], 7);
    }
  }
}
