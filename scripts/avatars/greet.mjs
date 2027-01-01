// Sunny's hello: the sitting move, with a wave of the right hand at the start of each round.
import * as THREE from 'three';

const ONE = new THREE.Vector3(1, 1, 1);
const ease = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/**
 * `sit` is the finished sitting move, and `me` the skeleton it belongs to. The hands rest
 * on the lap as they do there; only the right arm leaves it, and the head nods a little.
 */
export function greet(me, sit, fps) {
  const at = (name) => me.names.indexOf(name);
  const arm = ['upperarm_r', 'lowerarm_r', 'hand_r'].map(at);
  const below = (top) => me.names.map((_, k) => k).filter((k) => { for (let j = k; j >= 0; j = me.up[j]) if (j === top) return true; return false; });
  const hand = below(arm[2]);
  const spot = (m) => new THREE.Vector3().setFromMatrixPosition(m);

  /** Each bone's turn and place, measured from the bone it hangs on. */
  const taken = (pose) => pose.map((m, i) => {
    const own = me.up[i] < 0 ? m.clone() : pose[me.up[i]].clone().invert().multiply(m);
    const p = new THREE.Vector3(), q = new THREE.Quaternion();
    own.decompose(p, q, new THREE.Vector3());
    return { p, q };
  });
  const joined = (parts) => {
    const out = [];
    parts.forEach(({ p, q }, i) => {
      const m = new THREE.Matrix4().compose(p, q, ONE);
      out[i] = me.up[i] < 0 ? m : out[me.up[i]].clone().multiply(m);
    });
    return out;
  };
  /** Turns everything from a joint onwards, around that joint. */
  const turn = (pose, joint, q) => {
    const c = spot(pose[joint]);
    const m = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    for (const k of below(joint)) pose[k].premultiply(m);
  };
  const point = (pose, joint, tip, way) => turn(pose, joint, new THREE.Quaternion().setFromUnitVectors(spot(pose[tip]).sub(spot(pose[joint])).normalize(), way.clone().normalize()));

  // The raised arm: elbow out to the side and bent, open palm towards the visitor. +Z is forward, and the right side is -X.
  const open = taken(me.rest.map(({ p, q }) => new THREE.Matrix4().compose(p, q, ONE)));
  const raised = (base, lean) => {
    const parts = base.map((b, i) => (hand.includes(i) ? { p: b.p, q: open[i].q.clone() } : b));
    const pose = joined(parts);
    point(pose, arm[0], arm[1], new THREE.Vector3(-0.62, -0.62, 0.48));
    point(pose, arm[1], arm[2], new THREE.Vector3(-0.3 + lean, 1, 0.22));
    // Fingers carry on in line with the arm, then the whole forearm twists until the palm faces forward.
    const up = new THREE.Vector3(-0.3 + lean * 1.5, 1, 0.1);
    point(pose, arm[2], at('middle_01_r'), up);
    const along = spot(pose[at('middle_01_r')]).sub(spot(pose[arm[2]])).normalize();
    const across = spot(pose[at('index_01_r')]).sub(spot(pose[at('pinky_01_r')]));
    // For a right hand, the palm faces the way from fingers to thumb side turns to.
    const palm = across.clone().cross(along).projectOnPlane(along).normalize();
    const want = new THREE.Vector3(0, 0, 1).projectOnPlane(along).normalize();
    const angle = Math.atan2(palm.clone().cross(want).dot(along), palm.dot(want));
    turn(pose, arm[2], new THREE.Quaternion().setFromAxisAngle(along, angle));
    return taken(pose);
  };

  // Whole rounds of the sitting move, so the end meets the start.
  const rounds = Math.max(1, Math.round(6.5 / sit.seconds));
  const count = sit.count * rounds;
  const poses = [];
  for (let f = 0; f < count; f++) {
    const t = f / fps;
    const base = taken(sit.poses[f % sit.count]);
    const k = ease((t - 0.1) / 0.55) * (1 - ease((t - 2.15) / 0.75));
    const parts = base.map((b) => ({ p: b.p, q: b.q.clone() }));
    if (k > 0) {
      const wave = raised(base, Math.sin((t - 0.5) * Math.PI * 2 * 1.45) * 0.26 * ease((t - 0.4) / 0.3) * (1 - ease((t - 2) / 0.35)));
      for (const i of [arm[0], arm[1], ...hand]) parts[i].q.slerp(wave[i].q, k);
    }
    // A small nod and tilt, as someone does who is listening.
    const round = (f / count) * Math.PI * 2;
    const nod = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(round * 3) * 0.035, 0, Math.sin(round) * 0.05));
    const head = at('Head');
    const world = joined(parts);
    const q = new THREE.Quaternion().setFromRotationMatrix(world[head]);
    const over = new THREE.Quaternion().setFromRotationMatrix(world[me.up[head]]);
    parts[head].q.copy(over.invert().multiply(nod).multiply(q));
    poses.push(joined(parts));
  }
  return { count, seconds: count / fps, poses };
}
