// Times in words, as the page, the feed and the owner's sheets say them. Every time is London's, as every day here is, whoever's reading.
import { DAY, MIN } from './env.ts';
import { dayFrom, dayOf } from './days.ts';

const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), on = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o });
const DATE = on({ day: 'numeric', month: 'long' }), WEEKDAY = on({ weekday: 'long' }), SHORT = on({ weekday: 'short' }), MONTH = on({ month: 'long' }), at = (day: string) => Date.parse(day);
/** 14:05 */
export const timeAt = (t: number) => CLOCK.format(t);
/** "4 November", and its year once it isn't this one's and could be mistaken */
export const dateName = (day: string, today: string) => `${DATE.format(at(day))}${day.slice(0, 4) !== today.slice(0, 4) && Math.abs(at(today) - at(day)) > 300 * DAY ? ` ${day.slice(0, 4)}` : ''}`;
/** "Sunday 14 March" */
export const wholeDay = (day: string, today: string) => `${WEEKDAY.format(at(day))} ${dateName(day, today)}`;
/** "Sun 14 March", where there's little room */
export const shortDay = (day: string, today: string) => `${SHORT.format(at(day))} ${dateName(day, today)}`;
/** November, of a day or of 2027-11 */
export const monthName = (month: string) => MONTH.format(at(`${month.slice(0, 7)}-01`));
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
/** Three, at the start of a sentence; 12 */
export const numbered = (n: number) => NUMBERS[n] ?? String(n);
/** "Chat, Mail and Strava" */
export const listed = (all: readonly string[]) => all.length < 2 ? all[0] ?? '' : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`;
/** "14 minutes", "1 hour 5 minutes", "2 days 3 hours". Never none at all. */
export function lasted(ms: number): string {
  const m = Math.max(1, Math.round(ms / MIN)), h = Math.floor(m / 60), d = Math.floor(h / 24), two = (a: string, n: number, b: string) => n ? `${a} ${count(n, b)}` : a;
  return m < 60 ? count(m, 'minute') : h < 24 ? two(count(h, 'hour'), m % 60, 'minute') : two(count(d, 'day'), h % 24, 'hour');
}
/** "just now", "a minute ago", "4 minutes ago", "2 hours ago", "at 14:05 on 4 November" */
export function ago(t: number, now: number): string {
  const m = Math.floor((now - t) / MIN); if (m < 1) return 'just now'; if (m < 60) return m === 1 ? 'a minute ago' : `${m} minutes ago`;
  const h = Math.floor(m / 60); return h < 12 ? h === 1 ? 'an hour ago' : `${h} hours ago` : `at ${whenAt(t, now)}`;
}
/** "14:05", "14:05 yesterday", "14:05 on 4 November": after "at", "since" or "until" */
export function whenAt(t: number, now: number): string { const day = dayOf(t), today = dayOf(now); return `${timeAt(t)}${day === today ? '' : day === dayFrom(today, -1) ? ' yesterday' : day === dayFrom(today, 1) ? ' tomorrow' : ` on ${dateName(day, today)}`}`; }
/** Something that's over: "14:02 to 14:16", "23:50 to 00:20 the next day" */
export function between(from: number, to: number, now: number): string { const a = dayOf(from), b = dayOf(to); return `${timeAt(from)} to ${timeAt(to)}${a === b ? '' : b === dayFrom(a, 1) ? ' the next day' : ` on ${dateName(b, dayOf(now))}`}`; }
/** Something that's to come, or on now: "Tonight, 22:00 to 22:30", "Tomorrow, 09:00 to 10:00", "Sunday 14 March, 09:00 to 10:00" */
export function planned(from: number, to: number, now: number): string {
  const day = dayOf(from), today = dayOf(now), name = day === today ? timeAt(from) >= '18:00' ? 'Tonight' : 'Today' : day === dayFrom(today, 1) ? 'Tomorrow' : day === dayFrom(today, -1) ? 'Yesterday' : wholeDay(day, today); return `${name}, ${between(from, to, now)}`;
}
/** "420 ms", "1.2 s": how long an answer took, never broken in two at the end of a line */
export const took = (ms: number) => ms < 1000 ? `${Math.round(ms)}\u00a0ms` : `${Number((ms / 1000).toFixed(ms < 9950 ? 1 : 0))}\u00a0s`;
/** What each kind of update is called. 'spotted' is the clock's own first word. */
export const STAGES = { spotted: 'Spotted', looking: 'Looking into it', found: 'Found it', update: 'Update', watching: 'Watching it', over: 'It’s over' } as const;
/** An update as the page shows it, and as its writer sees it first. */
export const updateSaid = (u: { at: number; kind: keyof typeof STAGES; words: string }, now: number) => ({ stage: STAGES[u.kind], at: whenAt(u.at, now), dateTime: new Date(u.at).toISOString(), words: u.words });
