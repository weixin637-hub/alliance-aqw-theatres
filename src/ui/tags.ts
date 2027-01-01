import * as THREE from 'three';
import type { Person } from '../../shared/protocol.ts';
import { el, pictureUrl } from './dom.ts';

const FULL = 20;
const FAR = 46;
const BADGE: Record<string, string> = { staff: 'Staff', admin: 'Admin', owner: 'Owner' };

/** Name tags: picture, name, then alliance. The nearest 20 show everything; the rest show only a picture. */
export class Tags {
  private readonly layer = el('div', { id: 'tags' });
  private readonly tags = new Map<number, { node: HTMLElement; until: number }>();
  private readonly at = new THREE.Vector3();

  constructor() {
    document.body.append(this.layer);
  }
  add(p: Person, own: boolean) {
    this.remove(p.n);
    const url = pictureUrl(p.pic);
    const initial = el('span', { className: 'face', textContent: [...p.name][0]?.toUpperCase() ?? '?' });
    const face = url ? el('img', { className: 'face', src: url, alt: '', width: 30, height: 30, referrerPolicy: 'no-referrer', onerror: () => face.replaceWith(initial) }) : initial;
    const badge = BADGE[p.role];
    const node = el('div', { className: own ? 'tag own' : 'tag' }, face, el('span', { className: 'who' }, el('bdi', { className: 'handle', textContent: p.name }), el('span', { className: 'clan' }, p.tag, badge ? el('b', { textContent: badge }) : undefined)));
    const entry = { node, until: 0 };
    node.addEventListener('click', () => (entry.until = performance.now() + 5000));
    this.layer.append(node);
    this.tags.set(p.n, entry);
  }
  remove(n: number) {
    this.tags.get(n)?.node.remove();
    this.tags.delete(n);
  }
  clear() {
    for (const n of [...this.tags.keys()]) this.remove(n);
  }

  update(camera: THREE.PerspectiveCamera, top: (n: number, out: THREE.Vector3) => THREE.Vector3 | undefined, hidden?: number) {
    const now = performance.now();
    const list: { entry: { node: HTMLElement; until: number }; far: number; x: number; y: number; middle: number }[] = [];
    for (const [n, entry] of this.tags) {
      const p = n === hidden ? undefined : top(n, this.at);
      const far = p ? p.distanceTo(camera.position) : Infinity;
      if (!p || far > FAR) {
        entry.node.style.display = 'none';
        continue;
      }
      p.project(camera);
      if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.15) {
        entry.node.style.display = 'none';
        continue;
      }
      list.push({ entry, far, x: p.x, y: p.y, middle: Math.hypot(p.x * camera.aspect, p.y) });
    }
    list.sort((a, b) => a.far - b.far);
    // Whoever is in the middle of the view also shows in full, since a captured mouse can't tap.
    const aimed = list.reduce<(typeof list)[number] | undefined>((best, t) => (t.middle < 0.12 && t.middle < (best?.middle ?? 1) ? t : best), undefined);
    list.forEach((t, i) => {
      const { node, until } = t.entry;
      const size = THREE.MathUtils.clamp(7.5 / t.far, 0.55, 1);
      node.style.display = '';
      node.style.zIndex = String(1000 - i);
      node.style.transform = `translate(${((t.x + 1) / 2) * innerWidth}px, ${((1 - t.y) / 2) * innerHeight}px) translate(-50%, -100%) scale(${size.toFixed(3)})`;
      node.classList.toggle('brief', i >= FULL && until < now && t !== aimed);
    });
  }
}
