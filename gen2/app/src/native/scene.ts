// The valley behind a page the app draws: the forecast the page already has, said as what the sky's doing. It means the weather, the time and the season
// where they are, so with no forecast, or one that's too old to be true, there's no valley at all. Pure: the hook that finds it is in ./here.ts.
import type { View as DayOf } from '../parts/days.ts';
import { moonAt, type Fcast, type Hour } from '../parts/sky.ts';
import { HOUR, addDays, dayAt, daysFrom, timeAt } from '../parts/words.ts';
import type { Scene, Sky, View } from './paper.ts';

/** What's known of the weather somewhere on a day, however it was come by. */
export interface Known { zone: string; hours: Hour[]; /** when the sun's up and down that day: null when it isn't */ up: string | null; down: string | null; ground?: number; /** when it was worked out, or this device was last told it, in ms */ since: number; /** south of the equator the year's the other way round */ south?: boolean }
/** Past this a forecast is about some other day's weather, whatever hours it has in it. */
const OLD = 12 * HOUR;
const two = (n: number) => Math.round(n * 100) / 100, within = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** From a day of theirs, as `day.get` gives it. (`at`: when this device was told) Its weather is null when it's hidden, and then so is this. */
export function ofDay(d: Pick<DayOf, 'zone' | 'weather'> | undefined, at: number, lat?: number): Known | null {
  const w = d?.weather; return !w?.day ? null : { zone: d!.zone, hours: w.hours, up: w.day.sunrise ?? null, down: w.day.sunset ?? null, since: w.old ? Date.parse(w.old) : at, ...(w.ground === undefined ? {} : { ground: w.ground }), ...((lat ?? 0) < 0 ? { south: true } : {}) };
}
/** From a forecast for anywhere, on the clocks there: for the day that `when` is in. */
export function ofForecast(f: Fcast | undefined, when: number): Known | null {
  const d = f?.days.find((x) => x.date === dayAt(f.zone, when)); return !f || !d ? null : { zone: f.zone, hours: f.hours, up: d.sunrise ?? null, down: d.sunset ?? null, since: Date.parse(f.updated), ...(f.ground === undefined ? {} : { ground: f.ground }), ...(f.lat < 0 ? { south: true } : {}) };
}

const hourOf = (time: string) => two(Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60);
/** How much of the sky is covered under each word for it. The word is what the page says, so the picture never says another; and an older answer has only the word. */
const COVER: Record<Hour['sky'], [least: number, most: number, usual: number]> = { sun: [0, .3, .1], moon: [0, .3, .1], part: [.3, .7, .45], cloud: [.75, 1, .9], rain: [.65, 1, .9], snow: [.7, 1, .95], storm: [.85, 1, 1], fog: [.4, 1, .7] };
const SEEN: Partial<Record<Hour['sky'], number>> = { fog: .5, snow: 3, storm: 7, rain: 9 };
/** An hour, as the sky it is. What falls is rain unless the page says it's snow, and an hour that's dry in words is dry here. */
export function skyOf(h: Hour, at = hourOf(h.time)): Sky {
  const [least, most, usual] = COVER[h.sky], falls = h.rain || h.sky === 'rain' || h.sky === 'snow' ? Math.max(h.mm, .2) : 0, snow = h.sky === 'snow', see = h.see ?? SEEN[h.sky] ?? 30;
  return { at, cloud: two(within(h.cloud === undefined ? usual : h.cloud / 100, least, most)), rain: snow ? 0 : two(falls), snow: snow ? two(falls) : 0, see: h.sky === 'fog' ? Math.min(see, 1) : see, wind: h.wind, temp: h.temp };
}

const BAD: Record<Hour['sky'], number> = { storm: 6, snow: 5, rain: 4, fog: 3, cloud: 2, part: 1, sun: 0, moon: 0 };
const byWorst = (a: Hour, b: Hour) => BAD[b.sky] - BAD[a.sky] || b.mm - a.mm || (b.cloud ?? 0) - (a.cloud ?? 0);
/** The worst hour of a day's daylight, as its picture. After dark, or where the sun isn't up at all, the worst of what's left of it. Null when there's no forecast for it. */
export function worstOf(d: Pick<DayOf, 'date' | 'zone' | 'weather'> | undefined): Sky | null {
  const w = d?.weather; if (!d || !w) return null; const its = w.hours.filter((h) => dayAt(d.zone, h.at) === d.date), from = w.day?.sunrise ? Date.parse(w.day.sunrise) - HOUR / 2 : NaN, to = w.day?.sunset ? Date.parse(w.day.sunset) - HOUR / 2 : NaN;
  const light = its.filter((h) => { const t = Date.parse(h.at); return t >= from && t <= to; }), worst = (light.length ? light : its).toSorted(byWorst)[0]; return worst ? skyOf(worst) : null;
}
/** A day with no forecast of its own, among others that have one: grey, still and dry, so that it says nothing. */
const PLAIN = { cloud: .5, rain: 0, snow: 0, see: 30, wind: 0 };
/** The seven days of a week side by side, each at its worst. A day that's been, or is past the end of the forecast, is a plain one. Undefined when none of them is known. */
export function weekOf(from: string, days: DayOf[]): Sky[] | undefined {
  const all = Array.from({ length: 7 }, (_, i) => worstOf(days.find((d) => d.date === addDays(from, i)))), some = all.filter((x) => x !== null); if (!some.length) return undefined;
  const temp = two(some.reduce((n, x) => n + x.temp, 0) / some.length); return all.map((x) => x ?? { at: 13, ...PLAIN, temp });
}

/** A day's sky from its morning to its night, a few hours of it, for a picture of all of that day at once. With only the whole day known it's that, all through. */
export function throughOf(d: Pick<DayOf, 'date' | 'zone' | 'weather'>): Sky[] {
  const w = d.weather; if (!w) return []; const its = w.hours.filter((h) => { const n = Number(timeAt(d.zone, h.at).slice(0, 2)); return dayAt(d.zone, h.at) === d.date && n >= 6 && n <= 22 && n % 2 === 0; }); if (its.length > 1) return its.map((h) => skyOf(h, hourOf(timeAt(d.zone, h.at))));
  return w.day ? [allDay(w.day, 13)] : [];
}
/** A whole day said in one, as the sky it is at midday. */
const allDay = ({ sky, high, mm = 1, wind = 0 }: { sky: Hour['sky']; high: number; mm?: number; wind?: number }, at: number): Sky => { const wet = sky === 'rain' || sky === 'snow' || sky === 'storm'; return skyOf({ time: '13:00', at: '', temp: high, sky, label: '', rain: wet, mm: wet ? Math.max(.4, mm / 6) : 0, chance: 0, wind }, at); };
/** All that's forecast from this hour on, as hours after today's midnight: each hour there is, and past those the middle of each day. So a day that's pressed is what's behind the page, at 24 hours a day and thirteen. */
export function onwards(f: Fcast, now: number, its: Hour[] = []): Sky[] {
  const today = dayAt(f.zone, now), nowAt = hourOf(timeAt(f.zone, now)), after = (at: string) => daysFrom(today, dayAt(f.zone, at)) * 24 + hourOf(timeAt(f.zone, at)), its0 = its.filter((h) => !f.hours.some((x) => x.at === h.at)), hours = [...f.hours, ...its0].map((h) => skyOf(h, after(h.at))).filter((s) => its0.length || s.at + 1 > nowAt).sort((a, b) => a.at - b.at), has = new Set(hours.map((s) => Math.floor(s.at / 24)));
  // (a day that's only begun to be forecast by the hour has its middle as well, where that's past the last hour there is of it)
  return [...hours, ...f.days.map((d) => allDay(d, daysFrom(today, d.date) * 24 + 13)).filter((s) => !has.has(Math.floor(s.at / 24)) || !hours.some((h) => Math.floor(h.at / 24) === Math.floor(s.at / 24) && h.at >= s.at))].sort((a, b) => a.at - b.at);
}

/** The valley from `view`, as it is there now, or as it's forecast to be `when` that is. Undefined when it isn't known. */
export function sceneOf(w: Known | null | undefined, view: View, now: number, { when = now, ...more }: Pick<Scene, 'days' | 'climb'> & { when?: number } = {}): Scene | undefined {
  if (!w || now - w.since > OLD) return undefined; now = when; const h = w.hours.find((x) => { const t = Date.parse(x.at); return t <= now && now < t + HOUR; }); if (!h) return undefined;
  const today = dayAt(w.zone, now), [y, m, d] = today.split('-').map(Number) as [number, number, number], month = m - 1 + (d - 1) / new Date(Date.UTC(y, m, 0)).getUTCDate(), light = (at: string | null) => at === null ? null : hourOf(timeAt(w.zone, at));
  // (what's left of that day, for drawing the day through: with an hour or less there's nothing to draw it through)
  const left = w.hours.filter((x) => Date.parse(x.at) + HOUR > now && dayAt(w.zone, x.at) === today), up = light(w.up), down = light(w.down), none = up === null || down === null || up === down;
  // (to five minutes: no light changes sooner, and a page that's the same isn't said again)
  return { view, now: skyOf(h, two(Math.floor(hourOf(timeAt(w.zone, now)) * 12) / 12)), month: two(w.south ? (month + 6) % 12 : month), up: none ? null : up, down: none ? null : down, moon: two(moonAt(now)) % 1, ...(w.ground === undefined ? {} : { ground: w.ground }), ...(left.length > 1 && !more.days ? { hours: left.map((x) => skyOf(x)) } : {}), ...more };
}
