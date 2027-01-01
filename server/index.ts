import { CLOSE } from '../shared/protocol.ts';
import { adminAction, adminLists } from './admin.ts';
import { chooseAlliance, finishSignIn, startSignIn } from './auth.ts';
import { prepare, tidy, type Viewer } from './db.ts';
import { isReady, securityLog, theMovie, theRoom, type Env, type ReadyEnv } from './env.ts';
import { addressOf, cookie, json, readBody, redirect, Refusal, requireOwnPage, SESSION_COOKIE, viewerOf } from './http.ts';
import type { Guest } from './room.ts';

export { LiveRoom } from './room.ts';
export { MovieRelay } from './relay.ts';

const LOCAL = new Set(['localhost', '127.0.0.1']);

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.protocol === 'http:' && !LOCAL.has(url.hostname)) return Response.redirect(`https://${url.host}${url.pathname}${url.search}`, 301);
    const path = url.pathname;
    const server = path.startsWith('/api/') || path.startsWith('/auth/') || path === '/live' || path === '/movie';
    if (!server) return env.ASSETS.fetch(req);
    try {
      if (!isReady(env)) return path.startsWith('/auth/') ? redirect('/?signin=setup') : json({ state: 'setup' }, path === '/api/me' ? 200 : 503);
      return await route(req, env, path);
    } catch (error) {
      if (error instanceof Refusal) return json({ error: error.message }, error.status);
      // Fail closed: whatever went wrong, nobody gets further.
      console.error(error instanceof Error ? error.stack : error);
      return path.startsWith('/auth/') ? redirect('/?signin=failed') : json({ error: 'The server had a problem. Try again in a moment.' }, 500);
    }
  },
  async scheduled(_event, env) {
    if (isReady(env)) await tidy(env);
  },
} satisfies ExportedHandler<Env>;

async function route(req: Request, env: ReadyEnv, path: string): Promise<Response> {
  const ip = addressOf(req);
  if (path.startsWith('/auth/')) {
    if (req.method !== 'GET') throw new Refusal(405, 'Not allowed.');
    if (env.SIGNIN_LIMIT && !(await env.SIGNIN_LIMIT.limit({ key: ip })).success) {
      securityLog('signin-rate-limit', { ip });
      return redirect('/?signin=slow');
    }
    if (path === '/auth/login') return startSignIn(req, env);
    if (path === '/auth/callback') return finishSignIn(req, env);
    throw new Refusal(404, 'Not found.');
  }
  if (path === '/live' || path === '/movie') return connect(req, env, path, ip);

  const viewer = await viewerOf(req, env);
  if (path === '/api/me' && req.method === 'GET') return json(await me(env, viewer));
  if (req.method === 'GET' && path === '/api/admin') {
    if (!viewer) throw new Refusal(401, 'Sign in first.');
    return adminLists(env, viewer);
  }
  if (req.method !== 'POST') throw new Refusal(405, 'Not allowed.');
  requireOwnPage(req);
  if (!viewer) throw new Refusal(401, 'You have been signed out. Sign in again.');
  if (path === '/api/choose') return chooseAlliance(env, viewer, (await readBody(req)).alliance, ip);
  if (path === '/api/logout') {
    await env.DB.prepare(`DELETE FROM sessions WHERE hash = ?`).bind(viewer.hash).run();
    await theRoom(env).signOut(viewer.id);
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', 0, 'Strict') });
  }
  if (path === '/api/delete-me') {
    await env.DB.batch([env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(viewer.id), env.DB.prepare(`DELETE FROM profiles WHERE id = ?`).bind(viewer.id), env.DB.prepare(`DELETE FROM looks WHERE id = ?`).bind(viewer.id)]);
    await theRoom(env).signOut(viewer.id);
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', 0, 'Strict') });
  }
  if (path.startsWith('/api/admin/')) return adminAction(req, env, viewer, path.slice('/api/admin/'.length));
  throw new Refusal(404, 'Not found.');
}

async function me(env: ReadyEnv, v: Viewer | undefined) {
  await prepare(env.DB);
  if (!v) return { state: 'out' };
  const alliances = (await env.DB.prepare(`SELECT key, label, enabled FROM alliances ORDER BY sort`).all<{ key: string; label: string; enabled: number }>()).results.map((a) => ({ key: a.key, label: a.label, open: !!a.enabled || v.role === 'owner' }));
  return { state: v.alliance ? 'in' : 'choose', name: v.name, pic: v.pic, role: v.role, movie: v.movie, tools: v.tools, alliance: v.alliance, alliances, gifs: (v.alliance && env.KLIPY_KEY) || undefined };
}

/** Live connections: only from this site's own pages, with a valid sign-in. */
async function connect(req: Request, env: ReadyEnv, path: string, ip: string) {
  const url = new URL(req.url);
  if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') throw new Refusal(426, 'This address is for live connections.');
  if (req.headers.get('Origin') !== url.origin) {
    securityLog('wrong-origin', { ip });
    throw new Refusal(403, 'This connection did not come from the site.');
  }
  const viewer = await viewerOf(req, env);
  // Browsers hide why a connection was refused, so say it with a close code instead.
  if (!viewer?.alliance) return refuse(CLOSE.signedOut);
  if (env.JOIN_LIMIT && !(await env.JOIN_LIMIT.limit({ key: `${path}:${viewer.id}` })).success) return refuse(CLOSE.flooding);
  // People on the waiting list can't slip past it into the movie.
  if (path === '/movie' && !(await theRoom(env).hasPlace(viewer.id))) return refuse(CLOSE.left);
  const headers = new Headers({ Upgrade: 'websocket', 'X-Guest': asciiJson({ viewer, ip } satisfies Guest) });
  return (path === '/live' ? theRoom(env) : theMovie(env)).fetch(new Request(req.url, { headers }));
}
/** Headers carry plain letters only, and names can hold anything. */
const asciiJson = (v: unknown) => JSON.stringify(v).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
function refuse(code: number) {
  const pair = new WebSocketPair();
  pair[1].accept();
  pair[1].close(code);
  return new Response(null, { status: 101, webSocket: pair[0] });
}
