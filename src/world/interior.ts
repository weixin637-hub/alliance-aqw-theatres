import * as THREE from 'three';
import { BLACK, block, CARBON, CHROME, colorOf, finish, RUBBER, STEEL, VOID, type Body, type Finish, type Parts } from './bodywork';
import { clamp01, lerp, matrixOf } from './util';

/**
 * What people see from the seats: dashboard, dials, screens, steering wheel, console,
 * door cards and seats. Three ideas, all our own: a digital cockpit with light lines,
 * a sporty one with round dials and vents, and a lounge with wood and twin screens;
 * and the chrome dashboards of the 1950s for the cars in the lot.
 */
export type Mood = 'digital' | 'dials' | 'lounge' | 'chrome';
export interface Cabin {
  mood: Mood;
  from: number;
  to: number;
  floor: number;
  /** Where the hood ends and the windshield starts. */
  cowl: number;
  /** Seat rows, with the height of the cushion and whether it is one bench. */
  rows: { x: number; z: number; y: number; bench?: boolean }[];
  leather: string;
  /** The middle of each seat, and the seams. */
  insert: string;
  piping: string;
  dash: string;
  /** The band across the dashboard. */
  trim: Finish;
  carpet: string;
  /** The color of the light lines. */
  light: string;
}
type V3 = THREE.Vector3Tuple;

/** A small flat workspace: pieces are placed on it by width, height and distance in front. */
class Board {
  readonly m: THREE.Matrix4;
  constructor(private readonly parts: Parts, at: V3, turn: V3) {
    this.m = matrixOf({ at, turn });
  }
  private move(geo: THREE.BufferGeometry, at: V3, turn: V3) {
    return geo.applyMatrix4(matrixOf({ at, turn })).applyMatrix4(this.m);
  }
  put(geo: THREE.BufferGeometry, skin: 'paint' | Finish, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]) {
    this.parts.put(this.move(geo, at, turn), skin);
  }
  light(geo: THREE.BufferGeometry, color: string, power: number, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]) {
    this.parts.light(this.move(geo, at, turn), color, power);
  }
  box(w: number, h: number, d: number, r: number, skin: 'paint' | Finish, at: V3, turn?: V3) {
    this.put(block(w, h, d, r, this.parts.fine), skin, at, turn);
  }
  /** A bright line from one spot to another. */
  stroke(a: [number, number], b: [number, number], wide: number, color: string, power: number, out = 0.002) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.light(new THREE.PlaneGeometry(d, wide), color, power, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, out], [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]);
  }
  point(x: number, y: number, z: number): V3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.m).toArray();
  }
}

/** A smooth surface through rows of points. Neighboring rows of one finish share their light. */
function sheet(parts: Parts, rows: V3[][], skinOf: (row: number) => Finish) {
  const wide = rows[0].length;
  for (let a = 0; a < rows.length - 1; ) {
    const skin = skinOf(a);
    let b = a + 1;
    while (b < rows.length - 1 && skinOf(b) === skin) b++;
    const g = new THREE.BufferGeometry();
    const idx: number[] = [];
    for (let r = 0; r < b - a; r++) for (let i = 0; i < wide - 1; i++) {
      const q = r * wide + i;
      idx.push(q, q + wide, q + 1, q + 1, q + wide, q + wide + 1);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.slice(a, b + 1).flat(2), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    parts.put(g, skin);
    a = b;
  }
}
const shade = (f: Finish, k: number): Finish => ({ ...f, color: '#' + new THREE.Color(f.color).multiplyScalar(k).getHexString() });

export function cabin(parts: Parts, body: Body, c: Cabin) {
  const leather = finish(c.leather, 0.46);
  const insert = finish(c.insert, 0.55);
  const seamed = finish(c.piping, 0.6);
  const dash = finish(c.dash, 0.62);
  const metal = c.mood === 'chrome' ? CHROME : STEEL;
  const old = c.mood === 'chrome';
  const fine = parts.fine;
  const card = (z: number): [number, number, number] => { const e = body.on(z, 7); return [e.x - 0.056, e.y, e.z]; };

  // ---- Door cards, sills and floor: everything below the windows ----
  const steps = parts.n(16, 6);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const shades = [leather, leather, insert, shade(leather, 0.8), finish(c.carpet, 0.95), finish(c.carpet, 0.95)].map(colorOf);
  for (let i = 0; i <= steps; i++) {
    const e = body.on(lerp(c.from, c.to, i / steps), 7);
    const ring = [[e.x - 0.012, e.y - 0.004], [e.x - 0.05, e.y - 0.03], [e.x - 0.06, lerp(c.floor, e.y, 0.52)], [e.x - 0.04, lerp(c.floor, e.y, 0.42)], [e.x - 0.07, c.floor], [0, c.floor]];
    for (const s of [1, -1]) ring.forEach((p, k) => {
      pos.push(s * p[0], p[1], e.z);
      col.push(...shades[k]);
    });
    if (i < steps) for (const s of [0, 1]) for (let k = 0; k < 5; k++) {
      const a = (i * 2 + s) * 6 + k;
      idx.push(a, a + 1, a + 12, a + 1, a + 13, a + 12);
    }
  }
  for (const i of [0, steps]) for (let k = 1; k < 5; k++) {
    const a = i * 12 + k;
    idx.push(a, a + 1, a + 6, a + 1, a + 7, a + 6);
  }
  const tub = new THREE.BufferGeometry();
  tub.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tub.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  tub.setIndex(idx);
  const loose = tub.toNonIndexed();
  loose.computeVertexNormals();
  parts.raw('trim', loose);

  // ---- The dashboard: one soft shape from the windshield to the knees ----
  const front = c.from + 0.16;
  const [doorX, doorY] = card(front + 0.1);
  const brim = (k: number) => {
    const p = body.on(c.cowl - 0.006, 9 - Math.abs(k) * 2 - 0.001, -0.004);
    return [Math.sign(k) * p.x, p.y, p.z] as V3;
  };
  const crest = brim(0)[1];
  const top = Math.min(crest - 0.015, doorY + 0.055);
  const across = parts.n(20, 8);
  const ks = Array.from({ length: across + 1 }, (_, i) => (i / across) * 2 - 1);
  const wrap = old ? 0.02 : 0.085;
  /** The dash bends towards the driver at both ends. */
  const at = (k: number, y: number, z: number): V3 => [k * (doorX + 0.03), y, front + z + wrap * k * k];
  const rows: V3[][] = [
    ks.map(brim),
    ks.map((k) => { const b = brim(k); return [lerp(b[0], k * doorX, 0.5), lerp(b[1], top, 0.62), lerp(b[2], front + wrap * k * k, 0.55)] as V3; }),
    ks.map((k) => at(k, top, 0.07)),
    ks.map((k) => at(k, top - 0.006, 0.13)),
    ks.map((k) => at(k, top - 0.026, 0.162)),
    ks.map((k) => at(k, top - 0.05, 0.158)),
    ks.map((k) => at(k, top - 0.052, 0.144)),
    ks.map((k) => at(k, top - 0.096, 0.14)),
    ks.map((k) => at(k, top - 0.098, 0.154)),
    ks.map((k) => at(k, top - 0.17, 0.166)),
    ks.map((k) => at(k, top - 0.235, 0.14)),
    ks.map((k) => at(k, top - 0.3, 0.05)),
  ];
  const lower = old ? shade(leather, 0.92) : shade(leather, 0.95);
  const skins = [dash, dash, dash, dash, dash, dash, c.trim, dash, lower, lower, shade(dash, 0.6)];
  sheet(parts, rows, (r) => skins[r]);
  if (fine) {
    // Stitching along the lip, and a thin line under the trim: light in new cars, metal in old ones.
    parts.rod(ks.map((k) => at(k, top - 0.0235, 0.1615)), 0.0016, seamed, 4);
    const line = ks.map((k) => at(k * 0.985, top - 0.1, 0.157));
    if (old) parts.rod(line, 0.005, CHROME, 5);
    else parts.light(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p))), 30, 0.0026, 4), c.light, 0.85);
  }

  const lx = -c.rows[0].x;
  const ahead = (k: number) => wrap * k * k;
  const lk = lx / (doorX + 0.03);

  // ---- Small building blocks ----
  /** A round dial: bright ticks, a needle and a ring. `go` says how far the needle has moved, from 0 to 1. */
  const dial = (b: Board, x: number, y: number, r: number, go: number, ink = '#f4efe6', red = true) => {
    b.put(new THREE.CircleGeometry(r, parts.n(28, 10)), BLACK, [x, y, 0.001]);
    b.put(new THREE.TorusGeometry(r, r * 0.085, parts.n(7, 4), parts.n(32, 12)), metal, [x, y, 0.003]);
    if (!fine) return b.light(new THREE.RingGeometry(r * 0.66, r * 0.78, 14), ink, 0.35, [x, y, 0.003]);
    const n = r > 0.04 ? 21 : 11;
    for (let i = 0; i < n; i++) {
      const a = lerp(1.25, -0.25, i / (n - 1)) * Math.PI;
      const big = i % 5 === 0;
      b.light(new THREE.PlaneGeometry(big ? r * 0.2 : r * 0.11, r * (big ? 0.05 : 0.03)), red && i > n * 0.78 ? '#ff4a3d' : ink, 0.75, [x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78, 0.003], [0, 0, a]);
    }
    const a = lerp(1.25, -0.25, go) * Math.PI;
    b.light(new THREE.PlaneGeometry(r * 0.72, r * 0.045), '#ff6a3d', 0.9, [x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3, 0.0045], [0, 0, a]);
    b.put(new THREE.CylinderGeometry(r * 0.13, r * 0.15, 0.006, 14), BLACK, [x, y, 0.004], [Math.PI / 2, 0, 0]);
  };
  const vent = (b: Board, x: number, y: number, r: number) => {
    b.put(new THREE.CircleGeometry(r, parts.n(24, 9)), VOID, [x, y, 0.001]);
    b.put(new THREE.TorusGeometry(r, r * 0.16, parts.n(8, 4), parts.n(30, 10)), metal, [x, y, 0.005]);
    if (!fine) return;
    for (const k of [-0.48, 0, 0.48]) b.box(Math.sqrt(1 - k * k) * r * 1.84, r * 0.1, 0.012, 0.002, BLACK, [x, y + k * r, 0.004], [0.5, 0, 0]);
    b.box(r * 0.12, r * 1.5, 0.006, 0.002, BLACK, [x, y, 0.008]);
    b.put(new THREE.SphereGeometry(r * 0.15, 8, 6), metal, [x, y, 0.012]);
  };
  const knob = (b: Board, x: number, y: number, r: number) => {
    b.put(new THREE.CylinderGeometry(r * 0.88, r, 0.02, parts.n(20, 8)), BLACK, [x, y, 0.01], [Math.PI / 2, 0, 0]);
    b.put(new THREE.TorusGeometry(r, r * 0.12, 5, parts.n(22, 9)), metal, [x, y, 0.003]);
    if (fine) b.light(new THREE.PlaneGeometry(r * 0.12, r * 0.6), '#ffffff', 0.7, [x, y + r * 0.45, 0.0212]);
  };
  /** A dark glass screen: a street map with the way home, or a row of tiles. */
  const screen = (b: Board, x: number, y: number, w: number, h: number, kind: 'map' | 'tiles') => {
    b.box(w + 0.014, h + 0.014, 0.014, 0.007, BLACK, [x, y, 0]);
    const z = 0.0078;
    b.light(new THREE.PlaneGeometry(w, h), '#171433', 0.8, [x, y, z]);
    if (!fine) return b.light(new THREE.PlaneGeometry(w * 0.5, h * 0.06), c.light, 0.7, [x, y, z + 0.001]);
    const p = (u: number, v: number): [number, number] => [x + u * w, y + v * h];
    const road = (a: [number, number], d: [number, number], wide: number, color: string, power: number, up = 0.001) => b.stroke(p(...a), p(...d), wide * h, color, power, z + up);
    if (kind === 'map') {
      for (const [a, d] of [[[-0.48, -0.3], [0.1, 0.48]], [[-0.48, 0.2], [0.2, -0.48]], [[-0.2, -0.48], [0.2, 0.48]], [[-0.48, -0.05], [0.24, 0.1]], [[-0.4, 0.48], [0.24, -0.1]], [[-0.48, 0.4], [-0.05, 0.48]]] as [[number, number], [number, number]][]) road(a, d, 0.016, '#6d68b8', 0.55);
      const way: [number, number][] = [[-0.3, -0.46], [-0.2, -0.16], [-0.06, 0.05], [0.02, 0.2], [0.16, 0.42]];
      for (let i = 0; i < way.length - 1; i++) road(way[i], way[i + 1], 0.045, c.light, 0.92, 0.0016);
      b.light(new THREE.CircleGeometry(h * 0.045, 10), '#ffffff', 0.9, [...p(-0.2, -0.16), z + 0.002]);
      // What is playing now, on the right.
      b.light(new THREE.PlaneGeometry(w * 0.2, w * 0.2), '#ff7d5c', 0.7, [...p(0.37, 0.2), z + 0.001]);
      b.light(new THREE.CircleGeometry(w * 0.055, 14), '#ffd98a', 0.85, [...p(0.37, 0.24), z + 0.0015]);
      for (const [v, k] of [[-0.14, 0.18], [-0.24, 0.12]]) road([0.37 - k / 2, v], [0.37 + k / 2, v], 0.032, '#e9e6ff', 0.6);
      for (const u of [-0.07, 0, 0.07]) b.light(new THREE.CircleGeometry(h * 0.032, 3), '#ffffff', 0.7, [...p(0.37 + u, -0.38), z + 0.001]);
    } else {
      const tiles = ['#ff7d5c', '#5fc9e0', '#ffcf6a', '#a98aff', '#6fd0a0', '#f48ac0'];
      tiles.forEach((color, i) => b.light(new THREE.PlaneGeometry(w * 0.22, h * 0.3), color, 0.5, [...p(-0.3 + (i % 3) * 0.3, i < 3 ? 0.2 : -0.2), z + 0.001]));
      road([-0.42, 0.45], [-0.15, 0.45], 0.03, '#e9e6ff', 0.6);
    }
  };
  /** A digital instrument panel: two arcs, a zero, and a charge bar. */
  const cluster = (b: Board, x: number, y: number, w: number, h: number) => {
    b.box(w + 0.016, h + 0.016, 0.014, 0.01, BLACK, [x, y, 0]);
    const z = 0.0078;
    b.light(new THREE.PlaneGeometry(w, h), '#0f0d24', 0.8, [x, y, z]);
    const r = h * 0.4;
    if (!fine) return b.light(new THREE.RingGeometry(r * 0.8, r, 12), c.light, 0.7, [x, y, z + 0.001]);
    b.light(new THREE.RingGeometry(r * 0.84, r * 0.97, 30, 1, -0.6, Math.PI + 1.2), '#5b6cff', 0.85, [x, y, z + 0.001]);
    b.light(new THREE.RingGeometry(r * 0.84, r * 0.97, 14, 1, 1.9, 1.85), c.light, 0.95, [x, y, z + 0.0015]);
    b.light(new THREE.RingGeometry(r * 0.22, r * 0.32, 18), '#ffffff', 0.9, [x, y + r * 0.05, z + 0.001]);
    for (const s of [1, -1]) {
      for (let i = 0; i < 6; i++) b.stroke([x + s * (w * 0.3 + i * 0.006), y - h * 0.3 + i * h * 0.1], [x + s * (w * 0.43), y - h * 0.3 + i * h * 0.1], h * 0.035, i > 3 ? c.light : '#7f8cff', 0.7, z + 0.001);
    }
  };

  // ---- Instruments in front of the driver, under a hooded visor ----
  const eyeline: V3 = [lx, top - 0.018, front + 0.172 + ahead(lk)];
  const dials = new Board(parts, eyeline, [-0.2, 0, 0]);
  const digital = c.mood === 'digital' || c.mood === 'lounge';
  const [vw, vh] = digital ? [0.19, 0.085] : [0.185, 0.085];
  const visor = (depth: number, grow: number) => Array.from({ length: parts.n(18, 8) + 1 }, (_, i, ) => {
    const a = (i / parts.n(18, 8)) * Math.PI;
    return [lx + Math.cos(a) * (vw + grow), top - 0.05 + Math.pow(Math.sin(a), 0.75) * (vh + grow * 0.6), eyeline[2] + depth] as V3;
  });
  sheet(parts, [visor(-0.15, -0.05), visor(-0.06, 0), visor(0.022, 0.006), visor(0.026, 0), visor(0.018, -0.008), visor(-0.02, -0.012)], (r) => (r < 2 ? dash : r < 4 ? shade(dash, 1.25) : BLACK));
  if (digital) cluster(dials, 0, -0.012, 0.3, 0.105);
  else {
    dials.box(0.34, 0.125, 0.012, 0.03, old ? finish('#1c1a20', 0.3) : CARBON, [0, -0.012, -0.008]);
    dial(dials, -0.082, -0.008, 0.052, 0.12);
    dial(dials, 0.082, -0.008, 0.052, 0.02, '#f4efe6', false);
    dial(dials, 0, 0.018, 0.021, 0.6);
    dial(dials, 0, -0.038, 0.021, 0.75);
  }

  // ---- The middle of the dashboard, and the far side ----
  const face = (k: number, y: number, tilt = -0.1) => new Board(parts, [k * (doorX + 0.03), y, front + 0.158 + ahead(k)], [tilt, -Math.atan(2 * wrap * k) * 0.9, 0]);
  if (c.mood === 'dials') {
    const mid = face(0, top - 0.055, -0.16);
    mid.box(0.34, 0.1, 0.03, 0.03, CARBON, [0, 0.008, -0.006]);
    for (const x of [-0.108, 0, 0.108]) vent(mid, x, 0.01, 0.041);
    const stack = new Board(parts, [0, top - 0.185, front + 0.186], [-0.22, 0, 0]);
    stack.box(0.3, 0.2, 0.05, 0.02, dash, [0, 0, -0.03]);
    screen(stack, 0, 0.028, 0.23, 0.115, 'map');
    for (const x of [-0.085, 0, 0.085]) knob(stack, x, -0.066, 0.019);
  } else if (c.mood === 'digital') {
    const stack = new Board(parts, [0.02, top - 0.13, front + 0.205], [-0.3, -0.12, 0]);
    screen(stack, 0, 0, 0.27, 0.19, 'map');
    const keys = new Board(parts, [0, top - 0.262, front + 0.2], [-0.7, 0, 0]);
    keys.box(0.24, 0.04, 0.02, 0.008, CARBON, [0, 0, -0.004]);
    if (fine) for (let i = -3; i <= 3; i++) keys.box(0.024, 0.02, 0.012, 0.004, i ? BLACK : finish('#b3202c', 0.35), [i * 0.031, 0, 0.008]);
    for (const k of [0.62, 0.86]) { const b = face(k, top - 0.074); b.box(0.13, 0.026, 0.008, 0.004, VOID, [0, 0, 0]); if (fine) for (const y of [-0.005, 0.005]) b.box(0.126, 0.002, 0.008, 0.001, STEEL, [0, y, 0.002]); }
  } else if (c.mood === 'lounge') {
    const wide = new Board(parts, [0.05, top - 0.03, front + 0.178], [-0.16, 0, 0]);
    screen(wide, 0.02, -0.012, 0.3, 0.12, 'map');
    screen(face(0.62, top - 0.04, -0.14), 0, 0, 0.26, 0.085, 'tiles');
    const row = new Board(parts, [0.06, top - 0.165, front + 0.172], [-0.05, 0, 0]);
    for (const x of [-0.13, 0, 0.13]) { row.box(0.105, 0.045, 0.014, 0.008, CHROME, [x, 0, 0]); row.box(0.092, 0.033, 0.016, 0.005, VOID, [x, 0, 0]); if (fine) for (let i = -1; i <= 1; i++) row.box(0.092, 0.003, 0.014, 0.001, CHROME, [x, i * 0.01, 0.003]); }
    row.box(0.38, 0.02, 0.012, 0.005, metal, [0, -0.05, 0.002]);
    if (fine) for (let i = -4; i <= 4; i++) row.box(0.03, 0.012, 0.012, 0.003, BLACK, [i * 0.04, -0.05, 0.005]);
  } else {
    // A radio with a glowing dial, push buttons and two knobs; a clock; and a glove box.
    const radio = new Board(parts, [0.02, top - 0.098, front + 0.166], [-0.06, 0, 0]);
    radio.box(0.3, 0.1, 0.022, 0.012, CHROME, [0, 0, 0]);
    radio.box(0.2, 0.082, 0.024, 0.006, finish('#221c22', 0.4), [0, 0, 0.001]);
    radio.light(new THREE.PlaneGeometry(0.17, 0.026), '#ffcf8a', 0.62, [0, 0.018, 0.0142]);
    if (fine) {
      for (let i = 0; i < 13; i++) radio.box(0.0014, i % 3 ? 0.008 : 0.016, 0.001, 0.0003, BLACK, [-0.078 + i * 0.013, 0.018, 0.015]);
      radio.light(new THREE.PlaneGeometry(0.003, 0.024), '#ff3d2e', 0.95, [0.028, 0.018, 0.0158]);
      for (let i = -2; i <= 2; i++) radio.box(0.03, 0.016, 0.014, 0.004, finish('#f3e6d2', 0.35), [i * 0.036, -0.02, 0.016]);
    }
    for (const s of [1, -1]) knob(radio, s * 0.124, 0, 0.018);
    dial(face(0.36, top - 0.072, -0.08), 0, 0, 0.032, 0.35, '#ffe0a8', false);
    const box = face(0.68, top - 0.165, 0.06);
    box.box(0.34, 0.095, 0.014, 0.012, leather, [0, 0, 0.002]);
    box.box(0.05, 0.016, 0.014, 0.006, CHROME, [0, 0.028, 0.014]);
    if (fine) for (const y of [-0.05, 0.05]) box.box(0.34, 0.003, 0.016, 0.001, CHROME, [0, y, 0.002]);
  }
  // Vents at both ends.
  for (const k of [-0.9, 0.9]) vent(face(k, top - 0.074), 0, 0, old ? 0.022 : 0.03);

  // ---- Steering wheel ----
  const hub: V3 = [lx, top - 0.055, front + 0.315 + ahead(lk)];
  const w = new Board(parts, hub, [-0.4, 0, 0]);
  const R = old ? 0.182 : 0.165;
  const loop = (r: number, flat: number, from = 0, to = Math.PI * 2, count = 40) => Array.from({ length: count + 1 }, (_, i) => {
    const a = lerp(from, to, i / count);
    return new THREE.Vector3(Math.cos(a) * r, Math.max(Math.sin(a) * r, -r * flat), 0);
  });
  const tube = (p: THREE.Vector3[], r: number, skin: Finish, sides = 8) => w.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), parts.n(p.length * 1.3, 14), r, parts.n(sides, 5)), skin);
  if (old) {
    tube(loop(R, 2), 0.0105, finish('#f5ead8', 0.28));
    // Finger grooves at the sides, a horn ring and a jeweled button.
    if (fine) for (const a of [0, Math.PI]) tube(loop(R, 2, a - 0.3, a + 0.3, 8), 0.0125, finish(c.insert, 0.35));
    tube(loop(R * 0.6, 2, Math.PI * 0.94, Math.PI * 2.06, 20), 0.0048, CHROME, 6);
    for (const a of [-0.12, Math.PI + 0.12, -Math.PI / 2]) w.box(R * 0.96, 0.02, 0.012, 0.005, CHROME, [Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, -0.006], [0, 0, a]);
    w.put(new THREE.SphereGeometry(0.042, parts.n(20, 9), parts.n(12, 6), 0, Math.PI * 2, 0, Math.PI / 2), CHROME, [0, 0, -0.004], [Math.PI / 2, 0, 0]);
    w.put(new THREE.SphereGeometry(0.022, 14, 8), finish(c.insert, 0.15), [0, 0, 0.032]);
  } else {
    const hide = finish('#1d1a20', 0.5);
    const flat = c.mood === 'lounge' ? 2 : 0.8;
    tube(loop(R, flat), 0.0155, hide, 10);
    if (fine) {
      for (const a of [0.15, Math.PI - 0.15]) tube(loop(R, flat, a - 0.42, a + 0.42, 10), 0.0178, c.mood === 'dials' ? leather : finish('#2b2730', 0.75), 10);
      tube(loop(R - 0.0155, flat, 0, Math.PI * 2, 44), 0.0014, seamed, 4);
      // A mark at twelve o'clock.
      tube(loop(R, 2, Math.PI / 2 - 0.06, Math.PI / 2 + 0.06, 4), 0.0162, seamed, 8);
    }
    for (const a of [0.06, Math.PI - 0.06]) {
      w.box(R * 0.72, 0.03, 0.012, 0.005, metal, [Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6 - 0.006, -0.008], [0, 0, a]);
      w.box(0.046, 0.022, 0.012, 0.006, BLACK, [Math.cos(a) * R * 0.56, Math.sin(a) * R * 0.56 - 0.004, 0.002], [0, 0, a]);
      if (fine) for (const k of [-0.012, 0, 0.012]) w.light(new THREE.CircleGeometry(0.0028, 8), c.light, 0.7, [Math.cos(a) * R * 0.56 + k, Math.sin(a) * R * 0.56 - 0.004, 0.0085]);
    }
    for (const x of [-0.019, 0.019]) w.box(0.013, R * 0.72, 0.01, 0.004, metal, [x * 1.1, -R * 0.52, -0.008], [0, 0, -x * 4]);
    w.box(0.098, 0.082, 0.04, 0.02, hide, [0, 0, 0]);
    w.put(new THREE.TorusGeometry(0.018, 0.0022, 6, parts.n(20, 9)), metal, [0, 0, 0.0205]);
    w.put(new THREE.CircleGeometry(0.0155, 5), metal, [0, 0, 0.0208]);
  }
  parts.rod([hub, [lx, hub[1] - 0.07, front + 0.08]], 0.027, shade(dash, 0.8), 10);
  if (fine) for (const s of [1, -1]) {
    const tip = w.point(s * 0.118, s > 0 ? 0.025 : 0.01, -0.04);
    parts.rod([w.point(s * 0.02, 0, -0.045), tip], 0.0048, old ? CHROME : BLACK, 6);
    parts.put(new THREE.SphereGeometry(old ? 0.011 : 0.008, 10, 8), old ? finish('#f5ead8', 0.3) : BLACK, tip);
  }

  // ---- Console between the seats ----
  const first = c.rows[0];
  if (!first.bench) {
    const end = Math.min(c.to - 0.05, c.rows[c.rows.length - 1].z + 0.2);
    const rest = c.floor + Math.min(0.32, first.y - c.floor + 0.12);
    const spine: [number, number][] = [[front + 0.06, top - 0.24], [front + 0.17, top - 0.28], [front + 0.3, rest - 0.03], [front + 0.42, rest - 0.05], [first.z - 0.02, rest - 0.04], [first.z + 0.02, rest], [end, rest]];
    const half = Math.min(0.115, first.x - 0.235);
    sheet(parts, spine.map(([z, y]) => [[-half - 0.01, c.floor, z], [-half - 0.004, y - 0.03, z], [-half + 0.014, y, z], [half - 0.014, y, z], [half + 0.004, y - 0.03, z], [half + 0.01, c.floor, z]] as V3[]), () => shade(dash, 1.1));
    const deck = new Board(parts, [0, rest - 0.043, front + 0.36], [-Math.PI / 2, 0, 0]);
    deck.box(half * 2 - 0.045, 0.24, 0.01, 0.006, c.trim, [0, -0.035, 0.002]);
    if (c.mood === 'digital') {
      // A red start button under its guard, and two paddles.
      deck.put(new THREE.CylinderGeometry(0.02, 0.022, 0.016, parts.n(20, 9)), finish('#b3202c', 0.25), [0, 0.04, 0.012], [Math.PI / 2, 0, 0]);
      if (fine) deck.light(new THREE.RingGeometry(0.0235, 0.0265, 24), '#ff4a3d', 0.9, [0, 0.04, 0.0078]);
      for (const x of [-0.022, 0.022]) deck.box(0.016, 0.045, 0.024, 0.005, metal, [x, -0.035, 0.014]);
    } else if (c.mood === 'lounge') {
      deck.put(new THREE.CylinderGeometry(0.03, 0.033, 0.024, parts.n(26, 10)), CHROME, [0, 0.03, 0.014], [Math.PI / 2, 0, 0]);
      deck.put(new THREE.CylinderGeometry(0.025, 0.025, 0.027, parts.n(22, 9)), BLACK, [0, 0.03, 0.014], [Math.PI / 2, 0, 0]);
      deck.box(0.028, 0.06, 0.034, 0.01, CHROME, [0, -0.045, 0.02]);
    } else {
      // A real gear lever, with a leather boot.
      deck.put(new THREE.TorusGeometry(0.036, 0.004, 6, parts.n(24, 10)), CHROME, [0, 0.03, 0.009]);
      deck.put(new THREE.ConeGeometry(0.034, 0.07, parts.n(18, 8), 1, true), finish('#1d1719', 0.7), [0, 0.03, 0.04], [Math.PI / 2, 0, 0]);
      parts.rod([deck.point(0, 0.03, 0.05), deck.point(0, 0.02, 0.115)], 0.0065, CHROME, 8);
      parts.put(new THREE.SphereGeometry(0.023, parts.n(16, 8), parts.n(12, 6)), finish('#17131a', 0.2), deck.point(0, 0.018, 0.125));
      if (fine) parts.put(new THREE.TorusGeometry(0.0145, 0.002, 5, 16), CHROME, deck.point(0, 0.014, 0.142), [Math.PI / 2, 0, 0]);
    }
    if (half > 0.08) for (const s of [1, -1]) {
      deck.put(new THREE.TorusGeometry(0.031, 0.004, 6, parts.n(24, 10)), metal, [s * 0.036, -0.125, 0.008]);
      deck.put(new THREE.CircleGeometry(0.03, parts.n(20, 9)), VOID, [s * 0.036, -0.125, 0.0078]);
    }
    parts.box(half * 2 + 0.01, 0.045, 0.3, 0.02, leather, [0, rest + 0.014, first.z + 0.19]);
    if (fine) for (const s of [1, -1]) parts.box(0.0025, 0.046, 0.28, 0.001, seamed, [s * (half - 0.016), rest + 0.0145, first.z + 0.19]);
  }

  // ---- Door cards: armrest, handle, switches, loudspeaker and a line of light ----
  for (const s of [1, -1]) c.rows.forEach((row, n) => {
    const z0 = n ? row.z - 0.3 : front + 0.16;
    const z1 = row.z + 0.16;
    const along = (t: number, up: number, out: number): V3 => { const [x, y, z] = card(lerp(z0, z1, t)); return [s * (x - out), lerp(c.floor, y, up), z]; };
    const mid = along(0.56, 0.6, 0.03);
    parts.box(0.075, 0.05, (z1 - z0) * 0.72, 0.022, leather, mid);
    const line = [0.02, 0.3, 0.6, 0.98].map((t) => along(t, 0.84, 0.004));
    if (old) parts.rod(line, 0.006, CHROME, 5, 8);
    else if (fine) parts.light(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p))), 10, 0.0026, 4), c.light, 0.85);
    parts.rod([along(0.3, 0.73, 0.0), along(0.34, 0.735, 0.022), along(0.52, 0.735, 0.022), along(0.56, 0.73, 0.0)], 0.0065, metal, 6, 10);
    if (!fine) return;
    const sp = along(0.14, 0.27, -0.006);
    parts.put(new THREE.CircleGeometry(0.07, 26), finish('#1a171d', 0.9), sp, [0, (-s * Math.PI) / 2, 0]);
    for (const r of [0.072, 0.05, 0.03]) parts.put(new THREE.TorusGeometry(r, r > 0.06 ? 0.005 : 0.0016, 5, 26), metal, sp, [0, Math.PI / 2, 0]);
    if (old) {
      // A crank for the window.
      const hubAt = along(0.72, 0.47, -0.004);
      const end: V3 = [hubAt[0] - s * 0.014, hubAt[1] - 0.02, hubAt[2] - 0.085];
      parts.rod([[hubAt[0] - s * 0.012, hubAt[1], hubAt[2]], end], 0.007, CHROME, 6);
      parts.put(new THREE.SphereGeometry(0.014, 10, 8), finish('#f5ead8', 0.3), [end[0] - s * 0.014, end[1], end[2]]);
      // Pleats below the armrest.
      for (let i = 0; i < 9; i++) parts.rod([along(0.3 + i * 0.075, 0.1, -0.012), along(0.3 + i * 0.075, 0.38, -0.016)], 0.002, seamed, 4);
    } else {
      for (let i = 0; i < 3; i++) parts.box(0.022, 0.012, 0.026, 0.004, BLACK, [mid[0] - s * 0.008, mid[1] + 0.028, mid[2] - 0.1 + i * 0.036]);
      parts.rod([0.02, 0.35, 0.68, 0.98].map((t) => along(t, 0.79, 0.003)), 0.0016, seamed, 4, 8);
    }
  });

  // ---- Seats ----
  c.rows.forEach((row) => {
    const chair = (x: number, wide: number, flutes: number) => {
      const tall = row.bench ? 0.47 : 0.58;
      const seat = new Board(parts, [x, row.y, row.z - 0.05], [-Math.PI / 2 + 0.05, 0, 0]);
      const back = new Board(parts, [x, row.y - 0.03, row.z + 0.33], [0.2, 0, 0]);
      const soft = row.bench ? 0.05 : 0.045;
      seat.box(wide, 0.6, 0.17, 0.07, leather, [0, 0, -0.095]);
      back.box(wide, tall, 0.14, 0.06, leather, [0, tall / 2, 0.05]);
      // The padded middle: rolls side by side, or a quilt.
      const inner = row.bench ? wide - 0.1 : wide - 0.15;
      if (c.mood === 'lounge') {
        seat.box(inner, 0.5, 0.05, 0.02, insert, [0, 0.01, -0.02]);
        back.box(inner, tall - 0.12, 0.05, 0.02, insert, [0, tall / 2, -0.018]);
        if (fine) for (const [b, h, z, y] of [[seat, 0.5, 0.0058, 0.01], [back, tall - 0.12, -0.0438, tall / 2]] as const) {
          const n = Math.round(h / 0.075);
          for (let i = -n; i <= n; i++) for (const d of [1, -1]) {
            // Each diagonal of the quilt, cut off at the edges.
            const line = (v: number): [number, number] => [v, d * v + i * 0.075];
            const lo = Math.max(-inner / 2, d > 0 ? -h / 2 - i * 0.075 : i * 0.075 - h / 2);
            const hi = Math.min(inner / 2, d > 0 ? h / 2 - i * 0.075 : i * 0.075 + h / 2);
            if (hi - lo < 0.02) continue;
            const [a, e] = [line(lo), line(hi)];
            b.box(Math.hypot(e[0] - a[0], e[1] - a[1]), 0.0026, 0.0026, 0.001, seamed, [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2 + y, z], [0, 0, (d * Math.PI) / 4]);
          }
        }
      } else {
        const each = inner / flutes;
        for (let i = 0; i < (fine ? flutes : 1); i++) {
          const u = fine ? -inner / 2 + (i + 0.5) * each : 0;
          const skin = row.bench && i % 2 ? shade(insert, 1.12) : insert;
          seat.box(fine ? each * 0.985 : inner, 0.5, soft, 0.02, skin, [u, 0.01, -0.016]);
          back.box(fine ? each * 0.985 : inner, tall - 0.1, soft, 0.02, skin, [u, tall / 2 + 0.005, -0.02]);
        }
      }
      if (row.bench) {
        if (fine) back.box(wide * 0.97, 0.014, 0.014, 0.005, CHROME, [0, tall * 0.96, -0.018]);
        return;
      }
      // Bolsters that hug the sides, with a seam along each.
      for (const k of [1, -1]) {
        back.box(0.085, tall * 0.84, 0.15, 0.04, leather, [k * (wide / 2 - 0.02), tall * 0.45, -0.005], [0, k * 0.28, 0]);
        seat.box(0.085, 0.54, 0.12, 0.04, leather, [k * (wide / 2 - 0.02), 0, -0.022], [0, k * -0.2, 0]);
        if (fine) parts.rod([back.point(k * (wide / 2 - 0.058), 0.06, -0.058), back.point(k * (wide / 2 - 0.06), tall * 0.45, -0.074), back.point(k * (wide / 2 - 0.058), tall * 0.84, -0.056)], 0.003, seamed, 4, 8);
      }
      if (c.mood === 'digital') {
        // A one-piece shell, with slots for the belts.
        back.box(wide + 0.035, tall + 0.17, 0.05, 0.024, CARBON, [0, tall / 2 + 0.07, 0.135]);
        back.box(0.25, 0.17, 0.1, 0.045, leather, [0, tall + 0.05, 0.045]);
        if (fine) for (const k of [1, -1]) back.box(0.06, 0.022, 0.05, 0.008, VOID, [k * 0.075, tall - 0.035, -0.008]);
      } else {
        back.box(0.27, 0.16, 0.1, 0.045, c.mood === 'lounge' ? insert : leather, [0, tall + 0.1, 0.035]);
        for (const k of [1, -1]) parts.rod([back.point(k * 0.06, tall - 0.02, 0.05), back.point(k * 0.06, tall + 0.06, 0.05)], 0.0065, CHROME, 6);
      }
      // The belt and its red buckle.
      if (fine) {
        const o = Math.sign(x);
        const strap = [back.point(o * (wide / 2 + 0.01), tall * 0.98, 0.03), back.point(o * (wide / 2 + 0.03), tall * 0.5, 0.0), seat.point(o * (wide / 2 + 0.03), -0.22, -0.06)];
        for (let i = 0; i < 2; i++) {
          const [a, b] = [new THREE.Vector3(...strap[i]), new THREE.Vector3(...strap[i + 1])];
          const mid = a.clone().add(b).multiplyScalar(0.5);
          const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
          parts.box(0.004, a.distanceTo(b) + 0.01, 0.045, 0.002, RUBBER, mid.toArray(), [turn.x, turn.y, turn.z]);
        }
        seat.box(0.018, 0.05, 0.05, 0.006, finish('#b3202c', 0.35), [-o * (wide / 2 + 0.018), -0.2, 0.02]);
      }
    };
    if (row.bench) chair(0, clamp01(row.x * 2 + 0.58), 14);
    else for (const s of [1, -1]) chair(s * row.x, 0.44, 5);
  });

  // ---- Underfoot: mats with a seam, and the pedals ----
  if (fine) {
    const [fx] = card(front + 0.3);
    for (const s of [1, -1]) {
      const wide = fx - 0.2;
      parts.box(wide, 0.012, 0.42, 0.005, shade(finish(c.carpet, 0.95), 0.7), [s * (0.1 + wide / 2), c.floor + 0.008, front + 0.26]);
      parts.box(wide - 0.03, 0.014, 0.39, 0.005, shade(finish(c.carpet, 0.95), 1.35), [s * (0.1 + wide / 2), c.floor + 0.008, front + 0.26]);
    }
    const count = c.mood === 'digital' || c.mood === 'lounge' ? 2 : 3;
    for (let i = 0; i < count; i++) parts.box(i ? 0.055 : 0.04, i ? 0.05 : 0.11, 0.01, 0.005, metal, [lx + 0.09 - i * 0.085, c.floor + 0.1, front + 0.03], [-0.6, 0, 0]);
  }
}
