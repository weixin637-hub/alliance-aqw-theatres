import { poster } from './room';
import { noise, rng, type Placement } from './util';

/**
 * The big advertisement in Sunny's shop: Callum, his fish, and a pair of jeans pulled up to
 * the armpits. His own suspenders hold them. He is shown as in the picture he was given in;
 * only the scene around him and the jeans are ours.
 */
const W = 1200;
const H = 1740;
/** Where his picture goes: as wide as the poster, so that it ends exactly at the frame. */
const MAN = { x: 0, y: 176, w: W, h: (W * 273) / 275 };
/** The upper edge of the jeans, lowest in the middle. */
const rim = (x: number) => 1290 + 40 * (1 - ((x - W / 2) / (W / 2)) ** 2);
/** Where his suspenders leave the picture, and how far they lean. */
const STRAPS = [[585, 0.29], [1042, 0.4]] as const;
const SCRIPT = '"Oleo Script"';
const PRINT = '"Barlow Condensed"';
const INK = '#4a1526';
type G = CanvasRenderingContext2D;

function words(g: G, text: string, x: number, y: number, wide: number, size: number, face: string, color: string, edges: [string, number][] = [], tilt = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.font = `700 ${size}px ${face}`;
  const k = Math.min(1, wide / g.measureText(text).width);
  g.scale(k, k);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const [c, w] of edges) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.strokeText(text, 0, 0);
  }
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}

function desert(g: G) {
  const sky = g.createLinearGradient(0, 0, 0, 1300);
  for (const [at, c] of [[0, '#e8573a'], [0.32, '#f58a3e'], [0.62, '#ffba57'], [1, '#ffdd92']] as const) sky.addColorStop(at, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // A low sun right behind his head, and its rays.
  const [cx, cy] = [650, 560];
  for (let i = 0; i < 36; i += 2) {
    g.fillStyle = 'rgba(255,232,160,.26)';
    g.beginPath();
    g.moveTo(cx, cy);
    for (const k of [0, 1]) g.lineTo(cx + Math.cos(((i + k) / 36) * 6.283) * 1900, cy + Math.sin(((i + k) / 36) * 6.283) * 1900);
    g.fill();
  }
  for (const [r, c] of [[520, 'rgba(255,240,190,.4)'], [460, '#fff0b8'], [436, '#ffe08c']] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(cx, cy, r, 0, 7);
    g.fill();
  }
  // Mesas, cacti, and our own big screen far away.
  const ridge = (y: number, c: string, points: [number, number][]) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, H);
    for (const [x, up] of points) g.lineTo(x, y - up);
    g.lineTo(W, H);
    g.fill();
  };
  ridge(1010, '#c8524a', [[0, 120], [60, 124], [84, 210], [200, 214], [226, 118], [420, 90], [800, 80], [930, 110], [956, 236], [1090, 240], [1116, 150], [1200, 146]]);
  ridge(1120, '#9c3550', [[0, 60], [130, 76], [300, 40], [700, 50], [1000, 60], [1110, 96], [1200, 90]]);
  const cactus = (x: number, y: number, s: number) => {
    g.strokeStyle = '#5a2140';
    g.lineCap = g.lineJoin = 'round';
    for (const [w, line] of [[40, [[0, 0], [0, -210]]], [25, [[0, -80], [-58, -80], [-58, -150]]], [25, [[0, -112], [56, -112], [56, -184]]]] as [number, number[][]][]) {
      g.lineWidth = w * s;
      g.beginPath();
      line.forEach(([a, b]) => g.lineTo(x + a * s, y + b * s));
      g.stroke();
    }
  };
  cactus(1110, 1090, 0.9);
  cactus(70, 1000, 0.62);
}

function burst(g: G, x: number, y: number, r: number, tilt: number, lines: [text: string, size: number, at: number][]) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  for (const [k, c] of [[1.06, INK], [1, '#fff1cc'], [0.9, '#c3272f']] as const) {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 40; i++) g.lineTo(Math.cos((i / 40) * 6.283) * r * k * (i % 2 ? 0.87 : 1), Math.sin((i / 40) * 6.283) * r * k * (i % 2 ? 0.87 : 1));
    g.fill();
  }
  for (const [text, size, at] of lines) words(g, text, 0, at, r * 1.16, size, PRINT, '#fff6dc');
  g.restore();
}

function jeans(g: G) {
  const edge = (drop: number) => { for (let x = 0; x <= W; x += 20) g.lineTo(x, rim(x) + drop); };
  const rand = rng(1873);
  g.save();
  // A shadow where the rim stands off his chest.
  g.shadowColor = 'rgba(20,8,30,.75)';
  g.shadowBlur = 34;
  g.shadowOffsetY = -10;
  const cloth = g.createLinearGradient(0, 0, W, 0);
  for (const [at, c] of [[0, '#1c2f58'], [0.16, '#2f4f8c'], [0.5, '#3f67ab'], [0.84, '#2f4f8c'], [1, '#1a2c54']] as const) cloth.addColorStop(at, c);
  g.fillStyle = cloth;
  g.beginPath();
  edge(0);
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  edge(0);
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.clip();
  // Twill: fine slanted threads, worn pale in patches.
  for (let i = -H; i < W; i += 5) {
    g.strokeStyle = i % 10 ? 'rgba(210,226,255,.1)' : 'rgba(8,14,44,.24)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(i, H);
    g.lineTo(i + 520, H - 520);
    g.stroke();
  }
  for (let i = 0; i < 5200; i++) {
    const [x, y] = [rand() * W, 1290 + rand() * 450];
    if (noise(x * 0.006, y * 0.009, 5) < -0.05) continue;
    g.fillStyle = `rgba(214,228,255,${0.05 + rand() * 0.16})`;
    g.fillRect(x, y, 1.6, 3 + rand() * 8);
  }
  // Waistband, seams and belt loops, all in orange thread.
  const stitch = (path: () => void, wide = 5) => {
    for (const [dy, c] of [[2.5, 'rgba(10,12,40,.6)'], [0, '#f0a044']] as const) {
      g.save();
      g.translate(0, dy);
      g.strokeStyle = c;
      g.lineWidth = wide;
      g.lineCap = 'butt';
      g.setLineDash([17, 9]);
      g.beginPath();
      path();
      g.stroke();
      g.restore();
    }
  };
  g.fillStyle = 'rgba(12,18,52,.3)';
  g.beginPath();
  edge(118);
  for (let x = W; x >= 0; x -= 20) g.lineTo(x, rim(x) + 132);
  g.fill();
  stitch(() => edge(15));
  stitch(() => edge(108));
  stitch(() => edge(142));
  for (const x of [150, 800]) {
    g.fillStyle = '#35588f';
    g.fillRect(x, rim(x) - 8, 62, 150);
    g.strokeStyle = 'rgba(8,12,40,.6)';
    g.lineWidth = 4;
    g.strokeRect(x, rim(x) - 8, 62, 150);
    stitch(() => { for (const d of [12, 50]) { g.moveTo(x + d, rim(x) - 4); g.lineTo(x + d, rim(x) + 138); } }, 4);
  }
  g.restore();

  // His suspenders reach over the rim, from just below their gold clasps, and button on.
  for (const [x, lean] of STRAPS) {
    const at = (y: number) => x + (y - 1290) * lean;
    g.fillStyle = '#26242b';
    g.beginPath();
    g.moveTo(at(1306) - 37, 1306);
    g.lineTo(at(1306) + 37, 1306);
    g.lineTo(at(1372) + 37, 1372);
    g.lineTo(at(1372) - 37, 1372);
    g.fill();
    g.strokeStyle = 'rgba(190,186,200,.5)';
    g.lineWidth = 3;
    g.setLineDash([8, 7]);
    for (const d of [-28, 28]) { g.beginPath(); g.moveTo(at(1306) + d, 1306); g.lineTo(at(1366) + d, 1366); g.stroke(); }
    g.setLineDash([]);
    g.save();
    g.translate(at(1366), 1366);
    g.rotate(-lean * 0.5);
    g.fillStyle = '#7a4526';
    g.strokeStyle = '#3d1e12';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-42, -26);
    g.lineTo(42, -26);
    g.lineTo(74, 62);
    g.quadraticCurveTo(50, 82, 30, 58);
    g.lineTo(0, 8);
    g.lineTo(-30, 58);
    g.quadraticCurveTo(-50, 82, -74, 62);
    g.closePath();
    g.fill();
    g.stroke();
    for (const d of [-50, 50]) {
      const shine = g.createRadialGradient(d - 6, 42, 2, d, 50, 22);
      shine.addColorStop(0, '#fff6cf');
      shine.addColorStop(0.45, '#f2b544');
      shine.addColorStop(1, '#8a5416');
      g.fillStyle = shine;
      g.beginPath();
      g.arc(d, 50, 20, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(60,26,8,.8)';
      g.lineWidth = 3;
      g.stroke();
    }
    g.restore();
  }
}

/** Everything that lies over his picture: the jeans, the words, and years on a wall. */
function front(g: G) {
  jeans(g);
  words(g, 'MY HAIR LET GO.', W / 2 - 40, 1508, 940, 104, PRINT, '#fff3d4', [['#14204a', 20]], -0.02);
  words(g, 'My pants never did.', W / 2 - 20, 1606, 980, 138, SCRIPT, '#ffc24e', [['#14204a', 26], ['#fff3d4', 7]], -0.02);
  words(g, '— CALLUM, SATISFIED CUSTOMER', W / 2 + 70, 1692, 600, 44, PRINT, '#fff3d4', [['#14204a', 10]]);
  burst(g, 152, 560, 134, -0.16, [['FISH', 82, -38], ['NOT', 42, 16], ['INCLUDED', 54, 54]]);
  // A leather patch, sewn on a little crooked.
  g.save();
  g.translate(1082, 1500);
  g.rotate(0.07);
  g.scale(0.86, 0.86);
  g.fillStyle = '#b8733c';
  g.strokeStyle = '#5a2e16';
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(-86, -66, 172, 132, 10);
  g.fill();
  g.stroke();
  words(g, 'XXL', 0, -26, 130, 62, PRINT, '#4a2210');
  words(g, 'WAIST: YES', 0, 20, 140, 30, PRINT, '#4a2210');
  words(g, 'HAIR: NO', 0, 48, 140, 30, PRINT, '#4a2210');
  g.restore();

  words(g, 'High Noon', W / 2, 116, 1040, 184, SCRIPT, '#fff0c6', [[INK, 38], ['#c3272f', 18]], -0.02);
  words(g, 'DENIM & SUSPENDERS', 218, 258, 380, 56, PRINT, INK, [], -0.025);

  // Printed long ago: paper grain, faded edges and a crease from being folded, well below his face.
  const rand = rng(55);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rand() > 0.5 ? `rgba(255,244,214,${rand() * 0.12})` : `rgba(70,24,24,${rand() * 0.1})`;
    g.fillRect(rand() * W, rand() * H, 1 + rand() * 3, 1 + rand() * 3);
  }
  g.fillStyle = 'rgba(255,246,222,.2)';
  g.fillRect(0, 1168, W, 2.5);
  g.fillStyle = 'rgba(70,24,30,.16)';
  g.fillRect(0, 1165, W, 3);
  const old = g.createRadialGradient(W / 2, H / 2, 620, W / 2, H / 2, 1120);
  old.addColorStop(0, 'rgba(96,40,20,0)');
  old.addColorStop(1, 'rgba(96,40,20,.42)');
  g.fillStyle = old;
  g.fillRect(0, 0, W, H);
}

export function makeHighNoon(wide: number, p: Placement, full: boolean) {
  let sheet: G | undefined;
  const size = wide / W;
  // A poster is drawn at 220 dots to the meter; this one asks for as many as its picture has.
  const dots = (W * size * 220) / W;
  const mesh = poster(wide, H * size, (g) => {
    sheet = g;
    g.scale(dots, dots);
    desert(g);
    front(g);
  }, p, 0.86, full ? 4.2 : 2.2);
  mesh.material.map!.anisotropy = 8;
  const man = new Image();
  man.onload = () => {
    if (!sheet) return;
    desert(sheet);
    sheet.imageSmoothingQuality = 'high';
    sheet.drawImage(man, MAN.x, MAN.y, MAN.w, MAN.h);
    front(sheet);
    mesh.material.map!.needsUpdate = true;
  };
  man.src = new URL('../assets/callum.webp', import.meta.url).href;
  return mesh;
}
