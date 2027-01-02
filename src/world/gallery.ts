import * as THREE from 'three';
import { bar, canvasTexture, place } from './util';

/**
 * The snack bar's pictures: tin signs, made-up film posters and lit notice boards. They share
 * one sheet, so the whole collection is a single thing to draw.
 */
type G = CanvasRenderingContext2D;
type Name = 'popped' | 'cola' | 'quiet' | 'butter' | 'reel' | 'cactus' | 'night' | 'rodeo' | 'open' | 'today' | 'bucket' | 'order';
const SCRIPT = '400 100px "Oleo Script"';
const PRINT = '700 100px "Barlow Condensed"';

/** One line of words, as large as fits. Everything here is in meters. */
function line(g: G, text: string, x: number, y: number, wide: number, tall: number, face: string, color: string) {
  g.save();
  g.font = face;
  const k = Math.min(tall / 100, wide / g.measureText(text).width);
  g.translate(x, y);
  g.scale(k, k);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}
const fill = (g: G, color: string, x: number, y: number, w: number, h: number) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};
const dot = (g: G, color: string, x: number, y: number, rx: number, ry = rx) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, 7);
  g.fill();
};
function fade(g: G, w: number, h: number, colors: string[]) {
  const f = g.createLinearGradient(0, 0, 0, h);
  colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c));
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
}
function bucket(g: G, x: number, y: number, s: number) {
  for (let i = 0; i < 26; i++) dot(g, ['#fff3d0', '#ffe09a', '#f6c869'][i % 3], x + Math.sin(i * 2.4) * s * 0.42 * Math.sqrt((i % 13) / 13), y - s * 0.52 - Math.abs(Math.cos(i * 1.7)) * s * 0.26, s * 0.1);
  for (let i = 0; i < 7; i++) {
    g.fillStyle = i % 2 ? '#fff4e0' : '#d8384a';
    g.beginPath();
    g.moveTo(x - s * 0.5 + (i * s) / 7, y - s * 0.5);
    g.lineTo(x - s * 0.5 + ((i + 1) * s) / 7, y - s * 0.5);
    g.lineTo(x - s * 0.36 + ((i + 1) * s * 0.72) / 7, y + s * 0.55);
    g.lineTo(x - s * 0.36 + (i * s * 0.72) / 7, y + s * 0.55);
    g.fill();
  }
}
/** Rust at the corners and round the nail holes of a tin sign. */
function tin(g: G, w: number, h: number, back: string, edge: string) {
  fill(g, edge, 0, 0, w, h);
  fill(g, back, 0.018, 0.018, w - 0.036, h - 0.036);
  for (const [x, y] of [[0.05, 0.05], [w - 0.05, 0.05], [0.05, h - 0.05], [w - 0.05, h - 0.05]]) {
    dot(g, 'rgba(120,62,30,.55)', x, y, 0.022);
    dot(g, '#3a2426', x, y, 0.008);
  }
  for (let i = 0; i < 16; i++) dot(g, `rgba(130,70,34,${0.1 + (i % 4) * 0.07})`, (Math.sin(i * 7.3) * 0.5 + 0.5) * w, i % 2 ? h - 0.012 : 0.012, 0.02 + (i % 3) * 0.012, 0.008);
}
function chalk(g: G, w: number, h: number) {
  fill(g, '#1d1a26', 0, 0, w, h);
  for (let i = 0; i < 60; i++) dot(g, `rgba(220,215,235,${0.012 + (i % 5) * 0.006})`, (Math.sin(i * 3.7) * 0.5 + 0.5) * w, (Math.cos(i * 5.1) * 0.5 + 0.5) * h, 0.12, 0.03);
}
function film(g: G, w: number, h: number, title: string, small: string, color: string) {
  line(g, title, w / 2, h * 0.84, w * 0.86, 0.12, SCRIPT, color);
  line(g, small, w / 2, h * 0.94, w * 0.8, 0.036, PRINT, '#fff1d8');
}

const PICTURES: Record<Name, [w: number, h: number, draw: (g: G, w: number, h: number) => void]> = {
  popped: [1.7, 0.46, (g, w, h) => {
    tin(g, w, h, '#c43a40', '#f4dfb8');
    line(g, 'Fresh popped', w / 2 + 0.16, h * 0.42, w * 0.68, 0.24, SCRIPT, '#fff0cf');
    line(g, 'ALL NIGHT LONG', w / 2 + 0.16, h * 0.78, w * 0.6, 0.085, PRINT, '#ffd27a');
    bucket(g, 0.22, h * 0.58, 0.25);
  }],
  cola: [1.5, 0.46, (g, w, h) => {
    tin(g, w, h, '#f3e2bd', '#1f7f80');
    line(g, 'Mesa Cola', w / 2, h * 0.42, w * 0.8, 0.26, SCRIPT, '#c43a40');
    line(g, 'ICE COLD SINCE SUNSET', w / 2, h * 0.8, w * 0.66, 0.08, PRINT, '#1f6f70');
  }],
  quiet: [1.7, 0.46, (g, w, h) => {
    tin(g, w, h, '#22365e', '#e7c27a');
    line(g, 'NO TALKING', w / 2, h * 0.36, w * 0.84, 0.2, PRINT, '#fff0cf');
    line(g, 'during the good parts', w / 2, h * 0.73, w * 0.76, 0.16, SCRIPT, '#ff9c84');
  }],
  butter: [1.5, 0.46, (g, w, h) => {
    tin(g, w, h, '#e9b23e', '#5a2b2b');
    line(g, 'EXTRA BUTTER', w / 2, h * 0.38, w * 0.84, 0.2, PRINT, '#5a2230');
    line(g, 'is always the answer', w / 2, h * 0.73, w * 0.74, 0.15, SCRIPT, '#a02c36');
  }],
  reel: [0.66, 0.92, (g, w, h) => {
    fade(g, w, h, ['#1c1740', '#7a3468', '#f08a5a']);
    dot(g, '#ffd98a', w / 2, h * 0.42, 0.22);
    for (let i = 0; i < 5; i++) dot(g, '#7a3468', w / 2 + Math.cos(i * 1.2566) * 0.12, h * 0.42 + Math.sin(i * 1.2566) * 0.12, 0.052);
    dot(g, '#7a3468', w / 2, h * 0.42, 0.022);
    film(g, w, h, 'The Last Reel', 'SHE HAD ONE NIGHT TO SPLICE IT', '#ffe7b0');
  }],
  cactus: [0.66, 0.92, (g, w, h) => {
    fade(g, w, h, ['#0d2a3c', '#1f7f80', '#c7d66a']);
    dot(g, '#dfe6f2', w / 2, h * 0.22, 0.2, 0.05);
    dot(g, '#9fd8e0', w / 2, h * 0.18, 0.09, 0.07);
    g.fillStyle = 'rgba(240,255,190,.35)';
    g.beginPath();
    g.moveTo(w / 2 - 0.1, h * 0.25);
    g.lineTo(w / 2 + 0.1, h * 0.25);
    g.lineTo(w / 2 + 0.24, h * 0.72);
    g.lineTo(w / 2 - 0.24, h * 0.72);
    g.fill();
    g.strokeStyle = '#123f34';
    g.lineCap = 'round';
    g.lineWidth = 0.085;
    for (const p of [[[0, 0.74], [0, 0.4]], [[0, 0.6], [-0.13, 0.6], [-0.13, 0.48]], [[0, 0.56], [0.13, 0.56], [0.13, 0.44]]]) {
      g.beginPath();
      p.forEach(([x, y], i) => (i ? g.lineTo(w / 2 + x, y * h) : g.moveTo(w / 2 + x, y * h)));
      g.stroke();
      g.lineWidth = 0.055;
    }
    film(g, w, h, 'Cactus from Space', 'IT CAME TO WATER THE PLANTS', '#f7ff9e');
  }],
  night: [0.66, 0.92, (g, w, h) => {
    fade(g, w, h, ['#2b0f2a', '#8c1f3c', '#e0523c']);
    bucket(g, w / 2, h * 0.52, 0.36);
    for (const k of [-1, 1]) {
      dot(g, '#1c1020', w / 2 + k * 0.075, h * 0.52, 0.036, 0.046);
      dot(g, '#fff6d0', w / 2 + k * 0.07, h * 0.505, 0.012);
    }
    film(g, w, h, 'Night of the Popcorn', 'THIS TIME IT EATS YOU', '#ffd98a');
  }],
  rodeo: [0.66, 0.92, (g, w, h) => {
    fade(g, w, h, ['#ff9a5a', '#ffcf7a', '#e0684a']);
    dot(g, '#fff2c0', w / 2, h * 0.5, 0.19);
    g.fillStyle = '#5a2b3c';
    g.beginPath();
    g.moveTo(0, h * 0.62);
    for (const [x, y] of [[0.1, 0.6], [0.14, 0.5], [0.28, 0.5], [0.31, 0.62], [0.42, 0.63], [0.45, 0.54], [0.58, 0.54], [0.66, 0.66]]) g.lineTo(x, y * h);
    g.lineTo(w, h * 0.74);
    g.lineTo(0, h * 0.74);
    g.fill();
    film(g, w, h, 'Sunset Rodeo', 'IN GLORIOUS WIDE SCREEN', '#5a1f34');
  }],
  open: [0.98, 1.5, (g, w, h) => {
    chalk(g, w, h);
    line(g, 'COME IN', w / 2, h * 0.2, w * 0.74, 0.22, PRINT, '#ffe9c8');
    line(g, 'we’re', w / 2, h * 0.38, w * 0.5, 0.2, SCRIPT, '#ff9c84');
    line(g, 'OPEN', w / 2, h * 0.58, w * 0.8, 0.36, PRINT, '#ffe9c8');
    line(g, 'till the credits roll', w / 2, h * 0.82, w * 0.8, 0.16, SCRIPT, '#5fe0e0');
  }],
  today: [0.98, 1.5, (g, w, h) => {
    chalk(g, w, h);
    line(g, 'Tonight', w / 2, h * 0.14, w * 0.7, 0.24, SCRIPT, '#ffb26a');
    ['POPCORN, SWEET OR SALTY', 'HOT DOGS OFF THE ROLLER', 'BURGERS & FRIES', 'DONUTS & CUPCAKES', 'FRUIT FROM THE CRATE'].forEach((t, i) => line(g, t, w / 2, h * (0.31 + i * 0.1), w * 0.82, 0.085, PRINT, i % 2 ? '#bff0ea' : '#ffe9c8'));
    line(g, 'ask for a big one', w / 2, h * 0.87, w * 0.7, 0.14, SCRIPT, '#ff9c84');
  }],
  bucket: [1.3, 1.8, (g, w, h) => {
    fade(g, w, h, ['#12324a', '#1f7f80', '#174b56']);
    g.fillStyle = 'rgba(255,214,140,.16)';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283;
      g.beginPath();
      g.moveTo(w / 2, h * 0.5);
      g.lineTo(w / 2 + Math.cos(a) * 2, h * 0.5 + Math.sin(a) * 2);
      g.lineTo(w / 2 + Math.cos(a + 0.22) * 2, h * 0.5 + Math.sin(a + 0.22) * 2);
      g.fill();
    }
    bucket(g, w / 2, h * 0.56, 0.68);
    line(g, 'Hungry?', w / 2, h * 0.16, w * 0.8, 0.34, SCRIPT, '#ffe3a6');
    line(g, 'SNACKS AROUND THE CORNER', w / 2, h * 0.9, w * 0.84, 0.13, PRINT, '#fff3da');
  }],
  order: [0.5, 0.34, (g, w, h) => {
    fill(g, '#f8ead6', 0, 0, w, h);
    line(g, 'ORDER', w / 2, h * 0.3, w * 0.8, 0.12, PRINT, '#a83252');
    line(g, 'here', w / 2, h * 0.7, w * 0.6, 0.15, SCRIPT, '#1f7f80');
  }],
};

/** Hangs pictures. `at` is the middle of each, and `turn` the way it faces: 0 is towards the front. */
export function gallery(list: { name: Name; at: THREE.Vector3Tuple; turn?: number; lit?: number; size?: number }[], full: boolean) {
  const dots = full ? 300 : 150;
  const names = [...new Set(list.map((p) => p.name))].sort((a, b) => PICTURES[b][1] - PICTURES[a][1]);
  // Tall ones first, in rows.
  const WIDE = 5.4;
  const gap = 0.02;
  const at = new Map<Name, [number, number]>();
  let [x, y, row] = [0, 0, 0];
  for (const n of names) {
    const [w, h] = PICTURES[n];
    if (x + w > WIDE) [x, y, row] = [0, y + row + gap, 0];
    at.set(n, [x, y]);
    x += w + gap;
    row = Math.max(row, h);
  }
  const HIGH = y + row;
  const map = canvasTexture(Math.round(WIDE * dots), Math.round(HIGH * dots), (g) => {
    g.scale(dots, dots);
    for (const n of names) {
      const [w, h, draw] = PICTURES[n];
      g.save();
      g.translate(...at.get(n)!);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      draw(g, w, h);
      g.restore();
    }
  });
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (const p of list) {
    const [w, h] = PICTURES[p.name];
    const [u, v] = at.get(p.name)!;
    const g = place(new THREE.PlaneGeometry(w * (p.size ?? 1), h * (p.size ?? 1)), { at: p.at, turn: [0, p.turn ?? 0, 0] });
    const n = pos.length / 3;
    pos.push(...g.getAttribute('position').array);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) uv.push((u + a * w) / WIDE, 1 - (v + b * h) / HIGH);
    for (let i = 0; i < 12; i++) col.push(p.lit ?? 0.7);
    idx.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, vertexColors: true }));
}

/** A frame of light around a board. The corners are open at the same place on each. */
export function lightFrame([x, y, z]: THREE.Vector3Tuple, w: number, h: number, turn: number, color: string, power: number) {
  const c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] as const;
  return c.map(([a, b], i) => {
    const [d, e] = c[(i + 1) % 4];
    return place(bar([a, b, 0], [d, e, 0], 0.028, color, power, 7), { at: [x, y, z], turn: [0, turn, 0] });
  });
}
