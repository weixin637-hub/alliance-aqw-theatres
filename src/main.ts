import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/oleo-script/latin-400.css';
import '@fontsource/oleo-script/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { REFUSED } from './access';
import { SITE_NAME } from './config';
import { Controls, type View } from './controls';
import { buildWorld, type Detail } from './world/world';

const VIEWS: View[] = [
  { name: 'Arrive', from: [3, 2.1, 28], to: [9.5, 7, -30] },
  { name: 'Front row', from: [-5.5, 1.7, -9], to: [-1, 12.5, -40] },
  { name: 'Snack bar', from: [12.2, 2, 11], to: [34, 5, 15.2] },
  { name: 'Gas station', from: [13.6, 2.2, -5.5], to: [36, 5.7, -11.2] },
  { name: 'Cars', from: [3.2, 1.75, 9.8], to: [2.2, 3.1, -12] },
  { name: 'Above', from: [-34, 15, 34], to: [11, 4.5, -15] },
];
const TEST_SECONDS = 20;
const TARGET_FPS = 30;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
document.title = SITE_NAME;
document.querySelectorAll('.name').forEach((e) => (e.textContent = SITE_NAME));
document.body.classList.toggle('touch', touch);

const store = {
  get: () => { try { return localStorage.getItem('detail'); } catch { return null; } },
  set: (v: string) => { try { localStorage.setItem('detail', v); } catch { /* private browsing */ } },
};
function pickDetail(): Detail {
  const saved = store.get();
  if (saved === 'full' || saved === 'light') return saved;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  const weak = (memory !== undefined && memory <= 4) || (navigator.hardwareConcurrency ?? 8) <= 4;
  return touch && weak ? 'light' : 'full';
}

async function start() {
  const detail = pickDetail();
  const full = detail === 'full';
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
  const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 1200);

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = full ? new EffectComposer(renderer, target) : undefined;
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.7, 0.95);
  if (composer) {
    composer.addPass(new RenderPass(world.scene, camera));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // Sharpness starts at the phone's own and steps down if the picture stutters.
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
  const nav = $('views');
  const buttons = VIEWS.map((view) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = view.name;
    b.onclick = () => select(view);
    nav.append(b);
    return b;
  });
  const mark = (view?: View) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(VIEWS[i] === view)));
  function select(view: View, seconds?: number) {
    controls.goTo(view, seconds);
    mark(view);
  }
  const hint = $('hint');
  const say = (text: string) => {
    hint.textContent = text;
    hint.classList.remove('gone');
    clearTimeout(quiet);
    quiet = window.setTimeout(() => hint.classList.add('gone'), 7000);
  };
  let quiet = 0;
  controls.onMove = () => mark();
  controls.onSteer = (on) => {
    document.body.classList.toggle('steering', on);
    say(on ? `Move the mouse to look. Walk with W A S D. Press Esc for the cursor, or 1 to ${VIEWS.length} to jump.` : 'Click the view to look around with the mouse.');
  };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') controls.release();
    const view = VIEWS[Number(e.key) - 1];
    if (view && !test && !e.ctrlKey && !e.metaKey && !e.altKey) select(view);
  });
  select(VIEWS[0], 0);

  const detailButton = $<HTMLButtonElement>('detail');
  detailButton.textContent = full ? 'Detail: full' : 'Detail: light';
  detailButton.onclick = () => {
    store.set(full ? 'light' : 'full');
    location.reload();
  };

  // --- Speed test: tours every viewpoint and reports the frame rate ---
  const result = $('result');
  const testButton = $<HTMLButtonElement>('test');
  let test: { times: number[]; elapsed: number; stop: number } | undefined;
  testButton.onclick = () => {
    result.hidden = true;
    testButton.disabled = true;
    test = { times: [], elapsed: 0, stop: -1 };
  };
  function finishTest(times: number[]) {
    test = undefined;
    testButton.disabled = false;
    const average = (times.length * 1000) / times.reduce((a, b) => a + b, 0);
    const slow = [...times].sort((a, b) => b - a).slice(0, Math.max(1, Math.round(times.length * 0.05)));
    const low = 1000 / (slow.reduce((a, b) => a + b, 0) / slow.length);
    const pass = average >= TARGET_FPS && low >= TARGET_FPS * 0.8;
    const title = document.createElement('h2');
    title.textContent = pass ? 'Passed: smooth on this device' : 'Not smooth enough yet';
    const text = document.createElement('p');
    text.textContent = `Average ${Math.round(average)} frames a second, ${Math.round(low)} in the slowest moments. The goal is ${TARGET_FPS}. Detail: ${detail}, sharpness ${Math.round((ratio / sharpest) * 100)}%.`;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.onclick = () => {
      result.hidden = true;
      testButton.focus();
    };
    result.replaceChildren(title, text, close);
    result.hidden = false;
    close.focus();
  }

  // Draw everything once behind the title screen, even what is out of view, so
  // turning around for the first time never stutters.
  const culled: THREE.Object3D[] = [];
  world.scene.traverse((o) => {
    if (o.frustumCulled) culled.push(o);
    o.frustumCulled = false;
  });
  world.update(5, 0.016);
  if (composer) composer.render(0.016);
  else renderer.render(world.scene, camera);
  culled.forEach((o) => (o.frustumCulled = true));

  const fpsOut = $('fps');
  let last = performance.now();
  let time = 12; // open on the driving scene, so no words sit behind the title
  let frames = 0;
  let since = last;
  let slowChecks = 0;
  let turnedAway: ReturnType<typeof world.doors>;
  let sharpnessChanged = false;
  renderer.setAnimationLoop((now) => {
    const raw = now - last;
    last = now;
    const dt = Math.min(raw / 1000, 0.1);
    time += dt;

    if (test && raw < 1000) {
      test.elapsed += raw / 1000;
      if (test.elapsed > 1) test.times.push(raw);
      const stop = Math.floor((test.elapsed / TEST_SECONDS) * VIEWS.length);
      if (stop !== test.stop && stop < VIEWS.length) {
        test.stop = stop;
        select(VIEWS[stop], 3.4);
      }
      if (test.elapsed >= TEST_SECONDS) finishTest(test.times);
    }

    // Resizing wipes the picture, so it must happen just before a frame is drawn.
    if (sharpnessChanged) {
      sharpnessChanged = false;
      resize();
    }
    controls.update(dt);
    const refused = world.doors(camera.position, dt);
    if (refused !== turnedAway && refused) say(REFUSED[refused]);
    turnedAway = refused;
    world.update(time, dt);
    if (composer) composer.render(dt);
    else renderer.render(world.scene, camera);

    frames++;
    if (now - since >= 1000) {
      const fps = (frames * 1000) / (now - since);
      const steady = now - since < 2000; // ignore time spent in a background tab
      frames = 0;
      since = now;
      fpsOut.textContent = `${Math.round(fps)} fps`;
      slowChecks = steady && fps < 40 ? slowChecks + 1 : 0;
      if (slowChecks >= 2) {
        slowChecks = 0;
        if (ratio > Math.max(0.8, sharpest * 0.5)) {
          ratio = Math.max(0.8, sharpest * 0.5, ratio * 0.82);
          sharpnessChanged = true;
        } else {
          bloom.enabled = false;
        }
      }
    }
  });

  if (import.meta.env.DEV) Object.assign(window, { debug: { renderer, composer, bloom, world, camera, controls, VIEWS, select, skip: (t: number) => (time = t) } });
  // One click or tap to enter. It also gives the mouse to the view.
  const enter = $<HTMLButtonElement>('enter');
  $('status').textContent = touch ? 'Drag to look around. Walk with the circle.' : 'Look with your mouse. Walk with W A S D.';
  enter.hidden = false;
  enter.focus();
  $('cover').classList.add('ready');
  enter.onclick = () => {
    $('cover').classList.add('gone');
    enter.blur();
    if (touch) say('Drag to look. Use the circle to walk. Pinch to zoom.');
    else void controls.steer();
  };
}

start().catch((error) => {
  console.error(error);
  $('status').textContent = 'The 3D view could not start. Update your browser, or turn on hardware acceleration in its settings, then reload.';
});
