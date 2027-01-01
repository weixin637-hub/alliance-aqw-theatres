import type { Gif } from '../../shared/protocol.ts';
import { findGifs } from '../net/gifs.ts';
import { button, el } from './dom.ts';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
/** The size is known before the picture arrives, so nothing jumps. */
function picture(src: string, gif: Gif, maxWidth: number, maxHeight: number) {
  const k = Math.min(1, maxWidth / gif.w, maxHeight / gif.h);
  return el('img', { src, alt: gif.alt || 'GIF', width: Math.max(1, Math.round(gif.w * k)), height: Math.max(1, Math.round(gif.h * k)), referrerPolicy: 'no-referrer', decoding: 'async' });
}

/** The GIF search under the chat. Nothing loads from KLIPY until someone opens it. */
export class GifPicker {
  readonly node: HTMLElement;
  // KLIPY asks for exactly these words here.
  private readonly field = el('input', { type: 'text', placeholder: 'Search KLIPY', maxLength: 50, autocomplete: 'off', enterKeyHint: 'search', attrs: { 'aria-label': 'Search KLIPY for a GIF' } });
  private readonly grid = el('div', { className: 'gifs' });
  private readonly status = el('p', { className: 'small', attrs: { role: 'status' } });
  private readonly more = button('More', () => void this.load(this.page + 1));
  private timer = 0;
  private page = 0;
  private turn = 0;
  private shown?: string;

  constructor(private readonly key: string, private readonly onPick: (gif: Gif) => void) {
    this.more.hidden = true;
    this.node = el('div', { className: 'picker', hidden: true }, this.field, this.status, this.grid, this.more, el('p', { className: 'small', textContent: 'Powered by KLIPY' }));
    this.field.addEventListener('input', () => {
      clearTimeout(this.timer);
      // A pause in typing, so one search isn't counted once per letter.
      this.timer = window.setTimeout(() => void this.search(), 600);
    });
    this.field.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      void this.search();
    });
  }
  show(open: boolean) {
    this.node.hidden = !open;
    clearTimeout(this.timer);
    if (!open) return;
    // On a phone the keyboard would cover the popular ones.
    if (!touch) this.field.focus();
    void this.search();
  }
  private async search() {
    clearTimeout(this.timer);
    if (this.field.value.trim() === this.shown) return;
    await this.load(1);
  }
  private async load(page: number) {
    const q = this.field.value.trim();
    const turn = ++this.turn;
    if (page === 1) this.grid.replaceChildren();
    this.more.hidden = true;
    this.status.textContent = 'Looking for GIFs…';
    try {
      const { found, more } = await findGifs(this.key, q, page);
      if (turn !== this.turn) return;
      this.shown = q;
      this.page = page;
      this.status.textContent = found.length || page > 1 ? '' : 'No GIFs found. Try another word.';
      this.more.hidden = !more || !found.length;
      this.grid.append(...found.map(({ gif, small, smallStill }) => {
        const b = button('', () => this.onPick(gif));
        const img = picture(calm ? smallStill : small, gif, 120, 84);
        img.loading = 'lazy';
        b.append(img);
        return b;
      }));
    } catch (error) {
      if (turn !== this.turn) return;
      this.shown = undefined;
      this.status.textContent = (error as Error).message;
    }
  }
}

/** One GIF in the chat. It can move, rest as a still picture, or wait unloaded for people who hide GIFs. */
export class GifView {
  readonly node = button('', () => this.set(this.state === 'play' ? 'still' : 'play'), 'gif');
  private state?: 'play' | 'still' | 'hidden';

  constructor(private readonly gif: Gif, show: boolean) {
    this.set(!show ? 'hidden' : calm ? 'still' : 'play');
  }
  /** Older GIFs stop, so a phone never has to move more than a few at once. */
  rest() {
    if (this.state === 'play') this.set('still');
  }
  hide(hidden: boolean) {
    if (hidden) this.set('hidden');
    else if (this.state === 'hidden') this.set('still');
  }
  private set(state: 'play' | 'still' | 'hidden') {
    if (state === this.state) return;
    this.state = state;
    this.node.className = `gif ${state}`;
    if (state === 'hidden') {
      this.node.textContent = 'Show GIF';
      return;
    }
    const img = picture(state === 'play' ? this.gif.url : this.gif.still, this.gif, 220, 150);
    img.onerror = () => this.node.replaceChildren('This GIF is no longer available.');
    this.node.replaceChildren(img);
  }
}
/** The copy above an avatar. */
export function bubbleGif(gif: Gif) {
  const img = picture(calm ? gif.still : gif.url, gif, 150, 110);
  img.onerror = () => img.replaceWith('GIF');
  return img;
}
