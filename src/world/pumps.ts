import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BLACK, CHROME, finish, GOLD, Parts, type Finish } from './bodywork';
import { carMaterials } from './paintwork';
import { canvasTexture, matrixOf } from './util';

/**
 * Art Deco gas pumps, the islands they stand on, and the posts for air and water between
 * them. A pump has a dial on both its front and back, and its hose on the right-hand side.
 */
type V3 = THREE.Vector3Tuple;
const RED = finish('#b3261f', 0.3);
const WINE = finish('#7d1a1c', 0.36);
const SLATE = finish('#4a5468', 0.42, true);
const IRON = finish('#343340', 0.45, true);
const BRONZE = finish('#8d5f3c', 0.36, true);
const CREAM = finish('#f0e2c8', 0.5);
const HOSE = finish('#17151d', 0.55);

/** How tall an island is, and the paving it stands on. */
const KERB = 0.24;
const PAVING = 0.07;
export const ISLAND = { long: 4.3, deep: 1.3 } as const;
/** The wider one, with a column in its middle. */
export const ROUND = { long: 5, deep: 2.5 } as const;

// ---- Everything printed, on one small sheet ----
const SHEET: Record<string, [x: number, y: number, w: number, h: number]> = { dial: [0, 0, 256, 330], grades: [256, 0, 256, 236], globe: [512, 0, 256, 256], frieze: [0, 336, 512, 60], post: [512, 262, 160, 200], thanks: [256, 240, 256, 92] };
function drawSheet(g: CanvasRenderingContext2D) {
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
  const words = (text: string, x: number, y: number, size: number, color: string, wide = 999, face = '"Barlow Condensed"', weight = 700) => {
    g.font = `${weight} ${size}px ${face}`;
    size *= Math.min(1, wide / g.measureText(text).width);
    g.font = `${weight} ${size}px ${face}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, x, y);
  };
  /** A little window with lit numbers. */
  const numbers = (x: number, y: number, w: number, h: number, text: string) => {
    g.fillStyle = '#2c2a33';
    g.beginPath();
    g.roundRect(x - 4, y - 4, w + 8, h + 8, 7);
    g.fill();
    g.fillStyle = '#b9c9a8';
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(40,50,40,.16)';
    for (let k = 1; k < text.length; k++) g.fillRect(x + (w * k) / text.length - 1, y, 2, h);
    [...text].forEach((c, k) => words(c, x + (w * (k + 0.5)) / text.length, y + h * 0.54, h * 0.86, '#1f2a22'));
  };
  /** Rays that open like a fan. */
  const fan = (x: number, y: number, r: number, n: number, colors: string[]) => {
    for (let i = 0; i < n; i++) {
      const a = Math.PI + ((i + 0.08) / n) * Math.PI;
      const b = Math.PI + ((i + 0.92) / n) * Math.PI;
      const long = r * (1 - Math.abs(i - (n - 1) / 2) * 0.07);
      g.fillStyle = colors[i % colors.length];
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16);
      g.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
      g.lineTo(x + Math.cos(b) * long, y + Math.sin(b) * long);
      g.lineTo(x + Math.cos(b) * r * 0.16, y + Math.sin(b) * r * 0.16);
      g.fill();
    }
  };
  at('dial', (w, h) => {
    g.fillStyle = '#f4ead4';
    g.fillRect(0, 0, w, h);
    words('THIS SALE', w / 2, 34, 27, '#7d1a1c');
    numbers(58, 54, 140, 50, '$4.95');
    words('GALLONS', w / 2, 138, 27, '#7d1a1c');
    numbers(58, 158, 140, 50, '20.7');
    g.strokeStyle = '#c08a3a';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(40, 232);
    g.lineTo(w - 40, 232);
    g.stroke();
    words('PRICE PER GALLON', w / 2, 254, 22, '#4a2a2a');
    for (let i = 0; i < 3; i++) numbers(44 + i * 60, 274, 44, 30, ['23', '21', '19'][i]);
  });
  // Three grades, each with its price and a round button to press.
  at('grades', (w, h) => {
    const wide = w / 3;
    ([['Supreme', '#f6f3ee', '#28548f', '23.9', '93'], ['Plus', '#f6f3ee', '#28548f', '21.9', '89'], ['Regular', '#c22630', '#ffffff', '19.9', '87']] as const).forEach(([name, back, ink, price, octane], i) => {
      const x = i * wide;
      g.fillStyle = back;
      g.fillRect(x, 0, wide, h);
      g.fillStyle = '#4b4f5c';
      g.fillRect(x, 0, 3, h);
      words(name, x + wide / 2, 24, 30, ink, wide - 12, '"Oleo Script"', 400);
      numbers(x + 14, 46, wide - 28, 34, price);
      g.fillStyle = '#17161c';
      g.beginPath();
      g.roundRect(x + 7, 104, wide - 14, 116, 24);
      g.fill();
      g.fillStyle = '#ffc21e';
      g.beginPath();
      g.roundRect(x + 14, 116, wide - 28, 92, 15);
      g.fill();
      words('OCTANE', x + wide / 2, 130, 13, '#17161c');
      words(octane, x + wide / 2, 164, 52, '#17161c');
      words('PUSH HERE', x + wide / 2, 198, 12, '#17161c', wide - 34);
    });
  });
  at('globe', (w, h) => {
    const f = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    f.addColorStop(0, '#fff6e0');
    f.addColorStop(1, '#f2cfa6');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    fan(w / 2, 196, 150, 11, ['#e2a33c', '#eec27a']);
    words('9', w / 2, 122, 148, '#fff6e0');
    words('9', w / 2, 120, 136, '#b3261f');
    words('ROUTE NINE', w / 2, 210, 32, '#b3261f', 150);
  });
  at('frieze', (w, h) => {
    g.fillStyle = '#23222c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9a04a';
    g.lineCap = 'round';
    g.lineWidth = 2;
    for (const y of [7, h - 7]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    g.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      // A scroll that curls up at one end and down at the other.
      const x = i * 128 + 64;
      g.beginPath();
      g.arc(x - 32, 27, 8, 0.4, Math.PI * 1.7);
      g.bezierCurveTo(x - 8, 14, x + 2, 46, x + 28, 41);
      g.stroke();
      g.beginPath();
      g.arc(x + 32, 33, 8, Math.PI * 1.4, Math.PI * 2.7);
      g.stroke();
      g.fillStyle = '#d9a04a';
      g.beginPath();
      g.arc(x + 64, 30, 4, 0, 7);
      g.fill();
    }
  });
  at('post', (w, h) => {
    g.fillStyle = '#f4ead4';
    g.fillRect(0, 0, w, h);
    words('AIR', w / 2, 38, 54, '#b3261f');
    words('& WATER', w / 2, 78, 30, '#28548f');
    numbers(30, 104, 100, 34, '28');
    words('FREE', w / 2, 170, 40, '#4a2a2a');
  });
  at('thanks', (w, h) => {
    g.fillStyle = '#ffe2ac';
    g.fillRect(0, 0, w, h);
    words('Enjoy the show!', w / 2, h * 0.53, 50, '#7d1a1c', w - 30, '"Oleo Script"', 400);
  });
}

/** Shapes in finishes, plus flat printed pieces. */
class Kit extends Parts {
  readonly prints: THREE.BufferGeometry[] = [];
  print(name: string, w: number, h: number, at: V3, turn: V3 = [0, 0, 0], round = false) {
    const geo = round ? new THREE.CircleGeometry(w / 2, this.n(36, 14)) : new THREE.PlaneGeometry(w, h);
    this.printed(geo, name, at, turn);
  }
  printed(geo: THREE.BufferGeometry, name: string, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]) {
    const [x, y, pw, ph] = SHEET[name];
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + 1 + uv.getX(i) * (pw - 2)) / 768, 1 - (y + 1 + (1 - uv.getY(i)) * (ph - 2)) / 512);
    this.prints.push(geo.applyMatrix4(matrixOf({ at, turn })));
  }
  lathe(points: [r: number, y: number][], skin: Finish, sides = 32, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]) {
    this.put(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), this.n(sides, 10)), skin, at, turn);
  }
}

/** A door shape with a round top. */
function arched(w: number, h: number, r = w / 2) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h - r);
  s.absarc(w / 2 - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, h);
  s.absarc(-w / 2 + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.closePath();
  return s;
}

function pump(q: number) {
  const p = new Kit(q);
  const [W, D, TOP] = [0.66, 0.56, 1.86];
  const solid = (shape: THREE.Shape, depth: number, skin: Finish, at: V3, turn: V3 = [0, 0, 0], bevel = 0.02) =>
    p.put(new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: p.fine ? 2 : 1, curveSegments: p.n(12, 5) }).translate(0, 0, -(depth - bevel * 2) / 2), skin, at, turn);

  // Plinth with a gilded frieze.
  p.box(0.92, 0.05, 0.82, 0.02, IRON, [0, 0.025, 0]);
  p.box(0.86, 0.13, 0.76, 0.02, IRON, [0, 0.115, 0]);
  for (const s of [-1, 1]) {
    p.print('frieze', 0.8, 0.095, [0, 0.115, s * 0.3815], [0, s > 0 ? 0 : Math.PI, 0]);
    p.print('frieze', 0.7, 0.083, [s * 0.4315, 0.115, 0], [0, (s * Math.PI) / 2, 0]);
  }
  p.box(0.9, 0.03, 0.8, 0.012, BRONZE, [0, 0.19, 0]);
  p.box(0.78, 0.05, 0.68, 0.02, IRON, [0, 0.225, 0]);

  // Body: a tall case with round shoulders, and a slimmer core that shows at both edges.
  const foot = 0.245;
  solid(arched(W, TOP - foot, 0.2), D, RED, [0, foot, 0], [0, 0, 0], 0.035);
  solid(arched(W + 0.055, TOP - foot - 0.05, 0.2), D - 0.16, WINE, [0, foot, 0], [0, 0, 0], 0.02);
  for (const s of [-1, 1]) {
    const z = s * (D / 2);
    const turn: V3 = [0, s > 0 ? 0 : Math.PI, 0];
    // A raised door with a gold edge.
    solid(arched(0.46, 1.5, 0.2), 0.05, RED, [0, foot + 0.02, z + s * 0.02], [0, 0, 0], 0.012);
    // The edge: two straight sides, a foot, and the arch between them.
    const edge = (points: V3[], sides = 5) => p.rod(points.map(([x, y]): V3 => [x, y, z + s * 0.047]), 0.006, GOLD, sides, points.length * 2);
    const [half, low, high, r] = [0.21, foot + 0.045, foot + 1.485, 0.19];
    for (const k of [-1, 1]) edge([[k * half, low, 0], [k * half, high - r, 0]]);
    edge([[-half, low, 0], [half, low, 0]]);
    for (const k of [-1, 1]) edge(Array.from({ length: p.n(9, 4) }, (_, i, all = p.n(9, 4)): V3 => { const a = (i / (all - 1)) * (Math.PI / 2); return [k * (half - r + Math.cos(a) * r), high - r + Math.sin(a) * r, 0]; }));
    edge([[-half + r, high, 0], [half - r, high, 0]]);
    // Its top holds a red lamp under a bronze arch.
    solid(arched(0.31, 0.2, 0.155), 0.03, BRONZE, [0, 1.49, z + s * 0.05], [0, 0, 0], 0.006);
    p.put(new THREE.TorusGeometry(0.038, 0.01, 6, p.n(22, 10)), GOLD, [0, 1.56, z + s * 0.068]);
    p.light(new THREE.SphereGeometry(0.032, p.n(16, 8), p.n(10, 6)), '#ff4a32', 1.5, [0, 1.56, z + s * 0.062]);
    for (let i = 0; i < 3; i++) p.box(0.32, 0.01, 0.02, 0, GOLD, [0, 1.452 + i * 0.016, z + s * 0.055]);
    // Dial, the three grades, and a small lit sign.
    const framed = (name: string, w: number, h: number, y: number) => {
      p.box(w + 0.036, h + 0.036, 0.022, 0.008, GOLD, [0, y, z + s * 0.05]);
      p.print(name, w, h, [0, y, z + s * 0.0625], turn);
    };
    framed('dial', 0.27, 0.33, 1.26);
    framed('thanks', 0.27, 0.085, 1.015);
    framed('grades', 0.29, 0.265, 0.81);
    // Chevrons, and a gilded fan that opens from the foot.
    for (let i = 0; i < 2; i++) for (const k of [-1, 1]) p.put(new THREE.BoxGeometry(0.1, 0.014, 0.012), GOLD, [k * 0.04, 0.622 - i * 0.034, z + s * 0.052], [0, 0, k * 0.62]);
    for (const k of [-1, 1]) p.box(0.012, 0.2, 0.012, 0, GOLD, [k * 0.085, 0.53, z + s * 0.05]);
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.3;
      const long = [0.27, 0.225, 0.17, 0.12][Math.abs(i)];
      p.put(new THREE.CylinderGeometry(0.018, 0.009, long, 4, 1).rotateY(Math.PI / 4).translate(0, long / 2 + 0.03, 0), GOLD, [0, 0.285, z + s * 0.05], [0, 0, -a], [1, 1, 0.45]);
    }
    p.put(new THREE.SphereGeometry(0.035, p.n(14, 7), 6), GOLD, [0, 0.29, z + s * 0.05], [0, 0, 0], [1.2, 0.7, 0.5]);
  }

  // Sides: stepped gold lines around a slate panel. The right one has the hose.
  for (const s of [-1, 1]) {
    const x = (s * (W + 0.055)) / 2;
    const turn: V3 = [0, (s * Math.PI) / 2, 0];
    const wide = 0.25;
    solid(arched(wide, 1.12, 0.07), 0.03, SLATE, [x + s * 0.01, 0.5, 0], turn, 0.008);
    const steps: [number, number][] = [[-0.07, 1.74], [-0.07, 1.7], [-0.115, 1.7], [-0.115, 1.655], [-0.155, 1.655], [-0.155, 0.42], [-0.115, 0.42], [-0.115, 0.36], [0.115, 0.36], [0.115, 0.42], [0.155, 0.42], [0.155, 1.655], [0.115, 1.655], [0.115, 1.7], [0.07, 1.7], [0.07, 1.74], [-0.07, 1.74]];
    for (let i = 0; i < steps.length - 1; i++) {
      const [a, b] = [steps[i], steps[i + 1]];
      p.box(0.008, Math.abs(a[1] - b[1]) + 0.007, Math.abs(a[0] - b[0]) + 0.007, 0, GOLD, [x + s * 0.003, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2]);
    }
    for (let i = 0; i < 3; i++) p.box(0.008, 0.07, 0.01, 0, BLACK, [x + s * 0.027, 1.52, (i - 1) * 0.022]);
    for (let i = 0; i < 5; i++) p.box(0.014, 0.01, 0.15, 0, IRON, [x + s * 0.004, 0.4 + i * 0.016, 0]);
  }
  const x = (W + 0.055) / 2 + 0.026;
  // A deep cradle with the nozzle hanging in it.
  solid(arched(0.12, 0.25, 0.06), 0.012, BRONZE, [x, 1.16, 0], [0, Math.PI / 2, 0], 0.003);
  solid(arched(0.092, 0.222, 0.046), 0.01, BLACK, [x + 0.004, 1.174, 0], [0, Math.PI / 2, 0], 0.002);
  p.rod([[x + 0.005, 1.35, 0], [x + 0.05, 1.33, 0], [x + 0.07, 1.25, 0], [x + 0.068, 1.16, 0]], 0.0125, CHROME, 9, 14);
  p.box(0.042, 0.13, 0.036, 0.012, IRON, [x + 0.066, 1.1, 0]);
  p.rod([[x + 0.09, 1.16, 0], [x + 0.118, 1.11, 0], [x + 0.11, 1.03, 0], [x + 0.08, 1.02, 0]], 0.007, CHROME, 6, 12);
  p.lathe([[0.02, 0], [0.024, 0.01], [0.02, 0.045], [0.014, 0.06]], BRONZE, 14, [x + 0.064, 0.985, 0]);
  // The hose loops down and back up to its red outlet.
  p.rod([[x + 0.064, 0.99, 0], [x + 0.07, 0.8, 0.005], [x + 0.075, 0.5, 0.02], [x + 0.07, 0.33, 0.07], [x + 0.06, 0.34, 0.125], [x + 0.05, 0.55, 0.12], [x + 0.04, 0.78, 0.085], [x + 0.03, 0.88, 0.075]], 0.0125, HOSE, 8, 44);
  p.lathe([[0.03, 0], [0.034, 0.012], [0.03, 0.03], [0.018, 0.05], [0, 0.056]], BRONZE, 16, [x - 0.004, 0.91, 0.075], [0, 0, -Math.PI / 2]);
  p.put(new THREE.SphereGeometry(0.03, p.n(16, 8), p.n(12, 6)), finish('#8a1422', 0.16), [x + 0.03, 0.915, 0.075], [0, 0, 0], [0.8, 1.15, 1]);

  // Cap, and a bowl that carries the measuring glass.
  p.box(0.4, 0.05, 0.42, 0.02, WINE, [0, TOP + 0.03, 0]);
  p.box(0.3, 0.03, 0.34, 0.012, GOLD, [0, TOP + 0.065, 0]);
  p.lathe([[0.1, 0], [0.12, 0.02], [0.125, 0.035], [0.17, 0.06], [0.2, 0.1], [0.205, 0.13], [0.215, 0.135], [0.215, 0.155], [0.175, 0.165], [0, 0.165]], BRONZE, 36, [0, TOP + 0.075, 0]);
  p.put(new THREE.TorusGeometry(0.212, 0.009, 6, p.n(36, 14)), GOLD, [0, TOP + 0.22, 0], [Math.PI / 2, 0, 0]);
  const glass = TOP + 0.24;
  p.light(new THREE.CylinderGeometry(0.128, 0.128, 0.24, p.n(26, 12)), '#ffb43e', 1.15, [0, glass + 0.12, 0]);
  p.light(new THREE.CylinderGeometry(0.13, 0.13, 0.008, p.n(26, 12)), '#fff0c0', 1.3, [0, glass + 0.243, 0]);
  p.light(new THREE.CylinderGeometry(0.06, 0.06, 0.1, p.n(16, 8), 1, true), '#ffdf9c', 0.75, [0, glass + 0.3, 0]);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    p.rod([[Math.cos(a) * 0.152, glass - 0.01, Math.sin(a) * 0.152], [Math.cos(a) * 0.152, glass + 0.36, Math.sin(a) * 0.152]], 0.009, GOLD, 7);
  }
  p.put(new THREE.TorusGeometry(0.146, 0.007, 5, p.n(30, 12)), GOLD, [0, glass + 0.12, 0], [Math.PI / 2, 0, 0]);
  p.lathe([[0.175, 0], [0.215, 0.008], [0.215, 0.03], [0.2, 0.038], [0.2, 0.06], [0.17, 0.085], [0.13, 0.1], [0.07, 0.115], [0.06, 0.15], [0.075, 0.165], [0, 0.17]], BRONZE, 36, [0, glass + 0.35, 0]);
  for (const y of [0.019, 0.05]) p.put(new THREE.TorusGeometry(0.208, 0.006, 5, p.n(36, 14)), GOLD, [0, glass + 0.35 + y, 0], [Math.PI / 2, 0, 0]);

  // Lit globe with the station's sign on both sides.
  const gy = glass + 0.7;
  p.lathe([[0, -0.075], [0.17, -0.075], [0.21, -0.06], [0.218, 0], [0.21, 0.06], [0.17, 0.075], [0, 0.075]], RED, 40, [0, gy, 0], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    p.put(new THREE.TorusGeometry(0.183, 0.012, 7, p.n(40, 16)), GOLD, [0, gy, s * 0.072]);
    p.print('globe', 0.355, 0.355, [0, gy, s * 0.0775], [0, s > 0 ? 0 : Math.PI, 0], true);
  }
  return p;
}

/** The long kerb that two pumps share: round ends, fluted sides and a frieze. */
function island(q: number, long: number, deep: number) {
  const p = new Kit(q);
  const stadium = (grow: number) => {
    const r = deep / 2 + grow;
    const s = new THREE.Shape();
    s.absarc(long / 2 - deep / 2, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.absarc(-long / 2 + deep / 2, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    s.closePath();
    return s;
  };
  const layer = (grow: number, y: number, h: number, skin: Finish) => p.put(new THREE.ExtrudeGeometry(stadium(grow), { depth: h, bevelEnabled: false, curveSegments: p.n(24, 10) }).rotateX(-Math.PI / 2), skin, [0, y, 0]);
  layer(0.06, 0, 0.05, IRON);
  layer(0, 0.05, 0.13, IRON);
  layer(0.035, 0.18, 0.03, BRONZE);
  layer(0.02, 0.21, KERB - 0.21, finish('#57505c', 0.75));
  // The frieze runs around both ends.
  for (const s of [-1, 1]) {
    const wrap = new THREE.CylinderGeometry(deep / 2 + 0.004, deep / 2 + 0.004, 0.105, p.n(24, 10), 1, true, s > 0 ? 0 : Math.PI, Math.PI);
    p.printed(wrap, 'frieze', [s * (long / 2 - deep / 2), 0.116, 0]);
    // Red flutes along the straight sides.
    if (long > deep + 0.3) for (let i = 0; i < 3; i++) p.rod([[-long / 2 + deep / 2 + 0.05, 0.078 + i * 0.038, s * (deep / 2 + 0.006)], [long / 2 - deep / 2 - 0.05, 0.078 + i * 0.038, s * (deep / 2 + 0.006)]], 0.019, RED, 8);
  }
  return p;
}

/** Air for tires and water for the radiator, with its hose in loops. */
function post(q: number) {
  const p = new Kit(q);
  p.box(0.34, 0.03, 0.34, 0.01, IRON, [0, 0.015, 0]);
  p.put(new THREE.CylinderGeometry(0.1, 0.16, 0.22, 4, 1).rotateY(Math.PI / 4), WINE, [0, 0.14, 0]);
  p.box(0.16, 0.025, 0.16, 0.006, GOLD, [0, 0.255, 0]);
  p.put(new THREE.CylinderGeometry(0.046, 0.05, 0.86, p.n(18, 8)), WINE, [0, 0.69, 0]);
  for (let i = 0; i < 6; i++) p.rod([[Math.cos(i * 1.047) * 0.05, 0.28, Math.sin(i * 1.047) * 0.05], [Math.cos(i * 1.047) * 0.047, 1.1, Math.sin(i * 1.047) * 0.047]], 0.005, GOLD, 4);
  p.box(0.1, 0.1, 0.12, 0.01, GOLD, [0, 1.13, 0]);
  p.box(0.34, 0.44, 0.24, 0.07, RED, [0, 1.38, 0]);
  p.box(0.35, 0.02, 0.25, 0.008, GOLD, [0, 1.56, 0]);
  for (const s of [-1, 1]) {
    p.box(0.235, 0.285, 0.02, 0.01, GOLD, [0, 1.36, s * 0.117]);
    p.print('post', 0.2, 0.25, [0, 1.36, s * 0.1285], [0, s > 0 ? 0 : Math.PI, 0]);
    for (let i = -1; i <= 1; i++) p.box(0.018, 0.06 - Math.abs(i) * 0.015, 0.02, 0.004, GOLD, [i * 0.024, 1.545, s * 0.12]);
  }
  // Loops of hose on a hook.
  p.rod([[0, 1.06, 0.05], [0, 1.05, 0.13], [0, 1.1, 0.145]], 0.014, GOLD, 7, 10);
  for (let i = 0; i < 4; i++) p.put(new THREE.TorusGeometry(0.17 + i * 0.016, 0.0095, 6, p.n(40, 16)), HOSE, [(i - 1.5) * 0.012, 0.88 - i * 0.012, 0.1 + i * 0.012], [0.05 * (i - 1), 0.08 * (i - 1.5), i], [0.86, 1, 1]);
  p.rod([[0.17, 1.42, 0], [0.24, 1.38, 0.02], [0.23, 1.15, 0.07], [0.15, 0.95, 0.1]], 0.0095, HOSE, 6, 16);
  p.lathe([[0.02, 0], [0.024, 0.01], [0.018, 0.03], [0, 0.032]], BRONZE, 12, [0.165, 1.42, 0], [0, 0, -Math.PI / 2]);
  p.box(0.03, 0.05, 0.03, 0.006, CREAM, [0, 1.625, 0]);
  p.put(new THREE.SphereGeometry(0.03, p.n(14, 7), p.n(10, 5)), GOLD, [0, 1.66, 0]);
  return p;
}

export interface Spot { x: number; z: number; turn?: number }
/** Where things stand on the forecourt. */
export interface Forecourt { pumps: Spot[]; islands: Spot[]; posts: Spot[]; round: Spot }

export function makePumps(env: THREE.Texture, glow: THREE.Material, full: boolean, { pumps, islands, posts, round }: Forecourt) {
  const group = new THREE.Group();
  const q = full ? 0.72 : 0.42;
  const { trim } = carMaterials(env, full);
  const scale = full ? 1.5 : 1;
  const map = canvasTexture(768 * scale, 512 * scale, (g) => {
    g.scale(scale, scale);
    drawSheet(g);
  });
  const print = new THREE.MeshBasicMaterial({ map });
  print.color.setScalar(0.92);
  const add = (kit: Kit, spots: Spot[], y: number) => {
    const { trim: solid, glow: lamps } = kit.done();
    const prints = kit.prints.length ? mergeGeometries(kit.prints.map((g) => (g.index ? g.toNonIndexed() : g))) : undefined;
    for (const [geo, mat] of [[solid, trim], [lamps, glow], [prints, print]] as const) {
      if (!geo?.getAttribute('position')?.count) continue;
      const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
      spots.forEach((s, i) => mesh.setMatrixAt(i, matrixOf({ at: [s.x, y, s.z], turn: [0, s.turn ?? 0, 0] })));
      mesh.castShadow = mesh.receiveShadow = mat === trim;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  };
  add(pump(q), pumps, PAVING + KERB);
  add(island(q, ISLAND.long, ISLAND.deep), islands, PAVING);
  add(island(q, ROUND.long, ROUND.deep), [round], PAVING);
  add(post(q), posts, PAVING + KERB);
  return group;
}
