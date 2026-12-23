// Whose day it is. 1.0's engines ask the clock here what day it is, and a Worker's is always at UTC. So core hands them wall time:
// what the person's own clock read, written as if it were UTC. The days that come back are then theirs. A browser needs none of it.
const QUARTER = 15 * 60e3, HOUR = 36e5;
const clocks = new Map<string, Intl.DateTimeFormat>(), offsets = new Map<string, Map<number, number>>();

/** What a clock in that zone read at an instant, in ms as if it were UTC. A RangeError when there's no such zone. */
export function toWall(ms: number, zone: string): number {
  // (years of rides are asked about at once, and clocks only ever change on a quarter hour)
  const slot = Math.floor(ms / QUARTER); let had = offsets.get(zone), by = had?.get(slot); if (by !== undefined) return ms + by;
  let clock = clocks.get(zone); if (!clock) { clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); if (clocks.size > 200) clocks.clear(); clocks.set(zone, clock); }
  const at = slot * QUARTER, p: Record<string, number> = {}; for (const x of clock.formatToParts(at)) p[x.type] = Number(x.value);
  by = Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second) - at;
  if (!had) { if (offsets.size > 200) offsets.clear(); offsets.set(zone, had = new Map()); } if (had.size > 5000) had.clear(); had.set(slot, by); return ms + by;
}
/** The day a wall reads, YYYY-MM-DD. */
export const dayOf = (wall: number): string => new Date(wall).toISOString().slice(0, 10);
/** The midnight a day begins with, as a wall: what 1.0's engines call that day. */
export const wallOf = (day: string): number => Date.parse(`${day}T00:00:00Z`);
/** The day 1.0 meant by a midnight on somebody's phone. By midday it's that day anywhere within twelve hours of it, whatever the clocks did. */
export const oldDay = (key: number, zone: string): string => dayOf(toWall(key + 12 * HOUR, zone));
