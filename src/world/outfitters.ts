import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { garments } from './garments';
import { labels } from './labels';
import { C } from './palette';
import { bakeRoom, block, frame, glassPane, panel, pendant, poster, type Block, type Lamp } from './room';
import type { RoomSize } from './shop';
import { Stock, stockMaterial, type Model } from './stock';
import { bar, box, canvasTexture, merge, neonText, paint, place, rng } from './util';

const WOOD = '#8a4b33';
const WOOD_DARK = '#5e2f27';
const PAPER = '#edcda6';
/** The big television that Sunny lives in. */
const TV = { x: 0.9, z: -3.05, w: 2.75, h: 1.82, sill: 0.96 };
export const STAGE = { x: -2.5, z: 2.15, lift: 0.14 };

/** Stars, horseshoes, suns and arrows in rings that turn slowly behind Sunny. */
function signal(inner: boolean) {
  return canvasTexture(512, 512, (g) => {
    g.translate(256, 256);
    g.strokeStyle = g.fillStyle = '#ffc45e';
    g.lineCap = 'round';
    const ring = (n: number, r: number, size: number) => {
      for (let i = 0; i < n; i++) {
        g.save();
        g.rotate((i / n) * Math.PI * 2);
        g.translate(0, -r);
        g.scale(size / 20, size / 20);
        g.globalAlpha = 0.45 + ((i * 7) % 5) * 0.13;
        g.lineWidth = 5;
        g.beginPath();
        const kind = (i + n) % 4;
        if (kind === 0) for (let k = 0; k < 10; k++) g.lineTo(Math.sin((k * Math.PI) / 5) * (k % 2 ? 8 : 20), -Math.cos((k * Math.PI) / 5) * (k % 2 ? 8 : 20));
        else if (kind === 1) g.arc(0, 0, 14, Math.PI * 0.75, Math.PI * 2.25);
        else if (kind === 2) {
          g.arc(0, 4, 10, Math.PI, 0);
          for (const a of [-2.5, -1.57, -0.64]) { g.moveTo(Math.cos(a) * 15, 4 + Math.sin(a) * 15); g.lineTo(Math.cos(a) * 21, 4 + Math.sin(a) * 21); }
        } else { g.moveTo(-9, 10); g.lineTo(0, -8); g.lineTo(9, 10); }
        if (kind === 0) g.fill();
        else g.stroke();
        g.restore();
      }
    };
    if (inner) {
      ring(8, 78, 20);
      ring(14, 130, 17);
    } else {
      ring(20, 186, 14);
      g.lineWidth = 6;
      g.setLineDash([26, 20]);
      g.beginPath();
      g.arc(0, 0, 232, 0, 7);
      g.stroke();
    }
  });
}

/** The dressing room, where Sunny helps people change their character. */
export function makeOutfitters({ w: W, d: D, floor: FLOOR, ceiling: CEILING, door, arch }: RoomSize, room: THREE.Material, glow: THREE.Material, full: boolean) {
  const group = new THREE.Group();
  const X = W / 2 - 0.16;
  const Z = D / 2 - 0.16;
  const rand = rng(1888);
  const parts: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const light: Lamp[] = [];

  // ---- Floor, walls and ceiling ----
  const planks = 26;
  for (let i = 0; i < planks; i++) {
    const w = (X * 2) / planks;
    parts.push(panel(w - 0.012, Z * 2, ['#9a5f3e', '#8b5337', '#a5694a', '#92583b'][(i * 7) % 4], { at: [-X + (i + 0.5) * w, FLOOR, 0], turn: [-Math.PI / 2, 0, 0] }, 0.6));
  }
  parts.push(panel(X * 2, Z * 2, '#4a2a2a', { at: [0, FLOOR - 0.01, 0], turn: [-Math.PI / 2, 0, 0] }, 2));
  /** Paper above, wood below, and a rail between them. */
  const wall = (length: number, x: number, z: number, turn: number, top = CEILING) => {
    const out = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));
    const at = (y: number, d = 0): THREE.Vector3Tuple => [x + out.x * d, y, z + out.z * d];
    parts.push(panel(length, top - 1.15, PAPER, { at: at((top + 1.15) / 2), turn: [0, turn, 0] }));
    parts.push(panel(length, 1.15 - FLOOR, WOOD, { at: at((1.15 + FLOOR) / 2), turn: [0, turn, 0] }));
    parts.push(box(length, 0.07, 0.05, WOOD_DARK, { at: at(1.17, 0.02), turn: [0, turn, 0] }), box(length, 0.12, 0.04, WOOD_DARK, { at: at(FLOOR + 0.06, 0.02), turn: [0, turn, 0] }));
    const n = Math.floor(length / 0.42);
    const along = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n - 0.5) * length;
      parts.push(panel(0.035, top - 1.25, '#d9a67e', { at: [x + along.x * s + out.x * 0.004, (top + 1.2) / 2, z + along.z * s + out.z * 0.004], turn: [0, turn, 0] }, 0.5));
    }
  };
  wall(X * 2, 0, -Z, 0);
  wall(Z * 2, X, 0, -Math.PI / 2);
  for (const [a, b] of [[-Z, arch.from], [arch.to, Z]]) wall(b - a, -X, (a + b) / 2, Math.PI / 2);
  parts.push(panel(arch.to - arch.from, CEILING - arch.top, PAPER, { at: [-X, (CEILING + arch.top) / 2, (arch.from + arch.to) / 2], turn: [0, Math.PI / 2, 0] }));
  for (const [a, b] of [[-X, door.x - door.width / 2], [door.x + door.width / 2, X]]) parts.push(panel(b - a, 0.7, WOOD, { at: [(a + b) / 2, FLOOR + 0.35, Z - 0.02], turn: [0, Math.PI, 0] }));
  parts.push(panel(X * 2, Z * 2, '#f2d3ac', { at: [0, CEILING, 0], turn: [Math.PI / 2, 0, 0] }));
  for (let i = -2; i <= 2; i++) parts.push(box(0.14, 0.12, Z * 2, WOOD_DARK, { at: [i * 1.7, CEILING - 0.06, 0] }));
  // Round rug.
  for (const [r, y, color] of [[1.5, 0.008, '#7c1f31'], [1.34, 0.012, C.gold], [1.28, 0.016, '#a92c3c'], [0.62, 0.02, C.gold], [0.57, 0.024, '#7c1f31']] as const) parts.push(place(paint(new THREE.CircleGeometry(r, 36), color), { at: [TV.x, FLOOR + y, -0.5], turn: [-Math.PI / 2, 0, 0] }));

  // ---- Sunny's television ----
  const sill = FLOOR + TV.sill;
  const midY = sill + TV.h / 2;
  // Inside the set: a deep box of dusk-blue.
  const back = -Z + 0.1;
  parts.push(panel(TV.w + 0.3, TV.h + 0.3, '#31406e', { at: [TV.x, midY, back] }));
  for (const s of [-1, 1]) {
    parts.push(panel(TV.z - back, TV.h + 0.2, '#28335c', { at: [TV.x + s * (TV.w / 2 + 0.02), midY, (TV.z + back) / 2], turn: [0, (-s * Math.PI) / 2, 0] }));
    parts.push(panel(TV.w, TV.z - back, '#28335c', { at: [TV.x, midY + s * (TV.h / 2 + 0.02), (TV.z + back) / 2], turn: [(s * Math.PI) / 2, 0, 0] }));
  }
  parts.push(place(frame(TV.w, TV.h, 0.2, 0.42, 0.2, '#f3e3c8', 0.05), { at: [TV.x, midY, TV.z] }));
  parts.push(place(frame(TV.w - 0.02, TV.h - 0.02, 0.05, 0.1, 0.2, '#6d5068', 0.02), { at: [TV.x, midY, TV.z + 0.25] }));
  lamps.push(box(TV.w - 0.5, 0.025, 0.03, '#ffb765', { at: [TV.x, midY + TV.h / 2 + 0.1, TV.z + 0.28] }, 1.4));
  // The ledge, and the cabinet under it with a speaker, buttons and dials.
  parts.push(place(paint(new RoundedBoxGeometry(TV.w + 0.9, 0.09, 0.62, 2, 0.03), '#b06a45'), { at: [TV.x, sill - 0.03, TV.z + 0.24] }));
  parts.push(box(TV.w + 0.5, TV.sill - 0.08, 0.9, WOOD_DARK, { at: [TV.x, FLOOR + (TV.sill - 0.08) / 2, TV.z - 0.16] }));
  for (let i = 0; i < 9; i++) parts.push(box(1.1, 0.025, 0.03, '#c99a63', { at: [TV.x, FLOOR + 0.16 + i * 0.075, TV.z + 0.3] }));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      parts.push(place(paint(new THREE.CylinderGeometry(0.075, 0.085, 0.07, 18), '#f3e3c8'), { at: [TV.x + s * (0.85 + i * 0.28), FLOOR + 0.6, TV.z + 0.31], turn: [Math.PI / 2, 0, 0] }));
      parts.push(box(0.016, 0.07, 0.02, WOOD_DARK, { at: [TV.x + s * (0.85 + i * 0.28), FLOOR + 0.62, TV.z + 0.35], turn: [0, 0, (i - 1) * 0.6] }));
      lamps.push(box(0.15, 0.06, 0.03, [C.coral, C.gold, C.turquoise][i], { at: [TV.x + s * (0.85 + i * 0.28), FLOOR + 0.34, TV.z + 0.3] }, 1.1));
    }
  }
  // Two rabbit-ear aerials.
  for (const s of [-1, 1]) parts.push(bar([TV.x + s * 0.1, midY + TV.h / 2 + 0.2, TV.z - 0.1], [TV.x + s * 0.5, CEILING - 0.02, TV.z - 0.2], 0.012, '#d9dbe6'));
  // Tape machine on one side, a wall of gauges on the other.
  for (const s of [-1, 1]) {
    const x = TV.x + s * 2.22;
    parts.push(place(paint(new RoundedBoxGeometry(0.95, 2.35, 0.8, 2, 0.06), '#57415c'), { at: [x, FLOOR + 1.175, TV.z - 0.3] }));
    parts.push(box(0.8, 2.1, 0.03, '#3a2a44', { at: [x, FLOOR + 1.2, TV.z + 0.1] }));
    if (s < 0) {
      for (const y of [1.78, 1.12]) {
        parts.push(place(paint(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 28), '#1f1828'), { at: [x, FLOOR + y, TV.z + 0.13], turn: [Math.PI / 2, 0, 0] }));
        parts.push(place(paint(new THREE.TorusGeometry(0.27, 0.02, 8, 28), C.gold), { at: [x, FLOOR + y, TV.z + 0.15] }));
        for (let i = 0; i < 3; i++) parts.push(place(paint(new THREE.CircleGeometry(0.06, 14), '#f3e3c8'), { at: [x + Math.cos(i * 2.09 + 0.5) * 0.15, FLOOR + y + Math.sin(i * 2.09 + 0.5) * 0.15, TV.z + 0.16] }));
      }
      for (let i = 0; i < 4; i++) lamps.push(box(0.1, 0.05, 0.02, [C.gold, C.coral, C.gold, C.turquoise][i], { at: [x - 0.24 + i * 0.16, FLOOR + 0.5, TV.z + 0.125] }, 1.2));
    } else {
      for (let r = 0; r < 12; r++) {
        let at = -0.32;
        while (at < 0.28) {
          const w = 0.04 + rand() * 0.14;
          if (rand() > 0.25) lamps.push(box(Math.min(w, 0.32 - at), 0.03, 0.01, '#ffb44e', { at: [x + at + w / 2, FLOOR + 1.3 + r * 0.075, TV.z + 0.12] }, 0.5 + rand() * 0.7));
          at += w + 0.04;
        }
      }
      for (let k = 0; k < 2; k++) {
        parts.push(place(paint(new THREE.CircleGeometry(0.16, 24), '#fff0d2'), { at: [x - 0.2 + k * 0.4, FLOOR + 0.92, TV.z + 0.125] }));
        parts.push(place(paint(new THREE.TorusGeometry(0.165, 0.018, 6, 24), C.gold), { at: [x - 0.2 + k * 0.4, FLOOR + 0.92, TV.z + 0.13] }));
        parts.push(box(0.012, 0.13, 0.01, '#a92c3c', { at: [x - 0.2 + k * 0.4, FLOOR + 0.95, TV.z + 0.135], turn: [0, 0, k ? -0.7 : 0.5] }));
      }
    }
  }
  light.push({ at: [TV.x, midY + 0.2, TV.z - 0.4], color: '#ffb765', power: 0.5 }, { at: [TV.x, 2.5, TV.z + 1.1], color: '#ffdcae', power: 0.75 });
  const rings = [true, false].map((inner) => {
    const mat = new THREE.MeshBasicMaterial({ map: signal(inner), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.72), mat);
    mesh.position.set(TV.x, midY + 0.02, back + (inner ? 0.14 : 0.06));
    group.add(mesh);
    return mesh;
  });

  // ---- Trying-on corner: a low stage with a mirror behind it ----
  parts.push(place(paint(new THREE.CylinderGeometry(0.95, 1, STAGE.lift, 40), WOOD_DARK), { at: [STAGE.x, FLOOR + STAGE.lift / 2, STAGE.z] }));
  parts.push(place(paint(new THREE.CircleGeometry(0.9, 40), '#c9935c'), { at: [STAGE.x, FLOOR + STAGE.lift + 0.004, STAGE.z], turn: [-Math.PI / 2, 0, 0] }));
  parts.push(place(paint(new THREE.RingGeometry(0.5, 0.54, 40), C.cream), { at: [STAGE.x, FLOOR + STAGE.lift + 0.008, STAGE.z], turn: [-Math.PI / 2, 0, 0] }));
  for (let i = 0; i < 22; i++) lamps.push(place(paint(new THREE.SphereGeometry(0.028, 8, 6), '#ffd79a', 1.6), { at: [STAGE.x + Math.cos((i / 22) * 6.283) * 0.99, FLOOR + 0.08, STAGE.z + Math.sin((i / 22) * 6.283) * 0.99] }));
  const mirror = poster(1.6, 2.2, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, w, h);
    f.addColorStop(0, '#8fa3c9');
    f.addColorStop(0.45, '#d6c6d8');
    f.addColorStop(0.55, '#f3d5bd');
    f.addColorStop(1, '#8d7aa6');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.25;
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(w * 0.1, h);
    g.lineTo(w * 0.55, 0);
    g.lineTo(w * 0.8, 0);
    g.lineTo(w * 0.35, h);
    g.fill();
  }, { at: [-X + 0.05, 1.62, STAGE.z], turn: [0, Math.PI / 2, 0] }, 0.62);
  group.add(mirror);
  parts.push(place(frame(1.58, 2.18, 0.1, 0.08, 0.12, '#c98a45', 0.02), { at: [-X + 0.06, 1.62, STAGE.z], turn: [0, Math.PI / 2, 0] }));
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) lamps.push(place(paint(new THREE.SphereGeometry(0.035, 8, 6), '#ffe0ac', 1.7), { at: [-X + 0.14, 0.72 + i * 0.26, STAGE.z + s * 0.86] }));
  light.push({ at: [-X + 0.9, 2.2, STAGE.z], color: '#ffe0b4', power: 0.7 }, { at: [STAGE.x, 0.6, STAGE.z + 0.3], color: '#ffc98a', power: 0.25 });

  // ---- Lamps over the room ----
  for (const [x, z] of [[-1.7, -1.6], [1.1, 1.1], [2.9, -0.6], [-0.6, 3.1]]) {
    const p = pendant(x, 2.62, z, CEILING, '#c8643e');
    parts.push(...p.shade);
    lamps.push(p.bulb);
    light.push({ at: [x, 2.5, z], color: '#ffd29c', power: 0.62 });
  }
  light.push({ at: [2.5, 2.3, 3], color: '#ffd8a8', power: 0.4 });

  // ---- Clothes along the right-hand wall ----
  const sheet = labels(full ? 1 : 0.5);
  const stock = new Stock(sheet, light, '#5d4756', full);
  const g = garments(full);
  const WEST = -Math.PI / 2;
  const BRASS = '#e7c27a';
  const railX = X - 0.42;
  const rail = 1.84;
  parts.push(bar([railX, rail, -1.55], [railX, rail, 1.75], 0.018, BRASS, 1, 10));
  for (const z of [-1.55, 0.1, 1.75]) parts.push(bar([railX, FLOOR, z], [railX, rail, z], 0.022, BRASS, 1, 10), box(0.52, 0.035, 0.07, WOOD_DARK, { at: [railX, FLOOR + 0.02, z] }), place(paint(new THREE.SphereGeometry(0.035, 12, 8), BRASS), { at: [railX, rail + 0.02, z] }));
  // Sorted by kind, the way a real shop does it: work shirts, jackets, dresses, jeans and tees.
  const line: [model: Model, cell: string, color: string][] = [
    [g.shirt, 'plaid', '#e2473a'], [g.shirt, 'plaid', '#4a8ad0'], [g.shirt, 'plaid', '#4fa86a'], [g.shirt, 'plain', '#f3e6d0'], [g.shirt, 'flowers', '#ffe0e6'], [g.shirt, 'flowers', '#bfe8f5'],
    [g.jacket, 'plain', '#5f83c4'], [g.jacket, 'plain', '#3a4f86'], [g.leather, 'plain', '#3a2a30'], [g.leather, 'plain', '#9a5a34'], [g.leather, 'plain', '#8a2030'],
    [g.dress, 'dots', '#fff0d8'], [g.dress, 'plain', '#c82a44'], [g.dress, 'flowers', '#ffd98a'], [g.dress, 'stripes', '#f0f4ff'],
    [g.trousers, 'plain', '#4a68a8'], [g.trousers, 'plain', '#2f4270'], [g.trousers, 'plain', '#8fa8d0'], [g.trousers, 'plain', '#4a4450'], [g.trousers, 'plain', '#c8a878'],
    [g.tee, 'tee0', '#ffe9c8'], [g.tee, 'tee4', '#ffffff'], [g.tee, 'tee2', '#8fd8cc'], [g.tee, 'tee3', '#ffc24a'], [g.vest, 'tee1', '#ffffff'], [g.vest, 'stripes', '#ffffff'],
  ];
  line.forEach(([model, cell, color], i) => stock.add(model, { at: [railX, rail + 0.006, -1.43 + i * 0.1215 + (i > 12 ? 0.03 : 0)], turn: [0, 0.16 + (stock.rand() - 0.5) * 0.3, 0], cell, color }));
  const felt = ['#d39a58', '#7a4a2a', '#f3e6cf', '#3a2a30', '#a8552f', '#9a8068'];
  for (const [r, y] of [2.14, 2.58].entries()) {
    parts.push(box(0.46, 0.04, 3.4, WOOD, { at: [X - 0.23, y, 0.1] }), box(0.02, 0.06, 3.4, BRASS, { at: [X - 0.465, y, 0.1] }));
    for (const z of [-1.4, 0.1, 1.6]) parts.push(box(0.36, 0.03, 0.03, WOOD_DARK, { at: [X - 0.18, y - 0.06, z], turn: [0, 0, 0.35] }));
    for (let i = 0; i < 8; i++) {
      const at: THREE.Vector3Tuple = [X - 0.24, y + 0.022, -1.39 + i * 0.426];
      if ((i + r) % 4 === 3) stock.add(g.cap, { at, turn: [0, WEST, 0], color: ['#c8302e', '#2f8f8b', '#3a4f86', '#e9b04a'][(i + r * 2) % 4], scale: 1.05 });
      else stock.add(g.hat, { at, turn: [0, WEST + (stock.rand() - 0.5) * 0.5, 0], color: felt[(i * 2 + r * 3) % 6], scale: 0.98 });
    }
  }
  // Pairs of boots on a step under the rail.
  parts.push(box(0.5, 0.1, 3.2, WOOD_DARK, { at: [X - 0.25, FLOOR + 0.05, 0.1] }));
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) stock.add(g.boot, { at: [X - 0.33, FLOOR + 0.1, -1.3 + i * 0.4 + s * 0.062], turn: [0, WEST + s * 0.08, 0], color: ['#a8603a', '#3a2a32', '#d8a060', '#8a2030', '#f0e2cc', '#6a3a24'][(i * 5) % 6], scale: 0.9 });

  // ---- A wooden case of bags, with a glass top ----
  const bx = 2.05;
  const bz = 2.1;
  const caseTop = FLOOR + 0.9;
  parts.push(box(0.96, 0.08, 1.46, WOOD_DARK, { at: [bx, FLOOR + 0.04, bz] }), box(0.86, 0.66, 1.36, '#6e2a22', { at: [bx, FLOOR + 0.4, bz] }), box(0.9, 0.02, 1.4, '#f0dcc0', { at: [bx, FLOOR + 0.74, bz] }));
  for (let k = 0; k < 4; k++) {
    for (const s of [-1, 1]) parts.push(box(0.03, 0.115, 1.46, k % 2 ? '#a8432f' : '#9a3a2a', { at: [bx + s * 0.455, FLOOR + 0.16 + k * 0.15, bz] }), box(0.96, 0.115, 0.03, k % 2 ? '#a8432f' : '#9a3a2a', { at: [bx, FLOOR + 0.16 + k * 0.15, bz + s * 0.715] }));
  }
  for (const s of [-1, 1]) parts.push(box(0.05, 0.22, 1.5, '#a8432f', { at: [bx + s * 0.465, FLOOR + 0.8, bz] }), box(0.98, 0.22, 0.05, '#a8432f', { at: [bx, FLOOR + 0.8, bz + s * 0.725] }));
  group.add(glassPane(0.9, 1.42, { at: [bx, caseTop - 0.02, bz], turn: [WEST, 0, 0] }));
  for (let i = 0; i < 6; i++) stock.add(i % 2 ? g.belt : g.shades, { at: [bx + (i % 2 ? 0.2 : -0.2), FLOOR + 0.752, bz - 0.5 + i * 0.2], turn: [0, WEST + 0.3, 0], color: ['#c8302e', '#8a4a2a', '#2b2230', '#3a2428', '#e9b04a', '#a8603a'][i], scale: 1.25 });
  ([[g.tote, '#f0b43a', -0.02, -0.46], [g.tote, '#f3e6d0', 0.06, -0.08], [g.satchel, '#a82038', -0.1, 0.24], [g.tote, '#2f8f8b', 0.08, 0.54]] as const).forEach(([model, color, x, z], i) => stock.add(model, { at: [bx + x, caseTop - 0.012, bz + z], turn: [0, WEST + [0.25, -0.2, 0.1, -0.35][i], 0], color, scale: 1.08 }));

  // ---- Two dummies in full outfits, in front of a big picture ----
  const dx = X - 0.52;
  parts.push(place(paint(new RoundedBoxGeometry(0.98, 0.12, 1.72, 2, 0.03), WOOD_DARK), { at: [dx, FLOOR + 0.06, 3.2] }), box(0.94, 0.012, 1.68, '#c9935c', { at: [dx, FLOOR + 0.124, 3.2] }));
  stock.add(g.guest, { at: [dx - 0.04, FLOOR + 0.13, 2.96], turn: [0, WEST + 0.2, 0] });
  stock.add(g.hat, { at: [dx - 0.055, FLOOR + 0.13 + 1.735, 2.96], turn: [0.1, WEST + 0.2, 0], color: '#d39a58', scale: 1.02 });
  stock.add(g.dancer, { at: [dx - 0.04, FLOOR + 0.13, 3.62], turn: [0, WEST - 0.15, 0] });
  stock.add(g.satchel, { at: [dx - 0.1, FLOOR + 0.13 + 0.53, 3.35], turn: [0, WEST - 0.15, 0], color: '#a8603a' });
  parts.push(box(0.04, 1.86, 1.34, WOOD_DARK, { at: [X - 0.02, 2.13, 2.5] }));
  stock.card(1.2, 1.74, 'denimAd', { at: [X - 0.045, 2.13, 2.5], turn: [0, WEST, 0] }, 0.95);

  // ---- Cubbyholes of folded clothes in the back corner ----
  const cubby = { x: -3.02, z: -Z + 0.21, w: 2.1, rows: 3, cols: 5 };
  const cellW = cubby.w / cubby.cols;
  parts.push(box(cubby.w, 1.1, 0.02, WOOD_DARK, { at: [cubby.x, FLOOR + 0.55, -Z + 0.02] }));
  for (let i = 0; i <= cubby.cols; i++) parts.push(box(0.03, 1.1, 0.42, '#b8783f', { at: [cubby.x - cubby.w / 2 + i * cellW, FLOOR + 0.55, cubby.z] }));
  for (let r = 0; r <= cubby.rows; r++) parts.push(box(cubby.w + 0.04, 0.03, 0.43, r === cubby.rows ? '#c98a4e' : '#b8783f', { at: [cubby.x, FLOOR + 0.03 + r * 0.355, cubby.z] }));
  const dyes = ['#c8323c', '#3a9a95', '#e9b84e', '#6d5aa8', '#f0e0c4', '#a5572f', '#35558f', '#d98aa0', '#4f8a5a'];
  const blues = ['#4a68a8', '#2f4270', '#8fa8d0', '#4a4450', '#6a88c0'];
  for (let r = 0; r < cubby.rows; r++) for (let i = 0; i < cubby.cols; i++) stock.add(r ? g.pile : g.jeans, { at: [cubby.x - cubby.w / 2 + (i + 0.5) * cellW, FLOOR + 0.046 + r * 0.355, cubby.z + 0.03], turn: [0, (stock.rand() - 0.5) * 0.08, 0], color: r ? dyes[(i * 2 + r * 4) % 9] : blues[i], scale: [1.25, r ? 1.3 : 1.35, 1.15], shade: 0.95 });
  const deck = FLOOR + 1.112;
  ([[g.cap, '#c8302e', -0.86], [g.hat, '#f3e6cf', -0.55], [g.cap, '#3a4f86', 0.58], [g.tote, '#8a4a2a', 0.87]] as const).forEach(([model, color, x], i) => stock.add(model, { at: [cubby.x + x, deck, cubby.z], turn: [0, [0.3, 0.1, -0.2, 0.1][i], 0], color, scale: 1.05 }));

  // ---- Two favorites on the wall by the stage ----
  for (const [i, z] of [0.1, 0.86].entries()) {
    parts.push(bar([-X, 2.5, z], [-X + 0.16, 2.5, z], 0.012, BRASS, 1, 7), place(paint(new THREE.CylinderGeometry(0.03, 0.03, 0.015, 14), BRASS), { at: [-X + 0.01, 2.5, z], turn: [0, 0, Math.PI / 2] }));
    stock.add(i ? g.tee : g.jacket, { at: [-X + 0.13, 2.49, z], turn: [0, Math.PI / 2, 0], cell: 'tee1', color: i ? '#ffffff' : '#5f83c4' });
  }
  // A bench by the window, and a cactus in a pot.
  parts.push(place(paint(new RoundedBoxGeometry(1.5, 0.12, 0.45, 2, 0.05), '#a92c3c'), { at: [1.75, FLOOR + 0.47, Z - 0.42] }), box(1.4, 0.07, 0.4, WOOD, { at: [1.75, FLOOR + 0.38, Z - 0.42] }));
  for (const s of [-1, 1]) parts.push(box(0.08, 0.36, 0.36, WOOD_DARK, { at: [1.75 + s * 0.6, FLOOR + 0.18, Z - 0.42] }));
  const cx = -X + 0.5;
  const cz = 0.35;
  parts.push(place(paint(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 16), '#c8643e'), { at: [cx, FLOOR + 0.15, cz] }), place(paint(new THREE.CapsuleGeometry(0.1, 0.55, 4, 12), '#4d8a5b'), { at: [cx, FLOOR + 0.66, cz] }));
  for (const s of [-1, 1]) parts.push(place(paint(new THREE.CapsuleGeometry(0.055, 0.2, 4, 10), '#4d8a5b'), { at: [cx, FLOOR + 0.78 + s * 0.06, cz + s * 0.21] }), bar([cx, FLOOR + 0.64 + s * 0.06, cz], [cx, FLOOR + 0.66 + s * 0.06, cz + s * 0.21], 0.05, '#4d8a5b', 1, 8));

  group.add(new THREE.Mesh(bakeRoom(parts, light, '#5d4756', { x: X, z: Z, y0: FLOOR, y1: CEILING }), room), new THREE.Mesh(merge(lamps), glow), stock.done(stockMaterial(sheet)));

  // ---- Signs ----
  const name = neonText('Sunny’s', '"Oleo Script"', C.gold, 0.74, 1.2);
  name.position.set(-2.85, 2.82, -Z + 0.05);
  group.add(
    name,
    poster(0.9, 1.25, (g, w, h) => {
      g.fillStyle = '#ecd2a0';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#7a4a2c';
      g.lineWidth = 6;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#4a2a20';
      g.textAlign = 'center';
      g.font = '700 50px "Barlow Condensed"';
      g.fillText('WANTED', w / 2, 66);
      g.font = '600 20px "Barlow Condensed"';
      g.fillText('FOR TALKING IN THE MOVIE', w / 2, 92);
      g.beginPath();
      g.arc(w / 2, 158, 30, 0, 7);
      g.fill();
      g.fillRect(w / 2 - 56, 128, 112, 9);
      g.fillRect(w / 2 - 27, 104, 54, 28);
      g.fillRect(w / 2 - 44, 192, 88, 22);
      g.font = '700 27px "Barlow Condensed"';
      g.fillText('ONE BUCKET REWARD', w / 2, h - 30);
    }, { at: [-2.85, 1.86, -Z + 0.02] }, 0.9),
  );

  return {
    group,
    blocks: [
      block(TV.x, (TV.z + 0.55 - Z) / 2 - 0.02, 5.5, TV.z + 0.55 + Z),
      block(X - 0.4, 0.1, 0.8, 3.5),
      block(1.75, Z - 0.42, 1.5, 0.5),
      block(cx, cz, 0.45, 0.5),
      block(bx, bz, 1, 1.5),
      block(dx, 3.2, 1, 1.74),
      block(cubby.x, cubby.z, cubby.w, 0.44),
    ] as Block[],
    /** Where Sunny sits: the top of the ledge. */
    seat: { x: TV.x - 0.25, y: sill - 0.47, z: TV.z + 0.43 },
    stage: { x: STAGE.x, y: FLOOR + STAGE.lift, z: STAGE.z },
    /** Where the camera stands while someone tries things on. */
    view: { x: 1.15, y: 1.55, z: STAGE.z + 0.35 },
    /** Turns the rings behind Sunny. */
    tick(time: number) {
      rings.forEach((m, i) => {
        m.rotation.z = time * (i ? -0.1 : 0.16);
        m.updateMatrix();
        m.updateMatrixWorld(true);
      });
    },
  };
}
