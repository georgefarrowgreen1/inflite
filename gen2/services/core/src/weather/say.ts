// The weather in words: what an hour, a day or something outdoors is told by, and what those words are said in.
import type { AnswerOf, UnitsKept } from '@inflite/contract';
import { cap } from '../views/say.ts';
import { HOUR, MIN } from '../views/when.ts';
import type { Forecast, Hour } from './forecast.ts';
import { warmth } from './units.ts';

export type Soon = AnswerOf<'weather.get'>['soon'];
/** Enough in a quarter of an hour to get you wet, which is as little as the app says rain for (app/src/parts/sky.ts). */
export const FALLS = .05, QUARTER = 15 * MIN;
export const what = (hours: Hour[]) => hours.some((h) => h.sky === 'snow') ? 'snow' : 'rain';
/** When it falls in a wet hour. Where that's known by the quarter (`soon`, from the one it is now) it's only the wet ones, and what's before or after those known goes with the nearest. */
function falling(h: Hour, soon: Soon): { from: number; to: number; exact: boolean }[] {
  const t = Date.parse(h.at), its = soon.map((s) => ({ at: Date.parse(s.at), wet: s.mm >= FALLS })).filter((s) => s.at >= t && s.at < t + HOUR), last = its[its.length - 1]; if (!last) return [{ from: t, to: t + HOUR, exact: false }];
  const out = its.filter((s) => s.wet).map((s) => ({ from: s === its[0] ? t : s.at, to: s === last ? t + HOUR : s.at + QUARTER, exact: true })), known = last.at + QUARTER;
  return out.length ? out : [{ from: known < t + HOUR ? known : t, to: t + HOUR, exact: false }];
}
/** Runs of wet hours. A dry hour between two showers doesn't end them; nor, where it's known by the quarter, does a dry quarter. */
export function spells(hours: Hour[], soon: Soon = []): { from: number; to: number; hours: Hour[] }[] {
  const out: { from: number; to: number; exact: boolean; hours: Hour[] }[] = [];
  for (const h of hours) if (h.rain) for (const x of falling(h, soon)) { const last = out[out.length - 1]; if (last && x.from - last.to <= (x.exact && last.exact ? QUARTER : HOUR)) { last.to = x.to; last.exact = x.exact; if (!last.hours.includes(h)) last.hours.push(h); } else out.push({ ...x, hours: [h] }); }
  return out;
}
/** What the clocks there say at any moment of these hours: the hour it's in, and the minutes since. */
function timeOf(hours: Hour[], at: number): string { const h = hours.findLast((x) => Date.parse(x.at) <= at) ?? hours[0]!, [a, b] = h.time.split(':').map(Number) as [number, number], m = a * 60 + b + Math.round((at - Date.parse(h.at)) / 60e3); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
/** "Dry until 17:00, then rain." `rest` is what's being talked about: "all day", "tonight". */
export function sayRain(hours: Hour[], rest: string, soon: Soon = []): string {
  const wet = spells(hours, soon), a = wet[0], end = Date.parse(hours[hours.length - 1]!.at) + HOUR; if (!a) return `Dry ${rest}.`;
  const w = what(a.hours), from = timeOf(hours, a.from), until = a.to < end ? timeOf(hours, a.to) : undefined, now = a.from <= Date.parse(hours[0]!.at);
  if (wet.length > 2 || (wet.length === 2 && now)) return `${cap(w)} on and off${now ? '' : ` from ${from}`}.`;
  if (now) return until ? `${cap(w)} until ${until}.` : `${cap(w)} ${rest}.`;
  return until ? `${cap(w)} from ${from} to ${until}.` : `Dry until ${from}, then ${w}.`;
}
/** What the sentences are said in. Every number stays in °C and km/h. */
export type Said = Pick<UnitsKept, 'temp' | 'speed'>;
export const METRIC: Said = { temp: 'c', speed: 'kmh' }, SPEEDS: Record<Said['speed'], [number, string]> = { kmh: [1, 'km/h'], mph: [.621371, 'mph'], ms: [1 / 3.6, 'm/s'], kn: [.539957, 'knots'] };
/** "Dry until 17:00, then rain. High 12°." `whole`: this is all of a day, not what's left of one. */
export function sayHours(hours: Hour[], whole: boolean, o: Said = METRIC, soon: Soon = []): string {
  if (!hours.length) return ''; const late = !whole && Number(hours[0]!.time.slice(0, 2)) >= 17, temps = hours.map((h) => h.temp), gust = Math.max(...hours.map((h) => h.gust ?? 0)), [by, unit] = SPEEDS[o.speed];
  return `${sayRain(hours, whole ? 'all day' : late ? 'tonight' : 'for the rest of the day', soon)} ${late ? `Down to ${warmth(Math.min(...temps), o)}` : `High ${warmth(Math.max(...temps), o)}`}.${gust >= 60 ? ` Gusts of ${Math.round(gust * by)} ${unit}.` : ''}`;
}
/** What the weather means for something outdoors: "Rain from 17:00", "Dry until 14:00", or nothing when it isn't known. `o`: what whoever it's for reads, or the usual. */
export function outdoors(hours: Hour[], starts: number, ends: number, o?: Said | null): { say: string; rain: boolean } | null {
  const over = (h: Hour) => { const t = Date.parse(h.at); return t < ends && t + HOUR > starts; }, mine = hours.filter(over); if (!mine.length || Date.parse(mine[0]!.at) > starts) return null;
  const wet = mine.find((h) => h.rain);
  if (wet) { const w = what(mine), t = Date.parse(wet.at); return { rain: true, say: t <= starts ? `Expect ${w}` : `${cap(w)} from ${wet.time}` }; }
  // (only while it's still the day it ends on: by itself, "until 05:00" is never tomorrow's)
  const night = (h: Hour) => Date.parse(h.at) - Number(h.time.slice(0, 2)) * HOUR, last = night(mine[mine.length - 1]!), next = hours.find((h) => h.rain && Date.parse(h.at) >= ends && night(h) - last < 12 * HOUR);
  return { rain: false, say: next ? `Dry until ${next.time}` : `Dry, ${warmth(mine.reduce((n, h) => n + h.temp, 0) / mine.length, o ?? METRIC)}${Math.max(...mine.map((h) => h.gust ?? 0)) >= 45 ? ' and windy' : ''}` };
}
/** A day's own strip: what's left of today, and at least the next twelve hours; all of any other day.
 *  The hours are metric, as every figure sent is; the sentence is in what whoever it's for reads (`o`). */
export function strip(f: Forecast, from: number, to: number, now: number, o?: Said | null): { hours: Hour[]; say: string } | null {
  const inside = f.hours.filter((h) => { const t = Date.parse(h.at); return t < to && t + HOUR > from; }); if (!inside.length) return null;
  const reads = o ?? METRIC; if (now < from || now >= to) return { hours: inside, say: sayHours(inside.filter((h) => h.time >= '06:00' && h.time < '22:00'), true, reads, f.soon) };
  const left = inside.filter((h) => Date.parse(h.at) + HOUR > now), more = f.hours.filter((h) => Date.parse(h.at) + HOUR > now).slice(0, 12);
  return { hours: more.length > left.length ? more : left, say: sayHours(left.length >= 3 ? left : more.slice(0, 6), false, reads, f.soon) };
}
