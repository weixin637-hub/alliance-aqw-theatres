import { BEASTS, HAIR, isMech, isPerson, MECHS, OUTFITS, PEOPLE, SKINS, writeLook, type Choice, type PersonChoice } from '../../shared/looks.ts';
import { available, guess } from '../world/looks.ts';
import { button, el } from './dom.ts';

const NAMES: Record<Choice['kind'], string> = {
  human: 'Human', elf: 'Elf', orc: 'Orc',
  puglin: 'Puglin', imp: 'Imp', skeleton_a: 'Bone raider', skeleton_b: 'Bone guard', lycan: 'Werewolf', hellwarden: 'Hellwarden', tidebreaker: 'Tidebreaker',
  leela: 'Leela', mike: 'Mike', stan: 'Stan', george: 'George',
};
/** About how each color version looks, for its button. */
const COLORS: Record<string, string[]> = {
  human: ['#e5aa88', '#8a5a40'], elf: ['#f0bd98', '#8f63b5', '#4a4b52'], orc: ['#7d8f2a', '#a8452c', '#3f7f9e'],
  peasant: ['#cfc39c', '#55602f', '#3b6a82'], ranger: ['#4d7a34', '#3b3842', '#8a6a3a'],
  puglin: ['#82942a', '#b0484c', '#3a7490'], imp: ['#b54446', '#98ac28', '#5f9cba'], skeleton_a: ['#cbbd98', '#d2502c', '#6fc39a'], skeleton_b: ['#cbbd98', '#d2502c', '#6fc39a'],
  lycan: ['#857668', '#5c4a30', '#6a98c8'], hellwarden: ['#b03c2c', '#b59478', '#5a4c42'], tidebreaker: ['#d08a30', '#4a82c6', '#8a2440'],
  leela: ['#d9d5ca', '#3f7f5e', '#a84a58', '#456a90', '#6f4c90'], mike: ['#8fb0b6', '#66805a', '#7a66a0', '#a86464', '#5f6e80'],
  stan: ['#45a085', '#6f5cb0', '#c8b040', '#5866c0', '#b04a4a'], george: ['#8fa266', '#8a7448', '#58608f', '#8a5560', '#5c3f74'],
};

interface Around {
  /** Shows a character on the stage. */
  preview(look: string): void;
  /** Puts it on for everyone. False if the room can't be reached. */
  wear(look: string): boolean;
  close(): void;
}

/** Sunny's panel, where people change their character. */
export class Outfitter {
  readonly node = el('section', { id: 'outfitter', hidden: true, attrs: { role: 'dialog', 'aria-label': 'Change your character' } });
  private choice: Choice = { kind: 'human', build: 'f', skin: 1, outfit: 'peasant', color: 1, hood: false, hair: 0 };
  /** What they wore as a person, so trying a monster doesn't lose it. */
  private person: PersonChoice = this.choice as PersonChoice;
  private readonly body = el('div', { className: 'options' });
  private readonly note = el('p', { className: 'note', attrs: { role: 'status' } });

  constructor(private readonly around: Around) {
    this.node.append(
      el('header', {}, el('h2', { textContent: 'Sunny’s Outfitters' }), button('Close', () => around.close(), 'quiet')),
      el('p', { className: 'small', textContent: 'Howdy! Pick a character and watch the stage. Nobody else sees it until you wear it.' }),
      this.body,
      this.note,
      el('div', { className: 'row' }, button('Wear this', () => {
        if (around.wear(writeLook(this.choice))) around.close();
        else this.note.textContent = 'Not connected right now. Try again in a moment.';
      }, 'main'), button('Surprise me', () => this.set(guess(Math.floor(Math.random() * 2 ** 32))))),
    );
    // Keys here must not walk the avatar.
    this.node.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') around.close();
    });
  }
  open(now: Choice) {
    this.node.hidden = false;
    this.note.textContent = '';
    this.set(now);
    this.node.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true });
  }
  close() {
    this.node.hidden = true;
  }

  private set(c: Choice, keep?: string) {
    this.choice = c;
    if (isPerson(c)) this.person = c;
    this.draw();
    this.around.preview(writeLook(c));
    // The buttons were drawn again, so put the keyboard back where it was.
    if (keep) this.node.querySelector<HTMLElement>(`[data-key="${CSS.escape(keep)}"]`)?.focus({ preventScroll: true });
  }
  /** One question with a few answers, of which one is chosen. */
  private group(title: string, answers: { key: string; label: string; on: boolean; pick: () => Choice; swatch?: string }[]) {
    const row = el('div', { className: 'answers', attrs: { role: 'radiogroup', 'aria-label': title } });
    answers.forEach((a, i) => {
      const key = `${title} ${a.key}`;
      const b = button(a.swatch ? '' : a.label, () => this.set(a.pick(), key), a.swatch ? 'swatch' : '');
      b.dataset.key = key;
      b.tabIndex = a.on || (i === 0 && !answers.some((x) => x.on)) ? 0 : -1;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(a.on));
      if (a.swatch) {
        b.setAttribute('aria-label', a.label);
        b.title = a.label;
        b.style.setProperty('--color', a.swatch);
      }
      // Arrow keys move between answers, as in any set of options.
      b.addEventListener('keydown', (e) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        (row.children[(i + step + answers.length) % answers.length] as HTMLElement).click();
      });
      row.append(b);
    });
    return el('div', { className: 'group' }, el('h3', { textContent: title }), row);
  }
  private draw() {
    const c = this.choice;
    const parts: HTMLElement[] = [];
    const kinds = (title: string, list: readonly Choice['kind'][]) => {
      const here = list.filter(available);
      if (here.length) parts.push(this.group(title, here.map((kind) => ({
        key: kind, label: NAMES[kind], on: c.kind === kind,
        pick: () => ((PEOPLE as readonly string[]).includes(kind) ? { ...this.person, kind: kind as PersonChoice['kind'], skin: Math.min(this.person.skin, SKINS[kind as PersonChoice['kind']]) } : { kind, color: 1 } as Choice),
      }))));
    };
    const colors = (title: string, list: string[], now: number, from: number, pick: (n: number) => Choice) => this.group(title, list.map((swatch, i) => ({ key: String(i), label: `${title} ${i + 1}`, on: now === i + from, pick: () => pick(i + from), swatch })));
    kinds('People', PEOPLE);
    kinds('Monsters', BEASTS);
    kinds('Mechs', MECHS);
    if (isPerson(c)) {
      parts.push(
        this.group('Body', (['f', 'm'] as const).map((build, i) => ({ key: build, label: `Body ${i + 1}`, on: c.build === build, pick: () => ({ ...c, build }) }))),
        colors('Skin', COLORS[c.kind], c.skin, 1, (skin) => ({ ...c, skin })),
        this.group('Outfit', [
          ...OUTFITS.map((outfit) => ({ key: outfit, label: { peasant: 'Settler', ranger: 'Ranger' }[outfit], on: c.outfit === outfit && !(outfit === 'ranger' && c.hood), pick: () => ({ ...c, outfit, hood: false }) })),
          { key: 'hood', label: 'Ranger with hood', on: c.outfit === 'ranger' && c.hood, pick: () => ({ ...c, outfit: 'ranger' as const, hood: true }) },
        ]),
        colors('Outfit color', COLORS[c.outfit], c.color, 1, (color) => ({ ...c, color })),
      );
      if (!(c.hood && c.outfit === 'ranger')) parts.push(colors('Hair', [...HAIR], c.hair, 0, (hair) => ({ ...c, hair })));
    } else parts.push(colors(isMech(c.kind) ? 'Paint' : 'Color', COLORS[c.kind], c.color, 1, (color) => ({ ...c, color })));
    const top = this.body.scrollTop;
    this.body.replaceChildren(...parts);
    this.body.scrollTop = top;
  }
}
