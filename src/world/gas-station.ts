import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GAS_STATION } from '../config';
import { makeOutfitters } from './outfitters';
import { C } from './palette';
import { ISLAND, makePumps, ROUND, type Forecourt } from './pumps';
import { bakeRoom, block, frame, glassPane, panel, poster, type Building, type Lamp } from './room';
import { makeShop, type RoomSize } from './shop';
import { bar, box, merge, neonText, paint, place, rng } from './util';

/**
 * Art Deco gas station with pumps out in front, under a canopy whose ceiling is
 * one big sunburst of amber glass. Its front is +Z. The left door leads to the
 * shop, the right one to Sunny's dressing room, and an arch joins the two.
 * The rooms themselves are in shop.ts and outfitters.ts.
 */
const HALL = { left: -8.6, right: 9.4, back: -9.2, middle: 0.8 };
const WALL_TOP = 4.05;
const BAND_TOP = 5;
const CANOPY = { left: -16.5, right: 11, back: -0.9, front: 13.5, under: 4.4, top: 5.3, corner: 5.5 };
const DEPTH = -HALL.back;
const MID_Z = HALL.back / 2;
const FLOOR = 0.16;
const CEILING = 3.25;
const DOOR_HEIGHT = 2.45;
const ARCH = { from: -3, to: -0.2, top: 2.55 };
const SHOP: RoomSize & { x: number } = { x: (HALL.left + HALL.middle) / 2, w: HALL.middle - HALL.left, d: DEPTH, floor: FLOOR, ceiling: CEILING, door: { x: 0, width: 2 }, arch: ARCH };
const DRESSING: RoomSize & { x: number } = { x: (HALL.middle + HALL.right) / 2, w: HALL.right - HALL.middle, d: DEPTH, floor: FLOOR, ceiling: CEILING, door: { x: -0.5, width: 2 }, arch: ARCH };
/** Four islands of two pumps around the lit column, and two more pumps by the big column at the far end. */
const ISLANDS = [[-5.3, 4.7], [5.9, 4.7], [-5.3, 9.9], [5.9, 9.9]].map(([x, z]) => ({ x, z }));
const FAR_END = { x: -12.1, z: 7.3 };
const MIDDLE = { x: 0.3, z: 7.3 };
const NEAR_END = { x: 9.5, z: 7.3 };
/** Pumps turn their hoses away from each other. */
const pair = ({ x, z }: { x: number; z: number }, apart: number) => [-1, 1].map((s) => ({ x: x + s * apart, z, turn: s < 0 ? Math.PI : 0 }));
const FORECOURT: Forecourt = { islands: ISLANDS, posts: ISLANDS, round: FAR_END, pumps: [...ISLANDS.flatMap((i) => pair(i, 1.35)), ...pair(FAR_END, 1.85)] };

const PINK = '#edc4ae';
const PALE = '#cfdbe4';
const TILE = '#cf5f38';
const BAND = '#d0662f';
const BRONZE = '#5b3a42';
const PLASTER = '#e9e6e2';
const AMBER = ['#ffb04e', '#ffa53f', '#ffbd66', '#f59a38'];

/** A rectangle with its own rounding at each corner: front left, front right, back right, back left. */
function slabShape(x0: number, x1: number, z0: number, z1: number, [fl, fr, br, bl]: number[]) {
  // Shapes are drawn flat, so the drawing's Y is the world's -Z.
  const s = new THREE.Shape();
  s.moveTo(x0 + fl, -z1);
  s.lineTo(x1 - fr, -z1);
  if (fr) s.absarc(x1 - fr, -z1 + fr, fr, -Math.PI / 2, 0, false);
  s.lineTo(x1, -z0 - br);
  if (br) s.absarc(x1 - br, -z0 - br, br, 0, Math.PI / 2, false);
  s.lineTo(x0 + bl, -z0);
  if (bl) s.absarc(x0 + bl, -z0 - bl, bl, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, -z1 + fl);
  if (fl) s.absarc(x0 + fl, -z1 + fl, fl, Math.PI, Math.PI * 1.5, false);
  s.closePath();
  return s;
}
const deck = (s: THREE.Shape, y0: number, y1: number, color: string) => paint(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 18 }).rotateX(-Math.PI / 2).translate(0, y0, 0), color);
const canopy = (grow: number) => slabShape(CANOPY.left - grow, CANOPY.right + grow, CANOPY.back, CANOPY.front + grow, [CANOPY.corner + grow, CANOPY.corner + grow, 0, 0]);
const hallRoof = (grow: number) => slabShape(HALL.left - grow, HALL.right + grow, HALL.back - grow, 0.3, [0.2, 0.2, 1, 1.4 + grow]);
const annexRoof = (grow: number) => slabShape(HALL.right - 0.5, 12.9 + grow, HALL.back + 0.1 - grow, -2 + grow, [0.1, 1.1, 1.1, 0]);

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
  return paint(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -depth / 2), color);
}

/** Flat triangles with one color each, seen from both sides. */
class Facets {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  add(points: THREE.Vector3Tuple[], color: string, boost = 1) {
    const c = new THREE.Color(color).multiplyScalar(boost);
    for (let i = 1; i < points.length - 1; i++) for (const q of [points[0], points[i], points[i + 1], points[0], points[i + 1], points[i]]) {
      this.pos.push(...q);
      this.col.push(c.r, c.g, c.b);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

export function makeGasStation(solid: THREE.Material, glow: THREE.Material, room: THREE.Material, env: THREE.Texture, full: boolean) {
  const group = new THREE.Group();
  group.position.set(GAS_STATION.x, 0, GAS_STATION.z);
  group.rotation.y = GAS_STATION.turn;
  /** Lit by daylight and the movie. */
  const body: THREE.BufferGeometry[] = [];
  /** Lit by the lamps under the canopy. */
  const yard: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const yardLight: Lamp[] = [];
  const rand = rng(1931);
  const V = (v: THREE.Vector3Tuple) => new THREE.Vector3(...v);
  const amber = () => AMBER[Math.floor(rand() * AMBER.length)];

  // ---- Ground and roofs ----
  body.push(deck(slabShape(CANOPY.left - 0.9, 12, 0, CANOPY.front + 0.9, [6.2, 6.2, 0, 0]), -0.1, 0.07, '#8a7386'));
  body.push(deck(hallRoof(0.25), -0.1, 0.14, '#7d6b88'), deck(annexRoof(0.1), -0.1, 0.12, '#7d6b88'));
  const band = (shape: (grow: number) => THREE.Shape, y: number) => {
    body.push(deck(shape(0.55), y, y + 0.14, BRONZE), deck(shape(0.5), y + 0.14, y + 0.84, BAND), deck(shape(0.6), y + 0.84, y + 0.97, BRONZE), deck(shape(0.1), y + 0.97, y + 1.12, '#4d3a66'));
  };
  band(hallRoof, WALL_TOP);
  band(annexRoof, 3.45);
  body.push(deck(canopy(-0.1), CANOPY.under + 0.02, CANOPY.under + 0.2, C.cream), deck(canopy(0), CANOPY.under + 0.2, CANOPY.top, BAND), deck(canopy(0.1), CANOPY.top, CANOPY.top + 0.12, '#e9eef2'), deck(canopy(-0.6), CANOPY.top + 0.12, CANOPY.top + 0.28, '#4d3a66'));
  /** A line along the canopy's edge, from back left to back right. */
  const edge = (grow: number, y: number) => new THREE.CatmullRomCurve3(canopy(grow).getSpacedPoints(90).filter((p) => p.y < 0.3).map((p) => new THREE.Vector3(p.x, y, -p.y)).sort((a, b) => Math.atan2(a.z + 2, a.x + 2.7) - Math.atan2(b.z + 2, b.x + 2.7)), false, 'centripetal');
  for (const y of [0.36, 0.53, 0.7]) body.push(paint(new THREE.TubeGeometry(edge(0.03, CANOPY.under + y), 110, 0.03, 5), '#f0d9bd'));
  lamps.push(paint(new THREE.TubeGeometry(edge(0.06, CANOPY.under + 0.1), 110, 0.045, 6), '#ffb27c', 1.7));
  // Rails that sweep round the canopy's corners.
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const cx = s < 0 ? CANOPY.left + CANOPY.corner : CANOPY.right - CANOPY.corner;
    const r = CANOPY.corner - 0.5 - i * 0.12;
    const line = Array.from({ length: 15 }, (_, k) => {
      const a = (k / 14) * (Math.PI / 2);
      return new THREE.Vector3(cx + s * Math.sin(a) * r, CANOPY.top + 0.42 + i * 0.3, CANOPY.front - CANOPY.corner + Math.cos(a) * r);
    });
    line.unshift(line[0].clone().add(V([-s * 4.5, 0, 0])));
    line.push(line[line.length - 1].clone().add(V([0, 0, -5.5])));
    body.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, false, 'centripetal'), 50, 0.06, 6), i === 1 ? C.turquoise : '#e9eef2'));
    if (i === 2) for (const k of [1, 5, 9, 13, 16]) body.push(bar([line[k].x, CANOPY.top + 0.1, line[k].z], line[k].toArray() as THREE.Vector3Tuple, 0.035, C.steelLight));
  }

  // ---- The canopy's ceiling: a sunburst of amber glass ----
  const rim = canopy(-0.55).getSpacedPoints(160).map((p) => new THREE.Vector2(p.x, -p.y));
  const heart = new THREE.Vector2(MIDDLE.x - 1.6, 0.25);
  const reach = (a: number) => {
    const d = new THREE.Vector2(Math.cos(a), Math.sin(a));
    let best = 0;
    for (let i = 0; i < rim.length; i++) {
      const p = rim[i].clone().sub(heart);
      const q = rim[(i + 1) % rim.length].clone().sub(heart);
      const e = q.clone().sub(p);
      const k = d.cross(e);
      if (Math.abs(k) < 1e-6) continue;
      const t = p.cross(e) / k;
      const u = p.cross(d) / k;
      if (t > 0 && u >= -0.001 && u <= 1.001) best = Math.max(best, t);
    }
    return best;
  };
  const glass = new Facets();
  const plaster = new Facets();
  const rays = 30;
  const steps = [0.07, 0.2, 0.37, 0.56, 0.75, 0.91];
  const point = (i: number, k: number): THREE.Vector3Tuple => {
    const a = THREE.MathUtils.lerp(0.06, Math.PI - 0.06, i / rays);
    const r = reach(a) * steps[k];
    return [heart.x + Math.cos(a) * r, CANOPY.under - 0.02, heart.y + Math.sin(a) * r];
  };
  for (let i = 0; i < rays; i++) for (let k = 0; k < steps.length - 1; k++) {
    const cell = [point(i, k), point(i + 1, k), point(i + 1, k + 1), point(i, k + 1)];
    // Every few rays a lilac pane breaks the amber, like the gaps between sunbeams.
    if ((i % 6 === 2 || i % 6 === 3) && k % 2 === 1) plaster.add(cell, '#b9a8cf');
    else if ((i + k) % 2) glass.add([cell[0], cell[1], cell[2]], amber(), 0.78), glass.add([cell[0], cell[2], cell[3]], amber(), 0.96);
    else glass.add([cell[0], cell[1], cell[3]], amber(), 0.96), glass.add([cell[1], cell[2], cell[3]], amber(), 0.78);
    yard.push(bar(cell[0], cell[3], k ? 0.045 : 0.03, BRONZE, 1, 4), bar(cell[3], cell[2], k === steps.length - 2 ? 0.08 : 0.04, BRONZE, 1, 4));
  }
  // A border of small triangles runs all the way around, between two bronze lines.
  const border = 84;
  const onRim = (i: number, k: number): THREE.Vector3Tuple => {
    const a = THREE.MathUtils.lerp(0.06, Math.PI - 0.06, i / border);
    const far = reach(a) * k;
    return [heart.x + Math.cos(a) * far, CANOPY.under - 0.02, heart.y + Math.sin(a) * far];
  };
  for (let i = 0; i < border; i++) {
    glass.add([onRim(i, 0.925), onRim(i + 0.5, 0.985), onRim(i + 1, 0.925)], amber(), 0.95);
    plaster.add([onRim(i + 0.5, 0.985), onRim(i + 1, 0.925), onRim(i + 1.5, 0.985)], '#8a5a44');
    yard.push(bar(onRim(i, 0.995), onRim(i + 1, 0.995), 0.06, BRONZE, 1, 4));
  }
  lamps.push(glass.build());
  yard.push(plaster.build());
  for (const [x, z] of [[-13.5, 3.5], [-14, 8.6], [-9.6, 10.6], [-8, 2.4], [-5.3, 6.2], [-2.4, 9.9], [-0.9, 2.2], [0.3, 11.5], [4.6, 2], [5.9, 6.2], [5.9, 11.2], [9.3, 3], [9, 9.6], [-8.8, 6.6]]) yardLight.push({ at: [x, 3.9, z], color: '#ffc07a', power: 0.62 });

  // ---- Columns ----
  // The middle one is lit from inside and opens into a fan at the top.
  const mx = MIDDLE.x;
  const PUMP_Z = MIDDLE.z;
  yard.push(place(paint(new THREE.CylinderGeometry(0.55, 0.65, 0.4, 24), BRONZE), { at: [mx, 0.27, PUMP_Z] }), place(paint(new THREE.CylinderGeometry(0.17, 0.17, CANOPY.under, 16), BRONZE), { at: [mx, CANOPY.under / 2, PUMP_Z] }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    lamps.push(box(0.1, 2.5, 0.04, amber(), { at: [mx + Math.sin(a) * 0.19, 1.75, PUMP_Z + Math.cos(a) * 0.19], turn: [0, a, 0] }, 1.1));
  }
  for (const [y, r] of [[0.52, 0.3], [3.02, 0.3], [3.16, 0.26]]) yard.push(place(paint(new THREE.TorusGeometry(r, 0.035, 8, 24), C.gold), { at: [mx, y, PUMP_Z], turn: [Math.PI / 2, 0, 0] }));
  const petals = new Facets();
  for (let t = 0; t < 2; t++) for (let i = 0; i < 20; i++) {
    const at = (k: number, v: number): THREE.Vector3Tuple => {
      const a = (k / 20) * Math.PI * 2;
      const r = (0.22 + v * v * (t ? 0.95 : 0.6)) * (1 + (Math.abs(Math.sin(k * Math.PI * 0.5)) - 0.5) * 0.14 * v);
      return [mx + Math.sin(a) * r, (t ? 3.45 : 3.1) + v * (t ? 0.85 : 0.5), PUMP_Z + Math.cos(a) * r];
    };
    for (let k = 0; k < 4; k++) petals.add([at(i, k / 4), at(i + 1, k / 4), at(i + 1, (k + 1) / 4), at(i, (k + 1) / 4)], i % 2 ? '#8c5f4e' : '#c08a5c');
  }
  yard.push(petals.build());
  // Round white columns hold up the ends: checks and orange tiles below, and a bronze crown of open fans.
  const column = ({ x, z }: { x: number; z: number }, r: number, foot: number) => {
    const ring = (y0: number, y1: number, grow: number, color: string, sides = 40) => yard.push(place(paint(new THREE.CylinderGeometry(r + grow, r + grow, y1 - y0, sides, Math.max(1, Math.round((y1 - y0) / 0.5)), true), color), { at: [x, (y0 + y1) / 2, z] }));
    const cap = (y: number, h: number, grow: number, color: string) => yard.push(place(paint(new THREE.CylinderGeometry(r + grow, r + grow, h, 40), color), { at: [x, y, z] }));
    ring(foot, CANOPY.under, 0, PLASTER);
    const around = Math.round((Math.PI * 2 * r) / 0.24);
    const tile = (i: number, y: number, h: number, color: string) => {
      const a = ((i + 0.5) / around) * Math.PI * 2;
      yard.push(place(paint(new THREE.PlaneGeometry(((Math.PI * 2 * r) / around) * 0.94, h), color), { at: [x + Math.sin(a) * (r + 0.02), y, z + Math.cos(a) * (r + 0.02)], turn: [0, a, 0] }));
    };
    ring(foot, 1.46, 0.008, '#7c3423');
    for (let i = 0; i < around; i++) {
      for (let k = 0; k < 2; k++) tile(i, foot + 0.09 + k * 0.16, 0.155, (i + k) % 2 ? '#35538a' : PALE);
      for (let k = 0; k < 4; k++) tile(i, foot + 0.45 + k * 0.205, 0.195, ['#cf5f38', '#c5552f', '#d86b41', '#bd4f2c'][Math.floor(rand() * 4)]);
    }
    for (const [y, h, grow, color] of [[foot + 0.03, 0.06, 0.07, BRONZE], [1.48, 0.07, 0.06, BRONZE], [1.55, 0.03, 0.04, C.gold], [3.28, 0.06, 0.05, C.gold], [3.36, 0.1, 0.08, BRONZE], [CANOPY.under - 0.06, 0.12, 0.62, BRONZE]] as const) cap(y, h, grow, color);
    // The crown.
    const crown = new Facets();
    const folds = 36;
    for (let i = 0; i < folds; i++) for (let k = 0; k < 4; k++) {
      const at = (n: number, v: number): THREE.Vector3Tuple => {
        const a = (n / folds) * Math.PI * 2;
        const far = r + 0.05 + v * v * 0.52 * (1 + (Math.abs(Math.sin((n * Math.PI) / 4)) - 0.5) * 0.3 * v);
        return [x + Math.sin(a) * far, 3.42 + v * (0.86 - 0.1 * (1 - Math.abs(Math.sin((n * Math.PI) / 4)))), z + Math.cos(a) * far];
      };
      crown.add([at(i, k / 4), at(i + 1, k / 4), at(i + 1, (k + 1) / 4), at(i, (k + 1) / 4)], i % 2 ? '#7a4f4c' : '#b47d58');
    }
    yard.push(crown.build());
    for (let i = 0; i < 9; i++) yard.push(place(paint(new THREE.SphereGeometry(0.05, 10, 8), C.gold), { at: [x + Math.sin(i * 0.698 + 0.35) * (r + 0.08), 3.44, z + Math.cos(i * 0.698 + 0.35) * (r + 0.08)] }));
    // A drain pipe with its clamps.
    const px = x + Math.sin(2.4) * (r + 0.13);
    const pz = z + Math.cos(2.4) * (r + 0.13);
    yard.push(bar([px, foot, pz], [px, 3.3, pz], 0.07, BRONZE, 1, 12));
    for (const y of [1.1, 2.1, 3.1]) yard.push(place(paint(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 14), '#7a5240'), { at: [px, y, pz] }));
  };
  column(FAR_END, 0.95, 0.31);
  column(NEAR_END, 0.8, 0.07);

  // ---- Pumps, two on each island ----
  group.add(makePumps(env, glow, full, FORECOURT));

  // ---- Walls ----
  const H = WALL_TOP;
  const doors = [SHOP, DRESSING].map((r) => r.x + r.door.x);
  const openings = [HALL.left, ...doors.flatMap((x) => [x - 1, x + 1]), HALL.right];
  body.push(box(HALL.right - HALL.left, H, 0.3, PALE, { at: [(HALL.left + HALL.right) / 2, H / 2, HALL.back] }));
  for (const x of [HALL.left, HALL.right]) body.push(box(0.3, H, DEPTH, PALE, { at: [x, H / 2, MID_Z] }));
  for (const [a, b] of [[HALL.back, MID_Z + ARCH.from], [MID_Z + ARCH.to, 0]]) body.push(box(0.26, CEILING, b - a, PINK, { at: [HALL.middle, CEILING / 2, (a + b) / 2] }));
  body.push(box(0.26, CEILING - ARCH.top, ARCH.to - ARCH.from, PINK, { at: [HALL.middle, (CEILING + ARCH.top) / 2, MID_Z + (ARCH.from + ARCH.to) / 2] }));
  // The arch has a wooden surround, seen from both rooms.
  for (const z of [ARCH.from, ARCH.to]) body.push(box(0.36, ARCH.top, 0.12, '#8a4b33', { at: [HALL.middle, ARCH.top / 2, MID_Z + z] }));
  body.push(box(0.36, 0.14, ARCH.to - ARCH.from + 0.24, '#8a4b33', { at: [HALL.middle, ARCH.top, MID_Z + (ARCH.from + ARCH.to) / 2] }));

  /** Orange wall tiles, each a slightly different shade. */
  const tiled = (x0: number, z0: number, x1: number, z1: number, into: THREE.BufferGeometry[], y0 = 0.1, rows = 3) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    const n = Math.max(1, Math.round(length / 0.42));
    into.push(place(paint(new THREE.PlaneGeometry(length, rows * 0.25), '#7c3423'), { at: [(x0 + x1) / 2, y0 + rows * 0.125, (z0 + z1) / 2], turn: [0, turn, 0] }));
    for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) {
      const k = (i + 0.5) / n;
      into.push(place(paint(new THREE.PlaneGeometry(length / n - 0.025, 0.225), ['#cf5f38', '#c5552f', '#d86b41', '#bd4f2c'][Math.floor(rand() * 4)]), { at: [x0 + (x1 - x0) * k + Math.sin(turn) * 0.006, y0 + 0.125 + r * 0.25, z0 + (z1 - z0) * k + Math.cos(turn) * 0.006], turn: [0, turn, 0] }));
    }
  };
  /** Two rows of blue and white squares under the roof. */
  const checks = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    const n = Math.round(length / 0.26);
    for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) body.push(place(paint(new THREE.PlaneGeometry(length / n, 0.22), (i + r) % 2 ? '#35538a' : '#dfe8ee'), { at: [x0 + ((x1 - x0) * (i + 0.5)) / n, y + r * 0.22, z0 + ((z1 - z0) * (i + 0.5)) / n], turn: [0, turn, 0] }));
  };
  const L = HALL.left - 0.17;
  const R = HALL.right + 0.17;
  const B = HALL.back - 0.17;
  for (const [x0, z0, x1, z1] of [[L, HALL.back, L, -0.9], [R, -1, R, -3.9], [HALL.right, B, HALL.left, B]]) {
    tiled(x0, z0, x1, z1, body);
    checks(x0, z0, x1, z1, 3.52);
  }
  body.push(box(0.5, 0.1, DEPTH, BRONZE, { at: [HALL.left, 0.92, MID_Z] }), box(0.5, 0.1, DEPTH, BRONZE, { at: [HALL.right, 0.92, MID_Z] }), box(HALL.right - HALL.left, 0.1, 0.5, BRONZE, { at: [(HALL.left + HALL.right) / 2, 0.92, HALL.back] }));

  /** A glowing window with rounded corners, in a dark frame. */
  const windowAt = (x: number, y: number, z: number, turn: number, w: number, h: number, cols: number, split = 0.7) => {
    const put = (dx: number, dy: number, d: number): THREE.Vector3Tuple => [x + Math.cos(turn) * dx + Math.sin(turn) * d, y + dy, z - Math.sin(turn) * dx + Math.cos(turn) * d];
    lamps.push(place(paint(new THREE.PlaneGeometry(w, h), '#ffc06a', 0.95), { at: put(0, 0, 0.03), turn: [0, turn, 0] }));
    for (let i = 0; i < 14; i++) lamps.push(place(paint(new THREE.CircleGeometry(0.05 + rand() * 0.12, 7), '#ffd394', 1.02), { at: put((rand() - 0.5) * (w - 0.3), (rand() - 0.5) * (h - 0.3), 0.034), turn: [0, turn, 0] }));
    body.push(place(frame(w - 0.06, h - 0.06, 0.13, 0.14, 0.12, BRONZE, 0.03), { at: put(0, 0, 0.06), turn: [0, turn, 0] }));
    for (let i = 1; i < cols; i++) body.push(box(0.05, h, 0.06, BRONZE, { at: put((i / cols - 0.5) * w, 0, 0.06), turn: [0, turn, 0] }));
    body.push(box(w, 0.06, 0.06, BRONZE, { at: put(0, (split - 0.5) * h, 0.06), turn: [0, turn, 0] }));
  };
  windowAt(L, 2.15, -6.9, -Math.PI / 2, 2.1, 1.5, 2);
  windowAt(L, 2.15, -3.9, -Math.PI / 2, 2.1, 1.5, 2);
  for (const x of [-6.4, -2.4, 3.4, 7]) windowAt(x, 2.15, B, Math.PI, 2.1, 1.5, x > 0 ? 3 : 2);
  /** Two round windows, one over the other. */
  const portholes = (x: number, z: number, turn: number) => {
    const ox = Math.sin(turn);
    const oz = Math.cos(turn);
    for (const y of [1.65, 2.85]) {
      lamps.push(place(paint(new THREE.CircleGeometry(0.34, 26), '#ffc676', 1), { at: [x + ox * 0.04, y, z + oz * 0.04], turn: [0, turn, 0] }));
      body.push(place(paint(new THREE.TorusGeometry(0.37, 0.075, 10, 30), BRONZE), { at: [x + ox * 0.05, y, z + oz * 0.05], turn: [0, turn, 0] }));
      for (const a of [0.5, 1.1, 1.7]) body.push(place(paint(new THREE.TorusGeometry(a * 0.2, 0.012, 4, 20), '#9a5f3a'), { at: [x + ox * 0.05, y - 0.03, z + oz * 0.05], turn: [0, turn, 0] }));
    }
    body.push(box(0.9, 0.07, 0.2, BRONZE, { at: [x + ox * 0.05, 2.25, z + oz * 0.05], turn: [0, turn, 0] }));
  };
  portholes(R, -2.35, Math.PI / 2);
  portholes(L, -1.75, -Math.PI / 2);

  // ---- Shop front ----
  const pane = (a: number, b: number) => {
    const w = b - a;
    const x = (a + b) / 2;
    for (const k of [0, 0.5, 1]) yard.push(box(k === 0.5 ? 0.07 : 0.16, 1.92, 0.16, BRONZE, { at: [a + 0.08 + k * (w - 0.16), 1.9, 0] }));
    yard.push(box(w, 0.12, 0.2, BRONZE, { at: [x, 2.86, 0] }));
    for (let i = 0; i < 6; i++) yard.push(box(w - 0.2, 0.04, 0.035, '#a98a9a', { at: [x, 2.42 + i * 0.07, 0.02] }));
    group.add(glassPane(w, 1.9, { at: [x, 1.9, 0] }));
  };
  for (let i = 0; i < openings.length; i += 2) {
    const a = openings[i];
    const b = openings[i + 1];
    const w = b - a;
    yard.push(box(w, 0.86, 0.3, TILE, { at: [(a + b) / 2, 0.43, 0] }), box(w, 0.1, 0.46, BRONZE, { at: [(a + b) / 2, 0.92, 0] }));
    tiled(a, 0.156, b, 0.156, yard);
  }
  pane(HALL.left + 0.8, doors[0] - 1.05);
  pane(doors[0] + 1.05, HALL.middle - 0.75);
  pane(HALL.middle + 0.75, doors[1] - 1.05);
  pane(doors[1] + 1.05, HALL.right - 1.25);
  // Plaster above the windows, and the solid stretches between them.
  yard.push(box(HALL.right - HALL.left, H - 2.9, 0.28, PINK, { at: [(HALL.left + HALL.right) / 2, (H + 2.9) / 2, 0] }), panel(HALL.right - HALL.left, H - 2.9, PINK, { at: [(HALL.left + HALL.right) / 2, (H + 2.9) / 2, 0.145] }));
  for (const [a, b] of [[HALL.left, HALL.left + 0.8], [HALL.middle - 0.75, HALL.middle + 0.75], [HALL.right - 1.25, HALL.right]]) yard.push(box(b - a, 2, 0.28, PINK, { at: [(a + b) / 2, 1.95, 0] }), panel(b - a, 2, PINK, { at: [(a + b) / 2, 1.95, 0.145] }));
  // A row of open fans holds up the canopy.
  const fans = new Facets();
  for (let n = 0; n < 15; n++) {
    const x = -8 + n * 1.235;
    if (Math.abs(x - HALL.middle) < 0.75) continue;
    for (let i = 0; i < 14; i++) {
      const at = (k: number, r: number): THREE.Vector3Tuple => {
        const a = ((k / 14) * 2 - 1) * 1.36;
        return [x + Math.sin(a) * r * 0.66, 3.78 + Math.cos(a) * r * 0.58, 0.18 + r * r * 0.5 + (k % 2 ? 0.05 : 0) * r];
      };
      for (const [r0, r1] of [[0.1, 0.55], [0.55, 1]]) fans.add([at(i, r0), at(i + 1, r0), at(i + 1, r1), at(i, r1)], i % 2 ? '#7a4f4c' : '#b47d58');
    }
    yard.push(place(paint(new THREE.SphereGeometry(0.085, 10, 8), C.gold), { at: [x, 3.78, 0.22] }));
  }
  yard.push(fans.build());

  /** A name board with pointed ends and a lamp at each side. */
  const board = (x: number, text: string, w: number, color: string) => {
    const s = new THREE.Shape();
    [[-w / 2 - 0.45, 0], [-w / 2, 0.27], [w / 2, 0.27], [w / 2 + 0.45, 0], [w / 2, -0.27], [-w / 2, -0.27]].forEach(([px, py], i) => (i ? s.lineTo(px, py) : s.moveTo(px, py)));
    yard.push(paint(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 2 }), BRONZE).translate(x, 3.26, 0.17));
    const sign = neonText(text, '700 "Barlow Condensed"', color, 0.72, 1.25);
    sign.position.set(x, 3.27, 0.31);
    group.add(sign);
    for (const k of [-1, 1]) {
      lamps.push(place(paint(new THREE.SphereGeometry(0.07, 12, 8), '#ffe0ac', 1.7), { at: [x + k * (w / 2 + 0.16), 3.26, 0.32] }));
      yardLight.push({ at: [x + k * (w / 2 + 0.16), 3.2, 0.9], color: '#ffc78c', power: 0.4 });
    }
  };
  board(doors[0], 'ROUTE NINE', 2.5, C.gold);
  board(doors[1], 'HIGH NOON OUTFITTERS', 4.1, '#ffd9a0');

  // ---- Corner bays of leaded amber glass ----
  const bay = (cx: number, cz: number, r: number) => {
    body.push(place(paint(new THREE.CylinderGeometry(r - 0.04, r - 0.04, 3.1, 28), '#4f2b2c'), { at: [cx, 2.4, cz] }));
    body.push(place(paint(new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.82, 30), TILE), { at: [cx, 0.45, cz] }));
    for (const [y, h, grow, c] of [[0.92, 0.12, 0.14, BRONZE], [3.55, 0.14, 0.12, BRONZE], [3.8, 0.5, 0.04, PINK], [4, 0.1, 0.12, C.gold]] as const) body.push(place(paint(new THREE.CylinderGeometry(r + grow, r + grow, h, 30), c), { at: [cx, y, cz] }));
    const cells = 26;
    let y = 1.02;
    while (y < 3.4) {
      const h = Math.min([0.24, 0.4, 0.3, 0.52][Math.floor(rand() * 4)], 3.46 - y);
      let i = 0;
      while (i < cells) {
        const span = Math.min(1 + Math.floor(rand() * 3), cells - i);
        const shade = amber();
        for (let k = 0; k < span; k++) {
          const a = ((i + k + 0.5) / cells) * Math.PI * 2;
          const wide = ((Math.PI * 2 * r) / cells) * (k === span - 1 ? 0.82 : 1.03);
          lamps.push(place(paint(new THREE.PlaneGeometry(wide, h - 0.045), shade, 0.78), { at: [cx + Math.sin(a) * (r + 0.01), y + h / 2, cz + Math.cos(a) * (r + 0.01)], turn: [0, a, 0] }));
        }
        i += span;
      }
      y += h;
    }
  };
  bay(HALL.right + 0.25, -0.1, 1.2);
  bay(HALL.left - 0.2, -0.1, 0.95);

  // ---- Ribbed pylon between the doors, sweeping back over the roof ----
  body.push(place(paint(new RoundedBoxGeometry(1.36, 0.95, 0.72, 3, 0.1), '#b8cbd8'), { at: [HALL.middle, 0.48, 0.3] }));
  for (let i = -2; i <= 2; i++) {
    const x = HALL.middle + i * 0.235;
    const top = 7.5 - Math.abs(i) * 0.24;
    const line = new THREE.CatmullRomCurve3([[x, 0.4, 0.42], [x, 3, 0.42], [x, top - 0.9, 0.42], [x, top - 0.25, 0.2], [x, top, -0.5], [x, top, -2.2]].map((v) => V(v as THREE.Vector3Tuple)), false, 'centripetal');
    body.push(paint(new THREE.TubeGeometry(line, 44, 0.15, 8), i % 2 ? '#a9c0d0' : '#dbe7ee'));
  }

  // ---- Back porch and store room on the right ----
  const ax = (HALL.right + 12.7) / 2;
  const aw = 12.7 - HALL.right;
  const aFront = -4.2;
  const aMid = (HALL.back + aFront) / 2;
  const aLong = aFront - HALL.back;
  body.push(box(aw, 3.5, aLong, PALE, { at: [ax, 1.75, aMid] }));
  tiled(12.71, aFront, 12.71, HALL.back, body);
  tiled(HALL.right, aFront + 0.01, 12.7, aFront + 0.01, body);
  checks(12.71, aFront, 12.71, HALL.back, 2.98);
  checks(HALL.right + 0.2, aFront + 0.01, 12.7, aFront + 0.01, 2.98);
  for (const [x, z] of [[12.66, aFront + 0.02], [12.66, HALL.back + 0.02], [12.55, -2.25]]) {
    body.push(place(paint(new THREE.CylinderGeometry(0.2, 0.2, 3.5, 14), BRONZE), { at: [x, 1.75, z] }), place(paint(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 14), TILE), { at: [x, 0.45, z] }));
  }
  windowAt(12.72, 2.05, aMid, Math.PI / 2, 2.2, 1.35, 3);
  windowAt(HALL.right + 2.35, 2.05, aFront + 0.02, 0, 0.9, 1.35, 1);
  // The porch door, with arcs in its glass, and three steps with a rail.
  const px = HALL.right + 1;
  body.push(box(1.16, 2.35, 0.08, BRONZE, { at: [px, 1.68, aFront + 0.03] }), box(0.98, 2.16, 0.1, '#6b4a50', { at: [px, 1.66, aFront + 0.05] }));
  lamps.push(place(paint(new THREE.PlaneGeometry(0.74, 0.95), '#ffc676', 1), { at: [px, 2.14, aFront + 0.11] }));
  for (const r of [0.2, 0.36, 0.52]) for (const s of [-1, 1]) body.push(place(paint(new THREE.TorusGeometry(r, 0.014, 4, 14, Math.PI / 2), BRONZE), { at: [px + s * 0.37, 1.67, aFront + 0.12], turn: [0, s > 0 ? Math.PI : 0, 0] }));
  body.push(place(paint(new THREE.SphereGeometry(0.045, 10, 8), C.gold), { at: [px + 0.36, 1.42, aFront + 0.14] }));
  for (let i = 0; i < 3; i++) body.push(box(1.7, 0.17, 0.38 * (3 - i), '#a58fa3', { at: [px, 0.15 + i * 0.16, aFront + 0.19 * (3 - i)] }));
  for (const k of [0.3, 1]) body.push(bar([px + 0.82, 0.1, aFront + k], [px + 0.82, 1.35 - k * 0.3, aFront + k], 0.025, BRONZE));
  body.push(bar([px + 0.82, 1.32, aFront + 0.1], [px + 0.82, 1.02, aFront + 1.1], 0.03, BRONZE));
  lamps.push(place(paint(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14), '#ffe0ac', 1.5), { at: [ax, 3.42, -3] }));

  // ---- Tower ----
  const tx = HALL.middle;
  const tz = -3;
  const base = BAND_TOP;
  const step = (x: number, w: number, h: number, z: number, d: number, color: string, round: { left?: number; right?: number }) => body.push(fin(w, h, d, color, round).translate(tx + x, base, tz + z));
  step(0, 2.7, 7.6, 0, 1.3, '#f3ece2', { left: 0.9, right: 0.9 });
  for (const s of [-1, 1]) {
    step(s * 1.72, 0.95, 6.1, 0, 1.1, '#dfe7ec', s < 0 ? { left: 0.7 } : { right: 0.7 });
    lamps.push(bar([tx + s * 1.3, base + 0.3, tz + 0.72], [tx + s * 1.3, base + 6.6, tz + 0.72], 0.045, C.coral, 1.9), bar([tx + s * 2.14, base + 0.3, tz + 0.62], [tx + s * 2.14, base + 5.2, tz + 0.62], 0.045, C.coral, 1.9));
    // Wings carved with a rising sun, like the screen's crown.
    const wx = tx + s * 4;
    body.push(fin(3.5, 4.9, 1.4, '#86aebb', s < 0 ? { left: 1.1, right: 0.3 } : { left: 0.3, right: 1.1 }).translate(wx, base - 0.2, tz - 0.2));
    for (const side of [1, -1]) {
      const z = tz - 0.2 + side * 0.78;
      body.push(fin(2.9, 3.9, 0.1, '#4b7888', s < 0 ? { left: 0.9, right: 0.2 } : { left: 0.2, right: 0.9 }).translate(wx, base + 0.3, z));
      for (let i = 0; i < 7; i++) {
        const a = ((i + 0.5) / 7) * Math.PI;
        body.push(bar([wx + Math.cos(a) * 0.5, base + 0.75 + Math.sin(a) * 0.5, z + side * 0.08], [wx + Math.cos(a) * 1.28, base + 0.75 + Math.sin(a) * (i === 3 ? 3 : 2.3), z + side * 0.08], 0.065, i % 2 ? '#b6d8d6' : C.cream));
      }
      body.push(place(paint(new THREE.SphereGeometry(0.4, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.gold), { at: [wx, base + 0.72, z + side * 0.05], scale: [1, 1, 0.3] }));
    }
  }
  body.push(place(paint(new THREE.CylinderGeometry(0.62, 0.68, 6.4, 22), '#54404f'), { at: [tx + 1.2, base + 3.2, tz - 1.2] }), place(paint(new THREE.CylinderGeometry(0.72, 0.72, 0.2, 22), C.steelLight), { at: [tx + 1.2, base + 6.3, tz - 1.2] }));
  body.push(bar([tx, base + 7.5, tz], [tx, base + 10.3, tz], 0.055, C.steelLight, 1, 6));
  for (const y of [8.3, 8.8, 9.3]) body.push(bar([tx - 0.24, base + y, tz], [tx + 0.24, base + y, tz], 0.03, C.steelLight));
  lamps.push(place(paint(new THREE.SphereGeometry(0.12, 12, 8), C.coral, 2.2), { at: [tx, base + 10.4, tz] }));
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
    }, { at: [tx, base + 4.5, tz + 0.72] }, 0.78),
  );
  // Big letters standing on the canopy.
  const gas = neonText('GAS', '700 "Barlow Condensed"', C.coral, 3.6, 1.4);
  gas.position.set(-5.4, CANOPY.top + 1.35, CANOPY.front - 1.1);
  const line = neonText('FUEL  ·  COLD DRINKS  ·  NEW OUTFITS', '600 "Barlow Condensed"', '#ffe3b8', 0.9, 1.05);
  line.position.set(-2.4, CANOPY.under + 0.56, CANOPY.front + 0.07);
  group.add(gas, line);

  // ---- The two rooms ----
  const shop = makeShop(SHOP, room, glow, full);
  const dressing = makeOutfitters(DRESSING, room, glow, full);
  shop.group.position.set(SHOP.x, 0, MID_Z);
  dressing.group.position.set(DRESSING.x, 0, MID_Z);
  group.add(shop.group, dressing.group);

  // ---- Glass doors that part in the middle ----
  const doorways = doors.map((x) => ({
    room: 'gasStation' as const,
    amount: 0,
    block: block(x, 0.05, 2, 0.4),
    panels: [-1, 1].map((s) => {
      const leaf = new THREE.Group();
      const mid = DOOR_HEIGHT / 2;
      const arcs = [0.32, 0.58, 0.84, 1.1].flatMap((r) => [0, 1].map((low) => place(paint(new THREE.TorusGeometry(r * 0.8, 0.016, 4, 18, Math.PI / 2), C.gold), { at: [-s * 0.47, low ? -mid + 0.2 : 0.15, 0.01], turn: [0, s > 0 ? 0 : Math.PI, 0] })));
      leaf.add(
        new THREE.Mesh(
          merge([
            ...[-1, 1].map((k) => box(0.07, DOOR_HEIGHT, 0.06, BRONZE, { at: [k * 0.465, 0, 0] })),
            box(1, 0.09, 0.06, BRONZE, { at: [0, mid - 0.045, 0] }),
            box(1, 0.2, 0.06, BRONZE, { at: [0, -mid + 0.1, 0] }),
            box(0.05, 0.5, 0.14, C.gold, { at: [-s * 0.37, -0.1, 0] }),
            ...arcs,
          ]),
          solid,
        ),
        glassPane(0.9, DOOR_HEIGHT - 0.2, {}),
      );
      const home = new THREE.Vector3(x + s * 0.5, FLOOR + mid, 0.2);
      leaf.position.copy(home);
      group.add(leaf);
      return { mesh: leaf, slide: new THREE.Vector3(s * 0.94, 0, 0), home };
    }),
  }));

  const shell = new THREE.Mesh(merge(body), solid);
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell, new THREE.Mesh(merge(lamps), glow), new THREE.Mesh(bakeRoom(yard, yardLight, '#54425f', { x: 99, z: 99, y0: -9, y1: 99 }), room));

  // Warm light on the forecourt, painted instead of calculated.
  const pool = poster(2, 2, (g, w, h) => {
    const f = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    f.addColorStop(0, 'rgb(255,190,120)');
    f.addColorStop(0.5, 'rgb(128,80,50)');
    f.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  }, { at: [-2.6, 0.1, 7], turn: [-Math.PI / 2, 0, 0], scale: [17.5, 10.5, 1] }, 0.5);
  Object.assign(pool.material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  pool.renderOrder = 2;
  group.add(pool);

  const shift = <T extends { x: number; z: number }>(b: T, x: number) => ({ ...b, x: b.x + x, z: b.z + MID_Z });
  const long = (x: number, z0: number, z1: number, w = 0.4) => block(x, (z0 + z1) / 2, w, z1 - z0);
  const stage = shift(dressing.stage, DRESSING.x);
  const building: Building = {
    group,
    blocks: [
      block((HALL.left + HALL.right) / 2, HALL.back, HALL.right - HALL.left, 0.4),
      long(HALL.left, HALL.back, 0),
      long(HALL.right, HALL.back, 0),
      long(HALL.middle, HALL.back, MID_Z + ARCH.from),
      long(HALL.middle, MID_Z + ARCH.to, 0),
      ...[0, 2, 4].map((i) => block((openings[i] + openings[i + 1]) / 2, 0, openings[i + 1] - openings[i], 0.4)),
      block(HALL.middle, 0.35, 1.4, 0.8),
      block(HALL.right + 0.25, -0.1, 2.1, 2.1),
      block(HALL.left - 0.2, -0.1, 1.7, 1.7),
      block(ax, aMid, aw + 0.2, aLong + 0.1),
      block(px, aFront + 0.55, 1.7, 1.1),
      block(12.55, -2.25, 0.5, 0.5),
      block(mx, PUMP_Z, 1.1, 1.1),
      block(NEAR_END.x, NEAR_END.z, 1.7, 1.7),
      ...ISLANDS.map(({ x, z }) => block(x, z, ISLAND.long + 0.1, ISLAND.deep + 0.1)),
      block(FAR_END.x, FAR_END.z, ROUND.long + 0.1, ROUND.deep + 0.1),
      ...shop.blocks.map((b) => shift(b, SHOP.x)),
      ...dressing.blocks.map((b) => shift(b, DRESSING.x)),
    ],
    floors: [{ ...block((HALL.left + HALL.right) / 2, MID_Z, HALL.right - HALL.left + 0.6, DEPTH + 0.5), lift: FLOOR }, { ...block(stage.x, stage.z, 1.4, 1.4), lift: dressing.stage.y }],
    roofs: [
      block((CANOPY.left + CANOPY.right) / 2, (CANOPY.back + CANOPY.front) / 2, CANOPY.right - CANOPY.left, CANOPY.front - CANOPY.back),
      block((HALL.left + HALL.right) / 2, MID_Z, HALL.right - HALL.left + 1, DEPTH + 1),
      block(ax, -5.6, aw + 0.8, 7.6),
    ],
    doors: doorways,
    tick: dressing.tick,
  };
  return { ...building, mirror: dressing.mirror, seat: shift(dressing.seat, DRESSING.x), stage, view: shift(dressing.view, DRESSING.x) };
}
