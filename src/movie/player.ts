import { RELAY_PREFIX, WATCH_DELAY_MS, type Level, type MovieState } from '../../shared/protocol.ts';
import { Link } from '../net/socket.ts';

export type Choice = 'auto' | Level;
interface Piece { level: Level; i: number; mime: string; init: Uint8Array<ArrayBuffer>; media: Uint8Array<ArrayBuffer> }

// iPhones have their own version of MediaSource.
const Source: typeof MediaSource | undefined = (self as { ManagedMediaSource?: typeof MediaSource }).ManagedMediaSource ?? self.MediaSource;

/** Receives the shared movie and keeps it at the same moment for everyone. */
export class Player {
  readonly video = document.createElement('video');
  state: MovieState = { t: 'state', show: 'off', stream: 0, host: '', title: '', levels: [], top: 'h', volume: 1 };
  onState?: (s: MovieState) => void;
  /** The browser wants one more tap before it will play sound. */
  onNeedTap?: () => void;
  onRefused?: () => void;
  choice: Choice = 'auto';
  readonly link: Link;

  private source?: MediaSource;
  private buffer?: SourceBuffer;
  private queue: Piece[] = [];
  private shape = '';
  private mime = '';
  private stream = -1;
  /** This computer's clock minus the server's, from the quickest message so far. */
  private offset = Infinity;
  private epoch = Infinity;
  private asked: Level = 'h';
  private stalls: number[] = [];
  private lowUntil = 0;
  private url = '';
  private jumped = 0;
  private playing = false;

  constructor() {
    const v = this.video;
    v.playsInline = true;
    v.disableRemotePlayback = true;
    v.className = 'movie-source';
    v.setAttribute('aria-hidden', 'true');
    document.body.append(v);
    v.addEventListener('waiting', () => this.stalled());
    this.link = new Link('/movie');
    this.link.onOpen = () => {
      this.asked = 'h';
      this.askLevel();
    };
    this.link.onText = (m) => this.heard(m as MovieState | { t: 'no' });
    this.link.onData = (d) => this.receive(d);
    setInterval(() => this.keepTime(), 250);
  }

  get supported() {
    return !!Source;
  }
  /** True when a picture is ready to show on the big screen. */
  get showing() {
    return this.state.show === 'live' && this.playing && this.video.readyState >= 2;
  }
  /** Seconds between this screen and the moment everyone should be at. */
  drift() {
    return this.video.currentTime - this.target();
  }
  get level() {
    return this.shape.slice(0, 1) as Level | '';
  }

  private heard(m: MovieState | { t: 'no' }) {
    if (m.t === 'no') return this.onRefused?.();
    if (m.now) this.offset = Math.min(this.offset, Date.now() - m.now);
    this.state = m;
    this.video.volume = m.volume;
    if (m.show === 'live' && m.stream !== this.stream) this.open(m.stream);
    if (m.show === 'off') this.close();
    this.askLevel();
    this.onState?.(m);
  }

  private open(stream: number) {
    this.close();
    this.stream = stream;
    if (!Source) return;
    const source = new Source();
    this.source = source;
    this.url = URL.createObjectURL(source);
    this.video.src = this.url;
    source.addEventListener('sourceopen', () => this.pump(), { once: true });
  }
  private close() {
    this.queue = [];
    this.source = this.buffer = undefined;
    this.shape = this.mime = '';
    this.epoch = Infinity;
    this.stream = -1;
    this.playing = false;
    if (!this.url) return;
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    URL.revokeObjectURL(this.url);
    this.url = '';
  }

  private receive(data: ArrayBuffer) {
    const view = new DataView(data);
    this.offset = Math.min(this.offset, Date.now() - view.getFloat64(0));
    this.epoch = view.getFloat64(8);
    const level: Level = view.getUint8(RELAY_PREFIX) ? 'h' : 'l';
    const size = view.getUint16(RELAY_PREFIX + 1);
    const body = RELAY_PREFIX + 3 + size;
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, RELAY_PREFIX + 3, size))) as { i: number; mime: string; init: number };
    // Telling the relay how far we got lets it skip ahead for slow connections.
    if (head.i % 2 === 0) this.link.send({ t: 'a', i: head.i });
    this.queue.push({ level, i: head.i, mime: head.mime, init: new Uint8Array(data, body, head.init), media: new Uint8Array(data, body + head.init) });
    if (this.queue.length > 8) this.queue.shift();
    this.pump();
  }

  /** Hand pieces to the browser one at a time, in order. */
  private pump() {
    const { source } = this;
    if (!source || source.readyState !== 'open' || this.buffer?.updating || !this.queue.length) return;
    const piece = this.queue[0];
    try {
      if (!this.buffer) {
        if (!Source!.isTypeSupported(piece.mime)) return void this.queue.shift();
        this.buffer = source.addSourceBuffer(piece.mime);
        this.mime = piece.mime;
        this.buffer.addEventListener('updateend', () => this.pump());
      }
      const shape = piece.level + piece.mime;
      if (shape !== this.shape) {
        // A change of quality starts with new setup data.
        if (piece.mime !== this.mime) this.buffer.changeType(piece.mime);
        this.mime = piece.mime;
        this.shape = shape;
        this.buffer.appendBuffer(piece.init);
        return;
      }
      const old = this.video.currentTime - 12;
      if (this.buffer.buffered.length && this.buffer.buffered.start(0) < old - 8) {
        this.buffer.remove(0, old);
        return;
      }
      this.queue.shift();
      this.buffer.appendBuffer(piece.media);
    } catch (error) {
      console.warn('Movie piece skipped', error);
      this.queue.shift();
      // A broken buffer can't be repaired, so start it again from the next piece.
      if (source.readyState !== 'open' || this.video.error) this.open(this.stream);
    }
  }

  private target() {
    return (Date.now() - this.offset - this.epoch - WATCH_DELAY_MS) / 1000;
  }
  /** Small drifts are played off at a slightly different speed; big ones jump. */
  private keepTime() {
    const v = this.video;
    if (this.state.show !== 'live' || !this.buffer || !Number.isFinite(this.epoch + this.offset)) return;
    if (v.error) return this.open(this.stream);
    let want = this.target();
    const ranges = v.buffered;
    if (!ranges.length) return;
    const first = ranges.start(ranges.length - 1);
    const last = ranges.end(ranges.length - 1);
    if (want < first && first - want > 0.05) {
      if (this.playing) return;
      // Nothing that old is here yet; wait for the clock to reach what is.
      if (first - want > 4) want = first;
      else return;
    }
    if (want > last) return;
    const off = v.currentTime - want;
    if (!this.playing || Math.abs(off) > 1) {
      v.currentTime = want;
      this.jumped = performance.now();
    } else v.playbackRate = Math.abs(off) < 0.06 ? 1 : 1 - Math.sign(off) * Math.min(0.06, Math.abs(off) * 0.2);
    if (v.paused) this.play();
    this.playing = true;
  }

  /** Must also be called from a tap, because browsers keep sound off until then. */
  play() {
    this.video.play().catch((error: DOMException) => {
      if (error.name !== 'NotAllowedError' || this.video.muted) return;
      this.video.muted = true;
      this.video.play().catch(() => undefined);
      this.onNeedTap?.();
    });
  }
  unmute() {
    this.video.muted = false;
    if (this.video.src) this.play();
  }

  choose(c: Choice) {
    this.choice = c;
    this.askLevel();
  }
  private askLevel() {
    const want: Level = this.choice === 'auto' ? (Date.now() < this.lowUntil ? 'l' : 'h') : this.choice;
    if (want === this.asked) return;
    if (this.link.send({ t: 'q', l: want })) this.asked = want;
  }
  /** On Auto, a picture that keeps stopping drops to Low for a while. */
  private stalled() {
    // A jump always pauses for a moment; that isn't a slow connection.
    if (!this.playing || performance.now() - this.jumped < 2500) return;
    const now = Date.now();
    this.stalls = [...this.stalls.filter((t) => now - t < 20_000), now];
    if (this.stalls.length < 2 || this.choice !== 'auto') return;
    this.stalls = [];
    this.lowUntil = now + 90_000;
    this.askLevel();
    setTimeout(() => this.askLevel(), 90_500);
  }
}
