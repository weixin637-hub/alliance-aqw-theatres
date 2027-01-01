/**
 * Writes fragmented MP4, the format every browser can play while it is still
 * arriving. One setup part describes the picture and sound; after that each
 * two-second piece stands on its own.
 */
export interface Sample { data: Uint8Array; duration: number; key: boolean }
export interface Track { start: number; samples: Sample[] }
export interface Setup {
  width: number;
  height: number;
  /** Decoder settings that the browser's own encoders hand over. */
  avcC: Uint8Array;
  audio: { codec: 'aac' | 'opus'; config: Uint8Array; rate: number; channels: number };
}
export const VIDEO_SCALE = 90_000;

type Part = Uint8Array | number[];
const u8 = (v: number) => [v & 255];
const u16 = (v: number) => [(v >> 8) & 255, v & 255];
const u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const u64 = (v: number) => [...u32(Math.floor(v / 2 ** 32)), ...u32(v >>> 0)];
const zeros = (n: number) => new Array<number>(n).fill(0);
const chars = (s: string) => [...s].map((c) => c.charCodeAt(0));

function join(parts: Part[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
function box(name: string, ...parts: Part[]) {
  const size = parts.reduce((n, p) => n + p.length, 8);
  return join([u32(size), chars(name), ...parts]);
}
const full = (name: string, version: number, flags: number, ...parts: Part[]) => box(name, u32(((version << 24) | flags) >>> 0), ...parts);
const MATRIX = [u32(0x10000), zeros(12), u32(0x10000), zeros(12), u32(0x40000000)].flat();

/** MPEG-4 descriptors: a tag, a length, then the contents. */
const descriptor = (tag: number, ...parts: Part[]) => {
  const body = join(parts);
  return join([[tag, 0x80, 0x80, 0x80, body.length], body]);
};

export function setupPart(s: Setup) {
  const video = box(
    'avc1', zeros(6), u16(1), zeros(16), u16(s.width), u16(s.height), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), u16(0xffff),
    box('avcC', s.avcC),
  );
  const { codec, config, rate, channels } = s.audio;
  const sound = [zeros(6), u16(1), zeros(8), u16(channels), u16(16), zeros(4), u16(rate), u16(0)].flat();
  const audio =
    codec === 'aac'
      ? box('mp4a', sound, full('esds', 0, 0, descriptor(3, u16(0), u8(0), descriptor(4, u8(0x40), u8(0x15), zeros(3), u32(128_000), u32(128_000), descriptor(5, config)), descriptor(6, u8(2)))))
      : box('Opus', sound, box('dOps', u8(0), u8(channels), u16(312), u32(rate), u16(0), u8(0)));
  const track = (id: number, scale: number, handler: string, name: string, head: Uint8Array, entry: Uint8Array, w: number, h: number) =>
    box(
      'trak',
      full('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(0), zeros(8), u16(0), u16(0), u16(id === 2 ? 0x100 : 0), u16(0), MATRIX, u32(w * 65536), u32(h * 65536)),
      box(
        'mdia',
        full('mdhd', 0, 0, u32(0), u32(0), u32(scale), u32(0), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, u32(0), chars(handler), zeros(12), chars(name), u8(0)),
        box(
          'minf', head, box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          box('stbl', full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, u32(0)), full('stsc', 0, 0, u32(0)), full('stsz', 0, 0, u32(0), u32(0)), full('stco', 0, 0, u32(0))),
        ),
      ),
    );
  const trex = (id: number) => full('trex', 0, 0, u32(id), u32(1), u32(0), u32(0), u32(0));
  return join([
    box('ftyp', chars('iso5'), u32(512), chars('iso5iso6mp41')),
    box(
      'moov',
      full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(0), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(3)),
      track(1, VIDEO_SCALE, 'vide', 'Picture', full('vmhd', 0, 1, zeros(8)), video, s.width, s.height),
      track(2, rate, 'soun', 'Sound', full('smhd', 0, 0, zeros(4)), audio, 0, 0),
      box('mvex', trex(1), trex(2)),
    ),
  ]);
}

/** One piece of the show. Times are counted in each track's own units. */
export function mediaPart(sequence: number, video: Track, audio: Track) {
  const tracks = [{ id: 1, ...video }, { id: 2, ...audio }].filter((t) => t.samples.length);
  const moof = (offsets: number[]) =>
    box(
      'moof', full('mfhd', 0, 0, u32(sequence)),
      ...tracks.map((t, i) =>
        box(
          'traf',
          full('tfhd', 0, 0x20000, u32(t.id)),
          full('tfdt', 1, 0, u64(t.start)),
          // Every sample lists its length, its size, and whether it is a full picture.
          full('trun', 0, 0x701, u32(t.samples.length), u32(offsets[i]), t.samples.flatMap((s) => [...u32(s.duration), ...u32(s.data.length), ...u32(s.key ? 0x02000000 : 0x01010000)])),
        ),
      ),
    );
  const sizes = tracks.map((t) => t.samples.reduce((n, s) => n + s.data.length, 0));
  let at = moof(tracks.map(() => 0)).length + 8;
  const offsets = sizes.map((n) => (at += n) - n);
  return join([moof(offsets), u32(8 + sizes.reduce((a, b) => a + b, 0)), chars('mdat'), ...tracks.flatMap((t) => t.samples.map((s) => s.data))]);
}
