import * as THREE from 'three';
import type { LotCar } from '../../shared/layout.ts';
import { along, BLACK, bodywork, CHROME, finish, Parts, ribbon, seam, VOID, wheels, type BodySpec, type Curve, type Finish, type Skin } from './bodywork';
import { sample, windshield } from './tourers';
import { cabin } from './interior';
import { curve, lerp } from './util';

/** Three 1950s-style cars of our own design for the parking lot, with chrome, fins and two-tone lacquer. */
const both = (f: (s: number) => void) => [1, -1].forEach(f);
const CREAM: Finish = { color: '#f3e3cb', rough: 0.3, coat: true };
const PLATE = finish('#e8c874', 0.6);

interface Design {
  length: number;
  width: Curve;
  shoulder: Curve;
  deck: Curve;
  fin: Curve;
  axles: [number, number];
  /** Windshield foot, roof front, roof back and rear window foot. */
  roof?: { a: number; b: number; c: number; d: number; high: number; wide: number };
  /** Where the body is open on top, and the height of the opening's floor. */
  open?: [number, number];
  /** The cream flash along the side. */
  flash?: [number, number];
}
function shape(d: Design): BodySpec {
  const half = d.length / 2;
  const [w, sh, dk, fin] = [d.width, d.shoulder, d.deck, d.fin].map(curve);
  const line = (x: (z: number) => number, y: (z: number) => number) => ({ x: sample(half, x, 64), y: sample(half, y, 64) });
  const base = (z: number) => lerp(0.26, 0.4, Math.pow(Math.abs(z) / half, 8));
  const step = THREE.MathUtils.smoothstep;
  const r = d.roof;
  /** 1 under the roof, 0 on the hood, sloping at both windows. */
  const up = (z: number) => (r ? THREE.MathUtils.clamp((z - r.a) / (r.b - r.a), 0, 1) * THREE.MathUtils.clamp((r.d - z) / (r.d - r.c), 0, 1) : 0);
  const near = (z: number) => (r ? step(z, r.a - 0.25, r.a) * (1 - step(z, r.d, r.d + 0.25)) : d.open ? step(z, d.open[0] - 0.25, d.open[0]) * (1 - step(z, d.open[1], d.open[1] + 0.25)) : 0);
  const sill = r ? Math.min(dk(r.a), dk(r.d)) - 0.03 : 0;
  const foot = (z: number) => lerp(lerp(sh(z), dk(z), 0.45), r ? Math.min(sill, dk(z)) : sh(z), near(z));
  return {
    length: d.length,
    lines: {
      floor: line(() => 0, base),
      sill: line((z) => w(z) * 0.8, base),
      edge: line((z) => w(z) * 0.955, (z) => base(z) + 0.012),
      low: line((z) => w(z) * 0.985, (z) => lerp(base(z), sh(z), 0.2)),
      waist: line(w, (z) => lerp(base(z), sh(z), 0.56)),
      belt: line((z) => w(z) * 0.985, (z) => sh(z) - 0.1),
      shoulder: line((z) => w(z) * 0.925, (z) => sh(z) + fin(z)),
      deck: line((z) => w(z) * lerp(0.72, 0.845, near(z)), (z) => foot(z) + fin(z) * 0.1),
      rail: line((z) => w(z) * lerp(0.42, r ? r.wide : 0.42, near(z)), (z) => lerp(lerp(sh(z), dk(z), 0.9), sill + (r?.high ?? 0), up(z))),
      top: line(() => 0, (z) => (r ? lerp(dk(z), sill + r.high + 0.1, up(z)) : dk(z))),
    },
    sharp: ['edge', 'belt', 'shoulder', 'deck', 'low'],
    plan: [[-half, 0.14], [-half + 0.8, 0.07], [r?.a ?? -0.8, 0.16], [0, 0], [r?.c ?? 1, 0], [r?.d ?? 1.4, -0.1], [half, -0.12]],
    wheels: { r: 0.345, arch: 0.405, z: d.axles },
    cuts: [...(r ? [r.a, r.b, r.c, r.d, r.a + 0.2, r.d - 0.14] : []), ...(d.open ?? []), ...(d.flash ?? [])],
    front: 'paint',
    back: 'paint',
    skin: (above, z): Skin => {
      if (above === 'floor' || above === 'sill' || above === 'edge') return BLACK;
      if (d.open && z > d.open[0] && z < d.open[1] && (above === 'deck' || above === 'rail')) return '';
      if (r && (above === 'deck' || above === 'rail') && z > r.a && z < r.d) {
        // Solid pillars at the back hold the roof up.
        if (above === 'deck') return z > r.c ? 'paint' : 'glass';
        return z < r.b || z > r.c ? 'glass' : CREAM;
      }
      if (d.flash && z > d.flash[0] && z < d.flash[1] && (above === 'low' || above === 'waist')) return above === 'waist' ? CREAM : 'paint';
      return 'paint';
    },
  };
}

const DESIGNS: Record<LotCar, Design> = {
  convertible: {
    length: 5.5, axles: [-1.72, 1.62], open: [-0.72, 1.24], flash: [-0.3, 2.35],
    width: [[-2.75, 0.8], [-2.5, 0.92], [-1.6, 0.985], [0, 0.985], [1.5, 0.985], [2.4, 0.93], [2.75, 0.84]],
    shoulder: [[-2.75, 0.74], [-2.4, 0.83], [-1, 0.885], [0.4, 0.86], [1.6, 0.9], [2.75, 0.86]],
    deck: [[-2.75, 0.78], [-2.3, 0.93], [-1, 0.995], [1.3, 0.97], [2.2, 0.93], [2.75, 0.84]],
    fin: [[-2.75, 0.012], [0.4, 0.012], [1.4, 0.07], [2.4, 0.31], [2.75, 0.36]],
  },
  coupe: {
    length: 5.3, axles: [-1.66, 1.55], flash: [-1.1, 2.3],
    width: [[-2.65, 0.84], [-2.4, 0.94], [-1.5, 0.985], [0, 0.97], [1.4, 0.99], [2.3, 0.95], [2.65, 0.84]],
    shoulder: [[-2.65, 0.78], [-2.3, 0.87], [-0.8, 0.91], [1, 0.92], [2.1, 0.88], [2.65, 0.78]],
    deck: [[-2.65, 0.82], [-2.2, 0.98], [-0.9, 1.05], [1.2, 1.05], [2.1, 0.97], [2.65, 0.8]],
    fin: [[-2.65, 0.022], [0.7, 0.022], [1.8, 0.1], [2.65, 0.15]],
    roof: { a: -1.0, b: -0.34, c: 0.82, d: 1.42, high: 0.5, wide: 0.69 },
  },
  pickup: {
    length: 5.1, axles: [-1.6, 1.5], open: [0.72, 2.42],
    width: [[-2.55, 0.8], [-2.25, 0.93], [-1.4, 0.985], [-0.3, 0.93], [0.5, 0.93], [1.4, 0.98], [2.3, 0.94], [2.55, 0.9]],
    shoulder: [[-2.55, 0.86], [-2.2, 0.97], [-0.8, 1.02], [0.4, 1.02], [0.75, 0.99], [2.55, 0.99]],
    deck: [[-2.55, 0.95], [-2.2, 1.12], [-1, 1.2], [0.4, 1.14], [0.75, 1.0], [2.55, 1.0]],
    fin: [[-2.55, 0.016], [2.55, 0.022]],
    roof: { a: -1.02, b: -0.52, c: 0.44, d: 0.64, high: 0.58, wide: 0.71 },
  },
};
const SPECS = Object.fromEntries(Object.entries(DESIGNS).map(([k, d]) => [k, shape(d)])) as Record<LotCar, BodySpec>;

export function retro(type: LotCar, q: number) {
  const parts = new Parts(q);
  const d = DESIGNS[type];
  const body = bodywork(SPECS[type], parts);
  const { half, on } = body;
  const fz = -half;
  const spot = (s: number, z: number, up: number, out = 0): THREE.Vector3Tuple => { const p = on(z, up, out); return [s * p.x, p.y, p.z]; };
  const wide = (z: number) => body.line('belt', z)[0];
  wheels(parts, body, 'white', CHROME, undefined, 0.2);

  // ---- Inside ----
  if (type === 'convertible') {
    cabin(parts, body, { mood: 'chrome', from: -0.72, to: 1.3, floor: 0.36, cowl: -0.72, rows: [{ x: 0.42, z: 0.16, y: 0.6, bench: true }, { x: 0.42, z: 0.92, y: 0.6, bench: true }], leather: '#f0dfc8', insert: '#c04a42', piping: '#f7ecdc', dash: '#a53a36', trim: finish('#f3e3cb', 0.25), carpet: '#5a3038', light: '#ffcf8a' });
    windshield(parts, body, { z: -0.72, high: 0.28, rake: 0.2, wide: 0.79, top: 0.72, rim: 0.008, frame: CHROME });
    both((s) => parts.fine && parts.rod([spot(s, -0.8, 8.6, 0.012), spot(s, -0.74, 7.6, 0.03)], 0.006, CHROME, 4));
    // The folded roof, under its boot.
    parts.box(1.4, 0.12, 0.3, 0.055, finish('#f0dfc8', 0.8), [0, 0.97, 1.53]);
  } else {
    const r = d.roof!;
    cabin(parts, body, type === 'pickup'
      ? { mood: 'chrome', from: r.a + 0.1, to: r.d - 0.03, floor: 0.42, cowl: r.a, rows: [{ x: 0.4, z: 0.13, y: 0.68, bench: true }], leather: '#8a5a44', insert: '#d9b98c', piping: '#f3e3cb', dash: '#6b4536', trim: finish('#7a4526', 0.18), carpet: '#3a262c', light: '#ffcf8a' }
      : { mood: 'chrome', from: r.a + 0.1, to: r.d - 0.02, floor: 0.36, cowl: r.a, rows: [{ x: 0.42, z: 0.14, y: 0.6, bench: true }, { x: 0.42, z: 0.92, y: 0.6, bench: true }], leather: '#dcc7b2', insert: '#2f7f7c', piping: '#f3e3cb', dash: '#256a68', trim: finish('#f3e3cb', 0.25), carpet: '#243a3c', light: '#ffcf8a' });
    // Bright frames around the windows, and a gutter along the roof.
    both((s) => {
      parts.rod(along(r.a + 0.01, r.d - 0.01, 7.03, 16).map(([z, up]) => spot(s, z, up, 0.004)), 0.011, CHROME, 5);
      // Flat and facing out, so nobody inside sees it cross the movie.
      const gutter = along(r.b + 0.02, r.c - 0.02, 7.99, 9).map(([z, up]) => spot(s, z, up, 0.012));
      parts.put(ribbon(gutter, gutter.map(([x, y, z]) => [x + s * 0.004, y - 0.024, z]), s < 0), { ...CREAM, color: '#b9b4c9' });
      if (type === 'coupe') parts.rod([spot(s, 0.42, 7.06, 0.002), spot(s, 0.42, 7.95, 0.002)], 0.012, BLACK, 5);
      if (parts.fine) parts.rod([spot(s, r.a - 0.03, 8.7, 0.012), spot(s, r.a + 0.04, 8.1, 0.016)], 0.006, CHROME, 4);
    });
  }
  if (type === 'pickup') {
    // Wooden bed with steel strips and side rails.
    const wood = ['#8a5f4a', '#7c5341'];
    for (let i = -4; i <= 4; i++) parts.box(0.165, 0.02, 1.68, 0.004, finish(wood[Math.abs(i) % 2], 0.85), [i * 0.175, 0.62, 1.57]);
    if (parts.fine) for (let i = -4; i <= 3; i++) parts.box(0.012, 0.008, 1.68, 0.002, CHROME, [(i + 0.5) * 0.175, 0.632, 1.57]);
    const wall = finish('#4a3238', 0.7);
    both((s) => {
      parts.box(0.03, 0.38, 1.7, 0.01, wall, [s * 0.765, 0.8, 1.57]);
      parts.rod([[s * 0.83, 1.13, 0.82], [s * 0.83, 1.13, 2.3]], 0.018, CHROME, 7);
      for (const z of [0.84, 1.57, 2.28]) parts.rod([[s * 0.83, 1.0, z], [s * 0.83, 1.13, z]], 0.014, CHROME, 6);
    });
    for (const z of [0.73, 2.41]) parts.box(1.54, 0.38, 0.03, 0.01, wall, [0, 0.8, z]);
    // A straw bale to sit on.
    const straw = finish('#d9b15f', 0.95);
    parts.box(1.36, 0.44, 0.5, 0.05, straw, [0, 0.85, 1.98]);
    if (parts.fine) for (const x of [-0.42, 0.42]) parts.box(0.02, 0.452, 0.512, 0.006, finish('#8a4a35', 0.9), [x, 0.85, 1.98]);
    parts.box(0.9, 0.06, 0.012, 0.004, CREAM, [0, 0.84, half + 0.036]);
  }

  // ---- Chrome along the sides ----
  both((s) => {
    if (d.flash) {
      const [a, b] = d.flash;
      for (const u of [4.02, 4.98]) parts.rod(along(a, b, u, 16).map(([z, up]) => spot(s, z, up, 0.006)), 0.011, CHROME, 5);
      parts.rod([spot(s, a, 4.02, 0.006), spot(s, a - 0.05, 4.5, 0.008), spot(s, a, 4.98, 0.006)], 0.011, CHROME, 5);
    } else parts.rod(along(-2.1, 0.5, 4.5, 12).map(([z, up]) => spot(s, z, up, 0.006)), 0.013, CHROME, 5);
    parts.rod([[s * wide(-1) * 0.975, 0.3, -1.16], [s * wide(1) * 0.975, 0.3, 1.06]], 0.022, CHROME, 7);
    // Door handle, mirror and three portholes.
    parts.rod([spot(s, 0.02, 5.3, 0.012), spot(s, 0.09, 5.3, 0.03), spot(s, 0.18, 5.3, 0.012)], 0.01, CHROME, 5);
    const arm = spot(s, -0.66, 6.3);
    parts.rod([arm, [arm[0] + s * 0.05, arm[1] + 0.09, arm[2]]], 0.01, CHROME, 5);
    parts.put(new THREE.SphereGeometry(0.066, parts.n(14, 8), parts.n(9, 5)), CHROME, [arm[0] + s * 0.07, arm[1] + 0.13, arm[2]], [0, 0, 0], [1, 0.85, 0.55]);
    if (parts.fine && type !== 'pickup') for (let i = 0; i < 3; i++) {
      const p = spot(s, -1.12 + i * 0.13, 5.35, 0.004);
      parts.put(new THREE.TorusGeometry(0.03, 0.007, 5, 16), CHROME, p, [0, Math.PI / 2, 0]);
      parts.put(new THREE.CircleGeometry(0.028, 14), VOID, p, [0, (s * Math.PI) / 2, 0]);
    }
  });
  // Panel gaps.
  const door = type === 'pickup' ? [-0.72, 0.5] : [-0.66, 0.44];
  for (const z of door) seam(parts, body, [[z, 6.9], [z, 5.9], [z, 5], [z, 4], [z, 3.1]]);
  const hoodEnd = (d.roof?.a ?? -0.72) - 0.1;
  seam(parts, body, along(fz + 0.22, hoodEnd, 7.1, 12));
  seam(parts, body, [[hoodEnd, 7.1], [hoodEnd, 8], [hoodEnd, 8.99]]);
  if (type !== 'pickup') {
    const from = (d.roof?.d ?? 1.5) + 0.12;
    seam(parts, body, along(from, half - 0.16, 7.15, 10));
    seam(parts, body, [[from, 7.15], [from, 8], [from, 8.99]]);
  }

  // ---- Bumpers ----
  const bumper = (z: number, dir: number, y: number) => {
    const w = wide(z) + 0.06;
    const bend = (h: number, r: number, push: number) => parts.rod([[-w - 0.01, h + 0.01, z - dir * 0.45], [-w, h, z - dir * 0.06], [-w * 0.82, h, z + dir * (0.1 + push)], [0, h, z + dir * (0.17 + push)], [w * 0.82, h, z + dir * (0.1 + push)], [w, h, z - dir * 0.06], [w + 0.01, h + 0.01, z - dir * 0.45]], r, CHROME, 10, 40);
    bend(y, 0.07, 0);
    if (parts.fine) bend(y + 0.085, 0.02, -0.02);
    both((s) => {
      parts.put(new THREE.SphereGeometry(0.085, parts.n(16, 8), parts.n(10, 6)), CHROME, [s * 0.4, y + 0.03, z + dir * 0.2], [0, 0, 0], [0.9, 1.5, 0.95]);
      if (type === 'convertible') parts.put(new THREE.ConeGeometry(0.06, 0.16, parts.n(14, 7)), CHROME, [s * 0.4, y + 0.03, z + dir * 0.32], [dir * Math.PI / 2, 0, 0]);
    });
  };
  bumper(fz, -1, 0.44);
  bumper(half, 1, 0.46);

  // ---- Face ----
  const gy = type === 'pickup' ? 0.74 : 0.655;
  const gw = wide(fz) * (type === 'pickup' ? 0.56 : 0.58);
  parts.box(gw * 2, 0.2, 0.1, 0.04, VOID, [0, gy, fz - 0.0]);
  parts.rod([[-gw, gy + 0.1, fz - 0.05], [gw, gy + 0.1, fz - 0.05]], 0.014, CHROME, 6);
  parts.rod([[-gw, gy - 0.1, fz - 0.05], [gw, gy - 0.1, fz - 0.05]], 0.012, CHROME, 6);
  if (type === 'convertible') for (let i = -7; i <= 7; i++) parts.rod([[i * gw / 7.4, gy - 0.1, fz - 0.05], [i * gw / 7.4, gy, fz - 0.075], [i * gw / 7.4, gy + 0.1, fz - 0.05]], 0.008, CHROME, 5, 4);
  else if (type === 'coupe') {
    for (let i = 1; i < (parts.fine ? 6 : 3); i++) parts.rod([[-gw, gy - 0.1 + i * 0.034, fz - 0.05], [gw, gy - 0.1 + i * 0.034, fz - 0.05]], 0.0055, CHROME, 4);
    parts.put(new THREE.SphereGeometry(0.075, parts.n(18, 8), parts.n(12, 6)), CHROME, [0, gy, fz - 0.06], [0, 0, 0], [1, 1, 0.9]);
  } else for (let i = 0; i < 3; i++) parts.box(gw * 2, 0.026, 0.04, 0.01, CREAM, [0, gy - 0.055 + i * 0.055, fz - 0.05]);
  both((s) => {
    const x = s * wide(fz) * 0.79;
    const y = type === 'pickup' ? 0.85 : 0.735;
    for (const k of type === 'coupe' ? [0, 1] : [0]) {
      const r = type === 'coupe' ? 0.083 : 0.108;
      const cx = type === 'coupe' ? x + s * (k ? -0.115 : 0.075) : x;
      parts.put(new THREE.CylinderGeometry(r + 0.016, r + 0.028, 0.2, parts.n(28, 12)), CHROME, [cx, y, fz + 0.03], [Math.PI / 2, 0, 0]);
      parts.put(new THREE.CircleGeometry(r, parts.n(26, 12)), finish('#cfcbdc', 0.18, true), [cx, y, fz - 0.071], [0, Math.PI, 0]);
      parts.put(new THREE.SphereGeometry(r * 0.99, parts.n(22, 10), parts.n(8, 5), 0, Math.PI * 2, 0, Math.PI / 2), finish('#f6ecdd', 0.14), [cx, y, fz - 0.066], [-Math.PI / 2, 0, 0], [1, 0.34, 1]);
      if (parts.fine) parts.put(new THREE.SphereGeometry(r * 0.32, 12, 8), CHROME, [cx, y, fz - 0.085], [0, 0, 0], [1, 1, 0.5]);
    }
    // Amber corner lamps, and a bright brow over each headlamp.
    parts.light(new THREE.SphereGeometry(0.035, 12, 8), '#ff9a3d', 0.6, [x, y - 0.16, fz - 0.02]);
    parts.put(new THREE.TorusGeometry(0.04, 0.007, 5, parts.n(18, 8)), CHROME, [x, y - 0.16, fz - 0.035]);
    parts.rod([[x - s * 0.17, y + 0.1, fz - 0.03], [x, y + 0.14, fz - 0.075], [x + s * 0.13, y + 0.1, fz + 0.02]], 0.014, CHROME, 6, 8);
  });
  // A rocket on the hood, and a V below it.
  const nose = on(fz + 0.46, 8.99).y;
  parts.put(new THREE.ConeGeometry(0.026, 0.36, parts.n(12, 6)), CHROME, [0, nose + 0.05, fz + 0.5], [-Math.PI / 2 - 0.05, 0, 0]);
  if (parts.fine) {
    both((s) => parts.box(0.13, 0.008, 0.07, 0.003, CHROME, [s * 0.06, nose + 0.052, fz + 0.62], [0, s * -0.5, 0]));
    both((s) => parts.rod([[0, gy + 0.16, fz - 0.058], [s * 0.12, gy + 0.21, fz - 0.03]], 0.01, type === 'pickup' ? CHROME : CHROME, 5));
  }
  parts.rod(Array.from({ length: 9 }, (_, i) => { const p = on(lerp(fz + 0.7, hoodEnd - 0.05, i / 8), 8.99, 0.005); return [0, p.y, p.z] as THREE.Vector3Tuple; }), 0.007, CHROME, 4);

  // ---- Tail ----
  const rz = half + 0.035;
  both((s) => {
    const x = s * wide(half);
    if (type === 'convertible') {
      for (const dy of [0.02, 0.17]) {
        parts.light(new THREE.ConeGeometry(0.05, 0.16, parts.n(16, 8)), '#f0141c', 1.05, [x * 0.9, 0.86 + dy, rz + 0.05], [Math.PI / 2, 0, 0]);
        parts.put(new THREE.CylinderGeometry(0.062, 0.055, 0.1, parts.n(18, 9)), CHROME, [x * 0.9, 0.86 + dy, rz - 0.05], [Math.PI / 2, 0, 0]);
      }
      parts.rod(along(1.5, half - 0.02, 6, 8).map(([z, up]) => spot(s, z, up, 0.004)), 0.009, CHROME, 5);
    } else if (type === 'coupe') {
      parts.box(0.52, 0.15, 0.05, 0.022, CHROME, [x * 0.64, 0.73, rz - 0.012]);
      for (const k of [0, 1, 2]) parts.light(new THREE.BoxGeometry(0.135, 0.085, 0.02), k === 2 ? '#ffe9d0' : '#f0141c', k === 2 ? 0.55 : 1.05, [x * 0.64 + s * (0.155 - k * 0.155), 0.73, rz + 0.012]);
    } else {
      parts.put(new THREE.CylinderGeometry(0.078, 0.085, 0.06, parts.n(20, 10)), CHROME, [x * 0.87, 0.8, rz - 0.01], [Math.PI / 2, 0, 0]);
      parts.light(new THREE.CircleGeometry(0.064, parts.n(20, 10)), '#f0141c', 1.05, [x * 0.87, 0.8, rz + 0.022]);
    }
    parts.put(new THREE.CylinderGeometry(0.035, 0.038, 0.18, parts.n(14, 7), 1, true), CHROME, [s * 0.58, 0.28, half - 0.02], [Math.PI / 2, 0, 0]);
  });
  parts.box(0.36, 0.17, 0.014, 0.01, CHROME, [0, type === 'pickup' ? 0.68 : 0.64, rz]);
  parts.box(0.32, 0.13, 0.014, 0.006, PLATE, [0, type === 'pickup' ? 0.68 : 0.64, rz + 0.006]);
  if (type !== 'pickup') parts.rod([[-wide(half) * 0.78, 0.55, rz + 0.01], [wide(half) * 0.78, 0.55, rz + 0.01]], 0.012, CHROME, 5);
  // A whip antenna.
  const mast = spot(1, fz + 1.15, 6.4);
  parts.rod([mast, [mast[0] + 0.01, mast[1] + 0.72, mast[2] + 0.16]], 0.0045, CHROME, 4);
  return parts.done();
}
