import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Model, type Look } from './stock';
import { lerp } from './util';

/** Clothes, hats, bags and boots for the outfitters. Hanging clothes start at the rail and reach down. */
/** A slice through a garment: its height, middle, half width and half depth. */
interface Slice { y: number; x?: number; z?: number; w: number; d: number }

const GOLD: Look = { color: '#c8923a', top: '#f0c878', gloss: 0.9 };
const DARK: Look = { color: '#231a22', gloss: 0.4 };

/** Cloth stretched around slices. The front carries one picture and the back another; folds grow towards the hem. */
function sheath(m: Model, slices: Slice[], front: Look, back: Look, folds = 0, waves = 5, seed = 0) {
  const n = m.n(12, 6);
  for (const side of [1, -1]) {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const [y0, y1] = [slices[0].y, slices[slices.length - 1].y];
    for (const s of slices) {
      const t = (s.y - y0) / (y1 - y0);
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (i / n);
        const c = -Math.cos(a) * side;
        const x = Math.sign(c) * Math.pow(Math.abs(c), 0.75);
        const fold = folds * t * Math.sin(x * waves + seed + side) * (0.35 + 0.65 * Math.sin(a));
        pos.push((s.x ?? 0) + x * s.w, s.y, (s.z ?? 0) + side * s.d * Math.pow(Math.sin(a), 0.7) + fold);
        uv.push(0.5 + (x * side) / 2, 1 - t);
      }
    }
    for (let r = 0; r < slices.length - 1; r++) for (let i = 0; i < n; i++) {
      const a = r * (n + 1) + i;
      idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    m.put(g, side > 0 ? front : back);
  }
  return m;
}
const between = (a: Slice, b: Slice, k: number): Slice => ({ y: lerp(a.y, b.y, k), x: lerp(a.x ?? 0, b.x ?? 0, k), z: lerp(a.z ?? 0, b.z ?? 0, k), w: lerp(a.w, b.w, k), d: lerp(a.d, b.d, k) });

function hanger(m: Model) {
  m.rod([[0, -0.085, 0], [0, -0.03, 0], [0.018, 0.008, 0], [0, 0.022, 0], [-0.016, 0.01, 0]], 0.0028, GOLD, 5, 12);
  return m.rod([[-0.195, -0.135, 0], [-0.09, -0.095, 0], [0, -0.08, 0], [0.09, -0.095, 0], [0.195, -0.135, 0]], 0.0075, { color: '#a8683a', top: '#d09a60', gloss: 0.4 }, 6, 10);
}

interface Cut { long: number; sleeve: 0 | 1 | 2; flare?: number; waist?: number; front?: Look; back?: Look; thick?: number; seed?: number; open?: boolean }
/** A top, jacket or dress on a hanger. */
function hung(q: number, cut: Cut) {
  const m = hanger(new Model(q));
  const plain: Look = { dye: true, cell: 'plain', gloss: 0.03 };
  const front = cut.front ?? { dye: true, print: true, cell: 'plain', gloss: 0.03 };
  const back = cut.back ?? plain;
  const thick = cut.thick ?? 0.024;
  const chest: Slice = { y: -0.33, w: 0.228, d: thick * 1.5 };
  const waist: Slice = { y: -0.5, w: cut.waist ?? 0.222, d: thick * 1.6 };
  const hem: Slice = { y: -0.1 - cut.long, w: cut.flare ?? 0.236, d: thick * (cut.flare ? 3 : 1.7) };
  const body: Slice[] = [{ y: -0.088, w: 0.072, d: 0.03 }, { y: -0.108, w: 0.13, d: thick }, { y: -0.14, w: 0.198, d: thick * 1.1 }, { y: -0.2, w: 0.222, d: thick * 1.3 }, chest, waist];
  const steps = cut.long > 0.75 ? 4 : 2;
  for (let i = 1; i <= steps; i++) body.push(between(waist, hem, i / steps));
  sheath(m, body, front, back, cut.flare ? 0.03 : 0.012, cut.flare ? 13 : 7, cut.seed);
  m.put(new THREE.TorusGeometry(0.073, 0.008, 5, m.n(18, 9)), { dye: true, color: '#b8b0b8' }, [0, -0.09, 0.002], [Math.PI / 2 + 0.25, 0, 0], [1, 0.5, 1]);
  if (cut.sleeve) for (const s of [-1, 1]) {
    const end = cut.sleeve === 1 ? -0.36 : -0.68;
    const x = cut.sleeve === 1 ? 0.315 : 0.3;
    const top: Slice = { y: -0.128, x: s * 0.185, w: 0.025, d: 0.016 };
    const arm: Slice[] = [top, { y: -0.17, x: s * 0.225, w: 0.05, d: thick * 1.1 }, { y: -0.24, x: s * 0.262, w: 0.064, d: thick * 1.25 }];
    const cuff: Slice = { y: end, x: s * x, w: cut.sleeve === 1 ? 0.072 : 0.045, d: thick * 1.2 };
    for (const k of cut.sleeve === 1 ? [0.5, 1] : [0.33, 0.66, 1]) arm.push(between(arm[2], cuff, k));
    sheath(m, arm, back, back, 0.008, 9, s + (cut.seed ?? 0));
    if (cut.sleeve === 2) sheath(m, [cuff, { ...cuff, y: cuff.y - 0.045, w: cuff.w * 1.06 }], { ...back, color: '#c0b8c4' }, { ...back, color: '#c0b8c4' });
  }
  return m;
}

/** Trousers held by a clip hanger. */
function trousers(q: number) {
  const m = new Model(q);
  const look: Look = { dye: true, cell: 'denim', gloss: 0.03 };
  m.rod([[0, -0.07, 0], [0, -0.03, 0], [0.018, 0.008, 0], [0, 0.022, 0], [-0.016, 0.01, 0]], 0.0028, GOLD, 5, 12).rod([[-0.17, -0.072, 0], [0.17, -0.072, 0]], 0.005, GOLD, 5);
  for (const s of [-1, 1]) m.box(0.02, 0.05, 0.03, { ...DARK }, [s * 0.14, -0.092, 0]);
  sheath(m, [{ y: -0.09, w: 0.178, d: 0.022 }, { y: -0.125, w: 0.18, d: 0.024 }, { y: -0.24, w: 0.2, d: 0.034 }, { y: -0.34, w: 0.205, d: 0.036 }], { dye: true, cell: 'jeans', gloss: 0.03 }, look);
  for (const s of [-1, 1]) sheath(m, [{ y: -0.33, x: s * 0.102, w: 0.104, d: 0.036 }, { y: -0.6, x: s * 0.1, w: 0.084, d: 0.034 }, { y: -0.85, x: s * 0.098, w: 0.078, d: 0.032 }, { y: -1.1, x: s * 0.098, w: 0.08, d: 0.032 }], look, look, 0.01, 6, s);
  return m;
}

/** A pile of folded clothes. */
function folded(q: number, count: number, tall = 0.034, wide = 0.25, deep = 0.3) {
  const m = new Model(q);
  for (let i = 0; i < count; i++) {
    const y = i * tall + tall / 2;
    const tone = ['#ffffff', '#cfc8d4', '#e8e2ea', '#b8b0c0'][i % 4];
    m.put(q > 0.7 ? new RoundedBoxGeometry(wide, tall * 1.04, deep, 2, tall * 0.48) : new THREE.BoxGeometry(wide, tall, deep), { dye: true, color: tone, cell: 'plain', gloss: 0.02 }, [Math.sin(i * 5) * 0.005, y, Math.sin(i * 3) * 0.006], [0, Math.sin(i * 7) * 0.03, 0]);
  }
  return m;
}

function cap(q: number) {
  const m = new Model(q);
  const crown = new THREE.SphereGeometry(0.095, m.n(20, 10), m.n(8, 5), 0, Math.PI * 2, 0, Math.PI / 2);
  m.put(crown, { dye: true, cell: 'plain', color: '#c8c0c8', top: '#ffffff', gloss: 0.05 }, [0, 0.004, 0], [0, 0, 0], [0.94, 1.05, 1.08]);
  for (let i = 0; i < 3; i++) m.put(new THREE.TorusGeometry(0.0955, 0.0013, 3, m.n(18, 8), Math.PI), { dye: true, color: '#8a8290' }, [0, 0.004, 0], [0, i * 1.047, 0], [1, 1.05, 1]);
  m.put(new THREE.SphereGeometry(0.009, 7, 5), { dye: true, color: '#d0c8d0' }, [0, 0.104, 0]);
  const peak = new THREE.CircleGeometry(0.088, m.n(18, 9), Math.PI, Math.PI);
  const pos = peak.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setZ(i, -Math.pow(pos.getX(i) / 0.088, 2) * 0.022);
  peak.computeVertexNormals();
  m.put(peak, { dye: true, cell: 'plain', color: '#b8b0bc', gloss: 0.05 }, [0, 0.014, 0.072], [-Math.PI / 2, 0, 0], [0.95, 1.05, 1]);
  return m.put(new THREE.PlaneGeometry(0.066, 0.046), { cell: 'tee5', color: '#ffffff' }, [0, 0.056, 0.0985], [-0.35, 0, 0]);
}

/** A western hat with a rolled brim and a pinched crown. */
function hat(q: number) {
  const m = new Model(q);
  const around = m.n(30, 14);
  const felt: Look = { dye: true, cell: 'plain', color: '#d8d0d4', top: '#ffffff', gloss: 0.06 };
  const bend = (geo: THREE.BufferGeometry, f: (p: THREE.Vector3) => void) => {
    const pos = geo.getAttribute('position');
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); f(p); pos.setXYZ(i, p.x, p.y, p.z); }
    geo.computeVertexNormals();
    return geo;
  };
  const brim = new THREE.LatheGeometry([[0.082, 0], [0.12, 0.001], [0.155, 0.003], [0.185, 0.006], [0.187, 0.011], [0.155, 0.008], [0.085, 0.006]].map(([r, y]) => new THREE.Vector2(r, y)), around);
  m.put(bend(brim, (p) => { const r = Math.hypot(p.x, p.z); const k = Math.max(0, (r - 0.1) / 0.09); const s = Math.abs(p.x) / Math.max(r, 0.001); p.y += k * k * (0.062 * s * s - 0.014 * (1 - s * s)); p.x *= 0.94 - k * 0.1 * s; p.z *= 1.14; }), felt);
  const crown = new THREE.LatheGeometry([[0.0005, 0.108], [0.03, 0.114], [0.058, 0.122], [0.073, 0.112], [0.08, 0.08], [0.086, 0.03], [0.088, 0]].map(([r, y]) => new THREE.Vector2(r, y)), around);
  m.put(bend(crown, (p) => { const up = p.y / 0.12; if (p.z > 0) p.x *= 1 - 0.3 * up * up * (p.z / 0.088); p.y -= Math.max(0, 0.02 - Math.abs(p.x) * 0.5) * up; p.z *= 1.18; p.y += p.z * 0.06 * up; }), felt);
  m.put(new THREE.CylinderGeometry(0.0865, 0.0895, 0.02, around, 1, true), { color: '#3a2024', gloss: 0.3 }, [0, 0.014, 0], [0, 0, 0], [1, 1, 1.18]);
  return m.put(new THREE.CircleGeometry(0.011, 8), GOLD, [0.089, 0.015, 0.012], [0, Math.PI / 2, 0]);
}

/** One western boot, pointing forward. */
function boot(q: number) {
  const m = new Model(q);
  const hide: Look = { dye: true, cell: 'leather', color: '#c0b4b4', top: '#ffffff', gloss: 0.24 };
  sheath(m, [{ y: 0.36, w: 0.058, d: 0.062, z: -0.012 }, { y: 0.3, w: 0.056, d: 0.06, z: -0.01 }, { y: 0.2, w: 0.048, d: 0.052, z: -0.01 }, { y: 0.12, w: 0.042, d: 0.055, z: -0.004 }, { y: 0.075, w: 0.041, d: 0.07, z: 0.012 }, { y: 0.035, w: 0.04, d: 0.075, z: 0.012 }], hide, hide);
  m.put(new THREE.SphereGeometry(0.05, m.n(14, 8), m.n(9, 5)), hide, [0, 0.048, 0.075], [0.12, 0, 0], [0.82, 0.66, 1.95]);
  m.put(new THREE.CylinderGeometry(0.05, 0.05, 0.012, m.n(18, 9)), { color: '#8a5a34', gloss: 0.2 }, [0, 0.014, 0.07], [0, 0, 0], [0.8, 1, 2]);
  m.box(0.062, 0.036, 0.058, { color: '#2a1a1e', gloss: 0.3 }, [0, 0.018, -0.038]);
  // Loops to pull it on, and a pale band around the top.
  for (const s of [-1, 1]) m.box(0.005, 0.045, 0.02, { dye: true, color: '#8a8088' }, [s * 0.06, 0.362, -0.012]);
  sheath(m, [{ y: 0.365, w: 0.0595, d: 0.0635, z: -0.012 }, { y: 0.335, w: 0.0585, d: 0.0625, z: -0.011 }], { color: '#f0d8a8', gloss: 0.2 }, { color: '#f0d8a8', gloss: 0.2 });
  return m;
}

/** A structured handbag with two handles and a gold clasp. */
function tote(q: number) {
  const m = new Model(q);
  const hide: Look = { dye: true, cell: 'leather', color: '#c8bcbc', top: '#ffffff', gloss: 0.55 };
  sheath(m, [{ y: 0.2, w: 0.118, d: 0.03 }, { y: 0.17, w: 0.126, d: 0.045 }, { y: 0.09, w: 0.142, d: 0.06 }, { y: 0.02, w: 0.15, d: 0.066 }, { y: 0, w: 0.146, d: 0.062 }], hide, hide);
  m.box(0.238, 0.006, 0.05, { dye: true, color: '#8a8088', gloss: 0.3 }, [0, 0.198, 0]);
  m.box(0.1, 0.05, 0.01, { dye: true, color: '#d8d0d0', cell: 'leather', gloss: 0.55 }, [0, 0.168, 0.046], [-0.16, 0, 0]);
  m.box(0.028, 0.02, 0.012, GOLD, [0, 0.148, 0.054]);
  for (const s of [-1, 1]) {
    m.put(new THREE.TorusGeometry(0.06, 0.0068, m.n(7, 4), m.n(22, 10), Math.PI), { dye: true, color: '#d0c4c4', gloss: 0.6 }, [0, 0.198, s * 0.032], [s * 0.1, 0, 0], [1, 1.35, 1]);
    for (const x of [-0.06, 0.06]) m.put(new THREE.TorusGeometry(0.011, 0.003, 4, m.n(12, 7)), GOLD, [x, 0.192, s * 0.036]);
  }
  return m;
}
/** A round-bottomed saddle bag with a flap and a strap. */
function satchel(q: number) {
  const m = new Model(q);
  const hide: Look = { dye: true, cell: 'leather', color: '#c0b4b4', top: '#f0e8e8', gloss: 0.55 };
  sheath(m, [{ y: 0.17, w: 0.112, d: 0.03 }, { y: 0.11, w: 0.122, d: 0.042 }, { y: 0.045, w: 0.11, d: 0.044 }, { y: 0.008, w: 0.075, d: 0.036 }, { y: 0, w: 0.05, d: 0.02 }], hide, hide);
  sheath(m, [{ y: 0.178, w: 0.113, d: 0.034 }, { y: 0.14, w: 0.12, d: 0.046 }, { y: 0.09, w: 0.1, d: 0.053 }, { y: 0.066, w: 0.05, d: 0.054 }], { ...hide, color: '#ffffff' }, hide);
  m.put(new THREE.TorusGeometry(0.014, 0.004, 5, m.n(14, 8)), GOLD, [0, 0.078, 0.056]);
  return m.rod([[-0.11, 0.165, 0], [-0.1, 0.25, -0.02], [0, 0.31, -0.03], [0.1, 0.25, -0.02], [0.11, 0.165, 0]], 0.006, { dye: true, color: '#a89c9c', gloss: 0.5 }, 5, 16);
}
function shades(q: number) {
  const m = new Model(q);
  for (const s of [-1, 1]) {
    m.put(new THREE.TorusGeometry(0.024, 0.0034, 5, m.n(18, 9)), { dye: true, gloss: 0.9 }, [s * 0.03, 0.026, 0], [0, s * 0.12, 0], [1.1, 0.9, 1]);
    m.put(new THREE.CircleGeometry(0.024, m.n(16, 8)), { color: '#3a2440', top: '#1a1424', gloss: 1 }, [s * 0.03, 0.026, 0.0005], [0, s * 0.12, 0], [1.1, 0.9, 1]);
    m.rod([[s * 0.056, 0.032, -0.003], [s * 0.06, 0.03, -0.06], [s * 0.056, 0.014, -0.1]], 0.0026, { dye: true, gloss: 0.8 }, 4, 5);
  }
  return m.rod([[-0.006, 0.03, 0], [0.006, 0.03, 0]], 0.003, { dye: true, gloss: 0.9 }, 4);
}
/** A belt rolled up on its side, with a big buckle. */
function belt(q: number) {
  const m = new Model(q);
  for (const r of [0.036, 0.043, 0.05]) m.put(new THREE.CylinderGeometry(r, r, 0.034, m.n(24, 12), 1, true), { dye: true, cell: 'leather', gloss: 0.5 }, [0, 0.017, 0]);
  return m.put(new THREE.TorusGeometry(0.02, 0.0045, 5, m.n(16, 8)), GOLD, [0, 0.018, 0.053], [0, 0, 0], [1.25, 0.9, 1]).put(new THREE.CircleGeometry(0.012, 6), GOLD, [0, 0.018, 0.054]);
}

interface Outfit { top: string; cell: string; under?: string; legs: string; shoes: string; sleeve: 1 | 2; hat?: string; skirt?: boolean }
/** A shop dummy in a full outfit, standing on a round foot. */
function dummy(q: number, o: Outfit) {
  const m = new Model(q);
  const skin: Look = { color: '#d8cdbf', top: '#f6eee2', gloss: 0.5 };
  const dyed = (color: string, cell = 'plain'): Look => ({ color, cell, gloss: 0.04 });
  m.put(new THREE.CylinderGeometry(0.2, 0.21, 0.014, m.n(30, 14)), { color: '#a8a4b0', gloss: 0.9 }, [0, 0.007, 0]);
  // Legs.
  const denim = dyed(o.legs, 'denim');
  if (o.skirt) {
    for (const s of [-1, 1]) sheath(m, [{ y: 0.72, x: s * 0.07, w: 0.06, d: 0.065 }, { y: 0.48, x: s * 0.075, w: 0.046, d: 0.052 }, { y: 0.36, x: s * 0.077, w: 0.05, d: 0.056 }, { y: 0.06, x: s * 0.08, w: 0.034, d: 0.038 }], skin, skin);
    sheath(m, [{ y: 1.04, w: 0.125, d: 0.095 }, { y: 0.9, w: 0.175, d: 0.135 }, { y: 0.75, w: 0.205, d: 0.16 }, { y: 0.6, w: 0.235, d: 0.185 }], dyed(o.legs, 'stripes'), dyed(o.legs, 'stripes'), 0.03, 16);
  } else {
    sheath(m, [{ y: 1.04, w: 0.145, d: 0.1 }, { y: 0.95, w: 0.168, d: 0.118 }, { y: 0.84, w: 0.172, d: 0.118 }], dyed(o.legs, 'jeans'), denim);
    for (const s of [-1, 1]) sheath(m, [{ y: 0.86, x: s * 0.085, w: 0.088, d: 0.108 }, { y: 0.66, x: s * 0.092, w: 0.072, d: 0.082 }, { y: 0.47, x: s * 0.098, w: 0.06, d: 0.066 }, { y: 0.28, x: s * 0.103, w: 0.058, d: 0.064, z: -0.01 }, { y: 0.1, x: s * 0.106, w: 0.06, d: 0.066 }, { y: 0.07, x: s * 0.106, w: 0.062, d: 0.07 }], denim, denim, 0.008, 9, s);
  }
  for (const s of [-1, 1]) m.put(new THREE.SphereGeometry(0.05, m.n(14, 8), m.n(8, 5)), { color: o.shoes, cell: 'leather', gloss: 0.5 }, [s * 0.108, 0.045, 0.055], [0, s * 0.12, 0], [0.9, 0.78, 2.2]).box(0.082, 0.014, 0.19, DARK, [s * 0.108, 0.017, 0.05], [0, s * 0.12, 0]);
  // Torso, in a shirt or jacket.
  const front: Look = { color: o.top, cell: o.cell, gloss: 0.04 };
  const back = dyed(o.top, o.cell === 'jacket' ? 'denim' : o.cell.startsWith('tee') ? 'plain' : o.cell);
  const hem = o.skirt ? 1 : 0.93;
  sheath(m, [{ y: 1.5, w: 0.066, d: 0.06, z: -0.012 }, { y: 1.475, w: 0.13, d: 0.078, z: -0.012 }, { y: 1.43, w: 0.198, d: 0.1 }, { y: 1.32, w: 0.198, d: 0.126 }, { y: 1.2, w: 0.175, d: 0.116 }, { y: 1.08, w: 0.165, d: 0.11 }, { y: hem, w: 0.185, d: 0.13 }], front, back, 0.008, 8);
  if (o.under) {
    // An open collar shows the shirt below.
    const v = new THREE.Shape([[-0.045, 0], [0.045, 0], [0, -0.13]].map(([x, y]) => new THREE.Vector2(x, y)));
    m.put(new THREE.ShapeGeometry(v), { color: o.under }, [0, 1.49, 0.068], [-0.38, 0, 0]);
    for (const s of [-1, 1]) m.box(0.06, 0.085, 0.01, { color: o.top, cell: 'denim' }, [s * 0.058, 1.462, 0.072], [-0.45, s * 0.3, s * -0.5]);
  }
  // Arms, one of them a little forward.
  for (const s of [-1, 1]) {
    const f = s > 0 ? 0.05 : 0.015;
    const arm: Slice[] = [{ y: 1.452, x: s * 0.178, w: 0.03, d: 0.04 }, { y: 1.41, x: s * 0.206, w: 0.042, d: 0.058 }, { y: 1.29, x: s * 0.229, w: 0.046, d: 0.057 }, { y: 1.19, x: s * 0.246, w: 0.045, d: 0.053, z: f * 0.3 }, { y: 1.02, x: s * 0.262, w: 0.039, d: 0.045, z: f }, { y: 0.9, x: s * 0.268, w: 0.034, d: 0.037, z: f * 1.7 }];
    const cut = o.sleeve === 1 ? 3 : 5;
    sheath(m, arm.slice(0, cut + 1).map((a, i) => (i === cut && o.sleeve === 1 ? { ...a, w: a.w * 1.16, d: a.d * 1.14 } : a)), back, back);
    sheath(m, [...arm.slice(cut).map((a) => ({ ...a, w: a.w * 0.84, d: a.d * 0.84 })), { y: 0.87, x: s * 0.268, w: 0.024, d: 0.03, z: f * 1.9 }], skin, skin);
    m.put(new THREE.SphereGeometry(0.036, m.n(10, 6), m.n(8, 5)), skin, [s * 0.268, 0.815, f * 2], [0.15, 0, 0], [0.55, 1.65, 0.95]);
  }
  // Neck and a smooth head.
  sheath(m, [{ y: 1.62, w: 0.045, d: 0.047, z: 0 }, { y: 1.48, w: 0.052, d: 0.054, z: -0.01 }], skin, skin);
  m.put(new THREE.SphereGeometry(0.098, m.n(20, 10), m.n(16, 8)), skin, [0, 1.69, 0.012], [0.12, 0, 0], [0.78, 1.16, 0.98]);
  return m;
}

function catalog(q: number) {
  const denim: Look = { dye: true, cell: 'denim', gloss: 0.03 };
  return {
    tee: hung(q, { long: 0.6, sleeve: 1 }),
    vest: hung(q, { long: 0.56, sleeve: 0, waist: 0.2, seed: 2 }),
    shirt: hung(q, { long: 0.68, sleeve: 2, seed: 4, back: { dye: true, print: true, cell: 'plain', gloss: 0.03 } }),
    jacket: hung(q, { long: 0.56, sleeve: 2, thick: 0.036, front: { dye: true, cell: 'jacket', gloss: 0.05 }, back: denim, seed: 1 }),
    leather: hung(q, { long: 0.58, sleeve: 2, thick: 0.036, front: { dye: true, cell: 'leather', gloss: 0.6 }, back: { dye: true, cell: 'leather', gloss: 0.6 }, seed: 3 }),
    dress: hung(q, { long: 1.02, sleeve: 0, waist: 0.15, flare: 0.33, back: { dye: true, print: true, cell: 'plain', gloss: 0.03 }, seed: 5 }),
    trousers: trousers(q), pile: folded(q, 5), jeans: folded(q, 4, 0.046, 0.25, 0.3), cap: cap(q), hat: hat(q), boot: boot(q), tote: tote(q), satchel: satchel(q), shades: shades(q), belt: belt(q),
    guest: dummy(q, { top: '#5f7fb8', cell: 'jacket', under: '#f6eee0', legs: '#4a6aa8', shoes: '#7a4426', sleeve: 2 }),
    dancer: dummy(q, { top: '#fff0d8', cell: 'dots', legs: '#c83a4a', shoes: '#a82438', sleeve: 1, skirt: true }),
  };
}
let made: ReturnType<typeof catalog> | undefined;
export const garments = (full: boolean) => (made ??= catalog(full ? 1 : 0.6));
