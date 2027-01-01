// Our own pieces of clothing, made here in code. Each one follows a single bone.
// Measured on the female body: the head bone is at 1.534 m and the face looks along +Z.
import fs from 'node:fs';
import * as THREE from 'three';

/** Colors, left to right, in the small picture called `noon`. */
export const NOON = JSON.parse(fs.readFileSync(new URL('./noon.json', import.meta.url), 'utf8'));
const [TAN, BROWN, RED, GOLD, , DARK, WINE] = NOON.keys();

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

/** Joins the pieces into one shape in the same form as the ones from the packs. */
export function noonOutfit(boneNames) {
  const P = [], N = [], U = [], J = [], W = [], I = [];
  for (const [geo, color, bone] of [...hat(), ...bandana(), ...star(), ...belt()]) {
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
