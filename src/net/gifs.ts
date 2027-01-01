import { readGif, type Gif } from '../../shared/protocol.ts';

/** KLIPY's rules ask for searches to come straight from each visitor's browser, never through our server. */
const API = 'https://api.klipy.com/api/v1';
const PER_PAGE = 24;

interface File { url?: string; width?: number; height?: number }
type Sizes = Record<string, Record<string, File | undefined> | undefined>;
interface Reply { data?: { data?: { type?: string; title?: string; file?: Sizes }[]; has_next?: boolean } }
export interface Found { gif: Gif; /** A tiny version for the picker. */ small: string; smallStill: string }
export interface Page { found: Found[]; more: boolean }

/** Repeating a search in the same visit costs nothing. */
const known = new Map<string, Page>();

/** Searches for GIFs, or returns the popular ones when `q` is empty. Throws an Error with words fit to show. */
export async function findGifs(key: string, q: string, page = 1): Promise<Page> {
  const name = `${page} ${q.toLowerCase()}`;
  const before = known.get(name);
  if (before) return before;
  const ask = new URLSearchParams({ page: String(page), per_page: String(PER_PAGE), content_filter: 'high', format_filter: 'webp,jpg' });
  if (q) ask.set('q', q);
  let reply: Response;
  try {
    reply = await fetch(`${API}/${encodeURIComponent(key)}/gifs/${q ? 'search' : 'trending'}?${ask}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch {
    throw new Error('GIFs can’t be reached right now.');
  }
  if (reply.status === 429) throw new Error('Too many GIF searches this hour. Try again later.');
  if (!reply.ok) throw new Error('GIFs aren’t working right now. Try again later.');
  const { data } = (await reply.json().catch(() => ({}))) as Reply;
  const found: Found[] = [];
  for (const item of data?.data ?? []) {
    const { sm, xs } = item.file ?? {};
    const big = sm?.webp;
    const gif = readGif({ url: big?.url, still: sm?.jpg?.url, w: big?.width, h: big?.height, alt: item.title ?? '' });
    if (gif) found.push({ gif, small: xs?.webp?.url ?? gif.url, smallStill: xs?.jpg?.url ?? gif.still });
  }
  const result = { found, more: data?.has_next === true };
  known.set(name, result);
  return result;
}
