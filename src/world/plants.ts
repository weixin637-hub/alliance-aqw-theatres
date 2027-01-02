import * as THREE from 'three';
import { terraceHeight } from '../../shared/layout.ts';
import { groundHeight } from './land';
import { lerp, loft, matrixOf, merge, noise, paint, place, rng } from './util';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A tube along a path, with optional ribs like those on a cactus. */
function stem(path: THREE.Vector3[], radius: (t: number) => number, color: (t: number, rib: number) => THREE.Color, opts: { around?: number; steps?: number; ribs?: number; depth?: number } = {}) {
  const { around = 20, steps = 18, ribs = 0, depth = 0 } = opts;
  const line = new THREE.CatmullRomCurve3(path);
  const frames = line.computeFrenetFrames(steps);
  const frameAt = (t: number) => Math.round(t * steps);
  const colors: THREE.Color[][] = [];
  const rings = Array.from({ length: steps + 1 }, (_, s) => {
    // Cactus rings crowd towards the tip, so the rounded top stays round.
    const t = ribs ? 1 - Math.pow(1 - s / steps, 2) : s / steps;
    const o = line.getPointAt(t);
    const shades: THREE.Color[] = [];
    const ring = Array.from({ length: around }, (_, i) => {
      const a = (i / around) * Math.PI * 2;
      const rib = ribs ? Math.cos(a * ribs) * 0.5 + 0.5 : 0.5;
      const r = radius(t) * (1 - depth + depth * 2 * rib);
      shades.push(color(t, rib));
      return o.clone().addScaledVector(frames.normals[frameAt(t)], Math.cos(a) * r).addScaledVector(frames.binormals[frameAt(t)], Math.sin(a) * r).toArray();
    });
    colors.push(shades);
    return ring;
  });
  return loft(rings, { color: (r, i) => colors[r][i] });
}

const cactusDark = new THREE.Color('#1f5a55');
const cactusLight = new THREE.Color('#93c9a0');
const cactusShade = (_: number, rib: number) => cactusDark.clone().lerp(cactusLight, rib);
/** Rounds off the tip of a cactus arm. */
const dome = (r: number, from = 0.86) => (t: number) => (t < from ? r : r * Math.sqrt(Math.max(0.0004, 1 - Math.pow((t - from) / (1 - from), 2))));

function saguaro(seed: number, full: boolean) {
  const rand = rng(seed);
  const tall = lerp(4.6, 6.6, rand());
  const look = { around: full ? 33 : 22, steps: full ? 14 : 9, ribs: 11, depth: 0.1 };
  const parts = [stem([V(0, -0.3, 0), V(0.05, tall * 0.5, 0.03), V(0, tall, 0)], dome(0.36, 0.93), cactusShade, look)];
  const arms = 2 + Math.floor(rand() * 3);
  let a = rand() * 6;
  for (let i = 0; i < arms; i++) {
    a += Math.PI * lerp(0.6, 1.15, rand());
    const y = tall * lerp(0.3, 0.55, rand());
    const out = lerp(0.85, 1.25, rand());
    const up = lerp(1.1, 2.6, rand());
    const x = Math.cos(a);
    const z = Math.sin(a);
    parts.push(
      stem([V(0, y, 0), V(x * out * 0.6, y + 0.02, z * out * 0.6), V(x * out, y + 0.42, z * out), V(x * out * 1.04, y + 0.5 + up, z * out * 1.04)], dome(0.235, 0.88), cactusShade, { ...look, around: full ? 24 : 16, steps: full ? 13 : 8, ribs: 8 }),
    );
  }
  return merge(parts);
}

function barrelCluster(seed: number, full: boolean) {
  const rand = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const r = lerp(0.2, 0.42, rand());
    const h = r * lerp(1.5, 2.3, rand());
    const a = i * 1.35 + rand();
    const d = i === 0 ? 0 : lerp(0.45, 0.75, rand());
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    parts.push(
      stem([V(x, -0.1, z), V(x, h * 0.5, z), V(x, h, z)], (t) => r * Math.sqrt(Math.max(0.002, 1 - Math.pow(Math.abs(t * 1.55 - 0.55), 2.6))), cactusShade, { around: full ? 36 : 24, steps: full ? 10 : 7, ribs: 12, depth: 0.1 }),
    );
    for (let k = 0; k < 4; k++) {
      const b = k * 1.57 + rand();
      parts.push(place(paint(new THREE.ConeGeometry(0.055, 0.13, 6), '#ff7d8f'), { at: [x + Math.cos(b) * r * 0.36, h + 0.02, z + Math.sin(b) * r * 0.36], turn: [Math.PI + Math.sin(b) * 0.35, 0, -Math.cos(b) * 0.35] }));
    }
  }
  return merge(parts);
}

/** One flat leaf as two triangles, tapered to a point. */
function blade(out: number[], col: number[], root: THREE.Vector3, tip: THREE.Vector3, side: THREE.Vector3, droop: number, a: THREE.Color, b: THREE.Color) {
  const mid = root.clone().lerp(tip, 0.45);
  mid.y += droop;
  const l = mid.clone().add(side);
  const r = mid.clone().sub(side);
  for (const [p, c] of [[root, a], [l, a], [r, a], [l, a], [tip, b], [r, a]] as const) {
    out.push(p.x, p.y, p.z);
    col.push(c.r, c.g, c.b);
  }
}
function bladesToGeometry(pos: number[], col: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

export function palm(full: boolean, seed: number, fronds: number, leaflets: number) {
  const rand = rng(seed);
  const tall = lerp(8.5, 11.5, rand());
  const lean = lerp(0.4, 1.9, rand());
  const bark = [new THREE.Color('#4b3b52'), new THREE.Color('#94808f')];
  const trunk = stem(
    [V(0, -0.4, 0), V(lean * 0.25, tall * 0.35, 0), V(lean * 0.6, tall * 0.7, 0.1), V(lean, tall, 0)],
    (t) => lerp(0.33, 0.19, t) * (1 + 0.5 * Math.pow(1 - t, 14)) * (1 + 0.07 * Math.sign(Math.sin(t * 190))),
    (t) => bark[0].clone().lerp(bark[1], Math.sin(t * 190) * 0.5 + 0.5),
    { around: full ? 10 : 7, steps: full ? 50 : 30 },
  );
  const pos: number[] = [];
  const col: number[] = [];
  const dark = new THREE.Color('#1e4a50');
  const mid = new THREE.Color('#3f8272');
  const dry = new THREE.Color('#9a7566');
  const top = V(lean, tall + 0.1, 0);
  for (let f = 0; f < fronds; f++) {
    const a = f * 2.39996 + rand() * 0.3;
    const age = f / fronds; // young fronds stand up, old ones hang
    const len = lerp(2.9, 3.9, rand()) * (age > 0.82 ? 0.72 : 1);
    const lift = lerp(1.05, -0.75, age);
    const dir = V(Math.cos(a), 0, Math.sin(a));
    const across = V(-dir.z, 0, dir.x);
    const at = (t: number) => top.clone().addScaledVector(dir, len * Math.sin(Math.min(t, 1) * lerp(1.15, 1.5, age)) * 0.95).add(V(0, lift * len * 0.62 * t - len * 0.72 * t * t, 0));
    const leaf = age > 0.82 ? dry : dark.clone().lerp(mid, 1 - age * 0.8);
    const tipColor = leaf.clone().lerp(dry, 0.28);
    for (let i = 0; i < leaflets; i++) {
      const t = lerp(0.1, 0.99, i / (leaflets - 1));
      const o = at(t);
      const fwd = at(t + 0.03).sub(o).normalize();
      const size = 0.98 * Math.pow(Math.sin(Math.PI * lerp(0.13, 0.93, t)), 0.65);
      for (const s of [-1, 1]) {
        const tip = o.clone().addScaledVector(across, s * size * 0.72).addScaledVector(fwd, size * 0.62).add(V(0, -size * 0.34 - rand() * 0.07, 0));
        blade(pos, col, o, tip, fwd.clone().multiplyScalar(0.052), 0.05, leaf, tipColor);
      }
    }
  }
  return merge([trunk, bladesToGeometry(pos, col)]);
}

/** A Joshua tree: forked arms that end in balls of spikes. */
function joshua(seed: number, spikes: number) {
  const rand = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const pos: number[] = [];
  const col: number[] = [];
  const bark = [new THREE.Color('#3b2c40'), new THREE.Color('#77606f')];
  const leafA = new THREE.Color('#2f6660');
  const leafB = new THREE.Color('#9dbb84');
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, r: number, len: number, level: number) => {
    const end = from.clone().addScaledVector(dir, len);
    const mid = from.clone().lerp(end, 0.5).add(V((rand() - 0.5) * 0.2, 0.05, (rand() - 0.5) * 0.2));
    parts.push(stem([from, mid, end], (t) => r * lerp(1, 0.76, t) * (1 + 0.12 * noise(t * 9, r * 40)), (t) => bark[0].clone().lerp(bark[1], Math.sin(t * 40) * 0.5 + 0.5), { around: 9, steps: 7 }));
    if (level === 0) {
      for (let i = 0; i < spikes; i++) {
        const y = 1 - (i / spikes) * 1.55;
        const a = i * 2.39996;
        const q = Math.sqrt(Math.max(0, 1 - y * y));
        const n = V(Math.cos(a) * q, y, Math.sin(a) * q);
        const side = V(-n.z, 0, n.x).normalize().multiplyScalar(0.03);
        blade(pos, col, end.clone().addScaledVector(n, 0.03), end.clone().addScaledVector(n, lerp(0.42, 0.56, rand())), side, 0, leafA, leafB);
      }
      return;
    }
    const kids = level > 1 ? 3 : 2;
    const spin = rand() * 6;
    for (let k = 0; k < kids; k++) {
      const a = spin + (k / kids) * Math.PI * 2;
      grow(end.clone().addScaledVector(dir, -r * 0.4), dir.clone().multiplyScalar(0.75).add(V(Math.cos(a) * 0.72, 0.3, Math.sin(a) * 0.72)).normalize(), r * 0.72, len * lerp(0.58, 0.8, rand()), level - 1);
    }
  };
  grow(V(0, -0.2, 0), V(0.06, 1, 0.02).normalize(), 0.27, 1.75, 3);
  return merge([...parts, bladesToGeometry(pos, col)]);
}

/** A flat-topped desert tree: forked grey branches under wide green cushions. */
export function umbrellaTree(seed: number, full: boolean) {
  const rand = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const bark = [new THREE.Color('#3a2d3c'), new THREE.Color('#6d5a62')];
  const low = new THREE.Color('#2f5a3c');
  const high = new THREE.Color('#8fb04a');
  const limb = (from: THREE.Vector3, to: THREE.Vector3, r: number, tip: number) => parts.push(stem([from, from.clone().lerp(to, 0.5).add(V((rand() - 0.5) * 0.25, 0.12, (rand() - 0.5) * 0.25)), to], (t) => lerp(r, tip, t), (t) => bark[0].clone().lerp(bark[1], t), { around: 7, steps: 7 }));
  const cushion = (at: THREE.Vector3, r: number) => {
    const g = new THREE.SphereGeometry(1, full ? 18 : 12, full ? 9 : 6);
    const p = g.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i));
      const k = 1 + noise(v.x * 2.4 + at.x, v.y * 2, v.z * 2.4 + at.z) * 0.34;
      p.setXYZ(i, at.x + v.x * r * k, at.y + (v.y > 0 ? v.y * 0.34 : v.y * 0.13) * r * k, at.z + v.z * r * k);
      low.clone().lerp(high, Math.max(0, Math.min(1, v.y * 0.8 + 0.25 + noise(v.x * 6, v.z * 6, at.x) * 0.5))).toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    parts.push(g);
  };
  const fork = V(0.1, 1.1, 0);
  limb(V(0, -0.3, 0), fork, 0.24, 0.19);
  const arms = 6;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + rand() * 0.5;
    const out = i === 0 ? 0.35 : lerp(1.1, 1.9, rand());
    const top = V(Math.cos(a) * out, lerp(3.3, 4.3, rand()), Math.sin(a) * out);
    limb(fork, top, 0.13, 0.05);
    cushion(top, lerp(0.95, 1.5, rand()));
  }
  return merge(parts);
}

/** Tall flower spikes, coral or violet, over a cushion of narrow leaves. */
export function bloom(seed: number, full: boolean) {
  const rand = rng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const petals = (seed % 2 ? ['#ff6f52', '#ff9a6b', '#e8445a'] : ['#b06ad8', '#e07ab8', '#7d6ae0']).map((c) => new THREE.Color(c));
  const leafA = new THREE.Color('#244f4a');
  const leafB = new THREE.Color('#6f9c62');
  for (let i = 0; i < (full ? 44 : 26); i++) {
    const a = i * 2.39996;
    const d = V(Math.cos(a), lerp(1.5, 0.35, i / 44), Math.sin(a)).normalize();
    blade(pos, col, V(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1), d.multiplyScalar(lerp(0.55, 0.95, rand())), V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.035), 0.08, leafA, leafB);
  }
  for (let s = 0; s < 9; s++) {
    const a = s * 2.39996;
    const r = 0.12 + rand() * 0.42;
    const tall = lerp(0.95, 1.75, rand());
    const root = V(Math.cos(a) * r, 0.1, Math.sin(a) * r);
    const tip = V(Math.cos(a) * r * 1.35, tall, Math.sin(a) * r * 1.35);
    blade(pos, col, root, tip, V(0.012, 0, 0.012), 0, leafA, leafB);
    const n = full ? 30 : 16;
    for (let i = 0; i < n; i++) {
      const t = lerp(0.42, 1, i / n);
      const b = i * 2.39996;
      const at = root.clone().lerp(tip, t);
      const size = lerp(0.13, 0.035, (t - 0.42) / 0.58);
      blade(pos, col, at, at.clone().add(V(Math.cos(b) * size, size * 0.5, Math.sin(b) * size)), V(-Math.sin(b), 0, Math.cos(b)).multiplyScalar(size * 0.4), 0.01, petals[s % 3], petals[(s + 1) % 3]);
    }
  }
  return bladesToGeometry(pos, col);
}

function agave(seed: number) {
  const rand = rng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const a0 = new THREE.Color('#2f6469');
  const a1 = new THREE.Color('#c9a2b0');
  for (let i = 0; i < 30; i++) {
    const a = i * 2.39996;
    const up = lerp(1.3, 0.16, i / 30);
    const len = lerp(0.55, 0.82, rand());
    const d = V(Math.cos(a), up, Math.sin(a)).normalize();
    blade(pos, col, V(0, 0.02, 0), d.clone().multiplyScalar(len), V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.075), 0.03, a0, a1);
  }
  return bladesToGeometry(pos, col);
}

export function tuft(seed: number) {
  const rand = rng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const a0 = new THREE.Color('#54405f');
  const a1 = new THREE.Color('#ffffff');
  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * 0.16;
    const root = V(Math.cos(a) * r, 0, Math.sin(a) * r);
    const lean = lerp(0.08, 0.34, rand());
    blade(pos, col, root, V(Math.cos(a) * (r + lean), lerp(0.2, 0.46, rand()), Math.sin(a) * (r + lean)), V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.013), 0.03, a0, a1);
  }
  const geo = bladesToGeometry(pos, col);
  // Light grass like the ground below it, so tufts never turn into dark blots.
  const n = geo.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return geo;
}

interface Spot { x: number; z: number; s: number; turn: number; sink?: number }

function scatter(geo: THREE.BufferGeometry, mat: THREE.Material, spots: Spot[], shadow: boolean, tint?: (i: number) => THREE.Color) {
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  spots.forEach((p, i) => {
    mesh.setMatrixAt(i, matrixOf({ at: [p.x, groundHeight(p.x, p.z) + terraceHeight(p.x, p.z) - (p.sink ?? 0), p.z], turn: [0, p.turn, 0], scale: p.s }));
    if (tint) mesh.setColorAt(i, tint(i));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export function makePlants(full: boolean, keepClear: (x: number, z: number) => boolean) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const rand = rng(404);
  const spot = (x: number, z: number, s = 1): Spot => ({ x, z, s: s * lerp(0.88, 1.14, rand()), turn: rand() * 6.28 });

  // Hand-placed plants frame the main views; the rest are scattered.
  group.add(
    scatter(palm(full, 1, full ? 30 : 22, full ? 34 : 22), mat, [spot(-22, -37, 1.25), spot(21, -43, 1.3), spot(43.5, -17, 1.1), spot(-57, -12, 1.1)], true),
    scatter(palm(full, 7, full ? 28 : 20, full ? 34 : 22), mat, [spot(-27, -41, 1.05), spot(25.5, -38, 1), spot(36, 10, 1.1), spot(-55, 24, 0.9)], true),
  );
  const ring = (count: number, r0: number, r1: number, size: [number, number], sink = 0) => {
    const list: Spot[] = [];
    while (list.length < count) {
      const a = rand() * Math.PI * 2;
      const r = lerp(r0, r1, Math.sqrt(rand()));
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!keepClear(x, z)) list.push({ x, z, s: lerp(size[0], size[1], rand()), turn: rand() * 6.28, sink });
    }
    return list;
  };
  const many = full ? 1 : 0.5;
  group.add(
    scatter(saguaro(3, full), mat, [spot(-17, -35.5, 0.95), spot(24, -30, 1.05), spot(-30, -21, 1.1), ...ring(8 * many, 50, 95, [0.7, 1.2])], true),
    scatter(saguaro(12, full), mat, [spot(-31, -29, 0.8), spot(18, -34.5, 0.72), spot(43, -2, 1.15), ...ring(8 * many, 50, 100, [0.7, 1.2])], true),
    scatter(joshua(5, full ? 90 : 46), mat, [spot(-38, -23, 1.15), spot(36, -36, 1.2), spot(-46, 31, 1.2), ...ring(6 * many, 52, 90, [0.8, 1.35])], true),
    scatter(barrelCluster(2, full), mat, [spot(-20, -30, 1.3), spot(22.5, -31, 1.2), spot(-22.5, -15, 1.1), spot(25, -25.5, 1), spot(21, 34.5, 1.1), ...ring(8 * many, 44, 70, [0.8, 1.3])], false),
  );
  const planter: Spot[] = Array.from({ length: 19 }, (_, i) => ({ x: -14 + i * 1.55, z: -36.8, s: 1 + rand() * 0.5, turn: rand() * 6, sink: -0.9 }));
  group.add(scatter(agave(4), mat, [...planter, ...ring(Math.round(46 * many), 34, 80, [0.8, 1.7])], false));

  const grassColors = ['#c39aa0', '#8fa79a', '#b58f7f', '#9a86ad', '#7fa59b'].map((h) => new THREE.Color(h));
  const clumps = ring(full ? 130 : 60, 14, 74, [1, 1]);
  const grass: Spot[] = [];
  const perClump = full ? 13 : 8;
  for (const c of clumps) {
    for (let i = 0; i < perClump; i++) {
      const a = rand() * 6.28;
      const r = Math.pow(rand(), 0.7) * 2.3;
      const x = c.x + Math.cos(a) * r;
      const z = c.z + Math.sin(a) * r;
      if (!keepClear(x, z)) grass.push({ x, z, s: lerp(0.7, 1.7, rand()), turn: rand() * 6.28 });
    }
  }
  group.add(scatter(tuft(8), mat, grass, false, (i) => grassColors[i % grassColors.length]));
  return group;
}

export { scatter, type Spot };
