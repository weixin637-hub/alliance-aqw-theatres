import { canvasTexture } from './util';

/**
 * What is printed on the glass of Sunny's mirror: a coyote of our own in a loud shirt, out for
 * the movie with a milkshake, and the dressing room's badge in the other corner.
 */
type G = CanvasRenderingContext2D;
const INK = '#2a1530';
const FUR = '#e58a3c';
const SHADE = '#b55c2c';
const CREAM = '#ffe6c2';

function shape(g: G, color: string | CanvasGradient, path: () => void, line = 6) {
  g.beginPath();
  path();
  g.fillStyle = color;
  g.fill();
  if (!line) return;
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.lineJoin = g.lineCap = 'round';
  g.stroke();
}
/** A closed outline through points; each corner is rounded off. */
const soft = (g: G, points: [number, number][]) => () => {
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = points.length;
  const [sx, sy] = mid(points[n - 1], points[0]);
  g.moveTo(sx, sy);
  points.forEach((p, i) => { const [x, y] = mid(p, points[(i + 1) % n]); g.quadraticCurveTo(p[0], p[1], x, y); });
  g.closePath();
};
const sharp = (g: G, points: [number, number][]) => () => { points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const fade = (g: G, x0: number, y0: number, x1: number, y1: number, colors: string[]) => {
  const f = g.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c));
  return f;
};

/** About 430 wide and 560 tall, standing on the bottom edge. */
function coyote(g: G) {
  /** Fur: a jagged edge of tufts between two lines of points, from the roots to the tips. */
  const tufts = (roots: [number, number][], tips: [number, number][]) => () => {
    g.moveTo(...roots[0]);
    tips.forEach(([x, y], i) => {
      const [a, b] = [roots[i], roots[i + 1]];
      g.quadraticCurveTo((a[0] + x) / 2 - 4, (a[1] + y) / 2 - 6, x, y);
      g.quadraticCurveTo((b[0] + x) / 2 - 2, (b[1] + y) / 2 + 5, b[0], b[1]);
    });
  };
  // A thick coat down the back of the neck, and a brush of a tail behind the shoulder.
  shape(g, SHADE, () => { tufts([[104, 120], [88, 160], [78, 204], [74, 250], [82, 300], [110, 352]], [[56, 150], [42, 196], [32, 246], [34, 300], [58, 352]])(); g.lineTo(236, 352); g.lineTo(224, 130); g.closePath(); });
  const shirt: [number, number][] = [[20, 570], [12, 430], [48, 352], [120, 318], [214, 318], [290, 350], [324, 420], [330, 570]];
  const clip = (path: () => void, draw: () => void) => { g.save(); g.beginPath(); path(); g.clip(); draw(); g.restore(); };
  shape(g, '#1f9aa6', soft(g, shirt), 0);
  clip(soft(g, shirt), () => {
    // Suns, cacti and film reels all over it.
    for (let i = 0; i < 24; i++) {
      const [x, y] = [18 + (i % 5) * 74 + (Math.floor(i / 5) % 2) * 36, 338 + Math.floor(i / 5) * 58];
      if (i % 3 === 0) {
        g.fillStyle = '#ffc94a';
        g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill();
        g.strokeStyle = '#ffc94a'; g.lineWidth = 4;
        for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(x + Math.cos(k * 0.785) * 17, y + Math.sin(k * 0.785) * 17); g.lineTo(x + Math.cos(k * 0.785) * 23, y + Math.sin(k * 0.785) * 23); g.stroke(); }
      } else if (i % 3 === 1) {
        g.strokeStyle = '#ff7fa8'; g.lineWidth = 10; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y + 20); g.lineTo(x, y - 18); g.moveTo(x, y + 4); g.lineTo(x - 15, y + 4); g.lineTo(x - 15, y - 8); g.moveTo(x, y - 2); g.lineTo(x + 15, y - 2); g.lineTo(x + 15, y - 14); g.stroke();
      } else {
        g.fillStyle = '#fff0d8'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill();
        g.fillStyle = '#1f9aa6';
        for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * 8.5, y + Math.sin(k * 1.257) * 8.5, 3.6, 0, 7); g.fill(); }
      }
    }
    g.fillStyle = 'rgba(20,40,90,.34)';
    g.beginPath(); g.moveTo(0, 340); g.quadraticCurveTo(92, 420, 84, 580); g.lineTo(0, 580); g.fill();
    g.beginPath(); g.moveTo(220, 420); g.quadraticCurveTo(262, 480, 250, 580); g.lineTo(340, 580); g.lineTo(340, 420); g.fill();
  });
  shape(g, 'rgba(0,0,0,0)', soft(g, shirt));
  // Open collar, chest fur, and a star on a chain.
  shape(g, CREAM, sharp(g, [[132, 300], [226, 300], [196, 424]]));
  g.strokeStyle = '#ffcf5a'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(144, 326); g.quadraticCurveTo(190, 418, 218, 326); g.stroke();
  shape(g, '#ffcf5a', () => { for (let i = 0; i < 10; i++) { const r = i % 2 ? 7 : 16; g.lineTo(188 + Math.sin(i * 0.628) * r, 386 - Math.cos(i * 0.628) * r); } g.closePath(); }, 3.5);
  shape(g, '#2cb3bd', sharp(g, [[126, 292], [96, 340], [172, 408], [180, 372]]));
  shape(g, '#2cb3bd', sharp(g, [[232, 292], [272, 340], [214, 410], [198, 374]]));
  // Neck and ruff, tall ears, and a broad head with the nose to the right.
  shape(g, FUR, soft(g, [[100, 180], [92, 290], [168, 340], [250, 300], [240, 200]]), 0);
  shape(g, CREAM, () => { tufts([[128, 250], [146, 262], [170, 272], [196, 274], [222, 266], [246, 246]], [[124, 322], [148, 346], [180, 360], [212, 342], [240, 314]])(); g.lineTo(236, 214); g.lineTo(140, 220); g.closePath(); });
  shape(g, SHADE, soft(g, [[86, 122], [34, -2], [36, -26], [62, -22], [150, 50], [164, 104]]));
  shape(g, '#7a3450', soft(g, [[98, 104], [60, 12], [132, 66], [146, 98]]), 0);
  const head: [number, number][] = [[72, 148], [92, 76], [164, 48], [238, 66], [296, 118], [360, 140], [390, 164], [378, 196], [306, 226], [244, 258], [160, 268], [88, 236]];
  shape(g, FUR, soft(g, head), 0);
  // Cheek fur stands out past the jaw.
  shape(g, FUR, () => { tufts([[92, 168], [104, 200], [124, 226], [150, 246], [182, 254]], [[62, 212], [80, 250], [110, 282], [150, 294]])(); g.lineTo(200, 190); g.closePath(); });
  shape(g, FUR, soft(g, head), 0);
  clip(soft(g, head), () => {
    g.fillStyle = CREAM;
    g.beginPath(); g.moveTo(150, 290); g.quadraticCurveTo(168, 204, 258, 184); g.quadraticCurveTo(330, 174, 410, 172); g.lineTo(410, 300); g.fill();
    g.fillStyle = 'rgba(150,64,36,.36)';
    g.beginPath(); g.moveTo(60, 120); g.quadraticCurveTo(116, 176, 104, 280); g.lineTo(50, 280); g.fill();
    g.fillStyle = 'rgba(150,64,36,.4)';
    g.beginPath(); g.moveTo(196, 50); g.quadraticCurveTo(262, 84, 300, 128); g.quadraticCurveTo(252, 96, 190, 84); g.fill();
  });
  g.strokeStyle = INK; g.lineWidth = 6;
  // The outline of the head, left open where the cheek fur runs over it.
  g.beginPath(); g.moveTo(82, 150); g.quadraticCurveTo(88, 78, 164, 54); g.quadraticCurveTo(240, 58, 292, 116); g.quadraticCurveTo(326, 130, 358, 138); g.stroke();
  g.strokeStyle = 'rgba(122,52,32,.55)'; g.lineWidth = 4;
  for (const [x, y] of [[120, 176], [136, 200], [156, 222], [110, 138], [128, 96], [146, 82]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 8, y + 10, x - 20, y + 15); g.stroke(); }
  shape(g, FUR, soft(g, [[164, 76], [176, -46], [188, -62], [206, -52], [256, 44], [238, 88]]));
  shape(g, '#a8486a', soft(g, [[182, 68], [192, -16], [232, 46], [222, 74]]), 0);
  g.strokeStyle = CREAM; g.lineWidth = 5;
  for (const x of [194, 206]) { g.beginPath(); g.moveTo(x, 70); g.lineTo(x - 2, 34); g.stroke(); }
  // Nose, a lopsided grin and one bright tooth.
  shape(g, '#2b1a2c', soft(g, [[356, 140], [380, 134], [398, 152], [386, 174], [362, 166]]), 4);
  g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(376, 146, 7, 4, 0.3, 0, 7); g.fill();
  g.strokeStyle = INK; g.lineWidth = 6;
  g.beginPath(); g.moveTo(376, 180); g.quadraticCurveTo(318, 212, 262, 206); g.quadraticCurveTo(238, 202, 228, 184); g.stroke();
  shape(g, '#ffffff', sharp(g, [[316, 203], [330, 199], [324, 217]]), 3);
  for (const [x, y] of [[318, 182], [334, 176], [326, 190]]) { g.fillStyle = '#7a3a2c'; g.beginPath(); g.arc(x, y, 2.8, 0, 7); g.fill(); }
  // Cat-eye glasses full of sunset.
  const lens = (x: number, w: number): [number, number][] => [[x, 112], [x + w * 0.45, 100], [x + w * 1.08, 84], [x + w, 142], [x + w * 0.5, 160], [x + w * 0.08, 146]];
  g.strokeStyle = '#1d1226'; g.lineWidth = 13;
  g.beginPath(); g.moveTo(96, 112); g.lineTo(196, 118); g.stroke();
  for (const [x, w] of [[186, 72], [270, 54]] as const) {
    const f = fade(g, x, 96, x, 158, ['#6a35c8', '#e0489a', '#ffb04a']);
    shape(g, f, soft(g, lens(x, w)), 11);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(x + w * 0.28, 142); g.lineTo(x + w * 0.56, 112); g.stroke();
  }
  // Earring.
  g.strokeStyle = '#ffcf5a'; g.lineWidth = 5;
  g.beginPath(); g.arc(58, 52, 11, 0.4, 6); g.stroke();

  // Arm, paw and the milkshake.
  const sleeve: [number, number][] = [[250, 392], [322, 372], [372, 430], [352, 496], [270, 490]];
  shape(g, '#1f9aa6', soft(g, sleeve));
  shape(g, FUR, soft(g, [[318, 436], [352, 392], [366, 330], [412, 322], [424, 380], [386, 470], [338, 490]]));
  const glass: [number, number][] = [[356, 210], [444, 210], [426, 352], [412, 366], [388, 366], [374, 352]];
  shape(g, fade(g, 0, 210, 0, 366, ['#ffd3e2', '#ff8ab4', '#e85a92']), sharp(g, glass));
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(368, 222); g.lineTo(382, 222); g.lineTo(390, 350); g.lineTo(382, 350); g.fill();
  g.strokeStyle = '#3ac0c0'; g.lineWidth = 11;
  g.beginPath(); g.moveTo(414, 200); g.lineTo(440, 104); g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 3;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(412 + i * 4.4, 190 - i * 16); g.lineTo(422 + i * 4.4, 184 - i * 16); g.stroke(); }
  shape(g, '#fff6e6', soft(g, [[346, 214], [352, 182], [384, 186], [394, 156], [420, 168], [426, 192], [452, 196], [452, 218]]));
  shape(g, '#e02a48', () => g.arc(392, 152, 14, 0, 7), 5);
  for (let i = 0; i < 3; i++) shape(g, FUR, soft(g, [[350, 268 + i * 28], [396, 262 + i * 28], [424, 274 + i * 28], [420, 294 + i * 28], [366, 298 + i * 28]]), 5);
}

/** The badge, centered on 0, about 330 wide. */
function badge(g: G) {
  shape(g, fade(g, 0, -120, 0, 120, ['#ffb25a', '#ff5f8f', '#7a3ad0']), sharp(g, [[-150, -96], [150, -96], [96, 58], [0, 124], [-96, 58]]), 9);
  g.save();
  g.beginPath(); sharp(g, [[-136, -87], [136, -87], [88, 52], [0, 112], [-88, 52]])(); g.clip();
  g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(0, -4, 56, 0, 7); g.fill();
  g.fillStyle = '#e0407e';
  for (let i = 0; i < 5; i++) g.fillRect(-60, 8 + i * 11, 120, 3 + i * 1.3);
  g.fillStyle = '#4a1f7a'; g.beginPath(); g.moveTo(-150, 62); g.lineTo(-92, 62); g.lineTo(-80, 24); g.lineTo(-46, 24); g.lineTo(-36, 58); g.lineTo(34, 58); g.lineTo(44, 34); g.lineTo(78, 34); g.lineTo(90, 62); g.lineTo(150, 62); g.lineTo(150, 130); g.lineTo(-150, 130); g.fill();
  g.restore();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.save();
  g.rotate(-0.05);
  g.font = '700 124px "Oleo Script"';
  for (const [c, w] of [[INK, 26], ['#ffffff', 13]] as const) { g.strokeStyle = c; g.lineWidth = w; g.strokeText('Sunny’s', 0, -30); }
  g.fillStyle = '#e02f7c';
  g.fillText('Sunny’s', 0, -30);
  g.restore();
  g.font = '700 32px "Barlow Condensed"';
  g.strokeStyle = INK; g.lineWidth = 9;
  g.strokeText('LOOKING GOOD, PARTNER', 0, 42);
  g.fillStyle = '#fff3d6';
  g.fillText('LOOKING GOOD, PARTNER', 0, 42);
}

/** `w` and `h` in meters. */
export function mirrorArt(w: number, h: number, full: boolean) {
  const dots = full ? 560 : 300;
  return canvasTexture(Math.round(w * dots), Math.round(h * dots), (g) => {
    // From here on one meter is 560 dots, whatever the size of the picture.
    g.scale(dots / 560, dots / 560);
    const [W, H] = [w * 560, h * 560];
    g.save();
    g.translate(10, H - 556);
    coyote(g);
    g.restore();
    g.save();
    g.translate(W - 198, H - 128);
    g.scale(0.86, 0.86);
    badge(g);
    g.restore();
    // Cut stars in the upper corners, as if they were ground into the glass.
    for (const [x, y, r, a] of [[92, 104, 46, 0.1], [168, 64, 20, 0.4], [58, 190, 16, 0.2], [W - 92, 100, 40, -0.2], [W - 162, 58, 17, 0.3], [W - 54, 178, 15, 0]]) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      for (let i = 0; i < 10; i++) {
        const p = (k: number): [number, number] => [Math.sin(k * 0.6283) * (k % 2 ? r * 0.42 : r), -Math.cos(k * 0.6283) * (k % 2 ? r * 0.42 : r)];
        g.fillStyle = i % 2 ? 'rgba(255,255,255,.75)' : 'rgba(214,190,240,.45)';
        g.beginPath(); g.moveTo(0, 0); g.lineTo(...p(i)); g.lineTo(...p(i + 1)); g.fill();
      }
      g.restore();
    }
  });
}

/** Colored acrylic for the frame: pink and violet run into each other, with silver flakes inside. */
export function acrylic(full: boolean) {
  const size = full ? 512 : 256;
  return canvasTexture(size, size, (g) => {
    g.scale(size / 512, size / 512);
    g.fillStyle = fade(g, 0, 0, 120, 512, ['#ff9fd6', '#f070c4', '#b45ae8', '#7a44d8']);
    g.fillRect(0, 0, 512, 512);
    let s = 7;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      // Veins, like ink let into clear resin.
      g.strokeStyle = i % 3 ? `rgba(255,${170 + rand() * 80},240,${0.1 + rand() * 0.22})` : `rgba(84,30,170,${0.1 + rand() * 0.2})`;
      g.lineWidth = 4 + rand() * 24;
      g.beginPath();
      let [x, y] = [rand() * 560 - 24, rand() * 560 - 24];
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { const [a, b] = [x + (rand() - 0.5) * 200, y + 40 + rand() * 90]; g.quadraticCurveTo(x + (rand() - 0.5) * 90, y + 30, a, b); [x, y] = [a, b]; }
      g.stroke();
    }
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(255,250,255,${0.2 + rand() * 0.8})`; const r = 0.5 + rand() ** 4 * 2.6; g.save(); g.translate(rand() * 512, rand() * 512); g.rotate(rand() * 3); g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
  });
}
