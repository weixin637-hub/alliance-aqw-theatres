import { cleanText, isDiscordId } from '../shared/text.ts';
import { banReason, base64url, prepare, randomToken, sha256, SESSION_MS, type Viewer } from './db.ts';
import { securityLog, type ReadyEnv } from './env.ts';
import { addressOf, cookie, json, readCookie, redirect, Refusal, SESSION_COOKIE, SIGNIN_COOKIE } from './http.ts';

const DISCORD = 'https://discord.com';
function discordUrl(env: ReadyEnv, path: string) {
  const test = env.DISCORD_TEST_URL;
  const local = test && ['localhost', '127.0.0.1'].includes(new URL(test).hostname);
  return `${local ? test : DISCORD}${path}`;
}

export async function startSignIn(req: Request, env: ReadyEnv) {
  const state = randomToken();
  const verifier = randomToken();
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const to = new URL(discordUrl(env, '/oauth2/authorize'));
  to.search = new URLSearchParams({
    response_type: 'code', client_id: env.DISCORD_CLIENT_ID, scope: 'identify guilds', state,
    redirect_uri: `${new URL(req.url).origin}/auth/callback`, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'none',
  }).toString();
  return redirect(to.href, [cookie(SIGNIN_COOKIE, `${state}.${verifier}`, 600, 'Lax')]);
}

interface DiscordUser { id: string; username: string; global_name?: string | null; avatar?: string | null; mfa_enabled?: boolean }

/** Discord sends people back here. Its token is used for two questions, then cancelled. */
export async function finishSignIn(req: Request, env: ReadyEnv) {
  const url = new URL(req.url);
  const clear = cookie(SIGNIN_COOKIE, '', 0, 'Lax');
  const [state, verifier] = (readCookie(req, SIGNIN_COOKIE) ?? '').split('.');
  const code = url.searchParams.get('code');
  if (url.searchParams.get('error')) return redirect('/?signin=cancelled', [clear]);
  if (!code || !state || !verifier || url.searchParams.get('state') !== state) {
    securityLog('signin-state-mismatch', { ip: addressOf(req) });
    return redirect('/?signin=expired', [clear]);
  }
  const basic = `Basic ${btoa(`${env.DISCORD_CLIENT_ID}:${env.DISCORD_CLIENT_SECRET}`)}`;
  const form = (body: Record<string, string>) => ({ method: 'POST', headers: { Authorization: basic, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() });

  const reply = await fetch(discordUrl(env, '/api/oauth2/token'), form({ grant_type: 'authorization_code', code, redirect_uri: `${url.origin}/auth/callback`, code_verifier: verifier }));
  if (!reply.ok) {
    securityLog('signin-token-refused', { ip: addressOf(req), status: reply.status });
    return redirect('/?signin=failed', [clear]);
  }
  const { access_token: token } = await reply.json<{ access_token: string }>();
  try {
    const ask = (path: string) => fetch(discordUrl(env, path), { headers: { Authorization: `Bearer ${token}` } });
    const [who, where] = await Promise.all([ask('/api/v10/users/@me'), ask('/api/v10/users/@me/guilds')]);
    // If Discord can't answer, nobody gets in.
    if (!who.ok || !where.ok) return redirect('/?signin=failed', [clear]);
    const user = await who.json<DiscordUser>();
    const guilds = new Set((await where.json<{ id: string }[]>()).map((g) => g.id));
    if (!isDiscordId(user.id)) return redirect('/?signin=failed', [clear]);

    await prepare(env.DB);
    if ((await banReason(env, user.id)) !== null) {
      securityLog('banned-signin', { ip: addressOf(req) });
      return redirect('/?signin=banned', [clear]);
    }
    const rows = await env.DB.prepare(`SELECT key, guild_id FROM alliances WHERE guild_id IS NOT NULL`).all<{ key: string; guild_id: string }>();
    // Only the matching alliances are kept; the rest of the server list ends here.
    const matches = rows.results.filter((a) => guilds.has(a.guild_id)).map((a) => a.key);
    const session = randomToken();
    const now = Date.now();
    const pic = user.avatar && /^(a_)?[0-9a-f]{32}$/.test(user.avatar) ? `${user.id}/${user.avatar}` : '';
    await env.DB.prepare(`INSERT INTO sessions (hash, user_id, name, pic, mfa, matches, created, seen, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(await sha256(session), user.id, cleanText(user.global_name) || cleanText(user.username) || 'Guest', pic, user.mfa_enabled ? 1 : 0, JSON.stringify(matches), now, now, now + SESSION_MS)
      .run();
    return redirect('/', [clear, cookie(SESSION_COOKIE, session, SESSION_MS / 1000, 'Strict')]);
  } finally {
    await fetch(discordUrl(env, '/api/oauth2/token/revoke'), form({ token, token_type_hint: 'access_token' })).catch(() => securityLog('token-revoke-failed', {}));
  }
}

/** "Which alliance are you from?" The answer is checked against what Discord said. */
export async function chooseAlliance(env: ReadyEnv, viewer: Viewer, key: unknown, ip: string) {
  const alliance = typeof key === 'string' ? await env.DB.prepare(`SELECT key, label, enabled FROM alliances WHERE key = ?`).bind(key).first<{ key: string; label: string; enabled: number }>() : null;
  if (!alliance) throw new Refusal(400, 'Pick one of the alliances on the list.');
  const owner = viewer.role === 'owner';
  if (!alliance.enabled && !owner) throw new Refusal(403, `${alliance.label} isn’t open yet. An admin has to switch it on first.`);
  if (!viewer.matches.includes(alliance.key) && !owner) {
    securityLog('wrong-alliance', { ip, alliance: alliance.key });
    throw new Refusal(403, `Discord says you aren’t in the ${alliance.label} server. Pick another alliance, or join their server and sign in again.`);
  }
  if ((await banReason(env, viewer.id)) !== null) throw new Refusal(403, 'This account is banned.');
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(`UPDATE sessions SET alliance = ?, seen = ? WHERE hash = ?`).bind(alliance.key, now, viewer.hash),
    env.DB.prepare(`INSERT INTO profiles (id, name, pic, alliance, created, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?5) ON CONFLICT (id) DO UPDATE SET name = ?2, pic = ?3, alliance = ?4, seen = ?5`).bind(viewer.id, viewer.name, viewer.pic, alliance.key, now),
  ]);
  return json({ ok: true });
}
