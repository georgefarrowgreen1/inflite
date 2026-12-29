// When to set off along a route: what a start would be like, which are best, and the words for both. Pure: weather.tsx draws it.
import type { AnswerOf } from '@inflite/contract';
import type { WindPart } from '@inflite/ui';
import { apart, lengthOf, type Line } from '@inflite/fit/route/line.ts';
import { hourAt, wind, type Forecast, type Spot } from '@inflite/fit/route/sample.ts';
import type { Moment } from '../../../parts/kinds.ts'; import { chanceOf } from '../../../parts/sky.ts';
import { addDays, cap, daysFrom, degrees, distance, instantOn, MIN, speed, timeAt, type Units } from '../../../parts/words.ts';

export type Along = AnswerOf<'routes.along'>; type Hour = Along['spots'][number]['hours'][number];
/** Something in the diary, in ms. */
export interface Busy { at: number; until: number; title: string }
/** What's in the diary at a time, but for the ride itself. */
export const busyIn = (days: { moments: Pick<Moment, 'slot' | 'at' | 'until' | 'item' | 'title'>[] }[], ride?: string): Busy[] => days.flatMap((d) => d.moments).flatMap((m) => m.slot === 'timed' && m.at && (!ride || m.item !== ride) ? [{ at: Date.parse(m.at), until: m.until ? Date.parse(m.until) : Date.parse(m.at) + 30 * MIN, title: m.title || 'something' }] : []);
/** `asked`: the places the forecast was asked for at, as `along.spots` has them. */
export interface Riding { line: Line; distance: number; minutes: number; asked: readonly Spot[]; along: Along; busy: readonly Busy[] }
export interface Look {
  /** ms, and the time there */ start: number; end: number; time: string; /** there's a forecast for it, or most of it */ known: boolean; /** and for the whole of it */ whole: boolean; temps: [number, number] | null;
  /** 'dry', 'rain from 11:00' */ rain: string; /** 0 to 1 */ wet: number; chance: number; gust: number; parts: WindPart[]; /** km/h in their face on the way home, or below nought at their back */ home: number;
  dark: { is: 'before' | 'after'; at: string } | null; warnings: Along['warnings'];
}
const QUARTER = 15 * MIN, /** km/h: less than this is no wind to speak of */ LIGHT = 8, GUSTY = 45, WORST = { yellow: 1, amber: 2, red: 3 } as const;
const isLoop = (line: Line) => apart(line[0]!, line.at(-1)!) < 300;
const forecasts = (r: Riding): Forecast<Hour>[] => r.asked.map((s, i) => ({ at: s.at, hours: r.along.spots[i]?.hours ?? [] }));

/* ---- the wind ---- */
/** The wind as someone riding it meets it, in at most six parts: each a stretch where it blows on them much the same way. */
export function partsOf(r: Riding, start: number): WindPart[] {
  // (each kilometre's is added up as the way it blows, so a stretch that winds about comes to what it came to)
  interface Part { from: number; to: number; x: number; y: number; blows: number }
  const k = r.distance / (lengthOf(r.line) || 1), all = wind(r.line, forecasts(r), start, r.minutes).map((w): Part => ({ from: w.from * k, to: w.to * k, x: w.against * (w.to - w.from), y: w.across * (w.to - w.from), blows: w.wind * (w.to - w.from) }));
  const isOf = (p: Part): WindPart['is'] => { const c = p.x / (Math.hypot(p.x, p.y) || 1); return c > .5 ? 'against' : c < -.5 ? 'behind' : 'across'; }, join = (a: Part, b: Part): Part => ({ from: a.from, to: b.to, x: a.x + b.x, y: a.y + b.y, blows: a.blows + b.blows });
  const same = () => { for (let i = 1; i < all.length;) if (isOf(all[i - 1]!) === isOf(all[i]!)) all.splice(i - 1, 2, join(all[i - 1]!, all[i]!)); else i++; }, long = (p: Part) => p.to - p.from; same();
  // (the shortest goes in with whichever beside it is more like it)
  while (all.length > 1) { const i = all.reduce((n, p, j) => long(p) < long(all[n]!) ? j : n, 0), p = all[i]!; if (all.length <= 6 && long(p) >= r.distance / 12) break; const like = (q: Part | undefined) => q ? (q.x * p.x + q.y * p.y) / (Math.hypot(q.x, q.y) || 1) : -Infinity, j = like(all[i - 1]) >= like(all[i + 1]) ? i - 1 : i; all.splice(j, 2, join(all[j]!, all[j + 1]!)); same(); }
  return all.map((p) => ({ from: Math.round(p.from), to: Math.round(p.to), is: isOf(p), turn: (Math.atan2(p.y, p.x) * 180 / Math.PI + 540) % 360, speed: Math.round(p.blows / long(p)) }));
}
const mean = (parts: WindPart[]) => { let n = 0, m = 0; for (const p of parts) { n += p.speed * (p.to - p.from); m += p.to - p.from; } return m ? n / m : 0; };
/** "A headwind of 22 km/h for the first 18 km, then behind you." */
export function windSaid(parts: WindPart[], u?: Units): string {
  if (!parts.length) return ''; if (mean(parts) < LIGHT) return 'Little wind.';
  const far = (p: WindPart) => distance(p.to - p.from, u), name = (p: WindPart) => p.is === 'behind' ? 'the wind’s behind you' : `a ${p.is === 'against' ? 'headwind' : 'crosswind'} of ${speed(p.speed, u)}`, then = (p: WindPart) => p.is === 'behind' ? 'behind you' : p.is === 'across' ? 'across' : name(p), [a, b, c] = parts as [WindPart, WindPart, WindPart];
  if (parts.length === 1) return `${cap(name(a))} all the way${a.is === 'behind' ? `, ${speed(a.speed, u)}` : ''}.`; if (parts.length === 2) return `${cap(name(a))} for the first ${far(a)}, then ${then(b)}.`; if (parts.length === 3) return `${cap(name(a))} for the first ${far(a)}, then ${then(b)}, and ${then(c)} for the last ${far(c)}.`;
  const total = (is: WindPart['is']) => distance(parts.filter((p) => p.is === is).reduce((n, p) => n + p.to - p.from, 0), u), some = (is: WindPart['is']) => parts.some((p) => p.is === is), into = parts.filter((p) => p.is === 'against').sort((p, q) => (q.to - q.from) - (p.to - p.from))[0];
  const rest = some('behind') ? `Behind you for ${total('behind')}.` : `Across for ${total('across')}.`; if (!into) return `${rest.slice(0, -1)}, and across for ${total('across')}.`;
  return `${parts.filter((p) => p.is === 'against').length > 1 ? `The longest headwind is ${speed(into.speed, u)}` : cap(name(into))} for ${into.from ? `${far(into)}, from ${distance(into.from, u)} in` : `the first ${far(into)}`}. ${rest}`;
}

/* ---- one start ---- */
/** When it's light: at the start in the morning and at the end in the evening, or at the nearest place that says. */
const lightOf = ({ spots }: Pick<Along, 'spots'>) => ({ rise: spots.find((s) => s.rise)?.rise, set: spots.findLast((s) => s.set)?.set });
export function lookAt(r: Riding, start: number): Look {
  const all = forecasts(r), { zone, spots, warnings } = r.along, end = start + r.minutes * MIN, n = Math.max(1, Math.ceil(r.minutes / 15)), hours = Array.from({ length: n }, (_, i) => hourAt(all, r.distance * i / n, start + i * QUARTER)), had = hours.filter((h) => h !== null), temps = had.map((h) => h.temp);
  const wet = hours.map((h) => !!h?.rain), first = wet.indexOf(true), last = wet.lastIndexOf(true), share = wet.filter(Boolean).length / n, chance = Math.max(0, ...had.map((h) => h.chance ?? 0)), when = (i: number) => timeAt(zone, start + i * QUARTER), falls = had.filter((h) => h.rain).map((h) => h.sky), what = falls.includes('storm') ? 'storms' : falls.filter((s) => s === 'snow').length * 2 > falls.length ? 'snow' : 'rain', whole = wet.slice(first, last + 1).every(Boolean);
  const rain = first < 0 ? chance >= 40 ? `${chanceOf(chance)} of rain` : 'dry' : !whole ? `${what} on and off` : first === 0 ? last === n - 1 ? `${what} all the way` : `${what} until ${when(last + 1)}` : last === n - 1 ? `${what} from ${when(first)}` : `${what} from ${when(first)} to ${when(last + 1)}`;
  const parts = partsOf(r, start), k = r.distance / (lengthOf(r.line) || 1), later = wind(r.line, all, start, r.minutes).filter((w) => !isLoop(r.line) || w.from * k >= r.distance / 2), { rise, set } = lightOf(r.along);
  return {
    start, end, time: timeAt(zone, start), known: had.length * 2 >= n, whole: had.length === n, temps: temps.length ? [Math.min(...temps), Math.max(...temps)] : null, rain, wet: share, chance, gust: Math.max(0, ...had.map((h) => h.gust ?? 0)), parts, home: later.reduce((m, w) => m + w.against, 0) / (later.length || 1),
    dark: set && end > Date.parse(set) ? { is: 'after', at: timeAt(zone, set) } : rise && start < Date.parse(rise) ? { is: 'before', at: timeAt(zone, rise) } : null, warnings: warnings.filter((w) => Date.parse(w.from) < end && (!w.to || Date.parse(w.to) > start)),
  };
}
/** What they'd miss. */
export const clashOf = (r: Pick<Riding, 'busy'>, l: Pick<Look, 'start' | 'end'>): Busy | undefined => r.busy.filter((b) => b.at < l.end && b.until > l.start).sort((a, b) => a.at - b.at)[0];
/** When they'd be done: "back by 11:20", or "there by" when it ends somewhere else. */
export const backSaid = (r: Pick<Riding, 'line' | 'along'>, l: Pick<Look, 'end'>) => `${isLoop(r.line) ? 'back' : 'there'} by ${timeAt(r.along.zone, l.end)}`;
/** "Leave at 09:00: dry, 14°, back by 11:20. A headwind of 22 km/h for the first 18 km, then behind you." */
export function saidOf(r: Riding, l: Look, u?: Units): string {
  if (!l.known || !l.temps) return `Leave at ${l.time}, ${backSaid(r, l)}. There’s no forecast for all of it.`; const [low, high] = l.temps.map((t) => degrees(t, u)) as [string, string];
  return `Leave at ${l.time}: ${l.rain}, ${low === high ? low : `${low} to ${high}`}, ${backSaid(r, l)}. ${windSaid(l.parts, u)}${l.whole ? '' : ' There’s no forecast for all of it.'}`.trimEnd();
}
/** "Sunset is at 15:53. You’d be back at 16:40: take lights." */
export const lightSaid = (r: Riding, l: Look): string | null => !l.dark ? null : l.dark.is === 'after' ? `Sunset is at ${l.dark.at}. You’d be ${isLoop(r.line) ? 'back' : 'there'} at ${timeAt(r.along.zone, l.end)}: take lights.` : `Sunrise is at ${l.dark.at}: take lights to begin with.`;

/* ---- which to choose from ---- */
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, up = (m: number) => Math.ceil(m / 15) * 15, down = (m: number) => Math.floor(m / 15) * 15;
/** From first light to dusk, by the quarter hour, and only from now on; with the ride's own time in it. Null when there's none of it left. */
export function quarters(r: Pick<Riding, 'along'>, day: string, now: number, own?: string): { first: string; last: string } | null {
  const { zone } = r.along, light = lightOf(r.along), at = (i: string | undefined) => i === undefined ? null : minutes(timeAt(zone, i)), rise = at(light.rise), set = at(light.set), begun = now - Date.parse(instantOn(zone, day, '00:00')), sofar = begun < 0 ? 0 : begun >= 24 * 60 * MIN ? 24 * 60 : up(Math.ceil((minutes(timeAt(zone, now)) * MIN + begun % MIN) / MIN)), mine = own === undefined || minutes(own) < sofar ? null : minutes(own);
  let first = Math.max(sofar, rise === null || set === null ? 360 : up(Math.max(0, rise - 30))), last = rise === null || set === null ? 1260 : down(set); if (mine !== null) { if (first > last) first = last = down(mine); first = Math.min(first, down(mine)); last = Math.max(last, Math.min(1425, up(mine))); } first = Math.max(first, sofar);
  return first > last ? null : { first: clock(first), last: clock(last) };
}
/** Every quarter hour between two times, as ms. */
export function startsOf(r: Pick<Riding, 'along'>, { first, last }: { first: string; last: string }): number[] { const out: number[] = []; for (let m = minutes(first); m <= minutes(last); m += 15) out.push(Date.parse(instantOn(r.along.zone, r.along.day, clock(m)))); return out; }
/** Up to three, the best first and an hour apart. As in the older InFlite: warnings, the dark, rain, gusts, what's in the diary, then the wind on the way
 *  home; and with nothing between them, the nearest to when they meant to go. None on a day with a red warning over all of it. */
export function bestOf(r: Riding, range: { first: string; last: string }, near = '10:00'): Look[] {
  const rank = (l: Look) => [Math.max(0, ...l.warnings.map((w) => WORST[w.level])), l.dark ? 1 : 0, l.wet ? Math.ceil(l.wet * 4) : l.chance >= 40 ? .5 : 0, l.gust < GUSTY ? 0 : l.gust < 60 ? 1 : l.gust < 75 ? 2 : 3, clashOf(r, l) ? 1 : 0, Math.round(l.home / LIGHT), Math.abs(minutes(l.time) - minutes(near)), l.start];
  const all = startsOf(r, range).map((s) => lookAt(r, s)).filter((l) => l.known).map((l) => ({ l, by: rank(l) })).sort((a, b) => { const i = a.by.findIndex((n, j) => n !== b.by[j]); return i < 0 ? 0 : a.by[i]! - b.by[i]!; }), top = all[0]?.by, out: Look[] = []; if (!top || top[0] === WORST.red) return [];
  for (const { l, by } of all) if (out.length < 3 && by[0] === top[0] && by[1] === top[1] && by[2]! <= top[2]! + 1 && out.every((o) => Math.abs(o.start - l.start) >= 60 * MIN)) out.push(l); return out;
}
/** "09:15, dry and the wind behind you home" */
export function bestSaid(r: Riding, l: Look, u?: Units): string {
  const home = isLoop(r.line) ? ' home' : ''; return `${l.time}, ${l.rain}${l.gust >= GUSTY ? `, with gusts of ${speed(l.gust, u)}` : !l.parts.length ? '' : mean(l.parts) < LIGHT ? ' with little wind' : l.home <= -LIGHT ? ` and the wind behind you${home}` : l.home >= LIGHT ? `, with a headwind${home}` : ''}`;
}
/** The day a forecast for `day` can first be had: they move on a day at a time. */
export const comesInto = (day: string, today: string, until: string): string => addDays(today, Math.max(1, daysFrom(until, day)));
