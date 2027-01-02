import files from 'virtual:avatars';
import { BEASTS, HAIR, isMech, isPerson, MECHS, readLook, SKINS, type Choice, type PersonChoice } from '../../shared/looks.ts';

/** One shape with its picture. Each is drawn once for everyone who wears it. */
export interface Piece {
  pack: string;
  part: string;
  pic: string;
  /** Fine surface detail, metal and glow, left out on weaker devices. */
  bumps?: string;
  metal?: string;
  glow?: string;
  tint?: string;
  /** How much the dusk is lifted, so dark clothes still show. */
  light?: number;
  rough?: number;
  /** Too small to see from farther away. */
  near?: boolean;
  double?: boolean;
}
export interface Look {
  kind: string;
  /** Whose skeleton it moves with, and the file that skeleton is in. */
  rig: string;
  pack: string;
  pieces: Piece[];
  /** 1 is the size it was made. */
  size: number;
  /** Width of the soft shadow underneath. */
  wide: number;
  /** How a car seat fits them: a share of their size, and meters to raise them. */
  seat?: readonly [size: number, lift: number];
}

/** Colors whose picture has no glow. */
const NO_GLOW = ['skeleton1', 'tidebreaker1', 'tidebreaker2', 'hellwarden3'];
const WIDE: Record<string, number> = { puglin: 0.36, lycan: 0.5, hellwarden: 0.46, tidebreaker: 0.75, george: 0.6, leela: 0.5, mike: 0.6, stan: 0.55 };

/** Monsters too large or too small for a car seat as they are. */
const SEAT: Record<string, readonly [number, number]> = { tidebreaker: [0.56, 0.23], hellwarden: [0.92, 0.04], lycan: [0.95, 0.02], puglin: [1.05, 0.28], imp: [1, 0.04] };

function person({ kind: race, build: g, skin, outfit, color, hood, hair }: PersonChoice): Omit<Look, 'size'> {
  const human = race === 'human';
  const own = human ? 'people' : race;
  const who = human ? g : `${g}_${race}`;
  const pic = human ? `${g}_skin${skin}` : `${g}_${race}${skin}`;
  const cloth = { pack: 'people', pic: `${outfit}${color}`, bumps: `${outfit}_n`, metal: `${outfit}_o`, light: 1.9 };
  const pieces: Piece[] = [
    { pack: own, part: `${who}_head`, pic, bumps: human ? `${g}_skin_n` : undefined, rough: 0.55 },
    { pack: own, part: `${who}_eyes`, pic: human ? 'eye' : `eye_${race}`, rough: 0.25, near: true },
    { ...cloth, part: `${g}_${outfit}` },
  ];
  // This shirt has short sleeves, so the arms show.
  if (g === 'm' && outfit === 'peasant') pieces.push({ pack: own, part: `${who}_arms`, pic, rough: 0.55 });
  if (human) pieces.push({ pack: own, part: `${g}_brows`, pic: `${g}_hair`, tint: HAIR[hair], near: true, double: true });
  if (hood && outfit === 'ranger') pieces.push({ ...cloth, part: `${g}_hood` });
  else pieces.push({ pack: own, part: `${who}_hair`, pic: human ? `${g}_hair` : 'wild_hair', tint: HAIR[hair], double: true });
  return { kind: race, rig: g, pack: 'people', pieces, wide: 0.34 };
}
function beast(name: string, color: number): Omit<Look, 'size'> {
  const pack = name.replace(/_[ab]$/, '');
  const pic = `${pack}${color}`;
  const glow = NO_GLOW.includes(pic) ? undefined : `${pic}_e`;
  return { kind: name, rig: name, pack, pieces: [{ pack, part: `${name}_body`, pic, bumps: `${pack}_n`, metal: `${pic}_o`, glow, light: 1.6 }], wide: WIDE[name] ?? 0.34, seat: SEAT[name] };
}
function mech(name: string, color: number): Omit<Look, 'size'> {
  return { kind: name, rig: name, pack: name, pieces: [{ pack: name, part: `${name}_body`, pic: `${name}${color}`, rough: 0.55, light: 1.4 }], wide: WIDE[name] };
}

/** Is this kind's file part of this copy of the site? */
export const available = (kind: string) => kind === 'human' || kind.replace(/_[ab]$/, '') in files;

/**
 * A character for someone who hasn't chosen one yet. It follows from their
 * number alone, so everyone sees the same one, on every visit.
 */
export function guess(seed: number): Choice {
  let s = (seed ^ 0x5bd1e995) >>> 0;
  const roll = (n: number) => {
    s = Math.imul(s ^ (s >>> 15), 2_246_822_519) >>> 0;
    s = Math.imul(s ^ (s >>> 13), 3_266_489_917) >>> 0;
    return ((s ^ (s >>> 16)) >>> 0) % n;
  };
  const kind = roll(100);
  if (kind < 15) return { kind: MECHS[roll(MECHS.length)], color: 1 + roll(5) };
  if (kind < 40) {
    const beast = BEASTS[roll(BEASTS.length)];
    if (available(beast)) return { kind: beast, color: 1 + roll(3) };
  }
  const race = kind < 80 ? 'human' : kind < 90 ? 'elf' : 'orc';
  const who = available(race) ? race : 'human';
  return { kind: who, build: roll(2) ? 'm' : 'f', skin: 1 + roll(SKINS[who]), outfit: roll(2) ? 'peasant' : 'ranger', color: 1 + roll(3), hood: roll(4) === 0, hair: roll(HAIR.length) };
}
/** The choice behind someone's character: their own, or a guess. */
export function choiceOf(text: string | undefined, seed: number): Choice {
  const chosen = readLook(text);
  return chosen && available(chosen.kind) ? chosen : guess(seed);
}
export function dress(c: Choice, seed: number): Look {
  const made = isPerson(c) ? person(c) : isMech(c.kind) ? mech(c.kind, c.color) : beast(c.kind, c.color);
  // People differ a little in height.
  return { ...made, size: 0.95 + ((seed >>> 7) % 9) / 100 };
}

/** Sunny, who runs the dressing room: our own hat, bandana, star and belt over western clothes. */
export function sunny(): Look {
  const look = person({ kind: 'human', build: 'f', skin: 1, outfit: 'peasant', color: 1, hood: false, hair: 6 });
  const pieces = look.pieces.map((p) => (p.part === 'f_peasant' ? { ...p, tint: '#ffd9c2', light: 2.6 } : p));
  return { ...look, pieces: [...pieces, { pack: 'people', part: 'f_noon', pic: 'noon', rough: 0.6, double: true, light: 1.3 }], size: 1 };
}

/** The ice cream man: our own spectacles, paper hat, bow tie and apron over plain clothes. */
export function scoops(): Look {
  const look = person({ kind: 'human', build: 'm', skin: 1, outfit: 'peasant', color: 1, hood: false, hair: 5 });
  return { ...look, pieces: [...look.pieces, { pack: 'people', part: 'm_scoop', pic: 'noon', rough: 0.55, double: true, light: 1.3 }], size: 1 };
}

/**
 * Who does what in the kitchen: an elf stirs the soup, an imp flips the burgers, a puglin washes up and a
 * mech rolls the dough, all in hats and aprons of ours. Kinds whose files aren't part of this
 * copy of the site stay away, except that a human takes the elf's place.
 */
export function cookFor(job: 'stir' | 'flip' | 'wash' | 'roll'): Look | undefined {
  const extra = (pack: string, rig: string): Piece => ({ pack, part: `${rig}_cook`, pic: 'noon', rough: 0.6, double: true, light: 1.25 });
  const worker = (look: Omit<Look, 'size'>): Look => ({ ...look, pieces: [...look.pieces, extra(look.pack, look.rig)], size: 1 });
  if (job === 'stir') return worker(person({ kind: available('elf') ? 'elf' : 'human', build: 'f', skin: 2, outfit: 'peasant', color: 3, hood: false, hair: 4 }));
  if (job === 'roll') return worker(mech('mike', 2));
  const kind = job === 'flip' ? 'imp' : 'puglin';
  return available(kind) ? worker(beast(kind, 1)) : undefined;
}
