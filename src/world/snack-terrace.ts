import * as THREE from 'three';
import { SNACK_DECK, SNACK_BAR, STOOLS, TABLES } from '../../shared/layout.ts';
import { grained, lay } from './grains';
import { bloom, tuft } from './plants';
import { bakeRoom, block, type Block, type Floor, type Lamp } from './room';
import { bar, box, lerp, matrixOf, merge, neonText, paint, place, rng } from './util';

/**
 * In front of the snack bar: a wooden deck under a long black steel canopy that rises towards
 * the movie, with light strips between its beams. A low wall of stacked stone with a lit edge
 * and planters goes around it.
 */
const { lift, half, back, bend, front, frontHalf, opening, wallFrom } = SNACK_DECK;
const STEEL = '#2a2430';
const WARM = '#ffb870';
const WALL_TOP = lift + 0.62;
/** How steeply the canopy rises. */
const RISE = 0.22;
/** Underside of the canopy. It rises forwards, so that it never hides the movie from a stool. */
export const canopyAt = (z: number) => 3.74 + (z - 3.2) * RISE;
const CANOPY = { back: 3.2, front: 11.6, half: 9.85, bend: 7.45, frontHalf: 6.3 };
/** Half the width of the deck or the canopy this far forward. */
const reach = (z: number, s: { half: number; bend: number; frontHalf: number; front: number }) => (z < s.bend ? s.half : lerp(s.half, s.frontHalf, (z - s.bend) / (s.front - s.bend)));
const open = { x: 99, z: 99, y0: -99, y1: 99 };

/** Lamps along the light strips, which the deck, the posts and the front of the bar all share. */
const STRIPS = [-7.7, -4.6, -1.53, 1.53, 4.6, 7.7];
export const TERRACE_LAMPS: Lamp[] = STRIPS.flatMap((x) => [4.6, 8.2].map((z): Lamp => ({ at: [x, canopyAt(z) - 0.3, z], color: WARM, power: 0.5 })));

/** Multiplies light into a shape's colors. */
function wash(geo: THREE.BufferGeometry, light: (x: number, y: number, z: number) => THREE.Color) {
  const p = geo.getAttribute('position');
  const c = geo.getAttribute('color');
  for (let i = 0; i < p.count; i++) {
    const l = light(p.getX(i), p.getY(i), p.getZ(i));
    c.setXYZ(i, c.getX(i) * l.r, c.getY(i) * l.g, c.getZ(i) * l.b);
  }
  return geo;
}

export function makeSnackTerrace(glow: THREE.Material, solid: THREE.Material, room: THREE.Material, full: boolean) {
  const group = new THREE.Group();
  const wood: THREE.BufferGeometry[] = [];
  const steel: THREE.BufferGeometry[] = [];
  const stone: THREE.BufferGeometry[] = [];
  const body: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const blocks: Block[] = [];
  const rand = rng(1953);
  const cell = full ? 0.42 : 0.8;

  // ---- Deck ----
  const c = Math.cos(SNACK_BAR.turn);
  const s = Math.sin(SNACK_BAR.turn);
  const mine = (q: { x: number; z: number }) => ({ x: (q.x - SNACK_BAR.x) * c - (q.z - SNACK_BAR.z) * s, z: (q.x - SNACK_BAR.x) * s + (q.z - SNACK_BAR.z) * c });
  const feet = [...STOOLS.filter((t) => t.style === 'snack').map((t) => ({ ...mine(t), r: 0.27 })), ...TABLES.filter((t) => t.style === 'snack').map((t) => ({ ...mine(t), r: 0.62 }))];
  /** Things on the deck keep the light from the boards below them. */
  const shade = (x: number, z: number) => feet.reduce((k, f) => k * (1 - 0.55 * Math.exp(-(((x - f.x) ** 2 + (z - f.z) ** 2) / (f.r * f.r)))), 1) * (1 - 0.4 * Math.exp(-(((z - 3.7) / 0.35) ** 2)));
  const pitch = 0.215;
  const planks: THREE.BufferGeometry[] = [];
  for (let z = back + 0.1; z < front; z += pitch) {
    const w = reach(z + pitch / 2, { half, bend, frontHalf, front }) * 2;
    // Behind the front wall the deck only shows beside the building.
    const runs: [number, number][] = z > -3.5 && z < 3 ? [[-half, -7.5], [7.5, half]] : [[-w / 2, w / 2]];
    for (const [x0, x1] of runs) {
      const g = new THREE.PlaneGeometry(x1 - x0, pitch - 0.014, Math.max(1, Math.round((x1 - x0) / cell)), 1).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, lift, z + pitch / 2);
      planks.push(paint(g, new THREE.Color('#c98a66').multiplyScalar(0.84 + rand() * 0.3)));
    }
  }
  // The edge of the deck, and dark gaps between the boards.
  const plan = (grow: number) => [[-half - grow, back - grow], [half + grow, back - grow], [half + grow, bend + grow * 0.4], [frontHalf + grow * 0.4, front + grow], [-frontHalf - grow * 0.4, front + grow], [-half - grow, bend + grow * 0.4]] as [number, number][];
  const slabOf = (points: [number, number][], y0: number, y1: number, color: string) =>
    paint(new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0), color);
  body.push(slabOf(plan(0), -0.1, lift - 0.012, '#35222c'));
  lamps.push(box(opening * 2, 0.022, 0.03, '#ffe2c0', { at: [0, lift - 0.06, front + 0.012] }, 1.5));
  const deck = bakeRoom(planks, TERRACE_LAMPS, '#4b3c58', open);
  wood.push(wash(deck, (x, _, z) => new THREE.Color().setScalar(shade(x, z))));

  // ---- Low stone wall with a lit edge, and planters outside it ----
  type Run = { from: [number, number]; to: [number, number]; planted: boolean };
  const runs: Run[] = [-1, 1].flatMap((k): Run[] => [
    { from: [k * half, wallFrom], to: [k * half, bend], planted: true },
    // A car stands close to the left corner, so there is no planter there.
    { from: [k * half, bend], to: [k * frontHalf, front], planted: k > 0 },
    { from: [k * frontHalf, front], to: [k * opening, front], planted: true },
  ]);
  const shrubs: THREE.Matrix4[][] = [[], [], []];
  for (const { from, to, planted } of runs) {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    // Local +Z points away from the deck.
    const turn = Math.atan2(-dz, dx) + (from[0] > 0 ? Math.PI : 0);
    const here = matrixOf({ at: [mid[0], 0, mid[1]], turn: [0, turn, 0] });
    const thick = 0.3;
    const tall = WALL_TOP - 0.05;
    for (const side of [1, -1]) {
      const g = paint(new THREE.PlaneGeometry(long + thick * 0.8, tall, Math.ceil(long / 0.8), 7), '#b9a0a4');
      place(g, { at: [0, tall / 2, (side * thick) / 2], turn: [0, side > 0 ? 0 : Math.PI, 0] });
      // The strip under the cap washes down over the stones.
      stone.push(wash(g, (_, y) => new THREE.Color('#4d4060').add(new THREE.Color('#ffc9a0').multiplyScalar(1.15 * Math.exp(-(tall - y) / 0.2)))).applyMatrix4(here));
    }
    for (const e of [-1, 1]) stone.push(wash(place(paint(new THREE.PlaneGeometry(thick, tall, 1, 6), '#b9a0a4'), { at: [(e * (long + thick * 0.8)) / 2, tall / 2, 0], turn: [0, (e * Math.PI) / 2, 0] }), (_, y) => new THREE.Color('#4d4060').add(new THREE.Color('#ffc9a0').multiplyScalar(0.9 * Math.exp(-(tall - y) / 0.2)))).applyMatrix4(here));
    body.push(box(long + thick + 0.1, 0.07, thick + 0.16, '#6d5a66', { at: [0, WALL_TOP, 0] }).applyMatrix4(here));
    for (const side of [1, -1]) lamps.push(box(long + thick, 0.02, 0.025, '#ffdcb8', { at: [0, WALL_TOP - 0.05, side * (thick / 2 + 0.045)] }, 1.7).applyMatrix4(here));
    blocks.push({ ...block(mid[0], mid[1], long + 0.3, thick + 0.1), turn });
    if (!planted) continue;
    const deep = 0.72;
    const z = thick / 2 + deep / 2;
    body.push(box(long - 0.1, 0.24, 0.07, STEEL, { at: [0, 0.1, thick / 2 + deep] }).applyMatrix4(here));
    for (const e of [-1, 1]) body.push(box(0.07, 0.24, deep, STEEL, { at: [e * (long / 2 - 0.08), 0.1, z] }).applyMatrix4(here));
    body.push(place(paint(new THREE.PlaneGeometry(long - 0.16, deep), '#3a2732'), { at: [0, 0.17, z], turn: [-Math.PI / 2, 0, 0] }).applyMatrix4(here));
    const count = Math.round(long * (full ? 5.5 : 3));
    for (let i = 0; i < count; i++) {
      const m = matrixOf({ at: [((i + 0.5) / count - 0.5) * (long - 0.5) + (rand() - 0.5) * 0.12, 0.14, z + (rand() - 0.5) * 0.36], turn: [0, rand() * 6.28, 0], scale: [0.34, 0.3, 0.34].map((k) => k * lerp(0.8, 1.25, rand())) as [number, number, number] });
      const kind = i % 4 === 1 ? 0 : i % 4 === 3 ? 1 : 2;
      if (kind === 2) m.scale(new THREE.Vector3(3, 2.8, 3));
      shrubs[kind].push(m.premultiply(here));
    }
    const out = new THREE.Vector3(0, 0, z).applyMatrix4(here);
    blocks.push({ ...block(out.x, out.z, long - 0.1, deep), turn });
  }
  const leaf = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const kinds = [bloom(3, false), bloom(6, false), tuft(21)];
  shrubs.forEach((list, k) => {
    const mesh = new THREE.InstancedMesh(kinds[k], leaf, list.length);
    list.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(k === 2 ? '#8fc28a' : '#ffffff').multiplyScalar(lerp(1, 1.5, (i * 0.37) % 1)));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  });

  // ---- Canopy ----
  const shape = { half: CANOPY.half, bend: CANOPY.bend, frontHalf: CANOPY.frontHalf, front: CANOPY.front };
  const ceiling: THREE.BufferGeometry[] = [];
  const slat = 0.3;
  const tilt = Math.atan(RISE);
  for (let z = CANOPY.back; z < CANOPY.front - 0.05; z += slat) {
    const mid = z + slat / 2;
    const w = reach(mid, shape) * 2;
    ceiling.push(place(paint(new THREE.PlaneGeometry(w, slat * 0.95, Math.round(w / (cell * 1.3)), 1), new THREE.Color('#8f5a44').multiplyScalar(0.82 + rand() * 0.3)), { at: [0, canopyAt(mid), mid], turn: [Math.PI / 2 - tilt, 0, 0] }));
  }
  // The strips hang below the boards, so most of their light on the wood comes back from the deck.
  const strip = (x: number, z: number) => STRIPS.reduce((k, at) => k + Math.exp(-(((x - at) / 0.55) ** 2)) * (z > 4 && z < 10.2 ? 1 : 0.35), 0);
  wood.push(wash(merge(ceiling), (x, _, z) => new THREE.Color('#5a4048').add(new THREE.Color(WARM).multiplyScalar(0.34 + 0.95 * strip(x, z)))));
  const P = (x: number, z: number, up = 0): THREE.Vector3Tuple => [x, canopyAt(z) + up, z];
  /** A flat steel beam between two points, always upright. */
  const beam = (a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, wide: number, tall: number, color = STEEL, to = steel) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const long = d.length();
    const g = paint(new THREE.BoxGeometry(wide, tall, long, 1, 1, Math.ceil(long / 1.2)), color);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d.negate(), new THREE.Vector3(0, 1, 0)).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    to.push(g.applyMatrix4(m));
  };
  for (const x of [-9.5, -6.15, -3.07, 0, 3.07, 6.15, 9.5]) beam(P(x, CANOPY.back, -0.07), P(x, Math.abs(x) > 9 ? CANOPY.bend : CANOPY.front - 0.1, -0.07), 0.09, 0.14);
  for (const z of [5.9, 8.9]) beam(P(-reach(z, shape) + 0.1, z, -0.05), P(reach(z, shape) - 0.1, z, -0.05), 0.07, 0.1);
  // The edge: a deep black band with a thin line of coral neon.
  const rim: [number, number][] = [[-CANOPY.half, CANOPY.back], [-CANOPY.half, CANOPY.bend], [-CANOPY.frontHalf, CANOPY.front], [CANOPY.frontHalf, CANOPY.front], [CANOPY.half, CANOPY.bend], [CANOPY.half, CANOPY.back]];
  for (let i = 0; i < rim.length - 1; i++) {
    const [a, b] = [rim[i], rim[i + 1]];
    beam(P(a[0], a[1], 0.16), P(b[0], b[1], 0.16), 0.16, 0.44);
    beam(P(a[0], a[1], 0.39), P(b[0], b[1], 0.39), 0.24, 0.05, '#4a3f4c');
    const out = (k: [number, number]): THREE.Vector3Tuple => {
      const edge = new THREE.Vector2(k[0], k[1] - 6).normalize().multiplyScalar(0.13);
      return P(k[0] + edge.x, k[1] + edge.y, 0.27);
    };
    lamps.push(bar(out(a), out(b), 0.028, '#ff4f3c', 1.55, 8));
  }
  const roof = new THREE.Shape(rim.map(([x, z]) => new THREE.Vector2(x, -z)));
  const top = paint(new THREE.ExtrudeGeometry(roof, { depth: 0.1, bevelEnabled: false }).rotateX(-Math.PI / 2), '#4c4258');
  const t = top.getAttribute('position');
  for (let i = 0; i < t.count; i++) t.setY(i, t.getY(i) + canopyAt(t.getZ(i)) + 0.2);
  top.computeVertexNormals();
  body.push(top);
  for (let x = -6; x <= 6; x += 1.5) body.push(bar(P(x, CANOPY.back + 0.1, 0.32), P(x, CANOPY.front - 0.2, 0.32), 0.025, '#3d3448', 1, 4));

  // Light strips in slim black channels.
  for (const x of STRIPS) {
    const end = Math.abs(x) > 7 ? 8.3 : 10.2;
    beam(P(x, 4.1, -0.2), P(x, end, -0.2), 0.085, 0.06);
    const g = new THREE.Vector3(...P(x, 4.15, -0.24));
    lamps.push(bar(g.toArray(), P(x, end - 0.05, -0.24), 0.028, '#ffc98a', 2, 6));
    for (const z of [4.6, end - 0.5]) steel.push(bar(P(x, z, -0.2), P(x, z, 0), 0.01, STEEL, 1, 4));
  }

  // Posts, each on a small foot.
  for (const [x, z] of [[-9.5, 4.5], [9.5, 4.5], [-9.5, bend - 0.15], [9.5, bend - 0.15], [-6.15, 11.2], [6.15, 11.2], [-opening, 11.25], [opening, 11.25]]) {
    const y = canopyAt(z);
    steel.push(box(0.15, y - lift, 0.15, STEEL, { at: [x, (y + lift) / 2, z] }), box(0.28, 0.05, 0.28, STEEL, { at: [x, lift + 0.025, z] }), box(0.3, 0.04, 0.3, STEEL, { at: [x, y - 0.22, z] }));
    for (const k of [-1, 1]) if (Math.abs(x) < 7) steel.push(bar([x, y - 0.75, z], [x + k * 0.55, y - 0.12, z], 0.022, STEEL, 1, 5));
    blocks.push(block(x, z, 0.2, 0.2));
  }

  // Strings of bulbs swing from beam to beam above the tables.
  const bulbs = (a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, count: number, drop: number) => {
    const line = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), i / 8).add(new THREE.Vector3(0, -Math.sin((i / 8) * Math.PI) * drop, 0))));
    steel.push(paint(new THREE.TubeGeometry(line, 12, 0.009, 4), '#1a1620'));
    for (let i = 1; i < count; i++) {
      const p = line.getPointAt(i / count);
      steel.push(place(paint(new THREE.CylinderGeometry(0.02, 0.024, 0.06, 7), '#1a1620'), { at: [p.x, p.y - 0.035, p.z] }));
      lamps.push(place(paint(new THREE.SphereGeometry(0.045, 9, 7), i % 4 ? '#ffce8c' : '#ffa277', 2), { at: [p.x, p.y - 0.1, p.z] }));
    }
  };
  for (const [x0, x1] of [[-9.4, -3.07], [-3.07, 3.07], [3.07, 9.4]]) bulbs(P(x0, 7, -0.2), P(x1, 7, -0.2), 9, 0.36);
  for (const [x0, x1] of [[-6.15, 0], [0, 6.15]]) bulbs(P(x0, 10.9, -0.2), P(x1, 10.9, -0.2), 9, 0.34);

  // ---- Small lit sign on the corner that faces the gate, where the guitar is hard to see ----
  const plate = (w0: number, w1: number, h: number) => new THREE.Shape([[-w0 / 2, h / 2], [w0 / 2, h / 2], [w1 / 2, -h / 2], [-w1 / 2, -h / 2]].map(([x, y]) => new THREE.Vector2(x, y)));
  const turn = Math.atan2(CANOPY.front - CANOPY.bend, CANOPY.half - CANOPY.frontHalf);
  const corner: [number, number] = [(CANOPY.half + CANOPY.frontHalf) / 2, (CANOPY.bend + CANOPY.front) / 2];
  const board = matrixOf({ at: [corner[0] + Math.sin(turn) * 0.14, canopyAt(corner[1]) + 0.82, corner[1] + Math.cos(turn) * 0.14], turn: [0, turn, 0] });
  body.push(paint(new THREE.ExtrudeGeometry(plate(2.5, 1.9, 1.5), { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }).translate(0, 0, -0.1), '#211a30').applyMatrix4(board));
  const edge = plate(2.34, 1.76, 1.34).getPoints();
  edge.forEach((p, i) => {
    const q = edge[(i + 1) % edge.length];
    if (p.distanceTo(q) > 0.01) lamps.push(bar([p.x, p.y, 0.09], [q.x, q.y, 0.09], 0.024, '#ffdcb8', 1.8, 7).applyMatrix4(board));
  });
  for (const [text, y, h] of [['Snack', 0.27, 0.92], ['Bar', -0.33, 0.84]] as const) {
    const word = neonText(text, '"Oleo Script"', '#46e0e6', h, 1.15);
    word.position.set(0, y, 0.1).applyMatrix4(board);
    word.rotation.y = turn;
    group.add(word);
  }

  const lit = (parts: THREE.BufferGeometry[]) => bakeRoom(parts, TERRACE_LAMPS, '#5a4a66', open);
  const shell = new THREE.Mesh(merge(body), solid);
  shell.castShadow = shell.receiveShadow = true;
  group.add(
    shell,
    new THREE.Mesh(lit(steel), room),
    new THREE.Mesh(lay(merge(wood), 'wood'), grained('wood', full)),
    new THREE.Mesh(lay(merge(stone), 'stone'), grained('stone', full)),
    new THREE.Mesh(merge(lamps), glow),
  );

  const slant = Math.hypot(half - frontHalf, front - bend);
  const floors: Floor[] = [
    { ...block(0, (back + bend) / 2, half * 2, bend - back), lift },
    { ...block(0, (bend + front) / 2, frontHalf * 2, front - bend), lift },
    ...[-1, 1].map((k): Floor => {
      const n = [(front - bend) / slant, (half - frontHalf) / slant];
      return { ...block(k * ((half + frontHalf) / 2 - n[0] * 1.2), (bend + front) / 2 - n[1] * 1.2, slant, 2.4), turn: k * Math.atan2(front - bend, half - frontHalf), lift };
    }),
  ];
  const roofs: Block[] = [block(0, (CANOPY.back + CANOPY.bend) / 2, CANOPY.half * 2, CANOPY.bend - CANOPY.back + 0.1), block(0, (CANOPY.bend + CANOPY.front) / 2, (CANOPY.frontHalf + 0.9) * 2, CANOPY.front - CANOPY.bend)];
  return { group, blocks, floors, roofs };
}
