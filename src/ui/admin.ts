import { api, button, el, openDialog } from './dom.ts';

interface Lists {
  alliances: { key: string; label: string; tag: string; guildId: string | null; enabled: number }[];
  staff: { id: string; role: 'staff' | 'admin'; movie: number; note: string }[];
  bans: { code: string; ending: string; reason: string; addedBy: string; added: number }[];
  history: { at: number; who: string; action: string; detail: string }[];
  usage: { members: number; staff: number; waiting: number; share: number; slow: boolean };
  owner: boolean;
}

/** Alliance servers, staff and admins, bans, and who changed what. */
export async function openAdmin() {
  const body = el('div', { className: 'admin' });
  const message = el('p', { className: 'problem', attrs: { role: 'status' } });
  openDialog('Admin', message, body);
  const act = async (name: string, data: object, done = 'Saved.') => {
    try {
      draw(await api<Lists>(`admin/${name}`, data));
      message.textContent = done;
    } catch (error) {
      message.textContent = (error as Error).message;
    }
  };
  const input = (label: string, value: string, more: Partial<HTMLInputElement> = {}) => {
    const field = el('input', { type: 'text', value, autocomplete: 'off', ...more });
    return { field, label: el('label', { className: 'field' }, label, field) };
  };
  const tick = (label: string, checked: boolean) => {
    const field = el('input', { type: 'checkbox', checked });
    return { field, label: el('label', { className: 'tick' }, field, label) };
  };

  function draw(d: Lists) {
    const alliances = d.alliances.map((a) => {
      const id = input('Discord server ID', a.guildId ?? '', { inputMode: 'numeric', maxLength: 20 });
      const tag = input('Name above avatars', a.tag, { maxLength: 16 });
      const on = tick('Members can enter', !!a.enabled);
      return el('fieldset', {}, el('legend', { textContent: a.label }), id.label, tag.label, on.label, button('Save', () => void act('alliance', { key: a.key, guildId: id.field.value.trim(), tag: tag.field.value, enabled: on.field.checked }, `${a.label} saved.`)));
    });

    const id = input('Discord user ID', '', { inputMode: 'numeric', maxLength: 20 });
    const note = input('Note, such as a name', '', { maxLength: 40 });
    const role = el('select', {}, el('option', { value: 'staff', textContent: 'Staff' }), d.owner && el('option', { value: 'admin', textContent: 'Admin' }));
    const movie = tick('Movie control (admins only)', false);
    const staff = d.staff.length
      ? el('ul', { className: 'list' }, ...d.staff.map((s) => el('li', {}, el('span', {}, el('b', { textContent: s.note || 'No note' }), ` ${s.role === 'admin' ? 'Admin' : 'Staff'}${s.movie ? ', movie control' : ''} · ${s.id}`), (d.owner || s.role === 'staff') && button('Remove', () => void act('unstaff', { id: s.id }, 'Removed.'), 'quiet'))))
      : el('p', { textContent: 'Nobody yet. The owner always has every permission.' });

    const banId = input('Discord user ID', '', { inputMode: 'numeric', maxLength: 20 });
    const reason = input('Reason', '', { maxLength: 120 });
    const bans = d.bans.length
      ? el('ul', { className: 'list' }, ...d.bans.map((b) => el('li', {}, el('span', { textContent: `ID ending ${b.ending}: ${b.reason} (${b.addedBy}, ${new Date(b.added).toLocaleDateString()})` }), button('Lift ban', () => void act('unban', { code: b.code }, 'Ban lifted.'), 'quiet'))))
      : el('p', { textContent: 'No bans.' });

    body.replaceChildren(
      el('p', { textContent: `Inside now: ${d.usage.members} of 50 members, ${d.usage.staff} of 8 staff, ${d.usage.waiting} waiting. Live room used ${Math.round(d.usage.share * 100)}% of today’s free messages${d.usage.slow ? ', so updates are running at half speed' : ''}.` }),
      el('h3', { textContent: 'Alliance servers' }),
      el('p', { className: 'small', textContent: 'To copy an ID, turn on Developer Mode in Discord (Settings, Advanced), then right-click the server and choose Copy Server ID. Switching an alliance off removes its people.' }),
      el('div', { className: 'cards' }, ...alliances),
      el('h3', { textContent: 'Staff and admins' }), staff,
      el('fieldset', {}, el('legend', { textContent: 'Add or change someone' }), id.label, note.label, el('label', { className: 'field' }, 'Role', role), d.owner && movie.label, button('Save', () => void act('staff', { id: id.field.value.trim(), note: note.field.value, role: role.value, movie: movie.field.checked }))),
      el('h3', { textContent: 'Bans' }), bans,
      el('fieldset', {}, el('legend', { textContent: 'Ban an account' }), banId.label, reason.label, button('Ban', () => void act('ban', { id: banId.field.value.trim(), reason: reason.field.value }, 'Banned.'), 'danger')),
      el('h3', { textContent: 'History' }),
      el('ul', { className: 'list history' }, ...d.history.map((h) => el('li', { textContent: `${new Date(h.at).toLocaleString()} · ${h.who} · ${h.action}: ${h.detail}` }))),
    );
  }
  try {
    draw(await api<Lists>('admin'));
  } catch (error) {
    message.textContent = (error as Error).message;
  }
}
