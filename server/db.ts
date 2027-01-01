import { readLook } from '../shared/looks.ts';
import type { Role } from '../shared/protocol.ts';
import { securityLog, type ReadyEnv } from './env.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const SESSION_MS = 12 * HOUR;
export const IDLE_MS = HOUR;
const KEEP_MS = 90 * DAY;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, pic TEXT NOT NULL, alliance TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, pic TEXT NOT NULL, mfa INTEGER NOT NULL, matches TEXT NOT NULL, alliance TEXT, created INTEGER NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS alliances (key TEXT PRIMARY KEY, label TEXT NOT NULL, tag TEXT NOT NULL, guild_id TEXT, enabled INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS staff (id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('staff','admin')), movie INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', added_by TEXT NOT NULL, added INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS bans (code TEXT PRIMARY KEY, ending TEXT NOT NULL, reason TEXT NOT NULL, added_by TEXT NOT NULL, added INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS looks (id TEXT PRIMARY KEY, look TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
];
const ALLIANCES = ['Raven', 'Solaris', 'Vanaheim', 'Stormforged', 'Oath', 'Alter'];

let prepared: Promise<unknown> | undefined;
/** Creates the tables the first time. Running it again changes nothing. */
export function prepare(db: D1Database) {
  prepared ??= db
    .batch([
      ...TABLES.map((sql) => db.prepare(sql)),
      ...ALLIANCES.map((name, i) => db.prepare(`INSERT OR IGNORE INTO alliances (key, label, tag, sort) VALUES (?, ?, ?, ?)`).bind(name.toLowerCase(), name, name, i)),
      db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('ban_salt', ?)`).bind(randomToken()),
    ])
    .catch((error) => {
      prepared = undefined;
      throw error;
    });
  return prepared;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (text: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
export function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
export const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

export interface Viewer {
  hash: string;
  id: string;
  name: string;
  pic: string;
  role: Role;
  /** May control the movie. */
  movie: boolean;
  /** Staff tools stay hidden and refused without two-factor sign-in on Discord. */
  tools: boolean;
  matches: string[];
  alliance?: string;
  tag: string;
  /** The character they chose, if any. */
  look?: string;
}

interface SessionRow { hash: string; user_id: string; name: string; pic: string; mfa: number; matches: string; alliance: string | null; seen: number; expires: number; role: Role | null; movie: number | null; enabled: number | null; tag: string | null; look: string | null }

/** The signed-in person behind a session code, or undefined if it has ended. */
export async function findViewer(env: ReadyEnv, hash: string, now = Date.now()): Promise<Viewer | undefined> {
  await prepare(env.DB);
  const row = await env.DB.prepare(
    `SELECT s.*, st.role, st.movie, a.enabled, a.tag, l.look FROM sessions s LEFT JOIN looks l ON l.id = s.user_id LEFT JOIN staff st ON st.id = s.user_id LEFT JOIN alliances a ON a.key = s.alliance WHERE s.hash = ?`,
  ).bind(hash).first<SessionRow>();
  if (!row || row.expires < now || row.seen < now - IDLE_MS) return;
  if (now - row.seen > 10 * 60_000) await env.DB.prepare(`UPDATE sessions SET seen = ? WHERE hash = ?`).bind(now, hash).run();
  const owner = row.user_id === env.OWNER_ID;
  const role: Role = owner ? 'owner' : (row.role ?? 'member');
  // Switching an alliance off sends its people back to the choice screen.
  const alliance = row.alliance && (row.enabled || owner) ? row.alliance : undefined;
  const tools = role !== 'member' && !!row.mfa;
  return {
    hash, id: row.user_id, name: row.name, pic: row.pic, role, tools,
    movie: tools && (owner || (role === 'admin' && !!row.movie)),
    matches: JSON.parse(row.matches), alliance, tag: row.tag ?? '', look: readLook(row.look) ? row.look! : undefined,
  };
}

async function banCode(env: ReadyEnv, id: string) {
  const salt = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'ban_salt'`).first<string>('value');
  return sha256(`${salt}:${id}`);
}
export async function banReason(env: ReadyEnv, id: string) {
  return env.DB.prepare(`SELECT reason FROM bans WHERE code = ?`).bind(await banCode(env, id)).first<string>('reason');
}
export async function ban(env: ReadyEnv, id: string, reason: string, by: string) {
  await env.DB.batch([
    env.DB.prepare(`INSERT OR REPLACE INTO bans (code, ending, reason, added_by, added) VALUES (?, ?, ?, ?, ?)`).bind(await banCode(env, id), id.slice(-4), reason, by, Date.now()),
    env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(id),
  ]);
}

export async function saveLook(env: ReadyEnv, id: string, look: string) {
  await env.DB.prepare(`INSERT INTO looks (id, look) VALUES (?1, ?2) ON CONFLICT (id) DO UPDATE SET look = ?2`).bind(id, look).run();
}
export async function record(env: ReadyEnv, who: string, action: string, detail: string) {
  await env.DB.prepare(`INSERT INTO history (at, who, action, detail) VALUES (?, ?, ?, ?)`).bind(Date.now(), who, action, detail.slice(0, 200)).run();
}

/** Runs once a day: forget what the privacy notice says we forget. */
export async function tidy(env: ReadyEnv, now = Date.now()) {
  await prepare(env.DB);
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessions WHERE expires < ? OR seen < ?`).bind(now, now - IDLE_MS),
    env.DB.prepare(`DELETE FROM profiles WHERE seen < ?`).bind(now - KEEP_MS),
    env.DB.prepare(`DELETE FROM looks WHERE id NOT IN (SELECT id FROM profiles)`),
    env.DB.prepare(`DELETE FROM history WHERE at < ?`).bind(now - KEEP_MS),
  ]);
  securityLog('tidied', {});
}
