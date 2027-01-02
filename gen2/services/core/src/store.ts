// The one way anything is written. A write is the row as it was and as it will be; `commit` puts any number of them in one
// batch with their place in the space's history, their links, their words, the journal and what a connector must be told,
// so all of it happens or none does. If a row has moved on since it was read, or would belong to someone who isn't in its
// space, none does.
import { Instant, Refused, data as shapes, prefixOf, type Actor, type Item, type ItemData, type ItemPatch, type ItemType, type NewItem as SendItem, whyFixed, may } from '@inflite/contract';
import { iso, isoOr, ms, newId, spaceFor, spaceOf, together } from '@inflite/server';
import { keptBack } from './asked.ts';
import { broke, type Ctx } from './env.ts';
import { STRAVA, alone, outside } from './fitness/alone.ts';
import { follow } from './fitness/arrive.ts';
import { notATwin } from './fitness/home.ts';
import { fits, removeAll } from './folders.ts';
import { crossed, partsHere, sealedAway } from './homes.ts';
import { safeHtml } from './html.ts';
import { forgotten, readInside, wordsInside } from './inside.ts';
import { alertsOf, keepAlerts, onlyOwn } from './own-alerts.ts';
import { canEdit, mayHave, mayWrite, visible } from './spaces.ts';
import { swapped, taken } from './stored.ts';
import { tidied } from './views/pool.ts';
import { hasVote, isApp, settledOn, tally } from './votes.ts';
import { addDays, dayAt, nextDay, timeAt, instantOn, zoneOr } from './views/when.ts';
import { quoted, sayChanged, sayMade, sayRemoved, wordsOf } from './words.ts';
export { brief, whenOf } from './words.ts';
export { visible, canEdit, mayRead, mayWrite, mayHave, typesFor } from './spaces.ts';

/** An item as it's kept. `links` and `data` are JSON. */
export interface Row {
  id: string; type: ItemType; title: string; space: string; owner: string; source: string; ref: string | null; sealed: number; readonly: number;
  starts: number | null; ends: number | null; all_day: string | null; all_day_until: string | null; repeats: number;
  links: string; data: string; because: string | null; mark: string | null; /** where at the source it came from: "Home calendar" */ chip: string | null;
  version: number; seq: number; created: number; updated: number; deleted: number | null; gone: number | null;
}
export type By = 'you' | 'member' | 'rule' | 'ask' | 'connector' | 'token';
/** Why something changed. A person's own change needs none of it. */
export interface Why { title?: string; text?: string; by?: By; who?: string; say?: string; plan?: string; /** the app that asked for it, by its name, which only the person whose app it is ever sees */ app?: string; /** one of several things done together, whose title may say what the others are: in a shared space it's told by its own words */ among?: true }
export interface Extra extends Why { /** made by InFlite itself, so it may name a stored file */ file?: boolean; /** goes in with it, or neither does */ also?: D1PreparedStatement[]; /** it has to be a new one: an id something already has is refused, not answered with what has it */ fresh?: boolean; /** several made as one thing: the history tells only of the first */ one?: boolean; source?: string; ref?: string; chip?: string; links?: string[] }
type Told = NonNullable<Item['because']> & { who?: string; /** the version it explains: a later one can't be undone by it */ v: number; /** it was `who`'s own until then, and only they can have it back as it was */ own?: true };

/** Something a service brought: there's nothing here to put back, so it's removed, not undone. An item and the journal both ask this. */
export const cameIn = (by: By, did: Entry['did']) => by === 'connector' && did === 'made';

/* ---- reading ---- */
export const dataOf = <T extends ItemType = ItemType>(r: Pick<Row, 'data'>) => JSON.parse(r.data) as ItemData[T];
export const linksOf = (r: Pick<Row, 'links'>) => JSON.parse(r.links) as string[];
/** A ride InFlite put there itself, by a plan or as one they usually do: its notes are why it did. */
export const itsOwn = (r: Pick<Row, 'id' | 'type'>) => r.type === 'activity' && /^itm_(fit|usual)-/.test(r.id);
/** All that a rule may be heard to say by an app that was given only some of their spaces: these name nobody and nothing. Any other may (a birthday's says whose), so a new one isn't told until it's put here. */
const NAMELESS = /^(?:(?:Moved from|Set off at) \d\d:\d\d|From your mail|A ride you usually do|Added by your plan)$/;
/** What changed something, to the same: what InFlite says of it is no more than what it did, and a plan is called nothing, as the rest can name what's in the others. */
function held(b: NonNullable<Item['because']>): NonNullable<Item['because']> {
  if (b.by === 'member') return b; const { text: _, other: __, ...rest } = b; return { ...rest, title: b.by === 'ask' ? 'Ask changed this' : b.by === 'token' ? 'One of your apps changed this' : b.by === 'rule' && NAMELESS.test(b.title) ? b.title : 'InFlite changed this' };
}
/** What it holds, to the same: not InFlite's reasons, nor who someone is here or which other records are theirs, as they may only be in the others. */
function heldBack(r: Row, d: ItemData[ItemType], actor: Actor): ItemData[ItemType] {
  if (itsOwn(r)) { const { notes: _, ...rest } = d as ItemData['activity']; return rest; }
  if (r.type === 'person') { const { account, same: _, ...rest } = d as ItemData['person']; return account === actor.account ? { ...rest, account } : rest; } return d;
}
export function toItem(r: Row, actor: Actor): Item {
  let because: Item['because'];
  if (r.because) { const { who, v, own, ...b } = JSON.parse(r.because) as Told; if (b.by !== 'member' || who !== actor.account) because = { ...b, undo: b.undo && v === r.version && !(own && who !== actor.account) && !cameIn(b.by, v === 1 ? 'made' : 'changed'), ...(who && who !== actor.account && b.by !== 'member' ? { other: true } : {}) }; }
  const some = actor.spaces !== undefined, data = r.type === 'money' ? onlyOwn(dataOf(r), actor.account) : dataOf(r); if (some && because) because = held(because);
  // (nor is an app ever told who said yes to a time, nor that somebody has)
  const votes = isApp(actor) && hasVote(r); if (votes) because = undefined;
  // (its id at the source may name an account or somebody's address there, so it's only for whoever brought it)
  return {
    id: r.id, type: r.type, title: r.title, space: spaceFor(actor, r.space), owner: r.owner, source: r.source, ...(r.ref === null || r.owner !== actor.account ? {} : { ref: r.ref }), sealed: !!r.sealed, ...(r.readonly ? { readonly: true } : {}),
    ...(r.starts === null ? {} : { starts: iso(r.starts) }), ...(r.ends === null ? {} : { ends: iso(r.ends) }), ...(r.all_day === null ? {} : { allDay: r.all_day }), ...(r.all_day_until === null ? {} : { allDayUntil: r.all_day_until }),
    links: linksOf(r), data: votes ? tally(data as ItemData['event'], actor.account) : some ? heldBack(r, data, actor) : data, ...(because ? { because } : {}), version: r.version, created: iso(r.created), updated: iso(r.updated), ...(r.deleted === null ? {} : { deleted: isoOr(r.deleted) }),
  } as Item;
}
const ITEM_GONE = 'That isn’t here any more.', onlyTheirs = async (db: D1Database, id: string) => !!await db.prepare(`SELECT ${alone('?1')} AS n`).bind(id).first<number>('n');
/** One item this person may see. Someone else's, a removed one and one that never was all read the same. */
export async function find(db: D1Database, actor: Actor, id: string, o: { gone?: boolean; /** it's only to be ticked or put off: see `ticksOnly` */ ticks?: boolean } = {}): Promise<Row> {
  const r = await db.prepare('SELECT * FROM items WHERE id = ?1').bind(id).first<Row>();
  if (!r || (r.deleted !== null && !o.gone) || !(mayHave(actor, r) || o.ticks && r.type === 'task') || !(await visible(db, actor)).includes(r.space)) throw new Refused('not_found', ITEM_GONE);
  if (r.type === 'activity' && outside(actor) && await onlyTheirs(db, id)) throw new Refused('not_found', ITEM_GONE);
  return r;
}
export async function findAll(db: D1Database, ids: string[]): Promise<Map<string, Row>> {
  if (!ids.length) return new Map();
  const { results } = await db.prepare('SELECT * FROM items WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify([...new Set(ids)])).all<Row>(); return new Map(results.map((r) => [r.id, r]));
}

/* ---- checking ---- */
const NOTHING: ItemData = { person: { kind: 'person', emails: [], phones: [] }, event: {}, task: {}, place: { lat: 0, lon: 0, saved: false }, document: { kind: 'note' }, message: { kind: 'mail', thread: '' }, activity: { sport: 'other', planned: false }, money: { kind: 'bill', amount: 0, currency: 'GBP' }, trip: { parts: [] } };
/** What's left of a removed item: enough to say it's gone, and nothing it said. */
export const emptied = (type: ItemType) => ({ title: '', links: '[]', data: JSON.stringify(NOTHING[type]) });
const clean = (s: string) => s.replace(/\p{Surrogate}/gu, '').replaceAll('\0', ''), BIGGEST = 1_250_000;
export const bytes = (s: string) => new TextEncoder().encode(s).length;
/** Checks an item says something sensible, and puts it in the one shape it's kept in. */
export function settled(r: Row): Row {
  const parsed = shapes[r.type].safeParse(JSON.parse(r.data));
  if (!parsed.success) { const i = parsed.error.issues[0]!; throw new Refused('bad_request', 'Part of that isn’t right.', { field: ['data', ...i.path].join('.') }); }
  const d = parsed.data as Record<string, unknown>, title = clean(r.title).trim(), n: Row = { ...r, title, sealed: 0, repeats: d.repeat ? 1 : 0 };
  if (r.type === 'document') {
    const doc = d as ItemData['document'];
    if (doc.sealed !== undefined) {
      if (doc.kind !== 'note' && doc.kind !== 'list') throw new Refused('cannot', 'Only notes and lists can be sealed.');
      if (doc.body !== undefined || doc.checks !== undefined) throw new Refused('bad_request', 'A sealed note can’t hold readable text.', { field: 'data.body' });
      if (r.space.startsWith('spc_')) throw new Refused('cannot', 'A sealed note can’t be shared: only your own devices can open it.');
      n.sealed = 1; n.title = doc.kind === 'list' ? 'Sealed list' : 'Sealed note';
    } else if (doc.body !== undefined) doc.body = safeHtml(doc.body);
  } else if (!title) throw new Refused('bad_request', 'Give it a name.', { field: 'title' });
  if (n.starts !== null) { n.all_day = n.all_day_until = null; if (n.ends !== null && n.ends < n.starts) throw new Refused('bad_request', 'It ends before it starts.', { field: 'ends' }); }
  else { n.ends = null; if (n.all_day === null) n.all_day_until = null; else if (n.all_day_until !== null) { if (n.all_day_until < n.all_day) throw new Refused('bad_request', 'It ends before it starts.', { field: 'allDayUntil' }); if (n.all_day_until === n.all_day) n.all_day_until = null; } }
  if (r.type === 'event') {
    const e = d as ItemData['event']; if (n.starts === null && n.all_day === null && !e.poll) throw new Refused('bad_request', 'An event needs a day or a time.', { field: 'starts' });
    if (e.zone && zoneOr(e.zone) !== e.zone) throw new Refused('bad_request', 'That time zone isn’t known here.', { field: 'data.zone' });
  }
  // (a sum that isn't a number would be kept as nothing, and no change to it taken again)
  if (r.type === 'money') { const t = tidied(d); if (![t.units ?? 0, t.each ?? 0].every(Number.isFinite)) throw new Refused('bad_request', 'Those buys and sales come to more than InFlite can count. Check how many there were.', { field: 'data.trades' }); Object.assign(d, t); }
  n.data = JSON.stringify(d); if (bytes(n.data) > BIGGEST) throw new Refused('too_big', 'That’s too long to keep in one piece.');
  n.links = JSON.stringify([...new Set(linksOf(r))].filter((x) => x !== r.id));
  return n;
}
/** The content two versions share or don't: everything a person would see as the thing itself. (Someone's own price alert is beside it, and not part of it.) */
export const contentOf = (r: Row) => JSON.stringify([r.type, r.title, r.space, r.sealed, r.starts, r.ends, r.all_day, r.all_day_until, sorted(JSON.parse(r.links)), sorted(r.type === 'money' ? onlyOwn(dataOf(r), '') : JSON.parse(r.data)), r.deleted === null]);
export const sameAlerts = (a: Row, b: Row) => JSON.stringify(sorted(alertsOf(a))) === JSON.stringify(sorted(alertsOf(b)));
/** Whether all that's different is an alert, which is told as that and no more: nothing of its figure, or whose it is. */
export const onlyAlerts = (was: Row, now: Row) => contentOf(was) === contentOf(now) && !sameAlerts(was, now);
export const ALERT_SAID = 'Changed a price alert';
export function sorted(v: unknown): unknown { return Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, sorted(x)])) : v; }

/** A time is kept as the instant it is, so one at the very edge of the calendar would come back in a year the contract has no way to write, and nothing that lists it could be read. */
function readable(was: Row | null, now: Row): void {
  const DAY = 864e5, time = (t: number | null) => t === null || /* (on anybody's clocks) */ [t - DAY, t + DAY].every((x) => Instant.safeParse(iso(x)).success), wrong = (field: string): never => { throw new Refused('bad_request', 'That’s too far off to keep. Choose another day.', { field }); };
  if (now.starts !== was?.starts && !time(now.starts)) wrong('starts'); if (now.ends !== was?.ends && !time(now.ends)) wrong('ends');
  // (one of a vote's is only words until it's settled, and is when it happens from then on)
  const votes = (r: Row | null) => r?.type === 'event' ? dataOf<'event'>(r).poll?.options.flatMap((o) => o.ends ? [o.starts, o.ends] : [o.starts]) ?? [] : [], had = votes(was); if (votes(now).some((t) => !had.includes(t) && !time(ms(t)))) wrong('data.poll');
}
/** What a person or an app writes of what they hold has to be able to be so. (What's here already, or comes from where it's kept, is left as it is.) */
export function sensible(c: Ctx, was: Row | null, now: Row): Row {
  readable(was, now); if (now.type !== 'money') return now; const d = dataOf<'money'>(now), b = was?.type === 'money' ? dataOf<'money'>(was) : null;
  if (d.units !== undefined && d.units < 0 && d.units !== b?.units) throw new Refused('bad_request', 'There can’t be fewer than none.', { field: 'data.units' });
  // (a day's grace: it's tomorrow already somewhere)
  const last = addDays(dayAt('Europe/London', +c.now), 1), had = new Set((b?.trades ?? []).map((t) => `${t.id} ${t.on}`)), ahead = d.since && d.since > last && d.since !== b?.since ? 'since' : d.trades?.some((t) => t.on > last && !had.has(`${t.id} ${t.on}`)) ? 'trades' : null;
  if (ahead) throw new Refused('bad_request', 'That day hasn’t come yet.', { field: `data.${ahead}` }); return now;
}

/* ---- writing ---- */
export interface Entry { id: string; at: number; account: string; space: string; item: string | null; by: By; who: string; why: string | null; say: string; did: 'made' | 'changed' | 'removed' | 'said'; before: string | null; after: string | null; version: number | null; plan: string | null; undoes: string | null; app?: string | null }
export interface Write {
  was: Row | null; now: Row; entry?: Entry;
  /** tell the source: `now.source`'s connector has this to do */
  push?: boolean;
}
export class Stale extends Error {}
/** Sources that are InFlite's own, with nobody to tell: made here, found in mail, read from a statement or a file. */
const HERE = new Set(['inflite', 'mail', 'statement', 'file']);
const PART = 900_000;
function* parts(all: { json: string }[]) { let lot: string[] = [], size = 0; for (const { json } of all) { const n = bytes(json); if (lot.length && (size + n > PART || lot.length >= 250)) { yield `[${lot.join()}]`; lot = []; size = 0; } lot.push(json); size += n; } if (lot.length) yield `[${lot.join()}]`; }
/** Items an item's `data` names, so that a list can find its tasks and a folder its files. */
export function namedIn(type: ItemType, data: unknown): string[] {
  const d = data as Record<string, unknown>, one = (k: string) => typeof d[k] === 'string' ? [d[k]] : [];
  const all = type === 'event' ? [...(d.people as string[] | undefined ?? []), ...one('series')] : type === 'task' ? [...one('list'), ...one('from')] : type === 'document' ? one('folder') : type === 'activity' ? one('route') : type === 'money' ? one('from') : type === 'trip' ? [...one('packing'), ...(d.parts as { ticket?: string }[]).flatMap((p) => p.ticket ? [p.ticket] : [])] : [];
  return all;
}
const COLS = ['id', 'type', 'title', 'space', 'owner', 'source', 'ref', 'sealed', 'readonly', 'starts', 'ends', 'all_day', 'all_day_until', 'repeats', 'links', 'data', 'because', 'mark', 'chip', 'version', 'seq', 'created', 'updated', 'deleted', 'gone'] as const;
const JCOLS = ['id', 'at', 'account', 'space', 'item', 'by', 'who', 'why', 'say', 'did', 'before', 'after', 'version', 'plan', 'undoes', 'app'] as const;
const nest = (o: Record<string, unknown>, raw: Record<string, string | null>) => `{${[...Object.entries(o).filter(([k]) => !(k in raw)).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v ?? null)}`), ...Object.entries(raw).map(([k, v]) => `${JSON.stringify(k)}:${v ?? 'null'}`)].join()}}`;
const DUE = 'json_extract(w.value, ';
const atOnce = async (db: D1Database, all: D1PreparedStatement[]) => { try { return await together(db, all); } catch (e) { if (/CHECK constraint failed: stale|UNIQUE constraint failed: (items|came)\./.test(String((e as Error).message))) throw new Stale(); throw e; } };
/** Makes every write in one go, and gives each row its seq. `also` runs in the same batch, after them, and may guard it as this does. */
export async function commit(db: D1Database, writes: Write[], also: D1PreparedStatement[] = []): Promise<Map<string, number>> {
  if (!writes.length) { if (also.length) await atOnce(db, [...also, db.prepare('DELETE FROM guard')]); return new Map(); }
  // each space's history moves on by as many places as it has news, all at once, and each write counts back from the end
  const count = new Map<string, number>(), place = (space: string) => { const n = (count.get(space) ?? 0) + 1; count.set(space, n); return n; };
  const left: { space: string; item: string; nth: number }[] = [], nth = writes.map(({ was, now }) => { if (was && was.space !== now.space) left.push({ space: was.space, item: was.id, nth: place(was.space) }); return place(now.space); });
  const all: D1PreparedStatement[] = [], run = (sql: string, ...v: unknown[]) => { all.push(db.prepare(sql).bind(...v)); };
  // (and nothing new goes to a source it moved from a moment ago)
  run('INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM json_each(?1) w LEFT JOIN items i ON i.id = json_extract(w.value, \'$[0]\') WHERE coalesce(i.version, 0) <> json_extract(w.value, \'$[1]\') OR i.owner <> json_extract(w.value, \'$[2]\') OR NOT EXISTS (SELECT 1 FROM members m WHERE m.space = json_extract(w.value, \'$[3]\') AND m.account = json_extract(w.value, \'$[4]\') UNION ALL SELECT 1 WHERE json_extract(w.value, \'$[3]\') IS NULL) OR ' + crossed('$[4]', '$[5]') + ')', JSON.stringify(writes.map((w) => [w.now.id, w.was?.version ?? 0, w.was?.owner ?? null, w.now.deleted === null && isShared(w.now.space) ? w.now.space : null, w.now.owner, w.now.deleted === null && !w.now.readonly ? w.now.source : null])));
  run('INSERT INTO spaces_seq (space, seq) SELECT json_extract(w.value, \'$[0]\'), json_extract(w.value, \'$[1]\') FROM json_each(?1) w WHERE true ON CONFLICT (space) DO UPDATE SET seq = seq + excluded.seq RETURNING space, seq', JSON.stringify([...count]));
  const rows = writes.map(({ now: r }, i) => ({ json: nest({ ...r, back: count.get(r.space)! - nth[i]! }, { links: r.links, data: r.data, because: r.because }) }));
  const cols = COLS.map((c) => c === 'seq' ? `(SELECT s.seq FROM spaces_seq s WHERE s.space = ${DUE}'$.space')) - ${DUE}'$.back')` : `${DUE}'$.${c}')`).join(', ');
  for (const part of parts(rows)) run(`INSERT INTO items (${COLS.join(', ')}) SELECT ${cols} FROM json_each(?1) w WHERE true ON CONFLICT (id) DO UPDATE SET ${COLS.filter((c) => c !== 'id' && c !== 'created').map((c) => `${c} = excluded.${c}`).join(', ')}`, part);
  all.push(...keptBack(db, writes));
  if (left.length) run(`INSERT INTO moved (space, item, seq) SELECT ${DUE}'$[0]'), ${DUE}'$[1]'), s.seq - ${DUE}'$[2]') FROM json_each(?1) w JOIN spaces_seq s ON s.space = ${DUE}'$[0]') WHERE true ON CONFLICT (space, item) DO UPDATE SET seq = excluded.seq`, JSON.stringify(left.map((l) => [l.space, l.item, count.get(l.space)! - l.nth])));
  const names = (r: Row) => r.deleted === null ? [...new Set([...linksOf(r), ...namedIn(r.type, JSON.parse(r.data))])] : [], tied = writes.filter(({ was, now }) => (was ? names(was).join() : '') !== names(now).join());
  if (tied.length) {
    run('DELETE FROM links WHERE item IN (SELECT value FROM json_each(?1))', JSON.stringify(tied.map((w) => w.now.id)));
    for (const part of parts(tied.map(({ now }) => ({ json: JSON.stringify([now.id, names(now)]) })))) run(`INSERT OR IGNORE INTO links (item, other) SELECT ${DUE}'$[0]'), l.value FROM json_each(?1) w, json_each(w.value, '$[1]') l`, part);
  }
  const words = (r: Row) => r.sealed || r.deleted !== null ? null : wordsOf(r.type, JSON.parse(r.data)), told = writes.filter(({ was, now }) => !was || was.title !== now.title || was.space !== now.space || words(was) !== words(now));
  if (told.length) {
    run('DELETE FROM found WHERE rowid IN (SELECT n FROM items WHERE id IN (SELECT value FROM json_each(?1)))', JSON.stringify(told.map((w) => w.now.id)));
    for (const part of parts(told.flatMap(({ now }) => { const w = words(now); return w === null ? [] : [{ json: JSON.stringify([now.id, clean(w)]) }]; }))) run(`INSERT INTO found (rowid, id, space, title, body) SELECT i.n, i.id, i.space, i.title, ${DUE}'$[1]') || ${wordsInside('i.id')} FROM json_each(?1) w JOIN items i ON i.id = ${DUE}'$[0]')`, part);
  }
  all.push(...journalled(db, writes.flatMap((w) => w.entry ? [{ ...w.entry, after: w.entry.did === 'removed' ? null : JSON.stringify(w.now) }] : [])));
  // (nor is anywhere that only reads ever told of anything, whoever asks)
  const push = writes.filter((w) => w.push && !w.now.readonly && !HERE.has(w.now.source));
  // (what's already waiting for a connector keeps its `before`: that's what the source still has. Once it's been sent it
  // may have arrived, whatever the answer was, so `tries` never goes back to none)
  for (const part of parts(push.map(({ was, now }) => ({ json: nest({ id: newId('out'), account: now.owner, connector: now.source, item: now.id, did: now.deleted !== null ? 'removed' : now.ref === null ? 'made' : 'changed', version: now.version, at: now.updated }, { before: was && was.ref !== null ? JSON.stringify(was) : null }) }))))
    run(`INSERT INTO outbox (id, account, connector, item, did, before, version, due, at) SELECT ${['id', 'account', 'connector', 'item', 'did', 'before', 'version', 'at', 'at'].map((k) => `${DUE}'$.${k}')`).join(', ')} FROM json_each(?1) w WHERE true ON CONFLICT (item, connector) DO UPDATE SET version = excluded.version, due = excluded.due, tries = min(outbox.tries, 1), error = NULL`, part);
  all.push(...taken(db, writes), ...also); run('DELETE FROM guard');
  const done = await atOnce(db, all), seqs = new Map((done[1]!.results as { space: string; seq: number }[]).map((r) => [r.space, r.seq]));
  writes.forEach((w, i) => { w.now.seq = seqs.get(w.now.space)! - count.get(w.now.space)! + nth[i]!; }); return seqs;
}
export function journalled(db: D1Database, entries: Entry[]): D1PreparedStatement[] {
  const raw = (e: Entry) => { const after = e.before && e.after && bytes(e.before) + bytes(e.after) > 1_600_000 ? null : e.after; return { json: nest({ ...e }, { before: e.before, after }) }; };
  return [...parts(entries.map(raw))].map((part) => db.prepare(`INSERT INTO journal (${JCOLS.join(', ')}) SELECT ${JCOLS.map((k) => `${DUE}'$.${k}')`).join(', ')} FROM json_each(?1) w`).bind(part));
}

/* ---- making, changing, removing ---- */
/** Something that was done or planned is Fitness's too. The change stands whatever becomes of that. */
export const rode = async (c: Ctx, ...rows: Row[]) => { const ids = rows.flatMap((r) => r.type === 'activity' ? [r.id] : []); if (ids.length) await follow(c, ids).catch((e) => broke('follow', e)); };
const blank = (id: string, type: ItemType, c: Ctx): Row => ({ id, type, title: '', space: c.actor.account, owner: c.actor.account, source: 'inflite', ref: null, sealed: 0, readonly: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, links: '[]', data: '{}', because: null, mark: null, chip: null, version: 1, seq: 0, created: +c.now, updated: +c.now, deleted: null, gone: null });
const isShared = (space: string) => space.startsWith('spc_');
export const byOf = (a: Actor): By => a.via === 'rule' ? 'rule' : a.via === 'ask' ? 'ask' : a.via === 'connector' ? 'connector' : a.via === 'token' || a.via === 'app' ? 'token' : 'you';
const VERB = { made: 'added', changed: 'changed', removed: 'removed' } as const;
/** The journal's entry for a write, and the reason the item itself then carries. */
export function explain(c: Ctx, did: 'made' | 'changed' | 'removed', was: Row | null, now: Row, say: string, why: Why = {}, undoes: string | null = null): Entry {
  const by = why.by ?? byOf(c.actor), who = why.who ?? c.actor.name, id = newId('jrn');
  // (an item leaving a shared space is news to the people in it, so that's where it's told)
  const e: Entry = { id, at: +c.now, account: c.actor.account, space: was && isShared(was.space) && !isShared(now.space) ? was.space : now.space, item: now.id, by, who, why: why.text ?? why.title ?? null, say: why.say ?? say, did, before: was ? JSON.stringify(was) : null, after: null, version: now.version, plan: why.plan ?? null, undoes, app: why.app ?? null };
  const own = !!was && !isShared(was.space) && isShared(now.space), title = why.title ?? (by === 'you' ? isShared(now.space) ? `${who} ${VERB[did]} this` : null : by === 'token' ? `One of your apps ${VERB[did]} this` : null),
    alone = why.among && isShared(now.space) ? why.text : undefined;
  now.because = title && !undoes ? JSON.stringify({ title: clean(alone ?? title).slice(0, 200), ...(why.text && !alone ? { text: clean(why.text).slice(0, 500) } : {}), by: by === 'you' ? 'member' : by, at: iso(+c.now), journal: id, undo: true, v: now.version, ...(by === 'member' || by === 'connector' ? {} : { who: c.actor.account }), ...(own ? { who: c.actor.account } : {}), ...(own ? { own } : {}) } satisfies Told) : null;
  return e;
}
/** Where a new private item belongs while both generations run. What Gen 1 has no idea of lives only here. */
export function gen1For(r: Pick<Row, 'type' | 'space' | 'sealed' | 'data' | 'starts' | 'all_day'>): string | null {
  if (isShared(r.space) || r.sealed) return null; const d = JSON.parse(r.data) as Record<string, unknown>;
  if (r.type === 'event') return !d.repeat && !d.poll && !d.series && (r.starts !== null || r.all_day !== null) ? 'gen1-calendar' : null;
  if (r.type === 'document') return d.kind === 'note' || d.kind === 'list' ? 'gen1-notes' : null;
  if (r.type === 'person') return 'gen1-people';
  if (r.type === 'task') { const p = d.repeat as ItemData['task']['repeat']; return !p || ((p.interval ?? 1) === 1 && (p.on?.length ?? 0) < 2 && !p.until && !p.count && !!d.due) ? 'gen1-reminders' : null; }
  // (a balance in pounds, or shares of something with a symbol to price it by: the rest it couldn't value)
  if (r.type === 'money') return (d.kind === 'holding' && !!d.symbol && (!!d.units || !!(d.trades as unknown[] | undefined)?.length)) || (d.kind === 'account' && d.currency === 'GBP' && (d.amount as number) >= 0) ? 'gen1-markets' : null;
  return null;
}
/** A holding of something with a price, with none left: one that's there already goes on there as followed. Only a new one has no place there. */
const noneLeft = (r: Row) => { if (r.type !== 'money') return false; const d = dataOf<'money'>(r); return d.kind === 'holding' && !!d.symbol; };
/** Kept here only: a source that doesn't know of these isn't told, and what it says doesn't clear them. */
export const OURS: Record<ItemType, string[]> = { person: ['account', 'birthday', 'same'], event: ['leave', 'poll', 'people', 'alerts', 'series', 'except', 'asked'], task: ['list', 'from', 'alert'], place: ['home', 'saved'], document: ['folder', 'expires'], message: [], activity: ['route', 'indoor'], money: ['paid', 'from', 'category', 'split', 'owed', 'order', 'shares', 'pays', 'sort', 'payday'], trip: ['packing'] };
const STORED = ['file', 'mime', 'size'];
const without = (json: string, keys: string[]) => JSON.stringify(sorted(Object.fromEntries(Object.entries(JSON.parse(json) as object).filter(([k]) => !keys.includes(k)))));
const theirs = (r: Row) => without(r.type === 'money' ? JSON.stringify(onlyOwn(dataOf(r), r.owner)) : r.data, OURS[r.type]);
/** Whether anything the source would recognise has changed. (It's its owner's there, and knows of nobody else's alerts.) */
export const matters = (was: Row, now: Row) => JSON.stringify([was.title, was.starts, was.ends, was.all_day, was.all_day_until, was.deleted, theirs(was)]) !== JSON.stringify([now.title, now.starts, now.ends, now.all_day, now.all_day_until, now.deleted, theirs(now)]);
/** It's only InFlite's from now on. */
export const detachQuietly = (r: Row) => { Object.assign(r, { source: 'inflite', ref: null, mark: null, chip: null, readonly: 0 }); };
/** Takes an item away from its source, which is to lose its copy: an empty row keeps the old ref, so it can't come back as a new item. */
export function detach(c: Ctx, was: Row, now: Row): { stub: Write; also: D1PreparedStatement[] } {
  const row: Row = { ...was, ...emptied(was.type), id: newId(prefixOf(was.type)), sealed: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, because: null, version: was.version + 1, updated: +c.now, deleted: +c.now, gone: null };
  detachQuietly(now);
  // (if the item was still on its way there, the empty row follows it, so its copy is removed once it arrives)
  const waiting = 'SELECT 1 FROM outbox WHERE item = ?2 AND connector = ?3', sql = (q: string) => c.env.DB.prepare(q).bind(row.id, was.id, was.source);
  return { stub: { was: null, now: row, push: true }, also: [sql(`DELETE FROM outbox WHERE item = ?1 AND connector = ?3 AND EXISTS (${waiting})`), sql(`UPDATE outbox SET item = ?1, before = NULL, version = ${row.version} WHERE item = ?2 AND connector = ?3`)] };
}

/** What a patch changes, if that's only what's kept in `data`. */
const fieldsOf = ({ version: _, ...p }: ItemPatch) => Object.entries(p).every(([k, v]) => k === 'data' || v === undefined) ? Object.keys(p.data ?? {}) : [];
/** A key of someone's own that sees their day, to-dos and all, and may change things, can tick one of those or put it off, though it can't open it. It's what the widgets on an iPhone have, and all they ask. */
const ticksOnly = (a: Actor, p: ItemPatch) => { const f = fieldsOf(p); return a.via === 'token' && may(a, 'day:read') && f.length > 0 && f.every((k) => k === 'done' || k === 'due' || k === 'alert'); };
async function editable(c: Ctx, id: string, version: number | null, ticks = false): Promise<Row> {
  const r = await find(c.env.DB, c.actor, id, { ticks });
  if (!mayWrite(c.actor, r.type)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
  if (!await canEdit(c.env.DB, c.actor, r.space)) throw new Refused('not_allowed', 'You can look at this space, but not change it.');
  if (version !== null && r.version !== version) throw new Refused('changed_elsewhere', undefined, { current: r.version });
  return r;
}
export interface Done { item: Item; journal: string; row: Row }
/** Does the writes; if one of them turns out to be stale, says so the way a person's device expects. */
async function put(c: Ctx, writes: Write[], also: D1PreparedStatement[] = []): Promise<void> {
  let seqs: Map<string, number>;
  try { seqs = await commit(c.env.DB, writes, also); } catch (e) {
    if (!(e instanceof Stale)) throw e;
    const now = await findAll(c.env.DB, writes.map((w) => w.now.id)), first = writes.find((w) => (now.get(w.now.id)?.version ?? 0) !== (w.was?.version ?? 0));
    throw new Refused('changed_elsewhere', undefined, { current: first && now.get(first.now.id)?.version });
  }
  for (const w of writes) { c.touch(w.now.space, 'items', w.now.seq); if (w.was && w.was.space !== w.now.space) c.touch(w.was.space, 'items', seqs.get(w.was.space)); }
}
const fixed = (c: Ctx, r: Row) => new Refused('cannot', whyFixed({ source: r.source, type: r.type, mine: r.owner === c.actor.account }));

/** What only someone themselves decides, on their own device: what a sealed note holds, and who a person is. It holds for an app or a
 *  key however it asks, by itself or in a plan they've said yes to. */
function yours(c: Ctx, was: Row | null, now: Row, why: Why): void {
  if (byOf(c.actor) !== 'token' && why.by !== 'token') return; const of = (r: Row | null, k: string) => JSON.stringify(r && (JSON.parse(r.data) as Record<string, unknown>)[k]) ?? 'null';
  if (now.type === 'document' && of(was, 'sealed') !== of(now, 'sealed')) throw new Refused('cannot', 'Only you can seal a note, or change what a sealed one says. Do that in InFlite.', { field: 'data.sealed' });
  if (now.type === 'event' && byOf(c.actor) === 'token' && settledOn(was) !== settledOn(now)) throw new Refused('cannot', 'Only you can settle a vote. Do that in InFlite.', { field: 'data.poll' });
  for (const k of ['account', 'same']) if (now.type === 'person' && of(was, k) !== of(now, k)) throw new Refused('cannot', 'Only you can say who someone is here.', { field: `data.${k}` });
}

type Sent = Parameters<typeof JSON.stringify>[0] & SendItem;
/** The row a new item would be, checked as it will be when it's made. */
export const laid = (c: Ctx, input: SendItem, id: string, space: string): Row => sensible(c, null, settled({ ...blank(id, input.type, c), title: input.title, space, starts: input.starts ? ms(input.starts) : null, ends: input.ends ? ms(input.ends) : null, all_day: input.allDay ?? null, all_day_until: input.allDayUntil ?? null, links: JSON.stringify(input.links ?? []), data: JSON.stringify(input.data) }));
async function drafted(c: Ctx, input: Sent, x: Extra, here: Set<string>, edits: Map<string, boolean>): Promise<Row> {
  if (!mayWrite(c.actor, input.type)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
  const id = input.id ?? newId(prefixOf(input.type)), space = spaceOf(c.actor, input.space ?? 'me'), given = { ...(input.data as Record<string, unknown>) };
  if (!id.startsWith(`${prefixOf(input.type)}_`)) throw new Refused('bad_request', `That id should start with ${prefixOf(input.type)}_.`, { field: 'id' });
  if (!edits.has(space)) edits.set(space, await canEdit(c.env.DB, c.actor, space)); if (!edits.get(space)) throw new Refused('not_allowed', 'You can look at this space, but not change it.');
  if (!x.file && STORED.some((k) => given[k] !== undefined)) throw new Refused('cannot', 'Add a file by uploading it.', { field: 'data.file' });
  if (input.sealed && given.sealed === undefined) throw new Refused('bad_request', 'A sealed note has to be locked on your device first.', { field: 'data.sealed' });
  if (given.poll) given.poll = votesOnly(given.poll as Poll, null);
  // (made and ticked before it was ever sent: it comes round again just the same)
  if (input.type === 'task') rolled(given as ItemData['task'], c);
  const r = laid(c, { ...input, links: [...(input.links ?? []), ...(x.links ?? [])].slice(0, 200), data: given } as Sent, id, space);
  await keepAlerts(c.env.DB, c.actor.account, null, r);
  const part = c.actor.gen1 ? gen1For(r) : null; yours(c, null, r, x); r.source = x.source ?? (part && !here.has(part) ? part : 'inflite'); r.ref = x.ref ?? null; r.chip = x.chip ?? null;
  return r;
}
/** Adds one. Sending the same `id` twice makes one, and gives the first back. */
export async function make(c: Ctx, input: SendItem, x: Extra = {}): Promise<Done> { return (await makeAll(c, [input], x))[0]!; }
/** Adds several at once: all of them, or none. */
export async function makeAll(c: Ctx, inputs: SendItem[], x: Extra = {}): Promise<Done[]> {
  const named = inputs.flatMap((i) => i.id ? [i.id] : []); if (new Set(named).size !== named.length) throw new Refused('bad_request', 'Two of those have the same id.', { field: 'id' });
  for (let turn = 0; ; turn++) {
    const had = await findAll(c.env.DB, named), spaces = had.size ? await visible(c.env.DB, c.actor) : [], here = c.actor.gen1 ? await partsHere(c.env.DB, c.actor.account) : new Set<string>(), out: Done[] = [], writes: Write[] = [], also: D1PreparedStatement[] = [...x.also ?? []], edits = new Map<string, boolean>();
    for (const input of inputs) {
      const old = input.id ? had.get(input.id) : undefined;
      if (old) {
        if (x.fresh || old.owner !== c.actor.account || old.type !== input.type || !spaces.includes(old.space) || !mayHave(c.actor, old) || old.type === 'activity' && outside(c.actor) && await onlyTheirs(c.env.DB, old.id)) throw new Refused('bad_request', 'That id is taken.', { field: 'id' });
        out.push({ item: toItem(old, c.actor), row: old, journal: await lastEntry(c.env.DB, old.id) ?? newId('jrn') }); continue;
      }
      const now = await drafted(c, input as Sent, x, here, edits), entry = explain(c, 'made', null, now, '', x); entry.say = x.say ?? sayMade(toItem(now, c.actor));
      if (now.type === 'document') { const d = dataOf<'document'>(now); if (d.kind === 'folder' && d.folder) also.push(...await fits(c, now, now)); }
      writes.push({ was: null, now, ...(x.one && writes.length ? {} : { entry }), push: now.ref === null }); out.push({ item: undefined as never, journal: entry.id, row: now });
    }
    try { await commit(c.env.DB, writes, also); } catch (e) { if (e instanceof Stale && turn < 3) continue; if (e instanceof Stale) throw new Refused('busy'); throw e; }
    for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); await rode(c, ...writes.map((w) => w.now));
    return out.map((d) => ({ ...d, item: d.item ?? toItem(d.row, c.actor) }));
  }
}
const lastEntry = (db: D1Database, item: string) => db.prepare('SELECT id FROM journal WHERE item = ?1 ORDER BY at DESC, rowid DESC LIMIT 1').bind(item).first<string>('id');

type Poll = NonNullable<ItemData['event']['poll']>;
/** People answer for themselves (items.vote), so an edit to a poll can change its times and never its answers. */
const votesOnly = (p: Poll, was: Poll | null | undefined): Poll => ({ ...p, options: Array.isArray(p.options) ? p.options.map((o) => ({ ...o, yes: was?.options.find((x) => x.id === o.id && x.starts === o.starts)?.yes ?? [] })) : p.options });
/** How far a task's reminder moves with the day it's for. A whole day's counts back from nine that morning, so it stays at the same time when the clocks change. */
export const shift = (zone: string, from: string, to: string) => { if (from.length > 10 && to.length > 10) return ms(to) - ms(from); const at = (d: string) => instantOn(zone, d.length > 10 ? dayAt(zone, ms(d)) : d, '09:00'); return at(to) - at(from); };
/** A repeating task that's finished is due again: next time after today, on the same clock. */
function rolled(d: ItemData['task'], c: Ctx): boolean {
  if (!d.done || !d.repeat || !d.due) return false;
  const zone = zoneOr(c.actor.zone), timed = d.due.length > 10, first = timed ? dayAt(zone, ms(d.due)) : d.due, today = dayAt(zone, +c.now);
  if (d.repeat.count !== undefined && d.repeat.count <= 1) return false;
  const next = nextDay({ ...d.repeat, count: undefined }, first, first > today ? first : today); if (!next) return false;
  const from = d.due; d.due = timed ? iso(instantOn(zone, next, timeAt(zone, ms(from)))) : next;
  // (a reminder that was put off past the day itself was put off this once: the next is on its own day again, at the time it's said now)
  if (d.alert) d.alert = iso(ms(dayAt(zone, ms(d.alert)) > first ? iso(instantOn(zone, first, timeAt(zone, ms(d.alert)))) : d.alert) + shift(zone, from, d.due));
  // (one for the 31st still means the 31st after a short month)
  if (d.repeat.every === 'month' || d.repeat.every === 'year') d.repeat = { ...d.repeat, day: d.repeat.day ?? Number(first.slice(8)) };
  if (d.repeat.count !== undefined) d.repeat = { ...d.repeat, count: d.repeat.count - 1 }; delete d.done; return true;
}
/** A tick taken back by saying it isn't done, as a widget does. Something that comes round again had moved on to its next time, and so isn't
 *  done already: it goes back to how it was before, if that tick was the last thing done to it, by the same person and within the hour. */
async function unrolled(c: Ctx, was: Row, patch: ItemPatch): Promise<Row | null> {
  const d = was.type === 'task' ? dataOf<'task'>(was) : null; if (!d?.repeat || d.done || String(fieldsOf(patch)) !== 'done' || patch.data!.done !== null) return null;
  const e = await c.env.DB.prepare('SELECT at, account, did, before, version, undone, undoes FROM journal WHERE item = ?1 ORDER BY at DESC, rowid DESC LIMIT 1').bind(was.id).first<Pick<Entry, 'at' | 'account' | 'did' | 'before' | 'version' | 'undoes'> & { undone: number | null }>();
  if (!e?.before || e.account !== c.actor.account || e.did !== 'changed' || e.version !== was.version || e.undone || e.undoes || +c.now - e.at > 3600e3) return null;
  const before = JSON.parse(e.before) as Row; if (before.type !== 'task') return null; const left = dataOf<'task'>(before); if (left.done) return null;
  left.done = iso(e.at); if (!rolled(left, { ...c, now: new Date(e.at) })) return null; return contentOf({ ...was, data: JSON.stringify(left) }) === contentOf(was) ? { ...was, data: before.data } : null;
}
const placesOf = (r: Row) => linksOf(r).filter((id) => id.startsWith(`${prefixOf('place')}_`));
/** When to set off moves with an event. For another place it's no use, and is worked out again (rules.ts). */
export function leaving(was: Row, now: Row): Row {
  if (was.type !== 'event' || now.type !== 'event') return now; const a = dataOf<'event'>(was), { leave, ...d } = dataOf<'event'>(now); if (!leave || leave !== a.leave) return now; const before = placesOf(was), after = placesOf(now);
  if (now.starts === null || (d.location && d.location !== a.location) || (before.length && String(before) !== String(after))) return { ...now, data: JSON.stringify(d) };
  return was.starts === null || was.starts === now.starts ? now : { ...now, data: JSON.stringify({ ...d, leave: iso(ms(leave) + now.starts - was.starts) }) };
}
type Dated = Pick<ItemData['task'], 'due' | 'repeat'>;
/** One put off is for its own day of the month again the next time. Brought forward, or moved to another month of the year, that day would come round while it's
 *  still the same one, so it's on its new day from now on. */
function ownDay(d: Dated, was: Dated, zone: string): void {
  const r = d.repeat, dayOf = (v: string) => v.length > 10 ? dayAt(zone, ms(v)) : v; if (!r?.day || r.day !== was.repeat?.day || !d.due || !was.due) return;
  const to = dayOf(d.due), from = dayOf(was.due), next = nextDay({ ...r, count: undefined, until: undefined }, to, to);
  if (r.every === 'year' && to.slice(5, 7) !== from.slice(5, 7) || to < from && next !== null && next <= from) { const { day: _, ...rest } = r; d.repeat = rest; }
}
/** Whether its owner has asked people to it by email is only its owner's to say: the emails go from their address (asked.ts). */
function askedAs(c: Ctx, was: Row, d: Record<string, unknown>): void { if (was.owner === c.actor.account) return; const had = dataOf<'event'>(was).asked; if (had) d.asked = had; else delete d.asked; }
/** The row a patch would leave. Moving only the start keeps the length. */
export function patched(r: Row, p: Omit<ItemPatch, 'version'>, c: Ctx): Row {
  const n = { ...r }, at = (v: string | null) => v === null ? null : ms(v);
  if (p.title !== undefined) n.title = p.title; if (p.space !== undefined) n.space = spaceOf(c.actor, p.space); if (p.links !== undefined) n.links = JSON.stringify(p.links);
  if (p.starts !== undefined) { n.starts = at(p.starts); if (p.ends === undefined && r.starts !== null && r.ends !== null && n.starts !== null) n.ends = n.starts + r.ends - r.starts; if (n.starts !== null) n.all_day = n.all_day_until = null; }
  if (p.ends !== undefined) n.ends = at(p.ends);
  if (p.allDay !== undefined) { n.all_day = p.allDay; if (p.allDayUntil === undefined && r.all_day && r.all_day_until && p.allDay) n.all_day_until = iso(Date.parse(p.allDay) + Date.parse(r.all_day_until) - Date.parse(r.all_day)).slice(0, 10); if (p.allDay !== null && !p.starts) n.starts = n.ends = null; }
  if (p.allDayUntil !== undefined) n.all_day_until = p.allDayUntil;
  if (p.data) {
    const d = { ...dataOf(r) as Record<string, unknown> }; for (const [k, v] of Object.entries(p.data)) if (v === null) delete d[k]; else d[k] = v;
    if (r.type === 'event' && 'asked' in p.data) askedAs(c, r, d);
    if (r.type === 'event' && p.data.poll) d.poll = votesOnly(p.data.poll as Poll, dataOf<'event'>(r).poll);
    if (r.type === 'document' && p.data.sealed) { if (p.data.body == null) delete d.body; if (p.data.checks == null) delete d.checks; }
    // (the last buy or sale taken off leaves none, unless they say how many there are: that number was only ever what the list came to)
    if (r.type === 'money' && p.data.trades !== undefined && !(d.trades as unknown[] | undefined)?.length && dataOf<'money'>(r).trades?.length) { if (p.data.units === undefined) d.units = 0; if (p.data.each === undefined) delete d.each; }
    if ((r.type === 'money' || r.type === 'task') && typeof p.data.due === 'string') ownDay(d as Dated, dataOf<'task'>(r), zoneOr(c.actor.zone));
    n.data = JSON.stringify(d);
  }
  // (a day it's left out is named by a time, or all day by its midnight anywhere: made one from the other, it's the same day)
  if (r.type === 'event' && (r.starts === null) !== (n.starts === null) && p.data?.except === undefined) {
    const d = dataOf<'event'>(n), zone = zoneOr(d.zone, c.actor.zone), to = n.starts; if (d.except?.length) n.data = JSON.stringify({ ...d, except: d.except.map((x) => r.starts === null ? to === null ? x : iso(instantOn(zone, x.slice(0, 10), timeAt(zone, to))) : `${dayAt(zone, ms(x))}T00:00:00.000Z`) });
  }
  return p.data?.leave === undefined ? leaving(r, n) : n;
}
/** Said to be somewhere else, it isn't at the saved place it was at: one that was named where it's said to be, and isn't now. */
async function elsewhere(c: Ctx, was: Row, now: Row, again: boolean): Promise<Row> {
  const say = (r: Row) => (dataOf<'event'>(r).location ?? '').toLowerCase(), from = say(was), to = say(now), ids = from === to ? [] : placesOf(now); if (!ids.length) return now;
  const rows = await findAll(c.env.DB, ids), left = ids.filter((id) => { const r = rows.get(id), name = r?.type === 'place' ? r.title.trim().toLowerCase() : ''; return name && from.includes(name) && !to.includes(name); });
  if (!left.length) return now; const { leave, ...d } = dataOf<'event'>(now); return { ...now, links: JSON.stringify(linksOf(now).filter((id) => !left.includes(id))), data: JSON.stringify(again || !leave ? d : { ...d, leave }) };
}
const spaceName = async (c: Ctx, id: string) => id === c.actor.account ? 'your own' : await c.env.DB.prepare('SELECT name FROM spaces WHERE id = ?1').bind(id).first<string>('name') ?? 'someone’s own';
export async function change(c: Ctx, id: string, patch: ItemPatch, because: Why = {}): Promise<Done> {
  const was = await editable(c, id, patch.version, ticksOnly(c.actor, patch));
  if (was.type === 'document' && STORED.some((k) => patch.data && k in patch.data)) throw new Refused('cannot', 'Add a file by uploading it.', { field: 'data.file' });
  const back = await unrolled(c, was, patch); if (back) return write(c, was, back, because, `Put ${quoted(toItem(was, c.actor))} back as it was`);
  let next = patched(was, patch, c), again = false;
  if (was.type === 'task' && patch.data?.done && !dataOf<'task'>(was).done) { const d = dataOf<'task'>(next); again = rolled(d, c); if (again) next = { ...next, data: JSON.stringify(d) }; }
  if (was.type === 'event' && patch.links === undefined && patch.data?.location !== undefined) next = await elsewhere(c, was, next, patch.data.leave === undefined);
  const now = sensible(c, was, settled(next));
  if (now.space !== was.space && !await canEdit(c.env.DB, c.actor, now.space)) throw new Refused('not_allowed', 'You can’t add things to that space.');
  await keepAlerts(c.env.DB, c.actor.account, was, now); if (contentOf(now) === contentOf(was) && sameAlerts(now, was)) return { item: toItem(was, c.actor), row: was, journal: newId('jrn') }; // (an id of its own: the last one's would take back something else)
  return write(c, was, now, because, again ? `Finished “${was.title}”, which comes round again` : undefined);
}
/** Something goes only where its owner is, so that it's never in a place they can't see: to anywhere else, a copy goes instead. */
async function staysWith(c: Ctx, was: Row, now: Row, back: boolean): Promise<void> {
  if (now.owner === now.space || (isShared(now.space) && await c.env.DB.prepare('SELECT 1 FROM members WHERE space = ?1 AND account = ?2').bind(now.space, now.owner).first())) return;
  const who = await c.env.DB.prepare('SELECT name FROM members WHERE account = ?1 ORDER BY space = ?2 DESC LIMIT 1').bind(now.owner, was.space).first<string>('name'), place = await spaceName(c, back ? now.space : was.space);
  throw new Refused('cannot', back ? `${who ?? 'Whoever'} added this, and isn’t in ${place} any more, so it can’t go back there.` : `Only ${who ?? 'whoever added it'} can take this out of ${place}. Make a copy instead.`, { field: 'space' });
}
/** The end of every change to one item: what it's called, what its source is told, and what sealing takes away. */
export async function write(c: Ctx, was: Row, now: Row, because: Why = {}, say?: string, undoes: string | null = null): Promise<Done> {
  if (now.type === 'event' && was.type === 'event' && dataOf<'event'>(was).asked !== dataOf<'event'>(now).asked) { const d = { ...dataOf(now) as Record<string, unknown> }; askedAs(c, was, d); now.data = JSON.stringify(d); }
  // (undoing something from before an alert was last changed leaves the alert)
  const aside = contentOf(now) === contentOf(was); await keepAlerts(c.env.DB, undoes !== null && !aside && now.version + 1 !== was.version ? null : c.actor.account, was, now);
  yours(c, was, now, because); const push = !HERE.has(was.source) && matters(was, now); if (push && was.readonly) throw fixed(c, was);
  if (now.space !== was.space) { await staysWith(c, was, now, undoes !== null); if (now.type === 'activity' && now.space !== now.owner && await onlyTheirs(c.env.DB, now.id)) throw new Refused('cannot', STRAVA, { field: 'space' }); }
  Object.assign(now, { version: was.version + 1, updated: +c.now }); const writes: Write[] = [], also: D1PreparedStatement[] = []; let still = '';
  let other = false; const sealing = !!now.sealed && !was.sealed, away = push && was.source.startsWith('gen1-') && was.source === gen1For({ ...was, sealed: 0, space: was.owner }) && gen1For({ ...now, space: now.owner }) === null && !noneLeft(now);
  if (sealing && !HERE.has(was.source) && !was.source.startsWith('gen1-')) throw new Refused('cannot', 'This lives in another service, which can read it. Copy it into a new note to seal it.');
  // (sealed again with a newer account key, what the older one opens goes, as when it was first sealed. And it never goes back to an older one)
  const newer = was.sealed && now.sealed ? keyOf(now) - keyOf(was) : 0; if (newer < 0 && keyOf(now)) throw new Refused('cannot', 'That was sealed with a key you’ve replaced. Open InFlite again on the device that has it.', { field: 'data.sealed' });
  if (away) { const d = detach(c, was, now); writes.push(d.stub); also.push(...d.also); }
  if (sealing) { const s = await sealedAway(c, was); writes.push(...s.writes); also.push(...s.also); if (s.say) still = `. ${s.say}`; }
  if (was.type === 'document') { const a = dataOf<'document'>(was), b = dataOf<'document'>(now); if (b.file && b.file !== a.file) { also.push(...await swapped(c, was, now), ...forgotten(c.env.DB, now)); other = true; } if (b.kind === 'folder' && b.folder && b.folder !== a.folder) also.push(...await fits(c, was, now)); }
  // (told where it's gone to, and those there may not know of the place it came from)
  const names = now.space === was.space ? null : { from: isShared(was.space) && isShared(now.space) ? 'another space' : await spaceName(c, was.space), to: await spaceName(c, now.space) };
  const entry = explain(c, 'changed', was, now, '', because, undoes); entry.say = because.say ?? say ?? sayChanged(toItem(was, c.actor), toItem(now, c.actor), c.actor.zone, names); entry.say += still;
  // (told to the people it's leaving: by the name they knew, and nothing of what it is from now on)
  if (names && entry.space !== now.space) { entry.why = null; if (!sealing) entry.say = `Moved ${quoted(toItem(was, c.actor))} from ${names.from} to ${names.to}`; }
  // (and it's no reason the thing is as it is: what was says so still)
  if (onlyAlerts(was, now)) { const b = was.because && JSON.parse(was.because) as Told; Object.assign(entry, { why: null }, undoes === null ? { say: ALERT_SAID } : {}); now.because = b ? JSON.stringify({ ...b, v: b.v === was.version ? now.version : b.v }) : null; }
  if (sealing || newer > 0) { Object.assign(entry, { before: null, why: null }, newer > 0 ? { say: 'Sealed a note with your new key' } : {}); also.push(...forget(c.env.DB, now)); }
  writes.unshift({ was, now, entry, push: push && !away });
  await put(c, writes, also); await rode(c, now); if (other) c.later(readInside(c.env, now)); return { item: toItem(now, c.actor), row: now, journal: entry.id };
}
/** Which of someone's account keys a sealed note takes: it says so itself (packages/crypto/docs/keys.md). 0 for one that doesn't. */
const keyOf = (r: Row) => { try { const b = atob((dataOf<'document'>(r).sealed ?? '').slice(0, 8).replaceAll('-', '+').replaceAll('_', '/')); return b.charCodeAt(0) === 1 && b.length === 6 ? new DataView(Uint8Array.from(b, (x) => x.charCodeAt(0)).buffer).getUint32(1) : 0; } catch { return 0; } };
/** Sealing leaves nothing readable behind: not in the history, not in a plan, not in an answer kept in case it's asked for twice. */
const forget = (db: D1Database, r: Row) => [
  db.prepare('UPDATE journal SET before = NULL, after = NULL, why = NULL, say = \'Changed a note that’s sealed now\' WHERE item = ?1 AND version < ?2').bind(r.id, r.version),
  // (whoever else wrote in it while it was shared has answers and plans of their own that name it)
  // (an id somebody chose for themselves could be a word that's in everybody's: that's only looked for in what's kept of whoever has written in it)
  ...['plans WHERE (instr(results, ?1) OR instr(steps, ?1))', 'once WHERE instr(reply, ?1)'].map((from) => /^itm_[a-z0-9]{16,}$/.test(r.id) ? db.prepare(`DELETE FROM ${from}`).bind(r.id) : db.prepare(`DELETE FROM ${from} AND account IN (SELECT ?2 UNION SELECT account FROM journal WHERE item = ?1)`).bind(r.id, r.owner)),
];
/** Removes one. `all`: a folder goes with everything in it, where otherwise it has to be empty. */
export async function remove(c: Ctx, id: string, version: number, because: Why = {}, all = false): Promise<Done & { count?: number }> {
  const was = await editable(c, id, version); if (was.readonly) throw fixed(c, was);
  if (was.type === 'document' && dataOf<'document'>(was).kind === 'folder' && await c.env.DB.prepare('SELECT 1 FROM links l JOIN items i ON i.id = l.item WHERE l.other = ?1 AND i.space = ?2 AND i.deleted IS NULL AND json_extract(i.data, \'$.folder\') = ?1 LIMIT 1').bind(id, was.space).first()) { if (all) return removeAll(c, was, because); throw new Refused('cannot', 'That folder isn’t empty. Move or remove what’s in it first.'); }
  return erase(c, was, because);
}
export async function erase(c: Ctx, was: Row, because: Why = {}, undoes: string | null = null): Promise<Done> {
  const now: Row = { ...was, version: was.version + 1, updated: +c.now, deleted: +c.now, gone: null }, entry = explain(c, 'removed', was, now, sayRemoved(toItem(was, c.actor)), because, undoes); now.because = null;
  await put(c, [{ was, now, entry, push: true }]); await rode(c, now); return { item: toItem(now, c.actor), row: now, journal: entry.id };
}
/** Lets go of a whole source, or of everything someone had: every item that matches is kept as InFlite's own, or emptied and gone.
 *  `first` is done before any of it, while the rows still say where they're from, and `also` after. */
export async function sweep(db: D1Database, o: { where: string; binds: unknown[]; keep: boolean; now: number; first?: D1PreparedStatement[]; also?: D1PreparedStatement[] }): Promise<{ count: number; seqs: Map<string, number> }> {
  const n = o.binds.length, which = `SELECT id FROM items WHERE ${o.where}`, run = (sql: string, ...more: unknown[]) => db.prepare(sql).bind(...o.binds, ...more), live = `${o.where} AND deleted IS NULL`;
  const blanks = JSON.stringify(Object.fromEntries(Object.entries(NOTHING).map(([k, v]) => [k, JSON.stringify(v)])));
  const first = o.first ?? [], r = await together(db, [
    ...first,
    !o.keep && run(`UPDATE journal SET before = NULL, after = NULL, why = NULL, say = 'Changed something from a service you’ve disconnected' WHERE item IN (${which})`),
    !o.keep && run(`DELETE FROM found WHERE rowid IN (SELECT n FROM items WHERE ${o.where})`), !o.keep && run(`DELETE FROM links WHERE item IN (${which})`),
    run(`INSERT INTO spaces_seq (space, seq) SELECT space, count(*) FROM items WHERE ${live} GROUP BY space ON CONFLICT (space) DO UPDATE SET seq = seq + excluded.seq RETURNING space, seq`),
    // (what was removed already keeps its place, and only forgets. Kept, it's InFlite's own as well: put back, it stays here)
    run(`UPDATE items SET ref = NULL, mark = NULL${o.keep ? ", chip = NULL, readonly = 0, source = 'inflite'" : `, title = '', links = '[]', data = json_extract(?${n + 1}, '$.' || type)`} WHERE ${o.where} AND deleted IS NOT NULL`, ...o.keep ? [] : [blanks]),
    run(`UPDATE items SET ref = NULL, mark = NULL, chip = NULL, readonly = 0, version = version + 1, updated = CASE WHEN ?${n + 1} = 1 THEN updated ELSE ?${n + 2} END, seq = (SELECT s.seq FROM spaces_seq s WHERE s.space = items.space) - r.n + r.k,
      ${o.keep ? "source = 'inflite'" : `title = '', links = '[]', because = NULL, starts = NULL, ends = NULL, all_day = NULL, all_day_until = NULL, repeats = 0, deleted = ?${n + 2}, data = json_extract(?${n + 3}, '$.' || type)`}
      FROM (SELECT id, row_number() OVER (PARTITION BY space ORDER BY seq) AS k, count(*) OVER (PARTITION BY space) AS n FROM items WHERE ${live}) r WHERE items.id = r.id RETURNING items.id`, o.keep ? 1 : 0, o.now, ...o.keep ? [] : [blanks]),
    ...o.also ?? [],
  ]);
  const at = first.length + (o.keep ? 0 : 3); return { count: r[at + 2]!.results.length, seqs: new Map((r[at]!.results as { space: string; seq: number }[]).map((x) => [x.space, x.seq])) };
}
