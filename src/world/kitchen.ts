import * as THREE from 'three';
import { FLIP, pattyAt, pinAt, ROLL } from '../../shared/cooking.ts';
import { SNACK_KITCHEN } from '../../shared/layout.ts';
import { fillCrate, goods, assortment } from './goods';
import { grained, lay } from './grains';
import { labels } from './labels';
import { bakeRoom, block, panel, type Block, type Lamp } from './room';
import { makeVapor } from './steam';
import { Model, STOCK, Stock, stockMaterial, type Look } from './stock';
import { bar, box, canvasTexture, merge, noise, paint, place, rng } from './util';

/**
 * The kitchen behind the snack bar, all in steel: a range and a griddle under a long hood,
 * work tables, a sink, a cold store and a rack of supplies. Staff walk in through the doorway
 * beside the drinks fridge, and everyone else sees it through the opening above the counter.
 */
const K = SNACK_KITCHEN;
const FLOOR = 0.19;
const CEILING = 3.12;
const MID = { x: (K.left + K.right) / 2, z: (K.back + K.front) / 2 };
const open = { x: 99, z: 99, y0: -99, y1: 99 };
const PINK = '#e879b0';
const AMBIENT = '#5f586c';

const STEEL: Look = { cell: 'steel', color: '#8a8c9a', top: '#d4d6e0', gloss: 0.8 };
const DARK_STEEL: Look = { color: '#3a3b48', top: '#6a6c7c', gloss: 0.7 };
const IRON: Look = { color: '#1d1b24', top: '#34323e', gloss: 0.35 };
const WHITE: Look = { color: '#cfcad0', top: '#fbf7f2', gloss: 0.5 };
const CHINA: Look = { color: '#d9d3cf', top: '#fffdf8', gloss: 0.7 };
type V3 = THREE.Vector3Tuple;
export type Job = 'stir' | 'flip' | 'wash' | 'roll';
/** Someone who works here. A `turn` of 0 faces the stove. */
export interface Cook { job: Job; at: V3; turn: number }

/** Dough as it comes from under a pin: an uneven round, flat in the middle, with a soft thick edge. */
function slabOfDough(around: number, rings: number) {
  const pos: number[] = [0, ROLL.dough * 0.96, 0];
  const uv: number[] = [0.5, 0.5];
  const idx: number[] = [];
  for (let k = 1; k <= rings; k++) for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2;
    const t = Math.min(1, (k / rings) ** 0.72);
    const r = 1 + Math.sin(a * 2 + 0.8) * 0.06 + Math.sin(a * 3 + 2.1) * 0.05 + Math.sin(a * 5 + 0.3) * 0.025 + noise(Math.cos(a) * 2.2, Math.sin(a) * 2.2, 4) * 0.07;
    const [x, z] = [Math.cos(a) * r * 0.262 * t, Math.sin(a) * r * 0.205 * t];
    // Pressed flat where the pin has been; the rim is a little thicker and rounds off to the board.
    const rim = Math.exp(-(((t - 0.87) / 0.09) ** 2)) * 0.003;
    const y = (ROLL.dough * 0.96 + rim * (Math.abs(x) > 0.21 ? 1 : 0.2) - Math.abs(noise(x * 16, z * 16, 9)) * 0.0024) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.86) / 0.14) ** 2.4));
    pos.push(x, k === rings ? 0 : y, z);
    uv.push(0.5 + (Math.cos(a) * t) / 2.05, 0.5 + (Math.sin(a) * t) / 2.05);
    const [q, next] = [1 + (k - 1) * around + i, 1 + (k - 1) * around + ((i + 1) % around)];
    if (k === 1) idx.push(0, next, q);
    else idx.push(q - around, next - around, q, next - around, next, q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Loose flour: a fine dusting in drifts and smears, thickest round the dough, with crumbs thrown farther. */
function flour(full: boolean) {
  const k = full ? 1 : 0.5;
  return canvasTexture(980 * k, 740 * k, (g) => {
    g.scale(k, k);
    const rand = rng(404);
    for (let i = 0; i < 90; i++) {
      // Smears along the way the pin rolls.
      const a = rand() * 6.283;
      const d = 0.75 + rand() * 0.5;
      const [x, y, l] = [490 + Math.cos(a) * 285 * d, 330 + Math.sin(a) * 225 * d, 26 + rand() * 74];
      const f = g.createRadialGradient(0, 0, 0, 0, 0, l);
      f.addColorStop(0, `rgba(255,250,240,${0.1 + rand() * 0.24})`);
      f.addColorStop(1, 'rgba(255,250,240,0)');
      g.save();
      g.translate(x, y);
      g.rotate(1.35 + rand() * 0.5);
      g.scale(1, 0.3 + rand() * 0.3);
      g.fillStyle = f;
      g.fillRect(-l, -l, l * 2, l * 2);
      g.restore();
    }
    for (let i = 0; i < 7000; i++) {
      const a = rand() * 6.283;
      const d = 0.7 + Math.abs(rand() + rand() + rand() - 1.5) * 0.62;
      const [x, y] = [490 + Math.cos(a) * 300 * d, 330 + Math.sin(a) * 240 * d];
      // Patches stay bare, as if wiped by a hand.
      if (noise(x * 0.011, y * 0.014, 3) < -0.12) continue;
      g.fillStyle = `rgba(255,251,243,${0.25 + rand() * 0.6})`;
      g.beginPath();
      g.arc(x, y, rand() ** 3 * 3.4 + 0.5, 0, 7);
      g.fill();
    }
  });
}

/** `wall` gives the pieces of the wall towards the snack bar that are left around its openings. */
export function makeKitchen(room: THREE.Material, wall: (left: number, right: number, bottom: number, top: number) => [x: number, y: number, w: number, h: number][], lamps: THREE.BufferGeometry[], full: boolean) {
  const group = new THREE.Group();
  const light: Lamp[] = [
    ...[-4.3, -0.4, 3].map((x): Lamp => ({ at: [x, 2.95, -5.9], color: '#f6efff', power: 0.5 })),
    { at: [0.2, 2.15, -8.15], color: '#ffe9c8', power: 0.5 }, { at: [1.8, 2.15, -8.15], color: '#ffe9c8', power: 0.5 },
    { at: [-3, 2.5, -8], color: '#ffc6ea', power: 0.28 }, { at: [0.15, 1.95, -3.95], color: '#ffc58a', power: 0.3 },
  ];

  // ---- Floor, walls and ceiling ----
  const wide = K.right - K.left;
  const deep = K.front - K.back;
  const ground = [panel(wide, deep, '#cfc6ae', { at: [MID.x, FLOOR, MID.z], turn: [-Math.PI / 2, 0, 0] }, 0.35)];
  const glazed: THREE.BufferGeometry[] = [];
  const plaster: THREE.BufferGeometry[] = [];
  const BLUE = '#5f97c4';
  const tiled = 1.35;
  const sideWall = (x: number, turn: number) => {
    glazed.push(panel(deep, tiled - FLOOR, '#f2eee6', { at: [x, (tiled + FLOOR) / 2, MID.z], turn: [0, turn, 0] }, 0.35));
    plaster.push(panel(deep, CEILING - tiled, BLUE, { at: [x, (CEILING + tiled) / 2, MID.z], turn: [0, turn, 0] }, 0.35));
  };
  sideWall(K.left + 0.005, Math.PI / 2);
  sideWall(K.right - 0.005, -Math.PI / 2);
  glazed.push(panel(wide, tiled - FLOOR, '#f2eee6', { at: [MID.x, (tiled + FLOOR) / 2, K.back + 0.005] }, 0.35));
  plaster.push(panel(wide, CEILING - tiled, BLUE, { at: [MID.x, (CEILING + tiled) / 2, K.back + 0.005] }, 0.35));
  for (const [x, y, w, h] of wall(K.left, K.right, FLOOR, CEILING)) glazed.push(panel(w, h, '#f2eee6', { at: [x, y, K.front - 0.005], turn: [0, Math.PI, 0] }, 0.35));
  const in_: THREE.BufferGeometry[] = [panel(wide, deep, '#dcd8e2', { at: [MID.x, CEILING, MID.z], turn: [Math.PI / 2, 0, 0] }, 0.5)];
  for (const [w, x, z, turn] of [[deep, K.left + 0.02, MID.z, 1], [deep, K.right - 0.02, MID.z, 1], [wide, MID.x, K.back + 0.02, 0]] as const) in_.push(box(turn ? 0.03 : w, 0.07, turn ? w : 0.03, PINK, { at: [x, tiled, z] }), box(turn ? 0.03 : w, 0.1, turn ? w : 0.03, '#8f4a7a', { at: [x, FLOOR + 0.05, z] }));
  // Long tubes on the ceiling.
  for (const x of [-4.3, -0.4, 3]) {
    in_.push(box(1.5, 0.05, 0.22, '#e8e6ee', { at: [x, CEILING - 0.03, -5.9] }));
    for (const dz of [-0.055, 0.055]) lamps.push(bar([x - 0.7, CEILING - 0.075, -5.9 + dz], [x + 0.7, CEILING - 0.075, -5.9 + dz], 0.018, '#f8f2ff', 1.25, 7));
  }

  const sheet = labels(full ? 1 : 0.5);
  const stock = new Stock(sheet, light, AMBIENT, full);
  const g = goods(full);
  const on = assortment(g);
  const q = full ? 1 : 0.5;
  const m = new Model(q);
  const blocks: Block[] = [];
  const top = FLOOR + 0.9;

  /** A steel table with shelves below it. */
  const table = (x: number, z: number, w: number, d: number, shelves: number[]) => {
    m.box(w, 0.04, d, STEEL, [x, top - 0.02, z]).box(w, 0.05, 0.02, STEEL, [x, top - 0.06, z + d / 2 - 0.01]);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) m.box(0.045, 0.88, 0.045, STEEL, [x + dx * (w / 2 - 0.04), FLOOR + 0.44, z + dz * (d / 2 - 0.04)]);
    for (const y of shelves) m.box(w - 0.06, 0.025, d - 0.04, STEEL, [x, FLOOR + y, z]);
  };
  const pot = (at: V3, r: number, h: number, look: Look, lid = false, handle = true) => {
    m.lathe([[0, 0.004], [r * 0.94, 0], [r, 0.014], [r, h], [r + 0.008, h + 0.006], [r - 0.008, h], [r - 0.01, 0.02], [0, 0.018]], 26, look, at);
    if (handle) for (const s of [-1, 1]) m.rod([[at[0] + s * r, at[1] + h * 0.72, at[2] - 0.03], [at[0] + s * (r + 0.045), at[1] + h * 0.74, at[2]], [at[0] + s * r, at[1] + h * 0.72, at[2] + 0.03]], 0.008, DARK_STEEL, 6, 8);
    if (lid) m.lathe([[r + 0.006, h + 0.004], [r * 0.7, h + 0.03], [0.02, h + 0.045], [0.02, h + 0.07], [0, h + 0.075]], 24, STEEL, at);
  };
  const plates = (x: number, y: number, z: number, r: number, n: number, look = CHINA) => {
    for (let i = 0; i < n; i++) m.lathe([[0, 0.004], [r * 0.6, 0.002], [r, 0.014], [r * 0.99, 0.017], [r * 0.6, 0.007], [0, 0.008]], 22, look, [x, y + i * 0.012, z]);
  };
  const pan = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    m.box(w + 0.03, 0.008, d + 0.03, STEEL, [x, y + h, z]).box(w, h, d, { color: '#6d7180', top: '#b9beca', gloss: 0.7 }, [x, y + h / 2, z]);
  };

  // ---- Range, straight across from the opening: six burners over two ovens ----
  const back = K.back + 0.42;
  const rx = 0.2;
  m.box(1.5, 0.78, 0.76, WHITE, [rx, FLOOR + 0.49, back]).box(1.5, 0.1, 0.74, { color: '#2c2b36', gloss: 0.3 }, [rx, FLOOR + 0.05, back - 0.02]);
  m.box(1.52, 0.03, 0.8, STEEL, [rx, top - 0.01, back]).box(1.52, 0.15, 0.03, WHITE, [rx, top - 0.1, back + 0.395], [-0.12, 0, 0]).box(1.5, 0.22, 0.04, STEEL, [rx, top + 0.1, K.back + 0.05]);
  for (const s of [-1, 1]) {
    m.box(0.7, 0.54, 0.02, { color: '#d9d4d6', top: '#fffaf4', gloss: 0.55 }, [rx + s * 0.37, FLOOR + 0.38, back + 0.388]);
    m.box(0.34, 0.035, 0.035, IRON, [rx + s * 0.37, FLOOR + 0.59, back + 0.42]);
  }
  for (let i = 0; i < 8; i++) m.put(new THREE.CylinderGeometry(0.026, 0.03, 0.035, m.n(16, 8)), IRON, [rx - 0.63 + i * 0.18, top - 0.1, back + 0.425], [Math.PI / 2 - 0.12, 0, 0]).box(0.007, 0.03, 0.006, { color: '#fff6e0' }, [rx - 0.63 + i * 0.18, top - 0.092, back + 0.444]);
  const burners: V3[] = [];
  for (const dx of [-0.49, 0, 0.49]) for (const dz of [-0.18, 0.18]) {
    const at: V3 = [rx + dx, top + 0.012, back + dz];
    burners.push(at);
    m.lathe([[0.075, 0], [0.078, 0.014], [0.03, 0.02], [0, 0.02]], 18, IRON, at);
    for (let i = 0; i < 4; i++) m.box(0.2, 0.014, 0.014, IRON, [at[0] + Math.cos(i * 1.571) * 0.12, top + 0.045, at[2] + Math.sin(i * 1.571) * 0.085], [0, i * 1.571, 0]);
    for (const s of [-1, 1]) m.box(0.46, 0.014, 0.014, IRON, [at[0], top + 0.045, at[2] + s * 0.165]).box(0.014, 0.04, 0.34, IRON, [at[0] + s * 0.225, top + 0.03, at[2]]);
  }
  const lit = [0, 3, 4];
  for (const i of lit) for (let k = 0; k < (full ? 14 : 8); k++) {
    const a = (k / (full ? 14 : 8)) * Math.PI * 2;
    lamps.push(place(paint(new THREE.ConeGeometry(0.009, 0.034, 5), '#6fb4ff', 1.5), { at: [burners[i][0] + Math.cos(a) * 0.072, top + 0.036, burners[i][2] + Math.sin(a) * 0.072] }));
  }
  const on_ = (i: number): V3 => [burners[i][0], top + 0.052, burners[i][2]];
  pot(on_(0), 0.15, 0.2, STEEL, true);
  pot(on_(3), 0.13, 0.13, { color: '#8a1c22', top: '#d8383c', gloss: 0.7 });
  m.put(new THREE.CircleGeometry(0.118, m.n(24)), { color: '#e8842e', gloss: 0.7 }, [burners[3][0], top + 0.155, burners[3][2]], [-Math.PI / 2, 0, 0]);
  // A frying pan with three sausages.
  m.lathe([[0, 0.004], [0.115, 0], [0.145, 0.042], [0.139, 0.042], [0.11, 0.01], [0, 0.012]], 26, IRON, on_(4)).rod([[burners[4][0] + 0.13, top + 0.09, burners[4][2] + 0.03], [burners[4][0] + 0.2, top + 0.11, burners[4][2] + 0.14], [burners[4][0] + 0.25, top + 0.115, burners[4][2] + 0.24]], 0.013, IRON, 7, 6);
  for (let i = 0; i < 3; i++) stock.add(g.sausage, { at: [burners[4][0], top + 0.075, burners[4][2] - 0.045 + i * 0.045], turn: [0, 0.3, 0], scale: 1.05 });
  pot(on_(5), 0.14, 0.17, STEEL);

  // ---- Griddle with its own stand, and supper on it ----
  const gx = 1.74;
  m.box(1.42, 0.34, 0.76, DARK_STEEL, [gx, top - 0.16, back]).box(1.44, 0.035, 0.78, IRON, [gx, top + 0.02, back]);
  for (const s of [-1, 1]) m.box(0.02, 0.15, 0.76, STEEL, [gx + s * 0.72, top + 0.09, back]);
  m.box(1.44, 0.2, 0.02, STEEL, [gx, top + 0.12, K.back + 0.05]).box(1.36, 0.035, 0.05, { color: '#15141a', gloss: 0.3 }, [gx, top + 0.022, back + 0.4]);
  for (let i = 0; i < 12; i++) m.box(0.075, 0.02, 0.012, IRON, [gx - 0.6 + i * 0.11, top - 0.055, back + 0.384]);
  for (let i = 0; i < 3; i++) m.put(new THREE.CylinderGeometry(0.042, 0.046, 0.04, m.n(20, 9)), STEEL, [gx - 0.44 + i * 0.44, top - 0.2, back + 0.4], [Math.PI / 2, 0, 0]).box(0.01, 0.06, 0.012, IRON, [gx - 0.44 + i * 0.44, top - 0.2, back + 0.425]);
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) m.box(0.045, 0.58, 0.045, STEEL, [gx + dx * 0.66, FLOOR + 0.29, back + dz * 0.33]);
  m.box(1.36, 0.025, 0.72, STEEL, [gx, FLOOR + 0.2, back]);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) m.lathe([[0, 0], [0.056, 0.001], [0.06, 0.012], [0.054, 0.024], [0, 0.026]], 16, { color: '#4a2418', top: '#7a4228', gloss: 0.5 }, [gx - 0.55 + i * 0.15, top + 0.038, back - 0.12 + k * 0.16]);
  for (let i = 0; i < 2; i++) m.box(0.1, 0.006, 0.1, { color: '#ffc23a', gloss: 0.5 }, [gx - 0.4 + i * 0.15, top + 0.066, back + 0.04], [0, 0.5 + i, 0]);
  for (let i = 0; i < 6; i++) stock.add(g.sausage, { at: [gx + 0.3, top + 0.05, back - 0.16 + i * 0.055], scale: 1.1 });
  for (let i = 0; i < 2; i++) m.lathe([[0, 0], [0.065, 0.001], [0.07, 0.006], [0, 0.008]], 16, { color: '#fffaf0', gloss: 0.5 }, [gx + 0.5, top + 0.038, back - 0.12 + i * 0.18]).put(new THREE.SphereGeometry(0.022, 10, 6), { color: '#ffb52e', gloss: 0.9 }, [gx + 0.5, top + 0.047, back - 0.12 + i * 0.18], [0, 0, 0], [1, 0.55, 1]);
  for (let i = 0; i < 3; i++) pan(gx - 0.35, FLOOR + 0.213 + i * 0.07, back, 0.5, 0.06, 0.4);
  m.lathe([[0, 0], [0.1, 0], [0.12, 0.24], [0.126, 0.245]], 20, STEEL, [gx + 0.35, FLOOR + 0.213, back]);

  // ---- Hood over both, with slanted filters, lights and a duct ----
  const hx = 0.95;
  const hood = new THREE.Shape([[0, 0], [1.02, 0], [1.02, 0.12], [0.5, 0.52], [0, 0.52]].map(([a, b]) => new THREE.Vector2(a, b)));
  m.put(new THREE.ExtrudeGeometry(hood, { depth: 3.3, bevelEnabled: false }), { cell: 'steel', color: '#9a9cac', top: '#dcdee8', gloss: 0.8 }, [hx + 1.65, 2.28, K.back + 0.01], [0, -Math.PI / 2, 0]);
  for (let i = 0; i < 11; i++) for (const s of [0, 1]) m.box(0.012, 0.006, 0.36, IRON, [hx - 1.5 + i * 0.3, 2.277, K.back + 0.3 + s * 0.42]);
  m.box(3.3, 0.05, 0.03, STEEL, [hx, 2.255, K.back + 1.02]).box(0.55, 0.45, 0.5, STEEL, [hx, 2.93, K.back + 0.3]);
  for (const x of [0.2, 1.8]) lamps.push(box(0.5, 0.012, 0.12, '#ffe6c0', { at: [x, 2.27, K.back + 0.62] }, 1.5));
  // Steel behind the cooking, in sheets.
  for (let i = 0; i < 5; i++) m.put(new THREE.PlaneGeometry(1.34, 1.2, 4, 6), { cell: 'steel', color: '#8e8ea0', top: '#c8c6d8', gloss: 0.75 }, [-3.68 + i * 1.345 + 0.67, 1.68, K.back + 0.016]);

  // ---- Work tables on the left of the range ----
  table(-1.4, back, 1.58, 0.76, [0.5, 0.16]);
  table(-2.98, back, 1.5, 0.76, [0.5, 0.16]);
  m.box(0.52, 0.14, 0.36, { color: '#1c3cb0', top: '#3f6af0', gloss: 0.5 }, [-1.25, top + 0.07, back]);
  const snow = new THREE.SphereGeometry(0.24, m.n(20, 10), m.n(8, 5), 0, Math.PI * 2, 0, Math.PI / 2);
  m.put(snow, { color: '#e9ecf2', top: '#ffffff', gloss: 0.4 }, [-1.25, top + 0.13, back], [0, 0, 0], [1, 0.34, 0.68]);
  m.lathe([[0, 0.01], [0.13, 0], [0.16, 0.3], [0.168, 0.305], [0.154, 0.3], [0.13, 0.02]], 26, WHITE, [-3.35, top, back - 0.05]);
  for (let i = 0; i < 7; i++) stock.add(g.potato, { at: [-3.35 + Math.cos(i * 2.4) * 0.08, top + 0.28 + (i % 2) * 0.03, back - 0.05 + Math.sin(i * 2.4) * 0.08], turn: [i, i * 2, 0], color: '#c89a5e' });
  pot([-3.05, top, back - 0.14], 0.14, 0.3, STEEL);
  // Dough on a board, with a rolling pin.
  m.box(0.5, 0.03, 0.34, { color: '#9c6638', top: '#c98d54', gloss: 0.15 }, [-2.62, top + 0.015, back + 0.06]).put(new THREE.SphereGeometry(0.1, m.n(18, 9), 8), { color: '#e6d0a0', top: '#fff0cc', gloss: 0.1 }, [-2.7, top + 0.05, back + 0.05], [0, 0, 0], [1.1, 0.5, 0.9]);
  m.rod([[-2.5, top + 0.055, back - 0.06], [-2.42, top + 0.055, back + 0.18]], 0.026, { color: '#b97f48', top: '#dba76c', gloss: 0.3 }, 10).rod([[-2.52, top + 0.055, back - 0.12], [-2.4, top + 0.055, back + 0.24]], 0.01, { color: '#8a5a30' }, 7);
  // A cloth hangs over the edge.
  const rag = new THREE.PlaneGeometry(0.3, 0.44, 6, 9);
  const r = rag.getAttribute('position');
  for (let i = 0; i < r.count; i++) {
    const [x, v] = [r.getX(i), 0.22 - r.getY(i)];
    const over = Math.max(0, v - 0.16);
    r.setXYZ(i, x * (1 - over * 0.5) + over * 0.1, top + 0.006 - over + Math.sin(x * 26) * 0.006, back + 0.22 + Math.min(v, 0.165) + Math.sin(x * 30 + v * 8) * 0.012 * Math.min(1, over * 9));
  }
  rag.computeVertexNormals();
  m.put(rag, { color: '#c8622a', top: '#f08a42', gloss: 0.05 }, [-2.02, 0, 0]);
  for (const [x, n, rr] of [[-1.95, 12, 0.11], [-1.66, 7, 0.135], [-1.32, 14, 0.135], [-0.95, 9, 0.12]] as const) plates(x, FLOOR + 0.513, back + 0.05, rr, n, x === -0.95 ? { color: '#5a5c6c', top: '#9a9cac', gloss: 0.5 } : CHINA);
  pan(-1.72, FLOOR + 0.173, back, 0.46, 0.12, 0.32);
  fillCrate(stock, g, 'tomatoes', '#2f9a58', [-1.05, FLOOR + 0.173, back], [0, 0, 0], 1, false);
  m.box(0.52, 0.05, 0.36, { color: '#8a5630', top: '#b47a46', gloss: 0.1 }, [-3.2, FLOOR + 0.54, back + 0.06], [0, 0.1, 0]);
  pot([-2.6, FLOOR + 0.513, back], 0.13, 0.15, STEEL, true);
  fillCrate(stock, g, 'lettuce', '#2f9a58', [-3.15, FLOOR + 0.173, back], [0, 0, 0], 1, false);
  fillCrate(stock, g, 'lemons', '#2f9a58', [-3.35, FLOOR, back + 0.72], [0, 0.35, 0], 1.25, false);

  // Ladles and slices on a rail, and a shelf of pots above them.
  m.rod([[-3.5, 1.98, K.back + 0.06], [-0.8, 1.98, K.back + 0.06]], 0.01, STEEL, 6);
  for (let i = 0; i < 12; i++) {
    const x = -3.38 + i * 0.22;
    m.box(0.02, 0.13, 0.014, IRON, [x, 1.91, K.back + 0.07]).box(0.011, 0.17, 0.006, STEEL, [x, 1.78, K.back + 0.07]);
    if (i % 3 === 0) m.put(new THREE.SphereGeometry(0.042, m.n(14, 8), 7, 0, Math.PI * 2, 0, Math.PI / 2), STEEL, [x, 1.66, K.back + 0.085], [-1.3, 0, 0]);
    else if (i % 3 === 1) m.box(0.075, 0.1, 0.006, STEEL, [x, 1.65, K.back + 0.072]);
    else m.put(new THREE.TorusGeometry(0.036, 0.006, 5, m.n(16, 9)), STEEL, [x, 1.66, K.back + 0.072], [0, 0, 0], [0.8, 1.2, 1]);
  }
  m.box(2.95, 0.03, 0.34, STEEL, [-2.2, 2.3, K.back + 0.19]);
  for (const x of [-3.5, -2.2, -0.9]) m.box(0.03, 0.2, 0.3, STEEL, [x, 2.2, K.back + 0.17]);
  for (const [x, rr, h, c] of [[-3.4, 0.14, 0.2, 0], [-3.05, 0.11, 0.24, 1], [-2.72, 0.13, 0.14, 2], [-1.7, 0.15, 0.2, 0], [-1.3, 0.12, 0.16, 1]] as const) pot([x, 2.315, K.back + 0.19], rr, h, [STEEL, { color: '#8a4426', top: '#dc8350', gloss: 0.8 }, { color: '#1f7f7c', top: '#4fc4ba', gloss: 0.6 }][c] as Look, c === 0);
  plates(-2.3, 2.316, K.back + 0.19, 0.12, 9);

  // ---- Two sinks with a tall tap, on the right ----
  const sx = 3.45;
  table(sx, back, 1.9, 0.76, [0.2]);
  for (const s of [-1, 1]) m.box(0.62, 0.3, 0.5, STEEL, [sx + s * 0.38, top - 0.19, back + 0.02]).box(0.58, 0.006, 0.46, { color: '#5b6070', gloss: 0.9 }, [sx + s * 0.38, top + 0.003, back + 0.02]);
  m.rod([[sx, top, K.back + 0.12], [sx, top + 0.42, K.back + 0.12], [sx, top + 0.52, K.back + 0.22], [sx, top + 0.42, K.back + 0.36], [sx, top + 0.3, K.back + 0.37]], 0.014, STEEL, 8, 20);
  for (const s of [-1, 1]) m.rod([[sx + s * 0.02, top + 0.06, K.back + 0.13], [sx + s * 0.12, top + 0.08, K.back + 0.15]], 0.01, STEEL, 6);
  plates(sx - 0.38, top + 0.01, back, 0.13, 5);
  m.lathe([[0, 0], [0.034, 0], [0.036, 0.12], [0.016, 0.15], [0.016, 0.18], [0, 0.18]], 14, { color: '#4ab86a', top: '#9af0a8', gloss: 0.8 }, [sx + 0.78, top, back - 0.2]);
  m.lathe([[0, 0], [0.14, 0], [0.17, 0.28], [0.176, 0.285]], 22, { color: '#c23a3a', top: '#e8605a', gloss: 0.4 }, [sx - 0.3, FLOOR + 0.213, back]);

  // ---- Under the opening: the pass, with warm lamps, trays and everything for a burger ----
  const px = 0.15;
  const pz = K.front - 0.36;
  table(px, pz, 3.1, 0.64, [0.5, 0.16]);
  m.box(2.5, 0.03, 0.3, STEEL, [px, 1.32, K.front - 0.15]);
  for (const s of [-1, 1]) m.box(0.03, 0.24, 0.03, STEEL, [px + s * 1.2, 1.2, K.front - 0.27]);
  for (const s of [-1, 1]) {
    m.lathe([[0.028, 0.14], [0.05, 0.11], [0.085, 0]], 18, { color: '#b03a2c', top: '#e8604a', gloss: 0.6 }, [px + s * 0.6, 2.42, K.front - 0.34]).rod([[px + s * 0.6, 2.56, K.front - 0.34], [px + s * 0.6, CEILING, K.front - 0.34]], 0.006, IRON, 5);
    lamps.push(place(paint(new THREE.SphereGeometry(0.045, 10, 7), '#ffb566', 1.7), { at: [px + s * 0.6, 2.42, K.front - 0.34] }));
  }
  m.box(0.56, 0.02, 0.4, { color: '#4a2f2a', top: '#7a5448', gloss: 0.4 }, [px - 1.15, top + 0.01, pz]);
  for (let i = 0; i < 3; i++) stock.add(g.burger, { at: [px - 1.3 + i * 0.15, top + 0.022, pz], scale: 1.15 });
  // Six steel tubs let into the top.
  const fills = ['#4fae3a', '#e0281e', '#f3e6c0', '#ffc23a', '#7a9a2e', '#b04a8a'];
  for (let i = 0; i < 6; i++) {
    const [x, z] = [px - 0.42 + (i % 3) * 0.2, pz - 0.11 + Math.floor(i / 3) * 0.22];
    m.box(0.18, 0.012, 0.19, STEEL, [x, top + 0.004, z]).box(0.155, 0.006, 0.165, { color: '#3a3c48' }, [x, top + 0.009, z]);
    for (let k = 0; k < (full ? 12 : 6); k++) m.box(0.05, 0.007, 0.024, { color: fills[i], gloss: 0.3 }, [x + Math.cos(k * 2.4) * 0.05 * ((k % 4) / 3), top + 0.014 + k * 0.0016, z + Math.sin(k * 2.4) * 0.055 * ((k % 4) / 3)], [0, k * 1.7, 0.12]);
  }
  for (const [i, x] of [0.36, 0.52].entries()) for (let k = 0; k < 9 - i * 2; k++) m.lathe([[0, 0.004], [0.04, 0], [0.066, 0.04], [0.062, 0.04], [0.036, 0.008]], 18, { color: '#8a5a34', top: '#c08a54', gloss: 0.15 }, [px + x, top + k * 0.02, pz - 0.08]);
  for (let i = 0; i < 3; i++) plates(px + 0.82 + i * 0.27, top, pz + 0.02, 0.115, 5 - i);
  for (let i = 0; i < 2; i++) m.lathe([[0, 0], [0.027, 0], [0.029, 0.11], [0.02, 0.13], [0.01, 0.138], [0.004, 0.175], [0, 0.175]], 14, { color: ['#b81e24', '#d99a1e'][i], top: ['#e8383a', '#ffcc3a'][i], gloss: 0.5 }, [px + 0.13 + i * 0.08, top, pz + 0.16]);
  for (let i = 0; i < 5; i++) stock.add(i % 2 ? g.stack : g.cups, { at: [px - 1.25 + i * 0.16, FLOOR + 0.513, pz], scale: 1.15 });
  stock.shelf([px + 0.72, FLOOR + 0.513, pz - 0.27], Math.PI, 1.2, on.jars, 2, 1.1);
  for (let i = 0; i < 4; i++) pan(px - 1 + i * 0.66, FLOOR + 0.173, pz, 0.5, 0.13, 0.36);

  // ---- Table in the middle ----
  const [ix, iz] = [-1.15, -5.78];
  table(ix, iz, 2.2, 0.82, [0.34]);
  // A board dusted with flour and a piece of dough, rolled out by hand; the pin moves with the cook.
  const dough = ix + 0.06;
  const rolled = iz - 0.1;
  m.box(0.8, 0.03, 0.6, { color: '#9c6638', top: '#d09a60', gloss: 0.12 }, [dough, top + 0.015, iz - 0.05]);
  m.put(slabOfDough(m.n(64, 24), m.n(16, 7)), { cell: 'dough', color: '#f6e2b8', top: '#fff6e0', gloss: 0.06 }, [dough, top + 0.0302, rolled]);
  const dust = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.74).rotateX(-Math.PI / 2).translate(dough, top + 0.0312, iz - 0.05), new THREE.MeshBasicMaterial({ map: flour(full), color: '#dcd4d2', transparent: true, depthWrite: false }));
  dust.name = STOCK;
  group.add(dust);
  fillCrate(stock, g, 'mixedPeppers', '#2f9a58', [ix - 0.86, top, iz + 0.04], [0, 0.04, 0], 0.88, false);
  m.lathe([[0, 0.006], [0.1, 0], [0.19, 0.11], [0.196, 0.112], [0.184, 0.108], [0.096, 0.012]], 26, STEEL, [ix + 0.89, top, iz + 0.19]);
  for (let i = 0; i < 9; i++) stock.add(g.lettuce, { at: [ix + 0.89 + Math.cos(i * 2.4) * 0.08, top + 0.075 + (i % 2) * 0.02, iz + 0.19 + Math.sin(i * 2.4) * 0.08], turn: [i, i, 0], scale: 0.5 });
  for (let i = 0; i < 3; i++) m.box(0.6, 0.018, 0.5, { color: '#62667a', top: '#a8adbc', gloss: 0.6 }, [ix - 0.6, FLOOR + 0.362 + i * 0.028, iz]);
  pot([ix + 0.15, FLOOR + 0.353, iz], 0.19, 0.26, STEEL, true);
  m.lathe([[0, 0], [0.16, 0], [0.19, 0.24], [0.196, 0.245]], 22, STEEL, [ix + 0.75, FLOOR + 0.353, iz]);

  // ---- Cold store: two tall steel doors on the right wall ----
  const fz = -6.1;
  m.box(0.74, 2.1, 1.5, STEEL, [K.right - 0.39, FLOOR + 1.09, fz]).box(0.76, 0.2, 1.52, DARK_STEEL, [K.right - 0.39, FLOOR + 2.2, fz]);
  for (const s of [-1, 1]) m.box(0.02, 1.86, 0.72, { cell: 'steel', color: '#a0a3b2', top: '#e0e2ea', gloss: 0.85 }, [K.right - 0.77, FLOOR + 1.1, fz + s * 0.372]).rod([[K.right - 0.79, FLOOR + 0.85, fz + s * 0.07], [K.right - 0.825, FLOOR + 0.9, fz + s * 0.07], [K.right - 0.825, FLOOR + 1.45, fz + s * 0.07], [K.right - 0.79, FLOOR + 1.5, fz + s * 0.07]], 0.013, STEEL, 7, 14);
  lamps.push(box(0.008, 0.06, 0.2, '#7ff0ff', { at: [K.right - 0.775, FLOOR + 2.2, fz + 0.4] }, 1.1));

  // ---- Rack of supplies in the far left corner ----
  const [kx, kz] = [-5.1, K.back + 0.3];
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) m.box(0.04, 2.1, 0.04, STEEL, [kx + dx * 1.16, FLOOR + 1.05, kz + dz * 0.22]);
  for (const y of [0.16, 0.66, 1.16, 1.66]) m.box(2.34, 0.025, 0.46, STEEL, [kx, FLOOR + y, kz]);
  stock.shelf([kx, FLOOR + 1.673, kz + 0.2], 0, 2.24, on.cereal, 1, 1.1);
  stock.shelf([kx, FLOOR + 1.173, kz + 0.2], 0, 2.24, on.tins, 3, 1.1);
  stock.shelf([kx, FLOOR + 0.673, kz + 0.2], 0, 2.24, [...on.jugs, ...on.milk], 2, 1.1);
  fillCrate(stock, g, 'potatoes', '#2f9a58', [kx - 0.72, FLOOR + 0.173, kz], [0, 0, 0], 1, false);
  fillCrate(stock, g, 'carrots', '#2f9a58', [kx, FLOOR + 0.173, kz], [0, 0, 0], 1, false);
  fillCrate(stock, g, 'corn', '#2f9a58', [kx + 0.72, FLOOR + 0.173, kz], [0, 0, 0], 1, false);

  // ---- Back door in the left wall: painted olive, with a slit of wired glass ----
  const dz = -6.15;
  const dx = K.left + 0.02;
  m.box(0.05, 2.16, 1.02, { color: '#4f4a36', top: '#6a6448', gloss: 0.3 }, [dx, FLOOR + 1.08, dz]);
  for (const s of [-1, 1]) in_.push(box(0.09, 2.28, 0.1, PINK, { at: [dx + 0.01, FLOOR + 1.14, dz + s * 0.56] }));
  in_.push(box(0.09, 0.1, 1.22, PINK, { at: [dx + 0.01, FLOOR + 2.24, dz] }));
  m.box(0.02, 1.02, 0.17, { color: '#4a4532' }, [dx + 0.027, FLOOR + 1.5, dz + 0.22]).box(0.014, 0.94, 0.11, { color: '#6d8796', top: '#b9d4de', gloss: 1 }, [dx + 0.034, FLOOR + 1.5, dz + 0.22]);
  for (let i = 0; i < 16; i++) m.box(0.004, 0.003, 0.11, IRON, [dx + 0.043, FLOOR + 1.06 + i * 0.058, dz + 0.22]);
  for (let i = 0; i < 3; i++) m.box(0.004, 0.94, 0.003, IRON, [dx + 0.043, FLOOR + 1.5, dz + 0.19 + i * 0.03]);
  m.rod([[dx + 0.03, FLOOR + 0.9, dz + 0.4], [dx + 0.085, FLOOR + 0.94, dz + 0.4], [dx + 0.085, FLOOR + 1.16, dz + 0.4], [dx + 0.03, FLOOR + 1.2, dz + 0.4]], 0.012, STEEL, 7, 14).put(new THREE.CylinderGeometry(0.03, 0.03, 0.03, m.n(16, 8)), STEEL, [dx + 0.035, FLOOR + 1.3, dz + 0.4], [0, 0, Math.PI / 2]);

  // Sacks of potatoes and barrels of cola syrup beside it, and cases of bottles.
  const sack = (x: number, z: number, turn: number, lean: number, size: number) => {
    const geo = new THREE.SphereGeometry(1, m.n(26, 14), m.n(20, 12));
    const p = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)];
      const v = (b + 1) / 2;
      // Full at the foot, gathered towards the top, and lumpy all over.
      const k = (v > 0.82 ? 1 - (v - 0.82) * 1.9 : 1) * (1 + noise(a * 2.2, b * 2.6, c * 2.2 + x) * 0.16);
      const flat = Math.sign(a) * Math.abs(a) ** 0.72 * k;
      const thick = Math.sign(c) * Math.abs(c) ** 0.8 * k;
      uv.setXY(i, 0.5 + flat * 0.48, Math.min(0.99, Math.max(0.01, v)));
      p.setXYZ(i, flat * 0.3, Math.max(0, v ** 0.9) * 0.82 + noise(a * 5, 1, c * 5) * 0.03 * v, thick * 0.2);
    }
    geo.computeVertexNormals();
    stock.add(new Model(1).put(geo, { cell: 'sack', gloss: 0.02, color: '#b0a4a0', top: '#ffffff' }), { at: [x, FLOOR, z], turn: [lean, turn, 0], scale: size });
  };
  sack(-5.95, -7.35, Math.PI / 2 - 0.25, -0.13, 1);
  sack(-5.72, -7.62, Math.PI / 2 + 0.35, 0.08, 0.86);
  const keg = (x: number, z: number) => {
    m.lathe([[0.17, 0.02], [0.205, 0], [0.212, 0.02], [0.205, 0.09], [0.216, 0.12], [0.205, 0.15], [0.205, 0.4], [0.216, 0.43], [0.205, 0.46], [0.205, 0.55], [0.212, 0.575], [0.2, 0.58], [0.196, 0.5], [0.19, 0.49], [0.06, 0.51], [0, 0.51]], 30, STEEL, [x, FLOOR, z]);
    for (const [y, h] of [[0.22, 0.07], [0.33, 0.05]]) m.lathe([[0.2068, y], [0.2068, y + h]], 30, { color: '#d08a1c', top: '#ffbe3a', gloss: 0.5 }, [x, FLOOR, z]);
    m.lathe([[0.05, 0.5], [0.05, 0.545], [0.03, 0.555], [0.03, 0.575], [0, 0.575]], 16, STEEL, [x, FLOOR, z]);
    for (const s of [0, 1]) m.box(0.13, 0.035, 0.03, { color: '#14131a' }, [x + Math.sin(s * Math.PI + 0.6) * 0.2, FLOOR + 0.535, z + Math.cos(s * Math.PI + 0.6) * 0.2], [0, s * Math.PI + 0.6, 0]);
  };
  keg(-6.14, -5.24);
  keg(-6.14, -4.78);
  const crate = new Model(1);
  for (const [w, x, z, t] of [[0.42, 0, 0.15, 0], [0.42, 0, -0.15, Math.PI], [0.3, 0.21, 0, Math.PI / 2], [0.3, -0.21, 0, -Math.PI / 2]]) crate.put(new THREE.PlaneGeometry(w, 0.28), { cell: 'case', gloss: 0.15 }, [x, 0.14, z], [0, t, 0]);
  crate.box(0.42, 0.004, 0.3, { color: '#8f2028', top: '#b82c34', gloss: 0.2 }, [0, 0.281, 0]);
  // The cases stand in the free corner by the cold store, well away from the doorway.
  stock.add(crate, { at: [3.2, FLOOR, -3.86], turn: [0, 3.05, 0] });
  stock.add(crate, { at: [3.22, FLOOR + 0.284, -3.87], turn: [0, 3.3, 0] });
  stock.add(crate, { at: [3.72, FLOOR, -3.88], turn: [0, 3.2, 0] });
  stock.add(m);

  // ---- The cooks: where each of them works, and what they work on ----
  const spots = { stir: [rx, back + 0.6], flip: [1.72, back + 0.74], wash: [sx - 0.38, back + 0.54], roll: [dough, rolled - ROLL.far] } as const;
  const cooks: Cook[] = [
    { job: 'stir', at: [spots.stir[0], FLOOR, spots.stir[1]], turn: 0 }, { job: 'flip', at: [spots.flip[0], FLOOR, spots.flip[1]], turn: 0 },
    // The smallest of them stands on two cases of cola.
    { job: 'wash', at: [spots.wash[0], FLOOR + 0.568, spots.wash[1]], turn: 0 }, { job: 'roll', at: [spots.roll[0], FLOOR, spots.roll[1]], turn: Math.PI },
  ];
  for (let i = 0; i < 2; i++) stock.add(crate, { at: [spots.wash[0], FLOOR + i * 0.284, spots.wash[1]], turn: [0, i ? 0.05 : 0, 0] });
  // Suds in the sink, and clean plates waiting in a rack.
  const foam = new Model(q);
  for (let i = 0; i < (full ? 34 : 14); i++) foam.put(new THREE.SphereGeometry(0.03 + (i % 4) * 0.01, 9, 6), { color: '#dfeefa', top: '#ffffff', gloss: 0.6 }, [sx - 0.38 + Math.cos(i * 2.4) * 0.24 * Math.sqrt((i % 11) / 11), top - 0.015 + (i % 3) * 0.008, back + 0.02 + Math.sin(i * 2.4) * 0.18 * Math.sqrt((i % 11) / 11)]);
  for (let i = 0; i < 6; i++) foam.lathe([[0, 0.004], [0.07, 0.002], [0.115, 0.014], [0.114, 0.018], [0, 0.009]], 20, CHINA, [sx + 0.2 + i * 0.045, top + 0.12, back + 0.02], [0, 0, -1.35]);
  stock.add(foam);
  const moving = (geo: THREE.BufferGeometry, material = room) => {
    const mesh = new THREE.Mesh(geo, material);
    group.add(mesh);
    return (at: THREE.Vector3Tuple, turn: THREE.Vector3Tuple) => {
      mesh.position.set(...at);
      mesh.rotation.set(...turn);
      mesh.updateMatrix();
      mesh.matrixWorldNeedsUpdate = true;
      mesh.updateMatrixWorld();
    };
  };
  const disc = (y0: number, y1: number, radius: number, color: string) => paint(new THREE.CylinderGeometry(radius, radius * 0.96, y1 - y0, full ? 22 : 12).translate(0, (y0 + y1) / 2, 0), color);
  const patty = moving(merge([disc(-0.013, 0, 0.061, '#5a2a1a'), disc(0, 0.013, 0.061, '#8a4a2c')]));
  // Turned from one piece of wood, with rounded ends.
  const turned = new THREE.LatheGeometry([[0, -0.605], [0.014, -0.6], [0.021, -0.58], [0.019, -0.4], [0.017, -0.3], [0.014, -0.256], [0.016, -0.25], [0.034, -ROLL.half], [ROLL.r, -0.226], [ROLL.r, 0], [ROLL.r, 0.226], [0.034, ROLL.half], [0.016, 0.25], [0.014, 0.256], [0.017, 0.3], [0.019, 0.4], [0.021, 0.58], [0.014, 0.6], [0, 0.605]].map(([a, b]) => new THREE.Vector2(a, b)), full ? 26 : 14).rotateZ(-Math.PI / 2);
  const pin = moving(lay(bakeRoom([paint(turned, '#e0a462')], [{ at: [0, 1.4, 0.3], color: '#fff2e2', power: 1.1 }], '#8a8088', open), 'wood'), grained('wood', full));
  /** `phase` tells how far each cook is into a round, from 0 to 1. */
  const cook = (phase: (job: Job) => number) => {
    const p = pattyAt(phase('flip'));
    patty([spots.flip[0] - FLIP.x, FLOOR + p.y, spots.flip[1] - p.z], [p.tilt, 0, 0]);
    const z = pinAt(phase('roll'));
    pin([dough, FLOOR + ROLL.board + ROLL.dough + ROLL.r, spots.roll[1] + z], [(z - ROLL.far) / ROLL.r, 0, 0]);
  };
  const vapor = makeVapor([
    { at: [burners[3][0], top + 0.2, burners[3][2]], wide: 0.16, high: 0.75, count: 14, size: 0.2 }, { at: [burners[5][0], top + 0.24, burners[5][2]], wide: 0.18, high: 0.8, count: 9, size: 0.2 },
    { at: [gx - 0.1, top + 0.06, back], wide: 0.7, high: 0.65, count: 18, size: 0.17 }, { at: [sx - 0.38, top + 0.06, back + 0.02], wide: 0.4, high: 0.75, count: 14, size: 0.045, bubble: true },
  ], full);
  vapor.mesh.name = STOCK;
  group.add(vapor.mesh);

  group.add(
    new THREE.Mesh(lay(bakeRoom(ground, light, AMBIENT, open), 'floor'), grained('floor', full)),
    new THREE.Mesh(lay(bakeRoom(glazed, light, AMBIENT, open), 'glazed'), grained('glazed', full)),
    new THREE.Mesh(lay(bakeRoom(plaster, light, AMBIENT, open), 'plaster'), grained('plaster', full)),
    new THREE.Mesh(bakeRoom([merge(in_)], light, AMBIENT, open), room),
    stock.done(stockMaterial(sheet)),
  );

  const thick = 0.24;
  blocks.push(
    block(K.left - thick / 2, MID.z, thick, deep + 0.3), block(K.right + thick / 2, MID.z, thick, deep + 0.3), block(MID.x, K.back - thick / 2, wide + 0.4, thick),
    block(0.45, back, 8.35, 0.8), block(kx, kz, 2.45, 0.56), block(px, pz, 3.1, 0.68), block(ix, iz, 2.24, 0.86), block(K.right - 0.4, fz, 0.84, 1.55),
    ...cooks.map((c) => block(c.at[0], c.at[2], 0.5, 0.45)),
    block(-5.95, -7.55, 0.8, 0.9), block(-6.15, -5.01, 0.44, 0.9), block(3.45, -3.86, 1, 0.42), block(-3.3, back + 0.72, 0.8, 0.6),
  );
  return { group, blocks, cooks, cook, steam: vapor.tick };
}
