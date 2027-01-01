import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SNACK_BAR } from '../config';
import { assortment, fillCrate, goods } from './goods';
import { labels } from './labels';
import { C } from './palette';
import { bakeRoom, block, glassPane, panel, pendant, poster, tiles, type Building, type Lamp } from './room';
import { Model, Stock, stockMaterial } from './stock';
import { bar, box, merge, neonText, paint, place, slab } from './util';

const FLOOR = 0.18;
const CEILING = 3.42;
/** The staff door is in the right-hand side wall. */
const WOOD = '#8a4b33';
const DOOR = { z: -0.9, width: 1.25, height: 2.35 };

/**
 * Snack bar in the 1950s "Googie" style: folded roof, open serving front, tall
 * sign fin. Its own front is +Z. Members order at the counter; staff go inside.
 */
export function makeSnackBar(solid: THREE.Material, glow: THREE.Material, room: THREE.Material, full: boolean): Building {
  const group = new THREE.Group();
  group.position.set(SNACK_BAR.x, 0, SNACK_BAR.z);
  group.rotation.y = SNACK_BAR.turn;
  const body: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];

  // Shell: 15 m wide, 7 m deep.
  const wall = '#86536e';
  body.push(box(19, 0.22, 13, '#8b7490', { at: [0, 0.06, 1.6] }));
  body.push(box(15, 3.5, 0.3, wall, { at: [0, 1.75, -3.45] }));
  body.push(box(0.35, 3.5, 7.1, wall, { at: [-7.4, 1.75, 0] }));
  const d0 = DOOR.z - DOOR.width / 2;
  const d1 = DOOR.z + DOOR.width / 2;
  body.push(box(0.35, 3.5, d0 + 3.55, wall, { at: [7.4, 1.75, (d0 - 3.55) / 2] }));
  body.push(box(0.35, 3.5, 3.55 - d1, wall, { at: [7.4, 1.75, (d1 + 3.55) / 2] }));
  body.push(box(0.35, 3.5 - DOOR.height - FLOOR, DOOR.width, wall, { at: [7.4, (3.5 + DOOR.height + FLOOR) / 2, DOOR.z] }));
  for (const z of [d0, d1]) body.push(box(0.46, DOOR.height + 0.1, 0.09, C.cream, { at: [7.4, FLOOR + DOOR.height / 2, z] }));
  body.push(box(0.46, 0.1, DOOR.width + 0.18, C.cream, { at: [7.4, FLOOR + DOOR.height + 0.05, DOOR.z] }));
  body.push(box(15, 0.95, 0.35, C.turquoise, { at: [0, 0.62, 3.4] }));
  body.push(box(15.3, 0.12, 0.85, C.cream, { at: [0, 1.14, 3.45] }));
  body.push(box(15, 0.3, 0.3, C.cream, { at: [0, 3.5, 3.4] }));
  for (let i = 0; i <= 4; i++) body.push(box(0.11, 2.4, 0.16, C.cream, { at: [-7.3 + (i * 14.6) / 4, 2.3, 3.42] }));
  for (let i = 0; i < 30; i++) body.push(box(0.07, 0.8, 0.04, '#2f8f8b', { at: [-7.25 + i * 0.5, 0.62, 3.59] }));

  // Folded zigzag roof with a deep overhang.
  const folds = 6;
  const wide = 18.6;
  const top: [number, number][] = [];
  const under: [number, number][] = [];
  for (let i = 0; i <= folds * 2; i++) {
    const x = -wide / 2 + (wide * i) / (folds * 2);
    const y = i % 2 ? 5.15 : 3.75;
    top.push([x, y + 0.2]);
    under.unshift([x, y]);
  }
  body.push(slab([...top, ...under], 11.4, C.cream).translate(0, 0, 0.9));
  for (let i = 0; i < folds * 2; i++) {
    const x0 = -wide / 2 + (wide * i) / (folds * 2);
    const x1 = x0 + wide / (folds * 2);
    lamps.push(bar([x0, i % 2 ? 5.26 : 3.86, 6.68], [x1, i % 2 ? 3.86 : 5.26, 6.68], 0.055, i % 4 < 2 ? C.coral : '#ff8f6a', 2.3));
  }
  for (let i = 0; i < folds; i++) {
    const x0 = -wide / 2 + (wide * i) / folds;
    for (const z of [3.4, -3.45]) body.push(slab([[x0, 3.6], [x0 + wide / folds, 3.6], [x0 + wide / folds / 2, 5.1]], 0.12, '#b65d6c').translate(0, 0, z));
  }
  for (const s of [-1, 1]) body.push(bar([s * 6.2, 0.1, 6], [s * 7.6, 4.1, 6], 0.09, C.cream, 1, 8));

  // Sign fin, neon word and the arrow that swoops to the counter.
  body.push(slab([[-1.15, 0], [1.15, 0], [0.72, 12.6], [-1.9, 13.4]], 0.5, '#4d3a66').translate(-9.6, 0, 2));
  body.push(slab([[-0.95, 0.2], [-0.72, 0.2], [-1.45, 13], [-1.7, 13.1]], 0.66, C.turquoise).translate(-9.6, 0, 2));
  const word = neonText('Snacks', '"Oleo Script"', '#ffa826', 3.6, 1.15);
  word.position.set(-9.9, 9, 2.45);
  group.add(word);
  const swoop = new THREE.CatmullRomCurve3([[-12.6, 11.3, 2.4], [-13.1, 7.6, 2.4], [-10.9, 5.6, 2.4], [-7.4, 6.1, 2.4]].map((v) => new THREE.Vector3(...(v as THREE.Vector3Tuple))));
  body.push(paint(new THREE.TubeGeometry(swoop, 40, 0.17, 8), C.coral));
  body.push(place(paint(new THREE.ConeGeometry(0.52, 1.2, 4), C.coral), { at: [-6.7, 6.3, 2.4], turn: [0, 0, -Math.PI / 2 + 0.26] }));
  for (let i = 0; i <= 17; i++) {
    const p = swoop.getPointAt(i / 17);
    lamps.push(place(paint(new THREE.IcosahedronGeometry(0.1, 1), C.gold, 2.5), { at: [p.x, p.y, p.z + 0.2] }));
  }
  for (let i = 0; i < 9; i++) {
    const d = new THREE.Vector3(Math.sin(i * 2.1) * 1.1, Math.cos(i * 1.3), Math.sin(i * 3.7)).normalize().multiplyScalar(i % 2 ? 1.25 : 0.85);
    body.push(bar([-10.3 - d.x, 14.5 - d.y, 2 - d.z], [-10.3 + d.x, 14.5 + d.y, 2 + d.z], 0.03, C.cream, 1, 5));
    for (const s of [-1, 1]) lamps.push(place(paint(new THREE.IcosahedronGeometry(0.085, 1), '#ffe0b0', 2.4), { at: [-10.3 + d.x * s, 14.5 + d.y * s, 2 + d.z * s] }));
  }
  body.push(bar([-10.3, 13, 2], [-10.3, 14.5, 2], 0.06, C.steelLight));

  // The stools and tables outside come from tables.ts.

  // ---- Inside ----
  const in_: THREE.BufferGeometry[] = [...tiles(14.45, 6.45, FLOOR, '#f2e3cc', '#3a8f8c')];
  const lining = '#f8dcb4';
  const tall = CEILING - FLOOR;
  const midY = (CEILING + FLOOR) / 2;
  in_.push(panel(14.45, tall, lining, { at: [0, midY, -3.27] }));
  in_.push(panel(6.5, tall, lining, { at: [-7.2, midY, 0], turn: [0, Math.PI / 2, 0] }));
  in_.push(panel(d0 + 3.25, tall, lining, { at: [7.2, midY, (d0 - 3.25) / 2], turn: [0, -Math.PI / 2, 0] }));
  in_.push(panel(3.25 - d1, tall, lining, { at: [7.2, midY, (d1 + 3.25) / 2], turn: [0, -Math.PI / 2, 0] }));
  in_.push(panel(DOOR.width, tall - DOOR.height, lining, { at: [7.2, (CEILING + FLOOR + DOOR.height) / 2, DOOR.z], turn: [0, -Math.PI / 2, 0] }));
  in_.push(panel(14.45, 6.5, '#c9705f', { at: [0, CEILING, 0], turn: [Math.PI / 2, 0, 0] }));
  in_.push(panel(14.45, 1, '#2f8f8b', { at: [0, FLOOR + 0.46, 3.2], turn: [0, Math.PI, 0] }));
  // Tiled splashback.
  for (let i = 0; i < 36; i++) for (let k = 0; k < 2; k++) in_.push(box(0.37, 0.2, 0.02, (i + k) % 2 ? '#f6ead6' : '#dd6f62', { at: [-7 + i * 0.4, 1.2 + k * 0.215, -3.25] }));

  // Back bench with cupboards.
  in_.push(box(11.4, 0.86, 0.72, '#3a9a95', { at: [0.9, FLOOR + 0.43, -2.88] }));
  in_.push(box(11.6, 0.07, 0.8, C.cream, { at: [0.9, FLOOR + 0.9, -2.86] }));
  const bench = FLOOR + 0.935;
  for (let i = 0; i < 12; i++) {
    const x = -4.3 + i * 0.95;
    in_.push(box(0.86, 0.68, 0.02, '#4bb0a9', { at: [x, FLOOR + 0.44, -2.51] }));
    in_.push(box(0.2, 0.03, 0.03, C.cream, { at: [x, FLOOR + 0.68, -2.49] }));
  }

  const light: Lamp[] = [];
  for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) {
    const p = pendant(x, 2.55, 0.9, CEILING, C.coral);
    in_.push(...p.shade);
    lamps.push(p.bulb);
    light.push({ at: [x, 2.45, 0.9], color: '#ffcf95', power: 0.74 });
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
  in_.push(box(13.6, 0.05, 0.42, '#e9d5b8', { at: [0, FLOOR + 0.62, 2.98] }));
  for (let i = 0; i < 22; i++) {
    const x = -6.3 + i * 0.6;
    const kind = i % 4;
    if (kind === 3) stock.shelf([x, FLOOR + 0.645, 2.8], Math.PI, 0.5, on.pouches.slice(i % 5), 2);
    else for (const s of [-1, 1]) stock.add(kind === 1 ? g.cups : g.stack, { at: [x + s * 0.11, FLOOR + 0.645, 2.92], scale: 1.15 });
  }

  // Shelves on the back wall: sweets by the jar, and a row of sodas above them.
  for (const [r, y] of [1.95, 2.42].entries()) {
    in_.push(box(5.7, 0.04, 0.32, '#8d4f45', { at: [3.5, y, -3.1] }), box(5.7, 0.05, 0.015, '#e7c27a', { at: [3.5, y, -2.935] }));
    for (const x of [1, 3.5, 6]) in_.push(box(0.035, 0.14, 0.24, '#6e3a34', { at: [x, y - 0.08, -3.12] }));
    if (r) stock.shelf([3.5, y + 0.02, -2.95], 0, 5.6, [...on.sodas.slice(0, 3), on.cereal[0], ...on.sodas.slice(3, 6), on.cereal[2], on.cereal[4]], 2, 1.1);
    else for (let i = 0; i < 28; i++) stock.add(g.sweets, { at: [0.8 + i * 0.2, y + 0.02, -3.06], turn: [0, i * 1.3, 0], cell: ['gumballs', 'jellies', 'swirls'][(i * 2 + (i % 5)) % 3], color: [C.coral, C.turquoise, C.gold, '#f6ead6'][i % 4], shade: 1.1 });
  }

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
  const hx = -0.35;
  in_.push(place(paint(new RoundedBoxGeometry(0.8, 0.14, 0.52, 2, 0.03), CHROME), { at: [hx, bench + 0.07, -2.86] }), box(0.82, 0.03, 0.34, RED, { at: [hx, bench + 0.5, -2.96] }));
  for (const dx of [-0.39, 0.39]) in_.push(bar([hx + dx, bench + 0.1, -3.08], [hx + dx, bench + 0.5, -3.08], 0.012, CHROME), bar([hx + dx, bench + 0.1, -2.64], [hx + dx, bench + 0.5, -2.8], 0.012, CHROME));
  for (let i = 0; i < 9; i++) in_.push(bar([hx - 0.37, bench + 0.15, -3.05 + i * 0.05], [hx + 0.37, bench + 0.15, -3.05 + i * 0.05], 0.014, '#f0f2f8', 1, 7));
  for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) if ((i * 5 + k) % 11) stock.add(g.sausage, { at: [hx - 0.265 + k * 0.178, bench + 0.16, -3.025 + i * 0.05], scale: 1.1, shade: 1.25 });
  lamps.push(box(0.7, 0.014, 0.05, '#ffb35a', { at: [hx, bench + 0.48, -2.9] }, 1.6));
  group.add(glassPane(0.8, 0.4, { at: [hx, bench + 0.31, -2.71], turn: [-0.37, 0, 0] }));
  const wx = 0.78;
  in_.push(place(paint(new RoundedBoxGeometry(1.24, 0.04, 0.56, 2, 0.015), CHROME), { at: [wx, bench + 0.02, -2.85] }), box(1.2, 0.05, 0.16, RED, { at: [wx, bench + 0.58, -2.95] }));
  for (const dx of [-0.56, 0.56]) in_.push(bar([wx + dx, bench, -3.1], [wx + dx, bench + 0.58, -3.1], 0.014, CHROME, 1, 7), bar([wx + dx, bench + 0.58, -3.1], [wx + dx, bench + 0.58, -2.95], 0.014, CHROME, 1, 7));
  lamps.push(box(1.08, 0.015, 0.06, '#ff9a4a', { at: [wx, bench + 0.55, -2.95] }, 1.8));
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) stock.add(g.burger, { at: [wx - 0.48 + i * 0.15, bench + 0.04, -2.72 - k * 0.17], turn: [0, i + k, 0], scale: 1.15, shade: 1.25 });
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) stock.add(g.fries, { at: [wx + 0.17 + i * 0.115, bench + 0.04, -2.7 - k * 0.14], turn: [0, (i - 1.5) * 0.15, 0], scale: 1.15, shade: 1.25 });

  // ---- Crates of fruit and vegetables, tipped towards the counter ----
  const produce: [what: string, color: string][] = [['redApples', '#3a9a5e'], ['oranges', '#c8302e'], ['bananas', '#3a9a5e'], ['tomatoes', '#e9c23a'], ['grapes', '#c8302e'], ['carrots', '#3a9a5e'], ['lemons', '#c8302e'], ['corn', '#3a9a5e']];
  produce.forEach(([what, color], i) => fillCrate(stock, g, what, color, [1.77 + i * 0.63, bench + 0.045, -2.83], [0.24, 0, 0], 1.02));
  in_.push(box(5.2, 0.16, 0.1, '#6e3a34', { at: [4, bench + 0.08, -3.1] }));

  // ---- Tall drinks fridge in the corner, with a glass door ----
  const rx = -6.35;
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
  for (let i = 0; i < 3; i++) stock.add(g.cone, { at: [0.06 + i * 0.12, counter + 0.05, front], color: ['#fff0dc', '#ff9ab8', '#7a4630'][i], scale: 1.25 });
  // Till.
  in_.push(place(paint(new RoundedBoxGeometry(0.5, 0.14, 0.44, 2, 0.03), '#4bb0a9'), { at: [5.25, counter + 0.07, 3.36] }), place(paint(new RoundedBoxGeometry(0.44, 0.17, 0.26, 2, 0.03), '#f6ead6'), { at: [5.25, counter + 0.22, 3.42] }), box(0.32, 0.15, 0.05, '#2b2a38', { at: [5.25, counter + 0.38, 3.4], turn: [0.2, 0, 0] }));
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) in_.push(box(0.045, 0.02, 0.035, k ? '#fff6e6' : C.coral, { at: [5.1 + i * 0.07, counter + 0.15, 3.18 + k * 0.045] }));
  lamps.push(box(0.24, 0.06, 0.005, '#8affc8', { at: [5.25, counter + 0.39, 3.372], turn: [0.2, 0, 0] }, 1.1));

  const menu = poster(4.4, 0.95, (g, W, H) => {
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
  }, { at: [-3, 2.93, -3.24] }, 0.95);
  const staff = poster(1.3, 0.3, (g, W, H) => {
    g.fillStyle = '#f8ead6';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#a83252';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 50px "Barlow Condensed"';
    g.letterSpacing = '5px';
    g.fillText('STAFF ONLY', W / 2, H / 2 + 3);
  }, { at: [7.6, FLOOR + DOOR.height + 0.36, DOOR.z], turn: [0, Math.PI / 2, 0] });
  group.add(menu, staff);

  const roomMesh = new THREE.Mesh(bakeRoom(in_, light, '#6a4a52', { x: 7.2, z: 3.25, y0: FLOOR, y1: CEILING }), room);
  group.add(roomMesh, stock.done(stockMaterial(sheet)));

  // Sliding staff door with a round window.
  const leaf = merge([
    box(0.07, DOOR.height, DOOR.width + 0.06, C.coral),
    place(paint(new THREE.TorusGeometry(0.24, 0.035, 8, 24), C.cream), { at: [0.03, 0.45, 0], turn: [0, Math.PI / 2, 0] }),
    place(paint(new THREE.CylinderGeometry(0.235, 0.235, 0.085, 24), '#ffd9a0'), { at: [0, 0.45, 0], turn: [0, 0, Math.PI / 2] }),
    box(0.16, 0.34, 0.05, C.cream, { at: [0, -0.1, DOOR.width / 2 - 0.16] }),
  ]);
  const doorLamp: Lamp[] = [{ at: [8.5, 3, DOOR.z], color: '#ffc98c', power: 1.5 }];
  const open = { x: 99, z: 99, y0: -9, y1: 99 };
  const home = new THREE.Vector3(7.64, FLOOR + DOOR.height / 2, DOOR.z);
  leaf.translate(home.x, home.y, home.z);
  const litLeaf = bakeRoom([leaf], doorLamp, '#4a3a58', open).translate(-home.x, -home.y, -home.z);
  const doorMesh = new THREE.Mesh(litLeaf, room);
  // The lamp also washes over the wall around the door.
  const wash = [
    panel(d0 + 3.55, 3.5, wall, { at: [7.582, 1.75, (d0 - 3.55) / 2], turn: [0, Math.PI / 2, 0] }, 0.3),
    panel(3.55 - d1, 3.5, wall, { at: [7.582, 1.75, (d1 + 3.55) / 2], turn: [0, Math.PI / 2, 0] }, 0.3),
    panel(DOOR.width, 3.5 - DOOR.height - FLOOR, wall, { at: [7.582, (3.5 + DOOR.height + FLOOR) / 2, DOOR.z], turn: [0, Math.PI / 2, 0] }, 0.3),
  ];
  group.add(new THREE.Mesh(bakeRoom(wash, doorLamp, '#3d3150', open), room));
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
    blocks: [
      block(0, -3.45, 15.1, 0.4),
      block(-7.4, 0, 0.45, 7.1),
      block(7.4, (d0 - 3.55) / 2, 0.45, d0 + 3.55),
      block(7.4, (d1 + 3.55) / 2, 0.45, 3.55 - d1),
      block(0, 3.35, 15.3, 0.9),
      block(0, 4.5, 13.4, 0.4),
      block(0.9, -2.88, 11.6, 0.8),
      block(-6.35, -2.75, 1.15, 0.85),
      block(-9.6, 2, 2.3, 0.6),
    ],
    floors: [{ ...block(0, 1.6, 19, 13), lift: FLOOR }],
    roofs: [block(0, 0.9, wide, 11.4)],
    doors: [{ room: 'snackBar', panels: [{ mesh: doorMesh, slide: new THREE.Vector3(0, 0, -DOOR.width - 0.02), home }], block: doorBlock, amount: 0 }],
  };
}
