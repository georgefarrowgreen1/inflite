// Working an activity out: what everyone who knows of it says, put together into its item, and its figures, laps, bests and
// load beside it. What a person said stands; then its recording; then each service. And the one way any of it is written.
import { Refused, Sum, type Detail } from '@inflite/contract';
import { FIGURES, bestsOf, criticalPower, defaultName, dayOf, feltLoad, feltScale, ftpSeen, farCant, loadOf, madeUp, timeOurs, toWall, usedOn, wallOf, work, type BestAt, type How, type NumberEntry, type Sport, type Streams, type Used, type Worked } from '@inflite/fit';
import { together } from '@inflite/server';
import { broke, type Ctx } from '../env.ts';
import { Stale, bytes, commit, contentOf, dataOf, findAll, settled, type Entry, type Row, type Write } from '../store.ts';
import { DAY, addDays, dayAt, instantOn, zoneOr } from '../views/when.ts';
import { inTurn, looseNow, namedNow, openStreams } from './bytes.ts';
import { recast } from './same.ts';
import { reshown } from './shares.ts';

/* ---- rows ---- */
export interface Fit {
  item: string; account: string; start: number; day: string; sport: Sport; indoor: number; seconds: number; metres: number | null; climb: number | null; load: number; how: How; sums: string; laps: string | null; line: string | null; shape: string | null;
  device: string | null; effort: number | null; gear: string | null; session: string | null; wrote: string; file: string | null; name: string | null; kind: string | null; size: number; sha: string | null; streams: string | null; streams_size: number; was: string | null; worked: number; updated: number;
}
export interface Src { account: string; source: string; ref: string; item: string; said: string; mark: string | null; gone: number | null; file: 'none' | 'wanted' | 'had' | 'passed'; tries: number; due: number | null; key: string | null; kind: string | null; size: number; sha: string | null; at: number }
/** What a recording says of itself, kept so that nothing has to open it to put things together again. `has`: what's in it, to choose between two. */
export interface Rec { title?: string; start: number; secs: number; moving: number; sport: Sport; guessed?: true; indoor: boolean; metres?: number; climb?: number; power?: number; heart?: number; device?: string; has: { n: number; power: boolean; heart: boolean; place: boolean }; /** how many activities its file holds, when that's known: only when they're all here has the file been read */ of?: number }
/** What the person who added it said of it. */
export interface Own { title?: string; sport?: Sport; indoor?: boolean; by: 'file' | 'recorder' | 'astra'; course?: string; ridden?: number }
/** What one place says of an activity: its list, its recording, or both. Times are ms, lengths seconds and metres. */
export interface Said { title?: string; start?: number; secs?: number; moving?: number; sport?: Sport; indoor?: boolean; metres?: number; climb?: number; power?: number; heart?: number; effort?: string; notes?: string; page?: string; detail?: Detail; name?: string; rec?: Rec; own?: Own; /** from the first generation, whose own figures are shown */ older?: true }
/** One that nothing is known of yet. */
export const blankFit = (item: string, account: string): Fit => ({ item, account, start: 0, day: '', sport: 'other', indoor: 0, seconds: 0, metres: null, climb: null, load: 0, how: 'time', sums: '{}', laps: null, line: null, shape: null, device: null, effort: null, gear: null, session: null, wrote: '{}', file: null, name: null, kind: null, size: 0, sha: null, streams: null, streams_size: 0, was: null, worked: 0, updated: 0 });
export const saidOf = (s: Pick<Src, 'said'>) => JSON.parse(s.said) as Said;
/** The one whose recording is used: its bytes are the activity's, and not its own. */
export const usedOf = (all: Src[]) => all.find((s) => s.file === 'had' && s.key === null) ?? null;

const FIT = ['item', 'account', 'start', 'day', 'sport', 'indoor', 'seconds', 'metres', 'climb', 'load', 'how', 'sums', 'laps', 'line', 'shape', 'device', 'effort', 'gear', 'session', 'wrote', 'file', 'name', 'kind', 'size', 'sha', 'streams', 'streams_size', 'was', 'worked', 'updated'];
const SRC = ['account', 'source', 'ref', 'item', 'said', 'mark', 'gone', 'file', 'tries', 'due', 'key', 'kind', 'size', 'sha', 'at'], BEST = ['item', 'kind', 'at', 'value', 'account', 'sport', 'day'];
/** Rows as JSON, in as few pieces as a statement will take. */
function lots(rows: object[], most = 800_000): string[] { const out: string[] = []; let lot: string[] = [], size = 0; for (const r of rows) { const j = JSON.stringify(r), n = bytes(j); if (lot.length && size + n > most) { out.push(`[${lot.join()}]`); lot = []; size = 0; } lot.push(j); size += n; } if (lot.length) out.push(`[${lot.join()}]`); return out; }
const upsert = (db: D1Database, table: string, cols: string[], pk: string[], rows: object[]) => lots(rows).map((part) => db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) SELECT ${cols.map((k) => `json_extract(w.value, '$.${k}')`).join(', ')} FROM json_each(?1) w WHERE true ON CONFLICT (${pk.join(', ')}) DO UPDATE SET ${cols.filter((k) => !pk.includes(k)).map((k) => `${k} = excluded.${k}`).join(', ')}`).bind(part));

/** An activity as it is here: its item, its figures, and everywhere it came from. */
export interface Known { row: Row; fit: Fit | null; sources: Src[] }
export async function known(db: D1Database, ids: string[]): Promise<Map<string, Known>> {
  if (!ids.length) return new Map(); const v = JSON.stringify([...new Set(ids)]), of = (t: string) => db.prepare(`SELECT * FROM ${t} WHERE item IN (SELECT value FROM json_each(?1))`).bind(v);
  const [rows, fits, sources] = await Promise.all([findAll(db, ids), of('fit_activities').all<Fit>(), of('fit_sources').all<Src>()]), out = new Map([...rows].map(([id, row]) => [id, { row, fit: null, sources: [] } as Known]));
  for (const f of fits.results) { const k = out.get(f.item); if (k) k.fit = f; } for (const s of sources.results) out.get(s.item)?.sources.push(s); return out;
}

/* ---- numbers ---- */
type Ridden = { start: number; sport: 'ride'; sum: { curve: Record<number, number> } };
export interface Nums { on(day: string): Used; /** the FTP their rides say, this one's best among them, for someone who hasn't said */ seen(day: string, curve?: { [secs: string]: number }): Promise<number | undefined>; /** how what they say of their effort has compared with what was measured */ felt?(): Promise<number>;
  /** what was read, for `save` to see that it still stands, and to read it again when it doesn't. Not on those that come with the thing itself */ kept?: { print(): string; anew(): Promise<void> } }
/** Someone's numbers, read once, and again only when a `save` finds that they've changed. */
export async function numbersFor(c: Pick<Ctx, 'env'>, account: string): Promise<Nums> {
  const db = c.env.DB, look = async () => (await db.prepare('SELECT what, day, value, how FROM fit_numbers WHERE account = ?1').bind(account).all<NumberEntry>()).results, months = new Map<string, Promise<Ridden[]>>(); let said = await look(), scale: Promise<number> | undefined;
  // (a month's rides and the twelve weeks before it, which is as far back as this looks: not years of them for each one that comes in)
  const past = async (month: string) => {
    const { results } = await db.prepare("SELECT b.item, b.at, b.value, a.day FROM fit_activities a CROSS JOIN fit_bests b ON b.item = a.item AND b.kind = 'power' AND b.at IN (120, 300, 600, 1200) JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.day BETWEEN ?2 AND ?3 AND a.sport = 'ride' AND i.deleted IS NULL").bind(account, addDays(`${month}-01`, -84), `${month}-31`).all<{ item: string; at: number; value: number; day: string }>(), by = new Map<string, Ridden>();
    for (const r of results) { let a = by.get(r.item); if (!a) by.set(r.item, a = { start: wallOf(r.day), sport: 'ride', sum: { curve: {} } }); a.sum.curve[r.at] = r.value; } return [...by.values()];
  };
  return {
    kept: { print: () => JSON.stringify(said.map((n) => [n.what, n.day, n.value])), async anew() { said = await look(); months.clear(); } }, on: (day) => usedOn(said, day),
    felt: () => scale ??= db.prepare("SELECT seconds, effort, load FROM fit_activities WHERE account = ?1 AND effort > 0 AND load > 0 AND how IN ('power', 'heart', 'pace') ORDER BY day DESC LIMIT 60").bind(account).all<{ seconds: number; effort: number; load: number }>().then(({ results }) => feltScale(results.map((r) => ({ minutes: r.seconds / 60, effort: r.effort, load: r.load })))),
    async seen(day, curve) {
      const today = wallOf(day), month = day.slice(0, 7); let rides = months.get(month); if (!rides) months.set(month, rides = past(month)); const acts = [...await rides, ...curve ? [{ start: today, sport: 'ride' as const, sum: { curve } }] : []], best = bestsOf(acts, today - 84 * DAY, today + DAY), guess = (best[1200]?.raw ?? 0) * .95;
      return guess ? ftpSeen(acts, today, 1, criticalPower(best, guess))?.ftp : undefined;
    },
  };
}
/** Works a recording out with the numbers of its day (`day`, when it isn't the one it says), and with the FTP it shows itself when nobody has said one. */
export async function workedWith(c: Ctx, nums: Nums, file: Parameters<typeof work>[0], sport: Sport | null, day?: string): Promise<Worked[]> {
  const zone = zoneOr(c.actor.zone), on = (start: number) => day ?? dayOf(toWall(start, zone)), out: Worked[] = [];
  for (const w of work(file, sport, (start) => nums.on(on(start)))) {
    const d = on(w.start), used = nums.on(d), ftp = used.ftp || w.sport !== 'ride' || !w.sums.curve ? undefined : await nums.seen(d, w.sums.curve), again = ftp ? work({ kind: 'streams', streams: w.streams }, w.sport, () => ({ ...used, ftp }))[0] : undefined;
    out.push(again ? { ...w, load: again.load, how: again.how, sums: again.sums } : w);
  }
  return out;
}

/* ---- putting together ---- */
const ORDER = ['garmin', 'wahoo', 'strava', 'apple-health'];
/** A name a machine gave it, which gives way to one that somebody wrote. */
export const machineMade = (title: string, source = '') => source === 'apple-health' || madeUp(title);

/** What an item says that a source or a recording may write. */
interface Fields { title?: string; starts?: number; ends?: number; sport?: Sport; minutes?: number; distance?: number; climb?: number; effort?: string; load?: number; power?: number; heart?: number; indoor?: boolean; notes?: string; outside?: string }
type Wrote = Fields & { /** they said it wasn't that session's */ apart?: true };
const DATA = ['sport', 'minutes', 'distance', 'climb', 'effort', 'load', 'power', 'heart', 'indoor', 'notes', 'outside'] as const, KEYS = ['title', 'starts', 'ends', ...DATA] as const;
export const fieldsOf = (r: Row): Fields => { const d = dataOf<'activity'>(r); return { title: r.title, ...(r.starts === null ? {} : { starts: r.starts }), ...(r.ends === null ? {} : { ends: r.ends }), ...Object.fromEntries(DATA.flatMap((k) => d[k] === undefined ? [] : [[k, d[k]]])) }; };
export const wroteOf = (f: Pick<Fit, 'wrote'> | null) => (f ? JSON.parse(f.wrote) : {}) as Wrote;
const round = (n: number | undefined | null) => n === undefined || n === null ? undefined : Math.round(n);

interface Together { fields: Fields; start?: number; moving?: number; secs?: number; device?: string; detail: Detail; /** its power is a meter's, and not somebody's guess */ metered: boolean }
/** Field by field, the first that says: what they said when they added it, the first generation's, the recording's, and then each service in turn. */
function putTogether(sources: Src[], zone: string): Together {
  const used = usedOf(sources), rank = (s: Src) => { const i = ORDER.indexOf(s.source); return i < 0 ? ORDER.length : i; }, all = [...sources].sort((a, b) => rank(a) - rank(b) || (a.ref < b.ref ? -1 : 1)).map((s) => ({ s, d: saidOf(s) }));
  type Claim = Omit<Said, 'rec' | 'own' | 'detail'> & { from: string; detail?: Detail; guessed?: true; device?: string }; const claims: Claim[] = [], rec = (x: { s: Src; d: Said }) => { if (x.d.rec) claims.push({ ...x.d.rec, from: 'recording' }); };
  for (const { d } of all) if (d.own) claims.push({ from: 'own', title: d.own.title, sport: d.own.sport, indoor: d.own.indoor }); for (const { s, d } of all) if (d.older) claims.push({ ...d, from: s.source });
  for (const x of all) if (x.s === used) rec(x); for (const { s, d } of all) if (!d.older) claims.push({ ...d, from: s.source }); for (const x of all) if (x.s !== used) rec(x);
  const first = <K extends keyof Claim>(k: K): Claim[K] | undefined => claims.find((x) => x[k] !== undefined && x[k] !== null)?.[k], start = first('start'), sport = claims.find((x) => x.sport && x.sport !== 'other' && !x.guessed)?.sport ?? first('sport'), indoor = first('indoor'), moving = first('moving'), secs = first('secs'), titled = claims.filter((x) => x.title?.trim());
  const title = (titled.find((x) => !machineMade(x.title!, x.from)) ?? titled[0])?.title ?? (sport && start !== undefined ? defaultName(sport, toWall(start, zone), !!indoor) : undefined), powered = claims.find((x) => x.power !== undefined), long = moving ?? secs;
  const detail: Detail = {}; for (const x of claims) for (const [k, v] of Object.entries(x.detail ?? {})) if (k !== 'trusted' && v !== undefined && !(k === 'tss' && x.from !== 'wahoo') && !(k === 'garmin' && x.from !== 'garmin') && !(k === 'np' && x.detail!.trusted === false)) (detail as Record<string, unknown>)[k] ??= v;
  return { start, moving, secs, device: first('device'), detail, metered: powered?.detail?.trusted !== false, fields: Object.fromEntries(Object.entries({ title: title?.trim().slice(0, 500), starts: start, ends: start !== undefined && (secs ?? moving) ? start + (secs ?? moving)! * 1000 : undefined, sport, minutes: long === undefined ? undefined : Math.min(2880, Math.round(long / 60)), distance: round(first('metres')), climb: round(first('climb')), effort: first('effort'), power: round(first('power')), heart: round(first('heart')), indoor: indoor || undefined, notes: first('notes'), outside: first('page') }).filter(([, v]) => v !== undefined)) as Fields };
}

/** The first generation's figures, as far as they're figures: `was` is whatever it had, whole. */
function olderSums(was: string | null): { sums: Sum; sport?: string; load?: number; how?: How } | null {
  if (!was) return null; const w = JSON.parse(was) as Record<string, unknown> | null, from = (w && typeof w.sum === 'object' && w.sum ? w.sum : w) as Record<string, unknown> | null; if (!from || typeof from !== 'object') return null;
  const shape = Sum.shape as Record<string, { safeParse(v: unknown): { success: boolean; data?: unknown } }>, sums = Object.fromEntries(Object.entries(shape).flatMap(([k, s]) => { if (from[k] === undefined || from[k] === null) return []; const p = s.safeParse(from[k]); return p.success ? [[k, p.data]] : []; })) as Sum;
  if (!Object.keys(sums).length) return null; return { sums, ...(typeof w!.sport === 'string' ? { sport: w!.sport } : {}), ...(sums.tss === undefined ? {} : { load: sums.tss, how: from.kind === 'power' ? 'power' : from.kind === 'hr' ? 'heart' : from.kind === 'pace' ? 'pace' : 'time' }) };
}

export interface Change {
  id: string; was: Row | null; fit: Fit | null; sources: Src[];
  /** its recording, when that's a new one, and where its bytes are */
  worked?: Worked; file?: Pick<Fit, 'file' | 'name' | 'kind' | 'size' | 'sha' | 'streams' | 'streams_size'>;
  /** works it out from its samples again, whatever has changed */ again?: boolean;
  /** the item stays exactly as it is */ still?: boolean;
  set?: Partial<Pick<Fit, 'effort' | 'gear' | 'session' | 'was'>> & { notes?: string; route?: string; apart?: boolean };
}
export interface Settled { was: Row | null; row: Row; before: Fit | null; fit: Fit; /** null: as they were */ bests: BestAt[] | null; sources: Src[] }
/** An activity as everything known of it now has it. It writes nothing. */
export async function settle(c: Ctx, account: string, nums: Nums, o: Change): Promise<Settled> {
  const zone = zoneOr(c.actor.zone), now = +c.now, { was, fit, set = {} } = o, all = putTogether(o.sources, zone), cur = was ? fieldsOf(was) : {}, wrote = wroteOf(fit), old = olderSums(set.was ?? fit?.was ?? null);
  // (what nobody but them could have put there is theirs. An item that was here before its figures were is as its source left it)
  const theirs = (k: keyof Fields) => !!was && (fit || !o.sources.length ? JSON.stringify(cur[k]) !== JSON.stringify(wrote[k]) : false), timed = theirs('starts') || theirs('ends');
  const f = { ...cur } as Record<string, unknown>; if (!o.still) for (const k of KEYS) if (!(k === 'starts' || k === 'ends' ? timed : theirs(k))) f[k] = all.fields[k]; const at = f as Fields;
  at.title ??= cur.title; at.sport ??= cur.sport ?? 'other'; at.starts ??= cur.starts; at.ends ??= cur.ends; if (set.notes && !at.notes?.includes(set.notes)) at.notes = at.notes ? `${at.notes}\n\n${set.notes}`.slice(0, 5000) : set.notes; if (at.ends !== undefined && at.starts !== undefined && at.ends < at.starts) delete at.ends;
  const begun = at.starts ?? (was?.all_day ? instantOn(zone, was.all_day, '12:00') : was?.created ?? now), start = all.start ?? begun, day = at.starts === undefined && was?.all_day ? was.all_day : fit && fit.start === start && !timed ? fit.day : dayAt(zone, begun), sport = at.sport, indoor = !!at.indoor;
  // (as a recording's own is: a distance that can't be is left out. What the first generation had stays as it had it)
  if (!old && !theirs('distance') && farCant({ secs: all.secs, dist: at.distance }, sport)) delete at.distance;
  let worked = o.worked ?? null; const recorded = !!o.file?.streams || !o.file && !!fit?.streams, streams = o.file ? o.file.streams : fit?.streams ?? null;
  const redo = async (s: Streams) => (await workedWith(c, nums, { kind: 'streams', streams: s }, sport, day))[0]!;
  if (worked) { if (worked.sport !== sport || dayOf(toWall(worked.start, zone)) !== day) worked = { ...worked, ...await redo(worked.streams), laps: worked.laps, device: worked.device, streams: worked.streams }; }
  else if (recorded && fit && streams && (o.again || fit.sport !== sport || fit.day !== day)) { const s = await openStreams(c.env, streams); if (s) { worked = await redo(s); if (fit.laps && worked.laps.length < 2) worked = { ...worked, laps: JSON.parse(fit.laps) as Worked['laps'] }; } }
  const n: Fit = { ...(fit ?? blankFit(o.id, account)), ...o.file };
  Object.assign(n, { start, day, sport, indoor: Number(indoor), updated: Math.max(now, (fit?.updated ?? 0) + 1) }, Object.fromEntries((['effort', 'gear', 'session', 'was'] as const).flatMap((k) => set[k] === undefined ? [] : [[k, set[k]]])));
  let bests: BestAt[] | null = null; const own = o.sources.map(saidOf).find((d) => d.own?.course)?.own, astra = own ? { astra: { course: own.course!, ridden: own.ridden ?? null } } : {}, garmin = all.detail.garmin === undefined ? {} : { garmin: all.detail.garmin }, whole = (v: number | null | undefined) => v === null || v === undefined ? null : v;
  if (worked) {
    Object.assign(n, { seconds: Math.round(worked.seconds), metres: whole(worked.metres), climb: whole(worked.climb), load: worked.load, how: worked.how, sums: JSON.stringify({ ...worked.sums, ...garmin, ...astra }), laps: worked.laps.length ? JSON.stringify(worked.laps) : null, line: worked.line && worked.line.length < 900_000 ? worked.line : null, shape: worked.shape, device: worked.device ?? all.device ?? n.device, worked: FIGURES }); bests = worked.bests;
  } else if (!recorded && !(o.still && fit?.worked === FIGURES && fit.sport === sport && fit.day === day && !(['minutes', 'distance', 'climb', 'power', 'heart', 'load', 'starts', 'ends'] as const).some(theirs))) {
    const d = all.detail, minutes = at.minutes ?? (at.starts !== undefined && at.ends !== undefined ? (at.ends - at.starts) / 60e3 : undefined), moving = theirs('minutes') && minutes !== undefined ? minutes * 60 : d.moving ?? all.moving ?? (minutes ?? 0) * 60, secs = d.seconds ?? all.secs ?? moving, given = d.tss, used = { ...nums.on(day) }, watts = all.metered || theirs('power') ? at.power : undefined;
    if (!used.ftp && sport === 'ride' && (watts || d.np)) { const ftp = await nums.seen(day); if (ftp) used.ftp = ftp; }
    const say = Object.fromEntries(Object.entries({ secs, moving, dist: at.distance, avgPwr: watts, np: d.np, avgHr: at.heart, given }).filter(([, v]) => v !== undefined)), l = loadOf(say, sport, used), kind = ({ power: 'power', heart: 'hr', pace: 'pace' } as Partial<Record<How, string>>)[l.how];
    const sums = { ...(kind ? { kind } : {}), secs, moving, dist: at.distance, ascent: at.climb, avgPwr: at.power, maxPwr: d.maxPower, np: d.np, tss: l.load, avgHr: at.heart, maxHr: d.maxHeart, avgCad: d.cadence, kcal: d.kcal, avgSpd: at.distance && moving ? at.distance / moving : undefined, by: used, ...garmin, ...astra };
    Object.assign(n, { seconds: Math.round(moving), metres: at.distance ?? null, climb: at.climb ?? null, load: l.load, how: l.how, sums: JSON.stringify(sums), laps: null, line: null, shape: null, device: all.device ?? d.device ?? n.device, worked: FIGURES }); if (fit?.laps || fit?.worked === 0 || o.file) bests = [];
  } else { if (o.again) n.worked = FIGURES; if (Object.keys({ ...garmin, ...astra }).length) n.sums = JSON.stringify({ ...JSON.parse(n.sums) as object, ...garmin, ...astra }); }
  // (their history doesn't change because it moved: ours fills only what the first generation hadn't, and a moving time it had that can't be right, with the average speed that's from it)
  if (old && (set.was || !worked && !recorded)) { const ours = JSON.parse(n.sums) as Sum, moving = ours.moving ?? n.seconds, s = timeOurs(old.sums, old.sport, moving) ? { ...old.sums, moving, avgSpd: ours.avgSpd } : old.sums, long = s.moving ?? s.secs; n.sums = JSON.stringify({ ...ours, ...s }); if (old.load !== undefined && !theirs('sport')) Object.assign(n, { load: old.load, how: old.how }); if (long !== undefined) n.seconds = Math.round(long); if (s.dist !== undefined) n.metres = s.dist; if (s.ascent !== undefined) n.climb = s.ascent; }
  // what the item then says, and what they've said over it
  if (theirs('minutes') && at.minutes !== undefined) n.seconds = Math.round(at.minutes * 60); if (theirs('distance') && at.distance !== undefined) n.metres = at.distance; if (theirs('climb') && at.climb !== undefined) n.climb = at.climb;
  if (theirs('load') && at.load !== undefined) Object.assign(n, { load: at.load, how: 'given' });
  // (nothing measured it, and they've said how hard it was: that says more than its time does. Taken back, it's its time again)
  const by = JSON.parse(n.sums) as Sum & { felt?: true }; let felt = false; if (!theirs('load') && (by.felt && (n.how === 'given' || n.how === 'time') || n.how === 'time' && (set.effort !== undefined || !old))) {
    if (n.effort && n.seconds) { Object.assign(n, { load: feltLoad(n.seconds / 60, n.effort, await nums.felt?.()), how: 'given' }); by.felt = true; felt = true; } else if (by.felt) { Object.assign(n, loadOf({ secs: n.seconds, moving: n.seconds }, sport, nums.on(day))); delete by.felt; felt = true; } if (felt) n.sums = JSON.stringify({ ...by, tss: n.load });
  }
  if (!o.still) { const put = (k: 'minutes' | 'distance' | 'climb' | 'load' | 'power', v: number | null | undefined) => { if (!theirs(k) && v !== null && v !== undefined) at[k] = Math.round(v); }; if (recorded || old) { put('minutes', n.seconds ? Math.min(2880, n.seconds / 60) : undefined); put('distance', n.metres ?? undefined); put('climb', n.climb ?? undefined); } if (recorded) put('power', (JSON.parse(n.sums) as Sum).avgPwr); put('load', n.load); }
  n.load = Math.round(n.load); n.sport = sport;
  const base: Row = was ?? { id: o.id, type: 'activity', title: '', space: account, owner: account, source: 'inflite', ref: null, sealed: 0, readonly: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, links: '[]', data: '{"sport":"other","planned":false,"done":true}', because: null, mark: null, chip: null, version: 1, seq: 0, created: now, updated: now, deleted: null, gone: null };
  let row = base; if (o.still && (set.notes && cur.notes !== at.notes || felt)) row = settled({ ...base, data: JSON.stringify({ ...JSON.parse(base.data) as object, ...(set.notes ? { notes: at.notes } : {}), ...(felt ? { load: n.load } : {}) }) }); if (!o.still) {
    const data = { ...JSON.parse(base.data) as Record<string, unknown> }; for (const k of DATA) if (at[k] === undefined) delete data[k]; else data[k] = at[k]; if (set.route) data.route = set.route;
    row = settled({ ...base, title: at.title || defaultName(sport, toWall(begun, zone), indoor), starts: at.starts ?? null, ends: at.ends ?? null, data: JSON.stringify(data) });
  }
  const has = fieldsOf(row), next: Record<string, unknown> = { ...wrote, ...(felt ? { load: has.load } : {}) }; if (o.still ? !fit && o.sources.length : true) for (const k of KEYS) if (o.still || !(k === 'starts' || k === 'ends' ? timed : theirs(k))) next[k] = has[k];
  // (one that was an item before it had figures: where its name, its notes or its time aren't what its source says, somebody chose them)
  if (o.still && !fit) { next.title = all.fields.title; next.notes = all.fields.notes; if (all.start !== undefined && has.starts !== undefined && Math.abs(has.starts - all.start) >= 60e3) next.starts = all.start; }
  if (set.apart !== undefined) { if (set.apart) next.apart = true; else delete next.apart; } n.wrote = JSON.stringify(next);
  return { was, row, before: fit, fit: n, bests, sources: o.sources };
}

/* ---- writing ---- */
export interface Saving {
  /** the numbers its figures were worked out with: if one has changed since, nothing's written, and they're read again for the next go */ nums?: Nums;
  steps: (Settled & { entry?: Entry })[]; /** other items, a session's say */ writes?: Write[]; entries?: D1PreparedStatement[]; also?: D1PreparedStatement[];
  /** sources as they'll be, and as they were (null: there was none) */ sources?: { now: Src; was: Src | null }[];
  /** bytes that a row names from now on, and bytes none does */ named?: string[]; freed?: string[]; /** others it was worked out from, that go with this */ beside?: Fit[];
  /** the new ones, and every activity that was looked at beside them: another that came in meanwhile may be the same outing */ near?: { starts: number[]; seen: string[] };
}
const print = (s: Src) => [s.item, s.file, s.key ?? '', s.mark ?? '', s.gone ?? '', s.tries].join('\n'), PRINT = "s.item || char(10) || s.file || char(10) || coalesce(s.key, '') || char(10) || coalesce(s.mark, '') || char(10) || coalesce(s.gone, '') || char(10) || s.tries";
export const REACH = 30 * 60e3;
/** All of it at once, or none. `Stale` when anything it was worked out from has moved on. Says what may be deleted from the store now. */
export async function save(c: Ctx, account: string, o: Saving): Promise<void> {
  const db = c.env.DB, news = o.steps.filter((s) => !s.was || contentOf(s.row) !== contentOf(s.was) || s.row.chip !== s.was.chip || s.row.deleted !== s.was.deleted), writes: Write[] = [...news.map((s) => { if (s.was) Object.assign(s.row, { version: s.was.version + 1, updated: +c.now }); return { was: s.was, now: s.row, ...(s.entry ? { entry: s.entry } : {}) }; }), ...o.writes ?? []];
  const srcs = o.sources ?? [], guard = (sql: string, ...v: unknown[]) => db.prepare(`INSERT INTO guard (ok) SELECT ${sql}`).bind(...v), bests = o.steps.filter((s) => s.bests), freed = [...new Set(o.freed ?? [])];
  const also: D1PreparedStatement[] = [
    guard("NOT EXISTS (SELECT 1 FROM json_each(?1) w LEFT JOIN fit_activities a ON a.item = json_extract(w.value, '$[0]') WHERE coalesce(a.updated, -1) <> json_extract(w.value, '$[1]'))", JSON.stringify([...o.steps.map((s) => [s.fit.item, s.before?.updated ?? -1]), ...(o.beside ?? []).map((f) => [f.item, f.updated])])),
    ...o.nums?.kept ? [guard("(SELECT count(*) FROM fit_numbers WHERE account = ?1) = json_array_length(?2) AND NOT EXISTS (SELECT 1 FROM json_each(?2) w WHERE NOT EXISTS (SELECT 1 FROM fit_numbers n WHERE n.account = ?1 AND n.what = json_extract(w.value, '$[0]') AND n.day = json_extract(w.value, '$[1]') AND abs(n.value - json_extract(w.value, '$[2]')) < 1e-6))", account, o.nums.kept.print())] : [],
    ...srcs.length ? [guard(`NOT EXISTS (SELECT 1 FROM json_each(?2) w LEFT JOIN fit_sources s ON s.account = ?1 AND s.source = json_extract(w.value, '$[0]') AND s.ref = json_extract(w.value, '$[1]') WHERE coalesce(${PRINT}, '') <> json_extract(w.value, '$[2]'))`, account, JSON.stringify(srcs.map(({ now, was }) => [now.source, now.ref, was ? print(was) : ''])))] : [],
    ...o.near?.starts.length ? [guard('NOT EXISTS (SELECT 1 FROM json_each(?2) w JOIN fit_activities a ON a.account = ?1 AND a.start BETWEEN w.value - ?4 AND w.value + ?4 JOIN items i ON i.id = a.item WHERE i.deleted IS NULL AND a.item NOT IN (SELECT value FROM json_each(?3)))', account, JSON.stringify(o.near.starts), JSON.stringify([...o.near.seen, ...o.steps.map((s) => s.fit.item)]), REACH)] : [],
    ...upsert(db, 'fit_activities', FIT, ['item'], o.steps.map((s) => s.fit)), ...upsert(db, 'fit_sources', SRC, ['account', 'source', 'ref'], srcs.map((s) => s.now)),
    ...bests.length ? [db.prepare('DELETE FROM fit_bests WHERE item IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(bests.map((s) => s.fit.item))), ...upsert(db, 'fit_bests', BEST, ['item', 'kind', 'at'], bests.flatMap((s) => s.bests!.filter((b) => b.value > 0).map((b) => ({ ...b, at: Math.round(b.at), item: s.fit.item, account, sport: s.fit.sport, day: s.fit.day }))))] : [],
    ...o.steps.length || o.writes?.length ? [db.prepare('UPDATE fit_people SET plan_due = ?2 WHERE account = ?1 AND plan_due IS NULL').bind(account, +c.now)] : [], ...namedNow(db, o.named ?? []), ...looseNow(db, freed, +c.now), ...o.entries ?? [], ...o.also ?? [],
  ];
  try { if (writes.length) await commit(db, writes, also); else await together(db, [...also, db.prepare('DELETE FROM guard')]); } catch (e) { const stale = e instanceof Stale || /CHECK constraint failed: stale|UNIQUE constraint failed: fit_/.test(String((e as Error).message)); if (stale) await o.nums?.kept?.anew(); throw stale && !(e instanceof Stale) ? new Stale() : e; }
  for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); c.touch(account, 'fitness');
}
/** Does it again from the start when something it read has moved on, a few times over. */
export async function steadily<T>(go: (turn: number) => Promise<T>, busy: () => Error): Promise<T> { for (let turn = 0; ; turn++) try { return await go(turn); } catch (e) { if (!(e instanceof Stale)) throw e; if (turn > 4) throw busy(); } }

/** Works these out again from what's kept of them, and answers how many: fewer when others are being read. One whose recording went with the service it came from is given the next best there is. */
export async function workOut(c: Ctx, items: string[]): Promise<number> {
  let n = 0; const nums = new Map<string, Nums>();
  for (const id of new Set(items)) { try { await inTurn(() => steadily(async () => { const k = (await known(c.env.DB, [id])).get(id); if (!k?.fit) return; const who = k.fit.account; let u = nums.get(who); if (!u) nums.set(who, u = await numbersFor(c, who)); await recast(c, who, u, k); await reshown(c, [id]).catch((e) => broke('reshown', e)); n++; }, () => new Stale())); } catch (e) { if (e instanceof Refused && e.code === 'busy') break; if (!(e instanceof Stale)) throw e; } }
  return n;
}
