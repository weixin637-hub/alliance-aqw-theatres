import * as THREE from 'three';
import { PROJECTOR, SCREEN } from '../config';
import { towardsScreen } from '../../shared/layout.ts';
import { halo } from './air';
import { BLACK, CHROME, finish, GOLD, Parts, ribbon, VOID, type Finish } from './bodywork';
import { carMaterials } from './paintwork';
import { canvasTexture, lerp, loft, matrixOf } from './util';

/**
 * The drive-in's film projector: a giant of the old reel-to-reel kind, in turquoise
 * enamel and brass, standing on a wooden tripod that people can walk under.
 * Measured in its own directions: +X is right and -Z points at the screen.
 */
type V3 = THREE.Vector3Tuple;
const ENAMEL = finish('#23868a', 0.3);
const DEEP = finish('#12474f', 0.38);
const CREAM = finish('#f3dfc0', 0.42);
const CORAL = finish('#e8594b', 0.34);
const BRONZE = finish('#a8744a', 0.34, true);
const IRON = finish('#3b3540', 0.42, true);
const WOOD = finish('#8a4f33', 0.5);
const WOOD_DARK = finish('#5f3427', 0.55);
const FILM = finish('#2b1a1d', 0.18);

/** Height of the middle of the machine, and of the hinges of its legs. */
const HEAD = 6.35;
const HIP = 4.5;
/** How far from the middle each leg starts and ends. */
const HIP_OUT = 0.36;
const FOOT_OUT = 2.05;
const LEAN = Math.atan2(FOOT_OUT - HIP_OUT, HIP);
const LEG = Math.hypot(FOOT_OUT - HIP_OUT, HIP);
/** Two legs in front and one behind, so the lower reel hangs free. */
const LEGS = [Math.PI, Math.PI / 3, -Math.PI / 3].map((a) => a + Math.PI);
/** The film runs down the right-hand side of the machine. */
const SIDE = 0.68;
const UPPER: V3 = [SIDE, 1.95, 0.98];
const LOWER: V3 = [SIDE, -1.2, 1.3];
const REEL = 1.06;
const LENS_Y = 0.26;
const LENS_TIP = -2.06;

const turned = (p: Parts, points: [number, number][], skin: Finish, sides = 36) => {
  const geo = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), p.n(sides, 10));
  return { up: (at: V3 = [0, 0, 0]) => p.put(geo, skin, at), ahead: (at: V3) => p.put(geo, skin, at, [-Math.PI / 2, 0, 0]), right: (at: V3) => p.put(geo, skin, at, [0, 0, -Math.PI / 2]) };
};
/** A flat shape, drawn with Z across and Y up, given some thickness along X. */
function plate(p: Parts, shape: THREE.Shape, wide: number, skin: Finish, at: V3, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: wide - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: p.fine ? 2 : 1, curveSegments: p.n(20, 7) });
  p.put(geo.translate(0, 0, -(wide - bevel * 2) / 2), skin, at, [0, -Math.PI / 2, 0]);
}
/** An arm between two round ends. */
function arm(p: Parts, a: V3, b: V3, ra: number, rb: number, wide: number, skin: Finish) {
  const d = Math.hypot(b[2] - a[2], b[1] - a[1]);
  const dir = Math.atan2(b[1] - a[1], b[2] - a[2]);
  const open = Math.acos((ra - rb) / d);
  const s = new THREE.Shape();
  s.absarc(0, 0, ra, dir + open, dir - open + Math.PI * 2, false);
  s.absarc(b[2] - a[2], b[1] - a[1], rb, dir - open, dir + open, false);
  // Holes to save weight, smaller towards the tip.
  for (const t of [0.34, 0.52, 0.68]) {
    const r = lerp(ra, rb, t) * 0.48;
    s.holes.push(new THREE.Path().absarc((b[2] - a[2]) * t, (b[1] - a[1]) * t, r, 0, Math.PI * 2, true) as THREE.Path);
  }
  plate(p, s, wide, skin, a, 0.012);
}

/** One reel around its own middle, with this much film on it. */
function reel(q: number, film: number) {
  const p = new Parts(q);
  for (const side of [-1, 1]) {
    const s = new THREE.Shape().absarc(0, 0, REEL, 0, Math.PI * 2, false) as THREE.Shape;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      // Rounded windows between five broad spokes.
      const w = new THREE.Path();
      w.absarc(0, 0, 0.88, a - 0.42, a + 0.42, false);
      w.absarc(0, 0, 0.4, a + 0.26, a - 0.26, true);
      w.closePath();
      s.holes.push(w);
      const b = a + Math.PI / 5;
      s.holes.push(new THREE.Path().absarc(Math.cos(b) * 0.68, Math.sin(b) * 0.68, 0.07, 0, Math.PI * 2, true) as THREE.Path);
    }
    plate(p, s, 0.026, BRONZE, [side * 0.125, 0, 0]);
    for (const [r, t] of [[REEL, 0.026], [0.32, 0.014]]) p.put(new THREE.TorusGeometry(r, t, p.n(9, 5), p.n(72, 24)), GOLD, [side * 0.13, 0, 0], [0, Math.PI / 2, 0]);
    if (p.fine) for (let i = 0; i < 10; i++) p.put(new THREE.SphereGeometry(0.018, 7, 5), GOLD, [side * 0.14, Math.sin(i * 0.628 + 0.314) * 0.97, Math.cos(i * 0.628 + 0.314) * 0.97]);
  }
  // The wound film, with faint lines where the turns lie.
  p.drum(film, 0.17, FILM, [0, 0, 0], 60);
  for (const side of [-1, 1]) for (let r = 0.4; r < film; r += 0.09) p.put(new THREE.TorusGeometry(r, 0.004, 4, p.n(48, 18)), finish('#6a4a4a', 0.3), [side * 0.086, 0, 0], [0, Math.PI / 2, 0]);
  p.drum(0.27, 0.3, IRON, [0, 0, 0], 30);
  turned(p, [[0.2, 0], [0.2, 0.03], [0.15, 0.05], [0.13, 0.1], [0.07, 0.12], [0.06, 0.2], [0, 0.21]], GOLD).right([0.14, 0, 0]);
  for (let i = 0; i < 3; i++) p.drum(0.03, 0.04, CHROME, [0.155, Math.sin(i * 2.094) * 0.235, Math.cos(i * 2.094) * 0.235], 10);
  return p.done();
}

/** One leg, hanging from its hinge: wooden rails, a sliding foot and brass clamps. */
function leg(q: number) {
  const p = new Parts(q);
  const split = -LEG * 0.6;
  for (const s of [-1, 1]) {
    p.box(0.085, LEG * 0.6, 0.13, 0.014, WOOD, [s * 0.15, split / 2, 0]);
    // Brass straps on the ends of the rails.
    for (const y of [-0.16, split + 0.12]) p.box(0.1, 0.2, 0.146, 0.012, GOLD, [s * 0.15, y, 0]);
    if (p.fine) for (const y of [-0.11, -0.21, split + 0.07, split + 0.17]) p.put(new THREE.SphereGeometry(0.014, 7, 5), IRON, [s * 0.15, y, 0.075]);
  }
  p.drum(0.075, 0.46, IRON, [0, 0, 0], 20);
  for (const s of [-1, 1]) turned(p, [[0.085, 0], [0.085, 0.03], [0.05, 0.06], [0, 0.065]], GOLD, 20).right([s > 0 ? 0.23 : -0.27, 0, 0]);
  for (const t of [0.3, 0.62]) p.box(0.25, 0.1, 0.07, 0.012, WOOD_DARK, [0, split * t, 0]);
  // The lower part slides up between the rails.
  const low = -LEG + 0.2;
  p.box(0.15, split * 0.55 - low, 0.1, 0.014, WOOD_DARK, [0, (split * 0.55 + low) / 2, 0]);
  p.box(0.44, 0.15, 0.19, 0.03, BRONZE, [0, split - 0.02, 0]);
  p.box(0.22, 0.1, 0.16, 0.02, GOLD, [0, split * 1.28, 0]);
  // A wing screw to hold it.
  p.rod([[0, split - 0.02, 0.09], [0, split - 0.02, 0.2]], 0.03, GOLD, 10);
  for (const s of [-1, 1]) p.put(new THREE.SphereGeometry(0.055, p.n(14, 7), p.n(10, 5)), GOLD, [s * 0.07, split - 0.02, 0.2], [0, 0, 0], [1.15, 0.7, 0.35]);
  if (p.fine) for (let i = 0; i < 9; i++) p.box(0.05, 0.006, 0.004, 0, CREAM, [-0.03, split - 0.3 - i * 0.1, 0.051]);
  // Foot: a brass socket and a steel point through a wide shoe.
  turned(p, [[0.07, -0.2], [0.12, -0.16], [0.12, 0.1], [0.1, 0.16], [0.085, 0.18]], GOLD, 22).up([0, low, 0]);
  return p.done().trim;
}

/** Everything that stays level: shoes, the crown that joins the legs, the lamp under it and the film cans. */
function stand(q: number) {
  const p = new Parts(q);
  for (const a of LEGS) {
    const at: V3 = [Math.sin(a) * FOOT_OUT, 0, Math.cos(a) * FOOT_OUT];
    turned(p, [[0, 0.14], [0.09, 0.13], [0.12, 0.08], [0.27, 0.05], [0.29, 0.03], [0.29, -0.05]], IRON, 26).up(at);
  }
  // Spreader: a brass hub with an arm to each leg.
  const hub = 2.72;
  const reach = lerp(FOOT_OUT, HIP_OUT, hub / HIP);
  turned(p, [[0, 0.1], [0.05, 0.09], [0.07, 0.04], [0.15, 0.03], [0.16, -0.03], [0.07, -0.05], [0.05, -0.12], [0, -0.13]], GOLD, 24).up([0, hub + 0.12, 0]);
  for (const a of LEGS) {
    p.rod([[Math.sin(a) * 0.12, hub + 0.12, Math.cos(a) * 0.12], [Math.sin(a) * reach, hub, Math.cos(a) * reach]], 0.026, IRON, 8);
    p.put(new THREE.SphereGeometry(0.05, p.n(12, 6), p.n(8, 5)), GOLD, [Math.sin(a) * reach, hub, Math.cos(a) * reach]);
  }
  // Crown: lugs for the hinges, and a broad ring with holes.
  turned(p, [[0, HIP - 0.2], [0.14, HIP - 0.2], [0.24, HIP - 0.13], [0.25, HIP + 0.1], [0.36, HIP + 0.14], [0.37, HIP + 0.2], [0.2, HIP + 0.22]], BRONZE).up();
  const ring = new THREE.Shape().absarc(0, 0, 0.64, 0, Math.PI * 2, false) as THREE.Shape;
  for (let i = 0; i < 9; i++) ring.holes.push(new THREE.Path().absarc(Math.cos(i * 0.698) * 0.48, Math.sin(i * 0.698) * 0.48, 0.095, 0, Math.PI * 2, true) as THREE.Path);
  p.put(new THREE.ExtrudeGeometry(ring, { depth: 0.045, bevelEnabled: false, curveSegments: p.n(18, 7) }), BRONZE, [0, HIP + 0.2, 0], [-Math.PI / 2, 0, 0]);
  p.put(new THREE.TorusGeometry(0.64, 0.035, p.n(9, 5), p.n(56, 20)), GOLD, [0, HIP + 0.222, 0], [Math.PI / 2, 0, 0]);
  // Column, with the gear that turns the machine.
  turned(p, [[0.26, 0], [0.26, 0.05], [0.16, 0.08], [0.14, 0.16], [0.18, 0.18], [0.3, 0.2], [0.3, 0.27], [0.16, 0.3]], GOLD).up([0, HIP + 0.24, 0]);
  const teeth = p.fine ? 30 : 16;
  for (let i = 0; i < teeth; i++) p.box(0.035, 0.06, 0.05, 0, IRON, [Math.sin((i / teeth) * Math.PI * 2) * 0.31, HIP + 0.475, Math.cos((i / teeth) * Math.PI * 2) * 0.31], [0, (i / teeth) * Math.PI * 2, 0]);
  // A yoke on either side carries the machine, with a knob to tilt it.
  p.box(0.66, 0.1, 0.5, 0.03, BRONZE, [0, HIP + 0.56, 0]);
  for (const s of [-1, 1]) {
    arm(p, [s * 0.3, HIP + 0.58, 0], [s * 0.3, HIP + 0.92, 0], 0.2, 0.14, 0.07, BRONZE);
    turned(p, [[0.12, 0], [0.12, 0.05], [0.07, 0.07], [0.05, 0.12], [0, 0.125]], GOLD, 22).right([s > 0 ? 0.34 : -0.46, HIP + 0.9, 0]);
  }
  // Two long handles for aiming it, hanging at the back.
  p.rod([[-0.24, HIP + 0.56, 0.2], [-0.42, HIP + 0.3, 1], [-0.46, HIP + 0.2, 1.3]], 0.03, IRON, 8);
  p.rod([[-0.46, HIP + 0.2, 1.3], [-0.5, HIP + 0.1, 1.62]], 0.055, WOOD, 12);

  // A shaded work lamp under the crown.
  p.rod([[0, HIP - 0.2, 0], [0, HIP - 0.55, 0]], 0.018, IRON, 6);
  turned(p, [[0.03, 0.16], [0.09, 0.14], [0.11, 0.06], [0.3, -0.06], [0.31, -0.08]], ENAMEL, 28).up([0, HIP - 0.62, 0]);
  p.light(new THREE.SphereGeometry(0.085, p.n(16, 8), p.n(12, 6)), '#ffc27a', 2.6, [0, HIP - 0.69, 0]);

  // Film cans by the back leg: a stack, one leaning on it, and a spare reel.
  const can = (at: V3, turn: V3, color: Finish, r = 0.5) => {
    const m = matrixOf({ at, turn });
    const c = new Parts(q);
    c.put(new THREE.CylinderGeometry(r, r, 0.13, c.n(44, 16)), color, [0, 0.065, 0]);
    for (const y of [0.012, 0.085, 0.13]) c.put(new THREE.TorusGeometry(r, 0.012, 6, c.n(44, 16)), BRONZE, [0, y, 0], [Math.PI / 2, 0, 0]);
    for (const k of [0.34, 0.68]) c.put(new THREE.TorusGeometry(r * k, 0.01, 5, c.n(36, 14)), BRONZE, [0, 0.131, 0], [Math.PI / 2, 0, 0]);
    c.box(r * 0.62, 0.004, r * 0.3, 0, CREAM, [0, 0.134, r * 0.5]);
    p.raw('trim', c.done().trim.applyMatrix4(m));
  };
  can([-1, 0, 1.75], [0, 0.4, 0], CORAL);
  can([-0.97, 0.14, 1.78], [0, 1.9, 0], finish('#c98f4a', 0.34, true));
  can([-1.03, 0.28, 1.73], [0, 3, 0], ENAMEL, 0.47);
  can([-1.6, 0.5, 1.72], [0.1, 0.1, 1.2], BRONZE);
  // A strip of film has come loose on the sand.
  const loose = new THREE.CatmullRomCurve3([[-0.95, 0.42, 1.98], [-0.86, 0.36, 2.24], [-0.74, 0.05, 2.4], [-0.5, 0.03, 2.62], [-0.15, 0.12, 2.7], [0.2, 0.03, 2.62], [0.55, 0.03, 2.66], [0.85, 0.1, 2.9]].map((v) => new THREE.Vector3(...(v as V3))));
  strip(p, loose.getPoints(p.n(90, 30)).map((v) => [v.x, v.y, v.z] as V3), (_, i, all) => {
    const [a, b] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]];
    return new THREE.Vector3(b[2] - a[2], 0, a[0] - b[0]).normalize();
  });
  return p.done();
}

/** Film along a line, with a row of holes down both edges. */
function strip(p: Parts, line: V3[], across: (at: V3, i: number, all: V3[]) => THREE.Vector3, half = 0.08) {
  const edge = (k: number) => line.map((v, i) => new THREE.Vector3(...v).addScaledVector(across(v, i, line), k).toArray() as V3);
  p.put(ribbon(edge(-half), edge(half)), FILM);
  if (!p.fine) return;
  for (const s of [-1, 1]) for (const lift of [-0.003, 0.003]) {
    const [a, b] = [edge(s * half * 0.72), edge(s * half * 0.86)];
    for (let i = 0; i < line.length - 1; i += 2) {
      const geo = ribbon([a[i], a[i + 1]], [b[i], b[i + 1]]);
      const n = geo.getAttribute('normal');
      p.put(geo.translate(n.getX(0) * lift, n.getY(0) * lift, n.getZ(0) * lift), finish('#d8c3b0', 0.6));
    }
  }
}

/** The machine itself, around its middle. */
function machine(q: number) {
  const p = new Parts(q);
  const [W, H, D] = [0.96, 2, 1.7];
  // Case: turquoise enamel with a cream belly band, brass edges and a riveted frame.
  p.box(W, H, D, 0.16, ENAMEL, [0, 0, 0]);
  p.box(W + 0.05, 0.1, D + 0.05, 0.03, GOLD, [0, -H / 2 + 0.14, 0]);
  p.box(W + 0.03, 0.05, D + 0.03, 0.02, GOLD, [0, H / 2 - 0.2, 0]);
  p.box(W - 0.1, 0.2, D - 0.5, 0.05, IRON, [0, -H / 2 - 0.06, 0]);
  p.box(0.5, 0.3, 0.42, 0.06, BRONZE, [0, -H / 2 - 0.16, 0]);
  // Fins on both sides of the nose.
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) p.box(0.14, 0.035, 0.1, 0.01, i === 3 ? CORAL : BRONZE, [s * 0.37, -0.78 + i * 0.085, -D / 2 - 0.03]);

  // Left side: a cream door with hinges and a latch. The name goes on top of it.
  p.box(0.05, 1.42, 1.36, 0.02, GOLD, [-W / 2 - 0.008, 0.02, 0]);
  p.box(0.05, 1.34, 1.28, 0.02, CREAM, [-W / 2 - 0.02, 0.02, 0]);
  for (const y of [-0.45, 0.5]) p.rod([[-W / 2 - 0.05, y - 0.11, 0.69], [-W / 2 - 0.05, y + 0.11, 0.69]], 0.035, GOLD, 10);
  p.box(0.06, 0.2, 0.07, 0.015, GOLD, [-W / 2 - 0.06, 0, -0.6]);

  // Right side: the film path on a cream plate, where the dark film shows well.
  p.box(0.05, 1.6, 1.34, 0.02, GOLD, [W / 2 + 0.006, 0, -0.06]);
  p.box(0.05, 1.53, 1.27, 0.02, CREAM, [W / 2 + 0.018, 0, -0.06]);
  if (p.fine) for (const y of [-0.7, 0.7]) for (const z of [-0.62, 0.5]) p.put(new THREE.SphereGeometry(0.02, 8, 5), GOLD, [W / 2 + 0.045, y, z]);
  const roller = (y: number, z: number, r: number, toothed = false) => {
    p.drum(r, 0.2, toothed ? CHROME : GOLD, [SIDE - 0.02, y, z], 26);
    for (const x of [-0.1, 0.1]) p.drum(r + 0.025, 0.018, GOLD, [SIDE - 0.02 + x, y, z], 26);
    turned(p, [[r * 0.55, 0], [r * 0.5, 0.03], [0, 0.045]], IRON, 18).right([SIDE + 0.09, y, z]);
    if (toothed && p.fine) for (let i = 0; i < 14; i++) for (const x of [-0.06, 0.06]) p.box(0.014, 0.03, 0.02, 0, CHROME, [SIDE - 0.02 + x, y + Math.cos(i * 0.449) * r, z + Math.sin(i * 0.449) * r], [i * 0.449, 0, 0]);
  };
  roller(0.66, 0.3, 0.085);
  roller(0.47, -0.1, 0.13, true);
  roller(-0.5, -0.1, 0.13, true);
  roller(-0.64, 0.36, 0.085);
  // The gate, where light shines through the film.
  p.box(0.24, 0.52, 0.2, 0.03, BRONZE, [SIDE - 0.03, 0, -0.5]);
  p.box(0.03, 0.4, 0.13, 0.01, GOLD, [SIDE + 0.1, 0, -0.5]);
  p.light(new THREE.BoxGeometry(0.012, 0.13, 0.075), '#ffd49a', 2.2, [SIDE + 0.115, 0.02, -0.5]);
  // Film from the full reel, over the rollers, through the gate and back down.
  const line = (pts: [number, number][]) => new THREE.CatmullRomCurve3(pts.map(([y, z]) => new THREE.Vector3(SIDE - 0.02, y, z)), false, 'centripetal').getPoints(p.n(60, 24)).map((v) => [v.x, v.y, v.z] as V3);
  const right = () => new THREE.Vector3(1, 0, 0);
  strip(p, line([[1.55, 0.32], [1.1, 0.24], [0.68, 0.21], [0.58, 0.24], [0.565, 0.3], [0.6, 0.12], [0.61, -0.1], [0.55, -0.22], [0.58, -0.38], [0.48, -0.5], [0.24, -0.5]]), right);
  strip(p, line([[-0.24, -0.5], [-0.5, -0.5], [-0.62, -0.38], [-0.58, -0.22], [-0.64, -0.1], [-0.6, 0.12], [-0.55, 0.32], [-0.58, 0.44], [-0.72, 0.5], [-0.95, 0.62]]), right);
  // A hand wheel with a wooden grip, for threading.
  p.put(new THREE.TorusGeometry(0.2, 0.022, p.n(9, 5), p.n(36, 14)), GOLD, [SIDE + 0.02, -0.02, 0.28], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 5; i++) p.rod([[SIDE, -0.02, 0.28], [SIDE + 0.02, -0.02 + Math.sin(i * 1.257) * 0.2, 0.28 + Math.cos(i * 1.257) * 0.2]], 0.014, GOLD, 6);
  p.drum(0.055, 0.22, IRON, [SIDE - 0.06, -0.02, 0.28], 16);
  p.drum(0.035, 0.17, CORAL, [SIDE + 0.11, 0.12, 0.42], 14);

  // Arms for the two reels, each with its own spring belt.
  for (const [from, to, r] of [[[0.515, 0.72, 0.52], UPPER, 0.24], [[0.515, -0.55, 0.55], LOWER, 0.24]] as [V3, V3, number][]) {
    arm(p, from, [0.515, to[1], to[2]], r, 0.13, 0.07, BRONZE);
    p.drum(0.06, 0.24, IRON, [to[0] - 0.1, to[1], to[2]], 18);
    turned(p, [[0.15, 0], [0.15, 0.03], [0.08, 0.05], [0, 0.055]], GOLD, 24).right([0.55, from[1], from[2]]);
    const dir = Math.atan2(to[1] - from[1], to[2] - from[2]);
    for (const s of [-1, 1]) p.rod([[0.465, from[1] + s * Math.cos(dir) * 0.13, from[2] - s * Math.sin(dir) * 0.13], [0.465, to[1] + s * Math.cos(dir) * 0.09, to[2] - s * Math.sin(dir) * 0.09]], 0.012, CORAL, 6);
    p.drum(0.1, 0.05, GOLD, [0.465, to[1], to[2]], 22);
  }

  // Lamp house: a finned chimney with the lamp glowing between the fins.
  const top = H / 2;
  turned(p, [[0.36, -0.04], [0.36, 0.05], [0.3, 0.08]], GOLD).up([-0.1, top, -0.16]);
  p.light(new THREE.CylinderGeometry(0.19, 0.19, 0.5, p.n(24, 10), 1, true), '#ff9d4d', 1.7, [-0.1, top + 0.3, -0.16]);
  for (let i = 0; i < 6; i++) turned(p, [[0.17, 0], [0.285, 0.004], [0.29, 0.02], [0.285, 0.036], [0.17, 0.04]], i % 2 ? BRONZE : ENAMEL, 32).up([-0.1, top + 0.08 + i * 0.083, -0.16]);
  turned(p, [[0.34, 0], [0.35, 0.03], [0.3, 0.1], [0.17, 0.17], [0.06, 0.2], [0.05, 0.26], [0.03, 0.27], [0.055, 0.32], [0, 0.36]], GOLD).up([-0.1, top + 0.57, -0.16]);
  // A carrying handle behind it.
  p.rod([[-0.1, top, 0.3], [-0.1, top + 0.17, 0.33], [-0.1, top + 0.18, 0.62], [-0.1, top, 0.66]], 0.028, IRON, 8, 16);

  // Back: two lit dials, switches, and a small pilot lamp for each.
  const back = D / 2;
  p.box(0.76, 1.2, 0.05, 0.02, GOLD, [0, 0.1, back + 0.004]);
  p.box(0.7, 1.14, 0.05, 0.02, DEEP, [0, 0.1, back + 0.016]);
  for (const s of [-1, 1]) {
    p.put(new THREE.CylinderGeometry(0.15, 0.16, 0.05, p.n(32, 12)), GOLD, [s * 0.17, 0.42, back + 0.05], [Math.PI / 2, 0, 0]);
    p.light(new THREE.CircleGeometry(0.127, p.n(30, 12)), '#ffe2b4', 0.95, [s * 0.17, 0.42, back + 0.077]);
    if (p.fine) for (let i = 0; i < 9; i++) p.box(0.008, 0.03, 0.002, 0, BLACK, [s * 0.17 + Math.sin(-2 + i * 0.5) * 0.1, 0.42 + Math.cos(-2 + i * 0.5) * 0.1, back + 0.079], [0, 0, 2 - i * 0.5]);
    p.box(0.01, 0.1, 0.003, 0, CORAL, [s * 0.17 + 0.026 * s, 0.46, back + 0.081], [0, 0, -s * 0.6]);
    p.light(new THREE.SphereGeometry(0.028, 10, 7), s > 0 ? '#ff6a5c' : '#5ff0e0', 2, [s * 0.25, 0.17, back + 0.05]);
  }
  for (let i = 0; i < 4; i++) {
    p.drum(0.03, 0.045, CHROME, [-0.21 + i * 0.14, 0, back + 0.05], 12);
    p.rod([[-0.21 + i * 0.14, 0, back + 0.05], [-0.21 + i * 0.14, i % 2 ? 0.07 : -0.07, back + 0.12]], 0.013, CHROME, 7);
  }
  for (let i = 0; i < 5; i++) p.box(0.5, 0.025, 0.02, 0.005, VOID, [0, -0.17 - i * 0.055, back + 0.045]);
  if (p.fine) for (const x of [-0.31, 0.31]) for (const y of [-0.42, 0.62]) p.put(new THREE.SphereGeometry(0.018, 7, 5), GOLD, [x, y, back + 0.045]);

  // Lens: a stepped brass barrel with a ribbed focus ring, and a flared hood.
  const nose: V3 = [0, LENS_Y, -D / 2];
  turned(p, [[0.46, 0], [0.46, 0.06], [0.4, 0.09], [0.36, 0.09], [0.35, 0.16], [0.31, 0.18], [0.31, 0.3], [0.34, 0.32], [0.34, 0.5], [0.3, 0.52], [0.28, 0.66], [0.32, 0.69], [0.32, 0.74], [0.3, 0.76]], GOLD, 48).ahead(nose);
  const ribs = p.fine ? 36 : 18;
  for (let i = 0; i < ribs; i++) p.box(0.022, 0.03, 0.17, 0, IRON, [Math.sin((i / ribs) * Math.PI * 2) * 0.345, LENS_Y + Math.cos((i / ribs) * Math.PI * 2) * 0.345, -D / 2 - 0.41], [0, 0, (-i / ribs) * Math.PI * 2]);
  for (let i = 0; i < 6; i++) p.put(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 8), IRON, [Math.sin(i * 1.047) * 0.42, LENS_Y + Math.cos(i * 1.047) * 0.42, -D / 2 - 0.08], [Math.PI / 2, 0, 0]);
  turned(p, [[0.3, 0.74], [0.315, 0.84], [0.355, 0.95], [0.43, 1.06], [0.53, 1.14], [0.62, 1.18]], ENAMEL, 48).ahead(nose);
// Inside, polished brass lit by the lamp itself: bright by the glass, dimmer at the rim.
  const bowl = new THREE.LatheGeometry([[0.62, 1.192], [0.52, 1.152], [0.415, 1.07], [0.34, 0.96], [0.3, 0.85], [0.28, 0.76]].map(([r, y]) => new THREE.Vector2(r, y)), p.n(48, 20)).toNonIndexed();
  const lit = bowl.getAttribute('position');
  const shade = new Float32Array(lit.count * 3);
  for (let i = 0; i < lit.count; i++) new THREE.Color('#ffdca0').lerp(new THREE.Color('#b5692e'), (Math.hypot(lit.getX(i), lit.getZ(i)) - 0.28) / 0.34).toArray(shade, i * 3);
  bowl.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  p.raw('glow', bowl.rotateX(-Math.PI / 2).translate(...nose));
  // Brass ribs run along the outside of the hood.
  for (let i = 0; i < 12; i++) {
    const [s, c] = [Math.sin(i * 0.5236), Math.cos(i * 0.5236)];
    p.rod(([[0.302, 0.75], [0.32, 0.84], [0.36, 0.95], [0.436, 1.06], [0.535, 1.14], [0.62, 1.18]] as const).map(([r, z]): V3 => [s * r, LENS_Y + c * r, -D / 2 - z]), 0.011, GOLD, 5, 12);
  }
  p.put(new THREE.TorusGeometry(0.625, 0.03, p.n(10, 5), p.n(60, 22)), GOLD, [0, LENS_Y, -D / 2 - 1.185]);
  p.light(new THREE.SphereGeometry(0.5, p.n(40, 28), p.n(10, 5), 0, Math.PI * 2, 0, 0.6), '#ffe9c8', 3, [0, LENS_Y, -D / 2 - 0.44], [-Math.PI / 2, 0, 0]);
  p.light(new THREE.RingGeometry(0.36, 0.385, p.n(44, 18)), '#ffb56b', 1.8, [0, LENS_Y, -D / 2 - 0.92], [0, Math.PI, 0]);
  return p.done();
}

/** The name on the door, above a sunset. */
function nameplate() {
  const tex = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#f3dfc0';
    g.fillRect(0, 0, 512, 512);
    g.translate(256, 330);
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (i / 12) * Math.PI;
      const r = i % 2 ? 190 : 235;
      g.fillStyle = i % 2 ? '#e9a94e' : '#e8594b';
      g.beginPath();
      g.moveTo(Math.cos(a - 0.035) * 118, Math.sin(a - 0.035) * 118);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      g.lineTo(Math.cos(a + 0.035) * 118, Math.sin(a + 0.035) * 118);
      g.fill();
    }
    g.fillStyle = '#e8594b';
    g.beginPath();
    g.arc(0, 0, 100, Math.PI, 0);
    g.fill();
    g.fillStyle = '#23868a';
    g.fillRect(-225, 8, 450, 9);
    g.textAlign = 'center';
    g.fillStyle = '#1b5f66';
    g.font = '400 118px "Oleo Script"';
    g.fillText('Alliance', 0, 118);
  });
  return tex;
}

export function makeProjector(env: THREE.Texture, glow: THREE.Material, full: boolean) {
  const q = full ? 0.72 : 0.42;
  const { trim } = carMaterials(env, full);
  const turn = towardsScreen(PROJECTOR.x, PROJECTOR.z);
  const group = new THREE.Group();
  const own = new THREE.Group();
  own.position.set(PROJECTOR.x, 0, PROJECTOR.z);
  own.rotation.y = turn;
  group.add(own);
  const solidMesh = <T extends THREE.Mesh>(m: T) => {
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  const legs = solidMesh(new THREE.InstancedMesh(leg(q), trim, LEGS.length));
  LEGS.forEach((a, i) => legs.setMatrixAt(i, matrixOf({ at: [Math.sin(a) * HIP_OUT, HIP, Math.cos(a) * HIP_OUT], turn: [0, a, 0] }).multiply(matrixOf({ turn: [-LEAN, 0, 0] }))));
  legs.computeBoundingSphere();
  const below = stand(q);
  own.add(legs, solidMesh(new THREE.Mesh(below.trim, trim)), new THREE.Mesh(below.glow, glow));

  // The machine leans back to aim at the middle of the screen.
  const head = new THREE.Group();
  head.position.y = HEAD;
  const far = Math.hypot(SCREEN.x - PROJECTOR.x, SCREEN.z - PROJECTOR.z);
  head.rotation.x = Math.atan2(SCREEN.y - HEAD - LENS_Y, far);
  const made = machine(q);
  const name = nameplate();
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.32), new THREE.MeshStandardMaterial({ map: name, roughness: 0.45, emissive: '#ffffff', emissiveMap: name, emissiveIntensity: 0.22 }));
  plaque.position.set(-0.96 / 2 - 0.047, 0.02, 0);
  plaque.rotation.y = -Math.PI / 2;
  const reels = ([[UPPER, 0.84], [LOWER, 0.6]] as [V3, number][]).map(([at, film]) => {
    const m = solidMesh(new THREE.Mesh(reel(q, film).trim, trim));
    m.position.set(...at);
    return m;
  });
  head.add(solidMesh(new THREE.Mesh(made.trim, trim)), new THREE.Mesh(made.glow, glow), plaque, ...reels);
  own.add(head);
  group.updateMatrixWorld(true);

  const lens = head.localToWorld(new THREE.Vector3(0, LENS_Y, LENS_TIP));
  const lensHalo = halo(3.9, '#ffe3bd', 0.58);
  // Far enough ahead that the glow never cuts through the hood, from any side.
  lensHalo.position.copy(head.localToWorld(new THREE.Vector3(0, LENS_Y, LENS_TIP - 0.55)));
  const lampHalo = halo(2.6, '#ffb867', 0.4);
  lampHalo.position.copy(own.localToWorld(new THREE.Vector3(0, HIP - 0.72, 0)));
  // The work lamp's light on the sand.
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lampHalo.material.map, color: '#ff9a4a', opacity: 0.3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pool.position.set(PROJECTOR.x, 0.06, PROJECTOR.z);
  const beam = makeBeam(lens, full ? 1 : 0.42);
  group.add(lensHalo, lampHalo, pool, beam.mesh);

  /** Only the legs and the film cans are in the way. */
  const spot = (x: number, y: number, z: number, r: number) => {
    const w = own.localToWorld(new THREE.Vector3(x, y, z));
    return { x: w.x, z: w.z, r };
  };
  const blocked = [
    // Up to head height, a leg leans in a little.
    ...LEGS.flatMap((a) => [0, 0.4].map((k) => spot(Math.sin(a) * (FOOT_OUT - k), 0, Math.cos(a) * (FOOT_OUT - k), 0.26))),
    spot(-1, 0, 1.75, 0.55), spot(-1.55, 0, 1.72, 0.35),
  ];
  const warm = new THREE.Color('#ffe7cc');
  return {
    group,
    blocked,
    tick(time: number, tint: THREE.Color) {
      beam.tick(time, tint, warm);
      // The fuller reel turns more slowly.
      reels.forEach((r, i) => {
        r.rotation.x = time * (i ? 0.95 : 0.68);
        r.updateMatrix();
        r.matrixWorldNeedsUpdate = true;
      });
    },
  };
}

/** Light beam: a see-through cone between the lens and the screen. */
function makeBeam(from: THREE.Vector3, strength: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTint: { value: new THREE.Color('#ffd0a0') }, uTime: { value: 0 }, uStrength: { value: strength } },
    vertexShader: /* glsl */ `
      attribute float along;
      attribute vec2 round;
      varying vec2 vRound;
      varying float vAlong;
      varying vec3 vP;
      varying vec3 vN;
      void main() {
        vAlong = along;
        vRound = round;
        vN = normal;
        vP = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlong;
      varying vec3 vP;
      varying vec3 vN;
      varying vec2 vRound;
      uniform vec3 uTint;
      uniform float uTime;
      uniform float uStrength;
      void main() {
        float smoke = 0.72 + 0.28 * sin(vP.z * 0.35 + uTime * 0.25 + sin(vP.x * 0.8 + vP.y * 1.1 - uTime * 0.2) * 1.6);
        // Faint streaks fan out from the lens, as they do through dusty air.
        float a = atan(vRound.y, vRound.x);
        float streak = 1.0 + 0.3 * sin(a * 11.0 + sin(a * 3.0) * 2.0 + uTime * 0.07) + 0.16 * sin(a * 27.0 - uTime * 0.11);
        float near = smoothstep(2.0, 14.0, distance(vP, cameraPosition));
        // Fade where the cone turns edge-on, so the beam has no hard outline.
        float soft = pow(abs(dot(normalize(vN), normalize(vP - cameraPosition))), 3.0);
        gl_FragColor = vec4(uTint * (pow(1.0 - vAlong, 3.0) * 0.20 + 0.010 * (1.0 - vAlong)) * uStrength * smoke * streak * near * soft, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const around = 64;
  const steps = 14;
  const rings: V3[][] = [];
  const along: number[] = [];
  const round: number[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    rings.push(
      Array.from({ length: around }, (_, i) => {
        const a = (i / around) * Math.PI * 2;
        along.push(t);
        round.push(Math.cos(a), Math.sin(a));
        return [
          lerp(from.x + Math.cos(a) * 0.34, SCREEN.x + (Math.cos(a) * SCREEN.width) / 2, t),
          lerp(from.y + Math.sin(a) * 0.34, SCREEN.y + (Math.sin(a) * SCREEN.height) / 2, t),
          lerp(from.z, SCREEN.z + 2, t),
        ];
      }),
    );
  }
  const geo = loft(rings);
  geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  geo.setAttribute('round', new THREE.Float32BufferAttribute(round, 2));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 5;
  return {
    mesh,
    tick(time: number, tint: THREE.Color, warm: THREE.Color) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uTint.value.copy(tint).lerp(warm, 0.45);
    },
  };
}
