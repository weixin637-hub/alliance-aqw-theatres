// Stands in for Discord while testing on this computer. It is strict on purpose:
// wrong client details, a reused code or a bad PKCE proof are all refused.
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';

export const SERVERS = { raven: '200000000000000001', solaris: '200000000000000002', vanaheim: '200000000000000003', stormforged: '200000000000000004', oath: '200000000000000005', alter: '200000000000000006' };
export const PEOPLE = {
  owner: { id: '100000000000000001', name: 'Astral Owner', in: ['raven'], mfa: true },
  admin: { id: '100000000000000002', name: 'Movie Admin', in: ['raven', 'oath'], mfa: true },
  staff: { id: '100000000000000003', name: 'Helpful Staff', in: ['solaris'], mfa: true },
  nomfa: { id: '100000000000000004', name: 'Staff Without 2FA', in: ['solaris'], mfa: false },
  raven: { id: '100000000000000005', name: 'Raven 🦅 José', in: ['raven'], mfa: false },
  oath: { id: '100000000000000006', name: 'オース 王 👨‍👩‍👧', in: ['oath'], mfa: false },
  alter: { id: '100000000000000009', name: 'Alter Member', in: ['alter'], mfa: false },
  outsider: { id: '100000000000000007', name: 'Outsider', in: [], mfa: false },
  tricky: { id: '100000000000000008', name: '<img src=x onerror=alert(1)>\u202Egnp.\u0007 and a very long name that goes on', in: ['raven'], mfa: false },
};
const CLIENT = '900000000000000001';
const SECRET = 'pretend-secret-for-this-computer';
const codes = new Map();
const tokens = new Map();
export const seen = { revoked: 0, issued: 0, refused: [] };

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:8899');
  const send = (status, body, headers = {}) => res.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(typeof body === 'string' ? body : JSON.stringify(body));
  let text = '';
  for await (const part of req) text += part;
  const form = new URLSearchParams(text);
  const basicOk = req.headers.authorization === `Basic ${Buffer.from(`${CLIENT}:${SECRET}`).toString('base64')}`;
  const who = tokens.get((req.headers.authorization ?? '').replace('Bearer ', ''));

  if (url.pathname === '/oauth2/authorize') {
    const q = Object.fromEntries(url.searchParams);
    if (q.client_id !== CLIENT || q.scope !== 'identify guilds' || q.code_challenge_method !== 'S256' || !q.code_challenge || !q.state) return send(400, 'Bad sign-in request');
    const back = (key) => {
      const code = randomBytes(12).toString('hex');
      codes.set(code, { key, challenge: q.code_challenge, redirect: q.redirect_uri });
      return `${q.redirect_uri}?code=${code}&state=${encodeURIComponent(q.state)}`;
    };
    if (q.as || req.headers['x-as']) return res.writeHead(302, { Location: back(q.as ?? req.headers['x-as']) }).end();
    const links = Object.entries(PEOPLE).map(([key, p]) => `<p><a href="${back(key).replaceAll('&', '&amp;')}">${key}</a> (${p.in.join(', ') || 'no alliance'}${p.mfa ? ', 2FA on' : ''})</p>`).join('');
    return send(200, `<!doctype html><meta charset="utf-8"><title>Pretend Discord</title><body style="font:18px sans-serif;margin:3em"><h1>Pretend Discord</h1><p>For testing on this computer. Sign in as:</p>${links}<p><a href="${q.redirect_uri}?error=access_denied&amp;state=${q.state}">cancel</a></p>`, { 'Content-Type': 'text/html' });
  }
  if (url.pathname === '/api/oauth2/token') {
    const c = codes.get(form.get('code'));
    codes.delete(form.get('code'));
    const proof = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
    if (!basicOk || !c || c.challenge !== proof || c.redirect !== form.get('redirect_uri')) {
      seen.refused.push(!basicOk ? 'client' : !c ? 'code' : 'proof');
      return send(400, { error: 'invalid_grant' });
    }
    const token = randomBytes(16).toString('hex');
    tokens.set(token, c.key);
    seen.issued++;
    return send(200, { access_token: token, token_type: 'Bearer', expires_in: 604800, refresh_token: 'x', scope: 'identify guilds' });
  }
  if (url.pathname === '/api/oauth2/token/revoke') {
    if (basicOk && tokens.delete(form.get('token'))) seen.revoked++;
    return send(200, {});
  }
  if (!who) return send(401, { message: '401: Unauthorized' });
  const p = PEOPLE[who];
  if (url.pathname === '/api/v10/users/@me') return send(200, { id: p.id, username: who, global_name: p.name, avatar: null, mfa_enabled: p.mfa });
  if (url.pathname === '/api/v10/users/@me/guilds') return send(200, [...p.in.map((k) => ({ id: SERVERS[k], name: k })), { id: '299999999999999999', name: 'A private server' }]);
  return send(404, {});
});
