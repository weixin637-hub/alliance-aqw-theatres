import { findViewer, sha256, type Viewer } from './db.ts';
import type { ReadyEnv } from './env.ts';

export const SESSION_COOKIE = '__Host-session';
export const SIGNIN_COOKIE = '__Host-signin';

export class Refusal extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'X-Robots-Tag': 'noindex',
};
export const json = (body: unknown, status = 200, more: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'Content-Type': 'application/json', ...more } });
export function redirect(to: string, cookies: string[] = []) {
  const headers = new Headers({ ...HEADERS, Location: to });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

export function readCookie(req: Request, name: string) {
  for (const part of (req.headers.get('Cookie') ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return;
}
export const cookie = (name: string, value: string, seconds: number, sameSite: 'Strict' | 'Lax') => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=${sameSite}`;

export async function viewerOf(req: Request, env: ReadyEnv): Promise<Viewer | undefined> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || token.length > 100) return;
  return findViewer(env, await sha256(token));
}

export const addressOf = (req: Request) => req.headers.get('CF-Connecting-IP') ?? 'local';

/** Changes are accepted only from this site's own pages. */
export function requireOwnPage(req: Request) {
  const site = req.headers.get('Sec-Fetch-Site');
  const origin = req.headers.get('Origin');
  if (req.headers.get('X-Drive-In') !== '1' || (site && site !== 'same-origin') || origin !== new URL(req.url).origin) throw new Refusal(403, 'This request did not come from the site.');
}
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > 2000) throw new Refusal(413, 'That is too much text.');
  try {
    const v = JSON.parse(text || '{}');
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* handled below */ }
  throw new Refusal(400, 'That request could not be read.');
}
