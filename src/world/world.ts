import * as THREE from 'three';
import { mayEnter } from '../access';
import { BOOTH, GAS_STATION, SCREEN, SNACK_BAR, SUNSET } from '../config';
import { halo, makeRain } from './air';
import { makeBooth, makeGate, makePolesAndLights, makeSpeakers } from './buildings';
import { makeCars, type CarType, type ParkedCar } from './cars';
import { makeGasStation } from './gas-station';
import { boulderGeometry, makeCliffs, makeGround } from './land';
import { Movie } from './movie';
import { C } from './palette';
import { makePlants, scatter, type Spot } from './plants';
import { inside, moveDoors, toWorld, type Block, type Door, type Floor } from './room';
import { makeScreen } from './screen';
import { makeSnackBar } from './snack-bar';
import { makeRidges, makeSky, makeStars } from './sky';
import { lerp, noiseTexture, rng } from './util';

export type Detail = 'full' | 'light';
export interface Circle { x: number; z: number; r: number }

/** Thirty bays in four curved rows, all facing the screen. */
function parkingBays() {
  const bays: { x: number; z: number; turn: number }[] = [];
  [[25, 6], [33.5, 7], [42, 8], [50.5, 9]].forEach(([r, count]) => {
    for (let i = 0; i < count; i++) {
      const a = ((i - (count - 1) / 2) * 5.1) / r;
      bays.push({ x: Math.sin(a) * r, z: SCREEN.z + Math.cos(a) * r, turn: a });
    }
  });
  return bays;
}

const CAR_COLORS = ['#2f9e9b', '#e2604f', '#e9b84e', '#7a5bb5', '#e79aa9', '#3d6fb0', '#efe2cf', '#a83252'];

export function buildWorld(renderer: THREE.WebGLRenderer, detail: Detail) {
  const full = detail === 'full';
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(C.haze, 0.0052);
  const rand = rng(2026);

  const grain = noiseTexture(full ? 512 : 256, 8, 5, 7);
  const movie = new Movie();
  const sky = makeSky(grain);
  const stars = makeStars(full ? 900 : 450);

  // The sky, baked once into a small map that chrome and paint reflect.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyOnly = new THREE.Scene();
  skyOnly.add(sky.dome.clone());
  const floor = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4a3550' }));
  floor.position.y = -3;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(26, 15), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.coral).multiplyScalar(2.4) }));
  card.position.set(0, 12, -36);
  skyOnly.add(floor, card);
  const env = pmrem.fromScene(skyOnly, 0.02, 0.1, 900).texture;
  pmrem.dispose();

  scene.add(sky.dome, stars.stars, makeRidges());

  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

  const ground = makeGround(full ? 180 : 110, grain, movie.texture);
  scene.add(ground.mesh);
  scene.add(makeCliffs(full ? 1 : 0.62, grain));
  const screen = makeScreen(movie.texture, solid, glow);
  scene.add(screen.group);

  // Buildings people can go into. Their rooms carry their own lighting.
  const room = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const walls: Block[] = [];
  const floors: Floor[] = [];
  const doors: Door[] = [];
  const roofs: Block[] = [];
  for (const [b, at] of [[makeSnackBar(solid, glow, room), SNACK_BAR], [makeGasStation(solid, glow, room), GAS_STATION]] as const) {
    scene.add(b.group);
    const world = <T extends Block>(q: T) => toWorld(q, at.x, at.z, at.turn);
    for (const d of b.doors) doors.push({ ...d, block: world(d.block) });
    walls.push(...b.blocks.map(world));
    floors.push(...b.floors.map(world));
    roofs.push(...b.roofs.map(world));
  }
  walls.push(...doors.map((d) => d.block));
  const booth = makeBooth(solid, glow);
  scene.add(booth.group, makeGate(solid, glow), makePolesAndLights(solid, glow));

  // Cars. The first three are the look-test heroes; the others fill the rows.
  const bays = parkingBays();
  const takenBy = new Map<number, [CarType, string]>([
    [18, ['convertible', '#e2604f']],
    [16, ['coupe', '#2f9e9b']],
    [25, ['pickup', '#e9b84e']],
  ]);
  const types: CarType[] = ['coupe', 'convertible', 'pickup', 'coupe', 'convertible'];
  const empty = new Set([2, 7, 12, 17, 19, 20, 21, 24, 26, 27, 28]);
  const cars: ParkedCar[] = [];
  const blocked: Circle[] = [];
  bays.forEach((b, i) => {
    if (empty.has(i)) return;
    const [type, color] = takenBy.get(i) ?? [types[i % types.length], CAR_COLORS[(i * 3 + 1) % CAR_COLORS.length]];
    const turn = b.turn + (rand() - 0.5) * 0.07;
    cars.push({ type, color, x: b.x, z: b.z, turn });
    for (const d of [-1.5, 0, 1.5]) blocked.push({ x: b.x + Math.sin(turn) * d, z: b.z + Math.cos(turn) * d, r: 1.35 });
  });
  // One customer at the pumps.
  const stop = toWorld({ x: -6.6, z: 8, hx: 1, hz: 2.75, turn: Math.PI / 2 }, GAS_STATION.x, GAS_STATION.z, GAS_STATION.turn);
  cars.push({ type: 'convertible', color: '#3fb5ae', x: stop.x, z: stop.z, turn: stop.turn });
  walls.push(stop);
  const carGroup = makeCars(cars, env, glow, full ? 0.7 : 0.45);
  scene.add(carGroup);
  scene.add(makeSpeakers(bays.map((b) => ({ x: b.x + Math.cos(b.turn) * 2.5, z: b.z - Math.sin(b.turn) * 2.5, turn: b.turn })), solid));

  blocked.push({ x: BOOTH.x, z: BOOTH.z, r: 2.6 }, { x: -1, z: 47, r: 1.4 }, { x: 13, z: 47, r: 1.4 });
  for (let i = -5; i <= 5; i++) blocked.push({ x: i * 3, z: SCREEN.z + 1, r: 3.2 });
  const ct = Math.cos(SNACK_BAR.turn);
  const st = Math.sin(SNACK_BAR.turn);

  const forecourt = toWorld({ x: 0, z: 2, hx: 16, hz: 9.5, turn: 0 }, GAS_STATION.x, GAS_STATION.z, GAS_STATION.turn);
  const keepClear = (x: number, z: number) =>
    inside(forecourt, x, z) ||
    bays.some((b) => Math.hypot(b.x - x, b.z - z) < 3.3) ||
    Math.hypot(SNACK_BAR.x - 3 - x, SNACK_BAR.z - z) < 15 ||
    Math.hypot(BOOTH.x - x, BOOTH.z - z) < 3.4 ||
    (Math.abs(x) < 17 && z < -34 && z > -48);
  scene.add(makePlants(full, keepClear));

  // Boulders gather at the feet of the cliffs and around the lot's edge.
  const rocks: Spot[] = [];
  for (let i = 0; i < (full ? 120 : 60); i++) {
    const a = rand() * Math.PI * 2;
    const r = 42 + Math.pow(rand(), 0.8) * 48;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!keepClear(x, z)) rocks.push({ x, z, s: lerp(0.18, 1, Math.pow(rand(), 2.4)) * 2.3, turn: rand() * 6.28, sink: 0.12 });
  }
  for (const [x, z, s] of [[-20, -32, 1.5], [-23.5, -33.5, 2.2], [-18.6, -31.5, 0.7], [20, -33, 1.9], [24, -34.5, 1.2], [18, -31.8, 0.6], [29, -33, 1.5], [32, -34, 0.8], [-33, 25, 1.6]]) rocks.push({ x, z, s, turn: rand() * 6.28, sink: 0.15 });
  scene.add(scatter(boulderGeometry(4), new THREE.MeshLambertMaterial({ vertexColors: true }), rocks, true));

  // --- Light ---
  scene.add(new THREE.HemisphereLight('#9c9be6', '#7d5f80', 1.12));
  const dusk = new THREE.DirectionalLight('#ff9c6c', 2.5);
  // Real sunset light would only rake the far side, so it is nudged to graze the lot.
  dusk.position.set(SUNSET[0] * 120, 44, SUNSET[2] * 30);
  dusk.castShadow = true;
  dusk.shadow.mapSize.setScalar(full ? 3072 : 1536);
  Object.assign(dusk.shadow.camera, { left: -58, right: 58, top: 46, bottom: -52, near: 1, far: 220 });
  dusk.shadow.bias = -0.0006;
  dusk.shadow.normalBias = 0.05;
  dusk.shadow.intensity = 0.8;
  scene.add(dusk, dusk.target);

  // The one light that changes live: the movie's colour falling on the lot.
  const spill = new THREE.SpotLight(C.coral, 1, 95, 1.18, 0.9, 1.05);
  spill.position.set(SCREEN.x, SCREEN.y - 1, SCREEN.z + 2);
  spill.target.position.set(0, 0, 6);
  if (full) {
    spill.castShadow = true;
    spill.shadow.mapSize.setScalar(1536);
    spill.shadow.camera.near = 4;
    spill.shadow.bias = -0.0008;
    spill.shadow.normalBias = 0.04;
    spill.shadow.radius = 5;
    spill.shadow.intensity = 0.75;
  }
  scene.add(spill, spill.target);

  const warm = new THREE.PointLight('#ffae62', 62, 26, 1.7);
  warm.position.set(SNACK_BAR.x + 7.5 * st, 3.2, SNACK_BAR.z + 7.5 * ct);
  scene.add(warm);

  // Flat and behind the screen, so the glow rims the frame and never crosses the picture.
  const rim = halo(1, '#ffffff', full ? 0.3 : 0.45).material;
  const screenHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(78, 58),
    new THREE.MeshBasicMaterial({ map: rim.map, opacity: rim.opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
  );
  screenHalo.position.set(SCREEN.x, SCREEN.y, SCREEN.z - 5.5);
  const shopHalo = halo(20, '#ffa860', full ? 0.07 : 0.16);
  shopHalo.position.set(warm.position.x, 3.4, warm.position.z);
  const lensHalo = halo(3.4, '#ffe3bd', 0.75);
  lensHalo.position.set(BOOTH.x + 0.12, BOOTH.lensY, BOOTH.z - 2.1);
  const gasHalo = halo(20, '#ffa98a', full ? 0.07 : 0.14);
  gasHalo.position.set(GAS_STATION.x + 8 * Math.sin(GAS_STATION.turn), 3.2, GAS_STATION.z + 8 * Math.cos(GAS_STATION.turn));
  scene.add(screenHalo, shopHalo, lensHalo, gasHalo);

  const rain = makeRain(full ? 1500 : 550, roofs);
  scene.add(rain.rain);

  // Nothing that casts a shadow ever moves here, so draw the shadows once and keep them.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.traverse((o) => {
    o.updateMatrixWorld();
    o.matrixAutoUpdate = o instanceof THREE.Sprite;
  });

  const soft = new THREE.Color();
  const shared = new SharedPicture();
  let source: HTMLVideoElement | undefined;
  return {
    /** Put the shared movie on the big screen, or our own film when nobody is sharing. */
    show(video: HTMLVideoElement | undefined, card = '') {
      movie.card = card;
      if (video === source) return;
      source = video;
      const texture = video ? shared.use(video) : movie.texture;
      screen.setPicture(texture);
      ground.setPicture(texture);
    },
    walls,
    /** Height of the floor underfoot. */
    floorAt: (x: number, z: number) => floors.reduce((y, f) => (inside(f, x, z) ? Math.max(y, f.lift) : y), 0),
    /** Work the doors near a person. Returns a room that turned them away. */
    doors: (who: THREE.Vector3, dt: number) => moveDoors(doors, who, mayEnter, dt),
    scene,
    blocked,
    rain: rain.rain,
    setPixelRatio: stars.setRatio,
    update(time: number, dt: number) {
      if (source) soft.copy(shared.tint(dt));
      else {
        movie.update(time, dt);
        soft.copy(movie.tint);
      }
      spill.color.copy(soft);
      spill.intensity = 78;
      screenHalo.material.color.copy(soft);
      sky.tick(time);
      booth.tick(time, soft);
      rain.tick(time);
    },
  };
}
/** Most light a scene may throw on the lot; about the same as our own film's sunset. */
const BRIGHTEST = 0.38;

/** The host's shared screen as a picture, and its overall colour for lighting the lot. */
class SharedPicture {
  private texture?: THREE.VideoTexture;
  private readonly small = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true })!;
  private readonly now = new THREE.Color(C.coral);
  private readonly goal = new THREE.Color(C.coral);
  private wait = 0;

  use(video: HTMLVideoElement) {
    this.texture?.dispose();
    this.texture = new THREE.VideoTexture(video);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    return this.texture;
  }
  tint(dt: number) {
    const video = this.texture?.image as HTMLVideoElement | undefined;
    this.wait -= dt;
    if (this.wait < 0 && video && video.readyState >= 2) {
      this.wait = 0.2;
      this.small.drawImage(video, 0, 0, 8, 8);
      const d = this.small.getImageData(0, 0, 8, 8).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4] += d[i] / 255 / 64;
      // Dark scenes still leave a little light, so nobody is lost in the lot.
      this.goal.setRGB(sum[0] * 1.1 + 0.05, sum[1] * 1.1 + 0.05, sum[2] * 1.1 + 0.07, THREE.SRGBColorSpace);
      // A mostly white scene must not floodlight everything around the screen.
      const light = this.goal.r * 0.2126 + this.goal.g * 0.7152 + this.goal.b * 0.0722;
      if (light > BRIGHTEST) this.goal.multiplyScalar(BRIGHTEST / light);
    }
    return this.now.lerp(this.goal, 1 - Math.exp(-dt * 6));
  }
}
export type World = ReturnType<typeof buildWorld>;
