import assert from 'node:assert/strict';
import { test } from 'node:test';
import { insideSnackBar, SNACK_BAR } from '../shared/layout.ts';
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
    const text = rand() < 0.4 ? String.fromCharCode(...Array.from({ length: 30 }, () => 32 + rand() * 95)) : JSON.stringify({ t: ['m', 'kick', 'q', 'a', 'set', 'start', 'levels', 'say', 'erase', 'mute', 'clear'][Math.floor(rand() * 11)], x: pick(), z: pick(), r: pick(), w: pick(), n: pick(), l: pick(), i: pick(), volume: pick(), top: pick(), title: pick(), text: pick(), min: pick(), rights: pick(), levels: pick() });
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
