/**
 * Turns the host's shared tab into two-second pieces. It runs apart from the
 * page, because browsers slow a page right down while the host is looking at
 * their movie in another tab.
 */
import { AUDIO_BITRATE, packPiece, QUALITY, SEGMENT_MS, type Level } from '../../shared/protocol.ts';
import { mediaPart, setupPart, VIDEO_SCALE, type Sample } from './mp4.ts';

export type ToEncoder = { t: 'start'; video: ReadableStream<VideoFrame>; audio?: ReadableStream<AudioData>; levels: Level[] } | { t: 'levels'; levels: Level[] } | { t: 'stop' };
export type FromEncoder = { t: 'piece'; level: Level; i: number; data: ArrayBuffer } | { t: 'failed'; why: string } | { t: 'slow' };

const FPS = 30;
const PER_PIECE = (SEGMENT_MS / 1000) * FPS;
const AVC = ['avc1.64001f', 'avc1.4d401f', 'avc1.42e01f'];
const post = (m: FromEncoder, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move);
const bytes = (v: AllowSharedBufferSource) => (ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice() : new Uint8Array(v as ArrayBuffer).slice());

interface Frame { index: number; key: boolean; data: Uint8Array }
interface Lane { level: Level; canvas: OffscreenCanvas; g: OffscreenCanvasRenderingContext2D; encoder: VideoEncoder; codec: string; avcC?: Uint8Array; frames: Frame[]; on: boolean; fresh: boolean; software: boolean; asked: number; heard: number }

let running = false;
let started = 0;
let latest: VideoFrame | undefined;
let changed = false;
let lastIndex = -1;
const lanes: Lane[] = [];

// Sound is counted in samples from the start of the show.
let sound: { encoder: AudioEncoder; codec: 'aac' | 'opus'; rate: number; config?: Uint8Array; written: number; chunks: { at: number; length: number; data: Uint8Array }[] } | undefined;
/** Sound chunks are shared by both qualities; each keeps its own place in the list. */
const soundSent: Record<Level, number> = { h: -1, l: -1 };

const pieceOf = (f: Frame) => Math.floor(f.index / PER_PIECE);

const fail = (error: unknown) => {
  if (!running) return;
  running = false;
  post({ t: 'failed', why: error instanceof Error ? error.message : String(error) });
};

/** A graphics chip that is busy can stop encoding without saying so. */
const STALL_MS = 3000;

async function makeLane(level: Level, software = false): Promise<Lane> {
  const q = QUALITY[level];
  const canvas = new OffscreenCanvas(q.width, q.height);
  // Without the graphics chip, the picture must stay in ordinary memory as well.
  const g = canvas.getContext('2d', { alpha: false, willReadFrequently: software })!;
  let config: VideoEncoderConfig | undefined;
  for (const codec of AVC) {
    const c: VideoEncoderConfig = { codec, width: q.width, height: q.height, bitrate: q.bitrate, framerate: FPS, bitrateMode: 'variable', latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: software ? 'prefer-software' : 'no-preference' };
    if ((await VideoEncoder.isConfigSupported(c)).supported) {
      config = c;
      break;
    }
  }
  if (!config) throw new Error('This browser can’t record H.264 video.');
  const lane: Lane = { level, canvas, g, codec: config.codec, frames: [], on: true, fresh: true, software, asked: 0, heard: 0, encoder: undefined as unknown as VideoEncoder };
  lane.encoder = new VideoEncoder({
    output(chunk, meta) {
      lane.heard = performance.now();
      const description = meta?.decoderConfig?.description;
      if (description) {
        lane.avcC = bytes(description);
        // The exact profile can differ from the one asked for.
        lane.codec = `avc1.${[...lane.avcC.subarray(1, 4)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const frame = { index: Math.round((chunk.timestamp / 1e6) * FPS), key: chunk.type === 'key', data };
      // A full picture starts the next piece, so the one before it is complete.
      if (frame.key && lane.frames.length && pieceOf(frame) !== pieceOf(lane.frames[0])) finish(lane);
      lane.frames.push(frame);
    },
    error: fail,
  });
  lane.encoder.configure(config);
  return lane;
}

async function makeSound() {
  const rate = 48_000;
  const base = { sampleRate: rate, numberOfChannels: 2, bitrate: AUDIO_BITRATE };
  const aac = (await AudioEncoder.isConfigSupported({ ...base, codec: 'mp4a.40.2' })).supported;
  const mine: NonNullable<typeof sound> = { encoder: undefined as unknown as AudioEncoder, codec: aac ? 'aac' : 'opus', rate, written: 0, chunks: [] };
  mine.encoder = new AudioEncoder({
    output(chunk, meta) {
      if (meta?.decoderConfig?.description) mine.config = bytes(meta.decoderConfig.description);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      mine.chunks.push({ at: Math.round((chunk.timestamp / 1e6) * rate), length: mine.codec === 'aac' ? 1024 : Math.round(((chunk.duration ?? 20_000) / 1e6) * rate), data });
    },
    error: fail,
  });
  mine.encoder.configure({ ...base, codec: aac ? 'mp4a.40.2' : 'opus' });
  sound = mine;
}

const elapsed = () => performance.now() - started;

function writeSound(left: Float32Array, right: Float32Array) {
  if (!sound || !left.length) return;
  const planar = new Float32Array(left.length * 2);
  planar.set(left);
  planar.set(right, left.length);
  const data = new AudioData({ format: 'f32-planar', sampleRate: sound.rate, numberOfFrames: left.length, numberOfChannels: 2, timestamp: Math.round((sound.written / sound.rate) * 1e6), data: planar });
  sound.encoder.encode(data);
  data.close();
  sound.written += left.length;
}
const silence = (samples: number) => {
  for (let left = Math.floor(samples); left > 0; left -= 4800) writeSound(new Float32Array(Math.min(left, 4800)), new Float32Array(Math.min(left, 4800)));
};

function hear(data: AudioData) {
  if (!sound) return data.close();
  const n = data.numberOfFrames;
  const plane = (c: number) => {
    const out = new Float32Array(n);
    data.copyTo(out, { planeIndex: Math.min(c, data.numberOfChannels - 1), format: 'f32-planar' });
    return out;
  };
  let left = plane(0);
  let right = plane(1);
  if (data.sampleRate !== sound.rate) {
    const k = data.sampleRate / sound.rate;
    const stretch = (a: Float32Array) => Float32Array.from({ length: Math.round(a.length / k) }, (_, i) => a[Math.min(a.length - 1, Math.round(i * k))]);
    left = stretch(left);
    right = stretch(right);
  }
  data.close();
  // Keep the sound beside the picture: fill real gaps, drop real overlaps.
  const should = (elapsed() / 1000) * sound.rate - left.length;
  const drift = should - sound.written;
  if (drift > sound.rate * 0.12) silence(drift);
  else if (drift < -sound.rate * 0.12) return;
  writeSound(left, right);
}

/** Package everything up to this point for one quality and send it off. */
function finish(lane: Lane) {
  const frames = lane.frames;
  lane.frames = [];
  const piece = pieceOf(frames[0]);
  if (!sound || !lane.avcC || !frames[0].key || (sound.codec === 'aac' && !sound.config)) return;
  const end = (piece + 1) * PER_PIECE;
  const unit = VIDEO_SCALE / FPS;
  // The first picture starts exactly on the piece's boundary, so pieces join without a gap.
  const at = frames.map((f, i) => (i === 0 ? piece * PER_PIECE : f.index));
  const samples: Sample[] = frames.map((f, i) => ({ data: f.data, key: f.key, duration: Math.max(1, (at[i + 1] ?? end) - at[i]) * unit }));
  const heard = sound.chunks.filter((c) => c.at > soundSent[lane.level] && c.at >= piece * 2 * sound!.rate - sound!.rate);
  if (heard.length) soundSent[lane.level] = heard[heard.length - 1].at;
  const oldest = Math.min(...lanes.filter((l) => l.on).map((l) => soundSent[l.level]));
  const init = setupPart({ ...QUALITY[lane.level], avcC: lane.avcC, audio: { codec: sound.codec, config: sound.config ?? new Uint8Array(), rate: sound.rate, channels: 2 } });
  const media = mediaPart(piece + 1, { start: at[0] * unit, samples }, { start: heard[0]?.at ?? 0, samples: heard.map((c) => ({ data: c.data, duration: c.length, key: true })) });
  sound.chunks = sound.chunks.filter((c) => c.at > oldest);
  const mime = `video/mp4; codecs="${lane.codec},${sound.codec === 'aac' ? 'mp4a.40.2' : 'opus'}"`;
  const data = packPiece(lane.level, { i: piece, s: piece * SEGMENT_MS, d: SEGMENT_MS, mime, init: init.length }, [init, media]);
  post({ t: 'piece', level: lane.level, i: piece, data: data.buffer as ArrayBuffer }, [data.buffer as ArrayBuffer]);
}

/** Move one quality from the graphics chip to the processor, and carry on with the next piece. */
async function replace(lane: Lane) {
  lane.on = false;
  const i = lanes.indexOf(lane);
  try {
    const next = await makeLane(lane.level, true);
    next.g.drawImage(lane.canvas, 0, 0);
    soundSent[lane.level] = sound ? Math.max(-1, sound.written - sound.rate) : -1;
    lanes[i] = next;
    if (lane.encoder.state !== 'closed') lane.encoder.close();
    post({ t: 'slow' });
  } catch (error) {
    fail(error);
  }
}

/** A steady clock. A paused movie sends no new pictures, so the last one is repeated. */
function beat() {
  if (!running) return;
  const index = Math.floor((elapsed() / 1000) * FPS);
  if (index > lastIndex && latest) {
    const newPiece = Math.floor(index / PER_PIECE) !== Math.floor(lastIndex / PER_PIECE) || lastIndex < 0;
    lastIndex = index;
    for (const lane of lanes) {
      if (!lane.on) continue;
      if (changed || lane.fresh) {
        const { width: W, height: H } = lane.canvas;
        const w = latest.displayWidth;
        const h = latest.displayHeight;
        const k = Math.min(W / w, H / h);
        lane.g.fillStyle = '#000';
        lane.g.fillRect(0, 0, W, H);
        lane.g.drawImage(latest, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
      }
      // A struggling computer skips a picture instead of falling behind.
      if (lane.encoder.encodeQueueSize > 8 && !newPiece) continue;
      const frame = new VideoFrame(lane.canvas, { timestamp: Math.round((index / FPS) * 1e6) });
      if (lane.heard >= lane.asked) lane.asked = performance.now();
      lane.encoder.encode(frame, { keyFrame: newPiece || lane.fresh });
      frame.close();
      lane.fresh = false;
    }
    changed = false;
  }
  for (const lane of lanes) if (lane.on && !lane.software && lane.asked > lane.heard && performance.now() - lane.asked > STALL_MS) void replace(lane);
  if (sound) {
    const late = (elapsed() / 1000 - 0.35) * sound.rate - sound.written;
    if (late > 0) silence(late);
  }
  setTimeout(beat, 1000 / FPS / 2);
}

async function read<T>(stream: ReadableStream<T>, use: (v: T) => void) {
  const reader = stream.getReader();
  while (running) {
    const { value, done } = await reader.read();
    if (done) break;
    use(value);
  }
  await reader.cancel().catch(() => undefined);
}

self.onmessage = async ({ data: m }: MessageEvent<ToEncoder>) => {
  try {
    if (m.t === 'start') {
      running = true;
      await makeSound();
      for (const level of m.levels) lanes.push(await makeLane(level));
      started = performance.now();
      void read(m.video, (f) => {
        latest?.close();
        latest = f;
        changed = true;
      }).catch(fail);
      if (m.audio) void read(m.audio, hear).catch(fail);
      beat();
    } else if (m.t === 'levels') {
      for (const lane of lanes) {
        const on = m.levels.includes(lane.level);
        // A quality that comes back waits for a full picture and recent sound.
        if (on && !lane.on) Object.assign(lane, { fresh: true, frames: [] });
        if (on && !lane.on && sound) soundSent[lane.level] = Math.max(-1, sound.written - sound.rate);
        lane.on = on;
      }
    } else {
      running = false;
      latest?.close();
      lanes.forEach((l) => l.encoder.state !== 'closed' && l.encoder.close());
      if (sound && sound.encoder.state !== 'closed') sound.encoder.close();
      self.close();
    }
  } catch (error) {
    fail(error);
  }
};
