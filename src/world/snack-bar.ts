import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SNACK_BAR } from '../config';
import { C } from './palette';
import { bakeRoom, block, panel, pendant, poster, tiles, type Building, type Lamp } from './room';
import { bar, box, merge, neonText, paint, place, rng, slab } from './util';

const FLOOR = 0.18;
const CEILING = 3.42;
/** The staff door is in the right-hand side wall. */
const DOOR = { z: -0.9, width: 1.25, height: 2.35 };

/**
 * Snack bar in the 1950s "Googie" style: folded roof, open serving front, tall
 * sign fin. Its own front is +Z. Members order at the counter; staff go inside.
 */
export function makeSnackBar(solid: THREE.Material, glow: THREE.Material, room: THREE.Material): Building {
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

  // Stools along the counter, and two round tables with shades.
  for (let i = 0; i < 9; i++) {
    const x = -6.4 + i * 1.6;
    body.push(bar([x, 0.15, 4.5], [x, 0.78, 4.5], 0.05, C.steelLight, 1, 8));
    body.push(place(paint(new THREE.CylinderGeometry(0.24, 0.22, 0.13, 18), C.coral), { at: [x, 0.84, 4.5] }));
  }
  for (const x of [-5, 5.2]) {
    const z = 9.6;
    body.push(bar([x, 0, z], [x, 2.7, z], 0.04, C.cream, 1, 8));
    body.push(place(paint(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 24), C.cream), { at: [x, 0.8, z] }));
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2;
      const a1 = ((i + 1) / 8) * Math.PI * 2;
      const geo = new THREE.BufferGeometry();
      const P = (a: number): THREE.Vector3Tuple => [Math.cos(a) * 1.5, -0.55, Math.sin(a) * 1.5];
      geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, ...P(a1), ...P(a0), 0, -0.02, 0, ...P(a0), ...P(a1)], 3));
      geo.computeVertexNormals();
      body.push(place(paint(geo, i % 2 ? C.cream : C.turquoise), { at: [x, 2.75, z] }));
      if (i % 2) body.push(place(paint(new THREE.CylinderGeometry(0.22, 0.2, 0.45, 14), C.coral), { at: [x + Math.cos(a0) * 1.25, 0.24, z + Math.sin(a0) * 1.25] }));
    }
  }

  // ---- Inside ----
  const rand = rng(61);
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
  // Low bench under the serving counter.
  in_.push(box(13.6, 0.05, 0.42, '#e9d5b8', { at: [0, FLOOR + 0.62, 2.98] }));
  // Shelves of candy jars.
  const sweets = ['#e14f66', '#45b3ab', '#ffcb5c', '#9a69b4', '#f08a4b', '#f6ead6'];
  for (const y of [1.98, 2.42]) {
    in_.push(box(5.6, 0.045, 0.3, '#8d4f45', { at: [3.5, y, -3.1] }));
    for (let i = 0; i < 19; i++) {
      const h = 0.19 + (i % 3) * 0.035;
      in_.push(place(paint(new THREE.CylinderGeometry(0.095, 0.095, h, 10), sweets[(i * 5 + (y > 2.2 ? 2 : 0)) % 6]), { at: [0.9 + i * 0.29, y + 0.02 + h / 2, -3.09] }));
      in_.push(place(paint(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10), C.cream), { at: [0.9 + i * 0.29, y + 0.04 + h, -3.09] }));
    }
  }
  // Popcorn machine.
  const px = -3.6;
  in_.push(box(1.05, 0.34, 0.62, '#cf3143', { at: [px, bench + 0.17, -2.86] }));
  for (const dx of [-0.49, 0.49]) for (const dz of [-0.28, 0.28]) in_.push(box(0.05, 0.75, 0.05, '#cf3143', { at: [px + dx, bench + 0.7, -2.86 + dz] }));
  in_.push(box(1.12, 0.16, 0.68, '#cf3143', { at: [px, bench + 1.14, -2.86] }));
  in_.push(box(0.9, 0.06, 0.5, C.gold, { at: [px, bench + 1.25, -2.86] }));
  in_.push(place(paint(new THREE.CylinderGeometry(0.15, 0.12, 0.17, 14), '#c9c6d6'), { at: [px, bench + 0.92, -2.86] }));
  for (let i = 0; i < 110; i++) {
    const a = rand() * 6.28;
    const r = Math.sqrt(rand());
    in_.push(place(paint(new THREE.IcosahedronGeometry(0.045, 0), i % 3 ? '#fff1c8' : '#ffd987'), { at: [px + Math.cos(a) * r * 0.42, bench + 0.36 + (1 - r) * 0.26 * rand() + 0.02, -2.86 + Math.sin(a) * r * 0.23], turn: [a, r, 0] }));
  }
  // Drinks dispenser with cups.
  in_.push(place(paint(new RoundedBoxGeometry(1.15, 0.82, 0.55, 2, 0.1), '#f6ead6'), { at: [-1.9, bench + 0.41, -2.9] }));
  sweets.slice(0, 4).forEach((c, i) => {
    in_.push(box(0.2, 0.2, 0.02, c, { at: [-2.28 + i * 0.255, bench + 0.58, -2.61] }));
    in_.push(bar([-2.28 + i * 0.255, bench + 0.42, -2.6], [-2.28 + i * 0.255, bench + 0.33, -2.56], 0.022, '#8f8ca3'));
  });
  for (let i = 0; i < 4; i++) in_.push(place(paint(new THREE.CylinderGeometry(0.06, 0.045, 0.34 - i * 0.05, 12), i % 2 ? '#e14f66' : C.cream), { at: [-1.1 + i * 0.16, bench + 0.17 - i * 0.025, -2.75] }));
  // Burgers under a cover.
  in_.push(box(1.1, 0.05, 0.5, '#b9b5c8', { at: [0.3, bench + 0.05, -2.85] }));
  for (let i = 0; i < 4; i++) {
    const x = -0.08 + i * 0.26;
    in_.push(place(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), '#d79a55'), { at: [x, bench + 0.1, -2.82] }));
    in_.push(place(paint(new THREE.CylinderGeometry(0.112, 0.112, 0.03, 12), '#5f9a4e'), { at: [x, bench + 0.14, -2.82] }));
    in_.push(place(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.035, 12), '#6b3a2d'), { at: [x, bench + 0.17, -2.82] }));
    in_.push(place(paint(new THREE.SphereGeometry(0.105, 12, 6, 0, 6.3, 0, 1.57), '#e2a860'), { at: [x, bench + 0.185, -2.82], scale: [1, 0.75, 1] }));
  }
  // Crates of fruit and vegetables.
  (['#e14f4a', '#f39a35', '#7fb04c', '#f4cf4d'] as const).forEach((c, k) => {
    const x = 1.75 + k * 0.86;
    in_.push(box(0.76, 0.06, 0.52, '#a9744f', { at: [x, bench + 0.03, -2.84] }));
    for (const dz of [-0.26, 0.26]) in_.push(box(0.76, 0.2, 0.03, '#b98459', { at: [x, bench + 0.1, -2.84 + dz] }));
    for (const dx of [-0.37, 0.37]) in_.push(box(0.03, 0.2, 0.52, '#b98459', { at: [x + dx, bench + 0.1, -2.84] }));
    for (let i = 0; i < 15; i++) in_.push(place(paint(new THREE.SphereGeometry(0.085, 9, 7), c), { at: [x - 0.27 + (i % 5) * 0.135, bench + 0.15 + (i % 2) * 0.03, -2.99 + Math.floor(i / 5) * 0.15] }));
  });
  // Tall fridge in the corner.
  in_.push(place(paint(new RoundedBoxGeometry(1.15, 2.15, 0.85, 3, 0.13), '#e9705f'), { at: [-6.35, FLOOR + 1.08, -2.75] }));
  in_.push(box(1.06, 0.03, 0.02, '#8f4038', { at: [-6.35, FLOOR + 1.5, -2.32] }));
  for (const y of [1.25, 1.75]) in_.push(box(0.05, 0.3, 0.06, C.cream, { at: [-5.93, FLOOR + y, -2.3] }));
  // Trays and a till on the counter.
  in_.push(place(paint(new RoundedBoxGeometry(0.5, 0.3, 0.42, 2, 0.06), '#4bb0a9'), { at: [4.6, 1.35, 3.3] }));
  in_.push(box(0.4, 0.2, 0.05, C.cream, { at: [4.6, 1.58, 3.36] }));
  for (const x of [-4.8, -1.4, 1.8]) {
    in_.push(box(0.5, 0.025, 0.34, '#e14f66', { at: [x, 1.215, 3.42] }));
    in_.push(place(paint(new THREE.CylinderGeometry(0.12, 0.085, 0.26, 12), C.cream), { at: [x - 0.08, 1.35, 3.42] }));
    for (let i = 0; i < 9; i++) in_.push(place(paint(new THREE.IcosahedronGeometry(0.05, 0), '#fff1c8'), { at: [x - 0.08 + Math.cos(i * 2.4) * 0.07, 1.49 + (i % 3) * 0.025, 3.42 + Math.sin(i * 2.4) * 0.07] }));
  }

  const light: Lamp[] = [];
  for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) {
    const p = pendant(x, 2.55, 0.9, CEILING, C.coral);
    in_.push(...p.shade);
    lamps.push(p.bulb);
    light.push({ at: [x, 2.45, 0.9], color: '#ffcf95', power: 0.74 });
  }
  light.push({ at: [0, 2.9, -1.5], color: '#ffb37a', power: 0.5 });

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
  }, { at: [-3, 2.75, -3.24] }, 0.95);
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
  group.add(roomMesh);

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
      block(-5, 9.6, 2.4, 2.4),
      block(5.2, 9.6, 2.4, 2.4),
    ],
    floors: [{ ...block(0, 1.6, 19, 13), lift: FLOOR }],
    roofs: [block(0, 0.9, wide, 11.4)],
    doors: [{ room: 'snackBar', panels: [{ mesh: doorMesh, slide: new THREE.Vector3(0, 0, -DOOR.width - 0.02), home }], block: doorBlock, amount: 0 }],
  };
}
