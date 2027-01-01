// A browser stand-in for tests: signs in, calls the site and opens live connections.
export const SITE = process.env.SITE ?? 'http://127.0.0.1:8787';
export class Client {
  constructor(site = SITE, cookie = '') {
    this.site = site;
    this.cookie = cookie;
  }
  async signIn(as) {
    const start = await fetch(`${this.site}/auth/login`, { redirect: 'manual' });
    const temp = start.headers.getSetCookie()[0].split(';')[0];
    const go = await fetch(start.headers.get('location'), { redirect: 'manual', headers: { 'x-as': as } });
    const back = await fetch(go.headers.get('location'), { redirect: 'manual', headers: { Cookie: temp } });
    const session = back.headers.getSetCookie().find((c) => c.startsWith('__Host-session='));
    this.cookie = session?.split(';')[0] ?? '';
    return { location: back.headers.get('location'), cookies: back.headers.getSetCookie() };
  }
  async api(path, body, headers = {}) {
    const r = await fetch(`${this.site}/api/${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { Cookie: this.cookie, ...(body ? { Origin: this.site, 'X-Drive-In': '1' } : {}), ...headers } });
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  }
  /** Opens a live connection. `closed` resolves with the close code. */
  open(path, headers = {}) {
    const ws = new WebSocket(`${this.site.replace(/^http/, 'ws')}${path}`, { headers: { Cookie: this.cookie, Origin: this.site, ...headers } });
    ws.binaryType = 'arraybuffer';
    const got = [];
    const waiting = [];
    const look = () => {
      for (const w of [...waiting]) {
        const m = got.find(w.test);
        if (!m) continue;
        waiting.splice(waiting.indexOf(w), 1);
        w.done(m);
      }
    };
    ws.addEventListener('message', ({ data }) => {
      if (data === 'pong') return;
      got.push(typeof data === 'string' ? JSON.parse(data) : data);
      look();
    });
    const closed = new Promise((done) => {
      waiting.push({ test: (m) => m.t === 'end', done: (m) => (done(m.code), ws.close()) });
      ws.addEventListener('close', (e) => done(e.code));
      ws.addEventListener('error', () => done(-1));
    });
    const until = (test, ms = 4000) => new Promise((done, failed) => {
      const t = setTimeout(() => failed(new Error(`Nothing matched in ${ms} ms. Got: ${JSON.stringify(got.filter((g) => !(g instanceof ArrayBuffer)).map((g) => g.t))}`)), ms);
      waiting.push({ test, done: (m) => (clearTimeout(t), done(m)) });
      look();
    });
    return { ws, got, closed, until, say: (m) => ws.send(m instanceof ArrayBuffer || ArrayBuffer.isView(m) ? m : JSON.stringify(m)), bye: () => (ws.readyState === 1 && ws.send('{"t":"bye"}'), closed) };
  }
}
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));
