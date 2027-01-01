import { DurableObject } from 'cloudflare:workers';
import { CLOSE, HOLD_MS, KIND, readMovieMessage, readPiece, RELAY_PREFIX, SEGMENT_MS, type End, type Level, type MovieState } from '../shared/protocol.ts';
import { cleanText } from '../shared/text.ts';
import { record } from './db.ts';
import { isReady, securityLog, type Env } from './env.ts';
import type { Guest } from './room.ts';

interface Seat {
  id: string;
  name: string;
  ip: string;
  /** May control the movie. */
  movie: boolean;
  host: boolean;
  /** What this connection watches. A host's own connection watches nothing. */
  level: Level | 'none';
}
/** How far a viewer has got, so slow connections skip ahead instead of piling up here. */
interface Flow { sent: number; seen: number }

const KEEP = 3;
/** Pieces a viewer may be behind before the relay stops sending to them. Viewers report every second piece. */
const MAX_BEHIND = 7;

/**
 * Copies the host's shared screen to every viewer. It keeps the last few seconds
 * in memory for late arrivals and never writes any of the movie down.
 */
export class MovieRelay extends DurableObject<Env> {
  private readonly people = new Map<WebSocket, Seat>();
  private readonly flows = new Map<WebSocket, Flow>();
  private recent: Record<Level, Uint8Array[]> = { h: [], l: [] };
  private next: Record<Level, number> = { h: 0, l: 0 };
  /** Server time at which the show's clock read zero, from the fastest piece so far. */
  private epoch = Infinity;
  private state: MovieState = { t: 'state', show: 'off', stream: 0, host: '', title: '', levels: [], top: 'h', volume: 1 };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    for (const ws of ctx.getWebSockets()) {
      const seat = ws.deserializeAttachment() as Seat | null;
      if (seat) this.people.set(ws, seat);
    }
    void ctx.blockConcurrencyWhile(async () => {
      this.state = (await ctx.storage.get<MovieState>('state')) ?? this.state;
      this.epoch = (await ctx.storage.get<number>('epoch')) ?? Infinity;
    });
  }

  fetch(req: Request): Response {
    const guest = JSON.parse(req.headers.get('X-Guest') ?? 'null') as Guest | null;
    if (!guest) return new Response('Not allowed', { status: 403 });
    const { viewer, ip } = guest;
    const host = new URL(req.url).searchParams.get('as') === 'host';
    if (host && !viewer.movie) {
      securityLog('refused-host', { who: viewer.id, ip });
      return new Response('Not allowed', { status: 403 });
    }
    for (const [old, s] of [...this.people]) {
      if (s.id !== viewer.id || s.host !== host) continue;
      this.people.delete(old);
      shut(old, CLOSE.moved, 'Opened somewhere else');
    }
    const pair = new WebSocketPair();
    const ws = pair[1];
    this.ctx.acceptWebSocket(ws);
    const seat: Seat = { id: viewer.id, name: viewer.name, ip, movie: viewer.movie, host: false, level: host ? 'none' : 'h' };
    // A host connection only becomes the host when it starts a show.
    ws.serializeAttachment(seat);
    this.people.set(ws, seat);
    raw(ws, this.stateText());
    this.catchUp(ws, seat);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const seat = this.people.get(ws);
    if (!seat) return ws.close(CLOSE.left);
    if (typeof data !== 'string') return this.binary(ws, seat, new Uint8Array(data));
    const m = readMovieMessage(data);
    if (!m) return;
    if (m.t === 'a') {
      const f = this.flows.get(ws);
      if (f && m.i <= f.sent) f.seen = m.i;
      return;
    }
    if (m.t === 'q') {
      if (seat.level === m.l) return;
      seat.level = m.l;
      ws.serializeAttachment(seat);
      return this.catchUp(ws, seat);
    }
    if (!seat.movie) {
      securityLog('refused-movie-command', { who: seat.id, ip: seat.ip, command: m.t });
      return raw(ws, JSON.stringify({ t: 'no' }));
    }
    if (m.t === 'set') {
      if (m.volume !== undefined) this.state.volume = m.volume;
      if (m.top) this.state.top = m.top;
      return this.publish();
    }
    if (m.t === 'halt') return this.end(seat.name);
    if (m.t === 'levels') {
      if (!seat.host) return;
      this.state.levels = m.levels;
      return this.publish();
    }
    // start: the host promises they may show this film, and the promise is written down.
    if (!m.rights) return raw(ws, JSON.stringify({ t: 'no' }));
    for (const [other, s] of this.people) {
      if (!s.host || other === ws) continue;
      s.host = false;
      other.serializeAttachment(s);
      raw(other, JSON.stringify({ t: 'over', by: seat.name }));
    }
    seat.host = true;
    ws.serializeAttachment(seat);
    this.recent = { h: [], l: [] };
    this.next = { h: 0, l: 0 };
    this.epoch = Infinity;
    for (const f of this.flows.values()) f.sent = f.seen = 0;
    this.state = { ...this.state, show: 'live', stream: this.state.stream + 1, host: seat.name, title: cleanText(m.title, 80), levels: m.levels };
    this.publish();
    raw(ws, JSON.stringify({ t: 'go' }));
    await this.ctx.storage.deleteAlarm();
    if (isReady(this.env)) await record(this.env, seat.name, 'Started a movie', this.state.title || 'No title given');
  }

  private binary(ws: WebSocket, seat: Seat, data: Uint8Array) {
    // The ten-second upload check: count the bytes and throw them away.
    if (data[0] === KIND.test && seat.movie && data.length <= 262_144) return raw(ws, JSON.stringify({ t: 'got', n: data.length }));
    if (!seat.host) {
      securityLog('refused-video', { who: seat.id, ip: seat.ip });
      raw(ws, JSON.stringify({ t: 'no' }));
      return;
    }
    const piece = readPiece(data);
    if (!piece || piece.header.i < this.next[piece.level]) return;
    const { level, header } = piece;
    this.next[level] = header.i + 1;
    const now = Date.now();
    const epoch = Math.min(this.epoch, now - (header.s + header.d));
    if (epoch < this.epoch - 250 || this.epoch === Infinity) void this.ctx.storage.put('epoch', epoch);
    this.epoch = epoch;

    const out = new Uint8Array(RELAY_PREFIX + data.length - 1);
    const view = new DataView(out.buffer);
    view.setFloat64(0, now);
    view.setFloat64(8, this.epoch);
    out.set(data.subarray(1), RELAY_PREFIX);
    this.recent[level].push(out);
    if (this.recent[level].length > KEEP) this.recent[level].shift();
    for (const [viewer, s] of this.people) if (this.levelFor(s) === level) this.pass(viewer, out, header.i);
  }

  private levelFor(s: Seat): Level | undefined {
    if (s.level === 'none') return;
    return s.level === 'h' && this.state.top === 'h' && this.state.levels.includes('h') ? 'h' : 'l';
  }
  private pass(ws: WebSocket, out: Uint8Array, i: number) {
    let f = this.flows.get(ws);
    if (!f) this.flows.set(ws, (f = { sent: i, seen: i }));
    if (i - f.seen > MAX_BEHIND && f.sent > f.seen) return;
    f.sent = i;
    raw(ws, out);
  }
  /** Give a new viewer the last few seconds, so the picture appears at once. */
  private catchUp(ws: WebSocket, seat: Seat) {
    const level = this.levelFor(seat);
    if (this.state.show !== 'live' || !level) return;
    const list = this.recent[level];
    const last = this.next[level] - 1;
    this.flows.set(ws, { sent: last, seen: last });
    for (const out of list) raw(ws, out);
  }

  webSocketClose(ws: WebSocket) {
    this.gone(ws);
  }
  webSocketError(ws: WebSocket) {
    this.gone(ws);
  }
  private gone(ws: WebSocket) {
    const seat = this.people.get(ws);
    this.people.delete(ws);
    this.flows.delete(ws);
    if (!seat?.host || this.state.show !== 'live') return;
    // "Back soon": the host, or another admin, has a minute to carry on.
    this.state.show = 'back';
    this.publish();
    void this.ctx.storage.setAlarm(Date.now() + HOLD_MS);
  }
  async alarm() {
    if (this.state.show === 'back') await this.end('The host’s connection');
  }

  private async end(by: string) {
    if (this.state.show === 'off') return;
    const title = this.state.title;
    this.recent = { h: [], l: [] };
    this.state = { ...this.state, show: 'off', host: '', title: '', levels: [] };
    for (const [ws, s] of this.people) {
      if (!s.host) continue;
      s.host = false;
      ws.serializeAttachment(s);
      raw(ws, JSON.stringify({ t: 'over', by }));
    }
    this.publish();
    if (isReady(this.env)) await record(this.env, by, 'Stopped the movie', title || 'No title given');
  }
  /** Carries the server's clock, so every viewer lines up with the same moment. */
  private stateText() {
    return JSON.stringify({ ...this.state, now: Date.now() });
  }
  private publish() {
    void this.ctx.storage.put('state', this.state);
    const text = this.stateText();
    for (const ws of this.people.keys()) raw(ws, text);
  }

  // ---- Questions from the web server and the room ----
  drop(id: string) {
    for (const [ws, s] of [...this.people]) {
      if (s.id !== id) continue;
      this.gone(ws);
      shut(ws, CLOSE.signedOut, 'Signed out');
    }
  }
  /** Someone's movie control was taken away. */
  revoke(id: string) {
    for (const [ws, s] of this.people) {
      if (s.id !== id || !s.movie) continue;
      const hosting = s.host;
      s.movie = false;
      ws.serializeAttachment(s);
      if (hosting) void this.end('A change to their role');
    }
  }
  /** Used by tests to prove viewers stay close together. */
  timing() {
    return { segmentMs: SEGMENT_MS, epoch: this.epoch, next: this.next, viewers: this.people.size };
  }
}

function shut(ws: WebSocket, code: number, reason: string) {
  raw(ws, JSON.stringify({ t: 'end', code } satisfies End));
  ws.close(code, reason);
}
function raw(ws: WebSocket, data: string | Uint8Array) {
  try {
    ws.send(data);
  } catch { /* It is closing. */ }
}
