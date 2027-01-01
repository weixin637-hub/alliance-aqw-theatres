import { MAX_CHAT, MUTES, outranks, type ClientToRoom, type Gif, type Person, type Role, type RoomToClient, type Said } from '../../shared/protocol.ts';
import { cleanText } from '../../shared/text.ts';
import { button, el } from './dom.ts';
import { EMOJI } from './emoji.ts';
import { GifPicker, GifView } from './gifs.ts';

const KEEP = 200;
/** With the box closed, a new message shows this long over the view. */
const PEEK_MS = 9000;
/** This many of the newest GIFs move; older ones rest. */
const MOVING = 3;
/** Messages this close together from one person share a heading. */
const TOGETHER_MS = 120_000;
const BADGE: Partial<Record<Role, string>> = { staff: 'Staff', admin: 'Admin', owner: 'Owner' };
export const muteName = (min: number) => (min < 60 ? `${min} min` : min === 60 ? '1 hour' : `${min / 60} hours`);

interface Around {
  send(message: ClientToRoom): boolean;
  people: Map<number, Person>;
  self(): number;
  me: { role: Role; tools: boolean };
  /** Typing starts: hands the cursor back, and says whether the mouse was steering. */
  pause(): boolean;
  /** Typing ends: walking takes over again. */
  resume(steer: boolean): void;
  /** Without a key there is no GIF button, but GIFs from others still show. */
  gifKey?: string;
  showGifs: boolean;
  open: boolean;
  /** Someone opened or hid the box. `tall` is the one beside the full-screen movie. */
  onOpen(open: boolean, tall: boolean): void;
}
interface Line { node: HTMLLIElement; said: Said; own: boolean; gif?: GifView; /** The same person, even after a reconnection gives out new places. */ seed?: number }

/**
 * The chat box. It lives only in this tab: messages come straight from the
 * room, nobody stores them, and a newcomer starts with an empty box.
 */
export class Chat {
  private readonly lines = new Map<number, Line>();
  private readonly mutes = new Map<number, number>();
  private mutedUntil = 0;
  private unread = 0;
  /** Sent, but not back from the room yet. The room answers in order. */
  private waiting: string[] = [];
  private steered = false;
  /** How the small box was left, while the tall one stands beside the full-screen movie. */
  private small?: boolean;
  /** Keep showing the newest message, until someone scrolls up. */
  private following = true;
  private noteTimer = 0;
  private readonly tools: boolean;

  private readonly log = el('ol', { className: 'log', tabIndex: 0, attrs: { role: 'log', 'aria-label': 'Messages' } });
  private readonly empty = el('p', { className: 'small empty', textContent: 'No messages since you arrived. Chat isn’t saved, so it starts fresh on every visit.' });
  private readonly newest = button('New messages', () => this.toEnd(), 'newest');
  private readonly note = el('p', { className: 'note', attrs: { role: 'status' } });
  private readonly field = el('input', { type: 'text', maxLength: MAX_CHAT, autocomplete: 'off', enterKeyHint: 'send', attrs: { 'aria-label': 'Message' } });
  private readonly picker = el('div', { className: 'picker', hidden: true });
  private readonly smile = button('🙂', () => this.pick(!!this.picker.hidden), 'quiet smile');
  private readonly gifs?: GifPicker;
  private readonly gifButton?: HTMLButtonElement;
  private gifsShown: boolean;
  private readonly opener = button('Chat', () => this.show(true, true), 'opener');
  private readonly box: HTMLElement;

  constructor(hud: HTMLElement, private readonly around: Around) {
    this.tools = around.me.tools;
    this.gifsShown = around.showGifs;
    if (around.gifKey) {
      this.gifs = new GifPicker(around.gifKey, (gif) => this.sendGif(gif));
      this.gifButton = button('GIF', () => this.pick(false, !!this.gifs!.node.hidden), 'smile');
      this.gifButton.setAttribute('aria-expanded', 'false');
    }
    const send = button('Send', () => this.submit(), 'main');
    const form = el('div', { className: 'write' }, this.field, this.smile, this.gifButton, send);
    const clear = button('Clear', () => {
      if (!clear.dataset.sure) {
        clear.dataset.sure = '1';
        clear.textContent = 'Clear for everyone?';
        setTimeout(() => this.unsure(clear), 4000);
        return;
      }
      this.unsure(clear);
      this.ask({ t: 'clear' });
    }, 'quiet');
    this.box = el(
      'section', { id: 'chat', attrs: { 'aria-label': 'Chat' } },
      el('header', {}, el('h2', { textContent: 'Chat' }), this.tools && clear, button('Hide', () => this.show(false), 'quiet')),
      this.empty, this.log, this.newest, this.note, this.picker, this.gifs?.node, form,
    );
    this.smile.setAttribute('aria-label', 'Emoji');
    this.smile.setAttribute('aria-expanded', 'false');
    for (const g of EMOJI) {
      this.picker.append(el('h3', { textContent: g.title }), el('div', { className: 'grid' }, ...g.all.map((e) => {
        const b = button(e.char, () => this.insert(e.char));
        b.title = e.name;
        b.setAttribute('aria-label', e.name);
        return b;
      })));
    }
    // Pressing these must not take the phone's keyboard away.
    for (const node of [send, this.picker, this.smile]) node.addEventListener('mousedown', (e) => document.activeElement === this.field && e.preventDefault());

    // Typing must not walk the avatar.
    this.box.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key !== 'Escape') return;
      if (this.picker.hidden && (this.gifs?.node.hidden ?? true)) this.leave();
      else {
        this.pick(false);
        this.field.focus();
      }
    });
    this.field.addEventListener('keydown', (e) => {
      // Enter also confirms a word in Japanese, Chinese and Korean keyboards.
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      if (!this.field.value.trim()) return this.leave();
      this.submit();
      if (this.steered) this.leave();
    });
    this.field.addEventListener('input', () => {
      const left = MAX_CHAT - this.field.value.length;
      if (left <= 40) this.tell(`${left} characters left`);
      else if (!this.mutedUntil) this.tell('');
    });
    this.field.addEventListener('focus', () => this.prompt());
    this.field.addEventListener('blur', () => this.prompt());
    this.log.addEventListener('scroll', () => {
      this.following = this.atEnd();
      if (this.following) this.newest.hidden = true;
    });
    // The list gets shorter when emoji or GIFs open under it.
    new ResizeObserver(() => this.following && this.toEnd()).observe(this.log);
    addEventListener('keydown', (e) => {
      // A focused button keeps its own Enter.
      if (e.key !== 'Enter' || e.repeat || (e.target !== document.body && (e.target as HTMLElement).id !== 'world')) return;
      e.preventDefault();
      this.steered = this.around.pause();
      this.show(true, true);
    });
    document.getElementById('world')!.addEventListener('pointerdown', () => {
      this.steered = false;
      this.field.blur();
    });
    // A phone's keyboard covers the page instead of shrinking it, so move up by its height.
    const seen = window.visualViewport;
    const lift = () => {
      const hidden = seen ? Math.max(0, innerHeight - seen.height - seen.offsetTop) : 0;
      this.box.style.setProperty('--keyboard', `${seen && seen.scale > 1.01 ? 0 : Math.round(hidden)}px`);
      // A sideways phone with its keyboard up has room for the messages only.
      this.box.classList.toggle('short', hidden > 80 && seen!.height < 300);
      this.box.style.setProperty('--seen', `${Math.round(seen?.height ?? innerHeight)}px`);
    };
    seen?.addEventListener('resize', lift);
    seen?.addEventListener('scroll', lift);
    addEventListener('resize', lift);
    lift();

    hud.append(this.box, this.opener);
    this.newest.hidden = true;
    this.show(around.open);
    this.drawField();
  }

  /** Takes the messages that are about chat. */
  hear(m: RoomToClient) {
    if (m.t === 'in') this.waiting = [];
    else if (m.t === 'say') this.add(m);
    else if (m.t === 'gone') {
      if (m.i === undefined) for (const i of [...this.lines.keys()]) this.drop(i);
      else this.drop(m.i);
      this.regroup();
    } else if (m.t === 'fast') {
      this.giveBack(this.waiting.shift());
      this.tell('You’re writing very fast. Wait a moment, then send it again.', 4000);
    } else if (m.t === 'muted') {
      this.mutedUntil = m.ms ? Date.now() + m.ms : 0;
      if (m.ms) this.giveBack(this.waiting.pop());
      this.waiting = [];
      this.drawField();
    } else if (m.t === 'mutes') {
      this.mutes.clear();
      for (const { n, ms } of m.list) this.mutes.set(n, Date.now() + ms);
    }
  }
  /** Places are handed on, so a mute mark must not pass to the next person. */
  forget(n: number) {
    this.mutes.delete(n);
  }
  get showGifs() {
    return this.gifsShown;
  }
  set showGifs(show: boolean) {
    this.gifsShown = show;
    for (const { gif } of this.lines.values()) gif?.hide(!show);
  }
  isMuted(n: number) {
    return (this.mutes.get(n) ?? 0) > Date.now();
  }
  mute(n: number, min: number) {
    this.ask({ t: 'mute', n, min });
  }

  /** Unsent words return to the box, unless something new is being written. */
  private giveBack(text = '') {
    if (!this.field.value) this.field.value = text;
  }
  private add(said: Said) {
    const own = said.n === this.around.self();
    if (own) this.waiting.shift();
    const stay = own || this.following;
    const node = el('li', { className: 'fresh' });
    const line: Line = { node, said, own, seed: this.around.people.get(said.n)?.seed, gif: said.gif && new GifView(said.gif, this.gifsShown) };
    const badge = BADGE[said.role];
    const time = new Date(said.i).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const more = (own || this.tools) && button('⋯', () => this.actions(line, more as HTMLButtonElement), 'more');
    if (more) more.setAttribute('aria-label', `Options for the message from ${said.name}`);
    if (more) more.setAttribute('aria-expanded', 'false');
    node.append(
      el('p', { className: 'by' }, el('bdi', { textContent: said.name }), el('span', { className: 'clan' }, said.tag, badge && el('b', { textContent: badge })), el('time', { textContent: time })),
      line.gif?.node ?? el('p', { className: 'text', dir: 'auto', textContent: said.text }),
      ...(more ? [more] : []),
    );
    this.log.append(node);
    this.lines.set(said.i, line);
    if (this.lines.size > KEEP) this.drop(this.lines.keys().next().value!);
    if (line.gif) [...this.lines.values()].filter((l) => l.gif).slice(0, -MOVING).forEach((l) => l.gif!.rest());
    this.regroup();
    setTimeout(() => node.classList.remove('fresh'), PEEK_MS);
    if (stay || !this.isOpen) this.toEnd();
    else this.newest.hidden = false;
    if (!this.isOpen && !own) this.count(this.unread + 1);
  }
  private drop(i: number) {
    this.lines.get(i)?.node.remove();
    this.lines.delete(i);
  }
  /** Hide repeated headings when one person writes several messages in a row. */
  private regroup() {
    let last: Said | undefined;
    for (const { node, said } of this.lines.values()) {
      const same = !!last && last.n === said.n && last.name === said.name && said.i - last.i < TOGETHER_MS;
      node.classList.toggle('same', same);
      last = said;
    }
    this.empty.hidden = this.lines.size > 0;
  }

  /** What can be done about one message. The room checks every one of these again. */
  private actions(line: Line, more: HTMLButtonElement) {
    const open = line.node.querySelector('.acts');
    this.log.querySelectorAll('.acts').forEach((a) => a.remove());
    this.log.querySelectorAll('.more').forEach((m) => m.setAttribute('aria-expanded', 'false'));
    if (open) return;
    const done = (m: ClientToRoom) => () => {
      row.remove();
      more.setAttribute('aria-expanded', 'false');
      this.ask(m);
    };
    const row = el('div', { className: 'acts' }, button('Delete', done({ t: 'erase', i: line.said.i })));
    // Only the same person, still inside, can be muted from here.
    const author = line.own || line.seed === undefined ? undefined : [...this.around.people.values()].find((p) => p.seed === line.seed && p.name === line.said.name);
    if (author && this.tools && outranks(this.around.me.role, author.role)) {
      if (this.isMuted(author.n)) row.append(button('Unmute', done({ t: 'mute', n: author.n, min: 0 })));
      else row.append(...MUTES.map((min) => button(`Mute ${muteName(min)}`, done({ t: 'mute', n: author.n, min }))));
    }
    line.node.append(row);
    more.setAttribute('aria-expanded', 'true');
    row.scrollIntoView({ block: 'nearest' });
  }

  private submit() {
    const text = cleanText(this.field.value, MAX_CHAT);
    if (!text || this.field.disabled) return;
    if (!this.ask({ t: 'say', text })) return;
    this.waiting.push(text);
    this.field.value = '';
    this.tell('');
  }
  private sendGif(gif: Gif) {
    if (!this.ask({ t: 'gif', gif })) return;
    this.waiting.push('');
    this.pick(false);
    this.tell('');
    if (this.steered) this.leave();
    else if (!matchMedia('(pointer: coarse)').matches) this.field.focus();
  }
  private ask(m: ClientToRoom) {
    const ok = this.around.send(m);
    if (!ok) this.tell('Not connected right now. Try again in a moment.', 4000);
    return ok;
  }
  private insert(char: string) {
    const f = this.field;
    if (f.disabled || f.value.length + char.length > MAX_CHAT) return;
    const at = f.selectionStart ?? f.value.length;
    f.setRangeText(char, at, f.selectionEnd ?? at, 'end');
    f.dispatchEvent(new Event('input'));
  }
  /** Opens the emoji, the GIFs or neither. */
  private pick(emoji: boolean, gifs = false) {
    this.picker.hidden = !emoji;
    this.smile.setAttribute('aria-expanded', String(emoji));
    this.gifs?.show(gifs);
    this.gifButton?.setAttribute('aria-expanded', String(gifs));
    this.box.classList.toggle('picking', gifs);
  }

  private get isOpen() {
    return this.box.classList.contains('open');
  }
  /** True while someone is writing or choosing something in the box. */
  get busy() {
    return this.box.contains(document.activeElement);
  }
  /** Moves the box beside the full-screen movie, open or hidden, or with nothing given, back to its corner. */
  beside(open?: boolean) {
    if (open === undefined ? this.small === undefined : this.small !== undefined) return;
    const next = open ?? this.small!;
    if (this.busy) (document.activeElement as HTMLElement).blur();
    this.small = open === undefined ? undefined : this.isOpen;
    this.set(next);
  }
  private show(open: boolean, write = false) {
    if (open !== this.isOpen) this.around.onOpen(open, this.small !== undefined);
    this.set(open, write);
  }
  private set(open: boolean, write = false) {
    this.box.classList.toggle('open', open);
    document.body.classList.toggle('chatting', open);
    this.opener.hidden = open;
    if (!open) {
      this.pick(false);
      if (this.box.contains(document.activeElement)) this.leave();
    }
    this.count(0);
    this.toEnd();
    if (write) this.field.focus();
  }
  /** Back to walking, the way it was before typing. */
  private leave() {
    this.pick(false);
    (document.activeElement as HTMLElement | null)?.blur();
    const steer = this.steered;
    this.steered = false;
    this.around.resume(steer);
  }
  private count(unread: number) {
    this.unread = unread;
    this.opener.textContent = unread ? `Chat (${unread > 99 ? '99+' : unread})` : 'Chat';
  }
  private atEnd() {
    return this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 40;
  }
  private toEnd() {
    this.following = true;
    this.log.scrollTop = this.log.scrollHeight;
    this.newest.hidden = true;
  }
  private tell(text: string, ms = 0) {
    clearTimeout(this.noteTimer);
    this.note.textContent = text;
    if (ms) this.noteTimer = window.setTimeout(() => (this.note.textContent = ''), ms);
  }
  private muteTimer = 0;
  private drawField() {
    clearTimeout(this.muteTimer);
    const left = this.mutedUntil - Date.now();
    const muted = left > 0;
    if (!muted) this.mutedUntil = 0;
    this.field.disabled = this.smile.disabled = muted;
    if (this.gifButton) this.gifButton.disabled = muted;
    this.prompt();
    if (!muted) return this.tell('');
    this.pick(false);
    const min = Math.ceil(left / 60_000);
    this.tell(`Staff muted you in chat. You can write again in ${min < 90 ? `${min} min` : `${Math.ceil(min / 60)} hours`}.`);
    this.muteTimer = window.setTimeout(() => this.drawField(), Math.min(left, 30_000) + 50);
  }
  private prompt() {
    const ready = document.activeElement === this.field || matchMedia('(pointer: coarse)').matches;
    this.field.placeholder = this.field.disabled ? 'You are muted' : ready ? 'Write a message' : 'Press Enter to chat';
  }
  private unsure(b: HTMLButtonElement) {
    delete b.dataset.sure;
    b.textContent = 'Clear';
  }
}
