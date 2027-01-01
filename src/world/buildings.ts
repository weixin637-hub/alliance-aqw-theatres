import * as THREE from 'three';
import { BOOTH, SCREEN, SIGN_NAME, SNACK_BAR } from '../config';
import { C } from './palette';
import { block, toWorld } from './room';
import { bar, box, lerp, loft, merge, neonText, paint, place, slab } from './util';

/** The little projection house, and the beam that leaves it. */
export function makeBooth(solid: THREE.Material, glow: THREE.Material) {
  const group = new THREE.Group();
  const body: THREE.BufferGeometry[] = [];
  const { x, z, lensY } = BOOTH;
  const at = (dx: number, y: number, dz: number): THREE.Vector3Tuple => [x + dx, y, z + dz];
  body.push(place(paint(new THREE.CylinderGeometry(1.75, 1.95, 3.1, 8), '#86536e'), { at: at(0, 1.55, 0), turn: [0, Math.PI / 8, 0] }));
  body.push(place(paint(new THREE.CylinderGeometry(1.82, 1.82, 0.16, 8), C.cream), { at: at(0, 3.14, 0), turn: [0, Math.PI / 8, 0] }));
  body.push(place(paint(new THREE.CylinderGeometry(1.5, 1.62, 1.9, 8), C.turquoise), { at: at(0, 4.1, 0), turn: [0, Math.PI / 8, 0] }));
  body.push(place(paint(new THREE.CylinderGeometry(0.15, 2.35, 0.75, 8), C.cream), { at: at(0, 5.4, 0), turn: [0, Math.PI / 8, 0] }));
  body.push(place(paint(new THREE.CylinderGeometry(0.3, 0.36, 0.7, 16), C.steel), { at: at(0.12, lensY, -1.55), turn: [-1.5, 0, 0] }));
  body.push(box(0.9, 2, 0.1, '#3d2d4d', { at: at(0, 1.02, 1.8) }));
  for (let i = 0; i < 3; i++) body.push(place(paint(new THREE.TorusGeometry(0.34 + i * 0.16, 0.02, 6, 24), C.coral), { at: at(0, 6.3, 0), turn: [Math.PI / 2, 0, 0] }));
  body.push(bar(at(0, 5.6, 0), at(0, 7.1, 0), 0.04, C.steelLight));
  const lamps = [
    place(paint(new THREE.CircleGeometry(0.25, 20), '#ffe9c8', 3), { at: at(0.12, lensY + 0.03, -1.92), turn: [0, Math.PI, 0] }),
    place(paint(new THREE.IcosahedronGeometry(0.1, 1), C.coral, 2.6), { at: at(0, 7.15, 0) }),
    place(paint(new THREE.IcosahedronGeometry(0.12, 1), C.gold, 2.3), { at: at(0, 2.5, 1.98) }),
  ];
  const shell = new THREE.Mesh(merge(body), solid);
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell, new THREE.Mesh(merge(lamps), glow));

  // Light beam: a see-through cone between the lens and the screen.
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTint: { value: new THREE.Color('#ffd0a0') }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float along;
      varying float vAlong;
      varying vec3 vP;
      varying vec3 vN;
      void main() {
        vAlong = along;
        vN = normal;
        vP = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlong;
      varying vec3 vP;
      varying vec3 vN;
      uniform vec3 uTint;
      uniform float uTime;
      void main() {
        float smoke = 0.72 + 0.28 * sin(vP.z * 0.35 + uTime * 0.25 + sin(vP.x * 0.8 + vP.y * 1.1 - uTime * 0.2) * 1.6);
        float near = smoothstep(2.0, 14.0, distance(vP, cameraPosition));
        // Fade where the cone turns edge-on, so the beam has no hard outline.
        float soft = pow(abs(dot(normalize(vN), normalize(vP - cameraPosition))), 3.0);
        gl_FragColor = vec4(uTint * (pow(1.0 - vAlong, 3.0) * 0.20 + 0.010 * (1.0 - vAlong)) * smoke * near * soft, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const from = new THREE.Vector3(...at(0.12, lensY + 0.03, -1.95));
  const around = 40;
  const steps = 14;
  const rings: THREE.Vector3Tuple[][] = [];
  const along: number[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    rings.push(
      Array.from({ length: around }, (_, i) => {
        const a = (i / around) * Math.PI * 2;
        along.push(t);
        return [
          lerp(from.x + Math.cos(a) * 0.16, SCREEN.x + (Math.cos(a) * SCREEN.width) / 2, t),
          lerp(from.y + Math.sin(a) * 0.14, SCREEN.y + (Math.sin(a) * SCREEN.height) / 2, t),
          lerp(from.z, SCREEN.z + 2, t),
        ];
      }),
    );
  }
  const geo = loft(rings);
  geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  const beam = new THREE.Mesh(geo, beamMat);
  beam.renderOrder = 5;
  group.add(beam);
  return {
    group,
    tick(time: number, tint: THREE.Color) {
      beamMat.uniforms.uTime.value = time;
      beamMat.uniforms.uTint.value.copy(tint).lerp(new THREE.Color('#ffe7cc'), 0.45);
    },
  };
}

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

  const poles: [number, number, number][] = [[-74, -58, 9.6], [-51, -34, 9.2], [-43, -4, 9], [-42, 29, 9], [-52, 62, 9]];
  // A second line runs behind the two buildings.
  const backLine: [number, number, number][] = [[62, -58, 9.4], [53, -30, 9.4], [43, 2.6, 9.4], [45, 33, 9.2], [54, 60, 9]];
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
  const masts = [near(7.8, 4.9, 14), near(15.5, 4.9, 6.6), near(-8, 4.9, 11.8), near(-14.6, 4.9, 8.5)];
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

/** One speaker post stands beside every parking bay. */
export function makeSpeakers(spots: { x: number; z: number; turn: number }[], solid: THREE.Material) {
  const post = merge([
    place(paint(new THREE.CylinderGeometry(0.17, 0.24, 0.16, 10), '#a08a9a'), { at: [0, 0.08, 0] }),
    bar([0, 0, 0], [0, 1.25, 0], 0.035, C.steelLight, 1, 8),
    box(0.17, 0.25, 0.11, C.turquoise, { at: [-0.13, 1.12, 0], turn: [0, 0, 0.1] }),
    box(0.17, 0.25, 0.11, C.turquoise, { at: [0.13, 1.12, 0], turn: [0, 0, -0.1] }),
    box(0.1, 0.1, 0.02, C.cream, { at: [-0.13, 1.14, 0.06] }),
    box(0.1, 0.1, 0.02, C.cream, { at: [0.13, 1.14, 0.06] }),
    place(paint(new THREE.SphereGeometry(0.05, 10, 8), C.gold), { at: [0, 1.29, 0] }),
  ]);
  const mesh = new THREE.InstancedMesh(post, solid, spots.length);
  const o = new THREE.Object3D();
  spots.forEach((s, i) => {
    o.position.set(s.x, 0, s.z);
    o.rotation.y = s.turn;
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.castShadow = true;
  return mesh;
}
