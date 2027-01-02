import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SNACK_KITCHEN } from '../../shared/layout.ts';
import { SNACK_BAR } from '../config';
import { gallery, lightFrame } from './gallery';
import { assortment, fillCrate, goods } from './goods';
import { grained, lay } from './grains';
import { makeGuitar } from './guitar';
import { makeKitchen } from './kitchen';
import { coneOf } from './ice-cream';
import { labels } from './labels';
import { C } from './palette';
import { bakeRoom, block, glassPane, panel, poster, tiles, type Building, type Lamp } from './room';
import { makeSnackTerrace, TERRACE_LAMPS } from './snack-terrace';
import { Model, Stock, stockMaterial } from './stock';
import { bar, box, merge, neonText, paint, place } from './util';

const FLOOR = 0.18;
const CEILING = 3.42;
/** The staff door is in the right-hand side wall. */
const WOOD = '#8a4b33';
const DOOR = { z: -0.9, width: 1.25, height: 2.35 };

/** The way through to the kitchen, in the back wall. */
const HATCH = { x: 0.15, w: 2.2, from: 1.34, to: 2.86 };
const WALL = 3.74;
const OAK = '#b87650';
const WALNUT = '#8c5238';
const BRASS = '#d9a650';
const open = { x: 99, z: 99, y0: -99, y1: 99 };

const GATEWAY = SNACK_KITCHEN.door;

/** What is left of the back wall between two sides and two heights, around the opening and the doorway to the kitchen. */
const around = (left: number, right: number, bottom: number, top: number): [x: number, y: number, w: number, h: number][] => {
  const [a, b] = [HATCH.x - HATCH.w / 2, HATCH.x + HATCH.w / 2];
  const piece = (x0: number, x1: number, y0: number, y1: number): [number, number, number, number] => [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0];
  return [piece(left, GATEWAY.from, bottom, top), piece(GATEWAY.from, GATEWAY.to, GATEWAY.top, top), piece(GATEWAY.to, a, bottom, top), piece(b, right, bottom, top), piece(a, b, bottom, HATCH.from), piece(a, b, HATCH.to, top)];
};

/**
 * Snack bar: a long brick building with an open front, a paneled wooden counter along all of
 * it and a lit kitchen behind. Its own front is +Z. Members order at the counter; staff go
 * inside. The terrace in front is in snack-terrace.ts, and the tall sign in guitar.ts.
 */
export function makeSnackBar(solid: THREE.Material, glow: THREE.Material, room: THREE.Material, full: boolean): Building & Pick<ReturnType<typeof makeKitchen>, 'cook' | 'cooks'> {
  const group = new THREE.Group();
  group.position.set(SNACK_BAR.x, 0, SNACK_BAR.z);
  group.rotation.y = SNACK_BAR.turn;
  const body: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const terrace = makeSnackTerrace(glow, solid, room, full);
  const sign = makeGuitar(solid, glow, full);
  sign.position.set(-10.5, 9.5, 0.9);
  sign.scale.setScalar(0.92);
  sign.rotation.set(0, 0.16, -0.14, 'YXZ');
  group.add(terrace.group, sign);
  // The sign stands on two steel legs beside the building.
  for (const k of [-1, 1]) body.push(bar([-10.3 + k * 0.62, 0, 0.5], [-10.5 + k * 0.5, 9.3, 0.5], 0.13, '#2a2430', 1, 10));
  for (const y of [1.6, 3.2, 4.8]) body.push(bar([-10.95 + y * 0.01, y, 0.5], [-9.66 - y * 0.01, y + 0.5, 0.5], 0.05, '#2a2430', 1, 6));
  body.push(box(2, 0.35, 1, '#6d5a66', { at: [-10.3, 0.1, 0.5] }));

  // ---- Walls ----
  const d0 = DOOR.z - DOOR.width / 2;
  const d1 = DOOR.z + DOOR.width / 2;
  const plaster = '#5a3b46';
  for (const [x, y, w, h] of around(-7.5, 7.5, 0, WALL)) body.push(box(w, h, 0.26, plaster, { at: [x, y, -3.44] }));
  body.push(box(0.3, WALL, 7.1, plaster, { at: [-7.4, WALL / 2, 0] }));
  body.push(box(0.3, WALL, d0 + 3.55, plaster, { at: [7.4, WALL / 2, (d0 - 3.55) / 2] }));
  body.push(box(0.3, WALL, 3.55 - d1, plaster, { at: [7.4, WALL / 2, (d1 + 3.55) / 2] }));
  body.push(box(0.3, WALL - DOOR.height - FLOOR, DOOR.width, plaster, { at: [7.4, (WALL + DOOR.height + FLOOR) / 2, DOOR.z] }));
  for (const z of [d0, d1]) body.push(box(0.46, DOOR.height + 0.1, 0.09, WALNUT, { at: [7.4, FLOOR + DOOR.height / 2, z] }));
  body.push(box(0.46, 0.1, DOOR.width + 0.18, WALNUT, { at: [7.4, FLOOR + DOOR.height + 0.05, DOOR.z] }));

  // ---- Flat roof with a raised edge, and what stands on it ----
  body.push(box(16, 0.22, 7.6, '#4c4258', { at: [0, WALL + 0.11, -0.5] }));
  for (const z of [-4.3, 3.28]) body.push(box(16.2, 0.55, 0.16, '#2a2430', { at: [0, WALL + 0.28, z] }));
  for (const x of [-8.02, 8.02]) body.push(box(0.16, 0.55, 7.7, '#2a2430', { at: [x, WALL + 0.28, -0.5] }));
  for (const [x, z] of [[-4.2, -1.6], [4.6, -2.2]]) {
    body.push(box(1.5, 0.75, 1, '#8f8896', { at: [x, WALL + 0.68, z] }), box(1.56, 0.06, 1.06, '#6d6676', { at: [x, WALL + 1.07, z] }), place(paint(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 20), '#4a4454'), { at: [x, WALL + 1.11, z] }));
    for (let i = 0; i < 6; i++) body.push(box(1.3, 0.03, 0.02, '#5a5464', { at: [x, WALL + 0.45 + i * 0.09, z + 0.51] }));
  }

  // ---- The kitchen's own walls and roof, and a chimney over its hood ----
  const K = SNACK_KITCHEN;
  const kx = (K.left + K.right) / 2;
  const kz = (K.back + K.front) / 2;
  const kTall = 3.3;
  body.push(box(K.right - K.left + 0.48, kTall, 0.2, plaster, { at: [kx, kTall / 2, K.back - 0.12] }));
  for (const x of [K.left - 0.12, K.right + 0.12]) body.push(box(0.2, kTall, K.front - K.back + 0.1, plaster, { at: [x, kTall / 2, kz - 0.05] }));
  body.push(box(K.right - K.left + 0.9, 0.2, K.front - K.back + 0.3, '#4c4258', { at: [kx, kTall, kz - 0.12] }), box(K.right - K.left + 1, 0.34, 0.14, '#2a2430', { at: [kx, kTall + 0.05, K.back - 0.36] }));
  for (const x of [K.left - 0.45, K.right + 0.45]) body.push(box(0.14, 0.34, K.front - K.back + 0.3, '#2a2430', { at: [x, kTall + 0.05, kz - 0.14] }));
  body.push(place(paint(new THREE.CylinderGeometry(0.24, 0.24, 1.6, 16), '#8f8896'), { at: [0.95, kTall + 0.8, K.back + 0.5] }), place(paint(new THREE.ConeGeometry(0.4, 0.26, 16), '#6d6676'), { at: [0.95, kTall + 1.78, K.back + 0.5] }));
  body.push(box(K.right - K.left + 0.5, 0.28, K.front - K.back + 0.4, '#35222c', { at: [kx, 0.03, kz - 0.15] }));
  const kitchen = makeKitchen(room, around, lamps, full);
  group.add(kitchen.group);

  // ---- Inside ----
  const in_: THREE.BufferGeometry[] = [...tiles(14.45, 6.45, FLOOR, '#ecd9b8', '#2f7f7d')];
  /** Everything of wood inside, which takes its grain at the end. */
  const planks: THREE.BufferGeometry[] = [];
  const lining = '#f0dcba';
  const wainscot = 1.24;
  const upper = CEILING - wainscot;
  const upperY = (CEILING + wainscot) / 2;
  for (const [x, y, w, h] of around(-7.225, 7.225, FLOOR, CEILING)) in_.push(panel(w, h, '#2c6a6b', { at: [x, y, -3.27] }, 0.4));
  /** Painted boards above dark paneling. `turn` is the way the wall faces. */
  const side = (x: number, z0: number, z1: number, turn: number, from = FLOOR) => {
    const w = z1 - z0;
    const z = (z0 + z1) / 2;
    const k = Math.sign(-x);
    if (from > wainscot) {
      in_.push(panel(w, CEILING - from, lining, { at: [x, (CEILING + from) / 2, z], turn: [0, turn, 0] }));
      return;
    }
    in_.push(panel(w, upper, lining, { at: [x, upperY, z], turn: [0, turn, 0] }));
    for (let q = z0 + 0.1; q < z1; q += 0.24) in_.push(box(0.006, upper, 0.012, '#b99b78', { at: [x + k * 0.002, upperY, q] }));
    planks.push(panel(w, wainscot - FLOOR, WALNUT, { at: [x + k * 0.01, (FLOOR + wainscot) / 2, z], turn: [0, turn, 0] }, 0.35), box(0.07, 0.06, w, OAK, { at: [x + k * 0.03, wainscot, z] }), box(0.04, 0.14, w, '#4a271f', { at: [x + k * 0.02, FLOOR + 0.07, z] }));
    const n = Math.max(1, Math.round(w / 0.8));
    for (let i = 0; i < n; i++) planks.push(box(0.03, 0.66, w / n - 0.2, OAK, { at: [x + k * 0.02, 0.74, z0 + ((i + 0.5) * w) / n] }));
  };
  side(-7.24, -3.25, 3.25, Math.PI / 2);
  side(7.24, -3.25, d0, -Math.PI / 2);
  side(7.24, d1, 3.25, -Math.PI / 2);
  side(7.24, d0, d1, -Math.PI / 2, FLOOR + DOOR.height);
  planks.push(panel(14.45, 6.5, '#a5684c', { at: [0, CEILING, 0], turn: [Math.PI / 2, 0, 0] }));
  for (const x of [-6, -3, 0, 3, 6]) planks.push(box(0.16, 0.16, 6.5, '#54301f', { at: [x, CEILING - 0.07, 0] }));
  planks.push(panel(14.45, 1, WALNUT, { at: [0, FLOOR + 0.46, 3.2], turn: [0, Math.PI, 0] }));
  // Tiled splashback.
  for (let i = 0; i < 36; i++) for (let k = 0; k < 2; k++) if ((i < 2 || i > 5) && (k === 0 || i < 15 || i > 20)) in_.push(box(0.37, 0.2, 0.02, (i + k) % 2 ? '#f6ead6' : '#dd6f62', { at: [-7 + i * 0.4, 1.2 + k * 0.215, -3.25] }));

  // Back bench with paneled cupboards.
  planks.push(box(11.4, 0.86, 0.72, WALNUT, { at: [0.9, FLOOR + 0.43, -2.88] }));
  in_.push(box(11.6, 0.07, 0.8, '#efe2cc', { at: [0.9, FLOOR + 0.9, -2.86] }), box(11.6, 0.02, 0.02, BRASS, { at: [0.9, FLOOR + 0.87, -2.455] }));
  const bench = FLOOR + 0.935;
  for (let i = 0; i < 12; i++) {
    const x = -4.3 + i * 0.95;
    planks.push(box(0.86, 0.68, 0.02, OAK, { at: [x, FLOOR + 0.44, -2.51] }), box(0.62, 0.42, 0.02, '#9c614a', { at: [x, FLOOR + 0.4, -2.497] }));
    in_.push(bar([x - 0.1, FLOOR + 0.69, -2.475], [x + 0.1, FLOOR + 0.69, -2.475], 0.011, BRASS, 1, 6));
  }

  // The way into the kitchen, framed in the same wood, with a door that stands open.
  for (const x of [GATEWAY.from, GATEWAY.to]) planks.push(box(0.09, GATEWAY.top - FLOOR, 0.42, OAK, { at: [x, (GATEWAY.top + FLOOR) / 2, -3.44] }));
  planks.push(box(GATEWAY.to - GATEWAY.from + 0.2, 0.1, 0.44, OAK, { at: [(GATEWAY.from + GATEWAY.to) / 2, GATEWAY.top - 0.02, -3.44] }));
  in_.push(box(GATEWAY.to - GATEWAY.from, 0.02, 0.36, BRASS, { at: [(GATEWAY.from + GATEWAY.to) / 2, FLOOR + 0.004, -3.44] }));

  // The wooden arch around the kitchen's opening, with a shelf for finished orders.
  const arch = new THREE.Shape([[-1.38, 0], [1.38, 0], [1.38, 1.82], [-1.38, 1.82]].map(([x, y]) => new THREE.Vector2(x, y)));
  const hole = new THREE.Path();
  hole.moveTo(-1.04, 0.1);
  hole.lineTo(1.04, 0.1);
  hole.lineTo(1.04, 1.12);
  hole.absellipse(0, 1.12, 1.04, 0.38, 0, Math.PI, false);
  hole.lineTo(-1.04, 0.1);
  arch.holes.push(hole);
  planks.push(paint(new THREE.ExtrudeGeometry(arch, { depth: 0.14, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 20 }).translate(HATCH.x, 1.26, -3.3), '#9c5f42'));
  planks.push(box(2.9, 0.06, 0.34, OAK, { at: [HATCH.x, 1.32, -3.14] }), box(2.94, 0.09, 0.26, '#54301f', { at: [HATCH.x, 3.1, -3.18] }));
  for (let i = 0; i < 9; i++) {
    const a = (Math.PI * (i + 0.5)) / 9;
    planks.push(place(paint(new THREE.BoxGeometry(0.1, 0.2, 0.05), i === 4 ? '#b0714f' : OAK), { at: [HATCH.x + Math.cos(a) * 1.15, 2.38 + Math.sin(a) * 0.49, -3.14], turn: [0, 0, a - Math.PI / 2] }));
  }
  for (const k of [-1, 1]) planks.push(box(0.15, 1.42, 0.06, OAK, { at: [HATCH.x + k * 1.2, 2, -3.13] }));
  // Order slips on a rail.
  in_.push(bar([HATCH.x - 0.85, 2.72, -3.1], [HATCH.x + 0.85, 2.72, -3.1], 0.014, '#dfe2ec', 1, 6));
  for (let i = 0; i < 7; i++) in_.push(place(paint(new THREE.PlaneGeometry(0.11, 0.17), i % 3 ? '#fff8ea' : '#ffe0a8', 1.1), { at: [HATCH.x - 0.72 + i * 0.235, 2.63, -3.085], turn: [0.08, 0, Math.sin(i * 4) * 0.08] }));
  const ready = neonText('Order up!', '"Oleo Script"', '#46e0e6', 0.42, 1.05);
  ready.position.set(HATCH.x, 3.1, -3.02);
  group.add(ready);

  const light: Lamp[] = [];
  // Lamps of colored glass, each in its own colors.
  for (const [i, x] of [-5.4, -2.7, 0, 2.7, 5.4].entries()) {
    const sides = full ? 12 : 8;
    const colors = i % 2 ? ['#ffb34a', '#e8502e', '#ffd27a'] : ['#3fae5a', '#ffc24a', '#8fd06a'];
    const ring: [r: number, y: number][] = [[0.07, 0.24], [0.17, 0.19], [0.26, 0.09], [0.3, -0.03]];
    for (let k = 0; k < 3; k++) for (let j = 0; j < sides; j++) {
      const at = (q: number, a: number): THREE.Vector3Tuple => [x + Math.cos(a) * ring[q][0], 2.55 + ring[q][1], 0.9 + Math.sin(a) * ring[q][0]];
      const [a0, a1] = [(j / sides) * Math.PI * 2, ((j + 1) / sides) * Math.PI * 2];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([at(k, a0), at(k, a1), at(k + 1, a1), at(k + 1, a0)].flat(), 3));
      g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]);
      g.computeVertexNormals();
      lamps.push(paint(g, colors[(k + (k === 1 ? j : 0)) % 3], [0.62, 0.8, 0.95][k] * (j % 2 ? 1 : 0.86)));
      in_.push(bar(at(k, a0), at(k + 1, a0), 0.005, '#1a1418', 1, 3), bar(at(k + 1, a0), at(k + 1, a1), 0.006, '#1a1418', 1, 3));
    }
    in_.push(bar([x, 2.79, 0.9], [x, CEILING, 0.9], 0.011, '#1a1418', 1, 5), place(paint(new THREE.CylinderGeometry(0.05, 0.075, 0.05, 12), BRASS), { at: [x, 2.81, 0.9] }));
    lamps.push(place(paint(new THREE.SphereGeometry(0.07, 10, 8), '#ffe2ae', 1.7), { at: [x, 2.57, 0.9] }));
    light.push({ at: [x, 2.4, 0.9], color: '#ffcf95', power: 0.7 });
  }
  light.push({ at: [0, 2.9, -1.5], color: '#ffb37a', power: 0.5 });

  // ---- Food and drinks. The counter also catches light from the bulbs outside. ----
  const sheet = labels(full ? 1 : 0.5);
  const stock = new Stock(sheet, [...light, { at: [-4.5, 2.9, 5.2], color: '#ffcf95', power: 0.6 }, { at: [0, 2.9, 5.2], color: '#ffcf95', power: 0.6 }, { at: [4.5, 2.9, 5.2], color: '#ffcf95', power: 0.6 }, { at: [1, 2.3, -1.3], color: '#ffdcae', power: 0.45 }, { at: [-4.4, 2.3, -1.3], color: '#ffdcae', power: 0.45 }], '#6a4a52', full);
  const g = goods(full);
  const on = assortment(g);
  const RED = '#cf3143';
  const CHROME = '#dfe2ec';

  // Low bench under the serving counter, stacked with buckets, cups and boxes.
  planks.push(box(11.7, 0.05, 0.42, OAK, { at: [0, FLOOR + 0.62, 2.98] }));
  for (let i = 0; i < 19; i++) {
    const x = -5.4 + i * 0.6;
    const kind = i % 4;
    if (kind === 3) stock.shelf([x, FLOOR + 0.645, 2.8], Math.PI, 0.5, on.pouches.slice(i % 5), 2);
    else for (const s of [-1, 1]) stock.add(kind === 1 ? g.cups : g.stack, { at: [x + s * 0.11, FLOOR + 0.645, 2.92], scale: 1.15 });
  }

  // Shelves on the back wall: sweets by the jar, and a row of sodas above them.
  for (const [r, y] of [1.95, 2.42].entries()) {
    planks.push(box(4.9, 0.04, 0.32, OAK, { at: [4.15, y, -3.1] }));
    in_.push(box(4.9, 0.05, 0.015, BRASS, { at: [4.15, y, -2.935] }));
    lamps.push(box(4.7, 0.012, 0.02, '#ffd9a0', { at: [4.15, y - 0.03, -2.97] }, 1.25));
    if (r) stock.shelf([4.15, y + 0.02, -2.95], 0, 4.8, [...on.sodas.slice(0, 3), on.cereal[0], ...on.sodas.slice(3, 6), on.cereal[2], on.cereal[4]], 2, 1.1);
    else for (let i = 0; i < 24; i++) stock.add(g.sweets, { at: [1.85 + i * 0.2, y + 0.02, -3.06], turn: [0, i * 1.3, 0], cell: ['gumballs', 'jellies', 'swirls'][(i * 2 + (i % 5)) % 3], color: [C.coral, C.turquoise, C.gold, '#f6ead6'][i % 4], shade: 1.1 });
  }

  // A cabinet frames the shelves, like the back of an old bar.
  for (const x of [1.66, 6.64]) planks.push(box(0.12, 1.5, 0.3, WALNUT, { at: [x, 2.3, -3.12] }), box(0.18, 0.08, 0.36, OAK, { at: [x, 1.62, -3.1] }));
  planks.push(box(5.3, 0.14, 0.34, WALNUT, { at: [4.15, 3.02, -3.1] }), box(5.44, 0.05, 0.42, OAK, { at: [4.15, 3.11, -3.08] }));
  for (let i = 0; i < 17; i++) planks.push(box(0.1, 0.06, 0.05, OAK, { at: [1.75 + i * 0.3, 2.92, -2.95] }));
  for (const y of [1.95, 2.42]) light.push({ at: [4.15, y + 0.3, -2.6], color: '#ffd9a0', power: 0.22 });

  // ---- Popcorn machine ----
  const px = -3.6;
  const pz = -2.86;
  in_.push(place(paint(new RoundedBoxGeometry(1.1, 0.3, 0.64, 2, 0.04), RED), { at: [px, bench + 0.15, pz] }), box(1.02, 0.03, 0.56, '#f4d9a0', { at: [px, bench + 0.31, pz] }));
  for (const dx of [-0.5, 0.5]) for (const dz of [-0.28, 0.28]) in_.push(box(0.045, 0.78, 0.045, '#e7b24a', { at: [px + dx, bench + 0.7, pz + dz] }));
  in_.push(place(paint(new RoundedBoxGeometry(1.16, 0.22, 0.7, 2, 0.05), RED), { at: [px, bench + 1.17, pz] }), box(0.96, 0.05, 0.52, '#e7b24a', { at: [px, bench + 1.3, pz] }));
  in_.push(place(paint(new THREE.CylinderGeometry(0.17, 0.13, 0.17, 20), '#d8dbe6'), { at: [px, bench + 0.86, pz] }), bar([px, bench + 0.94, pz], [px, bench + 1.06, pz], 0.02, '#8f8ca3', 1, 8), box(0.3, 0.012, 0.2, '#b8bccb', { at: [px + 0.12, bench + 0.95, pz], turn: [0, 0, 0.3] }));
  // A heap of popcorn, with some spilling from the pot.
  const mound = new THREE.SphereGeometry(0.5, full ? 26 : 14, full ? 9 : 6, 0, Math.PI * 2, 0, Math.PI / 2);
  stock.add(new Model(1).put(mound, { cell: 'popcorn' }, [0, 0, 0], [0, 0, 0], [0.94, 0.42, 0.5]), { at: [px, bench + 0.32, pz], shade: 1.25 });
  for (let i = 0; i < (full ? 190 : 60); i++) {
    const a = i * 2.4;
    const k = Math.sqrt((i % 97) / 97);
    stock.add(g.pop, { at: [px + Math.cos(a) * k * 0.45, bench + 0.335 + Math.sqrt(1 - k * k) * 0.2, pz + Math.sin(a) * k * 0.235], turn: [a, k * 5, 0], scale: 1.5, shade: 1.25 });
  }
  for (let i = 0; i < 14; i++) stock.add(g.pop, { at: [px + 0.13 + Math.sin(i * 2) * 0.05, bench + 0.56 + i * 0.022, pz + Math.cos(i * 3) * 0.06], turn: [i, i * 2, 0], scale: 1.3, shade: 1.3 });
  lamps.push(box(0.9, 0.016, 0.06, '#ffd79a', { at: [px, bench + 1.05, pz + 0.2] }, 1.6));
  for (let i = 0; i < 9; i++) lamps.push(place(paint(new THREE.SphereGeometry(0.018, 8, 6), '#ffe0a0', 1.9), { at: [px - 0.48 + i * 0.12, bench + 1.265, pz + 0.355] }));
  const popSign = neonText('Popcorn', '"Oleo Script"', '#ffdf8a', 0.34, 1.05);
  popSign.position.set(px, bench + 1.165, pz + 0.358);
  group.add(popSign, glassPane(0.96, 0.74, { at: [px, bench + 0.69, pz + 0.3] }));
  stock.add(g.bucket, { at: [px - 0.72, bench, -2.72] });
  stock.add(g.tub, { at: [px - 0.91, bench, -2.66], turn: [0, 1, 0] });

  // ---- Soda fountain ----
  const fx = -1.95;
  in_.push(place(paint(new RoundedBoxGeometry(1.2, 0.3, 0.5, 2, 0.05), '#f6ead6'), { at: [fx, bench + 0.71, -2.93] }), box(1.1, 0.56, 0.24, '#3a9a95', { at: [fx, bench + 0.3, -3.06] }), place(paint(new RoundedBoxGeometry(1.2, 0.06, 0.58, 2, 0.02), CHROME), { at: [fx, bench + 0.03, -2.89] }));
  for (let i = 0; i < 9; i++) in_.push(box(1.06, 0.006, 0.014, '#5a5f74', { at: [fx, bench + 0.063, -2.82 + i * 0.024] }));
  for (let i = 0; i < 5; i++) {
    const x = fx - 0.46 + i * 0.23;
    // Each tap shows its own flavor.
    const tag = new Model(1).put(new THREE.PlaneGeometry(0.19, 0.17), { print: true, gloss: 0.5 });
    const uv = tag.pieces[0].uv;
    for (let k = 0; k < uv.length; k += 2) uv[k] = 0.27 + uv[k] * 0.46;
    stock.add(tag, { at: [x, bench + 0.73, -2.677], cell: `wrap${i}`, shade: 1.15 });
    in_.push(place(paint(new THREE.CylinderGeometry(0.02, 0.028, 0.1, 12), CHROME), { at: [x, bench + 0.52, -2.74] }), box(0.03, 0.09, 0.02, '#2b2a38', { at: [x, bench + 0.5, -2.705], turn: [0.2, 0, 0] }));
  }
  for (const i of [0, 2, 3]) stock.add(g.soda, { at: [fx - 0.46 + i * 0.23, bench + 0.065, -2.74], turn: [0, i, 0], scale: 1.1 });
  for (let i = 0; i < 3; i++) stock.add(i === 1 ? g.stack : g.cups, { at: [-1.2 + i * 0.13, bench, -2.8 + (i % 2) * 0.1], scale: 1.1 });

  // ---- Hot dogs on rollers, then burgers and chips under a warm lamp ----
  // They stand to the right of the kitchen's opening, and only low crates are in front of it.
  const hx = 2.06;
  in_.push(place(paint(new RoundedBoxGeometry(0.8, 0.14, 0.52, 2, 0.03), CHROME), { at: [hx, bench + 0.07, -2.86] }), box(0.82, 0.03, 0.34, RED, { at: [hx, bench + 0.5, -2.96] }));
  for (const dx of [-0.39, 0.39]) in_.push(bar([hx + dx, bench + 0.1, -3.08], [hx + dx, bench + 0.5, -3.08], 0.012, CHROME), bar([hx + dx, bench + 0.1, -2.64], [hx + dx, bench + 0.5, -2.8], 0.012, CHROME));
  for (let i = 0; i < 9; i++) in_.push(bar([hx - 0.37, bench + 0.15, -3.05 + i * 0.05], [hx + 0.37, bench + 0.15, -3.05 + i * 0.05], 0.014, '#f0f2f8', 1, 7));
  for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) if ((i * 5 + k) % 11) stock.add(g.sausage, { at: [hx - 0.265 + k * 0.178, bench + 0.16, -3.025 + i * 0.05], scale: 1.1, shade: 1.25 });
  lamps.push(box(0.7, 0.014, 0.05, '#ffb35a', { at: [hx, bench + 0.48, -2.9] }, 1.6));
  group.add(glassPane(0.8, 0.4, { at: [hx, bench + 0.31, -2.71], turn: [-0.37, 0, 0] }));
  const wx = 3.14;
  in_.push(place(paint(new RoundedBoxGeometry(1.24, 0.04, 0.56, 2, 0.015), CHROME), { at: [wx, bench + 0.02, -2.85] }), box(1.2, 0.05, 0.16, RED, { at: [wx, bench + 0.58, -2.95] }));
  for (const dx of [-0.56, 0.56]) in_.push(bar([wx + dx, bench, -3.1], [wx + dx, bench + 0.58, -3.1], 0.014, CHROME, 1, 7), bar([wx + dx, bench + 0.58, -3.1], [wx + dx, bench + 0.58, -2.95], 0.014, CHROME, 1, 7));
  lamps.push(box(1.08, 0.015, 0.06, '#ff9a4a', { at: [wx, bench + 0.55, -2.95] }, 1.8));
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) stock.add(g.burger, { at: [wx - 0.48 + i * 0.15, bench + 0.04, -2.72 - k * 0.17], turn: [0, i + k, 0], scale: 1.15, shade: 1.25 });
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) stock.add(g.fries, { at: [wx + 0.17 + i * 0.115, bench + 0.04, -2.7 - k * 0.14], turn: [0, (i - 1.5) * 0.15, 0], scale: 1.15, shade: 1.25 });

  // ---- Crates of fruit and vegetables, tipped towards the counter ----
  const produce: [what: string, color: string][] = [['redApples', '#3a9a5e'], ['oranges', '#c8302e'], ['bananas', '#3a9a5e'], ['tomatoes', '#e9c23a'], ['grapes', '#c8302e'], ['carrots', '#3a9a5e'], ['lemons', '#c8302e'], ['corn', '#3a9a5e']];
  produce.forEach(([what, color], i) => fillCrate(stock, g, what, color, [i < 4 ? -0.68 + i * 0.63 : 1.58 + i * 0.63, bench + 0.045, -2.83], [0.24, 0, 0], 1.02));
  for (const x of [0.27, 5.05]) in_.push(box(2.5, 0.16, 0.1, '#6e3a34', { at: [x, bench + 0.08, -3.1] }));

  // ---- Tall drinks fridge in the corner, with a glass door ----
  const rx = -6.55;
  in_.push(box(1.15, 2.15, 0.06, '#a8bcc4', { at: [rx, FLOOR + 1.08, -3.18] }));
  for (const s of [-1, 1]) in_.push(box(0.08, 2.15, 0.85, '#e9705f', { at: [rx + s * 0.535, FLOOR + 1.08, -2.76] }), box(0.07, 1.62, 0.04, '#f6ead6', { at: [rx + s * 0.46, FLOOR + 1.03, -2.33] }));
  for (const [y, h] of [[0.11, 0.22], [2.0, 0.34]]) in_.push(place(paint(new RoundedBoxGeometry(1.17, h, 0.88, 2, 0.05), '#e9705f'), { at: [rx, FLOOR + y, -2.75] }));
  for (const y of [0.24, 1.82]) in_.push(box(0.98, 0.06, 0.04, '#f6ead6', { at: [rx, FLOOR + y, -2.33] }));
  in_.push(bar([rx + 0.42, FLOOR + 0.8, -2.27], [rx + 0.42, FLOOR + 1.45, -2.27], 0.016, CHROME, 1, 8));
  stock.card(1, 0.25, 'cold', { at: [rx, FLOOR + 2, -2.303] }, 1.2);
  [[1.5, on.sodas], [1.2, on.cans], [0.88, on.sodas.slice(3)], [0.56, on.jugs], [0.25, on.bigs.slice(1)]].forEach(([y, row]) => {
    in_.push(box(0.98, 0.014, 0.5, '#e6edf2', { at: [rx, FLOOR + (y as number) - 0.007, -2.62] }));
    stock.shelf([rx, FLOOR + (y as number), -2.38], 0, 0.96, row as typeof on.sodas, 2, 1.1);
  });
  lamps.push(box(0.9, 0.02, 0.03, '#e9fbff', { at: [rx, FLOOR + 1.79, -2.38] }, 0.95));
  group.add(glassPane(0.9, 1.55, { at: [rx, FLOOR + 1.03, -2.335] }));

  // ---- On the serving counter ----
  const counter = 1.2;
  const front = 3.5;
  /** A glass case with shelves of treats, open to the staff side. */
  const showcase = (x: number, wide: number, fill: (i: number, r: number) => [Model, string]) => {
    in_.push(box(wide, 0.03, 0.42, RED, { at: [x, counter + 0.015, front] }), box(wide, 0.03, 0.42, RED, { at: [x, counter + 0.47, front] }));
    for (const dx of [-wide / 2 + 0.012, wide / 2 - 0.012]) for (const dz of [-0.19, 0.19]) in_.push(box(0.018, 0.46, 0.018, '#e7c27a', { at: [x + dx, counter + 0.24, front + dz] }));
    in_.push(box(wide - 0.04, 0.012, 0.36, '#f0f4f8', { at: [x, counter + 0.245, front] }));
    const n = Math.floor((wide - 0.06) / 0.13);
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const [model, color] = fill(i + k * 2, r);
      stock.add(model, { at: [x + (i - (n - 1) / 2) * 0.13, counter + 0.032 + r * 0.22, front + 0.12 - k * 0.12], turn: [0, i * 0.7 + k, 0], color, shade: 1.15 });
    }
    lamps.push(box(wide - 0.1, 0.012, 0.03, '#ffe0ac', { at: [x, counter + 0.45, front + 0.16] }, 1.5));
    group.add(glassPane(wide, 0.44, { at: [x, counter + 0.245, front + 0.205] }));
  };
  const icing = ['#ff8ab8', '#6a3420', '#fff0d8', '#8ae0d0', '#ffb84a'];
  showcase(-5.6, 1.15, (i, r) => [r ? g.donut : g.cupcake, icing[i % 5]]);
  showcase(2.4, 1.15, (i, r) => [r ? g.cupcake : g.donut, icing[(i + 2) % 5]]);
  // Pretzels hanging from a small stand.
  in_.push(bar([-4.4, counter, front], [-4.4, counter + 0.5, front], 0.014, '#e7c27a', 1, 7), place(paint(new THREE.CylinderGeometry(0.13, 0.15, 0.025, 20), WOOD), { at: [-4.4, counter + 0.012, front] }));
  for (const [r, y] of [0.44, 0.27].entries()) {
    in_.push(bar([-4.58, counter + y, front], [-4.22, counter + y, front], 0.007, '#e7c27a', 1, 6));
    for (const dx of [-0.14, -0.05, 0.05, 0.14]) stock.add(g.pretzel, { at: [-4.4 + dx, counter + y - 0.045, front + (dx > 0 ? 0.01 : -0.01)], turn: [0, 0.5 + r * 0.4, 0], scale: 1.15 });
  }
  /** A red tray with somebody's order on it. */
  const order = (x: number, turn: number, things: [Model, number, number][]) => {
    in_.push(place(paint(new RoundedBoxGeometry(0.52, 0.02, 0.36, 2, 0.008), '#e14f66'), { at: [x, counter + 0.012, front], turn: [0, turn, 0] }), place(paint(new THREE.PlaneGeometry(0.42, 0.27), '#fff6e6'), { at: [x, counter + 0.0235, front], turn: [-Math.PI / 2, 0, turn] }));
    for (const [model, dx, dz] of things) stock.add(model, { at: [x + dx, counter + 0.024, front + dz], turn: [0, dx * 3, 0], scale: 1.1 });
  };
  order(-3.15, 0.1, [[g.bucket, -0.12, 0], [g.soda, 0.1, -0.05], [g.hotdog, 0.13, 0.1]]);
  order(-0.95, -0.08, [[g.burger, -0.12, 0.05], [g.fries, 0.04, 0.04], [g.soda, 0.17, -0.04]]);
  order(0.9, 0.06, [[g.tub, -0.14, -0.02], [g.tub, 0.02, 0.03], [g.soda, 0.17, -0.03]]);
  // Popcorn ready to go, sweets by the scoop, and candy by the till.
  for (const [i, x] of [-2.35, -2.12, -1.89].entries()) stock.add(i === 1 ? g.bucket : g.tub, { at: [x, counter, front + (i % 2) * 0.06], turn: [0, i, 0], scale: 1.15 });
  ['gumballs', 'swirls', 'jellies'].forEach((cell, i) => stock.add(g.sweets, { at: [4.0 + i * 0.21, counter, front], cell, color: [C.coral, C.gold, C.turquoise][i], scale: 1.1 }));
  for (let i = 0; i < 3; i++) stock.add(g.tray, { at: [5.95 + i * 0.25, counter, front + 0.06], cell: `bar${[0, 2, 6][i]}`, color: ['#3a1d8a', '#4ab03a', '#ff9ac8'][i], scale: 1.12 });
  // Ice creams in a holder.
  in_.push(box(0.4, 0.015, 0.16, CHROME, { at: [0.18, counter + 0.1, front] }));
  for (const dx of [-0.19, 0.19]) in_.push(box(0.015, 0.1, 0.16, CHROME, { at: [0.18 + dx, counter + 0.05, front] }));
  const cones = new Model(full ? 1 : 0.55);
  for (let i = 0; i < 3; i++) coneOf(cones, [0.05 + i * 0.13, counter + 0.02, front], [3, 0, 1][i]);
  stock.add(cones);
  // Till.
  in_.push(place(paint(new RoundedBoxGeometry(0.5, 0.14, 0.44, 2, 0.03), '#4bb0a9'), { at: [5.25, counter + 0.07, 3.36] }), place(paint(new RoundedBoxGeometry(0.44, 0.17, 0.26, 2, 0.03), '#f6ead6'), { at: [5.25, counter + 0.22, 3.42] }), box(0.32, 0.15, 0.05, '#2b2a38', { at: [5.25, counter + 0.38, 3.4], turn: [0.2, 0, 0] }));
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) in_.push(box(0.045, 0.02, 0.035, k ? '#fff6e6' : C.coral, { at: [5.1 + i * 0.07, counter + 0.15, 3.18 + k * 0.045] }));
  lamps.push(box(0.24, 0.06, 0.005, '#8affc8', { at: [5.25, counter + 0.39, 3.372], turn: [0.2, 0, 0] }, 1.1));

  const menu = poster(3.9, 0.9, (g, W, H) => {
    g.fillStyle = '#2b2038';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#ff8a76';
    g.lineWidth = 8;
    g.strokeRect(12, 12, W - 24, H - 24);
    g.fillStyle = '#ffdf9f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '400 66px "Oleo Script"';
    g.fillText('Tonight’s treats', W / 2, 62);
    g.font = '600 42px "Barlow Condensed"';
    g.fillStyle = '#f8ead6';
    ['POPCORN', 'CANDY', 'BURGERS', 'FRESH FRUIT'].forEach((t, i) => g.fillText(t, (W * (i + 0.5)) / 4, 145));
  }, { at: [-3.42, 2.93, -3.24] }, 0.95);
  const staff = poster(1.3, 0.3, (g, W, H) => {
    g.fillStyle = '#f8ead6';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#a83252';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 50px "Barlow Condensed"';
    g.letterSpacing = '5px';
    g.fillText('STAFF ONLY', W / 2, H / 2 + 3);
  }, { at: [7.62, FLOOR + DOOR.height + 0.36, DOOR.z], turn: [0, Math.PI / 2, 0] });
  group.add(menu, staff);

  // ---- The front: brick at both ends, a beam with tin signs, and the counter ----
  const facade: THREE.BufferGeometry[] = [];
  const brick: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const RED_BRICK = '#c9755c';
  for (const k of [-1, 1]) {
    brick.push(panel(1.45, 2.2, RED_BRICK, { at: [k * 6.68, 2.14, 3.22] }, 0.25), panel(0.3, 2.2, RED_BRICK, { at: [k * 5.96, 2.14, 3.07], turn: [0, (-k * Math.PI) / 2, 0] }, 0.25));
    planks.push(panel(1.3, 1.8, '#6d3d2f', { at: [k * 6.62, 2.1, 2.93], turn: [0, Math.PI, 0] }));
    const x = k * 6.68;
    lamps.push(...lightFrame([x, 2.17, 3.29], 1.12, 1.62, 0, '#ffdfb6', 1.9));
    metal.push(box(1.04, 1.54, 0.04, '#2a2430', { at: [x, 2.17, 3.25] }));
  }
  facade.push(box(14.9, 0.76, 0.16, '#6d3d2f', { at: [0, 3.34, 3.24] }), box(14.9, 0.1, 0.26, OAK, { at: [0, 2.97, 3.26] }));
  for (let i = 0; i < 50; i++) facade.push(box(0.27, 0.62, 0.02, i % 3 ? '#94583f' : '#a5664a', { at: [-7.3 + i * 0.298, 3.36, 3.325] }));
  for (const x of [-3.05, 0, 3.05]) metal.push(box(0.07, 1.78, 0.1, '#2a2430', { at: [x, 2.06, 3.2] }));
  const pictures: Parameters<typeof gallery>[0] = [
    { name: 'open', at: [-6.68, 2.17, 3.275], lit: 1 }, { name: 'today', at: [6.68, 2.17, 3.275], lit: 1 },
    { name: 'popped', at: [-4.5, 3.36, 3.345], lit: 1 }, { name: 'quiet', at: [-1.5, 3.36, 3.345], lit: 1 }, { name: 'cola', at: [1.5, 3.36, 3.345], lit: 1 }, { name: 'butter', at: [4.5, 3.36, 3.345], lit: 1 },
    { name: 'reel', at: [-7.17, 2.2, -1.3], turn: Math.PI / 2 }, { name: 'cactus', at: [-7.17, 2.2, 1.5], turn: Math.PI / 2 }, { name: 'rodeo', at: [-7.17, 2.2, 2.45], turn: Math.PI / 2 },
    { name: 'night', at: [7.17, 2.2, 0.55], turn: -Math.PI / 2 }, { name: 'cactus', at: [7.17, 2.2, 1.5], turn: -Math.PI / 2 }, { name: 'reel', at: [7.17, 2.2, 2.45], turn: -Math.PI / 2 },
    { name: 'bucket', at: [7.66, 1.95, 1.75], turn: Math.PI / 2, lit: 0.95 }, { name: 'bucket', at: [-7.66, 1.95, -0.4], turn: -Math.PI / 2, lit: 0.95 },
  ];
  for (const p of pictures.slice(6, 12)) in_.push(box(0.03, 1.02, 0.76, '#3a2228', { at: [p.at[0] + Math.sign(p.at[0]) * 0.035, p.at[1], p.at[2]] }), box(0.022, 0.96, 0.7, BRASS, { at: [p.at[0] + Math.sign(p.at[0]) * 0.023, p.at[1], p.at[2]] }));
  for (const k of [-1, 1]) {
    const z = k > 0 ? 1.75 : -0.4;
    metal.push(box(0.05, 1.9, 1.4, '#2a2430', { at: [k * 7.63, 1.95, z] }));
    lamps.push(...lightFrame([k * 7.68, 1.95, z], 1.44, 1.94, Math.PI / 2, '#ffdfb6', 1.9));
  }
  group.add(gallery(pictures, full));
  // A wagon wheel with bulbs on its rim.
  const wheel: THREE.Vector3Tuple = [-7.1, 2.25, 0.1];
  for (const r of [0.48, 0.42]) in_.push(place(paint(new THREE.TorusGeometry(r, 0.032, 7, 30), '#8a5240'), { at: wheel, turn: [0, Math.PI / 2, 0] }));
  in_.push(place(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 14), '#54301f'), { at: wheel, turn: [0, 0, Math.PI / 2] }));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    in_.push(bar(wheel, [wheel[0], wheel[1] + Math.cos(a) * 0.43, wheel[2] + Math.sin(a) * 0.43], 0.02, '#a0654c', 1, 6));
    lamps.push(place(paint(new THREE.SphereGeometry(0.024, 8, 6), '#ffd08a', 1.8), { at: [wheel[0] + 0.05, wheel[1] + Math.cos(a + 0.3) * 0.48, wheel[2] + Math.sin(a + 0.3) * 0.48] }));
  }
  // A red rope of light around the staff door, and bulbs along the beam.
  const rope: THREE.Vector3Tuple[] = [[7.12, FLOOR + 0.1, d0 - 0.13], [7.12, FLOOR + DOOR.height + 0.14, d0 - 0.13], [7.12, FLOOR + DOOR.height + 0.14, d1 + 0.13], [7.12, FLOOR + 0.1, d1 + 0.13]];
  for (let i = 0; i < 3; i++) lamps.push(bar(rope[i], rope[i + 1], 0.02, '#ff4a3a', 1.5, 6));
  for (let i = 0; i < 20; i++) {
    const x = -5.7 + i * 0.6;
    metal.push(bar([x, 2.94, 3.16], [x, 2.87, 3.16], 0.014, '#1a1620', 1, 5));
    lamps.push(place(paint(new THREE.SphereGeometry(0.04, 9, 7), '#ffcf90', 1.9), { at: [x, 2.83, 3.16] }));
  }

  // Counter: a thick worn top over framed panels, with a strip of light under its lip.
  const lip = (g: THREE.BufferGeometry) => {
    const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 3.5 && p.getY(i) < 1.09) {
      const k = 1 + 2.4 * Math.exp(-(1.09 - p.getY(i)) / 0.24);
      c.setXYZ(i, c.getX(i) * k, c.getY(i) * k * 0.9, c.getZ(i) * k * 0.78);
    }
    return g;
  };
  const counterTop = new RoundedBoxGeometry(15.3, 0.11, 0.9, 2, 0.035);
  facade.push(place(paint(counterTop, '#cf8a5e'), { at: [0, 1.145, 3.46] }));
  const faces: THREE.BufferGeometry[] = [panel(15, 0.93, WALNUT, { at: [0, 0.63, 3.58] }, 0.2)];
  const wide = 15 / 12;
  for (let i = 0; i < 12; i++) {
    const x = -7.5 + (i + 0.5) * wide;
    const g = (w: number, h: number, y: number, z: number, color: string, dx = 0) => faces.push(panel(w, h, color, { at: [x + dx, y, z] }, 0.12));
    g(wide - 0.3, 0.52, 0.64, 3.6, '#a8684a');
    for (const [w, h, dx, y] of [[wide - 0.16, 0.05, 0, 0.93], [wide - 0.16, 0.05, 0, 0.35], [0.05, 0.62, -wide / 2 + 0.1, 0.64], [0.05, 0.62, wide / 2 - 0.1, 0.64]]) faces.push(box(w, h, 0.035, OAK, { at: [x + dx, y, 3.6] }));
  }
  faces.push(box(15, 0.14, 0.05, '#3a1f1a', { at: [0, FLOOR + 0.07, 3.6] }));
  lamps.push(box(15, 0.014, 0.025, '#ffc98a', { at: [0, 1.078, 3.8] }, 1.7));
  metal.push(box(15.3, 0.025, 0.012, BRASS, { at: [0, 1.145, 3.912] }), bar([-7.2, FLOOR + 0.2, 3.86], [7.2, FLOOR + 0.2, 3.86], 0.024, BRASS, 1, 8));
  for (let i = 0; i < 9; i++) metal.push(bar([-7.2 + i * 1.8, FLOOR + 0.2, 3.86], [-7.2 + i * 1.8, FLOOR + 0.26, 3.58], 0.016, BRASS, 1, 6));

  // ---- Brick outside, lit by the boards on it and the lamp by the door ----
  const outside: Lamp[] = [{ at: [8.5, 3, DOOR.z], color: '#ffc98c', power: 1.2 }, { at: [8.3, 1.95, 1.75], color: '#ffd9a8', power: 0.75 }, { at: [-8.3, 1.95, -0.4], color: '#ffd9a8', power: 0.9 }, ...TERRACE_LAMPS];
  brick.push(panel(d0 + 3.58, WALL, RED_BRICK, { at: [7.575, WALL / 2, (d0 - 3.58) / 2], turn: [0, Math.PI / 2, 0] }, 0.3), panel(3.56 - d1, WALL, RED_BRICK, { at: [7.575, WALL / 2, (d1 + 3.56) / 2], turn: [0, Math.PI / 2, 0] }, 0.3), panel(DOOR.width, WALL - DOOR.height - FLOOR, RED_BRICK, { at: [7.575, (WALL + DOOR.height + FLOOR) / 2, DOOR.z], turn: [0, Math.PI / 2, 0] }, 0.3));
  brick.push(panel(7.14, WALL, RED_BRICK, { at: [-7.575, WALL / 2, 0], turn: [0, -Math.PI / 2, 0] }, 0.3));
  for (const [x0, x1] of [[-7.575, K.left - 0.2], [K.right + 0.2, 7.575]]) brick.push(panel(x1 - x0, WALL, RED_BRICK, { at: [(x0 + x1) / 2, WALL / 2, -3.585], turn: [0, Math.PI, 0] }, 0.6));
  brick.push(panel(K.right - K.left + 0.46, kTall, RED_BRICK, { at: [kx, kTall / 2, K.back - 0.226], turn: [0, Math.PI, 0] }, 0.6));
  for (const k of [-1, 1]) brick.push(panel(K.front - K.back + 0.2, kTall, RED_BRICK, { at: [k < 0 ? K.left - 0.226 : K.right + 0.226, kTall / 2, kz - 0.12], turn: [0, (k * Math.PI) / 2, 0] }, 0.5));
  for (const k of [-1, 1]) brick.push(panel(0.35, WALL, RED_BRICK, { at: [k * 7.4, WALL / 2, 3.56] }, 0.3));

  const bounds = { x: 7.2, z: 3.25, y0: FLOOR, y1: CEILING };
  const grain = bakeRoom(planks, light, '#6a4a52', bounds);
  const outer = bakeRoom([...facade, ...faces], [...TERRACE_LAMPS, { at: [0, 2.4, 5.2], color: '#ffb870', power: 0.3 }], '#5a4650', open);
  group.add(
    new THREE.Mesh(bakeRoom(in_, light, '#6a4a52', bounds), room),
    new THREE.Mesh(bakeRoom(metal, outside, '#5a4650', open), room),
    new THREE.Mesh(lay(merge([grain, lip(outer)]), 'wood'), grained('wood', full)),
    new THREE.Mesh(lay(bakeRoom(brick, outside, '#4d3a58', open), 'brick'), grained('brick', full)),
    stock.done(stockMaterial(sheet)),
  );

  // Sliding staff door with a round window.
  const leaf = merge([
    box(0.07, DOOR.height, DOOR.width + 0.06, C.coral),
    place(paint(new THREE.TorusGeometry(0.24, 0.035, 8, 24), C.cream), { at: [0.03, 0.45, 0], turn: [0, Math.PI / 2, 0] }),
    place(paint(new THREE.CylinderGeometry(0.235, 0.235, 0.085, 24), '#ffd9a0'), { at: [0, 0.45, 0], turn: [0, 0, Math.PI / 2] }),
    box(0.16, 0.34, 0.05, C.cream, { at: [0, -0.1, DOOR.width / 2 - 0.16] }),
  ]);
  const doorLamp: Lamp[] = [{ at: [8.5, 3, DOOR.z], color: '#ffc98c', power: 1.5 }];
  const home = new THREE.Vector3(7.66, FLOOR + DOOR.height / 2, DOOR.z);
  leaf.translate(home.x, home.y, home.z);
  const litLeaf = bakeRoom([leaf], doorLamp, '#4a3a58', open).translate(-home.x, -home.y, -home.z);
  const doorMesh = new THREE.Mesh(litLeaf, room);
  doorMesh.position.copy(home);
  group.add(doorMesh);
  // A lamp over the door so people can find it.
  body.push(bar([7.55, 3.25, DOOR.z], [8, 3.25, DOOR.z], 0.03, C.cream));
  lamps.push(place(paint(new THREE.SphereGeometry(0.1, 12, 8), C.gold, 2), { at: [8, 3.15, DOOR.z] }));

  const shell = new THREE.Mesh(merge(body), solid);
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell, new THREE.Mesh(merge(lamps), glow));

  const doorBlock = block(7.45, DOOR.z, 0.5, DOOR.width);
  return {
    group,
    cooks: kitchen.cooks,
    cook: kitchen.cook,
    tick: kitchen.steam,
    blocks: [
      block((-7.55 + GATEWAY.from) / 2, -3.45, GATEWAY.from + 7.55, 0.4),
      block((GATEWAY.to + 7.55) / 2, -3.45, 7.55 - GATEWAY.to, 0.4),
      block(-7.4, 0, 0.45, 7.1),
      block(7.4, (d0 - 3.55) / 2, 0.45, d0 + 3.55),
      block(7.4, (d1 + 3.55) / 2, 0.45, 3.55 - d1),
      block(0, 3.35, 15.3, 0.9),
      block(0, 4.5, 13.4, 0.4),
      block(0.9, -2.88, 11.6, 0.8),
      block(-6.6, -2.75, 1.2, 0.85),
      ...kitchen.blocks,
      block(-10.3, 0.5, 1.9, 0.9),
      ...terrace.blocks,
    ],
    floors: [...terrace.floors, { ...block(kx, kz, K.right - K.left, K.front - K.back + 0.1), lift: FLOOR }],
    roofs: [block(0, -0.5, 16.2, 7.8), block(kx, kz, K.right - K.left + 0.9, K.front - K.back + 0.4), ...terrace.roofs],
    doors: [{ room: 'snackBar', panels: [{ mesh: doorMesh, slide: new THREE.Vector3(0, 0, -DOOR.width - 0.02), home }], block: doorBlock, amount: 0 }],
  };
}
