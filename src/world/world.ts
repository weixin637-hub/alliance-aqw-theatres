import * as THREE from 'three';
import { mayEnter } from '../access';
import { GAS_STATION, PROJECTOR, SCREEN, SNACK_BAR, SUNSET } from '../config';
import { halo, makeRain } from './air';
import { makeGate, makePoles } from './buildings';
import { makeCars } from './cars';
import { makeGasStation } from './gas-station';
import { BAYS, CARS, downHill, ICE_VAN, STOOLS, TABLES, toTerrace } from '../../shared/layout.ts';
import { boulderGeometry, makeCliffs, makeGround } from './land';
import { Movie } from './movie';
import { C } from './palette';
import { makePlants, scatter, type Spot } from './plants';
import { makeProjector } from './projector';
import { STOCK } from './stock';
import { inside, moveDoors, toWorld, type Block, type Door, type Floor } from './room';
import { makeScreen } from './screen';
import { makeSnackBar } from './snack-bar';
import { makeRidges, makeSky, makeStars } from './sky';
import { makeSplashes } from './splashes';
import { makeTables } from './tables';
import { makeVan } from './van';
import { hillFloor, makeTerrace } from './terrace';
import { lerp, noiseTexture, rng } from './util';

export type Detail = 'full' | 'light';
export interface Circle { x: number; z: number; r: number }

/** The flat top of the crew's hill, its stones and the way up, where nothing may grow by chance. */
function onCrewGround(x: number, z: number) {
  const { lx, lz } = toTerrace(x, z);
  return downHill(lx, lz) < 0.72 || (lx > 0 && lx < 30 && Math.abs(lz - lx * 0.12) < 3.4);
}
/** Height of the crew's hill underfoot, and 0 away from it. */
function onHill(x: number, z: number) {
  const { lx, lz } = toTerrace(x, z);
  return lx * lx + lz * lz > 800 ? 0 : hillFloor(lx, lz);
}
/** Lacquers, each with the color it leans towards at an angle. */
const CAR_COLORS = [['#2f9e9b', '#6fd0b8'], ['#e2604f', '#ff9a62'], ['#e9b84e', '#ffd98a'], ['#7a5bb5', '#c06ac0'], ['#e79aa9', '#ffc4a8'], ['#3d6fb0', '#62a8d0'], ['#efe2cf', '#ffe9d0'], ['#a83252', '#d8604a']];
/** Paint for the crew's eight cars, in the order of CREW_CARS. */
const CREW_COLORS = [['#e8702a', '#ffa040'], ['#8a1530', '#c8452a'], ['#d9dde6', '#b9c4ff'], ['#2f3bb0', '#a03fa8'], ['#14162e', '#40357a'], ['#0f6b63', '#3aa88a'], ['#c9a227', '#ff8f3a'], ['#4a0f22', '#8a2f3a']];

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

  const ridges = makeRidges();
  scene.add(sky.dome, stars.stars, stars.falling, sky.moon, ridges);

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
  const station = makeGasStation(solid, glow, room, env, full);
  const van = makeVan(env, glow, room, full);
  const snackBar = makeSnackBar(solid, glow, room, full);
  for (const [b, at] of [[snackBar, SNACK_BAR], [station, GAS_STATION], [van, ICE_VAN]] as const) {
    scene.add(b.group);
    const world = <T extends Block>(q: T) => toWorld(q, at.x, at.z, at.turn);
    for (const d of b.doors) doors.push({ ...d, block: world(d.block) });
    walls.push(...b.blocks.map(world));
    floors.push(...b.floors.map(world));
    roofs.push(...b.roofs.map(world));
  }
  const terrace = makeTerrace(full, solid, glow, grain, ground.mesh.material);
  scene.add(terrace.group);
  doors.push(terrace.gate);
  walls.push(...terrace.walls, ...doors.map((d) => d.block));
  const projector = makeProjector(env, glow, full);
  scene.add(projector.group, makeGate(solid, glow), makePoles(solid));

  // Tables between the cars and by the snack bar.
  scene.add(makeTables(env, glow, full));
  // Cars. Where they stand is shared with the server, which decides who sits where.
  const bays = BAYS;
  const CHOSEN_COLORS: Record<number, number> = { 18: 1, 16: 0, 25: 2 };
  const blocked: Circle[] = [...terrace.stones, ...TABLES.map((t) => ({ x: t.x, z: t.z, r: 0.72 })), ...STOOLS.map((t) => ({ x: t.x, z: t.z, r: 0.2 }))];
  let bay = -1;
  const fleet = makeCars(CARS.map((c, i) => {
    if (c.crew) return { ...c, color: CREW_COLORS[i][0], second: CREW_COLORS[i][1] };
    bay = bays.findIndex((b, k) => k > bay && Math.hypot(b.x - c.x, b.z - c.z) < 1);
    const [color, second] = CAR_COLORS[bay < 0 ? 0 : (CHOSEN_COLORS[bay] ?? (bay * 3 + 1) % CAR_COLORS.length)];
    for (const d of [-1.5, 0, 1.5]) blocked.push({ x: c.x + Math.sin(c.turn) * d, z: c.z + Math.cos(c.turn) * d, r: 1.35 });
    return { ...c, color, second };
  }), env, glow, full);
  scene.add(fleet.group);

  blocked.push(...projector.blocked, { x: -1, z: 47, r: 1.4 }, { x: 13, z: 47, r: 1.4 });
  for (let i = -5; i <= 5; i++) blocked.push({ x: i * 3, z: SCREEN.z + 1, r: 3.2 });
  const ct = Math.cos(SNACK_BAR.turn);
  const st = Math.sin(SNACK_BAR.turn);

  const forecourt = toWorld({ x: -1.8, z: 2.4, hx: 17, hz: 13.5, turn: 0 }, GAS_STATION.x, GAS_STATION.z, GAS_STATION.turn);
  const keepClear = (x: number, z: number) =>
    inside(forecourt, x, z) ||
    onCrewGround(x, z) ||
    bays.some((b) => Math.hypot(b.x - x, b.z - z) < 3.3) ||
    Math.hypot(SNACK_BAR.x - 3 - x, SNACK_BAR.z - 2 - z) < 15 ||
    Math.hypot(PROJECTOR.x - x, PROJECTOR.z - z) < 3.6 ||
    Math.hypot(ICE_VAN.x - x, ICE_VAN.z - z) < 5 ||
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
  for (const [x, z, s] of [[-20, -32, 1.5], [-23.5, -33.5, 2.2], [-18.6, -31.5, 0.7], [20, -33, 1.9], [24, -34.5, 1.2], [18, -31.8, 0.6], [29, -33, 1.5], [32, -34, 0.8], [-38, 31, 1.6]]) rocks.push({ x, z, s, turn: rand() * 6.28, sink: 0.15 });
  scene.add(scatter(boulderGeometry(4), new THREE.MeshLambertMaterial({ vertexColors: true }), rocks, true));

  // --- Light ---
  const air = new THREE.HemisphereLight('#9c9be6', '#7d5f80', 1.12);
  scene.add(air);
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
  const gasHalo = halo(20, '#ffa98a', full ? 0.07 : 0.14);
  gasHalo.position.set(GAS_STATION.x + 8 * Math.sin(GAS_STATION.turn), 3.2, GAS_STATION.z + 8 * Math.cos(GAS_STATION.turn));
  scene.add(screenHalo, shopHalo, gasHalo);

  const rain = makeRain(full ? 1500 : 550, roofs);
  /** The falling drops, and the splashes they make. */
  const weather = new THREE.Group();
  weather.add(rain.rain);
  scene.add(weather);

  // Nothing that casts a shadow ever moves here, so draw the shadows once and keep them.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.traverse((o) => {
    o.updateMatrixWorld();
    o.matrixAutoUpdate = o instanceof THREE.Sprite;
  });

  const splashes = makeSplashes(renderer, scene, full);
  weather.add(splashes.splashes);
  // Sunny's mirror shows the finished room.
  station.mirror.reflect(renderer, scene);

  /** A spot in the gas station, in world coordinates. */
  const inStation = (p: { x: number; y: number; z: number }) => {
    const w = toWorld({ x: p.x, z: p.z, hx: 0, hz: 0, turn: 0 }, GAS_STATION.x, GAS_STATION.z, GAS_STATION.turn);
    return new THREE.Vector3(w.x, p.y, w.z);
  };

  /** Small goods in the shops, which nobody can make out from far away. */
  const shelves: { mesh: THREE.Object3D; at: THREE.Vector3 }[] = [];
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh && o.name === STOCK) shelves.push({ mesh: o, at: new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) });
  });

  /** The sky changes a little all the time, and the last light follows it. */
  /** Seconds to use in place of the real clock, for tests. */
  const clock: { at?: number } = {};
  const heavens = () => {
    const seconds = clock.at ?? Date.now() / 1000;
    sky.tick(seconds);
    stars.tick(seconds, sky.now.stars);
    const { sun } = sky.now;
    dusk.intensity = 2.5 * sun;
    air.intensity = 1.12 * (0.55 + 0.45 * sun);
  };

  const distant = [snackBar.group, van.group, terrace.group, projector.group, screen.group, fleet.group, weather];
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
    /** The ice cream man: where he stands and looks, and the spot in front of him. */
    vendor: van.vendor,
    /** Sunny's mirror, which has to be drawn before the view that it is seen in. */
    mirror: station.mirror,
    /** Slow graphics chips leave out of the mirror what stands far beyond the windows. */
    drawMirror(camera: THREE.Camera) {
      const shown = station.mirror.modest ? distant.filter((o) => o.visible) : [];
      for (const o of shown) o.visible = false;
      station.mirror.draw(renderer, scene, camera);
      for (const o of shown) o.visible = true;
    },
    /** Everyone who works in the kitchen, and what moves along with them. */
    cooks: snackBar.cooks.map((c) => {
      const w = toWorld({ x: c.at[0], z: c.at[2], hx: 0, hz: 0, turn: c.turn }, SNACK_BAR.x, SNACK_BAR.z, SNACK_BAR.turn);
      return { job: c.job, at: new THREE.Vector3(w.x, c.at[1], w.z), yaw: w.turn };
    }),
    cook: snackBar.cook,
    /** Sunny's ledge, the trying-on stage and the camera's place. Sunny faces the front; the stage faces the camera. */
    dressing: { seat: inStation(station.seat), stage: inStation(station.stage), view: inStation(station.view), turn: GAS_STATION.turn },
    /** Height of the floor underfoot. */
    floorAt: (x: number, z: number) => floors.reduce((y, f) => (inside(f, x, z) ? Math.max(y, f.lift) : y), onHill(x, z)),
    /** True under a roof with its own painted light. */
    indoors: (x: number, z: number) => floors.some((f) => inside(f, x, z)),
    /** Work the doors near a person. Returns a room that turned them away. */
    doors: (who: THREE.Vector3, dt: number) => moveDoors(doors, who, mayEnter, dt),
    scene,
    /** Our own film, for when nobody is sharing. */
    film: movie.canvas,
    blocked,
    /** Finer cars near the visitor, lighter ones far away. */
    near(eye: THREE.Vector3, dt: number) {
      fleet.update(eye, dt);
      for (const s of shelves) s.mesh.visible = s.at.distanceTo(eye) < (full ? 38 : 28);
    },
    rain: weather,
    clock,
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
      heavens();
      projector.tick(time, soft);
      station.tick?.(time);
      snackBar.tick?.(time);
      rain.tick(time);
      splashes.tick(time);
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
