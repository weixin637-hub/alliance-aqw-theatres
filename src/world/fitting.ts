import * as THREE from 'three';
import { polished } from './hifi';
import { acrylic, mirrorArt } from './mirror-art';
import { frame, rounded, type Lamp } from './room';
import { grained } from './grains';
import { merge, paint, place } from './util';

/**
 * Where people try things on: a tall mirror in a frame of pink and violet acrylic, and a round
 * stage of inlaid wood in a fluted metal ring, polished like the speakers beside Sunny.
 */
type V3 = THREE.Vector3Tuple;
const BRASS = '#e9a94a';
const STEEL = '#f2e9df';
const W = 1.56;
const H = 2.16;
const ROUND = 0.16;
const EDGE = 0.15;

interface Place { wall: number; x: number; z: number; floor: number; lift: number; high: number }
interface Room { x: number; z: number; y0: number; y1: number }

/** Within this many meters the mirror shows what is really in front of it, people included. */
const LIVE = 10;
/** How finely the mirror is drawn, from fast graphics chips to slow ones: its size, its smoothness, and in every how many frames. */
const EFFORT = [{ size: [760, 1052], samples: 4, every: 1 }, { size: [560, 776], samples: 4, every: 2 }, { size: [420, 582], samples: 2, every: 3 }] as const;

/**
 * The glass. From close by it shows `uNow`, the room as drawn for this very moment. From
 * farther away it shows the room as it was photographed once from where the mirror hangs, a
 * little out of focus, and works out which part of it every eye would see.
 */
function glass(room: Room, at: THREE.Vector3) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uNow: { value: null }, uLive: { value: 0 }, uRoom: { value: null }, uFrom: { value: new THREE.Vector3() }, uTurn: { value: new THREE.Matrix3() }, uLow: { value: new THREE.Vector3(-room.x, room.y0, -room.z).sub(at) }, uHigh: { value: new THREE.Vector3(room.x, room.y1, room.z).sub(at) } },
    vertexShader: /* glsl */ `
      varying vec3 vAt, vFace;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vFace = mat3(modelMatrix) * normal;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vAt = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vAt, vFace;
      varying vec2 vUv;
      uniform samplerCube uRoom;
      uniform sampler2D uNow;
      uniform float uLive;
      uniform vec3 uFrom, uLow, uHigh;
      uniform mat3 uTurn;
      void main() {
        vec3 eye = normalize(vAt - cameraPosition);
        vec3 back = reflect(eye, normalize(vFace));
        // Where that line of sight meets the walls, measured from where the picture was taken.
        vec3 d = uTurn * back;
        vec3 p = uTurn * (vAt - uFrom);
        vec3 far = (mix(uLow, uHigh, step(0.0, d)) - p) / (d + vec3(equal(d, vec3(0.0))) * 1e-5);
        vec3 hit = p + d * min(min(far.x, far.y), far.z);
        vec3 look = transpose(uTurn) * hit;
        vec3 col = textureCube(uRoom, look, 1.6).rgb * 0.6 + textureCube(uRoom, look, 3.6).rgb * 0.34;
        col = mix(col, texture2D(uNow, vec2(1.0 - vUv.x, vUv.y)).rgb * 0.94, uLive);
        // Silvered glass is cool, and takes on a little of its pink frame.
        float edge = min(min(vUv.x, 1.0 - vUv.x) * ${W.toFixed(2)}, min(vUv.y, 1.0 - vUv.y) * ${H.toFixed(2)});
        col = mix(col, vec3(0.56, 0.5, 0.74), (0.2 + 0.1 * vUv.y) * (1.0 - uLive * 0.72));
        col += vec3(0.95, 0.3, 0.72) * 0.16 * exp(-edge * 16.0);
        // Two soft streaks, and the ground edge that catches the lamps.
        float s = vUv.x * 0.9 - vUv.y * 0.42 + dot(eye, vec3(0.25, 0.1, 0.3));
        col += vec3(0.1 - 0.06 * uLive) * (smoothstep(0.2, 0.24, s) * (1.0 - smoothstep(0.36, 0.4, s)) + 0.7 * smoothstep(0.44, 0.46, s) * (1.0 - smoothstep(0.49, 0.51, s)));
        col += vec3(1.0, 0.92, 0.96) * 0.3 * smoothstep(0.034, 0.03, edge) * smoothstep(0.016, 0.024, edge);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return mat;
}

export function makeFitting({ wall, x: sx, z: sz, floor, lift, high }: Place, room: Room, full: boolean) {
  const group = new THREE.Group();
  const lamps: THREE.BufferGeometry[] = [];
  const light: Lamp[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const n = (sides: number) => Math.max(10, Math.round(sides * (full ? 1 : 0.55)));
  /** On the wall: to the right of the middle as someone sees it, up, and out into the room. */
  const on = (x: number, y: number, out: number): V3 => [wall + out, high + y, sz - x];
  const facing: V3 = [0, Math.PI / 2, 0];
  const turned = (points: [number, number][], sides: number) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n(sides));
  const knob = (points: [number, number][], sides: number, color: string, p: V3) => metal.push(place(paint(turned(points, sides).rotateX(Math.PI / 2), color), { at: p, turn: facing }));

  // ---- The mirror ----
  const pane = new THREE.ShapeGeometry(rounded(new THREE.Shape(), W, H, ROUND), 12);
  const flat = (geo: THREE.BufferGeometry) => {
    const p = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
    return geo;
  };
  const from = new THREE.Vector3(...on(0, 0, 0.35));
  const silver = glass(room, from);
  const face = new THREE.Mesh(place(flat(pane), { at: on(0, 0, 0.05), turn: facing }), silver);
  const art = new THREE.Mesh(place(new THREE.PlaneGeometry(W - 0.06, H - 0.06), { at: on(0, 0, 0.054), turn: facing }), new THREE.MeshBasicMaterial({ map: mirrorArt(W - 0.06, H - 0.06, full), color: '#e6dde2', transparent: true, depthWrite: false }));
  // The frame: a thick rounded band, and a thinner one of brass that holds the glass.
  const band = frame(W - 0.02, H - 0.02, EDGE, 0.07, ROUND, '#ffffff', 0.035);
  const q = band.getAttribute('position');
  const uv = new Float32Array(q.count * 2);
  for (let i = 0; i < q.count; i++) uv.set([(q.getX(i) + q.getZ(i)) / 2 + 0.5, q.getY(i) / 2.6 + 0.5], i * 2);
  band.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const gloss = polished();
  gloss.map = acrylic(full);
  const edge = new THREE.Mesh(place(band, { at: on(0, 0, 0.075), turn: facing }), gloss);
  metal.push(place(frame(W - 0.05, H - 0.05, 0.022, 0.03, ROUND - 0.02, BRASS, 0.008), { at: on(0, 0, 0.1), turn: facing }));
  metal.push(place(frame(W + EDGE * 2 - 0.02, H + EDGE * 2 - 0.02, 0.018, 0.05, ROUND + EDGE, BRASS, 0.01), { at: on(0, 0, 0.05), turn: facing }));
  // A thread of pink light between the brass and the acrylic.
  const thread = rounded(new THREE.Path(), W + 0.045, H + 0.045, ROUND + 0.02).getSpacedPoints(n(120)).map((p) => new THREE.Vector3(p.x, p.y, 0));
  lamps.push(place(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(thread, true), n(160), 0.007, 6, true), '#ff6fc8', 1.35), { at: on(0, 0, 0.118), turn: facing }));
  // Bulbs in brass cups down both sides, and star bolts in the corners.
  const mid = W / 2 + EDGE / 2 - 0.01;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const p = on(s * mid, -0.84 + i * 0.24, 0.128);
      knob([[0.03, 0], [0.047, 0.004], [0.05, 0.016], [0.043, 0.02], [0.034, 0.01]], 24, BRASS, p);
      lamps.push(place(paint(new THREE.SphereGeometry(0.034, 12, 9), '#ffe2b4', 1.65), { at: [p[0] + 0.028, p[1], p[2]] }));
    }
    for (const t of [-1, 1]) {
      const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin(i * 0.6283) * (i % 2 ? 0.019 : 0.043), Math.cos(i * 0.6283) * (i % 2 ? 0.019 : 0.043))));
      metal.push(place(paint(new THREE.ExtrudeGeometry(star, { depth: 0.01, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 1 }), STEEL), { at: on(s * (mid - 0.035), t * (H / 2 + EDGE / 2 - 0.045), 0.128), turn: [0, Math.PI / 2, 0] }));
    }
  }

  // ---- The stage ----
  const top = floor + lift;
  const R = 0.95;
  // A fluted ring like the folds of the speakers: it swells at the foot and is drawn in below the rim.
  const ring = turned([[1.05, 0], [1.06, 0.012], [1.045, 0.026], [1.0, 0.036], [0.975, 0.055], [0.972, 0.078], [0.985, 0.1], [1.004, 0.108], [1.01, 0.122], [1.0, 0.136], [0.972, 0.143], [0.945, 0.1415]], 288);
  const r = ring.getAttribute('position');
  const shade = new Float32Array(r.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < r.count; i++) {
    const [x, y, z] = [r.getX(i), r.getY(i), r.getZ(i)];
    const inBand = Math.max(0, 1 - ((y - 0.068) / 0.034) ** 2);
    const fold = Math.cos(Math.atan2(z, x) * 44) * 0.5 + 0.5;
    const k = 1 - inBand * 0.03 * (1 - fold);
    r.setXYZ(i, x * k, y * (lift / 0.14), z * k);
    // Bronze rims, and brighter steel between them with shade in its folds.
    c.set('#c98a4c').lerp(new THREE.Color('#d8c6ba'), Math.min(1, inBand * 1.6)).multiplyScalar(1 - inBand * 0.5 * (1 - fold)).toArray(shade, i * 3);
  }
  ring.computeVertexNormals();
  ring.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  metal.push(place(ring, { at: [sx, floor, sz] }));
  const bulbs = 22;
  for (let i = 0; i < bulbs; i++) {
    const a = ((i + 0.5) / bulbs) * Math.PI * 2;
    const out: V3 = [sx + Math.cos(a) * 0.984, floor + lift * 0.47, sz + Math.sin(a) * 0.984];
    metal.push(place(paint(turned([[0.02, 0], [0.033, 0.003], [0.035, 0.016], [0.028, 0.02], [0.02, 0.008]], 18).rotateX(Math.PI / 2), BRASS), { at: out, turn: [0, Math.PI / 2 - a, 0] }));
    lamps.push(place(paint(new THREE.SphereGeometry(0.0235, 10, 7), '#ffd79a', 1.6), { at: [out[0] + Math.cos(a) * 0.016, out[1], out[2] + Math.sin(a) * 0.016] }));
  }

  // Its floor: planks laid like a sunburst around a star, in four kinds of wood, with brass let in between.
  const pos: number[] = [];
  const col: number[] = [];
  const grain: number[] = [];
  const inlay: THREE.BufferGeometry[] = [];
  const tone = new THREE.Color();
  /** A piece of wood with its grain along the line from `a` to `b`; `points` go round it. */
  const veneer = (points: [number, number][], color: string, along: number, seed: number) => {
    const [dx, dz] = [Math.cos(along), Math.sin(along)];
    const middle = points.reduce((m, p) => [m[0] + p[0] / points.length, m[1] + p[1] / points.length], [0, 0]);
    const steps = full ? 4 : 2;
    // Divided towards its middle, so that the lamps can light it unevenly.
    for (let i = 0; i < points.length; i++) {
      const [a, b] = [points[i], points[(i + 1) % points.length]];
      for (let k = 0; k < steps; k++) {
        const mix = (p: number[], t: number) => [middle[0] + (p[0] - middle[0]) * t, middle[1] + (p[1] - middle[1]) * t];
        const [a0, a1, b0, b1] = [mix(a, k / steps), mix(a, (k + 1) / steps), mix(b, k / steps), mix(b, (k + 1) / steps)];
        for (const p of k ? [a0, b0, a1, b0, b1, a1] : [a0, b1, a1]) {
          pos.push(sx + p[0], top + 0.003, sz + p[1]);
          tone.set(color).toArray(col, col.length);
          grain.push((p[0] * dx + p[1] * dz) / 2.4 + seed * 0.37, (-p[0] * dz + p[1] * dx) / 1.2 + seed * 0.61);
        }
      }
    }
  };
  const arc = (r0: number, r1: number, a0: number, a1: number, cuts = 4): [number, number][] => [
    ...Array.from({ length: cuts + 1 }, (_, i): [number, number] => { const a = a0 + ((a1 - a0) * i) / cuts; return [Math.cos(a) * r1, Math.sin(a) * r1]; }),
    ...Array.from({ length: cuts + 1 }, (_, i): [number, number] => { const a = a1 - ((a1 - a0) * i) / cuts; return [Math.cos(a) * r0, Math.sin(a) * r0]; }),
  ];
  const WOODS = ['#d08a56', '#a8623e', '#e0a468', '#8a4a30'];
  const T = Math.PI * 2;
  for (let i = 0; i < 24; i++) {
    const [a, b] = [(i / 24) * T, ((i + 1) / 24) * T];
    veneer(arc(0.585, 0.83, a, b), WOODS[[0, 1, 2, 1][i % 4]], (a + b) / 2, i);
  }
  for (let i = 0; i < 16; i++) { const [a, b] = [(i / 16) * T, ((i + 1) / 16) * T]; veneer(arc(0.845, R, a, b, 5), i % 2 ? '#7a3e2a' : '#8c4a32', (a + b) / 2 + Math.PI / 2, i + 40); }
  // The star: ten facets, light and dark in turn, so that it seems to stand up.
  const tip = (i: number, big = 0.55, small = 0.235): [number, number] => { const a = (i / 10) * T; const rr = i % 2 ? small : big; return [Math.cos(a) * rr, Math.sin(a) * rr]; };
  for (let i = 0; i < 10; i++) {
    veneer([[0, 0], tip(i), tip(i + 1)], i % 2 ? '#f0c084' : '#b8703f', ((i + (i % 2 ? 1 : 0)) / 10) * T, i + 60);
    if (i % 2) veneer([tip(i), tip(i - 1), ...arc(0.57, 0.57, ((i - 1) / 10) * T, ((i + 1) / 10) * T, 8).slice(0, 9), tip(i + 1)], '#6a3222', (i / 10) * T, i + 80);
  }
  const wood = new THREE.BufferGeometry();
  wood.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wood.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: pos.length }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  wood.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const strip = (a: [number, number], b: [number, number], wide: number) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    inlay.push(place(paint(new THREE.BoxGeometry(long, 0.004, wide), BRASS), { at: [sx + (a[0] + b[0]) / 2, top + 0.0035, sz + (a[1] + b[1]) / 2], turn: [0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0] }));
  };
  for (const [r0, r1] of [[0.57, 0.585], [0.83, 0.845]]) inlay.push(place(paint(new THREE.RingGeometry(r0, r1, n(84)), BRASS), { at: [sx, top + 0.0056, sz], turn: [-Math.PI / 2, 0, 0] }));
  for (let i = 0; i < 10; i++) strip(tip(i), tip(i + 1), 0.009);
  for (let i = 0; i < 24; i += 2) { const a = (i / 24) * T; strip([Math.cos(a) * 0.585, Math.sin(a) * 0.585], [Math.cos(a) * 0.83, Math.sin(a) * 0.83], 0.005); }
  metal.push(...inlay, place(paint(turned([[0.062, 0], [0.06, 0.005], [0.05, 0.007], [0, 0.008]], 30), BRASS), { at: [sx, top + 0.002, sz] }));
  light.push({ at: [sx, floor + 0.6, sz + 0.3], color: '#ffc98a', power: 0.25 }, { at: [wall + 0.9, 2.2, sz], color: '#ffe0b4', power: 0.7 }, { at: [wall + 0.6, 1.4, sz], color: '#ff9ad8', power: 0.16 });

  let now: THREE.WebGLRenderTarget | undefined;
  let effort = full ? 0 : 1;
  const inner = new THREE.PerspectiveCamera();
  inner.matrixAutoUpdate = true;
  group.add(face, art, edge, new THREE.Mesh(merge(metal), polished()));
  return {
    group, lamps, light,
    /** To be lit with the rest of the room; then `lay` puts the grain on it. */
    wood,
    lay(lit: THREE.BufferGeometry) {
      lit.setAttribute('uv', new THREE.Float32BufferAttribute(grain, 2));
      return new THREE.Mesh(lit, grained('wood', full));
    },
    /** How clearly the mirror has to show this moment to someone at `eye`: 0 when they are behind it, far away, or looking elsewhere. */
    near(camera: THREE.Camera) {
      const world = face.matrixWorld;
      const [middle, out] = [new THREE.Vector3(...on(0, 0, 0.05)).applyMatrix4(world), new THREE.Vector3(1, 0, 0).transformDirection(world)];
      const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld).sub(middle);
      const sight = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const seen = eye.dot(out) > 0.06 && sight.intersectsSphere(new THREE.Sphere(middle, Math.hypot(W, H) / 2));
      const live = seen ? Math.min(1, Math.max(0, (LIVE - eye.length()) / 1.5)) : 0;
      silver.uniforms.uLive.value = now ? live : 0;
      return live;
    },
    /** In every how many frames it is worth drawing, and whether far things are left out. */
    get every() {
      return EFFORT[effort].every;
    },
    get modest() {
      return effort > 0;
    },
    /** Asks less of a slow graphics chip. False when it can't ask for any less. */
    ease() {
      if (effort >= EFFORT.length - 1) return false;
      effort++;
      now?.dispose();
      now = undefined;
      return true;
    },
    /**
     * Draws the room as the mirror sees it. The camera stands as far behind the glass as the
     * visitor stands before it, and looks out through the glass as through a window.
     */
    draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
      if (!now) {
        const { size, samples } = EFFORT[effort];
        now = new THREE.WebGLRenderTarget(size[0], size[1], { type: THREE.HalfFloatType, samples: full ? samples : 0 });
        silver.uniforms.uNow.value = now.texture;
      }
      const world = face.matrixWorld;
      const [middle, out] = [new THREE.Vector3(...on(0, 0, 0.05)).applyMatrix4(world), new THREE.Vector3(1, 0, 0).transformDirection(world)];
      const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
      const before = eye.clone().sub(middle).dot(out);
      inner.position.copy(eye).addScaledVector(out, -2 * before);
      inner.lookAt(inner.position.clone().add(out));
      inner.updateMatrixWorld();
      const right = new THREE.Vector3(1, 0, 0).transformDirection(inner.matrixWorld);
      const from = middle.sub(inner.position);
      const [x, y] = [from.dot(right), from.y];
      // The glass itself is the near side of what is drawn, so nothing behind the wall gets in the way.
      inner.projectionMatrix.makePerspective(x - W / 2, x + W / 2, y + H / 2, y - H / 2, before, 1200);
      inner.projectionMatrixInverse.copy(inner.projectionMatrix).invert();
      face.visible = art.visible = false;
      const target = renderer.getRenderTarget();
      renderer.setRenderTarget(now);
      renderer.clear();
      renderer.render(scene, inner);
      renderer.setRenderTarget(target);
      face.visible = art.visible = true;
    },
    /** Takes the picture that the mirror shows from far away, once the whole world is in place. */
    reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
      const target = new THREE.WebGLCubeRenderTarget(full ? 256 : 128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      const camera = new THREE.CubeCamera(0.05, 300, target);
      face.updateWorldMatrix(true, false);
      const world = face.matrixWorld;
      camera.position.copy(from).applyMatrix4(world);
      camera.updateMatrixWorld();
      face.visible = art.visible = false;
      camera.update(renderer, scene);
      face.visible = art.visible = true;
      silver.uniforms.uRoom.value = target.texture;
      silver.uniforms.uFrom.value.copy(camera.position);
      silver.uniforms.uTurn.value.setFromMatrix4(world).transpose();
    },
  };
}
