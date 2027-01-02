import * as THREE from 'three';
import { C } from './palette';
import { bar, merge, neonText, paint, place } from './util';

/**
 * The snack bar's tall sign: an electric guitar outlined in neon, standing on its end, with a
 * film reel for a pickup. Both sides light up, since people see it from the lot and the gate.
 */
const BODY: [number, number][] = [
  [0, -2.35], [1.25, -2.22], [2.02, -1.45], [1.96, -0.55], [1.5, 0.1], [1.52, 0.65], [1.92, 1.25], [1.86, 1.95], [1.45, 2.12], [0.98, 1.72], [0.5, 1.5],
  [-0.5, 1.5], [-0.86, 1.8], [-1.06, 2.45], [-1.6, 2.86], [-2.06, 2.35], [-1.9, 1.3], [-1.52, 0.5], [-1.62, -0.1], [-2.14, -0.85], [-2.1, -1.65], [-1.22, -2.24],
];
/** The head of the neck: a notched crown, a little like the top of a film-palace sign. */
const HEAD: [number, number][] = [[-0.3, 7], [-0.56, 7.35], [-0.5, 8.35], [-0.72, 8.75], [-0.28, 8.68], [0, 9.1], [0.28, 8.68], [0.72, 8.75], [0.5, 8.35], [0.56, 7.35], [0.3, 7]];
const DEEP = 0.5;

export function makeGuitar(solid: THREE.Material, glow: THREE.Material, full: boolean) {
  const group = new THREE.Group();
  const body: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const v2 = ([x, y]: [number, number]) => new THREE.Vector2(x, y);
  const outline = new THREE.SplineCurve([...BODY, BODY[0]].map(v2)).getPoints(full ? 110 : 64);
  const solidOf = (s: THREE.Shape, depth: number, color: string, bevel = 0.05) => paint(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -depth / 2), color);
  body.push(solidOf(new THREE.Shape(outline), DEEP, '#2a1d44'), solidOf(new THREE.Shape(HEAD.map(v2)), DEEP * 0.7, '#3b2858'));
  body.push(solidOf(new THREE.Shape([[-0.34, 0.5], [0.34, 0.5], [0.27, 7.1], [-0.27, 7.1]].map((p) => v2(p as [number, number]))), DEEP + 0.14, '#4a2f3c', 0.02));

  /** Neon that follows a line of points, on both faces. */
  const tube = (points: THREE.Vector2[], z: number, r: number, color: string, power: number, closed: boolean) => {
    for (const s of [1, -1]) {
      const line = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, p.y, s * z)), closed, 'centripetal');
      lamps.push(paint(new THREE.TubeGeometry(line, points.length * (closed ? 1 : 2), r, full ? 7 : 5, closed), color, power));
    }
  };
  const face = DEEP / 2 + 0.07;
  tube(outline.slice(0, -1), face, 0.05, '#ff4a38', 1.7, true);
  tube(outline.slice(0, -1).map((p) => p.clone().multiplyScalar(0.9).add(new THREE.Vector2(0, -0.02))), face, 0.022, '#ffb27a', 1.5, true);
  tube([...HEAD, HEAD[0]].map(v2).flatMap((p, i, a) => (i ? [a[i - 1].clone().lerp(p, 0.5), p] : [p])).slice(0, -1), DEEP * 0.35 + 0.07, 0.034, '#ff4a38', 1.7, true);

  for (const s of [1, -1]) {
    const on = (x: number, y: number, z: number): THREE.Vector3Tuple => [x * s, y, z * s];
    const neck = DEEP / 2 + 0.11;
    // Six strings of light, thicker to thinner, between two bright edges and over the frets.
    for (let i = 0; i < 6; i++) lamps.push(bar(on(-0.19 + i * 0.076, 0.02, neck + 0.05), on(-0.15 + i * 0.06, 7.15, neck + 0.05), 0.017 - i * 0.0012, '#fff0dc', 1.7, 5));
    for (const e of [-1, 1]) lamps.push(bar(on(e * 0.35, 0.55, neck), on(e * 0.28, 7.1, neck), 0.028, '#ffd9b0', 1.9, 6));
    for (let i = 0; i < 13; i++) body.push(bar(on(-0.32 + i * 0.003, 7 - 5.2 * (1 - Math.pow(0.5, i / 9)), neck), on(0.32 - i * 0.003, 7 - 5.2 * (1 - Math.pow(0.5, i / 9)), neck), 0.014, '#cfc5d8', 1, 4));
    // Tuning pegs, a bridge, and three knobs.
    for (let i = 0; i < 3; i++) for (const e of [-1, 1]) {
      body.push(bar(on(e * 0.44, 7.55 + i * 0.32, 0), on(e * 0.84, 7.55 + i * 0.32, 0), 0.035, '#cfc5d8', 1, 6));
      lamps.push(place(paint(new THREE.SphereGeometry(0.085, 10, 8), C.gold, 2), { at: on(e * 0.9, 7.55 + i * 0.32, 0) }));
    }
    body.push(place(paint(new THREE.BoxGeometry(0.8, 0.16, 0.14), '#d9d2e2'), { at: on(0, -0.02, face + 0.03) }));
    for (let i = 0; i < 3; i++) lamps.push(place(paint(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 14), [C.turquoise, C.gold, C.coral][i], 1.5), { at: on(1.52 - i * 0.12, -0.62 - i * 0.3, face + 0.02), turn: [Math.PI / 2, 0, 0] }));
    // The film reel.
    const reel = new THREE.Shape().absarc(0, 0, 0.5, 0, Math.PI * 2, false);
    for (let i = 0; i < 5; i++) reel.holes.push(new THREE.Path().absarc(Math.cos(i * 1.2566 + 0.3) * 0.28, Math.sin(i * 1.2566 + 0.3) * 0.28, 0.125, 0, Math.PI * 2, true));
    body.push(place(paint(new THREE.ExtrudeGeometry(reel, { depth: 0.06, bevelEnabled: false, curveSegments: 18 }), '#e7c27a'), { at: on(1.1, 1.12, face - 0.02), turn: [0, s > 0 ? 0 : Math.PI, 0], scale: 0.86 }));
    lamps.push(place(paint(new THREE.TorusGeometry(0.47, 0.02, 6, 30), C.gold, 1.9), { at: on(1.1, 1.12, face + 0.05) }));
    const word = (text: string, font: string, color: string, tall: number, x: number, y: number, power = 1.2) => {
      const w = neonText(text, font, color, tall, power);
      w.position.set(...on(x, y, face + 0.09));
      if (s < 0) w.rotation.y = Math.PI;
      group.add(w);
    };
    word('Snack', '"Oleo Script"', '#3fe3ea', 1.5, -0.06, -0.62);
    word('Bar', '"Oleo Script"', '#3fe3ea', 1.4, 0.02, -1.38);
    word('ROCK ’N’ REEL HOUSE', '700 "Barlow Condensed"', '#ffe2b8', 0.4, 0, -1.95, 0.95);
    lamps.push(bar(on(-1.5, -1.78, face + 0.05), on(-0.55, -1.78, face + 0.05), 0.016, '#3fe3ea', 1.6, 5), bar(on(0.62, -1.78, face + 0.05), on(1.5, -1.78, face + 0.05), 0.016, '#3fe3ea', 1.6, 5));
  }
  const shell = new THREE.Mesh(merge(body), solid);
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell, new THREE.Mesh(merge(lamps), glow));
  return group;
}
