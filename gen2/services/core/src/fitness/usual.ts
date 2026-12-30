// The ride someone usually does that day, put in when it's dry and nothing's planned: the rule "Add a usual ride" (rules.ts). How usual it is, and
// at what time, is 1.0's: of the last eight of that weekday, the dry ones, and of those how many they rode within an hour of the same time.
import type { NewItem } from '@inflite/contract';
import { isWet, median } from '@inflite/fit';
import { iso } from '@inflite/server';
import type { Ctx } from '../env.ts';
import { visible } from '../spaces.ts';
import { suggest } from '../plans.ts';
import { commit, dataOf, explain, findAll, type Row } from '../store.ts';
import { busy } from '../views/busy.ts';
import { dayName } from '../views/say.ts';
import { forecast, homeOf, oldSince } from '../views/weather.ts';
import { DAY, HOUR, MIN, addDays, dayAt, instantOn, startOf, timeAt, wallAt, weekday, zoneOr } from '../views/when.ts';
import { purseFor } from '../weather/budget.ts';
import { ask, kept, type WeatherEnv } from '../weather/forecast.ts';
import { itemOf, putRows, rowFor, shapeOf, usualId } from './kept.ts';
import { numbersOn, personOf, replanned } from './plan.ts';
import { racesOf } from './races.ts';
import { sessionsOf } from './sessions.ts';
import { numbersFor } from './work.ts';

export interface Rode { /** its day, for them */ day: string; /** minutes after midnight that it began at */ mins: number; secs: number | null }
/** For each hour of each day that's been, whether it was wet. */
export interface Past { [day: string]: { [hour: number]: boolean | undefined } | undefined }
export interface Usual { /** Monday is 1 */ weekday: number; hour: number; secs: number; /** ridden on `k` of the last `n` dry ones */ k: number; n: number; mode: 'do' | 'suggest' | null }
const FROM = 6, TO = 20, BACK = 56, FEW = 4, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mid = (v: number[]) => median(v) ?? 0;
/** Each weekday's, if it has one. Six of eight may be put in, four suggested, and fewer is no habit. A wet one that wasn't ridden says nothing either way. */
export function usualOf(rides: Rode[], today: string, past: Past | null): Usual[] {
  const dates = Array.from({ length: BACK }, (_, i) => addDays(today, -(i + 1))), by = new Map<string, Rode[]>(), out: Usual[] = []; for (const r of rides) by.set(r.day, [...by.get(r.day) ?? [], r]);
  for (let wd = 1; wd <= 7; wd++) {
    const days = dates.filter((d) => weekday(d) === wd), all = days.flatMap((d) => by.get(d) ?? []); if (!all.length) continue; const about = mid(all.map((r) => r.mins / 60)); let best: { h: number; k: number; n: number; used: Rode[] } | null = null;
    for (let h = FROM; h < TO; h++) {
      let n = 0; const used: Rode[] = []; for (const d of days) { const hit = (by.get(d) ?? []).filter((r) => Math.abs(Math.floor(r.mins / 60) - h) <= 1).sort((a, b) => Math.abs(a.mins - h * 60) - Math.abs(b.mins - h * 60))[0]; if (hit) { n++; used.push(hit); } else if (past?.[d]?.[h] !== true) n++; }
      if (used.length && (!best || used.length > best.k || used.length === best.k && Math.abs(h - about) < Math.abs(best.h - about))) best = { h, k: used.length, n, used };
    }
    if (!best) continue; const strength = best.n >= 4 ? best.k * 8 / best.n : 0, secs = best.used.flatMap((r) => r.secs ?? []);
    out.push({ weekday: wd, hour: clamp(Math.round(mid(best.used.map((r) => r.mins)) / 60), FROM, TO - 1), secs: clamp(Math.round(secs.length ? mid(secs) : 7200), 1800, 21600), k: best.k, n: best.n, mode: strength >= 6 ? 'do' : strength >= 4 ? 'suggest' : null });
  }
  return out;
}
/** The last eight weeks' rain where they live, asked for once a day. Null when it can't be known: every week counts then. */
async function pastWet(c: Ctx, home: { lat: number; lon: number }, today: string): Promise<Past | null> {
  const cell = (v: number) => Math.round(v / .05) * .05, lat = cell(home.lat).toFixed(2), lon = cell(home.lon).toFixed(2);
  try {
    const d = await kept(c.env.DB, `wet:${lat},${lon}:${today}`, +c.now, DAY, DAY, () => ask(c.env.DB, `${(c.env as WeatherEnv).FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation,weather_code&past_days=${BACK}&forecast_days=1&timezone=auto&timeformat=unixtime`, purseFor(c.actor, true))) as { timezone?: string; hourly?: { time?: number[]; precipitation?: (number | null)[]; weather_code?: (number | null)[] } };
    const zone = zoneOr(d.timezone), out: Past = {}; for (const [i, t] of (d.hourly?.time ?? []).entries()) { const rain = d.hourly?.precipitation?.[i], code = d.hourly?.weather_code?.[i]; if (!Number.isFinite(t) || rain == null && code == null) continue; const w = wallAt(zone, t * 1000), day = new Date(w).toISOString().slice(0, 10); if (day < today) (out[day] ??= {})[new Date(w).getUTCHours()] = isWet({ t: t * 1000, rain, code }); }
    return Object.keys(out).length ? out : null;
  } catch { return null; }
}
const NUMBERS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'], WEEKDAY = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
/** "Six of the last eight dry Thursdays. Thursday’s dry." */
const because = (u: Usual, day: string, ahead: number) => `${NUMBERS[u.k]} of the last ${NUMBERS[u.n]!.toLowerCase()} dry ${WEEKDAY(day)}s. ${ahead === 0 ? 'It’s dry then' : `${ahead === 1 ? 'Tomorrow' : WEEKDAY(day)}’s dry`}.`;

/** After the plan has been made, never before it, and only for the next three days. */
export async function usualRide(c: Ctx, mode: 'do' | 'suggest'): Promise<{ did: number; suggested: number }> {
  const none = { did: 0, suggested: 0 }, on1 = (day: string) => dayName(day, today).replace(/^[A-Z]/, 'on $&'), db = c.env.DB, me = c.actor.account, now = +c.now, zone = zoneOr(c.actor.zone), today = dayAt(zone, now), p = await personOf(db, me); if (p?.planned?.day !== today || p.due !== null) return none;
  const { results } = await db.prepare("SELECT a.start, a.day, coalesce(json_extract(a.sums, '$.secs'), a.seconds) AS secs FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.sport = 'ride' AND a.indoor = 0 AND a.day >= ?2 AND a.day < ?3 AND i.deleted IS NULL").bind(me, addDays(today, -BACK), today).all<{ start: number; day: string; secs: number | null }>(); if (results.length < FEW) return none;
  const home = await homeOf(c.env, c.actor, now); if (!home) return none; const past = await pastWet(c, home, today), usual = usualOf(results.map((r) => ({ day: r.day, mins: Math.floor(wallAt(zone, r.start) % DAY / MIN), secs: r.secs || null })), today, past).filter((u) => u.mode); if (!usual.length) return none;
  let f; try { f = await forecast(c.env, home, now, 'held'); } catch { return none; } if (oldSince(f, now)) return none; const end = addDays(today, 4), from = startOf(zone, today), to = startOf(zone, end);
  const [sessions, races, { results: rows }] = await Promise.all([sessionsOf(c, today, end), racesOf(c, { from: today }), db.prepare("SELECT * FROM items WHERE deleted IS NULL AND space IN (SELECT value FROM json_each(?1)) AND type IN ('event', 'activity') AND (repeats = 1 OR starts >= ?2 AND starts < ?3 OR all_day >= ?4 AND all_day < ?5)").bind(JSON.stringify(await visible(db, c.actor)), from - 2 * DAY, to, today, end).all<Row>()]);
  // (a session, a race, a ride with someone, or a day they've made a rest day: none of them is a day for this)
  const outings = rows.flatMap((r) => { if (r.type !== 'activity') return []; const d = dataOf<'activity'>(r); return d.planned || r.owner === me ? [r.starts !== null ? dayAt(zone, r.starts) : r.all_day!] : []; }), taken = new Set([...sessions.map((s) => s.day), ...races.map((r) => r.day), ...p.planned.rest, ...outings]), on = busy({ rows, zone }, null, from, to);
  for (let ahead = 0; ahead <= 3; ahead++) {
    const day = addDays(today, ahead), u = usual.find((x) => x.weekday === weekday(day)); if (!u || taken.has(day) || p.settings.plan.is !== 'none' && !p.settings.days[weekday(day) - 1]) continue;
    const time = `${String(u.hour).padStart(2, '0')}:00`, starts = instantOn(zone, day, time), stop = starts + clamp(Math.ceil(u.secs / 3600), 1, 6) * HOUR; if (starts < now + HOUR || on.some(([a, b]) => a < stop && b > starts)) continue;
    const hours = f.hours.filter((h) => { const t = Date.parse(h.at); return t < stop && t + HOUR > starts; }); if (hours.length < (stop - starts) / HOUR || hours.some((h) => h.rain)) continue;
    const id = await usualId(me, day); if ((await findAll(db, [id])).has(id)) continue; const why = because(u, day, ahead), minutes = Math.round(u.secs / 60);
    if (mode === 'suggest' || u.mode === 'suggest') {
      const item: NewItem = { id, type: 'activity', title: 'Ride', starts: iso(starts), ends: iso(starts + minutes * MIN), data: { sport: 'ride', planned: true, minutes, effort: 'Endurance', notes: why } };
      if (await suggest(c, `usual-ride:${day}`, `Add a ride ${on1(day)} at ${time}`, [{ id: 's1', do: 'create', say: `Add a ride ${on1(day)} at ${time}. ${why}`, item }])) return { did: 0, suggested: 1 }; continue;
    }
    const workout = shapeOf({ id: `usual-${minutes}`, sport: 'ride', kind: 'Endurance', name: 'Ride', about: '', steps: [{ kind: 'steady', secs: minutes * 60, from: .65 }] }), numbers = await numbersOn(await numbersFor(c, me), today), at = +c.now;
    const row = itemOf({ id, type: 'activity', title: '', space: me, owner: me, source: 'inflite', ref: null, sealed: 0, readonly: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, links: '[]', data: '{"sport":"ride","planned":true}', because: null, mark: null, chip: null, version: 1, seq: 0, created: at, updated: at, deleted: null, gone: null }, { workout, day, starts, why, numbers });
    const entry = explain(c, 'made', null, row, `Added a ride ${on1(day)} at ${timeAt(zone, starts)}`, { by: 'rule', who: 'Usual ride', title: 'A ride you usually do', text: why });
    await commit(db, [{ was: null, now: row, entry }], [...putRows(db, [{ now: rowFor(c, { id, day, sport: 'ride', by: 'rule', workout: JSON.stringify(workout), why, held: 1, placed: 1, given: day === today ? JSON.stringify(workout) : null }), was: null }]), db.prepare('UPDATE fit_people SET plan_due = coalesce(plan_due, ?2) WHERE account = ?1').bind(me, at)]);
    c.touch(me, 'items', row.seq); c.touch(me, 'fitness'); await replanned(c, today); return { did: 1, suggested: 0 };
  }
  return none;
}
