import { poster } from './room';
import { rng, type Placement } from './util';

const W = 198;
const H = 275;
/** The round picture, and the corner of it that the badge covers, as shares of its radius. */
const FACE = { x: W / 2, y: 129, r: 61 };
const BADGE = { x: 0.674, y: 0.704, r: 0.4 };
const INK = '#4a2a20';

/** Words as wide as they may be, in the sign-painter's style of an old notice. */
function line(g: CanvasRenderingContext2D, text: string, y: number, wide: number, size: number, weight = 700) {
  g.font = `${weight} ${size}px "Barlow Condensed"`;
  size *= Math.min(1, wide / g.measureText(text).width);
  g.font = `${weight} ${size}px "Barlow Condensed"`;
  g.fillText(text, W / 2, y);
}

function paper(g: CanvasRenderingContext2D) {
  g.fillStyle = '#ecd2a0';
  g.fillRect(0, 0, W, H);
  // Sun-browned edges, and stains here and there.
  const f = g.createRadialGradient(W / 2, H / 2, 70, W / 2, H / 2, 180);
  f.addColorStop(0, 'rgba(150,90,40,0)');
  f.addColorStop(1, 'rgba(130,70,30,.5)');
  g.fillStyle = f;
  g.fillRect(0, 0, W, H);
  const rand = rng(1888);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(110,60,25,${rand() * 0.14})`;
    g.beginPath();
    g.arc(rand() * W, rand() * H, rand() * 1.6, 0, 7);
    g.fill();
  }
  g.strokeStyle = '#7a4a2c';
  g.lineWidth = 3.5;
  g.strokeRect(8, 8, W - 16, H - 16);
  g.lineWidth = 1;
  g.strokeRect(12.5, 12.5, W - 25, H - 25);
  g.fillStyle = INK;
  g.textAlign = 'center';
  line(g, 'WANTED', 57, 158, 56);
  line(g, 'FOR TRYING TO JUMP ON', 218, 156, 20);
  line(g, 'KURO DYACK', 242, 156, 31);
  line(g, 'IN THE CINEMAS', 260, 156, 20);
  // Where the picture goes.
  g.beginPath();
  g.arc(FACE.x, FACE.y, FACE.r + 3, 0, 7);
  g.fill();
}

/** A sheriff's badge, pinned to the corner of the picture. */
function badge(g: CanvasRenderingContext2D) {
  const r = FACE.r * BADGE.r;
  g.save();
  g.translate(FACE.x + FACE.r * BADGE.x, FACE.y + FACE.r * BADGE.y);
  const disc = (size: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, size, 0, 7);
    g.fill();
  };
  const star = (size: number, color: string | CanvasGradient) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 10; i++) g.lineTo(Math.sin((i * Math.PI) / 5) * size * (i % 2 ? 0.46 : 1), -Math.cos((i * Math.PI) / 5) * size * (i % 2 ? 0.46 : 1));
    g.fill();
  };
  disc(r, INK);
  disc(r * 0.94, '#c98a2e');
  disc(r * 0.82, '#7a2a24');
  g.rotate(-0.12);
  const shine = g.createLinearGradient(-r, -r, r, r);
  shine.addColorStop(0, '#fff0b8');
  shine.addColorStop(0.5, '#ffc450');
  shine.addColorStop(1, '#c07a1e');
  star(r * 0.84, '#5a3414');
  star(r * 0.77, shine);
  g.restore();
}

/** The notice on Sunny's wall. */
export function makeWanted(p: Placement) {
  let sheet: CanvasRenderingContext2D | undefined;
  const mesh = poster(W / 220, H / 220, (g) => paper((sheet = g)), p, 0.9, 4);
  const face = new Image();
  face.onload = () => {
    if (!sheet) return;
    sheet.drawImage(face, FACE.x - FACE.r, FACE.y - FACE.r, FACE.r * 2, FACE.r * 2);
    badge(sheet);
    mesh.material.map!.needsUpdate = true;
  };
  face.src = new URL('../assets/wanted.webp', import.meta.url).href;
  return mesh;
}
