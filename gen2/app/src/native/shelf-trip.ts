// A trip as one line down the page (./parts-shelf.ts, ShelfTrips): every booking of it as a stop, how far over each stands, and how far below it the next one is. Pure.
import { GOES, partsIn, tripDays, type Trip } from '../parts/trip.ts';
import { dayAt, dayName, daysFrom, instantOn, timeAt, within } from '../parts/words.ts';
import type { ShelfTrips } from './parts-shelf.ts';

/** One thing that's booked, or the end of a stay. `goes`: it's a journey, so the line crosses after it and not down. `at` and `ends`: when, in ms. */
export interface TripStop {
  id: string; title: string; text?: string; /** the heading over it, where a day begins */ day?: string; at: number; ends: number; goes: boolean;
  /** what day it's on, said: `day` is only where that's another one than the last's */ on: string; /** where a journey's from and to, where they've said */ from?: string; to?: string; /** the end of a stay */ leaves?: true; /** nothing's booked, and it's only a day of theirs */ bare?: true;
}
const HOUR = 36e5, CHANGE = 4 * HOUR, MOST = 7, FEW = 4, LEAST = 48, DAY_LEAST = 80, TALL = 104, BARE = 160, FOOT = 44, three = (n: number) => Math.round(n * 1000) / 1000;
/** All its days at once: the same stops that its own page has (`stopsOn` in ../parts/trip.ts), without what else is in the day. A stay is two, where it's over a night: its beginning, and when they leave. */
export function tripStops(trip: Trip, zone: string, today: string): TripStop[] {
  const all = partsIn(trip).flatMap((p): Omit<TripStop, 'day'>[] => {
    const at = Date.parse(p.starts), ends = p.ends ? Date.parse(p.ends) : at, from = dayAt(zone, at), to = dayAt(zone, ends), goes = GOES.has(p.kind), time = p.ends && timeAt(zone, p.ends), out = p.kind === 'stay' && to !== from, nights = daysFrom(from, to);
    // (over more than a night, it's the day itself that's said: “arrives 08:00 on Monday 29 March”)
    const day = nights > 1 ? ` ${within(dayName(to, today)).replace(/^(?=[A-Z])/, 'on ')}` : '', till = !time ? '' : out ? `, until ${within(dayName(to, today))}` : goes ? `, arrives ${time}${day || (nights === 1 ? ' the next day' : '')}` : `, until ${time}${day}`;
    return [{ id: p.id, title: p.title, text: `${timeAt(zone, at)}${till}`, at, ends, goes, on: from, ...(goes && p.from ? { from: p.from } : {}), ...(goes && p.to ? { to: p.to } : {}) }, ...(out ? [{ id: `${p.id}-out`, title: `Leave ${p.title}`, text: time as string, at: ends, ends, goes: false, on: to, leaves: true as const }] : [])];
  }).sort((a, b) => a.at - b.at);
  // (nothing booked: its first day and its last, which is all that's known of it)
  if (!all.length) { const days = tripDays(trip, zone); return [...new Set(days.length ? [days[0]!, days.at(-1)!] : [])].map((d) => { const at = Date.parse(instantOn(zone, d, '00:00')); return { id: `day:${d}`, title: dayName(d, today), at, ends: at, goes: false, on: d, bare: true }; }); }
  return all.map((s, i) => ({ ...s, ...(s.on === all[i - 1]?.on ? {} : { day: dayName(s.on, today) }) }));
}

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
/** Journeys that are one way over, with a change or two on it: nothing between them, and not long to wait. */
function crossings(stops: TripStop[]): { first: number; last: number }[] {
  const out: { first: number; last: number }[] = [];
  stops.forEach((s, i) => { if (!s.goes) return; const was = out.at(-1), last = was && stops[was.last]!; if (last && was.last === i - 1 && s.at - last.ends < CHANGE && last.ends - last.at < 24 * HOUR && !same(s.to, stops[was.first]!.from)) was.last = i; else out.push({ first: i, last: i }); });
  return out;
}
/** How far over each of them stands, and where the line is after the last. The first way over is out, and the last is home, unless something's still to come there or it says it goes somewhere else. */
function sidesOf(stops: TripStop[]): { sides: number[]; to: number; /** the last journey there is, where it's the way home */ home?: number } {
  const all = crossings(stops), sides: number[] = [], start = all[0] && stops[all[0].first]!.from, been: string[] = [], onlyHome = all.length === 1 && all[0]!.first > 0 && stops.slice(all[0]!.last + 1).every((s) => s.leaves); let side = onlyHome || !all.length && !stops[0]?.bare ? 1 : 0, i = 0, home: number | undefined;
  for (const [n, c] of all.entries()) {
    for (; i < c.first; i++) sides.push(side); const to = stops[c.last]!.to, back = side === 1 && (same(to, start) && !onlyHome || n === all.length - 1 && stops.slice(c.last + 1).every((s) => s.leaves) && !been.some((x) => same(x, to))), over = side === 0 ? 1 : back ? 0 : 1, long = c.last - c.first + 1;
    for (; i <= c.last; i++) sides.push(three(side + (over - side) * (i - c.first) / long)); side = over; if (to) been.push(to); if (back) home = c.last; else home = undefined;
  }
  for (; i < stops.length; i++) sides.push(side); return { sides, to: side, ...(home === undefined ? {} : { home }) };
}
/** Where each stands: over at home (0), there (1) or on the way, and how far down. More than seven, and it's the first four and the last, which is the way home where there's one. `now` where they're away. */
export function tripLine(stops: TripStop[], now?: number): Pick<ShelfTrips, 'stops' | 'end' | 'now' | 'more'> {
  if (!stops.length) return { stops: [] }; const { sides, to, home } = sidesOf(stops), cut = stops.length > MOST, foot = cut && home !== undefined && home > FEW ? home : stops.length - 1, at = cut ? [0, 1, 2, 3, foot] : stops.map((_, i) => i), shown = at.map((i) => stops[i]!), ends = shown.at(-1)!;
  const days = shown.map((s, i) => s.on === shown[i - 1]?.on ? undefined : s.day ?? stops.slice(0, at[i]! + 1).findLast((x) => x.day)?.day), hours = (i: number) => (shown[i + 1]!.at - shown[i]!.at) / HOUR;
  const gap = (i: number) => i === shown.length - 1 ? ends.goes ? FOOT : 0 : shown[i]!.bare ? BARE : cut && i === FEW - 1 ? TALL : Math.min(TALL, Math.max(days[i + 1] ? DAY_LEAST : LEAST, Math.round(LEAST + 2 * (hours(i) - 4))));
  const after = now === undefined ? -1 : shown.findLastIndex((s) => s.at <= now), till = shown[after + 1]?.at ?? shown[after]?.ends ?? 0, from = shown[after]?.at ?? 0, part = till > from ? Math.min(1, (now! - from) / (till - from)) : 0;
  return { stops: shown.map((s, i) => ({ id: s.id, title: s.title, ...(s.text ? { text: s.text } : {}), ...(days[i] && !s.bare ? { day: days[i]! } : {}), side: sides[at[i]!]!, gap: gap(i) })), ...(ends.goes ? { end: to } : {}), ...(after >= 0 ? { now: { after, part: three(part) } } : {}), ...(cut ? { more: `and ${stops.length - shown.length} more` } : {}) };
}
