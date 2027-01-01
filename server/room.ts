import { DurableObject } from 'cloudflare:workers';
import { ARRIVE, insideSnackBar, CAR_REACH, CARS, onTerrace, RUN_SPEED, seatGap, SEATS, WALK_RADIUS } from '../shared/layout.ts';
import {
  CHAT_BURST, CHAT_EVERY_MS, CLOSE, GIF_COST, HOLD_MS, LOOK_EVERY_MS, MAX_CHAT, MAX_MESSAGES_PER_SECOND, MAX_ROOM_MESSAGE, outranks, packSteps, PLACES, readRoomMessage, STALE_MS, TICKS_PER_SECOND,
  type Gif, type Person, type Role, type RoomToClient, type Step,
} from '../shared/protocol.ts';
import { cleanText } from '../shared/text.ts';
import { findViewer, record, saveLook, sha256, type Viewer } from './db.ts';
import { isReady, securityLog, theMovie, type Env, type ReadyEnv } from './env.ts';

/** What the web server tells the room about someone it has already checked. */
export interface Guest { viewer: Viewer; ip: string }

interface Seat {
  id: string;
  hash: string;
  name: string;
  pic: string;
  tag: string;
  role: Role;
  tools: boolean;
  ip: string;
  seed: number;
  look?: string;
  joined: number;
  checked: number;
  /** Place number, or -1 on the waiting list. */
  n: number;
  kind: 'member' | 'staff' | 'wait';
  x: number;
  z: number;
  r: number;
  /** The seat they are in, if any. */
  sit?: number;
  /** Numbers of their latest chat messages, so they can delete their own. */
  said: number[];
}
interface Hold { n: number; kind: 'member' | 'staff'; x: number; z: number; r: number; said?: number[]; until: number }
/** Changes many times a second, so it lives in memory only. */
interface Pace { at: number; distance: number; tokens: number; strikes: number; heard: number; talk: number; talked: number; dressed: number }

const RECHECK_MS = 30 * 60_000;
const PER_ADDRESS = 10;
const OWN_MESSAGES = 20;
/** The free plan allows 100,000 requests a day, and 20 messages count as one. Part is kept for the movie. */
const DAILY_MESSAGES = 90_000 * 20;
const SLOW_AT = 0.7;

export class LiveRoom extends DurableObject<Env> {
  private readonly people = new Map<WebSocket, Seat>();
  private readonly paces = new Map<WebSocket, Pace>();
  private holds: Record<string, Hold> = {};
  /** Who can't write in chat, and until when. Kept by account, so coming back doesn't lift it. */
  private mutes: Record<string, number> = {};
  private lastSaid = 0;
  private readonly moved = new Map<number, Step>();
  private ticking = false;
  private used = { day: '', messages: 0 };
  private slow = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    // The room sleeps when nobody moves. On waking, each connection still carries its own notes.
    for (const ws of ctx.getWebSockets()) {
      const seat = ws.deserializeAttachment() as Seat | null;
      if (seat) this.people.set(ws, seat);
    }
    void ctx.blockConcurrencyWhile(async () => {
      this.holds = (await ctx.storage.get<Record<string, Hold>>('holds')) ?? {};
      this.mutes = (await ctx.storage.get<Record<string, number>>('mutes')) ?? {};
      this.used = (await ctx.storage.get<typeof this.used>('used')) ?? this.used;
      this.slow = this.used.day === today() && this.used.messages > DAILY_MESSAGES * SLOW_AT;
    });
  }

  async fetch(req: Request): Promise<Response> {
    const guest = JSON.parse(req.headers.get('X-Guest') ?? 'null') as Guest | null;
    if (!guest) return new Response('Not allowed', { status: 403 });
    const { viewer, ip } = guest;
    const ours = [...this.people.values()].filter((s) => s.ip === ip && s.id !== viewer.id).length;
    // Load-test accounts can't come from Discord, whose IDs are only digits.
    if (ours >= PER_ADDRESS && !viewer.id.startsWith('test-')) {
      securityLog('too-many-from-address', { ip });
      return new Response('Too many connections', { status: 429 });
    }
    const seed = parseInt((await sha256(`look:${viewer.id}`)).slice(0, 8), 16);
    const pair = new WebSocketPair();
    const ws = pair[1];
    this.ctx.acceptWebSocket(ws);

    const now = Date.now();
    const base = { id: viewer.id, hash: viewer.hash, name: viewer.name, pic: viewer.pic, tag: viewer.tag, role: viewer.role, tools: viewer.tools, ip, seed, look: viewer.look, joined: now, checked: now, said: [] as number[] };
    // One account holds one place: a second tab takes over from the first.
    const earlier = [...this.people].find(([, s]) => s.id === viewer.id);
    let place: Pick<Seat, 'n' | 'kind' | 'x' | 'z' | 'r'> | undefined;
    if (earlier) {
      const [old, seat] = earlier;
      this.forget(old);
      if (seat.kind !== 'wait') {
        standUp(seat);
        place = seat;
        base.said = seat.said ?? [];
        this.tell({ t: 'leave', n: seat.n }, ws);
      } else base.joined = seat.joined; // keep their turn in the queue
      shut(old, CLOSE.moved, 'Opened somewhere else');
    }
    const hold = this.holds[viewer.id];
    if (!place && hold && hold.until > now) {
      place = hold;
      base.said = hold.said ?? [];
    }
    if (hold) {
      delete this.holds[viewer.id];
      this.saveHolds();
    }
    place ??= this.freePlace(viewer.role !== 'member');
    const seat: Seat = { ...base, ...(place ? { n: place.n, kind: place.kind, x: place.x, z: place.z, r: place.r } : { n: -1, kind: 'wait' as const, x: 0, z: 0, r: 0 }) };
    this.people.set(ws, seat);
    this.admit(ws, seat);
    // With nobody here, the next check may be hours away, when a mute ends.
    if (((await this.ctx.storage.getAlarm()) ?? Infinity) > now + 30_000) await this.ctx.storage.setAlarm(now + 30_000);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** The next open place. Staff use their own eight first; members can never use those. */
  private freePlace(staff: boolean): Pick<Seat, 'n' | 'kind' | 'x' | 'z' | 'r'> | undefined {
    const now = Date.now();
    const taken = [...[...this.people.values()].filter((s) => s.kind !== 'wait'), ...Object.values(this.holds).filter((h) => h.until > now)];
    const count = (kind: string) => taken.filter((t) => t.kind === kind).length;
    const kind = staff && count('staff') < PLACES.staff ? 'staff' : count('member') < PLACES.member ? 'member' : undefined;
    if (!kind) return;
    const used = new Set(taken.map((t) => t.n));
    let n = 0;
    while (used.has(n)) n++;
    const a = n * 2.39996;
    const d = 1.35 * Math.sqrt(n);
    return { n, kind, x: round(ARRIVE.x + Math.cos(a) * d), z: round(ARRIVE.z + Math.sin(a) * d), r: 0 };
  }

  /** Send the first message: the room, or a position on the waiting list. */
  private admit(ws: WebSocket, seat: Seat) {
    ws.serializeAttachment(seat);
    if (seat.kind === 'wait') return this.tellWaiting();
    const others = [...this.people.values()].filter((s) => s.kind !== 'wait' && s !== seat).map(asPerson);
    send(ws, { t: 'in', n: seat.n, people: [asPerson(seat), ...others], slow: this.slow });
    this.tell({ t: 'join', p: asPerson(seat) }, ws);
    const muted = this.mutedFor(seat.id);
    if (muted) send(ws, { t: 'muted', ms: muted });
    if (muted || (seat.tools && Object.keys(this.mutes).length)) this.tellMutes();
  }
  private tellWaiting() {
    [...this.people].filter(([, s]) => s.kind === 'wait').sort((a, b) => a[1].joined - b[1].joined).forEach(([ws], i) => send(ws, { t: 'wait', pos: i + 1 }));
  }
  /** Let in whoever has waited longest, whenever a place opens. */
  private fillPlaces() {
    const queue = [...this.people].filter(([, s]) => s.kind === 'wait').sort((a, b) => a[1].joined - b[1].joined);
    for (const [ws, seat] of queue) {
      const place = this.freePlace(seat.role !== 'member');
      if (!place) continue;
      Object.assign(seat, place);
      this.admit(ws, seat);
    }
    if (queue.length) this.tellWaiting();
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const seat = this.people.get(ws);
    if (!seat) return ws.close(CLOSE.left);
    this.count();
    const now = Date.now();
    const pace = this.pace(ws, seat, now);
    pace.tokens = Math.min(MAX_MESSAGES_PER_SECOND * 2, pace.tokens + ((now - pace.heard) / 1000) * MAX_MESSAGES_PER_SECOND);
    pace.heard = now;
    const m = typeof data === 'string' && data.length <= MAX_ROOM_MESSAGE ? readRoomMessage(data) : undefined;
    if (--pace.tokens < 0 || !m) {
      pace.tokens = Math.max(pace.tokens, 0);
      if (++pace.strikes > 40) {
        securityLog('flooding', { who: seat.id, ip: seat.ip });
        this.leave(ws, false);
        shut(ws, CLOSE.flooding, 'Too many messages');
      }
      return;
    }
    if (m.t === 'bye') {
      this.leave(ws, false);
      return ws.close(CLOSE.left);
    }
    if (seat.kind === 'wait') return;
    if (m.t === 'kick') return this.kick(ws, seat, m.n);
    if (m.t === 'sit') return this.sit(ws, seat, m.s);
    if (m.t === 'look') return this.change(seat, ws, pace, m.look, now);
    if (m.t === 'say') return this.say(ws, seat, pace, now, m.text);
    if (m.t === 'gif') return this.say(ws, seat, pace, now, '', m.gif);
    if (m.t === 'erase') return this.erase(ws, seat, m.i);
    if (m.t === 'clear') return this.clear(ws, seat);
    if (m.t === 'mute') return this.mute(ws, seat, m.n, m.min);
    this.move(ws, seat, pace, m, now);
  }

  private move(ws: WebSocket, seat: Seat, pace: Pace, m: { x: number; z: number; r: number; w: 0 | 1 }, now: number) {
    // A step that was on its way when they sat down.
    if (seat.sit !== undefined) return;
    // Distance allowance refills at running speed, so late messages that arrive together still pass.
    pace.distance = Math.min(9, pace.distance + ((now - pace.at) / 1000) * RUN_SPEED * 1.2);
    pace.at = now;
    const far = Math.hypot(m.x - seat.x, m.z - seat.z);
    const blocked = far > pace.distance || Math.hypot(m.x, m.z) > WALK_RADIUS + 0.5 || (seat.role === 'member' && (insideSnackBar(m.x, m.z) || onTerrace(m.x, m.z)));
    if (blocked) {
      pace.strikes += 0.25;
      return send(ws, { t: 'back', x: seat.x, z: seat.z, r: seat.r });
    }
    pace.distance -= far;
    Object.assign(seat, { x: round(m.x), z: round(m.z), r: m.r });
    // A stop is saved on the connection; steps in between only need memory.
    if (!m.w) ws.serializeAttachment(seat);
    this.moved.set(seat.n, { n: seat.n, x: seat.x, z: seat.z, r: seat.r, w: m.w === 1 });
    if (this.ticking) return;
    this.ticking = true;
    setTimeout(() => this.tick(), 1000 / (this.slow ? TICKS_PER_SECOND / 2 : TICKS_PER_SECOND));
  }

  /** Sit in or on a car or on a stool, or get off it. One person a seat, and the crew's cars are for the crew. */
  private sit(ws: WebSocket, seat: Seat, s: number) {
    if (s < 0) {
      if (seat.sit === undefined) return;
      standUp(seat);
    } else {
      const place = SEATS[s];
      const taken = [...this.people.values()].some((p) => p.sit === s && p !== seat);
      if (seat.role === 'member' && CARS[place.car]?.crew) return this.refuse(ws, seat, 'refused-crew-seat');
      if (seat.sit !== undefined || taken || seatGap(place, seat.x, seat.z) > CAR_REACH + 0.6) return send(ws, { t: 'sit', n: seat.n, s: seat.sit ?? -1 });
      Object.assign(seat, { sit: s, x: round(place.x), z: round(place.z) });
    }
    this.moved.delete(seat.n);
    ws.serializeAttachment(seat);
    this.tell({ t: 'sit', n: seat.n, s });
  }

  /** One combined update for everybody, instead of one message per person. */
  private tick() {
    this.ticking = false;
    if (!this.moved.size) return;
    const packed = packSteps([...this.moved.values()]);
    this.moved.clear();
    for (const [ws, seat] of this.people) if (seat.kind !== 'wait') raw(ws, packed);
  }

  // ---- The dressing room ----
  private async change(seat: Seat, ws: WebSocket, pace: Pace, look: string, now: number) {
    if (look === seat.look) return;
    // Too quick: show them what everyone else still sees.
    if (now - pace.dressed < LOOK_EVERY_MS) return send(ws, { t: 'look', n: seat.n, look: seat.look ?? '' });
    pace.dressed = now;
    seat.look = look;
    ws.serializeAttachment(seat);
    this.tell({ t: 'look', n: seat.n, look });
    if (isReady(this.env)) await saveLook(this.env, seat.id, look);
  }

  // ---- Chat: passed on to everyone inside, and written down nowhere ----
  private say(ws: WebSocket, seat: Seat, pace: Pace, now: number, raw: string, gif?: Gif) {
    const ms = this.mutedFor(seat.id);
    if (ms) return send(ws, { t: 'muted', ms });
    const text = cleanText(raw, MAX_CHAT);
    if (!text && !gif) return;
    const cost = gif ? GIF_COST : 1;
    pace.talk = Math.min(CHAT_BURST, pace.talk + (now - pace.talked) / CHAT_EVERY_MS);
    pace.talked = now;
    if (pace.talk < cost) return send(ws, { t: 'fast' });
    pace.talk -= cost;
    // The clock only moves forward, so numbers stay unique even after the room has slept.
    const i = (this.lastSaid = Math.max(now, this.lastSaid + 1));
    seat.said = [...(seat.said ?? []), i].slice(-OWN_MESSAGES);
    ws.serializeAttachment(seat);
    this.tell({ t: 'say', i, n: seat.n, name: seat.name, tag: seat.tag, role: seat.role, text, gif });
  }
  private async erase(ws: WebSocket, by: Seat, i: number) {
    if (by.said?.includes(i)) return this.tell({ t: 'gone', i });
    if (!by.tools) return this.refuse(ws, by, 'refused-chat-delete');
    const author = [...this.people.values()].find((s) => s.said?.includes(i));
    this.tell({ t: 'gone', i });
    await record(this.env as ReadyEnv, by.name, 'Deleted a chat message', author ? `From ${author.name}` : 'From someone who has left');
  }
  private async clear(ws: WebSocket, by: Seat) {
    if (!by.tools) return this.refuse(ws, by, 'refused-chat-clear');
    this.tell({ t: 'gone' });
    await record(this.env as ReadyEnv, by.name, 'Cleared the chat', 'All messages');
  }
  private async mute(ws: WebSocket, by: Seat, n: number, minutes: number) {
    const target = this.at(n);
    if (!target) return;
    const [to, { id, name, role }] = target;
    if (!by.tools || !outranks(by.role, role)) return this.refuse(ws, by, 'refused-mute');
    if (minutes) this.mutes[id] = Date.now() + minutes * 60_000;
    else delete this.mutes[id];
    await this.ctx.storage.put('mutes', this.mutes);
    send(to, { t: 'muted', ms: minutes * 60_000 });
    this.tellMutes();
    await record(this.env as ReadyEnv, by.name, minutes ? 'Muted a person in chat' : 'Let a person chat again', minutes ? `${name}, ${minutes} minutes` : name);
  }
  private mutedFor(id: string) {
    return Math.max(0, (this.mutes[id] ?? 0) - Date.now());
  }
  private tellMutes() {
    const list = [...this.people.values()].filter((s) => s.kind !== 'wait' && this.mutedFor(s.id)).map((s) => ({ n: s.n, ms: this.mutedFor(s.id) }));
    for (const [ws, seat] of this.people) if (seat.tools && seat.kind !== 'wait') send(ws, { t: 'mutes', list });
  }

  private at(n: number) {
    return [...this.people].find(([, s]) => s.n === n && s.kind !== 'wait');
  }
  private refuse(ws: WebSocket, by: Seat, event: string) {
    securityLog(event, { who: by.id, ip: by.ip });
    this.pace(ws, by, Date.now()).strikes += 5;
  }
  private async kick(ws: WebSocket, by: Seat, n: number) {
    const target = this.at(n);
    if (!target) return;
    if (!by.tools || !outranks(by.role, target[1].role)) return this.refuse(ws, by, 'refused-removal');
    const env = this.env as ReadyEnv;
    const { id, name } = target[1];
    this.remove(id, CLOSE.removed, 'Removed by staff');
    await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(id).run();
    await record(env, by.name, 'Removed a person', name);
  }

  webSocketClose(ws: WebSocket, code: number) {
    this.leave(ws, code !== CLOSE.left);
  }
  webSocketError(ws: WebSocket) {
    this.leave(ws, true);
  }

  private leave(ws: WebSocket, hold: boolean) {
    const seat = this.people.get(ws);
    if (!seat) return;
    this.forget(ws);
    if (seat.kind === 'wait') return this.tellWaiting();
    standUp(seat);
    if (hold) this.holds[seat.id] = { n: seat.n, kind: seat.kind, x: seat.x, z: seat.z, r: seat.r, said: seat.said, until: Date.now() + HOLD_MS };
    this.saveHolds();
    this.tell({ t: 'leave', n: seat.n });
    if (!hold) this.fillPlaces();
  }
  private forget(ws: WebSocket) {
    const seat = this.people.get(ws);
    if (seat) this.moved.delete(seat.n);
    this.people.delete(ws);
    this.paces.delete(ws);
  }

  /** Twice a minute while anyone is here: expired holds, silent connections and old sign-ins. */
  async alarm() {
    const now = Date.now();
    for (const [ws, seat] of [...this.people]) {
      const last = Math.max(seat.joined, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0, this.paces.get(ws)?.heard ?? 0);
      if (now - last > STALE_MS) {
        this.leave(ws, false);
        ws.close(CLOSE.stale, 'No signal');
      } else if (now - seat.checked > RECHECK_MS) {
        seat.checked = now;
        await this.recheck(ws, seat);
      }
    }
    for (const [id, h] of Object.entries(this.holds)) if (h.until <= now) delete this.holds[id];
    this.saveHolds();
    this.fillPlaces();
    await this.ctx.storage.put('used', this.used);
    const ended = Object.keys(this.mutes).filter((id) => this.mutes[id] <= now);
    for (const id of ended) delete this.mutes[id];
    if (ended.length) await this.ctx.storage.put('mutes', this.mutes);
    const next = [...Object.values(this.holds).map((h) => h.until + 50), ...Object.values(this.mutes).map((until) => until + 50)];
    if (this.people.size) next.push(now + 30_000);
    if (next.length) await this.ctx.storage.setAlarm(Math.min(...next));
  }

  private async recheck(ws: WebSocket, seat: Seat) {
    if (!isReady(this.env)) return;
    const v = await findViewer(this.env, seat.hash);
    if (!this.people.has(ws)) return;
    if (!v?.alliance) return this.remove(seat.id, CLOSE.signedOut, 'Signed out');
    const changed = v.role !== seat.role || v.tag !== seat.tag;
    Object.assign(seat, { role: v.role, tag: v.tag, tools: v.tools });
    // Someone who is no longer crew leaves the crew's terrace.
    if (v.role === 'member' && onTerrace(seat.x, seat.z)) {
      standUp(seat);
      Object.assign(seat, { x: ARRIVE.x, z: ARRIVE.z });
      this.tell({ t: 'sit', n: seat.n, s: -1 });
      send(ws, { t: 'back', x: seat.x, z: seat.z, r: seat.r });
    }
    ws.serializeAttachment(seat);
    if (!changed || seat.kind === 'wait') return;
    this.tell({ t: 'join', p: asPerson(seat) });
  }

  private remove(id: string, code: number, reason: string) {
    for (const [ws, seat] of [...this.people]) {
      if (seat.id !== id) continue;
      this.leave(ws, false);
      shut(ws, code, reason);
    }
    if (this.holds[id]) {
      delete this.holds[id];
      this.saveHolds();
      this.fillPlaces();
    }
    if (isReady(this.env)) this.ctx.waitUntil(Promise.resolve(theMovie(this.env).drop(id)).catch(() => undefined));
  }

  // ---- Questions from the web server ----
  /** Is this person in the room, and not just waiting? */
  hasPlace(id: string) {
    return [...this.people.values()].some((s) => s.id === id && s.kind !== 'wait') || (this.holds[id]?.until ?? 0) > Date.now();
  }
  signOut(id: string) {
    this.remove(id, CLOSE.signedOut, 'Signed out');
  }
  /** Lists or roles changed: check everyone again now. */
  async recheckAll() {
    for (const [ws, seat] of [...this.people]) await this.recheck(ws, seat);
  }
  usage() {
    const count = (kind: string) => [...this.people.values()].filter((s) => s.kind === kind).length;
    return { members: count('member'), staff: count('staff'), waiting: count('wait'), messages: this.used.day === today() ? this.used.messages : 0, share: this.used.day === today() ? this.used.messages / DAILY_MESSAGES : 0, slow: this.slow };
  }

  // ---- Helpers ----
  private pace(ws: WebSocket, seat: Seat, now: number) {
    let p = this.paces.get(ws);
    if (!p) this.paces.set(ws, (p = { at: now, distance: 3, tokens: MAX_MESSAGES_PER_SECOND, strikes: 0, heard: Math.max(seat.joined, now - 1000), talk: CHAT_BURST, talked: now, dressed: 0 }));
    return p;
  }
  /** Near the daily limit everyone sends and receives half as often, instead of the room stopping. */
  private count() {
    const day = today();
    if (this.used.day !== day) this.used = { day, messages: 0 };
    this.used.messages++;
    const slow = this.used.messages > DAILY_MESSAGES * SLOW_AT;
    if (slow === this.slow) return;
    this.slow = slow;
    this.tell({ t: 'slow', on: slow });
  }
  private saveHolds() {
    this.ctx.waitUntil(this.ctx.storage.put('holds', this.holds));
  }
  private tell(message: RoomToClient, except?: WebSocket) {
    const text = JSON.stringify(message);
    for (const [ws, seat] of this.people) if (ws !== except && seat.kind !== 'wait') raw(ws, text);
  }
}

const today = () => new Date().toISOString().slice(0, 10);
/** Puts someone who was sitting back on their feet, beside the car or stool. */
function standUp(seat: Seat) {
  if (seat.sit === undefined) return;
  const { out } = SEATS[seat.sit];
  Object.assign(seat, { sit: undefined, x: round(out.x), z: round(out.z) });
}
const round = (v: number) => Math.round(v * 100) / 100;
const asPerson = (s: Seat): Person => ({ n: s.n, name: s.name, pic: s.pic, tag: s.tag, role: s.role, seed: s.seed, look: s.look, sit: s.sit, x: s.x, z: s.z, r: s.r });
const send = (ws: WebSocket, m: RoomToClient) => raw(ws, JSON.stringify(m));
function shut(ws: WebSocket, code: number, reason: string) {
  send(ws, { t: 'end', code });
  ws.close(code, reason);
}
function raw(ws: WebSocket, data: string | ArrayBuffer) {
  try {
    ws.send(data);
  } catch { /* It is closing, and webSocketClose will tidy up. */ }
}
