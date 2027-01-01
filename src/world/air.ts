import * as THREE from 'three';
import type { Block } from './room';
import { rng } from './util';

/** Light rain. The graphics chip moves every drop, so the main program does nothing. */
export function makeRain(count: number, roofs: Block[]) {
  const rand = rng(12);
  const seed: number[] = [];
  const end: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = [rand(), rand(), rand(), rand()];
    seed.push(...s, ...s);
    end.push(0, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 6), 3));
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
  geo.setAttribute('end', new THREE.Float32BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    defines: { ROOFS: roofs.length },
    uniforms: {
      uRoof: { value: roofs.map((r) => new THREE.Vector4(r.x, r.z, r.hx, r.hz)) },
      uTurn: { value: roofs.map((r) => new THREE.Vector2(Math.cos(r.turn), Math.sin(r.turn))) },
      uTime: { value: 0 }, uTint: { value: new THREE.Color('#b9b4e6') },
    },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      attribute float end;
      uniform float uTime;
      uniform vec4 uRoof[ROOFS];
      uniform vec2 uTurn[ROOFS];
      varying float vA;
      void main() {
        float R = 22.0;
        float H = 17.0;
        vec3 p;
        p.y = mod(seed.y * H - uTime * (11.0 + seed.w * 4.0), H);
        p.x = mod(seed.x * R * 2.0 - cameraPosition.x + p.y * 0.07, R * 2.0) - R + cameraPosition.x;
        p.z = mod(seed.z * R * 2.0 - cameraPosition.z, R * 2.0) - R + cameraPosition.z;
        p.y += max(cameraPosition.y - 8.0, 0.0);
        float d = distance(p.xz, cameraPosition.xz);
        p.y += end * (0.35 + seed.w * 0.3);
        p.x += end * 0.03;
        vA = smoothstep(1.2, 5.0, d) * (1.0 - smoothstep(13.0, 22.0, d)) * (0.5 + seed.w * 0.5) * (1.0 - end * 0.8);
        // No rain under a roof.
        for (int i = 0; i < ROOFS; i++) {
          vec2 q = p.xz - uRoof[i].xy;
          q = abs(vec2(q.x * uTurn[i].x - q.y * uTurn[i].y, q.x * uTurn[i].y + q.y * uTurn[i].x));
          if (q.x < uRoof[i].z && q.y < uRoof[i].w && p.y < 5.0) vA = 0.0;
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      uniform vec3 uTint;
      void main() {
        gl_FragColor = vec4(uTint * vA * 0.26, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const rain = new THREE.LineSegments(geo, mat);
  rain.frustumCulled = false;
  rain.renderOrder = 6;
  return { rain, tick: (t: number) => (mat.uniforms.uTime.value = t) };
}

/** A soft round glow, used where the light version has no bloom. */
export function halo(size: number, color: string, strength: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, 'rgba(255,255,255,1)');
  f.addColorStop(0.25, 'rgba(255,255,255,.42)');
  f.addColorStop(0.6, 'rgba(255,255,255,.09)');
  f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, opacity: strength, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size);
  return s;
}
