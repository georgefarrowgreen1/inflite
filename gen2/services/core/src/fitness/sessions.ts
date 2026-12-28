// One session: what to do and why, what to do instead, and how it went. What a person says here stands: the plan goes round it until they give it back.
import { Refused, may, type AnswerOf, type Session, type Sport, type Workout } from '@inflite/contract';
import { WORKOUTS, bestWindow, measured, windWords, type Used } from '@inflite/fit';
import { iso, ms, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { said as line } from '../journal.ts';
import { reaches, visible } from '../spaces.ts';
import { byOf, canEdit, commit, contentOf, dataOf, detachQuietly, explain, findAll, journalled, toItem, type Row, type Write } from '../store.ts';
import { quoted, sayChanged, sayMade } from '../words.ts';
import { busy } from '../views/busy.ts';
import { dayName, lengthOf } from '../views/say.ts';
import { forecast, homeOf } from '../views/weather.ts';
import { DAY, HOUR, MIN, addDays, dayAt, daysFrom, instantOn, isDay, startOf, timeAt, zoneOr } from '../views/when.ts';
import { purseFor } from '../weather/budget.ts';
import { mine } from './activities.ts';
import { outside, reached, said } from './alone.ts';
import { fromSession, toSessions } from './arrive.ts';
import { CHOSEN, INDOORS, added, dayOfItem, fromFamily, indoors, itemOf, keepWas, known, lasting, live, placesFor, putRows, rowFor, shapeOf, shown, tooMuch, usualStart, workoutNow, type Kept, type Was } from './kept.ts';
import type { Asking } from './form.ts';
import { countedIn, hoursOf, numbersOn, replanned } from './plan.ts';
import { settingsOf } from './settings.ts';
import { numbersFor, save, settle, steadily } from './work.ts';
import { ownWorkout } from './workouts.ts';

type Views = Handlers<'core', Env>;
const GONE = 'That session isn’t here any more.', FAR = 366, waits = () => new Refused('busy', 'That’s changing just now. Try again in a moment.', { retry: 5 });
const wasOf = async (db: D1Database, me: string): Promise<Was> => JSON.parse(await db.prepare("SELECT json_extract(told, '$.was') AS w FROM fit_people WHERE account = ?1").bind(me).first<string>('w') ?? '{}') as Was;
/** Their numbers by day. A day still to come has today's. */
async function numbersBy(c: Asking): Promise<(day: string) => Promise<Used>> { const nums = await numbersFor(c, c.actor.account), today = dayAt(zoneOr(c.actor.zone), +c.now), had = new Map<string, Promise<Used>>(); return (d) => { const day = d > today ? today : d; let n = had.get(day); if (!n) had.set(day, n = numbersOn(nums, day)); return n; }; }

/** Every session from one day up to another (that one not), on the day the diary has it, whoever put it there. One that's been taken out of the diary is a day decided against, and isn't here. */
export async function sessionsOf(c: Asking, from: string, to: string): Promise<Session[]> {
  const db = c.env.DB, me = c.actor.account, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), { results: rows } = await db.prepare(`SELECT f.* FROM fit_sessions f JOIN items i ON i.id = f.id WHERE f.account = ?1 AND i.deleted IS NULL AND (i.starts >= ?2 AND i.starts < ?3 OR i.all_day >= ?4 AND i.all_day < ?5)${reached(c.actor, 'f.id')}`).bind(me, startOf(zone, from), startOf(zone, to), from, to).all<Kept>(); if (!rows.length) return [];
  const [items, was, by, told] = await Promise.all([findAll(db, rows.map((r) => r.id)), wasOf(db, me), numbersBy(c), said(db, c.actor, rows.flatMap((r) => r.activity ?? []))]), out: Session[] = [];
  for (const r of rows) { const i = items.get(r.id); if (live(i)) out.push(shown(r, i, zone, today, was, await by(dayOfItem(i, zone) ?? r.day), r.activity && told.includes(r.activity) ? r.activity : null)); }
  return (blind(c) ? out.map(bare) : out).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.starts ? ms(a.starts) : 0) - (b.starts ? ms(b.starts) : 0) || (a.id < b.id ? -1 : 1));
}

/* ---- when to go ---- */
const OUTDOORS = new Set<Sport>(['ride', 'run', 'walk']), PATIENCE = 2500;
/** The best stretch for it on its day, by the hours at home and round whatever else is on. Only outdoors, today or in the two days after, and null whenever it can't be known: nothing waits long for it. */
export async function bestTime(c: Asking, s: Pick<Session, 'id' | 'day' | 'sport' | 'state' | 'is'> & Partial<Pick<Session, 'workout'>>): Promise<{ from: string; to: string; say: string } | null> {
  const now = +c.now, zone = zoneOr(c.actor.zone), today = dayAt(zone, now); if (s.state !== 'planned' || !OUTDOORS.has(s.sport) || s.workout && INDOORS.test(s.workout.id) || s.day < today || s.day > addDays(today, 2) || outside(c.actor) && !may(c.actor, 'items:read')) return null;
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    const home = await homeOf(c.env, c.actor, now); if (!home) return null; const from = startOf(zone, s.day), to = startOf(zone, addDays(s.day, 1));
    const [{ results: rows }, f] = await Promise.all([
      c.env.DB.prepare("SELECT * FROM items WHERE deleted IS NULL AND (id = ?4 OR space IN (SELECT value FROM json_each(?1)) AND type IN ('event', 'activity') AND (repeats = 1 OR starts >= ?2 AND starts < ?3))").bind(JSON.stringify(await visible(c.env.DB, c.actor)), from - 2 * DAY, to, s.id).all<Row>(),
      Promise.race([forecast(c.env, home, now, purseFor(c.actor, true), { later: c.later }), new Promise<null>((ok) => { t = setTimeout(ok, PATIENCE, null); })])]); if (!f || rows.some((r) => r.id === s.id && dataOf<'activity'>(r).indoor)) return null;
    // (an hour that's well under way isn't one to set off in, and in a day's last there's no other left; another day is looked at from before anyone would)
    const soonest = s.day === today ? now % HOUR > 15 * MIN ? Math.ceil(now / HOUR) * HOUR : now : instantOn(f.zone, s.day, '05:00'); if (soonest >= to) return null;
    const w = bestWindow(hoursOf(f, home, s.day), { secs: Math.max(1, s.is.minutes) * 60, sport: s.sport, now: soonest, avoid: busy({ rows, zone }, s.id, from, to) });
    if (!w || !w.dry && w.rating === 'Poor') return null; return { from: iso(w.start), to: iso(w.end), say: `Best between ${timeAt(zone, w.start)} and ${timeAt(zone, w.end)}: ${w.dry ? 'dry' : 'some rain'}, ${windWords(w.wind, w.dir ?? null).replace(/^a /, '')}` };
  } catch { return null; } finally { clearTimeout(t); }
}

/* ---- what to do instead ---- */
type Instead = AnswerOf<'session.get'>['instead'];
/** What it was before it was made easier, then easier, shorter and indoors, as far as there is one of each. */
function insteadOf(s: Session, item: Row, was: Was, n: Used, today: string): Instead {
  if (s.state !== 'planned' || s.day < today) return []; const out: Instead = [], w = s.workout, minutes = s.is.minutes, add = (x: Workout | null | undefined, say: string) => { if (x?.steps.length && ![w, ...out.map((o) => o.workout)].some((o) => o.name === x.name && JSON.stringify(o.steps) === JSON.stringify(x.steps))) out.push({ workout: x, is: measured(x, n), say }); };
  if (s.eased) add(was[s.id]?.find((x) => x.name === s.eased!.was), `What it was going to be: ${s.eased.was}`);
  const gentle = s.sport === 'ride' ? s.is.hard || s.is.load > 45 ? fromFamily('endurance', Math.min(60, minutes)) : fromFamily('recovery', Math.min(30, minutes)) : WORKOUTS.filter((x) => x.sport === s.sport).map((x) => shapeOf(x)).map((x) => ({ x, m: measured(x, n) })).filter(({ m }) => !m.hard && m.minutes <= minutes && m.load < s.is.load * .85).sort((a, b) => b.m.load - a.m.load)[0]?.x;
  if (gentle && measured(gentle, n).load < s.is.load * .9) add(gentle, `Easier: ${lengthOf(measured(gentle, n).minutes)}, and gentle`);
  if (minutes >= 40) { const x = lasting(w, Math.max(20, Math.round(minutes * .65 / 5) * 5), n); if (x && measured(x, n).minutes < minutes) add(x, `Shorter: ${lengthOf(measured(x, n).minutes)} of the same`); }
  if ((s.sport === 'ride' || s.sport === 'run') && !INDOORS.test(w.id) && !dataOf<'activity'>(item).indoor) add(indoors(w), `Indoors: the same, on a ${s.sport === 'ride' ? 'trainer' : 'treadmill'}`); return out;
}

/* ---- one of them, to change ---- */
interface One { row: Kept; item: Row; was: Was; n: Used; zone: string; today: string }
async function oneOf(c: Asking, id: string, o: { gone?: boolean } = {}): Promise<One> {
  const db = c.env.DB, me = c.actor.account, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), [row, items] = await Promise.all([db.prepare('SELECT * FROM fit_sessions WHERE id = ?1 AND account = ?2').bind(id, me).first<Kept>(), findAll(db, [id])]), item = items.get(id);
  if (!row || !item || !o.gone && !live(item) || !reaches(c.actor, item.space)) throw new Refused('not_found', GONE); const [was, by] = await Promise.all([wasOf(db, me), numbersBy(c)]); return { row, item, was, n: await by(dayOfItem(item, zone) ?? row.day), zone, today };
}
/** A key that may only write is told nothing of how they are, which is what the plan's reasons are made of. Nor is an app that was given only some of their spaces, as a race it's all for may be in another: always, and never only while there is one, or a reason that's missing would say so. */
const blind = (c: Asking) => c.actor.spaces !== undefined || outside(c.actor) && !may(c.actor, 'rides:read');
const bare = (s: Session): Session => ({ ...s, why: '', eased: null });
const seen = async (c: Asking, o: One): Promise<Session> => { const s = shown(o.row, o.item, o.zone, o.today, o.was, o.n, o.row.activity ? (await said(c.env.DB, c.actor, [o.row.activity]))[0] ?? null : null); return blind(c) ? bare(s) : s; };
const after = async (c: Asking, id: string, before: One): Promise<Session> => { try { return await seen(c, await oneOf(c, id)); } catch (e) { if (!(e instanceof Refused)) throw e; return { ...await seen(c, before), held: false, eased: null }; } };
/** One as it is now, or null. */
export async function sessionNow(c: Asking, id: string): Promise<Session | null> { try { return await seen(c, await oneOf(c, id)); } catch (e) { if (e instanceof Refused) return null; throw e; } }
/** A workout as someone names it: one of their own, one of the library's, or the whole of one. */
async function workoutFor(c: Asking, w: string | Workout, n: Used, field = 'workout'): Promise<Workout> {
  if (typeof w === 'string') { const plain = w.replace(INDOORS, ''), x = await ownWorkout(c.env.DB, c.actor.account, w) ?? await ownWorkout(c.env.DB, c.actor.account, plain) ?? known(plain, n.ftp); if (!x) throw new Refused('not_found', 'That workout isn’t here any more. Choose another.', { field }); return plain === w || x.id === w ? x : indoors(x); }
  const no = tooMuch(w); if (no) throw new Refused('bad_request', no, { field }); return shapeOf(w);
}
/** The day, and the time if there is one, that they may have it on. */
function placeOf(c: Asking, zone: string, day: string, starts: string | null | undefined): number | null {
  const now = +c.now, today = dayAt(zone, now); if (!isDay(day)) throw new Refused('bad_request', 'That isn’t a day.', { field: 'day' }); if (day < today) throw new Refused('cannot', 'That day has passed. Choose today or a later one.', { field: 'day' }); if (daysFrom(today, day) > FAR) throw new Refused('cannot', 'That’s more than a year away. Choose a sooner day.', { field: 'day' });
  if (starts === null || starts === undefined) return null; const t = ms(starts); if (dayAt(zone, t) !== day) throw new Refused('bad_request', 'That time is on another day.', { field: 'starts' }); return t;
}
/** Written with everything that goes with it, and the plan then made round it. */
async function put(c: Ctx, writes: Write[], rows: Parameters<typeof putRows>[1], o: { /** as it was, and as it'll be */ was?: [Was, Was]; drop?: Kept[]; first?: D1PreparedStatement[]; also?: D1PreparedStatement[] } = {}): Promise<void> {
  const db = c.env.DB, me = c.actor.account; for (const w of writes) if (w.now.source.startsWith('gen1-')) detachQuietly(w.now);
  await commit(db, writes, [...o.first ?? [], db.prepare("INSERT INTO fit_people (account, data, version, plan_due, updated) VALUES (?1, '{}', 0, ?2, ?2) ON CONFLICT (account) DO UPDATE SET plan_due = coalesce(plan_due, excluded.plan_due)").bind(me, +c.now), ...putRows(db, rows, o.drop), ...o.was ? [keepWas(db, me, o.was[0], o.was[1]) ?? []].flat() : [], ...o.also ?? []]); for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); c.touch(me, 'fitness');
}
const blank = (c: Ctx, id: string): Row => ({ id, type: 'activity', title: '', space: c.actor.account, owner: c.actor.account, source: 'inflite', ref: null, sealed: 0, readonly: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, links: '[]', data: '{"sport":"ride","planned":true}', because: null, mark: null, chip: null, version: 1, seq: 0, created: +c.now, updated: +c.now, deleted: null, gone: null });
/** Puts what's asked for in one that's there. */
/** One that's in a space they may only look at isn't theirs to change, though they made it. */
const mayChange = async (c: Ctx, item: Row) => { if (!await canEdit(c.env.DB, c.actor, item.space)) throw new Refused('not_allowed', 'You can look at this space, but not change it.'); };
async function alter(c: Ctx, o: One, to: { workout?: Workout; day: string; starts: number | null; chosen?: boolean }): Promise<string> {
  const { row: r, item, zone, today } = o, old = workoutNow(r, item, o.was, o.n), workout = to.workout ?? old, changed = JSON.stringify(old) !== JSON.stringify(workout), again = r.state !== 'planned', why = changed || to.chosen ? CHOSEN : r.why ?? '';
  await mayChange(c, item);
  const now: Row = changed || again ? itemOf(item, { workout, day: to.day, starts: to.starts, why, numbers: o.n }) : { ...item, starts: to.starts, ends: to.starts === null ? null : to.starts + (item.starts !== null && item.ends !== null ? item.ends - item.starts : Math.max(1, measured(workout, o.n).minutes) * MIN), all_day: to.starts === null ? to.day : null, all_day_until: null };
  const same = contentOf(now) === contentOf(item), writes: Write[] = []; let journal = ''; if (!same) { Object.assign(now, { version: item.version + 1, updated: +c.now }); const a = toItem(item, c.actor), b = toItem(now, c.actor), entry = explain(c, 'changed', item, now, changed ? old.name === workout.name ? `Changed ${quoted(b)}` : `Chose ${quoted(b)} instead of ${quoted(a)}` : sayChanged(a, b, zone, null)); journal = entry.id; writes.push({ was: item, now, entry }); }
  const also: D1PreparedStatement[] = []; if (same) { const e = { ...line(c, c.actor.account, `Kept ${quoted(toItem(item, c.actor))} as it is`, byOf(c.actor), c.actor.name), item: item.id }; journal = e.id; also.push(...journalled(c.env.DB, [e])); }
  await put(c, writes, [{ now: { ...r, day: to.day, sport: workout.sport, workout: JSON.stringify(workout), why, eased: null, held: 1, placed: now.version, state: 'planned', given: to.day === today ? JSON.stringify(workout) : null, went: again ? null : r.went, activity: again ? null : r.activity, revision: r.revision + 1, updated: +c.now }, was: r.revision }], { ...(changed ? { was: [o.was, added(o.was, r.id, old)] } : {}), also }); return journal;
}
export const lastSaid = async (c: Ctx, id: string) => await c.env.DB.prepare('SELECT id FROM journal WHERE item = ?1 ORDER BY at DESC, rowid DESC LIMIT 1').bind(id).first<string>('id') ?? `jrn_${crypto.randomUUID().replaceAll('-', '')}`;

/** What putting one in comes to: the workout itself, when it would be, and the one still to do that it would take the place of. */
interface Asked { day: string; starts?: string; workout: string | Workout }
async function lookFor(c: Asking, { day, starts, workout: asked }: Asked): Promise<{ n: Used; workout: Workout; when: number | null; there: Session | undefined }> {
  const zone = zoneOr(c.actor.zone), s = placeOf(c, zone, day, starts), [by, { settings }] = await Promise.all([numbersBy(c), settingsOf(c.env.DB, c.actor.account)]), n = await by(day), workout = await workoutFor(c, asked, n); return { n, workout, when: s ?? usualStart(settings.at, day, zone), there: (await sessionsOf(c, day, addDays(day, 1))).find((x) => x.sport === workout.sport && x.state === 'planned') };
}
/** The same, for whoever's only asking what it would be. */
export async function sessionFor(c: Asking, a: Asked) { const { n, workout, when, there } = await lookFor(c, a), at = a.starts === undefined && there?.starts ? there.starts : when === null ? null : iso(when); return { workout, is: measured(workout, n), ftp: n.ftp, there: there ?? null, starts: at }; }
/** One session a day and sport: where there's one still to do, whoever put it there, it's that one that changes. The plan isn't made round it yet: that's for whoever asked. */
export async function addSession(c: Ctx, b: Asked & { id?: string }): Promise<{ at: string; journal: string }> {
  const db = c.env.DB, me = c.actor.account, { id, day, starts, workout: asked } = b, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now); let journal = '', at = '';
  if (id && !id.startsWith('itm_')) throw new Refused('bad_request', 'That id should start with itm_.', { field: 'id' }); if (isDay(day)) await countedIn(c, [day]);
  await steadily(async () => {
    if (id) { const had = (await findAll(db, [id])).get(id), row = had && reaches(c.actor, had.space) && await db.prepare('SELECT 1 FROM fit_sessions WHERE id = ?1 AND account = ?2').bind(id, me).first(); if (had && !row) throw new Refused('bad_request', 'That id is taken.', { field: 'id' }); if (had) { at = id; journal = await lastSaid(c, id); return; } }
    const { n, workout, when, there } = await lookFor(c, { day, starts, workout: asked });
    if (there) { at = there.id; journal = await alter(c, await oneOf(c, there.id), { workout, day, starts: starts === undefined && there.starts ? ms(there.starts) : when, chosen: true }); return; }
    const spot = id ? { id, old: null } : (await placesFor(db, me, [{ day, sport: workout.sport }]))[0]!, now = itemOf({ ...blank(c, spot.id), version: (spot.old?.version ?? 0) + 1 }, { workout, day, starts: when, why: CHOSEN, numbers: n }), entry = explain(c, 'made', null, now, sayMade(toItem(now, c.actor))), json = JSON.stringify(workout); at = now.id; journal = entry.id;
    await put(c, [{ was: spot.old, now, entry }], [{ now: rowFor(c, { id: now.id, day, sport: workout.sport, by: 'you', workout: json, why: CHOSEN, held: 1, placed: now.version, given: day === today ? json : null }), was: null }],
      // (two at once may both have found the day free)
      { first: [db.prepare(`INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM fit_sessions f JOIN items i ON i.id = f.id WHERE f.account = ?1 AND f.day = ?2 AND f.sport = ?3 AND f.state = 'planned' AND i.deleted IS NULL${reached(c.actor, 'f.id')})`).bind(me, day, workout.sport)] });
  }, waits); return { at, journal };
}

export const sessionViews: Pick<Views, 'session.get' | 'session.add' | 'session.change' | 'session.went'> = {
  async 'session.get'(c) { const o = await oneOf(c, c.params.id), session = await seen(c, o); return { session, best: await bestTime(c, session), instead: insteadOf(session, o.item, o.was, o.n, o.today) }; },
  async 'session.add'(c) { const { at, journal } = await addSession(c, c.body); await replanned(c, dayAt(zoneOr(c.actor.zone), +c.now)); return { session: await seen(c, await oneOf(c, at)), journal }; },
  async 'session.change'(c) {
    const { version, workout, day, starts, free } = c.body, id = c.params.id; let journal = '', before!: One;
    await steadily(async () => {
      const o = before = await oneOf(c, id, { gone: free }), at = dayOfItem(o.item, o.zone) ?? o.row.day; if (o.item.version !== version) throw new Refused('changed_elsewhere', undefined, { current: o.item.version }); if (o.row.state === 'done' || o.row.state === 'reduced') throw new Refused('cannot', 'You’ve already done that one, so it stays as it was.');
      if (free) { journal = await giveBack(c, o, at); return; } if (workout === undefined && day === undefined && starts === undefined) throw new Refused('bad_request', 'Say what to change: the workout, the day or the time.');
      const to = day ?? (starts ? dayAt(o.zone, ms(starts)) : at), its = workout === undefined ? undefined : await workoutFor(c, workout, o.n), s = placeOf(c, o.zone, to, starts); let time = s;
      // (moved to another day with no time said, one that had a time keeps it: 17:30 is 17:30 whatever the day)
      if (starts === undefined && o.item.starts !== null) time = to === at ? o.item.starts : instantOn(o.zone, to, timeAt(o.zone, o.item.starts));
      journal = await alter(c, o, { workout: its, day: to, starts: time });
    }, waits);
    await replanned(c, before.today); return { session: await after(c, id, before), journal };
  },
  async 'session.went'(c) {
    const { revision, activity, ...went } = c.body, db = c.env.DB, me = c.actor.account, id = c.params.id; let first = true, today = '';
    await steadily(async () => {
      let o = await oneOf(c, id); today = o.today; if ((dayOfItem(o.item, o.zone) ?? o.row.day) > o.today) throw new Refused('cannot', 'That one’s still to come. Move it to today first if you’ve done it.'); if (first && o.row.revision !== revision) throw new Refused('changed_elsewhere', undefined, { current: o.row.revision });
      const with_ = went.completion === 'skipped' ? null : activity; if (went.completion === 'skipped' && activity) throw new Refused('bad_request', 'If there’s an activity for it, it wasn’t skipped.', { field: 'activity' });
      if (with_ !== undefined && with_ !== o.row.activity) { await joined(c, o.row, with_); first = false; o = await oneOf(c, id); }
      const { row: r, item } = o, d = dataOf<'activity'>(item), done = went.completion !== 'skipped', now: Row = { ...item, data: JSON.stringify(done ? { ...d, done: true } : { ...d, done: undefined }) }, moved = contentOf(now) !== contentOf(item), writes: Write[] = [], say = done ? `Did ${quoted(toItem(item, c.actor))}` : `Skipped ${quoted(toItem(item, c.actor))}`, also: D1PreparedStatement[] = [];
      if (moved) { Object.assign(now, { version: item.version + 1, updated: +c.now }); writes.push({ was: item, now, entry: explain(c, 'changed', item, now, say) }); } else if (r.state !== STATE[went.completion]) also.push(...journalled(db, [{ ...line(c, me, say, byOf(c.actor), c.actor.name), item: id }]));
      await put(c, writes, [{ now: { ...r, state: STATE[went.completion], went: JSON.stringify(went), given: r.given ?? JSON.stringify(workoutNow(r, item, o.was, o.n)), placed: r.placed === item.version ? now.version : r.placed, ...(with_ === undefined ? {} : { activity: with_ }), revision: r.revision + 1, updated: +c.now }, was: r.revision }], { also });
    }, waits);
    const next = await replanned(c, today); return { session: await seen(c, await oneOf(c, id)), next: blind(c) ? null : next };
  },
};
const STATE = { completed: 'done', reduced: 'reduced', skipped: 'skipped' } as const;
/** "Let the plan choose": the day is the plan's again, whether it was changed, moved or taken out. */
async function giveBack(c: Ctx, o: One, day: string): Promise<string> {
  await mayChange(c, o.item);
  const db = c.env.DB, me = c.actor.account, { row: r, item } = o; if (day < o.today) throw new Refused('cannot', 'That day has passed.'); if ((await settingsOf(db, me)).settings.plan.is === 'none') throw new Refused('cannot', 'You haven’t a plan to choose it. Start one first.');
  // (one they'd taken out is the plan's to put back, so it's marked as taken out by the plan)
  const e = { ...line(c, me, `Let your plan choose for ${dayName(day, o.today)}`, byOf(c.actor), c.actor.name), item: item.id }, also = journalled(db, [e]); if (!live(item)) await put(c, [], [], { drop: [r], also: [db.prepare('UPDATE items SET gone = deleted WHERE id = ?1 AND deleted IS NOT NULL').bind(r.id), ...also] });
  else await put(c, [], [{ now: { ...r, day, sport: dataOf<'activity'>(item).sport, workout: JSON.stringify(workoutNow(r, item, o.was, o.n)), held: 0, by: r.by === 'older' ? 'older' : 'plan', eased: null, placed: item.version, state: 'planned', went: null, revision: r.revision + 1, updated: +c.now }, was: r.revision }], { also }); return e.id;
}
/** Says which activity it was, or that it wasn't any. */
async function joined(c: Ctx, s: Kept, activity: string | null): Promise<void> {
  const me = c.actor.account, nums = await numbersFor(c, me), db = c.env.DB;
  const step = async (id: string, to: string | null) => { const k = await mine(c, id), set = await settle(c, me, nums, { id: k.row.id, was: k.row, fit: k.fit, sources: k.sources, still: true, set: { session: null, apart: true } }), off = k.fit.session ? await fromSession(c, k.fit.session, k.row.id) : { writes: [], also: [] }, on = to ? await toSessions(c, me, [set], to) : { writes: [], also: [] }; await save(c, me, { nums, steps: [set], writes: [...off.writes, ...on.writes], also: [...off.also, ...on.also] }); };
  if (activity) await step(activity, s.id); else if (s.activity && (await findAll(db, [s.activity])).get(s.activity)?.deleted === null) await step(s.activity, null);
}
