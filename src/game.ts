import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CLOSE, MAX_PEOPLE, MOVES_PER_SECOND, MUTES, outranks, unpackSteps, type Level, type Person, type RoomToClient } from '../shared/protocol.ts';
import { REFUSED, setRole } from './access';
import { SNACK_BAR } from './config';
import { Controls, type View } from './controls';
import type { Me } from './main.ts';
import { Host } from './movie/host.ts';
import { Player } from './movie/player.ts';
import { Link } from './net/socket.ts';
import { Chat, muteName } from './ui/chat.ts';
import { $, api, button, el, openDialog } from './ui/dom.ts';
import { movieControls } from './ui/share.ts';
import { Tags } from './ui/tags.ts';
import { Crowd } from './world/crowd';
import { buildWorld, type Detail } from './world/world';

/** Camera stops for the speed test. The avatar stays where it is. */
const VIEWS: View[] = [
  { name: 'Arrive', from: [3, 2.1, 28], to: [9.5, 7, -30] },
  { name: 'Front row', from: [-5.5, 1.7, -9], to: [-1, 12.5, -40] },
  { name: 'Snack bar', from: [12.2, 2, 11], to: [34, 5, 15.2] },
  { name: 'Gas station', from: [13.6, 2.2, -5.5], to: [36, 5.7, -11.2] },
  { name: 'Above', from: [-34, 15, 34], to: [11, 4.5, -15] },
];
const TEST_SECONDS = 20;
const TARGET_FPS = 30;
const ENDED: Record<number, string> = {
  [CLOSE.left]: 'You left the theatre.',
  [CLOSE.moved]: 'The theatre was opened in another tab, so this one stopped.',
  [CLOSE.signedOut]: 'You have been signed out. Sign in again to come back.',
  [CLOSE.removed]: 'Staff removed you from the theatre.',
};

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const store = {
  get: (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key: string, v: string) => { try { localStorage.setItem(key, v); } catch { /* private browsing */ } },
};
function pickDetail(): Detail {
  const saved = store.get('detail');
  if (saved === 'full' || saved === 'light') return saved;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  const weak = (memory !== undefined && memory <= 4) || (navigator.hardwareConcurrency ?? 8) <= 4;
  return touch && weak ? 'light' : 'full';
}

interface Events {
  wait(position: number): void;
  ended(why: string): void;
}

export async function startGame(me: Me, events: Events) {
  setRole(me.role);
  // The place comes first: nothing heavy loads for someone who has to wait.
  const room = new Link('/live');
  let world: Awaited<ReturnType<typeof openWorld>> | undefined;
  let early: RoomToClient[] = [];
  let over = false;
  const end = (code: number) => {
    over = true;
    world?.close();
    events.ended(ENDED[code] ?? 'The connection ended.');
  };
  room.onEnd = end;
  await new Promise<void>((inside, failed) => {
    room.onText = (raw) => {
      const m = raw as RoomToClient;
      if (m.t === 'wait') return events.wait(m.pos);
      early.push(m);
      if (m.t !== 'in') return;
      inside();
    };
    const end = room.onEnd!;
    room.onEnd = (code) => {
      end(code);
      failed(new Ended());
    };
  }).catch((e) => {
    if (!(e instanceof Ended)) throw e;
  });
  if (over) return;
  room.onText = (raw) => void early.push(raw as RoomToClient);
  world = await openWorld(me, room, touch ? 'touch' : 'mouse');
  if (over) return world.close();
  room.onEnd = end;
  for (const m of early) world.hear(m);
  early = [];
  room.onText = (raw) => world!.hear(raw as RoomToClient);
  room.onData = (data) => world!.steps(data);
  $('cover').classList.add('gone');
}
class Ended extends Error {}

async function openWorld(me: Me, room: Link, pointer: 'touch' | 'mouse') {
  const detail = pickDetail();
  const full = detail === 'full';
  document.body.classList.toggle('touch', pointer === 'touch');
  $('world').hidden = $('hud').hidden = false;
  // Signs are drawn with these fonts, so they must be ready first.
  await Promise.all(['400 40px "Oleo Script"', '700 40px "Oleo Script"', '600 40px "Barlow Condensed"', '700 40px "Barlow Condensed"'].map((f) => document.fonts.load(f)));

  const canvas = $<HTMLCanvasElement>('world');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !full, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const world = buildWorld(renderer, detail);
  world.rain.visible = !calm;
  const crowd = new Crowd(world.floorAt, full);
  world.scene.add(crowd.group);
  const arrived = crowd.ready();
  const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 1200);

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = full ? new EffectComposer(renderer, target) : undefined;
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.7, 0.95);
  if (composer) {
    composer.addPass(new RenderPass(world.scene, camera));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // Sharpness starts at the device's own and steps down if the picture stutters.
  const sharpest = Math.min(devicePixelRatio, full ? 2 : 1.5);
  let ratio = sharpest;
  const resize = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    composer?.setPixelRatio(ratio);
    composer?.setSize(innerWidth, innerHeight);
    world.setPixelRatio(ratio);
  };
  addEventListener('resize', resize);
  resize();

  const controls = new Controls(camera, canvas, $('stick'), world, calm);
  const tags = new Tags();
  const player = new Player();
  const host = new Host();
  const measured: { levels: Level[] } = { levels: ['l'] };
  const people = new Map<number, Person>();
  let self = -1;
  let slow = false;

  // ---- Short messages at the bottom of the view ----
  const hint = $('hint');
  let quiet = 0;
  const say = (text: string, ms = 7000) => {
    hint.textContent = text;
    hint.classList.remove('gone');
    clearTimeout(quiet);
    quiet = window.setTimeout(() => hint.classList.add('gone'), ms);
  };
  const count = () => ($('people').textContent = `${people.size} of ${MAX_PEOPLE} here`);

  // ---- Chat ----
  const chat = new Chat($('hud'), {
    send: (m) => room.send(m),
    people,
    self: () => self,
    me,
    pause() {
      if (!controls.steers) return false;
      controls.release(true);
      return true;
    },
    resume(steer) {
      canvas.focus({ preventScroll: true });
      if (steer) void controls.steer(true);
    },
    open: (store.get('chat') ?? (pointer === 'touch' ? 'closed' : 'open')) === 'open',
    gifKey: me.gifs,
    showGifs: store.get('gifs') !== 'hidden',
    onOpen: (open) => store.set('chat', open ? 'open' : 'closed'),
  });

  // ---- The room ----
  function hear(m: RoomToClient) {
    chat.hear(m);
    if (m.t === 'say') tags.speak(m.n, m.i, m.text || '🎞️ GIF', chat.showGifs ? m.gif : undefined);
    if (m.t === 'gone') tags.hush(m.i);
    if (m.t === 'in') {
      for (const n of [...people.keys()]) forget(n);
      self = m.n;
      slow = m.slow;
      m.people.forEach((p) => meet(p));
      const mine = people.get(self)!;
      controls.stand(mine.x, mine.z, mine.r);
    } else if (m.t === 'join') meet(m.p);
    else if (m.t === 'leave') forget(m.n);
    else if (m.t === 'slow') slow = m.on;
    else if (m.t === 'back') {
      controls.stand(m.x, m.z, controls.yaw);
      if (me.role === 'member' && Math.hypot(m.x - SNACK_BAR.x, m.z - SNACK_BAR.z) < 13) say(REFUSED.snackBar);
    }
    count();
  }
  function meet(p: Person) {
    people.set(p.n, p);
    const known = crowd.bodies.get(p.n);
    if (!known) crowd.add(p.n, p.seed, p.x, p.z, p.r, p.n === self);
    tags.add(p, p.n === self);
    if (p.n !== self) return;
    me.role = p.role;
    setRole(p.role);
  }
  function forget(n: number) {
    people.delete(n);
    chat.forget(n);
    crowd.remove(n);
    tags.remove(n);
  }
  function steps(data: ArrayBuffer) {
    const now = performance.now();
    for (const s of unpackSteps(data)) if (s.n !== self) crowd.step(s.n, s.x, s.z, s.r, s.w, now);
  }
  room.onLost = () => say('Connection lost. Getting you back in…', 30_000);

  // Tell the room where we are: a few times a second while walking, and once on stopping.
  let told = { x: 0, z: 0, r: 0, w: false, at: 0 };
  function report(now: number) {
    const { body, yaw } = controls;
    const w = controls.pace > 0.15;
    const turned = Math.abs(yaw - told.r) > 0.35;
    const moved = Math.hypot(body.x - told.x, body.z - told.z) > 0.02;
    const gapMs = 1000 / (slow ? MOVES_PER_SECOND / 2 : MOVES_PER_SECOND);
    if (now - told.at < gapMs || !(moved || turned || w !== told.w)) return;
    if (room.send({ t: 'm', x: Math.round(body.x * 100) / 100, z: Math.round(body.z * 100) / 100, r: Math.round((yaw % (Math.PI * 2)) * 1000) / 1000, w: w ? 1 : 0 })) told = { x: body.x, z: body.z, r: yaw, w, at: now };
  }

  // ---- The movie ----
  let wasLive = '';
  player.onState = (s) => {
    const key = `${s.show}${s.stream}`;
    if (key !== wasLive) {
      if (s.show === 'live') say(player.supported ? `${s.host} is showing ${s.title || 'a movie'}. It appears in a few seconds.` : 'This browser can’t play the shared movie. Try Chrome, Edge, or an iPhone with iOS 17.1 or newer.');
      if (s.show === 'back') say(`${s.host} lost their connection. The movie waits for up to a minute.`);
      if (s.show === 'off' && wasLive.startsWith('live')) say('The movie has stopped.');
      wasLive = key;
    }
    host.cap(s.top, measured.levels);
  };
  player.onRefused = () => say('You don’t have movie control.');
  player.onNeedTap = () => {
    say(pointer === 'touch' ? 'Tap once to turn the movie’s sound on.' : 'Click once to turn the movie’s sound on.', 30_000);
    addEventListener('pointerdown', () => player.unmute(), { once: true });
  };
  host.onNote = (t) => say(t, 12_000);
  host.onEnd = (why) => say(why || 'You stopped sharing.');
  // The host sees their own shared tab directly, silent, because they hear it in the other tab.
  const mirror = el('video', { muted: true, playsInline: true, className: 'movie-source' });
  document.body.append(mirror);
  function screenSource() {
    if (host.live && host.stream) {
      if (mirror.srcObject !== host.stream) {
        mirror.srcObject = host.stream;
        void mirror.play().catch(() => undefined);
      }
      player.video.muted = true;
      return mirror.readyState >= 2 ? mirror : undefined;
    }
    if (mirror.srcObject) {
      mirror.srcObject = null;
      player.video.muted = false;
    }
    return player.showing ? player.video : undefined;
  }

  // ---- Mouse, menu and staff tools ----
  controls.onSteer = (on, brief) => {
    document.body.classList.toggle('steering', on);
    if (brief) return;
    say(on ? 'Move the mouse to look. Walk with W A S D. Press Enter to chat. Hold Alt for the cursor.' : 'Click the view to look around with the mouse.');
  };
  // Someone who clicked into a window or the chat while holding Alt is still busy there.
  controls.mayReturn = () => !document.querySelector('dialog[open]') && !document.activeElement?.closest('#chat');
  addEventListener('keydown', (e) => e.code === 'Escape' && controls.release());
  const tools = $('tools');
  const drawTools = () => tools.replaceChildren(...[button('Menu', openMenu)]);
  drawTools();

  function openMenu() {
    controls.release();
    const quality = el('select', { id: 'my-quality' }, ...[['auto', 'Auto'], ['h', 'High (720p)'], ['l', 'Low (480p)']].map(([value, label]) => el('option', { value, textContent: label, selected: player.choice === value })));
    quality.onchange = () => {
      player.choose(quality.value as 'auto');
      store.set('quality', quality.value);
    };
    const others = [...people.values()].filter((p) => p.n !== self).sort((a, b) => a.name.localeCompare(b.name));
    const danger = button('Delete my data', () => {
      if (danger.dataset.sure) return void api('delete-me', {}).catch((e: Error) => say(e.message));
      danger.dataset.sure = '1';
      danger.textContent = 'Press again to delete your profile and sign out';
    }, 'danger');
    const box = openDialog(
      'Menu',
      me.movie && movieControls(host, player, measured, say),
      el(
        'section', {},
        el('h3', { textContent: 'Your view' }),
        el('label', { className: 'field', htmlFor: 'my-quality' }, 'Movie quality, for you', quality),
        el('div', { className: 'row' }, button(`3D detail: ${detail}`, () => {
          store.set('detail', full ? 'light' : 'full');
          location.reload();
        }), me.gifs && button(`GIFs: ${chat.showGifs ? 'shown' : 'hidden'}`, () => {
          chat.showGifs = !chat.showGifs;
          store.set('gifs', chat.showGifs ? 'shown' : 'hidden');
          box.close();
          say(chat.showGifs ? 'GIFs show in chat.' : 'GIFs stay hidden until you press “Show GIF”.');
        }), button('Test speed', () => {
          box.close();
          beginTest();
        })),
      ),
      me.tools && el(
        'section', {},
        el('h3', { textContent: 'Staff' }),
        el('div', { className: 'row' }, (me.role === 'admin' || me.role === 'owner') && button('Alliances, staff and bans', () => void import('./ui/admin.ts').then((m) => m.openAdmin()))),
        others.length
          ? el('ul', { className: 'list' }, ...others.map((p) => el('li', {}, el('span', {}, el('bdi', { textContent: p.name }), ` · ${p.tag}${p.role === 'member' ? '' : ` · ${p.role}`}`), outranks(me.role, p.role) && el('span', { className: 'acts' }, button(chat.isMuted(p.n) ? 'Unmute' : `Mute ${muteName(MUTES[0])}`, () => {
            const muted = chat.isMuted(p.n);
            chat.mute(p.n, muted ? 0 : MUTES[0]);
            box.close();
            say(muted ? `${p.name} can write in chat again.` : `${p.name} can’t write in chat for ${MUTES[0]} minutes.`);
          }, 'quiet'), button('Remove', () => {
            room.send({ t: 'kick', n: p.n });
            box.close();
            say(`${p.name} was asked to leave.`);
          }, 'quiet')))))
          : el('p', { textContent: 'Nobody else is here yet.' }),
      ),
      el(
        'section', {},
        el('h3', { textContent: 'Your account' }),
        el('div', { className: 'row' }, el('a', { className: 'button', href: '/privacy', target: '_blank', textContent: 'Privacy' }), button('Sign out', () => void api('logout', {}).catch((e: Error) => say(e.message)), 'quiet'), danger),
      ),
    );
  }
  const savedQuality = store.get('quality');
  if (savedQuality === 'h' || savedQuality === 'l') player.choose(savedQuality);

  // ---- Speed test: tours every viewpoint and reports the frame rate ----
  const result = $('result');
  let test: { times: number[]; elapsed: number; stop: number; yaw: number } | undefined;
  function beginTest() {
    result.hidden = true;
    controls.touring = true;
    test = { times: [], elapsed: 0, stop: -1, yaw: controls.yaw };
  }
  function finishTest(times: number[], yaw: number) {
    test = undefined;
    controls.touring = false;
    controls.stand(controls.body.x, controls.body.z, yaw);
    const average = (times.length * 1000) / times.reduce((a, b) => a + b, 0);
    const late = [...times].sort((a, b) => b - a).slice(0, Math.max(1, Math.round(times.length * 0.05)));
    const low = 1000 / (late.reduce((a, b) => a + b, 0) / late.length);
    const pass = average >= TARGET_FPS && low >= TARGET_FPS * 0.8;
    const close = button('Close', () => (result.hidden = true));
    result.replaceChildren(
      el('h2', { textContent: pass ? 'Passed: smooth on this device' : 'Not smooth enough yet' }),
      el('p', { textContent: `Average ${Math.round(average)} frames a second, ${Math.round(low)} in the slowest moments. The goal is ${TARGET_FPS}. Detail: ${detail}, sharpness ${Math.round((ratio / sharpest) * 100)}%, ${people.size} people here.` }),
      close,
    );
    result.hidden = false;
    close.focus();
  }

  // Draw everything once behind the title screen, even what is out of view, so
  // turning around for the first time never stutters.
  await arrived;
  const culled: THREE.Object3D[] = [];
  world.scene.traverse((o) => {
    if (o.frustumCulled) culled.push(o);
    o.frustumCulled = false;
  });
  world.update(5, 0.016);
  if (composer) composer.render(0.016);
  else renderer.render(world.scene, camera);
  culled.forEach((o) => (o.frustumCulled = true));

  let last = performance.now();
  let time = 12;
  let frames = 0;
  let since = last;
  let slowChecks = 0;
  let turnedAway: ReturnType<typeof world.doors>;
  let sharpnessChanged = false;
  let fps = 0;
  renderer.setAnimationLoop((now) => {
    const rawMs = now - last;
    last = now;
    // The first frame's clock can start before ours did, so never count backwards.
    const dt = Math.min(Math.max(rawMs / 1000, 0), 0.1);
    time += dt;

    if (test && rawMs < 1000) {
      test.elapsed += rawMs / 1000;
      if (test.elapsed > 1) test.times.push(rawMs);
      const stop = Math.floor((test.elapsed / TEST_SECONDS) * VIEWS.length);
      if (stop !== test.stop && stop < VIEWS.length) {
        test.stop = stop;
        controls.goTo(VIEWS[stop], 3.4);
      }
      if (test.elapsed >= TEST_SECONDS) finishTest(test.times, test.yaw);
    }

    // Resizing wipes the picture, so it must happen just before a frame is drawn.
    if (sharpnessChanged) {
      sharpnessChanged = false;
      resize();
    }
    controls.update(dt);
    if (!test) report(now);
    crowd.hideOwn = controls.firstPerson;
    crowd.placeOwn(self, controls.body, controls.yaw, controls.touring ? 0 : controls.pace);
    crowd.update(now, dt, camera.position);
    const refused = world.doors(controls.body, dt);
    if (refused !== turnedAway && refused) say(REFUSED[refused]);
    turnedAway = refused;
    world.show(screenSource(), player.state.show === 'back' && !host.live ? 'Back soon' : '');
    world.update(time, dt);
    if (composer) composer.render(dt);
    else renderer.render(world.scene, camera);
    tags.update(camera, (n, out) => crowd.top(n, out), controls.firstPerson ? self : undefined);

    frames++;
    if (now - since >= 1000) {
      fps = (frames * 1000) / (now - since);
      const steady = now - since < 2000; // ignore time spent in a background tab
      frames = 0;
      since = now;
      slowChecks = steady && fps < 40 ? slowChecks + 1 : 0;
      if (slowChecks >= 2) {
        slowChecks = 0;
        if (ratio > Math.max(0.8, sharpest * 0.5)) {
          ratio = Math.max(0.8, sharpest * 0.5, ratio * 0.82);
          sharpnessChanged = true;
        } else bloom.enabled = false;
      }
    }
  });

  if (pointer === 'touch') say('Drag to look. Use the circle to walk. Pinch to zoom.');
  else void controls.steer();
  // Only on this computer: lets tests look inside.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) Object.assign(window, { debug: { renderer, world, camera, controls, crowd, people, player, host, room, tags, measured, chat, VIEWS, me, fps: () => fps, self: () => self } });

  return {
    hear,
    steps,
    close() {
      renderer.setAnimationLoop(null);
      if (host.live) host.stop();
      player.link.stop();
      room.stop();
      tags.clear();
      controls.release();
      document.querySelectorAll('dialog').forEach((d) => (d as HTMLDialogElement).close());
      $('world').hidden = $('hud').hidden = true;
    },
  };
}
