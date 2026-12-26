// The words screens show for dates, lengths of time, distances and money. Plain text, always: nothing here is markup.
import type { UnitsKept } from '@inflite/contract';
import { addDays, daysFrom, weekday } from './when.ts';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const weekdayName = (day: string) => DAYS[weekday(day) - 1]!;
/** "21 December", with the year when it isn't this one. */
export const dateName = (day: string, today: string) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}${day.slice(0, 4) === today.slice(0, 4) || Math.abs(daysFrom(today, day)) < 180 ? '' : ` ${day.slice(0, 4)}`}`;
/** As someone would say it today: "tomorrow", "Thursday", "28 December". */
export function dayName(day: string, today: string) {
  const n = daysFrom(today, day);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n < 7 ? weekdayName(day) : dateName(day, today);
}
export const monthName = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1]!;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
/** "75 min", "3 hours", "2 h 30 min" */
export function lengthOf(minutes: number) {
  const m = Math.round(minutes), h = Math.floor(m / 60), over = m % 60;
  return m === 60 ? '1 hour' : m < 120 && over || m === 0 ? `${m} min` : !over ? count(h, 'hour') : `${h} h ${over} min`;
}
type Far = Pick<UnitsKept, 'distance'> | null;
/** "48 km", "9.5 km", or "30 miles" for someone who reads those. (The app says it the same way: app/src/parts/words.ts) */
export function distanceOf(metres: number, o?: Far) {
  const mi = o?.distance === 'mi', n = metres / (mi ? 1609.344 : 1000), s = n < 9.95 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n).toLocaleString('en-GB'); return `${s} ${mi ? s === '1' ? 'mile' : 'miles' : 'km'}`;
}
/** "610 m", or "2,001 ft" with miles. */
export const heightOf = (metres: number, o?: Far) => o?.distance === 'mi' ? `${Math.round(metres / .3048).toLocaleString('en-GB')} ft` : `${Math.round(metres).toLocaleString('en-GB')} m`;
export const deg = (c: number) => { const n = Math.round(c); return `${n < 0 ? '−' : ''}${Math.abs(n)}°`; };
/** "£42.10", "£12", always without a sign: the words around it say which way it went. */
export function money(minor: number, currency: string) {
  try {
    const digits = new Intl.NumberFormat('en-GB', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2, v = Math.abs(minor) / 10 ** digits;
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(v) ? 0 : digits, maximumFractionDigits: digits }).format(v);
  } catch { return `${(Math.abs(minor) / 100).toFixed(2)} ${currency.slice(0, 3)}`; }
}
export const possessive = (name: string) => `${name}’s`;
export const listOf = (all: string[], and = 'and') => all.length < 2 ? all[0] ?? '' : `${all.slice(0, -1).join(', ')} ${and} ${all[all.length - 1]}`;
/** A line cut at a word, never in the middle of a character. */
export function clip(s: string, max: number) { const all = [...s.replace(/\s+/g, ' ').trim()]; if (all.length <= max) return all.join(''); const cut = all.slice(0, max - 1).join(''), at = cut.lastIndexOf(' '); return `${(at > max * .6 ? cut.slice(0, at) : cut).replace(/[\s,.;:]+$/, '')}…`; }
/** One sentence, ended. */
export const sentence = (s: string) => { const t = s.trim(); return t && !/[.!?…”]$/.test(t) ? `${t}.` : t; };
/** The first line of someone's own note, for under a title. */
export const firstLine = (s: string | undefined, max = 120) => clip((s ?? '').split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '', max);
/** "Sunday at 08:00 or 09:00", "Sunday at 08:00 or Monday at 19:00" */
export function timesOf(all: { day: string; time: string }[], today: string) {
  const days = [...new Set(all.map((x) => x.day))];
  return listOf(days.map((d) => `${dayName(d, today)} at ${listOf(all.filter((x) => x.day === d).map((x) => x.time), 'or')}`), 'or');
}
export const dayAfter = (day: string) => addDays(day, 1);
