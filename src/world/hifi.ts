import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C } from './palette';
import type { Lamp } from './room';
import { box, canvasTexture, curve, loft, matrixOf, merge, paint, place, rng } from './util';

/**
 * Sunny's sound system: two sculpted metal speakers that narrow at the waist, and under the
 * ledge a walnut console with amplifiers, a tuner and a tape machine. All of it is our own
 * design. Everything is measured from the middle of the television, with +Z to the front.
 */
type V3 = THREE.Vector3Tuple;
const WALNUT = ['#6b3524', '#743b28', '#62301f', '#7a402b'];
const DEEP = '#2c1712';
const STEEL = '#f2e9df';
const BRASS = '#e9a94a';
const ONYX = '#3a3238';
const RUBBER = '#1c171d';

/** What polished metal reflects in this room: warm lamps above, a dark band of wall, and the wood floor. */
function shine() {
  return canvasTexture(256, 256, (g) => {
    const f = g.createLinearGradient(0, 0, 0, 256);
    for (const [at, color] of [[0, '#fff3da'], [0.2, '#f0d3a8'], [0.36, '#d9bda0'], [0.45, '#a08078'], [0.53, '#4a3036'], [0.6, '#85503a'], [0.78, '#b8714a'], [0.92, '#4a251c'], [1, '#1f1216']] as const) f.addColorStop(at, color);
    g.fillStyle = f;
    g.fillRect(0, 0, 256, 256);
    const glow = (x: number, y: number, rx: number, ry: number, color: string) => {
      g.save();
      g.translate(x, y);
      g.scale(rx, ry);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      r.addColorStop(0, color);
      r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
    // What stands right in front is soft and dim; lamps and windows make bright streaks at the sides.
    glow(128, 128, 104, 82, 'rgba(206,188,176,.96)');
    glow(128, 104, 74, 22, 'rgba(246,234,218,.55)');
    glow(128, 156, 70, 14, 'rgba(120,84,76,.5)');
    glow(70, 52, 34, 26, 'rgba(255,255,246,1)');
    glow(182, 64, 26, 20, 'rgba(255,250,232,.95)');
    glow(20, 128, 26, 100, 'rgba(255,226,186,.95)');
    glow(238, 120, 22, 96, 'rgba(198,176,232,.9)');
    glow(50, 150, 11, 84, 'rgba(52,30,34,.8)');
    glow(212, 146, 12, 84, 'rgba(36,22,32,.75)');
    glow(128, 236, 70, 18, 'rgba(255,170,96,.5)');
  });
}

let room: THREE.Texture | undefined;
/** Metal as polished as Sunny's speakers, for anything in this room. */
export const polished = () => new THREE.MeshMatcapMaterial({ matcap: (room ??= shine()), vertexColors: true, side: THREE.DoubleSide });

// ---- Printed faces, on one sheet ----
const SIZE = [1024, 512] as const;
const SHEET: Record<string, [x: number, y: number, w: number, h: number]> = { amp: [0, 0, 640, 150], tuner: [0, 156, 640, 150], mixer: [0, 312, 640, 150], tape: [646, 0, 372, 196], meter: [646, 204, 180, 110], badge: [832, 204, 180, 60] };
function drawSheet(g: CanvasRenderingContext2D) {
  const rand = rng(33);
  const at = (name: string, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = SHEET[name];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    draw(w, h);
    g.restore();
  };
  const words = (text: string, x: number, y: number, size: number, color: string, face = '"Barlow Condensed"', weight = 600, align: CanvasTextAlign = 'center') => {
    g.font = `${weight} ${size}px ${face}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, x, y);
  };
  /** Brushed metal. */
  const brushed = (w: number, h: number, top: string, low: string) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, top);
    f.addColorStop(1, low);
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < h * 2.4; i++) {
      g.fillStyle = `rgba(${rand() > 0.5 ? '255,250,240' : '70,50,50'},${rand() * 0.16})`;
      g.fillRect(rand() * w - 60, rand() * h, 60 + rand() * w, 0.8);
    }
  };
  const amberWindow = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = '#1a1116';
    g.beginPath();
    g.roundRect(x - 5, y - 5, w + 10, h + 10, 8);
    g.fill();
    const f = g.createRadialGradient(x + w / 2, y + h, 4, x + w / 2, y + h * 0.7, w * 0.7);
    f.addColorStop(0, '#fff0b8');
    f.addColorStop(0.5, '#ffc45e');
    f.addColorStop(1, '#e08a2c');
    g.fillStyle = f;
    g.fillRect(x, y, w, h);
  };
  at('amp', (w, h) => {
    brushed(w, h, '#e6dccf', '#b3a497');
    words('High Noon', 92, 34, 34, '#7a2a22', '"Oleo Script"', 400);
    words('STEREO AMPLIFIER', 92, 60, 15, '#3a2a2a');
    for (const [x, t] of [[40, 'BASS'], [92, 'MIDDLE'], [144, 'TREBLE']] as const) words(t, x, 136, 12, '#3a2a2a');
    words('VOLUME', 566, 138, 14, '#3a2a2a');
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.75 + i * 0.15);
      g.strokeStyle = '#3a2a2a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(566 + Math.cos(a) * 52, 70 + Math.sin(a) * 52);
      g.lineTo(566 + Math.cos(a) * 58, 70 + Math.sin(a) * 58);
      g.stroke();
    }
  });
  // The scale that both needles swing over.
  at('meter', (w, h) => {
    amberWindow(0, 0, w, h);
    g.strokeStyle = '#3a1a18';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(w / 2, h * 1.12, 92, Math.PI * 1.22, Math.PI * 1.66);
    g.stroke();
    g.strokeStyle = '#c8202a';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(w / 2, h * 1.12, 92, Math.PI * 1.66, Math.PI * 1.78);
    g.stroke();
    ['20', '10', '5', '0', '3'].forEach((t, i) => {
      const a = Math.PI * (1.25 + i * 0.125);
      words(t, w / 2 + Math.cos(a) * 106, h * 1.12 + Math.sin(a) * 106, 17, i > 2 ? '#c8202a' : '#3a1a18');
    });
    words('VU', w / 2, h * 0.72, 22, '#3a1a18', undefined, 700);
  });
  at('tuner', (w, h) => {
    brushed(w, h, '#4a4148', '#2c252d');
    amberWindow(150, 22, 340, 62);
    for (let i = 0; i <= 40; i++) {
      g.fillStyle = '#3a1a18';
      g.fillRect(166 + i * 7.7, 62, 1.6, i % 5 ? 8 : 15);
    }
    ['55', '60', '70', '90', '110', '140', '160'].forEach((t, i) => words(t, 176 + i * 48, 44, 20, '#3a1a18'));
    words('ROUTE NINE RADIO', 320, 108, 20, '#f0d8a8', undefined, 700);
    for (const [x, t] of [[70, 'TUNING'], [570, 'BALANCE']] as const) words(t, x, 134, 14, '#f0d8a8');
  });
  at('mixer', (w, h) => {
    brushed(w, h, '#e6dccf', '#b3a497');
    ['MOVIE', 'RADIO', 'TAPE', 'HOWDY'].forEach((t, i) => words(t, 74 + i * 76, 122, 17, '#3a2a2a', undefined, 700));
    for (let i = 0; i < 5; i++) {
      const x = 398 + i * 48;
      g.fillStyle = '#2a1c20';
      g.fillRect(x - 3, 22, 6, 86);
      for (let k = 0; k < 7; k++) g.fillRect(x + 9, 24 + k * 13.5, k % 3 ? 6 : 10, 1.6);
    }
    words('SOUND', 494, 128, 14, '#3a2a2a');
  });
  at('tape', (w, h) => {
    brushed(w, h, '#4a4148', '#241e26');
    words('Lasso', w / 2, 26, 32, '#ffcf7a', '"Oleo Script"', 400);
    words('TAPE', w / 2, 54, 17, '#f0d8a8', undefined, 700);
  });
  at('badge', (w, h) => {
    brushed(w, h, '#f0c070', '#b9782e');
    g.strokeStyle = '#6a3418';
    g.lineWidth = 4;
    g.strokeRect(4, 4, w - 8, h - 8);
    words('Sunny’s Sound', w / 2, h * 0.53, 27, '#5a2416', '"Oleo Script"', 400);
  });
}

export interface HiFi {
  /** Shapes whose light is worked out with the rest of the room. */
  parts: THREE.BufferGeometry[];
  lamps: THREE.BufferGeometry[];
  light: Lamp[];
  group: THREE.Group;
  tick: (time: number) => void;
}

/** `apart` is how far each speaker stands from the middle, and `z` the front of the console. */
export function makeHiFi({ x: X, z: Z, floor: F, apart, sill }: { x: number; z: number; floor: number; apart: number; sill: number }, full: boolean): HiFi {
  const parts: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const light: Lamp[] = [];
  /** Everything that reflects. */
  const metal: THREE.BufferGeometry[] = [];
  const prints: THREE.BufferGeometry[] = [];
  /** Metal with round openings for the speakers: middle and radius of each. */
  const pierced: THREE.BufferGeometry[] = [];
  const holes: THREE.Vector4[] = [];
  const group = new THREE.Group();
  const n = (sides: number) => Math.max(8, Math.round(sides * (full ? 1 : 0.55)));
  const at = (x: number, y: number, z = 0): V3 => [X + x, F + y, Z + z];
  const facing = (geo: THREE.BufferGeometry, color: string, p: V3, turn: V3 = [0, 0, 0]) => metal.push(place(paint(geo, color), { at: p, turn }));
  const turned = (points: [number, number][], sides: number) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n(sides)).rotateX(Math.PI / 2);
  const print = (name: string, w: number, h: number, p: V3) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const [sx, sy, sw, sh] = SHEET[name];
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < 4; i++) uv.setXY(i, (sx + 1 + uv.getX(i) * (sw - 2)) / SIZE[0], 1 - (sy + 1 + (1 - uv.getY(i)) * (sh - 2)) / SIZE[1]);
    prints.push(place(geo, { at: p }));
  };
  /** A round knob with a fluted edge and a mark, turned this far. */
  const knob = (r: number, color: string, p: V3, angle: number) => {
    facing(turned([[r * 1.18, 0], [r * 1.18, 0.006], [r, 0.01], [r * 0.96, 0.034], [r * 0.84, 0.04], [0, 0.04]], 26), color, p);
    for (let i = 0; i < (full ? 16 : 8); i++) facing(new THREE.BoxGeometry(r * 0.16, r * 0.16, 0.024), color, [p[0] + Math.cos(i * 0.3927) * r, p[1] + Math.sin(i * 0.3927) * r, p[2] + 0.02], [0, 0, i * 0.3927]);
    facing(new THREE.BoxGeometry(r * 0.16, r * 0.62, 0.004), color === STEEL ? '#8a2a24' : STEEL, [p[0] - Math.sin(angle) * r * 0.5, p[1] + Math.cos(angle) * r * 0.5, p[2] + 0.041], [0, 0, angle]);
  };

  // ---- The two speakers ----
  const TALL = 2.3;
  const LIFT = 0.13;
  const half = curve([[0, 0.395], [0.1, 0.385], [0.3, 0.315], [0.5, 0.25], [0.62, 0.262], [0.8, 0.335], [0.94, 0.36], [1, 0.352]]);
  const front = curve([[0, 0.3], [0.14, 0.26], [0.34, 0.2], [0.54, 0.168], [0.72, 0.18], [0.9, 0.222], [1, 0.226]]);
  const rear = curve([[0, 0.3], [0.3, 0.2], [0.55, 0.15], [0.8, 0.21], [1, 0.23]]);
  /** Sizes of the cones from the top down, with the little one for high notes at the waist. */
  const DRIVERS: [y: number, r: number][] = [[2.06, 0.137], [1.74, 0.137], [1.455, 0.062], [1.185, 0.128], [0.86, 0.137], [0.535, 0.137]];
  const cones: THREE.Matrix4[] = [];
  const domes: THREE.Matrix4[] = [];
  const around = n(64);
  const rows = n(46);
  for (const side of [-1, 1]) {
    const cx = side * apart;
    const cz = -0.4;
    const rings: V3[][] = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      rings.push(Array.from({ length: around }, (_, i): V3 => {
        const a = (i / around) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        // Broad in front, and drawn in behind the front edges, which makes the long curved creases.
        const x = Math.sign(c) * Math.abs(c) ** 0.62 * half(t) * (s < 0 ? 0.9 : 1);
        const z = s > 0 ? s ** 0.5 * front(t) : -((-s) ** 0.75) * rear(t);
        const waist = Math.exp(-(((t - 0.52) / 0.2) ** 2));
        return at(cx + x * (1 - 0.07 * waist * (1 - Math.abs(s))), LIFT + t * TALL, cz + z);
      }));
    }
    // A shallow, rounded top.
    const last = rings[rings.length - 1];
    for (const [k, up] of [[0.985, 0.012], [0.94, 0.02], [0.5, 0.022], [0.01, 0.022]]) rings.push(last.map(([x, y, z]): V3 => [X + cx + (x - X - cx) * k, y + up, Z + cz + (z - Z - cz) * k]));
    // Warm light from the foot climbs the metal, and the ceiling lamps brighten its shoulders.
    const low = new THREE.Color('#ffc890');
    const mid = new THREE.Color('#e9dfd8');
    const high = new THREE.Color('#fff6ea');
    pierced.push(loft(rings, { color: (ring) => { const t = Math.min(1, ring / rows); return t < 0.3 ? low.clone().lerp(mid, t / 0.3) : mid.clone().lerp(high, (t - 0.3) / 0.7); } }));
    // Walnut foot on brass studs, with a warm light that climbs the metal.
    parts.push(place(paint(new RoundedBoxGeometry(0.92, 0.075, 0.74, 2, 0.02), WALNUT[0]), { at: at(cx, 0.075, cz) }));
    for (const dx of [-0.38, 0.38]) for (const dz of [-0.28, 0.28]) metal.push(place(paint(new THREE.CylinderGeometry(0.035, 0.028, 0.04, n(16)), BRASS), { at: at(cx + dx, 0.02, cz + dz) }));
    metal.push(place(paint(new THREE.BoxGeometry(0.84, 0.018, 0.66), '#b9803a'), { at: at(cx, 0.12, cz) }));
    lamps.push(box(0.62, 0.008, 0.008, '#ff9f45', { at: at(cx, 0.134, cz + 0.322) }, 1.25));
    light.push({ at: at(cx, 0.35, 0.35), color: '#ffb066', power: 0.22 });

    for (const [y, r] of DRIVERS) {
      const t = (y - LIFT) / TALL;
      const lean = Math.atan2(front(t + 0.02) - front(t - 0.02), 0.04 * TALL);
      const p = at(cx, y, cz + front(t) - 0.004);
      const turn: V3 = [lean, 0, 0];
      holes.push(new THREE.Vector4(...p, r * 0.985));
      const put = (geo: THREE.BufferGeometry, color: string) => facing(geo, color, p, turn);
      const high = r < 0.1;
      // Brass ring, rubber edge, then the cone itself, which moves with the music.
      put(turned([[r * 1.16, -0.03], [r * 1.16, 0.006], [r * 1.12, 0.013], [r * 1.02, 0.013], [r * 0.99, 0.004], [r * 0.99, -0.03]], 48), BRASS);
      put(turned([[r, 0], [r * 0.95, 0.009], [r * 0.89, 0.008], [r * 0.84, 0]], 44), RUBBER);
      for (let i = 0; i < (high ? 4 : 8); i++) {
        const a = (i / (high ? 4 : 8)) * Math.PI * 2 + 0.39;
        put(new THREE.SphereGeometry(high ? 0.0045 : 0.0065, 7, 5).translate(Math.cos(a) * r * 1.075, Math.sin(a) * r * 1.075, 0.013), high ? STEEL : '#8a5a2a');
      }
      (high ? domes : cones).push(matrixOf({ at: p, turn, scale: r }));
    }
    // A sheriff's star for a maker's mark.
    const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.014 : 0.031), Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.014 : 0.031))));
    facing(new THREE.ExtrudeGeometry(star, { depth: 0.006, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 }), BRASS, at(cx, 0.305, cz + front(0.076) - 0.002), [-0.14, 0, 0]);
  }

  // ---- The console: a walnut case with three bays ----
  const H = sill - 0.08;
  const W = 3.3;
  parts.push(box(W - 0.04, H, 0.72, DEEP, { at: at(0, H / 2, -0.46) }));
  // Hides the lower edge of the television's frame.
  parts.push(box(W - 0.06, 0.3, 0.06, DEEP, { at: at(0, H - 0.15, -0.085) }));
  const plank = (w: number, h: number, d: number, x: number, y: number, z: number, k = 0) => parts.push(place(paint(new RoundedBoxGeometry(w, h, d, 2, 0.012), WALNUT[k % 4]), { at: at(x, y, z) }));
  plank(W, 0.09, 0.2, 0, H - 0.035, -0.06, 1);
  plank(W, 0.1, 0.2, 0, 0.1, -0.06, 2);
  for (const [k, x] of [-W / 2 + 0.05, -0.6, 0.6, W / 2 - 0.05].entries()) plank(0.1, H, 0.2, x, H / 2, -0.055, k);
  for (const s of [-1, 1]) for (const x of [0.655, W / 2 - 0.105]) facing(new THREE.BoxGeometry(0.009, H - 0.2, 0.012), BRASS, at(s * x, H / 2 + 0.01, 0.035));
  facing(new THREE.BoxGeometry(W - 0.1, 0.01, 0.014), BRASS, at(0, 0.15, 0.04));
  facing(new THREE.BoxGeometry(W - 0.1, 0.01, 0.014), BRASS, at(0, H - 0.085, 0.04));
  for (const s of [-1, 1]) metal.push(place(paint(new THREE.CylinderGeometry(0.05, 0.035, 0.06, n(18)), BRASS), { at: at(s * (W / 2 - 0.16), 0.03, 0) }));

  /** One machine: a case with a printed face. Returns places on its face, as shares of its size. */
  const unit = (name: string, x: number, y: number, w: number, h: number, color: string) => {
    metal.push(place(paint(new RoundedBoxGeometry(w, h, 0.14, 2, 0.012), color), { at: at(x, y, -0.075) }));
    print(name, w - 0.03, h - 0.024, at(x, y, -0.0035));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) facing(new THREE.SphereGeometry(0.006, 7, 5), BRASS, at(x + sx * (w / 2 - 0.022), y + sy * (h / 2 - 0.02), -0.002));
    return (u: number, v: number, z = -0.003): V3 => at(x + (u - 0.5) * (w - 0.03), y + (0.5 - v) * (h - 0.024), z);
  };
  const bay = 1.12;
  const wide = 0.84;
  const needles: V3[] = [];
  const amplifier = (x: number, y: number) => {
    const on = unit('amp', x, y, wide, 0.2, STEEL);
    for (const u of [0.38, 0.625]) {
      const p = on(u, 0.44);
      facing(new THREE.BoxGeometry(0.186, 0.122, 0.014), ONYX, [p[0], p[1], p[2] + 0.003]);
      print('meter', 0.168, 0.103, [p[0], p[1], p[2] + 0.011]);
      needles.push([p[0], p[1] - 0.046, p[2] + 0.014]);
    }
    knob(0.046, STEEL, on(0.884, 0.47), -0.7);
    [0.0625, 0.144, 0.225].forEach((u, i) => knob(0.016, ONYX, on(u, 0.68), (i - 1) * 0.8));
    lamps.push(place(paint(new THREE.SphereGeometry(0.007, 8, 6), '#ff5a3c', 1.8), { at: on(0.255, 0.25) }));
  };

  // Left: amplifier, radio, and the board that picks what plays.
  amplifier(-bay, 0.69);
  const radio = unit('tuner', -bay, 0.475, wide, 0.2, ONYX);
  for (const [u, a] of [[0.109, 0.5], [0.891, -0.3]]) knob(0.041, BRASS, radio(u, 0.43), a);
  lamps.push(box(0.004, 0.074, 0.003, '#ff4a32', { at: radio(0.56, 0.35, 0) }, 1.5));
  const board = unit('mixer', -bay, 0.262, wide, 0.19, STEEL);
  [C.turquoise, C.coral, C.gold, '#f6ead6'].forEach((color, i) => {
    const p = board(0.1156 + i * 0.11875, 0.42);
    facing(new THREE.BoxGeometry(0.084, 0.07, 0.012), ONYX, p);
    lamps.push(place(paint(new RoundedBoxGeometry(0.07, 0.056, 0.026, 2, 0.008), color, i === 1 ? 1.15 : 0.82), { at: [p[0], p[1], p[2] + 0.008] }));
  });
  for (let i = 0; i < 5; i++) {
    const p = board(0.622 + i * 0.075, [0.34, 0.5, 0.28, 0.44, 0.6][i]);
    facing(new RoundedBoxGeometry(0.03, 0.021, 0.022, 1, 0.005), ONYX, [p[0], p[1], p[2] + 0.01]);
    facing(new THREE.BoxGeometry(0.03, 0.003, 0.002), STEEL, [p[0], p[1], p[2] + 0.022]);
  }

  // Right: a tape machine whose reels turn, over a second amplifier.
  const deck = unit('tape', bay, 0.582, wide, 0.415, ONYX);
  const spools = [0.25, 0.75].map((u) => deck(u, 0.47, 0.012));
  for (const p of spools) facing(turned([[0.145, -0.012], [0.145, -0.004], [0.03, -0.002], [0.026, 0.02], [0.012, 0.026], [0, 0.026]], 40), ONYX, p);
  for (const [u, v] of [[0.43, 0.78], [0.5, 0.74], [0.57, 0.78]]) facing(turned([[0.016, 0], [0.016, 0.03], [0.02, 0.032], [0.02, 0.038], [0, 0.038]], 16), BRASS, deck(u, v));
  // The tape runs from reel to reel past the heads.
  const tape = [[0.13, 0.66], [0.43, 0.815], [0.5, 0.775], [0.57, 0.815], [0.87, 0.66]].map(([u, v]) => new THREE.Vector3(...deck(u, v, 0.018)));
  for (let i = 0; i < 4; i++) {
    const [a, b] = [tape[i], tape[i + 1]];
    facing(new THREE.BoxGeometry(a.distanceTo(b), 0.0025, 0.016), '#5a3428', a.clone().add(b).multiplyScalar(0.5).toArray() as V3, [0, 0, Math.atan2(b.y - a.y, b.x - a.x)]);
  }
  for (let i = 0; i < 5; i++) facing(new RoundedBoxGeometry(0.05, 0.022, 0.02, 1, 0.005), i === 2 ? '#c8402e' : STEEL, deck(0.34 + i * 0.08, 0.95, 0.006));
  amplifier(bay, 0.262);

  // Middle: upright slats with a warm glow behind them, and a strip of five small speakers.
  const slats = 21;
  lamps.push(box(1.08, 0.6, 0.004, '#c8692a', { at: at(0, 0.45, -0.094) }, 0.42));
  for (let i = 0; i < slats; i++) parts.push(place(paint(new RoundedBoxGeometry(0.034, H - 0.17, 0.05, 1, 0.01), WALNUT[(i * 3) % 4]), { at: at((i - (slats - 1) / 2) * 0.0515, H / 2 + 0.01, -0.05) }));
  pierced.push(place(paint(new RoundedBoxGeometry(1.02, 0.235, 0.05, 2, 0.03), STEEL), { at: at(0, 0.585, -0.005) }));
  for (let i = -2; i <= 2; i++) {
    const r = i ? 0.077 : 0.064;
    const p = at(i * 0.192, 0.585, 0.021);
    facing(turned([[r * 1.16, -0.01], [r * 1.16, 0.004], [r * 1.1, 0.01], [r * 1.01, 0.008], [r * 0.98, -0.006]], 36), BRASS, p);
    facing(turned([[r, 0], [r * 0.93, 0.006], [r * 0.84, 0]], 32), RUBBER, p);
    holes.push(new THREE.Vector4(...p, r * 0.985));
    (i ? cones : domes).push(matrixOf({ at: p, scale: r }));
  }
  facing(new THREE.BoxGeometry(0.262, 0.094, 0.012), BRASS, at(0, 0.27, -0.016));
  print('badge', 0.25, 0.083, at(0, 0.27, -0.0095));

  // ---- Put it together ----
  const polish = polished();
  const scale = full ? 1.5 : 1;
  const map = canvasTexture(SIZE[0] * scale, SIZE[1] * scale, (g) => {
    g.scale(scale, scale);
    drawSheet(g);
  });
  const open = polish.clone();
  open.onBeforeCompile = (s) => {
    s.uniforms.uHoles = { value: holes };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\nuniform vec4 uHoles[${holes.length}];`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nfor (int i = 0; i < ${holes.length}; i++) if (abs(vSpot.z - uHoles[i].z) < 0.06 && distance(vSpot.xy, uHoles[i].xy) < uHoles[i].w) discard;`);
  };
  group.add(new THREE.Mesh(merge(pierced), open), new THREE.Mesh(merge(metal), polish), new THREE.Mesh(mergeGeometries(prints), new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(0.86) })));
  const moving = (geo: THREE.BufferGeometry, places: THREE.Matrix4[], mat: THREE.Material = polish) => {
    const mesh = new THREE.InstancedMesh(geo, mat, places.length);
    places.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };
  // Cones are one unit across here, and take the size of their ring.
  const cone = moving(merge([
    paint(turned([[0.86, 0], [0.8, -0.03], [0.55, -0.19], [0.3, -0.3]], 40), '#77655a'),
    ...[0.72, 0.56, 0.42].map((r) => paint(new THREE.TorusGeometry(r, 0.008, 4, n(36)).translate(0, 0, -0.265 + (r - 0.35) * 0.56), '#4a3d3a')),
    paint(turned([[0.32, -0.3], [0.3, -0.2], [0.22, -0.11], [0.1, -0.06], [0, -0.05]], 28), BRASS),
  ]), cones);
  moving(merge([
    paint(turned([[0.86, 0], [0.7, -0.12], [0.5, -0.16]], 32), STEEL),
    paint(turned([[0.52, -0.16], [0.47, 0], [0.34, 0.12], [0.16, 0.18], [0, 0.19]], 28), '#ffd9a0'),
  ]), domes);
  // Reels with three round windows, and some tape wound on.
  const face = new THREE.Shape().absarc(0, 0, 0.142, 0, Math.PI * 2, false) as THREE.Shape;
  for (let i = 0; i < 3; i++) face.holes.push(new THREE.Path().absarc(Math.cos(i * 2.094) * 0.083, Math.sin(i * 2.094) * 0.083, 0.037, 0, Math.PI * 2, true) as THREE.Path);
  const reel = moving(merge([
    paint(new THREE.ExtrudeGeometry(face, { depth: 0.004, bevelEnabled: false, curveSegments: n(20) }).translate(0, 0, 0.018), STEEL),
    paint(turned([[0.108, 0], [0.108, 0.014], [0.04, 0.014]], 36), '#5a3428'),
    paint(turned([[0.032, 0.02], [0.03, 0.032], [0.01, 0.036], [0, 0.036]], 20), BRASS),
  ]), spools.map((p) => matrixOf({ at: p })));
  const needle = moving(paint(new THREE.BoxGeometry(0.0026, 0.076, 0.001).translate(0, 0.044, 0), '#4a1414'), needles.map((p) => matrixOf({ at: p })), new THREE.MeshBasicMaterial({ vertexColors: true }));

  const still = cones.map((m) => m.clone());
  const push = new THREE.Matrix4();
  const spin = new THREE.Matrix4();
  return {
    parts, lamps, light, group,
    tick(time) {
      // A slow tune that nobody can quite hear: two beats, and a melody over them.
      const beat = Math.max(0, Math.sin(time * 5.2)) ** 6 + 0.6 * Math.max(0, Math.sin(time * 5.2 + 2.4)) ** 8;
      still.forEach((m, i) => cone.setMatrixAt(i, push.makeTranslation(0, 0, (beat + 0.25 * Math.sin(time * 9 + i)) * 0.035).premultiply(m)));
      cone.instanceMatrix.needsUpdate = true;
      spools.forEach((p, i) => reel.setMatrixAt(i, spin.makeRotationZ(-time * (i ? 1.5 : 1.25)).setPosition(...p)));
      reel.instanceMatrix.needsUpdate = true;
      needles.forEach((p, i) => needle.setMatrixAt(i, spin.makeRotationZ(0.62 - 0.75 * Math.min(1, 0.35 + beat * 0.42 + 0.16 * Math.sin(time * 3.1 + i * 1.7) + 0.08 * Math.sin(time * 7.3 + i))).setPosition(...p)));
      needle.instanceMatrix.needsUpdate = true;
    },
  };
}
