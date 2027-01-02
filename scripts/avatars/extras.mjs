// Our own pieces of clothing, made here in code. Each one follows a single bone.
// Sunny's are measured on the female body, whose head bone is at 1.534 m; the ice cream man's on
// the male one, whose eyes are at 1.686 m. Faces look along +Z.
import fs from 'node:fs';
import * as THREE from 'three';
import { FLIP } from '../../shared/cooking.ts';
import { gripOf, TURNER } from './cook.mjs';

/** Colors, left to right, in the small picture called `noon`. */
export const NOON = JSON.parse(fs.readFileSync(new URL('./noon.json', import.meta.url), 'utf8'));
const [TAN, BROWN, RED, GOLD, CREAM, DARK, WINE, TEAL, WHITE, STEEL, SKY, SPONGE] = NOON.keys();

function sheet(nu, nv, at) {
  const pos = [];
  const idx = [];
  for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) pos.push(...at(i / nu, k / nv));
  for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) {
    const q = i * (nv + 1) + k;
    idx.push(q, q + nv + 1, q + 1, q + 1, q + nv + 1, q + nv + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
const TURN = Math.PI * 2;

function hat() {
  const out = [];
  // The brim curls up at both sides and dips at the front and back.
  out.push([sheet(40, 6, (u, v) => {
    const a = u * TURN;
    const r = 0.1 + v * 0.155;
    const side = Math.sin(a) ** 2;
    return [Math.sin(a) * r * (1 - side * v * 0.12), v * v * (side * 0.085 - (1 - side) * 0.022), Math.cos(a) * r * 1.16];
  }), TAN]);
  // The crown narrows upwards, with a crease along the top and a pinch at each side of the front.
  out.push([sheet(40, 9, (u, v) => {
    const a = u * TURN;
    const wall = Math.min(1, v / 0.62);
    const top = Math.max(0, (v - 0.62) / 0.38);
    const r = (0.112 - wall * 0.02) * Math.sqrt(1 - top * top * 0.999);
    const pinch = 1 - wall * 0.16 * Math.max(0, Math.cos(a)) * Math.abs(Math.sin(a)) * 2;
    const x = Math.sin(a) * r * pinch;
    const crease = top * 0.045 * Math.exp(-((x / 0.03) ** 2));
    return [x, wall * 0.125 + Math.sin(top * Math.PI * 0.5) * 0.024 - crease, Math.cos(a) * r * 1.16 * pinch];
  }), TAN]);
  out.push([sheet(40, 1, (u, v) => [Math.sin(u * TURN) * 0.1135, 0.004 + v * 0.026, Math.cos(u * TURN) * 0.1135 * 1.16]), WINE]);
  for (const a of [-0.5, 0.5]) out.push([new THREE.SphereGeometry(0.008, 8, 6).translate(Math.sin(a) * 0.115, 0.017, Math.cos(a) * 0.133), GOLD]);
  const put = new THREE.Matrix4().makeRotationX(-0.13).setPosition(0, 1.672, -0.042);
  return out.map(([g, c]) => [g.applyMatrix4(put), c, 'Head']);
}

function bandana() {
  const roll = sheet(28, 8, (u, v) => {
    const a = u * TURN;
    const b = v * TURN;
    const r = 0.073 + Math.cos(b) * 0.017;
    return [Math.sin(a) * r * 1.02, 1.437 + Math.sin(b) * 0.02 - Math.cos(a) * 0.014, -0.05 + Math.cos(a) * r * 1.12];
  });
  // The point that hangs in front.
  const point = sheet(10, 8, (u, v) => {
    const x = (u - 0.5) * 0.17 * (1 - v);
    return [x, 1.442 - v * 0.135 - Math.abs(x) * 0.1, 0.066 + Math.sqrt(v) * 0.056 - Math.abs(x) * 0.3 + Math.sin(u * 15) * 0.004 * (1 - v)];
  });
  const knot = new THREE.SphereGeometry(0.018, 8, 6).scale(1.2, 0.9, 0.9).translate(0, 1.45, -0.136);
  return [[roll, RED, 'neck_01'], [point, RED, 'spine_03'], [knot, RED, 'neck_01']];
}

function star() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TURN;
    const r = i % 2 ? 0.013 : 0.031;
    s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 });
  return [[g.rotateX(-0.3).rotateY(0.42).translate(0.088, 1.345, 0.084), GOLD, 'spine_03']];
}

function belt() {
  const band = sheet(36, 1, (u, v) => [Math.sin(u * TURN) * 0.176, 0.985 + v * 0.044, -0.03 + Math.cos(u * TURN) * 0.119]);
  const edge = (y) => sheet(36, 1, (u, v) => [Math.sin(u * TURN) * 0.1775, y + v * 0.005, -0.03 + Math.cos(u * TURN) * 0.1205]);
  const buckle = new THREE.SphereGeometry(0.034, 16, 10).scale(1.25, 0.85, 0.28).translate(0, 1.007, 0.092);
  const middle = new THREE.SphereGeometry(0.02, 12, 8).scale(1.2, 0.8, 0.34).translate(0, 1.007, 0.097);
  return [[band, BROWN, 'pelvis'], [edge(0.985), DARK, 'pelvis'], [edge(1.024), DARK, 'pelvis'], [buckle, GOLD, 'pelvis'], [middle, WINE, 'pelvis']];
}

// ---- The ice cream man ----
function rod(points, r, sides = 7, steps = points.length * 6) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), steps, r, sides);
}
/** Round spectacles with thick dark rims, a little low on the nose. */
function spectacles() {
  const out = [];
  const [apart, y, z, r] = [0.0335, 1.683, 0.108, 0.0265];
  for (const s of [-1, 1]) {
    const put = new THREE.Matrix4().makeRotationY(s * 0.16).setPosition(s * apart, y, z - 0.004);
    out.push([new THREE.TorusGeometry(r, 0.0037, 8, 30).applyMatrix4(put), DARK]);
    out.push([new THREE.TorusGeometry(r - 0.0035, 0.0012, 5, 30).applyMatrix4(put), GOLD]);
    // Two slanted glints, so the glass shows without hiding the eyes.
    for (const [dx, w] of [[-0.008, 0.0036], [-0.0015, 0.0016]]) out.push([new THREE.PlaneGeometry(w, 0.019).rotateZ(-0.6).translate(dx, 0.007, 0.002).applyMatrix4(put), CREAM]);
    out.push([rod([[s * (apart + r), y + 0.007, z - 0.008], [s * 0.078, y + 0.008, 0.085], [s * 0.0885, y + 0.006, 0.03], [s * 0.09, y + 0.001, -0.008], [s * 0.086, y - 0.02, -0.024]], 0.003), DARK]);
    out.push([new THREE.SphereGeometry(0.0042, 8, 6).translate(s * (apart + r), y + 0.007, z - 0.008), GOLD]);
  }
  out.push([rod([[-0.009, y + 0.006, z], [0, y + 0.0105, z + 0.005], [0.009, y + 0.006, z]], 0.0033), DARK]);
  return out.map(([g, c]) => [g, c, 'Head']);
}
/** A folded paper hat with a stripe, tipped to one side. */
function paperHat() {
  const side = (v) => (u) => {
    const a = u * TURN;
    // Oval at the foot, straight up, then folded in to a crease that dips in the middle.
    const wall = Math.min(1, v / 0.72);
    const fold = Math.max(0, (v - 0.72) / 0.28);
    return [Math.sin(a) * 0.091 * (1 - wall * 0.1) * (1 - fold * 0.93), wall * 0.066 + Math.cos(a) ** 2 * wall * 0.014 - fold * 0.016, Math.cos(a) * (0.101 + 0.008 * wall) * (1 - fold * 0.16)];
  };
  const band = (v0, v1, out) => sheet(40, v1 - v0 > 0.5 ? 18 : 6, (u, v) => {
    const p = side(v0 + (v1 - v0) * v)(u);
    return [p[0] * (1 + out), p[1], p[2] * (1 + out)];
  });
  const put = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.1, 0, -0.13)).setPosition(0.005, 1.765, -0.004);
  return [[band(0, 1, 0), CREAM], [band(0, 0.13, 0.05), TEAL], [band(0.2, 0.3, 0.012), RED]].map(([g, c]) => [g.applyMatrix4(put), c, 'Head']);
}
/** A short brush of a moustache. */
function moustache() {
  return [-1, 1].map((s) => [rod([[s * 0.001, 1.6465, 0.1105], [s * 0.014, 1.646, 0.1085], [s * 0.026, 1.641, 0.1], [s * 0.035, 1.645, 0.09]], 0.0052, 7, 12).scale(1, 1, 1), BROWN, 'Head']);
}
/** An apron with a cone on its bib, and a bow tie. `front` and `neck` tell how far forward the clothes and the skin reach at a spot. */
function apron(front, neck) {
  const out = [];
  const drape = (half, y0, y1, gap) => (u, v) => {
    const [x, y] = [(u - 0.5) * 2 * half, y0 + (y1 - y0) * v];
    return [x, y, front(x, y) + gap];
  };
  out.push([sheet(14, 10, drape(0.105, 1.06, 1.34, 0.014)), CREAM, 'spine_02']);
  out.push([sheet(18, 14, drape(0.165, 0.6, 1.07, 0.016)), CREAM, 'pelvis']);
  out.push([sheet(18, 1, drape(0.17, 1.045, 1.085, 0.021)), TEAL, 'spine_01']);
  out.push([sheet(14, 1, drape(0.106, 1.318, 1.342, 0.017)), TEAL, 'spine_03']);
  for (const s of [-1, 1]) out.push([rod([[s * 0.095, 1.335, front(s * 0.095, 1.335) + 0.014], [s * 0.095, 1.42, front(s * 0.095, 1.42) + 0.012], [s * 0.088, 1.5, front(s * 0.088, 1.5) + 0.012], [s * 0.08, 1.535, -0.03]], 0.008, 6), TEAL, 'spine_03']);
  // The cone on the bib: a wafer and two scoops.
  const mark = (pts, c, gap) => out.push([new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), 8).translate(0, 1.2, front(0, 1.2) + gap), c, 'spine_02']);
  const round = (x, y, r) => Array.from({ length: 16 }, (_, i) => [x + Math.cos((i / 16) * TURN) * r, y + Math.sin((i / 16) * TURN) * r]);
  mark([[-0.024, 0.005], [0, -0.055], [0.024, 0.005]], TAN, 0.02);
  mark(round(0, 0.018, 0.027), RED, 0.0215);
  mark(round(0, 0.046, 0.02), WINE, 0.0225);
  // Bow tie.
  const [ty, tz] = [1.512, neck(0, 1.512) + 0.022];
  for (const s of [-1, 1]) out.push([sheet(8, 6, (u, v) => {
    const wide = 0.006 + u ** 0.8 * 0.02;
    const a = v * TURN;
    return [s * u * 0.05, ty + Math.cos(a) * wide, tz - u * 0.012 + Math.sin(a) * (0.007 + u * 0.004)];
  }), RED, 'spine_03']);
  out.push([new THREE.SphereGeometry(0.01, 10, 7).scale(0.9, 1.1, 0.9).translate(0, ty, tz + 0.001), WINE, 'spine_03']);
  return out;
}

// ---- The cooks ----
/** A tall pleated hat on a band, `r` wide at the foot. */
function toque([x, y, z], r, tall, bone, tilt = -0.1) {
  const puff = sheet(48, 12, (u, v) => {
    const a = u * TURN;
    // Out over the band, then in again over the top.
    const k = v < 0.55 ? 1 + 0.42 * Math.sin((v / 0.55) * Math.PI * 0.5) : 1.42 * Math.cos(((v - 0.55) / 0.45) * Math.PI * 0.5);
    const pleat = 1 + Math.cos(a * 11) * 0.045 * Math.min(1, v * 3);
    const e = Math.max(0.001, k * pleat) * r;
    return [Math.sin(a) * e, tall * (0.34 + Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5) * 0.66) + Math.sin(a * 2 + 1) * r * 0.1 * v, Math.cos(a) * e];
  });
  const band = sheet(36, 1, (u, v) => [Math.sin(u * TURN) * r, v * tall * 0.38, Math.cos(u * TURN) * r]);
  const trim = sheet(36, 1, (u, v) => [Math.sin(u * TURN) * r * 1.02, v * tall * 0.08, Math.cos(u * TURN) * r * 1.02]);
  const put = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, 0, 0.06)).setPosition(x, y, z);
  return [[puff, WHITE], [band, WHITE], [trim, RED]].map(([g, c]) => [g.applyMatrix4(put), c, bone]);
}
/** A plain white apron with a red edge, on a body `k` times as tall as the ice cream man. */
function smock(front, k, wide) {
  const drape = (half, y0, y1, gap) => (u, v) => {
    const [x, y] = [(u - 0.5) * 2 * half * wide, (y0 + (y1 - y0) * v) * k];
    return [x, y, front(x, y) + gap * Math.max(0.6, k)];
  };
  const out = [[sheet(14, 12, drape(0.105, 0.97, 1.33, 0.027)), WHITE, 'spine_02'], [sheet(18, 14, drape(0.17, 0.62, 1.07, 0.036)), WHITE, 'pelvis'], [sheet(18, 1, drape(0.175, 1.035, 1.085, 0.043)), RED, 'pelvis'], [sheet(14, 1, drape(0.107, 1.305, 1.335, 0.031)), RED, 'spine_02']];
  for (const s of [-1, 1]) out.push([rod([1.325, 1.4, 1.46].map((y) => [s * 0.095 * wide, y * k, front(s * 0.095 * wide, y * k) + 0.024 * k]), 0.009 * k, 6), RED, 'spine_02']);
  return out;
}
/** Moves a tool made along +Y, with its grip at 0, into a hand of the resting body. */
function inHand(me, side, pieces) {
  const g = gripOf(me, side);
  const put = new THREE.Matrix4().makeBasis(g.line.clone().cross(g.palm), g.line, g.palm).setPosition(g.at);
  return pieces.map(([geo, c]) => [geo.applyMatrix4(put), c, `hand_${side}`]);
}
const stick = (r, y0, y1) => new THREE.CylinderGeometry(r, r, y1 - y0, 10).translate(0, (y0 + y1) / 2, 0);

/** Stirs: a ladle with a wooden handle. */
export const stirrer = (me, front) => join(me.names, [...toque([0, 1.715, -0.052], 0.108, 0.2, 'Head'), ...smock(front, 0.955, 0.94),
  ...inHand(me, 'r', [[stick(0.011, -0.13, 0.06), BROWN], [stick(0.0065, 0.06, 0.3), STEEL], [new THREE.SphereGeometry(0.042, 16, 8, 0, TURN, Math.PI / 2, Math.PI / 2).rotateX(-0.5).translate(0, 0.31, 0.012), STEEL]])]);
/** Flips: a wide turner with slots. Its blade is bent so that it lies flat while the handle slopes up to the hand. */
export const flipper = (me, front) => {
  const w = 0.052;
  const blade = new THREE.Shape([[-w * 0.85, 0], [w * 0.85, 0], [w, FLIP.blade], [-w, FLIP.blade]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const x of [-0.024, 0, 0.024]) blade.holes.push(new THREE.Path([[x - 0.005, 0.03], [x + 0.005, 0.03], [x + 0.005, 0.095], [x - 0.005, 0.095]].map(([a, b]) => new THREE.Vector2(a, b))));
  // Drawn lying flat in the room, with its length forwards, and then brought into the hand.
  const end = TURNER.line.clone().multiplyScalar(FLIP.neck);
  const plate = new THREE.ExtrudeGeometry(blade, { depth: FLIP.thin, bevelEnabled: false }).translate(0, 0, -FLIP.thin / 2).rotateX(Math.PI / 2).translate(end.x, end.y, end.z).applyQuaternion(TURNER.frame);
  return join(me.names, [...toque([0, 1.572, 0.085], 0.088, 0.21, 'Head', 0.02), ...smock(front, 0.865, 0.8),
    ...inHand(me, 'r', [[stick(0.0125, -0.1, 0.07), DARK], [stick(0.0055, 0.07, FLIP.neck), STEEL], [plate, STEEL]])]);
};
/** Washes up: a plate in the left hand and a sponge in the right. */
export const washer = (me, front) => join(me.names, [...toque([0, 0.872, 0.13], 0.115, 0.2, 'Head', 0.05), ...smock(front, 0.43, 0.56),
  ...inHand(me, 'l', [[new THREE.LatheGeometry([[0, 0], [0.07, 0.001], [0.115, 0.016], [0.117, 0.02], [0.07, 0.007], [0, 0.006]].map(([a, b]) => new THREE.Vector2(a, b)), 28).rotateX(Math.PI / 2).translate(0, 0.12, 0.005), WHITE], [new THREE.TorusGeometry(0.098, 0.0025, 5, 28).translate(0, 0.12, 0.02), SKY]]),
  ...inHand(me, 'r', [[new THREE.BoxGeometry(0.06, 0.09, 0.03).translate(0, 0.01, 0.035), SPONGE], [new THREE.BoxGeometry(0.061, 0.091, 0.01).translate(0, 0.01, 0.054), TEAL]])]);
/** The mech: a hat to its own huge measure, and a bow tie. */
export const roller = (me) => {
  const out = toque([0, 5.2, -0.06], 0.42, 0.95, 'Head', -0.03);
  for (const s of [-1, 1]) out.push([new THREE.ConeGeometry(0.17, 0.34, 14).rotateZ(s * Math.PI / 2).translate(s * 0.15, 3.98, 0.62), RED, 'Chest']);
  out.push([new THREE.SphereGeometry(0.075, 12, 8).translate(0, 3.98, 0.64), WINE, 'Chest']);
  return join(me.names, out);
};

export const noonOutfit = (boneNames) => join(boneNames, [...hat(), ...bandana(), ...star(), ...belt()]);
export const scoopOutfit = (boneNames, front, neck) => join(boneNames, [...spectacles(), ...paperHat(), ...moustache(), ...apron(front, neck)]);

/** Joins the pieces into one shape in the same form as the ones from the packs. */
function join(boneNames, pieces) {
  const P = [], N = [], U = [], J = [], W = [], I = [];
  for (const [geo, color, bone] of pieces) {
    const base = P.length / 3;
    const p = geo.getAttribute('position').array;
    P.push(...p);
    N.push(...geo.getAttribute('normal').array);
    for (let i = 0; i < p.length / 3; i++) {
      U.push((color + 0.5) / NOON.length, 0.5);
      J.push(boneNames.indexOf(bone), 0, 0, 0);
      W.push(1, 0, 0, 0);
    }
    const index = geo.index ? [...geo.index.array] : [...Array(p.length / 3).keys()];
    I.push(...index.map((i) => i + base));
  }
  return { p: new Float32Array(P), n: new Float32Array(N), u: new Float32Array(U), j: new Uint8Array(J), w: new Float32Array(W), i: new Uint32Array(I) };
}
