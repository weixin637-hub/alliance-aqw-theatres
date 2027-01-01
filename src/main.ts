import './fonts.ts';
import './style.css';
import type { Role } from '../shared/protocol.ts';
import { SITE_NAME } from './config';
import { $, api, button, el } from './ui/dom.ts';

export interface Me {
  state: 'setup' | 'out' | 'choose' | 'in';
  name: string;
  pic: string;
  role: Role;
  movie: boolean;
  tools: boolean;
  alliance?: string;
  /** KLIPY key, when GIFs are set up. */
  gifs?: string;
  alliances: { key: string; label: string; open: boolean }[];
}

document.title = SITE_NAME;
document.querySelectorAll('.name').forEach((e) => (e.textContent = SITE_NAME));
const step = $('step');
const show = (...nodes: (Node | false)[]) => step.replaceChildren(...nodes.filter((n): n is Node => !!n));
const text = (t: string, className = '') => el('p', { textContent: t, className });

const SIGN_IN_NOTES: Record<string, string> = {
  cancelled: 'You cancelled the Discord sign-in. Nothing was shared.',
  expired: 'That sign-in took too long or was opened twice. Try again.',
  failed: 'Discord couldn’t confirm your account just now. Try again in a minute.',
  banned: 'This Discord account is banned from the theatre.',
  slow: 'Too many sign-ins from your network. Wait a minute, then try again.',
  setup: 'Sign-in isn’t set up on this copy of the site yet.',
};

function signIn(note = '') {
  const go = el('a', { className: 'button main', href: '/auth/login', textContent: 'Continue with Discord' });
  show(
    !!note && text(note, 'problem'),
    text('We use your Discord name, picture and server list to let you in and show your name tag. We don’t see your email or your Discord messages. We never sell your data.', 'small'),
    el('p', { className: 'small' }, el('a', { href: '/privacy', textContent: 'Read the full privacy notice' })),
    go,
  );
}

function choose(me: Me, note = '') {
  const pick = async (key: string, buttons: HTMLButtonElement[]) => {
    buttons.forEach((b) => (b.disabled = true));
    try {
      await api('choose', { alliance: key });
      ready(await api<Me>('me'));
    } catch (error) {
      choose(me, (error as Error).message);
    }
  };
  const buttons = me.alliances.map((a) => {
    const b = button(a.open ? a.label : `${a.label} (not open yet)`, () => void pick(a.key, buttons));
    b.disabled = !a.open;
    return b;
  });
  show(
    el('h2', { textContent: 'Which alliance are you from?' }),
    !!note && text(note, 'problem'),
    el('div', { className: 'choices' }, ...buttons),
    me.alliances.every((a) => !a.open) && text('No alliance is open yet. An admin has to add the server IDs first.', 'small'),
    button('Sign out', () => void signOut(), 'quiet'),
  );
}

async function signOut() {
  await api('logout', {}).catch(() => undefined);
  signIn('You are signed out.');
}

function ready(me: Me, note = '') {
  if (me.state !== 'in') return route(me, note);
  const label = me.alliances.find((a) => a.key === me.alliance)?.label ?? '';
  const enter = button('Enter the drive-in', () => {
    enter.disabled = true;
    enter.textContent = 'Opening the gates…';
    void begin(me);
  }, 'main');
  show(
    !!note && text(note, 'problem'),
    el('p', {}, 'Welcome, ', el('bdi', { textContent: me.name }), ` of ${label}.`),
    enter,
    me.role !== 'member' && !me.tools && text('Your staff tools are off. Turn on two-factor sign-in in Discord, then sign in again.', 'small'),
    button('Sign out', () => void signOut(), 'quiet'),
  );
  enter.focus();
}

async function begin(me: Me) {
  // Nobody should have to guess whether it is still working.
  const slow = [
    setTimeout(() => step.append(text('Still opening. The first visit after an update can take a little longer.', 'small')), 6000),
    setTimeout(() => step.append(button('Try again', () => location.reload())), 20_000),
  ];
  const calm = () => slow.forEach((t) => clearTimeout(t));
  try {
    const { startGame } = await import('./game.ts');
    await startGame(me, {
      wait(pos) {
        calm();
        show(el('h2', { textContent: 'The theatre is full' }), text(`You are number ${pos} in line. Keep this page open and you’ll go in by yourself when a place opens.`));
      },
      // Coming back starts from a clean page, which then shows the reason.
      ended(why) {
        sessionStorage.setItem('note', why);
        location.replace('/');
      },
    });
  } catch (error) {
    console.error(error);
    ready(me, 'The 3D view could not start. Update your browser, or turn on hardware acceleration in its settings, then try again.');
  } finally {
    calm();
  }
}

function route(me: Me, note = '') {
  if (me.state === 'setup') show(text('Sign-in isn’t set up on this copy of the site yet.'));
  else if (me.state === 'out') signIn(note);
  else if (me.state === 'choose') choose(me, note);
  else ready(me, note);
}

const why = SIGN_IN_NOTES[new URLSearchParams(location.search).get('signin') ?? ''] ?? sessionStorage.getItem('note') ?? '';
sessionStorage.removeItem('note');
if (location.search) history.replaceState(null, '', '/');
api<Me>('me').then((me) => route(me, why)).catch((error: Error) => show(text(error.message, 'problem'), button('Try again', () => location.reload())));
