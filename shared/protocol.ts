/** Everything the browser and the server say to each other. */

export type Role = 'member' | 'staff' | 'admin' | 'owner';
export type Level = 'h' | 'l';

export const PLACES = { member: 50, staff: 8 } as const;
export const MAX_PEOPLE = PLACES.member + PLACES.staff;
/** A dropped connection keeps its place this long. */
export const HOLD_MS = 60_000;
export const PING_MS = 20_000;
export const STALE_MS = 60_000;

/** Position messages a second from one walking person, and combined updates from the room. */
export const MOVES_PER_SECOND = 4;
export const TICKS_PER_SECOND = 10;
export const MAX_ROOM_MESSAGE = 1024;
export const MAX_MESSAGES_PER_SECOND = 8;
export const MAX_SEGMENT = 2 * 1024 * 1024;

/** The movie travels in pieces this long. */
export const SEGMENT_MS = 2000;
/** Everyone watches this far behind the newest piece, which keeps them together. */
export const WATCH_DELAY_MS = 3500;
export const QUALITY = {
  h: { width: 1280, height: 720, bitrate: 1_870_000, name: 'High (720p)' },
  l: { width: 854, height: 480, bitrate: 700_000, name: 'Low (480p)' },
} as const;
export const AUDIO_BITRATE = 96_000;
/** Upload speed a host needs, in megabits a second. */
export const UPLOAD = { high: 4, low: 1.5 } as const;

/** Reasons a connection is closed on purpose. */
export const CLOSE = { left: 4000, moved: 4001, signedOut: 4002, removed: 4003, flooding: 4008, stale: 4009 } as const;

export interface Person {
  /** Place number, 0 to 57. */
  n: number;
  name: string;
  /** Discord picture path, or an empty string. */
  pic: string;
  tag: string;
  role: Role;
  /** Decides the avatar's look until the dressing room exists. */
  seed: number;
  x: number;
  z: number;
  r: number;
}
export type RoomToClient =
  | { t: 'in'; n: number; people: Person[]; slow: boolean }
  | { t: 'wait'; pos: number }
  | { t: 'join'; p: Person }
  | { t: 'leave'; n: number }
  | { t: 'back'; x: number; z: number; r: number }
  | { t: 'slow'; on: boolean }
  | End;
/** Sent just before a connection is closed on purpose, because the closing itself can take seconds to arrive. */
export interface End { t: 'end'; code: number }
export type ClientToRoom = { t: 'm'; x: number; z: number; r: number; w: 0 | 1 } | { t: 'kick'; n: number } | { t: 'bye' };

export interface MovieState {
  t: 'state';
  /** `back` means the host dropped out and may return within a minute. */
  show: 'off' | 'live' | 'back';
  stream: number;
  host: string;
  title: string;
  levels: Level[];
  top: Level;
  volume: number;
  /** The server's clock when this was sent. */
  now?: number;
}
export type ClientToMovie =
  | { t: 'q'; l: Level }
  | { t: 'a'; i: number }
  | { t: 'set'; volume?: number; top?: Level }
  | { t: 'halt' }
  | { t: 'start'; title: string; rights: boolean; levels: Level[] }
  | { t: 'levels'; levels: Level[] };

// ---- Movement updates: 8 bytes a person ----
export interface Step { n: number; x: number; z: number; r: number; w: boolean }
const TURN = 65536 / (Math.PI * 2);

export function packSteps(steps: Step[]) {
  const view = new DataView(new ArrayBuffer(1 + steps.length * 8));
  view.setUint8(0, steps.length);
  steps.forEach((s, i) => {
    const o = 1 + i * 8;
    view.setUint8(o, s.n);
    view.setInt16(o + 1, Math.round(s.x * 100));
    view.setInt16(o + 3, Math.round(s.z * 100));
    view.setUint16(o + 5, Math.round(s.r * TURN) & 0xffff);
    view.setUint8(o + 7, s.w ? 1 : 0);
  });
  return view.buffer as ArrayBuffer;
}
export function unpackSteps(data: ArrayBuffer): Step[] {
  const view = new DataView(data);
  const out: Step[] = [];
  for (let i = 0; i < view.getUint8(0); i++) {
    const o = 1 + i * 8;
    out.push({ n: view.getUint8(o), x: view.getInt16(o + 1) / 100, z: view.getInt16(o + 3) / 100, r: view.getUint16(o + 5) / TURN, w: view.getUint8(o + 7) === 1 });
  }
  return out;
}

// ---- Movie pieces ----
// From the host: kind (1 byte), level (1), header length (2), header (JSON), then
// the setup data and the media. The relay puts two clock values in front.
export const KIND = { test: 0, piece: 1 } as const;
export interface PieceHeader {
  /** Piece number. */
  i: number;
  /** Start and length, in milliseconds of the show. */
  s: number;
  d: number;
  /** Format, and the size of the setup data. */
  mime: string;
  init: number;
}
export const RELAY_PREFIX = 16;

export function packPiece(level: Level, header: PieceHeader, parts: Uint8Array[]) {
  const head = new TextEncoder().encode(JSON.stringify(header));
  const size = parts.reduce((n, p) => n + p.length, 4 + head.length);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  out[0] = KIND.piece;
  out[1] = level === 'h' ? 1 : 0;
  view.setUint16(2, head.length);
  out.set(head, 4);
  let o = 4 + head.length;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const MIME = /^video\/mp4; codecs="avc1\.[0-9a-fA-F]{6},(mp4a\.40\.2|opus)"$/;
/** Reads a piece, or returns undefined when anything about it is wrong. */
export function readPiece(data: Uint8Array): { level: Level; header: PieceHeader; body: number } | undefined {
  if (data.length < 8 || data.length > MAX_SEGMENT || data[0] !== KIND.piece || data[1] > 1) return;
  const size = (data[2] << 8) | data[3];
  if (size < 2 || size > 400 || 4 + size >= data.length) return;
  let h: PieceHeader;
  try {
    h = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + size)));
  } catch {
    return;
  }
  const whole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
  if (!h || typeof h !== 'object' || !whole(h.i, 1e6) || !whole(h.s, 1e9) || !whole(h.d, 10_000) || !whole(h.init, 20_000)) return;
  if (typeof h.mime !== 'string' || !MIME.test(h.mime)) return;
  if (4 + size + h.init >= data.length) return;
  return { level: data[1] ? 'h' : 'l', header: { i: h.i, s: h.s, d: h.d, mime: h.mime, init: h.init }, body: 4 + size };
}

// ---- Reading untrusted text messages ----
function parse(text: string, limit: number): Record<string, unknown> | undefined {
  if (text.length > limit) return;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : undefined;
  } catch {
    return;
  }
}
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const levels = (v: unknown): v is Level[] => Array.isArray(v) && v.length > 0 && v.length <= 2 && new Set(v).size === v.length && v.every((l) => l === 'h' || l === 'l') && v.includes('l');

/** Only known messages with sensible values get through; unknown fields are dropped. */
export function readRoomMessage(text: string): ClientToRoom | undefined {
  const m = parse(text, MAX_ROOM_MESSAGE);
  if (!m) return;
  if (m.t === 'm' && num(m.x, -200, 200) && num(m.z, -200, 200) && num(m.r, -1000, 1000) && (m.w === 0 || m.w === 1)) return { t: 'm', x: m.x, z: m.z, r: m.r, w: m.w };
  if (m.t === 'kick' && Number.isInteger(m.n) && num(m.n, 0, MAX_PEOPLE - 1)) return { t: 'kick', n: m.n };
  if (m.t === 'bye') return { t: 'bye' };
  return;
}
export function readMovieMessage(text: string): ClientToMovie | undefined {
  const m = parse(text, MAX_ROOM_MESSAGE);
  if (!m) return;
  if (m.t === 'q' && (m.l === 'h' || m.l === 'l')) return { t: 'q', l: m.l };
  if (m.t === 'a' && Number.isInteger(m.i) && num(m.i, 0, 1e6)) return { t: 'a', i: m.i };
  if (m.t === 'halt') return { t: 'halt' };
  if (m.t === 'set') {
    const out: ClientToMovie = { t: 'set' };
    if (num(m.volume, 0, 1)) out.volume = m.volume;
    if (m.top === 'h' || m.top === 'l') out.top = m.top;
    return out;
  }
  if (m.t === 'start' && typeof m.title === 'string' && typeof m.rights === 'boolean' && levels(m.levels)) return { t: 'start', title: m.title, rights: m.rights, levels: m.levels };
  if (m.t === 'levels' && levels(m.levels)) return { t: 'levels', levels: m.levels };
  return;
}
