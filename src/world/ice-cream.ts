import * as THREE from 'three';
import type { Cell, Labels } from './labels';
import type { Look, Model } from './stock';
import { clamp01, lerp, noise, rng, smoothstep } from './util';

/**
 * Ice cream that looks scooped: folds left by the spoon, a ragged skirt where the scoop was
 * pressed down, and creases that keep a little shade. The same shapes serve for a cone in the
 * hand and for the giant sundae on the van's roof.
 */
type V3 = THREE.Vector3Tuple;
/** `cell` is its picture on the label sheet: plain, with chips, or with crumbs. */
export interface Flavor { color: string; cell?: 'cream' | 'chips' | 'crumbs' }
export const FLAVORS = {
  vanilla: { color: '#ffedb4' }, strawberry: { color: '#f59ac0', cell: 'crumbs' }, chocolate: { color: '#8a5a44', cell: 'chips' }, mint: { color: '#a9e8c6', cell: 'chips' },
  sunset: { color: '#ff8a62', cell: 'crumbs' }, caramel: { color: '#f4c46c' }, berry: { color: '#9d78d8', cell: 'crumbs' }, cream: { color: '#fff3dc' },
} satisfies Record<string, Flavor>;
const CANDY = ['#e8273c', '#ff9a2a', '#2f8ae8', '#4cc23a', '#ffd22e', '#ff6fb0'];
const BITS = ['#ff4a6a', '#ffd22e', '#38b6e8', '#6ac83a', '#8a5ae0', '#ffffff'];

/** Adds a shape whose corners are shaded one by one. */
function shaded(m: Model, geo: THREE.BufferGeometry, shade: ArrayLike<number>, look: Look, at: V3, turn?: V3, scale?: number | V3) {
  m.put(geo, look, at, turn, scale);
  const { col } = m.pieces[m.pieces.length - 1];
  for (let i = 0; i < shade.length; i++) for (let k = 0; k < 3; k++) col[i * 3 + k] *= shade[i];
}
/** Folds across a scoop: 1 on top of a fold and 0 in the crease beside it. */
const fold = (x: number, y: number, z: number, seed: number, close: number) => {
  const bend = noise(x * 1.3 + seed, y * 1.3, z * 1.3 + seed * 2.1) * 2.4 + noise(x * 3.1, y * 3.1 + seed, z * 3.1) * 0.7;
  const s = Math.abs(Math.sin((y * 1.5 + x * 0.9 + bend) * close));
  return Math.pow(s, 0.6);
};

/** One scoop of radius `r` around `at`. Gives back a way to find spots on its surface. */
export function scoop(m: Model, at: V3, r: number, flavor: Flavor, seed: number, { skirt = 1, folds = 2.6, deep = 0.075 } = {}) {
  const geo = new THREE.SphereGeometry(1, m.n(34, 14), m.n(26, 11));
  const p = geo.getAttribute('position');
  const shade = new Float32Array(p.count);
  const size = (x: number, y: number, z: number) => {
    const f = fold(x, y, z, seed, folds);
    const low = smoothstep(-0.18, -0.52, y) * smoothstep(-0.98, -0.6, y);
    const rag = Math.max(0, noise(x * 4.2 + seed, seed * 3, z * 4.2) + 0.35);
    return 1 + (f - 0.7) * deep * 1.5 + noise(x * 9, y * 9 + seed, z * 9) * 0.022 + low * skirt * (0.1 + rag * 0.17);
  };
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = size(x, y, z);
    p.setXYZ(i, x * k, Math.max(y * k, -0.72), z * k);
    shade[i] = lerp(0.56, 1.06, fold(x, y, z, seed, folds)) * lerp(0.72, 1, smoothstep(-0.8, 0.1, y));
  }
  geo.computeVertexNormals();
  shaded(m, geo, shade, { cell: flavor.cell ?? 'cream', color: flavor.color, gloss: 0.22 }, at, [0, seed, 0], r);
  const [c, s] = [Math.cos(seed), Math.sin(seed)];
  /** A spot on the surface, by direction, and the way out from it. */
  return (a: number, up: number, out = 0): { at: V3; way: THREE.Vector3 } => {
    const d = new THREE.Vector3(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
    // The scoop was turned, so its folds are looked up in its own direction.
    const k = size(d.x * c - d.z * s, d.y, d.x * s + d.z * c) * r + out;
    return { at: [at[0] + d.x * k, at[1] + d.y * k, at[2] + d.z * k], way: d };
  };
}
type Surface = ReturnType<typeof scoop>;

/** Scatters sprinkles that lie flat on a scoop. */
export function sprinkle(m: Model, on: Surface, count: number, size: number, seed: number, lowest = -0.1) {
  const rand = rng(seed);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const { at, way } = on(rand() * 6.283, Math.asin(lerp(lowest, 0.97, rand())), size * 0.12);
    const flat = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(way).normalize();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, flat));
    m.put(new THREE.CapsuleGeometry(size * 0.17, size * 0.66, 2, 5), { color: BITS[i % BITS.length], gloss: 0.5 }, at, [e.x, e.y, e.z]);
  }
}
export function candy(m: Model, at: V3, r: number, i: number) {
  m.put(new THREE.SphereGeometry(r, m.n(18, 8), m.n(12, 6)), { color: CANDY[i % CANDY.length], gloss: 1 }, at);
}
/** A wafer cone with its point at `at`, crossed by ridges, and a thick rolled lip. */
export function wafer(m: Model, at: V3, r: number, tall: number) {
  const n = m.n(28, 12);
  const geo = new THREE.CylinderGeometry(r, r * 0.16, tall, n, 1, true).translate(0, tall / 2, 0);
  m.put(geo, { cell: 'waffle', color: '#d9a662', top: '#fff0d0', gloss: 0.08 }, at);
  m.put(new THREE.SphereGeometry(r * 0.165, m.n(12, 7), 6), { cell: 'waffle', color: '#d9a662', gloss: 0.05 }, at);
  const lip = new THREE.TorusGeometry(r * 0.985, r * 0.085, m.n(8, 5), n);
  m.put(lip, { color: '#c98d4a', top: '#f2c684', gloss: 0.15 }, [at[0], at[1] + tall, at[2]], [Math.PI / 2, 0, 0]);
}
/** A flaky stick of chocolate. */
export function flake(m: Model, at: V3, r: number, long: number, turn: V3) {
  const geo = new THREE.CylinderGeometry(r, r, long, m.n(18, 9), m.n(7, 3)).translate(0, long / 2, 0);
  const p = geo.getAttribute('position');
  const shade = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + noise((x / r) * 1.8, (y / long) * 2, (z / r) * 1.8) * 0.5;
    shade[i] = clamp01(0.62 + (k - 0.8) * 1.1);
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  shaded(m, geo, shade, { cell: 'bark', color: '#8a4f34', gloss: 0.12 }, at, turn);
}
/** Whipped cream wound up to a point, with a ribbon of sauce along it. */
export function whipped(m: Model, at: V3, r: number, tall: number, sauce?: string) {
  const turns = 3;
  const [n, sides] = [m.n(110, 44), m.n(18, 9)];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const shade: number[] = [];
  const line = (t: number) => new THREE.Vector3(Math.cos(t * turns * 6.283) * r * 0.62 * (1 - t) ** 0.9, t * tall, Math.sin(t * turns * 6.283) * r * 0.62 * (1 - t) ** 0.9);
  const ribbon: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const c = line(t);
    const along = line(Math.min(1, t + 0.01)).sub(line(Math.max(0, t - 0.01))).normalize();
    const out = new THREE.Vector3(c.x, 0, c.z).normalize();
    const over = along.clone().cross(out).normalize();
    const thick = r * 0.5 * (1 - 0.86 * t ** 1.5);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * 6.283;
      // Ridges from a star-shaped nozzle.
      const e = 1 + 0.11 * Math.cos(a * 6 + t * 10) + noise(a * 1.2, t * 14) * 0.05;
      const q = c.clone().addScaledVector(out, Math.cos(a) * thick * e).addScaledVector(over, Math.sin(a) * thick * e);
      pos.push(q.x, q.y, q.z);
      uv.push((t * 4) % 1, k / sides);
      shade.push(lerp(0.66, 1.05, 0.5 + 0.5 * Math.cos(a * 6 + t * 10)) * lerp(0.8, 1, clamp01(0.5 + Math.sin(a) * -0.5)));
      if (i < n && k < sides) { const b = i * (sides + 1) + k; idx.push(b, b + 1, b + sides + 1, b + 1, b + sides + 2, b + sides + 1); }
    }
    ribbon.push(c.clone().addScaledVector(out, thick * 1.02));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  shaded(m, geo, shade, { cell: 'cream', color: '#fff4de', gloss: 0.25 }, at);
  if (sauce) m.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribbon), n, r * 0.085, m.n(8, 5)), { color: sauce, gloss: 0.9 }, at);
}

/** A tub of ice cream seen from above: heaped in folds, with a furrow where it was last scooped. */
export function tub(m: Model, at: V3, w: number, d: number, flavor: Flavor, seed: number, toppings: 'sauce' | 'chips' | 'candy' | 'sprinkles' | 'nuts' | 'berries') {
  const [nx, nz] = [m.n(26, 10), m.n(20, 8)];
  const geo = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');
  const shade = new Float32Array(p.count);
  const height = (x: number, z: number) => {
    const edge = Math.min(1, (1 - Math.abs(x / w) * 2) * 3.4) * Math.min(1, (1 - Math.abs(z / d) * 2) * 3.4);
    const f = fold(x * 9, seed, z * 9, seed, 1.5);
    const furrow = Math.exp(-(((x - w * 0.2 + z * 0.35) / 0.035) ** 2)) * smoothstep(-d * 0.5, d * 0.1, z);
    return Math.max(0, edge) ** 0.5 * (0.05 + f * 0.02 + noise(x * 16, seed, z * 16) * 0.012 - furrow * 0.03);
  };
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const y = height(x, z);
    p.setY(i, y);
    shade[i] = lerp(0.58, 1.05, clamp01(y / 0.07));
  }
  geo.computeVertexNormals();
  shaded(m, geo, shade, { cell: flavor.cell ?? 'cream', color: flavor.color, gloss: 0.25 }, at);
  const rand = rng(seed * 97 + 5);
  const spot = (out = 0): V3 => {
    const [x, z] = [(rand() - 0.5) * w * 0.76, (rand() - 0.5) * d * 0.76];
    return [at[0] + x, at[1] + height(x, z) + out, at[2] + z];
  };
  const fine = m.q > 0.7;
  if (toppings === 'sauce') {
    const line = Array.from({ length: 16 }, (_, i) => {
      const [x, z] = [(i / 15 - 0.5) * w * 0.74, Math.sin(i * 1.9) * d * 0.3];
      return new THREE.Vector3(at[0] + x, at[1] + height(x, z) + 0.004, at[2] + z);
    });
    m.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), m.n(60, 30), 0.006, 6), { color: '#c41f34', gloss: 1 });
  }
  const many = fine ? 1 : 0.5;
  if (toppings === 'chips') for (let i = 0; i < 26 * many; i++) m.box(0.016, 0.008, 0.011, { color: '#4a2418', gloss: 0.4 }, spot(0.002), [rand(), rand() * 6, rand()]);
  if (toppings === 'candy') for (let i = 0; i < 9 * many; i++) candy(m, spot(0.006), 0.0115, i);
  if (toppings === 'sprinkles') for (let i = 0; i < 46 * many; i++) m.put(new THREE.CapsuleGeometry(0.0023, 0.009, 1, 4), { color: BITS[i % 6], gloss: 0.4 }, spot(0.002), [Math.PI / 2, 0, rand() * 6]);
  if (toppings === 'nuts') for (let i = 0; i < 20 * many; i++) i % 3 ? m.put(new THREE.SphereGeometry(0.009, 7, 5), { color: '#9c6434', top: '#d09a5c', gloss: 0.3 }, spot(0.003), [rand(), rand() * 6, 0], [1.3, 0.7, 0.9]) : m.put(new THREE.SphereGeometry(0.013, 8, 6), { color: '#f2e6e0', top: '#ffffff', gloss: 0.1 }, spot(0.004), [rand(), 0, rand()], [1, 0.8, 1]);
  if (toppings === 'berries') for (let i = 0; i < 12 * many; i++) m.put(new THREE.SphereGeometry(0.0115, 10, 7), { color: i % 2 ? '#3a2a7a' : '#b01e48', top: i % 2 ? '#6a5ac0' : '#ec4a74', gloss: 0.8 }, spot(0.005));
}

/** A whole cone, with its point at `at`, in one of four makes. */
export function coneOf(m: Model, at: V3, make: number) {
  wafer(m, at, 0.037, 0.125);
  const [x, y, z] = [at[0], at[1] + 0.155, at[2]];
  const bits = m.q > 0.7 ? 26 : 9;
  if (make === 0) scoop(m, [x, y, z], 0.05, FLAVORS.strawberry, 1.3);
  if (make === 1) scoop(m, [x, y, z], 0.05, FLAVORS.chocolate, 2.7, { deep: 0.04 });
  if (make === 2) {
    scoop(m, [x, y, z], 0.049, FLAVORS.mint, 4.1);
    sprinkle(m, scoop(m, [x + 0.003, y + 0.064, z], 0.043, FLAVORS.vanilla, 5.2), bits, 0.011, 8);
    candy(m, [x + 0.004, y + 0.112, z], 0.011, 0);
  }
  if (make === 3) {
    const on = scoop(m, [x, y, z], 0.05, FLAVORS.vanilla, 6.4, { deep: 0.1 });
    sprinkle(m, on, bits, 0.011, 9);
    whipped(m, [x, y + 0.035, z], 0.03, 0.055, '#c41f34');
    for (const [i, a] of [0.5, 2.4, 4.4].entries()) candy(m, on(a, 0.45, 0.004).at, 0.0105, i);
    flake(m, [x - 0.018, y + 0.02, z - 0.012], 0.007, 0.085, [-0.3, 0, 0.45]);
  }
}

/** The sundae on the roof: as tall as a person, and seen from all over the lot. */
export function giantSundae(m: Model, [x, y, z]: V3) {
  m.lathe([[0.24, 0], [0.24, 0.04], [0.19, 0.06], [0.17, 0.12], [0.1, 0.13]], 30, { cell: 'steel', color: '#a8abba', top: '#f0f2f8', gloss: 0.9 }, [x, y, z]);
  wafer(m, [x, y + 0.1, z], 0.34, 0.86);
  const base = y + 0.98;
  // Three scoops round the rim, melted cream between them, and a great fold of vanilla above.
  const ring = scoop(m, [x, base - 0.02, z], 0.33, FLAVORS.cream, 0.4, { deep: 0.09, folds: 4.2, skirt: 1.3 });
  const red = scoop(m, [x + 0.2, base + 0.14, z + 0.1], 0.215, FLAVORS.sunset, 1.9, { deep: 0.09, folds: 3.4 });
  const pink = scoop(m, [x - 0.17, base + 0.13, z + 0.16], 0.2, FLAVORS.strawberry, 3.3, { deep: 0.085, folds: 3.2 });
  const brown = scoop(m, [x - 0.06, base + 0.14, z - 0.2], 0.21, FLAVORS.chocolate, 2.2, { deep: 0.07, folds: 3 });
  const big = scoop(m, [x, base + 0.3, z], 0.25, { color: '#ffe08a' }, 5.1, { deep: 0.12, folds: 3.8, skirt: 0.7 });
  const many = m.q > 0.7 ? 1 : 0.35;
  [red, pink, brown].forEach((s, i) => sprinkle(m, s, Math.round(24 * many), 0.042, 40 + i));
  sprinkle(m, big, Math.round(38 * many), 0.042, 50);
  whipped(m, [x, base + 0.44, z], 0.19, 0.46, '#d0202e');
  for (let i = 0; i < 9; i++) candy(m, (i % 2 ? ring : big)((i / 9) * 6.283 + 0.3, i % 2 ? 0.28 : 0.35 + (i % 3) * 0.14, 0.022).at, 0.046, i);
  candy(m, [x, base + 0.93, z], 0.062, 0);
  for (const [dx, dz, a, b] of [[0.13, -0.1, -0.4, -0.42], [-0.13, -0.08, -0.34, 0.5]]) flake(m, [x + dx, base + 0.3, z + dz], 0.036, 0.72, [a, 0, b]);
  // A wafer fan at the back.
  const fan = new THREE.CircleGeometry(0.34, 22, Math.PI * 0.28, Math.PI * 0.44);
  for (const s of [0, 1]) m.put(fan.clone(), { cell: 'waffle', color: '#e0ac66', gloss: 0.05 }, [x + 0.02, base + 0.32, z - 0.14 - s * 0.012], [s ? Math.PI : 0, 0, s ? Math.PI : 0.1]);
}

/** Turns a model into a plain shape for a lit material that shows the label sheet. */
export function asShape(m: Model, sheet: Labels) {
  const out: Record<'position' | 'normal' | 'uv' | 'color', number[]> = { position: [], normal: [], uv: [], color: [] };
  const index: number[] = [];
  for (const q of m.pieces) {
    const c: Cell = sheet.cell(q.look.cell ?? 'white');
    const start = out.position.length / 3;
    for (const v of q.pos) out.position.push(v);
    for (const v of q.nor) out.normal.push(v);
    for (const v of q.col) out.color.push(v);
    for (let i = 0; i < q.uv.length; i += 2) out.uv.push(c.u + clamp01(q.uv[i]) * c.w, c.v + clamp01(q.uv[i + 1]) * c.h);
    for (const i of q.idx) index.push(start + i);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(out)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'uv' ? 2 : 3));
  g.setIndex(index);
  return g;
}
