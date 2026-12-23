// Fitness today: how they are, what's planned, and the numbers it's all worked out with.
import { ROOM } from './room.ts';
import type { FitSettings, Fitness } from '@inflite/contract';
import { median, numbersOn } from '@inflite/fit';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { addDays, dayAt, daysFrom, zoneOr } from '../views/when.ts';
import { unsaid } from './alone.ts';
import { bestTime, sessionsOf } from './asked.ts';
import { roomUsed } from './bytes.ts';
import { daysOf, formOf, numbersSaid, type Asking } from './form.ts';
import { goalsOf } from './goals.ts';
import { fitnessHome } from './home.ts';
import { nightsOf, readyOn } from './nights.ts';
import { suggestOf, zonesOf } from './numbers.ts';
import { racesOf } from './races.ts';
import { FRESH } from './settings.ts';

export { ROOM };
/** What there is to say while their training is in the older InFlite, which is where it is: the pages there say the rest. */
const nothing = (home: Fitness['home'], day: string): Fitness => ({ home, settings: FRESH, version: 0, numbers: {}, zones: { power: null, heart: null, run: null }, form: null, today: { day, session: null, done: [], night: null, check: null, ready: null, best: null }, goals: [], next: null, race: null, stopped: [], waiting: 0, pace: {}, suggest: null, count: 0, first: null, room: { used: 0, limit: ROOM } });
/** What they've chosen, over what someone who has said nothing starts with. Version 0: they've said nothing. */
export async function settingsOf(db: D1Database, account: string): Promise<{ settings: FitSettings; version: number }> {
  const r = await db.prepare('SELECT data, version FROM fit_people WHERE account = ?1').bind(account).first<{ data: string; version: number }>(); return { settings: { ...FRESH, ...(r ? JSON.parse(r.data) as Partial<FitSettings> : {}) }, version: r?.version ?? 0 };
}
const AHEAD = 60, FAR = 10_000, LATELY = 90;
/** Their usual speed outdoors, from rides of over 10 km. One along a gravel or mountain bike route was off road; of the rest, nobody has said that they were. */
async function paceOf(c: Asking, today: string): Promise<Fitness['pace']> {
  const { results } = await c.env.DB.prepare(`SELECT a.metres / a.seconds * 3.6 AS speed, coalesce(json_extract(r.data, '$.by') IN ('gravel', 'mtb'), 0) AS off FROM fit_activities a JOIN items i ON i.id = a.item LEFT JOIN items r ON r.id = json_extract(i.data, '$.route') AND r.type = 'document' WHERE a.account = ?1 AND a.day > ?2 AND a.day <= ?3 AND a.sport = 'ride' AND a.indoor = 0 AND a.metres > ?4 AND a.seconds > 0 AND i.deleted IS NULL${unsaid(c.actor, 'a.item')}`).bind(c.actor.account, addDays(today, -LATELY), today, FAR).all<{ speed: number; off: number }>();
  const of = (off: number) => { const m = median(results.flatMap((r) => r.off === off ? [r.speed] : [])); return m === null ? undefined : Math.round(m * 10) / 10; }, road = of(0), offroad = of(1); return { ...(road === undefined ? {} : { road }), ...(offroad === undefined ? {} : { offroad }) };
}
/** All of it, which is `fitness.get`'s answer, and `fitness.set`'s once it has set something. */
export async function fitnessNow(c: Asking): Promise<Fitness> {
  const db = c.env.DB, me = c.actor.account, today = dayAt(zoneOr(c.actor.zone), +c.now), home = await fitnessHome(db, me); if (home !== 'here') return nothing(home, today);
  const [{ settings, version }, entries] = await Promise.all([settingsOf(db, me), numbersSaid(c)]), numbers = numbersOn(entries, today);
  const [days, sessions, { results: done }, nights, check, goals, races, waiting, pace, suggest, used] = await Promise.all([
    daysOf(c), sessionsOf(c, today, addDays(today, AHEAD), entries), db.prepare(`SELECT a.item FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.day = ?2 AND i.deleted IS NULL${unsaid(c.actor, 'a.item')} ORDER BY a.start`).bind(me, today).all<{ item: string }>(), nightsOf(c, today, today, settings.nights),
    db.prepare('SELECT sleep, legs, mood FROM fit_checks WHERE account = ?1 AND day = ?2').bind(me, today).first<NonNullable<Fitness['today']['check']>>(), goalsOf(c, entries), racesOf(c, { from: today }), db.prepare("SELECT count(*) AS n FROM fit_sources s JOIN items i ON i.id = s.item WHERE s.account = ?1 AND s.file = 'wanted' AND s.gone IS NULL AND i.deleted IS NULL").bind(me).first<number>('n'), paceOf(c, today), suggestOf(c, entries, today), roomUsed(db, me)]);
  const form = formOf(days, today), its = sessions.filter((s) => s.day === today), session = its.find((s) => s.state === 'planned') ?? its[0] ?? null, race = races.find((r) => !r.result), [ready, best] = await Promise.all([readyOn(c, today, { form, nights, check }), session ? bestTime(c, session) : null]);
  // (which connections have stopped is live's to know: the app reads them there)
  return { home, settings, version, numbers, zones: zonesOf(numbers), form, today: { day: today, session, done: done.map((d) => d.item), night: nights.on(today), check, ready, best }, goals, next: sessions.find((s) => s.day > today && s.state === 'planned') ?? null, race: race ? { id: race.id, name: race.name, day: race.day, days: daysFrom(today, race.day) } : null,
    stopped: [], waiting: waiting ?? 0, pace, suggest, count: days.reduce((n, d) => n + d.count, 0), first: days[0]?.day ?? null, room: { used, limit: ROOM } };
}
export const nowViews: Pick<Handlers<'core', Env>, 'fitness.get'> = { async 'fitness.get'(c) { return fitnessNow(c); } };
