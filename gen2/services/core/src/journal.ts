// Every change, who made it and why, and the way back. Undo writes what was there before, as a change of its own, if
// nothing has changed since; otherwise it says why it can't.
import { Refused, type Actor, type Item, type ItemType, placeOf } from '@inflite/contract';
import { cursorOf, iso, ms, readCursor, spaceFor, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { goalBack, goalIn } from './fitness/goals.ts';
import { movedIn as numberIn, numberBack } from './fitness/numbers.ts';
import { raceBack, raceIn } from './fitness/races.ts';
import { settingsBack, settingsIn } from './fitness/settings.ts';
import { isFolder, removeAll } from './folders.ts';
import { alertsOf } from './own-alerts.ts';
import { count, dateName, listOf } from './views/say.ts';
import { dayAt, startOf, zoneOr } from './views/when.ts';
import { reaches, within } from './spaces.ts';
import { outside, unsaid } from './fitness/alone.ts';
import { quoted, sayChanged, sayMade, sayRemoved } from './words.ts';
import { letGo, type Pay } from './pays.ts';
import { putBack } from './bin.ts';
import { unmade } from './views/versions.ts';
import { answered, isApp, unanswered } from './votes.ts';
import { Stale, byOf, cameIn, canEdit, commit, contentOf, erase, findAll, journalled, matters, mayHave, mayRead, mayWrite, onlyAlerts, sweep, toItem, visible, write, type Entry, type Row, type Why } from './store.ts';

type Core = Handlers<'core', Env>;
type Kept = Entry & { undone: number | null }; type Answer = Awaited<ReturnType<Core['changes.list']>>;
type Shown = Awaited<ReturnType<Core['journal.list']>>['entries'][number];
/** How long a change can be taken back. After that, what was there before is forgotten (tidy). */
export const KEPT = 30 * 864e5;
/** An entry about many things made at once, all of one type, that nothing else was told of: a statement's payments, or what was in a file.
 *  A statement's is in `after`. Any other is in `before`: 2.1.2 takes every `after` here for a statement, would find nothing to take back, and count the line as undone. */
export interface Together { type: ItemType; /** the bills they settled, by the entry that says so */ bills?: Its[]; /** the account's balance it changed, likewise */ balance?: Its; /** what brought them, when it wasn't a statement: a file, or a move from the older InFlite */ source?: string; /** a file's: how many, and what it's called */ n?: number; from?: string; /** payments it put down as what settled a bill. With an item, the bill's own, that's all it did */ pays?: Pay[] }
interface Its { id: string; title: string }
const together = (e: Pick<Kept, 'after' | 'before'>) => e.after ?? e.before, many = (e: Kept) => e.did === 'said' && together(e) !== null && !movedIn(e);
/** One about a number of theirs, or what their training plan goes by, which each have their own way back. */
const movedIn = (e: Kept) => numberIn(e) ?? settingsIn(e) ?? goalIn(e) ?? raceIn(e);
/** Where what's found in someone's mail comes from: ours, and the older InFlite's. */
const READ = new Set(['mail', 'gen1-day']);
/** Why this can't be undone, or null when it can. `row` is the item as it is now, and `me` whoever would undo it. */
function stopped(e: Kept, row: Row | undefined, mine: (space: string) => boolean, now: number, me: string): string | null {
  if (!many(e) && !movedIn(e) && (!e.item || e.did === 'said')) return 'There’s nothing to put back.';
  if (e.at < now - KEPT) return 'It was too long ago.';
  if (many(e) || movedIn(e)) return mine(e.space) ? null : 'You can’t change it where it is now.';
  if (cameIn(e.by, e.did)) return 'It came from another service. Remove it instead.';
  if (e.did !== 'made' && !e.before) return 'What was there before wasn’t kept.';
  if (!row) return 'It isn’t here any more.';
  if (!mine(row.space)) return 'You can’t change it where it is now.'; if (e.account !== me && answered(e, row)) return 'It’s their own answer, so only they can change it.';
  if (e.before && !mine((JSON.parse(e.before) as Row).space)) return 'You can’t put it back where it was.';
  // (what a feed let go of isn’t ours to put back: it may well be here from its own address by now, and there’s nowhere to put it. The line says whether it was, as the row forgets once that’s disconnected. What was found in their mail is InFlite’s own reading, which can be wrong, and is nowhere else)
  if (e.did === 'removed' && e.by === 'connector' && row.deleted !== null) { const was = JSON.parse(e.before!) as Row; if (was.readonly && !READ.has(was.source)) return `It came from ${placeOf({ source: was.source, type: was.type, mine: was.owner === me })}, and can’t be put back from here.`; }
  // (removed again after more was done to it: what was there the first time would lose that)
  if (e.did === 'removed') return row.deleted === null ? 'It’s been put back already.' : row.version === e.version || contentOf({ ...JSON.parse(e.before!) as Row, deleted: row.deleted }) === contentOf(row) ? null : 'It’s been put back and removed again since.';
  if (row.deleted !== null) return 'It’s been removed since.';
  // (a source repeating what it was told isn't a change)
  // (nor, to whoever takes back a vote they put to people, is somebody answering it)
  const was = e.after ? JSON.parse(e.after) as Row : null, asked = (r: Row) => contentOf(e.did === 'made' ? unanswered(r) : r); if (row.version !== e.version && !(was && asked(was) === asked(row))) return 'It’s been changed since.';
  // (a price alert is put back by whoever's it is, and only while it's as this left it)
  if (row.type === 'money' && e.before && e.after) { const after = JSON.parse(e.after) as Row, own = (r: Row) => JSON.stringify(alertsOf(r).filter((a) => a.id === me)); if (onlyAlerts(JSON.parse(e.before) as Row, after)) { if (e.account !== me) return 'It’s someone else’s price alert.'; if (own(after) !== own(row)) return 'It’s been changed since.'; } }
  // (what a rule put here from mail is InFlite’s own doing, and can be taken out again, and so is what they've said of it here, as that it's paid: nothing at the source changes)
  if (row.readonly && !(e.did === 'made' && e.by === 'rule') && !(e.did === 'changed' && e.before && !matters(JSON.parse(e.before) as Row, row))) return `It comes from ${placeOf({ source: row.source, type: row.type, mine: row.owner === me })}, and can’t be changed here.`;
  return null;
}
/** What InFlite did, to an app that was given only some of their spaces: why, and how it's said here, can name what's in the others. */
export const CHANGED = 'Changed by InFlite';
const ONLY_YOU = 'Only you can undo that, in InFlite.';
/** What anyone else did, to the same: said again from the thing itself, as the line that's kept may name another space, a plan, or a bill that's in one. */
function bare(e: Kept, row: Row | undefined, actor: Actor): string {
  if (e.by === 'rule') return CHANGED;
  const known = (s: string | null) => { const r = s ? JSON.parse(s) as Row : null; return r && reaches(actor, r.space) ? toItem(r, actor) : null; }, was = known(e.before), now = known(e.after), it = now ?? (row ? toItem(row, actor) : was);
  if (!it) return e.did === 'made' ? 'Added something' : e.did === 'removed' ? 'Removed something' : 'Changed something';
  return e.did === 'made' ? sayMade(it) : e.did === 'removed' ? sayRemoved(was ?? it) : was && now ? sayChanged(was, now, zoneOr(actor.zone), null) : `Changed ${quoted(it)}`;
}
/** Whether something was, or is, in a space whoever's asking wasn't given. */
const elsewhere = (actor: Actor, e: Kept) => actor.spaces !== undefined && !!e.before && e.did !== 'said' && !reaches(actor, (JSON.parse(e.before) as Row).space);
async function shown(db: D1Database, actor: Actor, every: Kept[], now: number): Promise<Shown[]> {
  if (!every.length) return [];
  const rows = await findAll(db, every.flatMap((e) => e.item ? [e.item] : [])), some = actor.spaces !== undefined;
  // (nor is somebody's answer to a vote anything an app hears of)
  const none = isApp(actor) ? every.filter((e) => !answered(e, e.item ? rows.get(e.item) : undefined)) : every;
  // (and a line that's only words isn't one it can have, nor any about what's in one of those now)
  const all = some ? none.filter((e) => { const r = e.item ? rows.get(e.item) : undefined; return e.did !== 'said' && (!r || reaches(actor, r.space)); }) : none;
  const { results } = await db.prepare(`SELECT space FROM members WHERE account = ?1 AND role IN ('owner', 'edit')${within(actor, 'space')}`).bind(actor.account).all<{ space: string }>(), edits = new Set([actor.account, ...results.map((r) => r.space)]);
  return all.map((e) => {
    const row = e.item ? rows.get(e.item) : undefined, why = e.undone ? null : elsewhere(actor, e) ? ONLY_YOU : stopped(e, row, (s) => edits.has(s), now, actor.account);
    return { id: e.id, at: iso(e.at), by: e.by === 'you' && e.account !== actor.account ? 'member' : e.by, who: e.app && e.account === actor.account && !outside(actor) ? `${e.app}, for you` : e.who, ...(e.why && !some ? { why: e.why } : {}), say: some ? bare(e, row, actor) : e.say, ...(e.item ? { item: e.item } : {}), space: spaceFor(actor, e.space), ...(e.plan ? { plan: e.plan } : {}), undo: e.undone ? 'done' : why ? 'cannot' : 'can', ...(why ? { reason: why } : {}) } as Shown;
  });
}
/** What a plan did, oldest first: which have been put back since, and whether any that hasn't can be now. */
export async function standing(c: Pick<Ctx, 'env' | 'now'>, actor: Actor, plan: string): Promise<{ item: string | null; back: boolean; can: boolean }[]> {
  const { results } = await c.env.DB.prepare('SELECT * FROM journal WHERE plan = ?1 AND account = ?2 AND undoes IS NULL ORDER BY at, rowid').bind(plan, actor.account).all<Kept>(), now = new Map((await shown(c.env.DB, actor, results, +c.now)).map((s) => [s.id, s.undo]));
  return results.map((e) => ({ item: e.item, back: e.undone !== null, can: now.get(e.id) === 'can' }));
}
const typeOf = (e: Kept): ItemType | null => { const r = together(e); return r ? (JSON.parse(r) as Row).type : null; };
const readable = (actor: Actor, e: Kept) => { const t = typeOf(e); return actor.scopes === '*' || (t !== null && mayRead(actor, t)); };
export async function history(db: D1Database, actor: Actor, item: string, now: Date, limit = 20): Promise<Shown[]> {
  const { results } = await db.prepare(`SELECT * FROM journal WHERE item = ?1 AND space IN (SELECT value FROM json_each(?2)) ORDER BY at DESC, rowid DESC LIMIT ?3`).bind(item, JSON.stringify(await visible(db, actor)), limit).all<Kept>();
  return shown(db, actor, results, +now);
}
/** With a balance put back to what a statement gave that has itself been taken back, it goes on back to what was before that one. */
async function further(c: Ctx, from: string): Promise<void> {
  const { results } = await c.env.DB.prepare("SELECT b.id FROM journal s JOIN journal b ON b.id = json_extract(s.after, '$.balance.id') WHERE s.space = ?1 AND s.did = 'said' AND s.undone IS NOT NULL AND s.after IS NOT NULL AND b.undone IS NULL AND b.item = (SELECT item FROM journal WHERE id = ?2) ORDER BY b.at DESC, b.rowid DESC").bind(c.actor.account, from).all<{ id: string }>();
  for (const b of results) try { await undo(c, b.id); } catch (e) { if (!(e instanceof Refused) || e.code === 'broken') throw e; }
}
/** Takes back what was made together. Anything that's been changed or shared since was meant to stay. */
async function takeBack(c: Ctx, e: Kept): Promise<{ entry: Shown; item: null; left: string[] }> {
  const db = c.env.DB, type = typeOf(e)!, me = c.actor.account; if (!mayWrite(c.actor, type)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
  const reason = stopped(e, undefined, (s) => s === me, +c.now, me); if (reason) throw new Refused('cannot', reason);
  const { bills: paid = [], balance, source = 'statement', from, pays } = JSON.parse(together(e)!) as Together, left: string[] = [];
  // (being put down for a bill, or let go again, is no change to a payment: it goes with the rest unless something else has been done to it)
  const { results: marks } = await db.prepare("SELECT after, undone FROM journal WHERE space = ?1 AND at >= ?2 AND did = 'said' AND json_extract(after, '$.pays') IS NOT NULL").bind(me, e.at).all<Pick<Kept, 'after' | 'undone'>>(), at: Record<string, number> = {}; for (const m of marks) for (const t of (JSON.parse(m.after!) as Together).pays!) at[t.id] = (at[t.id] ?? 1) + (m.undone ? 2 : 1);
  const where = 'owner = ?1 AND space = ?1 AND type = ?2 AND source = ?4 AND created = ?3 AND (version = 1 OR version = (SELECT m.value FROM json_each(?5) m WHERE m.key = items.id))', binds = [me, type, e.at, source, JSON.stringify(at)];
  const r = source === 'inflite' ? await intoBin(c, where, binds) : { ...await sweep(db, { where, binds, keep: false, now: +c.now }), note: '' };
  // (and what those payments settled is owed again, and the balance as it was, in the same tap: each by its own entry, as if it had been undone by itself)
  if (pays?.length) await letGo(c, pays); const put = async ({ id, title }: Its) => { try { await undo(c, id); return 1; } catch (x) { if (!(x instanceof Refused) || x.code === 'broken') throw x; if (x.code !== 'already_done') left.push(title); return 0; } };
  let bills = 0; for (const b of paid) bills += await put(b); const held = balance ? await put(balance) : 0; if (held) await further(c, balance!.id); const back = [...(held ? ['the balance'] : []), ...(bills ? [count(bills, 'bill')] : [])];
  const names = left.map((t) => `“${t}”`), was = `${listOf(back)} back as ${held + bills === 1 ? 'it was' : 'they were'}`, say = source !== 'statement' ? await stays(c, e, type, source, `Took back ${counted(type, r.count)}${from ? ` from “${from}”` : ''}${r.note}`, left) : `${r.count || !back.length ? `Took back ${r.count ? count(r.count, 'payment') : 'what was'} read from a statement${back.length ? `, and put ${was}` : ''}` : `Put ${was} before a statement was read`}${left.length ? `. ${listOf(names)} ${left.length === 1 ? 'has been changed since, so it stays as it is' : 'have been changed since, so they stay as they are'}` : ''}`;
  await db.batch([db.prepare('UPDATE journal SET undone = ?2 WHERE id = ?1').bind(e.id, +c.now), ...journalled(db, [{ ...said(c, me, say, 'you', c.actor.name), undoes: e.id }])]);
  c.touch(me, 'items', r.seqs.get(me)); const [entry] = await shown(db, c.actor, [{ ...e, undone: +c.now }], +c.now); return { entry: entry!, item: null, left };
}
/** Takes every mark of one yes off again: the payments stay, and are down for nothing. */
async function takeOff(c: Ctx, e: Kept): Promise<{ entry: Shown; item: null; left: string[] }> {
  const db = c.env.DB, edits = await canEdit(db, c.actor, e.space), reason = stopped(e, undefined, () => edits, +c.now, c.actor.account); if (!mayWrite(c.actor, 'money')) throw new Refused('not_allowed', 'That key isn’t allowed to do this.'); if (reason) throw new Refused('cannot', reason);
  const done = db.prepare('UPDATE journal SET undone = ?2 WHERE id = ?1').bind(e.id, +c.now), { count: n, left } = await letGo(c, (JSON.parse(e.after!) as Together).pays ?? []);
  // (they've gone, or been let go of, some other way: nothing's said to have been done)
  if (!n && !left.length) { await done.run(); throw new Refused('already_done', 'Those payments aren’t down for that bill any more.'); }
  const say = `Took ${count(n, 'earlier payment')} off a bill again${left.length ? `. ${listOf(left.map((t) => `“${t}”`))} ${left.length === 1 ? 'has been put down for something else since, so it stays as it is' : 'have been put down for something else since, so they stay as they are'}` : ''}`;
  await db.batch([done, ...journalled(db, [{ ...said(c, e.space, say, byOf(c.actor), c.actor.name), item: e.item, undoes: e.id }])]);
  const [entry] = await shown(db, c.actor, [{ ...e, undone: +c.now }], +c.now); return { entry: entry!, item: null, left };
}
/** What came from the older InFlite goes in the Bin, as anything else that's removed: a file can be read again, and a move doesn't bring twice what's been removed here. */
async function intoBin(c: Ctx, where: string, binds: unknown[]): Promise<{ count: number; seqs: Map<string, number>; note: string }> {
  const db = c.env.DB, { results: rows } = await db.prepare(`SELECT * FROM items WHERE ${where} AND deleted IS NULL`).bind(...binds).all<Row>(); if (!rows.length) return { count: 0, seqs: new Map(), note: '' };
  // (somewhere that isn't saved here is nowhere to be told of, until it's put back)
  const told = await db.prepare("SELECT count(DISTINCT k.value) AS n FROM weather_choices w, json_each(json_array(json_extract(w.data, '$.rain'), json_extract(w.data, '$.warn'))) l, json_each(l.value) k WHERE w.account = ?1 AND k.value IN (SELECT value FROM json_each(?2))").bind(c.actor.account, JSON.stringify(rows.map((r) => r.id))).first<number>('n') ?? 0;
  try { const seqs = await commit(db, rows.map((r) => ({ was: r, now: { ...r, version: r.version + 1, updated: +c.now, deleted: +c.now, gone: null, because: null } }))), one = rows.length === 1; return { count: rows.length, seqs, note: `. ${one ? 'It’s' : 'They’re'} in the Bin for 30 days${told ? `, and InFlite won’t tell you about the weather ${one ? 'there' : told === 1 ? 'at one of them' : `at ${told} of them`} until you put ${one || told === 1 ? 'it' : 'them'} back` : ''}` }; }
  catch (e) { throw e instanceof Stale ? new Refused('busy') : e; }
}
const counted = (type: ItemType, n: number) => type === 'person' ? count(n, 'person', 'people') : count(n, type);
/** What's still here of what's been taken back, and why. The first few are named, for whoever undid it. */
async function stays(c: Ctx, e: Kept, type: ItemType, source: string, say: string, left: string[]): Promise<string> {
  const { results } = await c.env.DB.prepare("SELECT title FROM items WHERE owner = ?1 AND source = ?4 AND type = ?2 AND created = ?3 AND deleted IS NULL ORDER BY title").bind(c.actor.account, type, e.at, source).all<{ title: string }>(), n = results.length;
  left.push(...results.slice(0, 5).map((x) => x.title)); return n ? `${say}. ${n === 1 ? 'One has been changed or shared since, so it stays as it is' : `${n.toLocaleString('en-GB')} have been changed or shared since, so they stay as they are`}` : say;
}
/* ---- from a file ---- */
/** One reading of a file, over however many calls it comes in. It has one line of history, begun with the first of it, and everything it gives is as old as that line: that's how it's all found again. */
export interface Reading { id: string; at: number; /** how many so far */ n: number; begun: boolean }
export async function reading(c: Ctx, batch: string): Promise<Reading> {
  const id = `jrn_${batch}`, e = await c.env.DB.prepare('SELECT at, before, undone FROM journal WHERE id = ?1 AND account = ?2').bind(id, c.actor.account).first<Pick<Kept, 'at' | 'before' | 'undone'>>();
  return { id, at: e?.at ?? +c.now, n: e?.before && !e.undone ? (JSON.parse(e.before) as Together).n ?? 0 : 0, begun: !!e };
}
/** Goes in with what was just made, so that the line always says how much has come. (Taken back while it was still coming in, it can be again.) */
export function broughtIn(c: Ctx, r: Reading, made: Row[]): D1PreparedStatement[] {
  const { type, chip } = made[0]!, n = r.n + made.length, from = chip ?? 'a file', say = `Added ${counted(type, n)} from “${from}”`, before = JSON.stringify({ type, source: 'file', n, from } satisfies Together);
  return r.begun ? [c.env.DB.prepare('UPDATE journal SET say = ?2, before = ?3, undone = NULL WHERE id = ?1').bind(r.id, say, before)] : journalled(c.env.DB, [{ ...said(c, c.actor.account, say, 'you', c.actor.name), id: r.id, at: r.at, before }]);
}
/** Undoes one entry. Throws `cannot`, with the reason, if it can't be done. */
export async function undo(c: Ctx, id: string, why: Why = {}): Promise<{ entry: Shown; item: Item | null; left?: string[] }> {
  const db = c.env.DB, e = await db.prepare('SELECT * FROM journal WHERE id = ?1').bind(id).first<Kept>();
  if (!e || !(await visible(db, c.actor)).includes(e.space) || !readable(c.actor, e)) throw new Refused('not_found');
  if (isApp(c.actor) && answered(e, e.item ? (await findAll(db, [e.item])).get(e.item) : undefined)) throw new Refused('not_found');
  if (e.undone) throw new Refused('already_done', 'That’s been undone already.');
  // (what was done together, or moved from one space to another, can be of things an app wasn't given)
  if (c.actor.spaces !== undefined && (many(e) || movedIn(e) || elsewhere(c.actor, e))) throw new Refused('not_allowed', ONLY_YOU);
  if (many(e)) return e.item ? takeOff(c, e) : takeBack(c, e);
  if (movedIn(e)) { const reason = stopped(e, undefined, (s) => s === c.actor.account, +c.now, c.actor.account); if (reason) throw new Refused('cannot', reason); await (numberIn(e) ? numberBack : settingsIn(e) ? settingsBack : goalIn(e) ? goalBack : raceBack)(c, e); const [entry] = await shown(db, c.actor, [{ ...e, undone: +c.now }], +c.now); return { entry: entry!, item: null }; }
  const row = e.item ? (await findAll(db, [e.item])).get(e.item) : undefined, edits = new Map<string, boolean>(); if (row && !reaches(c.actor, row.space)) throw new Refused('not_found'); if (row && !mayWrite(c.actor, row.type)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
  for (const s of new Set([row?.space, e.before ? (JSON.parse(e.before) as Row).space : undefined])) if (s) edits.set(s, await canEdit(db, c.actor, s));
  const reason = stopped(e, row, (s) => edits.get(s) ?? false, +c.now, c.actor.account); if (reason) throw new Refused('cannot', reason);
  const before = e.before ? JSON.parse(e.before) as Row : null, now = row!;
  // (whoever has it now keeps it: whose it is may have passed on since)
  let done;
  if (e.did === 'made') done = await unmade(c, now, why, e.id);
  else if (e.did === 'removed') done = await putBack(c, { ...before!, owner: now.owner, space: now.space }, now, e.id);
  else if (before!.deleted !== null) done = await (isFolder(now) ? removeAll : erase)(c, now, why, e.id);
  else done = await write(c, now, { ...before!, owner: now.owner, source: now.source, ref: now.ref, mark: now.mark, chip: now.chip, readonly: now.readonly, created: now.created }, why, `Put ${quoted(toItem({ ...before!, source: now.source }, c.actor))} back as it was`, e.id);
  await db.prepare('UPDATE journal SET undone = ?2 WHERE id = ?1').bind(e.id, +c.now).run();
  const [entry] = await shown(db, c.actor, [{ ...e, undone: +c.now }], +c.now);
  return { entry: entry!, item: done.row.deleted === null ? done.item : null };
}
/** An entry about no one item: "Google Calendar added 212 things". */
export const said = (c: Ctx, space: string, say: string, by: Entry['by'], who: string): Entry => ({ id: `jrn_${crypto.randomUUID().replaceAll('-', '')}`, at: +c.now, account: c.actor.account, space, item: null, by, who, why: null, say, did: 'said', before: null, after: null, version: null, plan: null, undoes: null });

const LATELY = 2 * 864e5, LINES = 60, clipped = (s: string) => s.slice(0, 200);
/** What their plan changed for a day that's further off than tomorrow has no line of its own, only one for all of them: "Your plan changed: …". These are the sessions each of those is about, as they are now: written in the same breath, so at the same moment. */
async function plannedAt(c: Ctx, all: Kept[]): Promise<Map<string, Row[]>> {
  const lines = all.filter((e) => !e.item && e.by === 'rule' && e.account === c.actor.account && !movedIn(e) && !many(e)), out = new Map<string, Row[]>(); if (!lines.length || !mayRead(c.actor, 'activity')) return out;
  const { results } = await c.env.DB.prepare("SELECT i.* FROM items i WHERE i.space = ?1 AND i.type = 'activity' AND i.updated IN (SELECT value FROM json_each(?2)) AND (i.starts IS NOT NULL OR i.all_day IS NOT NULL) AND (i.id LIKE 'itm_fit-%' OR EXISTS (SELECT 1 FROM fit_sessions f WHERE f.id = i.id AND f.by = 'plan')) ORDER BY coalesce(i.all_day, date(i.starts / 1000, 'unixepoch')), i.id LIMIT 200").bind(c.actor.account, JSON.stringify([...new Set(lines.map((e) => e.at))])).all<Row>();
  for (const e of lines) { const its = results.filter((r) => r.updated === e.at && !all.some((x) => x.item === r.id && x.at === e.at)); if (its.length) out.set(e.id, its); } return out;
}
export const journal: Pick<Core, 'journal.list' | 'journal.undo' | 'journal.say' | 'changes.list'> = {
  /** What's new, to somebody who's been away. The lines that are kept name whatever they like, so a thing is told of only if it could be read itself, as it is now, and is always said again from that. */
  async 'changes.list'(c) {
    const db = c.env.DB, a = c.actor, zone = zoneOr(a.zone), now = +c.now, { since: said } = c.query, since = Math.max(now - KEPT, said === undefined ? now - LATELY : said.length > 10 ? ms(said) : startOf(zone, said)), spaces = await visible(db, a);
    const { results } = await db.prepare(`SELECT * FROM journal WHERE space IN (SELECT value FROM json_each(?1)) AND at >= ?2 AND undone IS NULL AND undoes IS NULL AND (item IS NULL OR 1${unsaid(a, 'journal.item')}) ORDER BY at DESC, rowid DESC LIMIT 1000`).bind(JSON.stringify(spaces), since).all<Kept>(), rows = await findAll(db, results.flatMap((e) => e.item ?? [])), byPlan = await plannedAt(c, results), had = new Map<string, Answer['changes'][number]>();
    for (const e of results) {
      const r = e.item ? rows.get(e.item) : undefined, by = e.by === 'you' && e.account !== a.account ? 'member' : e.by, line = { at: iso(e.at), by, ...(e.account !== a.account ? { who: e.who } : {}) };
      // (with nothing it's about, only their own numbers and what their plan goes by are anything to tell)
      for (const r of byPlan.get(e.id) ?? []) if (!had.has(r.id) && mayHave(a, r) && spaces.includes(r.space)) had.set(r.id, { ...line, say: r.deleted === null ? `Your plan has “${clipped(r.title)}” on ${dateName(r.all_day ?? dayAt(zone, r.starts!), dayAt(zone, now))} now` : `Your plan took out “${clipped(r.title)}”`, item: r.id, type: r.type, title: r.title, ...(r.deleted !== null ? { gone: true as const } : {}) });
      if (!e.item) { if (movedIn(e) && e.account === a.account && mayRead(a, 'activity')) had.set(e.id, { ...line, say: e.say }); continue; }
      if (!r || r.sealed || r.type === 'message' || !mayHave(a, r) || !spaces.includes(r.space) || elsewhere(a, e) || answered(e, r)) continue;
      const seen = had.get(r.id); if (seen) { seen.times = (seen.times ?? 1) + 1; continue; } had.set(r.id, { ...line, say: bare(e, r, a), item: r.id, type: r.type, title: r.title, ...(r.deleted !== null ? { gone: true as const } : {}) });
    }
    const all = [...had.values()]; return { since: iso(since), changes: all.slice(0, LINES), more: Math.max(0, all.length - LINES) };
  },
  /** Something another service did, that there's no item for: only the front door says so. */
  async 'journal.say'(c) { await c.env.DB.batch(journalled(c.env.DB, c.body.entries.map((e) => said(c, e.space, e.say, 'you', c.actor.name)))); for (const e of c.body.entries) c.touch(e.space, 'items'); return { ok: true }; },
  async 'journal.list'(c) {
    const { item, space, cursor, limit } = c.query, db = c.env.DB, at = readCursor(cursor);
    const { results } = await db.prepare(`SELECT *, rowid AS n FROM journal WHERE space IN (SELECT value FROM json_each(?1)) AND (?2 IS NULL OR item = ?2) AND (?3 IS NULL OR at < ?3 OR (at = ?3 AND rowid < ?4)) ORDER BY at DESC, rowid DESC LIMIT ?5`)
      .bind(JSON.stringify(await visible(db, c.actor, space)), item ?? null, at?.[0] ?? null, at?.[1] ?? null, limit + 1).all<Kept & { n: number }>();
    const page = results.slice(0, limit), last = page.at(-1);
    return { entries: await shown(db, c.actor, page, +c.now), next: results.length > limit && last ? cursorOf(last.at, last.n) : null };
  },
  async 'journal.undo'(c) { return undo(c, c.params.id); },
};
