import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CREW_CARS, CREW_GATE, CREW_LINE, fromTerrace, hillHeight, hillSlope, hillTop, onPath, TERRACE } from '../../shared/layout.ts';
import { rockMaterial, sandColor } from './land';
import { C } from './palette';
import { bloom, palm, tuft, umbrellaTree } from './plants';
import { block, poster, type Block, type Door } from './room';
import type { Circle } from './world';
import { bar, box, clamp01, lerp, matrixOf, merge, neonText, noise, paint, place, rng, smoothstep } from './util';

const { height: H, path: PATH } = TERRACE;

const warm = new THREE.Color('#c27850');
const rose = new THREE.Color('#a3837c');
const plum = new THREE.Color('#6d5762');
const deep = new THREE.Color(C.rockShadow);
const pale = new THREE.Color('#d3b09b');

/** Where the crates stand, beside the gate. No rock grows there. */
const PILE = onPath(CREW_GATE + 3.4, -PATH.half - 2.1);
const LAYERS = 4.7;

/** How far a spot is from the middle of the path up, or a lot when it is on another side. */
const fromPath = (x: number, z: number) => (x > 0 ? Math.abs(z * Math.cos(PATH.turn) - x * Math.sin(PATH.turn)) : 99);

/**
 * Bedrock that breaks out of the sand in ledges, like the worn layers of a real desert hill.
 * Gives the height of the rock at a spot, which of its layers that is, and how deep a crack runs there.
 * Where the sand covers it, the rock lies below the hill's own height.
 */
function bedrock(x: number, z: number) {
  const a = Math.atan2(z, x);
  const top = hillTop(a);
  const t = (Math.hypot(x, z) - top) / hillSlope(a);
  const sand = hillHeight(x, z);
  const arc = a * 15;
  // Uneven edges: whole stretches jut out or fall back, and small blocks break away.
  const ragged = noise(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 3) * 0.2 + noise(x * 0.55, z * 0.55, 11) * 0.11;
  const k = clamp01(sand / H + ragged * Math.sin(clamp01(t) * Math.PI)) * LAYERS;
  const layer = Math.floor(k);
  const f = k - layer;
  const step = smoothstep(0, 0.3, f) * 0.84 + f * 0.16;
  const crack = Math.max(0, 1 - Math.abs(noise(arc * 0.42, layer * 7.3 + 1.5, 5)) * 9) * (layer > 0 ? 1 : 0);
  const rise = (layer + step) / LAYERS;
  // Sand drifts over some parts and leaves others bare. The line nobody crosses is always bare.
  const bare = noise(Math.cos(a) * 2.1, Math.sin(a) * 2.1, t * 1.5 + 20) * 1.5 + 0.22;
  const line = Math.exp(-(((t - CREW_LINE) / 0.13) ** 2)) * 1.5;
  const shown = clamp01(Math.max(bare, line) * 2) * smoothstep(0.98, 0.8, t) * smoothstep(-0.1, 0.06, t) * smoothstep(PATH.half + 0.1, PATH.half + 1.1, fromPath(x, z)) * smoothstep(1.3, 2.8, Math.hypot(x - PILE.x - 0.7, z - PILE.z));
  const y = rise * (H + 0.2) + noise(x * 1.3, z * 1.3, 8) * 0.1 - crack * 0.22;
  return { y: lerp(sand - 0.4, Math.max(y, sand - 0.05), shown), layer, face: 1 - smoothstep(0.1, 0.42, f), crack, shown };
}
/** Height underfoot on the hill, rocks included, in its own directions. */
export const hillFloor = (x: number, z: number) => Math.max(hillHeight(x, z), bedrock(x, z).y);

/** One big weathered stone, rounded at every edge and grooved by old layers. */
function stone(w: number, h: number, d: number, seed: number, heat: number, fine: number, square = 5) {
  const box_ = new THREE.BoxGeometry(w, h, d, Math.max(3, Math.round(w * 2.2 * fine)), Math.max(3, Math.round(h * 4 * fine)), Math.max(3, Math.round(d * 2 * fine)));
  box_.deleteAttribute('uv');
  box_.deleteAttribute('normal');
  const geo = mergeVertices(box_);
  const p = geo.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const uv = new Float32Array(p.count * 2);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) / (w / 2);
    let y = p.getY(i) / (h / 2);
    let z = p.getZ(i) / (d / 2);
    const k = Math.pow(Math.abs(x) ** square + Math.abs(y) ** square + Math.abs(z) ** square, -1 / square) * 1.02;
    x *= k;
    y *= k;
    z *= k;
    const px = (x * w) / 2;
    const py = (y * h) / 2;
    const pz = (z * d) / 2;
    const rough = noise(px * 0.7 + seed, py * 0.9, pz * 0.7) * 0.2 + noise(px * 2 + seed, py * 2.6, pz * 2) * 0.07;
    const groove = Math.max(0, Math.sin(py * 7 + noise(px * 0.5, pz * 0.5, seed) * 3)) ** 6;
    const out = 1 + (rough - groove * 0.05) / Math.max(0.8, Math.min(w, d) / 2);
    p.setXYZ(i, px * out, py * (1 + rough * 0.25), pz * out);
    const patch = clamp01(noise(px * 0.45 + seed, py * 0.6, pz * 0.45) * 1.9 + heat - 0.25);
    c.copy(plum).lerp(rose, clamp01(0.5 + rough * 2)).lerp(warm, patch * 0.75).lerp(pale, clamp01(y * 0.55 - 0.12)).lerp(deep, clamp01(groove * 0.55 - y * 0.42));
    c.toArray(col, i * 3);
    uv[i * 2] = (px + pz) * 0.3 + seed;
    uv[i * 2 + 1] = py * 0.34 + seed * 0.3;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** The crew's rocky hill. The eight cars on its pads come from cars.ts. */
export function makeTerrace(full: boolean, solid: THREE.Material, glow: THREE.Material, grain: THREE.Texture, sand: THREE.Material): { group: THREE.Group; walls: Block[]; stones: Circle[]; gate: Door } {
  const group = new THREE.Group();
  group.position.set(TERRACE.x, 0, TERRACE.z);
  group.rotation.y = TERRACE.turn;
  const rand = rng(8);
  const fine = full ? 1 : 0.6;
  const rocks: THREE.BufferGeometry[] = [];
  const body: THREE.BufferGeometry[] = [];
  const stones: Circle[] = [];
  const lamps: THREE.BufferGeometry[] = [];

  // ---- The hill: one smooth skin of sand from the flat top down to the lot ----
  const around = full ? 132 : 84;
  const down = full ? 18 : 11;
  /** Rows of corners: `k` widens the flat top, then `t` goes down the slope. */
  const rings = [...[0, 0.35, 0.65, 0.85, 0.95].map((k) => ({ k, t: 0 })), ...Array.from({ length: down + 1 }, (_, i) => ({ k: 1, t: (i / down) * 1.06 }))];
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const scrub = new THREE.Color('#8d8a5e');
  const clay = new THREE.Color('#b5674e');
  rings.forEach(({ k, t }, row) => {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const far = hillTop(a) * k + hillSlope(a) * t;
      const x = Math.cos(a) * far;
      const z = Math.sin(a) * far;
      const way = Math.abs(z * Math.cos(PATH.turn) - x * Math.sin(PATH.turn)) < 2.6 && x > 0;
      const mid = Math.sin(Math.min(1, t) * Math.PI);
      // The skin dips under the lot's ground at the foot, so there is no edge to see.
      pos.push(x, t >= 1 ? -0.08 : hillHeight(x, z) + noise(x * 0.9, z * 0.9, 2) * 0.09 * mid * (way ? 0.2 : 1) + 0.012, z);
      const w = fromTerrace(x, z);
      sandColor(w.x, w.z, c);
      // Washed-out clay shows on the steep parts, and dry scrub grows on top.
      if (!way) c.lerp(clay, mid * clamp01(0.45 + noise(x * 0.4, z * 0.4, 7) * 0.9) * 0.6);
      c.lerp(scrub, clamp01(noise(x * 0.22, z * 0.22, 5) * 1.6 + 0.1) * (1 - t) * 0.55 * (way ? 0.3 : 1));
      col.push(c.r, c.g, c.b);
      if (row < rings.length - 1 && i < around) {
        const q = row * (around + 1) + i;
        idx.push(q, q + 1, q + around + 1, q + 1, q + around + 2, q + around + 1);
      }
    }
  });
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  skin.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  skin.setIndex(idx);
  skin.computeVertexNormals();
  const hill = new THREE.Mesh(skin, sand);
  hill.castShadow = hill.receiveShadow = true;
  group.add(hill);

  // ---- Bedrock ledges, drawn as a second skin that shows wherever it rises above the sand ----
  const turnSteps = full ? 300 : 150;
  const slopeSteps = full ? 62 : 34;
  const rockPos: number[] = [];
  const rockCol: number[] = [];
  const rockUv: number[] = [];
  const rockIdx: number[] = [];
  const shades = [plum, rose, warm, rose, pale];
  for (let j = 0; j <= slopeSteps; j++) {
    for (let i = 0; i <= turnSteps; i++) {
      const a = (i / turnSteps) * Math.PI * 2;
      const t = lerp(-0.12, 1, j / slopeSteps);
      const far = hillTop(a) + hillSlope(a) * t;
      const x = Math.cos(a) * far;
      const z = Math.sin(a) * far;
      const b = bedrock(x, z);
      rockPos.push(x, b.y, z);
      c.copy(shades[Math.min(4, b.layer)]).lerp(shades[(b.layer + 1) % 5], clamp01(noise(x * 0.5, z * 0.5, b.layer) * 1.2 + 0.3));
      c.lerp(warm, clamp01(Math.cos(a) * 0.3 + 0.15)).lerp(deep, clamp01(b.face * 0.3 + b.crack * 0.75)).lerp(pale, (1 - b.face) * 0.28);
      rockCol.push(c.r, c.g, c.b);
      rockUv.push(a * 5, far * 0.3 + b.y * 0.5);
      if (i < turnSteps && j < slopeSteps) {
        const q = j * (turnSteps + 1) + i;
        rockIdx.push(q, q + 1, q + turnSteps + 1, q + 1, q + turnSteps + 2, q + turnSteps + 1);
      }
    }
  }
  const ledges = new THREE.BufferGeometry();
  ledges.setAttribute('position', new THREE.Float32BufferAttribute(rockPos, 3));
  ledges.setAttribute('color', new THREE.Float32BufferAttribute(rockCol, 3));
  ledges.setAttribute('uv', new THREE.Float32BufferAttribute(rockUv, 2));
  // Leave out everything the sand hides.
  ledges.setIndex(rockIdx.filter((_, n, all) => {
    const at = n - (n % 3);
    return [0, 1, 2].some((m) => rockPos[all[at + m] * 3 + 1] > hillHeight(rockPos[all[at + m] * 3], rockPos[all[at + m] * 3 + 2]) - 0.12);
  }));
  ledges.computeVertexNormals();

  // ---- Fallen boulders, half buried, mostly below the ledges they broke from ----
  let seed = 3;
  const drop = (a: number, t: number, w: number, h: number, sunk: number, solidStone: boolean) => {
    const far = hillTop(a) + hillSlope(a) * t;
    const x = Math.cos(a) * far;
    const z = Math.sin(a) * far;
    if (fromPath(x, z) < PATH.half + w / 2 + 0.15) return;
    const d = w * lerp(0.65, 1, rand());
    // Lying along the slope, leaning a little with it, each in its own way.
    const turn = Math.PI / 2 - a + (rand() - 0.5) * 2;
    const heat = 0.3 + 0.4 * clamp01(Math.cos(a) * 0.5 + 0.5);
    rocks.push(stone(w, h, d, (seed += 1.7), heat, fine * (w < 1 ? 1.5 : 1), lerp(3, 6.5, rand())).applyMatrix4(matrixOf({ at: [x, hillHeight(x, z) + h * (0.5 - sunk), z], turn: [(rand() - 0.3) * 0.5, turn, (rand() - 0.5) * 0.5] })));
    if (!solidStone) return;
    const at = fromTerrace(x, z);
    stones.push({ x: at.x, z: at.z, r: (w + d) * 0.2 });
  };
  for (let i = 0; i < 46; i++) {
    const big = i < 9;
    const w = big ? lerp(2, 3.3, rand()) : lerp(0.6, 1.7, rand() ** 1.6);
    drop((i * 2.39996 + rand()) % (Math.PI * 2), big ? lerp(0.5, 0.74, rand()) : lerp(0.3, 1.04, rand() ** 0.6), w, w * lerp(0.5, 0.8, rand()), lerp(0.28, 0.45, rand()), true);
  }
  for (let i = 0; i < (full ? 130 : 60); i++) {
    const s = lerp(0.1, 0.5, rand() ** 2.2);
    drop(rand() * Math.PI * 2, lerp(0.1, 1.2, Math.sqrt(rand())), s * 1.3, s * 0.8, 0.35, false);
  }
  // Small stones mark both sides of the path.
  for (let i = 0; i < 15; i++) {
    const side = i % 2 ? 1 : -1;
    const at = onPath(hillTop(PATH.turn) + 0.4 + ((i + rand() * 0.8) / 15) * hillSlope(PATH.turn), side * (PATH.half + 0.2 + rand() * 0.6));
    const s = lerp(0.18, 0.62, rand() ** 1.5);
    rocks.push(stone(s * 1.4, s, s, (seed += 1.3), 0.6, fine * 1.5, 3).applyMatrix4(matrixOf({ at: [at.x, hillHeight(at.x, at.z) + s * 0.12, at.z], turn: [0, rand() * 6, 0] })));
  }
  const rock = new THREE.Mesh(mergeGeometries([ledges, ...rocks].map((g) => (g.index ? g.toNonIndexed() : g))), rockMaterial(grain, 2));
  rock.castShadow = rock.receiveShadow = true;
  group.add(rock);

  // ---- A dark polished pad with a line of light for each car ----
  CREW_CARS.forEach((car) => {
    const l = (car.type === 'regent' ? 5.7 : 4.8) + 0.9;
    body.push(place(paint(new RoundedBoxGeometry(2.9, 0.12, l, 3, 0.05), '#2c2634'), { at: [car.x, H, car.z] }), place(paint(new RoundedBoxGeometry(2.62, 0.02, l - 0.28, 2, 0.01), '#3a3245'), { at: [car.x, H + 0.062, car.z] }));
    const edge = (x: number, z: number, w: number, d: number) => lamps.push(box(w, 0.015, d, '#ffb765', { at: [car.x + x, H + 0.064, car.z + z] }, 1.15));
    for (const s of [-1, 1]) {
      edge(s * 1.36, 0, 0.03, l - 0.2);
      edge(0, s * (l / 2 - 0.1), 2.7, 0.03);
    }
  });

  // ---- Lamps, entrance and gate ----
  const lamp = (x: number, z: number, y: number, tall: number) => {
    body.push(bar([x, y - 0.1, z], [x, y + tall, z], 0.045, '#3a2b3c', 1, 8), place(paint(new THREE.CylinderGeometry(0.15, 0.2, 0.16, 12), '#4d3a50'), { at: [x, y + 0.06, z] }), place(paint(new THREE.CylinderGeometry(0.1, 0.06, 0.09, 12), C.gold), { at: [x, y + tall, z] }), place(paint(new THREE.ConeGeometry(0.2, 0.14, 14), '#3a2b3c'), { at: [x, y + tall + 0.38, z] }));
    lamps.push(place(paint(new THREE.SphereGeometry(0.15, 14, 10), '#ffdca6', 1.5), { at: [x, y + tall + 0.19, z] }));
  };
  for (const [x, z] of [[-9.4, -8], [0, -8.9], [9.4, -7.8], [-9.3, 7], [0, 7.6], [9, 7.2]]) lamp(x, z, hillHeight(x, z), 2.3);
  for (const far of [CREW_GATE - 3.6, CREW_GATE + 5]) for (const s of [-1, 1]) {
    const at = onPath(far, s * (PATH.half + 0.5));
    lamp(at.x, at.z, hillHeight(at.x, at.z), 0.75);
  }
  // Built in its own group, whose +X points down the path.
  const entry = new THREE.Group();
  const mouth = onPath(CREW_GATE);
  entry.position.set(mouth.x, hillHeight(mouth.x, mouth.z), mouth.z);
  entry.rotation.y = -PATH.turn;
  group.add(entry);
  const posts: THREE.BufferGeometry[] = [];
  const shine: THREE.BufferGeometry[] = [];
  const wide = PATH.half + 0.55;
  for (const s of [-1, 1]) {
    const z = s * wide;
    for (const [w, h, y] of [[1, 1.1, -0.05], [0.78, 2.5, 1.5], [0.95, 0.16, 2.82]]) posts.push(place(paint(new RoundedBoxGeometry(w, h, w, 2, 0.06), w === 0.78 ? '#c98a72' : '#7d5263'), { at: [0, y, z] }));
    shine.push(place(paint(new THREE.SphereGeometry(0.22, 16, 12), '#ffdca6', 1.5), { at: [0, 3.12, z] }));
    for (let i = 0; i < 3; i++) shine.push(box(0.02, 1.7, 0.03, C.coral, { at: [0.4, 1.55, z + (i - 1) * 0.16] }, 1.5));
  }
  posts.push(paint(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 2.9, -wide), new THREE.Vector3(0, 4.6, 0), new THREE.Vector3(0, 2.9, wide)), 24, 0.09, 8), '#7d5263'));
  posts.push(box(0.14, 0.95, 3.9, '#3a2238', { at: [0, 3.62, 0] }));
  const sign = neonText('★ CREW TERRACE ★', '700 "Barlow Condensed"', C.gold, 0.92, 1.25);
  sign.rotation.y = Math.PI / 2;
  sign.position.set(0.1, 3.62, 0);
  const shade = new THREE.Mesh(merge(posts), solid);
  shade.castShadow = shade.receiveShadow = true;
  entry.add(sign, shade, new THREE.Mesh(merge(shine), glow));
  // A velvet rope between gold posts. It sinks into the ground for the crew.
  const rope = new THREE.Group();
  const reach = PATH.half - 0.15;
  const ropes = [-1, 0, 1].map((k) => place(paint(new THREE.SphereGeometry(0.075, 12, 8), C.gold), { at: [0, 1.05, k * reach] }));
  for (const k of [-1, 0, 1]) ropes.push(bar([0, 0, k * reach], [0, 1, k * reach], 0.035, C.gold, 1, 10), place(paint(new THREE.CylinderGeometry(0.17, 0.2, 0.05, 16), C.gold), { at: [0, 0.03, k * reach] }));
  for (const k of [0, 1]) {
    const a = new THREE.Vector3(0, 0.94, -reach + k * reach);
    const b = a.clone().setZ(k * reach);
    ropes.push(paint(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).setY(0.52), b), 14, 0.045, 8), '#b01f3a'));
  }
  rope.add(new THREE.Mesh(merge(ropes), solid));
  entry.add(rope);

  // ---- Plants and things lying about ----
  const leaf = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const plant = (geo: THREE.BufferGeometry, x: number, y: number, z: number, scale: number, turn: number, tilt = 0) => place(geo, { at: [x, y, z], scale, turn: [0, turn, tilt] });
  const grow = (geo: THREE.BufferGeometry, x: number, z: number, scale: number, turn: number, tilt = 0) => plant(geo, x, hillFloor(x, z) - 0.03, z, scale, turn, tilt);
  const green = [
    grow(palm(full, 21, full ? 26 : 18, full ? 30 : 20), -10.2, 6.6, 0.72, 2.4),
    grow(palm(full, 33, full ? 24 : 17, full ? 30 : 20), -9, 8.2, 0.56, 0.7, -0.5),
    grow(palm(full, 21, full ? 24 : 17, full ? 30 : 20), 7, 9.2, 0.62, 5),
    grow(umbrellaTree(4, full), -4.5, 15.5, 1.15, 0.4),
    grow(umbrellaTree(9, full), 4, 16.5, 0.85, 2.2),
    grow(umbrellaTree(4, full), -16, -4, 0.95, 3.6),
  ];
  const flowers: [number, number, number, number][] = [[-9.6, 4.2, 1, 0], [-6.9, 7.4, 1.15, 1], [-3.8, 7.5, 0.95, 0], [3.6, 7.6, 1.05, 1], [-9.8, -1.2, 0.85, 1], [-9.5, -6, 0.9, 0], [10.6, -3.6, 0.85, 1], [5, -10.4, 0.9, 0], [-5, -10.8, 1, 1], [13.5, -5, 0.9, 0], [11, 9.5, 1, 1], [16.5, -1.8, 0.8, 1]];
  for (const [x, z, s, kind] of flowers) green.push(grow(bloom(11 + kind, full), x, z, s, x * 2));
  // Dry grass between the stones, thinner towards the foot.
  const blades = tuft(8);
  for (let i = 0; i < (full ? 230 : 110); i++) {
    const a = rand() * Math.PI * 2;
    const t = lerp(-0.25, 0.95, rand() ** 1.2);
    const far = hillTop(a) + hillSlope(a) * t;
    const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
    if (fromPath(x, z) < PATH.half - 0.2 || CREW_CARS.some((q) => Math.abs(q.x - x) < 1.7 && Math.abs(q.z - z) < 3.5)) continue;
    green.push(grow(tinted(blades, rand()), x, z, lerp(0.6, 1.4, rand()), rand() * 6));
  }
  const plants = new THREE.Mesh(merge(green), leaf);
  plants.castShadow = plants.receiveShadow = true;
  group.add(plants);

  // Crates and a toolbox by the gate, and an old water tank behind.
  const crate = (x: number, y: number, z: number, s: number, turn: number) => {
    const parts = [box(s, s, s, '#6b4436', {})];
    for (const k of [-1, 1]) for (const j of [-1, 1]) {
      parts.push(box(s * 1.04, s * 0.12, s * 0.12, '#8a5c46', { at: [0, (k * s) / 2.15, (j * s) / 2.15] }), box(s * 0.12, s * 0.12, s * 1.04, '#8a5c46', { at: [(j * s) / 2.15, (k * s) / 2.15, 0] }), box(s * 0.12, s * 1.04, s * 0.12, '#8a5c46', { at: [(k * s) / 2.15, 0, (j * s) / 2.15] }));
      if (j > 0) parts.push(box(s * 1.2, s * 0.1, s * 0.05, '#7a503e', { at: [0, 0, (k * s) / 1.96], turn: [0, 0, 0.78] }));
    }
    body.push(place(merge(parts), { at: [x, y + s / 2, z], turn: [0, turn, 0] }));
  };
  const pile = PILE;
  const ground = hillHeight(pile.x, pile.z) - 0.12;
  crate(pile.x, ground, pile.z, 1.15, 0.15);
  crate(pile.x + 1.4, ground - 0.2, pile.z + 0.15, 1, -0.2);
  crate(pile.x + 0.3, ground + 1.15, pile.z, 0.7, 0.5);
  const lid = ground + 0.8;
  body.push(place(paint(new RoundedBoxGeometry(0.7, 0.3, 0.34, 2, 0.05), '#3a7f62'), { at: [pile.x + 1.4, lid + 0.15, pile.z + 0.15], turn: [0, 0.3, 0] }), bar([pile.x + 1.2, lid + 0.35, pile.z + 0.2], [pile.x + 1.6, lid + 0.35, pile.z + 0.1], 0.02, '#2b2430'));
  const tx = 10;
  const tz = 19;
  for (const [r, h, y, color] of [[1.5, 3, 2.6, '#6d4a52'], [1.56, 0.14, 1.3, '#4d3442'], [1.56, 0.14, 2.6, '#4d3442'], [1.56, 0.14, 3.9, '#4d3442']] as const) body.push(place(paint(new THREE.CylinderGeometry(r, r, h, 26), color), { at: [tx, y, tz] }));
  body.push(place(paint(new THREE.ConeGeometry(1.7, 0.6, 26), '#4d3442'), { at: [tx, 4.4, tz] }));
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) body.push(bar([tx + a * 1.15, -0.1, tz + b * 1.15], [tx + a, 1.15, tz + b], 0.11, '#4d3442', 1, 6));

  const shell = new THREE.Mesh(merge(body), solid);
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell, new THREE.Mesh(merge(lamps), glow));
  // Warm light on the ground, painted.
  const pool = poster(2, 2, (g, w, h) => {
    const f = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    f.addColorStop(0, 'rgb(255,186,112)');
    f.addColorStop(0.5, 'rgb(112,70,46)');
    f.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  }, { at: [0, H + 0.07, -0.5], turn: [-Math.PI / 2, 0, 0], scale: [10.4, 8.8, 1] }, 0.34);
  Object.assign(pool.material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  pool.renderOrder = 2;
  group.add(pool);

  // ---- The boulder line nobody crosses, except through the gate ----
  const world = (b: Block): Block => ({ ...b, ...fromTerrace(b.x, b.z), turn: TERRACE.turn + b.turn });
  const line: { x: number; z: number }[] = [];
  const open = Math.asin(PATH.half / CREW_GATE);
  for (let i = 0; i <= 48; i++) {
    const a = PATH.turn + lerp(open, Math.PI * 2 - open, i / 48);
    const far = hillTop(a) + hillSlope(a) * CREW_LINE;
    line.push({ x: Math.cos(a) * far, z: Math.sin(a) * far });
  }
  const fence = line.slice(1).map((b, i) => {
    const a = line[i];
    return world({ ...block((a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(b.x - a.x, b.z - a.z) + 0.3, 0.9), turn: -Math.atan2(b.z - a.z, b.x - a.x) });
  });
  return {
    group,
    stones,
    walls: [
      ...fence,
      world(block(pile.x + 0.7, pile.z + 0.1, 2.7, 1.3)),
      world(block(tx, tz, 3, 3)),
      ...CREW_CARS.map((q) => world(block(q.x, q.z, 2.05, q.type === 'regent' ? 5.9 : 4.9))),
    ],
    gate: {
      room: 'terrace',
      amount: 0,
      block: world({ ...block(mouth.x, mouth.z, 0.5, PATH.half * 2 + 0.3), turn: -PATH.turn }),
      panels: [{ mesh: rope, slide: new THREE.Vector3(0, -1.3, 0), home: rope.position.clone() }],
    },
  };
}

/** A copy of a grass clump in one of a few dry colors. */
function tinted(geo: THREE.BufferGeometry, pick: number) {
  const g = geo.clone();
  const tint = new THREE.Color(['#c9a58c', '#9aa57a', '#b98f7f', '#8fa78a'][Math.floor(pick * 4)]);
  const q = g.getAttribute('color');
  for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) * tint.r, q.getY(i) * tint.g, q.getZ(i) * tint.b);
  return g;
}
