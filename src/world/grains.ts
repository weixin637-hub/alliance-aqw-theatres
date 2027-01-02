import * as THREE from 'three';
import { clamp01, lerp, noise, rng, smoothstep } from './util';

/**
 * Surfaces that repeat: planks, bricks, stacked stone, tiles and plaster. Each is one small picture in pale
 * tones, and the color of a wall or a board comes from the shape itself. The height of every
 * spot is known while drawing, so edges catch light from above and gaps stay dark.
 */
type Kind = 'wood' | 'brick' | 'stone' | 'floor' | 'glazed' | 'plaster';
/** How many meters one picture covers. */
const COVERS: Record<Kind, [number, number]> = { wood: [2.4, 1.2], brick: [1.25, 0.96], stone: [1.6, 0.8], floor: [1.48, 1.48], glazed: [0.6, 0.6], plaster: [1.8, 1.8] };

/** Draws height and tone for every dot, then lights it. Both must repeat at the edges. */
function surface(size: number, draw: (u: number, v: number) => [height: number, tone: number], relief: number) {
  const height = new Float32Array(size * size);
  const tone = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) [height[y * size + x], tone[y * size + x]] = draw((x + 0.5) / size, (y + 0.5) / size);
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Rows run upwards, so a spot that is higher than the one above it faces up.
    const up = (at(x, y - 1) - at(x, y + 1)) * relief;
    const side = (at(x - 1, y) - at(x + 1, y)) * relief * 0.5;
    const v = Math.round(clamp01(tone[y * size + x] * (1 - up + side)) * 255);
    data.set([v, v, v, 255], (y * size + x) * 4);
  }
  const t = new THREE.DataTexture(data, size, size);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Noise that repeats after one picture. */
function looped(u: number, v: number, fu: number, fv: number, seed: number) {
  const [a, b] = [u * Math.PI * 2, v * Math.PI * 2];
  const [ru, rv] = [fu / (Math.PI * 2), fv / (Math.PI * 2)];
  return noise(Math.cos(a) * ru + seed * 7.1, Math.sin(a) * ru + Math.cos(b) * rv, Math.sin(b) * rv + seed * 3.3);
}

const draws: Record<Kind, (size: number) => THREE.DataTexture> = {
  wood: (size) => surface(size, (u, v) => {
    // Long fibers that wander, darker rings between them, and a few knots.
    const wander = looped(u, v, 2, 3, 1) * 0.05 + looped(u, v, 5, 6, 2) * 0.014;
    let y = v + wander;
    let knot = 0;
    for (const [ku, kv] of [[0.21, 0.3], [0.68, 0.74], [0.86, 0.17]]) {
      const d = Math.hypot((((u - ku + 1.5) % 1) - 0.5) * 2.4, ((v - kv + 1.5) % 1) - 0.5);
      y += Math.sign(((v - kv + 1.5) % 1) - 0.5) * 0.028 * Math.exp(-((d / 0.06) ** 2));
      knot = Math.max(knot, Math.exp(-((d / 0.018) ** 2)));
    }
    const ring = Math.sin(y * Math.PI * 2 * 22 + looped(u, v, 3, 4, 3) * 5) * 0.5 + 0.5;
    const fiber = looped(u, v, 8, 190, 4);
    const pore = smoothstep(0.26, 0.5, looped(u, v, 26, 240, 5));
    return [ring * 0.12 + fiber * 0.35 - pore * 0.3, clamp01(0.84 - ring * ring * 0.17 + fiber * 0.24 + looped(u, v, 2, 2, 6) * 0.16 - pore * 0.2 - knot * 0.5)];
  }, 0.5),
  brick: (size) => {
    const rand = rng(1947);
    const tones = Array.from({ length: 60 }, () => lerp(0.56, 0.9, rand()));
    return surface(size, (u, v) => {
      const row = Math.floor(v * 12);
      const x = u * 5 + (row % 2) * 0.5;
      const [fx, fy] = [(x % 1) * 0.25, ((v * 12) % 1) * 0.08];
      // How far inside its brick a spot is, in meters. Edges are chipped.
      const chip = looped(u, v, 40, 40, 7) * 0.006;
      const inside = Math.min(fx, 0.25 - fx, fy, 0.08 - fy) - 0.0055 + chip;
      const body = smoothstep(0, 0.005, inside);
      const rough = looped(u, v, 60, 50, 8) * 0.5 + looped(u, v, 130, 110, 9) * 0.5;
      return [body + rough * 0.16, lerp(0.38 + rough * 0.1, tones[row * 5 + (Math.floor(x) % 5)] + rough * 0.24 + looped(u, v, 6, 6, 10) * 0.12, body)];
    }, 0.42);
  },
  stone: (size) => {
    // Flat stones of uneven length, laid dry in uneven rows.
    const rand = rng(1888);
    const rows: { y0: number; y1: number; cuts: number[]; tone: number[]; lift: number[] }[] = [];
    for (let y = 0; y < 0.985;) {
      const y1 = y > 0.86 ? 1 : Math.min(1, y + lerp(0.07, 0.15, rand()));
      const cuts = [rand() * 0.1];
      while (cuts[cuts.length - 1] < 0.86) cuts.push(cuts[cuts.length - 1] + lerp(0.1, 0.27, rand()));
      if (cuts[cuts.length - 1] > cuts[0] + 0.96) cuts.pop();
      rows.push({ y0: y, y1, cuts, tone: cuts.map(() => lerp(0.5, 0.95, rand())), lift: cuts.map(() => lerp(0.5, 1, rand())) });
      y = y1;
    }
    return surface(size, (u, v) => {
      const row = rows.find((r) => v < r.y1) ?? rows[rows.length - 1];
      let i = row.cuts.filter((c) => u >= c).length - 1;
      if (i < 0) i = row.cuts.length - 1;
      const start = row.cuts[i] - (u < row.cuts[i] ? 1 : 0);
      const end = i + 1 < row.cuts.length ? row.cuts[i + 1] : row.cuts[0] + (u >= row.cuts[0] ? 1 : 0);
      const inside = Math.min((u - start) * 1.6, (end - u) * 1.6, (v - row.y0) * 0.8, (row.y1 - v) * 0.8) - 0.004 + looped(u, v, 26, 26, 11) * 0.012;
      const body = smoothstep(0, 0.012, inside);
      const rough = looped(u, v, 16, 34, 12) * 0.6 + looped(u, v, 70, 90, 13) * 0.4;
      return [body * row.lift[i] + rough * 0.4, lerp(0.16, row.tone[i] + rough * 0.3, body)];
    }, 0.5);
  },
  // Large floor tiles, worn and stained, with dark joints.
  floor: (size) => {
    const rand = rng(1966);
    const tones = Array.from({ length: 16 }, () => lerp(0.74, 0.94, rand()));
    return surface(size, (u, v) => {
      const [x, y] = [u * 4, v * 4];
      const inside = Math.min(x % 1, 1 - (x % 1), y % 1, 1 - (y % 1)) * 0.37 - 0.006;
      const body = smoothstep(0, 0.006, inside);
      const stain = smoothstep(-0.1, 0.5, looped(u, v, 7, 7, 21)) * 0.12 + Math.max(0, looped(u, v, 26, 26, 22)) * 0.1;
      return [body + looped(u, v, 60, 60, 23) * 0.06, lerp(0.34, tones[Math.floor(y) * 4 + Math.floor(x)] - stain, body)];
    }, 0.3);
  },
  // Small glazed wall tiles.
  glazed: (size) => surface(size, (u, v) => {
    const [x, y] = [u * 4, v * 4];
    const inside = Math.min(x % 1, 1 - (x % 1), y % 1, 1 - (y % 1)) * 0.15 - 0.003;
    const body = smoothstep(0, 0.007, inside);
    return [body, lerp(0.6, 0.93 + looped(u, v, 3, 3, 31) * 0.06, body)];
  }, 0.16),
  // Rough plaster, with the strokes of the trowel.
  plaster: (size) => surface(size, (u, v) => {
    const stroke = looped(u, v, 9, 16, 41) * 0.6 + looped(u, v, 30, 46, 42) * 0.4;
    const chip = smoothstep(0.36, 0.5, looped(u, v, 26, 30, 43)) * 0.5;
    return [stroke * 0.7 - chip * 0.3, 0.84 + stroke * 0.12 - chip * 0.1];
  }, 0.3),
};

const made = new Map<string, THREE.MeshBasicMaterial>();
/** A material for shapes whose light is already worked into their colors. */
export function grained(kind: Kind, full: boolean) {
  const key = kind + full;
  if (!made.has(key)) made.set(key, new THREE.MeshBasicMaterial({ map: draws[kind](full ? 512 : 256), vertexColors: true, side: THREE.DoubleSide }));
  return made.get(key)!;
}

/**
 * Lays the picture over a finished shape by where each corner is, so any number of boards
 * share it without looking alike. The grain runs along the longer way of every face.
 */
export function lay(geo: THREE.BufferGeometry, kind: Kind, upright: (x: number, y: number, z: number) => boolean = () => false) {
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  const [w, h] = COVERS[kind];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs);
    let u: number;
    let v: number;
    if (ny > nx && ny > nz) [u, v] = [x, z];
    else if (nx > nz + 0.2) [u, v] = [z, y];
    else if (nz > nx + 0.2) [u, v] = [x, y];
    // On slanted walls the picture follows the wall.
    else [u, v] = [(x - z * Math.sign(n.getX(i) * n.getZ(i))) * Math.SQRT1_2, y];
    if (upright(x, y, z)) [u, v] = [v, u];
    uv.set([u / w, v / h], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
