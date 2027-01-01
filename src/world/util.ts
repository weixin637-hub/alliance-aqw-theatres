import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const perlin = new ImprovedNoise();
export const noise = (x: number, y = 0, z = 0) => perlin.noise(x + 31.7, y + 17.3, z + 5.1);

export function fbm(x: number, y: number, z = 0, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, z + i * 9.2) * amp;
    x *= 2.03;
    y *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Small seeded generator, so every visitor sees the same desert. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth curve through [position, value] pairs that never overshoots between them. */
export function curve(points: [number, number][]) {
  const n = points.length;
  const slope = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
  const m = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const a = slope[i - 1];
    const b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x: number) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const h = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * points[i][1] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (3 * t2 - 2 * t3) * points[i + 1][1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}

/** Give a whole shape one vertex colour. `boost` above 1 makes it glow. */
export function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, boost = 1) {
  const c = new THREE.Color(color).multiplyScalar(boost);
  const count = geo.getAttribute('position').count;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(data, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geo;
}

/**
 * Joins shapes into one. Corners that neighboring triangles share stay shared, so the
 * graphics chip works each of them out once.
 */
export function join(parts: THREE.BufferGeometry[], names: readonly string[]) {
  const out = new THREE.BufferGeometry();
  const count = (g: THREE.BufferGeometry) => g.getAttribute('position').count;
  const total = parts.reduce((n, g) => n + count(g), 0);
  for (const name of names) {
    const size = name === 'color' ? (parts[0]?.getAttribute(name)?.itemSize ?? 3) : 3;
    const data = new Float32Array(total * size);
    let at = 0;
    for (const g of parts) {
      const a = g.getAttribute(name);
      if (!a || a.itemSize !== size) throw new Error(`A shape has no ${name} to join`);
      if (a instanceof THREE.BufferAttribute && a.array instanceof Float32Array && a.array.length === a.count * size) data.set(a.array, at);
      else for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) data[at + i * size + k] = a.getComponent(i, k);
      at += a.count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  const index = new Uint32Array(parts.reduce((n, g) => n + (g.index?.count ?? count(g)), 0));
  let [at, first] = [0, 0];
  for (const g of parts) {
    const n = count(g);
    if (g.index) for (let i = 0; i < g.index.count; i++) index[at++] = first + g.index.getX(i);
    else for (let i = 0; i < n; i++) index[at++] = first + i;
    first += n;
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}
/** Join painted shapes into one, so they cost a single draw call. */
export const merge = (parts: THREE.BufferGeometry[]) => join(parts, ['position', 'normal', 'color']);

export interface Placement {
  at?: [number, number, number];
  turn?: [number, number, number];
  scale?: number | [number, number, number];
}
const tmp = new THREE.Object3D();
export function matrixOf({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Placement) {
  tmp.position.set(...at);
  tmp.rotation.set(...turn);
  if (typeof scale === 'number') tmp.scale.setScalar(scale);
  else tmp.scale.set(...scale);
  tmp.updateMatrix();
  return tmp.matrix.clone();
}
export const place = <T extends THREE.BufferGeometry>(geo: T, p: Placement) => {
  geo.applyMatrix4(matrixOf(p));
  return geo;
};

export const box = (w: number, h: number, d: number, color: THREE.ColorRepresentation, p: Placement = {}, boost = 1) =>
  place(paint(new THREE.BoxGeometry(w, h, d), color, boost), p);

/** A flat shape pushed into a slab. */
export function slab(points: [number, number][], depth: number, color: string) {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });
  return paint(geo.translate(0, 0, -depth / 2), color);
}

/** A straight bar between two points. */
export function bar(a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, r: number, color: THREE.ColorRepresentation, boost = 1, sides = 6) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const geo = paint(new THREE.CylinderGeometry(r, r, va.distanceTo(vb), sides), color, boost);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  geo.applyQuaternion(q);
  const mid = va.add(vb).multiplyScalar(0.5);
  geo.translate(mid.x, mid.y, mid.z);
  return geo;
}

/** True when the triangles of a closed shape point towards its middle. */
function facesInward(pos: number[], idx: number[]) {
  const mid = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) mid.add(new THREE.Vector3(pos[i], pos[i + 1], pos[i + 2]));
  mid.divideScalar(pos.length / 3);
  const at = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(mid);
  let volume = 0;
  for (let i = 0; i < idx.length; i += 3) volume += at(idx[i]).dot(at(idx[i + 1]).cross(at(idx[i + 2])));
  return volume < 0;
}

/** Skin a row of equal-length rings with triangles. */
export function loft(rings: THREE.Vector3Tuple[][], opts: { closed?: boolean; crease?: number; color?: (ring: number, i: number) => THREE.Color } = {}) {
  const { closed = true, crease } = opts;
  const n = rings[0].length;
  const pos: number[] = [];
  const col: number[] = [];
  rings.forEach((ring, r) =>
    ring.forEach((p, i) => {
      pos.push(...p);
      if (opts.color) col.push(...opts.color(r, i).toArray());
    }),
  );
  const idx: number[] = [];
  const last = closed ? n : n - 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < last; i++) {
      const j = (i + 1) % n;
      const a = r * n + i;
      const b = r * n + j;
      const c = (r + 1) * n + i;
      const d = (r + 1) * n + j;
      idx.push(a, c, b, b, c, d);
    }
  }
  if (closed && facesInward(pos, idx)) idx.reverse();
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (opts.color) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  if (crease !== undefined) geo = toCreasedNormals(geo, crease);
  else geo.computeVertexNormals();
  return geo;
}

/** Repeating soft noise, used for rock grain, clouds and puddles. */
export function noiseTexture(size: number, cells: number, octaves: number, seed: number) {
  const rand = rng(seed);
  const field = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const grid = Float32Array.from({ length: n * n }, rand);
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * n;
      const y0 = Math.floor(gy);
      const ty = smoothstep(0, 1, gy - y0);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * n;
        const x0 = Math.floor(gx);
        const tx = smoothstep(0, 1, gx - x0);
        const at = (i: number, j: number) => grid[(j % n) * n + (i % n)];
        field[y * size + x] += amp * lerp(lerp(at(x0, y0), at(x0 + 1, y0), tx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ty);
      }
    }
    total += amp;
    amp *= 0.5;
  }
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < field.length; i++) {
    const v = Math.round(clamp01((field[i] / total - 0.5) * 1.6 + 0.5) * 255);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas drawing is not available');
  draw(g);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Glowing tube lettering on a see-through panel. */
export function neonText(text: string, face: string, color: string, height: number, glow = 1.5) {
  const px = 200;
  // Canvas wants the weight before the size: '600 200px Name'.
  const [, weight = '400', family] = /^(\d+ )?(.*)$/.exec(face)!;
  const font = `${weight} ${px}px ${family}`;
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = font;
  const w = Math.ceil(measure.measureText(text).width + px);
  const h = Math.ceil(px * 1.7);
  const tex = canvasTexture(w, h, (g) => {
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.shadowColor = color;
    g.shadowBlur = 46;
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2);
    g.shadowBlur = 16;
    g.fillText(text, w / 2, h / 2);
    g.shadowBlur = 0;
    g.strokeStyle = '#fff3df';
    g.lineWidth = 4;
    g.strokeText(text, w / 2, h / 2);
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  mat.color.setScalar(glow);
  return new THREE.Mesh(new THREE.PlaneGeometry((height * w) / h, height), mat);
}
