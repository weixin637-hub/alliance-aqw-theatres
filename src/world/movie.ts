import * as THREE from 'three';
import { C } from './palette';
import { lerp, rng } from './util';

/**
 * A made-up B-movie drawn in code, standing in for the host's shared screen
 * until milestone 1. Nothing here comes from a real film.
 */
const W = 640;
const H = 360;
const FRAMES_PER_SECOND = 15;

type Shot = { length: number; tint: string; draw: (g: CanvasRenderingContext2D, t: number) => void };

const rand = rng(5);
const stars = Array.from({ length: 90 }, () => [rand() * W, rand() * H * 0.62, 0.6 + rand() * 1.6]);
const hills = (seed: number, step: number) => {
  const r = rng(seed);
  return Array.from({ length: 24 }, (_, i) => [i * step, r()]);
};
const farHills = hills(3, 90);
const nearHills = hills(8, 130);

function gradient(g: CanvasRenderingContext2D, stops: string[], y0 = 0, y1 = H) {
  const f = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => f.addColorStop(i / (stops.length - 1), s));
  g.fillStyle = f;
  g.fillRect(0, y0, W, y1 - y0);
}

function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function ridge(g: CanvasRenderingContext2D, pts: number[][], shift: number, base: number, tall: number, fill: string) {
  const span = pts[pts.length - 1][0];
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(-200, H);
  for (let lap = -1; lap < 2; lap++) {
    for (const [x, h] of pts) {
      const px = x + lap * span - (shift % span);
      const top = base - (h > 0.45 ? 1 : h * 0.6) * tall * (0.6 + h * 0.4);
      g.lineTo(px, top);
      g.lineTo(px + 46, top);
    }
  }
  g.lineTo(W + 200, H);
  g.fill();
}

function title(g: CanvasRenderingContext2D, big: string, small: string, color: string, y = 180) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.font = '700 74px "Oleo Script"';
  g.fillText(big, W / 2, y);
  g.font = '600 24px "Barlow Condensed"';
  g.letterSpacing = '5px';
  g.fillText(small, W / 2, y + 58);
  g.letterSpacing = '0px';
}

function sideCar(g: CanvasRenderingContext2D, x: number, y: number, t: number, body: string) {
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(x - 118, y - 8);
  g.lineTo(x - 128, y - 50);
  g.quadraticCurveTo(x - 90, y - 36, x - 62, y - 37);
  g.lineTo(x - 42, y - 62);
  g.quadraticCurveTo(x - 8, y - 70, x + 24, y - 60);
  g.lineTo(x + 46, y - 37);
  g.quadraticCurveTo(x + 104, y - 36, x + 122, y - 24);
  g.lineTo(x + 124, y - 8);
  g.fill();
  g.fillStyle = '#ffd9a8';
  g.beginPath();
  g.moveTo(x - 50, y - 38);
  g.lineTo(x - 36, y - 57);
  g.quadraticCurveTo(x - 6, y - 64, x + 19, y - 55);
  g.lineTo(x + 34, y - 38);
  g.fill();
  for (const wx of [x - 72, x + 74]) {
    disc(g, wx, y - 6, 19, '#1b1226');
    disc(g, wx, y - 6, 10, '#f3e2cf');
    g.strokeStyle = '#1b1226';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(wx + Math.cos(t * 9) * 9, y - 6 + Math.sin(t * 9) * 9);
    g.lineTo(wx - Math.cos(t * 9) * 9, y - 6 - Math.sin(t * 9) * 9);
    g.stroke();
  }
  disc(g, x + 120, y - 22, 6, '#fff2c4');
}

const shots: Shot[] = [
  {
    length: 4,
    tint: '#ffe3b8',
    draw(g, t) {
      gradient(g, ['#f6dfb8', '#e9c692']);
      const left = 4 - Math.floor(t);
      g.fillStyle = 'rgba(120,70,50,.28)';
      g.beginPath();
      g.moveTo(W / 2, H / 2);
      g.arc(W / 2, H / 2, 420, -Math.PI / 2, -Math.PI / 2 + (t % 1) * Math.PI * 2);
      g.fill();
      g.strokeStyle = '#5a3440';
      g.lineWidth = 4;
      for (const r of [118, 138]) {
        g.beginPath();
        g.arc(W / 2, H / 2, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = '#4a2a3a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 190px "Barlow Condensed"';
      g.fillText(String(left), W / 2, H / 2 + 12);
    },
  },
  {
    length: 6,
    tint: '#ff9566',
    draw(g, t) {
      gradient(g, ['#5b2a6e', '#e2586a', '#ffb765']);
      disc(g, W / 2, 292 - t * 3, 84, '#ffe09a');
      ridge(g, farHills, t * 6, 300, 60, '#8c3a68');
      ridge(g, nearHills, t * 14, 352, 52, '#41204e');
      title(g, 'The Last Mesa', 'A LATE NIGHT PICTURE', '#fff3dc', 112);
    },
  },
  {
    length: 10,
    tint: '#ff8f73',
    draw(g, t) {
      gradient(g, ['#45306f', '#d2627c', '#ffc07a'], 0, 262);
      disc(g, 460 - t * 4, 196, 62, '#ffe6a6');
      ridge(g, farHills, t * 22, 262, 74, '#8f4673');
      ridge(g, nearHills, t * 60, 284, 54, '#5a2b5e');
      gradient(g, ['#3b2145', '#24152f'], 276, H);
      g.fillStyle = '#ffcf8a';
      for (let i = 0; i < 7; i++) g.fillRect(((i * 120 - t * 420) % 840 + 840) % 840 - 110, 326, 62, 5);
      sideCar(g, lerp(190, 400, t / 10), 314 + Math.sin(t * 13) * 1.5, t, '#3fb5ae');
    },
  },
  {
    length: 9,
    tint: '#6fc7dd',
    draw(g, t) {
      gradient(g, ['#0d1a3c', '#234a78', '#4d8f9c']);
      for (const [x, y, r] of stars) disc(g, x, y, r, '#dff3ff');
      ridge(g, farHills, 120, 292, 86, '#173157');
      const x = lerp(-60, W * 0.56, 1 - Math.pow(1 - Math.min(t / 5, 1), 3));
      const y = 104 + Math.sin(t * 2.1) * 9;
      if (t > 4.6) {
        const open = Math.min((t - 4.6) / 1.2, 1);
        const f = g.createLinearGradient(0, y, 0, 320);
        f.addColorStop(0, 'rgba(190,255,232,.85)');
        f.addColorStop(1, 'rgba(190,255,232,.1)');
        g.fillStyle = f;
        g.beginPath();
        g.moveTo(x - 22, y + 10);
        g.lineTo(x + 22, y + 10);
        g.lineTo(x + 104 * open, 322);
        g.lineTo(x - 104 * open, 322);
        g.fill();
      }
      disc(g, x, y - 12, 30, '#bff4e6');
      g.fillStyle = '#dfe7f5';
      g.beginPath();
      g.ellipse(x, y, 82, 19, 0, 0, Math.PI * 2);
      g.fill();
      for (let i = -3; i <= 3; i++) disc(g, x + i * 21, y + 4, 4.5, (i + Math.floor(t * 2)) % 2 ? '#ff7a68' : '#ffcf70');
      gradient(g, ['#10223d', '#0a1428'], 318, H);
      const cow = Math.max(0, t - 6) * 34;
      g.fillStyle = '#f4eadb';
      g.fillRect(x - 17, 302 - cow, 34, 17);
      g.fillRect(x + 13, 294 - cow, 13, 12);
      g.fillRect(x - 15, 316 - cow, 5, 10);
      g.fillRect(x + 10, 316 - cow, 5, 10);
      g.fillStyle = '#3a2b3c';
      g.fillRect(x - 9, 304 - cow, 10, 8);
    },
  },
  {
    length: 9,
    tint: '#9a86e0',
    draw(g, t) {
      gradient(g, ['#1a1646', '#5a3f92', '#d9778f'], 0, 190);
      disc(g, 484, 74, 30, '#fff0d2');
      disc(g, 472, 68, 28, '#2d2160');
      ridge(g, farHills, 40, 194, 64, '#35245f');
      gradient(g, ['#2a1d48', '#150e28'], 188, H);
      g.fillStyle = '#3b2f58';
      g.beginPath();
      g.moveTo(W / 2 - 5, 190);
      g.lineTo(W / 2 + 5, 190);
      g.lineTo(W - 40, H);
      g.lineTo(40, H);
      g.fill();
      g.fillStyle = '#ffd37e';
      for (let i = 0; i < 9; i++) {
        const k = ((i / 9 + t * 0.42) % 1) ** 3;
        const y = 190 + k * 180;
        const w = 1 + k * 13;
        g.fillRect(W / 2 - w / 2, y, w, 2 + k * 36);
      }
      const near = Math.min(t / 9, 1) ** 3;
      for (const s of [-1, 1]) {
        const x = W / 2 - 36 - near * 70 + s * (5 + near * 40);
        const r = 3 + near * 22;
        const f = g.createRadialGradient(x, 200 + near * 60, 0, x, 200 + near * 60, r * 4);
        f.addColorStop(0, '#fffbe6');
        f.addColorStop(0.25, 'rgba(255,240,190,.9)');
        f.addColorStop(1, 'rgba(255,220,160,0)');
        g.fillStyle = f;
        g.fillRect(x - r * 4, 200 + near * 60 - r * 4, r * 8, r * 8);
      }
    },
  },
  {
    length: 8,
    tint: '#ff86a0',
    draw(g, t) {
      g.fillStyle = '#ffb3a8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ff8d92';
      for (let i = 0; i < 16; i += 2) {
        g.beginPath();
        g.moveTo(W / 2, H / 2 + 30);
        g.arc(W / 2, H / 2 + 30, 460, (i / 16) * Math.PI * 2 + t * 0.12, ((i + 1) / 16) * Math.PI * 2 + t * 0.12);
        g.fill();
      }
      title(g, 'Intermission', 'VISIT THE SNACK BAR', '#5b1f48', 78);
      g.save();
      g.translate(W / 2, 348);
      g.rotate(Math.sin(t * 4) * 0.07);
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4;
        disc(g, Math.cos(a) * (8 + (i % 5) * 11), -150 - Math.abs(Math.sin(t * 4 + i)) * 11 + Math.sin(a) * 15, 15, i % 2 ? '#fff6dd' : '#ffe2a3');
      }
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? '#fff3e2' : '#d9364f';
        g.beginPath();
        g.moveTo(-66 + i * 22, -138);
        g.lineTo(-44 + i * 22, -138);
        g.lineTo((-44 + i * 22) * 0.74, 0);
        g.lineTo((-66 + i * 22) * 0.74, 0);
        g.fill();
      }
      g.restore();
    },
  },
];
const total = shots.reduce((sum, s) => sum + s.length, 0);

export class Movie {
  readonly texture: THREE.CanvasTexture;
  readonly canvas: HTMLCanvasElement;
  /** The picture's overall colour, used to light the lot. */
  readonly tint = new THREE.Color(C.coral);
  /** Words to show instead of the film, such as "Back soon". */
  card = '';
  private readonly g: CanvasRenderingContext2D;
  private lastFrame = -1;
  private readonly target = new THREE.Color();

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvas.className = 'movie-source';
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.update(5, 1);
  }

  update(time: number, dt: number) {
    const frame = Math.floor(time * FRAMES_PER_SECOND);
    let t = time % total;
    let i = 0;
    while (t >= shots[i].length) t -= shots[i++].length;
    this.target.set(this.card ? '#9a78c8' : shots[i].tint);
    this.tint.lerp(this.target, 1 - Math.exp(-dt * 7));
    if (frame === this.lastFrame) return;
    this.lastFrame = frame;

    const g = this.g;
    g.save();
    g.translate(0, Math.sin(frame * 1.7) * 0.7);
    if (this.card) {
      gradient(g, ['#1a1646', '#5a3f92', '#d9778f']);
      for (const [x, y, r] of stars) disc(g, x, y, r, 'rgba(255,240,220,.7)');
      title(g, this.card, 'THE MOVIE IS PAUSED', '#fff3dc', 160);
    } else shots[i].draw(g, t);
    g.restore();
    // Old film: a few specks and darker corners.
    const r = rng(frame);
    g.fillStyle = 'rgba(40,20,40,.5)';
    for (let k = 0; k < 4; k++) g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 4);
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
    v.addColorStop(0, 'rgba(20,8,30,0)');
    v.addColorStop(1, 'rgba(20,8,30,.5)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    this.texture.needsUpdate = true;
  }
}
