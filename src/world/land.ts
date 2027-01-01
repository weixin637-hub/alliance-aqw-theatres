import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SCREEN } from '../config';
import { C } from './palette';
import { skyGLSL, skyUniforms } from './sky';
import { clamp01, fbm, lerp, loft, noise, rng, smoothstep } from './util';

/** Ground height anywhere: flat in the lot, rolling dunes beyond it. */
export function groundHeight(x: number, z: number) {
  const d = Math.hypot(x / 60, (z + 4) / 58);
  const out = smoothstep(0.95, 1.9, d);
  return out * (fbm(x * 0.022, z * 0.022) * 9 + 2.2);
}

const rose = new THREE.Color(C.sandRose);
const lilac = new THREE.Color(C.sandLilac);
const deep = new THREE.Color(C.sandDeep);
/** The sand's own color at a spot, so separate pieces of ground match. */
export function sandColor(x: number, z: number, out: THREE.Color) {
  out.copy(lilac).lerp(rose, clamp01(fbm(x * 0.03, z * 0.03, 4) * 1.6 + 0.5));
  return out.lerp(deep, clamp01(fbm(x * 0.07, z * 0.07, 9) * 1.5 + 0.2) * 0.6);
}

export function makeGround(segments: number, grain: THREE.Texture, movie: THREE.Texture) {
  const geo = new THREE.PlaneGeometry(420, 420, segments, segments).rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    p.setY(i, groundHeight(x, z));
    sandColor(x, z, c).toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const picture = { value: movie };
  /** 1 while a shared video is playing, which arrives in a different colour format. */
  const isVideo = { value: 0 };
  // Rain-wet ground. Each puddle works out where its reflection hits the movie
  // screen and reads the picture there, which costs far less than a real mirror.
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, skyUniforms, {
      uGrain: { value: grain },
      uMovie: picture,
      uIsVideo: isVideo,
      uScreenPos: { value: new THREE.Vector3(SCREEN.x, SCREEN.y, SCREEN.z) },
      uScreenSize: { value: new THREE.Vector2(SCREEN.width, SCREEN.height) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vW;
        uniform sampler2D uGrain, uMovie;
        uniform float uIsVideo;
        uniform vec3 uScreenPos;
        uniform vec2 uScreenSize;
        ${skyGLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float big = texture2D(uGrain, vW.xz * 0.013).r;
        float mid = texture2D(uGrain, vW.zx * 0.071 + 0.3).r;
        float fine = texture2D(uGrain, vW.xz * 0.47).r;
        float sand = texture2D(uGrain, vW.zx * 2.3).r;
        float tracks = texture2D(uGrain, vec2(length(vW.xz - uScreenPos.xz) * 0.55, atan(vW.x, vW.z - uScreenPos.z) * 1.6)).r;
        float lot = (1.0 - smoothstep(44.0, 66.0, length(vW.xz))) * (1.0 - smoothstep(0.03, 0.35, vW.y));
        float wet = smoothstep(0.53, 0.585, big * 0.74 + mid * 0.26) * lot;
        float rim = smoothstep(0.455, 0.545, big * 0.74 + mid * 0.26) * lot;
        diffuseColor.rgb *= 0.30 + 0.48 * fine + 0.30 * mid + 0.62 * sand;
        diffuseColor.rgb *= 1.0 - 0.34 * lot * smoothstep(0.52, 0.68, tracks);
        diffuseColor.rgb *= mix(1.0, 0.5, rim);`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 V = normalize(vW - cameraPosition);
        float rough = mix(0.16, 0.012, wet);
        vec3 N = normalize(vec3((fine - 0.5) * rough, 1.0, (texture2D(uGrain, vW.zx * 0.39).r - 0.5) * rough));
        vec3 R = reflect(V, N);
        float fres = 0.05 + 0.95 * pow(1.0 - max(dot(-V, N), 0.0), 4.0);
        vec3 refl = mix(skyColor(R) * 0.42, skyColor(R), smoothstep(0.10, 0.42, R.y));
        // The buildings on the right hide the screen from the ground behind them.
        if (R.z < -0.02) {
          float t = (uScreenPos.z - vW.z) / R.z;
          vec2 uv = ((vW + R * t).xy - uScreenPos.xy) / uScreenSize + 0.5;
          vec2 soft = mix(vec2(0.16), vec2(0.025), wet);
          vec2 inside = smoothstep(-soft, soft, uv) * smoothstep(-soft, soft, 1.0 - uv);
          vec3 pic = textureLod(uMovie, clamp(uv, 0.02, 0.98), mix(5.0, 1.0, wet)).rgb;
          pic = mix(pic, pow(pic, vec3(2.2)), uIsVideo);
          refl = mix(refl, pic * 0.8, inside.x * inside.y * step(0.0, t) * (1.0 - smoothstep(18.0, 22.0, vW.x)));
        }
        outgoingLight = mix(outgoingLight, refl, clamp(fres * mix(0.20 * lot, 1.0, wet), 0.0, 0.92));
        #include <opaque_fragment>`,
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return { mesh, setPicture: (texture: THREE.Texture) => {
    picture.value = texture;
    isVideo.value = texture instanceof THREE.VideoTexture ? 1 : 0;
  } };
}

const STRATA: [number, string][] = [
  [0.0, C.rockPlum],
  [0.16, C.rockRose],
  [0.3, C.rockPlum],
  [0.38, C.rockApricot],
  [0.44, C.rockCream],
  [0.5, C.rockRose],
  [0.66, C.rockPlum],
  [0.74, C.rockApricot],
  [0.8, C.rockRose],
  [0.93, C.rockCream],
  [1.0, C.rockRose],
];
const strataColors = STRATA.map(([at, hex]) => [at, new THREE.Color(hex)] as const);

/** Painted-desert banding. Bands sit at the same height on every cliff, as real layers do. */
function strata(y: number, wobble: number, out: THREE.Color) {
  const t = (((y + wobble) / 34) % 1 + 1) % 1;
  let i = 0;
  while (i < strataColors.length - 2 && t > strataColors[i + 1][0]) i++;
  const [a, ca] = strataColors[i];
  const [b, cb] = strataColors[i + 1];
  return out.copy(ca).lerp(cb, smoothstep(0.25, 0.75, (t - a) / (b - a)));
}

interface Mesa {
  x: number;
  z: number;
  rx: number;
  rz: number;
  h: number;
  seed: number;
  turn?: number;
}

function mesaGeometry(m: Mesa, around: number, up: number) {
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const sand = new THREE.Color(C.sandLilac);
  const dark = new THREE.Color(C.rockShadow);
  const size = (m.rx + m.rz) / 2;
  const cosT = Math.cos(m.turn ?? 0);
  const sinT = Math.sin(m.turn ?? 0);
  const capRows = 5;
  for (let r = 0; r <= up + capRows; r++) {
    const wall = Math.min(r / up, 1);
    const cap = Math.max(0, r - up) / capRows;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const shape = 1 + 0.42 * noise(ca * 1.5, sa * 1.5, m.seed) + 0.17 * noise(ca * 4, sa * 4, m.seed + 2);
      const crest = m.h * (1 + 0.16 * noise(ca * 2.2, sa * 2.2, m.seed + 8));
      const y = -2 + (crest + 2) * wall;
      const bend = y * 0.035;
      // Upright cracks split the face into columns, and level ledges cross them.
      const f = size * 0.36;
      const column = 1 - Math.abs(noise(ca * f + bend, sa * f, m.seed + y * 0.02)) * 2;
      const flute = 1 - Math.abs(noise(ca * f * 2.7, sa * f * 2.7, m.seed + 5 + y * 0.05)) * 2;
      const step = y * 0.34 + noise(ca * 2, sa * 2, m.seed) * 0.8;
      const ledge = (noise(Math.floor(step) * 3.7, m.seed, 1.5) * 1.5 + (1 - smoothstep(0, 1, (step - Math.floor(step)) * 1.6)) * 0.45);
      const talus = Math.pow(1 - smoothstep(0, 0.34, wall), 1.6);
      const face = 1 - talus;
      let k = shape * (1 + talus * 0.42 - wall * 0.09);
      k += (face * (Math.pow(Math.max(column, 0), 2.5) * -0.17 + Math.pow(Math.max(flute, 0), 2) * -0.06 + ledge * 0.052)) * (26 / Math.max(size, 20));
      k += noise(ca * 9, sa * 9, y * 0.16) * 0.02;
      k *= 1 - Math.pow(cap, 1.3);
      const lx = ca * m.rx * k;
      const lz = sa * m.rz * k;
      const capRise = cap > 0 ? noise(lx * 0.09, lz * 0.09, m.seed) * 2.2 * cap : 0;
      pos.push(m.x + lx * cosT - lz * sinT, y + capRise, m.z + lx * sinT + lz * cosT);
      strata(y, noise(ca * 3, sa * 3, m.seed) * 3.5 + noise(ca * 14, sa * 14, y * 0.1) * 0.8, c);
      c.lerp(dark, clamp01(smoothstep(0.62, 1, column) * 0.75 + smoothstep(0.7, 1, flute) * 0.35) * face * (1 - cap));
      c.lerp(sand, talus * 0.62 + cap * 0.35);
      col.push(c.r, c.g, c.b);
      uv.push((a * size) / 9, y / 9 + cap * 2);
      if (r < up + capRows && i < around) {
        const n = around + 1;
        const q = r * n + i;
        idx.push(q, q + n, q + 1, q + 1, q + n, q + n + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** The landmark: a natural stone arch with the sunset shining through it. */
function archGeometry(detail: number) {
  const path = new THREE.CatmullRomCurve3(
    [
      [-27, -5, 4],
      [-22, 10, 2],
      [-13, 25, 0],
      [2, 32, -1],
      [16, 27, 0],
      [24, 13, 1],
      [28, -5, 2],
    ].map((v) => new THREE.Vector3(...(v as THREE.Vector3Tuple))),
  );
  const rings: THREE.Vector3Tuple[][] = [];
  const steps = Math.round(64 * detail);
  const around = Math.round(30 * detail);
  const frames = path.computeFrenetFrames(steps);
  const uv: number[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const o = path.getPointAt(t);
    const thick = lerp(5.1, 10.5, Math.pow(Math.abs(t * 2 - 1), 2.2));
    const ring: THREE.Vector3Tuple[] = [];
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      const nrm = frames.normals[s].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[s], Math.sin(a) * 1.15);
      const q = o.clone().addScaledVector(nrm, thick);
      const k = thick * (1 + 0.34 * noise(q.x * 0.09, q.y * 0.13, q.z * 0.09) + 0.15 * noise(q.x * 0.3, q.y * 0.55, q.z * 0.3));
      ring.push(o.clone().addScaledVector(nrm, k).toArray());
      uv.push((i / around) * 5, t * 12);
    }
    rings.push(ring);
  }
  const c = new THREE.Color();
  const geo = loft(rings, {
    color: (r, i) => {
      const [x, y, z] = rings[r][i];
      return strata(y, noise(x * 0.1, z * 0.1) * 3, c).clone();
    },
  });
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

/** Grainy layered rock. `bump` is how deep the grain looks. */
export function rockMaterial(grain: THREE.Texture, bump = 5) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, bumpMap: grain, bumpScale: bump });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: grain };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRock;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRock;\nuniform sampler2D uGrain;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float g1 = texture2D(uGrain, vRock * vec2(1.1, 0.55)).r;
        float g2 = texture2D(uGrain, vRock * vec2(0.16, 2.1)).r;
        float g3 = texture2D(uGrain, vRock * vec2(3.1, 2.4)).r;
        diffuseColor.rgb *= 0.14 + 0.60 * g1 + 0.55 * g2 + 0.50 * g3;`,
      );
  };
  return mat;
}

export function makeCliffs(detail: number, grain: THREE.Texture) {
  const group = new THREE.Group();
  const mat = rockMaterial(grain);
  const mesas: Mesa[] = [
    // The long wall behind and left of the screen.
    { x: -62, z: -104, rx: 62, rz: 30, h: 50, seed: 2, turn: 0.28 },
    { x: -118, z: -38, rx: 34, rz: 48, h: 40, seed: 6, turn: 0.1 },
    { x: -12, z: -122, rx: 34, rz: 24, h: 36, seed: 21 },
    // Lone towers on the open, sunset side.
    { x: 112, z: -150, rx: 15, rz: 13, h: 54, seed: 31 },
    { x: 172, z: -96, rx: 30, rz: 22, h: 34, seed: 14 },
    { x: 132, z: 26, rx: 30, rz: 44, h: 42, seed: 9 },
    { x: 150, z: -48, rx: 26, rz: 34, h: 50, seed: 41 },
    // Behind the audience.
    { x: -70, z: 112, rx: 52, rz: 26, h: 30, seed: 17, turn: -0.3 },
    { x: 66, z: 124, rx: 44, rz: 24, h: 36, seed: 25, turn: 0.25 },
  ];
  for (const m of mesas) {
    const size = clamp01(((m.rx + m.rz) / 2) / 48);
    group.add(new THREE.Mesh(mesaGeometry(m, Math.round(lerp(110, 250, size) * detail), Math.round(40 * detail)), mat));
  }
  const arch = new THREE.Mesh(archGeometry(detail), mat);
  arch.position.set(47, 0, -100);
  arch.rotation.y = -0.34;
  arch.scale.setScalar(0.92);
  group.add(arch);
  return group;
}

export function boulderGeometry(seed: number) {
  // Shared corners let the light roll smoothly over the stone.
  const ball = new THREE.IcosahedronGeometry(1, 4);
  ball.deleteAttribute('uv');
  ball.deleteAttribute('normal');
  const geo = mergeVertices(ball);
  const p = geo.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const rand = rng(seed);
  const o = rand() * 50;
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const k = 1 + 0.5 * noise(v.x * 1.1 + o, v.y * 1.1, v.z * 1.1) + 0.2 * noise(v.x * 3 + o, v.y * 3, v.z * 3);
    v.multiplyScalar(k);
    v.y *= 0.66;
    p.setXYZ(i, v.x, v.y, v.z);
    c.set(C.rockRose).lerp(new THREE.Color(C.rockCream), clamp01(v.y * 0.5)).lerp(new THREE.Color(C.rockShadow), clamp01(-v.y * 1.3 + 0.2));
    c.toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}
