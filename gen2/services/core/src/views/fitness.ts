// The training week: what's planned, what's been done, and moving a session.
import { Refused, type Actor, type Item, type ItemOf } from '@inflite/contract';
import { gen1Json, iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { change, dataOf, find, toItem, type Row } from '../store.ts';
import { DAY, MIN, addDays, dayAt, daysFrom, eachDay, weekday, windowOf, zoneOr } from './when.ts';

type Ride = ItemOf<'activity'>;
/** How much one record of a ride says, to choose between two of the same one. */
const says = (r: Ride) => (['distance', 'climb', 'load', 'power', 'heart', 'route', 'outside'] as const).filter((k) => r.data[k] !== undefined).length;
const stretch = (r: Ride): [number, number] => { const a = Date.parse(r.starts!); return [a, r.ends ? Date.parse(r.ends) : a + Math.max(1, r.data.minutes ?? 1) * MIN]; };
/** Two records of one outing: a watch and the service it sends to, say. */
export function sameRide(a: Ride, b: Ride): boolean {
  if (a.data.planned || b.data.planned || a.data.sport !== b.data.sport || !a.starts || !b.starts) return false;
  const [p, q] = stretch(a), [x, y] = stretch(b), over = Math.min(q, y) - Math.max(p, x); return over > 0 && over >= .7 * Math.min(q - p, y - x) && Math.abs(p - x) <= 30 * MIN;
}
/** What was recorded, each outing once, as whichever record says most. */
export function onceEach(all: Ride[]): Ride[] { const out: Ride[] = []; for (const r of all) { const n = out.findIndex((x) => sameRide(x, r)); if (n < 0) out.push(r); else if (says(r) > says(out[n]!)) out[n] = r; } return out; }

/** The first generation's training plans, by the names it gives them. */
const PLANS: Record<string, { name: string; weeks: number }> = { sportive: { name: 'Sportive 160 km', weeks: 16 }, ftp: { name: 'FTP builder', weeks: 6 }, base: { name: 'Winter base', weeks: 8 }, '10k': { name: 'First 10k', weeks: 8 }, tri: { name: 'Sprint triathlon', weeks: 12 } };
const GOALS: Record<string, string> = { sportive: 'sportive', race: 'race', tt: 'time trial' };
interface Kept { plan?: { id?: unknown; start?: unknown } | null; rhythm?: { event?: { kind?: unknown; name?: unknown } | null } | null }
async function planOf(env: Env, actor: Actor, zone: string, from: string, now: number): Promise<{ name: string; week?: number; of?: number } | null> {
  if (!actor.gen1) return null; const key = `plan:${actor.account}`; let kept: Kept;
  try {
    const had = await env.DB.prepare('SELECT value FROM cache WHERE key = ?1 AND until > ?2').bind(key, now).first<string>('value');
    if (had) kept = JSON.parse(had) as Kept; else {
      // (only what's changed since now: the settings without four hundred rides)
      const { data } = await gen1Json<{ data?: Kept }>(env, actor, 'fitness', `/api/fitness/me?since=${now}`); kept = { plan: data?.plan ?? null, rhythm: data?.rhythm ? { event: data.rhythm.event ?? null } : null };
      await env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2, until = ?3').bind(key, JSON.stringify(kept), now + 10 * MIN).run();
    }
  } catch { return null; }
  const plan = typeof kept.plan?.id === 'string' ? PLANS[kept.plan.id] : undefined;
  if (plan && typeof kept.plan!.start === 'number') { const first = dayAt(zone, kept.plan!.start), week = Math.floor(daysFrom(addDays(first, 1 - weekday(first)), from) / 7) + 1; return week >= 1 && week <= plan.weeks ? { name: plan.name, week, of: plan.weeks } : null; }
  const e = kept.rhythm?.event; if (!kept.rhythm) return null; const name = typeof e?.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 80) : GOALS[String(e?.kind)]; return { name: name ? `Training for ${typeof e?.name === 'string' && e.name.trim() ? name : `a ${name}`}` : 'Your weekly rhythm' };
}
export const fitnessViews: Pick<Handlers<'core', Env>, 'fitness.week' | 'fitness.move'> = {
  async 'fitness.week'(c) {
    const from = c.query.from, to = addDays(from, 7), zone = zoneOr(c.actor.zone), w = windowOf(zone, from, to), now = +c.now;
    // (your own training: a club's rides are in your day, not your week)
    const [{ results }, plan] = await Promise.all([c.env.DB.prepare("SELECT * FROM items WHERE deleted IS NULL AND type = 'activity' AND owner = ?1 AND ((starts >= ?2 AND starts < ?3) OR (all_day >= ?4 AND all_day < ?5)) ORDER BY coalesce(starts, 0), created").bind(c.actor.account, w.from, w.to, from, to).all<Row>(), planOf(c.env, c.actor, zone, from, now)]);
    const all = results.map((r) => toItem(r, c.actor)).filter((i): i is Ride => i.type === 'activity'), done = onceEach(all.filter((r) => !r.data.planned)), on = (r: Item) => r.starts ? dayAt(zone, Date.parse(r.starts)) : r.allDay;
    // a session ticked off with nothing recorded for it still counts as done
    const ticked = all.filter((r) => r.data.planned && r.data.done && !done.some((d) => d.data.sport === r.data.sport && on(d) === on(r))), counted = [...done, ...ticked], sum = (k: 'minutes' | 'distance' | 'climb' | 'load') => Math.round(counted.reduce((n, r) => n + (r.data[k] ?? 0), 0));
    return { from, plan, days: [...eachDay(from, to)].map((date) => ({ date, planned: all.filter((r) => r.data.planned && on(r) === date), done: counted.filter((r) => on(r) === date) })), totals: { minutes: sum('minutes'), distance: sum('distance'), climb: sum('climb'), load: sum('load') } };
  },
  async 'fitness.move'(c) {
    const r = await find(c.env.DB, c.actor, c.params.id); if (r.type !== 'activity') throw new Refused('cannot', 'That isn’t a training session.'); const d = dataOf<'activity'>(r), starts = Date.parse(c.body.starts);
    if (!d.planned || d.done) throw new Refused('cannot', 'You’ve already done that one, so it stays where it was.'); if (starts < +c.now - 5 * MIN) throw new Refused('cannot', 'That time has passed. Choose a later one.', { field: 'starts' }); if (starts > +c.now + 366 * DAY) throw new Refused('cannot', 'That’s more than a year away. Choose a sooner day.', { field: 'starts' });
    const long = r.starts !== null && r.ends !== null ? r.ends - r.starts : d.minutes ? d.minutes * MIN : null, { item, journal } = await change(c, r.id, { version: r.version, starts: iso(starts), ends: long === null ? null : iso(starts + long) }); return { item, journal };
  },
};
