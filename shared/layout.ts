/** World layout in metres, used by the browser and checked again by the server. +Y is up, and the screen faces +Z. */
export const SCREEN = { width: 26, height: 14.625, x: 0, y: 14.4, z: -40, curve: 1.5 } as const;
/** The two buildings stand right beside the parked cars: gas station on the right, snack bar behind the back row. */
export const SNACK_BAR = { x: 23.2, z: 18.2, turn: -2.05 } as const;
export const GAS_STATION = { x: 31.1, z: -8.9, turn: -1.35 } as const;
/** The film projector stands behind the back row. */
export const PROJECTOR = { x: -7, z: 17 } as const;
/** How far from the middle of the lot a visitor may walk. */
export const WALK_RADIUS = 56;
export const WALK_SPEED = 5;
/** With Shift held, or the phone joystick pushed all the way. */
export const RUN_SPEED = 8.5;
/** Where people first stand, in a loose crowd just inside the gate. */
export const ARRIVE = { x: 3, z: 25 } as const;

/**
 * The snack bar's terrace, measured from the snack bar: a wooden deck whose two front corners
 * are cut off. A low stone wall closes it in, except in the middle of the front and at the back.
 */
export const SNACK_DECK = { lift: 0.18, half: 9.6, back: -4.9, bend: 7.6, front: 11.3, frontHalf: 6.2, opening: 3.5, wallFrom: 4.3 } as const;

/** The kitchen behind the snack bar, measured from the snack bar, and the way into it. */
export const SNACK_KITCHEN = { left: -6.4, right: 4.6, back: -8.7, front: -3.58, door: { from: -5.93, to: -4.87, top: 2.38 } } as const;
/** The ice cream van, near the snack bar on the side of the gate. It sells from its right side. */
export const ICE_VAN = { x: 13.2, z: 31, turn: 2.51 } as const;

/** True inside the snack bar and its kitchen, where only staff may go. */
export function insideSnackBar(x: number, z: number) {
  const dx = x - SNACK_BAR.x;
  const dz = z - SNACK_BAR.z;
  const c = Math.cos(SNACK_BAR.turn);
  const s = Math.sin(SNACK_BAR.turn);
  const [lx, lz] = [dx * c - dz * s, dx * s + dz * c];
  if (Math.abs(lx) < 7.2 && Math.abs(lz) < 2.9) return true;
  const k = SNACK_KITCHEN;
  return lx > k.left && lx < k.right && lz > k.back && lz < k.front;
}

// ---- The crew's terrace ----
/**
 * A rocky hill on the left of the lot where staff, admins and the owner park and
 * watch. Measured in its own directions: +X is right and -Z faces the screen.
 * Its sides slope down gradually; the gentlest side, towards `path`, is the way up.
 */
export const TERRACE = { x: -39.5, z: 4.5, turn: -0.728, height: 3, path: { turn: 0.12, half: 2 } } as const;
export type CrewCar = 'vesper' | 'comet' | 'regent';
export type LotCar = 'convertible' | 'coupe' | 'pickup';
/** The eight cars, in two rows. */
export const CREW_CARS: readonly { type: CrewCar; x: number; z: number }[] = [
  { type: 'vesper', x: -6.6, z: -4.9 }, { type: 'comet', x: -2.2, z: -4.9 }, { type: 'comet', x: 2.2, z: -4.9 }, { type: 'vesper', x: 6.6, z: -4.9 },
  { type: 'regent', x: -6.6, z: 2.3 }, { type: 'comet', x: -2.2, z: 2.1 }, { type: 'vesper', x: 2.2, z: 2.1 }, { type: 'regent', x: 6.6, z: 2.3 },
];
/** From the terrace's own directions to the world. */
export function fromTerrace(lx: number, lz: number) {
  const c = Math.cos(TERRACE.turn);
  const s = Math.sin(TERRACE.turn);
  return { x: TERRACE.x + lx * c + lz * s, z: TERRACE.z - lx * s + lz * c };
}
export function toTerrace(x: number, z: number) {
  const c = Math.cos(TERRACE.turn);
  const s = Math.sin(TERRACE.turn);
  const dx = x - TERRACE.x;
  const dz = z - TERRACE.z;
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}
/** How far the flat top reaches in one direction. It is uneven, like real rock. */
export function hillTop(a: number) {
  const c = Math.cos(a) / 10.7;
  const s = Math.sin(a) / 9.5;
  return Math.pow(c ** 4 + s ** 4, -0.25) + 0.55 + 0.35 * Math.sin(3 * a + 1) + 0.25 * Math.sin(5 * a + 2.2) + 0.15 * Math.sin(9 * a + 0.7);
}
/** How wide the slope below it is. */
export function hillSlope(a: number) {
  const d = a - TERRACE.path.turn;
  const off = d - Math.PI * 2 * Math.round(d / (Math.PI * 2));
  return 8.4 + 0.9 * Math.sin(2 * a + 0.6) + 0.5 * Math.sin(5 * a) + 6 * Math.exp(-((off / 0.5) ** 2));
}
/** How far down the hill a spot is: 0 or less on the flat top, 1 at the foot. */
export function downHill(lx: number, lz: number) {
  const a = Math.atan2(lz, lx);
  return (Math.hypot(lx, lz) - hillTop(a)) / hillSlope(a);
}
/** Boulders close off the upper half of the hill here, except at the gate on the path. */
export const CREW_LINE = 0.5;
/** The gate's distance from the middle of the terrace, along the path. */
export const CREW_GATE = hillTop(TERRACE.path.turn) + hillSlope(TERRACE.path.turn) * CREW_LINE;

/** Height of the hill at a spot in its own directions. */
export function hillHeight(lx: number, lz: number) {
  const t = Math.min(1, Math.max(0, downHill(lx, lz)));
  return TERRACE.height * (1 - t * t * (3 - 2 * t));
}
/** Height of the terrace hill at a spot, and 0 everywhere else. */
export function terraceHeight(x: number, z: number) {
  const { lx, lz } = toTerrace(x, z);
  return lx * lx + lz * lz > 800 ? 0 : hillHeight(lx, lz);
}
/** True on the upper part of the hill, where only the crew may go. */
export function onTerrace(x: number, z: number) {
  const { lx, lz } = toTerrace(x, z);
  return downHill(lx, lz) < CREW_LINE;
}
/** A spot on the path, this far from the middle of the terrace and this far to its right. */
export function onPath(far: number, right = 0) {
  const c = Math.cos(TERRACE.path.turn);
  const s = Math.sin(TERRACE.path.turn);
  return { x: far * c - right * s, z: far * s + right * c };
}

// ---- Every car, and every place to sit ----
export type CarType = CrewCar | LotCar;
export const CAR_LENGTH: Record<CarType, number> = { vesper: 4.7, comet: 4.8, regent: 5.7, convertible: 5.5, coupe: 5.3, pickup: 5.1 };
export interface ParkedCar { type: CarType; x: number; y: number; z: number; turn: number; /** For a car parked sideways: which of its sides, left (-1) or right (1), faces the screen. */ side?: 1 | -1; /** Only staff, admins and the owner may sit in it. */ crew?: boolean }

/** Meters from one parking bay to the next. */
export const BAY = 4.2;
/** Thirty bays in four curved rows, all facing the screen, kept close so nothing is a long walk away. */
export const BAYS: readonly { x: number; z: number; turn: number }[] = [[25, 6], [32, 7], [39, 8], [46, 9]].flatMap(([r, count]) => Array.from({ length: count }, (_, i) => {
  const a = ((i - (count - 1) / 2) * BAY) / r;
  return { x: Math.sin(a) * r, z: SCREEN.z + Math.cos(a) * r, turn: a };
}));
const EMPTY = new Set([2, 7, 12, 17, 19, 20, 21, 24, 26, 27, 28]);
const KINDS: readonly LotCar[] = ['coupe', 'convertible', 'pickup', 'coupe', 'convertible'];
const CHOSEN: Record<number, LotCar> = { 18: 'convertible', 16: 'coupe', 25: 'coupe' };
/**
 * Cars parked sideways, so people can sit along the hood or the edge of the roof and face
 * the movie. 1 points the nose to the right and -1 to the left; then how far it moves over
 * to make room.
 */
const SIDEWAYS: Record<number, [nose: 1 | -1, shift: number]> = { 0: [1, -1.15], 5: [-1, 1.15], 11: [-1, 1.4], 13: [1, -1.15], 18: [1, 1.4], 25: [-1, 0] };
function parked(i: number): ParkedCar {
  const b = BAYS[i];
  const type = CHOSEN[i] ?? KINDS[i % KINDS.length];
  // Nobody parks perfectly straight.
  const lean = Math.sin(i * 12.9) * 0.035;
  const [nose, shift] = SIDEWAYS[i] ?? [0, 0];
  if (!nose) return { type, x: b.x, y: 0, z: b.z, turn: b.turn + lean };
  return { type, x: b.x + Math.cos(b.turn) * shift, y: 0, z: b.z - Math.sin(b.turn) * shift, turn: b.turn + lean - (nose * Math.PI) / 2, side: nose === 1 ? -1 : 1 };
}
/** Parked between two rows of pumps, a little askew so that people on its hood face the movie. */
function atPump(): ParkedCar {
  const [x, z] = [-5.2, 7.3];
  const c = Math.cos(GAS_STATION.turn);
  const s = Math.sin(GAS_STATION.turn);
  return { type: 'convertible', x: GAS_STATION.x + x * c + z * s, y: 0, z: GAS_STATION.z - x * s + z * c, turn: GAS_STATION.turn + Math.PI / 2 + 0.15 };
}
/** The crew's eight cars first, then the parking lot, then one customer at the pumps. */
export const CARS: readonly ParkedCar[] = [
  ...CREW_CARS.map((c) => ({ type: c.type, ...fromTerrace(c.x, c.z), y: TERRACE.height + 0.07, turn: TERRACE.turn, crew: true })),
  ...BAYS.flatMap((_, i) => (EMPTY.has(i) ? [] : [parked(i)])),
  atPump(),
];

export type SeatKind = 'in' | 'hood' | 'roof' | 'back' | 'stool';
/**
 * Places on each car, from its middle; +X is right and -Z is the front. Heights are where
 * the feet of the sitting pose go, half a meter below the seat. `tall` is the room under a roof.
 */
type Spot = { kind: SeatKind; x: number; y: number; z: number; tall?: number };
const pair = (kind: SeatKind, x: number, y: number, z: number, tall?: number): Spot[] => [-1, 1].map((s) => ({ kind, x: s * x, y, z, tall }));
export const SPOTS: Record<CarType, readonly Spot[]> = {
  vesper: [...pair('in', 0.35, -0.11, 0.1, 1.17), ...pair('hood', 0.4, 0.06, -2.15), ...pair('roof', 0.3, 0.7, -0.42)],
  comet: [...pair('in', 0.4, -0.02, 0.29), ...pair('hood', 0.38, 0.25, -2.2), { kind: 'back', x: 0, y: 0.5, z: 0.72 }],
  regent: [...pair('in', 0.44, 0.12, 0.19), ...pair('in', 0.44, 0.13, 0.95), ...pair('hood', 0.42, 0.6, -2.72), ...pair('back', 0.42, 0.74, 1.3)],
  convertible: [...pair('in', 0.4, 0.13, 0.07), ...pair('in', 0.4, 0.13, 0.83), ...pair('hood', 0.4, 0.42, -2.68), ...pair('back', 0.38, 0.57, 1.06)],
  coupe: [...pair('in', 0.4, 0.13, 0.05, 1.36), ...pair('in', 0.4, 0.13, 0.85, 1.36), ...pair('hood', 0.4, 0.46, -2.58), ...pair('roof', 0.35, 1.13, -0.62)],
  pickup: [...pair('in', 0.4, 0.21, 0.03, 1.5), ...pair('hood', 0.4, 0.6, -2.48), ...pair('roof', 0.35, 1.31, -0.78), ...pair('back', 0.36, 0.6, 1.66)],
};

/** On a car parked sideways people sit along the side that faces the screen. */
function sideways(type: CarType, side: 1 | -1): Spot[] {
  const along = (kind: SeatKind, x: number, y: number, ...zs: number[]): Spot[] => zs.map((z) => ({ kind, x: side * x, y, z }));
  const inside = SPOTS[type].filter((p) => p.kind === 'in');
  if (type === 'coupe') return [...inside, ...along('hood', 0.94, 0.5, -1.4, -2.1), ...along('roof', 0.82, 1.12, -0.12, 0.62), ...along('back', 0.94, 0.53, 1.78, 2.34)];
  return [...inside, ...along('hood', 0.94, 0.49, -1.4, -2.1), ...along('back', 0.9, 0.56, 1.66)];
}

// ---- Tables with stools ----
export type TableStyle = 'lot' | 'snack';
export interface Table { style: TableStyle; x: number; y: number; z: number; turn: number }
export interface Stool { style: TableStyle; x: number; y: number; z: number; /** Where someone stands after getting up. */ out: { x: number; z: number } }
/** Empty bays that hold a table instead of a car. */
const TABLE_BAYS = [2, 7, 17, 20, 21, 27];
const moved = (from: { x: number; z: number; turn: number }, x: number, z: number) => ({ x: from.x + x * Math.cos(from.turn) + z * Math.sin(from.turn), z: from.z - x * Math.sin(from.turn) + z * Math.cos(from.turn) });
/** The three tables on the snack bar's terrace, measured from the snack bar. */
const SNACK_TABLES = [-5.1, 0, 5.1].map((x) => moved(SNACK_BAR, x, 8.25));
export const TABLES: readonly Table[] = [
  ...TABLE_BAYS.map((i) => ({ style: 'lot' as const, y: 0, ...BAYS[i] })),
  ...SNACK_TABLES.map((t) => ({ style: 'snack' as const, ...t, y: SNACK_DECK.lift, turn: SNACK_BAR.turn })),
];
export const STOOLS: readonly Stool[] = [
  // One on each side of a table, and one behind it.
  ...TABLES.filter((t) => t.style === 'lot').flatMap((t) => [[-1.14, 0.2], [0.16, 1.18], [1.14, 0.1]].map(([x, z]) => ({ style: 'lot' as const, ...moved(t, x, z), y: 0, out: moved(t, x * 1.58, z + (Math.abs(x) < 1 ? 0.8 : 0.35)) }))),
  ...TABLES.filter((t) => t.style === 'snack').flatMap((t) => [0.25, 0.75, 1.25, 1.75].map((k) => {
    const [x, z] = [Math.cos(k * Math.PI) * 1.24, Math.sin(k * Math.PI) * 1.24];
    return { style: 'snack' as const, ...moved(t, x, z), y: 0.17, out: moved(t, x * 1.62, z * 1.62) };
  })),
  // Along the counter, on the snack bar's own floor.
  ...Array.from({ length: 9 }, (_, i) => ({ style: 'snack' as const, ...moved(SNACK_BAR, -6.4 + i * 1.6, 4.62), y: 0.17, out: moved(SNACK_BAR, -6.4 + i * 1.6, 5.6) })),
];

/** The way to face to look at the movie. */
export const towardsScreen = (x: number, z: number) => Math.atan2(x - SCREEN.x, z - SCREEN.z);

export interface SeatPlace { kind: SeatKind; x: number; y: number; z: number; /** Which way the body faces. */ turn: number; tall?: number; /** Its place in CARS, or -1 for a stool. */ car: number; /** Where someone stands after getting off. */ out: { x: number; z: number } }
export const SEATS: readonly SeatPlace[] = [
  ...CARS.flatMap((car, n) => (car.side ? sideways(car.type, car.side) : SPOTS[car.type]).map((p) => {
    const beside = car.side && p.kind !== 'in' ? car.side * 1.66 : (p.x < 0 ? -1 : 1) * 1.66;
    return { ...p, ...moved(car, p.x, p.z), y: car.y + p.y, turn: car.turn - (car.side && p.kind !== 'in' ? (car.side * Math.PI) / 2 : 0), car: n, out: moved(car, beside, Math.max(-1.6, Math.min(1.5, p.z + 0.1))) };
  })),
  // The seat itself is a little behind the feet of the sitting pose.
  ...STOOLS.map((s) => {
    const turn = towardsScreen(s.x, s.z);
    return { kind: 'stool' as const, x: s.x - Math.sin(turn) * 0.29, y: s.y + 0.29, z: s.z - Math.cos(turn) * 0.29, turn, car: -1, out: s.out };
  }),
];
/** Meters from a spot to the side of a car. */
export function carGap(car: ParkedCar, x: number, z: number) {
  const c = Math.cos(car.turn);
  const s = Math.sin(car.turn);
  const dx = x - car.x;
  const dz = z - car.z;
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - 1), Math.max(0, Math.abs(dx * s + dz * c) - CAR_LENGTH[car.type] / 2));
}
/** How close to a car or a stool someone must be to sit there. */
export const CAR_REACH = 1.7;
/** Meters from someone to what a seat belongs to: its car, or the stool. */
export const seatGap = (seat: SeatPlace, x: number, z: number) => (seat.car < 0 ? Math.max(0, Math.hypot(seat.x - x, seat.z - z) - 0.3) : carGap(CARS[seat.car], x, z));
