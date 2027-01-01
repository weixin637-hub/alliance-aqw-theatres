import * as THREE from 'three';
import { SCREEN } from '../config';
import type { Controls } from '../controls';
import { button, el } from './dom.ts';

/** An unused button hides after this long, and looking away this long brings it back. */
const PATIENCE_MS = 3 * 60_000;
const AWAY_MS = 2000;
/** Seconds of the slow zoom towards the screen, and back. */
const ZOOM_IN = 3.2;
const ZOOM_OUT = 1.9;

interface Parts {
  camera: THREE.PerspectiveCamera;
  controls: Controls;
  /** What is on the big screen now: the shared video, or the picture our own film is drawn on. */
  picture: () => HTMLVideoElement | HTMLCanvasElement;
  /** The viewer's own quality choice, when there is one to make. */
  quality: () => HTMLElement | undefined;
  /** False while a window is open or someone is choosing clothes. */
  mayShow: () => boolean;
  /** The chat moves beside the picture, and back to its corner. */
  chat: (beside: boolean) => void;
  /** True while someone is writing in the chat. */
  writing: () => boolean;
  calm: boolean;
  touch: boolean;
  done: (steer: boolean) => void;
}

/**
 * Watching the movie in full screen. Looking at the screen brings up a small button;
 * it glides the view into the picture, and then the picture itself fills the display.
 * The movie's own player is only restyled, never moved or restarted, so it stays in step.
 */
export class Watch {
  /** `in` and `out` are the two zooms; `on` is the full picture. */
  state: 'off' | 'in' | 'on' | 'out' = 'off';
  private readonly open: HTMLButtonElement;
  private readonly bar = el('div', { id: 'watch-bar' });
  private readonly veil = el('div', { id: 'watch-veil', attrs: { 'aria-hidden': 'true' } });
  private shownAt = 0;
  private awayAt = 0;
  private spent = false;
  private filling?: HTMLElement;
  private before?: { from: THREE.Vector3; to: THREE.Vector3; yaw: number; pitch: number; steer: boolean };
  private idle = 0;
  private timer = 0;
  private stepped = false;
  /** When someone last stopped writing in the chat. */
  private wrote = -Infinity;

  constructor(private readonly p: Parts) {
    this.open = button(p.touch ? 'Full screen' : 'Full screen (F)', () => void this.enter(), 'watch');
    this.open.classList.add('off');
    this.open.prepend(el('i', { attrs: { 'aria-hidden': 'true' } }));
    document.getElementById('hud')!.append(this.open);
    document.body.append(this.veil, this.bar);
    addEventListener('keydown', (e) => {
      if (this.state !== 'off' && e.code === 'Escape') return this.leave();
      if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.state !== 'off') this.leave();
      else if (!this.open.classList.contains('off')) void this.enter();
      else return;
      e.preventDefault();
    });
    // The browser's own way out of full screen, and the phone's back gesture.
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement || !this.stepped) return;
      // Esc while writing only stops the writing. The movie then goes on filling the window.
      if (this.p.writing() || performance.now() - this.wrote < 400) {
        this.stepped = false;
        (document.activeElement as HTMLElement | null)?.blur();
      } else this.leave();
    });
    document.getElementById('chat')!.addEventListener('focusout', () => (this.wrote = performance.now()));
    addEventListener('popstate', () => this.state !== 'off' && this.leave(true));
    for (const name of ['pointermove', 'pointerdown', 'keydown', 'focusin'] as const) addEventListener(name, () => this.state === 'on' && this.stir());
  }

  /** True while the picture covers everything, so the world behind it needn't be drawn. */
  get covered() {
    return this.state === 'on';
  }

  /** Called every frame: shows, places and hides the button, and keeps the right picture in front. */
  update(now: number) {
    if (this.state !== 'off') {
      // The movie can start or stop meanwhile, and the picture follows.
      if (this.state !== 'out' && this.filling) this.fill(this.p.picture());
      return;
    }
    const seen = this.p.mayShow() && this.looking();
    if (seen) {
      if (!this.shownAt) this.shownAt = now;
      this.awayAt = 0;
    } else {
      this.awayAt ||= now;
      if (now - this.awayAt > AWAY_MS) {
        this.shownAt = 0;
        this.spent = false;
      }
    }
    if (this.shownAt && now - this.shownAt > PATIENCE_MS) this.spent = true;
    const show = seen && !this.spent;
    this.open.classList.toggle('off', !show);
    this.open.tabIndex = show ? 0 : -1;
    if (!show) return;
    // Just under the lower corner of the movie screen, so it never covers the picture, or
    // as near to that as the view allows.
    corner.set(SCREEN.x + SCREEN.width / 2 + 1, SCREEN.y - SCREEN.height / 2 - 1.3, SCREEN.z + SCREEN.curve).project(this.p.camera);
    const { offsetWidth: w, offsetHeight: h } = this.open;
    const x = THREE.MathUtils.clamp(((corner.x + 1) / 2) * innerWidth - w, 12, innerWidth - w - 12);
    const y = THREE.MathUtils.clamp(((1 - corner.y) / 2) * innerHeight, 70, innerHeight - h - 150);
    this.open.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  /** True when at least half of the movie screen is in view, from the front. */
  private looking() {
    const { camera } = this.p;
    if (camera.position.z < SCREEN.z + 3) return false;
    let seen = 0;
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) {
      corner.set(SCREEN.x + (i / 4 - 0.5) * SCREEN.width, SCREEN.y + (k / 2 - 0.5) * SCREEN.height, SCREEN.z).project(camera);
      if (corner.z < 1 && Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1) seen++;
    }
    return seen >= 8;
  }

  async enter() {
    if (this.state !== 'off') return;
    const { camera, controls } = this.p;
    this.state = 'in';
    this.open.classList.add('off');
    const from = camera.position.clone();
    this.before = { from, to: from.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(10)), yaw: controls.yaw, pitch: controls.tilt, steer: controls.steers };
    controls.release(true);
    controls.away = true;
    controls.touring = true;
    document.body.classList.add('watching');
    history.pushState({ watching: true }, '');
    // Asked for at once, because browsers only allow it right after a press. Phones that
    // refuse, such as iPhones, fill the browser window instead.
    this.stepped = false;
    void Promise.resolve(document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })).then(() => (this.stepped = !!document.fullscreenElement), () => undefined);
    const seconds = this.p.calm ? 0 : ZOOM_IN;
    if (seconds) {
      // Close enough that the picture just fills the view.
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const back = Math.max(SCREEN.height / 2 / tan, SCREEN.width / 2 / (tan * camera.aspect)) * 0.99;
      controls.goTo({ name: 'Movie', from: [SCREEN.x, SCREEN.y, SCREEN.z + 0.5 + back], to: [SCREEN.x, SCREEN.y, SCREEN.z] }, seconds);
    }
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.veil.classList.add('on');
      document.body.classList.add('cinema');
      this.p.chat(true);
      this.fill(this.p.picture());
      this.bar.replaceChildren(...[button(this.p.touch ? 'Back to the drive-in' : 'Back to the drive-in (F)', () => this.leave()), this.p.quality()].filter((n) => n !== undefined));
      this.timer = window.setTimeout(() => {
        this.state = 'on';
        this.stir();
      }, 700);
    }, Math.max(0, seconds * 1000 - 350));
  }

  leave(byBack = false) {
    if (this.state !== 'in' && this.state !== 'on') return;
    const { controls } = this.p;
    clearTimeout(this.timer);
    clearTimeout(this.idle);
    this.state = 'out';
    this.stepped = false;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    if (!byBack && (history.state as { watching?: boolean } | null)?.watching) history.back();
    this.filling?.classList.add('fading');
    if (document.body.classList.contains('cinema')) this.p.chat(false);
    document.body.classList.remove('cinema');
    this.veil.classList.remove('on');
    this.bar.classList.remove('on');
    const { from, to, yaw, pitch, steer } = this.before!;
    const seconds = this.p.calm ? 0 : ZOOM_OUT;
    controls.goTo({ name: 'Back', from: from.toArray(), to: to.toArray() }, seconds);
    this.timer = window.setTimeout(() => {
      this.fill(undefined);
      this.state = 'off';
      this.shownAt = this.awayAt = 0;
      this.spent = false;
      controls.away = false;
      controls.touring = false;
      controls.face(yaw, pitch);
      document.body.classList.remove('watching');
      this.p.done(steer);
    }, Math.max(seconds * 1000 + 30, 600));
  }

  /** Puts one picture in front of everything, and the last one back where it was. */
  private fill(next: HTMLElement | undefined) {
    if (next === this.filling) return;
    this.filling?.classList.remove('filling', 'fading');
    if (this.filling instanceof HTMLCanvasElement) this.filling.remove();
    this.filling = next;
    if (!next) return;
    // Our own film lives outside the page until now; a shared video is already in it.
    if (!next.isConnected) document.body.append(next);
    next.classList.add('filling');
  }

  /** The bar shows while someone moves, and fades when they settle down to watch. */
  private stir() {
    this.bar.classList.add('on');
    document.body.classList.remove('settled');
    clearTimeout(this.idle);
    this.idle = window.setTimeout(() => {
      if (this.bar.contains(document.activeElement) && document.activeElement instanceof HTMLSelectElement) return this.stir();
      this.bar.classList.remove('on');
      document.body.classList.add('settled');
    }, 2800);
  }

  close() {
    clearTimeout(this.timer);
    clearTimeout(this.idle);
    this.fill(undefined);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    document.body.classList.remove('watching', 'settled', 'cinema');
    this.veil.remove();
    this.bar.remove();
    this.open.remove();
    this.state = 'off';
  }
}
const corner = new THREE.Vector3();
