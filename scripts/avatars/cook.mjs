// Cooking, which no Quaternius pack has: the standing move, with the arms put to work.
// Every cook has one short round that repeats: stirring, flipping, rolling dough or washing up.
import * as THREE from 'three';
import { bladeAt, FLIP, pinAt, ROLL, STIR, WASH } from '../../shared/cooking.ts';

const ONE = new THREE.Vector3(1, 1, 1);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const spot = (m) => new THREE.Vector3().setFromMatrixPosition(m);
/** A turn whose Y points along `t` and whose Z points along `n` as nearly as it can. */
const basis = (t, n) => {
  const y = t.clone().normalize();
  const z = n.clone().addScaledVector(y, -n.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
};

/** How a hand holds a handle, measured on the resting body: where, along which line, and where the palm faces. */
export function gripOf(me, side) {
  const at = (n) => me.names.indexOf(`${n}_${side}`);
  const p = (n) => me.rest[at(n)].p.clone();
  const wrist = p('hand');
  const along = p('middle_01').sub(wrist);
  const long = along.length();
  along.normalize();
  const across = p('index_01').sub(p(at('pinky_01') >= 0 ? 'pinky_01' : 'ring_01'));
  across.addScaledVector(along, -across.dot(along)).normalize();
  const palm = side === 'r' ? across.clone().cross(along) : along.clone().cross(across);
  // The handle lies slantwise over the palm and comes out by the first finger.
  const line = along.clone().multiplyScalar(Math.cos(0.7)).addScaledVector(across, Math.sin(0.7));
  return { wrist, along, across, palm, line, at: wrist.clone().addScaledVector(along, long * 1.05).addScaledVector(palm, long * 0.3), size: long };
}

/** Arms of a body with fingers: reaches with a tool in hand, so that the tool is where `plan` wants it. */
function armed(me) {
  const at = (n) => me.names.indexOf(n);
  const below = (top) => me.names.map((_, k) => k).filter((k) => { for (let j = k; j >= 0; j = me.up[j]) if (j === top) return true; return false; });
  const turn = (pose, joint, q) => {
    const c = spot(pose[joint]);
    const m = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    for (const k of below(joint)) pose[k].premultiply(m);
  };
  const point = (pose, joint, tip, to) => turn(pose, joint, new THREE.Quaternion().setFromUnitVectors(spot(pose[tip]).sub(spot(pose[joint])).normalize(), to.clone().sub(spot(pose[joint])).normalize()));
  /** Bends shoulder and elbow until the wrist is at `to`, with the elbow towards `pole`. */
  const reach = (pose, [a, b, c], to, pole) => {
    const from = spot(pose[a]);
    const [upper, lower] = [from.distanceTo(spot(pose[b])), spot(pose[b]).distanceTo(spot(pose[c]))];
    const way = to.clone().sub(from);
    const d = Math.min(way.length(), (upper + lower) * 0.995);
    way.normalize();
    const k = (upper * upper - lower * lower + d * d) / (2 * d);
    const side = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
    const elbow = from.clone().addScaledVector(way, k).addScaledVector(side, Math.sqrt(Math.max(0, upper * upper - k * k)));
    point(pose, a, b, elbow);
    point(pose, b, c, from.clone().addScaledVector(way, d));
  };
  // A closed fist, worked out once on the resting body.
  const fists = Object.fromEntries(['r', 'l'].filter((s) => at(`hand_${s}`) >= 0).map((s) => {
    const grip = gripOf(me, s);
    const pose = me.rest.map(({ p, q }) => new THREE.Matrix4().compose(p, q, ONE));
    const axis = grip.along.clone().cross(grip.palm);
    for (const f of ['index', 'middle', 'ring', 'pinky']) [1.0, 1.25, 0.8].forEach((a, i) => { const j = at(`${f}_0${i + 1}_${s}`); if (j >= 0) turn(pose, j, new THREE.Quaternion().setFromAxisAngle(axis, a)); });
    [0.35, 0.5, 0.4].forEach((a, i) => { const j = at(`thumb_0${i + 1}_${s}`); if (j >= 0) turn(pose, j, new THREE.Quaternion().setFromAxisAngle(axis, a)); });
    const hand = at(`hand_${s}`);
    const back = pose[hand].clone().invert();
    return [s, { grip, fingers: below(hand).map((k) => [k, back.clone().multiply(pose[k])]), q: me.rest[hand].q }];
  }));
  return {
    at, turn, reach,
    /** Puts the handle in a hand at `where`, running along `line`, with the palm towards `palm`. */
    hold(pose, s, { where, line, palm, pole }) {
      const { grip, fingers, q } = fists[s];
      const r = basis(line, palm).multiply(basis(grip.line, grip.palm).invert());
      const wrist = where.clone().sub(grip.at.clone().sub(grip.wrist).applyQuaternion(r));
      const ids = [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`].map(at);
      reach(pose, ids, wrist, pole);
      const hand = new THREE.Matrix4().compose(spot(pose[ids[2]]), r.multiply(q), ONE);
      for (const [k, own] of fingers) pose[k].copy(hand.clone().multiply(own));
    },
  };
}

/** How the turner is held while its blade lies flat: along `line`, with the palm this way. `frame` brings things from the room into the hand's own directions. */
const level = V(0, -Math.sin(FLIP.bend), Math.cos(FLIP.bend));
export const TURNER = { line: level, palm: V(0.85, -0.5, 0.1), frame: basis(level, V(0.85, -0.5, 0.1)).invert() };

/** What each cook does at moment `t` of a round, in meters from the spot where they stand. +Z is forward and the right side is -X. */
const PLANS = {
  // Round and round in the soup, the other hand on the edge of the stove.
  stir: { seconds: STIR.seconds, lean: 0.1, nod: 0.3, hands: (t) => {
    const a = t * Math.PI * 2;
    const c = V(-0.01 + Math.cos(a) * STIR.r, 1.3, 0.29 + Math.sin(a) * STIR.r);
    return { r: { where: c, line: V(Math.cos(a) * 0.06, -1, 0.36 + Math.sin(a) * 0.06), palm: V(0.75, 0.1, 0.5), pole: V(-0.8, -0.6, -0.2) }, l: { where: V(0.27, 0.975, 0.2), line: V(-0.5, 0, 0.9), palm: V(0, -1, 0.1), pole: V(0.9, 0.1, -0.5) } };
  } },
  // The blade leads, along the path in shared/cooking.ts, and the hand follows it.
  flip: { seconds: FLIP.seconds, lean: 0.12, nod: 0.22, hands: (t) => {
    const b = bladeAt(t);
    const tip = (a) => V(0, Math.sin(a), Math.cos(a));
    const where = V(FLIP.x, b.y, b.z).addScaledVector(tip(b.tilt), -FLIP.blade / 2).addScaledVector(tip(b.tilt - FLIP.bend), -FLIP.neck);
    const turned = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -b.tilt);
    return { r: { where, line: tip(b.tilt - FLIP.bend), palm: TURNER.palm.clone().applyQuaternion(turned), pole: V(-0.85, -0.5, -0.3) }, l: { where: V(0.27, 0.98, 0.14), line: V(-0.5, 0.2, 0.85), palm: V(-0.6, -0.4, -0.5), pole: V(0.9, -0.2, -0.6) } };
  } },
  // A plate in one hand, and round over it with the sponge.
  wash: { seconds: WASH.seconds, lean: 0.06, nod: 0.05, hands: (t) => {
    const a = t * Math.PI * 4;
    return { l: { where: V(0.14, 0.425, 0.2), line: V(-0.8, 0.02, 0.6), palm: V(0, 0.95, -0.25), pole: V(0.9, -0.3, -0.3) }, r: { where: V(-0.02 + Math.cos(a) * 0.04, 0.49, 0.235 + Math.sin(a) * 0.035), line: V(0.75, -0.1, 0.5), palm: V(0, -0.95, 0.3), pole: V(-0.95, 0.1, -0.3) } };
  } },
};

/** `idle` is the finished standing move of the skeleton `me`. */
export function work(me, idle, fps, kind) {
  const plan = PLANS[kind];
  const arms = armed(me);
  const count = Math.round(plan.seconds * fps);
  const X = V(1, 0, 0);
  const poses = Array.from({ length: count }, (_, f) => {
    const t = f / count;
    const pose = idle.poses[Math.floor(t * idle.count) % idle.count].map((m) => m.clone());
    const sway = Math.sin(t * Math.PI * 2);
    arms.turn(pose, arms.at('spine_01'), new THREE.Quaternion().setFromAxisAngle(X, plan.lean + sway * 0.015));
    arms.turn(pose, arms.at('Head'), new THREE.Quaternion().setFromAxisAngle(X, plan.nod + Math.sin(t * Math.PI * 4) * 0.03));
    for (const [s, hand] of Object.entries(plan.hands(t))) arms.hold(pose, s, hand);
    return pose;
  });
  return { count, seconds: plan.seconds, poses };
}

/**
 * The mech's round with the rolling pin. Its hands are big blocks with curled fingers, so the
 * arms come down from above, beside the dough, and the fingers hook over the handles. `fit`
 * brings its own huge measures to meters, and `corners` calls back with every corner of its
 * shape in a pose, so that the hands can be set down just above the board.
 */
export function roll(me, idle, fps, fit, corners) {
  const arms = armed(me);
  const count = Math.round(ROLL.seconds * fps);
  const back = fit.clone().invert();
  const X = V(1, 0, 0);
  const meters = (v) => v.applyMatrix4(fit);
  const poses = Array.from({ length: count }, (_, f) => {
    const t = f / count;
    const z = pinAt(t);
    const pose = idle.poses[0].map((m) => m.clone());
    arms.turn(pose, arms.at('Torso'), new THREE.Quaternion().setFromAxisAngle(X, 0.1 + (z - ROLL.far) * 0.8));
    arms.turn(pose, arms.at('Head'), new THREE.Quaternion().setFromAxisAngle(X, 0.2));
    for (const [s, x] of [['R', -1], ['L', 1]]) {
      const [shoulder, elbow, knuckle, joint] = ['UpperArm', 'LowerArm', 'Ring1', 'Ring2'].map((n) => arms.at(`${n}.${s}`));
      const before = pose.map((m) => m.clone());
      const to = V(x * ROLL.grip, 1.1, z);
      // The hand is set down, measured, and moved by what is missing, a few times over.
      for (let round = 0; round < 6; round++) {
        before.forEach((m, k) => pose[k].copy(m));
        arms.reach(pose, [shoulder, elbow, knuckle], to.clone().applyMatrix4(back), V(x * 0.5, 1, -0.1));
        // Turn the forearm until the first finger is on the inside, which puts all of them in a row along the pin.
        const along = spot(pose[knuckle]).sub(spot(pose[elbow])).normalize();
        const row = spot(pose[arms.at(`Index1.${s}`)]).sub(spot(pose[arms.at(`Pinky1.${s}`)])).projectOnPlane(along).normalize();
        const want = V(-x, 0, 0).projectOnPlane(along).normalize();
        arms.turn(pose, elbow, new THREE.Quaternion().setFromAxisAngle(along, Math.atan2(row.clone().cross(want).dot(along), row.dot(want))));
        let low = Infinity;
        corners(pose, (v, bone) => { if (bone.endsWith(`.${s}`) && /LowerArm|Palm|Ring|Index|Pinky|Thumb/.test(bone)) low = Math.min(low, meters(v.clone()).y); });
        const hold = meters(spot(pose[knuckle])).add(meters(spot(pose[joint]))).multiplyScalar(0.5);
        to.x += x * ROLL.grip - hold.x;
        to.z += z - hold.z;
        to.y += ROLL.board + 0.006 - low;
      }
    }
    return pose;
  });
  return { count, seconds: ROLL.seconds, poses };
}
