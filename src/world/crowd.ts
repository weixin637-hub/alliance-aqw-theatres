import * as THREE from 'three';
import { MAX_PEOPLE } from '../../shared/protocol.ts';
import { Figures } from './figures';
import { choiceOf, dress, type Look } from './looks';

/** Moves for people who stay in one place. Two of them are greetings, made once: `chat` from a seat, `hello` standing. `work` is a cook's own job. */
export type Still = 'idle' | 'sit' | 'chat' | 'hello' | 'work';
const AFTER: Partial<Record<Still, Still>> = { chat: 'sit', hello: 'idle' };

interface Body {
  look: Look;
  seed: number;
  /** Set for figures who never walk. */
  still?: Still;
  /** Room above the seat's foot, when there is a roof. */
  room?: number;
  at: THREE.Vector3;
  yaw: number;
  speed: number;
  /** How far into the current moves they are, from 0 to 1, and how strongly walking shows. */
  rest: number;
  walk: number;
  stride: number;
  jogging: boolean;
  running: boolean;
  /** How much detail is drawn now. */
  level: number;
  /** Recent positions, replayed slightly late so movement looks smooth. */
  path: { t: number; x: number; z: number; r: number; w: boolean }[];
  own: boolean;
}
/** Others are shown this far in the past, so there is always a next step to move towards. */
const REPLAY_MS = 300;
/** Distances in meters where less detail is enough. */
const FULL_LEVELS = [7, 20];
const LIGHT_LEVELS = [0, 7];
/** Above these speeds people jog and run, and their feet never hurry more than this. */
const JOG_AT = 2.2;
const RUN_AT = 6.2;
const FASTEST = 1.7;

/** Everyone in the theatre. Avatars face -Z. */
export class Crowd {
  readonly group = new THREE.Group();
  readonly bodies = new Map<number, Body>();
  /** The visitor's own avatar hides when the camera is right behind their eyes. */
  hideOwn = false;
  /** People who would sit between the visitor and the movie, on the visitor's own car. */
  hidden = new Set<number>();
  private readonly figures: Figures;
  private readonly levels: number[];
  private readonly shade: THREE.InstancedMesh;

  constructor(private readonly floorAt: (x: number, z: number) => number, private readonly indoors: (x: number, z: number) => boolean, full: boolean) {
    this.figures = new Figures(full);
    this.levels = full ? FULL_LEVELS : LIGHT_LEVELS;
    this.shade = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0d0716', transparent: true, opacity: 0.42, depthWrite: false }), MAX_PEOPLE + 7);
    this.shade.frustumCulled = false;
    this.shade.renderOrder = 2;
    this.shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.figures.group, this.shade);
  }
  /** The people most visitors look like, loaded before the doors open. */
  ready() {
    return this.figures.load('people');
  }

  private fetch(look: Look) {
    for (const pack of new Set([look.pack, ...look.pieces.map((p) => p.pack)])) void this.figures.load(pack);
    return look;
  }
  add(n: number, seed: number, chosen: string | undefined, x: number, z: number, r: number, own: boolean) {
    const look = this.fetch(dress(choiceOf(chosen, seed), seed));
    this.bodies.set(n, { look, seed, at: new THREE.Vector3(x, this.floorAt(x, z), z), yaw: r, speed: 0, rest: (seed % 97) / 97, walk: 0, stride: 0, jogging: false, running: false, level: 0, path: [], own });
  }
  /** Someone changed clothes. */
  change(n: number, chosen: string | undefined) {
    const b = this.bodies.get(n);
    if (b) b.look = this.fetch(dress(choiceOf(chosen, b.seed), b.seed));
  }
  /** Someone sits down. */
  settle(n: number, at: THREE.Vector3, yaw: number, still: Still, room?: number) {
    const b = this.bodies.get(n);
    if (!b) return;
    Object.assign(b, { still, yaw, room, speed: 0, path: [] });
    b.at.copy(at);
  }
  /** Back on their feet. */
  rise(n: number, x: number, z: number) {
    const b = this.bodies.get(n);
    if (!b || !b.still) return;
    Object.assign(b, { still: undefined, room: undefined, path: [] });
    b.at.set(x, this.floorAt(x, z), z);
  }
  /** A figure that stays put, such as Sunny. Use numbers above every place in the room. */
  stand(n: number, look: Look, at: THREE.Vector3, yaw: number, still: Still) {
    const b = this.bodies.get(n);
    if (b) {
      // A hello starts at its beginning, and is always finished.
      const greeting = b.still && AFTER[b.still];
      if (AFTER[still] && !greeting) b.rest = 0;
      return void Object.assign(b, { look: this.fetch(look), still: greeting ? b.still : still, yaw });
    }
    this.bodies.set(n, { look: this.fetch(look), seed: 0, still, at: at.clone(), yaw, speed: 0, rest: 0, walk: 0, stride: 0, jogging: false, running: false, level: 0, path: [], own: false });
  }
  turn(n: number, yaw: number) {
    const b = this.bodies.get(n);
    if (b) b.yaw = yaw;
  }
  /** How far someone is into the move they make in place, from 0 to 1. */
  phase(n: number) {
    return this.bodies.get(n)?.rest ?? 0;
  }
  remove(n: number) {
    this.bodies.delete(n);
  }
  clear() {
    this.bodies.clear();
  }

  /** A new position from the room, for someone else. */
  step(n: number, x: number, z: number, r: number, w: boolean, now: number) {
    const b = this.bodies.get(n);
    if (!b || b.own) return;
    if (!b.path.length || now - b.path[b.path.length - 1].t > 700) b.path = [{ t: now - REPLAY_MS / 2, x: b.at.x, z: b.at.z, r: b.yaw, w }];
    b.path.push({ t: now, x, z, r, w });
    if (b.path.length > 12) b.path.shift();
  }
  /** The visitor's own position, taken straight from the controls. */
  placeOwn(n: number, at: THREE.Vector3, yaw: number, speed: number) {
    const b = this.bodies.get(n);
    if (!b) return;
    // In a seat the body faces the way the car does, whatever its owner looks at.
    if (b.still) return;
    b.at.copy(at);
    b.yaw = yaw;
    b.speed = speed;
  }

  update(now: number, dt: number, eye: THREE.Vector3) {
    this.figures.clear();
    let shades = 0;
    for (const [n, b] of this.bodies) {
      if (!b.own && !b.still) this.follow(b, now - REPLAY_MS, dt);
      if ((b.own && this.hideOwn) || this.hidden.has(n)) continue;
      if (this.pose(b, dt, eye) && (!b.still || b.still === 'idle' || b.still === 'hello' || b.still === 'work')) this.shade.setMatrixAt(shades++, local.compose(spot.set(b.at.x, b.at.y + 0.025, b.at.z), quat.identity(), size.setScalar(b.look.wide)));
    }
    this.figures.finish();
    this.shade.count = shades;
    this.shade.instanceMatrix.needsUpdate = true;
  }

  private follow(b: Body, t: number, dt: number) {
    const p = b.path;
    while (p.length > 1 && p[1].t <= t) p.shift();
    if (!p.length) return void (b.speed = 0);
    const from = p[0];
    const to = p[1] ?? from;
    const k = to === from ? 0 : Math.min(1, Math.max(0, (t - from.t) / (to.t - from.t)));
    const x = from.x + (to.x - from.x) * k;
    const z = from.z + (to.z - from.z) * k;
    const moved = Math.hypot(x - b.at.x, z - b.at.z) / Math.max(dt, 0.001);
    b.speed += (Math.min(moved, 10) - b.speed) * (1 - Math.exp(-dt * 12));
    b.at.x = x;
    b.at.z = z;
    b.at.y += (this.floorAt(x, z) - b.at.y) * (1 - Math.exp(-dt * 12));
    const turn = from.r + wrap(to.r - from.r) * k;
    b.yaw += wrap(turn - b.yaw) * (1 - Math.exp(-dt * 14));
  }

  /** Puts one person into this frame. False while their character is still loading. */
  private pose(b: Body, dt: number, eye: THREE.Vector3) {
    const { look } = b;
    const rig = this.figures.rig(look.pack, look.rig);
    if (!rig) return void this.figures.load(look.pack);
    b.stride += ((b.speed > 0.15 ? 1 : 0) - b.stride) * (1 - Math.exp(-dt * 10));
    // The line between walking and jogging is a little wide, so nobody flickers between them.
    b.jogging = b.speed > JOG_AT * (b.jogging ? 0.85 : 1.1);
    b.running = b.speed > RUN_AT * (b.running ? 0.9 : 1.05);
    const go = (b.running && rig.moves.run) || rig.moves[b.jogging ? 'jog' : 'walk'];
    const rest = (b.still && rig.moves[b.still]) || rig.moves.idle;
    b.rest += dt / rest.seconds;
    // After one hello the hands stay down, until the next visit.
    if (b.rest >= 1 && b.still) b.still = AFTER[b.still] ?? b.still;
    b.rest %= 1;
    b.walk = (b.walk + Math.min(b.speed / ((go.stride ?? 1) * look.size), FASTEST / go.seconds) * dt) % 1;
    let a: number, next: number, mix: number;
    if (b.stride > 0.02 && b.stride < 0.98) {
      // Starting or stopping: fade between standing and walking.
      a = rest.at + Math.floor(b.rest * rest.count);
      next = go.at + Math.floor(b.walk * go.count);
      mix = b.stride;
    } else {
      const m = b.stride > 0.5 ? go : rest;
      const f = (b.stride > 0.5 ? b.walk : b.rest) * m.count;
      a = m.at + Math.floor(f);
      next = m.at + ((Math.floor(f) + 1) % m.count);
      mix = f % 1;
    }
    // Step back to finer detail a little later than to coarser, so it doesn't flicker either.
    const far = eye.distanceTo(b.at);
    const [near, middle] = this.levels;
    const edge = (d: number, level: number) => far > d * (b.level > level ? 0.9 : 1);
    b.level = edge(middle, 1) ? 2 : edge(near, 0) ? 1 : 0;
    const [fit, lift] = this.fit(b, rig);
    root.compose(spot.copy(b.at).setY(b.at.y + lift), quat.setFromAxisAngle(UP, b.yaw + Math.PI), size.setScalar(look.size * fit));
    const inside = this.indoors(b.at.x, b.at.z);
    for (const p of look.pieces) if (!p.near || far < 12) this.figures.put(p, look.pack, look.rig, b.level, root, a, next, mix, inside);
    return true;
  }
  /** How much smaller someone sits, and how far up, so that they fit the seat and stay under the roof. */
  private fit(b: Body, rig?: { tall: number; seated?: number }): readonly [number, number] {
    if (b.still !== 'sit') return [1, 0];
    const [size, lift] = b.look.seat ?? [1, 0];
    if (!b.room || !rig) return [size, lift];
    const k = Math.min(1, b.room / ((rig.seated ?? 0.7 * rig.tall) * b.look.size * size + lift));
    return [size * k, lift * k + 0.47 * (1 - k)];
  }
  /** Where a name tag belongs. */
  top(n: number, out: THREE.Vector3) {
    const b = this.bodies.get(n);
    if (!b) return;
    const sitting = b.still === 'sit' || b.still === 'chat';
    const rig = this.figures.rig(b.look.pack, b.look.rig);
    const tall = sitting ? (rig?.seated ?? 0.74 * (rig?.tall ?? 1.8)) : (rig?.tall ?? 1.8);
    const [fit, lift] = this.fit(b, rig);
    return out.set(b.at.x, b.at.y + lift + tall * b.look.size * fit + 0.08, b.at.z);
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const root = new THREE.Matrix4();
const local = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const spot = new THREE.Vector3();
const size = new THREE.Vector3();
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
