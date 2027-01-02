import * as THREE from 'three';
import { rng } from './util';

/** Somewhere that steams, smokes or bubbles. */
export interface Vapor { at: THREE.Vector3Tuple; wide: number; high: number; count: number; size: number; bubble?: boolean }

/** Soft puffs that rise and fade, and soap bubbles that wobble upwards. All of them are one thing to draw, and the graphics chip moves them. */
export function makeVapor(list: Vapor[], full: boolean) {
  const rand = rng(212);
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(base.index);
  geo.setAttribute('position', base.getAttribute('position'));
  const spot: number[] = [];
  const how: number[] = [];
  for (const v of list) for (let i = 0; i < Math.ceil(v.count * (full ? 1 : 0.5)); i++) {
    spot.push(v.at[0] + (rand() - 0.5) * v.wide, v.at[1], v.at[2] + (rand() - 0.5) * v.wide, v.high * (0.7 + rand() * 0.6));
    how.push(rand(), v.size * (0.7 + rand() * 0.6), v.bubble ? 1 : 0, 0.22 + rand() * 0.16);
  }
  geo.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spot), 4));
  geo.setAttribute('how', new THREE.InstancedBufferAttribute(new Float32Array(how), 4));
  geo.instanceCount = spot.length / 4;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 spot, how;
      uniform float uTime;
      varying vec2 vUv;
      varying float vA, vBubble;
      void main() {
        float age = fract(uTime * how.w + how.x);
        vBubble = how.z;
        vUv = position.xy * 2.0;
        vec3 p = spot.xyz;
        p.y += spot.w * age;
        float turn = how.x * 40.0 + uTime * (0.8 + how.x);
        p.x += sin(turn + age * 4.0) * 0.05 * (0.3 + age);
        p.z += cos(turn * 0.8 + age * 3.0) * 0.04 * (0.3 + age);
        float size = how.y * mix(0.45 + age * 1.5, smoothstep(0.0, 0.15, age), vBubble);
        vA = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(mix(0.35, 0.88, vBubble), mix(1.0, 0.92, vBubble), age));
        vec4 v = modelViewMatrix * vec4(p, 1.0);
        v.xy += position.xy * size;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vA, vBubble;
      void main() {
        float d = length(vUv);
        float puff = (1.0 - smoothstep(0.0, 1.0, d)) * 0.2;
        float ring = smoothstep(0.7, 0.92, d) * (1.0 - smoothstep(0.94, 1.0, d)) * 0.7 + (1.0 - smoothstep(0.0, 0.2, length(vUv - vec2(-0.4, 0.42)))) * 0.9 + (1.0 - step(0.94, d)) * 0.08;
        vec3 c = mix(vec3(0.92, 0.9, 0.96), vec3(0.8, 0.93, 1.0), vBubble);
        gl_FragColor = vec4(c, mix(puff, ring, vBubble) * vA);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, tick: (time: number) => (mat.uniforms.uTime.value = time % 1000) };
}
