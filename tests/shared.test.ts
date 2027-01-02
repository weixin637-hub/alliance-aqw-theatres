import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BAYS, CAR_LENGTH, CAR_REACH, carGap, CARS, CREW_CARS, CREW_GATE, CREW_LINE, downHill, fromTerrace, hillHeight, insideSnackBar, onPath, onTerrace, seatGap, SEATS, SNACK_BAR, TABLES, TERRACE, terraceHeight, towardsScreen, WALK_RADIUS } from '../shared/layout.ts';
import { BEASTS, HAIR, MECHS, PEOPLE, readLook, writeLook } from '../shared/looks.ts';
import { MAX_CHAT, MAX_ROOM_MESSAGE, outranks, packPiece, packSteps, readGif, readMovieMessage, readPiece, readRoomMessage, unpackSteps } from '../shared/protocol.ts';
import { cleanText } from '../shared/text.ts';
import { mediaPart, setupPart } from '../src/movie/mp4.ts';

test('names keep emoji and other languages, and lose tricks', () => {
  assert.equal(cleanText('オース 王 👨‍👩‍👧'), 'オース 王 👨‍👩‍👧');
  assert.equal(cleanText('José  \n Ñandú'), 'José Ñandú');
  assert.equal(cleanText('two\nlines'), 'two lines');
  assert.equal(cleanText('evil\u202Egnp.exe\u0007\u200B'), 'evilgnp.exe');
  assert.equal(cleanText('\u200D\u200D'), '');
  assert.equal([...new Intl.Segmenter().segment(cleanText('👍🏽'.repeat(50)))].length, 32);
  assert.equal(cleanText({}), '');
});
test('movement survives the trip', () => {
  const [a, b] = unpackSteps(packSteps([{ n: 57, x: -55.98, z: 12.34, r: 3, w: true }, { n: 0, x: 0, z: -0.01, r: -1, w: false }]));
  assert.deepEqual([a.n, a.x, a.z, a.w], [57, -55.98, 12.34, true]);
  assert.ok(Math.abs(a.r - 3) < 0.001 && Math.abs(b.r - (Math.PI * 2 - 1)) < 0.001);
});
test('random and malformed messages never get through or crash', () => {
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const odd = [null, -1, 1e308, '', 'h', [], {}, true, '__proto__', 'x'.repeat(99)];
  for (let i = 0; i < 20_000; i++) {
    const pick = () => odd[Math.floor(rand() * odd.length)];
    const text = rand() < 0.4 ? String.fromCharCode(...Array.from({ length: 30 }, () => 32 + rand() * 95)) : JSON.stringify({ t: ['m', 'kick', 'q', 'a', 'set', 'start', 'levels', 'say', 'erase', 'mute', 'clear', 'look', 'sit'][Math.floor(rand() * 13)], s: pick(), look: pick(), x: pick(), z: pick(), r: pick(), w: pick(), n: pick(), l: pick(), i: pick(), volume: pick(), top: pick(), title: pick(), text: pick(), min: pick(), rights: pick(), levels: pick() });
    const m = readRoomMessage(text);
    if (m?.t === 'm') assert.ok(Number.isFinite(m.x + m.z + m.r));
    readMovieMessage(text);
    readPiece(Uint8Array.from({ length: 40 }, () => rand() * 256));
  }
  assert.equal(readRoomMessage('{"t":"m","x":1e999,"z":0,"r":0,"w":1}'), undefined);
  assert.equal(readRoomMessage(`{"t":"bye","pad":"${'x'.repeat(2000)}"}`), undefined);
  assert.deepEqual(readRoomMessage('{"t":"m","x":1,"z":2,"r":0,"w":1,"role":"owner"}'), { t: 'm', x: 1, z: 2, r: 0, w: 1 });
});
test('chat messages are checked, and the longest one fits', () => {
  const say = (text: unknown) => readRoomMessage(JSON.stringify({ t: 'say', text, role: 'owner' }));
  assert.deepEqual(say('Hi 🍿'), { t: 'say', text: 'Hi 🍿' });
  assert.equal(say('x'.repeat(MAX_CHAT + 1)), undefined);
  assert.equal(say(7), undefined);
  // Quotes take two characters on the way, which is the worst case once line breaks are gone.
  assert.ok(JSON.stringify({ t: 'say', text: '"'.repeat(MAX_CHAT) }).length <= MAX_ROOM_MESSAGE);
  for (const min of [-1, 5, 1e9, '10', null]) assert.equal(readRoomMessage(JSON.stringify({ t: 'mute', n: 3, min })), undefined);
  assert.deepEqual(readRoomMessage('{"t":"mute","n":3,"min":10}'), { t: 'mute', n: 3, min: 10 });
  assert.equal(readRoomMessage('{"t":"erase","i":1.5}'), undefined);
  assert.ok(outranks('staff', 'member') && !outranks('staff', 'staff') && !outranks('admin', 'owner'));
});
test('every car has places to sit, and getting off never lands in another car', () => {
  assert.equal(CARS.filter((c) => c.crew).length, 8);
  assert.ok(BAYS.length === 30 && CARS.length > 20);
  for (const s of SEATS) {
    const car = CARS[s.car] as (typeof CARS)[number] | undefined;
    const name = `${car?.type ?? 'stool'} ${s.kind} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`;
    assert.ok(car ? carGap(car, s.x, s.z) < 0.45 : s.kind === 'stool', name);
    assert.ok(seatGap(s, s.out.x, s.out.z) < CAR_REACH, name);
    assert.equal(!!car?.crew, onTerrace(s.x, s.z));
    assert.equal(!!car?.crew, onTerrace(s.out.x, s.out.z));
    assert.ok(Math.hypot(s.out.x, s.out.z) < WALK_RADIUS && !insideSnackBar(s.out.x, s.out.z), name);
    for (const c of CARS) assert.ok(carGap(c, s.out.x, s.out.z) > 0.3, `${name} beside ${c.type}`);
    for (const t of TABLES) assert.ok(Math.hypot(t.x - s.out.x, t.z - s.out.z) > 1.05, `${name} in a table`);
    // Everyone outside a car has their body towards the movie, give or take 23 degrees.
    if (s.kind !== 'in') assert.ok(Math.abs(Math.sin((s.turn - towardsScreen(s.x, s.z)) / 2)) < 0.2, `${name} looks away`);
  }
  // Some cars stand sideways, and no two cars or tables touch.
  const lot = CARS.filter((c) => !c.crew);
  assert.ok(lot.filter((c) => c.side).length >= 5 && lot.filter((c) => !c.side).length >= 10);
  for (const t of TABLES) for (const c of CARS) assert.ok(carGap(c, t.x, t.z) > 1.3, `${c.type} by a table`);
  for (const a of CARS) for (const b of CARS) if (a !== b) for (let k = -0.5; k <= 0.5; k += 0.05) for (const x of [-1, 1]) {
    const z = k * CAR_LENGTH[a.type];
    const gap = carGap(b, a.x + x * Math.cos(a.turn) + Math.sin(a.turn) * z, a.z - x * Math.sin(a.turn) + Math.cos(a.turn) * z);
    assert.ok(gap > 1.2, `${a.type} against ${b.type}, ${gap.toFixed(2)} m`);
  }
  for (let n = 0; n < CARS.length; n++) {
    const kinds = SEATS.filter((s) => s.car === n).map((s) => s.kind);
    assert.ok(kinds.filter((k) => k === 'in').length >= 2 && kinds.includes('hood') && (kinds.includes('roof') || kinds.includes('back')), CARS[n].type);
  }
  // Everyone can sit down at once without the crew's cars.
  assert.ok(SEATS.filter((s) => !CARS[s.car]?.crew).length >= 58);
});
test('the crew hill slopes gently and has one way up', () => {
  // The whole parking area on top is flat.
  for (const c of CREW_CARS) for (const x of [-1.45, 1.45]) for (const z of [-2.9, 2.9]) assert.equal(hillHeight(c.x + x, c.z + z), TERRACE.height);
  // Every side slopes down gradually, with no step a person would notice as a wall.
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    let last: number = TERRACE.height;
    for (let r = 8; r < 29; r += 0.25) {
      const h = hillHeight(Math.cos(a) * r, Math.sin(a) * r);
      assert.ok(h <= last + 1e-9 && last - h < 0.17, `${a} ${r}`);
      last = h;
    }
    assert.equal(last, 0);
  }
  // The gate stands where the crew's part begins.
  const gate = onPath(CREW_GATE);
  assert.ok(Math.abs(downHill(gate.x, gate.z) - CREW_LINE) < 1e-9);
  const spot = (far: number) => { const p = onPath(far); return fromTerrace(p.x, p.z); };
  assert.ok(onTerrace(spot(CREW_GATE - 0.3).x, spot(CREW_GATE - 0.3).z) && !onTerrace(spot(CREW_GATE + 0.3).x, spot(CREW_GATE + 0.3).z));
  assert.equal(terraceHeight(0, 0), 0);
  for (const [s, ok] of [[0, true], [SEATS.length - 1, true], [-1, true], [SEATS.length, false], [-2, false], [1.5, false], ['1', false]] as const) assert.equal(!!readRoomMessage(JSON.stringify({ t: 'sit', s })), ok, String(s));
});
test('only characters that exist can be worn', () => {
  for (const look of ['human.f.2.ranger.3.1.4', 'elf.m.3.peasant.1.0.0', 'mike.5', 'skeleton_b.3']) {
    assert.equal(writeLook(readLook(look)!), look);
    assert.deepEqual(readRoomMessage(JSON.stringify({ t: 'look', look, n: 3 })), { t: 'look', look });
  }
  for (const look of ['human.f.3.ranger.3.1.4', 'human.x.1.ranger.1.0.0', 'human.f.1.armor.1.0.0', `human.f.1.ranger.1.0.${HAIR.length}`, 'human.f.1.ranger.1.2.0', 'human.f.1.ranger.1.0', 'imp.4', 'imp.0', 'mike.6', 'mike', 'mike.5.1', 'dragon.1', '__proto__.1', 'constructor.1', 'imp.1 ', 'imp.01e0', '', 7, null, 'x'.repeat(500)]) {
    assert.equal(readLook(look), undefined, String(look));
    assert.equal(readRoomMessage(JSON.stringify({ t: 'look', look })), undefined, String(look));
  }
  assert.equal(new Set([...PEOPLE, ...BEASTS, ...MECHS]).size, 14);
});
test('only real KLIPY pictures pass as GIFs', () => {
  const good = { url: 'https://static.klipy.com/ii/935d7ab9d8c6202580a668421940ec81/14/af/eUbp2uNc.webp', still: 'https://static2.klipy.com/ii/935d/14/af/LyWpim71.jpg', w: 220, h: 150, alt: 'Happy\u202E cat' };
  assert.deepEqual(readGif({ ...good, onerror: 'x' }), { ...good, alt: 'Happy cat' });
  for (const url of ['http://static.klipy.com/a.webp', 'https://static.klipy.com.evil.example/a.webp', 'https://evil.example/static.klipy.com/a.webp', 'https://static.klipy.com@evil.example/a.webp', 'https://static.klipy.com/a.svg', 'https://static.klipy.com/a.webp#x', 'javascript:alert(1)', 'data:image/gif;base64,AA', `https://static.klipy.com/${'a'.repeat(300)}.webp`, 7, undefined]) {
    assert.equal(readGif({ ...good, url }), undefined, String(url));
    assert.equal(readGif({ ...good, still: url }), undefined, String(url));
  }
  for (const w of [0, -5, 1e9, 1.5, '220']) assert.equal(readGif({ ...good, w }), undefined);
  const long = `https://static.klipy.com/${'a'.repeat(270)}.webp`;
  assert.ok(readRoomMessage(JSON.stringify({ t: 'gif', gif: { ...good, url: long, still: long, alt: 'x'.repeat(80) } })), 'the longest one fits');
});
test('movie pieces are checked', () => {
  const head = { i: 3, s: 6000, d: 2000, mime: 'video/mp4; codecs="avc1.64001f,mp4a.40.2"', init: 4 };
  const good = packPiece('h', head, [new Uint8Array(4), new Uint8Array(100)]);
  assert.equal(readPiece(good)?.level, 'h');
  assert.equal(readPiece(packPiece('h', { ...head, mime: 'text/html' }, [new Uint8Array(200)])), undefined);
  assert.equal(readPiece(packPiece('h', { ...head, init: 5000 }, [new Uint8Array(200)])), undefined);
  assert.equal(readPiece(new Uint8Array(3 * 1024 * 1024).fill(1)), undefined);
});
test('the snack bar is where the server thinks it is', () => {
  assert.ok(insideSnackBar(SNACK_BAR.x, SNACK_BAR.z));
  assert.ok(!insideSnackBar(SNACK_BAR.x - 6, SNACK_BAR.z));
  // The kitchen behind it is for staff too, but not the sand around it or the deck in front.
  const at = (x: number, z: number) => [SNACK_BAR.x + x * Math.cos(SNACK_BAR.turn) + z * Math.sin(SNACK_BAR.turn), SNACK_BAR.z - x * Math.sin(SNACK_BAR.turn) + z * Math.cos(SNACK_BAR.turn)] as const;
  assert.ok(insideSnackBar(...at(0, -6)) && insideSnackBar(...at(-5, -8)));
  assert.ok(!insideSnackBar(...at(0, -10)) && !insideSnackBar(...at(7, -6)) && !insideSnackBar(...at(0, 6)));
});
test('MP4 boxes add up and point at the media', () => {
  const setup = setupPart({ width: 1280, height: 720, avcC: new Uint8Array(20), audio: { codec: 'aac', config: new Uint8Array([0x11, 0x90]), rate: 48000, channels: 2 } });
  const media = mediaPart(1, { start: 0, samples: [{ data: new Uint8Array([9, 9, 9]), duration: 3000, key: true }] }, { start: 0, samples: [{ data: new Uint8Array([7]), duration: 1024, key: true }] });
  const names = (b: Uint8Array) => {
    const out: string[] = [];
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let o = 0;
    while (o < b.length) {
      out.push(String.fromCharCode(...b.subarray(o + 4, o + 8)));
      o += v.getUint32(o);
    }
    assert.equal(o, b.length);
    return out;
  };
  assert.deepEqual(names(setup), ['ftyp', 'moov']);
  assert.deepEqual(names(media), ['moof', 'mdat']);
  assert.deepEqual([...media.subarray(-4)], [9, 9, 9, 7]);
});
test('every shareable character can sit in a car', () => {
  const folder = new URL('../avatars/open/', import.meta.url);
  for (const file of readdirSync(folder)) {
    const data = gunzipSync(readFileSync(new URL(file, folder)));
    const { rigs } = JSON.parse(data.subarray(4, 4 + data.readUInt32LE(0)).toString()) as { rigs: Record<string, { moves: Record<string, unknown> }> };
    for (const [name, rig] of Object.entries(rigs)) assert.ok(rig.moves.sit, name);
  }
});
