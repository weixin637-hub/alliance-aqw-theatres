// The mech pack has no sitting move, so this folds the standing one into a car seat.
import * as THREE from 'three';

const spot = (m) => new THREE.Vector3().setFromMatrixPosition(m);

/**
 * Bends one standing pose into a sitting one: thighs forward, shins down, arms by
 * the sides with the hands ahead. `pose` holds where each bone is; +Z is forward.
 */
export function fold(pose, names, up) {
  const out = pose.map((m) => m.clone());
  const at = (name) => names.indexOf(name);
  const below = (i) => names.map((_, k) => k).filter((k) => {
    for (let j = k; j >= 0; j = up[j]) if (j === i) return true;
    return false;
  });
  /** Turns a limb at `joint` until the line to `tip` points along `way`. */
  const swing = (joint, tip, way, more = []) => {
    const pivot = spot(out[joint]);
    const q = new THREE.Quaternion().setFromUnitVectors(spot(out[tip]).sub(pivot).normalize(), new THREE.Vector3(...way).normalize());
    const turn = new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    for (const k of new Set([...below(joint), ...more])) out[k].premultiply(turn);
  };
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    // The feet hang loose in these skeletons, so they are carried along by hand.
    const foot = at(`Foot.${side}`);
    const heel = at(`FootBack.${side}`);
    const line = ['UpperLeg', 'MidLeg', 'LowerLeg'].map((n) => at(`${n}.${side}`)).filter((i) => i >= 0);
    const ways = line.length === 3 ? [[s * 0.06, 0.1, 1], [0, -0.55, 1], [0, -1, 0.1]] : [[s * 0.06, 0.06, 1], [0, -1, 0.25]];
    line.forEach((joint, k) => swing(joint, line[k + 1] ?? foot, ways[k], [foot]));
    // Soles stay flat.
    for (const i of [foot, heel]) if (i >= 0) out[i] = pose[i].clone().setPosition(spot(out[i]));
    if (at(`UpperArm.${side}`) >= 0) {
      swing(at(`UpperArm.${side}`), at(`LowerArm.${side}`), [s * 0.06, -1, 0.2]);
      swing(at(`LowerArm.${side}`), at(`PalmR.${side}`), [-s * 0.18, 0.1, 1]);
    }
  }
  return out;
}

/** Room in a car seat, in meters from the spot where a sitting person's feet rest. */
const SEAT = { y: 0.49, back: -0.43, half: 0.47, tall: 1.42 };
/**
 * Moves and shrinks a folded mech so it fits the seat. `corners` calls back with every
 * corner of the shape and the name of the bone that moves it most.
 */
export function intoSeat(corners) {
  const low = { y: Infinity, z: Infinity };
  let wide = 0, high = -Infinity;
  corners((v, bone) => {
    wide = Math.max(wide, Math.abs(v.x));
    high = Math.max(high, v.y);
    if (/^(Body|Torso|Chest|UpperLeg)/.test(bone)) low.y = Math.min(low.y, v.y);
    if (/^(Body|Torso|Chest|Neck|Head)/.test(bone)) low.z = Math.min(low.z, v.z);
  });
  const k = Math.min(1, SEAT.half / wide, (SEAT.tall - SEAT.y) / (high - low.y));
  return { k, place: new THREE.Matrix4().makeTranslation(0, SEAT.y - low.y * k, SEAT.back - low.z * k).scale(new THREE.Vector3(k, k, k)), tall: SEAT.y + (high - low.y) * k };
}
