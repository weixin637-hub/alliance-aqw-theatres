import { KIND, UPLOAD, type Level } from '../../shared/protocol.ts';
import { Link } from '../net/socket.ts';
import EncoderWorker from './encoder.worker.ts?worker';
import type { FromEncoder, ToEncoder } from './encoder.worker.ts';

interface TrackReader<T> { readable: ReadableStream<T> }
type Processor = new (o: { track: MediaStreamTrack }) => TrackReader<unknown>;
const TrackProcessor = (self as { MediaStreamTrackProcessor?: Processor }).MediaStreamTrackProcessor;

/** Hosting needs a computer with Chrome or Edge. */
export const canHost = () => !!TrackProcessor && 'VideoEncoder' in self && 'AudioEncoder' in self && !!navigator.mediaDevices?.getDisplayMedia && !matchMedia('(pointer: coarse)').matches;

const CHUNK = 128 * 1024;
/** More than this waiting to go out means the connection can't keep up. */
const JAM = 1_200_000;

export class Host {
  /** The show ended, with a reason to display when the host didn't end it themself. */
  onEnd?: (why: string) => void;
  onNote?: (text: string) => void;
  stream?: MediaStream;
  private link?: Link;
  private worker?: Worker;
  private levels: Level[] = ['l'];
  private allowed: Level[] = ['l'];
  private title = '';
  private retry = 0;
  private answer?: (m: { t: string; n?: number; by?: string }) => void;
  sent: Record<Level, number> = { h: 0, l: 0 };

  private connect() {
    return new Promise<void>((done, failed) => {
      if (this.link?.ready) return done();
      this.link?.stop();
      const link = new Link('/movie?as=host');
      this.link = link;
      const timer = setTimeout(() => failed(new Error('The movie relay didn’t answer. Try again.')), 10_000);
      link.onOpen = () => {
        clearTimeout(timer);
        done();
        // After a dropped connection, pick the show up again.
        if (this.worker) this.begin();
      };
      link.onText = (m) => {
        const msg = m as { t: string; by?: string };
        if (msg.t === 'over') this.finish(msg.by ? `${msg.by} took over or stopped the movie.` : 'The movie was stopped.');
        else if (msg.t === 'no') this.finish('You don’t have movie control.');
        else this.answer?.(msg);
      };
      link.onEnd = () => {
        clearTimeout(timer);
        failed(new Error('You don’t have movie control, or you have been signed out.'));
        this.finish('You were disconnected.');
      };
    });
  }

  /** About ten seconds of sending, to find a steady upload speed in megabits a second. */
  async measure(progress: (share: number) => void) {
    await this.connect();
    const junk = new Uint8Array(CHUNK);
    for (let i = 0; i < CHUNK; i += 65_536) crypto.getRandomValues(junk.subarray(i, i + 65_536));
    junk[0] = KIND.test;
    const TIME = 9000;
    const WARMUP = 2000;
    const start = performance.now();
    let counted = 0;
    let from = 0;
    let to = 0;
    await new Promise<void>((done, failed) => {
      const give = () => this.link!.send(junk) || failed(new Error('The connection dropped during the check. Try again.'));
      const stop = setTimeout(done, TIME + 4000);
      this.answer = (m) => {
        if (m.t !== 'got') return;
        const t = performance.now() - start;
        progress(Math.min(1, t / TIME));
        if (t > WARMUP) {
          if (!from) from = t;
          else counted += m.n ?? 0;
          to = t;
        }
        if (t < TIME) return give();
        clearTimeout(stop);
        done();
      };
      // Four in flight fill the line without piling up. Fast lines pause here instead of using data for nothing.
      for (let i = 0; i < 4; i++) give();
    });
    this.answer = undefined;
    return to > from ? (counted * 8) / 1000 / (to - from) : 0;
  }

  static levelsFor(mbps: number): Level[] {
    return mbps >= UPLOAD.high ? ['h', 'l'] : ['l'];
  }

  /** Must be called from a click: the browser shows its own "choose a tab" window. */
  async share(title: string, levels: Level[]) {
    const options = {
      video: { displaySurface: 'browser', frameRate: { ideal: 30 }, width: { max: 1920 }, height: { max: 1080 } },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      selfBrowserSurface: 'exclude', surfaceSwitching: 'include', systemAudio: 'exclude', monitorTypeSurfaces: 'exclude', preferCurrentTab: false,
    } as DisplayMediaStreamOptions;
    const stream = await navigator.mediaDevices.getDisplayMedia(options);
    await this.connect();
    const [video] = stream.getVideoTracks();
    const [audio] = stream.getAudioTracks();
    this.stream = stream;
    this.title = title;
    this.levels = this.allowed = levels;
    video.contentHint = 'motion';
    video.addEventListener('ended', () => this.stop());
    if (!audio) this.onNote?.('No sound is being shared. To add it, stop and share again with “Also share tab audio” switched on.');

    this.begin();
    const worker = new EncoderWorker();
    this.worker = worker;
    worker.onmessage = ({ data: m }: MessageEvent<FromEncoder>) => {
      if (m.t === 'failed') return this.stop(`The movie couldn’t be recorded: ${m.why}`);
      if (m.t === 'slow') return this.onNote?.('Your graphics chip is busy, so the movie is now encoded by the processor. Closing other heavy programs helps.');
      this.send(m.level, m.data);
    };
    const readers = [video, audio].filter(Boolean).map((track) => new TrackProcessor!({ track }).readable);
    const message: ToEncoder = { t: 'start', video: readers[0] as ReadableStream<VideoFrame>, audio: readers[1] as ReadableStream<AudioData> | undefined, levels };
    worker.postMessage(message, readers);
  }
  private begin() {
    this.link?.send({ t: 'start', title: this.title, rights: true, levels: this.levels });
  }

  private send(level: Level, data: ArrayBuffer) {
    const link = this.link;
    if (!link?.ready) return;
    const jammed = link.waiting > JAM;
    if (jammed && this.levels.includes('h')) {
      this.use(['l'], 'Your upload slowed down, so only Low quality is being sent for now.');
      this.retry = Date.now() + 60_000;
    } else if (this.retry && Date.now() > this.retry && link.waiting === 0) {
      this.retry = 0;
      this.use(this.allowed, 'Your upload recovered, so High quality is back.');
    }
    if (jammed && level === 'h') return;
    if (link.send(data)) this.sent[level]++;
  }
  private use(levels: Level[], note?: string) {
    if (levels.join() === this.levels.join()) return;
    this.levels = levels;
    this.worker?.postMessage({ t: 'levels', levels } satisfies ToEncoder);
    this.link?.send({ t: 'levels', levels });
    if (note) this.onNote?.(note);
  }
  /** An admin capped everyone at Low, so High isn't worth sending. */
  cap(top: Level, measured: Level[]) {
    if (!this.worker) return;
    this.allowed = top === 'l' ? ['l'] : measured;
    if (!this.retry) this.use(this.allowed);
  }

  stop(why = '') {
    this.link?.send({ t: 'halt' });
    this.finish(why);
  }
  private finish(why: string) {
    const was = !!this.worker;
    this.worker?.postMessage({ t: 'stop' } satisfies ToEncoder);
    this.worker = undefined;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.link?.stop();
    this.link = undefined;
    if (was) this.onEnd?.(why);
  }
  get live() {
    return !!this.worker;
  }
}
