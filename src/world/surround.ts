import * as THREE from 'three';
import { bakeRoom, frame, rounded, type Lamp } from './room';
import { canvasTexture, paint, place, rng } from './util';

/**
 * The cream surround of Sunny's television, covered in hand-tooled leather: a vine of
 * western scrolls pressed between two ropes, with stitched edges, brass studs and a star in
 * each corner. The deep sides are quilted. The pressing is drawn with a light and a dark edge, so it costs no extra light.
 */
const EDGE = 0.2;
const DEEP = 0.42;
const ROUND = 0.2;
const BEVEL = 0.05;
const CREAM = '#f3e3c8';

function leather(w: number, h: number, dots: number) {
  const [W, H] = [w + (EDGE + BEVEL) * 2 + 0.02, h + (EDGE + BEVEL) * 2 + 0.02];
  const texture = canvasTexture(Math.round(W * dots), Math.round(H * dots), (g) => {
    const rand = rng(1871);
    // From here on everything is in meters from the middle, with Y up.
    g.scale(dots, -dots);
    g.translate(W / 2, -H / 2);
    g.fillStyle = CREAM;
    g.fillRect(-W / 2, -H / 2, W, H);
    // Hide is never one even color.
    for (let i = 0; i < 130; i++) {
      const [x, y, r] = [(rand() - 0.5) * W, (rand() - 0.5) * H, 0.08 + rand() * 0.22];
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, rand() > 0.5 ? 'rgba(255,250,234,.3)' : 'rgba(186,138,92,.16)');
      f.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = f;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Grain: tiny creases all over.
    g.lineWidth = 0.0011;
    for (let i = 0; i < 22_000; i++) {
      const [x, y, a] = [(rand() - 0.5) * W, (rand() - 0.5) * H, rand() * 6.28];
      g.strokeStyle = rand() > 0.45 ? `rgba(122,80,50,${0.1 + rand() * 0.2})` : `rgba(255,252,240,${0.15 + rand() * 0.3})`;
      g.beginPath();
      g.arc(x, y, 0.003 + rand() * 0.006, a, a + 1 + rand() * 1.5);
      g.stroke();
    }

    /** Evenly spaced spots on a line this far outside the opening, with the way outwards. */
    const along = (out: number, count: number) => {
      const line = rounded(new THREE.Path(), w + out * 2, h + out * 2, ROUND + out).getSpacedPoints(count);
      return line.slice(0, count).map((p, i) => {
        const [a, b] = [line[(i + count - 1) % count], line[(i + 1) % count]];
        const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize();
        return { x: p.x, y: p.y, tx: t.x, ty: t.y, nx: t.y, ny: -t.x };
      });
    };
    /** Presses a shape into the hide: dark where it turns from the light, bright on the far lip. */
    const pressed = (draw: () => void, width: number, deep = 1) => {
      g.lineCap = g.lineJoin = 'round';
      for (const [dx, dy, color, k] of [[-0.0026, 0.0026, `rgba(104,62,36,${0.6 * deep})`, 1.1], [0.0026, -0.0026, `rgba(255,253,244,${0.85 * deep})`, 1], [0, 0, `rgba(206,166,122,${0.75 * deep})`, 0.9]] as const) {
        g.save();
        g.translate(dx, dy);
        g.strokeStyle = g.fillStyle = color;
        g.lineWidth = width * k;
        draw();
        g.restore();
      }
    };

    // The middle of this sheet would be behind the picture, so it holds the quilting for the deep sides.
    const cell = 0.13;
    g.save();
    g.beginPath();
    g.rect(-w / 2 + 0.03, -h / 2 + 0.03, w - 0.06, h - 0.06);
    g.clip();
    for (let i = -14; i <= 14; i++) for (let k = -10; k <= 10; k++) {
      // Each diamond swells in the middle and sinks into its seams.
      const x = (i + (k % 2 ? 0.5 : 0)) * cell;
      const y = (k * cell) / 2;
      const f = g.createRadialGradient(x - cell * 0.1, y + cell * 0.12, 0.004, x, y, cell * 0.52);
      f.addColorStop(0, 'rgba(255,253,244,.6)');
      f.addColorStop(0.55, 'rgba(255,250,236,0)');
      f.addColorStop(1, 'rgba(140,90,54,.42)');
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(x - cell / 2, y);
      g.lineTo(x, y + cell / 2);
      g.lineTo(x + cell / 2, y);
      g.lineTo(x, y - cell / 2);
      g.fill();
    }
    for (const s of [-1, 1]) for (let i = -32; i <= 32; i++) pressed(() => {
      g.beginPath();
      g.moveTo(i * cell - 2, (s * -2) - cell / 2);
      g.lineTo(i * cell + 2, (s * 2) - cell / 2);
      g.stroke();
    }, 0.0034, 0.7);
    for (let i = -14; i <= 14; i++) for (let k = -10; k <= 10; k++) {
      const x = (i + (k % 2 ? 0.5 : 0)) * cell;
      const y = (k * cell) / 2 - cell / 2;
      for (const [r, color, d] of [[0.0125, 'rgba(96,56,32,.55)', 0.002], [0.0095, '#c98e3c', 0], [0.0042, '#ffe3a0', -0.0025]] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(x + d, y - d, r, 0, 7);
        g.fill();
      }
    }
    g.restore();

    // The band between the ropes is beaten down and a shade darker, with a field of tiny dots.
    const ring = (a: number, b: number) => {
      g.beginPath();
      for (const o of [a, b]) along(o, 260).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.closePath();
    };
    g.fillStyle = 'rgba(176,122,76,.3)';
    ring(0.104, 0.2);
    g.fill('evenodd');
    for (let o = 0.109; o < 0.198; o += 0.0092) for (const p of along(o, 980)) {
      g.fillStyle = rand() > 0.5 ? 'rgba(112,68,40,.3)' : 'rgba(255,248,232,.26)';
      g.fillRect(p.x + (rand() - 0.5) * 0.004, p.y + (rand() - 0.5) * 0.004, 0.0032, 0.0032);
    }
    // Two twisted ropes.
    for (const o of [0.1, 0.203]) {
      pressed(() => {
        g.beginPath();
        along(o, 400).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
        g.stroke();
      }, 0.0115, 0.8);
      g.strokeStyle = 'rgba(112,68,40,.62)';
      g.lineWidth = 0.0026;
      for (const p of along(o, 620)) {
        g.beginPath();
        g.moveTo(p.x - p.nx * 0.0055 - p.tx * 0.0035, p.y - p.ny * 0.0055 - p.ty * 0.0035);
        g.lineTo(p.x + p.nx * 0.0055 + p.tx * 0.0035, p.y + p.ny * 0.0055 + p.ty * 0.0035);
        g.stroke();
      }
    }

    // The vine: a wave with a curl, a leaf and a berry at every turn.
    const turns = 52;
    const fine = 22;
    const middle = along(0.151, turns * fine);
    const wave = (i: number) => Math.sin((i / fine) * Math.PI) * 0.024;
    pressed(() => {
      g.beginPath();
      middle.forEach((p, i) => (i ? g.lineTo(p.x + p.nx * wave(i), p.y + p.ny * wave(i)) : g.moveTo(p.x, p.y)));
      g.closePath();
      g.stroke();
    }, 0.0062);
    for (let k = 0; k < turns; k++) {
      const p = middle[Math.round((k + 0.5) * fine) % middle.length];
      const side = k % 2 ? -1 : 1;
      const to = (u0: number, v0: number): [number, number] => {
        const [u, v] = [u0 * 0.82, v0 * 0.82];
        return [p.x + p.tx * u + p.nx * v * side, p.y + p.ty * u + p.ny * v * side];
      };
      pressed(() => {
        g.beginPath();
        for (let i = 0; i <= 26; i++) {
          const a = -0.6 + (i / 26) * 7.2;
          const r = 0.026 * (1 - (i / 26) * 0.78);
          g.lineTo(...to(Math.cos(a) * r, -0.012 - Math.sin(a) * r));
        }
        g.stroke();
      }, 0.0048);
      // A leaf with a vein on the other side of the bend.
      const leaf = (u: number, lean: number, long: number) => pressed(() => {
        const end: [number, number] = [u + Math.sin(lean) * long, 0.006 + Math.cos(lean) * long];
        const wide = long * 0.42;
        const cx = (u + end[0]) / 2;
        const cy = (0.006 + end[1]) / 2;
        g.beginPath();
        g.moveTo(...to(u, 0.006));
        g.quadraticCurveTo(...to(cx - Math.cos(lean) * wide, cy + Math.sin(lean) * wide), ...to(...end));
        g.quadraticCurveTo(...to(cx + Math.cos(lean) * wide, cy - Math.sin(lean) * wide), ...to(u, 0.006));
        g.fill();
      }, 0.002, 0.95);
      leaf(-0.02, -0.75, 0.034);
      leaf(0.02, 0.75, 0.034);
      pressed(() => {
        g.beginPath();
        g.arc(...to(0, 0.05), 0.0052, 0, 7);
        g.fill();
      }, 0.001);
    }

    // Waxed thread along both edges, sunk into a groove.
    for (const o of [0.232]) {
      g.strokeStyle = 'rgba(112,68,40,.5)';
      g.lineWidth = 0.0085;
      g.lineCap = 'butt';
      g.beginPath();
      along(o, 400).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.closePath();
      g.stroke();
      const stitches = Math.round(((w + h) * 2 + o * 6) / 0.021);
      g.lineCap = 'round';
      for (const p of along(o, stitches)) for (const [color, width, off] of [['rgba(70,34,20,.75)', 0.0058, 0.0012], ['#c8643e', 0.0044, 0], ['rgba(255,214,170,.7)', 0.0014, -0.0009]] as const) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(p.x - p.tx * 0.0064 - off, p.y - p.ty * 0.0064 - off);
        g.lineTo(p.x + p.tx * 0.0064 - off, p.y + p.ty * 0.0064 - off);
        g.stroke();
      }
    }
    // Worn and darkened towards the outer edge.
    for (const [o, a] of [[0.247, 0.3], [0.262, 0.4]] as const) {
      g.strokeStyle = `rgba(140,88,52,${a})`;
      g.lineWidth = 0.018;
      g.beginPath();
      along(o, 400).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.closePath();
      g.stroke();
    }
  });
  return { texture, W, H };
}

/** Brass studs and corner stars, lying on the front of the frame. */
function studs(w: number, h: number) {
  const out: THREE.BufferGeometry[] = [];
  const z = DEEP / 2 + BEVEL;
  const brass = (geo: THREE.BufferGeometry, x: number, y: number, color: string, turn = 0) => out.push(place(paint(geo, color), { at: [x, y, z], turn: [0, 0, turn] }));
  const star = (size: number) => new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5) * size * (i % 2 ? 0.46 : 1), Math.cos((i * Math.PI) / 5) * size * (i % 2 ? 0.46 : 1))));
  const r = ROUND + 0.152;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx * (w / 2 - ROUND + r * Math.SQRT1_2);
    const y = sy * (h / 2 - ROUND + r * Math.SQRT1_2);
    brass(new THREE.CylinderGeometry(0.056, 0.061, 0.012, 32).rotateX(Math.PI / 2), x, y, '#8a5526');
    brass(new THREE.CylinderGeometry(0.05, 0.05, 0.018, 32).rotateX(Math.PI / 2), x, y, '#e0a548');
    brass(new THREE.ExtrudeGeometry(star(0.038), { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.006, bevelSegments: 1 }).translate(0, 0, 0.008), x, y, '#ffd98a', sx * sy * -0.1);
    for (let i = 0; i < 12; i++) brass(new THREE.SphereGeometry(0.0042, 7, 5), x + Math.cos(i * 0.5236) * 0.044, y + Math.sin(i * 0.5236) * 0.044, '#fff0c0');
  }
  // A row of round-headed studs between rope and stitching.
  for (const o of [0.219]) {
    const line = rounded(new THREE.Path(), w + o * 2, h + o * 2, ROUND + o).getSpacedPoints(72);
    for (const p of line.slice(0, 72)) brass(new THREE.SphereGeometry(0.0088, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.7), p.x, p.y, '#e9b45a');
  }
  return out;
}

export function makeSurround(at: THREE.Vector3Tuple, w: number, h: number, lamps: Lamp[], ambient: string, room: { x: number; z: number; y0: number; y1: number }, full: boolean) {
  const { texture, W, H } = leather(w, h, full ? 430 : 260);
  const shape = frame(w, h, EDGE, DEEP, ROUND, '#ffffff', BEVEL);
  // The tooling lies flat over the front. The deep sides take the quilting from the middle of
  // the sheet, turned the way each of them runs.
  const p = shape.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const [a, b, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    n.fromBufferAttribute(p, i);
    a.fromBufferAttribute(p, i + 1).sub(n);
    b.fromBufferAttribute(p, i + 2).sub(n);
    n.crossVectors(a, b).normalize();
    for (let k = i; k < i + 3; k++) {
      const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)];
      const [u, v] = Math.abs(n.z) > 0.3 ? [x, y] : Math.abs(n.x) > Math.abs(n.y) ? [z, Math.min(h / 2 - 0.05, Math.max(0.05 - h / 2, y))] : [Math.min(w / 2 - 0.05, Math.max(0.05 - w / 2, x)), z];
      uv.set([u / W + 0.5, v / H + 0.5], k * 2);
    }
  }
  const lit = bakeRoom([place(shape, { at })], lamps, ambient, room);
  lit.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return {
    mesh: new THREE.Mesh(lit, new THREE.MeshBasicMaterial({ map: texture, vertexColors: true })),
    /** To be lit with the rest of the room. */
    studs: studs(w, h).map((g) => place(g, { at })),
  };
}
