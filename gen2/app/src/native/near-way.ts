// The weather along a route for every time there is to leave, as the app draws it (from 14): the web's own sums and words for each (../screens/fitness/routes/start.ts), said at once, so that moving the time asks for nothing. Pure.
import { lengthOf } from '@inflite/fit/route/line.ts';
import { hourAt } from '@inflite/fit/route/sample.ts';
import { backSaid, clashOf, lightSaid, lookAt, windSaid, type Riding } from '../screens/fitness/routes/start.ts';
import { MIN, cap, degrees, distance, speed, timeAt, type Units } from '../parts/words.ts';
import type { NearWay } from './parts-near.ts';

/** How many places along it are said, and how many heights it's drawn with. */
const STOPS = 12, HEIGHTS = 64;
const r3 = (n: number) => Math.round(n * 1000) / 1000, WORDS = { against: 'Wind against you', across: 'Wind across you', behind: 'Wind behind you' } as const;
/** Its heights, 0 to 1, evenly along it. A route that's nearly flat is drawn so: under 60 m from lowest to highest isn't stretched up the picture. */
export function risesOf(heights: readonly number[] | undefined): number[] {
  if (!heights || heights.length < 2) return []; const n = Math.min(HEIGHTS, heights.length), at = Array.from({ length: n }, (_, i) => heights[Math.round(i * (heights.length - 1) / (n - 1))]!), low = Math.min(...at), all = Math.max(60, Math.max(...at) - low); return at.map((h) => r3((h - low) / all));
}
const clock = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), two = (n: number) => String(n).padStart(2, '0');
/** Every quarter of an hour there is to leave at, and the ride's own time where that's between two. */
export function timesOf(range: { first: string; last: string }, own?: string): string[] { const out: number[] = [], a = clock(range.first), b = clock(range.last); for (let m = a; m <= b; m += 15) out.push(m); if (own && !out.includes(clock(own))) { out.push(clock(own)); out.sort((x, y) => x - y); } return out.map((m) => `${two(Math.floor(m / 60))}:${two(m % 60)}`); }

export interface WayIn { riding: Riding; range: { first: string; last: string }; at: string; own?: string; mine: boolean; busy?: boolean; goes: boolean; heights?: readonly number[]; u?: Units; /** the time there, on that day, as ms */ instant: (time: string) => number }
export function wayPart(x: WayIn): NearWay {
  const { riding: r, u } = x, k = r.distance / (lengthOf(r.line) || 1), all = r.asked.map((s, i) => ({ at: s.at, hours: r.along.spots[i]?.hours ?? [] })), times = timesOf(x.range, x.own);
  const starts = times.map((time): NearWay['starts'][number] => {
    const start = x.instant(time), seen = lookAt(r, start), l = r.distance > 0 ? seen : { ...seen, parts: [] }, clash = clashOf(r, l), light = lightSaid(r, l), [low, high] = (l.temps ?? []).map((t) => degrees(t, u)), first = hourAt(all, 0, start), back = backSaid(r, l), some = l.known && !!l.temps, total = (is: 'against' | 'across' | 'behind') => l.parts.filter((p) => p.is === is).reduce((n, p) => n + p.to - p.from, 0);
    const title = !some ? 'No forecast for all of it' : windSaid(l.parts, u).split(/(?<=\.)\s/)[0]!.replace(/\.$/, '') || 'Little wind', rest = some ? windSaid(l.parts, u).split(/(?<=\.)\s/).slice(1).join(' ') : '', text = [some ? `${cap(l.rain)}, ${low === high ? low : `${low} to ${high}`}.` : '', rest, some && !l.whole ? 'There’s no forecast for all of it.' : ''].filter(Boolean).join(' ');
    const stops = l.parts.length ? Array.from({ length: STOPS + 1 }, (_, i) => i / STOPS).flatMap((part) => { const when = start + part * r.minutes * MIN, h = hourAt(all, part * r.distance / k, when), p = l.parts.find((q) => part * r.distance <= q.to) ?? l.parts.at(-1)!; return h ? [{ at: r3(part), says: `${timeAt(r.along.zone, when)}, ${distance(part * r.distance, u)}, ${degrees(h.temp, u)}`, under: h.rain ? `${WORDS[p.is]}, and rain` : WORDS[p.is] }] : []; }) : [];
    return { time, back, title, ...(text ? { text } : {}), ...(clash || light ? { bad: [clash && `You have ${clash.title} at ${timeAt(r.along.zone, clash.at)}.`, light].filter(Boolean).join(' ') } : {}),
      ...(first?.wind !== undefined && first.dir !== undefined ? { wind: speed(first.wind, u), to: Math.round((first.dir + 180) % 360) } : {}), spans: l.parts.map((p) => ({ to: r3(Math.min(1, p.to / (r.distance || 1))), as: p.is })), stops,
      sums: l.parts.length ? (['against', 'across', 'behind'] as const).map((as) => ({ as, value: distance(total(as), u), label: cap(as) })) : [] };
  });
  const own = x.own ? times.indexOf(x.own) : -1;
  return { heights: risesOf(x.heights), far: distance(r.distance, u), starts, rest: Math.max(0, times.indexOf(x.at)), look: 'way:at', ...(own >= 0 ? { own } : {}), ...(x.goes ? { press: 'way:go', word: x.mine ? 'Move the ride to' : 'Plan a ride for' } : {}), ...(x.busy ? { busy: true as const } : {}) };
}
