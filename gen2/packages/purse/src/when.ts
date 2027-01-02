// Days, clocks and repeats, as a wall calendar has them. Pure: nothing here reads the time, a database or the network.
// An instant is ms since 1970. A day is YYYY-MM-DD. A "wall" is a clock's reading written as if it were UTC, so that
// arithmetic on it is arithmetic on the calendar.
import type { ItemData } from '@inflite/contract';

export const MIN = 60e3, HOUR = 36e5, DAY = 864e5;
export type Repeat = NonNullable<ItemData['event']['repeat']>;

/* ---- zones ---- */
const clocks = new Map<string, Intl.DateTimeFormat | null>(), offsets = new Map<string, Map<number, number>>();
function clock(zone: string) {
  let f = clocks.get(zone);
  if (f === undefined) { if (clocks.size > 200) clocks.clear(); try { f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', era: 'short' }); } catch { f = null; } clocks.set(zone, f); }
  return f;
}
export const isZone = (zone: string) => clock(zone) !== null;
/** A zone this machine knows, or London. */
export const zoneOr = (...zones: (string | undefined)[]) => zones.find((z) => z && isZone(z)) ?? 'Europe/London';
/** How far a zone's clocks are from UTC at an instant, in ms. */
export function offsetAt(zone: string, at: number): number {
  // (clocks only ever change on a quarter hour)
  const slot = Math.floor(at / (15 * MIN)); let had = offsets.get(zone); if (!had) { if (offsets.size > 200) offsets.clear(); offsets.set(zone, had = new Map()); }
  let o = had.get(slot);
  if (o === undefined) {
    const f = clock(zone); if (!f) throw new RangeError('unknown zone');
    const t = slot * 15 * MIN, p: Record<string, string> = {}; for (const x of f.formatToParts(t)) p[x.type] = x.value;
    o = Date.UTC(p.era === 'BC' ? 1 - Number(p.year) : Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) - t;
    if (had.size > 5000) had.clear(); had.set(slot, o);
  }
  return o;
}
export const wallAt = (zone: string, at: number) => at + offsetAt(zone, at);
/** The instant a zone's clocks read this. Where they read it twice, the first time; where they skip it, as long after as was skipped. */
export function instantAt(zone: string, wall: number): number {
  const before = offsetAt(zone, wall - DAY), after = offsetAt(zone, wall + DAY), a = wall - before, b = wall - after;
  if (before === after) return a;
  return offsetAt(zone, a) === before || offsetAt(zone, b) !== after ? a : b;
}

/* ---- days ---- */
const two = (n: number) => String(n).padStart(2, '0');
export const wallOf = (day: string) => Date.parse(`${day}T00:00:00Z`);
/** The calendar's last day, and its first. A clock that's ahead has gone past the one while UTC hasn't, and there's no way to write a day beyond. */
const LAST = Date.UTC(9999, 11, 31), FIRST = Date.parse('0000-01-01');
export const dayOfWall = (wall: number) => new Date(Math.min(LAST, Math.max(FIRST, wall))).toISOString().slice(0, 10);
export const dayAt = (zone: string, at: number) => dayOfWall(wallAt(zone, at));
/** "17:30", on this zone's clocks. */
export const timeAt = (zone: string, at: number) => new Date(wallAt(zone, at)).toISOString().slice(-13, -8);
/** The first instant of a day there. (Some zones change their clocks at midnight, and have no 00:00 that day.) */
export const startOf = (zone: string, day: string) => instantAt(zone, wallOf(day));
export const instantOn = (zone: string, day: string, time: string) => instantAt(zone, wallOf(day) + Number(time.slice(0, 2)) * HOUR + Number(time.slice(3, 5)) * MIN);
export const addDays = (day: string, n: number) => dayOfWall(wallOf(day) + n * DAY);
export const daysFrom = (a: string, b: string) => Math.round((wallOf(b) - wallOf(a)) / DAY);
/** Monday is 1, Sunday is 7. */
export const weekday = (day: string) => (new Date(wallOf(day)).getUTCDay() + 6) % 7 + 1;
export function* eachDay(from: string, to: string) { for (let d = from; d < to; d = addDays(d, 1)) yield d; }
export const isDay = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(wallOf(s)) && dayOfWall(wallOf(s)) === s;
/** A day of a month, or that month's last when it hasn't so many. `month` counts from 0 and may run past 11. */
const inMonth = (year: number, month: number, day: number) => { const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate(); return { day: dayOfWall(Date.UTC(year, month, Math.min(day, last))), whole: day <= last }; };

/* ---- repeats ---- */
/** What a month without a 31st does. `last`: its last day, as people mean it. `skip`: nothing, as Google, Outlook and iCloud do. */
export type Short = 'last' | 'skip';
/** Which of the two a source means. (A repeat that names its `day` always means the month's last, wherever it came from: that's what `day` is for.) */
export const shortOf = (r: { source: string }): Short => /^(inflite|mail|statement|gen1-.*)$/.test(r.source) ? 'last' : 'skip';
const END = '2200-01-01', over = (d: string) => d.length !== 10 || d >= END;
/** About how many days there are from one time to the next. */
export const cycle = (r: Repeat) => ({ day: 1, week: 7, month: 31, year: 366 })[r.every] * Math.max(1, r.interval ?? 1);
/** The days a repeat falls on, in order, from `from` on. `first` is always one of them. */
export function* repeatDays(rule: Repeat, first: string, from = first, how: Short = 'last'): Generator<string> {
  const short = rule.day ? 'last' : how, every = Math.max(1, rule.interval ?? 1), y = Number(first.slice(0, 4)), m = Number(first.slice(5, 7)) - 1, meant = rule.day ?? Number(first.slice(8));
  const on = rule.every === 'week' && rule.on?.length ? [...new Set(rule.on)].sort((a, b) => a - b) : [weekday(first)], monday = addDays(first, 1 - weekday(first));
  // (a counted repeat has to be counted from its start; any other can begin near `from`)
  const ahead = rule.count || from <= first ? 0 : daysFrom(first, from), long = cycle(rule);
  let n = 0;
  for (let k = Math.max(0, Math.floor(ahead / long) - 1); ; k++) {
    let days: string[];
    if (rule.every === 'day') days = [addDays(first, k * every)];
    else if (rule.every === 'week') days = on.map((d) => addDays(monday, k * every * 7 + d - 1));
    else { const at = rule.every === 'month' ? inMonth(y, m + k * every, meant) : inMonth(y + k * every, m, meant); days = at.whole || short === 'last' ? [at.day] : []; if (over(at.day)) return; }
    if (k === 0) days = [first, ...days.filter((d) => d > first)];
    for (const d of days) {
      if ((rule.until && d > rule.until) || over(d)) return;
      if (d >= from) yield d;
      if (rule.count && ++n >= rule.count) return;
    }
  }
}
/** The next day it falls on after this one, or null when it's over. */
export const nextDay = (rule: Repeat, first: string, after: string, short: Short = 'last'): string | null => { for (const d of repeatDays(rule, first, addDays(after, 1), short)) return d; return null; };

export interface Span { starts?: number; ends?: number; allDay?: string; allDayUntil?: string }
/** One time something happens. `day` is the day it's on where it happens, and names it among its repeats. */
export interface Once extends Span { day: string }
export interface Window { from: number; to: number; fromDay: string; toDay: string }
/** A run of days as one person's clocks have it: `to` is the day after the last. */
export const windowOf = (zone: string, from: string, to: string): Window => ({ from: startOf(zone, from), to: startOf(zone, to), fromDay: from, toDay: to });
/** Whether it touches the window. Something ending as the window begins doesn't; a moment with no length does if it's inside. */
export function touches(s: Span, w: Window) {
  if (s.starts !== undefined) return s.starts < w.to && (s.ends !== undefined && s.ends > s.starts ? s.ends > w.from : s.starts >= w.from);
  return s.allDay !== undefined && s.allDay < w.toDay && (s.allDayUntil && s.allDayUntil > s.allDay ? s.allDayUntil : s.allDay) >= w.fromDay;
}
/** Every time it happens in the window. `zone` is where the thing itself lives: a 09:00 stays at 09:00 on those clocks all year. */
export function happens(s: Span, zone: string, w: Window, o: { repeat?: Repeat; except?: string[]; short?: Short } = {}): Once[] {
  const first = s.starts !== undefined ? dayAt(zone, s.starts) : s.allDay; if (first === undefined) return [];
  if (!o.repeat) return touches(s, w) ? [{ ...s, day: first }] : [];
  // (a repeat falls on a day at most once, so an exception names its day: it still holds after the time of day is changed)
  const not = new Set((o.except ?? []).flatMap((x) => { const t = Date.parse(x); return Number.isNaN(t) ? [] : [s.starts === undefined && t % DAY === 0 ? dayOfWall(t) : dayAt(zone, t)]; }));
  const out: Once[] = [];
  if (s.starts === undefined) {
    const long = s.allDayUntil && s.allDayUntil > first ? daysFrom(first, s.allDayUntil) : 0, back = Math.min(long, 2 * cycle(o.repeat));
    for (const day of repeatDays(o.repeat, first, addDays(w.fromDay, -back), o.short)) { if (day >= w.toDay) break; if (!not.has(day)) out.push({ day, allDay: day, ...(long ? { allDayUntil: addDays(day, long) } : {}) }); }
    return out;
  }
  const wall = wallAt(zone, s.starts), clockStart = wall - wallOf(first), length = s.ends === undefined ? undefined : Math.max(0, s.ends - s.starts), wallLength = s.ends === undefined ? 0 : Math.max(0, wallAt(zone, s.ends) - wall);
  const last = addDays(dayAt(zone, w.to), 1);
  for (const day of repeatDays(o.repeat, first, addDays(dayAt(zone, w.from), -1 - Math.ceil(wallLength / DAY)), o.short)) {
    if (day > last) break; if (not.has(day)) continue;
    const at = wallOf(day) + clockStart, starts = day === first ? s.starts : instantAt(zone, at); let ends = day === first ? s.ends : undefined;
    // it ends when the clock on the wall says so, unless the clocks changing leaves it no time at all
    if (length !== undefined && ends === undefined) { ends = instantAt(zone, at + wallLength); if (ends <= starts || wallAt(zone, starts) !== at) ends = starts + length; }
    const once: Once = { day, starts, ...(ends === undefined ? {} : { ends }) }; if (touches(once, w)) out.push(once);
  }
  return out;
}

/* ---- birthdays ---- */
/** A birthday's month and day, and its year if there is one. */
export function birthdayOf(s: string | undefined): { year?: number; month: number; day: number } | null {
  const m = /^(\d{4}|--)-?(\d\d)-(\d\d)$/.exec(s ?? ''); if (!m) return null;
  const year = m[1] === '--' ? undefined : Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  return month >= 1 && month <= 12 && day >= 1 && inMonth(2000, month - 1, day).whole ? { year, month, day } : null;
}
/** The next time it comes round, from this day on. 29 February is kept on the 28th in other years. */
export function nextBirthday(s: string | undefined, from: string): { date: string; turns?: number } | null {
  const b = birthdayOf(s); if (!b) return null; const y = Number(from.slice(0, 4));
  for (const year of [y, y + 1]) { const date = inMonth(year, b.month - 1, b.day).day; if (date >= from) { const turns = b.year === undefined ? 0 : year - b.year; return { date, ...(turns > 0 && turns < 130 ? { turns } : {}) }; } }
  return null;
}
export const monthOf = (day: string) => { const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)); return { from: `${day.slice(0, 7)}-01`, to: `${m === 12 ? y + 1 : y}-${two(m === 12 ? 1 : m + 1)}-01` }; };
