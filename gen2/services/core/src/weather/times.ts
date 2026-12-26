// Good times to be outside: the best stretch of the next two days for each thing someone likes to do, and when the washing
// would dry, the stars show and a sunset light up. Pure: it's given the forecast, and asks nothing.
import type { AnswerOf } from '@inflite/contract';
import { iso } from '@inflite/server';
import { cap, count, listOf } from '../views/say.ts';
import { DAY, HOUR, MIN, addDays, dayAt } from '../views/when.ts';
import type { Finer, Forecast, Hour, Water } from './forecast.ts';
import { what as falls } from './say.ts';
import { light, moonAt, sunAt, type Point } from './sun.ts';
import { chanceOf, warmth, wavesOf, type Reads } from './units.ts';

type More = AnswerOf<'weather.more'>;
export type Outing = More['none'][number]; export type Also = More['also'][number]['what'];
/** What each is best in, as it feels, in °C and km/h. `rain`: light, when a shower doesn't spoil it. `hours`: how long it takes. `from` and `to`: the hours of the day it can be in. `late`: it needn't be light. */
export interface Limits { feels: [number, number]; wind: [number, number]; gust: number; rain: 'dry' | 'light'; hours: number; from: number; to: number; late?: true }
export const OUTINGS: Record<Outing, Limits> = {
  run: { feels: [6, 16], wind: [0, 25], gust: 45, rain: 'dry', hours: 1, from: 6, to: 21 }, walk: { feels: [10, 22], wind: [0, 30], gust: 50, rain: 'dry', hours: 2, from: 7, to: 20 },
  ride: { feels: [9, 22], wind: [0, 20], gust: 45, rain: 'dry', hours: 2, from: 6, to: 20 }, golf: { feels: [10, 24], wind: [0, 25], gust: 40, rain: 'dry', hours: 4, from: 7, to: 19 },
  sail: { feels: [12, 26], wind: [12, 35], gust: 45, rain: 'light', hours: 3, from: 8, to: 19 }, garden: { feels: [8, 25], wind: [0, 30], gust: 50, rain: 'dry', hours: 2, from: 8, to: 19 },
  tennis: { feels: [10, 28], wind: [0, 20], gust: 35, rain: 'dry', hours: 1, from: 7, to: 21 }, hike: { feels: [5, 20], wind: [0, 35], gust: 55, rain: 'light', hours: 4, from: 7, to: 19 },
  bbq: { feels: [15, 30], wind: [0, 25], gust: 40, rain: 'dry', hours: 3, from: 16, to: 22, late: true }, swim: { feels: [18, 32], wind: [0, 25], gust: 40, rain: 'light', hours: 1, from: 7, to: 20 },
};
/** What's looked for until someone says. */
export const USUAL: Outing[] = ['run', 'walk', 'ride'];

const hold = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v)), when = (h: Hour) => Date.parse(h.at), clock = (h: Hour) => Number(h.time.slice(0, 2)), wet = (h: Hour) => h.rain || h.sky === 'storm';
const mean = (all: (number | null | undefined)[]) => { const v = all.filter((x) => typeof x === 'number'); return v.length ? v.reduce((n, x) => n + x, 0) / v.length : null; };
interface Sea { temp?: number | null | undefined; wave?: number | null | undefined }
/** How good an hour is for something, from 0 to 1, given the hour before it and the sea. How likely it is to stay dry is a whole stretch's business, not an hour's. */
export function scoreOf(what: Outing, h: Hour, before?: Hour, sea: Sea = {}): number {
  const o = OUTINGS[what], feels = h.feels ?? h.temp, [cold, hot] = o.feels, [least, most] = o.wind;
  let s = feels < cold ? hold(1 - (cold - feels) * .09) : feels > hot ? hold(1 - (feels - hot) * .1) : 1;
  if (h.wind < least) s *= hold(h.wind / least, .1); if (h.wind > most) s *= hold(1 - (h.wind - most) / 15, .2); if ((h.gust ?? 0) > o.gust) s *= .5;
  if (o.rain === 'dry') s *= wet(h) ? 0 : before && wet(before) ? .85 : 1; else if (wet(h)) s *= h.mm < 1 && h.sky !== 'storm' ? .75 : .2;
  if (what === 'run' && (h.uv ?? 0) > 6) s *= .85;
  // (a swim is as warm as the water, and neither that nor a sail wants big waves)
  if (what === 'swim' && typeof sea.temp === 'number') s *= sea.temp >= 17 ? 1 : sea.temp >= 14 ? .8 : sea.temp >= 11 ? .55 : .3;
  if (what === 'swim' && (sea.wave ?? 0) > .8) s *= hold(1 - (sea.wave! - .8) / 1.2, .3); if (what === 'sail' && (sea.wave ?? 0) > 2) s *= hold(1 - (sea.wave! - 2) / 1.5, .2);
  return hold(s);
}
const seaAt = (water: Water | null, h: Hour): Sea => { const w = water?.find(([t]) => t === when(h)); return { temp: w?.[1], wave: w?.[2] }; };

interface Stretch { from: number; to: number; score: number; hours: Hour[]; dry: number }
/** The best stretch for it in the next two days, and never one with thunder in it, whatever else it's like. A stretch is as good as its hours, held back by its worst one and by the chance that it rains, and sooner is a little better. */
export function bestFor(what: Outing, hours: Hour[], now: number, spot: Point, water: Water | null = null): Stretch | null {
  const o = OUTINGS[what], i0 = hours.findIndex((h) => when(h) + HOUR > now), ahead = i0 < 0 ? [] : hours.slice(i0, i0 + 48).filter((h) => when(h) >= now - 30 * MIN && clock(h) >= o.from && clock(h) + 1 <= o.to && (o.late || light(when(h) + 30 * MIN, spot))); let best: Stretch & { rank: number } | null = null;
  for (let i = 0; i + o.hours <= ahead.length; i++) {
    const its = ahead.slice(i, i + o.hours), first = its[0]!, last = its[its.length - 1]!; if (when(last) - when(first) !== (o.hours - 1) * HOUR || its.some((h) => h.sky === 'storm' || (o.rain === 'dry' && wet(h)))) continue;
    const each = its.map((h) => scoreOf(what, h, hours[hours.indexOf(h) - 1], seaAt(water, h))), dry = 1 - Math.max(...its.map((h) => h.chance ?? 0)) / 100;
    // (where a shower doesn't spoil it, the chance of one hardly does either)
    const score = (.7 * mean(each)! + .3 * Math.min(...each)) * (o.rain === 'dry' ? dry : .8 + .2 * dry), rank = score - Math.max(0, when(first) - now) / DAY * .04;
    if (!best || rank > best.rank) best = { from: when(first), to: when(last) + HOUR, score, hours: its, dry, rank };
  }
  return best;
}
const how = (s: number) => s >= .8 ? 'great' : s >= .6 ? 'good' : s >= .4 ? 'fair' : null;
/** "11°, dry, a light wind." */
function sayStretch(what: Outing, s: Stretch, o: Reads, water: Water | null): string {
  const wind = mean(s.hours.map((h) => h.wind))!, sea = s.hours.map((h) => seaAt(water, h)), warm = what === 'swim' ? mean(sea.map((x) => x.temp)) : null, waves = what === 'sail' ? sea.flatMap((x) => typeof x.wave === 'number' ? [x.wave] : []) : [];
  return `${[warmth(mean(s.hours.map((h) => h.temp))!, o), s.hours.some(wet) ? `${s.hours.some((h) => h.mm >= 1) ? 'some' : 'light'} ${falls(s.hours.filter(wet))}` : s.dry >= .9 ? 'dry' : `${chanceOf(100 - s.dry * 100)} of rain`, wind < 12 ? 'a light wind' : wind < 25 ? 'a breeze' : 'windy', ...(warm === null ? [] : [`the sea ${warmth(warm, o)}`]), ...(waves.length ? [`waves of ${wavesOf(Math.max(...waves), o)}`] : [])].join(', ')}.`;
}
/** The best time for each, the best of them first; and those with nothing fit in the next two days. */
export function goodTimes(f: Pick<Forecast, 'hours'>, spot: Point, now: number, wanted: Outing[], o: Reads, water: Water | null = null): Pick<More, 'best' | 'none'> {
  const best: More['best'] = [], none: Outing[] = [], order = ['great', 'good', 'fair'];
  for (const outing of wanted) { const s = bestFor(outing, f.hours, now, spot, water), well = s && how(s.score); if (s && well) best.push({ outing, from: iso(s.from), to: iso(s.to), how: well, say: sayStretch(outing, s, o, water) }); else none.push(outing); }
  return { best: best.sort((a, b) => order.indexOf(a.how) - order.indexOf(b.how) || a.from.localeCompare(b.from)), none };
}

/* ---- the washing, the stars and a sunset ---- */
type Told = More['also'][number]; type Fine = { [K in Exclude<keyof Finer, 'from'>]: number | null };
const fineAt = (x: Finer, t: number): Fine => { const i = Math.floor((t - x.from) / HOUR), of = (k: keyof Fine) => x[k][i] ?? null; return { thirst: of('thirst'), cloud: of('cloud'), low: of('low'), mid: of('mid'), high: of('high'), seen: of('seen'), sun: of('sun') }; };
/** The best dry spell for the washing, today or tomorrow, of three hours or more: the thirstier the air, the more wind and the more sun, the better. */
function washing(f: Pick<Forecast, 'hours' | 'zone'>, x: Finer, spot: Point, now: number): Told | null {
  const today = dayAt(f.zone, now); let best: { score: number; run: Hour[] } | null = null, run: Hour[] = [];
  const done = () => { if (run.length >= 3) { const all = run.map((h) => fineAt(x, when(h))), score = (hold((mean(all.map((a) => a.thirst)) ?? .5) / 1.2) * .45 + hold(mean(run.map((h) => h.wind))! / 20) * .25 + hold((mean(all.map((a) => a.sun)) ?? 1800) / 3600) * .3) * hold(run.length / 6, .5) * 1.15; if (!best || score > best.score) best = { score, run }; } run = []; };
  for (const day of [today, addDays(today, 1)]) { for (const h of f.hours) { const t = when(h); if (t < now || clock(h) < 8 || clock(h) >= 19 || dayAt(f.zone, t) !== day) continue; if (light(t + 30 * MIN, spot) && !wet(h) && (h.chance ?? 0) < 35) run.push(h); else done(); } done(); }
  const b = best as { score: number; run: Hour[] } | null; if (!b || b.score < .3) return null; const all = b.run.map((h) => fineAt(x, when(h))), damp = (mean(all.map((a) => a.thirst)) ?? 0) < .8;
  const good = [...(damp ? [] : ['dry air']), ...(mean(b.run.map((h) => h.wind))! >= 10 ? ['a breeze'] : []), ...((mean(all.map((a) => a.sun)) ?? 0) >= 1800 ? ['sunshine'] : [])];
  return { what: 'washing', from: iso(when(b.run[0]!)), to: iso(when(b.run[b.run.length - 1]!) + HOUR), say: `${cap(count(b.run.length, 'dry hour'))}${good.length ? `, with ${listOf(good)}` : ''}${damp ? ', but the air’s damp' : ''}.` };
}
/** The clearest two hours of the next three nights, before three in the morning, with the moon out of the way if it can be. */
function stars(f: Pick<Forecast, 'hours' | 'zone'>, x: Finer, spot: Point, now: number): Told | null {
  // (what's after midnight is still the night before's)
  const nights = new Map<string, Hour[]>(); for (const h of f.hours) { const t = when(h); if (t < now || t > now + 3 * DAY || (clock(h) >= 3 && clock(h) < 15)) continue; const n = dayAt(f.zone, t - 12 * HOUR); nights.set(n, [...nights.get(n) ?? [], h]); }
  let best: { score: number; from: number; cloud: number; lit: number; up: boolean } | null = null;
  for (const night of nights.values()) {
    // (as dark as it gets there: near midsummer that isn't quite, and further north it isn't at all)
    const sun = night.map((h) => Math.max(sunAt(when(h), spot), sunAt(when(h) + HOUR, spot))), limit = Math.min(...sun) <= -18 ? -18 : -12, dark = night.filter((_, i) => sun[i]! <= limit);
    dark.forEach((a, i) => {
      const b = dark[i + 1]; if (!b || when(b) - when(a) !== HOUR || wet(a) || wet(b)) return; const p = [fineAt(x, when(a)), fineAt(x, when(b))], cloud = mean(p.map((q) => q.cloud)); if (cloud === null) return;
      const moon = moonAt(when(b), spot), up = moon.high > 0, score = hold(1 - cloud / 60) * (up ? 1 - moon.lit * .6 : 1) * ((mean(p.map((q) => q.seen)) ?? 2e4) < 1e4 ? .7 : 1);
      if (!best || score > best.score + .02) best = { score, from: when(a), cloud, lit: moon.lit, up };
    });
  }
  const b = best as { score: number; from: number; cloud: number; lit: number; up: boolean } | null; if (!b || b.score < .5) return null;
  return { what: 'stars', from: iso(b.from), to: iso(b.from + 2 * HOUR), say: `${b.cloud < 15 ? 'Clear skies' : 'Mostly clear'}, and ${b.lit < .03 ? 'no moon' : b.up ? `the moon’s up, ${Math.round(b.lit * 100)}% lit` : 'the moon’s down'}.` };
}
/** How a sunset would look, from 0 to 1: high cloud catches the colour, and low cloud and rain are in the way of it. */
export function glow(x: Fine, rain: boolean): number {
  if (rain) return .05; const catches = hold((x.high ?? 0) / 100 * 1.1 + (x.mid ?? 0) / 100 * .7);
  return hold((.35 + .65 * Math.min(1, catches * 1.6)) * (catches < .15 ? .45 : catches > .85 ? .55 : 1) * (1 - (x.low ?? 0) / 100 * .9));
}
/** Tonight's or tomorrow's sunset, if it should be worth looking up for. */
function sunset(f: Pick<Forecast, 'hours' | 'days'>, x: Finer, now: number): Told | null {
  const all = f.days.flatMap((d) => { const t = d.sunset ? Date.parse(d.sunset) : 0; if (t < now || t > now + 36 * HOUR) return []; const at = t - 30 * MIN, h = f.hours.find((y) => when(y) <= at && at < when(y) + HOUR), fine = fineAt(x, at); return h && fine.high !== null ? [{ t, s: glow(fine, wet(h)) }] : []; }).slice(0, 2);
  const [a, b] = all, best = a && b && b.s > a.s + .1 ? b : a; return best && best.s >= .5 ? { what: 'sunset', from: iso(best.t), say: best.s >= .75 ? 'High cloud to catch the light.' : 'Some high cloud to catch the light.' } : null;
}
/** When each of these is worth it. One that isn't is left out: its name promises a dry spell, clear skies or some colour. */
export function alsoGood(f: Pick<Forecast, 'hours' | 'days' | 'zone'>, x: Finer, spot: Point, now: number, wanted: Also[]): More['also'] {
  return wanted.flatMap((w) => { const t = w === 'washing' ? washing(f, x, spot, now) : w === 'stars' ? stars(f, x, spot, now) : sunset(f, x, now); return t ? [t] : []; });
}
