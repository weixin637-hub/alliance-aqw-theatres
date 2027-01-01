import * as THREE from 'three';
import { rng } from './util';

/** Half the width of the mapped square, in meters; it covers everywhere people can walk. */
const REACH = 60;
/** Heights from this far below 0, over this range, fit in the map. */
const LOW = 2;
const RANGE = 24;
/** Only things on this layer are seen from above. */
const RAINED_ON = 3;

/**
 * Looks straight down on the finished world once and keeps the height of the first thing
 * a drop would hit at every spot: sand, car roofs, tables, shades and buildings. Rain can
 * then land on all of them, and never indoors, without any work while people visit.
 */
function heightMap(renderer: THREE.WebGLRenderer, scene: THREE.Scene, size: number) {
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.Material;
    // Sky, light beams, glows and shadows are not solid. Car windows are.
    if (m instanceof THREE.ShaderMaterial || m.blending !== THREE.NormalBlending || (m.transparent && !(m instanceof THREE.MeshStandardMaterial))) return;
    o.layers.enable(RAINED_ON);
  });
  const target = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const eye = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 1, 80);
  eye.position.set(0, 70, 0);
  eye.up.set(0, 0, -1);
  eye.lookAt(0, 0, 0);
  eye.layers.set(RAINED_ON);
  // The height is split over two color channels, which every graphics chip can store.
  const measure = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    blending: THREE.NoBlending,
    vertexShader: /* glsl */ `
      varying float vH;
      void main() {
        vec4 w = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        w = modelMatrix * w;
        vH = w.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying float vH;
      void main() {
        float h = clamp((vH + ${LOW.toFixed(1)}) / ${RANGE.toFixed(1)}, 0.0, 0.9999) * 255.0;
        gl_FragColor = vec4(floor(h) / 255.0, fract(h), 0.0, 1.0);
      }`,
  });
  // The shadows must wait for the whole world, not just this part of it.
  const shadows = renderer.shadowMap.needsUpdate;
  renderer.shadowMap.needsUpdate = false;
  const before = renderer.getRenderTarget();
  scene.overrideMaterial = measure;
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, eye);
  renderer.setRenderTarget(before);
  scene.overrideMaterial = null;
  renderer.shadowMap.needsUpdate = shadows;
  measure.dispose();
  return target.texture;
}

/** Tiny rings and a few hopping droplets where the rain lands near the visitor. The graphics chip does it all. */
export function makeSplashes(renderer: THREE.WebGLRenderer, scene: THREE.Scene, full: boolean) {
  const size = full ? 2048 : 1024;
  const rand = rng(77);
  const count = full ? 900 : 360;
  const geo = new THREE.InstancedBufferGeometry();
  // Two squares for each splash: one lies flat for the ring, and one stands up for the droplets.
  const square = [-1, -1, 1, -1, 1, 1, -1, 1];
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1].flatMap((k) => [0, 1, 2, 3].flatMap((i) => [square[i * 2], square[i * 2 + 1], k])), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, rand), 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // Adds light for the ring and takes a little away inside it, as wet ground does.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    uniforms: { uHeight: { value: heightMap(renderer, scene, size) }, uTime: { value: 0 }, uTint: { value: new THREE.Color('#d9d0f2') } },
    defines: { SIZE: size.toFixed(1), REACH: REACH.toFixed(1) },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform sampler2D uHeight;
      uniform float uTime;
      varying vec2 vUv;
      varying float vAge, vA, vKind, vSeed;
      float cell(ivec2 c) {
        vec4 t = texelFetch(uHeight, clamp(c, ivec2(0), ivec2(int(SIZE) - 1)), 0);
        return (t.r * 255.0 + t.g) / 255.0 * ${RANGE.toFixed(1)} - ${LOW.toFixed(1)};
      }
      float heightAt(vec2 p) {
        vec2 c = vec2(0.5 + p.x / (2.0 * REACH), 0.5 - p.y / (2.0 * REACH)) * SIZE - 0.5;
        ivec2 i = ivec2(floor(c));
        vec2 f = fract(c);
        return mix(mix(cell(i), cell(i + ivec2(1, 0)), f.x), mix(cell(i + ivec2(0, 1)), cell(i + ivec2(1, 1)), f.x), f.y);
      }
      void main() {
        const float R = 11.0;
        // Each splash lives for a moment, then starts again at a new spot.
        float t = uTime / (0.42 + seed.w * 0.25) + seed.z * 9.0;
        vAge = fract(t);
        float turn = mod(floor(t), 512.0);
        vec2 spot = fract(sin(vec2(dot(seed.xy, vec2(127.1, 311.7)), dot(seed.yx, vec2(269.5, 183.3))) + turn * vec2(1.713, 2.391)) * 437.585);
        vec2 p = mod(spot * 2.0 * R - cameraPosition.xz, 2.0 * R) - R + cameraPosition.xz;
        float h = heightAt(p);
        const float e = 0.1;
        float hx0 = heightAt(p - vec2(e, 0.0)), hx1 = heightAt(p + vec2(e, 0.0));
        float hz0 = heightAt(p - vec2(0.0, e)), hz1 = heightAt(p + vec2(0.0, e));
        vec3 n = normalize(vec3(hx0 - hx1, 2.0 * e, hz0 - hz1));
        // Not on edges and thin things, nor where a drop would just run off.
        float flatness = max(max(abs(hx0 + hx1 - 2.0 * h), abs(hz0 + hz1 - 2.0 * h)), abs(hx0 + hx1 - hz0 - hz1) * 0.5);
        float big = seed.w * seed.w;
        float wide = 0.045 + big * 0.06;
        vec3 at = vec3(p.x, h, p.y);
        float d = distance(at, cameraPosition);
        vA = (1.0 - smoothstep(7.5, 10.5, d)) * smoothstep(0.5, 1.0, d) * step(0.78, n.y) * step(flatness, 0.03);
        vKind = position.z;
        vUv = position.xy;
        vSeed = seed.x * 6.283;
        if (vKind < 0.5) {
          vec3 side = normalize(cross(n, vec3(0.0, 0.0, 1.0)));
          at += n * 0.012 + (side * vUv.x + cross(side, n) * vUv.y) * wide;
        } else {
          vec3 side = normalize(vec3(at.z - cameraPosition.z, 0.0, cameraPosition.x - at.x));
          at += side * vUv.x * wide * 0.8 + vec3(0.0, (vUv.y + 1.0) * wide * 0.75, 0.0);
        }
        gl_Position = vA < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vAge, vA, vKind, vSeed;
      uniform vec3 uTint;
      void main() {
        float light = 0.0;
        float dark = 0.0;
        if (vKind < 0.5) {
          float d = length(vUv);
          float a = atan(vUv.y, vUv.x + 0.00001);
          // A ring that spreads quickly at first, brighter on one side as light catches it.
          float r = mix(0.12, 0.86, sqrt(vAge)) * (1.0 + 0.016 * sin(a * 3.0 + vSeed) + 0.01 * sin(a * 7.0 - vSeed * 3.0));
          float soft = fwidth(d);
          float w = max(0.075, soft * 0.8);
          float rim = 1.0 - smoothstep(0.0, w, abs(d - r));
          float inner = 1.0 - smoothstep(0.0, w, abs(d - r * 0.7));
          float fade = (1.0 - vAge) * (1.0 - vAge * 0.4);
          light = (rim * (0.7 + 0.3 * sin(a + vSeed * 2.0)) + inner * 0.4 * smoothstep(0.2, 0.45, vAge)) * fade * mix(1.0, 0.075 / w, 0.45);
          dark = (1.0 - smoothstep(r - w, r, d)) * fade * 0.24;
        } else {
          // A few fine droplets hop up and are gone before the ring has spread.
          float t = vAge * 3.2;
          if (t < 1.0) for (int i = 0; i < 5; i++) {
            float k = float(i);
            vec2 away = fract(sin(vec2(k * 12.99 + vSeed * 7.1, k * 78.23 + vSeed * 3.7)) * 437.58);
            vec2 c = vec2((away.x * 2.0 - 1.0) * (0.12 + 0.85 * t), -0.97 + (0.7 + away.y * 1.1) * 4.0 * t * (1.0 - t));
            // Stretched a little the way it flies.
            vec2 q = (vUv - c) * vec2(1.0, 0.62);
            light += (1.0 - smoothstep(0.015, 0.05 + fwidth(vUv.x) * 0.8, length(q))) * (1.0 - t * 0.5) * 0.8;
          }
        }
        gl_FragColor = vec4(uTint * light * vA * 0.5, dark * vA);
        #include <colorspace_fragment>
      }`,
  });
  const splashes = new THREE.Mesh(geo, mat);
  splashes.frustumCulled = false;
  splashes.renderOrder = 4;
  return { splashes, tick: (t: number) => (mat.uniforms.uTime.value = t) };
}
