import * as THREE from 'three';
import { Model, type Good, type Look, type Stock } from './stock';
import { matrixOf, noise } from './util';

/** Food, drinks and fruit for the shops' shelves. Sizes are in meters. */
type V3 = THREE.Vector3Tuple;

const STEEL: Look = { color: '#8f93a3', top: '#e6e8f0', gloss: 0.9 };
const WHITE: Look = { color: '#f6f2ea', gloss: 0.3 };

/** Moves every corner of a shape, then works out its new surface. */
function shaped(geo: THREE.BufferGeometry, move: (p: THREE.Vector3) => void) {
  const pos = geo.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    move(p);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return geo;
}
/** Turns a round shape into one with soft corners. */
const squared = (geo: THREE.BufferGeometry, wide = 1, deep = 1) => shaped(geo, (p) => {
  const a = Math.atan2(p.z, p.x);
  const k = 1 / Math.pow(Math.cos(a) ** 6 + Math.sin(a) ** 6, 1 / 6);
  p.x *= k * wide;
  p.z *= k * deep;
});

function catalog(q: number) {
  const m = () => new Model(q);
  const fine = q > 0.7;

  const carton = (w: number, h: number, d: number) => {
    const c = m().put(new THREE.PlaneGeometry(w, h), { print: true, gloss: 0.28 }, [0, h / 2, d / 2]).put(new THREE.PlaneGeometry(w, h), { print: true, gloss: 0.28 }, [0, h / 2, -d / 2], [0, Math.PI, 0]);
    // The sides repeat a narrow slice of the front's background.
    for (const s of [-1, 1]) {
      const side = new THREE.PlaneGeometry(d, h);
      const uv = side.getAttribute('uv');
      for (let i = 0; i < 4; i++) uv.setX(i, 0.01 + uv.getX(i) * 0.05);
      c.put(side, { print: true, color: '#d8d2dc', gloss: 0.2 }, [(s * w) / 2, h / 2, 0], [0, (s * Math.PI) / 2, 0]);
    }
    const lid = new THREE.PlaneGeometry(w, d);
    const uv = lid.getAttribute('uv');
    for (let i = 0; i < 4; i++) uv.setY(i, 0.95 + uv.getY(i) * 0.04);
    return c.put(lid, { print: true, gloss: 0.2 }, [0, h, 0], [-Math.PI / 2, 0, 0]).grounded(h * 0.5, 0.72);
  };

  const bag = (w: number, h: number, d: number) => {
    const b = m();
    const [nx, ny] = [fine ? 6 : 4, fine ? 8 : 5];
    for (const s of [1, -1]) b.put(shaped(new THREE.PlaneGeometry(w, h, nx, ny), (p) => {
      const u = p.x / w + 0.5;
      const v = p.y / h + 0.5;
      const puff = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.55) * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.5);
      p.z = puff * d * 0.5 + puff * noise(p.x * 42, p.y * 26, s * 3) * 0.02;
      p.x *= 1 - 0.07 * Math.sin(Math.PI * v);
    }), { print: true, gloss: 0.62 }, [0, h / 2, 0], [0, s > 0 ? 0 : Math.PI, 0]);
    return b.grounded(h * 0.5, 0.7);
  };

  const bottle = (h: number, r: number, neck: number, label = true) => {
    const b = m().lathe([[0, 0.002], [r * 0.82, 0.002], [r, r * 0.3], [r, h * 0.54], [r * 0.93, h * 0.62], [neck * 1.25, h * 0.83], [neck, h * 0.88], [neck, h * 0.95]], 14, { dye: true, color: '#b8b0b8', top: '#ffffff', gloss: 0.95 });
    if (label) b.wrap(r * 1.02, r * 1.02, h * 0.2, h * 0.52, 14, { print: true, gloss: 0.4 });
    return b.lathe([[neck * 1.3, h * 0.93], [neck * 1.35, h * 0.985], [neck * 1.1, h], [0, h]], 10, { ...WHITE, print: false }).grounded(h * 0.5, 0.7);
  };
  const can = () => m().wrap(0.033, 0.033, 0.008, 0.112, 14, { print: true, gloss: 0.8 }).lathe([[0, 0], [0.026, 0], [0.033, 0.008]], 14, STEEL).lathe([[0.033, 0.112], [0.028, 0.121], [0.0265, 0.118], [0, 0.118]], 14, STEEL).grounded(0.06, 0.7);
  const tin = () => m().wrap(0.042, 0.042, 0.005, 0.108, 14, { print: true, gloss: 0.5 }).lathe([[0.0435, 0], [0.0435, 0.006]], 14, STEEL).lathe([[0.0435, 0.106], [0.0435, 0.112], [0.039, 0.112], [0.038, 0.108], [0, 0.108]], 14, STEEL).grounded(0.06, 0.7);
  const jar = (r: number, h: number, lid: string) => m().lathe([[0, 0], [r * 0.9, 0], [r, r * 0.25], [r, h * 0.76], [r * 0.82, h * 0.86], [r * 0.82, h * 0.9]], 14, { dye: true, color: '#c8c0c0', top: '#ffffff', gloss: 1 }).wrap(r * 1.02, r * 1.02, h * 0.2, h * 0.64, 14, { print: true, gloss: 0.3 }).lathe([[r * 0.9, h * 0.86], [r * 0.9, h * 0.99], [0, h]], 14, { color: lid, gloss: 0.7 }).grounded(h * 0.5, 0.72);
  /** A big juice jug with a handle. */
  const jug = () => {
    const j = m().put(squared(new THREE.LatheGeometry([[0, 0], [0.058, 0], [0.064, 0.02], [0.064, 0.17], [0.05, 0.215], [0.026, 0.245], [0.024, 0.262]].map(([r, y]) => new THREE.Vector2(r, y)), fine ? 20 : 12), 1.05, 0.9), { dye: true, color: '#c0b4b4', top: '#ffffff', gloss: 0.85 });
    j.put(new THREE.PlaneGeometry(0.1, 0.11), { print: true, gloss: 0.3 }, [0, 0.095, 0.0585]);
    j.rod([[0.03, 0.24, -0.01], [0.072, 0.228, -0.01], [0.078, 0.17, -0.01], [0.062, 0.13, -0.01]], 0.011, { dye: true, gloss: 0.8 }, 6);
    return j.lathe([[0.03, 0.255], [0.031, 0.284], [0, 0.287]], 12, { color: '#f4f0ea', gloss: 0.5 }).grounded(0.14, 0.72);
  };
  /** Oil, soap and other tall flat bottles. */
  const flask = () => {
    const f = m().put(squared(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.056, 0.012], [0.056, 0.15], [0.046, 0.19], [0.02, 0.205], [0.018, 0.222]].map(([r, y]) => new THREE.Vector2(r, y)), fine ? 18 : 12), 1, 0.62), { dye: true, color: '#c8bcc0', top: '#ffffff', gloss: 0.6 });
    return f.put(new THREE.PlaneGeometry(0.088, 0.105), { print: true, gloss: 0.35 }, [0, 0.084, 0.0362]).lathe([[0.022, 0.215], [0.022, 0.246], [0, 0.248]], 10, { color: '#2b2230', gloss: 0.5 }).grounded(0.12, 0.72);
  };
  const milk = () => {
    const c = carton(0.095, 0.17, 0.095);
    const roof = new THREE.BufferGeometry();
    const [a, h, t] = [0.0475, 0.17, 0.225];
    roof.setAttribute('position', new THREE.Float32BufferAttribute([-a, h, a, a, h, a, a, t, 0, -a, t, 0, a, h, -a, -a, h, -a, -a, t, 0, a, t, 0, a, h, a, a, h, -a, a, t, 0, -a, h, -a, -a, h, a, -a, t, 0], 3));
    roof.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 11, 12, 13]);
    roof.computeVertexNormals();
    return c.put(roof, { color: '#eef2fa', gloss: 0.3 }).box(0.095, 0.022, 0.006, { color: '#3f8ad0', gloss: 0.3 }, [0, 0.232, 0]);
  };
  /** An open box of bars, as they stand by a till. */
  const tray = () => {
    const t = m().box(0.2, 0.05, 0.13, { dye: true, gloss: 0.2 }, [0, 0.025, 0]).put(new THREE.PlaneGeometry(0.2, 0.1), { print: true, gloss: 0.3 }, [0, 0.105, -0.064], [-0.12, 0, 0]);
    t.put(new THREE.PlaneGeometry(0.19, 0.045), { print: true, gloss: 0.3 }, [0, 0.026, 0.0655]);
    for (let i = 0; i < 4; i++) t.put(new THREE.BoxGeometry(0.17, 0.012, 0.052), { print: true, gloss: 0.7 }, [(i % 2) * 0.008 - 0.004, 0.066 + i * 0.004, 0.042 - i * 0.03], [0.75, 0, 0]);
    return t.grounded(0.04, 0.7);
  };
  /** A shop jar full of sweets. */
  const sweets = () => m().lathe([[0, 0], [0.078, 0], [0.086, 0.015], [0.086, 0.16], [0.07, 0.185]], 18, { print: true, gloss: 1 }).lathe([[0.072, 0.18], [0.078, 0.186], [0.078, 0.2], [0.03, 0.214], [0.014, 0.218], [0.018, 0.234], [0, 0.24]], 16, { dye: true, gloss: 0.8 }).grounded(0.06, 0.75);

  // ---- Fruit and vegetables, each around its own middle ----
  const stem = (p: Model, y: number, leaf = false) => {
    p.put(new THREE.CylinderGeometry(0.0022, 0.002, 0.018, 3, 1, true), { color: '#5a3a1e' }, [0.002, y + 0.008, 0], [0, 0, -0.25]);
    if (leaf) p.put(new THREE.CircleGeometry(0.014, 5), { color: '#4f9a3a', gloss: 0.3 }, [0.013, y + 0.012, 0], [-1, 0.3, 0], [1, 0.5, 1]);
    return p;
  };
  const apple = () => stem(m().lathe([[0.0005, -0.033], [0.016, -0.037], [0.032, -0.024], [0.0405, 0.004], [0.034, 0.029], [0.018, 0.036], [0.006, 0.03], [0.0005, 0.024]], 16, { dye: true, cell: 'streaks', gloss: 0.3 }), 0.024, true);
  const orange = () => m().put(new THREE.SphereGeometry(0.041, q > 0.7 ? 12 : 8, q > 0.7 ? 9 : 6), { dye: true, cell: 'peel', gloss: 0.3 }, [0, 0, 0], [0, 0, 0], [1, 0.95, 1]).put(new THREE.CircleGeometry(0.006, 5), { color: '#5a7a2a' }, [0, 0.0395, 0], [-Math.PI / 2, 0, 0]);
  const lemon = () => m().lathe([[0.0005, -0.05], [0.007, -0.046], [0.018, -0.035], [0.03, -0.014], [0.031, 0.01], [0.02, 0.033], [0.007, 0.045], [0.0005, 0.049]], 11, { dye: true, cell: 'peel', gloss: 0.4 }, [0, 0, 0], [0, 0, 1.4]);
  const tomato = () => {
    const t = m().put(shaped(new THREE.SphereGeometry(0.04, q > 0.7 ? 14 : 9, q > 0.7 ? 8 : 6), (p) => { const a = Math.atan2(p.z, p.x); const k = 1 + 0.045 * Math.cos(a * 5); p.x *= k; p.z *= k; p.y *= 0.8; if (p.y > 0.02) p.y -= (1 - Math.hypot(p.x, p.z) / 0.04) * 0.01; }), { dye: true, gloss: 0.35 });
    return t.put(new THREE.ConeGeometry(0.015, 0.006, 5), { color: '#3f8a3a' }, [0, 0.026, 0], [Math.PI, 0, 0]);
  };
  const potato = () => m().put(shaped(new THREE.SphereGeometry(0.042, q > 0.7 ? 11 : 8, q > 0.7 ? 8 : 6), (p) => { const k = 1 + noise(p.x * 38, p.y * 38, p.z * 38) * 0.3; p.set(p.x * k * 1.35, p.y * k * 0.82, p.z * k); }), { dye: true, cell: 'peel', gloss: 0.04 });
  const pepper = () => m().put(shaped(new THREE.LatheGeometry([[0.0005, -0.05], [0.018, -0.052], [0.029, -0.034], [0.034, 0.006], [0.037, 0.03], [0.026, 0.044], [0.008, 0.036], [0.0005, 0.034]].map(([r, y]) => new THREE.Vector2(r, y)), fine ? 16 : 9), (p) => { const k = 1 + 0.12 * Math.cos(Math.atan2(p.z, p.x) * 4); p.x *= k; p.z *= k; }), { dye: true, gloss: 0.4 }).rod([[0, 0.032, 0], [0.002, 0.05, 0], [0.012, 0.06, 0]], 0.005, { color: '#4f8a2f', gloss: 0.3 });
  const bananas = () => {
    const b = m();
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.32;
      const out = (k: number, y: number): V3 => [Math.sin(a) * k, y, Math.cos(a) * k];
      b.rod([out(0.012, 0.05), out(0.045, 0.043), out(0.08, 0.016), out(0.095, -0.03), out(0.09, -0.062)], 0.0155, { color: '#e9b52e', top: '#ffdf4a', gloss: 0.3 }, 6, 7);
      b.put(new THREE.ConeGeometry(0.0155, 0.016, 6), { color: '#4a3416' }, out(0.088, -0.068), [Math.PI, 0, 0]);
    }
    return b.rod([[0, 0.046, 0], [0, 0.07, -0.01]], 0.014, { color: '#8a7a2a' }, 6);
  };
  const melon = () => m().put(new THREE.SphereGeometry(0.115, fine ? 20 : 12, fine ? 14 : 8), { cell: 'melon', gloss: 0.5 }, [0, 0, 0], [0, 0, 1.4], [1, 1.2, 1]);
  const pineapple = () => {
    const p = m().lathe([[0.0005, 0], [0.04, 0.002], [0.056, 0.03], [0.06, 0.08], [0.053, 0.135], [0.034, 0.16], [0.0005, 0.163]], 16, { cell: 'pineapple', gloss: 0.3 });
    for (let i = 0; i < 16; i++) {
      const lean = 0.12 + (i % 4) * 0.2;
      const a = i * 2.4;
      p.put(new THREE.ConeGeometry(0.012, 0.13 - (i % 4) * 0.012, 4).translate(0, 0.055, 0), { color: '#2f6a3a', top: '#7ab05a', gloss: 0.25 }, [Math.cos(a) * 0.01, 0.155, Math.sin(a) * 0.01], [Math.sin(a) * lean, 0, -Math.cos(a) * lean], [1, 1, 0.45]);
    }
    return p.grounded(0.05, 0.7);
  };
  const grapes = () => {
    const g = m();
    for (let i = 0; i < 17; i++) {
      const y = 0.035 - Math.floor(i / 5) * 0.021;
      const r = 0.033 - Math.floor(i / 5) * 0.006;
      g.put(new THREE.SphereGeometry(0.0155, fine ? 6 : 5, 4), { dye: true, gloss: 0.8 }, [Math.cos(i * 1.257 + y * 40) * r, y, Math.sin(i * 1.257 + y * 40) * r]);
    }
    return g.rod([[0, 0.03, 0], [0.004, 0.062, 0]], 0.003, { color: '#6a4a24' });
  };
  const lettuce = () => {
    const l = m();
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const open = 0.25 + i * 0.055;
      l.put(shaped(new THREE.SphereGeometry(0.07, fine ? 9 : 6, fine ? 6 : 4, 0, 2.5, 0.2, 1.7), (p) => { const k = 1 + Math.abs(noise(p.x * 60, p.y * 60, p.z * 60)) * 0.22; p.multiplyScalar(k); }), { color: '#c8e08a', top: i % 2 ? '#4f9a3a' : '#6ab04a', gloss: 0.12 }, [Math.cos(a) * 0.008, -0.01, Math.sin(a) * 0.008], [Math.sin(a) * open, a, Math.cos(a) * open]);
    }
    return l;
  };
  const carrots = () => {
    const c = m();
    for (let i = 0; i < 4; i++) c.lathe([[0.0005, -0.1], [0.006, -0.08], [0.013, -0.02], [0.0165, 0.035], [0.01, 0.043], [0.0005, 0.043]], 8, { color: '#e8681e', top: '#ff9a3a', gloss: 0.25 }, [(i - 1.5) * 0.027, (i % 2) * 0.012, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < (fine ? 7 : 4); i++) c.rod([[(i % 4 - 1.5) * 0.027, 0.004, -0.04], [(i % 4 - 1.5) * 0.03 + Math.sin(i * 3) * 0.012, 0.022, -0.085], [Math.sin(i * 5) * 0.045, 0.012, -0.12 - (i % 3) * 0.012]], 0.003, { color: '#4f9a3a' }, 4, 4);
    return c;
  };
  const cucumber = () => m().put(new THREE.CapsuleGeometry(0.019, 0.13, 3, q > 0.7 ? 9 : 6), { color: '#2f6a2a', top: '#5a9a3a', cell: 'peel', gloss: 0.5 }, [0, 0, 0], [Math.PI / 2, 0, 0.1]);
  const corn = () => {
    const c = m().lathe([[0.0005, -0.08], [0.018, -0.07], [0.023, -0.02], [0.021, 0.04], [0.011, 0.082], [0.0005, 0.09]], 10, { cell: 'corn', gloss: 0.5 }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) c.put(new THREE.SphereGeometry(0.03, 7, 6, 0, 2.2), { color: '#5a9a3a', top: '#a8c86a', gloss: 0.1 }, [s * 0.008, -0.004, 0.045], [-Math.PI / 2, 0, s * 1.2], [0.9, 2, 0.8]);
    return c;
  };

  // ---- Hot food and sweets ----
  const donut = () => m().put(new THREE.TorusGeometry(0.034, 0.019, fine ? 6 : 5, fine ? 14 : 10), { color: '#c8843a', top: '#e9b06a', gloss: 0.15 }, [0, 0.018, 0], [Math.PI / 2, 0, 0], [1, 1, 0.85]).put(new THREE.TorusGeometry(0.034, 0.0195, fine ? 6 : 5, fine ? 14 : 10), { dye: true, cell: 'sprinkles', gloss: 0.6 }, [0, 0.0235, 0], [Math.PI / 2, 0, 0], [1, 1, 0.66]);
  const burger = () => {
    const b = m().lathe([[0, 0], [0.05, 0], [0.056, 0.008], [0.054, 0.02], [0, 0.02]], 16, { color: '#c8843a', top: '#e9b46a', gloss: 0.15 });
    b.lathe([[0, 0.02], [0.057, 0.022], [0.059, 0.032], [0.056, 0.04], [0, 0.04]], 16, { color: '#4a2416', top: '#6a3820', gloss: 0.3 });
    b.box(0.098, 0.004, 0.098, { color: '#ffc23a', gloss: 0.5 }, [0, 0.042, 0], [0, 0.5, 0]);
    b.put(new THREE.CylinderGeometry(0.054, 0.054, 0.007, b.n(14)), { color: '#d8302f', gloss: 0.6 }, [0, 0.048, 0]);
    b.put(shaped(new THREE.RingGeometry(0.02, 0.066, fine ? 26 : 14, 1).rotateX(-Math.PI / 2), (p) => { p.y += Math.sin(Math.atan2(p.z, p.x) * 9) * 0.006 * (Math.hypot(p.x, p.z) > 0.04 ? 1 : 0); }), { color: '#6ab83a', gloss: 0.25 }, [0, 0.054, 0]);
    return b.lathe([[0.054, 0.056], [0.06, 0.064], [0.054, 0.084], [0.036, 0.1], [0.014, 0.107], [0.0005, 0.108]], 18, { cell: 'seeds', gloss: 0.35 });
  };
  const hotdog = () => {
    const h = m().put(new THREE.CapsuleGeometry(0.023, 0.1, 4, fine ? 10 : 7), { color: '#d08a3e', top: '#f0bc74', gloss: 0.15 }, [0, 0.02, 0], [0, 0, Math.PI / 2], [0.95, 1, 1.25]);
    h.put(new THREE.CapsuleGeometry(0.0125, 0.135, 4, fine ? 9 : 6), { color: '#a8321e', top: '#d8553a', gloss: 0.8 }, [0, 0.041, 0], [0, 0, Math.PI / 2]);
    return h.rod(Array.from({ length: 13 }, (_, i): V3 => [-0.066 + i * 0.011, 0.054, i % 2 ? 0.006 : -0.006]), 0.0026, { color: '#ffc81e', gloss: 0.7 }, 5, 26);
  };
  const sausage = () => m().put(new THREE.CapsuleGeometry(0.0135, 0.13, 4, 8), { color: '#8a2a1a', top: '#c84a30', gloss: 0.95 }, [0, 0.0135, 0], [0, 0, Math.PI / 2]);
  /** A few popped kernels. */
  const pop = () => {
    const p = m();
    for (const [x, y, z, r] of [[0, 0, 0, 0.013], [0.011, 0.005, 0.004, 0.01], [-0.009, 0.006, 0.006, 0.0105], [0.001, 0.009, -0.008, 0.009]]) p.put(new THREE.IcosahedronGeometry(r, 0), { color: y ? '#fff3cf' : '#f0c870', top: '#fffaf0', gloss: 0.05 }, [x, y, z]);
    return p;
  };
  const bucket = (k: number) => m().wrap(0.062 * k, 0.088 * k, 0, 0.19 * k, 22, { cell: 'bucket', gloss: 0.25 }).put(new THREE.TorusGeometry(0.0885 * k, 0.003, 5, fine ? 24 : 14), WHITE, [0, 0.19 * k, 0], [Math.PI / 2, 0, 0]).put(shaped(new THREE.CircleGeometry(0.087 * k, fine ? 18 : 10).rotateX(-Math.PI / 2), (p) => { if (Math.hypot(p.x, p.z) < 0.01) p.y = 0.03 * k; }), { cell: 'popcorn' }, [0, 0.182 * k, 0]).grounded(0.1 * k, 0.76);
  const soda = () => m().wrap(0.033, 0.044, 0, 0.145, 16, { cell: 'cup', gloss: 0.3 }).lathe([[0.047, 0.142], [0.047, 0.151], [0.042, 0.156], [0, 0.156]], 16, { color: '#ffffff', gloss: 0.8 }).rod([[0.01, 0.15, 0], [0.016, 0.215, 0], [0.034, 0.24, 0]], 0.0038, { color: '#ff5a4e', gloss: 0.4 }, 6).grounded(0.08, 0.76);
  const cups = (k: number, cell = 'cup') => {
    const c = m();
    for (let i = 0; i < k; i++) c.wrap(0.033, 0.044, i * 0.016, 0.145 + i * 0.016, 14, { cell, gloss: 0.3 });
    return c.lathe([[0.033, 0.145 + (k - 1) * 0.016], [0.0335, 0.145 + (k - 1) * 0.016 - 0.002]], 14, WHITE).put(new THREE.CircleGeometry(0.0438, c.n(14)), { color: '#8a7a78' }, [0, 0.1446 + (k - 1) * 0.016, 0], [-Math.PI / 2, 0, 0]);
  };
  const fries = () => {
    const f = m().put(new THREE.CylinderGeometry(0.042, 0.03, 0.09, fine ? 14 : 8, 1, true), { color: '#c81e2c', top: '#e8333f', gloss: 0.3 }, [0, 0.045, 0], [0, 0, 0], [1, 1, 0.6]);
    f.put(new THREE.CircleGeometry(0.016, 10), { color: '#ffd23a' }, [0, 0.05, 0.0235], [-0.08, 0, 0]);
    for (let i = 0; i < (fine ? 22 : 12); i++) f.box(0.0075, 0.075, 0.0075, { color: '#e9a93a', top: '#ffe08a', gloss: 0.1 }, [Math.cos(i * 2.4) * 0.03 * Math.sqrt((i % 9) / 9), 0.088 + (i % 5) * 0.006, Math.sin(i * 2.4) * 0.014], [Math.sin(i * 1.7) * 0.18, i, Math.cos(i * 2.3) * 0.22]);
    return f;
  };
  const cupcake = () => m().put(new THREE.CylinderGeometry(0.032, 0.024, 0.034, fine ? 20 : 10), { color: '#b8324a', top: '#f0e0d0', gloss: 0.1 }, [0, 0.017, 0]).lathe([[0.034, 0.033], [0.036, 0.042], [0.029, 0.049], [0.031, 0.055], [0.021, 0.063], [0.021, 0.068], [0.008, 0.077], [0.0005, 0.084]], 14, { dye: true, cell: 'sprinkles', gloss: 0.35 }).put(new THREE.SphereGeometry(0.0085, 6, 4), { color: '#d81e2e', gloss: 1 }, [0, 0.087, 0]);
  const pretzel = () => m().rod([[-0.012, -0.045, 0.003], [0.03, 0.005, 0.006], [0.048, 0.036, 0], [0.02, 0.05, 0], [0, 0.018, 0.002], [-0.02, 0.05, 0], [-0.048, 0.036, 0], [-0.03, 0.005, -0.004], [0.012, -0.045, -0.004]], 0.0085, { color: '#8a4a1e', top: '#c07a3a', gloss: 0.5 }, 7, 40);
  const cone = () => m().put(new THREE.ConeGeometry(0.026, 0.085, fine ? 12 : 7), { color: '#c8843a', top: '#e9b46a' }, [0, 0.0425, 0], [Math.PI, 0, 0]).lathe([[0.027, 0.083], [0.035, 0.094], [0.029, 0.106], [0.03, 0.112], [0.02, 0.124], [0.019, 0.129], [0.0005, 0.148]], 14, { dye: true, gloss: 0.4 });

  /** A plastic produce crate, open at the top. */
  const crate = (w = 0.56, h = 0.15, d = 0.4) => {
    const c = m();
    const skin: Look = { dye: true, color: '#c8c0c8', top: '#ffffff', gloss: 0.3 };
    c.box(w, 0.012, d, { dye: true, color: '#8a8490' }, [0, 0.006, 0]);
    for (const s of [-1, 1]) {
      for (const [y, t] of [[0.02, 0.04], [h * 0.56, 0.018], [h - 0.014, 0.028]]) c.box(w + (y > 0.1 ? 0.02 : 0), t, 0.014, skin, [0, y, (s * d) / 2]).box(0.014, t, d + (y > 0.1 ? 0.02 : 0), skin, [(s * w) / 2, y, 0]);
      const [nx, nz] = fine ? [11, 8] : [5, 4];
      for (let i = 0; i <= nx; i++) c.box(0.014, h - 0.02, 0.009, skin, [(i / nx - 0.5) * w, h / 2, (s * d) / 2]);
      for (let i = 1; i < nz; i++) c.box(0.009, h - 0.02, 0.014, skin, [(s * w) / 2, h / 2, (i / nz - 0.5) * d]);
    }
    return c;
  };
  return {
    cereal: carton(0.19, 0.28, 0.07), box: carton(0.13, 0.055, 0.09), bag: bag(0.175, 0.24, 0.095), pouch: bag(0.13, 0.15, 0.06),
    bottle: bottle(0.235, 0.0335, 0.0125), big: bottle(0.31, 0.05, 0.016), can: can(), tin: tin(), jar: jar(0.04, 0.115, '#d8302f'), jug: jug(), flask: flask(), milk: milk(), tray: tray(), sweets: sweets(),
    apple: apple(), orange: orange(), lemon: lemon(), tomato: tomato(), potato: potato(), pepper: pepper(), bananas: bananas(), melon: melon(), pineapple: pineapple(), grapes: grapes(), lettuce: lettuce(), carrots: carrots(), cucumber: cucumber(), corn: corn(),
    donut: donut(), burger: burger(), hotdog: hotdog(), sausage: sausage(), pop: pop(), bucket: bucket(1), tub: bucket(0.72), soda: soda(), cups: cups(7), stack: cups(5, 'bucket'), fries: fries(), cupcake: cupcake(), pretzel: pretzel(), cone: cone(),
    crate: crate(),
  };
}
export type Goods = ReturnType<typeof catalog>;
let made: Goods | undefined;
let rough: Goods | undefined;
export const goods = (full: boolean) => (made ??= catalog(full ? 0.72 : 0.55));

const SODA = ['#c8182e', '#4a1a14', '#2fa84a', '#ff8a1e', '#6a2fb0', '#2f7ae0', '#c8eaf5', '#d8842a'];
/** What stands on which kind of shelf. */
export function assortment(g: Goods) {
  rough ??= catalog(0.58);
  const far = rough;
  const both = (k: keyof Goods) => ({ model: g[k], rough: far[k] });
  const six = [0, 1, 2, 3, 4, 5];
  return {
    cereal: six.map((i): Good => ({ ...both('cereal'), w: 0.19, d: 0.07, cell: `cereal${i}`, n: 2 })),
    crisps: six.map((i): Good => ({ ...both('bag'), w: 0.17, d: 0.1, cell: `crisps${i}`, n: 2 })),
    pouches: [3, 0, 5, 2, 4, 1].map((i): Good => ({ ...both('pouch'), w: 0.13, d: 0.07, cell: `crisps${i}`, n: 2 })),
    sodas: [0, 3, 2, 4, 5, 1, 7, 6].map((i): Good => ({ ...both('bottle'), w: 0.072, d: 0.075, cell: `wrap${i}`, color: SODA[i], n: 4 })),
    bigs: [1, 6, 3, 2, 7, 4, 0, 5].map((i): Good => ({ ...both('big'), w: 0.106, d: 0.11, cell: `wrap${i}`, color: SODA[i], n: 2 })),
    cans: [2, 0, 5, 3, 1, 4].map((i): Good => ({ ...both('can'), w: 0.068, d: 0.07, cell: `wrap${i}`, n: 4 })),
    tins: six.map((i): Good => ({ ...both('tin'), w: 0.088, d: 0.09, cell: `tin${i}`, n: 3 })),
    jars: six.map((i): Good => ({ ...both('jar'), w: 0.084, d: 0.085, cell: `jar${i}`, color: ['#8a1438', '#c8321e', '#6a9a3a', '#e9952a', '#a8682e', '#e9b81e'][i], n: 3 })),
    jugs: ['#ff9a1e', '#a8d83a', '#d83a8a', '#ffd23a', '#e2382f'].map((color): Good => ({ ...both('jug'), w: 0.15, d: 0.125, cell: 'pack0', color, n: 2 })),
    oil: ['#e9b52e', '#b92f33', '#2f6a8a'].map((color): Good => ({ ...both('flask'), w: 0.118, d: 0.078, cell: 'pack1', color, n: 3 })),
    soap: [['pack2', '#3f7ae0'], ['pack5', '#2fb07a'], ['pack2', '#ff7ab0'], ['pack5', '#ffc83a']].map(([cell, color]): Good => ({ ...both('flask'), w: 0.118, d: 0.078, cell, color, n: 2 })),
    milk: [{ ...both('milk'), w: 0.1, d: 0.1, cell: 'pack3', n: 5 } as Good],
    coffee: [{ ...both('pouch'), w: 0.13, d: 0.08, cell: 'pack4', n: 3, scale: 1.1 } as Good],
    bars: [0, 5, 2, 3, 6, 1, 4, 7].map((i): Good => ({ ...both('tray'), w: 0.205, d: 0.135, cell: `bar${i}`, color: ['#3a1d8a', '#8a4a24', '#4ab03a', '#f0b03a', '#1fa890', '#d8283e', '#ff9ac8', '#f07a2a'][i], n: 1 })),
    boxes: [4, 2, 6, 0, 3, 5, 7, 1].map((i): Good => ({ ...both('box'), w: 0.13, d: 0.09, cell: `bar${i}`, n: 2 })),
    sweets: ['gumballs', 'jellies', 'swirls'].map((cell, i): Good => ({ ...both('sweets'), w: 0.18, d: 0.18, cell, color: ['#d8302f', '#3fb5ae', '#ffc066'][i], n: 1 })),
  };
}

/** What a crate can hold, and what it is filled with. */
const PRODUCE: Record<string, [model: keyof Goods, size: number, colors: string[], lie?: boolean]> = {
  redApples: ['apple', 0.079, ['#d8202a', '#c81a30', '#e2402e']], greenApples: ['apple', 0.079, ['#9acb3a', '#8abf34', '#b0d84a']], oranges: ['orange', 0.08, ['#ff8a14', '#ff9a24', '#f57e10']],
  lemons: ['lemon', 0.078, ['#ffdc2e', '#f7cf24']], limes: ['lemon', 0.074, ['#6fae2e', '#5c9a2a']], tomatoes: ['tomato', 0.078, ['#e0281e', '#d82018', '#ee4428']], potatoes: ['potato', 0.088, ['#c89a5e', '#b98a50', '#d8ac70']],
  redPeppers: ['pepper', 0.084, ['#d8141c', '#e62a1e']], mixedPeppers: ['pepper', 0.084, ['#ffc81e', '#2f9a34', '#e2281e']], grapes: ['grapes', 0.1, ['#5a2470', '#6c2f86', '#9ac04a']],
  lettuce: ['lettuce', 0.14, ['#ffffff']], carrots: ['carrots', 0.12, ['#ffffff'], true], cucumbers: ['cucumber', 0.062, ['#ffffff'], true], corn: ['corn', 0.066, ['#ffffff'], true], bananas: ['bananas', 0.145, ['#ffffff'], true],
};
export type Produce = keyof typeof PRODUCE;
/** A crate filled to the brim, with a price card on its front. */
export function fillCrate(stock: Stock, g: Goods, what: string, color: string, at: V3, turn: V3, scale = 1, card = true) {
  const here = matrixOf({ at, turn, scale });
  stock.add(g.crate, { color }, here);
  const [model, size, colors, lie] = PRODUCE[what];
  stock.heap(g[model], rough?.[model], size, 0.54, 0.38, colors, here.clone().multiply(matrixOf({ at: [0, size > 0.09 ? 0.055 : 0.045, 0] })), size < 0.07 ? 3 : 2, lie);
  if (card) stock.add(new Model(1).put(new THREE.PlaneGeometry(0.13, 0.058), { cell: 'crateTag', gloss: 0.1 }), { at: [0, 0.075, 0.214] }, here);
}
