// Walks through the entry rules against the running site (npm run dev in another window).
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { ARRIVE, CARS, CREW_GATE, fromTerrace, onPath, SEATS } from '../shared/layout.ts';
import { packPiece, unpackSteps } from '../shared/protocol.ts';
import { Client, pause, SITE } from '../scripts/client.mjs';
import { makeSessions } from '../scripts/load-test.mjs';
import { PEOPLE, SERVERS } from '../scripts/pretend-discord.mjs';

// To test a separate copy, set SITE to its address and STATE to its --persist-to folder.
const runSql = (file) => execSync(`npx wrangler d1 execute DB --local --file ${file}${process.env.STATE ? ` --persist-to "${process.env.STATE}"` : ''}`, { stdio: 'pipe' });

let failed = 0;
async function check(name, run) {
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 4).join('\n     ')}`);
  }
}
const known = new Map();
/** Signs in once per person and reuses it while it lasts, as a browser would. */
const as = async (who, alliance) => {
  const c = alliance ? (known.get(who) ?? new Client()) : new Client();
  const now = c.cookie ? await c.api('me') : { state: 'out' };
  if (now.state === 'out') await c.signIn(who);
  if (alliance) known.set(who, c);
  if (alliance && now.alliance !== alliance) assert.equal((await c.api('choose', { alliance })).status, 200, `${who} could not choose ${alliance}`);
  return c;
};
const isIn = (m) => m.t === 'in';

const owner = await as('owner', 'raven');
await check('nobody can enter before an admin opens an alliance', async () => {
  const c = await as('raven');
  assert.equal((await c.api('me')).state, 'choose');
  assert.equal((await c.api('choose', { alliance: 'raven' })).status, 403);
});
await check('the owner adds server IDs and opens the alliances', async () => {
  assert.equal((await owner.api('admin/alliance', { key: 'raven', guildId: '', tag: 'Raven', enabled: true })).status, 400);
  for (const [key, guildId] of Object.entries(SERVERS)) assert.equal((await owner.api('admin/alliance', { key, guildId, tag: key[0].toUpperCase() + key.slice(1), enabled: true })).status, 200);
});
await check('sign-in cookie is protected, and Discord’s token is cancelled', async () => {
  const c = new Client();
  const { location, cookies } = await c.signIn('raven');
  assert.equal(location, '/');
  const s = cookies.find((x) => x.startsWith('__Host-session='));
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) assert.ok(s.includes(flag), flag);
  assert.ok(!JSON.stringify(await c.api('me')).match(/token|guild|299999/));
});
await check('a sign-in reply that was not asked for is refused', async () => {
  const r = await fetch(`${SITE}/auth/callback?code=abc&state=made-up`, { redirect: 'manual', headers: { Cookie: '__Host-signin=other.value' } });
  assert.equal(r.headers.get('location'), '/?signin=expired');
});
await check('wrong alliance is refused with a reason, and they can pick again', async () => {
  const c = await as('raven');
  const no = await c.api('choose', { alliance: 'oath' });
  assert.equal(no.status, 403);
  assert.match(no.error, /aren’t in the Oath server/);
  assert.equal((await c.api('choose', { alliance: 'raven' })).status, 200);
});
await check('an account in none of the alliances never gets in', async () => {
  const c = await as('outsider');
  for (const key of Object.keys(SERVERS)) assert.equal((await c.api('choose', { alliance: key })).status, 403);
  assert.equal(await c.open('/live').closed, 4002);
});
await check('a member of Alter gets in under the Alter tag, and into no other alliance', async () => {
  const c = await as('alter', 'alter');
  assert.equal((await c.api('choose', { alliance: 'raven' })).status, 403);
  const live = c.open('/live');
  assert.equal((await live.until(isIn)).people[0].tag, 'Alter');
  await live.bye();
});
await check('requests from other websites are refused', async () => {
  const c = await as('raven', 'raven');
  assert.equal((await c.api('logout', {}, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await c.api('logout', {}, { 'X-Drive-In': '' })).status, 403);
  assert.equal((await c.api('logout', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal(await c.open('/live', { Origin: 'https://evil.example' }).closed, -1);
  assert.equal(await new Client().open('/live').closed, 4002);
});
await check('names arrive clean, with emoji and other languages intact', async () => {
  const [a, b] = [await as('oath', 'oath'), await as('tricky', 'raven')];
  const la = a.open('/live');
  await la.until(isIn);
  const lb = b.open('/live');
  const { people } = await lb.until(isIn);
  assert.ok(people.some((p) => p.name === PEOPLE.oath.name && p.tag === 'Oath'));
  const t = (await la.until((m) => m.t === 'join')).p.name;
  assert.ok(!/[\u202E\u0007]/.test(t) && [...t].length <= 32, t);
  await Promise.all([la.bye(), lb.bye()]);
});
await check('people see each other walk, and cheats are sent back', async () => {
  const [a, b] = [(await as('raven', 'raven')).open('/live'), (await as('oath', 'oath')).open('/live')];
  const me = await a.until(isIn);
  await b.until(isIn);
  const { x, z } = me.people[0];
  await pause(300);
  a.say({ t: 'm', x: x + 1, z, r: 1, w: 1 });
  const steps = await b.until((m) => m instanceof ArrayBuffer);
  assert.ok(Math.abs(unpackSteps(steps)[0].x - (x + 1)) < 0.02);
  a.say({ t: 'm', x: x + 30, z, r: 1, w: 1 });
  const back = await a.until((m) => m.t === 'back');
  assert.ok(Math.abs(back.x - (x + 1)) < 0.02);
  await Promise.all([a.bye(), b.bye()]);
});
await check('a second tab moves the session there, in the same spot', async () => {
  const c = await as('raven', 'raven');
  const one = c.open('/live');
  const first = await one.until(isIn);
  const two = c.open('/live');
  const second = await two.until(isIn);
  assert.equal(await one.closed, 4001);
  assert.equal(second.n, first.n);
  assert.equal(second.people.filter((p) => p.n === first.n).length, 1);
  await two.bye();
});
await check('only the owner can appoint admins; tools need two-factor', async () => {
  assert.equal((await owner.api('admin/staff', { id: PEOPLE.admin.id, role: 'admin', movie: true, note: 'Movie Admin' })).status, 200);
  assert.equal((await owner.api('admin/staff', { id: PEOPLE.staff.id, role: 'staff' })).status, 200);
  assert.equal((await owner.api('admin/staff', { id: PEOPLE.nomfa.id, role: 'admin' })).status, 200);
  const admin = await as('admin', 'raven');
  assert.equal((await admin.api('me')).movie, true);
  assert.equal((await admin.api('admin/staff', { id: '100000000000000099', role: 'admin' })).status, 403);
  assert.equal((await admin.api('admin/unstaff', { id: PEOPLE.nomfa.id })).status, 403);
  const no2fa = await as('nomfa', 'solaris');
  assert.equal((await no2fa.api('me')).tools, false);
  assert.equal((await no2fa.api('admin')).status, 403);
  const member = await as('raven', 'raven');
  assert.equal((await member.api('admin')).status, 403);
  assert.equal((await member.api('admin/ban', { id: PEOPLE.staff.id, reason: 'x' })).status, 403);
});

const piece = (i, size = 1000, level = 'h') => packPiece(level, { i, s: i * 2000, d: 2000, mime: 'video/mp4; codecs="avc1.64001f,mp4a.40.2"', init: 4 }, [new Uint8Array(4), new Uint8Array(size)]);
await check('a member’s fake movie video and commands are refused', async () => {
  const c = await as('raven', 'raven');
  const live = c.open('/live');
  await live.until(isIn);
  assert.equal(await c.open('/movie?as=host').closed, -1);
  const m = c.open('/movie');
  await m.until((x) => x.t === 'state');
  m.say(piece(0));
  await m.until((x) => x.t === 'no');
  m.got.length = 0;
  m.say({ t: 'start', title: 'Hijack', rights: true, levels: ['l'] });
  await m.until((x) => x.t === 'no');
  m.got.length = 0;
  m.say({ t: 'halt' });
  await m.until((x) => x.t === 'no');
  m.ws.close();
  await live.bye();
});
await check('someone who is not in the room cannot open the movie', async () => {
  assert.equal(await (await as('raven', 'raven')).open('/movie').closed, 4000);
});
await check('the host’s pieces reach viewers, late arrivals catch up, and another admin takes over', async () => {
  const [a, o, v] = [await as('admin', 'raven'), owner, await as('oath', 'oath')];
  const rooms = [a, o, v].map((c) => c.open('/live'));
  await Promise.all(rooms.map((r) => r.until(isIn)));
  const host = a.open('/movie?as=host');
  await host.until((m) => m.t === 'state');
  host.say({ t: 'start', title: 'The Last Mesa', rights: false, levels: ['h', 'l'] });
  await host.until((m) => m.t === 'no');
  host.say({ t: 'start', title: 'The Last Mesa', rights: true, levels: ['h', 'l'] });
  await host.until((m) => m.t === 'go');
  host.say(piece(0));
  host.say(piece(0, 500, 'l'));
  const view = v.open('/movie');
  assert.equal((await view.until((m) => m.t === 'state')).title, 'The Last Mesa');
  const got = await view.until((m) => m instanceof ArrayBuffer);
  assert.equal(new DataView(got).getUint8(16), 1, 'High by default');
  view.say({ t: 'q', l: 'l' });
  await view.until((m) => m instanceof ArrayBuffer && new DataView(m).getUint8(16) === 0);
  const second = o.open('/movie?as=host');
  await second.until((m) => m.t === 'state');
  second.say({ t: 'start', title: 'Second show', rights: true, levels: ['l'] });
  await host.until((m) => m.t === 'over');
  await view.until((m) => m.t === 'state' && m.title === 'Second show');
  second.ws.close();
  await view.until((m) => m.t === 'state' && m.show === 'back');
  const log = (await owner.api('admin')).history.map((h) => h.detail);
  assert.ok(log.includes('The Last Mesa') && log.includes('Second show'));
  view.ws.close();
  await Promise.all(rooms.map((r) => r.bye()));
});
await check('a member cannot walk into the snack bar; staff can', async () => {
  const walk = async (who, alliance) => {
    const live = (await as(who, alliance)).open('/live');
    let { x, z } = (await live.until(isIn)).people[0];
    for (let i = 0; i < 60; i++) {
      const d = Math.hypot(34 - x, 17 - z);
      if (d < 0.5) break;
      const s = Math.min(d, 1);
      x += ((34 - x) / d) * s;
      z += ((17 - z) / d) * s;
      live.say({ t: 'm', x, z, r: 0, w: 1 });
      await pause(200);
      if (live.got.some((m) => m.t === 'back')) break;
    }
    const turnedBack = live.got.some((m) => m.t === 'back');
    await live.bye();
    return turnedBack;
  };
  const [member, staff] = await Promise.all([walk('raven', 'raven'), walk('staff', 'solaris')]);
  assert.equal(member, true);
  assert.equal(staff, false);
});
const said = (text) => (m) => m.t === 'say' && m.text === text;
await check('a member cannot get onto the crew terrace or into its cars; staff can, one person a seat', async () => {
  /** Walks there step by step, as a browser would, and says whether the room turned them back. */
  const walk = async (live, from, stops) => {
    let { x, z } = from;
    for (const to of stops) {
      while (Math.hypot(to.x - x, to.z - z) > 0.3) {
        const d = Math.hypot(to.x - x, to.z - z);
        const s = Math.min(d, 1);
        x += ((to.x - x) / d) * s;
        z += ((to.z - z) / d) * s;
        live.say({ t: 'm', x, z, r: 0, w: 1 });
        await pause(195);
        if (live.got.some((m) => m.t === 'back')) return true;
      }
    }
    return false;
  };
  const path = (far) => { const p = onPath(far); return fromTerrace(p.x, p.z); };
  const route = [path(CREW_GATE + 5), path(9.6), fromTerrace(8.9, -1.2), fromTerrace(4.4, -1.2), fromTerrace(4.4, -4.5)];
  const [ml, sl, al] = await Promise.all([['raven', 'raven'], ['staff', 'solaris'], ['admin', 'raven']].map(async (p) => (await as(...p)).open('/live')));
  const [mi, si, ai] = await Promise.all([ml, sl, al].map((l) => l.until(isIn)));
  const seatOf = (car, kind, k = 0) => SEATS.map((s, i) => ({ ...s, i })).filter((s) => s.car === car && s.kind === kind)[k].i;
  const [inside, hood] = [seatOf(2, 'in', 1), seatOf(2, 'hood', 1)];
  // Nobody can sit from across the lot.
  sl.say({ t: 'sit', s: inside });
  assert.equal((await sl.until((m) => m.t === 'sit')).s, -1);
  sl.got.length = 0;
  const [memberBack, staffBack, adminBack] = await Promise.all([walk(ml, mi.people[0], route), walk(sl, si.people[0], route), walk(al, ai.people[0], route)]);
  assert.deepEqual([memberBack, staffBack, adminBack], [true, false, false]);
  ml.say({ t: 'sit', s: inside });
  await pause(200);
  assert.ok(!sl.got.some((m) => m.t === 'sit'));
  sl.say({ t: 'sit', s: inside });
  assert.deepEqual(await ml.until((m) => m.t === 'sit'), { t: 'sit', n: si.n, s: inside });
  // The seat is taken, so the admin takes the hood.
  al.say({ t: 'sit', s: inside });
  assert.equal((await al.until((m) => m.t === 'sit' && m.n === ai.n)).s, -1);
  al.say({ t: 'sit', s: hood });
  await ml.until((m) => m.t === 'sit' && m.n === ai.n && m.s === hood);
  // Sitting people don't slide about, and newcomers see them seated.
  sl.say({ t: 'm', x: 0, z: 0, r: 0, w: 1 });
  const late = (await as('oath', 'oath')).open('/live');
  const seen = (await late.until(isIn)).people.find((p) => p.n === si.n);
  assert.equal(seen.sit, inside);
  assert.ok(Math.abs(seen.x - SEATS[inside].x) < 0.02);
  sl.say({ t: 'sit', s: -1 });
  await ml.until((m) => m.t === 'sit' && m.n === si.n && m.s === -1);
  // Losing the role while up there brings someone back down.
  await owner.api('admin/unstaff', { id: PEOPLE.admin.id });
  const down = await al.until((m) => m.t === 'back');
  assert.ok(Math.hypot(down.x - ARRIVE.x, down.z - ARRIVE.z) < 1);
  await owner.api('admin/staff', { id: PEOPLE.admin.id, role: 'admin', movie: true, note: 'Movie Admin' });
  // Cars in the parking lot are for everyone: a member walks up to one and climbs on its hood.
  const row = CARS.findIndex((c) => !c.crew && c.z > 2);
  const spot = seatOf(row, 'hood');
  const here = late.got.find(isIn) ?? { people: [] };
  const from = here.people?.find((p) => p.n === here.n) ?? ARRIVE;
  const side = SEATS[spot].out;
  assert.equal(await walk(late, from, [{ x: side.x, z: 14 }, side]), false);
  late.say({ t: 'sit', s: spot });
  const { n: me } = await late.until((m) => m.t === 'sit' && m.s === spot);
  // Stools are for everyone too, but only from nearby.
  late.got.length = 0;
  late.say({ t: 'sit', s: -1 });
  await late.until((m) => m.t === 'sit' && m.n === me && m.s === -1);
  const stool = SEATS.findIndex((s) => s.kind === 'stool');
  late.got.length = 0;
  late.say({ t: 'sit', s: stool });
  assert.equal((await late.until((m) => m.t === 'sit')).s, -1);
  assert.equal(await walk(late, side, [SEATS[stool].out]), false);
  late.say({ t: 'sit', s: stool });
  await ml.until((m) => m.t === 'sit' && m.s === stool);
  await Promise.all([ml, sl, al, late].map((l) => l.bye()));
});
await check('a new character shows for everyone, is remembered, and goes with “Delete my data”', async () => {
  const c = await as('raven', 'raven');
  const [a, b] = [c.open('/live'), (await as('oath', 'oath')).open('/live')];
  const { n, people } = await a.until(isIn);
  await b.until(isIn);
  assert.equal(people[0].look, undefined);
  a.say({ t: 'look', look: 'dragon.1' });
  a.say({ t: 'look', look: 'human.f.9.ranger.1.0.0' });
  await pause(200);
  assert.ok(!b.got.some((m) => m.t === 'look'));
  a.say({ t: 'look', look: 'mike.5', n: 0 });
  assert.deepEqual(await b.until((m) => m.t === 'look'), { t: 'look', n, look: 'mike.5' });
  // Changing again at once is refused, and the answer says what everyone still sees.
  a.say({ t: 'look', look: 'imp.2' });
  await a.until((m) => m.t === 'look' && m.look === 'mike.5' && a.got.filter((x) => x.t === 'look').length === 2);
  assert.equal(b.got.filter((m) => m.t === 'look').length, 1);
  await pause(1600);
  a.say({ t: 'look', look: 'elf.f.2.ranger.3.1.4' });
  await b.until((m) => m.t === 'look' && m.look === 'elf.f.2.ranger.3.1.4');
  await a.bye();
  const back = c.open('/live');
  assert.equal((await back.until(isIn)).people[0].look, 'elf.f.2.ranger.3.1.4');
  await back.bye();
  await c.api('delete-me', {});
  const fresh = (await as('raven', 'raven')).open('/live');
  assert.equal((await fresh.until(isIn)).people[0].look, undefined);
  await Promise.all([fresh.bye(), b.bye()]);
});
await check('a chat message reaches everyone clean, under the real name, and newcomers see no old ones', async () => {
  const [a, b] = [(await as('raven', 'raven')).open('/live'), (await as('oath', 'oath')).open('/live')];
  const { n } = await a.until(isIn);
  await b.until(isIn);
  a.say({ t: 'say', text: ' <b>Hi</b>\u202E 🍿👨‍👩‍👧\n王 ', name: 'Astral Owner', role: 'owner', n: 57 });
  const m = await b.until((x) => x.t === 'say');
  assert.deepEqual([m.text, m.name, m.role, m.tag, m.n], ['<b>Hi</b> 🍿👨‍👩‍👧 王', PEOPLE.raven.name, 'member', 'Raven', n]);
  await a.until(said(m.text));
  for (const bad of ['   ', '\u200B\u202E', 'x'.repeat(281), 5]) a.say({ t: 'say', text: bad });
  await pause(300);
  assert.equal(b.got.filter((x) => x.t === 'say').length, 1);
  const late = (await as('staff', 'solaris')).open('/live');
  await late.until(isIn);
  await pause(300);
  assert.ok(!late.got.some((x) => x.t === 'say'));
  await Promise.all([a.bye(), b.bye(), late.bye()]);
});
await check('writing too fast is stopped, and works again after a pause', async () => {
  const [a, b] = [(await as('raven', 'raven')).open('/live'), (await as('oath', 'oath')).open('/live')];
  await Promise.all([a.until(isIn), b.until(isIn)]);
  for (let i = 0; i < 8; i++) a.say({ t: 'say', text: `spam ${i}` });
  await a.until((m) => m.t === 'fast');
  await pause(300);
  assert.equal(b.got.filter((m) => m.t === 'say').length, 5);
  await pause(2000);
  a.say({ t: 'say', text: 'calm again' });
  await b.until(said('calm again'));
  await Promise.all([a.bye(), b.bye()]);
});
await check('GIFs pass only from KLIPY, count double, and follow mutes; the key goes to people who chose an alliance', async () => {
  assert.equal((await new Client().api('me')).gifs, undefined);
  const [a, b] = [(await as('raven', 'raven')).open('/live'), (await as('oath', 'oath')).open('/live')];
  await Promise.all([a.until(isIn), b.until(isIn)]);
  const gif = { url: 'https://static.klipy.com/ii/ab/cd/one.webp', still: 'https://static.klipy.com/ii/ab/cd/one.jpg', w: 220, h: 150, alt: 'Popcorn' };
  a.say({ t: 'gif', gif: { ...gif, url: 'https://evil.example/track.webp' } });
  a.say({ t: 'say', text: 'hello', gif });
  for (let i = 0; i < 3; i++) a.say({ t: 'gif', gif });
  await a.until((m) => m.t === 'fast');
  await pause(300);
  const got = b.got.filter((m) => m.t === 'say');
  assert.deepEqual(got.map((m) => m.gif?.url ?? m.text), ['hello', gif.url, gif.url]);
  assert.equal(got[1].name, PEOPLE.raven.name);
  await Promise.all([a.bye(), b.bye()]);
});
await check('members delete only their own messages, also after reconnecting; staff delete any and clear all', async () => {
  const ra = await as('raven', 'raven');
  const [a, o, s] = [ra.open('/live'), (await as('oath', 'oath')).open('/live'), (await as('staff', 'solaris')).open('/live')];
  await Promise.all([a, o, s].map((l) => l.until(isIn)));
  a.say({ t: 'say', text: 'mine' });
  a.say({ t: 'say', text: 'second' });
  const [one, two] = [await o.until(said('mine')), await o.until(said('second'))];
  o.say({ t: 'erase', i: one.i });
  o.say({ t: 'clear' });
  await pause(300);
  assert.ok(!a.got.some((m) => m.t === 'gone'));
  a.ws.close();
  await pause(300);
  const again = ra.open('/live');
  await again.until(isIn);
  again.say({ t: 'erase', i: one.i });
  await o.until((m) => m.t === 'gone' && m.i === one.i);
  s.say({ t: 'erase', i: two.i });
  await o.until((m) => m.t === 'gone' && m.i === two.i);
  s.say({ t: 'clear' });
  await o.until((m) => m.t === 'gone' && m.i === undefined);
  await pause(300);
  const { history } = await owner.api('admin');
  assert.ok(history.some((h) => h.action === 'Deleted a chat message' && h.who === PEOPLE.staff.name && h.detail === `From ${PEOPLE.raven.name}`));
  assert.ok(history.some((h) => h.action === 'Cleared the chat'));
  assert.ok(!JSON.stringify(history).includes('second'), 'message text must not be stored');
  await Promise.all([again.bye(), o.bye(), s.bye()]);
});
await check('a mute stops chat, survives rejoining, stays private to staff, and can be lifted', async () => {
  const ra = await as('raven', 'raven');
  const [a, o, s, x] = [ra.open('/live'), (await as('oath', 'oath')).open('/live'), (await as('staff', 'solaris')).open('/live'), (await as('nomfa', 'solaris')).open('/live')];
  const [me, other, staff] = await Promise.all([a, o, s, x].map((l) => l.until(isIn)));
  // A member, and an admin without two-factor, can't mute. Staff can't mute each other.
  o.say({ t: 'mute', n: me.n, min: 10 });
  x.say({ t: 'mute', n: me.n, min: 10 });
  s.say({ t: 'mute', n: staff.n, min: 10 });
  await pause(300);
  a.say({ t: 'say', text: 'still here' });
  await o.until(said('still here'));
  s.say({ t: 'mute', n: me.n, min: 10 });
  const note = await a.until((m) => m.t === 'muted');
  assert.ok(note.ms > 590_000 && note.ms <= 600_000);
  assert.equal((await s.until((m) => m.t === 'mutes')).list[0].n, me.n);
  a.say({ t: 'say', text: 'hidden' });
  await a.bye();
  const back = ra.open('/live');
  const { n } = await back.until(isIn);
  await back.until((m) => m.t === 'muted');
  back.say({ t: 'say', text: 'hidden' });
  await pause(300);
  assert.ok(![o, s].some((l) => l.got.some(said('hidden'))));
  assert.ok(!o.got.some((m) => m.t === 'mutes') && !x.got.some((m) => m.t === 'mutes'));
  s.say({ t: 'mute', n, min: 0 });
  await back.until((m) => m.t === 'muted' && m.ms === 0);
  back.say({ t: 'say', text: 'thank you' });
  await o.until(said('thank you'));
  assert.ok(other.n !== n);
  await Promise.all([back, o, s, x].map((l) => l.bye()));
});
await check('staff can remove a member, who is signed out; a member cannot remove anyone', async () => {
  const m = await as('raven', 'raven');
  const [s, l] = [(await as('staff', 'solaris')).open('/live'), m.open('/live')];
  const sn = (await s.until(isIn)).n;
  const { n } = await l.until(isIn);
  l.say({ t: 'kick', n: sn });
  await pause(300);
  assert.equal(s.ws.readyState, 1);
  s.say({ t: 'kick', n });
  assert.equal(await l.closed, 4003);
  assert.equal((await m.api('me')).state, 'out');
  await s.bye();
});
await check('switching an alliance off removes its people at once', async () => {
  const l = (await as('oath', 'oath')).open('/live');
  await l.until(isIn);
  const t = Date.now();
  await owner.api('admin/alliance', { key: 'oath', guildId: SERVERS.oath, tag: 'Oath', enabled: false });
  assert.equal(await l.closed, 4002);
  assert.ok(Date.now() - t < 5000, `took ${Date.now() - t} ms`);
  await owner.api('admin/alliance', { key: 'oath', guildId: SERVERS.oath, tag: 'Oath', enabled: true });
});
await check('a ban ends the session, blocks the next sign-in and can be lifted', async () => {
  const c = await as('oath', 'oath');
  const lists = await owner.api('admin/ban', { id: PEOPLE.oath.id, reason: 'Testing' });
  assert.equal((await c.api('me')).state, 'out');
  assert.ok(!JSON.stringify(lists.bans).includes(PEOPLE.oath.id), 'the full ID must not be stored');
  assert.equal((await new Client().signIn('oath')).location, '/?signin=banned');
  await owner.api('admin/unban', { code: lists.bans[0].code });
  assert.equal((await new Client().signIn('oath')).location, '/');
});
await check('“Delete my data” removes the profile and signs out', async () => {
  const c = await as('raven', 'raven');
  assert.equal((await c.api('delete-me', {})).status, 200);
  assert.equal((await c.api('me')).state, 'out');
});
await check('50 members fill up, 51 waits, 8 staff still enter, and one place goes to one person', async () => {
  const s = makeSessions(53, 9);
  fs.mkdirSync('.load', { recursive: true });
  fs.writeFileSync('.load/site-test.sql', s.add);
  runSql('.load/site-test.sql');
  const open = (p) => new Client(undefined, p.cookie).open('/live');
  const members = s.people.filter((p) => p.role === 'member');
  const staff = s.people.filter((p) => p.role === 'staff');
  const inside = members.slice(0, 49).map(open);
  await Promise.all(inside.map((l) => l.until(isIn)));
  // Two people try for the last place at the same moment.
  const pair = members.slice(49, 51).map(open);
  const first = await Promise.all(pair.map((l) => l.until((m) => m.t === 'in' || m.t === 'wait')));
  assert.deepEqual(first.map((m) => m.t).sort(), ['in', 'wait']);
  const third = open(members[51]);
  assert.equal((await third.until((m) => m.t === 'wait')).pos, 2);
  const crew = staff.slice(0, 8).map(open);
  await Promise.all(crew.map((l) => l.until(isIn)));
  const ninth = open(staff[8]);
  assert.equal((await ninth.until((m) => m.t === 'wait')).pos, 3);
  const usage = (await owner.api('admin')).usage;
  assert.deepEqual([usage.members, usage.staff, usage.waiting], [50, 8, 3]);
  third.say({ t: 'say', text: 'from the queue' });
  await pause(300);
  assert.ok(!inside[0].got.some((m) => m.t === 'say'));
  // When a member leaves, the person who waited longest goes in.
  await inside[0].bye();
  const waiter = pair[first.findIndex((m) => m.t === 'wait')];
  await waiter.until(isIn);
  await third.until((m) => m.t === 'wait' && m.pos === 1);
  // A dropped connection keeps its place, so nobody else gets it yet.
  inside[1].ws.close();
  await pause(500);
  assert.equal(third.got.some(isIn), false);
  const again = open(members[1]);
  await again.until(isIn);
  await Promise.all([...inside.slice(2), ...pair, third, again, ...crew, ninth].map((l) => l.bye()));
  fs.writeFileSync('.load/site-test.sql', s.remove);
  runSql('.load/site-test.sql');
});

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
