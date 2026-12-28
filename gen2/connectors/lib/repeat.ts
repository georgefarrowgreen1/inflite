// Repeats, both ways: a calendar's RRULE as the contract's Repeat where it says the same thing, and the days themselves
// where it doesn't ("the second Tuesday"). Days are walls (see time.ts), so 09:00 stays 09:00 all year.
import { Refused, type ItemData } from '@inflite/contract';
import { DAY, addDays, dayOf, instantAt, wallAt, wallOf, weekday } from './time.ts';
export type Repeat = NonNullable<ItemData['event']['repeat']>;
type Parts = Record<string, string>;
/** How much more working out one reading of a calendar is worth: a few seconds of it, which is far more than any real one takes. It's shared, so that no number of odd rules together can take longer. */
export interface Work { left: number }
export const enough = (): Work => ({ left: 1_500_000 });
export const tooMuch = () => new Refused('cannot', 'That calendar has more in it than InFlite can hold.');
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'], FREQ = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' } as const;
const KNOWN = ['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'WKST', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'BYYEARDAY', 'BYSETPOS'];
const partsOf = (rule: string): Parts => Object.fromEntries(rule.replace(/^RRULE:/i, '').toUpperCase().split(';').flatMap((x) => { const i = x.indexOf('='); return i > 0 ? [[x.slice(0, i).trim(), x.slice(i + 1).trim()]] : []; }));
const nums = (s: string | undefined) => s ? s.split(',').map(Number) : null;
const byDay = (s: string | undefined) => s ? s.split(',').map((x) => { const m = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(x); return m ? { n: Number(m[1] ?? 0), day: DAYS.indexOf(m[2]!) + 1 } : null; }) : null;
const monthLength = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

interface Rule { freq: keyof typeof FREQ; every: number; count: number; until: number; wkst: number; days: { n: number; day: number }[] | null; monthDays: number[] | null; months: number[] | null; yearDays: number[] | null; pos: number[] | null }
/** `start` is DTSTART's wall; `until` in the answer is a wall too. Null for a rule this can't read, which is then shown once. */
function read(rule: string, start: number, zone: string | null): Rule | null {
  if (rule.length > 500) return null; const p = partsOf(rule), timeOfDay = new Date(start);
  // (Some calendars spell out what the start already says)
  if (p.BYHOUR === String(timeOfDay.getUTCHours())) delete p.BYHOUR; if (p.BYMINUTE === String(timeOfDay.getUTCMinutes())) delete p.BYMINUTE; if (p.BYSECOND === String(timeOfDay.getUTCSeconds())) delete p.BYSECOND;
  if (!p.FREQ || !(p.FREQ in FREQ) || Object.keys(p).some((k) => !KNOWN.includes(k) && !k.startsWith('X-'))) return null;
  const every = Number(p.INTERVAL ?? 1), count = p.COUNT === undefined ? Infinity : Number(p.COUNT), days = byDay(p.BYDAY), lists = [p.BYMONTHDAY, p.BYMONTH, p.BYYEARDAY, p.BYSETPOS].map(nums);
  if (!Number.isInteger(every) || every < 1 || !(count >= 1) || days?.some((d) => !d) || lists.some((l) => l?.some((n) => !Number.isInteger(n) || n === 0))) return null;
  let until = Infinity;
  if (p.UNTIL) {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(p.UNTIL); if (!m) return null;
    const day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    until = m[4] === undefined ? day + DAY - 1 : day + Number(m[4]) * 36e5 + Number(m[5]) * 6e4 + Number(m[6]) * 1e3; if (m[7] && zone) until = wallAt(zone, until);
  }
  return { freq: p.FREQ as Rule['freq'], every, count, until, wkst: Math.max(1, DAYS.indexOf(p.WKST ?? 'MO') + 1), days: days as Rule['days'], monthDays: lists[0]!, months: lists[1]!, yearDays: lists[2]!, pos: lists[3]! };
}
/** The contract's Repeat, if it means exactly the same; otherwise null. */
export function fits(rule: string, start: number, zone: string | null): Repeat | null {
  const r = read(rule, start, zone); if (!r || r.every > 99 || r.yearDays || r.days?.some((d) => d.n)) return null;
  const at = new Date(start), date = at.getUTCDate(), last = monthLength(at.getUTCFullYear(), at.getUTCMonth()), today = weekday(start);
  let every: Repeat['every'] = FREQ[r.freq], on: number[] | undefined, day: number | undefined;
  // "the 31st, or the month's last day": how a short month is asked for politely
  const asLast = r.monthDays?.length === 1 && r.monthDays[0] === -1 && !r.pos ? 31 : r.pos?.length === 1 && r.pos[0] === -1 && r.monthDays && r.monthDays.length > 1 && [...r.monthDays].sort((a, b) => a - b).every((d, i) => d === 28 + i) ? 27 + r.monthDays.length : 0;
  if (r.freq === 'DAILY' && !r.monthDays && !r.months && !r.pos) { if (r.days) { if (r.every !== 1) return null; every = 'week'; on = r.days.map((d) => d.day); } }
  else if (r.freq === 'WEEKLY' && !r.monthDays && !r.months && !r.pos) { on = r.days?.map((d) => d.day) ?? [today]; if (r.every > 1 && r.wkst !== 1 && (on.length > 1 || on[0] !== today)) return null; }
  else if (r.freq === 'MONTHLY' && !r.days && !r.months && (asLast || (!r.pos && (!r.monthDays || (r.monthDays.length === 1 && r.monthDays[0] === date))))) { if (asLast) { if (date !== Math.min(asLast, last)) return null; day = asLast; } }
  else if (r.freq === 'YEARLY' && !r.days && (!r.months || (r.months.length === 1 && r.months[0] === at.getUTCMonth() + 1)) && (!r.monthDays || r.months) && (asLast || (!r.pos && (!r.monthDays || (r.monthDays.length === 1 && r.monthDays[0] === date))))) { if (asLast) { if (date !== Math.min(asLast, last)) return null; day = asLast; } }
  else return null;
  // (a start that isn't one of its own days is an extra one, which Repeat has no way to say)
  if (on && !on.includes(today)) return null;
  if (r.count !== Infinity && r.count > 999) return null;
  const until = r.until === Infinity ? undefined : dayOf(r.until - (start - wallOf(dayOf(start))));
  if (until && until < dayOf(start)) return { every: 'day', interval: 1, count: 1 };
  return { every, interval: r.every, ...(on && !(on.length === 1 && on[0] === today) ? { on: [...new Set(on)].sort((a, b) => a - b) } : {}), ...(until ? { until } : {}), ...(r.count !== Infinity ? { count: r.count } : {}), ...(day ? { day } : {}) };
}
const inMonth = (y: number, m: number, r: Rule, date: number): number[] => {
  const length = monthLength(y, m), first = Date.UTC(y, m, 1), out = new Set<number>();
  const dated = r.monthDays?.map((d) => d < 0 ? length + d + 1 : d).filter((d) => d >= 1 && d <= length);
  if (r.days) for (const { n, day } of r.days) {
    const to = 1 + (day - weekday(first) + 7) % 7, all: number[] = []; for (let d = to; d <= length; d += 7) all.push(d);
    for (const d of n === 0 ? all : [all[n > 0 ? n - 1 : all.length + n]]) if (d !== undefined && (!dated || dated.includes(d))) out.add(d);
  } else for (const d of dated ?? (date <= length ? [date] : [])) out.add(d);
  return [...out].map((d) => first + (d - 1) * DAY);
};
/** The days of one turn of the rule: this month's, this week's. */
function turn(r: Rule, start: number, k: number): { days: number[]; from: number } {
  const s = new Date(start), y = s.getUTCFullYear(), m = s.getUTCMonth(), date = s.getUTCDate(), step = k * r.every;
  let days: number[], from: number;
  if (r.freq === 'YEARLY') {
    const year = y + step; from = Date.UTC(year, 0, 1);
    if (r.yearDays) { const length = (Date.UTC(year + 1, 0, 1) - from) / DAY; days = r.yearDays.map((d) => from + ((d < 0 ? length + d + 1 : d) - 1) * DAY).filter((d) => new Date(d).getUTCFullYear() === year); }
    else if (r.days && !r.months && !r.monthDays) {
      const length = (Date.UTC(year + 1, 0, 1) - from) / DAY; days = [];
      for (const { n, day } of r.days) { const all: number[] = []; for (let d = (day - weekday(from) + 7) % 7; d < length; d += 7) all.push(from + d * DAY); if (n === 0) days.push(...all); else { const one = all[n > 0 ? n - 1 : all.length + n]; if (one !== undefined) days.push(one); } }
    } else days = (r.months?.map((x) => x - 1) ?? (r.monthDays ? [...Array(12).keys()] : [m])).flatMap((x) => inMonth(year, x, r, date));
  } else if (r.freq === 'MONTHLY') {
    from = Date.UTC(y, m + step, 1); const at = new Date(from); days = r.months && !r.months.includes(at.getUTCMonth() + 1) ? [] : inMonth(at.getUTCFullYear(), at.getUTCMonth(), r, date);
  } else {
    const midnight = wallOf(dayOf(start));
    if (r.freq === 'WEEKLY') { from = midnight - (weekday(start) - r.wkst + 7) % 7 * DAY + step * 7 * DAY; days = (r.days?.map((d) => d.day) ?? [weekday(start)]).map((d) => from + (d - r.wkst + 7) % 7 * DAY); }
    else { from = midnight + step * DAY; const at = new Date(from), length = monthLength(at.getUTCFullYear(), at.getUTCMonth()); days = (!r.days || r.days.some((d) => d.day === weekday(from))) && (!r.monthDays || r.monthDays.some((d) => (d < 0 ? length + d + 1 : d) === at.getUTCDate())) ? [from] : []; }
    if (r.months) days = days.filter((d) => r.months!.includes(new Date(d).getUTCMonth() + 1));
  }
  days = [...new Set(days)].sort((a, b) => a - b);
  if (r.pos) days = days.length ? [...new Set(r.pos.map((n) => days[n > 0 ? n - 1 : days.length + n]))].filter((d): d is number => d !== undefined).sort((a, b) => a - b) : [];
  return { days, from };
}
/** Every start between two walls, as walls. A rule this can't read happens once, at its start. */
export function expand(rule: string, start: number, zone: string | null, from: number, to: number, work: Work = enough()): number[] {
  const r = read(rule, start, zone), out: number[] = []; if (!r) return start >= from && start < to ? [start] : [];
  const clock = start - wallOf(dayOf(start)), length = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[r.freq] * r.every, by = r.days?.length ?? 0, lists = Math.ceil(((r.monthDays?.length ?? 0) + (r.pos?.length ?? 0) + (r.yearDays?.length ?? 0)) / 4), months = r.months?.length ?? 0;
  // (what each turn costs is what it goes through: a rule can list hundreds of days in every month there is)
  const each = { DAILY: 1 + Math.ceil(by / 7) + lists, WEEKLY: 1 + by + lists, MONTHLY: 2 + by + lists, YEARLY: (months || 12) * (1 + by + lists) }[r.freq];
  let n = 0; const give = (w: number) => { if (w > r.until || w >= to || n >= r.count) return false; n++; if (w >= from) out.push(w); return true; };
  if (!give(start)) return out;
  // (one that's counted is counted from its start; any other can begin near the window. A rule that never comes true stops at its twenty thousandth try)
  for (let k = r.count === Infinity ? Math.max(0, Math.floor((from - start) / DAY / length) - 1) : 0, tries = 0; tries < 20000 && out.length < 5000; k++, tries++) {
    if ((work.left -= each) < 0) throw tooMuch();
    const { days, from: begins } = turn(r, start, k); if (begins > to || begins > r.until) break;
    for (const d of days) if (d + clock > start && !give(d + clock)) return out;
  }
  return out;
}
/** The other way: what InFlite keeps, as an RRULE. */
export function ruleOf(r: Repeat, first: string, zone: string | null, allDay: boolean): string {
  const date = Number(first.slice(8)), month = Number(first.slice(5, 7)), meant = r.day ?? date, out = [`FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[r.every]}`];
  if (r.interval > 1) out.push(`INTERVAL=${r.interval}`);
  if (r.every === 'week' && r.on?.length) out.push(`BYDAY=${r.on.map((d) => DAYS[d - 1]).join(',')}`);
  if (r.every === 'year' && meant > 28 && month === 2) out.push('BYMONTH=2');
  if (meant > 28 && (r.every === 'month' || (r.every === 'year' && month === 2))) out.push(`BYMONTHDAY=${[28, 29, 30, 31].filter((d) => d <= Math.min(meant, r.every === 'year' ? 29 : 31)).join(',')}`, 'BYSETPOS=-1');
  if (r.count) out.push(`COUNT=${r.count}`);
  else if (r.until) out.push(`UNTIL=${allDay ? r.until.replaceAll('-', '') : new Date(instantAt(zone ?? 'UTC', wallOf(addDays(r.until, 1)) - 1000)).toISOString().replace(/[-:]|\.\d+/g, '')}`);
  return out.join(';');
}
