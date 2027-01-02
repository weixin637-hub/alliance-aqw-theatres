// Steps 2 and 3 of 3: works out every movement ahead of time, makes lighter shapes for
// distance, and writes one small file per kind of character.
//   node scripts/avatars/pack.mjs
// Shareable characters go to avatars/open. The others are locked first, into avatars/locked.
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { roll, work } from './cook.mjs';
import { flipper, noonOutfit, roller, scoopOutfit, stirrer, washer } from './extras.mjs';
import { fold, intoSeat } from './fold.mjs';
import { greet } from './greet.mjs';
import { lock, readOrMakeKey, unlock } from './lock.mjs';

const WORK = 'models/work/';
const { rigs, parts, clips } = JSON.parse(fs.readFileSync(`${WORK}work.json`, 'utf8'));
const raw = fs.readFileSync(`${WORK}work.bin`);
const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const read = ([at, n, kind]) => (typeof at !== 'number' ? at : new { f: Float32Array, b: Uint8Array, i: Uint32Array }[kind](buffer, at, n));
await MeshoptSimplifier.ready;

/** Moves are stored this many times a second; the graphics card fills in the rest. */
const FPS = 20;
/** Shape positions are stored as whole numbers across this many meters each way. */
const REACH = 3;
/** Share of the original triangles kept near, farther away and far away. */
const LEVELS = [[0.55, 0.02], [0.2, 0.06], [0.07, 0.2]];
/** Standing height in meters, for characters made far too tall for a drive-in. */
const TALL = { george: 2.05, leela: 1.95, mike: 1.75, stan: 1.85 };
const SHRINK = { tidebreaker: 0.78, hellwarden: 0.88 };
const two = (names) => ['m', 'f'].flatMap((g) => names.map((n) => `${g}_${n}`));
const beast = (n, t = n) => ({ locked: true, rigs: [n], parts: [`${n}_body`], pics: new RegExp(`^${t}(_n|[123](_[oe])?)$`) });
const mech = (n) => ({ rigs: [n], parts: [`${n}_body`], pics: new RegExp(`^${n}[1-5]$`) });
/** One that also works in the snack bar's kitchen, in a hat and an apron of ours. */
const cook = (want) => ({ ...want, parts: [...want.parts, `${want.rigs[0]}_cook`], pics: new RegExp(`${want.pics.source}|^noon$`) });
const PACKS = {
  people: { rigs: ['m', 'f'], parts: [...two(['head', 'eyes', 'brows', 'hair', 'peasant', 'ranger', 'hood']), 'm_arms', 'f_noon', 'm_scoop', 'f_cook'], pics: /^([mf]_(skin.*|hair)|eye|noon|(peasant|ranger).*)$/ },
  elf: { locked: true, rigs: [], parts: [...two(['elf_head', 'elf_eyes', 'elf_hair']), 'm_elf_arms'], pics: /^([mf]_elf\d|eye_elf|wild_hair)$/ },
  orc: { locked: true, rigs: [], parts: [...two(['orc_head', 'orc_eyes', 'orc_hair']), 'm_orc_arms'], pics: /^([mf]_orc\d|eye_orc|wild_hair)$/ },
  imp: cook(beast('imp')), puglin: cook(beast('puglin')), lycan: beast('lycan'), hellwarden: beast('hellwarden'), tidebreaker: beast('tidebreaker'),
  skeleton: { locked: true, rigs: ['skeleton_a', 'skeleton_b'], parts: ['skeleton_a_body', 'skeleton_b_body'], pics: /^skeleton(_n|[123](_[oe])?)$/ },
  george: mech('george'), leela: mech('leela'), mike: cook(mech('mike')), stan: mech('stan'),
};

// ---- Skeletons and movement ----
function build(rig) {
  const top = new THREE.Object3D();
  const nodes = rig.nodes.map((n) => {
    const o = new THREE.Object3D();
    o.name = n.n;
    o.position.fromArray(n.t);
    o.quaternion.fromArray(n.r);
    o.scale.fromArray(n.s);
    return o;
  });
  rig.nodes.forEach((n, i) => (n.parent < 0 ? top : nodes[n.parent]).add(nodes[i]));
  const numbers = read(rig.inverse);
  const inverse = rig.joints.map((_, i) => new THREE.Matrix4().fromArray(numbers, i * 16));
  const rest = inverse.map((m) => {
    const at = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    m.clone().invert().decompose(at.p, at.q, new THREE.Vector3());
    return at;
  });
  const names = rig.joints.map((k) => rig.nodes[k].n);
  const up = rig.joints.map((k) => rig.joints.indexOf(rig.nodes[k].parent));
  return { top, nodes, joints: rig.joints.map((k) => nodes[k]), inverse, rest, names, up };
}
const clipOf = (tracks) => new THREE.AnimationClip('move', -1, tracks.filter((t) => t.n).map((t) => new (t.w === 'rotation' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(`${t.n}.${{ rotation: 'quaternion', translation: 'position', scale: 'scale' }[t.w]}`, read(t.t), read(t.v))));
const ONE = new THREE.Vector3(1, 1, 1);
const library = build(rigs.library);

/**
 * Turns one move into bone positions for a body. The packs' people and monsters
 * borrow the library's moves: each bone turns as far from its own resting pose
 * as the library's bone does, because the resting poses differ by up to 18 degrees.
 */
function frames(name, me, move) {
  const own = clips[name];
  const from = own ? me : library;
  const tracks = (own ?? clips.library)[move];
  if (!tracks) return;
  const clip = clipOf(own ? tracks : tracks.filter((t) => t.w === 'rotation' || t.n === 'pelvis' || t.n === 'root'));
  const mixer = new THREE.AnimationMixer(from.top);
  mixer.clipAction(clip).play();
  const count = Math.max(2, Math.round(clip.duration * FPS));
  const grow = own ? 1 : me.rest[me.names.indexOf('pelvis')].p.y / library.rest[library.names.indexOf('pelvis')].p.y;
  const out = [];
  const sp = new THREE.Vector3(), sq = new THREE.Quaternion(), ss = new THREE.Vector3();
  for (let f = 0; f < count; f++) {
    mixer.setTime((f / count) * clip.duration);
    from.top.updateMatrixWorld(true);
    if (own) {
      out.push(me.joints.map((b) => b.matrixWorld.clone()));
      continue;
    }
    const P = [], Q = [];
    out.push(me.names.map((bone, i) => {
      const u = library.names.indexOf(bone);
      const q = me.up[i];
      if (u < 0) {
        // A tail has no such bone in the library, so it follows the body and sways a little.
        const back = me.rest[q].q.clone().invert();
        Q[i] = Q[q].clone().multiply(back.clone().multiply(me.rest[i].q)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.sin((f / count) * Math.PI * 2) * 0.07));
        P[i] = me.rest[i].p.clone().sub(me.rest[q].p).applyQuaternion(back).applyQuaternion(Q[q]).add(P[q]);
        return new THREE.Matrix4().compose(P[i], Q[i], ONE);
      }
      library.joints[u].matrixWorld.decompose(sp, sq, ss);
      const turned = sq.clone().multiply(library.rest[u].q.clone().invert());
      // The library's standing pose glares at the floor, so let the head look up again.
      if (['idle', 'sit'].includes(move) && (bone === 'Head' || bone === 'neck_01')) turned.slerp(new THREE.Quaternion(), 0.6);
      Q[i] = turned.multiply(me.rest[i].q);
      if (bone === 'pelvis' || q < 0) P[i] = sp.clone().sub(library.rest[u].p).multiplyScalar(grow).add(me.rest[i].p);
      else P[i] = me.rest[i].p.clone().sub(me.rest[q].p).applyQuaternion(me.rest[q].q.clone().invert()).applyQuaternion(Q[q]).add(P[q]);
      return new THREE.Matrix4().compose(P[i], Q[i], ONE);
    }));
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(from.top);
  return { count, seconds: clip.duration, poses: out };
}

/** Meters covered by one round of a walk: how far the foot on the ground slides back. */
function strideOf(me, move) {
  const feet = me.names.map((n, i) => [n, i]).filter(([n]) => /foot|ball|toe/i.test(n) && !/leaf|ik|pole/i.test(n)).map(([, i]) => i);
  const use = feet.length ? feet : me.names.map((_, i) => i);
  const spot = (pose, i) => new THREE.Vector3().setFromMatrixPosition(pose[i]);
  const speeds = [];
  for (let f = 0; f < move.count; f++) {
    const a = move.poses[f], b = move.poses[(f + 1) % move.count];
    const low = use.reduce((best, i) => (spot(a, i).y < spot(a, best).y ? i : best), use[0]);
    speeds.push(Math.hypot(spot(b, low).x - spot(a, low).x, spot(b, low).z - spot(a, low).z));
  }
  speeds.sort((x, y) => x - y);
  return speeds[Math.floor(speeds.length / 2)] * move.count;
}

function bakeRig(name, bodyPart, out) {
  const me = build(rigs[name]);
  const moves = Object.fromEntries(['idle', 'walk', 'jog', 'run', 'sit'].map((m) => [m, frames(name, me, m)]).filter(([, v]) => v));
  // Sunny, who has this body, says hello to people who come close.
  if (name === 'f') moves.chat = greet(me, moves.sit, FPS);
  // The ice cream man has this one, and waves standing up.
  if (name === 'm') moves.hello = greet(me, moves.idle, FPS);
  // Cooking, for those who work in the kitchen.
  const job = { f: 'stir', imp: 'flip', puglin: 'wash' }[name];
  if (job) moves.work = work(me, moves.idle, FPS, job);
  // Height and floor level of the standing pose.
  const p = read(parts[bodyPart].p), j = read(parts[bodyPart].j), w = read(parts[bodyPart].w);
  /** Calls back with every corner of the body in one pose, and the bone that moves it most. */
  const corners = (pose, each) => {
    const bones = pose.map((m, i) => m.clone().multiply(me.inverse[i]));
    const v = new THREE.Vector3(), sum = new THREE.Vector3();
    for (let i = 0; i < p.length / 3; i++) {
      let most = 0;
      sum.set(0, 0, 0);
      for (let k = 0; k < 4; k++) {
        if (w[i * 4 + k] > w[i * 4 + most]) most = k;
        if (w[i * 4 + k]) sum.addScaledVector(v.fromArray(p, i * 3).applyMatrix4(bones[j[i * 4 + k]]), w[i * 4 + k]);
      }
      each(sum, me.names[j[i * 4 + most]]);
    }
  };
  let low = Infinity, high = -Infinity;
  corners(moves.idle.poses[0], (c) => {
    low = Math.min(low, c.y);
    high = Math.max(high, c.y);
  });
  const grow = TALL[name] ? TALL[name] / (high - low) : (SHRINK[name] ?? 1);
  const fit = new THREE.Matrix4().makeScale(grow, grow, grow);
  if (TALL[name]) fit.multiply(new THREE.Matrix4().makeTranslation(0, -low, 0));
  // Mechs get their sitting move here, folded from the standing one.
  let seated;
  if (TALL[name]) {
    const poses = moves.idle.poses.map((pose) => fold(pose, me.names, me.up));
    seated = intoSeat((each) => corners(poses[0], (c, bone) => each(c.applyMatrix4(fit), bone)));
    moves.sit = { ...moves.idle, poses };
  }
  if (name === 'mike') moves.work = roll(me, moves.idle, FPS, fit, corners);
  // Mechs are stored at their own huge size, so bring the shape down and let the bones bring it back.
  const shape = TALL[name] ? 0.25 : 1;
  const numbers = [];
  const index = {};
  let at = 0;
  for (const [m, move] of Object.entries(moves)) {
    index[m] = { at, count: move.count, seconds: +move.seconds.toFixed(3), ...(m === 'walk' || m === 'jog' || m === 'run' ? { stride: +(strideOf(me, move) * grow).toFixed(3) } : {}) };
    at += move.count;
    const where = m === 'sit' && seated ? seated.place.clone().multiply(fit) : fit;
    for (const pose of move.poses) pose.forEach((b, i) => {
      const e = where.clone().multiply(b).multiply(me.inverse[i]).multiply(new THREE.Matrix4().makeScale(1 / shape, 1 / shape, 1 / shape)).elements;
      numbers.push(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]);
    });
  }
  const half = Uint16Array.from(numbers, (x) => THREE.DataUtils.toHalfFloat(x));
  return { shape, info: { bones: me.names.length, rows: at, moves: index, tall: +((high - (TALL[name] ? low : 0)) * grow).toFixed(2), ...(seated ? { seated: +seated.tall.toFixed(2) } : {}), data: out(half) } };
}

// ---- Shapes ----
function bakePart(name, shape, out) {
  const s = parts[name];
  const p = Float32Array.from(read(s.p), (x) => x * shape), n = read(s.n), u = read(s.u), j = read(s.j), w = read(s.w);
  const all = read(s.i);
  const extra = new Float32Array((p.length / 3) * 5);
  for (let i = 0; i < p.length / 3; i++) extra.set([n[i * 3], n[i * 3 + 1], n[i * 3 + 2], u[i * 2], u[i * 2 + 1]], i * 5);
  // Small pieces such as eyes keep more, or they would vanish.
  const levels = LEVELS.map(([keep, error]) => MeshoptSimplifier.simplifyWithAttributes(all, p, 3, extra, 5, [0.5, 0.5, 0.5, 1, 1], null, Math.max(240, Math.floor((all.length / 3) * keep)) * 3, error, keep < 0.5 ? ['Permissive'] : [])[0]);
  const used = new Map();
  for (const level of levels) for (const i of level) if (!used.has(i)) used.set(i, used.size);
  const count = used.size;
  if (count > 65_535) throw new Error(`${name} has too many corners`);
  const P = new Int16Array(count * 4), N = new Int8Array(count * 4), U = new Uint16Array(count * 2), J = new Uint8Array(count * 4), W = new Uint8Array(count * 4);
  for (const [from, to] of used) {
    for (let k = 0; k < 3; k++) {
      const x = p[from * 3 + k] / REACH;
      if (Math.abs(x) > 1) throw new Error(`${name} is larger than ${REACH} m`);
      P[to * 4 + k] = Math.round(x * 32_767);
      N[to * 4 + k] = Math.round(THREE.MathUtils.clamp(n[from * 3 + k], -1, 1) * 127);
    }
    for (let k = 0; k < 2; k++) {
      const x = u[from * 2 + k];
      if (x < -0.01 || x > 1.01) throw new Error(`${name} repeats its picture, which these files can't store`);
      U[to * 2 + k] = Math.round(THREE.MathUtils.clamp(x, 0, 1) * 65_535);
    }
    J.set(j.subarray(from * 4, from * 4 + 4), to * 4);
    // Weights are whole numbers that still add up to exactly 255.
    const whole = [...w.subarray(from * 4, from * 4 + 4)].map((x) => Math.round(x * 255));
    whole[whole.indexOf(Math.max(...whole))] += 255 - whole.reduce((a, b) => a + b, 0);
    W.set(whole, to * 4);
  }
  return { count, p: out(P), n: out(N), u: out(U), j: out(J), w: out(W), levels: levels.map((l) => out(Uint16Array.from(l, (i) => used.get(i)))) };
}

// ---- Our own clothes ----
const ours = (shape) => Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, [v]]));
/** How far forward a body reaches at a spot, seen from the front. Cloth hangs straight over gaps and hollows. */
function frontOf(name, me) {
  const p = read(parts[name].p), all = read(parts[name].i);
  // A head that hangs forward is no place for an apron, nor are arms.
  const j = read(parts[name].j), w = read(parts[name].w);
  const trunk = (i) => { let m = 0; for (let k = 1; k < 4; k++) if (w[i * 4 + k] > w[i * 4 + m]) m = k; return !me || /pelvis|spine|thigh|clavicle|Tail/.test(me.names[j[i * 4 + m]]); };
  const index = [];
  for (let i = 0; i < all.length; i += 3) if (trunk(all[i])) index.push(all[i], all[i + 1], all[i + 2]);
  const at = (x, y) => {
    let best = -Infinity;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index[i + k] * 3);
      const [ax, ay, bx, by, cx, cy] = [p[a], p[a + 1], p[b], p[b + 1], p[c], p[c + 1]];
      if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) || y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy)) continue;
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
      const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) best = Math.max(best, u * p[a + 2] + v * p[b + 2] + (1 - u - v) * p[c + 2]);
    }
    return best;
  };
  const front = (x, y, tries = 0) => {
    const near = [];
    for (const dx of [-0.045, -0.02, 0, 0.02, 0.045]) for (const dy of [-0.03, 0, 0.03]) near.push(at(x + dx, y + dy) - (Math.abs(dx) + Math.abs(dy)) * 0.25);
    const z = Math.max(...near);
    // Beside a narrow body, or between two legs, it hangs as it does a little further in and up.
    return Number.isFinite(z) || tries > 30 ? z : front(x * 0.85, y + 0.012, tries + 1);
  };
  return (x, y) => front(x, y);
}
parts.f_noon = ours(noonOutfit(build(rigs.f).names));
for (const [rig, body, make] of [['f', 'f_peasant', stirrer], ['imp', 'imp_body', flipper], ['puglin', 'puglin_body', washer], ['mike', 'mike_body', roller]]) {
  const me = build(rigs[rig]);
  parts[`${rig}_cook`] = ours(make(me, frontOf(body, me)));
}
parts.m_scoop = ours(scoopOutfit(build(rigs.m).names, frontOf('m_peasant'), frontOf('m_head')));

// ---- One file per kind of character ----
fs.mkdirSync('avatars/open', { recursive: true });
fs.mkdirSync('avatars/locked', { recursive: true });
const key = readOrMakeKey();
const pictures = fs.readdirSync(`${WORK}pictures`).map((f) => f.replace('.webp', ''));
for (const [name, want] of Object.entries(PACKS)) {
  const chunks = [];
  let size = 0;
  const out = (a) => {
    const bytes = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    const at = size;
    const pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, Buffer.alloc(pad));
    size += bytes.length + pad;
    return [at, a.length];
  };
  const head = { reach: REACH, fps: FPS, rigs: {}, parts: {}, pics: {} };
  let shape = 1;
  for (const r of want.rigs) {
    const baked = bakeRig(r, parts[`${r}_body`] ? `${r}_body` : `${r}_peasant`, out);
    shape = baked.shape;
    head.rigs[r] = baked.info;
    if (r === 'm' || r === 'f') head.rigs[r].tall = r === 'm' ? 1.82 : 1.74;
  }
  for (const p of want.parts) head.parts[p] = bakePart(p, shape, out);
  for (const p of pictures.filter((x) => want.pics.test(x))) head.pics[p] = out(fs.readFileSync(`${WORK}pictures/${p}.webp`));
  const text = Buffer.from(JSON.stringify(head));
  const pad = Buffer.alloc((4 - ((4 + text.length) % 4)) % 4, ' ');
  const length = Buffer.alloc(4);
  length.writeUInt32LE(text.length + pad.length);
  const file = zlib.gzipSync(Buffer.concat([length, text, pad, ...chunks]), { level: 9 });
  const locked = `avatars/locked/${name}.lock`;
  // Locking twice gives different files, so leave an unchanged character alone.
  const same = want.locked && fs.existsSync(locked) && unlock(fs.readFileSync(locked), key).equals(file);
  if (want.locked) same || fs.writeFileSync(locked, lock(file, key));
  else fs.writeFileSync(`avatars/open/${name}.pack`, file);
  const tris = (level) => Object.values(head.parts).map((p) => p.levels[level][1] / 3).reduce((a, b) => a + b, 0);
  console.log(`${want.locked ? 'locked' : 'open  '} ${name.padEnd(12)} ${(file.length / 1e6).toFixed(2)} MB, triangles ${[0, 1, 2].map(tris).join(' / ')}, ${Object.entries(head.rigs).map(([r, i]) => `${r} ${i.tall} m, strides ${i.moves.walk.stride} and ${i.moves.jog.stride} m in ${i.moves.walk.seconds} and ${i.moves.jog.seconds} s`).join('; ')}`);
}
