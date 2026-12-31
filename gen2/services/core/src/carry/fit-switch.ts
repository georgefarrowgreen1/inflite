// The switch: what was copied becomes what they have. Each ride keeps the item it always had, whoever had made one of it; what's
// planned keeps its place in the diary; and what they'd chosen is written down. It goes a step at a time, each safe to do twice,
// and the last is the one that shows it: until then everything answers as it did.
import { Refused, type AnswerOf } from '@inflite/contract';
import { measured, sameAs, usedOn, type Outing } from '@inflite/fit';
import { chunks, hashText, together } from '@inflite/server';
import { broke, type Ctx } from '../env.ts';
import { follow } from '../fitness/arrive.ts';
import { letGo } from '../fitness/bytes.ts';
import { FITNESS } from '../fitness/home.ts';
import { nightIn } from '../fitness/nights.ts';
import { sharesJoined } from '../fitness/shares.ts';
import { REACH, known, numbersFor, saidOf, save, settle, steadily, usedOf, wroteOf, type Fit, type Known, type Said, type Saving, type Src } from '../fitness/work.ts';
import { unmade, type Came } from '../homes.ts';
import { said as line } from '../journal.ts';
import { commit, dataOf, detachQuietly, emptied, findAll, journalled, laid, linksOf, type Row, type Write } from '../store.ts';
import { count } from '../views/say.ts';
import { dayAt, daysFrom } from '../views/when.ts';
import { behindSaid, late, nameOf, numbersOf, sides, thrownAway, zoneFor, type Go } from './fit-copy.ts';
import { hands } from './hands.ts';
import { made, putSessions, restOf, shaped, staying, workoutThere, writeRest, type Made, type OneRace, type OneSession, type Rest } from './fit-rest.ts';
import { AREA, HIDDEN, blank, hidden, keep, mark, moreOf, rawOf, rowsOf, sure, type ActMore, type Counted, type TwinMore } from './fit-rows.ts';
import { setUsualThere, usualThere, type Act, type C, type Level } from './fit-there.ts';
import type { Carried } from './run.ts';

type Answer = AnswerOf<'carry.run'>;
const LOT = 200, busy = () => new Refused('busy', undefined, { retry: 5 });
/** Places that make an item of what was done. */
export const CONNECTED = [FITNESS, 'strava', 'garmin', 'wahoo', 'apple-health'], FETCHED = new Set(['garmin', 'wahoo', 'strava']);
const key = (source: string, ref: string) => `${source}\n${ref}`, j = JSON.stringify;

/** What still has to happen first, in words, or null. */
export async function ready(g: Pick<Go, 'db' | 'me'>): Promise<string | null> { const n = await g.db.prepare('SELECT count(*) AS n FROM outbox WHERE account = ?1 AND connector = ?2').bind(g.me, FITNESS).first<number>('n') ?? 0; return n ? `${count(n, 'change')} made here ${n === 1 ? 'hasn’t' : 'haven’t'} reached the older InFlite yet.` : null; }

/* ---- the same ride, from several places ---- */
interface Group { mine: Known | null; rows: Carried[]; beside: Known[] }
const DATA = ['sport', 'minutes', 'distance', 'climb', 'effort', 'load', 'power', 'heart', 'indoor', 'notes', 'outside'] as const;
const fieldsOf = (r: Row) => { const d = dataOf<'activity'>(r); return JSON.parse(j({ title: r.title, starts: r.starts ?? undefined, ends: r.ends ?? undefined, ...Object.fromEntries(DATA.map((k) => [k, d[k]])) })) as Record<string, unknown>; };
/** What a service had said of a ride, as far as the item it made still says it. */
const saysOf = (r: Row): Said => { const d = dataOf<'activity'>(r), secs = r.starts !== null && r.ends !== null && r.ends > r.starts ? (r.ends - r.starts) / 1000 : undefined; return JSON.parse(j({ title: r.title || undefined, start: r.starts ?? undefined, secs, moving: d.minutes === undefined ? secs : secs !== undefined && Math.round(secs / 60) === Math.round(d.minutes) ? secs : d.minutes * 60, sport: d.sport, indoor: d.indoor, metres: d.distance, climb: d.climb, power: d.power, heart: d.heart, effort: d.effort, notes: d.notes, page: d.outside, ...(r.source === 'garmin' && d.load !== undefined ? { detail: { garmin: d.load } } : r.source === 'wahoo' && d.load !== undefined ? { detail: { tss: d.load } } : {}) })) as Said; };
const outingOf = (r: Row): Outing => { const d = dataOf<'activity'>(r); return { sport: d.sport, start: r.starts ?? 0, secs: r.starts !== null && r.ends !== null ? (r.ends - r.starts) / 1000 : (d.minutes ?? 0) * 60, from: [r.source === FITNESS ? nameOf(r.ref!)[0] : r.source] }; };
const sourceOf = (r: Row): [string, string] => r.source === FITNESS ? nameOf(r.ref!) : [r.source, r.ref!];
/** Items of theirs that point at any of these. */
async function pointing(db: D1Database, ids: string[]): Promise<Map<string, Row[]>> { const { results } = await db.prepare('SELECT l.other AS at_, i.* FROM links l JOIN items i ON i.id = l.item WHERE l.other IN (SELECT value FROM json_each(?1)) AND i.deleted IS NULL').bind(j(ids)).all<Row & { at_: string }>(), out = new Map<string, Row[]>(); for (const { at_, ...r } of results) out.set(at_, [...out.get(at_) ?? [], r]); return out; }
export const cameRow = (r: Row, item: string, version: number, now: number, o: Partial<Came> = {}): Came => ({ account: r.owner, source: r.source, ref: r.ref!, item, version, mark: r.mark, chip: r.chip, readonly: r.readonly, settled: 0, gone: 0, missing: null, at: now, ...o });
const CAME = ['account', 'source', 'ref', 'item', 'version', 'mark', 'chip', 'readonly', 'settled', 'gone', 'missing', 'at'];
export const putCame = (db: D1Database, rows: Came[]): D1PreparedStatement[] => [...chunks(rows, 500)].map((l) => db.prepare(`INSERT INTO came (${CAME.join(', ')}) SELECT ${CAME.map((k) => `json_extract(w.value, '$.${k}')`).join(', ')} FROM json_each(?1) w WHERE true ON CONFLICT (account, source, ref) DO UPDATE SET ${CAME.slice(3).map((k) => `${k} = excluded.${k}`).join(', ')}`).bind(j(l)));
/** An item with nothing left in it, and never in the Bin, where it would look like something they'd thrown away. */
const away = (r: Row, now: number): Row => ({ ...r, ...emptied(r.type), source: 'inflite', ref: null, mark: null, chip: null, readonly: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, because: null, version: r.version + 1, updated: now, deleted: now, gone: now });

/** What's said already of each of these names, by whichever ride it's said of. */
async function saidBy(db: D1Database, me: string, names: [string, string][]): Promise<Map<string, Src>> { return names.length ? new Map((await db.prepare("SELECT s.* FROM fit_sources s JOIN json_each(?2) w ON s.source = json_extract(w.value, '$[0]') AND s.ref = json_extract(w.value, '$[1]') WHERE s.account = ?1").bind(me, j(names)).all<Src>()).results.map((s) => [key(s.source, s.ref), s])) : new Map(); }

/** Each group becomes one ride: InFlite's own, with every place that has it said beside it. */
async function joined(g: Go, groups: Group[]): Promise<void> {
  const { c, db, me } = g, now = +c.now, all = groups.flatMap((x) => [...x.mine ? [x.mine.row.id] : [], ...x.beside.map((k) => k.row.id)]), to = await pointing(db, all), nums = await numbersFor(c, me), said = await saidBy(db, me, groups.flatMap((x) => x.beside.filter((k) => k.row.ref !== null && k.row.source !== 'inflite').map((k) => sourceOf(k.row)))), W = new Map<string, Write>(), save1: Saving = { steps: [] }, steps = save1.steps, srcs: { now: Src; was: Src | null }[] = [], came: Came[] = [], twins: Carried[] = [], after: D1PreparedStatement[] = [], over: Fit[] = [], freed: string[] = [], nobody: string[] = [], one = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v);
  const counts = (k: Known) => Number(linksOf(k.row).length > 0 || k.row.space !== k.row.owner || !!dataOf<'activity'>(k.row).route || to.has(k.row.id)), won: { id: string; lost: Known[]; first: Row }[] = [];
  for (const { mine, rows, beside } of groups) {
    const seen = [...mine && !hidden(mine.row) ? [mine] : [], ...beside], k = seen.sort((a, b) => counts(b) - counts(a) || a.row.created - b.row.created || Number(b === mine) - Number(a === mine) || (a.row.id < b.row.id ? -1 : 1))[0] ?? mine!, id = k.row.id, fits = mine ?? [...beside].sort((a, b) => Number(!!b.fit) - Number(!!a.fit))[0]!, old = fits.fit, act = rows[0] ? rawOf<Act>(rows[0]) : null, lost = [...mine ? [mine] : [], ...beside].filter((x) => x !== k), named = [k, ...lost].filter((x) => x.row.source !== 'inflite' && x.row.ref !== null);
    // everywhere it's known: what the copy wrote, and each service that had made an item of it
    let sources = (mine?.sources ?? []).map((s): Src => ({ ...s, item: id })); const read = !!old?.streams;
    for (const x of [k, ...lost]) if (x !== mine) for (const s of x.sources) if (!sources.some((y) => key(y.source, y.ref) === key(s.source, s.ref))) sources.push({ ...s, item: id, ...(s.file === 'had' && !s.key && x.fit !== old ? { file: 'passed' as const } : {}) });
    for (const x of named) { const [source, ref] = sourceOf(x.row), had = sources.find((s) => key(s.source, s.ref) === key(source, ref)); if (had) { if (x.row.source !== FITNESS && had.mark === null) sources = sources.map((s) => s === had ? { ...s, mark: x.row.mark } : s); continue; } sources.push({ account: me, source, ref, item: id, said: j(x.row.source === FITNESS ? { ...saysOf(x.row), older: true } : saysOf(x.row)), mark: x.row.source === FITNESS ? null : x.row.mark, gone: null, file: !read && FETCHED.has(source) && x.row.source !== FITNESS ? 'wanted' : 'none', tries: 0, due: null, key: null, kind: null, size: 0, sha: null, at: now }); }
    // (Strava only has what a watch sent it, so its copy is asked for when nobody else has the recording)
    sources = sources.map((s) => s.source === 'strava' && s.file === 'wanted' && sources.some((x) => x.source !== 'strava' && x.file === 'wanted') ? { ...s, file: 'none' } : s);
    // (nobody could change what they could only read, so nothing on it is theirs, but for whether it was indoors. On any other, it's what isn't as its source left it)
    const wrote = old && (k !== fits || k.row.readonly) ? j({ ...fieldsOf(k.row), ...(wroteOf(old).apart ? { apart: true } : {}), ...(k.row.source === FITNESS && act ? { indoor: act.indoor || undefined } : {}) }) : old?.wrote, more = rows.map(moreOf), review = more.map((m) => m.review).find(Boolean), fit = old && { ...old, item: id, wrote: wrote!, effort: old.effort ?? k.fit?.effort ?? review?.effort ?? null };
    const s = await settle(c, me, act ? numbersOf(act) : nums, { id, was: k.row, fit: fit ?? null, sources, set: { ...(fit?.was ? { was: fit.was } : {}), ...(review?.notes && k.row.space === k.row.owner ? { notes: review.notes } : {}), ...(!fit && review?.effort && k.row.space === k.row.owner ? { effort: review.effort } : {}) } });
    const row: Row = { ...s.row, version: k.row.version + 1, updated: now }; if (row.source !== 'inflite' || row.readonly) detachQuietly(row); W.set(id, { was: k.row, now: row }); s.before = k.fit; s.fit.updated = Math.max(now, (k.fit?.updated ?? 0) + 1, s.fit.updated);
    // (`save` writes a step's item only when what it says has changed, and here who has it does: so they're written beside it)
    steps.push({ ...s, was: k.row, row: k.row });
    for (const n of sources) { const w = [...mine?.sources ?? [], ...k.sources, ...lost.flatMap((x) => x.sources)].find((x) => key(x.source, x.ref) === key(n.source, n.ref)) ?? said.get(key(n.source, n.ref)) ?? null; if (!w || j(w) !== j(n)) srcs.push({ now: { ...n, at: now }, was: w }); }
    for (const x of [k, ...lost]) if (x.fit && x.fit !== old) freed.push(...[x.fit.file, x.fit.streams].flatMap((f) => f ?? []));
    if (old && fits !== k) { over.push(old); after.push(...s.bests ? [] : [one('DELETE FROM fit_bests WHERE item = ?1', id), one('UPDATE OR IGNORE fit_bests SET item = ?2 WHERE item = ?1', fits.row.id, id)]); }
    for (const x of lost) { if (x.fit && x.fit !== old) over.push(x.fit); if (x.fit) after.push(...sharesJoined(db, x.row.id, id), one('UPDATE OR IGNORE fit_sends SET item = ?2 WHERE item = ?1', x.row.id, id), one('UPDATE fit_sessions SET activity = ?2, revision = revision + 1 WHERE activity = ?1', x.row.id, id), ...['fit_sends', 'fit_bests', 'fit_activities'].map((t) => one(`DELETE FROM ${t} WHERE item = ?1`, x.row.id))); }
    came.push(...named.map((x) => cameRow(x.row, id, row.version, now))); won.push({ id, lost, first: k.row });
    after.push(...keep(db, me, rows.map((r) => ({ ...r, item: id, here: row.version }))));
  }
  // what pointed at one that goes points at the one that stays, and what that one pointed at does too
  const into = new Map(won.flatMap((w) => w.lost.map((x) => [x.row.id, w.id] as const))), swapped = (v: string) => { let s = v; for (const [a, b] of into) if (s.includes(a)) s = s.replaceAll(j(a), j(b)); return s; };
  for (const { id, lost } of won) for (const x of lost) {
    if (hidden(x.row) && x.row.id.startsWith(HIDDEN)) { nobody.push(x.row.id); continue; }
    const its = (to.get(x.row.id) ?? []).filter((r) => !into.has(r.id)), stays = W.get(id)!.now, had = linksOf(stays), both: string[] = [], data: string[] = [];
    for (const r of its) { const w = W.get(r.id) ?? { was: r, now: { ...r, version: r.version + 1, updated: now } }; if (linksOf(w.now).includes(id)) both.push(r.id); if (w.now.data.includes(x.row.id)) data.push(r.id); w.now.links = j([...new Set(JSON.parse(swapped(w.now.links)) as string[])].filter((l) => l !== r.id)); w.now.data = swapped(w.now.data); W.set(r.id, w); }
    const gave = linksOf(x.row).map((l) => into.get(l) ?? l).filter((l) => l !== id && !had.includes(l)); stays.links = j([...had.map((l) => into.get(l) ?? l), ...gave].filter((l, i, a) => l !== id && a.indexOf(l) === i).slice(0, 200)); W.set(x.row.id, { was: x.row, now: away(x.row, now) });
    twins.push(blank(c, 'twin', x.row.id, x.row, { item: id, state: 'here', more: j({ links: its.map((r) => r.id), both, data, gave, sources: x.row.ref !== null && x.row.source !== 'inflite' ? [sourceOf(x.row)] : x.sources.map((s) => [s.source, s.ref]), fit: { effort: x.fit?.effort ?? null, gear: x.fit?.gear ?? null, wrote: x.fit?.wrote ?? j(fieldsOf(x.row)), device: x.fit?.device ?? null, was: x.fit?.was ?? null }, came: true } satisfies TwinMore & { both: string[]; data: string[]; gave: string[] }) }));
  }
  const writes = [...W.values()]; await save(c, me, { nums, steps, writes, sources: srcs, beside: over, freed, also: [...after, ...nobody.length ? [one('DELETE FROM items WHERE deleted IS NOT NULL AND id IN (SELECT value FROM json_each(?1))', j(nobody))] : [], ...unmade(db, writes), ...putCame(db, came), ...keep(db, me, twins)] }); await letGo(c.env, freed);
}
/** What their services had put in the diary about then, each by itself. */
async function around(g: Go, from: number, to: number): Promise<Row[]> { return (await g.db.prepare("SELECT * FROM items WHERE owner = ?1 AND type = 'activity' AND deleted IS NULL AND ref IS NOT NULL AND source IN (SELECT value FROM json_each(?2)) AND json_extract(data, '$.done') = 1 AND starts BETWEEN ?3 AND ?4 ORDER BY starts, id").bind(g.me, j(CONNECTED), from, to).all<Row>()).results; }
/** Puts each of these with the ride it is. */
function place(groups: Group[], all: Known[], exact: (k: Known) => Group | null | undefined): Known[] {
  const outs = groups.map((x) => { const f = x.mine!.fit!; return { x, start: f.start, sport: f.sport, secs: (JSON.parse(f.sums) as { secs?: number }).secs ?? f.seconds, from: x.mine!.sources.map((s) => s.source).filter((s) => s !== 'older') }; }), rest: Known[] = [], left: Known[] = [];
  for (const k of all) { const x = exact(k); if (x === null) continue; if (x) { x.beside.push(k); const o = outs.find((y) => y.x === x)!; o.from.push(...outingOf(k.row).from as string[]); } else rest.push(k); }
  for (const k of rest) { const it = outingOf(k.row), o = sameAs(it, outs); if (o) { o.x.beside.push(k); o.from.push(...it.from as string[]); } else left.push(k); } return left;
}
async function activities(g: Go): Promise<boolean> {
  const { db, me } = g; return steadily(async () => {
    const lot = await rowsOf(db, me, ['activity'], `AND state = 'copied' AND here IS NULL ORDER BY there, ref LIMIT ${LOT}`); if (!lot.length) return true;
    // (a pair that begins together is never split between two lots)
    const last = lot.at(-1)!; for (const r of await rowsOf(db, me, ['activity'], `AND state = 'copied' AND here IS NULL AND there BETWEEN ?3 AND ?4`, last.there, last.there + 2 * REACH)) if (!lot.some((x) => x.ref === r.ref)) lot.push(r);
    const here = await known(db, lot.flatMap((r) => r.item ?? [])), groups = new Map<string, Group>(); for (const r of lot) { const k = here.get(r.item!); if (!k?.fit) throw new Refused('changed_elsewhere'); const x = groups.get(r.item!) ?? { mine: k, rows: [], beside: [] }; x.rows.push(r); groups.set(r.item!, x); }
    const near = (await around(g, lot[0]!.there - REACH, Math.max(...lot.map((r) => r.there)) + REACH)).filter((r) => !groups.has(r.id)), names = near.map((r) => r.source === FITNESS ? r.ref! : sourceOf(r)).map((n) => typeof n === 'string' ? n : null), all = [...(await known(db, near.map((r) => r.id))).values()];
    // (one that's a ride's own there, by its number, is that ride's, and waits for it if it isn't in this lot)
    const { results: owned } = await db.prepare(`SELECT ref, item, json_extract(more, '$.src[0]') AS s, json_extract(more, '$.src[1]') AS r FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND state IN ('copied', 'here') AND (ref IN (SELECT value FROM json_each(?2)) OR (json_extract(more, '$.src[0]'), json_extract(more, '$.src[1]')) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?3)) OR item IN (SELECT value FROM json_each(?4)))`).bind(me, j(names.filter(Boolean)), j(near.map(sourceOf)), j(near.map((r) => r.id))).all<{ ref: string; item: string; s: string; r: string }>();
    // (and so is one that was joined to it the last time they were here, before they went back)
    const said = await saidBy(db, me, all.map((k) => sourceOf(k.row)));
    place([...groups.values()], all, (k) => { const [s, r] = sourceOf(k.row), was = said.get(key(s, r))?.item; if (was && was !== k.row.id && groups.has(was)) return groups.get(was); const o = owned.find((x) => x.item === k.row.id || (k.row.source === FITNESS ? x.ref === k.row.ref : x.s === s && x.r === r)); return !o ? undefined : o.item === k.row.id ? null : groups.get(o.item) ?? null; });
    await joined(g, [...groups.values()]); return false;
  }, busy);
}
/** Rides only a service here had, and nobody in the older one: joined among themselves, and InFlite's from now on. (Apple Health's nights are kept as things done too, and aren't rides: `nights` has those) */
export async function others(g: Go): Promise<boolean> {
  const { db, me } = g; return steadily(async () => {
    const { results } = await db.prepare(`SELECT * FROM items WHERE owner = ?1 AND type = 'activity' AND deleted IS NULL AND ref IS NOT NULL AND source IN (SELECT value FROM json_each(?2)) AND json_extract(data, '$.done') = 1 AND NOT (source = 'apple-health' AND ref LIKE 'night:%') ORDER BY starts, id LIMIT ${LOT}`).bind(me, j(CONNECTED)).all<Row>(); if (!results.length) return true;
    const lastStart = results.at(-1)!.starts, all = [...(await known(db, results.map((r) => r.id))).values()].sort((a, b) => (a.row.starts ?? 0) - (b.row.starts ?? 0)), full = results.length === LOT, groups: Group[] = [], outs: (Outing & { x: Group })[] = [], said = await saidBy(db, me, all.map((k) => sourceOf(k.row))), owners = await known(db, [...new Set([...said.values()].map((s) => s.item))]), at = (id: string) => groups.find((x) => x.mine?.row.id === id || x.beside.some((k) => k.row.id === id));
    for (const k of all) {
      // (joined to another the last time, and still said of that one: it's that one's again, if it's still to be seen)
      const own = said.get(key(...sourceOf(k.row)))?.item, of = own && own !== k.row.id ? owners.get(own) : undefined; if (of && of.row.deleted === null) { let x = at(of.row.id); if (!x) { x = { mine: of, rows: [], beside: [] }; groups.push(x); outs.push({ ...outingOf(of.row), from: of.sources.map((s) => s.source), x }); } x.beside.push(k); continue; } if (at(k.row.id)) continue;
      const it = outingOf(k.row), o = k.row.starts === null ? null : sameAs(it, outs); if (o) { o.x.beside.push(k); (o.from as string[]).push(...it.from as string[]); } else { const x: Group = { mine: null, rows: [], beside: [k] }; groups.push(x); if (k.row.starts !== null) outs.push({ ...it, x }); } }
    // (those that begin last may have a twin in the next lot, so they wait for it)
    const now = full && lastStart !== null ? groups.filter((x) => ((x.mine ?? x.beside[0]!).row.starts ?? 0) < lastStart - REACH) : groups; await joined(g, now.length ? now : groups); return false;
  }, busy);
}

/* ---- what else had put things in the diary ---- */
export async function nights(g: Go): Promise<boolean> {
  const { c, db, me } = g, now = +c.now; return steadily(async () => {
    const { results } = await db.prepare(`SELECT * FROM items WHERE owner = ?1 AND source = 'apple-health' AND ref LIKE 'night:%' AND deleted IS NULL LIMIT ${LOT}`).bind(me).all<Row>(); if (!results.length) return true; const writes = results.map((r): Write => ({ was: r, now: away(r, now) })), read = results.map(nightIn).filter((n) => /^\d{4}-\d\d-\d\d$/.test(n.day) && (n.hrv ?? n.rest ?? n.minutes) !== null); await commit(db, writes, [
      db.prepare("INSERT INTO fit_nights (account, day, source, hrv, rest, minutes, at) SELECT ?1, json_extract(value, '$.day'), 'apple-health', json_extract(value, '$.hrv'), json_extract(value, '$.rest'), json_extract(value, '$.minutes'), ?3 FROM json_each(?2) WHERE true ON CONFLICT DO NOTHING").bind(me, j(read), now), ...putCame(db, results.map((r) => cameRow(r, r.id, r.version + 1, now))), ...keep(db, me, results.map((r) => blank(c, 'night', r.id, r, { item: r.id, state: 'here', here: r.version + 1 })))]); for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); return false;
  }, busy);
}

/* ---- the plan, and all they'd set ---- */
const dayOfRow = (r: Row, zone: string) => r.starts !== null ? dayAt(zone, r.starts) : r.all_day;
const lasts = (minutes: number | undefined) => [{ kind: 'steady', secs: Math.min(86400, Math.max(60, Math.round((minutes ?? 60) * 60))), from: .65 }];
async function plan(g: Go, r: Rest, m: Made): Promise<boolean> {
  // (`again`: it's been done, and only what somewhere has called its own since is to do: everything else is here, and would be here twice)
  const { c, db, me, zone } = g, now = +c.now, today = dayAt(zone, now), again = !!g.kept.planned, id = async (...x: unknown[]) => (await hashText(j([g.kept.id, ...x]))).slice(0, 32); await steadily(async () => {
    const { results: items } = await db.prepare("SELECT * FROM items WHERE owner = ?1 AND type = 'activity' AND source = ?2 AND ref IS NOT NULL").bind(me, FITNESS).all<Row>(), { results: before } = await db.prepare(`SELECT * FROM items WHERE owner = ?1 AND (id IN (SELECT id FROM fit_sessions WHERE account = ?1) OR id IN (SELECT item FROM fit_races WHERE account = ?1 AND item IS NOT NULL))`).bind(me).all<Row>(), known1 = new Map(before.map((x) => [x.id, x]));
    const writes: Write[] = [], sessions = new Map<string, OneSession>(), came: Came[] = [], races: (OneRace & { item: string | null })[] = [], gone: Carried[] = [], taken = new Set<string>(), given = new Map(m.given.map((x) => [x.day, x])), ftp = r.set.data.profile?.ftp, times = new Set(r.times.map((t) => t.day)), { results: did } = await db.prepare(`SELECT a.item, a.day, a.sport, a.seconds, a.session, k.ref FROM fit_activities a JOIN items i ON i.id = a.item LEFT JOIN carried k ON k.account = a.account AND k.area = '${AREA}' AND k.kind = 'activity' AND k.item = a.item WHERE a.account = ?1 AND (i.deleted IS NULL OR i.gone IS NOT NULL)`).bind(me).all<{ item: string; day: string; sport: string; seconds: number; session: string | null; ref: string | null }>(), used = new Map<string, string>();
    const session = (x: Partial<OneSession> & Pick<OneSession, 'id' | 'day' | 'sport' | 'workout'>): OneSession => { const s: OneSession = { account: me, why: null, eased: null, by: 'older', held: 0, placed: null, state: 'planned', given: null, activity: null, went: null, revision: 1, made: now, updated: now, ...x }; sessions.set(s.id, s); return s; };
    const own = (was: Row): Row => { const n: Row = { ...was, version: was.version + 1, updated: now }; detachQuietly(n); writes.push({ was, now: n }); came.push(cameRow(was, was.id, n.version, now, { gone: Number(was.deleted !== null) })); return n; };
    const fresh = (iid: string, title: string, day: string, when: { starts: number; ends: number } | null, data: Record<string, unknown>): Row => { const was = known1.get(iid) ?? null, n = laid(c, { type: 'activity', title, ...(when ? { starts: new Date(when.starts).toISOString(), ends: new Date(when.ends).toISOString() } : { allDay: day }), data } as never, iid, me); if (was) Object.assign(n, { version: was.version + 1, created: was.created }); writes.push({ was, now: n }); return n; };
    const done = (s: OneSession, minutes: number, ref: string | null) => { const free = did.filter((a) => !used.has(a.item) && (!again || a.session === null || a.session === s.id)), a = (ref && free.find((x) => x.ref === ref)) || free.filter((x) => x.day === s.day && x.sport === s.sport).sort((x, y) => Math.abs(x.seconds / 60 - minutes) - Math.abs(y.seconds / 60 - minutes))[0]; if (!a) return; used.set(a.item, s.id); s.activity = a.item; if (s.state === 'planned' || s.state === 'missed') s.state = 'done'; s.given ??= s.workout; };
    for (const was of items) {
      // (what they've taken out of the diary stays out, and is nobody else's to bring back)
      const [kind, ref] = [was.ref!.slice(0, was.ref!.indexOf(':')), was.ref!.slice(was.ref!.indexOf(':') + 1)]; if (was.deleted !== null) { own(was); continue; } if (kind !== 'plan' && kind !== 'offer') { own(was); continue; }
      const day = dayOfRow(was, zone) ?? ref, d = dataOf<'activity'>(was), aim = m.races.find((x) => x.aim && x.day === day); if (kind === 'plan' && was.readonly && d.effort === 'Event') { const n = own(was); if (aim && !taken.has(aim.id)) { taken.add(aim.id); races.push({ ...aim, item: n.id }); } continue; }
      if (kind === 'plan' && day >= today && m.swaps.get(day) === null) { writes.push({ was, now: away(was, now) }); came.push(cameRow(was, was.id, was.version + 1, now)); gone.push(blank(c, 'night', was.id, was, { item: was.id, state: 'here', here: was.version + 1 })); continue; }
      // (what they chose for the day stands over what had been asked of them, as it did there, unless they've said how that went)
      const n = own(was), offer = kind === 'offer' ? r.set.offers.find((o) => o.id === ref) : undefined, asked = kind === 'plan' ? given.get(ref) : undefined, swap = kind === 'plan' ? m.swaps.get(ref) ?? m.swaps.get(day) : undefined; if (asked) given.delete(ref);
      const chose = swap && !asked?.went ? workoutThere(swap, m.own, ftp) : null, w = chose ?? asked?.workout ?? shaped({ id: 'older', sport: d.sport, kind: d.effort ?? '', name: was.title, steps: lasts(d.minutes ?? (was.starts !== null && was.ends !== null ? (was.ends - was.starts) / 60e3 : undefined)) })!, s = session({ id: n.id, day, sport: d.sport, workout: j(w), why: d.notes ?? null, held: Number(kind === 'offer' || !!swap || times.has(ref) || times.has(day)), placed: n.version, by: offer?.role === 'today' && !offer.who ? 'rule' : 'older', state: asked?.state ?? 'planned', went: asked?.went ? j(asked.went) : null, given: asked || day <= today ? j(w) : null, made: was.created });
      if (day <= today) done(s, d.minutes ?? 60, asked?.activity ?? null); if (day < today && s.state === 'planned') s.state = 'missed';
    }
    if (!again) {
      // what was asked of them on other days, long over or never in the diary here
      for (const x of given.values()) { const s = session({ id: x.id, day: x.day, sport: x.workout.sport, workout: j(x.workout), given: j(x.workout), went: x.went ? j(x.went) : null, state: x.state, made: x.made }); if (x.state !== 'skipped') done(s, 60, x.activity); if (x.day < today && s.state === 'planned') s.state = 'missed'; if (x.day >= today && !x.went) sessions.delete(s.id); }
      // days further off than the diary here had been told of, and days off
      for (const [day, swap] of m.swaps) {
        if ([...sessions.values()].some((s) => s.day === day && s.by !== 'rule' && s.placed !== null) || races.some((x) => x.day === day)) continue; if (swap === null) { const w = { id: 'rest', sport: 'ride', kind: 'Rest', name: 'Rest day', about: '', steps: [] }; session({ id: `itm_rest1-${await id('rest', day)}`, day, sport: 'ride', workout: j(w), held: 1 }); continue; }
        const w = workoutThere(swap, m.own, ftp), t = r.times.find((x) => x.day === day); if (!w) continue; const { minutes } = measured(w, usedOn(m.numbers, day)), n = fresh(`itm_sw1-${await id('swap', day)}`, w.name, day, t ? { starts: t.start, ends: t.stop } : null, { sport: w.sport, planned: true, minutes: Math.min(2880, Math.max(1, minutes)), ...(w.kind ? { effort: w.kind } : {}) }); session({ id: n.id, day, sport: w.sport, workout: j(w), held: 1, placed: n.version });
      }
      for (const o of r.set.offers) if (o.state === 'yes' && o.stop > now && !items.some((x) => x.ref === `offer:${o.id}`)) { const day = dayAt(zone, o.start), sport = shaped({ sport: o.sport ?? 'ride', steps: lasts(60) })!.sport, title = (o.who ? `${o.name || 'Ride'} with ${o.who}` : o.name) || 'Ride', n = fresh(`itm_of1-${await id('offer', o.id)}`, title, day, { starts: o.start, ends: o.stop }, { sport, planned: true }); session({ id: n.id, day, sport, workout: j(shaped({ id: 'older', sport, name: title, steps: lasts((o.stop - o.start) / 60e3) })), held: 1, placed: n.version, by: o.role === 'today' && !o.who ? 'rule' : 'older', given: day === today ? j(shaped({ id: 'older', sport, name: title, steps: lasts((o.stop - o.start) / 60e3) })) : null }); }
      // (a race still to come is a day in the diary, whether or not the older plan had got as far as it)
      for (const x of m.races) { if (taken.has(x.id)) continue; if (x.day < today) { const at = x.data.starts ? Date.parse(x.data.starts) : null, a = at === null ? undefined : await db.prepare('SELECT item FROM fit_activities WHERE account = ?1 AND start BETWEEN ?2 AND ?3 ORDER BY abs(start - ?4) LIMIT 1').bind(me, at - 15 * 60e3, at + 15 * 60e3, at).first<string>('item'); races.push({ ...x, item: null, ...(x.data.result && a ? { data: { ...x.data, result: { ...x.data.result, activity: a } } } : {}) }); continue; } const n = fresh(`itm_rd1-${await id('race', x.id)}`, x.name, x.day, x.data.starts ? { starts: Date.parse(x.data.starts), ends: Date.parse(x.data.starts) + (x.data.target ?? 3600) * 1000 } : null, { sport: 'ride', planned: true, effort: 'Race' }); races.push({ ...x, item: n.id }); }
    }
    // (and what they said they'd been doing, on a ride no session has claimed)
    const pairs = [...used].map(([a, s]) => [a, s]); await commit(db, writes, [...unmade(db, writes), ...putCame(db, came), ...keep(db, me, gone), ...putSessions(db, [...sessions.values()]), ...again ? races.map((x) => db.prepare('UPDATE fit_races SET item = ?2 WHERE id = ?1').bind(x.id, x.item)) : writeRest(db, me, m, races, now), db.prepare("UPDATE fit_activities SET session = json_extract(w.value, '$[1]'), updated = max(updated + 1, ?2) FROM json_each(?1) w WHERE item = json_extract(w.value, '$[0]')").bind(j(pairs), now), mark(db, me, { kept: { ...g.kept, step: 'extra', planned: true } })]);
    for (const w of writes) c.touch(w.now.space, 'items', w.now.seq);
  }, busy); Object.assign(g.kept, { step: 'extra', planned: true }); return false;
}
/** The route they'd planned, and outings to come: each file's own to do, and each in a write of its own, as they may be of a session's item. */
async function extra(g: Go, r: Rest): Promise<boolean> {
  const { c, db, me } = g, now = +c.now;
  await steadily(async () => {
    for (const row of r.route) {
      if (row.state !== 'copied' && row.state !== 'here') continue; const b = await hands.route.bringRoute(c, row), at = b.hold ? b.writes.find((w) => w.now.id === b.hold)?.now ?? (await findAll(db, [b.hold])).get(b.hold) : undefined, d = at && dataOf<'activity'>(at);
      await commit(db, b.writes, [...unmade(db, b.writes), ...keep(db, me, [b.row]), ...at && d ? [db.prepare("UPDATE fit_sessions SET held = 1, placed = ?2, revision = revision + 1, updated = ?3 WHERE id = ?1").bind(at.id, at.version, now), db.prepare("INSERT INTO fit_sessions (id, account, day, sport, workout, by, held, placed, made, updated) SELECT ?1, ?2, ?3, ?4, ?5, 'older', 1, ?6, ?7, ?7 WHERE NOT EXISTS (SELECT 1 FROM fit_sessions WHERE id = ?1)").bind(at.id, me, dayOfRow(at, g.zone) ?? dayAt(g.zone, now), d.sport, j(shaped({ id: 'older', sport: d.sport, name: at.title, steps: lasts(d.minutes) })), at.version, now)] : []]); for (const w of b.writes) c.touch(w.now.space, 'items', w.now.seq);
    }
  }, busy);
  if (r.outings.length) await steadily(async () => { const b = await hands.outings.bringOutings(c, r.outings); await commit(db, b.writes, [...unmade(db, b.writes), ...keep(db, me, b.rows)]); for (const w of b.writes) c.touch(w.now.space, 'items', w.now.seq); }, busy); return true;
}

/* ---- the one that shows it ---- */
export const HOME = 'INSERT INTO homes (account, part, at, back, was) VALUES (?1, ?2, ?3, NULL, json_patch(\'{}\', ?4)) ON CONFLICT (account, part) DO UPDATE SET at = excluded.at, back = NULL, was = json_patch(homes.was, ?4)';
/** An item that some place still calls its own: one of their connections, or the older one, spoke while this was going on. */
export const SPOKE = `SELECT 1 FROM items WHERE owner = ?1 AND type = 'activity' AND deleted IS NULL AND ref IS NOT NULL AND (source = '${FITNESS}' OR source IN (SELECT value FROM json_each(?2)) AND (json_extract(data, '$.done') = 1 OR ref LIKE 'night:%'))`;
async function last(g: Go): Promise<boolean> {
  const { c, db, me } = g, now = +c.now, wait = await ready(g); if (wait) throw busy();
  // (then those steps are taken again, for that)
  if (await db.prepare(`${SPOKE} LIMIT 1`).bind(me, j(CONNECTED)).first()) { g.kept.step = 'others'; await mark(db, me, { kept: g.kept }).run(); return false; }
  await thrownAway(g); const s = await sides(g); if (s.activities[0] !== s.activities[1] || s.files[0] !== s.files[1]) throw new Refused('cannot', `${count(s.activities[0] - s.activities[1], 'activity', 'activities')} didn’t match when they were counted a last time. Nothing has been switched.`);
  await steadily(async () => {
    const { results } = await db.prepare(`SELECT i.* FROM items i WHERE i.deleted IS NOT NULL AND i.gone IS NOT NULL AND i.owner = ?1 AND i.id IN (SELECT item FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND state = 'copied' AND here IS NOT NULL)`).bind(me).all<Row>(), writes = results.map((was): Write => ({ was, now: { ...was, deleted: null, gone: null, version: was.version + 1, updated: now } }));
    const kept = { ...g.kept, step: undefined, planned: undefined, todo: { follow: true, plan: true, ...(c.actor.gen1 ? { usual: true } : {}) } }; await commit(db, writes, [
      sure(db, 'NOT EXISTS (SELECT 1 FROM outbox WHERE account = ?1 AND connector = ?2)', me, FITNESS), sure(db, `NOT EXISTS (${SPOKE})`, me, j(CONNECTED)), sure(db, `NOT EXISTS (SELECT 1 FROM carried k WHERE k.account = ?1 AND k.area = '${AREA}' AND k.kind = 'activity' AND k.state = 'copied' AND (k.here IS NULL OR NOT EXISTS (SELECT 1 FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.item = k.item AND i.deleted IS NULL)))`, me),
      // (every day that had something planned there has it here: a session, a race, or a day off that was asked for)
      sure(db, "NOT EXISTS (SELECT 1 FROM came c JOIN items i ON i.id = c.item WHERE c.account = ?1 AND c.source = ?2 AND c.settled = 0 AND (c.ref LIKE 'plan:%' OR c.ref LIKE 'offer:%') AND i.deleted IS NULL AND coalesce(json_extract(i.data, '$.effort'), '') <> 'Event' AND NOT EXISTS (SELECT 1 FROM fit_sessions s WHERE s.id = i.id) AND NOT EXISTS (SELECT 1 FROM fit_races r WHERE r.item = i.id))", me, FITNESS), sure(db, 'EXISTS (SELECT 1 FROM fit_people WHERE account = ?1)', me),
      db.prepare(HOME).bind(me, FITNESS, now, '{}'), db.prepare(`UPDATE carried SET state = 'here' WHERE account = ?1 AND area = '${AREA}' AND state = 'copied'`).bind(me), mark(db, me, { state: 'on', switched: now, looked: now, error: null, tries: 0, kept: JSON.parse(j(kept)) as Go['kept'] }), ...journalled(db, [line(c, me, `Fitness lives here now: ${count(s.activities[1], 'activity', 'activities')}`, 'you', c.actor.name)])]);
    Object.assign(g, { kept: JSON.parse(j(kept)) as Go['kept'], x: { ...g.x, state: 'on', switched: now } }); for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); c.touch(me, 'fitness'); c.touch(me); /* (and which rules are theirs to set) */ c.touch(me, 'account');
  }, busy); return true;
}

/** What they've chosen here already, and whether it's what stands. */
export async function chosenHere(g: Pick<Go, 'db' | 'me' | 'kept'>): Promise<{ had?: object; own: boolean }> { const had = await g.db.prepare('SELECT data FROM fit_people WHERE account = ?1').bind(g.me).first<string>('data'); return { ...(had ? { had: JSON.parse(had) as object } : {}), own: !!had && !!g.kept.began }; }

/** How many lots of rides one turn does: the store answers a thousand questions a turn and no more, and a lot is about two hundred. */
export const LOTS = 3;
/** From wherever it had got to, to the end of it if there's time. */
export async function switchOver(g: Go): Promise<Answer> {
  const { db, me } = g, parts = (JSON.parse(g.x.counted ?? (await db.prepare(`SELECT counted FROM crossings WHERE account = ?1 AND area = '${AREA}'`).bind(me).first<string>('counted'))!) as Counted).parts, to = async (step: string) => { g.kept.step = step; await mark(db, me, { kept: g.kept }).run(); };
  if (!g.kept.step) { await db.prepare('DELETE FROM came WHERE account = ?1 AND settled = 1 AND source IN (SELECT value FROM json_each(?2)) AND item IN (SELECT item FROM fit_sources WHERE account = ?1)').bind(me, j([...CONNECTED, 'older'])).run(); await to('acts'); }
  const r = await restOf(g), m = await made(r, { id: g.kept.id, zone: g.zone, now: g.now, first: await db.prepare('SELECT min(day) AS day FROM fit_activities WHERE account = ?1').bind(me).first<string>('day'), ...await chosenHere(g) }), left = [...await behindSaid(g), ...staying(r)].map((x) => x.slice(0, 300)), account = m.units ? { account: { units: m.units } } : {};
  const does: Record<string, [() => Promise<boolean>, string]> = { acts: [() => activities(g), 'others'], others: [() => others(g), 'nights'], nights: [() => nights(g), 'plan'], plan: [() => plan(g, r, m), 'extra'], extra: [async () => !g.c.actor.gen1 || extra(g, await restOf(g)), 'last'], last: [() => last(g), ''] };
  // (what they should see was said before it was begun: from here on there's only getting to the end of it)
  const wait = await ready(g); if (wait) return { state: 'checked', parts, stuck: 0, left: [wait, ...left], differs: [], next: 60, ...account };
  let lots = 0; while (g.kept.step) { if (late(g) || lots >= LOTS) return { state: 'checked', parts, stuck: 0, left, differs: [], next: 1, ...account }; const at = g.kept.step, [go, next] = does[at]!; if (!await go()) { if (at === 'acts' || at === 'others') lots++; } else if (next) await to(next); }
  const next = await chores(g); return { state: 'on', parts, stuck: 0, left: (await restOf(g)).outings.flatMap((x) => x.error ? [x.error] : []).concat(left), next, ...account };
}

/* ---- and then ---- */
interface Homely { addRide?: Level; usual?: { set: Level; theirs?: Level } }
const homely = async (db: D1Database, me: string) => JSON.parse(await db.prepare('SELECT was FROM homes WHERE account = ?1 AND part = ?2').bind(me, FITNESS).first<string>('was') ?? '{}') as Homely, home = (db: D1Database, me: string, was: Homely) => db.prepare('UPDATE homes SET was = json_patch(was, ?3) WHERE account = ?1 AND part = ?2').bind(me, FITNESS, j(was));
const rule = (db: D1Database, me: string, mode: Level) => db.prepare("INSERT INTO rules (account, id, mode) VALUES (?1, 'usual-ride', ?2) ON CONFLICT (account, id) DO UPDATE SET mode = excluded.mode").bind(me, mode);
/** The usual ride is added by one of the two, never both: theirs goes quiet, and only once it has does ours go on, at the level theirs had unless they've chosen here. */
async function usualHere(g: Go): Promise<void> {
  const { c, db, me } = g, was = await homely(db, me); let level = was.addRide; if (!level) { level = await usualThere(c); await home(db, me, { addRide: level }).run(); } await setUsualThere(c, 'quiet');
  const now = await db.prepare("SELECT mode FROM rules WHERE account = ?1 AND id = 'usual-ride'").bind(me).first<string>('mode'), theirs = was.usual ? was.usual.theirs : now ? now as Level : undefined; await together(db, [rule(db, me, theirs ?? level), home(db, me, { usual: { set: level, ...(theirs ? { theirs } : {}) } })]);
}
/** And the other way: ours goes quiet first. */
export async function usualBack(c: C): Promise<void> {
  const db = c.env.DB, me = c.actor.account, was = await homely(db, me); if (!was.addRide) return; const now = await db.prepare("SELECT mode FROM rules WHERE account = ?1 AND id = 'usual-ride'").bind(me).first<string>('mode'), theirs = now && now !== 'quiet' && now !== was.usual?.set ? now as Level : was.usual?.theirs;
  await together(db, [rule(db, me, 'quiet'), home(db, me, { usual: { set: was.usual?.set ?? was.addRide, ...(theirs ? { theirs } : {}) } })]); await setUsualThere(c, was.addRide); await db.prepare("UPDATE homes SET was = json_remove(was, '$.addRide') WHERE account = ?1 AND part = ?2").bind(me, FITNESS).run();
}
/** Rides they'd written in by hand before Fitness was here have their figures worked out. */
export async function byHand(c: Ctx): Promise<void> { const db = c.env.DB, me = c.actor.account, { results } = await db.prepare("SELECT id FROM items i WHERE owner = ?1 AND type = 'activity' AND deleted IS NULL AND json_extract(data, '$.done') = 1 AND NOT EXISTS (SELECT 1 FROM fit_activities a WHERE a.item = i.id) AND NOT EXISTS (SELECT 1 FROM fit_sessions s WHERE s.id = i.id)").bind(me).all<{ id: string }>(); await follow(c, results.map((r) => r.id)); }
/** What's left to do once it's here, each until it's done. One that can't be yet holds up none of the others, and is tried at the next look. How long until that. */
export async function chores(g: Go): Promise<number> {
  const { c, db, me, kept } = g, all: [keyof NonNullable<typeof kept.todo>, () => Promise<unknown>][] = [
    ['follow', () => byHand(c)],
    ['plan', () => hands.replan(c, dayAt(zoneFor(c), +c.now))], ['usual', () => usualHere(g)]]; let short = false;
  for (const [what, go] of all) { if (!kept.todo?.[what]) continue; try { await go(); const { [what]: _, ...rest } = kept.todo; if (Object.keys(rest).length) kept.todo = rest; else delete kept.todo; await mark(db, me, { kept }).run(); } catch (e) { if (!(e instanceof Refused)) broke(`carry.fitness.${what}`, e); if (!(e instanceof Refused) || e.code !== 'cannot') short = true; } }
  return short ? 300 : 3600;
}
