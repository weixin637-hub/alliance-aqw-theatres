import { CLOSE, type End } from '../../shared/protocol.ts';
import BeatWorker from './beat.worker.ts?worker';

const listeners = new Set<() => void>();
let beat: Worker | undefined;
function onBeat(f: () => void) {
  if (!beat) {
    beat = new BeatWorker();
    beat.onmessage = () => listeners.forEach((g) => g());
  }
  listeners.add(f);
  return () => listeners.delete(f);
}

const FINAL = new Set<number>(Object.values(CLOSE));

/** A connection that keeps itself alive and comes back by itself after a drop. */
export class Link {
  onText?: (message: unknown) => void;
  onData?: (data: ArrayBuffer) => void;
  onOpen?: () => void;
  onLost?: () => void;
  /** Closed on purpose by the server. It will not try again. */
  onEnd?: (code: number) => void;
  private ws?: WebSocket;
  private tries = 0;
  private alive = true;
  private done = false;
  private readonly stopBeat: () => void;

  constructor(private readonly path: string) {
    this.stopBeat = onBeat(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) return;
      if (!this.alive) return this.drop();
      this.alive = false;
      this.ws.send('ping');
    });
    this.open();
  }
  private open() {
    const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}${this.path}`);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => {
      this.alive = true;
      this.onOpen?.();
    };
    ws.onmessage = ({ data }) => {
      this.alive = true;
      this.tries = 0;
      if (data === 'pong') return;
      if (typeof data !== 'string') return this.onData?.(data);
      const message = JSON.parse(data) as { t?: string };
      if (message.t !== 'end') return this.onText?.(message);
      ended((message as End).code);
      ws.close();
    };
    ws.onclose = ({ code }) => ended(code);
    const ended = (code: number) => {
      if (this.ws !== ws || this.done) return;
      this.ws = undefined;
      // Silence and crowding are worth another try; everything else was deliberate.
      if (FINAL.has(code) && code !== CLOSE.stale && code !== CLOSE.flooding) {
        this.stop();
        this.onEnd?.(code);
        return;
      }
      this.onLost?.();
      const wait = code === CLOSE.flooding ? 15_000 : Math.min(4000, 300 * 2 ** this.tries++) * (0.7 + Math.random() * 0.3);
      setTimeout(() => !this.done && this.open(), wait);
    };
  }
  /** Give up on a dead connection and open a new one, without waiting for it to finish closing. */
  drop() {
    const old = this.ws;
    if (!old) return;
    old.onclose?.(new CloseEvent('close', { code: 1006 }));
    old.onclose = old.onmessage = null;
    old.close();
  }
  get waiting() {
    return this.ws?.bufferedAmount ?? 0;
  }
  get ready() {
    return this.ws?.readyState === WebSocket.OPEN;
  }
  send(message: object | ArrayBuffer | Uint8Array<ArrayBuffer>) {
    if (!this.ready) return false;
    this.ws!.send(message instanceof ArrayBuffer || message instanceof Uint8Array ? message : JSON.stringify(message));
    return true;
  }
  stop() {
    this.done = true;
    this.stopBeat();
    this.ws?.close(CLOSE.left);
  }
}
