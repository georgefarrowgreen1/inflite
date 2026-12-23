// A week by the hour and a month by the day, as WeekGrid and MonthGrid (packages/ui) are given them: what's in each, which quarter of an hour
// it's between, and what stands beside what. One set does for every width. Pure.
import type { AnswerOf } from '@inflite/contract';
import type { MonthCell, Slot, WeekBar, GridDay } from '@inflite/ui';
import { firstOf, isToDo, over, slotName, weeksOf, type View } from './days.ts';
import { glyphOf, hrefOf, type Moment } from './kinds.ts';
import { DAY, addDays, count, dateName, dayAt, daysFrom, daysName, isDay, listOf, timeAt, weekdayName } from './words.ts';

export interface Around { now: number; today: string; /** whose clocks, until what's asked for says */ zone: string; /** whether that address is what's open beside it */ isOpen?: (href: string) => boolean }
/** The hours there are to begin with, how many things stand side by side, and how many whole-day things and lines of a month's day are drawn. */
const EARLY = 6, LATE = 22, WIDE = 3, LANES = 3, FEW = 3;
/** The shortest a block is, in quarters: half an hour. */
const LEAST = 2, WHOLE = 96;

export const hrefOfDay = (day: string) => `/day/${day}`;
/** "Tuesday 22 December, today" */
export const dayWords = (day: string, today: string) => `${weekdayName(day)} ${dateName(day, today)}${day === today ? ', today' : ''}`;
/** What the clock says at the top of a quarter of the grid. */
export const timeOf = (hours: [first: number, last: number], quarter: number) => { const m = hours[0] * 60 + quarter * 15; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
/** By the clocks there, so that a day of 23 or 25 hours is as tall as any other. To the nearest, the same for an end as for a start: two things that only touch never overlap. */
const minutes = (zone: string, at: string | number) => { const t = timeAt(zone, at); return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); }, quarter = (zone: string, at: string) => Math.round(minutes(zone, at) / 15);

/* ---- what's in a run of days ---- */
/** Something on whole days, from the first to the last of them. `plain`: its first line has no day in its name, which one time of a repeat always has. */
interface Whole { m: Moment; id: string; from: string; to: string; plain?: boolean }
/** Something between two times of one day, in quarters from midnight. */
interface Timed { m: Moment; id: string; from: number; to: number }
/** "Day 2 of 5", first or after why it's here, and "Until 01:15" or "Until Thursday", which is always first. */
const DAYS = /(?:^|[.!?…] )Day (\d+) of (\d+)(?=\. |\.?$)/, UNTIL = /^Until [^.]*/, ONE = /@\d{4}-\d\d-\d\d/;
/** What's left to say about it, once where it is in a grid has said how long it goes on. */
const about = (m: Moment) => { const all = m.detail ?? ''; return (m.slot === 'timed' && m.type !== 'trip' ? all : all.replace(DAYS, '').replace(UNTIL, '').replace(/^\. /, '')).replace(/(?<![.…])\.$/, ''); };
/** A day's lines. (A to-do that's been given a time on this device has it already, though it isn't in its place until InFlite says so) */
const linesOf = (d: View) => d.moments.map((m) => m.slot === 'to-do' && m.at ? { ...m, slot: 'timed' as const } : m);
/** To-dos with no time are for the day itself, and one that's done is where it was ticked, which was no part of the plan. */
const counts = (m: Moment) => m.slot !== 'to-do' && !(m.type === 'task' && m.past);
/** "2 to-dos": what there is to do on a day at no time of it, which isn't drawn, but the day isn't free. */
const toDo = (d: View | undefined) => { const n = d && linesOf(d).filter(isToDo).length; return n ? count(n, 'to-do') : undefined; };
/** Whatever takes a whole day or longer is said once, however many days it's on. Anything shorter is on each day it touches, and so is on two if it goes over midnight. */
function read(days: View[]): { whole: Whole[]; timed: Map<string, Timed[]> } {
  const whole = new Map<string, Whole>(), timed = new Map<string, Timed[]>(), last = new Map<string, Whole>(), nameOf = (m: Moment) => m.id.replace(ONE, ''), put = (w: Omit<Whole, 'id'>) => { const id = `${nameOf(w.m)} ${w.from}`, had = whole.get(id); if (had) return had; const x = { ...w, id }; whole.set(id, x); return x; };
  // (the days there are say which of them it's on, and its words only how far it goes past them: something changed here and not sent yet has the old words, or none)
  const allDay = (m: Moment, d: View) => {
    const [, n, all] = DAYS.exec(m.detail ?? '') ?? [], name = nameOf(m), was = last.get(name), on = was?.to === addDays(d.date, -1) && (n ? n !== '1' : was.plain) ? was : put({ m, from: n && d === days[0] ? addDays(d.date, 1 - Number(n)) : d.date, to: d.date, plain: !ONE.test(m.id) });
    on.to = n && d === days.at(-1) ? addDays(d.date, Number(all) - Number(n)) : d.date; last.set(name, on);
  };
  for (const d of days) {
    const mine: Timed[] = [], zone = d.zone; timed.set(d.date, mine);
    for (const m of linesOf(d)) {
      if (!counts(m)) continue; const until = m.until && m.at && m.until > m.at ? m.until : undefined;
      if (!m.at) allDay(m, d);
      else if (until && Date.parse(until) - Date.parse(m.at) >= DAY) put({ m, from: dayAt(zone, m.at), to: dayAt(zone, Date.parse(until) - 1) });
      else { const from = Math.min(m.slot === 'timed' ? quarter(zone, m.at) : 0, WHOLE - LEAST), to = !until ? from : dayAt(zone, until) > d.date ? WHOLE : quarter(zone, until); mine.push({ m, id: m.id, from, to: Math.max(to, from + LEAST) }); }
    }
    mine.sort((a, b) => a.from - b.from || b.to - a.to);
  }
  return { whole: [...whole.values()].sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : daysFrom(b.from, b.to) - daysFrom(a.from, a.to)), timed };
}
const isPast = (m: Moment, now: number) => over(m, now) || !!m.at && !!m.until && Date.parse(m.until) <= now;

/** A plan someone's been offered isn't theirs yet. */
const maybe = (m: Moment) => m.id.startsWith('pln_') ? { maybe: true } : {};

/* ---- a week ---- */
/** Which column each has, where they overlap: the first that's free. */
function columns(all: { from: number; to: number }[]): number[] { const ends: number[] = []; return all.map((x) => { let n = ends.findIndex((e) => e <= x.from); if (n < 0) n = ends.length; ends[n] = x.to; return n; }); }
const said = (...all: (string | false | undefined)[]) => all.filter(Boolean).join(', ');
/** (the only message a day has is a pigeon) */
const glyph = (m: Moment) => m.sealed ? 'lock' as const : m.type === 'event' ? undefined : glyphOf(m.type === 'message' ? { ...m, kind: 'pigeon' } : m);
const hue = (m: Moment): Slot['hue'] => m.type === 'activity' ? 'training' : m.type === 'trip' ? 'away' : 'event';
/** "18:30 to 19:30", "23:30 to 00:30 the next day", "until 00:30" */
function between(m: Moment, day: string, zone: string): string {
  const to = m.until && m.until > m.at! ? m.until : undefined; if (m.slot !== 'timed') return `until ${timeAt(zone, to!)}`;
  return `${timeAt(zone, m.at!)}${to ? ` to ${timeAt(zone, to)}${dayAt(zone, to) > day ? ' the next day' : ''}` : ''}`;
}
export interface Week { days: GridDay[]; hours: [first: number, last: number]; allDay: WeekBar[]; slots: Slot[]; now?: { day: number; row: number } }
/** The seven days from `from`, with whatever's known of them: what `day.get` gave, or nothing yet. */
export function weekOf(from: string, known: View[], a: Around): Week {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(from, i)), views = known.filter((d) => dates.includes(d.date)), { whole, timed } = read(views), open = a.isOpen ?? (() => false), at = dates.indexOf(a.today), zone = views.find((d) => d.date === a.today)?.zone ?? a.zone;
  const all = [...timed.values()].flat(), clock = at >= 0 ? minutes(zone, a.now) : undefined, hours: [number, number] = [Math.min(EARLY, ...all.map((x) => Math.floor(x.from / 4)), Math.floor((clock ?? EARLY * 60) / 60)), Math.max(LATE, ...all.map((x) => Math.ceil(x.to / 4)), Math.ceil(((clock ?? 0) + 1) / 60))], top = hours[0] * 4;
  // (all of them when they fit in the rows there are for them, and otherwise a row fewer, with a count under it)
  const bars = whole.map((w) => ({ w, from: Math.max(0, daysFrom(from, w.from)), to: Math.min(7, daysFrom(from, w.to) + 1) })).filter((b) => b.from < b.to), lanes = columns(bars), rows = Math.max(0, ...lanes.map((n) => n + 1)) > LANES ? LANES - 1 : LANES, lost = bars.filter((_, i) => lanes[i]! >= rows);
  const allDay = bars.map(({ w, from: x, to }, i): WeekBar => { const href = hrefOf(w.m), before = w.from < from, after = w.to > dates[6]!, one = w.from === w.to; return {
    id: w.id, title: w.m.title, href, from: x, to, ...(lanes[i]! < rows ? { row: lanes[i] } : {}), said: said(one ? dayWords(w.from, a.today) : daysName(w.from, w.to, a.today), w.m.title, w.m.sealed && 'sealed', about(w.m), w.m.from), hue: hue(w.m), glyph: glyph(w.m), ...maybe(w.m),
    ...(before ? { before } : {}), ...(after ? { after } : {}), ...((w.m.at ? isPast(w.m, a.now) : w.to < a.today || (one && w.m.past)) ? { past: true } : {}), ...(open(href) ? { on: true } : {}) }; });
  const slots = views.flatMap((d) => {
    const day = dates.indexOf(d.date), mine = timed.get(d.date)!, out: Slot[] = []; let end = 0, some: Timed[] = [];
    const place = () => {
      const cols = columns(some), of = Math.min(WIDE, Math.max(0, ...cols) + 1), left = some.map(() => 0);
      // (one there's no column for is counted on whichever in the last column it's beside)
      some.forEach((x, i) => { if (cols[i]! < WIDE) return; const by = some.findLastIndex((y, j) => cols[j] === WIDE - 1 && y.from <= x.from && y.to > x.from); left[by] = left[by]! + 1; });
      some.forEach((x, i) => { const { m } = x, href = hrefOf(m), more = about(m), alone = some.length === 1, first = !i && !alone; out.push({
        id: `${x.id} ${day}`, title: m.title, href, time: m.slot === 'timed' ? timeAt(d.zone, m.at!) : slotName(m), day, from: x.from - top, to: x.to - top, at: cols[i]!, of, said: said(dayWords(d.date, a.today), between(m, d.date, d.zone), m.title, m.sealed && 'sealed', more, m.from), ...(more ? { detail: more } : {}), hue: hue(m), glyph: glyph(m), ...maybe(m),
        ...(isPast(m, a.now) ? { past: true } : {}), ...(open(href) ? { on: true } : {}), ...(first || left[i] ? { more: [first ? some.length - 1 : 0, left[i]!] as [number, number] } : {}), ...(first ? { till: Math.max(...some.map((y) => y.to)) - top } : {}) }); });
    };
    for (const x of mine) { if (some.length && x.from >= end) { place(); some = []; end = 0; } some.push(x); end = Math.max(end, x.to); }
    if (some.length) place(); return out;
  });
  return { hours, allDay, slots, days: dates.map((date, i): GridDay => { const n = lost.filter((b) => b.from <= i && i < b.to).length, bare = toDo(views.find((d) => d.date === date)); return { date, name: weekdayName(date).slice(0, 3), number: Number(date.slice(8)), said: dayWords(date, a.today), href: hrefOfDay(date), ...(date === a.today ? { today: true } : date < a.today ? { past: true } : {}), ...(n ? { more: n } : {}), ...(bare ? { bare } : {}) }; }), ...(clock === undefined ? {} : { now: { day: at, row: clock / 15 - top } }) };
}
/** Whether there's nothing on it at all, to do or to be at. */
export const isEmpty = (w: Pick<Week, 'allDay' | 'slots' | 'days'>) => !w.allDay.length && !w.slots.length && !w.days.some((d) => d.bare);
/** What couldn't be read that would have been here. The weather wouldn't: that's Day's. */
export const lacking = (all: AnswerOf<'day.get'>['missing']) => all.filter((m) => m.source !== 'weather');

/* ---- a month ---- */
/** The weeks it touches, Monday first. A day with more on it than there's room for says how many aren't there. `on`: the day that's been chosen, and `pickOf` where choosing another leads. */
export function monthOf(month: string, known: View[], a: Around, on?: string, pickOf?: (day: string) => string): MonthCell[][] {
  const { whole, timed } = read(known), byDay = new Map(known.map((d) => [d.date, d])), open = a.isOpen ?? (() => false);
  return weeksOf(month).map((week) => week.map((date): MonthCell => {
    const one = (m: Moment, id: string, time?: string, past?: boolean) => { const href = hrefOf(m); return { id, title: m.title, href, ...(time ? { time } : {}), glyph: glyph(m), ...maybe(m), ...(past ? { past } : {}), ...(open(href) ? { on: true } : {}) }; };
    const all = [...whole.filter((w) => w.from <= date && date <= w.to).map((w) => one(w.m, w.id, undefined, date < a.today || (w.from === w.to && w.m.past))), ...(timed.get(date) ?? []).map(({ m, id }) => one(m, id, m.slot === 'timed' ? timeAt(byDay.get(date)!.zone, m.at!) : slotName(m), isPast(m, a.now)))], few = all.length > FEW ? all.slice(0, FEW - 1) : all;
    return { date, number: Number(date.slice(8)), href: hrefOfDay(date), ...(pickOf ? { pick: pickOf(date) } : {}), said: `${dayWords(date, a.today)}${!byDay.has(date) ? '' : `, ${listOf([...(all.length ? [count(all.length, 'thing')] : []), toDo(byDay.get(date)) ?? ''].filter(Boolean)) || 'nothing planned'}`}`, things: few, ...(few.length < all.length ? { more: all.length - few.length } : {}), ...(date === a.today ? { today: true } : {}), ...(date.slice(0, 7) !== month.slice(0, 7) ? { out: true } : {}), ...(date === on ? { on: true } : {}) };
  }));
}
/** What an address of a month asks for: a day in it, or a whole month with no day chosen, as when it's been turned to. */
export function monthAsked(asked: string, today: string): { month: string; day: string; chosen: boolean } {
  if (isDay(asked)) return { month: firstOf(asked), day: asked, chosen: true }; const first = `${asked}-01`; if (!isDay(first) || first === firstOf(today)) return { month: firstOf(today), day: today, chosen: false }; return { month: first, day: first, chosen: false };
}
