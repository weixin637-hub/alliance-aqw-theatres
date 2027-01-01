/**
 * What a character can look like, as one short text such as `elf.f.2.ranger.3.1.4`
 * or `mike.5`. The browser draws it and the server checks it, so both use this list.
 */
export const PEOPLE = ['human', 'elf', 'orc'] as const;
export const BEASTS = ['puglin', 'imp', 'skeleton_a', 'skeleton_b', 'lycan', 'hellwarden', 'tidebreaker'] as const;
export const MECHS = ['leela', 'mike', 'stan', 'george'] as const;
export const OUTFITS = ['peasant', 'ranger'] as const;
export const SKINS = { human: 2, elf: 3, orc: 3 } as const;
export const OUTFIT_COLORS = 3;
export const BEAST_COLORS = 3;
export const MECH_COLORS = 5;
export const HAIR = ['#4a3226', '#1d191d', '#8f5a30', '#e0b25c', '#c8502e', '#b9b4bd', '#e86f9c', '#3fb5ae', '#5b78d6', '#8d5bc0'] as const;

export type Build = 'm' | 'f';
export interface PersonChoice {
  kind: (typeof PEOPLE)[number];
  build: Build;
  /** Skin, outfit color and hair start at 1, 1 and 0. */
  skin: number;
  outfit: (typeof OUTFITS)[number];
  color: number;
  hood: boolean;
  hair: number;
}
export interface SimpleChoice {
  kind: (typeof BEASTS)[number] | (typeof MECHS)[number];
  color: number;
}
export type Choice = PersonChoice | SimpleChoice;

const has = <T extends string>(list: readonly T[], v: string): v is T => (list as readonly string[]).includes(v);
export const isPerson = (c: Choice): c is PersonChoice => has(PEOPLE, c.kind);
export const isMech = (kind: string): kind is (typeof MECHS)[number] => has(MECHS, kind);

export function writeLook(c: Choice) {
  return isPerson(c) ? [c.kind, c.build, c.skin, c.outfit, c.color, c.hood ? 1 : 0, c.hair].join('.') : `${c.kind}.${c.color}`;
}
const whole = (v: string | undefined, lo: number, hi: number) => (v !== undefined && /^\d{1,2}$/.test(v) && +v >= lo && +v <= hi ? +v : undefined);

/** Reads a look, or returns undefined when any part of it doesn't exist. */
export function readLook(text: unknown): Choice | undefined {
  if (typeof text !== 'string' || text.length > 40) return;
  const [kind, ...p] = text.split('.');
  if (has(PEOPLE, kind)) {
    const [build, , outfit] = p;
    const skin = whole(p[1], 1, SKINS[kind]);
    const color = whole(p[3], 1, OUTFIT_COLORS);
    const hood = whole(p[4], 0, 1);
    const hair = whole(p[5], 0, HAIR.length - 1);
    if (p.length !== 6 || (build !== 'm' && build !== 'f') || !has(OUTFITS, outfit) || skin === undefined || color === undefined || hood === undefined || hair === undefined) return;
    return { kind, build, skin, outfit, color, hood: hood === 1, hair };
  }
  if (!has(BEASTS, kind) && !has(MECHS, kind)) return;
  const color = whole(p[0], 1, isMech(kind) ? MECH_COLORS : BEAST_COLORS);
  return p.length === 1 && color !== undefined ? { kind, color } : undefined;
}
