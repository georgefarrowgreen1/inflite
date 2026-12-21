// The next time a clock on the wall somewhere says HH:MM, in the days either side of a change to the clocks too.
const parts = new Map<string, Intl.DateTimeFormat>();
function wall(zone: string, t: number) {
  let f = parts.get(zone); if (!f) { try { f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }); } catch { f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }); } parts.set(zone, f); }
  const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, Number(x.value)])) as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
/** The instant a zone's clocks say this. Said twice, it's the first; never said (the hour skipped in spring), it's as long after midnight as it would have been. */
function instant(zone: string, said: number): number {
  const before = wall(zone, said - 864e5) - (said - 864e5), later = wall(zone, said + 864e5) - (said + 864e5), all = [said - before, said - later].filter((t) => wall(zone, t) === said);
  return all.length ? Math.min(...all) : said - before;
}
/** The day it is there, as YYYY-MM-DD. */
export const dayThere = (zone: string, t: number) => new Date(wall(zone, t)).toISOString().slice(0, 10);
export function nextAt(hhmm: string, zone: string, after: number): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm); if (!m) return null;
  const midnight = Date.parse(`${dayThere(zone, after)}T00:00:00Z`);
  for (let d = 0; d < 3; d++) { const t = instant(zone, midnight + d * 864e5 + Number(m[1]) * 3600e3 + Number(m[2]) * 60e3); if (t > after) return t; }
  return null;
}
