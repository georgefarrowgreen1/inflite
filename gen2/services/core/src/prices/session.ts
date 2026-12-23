// Whether what something sells for is as it is now: its market open, shut, or its price late. From 1.0's markets/session.js. A price's own
// time is its market's, and nothing to do with when it was fetched.
import type { Quote } from './index.ts';
import { HOUR, MIN, addDays, dayAt, instantAt, isZone, wallAt, wallOf, weekday } from '../views/when.ts';

type Timed = Pick<Quote, 'kind' | 'hours' | 'time' | 'zone'>;
/** How long after a market shuts its closing price can still come: there's an auction, and then what comes free is late. */
const SETTLES = 45 * MIN;
/** Sold at any hour. */
const always = (q: Timed) => q.kind === 'crypto' || q.kind === 'currency';
export const isOpen = (q: Timed, now: number) => always(q) || (q.hours !== null && now >= q.hours.from && now < q.hours.to);
/** `delayed`: it's open, and this price is over a quarter of an hour old, or the source isn't answering. */
export function sessionOf(q: Timed, now: number, stale = false): 'open' | 'shut' | 'delayed' {
  const open = isOpen(q, now); return stale || (open && q.time !== null && now - q.time > 15 * MIN) ? 'delayed' : open ? 'open' : 'shut';
}
const zoneOf = (q: Timed) => isZone(q.zone) ? q.zone : 'UTC';
/** When it opens on a day if it keeps the hours it last had, by its own clocks, which change. Null at a weekend. */
function opensOn(q: Timed, from: number, day: string): number | null { const zone = zoneOf(q); return weekday(day) > 5 ? null : instantAt(zone, wallOf(day) + wallAt(zone, from) - wallOf(dayAt(zone, from))); }
/** When its market next opens, as near as can be said: a bank holiday isn't known until the day. Null when its hours aren't. */
export function nextOpen(q: Timed, now: number): number | null {
  if (always(q)) return now; if (!q.hours) return null; const { from } = q.hours; if (from > now) return from;
  for (let day = dayAt(zoneOf(q), now); ; day = addDays(day, 1)) { const at = opensOn(q, from, day); if (at !== null && at > now) return at; }
}
/** Until when a quote got now will do: a minute while it's changing, and when it can't, until it can again or for six hours. */
export function goodUntil(q: Timed, now: number): number {
  if (isOpen(q, now)) return now + MIN; if (!q.hours) return now + 30 * MIN; const { from, to } = q.hours; if (now >= to && now < to + SETTLES) return now + 3 * MIN;
  // (it ought to be open, and the source still says an earlier day's hours: today's are late, or it's a bank holiday)
  const at = now >= to ? opensOn(q, from, dayAt(zoneOf(q), now)) : null; if (at !== null && now >= at && now < at + to - from) return now + 5 * MIN;
  return Math.min(nextOpen(q, now)!, now + 6 * HOUR);
}
