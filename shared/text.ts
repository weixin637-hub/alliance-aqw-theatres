/**
 * Makes a name or a chat message safe to show: no control, invisible or
 * direction-changing characters, and at most `max` visible characters.
 */
export function cleanText(raw: unknown, max = 32): string {
  if (typeof raw !== 'string') return '';
  const safe = raw
    .normalize('NFC')
    // Line breaks become spaces before the invisible characters go.
    .replace(/\s+/g, ' ')
    // Joiners (200C, 200D) stay, because emoji families and some languages need them.
    .replace(/[\p{Cc}\p{Cs}\p{Co}\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF9-\uFFFC]/gu, '')
    .replace(/(\p{M}{3})\p{M}+/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(safe)];
  const text = parts.slice(0, max).map((p) => p.segment).join('').trim();
  // A name made only of joiners would look empty.
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(text) ? text : '';
}
export const isDiscordId = (v: unknown): v is string => typeof v === 'string' && /^\d{17,20}$/.test(v);
