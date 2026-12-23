// How a day compares with other years: thirty of them, day by day, from one consistent record. Pure: more.ts asks for them
// and keeps them.
import type { AnswerOf } from '@inflite/contract';
import { dateName } from '../views/say.ts';
import { DAY, addDays, dayAt, timeAt, wallOf } from '../views/when.ts';
import type { Forecast } from './forecast.ts';
import { warmth, type Reads } from './units.ts';

type Normal = NonNullable<AnswerOf<'weather.more'>['normal']>;
/** Each day's high, low and rain from `start`, in tenths of a degree and of a mm, as whole numbers: a fifth of what's sent. Null where it isn't known. */
export interface Record30 { start: string; high: (number | null)[]; low: (number | null)[]; rain: (number | null)[] }
interface Best { temp: number; year: number }
const YEARS = 30, EITHER = 7;
/** The last whole year there is a record of. It runs about a week behind, so a new year's first days still go by the one before. */
export const lastYear = (now: number) => new Date(now - 10 * DAY).getUTCFullYear() - 1;
export const spanOf = (upto: number) => ({ start: `${upto - YEARS + 1}-01-01`, end: `${upto}-12-31` });
/** What the archive sends, squeezed. Each day goes by its date, so one that's missing doesn't move the rest. */
export function squeeze(j: Record<string, unknown>, start: string, end: string): Record30 | null {
  const d = j.daily as Record<string, unknown> | undefined, days = Array.isArray(d?.time) ? d.time as unknown[] : [], from = wallOf(start), n = (wallOf(end) - from) / DAY + 1;
  const column = (k: string) => { const out: (number | null)[] = Array(n).fill(null), v = d?.[k]; if (Array.isArray(v)) days.forEach((day, i) => { const at = typeof day === 'string' ? (wallOf(day) - from) / DAY : -1, x = v[i] as unknown; if (Number.isInteger(at) && at >= 0 && at < n && typeof x === 'number' && Number.isFinite(x)) out[at] = Math.round(x * 10); }); return out; };
  const all = { start, high: column('temperature_2m_max'), low: column('temperature_2m_min'), rain: column('precipitation_sum') };
  // (with a third of it missing, what's usual can't be told from what happens to be there)
  return [all.high, all.low, all.rain].every((c) => c.filter((x) => x !== null).length >= n * 2 / 3) ? all : null;
}
const part = (sorted: number[], q: number) => { const i = (sorted.length - 1) * q, a = Math.floor(i); return sorted[a]! + (sorted[Math.ceil(i)]! - sorted[a]!) * (i - a); }, tenth = (n: number) => Math.round(n * 10) / 10;
/** What's usual about a date, from a week either side of it in every year; and the most and the least on the date itself. */
export function usualOn(r: Record30, day: string): Pick<Normal, 'usual' | 'wet' | 'record' | 'from' | 'to'> | null {
  const first = Number(r.start.slice(0, 4)), from = wallOf(r.start), to = first + Math.round(r.high.length / 365.25) - 1, md = day.slice(5), highs: number[] = []; let known = 0, wet = 0, high: Best | null = null, low: Best | null = null;
  for (let year = first; year <= to; year++) {
    // (29 February, in a year without one, is about 1 March, and has no record of its own)
    const [m, d] = md.split('-').map(Number) as [number, number], mid = Math.round((Date.UTC(year, m - 1, d) - from) / DAY), its = addDays(`${year}-01-01`, Math.round((Date.UTC(year, m - 1, d) - Date.UTC(year, 0, 1)) / DAY)).slice(5) === md;
    for (let i = mid - EITHER; i <= mid + EITHER; i++) { const h = r.high[i], mm = r.rain[i]; if (typeof h === 'number') highs.push(h / 10); if (typeof mm === 'number') { known++; if (mm >= 10) wet++; } }
    const h = r.high[mid], l = r.low[mid]; if (!its) continue; if (typeof h === 'number' && (!high || h / 10 > high.temp)) high = { temp: h / 10, year }; if (typeof l === 'number' && (!low || l / 10 < low.temp)) low = { temp: l / 10, year };
  }
  if (highs.length < YEARS * 5 || !known) return null; highs.sort((a, b) => a - b);
  return { usual: { low: tenth(part(highs, .1)), mid: tenth(part(highs, .5)), high: tenth(part(highs, .9)) }, wet: Math.round(wet / known * 100) / 100, ...(high && low ? { record: { high, low } } : {}), from: first, to };
}
/** How warm a day is for the time of year: today's, or from five in the afternoon tomorrow's. */
export function compared(r: Record30, f: Pick<Forecast, 'days' | 'zone'>, now: number, o: Reads): Normal | null {
  const today = dayAt(f.zone, now), late = timeAt(f.zone, now) >= '17:00', date = late ? addDays(today, 1) : today, d = f.days.find((x) => x.date === date), u = d && usualOn(r, date); if (!d || !u) return null;
  return { date, say: say(d, u, late, o), high: d.high, low: d.low, ...u };
}
function say(d: { date: string; high: number; low: number }, u: Pick<Normal, 'usual' | 'record' | 'from'>, late: boolean, o: Reads): string {
  const on = dateName(d.date, d.date), { high, low } = u.record ?? {};
  // (within half a degree of a record, by the words' own rounding: what reads the same is said to be the same)
  const beside = (t: number, r: Best | undefined, cold: boolean) => {
    const past = r ? tenth(cold ? r.temp - t : t - r.temp) : -Infinity; if (!r || past < -.5) return null; const it = warmth(t, o), was = warmth(r.temp, o), of = `the ${cold ? 'coldest' : 'warmest'} ${on} since ${u.from}`, day = `${late ? 'Tomorrow’s ' : cold ? 'A ' : ''}${cold ? 'low of ' : ''}${it}`;
    return it === was ? `${day} would match ${of}, in ${r.year}.` : past > 0 ? `${late ? 'Tomorrow' : 'It'} could be ${of}: ${cold ? 'down to ' : ''}${it}, against ${was} in ${r.year}.` : `${day} is close to a record: ${of} was ${was}, in ${r.year}.`;
  }, record = beside(d.high, high, false) ?? beside(d.low, low, true); if (record) return record;
  const by = tenth(d.high - u.usual.mid), n = Number(d.date.slice(8)), season = `${n <= 10 ? 'early ' : n <= 20 ? 'mid-' : 'late '}${on.split(' ')[1]}`;
  if (Math.abs(by) < 1.5) return `${late ? 'Tomorrow’s about' : 'About'} normal for ${season}.`;
  return `${late ? 'Tomorrow’s ' : ''}${by > 0 ? late ? 'warmer' : 'Warmer' : late ? 'colder' : 'Colder'} than usual: ${warmth(d.high, o)} against ${warmth(u.usual.mid, o)} for this time of year.`;
}
