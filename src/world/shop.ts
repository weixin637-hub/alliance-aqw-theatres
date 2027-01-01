import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { assortment, fillCrate, goods } from './goods';
import { garments } from './garments';
import { labels } from './labels';
import { C } from './palette';
import { bakeRoom, block, glassPane, panel, pendant, poster, tiles, type Block, type Lamp } from './room';
import { Model, Stock, stockMaterial } from './stock';
import { bar, box, merge, neonText, paint, place } from './util';

/** Where the two rooms of the gas station join. Measured from the middle of either room. */
export interface RoomSize { w: number; d: number; floor: number; ceiling: number; door: { x: number; width: number }; arch: { from: number; to: number; top: number } }

/** The shop inside the gas station. Nothing else uses this file, so it can change freely. */
export function makeShop({ w: W, d: D, floor: FLOOR, ceiling: CEILING, door, arch }: RoomSize, room: THREE.Material, glow: THREE.Material, full: boolean): { group: THREE.Group; blocks: Block[] } {
  const group = new THREE.Group();
  const shopLamps: THREE.BufferGeometry[] = [];
  const shop: THREE.BufferGeometry[] = [...tiles(W - 0.2, D - 0.2, FLOOR, '#f5e8d3', '#d9695f')];
  const X = W / 2 - 0.16;
  const Z = D / 2 - 0.16;
  const tall = CEILING - FLOOR;
  const midY = (CEILING + FLOOR) / 2;
  const lining = '#a9d8c8';
  shop.push(panel(X * 2, tall, lining, { at: [0, midY, -Z] }));
  shop.push(panel(Z * 2, tall, lining, { at: [-X, midY, 0], turn: [0, Math.PI / 2, 0] }));
  shop.push(panel(Z * 2, 0.08, C.coral, { at: [0.01 - X, 1.35, 0], turn: [0, Math.PI / 2, 0] }));
  // The right-hand wall has the way through to the dressing room.
  for (const [a, b] of [[-Z, arch.from], [arch.to, Z]]) {
    shop.push(panel(b - a, tall, lining, { at: [X, midY, (a + b) / 2], turn: [0, -Math.PI / 2, 0] }));
    shop.push(panel(b - a, 0.08, C.coral, { at: [X - 0.01, 1.35, (a + b) / 2], turn: [0, -Math.PI / 2, 0] }));
  }
  shop.push(panel(arch.to - arch.from, CEILING - arch.top, lining, { at: [X, (CEILING + arch.top) / 2, (arch.from + arch.to) / 2], turn: [0, -Math.PI / 2, 0] }));
  for (const [a, b] of [[-X, door.x - door.width / 2], [door.x + door.width / 2, X]]) shop.push(panel(b - a, 0.7, lining, { at: [(a + b) / 2, FLOOR + 0.35, Z - 0.02], turn: [0, Math.PI, 0] }));
  shop.push(panel(X * 2, Z * 2, '#fbe9d0', { at: [0, CEILING, 0], turn: [Math.PI / 2, 0, 0] }));

  // ---- Lamps ----
  const shopLight: Lamp[] = [];
  for (const [x, z] of [[-3, 0.6], [-0.9, 2.3], [1.6, 0.4], [3.4, 2.4], [1.7, -2.5], [-1.8, -1.8]]) {
    const p = pendant(x, 2.72, z, CEILING, z < 0 ? C.turquoise : C.coral);
    shop.push(...p.shade);
    shopLamps.push(p.bulb);
    shopLight.push({ at: [x, 2.6, z], color: '#ffdcae', power: 0.6 });
  }
  shopLight.push({ at: [2, 1.9, -3], color: '#c8f2ff', power: 0.5 }, { at: [-2.9, 2.1, -3.1], color: '#ffe0b4', power: 0.4 });

  // ---- What is for sale ----
  const sheet = labels(full ? 1 : 0.5);
  const stock = new Stock(sheet, shopLight, '#6a5560', full);
  const g = goods(full);
  const on = assortment(g);
  const EAST = Math.PI / 2;
  const METAL = '#dfe3ea';
  /** A metal shelf with a strip of price tags along its front. */
  const board = (x: number, y: number, z: number, turn: number, length: number, deep: number, color = METAL) => {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    shop.push(box(length, 0.022, deep, color, { at: [x - (s * deep) / 2, y - 0.011, z - (c * deep) / 2], turn: [0, turn, 0] }));
    for (let at = -length / 2; at < length / 2 - 0.01; at += 1.25) {
      const w = Math.min(1.25, length / 2 - at);
      const tags = new Model(1).put(new THREE.PlaneGeometry(w, 0.042), { cell: 'tags', gloss: 0.3 });
      const uv = tags.pieces[0].uv;
      for (let i = 0; i < uv.length; i += 2) uv[i] *= w / 1.25;
      stock.add(tags, { at: [x + s * 0.004 + c * (at + w / 2), y - 0.018, z + c * 0.004 - s * (at + w / 2)], turn: [0, turn, 0] });
    }
  };

  // ---- Drinks coolers along the back wall ----
  const cold = [
    [on.sodas, on.cans, on.sodas.slice(3), on.cans.slice(2), on.bigs, on.bigs.slice(4)],
    [on.sodas.slice(5), on.sodas.slice(2), on.milk, on.cans.slice(1), on.jugs, on.bigs.slice(2)],
    [on.sodas.slice(6), on.cans.slice(3), on.sodas.slice(1), on.cans.slice(4), on.bigs.slice(3), on.jugs.slice(2)],
  ];
  for (let k = 0; k < 3; k++) {
    const x = 0.55 + k * 1.5;
    shop.push(box(1.46, 2.3, 0.06, '#9fb4c0', { at: [x, FLOOR + 1.15, -4.38] }));
    for (const dx of [-0.72, 0.72]) shop.push(box(0.05, 2.3, 0.66, '#bfc6d2', { at: [x + dx, FLOOR + 1.15, -4.1] }));
    shop.push(box(1.49, 0.34, 0.7, '#2a3a52', { at: [x, FLOOR + 2.42, -4.1] }), box(1.48, 0.2, 0.7, '#3a4258', { at: [x, FLOOR + 0.1, -4.1] }));
    for (let i = 0; i < 9; i++) shop.push(box(1.2, 0.008, 0.01, '#1c2233', { at: [x, FLOOR + 0.05 + i * 0.014, -3.745] }));
    stock.card(1.44, 0.27, 'cold', { at: [x, FLOOR + 2.42, -3.745] }, 1.1);
    cold[k].forEach((row, r) => {
      const y = FLOOR + [1.84, 1.57, 1.28, 1, 0.64, 0.26][r];
      board(x, y, -3.86, 0, 1.38, 0.46, '#e6edf2');
      const turned = [...row.slice(k), ...row.slice(0, k)];
      stock.shelf([x, y, -3.86], 0, 1.36, turned, 2, 1.06);
      // Cans stand two high.
      if (row[0].model === g.can) stock.shelf([x, y + 0.121, -3.86], 0, 1.36, turned, 1, 1.06);
    });
    // Framed glass doors, with a long handle.
    for (const dx of [-0.68, 0.68]) shop.push(box(0.07, 2.02, 0.05, '#39425a', { at: [x + dx, FLOOR + 1.21, -3.76] }));
    for (const y of [0.22, 2.21]) shop.push(box(1.43, 0.06, 0.05, '#39425a', { at: [x, FLOOR + y, -3.76] }));
    shop.push(bar([x + 0.62, FLOOR + 0.85, -3.69], [x + 0.62, FLOOR + 1.6, -3.69], 0.016, '#e6e8f0', 1, 8));
    for (const y of [0.9, 1.55]) shop.push(bar([x + 0.62, FLOOR + y, -3.74], [x + 0.62, FLOOR + y, -3.69], 0.01, '#e6e8f0'));
    group.add(glassPane(1.3, 1.93, { at: [x, FLOOR + 1.215, -3.765] }));
    shopLamps.push(box(1.3, 0.03, 0.04, '#e9fbff', { at: [x, FLOOR + 2.15, -3.82] }, 0.95));
    for (const dx of [-0.655, 0.655]) shopLamps.push(box(0.018, 1.85, 0.03, '#e2f8ff', { at: [x + dx, FLOOR + 1.2, -3.83] }, 0.85));
  }
  stock.card(0.24, 0.3, 'two', { at: [2.35, FLOOR + 1.02, -3.755] }, 1.1);

  // ---- Hot food and slush along the rest of the back wall ----
  const bench = FLOOR + 0.9;
  shop.push(place(paint(new RoundedBoxGeometry(2.95, 0.86, 0.66, 2, 0.03), '#7a3a30'), { at: [-2.88, FLOOR + 0.43, -4.08] }), place(paint(new RoundedBoxGeometry(3.02, 0.05, 0.74, 2, 0.02), '#f0dfc4'), { at: [-2.88, bench - 0.022, -4.06] }));
  for (let i = 0; i < 4; i++) shop.push(box(0.68, 0.68, 0.02, '#96483a', { at: [-3.97 + i * 0.73, FLOOR + 0.45, -3.745] }), box(0.18, 0.02, 0.03, '#e7c27a', { at: [-3.97 + i * 0.73, FLOOR + 0.7, -3.73] }));
  // Coffee machine.
  shop.push(place(paint(new RoundedBoxGeometry(0.5, 0.62, 0.42, 2, 0.04), '#2b2a38'), { at: [-4.02, bench + 0.31, -4.12] }), box(0.42, 0.2, 0.05, '#14131c', { at: [-4.02, bench + 0.2, -3.92] }), box(0.44, 0.03, 0.24, '#b8bccb', { at: [-4.02, bench + 0.03, -3.9] }));
  stock.card(0.15, 0.17, 'pack4', { at: [-4.12, bench + 0.47, -3.905] }, 1.2);
  for (const dx of [-0.1, 0.08]) shop.push(bar([-4.02 + dx, bench + 0.3, -3.88], [-4.02 + dx, bench + 0.24, -3.88], 0.014, '#e6e8f0'));
  stock.add(g.cups, { at: [-4.12, bench + 0.045, -3.88], scale: 0.9 });
  for (let i = 0; i < 3; i++) shopLamps.push(box(0.03, 0.03, 0.01, ['#6affc0', C.gold, C.coral][i], { at: [-3.96 + i * 0.055, bench + 0.5, -3.905] }, 1.4));
  // Two turning tanks of slush.
  for (const [i, color] of (['#e2283e', '#2f8ae8'] as const).entries()) {
    const x = -3.55 + i * 0.27;
    shop.push(place(paint(new RoundedBoxGeometry(0.24, 0.24, 0.42, 2, 0.03), '#e6e8ef'), { at: [x, bench + 0.12, -4.1] }), place(paint(new RoundedBoxGeometry(0.24, 0.05, 0.4, 2, 0.02), '#e6e8ef'), { at: [x, bench + 0.56, -4.1] }));
    stock.add(new Model(1).put(new RoundedBoxGeometry(0.215, 0.27, 0.36, 2, 0.05), { color, top: i ? '#8ad0ff' : '#ff8a90', gloss: 1, cell: 'peel' }, [0, 0, 0]), { at: [x, bench + 0.39, -4.09], shade: 1.25 });
    shop.push(box(0.05, 0.07, 0.06, '#2b2a38', { at: [x, bench + 0.2, -3.87] }));
  }
  // Hot dogs on warm rollers under glass.
  shop.push(place(paint(new RoundedBoxGeometry(0.72, 0.14, 0.46, 2, 0.03), '#b9bdcb'), { at: [-2.55, bench + 0.07, -4.07] }), box(0.74, 0.03, 0.34, '#c8302e', { at: [-2.55, bench + 0.47, -4.13] }));
  for (const dx of [-0.35, 0.35]) shop.push(bar([-2.55 + dx, bench + 0.1, -4.26], [-2.55 + dx, bench + 0.47, -4.26], 0.012, '#e6e8f0'), bar([-2.55 + dx, bench + 0.1, -3.87], [-2.55 + dx, bench + 0.47, -3.97], 0.012, '#e6e8f0'));
  for (let i = 0; i < 8; i++) shop.push(bar([-2.88, bench + 0.15, -4.24 + i * 0.048], [-2.22, bench + 0.15, -4.24 + i * 0.048], 0.014, '#dfe2ec', 1, 7));
  for (let i = 0; i < 7; i++) for (let k = 0; k < 4; k++) if ((i * 3 + k) % 9) stock.add(g.sausage, { at: [-2.79 + k * 0.16, bench + 0.16, -4.216 + i * 0.048], shade: 1.2 });
  shopLamps.push(box(0.62, 0.014, 0.05, '#ffb35a', { at: [-2.55, bench + 0.45, -4.08] }, 1.6));
  group.add(glassPane(0.72, 0.36, { at: [-2.55, bench + 0.29, -3.92], turn: [-0.27, 0, 0] }));
  // A case of donuts and cupcakes.
  const caseAt = -1.78;
  shop.push(box(0.68, 0.025, 0.42, '#c8302e', { at: [caseAt, bench + 0.013, -4.08] }), box(0.68, 0.03, 0.42, '#c8302e', { at: [caseAt, bench + 0.6, -4.08] }), box(0.66, 0.58, 0.02, '#f6e6d0', { at: [caseAt, bench + 0.3, -4.28] }));
  for (const dx of [-0.33, 0.33]) for (const dz of [-0.2, 0.2]) shop.push(box(0.018, 0.58, 0.018, '#e7c27a', { at: [caseAt + dx, bench + 0.3, -4.08 + dz] }));
  for (let r = 0; r < 3; r++) {
    const y = bench + 0.03 + r * 0.19;
    if (r) shop.push(box(0.64, 0.012, 0.38, '#e6edf2', { at: [caseAt, y - 0.006, -4.09] }));
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) stock.add(r === 1 ? g.cupcake : g.donut, { at: [caseAt - 0.25 + i * 0.125, y, -3.95 - k * 0.115], turn: [0, i + k, 0], color: ['#ff8ab8', '#6a3420', '#fff0d8', '#8ae0d0', '#ffb84a'][(i + k * 2 + r) % 5], shade: 1.15 });
  }
  shopLamps.push(box(0.58, 0.014, 0.03, '#ffe0ac', { at: [caseAt, bench + 0.58, -3.9] }, 1.5));
  group.add(glassPane(0.66, 0.56, { at: [caseAt, bench + 0.31, -3.868] }));
  stock.card(1.9, 0.68, 'hungry', { at: [-3.05, 2.18, -4.42] }, 1);

  // ---- Pay counter on the left ----
  shop.push(place(paint(new RoundedBoxGeometry(0.85, 1, 3.2, 2, 0.08), '#3a9a95'), { at: [-3.2, FLOOR + 0.5, 0.6] }), box(1, 0.07, 3.4, C.cream, { at: [-3.2, FLOOR + 1.03, 0.6] }));
  const top = FLOOR + 1.065;
  // Two rows of candy for the people waiting in line.
  for (const y of [0.24, 0.6]) {
    board(-2.6, FLOOR + y, 0.6, EAST, 3.1, 0.18, '#f3ece0');
    stock.shelf([-2.6, FLOOR + y, 0.6], EAST, 3.06, y > 0.5 ? on.bars : on.bars.slice(3), 1);
  }
  for (const z of [-0.95, 2.15]) shop.push(box(0.2, 0.72, 0.03, '#2f8f8b', { at: [-2.69, FLOOR + 0.38, z] }));
  // Till with keys, a screen and a drawer.
  shop.push(place(paint(new RoundedBoxGeometry(0.44, 0.13, 0.46, 2, 0.03), '#e9705f'), { at: [-3.25, top + 0.065, 0.2] }), place(paint(new RoundedBoxGeometry(0.26, 0.16, 0.4, 2, 0.03), '#f6ead6'), { at: [-3.18, top + 0.2, 0.2] }), box(0.05, 0.16, 0.3, '#2b2a38', { at: [-3.16, top + 0.38, 0.2], turn: [0, 0, 0.2] }));
  for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) shop.push(box(0.035, 0.018, 0.04, k === 3 ? C.coral : '#fff6e6', { at: [-3.44 + k * 0.045, top + 0.14, 0.06 + i * 0.07] }));
  shopLamps.push(box(0.005, 0.07, 0.2, '#8affc8', { at: [-3.128, top + 0.39, 0.2], turn: [0, 0, 0.2] }, 1.2));
  [1.02, 1.24, 1.46].forEach((z, i) => stock.add(g.sweets, { at: [-3.02, top, z], cell: ['gumballs', 'jellies', 'swirls'][i], color: [C.coral, C.turquoise, C.gold][i] }));
  for (let i = 0; i < 3; i++) stock.add(g.tray, { at: [-2.84, top, -0.9 + i * 0.235], turn: [0, EAST, 0], cell: `bar${[2, 6, 5][i]}`, color: ['#4ab03a', '#ff9ac8', '#d8283e'][i] });
  // Sunglasses on a small turning stand.
  shop.push(bar([-3.1, top, 1.88], [-3.1, top + 0.56, 1.88], 0.018, '#e6e8f0', 1, 8), place(paint(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 20), C.coral), { at: [-3.1, top + 0.015, 1.88] }), place(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 20), C.coral), { at: [-3.1, top + 0.57, 1.88] }));
  const stand = garments(full).shades;
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) stock.add(stand, { at: [-3.1 + Math.sin(i * 1.257) * 0.1, top + 0.09 + r * 0.15, 1.88 + Math.cos(i * 1.257) * 0.1], turn: [0, i * 1.257, 0], color: ['#c8302e', '#2b2230', '#e9b04a', '#2f8f8b', '#f3ece0'][(i + r) % 5] });

  // Full shelves behind the counter.
  const wallGoods = [on.boxes, on.tins, on.coffee.concat(on.pouches.slice(0, 2)), on.oil];
  shop.push(box(0.03, 1.9, 3.5, '#c9a184', { at: [-4.5, FLOOR + 1.55, 0.6] }));
  wallGoods.forEach((row, r) => {
    const y = FLOOR + 2.1 - r * 0.42;
    board(-4.22, y, 0.6, EAST, 3.5, 0.28, '#c98a6a');
    stock.shelf([-4.22, y, 0.6], EAST, 3.46, row, 2);
    if (r === 0) stock.shelf([-4.22, y + 0.056, 0.6], EAST, 3.46, row.slice(1), 1);
    if (r === 1) stock.shelf([-4.22, y + 0.113, 0.6], EAST, 3.46, row, 1);
  });

  // ---- Two long snack shelves, with a display on the end that faces the door ----
  const sides = [
    [[on.crisps, on.pouches, on.jars, on.tins], [on.cereal, on.cereal.slice(3), on.boxes, on.bars]],
    [[on.jugs, on.cereal.slice(1), on.jars, on.soap], [on.crisps.slice(3), on.cereal.slice(4), on.coffee, on.oil]],
  ];
  [0.4, 2.75].forEach((x, n) => {
    shop.push(box(0.06, 1.42, 2.5, '#efe6d6', { at: [x, FLOOR + 0.71, 0.35] }), box(0.86, 0.13, 2.56, '#a83a34', { at: [x, FLOOR + 0.065, 0.35] }), box(0.12, 0.05, 2.54, '#a83a34', { at: [x, FLOOR + 1.44, 0.35] }));
    for (const z of [-0.9, 1.6]) shop.push(box(0.7, 1.3, 0.025, '#d8cdbd', { at: [x, FLOOR + 0.66, z] }));
    [1.13, 0.8, 0.47, 0.155].forEach((up, r) => {
      const deep = [0.25, 0.31, 0.35, 0.39][r];
      for (const s of [-1, 1]) {
        const at = x + s * (0.03 + deep);
        board(at, FLOOR + up, 0.35, s * EAST, 2.46, deep);
        const row = sides[n][s < 0 ? 0 : 1][r];
        stock.shelf([at, FLOOR + up, 0.35], s * EAST, 2.44, row, r ? 2 : 1);
        if (row[0].model === g.tin) stock.shelf([at, FLOOR + up + 0.113, 0.35], s * EAST, 2.44, row, 1);
        if (row[0].model === g.box) for (const k of [1, 2]) stock.shelf([at, FLOOR + up + 0.056 * k, 0.35], s * EAST, 2.44, row, 1);
      }
    });
    // The end: big jars and bottles, under a bright sign.
    shop.push(box(0.72, 0.13, 0.34, '#a83a34', { at: [x, FLOOR + 0.065, 1.78] }));
    [0.95, 0.55, 0.155].forEach((up, r) => {
      board(x, FLOOR + up, 1.94, 0, 0.7, 0.32);
      stock.shelf([x, FLOOR + up, 1.94], 0, 0.69, r === (n ? 1 : 0) ? on.sweets : r === 2 ? on.bigs.slice(n * 3) : n ? on.pouches : on.sodas, 2);
    });
    for (const s of [0, 1]) stock.card(0.34, 0.43, n ? 'two' : 'sodas', { at: [x, FLOOR + 1.53, 1.64 - s * 0.012], turn: [0, s * Math.PI, 0] }, 1.05);
    shop.push(box(0.35, 0.44, 0.008, '#a83a34', { at: [x, FLOOR + 1.53, 1.634] }));
  });

  // ---- Fruit and vegetables by the window ----
  const fz = 3.9;
  const fx = 2.95;
  shop.push(box(2.36, 0.5, 0.72, '#4a2a26', { at: [fx, FLOOR + 0.3, fz] }), box(2.4, 0.07, 0.78, '#2b1a1c', { at: [fx, FLOOR + 0.035, fz] }), box(2.36, 0.42, 0.3, '#4a2a26', { at: [fx, FLOOR + 0.72, fz + 0.22] }));
  for (let i = 0; i < 9; i++) shop.push(box(0.24, 0.42, 0.015, i % 2 ? '#6a3c30' : '#5e342b', { at: [fx - 1.05 + i * 0.262, FLOOR + 0.3, fz - 0.365] }));
  const green = '#2f9a5a';
  [['tomatoes', green], ['greenApples', green], ['redApples', '#c8302e'], ['potatoes', green]].forEach(([what, color], i) => fillCrate(stock, g, what, color, [fx - 0.87 + i * 0.582, FLOOR + 0.6, fz - 0.24], [-0.3, Math.PI, 0]));
  [['redPeppers', '#c8302e'], ['oranges', green], ['bananas', '#e9c23a'], ['lettuce', green]].forEach(([what, color], i) => fillCrate(stock, g, what, color, [fx - 0.87 + i * 0.582, FLOOR + 0.93, fz + 0.16], [-0.36, Math.PI, 0]));
// Melons and pineapples stand on a crate of their own at the near end.
  shop.push(box(0.5, 0.34, 0.5, '#a9744f', { at: [fx - 1.5, FLOOR + 0.17, fz + 0.08] }));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) shop.push(box(0.52, 0.06, 0.02, '#c08a5c', { at: [fx - 1.5, FLOOR + 0.05 + i * 0.085, fz + 0.08 + s * 0.255] }), box(0.02, 0.06, 0.52, '#c08a5c', { at: [fx - 1.5 + s * 0.255, FLOOR + 0.05 + i * 0.085, fz + 0.08] }));
  for (const [x, z, up] of [[-0.11, -0.1, 0], [0.12, -0.05, 0], [0, 0.12, 0], [0.01, -0.02, 0.17]]) stock.add(g.melon, { at: [fx - 1.5 + x, FLOOR + 0.45 + up, fz + 0.08 + z], turn: [x * 3, z * 9, 0] });
  for (const [x, z] of [[-0.14, 0.14], [0.16, 0.16]]) stock.add(g.pineapple, { at: [fx - 1.5 + x, FLOOR + 0.35, fz + 0.1 + z] });
  for (const dx of [-0.3, 0.3]) shop.push(bar([fx + dx, FLOOR + 0.9, fz + 0.38], [fx + dx, FLOOR + 1.62, fz + 0.38], 0.014, '#e7c27a', 1, 6));
  stock.card(0.9, 0.27, 'fresh', { at: [fx, FLOOR + 1.66, fz + 0.365], turn: [0, Math.PI, 0] }, 1.05);

  // ---- Crisps rack, gumballs, tires and oil by the other window ----
  const rx = -2.45;
  for (const dx of [-0.48, 0.48]) shop.push(bar([rx + dx, FLOOR, 4.2], [rx + dx, FLOOR + 1.3, 4.2], 0.014, '#2f5aa8', 1, 6), bar([rx + dx, FLOOR + 0.02, 4.2], [rx + dx, FLOOR + 0.02, 3.84], 0.014, '#2f5aa8', 1, 6));
  [0.98, 0.6, 0.22].forEach((up, r) => {
    board(rx, FLOOR + up, 3.96, Math.PI, 0.95, 0.24, '#2f5aa8');
    shop.push(bar([rx - 0.47, FLOOR + up + 0.07, 3.95], [rx + 0.47, FLOOR + up + 0.07, 3.95], 0.006, '#5a86d8'));
    stock.shelf([rx, FLOOR + up, 3.97], Math.PI, 0.94, on.crisps.slice(r * 2), 2, 1, 0.12);
  });
  for (let i = 0; i < 4; i++) {
    shop.push(place(paint(new THREE.TorusGeometry(0.31, 0.115, 10, 28), '#2b2430'), { at: [-3.95 + (i % 2) * 0.03, FLOOR + 0.13 + i * 0.225, 3.85], turn: [Math.PI / 2, 0, 0] }));
    for (let k = 0; k < 26; k++) shop.push(box(0.035, 0.15, 0.02, '#3b3342', { at: [-3.95 + (i % 2) * 0.03 + Math.cos(k * 0.2417) * 0.425, FLOOR + 0.13 + i * 0.225, 3.85 + Math.sin(k * 0.2417) * 0.425], turn: [0, -k * 0.2417 + Math.PI / 2, 0.35] }));
  }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) stock.add(g.flask, { at: [-3.95 + (i - (2 - r) / 2) * 0.125, FLOOR + 1.03 + r * 0.25, 3.85], turn: [0, 2.4, 0], cell: 'pack1', color: ['#e9b52e', '#b92f33', '#2f6a8a'][(i + r) % 3] });
  const gum = [-1.5, 4.08] as const;
  shop.push(place(paint(new THREE.CylinderGeometry(0.045, 0.06, 0.74, 14), '#c8302e'), { at: [gum[0], FLOOR + 0.4, gum[1]] }), place(paint(new THREE.CylinderGeometry(0.15, 0.19, 0.06, 22), '#c8302e'), { at: [gum[0], FLOOR + 0.03, gum[1]] }), place(paint(new THREE.CylinderGeometry(0.15, 0.17, 0.24, 20), '#c8302e'), { at: [gum[0], FLOOR + 0.88, gum[1]] }), box(0.11, 0.12, 0.03, '#e6e8f0', { at: [gum[0], FLOOR + 0.87, gum[1] - 0.16] }));
  stock.add(new Model(1).put(new THREE.SphereGeometry(0.19, full ? 24 : 14, full ? 16 : 10), { cell: 'gumballs', gloss: 1 }), { at: [gum[0], FLOOR + 1.16, gum[1]] });
  shop.push(place(paint(new THREE.SphereGeometry(0.12, 16, 8), '#c8302e'), { at: [gum[0], FLOOR + 1.34, gum[1]], scale: [1, 0.55, 1] }));

  // ---- Magazines under the posters ----
  for (let r = 0; r < 3; r++) {
    const y = FLOOR + 0.3 + r * 0.26;
    shop.push(box(0.1, 0.02, 1.7, '#8a4b33', { at: [X - 0.1 - (2 - r) * 0.05, y, 1.35] }), box(0.012, 0.05, 1.7, '#e7c27a', { at: [X - 0.15 - (2 - r) * 0.05, y + 0.03, 1.35] }));
    for (let i = 0; i < 8; i++) stock.card(0.18, 0.238, `mag${(i * 2 + r + Math.floor(i / 3)) % 6}`, { at: [X - 0.095 - (2 - r) * 0.05, y + 0.125, 0.62 + i * 0.208], turn: [0, -EAST, 0] });
  }
  shop.push(box(0.22, 0.9, 0.03, '#8a4b33', { at: [X - 0.11, FLOOR + 0.45, 0.49] }), box(0.22, 0.9, 0.03, '#8a4b33', { at: [X - 0.11, FLOOR + 0.45, 2.21] }));

  // Wall clock.
  shop.push(place(paint(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 28), C.coral), { at: [-1.25, 2.3, -4.4], turn: [Math.PI / 2, 0, 0] }));
  shop.push(place(paint(new THREE.CylinderGeometry(0.28, 0.28, 0.07, 28), '#fff6e6'), { at: [-1.25, 2.3, -4.39], turn: [Math.PI / 2, 0, 0] }));
  shop.push(box(0.025, 0.2, 0.01, '#2b2038', { at: [-1.25, 2.39, -4.345] }), box(0.025, 0.15, 0.01, '#2b2038', { at: [-1.3, 2.25, -4.345], turn: [0, 0, 2.3] }));

  group.add(new THREE.Mesh(bakeRoom(shop, shopLight, '#6a5560', { x: X, z: Z, y0: FLOOR, y1: CEILING }), room));
  group.add(new THREE.Mesh(merge(shopLamps), glow), stock.done(stockMaterial(sheet)));

  // Original posters.
  group.add(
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
    }, { at: [X - 0.02, 2.02, 1], turn: [0, -Math.PI / 2, 0] }),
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
    }, { at: [X - 0.02, 2, 2.9], turn: [0, -Math.PI / 2, 0] }),
  );

  // Points people to the dressing room.
  const through = neonText('OUTFITTERS  \u2192', '700 "Barlow Condensed"', C.gold, 0.62, 1.15);
  through.position.set(X - 0.06, arch.top + 0.28, (arch.from + arch.to) / 2);
  through.rotation.y = -Math.PI / 2;
  const open = neonText('OPEN', '700 "Barlow Condensed"', C.coral, 0.62, 1.3);
  open.position.set(-3, 2.1, D / 2 - 0.1);
  group.add(through, open);
  return {
    group,
    blocks: [block(2.05, -4.1, 4.6, 0.75), block(-2.88, -4.06, 3.02, 0.74), block(-3.15, 0.6, 1.1, 3.4), block(0.4, 0.52, 0.9, 2.9), block(2.75, 0.52, 0.9, 2.9), block(fx - 0.28, fz + 0.1, 2.96, 1), block(-3.95, 3.85, 0.9, 0.9), block(rx, 4.1, 1, 0.55), block(gum[0], gum[1], 0.36, 0.5), block(X - 0.1, 1.35, 0.22, 1.75)],
  };
}
