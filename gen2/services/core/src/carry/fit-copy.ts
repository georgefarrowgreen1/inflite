// Every activity there, looked at, copied with its file, and counted against what's here. Three copies of a file have to be the
// same: as it first came, as the store gives it back, and as it comes a second time. What's shown is the older one's own figure,
// so that nobody's history changes because it moved; ours fill in what it hadn't, and a moving time there that can't be right
// (`timeOurs`). Nobody sees any of it before the switch.
import { Refused } from '@inflite/contract';
import { timeOurs, unpack, work, type Used, type Worked } from '@inflite/fit';
import { chunks, hashText, together } from '@inflite/server';
import { broke } from '../env.ts';
import { LIMITS, inTurn, kindOf, letGo, packed, put, putStreams, read, readBack, shaOf, unnamed, type Kind } from '../fitness/bytes.ts';
import { FITNESS } from '../fitness/home.ts';
import { known, save, settle, steadily, usedOf, type Known, type Nums, type Rec, type Said, type Src } from '../fitness/work.ts';
import { Stale, type Row } from '../store.ts';
import { count, listOf } from '../views/say.ts';
import { zoneOr } from '../views/when.ts';
import { AREA, DAY, HIDDEN, HOUR, MIN, blank, drop, hidden, keep, mark, moreOf, rawOf, rowsOf, type ActMore, type Counted, type Crossing, type Kept } from './fit-rows.ts';
import { fileThere, meThere, olderThere, reviewThere, type Act, type C, type Me, type OldReview } from './fit-there.ts';
import type { Carried } from './run.ts';

/** One call's go at it. */
export interface Go { c: C; db: D1Database; me: string; x: Crossing; kept: Kept; now: number; zone: string; began: number }
/** As long as one goes on, how many files it fetches, how many at once, and how big one may be to share the room with others. */
const LONG = 20e3, MANY = 40, LANES = 3, SMALL = 4 * 1024 ** 2;
export const late = (g: Go) => Date.now() - g.began > LONG;
/** How long after each failure one's tried again: five times, over a day. */
const WAITS = [MIN, 10 * MIN, HOUR, 6 * HOUR, 17 * HOUR];
/** The two of it weren't the same, which is nobody's word but the bytes'. */
class Differs extends Error {}
export const DIFFERS = 'came across differently each time', GONE = 'not in the list any more';

/* ---- 1. what's there ---- */
/** What the older Fitness calls it, and what its service does: "s123" is Strava's 123, "g123-2" the second leg of Garmin's 123. */
export function nameOf(id: string): [source: string, ref: string] { const m = /^([sg])(\d+(?:-\d+)?)$/.exec(id); return m ? [m[1] === 's' ? 'strava' : 'garmin', m[2]!] : ['older', id]; }
/** Rows for what it's just said, or as many of them as say anything new. */
async function noted(g: Go, acts: Act[]): Promise<Carried[]> {
  const had = new Map((await rowsOf(g.db, g.me, ['activity'], 'AND ref IN (SELECT value FROM json_each(?3))', JSON.stringify(acts.map((a) => a.id)))).map((r) => [r.ref, r]));
  return acts.flatMap((a) => { const raw = JSON.stringify(a), r = had.get(a.id); if (!r) return [blank(g.c, 'activity', a.id, raw, { there: a.start, state: 'found', more: JSON.stringify({ src: nameOf(a.id) } satisfies ActMore) })]; if (r.raw === raw) return []; const left = r.state === 'left' && moreOf(r).removed; return [{ ...r, raw, there: a.start, ...(left ? {} : { state: 'found' as const, sha: null, here: null, error: null, tries: 0, at: g.now }) }]; });
}
/** The whole list, a page at a time, from wherever it had got to. False: there's more of it to read. */
export async function look(g: Go): Promise<boolean> {
  const { c, db, me, kept } = g, on = async (acts: Act[], more: boolean) => { const last = acts.at(-1), rows = await noted(g, acts); kept.page = more && last ? { start: last.start, id: last.id } : null; await together(db, [...keep(db, me, rows), mark(db, me, { kept })]); };
  if (kept.page === undefined) { const m = await meThere(c); kept.at = m.at; await on(m.acts, !!m.more); } while (kept.page) { if (late(g)) return false; const r = await olderThere(c, kept.page); await on(r.acts, r.more); } return true;
}
/** What's changed since, and what isn't there any more. (Asked again for the last minute it answered for, as one saved in that moment could have been missed)
 *  That one's gone is believed when it's been said twice, an hour apart (`wait`: when to ask again), and never by itself of all of them, or of more than three and a fifth: `asks` are those. `unread`: how many it has that weren't on any page of its list. */
export async function lookAgain(g: Go): Promise<{ me: Me; wait: number | null; asks: Carried[]; missing: Carried[]; unread: number }> {
  const { c, db, me, kept } = g, m = await meThere(c, kept.at! - MIN), rows = await noted(g, m.acts); kept.at = m.at; await together(db, [...keep(db, me, rows), mark(db, me, { kept })]);
  const ids = new Set(m.ids), all = await rowsOf(db, me, ['activity']), had = new Set(all.map((r) => r.ref)), turned: Carried[] = [], gone: { r: Carried; since: number }[] = [], own: Carried[] = [], as = (r: Carried, missing?: number) => { const { missing: _, kept: __, ...more } = moreOf(r); const n = { ...r, more: JSON.stringify({ ...more, ...(missing === undefined ? {} : { missing }) }) }; turned.push(n); return n; };
  // (one that had gone from there before they last went back is theirs already, and has nothing to wait for)
  for (const r of all) { const { missing, away, kept: stays } = moreOf<ActMore & { away?: 1 }>(r); if (ids.has(r.ref)) { if (missing !== undefined || stays) as(r); } else if (away) own.push(r); else if (!stays) gone.push({ r: missing === undefined ? as(r, g.now) : r, since: missing ?? g.now }); }
  if (turned.length) await together(db, keep(db, me, turned)); const missing = gone.filter((x) => x.r.state !== 'left'), of = all.filter((r) => r.state !== 'left').length - own.length, few = missing.length < of && missing.length <= Math.max(3, of / 5), sureOf = gone.filter((x) => x.since <= g.now - HOUR), left = missing.filter((x) => x.since > g.now - HOUR);
  const out = [...own, ...sureOf.filter((x) => few || x.r.state === 'left').map((x) => x.r)]; if (out.length) await uncopy(g, out);
  // (those nobody sees yet count as removed, and whatever's been that for a month is emptied)
  await db.prepare(`UPDATE items SET deleted = ?2, gone = ?2 WHERE deleted IS NOT NULL AND gone IS NOT NULL AND id IN (SELECT item FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND item IS NOT NULL)`).bind(me, g.now).run();
  return { me: m, wait: left.length ? Math.min(...left.map((x) => x.since)) + HOUR : null, asks: few ? [] : sureOf.filter((x) => x.r.state !== 'left').map((x) => x.r), missing: left.map((x) => x.r), unread: m.ids!.filter((id) => !had.has(id)).length };
}
/** Those it says have gone, and more of them than is believed: whatever's been copied is kept, as here as all the rest, and there's nothing to keep of any other. */
export async function keepGone(g: Go, rows: Carried[]): Promise<void> {
  const have = rows.filter((r) => r.state === 'copied'); await together(g.db, keep(g.db, g.me, have.map((r) => { const { missing: _, ...more } = moreOf(r); return { ...r, more: JSON.stringify({ ...more, kept: true } satisfies ActMore) }; }))); await uncopy(g, rows.filter((r) => r.state !== 'copied'));
}
/** What they've thrown away here since it was copied stays thrown away, and isn't counted. And one they've put back again is to come after all, while there's still copying to do (`more`). */
export async function thrownAway(g: Pick<Go, 'db' | 'me' | 'now'>, more = false): Promise<void> {
  const of = `account = ?1 AND area = '${AREA}' AND kind = 'activity'`, IN = 'item IN (SELECT id FROM items WHERE owner = ?1 AND'; await together(g.db, [g.db.prepare(`UPDATE carried SET state = 'left', more = json_set(more, '$.removed', json('true')) WHERE ${of} AND state = 'copied' AND ${IN} deleted IS NOT NULL AND gone IS NULL)`).bind(g.me),
    ...more ? [g.db.prepare(`UPDATE carried SET state = 'found', here = NULL, tries = 0, at = ?2, more = json_remove(more, '$.removed') WHERE ${of} AND state = 'left' AND json_extract(more, '$.removed') = 1 AND ${IN} deleted IS NULL)`).bind(g.me, g.now)] : []]);
}

/* ---- 2. one of them ---- */
const SPORTS = new Set(['ride', 'run', 'swim', 'walk', 'row', 'strength', 'other']), sportOf = (s: string) => (SPORTS.has(s) ? s : 'other') as Worked['sport'], num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined, tidy = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
/** The sums are done with the very numbers the older one used for that ride, which it kept with it. */
export function numbersOf(a: Act): Nums { const s = a.sum ?? {}, used = tidy({ ftp: num(s.ftp), heart: num(s.lthr), run: num(s.runPace), swim: num(s.css) }) as Used; return { on: () => used, seen: () => Promise.resolve(undefined) }; }
const some = (v?: (number | null)[]) => !!v?.some((x) => x !== null && x > 0);
export const recOf = (w: Worked, of: number): Rec => tidy({ title: w.name ?? undefined, start: w.start, secs: w.sums.secs ?? w.seconds, moving: w.sums.moving ?? w.seconds, sport: w.sport, guessed: w.guessed || undefined, indoor: w.indoor, metres: w.metres ?? undefined, climb: w.climb ?? undefined, power: w.sums.avgPwr, heart: w.sums.avgHr, device: w.device ?? undefined, has: { n: w.streams.n, power: some(w.streams.power), heart: some(w.streams.heart), place: !!w.streams.lat?.some((x) => x !== null) }, of }) as Rec;
export function saysOf(a: Act, rec?: Rec): Said {
  const s = a.sum ?? {}, page = /^s(\d+)$/.exec(a.id) ? `https://www.strava.com/activities/${a.id.slice(1)}` : /^g(\d+)$/.exec(a.id) ? `https://connect.garmin.com/modern/activity/${a.id.slice(1)}` : undefined;
  return tidy({ title: a.name?.trim() || undefined, start: a.start, secs: num(s.secs), moving: timeOurs(s, a.sport, rec?.moving) ? undefined : num(s.moving), sport: sportOf(a.sport), indoor: a.indoor || undefined, metres: num(s.dist), climb: num(s.ascent), power: num(s.avgPwr), heart: num(s.avgHr), page, older: true as const, name: a.file ?? undefined, rec, ...(a.device ? { detail: { device: a.device.slice(0, 200) } } : {}) }) as Said;
}
interface Read1 { leg: Worked | null; unread?: ActMore['unread']; kind: Kind; of: number }
/** What's in its file: of several, the one that began when the row did. One that can't be read is kept all the same, and its figures are the older one's. */
export async function inside(c: C, a: Act, bytes: Uint8Array): Promise<Read1> {
  const all: Worked[] = []; let why: ActMore['unread'], kind: Kind = a.type ?? 'fit';
  try { for await (const f of unpack(bytes, { ...LIMITS, name: a.file ?? '' })) { if ('why' in f) { why = f.why === 'big' || f.why === 'most' ? 'big' : 'cant'; continue; } kind = kindOf(f.bytes) ?? kind; all.push(...await read(c, numbersOf(a), { bytes: f.bytes, name: f.name }, kindOf(f.bytes), sportOf(a.sport))); } } catch (e) { if (e instanceof Refused) throw e; why = 'cant'; }
  const near = all.filter((w) => Math.abs(w.start - a.start) <= MIN).sort((x, y) => Math.abs(x.start - a.start) - Math.abs(y.start - a.start))[0], leg = near ?? (all.length === 1 ? all[0]! : null); return { leg, kind, of: all.length, ...(leg ? {} : { unread: why ?? 'cant' }) };
}
/** Which of its figures come out differently when they're worked out again here. Where its moving time can't be right, that isn't one, and nor is what followed from it: its load and its power are looked at beside a reading done its way, with every gap a stop. So are those of one that stopped, as it counts the time stopped in both and we don't. */
function differing(a: Act, w: Worked): string[] {
  const s = a.sum ?? {}, ours = w.sums.moving ?? w.seconds, bad = timeOurs(s, a.sport, ours), as = bad || s.moving !== s.secs ? work({ kind: 'streams', streams: w.streams }, w.sport, () => numbersOf(a).on(''), true)[0]! : w, far = (was: unknown, now: number | null | undefined, by: number) => typeof was === 'number' && now !== null && now !== undefined && Math.abs(was - now) > by, dist = num(s.dist);
  return [far(s.tss, as.load, 1) && 'load', dist && far(dist, w.metres, dist * .005) && 'distance', !bad && far(s.moving, ours, 2) && 'time', far(s.np, as.sums.np, 1) && 'power'].filter((x): x is string => !!x);
}
const key = (s: Pick<Src, 'source' | 'ref'>) => `${s.source}\n${s.ref}`, thrown = (r: Row) => r.deleted !== null && r.gone === null;
/** The item it's known by here already, if it is, and what we have of it from there. */
async function whose(g: Go, r: Carried, source: string, ref: string): Promise<{ k: Known | null; src: Src | null; bin: Row | null }> {
  const { db, me } = g, src = await db.prepare('SELECT * FROM fit_sources WHERE account = ?1 AND source = ?2 AND ref = ?3').bind(me, source, ref).first<Src>(), was = await db.prepare('SELECT id FROM items WHERE owner = ?1 AND source = ?2 AND ref = ?3').bind(me, FITNESS, r.ref).first<string>('id'), ids = [src?.item, r.item, was].flatMap((x) => x ?? []), here = await known(db, ids), all = ids.flatMap((id) => here.get(id) ?? []).filter((k) => k.row.owner === me);
  // (removed here is removed, whichever of them it was)
  const bin = all.find((k) => thrown(k.row))?.row ?? null; return { k: bin ? null : all[0] ?? null, src, bin };
}
async function bring(g: Go, r: Carried): Promise<void> {
  const { c, db, me } = g, a = rawOf<Act>(r), had = moreOf(r), [source, ref] = nameOf(a.id), one = await whose(g, r, source, ref), done = (o: Partial<Carried>, more: ActMore) => keep(db, me, [{ ...r, state: 'copied', here: null, error: null, tries: 0, at: g.now, ...o, more: JSON.stringify({ src: [source, ref], ...more }) }]);
  if (one.bin) { const now: Src = { account: me, source, ref, item: one.bin.id, said: '{}', mark: null, gone: null, file: 'passed', tries: 0, due: null, key: null, kind: null, size: 0, sha: null, at: g.now }; await save(c, me, { steps: [], sources: one.src ? [] : [{ now, was: null }], also: done({ state: 'left', item: one.bin.id }, { removed: true }) }); return; }
  // (copied before and gone back from: still there, and still the same, it needn't come again)
  const at = one.src && (one.src.key ?? (one.k?.fit && usedOf(one.k.sources)?.ref === ref ? one.k.fit.file : null));
  if (r.sha && one.k?.fit?.was && at && one.src!.sha === r.sha && r.size === a.size) { const b = await readBack(c.env, at); if (b.sha256 === r.sha) { await together(db, done({ item: one.k.row.id }, { ...had, removed: undefined, review: await reviewThere(c, a.id) })); return; } }
  const keys: string[] = [];
  try {
    let bytes = await fileThere(c, a.id); const sha = await shaOf(bytes); if (bytes.length !== a.size) throw new Differs(DIFFERS); const file = await put(c, await packed(bytes)); keys.push(file.key);
    const back = await readBack(c.env, file.key); bytes = await fileThere(c, a.id); if (back.sha256 !== sha || back.size !== a.size || await shaOf(bytes) !== sha) throw new Differs(DIFFERS);
    const review = await reviewThere(c, a.id), { leg, unread, kind, of, off } = await inTurn(async () => { const r = await inside(c, a, bytes); return { ...r, off: r.leg ? differing(a, r.leg) : [] }; }, 2 * MIN), streams = leg && await putStreams(c, leg.streams); if (streams) keys.push(streams.key); bytes = new Uint8Array();
    const freed = await steadily(async () => {
      const { k, src, bin } = await whose(g, r, source, ref); if (bin) throw new Stale(); const others = (k?.sources ?? []).filter((s) => key(s) !== key({ source, ref })), cur = usedOf(others), beside = !!cur && !!k?.fit?.file, id = k?.row.id ?? `${HIDDEN}${(await hashText(JSON.stringify([c.actor.gen1!.id, a.id]))).slice(0, 32)}`, rec = leg ? recOf(leg, of) : undefined, seen = !!k && !hidden(k.row);
      // (another recording of it is in use, from when it was here before: this one's kept whole beside it)
      const mine: Src = { account: me, source, ref, item: id, said: JSON.stringify(saysOf(a, rec)), mark: src?.mark ?? null, gone: null, file: 'had', tries: 0, due: null, key: beside ? file.key : null, kind: beside ? kind : null, size: beside ? file.size : 0, sha, at: g.now };
      const s = await settle(c, me, numbersOf(a), { id, was: k?.row ?? null, fit: beside ? k.fit : null, sources: [...others, mine], still: seen, ...(beside ? {} : { ...(leg ? { worked: leg } : {}), file: { file: file.key, name: a.file ?? null, kind, size: file.size, sha, streams: streams?.key ?? null, streams_size: streams?.size ?? 0 } }), set: { was: beside && k.fit!.was ? k.fit!.was : r.raw } });
      if (k?.fit) { s.before = k.fit; Object.assign(s.fit, { updated: Math.max(g.now, k.fit.updated + 1) }, beside ? {} : { effort: k.fit.effort, gear: k.fit.gear, session: k.fit.session }); } if (!seen) Object.assign(s.row, { deleted: g.now, gone: g.now });
      const old = [...beside ? [streams?.key] : [k?.fit?.file, k?.fit?.streams], src?.key].flatMap((x) => x ?? []);
      await save(c, me, { steps: [s], sources: [{ now: mine, was: src }], named: keys.filter((x) => !old.includes(x)), freed: old, also: done({ item: id, size: a.size, sha }, { review, ...(unread ? { unread } : {}), ...(off.length ? { off } : {}) }) }); return old;
    }, () => new Refused('busy', undefined, { retry: 5 })); await letGo(c.env, freed);
  } catch (e) { if (e instanceof Differs) await letGo(c.env, keys); else await unnamed(c.env, keys, e); throw e; }
}
/** The older one isn't well, or isn't answering: that's no fault of the ride's, and everything waits for it. */
export const itsFault = (e: unknown) => e instanceof Refused && ['source_down', 'source_signed_out', 'slow_down', 'changed_elsewhere', 'busy'].includes(e.code);
/** Or it's well, and it's only this that it can't give: it still says who they are. Then nothing else waits for it, and it's tried again by itself. */
export const onlyThis = async (c: C, e: unknown, since: number): Promise<boolean> => e instanceof Refused && e.code === 'source_down' && await meThere(c, since).then(() => true, () => false);
/** As many as there's time for. Gives how many are still to do now. */
export async function copies(g: Go): Promise<number> {
  const { db, me } = g, due = `AND state = 'found' AND at <= ?3`, all = await rowsOf(db, me, ['activity'], `${due} ORDER BY there DESC LIMIT ${MANY}`, g.now), one = async (r: Carried) => {
    try { await bring(g, r); } catch (e) {
      const only = itsFault(e) && await onlyThis(g.c, e, g.now); if (itsFault(e) && !only) throw e; if (!(e instanceof Differs) && !(e instanceof Refused)) broke('carry.fitness', e); const wait = WAITS[r.tries];
      await together(db, keep(db, me, [{ ...r, tries: r.tries + 1, state: wait === undefined ? 'stuck' : 'found', error: e instanceof Differs ? DIFFERS : e instanceof Refused && e.code === 'not_found' ? 'isn’t there any more' : only ? 'couldn’t be opened there' : 'couldn’t be kept here', at: g.now + (wait ?? 0) }]));
      // (the first time, it may be stumbling over more than this one, so it's left alone for a moment)
      if (only && !r.tries) throw e;
    }
  };
  const small = all.filter((r) => rawOf<Act>(r).size <= SMALL), large = all.filter((r) => rawOf<Act>(r).size > SMALL); let stop: unknown;
  await Promise.all(Array.from({ length: LANES }, async () => { for (let r = small.shift(); r && !stop && !late(g); r = small.shift()) await one(r).catch((e) => { stop ??= e; }); })); if (stop) throw stop; for (const r of large) { if (late(g)) break; await one(r); }
  return await db.prepare(`SELECT count(*) AS n FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND state = 'found' AND at <= ?2`).bind(me, g.now).first<number>('n') ?? 0;
}
/** What they've said of a ride isn't a change to it there, so those of the last sixty days are asked for again. (Of one that isn't there any more it could only say that there's nothing) */
export async function reviewsAgain(g: Go): Promise<void> {
  const { c, db, me } = g, all = await rowsOf(db, me, ['activity'], "AND state = 'copied' AND there > ?3 AND json_extract(more, '$.missing') IS NULL AND json_extract(more, '$.kept') IS NULL", g.now - 60 * DAY), changed: Carried[] = [], left = [...all];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let r = left.shift(); r; r = left.shift()) { const now = await reviewThere(c, r.ref), more = moreOf(r); if (JSON.stringify(now) !== JSON.stringify(more.review ?? null)) changed.push({ ...r, more: JSON.stringify({ ...more, review: now }) }); } })); if (changed.length) await together(db, keep(db, me, changed));
}

/* ---- 3. counted ---- */
interface Beside { ref: string; state: string; item: string | null; start: number; sport: string; size: number; dist: number | null; time: number | null; moved: number | null; whole: number | null; ours: number | null; climb: number | null; load: number | null; held: number; sha: string | null; error: string | null; more: string; now: number | null; is: string | null; seconds: number | null; metres: number | null; up: number | null; load2: number | null; own: number; theirs: number; file: number; source: number }
const SIDES = `SELECT k.ref, k.state, k.item, k.there AS start, json_extract(k.raw, '$.sport') AS sport, json_extract(k.raw, '$.size') AS size, json_extract(k.raw, '$.sum.dist') AS dist, coalesce(json_extract(k.raw, '$.sum.moving'), json_extract(k.raw, '$.sum.secs')) AS time, json_extract(k.raw, '$.sum.moving') AS moved, json_extract(k.raw, '$.sum.secs') AS whole, CASE WHEN s.key IS NULL THEN json_extract(s.said, '$.rec.moving') END AS ours, json_extract(k.raw, '$.sum.ascent') AS climb, json_extract(k.raw, '$.sum.tss') AS load, k.size AS held, k.sha, k.error, k.more,
  a.start AS now, a.sport AS "is", a.seconds, a.metres, a.climb AS up, a.load AS load2, coalesce(json_extract(a.was, '$.id') = k.ref, 0) AS own,
  ${['minutes', 'distance', 'climb', 'load', 'sport'].map((f) => `json_extract(i.data, '$.${f}') IS NOT json_extract(a.wrote, '$.${f}')`).join(' OR ')} OR i.starts IS NOT json_extract(a.wrote, '$.starts') AS theirs, a.file IS NOT NULL OR s.key IS NOT NULL AS file, s.ref IS NOT NULL AS source
  FROM carried k LEFT JOIN fit_activities a ON a.item = k.item LEFT JOIN items i ON i.id = k.item LEFT JOIN fit_sources s ON s.account = k.account AND s.source = json_extract(k.more, '$.src[0]') AND s.ref = json_extract(k.more, '$.src[1]') WHERE k.account = ?1 AND k.area = '${AREA}' AND k.kind = 'activity'`;
const close = (there: number | null, here: number | null, by: number) => there === null || !there && !here || here !== null && Math.abs(there - here) <= by;
/** Its moving time: the older one's, or, where that can't be right and ours can, one that can. (The older one's stays where ours can't either, or where another recording of the ride is the one that's used and has nothing better.) */
const timed = (b: Beside) => { const can = (ours: number | null) => timeOurs({ moving: b.moved, secs: b.whole, dist: b.dist } as Parameters<typeof timeOurs>[0], b.sport, ours); return can(b.seconds) || !can(b.ours) && close(b.time, b.seconds, 2); };
/** Whether one here says what the older one does. Two there may be one here, when it was put together from both before; and what somebody has changed here since is theirs. */
const agrees = (b: Beside) => !!b.source && !!b.file && b.now !== null && b.sha !== null && b.held === b.size && (!b.own || !!b.theirs || b.now === b.start && b.is === sportOf(b.sport) && timed(b) && close(b.dist, b.metres, Math.max(1, (b.dist ?? 0) * .005)) && close(b.climb, b.up, 1) && close(b.load, b.load2, 1));
export interface Sides { activities: [there: number, here: number]; files: [there: number, here: number]; bytes: [there: number, here: number]; by: Counted['by']; /** what's kept but doesn't say the same */ wrong: string[]; stuck: { name: string; error: string | null }[]; removed: number; unread: string[]; off: string[] }
/** Both sides, ride by ride, from what it last said and what the tables here hold. */
export async function sides(g: Pick<Go, 'db' | 'me' | 'zone'>): Promise<Sides> {
  const { results } = await g.db.prepare(SIDES).bind(g.me).all<Beside>(), out: Sides = { activities: [0, 0], files: [0, 0], bytes: [0, 0], by: {}, wrong: [], stuck: [], removed: 0, unread: [], off: [] };
  for (const b of results) {
    const more = JSON.parse(b.more) as ActMore; if (b.state === 'left') { if (more.removed) out.removed++; continue; }
    const ok = (b.state === 'copied' || b.state === 'here') && agrees(b), of = out.by[`${sportOf(b.sport)} ${new Date(b.start).getUTCFullYear()}`] ??= [0, 0]; out.activities[0]++; out.files[0]++; out.bytes[0] += b.size; of[0]++; if (ok) { out.activities[1]++; out.files[1]++; out.bytes[1] += b.held; of[1]++; } else if (b.state === 'copied') out.wrong.push(b.ref);
    if (b.state === 'stuck' || more.missing !== undefined) out.stuck.push({ name: b.ref, error: more.missing === undefined ? b.error : GONE }); if (more.unread) out.unread.push(b.ref); if (more.off?.length) out.off.push(b.ref);
  }
  return out;
}
const NAMED = 5, several = (names: string[]) => names.length > NAMED ? `${listOf([...names.slice(0, NAMED - 1), `${names.length - NAMED + 1} more`])}` : listOf(names);
/** Names for a few of them, as they'd know them: "Ditchling loop". */
export async function called(g: Pick<Go, 'db' | 'me'>, refs: string[]): Promise<string> { const { results } = await g.db.prepare(`SELECT coalesce(nullif(json_extract(raw, '$.name'), ''), ref) AS name FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND ref IN (SELECT value FROM json_each(?2)) ORDER BY there DESC`).bind(g.me, JSON.stringify(refs)).all<{ name: string }>(); return several(results.map((r) => r.name.slice(0, 40))); }
/** What it went on without, and what it kept that's gone from there: a sentence each, for as long as it's here, as nothing else says where they are. (Of planned routes only the last: any before it isn't there now either) */
export async function behindSaid(g: Pick<Go, 'db' | 'me'>): Promise<string[]> {
  const acts = async (where: string) => (await rowsOf(g.db, g.me, ['activity'], where)).map((r) => r.ref), left = await acts("AND state = 'left' AND error IS NOT NULL AND json_extract(more, '$.removed') IS NULL"), kept = await acts("AND state IN ('copied', 'here') AND json_extract(more, '$.kept') IS NOT NULL"), [route] = await rowsOf(g.db, g.me, ['route'], 'ORDER BY at DESC, part DESC LIMIT 1');
  return [...left.length ? [`${count(left.length, 'activity', 'activities')} couldn’t be brought, and stayed behind in the older InFlite: ${await called(g, left)}.`] : [], ...kept.length ? [`${count(kept.length, 'activity', 'activities')} the older InFlite no longer has ${kept.length === 1 ? 'has' : 'have'} been kept here: ${await called(g, kept)}.`] : [], ...route && (route.state === 'left' || route.state === 'stuck') && route.error ? [route.error] : []];
}
/** One that was copied and doesn't agree after all is done again, as one that failed. */
export async function doAgain(g: Go, refs: string[]): Promise<void> { if (refs.length) await g.db.prepare(`UPDATE carried SET state = CASE WHEN tries >= ${WAITS.length} THEN 'stuck' ELSE 'found' END, tries = tries + 1, sha = NULL, error = ?3, at = ?4 WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND ref IN (SELECT value FROM json_each(?2))`).bind(g.me, JSON.stringify(refs), 'came out differently here', g.now + MIN).run(); }

/* ---- taken out again ---- */
/** What was copied, taken out as if it never had been, and what's written of it with it, unless that's to `stay`. Whatever's here of a ride for any other reason stays, and so does all of one that's theirs from when it was here before. */
export async function uncopy(g: Go, rows: Carried[], stay = false): Promise<void> {
  for (const lot of chunks(rows, 200)) {
    const { db, me } = g, here = await known(db, lot.flatMap((r) => r.item ?? [])), keys: string[] = [], ids: string[] = [], alone: string[] = [], refs: [string, string][] = [];
    for (const r of lot) { const k = r.item ? here.get(r.item) : undefined, src = moreOf(r).src ?? nameOf(r.ref); if (!k || k.row.owner !== me || moreOf(r).removed || k.row.source === 'inflite' && !hidden(k.row)) continue; if (k.sources.some((s) => key(s) !== key({ source: src[0], ref: src[1] }))) continue; refs.push(src); keys.push(...[k.fit?.file, k.fit?.streams, ...k.sources.map((s) => s.key)].flatMap((x) => x ?? [])); ids.push(k.row.id); if (k.row.id.startsWith(HIDDEN) && hidden(k.row)) alone.push(k.row.id); }
    const v = JSON.stringify(ids), IN = 'item IN (SELECT value FROM json_each(?1))';
    await together(db, [...ids.length ? [db.prepare(`DELETE FROM fit_bests WHERE ${IN}`).bind(v), db.prepare(`DELETE FROM fit_activities WHERE ${IN}`).bind(v), db.prepare('DELETE FROM fit_sources WHERE account = ?1 AND (source, ref) IN (SELECT json_extract(value, \'$[0]\'), json_extract(value, \'$[1]\') FROM json_each(?2))').bind(me, JSON.stringify(refs)), db.prepare('DELETE FROM items WHERE deleted IS NOT NULL AND id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(alone))] : [], ...stay ? keep(db, me, lot.map((r) => ({ ...r, item: null, sha: null }))) : drop(db, lot)]); await letGo(g.c.env, keys);
  }
}
export const zoneFor = (c: C) => zoneOr(c.actor.zone);
