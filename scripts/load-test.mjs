// Fills the theatre with 58 pretend people who walk and watch, and measures it.
//   node scripts/load-test.mjs prepare        writes .load/add.sql, .load/remove.sql and .load/people.json
//   node scripts/load-test.mjs run --site https://... --minutes 120
// Test accounts are rows added straight to the database by its owner. The site
// has no secret test sign-in, and no real Discord account can have such an ID.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { packPiece, unpackSteps } from '../shared/protocol.ts';
import { Client, pause } from './client.mjs';

export function makeSessions(members, staff) {
  const now = Date.now();
  const people = [];
  const rows = [];
  for (let i = 0; i < members + staff; i++) {
    const role = i < members ? 'member' : 'staff';
    const id = `test-${role}-${String(i).padStart(2, '0')}`;
    const token = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    people.push({ id, role, cookie: `__Host-session=${token}` });
    rows.push(`INSERT INTO sessions (hash, user_id, name, pic, mfa, matches, alliance, created, seen, expires) VALUES ('${hash}', '${id}', 'Test ${role} ${i}', '', 1, '["raven"]', 'raven', ${now}, ${now}, ${now + 12 * 3_600_000});`);
    // The first staff account hosts the pretend movie.
    if (role === 'staff') rows.push(`INSERT OR REPLACE INTO staff (id, role, movie, note, added_by, added) VALUES ('${id}', '${i === members ? 'admin' : 'staff'}', ${i === members ? 1 : 0}, 'Load test', 'load test', ${now});`);
  }
  return { people, add: rows.join('\n'), remove: `DELETE FROM sessions WHERE user_id LIKE 'test-%';\nDELETE FROM staff WHERE id LIKE 'test-%';\n` };
}

const middle = (list, p = 0.5) => (list.length ? [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] : NaN);

async function run(site, minutes, walking, chat) {
  const people = JSON.parse(fs.readFileSync('.load/people.json', 'utf8'));
  const inside = [...people.filter((p) => p.role === 'member').slice(0, 50), ...people.filter((p) => p.role === 'staff').slice(0, 8)];
  const extra = people.filter((p) => p.role === 'member')[50];
  const isIn = (m) => m.t === 'in';
  const stat = { drops: 0, ticks: [], sent: 0, pieces: 0, missed: 0, bytes: 0, delays: [], edges: new Map(), spread: [], said: 0, heard: 0 };
  let over = false;

  console.log(`Joining ${inside.length} people to ${site}`);
  const bots = [];
  for (let at = 0; at < inside.length; at += 10) {
    bots.push(...(await Promise.all(inside.slice(at, at + 10).map(async (p, k) => {
      const c = new Client(site, p.cookie);
      const live = c.open('/live');
      const me = await live.until(isIn, 15_000);
      const spot = me.people[0];
      const bot = { i: at + k, p, c, live, x: spot.x, z: spot.z, a: (at + k) * 0.6, next: -1, sentAt: new Map() };
      live.ws.addEventListener('close', () => over || stat.drops++);
      return bot;
    }))));
  }
  const byPlace = new Map(bots.map((b) => [b.live.got.find(isIn).n, b]));
  const wait = new Client(site, extra.cookie).open('/live');
  const turned = await wait.until((m) => m.t === 'wait' || m.t === 'in', 15_000);
  console.log(`Person 51: ${turned.t === 'wait' ? `waiting, position ${turned.pos}` : 'GOT IN, which is wrong'}`);

  // One listener measures how long a step takes to come back to everyone.
  for (const b of bots) {
    b.live.ws.addEventListener('message', ({ data }) => {
      if (!(data instanceof ArrayBuffer)) return void (data.startsWith('{"t":"say"') && stat.heard++);
      const now = performance.now();
      for (const s of unpackSteps(data)) {
        const from = byPlace.get(s.n);
        const t = from?.sentAt.get(Math.round(s.x * 100));
        if (t && Math.random() < 0.02) stat.ticks.push(now - t);
      }
      b.live.got.length = 0;
    });
  }

  const viewers = await Promise.all(bots.map(async (b) => {
    const m = b.c.open('/movie');
    await m.until((x) => x.t === 'state', 15_000);
    m.ws.addEventListener('close', () => over || stat.drops++);
    m.ws.addEventListener('message', ({ data }) => {
      if (!(data instanceof ArrayBuffer)) return;
      const v = new DataView(data);
      const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 19, v.getUint16(17))));
      if (b.next >= 0 && head.i > b.next) stat.missed += head.i - b.next;
      b.next = head.i + 1;
      stat.pieces++;
      stat.bytes += data.byteLength;
      if (head.i % 2 === 0) m.say({ t: 'a', i: head.i });
      const now = performance.now();
      const e = stat.edges.get(head.i) ?? { first: now, last: now, n: 0 };
      stat.edges.set(head.i, { first: Math.min(e.first, now), last: Math.max(e.last, now), n: e.n + 1 });
      m.got.length = 0;
    });
    return m;
  }));

  const host = bots.find((b) => b.p.role === 'staff').c.open('/movie?as=host');
  await host.until((m) => m.t === 'state', 15_000);
  host.ws.addEventListener('close', () => over || stat.drops++);
  host.say({ t: 'start', title: 'Load test', rights: true, levels: ['h', 'l'] });
  await host.until((m) => m.t === 'go');
  // Pieces the size of a real 2 Mbps and 0.8 Mbps movie.
  const noise = { h: randomBytes(491_000), l: randomBytes(199_000) };
  let n = 0;
  const movie = setInterval(() => {
    for (const level of ['h', 'l']) host.say(packPiece(level, { i: n, s: n * 2000, d: 2000, mime: 'video/mp4; codecs="avc1.64001f,mp4a.40.2"', init: 4 }, [new Uint8Array(4), noise[level]]));
    n++;
  }, 2000);

  const walk = setInterval(() => {
    for (const b of bots) {
      if (b.i >= bots.length * walking) continue;
      b.a += 0.16;
      b.x = Math.round((b.x + Math.cos(b.a) * 0.9) * 100) / 100;
      b.z = Math.round((b.z + Math.sin(b.a) * 0.9) * 100) / 100;
      b.live.say({ t: 'm', x: b.x, z: b.z, r: b.a % 6.28, w: 1 });
      b.sentAt.set(Math.round(b.x * 100), performance.now());
      if (b.sentAt.size > 30) b.sentAt.delete(b.sentAt.keys().next().value);
      stat.sent++;
    }
  }, 250);
  // Everyone writes in turn, spread evenly over each minute.
  let turn = 0;
  const talk = chat ? setInterval(() => {
    bots[turn++ % bots.length].live.say({ t: 'say', text: `Message ${turn}, great movie 🍿` });
    stat.said++;
  }, 60_000 / (bots.length * chat)) : undefined;
  const beat = setInterval(() => [...bots.map((b) => b.live), ...viewers, host, wait].forEach((l) => l.ws.readyState === 1 && l.ws.send('ping')), 20_000);

  const start = Date.now();
  const report = (title) => {
    const secs = (Date.now() - start) / 1000;
    const spreads = [...stat.edges.values()].filter((e) => e.n >= viewers.length * 0.9).map((e) => e.last - e.first);
    console.log(`${title} ${(secs / 60).toFixed(1)} min | dropped ${stat.drops} | step delay ${middle(stat.ticks).toFixed(0)} ms, slowest 5% ${middle(stat.ticks, 0.95).toFixed(0)} ms | pieces ${stat.pieces}, missed ${stat.missed} | all viewers within ${middle(spreads).toFixed(0)} ms, worst ${Math.max(0, ...spreads).toFixed(0)} ms | chat ${stat.said} sent, ${stat.heard} of ${stat.said * bots.length} received | ${((stat.bytes * 8) / 1e6 / secs).toFixed(0)} Mbps out`);
    return secs;
  };
  const every = setInterval(() => report('  '), Math.min(60_000, Math.max(15_000, minutes * 6000)));
  await pause(minutes * 60_000);
  for (const t of [movie, walk, talk, beat, every]) clearInterval(t);
  await pause(500);
  const secs = report('Done');
  // Messages coming in are what the free plan counts: 20 of them make one request.
  const incoming = stat.sent + stat.said + n * 2 + stat.pieces / 2;
  const perHour = (incoming / 20 / secs) * 3600;
  console.log(`Free plan: ${Math.round(perHour).toLocaleString('en')} requests an hour with ${Math.round(walking * 100)}% of people walking and ${chat} chat messages a minute each. The daily 100,000 would last ${(100_000 / perHour).toFixed(1)} hours.`);
  over = true;
  host.say({ t: 'halt' });
  await pause(300);
  await Promise.all([...bots.map((b) => b.live.bye()), wait.bye()]);
  process.exit(stat.drops || stat.missed || stat.heard !== stat.said * bots.length || turned.t !== 'wait' ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
  if (process.argv[2] === 'prepare') {
    const s = makeSessions(51, 8);
    fs.mkdirSync('.load', { recursive: true });
    fs.writeFileSync('.load/people.json', JSON.stringify(s.people));
    fs.writeFileSync('.load/add.sql', s.add);
    fs.writeFileSync('.load/remove.sql', s.remove);
    console.log('Wrote .load/add.sql, .load/remove.sql and .load/people.json. They work for 12 hours; keep people.json private.');
  } else if (process.argv[2] === 'run') await run(option('site', 'http://127.0.0.1:8787'), Number(option('minutes', 1)), Number(option('walking', 1)), Number(option('chat', 1)));
  else console.log('Use: prepare, or run --site <address> --minutes <number> --walking <0 to 1> --chat <messages a minute each>');
}
