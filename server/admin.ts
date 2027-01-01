import { cleanText, isDiscordId } from '../shared/text.ts';
import { ban, record, type Viewer } from './db.ts';
import { securityLog, theMovie, theRoom, type ReadyEnv } from './env.ts';
import { addressOf, json, readBody, Refusal } from './http.ts';

type Body = Record<string, unknown>;
const isAdmin = (v: Viewer) => v.tools && (v.role === 'admin' || v.role === 'owner');

export async function adminLists(env: ReadyEnv, v: Viewer) {
  if (!isAdmin(v)) throw new Refusal(403, 'Only admins can see this.');
  const all = (sql: string) => env.DB.prepare(sql).all().then((r) => r.results);
  const [alliances, staff, bans, history, usage] = await Promise.all([
    all(`SELECT key, label, tag, guild_id AS guildId, enabled FROM alliances ORDER BY sort`),
    all(`SELECT id, role, movie, note FROM staff ORDER BY role, added`),
    all(`SELECT code, ending, reason, added_by AS addedBy, added FROM bans ORDER BY added DESC`),
    all(`SELECT at, who, action, detail FROM history ORDER BY id DESC LIMIT 60`),
    theRoom(env).usage(),
  ]);
  return json({ alliances, staff, bans, history, usage, owner: v.role === 'owner' });
}

const actions: Record<string, (env: ReadyEnv, v: Viewer, b: Body) => Promise<void>> = {
  async alliance(env, v, b) {
    const row = await env.DB.prepare(`SELECT label, guild_id FROM alliances WHERE key = ?`).bind(String(b.key)).first<{ label: string; guild_id: string | null }>();
    if (!row) throw new Refusal(400, 'That alliance is not on the list.');
    const guild = b.guildId === '' || b.guildId === null ? null : b.guildId;
    if (guild !== null && !isDiscordId(guild)) throw new Refusal(400, 'A server ID is 17 to 20 digits. In Discord, turn on Developer Mode, then right-click the server and choose Copy Server ID.');
    const tag = cleanText(b.tag, 16);
    if (!tag) throw new Refusal(400, 'Give the alliance a short name.');
    const enabled = b.enabled === true;
    if (enabled && !guild) throw new Refusal(400, 'Add the server ID before switching this alliance on.');
    await env.DB.prepare(`UPDATE alliances SET guild_id = ?, tag = ?, enabled = ? WHERE key = ?`).bind(guild, tag, enabled ? 1 : 0, String(b.key)).run();
    if (row.guild_id !== guild) {
      // Everyone who got in through the old server ID signs in again.
      const old = await env.DB.prepare(`SELECT DISTINCT user_id FROM sessions WHERE alliance = ? AND user_id <> ?`).bind(String(b.key), env.OWNER_ID).all<{ user_id: string }>();
      await env.DB.prepare(`DELETE FROM sessions WHERE alliance = ? AND user_id <> ?`).bind(String(b.key), env.OWNER_ID).run();
      for (const { user_id } of old.results) await theRoom(env).signOut(user_id);
    }
    await record(env, v.name, enabled ? 'Saved an alliance (on)' : 'Saved an alliance (off)', row.label);
  },
  async staff(env, v, b) {
    if (!isDiscordId(b.id)) throw new Refusal(400, 'A Discord user ID is 17 to 20 digits. Turn on Developer Mode in Discord, then right-click the person and choose Copy User ID.');
    if (b.id === env.OWNER_ID) throw new Refusal(400, 'The owner already has every permission.');
    const role = b.role === 'admin' ? 'admin' : 'staff';
    const movie = role === 'admin' && b.movie === true;
    const existing = await env.DB.prepare(`SELECT role FROM staff WHERE id = ?`).bind(b.id).first<{ role: string }>();
    if (v.role !== 'owner' && (role === 'admin' || existing?.role === 'admin')) throw new Refusal(403, 'Only the owner can add or change admins.');
    await env.DB.prepare(`INSERT OR REPLACE INTO staff (id, role, movie, note, added_by, added) VALUES (?, ?, ?, ?, ?, ?)`).bind(b.id, role, movie ? 1 : 0, cleanText(b.note, 40), v.id, Date.now()).run();
    if (!movie) await theMovie(env).revoke(b.id);
    await record(env, v.name, `Added ${role}${movie ? ' with movie control' : ''}`, `${cleanText(b.note, 40) || 'No note'} (ID ending ${b.id.slice(-4)})`);
  },
  async unstaff(env, v, b) {
    const row = await env.DB.prepare(`SELECT role, note FROM staff WHERE id = ?`).bind(String(b.id)).first<{ role: string; note: string }>();
    if (!row) return;
    if (v.role !== 'owner' && row.role === 'admin') throw new Refusal(403, 'Only the owner can remove admins.');
    await env.DB.prepare(`DELETE FROM staff WHERE id = ?`).bind(String(b.id)).run();
    await theMovie(env).revoke(String(b.id));
    await record(env, v.name, `Removed ${row.role}`, `${row.note || 'No note'} (ID ending ${String(b.id).slice(-4)})`);
  },
  async ban(env, v, b) {
    if (!isDiscordId(b.id)) throw new Refusal(400, 'A Discord user ID is 17 to 20 digits.');
    if (b.id === env.OWNER_ID || b.id === v.id) throw new Refusal(400, 'That account can’t be banned.');
    const row = await env.DB.prepare(`SELECT role FROM staff WHERE id = ?`).bind(b.id).first<{ role: string }>();
    if (row && v.role !== 'owner') throw new Refusal(403, 'Only the owner can ban staff. Remove them from the staff list first.');
    const reason = cleanText(b.reason, 120);
    if (!reason) throw new Refusal(400, 'Write a short reason.');
    await ban(env, b.id, reason, v.name);
    await env.DB.prepare(`DELETE FROM staff WHERE id = ?`).bind(b.id).run();
    await theRoom(env).signOut(b.id);
    await record(env, v.name, 'Banned an account', `ID ending ${b.id.slice(-4)}: ${reason}`);
  },
  async unban(env, v, b) {
    const row = await env.DB.prepare(`DELETE FROM bans WHERE code = ? RETURNING ending`).bind(String(b.code)).first<{ ending: string }>();
    if (row) await record(env, v.name, 'Lifted a ban', `ID ending ${row.ending}`);
  },
};

export async function adminAction(req: Request, env: ReadyEnv, v: Viewer, name: string) {
  if (!isAdmin(v)) {
    securityLog('refused-admin-action', { who: v.id, ip: addressOf(req), action: name });
    throw new Refusal(403, v.role === 'admin' || v.role === 'owner' ? 'Turn on two-factor sign-in in Discord, then sign in again to use admin tools.' : 'Only admins can do that.');
  }
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined;
  if (!action) throw new Refusal(404, 'Unknown action.');
  await action(env, v, await readBody(req));
  // Anyone already inside feels the change at once.
  await theRoom(env).recheckAll();
  return adminLists(env, v);
}
