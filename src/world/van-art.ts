import { canvasTexture } from './util';

/**
 * Everything painted on the ice cream van, on one sheet: three mascots of our own, the
 * slogans and the menu, and the lamps, grille, glass and dust of the van itself. Sizes are in dots; `place` tells where each one is.
 */
type G = CanvasRenderingContext2D;
const W = 1600;
const H = 1060;
export const ART = { side: [0, 0, 1020, 600], low: [0, 608, 600, 252], menu: [1028, 0, 252, 360], rear: [1028, 368, 252, 110], sign: [1028, 486, 252, 74],
  hood: [608, 608, 560, 170], screen: [608, 786, 560, 268], lamp: [1290, 0, 306, 130], grille: [1290, 138, 306, 110], vent: [1290, 256, 306, 40], fog: [1290, 304, 130, 56], plate: [1290, 368, 210, 86], badge: [1290, 462, 230, 146], dust: [0, 868, 600, 186],
} as const;
export type Art = keyof typeof ART;
export const artUv = (name: Art, u: number, v: number): [number, number] => {
  const [x, y, w, h] = ART[name];
  return [(x + u * w) / W, 1 - (y + (1 - v) * h) / H];
};
const SCRIPT = '"Oleo Script"';
const PRINT = '"Barlow Condensed"';
const INK = '#3a1c36';

function words(g: G, text: string, x: number, y: number, wide: number, size: number, face: string, color: string, edge?: [string, number], tilt = 0, drop?: string) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.font = `700 ${size}px ${face}`;
  const k = Math.min(1, wide / g.measureText(text).width);
  g.scale(k, k);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (drop) {
    g.strokeStyle = g.fillStyle = drop;
    g.lineWidth = (edge?.[1] ?? 0) + 4;
    for (let i = 7; i > 0; i--) g.strokeText(text, i, i);
  }
  if (edge) {
    [g.strokeStyle, g.lineWidth] = edge;
    g.strokeText(text, 0, 0);
  }
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}
const shape = (g: G, color: string, path: () => void, line = 5) => {
  g.beginPath();
  path();
  g.fillStyle = color;
  g.fill();
  if (!line) return;
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.lineJoin = g.lineCap = 'round';
  g.stroke();
};
const oval = (g: G, color: string, x: number, y: number, rx: number, ry = rx, turn = 0, line = 5) => shape(g, color, () => g.ellipse(x, y, rx, ry, turn, 0, 7), line);
function stroke(g: G, color: string, wide: number, points: number[][], edge = true) {
  g.lineCap = g.lineJoin = 'round';
  for (const [c, w] of edge ? [[INK, wide + 9], [color, wide]] as const : [[color, wide]] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    points.forEach(([x, y], i) => {
      if (!i) return g.moveTo(x, y);
      const [px, py] = points[i - 1];
      if (i === points.length - 1) g.lineTo(x, y);
      else g.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
    });
    g.stroke();
  }
}
function glove(g: G, x: number, y: number, s = 1, flip = 1) {
  for (const [dx, dy] of [[-11, -10], [0, -15], [11, -10]]) oval(g, '#fff', x + dx * s, y + dy * s, 7 * s, 11 * s, dx * 0.03, 4);
  oval(g, '#fff', x - 15 * s * flip, y + 3 * s, 10 * s, 6 * s, 0.5 * flip, 4);
  oval(g, '#fff', x, y + 2 * s, 15 * s, 13 * s, 0, 4);
}
function face(g: G, x: number, y: number, s: number, look: number, smile = true, lashes = false) {
  for (const k of [-1, 1]) {
    oval(g, '#fff', x + k * 15 * s, y, 13 * s, 17 * s, 0, 3.5);
    oval(g, INK, x + k * 15 * s + look * 4 * s, y + 3 * s, 6.5 * s, 9 * s, 0, 0);
    oval(g, '#fff', x + k * 15 * s + look * 4 * s + 2.5 * s, y - 1.5 * s, 2.6 * s, 2.6 * s, 0, 0);
    if (lashes) for (const a of [-0.5, 0, 0.5]) stroke(g, INK, 3, [[x + k * (15 + a * 14) * s, y - 15 * s], [x + k * (18 + a * 22) * s, y - 25 * s]], false);
    oval(g, 'rgba(255,90,120,.45)', x + k * 29 * s, y + 20 * s, 9 * s, 6 * s, 0, 0);
  }
  if (!smile) return;
  shape(g, '#8a1a34', () => {
    g.moveTo(x - 17 * s, y + 23 * s);
    g.quadraticCurveTo(x, y + 27 * s, x + 17 * s, y + 23 * s);
    g.quadraticCurveTo(x + 2 * s, y + 49 * s, x - 17 * s, y + 23 * s);
  }, 3.5);
  oval(g, '#ff7a90', x + s, y + 36 * s, 7 * s, 4 * s, 0, 0);
}

/** Vanilla, a soft-serve cone with a great deal of hair. */
function vanilla(g: G, x: number, y: number) {
  stroke(g, '#e0a050', 13, [[x - 46, y + 96], [x - 84, y + 120], [x - 62, y + 62]]);
  glove(g, x - 62, y + 52, 1, -1);
  shape(g, '#eba95a', () => { g.moveTo(x - 56, y + 56); g.lineTo(x + 56, y + 56); g.lineTo(x + 6, y + 214); g.quadraticCurveTo(x, y + 222, x - 6, y + 214); g.closePath(); });
  g.save();
  g.clip();
  g.strokeStyle = '#b8742e';
  g.lineWidth = 3.5;
  for (let i = -6; i < 12; i++) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x - 80, y + 40 + i * 22 + (k > 0 ? 0 : 88)); g.lineTo(x + 80, y + 40 + i * 22 + (k > 0 ? 88 : 0)); g.stroke(); }
  g.restore();
  for (const [dy, w, h] of [[38, 68, 27], [6, 60, 30], [-34, 46, 27], [-66, 30, 21]]) oval(g, '#fff3cf', x + Math.sin(dy) * 4, y + dy, w, h, -0.1);
  shape(g, '#fff3cf', () => { g.moveTo(x - 21, y - 78); g.quadraticCurveTo(x - 4, y - 128, x + 32, y - 120); g.quadraticCurveTo(x + 12, y - 108, x + 20, y - 74); g.closePath(); });
  oval(g, '#fff3cf', x, y + 2, 54, 26, 0, 0);
  face(g, x + 2, y - 6, 1, 0.6, true, true);
  stroke(g, '#e0a050', 13, [[x + 44, y + 92], [x + 82, y + 102], [x + 104, y + 60]]);
  glove(g, x + 106, y + 50);
}
/** Mister Fudge, an ice lolly with a top hat, a monocle and a cane. */
function fudge(g: G, x: number, y: number) {
  stroke(g, '#e8c48a', 20, [[x, y + 150], [x, y + 218]]);
  stroke(g, '#5c2f22', 15, [[x - 50, y + 78], [x - 96, y + 92], [x - 104, y + 128]]);
  glove(g, x - 106, y + 134);
  stroke(g, '#2c1c40', 8, [[x - 108, y + 128], [x - 84, y + 218]]);
  oval(g, '#ffd25a', x - 110, y + 122, 11);
  shape(g, '#6d3826', () => { g.moveTo(x - 62, y + 160); g.lineTo(x - 62, y - 30); g.quadraticCurveTo(x - 60, y - 96, x, y - 96); g.quadraticCurveTo(x + 60, y - 96, x + 62, y - 30); g.lineTo(x + 62, y + 160); g.quadraticCurveTo(x, y + 176, x - 62, y + 160); });
  // Where somebody has already had a bite.
  shape(g, '#ffe7ef', () => { g.moveTo(x + 64, y + 84); g.quadraticCurveTo(x + 40, y + 88, x + 44, y + 108); g.quadraticCurveTo(x + 26, y + 118, x + 42, y + 134); g.quadraticCurveTo(x + 42, y + 150, x + 64, y + 148); g.closePath(); });
  for (const k of [-1, 1]) stroke(g, '#522618', 7, [[x + k * 27, y + 60], [x + k * 27, y + 128]], false);
  stroke(g, 'rgba(255,255,255,.5)', 9, [[x - 46, y - 34], [x - 40, y - 62], [x - 26, y - 78]], false);
  face(g, x, y - 8, 1.08, -0.5);
  g.strokeStyle = '#ffd25a';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(x + 16, y - 7, 23, 0, 7);
  g.moveTo(x + 34, y + 8);
  g.quadraticCurveTo(x + 62, y + 40, x + 46, y + 66);
  g.stroke();
  // Hat.
  shape(g, '#4a35a8', () => { g.moveTo(x - 44, y - 82); g.lineTo(x - 54, y - 176); g.quadraticCurveTo(x, y - 192, x + 54, y - 176); g.lineTo(x + 44, y - 82); g.closePath(); });
  shape(g, '#ff5a6a', () => { g.moveTo(x - 46, y - 104); g.lineTo(x + 46, y - 104); g.lineTo(x + 44, y - 82); g.lineTo(x - 44, y - 82); g.closePath(); });
  oval(g, '#4a35a8', x, y - 80, 80, 14, -0.04);
  for (const k of [-1, 1]) shape(g, '#ff5a6a', () => { g.moveTo(x, y + 52); g.lineTo(x + k * 30, y + 38); g.lineTo(x + k * 30, y + 66); g.closePath(); }, 4);
  oval(g, '#ff8a94', x, y + 52, 7, 7, 0, 4);
  stroke(g, '#5c2f22', 15, [[x + 58, y + 64], [x + 96, y + 54], [x + 92, y + 12]]);
  glove(g, x + 92, y + 2);
}
/** Cherry, a sundae in a tall glass. */
function cherry(g: G, x: number, y: number) {
  stroke(g, '#ffb3c6', 13, [[x + 52, y + 92], [x + 92, y + 112], [x + 108, y + 72]]);
  glove(g, x + 110, y + 62);
  shape(g, 'rgba(190,240,246,.92)', () => { g.moveTo(x - 64, y + 40); g.quadraticCurveTo(x - 52, y + 140, x - 14, y + 162); g.lineTo(x - 12, y + 196); g.lineTo(x - 42, y + 214); g.lineTo(x + 42, y + 214); g.lineTo(x + 12, y + 196); g.lineTo(x + 14, y + 162); g.quadraticCurveTo(x + 52, y + 140, x + 64, y + 40); g.closePath(); });
  g.fillStyle = '#ff7d9c';
  g.beginPath(); g.moveTo(x - 55, y + 60); g.quadraticCurveTo(x - 40, y + 134, x, y + 152); g.quadraticCurveTo(x + 40, y + 134, x + 55, y + 60); g.fill();
  g.fillStyle = '#fff3cf';
  g.beginPath(); g.moveTo(x - 49, y + 92); g.quadraticCurveTo(x, y + 104, x + 49, y + 92); g.quadraticCurveTo(x + 34, y + 136, x, y + 150); g.quadraticCurveTo(x - 34, y + 136, x - 49, y + 92); g.fill();
  oval(g, '#ffc6d6', x - 32, y + 14, 42, 38);
  oval(g, '#bdf0d4', x + 32, y + 14, 42, 38);
  oval(g, '#fff6e4', x, y - 22, 52, 46);
  shape(g, '#7a3a24', () => { g.moveTo(x - 48, y - 36); g.quadraticCurveTo(x - 30, y - 84, x, y - 84); g.quadraticCurveTo(x + 30, y - 84, x + 48, y - 36); g.quadraticCurveTo(x + 40, y - 14, x + 30, y - 38); g.quadraticCurveTo(x + 18, y - 50, x + 8, y - 40); g.quadraticCurveTo(x - 8, y - 26, x - 18, y - 42); g.quadraticCurveTo(x - 34, y - 12, x - 48, y - 36); });
  face(g, x - 2, y - 12, 0.95, -0.7, true, true);
  stroke(g, '#3f8a3a', 5, [[x + 4, y - 108], [x + 12, y - 138], [x + 34, y - 148]], false);
  oval(g, '#e0213a', x + 2, y - 96, 20);
  oval(g, '#fff', x - 5, y - 103, 5, 4, 0, 0);
  for (const [dx, dy, a, c] of [[-26, -58, 0.4, '#ffe14a'], [20, -62, 1.3, '#5ad0f0'], [-6, -70, 2.2, '#ff8ac0'], [34, -44, 0.2, '#8ae04a']] as const) stroke(g, c, 5, [[x + dx, y + dy], [x + dx + Math.cos(a) * 11, y + dy + Math.sin(a) * 11]], false);
  stroke(g, '#ffb3c6', 13, [[x - 54, y + 86], [x - 88, y + 82], [x - 104, y + 118]]);
  glove(g, x - 106, y + 126, 1, -1);
}

export function vanArt(full: boolean) {
  const k = full ? 1.28 : 0.6;
  return canvasTexture(W * k, H * k, (g) => {
    g.scale(k, k);
    const at = (name: Art, draw: (w: number, h: number) => void) => {
      const [x, y, w, h] = ART[name];
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.translate(x, y);
      draw(w, h);
      g.restore();
    };
    at('side', () => {
      // A cloud of cream that the three of them stand on.
      for (const [x, y, r] of [[70, 566, 66], [160, 584, 84], [270, 578, 90], [380, 586, 84], [470, 572, 62]]) oval(g, '#fff6e6', x, y, r, r * 0.62, 0, 0);
      fudge(g, 268, 322);
      vanilla(g, 112, 342);
      cherry(g, 428, 344);
      words(g, 'Our scoops', 742, 122, 480, 124, SCRIPT, '#fff8ea', ['#e0453a', 20], -0.09, '#b02a30');
      words(g, 'are so loopy!', 778, 248, 470, 124, SCRIPT, '#fff8ea', ['#e0453a', 20], -0.09, '#b02a30');
      words(g, 'Sundae Driver', 768, 392, 440, 92, SCRIPT, '#ffffff', ['#4a35a8', 15]);
      words(g, 'WE’LL SCOOP YOUR EVENT!', 768, 466, 430, 46, PRINT, '#ffffff', ['#8a2a62', 7]);
      words(g, 'JUST FOLLOW THE JINGLE', 768, 516, 380, 36, PRINT, '#5a2f9a');
    });
    at('low', (w) => {
      words(g, 'Sundae Driver', w / 2, 84, 540, 138, SCRIPT, '#fff8ea', ['#e0453a', 20], -0.03, '#b02a30');
      words(g, 'Life is short, lick it fast!', w / 2, 176, 500, 66, SCRIPT, '#ffe9a0', ['#4a35a8', 12]);
      for (let i = 0; i < 28; i++) {
        const [x, y] = [(i * 173) % 590, 228 + ((i * 7) % 16)];
        stroke(g, ['#ffe14a', '#5ad0f0', '#ffffff', '#8ae04a', '#ff6a8a'][i % 5], 5, [[x, y], [x + Math.cos(i) * 11, y + Math.sin(i * 2) * 6]], false);
      }
    });
    at('menu', (w, h) => {
      shape(g, '#fff6e2', () => g.roundRect(4, 4, w - 8, h - 8, 18), 0);
      g.strokeStyle = '#3fb5ae';
      g.lineWidth = 8;
      g.beginPath();
      g.roundRect(8, 8, w - 16, h - 16, 15);
      g.stroke();
      words(g, 'Today’s scoops', w / 2, 42, 210, 46, SCRIPT, '#d8384a');
      const list: [string, string][] = [['MESA VANILLA', '#fff0c0'], ['SUNSET SWIRL', '#ff9a6a'], ['CACTUS MINT', '#9fe0b8'], ['ROCKY ROAD TRIP', '#8a5236'], ['POPCORN CARAMEL', '#f0c068'], ['MIDNIGHT BERRY', '#8a5ac0']];
      list.forEach(([name, color], i) => {
        const y = 90 + i * 40;
        oval(g, color, 36, y - 4, 14, 13, 0, 3);
        shape(g, '#e0a050', () => { g.moveTo(25, y + 4); g.lineTo(47, y + 4); g.lineTo(36, y + 20); g.closePath(); }, 3);
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.font = `700 26px ${PRINT}`;
        g.fillStyle = INK;
        g.fillText(name, 60, y + 2, w - 78);
      });
      words(g, 'PAY WITH A SMILE', w / 2, h - 26, 200, 28, PRINT, '#1f7f80');
    });
    at('rear', (w) => {
      words(g, 'CAREFUL!', w / 2, 30, 200, 48, PRINT, '#fff8ea', ['#8a2a62', 8]);
      words(g, 'I brake for sprinkles', w / 2, 80, w - 20, 44, SCRIPT, '#ffe9a0', ['#8a2a62', 8]);
    });
    at('sign', (w, h) => {
      g.fillStyle = '#fff3d8';
      g.fillRect(0, 0, w, h);
      words(g, 'Ice Cream', w / 2, h / 2 + 2, w - 24, 72, SCRIPT, '#e0345a');
    });
    at('hood', (w, h) => {
      // Letters along a gentle arch.
      const text = 'Sundae Driver';
      g.font = `700 92px ${SCRIPT}`;
      const whole = g.measureText(text).width;
      const k = Math.min(1, (w - 60) / whole);
      const r = 900;
      let x = -whole / 2;
      for (const letter of text) {
        const step = g.measureText(letter).width;
        const a = ((x + step / 2) * k) / r;
        words(g, letter, w / 2 + Math.sin(a) * r, h * 0.62 + (1 - Math.cos(a)) * r, 200, 92 * k, SCRIPT, '#ffffff', ['#a8246c', 9], a);
        g.font = `700 92px ${SCRIPT}`;
        x += step;
      }
    });
    at('screen', (w, h) => {
      // The cab behind dark glass: seats, a wheel, a dashboard, and a small cone on the mirror.
      const f = g.createLinearGradient(0, 0, 0, h);
      f.addColorStop(0, 'rgba(44,34,66,.75)');
      f.addColorStop(0.6, 'rgba(20,16,32,.9)');
      f.addColorStop(1, 'rgba(8,7,13,.97)');
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
      for (const x of [0.3, 0.7]) {
        shape(g, '#4a3852', () => g.roundRect(w * x - 62, h * 0.36, 124, h * 0.5, 26), 0);
        shape(g, '#5b4764', () => g.roundRect(w * x - 32, h * 0.2, 64, 48, 16), 0);
        g.strokeStyle = 'rgba(255,190,225,.25)';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(w * x - 60, h * 0.37, 120, h * 0.5, 26);
        g.stroke();
      }
      shape(g, '#15121d', () => { g.moveTo(0, h); g.lineTo(0, h * 0.86); g.quadraticCurveTo(w * 0.5, h * 0.72, w, h * 0.86); g.lineTo(w, h); g.closePath(); }, 0);
      g.strokeStyle = '#0c0a12';
      g.lineWidth = 11;
      g.beginPath();
      g.ellipse(w * 0.7, h * 0.74, 56, 38, 0, 0, 7);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.22)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(w * 0.7, h * 0.725, 55, 37, 0, Math.PI, 0);
      g.stroke();
      shape(g, '#0e0c15', () => g.roundRect(w / 2 - 44, 4, 88, 24, 9), 0);
      stroke(g, '#d8c8e0', 2, [[w / 2, 28], [w / 2 + 2, 58]], false);
      shape(g, '#e0a050', () => { g.moveTo(w / 2 - 10, 76); g.lineTo(w / 2 + 14, 76); g.lineTo(w / 2 + 2, 106); g.closePath(); }, 2);
      oval(g, '#ff8ab0', w / 2 + 2, 68, 14, 13, 0, 2);
      // The evening sky in the glass, and the curved marks of the wipers.
      for (const [x0, x1, c] of [[0.02, 0.2, 0.2], [0.24, 0.3, 0.12], [0.8, 0.86, 0.1]]) {
        g.fillStyle = `rgba(255,196,214,${c})`;
        g.beginPath();
        g.moveTo(w * x0 + 90, 0); g.lineTo(w * x1 + 90, 0); g.lineTo(w * x1 - 20, h); g.lineTo(w * x0 - 20, h);
        g.fill();
      }
      g.strokeStyle = 'rgba(210,180,190,.1)';
      g.lineWidth = 30;
      for (const x of [0.3, 0.74]) { g.beginPath(); g.arc(w * x, h * 1.1, h * 0.84, Math.PI * 1.12, Math.PI * 1.8); g.stroke(); }
      g.strokeStyle = '#08070c';
      g.lineWidth = 13;
      g.strokeRect(2, 2, w - 4, h - 4);
    });
    at('lamp', (w, h) => {
      // Inner end on the left. Dark housing, bright bezels and cut glass.
      const line = () => { g.moveTo(w * 0.02, h * 0.3); g.lineTo(w * 0.5, h * 0.08); g.lineTo(w * 0.97, h * 0.03); g.quadraticCurveTo(w * 1, h * 0.3, w * 0.9, h * 0.72); g.lineTo(w * 0.72, h * 0.93); g.lineTo(w * 0.12, h * 0.9); g.quadraticCurveTo(w * 0.03, h * 0.8, w * 0.02, h * 0.3); g.closePath(); };
      g.save();
      g.beginPath();
      line();
      g.clip();
      const f = g.createLinearGradient(0, 0, w, h);
      for (const [t, c] of [[0, '#8f95a8'], [0.3, '#2a2b38'], [0.55, '#5d6274'], [0.8, '#1a1a24'], [1, '#6a6f82']] as const) f.addColorStop(t, c);
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 0.28;
      for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#fff' : '#0a0a12'; g.fillRect(i * 12, 0, 4, h); }
      g.globalAlpha = 1;
      for (const [x, y, r] of [[0.5, 0.48, 35], [0.24, 0.52, 24]]) {
        for (const [q, c] of [[1, '#e8ebf4'], [0.84, '#1b1b26'], [0.66, '#a9b0c6'], [0.5, '#eef4ff']] as const) oval(g, c, w * x, h * y, r * q, r * q, 0, 0);
        oval(g, '#ffffff', w * x - r * 0.2, h * y - r * 0.24, r * 0.16, r * 0.12, 0, 0);
      }
      shape(g, 'rgba(255,150,60,.85)', () => { g.moveTo(w * 0.77, h * 0.2); g.lineTo(w * 0.92, h * 0.16); g.lineTo(w * 0.87, h * 0.56); g.lineTo(w * 0.76, h * 0.66); g.closePath(); }, 0);
      g.fillStyle = 'rgba(255,255,255,.2)';
      g.beginPath(); g.moveTo(w * 0.1, 0); g.lineTo(w * 0.34, 0); g.lineTo(w * 0.2, h); g.lineTo(0, h); g.fill();
      g.restore();
      g.beginPath();
      line();
      g.strokeStyle = '#14121a';
      g.lineWidth = 7;
      g.stroke();
      g.strokeStyle = '#d9dce6';
      g.lineWidth = 2.2;
      g.stroke();
    });
    at('grille', (w, h) => {
      const line = () => { g.moveTo(w * 0.01, h * 0.5); g.lineTo(w * 0.1, h * 0.04); g.lineTo(w * 0.9, h * 0.04); g.lineTo(w * 0.99, h * 0.5); g.lineTo(w * 0.895, h * 0.96); g.lineTo(w * 0.105, h * 0.96); g.closePath(); };
      g.save();
      g.beginPath();
      line();
      g.clip();
      g.fillStyle = '#121018';
      g.fillRect(0, 0, w, h);
      // Honeycomb, a little brighter at the top of every cell.
      for (let y = 0; y < 15; y++) for (let x = 0; x < 32; x++) {
        const [cx, cy] = [x * 10 + (y % 2) * 5, y * 8.4];
        g.strokeStyle = '#3c3a48';
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i <= 6; i++) g.lineTo(cx + Math.sin(i * 1.0472) * 5, cy + Math.cos(i * 1.0472) * 5);
        g.stroke();
        g.fillStyle = 'rgba(160,156,180,.35)';
        g.fillRect(cx - 3.5, cy - 5, 7, 1.2);
      }
      for (const x of [0.16, 0.84]) { g.fillStyle = '#08070c'; g.fillRect(w * x - 2, 0, 4, h); }
      oval(g, '#8f1c4a', w / 2, h * 0.5, 20, 14, 0, 0);
      shape(g, '#ffe2b0', () => { g.moveTo(w / 2 - 5, h * 0.52); g.lineTo(w / 2 + 5, h * 0.52); g.lineTo(w / 2, h * 0.61); g.closePath(); }, 0);
      oval(g, '#ffffff', w / 2, h * 0.46, 6, 5.5, 0, 0);
      g.restore();
    });
    at('vent', (w, h) => {
      shape(g, '#100e16', () => { g.moveTo(w * 0.04, 1); g.lineTo(w * 0.96, 1); g.lineTo(w, h - 1); g.lineTo(0, h - 1); g.closePath(); }, 0);
      g.fillStyle = '#3a3746';
      for (let i = 1; i < 4; i++) g.fillRect(w * 0.03, i * 9.5, w * 0.94, 2);
      for (let i = 1; i < 16; i++) g.fillRect(i * 19, 3, 1.5, h - 6);
    });
    at('fog', (w, h) => {
      // The lamp is at the outer end, in a dark slot that narrows inwards.
      shape(g, '#16131c', () => { g.moveTo(4, h * 0.24); g.quadraticCurveTo(w * 0.3, 0, w * 0.5, h * 0.2); g.lineTo(w - 4, h * 0.44); g.lineTo(w * 0.5, h * 0.82); g.quadraticCurveTo(w * 0.24, h * 1.06, 4, h * 0.78); g.closePath(); }, 0);
      for (const [q, c] of [[20, '#c9cdda'], [16, '#2a2833'], [12, '#e8ecf6']] as const) oval(g, c, 42, h * 0.5, q, q, 0, 0);
      g.strokeStyle = 'rgba(255,190,220,.6)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(w * 0.5, h * 0.85); g.lineTo(w - 4, h * 0.48); g.stroke();
    });
    at('plate', (w, h) => {
      shape(g, '#fff4dc', () => g.roundRect(3, 3, w - 6, h - 6, 10), 0);
      g.fillStyle = '#ffb46a';
      g.fillRect(8, 8, w - 16, 17);
      words(g, 'MESA COUNTY', w / 2, 17, 130, 16, PRINT, '#7a2a4a');
      words(g, 'SCOOPS 1', w / 2, h * 0.58, w - 30, 46, PRINT, '#2c3a7a');
      g.strokeStyle = '#2c2433';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(4, 4, w - 8, h - 8, 10);
      g.stroke();
      for (const x of [18, w - 18]) oval(g, '#8a8794', x, h - 14, 4, 4, 0, 0);
    });
    at('badge', (w, h) => {
      oval(g, '#3f63d8', w / 2, h / 2, w / 2 - 4, h / 2 - 4, 0, 0);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(w / 2, h / 2, w / 2 - 12, h / 2 - 12, 0, 0, 7);
      g.stroke();
      ['COLDEST CONES', 'IN THE WHOLE DESERT', 'SINCE SUNDOWN'].forEach((t, i) => words(g, t, w / 2, h * (0.33 + i * 0.18), [130, 176, 130][i], 27, PRINT, '#ffffff'));
    });
    at('dust', (w, h) => {
      const f = g.createLinearGradient(0, 0, 0, h);
      f.addColorStop(0, 'rgba(186,140,124,0)');
      f.addColorStop(0.55, 'rgba(186,140,124,.1)');
      f.addColorStop(1, 'rgba(176,128,112,.5)');
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
      // Specks thicken towards the ground; a few drops have run down.
      for (let i = 0; i < 900; i++) {
        const [a, b] = [((i * 0.61803) % 1) * w, 1 - ((i * 0.7548) % 1) ** 2];
        g.fillStyle = `rgba(${i % 3 ? '150,104,92' : '214,176,156'},${0.1 + ((i * 0.37) % 1) * 0.3 * b})`;
        g.beginPath();
        g.ellipse(a, b * h, 0.8 + ((i * 0.23) % 1) * 2.2, 0.8 + ((i * 0.47) % 1) * 1.6, 0, 0, 7);
        g.fill();
      }
      for (let i = 0; i < 26; i++) {
        const x = ((i * 0.381) % 1) * w;
        const y = h * (0.3 + ((i * 0.57) % 1) * 0.35);
        const s = g.createLinearGradient(0, y, 0, h);
        s.addColorStop(0, 'rgba(120,70,80,0)');
        s.addColorStop(1, 'rgba(120,70,80,.28)');
        g.fillStyle = s;
        g.fillRect(x, y, 1.6 + (i % 3), h - y);
      }
    });
  });
}
