// The plan, made here: 14 days ahead, or to the end of a programme. The first week is firm. What a person did stands: a session they moved, changed or
// timed stays as they left it, one they took out is a rest day, and the rest is made round them. Making it twice writes nothing the second time.
import { Refused, type FitSettings, type OutputOf, type Session, type Sport } from '@inflite/contract';
import { PLANS, dayOf, easingInto, measured, planOf, toWall, wallOf, wetDays, workoutFromId, type Act, type PlanAsk, type PlanMade, type PlannedSession, type Prescription, type Used } from '@inflite/fit';
import { iso, type Handlers } from '@inflite/server';
import { broke, type Ctx, type Env } from '../env.ts';
import { reached } from './alone.ts';
import { anywhere } from '../spaces.ts';
import { journalled, commit, contentOf, dataOf, detachQuietly, explain, findAll, type Entry, type Row, type Write } from '../store.ts';
import { CHANGED, said as line } from '../journal.ts';
import { cap, count, dateName, dayName, lengthOf, listOf } from '../views/say.ts';
import { forecast, homeOf, type Forecast } from '../views/weather.ts';
import { DAY, HOUR, MIN, addDays, dayAt, daysFrom, eachDay, instantOn, offsetAt, startOf, weekday, zoneOr } from '../views/when.ts';
import { purseFor } from '../weather/budget.ts';
import { light, type Point } from '../weather/sun.ts';
import { breaksFor } from './breaks.ts';
import { fitnessHome } from './home.ts';
import { CHOSEN, added, byHand, dayOfItem, itemOf, keepWas, live, outingOf, placesFor, planId, putRows, rowFor, shapeOf, usualStart, workoutIn, workoutNow, type Kept, type Was } from './kept.ts';
import { nightsOf } from './nights.ts';
import { KINDS, racesOf, weighed } from './races.ts';
import { sessionsOf } from './sessions.ts';
import { chosenIn, withThese } from './settings.ts';
import { tellChanged } from './tell.ts';
import { numbersFor, steadily, type Nums } from './work.ts';

type Views = Handlers<'core', Env>; type Phase = PlanMade['weeks'][number]['phase'];
/** What was planned last, in `fit_people`. `day`: the day it was made from. `rest`: days that somebody has made one, by moving what was on it or taking it out. `put`: the day the plan had each session on, for as long as that's to come. */
export interface Planned { day: string; end: string; weeks: { from: string; phase: Phase }[]; rest: string[]; put?: { [id: string]: string } }
export interface Person { settings: FitSettings; version: number; planned: Planned | null; due: number | null; told: Told }
/** What's been said already, so that it's never said twice, and what an Undo would need. Each part is written by itself. */
export interface Told { /** activities that were said to be in, the last of them */ in?: string[]; /** what today's reminder said, and its day */ remind?: { day: string; ids: string[] }; /** the day a change to today was last told, and which */ changed?: { day: string; is: string }; was?: Was }
export async function personOf(db: D1Database, account: string): Promise<Person | null> {
  const r = await db.prepare('SELECT data, version, planned, plan_due, told FROM fit_people WHERE account = ?1').bind(account).first<{ data: string; version: number; planned: string | null; plan_due: number | null; told: string }>();
  return r && { settings: chosenIn(r.data), version: r.version, planned: r.planned ? JSON.parse(r.planned) as Planned : null, due: r.plan_due, told: JSON.parse(r.told) as Told };
}

/* ---- what it's made from ---- */
/** How far back the engines look, and how far on a plan goes. */
export const BACK = 126, AHEAD = 13; const WHO = 'Your plan';
export const numbersOn = async (nums: Nums, day: string): Promise<Used> => { const n = nums.on(day); if (n.ftp) return n; const ftp = await nums.seen(day); return ftp ? { ...n, ftp } : n; };
/** One night a day, all from one place: two watches don't measure alike, so a variability they wrote in themselves isn't one to set beside a watch's. */
async function nightsFor(c: Ctx, today: string, from: FitSettings['nights']): Promise<PlanAsk['nights'][number][]> {
  const first = addDays(today, -BACK), all = await nightsOf(c, first, today, from); return [...eachDay(first, addDays(today, 1))].flatMap((d) => { const n = all.on(d); if (!n) return []; const { source, hrv, ...r } = n; return [hrv === undefined || source !== all.source && r.low === undefined ? r : { ...r, hrv }]; });
}
/** The forecast as 1.0's sums read one, with which hours are light there. They take one offset for all of it, so it's the one on the day that's asked about: the clocks may change before then. */
export function hoursOf(f: Forecast, spot: Point, day: string): { offset: number; hours: { t: number; day: boolean; temp: number; feels?: number; wind: number; gust?: number; dir?: number; pop?: number; rain: number }[] } {
  const sun = new Map(f.days.map((d) => [d.date, d])); return { offset: offsetAt(f.zone, instantOn(f.zone, day, '12:00')) / 1000, hours: f.hours.map((h) => {
    // (a day with no sunrise or no sunset is light all day or not at all, so the sun itself is asked)
    const t = Date.parse(h.at), d = sun.get(dayAt(f.zone, t)), lit = d?.sunrise && d.sunset ? t >= Date.parse(d.sunrise) && t < Date.parse(d.sunset) : light(t + 30 * MIN, spot); return { t, day: lit, temp: h.temp, ...(h.feels === undefined ? {} : { feels: h.feels }), wind: h.wind, ...(h.gust === undefined ? {} : { gust: h.gust }), ...(h.dir === undefined ? {} : { dir: h.dir }), ...(h.chance === undefined ? {} : { pop: h.chance }), rain: h.rain ? Math.max(.2, h.mm) : 0 };
  }) };
}
/** The wet days ahead at home, each by its own clock. */
export const wetOf = async (c: Ctx): Promise<string[]> => { try { const home = await homeOf(c.env, c.actor, +c.now); if (!home) return []; const f = await forecast(c.env, home, +c.now, purseFor(c.actor, true)); const days = new Map<string, Forecast['hours']>(); for (const h of f.hours) { const d = dayAt(f.zone, Date.parse(h.at)); days.set(d, [...days.get(d) ?? [], h]); } return [...days].filter(([d, hours]) => wetDays(hoursOf({ ...f, hours }, home, d))[d]).map(([d]) => d); } catch { return []; } };
/** What they've done, each on the day it was for them, with the load it has here. `of`: which of it, for what isn't to be seen yet. */
export async function doneOf(db: D1Database, me: string, zone: string, today: string, of = 'i.deleted IS NULL'): Promise<Act[]> {
  const { results } = await db.prepare(`SELECT a.item AS id, i.title AS name, a.start, a.day, a.sport, a.indoor, a.load, a.seconds, a.sums FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.day BETWEEN ?2 AND ?3 AND ${of}`).bind(me, addDays(today, -BACK), today).all<{ id: string; name: string; start: number; day: string; sport: Sport; indoor: number; load: number; seconds: number; sums: string }>();
  return results.map((r) => { const wall = toWall(r.start, zone); return { id: r.id, name: r.name, start: dayOf(wall) === r.day ? wall : wallOf(r.day) + 12 * HOUR, sport: r.sport, indoor: !!r.indoor, sum: { secs: r.seconds, moving: r.seconds, ...JSON.parse(r.sums) as object, tss: r.load } }; });
}
/** How the plan's own sessions went, which is what it goes by to ask for a little more, or less. */
async function wentOf(db: D1Database, me: string, today: string, nums: Nums): Promise<Prescription[]> {
  const { results } = await db.prepare("SELECT s.id, s.day, coalesce(s.given, s.workout) AS workout, s.went, s.made, a.effort, a.seconds FROM fit_sessions s LEFT JOIN fit_activities a ON a.item = s.activity WHERE s.account = ?1 AND s.day >= ?2 AND s.day < ?3 AND (s.went IS NOT NULL AND s.state IN ('done', 'reduced', 'skipped') OR a.effort IS NOT NULL)").bind(me, addDays(today, -56), today).all<{ id: string; day: string; workout: string; went: string | null; made: number; effort: number | null; seconds: number | null }>(), out: Prescription[] = [];
  for (const r of results) {
    const n = await numbersOn(nums, r.day), ftp = n.ftp ?? 200, w = workoutFromId((JSON.parse(r.workout) as { id?: string }).id, ftp); if (!w) continue;
    // (said of the ride and not of the session, how hard it was counts just the same: it was all done unless it was a good deal shorter)
    const went = r.went ? JSON.parse(r.went) as Session['went'] : null, short = r.seconds !== null && r.seconds < measured(w as Parameters<typeof measured>[0], n).minutes * 60 * .8; out.push({ id: r.id, day: r.day, ftp, created: r.made, workout: w, feedback: went ? { completion: went.completion, reason: went.reason, effort: went.effort } : { completion: short ? 'reduced' : 'completed', reason: 'none', effort: r.effort! } });
  }
  return out;
}

/** Every session from today on, sorted into whose it is to say. */
interface Taken { /** the plan's to change */ free: { row: Kept; item: Row; workout: Session['workout'] }[]; /** not the plan's: theirs, a rule's, agreed, or done */ held: { day: string; workout: Session['workout'] | null }[]; /** rows to put right, that make no difference to anyone */ mend: { now: Kept; was: number | null }[]; drop: Kept[]; rest: string[]; /** every one that's in the diary */ ids: Set<string>; /** where the plan had those that somebody has moved */ put: { [id: string]: string } }
async function takenOf(c: Ctx, today: string, was: Was, n: Used, race: { item: string | null } | null, put: { [id: string]: string }): Promise<Taken> {
  const db = c.env.DB, me = c.actor.account, zone = zoneOr(c.actor.zone), [{ results: rows }, { results: outings }] = await Promise.all([db.prepare(`SELECT f.* FROM fit_sessions f WHERE f.account = ?1 AND (f.day >= ?2 OR f.id IN (SELECT value FROM json_each(?4)) OR EXISTS (SELECT 1 FROM items i WHERE i.id = f.id AND i.deleted IS NULL AND (i.all_day >= ?2 OR i.starts >= ?3)))${reached(c.actor, 'f.id')} ORDER BY f.day, f.id`).bind(me, today, startOf(zone, today), JSON.stringify(Object.keys(put))).all<Kept>(),
    db.prepare(`SELECT * FROM items WHERE owner = ?1 AND type = 'activity' AND deleted IS NULL AND json_extract(data, '$.planned') = 1 AND coalesce(json_extract(data, '$.done'), 0) = 0 AND (starts >= ?2 OR all_day >= ?3) AND NOT EXISTS (SELECT 1 FROM fit_sessions f WHERE f.id = items.id)${reached(c.actor, 'items.id')} ORDER BY id LIMIT 300`).bind(me, startOf(zone, today), today).all<Row>()]);
  const items = await findAll(db, rows.map((r) => r.id)), out: Taken = { free: [], held: [], mend: [], drop: [], rest: [], ids: new Set(rows.map((r) => r.id)), put: {} }, now = +c.now;
  for (const r of rows) {
    const item = items.get(r.id), from = put[r.id] ?? '', day = live(item) ? dayOfItem(item, zone) ?? r.day : r.day, hand = !live(item) || byHand(r, item);
    // (moved from a day that's to come, that day is one they couldn't make: nothing else goes in it, wherever the session is now)
    if (hand && from >= today) { out.put[r.id] = from; if (from !== day) out.rest.push(from); }
    if (!live(item)) {
      if (r.state !== 'planned' && r.state !== 'missed') continue;
      // (taken out by hand, a day the plan chose is a rest day. What they'd put there themselves, or a rule had, only gives the day back)
      if (r.by === 'you' || r.by === 'rule') { out.drop.push(r); continue; } if (day < today) continue; out.rest.push(day); if (!r.held) out.mend.push({ now: { ...r, held: 1, revision: r.revision + 1, updated: now }, was: r.revision }); continue;
    }
    if (day < today) continue; const sport = dataOf<'activity'>(item).sport, workout = workoutNow(r, item, was, n);
    if (r.state !== 'planned' && r.state !== 'missed' || dataOf<'activity'>(item).done) { out.held.push({ day, workout: r.state === 'skipped' ? null : workout }); continue; }
    if (!hand) { out.free.push({ row: r, item, workout }); continue; } out.held.push({ day, workout });
    const right = JSON.stringify(workout), kept = JSON.stringify(workoutIn(r.workout, r.sport)); if (!r.held || r.placed !== item.version || r.day !== day || r.sport !== sport || right !== kept || r.state === 'missed') out.mend.push({ now: { ...r, held: 1, placed: item.version, day, sport, workout: right, eased: null, ...(right === kept ? {} : { why: CHOSEN }), state: 'planned', given: day === today ? right : null, revision: r.revision + 1, updated: now }, was: r.revision });
  }
  // an outing they planned in the diary themselves, or one that was put back there: it's a session as much as any of the plan's
  for (const i of outings) {
    if (i.id === race?.item) continue; const day = dayOfItem(i, zone); if (!day || day < today) continue; out.ids.add(i.id); const back = was[i.id]?.[0], w = back?.name === i.title ? back : outingOf(i), by = i.id.startsWith('itm_fit-') ? 'plan' : i.id.startsWith('itm_usual-') ? 'rule' : 'you';
    out.held.push({ day, workout: w }); out.mend.push({ now: rowFor(c, { id: i.id, day, sport: w.sport, by, workout: JSON.stringify(w), why: dataOf<'activity'>(i).notes?.slice(0, 1000) ?? null, held: 1, placed: i.version, given: day === today ? JSON.stringify(w) : null }), was: null });
  }
  out.held.push(...out.rest.map((day) => ({ day, workout: null }))); return out;
}
interface Asked extends Taken { ask: PlanAsk; numbers: Used; race: { day: string; item: string | null } | null }
async function askOf(c: Ctx, today: string, s: FitSettings, p: Person | null): Promise<Asked> {
  const db = c.env.DB, me = c.actor.account, zone = zoneOr(c.actor.zone), nums = await numbersFor(c, me), numbers = await numbersOn(nums, today), races = weighed(await racesOf(c, { from: today }), today);
  // (one on the way, or for the fun of it, isn't what the plan's built to)
  const race = races.find((r) => KINDS.has(r.kind) && r.matters === 'main') ?? null, breaks = await breaksFor(c, today), easing = races.filter((r) => r !== race && !r.result).flatMap((r) => easingInto(r, 45)).filter((b) => b.to! >= today && b.from <= addDays(today, AHEAD));
  const [taken, acts, nights, records, wet, checks] = await Promise.all([takenOf(c, today, p?.told.was ?? {}, numbers, race, p?.planned?.put ?? {}), doneOf(db, me, zone, today), nightsFor(c, today, s.nights), wentOf(db, me, today, nums), s.plan.is === 'none' ? [] : wetOf(c),
    db.prepare('SELECT day, sleep, legs, mood FROM fit_checks WHERE account = ?1 AND day BETWEEN ?2 AND ?3').bind(me, addDays(today, -14), today).all<{ day: string; sleep: number | null; legs: number | null; mood: number | null }>()]);
  // (a run or a triathlon isn't something the engines train for, only a day that's taken, with less in the days before it. And one that's in the diary as an outing is there once)
  const others = races.filter((r) => r !== race && !(r.item && taken.ids.has(r.item))).map((r) => ({ day: r.day, workout: { id: 'race', sport: r.kind === 'run' ? 'run' : r.kind === 'tri' ? 'other' : 'ride', kind: 'Event', name: r.name.slice(0, 60), about: '', steps: [{ kind: 'steady', secs: 5400, from: .85 }] } as Session['workout'] }));
  return { ...taken, numbers, race: race && { day: race.day, item: race.item }, ask: { today, numbers, acts, nights, records, wet, settings: { days: s.days, run: s.run, swim: s.swim, aim: s.aim, mode: s.mode, level: s.level, plan: s.plan }, checks: Object.fromEntries(checks.results.map((r) => [r.day, { sleep: r.sleep ?? 1, legs: r.legs ?? 1, mood: r.mood ?? 1 }])),
    held: [...taken.held, ...others] as PlanAsk['held'], breaks: [...breaks, ...easing], ...(race ? { race: { day: race.day, kind: race.kind as 'race', name: race.name } } : {}), before: taken.free.map(({ row, item, workout }) => ({ day: dayOfItem(item, zone) ?? row.day, sport: workout.sport, workout })) } };
}

/* ---- making it ---- */
const busy = () => new Refused('busy', 'Your plan is being made again just now. Try again in a moment.', { retry: 5 });
/** Makes the plan again from `today`, and writes only what's different. `changed` is what it did about it, in words, or null. `clear`: one that's only just been made is being taken back, and what it put today goes with it. */
export async function replan(asker: Ctx, today: string, clear?: true): Promise<{ changed: string | null }> {
  // (made of all they have, whoever's change it was that asked for it. What it says it did may name any of that)
  const c = anywhere(asker), told = ({ changed }: { changed: string | null }) => ({ changed: c === asker ? changed : null }), db = c.env.DB, me = c.actor.account; if (await fitnessHome(db, me) !== 'here') return { changed: null };
  const made = (async () => {
    // (taken off before anything's read: whatever changes from here on asks for it again)
    await db.prepare('UPDATE fit_people SET plan_due = NULL WHERE account = ?1 AND plan_due IS NOT NULL').bind(me).run();
    try { return await steadily(() => once(c, today, clear), busy); } catch (e) { await db.prepare('UPDATE fit_people SET plan_due = coalesce(plan_due, ?2) WHERE account = ?1').bind(me, +c.now).run(); throw e; }
  })();
  // (once it's been taken off it's seen through, even if the page that asked has gone)
  c.later(made.catch(() => {})); return told(await made);
}
/** The same, for someone waiting on something else: if it can't be made now it's made in a while, and what they asked for is done all the same. */
export async function replanned(c: Ctx, today: string, clear?: true): Promise<string | null> { try { return (await replan(c, today, clear)).changed; } catch (e) { if (!(e instanceof Refused)) broke('replan', e); return null; } }
/** An outing they've written in the diary themselves is one of their sessions once the plan's been made round it. Whoever's about to say what's on these days, or put something there, has that done first: or it'd be said there's nothing, and there'd be two. (A race has its own day, and is never one) */
export async function countedIn(c: Ctx, days: string[]): Promise<void> {
  if (!days.length) return; const zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), on = JSON.stringify(days.map((d) => ({ day: d, from: startOf(zone, d), to: startOf(zone, addDays(d, 1)) })));
  if (await c.env.DB.prepare("SELECT 1 FROM items i JOIN json_each(?2) d ON i.all_day = d.value ->> '$.day' OR i.starts >= d.value ->> '$.from' AND i.starts < d.value ->> '$.to' WHERE i.owner = ?1 AND i.type = 'activity' AND i.deleted IS NULL AND json_extract(i.data, '$.planned') = 1 AND coalesce(json_extract(i.data, '$.done'), 0) = 0 AND NOT EXISTS (SELECT 1 FROM fit_sessions f WHERE f.id = i.id) AND NOT EXISTS (SELECT 1 FROM fit_races r WHERE r.item = i.id) LIMIT 1").bind(c.actor.account, on).first()) await replanned(c, today);
}

const lead = (p: { say: string }[]) => `Your plan changed: ${p.length > 5 ? `${p.slice(0, 4).map((x) => x.say).join(', ')} and ${count(p.length - 4, 'more day')}` : p.map((x) => x.say).join(', ')}`;
async function once(c: Ctx, today: string, clear?: true): Promise<{ changed: string | null }> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, zone = zoneOr(c.actor.zone), p = await personOf(db, me), s = p?.settings ?? chosenIn(null), was = p?.told.was ?? {}, a = await askOf(c, today, s, p), made = planOf(a.ask), none = s.plan.is === 'none';
  // (made easier today, what it would have been is kept beside it, for "Do it anyway")
  const easier = made.sessions.find((x) => x.eased && !x.held);
  const { results: over } = await db.prepare("SELECT f.id FROM fit_sessions f JOIN items i ON i.id = f.id WHERE f.account = ?1 AND i.deleted IS NULL AND (f.day < ?2 AND f.state = 'planned' OR f.day = ?2 AND f.given IS NULL)").bind(me, today).all();
  const want = made.sessions.filter((x) => !x.held && !(a.race?.item && x.day === a.race.day)), left = new Map(a.free.map((f) => [`${dayOfItem(f.item, zone)} ${f.row.sport}`, f])), at = await Promise.all(want.map((x) => planId(me, x.day, x.sport)));
  const pair = want.map((x) => { const k = `${x.day} ${x.sport}`, f = left.get(k); if (f) left.delete(k); return f; }); for (const [i, f] of pair.entries()) if (!f) { const own = [...left].find(([, x]) => x.row.id === at[i]); if (own) { pair[i] = own[1]; left.delete(own[0]); } }
  const anew = want.flatMap((x, i) => pair[i] ? [] : [i]), places = await placesFor(db, me, anew.map((i) => want[i]!)), writes: Write[] = [], rows = [...a.mend], drop = [...a.drop], monday = addDays(today, 1 - weekday(today)), first = !a.free.length && !p?.planned?.weeks.some((w) => w.from >= monday), near = (day: string) => day <= addDays(today, 1), told = new Map(made.changed.map((x) => [x.day, x])), day1 = new Set<string>(); let kept = was, eased: string | null = null;
  // (a line of its own, with why and an Undo, for what they'd otherwise meet today or tomorrow without a word. One line for all the rest)
  const entry = (did: 'made' | 'changed' | 'removed', from: Row | null, to: Row, day: string, x: PlannedSession | null): { entry?: Entry } => {
    const t = told.get(day); if (first || none || !t || !near(day)) return {}; day1.add(day); const when = dayName(day, today), title = did === 'made' ? 'Added by your plan' : did === 'removed' ? `Your plan made ${when} a rest day` : `Was ${from!.title}`, say = did === 'made' ? `Your plan added “${to.title}” ${when}` : did === 'removed' ? `Your plan took out “${from!.title}”: ${t.say}` : `Your plan made ${when} “${to.title}” instead of “${from!.title}”`;
    return { entry: explain(c, did, from, to, say, { by: 'rule', who: WHO, title, text: x?.eased?.say ?? x?.why ?? cap(t.say) }) };
  };
  for (const [i, x] of want.entries()) {
    const f = pair[i], workout = shapeOf(x.workout), json = JSON.stringify(workout), why = x.why.slice(0, 1000), ease = x.eased ? JSON.stringify(x.eased) : null, usual = usualStart(s.at, x.day, zone),
      // (their usual time today may have gone: then it's for any time that's left, and one that's there stays where it is)
      starts = usual !== null && usual < now ? f && dayOfItem(f.item, zone) === x.day ? f.item.starts : null : usual;
    if (f) {
      const to = itemOf(f.item, { workout, day: x.day, starts, why, numbers: a.numbers }), same = contentOf(to) === contentOf(f.item), old = JSON.stringify(f.workout), r = f.row, changed = json !== old; if (x.day === today && changed) eased = x.eased?.say ?? null;
      if (same && !changed && r.why === why && r.eased === ease && r.day === x.day && r.sport === x.sport) continue;
      if (!same) { Object.assign(to, { version: f.item.version + 1, updated: now }); if (to.source.startsWith('gen1-')) detachQuietly(to); const e = changed ? entry('changed', f.item, to, x.day, x) : {}; if (e.entry) kept = added(kept, r.id, f.workout); writes.push({ was: f.item, now: to, ...e }); }
      // (what's asked of a day is settled when it comes. If the plan itself asks for something easier that morning, that's what was asked)
      rows.push({ now: { ...r, day: x.day, sport: x.sport, workout: json, why, eased: ease, held: 0, placed: to.version, given: r.given && changed ? json : r.given, revision: r.revision + 1, updated: now }, was: r.revision }); continue;
    }
    const { id, old: back } = places[anew.indexOf(i)]!, blank: Row = { id, type: 'activity', title: '', space: me, owner: me, source: 'inflite', ref: null, sealed: 0, readonly: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, links: '[]', data: '{"sport":"ride","planned":true}', because: null, mark: null, chip: null, version: (back?.version ?? 0) + 1, seq: 0, created: now, updated: now, deleted: null, gone: null };
    const to = itemOf(blank, { workout, day: x.day, starts, why, numbers: a.numbers }); writes.push({ was: back, now: to, ...entry('made', null, to, x.day, x) }); rows.push({ now: rowFor(c, { id, day: x.day, sport: x.sport, by: 'plan', workout: json, why, eased: ease, placed: to.version, given: x.day === today ? json : null }), was: null });
  }
  let out = 0; for (const f of left.values()) {
    const day = dayOfItem(f.item, zone) ?? f.row.day; // (once today's been ridden, what was asked of it stays to be seen. And a plan that's ended goes from tomorrow)
    if (day === today && !clear && (none || !told.has(day))) continue; const to: Row = { ...f.item, because: null, version: f.item.version + 1, updated: now, deleted: now, gone: now }, e = entry('removed', f.item, to, day, null); to.because = null; if (to.source.startsWith('gen1-')) detachQuietly(to); if (e.entry) kept = added(kept, f.row.id, f.workout); writes.push({ was: f.item, now: to, ...e }); drop.push(f.row); out++;
  }
  if (easier) { const i = want.indexOf(easier), id = pair[i]?.row.id ?? rows.find((r) => r.now.day === easier.day && r.now.sport === easier.sport && r.now.by === 'plan')?.now.id; if (id && !kept[id]?.some((w) => w.name === easier.eased!.was)) { const { [today]: _, ...checks } = a.ask.checks, full = planOf({ ...a.ask, checks, nights: a.ask.nights.filter((x) => x.day !== today) }).sessions.find((x) => x.day === today && !x.held && x.workout.name === easier.eased!.was); if (full) kept = added(kept, id, shapeOf(full.workout)); } }
  /* ---- all of it at once ---- */
  const rest = made.changed.filter((x) => !day1.has(x.day)), say = none ? out ? `Your plan has ended, and ${count(out, 'session')} came out of your diary` : null : first ? want.length ? `Your plan is in your diary: ${count(want.length, 'session')}, up to ${dateName(want.at(-1)!.day, today)}` : null : rest.length ? lead(rest) : null;
  const weeks = [...(p?.planned?.weeks ?? []).filter((w) => w.from >= addDays(today, -120) && w.from < (made.weeks[0]?.from ?? monday)), ...made.weeks], planned: Planned = { day: today, end: want.at(-1)?.day ?? today, weeks, rest: [...new Set(a.rest)].sort(), put: { ...a.put, ...Object.fromEntries(want.map((x, i) => [pair[i]?.row.id ?? places[anew.indexOf(i)]!.id, x.day])) } }, news = JSON.stringify({ ...planned, day: '' }) !== JSON.stringify({ ...p?.planned, day: '' }), ids = new Set([...a.free.map((f) => f.row.id), ...rows.map((r) => r.now.id), ...a.mend.map((r) => r.now.id), ...writes.map((w) => w.now.id)]);
  const near2 = await keptNear(db, me, today, kept), trimmed: Was = Object.fromEntries(Object.entries(kept).filter(([id]) => ids.has(id) || near2.has(id))), also: D1PreparedStatement[] = [
    ...rows.length || drop.length || writes.length ? [db.prepare('INSERT INTO guard (ok) SELECT coalesce((SELECT version FROM fit_people WHERE account = ?1), 0) = ?2').bind(me, p?.version ?? 0)] : [],
    // (one that somebody, or another go at this, has put in since it was read: that day isn't free after all)
    ...anew.length ? [db.prepare('INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM fit_sessions WHERE account = ?1 AND day >= ?2 AND id NOT IN (SELECT value FROM json_each(?3)))').bind(me, today, JSON.stringify([...a.ids]))] : [], ...putRows(db, rows, drop),
    ...over.length ? [db.prepare("UPDATE fit_sessions SET given = coalesce(given, workout), state = CASE WHEN day < ?2 THEN 'missed' ELSE state END WHERE account = ?1 AND (day < ?2 AND state = 'planned' OR day = ?2 AND given IS NULL) AND EXISTS (SELECT 1 FROM items i WHERE i.id = fit_sessions.id AND i.deleted IS NULL)").bind(me, today)] : [],
    ...say ? journalled(db, [line(c, me, say, 'rule', WHO)]) : [],
    ...!p || JSON.stringify(planned) !== JSON.stringify(p.planned) ? [db.prepare("INSERT INTO fit_people (account, data, version, planned, updated) VALUES (?1, '{}', 0, ?2, ?3) ON CONFLICT (account) DO UPDATE SET planned = excluded.planned").bind(me, JSON.stringify(planned), now)] : [], ...[keepWas(db, me, was, trimmed) ?? []].flat()];
  if (!writes.length && !also.length) return { changed: null }; await commit(db, writes, also);
  for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); if (writes.length || rows.length || drop.length || over.length || news) c.touch(me, 'fitness');
  const mine = pair.findIndex((f, i) => f && want[i]!.day === today); if (told.has(today) && !first && !none) await tellChanged(c, today, { id: mine >= 0 ? pair[mine]!.row.id : null, was: told.get(today)!.was, now: told.get(today)!.now, eased, say: told.get(today)!.say }).catch((e) => broke('tellChanged', e));
  return { changed: none ? null : eased ?? (made.changed.length ? lead(made.changed) : null) };
}
const keptNear = async (db: D1Database, me: string, today: string, was: Was): Promise<Set<string>> => { const ids = Object.keys(was); if (!ids.length) return new Set(); return new Set((await db.prepare("SELECT id FROM items WHERE id IN (SELECT value FROM json_each(?1)) AND (all_day >= ?2 OR starts >= ?3 OR deleted >= ?3)").bind(JSON.stringify(ids), addDays(today, -1), Date.parse(`${addDays(today, -2)}T00:00:00Z`)).all<{ id: string }>()).results.map((r) => r.id)); };

/* ---- seeing it ---- */
/** What a week's for, to whoever's asking. A rhythm eases off for the eighteen days before a race, so to an app that can't see one there it says nothing of the week: it'd be told of a race, and about when. (A programme's weeks are laid out with no race in mind.) */
async function phaseFor(c: Ctx, p: Person | null, today: string): Promise<(from: string) => Phase> {
  const of = new Map((p?.planned?.weeks ?? []).map((w) => [w.from, w.phase])), told = (from: string) => of.get(from) ?? null; if (c.actor.spaces === undefined || p?.settings.plan.is === 'programme') return told;
  const races = await racesOf(c, { from: today }); return (from) => { const is = told(from); return (is === 'taper' || is === 'race') && !races.some((r) => { const away = daysFrom(from, r.day); return away >= 0 && away < 18; }) ? null : is; };
}
/** What a plan comes to, in a line: how long a week, when it's easier, and how it ends. */
function expects(s: FitSettings, made: PlanMade, race: PlanAsk['race'], today: string, minutes: (from: string) => number): string {
  if (s.plan.is === 'none') return 'No plan. Your activities stay, and what’s planned from tomorrow goes.'; const each = made.weeks.map((w) => ({ ...w, minutes: minutes(w.from) })), whole = each.filter((w) => w.from >= today || w.from === each[0]?.from && weekday(today) === 1), lasts = s.plan.is === 'programme';
  if (!lasts && s.days.every((m) => !m)) return 'No day has any time in it yet. Say how long you have on at least one.';
  const usual = whole.filter((w) => w.phase === 'base' || w.phase === 'build' || w.phase === null).map((w) => w.minutes), mean = lasts && usual.length ? usual.reduce((n, m) => n + m, 0) / usual.length : s.days.reduce((n, m) => n + m, 0), long = lengthOf(Math.round(mean / 15) * 15), bits = [`${lasts ? 'About' : 'Up to'} ${long} a week`];
  if (lasts) { const easy = each.flatMap((w, i) => w.phase === 'easier' ? [i] : []), gap = easy.length > 1 && easy.every((x, i) => !i || x - easy[i - 1]! === easy[1]! - easy[0]!) ? easy[1]! - easy[0]! : 0; if (gap) bits.push(`an easier week every ${{ 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth' }[gap] ?? `${gap}th`}`); else if (easy.length) bits.push(easy.length === 1 ? 'one easier week' : count(easy.length, 'easier week')); }
  // (the engines ease off over the eighteen days before a race)
  const away = race ? daysFrom(today, race.day) : 0, taper = each.filter((w) => w.phase === 'taper').length; if (race && away > 0) bits.push(`easing off for ${away >= 14 ? 'two weeks' : away >= 7 ? 'the last week' : 'what’s left'} before ${race.name}`); else if (lasts && taper) bits.push(`${taper === 1 ? 'a week' : `${['', 'one', 'two', 'three', 'four'][taper] ?? taper} weeks`} of easing off before ${dateName(made.sessions.at(-1)?.day ?? today, today)}`);
  return `${listOf(bits)}.`;
}
export const planViews: Pick<Views, 'plan.get' | 'plan.preview'> = {
  async 'plan.get'(c) {
    // (no more than 120 days are answered for, however many are asked)
    const { from } = c.query, last = addDays(from, 120), to = c.query.to < last ? c.query.to : last, db = c.env.DB, me = c.actor.account, now = +c.now, [sessions, p, { results }] = await Promise.all([sessionsOf(c, from, to), personOf(db, me),
      db.prepare("SELECT at, say FROM journal WHERE space = ?1 AND at > ?2 AND by = 'rule' AND who = ?3 AND undoes IS NULL AND undone IS NULL ORDER BY at DESC, rowid DESC LIMIT 20").bind(me, now - 14 * DAY, WHO).all<{ at: number; say: string }>()]), phase = await phaseFor(c, p, dayAt(zoneOr(c.actor.zone), now)), weeks: OutputOf<'plan.get'>['weeks'] = [];
    for (let m = addDays(from, 1 - weekday(from)); m < to; m = addDays(m, 7)) weeks.push({ from: m, phase: phase(m) }); return { sessions, weeks, changed: results.map((r) => ({ at: iso(r.at), say: c.actor.spaces === undefined ? r.say : CHANGED })) };
  },
  async 'plan.preview'(c) {
    const today = dayAt(zoneOr(c.actor.zone), +c.now), zone = zoneOr(c.actor.zone), p = await personOf(c.env.DB, c.actor.account), s = withThese(p?.settings ?? chosenIn(null), c.body.settings, today), a = await askOf(c, today, s, p), made = planOf(a.ask), weeks = new Map(made.weeks.map((w) => [w.from, { ...w, minutes: 0, load: 0 }]));
    const sessions = await Promise.all(made.sessions.filter((x) => !(a.race?.item && x.day === a.race.day)).map(async (x): Promise<Session> => {
      const workout = shapeOf(x.workout), starts = x.held ? null : usualStart(s.at, x.day, zone); return { id: await planId(c.actor.account, x.day, `${x.sport}${x.held ? ` ${x.workout.id}` : ''}`), version: 0, day: x.day, starts: starts === null ? null : iso(starts), sport: x.sport, workout, is: x.is, why: x.why, eased: x.eased, held: x.held, by: 'plan', state: 'planned', activity: null, went: null, revision: 0, ...(x.light && !x.held ? { light: true as const } : {}) };
    }));
    for (const x of sessions) { const from = addDays(x.day, 1 - weekday(x.day)), w = weeks.get(from) ?? { from, phase: null, minutes: 0, load: 0 }; w.minutes += x.is.minutes; w.load += x.is.load; weeks.set(from, w); }
    return { sessions, weeks: [...weeks.values()].sort((x, y) => x.from < y.from ? -1 : 1), say: expects(s, made, a.ask.race, today, (m) => weeks.get(m)?.minutes ?? 0) };
  },
};
