import * as THREE from 'three';
import type { Labels } from './labels';
import type { Lamp } from './room';
import { lerp, matrixOf, rng, type Placement } from './util';

type V3 = THREE.Vector3Tuple;
/** How a shape looks. `print` takes the item's own label, and `dye` its own color. */
export interface Look { color?: string; top?: string; gloss?: number; cell?: string; print?: boolean; dye?: boolean }
/** Marks the meshes of small goods, which are left out from far away. */
export const STOCK = 'stock';
interface Piece { pos: Float32Array; nor: Float32Array; uv: Float32Array; col: Float32Array; idx: number[]; look: Look }

/** One thing on sale, built once and then placed as often as needed. Its foot is at 0. */
export class Model {
  readonly pieces: Piece[] = [];
  /** `q` from 0 to 1 sets how finely curves are divided. */
  constructor(readonly q: number) {}
  n(sides: number, least = 5) {
    return Math.max(least, Math.round(sides * this.q));
  }
  put(geo: THREE.BufferGeometry, look: Look, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: number | V3 = 1) {
    geo.applyMatrix4(matrixOf({ at, turn, scale }));
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    const low = new THREE.Color(look.color ?? '#ffffff');
    const high = new THREE.Color(look.top ?? look.color ?? '#ffffff');
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox!;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) c.copy(low).lerp(high, (pos.getY(i) - min.y) / Math.max(1e-4, max.y - min.y)).toArray(col, i * 3);
    this.pieces.push({
      pos: Float32Array.from(pos.array), nor: Float32Array.from(nor.array), col, look,
      uv: uv ? Float32Array.from(uv.array) : new Float32Array(pos.count * 2).fill(0.5),
      idx: geo.index ? Array.from(geo.index.array) : Array.from({ length: pos.count }, (_, i) => i),
    });
    return this;
  }
  box(w: number, h: number, d: number, look: Look, at: V3, turn?: V3) {
    return this.put(new THREE.BoxGeometry(w, h, d), look, at, turn);
  }
  /** A shape turned on a lathe, from [radius, height] pairs. */
  lathe(points: [number, number][], sides: number, look: Look, at?: V3, turn?: V3, scale?: number | V3) {
    return this.put(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), this.n(sides)), look, at, turn, scale);
  }
  /** A label wrapped around, with its middle at the front. */
  wrap(r0: number, r1: number, y0: number, y1: number, sides: number, look: Look, at: V3 = [0, 0, 0]) {
    return this.put(new THREE.CylinderGeometry(r1, r0, y1 - y0, this.n(sides), 1, true), look, [at[0], at[1] + (y0 + y1) / 2, at[2]], [0, Math.PI, 0]);
  }
  rod(points: V3[], r: number, look: Look, sides = 5, steps = points.length * 3) {
    const v = points.map((p) => new THREE.Vector3(...p));
    const path = v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v, false, 'centripetal');
    return this.put(new THREE.TubeGeometry(path, v.length === 2 ? 1 : this.n(steps, v.length), r, this.n(sides, 4)), look);
  }
  /** Things stand in each other's shade near the shelf: darker at the foot, up to height `h`. */
  grounded(h: number, dark = 0.62) {
    for (const p of this.pieces) for (let i = 0; i < p.col.length; i += 3) {
      const k = lerp(dark, 1, Math.min(1, Math.max(0, p.pos[i + 1] / h)));
      for (let j = 0; j < 3; j++) p.col[i + j] *= k;
    }
    return this;
  }
}

export interface Item { at?: V3; turn?: V3; scale?: number | V3; cell?: string; color?: string; shade?: number }
/** A product with the room it needs on a shelf. */
export interface Good { model: Model; /** A simpler one for the rows behind. */ rough?: Model; w: number; d: number; cell?: string; color?: string; /** How many stand side by side. */ n?: number; scale?: number }

/** Everything on sale in one room, joined into a single shape with the room's lamps worked in. */
export class Stock {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly idx: number[] = [];
  private readonly lamps: { at: THREE.Vector3; color: THREE.Color; power: number }[];
  private readonly base: THREE.Color;
  readonly rand = rng(1960);
  constructor(private readonly sheet: Labels, lamps: Lamp[], ambient: string, readonly full: boolean) {
    this.lamps = lamps.map((l) => ({ at: new THREE.Vector3(...l.at), color: new THREE.Color(l.color), power: l.power }));
    this.base = new THREE.Color(ambient);
  }
  add(model: Model, item: Item = {}, within?: THREE.Matrix4) {
    const m = matrixOf(item as Placement);
    if (within) m.premultiply(within);
    const turn = new THREE.Matrix3().getNormalMatrix(m);
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const dye = new THREE.Color(item.color ?? '#ffffff');
    for (const q of model.pieces) {
      const cell = this.sheet.cell((q.look.print ? item.cell : undefined) ?? q.look.cell ?? 'white');
      const start = this.pos.length / 3;
      const k = item.shade ?? 1;
      const [dr, dg, db] = q.look.dye ? [dye.r * k, dye.g * k, dye.b * k] : [k, k, k];
      for (let i = 0; i < q.pos.length; i += 3) {
        p.set(q.pos[i], q.pos[i + 1], q.pos[i + 2]).applyMatrix4(m);
        n.set(q.nor[i], q.nor[i + 1], q.nor[i + 2]).applyMatrix3(turn).normalize();
        let { r, g, b } = this.base;
        for (const l of this.lamps) {
          const x = l.at.x - p.x;
          const y = l.at.y - p.y;
          const z = l.at.z - p.z;
          const d2 = x * x + y * y + z * z;
          const light = (l.power * (Math.max(0, (x * n.x + y * n.y + z * n.z) / Math.sqrt(d2 + 1e-6)) * 0.85 + 0.15)) / (1 + d2 * 0.32);
          r += l.color.r * light;
          g += l.color.g * light;
          b += l.color.b * light;
        }
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(n.x, n.y, n.z);
        this.col.push(q.col[i] * r * dr, q.col[i + 1] * g * dg, q.col[i + 2] * b * db, q.look.gloss ?? 0.1);
        const t = (i / 3) * 2;
        this.uv.push(cell.u + Math.min(1, Math.max(0, q.uv[t])) * cell.w, cell.v + Math.min(1, Math.max(0, q.uv[t + 1])) * cell.h);
      }
      for (const i of q.idx) this.idx.push(start + i);
    }
  }
  /** A flat printed card, facing +Z before turning. `glow` above 1 makes it shine. */
  card(w: number, h: number, cell: string, p: Placement, glow = 1) {
    this.add(new Model(1).put(new THREE.PlaneGeometry(w, h), { print: true, gloss: 0.15 }), { ...p, cell, shade: glow });
  }
  /** Fills a shelf from left to right. `at` is the middle of its front edge, and `turn` the way it faces. */
  shelf(at: V3, turn: number, length: number, goods: Good[], deep = 2, bright = 1, loose = 0.05) {
    const here = matrixOf({ at, turn: [0, turn, 0] });
    let x = -length / 2;
    for (let k = 0; ; k++) {
      const g = goods[k % goods.length];
      const s = g.scale ?? 1;
      for (let i = 0; i < (g.n ?? 2); i++) {
        if (x + g.w * s > length / 2 + 0.001) return;
        for (let r = 0; r < (this.full ? deep : 1); r++) {
          // Now and then somebody has just bought one.
          if (r === 0 && deep > 1 && this.full && this.rand() < 0.05) continue;
          this.add(r ? (g.rough ?? g.model) : g.model, { at: [x + (g.w * s) / 2, 0, -0.02 - g.d * s * (r + 0.5) - r * 0.012], turn: [0, (this.rand() - 0.5) * loose * 2, 0], scale: s, cell: g.cell, color: g.color, shade: (r ? 0.6 : 1) * bright }, here);
        }
        x += g.w * s + 0.012;
      }
      x += 0.01;
    }
  }
  /** Heaps round things in a space `w` by `d`, higher in the middle. */
  heap(model: Model, rough: Model | undefined, size: number, w: number, d: number, colors: string[], within: THREE.Matrix4, layers = 2, lie = false) {
    const across = Math.max(1, Math.floor(w / size));
    const back = Math.max(1, Math.floor(d / size));
    for (let l = 0; l < layers; l++) {
      const nx = Math.max(1, across - l);
      const nz = Math.max(1, back - l);
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        if (l && this.rand() < 0.22) continue;
        const x = (i - (nx - 1) / 2) * (w / across) + (this.rand() - 0.5) * size * 0.14;
        const z = (k - (nz - 1) / 2) * (d / back) + (this.rand() - 0.5) * size * 0.14;
        // Only the ones on top are seen up close.
        this.add(l < layers - 1 && rough ? rough : model, {
          at: [x, size * 0.45 + l * size * 0.66 + (this.rand() - 0.5) * size * 0.16, z],
          turn: lie ? [(this.rand() - 0.5) * 0.3, (this.rand() - 0.5) * 0.7, (this.rand() - 0.5) * 0.3] : [(this.rand() - 0.5) * 1.5, this.rand() * 6.28, (this.rand() - 0.5) * 1.5],
          scale: 0.92 + this.rand() * 0.16,
          color: colors[Math.floor(this.rand() * colors.length)],
          shade: l === layers - 1 ? 1 : 0.78,
        }, within);
      }
    }
  }
  done(material: THREE.Material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setIndex(this.idx);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = STOCK;
    return mesh;
  }
}

let shared: THREE.MeshBasicMaterial | undefined;
/** Light comes worked into the colors; only the shine on glass, foil and fruit is calculated live. */
export function stockMaterial(sheet: Labels) {
  if (shared) return shared;
  shared = new THREE.MeshBasicMaterial({ map: sheet.texture, vertexColors: true, side: THREE.DoubleSide });
  shared.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFace;\nvarying vec3 vSpot;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFace = mat3(modelMatrix) * normal;\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFace;\nvarying vec3 vSpot;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 eye = normalize(cameraPosition - vSpot);
        vec3 face = normalize(vFace);
        face *= sign(dot(face, eye) + 1e-5);
        vec3 back = reflect(-eye, face);
        // The ceiling lamps as one soft strip, and the bright windows lower down.
        float shine = smoothstep(0.9, 0.995, back.y) * 0.34 + smoothstep(0.93, 0.995, dot(back, normalize(vec3(-0.75, 0.45, 0.5)))) * 0.3 + pow(1.0 - max(dot(face, eye), 0.0), 4.0) * 0.1;
        outgoingLight += vec3(1.0, 0.9, 0.76) * shine * vColor.a;
        #include <opaque_fragment>`);
  };
  return shared;
}
