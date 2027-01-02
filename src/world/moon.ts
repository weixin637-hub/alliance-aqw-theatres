import * as THREE from 'three';
import moonUrl from '../assets/moon.webp';

/** Half the moon's width, as an angle. */
const SIZE = 0.04;
const AWAY = 690;
/** The fisher is drawn in units of 370 to one moon radius, sitting at this spot. */
const UNIT = 370;
const SEAT = { x: 165, y: 333 };
/** Where that is on the moon, in moon radii from its middle. */
const PLACE = { x: 0.2, y: -0.727 };
const at = (x: number, y: number): [number, number] => [PLACE.x + (x - SEAT.x) / UNIT, PLACE.y - (y - SEAT.y) / UNIT];

const SHOULDER = at(150, 236);
const HAND = at(238, 258);
const TIP = at(457, 85);
/** The line is drawn in this many pieces, so that it can bend a little. */
const PIECES = 12;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What moves how. */
const Part = { Still: 0, NearWing: 1, FarWing: 2, Rod: 3, Line: 4, Star: 5, Moon: 6 } as const;

/**
 * A crescent moon, and somebody small with wings who sits on it, fishing for stars. All of it
 * is one picture cut into parts, and one thing to draw.
 */
export function makeMoon(dir: THREE.Vector3, clouds: { glsl: string; uniforms: Record<string, THREE.IUniform> }) {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  /** Corners run top left, top right, bottom right, bottom left. The last number is the part. */
  const quad = (corners: [number, number, number][], box?: [x: number, y: number, w: number, h: number]) => {
    const n = pos.length / 3;
    for (const c of corners) pos.push(...c);
    if (box) {
      const [x, y, w, h] = box;
      for (const [a, b] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) uv.push(a / 1024, 1 - b / 512);
    } else for (let i = 0; i < 4; i++) uv.push(-1, 0);
    index.push(n, n + 2, n + 1, n, n + 3, n + 2);
  };
  /** A part of the fisher: its place in the drawing, and in the picture. */
  const piece = (part: number, left: number, top: number, [x, y, w, h]: [number, number, number, number], place = at) =>
    quad([[...place(left, top), part], [...place(left + w, top), part], [...place(left + w, top + h), part], [...place(left, top + h), part]], [x + 512, y, w, h]);
  const R = 1.04;
  quad([[-R, R, Part.Moon], [R, R, Part.Moon], [R, -R, Part.Moon], [-R, -R, Part.Moon]], [0, 0, 512, 512]);
  // The far wing is the near one in shadow, turned a little forward.
  const turn = THREE.MathUtils.degToRad(14);
  piece(Part.FarWing, -58, 8, [0, 256, 222, 250], (x, y) => {
    const [dx, dy] = [x + 18 - 150, y - 6 - 236];
    return at(150 + dx * Math.cos(turn) - dy * Math.sin(turn), 236 + dx * Math.sin(turn) + dy * Math.cos(turn));
  });
  // For the line, Y is the share of the way down.
  const thin = 0.013;
  for (let i = 0; i < PIECES; i++) quad([[-thin, i / PIECES, Part.Line], [thin, i / PIECES, Part.Line], [thin, (i + 1) / PIECES, Part.Line], [-thin, (i + 1) / PIECES, Part.Line]]);
  piece(Part.Rod, 206, 72, [232, 262, 262, 214]);
  piece(Part.Still, 112, 108, [0, 0, 172, 236]);
  piece(Part.NearWing, -58, 8, [176, 0, 222, 250]);
  const s = 0.16;
  quad([[-s, s, Part.Star], [s, s, Part.Star], [s, -s, Part.Star], [-s, -s, Part.Star]], [952, 0, 64, 64]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const vec = ([x, y]: [number, number]) => `vec2(${x.toFixed(4)}, ${y.toFixed(4)})`;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { ...clouds.uniforms, uMoon: { value: dir }, uMap: { value: null }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform vec3 uMoon;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vDir;
      varying vec3 vLight;
      varying float vFade;
      vec2 swing(vec2 p, vec2 about, float a) {
        vec2 d = p - about;
        return about + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a));
      }
      void main() {
        vec2 p = position.xy;
        float part = position.z;
        float dip = 0.022 * sin(uTime * 0.9) + 0.012 * sin(uTime * 2.3);
        vec2 tip = swing(${vec(TIP)}, ${vec(HAND)}, dip);
        vec3 side = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0)));
        vec3 above = cross(side, uMoon);
        // Wings open and close slowly, the far one a moment later.
        if (part == 1.0) p = swing(p, ${vec(SHOULDER)}, 0.1 * sin(uTime * 1.3));
        else if (part == 2.0) p = swing(p, ${vec(SHOULDER)}, 0.1 * sin(uTime * 1.3 - 0.5));
        else if (part == 3.0) p = swing(p, ${vec(HAND)}, dip);
        vec3 d = uMoon + (side * p.x + above * p.y) * ${SIZE.toFixed(4)};
        vFade = 1.0;
        if (part == 4.0 || part == 5.0) {
          // The line hangs straight down from the rod and into the desert, behind the far rocks.
          // The star is let down along it and drawn up again.
          float way = part == 4.0 ? p.y : 0.52 - 0.38 * cos(uTime * 0.12566);
          vec3 top = normalize(uMoon + (side * tip.x + above * tip.y) * ${SIZE.toFixed(4)});
          vec3 foot = normalize(vec3(top.x, -0.04, top.z));
          float bend = sin(way * 3.1416) * (0.0022 * sin(uTime * 0.6) + 0.0012 * sin(uTime * 1.5 + way * 5.0));
          d = normalize(mix(top, foot, way)) + side * bend;
          if (part == 4.0) {
            d += side * p.x * ${SIZE.toFixed(4)};
            vFade = mix(0.8, 0.45, way);
          } else {
            vec2 q = swing(p, vec2(0.0), 0.2 * sin(uTime * 0.75));
            d += (side * q.x + above * q.y) * ${SIZE.toFixed(4)};
          }
        }
        vLight = part == 5.0 ? vec3(1.15 + 0.25 * sin(uTime * 2.1)) : part == 6.0 ? vec3(1.22, 1.13, 0.98) : part == 3.0 ? vec3(1.9) : vec3(1.0);
        vUv = uv;
        vDir = d;
        gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(d * ${AWAY.toFixed(1)}, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vDir;
      varying vec3 vLight;
      varying float vFade;
      uniform sampler2D uMap;
      ${clouds.glsl}
      void main() {
        vec4 c = texture2D(uMap, max(vUv, 0.0), -0.5);
        // The fishing line has no place in the picture.
        if (vUv.x < -0.5) c = vec4(0.85, 0.82, 0.95, vFade);
        gl_FragColor = vec4(c.rgb * vLight, c.a * (1.0 - cloudBand(normalize(vDir)) * 0.6));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const moon = new THREE.Mesh(geo, mat);
  moon.frustumCulled = false;
  moon.renderOrder = -7;
  // It appears once its picture is here.
  moon.visible = false;
  new THREE.TextureLoader().load(moonUrl, (map) => {
    map.colorSpace = THREE.SRGBColorSpace;
    mat.uniforms.uMap.value = map;
    moon.visible = true;
  });
  return { moon, tick: (clock: number) => (mat.uniforms.uTime.value = calm ? 0 : clock % 10_000) };
}
