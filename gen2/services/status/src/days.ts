// Days, as the page shows them. One is a day in London, so when the clocks change it's an hour short or long.
import type { StatusPart } from '@inflite/contract';
import { DAY, HOUR } from './env.ts';
import { shown } from './list.ts';
import type { Incident } from './save.ts';

const LONDON = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' });
/** 2027-03-14 */
export const dayOf = (t: number) => LONDON.format(t);
/** So many days on from one, or back. */
export const dayFrom = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
/** The last so many, oldest first. */
export const lastDays = (now: number, n = 90) => { const today = dayOf(now); return Array.from({ length: n }, (_, i) => dayFrom(today, i - n + 1)); };
const begins = (day: string) => { const t = Date.parse(day); return dayOf(t - HOUR) === day ? t - HOUR : t; };
/** From its midnight until the next. */
export const spanOf = (day: string): { from: number; to: number } => ({ from: begins(day), to: begins(dayFrom(day, 1)) });

export type DayState = 'fine' | 'slow' | 'down';
/** n: the looks counted that day; slow, down: how many of them were, less those in what the owner says wasn't a real problem. state: null when there were none, which is never fine. */
export interface Day { day: string; n: number; slow: number; down: number; state: DayState | null }
/** `down`: something real touched it, and that came to half an hour of failed looks, or half of them. `slow`: something real touched it, or it came to half an hour of either. What's real begins with two failed looks in a row (./incidents.ts): one
 *  that failed by itself is only in the percentage. */
export function dayState(d: Pick<Day, 'n' | 'slow' | 'down'>, touched = false): DayState | null { return !d.n ? null : touched && (d.down >= 6 || d.down * 2 >= d.n) ? 'down' : touched || d.down >= 6 || d.slow >= 6 ? 'slow' : 'fine'; }
/** How much of the time it worked, in hundredths of a percent or tenths. Never rounded up, so 100 is only when nothing failed. Null: it hasn't been looked at. */
export function uptime(days: readonly Pick<Day, 'n' | 'down'>[]): number | null {
  let n = 0, down = 0; for (const d of days) { n += d.n; down += d.down; } if (!n) return null;
  const up = Math.floor((n - down) * 1e4 / n) / 100; return up >= 99.9 ? up : Math.floor((n - down) * 1e3 / n) / 10;
}
/** Every part's days, oldest first. `incidents`: all that touched any of those days, as `incidentsSince` gives them. */
export async function daysOf(db: D1Database, incidents: readonly Incident[], now: number, n = 90): Promise<Map<StatusPart, Day[]>> {
  const days = lastDays(now, n), [had, out] = await db.batch([
    db.prepare('SELECT part, day, n, slow, down FROM days WHERE day >= ?1').bind(days[0]),
    db.prepare('SELECT c.part, c.day, sum(c.down) AS down FROM counted c JOIN incidents i ON i.id = c.incident WHERE i.real = 0 AND c.day >= ?1 GROUP BY c.part, c.day').bind(days[0]),
  ]) as [D1Result<Omit<Day, 'state'> & { part: string }>, D1Result<{ part: string; day: string; down: number }>];
  const key = (part: string, day: string) => `${part} ${day}`, of = new Map(had.results.map((r) => [key(r.part, r.day), r])), less = new Map(out.results.map((r) => [key(r.part, r.day), r.down])), touched = new Set<string>();
  for (const x of incidents) if (x.real) { const from = dayOf(x.started), to = dayOf(x.ended ?? now); for (const day of days) if (day >= from && day <= to) for (const p of x.parts) touched.add(key(p, day)); }
  return new Map(shown.map(({ id }) => [id, days.map((day) => { const k = key(id, day), r = of.get(k), d = { n: r?.n ?? 0, slow: r?.slow ?? 0, down: Math.max(0, (r?.down ?? 0) - (less.get(k) ?? 0)) }; return { day, ...d, state: dayState(d, touched.has(k)) }; })]));
}
