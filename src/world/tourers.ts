import * as THREE from 'three';
import { along, BLACK, bodywork, CARBON, CHROME, finish, Parts, ribbon, seam, VOID, wheels, type Body, type BodySpec, type Curve, type Finish, type Line } from './bodywork';
import { cabin } from './interior';
import { curve, lerp } from './util';

/**
 * The two open-top cars on the crew's hill: Comet, a flowing grand tourer, and
 * Regent, a stately long-nosed cabriolet. Both are our own designs.
 */
const both = (f: (s: number) => void) => [1, -1].forEach(f);
/** Turns a formula into a line for the body builder. */
export const sample = (half: number, f: (z: number) => number, count = 48): Curve => Array.from({ length: count + 1 }, (_, i) => { const z = lerp(-half, half, i / count); return [z, f(z)]; });

interface Flow { length: number; width: Curve; belt: Curve; shoulder: Curve; deck: Curve; tuck: number; floor: number; scoop?: Curve; well: [number, number] }
/** Ten body lines from five measured ones. Around the seats the deck line moves out to the top of the doors. */
function flowing(f: Flow): Record<Line, { x: Curve; y: Curve }> {
  const half = f.length / 2;
  const [w, belt, shoulder, deck] = [f.width, f.belt, f.shoulder, f.deck].map(curve);
  const dent = curve(f.scoop ?? [[-3, 0], [3, 0]]);
  const base = (z: number) => f.floor + 0.14 * Math.pow(Math.abs(z) / half, 9);
  const open = (z: number) => THREE.MathUtils.smoothstep(z, f.well[0] - 0.3, f.well[0] - 0.02) * (1 - THREE.MathUtils.smoothstep(z, f.well[1] + 0.02, f.well[1] + 0.35));
  const line = (x: (z: number) => number, y: (z: number) => number) => ({ x: sample(half, x), y: sample(half, y) });
  const rise = (z: number, u: number) => shoulder(z) + (deck(z) - shoulder(z)) * (1 - Math.pow(u, 2.4));
  return {
    floor: line(() => 0, base),
    sill: line((z) => w(z) * 0.84, base),
    edge: line((z) => w(z) * 0.955, (z) => base(z) + 0.015),
    low: line((z) => w(z) * 0.978 - dent(z) * 0.5, (z) => lerp(base(z), belt(z), 0.3)),
    waist: line((z) => w(z) * 0.985 - dent(z), (z) => lerp(base(z), belt(z), 0.72)),
    belt: line(w, belt),
    shoulder: line((z) => w(z) * f.tuck, shoulder),
    deck: line((z) => w(z) * f.tuck * lerp(0.62, 0.93, open(z)), (z) => rise(z, lerp(0.62, 0.93, open(z)))),
    rail: line((z) => w(z) * f.tuck * 0.32, (z) => rise(z, 0.32)),
    top: line(() => 0, deck),
  };
}

/** A bent sheet of glass with thin edges, on posts. Only the outside is drawn. */
export function windshield(parts: Parts, body: Body, o: { z: number; high: number; rake: number; wide: number; top: number; rim: number; frame: Finish; bow?: number }) {
  const foot = body.on(o.z, 8.99).y;
  const arc = (back: number, wide: number, y: number) => Array.from({ length: 17 }, (_, i) => {
    const a = lerp(-1, 1, i / 16);
    return [a * wide, y - Math.pow(Math.abs(a), 4) * 0.03, o.z + back + Math.pow(Math.abs(a), 2.4) * (o.bow ?? 0.34)] as THREE.Vector3Tuple;
  });
  const low = arc(-0.08, o.wide, foot - 0.03);
  const high = arc(o.rake, o.top, foot + o.high);
  parts.raw('glass', glassy(ribbon(low, high, false)));
  parts.rod(high, o.rim, o.frame, 5, 26);
  parts.rod(low, 0.014, o.frame, 5, 26);
  for (const i of [0, 16]) parts.rod([low[i], high[i]], 0.017, o.frame, 6);
  return { low, high };
}
export function glassy(g: THREE.BufferGeometry) {
  const out = g.toNonIndexed();
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(out.getAttribute('position').count * 4).fill(1), 4));
  return out;
}

const COMET: BodySpec = {
  length: 4.8,
  lines: flowing({
    length: 4.8, tuck: 0.84, floor: 0.14, well: [-0.56, 0.86],
    width: [[-2.4, 0.66], [-2.15, 0.84], [-1.5, 0.99], [-0.3, 0.91], [0.5, 0.93], [1.42, 1.035], [2.1, 0.94], [2.4, 0.76]],
    belt: [[-2.4, 0.5], [-1.5, 0.6], [0, 0.56], [1.42, 0.68], [2.4, 0.68]],
    shoulder: [[-2.4, 0.57], [-2, 0.74], [-1.5, 0.885], [-0.7, 0.83], [0.3, 0.84], [1.38, 0.985], [2.1, 0.92], [2.4, 0.78]],
    deck: [[-2.4, 0.6], [-2, 0.75], [-1.2, 0.865], [-0.7, 0.92], [0.9, 0.95], [1.5, 0.975], [2.4, 0.8]],
    scoop: [[-1.3, 0], [-0.9, 0.07], [-0.3, 0.05], [0.5, 0.03], [0.9, 0]],
  }),
  sharp: ['edge', 'low', 'deck'],
  plan: [[-2.4, 0.42], [-1.9, 0.3], [-1, 0.12], [-0.4, 0], [1.5, 0], [2.4, -0.3]],
  wheels: { r: 0.355, arch: 0.4, z: [-1.5, 1.42] },
  cuts: [-0.56, 0.86, -1.02, -0.72],
  front: 'paint',
  back: 'paint',
  skin: (above, z) => {
    if (above === 'floor' || above === 'sill' || above === 'edge') return CARBON;
    if ((above === 'deck' || above === 'rail') && z > -0.56 && z < 0.86) return '';
    if (above === 'waist' && z > -1.02 && z < -0.72) return VOID;
    return 'paint';
  },
};
export function comet(q: number) {
  const parts = new Parts(q);
  const body = bodywork(COMET, parts);
  const { half, on } = body;
  const fz = -half;
  const spot = (s: number, z: number, up: number, out = 0): THREE.Vector3Tuple => { const p = on(z, up, out); return [s * p.x, p.y, p.z]; };
  wheels(parts, body, 'spoke', CHROME, '#e0a83e');
  cabin(parts, body, { mood: 'dials', from: -0.56, to: 0.92, floor: 0.26, cowl: -0.56, rows: [{ x: 0.4, z: 0.38, y: 0.45 }], leather: '#a9552f', insert: '#8a4022', piping: '#f4dcb4', dash: '#241a1c', trim: CARBON, carpet: '#2e1a18', light: '#ffab5e' });
  windshield(parts, body, { z: -0.56, high: 0.2, rake: 0.22, wide: 0.72, top: 0.65, rim: 0.005, frame: CHROME });

  // Oval mouth with fine teeth and a ring.
  parts.put(new THREE.SphereGeometry(0.5, parts.n(30, 12), parts.n(14, 8)), VOID, [0, 0.41, fz + 0.03], [0, 0, 0], [1.02, 0.25, 0.14]);
  parts.put(new THREE.TorusGeometry(0.5, 0.013, 6, parts.n(44, 16)), CHROME, [0, 0.41, fz - 0.018], [0, 0, 0], [1.03, 0.26, 1]);
  const teeth = parts.n(8, 4);
  for (let i = -teeth; i <= teeth; i++) {
    const x = (i / (teeth + 0.6)) * 0.5;
    const h = 0.125 * Math.sqrt(Math.max(0, 1 - (x / 0.51) ** 2));
    parts.rod([[x, 0.41 - h, fz - 0.022], [x, 0.41 + h, fz - 0.022]], 0.0045, CHROME, 4);
  }
  parts.put(new THREE.TorusGeometry(0.1, 0.01, 6, parts.n(28, 12)), CHROME, [0, 0.41, fz - 0.04]);
  parts.put(new THREE.CircleGeometry(0.052, 5), CHROME, [0, 0.41, fz - 0.044], [0, Math.PI, 0]);
  both((s) => {
    // Headlamps under clear covers that follow the fender.
    const at = spot(s, -2.14, 6.08, -0.01);
    parts.put(new THREE.SphereGeometry(0.13, parts.n(22, 10), parts.n(12, 7)), BLACK, [at[0], at[1] - 0.035, at[2] + 0.075], [0.42, s * -0.4, 0], [0.8, 0.6, 1.2]);
    parts.put(new THREE.TorusGeometry(0.085, 0.01, 6, parts.n(24, 12)), CHROME, [at[0] - s * 0.005, at[1] + 0.012, at[2] - 0.085], [0.25, s * -0.45, 0]);
    parts.light(new THREE.TorusGeometry(0.068, 0.008, 6, parts.n(24, 12)), '#e9f4ff', 1.5, [at[0] - s * 0.005, at[1] + 0.012, at[2] - 0.092], [0.25, s * -0.45, 0]);
    parts.light(new THREE.SphereGeometry(0.032, 10, 8), '#fff6e0', 1.2, [at[0] - s * 0.005, at[1] + 0.012, at[2] - 0.085]);
    // Vent, spear, mirror, handle.
    for (let i = 0; i < 3; i++) parts.rod([spot(s, -1.0, 4.25 + i * 0.25, 0.01), spot(s, -0.74, 4.25 + i * 0.25, 0.012)], 0.009, CHROME, 5);
    parts.rod(along(-0.68, 0.92, (t) => 4.35 + Math.sin(t * Math.PI) * 0.18, 9).map(([z, up]) => spot(s, z, up, 0.008)), 0.01, CHROME, 5);
    parts.rod([spot(s, 0.42, 5.5, 0.014), spot(s, 0.5, 5.52, 0.024), spot(s, 0.6, 5.5, 0.014)], 0.008, CHROME, 5);
    parts.rod([spot(s, -0.42, 6.2), [s * 0.99, 0.96, -0.36]], 0.01, CHROME, 5);
    parts.put(new THREE.SphereGeometry(0.075, parts.n(16, 8), parts.n(10, 6)), 'paint', [s * 1.03, 0.975, -0.36], [0, 0, 0], [1.25, 0.72, 0.8]);
    parts.put(new THREE.CircleGeometry(0.06, parts.n(16, 8)), CHROME, [s * 1.03, 0.975, -0.312], [0, 0, 0], [1.3, 0.72, 1]);
    // Tail: two rings of light, twin pipes, and hoops behind the seats.
    for (const r of [0.095, 0.05]) parts.light(new THREE.TorusGeometry(r, 0.012, 6, parts.n(26, 10)), '#ff1f2a', 1.3, [s * 0.53, 0.68, half + 0.01], [0, s * 0.25, 0]);
    parts.put(new THREE.CircleGeometry(0.112, parts.n(24, 10)), BLACK, [s * 0.53, 0.68, half + 0.002], [0, s * 0.25, 0]);
    parts.put(new THREE.TorusGeometry(0.115, 0.007, 6, parts.n(26, 10)), CHROME, [s * 0.53, 0.68, half + 0.006], [0, s * 0.25, 0]);
    for (const dx of [0.3, 0.44]) {
      parts.put(new THREE.CylinderGeometry(0.043, 0.046, 0.16, parts.n(18, 8), 1, true), CHROME, [s * dx, 0.25, half - 0.05], [Math.PI / 2, 0, 0]);
      parts.put(new THREE.CircleGeometry(0.04, parts.n(14, 8)), VOID, [s * dx, 0.25, half - 0.03]);
    }
    parts.put(new THREE.TorusGeometry(0.15, 0.016, 8, parts.n(20, 9), Math.PI), CHROME, [s * 0.4, on(0.94, 8).y - 0.01, 0.94]);
    if (parts.fine) parts.rod([[s * 0.4, on(0.95, 8).y + 0.035, 0.97], [s * 0.4, on(1.35, 8).y + 0.005, 1.35], [s * 0.4, on(1.75, 8).y - 0.045, 1.75]], 0.055, 'paint', 12);
  });
  seam(parts, body, along(-2.25, -0.64, 7.15, 12));
  seam(parts, body, [[-0.64, 7.15], [-0.645, 8], [-0.645, 8.99]]);
  seam(parts, body, [[-0.5, 6.9], [-0.52, 5.9], [-0.52, 5], [-0.48, 4], [-0.42, 3.1]]);
  seam(parts, body, [[0.66, 6.9], [0.68, 5.9], [0.66, 5], [0.58, 4], [0.5, 3.1]]);
  seam(parts, body, along(1.12, 2.2, 7.3, 10));
  seam(parts, body, [[1.12, 7.3], [1.11, 8], [1.11, 8.99]]);
  parts.rod(Array.from({ length: 12 }, (_, i) => { const p = on(lerp(fz + 0.12, -0.68, i / 11), 8.99, 0.006); return [0, p.y, p.z] as THREE.Vector3Tuple; }), 0.008, CHROME, 5);
  // Louvres in the hood, wipers and a filler cap.
  both((s) => {
    for (let i = 0; i < 5; i++) parts.rod([spot(s, -1.45 + i * 0.07, 7.35, 0.002), spot(s, -1.42 + i * 0.07, 7.95, 0.002)], 0.008, VOID, 4);
    if (parts.fine) parts.rod([spot(s, -0.63, 8.6, 0.012), spot(s, -0.58, 7.5, 0.03)], 0.005, CHROME, 4);
  });
  parts.put(new THREE.CylinderGeometry(0.06, 0.06, 0.018, parts.n(20, 8)), CHROME, spot(1, 1.32, 6.6, 0.004), [0.1, 0, -0.35]);
  parts.box(1.1, 0.12, 0.26, 0.04, CARBON, [0, 0.25, half - 0.16]);
  parts.box(0.34, 0.1, 0.012, 0.004, finish('#e9d9b0', 0.6), [0, 0.5, half + 0.045]);
  return parts.done();
}

const REGENT: BodySpec = {
  length: 5.7,
  lines: flowing({
    length: 5.7, tuck: 0.9, floor: 0.19, well: [-0.62, 1.44],
    width: [[-2.85, 0.88], [-2.6, 0.95], [-1.9, 1.005], [0, 0.985], [1.78, 1.02], [2.5, 0.97], [2.85, 0.85]],
    belt: [[-2.85, 0.6], [-1.9, 0.67], [1.78, 0.67], [2.85, 0.62]],
    shoulder: [[-2.85, 0.91], [-2.3, 0.98], [-0.9, 1], [1.2, 0.99], [2.3, 0.94], [2.85, 0.81]],
    deck: [[-2.85, 1.0], [-2.4, 1.09], [-0.9, 1.15], [1.5, 1.06], [2.3, 1.0], [2.85, 0.84]],
  }),
  sharp: ['edge', 'low', 'deck', 'belt'],
  plan: [[-2.85, 0.1], [-2, 0.05], [-0.6, 0], [1.8, 0], [2.85, -0.14]],
  wheels: { r: 0.385, arch: 0.43, z: [-1.9, 1.78] },
  cuts: [-0.62, 1.44],
  front: 'paint',
  back: 'paint',
  skin: (above, z) => {
    if (above === 'floor' || above === 'sill' || above === 'edge') return BLACK;
    if ((above === 'deck' || above === 'rail') && z > -0.62 && z < 1.44) return '';
    return 'paint';
  },
};
export function regent(q: number) {
  const parts = new Parts(q);
  const body = bodywork(REGENT, parts);
  const { half, on } = body;
  const fz = -half;
  const spot = (s: number, z: number, up: number, out = 0): THREE.Vector3Tuple => { const p = on(z, up, out); return [s * p.x, p.y, p.z]; };
  wheels(parts, body, 'wire', CHROME, '#8d8996');
  cabin(parts, body, { mood: 'lounge', from: -0.62, to: 1.5, floor: 0.34, cowl: -0.62, rows: [{ x: 0.44, z: 0.28, y: 0.59 }, { x: 0.44, z: 1.04, y: 0.6 }], leather: '#e9d8bd', insert: '#f3e8d4', piping: '#8c5a3c', dash: '#3a2127', trim: finish('#6d3a20', 0.16), carpet: '#4a2028', light: '#b58cff' });
  windshield(parts, body, { z: -0.62, high: 0.38, rake: 0.18, wide: 0.82, top: 0.74, rim: 0.011, frame: CHROME, bow: 0.3 });

  // A tall grille like a small temple, with a star above it.
  parts.box(0.84, 0.66, 0.14, 0.05, CHROME, [0, 0.69, fz - 0.03]);
  parts.box(0.72, 0.52, 0.06, 0.03, VOID, [0, 0.68, fz - 0.085]);
  const bars = parts.n(10, 5);
  for (let i = -bars; i <= bars; i++) parts.box(0.34 / bars / 1.8, 0.51, 0.03, 0.004, CHROME, [(i / bars) * 0.34, 0.68, fz - 0.108]);
  parts.box(0.74, 0.018, 0.04, 0.005, CHROME, [0, 0.68, fz - 0.118]);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) star[i ? 'lineTo' : 'moveTo'](Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.026 : 0.065), Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.026 : 0.065));
  parts.put(new THREE.ExtrudeGeometry(star, { depth: 0.014, bevelEnabled: false }), CHROME, [0, 1.145, fz + 0.01]);
  parts.rod([[0, 1.0, fz + 0.015], [0, 1.09, fz + 0.015]], 0.011, CHROME, 6);
  both((s) => {
    for (const [x, y, r] of [[0.62, 0.77, 0.125], [0.845, 0.755, 0.088]]) {
      const z = fz + 0.05 + (x > 0.7 ? 0.05 : 0);
      parts.put(new THREE.CylinderGeometry(r + 0.016, r + 0.03, 0.18, parts.n(28, 12)), CHROME, [s * x, y, z], [Math.PI / 2, 0, 0]);
      parts.put(new THREE.CircleGeometry(r, parts.n(26, 12)), BLACK, [s * x, y, z - 0.0915], [0, Math.PI, 0]);
      parts.light(new THREE.RingGeometry(r * 0.72, r * 0.86, parts.n(28, 12)), '#fff3dc', 1.25, [s * x, y, z - 0.094], [0, Math.PI, 0]);
      parts.light(new THREE.CircleGeometry(r * 0.42, parts.n(20, 10)), '#fff3dc', 0.95, [s * x, y, z - 0.094], [0, Math.PI, 0]);
    }
    // Bright waistline, sill, vents and handles.
    parts.rod(along(fz + 0.28, half - 0.12, 5.32, 18).map(([z, up]) => spot(s, z, up, 0.006)), 0.011, CHROME, 5);
    parts.rod([[s * 0.972, 0.25, -1.42], [s * 0.972, 0.25, 1.3]], 0.022, CHROME, 7);
    for (let i = 0; i < 4; i++) parts.rod([spot(s, -1.32 + i * 0.075, 4.2, 0.008), spot(s, -1.27 + i * 0.075, 4.85, 0.008)], 0.011, CHROME, 5);
    for (const z of [0.42, 0.78]) parts.rod([spot(s, z, 5.62, 0.012), spot(s, z + 0.09, 5.63, 0.03), spot(s, z + 0.18, 5.62, 0.012)], 0.01, CHROME, 5);
    parts.rod([spot(s, -0.5, 6.3), [s * 1.02, 1.13, -0.44]], 0.011, CHROME, 5);
    parts.box(0.19, 0.11, 0.07, 0.035, CHROME, [s * 1.07, 1.15, -0.44]);
    // Tail lamps in tall frames.
    parts.box(0.115, 0.4, 0.05, 0.02, CHROME, [s * 0.72, 0.64, half + 0.012]);
    parts.light(new THREE.BoxGeometry(0.066, 0.2, 0.02), '#ff1f2a', 1.1, [s * 0.72, 0.72, half + 0.04]);
    parts.light(new THREE.BoxGeometry(0.066, 0.06, 0.02), '#ffb765', 0.8, [s * 0.72, 0.56, half + 0.04]);
    parts.put(new THREE.CylinderGeometry(0.04, 0.045, 0.16, parts.n(16, 8), 1, true), CHROME, [s * 0.5, 0.22, half - 0.02], [Math.PI / 2, 0, 0]);
    for (const z of [fz - 0.17, half + 0.16]) parts.box(0.07, 0.22, 0.07, 0.03, CHROME, [s * 0.5, 0.4, z]);
  });
  for (const [z, d] of [[fz, -1], [half, 1]]) parts.rod([[-1.03, 0.37, z - d * 0.4], [-1.02, 0.37, z - d * 0.02], [-0.8, 0.37, z + d * 0.11], [0, 0.37, z + d * 0.14], [0.8, 0.37, z + d * 0.11], [1.02, 0.37, z - d * 0.02], [1.03, 0.37, z - d * 0.4]], 0.068, CHROME, 10, 34);
  // Hood line, panel gaps, and the folded roof under its cover.
  parts.rod(Array.from({ length: 12 }, (_, i) => { const p = on(lerp(fz + 0.1, -0.72, i / 11), 8.99, 0.006); return [0, p.y, p.z] as THREE.Vector3Tuple; }), 0.01, CHROME, 5);
  seam(parts, body, along(-2.7, -0.72, 7.05, 12));
  seam(parts, body, [[-0.72, 7.05], [-0.725, 8], [-0.725, 8.99]]);
  for (const z of [-0.55, 0.36, 0.38, 1.2]) seam(parts, body, [[z, 6.9], [z, 5.9], [z, 5], [z, 4], [z, 3.1]]);
  parts.box(1.52, 0.2, 0.44, 0.085, finish('#3a2430', 0.85), [0, on(1.62, 8.9).y + 0.04, 1.66]);
  if (parts.fine) for (const x of [-0.5, 0, 0.5]) parts.box(0.03, 0.205, 0.45, 0.012, finish('#22151d', 0.7), [x, on(1.62, 8.9).y + 0.041, 1.66]);
  both((s) => parts.fine && parts.rod([spot(s, -0.69, 8.5, 0.012), spot(s, -0.63, 7.5, 0.03)], 0.006, CHROME, 4));
  parts.box(0.36, 0.11, 0.014, 0.005, finish('#e9d9b0', 0.6), [0, 0.56, half + 0.045]);
  return parts.done();
}
