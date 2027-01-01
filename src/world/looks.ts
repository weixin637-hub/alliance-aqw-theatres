import files from 'virtual:avatars';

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
}

const HAIR = ['#ffffff', '#ffd08a', '#ff9a6a', '#8a7a9a', '#b8c8ff', '#ff9ac8', '#9fe0c8'];
const BEASTS = ['imp', 'puglin', 'lycan', 'skeleton_a', 'skeleton_b', 'hellwarden', 'tidebreaker'];
const MECHS = ['george', 'leela', 'mike', 'stan'];
/** Colors whose picture has no glow. */
const NO_GLOW = ['skeleton1', 'tidebreaker1', 'tidebreaker2', 'hellwarden3'];
const WIDE: Record<string, number> = { puglin: 0.36, lycan: 0.5, hellwarden: 0.46, tidebreaker: 0.75, george: 0.6, leela: 0.5, mike: 0.6, stan: 0.55 };

export function person(g: 'm' | 'f', race: 'human' | 'elf' | 'orc', skin: number, outfit: 'peasant' | 'ranger', color: number, hood: boolean, hair: string): Omit<Look, 'size'> {
  const human = race === 'human';
  const own = human ? 'people' : race;
  const who = human ? g : `${g}_${race}`;
  const pic = human ? `${g}_skin${1 + (skin % 2)}` : `${g}_${race}${1 + (skin % 3)}`;
  const cloth = { pack: 'people', pic: `${outfit}${color}`, bumps: `${outfit}_n`, metal: `${outfit}_o`, light: 1.9 };
  const pieces: Piece[] = [
    { pack: own, part: `${who}_head`, pic, bumps: human ? `${g}_skin_n` : undefined, rough: 0.55 },
    { pack: own, part: `${who}_eyes`, pic: human ? 'eye' : `eye_${race}`, rough: 0.25, near: true },
    { ...cloth, part: `${g}_${outfit}` },
  ];
  // This shirt has short sleeves, so the arms show.
  if (g === 'm' && outfit === 'peasant') pieces.push({ pack: own, part: `${who}_arms`, pic, rough: 0.55 });
  if (human) pieces.push({ pack: own, part: `${g}_brows`, pic: `${g}_hair`, tint: hair, near: true, double: true });
  if (hood && outfit === 'ranger') pieces.push({ ...cloth, part: `${g}_hood` });
  else pieces.push({ pack: own, part: `${who}_hair`, pic: human ? `${g}_hair` : 'wild_hair', tint: hair, double: true });
  return { kind: race, rig: g, pack: 'people', pieces, wide: 0.34 };
}
export function beast(name: string, color: number): Omit<Look, 'size'> {
  const pack = name.replace(/_[ab]$/, '');
  const pic = `${pack}${color}`;
  const glow = NO_GLOW.includes(pic) ? undefined : `${pic}_e`;
  return { kind: name, rig: name, pack, pieces: [{ pack, part: `${name}_body`, pic, bumps: `${pack}_n`, metal: `${pic}_o`, glow, light: 1.6 }], wide: WIDE[name] ?? 0.34 };
}
export function mech(name: string, color: number): Omit<Look, 'size'> {
  return { kind: name, rig: name, pack: name, pieces: [{ pack: name, part: `${name}_body`, pic: `${name}${color}`, rough: 0.55, light: 1.4 }], wide: WIDE[name] };
}

/**
 * A character for someone who hasn't chosen one yet. It follows from their
 * number alone, so everyone sees the same one, on every visit.
 */
export function lookOf(seed: number): Look {
  let s = (seed ^ 0x5bd1e995) >>> 0;
  const roll = (n: number) => {
    s = Math.imul(s ^ (s >>> 15), 2_246_822_519) >>> 0;
    s = Math.imul(s ^ (s >>> 13), 3_266_489_917) >>> 0;
    return ((s ^ (s >>> 16)) >>> 0) % n;
  };
  const size = 0.95 + roll(9) / 100;
  const kind = roll(100);
  const made = ((): Omit<Look, 'size'> => {
    if (kind < 15) return mech(MECHS[roll(MECHS.length)], 1 + roll(5));
    if (kind < 40) {
      const name = BEASTS[roll(BEASTS.length)];
      if (name.replace(/_[ab]$/, '') in files) return beast(name, 1 + roll(3));
    }
    const race = kind >= 80 ? (kind < 90 ? 'elf' : 'orc') : 'human';
    return person(roll(2) ? 'm' : 'f', race in files ? race : 'human', roll(6), roll(2) ? 'peasant' : 'ranger', 1 + roll(3), roll(4) === 0, HAIR[roll(HAIR.length)]);
  })();
  return { ...made, size };
}
