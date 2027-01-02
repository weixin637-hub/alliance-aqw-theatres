/**
 * The cooks' moves, shared by the script that works out their arms and by the kitchen, which
 * moves the patty and the rolling pin along with them. All moments are shares of one round.
 */
/** The board's height above the floor, the dough on it, and the pin: how thick it is, half its length, and where its handles are held. */
export const ROLL = { seconds: 2.4, reach: 0.11, far: 0.5, board: 0.93, dough: 0.022, r: 0.045, half: 0.24, grip: 0.45 } as const;
export const STIR = { seconds: 2, r: 0.036 } as const;
export const WASH = { seconds: 2.4 } as const;
/** How far forward of the middle the pin is. */
export const pinAt = (t: number) => ROLL.far + Math.sin(t * Math.PI * 2) * ROLL.reach;

// ---- Flipping a burger ----
/**
 * Measures in meters, from where the cook stands: `top` is the height of the griddle, `far` how
 * far away the patty lies. The turner's blade is bent up from its handle by `bend`.
 */
export const FLIP = { seconds: 3.4, top: 0.9375, far: 0.58, x: -0.03, thick: 0.026, blade: 0.12, thin: 0.003, neck: 0.225, bend: 0.65, toss: 0.34, land: 0.58, high: 0.3 } as const;
/** Something's height, how far forward it is, and how much its far edge is raised. */
export interface Pose { y: number; z: number; tilt: number }
const flat = FLIP.top + FLIP.thin / 2 + 0.0045;
const lying = FLIP.top + FLIP.thick / 2 + 0.001;
const over = lying + FLIP.thick / 2 + FLIP.thin / 2 + 0.0015;
/** The middle of the blade at certain moments: down in front of the patty, flat under it, up with a flick, away while it flies, then a press from above. */
const KEYS: [at: number, y: number, z: number, tilt: number][] = [
  [0, flat + 0.09, 0.4, -0.1], [0.07, flat, 0.43, 0], [0.2, flat, 0.575, 0], [0.24, flat, 0.575, 0], [0.34, flat + 0.15, 0.55, 0.55], [0.42, flat + 0.16, 0.44, 0.2], [0.5, flat + 0.1, 0.4, -0.05],
  [0.62, flat + 0.1, 0.4, -0.05], [0.7, over + 0.07, 0.55, 0], [0.75, over, 0.575, 0], [0.83, over, 0.575, 0], [0.89, over + 0.07, 0.55, 0], [1, flat + 0.09, 0.4, -0.1],
];
export function bladeAt(t: number): Pose {
  const i = Math.max(1, KEYS.findIndex(([at]) => at >= t));
  const [a, b] = [KEYS[i - 1], KEYS[i]];
  const k = (t - a[0]) / (b[0] - a[0]);
  const e = k * k * (3 - 2 * k);
  return { y: a[1] + (b[1] - a[1]) * e, z: a[2] + (b[2] - a[2]) * e, tilt: a[3] + (b[3] - a[3]) * e };
}
/** The patty rides on the blade, turns over once in the air, and lies on the griddle the rest of the time. */
export function pattyAt(t: number): Pose {
  const riding = (at: number): Pose => {
    const b = bladeAt(at);
    const up = FLIP.thick / 2 + FLIP.thin / 2 + 0.0015;
    return { y: b.y + Math.cos(b.tilt) * up, z: b.z - Math.sin(b.tilt) * up + (FLIP.far - 0.575) * Math.cos(b.tilt), tilt: b.tilt };
  };
  if (t < 0.07 || t >= FLIP.land) return { y: lying, z: FLIP.far, tilt: 0 };
  // The blade slips under it and lifts it by its own thickness.
  if (t < 0.2) return { y: lying + (riding(0.2).y - lying) * Math.min(1, (t - 0.07) / 0.05), z: FLIP.far, tilt: 0 };
  if (t < FLIP.toss) return riding(t);
  const from = riding(FLIP.toss);
  const k = (t - FLIP.toss) / (FLIP.land - FLIP.toss);
  return { y: from.y + (lying - from.y) * k + 4 * k * (1 - k) * FLIP.high, z: from.z + (FLIP.far - from.z) * k, tilt: from.tilt + (Math.PI * 2 - from.tilt) * k };
}
