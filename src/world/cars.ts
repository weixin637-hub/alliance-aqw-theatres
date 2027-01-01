import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C } from './palette';
import { bar, box, curve, lerp, loft, matrixOf, merge, paint, place } from './util';

/**
 * Three original 1950s-style cars. Each body is a skin stretched over about a
 * hundred cross-sections, so the shape comes from a few measured curves.
 * Cars point towards -Z. Units are metres.
 */
type Curve = [number, number][];
interface Spec {
  length: number;
  halfWidth: Curve;
  shoulder: Curve;
  deck: Curve;
  fin: Curve;
  wheels: [number, number];
  /** An open area in the body: the seats of a convertible, or a pickup's bed. */
  well?: { from: number; to: number; floor: number; color: string };
  cabin?: { front: number; back: number; roofFront: number; roofBack: number; height: number };
  windshield?: { z: number; height: number };
  trim: { from: number; to: number; dip: number };
  tail: 'rocket' | 'bar' | 'stack';
}

const WHEEL = 0.345;
const white = new THREE.Color('#ffffff');
const black = new THREE.Color('#08070c');

const SPECS: Record<CarType, Spec> = {
  convertible: {
    length: 5.5,
    halfWidth: [[-2.75, 0.8], [-2.5, 0.92], [-1.6, 0.98], [0, 0.99], [1.5, 0.98], [2.4, 0.93], [2.75, 0.84]],
    shoulder: [[-2.75, 0.74], [-2.4, 0.83], [-1, 0.88], [0.6, 0.86], [1.6, 0.9], [2.75, 0.86]],
    deck: [[-2.75, 0.78], [-2.3, 0.93], [-1, 0.99], [1.3, 0.97], [2.2, 0.93], [2.75, 0.84]],
    fin: [[-2.75, 0.01], [0.4, 0.01], [1.4, 0.07], [2.4, 0.31], [2.75, 0.36]],
    wheels: [-1.72, 1.62],
    well: { from: -0.72, to: 1.22, floor: 0.42, color: '#2a1c2a' },
    windshield: { z: -0.78, height: 0.47 },
    trim: { from: -2.35, to: 2.5, dip: 0.1 },
    tail: 'rocket',
  },
  coupe: {
    length: 5.3,
    halfWidth: [[-2.65, 0.84], [-2.4, 0.94], [-1.5, 0.98], [0, 0.97], [1.4, 0.99], [2.3, 0.95], [2.65, 0.84]],
    shoulder: [[-2.65, 0.78], [-2.3, 0.87], [-0.8, 0.91], [1, 0.92], [2.1, 0.88], [2.65, 0.78]],
    deck: [[-2.65, 0.82], [-2.2, 0.98], [-0.9, 1.05], [1.2, 1.05], [2.1, 0.97], [2.65, 0.8]],
    fin: [[-2.65, 0.02], [0.7, 0.02], [1.8, 0.1], [2.65, 0.15]],
    wheels: [-1.66, 1.55],
    cabin: { front: -0.95, back: 1.35, roofFront: -0.36, roofBack: 0.78, height: 0.52 },
    trim: { from: -2.3, to: 2.4, dip: 0.17 },
    tail: 'bar',
  },
  pickup: {
    length: 5.1,
    halfWidth: [[-2.55, 0.8], [-2.25, 0.93], [-1.4, 0.98], [-0.3, 0.92], [0.5, 0.92], [1.4, 0.97], [2.3, 0.93], [2.55, 0.9]],
    shoulder: [[-2.55, 0.86], [-2.2, 0.97], [-0.8, 1.02], [0.4, 1.02], [0.7, 0.98], [2.55, 0.98]],
    deck: [[-2.55, 0.95], [-2.2, 1.12], [-1, 1.2], [0.4, 1.12], [0.7, 0.99], [2.55, 0.99]],
    fin: [[-2.55, 0.015], [2.55, 0.02]],
    wheels: [-1.6, 1.5],
    well: { from: 0.68, to: 2.42, floor: 0.62, color: '#6d4a42' },
    cabin: { front: -0.98, back: 0.56, roofFront: -0.55, roofBack: 0.44, height: 0.6 },
    trim: { from: -2.1, to: 0.5, dip: 0 },
    tail: 'stack',
  },
};

export type CarType = 'convertible' | 'coupe' | 'pickup';
export const CAR_TYPES: CarType[] = ['convertible', 'coupe', 'pickup'];

function bodyShape(s: Spec, q: number) {
  const hw = curve(s.halfWidth);
  const sh = curve(s.shoulder);
  const dk = curve(s.deck);
  const fn = curve(s.fin);
  const half = s.length / 2;
  const zs: number[] = [];
  const steps = Math.round(104 * q);
  for (let i = 0; i <= steps; i++) zs.push(-half + (s.length * i) / steps);
  if (s.well) for (const z of [s.well.from, s.well.to]) zs.push(z - 0.004, z + 0.004);
  zs.sort((a, b) => a - b);

  const well = s.well;
  const wellColor = new THREE.Color(well?.color ?? '#000');
  const colors: THREE.Color[][] = [];
  const rings = zs.map((z) => {
    let base = lerp(0.27, 0.42, Math.pow(Math.abs(z) / half, 8));
    for (const wz of s.wheels) {
      const reach = WHEEL + 0.075;
      const d = Math.abs(z - wz);
      if (d < reach) base = Math.max(base, WHEEL + Math.sqrt(reach * reach - d * d) * 0.94);
    }
    const w = hw(z);
    const top = sh(z);
    const crown = dk(z);
    const fin = fn(z);
    const open = well && z > well.from && z < well.to;
    const side: [number, number, THREE.Color][] = [
      [0, base, black],
      [w * 0.8, base, black],
      [w * 0.95, base, black],
      [w * 0.985, lerp(base, top, 0.12), white],
      [w, lerp(base, top, 0.52), white],
      [w * 0.985, top - 0.1, white],
      [w * 0.96, top + fin - 0.025, white],
      [w * 0.925, top + fin, white],
      [w * 0.89, top + fin - 0.02, white],
      [w * 0.84, top + fin * 0.12, white],
      ...((open
        ? [
            [w * 0.81, top - 0.02, wellColor],
            [w * 0.79, well.floor, wellColor],
            [w * 0.4, well.floor, wellColor],
            [0, well.floor, wellColor],
          ]
        : [
            [w * 0.8, lerp(top, crown, 0.2), white],
            [w * 0.66, lerp(top, crown, 0.62), white],
            [w * 0.36, lerp(top, crown, 0.93), white],
            [0, crown, white],
          ]) as [number, number, THREE.Color][]),
    ];
    const mirrored = side.slice(1, -1).reverse().map(([x, y, c]) => [-x, y, c] as [number, number, THREE.Color]);
    const all = [...side, ...mirrored];
    colors.push(all.map((q) => q[2]));
    return all.map(([x, y]) => [x, y, z] as THREE.Vector3Tuple);
  });
  // Close both ends with shrinking copies of the last ring.
  const cap = (ring: THREE.Vector3Tuple[], dir: number) => {
    const midY = (ring[0][1] + Math.max(...ring.map((q) => q[1]))) / 2;
    return [0.94, 0.0].map((k, i) => ring.map(([x, y, z]) => [x * k, midY + (y - midY) * k, z + dir * (i ? 0.05 : 0.045)] as THREE.Vector3Tuple));
  };
  const front = cap(rings[0], -1).reverse();
  const back = cap(rings[rings.length - 1], 1);
  const allRings = [...front, ...rings, ...back];
  const allColors = [colors[0], colors[0], ...colors, colors[colors.length - 1], colors[colors.length - 1]].map((ring, r) =>
    r < 2 || r >= allRings.length - 2 ? ring.map(() => white) : ring,
  );
  const geo = loft(allRings, { crease: 0.62, color: (r, i) => allColors[r][i] });
  return { geo, hw, sh, dk, fn };
}

/** A rounded rectangle seen from above. */
function outline(front: number, back: number, halfW: number, y: number, n = 44) {
  const ring: THREE.Vector3Tuple[] = [];
  const cz = (front + back) / 2;
  const rz = (back - front) / 2;
  const e = 2 / 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ring.push([-Math.sign(c) * Math.pow(Math.abs(c), e) * halfW, y, cz + Math.sign(s) * Math.pow(Math.abs(s), e) * rz]);
  }
  return ring;
}

/** `q` from 0 to 1 sets how finely the curves are divided. */
export function buildCar(type: CarType, q = 1) {
  const seg_ = (sides: number) => Math.max(5, Math.round(sides * q));
  const s = SPECS[type];
  const half = s.length / 2;
  const shape = bodyShape(s, q);
  const { hw, sh, dk } = shape;
  const body = [shape.geo];
  const soft: THREE.BufferGeometry[] = [];
  const chrome: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];

  // Wheels with whitewall tyres.
  for (const wz of s.wheels) {
    for (const side of [-1, 1]) {
      const x = side * (hw(wz) - 0.16);
      const on = (r: number, w: number, color: string, out: number, seg = seg_(26)) =>
        place(paint(new THREE.CylinderGeometry(r, r, w, seg), color), { at: [x + side * out, WHEEL, wz], turn: [0, 0, Math.PI / 2] });
      soft.push(on(WHEEL, 0.2, '#15131a', 0));
      soft.push(on(WHEEL * 0.8, 0.205, '#d9cfc8', 0.003));
      soft.push(on(WHEEL * 0.61, 0.21, '#15131a', 0.005));
      chrome.push(on(WHEEL * 0.55, 0.215, '#ffffff', 0.008));
      chrome.push(
        place(paint(new THREE.SphereGeometry(WHEEL * 0.3, seg_(14), seg_(7)), '#ffffff'), { at: [x + side * 0.1, WHEEL, wz], scale: [0.45, 1, 1] }),
      );
    }
  }

  // Closed cabin: dark glass, thin pillars and a pale roof.
  if (s.cabin) {
    const c = s.cabin;
    const y0 = Math.min(dk(c.front), dk(c.back)) - 0.07;
    const y1 = y0 + c.height + 0.05;
    const low = outline(c.front, c.back, hw(0) * 0.84, y0);
    const high = outline(c.roofFront, c.roofBack, hw(0) * 0.67, y1);
    const midRing = low.map((p, i) => p.map((v, k) => lerp(v, high[i][k], 0.55) + (k === 0 ? Math.sign(v) * 0.018 : 0)) as THREE.Vector3Tuple);
    glass.push(paint(loft([high, midRing, low]), '#ffffff'));
    const over = (grow: number, y: number) => outline(c.roofFront - grow, c.roofBack + grow, hw(0) * 0.67 + grow, y);
    const crown: THREE.Vector3Tuple = [0, y1 + 0.112, (c.roofFront + c.roofBack) / 2];
    const roof = loft([
      over(0, 0).map(() => crown),
      over(-0.3, y1 + 0.105),
      over(-0.17, y1 + 0.095),
      over(-0.03, y1 + 0.065),
      over(0.035, y1 + 0.02),
      over(0.03, y1 - 0.02),
      over(-0.06, y1 - 0.02),
    ]);
    soft.push(paint(roof, C.cream));
    const n = low.length;
    const pillars = type === 'pickup' ? [5, 17, 27, 39] : [5, 17, 27, 39, 0, 22];
    for (const i of pillars) {
      const out = (p: THREE.Vector3Tuple): THREE.Vector3Tuple => [p[0] * 1.008, p[1], p[2]];
      const wide = i === 5 || i === 17 ? 0.05 : 0.028;
      (i % 22 === 0 ? chrome : body).push(bar(out(low[i % n]), out(high[i % n]), wide, '#ffffff', 1, 6));
    }
    const belt = new THREE.CatmullRomCurve3(outline(c.front - 0.01, c.back + 0.01, hw(0) * 0.845, y0 + 0.055).map((p) => new THREE.Vector3(...p)), true);
    chrome.push(paint(new THREE.TubeGeometry(belt, seg_(80), 0.014, 4, true), '#ffffff'));
  }

  // Convertible: raked windshield, bench seats and a wheel.
  if (s.windshield && s.well) {
    const { z, height } = s.windshield;
    const y0 = dk(z) - 0.06;
    const arc = (back: number, spread: number, y: number) =>
      Array.from({ length: 15 }, (_, i) => {
        const a = lerp(-1, 1, i / 14);
        return [a * spread, y, z + back + Math.pow(Math.abs(a), 3) * 0.36] as THREE.Vector3Tuple;
      });
    const low = arc(-0.06, 0.78, y0);
    const high = arc(0.24, 0.66, y0 + height);
    glass.push(paint(loft([high, low], { closed: false }), '#ffffff'));
    for (const edge of [high, low]) {
      chrome.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge.map((p) => new THREE.Vector3(...p))), seg_(24), 0.019, 5), '#ffffff'));
    }
    for (const i of [0, 14]) chrome.push(bar(low[i], high[i], 0.019, '#ffffff'));
    for (const [at, high2] of [[0.18, 0.58], [0.98, 0.56]] as const) {
      soft.push(place(paint(new RoundedBoxGeometry(1.44, 0.2, 0.52, 2, 0.07), C.cream), { at: [0, s.well.floor + 0.18, at] }));
      soft.push(place(paint(new RoundedBoxGeometry(1.44, high2, 0.17, 2, 0.07), C.cream), { at: [0, s.well.floor + 0.34, at + 0.24], turn: [0.16, 0, 0] }));
      for (let i = -3; i <= 3; i++) soft.push(box(0.016, high2 * 0.78, 0.02, '#c98f86', { at: [i * 0.2, s.well.floor + 0.36, at + 0.155], turn: [0.16, 0, 0] }));
    }
    soft.push(place(paint(new RoundedBoxGeometry(1.5, 0.17, 0.2, 2, 0.05), '#efe0cc'), { at: [0, 0.84, -0.6] }));
    soft.push(place(paint(new THREE.TorusGeometry(0.18, 0.016, 6, 22), '#f8eddc'), { at: [-0.38, 0.9, -0.34], turn: [-0.5, 0, 0] }));
    soft.push(bar([-0.38, 0.78, -0.62], [-0.38, 0.9, -0.34], 0.02, '#3a3240'));
  }
  if (type === 'pickup' && s.well) {
    for (let i = -3; i <= 3; i++) soft.push(box(0.19, 0.02, 1.7, i % 2 ? '#86604f' : '#7a5547', { at: [i * 0.205, s.well.floor + 0.012, 1.55] }));
  }

  // Bright strip along each side.
  const t = s.trim;
  for (const side of [-1, 1]) {
    const line = Array.from({ length: 20 }, (_, i) => {
      const z = lerp(t.from, t.to, i / 19);
      const y = sh(z) - 0.17 - t.dip * Math.sin((i / 19) * Math.PI);
      return new THREE.Vector3(side * (hw(z) * 0.996 + 0.004), y, z);
    });
    chrome.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), seg_(34), 0.018, 4), '#ffffff'));
    const sill = [-0.95, 0.9].map((z) => [side * hw(z) * 0.985, 0.31, z] as THREE.Vector3Tuple);
    chrome.push(bar(sill[0], sill[1], 0.026, '#ffffff'));
    chrome.push(bar([side * (hw(-0.1) + 0.01), sh(-0.1) - 0.1, 0.02], [side * (hw(0.1) + 0.01), sh(0.1) - 0.1, 0.16], 0.014, '#ffffff'));
    // Door mirror.
    chrome.push(place(paint(new THREE.SphereGeometry(0.065, seg_(11), seg_(7)), '#ffffff'), { at: [side * (hw(-0.6) + 0.05), sh(-0.6) + 0.1, -0.62], scale: [1, 0.8, 0.6] }));
  }

  // Bumpers that wrap around the corners.
  const bumper = (z: number, dir: number, y: number) => {
    const w = hw(z) + 0.05;
    const line = [
      [-w - 0.01, y + 0.01, z - dir * 0.42],
      [-w, y, z - dir * 0.05],
      [-w * 0.8, y, z + dir * 0.12],
      [0, y, z + dir * 0.18],
      [w * 0.8, y, z + dir * 0.12],
      [w, y, z - dir * 0.05],
      [w + 0.01, y + 0.01, z - dir * 0.42],
    ].map((v) => new THREE.Vector3(...(v as THREE.Vector3Tuple)));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), seg_(40), 0.085, seg_(10));
    chrome.push(paint(tube, '#ffffff'));
    for (const x of [-0.42, 0.42]) {
      chrome.push(place(paint(new THREE.SphereGeometry(0.095, seg_(12), seg_(9)), '#ffffff'), { at: [x, y + 0.02, z + dir * 0.2], scale: [1, 1.45, 0.9] }));
    }
  };
  bumper(-half, -1, 0.45);
  bumper(half, 1, 0.47);

  // Face: grille and headlamps.
  const fz = -half - 0.045;
  const gy = type === 'pickup' ? 0.72 : 0.63;
  soft.push(place(paint(new RoundedBoxGeometry(hw(-half) * 1.28, 0.2, 0.08, 2, 0.035), '#0d0b12'), { at: [0, gy, fz] }));
  const bars = type === 'pickup' ? 3 : type === 'coupe' ? 2 : 1;
  for (let i = 0; i < bars; i++) {
    const y = gy + (i - (bars - 1) / 2) * 0.07;
    chrome.push(bar([-hw(-half) * 0.66, y, fz - 0.04], [hw(-half) * 0.66, y, fz - 0.04], 0.016, '#ffffff'));
  }
  if (type === 'convertible') for (let i = -6; i <= 6; i++) chrome.push(box(0.014, 0.17, 0.03, '#ffffff', { at: [i * 0.078, gy, fz - 0.035] }));
  for (const side of [-1, 1]) {
    const at: THREE.Vector3Tuple = [side * hw(-half) * 0.82, type === 'pickup' ? 0.83 : 0.7, fz + 0.03];
    chrome.push(place(paint(new THREE.CylinderGeometry(0.125, 0.14, 0.2, seg_(24)), '#ffffff'), { at, turn: [Math.PI / 2, 0, 0] }));
    soft.push(place(paint(new THREE.SphereGeometry(0.103, seg_(18), seg_(9)), '#e9e4ee'), { at: [at[0], at[1], at[2] - 0.095], scale: [1, 1, 0.35] }));
  }
  // A small bonnet ornament.
  chrome.push(place(paint(new THREE.ConeGeometry(0.03, 0.34, 8), '#ffffff'), { at: [0, dk(-half + 0.5) + 0.035, -half + 0.52], turn: [-Math.PI / 2 - 0.06, 0, 0] }));

  // Tail lamps, number plate.
  const rz = half + 0.05;
  const red = (geo: THREE.BufferGeometry, at: THREE.Vector3Tuple, turn: THREE.Vector3Tuple = [0, 0, 0], boost = 1.05) => glow.push(place(paint(geo, '#f0141c', boost), { at, turn }));
  for (const side of [-1, 1]) {
    const x = side * hw(half);
    if (s.tail === 'rocket') {
      for (const dy of [0, 0.16]) {
        red(new THREE.ConeGeometry(0.058, 0.15, 14), [x * 0.91, 0.86 + dy, rz + 0.05], [Math.PI / 2, 0, 0]);
        chrome.push(place(paint(new THREE.TorusGeometry(0.06, 0.016, seg_(7), seg_(18)), '#ffffff'), { at: [x * 0.91, 0.86 + dy, rz - 0.01] }));
      }
    } else if (s.tail === 'bar') {
      red(new RoundedBoxGeometry(0.44, 0.1, 0.06, 2, 0.028), [x * 0.66, 0.73, rz]);
      chrome.push(place(paint(new RoundedBoxGeometry(0.5, 0.16, 0.05, 2, 0.024), '#ffffff'), { at: [x * 0.66, 0.73, rz - 0.018] }));
    } else {
      red(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16), [x * 0.87, 0.8, rz], [Math.PI / 2, 0, 0]);
      chrome.push(place(paint(new THREE.TorusGeometry(0.072, 0.016, seg_(7), seg_(18)), '#ffffff'), { at: [x * 0.87, 0.8, rz + 0.02] }));
    }
  }
  soft.push(box(0.34, 0.16, 0.02, '#e8c874', { at: [0, 0.63, rz + 0.01] }));
  if (s.tail !== 'stack') chrome.push(bar([-hw(half) * 0.8, 0.56, rz], [hw(half) * 0.8, 0.56, rz], 0.014, '#ffffff'));

  return { body: merge(body), soft: merge(soft), chrome: merge(chrome), glass: merge(glass), glow: merge(glow) };
}

export interface ParkedCar {
  type: CarType;
  color: string;
  x: number;
  z: number;
  turn: number;
}

export function makeCars(cars: ParkedCar[], env: THREE.Texture, glowMat: THREE.Material, q: number) {
  const group = new THREE.Group();
  const paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.33, metalness: 0.18, envMap: env, envMapIntensity: 1.25 });
  const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, envMap: env, envMapIntensity: 0.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#d5d3e2', vertexColors: true, roughness: 0.13, metalness: 1, envMap: env, envMapIntensity: 1.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#181a2c', roughness: 0.07, metalness: 0.55, envMap: env, envMapIntensity: 1.6, side: THREE.DoubleSide });
  const openGlass = glassMat.clone();
  Object.assign(openGlass, { transparent: true, opacity: 0.32, depthWrite: false });

  for (const type of CAR_TYPES) {
    const list = cars.filter((c) => c.type === type);
    if (!list.length) continue;
    const parts = buildCar(type, q);
    const layers: [THREE.BufferGeometry, THREE.Material, boolean][] = [
      [parts.body, paintMat, true],
      [parts.soft, softMat, true],
      [parts.chrome, chromeMat, false],
      [parts.glass, type === 'convertible' ? openGlass : glassMat, type !== 'convertible'],
      [parts.glow, glowMat, false],
    ];
    for (const [geo, mat, shadow] of layers) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((c, i) => {
        mesh.setMatrixAt(i, matrixOf({ at: [c.x, 0, c.z], turn: [0, c.turn, 0] }));
        if (mat === paintMat) mesh.setColorAt(i, new THREE.Color(c.color));
      });
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  // Soft dark patches that sit each car on the ground.
  const g = document.createElement('canvas');
  g.width = g.height = 64;
  const ctx = g.getContext('2d')!;
  const f = ctx.createRadialGradient(32, 32, 6, 32, 32, 32);
  f.addColorStop(0, 'rgba(10,6,20,.85)');
  f.addColorStop(0.55, 'rgba(10,6,20,.6)');
  f.addColorStop(1, 'rgba(10,6,20,0)');
  ctx.fillStyle = f;
  ctx.fillRect(0, 0, 64, 64);
  const shade = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.9, 6.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false }),
    cars.length,
  );
  cars.forEach((c, i) => shade.setMatrixAt(i, matrixOf({ at: [c.x, 0.02, c.z], turn: [0, c.turn, 0] })));
  shade.renderOrder = 1;
  group.add(shade);
  return group;
}
