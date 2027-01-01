/** World layout in metres, used by the browser and checked again by the server. +Y is up, and the screen faces +Z. */
export const SCREEN = { width: 26, height: 14.625, x: 0, y: 14.4, z: -40, curve: 1.5 } as const;
/** The two buildings stand side by side on the right of the lot, gas station on the left. */
export const SNACK_BAR = { x: 34, z: 17, turn: -1.7 } as const;
export const GAS_STATION = { x: 36, z: -12.5, turn: -1.35 } as const;
export const BOOTH = { x: -7, z: 21, lensY: 4.3 } as const;
/** How far from the middle of the lot a visitor may walk. */
export const WALK_RADIUS = 56;
export const WALK_SPEED = 4.2;
/** Where people first stand, in a loose crowd just inside the gate. */
export const ARRIVE = { x: 3, z: 30 } as const;

/** True inside the snack bar's four walls, where only staff may go. */
export function insideSnackBar(x: number, z: number) {
  const dx = x - SNACK_BAR.x;
  const dz = z - SNACK_BAR.z;
  const c = Math.cos(SNACK_BAR.turn);
  const s = Math.sin(SNACK_BAR.turn);
  return Math.abs(dx * c - dz * s) < 7.2 && Math.abs(dx * s + dz * c) < 2.9;
}
