// Fitness today: how they are, what's planned, and the numbers it's all worked out with.
import { ROOM } from './room.ts';
import type { Fitness } from '@inflite/contract';
import { median, numbersOn, weekSeen } from '@inflite/fit';
import type { Handlers } from '@inflite/server';
import { newHere } from '../carry/fit-new.ts';
import type { Env } from '../env.ts';
import { inReach } from '../spaces.ts';
import { addDays, dayAt, daysFrom, zoneOr } from '../views/when.ts';
import { outside, reached, unbinned, unsaid } from './alone.ts';
import { roomUsed } from './bytes.ts';
import { breaksOf, offNow } from './breaks.ts';
import { daysOf, formOf, numbersSaid, seriesOf, type Asking } from './form.ts';
import { goalsOf } from './goals.ts';
import { fitnessHome } from './home.ts';
import { nightsOf, readyOn } from './nights.ts';
import { suggestOf, zonesOf } from './numbers.ts';
import { racesOf } from './races.ts';
import { bestTime, sessionsOf } from './sessions.ts';
import { FRESH, settingsOf } from './settings.ts';

export { ROOM };
/** Said in the answer itself: an assistant that's only given nought has taken it for somebody who does nothing. */
const NOTE = 'This is empty because their training is in the older InFlite, and not because they’ve done nothing. The training week (read_training_week, GET /v2/fitness/week) has what’s planned and what’s been done.';
/** (somebody new is 'older' too until they open it, and only looking doesn't ask which they are) */
const UNOPENED = 'This is empty because their training is in the older InFlite, or because they’ve never opened Fitness. The training week (read_training_week, GET /v2/fitness/week) has what’s planned and what’s been done.';
/** What there is to say while their training is in the older InFlite, which is where it is: the pages there say the rest. */
const nothing = (home: Fitness['home'], day: string): Fitness => ({ home, note: NOTE, settings: FRESH, version: 0, numbers: {}, zones: { power: null, heart: null, run: null }, form: null, today: { day, session: null, done: [], night: null, check: null, ready: null, best: null, why: [], off: null }, goals: [], next: null, race: null, stopped: [], waiting: 0, pace: {}, suggest: null, count: 0, first: null, room: { used: 0, limit: ROOM } });
const AHEAD = 60, FAR = 10_000, LATELY = 90;
/** Their usual speed outdoors, from rides of over 10 km. One along a gravel or mountain bike route was off road; of the rest, nobody has said that they were. */
async function paceOf(c: Asking, today: string): Promise<Fitness['pace']> {
  const { results } = await c.env.DB.prepare(`SELECT a.metres / a.seconds * 3.6 AS speed, coalesce(json_extract(r.data, '$.by') IN ('gravel', 'mtb'), 0) AS off FROM fit_activities a JOIN items i ON i.id = a.item LEFT JOIN items r ON r.id = json_extract(i.data, '$.route') AND r.type = 'document'${inReach(c.actor, 'r.space')} WHERE a.account = ?1 AND a.day > ?2 AND a.day <= ?3 AND a.sport = 'ride' AND a.indoor = 0 AND a.metres > ?4 AND a.seconds > 0 AND i.deleted IS NULL${unsaid(c.actor, 'a.item')}`).bind(c.actor.account, addDays(today, -LATELY), today, FAR).all<{ speed: number; off: number }>();
  const of = (off: number) => { const m = median(results.flatMap((r) => r.off === off ? [r.speed] : [])); return m === null ? undefined : Math.round(m * 10) / 10; }, road = of(0), offroad = of(1); return { ...(road === undefined ? {} : { road }), ...(offroad === undefined ? {} : { offroad }) };
}
/** The last seven whole days beside the four weeks before them. */
function weekFact(series: Parameters<typeof weekSeen>[0]): Fitness['today']['why'] { const w = weekSeen(series); return w ? [{ what: 'week', now: Math.round(w.now), low: Math.round(w.usual * .8), high: Math.round(w.usual * 1.3), ok: w.times <= 1.5 }] : []; }
/** All of it, which is `fitness.get`'s answer, and `fitness.set`'s once it has set something. */
export async function fitnessNow(c: Asking): Promise<Fitness> {
  const db = c.env.DB, me = c.actor.account, today = dayAt(zoneOr(c.actor.zone), +c.now), home = await fitnessHome(db, me); if (home !== 'here') return nothing(home, today);
  const [{ settings, version }, entries] = await Promise.all([settingsOf(db, me), numbersSaid(c)]), numbers = numbersOn(entries, today);
  const [days, sessions, { results: done }, nights, check, goals, races, waiting, pace, suggest, used, off] = await Promise.all([
    daysOf(c), sessionsOf(c, today, addDays(today, AHEAD)), db.prepare(`SELECT a.item FROM fit_activities a WHERE a.account = ?1 AND a.day = ?2 AND ${unbinned('a.item')}${unsaid(c.actor, 'a.item')} ORDER BY +a.start, a.item`).bind(me, today).all<{ item: string }>(), nightsOf(c, today, today, settings.nights),
    db.prepare('SELECT sleep, legs, mood FROM fit_checks WHERE account = ?1 AND day = ?2').bind(me, today).first<NonNullable<Fitness['today']['check']>>(), goalsOf(c, entries), racesOf(c, { from: today }), db.prepare(`SELECT count(*) AS n FROM fit_sources s INDEXED BY fit_sources_wanted WHERE s.account = ?1 AND s.file = 'wanted' AND s.gone IS NULL AND ${unbinned('s.item')}${reached(c.actor, 's.item')}`).bind(me).first<number>('n'), paceOf(c, today), suggestOf(c, entries, today), roomUsed(db, me, c.actor), outside(c.actor) ? [] : breaksOf(c, today, today)]);
  const form = formOf(days, today), its = sessions.filter((s) => s.day === today), session = its.find((s) => s.state === 'planned') ?? its[0] ?? null, race = races.find((r) => !r.result), [ready, best] = await Promise.all([readyOn(c, today, { form, nights, check }), session ? bestTime(c, session) : null]);
  // (which connections have stopped is live's to know: the app reads them there)
  return { home, settings, version, numbers, zones: zonesOf(numbers), form, today: { day: today, session, done: done.map((d) => d.item), night: nights.on(today), check, ready, best, why: [...nights.facts(today), ...weekFact(seriesOf(days, addDays(today, -1)))], /* (being ill or hurt is for them, not for an app that was let see their rides) */ off: c.actor.scopes === '*' ? offNow(off, today) : null }, goals, next: sessions.find((s) => s.day > today && s.state === 'planned') ?? null, race: race ? { id: race.id, name: race.name, day: race.day, days: daysFrom(today, race.day) } : null,
    stopped: [], waiting: waiting ?? 0, pace, suggest, count: days.reduce((n, d) => n + d.count, 0), first: days[0]?.day ?? null, room: { used, limit: ROOM } };
}
export const nowViews: Pick<Handlers<'core', Env>, 'fitness.get'> = { async 'fitness.get'(c) { /* (once it's opened for someone new it's here for good, so a page that's only looking doesn't) */ if (!c.query.look) await newHere(c); const f = await fitnessNow(c); return c.query.look && f.home === 'older' ? { ...f, note: UNOPENED } : f; } };
