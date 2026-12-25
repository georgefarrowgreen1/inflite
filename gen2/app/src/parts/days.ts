// How days are laid out: which to ask for, where now falls in one, what's worth saying about a week or a month. Pure.
import type { AnswerOf, Item } from '@inflite/contract';
import type { Moment } from './kinds.ts';
import { asks, comes, nameIn } from './shows.ts';
import { addDays, count, dayName, dateName, daysFrom, inTemp, listOf, monthName, timeAt, weekday, weekdayName, within } from './words.ts';

export type View = AnswerOf<'day.get'>['days'][number];
type Hour = NonNullable<View['weather']>['hours'][number];
/** Asked for from Monday to Monday, so that the same answer does for every day of a week, tomorrow and offline among them. `first` and `last` are the days of it that show. */
export interface Span { from: string; to: string; first: string; last: string }
export const mondayOf = (day: string) => addDays(day, 1 - weekday(day));
const span = (from: string, days: number): Span => ({ from, to: addDays(from, days), first: from, last: addDays(from, days - 1) });
/** The days from `focus` on: this week and next, then four weeks at a time. */
export function ahead(focus: string, more: number): Span[] { const week = mondayOf(focus); return [{ ...span(week, 7), first: focus }, span(addDays(week, 7), 7), ...Array.from({ length: more }, (_, i) => span(addDays(week, 14 + i * 28), 28))]; }
/** The days before it, a week at a time, oldest first. The first is what's left of its own week, unless it's a Monday. */
export function behind(focus: string, more: number): Span[] {
  const week = mondayOf(focus), own = focus > week ? [{ ...span(week, 7), last: addDays(focus, -1) }] : [];
  return [...own, ...Array.from({ length: more }, (_, i) => span(addDays(week, -7 * (i + 1)), 7))].slice(0, more).reverse();
}

/** Days with nothing on them, one after another, are said once. */
export type Run = { day: View } | { from: string; to: string };
export function runsOf(days: View[], s: Pick<Span, 'first' | 'last'>, keep?: string): Run[] {
  const out: Run[] = [];
  for (const d of days) { if (d.date < s.first || d.date > s.last) continue; const last = out.at(-1); if (d.moments.length || d.date === keep) out.push({ day: d }); else if (last && 'to' in last) last.to = d.date; else out.push({ from: d.date, to: d.date }); }
  return out;
}
/** "Tomorrow", "Saturday 26 December", "Tuesday 22 to Friday 25 December" */
export function runName(from: string, to: string, today: string): string {
  if (from === to) return dayName(from, today); const n = daysFrom(today, from), start = n >= -1 && n <= 1 ? dayName(from, today) : from.slice(0, 7) === to.slice(0, 7) ? `${weekdayName(from)} ${Number(from.slice(8))}` : `${weekdayName(from)} ${dateName(from, today)}`;
  return daysFrom(from, to) === 1 ? `${start} and ${within(dayName(to, today))}` : `${start} to ${within(dayName(to, today))}`;
}

/** What's written where a line's time would be. One that began on an earlier day has no time of its own here, and it isn't "All day": it may be over by one in the morning. */
export const slotName = (m: Pick<Moment, 'slot' | 'at'>) => m.slot === 'to-do' ? 'To do' : m.at ? 'Goes on' : 'All day';
const gone = (m: Pick<Moment, 'slot' | 'at' | 'until'>, now: number) => m.slot === 'timed' && !!m.at && Date.parse(m.until ?? m.at) <= now;
/** Whether a line is behind us. The time moves on while a day is on the screen, so it isn't left to when it was fetched. A to-do is only behind us once
 *  it's done, however late it is: core says so too, the next time it's asked. */
export const over = (m: Pick<Moment, 'type' | 'past' | 'slot' | 'at' | 'until'>, now: number) => m.past || (m.type !== 'task' && gone(m, now));
/** Where the mark for now goes among today's lines: after the last thing that's over, and before what's on. */
export function nowAt(all: Moment[], now: number): number { const last = all.findLastIndex((m) => m.slot === 'timed' && over(m, now)); return last >= 0 ? last + 1 : all.findIndex((m) => m.slot !== 'all-day') < 0 ? all.length : all.findIndex((m) => m.slot !== 'all-day'); }
/** How far into a stretch there's nothing on (none, if its first day has something), and whether it ends with nothing on. A stretch with no days left in it has neither. */
export interface Free { to?: string; end: boolean }
export function freeOf(days: View[], s: Pick<Span, 'first' | 'last'>): Free {
  const all = days.filter((d) => d.date >= s.first && d.date <= s.last); let to: string | undefined; for (const d of all) { if (d.moments.length) break; to = d.date; }
  return { to, end: !!all.length && !all.at(-1)!.moments.length };
}
/** "21 to 27 December", or "28 December to 3 January 2027" */
export const weekName = (from: string, today: string) => { const to = addDays(from, 6); return `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : dateName(from, today)} to ${dateName(to, today)}`; };
/** Today's lines either side of now. What's still to do, or still on, is never behind us, whatever the time. */
export function halves(all: Moment[], now: number): [Moment[], Moment[]] { const at = nowAt(all, now), was = all.slice(0, at), left = was.filter((m) => m.slot === 'to-do' ? !m.past : m.slot === 'timed' && !over(m, now)); return [was.filter((m) => !left.includes(m)), [...left, ...all.slice(at)]]; }
/** How many of a day's to-dos show before the rest are asked for. (One more is shown: a button for it would take the same room) */
const FEW = 5;
export const fewOf = (n: number) => n > FEW + 1 ? FEW : n;
/** Still to do, with no time of its own, so it's in the day's list of those and not a line of the day. */
export const isToDo = (m: Pick<Moment, 'slot' | 'past'>) => m.slot === 'to-do' && !m.past;
/** What's late comes first, then what has a day (a bill, a vote, what's due), so that none of it is among those left out. By core's own words: a line doesn't carry its date. */
const pressing = (m: Pick<Moment, 'type' | 'detail'>) => /\bWas due\b/.test(m.detail ?? '') ? 0 : m.type !== 'task' || /\bDue\b/.test(m.detail ?? '') ? 1 : 2;
/** A day's lines, and then all of its to-dos together: they're for no time of it, so a card among its hours would look as if it were. */
export function gathered(all: Moment[]): (Moment | Moment[])[] { const todo = all.filter(isToDo).sort((a, b) => pressing(a) - pressing(b)); return [...all.filter((m) => !isToDo(m)), ...todo.length ? [todo] : []]; }
/** Today, apart: what's over; what it has at no time of it; what's on now, with what's about to be; what's to be dealt with today; what has a time later than that; and what there is to do that isn't for today
 *  more than for any other day. What needs somebody (`needs`) is what's late, due or to be answered, and what they've to do that has begun is `on` until it's done. None of those is ever in a fold. */
export interface Apart { early: Moment[]; also: Moment[]; on: Moment[]; needs: Moment[]; later: Moment[]; any: Moment[] }
/** What starts within the hour is about to be: a few of them at most, as what's to be dealt with is under them, and the rest come first in what's later. */
const HOUR = 60 * 60e3, ABOUT = 4;
export function apart(all: Moment[], now: number, today: string): Apart {
  const ended = (m: Moment) => over(m, now) || (m.slot === 'all-day' && !!m.at && !!m.until && Date.parse(m.until) <= now), left = all.filter((m) => !ended(m)), rank = (m: Moment) => m.due ? m.due < today ? 0 : m.due === today ? 1 : 1.5 : asks(m) ? 1 : pressing(m), begun = (m: Moment) => m.slot === 'all-day' ? !!m.at : m.slot === 'timed' && !!m.at && Date.parse(m.at) <= now;
  const todo = left.filter((m) => (m.slot === 'to-do' && !comes(m, today)) || (m.slot === 'all-day' && asks(m))), needs = todo.filter((m) => rank(m) < 2).sort((a, b) => rank(a) - rank(b)), timed = left.filter((m) => m.slot === 'timed' || (m.slot === 'all-day' && m.at)), on = timed.filter(begun), later = timed.filter((m) => !begun(m));
  // (with nothing within the hour, it's only what's next. With nothing to deal with, there's no reason to part any of them)
  if (needs.length) { const about = later.filter((m) => Date.parse(m.at!) <= now + HOUR).length; on.push(...later.splice(0, about ? Math.min(about, ABOUT) : 1)); }
  return { early: all.filter(ended), also: left.filter((m) => !todo.includes(m) && !timed.includes(m)), on, needs, later, any: todo.filter((m) => rank(m) >= 2) };
}
/** How many of a day's to-dos show: all that need them, and if that's hardly any, one or two that could be done any day. */
export const someOf = (needs: number, any: number) => { const n = Math.max(needs, Math.min(3, needs + any)); return needs + any - n === 1 ? n + 1 : n; };
/** A day that's still to come, in a line: what has a time first, as that's what it's planned round. "09:00 Long ride, 15:30 Call Nan and 2 more". Times that are being voted on are one thing: "08:00 or 09:00 Sunday ride". */
export function aheadSaid(d: View): string {
  const votes = new Map<string, string[]>(), all: string[] = [], of = (m: Moment) => m.type === 'event' && m.slot === 'timed' && m.item && m.id.includes('#') ? m.item : null;
  for (const m of d.moments) { const v = of(m); if (v) votes.set(v, [...votes.get(v) ?? [], timeAt(d.zone, m.at!)]); }
  for (const m of [...d.moments.filter((m) => m.slot === 'timed'), ...d.moments.filter((m) => m.slot !== 'timed')]) { const v = of(m); if (!v) all.push(`${timeOf(m, d.zone)}${nameIn(m)}`); else if (votes.has(v)) { all.push(`${listOf(votes.get(v)!, 'or')} ${m.title.replace(/\?$/, '')}`); votes.delete(v); } }
  const few = all.length > 3 ? 2 : all.length; return listOf([...all.slice(0, few), ...(all.length > few ? [`${all.length - few} more`] : [])]);
}
/** Whether a day that's still to come is open before anybody's touched it: when something on it waits for their answer, or it has what's next. */
export const opensItself = (d: View, next?: string) => d.moments.some((m) => asks(m) || m.id === next);
/** What a line's own buttons are: everything, for `next`, the one that's on now or next. Any other is opened for what can be done with it, but a to-do
 *  with a time keeps Done, late or not. */
export const buttonsOf = (m: Pick<Moment, 'id' | 'type' | 'actions'>, next?: string): Moment['actions'] => m.id === next ? m.actions : m.type === 'task' ? m.actions.filter((a) => a.kind === 'done') : [];
/** What ticking a to-do does. Nothing, for one that only leads somewhere: a vote, or what's been suggested and isn't theirs yet. */
export const tickOf = (m: Pick<Moment, 'actions'>) => m.actions.find((a) => a.kind === 'done' || a.kind === 'pay');
/** Whether this device has ticked it already. One that repeats keeps its line until core says which day it's on next, which with no connection is a while. */
export function tickedHere(a: Moment['actions'][number], held: Item | null | undefined): boolean {
  const to = (a.body as { data?: Record<string, unknown> } | undefined)?.data, is = held?.data as Record<string, unknown> | undefined; if (!to || !is) return false; return a.kind === 'done' ? !!is.done : to.due ? is.due === to.due : !!to.paid && is.paid === to.paid;
}
/** What's on now, or else next, from the day someone's looking at: something with a time that day or the next, or else whatever
 *  comes first. A day that isn't today begins with its first. `counts`: the lines that could be it. */
export function nextOf(days: View[], focus: string, today: string, now: number, counts: (m: Moment) => boolean): Moment | undefined {
  const from = days.filter((d) => d.date >= focus).map((d) => ({ date: d.date, all: d.moments.filter((m) => counts(m) && (focus !== today || !over(m, now))) })), timed = (m: Moment) => m.slot === 'timed' && (focus !== today || !gone(m, now)), own = from.find((d) => d.date === focus)?.all ?? [];
  return own.find(timed) ?? (focus === today ? from.find((d) => d.date === addDays(focus, 1))?.all.find(timed) : undefined) ?? own[0] ?? from.flatMap((d) => d.all)[0];
}
/** Six hours that say how a day will be, as warm as they read it: every other one from now, or from morning to night on any other day. */
export function strip(hours: Hour[], now: number, today: boolean): { time: string; temp: number; rain: boolean; label: string }[] {
  const some = hours.filter((h) => { const n = Number(h.time.slice(0, 2)); return today ? n % 2 === 0 && Date.parse(h.at) + 2 * 36e5 > now : n >= 7 && n % 3 === 1; });
  return some.slice(0, 6).map((h) => ({ time: h.time.slice(0, 2), temp: inTemp(h.temp), rain: h.rain, label: h.label.toLowerCase() }));
}

/* ---- a week or a month at a glance ---- */
const timeOf = (m: Moment, zone: string) => m.slot === 'timed' && m.at ? `${timeAt(zone, m.at)} ` : '';
/** "09:00 Long ride, 15:30 Call Nan and 2 more" */
export function sumUp(d: View, most = 3): string {
  const all = d.moments, few = all.length > most ? all.slice(0, most - 1) : all; if (!all.length) return 'Nothing planned';
  return listOf([...few.map((m) => `${timeOf(m, d.zone)}${m.title}`), ...(all.length > few.length ? [`${all.length - few.length} more`] : [])]);
}
export const firstOf = (day: string) => `${day.slice(0, 7)}-01`;
export const monthBy = (day: string, n: number) => { const [y, m] = day.split('-').map(Number) as [number, number], at = y * 12 + m - 1 + n; return `${String(Math.floor(at / 12)).padStart(4, '0')}-${String(at % 12 + 1).padStart(2, '0')}-01`; };
/** The weeks a month touches, Monday first. */
export function weeksOf(month: string): string[][] { const out: string[][] = [], end = monthBy(month, 1); for (let d = mondayOf(firstOf(month)); d < end; d = addDays(d, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDays(d, i))); return out; }
export const monthTitle = (month: string, today: string) => `${monthName(month)}${month.slice(0, 4) === today.slice(0, 4) ? '' : ` ${month.slice(0, 4)}`}`;
/** A day of the month as someone would hear it. */
export const daySaid = (day: string, n: number | undefined, today: string) => `${/^[TY](o|e)/.test(dayName(day, today)) && !/^Tuesday/.test(dayName(day, today)) ? `${dayName(day, today)}, ` : ''}${weekdayName(day)} ${dateName(day, today)}${n === undefined ? '' : n ? `, ${count(n, 'thing')}` : ', nothing planned'}`;
