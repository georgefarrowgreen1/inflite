// The only way in for something that was done. A service's list, a file someone adds, a recording live fetched and a copy
// from the first generation all end here, so that one outing is one activity however many places say it.
import { Refused, type Actor, type Detail, type FitSettings, type Found, type Recording, type Sport } from '@inflite/contract';
import { better, dayOf, measured, sameAs, thrownAway, toWall, unpack, type Outing, type Unpacked, type Worked } from '@inflite/fit';
import { chunks, hashText, iso, ms, newId, together, type Handlers } from '@inflite/server';
import { nameOf } from '../apply.ts';
import { broke, type Ctx, type Env } from '../env.ts';
import { said as line } from '../journal.ts';
import { reached, said } from './alone.ts';
import { reaches } from '../spaces.ts';
import { contentOf, dataOf, explain, findAll, journalled, linksOf, sorted, toItem, visible, type Entry, type Row, type Write } from '../store.ts';
import { count, dateName } from '../views/say.ts';
import { dayAt, instantOn, zoneOr } from '../views/when.ts';
import { quoted, sayChanged, sayMade, sayRemoved } from '../words.ts';
import { LIMITS, NOT_ONE, bodyOf, inTurn, kindOf, letGo, packed, put, putStreams, read, readBack, roomUsed, shaOf, unnamed, type Held, type Kind } from './bytes.ts';
import { fitnessHome } from './home.ts';
import { workoutIn } from './kept.ts';
import { ROOM } from './now.ts';
import { recast } from './same.ts';
import { reshown, shareNew } from './shares.ts';
import { REACH, known, numbersFor, saidOf, save, settle, steadily, usedOf, workedWith, wroteOf, type Change, type Fit, type Known, type Nums, type Own, type Rec, type Said, type Settled, type Src } from './work.ts';
import { tellArrived } from './tell.ts';

/** An activity as a connector's list says it. */
export type Listed = Extract<Found, { type: 'activity' }>;
/** One thing arriving: what a list says of it, its recording, or both. Known ever after by its `source` and `ref`. */
export interface Arrival {
  /** strava, garmin, wahoo, apple-health; inflite, for one recorded or added here; older, for the first generation's */
  source: string; ref: string;
  listed?: Listed; /** its bytes are let go of as they're read, so to try one again they have to be given again */ recording?: { bytes: Uint8Array; kind: Recording; name?: string };
  /** what the person who added it says of it. With an `id` it's that activity however often it's sent, and what's kept is proved to them */
  own?: { id?: string; title?: string; sport?: Sport; indoor?: boolean; gear?: string; session?: string; route?: string; by: 'file' | 'recorder' | 'astra'; course?: string; ridden?: number };
  /** from the first generation: the item it's already known by, if it is, and its figures whole */
  older?: { item?: string; detail?: Detail; was: unknown; /** how hard it felt, unless they've said so here */ effort?: number; notes?: string };
}
/** What became of one. new: made. joined: another record of one that was here. same: nothing to write. removed: they threw it away, so it stays thrown away. unread: `say` is why, for the person. */
export interface Arrived { source: string; ref: string; id: string | null; how: 'new' | 'joined' | 'changed' | 'same' | 'removed' | 'unread'; name?: string; say?: string; kept?: { id: string; size: number; sha256: string } }
/** `at`: where its bytes are, for one that's to be proved */
type Taken = Arrived & { at?: string };
interface Asked { gone?: { source: string; ref: string }[]; quiet?: true }
const MANY = 10, MOST = 10_000, LOT = 100, busy = () => new Refused('busy', 'Something else is being added just now. Try again in a moment.', { retry: 5 }), FULL = `${MOST.toLocaleString('en-GB')} activities is the most there’s room for.`, NO_ROOM = `There’s no more room for recordings: ${ROOM / 1024 ** 3} GB is the most. Remove some you don’t need first.`;
/** The services with a recording to fetch, and not only a list. */
const FETCHED = new Set(['garmin', 'wahoo', 'strava']);

/** Takes in everything given, or what it can of it: a recording holding several activities gives several. `gone`: refs a source no longer has. `quiet`: a first read or a copy, which tells nobody anything. */
export async function arrive(c: Ctx, all: Arrival[], o: Asked = {}): Promise<{ came: Arrived[]; added: number; changed: number; removed: number }> {
  const came: Arrived[] = [], lists = all.filter((a) => !a.recording); let removed = 0; for (const lot of chunks(o.gone ?? [], LOT)) removed += await steadily(() => letGone(c, lot.filter((g) => !all.some((a) => a.source === g.source && a.ref === g.ref))), busy);
  if (lists.length) {
    // (the first read of a service is years of rides: news to nobody)
    const nums = await numbersFor(c, c.actor.account), { results } = await c.env.DB.prepare('SELECT DISTINCT source FROM fit_sources WHERE account = ?1').bind(c.actor.account).all<{ source: string }>(), had = new Set(results.map((r) => r.source));
    for (const lot of chunks([...new Map(lists.map((a) => [`${a.source}\n${a.ref}`, a])).values()], LOT)) came.push(...await steadily(() => listed(c, nums, lot, { quiet: o.quiet || lot.every((a) => !had.has(a.source)) || undefined, copy: !!o.quiet }), busy));
  }
  for (const a of all) if (a.recording) came.push(...(await inTurn(() => recorded(c, a, o))).came);
  return { came, added: came.filter((x) => x.how === 'new').length, changed: came.filter((x) => x.how === 'changed' || x.how === 'joined').length, removed };
}

/* ---- finding which it is ---- */
type Near = Outing & { id: string };
const key = (s: string, ref: string) => `${s}\n${ref}`, refsOf = (all: { source: string; ref: string }[]) => JSON.stringify(all.map((a) => [a.source, a.ref])), PAIRS = "(SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?2))";
async function sourcesOf(db: D1Database, me: string, refs: { source: string; ref: string }[]): Promise<Map<string, Src>> { const { results } = await db.prepare(`SELECT * FROM fit_sources WHERE account = ?1 AND (source, ref) IN ${PAIRS}`).bind(me, refsOf(refs)).all<Src>(); return new Map(results.map((s) => [key(s.source, s.ref), s])); }
/** What began about then: what's here, and what was thrown away here, of which in the end only when it began is left. (A service that has lost one may have it again under another number)
 *  One that's kept where whoever's asking wasn't let is none of these: what they bring is another ride. It's only in `seen`, every one that was here as this looked. */
async function around(db: D1Database, a: Actor, starts: number[]): Promise<{ near: Near[]; thrown: { id: string; starts: number }[]; seen: string[] }> {
  if (!starts.length) return { near: [], thrown: [], seen: [] }; const me = a.account, v = JSON.stringify(starts), [here, gone] = await Promise.all([
    db.prepare(`SELECT DISTINCT a.item AS id, a.start, a.seconds, json_extract(a.sums, '$.secs') AS secs, a.sport, (SELECT json_group_array(s.source) FROM fit_sources s WHERE s.item = a.item AND s.gone IS NULL) AS of, 1${reached(a, 'a.item')} AS may FROM json_each(?2) w CROSS JOIN fit_activities a ON a.account = ?1 AND a.start BETWEEN w.value - ?3 AND w.value + ?3 JOIN items i ON i.id = a.item WHERE i.deleted IS NULL`).bind(me, v, REACH).all<{ id: string; start: number; seconds: number; secs: number | null; sport: string; of: string; may: number }>(),
    // (while its figures are here they say when it was, wherever in the diary it was put)
    db.prepare(`${["i.id, i.starts FROM items i JOIN json_each(?2) w ON i.starts BETWEEN w.value - 60000 AND w.value + 60000 WHERE i.type = 'activity' AND NOT EXISTS (SELECT 1 FROM fit_activities a WHERE a.item = i.id)", 'i.id, a.start AS starts FROM json_each(?2) w CROSS JOIN fit_activities a ON a.account = ?1 AND a.start BETWEEN w.value - 60000 AND w.value + 60000 JOIN items i ON i.id = a.item WHERE true'].map((of) => `SELECT ${of} AND i.owner = ?1 AND i.deleted IS NOT NULL AND i.gone IS NULL AND EXISTS (SELECT 1 FROM fit_sources s WHERE s.item = i.id)${reached(a, 'i.id')}`).join(' UNION ')}`).bind(me, v).all<{ id: string; starts: number }>()]);
  return { near: here.results.filter((r) => r.may).map((r) => ({ id: r.id, start: r.start, secs: r.secs ?? r.seconds, sport: r.sport, from: JSON.parse(r.of) as string[] })), thrown: gone.results, seen: here.results.map((r) => r.id) };
}
/** Thrown away by a person, and not only gone from where it came from. */
const binned = (r: Row) => r.deleted !== null && r.gone === null;
const figure = (v: number | undefined) => v === undefined || !Number.isFinite(v) ? undefined : v;
/** A list's words as they're kept. Garmin's own load is only ever shown, and only Wahoo's is a training stress. */
function saysOf(f: Listed, older: boolean, zone: string): Said {
  const d = f.data, start = f.starts ? ms(f.starts) : f.allDay ? instantOn(zone, f.allDay, '12:00') : undefined, ends = f.ends ? ms(f.ends) : undefined, detail: Detail = { ...f.detail }, whole = start !== undefined && ends !== undefined && ends > start ? (ends - start) / 1000 : undefined;
  return JSON.parse(JSON.stringify({ title: f.title, start, secs: detail.seconds ?? whole, moving: detail.moving ?? (d.minutes === undefined ? undefined : whole !== undefined && Math.round(whole / 60) === Math.round(d.minutes) ? whole : d.minutes * 60), sport: d.sport, indoor: d.indoor, metres: figure(d.distance), climb: figure(d.climb), power: figure(d.power), heart: figure(d.heart), effort: d.effort, notes: d.notes, page: d.outside, ...(Object.keys(detail).length ? { detail } : {}), ...(older ? { older } : {}) })) as Said;
}
const withLoad = (c: Ctx, a: Arrival): Said => { const s = saysOf(a.listed!, !!a.older, zoneOr(c.actor.zone)), load = a.listed!.data.load; if (load !== undefined && !a.older) { if (a.source === 'wahoo') s.detail = { tss: load, ...s.detail }; if (a.source === 'garmin') s.detail = { garmin: load, ...s.detail }; } if (a.older?.detail) s.detail = { ...s.detail, ...a.older.detail }; return s; };
const outing = (s: { start?: number; secs?: number; moving?: number; sport?: string }, source: string): Outing => ({ sport: s.sport ?? 'other', start: s.start ?? 0, secs: s.secs ?? s.moving ?? 0, from: [source] });
/** Strava only has what a watch sent it, so its copy is asked for when nobody else has the recording. */
const sourced = (all: Src[]) => all.map((s): Src => s.source === 'strava' && s.file === 'wanted' && all.some((x) => x !== s && x.source !== 'strava' && (x.file === 'wanted' || x.file === 'had')) ? { ...s, file: 'none' } : s);
const wantedFrom = (source: string): Src['file'] => FETCHED.has(source) ? 'wanted' : 'none';
const fresh = (a: { source: string; ref: string }, account: string, item: string, now: number): Src => ({ account, source: a.source, ref: a.ref, item, said: '{}', mark: null, gone: null, file: 'none', tries: 0, due: null, key: null, kind: null, size: 0, sha: null, at: now });
const chipOf = (a: Arrival) => a.older || a.source === 'inflite' ? null : nameOf(a.source);
/** Items the ids name that this person may see, of what someone said of their own ride: one that isn't theirs is left out, and never the ride. */
async function checked(c: Ctx, own: NonNullable<Arrival['own']>): Promise<{ gear?: string; session?: string; route?: string }> {
  const db = c.env.DB, me = c.actor.account, [gear, session, route] = await Promise.all([own.gear ? db.prepare('SELECT id FROM fit_gear WHERE id = ?1 AND account = ?2').bind(own.gear, me).first<string>('id') : null, own.session ? db.prepare(`SELECT id FROM fit_sessions WHERE id = ?1 AND account = ?2${reached(c.actor, 'fit_sessions.id')}`).bind(own.session, me).first<string>('id') : null, own.route ? db.prepare("SELECT id FROM items WHERE id = ?1 AND type = 'document' AND deleted IS NULL AND space IN (SELECT value FROM json_each(?2))").bind(own.route, JSON.stringify(await visible(db, c.actor))).first<string>('id') : null]);
  return { ...(gear ? { gear } : {}), ...(session ? { session } : {}), ...(route ? { route } : {}) };
}
/** The bike or the shoes someone always uses for it, when that's one and not several. */
async function usualGear(db: D1Database, me: string): Promise<(sport: string, day: string) => string | null> {
  const { results } = await db.prepare('SELECT id, data, since FROM fit_gear WHERE account = ?1 AND retired IS NULL').bind(me).all<{ id: string; data: string; since: string | null }>(), all = results.map((g) => ({ ...g, usual: (JSON.parse(g.data) as { usual?: string[] }).usual ?? [] }));
  return (sport, day) => { const fit = all.filter((g) => g.usual.includes(sport) && (g.since ?? '') <= day); return fit.length === 1 ? fit[0]!.id : null; };
}

/* ---- sessions ---- */
interface Session { id: string; day: string; sport: string; workout: string; placed: number | null; state: string; given: string | null; activity: string | null; revision: number }
/** How long a session is meant to take, in minutes: near enough to tell one from another. */
function minutesOf(s: Pick<Session, 'workout' | 'sport'>): number { try { return measured(workoutIn(s.workout, s.sport as Sport), {}).minutes; } catch { return 0; } }
/** Each of these to the session it was: of its sport, on its day, the nearest in length, and never one that's kept where whoever's asking wasn't let. `asked` is a session named by hand. What was asked of them is kept as it stood, for good. */
export async function toSessions(c: Ctx, me: string, steps: Settled[], asked?: string): Promise<{ writes: Write[]; also: D1PreparedStatement[] }> {
  const db = c.env.DB, now = +c.now, writes: Write[] = [], also: D1PreparedStatement[] = [], again = new Map<string, string>(), had = steps.filter((s) => s.fit.session);
  // (one that was taken away and is back goes with the session it had, if that hasn't gone with another since, or with the one it's said to be)
  if (had.length) {
    const { results } = await db.prepare(`SELECT id, activity, went, revision FROM fit_sessions WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))${reached(c.actor, 'fit_sessions.id')}`).bind(me, JSON.stringify(had.map((s) => s.fit.session))).all<{ id: string; activity: string | null; went: string | null; revision: number }>();
    for (const { fit: f } of had) { const s = results.find((x) => x.id === f.session); if (!s || s.activity === f.item) continue; if (asked) { f.session = null; continue; } if (s.activity === null && s.went !== null) also.push(db.prepare('INSERT INTO guard (ok) SELECT coalesce((SELECT revision FROM fit_sessions WHERE id = ?1), -1) = ?2').bind(s.id, s.revision), db.prepare('UPDATE fit_sessions SET activity = ?2, revision = revision + 1, updated = ?3 WHERE id = ?1').bind(s.id, f.item, now)); else { if (s.activity === null) again.set(f.item, s.id); f.session = null; } }
  }
  const open = steps.filter((s) => asked || !s.fit.session && !wroteOf(s.fit).apart); if (!open.length) return { writes, also };
  const { results } = await db.prepare(`SELECT id, day, sport, workout, placed, state, given, activity, revision FROM fit_sessions f WHERE account = ?1 AND ${asked ? 'id = ?2' : "(day IN (SELECT value FROM json_each(?2)) OR id IN (SELECT value FROM json_each(?3))) AND state IN ('planned', 'missed', 'done') AND (activity IS NULL OR NOT EXISTS (SELECT 1 FROM items i WHERE i.id = f.activity AND i.deleted IS NULL))"}${reached(c.actor, 'f.id')}`).bind(me, ...asked ? [asked] : [JSON.stringify([...new Set(open.map((s) => s.fit.day))]), JSON.stringify([...again.values()])]).all<Session>(); if (!results.length) return { writes, also };
  const items = await findAll(db, results.map((s) => s.id)), left = [...results], far = (s: Session, f: Fit) => Math.abs((minutesOf(s) || (items.has(s.id) ? dataOf<'activity'>(items.get(s.id)!).minutes ?? 0 : 0)) - f.seconds / 60);
  for (const { fit: f } of open) {
    const own = left.find((s) => s.id === again.get(f.item)), mine = asked ? left : own ? [own] : left.filter((s) => s.day === f.day && s.sport === f.sport && ![...again.values()].includes(s.id)), s = mine.sort((a, b) => far(a, f) - far(b, f))[0]; if (!s) continue; left.splice(left.indexOf(s), 1); if (f.session === s.id) continue;
    if (f.session) { const off = await fromSession(c, f.session, f.item); writes.push(...off.writes); also.push(...off.also); } f.session = s.id;
    const item = items.get(s.id); let placed = s.placed; if (item && item.deleted === null && item.type === 'activity') { const d = dataOf<'activity'>(item); if (d.planned && !d.done) { const n: Row = { ...item, data: JSON.stringify({ ...d, done: true }), version: item.version + 1, updated: now }; writes.push({ was: item, now: n }); if (placed === item.version) placed = n.version; } }
    // (two that come in at once may both have found it free)
    also.push(db.prepare('INSERT INTO guard (ok) SELECT coalesce((SELECT revision FROM fit_sessions WHERE id = ?1), -1) = ?2').bind(s.id, s.revision), db.prepare("UPDATE fit_sessions SET activity = ?2, state = 'done', given = coalesce(given, workout), placed = ?3, revision = revision + 1, updated = ?4 WHERE id = ?1").bind(s.id, f.item, placed, now));
    if (s.activity && s.activity !== f.item) also.push(db.prepare('UPDATE fit_activities SET session = NULL, updated = updated + 1 WHERE item = ?1').bind(s.activity));
  }
  return { writes, also };
}
/** A session that isn't this activity's after all: still to do, if its day isn't over. One that's kept where whoever's asking wasn't let is left as it is. */
export async function fromSession(c: Ctx, id: string, item: string): Promise<{ writes: Write[]; also: D1PreparedStatement[] }> {
  const db = c.env.DB, row = (await findAll(db, [id])).get(id), writes: Write[] = [], today = dayAt(zoneOr(c.actor.zone), +c.now); let up = 0; if (row && !reaches(c.actor, row.space)) return { writes, also: [] };
  if (row && row.deleted === null && row.type === 'activity') { const d = dataOf<'activity'>(row); if (d.planned && d.done) { const { done: _, ...left } = d; writes.push({ was: row, now: { ...row, data: JSON.stringify(left), version: row.version + 1, updated: +c.now } }); up = 1; } }
  return { writes, also: [db.prepare("UPDATE fit_sessions SET activity = NULL, state = CASE WHEN day < ?3 THEN 'missed' ELSE 'planned' END, placed = CASE WHEN placed = ?4 THEN placed + ?5 ELSE placed END, revision = revision + 1, updated = ?6 WHERE id = ?1 AND activity = ?2").bind(id, item, today, row?.version ?? -1, up, +c.now)] };
}
/** These have been taken away, so each lets go of the session it was: that's still to do, or was missed. What somebody said themselves of how it went stands, with nothing beside it. */
async function apart(c: Ctx, me: string, items: string[]): Promise<void> {
  const db = c.env.DB; if (!items.length) return; await steadily(async () => {
    const { results } = await db.prepare(`SELECT id, activity, went, revision FROM fit_sessions WHERE account = ?1 AND activity IN (SELECT value FROM json_each(?2)) AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = fit_sessions.activity AND i.deleted IS NULL)${reached(c.actor, 'fit_sessions.id')}`).bind(me, JSON.stringify(items)).all<Pick<Session, 'id' | 'revision'> & { activity: string; went: string | null }>(); if (!results.length) return;
    const all = await Promise.all(results.map(async (s) => s.went === null ? fromSession(c, s.id, s.activity) : { writes: [], also: [db.prepare('UPDATE fit_sessions SET activity = NULL, revision = revision + 1, updated = ?2 WHERE id = ?1').bind(s.id, +c.now)] })), still = results.map((s) => db.prepare('INSERT INTO guard (ok) SELECT coalesce((SELECT revision FROM fit_sessions WHERE id = ?1), -1) = ?2').bind(s.id, s.revision));
    await save(c, me, { steps: [], writes: all.flatMap((x) => x.writes), also: [...still, ...all.flatMap((x) => x.also)] });
  }, busy);
}

/* ---- telling ---- */
const who = (a: { source: string; older?: unknown }) => a.source === 'inflite' || a.source === 'older' ? null : nameOf(a.source);
/** The line in the history for one, or none: a figure put right isn't news, and a name, a time or a sport is. */
function entryFor(c: Ctx, s: Settled, from: string | null, back = false): Entry | undefined {
  const why = from ? { by: 'connector' as const, who: from } : {}; if (!s.was) return { ...explain(c, 'made', null, s.row, sayMade(toItem(s.row, c.actor)), why), before: null };
  if (back || s.was.deleted !== null && s.row.deleted === null) return explain(c, 'changed', s.was, s.row, `Put back ${quoted(toItem(s.row, c.actor))}`, why);
  if (contentOf(s.row) === contentOf(s.was)) return; const a = dataOf<'activity'>(s.was), b = dataOf<'activity'>(s.row); if (s.was.title === s.row.title && a.sport === b.sport && s.was.starts === s.row.starts) return;
  const because = s.row.because, e = explain(c, 'changed', s.was, s.row, sayChanged(toItem(s.was, c.actor), toItem(s.row, c.actor), c.actor.zone, null), why); if (from) s.row.because = because; return e;
}
/** `ids`: all that changed. `news`: those that are new. What a space sees of each follows, and none of it can undo what's been written. */
async function finish(c: Ctx, ids: string[], news: string[], o: { quiet?: boolean }, freed: string[]): Promise<void> { if (freed.length) await letGo(c.env, freed); await reshown(c, ids).catch((e) => broke('reshown', e)); if (o.quiet) return; await shareNew(c, ids).catch((e) => broke('shareNew', e)); if (news.length) await tellArrived(c, news).catch((e) => broke('tellArrived', e)); }

/* ---- a list ---- */
/** What it is now: `at` is the copy being changed. */
interface Held1 { was: Row | null; at: Known; put: Map<string, { now: Src; was: Src | null }>; set?: Change['set']; still?: boolean; back?: boolean; from: string | null }
async function listed(c: Ctx, nums: Nums, lot: Arrival[], o: { quiet?: boolean; copy: boolean }): Promise<Arrived[]> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, srcs = await sourcesOf(db, me, lot), says = new Map(lot.map((a) => [a, withLoad(c, a)])), marks = new Map(await Promise.all(lot.map(async (a) => [a, { u: a.listed?.updated, h: await hashText(JSON.stringify(sorted({ ...a.listed, updated: undefined, older: a.older }))) }] as const)));
  const news = lot.filter((a) => !srcs.has(key(a.source, a.ref))), starts = news.flatMap((a) => says.get(a)!.start ?? []), named = new Map(lot.flatMap((a) => { const id = (a.listed?.links ?? []).map((l) => /^inflite[:-](itm_[\w~.-]+)$/.exec(l)?.[1]).find(Boolean); return id ? [[key(a.source, a.ref), id] as const] : []; }));
  const [{ near, thrown }, sent, total] = await Promise.all([around(db, c.actor, starts), db.prepare(`SELECT item, dest, ref FROM fit_sends WHERE account = ?1 AND (dest, ref) IN ${PAIRS}`).bind(me, refsOf(news)).all<{ item: string; dest: string; ref: string }>(), news.length ? db.prepare('SELECT count(*) AS n FROM fit_activities WHERE account = ?1').bind(me).first<number>('n') : 0]);
  for (const s of sent.results) named.set(key(s.dest, s.ref), s.item);
  const here = await known(db, [...[...srcs.values()].map((s) => s.item), ...near.map((n) => n.id), ...named.values(), ...lot.flatMap((a) => a.older?.item ?? [])]), at = new Map<string, Held1>(), out: Arrived[] = [], made = new Set<string>(), sources: { now: Src; was: Src | null }[] = [], joined: Near[] = [...near]; let room = MOST - (total ?? 0);
  const holds = (k: Known): Held1 => { let h = at.get(k.row.id); if (!h) at.set(k.row.id, h = { was: made.has(k.row.id) ? null : k.row, at: { row: k.row, fit: k.fit, sources: [...k.sources] }, put: new Map(), from: null }); return h; };
  for (const a of lot) {
    const k0 = key(a.source, a.ref), was = srcs.get(k0) ?? null, s = says.get(a)!, m = marks.get(a)!, mark = JSON.stringify(m), tell = (id: string | null, how: Arrived['how'], more: Partial<Arrived> = {}) => { out.push({ source: a.source, ref: a.ref, id, how, name: a.listed?.title, ...more }); };
    const add = (k: Known, over: Partial<Src> = {}, says: Said = s) => { const h = holds(k), old = was ? saidOf(was) : null, n: Src = { ...(was ?? fresh(a, me, k.row.id, now)), said: JSON.stringify({ ...says, ...(old?.rec ? { rec: old.rec } : {}), ...(old?.own ? { own: old.own } : {}), ...(old?.older && !says.older ? { older: true } : {}) }), mark, gone: null, at: now, ...(!was || was.gone !== null && was.file === 'none' && !old!.older ? { file: a.older ? 'none' : wantedFrom(a.source) } : {}), ...over }; h.put.set(k0, { now: n, was }); h.at.sources = [...h.at.sources.filter((x) => key(x.source, x.ref) !== k0), n]; h.from ??= who(a); if (a.older) { h.still = !!h.was; h.set = { was: JSON.stringify(a.older.was ?? null), ...(a.older.effort === undefined || (h.at.fit?.effort ?? null) !== null ? {} : { effort: a.older.effort }), ...(a.older.notes ? { notes: a.older.notes } : {}) }; } return h; };
    if (was) {
      const k = here.get(was.item); if (!k || binned(k.row)) { tell(was.item, 'removed'); continue; }
      const had = was.mark ? JSON.parse(was.mark) as { u?: string; h?: string } : {}; if (k.row.deleted === null && was.gone === null && (had.h === m.h || m.u !== undefined && had.u === m.u)) { tell(was.item, 'same'); continue; }
      const h = named.get(k0) === was.item ? add(k, { file: was.file }, s.page ? { page: s.page } : {}) : add(k); if (k.row.deleted !== null) { h.back = true; tell(was.item, 'new'); } else tell(was.item, 'changed'); continue;
    }
    // (what InFlite sent there, on its way back: nothing it says is news)
    const id = named.get(k0), ours = id ? here.get(id) : undefined; if (ours && ours.row.owner === me && ours.fit) { if (binned(ours.row)) { sources.push({ now: { ...fresh(a, me, id!, now), file: 'passed' }, was: null }); tell(id!, 'removed'); } else { add(ours, { file: 'none' }, s.page ? { page: s.page } : {}); tell(id!, 'joined'); } continue; }
    const theirs = a.older?.item ? here.get(a.older.item) : undefined; if (theirs && theirs.row.owner === me) { if (binned(theirs.row)) { sources.push({ now: { ...fresh(a, me, theirs.row.id, now), file: 'passed' }, was: null }); tell(theirs.row.id, 'removed'); } else { add(theirs); tell(theirs.row.id, theirs.fit ? 'joined' : 'new'); } continue; }
    if (s.start !== undefined && !a.older?.item) {
      const same = sameAs(outing(s, a.source), joined); if (same) { const k = here.get(same.id); if (k) { add(k); joined.splice(joined.indexOf(same), 1, { ...same, from: [...same.from, a.source] }); tell(same.id, 'joined'); continue; } }
      const gone = thrown.find((t) => thrownAway(s.start!, t.starts)); if (gone) { sources.push({ now: { ...fresh(a, me, gone.id, now), file: 'passed' }, was: null }); tell(gone.id, 'removed'); continue; }
    }
    if (room-- <= 0) { tell(null, 'unread', { say: FULL }); continue; }
    const n = a.older?.item ?? newId('itm'), k: Known = { row: { id: n } as Row, fit: null, sources: [] }; made.add(n); here.set(n, k); const h = add(k); h.was = null; joined.push({ ...outing(s, a.source), id: n }); tell(n, 'new');
  }
  if (!at.size && !sources.length) return out;
  const usual = made.size && !o.quiet ? await usualGear(db, me) : () => null, steps: (Settled & { entry?: Entry })[] = [], freed: string[] = [];
  for (const [id, h] of at) {
    const all = sourced(h.at.sources); for (const s of all) { const k = key(s.source, s.ref), p = h.put.get(k); if (p) p.now = s; else { const b = here.get(id)!.sources.find((x) => key(x.source, x.ref) === k); if (b && b !== s) h.put.set(k, { now: s, was: b }); } }
    const s = await settle(c, me, nums, { id, was: h.was, fit: h.at.fit, sources: all, still: h.still, set: h.set }); if (!h.was) { s.row.chip = h.from; s.fit.gear ??= usual(s.fit.sport, s.fit.day); } if (h.back) s.row = { ...s.row, deleted: null, gone: null };
    steps.push(s); sources.push(...h.put.values());
  }
  const sess = o.copy ? { writes: [], also: [] } : await toSessions(c, me, steps), entries: D1PreparedStatement[] = [], born = steps.filter((s) => !s.was);
  if (!o.copy) { if (born.length > MANY) { const by = new Map<string, number>(); for (const s of born) { const w = at.get(s.fit.item)!.from ?? c.actor.name; by.set(w, (by.get(w) ?? 0) + 1); } entries.push(...journalled(db, [...by].map(([w, n]) => line(c, me, `${w} added ${count(n, 'activity', 'activities')}`, 'connector', w)))); } for (const s of steps) if (s.was || born.length <= MANY) s.entry = entryFor(c, s, at.get(s.fit.item)!.from); }
  await save(c, me, { nums, steps, sources, ...sess, entries, freed, near: { starts: born.flatMap((s) => at.get(s.fit.item)!.at.sources.some((x) => saidOf(x).older) ? [] : [s.fit.start]), seen: near.map((n) => n.id) } }); await finish(c, steps.map((s) => s.fit.item), born.map((s) => s.fit.item), o, freed); return out;
}

/** Gone from where it came from. What only that place knew of, and nobody has touched, goes to the Bin; anything else stays, and says so. */
async function letGone(c: Ctx, lot: { source: string; ref: string }[]): Promise<number> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, srcs = [...(await sourcesOf(db, me, lot)).values()].filter((s) => s.gone === null); if (!srcs.length) return 0; const here = await known(db, srcs.map((s) => s.item)), sources: { now: Src; was: Src }[] = [], writes: Write[] = [];
  const shared = new Set((await db.prepare('SELECT DISTINCT item FROM fit_shares WHERE item IN (SELECT value FROM json_each(?1))').bind(JSON.stringify([...here.keys()])).all<{ item: string }>()).results.map((r) => r.item));
  for (const [id, k] of here) {
    const lost = k.sources.filter((s) => srcs.some((x) => key(x.source, x.ref) === key(s.source, s.ref))); for (const s of lost) sources.push({ now: { ...s, gone: now, file: s.file === 'wanted' ? 'none' : s.file, at: now }, was: s }); if (k.row.deleted !== null || !k.fit) continue;
    const left = k.sources.filter((s) => s.gone === null && !lost.includes(s)), used = usedOf(k.sources);
    // (Strava was only waiting for one that won't come now)
    if (lost.some((s) => s.file === 'wanted') && !left.some((s) => s.file === 'wanted' || s.file === 'had')) for (const s of left) if (s.source === 'strava' && s.file === 'none' && saidOf(s).start !== undefined && !saidOf(s).older) sources.push({ now: { ...s, file: 'wanted', tries: 0, due: null, at: now }, was: s });
    if (left.length || (k.fit.file || k.fit.streams) && !(used && lost.includes(used)) || touched(k) || shared.has(id)) continue;
    const n: Row = { ...k.row, version: k.row.version + 1, updated: now, deleted: now, gone: now }, name = who(lost[0]!) ?? c.actor.name, e = explain(c, 'removed', k.row, n, sayRemoved(toItem(k.row, c.actor)), { by: 'connector', who: name }); n.because = null; writes.push({ was: k.row, now: n, entry: e });
  }
  await save(c, me, { steps: [], sources, writes }); await apart(c, me, writes.map((w) => w.now.id)); await finish(c, [...here.keys()], [], { quiet: true }, []); return writes.length;
}
/** Whether a person has had anything to do with it since it came. */
function touched(k: Known): boolean {
  const w = wroteOf(k.fit) as Record<string, unknown>, d = dataOf<'activity'>(k.row) as Record<string, unknown>, now: Record<string, unknown> = { ...d, title: k.row.title, starts: k.row.starts ?? undefined, ends: k.row.ends ?? undefined };
  return k.fit!.effort !== null || k.row.space !== k.row.owner || linksOf(k.row).length > 0 || !!d.route || Object.keys({ ...now, ...w }).some((x) => !['planned', 'done', 'route', 'apart'].includes(x) && now[x] !== w[x]);
}

/* ---- a recording ---- */
const recOf = (w: Worked, of?: number): Rec => JSON.parse(JSON.stringify({ title: w.name ?? undefined, start: w.start, secs: w.sums.secs ?? w.seconds, moving: w.sums.moving ?? w.seconds, sport: w.sport, guessed: w.guessed || undefined, indoor: w.indoor, metres: w.metres ?? undefined, climb: w.climb ?? undefined, power: w.sums.avgPwr, heart: w.sums.avgHr, device: w.device ?? undefined, has: hasOf(w), of })) as Rec;
const heard = (v?: (number | null)[]) => !!v?.some((x) => x !== null && x > 0), hasOf = (w: Worked): Rec['has'] => ({ n: w.streams.n, power: heard(w.streams.power), heart: heard(w.streams.heart), place: !!w.streams.lat?.some((x) => x !== null) });
const asStreams = (h: Rec['has']) => ({ n: h.n, ...(h.power ? { power: [1] } : {}), ...(h.heart ? { heart: [1] } : {}), ...(h.place ? { lat: [1] } : {}) });
/** `i` and when it began: a ride recorded here, which its device let go of on our word. Another recording from the same start has the first of its hash after that. */
const RIDE = /^i(\d+)(?:~\d+)?(?:-[0-9a-f]{8})?$/, startOf = (ref: string) => RIDE.exec(ref)?.[1];
/** Bytes nobody else has any more, so they're never thrown away, whichever recording is used. */
const only = (s: Src) => s.source === 'inflite' && RIDE.test(s.ref) || !!saidOf(s).older;
/** Which of two recordings is used. Two from one start are one ride saved twice, so the longer one is the whole of it. */
export const wins = (a: { s: Src; rec: Rec }, b: { s: Src; rec?: Rec }): boolean => !b.rec || (startOf(a.s.ref) && startOf(a.s.ref) === startOf(b.s.ref) ? a.rec.secs > b.rec.secs : better(asStreams(a.rec.has), asStreams(b.rec.has)));
export const betterOf = (all: Src[]): Src | null => all.filter((s) => s.key).reduce<Src | null>((best, s) => { const rec = saidOf(s).rec; return !best || rec && wins({ s, rec }, { s: best, rec: saidOf(best).rec }) ? s : best; }, null);

interface Bytes1 { file: { key: string; size: number }; streams: { key: string; size: number } | null; sha: string; kind: string; name: string | null }
/** Whoever gave a recording: its files one at a time, each let go of before the next. */
async function* filesOf(r: NonNullable<Arrival['recording']>): AsyncGenerator<Unpacked | Held> {
  let b = r.bytes; const name = r.name ?? ''; r.bytes = new Uint8Array(); if (b[0] === 0x50 && b[1] === 0x4b || b[0] === 0x1f && b[1] === 0x8b || b.length > LIMITS.each) { yield* unpack(b, { ...LIMITS, name }); return; } const one = { bytes: b, name } as Held; b = r.bytes; yield one;
}
/** What a recording's put down as: this, unless the same one is down already as a ride that's kept where whoever's asking wasn't let. That's not theirs to hear of, so it's the next that isn't, the same each time it's sent. */
async function freeOf(db: D1Database, a: Actor, ref: string): Promise<string> {
  if (a.spaces === undefined) return ref; for (let n = 1; ; n++) { const is = n > 1 ? `${ref}~${n}` : ref; if (!await db.prepare(`SELECT 1 FROM fit_sources s WHERE s.account = ?1 AND s.source IN ('inflite', 'older') AND (s.ref = ?2 OR substr(s.ref, 1, length(?2) + 1) = ?2 || '-') AND NOT (1${reached(a, 's.item')}) LIMIT 1`).bind(a.account, is).first()) return is; }
}
/** A recording, and everything that's in it. Whoever calls has the turn (`inTurn`). */
export async function recorded(c: Ctx, a: Arrival, o: Asked): Promise<{ came: Arrived[] }> {
  const db = c.env.DB, me = c.actor.account, came: Taken[] = [], r = a.recording!, own = a.own, nums = await numbersFor(c, me), asked = own ? await checked(c, own) : {}, unread = (name: string, say: string) => { came.push({ source: a.source, ref: a.ref, id: null, how: 'unread', name, say }); }; let given = r.bytes;
  if (!given.length) { unread(r.name ?? '', 'That file’s empty.'); return { came }; }
  // (a device is told what became of the very bytes it sent, packed or not)
  const packedUp = given[0] === 0x50 && given[1] === 0x4b || given[0] === 0x1f && given[1] === 0x8b, sent = packedUp && (own?.id || a.older) ? { sha: await shaOf(given), z: await packed(given) } : null; let n = 0;
  // (a zip is opened a file at a time, so when it has several nobody knows how many activities there'll be)
  const several = given[0] === 0x50 && !(given.at(-22) === 0x50 && given.at(-21) === 0x4b && given.at(-20) === 5 && given.at(-12) === 1 && given.at(-11) === 0) && (a.source !== 'inflite' || !!own?.id);
  // (only one from the older InFlite is kept whether it can be read or not. Any other is let go of as soon as it's been turned into words)
  if (!a.older) given = new Uint8Array();
  for await (const f of filesOf(r)) {
    if ('why' in f) { if (!await kept(c, nums, a, given, sent, o, came)) unread(f.name, f.say); continue; }
    const held = f as Held, kind: Kind | null = r.kind === 'streams' ? 'streams' : kindOf(held.bytes!), sha = sent?.sha ?? await shaOf(held.bytes!), ref = await freeOf(db, c.actor, a.ref || `f${sha.slice(0, 24)}`);
    if (a.source === 'inflite') { const was = await steadily(() => again(c, nums, a, ref, sha, () => sent?.z ?? packed(held.bytes!)), busy); if (was) { n += was.length; came.push(...was.map((x) => ({ ...x, name: held.name }))); continue; } }
    const z = sent?.z ?? await packed(held.bytes!); let all: Worked[];
    try { all = await read(c, nums, held, kind, own?.sport ?? null); } catch (e) { if (!await kept(c, nums, a, z, { sha, z }, o, came)) unread(held.name, (e as Error).message); continue; }
    for (const [i, w] of all.entries()) {
      const at = own?.id || a.ref ? (n ? `${ref}-${n + 1}` : ref) : i ? `${ref}-${i + 1}` : ref; n++; const file = await put(c, z), streams = await putStreams(c, w.streams), b: Bytes1 = { file, streams, sha, kind: kind!, name: held.name || null };
      // (its figures were worked out before anything was looked up, so a number that's changed since has them done again)
      let by = nums.kept?.print(), now = w; const one = await steadily(async () => { const is = nums.kept?.print(); if (is !== by) { by = is; now = { ...w, ...(await workedWith(c, nums, { kind: 'streams', streams: w.streams }, w.sport))[0]!, name: w.name, guessed: w.guessed, indoor: w.indoor, laps: w.laps, device: w.device, streams: w.streams }; } return takeIn(c, nums, a, at, now, b, i ? {} : asked, o, several ? undefined : all.length); }, busy).catch(async (e) => { await unnamed(c.env, [file.key, streams.key], e); throw e; }); came.push({ ...one, name: one.name ?? held.name });
    }
  }
  // (one that can't be read won't be any better the next time it's asked for)
  if (a.source !== 'inflite' && !a.older && came.length && came.every((x) => x.how === 'unread' && x.say !== FULL && x.say !== NO_ROOM)) await passOver(c, a.source, a.ref);
  // (read back once they're all in: one that can't be just now is still here, and only the proof of it is asked for again)
  for (const x of came) { if (x.at) x.kept = { id: x.id!, ...await readBack(c.env, x.at) }; delete x.at; } return { came };
}
/** Every activity in the file that `s` came from. Null when one of them never got here, or when nobody knew how many there were: it's to be read again. */
async function allOf(db: D1Database, s: Src, ref: string): Promise<Src[] | null> {
  const rec = saidOf(s).rec; if (!rec || rec.of === 1) return [s]; if (!rec.of) return null;
  const names = Array.from({ length: rec.of }, (_, i) => i ? `${ref}-${i + 1}` : ref).map((r) => [r, `${r}-${s.sha!.slice(0, 8)}`]), had = await sourcesOf(db, s.account, names.flat().map((r) => ({ source: s.source, ref: r }))), all = names.flatMap((n) => n.map((r) => had.get(key(s.source, r))).find((x) => x?.sha === s.sha && (x?.file === 'had' || x?.file === 'passed' && saidOf(x).rec)) ?? []);
  return all.length === rec.of ? all : null;
}
/** The activity a service's recording became, if all of that recording is in. */
export async function inAlready(c: Ctx, source: string, ref: string): Promise<string | null> { const s = (await sourcesOf(c.env.DB, c.actor.account, [{ source, ref }])).get(key(source, ref)); return s && (s.file === 'had' || s.file === 'passed' && saidOf(s).rec) && await allOf(c.env.DB, s, ref) ? s.item : null; }
/** The very same bytes as before: nothing is written, and the answer is what it was. Null when they have to be read again. */
async function again(c: Ctx, nums: Nums, a: Arrival, ref: string, sha: string, bytes: () => Uint8Array | Promise<Uint8Array>): Promise<Taken[] | null> {
  const db = c.env.DB, me = c.actor.account, refs = a.own?.id ? [ref, `${ref}-${sha.slice(0, 8)}`] : [ref], srcs = [...(await sourcesOf(db, me, refs.flatMap((r) => [{ source: 'inflite', ref: r }, { source: 'older', ref: r }]))).values()], s = srcs.find((x) => x.sha === sha); if (!s) return null;
  const all = await allOf(db, s, ref), here = await known(db, (all ?? [s]).map((x) => x.item)), k = here.get(s.item); if (!k?.fit || binned(k.row) && !a.own?.id) return null;
  // (these weren't kept when there was something better, and now there's nothing)
  if (s.file === 'passed' && !k.fit.file && !k.fit.streams) return null; const u = usedOf(k.sources), used = !!u && key(s.source, s.ref) === key(u.source, u.ref); let at = s.key ?? (used ? k.fit.file : null);
  // (what's in the store isn't what was put there, and here's the one who has it whole)
  if (at && (a.own?.id ? (await readBack(c.env, at)).sha256 !== sha : !await c.env.FILES.head(at))) {
    const p = await put(c, await bytes()), { row, fit, sources } = k, named = { named: [p.key], freed: [at] };
    await save(c, me, s.key ? { steps: [], sources: [{ now: { ...s, key: p.key, size: p.size }, was: s }], ...named } : { steps: [{ was: row, row, before: fit, fit: { ...fit, file: p.key, size: p.size, updated: Math.max(+c.now, fit.updated + 1) }, bests: null, sources }], ...named }).catch(async (e) => { await unnamed(c.env, [p.key], e); throw e; });
    await letGo(c.env, [at]); at = p.key;
  }
  // (its samples are made from its file, so they can be again)
  for (const x of all ?? [s]) { const f = here.get(x.item)?.fit; if (f?.file && f.sha === sha && f.streams && !await c.env.FILES.head(f.streams)) await recast(c, me, nums, (await known(db, [x.item])).get(x.item)!); }
  if (!all || !a.own?.id && all.some((x) => { const r = here.get(x.item)?.row; return !r || binned(r); })) return null;
  return all.map((x): Taken => { const r = here.get(x.item)?.row; return { source: x.source, ref: x.ref, id: x.item, how: !r || binned(r) ? 'removed' : 'same', ...(x.ref === s.ref && a.own?.id && at ? { at } : {}) }; });
}
/** One from the first generation that can't be read is kept all the same, as it was there. */
async function kept(c: Ctx, nums: Nums, a: Arrival, given: Uint8Array, sent: { sha: string; z: Uint8Array } | null, o: Asked, came: Taken[]): Promise<boolean> {
  if (!a.older || came.length) return false; const z = sent ?? { sha: await shaOf(given), z: await packed(given) }, file = await put(c, z.z), name = a.recording!.name ?? null, b: Bytes1 = { file, streams: null, sha: z.sha, kind: a.recording!.kind === 'zip' ? 'fit' : a.recording!.kind, name };
  came.push(await steadily(() => takeIn(c, nums, a, a.ref, null, b, {}, o), busy).catch(async (e) => { await unnamed(c.env, [file.key], e); throw e; })); return true;
}
/** No more is asked of that place for this one, and Strava is, if it was only waiting for it. */
export async function passOver(c: Ctx, source: string, ref: string, file: 'passed' | 'none' = 'passed'): Promise<void> {
  const db = c.env.DB, me = c.actor.account; await together(db, [db.prepare("UPDATE fit_sources SET file = ?4, due = NULL WHERE account = ?1 AND source = ?2 AND ref = ?3 AND file = 'wanted'").bind(me, source, ref, file),
    ...source === 'strava' ? [] : [db.prepare("UPDATE fit_sources SET file = 'wanted', tries = 0, due = NULL WHERE account = ?1 AND source = 'strava' AND file = 'none' AND gone IS NULL AND json_extract(said, '$.start') IS NOT NULL AND item = (SELECT item FROM fit_sources WHERE account = ?1 AND source = ?2 AND ref = ?3) AND NOT EXISTS (SELECT 1 FROM fit_sources o WHERE o.item = fit_sources.item AND o.file IN ('wanted', 'had'))").bind(me, source, ref)]]); c.touch(me, 'fitness');
}

/** One activity from a recording: found, joined or made, the better of two used, and nothing lost that only we have. */
async function takeIn(c: Ctx, nums: Nums, a: Arrival, ref: string, w: Worked | null, b: Bytes1, asked: { gear?: string; session?: string; route?: string }, o: Asked, of?: number): Promise<Taken> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, own = a.own, byHand = a.source === 'inflite', rec = w ? recOf(w, of) : undefined, all = [b.file.key, ...b.streams ? [b.streams.key] : []], first = [...(await sourcesOf(db, me, [{ source: a.source, ref }, ...byHand && own?.id ? [{ source: 'older', ref }] : []])).values()];
  let src = first.find((s) => s.source === a.source) ?? null; const other = own?.id ? first.find((s) => s.sha !== null && s.sha !== b.sha) ?? null : null; if (other) { ref = `${ref}-${b.sha.slice(0, 8)}`; src = (await sourcesOf(db, me, [{ source: a.source, ref }])).get(key(a.source, ref)) ?? null; }
  const start = rec?.start ?? (a.listed?.starts ? ms(a.listed.starts) : undefined);
  // (nothing's been done yet that's still to come, wherever in the world they are. Put in, it would be ahead of everything else they ever do)
  if (rec && rec.start > now + 26 * 36e5 && !a.older) { await letGo(c.env, all); const zone = zoneOr(c.actor.zone); return { source: a.source, ref, id: null, how: 'unread', say: `This says it was done on ${dateName(dayAt(zone, rec.start), dayAt(zone, now))}. The clock was wrong on what recorded it.` }; }
  const { near, thrown, seen } = await around(db, c.actor, start === undefined ? [] : [start]), here = await known(db, [src?.item, other?.item, own?.id, a.older?.item, ...near.map((n) => n.id), ...thrown.map((t) => t.id)].filter((x): x is string => !!x)), out = (id: string | null, how: Arrived['how'], more: Partial<Taken> = {}): Taken => ({ source: a.source, ref, id, how, ...more });
  // (the same bytes at the same moment, from two places at once, or one of several in a file that's read again for the rest)
  if (src?.sha === b.sha && (src.file === 'had' || src.file === 'passed' && saidOf(src).rec)) { const k = here.get(src.item); if (k?.fit && k.row.deleted === null && (k.fit.file || k.fit.streams)) { await letGo(c.env, all); const at = src.key ?? (src.file === 'had' ? k.fit.file : null); return out(src.item, 'same', own?.id && at ? { at } : {}); } }
  let k: Known | undefined, how: Arrived['how'] = 'joined', back = false; const inIt = (id: string | undefined) => id ? here.get(id) : undefined, mine = inIt(src?.item) ?? inIt(other?.item) ?? (a.older?.item ? inIt(a.older.item) : undefined);
  if (mine && !binned(mine.row)) { k = mine; how = mine.fit ? 'changed' : 'new'; if (mine.row.deleted !== null) back = true; }
  else if (!mine) { const same = start === undefined || a.older?.item ? null : sameAs({ ...outing({ start, secs: rec?.secs, sport: own?.sport ?? (rec?.guessed ? 'other' : rec?.sport) }, a.source) }, near.map((n) => rec?.guessed ? { ...n, sport: 'other' } : n)); k = same ? here.get(same.id) : undefined; }
  // (thrown away: a service that says it again is only another that knows of it. A person who adds it wants it)
  const bin = k ? undefined : mine ?? inIt(start === undefined ? undefined : thrown.find((t) => thrownAway(start, t.starts))?.id);
  if (bin && !byHand) { await save(c, me, { steps: [], sources: [{ now: { ...(src ?? fresh({ source: a.source, ref }, me, bin.row.id, now)), file: 'passed', due: null }, was: src }] }); await letGo(c.env, all); return out(bin.row.id, 'removed'); }
  if (await roomUsed(db, me) + b.file.size + (b.streams?.size ?? 0) > ROOM) { await letGo(c.env, all); return out(null, 'unread', { say: NO_ROOM }); }
  if (bin?.fit) { k = bin; back = true; } if (back) how = 'new';
  if (!k) {
    if ((await db.prepare('SELECT count(*) AS n FROM fit_activities WHERE account = ?1').bind(me).first<number>('n') ?? 0) >= MOST) { await letGo(c.env, all); return out(null, 'unread', { say: FULL }); }
    const id = own?.id && !await db.prepare('SELECT 1 FROM items WHERE id = ?1').bind(own.id).first() ? own.id : a.older?.item ?? newId('itm'); k = { row: { id } as Row, fit: null, sources: [] }; how = 'new';
  }
  const fresher = !k.fit && !k.row.type, id = k.row.id, freed: string[] = [], old = src ? saidOf(src) : null, says: Said = { ...old, ...(a.listed ? withLoad(c, a) : {}), ...(rec ? { rec } : {}), ...(own ? { own: JSON.parse(JSON.stringify({ title: own.title, sport: own.sport, indoor: own.indoor, by: own.by, course: own.course, ridden: own.ridden })) as Own } : {}), ...(a.older ? { older: true as const } : {}), ...(b.name ? { name: b.name } : {}) };
  let me1: Src = { ...(src ?? fresh({ source: a.source, ref }, me, id, now)), item: id, said: JSON.stringify(says), ...(a.listed ? { mark: JSON.stringify({ u: a.listed.updated, h: await hashText(JSON.stringify(sorted({ ...a.listed, updated: undefined, older: a.older }))) }) } : {}), gone: null, sha: b.sha, due: null, at: now };
  const cur = usedOf(k.sources.filter((s) => key(s.source, s.ref) !== key(a.source, ref))), has = !!k.fit && !!(k.fit.file || k.fit.streams), win = !has || !!rec && wins({ s: me1, rec }, { s: cur ?? me1, rec: cur ? saidOf(cur).rec : undefined }), put = new Map<string, { now: Src; was: Src | null }>(); let sources = k.sources.filter((s) => key(s.source, s.ref) !== key(a.source, ref)), file: Change['file'];
  if (win) {
    file = { file: b.file.key, name: b.name, kind: b.kind, size: b.file.size, sha: b.sha, streams: b.streams?.key ?? null, streams_size: b.streams?.size ?? 0 }; me1 = { ...me1, file: 'had', key: null, kind: null, size: 0 }; if (k.fit?.streams) freed.push(k.fit.streams);
    if (cur && k.fit?.file && only(cur)) { const n: Src = { ...cur, key: k.fit.file, kind: k.fit.kind, size: k.fit.size, sha: k.fit.sha, at: now }; put.set(key(cur.source, cur.ref), { now: n, was: cur }); sources = sources.map((s) => s === cur ? n : s); }
    else { if (k.fit?.file) freed.push(k.fit.file); if (cur) { const n: Src = { ...cur, file: 'passed', at: now }; put.set(key(cur.source, cur.ref), { now: n, was: cur }); sources = sources.map((s) => s === cur ? n : s); } }
  } else { if (b.streams) freed.push(b.streams.key); if (only(me1) || src?.key) me1 = { ...me1, file: 'had', key: b.file.key, kind: b.kind, size: b.file.size }; else { me1 = { ...me1, file: 'passed', key: null }; freed.push(b.file.key); } }
  // (added again, one that was kept beside another is these bytes now, and not the ones there were)
  if (src?.key && src.key !== me1.key) freed.push(src.key);
  sources = sourced([...sources, me1]); for (const s of sources) { const n = key(s.source, s.ref), p = put.get(n), was = k.sources.find((x) => key(x.source, x.ref) === n) ?? (s === me1 || n === key(a.source, ref) ? src : null); if (p) p.now = s; else if (s !== was) put.set(n, { now: s, was }); }
  const settled = await settle(c, me, nums, { id, was: fresher ? null : k.row, fit: k.fit, sources, ...(win ? { ...(w ? { worked: w } : {}), file } : {}), still: !!a.older && !fresher, set: { ...(asked.gear ? { gear: asked.gear } : {}), ...(asked.route ? { route: asked.route } : {}), ...(a.older ? { was: JSON.stringify(a.older.was ?? null), ...(a.older.effort === undefined || (k.fit?.effort ?? null) !== null ? {} : { effort: a.older.effort }), ...(a.older.notes ? { notes: a.older.notes } : {}) } : {}) } });
  if (back) settled.row = { ...settled.row, deleted: null, gone: null }; if (fresher) { settled.row.chip = chipOf(a); if (!o.quiet) settled.fit.gear ??= (await usualGear(db, me))(settled.fit.sport, settled.fit.day); }
  const sess = o.quiet ? { writes: [], also: [] } : await toSessions(c, me, [settled], asked.session), entry = o.quiet ? undefined : entryFor(c, settled, who(a), back), also = [...sess.also];
  if (byHand && !o.quiet && !sources.some((s) => s.source === 'strava') && (JSON.parse(await db.prepare('SELECT data FROM fit_people WHERE account = ?1').bind(me).first<string>('data') ?? '{}') as Partial<FitSettings>).strava) also.push(db.prepare("INSERT OR IGNORE INTO fit_sends (account, item, dest, state, due, at) VALUES (?1, ?2, 'strava', 'waiting', ?3, ?3)").bind(me, id, now));
  await save(c, me, { nums, steps: [{ ...settled, ...(entry ? { entry } : {}) }], sources: [...put.values()], writes: sess.writes, also, named: all.filter((x) => !freed.includes(x)), freed, near: fresher && start !== undefined && !a.older ? { starts: [start], seen } : undefined }); await finish(c, [id], [id], o, freed);
  const at = win ? b.file.key : me1.key; return out(id, how, { name: settled.row.title, ...((own?.id || a.older) && at ? { at } : {}) });
}

/* ---- after anyone changes one ---- */
/** After an activity is made, changed, removed or put back by anyone, anywhere (store.ts calls it): its figures, its session and the plan follow what its item says now. Does nothing while their Fitness isn't here. It mustn't change the item itself, or it would be called again. */
export async function follow(c: Ctx, ids: string[]): Promise<void> {
  const db = c.env.DB, rows = [...(await findAll(db, ids)).values()].filter((r) => r.type === 'activity'), owners = [...new Set(rows.map((r) => r.owner))];
  for (const me of owners) {
    if (await fitnessHome(db, me) !== 'here') continue; const mine = rows.filter((r) => r.owner === me), done = mine.filter((r) => r.deleted === null && !dataOf<'activity'>(r).planned), planned = mine.filter((r) => dataOf<'activity'>(r).planned || r.deleted !== null);
    if (planned.length) await sessionMoved(c, me, planned); await apart(c, me, mine.flatMap((r) => r.deleted !== null ? [r.id] : []));
    if (done.length) { const nums = await numbersFor(c, me); for (const lot of chunks(done, LOT)) await steadily(async () => { const all = [...(await known(db, lot.map((r) => r.id))).values()].filter((k) => k.row.deleted === null), steps: Settled[] = []; for (const k of all) steps.push(await settle(c, me, nums, { id: k.row.id, was: k.row, fit: k.fit, sources: k.sources, still: true })); await save(c, me, { nums, steps, ...await toSessions(c, me, steps) }); }, busy); }
    await reshown(c, mine.map((r) => r.id)).catch((e) => broke('reshown', e)); c.touch(me, 'fitness');
  }
}
/** A session's own row keeps step with its item: moved in the diary it's held there, and ticked there it's done. */
async function sessionMoved(c: Ctx, me: string, rows: Row[]): Promise<void> {
  const db = c.env.DB, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), { results } = await db.prepare('SELECT id, day, sport, workout, placed, state, given, activity, revision FROM fit_sessions WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(me, JSON.stringify(rows.map((r) => r.id))).all<Session>(), all: D1PreparedStatement[] = [db.prepare('UPDATE fit_people SET plan_due = ?2 WHERE account = ?1 AND plan_due IS NULL').bind(me, +c.now)];
  for (const s of results) {
    const r = rows.find((x) => x.id === s.id)!, d = dataOf<'activity'>(r); if (r.deleted !== null) continue; const day = r.starts !== null ? dayOf(toWall(r.starts, zone)) : r.all_day ?? s.day, state = d.done && ['planned', 'missed', 'skipped'].includes(s.state) ? 'done' : !d.done && ['done', 'reduced'].includes(s.state) && !s.activity ? day < today ? 'missed' : 'planned' : s.state;
    // (another version than the plan last wrote is a person's doing, or a rule's: the plan leaves it where it is)
    all.push(db.prepare("UPDATE fit_sessions SET day = ?2, sport = ?3, held = CASE WHEN placed IS NULL OR placed <> ?4 THEN 1 ELSE held END, state = ?5, given = CASE WHEN ?5 = 'done' THEN coalesce(given, workout) ELSE given END, went = CASE WHEN ?5 IN ('planned', 'missed') THEN NULL ELSE went END, revision = revision + 1, updated = ?6 WHERE id = ?1 AND (day <> ?2 OR sport <> ?3 OR state <> ?5 OR held = 0)").bind(s.id, day, d.sport, r.version, state, +c.now));
  }
  await together(db, all);
}

/** The id a recorded ride goes by, from the moment it starts: `itm_ride-`, when it began in ms, and the first twelve of a hash of whose it is. */
export const RIDE_ID = /^itm_ride-(\d{12,14})-[\w]{1,40}$/;
export const arriveViews: Pick<Handlers<'core', Env>, 'fitness.add'> = {
  async 'fitness.add'(c) {
    const { name, by, id, ...q } = c.query, start = id && RIDE_ID.exec(id)?.[1]; if (id && !start) throw new Refused('bad_request', 'That id should be itm_ride-, when it began, and whose it is.', { field: 'id' });
    // (it was meant for whoever recorded it, and this isn't them: another tab signed someone else in while it was on its way. Their device keeps it until they're back)
    if (id && !id.endsWith(`-${(await shaOf(new TextEncoder().encode(c.actor.account))).slice(0, 12)}`)) throw new Refused('signed_out'); if (id && await c.env.DB.prepare('SELECT 1 FROM items WHERE id = ?1 AND owner <> ?2').bind(id, c.actor.account).first()) throw new Refused('bad_request', 'That id is taken.', { field: 'id' });
    const all = await bodyOf(c.raw), { came } = await inTurn(async () => recorded(c, { source: 'inflite', ref: start ? `i${start}` : '', recording: { bytes: await all(), kind: 'zip', name }, own: { ...q, by, ...(id ? { id } : {}) } }, {}));
    const of = (...how: Arrived['how'][]) => [...new Set(came.flatMap((x) => x.id && how.includes(x.how) ? [x.id] : []))], added = of('new');
    const had = of('joined', 'changed', 'same', 'removed').filter((x) => !added.includes(x));
    // (one that's kept in a space an app wasn't given is there already all the same, but which it is isn't said)
    return { added, already: c.actor.spaces === undefined ? had : await said(c.env.DB, c.actor, had), unread: came.flatMap((x) => x.how === 'unread' ? [{ name: x.name || name, say: x.say ?? NOT_ONE }] : []), kept: came.find((x) => x.kept)?.kept ?? null };
  },
};
