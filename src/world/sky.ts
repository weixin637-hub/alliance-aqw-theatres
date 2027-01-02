import * as THREE from 'three';
import { SUNSET } from '../config';
import { makeMoon } from './moon';
import { C } from './palette';
import { lerp, noise, rng, smoothstep } from './util';

const sun = new THREE.Vector3(...SUNSET).normalize();

export const skyUniforms = {
  uZenith: { value: new THREE.Color(C.zenith) },
  uHigh: { value: new THREE.Color(C.skyHigh) },
  uLow: { value: new THREE.Color(C.skyLow) },
  uHorizon: { value: new THREE.Color(C.horizon) },
  uCool: { value: new THREE.Color(C.horizonCool) },
  uSun: { value: sun },
};

/** The sky's own colors, with a pure gold and pink for the moods to lean towards. */
const BASE = {
  zenith: new THREE.Color(C.zenith), high: new THREE.Color(C.skyHigh), low: new THREE.Color(C.skyLow), horizon: new THREE.Color(C.horizon), cool: new THREE.Color(C.horizonCool),
  gold: new THREE.Color(C.gold), pink: new THREE.Color(C.skyPink),
};
type Tone = keyof typeof skyTones;
const skyTones = { zenith: skyUniforms.uZenith, high: skyUniforms.uHigh, low: skyUniforms.uLow, horizon: skyUniforms.uHorizon, cool: skyUniforms.uCool };
interface Mood {
  /** For each band of the sky: which color it leans towards, and how far. */
  mix: Partial<Record<Tone, [to: keyof typeof BASE, share: number]>>;
  /** More or fewer clouds, how bright the stars are, and how strong the last sunlight is. */
  clouds: number; stars: number; sun: number;
}
/**
 * Yellow over the sunset, pink above it and purple on top make this place what it is. A mood may
 * give one of them more room, but never at the cost of another: the horizon only ever leans
 * towards gold, the band above it towards pink, and nothing gets darker than the first mood.
 */
const MOODS: Mood[] = [
  // Dusk, as it has always been.
  { mix: {}, clouds: 0, stars: 1, sun: 1 },
  // Golden: the yellow is at its strongest and climbs higher.
  { mix: { zenith: ['high', 0.3], high: ['low', 0.2], low: ['horizon', 0.3], horizon: ['gold', 0.45], cool: ['pink', 0.3] }, clouds: 0.05, stars: 0.8, sun: 1.1 },
  // Rose: pink all around, still with yellow over the sunset.
  { mix: { zenith: ['high', 0.5], high: ['pink', 0.3], low: ['pink', 0.65], horizon: ['gold', 0.15], cool: ['pink', 0.5] }, clouds: 0.03, stars: 0.85, sun: 1.05 },
  // Violet: rich purple overhead and more stars, over the same pink and yellow.
  { mix: { zenith: ['high', 0.4], high: ['pink', 0.16], low: ['pink', 0.3], horizon: ['gold', 0.1], cool: ['low', 0.45] }, clouds: 0, stars: 1.5, sun: 1 },
];
/** Seconds each mood lasts, including the slow change to the next. */
const MOOD_SECONDS = 180;
/** Seconds the moon takes to go over and come back, and the stars to go all the way around. */
const MOON_SECONDS = 2400;
const STAR_SECONDS = 9000;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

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

/** How much cloud there is in any direction: long and thin. */
const cloudGLSL = /* glsl */ `
  uniform sampler2D uNoise;
  uniform vec2 uDrift;
  uniform float uCover;
  float cloudBand(vec3 d) {
    vec2 p = d.xz / (max(d.y, 0.0) + 0.16);
    float a = texture2D(uNoise, p * vec2(0.055, 0.16) + vec2(uDrift.x, 0.0)).r;
    float b = texture2D(uNoise, p * vec2(0.13, 0.33) - vec2(uDrift.y, 0.3)).r;
    return smoothstep(0.50 - uCover, 0.78 - uCover, a * 0.68 + b * 0.32) * smoothstep(0.02, 0.14, d.y) * (1.0 - smoothstep(0.45, 0.9, d.y));
  }
`;

export function makeSky(cloudNoise: THREE.Texture) {
  const clouds = { uNoise: { value: cloudNoise }, uDrift: { value: new THREE.Vector2() }, uCover: { value: 0 } };
  const moonAt = new THREE.Vector3(0.1, 0.44, -0.9).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      ...skyUniforms,
      ...clouds,
      uMoon: { value: moonAt },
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
      uniform vec3 uMoon;
      ${skyGLSL}
      ${cloudGLSL}
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = skyColor(d);

        // The clouds are lit from below by the sunset.
        float band = cloudBand(d);
        float warm = pow(clamp(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSun.x, 0.0, uSun.z))) * 0.5 + 0.5, 0.0, 1.0), 2.5);
        vec3 cloud = mix(uHigh * 0.72, mix(uLow, uHorizon, 0.72) * 1.05, warm * (1.0 - smoothstep(0.05, 0.5, d.y)));
        col = mix(col, cloud, band * 0.72);

        // A soft halo around the moon.
        float m = acos(clamp(dot(d, uMoon), -1.0, 1.0));
        col += vec3(1.0, 0.90, 0.78) * exp(-m * 14.0) * 0.12 * (1.0 - band * 0.6);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  const now = { ...MOODS[0] };
  const { moon, tick: fish } = makeMoon(moonAt, { glsl: cloudGLSL, uniforms: clouds });
  const other = new THREE.Color();
  const lean = (out: THREE.Color, mood: Mood, k: Tone) => {
    const way = mood.mix[k];
    return way ? out.copy(BASE[k]).lerp(BASE[way[0]], way[1]) : out.copy(BASE[k]);
  };
  return {
    dome,
    moon,
    /** The mood at this moment, for the light on the ground. */
    now,
    /** `clock` is in seconds and the same for everyone, so people in one room see one sky. */
    tick(clock: number) {
      const place = (clock / MOOD_SECONDS) % MOODS.length;
      const from = MOODS[Math.floor(place)];
      const to = MOODS[(Math.floor(place) + 1) % MOODS.length];
      // It holds for a while, and then takes its time to change.
      const k = smoothstep(0.3, 1, place % 1);
      for (const band of Object.keys(skyTones) as Tone[]) lean(skyTones[band].value, from, band).lerp(lean(other, to, band), k);
      for (const part of ['clouds', 'stars', 'sun'] as const) now[part] = lerp(from[part], to[part], k);
      clouds.uCover.value = now.clouds;
      // The cloud picture repeats, so whole turns can be dropped without a jump.
      clouds.uDrift.value.set((clock * 0.0021) % 1, (clock * 0.0034) % 1);
      // The moon never sets. It sways slowly over the sky to the right of the screen, where
      // most of the lot can see it, and stands highest in the middle of its way.
      const way = (clock / MOON_SECONDS) * Math.PI * 2;
      const turn = 0.47 - 0.08 * Math.cos(way);
      const up = 0.485 + 0.015 * Math.sin(way) ** 2;
      moonAt.set(Math.sin(turn) * Math.cos(up), Math.sin(up), -Math.cos(turn) * Math.cos(up));
      fish(clock);
    },
  };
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
    uniforms: { uRatio: { value: 1 }, uSpin: { value: 0 }, uTime: { value: 0 }, uGlow: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float size;
      uniform float uRatio, uSpin, uTime, uGlow;
      varying float vA;
      void main() {
        // Each one twinkles at its own pace, and all of them wheel slowly overhead.
        float own = fract(position.x * 0.137 + position.z * 0.071);
        vA = min(size, 1.6) * 0.5 * uGlow * (0.8 + 0.2 * sin(uTime * (0.9 + own * 2.6) + own * 6.283));
        float s = sin(uSpin), c = cos(uSpin);
        vec3 p = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c);
        gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(p, 1.0);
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
  const { falling, fall } = makeFallingStar();
  return {
    stars,
    falling,
    setRatio: (r: number) => (mat.uniforms.uRatio.value = r),
    tick(clock: number, glow: number) {
      mat.uniforms.uSpin.value = ((clock / STAR_SECONDS) % 1) * Math.PI * 2;
      mat.uniforms.uTime.value = calm ? 0 : clock % 10_000;
      mat.uniforms.uGlow.value = glow;
      fall(clock);
    },
  };
}

/** A falling star every minute, on the minute. Its path is worked out from the clock, so everyone can point at the same one. */
function makeFallingStar() {
  const EVERY = 60;
  const LASTS = 1.9;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uFrom: { value: from }, uTo: { value: to }, uAge: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform vec3 uFrom, uTo;
      uniform float uAge;
      varying vec2 vUv;
      void main() {
        // X runs from the tail to the head, and Y across.
        vec3 head = mix(uFrom, uTo, uAge);
        vec3 tail = mix(uFrom, uTo, max(0.0, uAge - 0.3));
        vec3 p = mix(tail, head, position.x);
        p += normalize(cross(uTo - uFrom, p)) * position.y * 1.5;
        vUv = position.xy;
        gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uAge;
      void main() {
        float a = pow(vUv.x, 2.2) * (1.0 - vUv.y * vUv.y) * smoothstep(0.0, 0.15, uAge) * (1.0 - smoothstep(0.82, 1.0, uAge));
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.88) * a, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const falling = new THREE.Mesh(geo, mat);
  falling.frustumCulled = false;
  falling.renderOrder = -8;
  falling.visible = false;
  let slot = -1;
  return {
    falling,
    fall(clock: number) {
      const n = Math.floor(clock / EVERY);
      if (n !== slot) {
        slot = n;
        const rand = rng(n);
        // A long fall from high on one side of the screen down towards it: the front row sees it
        // start, and people farther back see it end.
        const side = rand() > 0.5 ? 1 : -1;
        const turn = side * (0.72 + rand() * 0.12);
        const up = 0.68 + rand() * 0.06;
        const spot = (a: number, h: number) => new THREE.Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)).multiplyScalar(690);
        from.copy(spot(turn, up));
        to.copy(spot(turn - side * (0.36 + rand() * 0.1), up - 0.25 - rand() * 0.03));
      }
      const age = (clock - n * EVERY) / LASTS;
      falling.visible = !calm && age > 0 && age < 1;
      mat.uniforms.uAge.value = age;
    },
  };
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
