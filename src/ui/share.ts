import { QUALITY, UPLOAD, type Level } from '../../shared/protocol.ts';
import { canHost, Host } from '../movie/host.ts';
import type { Player } from '../movie/player.ts';
import { button, el, openDialog } from './dom.ts';

/** Everything an admin with movie control can do. */
export function movieControls(host: Host, player: Player, measured: { levels: Level[] }, say: (text: string) => void) {
  const s = player.state;
  const volume = el('input', { type: 'range', min: '0', max: '100', value: String(Math.round(s.volume * 100)), id: 'room-volume' });
  volume.onchange = () => player.link.send({ t: 'set', volume: Number(volume.value) / 100 });
  const top = el('select', { id: 'top-quality' }, ...(['h', 'l'] as Level[]).map((l) => el('option', { value: l, textContent: QUALITY[l].name, selected: s.top === l })));
  top.onchange = () => player.link.send({ t: 'set', top: top.value as Level });
  const live = s.show !== 'off';
  const leaveMenu = () => document.querySelectorAll('dialog').forEach((d) => d.close());
  return el(
    'section', {},
    el('h3', { textContent: 'Movie control' }),
    el('p', { textContent: live ? `${s.host} is sharing${s.title ? ` “${s.title}”` : ''}.` : 'Nobody is sharing a movie right now.' }),
    el(
      'div', { className: 'row' },
      !host.live && button(live ? 'Take over' : 'Share screen', () => {
        leaveMenu();
        shareDialog(host, measured, say);
      }, 'main'),
      live && button('Stop the movie', () => {
        leaveMenu();
        if (host.live) host.stop();
        else player.link.send({ t: 'halt' });
      }, 'danger'),
    ),
    el('label', { className: 'field', htmlFor: 'room-volume' }, 'Room volume, for everyone', volume),
    el('label', { className: 'field', htmlFor: 'top-quality' }, 'Top quality, for everyone', top),
  );
}

function shareDialog(host: Host, measured: { levels: Level[] }, say: (text: string) => void) {
  if (!canHost()) {
    openDialog('Share screen', el('p', { textContent: 'Hosting needs Chrome or Edge on a computer. Other browsers can’t share the movie’s sound, and phones can’t share a screen. You can still watch here.' }));
    return;
  }
  const title = el('input', { type: 'text', id: 'movie-title', maxLength: 80, autocomplete: 'off', placeholder: 'Movie or video title' });
  const rights = el('input', { type: 'checkbox', id: 'movie-rights' });
  const status = el('p', { className: 'status', attrs: { role: 'status' }, textContent: 'First, a check of your upload speed. It takes about 10 seconds.' });
  const bar = el('progress', { max: 1, value: 0, hidden: true });
  const problem = el('p', { className: 'problem', attrs: { role: 'alert' } });
  const check = button('Check my connection', () => void runCheck(), 'main');
  const pick = button('Choose the movie tab', () => void share(), 'main');
  pick.hidden = true;
  let levels: Level[] = ['l'];

  const ready = () => {
    problem.textContent = !title.value.trim() ? 'Type the title first. It is kept in the admin history.' : !rights.checked ? 'Tick the box to confirm you may show this to a group.' : '';
    return !problem.textContent;
  };
  async function runCheck() {
    if (!ready()) return;
    check.disabled = true;
    bar.hidden = false;
    status.textContent = 'Checking your upload speed…';
    try {
      const mbps = await host.measure((k) => (bar.value = k));
      levels = Host.levelsFor(mbps);
      const speed = mbps >= 100 ? 'over 100' : mbps.toFixed(1);
      status.textContent =
        mbps >= UPLOAD.high ? `Your upload is ${speed} Mbps. You can send High and Low quality.`
        : mbps >= UPLOAD.low ? `Your upload is ${speed} Mbps, and High needs ${UPLOAD.high}. Only Low (480p) will be sent.`
        : `Your upload is ${speed} Mbps, which is too slow for a smooth movie. Ask another admin with movie control to host instead.`;
      pick.textContent = mbps >= UPLOAD.low ? 'Choose the movie tab' : 'Share anyway, in Low';
      check.hidden = true;
      pick.hidden = false;
      pick.focus();
    } catch (error) {
      problem.textContent = (error as Error).message;
    }
    bar.hidden = true;
    check.disabled = false;
  }
  async function share() {
    if (!ready()) return;
    try {
      measured.levels = levels;
      await host.share(title.value.trim(), levels);
      box.close();
      say('You are sharing. Play, pause and skip in your own movie tab, and everyone follows a few seconds later.');
    } catch (error) {
      problem.textContent = (error as DOMException).name === 'NotAllowedError' ? 'Nothing was shared. Choose a tab and press Share.' : (error as Error).message;
    }
  }
  const box = openDialog(
    'Share screen',
    el('ol', { className: 'steps' },
      el('li', { textContent: 'Open the movie or YouTube video in another tab of this browser.' }),
      el('li', { textContent: 'Choose that tab here, and leave “Also share tab audio” switched on.' }),
      el('li', { textContent: 'Play it in that tab. Keep this site open too.' })),
    el('p', { className: 'small', textContent: 'Netflix, Disney+ and similar services block sharing and will look black.' }),
    el('label', { className: 'field', htmlFor: 'movie-title' }, 'Title', title),
    el('label', { className: 'tick', htmlFor: 'movie-rights' }, rights, 'I have the right to show this to a group'),
    status, bar, problem,
    el('div', { className: 'row' }, check, pick),
  );
}
