// The words for good times to be outside, for what's changed since yesterday, and for the time of year. Pure.
import type { AnswerOf } from '@inflite/contract';
import type { GlyphName } from '@inflite/ui';
import { speed, inSpeed, warmth, type Units } from '../../parts/sky.ts';
import { DAY, MIN, cap, count, dayAt, dayShort, listOf, timeAt } from '../../parts/words.ts';

export type More = AnswerOf<'weather.more'>; export type Outing = More['none'][number]; export type Also = More['also'][number]['what']; type Normal = NonNullable<More['normal']>;
/** What each is called: by itself, and after "Nothing good for". The rest is what it's looked for in, as core has it (services/core/src/weather/times.ts: a test
 *  holds these to that): how warm it feels in °C, the wind in km/h, whether a shower spoils it, how many hours it takes, and between which. `late`: after dark too. */
export const OUTINGS: Record<Outing, { name: string; a: string; glyph: GlyphName; feels: [number, number]; wind: [number, number]; rain: 'dry' | 'light'; hours: number; from: number; to: number; late?: true }> = {
  run: { name: 'Run', a: 'a run', glyph: 'fitness', feels: [6, 16], wind: [0, 25], rain: 'dry', hours: 1, from: 6, to: 21 }, walk: { name: 'Walk', a: 'a walk', glyph: 'shoes', feels: [10, 22], wind: [0, 30], rain: 'dry', hours: 2, from: 7, to: 20 },
  ride: { name: 'Ride', a: 'a ride', glyph: 'bike', feels: [9, 22], wind: [0, 20], rain: 'dry', hours: 2, from: 6, to: 20 }, golf: { name: 'Golf', a: 'golf', glyph: 'flag', feels: [10, 24], wind: [0, 25], rain: 'dry', hours: 4, from: 7, to: 19 },
  sail: { name: 'Sail', a: 'a sail', glyph: 'wind', feels: [12, 26], wind: [12, 35], rain: 'light', hours: 3, from: 8, to: 19 }, garden: { name: 'Gardening', a: 'gardening', glyph: 'sun', feels: [8, 25], wind: [0, 30], rain: 'dry', hours: 2, from: 8, to: 19 },
  tennis: { name: 'Tennis', a: 'tennis', glyph: 'record', feels: [10, 28], wind: [0, 20], rain: 'dry', hours: 1, from: 7, to: 21 }, hike: { name: 'Hike', a: 'a hike', glyph: 'route', feels: [5, 20], wind: [0, 35], rain: 'light', hours: 4, from: 7, to: 19 },
  bbq: { name: 'Barbecue', a: 'a barbecue', glyph: 'people', feels: [15, 30], wind: [0, 25], rain: 'dry', hours: 3, from: 16, to: 22, late: true }, swim: { name: 'Swim', a: 'a swim', glyph: 'waves', feels: [18, 32], wind: [0, 25], rain: 'light', hours: 1, from: 7, to: 20 },
};
/** `title`: what it's called once it's in someone's day. */
export const ALSO: Record<Also, { name: string; title: string; glyph: GlyphName; looks: string }> = {
  washing: { name: 'Drying washing outside', title: 'Washing out to dry', glyph: 'wind', looks: 'Three dry hours or more in daylight, the drier and breezier the better' }, stars: { name: 'Clear skies for stars', title: 'Stars', glyph: 'moon', looks: 'Two clear, dark hours before 03:00, with the moon out of the way if it can be' }, sunset: { name: 'A colourful sunset', title: 'Sunset', glyph: 'sunrise', looks: 'High cloud to catch the light, and none low down to hide it' },
};
export const outings = Object.keys(OUTINGS) as Outing[], alsos = Object.keys(ALSO) as Also[];
const oclock = (h: number) => `${String(h).padStart(2, '0')}:00`;
/** "An hour that feels like 6° to 16°, dry, with wind under 25 km/h, from 06:00 to 21:00 in daylight" */
export function looksFor(what: Outing, u: Units): string {
  const o = OUTINGS[what], [least, most] = o.wind; return `${o.hours === 1 ? 'An hour that feels' : `${count(o.hours, 'hour')} that feel`} like ${warmth(o.feels[0], u)} to ${warmth(o.feels[1], u)}, ${o.rain === 'dry' ? 'dry' : 'with a shower at most'}, ${o.rain === 'dry' ? 'with' : 'and'} wind ${least ? `of ${Math.round(inSpeed(least, u))} to ${speed(most, u)}` : `under ${speed(most, u)}`}, from ${oclock(o.from)} to ${oclock(o.to)}${o.late ? '' : ' in daylight'}`;
}

/** One good time, whatever it's for. */
export interface Good { key: Outing | Also; name: string; title: string; glyph: GlyphName; from: string; to?: string; how?: More['best'][number]['how']; say: string; looks: string }
/** Those there still are: what's been kept a while may have some that are over. */
export function goodOf(m: Pick<More, 'best' | 'also'>, now: number, u: Units): Good[] {
  return [...m.best.map(({ outing, ...x }): Good => ({ ...x, key: outing, name: OUTINGS[outing].name, title: OUTINGS[outing].name, glyph: OUTINGS[outing].glyph, looks: looksFor(outing, u) })), ...m.also.map(({ what, ...x }): Good => ({ ...x, key: what, ...ALSO[what] }))].filter((x) => Date.parse(x.to ?? x.from) > now);
}
/** Whether what was worked out `at` still covers the next two days. After that it can say what's good on one, and no longer that there's nothing else. */
export const covers = (at: number, now: number) => now - at < DAY / 2;
export const HOW: Record<NonNullable<Good['how']>, string> = { great: 'Great', good: 'Good', fair: 'Fair' };
/** "Tomorrow, 07:00 to 08:00", "Now, until 08:00", "Today at 15:55" */
export function whenOf(g: Pick<Good, 'from' | 'to'>, zone: string, now: number): string {
  if (g.to && Date.parse(g.from) <= now) return `Now, until ${timeAt(zone, g.to)}`; const day = cap(dayShort(dayAt(zone, g.from), dayAt(zone, now)));
  return g.to ? `${day}, ${timeAt(zone, g.from)} to ${timeAt(zone, g.to)}` : `${day} at ${timeAt(zone, g.from)}`;
}
/** "Nothing good for golf or a swim in the next two days." */
export const noneSays = (none: Outing[]) => none.length ? `Nothing good for ${listOf(none.map((x) => OUTINGS[x].a), 'or')} in the next two days.` : '';
/** What goes in someone's day: a sunset is a moment, so it's from a little before it. */
export const eventOf = (g: Good, where?: string) => { const from = Date.parse(g.from), iso = (t: number) => new Date(t).toISOString(); return { type: 'event' as const, title: g.title, starts: g.to ? iso(from) : iso(from - 30 * MIN), ends: g.to ? iso(Date.parse(g.to)) : iso(from + 15 * MIN), data: where ? { location: where.slice(0, 300) } : {} }; };

/* ---- since yesterday, and the time of year ---- */
/** "Since yesterday: tomorrow looks drier" and "warmer than usual" are about the day they were said on, so nothing of them's said once that's over, by however little. */
export const changedOf = (m: More, at: number, zone: string, now: number) => { const c = m.changed, first = c?.days[0]; return c && first && dayAt(zone, at) === dayAt(zone, now) && first.date >= dayAt(zone, now) ? { ...c, days: c.days.filter((d) => d.date >= dayAt(zone, now)).sort((a, b) => a.date.localeCompare(b.date)) } : null; };
/** "What the forecast says now, against what it said on Monday." */
export const againstSays = (since: string) => `What the forecast says now, against what it said ${/^[A-Z]/.test(since) ? 'on ' : ''}${since}.`;
export const normalOf = (m: More, at: number, zone: string, now: number): Normal | null => m.normal && dayAt(zone, at) === dayAt(zone, now) && m.normal.date >= dayAt(zone, now) ? m.normal : null;
const rainy = (wet: number) => { const n = Math.round(wet * 10); return n < 1 ? 'It hardly ever rains.' : n > 9 ? 'It rains nearly every day.' : `It rains on about ${count(n, 'day')} in 10.`; };
/** "The high’s usually 5° to 11°. It rains on about 4 days in 10. Warmest 15° in 2015, coldest −6° in 2010. From 30 years, 1996 to 2025." */
export const usualSays = (n: Normal, u: Units) => `The high’s usually ${warmth(n.usual.low, u)} to ${warmth(n.usual.high, u)}. ${rainy(n.wet)}${n.record ? ` Warmest ${warmth(n.record.high.temp, u)} in ${n.record.high.year}, coldest ${warmth(n.record.low.temp, u)} in ${n.record.low.year}.` : ''} From ${count(n.to - n.from + 1, 'year')}, ${n.from} to ${n.to}.`;
/** What the bar runs between: as far again on either side of what's usual. */
export const aroundUsual = ({ usual: { low, high } }: Normal) => { const by = Math.max(high - low, 3); return { from: low - by, to: high + by }; };

/* ---- how close it's been ---- */
/** "1.2°": a difference, so in Fahrenheit it's only made bigger. */
const apart = (c: number, u: Units) => `${(u.temp === 'f' ? c * 1.8 : c).toFixed(1).replace(/\.0$/, '')}°`;
export function recordSays(r: NonNullable<AnswerOf<'weather.record'>['record']>, u: Units): { title: string; text: string } {
  const by = Math.max(r.high, r.low), near = by < 1 ? 'Very close lately' : by < 2 ? 'Close lately' : by < 3 ? 'A little out lately' : 'Some way out lately', far = u.distance === 'mi' ? count(Math.max(1, Math.round(r.km / 1.609)), 'mile') : `${Math.max(1, r.km)} km`;
  return { title: near, text: `Over ${count(r.days, 'day')}, the day before’s forecast was out by ${apart(r.high, u)} for the high and ${apart(r.low, u)} for the low on average, going by the reports from ${r.station}, ${far} away.` };
}
