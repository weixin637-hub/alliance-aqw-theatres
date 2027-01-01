import * as THREE from 'three';
import { SIGN_NAME, SNACK_BAR } from '../config';
import { C } from './palette';
import { block, toWorld } from './room';
import { bar, box, lerp, merge, neonText, paint, place, slab } from './util';

/** Entrance sign at the back of the lot. */
export function makeGate(solid: THREE.Material, glow: THREE.Material) {
  const group = new THREE.Group();
  group.position.set(6, 0, 47);
  const body: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    body.push(slab([[-0.9, 0], [0.9, 0], [0.34, 8.4], [-0.34, 8.4]], 0.9, '#86536e').translate(s * 7, 0, 0));
    body.push(box(2.6, 0.7, 1.7, C.cream, { at: [s * 7, 0.3, 0] }));
    lamps.push(place(paint(new THREE.IcosahedronGeometry(0.3, 2), C.gold, 2), { at: [s * 7, 8.75, 0] }));
  }
  const span = new THREE.CatmullRomCurve3([[-7, 6.4, 0], [-3.5, 7.5, 0], [0, 7.9, 0], [3.5, 7.5, 0], [7, 6.4, 0]].map((v) => new THREE.Vector3(...(v as THREE.Vector3Tuple))));
  body.push(paint(new THREE.TubeGeometry(span, 30, 0.14, 8), C.turquoise));
  body.push(paint(new THREE.TubeGeometry(span, 30, 0.09, 8).translate(0, -1.1, 0), C.turquoise));
  for (let i = 0; i <= 26; i++) {
    const p = span.getPointAt(i / 26);
    lamps.push(place(paint(new THREE.IcosahedronGeometry(0.08, 1), C.gold, 2.3), { at: [p.x, p.y + 0.16, p.z] }));
  }
  for (const side of [1, -1]) {
    const name = neonText(SIGN_NAME, '"Oleo Script"', C.coral, 3.6, 1.7);
    name.position.set(0, 9.3, side * 0.1);
    name.rotation.y = side > 0 ? 0 : Math.PI;
    (name.material as THREE.Material).side = THREE.FrontSide;
    group.add(name);
  }
  const shell = new THREE.Mesh(merge(body), solid);
  shell.castShadow = true;
  group.add(shell, new THREE.Mesh(merge(lamps), glow));
  return group;
}

/** Wooden power poles with sagging wires, and strings of bulbs by the snack bar. */
export function makePolesAndLights(solid: THREE.Material, glow: THREE.Material) {
  const group = new THREE.Group();
  const wood: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const sag = (a: THREE.Vector3, b: THREE.Vector3, drop: number) =>
    new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => a.clone().lerp(b, i / 8).setY(lerp(a.y, b.y, i / 8) - Math.sin((i / 8) * Math.PI) * drop)));

  const poles: [number, number, number][] = [[-74, -58, 9.6], [-51, -34, 9.2], [-50, -7, 9], [-43, 31, 9], [-52, 62, 9]];
  // A second line runs behind the two buildings.
  const backLine: [number, number, number][] = [[62, -58, 9.4], [47, -28, 9.4], [39.5, 4, 9.4], [37, 33, 9.2], [50, 60, 9]];
  for (const line of [poles, backLine]) {
    const arms = line.map(([x, z, h]) => {
      wood.push(bar([x, -0.5, z], [x + 0.1, h, z], 0.15, '#3d2b3a', 1, 8));
      wood.push(box(2.5, 0.16, 0.16, '#3d2b3a', { at: [x, h - 0.55, z] }));
      wood.push(place(paint(new THREE.CylinderGeometry(0.24, 0.24, 0.75, 10), C.steelLight), { at: [x + 0.38, h - 1.5, z] }));
      return [-1.05, 1.05].map((dx) => new THREE.Vector3(x + dx, h - 0.4, z));
    });
    for (let i = 0; i < arms.length - 1; i++) {
      for (const k of [0, 1]) wood.push(paint(new THREE.TubeGeometry(sag(arms[i][k], arms[i + 1][k], 1.9), 16, 0.028, 4), C.ink));
    }
  }

  // Bulb strings criss-cross the seating by the snack bar.
  // Positions are measured from the snack bar, so the strings move with it.
  const near = (x: number, y: number, z: number) => {
    const p = toWorld(block(x, z, 0, 0), SNACK_BAR.x, SNACK_BAR.z, SNACK_BAR.turn);
    return new THREE.Vector3(p.x, y, p.z);
  };
  const masts = [near(8.6, 4.9, 11.4), near(11.5, 4.9, 7.4), near(-9.8, 4.9, 9), near(-11, 4.9, 6.2)];
  for (const m of masts) wood.push(bar([m.x, 0, m.z], [m.x, 5, m.z], 0.07, C.steelLight, 1, 8));
  const eaves = [near(6.4, 4.6, 6.76), near(-9.2, 4.6, 5)];
  const strings: [THREE.Vector3, THREE.Vector3][] = [[masts[0], masts[2]], [masts[0], eaves[0]], [masts[0], masts[1]], [masts[2], eaves[1]], [masts[2], masts[3]], [masts[0], eaves[1]], [masts[2], eaves[0]]];
  for (const [a, b] of strings) {
    const line = sag(a, b, 1.05);
    wood.push(paint(new THREE.TubeGeometry(line, 14, 0.018, 4), C.ink));
    const count = Math.round(a.distanceTo(b) / 0.95);
    for (let i = 1; i < count; i++) {
      const p = line.getPointAt(i / count);
      lamps.push(place(paint(new THREE.IcosahedronGeometry(0.085, 1), i % 3 ? '#ffc77d' : '#ff9a6b', 2.5), { at: [p.x, p.y - 0.11, p.z] }));
    }
  }
  const shell = new THREE.Mesh(merge(wood), solid);
  shell.castShadow = true;
  group.add(shell, new THREE.Mesh(merge(lamps), glow));
  return group;
}
