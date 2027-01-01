import * as THREE from 'three';
import { along, BLACK, bodywork, CARBON, CHROME, finish, GOLD, Parts, ribbon, seam, STEEL, VOID, wheels, type BodySpec } from './bodywork';
import { cabin } from './interior';
import { lerp } from './util';

/**
 * Vesper: our own wedge-shaped supercar. Tall fenders frame a low hood, the doors are
 * carved out to feed the engine, and a wing hangs over the tail. It copies no real car.
 */
const SPEC: BodySpec = {
  length: 4.7,
  lines: {
    floor: { x: [[-3, 0], [3, 0]], y: [[-2.35, 0.13], [-2, 0.1], [1.7, 0.11], [2.35, 0.34]] },
    sill: { x: [[-2.35, 0.55], [-1.9, 0.78], [1.8, 0.84], [2.35, 0.7]], y: [[-2.35, 0.13], [-2, 0.1], [1.7, 0.11], [2.35, 0.34]] },
    edge: { x: [[-2.35, 0.68], [-2, 0.88], [-1.42, 0.96], [-0.5, 0.96], [0.6, 0.98], [1.4, 1.0], [2.1, 0.94], [2.35, 0.84]], y: [[-2.35, 0.15], [-2, 0.12], [1.7, 0.14], [2.35, 0.38]] },
    low: { x: [[-2.35, 0.7], [-2, 0.9], [-1.42, 0.985], [-0.6, 0.95], [0.5, 0.95], [1.4, 1.02], [2.1, 0.96], [2.35, 0.86]], y: [[-2.35, 0.24], [-2, 0.24], [-0.8, 0.2], [0.6, 0.22], [1.6, 0.3], [2.35, 0.46]] },
    waist: { x: [[-2.35, 0.71], [-2, 0.9], [-1.42, 0.99], [-0.95, 0.9], [-0.3, 0.83], [0.35, 0.76], [0.78, 0.74], [1.0, 0.96], [1.4, 1.03], [2.1, 0.97], [2.35, 0.87]], y: [[-2.35, 0.31], [-2, 0.36], [-0.8, 0.36], [0.4, 0.4], [1, 0.46], [2.35, 0.58]] },
    belt: { x: [[-2.35, 0.7], [-2, 0.9], [-1.42, 0.995], [-0.9, 0.95], [-0.3, 0.9], [0.35, 0.88], [0.9, 0.98], [1.4, 1.035], [2.1, 0.98], [2.35, 0.88]], y: [[-2.35, 0.37], [-2, 0.46], [-1.42, 0.6], [-0.8, 0.58], [0.1, 0.62], [0.9, 0.72], [1.4, 0.76], [2.35, 0.72]] },
    shoulder: { x: [[-2.35, 0.62], [-2, 0.8], [-1.42, 0.85], [-0.8, 0.84], [0, 0.81], [0.7, 0.84], [1.4, 0.88], [2.1, 0.86], [2.35, 0.8]], y: [[-2.35, 0.43], [-2, 0.585], [-1.6, 0.755], [-1.3, 0.79], [-0.8, 0.745], [0, 0.765], [0.7, 0.85], [1.35, 0.95], [1.9, 0.93], [2.35, 0.86]] },
    deck: { x: [[-2.35, 0.42], [-2, 0.52], [-1.42, 0.56], [-0.95, 0.66], [-0.4, 0.73], [0.3, 0.73], [0.9, 0.62], [1.4, 0.55], [2.35, 0.55]], y: [[-2.35, 0.42], [-2, 0.53], [-1.5, 0.64], [-0.95, 0.735], [-0.3, 0.79], [0.4, 0.83], [1, 0.885], [1.6, 0.905], [2.35, 0.86]] },
    rail: { x: [[-2.35, 0.24], [-1.42, 0.33], [-0.95, 0.5], [-0.5, 0.52], [-0.1, 0.49], [0.35, 0.47], [0.9, 0.36], [1.5, 0.27], [2.35, 0.24]], y: [[-2.35, 0.41], [-2, 0.515], [-1.56, 0.6], [-1.5, 0.575], [-1.3, 0.665], [-0.98, 0.73], [-0.5, 0.945], [-0.12, 1.06], [0.3, 1.085], [0.9, 1.01], [1.5, 0.93], [2.35, 0.86]] },
    top: { x: [[-3, 0], [3, 0]], y: [[-2.35, 0.41], [-2, 0.505], [-1.56, 0.588], [-1.5, 0.55], [-1.3, 0.655], [-1.02, 0.72], [-0.55, 0.985], [-0.15, 1.125], [0.25, 1.155], [0.9, 1.075], [1.5, 0.965], [2.35, 0.865]] },
  },
  sharp: ['edge', 'low', 'belt', 'deck'],
  plan: [[-2.35, 0.55], [-1.9, 0.42], [-1, 0.3], [-0.4, 0.22], [0.1, 0], [1.6, 0], [2.35, -0.16]],
  wheels: { r: 0.35, arch: 0.398, z: [-1.42, 1.4] },
  cuts: [-2.14, -1.66, -1.56, -1.5, -1.3, -0.98, -0.72, -0.14, 0.18, 0.62, 0.5, 0.96, 1.24, 2.1],
  front: VOID,
  back: VOID,
  skin: (above, z) => {
    if (above === 'floor' || above === 'sill') return CARBON;
    if (above === 'edge') return CARBON;
    // Open mouth under the nose, and a deep duct cut into the door.
    if (z < -2.14 && (above === 'low' || above === 'waist')) return VOID;
    if (above === 'low' && z > -0.98 && z < 0.96) return z > 0.18 ? VOID : 'paint';
    if (above === 'waist' && z > 0.18 && z < 0.96) return VOID;
    if (above === 'rail' && z > -1.56 && z < -1.3) return VOID;
    if (above === 'rail' && z > -0.98 && z < -0.14) return 'glass';
    if (above === 'deck' && z > -0.98 && z < 0.62) return 'glass';
    if (above === 'rail' && z > 0.62 && z < 1.24) return BLACK;
    if (z > 2.1 && (above === 'waist' || above === 'low')) return VOID;
    return 'paint';
  },
};

export function vesper(q: number) {
  const parts = new Parts(q);
  const body = bodywork(SPEC, parts);
  const { half, on } = body;
  const both = (f: (s: number) => void) => [1, -1].forEach(f);
  const spot = (s: number, z: number, up: number, out = 0): THREE.Vector3Tuple => {
    const p = on(z, up, out);
    return [s * p.x, p.y, p.z];
  };
  wheels(parts, body, 'blade', GOLD, '#1b1a20', 0.28);
  cabin(parts, body, { mood: 'digital', from: -0.86, to: 0.72, floor: 0.16, cowl: -0.98, rows: [{ x: 0.35, z: 0.2, y: 0.36 }], leather: '#242029', insert: '#35293f', piping: '#c95fe0', dash: '#17151c', trim: CARBON, carpet: '#121016', light: '#e04fd0' });

  // ---- Nose: splitter, mouth and blade lights ----
  const lip = (z: number, out: number) => Array.from({ length: 13 }, (_, i) => {
    const x = lerp(-0.9, 0.9, i / 12);
    return [x, z + 0.52 * x * x - out] as const;
  });
  const splitter = new THREE.Shape();
  lip(-half, 0.1).forEach(([x, z], i) => splitter[i ? 'lineTo' : 'moveTo'](x, -z));
  lip(-half, -0.3).reverse().forEach(([x, z]) => splitter.lineTo(x, -z));
  parts.put(new THREE.ExtrudeGeometry(splitter, { depth: 0.022, bevelEnabled: false }), CARBON, [0, 0.095, 0], [-Math.PI / 2, 0, 0]);
  both((s) => {
    for (const k of [0, 1]) parts.rod([spot(s, -2.3, 3.15 + k * 0.35, 0.012), spot(s, -2.1, 3.1 + k * 0.4, 0.014)], 0.006, CARBON, 4);
    // Headlamp: a dark pocket, two bright strokes and a lens.
    const pocket = along(-2.27, -1.86, (t) => lerp(6.62, 6.3, t), 7).map(([z, up]) => spot(s, z, up, 0.004));
    const under = along(-2.3, -1.88, (t) => lerp(6.03, 6.02, t), 7).map(([z, up]) => spot(s, z, up, 0.004));
    parts.put(ribbon(pocket, under, s < 0), BLACK);
    for (const [u, a, b] of [[6.12, -2.28, -1.93], [6.34, -2.25, -1.95]]) parts.light(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(along(a, b, u, 5).map(([z, up]) => new THREE.Vector3(...spot(s, z, up, 0.009)))), 8, 0.0065, 5), '#e9f4ff', 1.5);
    for (let i = 0; i < 3; i++) parts.put(new THREE.SphereGeometry(0.022, parts.n(12, 6), parts.n(8, 4)), CHROME, spot(s, -2.22 + i * 0.07, 6.24, 0), [0, 0, 0], [1, 0.8, 1]);
  });
  parts.put(new THREE.CircleGeometry(0.028, 5), CHROME, [0, body.on(-2.18, 8.99, 0.004).y + 0.004, -2.18], [-1.15, 0, 0]);

  // ---- Hood: louvres over the vent, and creases that lead to the windshield ----
  if (parts.fine) for (const z of [-1.46, -1.38]) parts.rod(Array.from({ length: 9 }, (_, i) => spot(i < 4 ? -1 : 1, z, i < 4 ? 8 + i / 4.2 : 8.99 - (i - 4) / 4.2, 0.006)), 0.008, CARBON, 4);
  seam(parts, body, along(-2.1, -1.0, 8, 12), VOID, 0.004);
  seam(parts, body, along(-2.3, -1.0, (t) => lerp(8.55, 8.35, t), 12), 'paint', 0.007);

  // ---- Doors: gaps, blade and mirror ----
  seam(parts, body, [[-0.86, 6.9], [-0.88, 6], [-0.86, 5], [-0.8, 4.2], [-0.72, 3.1]], VOID);
  seam(parts, body, [[0.44, 6.95], [0.4, 6], [0.3, 5.1]], VOID);
  seam(parts, body, along(-0.72, 0.16, 3.05, 8), VOID);
  both((s) => {
    // A floating blade bridges the duct in the door.
    const blade = [[0.06, 4.35], [0.4, 4.2], [0.78, 4.35], [1.02, 4.7]].map(([z, up], i) => on(z, 5).multiply(new THREE.Vector3(s, 0, 1)).add(new THREE.Vector3(s * (i % 3 ? -0.005 : -0.05), 0, 0)).setY(lerp(on(z, 4).y, on(z, 5).y, up - 3.9)));
    parts.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(blade), parts.n(18, 6), 0.026, parts.n(7, 4)), 'paint');
    parts.box(0.012, 0.03, 0.12, 0.005, CARBON, spot(s, 0.2, 5.45, 0.002));
    const arm = spot(s, -0.62, 6.6);
    parts.rod([arm, [s * 1.0, 0.94, -0.56]], 0.011, CARBON, 5);
    parts.box(0.19, 0.095, 0.1, 0.04, 'paint', [s * 1.06, 0.955, -0.53], [0, s * 0.12, 0]);
    parts.put(new THREE.PlaneGeometry(0.15, 0.065), CHROME, [s * 1.06, 0.955, -0.478], [0, s * 0.12, 0]);
    // Skirts under the doors.
    parts.box(0.05, 0.02, 1.9, 0.008, CARBON, [s * 0.985, 0.115, -0.02]);
    parts.box(0.02, 0.07, 0.3, 0.008, CARBON, [s * 1.0, 0.145, 0.78], [0.15, 0, 0]);
    // Vents above the front wheels.
    if (parts.fine) for (let i = 0; i < 4; i++) parts.rod([spot(s, -1.62 + i * 0.075, 6.3, 0.003), spot(s, -1.59 + i * 0.075, 6.8, 0.003)], 0.009, VOID, 4);
  });

  // ---- Cabin frame: black pillars and a scoop on the roof ----
  seam(parts, body, along(-0.98, 0.9, 8, 16), BLACK, 0.012, 0);
  seam(parts, body, along(-0.99, 0.64, 7.02, 14), BLACK, 0.009, 0);
  seam(parts, body, [[-0.98, 8.05], [-0.985, 8.4], [-0.985, 8.7], [-0.985, 8.99]], BLACK, 0.007, 0);
  if (parts.fine) {
    // One wiper, at rest along the foot of the windshield.
    parts.rod([spot(-1, -0.97, 8.75, 0.014), spot(1, -0.9, 8.75, 0.016), spot(1, -0.88, 8.15, 0.016)], 0.006, CARBON, 4);
  }
  parts.box(0.34, 0.1, 0.3, 0.035, CARBON, [0, 1.165, 0.46], [0.07, 0, 0]);
  parts.box(0.27, 0.06, 0.02, 0.01, VOID, [0, 1.17, 0.305]);
  for (let i = 0; i < 5; i++) parts.box(0.5 - i * 0.045, 0.014, 0.085, 0.006, CARBON, [0, on(0.72 + i * 0.115, 8.99).y + 0.018, 0.72 + i * 0.115], [-0.32, 0, 0]);
  parts.box(0.02, 0.1, 1.1, 0.008, CARBON, [0, 1.03, 1.25], [0.11, 0, 0]);

  // ---- Tail: one thin line of light, twin pipes, a deep diffuser and the wing ----
  const tail = (s: number, x: number, y: number, z = half + 0.03) => [s * x, y, z - 0.16 * x * x] as THREE.Vector3Tuple;
  parts.put(ribbon(Array.from({ length: 13 }, (_, i) => tail(1, lerp(-0.8, 0.8, i / 12), 0.79, half + 0.036)), Array.from({ length: 13 }, (_, i) => tail(1, lerp(-0.76, 0.76, i / 12), 0.6, half + 0.036)), true), BLACK);
  both((s) => {
    for (const [y, x0, x1] of [[0.765, 0.16, 0.78], [0.735, 0.46, 0.77]]) parts.light(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([x0, (x0 + x1) / 2, x1].map((x) => new THREE.Vector3(...tail(s, x, y, half + 0.044)))), parts.n(10, 4), 0.0075, 5), '#ff1f2a', 1.35);
    parts.put(new THREE.CylinderGeometry(0.058, 0.052, 0.14, parts.n(22, 9), 1, true), finish('#b9a08a', 0.25, true), [s * 0.1, 0.52, half + 0.03], [Math.PI / 2, 0, 0]);
    parts.put(new THREE.CircleGeometry(0.05, parts.n(18, 8)), VOID, [s * 0.1, 0.52, half + 0.005]);
    if (parts.fine) parts.put(new THREE.TorusGeometry(0.058, 0.006, 6, 22), CHROME, [s * 0.1, 0.52, half + 0.1]);
    // Swan necks hold the wing from above.
    parts.rod([[s * 0.46, 0.9, half - 0.42], [s * 0.47, 1.13, half - 0.36], [s * 0.48, 1.2, half - 0.2], [s * 0.48, 1.165, half - 0.12]], 0.014, CARBON, 6, 12);
    parts.box(0.014, 0.13, 0.36, 0.006, CARBON, [s * 0.96, 1.135, half - 0.12]);
    parts.box(0.012, 0.03, 0.2, 0.004, 'paint', [s * 0.968, 1.17, half - 0.12]);
  });
  const foil = new THREE.Shape([[-0.17, 0], [-0.13, 0.022], [-0.02, 0.03], [0.15, 0.006], [0.17, 0], [-0.02, -0.006], [-0.13, -0.014]].map(([x, y]) => new THREE.Vector2(x, y)));
  parts.put(new THREE.ExtrudeGeometry(foil, { depth: 1.9, bevelEnabled: false }).translate(0, 0, -0.95), 'paint', [0, 1.15, half - 0.13], [0, -Math.PI / 2, 0.14]);
  for (let i = -3; i <= 3; i++) parts.box(0.014, 0.15, 0.34, 0.005, CARBON, [i * 0.17, 0.29, half - 0.16], [-0.5, 0, 0]);
  parts.box(0.34, 0.1, 0.012, 0.004, finish('#e9d9b0', 0.6), [0, 0.67, half + 0.05]);
  parts.put(new THREE.CylinderGeometry(0.05, 0.05, 0.012, parts.n(18, 8)), STEEL, [0.62, on(0.9, 6.5).y + 0.004, 0.95]);
  return parts.done();
}
