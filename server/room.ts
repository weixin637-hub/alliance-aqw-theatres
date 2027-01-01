import { DurableObject } from 'cloudflare:workers';
import { ARRIVE, insideSnackBar, WALK_RADIUS, WALK_SPEED } from '../shared/layout.ts';
import {
  CLOSE, HOLD_MS, MAX_MESSAGES_PER_SECOND, MAX_ROOM_MESSAGE, packSteps, PLACES, readRoomMessage, STALE_MS, TICKS_PER_SECOND,
  type Person, type Role, type RoomToClient, type Step,
} from '../shared/protocol.ts';
import { findViewer, record, sha256, type Viewer } from './db.ts';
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
  joined: number;
  checked: number;
  /** Place number, or -1 on the waiting list. */
  n: number;
  kind: 'member' | 'staff' | 'wait';
  x: number;
  z: number;
  r: number;
}
interface Hold { n: number; kind: 'member' | 'staff'; x: number; z: number; r: number; until: number }
/** Changes many times a second, so it lives in memory only. */
interface Pace { at: number; distance: number; tokens: number; strikes: number; heard: number }

const RECHECK_MS = 30 * 60_000;
const PER_ADDRESS = 10;
/** The free plan allows 100,000 requests a day, and 20 messages count as one. Part is kept for the movie. */
const DAILY_MESSAGES = 90_000 * 20;
const SLOW_AT = 0.7;

export class LiveRoom extends DurableObject<Env> {
  private readonly people = new Map<WebSocket, Seat>();
  private readonly paces = new Map<WebSocket, Pace>();
  private holds: Record<string, Hold> = {};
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
    const base = { id: viewer.id, hash: viewer.hash, name: viewer.name, pic: viewer.pic, tag: viewer.tag, role: viewer.role, tools: viewer.tools, ip, seed, joined: now, checked: now };
    // One account holds one place: a second tab takes over from the first.
    const earlier = [...this.people].find(([, s]) => s.id === viewer.id);
    let place: Pick<Seat, 'n' | 'kind' | 'x' | 'z' | 'r'> | undefined;
    if (earlier) {
      const [old, seat] = earlier;
      this.forget(old);
      if (seat.kind !== 'wait') {
        place = seat;
        this.tell({ t: 'leave', n: seat.n }, ws);
      } else base.joined = seat.joined; // keep their turn in the queue
      shut(old, CLOSE.moved, 'Opened somewhere else');
    }
    const hold = this.holds[viewer.id];
    if (!place && hold && hold.until > now) place = hold;
    if (hold) {
      delete this.holds[viewer.id];
      this.saveHolds();
    }
    place ??= this.freePlace(viewer.role !== 'member');
    const seat: Seat = { ...base, ...(place ? { n: place.n, kind: place.kind, x: place.x, z: place.z, r: place.r } : { n: -1, kind: 'wait' as const, x: 0, z: 0, r: 0 }) };
    this.people.set(ws, seat);
    this.admit(ws, seat);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + 30_000);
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
    this.move(ws, seat, pace, m, now);
  }

  private move(ws: WebSocket, seat: Seat, pace: Pace, m: { x: number; z: number; r: number; w: 0 | 1 }, now: number) {
    // Distance allowance refills at walking speed, so late messages that arrive together still pass.
    pace.distance = Math.min(5, pace.distance + ((now - pace.at) / 1000) * WALK_SPEED * 1.25);
    pace.at = now;
    const far = Math.hypot(m.x - seat.x, m.z - seat.z);
    const blocked = far > pace.distance || Math.hypot(m.x, m.z) > WALK_RADIUS + 0.5 || (seat.role === 'member' && insideSnackBar(m.x, m.z));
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

  /** One combined update for everybody, instead of one message per person. */
  private tick() {
    this.ticking = false;
    if (!this.moved.size) return;
    const packed = packSteps([...this.moved.values()]);
    this.moved.clear();
    for (const [ws, seat] of this.people) if (seat.kind !== 'wait') raw(ws, packed);
  }

  private async kick(ws: WebSocket, by: Seat, n: number) {
    const target = [...this.people].find(([, s]) => s.n === n && s.kind !== 'wait');
    const rank: Record<Role, number> = { member: 0, staff: 1, admin: 2, owner: 3 };
    if (!target) return;
    if (!by.tools || rank[by.role] <= rank[target[1].role]) {
      securityLog('refused-removal', { who: by.id, ip: by.ip });
      this.pace(ws, by, Date.now()).strikes += 5;
      return;
    }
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
    if (hold) this.holds[seat.id] = { n: seat.n, kind: seat.kind, x: seat.x, z: seat.z, r: seat.r, until: Date.now() + HOLD_MS };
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
    if (this.people.size || Object.keys(this.holds).length) await this.ctx.storage.setAlarm(Math.min(now + 30_000, ...Object.values(this.holds).map((h) => h.until + 50)));
  }

  private async recheck(ws: WebSocket, seat: Seat) {
    if (!isReady(this.env)) return;
    const v = await findViewer(this.env, seat.hash);
    if (!this.people.has(ws)) return;
    if (!v?.alliance) return this.remove(seat.id, CLOSE.signedOut, 'Signed out');
    const changed = v.role !== seat.role || v.tag !== seat.tag;
    Object.assign(seat, { role: v.role, tag: v.tag, tools: v.tools });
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
    if (!p) this.paces.set(ws, (p = { at: now, distance: 3, tokens: MAX_MESSAGES_PER_SECOND, strikes: 0, heard: Math.max(seat.joined, now - 1000) }));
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
const round = (v: number) => Math.round(v * 100) / 100;
const asPerson = (s: Seat): Person => ({ n: s.n, name: s.name, pic: s.pic, tag: s.tag, role: s.role, seed: s.seed, x: s.x, z: s.z, r: s.r });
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
