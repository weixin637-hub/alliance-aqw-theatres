import * as THREE from 'three';
import { rng } from './util';

/**
 * Every printed thing in the shops: cereal boxes, crisp bags, bottle labels, fabrics and
 * signs, drawn in code on one big sheet so that a whole shop costs one picture. All the
 * brands are made up for this drive-in.
 */
type G = CanvasRenderingContext2D;
type Draw = (g: G, w: number, h: number) => void;
export interface Cell { u: number; v: number; w: number; h: number }
export interface Labels { texture: THREE.Texture; cell: (name: string) => Cell }

const SIZE = 2048;
const INK = '#2b1b33';
const SCRIPT = '"Oleo Script"';
const PRINT = '"Barlow Condensed"';

const fade = (g: G, w: number, h: number, colors: string[], across = false) => {
  const f = g.createLinearGradient(0, 0, across ? w : 0, across ? 0 : h);
  colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c));
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
};
/** Words that always fit, with an optional outline. */
function words(g: G, text: string, x: number, y: number, wide: number, size: number, face: string, color: string, edge = '', thick = 0.16, weight = face === SCRIPT ? 400 : 700) {
  g.font = `${weight} ${size}px ${face}`;
  const fit = Math.min(1, wide / g.measureText(text).width);
  size *= fit;
  g.font = `${weight} ${size}px ${face}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = size * thick * 2;
    g.strokeText(text, x, y);
  }
  g.fillStyle = color;
  g.fillText(text, x, y);
}
function star(g: G, x: number, y: number, r: number, color: string, points = 5, deep = 0.45, turn = 0) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i / points) * Math.PI - Math.PI / 2;
    const k = i % 2 ? r * deep : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.fill();
}
const disc = (g: G, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, Math.abs(r), 0, 7);
  g.fill();
};
function rays(g: G, x: number, y: number, r: number, n: number, color: string) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.lineTo(x + Math.cos(a + Math.PI / n) * r, y + Math.sin(a + Math.PI / n) * r);
    g.fill();
  }
}
function cactus(g: G, x: number, y: number, s: number, color: string, face = false) {
  g.strokeStyle = color;
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = s * 0.34;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - s);
  g.stroke();
  g.lineWidth = s * 0.19;
  for (const k of [-1, 1]) {
    g.beginPath();
    g.moveTo(x, y - s * (0.42 + k * 0.06));
    g.lineTo(x + k * s * 0.4, y - s * (0.42 + k * 0.06));
    g.lineTo(x + k * s * 0.4, y - s * (0.76 + k * 0.06));
    g.stroke();
  }
  if (!face) return;
  for (const k of [-1, 1]) {
    disc(g, x + k * s * 0.07, y - s * 0.84, s * 0.055, '#fff');
    disc(g, x + k * s * 0.07, y - s * 0.84, s * 0.028, INK);
  }
  g.strokeStyle = INK;
  g.lineWidth = s * 0.03;
  g.beginPath();
  g.arc(x, y - s * 0.76, s * 0.07, 0.3, Math.PI - 0.3);
  g.stroke();
}
function mesa(g: G, w: number, y: number, h: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, y);
  for (const [x, k] of [[0.06, 0], [0.13, 0.7], [0.32, 0.7], [0.4, 0.12], [0.55, 0.12], [0.62, 1], [0.84, 1], [0.93, 0.05], [1, 0]]) g.lineTo(x * w, y - k * h);
  g.lineTo(w, y + h * 4);
  g.lineTo(0, y + h * 4);
  g.fill();
}
/** A bowl heaped with cereal. */
function bowl(g: G, x: number, y: number, r: number, color: string, bits: string[], kind: 'ring' | 'ball' | 'star') {
  const rand = rng(Math.round(x + y + r));
  g.fillStyle = '#fffaf0';
  g.beginPath();
  g.ellipse(x, y, r, r * 0.34, 0, 0, 7);
  g.fill();
  for (let i = 0; i < 34; i++) {
    const a = rand() * 7;
    const d = Math.sqrt(rand()) * 0.84;
    const [bx, by] = [x + Math.cos(a) * d * r, y + Math.sin(a) * d * r * 0.3 - (1 - d) * r * 0.24];
    const c = bits[i % bits.length];
    const s = r * 0.12;
    if (kind === 'ring') {
      g.strokeStyle = c;
      g.lineWidth = s * 0.8;
      g.beginPath();
      g.ellipse(bx, by, s, s * 0.75, a, 0, 7);
      g.stroke();
    } else if (kind === 'star') star(g, bx, by, s * 1.5, c, 5, 0.5, a);
    else disc(g, bx, by, s * 1.1, c), disc(g, bx - s * 0.3, by - s * 0.35, s * 0.3, 'rgba(255,255,255,.55)');
  }
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - r, y);
  g.bezierCurveTo(x - r * 0.9, y + r * 0.95, x + r * 0.9, y + r * 0.95, x + r, y);
  g.bezierCurveTo(x + r * 0.7, y + r * 0.44, x - r * 0.7, y + r * 0.44, x - r, y);
  g.fill();
}
const flash = (g: G, x: number, y: number, r: number, text: string, color = '#fff04a', ink = '#c8202f') => {
  star(g, x, y, r, color, 13, 0.78);
  words(g, text, x, y + 1, r * 1.35, r * 0.72, PRINT, ink);
};

// ---- The products ----
const CEREAL: [name: string, second: string, colors: string[], logo: string, edge: string, bits: string[], kind: 'ring' | 'ball' | 'star'][] = [
  ['Comet', 'HOOPS', ['#3a1d7a', '#8a3fd0', '#e46ad8'], '#ffe14a', '#3a1d7a', ['#ff6a5c', '#ffd24a', '#5fd0c4', '#b98aff'], 'ring'],
  ['Cactus', 'CRUNCH', ['#ff9a2e', '#ffc94a', '#fff0a0'], '#ffffff', '#1f7a4a', ['#7fb04c', '#a8cf5a', '#e9b84e'], 'ball'],
  ['Mesa', 'MUNCH', ['#8a1f3a', '#e2473a', '#ff9a4a'], '#ffe9a8', '#6a1430', ['#a5572f', '#c97a3a', '#6e3a22'], 'ball'],
  ['Moon', 'FLAKES', ['#0f4f9a', '#2f9ad8', '#a8e6f5'], '#ffffff', '#0f3a7a', ['#f0c86a', '#e9b04e', '#ffe09a'], 'ball'],
  ['Star', 'PUFFS', ['#0f7a6a', '#2fc0a0', '#d0ffd8'], '#ffe14a', '#0a5a4a', ['#ffd24a', '#ff8ab0', '#fff3c0'], 'star'],
  ['Berry', 'BLAST', ['#c8206a', '#ff6a9a', '#ffd0dc'], '#ffffff', '#8a104a', ['#d8305a', '#6a4ad0', '#ff9ab0'], 'ring'],
];
const CRISPS: [name: string, second: string, colors: string[], accent: string][] = [
  ['Dune', 'SEA SALT', ['#ffd23a', '#f2a81e'], '#d8302f'],
  ['Red Rock', 'FIRE CHILI', ['#e2332f', '#9a1226'], '#ffd23a'],
  ['Limelight', 'LIME & SALT', ['#8fd03a', '#2f8a3a'], '#fff3b0'],
  ['Smoky Reel', 'BARBECUE', ['#8a3fb0', '#43206a'], '#ffb03a'],
  ['Cheese Comet', 'CHEDDAR', ['#ff9a2a', '#e25a14'], '#fff0a0'],
  ['Cool Canyon', 'SOUR CREAM', ['#38a8e0', '#14599a'], '#ffffff'],
];
const BARS: [name: string, colors: string[], ink: string, edge: string][] = [
  ['Nova Bar', ['#2a1a6a', '#6a3ad0'], '#ffe14a', '#1a0f4a'],
  ['Choco Mesa', ['#5a2a1a', '#a5572f'], '#ffe9c0', '#3a1810'],
  ['Sour Stars', ['#2fa83a', '#a8e03a'], '#ffffff', '#0f5a2a'],
  ['Caramel Canyon', ['#f0a01e', '#ffd25a'], '#7a2a10', '#fff3c8'],
  ['Mint Moon', ['#14a08a', '#8af0d0'], '#ffffff', '#0a5a54'],
  ['Cherry Bolt', ['#d81e3a', '#ff6a5a'], '#ffffff', '#7a0a20'],
  ['Cloud Chews', ['#ff8ac0', '#ffc8e0'], '#ffffff', '#c0307a'],
  ['Peanut Trail', ['#e2581e', '#ffb03a'], '#fff6c0', '#8a2a0a'],
];
const WRAPS: [name: string, second: string, color: string, band: string, ink: string][] = [
  ['Fizz Nine', 'CHERRY SODA', '#d81e3a', '#ffffff', '#d81e3a'],
  ['Mesa Cola', 'SINCE SUNSET', '#3a1218', '#e9473a', '#ffffff'],
  ['Lunar Lime', 'LEMON LIME', '#1f9a4a', '#eaff6a', '#0f5a2a'],
  ['Coral Pop', 'ORANGE', '#ff7a1e', '#fff0c0', '#d8401e'],
  ['Comet Grape', 'GRAPE SODA', '#6a2fb0', '#e0c0ff', '#4a1a8a'],
  ['Blue Hour', 'BERRY', '#1e6ad8', '#c0f0ff', '#0f3a9a'],
  ['Spring 9', 'DESERT WATER', '#bfe6f5', '#2f8ac8', '#ffffff'],
  ['Sun Tea', 'PEACH TEA', '#e9a04a', '#fff3d0', '#a84a1a'],
];
const TINS: [name: string, second: string, color: string, art: string][] = [
  ['Campfire', 'BEANS', '#2f5fa8', '#c8582a'],
  ['Gold Rush', 'SWEET CORN', '#2f8a4a', '#ffd23a'],
  ['Red Mesa', 'TOMATO SOUP', '#c8232f', '#ff8a5a'],
  ['Oasis', 'PEACH HALVES', '#f0a84a', '#ffe0a0'],
  ['Trail', 'CHILI', '#6a2a1a', '#e9582a'],
  ['Valley', 'GREEN PEAS', '#f0e6c8', '#6aa83a'],
];
const JARS: [name: string, color: string, art: string][] = [['Berry Jam', '#fff3e0', '#b01e4a'], ['Salsa Roja', '#f0d23a', '#d8302f'], ['Pickles', '#e8f5c8', '#4a8a2f'], ['Honey', '#3a2414', '#ffb52e'], ['Peanut', '#d8302f', '#ffd9a0'], ['Mustard', '#2f4fa0', '#ffd23a']];
const MAGS: [name: string, colors: string[], art: string][] = [['REEL', ['#d8302f', '#ffb06a'], 'sun'], ['STARGAZER', ['#14143a', '#6a3aa8'], 'moon'], ['ROADS', ['#2fa0a8', '#ffe0a8'], 'mesa'], ['CACTUS', ['#ffd23a', '#ff8a5a'], 'cactus'], ['NEON', ['#ff4aa0', '#5a2ad0'], 'star'], ['DRIVE-IN', ['#f0e0c0', '#3fb5ae'], 'sun']];

function everything(): [name: string, w: number, h: number, draw: Draw][] {
  const out: [string, number, number, Draw][] = [];
  out.push(['white', 24, 24, (g, w, h) => fade(g, w, h, ['#fff', '#fff'])]);
  CEREAL.forEach(([name, second, colors, logo, edge, bits, kind], i) => out.push([`cereal${i}`, 200, 290, (g, w, h) => {
    fade(g, w, h, colors);
    g.globalAlpha = 0.22;
    rays(g, w / 2, h * 0.62, h, 14, '#fff');
    g.globalAlpha = 1;
    // One friendly face for each box.
    if (i === 1) cactus(g, w * 0.77, h * 0.66, 78, '#2f9a5a', true);
    else if (i === 3) { disc(g, w * 0.78, h * 0.5, 30, '#fff3c0'); disc(g, w * 0.86, h * 0.47, 25, '#3f9fd6'); }
    else if (i === 0) { star(g, w * 0.78, h * 0.47, 27, '#ffe14a', 5, 0.5, 0.2); g.globalAlpha = 0.5; for (let k = 0; k < 4; k++) disc(g, w * (0.66 - k * 0.1), h * (0.5 + k * 0.025), 13 - k * 2.5, '#ffe14a'); g.globalAlpha = 1; }
    else if (i === 2) { disc(g, w * 0.5, h * 0.55, 52, '#ffd24a'); mesa(g, w, h * 0.66, 42, '#6a1f33'); }
    else for (let k = 0; k < 7; k++) star(g, w * (0.12 + ((k * 0.37) % 0.8)), h * (0.44 + ((k * 0.13) % 0.2)), 9 + (k % 3) * 6, k % 2 ? '#fff' : logo, 5, 0.5, k);
    bowl(g, w / 2, h * 0.76, w * 0.36, edge, bits, kind);
    g.save();
    g.translate(w / 2, h * 0.17);
    g.rotate(-0.07);
    words(g, name, 0, 0, w * 0.84, 82, SCRIPT, logo, edge, 0.13);
    g.restore();
    words(g, second, w / 2, h * 0.345, w * 0.8, 46, PRINT, '#fff', edge, 0.13);
    flash(g, w * 0.17, h * 0.53, 23, i % 2 ? 'NEW!' : 'FUN!');
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.fillRect(0, h - 15, w, 15);
    words(g, 'DRIVE-IN BREAKFAST CO.   ·   NET 12 OZ', w / 2, h - 7, w * 0.9, 11, PRINT, INK);
  }]));
  CRISPS.forEach(([name, second, colors, accent], i) => out.push([`crisps${i}`, 180, 240, (g, w, h) => {
    fade(g, w, h, [colors[1], colors[0], colors[0], colors[1]]);
    g.globalAlpha = 0.16;
    rays(g, w / 2, h * 0.4, h, 18, '#fff');
    g.globalAlpha = 1;
    g.fillStyle = accent;
    g.beginPath();
    g.ellipse(w / 2, h * 0.34, w * 0.43, h * 0.155, -0.12, 0, 7);
    g.fill();
    g.save();
    g.translate(w / 2, h * 0.34);
    g.rotate(-0.12);
    words(g, name, 0, 0, w * 0.74, 54, SCRIPT, i === 5 ? '#14599a' : i === 1 || i === 3 || i === 4 || i === 2 ? colors[1] : '#fff', '', 0);
    g.restore();
    words(g, second, w / 2, h * 0.53, w * 0.72, 22, PRINT, '#fff', colors[1], 0.12);
    // A heap of crisps.
    const rand = rng(40 + i);
    for (let k = 0; k < 17; k++) {
      g.save();
      g.translate(w * (0.18 + rand() * 0.64), h * (0.69 + rand() * 0.17));
      g.rotate(rand() * 6);
      g.fillStyle = ['#f0b83a', '#ffd35e', '#e09a2a'][k % 3];
      g.beginPath();
      g.ellipse(0, 0, 19, 12 + rand() * 4, 0, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(150,80,10,.55)';
      g.lineWidth = 1.6;
      g.stroke();
      for (let q = 0; q < 4; q++) disc(g, rand() * 22 - 11, rand() * 12 - 6, 1.3, 'rgba(160,70,20,.7)');
      g.restore();
    }
    // Crimped ends.
    for (const y of [0, h - 11]) for (let k = 0; k < w; k += 5) { g.fillStyle = k % 10 ? 'rgba(255,255,255,.4)' : 'rgba(0,0,0,.18)'; g.fillRect(k, y, 5, 11); }
  }]));
  BARS.forEach(([name, colors, ink, edge], i) => out.push([`bar${i}`, 250, 104, (g, w, h) => {
    fade(g, w, h, colors, true);
    g.globalAlpha = 0.25;
    if (i % 2) for (let k = -2; k < 9; k++) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(k * 34, h); g.lineTo(k * 34 + 14, h); g.lineTo(k * 34 + 62, 0); g.lineTo(k * 34 + 48, 0); g.fill(); }
    else for (let k = 0; k < 12; k++) star(g, (k * 67) % w, (k * 41) % h, 6 + (k % 4) * 4, '#fff', 5, 0.5, k);
    g.globalAlpha = 1;
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(-0.05);
    words(g, name, 0, 0, w * 0.84, 62, i % 3 === 1 ? PRINT : SCRIPT, ink, edge, 0.1);
    g.restore();
  }]));
  WRAPS.forEach(([name, second, color, band, ink], i) => out.push([`wrap${i}`, 330, 130, (g, w, h) => {
    fade(g, w, h, [color, color]);
    g.fillStyle = 'rgba(255,255,255,.14)';
    for (let k = 0; k < 7; k++) g.fillRect(k * 50, 0, 20, h);
    for (const x of [w / 2, 0, w]) {
      g.fillStyle = band;
      g.beginPath();
      if (i % 2) g.ellipse(x, h / 2, 74, 41, 0, 0, 7);
      else g.roundRect(x - 78, h * 0.2, 156, h * 0.6, 20);
      g.fill();
      if (x !== w / 2) continue;
      words(g, name, x, h * 0.46, 134, 46, SCRIPT, ink);
      words(g, second, x, h * 0.71, 112, 15, PRINT, ink);
    }
    for (let k = 0; k < 9; k++) disc(g, (k * 91 + 20) % w, (k * 53 + 12) % h, 3 + (k % 3) * 2, 'rgba(255,255,255,.35)');
    g.fillStyle = band;
    g.fillRect(0, 0, w, 7);
    g.fillRect(0, h - 7, w, 7);
  }]));
  TINS.forEach(([name, second, color, art], i) => out.push([`tin${i}`, 330, 130, (g, w, h) => {
    fade(g, w, h, [color, color]);
    g.fillStyle = art;
    g.fillRect(0, h * 0.68, w, h * 0.32);
    const ink = i === 5 ? '#2f5a1e' : '#fff';
    for (let k = 0; k < 18; k++) disc(g, 104 + (k % 9) * 15 + (k > 8 ? 7 : 0), h * (k > 8 ? 0.9 : 0.8), 8.5, i === 3 ? '#ffb04a' : i === 1 ? '#ffe680' : i === 5 ? '#8ac84a' : '#8a3a1e');
    words(g, name, w / 2, h * 0.25, 124, 40, SCRIPT, ink);
    words(g, second, w / 2, h * 0.52, 124, 30, PRINT, ink);
    g.fillStyle = '#ffe3a0';
    g.fillRect(0, 0, w, 5);
  }]));
  JARS.forEach(([name, color, art], i) => out.push([`jar${i}`, 200, 90, (g, w, h) => {
    fade(g, w, h, [color, color]);
    g.strokeStyle = art;
    g.lineWidth = 5;
    g.strokeRect(w / 2 - 54, 7, 108, h - 14);
    words(g, name, w / 2, h * 0.44, 94, 34, SCRIPT, i === 3 || i === 5 || i === 4 ? '#fff3d0' : '#3a1a24');
    for (let k = 0; k < 5; k++) disc(g, w / 2 - 28 + k * 14, h * 0.74, 5.5, art);
  }]));
  for (const [i, [name, color, band]] of ([['JUICE', '#ffffff', '#ff8a1e'], ['OIL', '#f0c23a', '#b92f33'], ['SUDS', '#ffffff', '#2f6ad8'], ['MILK', '#ffffff', '#3f8ad0'], ['COFFEE', '#3a2018', '#e9a04a'], ['WASH', '#fff3a0', '#1f9a6a']] as const).entries()) out.push([`pack${i}`, 130, 150, (g, w, h) => {
    fade(g, w, h, [color, color]);
    g.fillStyle = band;
    g.fillRect(0, h * 0.62, w, h * 0.38);
    if (i === 0) { disc(g, w / 2, h * 0.66, 34, '#ffb03a'); for (let k = 0; k < 8; k++) { g.strokeStyle = '#fff3c8'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h * 0.66); g.lineTo(w / 2 + Math.cos(k * 0.785) * 28, h * 0.66 + Math.sin(k * 0.785) * 28); g.stroke(); } }
    else if (i === 1) { disc(g, w / 2, h * 0.66, 31, '#fff3dc'); words(g, '9', w / 2, h * 0.67, 50, 54, PRINT, '#b92f33'); }
    else if (i === 4) { disc(g, w / 2, h * 0.68, 30, '#fff3dc'); g.fillStyle = '#5a2f1e'; g.beginPath(); g.ellipse(w / 2, h * 0.68, 13, 21, 0.5, 0, 7); g.fill(); }
    else { star(g, w / 2, h * 0.68, 30, '#fff', 9, 0.6); star(g, w / 2, h * 0.68, 17, '#ffd23a', 5, 0.5); }
    words(g, ['Sunny Side', 'Route Nine', 'Bright', 'Mesa Farm', 'Night Owl', 'Oasis'][i], w / 2, h * 0.16, w * 0.88, 30, SCRIPT, i === 4 ? '#ffdf9f' : '#4a1f3a');
    words(g, name, w / 2, h * 0.37, w * 0.84, 34, PRINT, i === 4 ? '#fff' : band);
  }]);
  MAGS.forEach(([name, colors, art], i) => out.push([`mag${i}`, 130, 172, (g, w, h) => {
    fade(g, w, h, colors);
    if (art === 'sun') { disc(g, w / 2, h * 0.58, 36, '#ffe9a0'); mesa(g, w, h * 0.74, 30, '#5a1f3a'); }
    else if (art === 'moon') { disc(g, w * 0.5, h * 0.55, 34, '#ffe9c0'); disc(g, w * 0.62, h * 0.5, 30, '#45288a'); for (let k = 0; k < 16; k++) disc(g, (k * 47) % w, h * 0.25 + ((k * 31) % 110), 1.5, '#fff'); }
    else if (art === 'mesa') { mesa(g, w, h * 0.66, 48, '#a84a3a'); g.fillStyle = '#4a3a4a'; g.beginPath(); g.moveTo(w * 0.46, h * 0.68); g.lineTo(w * 0.54, h * 0.68); g.lineTo(w * 0.8, h); g.lineTo(w * 0.2, h); g.fill(); }
    else if (art === 'cactus') cactus(g, w / 2, h * 0.9, 84, '#1f7a5a');
    else for (let k = 0; k < 4; k++) star(g, w / 2, h * 0.58, 56 - k * 13, k % 2 ? '#ff4aa0' : '#ffe14a', 5, 0.5);
    words(g, name, w / 2, h * 0.12, w * 0.9, 42, PRINT, i === 3 || i === 5 ? '#5a1f3a' : '#fff');
    g.fillStyle = '#fff';
    g.fillRect(w - 30, h - 24, 24, 18);
    g.fillStyle = INK;
    for (let k = 0; k < 8; k++) g.fillRect(w - 28 + k * 2.6, h - 22, 1.3, 14);
    words(g, ['THE BEST SEATS', 'SIX NEW MOONS', '9 GREAT TRIPS', 'GROW YOUR OWN', 'GLOW UP!', 'PARK & WATCH'][i], w * 0.38, h * 0.9, w * 0.62, 15, PRINT, '#fff', 'rgba(40,10,40,.6)', 0.1);
  }]));

  // ---- Cloth. White parts take the color of the garment. ----
  const weave = (g: G, w: number, h: number, seed: number, amount = 0.1) => {
    const rand = rng(seed);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '30,15,40'},${rand() * amount})`;
      if (i % 2) g.fillRect(rand() * w, rand() * h, 1.4, 5 + rand() * 9);
      else g.fillRect(rand() * w, rand() * h, 5 + rand() * 9, 1.4);
    }
  };
  const cloth = (name: string, draw: Draw) => out.push([name, 200, 300, (g, w, h) => { fade(g, w, h, ['#fff', '#fff']); draw(g, w, h); if (name !== 'leather') weave(g, w, h, name.length * 7 + name.charCodeAt(0), name === 'denim' ? 0.1 : 0.05); }]);
  cloth('plain', () => undefined);
  cloth('dots', (g, w) => { for (let i = 0; i < 9; i++) for (let k = 0; k < 20; k++) disc(g, ((i + (k % 2) / 2) * w) / 8.5, k * 16, 4.4, '#3a2430'); });
  cloth('stripes', (g, w, h) => { for (let k = 0; k < 20; k++) { g.fillStyle = '#3a4a7a'; g.fillRect(0, (k * h) / 20, w, h / 46); } });
  cloth('plaid', (g, w, h) => { g.globalAlpha = 0.5; for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#1e1a2a' : '#7a1020'; g.fillRect(k * 32, 0, 15, h); g.fillRect(0, k * 35, w, 16); } g.fillStyle = '#ffe9a0'; for (let k = 0; k < 9; k++) { g.fillRect(k * 32 + 22, 0, 1.6, h); g.fillRect(0, k * 35 + 24, w, 1.6); } g.globalAlpha = 1; });
  cloth('flowers', (g) => { const rand = rng(5); for (let i = 0; i < 70; i++) { const [x, y] = [(i % 7) * 30 + rand() * 13, Math.floor(i / 7) * 30 + rand() * 13]; for (let k = 0; k < 2; k++) { g.fillStyle = '#2f7a5a'; g.beginPath(); g.ellipse(x + 7, y + 7, 7, 2.6, 0.8 + k, 0, 7); g.fill(); } for (let k = 0; k < 5; k++) disc(g, x + Math.cos(k * 1.257) * 4.6, y + Math.sin(k * 1.257) * 4.6, 3.6, i % 2 ? '#ff6a8a' : '#ffd24a'); disc(g, x, y, 2.3, '#8a2040'); } });
  cloth('denim', (g, w, h) => { fade(g, w, h, ['#dfe6f5', '#ffffff', '#cfd8ee'], true); const rand = rng(9); g.globalAlpha = 0.2; for (let i = 0; i < 2600; i++) { g.fillStyle = i % 3 ? '#2a3a6a' : '#fff'; g.fillRect(rand() * w, rand() * h, 0.9, 3 + rand() * 6); } g.globalAlpha = 1; });
  cloth('leather', (g, w, h) => { const rand = rng(3); for (let i = 0; i < 1500; i++) { g.strokeStyle = `rgba(30,10,10,${0.02 + rand() * 0.07})`; g.lineWidth = 0.9; g.beginPath(); g.arc(rand() * w, rand() * h, 1.5 + rand() * 3, rand() * 6, rand() * 6); g.stroke(); } });
  const tee = (name: string, draw: Draw) => out.push([name, 180, 210, (g, w, h) => { fade(g, w, h, ['#fff', '#fff']); draw(g, w, h); weave(g, w, h, name.charCodeAt(3) + 9, 0.07); }]);
  tee('tee0', (g, w, h) => { disc(g, w / 2, h * 0.36, 32, '#ff8a3a'); g.fillStyle = '#8a2a4a'; g.fillRect(w * 0.28, h * 0.4, w * 0.44, 16); words(g, 'ROUTE NINE', w / 2, h * 0.56, 96, 26, PRINT, '#8a2a4a'); });
  tee('tee1', (g, w, h) => { words(g, 'Alliance', w / 2, h * 0.34, 108, 42, SCRIPT, '#d8303f'); words(g, 'DRIVE-IN', w / 2, h * 0.48, 80, 20, PRINT, '#2f5a8a'); });
  tee('tee2', (g, w, h) => { cactus(g, w / 2, h * 0.56, 62, '#2f8a5a'); disc(g, w * 0.66, h * 0.28, 10, '#ffb03a'); });
  tee('tee3', (g, w, h) => { disc(g, w / 2, h * 0.38, 35, '#2b2038'); for (let i = 0; i < 5; i++) disc(g, w / 2 + Math.cos(i * 1.257) * 20, h * 0.38 + Math.sin(i * 1.257) * 20, 8, '#fff'); disc(g, w / 2, h * 0.38, 5, '#fff'); words(g, 'REEL LIFE', w / 2, h * 0.6, 90, 24, PRINT, '#2b2038'); });
  tee('tee4', (g, w, h) => { for (let i = 0; i < 4; i++) { g.fillStyle = ['#e2473a', '#ff9a3a', '#ffd24a', '#3fb5ae'][i]; g.fillRect(0, h * (0.3 + i * 0.055), w, 9); } });
  tee('tee5', (g, w, h) => { star(g, w / 2, h * 0.36, 36, '#ffb52e', 5, 0.48); words(g, '58', w / 2, h * 0.38, 30, 26, PRINT, '#5a1f3a'); });
  // A denim jacket or work shirt: collar, buttons and two pockets.
  out.push(['jacket', 220, 220, (g, w, h) => {
    fade(g, w, h, ['#e6ebf7', '#ffffff', '#d8dff0'], true);
    weave(g, w, h, 77, 0.2);
    g.strokeStyle = '#d99a4a';
    g.lineWidth = 2;
    g.setLineDash([5, 3]);
    for (const s of [-1, 1]) {
      g.strokeRect(w / 2 + s * 46 - 25, h * 0.3, 50, 52);
      g.beginPath(); g.moveTo(w / 2 + s * 46 - 25, h * 0.37); g.lineTo(w / 2 + s * 46, h * 0.43); g.lineTo(w / 2 + s * 46 + 25, h * 0.37); g.stroke();
      g.beginPath(); g.moveTo(w / 2 + s * 30, h * 0.56); g.lineTo(w / 2 + s * 22, h * 0.95); g.stroke();
      g.beginPath(); g.moveTo(w / 2 + s * 9, 0); g.lineTo(w / 2 + s * 9, h); g.stroke();
    }
    g.beginPath(); g.moveTo(0, h * 0.25); g.lineTo(w, h * 0.25); g.moveTo(0, h * 0.92); g.lineTo(w, h * 0.92); g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(20,20,60,.22)';
    g.fillRect(w / 2 - 1.5, 0, 3, h);
    for (let i = 0; i < 6; i++) disc(g, w / 2 + 5, h * (0.1 + i * 0.155), 3.6, '#d9a04a');
    for (const s of [-1, 1]) disc(g, w / 2 + s * 46, h * 0.41, 3.4, '#d9a04a');
  }]);
  out.push(['jeans', 150, 220, (g, w, h) => {
    fade(g, w, h, ['#cfd8ee', '#ffffff', '#dfe6f5', '#cfd8ee'], true);
    weave(g, w, h, 31, 0.22);
    g.fillStyle = 'rgba(255,255,255,.5)';
    for (const k of [0.25, 0.75]) { g.beginPath(); g.ellipse(w * k, h * 0.5, 13, 52, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#d99a4a';
    g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(0, 17); g.lineTo(w, 17); g.moveTo(w * 0.12, 17); g.quadraticCurveTo(w * 0.16, 44, w * 0.34, 46); g.moveTo(w * 0.88, 17); g.quadraticCurveTo(w * 0.84, 44, w * 0.66, 46); g.moveTo(w / 2, 17); g.lineTo(w / 2, 60); g.stroke();
    disc(g, w / 2, 9, 4, '#d9a04a');
  }]);

  // ---- Food skins ----
  out.push(['peel', 64, 64, (g, w, h) => { fade(g, w, h, ['#fff', '#fff']); const rand = rng(2); for (let i = 0; i < 420; i++) disc(g, rand() * w, rand() * h, 0.8, `rgba(${i % 2 ? '120,50,0' : '255,255,230'},.28)`); }]);
  out.push(['streaks', 96, 64, (g, w, h) => { fade(g, w, h, ['#ffe9a0', '#ffffff', '#ffffff', '#f0e0a0']); const rand = rng(4); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,${190 + rand() * 50},110,.5)`; g.fillRect(rand() * w, rand() * h * 0.5, 1.5, 9 + rand() * 24); } for (let i = 0; i < 60; i++) disc(g, rand() * w, rand() * h, 0.8, 'rgba(255,245,200,.8)'); }]);
  out.push(['melon', 128, 64, (g, w, h) => { fade(g, w, h, ['#3f8a3a', '#3f8a3a']); for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#1a4f24' : '#8ac05a'; g.lineWidth = i % 2 ? 7 : 2; g.beginPath(); for (let y = 0; y <= h; y += 6) g.lineTo((i + 0.5) * (w / 9) + Math.sin(y * 0.6 + i) * 3, y); g.stroke(); } }]);
  out.push(['pineapple', 96, 96, (g, w, h) => { fade(g, w, h, ['#b8862a', '#d8a03a', '#e0a83a']); for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const [cx, cy] = [(x + (y % 2) / 2) * 11.5, y * 11.5]; star(g, cx, cy, 8, '#8a5a1e', 4, 0.75); star(g, cx, cy, 5.5, '#f0c04a', 4, 0.75); disc(g, cx, cy, 1.5, '#6a3a14'); } }]);
  out.push(['corn', 64, 96, (g, w, h) => { fade(g, w, h, ['#e0a020', '#e0a020']); for (let y = 0; y < 14; y++) for (let x = 0; x < 9; x++) { g.fillStyle = (x + y) % 5 ? '#ffd84a' : '#ffe88a'; g.beginPath(); g.ellipse(x * 7.5 + 3, y * 7 + 3, 3.3, 3, 0, 0, 7); g.fill(); } }]);
  out.push(['gumballs', 190, 110, (g, w, h) => { fade(g, w, h, ['#5a2030', '#5a2030']); const rand = rng(8); for (let i = 0; i < 480; i++) { const [x, y] = [rand() * w, rand() * h]; disc(g, x, y, 6.2, ['#e2333f', '#2f9ad8', '#ffd23a', '#3fb54a', '#ff8a2a', '#fff3e0', '#b04ad0'][i % 7]); disc(g, x - 2, y - 2.3, 1.7, 'rgba(255,255,255,.75)'); } }]);
  out.push(['jellies', 190, 110, (g, w, h) => { fade(g, w, h, ['#6a2a5a', '#6a2a5a']); const rand = rng(18); for (let i = 0; i < 190; i++) { g.save(); g.translate(rand() * w, rand() * h); g.rotate(rand() * 6); g.fillStyle = ['#ff5a7a', '#8ae04a', '#ffb52e', '#5ac8f0', '#ff8ac8'][i % 5]; g.beginPath(); g.roundRect(-11, -5, 22, 10, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-7, -3, 11, 2); g.restore(); } }]);
  out.push(['swirls', 190, 110, (g, w, h) => { fade(g, w, h, ['#8a2a3a', '#8a2a3a']); const rand = rng(28); for (let i = 0; i < 90; i++) { const [x, y] = [rand() * w, rand() * h]; disc(g, x, y, 11, '#fff6f0'); g.fillStyle = i % 2 ? '#e2333f' : '#2fa88a'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, 11, k * 1.571, k * 1.571 + 0.8); g.fill(); } } }]);
  out.push(['sprinkles', 128, 64, (g, w, h) => { fade(g, w, h, ['#fff', '#fff']); const rand = rng(6); for (let i = 0; i < 130; i++) { g.save(); g.translate(rand() * w, rand() * h); g.rotate(rand() * 6); g.fillStyle = ['#ffe14a', '#4ac8f0', '#ffffff', '#8ae04a', '#a04ae0'][i % 5]; g.fillRect(-3, -1, 6, 2.2); g.restore(); } }]);
  out.push(['seeds', 64, 64, (g, w, h) => { fade(g, w, h, ['#e9a95a', '#d08a3a', '#b86a2a']); const rand = rng(7); for (let i = 0; i < 34; i++) { g.fillStyle = '#fff0c8'; g.beginPath(); g.ellipse(rand() * w, rand() * h * 0.6, 2, 1.3, rand() * 3, 0, 7); g.fill(); } }]);
  // Popcorn bucket, soda cup and chips box, each wrapped around.
  out.push(['bucket', 256, 150, (g, w, h) => { fade(g, w, h, ['#fff8ec', '#fff8ec']); for (let i = 0; i < 12; i++) { g.fillStyle = '#d8232f'; g.fillRect((i * w) / 12, 0, w / 24, h); } for (const x of [w / 2, 0, w]) { star(g, x, h * 0.52, 47, '#ffd24a', 15, 0.86); disc(g, x, h * 0.52, 36, '#a81428'); words(g, 'Popcorn', x, h * 0.53, 64, 30, SCRIPT, '#fff3c0'); } }]);
  out.push(['cup', 256, 150, (g, w, h) => { fade(g, w, h, ['#2f9a9a', '#3fc0b4']); g.fillStyle = '#ff8a5a'; g.beginPath(); g.moveTo(0, h * 0.7); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.72 + Math.sin(x / 20.4) * 9); g.lineTo(w, h); g.lineTo(0, h); g.fill(); for (const x of [w / 2, 0, w]) { disc(g, x, h * 0.4, 32, '#fff3dc'); star(g, x, h * 0.4, 23, '#ff6a5c', 5, 0.48); } }]);
  out.push(['popcorn', 128, 128, (g, w, h) => { fade(g, w, h, ['#e9c060', '#e9c060']); const rand = rng(12); for (let i = 0; i < 260; i++) { const [x, y] = [rand() * w, rand() * h]; disc(g, x, y, 6, i % 4 ? '#fff6da' : '#ffe39a'); disc(g, x + 4, y + 2, 4, '#fffdf0'); disc(g, x + 1, y + 4, 2, '#e0a84a'); } }]);

  // ---- Ice cream: creamy and full of small holes; the others have chips or crumbs of fruit in it ----
  const creamy = (name: string, more?: Draw) => out.push([name, 170, 170, (g, w, h) => {
    fade(g, w, h, ['#ffffff', '#ffffff']);
    const rand = rng(name.length * 31);
    g.lineCap = 'round';
    for (let i = 0; i < 130; i++) {
      // Streaks where the spoon dragged.
      const [x, y, l] = [rand() * w, rand() * h, 8 + rand() * 34];
      g.strokeStyle = i % 2 ? `rgba(110,60,50,${0.04 + rand() * 0.1})` : `rgba(255,255,255,${0.2 + rand() * 0.4})`;
      g.lineWidth = 0.8 + rand() * 2.4;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y - 5 + rand() * 8, x + l, y + rand() * 5); g.stroke();
    }
    for (let i = 0; i < 420; i++) { const [x, y, r] = [rand() * w, rand() * h, 0.5 + rand() * 1.5]; disc(g, x, y, r, `rgba(96,48,44,${0.1 + rand() * 0.2})`); disc(g, x + 0.5, y + 0.9, r * 0.7, 'rgba(255,255,255,.35)'); }
    more?.(g, w, h);
  }]);
  creamy('cream');
  creamy('chips', (g, w, h) => { const rand = rng(77); for (let i = 0; i < 58; i++) { g.save(); g.translate(rand() * w, rand() * h); g.rotate(rand() * 6); g.fillStyle = '#2c1510'; g.beginPath(); g.moveTo(-3.6, -1.6); g.lineTo(3, -2.4); g.lineTo(4, 1.5); g.lineTo(-2.5, 2.4); g.fill(); g.fillStyle = 'rgba(255,220,190,.35)'; g.fillRect(-2.5, -1.6, 4.5, 0.8); g.restore(); } });
  creamy('crumbs', (g, w, h) => { const rand = rng(78); for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(150,16,60,${0.25 + rand() * 0.5})`; g.beginPath(); g.ellipse(rand() * w, rand() * h, 1 + rand() * 3, 0.8 + rand() * 1.8, rand() * 3, 0, 7); g.fill(); } });
  // Dough: soft and pale, with flour pressed into it.
  out.push(['dough', 200, 160, (g, w, h) => {
    fade(g, w, h, ['#ffffff', '#ffffff']);
    const rand = rng(81);
    for (let i = 0; i < 46; i++) { const [x, y, r] = [rand() * w, rand() * h, 8 + rand() * 26]; const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, i % 2 ? 'rgba(186,140,80,.16)' : 'rgba(255,255,255,.6)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(150,104,56,${0.08 + rand() * 0.12})`; g.lineWidth = 0.8 + rand(); g.beginPath(); const [x, y] = [rand() * w, rand() * h]; g.moveTo(x, y); g.quadraticCurveTo(x + 9, y + 3, x + 12 + rand() * 20, y - 3 + rand() * 6); g.stroke(); }
    for (let i = 0; i < 500; i++) disc(g, rand() * w, rand() * h, 0.4 + rand() * 0.9, 'rgba(255,255,255,.8)');
  }]);
  // A baked wafer: crossing ridges with browned hollows between them.
  out.push(['waffle', 220, 130, (g, w, h) => {
    fade(g, w, h, ['#f6cf8e', '#e9b468', '#d99a4a']);
    const rand = rng(79);
    for (let i = 0; i < 60; i++) disc(g, rand() * w, rand() * h, 6 + rand() * 14, `rgba(${i % 2 ? '150,84,28' : '255,226,168'},.1)`);
    const step = 15.714;
    for (const [dx, dy, color, wide] of [[1.3, 1.5, 'rgba(112,58,18,.8)', 4.4], [0, 0, '#ffdfa4', 3.2], [-0.6, -0.7, 'rgba(255,248,222,.85)', 1.1]] as const) for (const k of [-1, 1]) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      for (let i = -14; i < 30; i++) { g.beginPath(); g.moveTo(i * step + dx, dy - 2); g.lineTo(i * step + k * (h + 4) * 0.8 + dx, h + 2 + dy); g.stroke(); }
    }
  }]);
  // Flaked chocolate, in long splinters.
  out.push(['bark', 90, 130, (g, w, h) => { fade(g, w, h, ['#d8b8a4', '#ffffff', '#c8a490'], true); const rand = rng(80); for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(${i % 2 ? '60,20,8' : '255,226,204'},${0.1 + rand() * 0.24})`; g.fillRect(rand() * w, rand() * h, 1 + rand() * 2.6, 14 + rand() * 46); } }]);

  // ---- Signs and tags ----
  out.push(['tags', 512, 26, (g, w, h) => { fade(g, w, h, ['#d8302f', '#d8302f']); for (let i = 0; i < 8; i++) { const x = i * 64 + 8; g.fillStyle = i % 3 === 1 ? '#ffe14a' : '#fff8ec'; g.fillRect(x, 3, 42, 20); words(g, ['$1.99', '$2.49', '2 FOR 3', '$0.99', '$3.25', '$1.50', '$4.00', '$2.75'][i], x + 21, 14, 36, 17, PRINT, '#b01e2a'); } }]);
  const sign = (name: string, w: number, h: number, draw: Draw) => out.push([name, w, h, draw]);
  sign('cold', 420, 74, (g, w, h) => { fade(g, w, h, ['#1f8ac0', '#5ad8e8']); g.globalAlpha = 0.5; for (let i = 0; i < 16; i++) star(g, (i * 61) % w, (i * 37) % h, 7 + (i % 3) * 4, '#fff', 6, 0.35, i); g.globalAlpha = 1; words(g, 'ICE COLD DRINKS', w / 2, h * 0.53, w * 0.86, 56, PRINT, '#fff', '#0f4f8a', 0.08); });
  sign('hungry', 420, 150, (g, w, h) => { fade(g, w, h, ['#e2332a', '#ff8a2a']); rays(g, w * 0.82, h * 0.55, w, 22, 'rgba(255,220,90,.3)'); words(g, 'HUNGRY FOR', w * 0.34, h * 0.28, w * 0.58, 48, PRINT, '#ffe14a', '#8a1020', 0.1); words(g, 'the Show?', w * 0.34, h * 0.64, w * 0.6, 66, SCRIPT, '#fff', '#8a1020', 0.1); g.fillStyle = '#f0b060'; g.beginPath(); g.ellipse(w * 0.82, h * 0.52, 52, 18, -0.2, 0, 7); g.fill(); g.fillStyle = '#c8402a'; g.beginPath(); g.ellipse(w * 0.82, h * 0.46, 58, 11, -0.2, 0, 7); g.fill(); g.strokeStyle = '#ffd23a'; g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 16; i++) g.lineTo(w * 0.7 + i * 6.4, h * 0.53 - i * 1.25 + (i % 2 ? 5 : -5)); g.stroke(); });
  sign('fresh', 300, 90, (g, w, h) => { fade(g, w, h, ['#2f8a4a', '#1f6a3a']); g.strokeStyle = '#ffe9a0'; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14); words(g, 'Farm Fresh', w / 2, h * 0.52, w * 0.8, 56, SCRIPT, '#fff3c8'); });
  sign('two', 150, 190, (g, w, h) => { fade(g, w, h, ['#ffe14a', '#ffb52e']); words(g, 'BEST', w / 2, h * 0.16, w * 0.8, 42, PRINT, '#c8202f'); words(g, 'VALUE', w / 2, h * 0.36, w * 0.86, 46, PRINT, '#c8202f'); star(g, w / 2, h * 0.71, 50, '#c8202f', 16, 0.84); words(g, '2 for 3', w / 2, h * 0.715, 76, 34, SCRIPT, '#fff'); });
  sign('sodas', 200, 270, (g, w, h) => { fade(g, w, h, ['#1f9ab0', '#a8f0e0']); rays(g, w / 2, h * 0.66, h, 20, 'rgba(255,255,255,.22)'); words(g, 'Fizz Nine', w / 2, h * 0.14, w * 0.86, 58, SCRIPT, '#fff', '#a8142a', 0.13); for (let i = 0; i < 3; i++) { const x = w * (0.24 + i * 0.26); const c = ['#d81e3a', '#ff8a1e', '#3fa83a'][i]; g.fillStyle = c; g.beginPath(); g.moveTo(x - 9, h * 0.36); g.lineTo(x + 9, h * 0.36); g.lineTo(x + 11, h * 0.48); g.quadraticCurveTo(x + 24, h * 0.55, x + 22, h * 0.64); g.lineTo(x + 22, h * 0.88); g.lineTo(x - 22, h * 0.88); g.lineTo(x - 22, h * 0.64); g.quadraticCurveTo(x - 24, h * 0.55, x - 11, h * 0.48); g.fill(); g.fillStyle = '#fff3dc'; g.fillRect(x - 22, h * 0.64, 44, 32); g.fillRect(x - 10, h * 0.33, 20, 9); words(g, '9', x, h * 0.7, 30, 30, PRINT, c); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x - 15, h * 0.55, 4, 80); } words(g, 'THREE FLAVORS. ONE NIGHT.', w / 2, h * 0.945, w * 0.86, 20, PRINT, '#0f4f5a'); });
  sign('crateTag', 90, 40, (g, w, h) => { fade(g, w, h, ['#fff8e0', '#fff8e0']); words(g, 'FRESH', w / 2, h * 0.3, w * 0.8, 17, PRINT, '#2f7a3a'); words(g, '$0.99', w / 2, h * 0.7, w * 0.8, 22, PRINT, '#c8202f'); });
  // Brushed steel: soft reflections of a bright room, and fine lines along it.
  sign('steel', 180, 180, (g, w, h) => {
    fade(g, w, h, ['#f2f4fa', '#c2c6d4', '#a2a7b8', '#b4b9c8', '#e6e9f2', '#adb2c2']);
    for (const [x, r, c] of [[0.16, 0.2, '255,255,255'], [0.42, 0.14, '70,74,96'], [0.68, 0.22, '255,255,255'], [0.9, 0.12, '80,84,106']] as const) {
      const f = g.createRadialGradient(w * x, h * 0.5, 0, w * x, h * 0.5, w * r);
      f.addColorStop(0, `rgba(${c},.17)`);
      f.addColorStop(1, `rgba(${c},0)`);
      g.save();
      g.translate(0, -h);
      g.scale(1, 3);
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
      g.restore();
    }
    const rand = rng(80);
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '50,54,74'},${0.03 + rand() * 0.09})`; g.fillRect(0, rand() * h, w, 0.8); }
  });
  sign('sack', 190, 230, (g, w, h) => {
    fade(g, w, h, ['#a87c48', '#b88a54', '#9c7040']);
    const rand = rng(66);
    for (let i = 0; i < w; i += 3) { g.fillStyle = `rgba(${i % 2 ? '70,42,18' : '235,200,140'},${0.1 + rand() * 0.16})`; g.fillRect(i, 0, 1.4, h); }
    for (let i = 0; i < h; i += 3) { g.fillStyle = `rgba(${i % 2 ? '70,42,18' : '235,200,140'},${0.1 + rand() * 0.16})`; g.fillRect(0, i, w, 1.4); }
    star(g, w / 2, h * 0.34, 24, '#a8242c', 5, 0.48);
    words(g, 'MESA FARM', w / 2, h * 0.52, w * 0.6, 24, PRINT, '#4a2c18');
    words(g, 'POTATOES', w / 2, h * 0.64, w * 0.7, 36, PRINT, '#8f2228');
    words(g, '55 LBS', w / 2, h * 0.77, w * 0.4, 24, PRINT, '#4a2c18');
  });
  sign('case', 180, 120, (g, w, h) => {
    fade(g, w, h, ['#fff4de', '#fff4de']);
    g.fillStyle = '#a8242e';
    g.fillRect(0, 0, w, h * 0.24);
    words(g, 'Mesa Cola', w / 2, h * 0.45, w * 0.8, 42, SCRIPT, '#a8242e');
    words(g, 'SINCE SUNSET', w / 2, h * 0.65, w * 0.5, 16, PRINT, '#4a2030');
    star(g, w / 2, h * 0.83, 11, '#a8242e', 5, 0.48);
    words(g, '24', w * 0.9, h * 0.13, 26, 24, PRINT, '#fff4de');
  });
  sign('dial', 60, 60, (g, w, h) => { fade(g, w, h, ['#fff3dc', '#fff3dc']); g.strokeStyle = INK; g.lineWidth = 3; for (let i = 0; i < 9; i++) { const a = 2.4 + i * 0.56; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 20, h / 2 + Math.sin(a) * 20); g.lineTo(w / 2 + Math.cos(a) * 27, h / 2 + Math.sin(a) * 27); g.stroke(); } g.strokeStyle = '#d8302f'; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w * 0.72, h * 0.25); g.stroke(); });
  return out;
}

let made: Labels | undefined;
/** The sheet, drawn once and shared by every shop. `scale` below 1 makes it smaller for phones. */
export function labels(scale: number): Labels {
  if (made) return made;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * scale;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas drawing is not available');
  g.scale(scale, scale);
  const cells = new Map<string, Cell>();
  // Tallest first, in rows, with a border of each picture's own edge so neighbors never bleed in.
  const gap = 6;
  let [x, y, row] = [0, 0, 0];
  for (const [name, w, h, draw] of everything().sort((a, b) => b[2] - a[2])) {
    if (x + w + gap > SIZE) { x = 0; y += row; row = 0; }
    row = Math.max(row, h + gap);
    if (y + h + gap > SIZE) throw new Error('The label sheet is full');
    const art = document.createElement('canvas');
    art.width = Math.ceil(w * scale);
    art.height = Math.ceil(h * scale);
    const a = art.getContext('2d')!;
    a.scale(scale, scale);
    draw(a, w, h);
    g.drawImage(art, x, y, w + gap, h + gap);
    g.drawImage(art, x + gap / 2, y + gap / 2, w, h);
    cells.set(name, { u: (x + gap / 2 + 1) / SIZE, v: 1 - (y + gap / 2 + h - 1) / SIZE, w: (w - 2) / SIZE, h: (h - 2) / SIZE });
    x += w + gap;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  made = {
    texture,
    cell(name) {
      const c = cells.get(name);
      if (!c) throw new Error(`No label called ${name}`);
      return c;
    },
  };
  return made;
}
