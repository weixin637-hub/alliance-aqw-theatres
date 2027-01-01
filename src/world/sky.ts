import * as THREE from 'three';
import { SUNSET } from '../config';
import { C } from './palette';
import { lerp, noise, rng } from './util';

const sun = new THREE.Vector3(...SUNSET).normalize();

export const skyUniforms = {
  uZenith: { value: new THREE.Color(C.zenith) },
  uHigh: { value: new THREE.Color(C.skyHigh) },
  uLow: { value: new THREE.Color(C.skyLow) },
  uHorizon: { value: new THREE.Color(C.horizon) },
  uCool: { value: new THREE.Color(C.horizonCool) },
  uSun: { value: sun },
};

/** The plain sky colour in any direction. Puddles reuse it for reflections. */
export const skyGLSL = /* glsl */ `
  uniform vec3 uZenith, uHigh, uLow, uHorizon, uCool, uSun;
  vec3 skyColor(vec3 d) {
    float h = max(d.y, 0.0);
    float toSun = dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSun.x, 0.0, uSun.z))) * 0.5 + 0.5;
    // Rounding can dip just below zero, and pow() of that is not a number.
    float warm = pow(clamp(toSun, 0.0, 1.0), 3.0);
    vec3 col = mix(uHigh, uZenith, smoothstep(0.28, 0.85, h));
    col = mix(mix(uCool, uLow, warm), col, smoothstep(0.02, 0.42, h));
    col = mix(col, uHorizon, warm * exp(-h * 7.5) * 0.95);
    return col;
  }
`;

export function makeSky(cloudNoise: THREE.Texture) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      ...skyUniforms,
      uNoise: { value: cloudNoise },
      uTime: { value: 0 },
      uMoon: { value: new THREE.Vector3(0.1, 0.44, -0.9).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform sampler2D uNoise;
      uniform float uTime;
      uniform vec3 uMoon;
      ${skyGLSL}
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = skyColor(d);

        // Long thin clouds, lit from below by the sunset.
        vec2 p = d.xz / (max(d.y, 0.0) + 0.16);
        float drift = uTime * 0.0012;
        float a = texture2D(uNoise, p * vec2(0.055, 0.16) + vec2(drift, 0.0)).r;
        float b = texture2D(uNoise, p * vec2(0.13, 0.33) - vec2(drift * 1.6, 0.3)).r;
        float band = smoothstep(0.50, 0.78, a * 0.68 + b * 0.32) * smoothstep(0.02, 0.14, d.y) * (1.0 - smoothstep(0.45, 0.9, d.y));
        float warm = pow(clamp(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSun.x, 0.0, uSun.z))) * 0.5 + 0.5, 0.0, 1.0), 2.5);
        vec3 cloud = mix(uHigh * 0.72, mix(uLow, uHorizon, 0.72) * 1.05, warm * (1.0 - smoothstep(0.05, 0.5, d.y)));
        col = mix(col, cloud, band * 0.72);

        // Crescent moon with a soft halo.
        float m = acos(clamp(dot(d, uMoon), -1.0, 1.0));
        vec3 shade = normalize(uMoon + vec3(0.0125, 0.006, 0.0));
        float disc = (1.0 - smoothstep(0.0215, 0.0230, m)) * smoothstep(0.0205, 0.0235, acos(clamp(dot(d, shade), -1.0, 1.0)));
        col += vec3(1.0, 0.90, 0.78) * (disc * 1.25 + exp(-m * 13.0) * 0.10) * (1.0 - band * 0.6);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return { dome, tick: (t: number) => (mat.uniforms.uTime.value = t) };
}

export function makeStars(count: number) {
  const rand = rng(77);
  const pos: number[] = [];
  const size: number[] = [];
  for (let i = 0; i < count; i++) {
    const y = lerp(0.16, 1, Math.pow(rand(), 0.8));
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    pos.push(Math.cos(a) * r * 700, y * 700, Math.sin(a) * r * 700);
    size.push((0.7 + Math.pow(rand(), 7) * 2.6) * (0.45 + y * 0.55));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float size;
      uniform float uRatio;
      varying float vA;
      void main() {
        vA = min(size, 1.6) * 0.5;
        gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_PointSize = max(size * 1.7 * uRatio, 1.2);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.88), vA * (1.0 - smoothstep(0.2, 1.0, d)));
        #include <colorspace_fragment>
      }`,
  });
  const stars = new THREE.Points(geo, mat);
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  return { stars, setRatio: (r: number) => (mat.uniforms.uRatio.value = r) };
}

/** Far ridgelines, already faded into the evening haze. */
export function makeRidges() {
  const group = new THREE.Group();
  const layers = [
    { r: 520, base: 16, tall: 46, haze: 0.8, seed: 3 },
    { r: 380, base: 7, tall: 36, haze: 0.56, seed: 11 },
  ];
  const flatSun = new THREE.Vector3(sun.x, 0, sun.z).normalize();
  const rock = new THREE.Color(C.rockShadow);
  for (const { r, base, tall, haze, seed } of layers) {
    const n = 420;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a);
      const z = Math.sin(a);
      const raw = noise(x * 2.4, z * 2.4, seed) + 0.45 * noise(x * 7, z * 7, seed);
      // Squash the peaks flat, so they read as mesas instead of mountains.
      const flat = Math.min(Math.max(raw * 2.6 + 0.35, 0), 0.9 + noise(x * 3, z * 3, seed + 4) * 0.3);
      const h = base + tall * flat + noise(x * 40, z * 40, seed) * 1.6;
      const warm = Math.pow((x * flatSun.x + z * flatSun.z) * 0.5 + 0.5, 3);
      const air = new THREE.Color(C.horizonCool).lerp(new THREE.Color(C.skyLow), warm);
      const top = rock.clone().lerp(air, haze);
      const low = top.clone().lerp(new THREE.Color(C.horizon), 0.15 + warm * 0.4).lerp(air, 0.35);
      pos.push(x * r, h, z * r, x * r, -12, z * r);
      col.push(...top.toArray(), ...low.toArray());
      if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })));
  }
  return group;
}
