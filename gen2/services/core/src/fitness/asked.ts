// Someone's sessions as they are in the diary now, and the best time for one.
import { may, type NumberEntry, type Session, type Workout } from '@inflite/contract';
import { bestWindow, measured, usedOn, windWords } from '@inflite/fit';
import { iso } from '@inflite/server';
import { visible } from '../spaces.ts';
import { dataOf, type Row } from '../store.ts';
import { busy } from '../views/busy.ts';
import { deg } from '../views/say.ts';
import { forecast, homeOf } from '../views/weather.ts';
import { DAY, HOUR, MIN, addDays, dayAt, offsetAt, startOf, zoneOr } from '../views/when.ts';
import { purseFor } from '../weather/budget.ts';
import { outside } from './alone.ts';
import { numbersSaid, type Asking } from './form.ts';

interface Asked { id: string; day: string; sport: Session['sport']; workout: string; given: string | null; why: string | null; eased: string | null; by: string; held: number; state: Session['state']; activity: string | null; went: string | null; revision: number; version: number; starts: number | null; all_day: string | null }
/** Moved in the diary by more than this, and a session is no longer looked for by the day the plan had it on. */
const FAR = 370;
/** Every session from one day up to another (that one not), on the day the diary has it. One that's been taken out of the diary is a day decided against. */
export async function sessionsOf(c: Asking, from: string, to: string, numbers?: NumberEntry[]): Promise<Session[]> {
  const zone = zoneOr(c.actor.zone), [{ results }, said] = await Promise.all([
    c.env.DB.prepare('SELECT s.*, i.version, i.starts, i.all_day FROM fit_sessions s JOIN items i ON i.id = s.id AND i.deleted IS NULL WHERE s.account = ?1 AND s.day BETWEEN ?2 AND ?3').bind(c.actor.account, addDays(from, -FAR), addDays(to, FAR)).all<Asked>(), numbers ?? numbersSaid(c)]);
  return results.map((s) => ({ s, day: s.starts !== null ? dayAt(zone, s.starts) : s.all_day ?? s.day })).filter(({ day }) => day >= from && day < to).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.s.starts ?? 0) - (b.s.starts ?? 0)).map(({ s, day }) => {
    // (what was asked of a day that has come is frozen: a later change of FTP can't alter it)
    const workout = JSON.parse(s.given ?? s.workout) as Workout;
    return { id: s.id, version: s.version, day, starts: s.starts === null ? null : iso(s.starts), sport: s.sport, workout, is: measured(workout, usedOn(said, day)), why: s.why ?? '', eased: s.eased ? JSON.parse(s.eased) as Session['eased'] : null, held: !!s.held, by: s.by === 'you' || s.by === 'rule' ? s.by : 'plan', state: s.state, activity: s.activity, went: s.went ? JSON.parse(s.went) as Session['went'] : null, revision: s.revision };
  });
}

/* ---- when to go ---- */
const OUTDOORS = new Set(['ride', 'run', 'walk']), WAIT = 2500;
/** The best stretch for it on its day, by the hours at home and round whatever else is on. Only outdoors, today or in the two days after, and null whenever it can't be known: nothing waits long for it. */
export async function bestTime(c: Asking, s: Pick<Session, 'id' | 'day' | 'sport' | 'state' | 'is'>): Promise<{ from: string; to: string; say: string } | null> {
  const now = +c.now, zone = zoneOr(c.actor.zone), today = dayAt(zone, now); if (s.state !== 'planned' || !OUTDOORS.has(s.sport) || s.day < today || s.day > addDays(today, 2) || outside(c.actor) && !may(c.actor, 'items:read')) return null;
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    const home = await homeOf(c.env, c.actor, now); if (!home) return null; const from = startOf(zone, s.day), to = startOf(zone, addDays(s.day, 1));
    const [{ results: rows }, f] = await Promise.all([
      c.env.DB.prepare("SELECT * FROM items WHERE deleted IS NULL AND (id = ?4 OR space IN (SELECT value FROM json_each(?1)) AND type IN ('event', 'activity') AND (repeats = 1 OR starts >= ?2 AND starts < ?3))").bind(JSON.stringify(await visible(c.env.DB, c.actor)), from - 2 * DAY, to, s.id).all<Row>(),
      Promise.race([forecast(c.env, home, now, purseFor(c.actor, true)), new Promise<null>((ok) => { t = setTimeout(ok, WAIT, null); })])]); if (!f || rows.some((r) => r.id === s.id && dataOf<'activity'>(r).indoor)) return null;
    const lit = (at: number) => { const d = f.days.find((x) => x.date === dayAt(f.zone, at)); return !d?.sunrise || !d.sunset || at >= Date.parse(d.sunrise) - HOUR / 2 && at + HOUR <= Date.parse(d.sunset) + HOUR / 2; };
    const hours = f.hours.map((h) => { const at = Date.parse(h.at); return { t: at, day: lit(at), temp: h.temp, feels: h.feels, wind: h.wind, gust: h.gust, dir: h.dir, pop: h.chance, rain: h.rain ? Math.max(h.mm, .2) : 0 }; });
    // (an hour that's well under way isn't one to set off in)
    const w = bestWindow({ offset: offsetAt(f.zone, from + DAY / 2) / 1000, hours }, { secs: Math.max(1, s.is.minutes) * 60, sport: s.sport, now: s.day === today ? now % HOUR > 15 * MIN ? Math.ceil(now / HOUR) * HOUR : now : startOf(f.zone, s.day), avoid: busy({ rows, zone }, s.id, from, to) });
    if (!w || !w.dry && w.rating === 'Poor') return null;
    return { from: iso(w.start), to: iso(w.end), say: `${w.dry ? 'Dry' : 'Some rain'}${w.temp === null ? '' : `, ${deg(c.actor.units?.temp === 'f' ? w.temp * 1.8 + 32 : w.temp)}`}, with ${windWords(w.wind, w.dir ?? null)}.` };
  } catch { return null; } finally { clearTimeout(t); }
}
