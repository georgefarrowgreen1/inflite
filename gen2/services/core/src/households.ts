// Spaces people share: who's in one, what they may do, and what happens to its things when someone leaves or it closes.
import { Refused, type Actor } from '@inflite/contract';
import { iso, newId, together, type Handlers } from '@inflite/server';
import { astraLeft, astraShut } from './astra/leave.ts';
import type { Ctx, Env } from './env.ts';
import { fitnessLeft, training } from './fitness/leave.ts';
import { journalled, sweep, type By } from './store.ts';
import { said } from './journal.ts';
import { ALERTED, sifted } from './own-alerts.ts';
import { roleIn, visible, type SpaceRole } from './spaces.ts';
import { blanks } from './stored.ts';
import { unseenIn } from './views/versions.ts';
import { apart } from './ties.ts';
import { count } from './views/say.ts';
type Core = Handlers<'core', Env>;
type Space = Awaited<ReturnType<Core['spaces.list']>>['spaces'][number];
interface SpaceRow { id: string; name: string; kind: 'household' | 'group'; version: number; created: number }
interface MemberRow { space: string; account: string; name: string; role: SpaceRole; joined: number }
const NOT_HERE = 'That space isn’t here any more.', MOST = 50;

async function describe(db: D1Database, actor: Actor, ids: string[]): Promise<Space[]> {
  const list = JSON.stringify(ids), [spaces, members] = await db.batch([db.prepare('SELECT * FROM spaces WHERE id IN (SELECT value FROM json_each(?1)) ORDER BY created').bind(list), db.prepare('SELECT * FROM members WHERE space IN (SELECT value FROM json_each(?1)) ORDER BY joined, account').bind(list)]);
  return (spaces!.results as unknown as SpaceRow[]).flatMap((s) => {
    const all = (members!.results as unknown as MemberRow[]).filter((m) => m.space === s.id), me = all.find((m) => m.account === actor.account); if (!me) return [];
    return [{ id: s.id, name: s.name, kind: s.kind, role: me.role, members: all.map((m) => ({ account: m.account, name: m.name, role: m.role, joined: iso(m.joined) })), version: s.version, created: iso(s.created) }];
  });
}
const one = async (c: Ctx, id: string) => { const [s] = await describe(c.env.DB, c.actor, [id]); if (!s) throw new Refused('not_found', NOT_HERE); return s; };
async function shared(c: Ctx, id: string, needs?: 'owner'): Promise<SpaceRole> {
  if (id === 'me' || id === c.actor.account) throw new Refused('cannot', 'Your own space is only ever yours.');
  const role = await roleIn(c.env.DB, c.actor, id); if (!role) throw new Refused('not_found', NOT_HERE);
  if (needs && role !== 'owner') throw new Refused('not_allowed', 'Only whoever runs this space can do that.'); return role;
}
/** Moves items out of a space into someone's private one, all at once: each takes its place in both histories. */
function carry(db: D1Database, space: string, to: string, which: string, more: unknown[], now: number): D1PreparedStatement[] {
  const chosen = `SELECT id, row_number() OVER (ORDER BY seq) AS k FROM items WHERE space = ?1 AND deleted IS NULL AND (${which})`, n = `(SELECT count(*) FROM (${chosen}))`, v = [space, to, now, ...more];
  const bound = (sql: string) => { const used = Math.max(...[...sql.matchAll(/\?(\d+)/g)].map((m) => Number(m[1]))); return db.prepare(sql).bind(...v.slice(0, used)); };
  const bump = (s: '?1' | '?2') => bound(`INSERT INTO spaces_seq (space, seq) SELECT ${s}, ${n} WHERE ?3 IS NOT NULL AND ?2 IS NOT NULL ON CONFLICT (space) DO UPDATE SET seq = seq + excluded.seq`);
  return [bump('?1'), bump('?2'),
    bound(`INSERT INTO moved (space, item, seq) SELECT ?1, r.id, (SELECT seq FROM spaces_seq WHERE space = ?1) - ${n} + r.k FROM (${chosen}) r WHERE ?2 IS NOT NULL AND ?3 IS NOT NULL ON CONFLICT (space, item) DO UPDATE SET seq = excluded.seq`),
    bound(`UPDATE found SET space = ?2 WHERE rowid IN (SELECT n FROM items WHERE id IN (SELECT id FROM (${chosen}))) AND ?3 IS NOT NULL`),
    bound(`UPDATE items SET space = ?2, owner = ?2, version = version + 1, updated = ?3, because = NULL, seq = (SELECT seq FROM spaces_seq WHERE space = ?2) - ${n} + r.k FROM (${chosen}) r WHERE items.id = r.id`)];
}
/** What someone who's going had shared here, and others may have written in since, is InFlite's own from now on, so that it stays. That's what they made in InFlite, though their older one has a copy: that copy is still
 *  theirs there. And once their account goes (`all`), whatever it came from, as there's nobody left for it to go with. Not their training, nor a place of theirs in an event. */
async function keepHere(db: D1Database, space: string, account: string, all: boolean, now: number): Promise<void> {
  const where = `space = ?1 AND owner = ?2 AND type <> 'activity' AND ${all ? "source NOT IN ('inflite', 'astra')" : "source LIKE 'gen1-%' AND readonly = 0 AND deleted IS NULL"}`, binds = [space, account]; if (!await db.prepare(`SELECT 1 FROM items WHERE ${where} LIMIT 1`).bind(...binds).first()) return;
  await sweep(db, { where, binds, keep: true, now, first: [db.prepare(`DELETE FROM outbox WHERE account = ?2 AND item IN (SELECT id FROM items WHERE ${where})`).bind(...binds)] });
}
/** Bills still to be paid that `account` is down for a part of here; without one, any that are shared. (What's owed already stays owed, and what's been paid stays as it was) */
const SPLIT = "space = ?1 AND type = 'money' AND deleted IS NULL AND json_extract(data, '$.split') IS NOT NULL AND json_extract(data, '$.paid') IS NULL", IN = `${SPLIT} AND EXISTS (SELECT 1 FROM json_each(items.data, '$.split') WHERE value = ?2)`;
/** They're the others' to pay from now on, by the parts each had. One that's left with a single person isn't shared. */
const unsplit = (db: D1Database, space: string, account: string, now: number): D1PreparedStatement[] => { const n = `(SELECT count(*) FROM items WHERE ${IN})`, rest = "FROM json_each(items.data, '$.split') WHERE value <> ?2", parts = "FROM json_each(items.data, '$.shares') WHERE json_extract(value, '$.id') <> ?2"; return [
  db.prepare(`INSERT INTO spaces_seq (space, seq) SELECT ?1, ${n} WHERE ?2 IS NOT NULL ON CONFLICT (space) DO UPDATE SET seq = seq + excluded.seq`).bind(space, account),
  db.prepare(`UPDATE items SET version = version + 1, updated = ?3, seq = (SELECT seq FROM spaces_seq WHERE space = ?1) - ${n} + r.k, data = CASE WHEN (SELECT count(DISTINCT value) ${rest}) < 2 THEN json_remove(data, '$.split', '$.shares')
    WHEN EXISTS (SELECT 1 ${parts}) THEN json_set(data, '$.split', json((SELECT json_group_array(value) ${rest})), '$.shares', json((SELECT json_group_array(json(value)) ${parts}))) ELSE json_remove(json_set(data, '$.split', json((SELECT json_group_array(value) ${rest}))), '$.shares') END
    FROM (SELECT id, row_number() OVER (ORDER BY seq) AS k FROM items WHERE ${IN}) r WHERE items.id = r.id`).bind(space, account, now)]; };
/** Someone goes. What came from their own calendar or address book goes with them, and so does their training, with what they'd shown of it here; what they made for everyone stays. `gone`: so does their account. */
export async function depart(c: Ctx, space: string, account: string, gone = false): Promise<void> {
  const db = c.env.DB, { results: all } = await db.prepare('SELECT * FROM members WHERE space = ?1 ORDER BY joined, account').bind(space).all<MemberRow>(), who = all.find((m) => m.account === account); if (!who) throw new Refused('not_found', 'They’ve left already.');
  const rest = all.filter((m) => m.account !== account); if (!rest.length) return close(c, space); await keepHere(db, space, account, gone, +c.now);
  const heir = who.role === 'owner' && !rest.some((m) => m.role === 'owner') ? rest.find((m) => m.role === 'edit') ?? rest[0]! : null, runs = heir ?? rest.find((m) => m.role === 'owner')!;
  const theirs = `owner = ?2 AND (source <> 'inflite' OR ${training('?2')})`, shown = fitnessLeft(db, space, account), ridden = astraLeft(db, space, account, runs.account, +c.now), did = await together(db, [
    ...shown, ...ridden,
    // (their price alerts go with them, and anyone else's stay behind: a thing that leaves has only theirs, and one that stays none of them)
    db.prepare(`UPDATE items SET data = ${sifted('data', "(a.id = ?2) = (items.owner = ?2 AND items.source <> 'inflite')")} WHERE space = ?1 AND ${ALERTED}`).bind(space, account),
    ...carry(db, space, account, theirs, [], +c.now),
    // (what they'd removed goes with them too, so that if its source brings it back it's to them. It keeps its place in the
    // space's history, where a device that hasn't looked since still hears that it went)
    db.prepare(`INSERT INTO moved (space, item, seq) SELECT space, id, seq FROM items WHERE space = ?1 AND ${theirs} AND deleted IS NOT NULL ON CONFLICT (space, item) DO UPDATE SET seq = excluded.seq`).bind(space, account),
    db.prepare(`UPDATE items SET space = ?2, seq = 0 WHERE space = ?1 AND ${theirs} AND deleted IS NOT NULL`).bind(space, account),
    ...unsplit(db, space, account, +c.now),
    unseenIn(db, space, account),
    // (a file from before it was kept who put it there is told by whose it is, so that's written down while it still says: where a photo was taken stays theirs to know)
    db.prepare("UPDATE stored SET who = ?2 WHERE account = ?2 AND who = '' AND key IN (SELECT json_extract(data, '$.file') FROM items WHERE space = ?1 AND owner = ?2 AND type = 'document' UNION SELECT v.key FROM versions v JOIN items i ON i.id = v.item WHERE i.space = ?1 AND i.owner = ?2)").bind(space, account),
    // (whoever runs the space looks after what's left, so nothing in it belongs to someone who can't see it)
    db.prepare('UPDATE items SET owner = ?3 WHERE space = ?1 AND owner = ?2').bind(space, account, runs.account),
    db.prepare('DELETE FROM members WHERE space = ?1 AND account = ?2').bind(space, account),
    heir && db.prepare("UPDATE members SET role = 'owner' WHERE space = ?1 AND account = ?2").bind(space, heir.account),
    // (that they were added stays, without their name, unless somebody else here has it too)
    gone && !rest.some((m) => m.name === who.name) && db.prepare("UPDATE journal SET say = 'Added someone who has left' WHERE space = ?1 AND did = 'said' AND item IS NULL AND say = ?2").bind(space, `Added ${who.name}`),
    db.prepare('UPDATE spaces SET version = version + 1 WHERE id = ?1').bind(space),
    ...journalled(db, [said(c, space, account === c.actor.account ? `${who.name} left` : `${who.name} was removed`, 'you', c.actor.name)]),
  ]);
  // (whoever they're riding with in Astra may have been with them only by this space, whatever was arranged there)
  // (and who's in a space they've left, or who's left one of theirs, is in answers that no sync puts right)
  for (const to of [space, account]) { c.touch(to); c.touch(to, 'gone'); } c.touch(account, 'astra'); const any = (r: D1Result[]) => r.some((x) => x.meta.changes);
  if (any(did.slice(0, shown.length))) c.touch(space, 'fitness'); if (any(did.slice(shown.length, shown.length + ridden.length))) c.touch(space, 'astra');
}
/** Closes it. Everything goes back to whoever added it, so nothing anyone made is lost. */
async function close(c: Ctx, space: string): Promise<void> {
  const db = c.env.DB, { results: all } = await db.prepare('SELECT * FROM members WHERE space = ?1 ORDER BY joined, account').bind(space).all<MemberRow>(), name = await db.prepare('SELECT name FROM spaces WHERE id = ?1').bind(space).first<string>('name') ?? '';
  const boss = all.find((m) => m.role === 'owner') ?? all[0], work: D1PreparedStatement[] = [unseenIn(db, space, null)], entries = [];
  if (boss) work.push(db.prepare('UPDATE items SET owner = ?2 WHERE space = ?1 AND deleted IS NULL AND owner NOT IN (SELECT account FROM members WHERE space = ?1)').bind(space, boss.account));
  // (what comes back to someone has only their own price alert on it)
  work.push(db.prepare(`UPDATE items SET data = ${sifted('data', 'a.id = items.owner')} WHERE space = ?1 AND ${ALERTED}`).bind(space));
  // (nor is a bill shared with anyone, once it's only theirs)
  work.push(db.prepare(`UPDATE items SET data = json_remove(data, '$.split', '$.shares') WHERE ${SPLIT}`).bind(space));
  const { results: counts } = await db.prepare('SELECT owner, count(*) AS n FROM items WHERE space = ?1 AND deleted IS NULL GROUP BY owner').bind(space).all<{ owner: string; n: number }>();
  for (const m of all) {
    work.push(...carry(db, space, m.account, 'owner = ?2', [], +c.now)); const n = counts.reduce((t, x) => t + (x.owner === m.account || (m === boss && !all.some((a) => a.account === x.owner)) ? x.n : 0), 0);
    entries.push({ ...said(c, m.account, n ? `“${name}” closed, and ${count(n, 'thing')} you added came back to you` : `“${name}” closed`, 'you' as By, c.actor.name), account: m.account });
  }
  await together(db, [...work, db.prepare('DELETE FROM journal WHERE space = ?1').bind(space), 
    // (what was removed here is in its owner's Bin. Emptied, it stays known by its ref, so that its source can't bring it back, and a ride for what's known of it)
    ...await astraShut(c, space), db.prepare(`UPDATE items SET space = owner, seq = 0 WHERE space = ?1 AND (ref IS NOT NULL OR title <> '' OR links <> '[]' OR data <> json_extract(?2, '$.' || type) OR ${training()})`).bind(space, blanks()), db.prepare('DELETE FROM items WHERE space = ?1').bind(space),
    db.prepare('DELETE FROM moved WHERE space = ?1').bind(space), db.prepare('DELETE FROM members WHERE space = ?1').bind(space), db.prepare('DELETE FROM spaces WHERE id = ?1').bind(space), db.prepare('DELETE FROM spaces_seq WHERE space = ?1').bind(space), ...journalled(db, entries)]);
  for (const m of all) { c.touch(m.account); c.touch(m.account, 'gone'); c.touch(m.account, 'astra'); }
}

export const households: Pick<Core, 'spaces.list' | 'spaces.make' | 'spaces.change' | 'spaces.member' | 'spaces.leave' | 'spaces.remove' | 'spaces.accounts' | 'spaces.enter'> = {
  async 'spaces.list'(c) {
    const db = c.env.DB, a = c.actor, ids = (await visible(db, a)).filter((s) => s !== a.account);
    // (someone's name is kept beside their membership, and follows when they change it)
    const { results: renamed } = await db.prepare('UPDATE members SET name = ?2 WHERE account = ?1 AND name <> ?2 RETURNING space').bind(a.account, a.name).all<{ space: string }>();
    for (const s of renamed) c.touch(s.space);
    const own: Space = { id: 'me', name: 'Just you', kind: 'private', role: 'owner', members: [], version: 1, created: iso(0) };
    return { spaces: [own, ...(ids.length ? await describe(db, a, ids) : [])] };
  },
  async 'spaces.make'(c) {
    const db = c.env.DB, id = newId('spc'), now = +c.now;
    if ((await db.prepare("SELECT count(*) AS n FROM members WHERE account = ?1 AND role = 'owner'").bind(c.actor.account).first<number>('n'))! >= MOST) throw new Refused('cannot', `You run ${MOST} spaces already. Close one first.`);
    await together(db, [db.prepare('INSERT INTO spaces (id, name, kind, created) VALUES (?1, ?2, ?3, ?4)').bind(id, c.body.name, c.body.kind, now), db.prepare("INSERT INTO members (space, account, name, role, joined) VALUES (?1, ?2, ?3, 'owner', ?4)").bind(id, c.actor.account, c.actor.name, now), db.prepare('INSERT INTO spaces_seq (space, seq) VALUES (?1, 0)').bind(id), ...journalled(db, [said(c, id, `Started “${c.body.name}”`, 'you', c.actor.name)])]);
    c.touch(c.actor.account); c.status(201); return { space: await one(c, id) };
  },
  async 'spaces.change'(c) {
    const db = c.env.DB, id = c.params.id; if (await shared(c, id) === 'view') throw new Refused('not_allowed', 'You can look at this space, but not change it.');
    const r = await db.prepare('UPDATE spaces SET name = ?3, version = version + 1 WHERE id = ?1 AND version = ?2 RETURNING version').bind(id, c.body.version, c.body.name).first();
    if (!r) throw new Refused('changed_elsewhere', undefined, { current: await db.prepare('SELECT version FROM spaces WHERE id = ?1').bind(id).first<number>('version') ?? undefined });
    c.touch(id); return { space: await one(c, id) };
  },
  async 'spaces.member'(c) {
    const db = c.env.DB, { id, account } = c.params, now = +c.now; await shared(c, id, 'owner');
    if (account === c.actor.account) throw new Refused('cannot', 'You run this space. To step back, leave it and someone else will.');
    const had = await db.prepare('SELECT role FROM members WHERE space = ?1 AND account = ?2').bind(id, account).first<SpaceRole>('role');
    // (nobody is put in a space by a stranger: they're in one of yours already, or they're invited and say yes. Nor across a block in Chat, whichever made it, and it says no more than that)
    const known = had ? null : await db.prepare('SELECT m.name FROM members m JOIN members me ON me.space = m.space AND me.account = ?2 WHERE m.account = ?1 AND NOT EXISTS (SELECT 1 FROM ties t WHERE t.blocked = 1 AND (t.account, t.other) IN (VALUES (?1, ?2), (?2, ?1))) LIMIT 1').bind(account, c.actor.account).first<string>('name');
    if (!had && known === null) throw new Refused('cannot', 'Invite them first, so that they can say yes.');
    await together(db, [had ? db.prepare('UPDATE members SET role = ?3 WHERE space = ?1 AND account = ?2').bind(id, account, c.body.role) : db.prepare('INSERT INTO members (space, account, name, role, joined) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (space, account) DO UPDATE SET role = excluded.role').bind(id, account, known, c.body.role, now), db.prepare('UPDATE spaces SET version = version + 1 WHERE id = ?1').bind(id), !had && journalled(db, [said(c, id, `Added ${known}`, 'you', c.actor.name)])[0]]);
    if (!had) c.tell({ account, title: 'You’re in a new space', body: `${c.actor.name} added you to “${(await one(c, id)).name}”`, url: `/settings/spaces`, tag: `space-${id}`, kind: 'space' });
    c.touch(id); c.touch(account); return { space: await one(c, id) };
  },
  async 'spaces.leave'(c) { const { id, account } = c.params, own = account === c.actor.account; await shared(c, id, own ? undefined : 'owner'); await depart(c, id, account); return { ok: true }; },
  async 'spaces.remove'(c) { await shared(c, c.params.id, 'owner'); await close(c, c.params.id); return { ok: true }; },
  async 'spaces.accounts'(c) {
    const id = c.params.id; if (!id.startsWith('spc_')) return { accounts: id.startsWith('acc_') ? [id] : [] };
    const { results } = await c.env.DB.prepare('SELECT account FROM members WHERE space = ?1').bind(id).all<{ account: string }>(); return { accounts: results.map((r) => r.account) };
  },
  async 'spaces.enter'(c) {
    const db = c.env.DB, { id } = c.params, { account, name, role, again = false } = c.body;
    // (the caller is whoever invited them, who may have left since)
    await shared(c, id, 'owner');
    // (nor across a block in Chat, whichever made it: as in `spaces.member`. It's looked for before an invitation's used, so this is one made just then)
    if (await apart(db, c.actor.account, account)) return { ok: true };
    // (asked again, as the first time may have stopped before this. If it didn't, and they aren't in now, they left or were taken out)
    if (again && await db.prepare("SELECT 1 FROM journal WHERE space = ?1 AND account = ?2 AND did = 'said' AND item IS NULL AND say = who || ' joined' AND at > ?3").bind(id, account, +c.now - 36e5).first()) return { ok: true };
    const r = await db.prepare('INSERT INTO members (space, account, name, role, joined) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (space, account) DO NOTHING RETURNING account').bind(id, account, name, role, +c.now).first();
    if (r) { await together(db, [db.prepare('UPDATE spaces SET version = version + 1 WHERE id = ?1').bind(id), ...journalled(db, [{ ...said(c, id, `${name} joined`, 'you', name), account }])]); c.touch(id); c.touch(account); }
    // (one that lets them do more than they could counts, and nobody's lowered by one)
    else if (role === 'edit') { const [up] = await db.batch([db.prepare("UPDATE members SET role = 'edit' WHERE space = ?1 AND account = ?2 AND role = 'view'").bind(id, account), db.prepare('UPDATE spaces SET version = version + changes() WHERE id = ?1').bind(id)]); if (up!.meta.changes) { c.touch(id); c.touch(account); } }
    return { ok: true };
  },
};
