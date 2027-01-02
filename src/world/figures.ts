import files from 'virtual:avatars';
import * as THREE from 'three';
import { MAX_PEOPLE } from '../../shared/protocol.ts';
import type { Piece } from './looks';

/**
 * Draws detailed, moving characters for a whole crowd cheaply. Every movement
 * was worked out ahead of time and sits in a picture that the graphics card
 * reads, so the processor only says where each person stands and which moment
 * of which move to show. Files come from scripts/avatars.
 */
export interface Move { at: number; count: number; seconds: number; stride?: number }
interface Rig { bones: number; rows: number; moves: Record<'idle' | 'walk' | 'jog', Move> & { run?: Move; sit: Move; chat?: Move; hello?: Move; work?: Move }; tall: number; /** Height while sitting, where it isn't the usual share. */ seated?: number; data: Span }
type Span = [at: number, length: number];
interface Part { count: number; p: Span; n: Span; u: Span; j: Span; w: Span; levels: Span[] }
interface Head { reach: number; fps: number; rigs: Record<string, Rig>; parts: Record<string, Part>; pics: Record<string, Span> }
interface Pack { head: Head; data: ArrayBuffer; start: number; poses: Record<string, THREE.DataTexture>; pics: Map<string, THREE.Texture> }

/** How long a download may stand still before it is started again, in milliseconds. */
const PATIENCE = [8000, 15_000, 30_000, 60_000];
/**
 * Fetches a file, and asks again when nothing arrives for a while. Right after an update the
 * first visitor's request can hang for a long time while the file is brought closer.
 */
async function download(url: string) {
  for (let tries = 0; ; tries++) {
    const stop = new AbortController();
    let timer = 0;
    const wait = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => stop.abort(), PATIENCE[tries]);
    };
    wait();
    try {
      const reply = await fetch(url, { signal: stop.signal });
      if (!reply.ok || !reply.body) throw new Error(`${reply.status}`);
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      const reader = reply.body.getReader();
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        chunks.push(part.value);
        wait();
      }
      return new Blob(chunks);
    } catch (error) {
      if (tries >= PATIENCE.length - 1) throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Everyone in the room, plus Sunny, the trial figure in the dressing room, the ice cream man and four cooks. */
const MOST = MAX_PEOPLE + 7;

interface Batch { mesh: THREE.InstancedMesh; move: THREE.InstancedBufferAttribute; n: number }

export class Figures {
  readonly group = new THREE.Group();
  private readonly packs = new Map<string, Pack>();
  private readonly loading = new Map<string, Promise<void>>();
  private readonly batches = new Map<string, Batch>();
  private readonly materials = new Map<string, THREE.Material>();
  private readonly color = new THREE.Color();

  constructor(private readonly full: boolean) {}

  /** Fetches a character file once. Until it arrives, its people are simply not drawn. */
  load(name: string) {
    let job = this.loading.get(name);
    if (!job) {
      job = this.fetch(name).catch((error) => {
        console.warn(`Characters not loaded: ${name}`, error);
        // Try again the next time someone needs it.
        setTimeout(() => this.loading.delete(name), 10_000);
      });
      this.loading.set(name, job);
    }
    return job;
  }
  private async fetch(name: string) {
    const packed = await download(files[name]);
    const data = await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const size = new DataView(data).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as Head;
    const pack: Pack = { head, data, start: 4 + size, poses: {}, pics: new Map() };
    for (const [rig, r] of Object.entries(head.rigs)) {
      const map = new THREE.DataTexture(new Uint16Array(data, pack.start + r.data[0], r.data[1]), r.bones * 3, r.rows, THREE.RGBAFormat, THREE.HalfFloatType);
      map.needsUpdate = true;
      pack.poses[rig] = map;
    }
    this.packs.set(name, pack);
  }
  rig(pack: string, rig: string) {
    return this.packs.get(pack)?.head.rigs[rig];
  }
  /** Starts a new frame. */
  clear() {
    for (const b of this.batches.values()) b.n = 0;
  }
  /** Adds one piece of one person. `level` 0 is the finest. */
  put(piece: Piece, rigPack: string, rig: string, level: number, at: THREE.Matrix4, a: number, b: number, mix: number, indoors: boolean) {
    const pack = this.packs.get(piece.pack);
    if (!pack || !this.packs.has(rigPack)) return void this.load(pack ? rigPack : piece.pack);
    const id = `${piece.part} ${piece.pic} ${level}`;
    let batch = this.batches.get(id);
    if (!batch) this.batches.set(id, (batch = this.make(pack, piece, this.packs.get(rigPack)!.poses[rig], rig, level)));
    if (batch.n >= MOST) return;
    batch.mesh.setMatrixAt(batch.n, at);
    batch.mesh.setColorAt(batch.n, this.color.set(piece.tint ?? '#fff'));
    batch.move.setXYZW(batch.n++, a, b, mix, indoors ? 1 : 0);
  }
  /** Sends this frame's people to the graphics card. */
  finish() {
    for (const { mesh, move, n } of this.batches.values()) {
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) continue;
      mesh.instanceMatrix.needsUpdate = move.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  private make(pack: Pack, piece: Piece, poses: THREE.Texture, rig: string, level: number): Batch {
    const part = pack.head.parts[piece.part];
    const view = <T>(Kind: new (b: ArrayBuffer, at: number, n: number) => T, [at, n]: Span) => new Kind(pack.data, pack.start + at, n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(view(Int16Array, part.p), 4, true));
    geo.setAttribute('normal', new THREE.BufferAttribute(view(Int8Array, part.n), 4, true));
    geo.setAttribute('uv', new THREE.BufferAttribute(view(Uint16Array, part.u), 2, true));
    geo.setAttribute('joint', new THREE.BufferAttribute(view(Uint8Array, part.j), 4));
    geo.setAttribute('weight', new THREE.BufferAttribute(view(Uint8Array, part.w), 4, true));
    geo.setIndex(new THREE.BufferAttribute(view(Uint16Array, part.levels[level]), 1));
    const move = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('move', move);
    const mesh = new THREE.InstancedMesh(geo, this.material(pack, piece, poses, rig), MOST);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return { mesh, move, n: 0 };
  }

  private material(pack: Pack, piece: Piece, poses: THREE.Texture, rig: string) {
    const id = `${rig} ${piece.pic} ${piece.part.endsWith('_brows')} ${piece.light}`;
    let mat = this.materials.get(id) as THREE.MeshStandardMaterial | undefined;
    if (mat) return mat;
    const pic = (name: string | undefined, color = false) => (name ? this.picture(pack, name, color) : null);
    const metal = this.full ? pic(piece.metal) : null;
    mat = new THREE.MeshStandardMaterial({
      map: pic(piece.pic, true),
      normalMap: this.full ? pic(piece.bumps) : null,
      roughnessMap: metal,
      metalnessMap: metal,
      metalness: metal ? 1 : 0,
      roughness: metal ? 1 : (piece.rough ?? 0.7),
      emissiveMap: pic(piece.glow, true),
      emissive: piece.glow ? '#ffffff' : '#000000',
      emissiveIntensity: 1.6,
      side: piece.double ? THREE.DoubleSide : THREE.FrontSide,
    });
    mat.color.multiplyScalar(piece.light ?? 1);
    mat.onBeforeCompile = (s) => {
      s.uniforms.poses = { value: poses };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          uniform highp sampler2D poses;
          attribute vec4 joint;
          attribute vec4 weight;
          attribute vec4 move;
          varying float vIndoors;
          mat4 boneAt(float bone, float row) {
            int x = int(bone) * 3, y = int(row);
            return transpose(mat4(texelFetch(poses, ivec2(x, y), 0), texelFetch(poses, ivec2(x + 1, y), 0), texelFetch(poses, ivec2(x + 2, y), 0), vec4(0., 0., 0., 1.)));
          }
          mat4 poseAt(float row) {
            mat4 m = boneAt(joint.x, row) * weight.x;
            if (weight.y > 0.) m += boneAt(joint.y, row) * weight.y;
            if (weight.z > 0.) m += boneAt(joint.z, row) * weight.z;
            if (weight.w > 0.) m += boneAt(joint.w, row) * weight.w;
            return m;
          }`)
        .replace('#include <beginnormal_vertex>', 'mat4 pose = poseAt(move.x) * (1. - move.z) + poseAt(move.y) * move.z; vIndoors = move.w; vec3 objectNormal = mat3(pose) * normal;')
        .replace('#include <begin_vertex>', `vec3 transformed = (pose * vec4(position * ${pack.head.reach.toFixed(1)}, 1.)).xyz;`);
      // A little of each color shines by itself, so people still read at dusk. Inside the
      // buildings, whose lamps are painted into the walls, the same trick stands in for them.
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vIndoors;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.13), vec3(0.62, 0.47, 0.36) * (0.72 + 0.28 * normal.y), vIndoors);');
    };
    mat.customProgramCacheKey = () => 'figures';
    this.materials.set(id, mat);
    return mat;
  }

  private picture(pack: Pack, name: string, color: boolean) {
    let t = pack.pics.get(name);
    if (t) return t;
    t = new THREE.Texture();
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = this.full ? 4 : 1;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    pack.pics.set(name, t);
    const bytes = pack.head.pics[name];
    if (!bytes) {
      console.warn(`No picture called ${name}`);
      return t;
    }
    const blob = new Blob([new Uint8Array(pack.data, pack.start + bytes[0], bytes[1])], { type: 'image/webp' });
    const ready = t;
    // Half size on weaker devices, which saves three quarters of the memory.
    void createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      .then((b) => (this.full || b.width <= 256 ? b : createImageBitmap(b, { resizeWidth: b.width / 2, resizeHeight: b.height / 2, resizeQuality: 'high' })))
      .then((b) => {
        ready.image = b;
        ready.needsUpdate = true;
      }, (error) => console.warn(`Picture not loaded: ${name}`, error));
    return t;
  }
}
