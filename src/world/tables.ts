import * as THREE from 'three';
import { STOOLS, TABLES, type TableStyle } from '../../shared/layout.ts';
import { BLACK, CHROME, finish, GOLD, Parts, type Finish } from './bodywork';
import { carMaterials } from './paintwork';
import { lerp, matrixOf } from './util';

/**
 * Barrel tables with a sunburst top, and the stools around them. The ones between the
 * cars are blue; the snack bar's keep its own cream, turquoise and coral.
 */
interface Look { barrel: string; top: string; inlay: [string, string]; rim: Finish; lamp: string; cushion: string; metal: Finish; shade?: [string, string] }
const LOOKS: Record<TableStyle, Look> = {
  lot: { barrel: '#2c4f9e', top: '#1d2440', inlay: ['#3f5f9c', '#8a6a3c'], rim: finish('#3a4468', 0.3, true), lamp: '#b79bff', cushion: '#8c2f33', metal: finish('#8a7350', 0.34, true) },
  snack: { barrel: '#3fb5ae', top: '#f5e5cd', inlay: ['#3fb5ae', '#ff7d6a'], rim: CHROME, lamp: '#ffd08a', cushion: '#ff6a5c', metal: CHROME, shade: ['#f5e5cd', '#3fb5ae'] },
};
const TOP = 1.0;
const R = 0.8;

function table(look: Look, q: number) {
  const p = new Parts(q);
  const n = (k: number) => p.n(k, 10);
  // Barrel: bulging staves, held by iron hoops with rivets.
  const staves = p.fine ? 18 : 12;
  const bulge = (t: number) => 0.33 + Math.sin(t * Math.PI) * 0.065;
  const wood = new THREE.Color(look.barrel);
  for (let i = 0; i < staves; i++) {
    const a0 = (i / staves) * Math.PI * 2;
    const a1 = ((i + 0.93) / staves) * Math.PI * 2;
    const rows = 7;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let k = 0; k <= rows; k++) {
      const t = k / rows;
      const r = bulge(t);
      for (const a of [a0, a1]) pos.push(Math.cos(a) * r, 0.03 + t * (TOP - 0.09), Math.sin(a) * r);
      if (k < rows) idx.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // No two staves are quite the same color.
    p.put(g, finish('#' + wood.clone().multiplyScalar(0.72 + ((i * 7) % 5) * 0.1).getHexString(), 0.62));
  }
  p.put(new THREE.CylinderGeometry(0.325, 0.325, TOP - 0.1, n(20)), finish('#17141c', 0.9), [0, TOP / 2, 0]);
  const iron = finish('#3b3540', 0.42, true);
  for (const t of [0.05, 0.26, 0.74, 0.95]) {
    const r = bulge(t) + 0.006;
    p.put(new THREE.CylinderGeometry(r, r, 0.05, n(36), 1, true), iron, [0, 0.03 + t * (TOP - 0.09), 0]);
    if (p.fine) for (let i = 0; i < 6; i++) p.put(new THREE.SphereGeometry(0.008, 6, 5), look.metal, [Math.cos(i * 1.047 + t) * (r + 0.002), 0.03 + t * (TOP - 0.09), Math.sin(i * 1.047 + t) * (r + 0.002)]);
  }
  p.put(new THREE.CylinderGeometry(0.37, 0.39, 0.04, n(30)), iron, [0, 0.02, 0]);

  // Top: a rounded metal rim around an inlaid sunburst.
  p.put(new THREE.CylinderGeometry(0.42, 0.34, 0.05, n(30)), look.metal, [0, TOP - 0.075, 0]);
  p.put(new THREE.CylinderGeometry(R, R - 0.03, 0.036, n(56)), look.rim, [0, TOP - 0.032, 0]);
  p.put(new THREE.TorusGeometry(R - 0.012, 0.024, p.n(10, 5), n(64)), look.rim, [0, TOP - 0.02, 0], [Math.PI / 2, 0, 0]);
  const flat = (geo: THREE.BufferGeometry, skin: Finish, up: number, turn = 0) => p.put(geo, skin, [0, TOP + up, 0], [-Math.PI / 2, 0, turn]);
  flat(new THREE.CircleGeometry(R - 0.03, n(56)), finish(look.top, 0.24), -0.011);
  const rays = 12;
  for (let i = 0; i < rays; i++) {
    const long = i % 2 === 0;
    const w = Math.PI / rays;
    const s = new THREE.Shape();
    const at = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
    s.moveTo(...at(-w * 0.28, 0.3));
    s.lineTo(...at(-w * (long ? 0.62 : 0.34), long ? 0.62 : 0.55));
    s.lineTo(...at(0, long ? 0.7 : 0.6));
    s.lineTo(...at(w * (long ? 0.62 : 0.34), long ? 0.62 : 0.55));
    s.lineTo(...at(w * 0.28, 0.3));
    flat(new THREE.ShapeGeometry(s), finish(look.inlay[long ? 0 : 1], 0.3, !long), -0.0098, (i / rays) * Math.PI * 2);
  }
  flat(new THREE.CircleGeometry(0.27, n(36)), finish(look.inlay[0], 0.28), -0.0096);
  for (const r of [0.28, 0.725]) flat(new THREE.RingGeometry(r - 0.007, r + 0.007, n(48)), GOLD, -0.0092);
  if (p.fine) {
    flat(new THREE.CircleGeometry(0.1, 10), GOLD, -0.0088);
    // Small lamps set into the rim, in groups of five.
    for (let g = 0; g < 6; g++) for (let i = -2; i <= 2; i++) {
      const a = (g / 6) * Math.PI * 2 + i * 0.035;
      p.light(new THREE.BoxGeometry(0.012, 0.014, 0.01), look.lamp, 1.25, [Math.cos(a) * (R + 0.008), TOP - 0.02, Math.sin(a) * (R + 0.008)], [0, -a, 0]);
    }
  }

  // Something to drink: a bottle, a shaker and two glasses.
  const glass = finish('#3d2618', 0.08);
  const lathe = (points: [number, number][], skin: Finish, x: number, z: number) => p.put(new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), n(18)), skin, [x, TOP - 0.01, z]);
  lathe([[0, 0], [0.034, 0], [0.036, 0.02], [0.036, 0.15], [0.03, 0.18], [0.013, 0.215], [0.012, 0.27], [0.015, 0.272], [0.015, 0.285], [0, 0.285]], look.shade ? finish('#2f7a4f', 0.08) : glass, -0.2, -0.16);
  p.put(new THREE.CylinderGeometry(0.0372, 0.0372, 0.07, n(18), 1, true), finish('#f0dfc0', 0.7), [-0.2, TOP + 0.075, -0.16]);
  lathe([[0, 0], [0.036, 0], [0.05, 0.15], [0.05, 0.16], [0.046, 0.185], [0.03, 0.21], [0.018, 0.22], [0.018, 0.25], [0, 0.255]], look.shade ? CHROME : GOLD, 0.26, -0.1);
  for (const [x, z] of [[0.08, -0.36], [-0.34, 0.14]]) {
    lathe([[0, 0], [0.026, 0], [0.027, 0.004], [0.032, 0.085], [0.03, 0.085], [0.0255, 0.01], [0, 0.01]], finish('#c9d6e6', 0.06), x, z);
    p.put(new THREE.CylinderGeometry(0.0285, 0.026, 0.045, n(14)), finish(look.shade ? '#ff8a6a' : '#c97a2a', 0.1), [x, TOP + 0.025, z]);
  }

  // The snack bar's tables keep their shade.
  if (look.shade) {
    p.rod([[0, TOP - 0.02, 0], [0, 2.86, 0]], 0.026, CHROME, 10);
    const ribs = 8;
    for (let i = 0; i < ribs; i++) {
      const a0 = (i / ribs) * Math.PI * 2;
      const a1 = ((i + 1) / ribs) * Math.PI * 2;
      const P = (a: number, k: number, sag = 0): [number, number, number] => [Math.cos(a) * 1.55 * k, 2.82 - 0.56 * Math.pow(k, 1.35) - sag, Math.sin(a) * 1.55 * k];
      const pos: number[] = [];
      const idx: number[] = [];
      const steps = 5;
      for (let k = 0; k <= steps; k++) for (const [a, mid] of [[a0, 0], [(a0 + a1) / 2, 1], [a1, 0]]) pos.push(...P(a, (k / steps) * (mid ? 0.975 : 1), mid ? -0.02 * (k / steps) : 0));
      for (let k = 0; k < steps; k++) for (const c of [0, 1]) { const b = k * 3 + c; idx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const cloth = finish(look.shade[i % 2], 0.85);
      p.put(g, cloth);
      // A scalloped edge hangs below.
      const edge = new THREE.Shape();
      const half = Math.sin(Math.PI / ribs) * 1.55;
      edge.moveTo(-half, 0);
      edge.quadraticCurveTo(-half / 2, -0.24, 0, -0.1);
      edge.quadraticCurveTo(half / 2, -0.24, half, 0);
      const am = (a0 + a1) / 2;
      p.put(new THREE.ShapeGeometry(edge, 5), cloth, [Math.cos(am) * 1.55 * Math.cos(Math.PI / ribs), 2.26, Math.sin(am) * 1.55 * Math.cos(Math.PI / ribs)], [0, Math.PI / 2 - am, 0]);
      if (p.fine) p.rod([P(a0, 0.02), P(a0, 0.5), P(a0, 1)].map(([x, y, z]) => [x, y - 0.012, z]), 0.007, CHROME, 5);
    }
    p.put(new THREE.SphereGeometry(0.045, n(14), 8), finish('#ff6a5c', 0.3), [0, 2.88, 0]);
  }
  return p.done();
}

function stool(look: Look, q: number) {
  const p = new Parts(q);
  const turned = (points: [number, number][], skin: Finish, sides = 30) => p.put(new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), p.n(sides, 10)), skin);
  const h = 0.76;
  // A plump cushion with a button and piping, in a metal cup.
  turned([[0.004, h - 0.012], [0.05, h], [0.13, h - 0.002], [0.19, h - 0.02], [0.212, h - 0.048], [0.205, h - 0.075], [0.17, h - 0.085]], finish(look.cushion, 0.4), 36);
  p.put(new THREE.TorusGeometry(0.207, 0.006, 6, p.n(36, 12)), finish('#' + new THREE.Color(look.cushion).multiplyScalar(0.55).getHexString(), 0.5), [0, h - 0.07, 0], [Math.PI / 2, 0, 0]);
  p.put(new THREE.SphereGeometry(0.014, 10, 6), look.metal, [0, h - 0.008, 0], [0, 0, 0], [1, 0.5, 1]);
  turned([[0.215, h - 0.082], [0.218, h - 0.1], [0.2, h - 0.115], [0.12, h - 0.135], [0.085, h - 0.165], [0.1, h - 0.18], [0.07, h - 0.2], [0.035, h - 0.235], [0.03, h - 0.26]], look.metal);
  p.put(new THREE.CylinderGeometry(0.019, 0.019, h - 0.28, p.n(14, 7)), look.metal, [0, (h - 0.25) / 2 + 0.04, 0]);
  // A ring for the feet, and a stepped base.
  p.put(new THREE.TorusGeometry(0.145, 0.009, 7, p.n(30, 12)), look.metal, [0, 0.27, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) p.rod([[0, 0.25, 0], [Math.cos(i * 2.094) * 0.145, 0.27, Math.sin(i * 2.094) * 0.145]], 0.006, look.metal, 5);
  turned([[0.03, 0.1], [0.045, 0.075], [0.09, 0.062], [0.095, 0.05], [0.145, 0.042], [0.15, 0.03], [0.198, 0.022], [0.205, 0.008], [0.205, 0]], look.metal, 34);
  p.put(new THREE.TorusGeometry(0.12, 0.003, 5, p.n(28, 12)), BLACK, [0, 0.0465, 0], [Math.PI / 2, 0, 0]);
  return p.done();
}

export function makeTables(env: THREE.Texture, glow: THREE.Material, full: boolean) {
  const group = new THREE.Group();
  const { trim } = carMaterials(env, full);
  const q = full ? 0.62 : 0.45;
  const add = (made: ReturnType<typeof table>, at: THREE.Matrix4[]) => {
    for (const [geo, mat] of [[made.trim, trim], [made.glow, glow]] as const) {
      if (!geo.getAttribute('position').count || !at.length) continue;
      const mesh = new THREE.InstancedMesh(geo, mat, at.length);
      at.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = mesh.receiveShadow = mat === trim;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  };
  for (const style of ['lot', 'snack'] as const) {
    add(table(LOOKS[style], q), TABLES.filter((t) => t.style === style).map((t, i) => matrixOf({ at: [t.x, 0, t.z], turn: [0, t.turn + i * 1.3, 0] })));
    add(stool(LOOKS[style], q), STOOLS.filter((t) => t.style === style).map((t, i) => matrixOf({ at: [t.x, t.y, t.z], turn: [0, lerp(0, 2, (i * 0.37) % 1), 0] })));
  }
  return group;
}
