import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GAS_STATION } from '../config';
import { C } from './palette';
import { bakeRoom, block, glassPane, panel, pendant, poster, tiles, type Building, type Lamp } from './room';
import { bar, box, merge, neonText, paint, place, rng } from './util';

// The shop.
const W = 10.4;
const D = 7.4;
const FLOOR = 0.16;
const CEILING = 3.25;
const DOOR = { width: 2, height: 2.45 };
/** The shop sits towards the right-hand end, under the square end of the canopy. */
const SHOP_X = 3.6;

// The canopy: round at its left end, square at its right.
const CANOPY = { left: -13, right: 9.4, back: -4.1, front: 8.2, under: 4.05, top: 5.05 };
const MID_Z = (CANOPY.front + CANOPY.back) / 2;
const ROUND = (CANOPY.front - CANOPY.back) / 2;

const PLASTER = '#cfe0dc';
const PUMP = '#c9384a';

/** The canopy's outline, grown or shrunk by `grow`. */
function outline(grow: number) {
  const r = ROUND + grow;
  const shape = new THREE.Shape();
  // Shapes are drawn flat, so the drawing's Y is the world's -Z.
  shape.moveTo(CANOPY.right + grow, -MID_Z - r);
  shape.lineTo(CANOPY.right + grow, -MID_Z + r);
  shape.lineTo(CANOPY.left + ROUND, -MID_Z + r);
  shape.absarc(CANOPY.left + ROUND, -MID_Z, r, Math.PI / 2, Math.PI * 1.5, false);
  shape.closePath();
  return shape;
}
const deck = (grow: number, y0: number, y1: number, color: string) =>
  paint(new THREE.ExtrudeGeometry(outline(grow), { depth: y1 - y0, bevelEnabled: false, curveSegments: 28 }).rotateX(-Math.PI / 2).translate(0, y0, 0), color);

/** A line that follows the canopy's front edge, round end and back edge. */
function edgeLine(grow: number, y: number, frontTo: number, backTo: number) {
  const r = ROUND + grow;
  const points = [new THREE.Vector3(frontTo, y, MID_Z + r)];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI / 2 + (i / 16) * Math.PI;
    points.push(new THREE.Vector3(CANOPY.left + ROUND + Math.cos(a) * r, y, MID_Z + Math.sin(a) * r));
  }
  points.push(new THREE.Vector3(backTo, y, MID_Z - r));
  return new THREE.CatmullRomCurve3(points, false, 'centripetal');
}

/** An upright slab with one or both top corners rounded off. */
function fin(w: number, h: number, depth: number, color: string, round: { left?: number; right?: number }) {
  const s = new THREE.Shape();
  const l = round.left ?? 0;
  const r = round.right ?? 0;
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h - r);
  if (r) s.absarc(w / 2 - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w / 2 + l, h);
  if (l) s.absarc(-w / 2 + l, h - l, l, Math.PI / 2, Math.PI, false);
  s.closePath();
  return paint(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 18 }).translate(0, 0, -depth / 2), color);
}

/**
 * Streamlined 1930s gas station: a long canopy with one round end, and a stepped
 * tower over the shop. Its front is +Z and the shop is open to everyone. To
 * change the shop, edit the "Inside the shop" part, which nothing else uses.
 */
export function makeGasStation(solid: THREE.Material, glow: THREE.Material, room: THREE.Material): Building {
  const group = new THREE.Group();
  group.position.set(GAS_STATION.x, 0, GAS_STATION.z);
  group.rotation.y = GAS_STATION.turn;
  const shopGroup = new THREE.Group();
  shopGroup.position.x = SHOP_X;
  group.add(shopGroup);
  /** Lit by daylight and the movie. */
  const body: THREE.BufferGeometry[] = [];
  /** Lit by the lamps under the canopy. */
  const yard: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const front = D / 2;
  const V = (v: THREE.Vector3Tuple) => new THREE.Vector3(...v);

  // ---- Canopy ----
  body.push(deck(0.9, -0.1, 0.07, '#7d6b88'));
  body.push(deck(-0.12, CANOPY.under, CANOPY.under + 0.2, C.cream));
  body.push(deck(0, CANOPY.under + 0.2, CANOPY.top, C.coral));
  body.push(deck(0.1, CANOPY.top, CANOPY.top + 0.12, C.cream));
  body.push(deck(-0.5, CANOPY.top + 0.12, CANOPY.top + 0.3, '#4d3a66'));
  for (const y of [0.4, 0.56, 0.72]) body.push(paint(new THREE.TubeGeometry(edgeLine(0.02, CANOPY.under + y, -3.4, -6), 70, 0.035, 5), C.cream));
  lamps.push(paint(new THREE.TubeGeometry(edgeLine(0.05, CANOPY.under + 0.1, CANOPY.right, CANOPY.right), 110, 0.045, 6), '#ffb27c', 1.7));
  // Speed rails that sweep round the end.
  [0.5, 0.86, 1.22].forEach((y, i) => {
    body.push(paint(new THREE.TubeGeometry(edgeLine(-0.55 - i * 0.12, CANOPY.top + y, 3.4 - i * 0.5, 0), 90, 0.075, 7), i === 1 ? C.turquoise : C.cream));
  });
  const rail = edgeLine(-0.67, CANOPY.top, 3, 0);
  for (let i = 0; i <= 13; i++) {
    const p = rail.getPointAt(i / 13);
    body.push(bar([p.x, CANOPY.top, p.z], [p.x, CANOPY.top + 1.24, p.z], 0.045, C.steelLight));
  }
  // Ceiling, split finely so the light can fall off across it.
  const ceiling = (() => {
    const nx = 44;
    const nz = 14;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= nx; i++) {
      const x = CANOPY.left + 0.14 + (CANOPY.right - CANOPY.left - 0.28) * Math.pow(i / nx, 1.35);
      const d = Math.max(0, CANOPY.left + ROUND - x);
      const half = Math.sqrt(Math.max(0, ROUND * ROUND - d * d)) - 0.14;
      for (let k = 0; k <= nz; k++) pos.push(x, CANOPY.under - 0.01, MID_Z + Math.max(half, 0) * ((k / nz) * 2 - 1));
      if (i < nx) for (let k = 0; k < nz; k++) {
        const q = i * (nz + 1) + k;
        idx.push(q, q + nz + 1, q + 1, q + 1, q + nz + 1, q + nz + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? -1 : 0)), 3));
    geo.setIndex(idx);
    return paint(geo, '#f6dfc2');
  })();
  yard.push(ceiling);
  // Long light strips fan out towards the round end.
  const yardLight: Lamp[] = [];
  for (const k of [-1, 0, 1]) {
    const from = V([2.2, CANOPY.under - 0.05, 5.95 + k * 0.5]);
    const to = V([-11 + Math.abs(k) * 1.1, CANOPY.under - 0.05, MID_Z + 0.2 + k * 3.2]);
    const len = from.distanceTo(to);
    const at = from.clone().lerp(to, 0.5);
    lamps.push(box(len, 0.05, 0.2, '#ffe0ac', { at: at.toArray(), turn: [0, -Math.atan2(to.z - from.z, to.x - from.x), 0] }, 1.35));
  }
  for (const [x, z] of [[-10, 2], [-6.6, 4.4], [-6.4, 0], [-2.4, 5.4], [2.2, 5.8], [6.6, 5.8]]) yardLight.push({ at: [x, 3.3, z], color: '#ffc78c', power: 0.6 });

  // ---- Columns ----
  const column = (x: number, z: number, r: number) => {
    yard.push(place(paint(new THREE.CylinderGeometry(r, r, CANOPY.under - 1, 32, 8, true), PLASTER), { at: [x, 1 + (CANOPY.under - 1) / 2, z] }));
    yard.push(place(paint(new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.95, 32, 3, true), C.coral), { at: [x, 0.5, z] }));
    yard.push(place(paint(new THREE.CylinderGeometry(r + 0.1, r + 0.1, 0.1, 32), C.cream), { at: [x, 1.02, z] }));
    for (let i = 0; i < 3; i++) yard.push(place(paint(new THREE.CylinderGeometry(r + 0.14 + i * 0.16, r + 0.08 + i * 0.16, 0.14, 32), i === 1 ? C.turquoise : C.cream), { at: [x, CANOPY.under - 0.43 + i * 0.15, z] }));
  };
  column(-8.9, 1.5, 1.3);
  column(-3.5, 3.1, 0.24);

  // ---- Three pairs of pumps ----
  const islands = [-10.4, -5.9, -0.9];
  const pumpZ = 5.5;
  for (const ix of islands) {
    yard.push(place(paint(new RoundedBoxGeometry(2.9, 0.24, 1.15, 2, 0.1), '#d8c3c4'), { at: [ix, 0.14, pumpZ] }));
    for (const s of [-1, 1]) {
      const x = ix + s * 0.72;
      const z = pumpZ;
      yard.push(box(0.7, 0.16, 0.56, '#3a2436', { at: [x, 0.33, z] }));
      yard.push(place(paint(new RoundedBoxGeometry(0.62, 1.3, 0.48, 2, 0.07), PUMP), { at: [x, 1.04, z] }));
      for (const dx of [-0.27, 0.27]) yard.push(box(0.05, 1.16, 0.52, '#e9c9a0', { at: [x + dx, 1.02, z] }));
      yard.push(place(paint(new RoundedBoxGeometry(0.5, 0.3, 0.42, 2, 0.09), PUMP), { at: [x, 1.78, z] }));
      for (const d of [-1, 1]) {
        yard.push(box(0.4, 0.34, 0.02, '#fff1d6', { at: [x, 1.36, z + d * 0.245] }));
        yard.push(box(0.3, 0.05, 0.02, '#2b2038', { at: [x, 1.43, z + d * 0.256] }));
        yard.push(box(0.3, 0.05, 0.02, '#2b2038', { at: [x, 1.32, z + d * 0.256] }));
        for (let i = 0; i < 4; i++) yard.push(box(0.4, 0.025, 0.02, '#a52a3c', { at: [x, 0.62 + i * 0.1, z + d * 0.245] }));
      }
      const hose = new THREE.CatmullRomCurve3([[x + s * 0.32, 1.5, z], [x + s * 0.52, 1.3, z + 0.08], [x + s * 0.5, 0.5, z + 0.12], [x + s * 0.4, 0.62, z + 0.1], [x + s * 0.37, 1.02, z + 0.08]].map((v) => V(v as THREE.Vector3Tuple)));
      yard.push(paint(new THREE.TubeGeometry(hose, 20, 0.024, 6), '#251c2b'));
      yard.push(box(0.09, 0.22, 0.07, '#b8b4c6', { at: [x + s * 0.37, 1.08, z + 0.08] }));
      yard.push(place(paint(new THREE.CylinderGeometry(0.07, 0.12, 0.14, 12), C.cream), { at: [x, 1.99, z] }));
      lamps.push(place(paint(new THREE.CylinderGeometry(0.2, 0.2, 0.15, 20), '#ffe3b4', 1.35), { at: [x, 2.22, z], turn: [Math.PI / 2, 0, 0] }));
      yard.push(place(paint(new THREE.TorusGeometry(0.2, 0.035, 8, 22), C.coral), { at: [x, 2.22, z] }));
    }
  }

  // ---- Shop front and walls ----
  const wall = '#ead2b4';
  const wallTop = CANOPY.under;
  const at = (x: number, y: number, z: number): THREE.Vector3Tuple => [SHOP_X + x, y, z];
  body.push(box(W + 0.8, 0.2, D + 0.9, '#98849c', { at: at(0, 0.05, 0.1) }));
  body.push(box(W, wallTop, 0.3, wall, { at: at(0, wallTop / 2, -front) }));
  for (const s of [-1, 1]) {
    body.push(box(0.3, wallTop, D, wall, { at: at((s * W) / 2, wallTop / 2, 0) }));
    const w = (W - DOOR.width) / 2;
    const x = s * (DOOR.width / 2 + w / 2);
    yard.push(panel(w, 0.62, C.coral, { at: at(x, FLOOR + 0.25, front + 0.16) }));
    yard.push(box(w, 0.6, 0.28, C.coral, { at: at(x, FLOOR + 0.25, front) }));
    yard.push(box(w, 0.08, 0.44, C.cream, { at: at(x, FLOOR + 0.59, front) }));
    for (const k of [0, 0.5, 1]) yard.push(box(k === 0.5 ? 0.09 : 0.2, 2.55, 0.2, C.cream, { at: at(s * (DOOR.width / 2 + 0.1 + k * (w - 0.2)), FLOOR + 1.3, front) }));
    // Slatted upper panes, like half-drawn blinds.
    for (let i = 0; i < 5; i++) yard.push(box(w - 0.3, 0.025, 0.04, '#d99a78', { at: at(x, 2.34 + i * 0.1, front + 0.03) }));
    shopGroup.add(glassPane(w, 2.1, { at: [x, FLOOR + 1.6, front] }));
    // Left-hand side wall, lit by the forecourt.
    if (s < 0) {
      yard.push(panel(D, wallTop, wall, { at: at(-W / 2 - 0.16, wallTop / 2, 0), turn: [0, -Math.PI / 2, 0] }));
      yard.push(panel(D, 0.62, C.coral, { at: at(-W / 2 - 0.17, 0.4, 0), turn: [0, -Math.PI / 2, 0] }));
    }
  }
  yard.push(box(W, wallTop - 2.82, 0.3, wall, { at: at(0, (wallTop + 2.82) / 2, front) }));
  yard.push(panel(W, wallTop - 2.82, wall, { at: at(0, (wallTop + 2.82) / 2, front + 0.16) }));
  // Name panel over the door, with a lamp at each side.
  yard.push(box(4.6, 0.62, 0.12, '#4d3a66', { at: at(0, 3.42, front + 0.2) }));
  for (const dy of [-0.34, 0.34]) yard.push(box(4.9, 0.06, 0.18, C.turquoise, { at: at(0, 3.42 + dy, front + 0.2) }));
  const over = neonText('ROUTE NINE', '700 "Barlow Condensed"', C.gold, 0.86, 1.25);
  over.position.set(SHOP_X, 3.43, front + 0.28);
  group.add(over);
  for (const s of [-1, 1]) {
    lamps.push(place(paint(new THREE.SphereGeometry(0.1, 12, 8), '#ffe0ac', 1.7), { at: at(s * 2.65, 3.42, front + 0.3) }));
    yardLight.push({ at: at(s * 2.65, 3.3, front + 0.7), color: '#ffc78c', power: 0.5 });
  }

  // Curved tower of amber glass blocks on the corner.
  const cx = SHOP_X + W / 2 + 0.55;
  const cz = front - 0.5;
  for (let r = 0; r < 9; r++) {
    for (let i = 0; i < 13; i++) {
      const a = -0.55 + (i / 12) * (Math.PI * 0.5 + 0.9);
      const shade = ['#f7ae5c', '#f1a250', '#fbb968', '#ec984a'][(i * 3 + r * 5) % 4];
      lamps.push(box(0.235, 0.33, 0.06, shade, { at: [cx + Math.sin(a) * 1.16, 0.95 + r * 0.36, cz + Math.cos(a) * 1.16], turn: [0, a, 0] }, 0.62));
    }
  }
  body.push(place(paint(new THREE.CylinderGeometry(1.12, 1.12, 3.5, 28), '#6b3b3a'), { at: [cx, 2.4, cz] }));
  body.push(place(paint(new THREE.CylinderGeometry(1.28, 1.28, 0.8, 28), C.coral), { at: [cx, 0.4, cz] }));
  body.push(place(paint(new THREE.CylinderGeometry(1.32, 1.32, 1.55, 28), C.cream), { at: [cx, 4.85, cz] }));
  for (const y of [4.35, 4.75, 5.15]) body.push(place(paint(new THREE.CylinderGeometry(1.36, 1.36, 0.09, 28), C.turquoise), { at: [cx, y, cz] }));

  // Low store room with a rounded far end.
  const sx = SHOP_X + W / 2 + 1.9;
  body.push(box(2.6, 3.4, 5.4, PLASTER, { at: [sx, 1.7, -0.7] }));
  body.push(place(paint(new THREE.CylinderGeometry(2.7, 2.7, 3.4, 24, 1, false, 0, Math.PI), PLASTER), { at: [sx + 1.3, 1.7, -0.7], scale: [0.42, 1, 1] }));
  for (const [y, h, color] of [[0.35, 0.7, C.coral], [3.25, 0.22, C.coral], [3.52, 0.3, '#4d3a66']] as const) {
    body.push(box(2.6, h, 5.56, color, { at: [sx, y, -0.7] }));
    body.push(place(paint(new THREE.CylinderGeometry(2.78, 2.78, h, 24, 1, false, 0, Math.PI), color), { at: [sx + 1.3, y, -0.7], scale: [0.44, 1, 1] }));
  }
  lamps.push(box(1.1, 1.1, 0.05, '#ffb766', { at: [sx + 0.55, 1.95, 2.02] }, 0.75));
  for (const d of [-0.28, 0, 0.28]) body.push(box(0.05, 1.1, 0.05, '#5a3344', { at: [sx + 0.55 + d, 1.95, 2.05] }), box(1.1, 0.05, 0.05, '#5a3344', { at: [sx + 0.55, 1.95 + d, 2.05] }));
  body.push(box(1.3, 0.1, 0.2, C.cream, { at: [sx + 0.55, 1.35, 2.06] }));

  // ---- Stepped tower ----
  const tx = SHOP_X + 1.1;
  const tz = -2.2;
  const base = CANOPY.top;
  const step = (x: number, w: number, h: number, z: number, d: number, color: string, round: { left?: number; right?: number }) =>
    body.push(fin(w, h, d, color, round).translate(tx + x, base, tz + z));
  step(0, 2.7, 8.4, 0, 1.3, '#fff8ea', { left: 1, right: 0.45 });
  step(-1.75, 1.1, 6.1, 0, 1.1, '#fff8ea', { left: 0.9 });
  step(-2.5, 0.8, 4.1, 0, 0.9, '#fbe6c8', { left: 0.7 });
  // Ribs that climb the tower and bend over at the top.
  for (let i = 0; i < 3; i++) {
    const x = tx + 0.55 + i * 0.28;
    const h = 6.2 - i * 0.75;
    const line = new THREE.CatmullRomCurve3([V([x, base, tz + 0.75]), V([x, base + h - 0.5, tz + 0.75]), V([x + 0.12, base + h - 0.12, tz + 0.75]), V([x + 0.5, base + h, tz + 0.75]), V([tx + 1.42, base + h, tz + 0.75])], false, 'centripetal');
    body.push(paint(new THREE.TubeGeometry(line, 40, 0.07, 6), C.turquoise));
  }
  step(1.95, 1.3, 4.6, 0.1, 1.5, '#4d3a66', { right: 0.95 });
  // Spire with cross-pieces.
  body.push(bar([tx + 1.28, base + 6, tz], [tx + 1.28, base + 10.6, tz], 0.055, C.steelLight, 1, 6));
  for (const y of [8.5, 9, 9.5]) body.push(bar([tx + 1.05, base + y, tz], [tx + 1.51, base + y, tz], 0.03, C.steelLight));
  lamps.push(place(paint(new THREE.SphereGeometry(0.12, 12, 8), C.coral, 2.2), { at: [tx + 1.28, base + 10.7, tz] }));
  lamps.push(bar([tx - 2.32, base + 0.3, tz + 0.66], [tx - 2.32, base + 4.6, tz + 0.66], 0.045, C.coral, 1.9), bar([tx - 1.33, base + 0.3, tz + 0.72], [tx - 1.33, base + 6.7, tz + 0.72], 0.045, C.coral, 1.9));
  // Broad block beside it, carved with a rising sun like the screen's crown.
  const bx = tx + 4.55;
  body.push(fin(4, 5.9, 2.4, '#7fb3bd', { left: 0.5, right: 1 }).translate(bx, base - 0.9, tz - 0.1));
  body.push(fin(3.3, 3.5, 0.14, '#3f6f80', { left: 0.35, right: 0.8 }).translate(bx, base + 1.15, tz + 1.2));
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * Math.PI;
    body.push(bar([bx + Math.cos(a) * 0.55, base + 1.5 + Math.sin(a) * 0.55, tz + 1.32], [bx + Math.cos(a) * 1.42, base + 1.5 + Math.sin(a) * (i === 3 ? 2.6 : 2.15), tz + 1.32], 0.07, i % 2 ? '#a9d3cf' : C.cream));
  }
  body.push(place(paint(new THREE.SphereGeometry(0.42, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.gold), { at: [bx, base + 1.48, tz + 1.28], scale: [1, 1, 0.3] }));

  // Price board on the tower. The emblem is a mesa in front of a half sun.
  group.add(
    poster(1.7, 4.3, (g, w, h) => {
      g.fillStyle = '#f5e5cd';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff8a5c';
      g.beginPath();
      g.arc(w / 2, 220, 92, Math.PI, 0);
      g.fill();
      g.fillStyle = '#6b3759';
      g.beginPath();
      [[70, 222], [112, 158], [236, 158], [262, 196], [300, 196], [318, 222]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.fill();
      g.fillRect(56, 222, w - 112, 9);
      g.textAlign = 'center';
      const row = (y: number, name: string, price: string) => {
        g.fillStyle = '#4d3a66';
        g.fillRect(70, y, w - 140, 62);
        g.fillStyle = '#f5e5cd';
        g.font = '600 46px "Barlow Condensed"';
        g.fillText(name, w / 2, y + 47);
        g.fillStyle = '#c9384a';
        g.font = '700 168px "Barlow Condensed"';
        g.fillText(price, w / 2, y + 222);
      };
      row(330, 'REGULAR', '19.9');
      row(620, 'SUPER', '23.9');
    }, { at: [tx - 0.3, base + 4.6, tz + 0.72] }, 0.78),
  );

  // Big letters standing on the canopy.
  const gas = neonText('GAS', '700 "Barlow Condensed"', C.coral, 4.3, 1.4);
  gas.position.set(-3, CANOPY.top + 1.62, CANOPY.front - 1.15);
  group.add(gas);
  const band = neonText('FUEL  ·  OIL  ·  COLD DRINKS', '600 "Barlow Condensed"', '#ffe3b8', 0.92, 1.05);
  band.position.set(0.6, CANOPY.under + 0.6, CANOPY.front + 0.07);
  group.add(band);

  const yardMesh = new THREE.Mesh(bakeRoom(yard, yardLight, '#54425f', { x: 99, z: 99, y0: -9, y1: 99 }), room);
  group.add(yardMesh);

  // ---- Inside the shop ----
  // Measured from the middle of the shop, so these stay apart from the lamps outside.
  const shopLamps: THREE.BufferGeometry[] = [];
  const rand = rng(88);
  const shop: THREE.BufferGeometry[] = [...tiles(W - 0.3, D - 0.25, FLOOR, '#f5e8d3', '#d9695f')];
  const X = W / 2 - 0.16;
  const Z = front - 0.16;
  const tall = CEILING - FLOOR;
  const midY = (CEILING + FLOOR) / 2;
  const lining = '#a9d8c8';
  shop.push(panel(X * 2, tall, lining, { at: [0, midY, -Z] }));
  for (const s of [-1, 1]) {
    shop.push(panel(Z * 2, tall, lining, { at: [s * X, midY, 0], turn: [0, (-s * Math.PI) / 2, 0] }));
    shop.push(panel(Z * 2, 0.08, C.coral, { at: [s * (X - 0.01), 1.35, 0], turn: [0, (-s * Math.PI) / 2, 0] }));
    const w = (W - DOOR.width) / 2;
    shop.push(panel(w, 0.55, lining, { at: [s * (DOOR.width / 2 + w / 2), FLOOR + 0.27, Z - 0.02], turn: [0, Math.PI, 0] }));
  }
  shop.push(panel(X * 2, Z * 2, '#fbe9d0', { at: [0, CEILING, 0], turn: [Math.PI / 2, 0, 0] }));

  // Drinks coolers along the back wall.
  const fizz = ['#e14f66', '#45b3ab', '#ffcb5c', '#9a69b4', '#f08a4b', '#7fb04c'];
  for (let k = 0; k < 3; k++) {
    const x = 0.55 + k * 1.5;
    shop.push(box(1.46, 2.3, 0.12, '#e6f2f2', { at: [x, FLOOR + 1.15, -3.45] }));
    for (const dx of [-0.71, 0.71]) shop.push(box(0.06, 2.3, 0.62, '#d7dde6', { at: [x + dx, FLOOR + 1.15, -3.2] }));
    shop.push(box(1.48, 0.3, 0.66, C.coral, { at: [x, FLOOR + 2.4, -3.2] }));
    shop.push(box(1.48, 0.18, 0.66, '#b7bccb', { at: [x, FLOOR + 0.09, -3.2] }));
    for (let r = 0; r < 4; r++) {
      const y = FLOOR + 0.22 + r * 0.51;
      shop.push(box(1.38, 0.03, 0.54, '#c9d2dc', { at: [x, y, -3.18] }));
      for (let i = 0; i < 8; i++) {
        const c = fizz[(k * 2 + r + Math.floor(i / 3)) % 6];
        shop.push(place(paint(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 9), c), { at: [x - 0.58 + i * 0.166, y + 0.125, -3.02] }));
        shop.push(place(paint(new THREE.CylinderGeometry(0.022, 0.05, 0.12, 8), c), { at: [x - 0.58 + i * 0.166, y + 0.295, -3.02] }));
      }
    }
    shopGroup.add(glassPane(1.36, 1.95, { at: [x, FLOOR + 1.2, -2.87] }));
    shop.push(box(0.04, 0.55, 0.05, C.cream, { at: [x + 0.58, FLOOR + 1.2, -2.83] }));
    shopLamps.push(box(1.3, 0.035, 0.05, '#e9fbff', { at: [x, FLOOR + 2.22, -2.95] }, 1.25));
  }

  // Pay counter on the left.
  shop.push(place(paint(new RoundedBoxGeometry(0.85, 1, 3.2, 2, 0.08), '#3a9a95'), { at: [-3.55, FLOOR + 0.5, 0.6] }));
  shop.push(box(1, 0.07, 3.4, C.cream, { at: [-3.55, FLOOR + 1.03, 0.6] }));
  for (let i = 0; i < 12; i++) shop.push(box(0.03, 0.82, 0.07, '#55b5ae', { at: [-3.115, FLOOR + 0.5, -0.8 + i * 0.255] }));
  shop.push(place(paint(new RoundedBoxGeometry(0.46, 0.34, 0.5, 2, 0.07), '#e9705f'), { at: [-3.6, FLOOR + 1.23, 0.2] }));
  shop.push(box(0.06, 0.2, 0.4, C.cream, { at: [-3.72, FLOOR + 1.49, 0.2], turn: [0, 0, 0.2] }));
  for (let i = 0; i < 3; i++) {
    const z = 1.05 + i * 0.3;
    shop.push(place(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 12), '#f3ece0'), { at: [-3.5, FLOOR + 1.19, z] }));
    for (let j = 0; j < 5; j++) shop.push(place(paint(new THREE.SphereGeometry(0.045, 8, 6), fizz[(i * 2 + j) % 6]), { at: [-3.5 + Math.cos(j * 1.3) * 0.05, FLOOR + 1.34 + (j % 2) * 0.05, z + Math.sin(j * 1.3) * 0.05] }));
  }
  // Shelf of oil cans behind the counter.
  for (const y of [1.65, 2.1]) {
    shop.push(box(0.3, 0.045, 3, '#c98a6a', { at: [-4.86, y, 0.6] }));
    for (let i = 0; i < 13; i++) shop.push(place(paint(new THREE.CylinderGeometry(0.085, 0.085, 0.25, 11), [C.gold, '#3a9a95', '#e14f66'][(i + (y > 2 ? 1 : 0)) % 3]), { at: [-4.86, y + 0.15, -0.75 + i * 0.225] }));
  }

  // Two snack shelves with an aisle between them.
  for (const x of [0.4, 2.75]) {
    shop.push(box(0.1, 1.35, 2.5, '#f3ece0', { at: [x, FLOOR + 0.68, 0.35] }));
    shop.push(box(0.9, 0.14, 2.6, C.coral, { at: [x, FLOOR + 0.07, 0.35] }));
    for (let r = 0; r < 3; r++) {
      const y = FLOOR + 0.2 + r * 0.42;
      for (const s of [-1, 1]) {
        shop.push(box(0.36, 0.03, 2.5, '#dfe3ea', { at: [x + s * 0.23, y, 0.35] }));
        for (let i = 0; i < 9; i++) {
          const h = 0.2 + rand() * 0.1;
          shop.push(box(0.11, h, 0.19, fizz[(r * 2 + Math.floor(i / 2) + (s > 0 ? 3 : 0)) % 6], { at: [x + s * 0.28, y + 0.015 + h / 2, -0.72 + i * 0.268], turn: [0, (rand() - 0.5) * 0.25, 0] }));
        }
      }
    }
  }
  // Tyres in the back corner, and a gumball machine by the door.
  for (let i = 0; i < 4; i++) shop.push(place(paint(new THREE.TorusGeometry(0.31, 0.12, 10, 24), '#2b2430'), { at: [-4.4 + (i % 2) * 0.03, FLOOR + 0.13 + i * 0.225, -2.75], turn: [Math.PI / 2, 0, 0] }));
  for (let i = 0; i < 3; i++) shop.push(place(paint(new THREE.TorusGeometry(0.31, 0.12, 10, 24), '#2b2430'), { at: [-3.5, FLOOR + 0.13 + i * 0.225, -2.85], turn: [Math.PI / 2, 0, 0] }));
  shop.push(place(paint(new THREE.CylinderGeometry(0.09, 0.2, 0.85, 16), '#e14f66'), { at: [4.45, FLOOR + 0.42, 2.85] }));
  shop.push(place(paint(new THREE.CylinderGeometry(0.2, 0.16, 0.22, 16), '#e14f66'), { at: [4.45, FLOOR + 0.95, 2.85] }));
  for (let i = 0; i < 46; i++) {
    const y = rand() * 0.26;
    const a = rand() * 6.28;
    const r = Math.sqrt(Math.max(0, 0.04 - (y - 0.16) ** 2));
    shop.push(place(paint(new THREE.SphereGeometry(0.036, 7, 5), fizz[i % 6]), { at: [4.45 + Math.cos(a) * r, FLOOR + 1.09 + y, 2.85 + Math.sin(a) * r] }));
  }
  shop.push(place(paint(new THREE.SphereGeometry(0.1, 12, 8), '#e14f66'), { at: [4.45, FLOOR + 1.5, 2.85], scale: [1, 0.6, 1] }));
  // Wall clock.
  shop.push(place(paint(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 28), C.coral), { at: [-2.3, 2.5, -3.5], turn: [Math.PI / 2, 0, 0] }));
  shop.push(place(paint(new THREE.CylinderGeometry(0.28, 0.28, 0.07, 28), '#fff6e6'), { at: [-2.3, 2.5, -3.49], turn: [Math.PI / 2, 0, 0] }));
  shop.push(box(0.025, 0.2, 0.01, '#2b2038', { at: [-2.3, 2.59, -3.445] }), box(0.025, 0.15, 0.01, '#2b2038', { at: [-2.35, 2.45, -3.445], turn: [0, 0, 2.3] }));

  const shopLight: Lamp[] = [];
  for (const [x, z] of [[-3.3, 0.6], [-0.9, 1.5], [1.6, 0.4], [4, 1.4], [1.7, -1.9]]) {
    const p = pendant(x, 2.72, z, CEILING, z < 0 ? C.turquoise : C.coral);
    shop.push(...p.shade);
    shopLamps.push(p.bulb);
    shopLight.push({ at: [x, 2.6, z], color: '#ffdcae', power: 0.62 });
  }
  shopLight.push({ at: [2, 1.7, -2.5], color: '#c8f2ff', power: 0.28 });
  shopGroup.add(new THREE.Mesh(bakeRoom(shop, shopLight, '#6a5560', { x: X, z: Z, y0: FLOOR, y1: CEILING }), room));
  shopGroup.add(new THREE.Mesh(merge(shopLamps), glow));

  // Original posters.
  shopGroup.add(
    poster(1.05, 1.5, (g, w, h) => {
      const f = g.createLinearGradient(0, 0, 0, h);
      f.addColorStop(0, '#5b2a6e');
      f.addColorStop(0.55, '#e2586a');
      f.addColorStop(1, '#ffb765');
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffe09a';
      g.beginPath();
      g.arc(w / 2, h * 0.58, 58, 0, 7);
      g.fill();
      g.fillStyle = '#41204e';
      g.fillRect(0, h * 0.72, w, h);
      g.fillRect(18, h * 0.6, 84, h * 0.2);
      g.fillRect(140, h * 0.64, 70, h * 0.2);
      g.fillStyle = '#fff3dc';
      g.textAlign = 'center';
      g.font = '700 46px "Oleo Script"';
      g.fillText('The Last', w / 2, 62);
      g.fillText('Mesa', w / 2, 108);
      g.font = '600 26px "Barlow Condensed"';
      g.fillText('SHOWING TONIGHT', w / 2, h - 30);
    }, { at: [X - 0.02, 1.95, -1.1], turn: [0, -Math.PI / 2, 0] }),
    poster(1.5, 1.05, (g, w, h) => {
      g.fillStyle = '#f5e5cd';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#c97a62';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(20, 190);
      g.bezierCurveTo(120, 60, 190, 220, 310, 50);
      g.stroke();
      g.fillStyle = '#3a9a95';
      for (const [x, y] of [[60, 140], [170, 138], [285, 84]]) {
        g.beginPath();
        g.arc(x, y, 11, 0, 7);
        g.fill();
      }
      g.fillStyle = '#5b1f48';
      g.font = '700 34px "Barlow Condensed"';
      g.fillText('ROUTE NINE', 18, 42);
    }, { at: [X - 0.02, 2, 1], turn: [0, -Math.PI / 2, 0] }),
  );

  // Glass doors that part in the middle.
  const panels = [-1, 1].map((s) => {
    const leaf = new THREE.Group();
    const w = DOOR.width / 2;
    const frame = new THREE.Mesh(
      merge([
        box(0.07, DOOR.height, 0.06, C.cream, { at: [-w / 2 + 0.035, 0, 0] }),
        box(0.07, DOOR.height, 0.06, C.cream, { at: [w / 2 - 0.035, 0, 0] }),
        box(w, 0.09, 0.06, C.cream, { at: [0, DOOR.height / 2 - 0.045, 0] }),
        box(w, 0.2, 0.06, C.cream, { at: [0, -DOOR.height / 2 + 0.1, 0] }),
        box(0.05, 0.5, 0.14, C.coral, { at: [-s * (w / 2 - 0.13), 0, 0] }),
      ]),
      solid,
    );
    leaf.add(frame, glassPane(w - 0.1, DOOR.height - 0.2, {}));
    const home = new THREE.Vector3((s * w) / 2, FLOOR + DOOR.height / 2, front + 0.2);
    leaf.position.copy(home);
    shopGroup.add(leaf);
    return { mesh: leaf, slide: new THREE.Vector3(s * (w - 0.06), 0, 0), home };
  });

  // Thin arcs across the door glass.
  panels.forEach(({ mesh }, i) => {
    const s = i ? 1 : -1;
    const arcs = [0.35, 0.62, 0.89].map((r) => place(paint(new THREE.TorusGeometry(r, 0.014, 5, 22, Math.PI / 2), C.gold), { at: [(-s * DOOR.width) / 4, 0.12, 0], turn: [0, s > 0 ? 0 : Math.PI, 0] }));
    mesh.add(new THREE.Mesh(merge(arcs), solid));
  });
  const shopSign = neonText('OPEN', '700 "Barlow Condensed"', C.coral, 0.62, 1.3);
  shopSign.position.set(-2.1, 2.1, front - 0.1);
  shopGroup.add(shopSign);

  const shell = new THREE.Mesh(merge(body), solid);
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell, new THREE.Mesh(merge(lamps), glow));

  // Warm pool of light on the forecourt, painted instead of calculated.
  const pool = poster(2, 2, (g, w, h) => {
    const f = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    f.addColorStop(0, 'rgb(255,190,120)');
    f.addColorStop(0.5, 'rgb(120,74,48)');
    f.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  }, { at: [-2.5, 0.1, 5], turn: [-Math.PI / 2, 0, 0], scale: [14, 8, 1] }, 0.42);
  Object.assign(pool.material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  pool.renderOrder = 2;
  group.add(pool);

  const side = (W - DOOR.width) / 2;
  const shopBlock = (x: number, z: number, w: number, d: number) => block(SHOP_X + x, z, w, d);
  return {
    group,
    blocks: [
      shopBlock(0, -front, W, 0.4),
      shopBlock(-W / 2, 0, 0.4, D),
      shopBlock(W / 2, 0, 0.4, D),
      shopBlock(-(DOOR.width + side) / 2, front, side, 0.4),
      shopBlock((DOOR.width + side) / 2, front, side, 0.4),
      shopBlock(2.05, -3.2, 4.6, 0.75),
      shopBlock(-3.55, 0.6, 1, 3.4),
      shopBlock(0.4, 0.35, 0.9, 2.6),
      shopBlock(2.75, 0.35, 0.9, 2.6),
      shopBlock(-4, -2.8, 1.8, 0.9),
      shopBlock(4.45, 2.85, 0.45, 0.45),
      block(cx, cz, 2.5, 2.5),
      block(sx + 0.55, -0.7, 3.8, 5.5),
      block(-8.9, 1.5, 2.5, 2.5),
      block(-3.5, 3.1, 0.55, 0.55),
      ...islands.map((x) => block(x, pumpZ, 2.9, 1.1)),
    ],
    floors: [{ ...shopBlock(0, 0.1, W + 0.8, D + 0.9), lift: FLOOR }],
    roofs: [block((CANOPY.left + CANOPY.right) / 2, MID_Z, CANOPY.right - CANOPY.left, ROUND * 2)],
    doors: [{ room: 'gasStation', panels, block: shopBlock(0, front + 0.05, DOOR.width, 0.4), amount: 0 }],
  };
}
