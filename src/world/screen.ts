import * as THREE from 'three';
import { SCREEN, SIGN_NAME, SIGN_TAGLINE } from '../config';
import { C } from './palette';
import { bar, box, merge, neonText, paint, place } from './util';

/** The screen curves gently towards the audience at its sides. */
const bow = (x: number) => SCREEN.curve * Math.pow(x / (SCREEN.width / 2), 2);

/** Brightest the movie gets, as a share of a white page. A cinema screen in the dark needs no more. */
const PEAK = 0.68;

export function makeScreen(movie: THREE.Texture, solid: THREE.Material, glow: THREE.Material) {
  const group = new THREE.Group();
  group.position.set(SCREEN.x, SCREEN.y, SCREEN.z);
  const { width: w, height: h } = SCREEN;

  const picture = new THREE.PlaneGeometry(w, h, 32, 1);
  const p = picture.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, bow(p.getX(i)));
  const pictureMat = new THREE.MeshBasicMaterial({ map: movie, fog: false });
  // The whole scene is graded to look like film (ACES), which would wash the movie
  // out. This undoes that grading in advance, so the picture keeps its own colours.
  // White stops at PEAK, just under where the glow begins.
  pictureMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        vec3 beforeGrading(vec3 shown) {
          const mat3 fromShown = mat3(0.643038, 0.059269, 0.005962, 0.311187, 0.931436, 0.063929, 0.045775, 0.009295, 0.930118);
          const mat3 fromFilm = mat3(1.764741, -0.147028, -0.036337, -0.675778, 1.160251, -0.162436, -0.088963, -0.013224, 1.198773);
          vec3 y = clamp(fromShown * shown, 0.0, 0.95);
          vec3 a = 1.0 - 0.983729 * y;
          vec3 b = 0.0245786 - 0.4329510 * y;
          vec3 c = -0.000090537 - 0.238081 * y;
          vec3 v = (-b + sqrt(max(b * b - 4.0 * a * c, 0.0))) / (2.0 * a);
          return max(fromFilm * v, 0.0) * 0.6;
        }`,
      )
      .replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb = beforeGrading(diffuseColor.rgb * ${PEAK.toFixed(2)});`);
  };
  group.add(new THREE.Mesh(picture, pictureMat));
  const setPicture = (texture: THREE.Texture) => {
    pictureMat.map = texture;
    // Video and drawn pictures store colour differently, so the material must be rebuilt.
    pictureMat.needsUpdate = true;
  };

  const body: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];

  // Frame, built from short pieces that follow the curve.
  const n = 26;
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 - 0.9 + ((w + 1.8) * i) / n;
    const x1 = -w / 2 - 0.9 + ((w + 1.8) * (i + 1)) / n;
    const mid = (x0 + x1) / 2;
    const turn = -Math.atan2(bow(x1) - bow(x0), x1 - x0);
    const len = Math.hypot(x1 - x0, bow(x1) - bow(x0)) + 0.06;
    for (const s of [-1, 1]) {
      const y = s * (h / 2 + 0.5);
      body.push(box(len, 1, 1.1, C.steel, { at: [mid, y, bow(mid)], turn: [0, turn, 0] }));
      body.push(box(len, 0.16, 1.5, C.turquoise, { at: [mid, y + s * 0.56, bow(mid)], turn: [0, turn, 0] }));
    }
    body.push(box(len, h + 1, 0.3, C.ink, { at: [mid, 0, bow(mid) - 0.42], turn: [0, turn, 0] }));
  }
  for (const s of [-1, 1]) {
    body.push(box(1, h + 2, 1.1, C.steel, { at: [s * (w / 2 + 0.5), 0, bow(w / 2)] }));
    body.push(box(0.16, h + 2.3, 1.5, C.turquoise, { at: [s * (w / 2 + 1.05), 0, bow(w / 2)] }));
  }
  // Marquee bulbs.
  const bulb = (x: number, y: number) =>
    lamps.push(place(paint(new THREE.IcosahedronGeometry(0.13, 1), C.gold, 2.3), { at: [x, y, bow(x) + 0.64] }));
  for (let i = 0; i <= 34; i++) {
    const x = -w / 2 - 0.5 + ((w + 1) * i) / 34;
    bulb(x, h / 2 + 0.5);
    bulb(x, -h / 2 - 0.5);
  }
  for (let i = 1; i < 19; i++) for (const s of [-1, 1]) bulb(s * (w / 2 + 0.5), -h / 2 - 0.5 + ((h + 1) * i) / 19);

  // Half-sun crown: fifteen blades that fan out from behind the top edge.
  const blades = 15;
  for (let i = 0; i < blades; i++) {
    const a = Math.PI * (0.06 + (0.88 * i) / (blades - 1));
    const long = i % 2 === 0;
    const len = (long ? 12.4 : 10) * (0.9 + 0.1 * Math.sin(a));
    const shape = new THREE.Shape([
      new THREE.Vector2(-0.22, 2.4),
      new THREE.Vector2(0.22, 2.4),
      new THREE.Vector2(0.86, len - 0.8),
      new THREE.Vector2(0, len),
      new THREE.Vector2(-0.86, len - 0.8),
    ]);
    const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
    const put = { at: [0, h / 2 - 0.4, -0.7 - (long ? 0 : 0.3)], turn: [0, 0, a - Math.PI / 2], scale: [1.25, 1, 1] } as const;
    body.push(place(paint(blade, long ? C.coral : C.gold), { ...put, at: [...put.at], turn: [...put.turn], scale: [...put.scale] }));
    if (long) {
      const tube = bar([0, 3.2, 0.3], [0, len - 1, 0.3], 0.07, '#ffd9a0', 2.2);
      lamps.push(place(tube, { at: [...put.at], turn: [...put.turn] }));
    }
  }
  // Curved name board in front of the crown.
  body.push(box(12.6, 3.1, 0.5, C.steel, { at: [0, h / 2 + 2.45, 0.35] }));
  body.push(box(13, 0.18, 0.8, C.turquoise, { at: [0, h / 2 + 4.05, 0.35] }));
  const name = neonText(SIGN_NAME, '"Oleo Script"', C.coral, 3.7, 1.7);
  name.position.set(0, h / 2 + 2.75, 0.68);
  const line = neonText(SIGN_TAGLINE, '600 "Barlow Condensed"', C.turquoise, 1, 1.6);
  line.position.set(0, h / 2 + 1.42, 0.69);
  group.add(name, line);

  // Steelwork that holds it all up.
  const foot = -SCREEN.y;
  const under = -h / 2 - 1;
  for (const x of [-11.5, -4, 4, 11.5]) {
    const z = bow(x) - 0.4;
    for (const dx of [-0.55, 0.55]) {
      body.push(bar([x + dx, foot, z + 0.5], [x + dx, under, z], 0.14, C.steelLight));
      body.push(bar([x + dx, foot, z - 4.2], [x + dx, h / 2 - 2, z - 0.5], 0.13, C.steelLight));
    }
    for (let k = 0; k < 4; k++) {
      const y0 = foot + ((under - foot) * k) / 4;
      const y1 = foot + ((under - foot) * (k + 1)) / 4;
      const s = k % 2 ? 1 : -1;
      body.push(bar([x - 0.55 * s, y0, z + 0.35], [x + 0.55 * s, y1, z + 0.2], 0.06, C.steelLight));
      body.push(bar([x, y0, z + 0.2], [x, y1, z - 2.4], 0.06, C.steelLight));
    }
  }
  for (const s of [-1, 1]) {
    body.push(bar([-11.5 * s, foot + 0.6, 0.4], [-4 * s, under - 0.4, -0.2], 0.08, C.steelLight));
    body.push(bar([-4 * s, foot + 0.6, 0.2], [4 * s, under - 0.4, -0.3], 0.08, C.steelLight));
  }
  // Catwalk and a low planter wall.
  body.push(box(w + 3, 0.14, 1.5, C.steelLight, { at: [0, under - 0.5, 1.4] }));
  for (let i = 0; i <= 18; i++) body.push(bar([-14 + i * 1.556, under - 0.4, 2.1], [-14 + i * 1.556, under + 0.5, 2.1], 0.035, C.steelLight, 1, 4));
  body.push(bar([-14, under + 0.5, 2.1], [14, under + 0.5, 2.1], 0.045, C.steelLight));
  body.push(box(31, 0.9, 1.6, '#7c5671', { at: [0, foot + 0.4, 3.2] }));
  body.push(box(31.3, 0.14, 1.9, C.cream, { at: [0, foot + 0.92, 3.2] }));

  const frame = new THREE.Mesh(merge(body), solid);
  frame.castShadow = true;
  group.add(frame, new THREE.Mesh(merge(lamps), glow));
  return { group, setPicture };
}
