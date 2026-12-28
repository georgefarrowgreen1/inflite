// What's been done: the list, one of them, and what a person changes of it.
import { Refused, Review, may, type Actor, type FitActivity, type FitBrief, type Lap, type Sport, type Sum, type Workout } from '@inflite/contract';
import { LENGTHS, fromStreams, reviewWorkout } from '@inflite/fit';
import { decode } from '@inflite/fit/route/line.ts';
import { cursorOf, iso, readCursor, type Handlers } from '@inflite/server';
import { nameOf } from '../apply.ts';
import type { Ctx, Env } from '../env.ts';
import { said as line } from '../journal.ts';
import { reaches, within } from '../spaces.ts';
import { change, dataOf, findAll, journalled, toItem } from '../store.ts';
import { quoted } from '../words.ts';
import { distanceOf, lengthOf } from '../views/say.ts';
import { aloneOf, outside, reached, unbinned, uncounted, unsaid } from './alone.ts';
import { RIDE_ID, follow, fromSession, toSessions } from './arrive.ts';
import { openStreams } from './bytes.ts';
import { sentOf } from './sends.ts';
import { sharesOf } from './shares.ts';
import { known, numbersFor, saidOf, save, settle, steadily, usedOf, type Fit, type Known, type Src } from './work.ts';

const GONE = 'That isn’t here any more.';
/** One of theirs, whatever id it's asked for by: its own, the one it was sent with, or the one it had before it was joined to another. */
export async function mine(c: Ctx, id: string): Promise<Known & { fit: Fit }> {
  const db = c.env.DB, me = c.actor.account, no = () => new Refused('not_found', GONE); let at = id;
  for (let i = 0; i < 4; i++) {
    const row = (await findAll(db, [at])).get(at);
    if (row && row.owner === me && row.type === 'activity' && row.deleted === null) {
      if (dataOf<'activity'>(row).planned || !reaches(c.actor, row.space)) throw no(); let k = (await known(db, [at])).get(at);
      // (made while something was in the way of its figures: they're found now)
      if (!k?.fit) { await follow(c, [at]); k = (await known(db, [at])).get(at); } if (!k?.fit || outside(c.actor) && aloneOf(k.sources)) throw no(); return { ...k, fit: k.fit };
    }
    const start = RIDE_ID.exec(at)?.[1], next = await db.prepare("SELECT item FROM (SELECT item, 0 AS n FROM carried WHERE account = ?1 AND area = 'fitness' AND kind = 'twin' AND ref = ?2 UNION ALL SELECT s.item, 1 FROM fit_sources s JOIN items i ON i.id = s.item WHERE s.account = ?1 AND s.source IN ('inflite', 'older') AND s.ref = ?3 AND i.deleted IS NULL) ORDER BY n LIMIT 1").bind(me, at, start ? `i${start}` : '').first<string>('item');
    if (!next || next === at) break; at = next;
  }
  throw no();
}

/* ---- briefly ---- */
/** Where it came from, in a word or two. */
export const fromWords = (s: Pick<Src, 'source' | 'said'>): string => s.source === 'inflite' ? { file: 'A file', recorder: 'Recorded here', astra: 'Astra' }[saidOf(s).own?.by ?? 'file'] : s.source === 'older' ? 'The older InFlite' : nameOf(s.source);
export interface Listing extends Pick<Fit, 'item' | 'start' | 'day' | 'sport' | 'seconds' | 'metres' | 'climb' | 'load' | 'how' | 'indoor' | 'effort' | 'gear' | 'shape'> { title: string; starts: number | null; power: number | null; heart: number | null; recorded: number }
export const BRIEF = "a.item, a.start, a.day, a.sport, a.seconds, a.metres, a.climb, a.load, a.how, a.indoor, a.effort, a.gear, a.shape, i.title, i.starts, json_extract(a.sums, '$.avgPwr') AS power, json_extract(a.sums, '$.avgHr') AS heart, a.file IS NOT NULL OR a.streams IS NOT NULL AS recorded";
const whole = (n: number | null | undefined) => n ? Math.round(n) : undefined, METRES: Record<number, string> = { 1609: 'mile', 21097: 'half marathon', 42195: 'marathon' };
/** How each best is said: "20 min", "5 km". Those that aren't in it are only for the curve. */
export const bestName = (kind: string, at: number): string | null => kind === 'distance' ? METRES[at] ?? (at < 1000 ? `${at} m` : `${at / 1000} km`) : LENGTHS.find(([s]) => s === at)?.[1] ?? null;
export const SAID = JSON.stringify(LENGTHS.map(([s]) => s)), NAMED = (k: string, n: number) => `(${k}.kind = 'distance' OR ${k}.at IN (SELECT value FROM json_each(?${n})))`, /** For a best `b`, what's asked of those that beat it (or that it beats): more watts, or less time. Asked apart, each goes straight to them in the index */ KINDS = (ask: (than: '>' | '<') => string, beaten = false) => `CASE b.kind WHEN 'power' THEN ${ask(beaten ? '<' : '>')} WHEN 'distance' THEN ${ask(beaten ? '>' : '<')} END`;
/** These as the list has them, with where each came from and what it was the best of: of all that whoever's asking may be told of, as the records are. */
export async function briefs(db: D1Database, who: Actor, rows: Listing[]): Promise<FitBrief[]> {
  if (!rows.length) return []; const me = who.account, ids = JSON.stringify(rows.map((r) => r.item)), of = 'IN (SELECT value FROM json_each(?1))', others = (than: string) => `(SELECT 1 FROM fit_bests o WHERE o.account = ?2 AND o.sport = b.sport AND o.kind = b.kind AND o.at = b.at AND o.value ${than} b.value AND ${unbinned('o.item')}${uncounted(who, 'o.item')})`;
  const [sources, bests] = await Promise.all([db.prepare(`SELECT item, source, said FROM fit_sources WHERE item ${of} ORDER BY at`).bind(ids).all<Pick<Src, 'item' | 'source' | 'said'>>(),
    // (a best is only news when there was one to beat)
    db.prepare(`SELECT b.item, b.kind, b.at FROM fit_bests b WHERE b.item ${of} AND ${NAMED('b', 3)} AND ${KINDS((than) => `EXISTS ${others(than)}`, true)} AND ${KINDS((than) => `NOT EXISTS ${others(than)}`)} ORDER BY b.kind, b.at`).bind(ids, me, SAID).all<{ item: string; kind: string; at: number }>()]);
  const from = new Map<string, Set<string>>(), won = new Map<string, string[]>(); for (const s of sources.results) (from.get(s.item) ?? from.set(s.item, new Set()).get(s.item)!).add(fromWords(s)); for (const b of bests.results) (won.get(b.item) ?? won.set(b.item, []).get(b.item)!).push(`${b.kind === 'power' ? 'Best' : 'Fastest'} ${bestName(b.kind, b.at)}`);
  return rows.map((r) => ({ id: r.item, title: r.title, sport: r.sport as Sport, starts: iso(r.starts ?? r.start), day: r.day, minutes: Math.round(r.seconds / 60), distance: whole(r.metres), climb: whole(r.climb), load: Math.round(r.load), how: r.how, indoor: !!r.indoor, power: whole(r.power), heart: whole(r.heart), effort: r.effort ?? undefined, gear: r.gear ?? undefined, shape: outside(who) ? undefined : r.shape ?? undefined, from: [...from.get(r.item) ?? ['Written in by hand']], records: won.get(r.item) ?? [], recorded: !!r.recorded }));
}

/* ---- like it ---- */
/** An outline's points, from its path. */
const points = (shape: string | null) => (shape?.match(/-?[\d.]+/g) ?? []).map(Number);
/** Where a line begins. Its first point is read by itself, since only the start of a long one is asked for, cut wherever that falls. */
const begins = (line: string | null) => decode(/^(?:[_-~]*[?-^]){2}/.exec(line ?? '')?.[0] ?? '')[0] ?? null;
/** Two outlines from much the same place, never far from one another: the same way round, or near enough. */
function sameWay(a: Pick<Fit, 'shape' | 'line'>, b: Pick<Fit, 'shape' | 'line'>): boolean {
  const [x, y] = [points(a.shape), points(b.shape)], [p, q] = [begins(a.line), begins(b.line)]; if (x.length < 8 || y.length < 8 || !p || !q || Math.hypot(p[0] - q[0], (p[1] - q[1]) * Math.cos(p[0] * Math.PI / 180)) > .01) return false;
  const far = (u: number[], v: number[]) => { let sum = 0; for (let i = 0; i < u.length; i += 2) { let near = Infinity; for (let j = 0; j < v.length; j += 2) near = Math.min(near, Math.hypot(u[i]! - v[j]!, u[i + 1]! - v[j + 1]!)); sum += near; } return sum / (u.length / 2); }; return Math.max(far(x, y), far(y, x)) < 5;
}
/** Others of its sport over much the same distance: those that went the same way first, then the newest. */
async function likeIt(db: D1Database, me: string, f: Fit, who: Actor): Promise<FitActivity['same']> {
  const { results } = await db.prepare(`SELECT ${BRIEF}, substr(a.line, 1, 24) AS line FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.item IN (SELECT t.item FROM fit_activities t WHERE t.account = ?1 AND t.sport = ?2 AND t.item <> ?3 AND t.indoor = ?4 AND ${unbinned('t.item')} AND CASE WHEN ?5 > 0 THEN t.metres BETWEEN ?5 * .9 AND ?5 * 1.1 ELSE t.metres IS NULL AND t.seconds BETWEEN ?6 * .9 AND ?6 * 1.1 END${unsaid(who, 't.item')} ORDER BY +t.start DESC, t.item DESC LIMIT 200) ORDER BY a.start DESC, a.item DESC`).bind(me, f.sport, f.item, f.indoor, f.metres ?? 0, f.seconds).all<Listing & { line: string | null }>();
  return results.map((r) => ({ r, route: sameWay(f, r) })).sort((a, b) => Number(b.route) - Number(a.route)).slice(0, 20).map(({ r, route }) => ({ id: r.item, title: r.title, day: r.day, minutes: Math.round(r.seconds / 60), power: whole(r.power), heart: whole(r.heart), route }));
}

/* ---- one of them ---- */
/** What a place says of it, in a line: "Morning Ride, 62 km in 2 h 24 min". */
function saidWords(s: Src, units?: Actor['units']): string { const d = saidOf(s), of = d.rec ?? d, title = d.own?.title ?? d.title ?? d.rec?.title ?? d.name, secs = of.moving ?? of.secs, far = of.metres ? distanceOf(of.metres, units) : '', long = secs ? lengthOf(Math.round(secs / 60)) : '', what = [far, long].filter(Boolean).join(' in '), all = [title, what].filter(Boolean).join(', '); return s.gone !== null ? `No longer on ${fromWords(s)}` : all || (s.source === 'strava' ? 'Sent there from here' : 'It’s there too'); }
/** Beside what was asked of them, stretch by stretch. */
async function reviewed(env: Env, f: Fit, workout: string | null): Promise<Review | null> {
  const s = workout && f.streams ? await openStreams(env, f.streams) : null; if (!s) return null; const { by } = JSON.parse(f.sums) as Sum, speed = f.sport === 'swim' ? by?.swim && 100 / by.swim : by?.run && 1000 / by.run;
  const r = Review.safeParse(JSON.parse(JSON.stringify(reviewWorkout(JSON.parse(workout!) as never, { sport: f.sport, indoor: !!f.indoor, s: fromStreams(s).s }, { ...(by?.ftp ? { ftp: by.ftp } : {}), ...(speed ? { thresholdSpeed: speed } : {}) })))); return r.success ? r.data : null;
}
/** What InFlite's own recorder writes as the device in its files (packages/fit/src/formats.js), which is the app and no device of theirs. */
const OURS = 'Fitness';
/** All that one that may only save rides is told of what it changed: which it is, and what it can say of it. */
const savedOf = ({ id, title, sport, starts, day, minutes, how, indoor, effort, gear, recorded, version, alone }: FitActivity): FitActivity => ({ id, title, sport, starts, day, minutes, load: 0, how, indoor, ...(effort === undefined ? {} : { effort }), ...(gear === undefined ? {} : { gear }), from: [], records: [], recorded, version, sums: {}, laps: [], sources: [], session: null, shares: [], sent: null, alone, same: [], places: [] });
async function whole1(c: Ctx, k: Known & { fit: Fit }): Promise<FitActivity> {
  const db = c.env.DB, me = c.actor.account, { row, fit: f, sources } = k, out = outside(c.actor), s = JSON.parse(f.sums) as Sum, used = usedOf(sources);
  const [brief, session, shares, sent, same, places] = await Promise.all([briefs(db, c.actor, [{ ...f, title: row.title, starts: row.starts, power: s.avgPwr ?? null, heart: s.avgHr ?? null, recorded: Number(!!(f.file || f.streams)) }]),
    f.session ? db.prepare(`SELECT id, workout, given, state, went, revision FROM fit_sessions WHERE id = ?1 AND account = ?2${reached(c.actor, 'fit_sessions.id')}`).bind(f.session, me).first<{ id: string; workout: string; given: string | null; state: NonNullable<FitActivity['session']>['state']; went: string | null; revision: number }>() : null,
    sharesOf(db, me, f.item, within(c.actor, 's.space')), sentOf(db, f.item), likeIt(db, me, f, c.actor),
    db.prepare(`SELECT b.kind, b.at, b.value, 1 + ${KINDS((than) => `(SELECT count(*) FROM fit_bests o WHERE o.account = ?2 AND o.sport = b.sport AND o.kind = b.kind AND o.at = b.at AND o.value ${than} b.value AND ${unbinned('o.item')}${uncounted(c.actor, 'o.item')})`)} AS rank FROM fit_bests b WHERE b.item = ?1 AND ${NAMED('b', 3)} ORDER BY b.kind DESC, b.at`).bind(f.item, me, SAID).all<FitActivity['places'][number]>()]);
  const d = dataOf<'activity'>(row), asked = session?.given ?? session?.workout ?? null;
  return { ...brief[0]!, version: row.version, notes: d.notes, device: f.device && f.device !== OURS ? f.device : undefined, line: out ? undefined : f.line ?? undefined, sums: out ? { ...s, route: undefined } : s, laps: f.laps ? JSON.parse(f.laps) as Lap[] : [], sources: sources.map((x) => ({ source: x.source, ref: x.ref, said: saidWords(x, c.actor.units), page: saidOf(x).page, used: x === used })), ...(out ? { shape: undefined } : {}),
    session: session ? { id: session.id, name: (JSON.parse(asked!) as Workout).name ?? '', state: session.state, went: session.went ? JSON.parse(session.went) as NonNullable<FitActivity['session']>['went'] : null, revision: session.revision, review: await reviewed(c.env, f, asked) } : null, shares, sent, alone: aloneOf(sources), same, places: places.results.map((p) => ({ ...p })) };
}

/* ---- the list ---- */
const SORT = { day: 'a.start', distance: 'coalesce(a.metres, 0)', load: 'a.load', climb: 'coalesce(a.climb, 0)', power: "coalesce(json_extract(a.sums, '$.avgPwr'), 0)" };
export const activityViews: Pick<Handlers<'core', Env>, 'fitness.activities' | 'fitness.activity' | 'fitness.change'> = {
  async 'fitness.activities'(c) {
    const db = c.env.DB, { q, sport, from, to, gear, sort, limit, cursor } = c.query, bind: unknown[] = [c.actor.account], and = ['a.account = ?1', unbinned('a.item')], add = (sql: (n: string) => string, v: unknown) => { bind.push(v); and.push(sql(`?${bind.length}`)); };
    if (sport) add((n) => `a.sport = ${n}`, sport); if (from) add((n) => `a.day >= ${n}`, from); if (to) add((n) => `a.day < ${n}`, to); if (gear) add((n) => `a.gear = ${n}`, gear); const told = unsaid(c.actor, 'a.item');
    for (const w of (q ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 10)) add((n) => `(instr(lower(i.title), ${n}) OR instr(lower(coalesce(json_extract(i.data, '$.notes'), '')), ${n}))`, w);
    const where = `${and.join(' AND ')}${told}`, table = 'fit_activities a JOIN items i ON i.id = a.item', total = await db.prepare(`SELECT count(*) AS n FROM ${q ? table : 'fit_activities a'} WHERE ${where}`).bind(...bind).first<number>('n') ?? 0, by = SORT[sort], after = readCursor(cursor); let more = '';
    // (one read on from another order, or made up, begins again)
    if (after?.[0] === sort && after.length === 4 && after.slice(1, 3).every((v) => typeof v === 'number') && typeof after[3] === 'string') { bind.push(...after.slice(1)); const n = bind.length; more = ` AND (${by}, a.start, a.item) < (?${n - 2}, ?${n - 1}, ?${n})`; }
    bind.push(limit + 1); const { results } = await db.prepare(`SELECT ${BRIEF}, ${by} AS "by" FROM ${table} WHERE ${where}${more} ORDER BY ${by} DESC, a.start DESC, a.item DESC LIMIT ?${bind.length}`).bind(...bind).all<Listing & { by: number }>(), page = results.slice(0, limit), last = page.at(-1), all = await briefs(db, c.actor, page);
    return { activities: outside(c.actor) ? all.map((x) => ({ ...x, shape: undefined })) : all, next: results.length > limit && last ? cursorOf(sort, last.by, last.start, last.item) : null, count: total };
  },
  async 'fitness.activity'(c) { return whole1(c, await mine(c, c.params.id)); },
  async 'fitness.change'(c) {
    const db = c.env.DB, me = c.actor.account, { version, effort, gear, session, title, sport, indoor, notes } = c.body, k = await mine(c, c.params.id), id = k.row.id; if (k.row.version !== version) throw new Refused('changed_elsewhere', undefined, { current: k.row.version });
    if (gear && !await db.prepare('SELECT 1 FROM fit_gear WHERE id = ?1 AND account = ?2').bind(gear, me).first()) throw new Refused('not_found', 'That isn’t among your gear any more.', { field: 'gear' });
    if (session && !await db.prepare(`SELECT 1 FROM fit_sessions WHERE id = ?1 AND account = ?2${reached(c.actor, 'fit_sessions.id')}`).bind(session, me).first()) throw new Refused('not_found', 'That session isn’t here any more.', { field: 'session' });
    // (whoever may say how a ride was may name it: the route has asked for that already, and the item's own rule is for items)
    const as: Ctx = { ...c, actor: { ...c.actor, scopes: '*' } }, data = { ...(sport ? { sport } : {}), ...(indoor === undefined ? {} : { indoor: indoor || null }), ...(notes === undefined ? {} : { notes: notes || null }) }; let journal = '';
    if (title !== undefined || Object.keys(data).length) journal = (await change(as, id, { version, ...(title === undefined ? {} : { title }), ...(Object.keys(data).length ? { data: data as never } : {}) })).journal;
    if ([effort, gear, session].some((v) => v !== undefined)) {
      const nums = await numbersFor(c, me); await steadily(async () => {
        // (a session it wasn't let see is none, to an app, and stays as it is)
        const now = await mine(c, id), f = now.fit, it = now.row.id, its = f.session && (c.actor.spaces === undefined || await db.prepare(`SELECT 1 FROM fit_sessions WHERE id = ?1${reached(c.actor, 'fit_sessions.id')}`).bind(f.session).first()) ? f.session : null, set = { ...(effort === undefined ? {} : { effort }), ...(gear === undefined ? {} : { gear }), ...(session === undefined || session === its ? {} : { session: null, apart: true }) }, said = [effort === undefined || effort === f.effort ? '' : effort === null ? 'how hard it was, to nothing said' : `how hard it was, to ${effort} out of 10`, gear === undefined || gear === f.gear ? '' : 'what you used', session === undefined || session === its ? '' : 'which session it was'].filter(Boolean); if (!said.length) return;
        const s = await settle(c, me, nums, { id: it, was: now.row, fit: f, sources: now.sources, still: true, set }), off = f.session && 'session' in set ? await fromSession(c, f.session, it) : { writes: [], also: [] }, on = session && 'session' in set ? await toSessions(c, me, [s], session) : { writes: [], also: [] }, e = { ...line(c, me, `Changed ${said.join(' and ')}: ${quoted(toItem(now.row, c.actor))}`, 'you', c.actor.name), item: it };
        await save(c, me, { nums, steps: [s], writes: [...off.writes, ...on.writes], also: [...off.also, ...on.also], entries: journal ? [] : journalled(db, [e]) }); journal ||= e.id;
      }, () => new Refused('busy', 'That’s changing just now. Try again in a moment.', { retry: 5 }));
    }
    const now = await mine(c, id), all = await whole1(c, now);
    // (one that may only save rides isn't told the rest of this one)
    return { activity: outside(c.actor) && !may(c.actor, 'rides:read') ? savedOf(all) : all, journal: journal || await db.prepare('SELECT id FROM journal WHERE item = ?1 ORDER BY at DESC, rowid DESC LIMIT 1').bind(id).first<string>('id') || `jrn_${crypto.randomUUID().replaceAll('-', '')}` };
  },
};
