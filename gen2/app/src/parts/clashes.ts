// What a time someone's choosing runs into, and times near it that are free. It's worked out here from days this device already
// has, so it needs no connection; and where a day isn't here nothing's said of it, since "free" could be wrong. Pure.
import type { Item } from '@inflite/contract';
import { mondayOf, type View } from './days.ts';
import { begins, endDay, type Draft, type Repeat } from './draft.ts';
import type { Moment } from './kinds.ts';
import { DAY, HOUR, MIN, addDays, cap, dateName, dayAt, dayShort, daysFrom, instantOn, isDay, listOf, timeAt, weekday, zoneOr } from './words.ts';

export interface Near { zone: string; now: number; /** ids of what's being changed, and of what it's one time of */ except?: string[]; /** and of what it's linked to: a session and the same ride in the calendar are one thing */ links?: string[]; /** a repeat that's being changed: whose clocks it's kept on, the days there it's left out, and whether a month too short for its day goes without it */ kept?: string; out?: string[]; skip?: boolean }
/** Somewhere someone already is. `open`: it doesn't say when it ends. */
export interface Taken { id: string; title: string; from: number; to: number; open: boolean }
/** One time the new thing is on. */
export interface Time { day: string; from: number; to: number }
/** `with`: what it runs into, or null when a day of it isn't on this device. */
export interface Met extends Time { with: Taken[] | null }
export interface Free { day: string; from: string; label: string }

/** What says no end is taken to last half an hour, and a session an hour, as core takes them when it moves a ride (services/core/src/views/busy.ts). */
const HALF = 30 * MIN, ROOM = 15 * MIN, MOST = 5, FAR = 62, AFTER = 2, OPENS = 8 * 60, SHUTS = '21:00';
/** A booking longer than any journey is somewhere to sleep or a hired car: something they have, not something they're at. MAIL is where the ones outside a trip come from. */
const HAD = 18 * HOUR, MAIL = 'gen1-day';

/* ---- what's on ---- */
/** What isn't somewhere to be at that time, as core has it when it moves a ride: whatever lasts a day or more, somewhere to stay, and when a parcel may come.
 *  A line doesn't carry what sort of booking it is, but a stay begins by saying the day it's until (tripLines in services/core/src/views/day.ts). */
const passing = (m: Moment, d: View) => { const long = m.until ? Date.parse(m.until) - Date.parse(m.at!) : 0; return long >= DAY || long > HAD && (m.type === 'trip' || m.source === MAIL) || m.source === MAIL && m.title.startsWith('Parcel from ') || m.type === 'trip' && !!m.until && m.slot === 'timed' && !!m.detail?.startsWith(`Until ${dayShort(dayAt(d.zone, m.until), d.date)}`); };
/** An event, a session that's planned, or a booking, with a time and not yet over. A time to vote on isn't settled, and what's only suggested isn't theirs. */
const counts = (m: Moment, d: View, { except = [], links = [] }: Near) => !!m.at && !!m.item && !m.past && !except.includes(m.item) && (m.type === 'event' ? !m.id.includes('#') : m.type === 'activity' ? !links.includes(m.item) : m.type === 'trip') && !passing(m, d);
function takenOn(days: View[], o: Near): Taken[] {
  const all = new Map<string, Taken>();
  // (what goes on past midnight is on both days, and is one thing)
  for (const d of days) for (const m of d.moments) if (counts(m, d, o)) { const from = Date.parse(m.at!), end = m.until ? Date.parse(m.until) : 0, open = end <= from, to = open ? from + (m.type === 'activity' ? HOUR : HALF) : end, id = `${m.item} ${m.at} ${m.title}`; if (to > o.now) all.set(id, { id, title: m.title, from, to, open }); }
  return [...all.values()].sort((a, b) => a.from - b.from || a.to - b.to);
}
const BESIDE = new Set(['weather', 'tasks', 'money', 'messages', 'people', 'polls', 'plans']);
/** Whether everything that could be in the way was read. If not, what's found is still true, but a gap may not be one. */
export const allRead = (missing: { source: string }[]) => missing.every((m) => BESIDE.has(m.source));

/** What on this device is the same thing as the one being changed: other times of its series, changed by themselves, and a session that's linked to it. */
export const sameAs = ({ id, ...item }: Item) => { const series = item.type === 'event' ? item.data.series ?? (item.data.repeat ? id : undefined) : undefined; return (i: Item) => i.type === 'event' ? !!series && i.data.series === series : i.type === 'activity' && i.links.includes(id); };

/* ---- when the new thing is ---- */
/** What the sheet is changing: all of something, `one` time of a repeat by itself, or nothing yet but a `copy` of a repeat. */
export type How = 'all' | 'one' | 'copy' | null;
/** How the repeat behind the sheet is kept once it's saved. A changed one keeps its clocks, the days it's left out, and what its own calendar does in a short month
 *  (shortOf in services/core/src/views/when.ts). A copy is one of ours. One time by itself keeps only the clocks, so if that's then repeated it's left out of nothing. */
export function keptAs(i: Item | undefined, how: How, zone: string): Pick<Near, 'kept' | 'out' | 'skip'> {
  if (!how || i?.type !== 'event') return {}; const kept = zoneOr(i.data.zone, zone);
  return how === 'one' ? { kept } : { kept, out: i.data.except?.map((x) => dayAt(kept, x)), skip: how === 'all' && !/^(inflite|mail|statement|gen1-.*)$/.test(i.source) };
}
/** The days a repeat falls on from `from`, or a little before. Its first always counts: as core has them (repeatDays in services/core/src/views/when.ts). */
export function* fallsOn(r: Repeat, first: string, from = first, skip = false): Generator<string> {
  const n = Math.max(1, r.interval ?? 1), monday = addDays(first, 1 - weekday(first)), on = r.on?.length ? [...new Set(r.on)].sort() : [weekday(first)], [y, m, day] = first.split('-').map(Number) as [number, number, number]; let seen = 0;
  // (a month that's too short for its day has it on its last, unless it skips those and doesn't name the day it means)
  const month = (k: number) => { const last = new Date(Date.UTC(y, m + k, 0)), d = Math.min(r.day ?? day, last.getUTCDate()); return skip && !r.day && d < day ? [] : [`${last.toISOString().slice(0, 8)}${String(d).padStart(2, '0')}`]; };
  // (one that's counted has to be counted from its start)
  for (let k = r.count ? 0 : Math.max(0, Math.floor(daysFrom(first, from) / ({ day: 1, week: 7, month: 31, year: 366 }[r.every] * n)) - 1), end = k + 5000; k < end; k++) {
    const all = r.every === 'day' ? [addDays(first, k * n)] : r.every === 'week' ? on.map((d) => addDays(monday, k * n * 7 + d - 1)) : month(k * n * (r.every === 'year' ? 12 : 1));
    for (const d of k ? all : [first, ...all.filter((d) => d > first)]) { if (r.until && d > r.until) return; yield d; if (r.count && ++seen >= r.count) return; }
  }
}
/** When it's on from now: once, or for a repeat its next five times within 62 days, by the clocks it's kept on. Nothing, while it isn't filled in, or once it's over. */
export function timesOf(d: Draft, { zone, now, kept = d.zone, out = [], skip }: Near): Time[] {
  if (!isDay(d.day) || !d.from || d.allDay || d.vote) return []; const all: Time[] = [], put = (from: number, end: number) => { const to = end > from ? end : from + HALF; if (to > now) all.push({ day: dayAt(zone, from), from, to }); };
  const starts = Date.parse(instantOn(d.zone, d.day, d.from)), ends = d.to ? Date.parse(instantOn(d.zone, endDay(d), d.to)) : 0; if (!d.repeat) { put(starts, ends); return all; }
  const first = dayAt(kept, starts), from = timeAt(kept, starts), long = ends > starts ? daysFrom(first, dayAt(kept, ends)) : 0, to = ends > starts ? timeAt(kept, ends) : '', today = dayAt(kept, now), last = addDays(first > today ? first : today, FAR);
  for (const day of fallsOn(d.repeat, first, addDays(today, -long), skip)) {
    if (all.length >= MOST || day > last) break; if (addDays(day, long) >= today && !out.includes(day)) put(Date.parse(instantOn(kept, day, from)), to ? Date.parse(instantOn(kept, addDays(day, long), to)) : 0);
  }
  return all;
}
/** What to have to hand, as the Mondays its weeks begin on: a week is what a day is asked for by, so it may be here already. One by itself has the days after as well, to say when else is free. */
export function weeksFor(all: Draft[], o: Near): string[] {
  return [...new Set(all.flatMap((d) => timesOf(d, o).flatMap((t) => [t.day, dayAt(o.zone, t.to - 1), ...(all.length > 1 || d.repeat ? [] : [addDays(t.day, AFTER)])])).map(mondayOf))].sort();
}

/* ---- the two together ---- */
const meets = (t: Time, x: Taken, room = 0) => x.from < t.to + room && t.from < x.to + room;
const here = (t: Time, has: Set<string>, zone: string) => { for (let d = dayAt(zone, t.from), last = dayAt(zone, t.to - 1); d <= last; d = addDays(d, 1)) if (!has.has(d)) return false; return true; };
/** Each time it's on, with what that runs into. Two things that touch, end to start, don't. */
export function clashesOf(d: Draft, days: View[], o: Near): Met[] {
  const all = takenOn(days, o), has = new Set(days.map((x) => x.date)); return timesOf(d, o).map((t) => { const met = all.filter((x) => meets(t, x)); return { ...t, with: met.length || here(t, has, o.zone) ? met : null }; });
}
const nameOf = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(); return !t ? 'something with no name' : t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t; };
/** "Lunch with Sam, 13:00 to 14:00" */
const whenOf = (x: Taken, zone: string) => `${nameOf(x.title)}, ${timeAt(zone, x.from)}${x.open ? '' : ` to ${timeAt(zone, x.to)}`}`;
/** The one line about it, or nothing: "Overlaps Lunch with Sam, 13:00 to 14:00, and Dentist", "Overlaps Choir 2 of the next 5 times: 6 and 20 January". */
export function clashSaid(met: Met[], o: Near): string {
  const over = met.filter((t) => t.with?.length), known = met.every((t) => t.with);
  // (with some of its times not here, how many of them it is can't be said, but what the next one runs into can)
  if (met.length > 1 && known) {
    if (!over.length) return ''; const names = new Set(over.flatMap((t) => t.with!.map((x) => x.title))), what = names.size === 1 ? nameOf([...names][0]!) : 'something', today = dayAt(o.zone, o.now);
    return `Overlaps ${what} ${over.length === met.length ? `each of the next ${met.length} times` : `${over.length} of the next ${met.length} times${over.length < 3 ? `: ${over[1]?.day.slice(0, 7) === over[0]!.day.slice(0, 7) ? `${Number(over[0]!.day.slice(8))} and ${dateName(over[1]!.day, today)}` : listOf(over.map((t) => dateName(t.day, today)))}` : ''}`}`;
  }
  const [a, b, ...more] = met[0]?.with ?? []; return !a ? '' : more.length ? `Overlaps ${more.length + 2} things` : `Overlaps ${whenOf(a, o.zone)}${b ? `, and ${nameOf(b.title)}` : ''}`;
}
/** Every quarter of an hour it could begin at, in minutes, and as it's written. */
const QUARTERS = Array.from({ length: 13 * 4 }, (_, i) => { const m = OPENS + i * 15; return { m, at: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }; }), minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
/** Up to three times it would fit instead, as long as it is now: the nearest either side that day, then about the same time on the days after. Each has
 *  a quarter of an hour's room, is between eight and nine, and is still to come. A repeat keeps its days, so its times are free on all of the next five.
 *  None for one on another place's clocks, as the time offered here wouldn't be the one the sheet then shows. */
export function freeNear(d: Draft, days: View[], o: Near): Free[] {
  if (d.zone !== o.zone || !timesOf(d, o).length) return []; const all = takenOn(days, o), has = new Set(days.map((x) => x.date)), today = dayAt(o.zone, o.now), chosen = minutesOf(d.from), far = (m: number) => Math.abs(m - chosen);
  const fits = (day: string, from: string) => { const n = begins(d, d.repeat ? { from } : { day, from }), at = timesOf(n, o); return from >= QUARTERS[0]!.at && at.length > 0 && endDay(n) === n.day && (n.to || timeAt(o.zone, at[0]!.to)) <= SHUTS && at.every((t) => t.from >= o.now && here(t, has, o.zone) && !all.some((x) => meets(t, x, ROOM))); };
  // (a gap is offered once, by the end of it that's nearest the time they chose)
  const good = QUARTERS.map((q) => fits(d.day, q.at)), near = QUARTERS.filter((q, i) => good[i] && !good[q.m < chosen ? i + 1 : i - 1]).sort((a, b) => far(a.m) - far(b.m) || b.m - a.m).slice(0, 2).sort((a, b) => a.m - b.m), out: Free[] = near.map((q) => ({ day: d.day, from: q.at, label: `Free at ${q.at}` }));
  for (let day = addDays(d.day, 1); !d.repeat && out.length < 3 && has.has(day) && daysFrom(d.day, day) <= AFTER; day = addDays(day, 1)) {
    const from = fits(day, d.from) ? d.from : [...QUARTERS].sort((a, b) => far(a.m) - far(b.m) || b.m - a.m).find((q) => fits(day, q.at))?.at; if (from) out.push({ day, from, label: `${cap(dayShort(day, today))}, ${from}` });
  }
  return out;
}
