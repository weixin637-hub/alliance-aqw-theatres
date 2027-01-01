import * as THREE from 'three';
import type { CarType } from '../../shared/layout.ts';
import { vesper } from './hypercar';
import { carMaterials } from './paintwork';
import { retro } from './retro';
import { comet, regent } from './tourers';
import { matrixOf } from './util';

export interface PaintedCar { type: CarType; x: number; y: number; z: number; turn: number; color: string; /** The color its lacquer leans towards at an angle. */ second?: string }

const build = (type: CarType, q: number) => (type === 'vesper' ? vesper(q) : type === 'comet' ? comet(q) : type === 'regent' ? regent(q) : retro(type, q));

/** Cars closer than this, in meters, get the finest and the middle detail. */
const NEAR = { full: [8, 20], light: [0, 9] } as const;
const DETAIL = [1, 0.49, 0.26];

interface Batch { meshes: THREE.InstancedMesh[]; second: THREE.InstancedBufferAttribute }

/**
 * Every car in the place. Cars of one design are drawn together, in up to three
 * levels of detail, and move between the levels as the visitor walks around.
 */
export function makeCars(cars: PaintedCar[], env: THREE.Texture, glowMat: THREE.Material, full: boolean) {
  const group = new THREE.Group();
  const mats = carMaterials(env, full);
  const near = full ? NEAR.full : NEAR.light;
  const levels = full ? [0, 1, 2] : [1, 2];
  const matrices = cars.map((c) => matrixOf({ at: [c.x, c.y, c.z], turn: [0, c.turn, 0] }));
  const colors = cars.map((c) => [new THREE.Color(c.color), new THREE.Color(c.second ?? c.color)] as const);
  const batches = new Map<string, Batch>();
  const mine = new Map<CarType, number[]>();
  cars.forEach((c, i) => mine.set(c.type, [...(mine.get(c.type) ?? []), i]));
  for (const [type, list] of mine) for (const level of levels) {
    const parts = build(type, DETAIL[level]);
    const second = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    parts.paint.setAttribute('second', second);
    const meshes = ([[parts.paint, mats.paint, true], [parts.trim, mats.trim, true], [parts.glass, mats.glass, false], [parts.glow, glowMat, false]] as const).map(([geo, mat, shadow]) => {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      if (mat === mats.paint) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      if (mat === mats.glass) mesh.renderOrder = 3;
      group.add(mesh);
      return mesh;
    });
    batches.set(`${type} ${level}`, { meshes, second });
  }

  const shown = cars.map(() => -1);
  /** Hands each car to the right level of detail. `eye` is missing the first time, before anyone is there. */
  function sort(eye?: THREE.Vector3) {
    let changed = false;
    cars.forEach((c, i) => {
      const far = eye ? Math.hypot(eye.x - c.x, eye.z - c.z) : 0;
      // A little slack on the way out, so a car at the edge doesn't flicker.
      const slack = (level: number) => near[level] + (shown[i] >= 0 && shown[i] <= level ? 1.5 : 0);
      const level = !eye ? 1 : far < slack(0) ? 0 : far < slack(1) ? 1 : 2;
      const use = Math.max(level, levels[0]);
      if (shown[i] !== use) changed = true;
      shown[i] = use;
    });
    if (!changed) return;
    for (const [type, list] of mine) for (const level of levels) {
      const { meshes, second } = batches.get(`${type} ${level}`)!;
      const here = list.filter((i) => shown[i] === level);
      for (const mesh of meshes) {
        here.forEach((i, k) => mesh.setMatrixAt(k, matrices[i]));
        mesh.count = here.length;
        mesh.visible = here.length > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (here.length) mesh.computeBoundingSphere();
      }
      here.forEach((i, k) => {
        meshes[0].setColorAt(k, colors[i][0]);
        colors[i][1].toArray(second.array, k * 3);
      });
      meshes[0].instanceColor!.needsUpdate = second.needsUpdate = true;
    }
  }
  sort();

  // Soft dark patches that sit each car on the ground.
  const g = document.createElement('canvas');
  g.width = g.height = 64;
  const ctx = g.getContext('2d')!;
  const f = ctx.createRadialGradient(32, 32, 6, 32, 32, 32);
  f.addColorStop(0, 'rgba(10,6,20,.85)');
  f.addColorStop(0.55, 'rgba(10,6,20,.6)');
  f.addColorStop(1, 'rgba(10,6,20,0)');
  ctx.fillStyle = f;
  ctx.fillRect(0, 0, 64, 64);
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.9, 6.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false }), cars.length);
  cars.forEach((c, i) => shade.setMatrixAt(i, matrixOf({ at: [c.x, c.y + 0.02, c.z], turn: [0, c.turn, 0] })));
  shade.renderOrder = 1;
  group.add(shade);

  let wait = 0;
  return {
    group,
    update(eye: THREE.Vector3, dt: number) {
      wait -= dt;
      if (wait > 0) return;
      wait = 0.2;
      sort(eye);
    },
  };
}
