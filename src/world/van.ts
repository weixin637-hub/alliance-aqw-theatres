import * as THREE from 'three';
import { ICE_VAN } from '../../shared/layout.ts';
import { BLACK, CHROME, finish, GOLD, Parts, RUBBER, VOID, type Finish } from './bodywork';
import { assortment, goods } from './goods';
import { asShape, candy, coneOf, FLAVORS, giantSundae, tub, wafer } from './ice-cream';
import { labels } from './labels';
import { carMaterials } from './paintwork';
import { bakeRoom, block, panel, type Building, type Lamp } from './room';
import { Model, Stock, stockMaterial } from './stock';
import { box, canvasTexture, curve } from './util';
import { artUv, vanArt, type Art } from './van-art';

/**
 * The ice cream van. Like the cars it points to -Z; it sells through a wide opening in its
 * right side (+X), under a striped awning. One curved skin covers all of it: `T` is how high
 * the roof or hood is at each spot along the van, and `W` how wide the van is there.
 */
const PINK: Finish = { color: '#ee5fa2', rough: 0.3, coat: true };
const CREAM: Finish = finish('#fff0da', 0.3);
const TRIM: Finish = finish('#3c2f45', 0.5);
const GLASS: Finish = finish('#0f111a', 0.55);
const MINT: Finish = finish('#43bdb4', 0.3);
const SILVER: Finish = finish('#aeb0bb', 0.32, true);
const DULL: Finish = finish('#17151d', 0.55);

const FRONT = -2.74;
const REAR = 2.72;
const AXLES = [-1.78, 1.72];
const WHEEL = 0.36;
const ARCH = 0.465;
const SILL = 0.4;
const T = curve([[-2.75, 1.07], [-2.69, 1.13], [-2.58, 1.2], [-2.4, 1.28], [-2.05, 1.42], [-1.84, 1.52], [-1.06, 2.58], [-0.82, 2.73], [-0.4, 2.76], [2.5, 2.76], [2.73, 2.7]]);
const W = curve([[-2.75, 0.83], [-2.6, 0.91], [-2.3, 0.965], [-1.8, 1], [2.55, 1], [2.73, 0.97]]);
const corner = (z: number) => Math.min(0.2, (T(z) - SILL) * 0.2);
/** How far out the side is at a height. It leans in a little towards the roof. */
const sideX = (z: number, y: number) => W(z) - 0.055 * Math.pow(Math.max(0, (y - 1.2) / 1.5), 1.4);
const roofY = (z: number, x: number) => T(z) - 0.045 * (x / (W(z) - corner(z))) ** 2;
/** The opening people are served through. */
const OPEN = { z0: -0.3, z1: 1.72, y0: 1.5, y1: 2.5 };
const FLOOR = 0.62;
const INSIDE = { x: 0.92, z0: -0.62, z1: 2.5, top: 2.62 };
export const VENDOR = { x: 0.06, y: FLOOR, z: 0.62 };

function shell(p: Parts) {
  const fine = p.fine;
  const zs = new Set([FRONT, -2.7, -2.66, -2.58, -2.45, -2.3, -1.06, -0.95, -0.82, -0.6, OPEN.z0, OPEN.z1, 2.4, 2.6, 2.68, REAR]);
  for (let z = -2.3; z < 2.4; z += 0.35) zs.add(z);
  for (let z = -1.84; z < -1.06; z += 0.13) zs.add(z);
  const arc = fine ? 14 : 8;
  for (const a of AXLES) for (let i = 0; i <= arc; i++) zs.add(a - Math.cos((i / arc) * Math.PI) * (ARCH - 0.0001));
  const rows = [...zs].sort((a, b) => a - b).filter((z, i, all) => !i || z - all[i - 1] > 0.004 || z === OPEN.z0 || z === OPEN.z1);
  const sill = (z: number) => AXLES.reduce((y, a) => (Math.abs(z - a) < ARCH ? Math.max(y, WHEEL + Math.sqrt(ARCH * ARCH - (z - a) ** 2)) : y), SILL);
  // Heights on the side wall, then the rounded edge, then half the roof.
  const walls = [SILL, 0.5, 0.6, 0.7, 0.84, 1, 1.2, OPEN.y0, 1.75, 2, 2.25, OPEN.y1];
  const bends = fine ? 6 : 3;
  const halves = 4;
  const cols = walls.length + bends + halves + 1;
  const point = (z: number, c: number): [number, number] => {
    const r = corner(z);
    const top = T(z) - r - 0.02;
    if (c < walls.length) {
      const y = Math.max(sill(z), SILL + ((walls[c] - SILL) * (top - SILL)) / (T(0) - corner(0) - 0.02 - SILL));
      return [sideX(z, y), y];
    }
    const x0 = W(z) - r;
    if (c < walls.length + bends) {
      const a = ((c - walls.length + 1) / (bends + 1)) * (Math.PI / 2);
      const e = sideX(z, top) - x0;
      return [x0 + Math.cos(a) * e, top + Math.sin(a) * (roofY(z, x0) - top)];
    }
    const x = x0 * (1 - (c - walls.length - bends) / halves);
    return [x, roofY(z, x)];
  };
  const pos: number[] = [];
  const wide = cols * 2 - 1;
  for (const z of rows) for (let c = 0; c < wide; c++) {
    const [x, y] = point(z, c < cols ? c : wide - 1 - c);
    pos.push(c < cols ? x : -x, y, z);
  }
  const faces = new Map<Finish, number[]>([[PINK, []], [TRIM, []]]);
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < wide - 1; c++) {
    const q = c < cols - 1 ? c : wide - 2 - c;
    const [z0, z1] = [rows[r], rows[r + 1]];
    // Right-hand side: leave the opening out.
    if (c < cols && z0 >= OPEN.z0 - 1e-6 && z1 <= OPEN.z1 + 1e-6 && q >= walls.indexOf(OPEN.y0) && q < walls.indexOf(OPEN.y1)) continue;
    const skin = q < 2 && z0 > -2.3 ? TRIM : PINK;
    const a = r * wide + c;
    faces.get(skin)!.push(a, a + 1, a + wide, a + 1, a + wide + 1, a + wide);
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  whole.setIndex([...faces.values()].flat());
  whole.computeVertexNormals();
  // Triangles squeezed flat by a wheel arch have no direction of their own.
  const n = whole.getAttribute('normal');
  for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.5)) n.setXYZ(i, Math.sign(pos[i * 3]), 0, 0);
  for (const [skin, index] of faces) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', whole.getAttribute('position').clone());
    g.setAttribute('normal', n.clone());
    g.setIndex(index);
    p.put(g.toNonIndexed(), skin);
  }
  // The back is flat. The front swells out to a rounded nose.
  const ring = (r: number) => Array.from({ length: wide }, (_, c) => new THREE.Vector2(pos[(r * wide + c) * 3], pos[(r * wide + c) * 3 + 1]));
  p.put(new THREE.ShapeGeometry(new THREE.Shape(ring(rows.length - 1))), PINK, [0, 0, REAR]);
  const edge = ring(0);
  const face = nose(edge);
  const steps = fine ? 9 : 5;
  const np: number[] = [];
  const ni: number[] = [];
  for (let k = 0; k <= steps; k++) edge.forEach((e) => {
    const t = k / steps;
    const [x, y] = [e.x * t, MIDDLE + (e.y - MIDDLE) * t];
    np.push(x, y, face(x, y));
  });
  for (let k = 0; k < steps; k++) for (let c = 0; c < wide; c++) {
    const [q, next] = [k * wide + c, k * wide + ((c + 1) % wide)];
    ni.push(q, next, q + wide, next, next + wide, q + wide);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(np, 3));
  g.setIndex(ni);
  g.computeVertexNormals();
  p.put(g.toNonIndexed(), PINK);
  return face;
}

/** Height of the middle of the front. */
const MIDDLE = 0.74;
/** How far forward the nose reaches at a spot. `edge` is the outline of the front where the sides end. */
function nose(edge: THREE.Vector2[]) {
  const around = edge.map((e) => ({ a: Math.atan2(e.y - MIDDLE, e.x), r: Math.hypot(e.x, e.y - MIDDLE) })).sort((p, q) => p.a - q.a);
  return (x: number, y: number) => {
    const a = Math.atan2(y - MIDDLE, x);
    let i = around.findIndex((e) => e.a >= a);
    if (i < 0) i = 0;
    const [p, q] = [around[(i + around.length - 1) % around.length], around[i]];
    const gap = (q.a - p.a + Math.PI * 2) % (Math.PI * 2) || 1;
    const k = ((a - p.a + Math.PI * 2) % (Math.PI * 2)) / gap;
    const far = Math.hypot(x, y - MIDDLE) / (p.r + (q.r - p.r) * k);
    return FRONT - 0.17 * Math.max(0, 1 - Math.min(1, far) ** 2.6);
  };
}

/** A flat piece laid on the side of the van. `points` are z and height; `s` is 1 for the right side. */
function onSide(points: [number, number][], s: number, out: number) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))));
  const q = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  for (let i = 0; i < q.count; i++) {
    const [z, y] = [q.getX(i), q.getY(i)];
    q.setXYZ(i, s * (sideX(z, y) + out), y, z);
    nor.setXYZ(i, s, 0.04, 0);
  }
  return g;
}

function wheel(p: Parts, x: number, z: number) {
  const s = Math.sign(x);
  const lathe = (points: [number, number][], skin: Finish, n = 40) => p.put(new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), p.n(n, 14)), skin, [x, WHEEL, z], [0, 0, (-s * Math.PI) / 2]);
  lathe([[0.22, -0.11], [0.32, -0.115], [0.35, -0.1], [WHEEL, -0.075], [WHEEL, -0.02], [WHEEL - 0.008, -0.016], [WHEEL - 0.008, 0.016], [WHEEL, 0.02], [WHEEL, 0.075], [0.35, 0.1], [0.32, 0.115], [0.225, 0.11]], RUBBER);
  // A pressed steel wheel with round holes, and a chrome cap.
  lathe([[0.228, 0.112], [0.222, 0.085], [0.2, 0.05], [0.16, 0.045], [0.115, 0.066], [0, 0.07]], SILVER);
  lathe([[0.232, 0.116], [0.226, 0.118], [0.219, 0.1]], CHROME);
  for (let i = 0; i < 8; i++) p.put(new THREE.CylinderGeometry(0.022, 0.022, 0.012, p.n(14, 6)), VOID, [x + s * 0.046, WHEEL + Math.sin(i * 0.785) * 0.178, z + Math.cos(i * 0.785) * 0.178], [0, 0, Math.PI / 2]);
  p.put(new THREE.SphereGeometry(0.1, p.n(24, 10), p.n(10, 5), 0, Math.PI * 2, 0, Math.PI / 2), CHROME, [x + s * 0.064, WHEEL, z], [0, 0, (-s * Math.PI) / 2], [1, 0.45, 1]);
  p.put(new THREE.CylinderGeometry(0.2, 0.2, 0.02, p.n(20, 10)), VOID, [x - s * 0.02, WHEEL, z], [0, 0, Math.PI / 2]);
}

/** The lacquer: deeper where it turns under, brighter along the shoulders, and dull with road dust near the ground. */
function dusty(geo: THREE.BufferGeometry) {
  const [q, n, c] = [geo.getAttribute('position'), geo.getAttribute('normal'), geo.getAttribute('color')];
  const [now, deep, pale, dust] = [new THREE.Color(), new THREE.Color('#c2347c'), new THREE.Color('#ff86bd'), new THREE.Color('#b98a86')];
  for (let i = 0; i < q.count; i++) {
    const y = q.getY(i);
    now.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    now.lerp(deep, 0.55 * (1 - Math.min(1, Math.max(0, (y - 0.45) / 0.9))) + 0.3 * Math.max(0, -n.getY(i)));
    now.lerp(pale, 0.45 * Math.max(0, n.getY(i)));
    now.lerp(dust, 0.4 * Math.max(0, 1 - (y - 0.4) / 0.34));
    c.setXYZ(i, now.r, now.g, now.b);
  }
}

export function makeVan(env: THREE.Texture, glow: THREE.Material, room: THREE.Material, full: boolean) {
  const group = new THREE.Group();
  group.position.set(ICE_VAN.x, 0, ICE_VAN.z);
  group.rotation.y = ICE_VAN.turn;
  const p = new Parts(full ? 1 : 0.45);
  const face = shell(p);

  // ---- Under and around the body ----
  p.box(1.84, 0.16, 5.2, 0.02, VOID, [0, 0.42, 0]);
  for (const z of AXLES) for (const s of [-1, 1]) {
    wheel(p, s * 0.86, z);
    p.put(new THREE.CylinderGeometry(ARCH, ARCH, 0.4, p.n(28, 12), 1, true, 0, Math.PI), VOID, [s * 0.77, WHEEL, z], [0, 0, Math.PI / 2]);
    p.put(new THREE.CircleGeometry(ARCH, p.n(28, 12), 0, Math.PI), VOID, [s * 0.6, WHEEL, z], [0, Math.PI / 2, 0]);
    p.put(new THREE.TorusGeometry(ARCH + 0.012, 0.032, p.n(8, 4), p.n(34, 14), Math.PI), TRIM, [s * (W(z) + 0.004), WHEEL, z], [0, Math.PI / 2, 0], [1, 1, 1]);
  }
  // The front: a crease over the bumper and two along the hood, in the same paint. Its lamps,
  // grille and vents are painted on, with real light and chrome on top.
  const onNose = (x: number, y: number, out: number): THREE.Vector3Tuple => [x, y, face(x, y) - out];
  const row = (x0: number, x1: number, y: (x: number) => number, out: number, n = 17) => Array.from({ length: n }, (_, i) => onNose(x0 + ((x1 - x0) * i) / (n - 1), y(x0 + ((x1 - x0) * i) / (n - 1)), out));
  p.rod(row(-0.76, 0.76, () => 0.672, -0.004), 0.015, PINK, 8, 24);
  for (const s of [-1, 1]) p.rod([-2.66, -2.5, -2.3, -2.1, -1.9].map((z, i) => [s * (0.47 + i * 0.035), roofY(z, 0.47 + i * 0.035) - 0.014, z]), 0.021, PINK, 7, 14);
  const hex: [number, number][] = [[-0.43, 0.845], [-0.35, 0.725], [0.35, 0.725], [0.43, 0.845], [0.36, 0.965], [-0.36, 0.965], [-0.43, 0.845]];
  for (let i = 0; i < 6; i++) p.rod(Array.from({ length: 7 }, (_, k) => onNose(hex[i][0] + ((hex[i + 1][0] - hex[i][0]) * k) / 6, hex[i][1] + ((hex[i + 1][1] - hex[i][1]) * k) / 6, 0.006)), 0.0125, CHROME, 7, 8);
  p.put(new THREE.TorusGeometry(0.046, 0.008, 7, p.n(28, 12)), CHROME, onNose(0, 0.85, 0.016), [0, 0, 0], [1.25, 0.8, 1]);
  p.box(0.3, 0.125, 0.012, 0.004, DULL, onNose(0, 0.587, 0.006));
  /** A spot on a headlamp: first across the nose from the inner end, then back along the side. */
  const onLamp = (s: number, u: number, v: number, out: number): THREE.Vector3Tuple => {
    const across = 0.56;
    const y = 0.77 + u * 0.085 + v * (0.13 + u * 0.07);
    const inner = 0.47;
    const outer = sideX(FRONT, y) - 0.012;
    if (u < across) {
      const x = inner + (outer - inner) * (u / across);
      return [s * (x + out * 0.3), y, face(x, y) - out];
    }
    const z = FRONT + ((u - across) / (1 - across)) * 0.36;
    return [s * (sideX(z, y) + out), y, z - out * 0.4];
  };
  const lampLine = (s: number, points: [number, number][], r: number, power: number, color = '#fff3df') => {
    const v = points.map(([a, b]) => new THREE.Vector3(...onLamp(s, a, b, 0.012)));
    p.light(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v, false, 'centripetal'), points.length * 4, r, 6), color, power);
  };
  p.box(1.9, 0.2, 0.16, 0.06, PINK, [0, 0.49, REAR + 0.04]);
  p.box(1.3, 0.05, 0.05, 0.015, DULL, [0, 0.58, REAR + 0.1]);
  for (const s of [-1, 1]) {
    lampLine(s, [[0.1, 0.24], [0.3, 0.2], [0.5, 0.2], [0.7, 0.22], [0.86, 0.5]], 0.0075, 1.7);
    lampLine(s, [[0.1, 0.24], [0.07, 0.5], [0.12, 0.72]], 0.0065, 1.7);
    p.light(new THREE.SphereGeometry(0.034, p.n(18, 8), 7).scale(1, 1, 0.45), '#ffe9c2', 1.45, onLamp(s, 0.5, 0.52, 0.012));
    p.light(new THREE.SphereGeometry(0.026, p.n(14, 8), 6).scale(1, 1, 0.5), '#ffe2b0', 1.25, onNose(s * 0.6, 0.545, 0.006));
    // Tall tail lamps.
    p.box(0.13, 0.56, 0.05, 0.02, DULL, [s * 0.875, 1.13, REAR - 0.005]);
    p.light(new THREE.BoxGeometry(0.095, 0.27, 0.02), '#e8202c', 1.25, [s * 0.875, 1.24, REAR + 0.016]);
    p.light(new THREE.BoxGeometry(0.095, 0.1, 0.02), '#ff9a3a', 1.05, [s * 0.875, 1.035, REAR + 0.016]);
    p.light(new THREE.BoxGeometry(0.095, 0.08, 0.02), '#ffe9dc', 0.8, [s * 0.875, 0.925, REAR + 0.016]);
    // Mirrors in black caps, on short arms.
    p.rod([[s * 0.96, 1.6, -1.34], [s * 1.08, 1.62, -1.4]], 0.024, DULL, 7);
    p.box(0.13, 0.3, 0.17, 0.05, DULL, [s * 1.15, 1.74, -1.43], [0, s * -0.12, 0]);
    p.box(0.1, 0.24, 0.01, 0.004, CHROME, [s * 1.147, 1.75, -1.341], [0, s * -0.12, 0]);
  }

  // ---- Windows ----
  const onRoof = (z0: number, z1: number, half: (z: number) => number, out: number) => {
    const [nx, nz] = [8, 8];
    const g = new THREE.PlaneGeometry(1, 1, nx, nz);
    const q = g.getAttribute('position');
    for (let i = 0; i < q.count; i++) {
      const z = z0 + (z1 - z0) * (q.getY(i) + 0.5);
      const x = q.getX(i) * 2 * half(z);
      q.setXYZ(i, x, roofY(z, x) + out * 0.75, z - out * 0.75);
    }
    g.computeVertexNormals();
    return g;
  };
  p.put(onRoof(-1.79, -1.1, (z) => 0.8 - (z + 1.79) * 0.06, 0.008), GLASS);
  for (const [a, b] of [[-0.62, 0.08], [0.02, 0.66]]) p.rod([[a, 1.545, -1.84], [(a + b) / 2, 1.72, -1.72], [b, 1.79, -1.67]], 0.009, BLACK, 5);
  const cab: [number, number][] = [[-1.5, 1.52], [-0.72, 1.52], [-0.72, 2.36], [-1.0, 2.36]];
  for (const s of [-1, 1]) {
    p.put(onSide(cab, s, 0.006), GLASS);
    const loop = [...cab, cab[0]];
    for (let i = 0; i < 4; i++) p.rod([loop[i], loop[i + 1]].map(([z, y]) => [s * (sideX(z, y) + 0.008), y, z]), 0.016, DULL, 6);
    // Door edges and dark handles, and on the left the rail of the sliding door.
    const seam = (pts: [number, number][]) => p.rod(pts.map(([z, y]) => [s * (sideX(z, y) + 0.001), y, z]), 0.006, VOID, 4, 12);
    seam([[-0.62, 2.45], [-0.62, 1.6], [-0.62, 0.62]]);
    seam([[-1.58, 1.5], [-1.56, 1.1], [-1.33, 0.84], [-1.24, 0.62]]);
    seam([[-0.62, 0.62], [-0.9, 0.62], [-1.24, 0.62]]);
    p.box(0.035, 0.035, 0.16, 0.014, DULL, [s * (sideX(-0.8, 1.34) + 0.022), 1.36, -0.8]);
    seam([[2.6, 0.72], [2.6, 1.5], [2.6, 2.4]]);
    if (s < 0) {
      seam([[0.98, 0.64], [0.98, 1.5], [0.98, 2.45]]);
      seam([[0.98, 1.44], [1.8, 1.44], [2.56, 1.44]]);
      p.box(0.035, 0.035, 0.16, 0.014, DULL, [-(sideX(-0.44, 1.34) + 0.022), 1.36, -0.44]);
    }
  }
  for (const s of [-1, 1]) {
    p.box(0.62, 0.55, 0.012, 0.005, GLASS, [s * 0.43, 2.05, REAR + 0.002]);
    for (const [w, h, x, y] of [[0.66, 0.03, 0.43, 2.335], [0.66, 0.03, 0.43, 1.765], [0.03, 0.59, 0.11, 2.05], [0.03, 0.59, 0.75, 2.05]]) p.box(w, h, 0.02, 0.006, DULL, [s * x, y, REAR + 0.006]);
    p.box(0.03, 0.2, 0.035, 0.01, DULL, [s * 0.07, 1.35, REAR + 0.02]);
  }
  p.box(0.012, 1.95, 0.008, 0.002, VOID, [0, 1.6, REAR + 0.002]);

  // ---- The opening: a frame, a shelf and a striped awning ----
  const X = sideX(0.6, 2);
  for (const y of [OPEN.y0, OPEN.y1]) p.box(0.1, 0.05, OPEN.z1 - OPEN.z0 + 0.1, 0.02, CREAM, [X - 0.01, y, (OPEN.z0 + OPEN.z1) / 2]);
  for (const z of [OPEN.z0, OPEN.z1]) p.box(0.1, OPEN.y1 - OPEN.y0, 0.05, 0.02, CREAM, [X - 0.01, (OPEN.y0 + OPEN.y1) / 2, z]);
  p.box(0.4, 0.035, 2.3, 0.014, CHROME, [1.17, OPEN.y0 - 0.02, 0.71]);
  for (const z of [-0.15, 0.7, 1.55]) p.rod([[1.0, 1.24, z], [1.3, 1.45, z]], 0.014, CHROME, 6);
  const stripes = 14;
  const reach = 0.98;
  const drop = (t: number) => 2.66 - t * 0.3 - 0.05 * Math.sin(t * Math.PI);
  for (let i = 0; i < stripes; i++) {
    const cloth = finish(i % 2 ? '#fff0da' : '#ff6f8d', 0.85);
    const [z0, z1] = [i, i + 1].map((k) => -0.5 + (k / stripes) * 2.3);
    const g = new THREE.PlaneGeometry(1, 1, 1, 6);
    const q = g.getAttribute('position');
    for (let k = 0; k < q.count; k++) {
      const t = 0.5 - q.getY(k);
      q.setXYZ(k, X - 0.02 + t * reach, drop(t), q.getX(k) < 0 ? z0 : z1);
    }
    g.computeVertexNormals();
    p.put(g, cloth);
    // Scallops hang from the edge.
    const s = new THREE.Shape();
    s.moveTo(z0, 0);
    s.lineTo(z1, 0);
    s.lineTo(z1, -0.07);
    s.quadraticCurveTo((z0 + z1) / 2, -0.19, z0, -0.07);
    p.put(new THREE.ShapeGeometry(s, 8), cloth, [X - 0.02 + reach, drop(1), 0], [0, -Math.PI / 2, 0]);
  }
  p.rod([[X - 0.02 + reach, drop(1) - 0.005, -0.5], [X - 0.02 + reach, drop(1) - 0.005, 1.8]], 0.014, CHROME, 7);
  for (const z of [-0.46, 1.76]) p.rod([[X, 2.2, z], [X - 0.04 + reach, drop(1) - 0.01, z]], 0.012, CHROME, 6);
  for (let i = 0; i < 12; i++) {
    const z = -0.42 + i * 0.194;
    p.light(new THREE.SphereGeometry(0.032, 9, 7), ['#ffd08a', '#ff9ab8', '#9af0e4'][i % 3], 1.7, [X - 0.04 + reach, drop(1) - 0.05, z]);
  }
  p.light(new THREE.BoxGeometry(0.05, 0.02, 2), '#ffe2b4', 1.6, [X + 0.05, 2.545, 0.71]);

  // ---- On the roof ----
  // A black rack carries the sign.
  for (const s of [-1, 1]) {
    p.rod([[s * 0.72, 2.8, -0.7], [s * 0.72, 2.84, -0.55], [s * 0.72, 2.84, 1.45], [s * 0.72, 2.8, 1.6]], 0.018, DULL, 7, 16);
    for (const z of [-0.6, 0.45, 1.5]) p.rod([[s * 0.72, 2.72, z], [s * 0.72, 2.84, z]], 0.016, DULL, 6);
  }
  for (const z of [-0.45, 0.45, 1.35]) p.rod([[-0.72, 2.84, z], [0.72, 2.84, z]], 0.016, DULL, 6);
  p.box(0.16, 0.46, 2.2, 0.04, MINT, [0, 3.18, 0.35]);
  for (const z of [-0.5, 1.2]) p.rod([[0, 2.7, z], [0, 2.98, z]], 0.03, CHROME, 8);
  for (const s of [-1, 1]) for (let i = 0; i < 13; i++) for (const y of [2.98, 3.38]) p.light(new THREE.SphereGeometry(0.022, 7, 5), '#ffd08a', 1.9, [s * 0.088, y, -0.69 + i * 0.1733]);
  // Two horns for the jingle.
  for (const s of [-1, 1]) {
    p.put(new THREE.LatheGeometry([[0.025, 0], [0.03, 0.1], [0.055, 0.2], [0.13, 0.32], [0.135, 0.325]].map(([a, b]) => new THREE.Vector2(a, b)), p.n(24, 10)), GOLD, [s * 0.34, 2.88, -0.42], [-Math.PI / 2, 0, s * -0.16]);
    p.rod([[s * 0.34, 2.72, -0.46], [s * 0.34, 2.87, -0.46]], 0.016, CHROME, 6);
  }

  // ---- On the shelf ----
  const shelf = OPEN.y0;
  p.box(0.13, 0.12, 0.1, 0.01, CHROME, [1.2, shelf + 0.06, 1.62]);
  p.box(0.1, 0.13, 0.07, 0.01, finish('#fff6e6', 0.9), [1.2, shelf + 0.075, 1.62]);
  for (let i = 0; i < 2; i++) p.put(new THREE.LatheGeometry([[0, 0], [0.03, 0], [0.032, 0.012], [0.032, 0.1], [0.022, 0.12], [0.011, 0.13], [0.004, 0.17], [0, 0.17]].map(([a, b]) => new THREE.Vector2(a, b)), p.n(16, 8)), finish(['#5a2a1c', '#e0344e'][i], 0.25), [1.2, shelf, 1.4 - i * 0.09]);

  const { trim, paint } = carMaterials(env, full);
  const made = p.done();
  dusty(made.paint);
  const body = new THREE.Mesh(made.trim, trim);
  const skin = new THREE.Mesh(made.paint, paint);
  for (const m of [body, skin]) m.castShadow = m.receiveShadow = true;
  group.add(body, skin, new THREE.Mesh(made.glow, glow));

  // ---- Inside ----
  const warm: Lamp[] = [{ at: [0.5, 2.5, 0.2], color: '#ffe0b0', power: 0.62 }, { at: [0.5, 2.5, 1.3], color: '#ffe0b0', power: 0.62 }, { at: [-0.3, 2.45, 2], color: '#ffd0a0', power: 0.4 }];
  const in_: THREE.BufferGeometry[] = [];
  const [midZ, long, midY, tall] = [(INSIDE.z0 + INSIDE.z1) / 2, INSIDE.z1 - INSIDE.z0, (FLOOR + INSIDE.top) / 2, INSIDE.top - FLOOR];
  /** The inner walls start above the wheel arches, which would show them otherwise. */
  const low = 0.86;
  const stripe = 12;
  for (let i = 0; i < stripe; i++) in_.push(panel(long / stripe, INSIDE.top - low, i % 2 ? '#fff1dc' : '#f7b3c8', { at: [-INSIDE.x, (INSIDE.top + low) / 2, INSIDE.z0 + ((i + 0.5) * long) / stripe], turn: [0, Math.PI / 2, 0] }, 0.3));
  in_.push(panel(INSIDE.x * 2, tall, '#fff1dc', { at: [0, midY, INSIDE.z0] }, 0.3), panel(INSIDE.x * 2, tall, '#fff1dc', { at: [0, midY, INSIDE.z1], turn: [0, Math.PI, 0] }, 0.3));
  // The floor stays between the wheels.
  in_.push(panel(1.1, long, '#8fd6cc', { at: [0, FLOOR, midZ], turn: [-Math.PI / 2, 0, 0] }, 0.4), panel(INSIDE.x * 2, long, '#fff6ea', { at: [0, INSIDE.top, midZ], turn: [Math.PI / 2, 0, 0] }, 0.4));
  // The inner side of the wall with the opening.
  for (const [z0, z1, y0, y1] of [[INSIDE.z0, OPEN.z0, low, INSIDE.top], [OPEN.z1, INSIDE.z1, low, INSIDE.top], [OPEN.z0, OPEN.z1, low, OPEN.y0], [OPEN.z0, OPEN.z1, OPEN.y1, INSIDE.top]]) in_.push(panel(z1 - z0, y1 - y0, '#fff1dc', { at: [INSIDE.x, (y0 + y1) / 2, (z0 + z1) / 2], turn: [0, -Math.PI / 2, 0] }, 0.3));
  const sheet = labels(full ? 1 : 0.5);
  const stock = new Stock(sheet, warm, '#8a6a78', full);
  const g = goods(full);
  const on = assortment(g);
  const STEEL = { cell: 'steel', color: '#b4b8c6', top: '#ffffff', gloss: 0.8 };
  const kit = new Model(full ? 1 : 0.5);
  // Freezer under the opening: a steel top with six tubs, each with a worn heap of ice cream.
  kit.box(0.5, 0.76, 2.1, { color: '#e88aa8', top: '#ffc2d2', gloss: 0.4 }, [0.66, FLOOR + 0.38, 0.72]);
  kit.box(0.52, 0.05, 2.12, STEEL, [0.66, FLOOR + 0.785, 0.72]);
  const tubs = [[FLAVORS.vanilla, 'sauce'], [FLAVORS.sunset, 'sprinkles'], [FLAVORS.mint, 'chips'], [FLAVORS.chocolate, 'nuts'], [FLAVORS.caramel, 'candy'], [FLAVORS.berry, 'berries']] as const;
  tubs.forEach(([flavor, toppings], i) => {
    const z = -0.1 + i * 0.33;
    kit.box(0.37, 0.022, 0.3, { cell: 'steel', color: '#a0a4b4', top: '#e8eaf2', gloss: 0.9 }, [0.66, FLOOR + 0.815, z]).box(0.335, 0.004, 0.265, { color: '#3a3c48' }, [0.66, FLOOR + 0.827, z]);
    tub(kit, [0.66, FLOOR + 0.828, z], 0.33, 0.26, flavor, i * 1.7 + 0.6, toppings);
  });
  // A scoop rests in the vanilla.
  kit.rod([[0.5, FLOOR + 0.95, -0.17], [0.58, FLOOR + 0.915, -0.14], [0.66, FLOOR + 0.89, -0.11]], 0.012, { color: '#c42a4a', top: '#ff6a88', gloss: 0.7 }, 9).put(new THREE.SphereGeometry(0.034, kit.n(16, 8), 8, 0, Math.PI * 2, 0, Math.PI / 2), { cell: 'steel', color: '#c8ccd8', gloss: 1 }, [0.69, FLOOR + 0.885, -0.1], [2.5, 0, 0.5]);
  // Counter along the far wall, with a soft-serve machine and its three taps.
  kit.box(0.42, 0.84, 2.9, { color: '#d87a98', top: '#f7aabf', gloss: 0.35 }, [-0.71, FLOOR + 0.42, 0.95]);
  kit.box(0.44, 0.04, 2.92, STEEL, [-0.7, FLOOR + 0.86, 0.95]);
  const top = FLOOR + 0.88;
  kit.box(0.36, 0.62, 0.66, STEEL, [-0.72, top + 0.31, 0.05]).box(0.3, 0.14, 0.6, { color: '#e0345a', top: '#ff6a88', gloss: 0.6 }, [-0.7, top + 0.68, 0.05]);
  for (let i = 0; i < 3; i++) {
    const z = -0.15 + i * 0.2;
    kit.lathe([[0.014, -0.05], [0.03, -0.035], [0.032, 0.03], [0.02, 0.05]], 12, { color: '#c0c6d2', gloss: 1 }, [-0.5, top + 0.36, z]).box(0.03, 0.09, 0.018, { color: ['#fff0c4', '#e0345a', '#7c4a32'][i], gloss: 0.5 }, [-0.485, top + 0.44, z], [0, 0, -0.3]);
  }
  kit.box(0.14, 0.02, 0.56, STEEL, [-0.48, top + 0.03, 0.05]);
  // Towers of empty cones, and a bar of toppings in steel pots, each with a spoon.
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) wafer(kit, [-0.66, top + 0.002 + k * 0.034, 0.6 + i * 0.085], 0.034, 0.11);
  const bits = ['#ff4a6a', '#ffd22e', '#38b6e8', '#6ac83a', '#8a5ae0', '#ffffff'];
  for (let i = 0; i < 5; i++) {
    const [x, z] = [-0.545, 1.02 + i * 0.135];
    kit.lathe([[0, 0.004], [0.042, 0], [0.054, 0.062], [0.058, 0.064], [0.05, 0.062], [0.04, 0.012]], 20, STEEL, [x, top, z]);
    kit.put(new THREE.SphereGeometry(0.05, kit.n(18, 9), 6, 0, Math.PI * 2, 0, Math.PI / 2), { color: ['#ffd9e4', '#6a3a26', '#c98a4a', '#fff0d8', '#4a2418'][i], gloss: 0.2 }, [x, top + 0.046, z], [0, 0, 0], [1, 0.42, 1]);
    for (let k = 0; k < (full ? 40 : 14); k++) {
      const [a, d] = [k * 2.4, Math.sqrt((k + 0.5) / 40) * 0.046];
      const at: THREE.Vector3Tuple = [x + Math.cos(a) * d, top + 0.05 + Math.sqrt(Math.max(0, 1 - (d / 0.05) ** 2)) * 0.02, z + Math.sin(a) * d];
      if (i === 0) kit.put(new THREE.CapsuleGeometry(0.0026, 0.01, 1, 4), { color: bits[k % 6], gloss: 0.5 }, at, [Math.PI / 2, 0, k * 1.7]);
      else if (i === 1) kit.box(0.013, 0.006, 0.009, { color: '#3c1c12', gloss: 0.4 }, at, [k, k * 2, 0]);
      else if (i === 2) kit.put(new THREE.SphereGeometry(0.0075, 6, 5), { color: '#a86a34', top: '#e0aa68', gloss: 0.3 }, at, [k, k, 0], [1.3, 0.8, 0.9]);
      else if (i === 3) kit.put(new THREE.SphereGeometry(0.0095, 7, 5), { color: k % 2 ? '#ffe6ee' : '#ffffff', gloss: 0.1 }, at, [k, 0, k], [1, 0.8, 1]);
      else if (k < 22) candy(kit, at, 0.0095, k);
    }
    kit.rod([[x + 0.02, top + 0.06, z], [x + 0.07, top + 0.11, z + 0.012]], 0.004, { color: '#d8dbe6', gloss: 1 }, 6);
  }
  stock.add(kit);
  for (let i = 0; i < 5; i++) stock.add(i % 2 ? g.stack : g.cups, { at: [-0.74, top, 1.0 + i * 0.13], scale: 1.1 });
  for (let i = 0; i < 4; i++) stock.add(g.sweets, { at: [-0.72, top, 1.72 + i * 0.19], turn: [0, i, 0], cell: ['jellies', 'gumballs', 'swirls'][i % 3], color: ['#ff8ab0', '#43bdb4', '#ffc066', '#fff0da'][i], shade: 1.1 });
  for (const [y, row] of [[top + 0.5, on.sodas], [top + 0.84, on.cereal]] as const) {
    in_.push(box(0.24, 0.025, 1.9, '#fff8ee', { at: [-0.8, y - 0.013, 1.42] }));
    stock.shelf([-0.69, y, 1.42], Math.PI / 2, 1.84, [...row], 1, 1.1);
  }
  // A waffle iron, and cones with a scoop ready in a stand on the shelf outside.
  in_.push(box(0.1, 0.012, 0.5, '#dfe2ec', { at: [1.2, shelf + 0.13, 0.053] }));
  for (const z of [-0.19, 0.296]) in_.push(box(0.1, 0.13, 0.012, '#dfe2ec', { at: [1.2, shelf + 0.065, z] }));
  const cones = new Model(full ? 1 : 0.55);
  for (let i = 0; i < 4; i++) coneOf(cones, [1.2, shelf + 0.035, -0.13 + i * 0.122], i);
  stock.add(cones, { shade: 1.05 });
  const inside = new THREE.Mesh(bakeRoom(in_, warm, '#8a6a78', { x: 99, z: 99, y0: -99, y1: 99 }), room);
  group.add(inside, stock.done(stockMaterial(sheet)), new THREE.Mesh(box(0.16, 0.02, 1.6, '#fff0d4', { at: [0.1, 2.6, 0.9] }, 1.35), glow));

  // ---- The giant sundae on the roof, in daylight like the van itself ----
  const sundae = new Model(full ? 1 : 0.5);
  giantSundae(sundae, [0, 2.74, 2.05]);
  const treat = new THREE.Mesh(asShape(sundae, sheet), new THREE.MeshStandardMaterial({ map: sheet.texture, vertexColors: true, roughness: 0.42, envMap: env, envMapIntensity: 0.8, emissive: '#ffffff', emissiveMap: sheet.texture, emissiveIntensity: 0.02, side: THREE.DoubleSide }));
  treat.castShadow = treat.receiveShadow = true;
  group.add(treat);

  // ---- Pictures ----
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  /** Lays a picture over a part of the side, or stands it up at the back or on the roof. */
  const print = (name: Art, nx: number, ny: number, at: (u: number, v: number) => THREE.Vector3Tuple, n: THREE.Vector3Tuple) => {
    const base = pos.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      pos.push(...at(i / nx, j / ny));
      nor.push(...n);
      uv.push(...artUv(name, i / nx, j / ny));
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = base + j * (nx + 1) + i;
      idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
    }
  };
  /** The right side reads towards the front, and the left side towards the back. */
  const side = (s: number, z0: number, z1: number, y0: number, y1: number) => (u: number, v: number): THREE.Vector3Tuple => {
    const z = s > 0 ? z1 + (z0 - z1) * u : z0 + (z1 - z0) * u;
    const y = y0 + (y1 - y0) * v;
    return [s * (sideX(z, y) + 0.006), y, z];
  };
  print('side', 12, 8, side(-1, -0.52, 2.62, 0.66, 2.5), [-1, 0.04, 0]);
  print('low', 12, 4, side(1, -0.5, 1.22, 0.69, 1.41), [1, 0.04, 0]);
  print('menu', 4, 6, side(1, 1.87, 2.54, 1.47, 2.42), [1, 0.04, 0]);
  print('rear', 1, 1, (u, v) => [-0.78 + u * 1.56, 1.02 + v * 0.62, REAR + 0.004], [0, 0, 1]);
  // Front: lettering on the hood, what shows through the windshield, lamps, grille, vents and plate.
  const flat = (x: number, y: number, w: number, h: number, out: number) => (u: number, v: number): THREE.Vector3Tuple => {
    const [a, b] = [x + w / 2 - u * w, y - h / 2 + v * h];
    return [a, b, face(a, b) - out];
  };
  print('hood', 14, 5, (u, v) => {
    const [x, z] = [0.56 * (1 - 2 * u), -2.5 + v * 0.36];
    return [x, roofY(z, x) + 0.007, z - 0.003];
  }, [0, 0.9, -0.4]);
  print('screen', 12, 8, (u, v) => {
    const z = -1.79 + v * 0.69;
    const x = (0.8 - (z + 1.79) * 0.06) * (1 - 2 * u);
    return [x, roofY(z, x) + 0.012, z - 0.012];
  }, [0, 0.6, -0.8]);
  for (const s of [-1, 1]) print('lamp', 18, 4, (u, v) => onLamp(s, u, v, 0.006), [s * 0.5, 0.1, -0.86]);
  print('grille', 12, 4, flat(0, 0.845, 0.88, 0.26, 0.005), [0, 0.1, -1]);
  print('vent', 14, 2, flat(0, 0.455, 1.12, 0.085, 0.005), [0, -0.1, -1]);
  for (const s of [-1, 1]) print('fog', 4, 2, (u, v) => flat(s * 0.58, 0.545, 0.27, 0.1, 0.004)(s > 0 ? 1 - u : u, v), [s * 0.3, 0, -0.95]);
  print('plate', 1, 1, (u, v) => { const at = onNose(0, 0.587, 0.014); return [0.14 - u * 0.28, 0.53 + v * 0.114, at[2]]; }, [0, 0, -1]);
  print('plate', 1, 1, (u, v) => [-0.14 + u * 0.28, 0.66 + v * 0.114, REAR + 0.008], [0, 0, 1]);
  for (const s of [-1, 1]) print('badge', 3, 3, side(s, -1.16, -0.76, 0.93, 1.19), [s, 0.04, 0]);
  // Dust and splashes along the sills, between the wheels and behind them.
  for (const s of [-1, 1]) for (const [z0, z1] of [[-1.28, 1.22], [2.22, 2.66], [-2.66, -2.28]]) print('dust', 8, 3, (u, v) => { const at = side(s, z0, z1, z0 < -2 ? 0.5 : 0.6, 0.98)(u, v); return [at[0] + s * 0.003, at[1], at[2]]; }, [s, 0.04, 0]);
  for (const s of [-1, 1]) print('sign', 1, 1, (u, v) => [s * 0.084, 3 + v * 0.36, s > 0 ? 1.38 - u * 2.06 : -0.68 + u * 2.06], [s, 0, 0]);
  const prints = new THREE.BufferGeometry();
  prints.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  prints.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  prints.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  prints.setIndex(idx);
  const map = vanArt(full);
  const art = new THREE.Mesh(prints, new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.3, envMap: env, envMapIntensity: 0.7, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide, depthWrite: false }));
  group.add(art);

  // ---- Its shadow, and the light that falls from the opening ----
  const soft = (inner: string, outer: string) => canvasTexture(64, 64, (c) => {
    const f = c.createRadialGradient(32, 32, 4, 32, 32, 32);
    f.addColorStop(0, inner);
    f.addColorStop(0.5, inner.replace(/[\d.]+\)$/, '.55)'));
    f.addColorStop(1, outer);
    c.fillStyle = f;
    c.fillRect(0, 0, 64, 64);
  });
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 6.6).rotateX(-Math.PI / 2).translate(0, 0.02, 0), new THREE.MeshBasicMaterial({ map: soft('rgba(10,6,20,.85)', 'rgba(10,6,20,0)'), transparent: true, depthWrite: false }));
  shade.renderOrder = 1;
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.6).rotateX(-Math.PI / 2).translate(2.4, 0.03, 0.7), new THREE.MeshBasicMaterial({ map: soft('rgba(255,190,120,1)', 'rgba(0,0,0,1)'), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.renderOrder = 1;
  group.add(shade, pool);

  const c = Math.cos(ICE_VAN.turn);
  const s = Math.sin(ICE_VAN.turn);
  return {
    group,
    blocks: [block(0, 0, 2.05, 5.6), block(1.2, 0.71, 0.5, 2.4)],
    floors: [{ ...block(0, midZ, INSIDE.x * 2, long), lift: FLOOR }],
    roofs: [block(0, 0, 2, 5.5), block(1.45, 0.72, 1, 2.45)],
    doors: [],
    /** Where the man who runs it stands, which way he faces, and where his customers do. */
    vendor: { at: new THREE.Vector3(ICE_VAN.x + VENDOR.x * c + VENDOR.z * s, VENDOR.y, ICE_VAN.z - VENDOR.x * s + VENDOR.z * c), yaw: Math.atan2(-c, s), front: new THREE.Vector3(ICE_VAN.x + 2.1 * c + VENDOR.z * s, 0, ICE_VAN.z - 2.1 * s + VENDOR.z * c) },
  } satisfies Building & { vendor: unknown };
}
