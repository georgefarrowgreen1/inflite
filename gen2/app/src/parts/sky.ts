// The words and readings of the weather: its units, what a figure means, the next few hours, how sure a day is, and what a chart
// is read from. Every number that comes in is metric (°C, km/h, mm, metres, hPa). Pure, but that it knows where a place that was found really is.
import type { AnswerOf, Item } from '@inflite/contract';
import type { GlyphName, ReadPoint } from '@inflite/ui';
import { DAY, HOUR, LOCALE, METRIC, MIN, cap, count, dayAt, dayName, dayShort, daysFrom, degrees, inHeight, inSpeed, inTemp, instantOn, lengthName, listOf, speed, timeAt, type Units } from './words.ts';
export { METRIC, distance as far, inSpeed, inTemp, speed, units, unitsFrom, degrees as warmth, type Units } from './words.ts';

export type Fcast = AnswerOf<'weather.get'>; export type Hour = Fcast['hours'][number]; export type Day = Fcast['days'][number]; type Sure = NonNullable<Day['sure']>;
const trim = (n: number, to = 1) => n.toFixed(to).replace(/\.0+$/, '');

/* ---- units, beside those every screen has (./words.ts) ---- */
const inRain = (mm: number, u: Units) => u.rain === 'in' ? mm / 25.4 : mm, warmth = degrees;
/** "1.4 mm", "0.06 in". A trace is never written as none. */
export const wet = (mm: number, u: Units) => u.rain === 'in' ? mm > 0 && mm < .254 ? 'under 0.01 in' : `${trim(mm / 25.4, 2)} in` : mm > 0 && mm < .1 ? 'under 0.1 mm' : `${mm < 10 ? trim(mm) : Math.round(mm)} mm`;
/** "1,013 hPa", "29.91 inHg", "760 mmHg" */
export const pressure = (hpa: number, u: Units) => u.pressure === 'inhg' ? `${(hpa * .02953).toFixed(2)} inHg` : u.pressure === 'mmhg' ? `${Math.round(hpa * .750062)} mmHg` : `${Math.round(hpa).toLocaleString(LOCALE)} hPa`;
/** How high the sea is: "1.2 m", or "3.9 ft" with miles. */
export const waves = (metres: number, u: Units) => `${trim(inHeight(metres, u))} ${u.distance === 'mi' ? 'ft' : 'm'}`;

/* ---- what a figure means ---- */
const GLYPHS: Record<Hour['sky'], GlyphName> = { sun: 'sun', moon: 'moon', cloud: 'cloud', part: 'part', rain: 'rain', snow: 'snow', storm: 'storm', fog: 'fog' };
export const glyphFor = (sky: Hour['sky']): GlyphName => GLYPHS[sky];
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Where the wind comes from: "the south-west" */
export const wayOf = (dir: number) => `the ${WAYS[Math.round((dir % 360 + 360) % 360 / 45) % 8]!}`;
/** "14 km/h from the south-west, gusts of 26 km/h" */
export const windSays = (h: { wind: number; dir?: number; gust?: number }, u: Units) => Math.round(inSpeed(h.wind, u)) === 0 ? 'Calm' : `${speed(h.wind, u)}${h.dir === undefined ? '' : ` from ${wayOf(h.dir)}`}${h.gust !== undefined && h.gust > h.wind * 1.3 ? `, gusts of ${speed(h.gust, u)}` : ''}`;
const step = (n: number, to: [number, string][], last: string) => to.find(([top]) => n < top)?.[1] ?? last;
export const uvWord = (uv: number) => step(Math.round(uv), [[3, 'low'], [6, 'moderate'], [8, 'high'], [11, 'very high']], 'extreme');
export const uvSays = (uv: number) => step(Math.round(uv), [[3, 'You don’t need protection.'], [6, 'Cover up or use sunscreen around midday.'], [8, 'Use sunscreen, and find shade around midday.']], 'Stay out of the midday sun, and use sunscreen.');
export const airWord = (i: number) => step(i, [[21, 'good'], [41, 'fair'], [61, 'moderate'], [81, 'poor'], [101, 'very poor']], 'extremely poor');
export const airSays = (i: number) => step(i, [[41, 'Fine for being outside.'], [61, 'Fine for most people. Ease off if it bothers your chest.'], [101, 'Go easy outside if you have asthma or a heart condition.']], 'Do less outside, whoever you are.');
export const dampWord = (dew: number) => step(dew, [[10, 'fresh'], [15, 'comfortable'], [18, 'a little humid'], [21, 'humid']], 'very humid');
export const seenWord = (metres: number) => step(metres, [[1000, 'fog'], [4000, 'mist or haze'], [10_000, 'a little haze'], [20_000, 'good']], 'very clear');
export const trendWord = (hpa: number) => Math.abs(hpa) < 1 ? 'steady' : `${Math.abs(hpa) > 3.5 ? `${hpa > 0 ? 'rising' : 'falling'} fast` : hpa > 0 ? 'rising' : 'falling'}`;
const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'], MONTH = 29.530588853;
/** The moon on an evening: its name, and how much of it is lit. Counted from a new moon, so it's good to about half a day. */
export function moonOn(day: string): { name: string; lit: number } { const age = ((Date.parse(`${day}T21:00:00Z`) - Date.UTC(2000, 0, 6, 18, 14)) / DAY % MONTH + MONTH) % MONTH; return { name: PHASES[Math.round(age / MONTH * 8) % 8]!, lit: Math.round((1 - Math.cos(age / MONTH * 2 * Math.PI)) * 50) }; }

/* ---- warnings ---- */
export const LEVELS: Record<Fcast['warnings'][number]['level'], { name: string; means: string }> = {
  yellow: { name: 'Yellow warning', means: 'Yellow means be aware: some people will be affected, so check before you travel.' },
  amber: { name: 'Amber warning', means: 'Amber means be prepared: it’s likely to disrupt plans, and could put people at risk.' },
  red: { name: 'Red warning', means: 'Red means act now: it’s dangerous, and lives are at risk.' } };
/** "Until 21:00", "Tomorrow, 06:00 to 18:00" */
export function spanOf(w: { from: string; to?: string }, zone: string, now: number): string {
  const today = dayAt(zone, now), on = (at: string) => { const d = dayAt(zone, at); return d === today ? '' : dayName(d, today); }, on2 = on(w.from), end = w.to && on(w.to);
  if (Date.parse(w.from) <= now) return w.to ? `Until ${end ? `${inside(end)}, ` : ''}${timeAt(zone, w.to)}` : 'In force until it’s lifted';
  const from = `${on2 || 'Today'}, ${timeAt(zone, w.from)}`; return !w.to ? `From ${inside(from)}` : dayAt(zone, w.to) === dayAt(zone, w.from) ? `${from} to ${timeAt(zone, w.to)}` : `${from} to ${end ? inside(end) : 'today'}, ${timeAt(zone, w.to)}`;
}
/** Today, tomorrow and yesterday lose their capital inside a sentence; the days of the week don't. */
const inside = (s: string) => s.replace(/^(T(?=oday|omorrow)|Y(?=esterday))/, (c) => c.toLowerCase());

/* ---- the next few hours, by the quarter ---- */
const QUARTER = 15 * MIN, FALLS = .05;
/** Whether anything's about to fall, and when it stops. Null when that isn't known. A dry quarter between two wet ones doesn't end it. */
export function soonSays(soon: Fcast['soon'], now: number): { say: string; falls: boolean } | null {
  const left = soon.filter((s) => Date.parse(s.at) + QUARTER > now); if (left.length < 2) return null;
  const falls = left.map((s) => s.mm >= FALLS), last = left[left.length - 1]!, hours = Math.round((Date.parse(last.at) + QUARTER - now) / HOUR), a = falls.indexOf(true); if (a < 0) return { say: hours > 1 ? `No rain forecast for the next ${hours} hours.` : 'No rain forecast for the next hour.', falls: false };
  let z = a; for (let i = a; i < left.length && (falls[i] || falls[i + 1]); i++) if (falls[i]) z = i; const it = left[a]!.snow ? 'snow' : 'rain', from = Date.parse(left[a]!.at), to = Date.parse(left[z]!.at) + QUARTER, ends = z < left.length - 1, end = left[z + 1]?.time, by5 = (t: number) => Math.max(5, Math.round((t - now) / MIN / 5) * 5);
  if (from <= now) return { say: ends ? `${cap(it)} for about ${lengthName(by5(to))}, until ${end}.` : `${cap(it)} for the next ${hours > 1 ? `${hours} hours` : 'hour'} at least.`, falls: true };
  return { say: `${cap(it)} in about ${lengthName(by5(from))}, at ${left[a]!.time}${ends ? `, until ${end}` : ''}.`, falls: true };
}

/** What the radar said of a place, and when: "Drizzle here now.", or where the nearest rain is, or how far there's none. */
export interface Seen { lat: number; lon: number; at: number; says: string }
/** What's falling here now is the radar's to say, for the quarter of an hour after it's looked at: in a sentence, in a word or two, and as a sky. Null when the forecast has it the same way. */
export function radarSays(f: Fcast, seen: Seen | null, now: number): { say: string; label: string; sky: Fcast['now']['sky'] } | null {
  if (!seen || !near(seen, f) || now - seen.at > QUARTER) return null; const here = /^(.+) here now\.$/.exec(seen.says)?.[1], q = f.soon.find((s) => { const t = Date.parse(s.at); return t <= now && now < t + QUARTER; }), falls = q ? q.mm >= FALLS : ['rain', 'snow', 'storm'].includes(f.now.sky);
  if (!!here === falls) return null; if (here) return { say: `The radar shows ${lower(here)} here now, which the forecast missed.`, label: here, sky: /snow|sleet/i.test(here) ? 'snow' : 'rain' };
  return { say: `The radar shows nothing falling here just now, though ${(q ? q.snow : f.now.sky === 'snow') ? 'snow' : 'rain'} was forecast.`, label: 'Dry just now', sky: ['rain', 'snow', 'storm'].includes(f.now.sky) ? 'cloud' : f.now.sky };
}

/* ---- how sure it is ---- */
export const sureWord = (s: Sure) => ({ high: 'Quite sure', medium: 'Fairly sure', low: 'Not sure yet' })[s.level];
/** What the models say about one day: "All 7 models have rain, and highs of 10° to 12°." */
export function modelsSay(s: Sure, u: Units): string {
  const [lo, hi] = s.high.map((t) => warmth(t, u)), rain = s.wet === 0 ? `None of the ${s.models} models has rain` : s.wet === s.models ? `All ${s.models} models have rain` : `${s.wet} of the ${s.models} models ${s.wet === 1 ? 'has' : 'have'} rain`; return `${rain}, and they put the high ${lo === hi ? `at ${lo}` : `between ${lo} and ${hi}`}.`;
}
export const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** The whole forecast's sureness: how far it holds, and the first day it doesn't. Null when no models were read. */
export function sureSays(days: Day[], today: string, u: Units): { say: string; why: string } | null {
  const known = days.filter((d): d is Day & { sure: Sure } => !!d.sure); if (!known.length) return null; const i = known.findIndex((d) => d.sure.level !== 'high'), first = known[i];
  if (!first) return { say: `Quite sure as far as ${dayShort(known[known.length - 1]!.date, today)}.`, why: 'The big weather models agree on how warm it gets and on whether it rains.' };
  const until = known[i - 1]; return { say: until ? `Quite sure as far as ${dayShort(until.date, today)}, less so after that.` : `${sureWord(first.sure)} about ${dayShort(first.date, today)}.`, why: `${cap(dayShort(first.date, today))}: ${lower(modelsSay(first.sure, u))}` };
}

/* ---- charts ---- */
export type What = 'temp' | 'rain' | 'wind';
export interface ChartOf { kind: 'line' | 'bar'; label: string; points: ReadPoint[]; summary: string; format: (n: number) => string; zero: boolean; least: number; names?: [string, string] }
/** "a 20% chance", "an 80% chance" */
export const chanceOf = (n: number) => `${/^(8|11$|18$)/.test(String(n)) ? 'an' : 'a'} ${n}% chance`;
export const rainSays = (h: Pick<Hour, 'rain' | 'mm' | 'chance'>, u: Units) => `${h.mm > 0 ? wet(h.mm, u) : 'Dry'}${h.chance === undefined ? '' : `, ${h.chance}% chance of rain`}`;
/** What a chart of these hours is drawn and read from, in the units someone reads. */
export function chartOf(what: What, hours: Hour[], u: Units, today: string, zone: string): ChartOf {
  const long = hours.length > 30, dayOf = (h: Hour) => dayAt(zone, h.at), top = (of: (h: Hour) => number) => hours.reduce((a, h) => of(h) > of(a) ? h : a, hours[0]!), low = hours.reduce((a, h) => h.temp < a.temp ? h : a, hours[0]!), on = (h: Hour) => { const d = dayShort(dayOf(h), today); return !long ? '' : `${/^(today|tomorrow)$/.test(d) ? '' : 'on '}${d} `; }, when = (h: Hour) => `${long ? `, ${on(h)}` : ' '}at ${h.time}`;
  const said = (h: Hour) => what === 'temp' ? `${warmth(h.temp, u)}${h.feels === undefined || warmth(h.feels, u) === warmth(h.temp, u) ? '' : `, feels like ${warmth(h.feels, u)}`}. ${h.label}.` : what === 'rain' ? `${rainSays(h, u)}. ${h.label}.` : `${windSays(h, u)}.`;
  const value = (h: Hour) => what === 'temp' ? inTemp(h.temp, u) : what === 'rain' ? inRain(h.mm, u) : inSpeed(h.wind, u), gusts = what === 'wind' && hours.every((h) => h.gust !== undefined);
  const points = hours.map((h, i): ReadPoint => ({ at: long ? `${cap(dayShort(dayOf(h), today))}, ${h.time}` : h.time, value: value(h), said: said(h), ...(gusts ? { second: inSpeed(h.gust!, u) } : {}), ...(Number(h.time.slice(0, 2)) % (long ? 12 : 6) === 0 && h.time.endsWith(':00') ? { tick: h.time } : {}), ...(i && dayOf(h) !== dayOf(hours[i - 1]!) ? { start: cap(dayShort(dayOf(h), today)) } : {}) }));
  const total = hours.reduce((n, h) => n + h.mm, 0), warm = top((h) => h.temp), most = top((h) => h.mm), wind = top((h) => h.wind), gust = top((h) => h.gust ?? 0);
  if (what === 'temp') return { kind: 'line', label: 'Temperature by the hour', points, summary: hours.length ? `Highest ${warmth(warm.temp, u)}${when(warm)}. Lowest ${warmth(low.temp, u)}${when(low)}.` : '', format: (n) => degrees(n, METRIC), zero: false, least: u.temp === 'f' ? 12 : 6 };
  if (what === 'rain') return { kind: 'bar', label: 'Rain by the hour', points, summary: total > 0 ? `${cap(wet(total, u))} in all, most of it ${on(most)}at about ${most.time}.` : 'Dry throughout.', format: (n) => trim(n, u.rain === 'in' ? 2 : 1), zero: true, least: u.rain === 'in' ? .08 : 2 };
  return { kind: 'line', label: 'Wind by the hour', points, summary: hours.length ? `Strongest ${speed(wind.wind, u)}${when(wind)}.${gust.gust ? ` Gusts of up to ${speed(gust.gust, u)}${when(gust)}.` : ''}` : '', format: (n) => String(Math.round(n)), zero: true, least: inSpeed(20, u), ...(gusts ? { names: ['Wind', 'Gusts'] as [string, string] } : {}) };
}
/** The next few hours by the quarter, to be read the same way. */
export const soonChart = (soon: Fcast['soon'], u: Units): ChartOf => ({ kind: 'bar', label: 'Rain by the quarter of an hour', zero: true, least: u.rain === 'in' ? .02 : .5, format: (n) => trim(n, u.rain === 'in' ? 2 : 1), summary: `${cap(wet(soon.reduce((n, s) => n + s.mm, 0), u))} in all.`,
  points: soon.map((s) => ({ at: s.time, value: inRain(s.mm, u), said: s.mm > 0 ? `${wet(s.mm, u)} in 15 minutes.` : 'Dry.', ...(s.time.endsWith(':00') ? { tick: s.time } : {}) })) });
/** The same hours as rows. */
export const tableOf = (hours: Hour[], u: Units, today: string, zone: string): { head: string[]; rows: string[][] } => ({ head: ['Time', 'Sky', 'Temperature', 'Rain', 'Wind'],
  rows: hours.map((h, i) => { const d = dayAt(zone, h.at); return [`${hours.length > 30 && (!i || d !== dayAt(zone, hours[i - 1]!.at)) ? `${cap(dayShort(d, today))} ` : ''}${h.time}`, h.label, warmth(h.temp, u), rainSays(h, u).replace(' chance of rain', ''), windSays(h, u)]; }) });

/* ---- where it's for ---- */
export interface Spot { place?: string; lat?: number; lon?: number; label?: string }
/** What an address asks for: a saved place, a spot on the map, or nothing in particular, which is home. */
export function spotFrom(q: Record<string, string>): Spot | null {
  if (q.place) return { place: q.place }; const lat = Number(q.lat), lon = Number(q.lon); return q.lat && q.lon && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon, ...(q.label ? { label: q.label.slice(0, 100) } : {}) } : null;
}
/* Where someone is can be read in an address: a history or a log keeps one. So what's in one, and what's asked with, is to about a kilometre, and a forecast is for five. Where a place really is stays in this page's memory, for when it's saved or made home. */
const two = (n: number) => Math.round(n * 100) / 100 + 0, real = new Map<string, { lat: number; lon: number }>(), squareOf = (s: { lat: number; lon: number }) => `${two(s.lat)},${two(s.lon)}`;
/** The same spot, as it's written in an address or asked with. */
export const toKm = <T extends { lat: number; lon: number }>(s: T): T => ({ ...s, lat: two(s.lat), lon: two(s.lon) });
/** Remembers where something was found, and gives it as an address has it. */
export function found<T extends { lat: number; lon: number }>(s: T): T { real.set(squareOf(s), { lat: s.lat, lon: s.lon }); return toKm(s); }
/** Where it really is, if it was found here; or what's given, which is as near as is known. */
export const really = ({ lat, lon }: { lat: number; lon: number }): { lat: number; lon: number } => real.get(squareOf({ lat, lon })) ?? { lat, lon };
/** The address of somewhere's weather, or of one day of it, or of its rain map. */
export function spotHref(s: Spot, day?: string): string { const { lat, lon } = s, q = new URLSearchParams(Object.entries(lat === undefined || lon === undefined ? s : toKm({ ...s, lat, lon })).flatMap(([k, v]) => v === undefined ? [] : [[k, String(v)]])); return `/weather${day === 'map' ? '/map' : day ? `/day/${day}` : ''}${q.size ? `?${q}` : ''}`; }
/** Two spots near enough to be one place: about two kilometres. */
export const near = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.abs(a.lat - b.lat) < .02 && Math.abs(a.lon - b.lon) < .03;
/** What an event or a trip can be found by: a saved place named in it, or words to look up. Null when it says nothing. */
export function whereIs(x: Item, places: Pick<Item, 'id' | 'title'>[]): { place: string } | { q: string } | null {
  const words = (x.type === 'event' ? x.data.location : x.type === 'trip' ? x.data.place ?? x.title : undefined)?.trim(); if (!words) return null;
  const known = places.find((p) => p.title.length > 2 && words.toLowerCase().includes(p.title.toLowerCase())); return known ? { place: known.id } : x.type === 'trip' ? { q: words.split(',')[0]!.trim() } : null;
}
/** What the weather does while something's on: its own hours if they're known, or its days. */
export function whileOn(x: Item, f: Fcast, u: Units, today: string): string {
  const from = x.starts ? Date.parse(x.starts) : NaN, to = x.ends ? Math.max(Date.parse(x.ends), from + HOUR) : from + HOUR, mine = f.hours.filter((h) => { const t = Date.parse(h.at); return t < to && t + HOUR > from; }), end = f.hours[f.hours.length - 1];
  if (mine.length && end && Date.parse(end.at) + HOUR >= to && to - from <= DAY) { const temps = mine.map((h) => h.temp), a = warmth(Math.min(...temps), u), z = warmth(Math.max(...temps), u), wets = mine.filter((h) => h.rain); return `${a === z ? a : `${a} to ${z}`}, ${wets.length ? wets.length === mine.length ? 'and wet throughout' : `with ${wets[0]!.sky === 'snow' ? 'snow' : 'rain'} from ${wets[0]!.time}` : 'and dry'}.`; }
  const first = x.allDay ?? (x.starts ? dayAt(f.zone, x.starts) : x.type === 'trip' && x.data.parts?.[0] ? dayAt(f.zone, x.data.parts[0].starts) : undefined), last = x.allDayUntil ?? (x.ends ? dayAt(f.zone, x.ends) : first); if (!first || !last) return '';
  const days = f.days.filter((d) => d.date >= first && d.date <= last); if (!days.length) return last < today ? 'It’s over.' : `That’s further off than a forecast goes. Look again ${lengthTo(first, today)}.`;
  const rainy = days.filter((d) => d.mm >= 1).map((d) => dayShort(d.date, today)), some = days.length > 1 ? spread('Highs', days.map((d) => warmth(d.high, u)), days.map((d) => d.high)) : `High ${warmth(days[0]!.high, u)}, low ${warmth(days[0]!.low, u)}`;
  return `${some}. ${!rainy.length ? `It looks ${days.some((d) => d.mm) ? 'mostly ' : ''}dry.` : days.length === 1 ? days[0]!.say.replace('Dry all day', 'Dry from 06:00 to 22:00') : rainy.length === days.length ? 'Some rain each day.' : rainy.length > 3 ? `Rain on ${count(rainy.length, 'day')} of ${days.length}.` : `Rain ${/^\d/.test(rainy[0]!) || /day$/.test(rainy[0]!) && !/^(to|yester)day$/.test(rainy[0]!) ? 'on ' : ''}${listOf(rainy)}.`}`;
}
/** "Highs of 9° to 12°", or "Highs of 12°" when they'd read the same. */
function spread(what: string, said: string[], n: number[]) { const lo = said[n.indexOf(Math.min(...n))]!, hi = said[n.indexOf(Math.max(...n))]!; return `${what} of ${lo === hi ? lo : `${lo} to ${hi}`}`; }
/** When a day comes within the fifteen days that are forecast: "in 3 days" */
const lengthTo = (day: string, today: string) => { const n = daysFrom(today, day) - 15; return n < 1 ? 'tomorrow' : `in ${count(n, 'day')}`; };

/** A day's hours that are there. weather.get gives the next two days' unless it's asked for one, so they can stop part of the way
 *  through a day, and a copy that was kept stops sooner still: `reaches` says whether they go on to a time that day ("17:00"), or to its end. */
export const hoursOn = (f: Pick<Fcast, 'hours' | 'zone'>, day: string): Hour[] => f.hours.filter((h) => dayAt(f.zone, h.at) === day);
export const reaches = (f: Pick<Fcast, 'hours' | 'zone'>, day: string, until = '24:00'): boolean => { const end = f.hours[f.hours.length - 1]; return !!end && Date.parse(end.at) + HOUR >= Date.parse(instantOn(f.zone, day, until)); };

/* ---- as time passes ---- */
/** A forecast as it is by now, for a page that's been left open: what's passed is gone, and once the clock is in a later hour than
 *  it was worked out in, `now` is what it has for this hour, so that the top and the hours say one thing (as core's atNow does).
 *  Its sentence was about the hours there were then, so after that it isn't said. */
export function asOf(f: Fcast, now: number): Fcast {
  const today = dayAt(f.zone, now), hours = f.hours.filter((h) => Date.parse(h.at) + HOUR > now), h = hours[0] && Date.parse(hours[0].at) <= now ? hours[0] : undefined, later = !!h && Date.parse(h.at) > Date.parse(f.updated), old = now - Date.parse(f.updated) > 90 * MIN, quarter = f.soon.find((s) => { const t = Date.parse(s.at); return t <= now && now < t + QUARTER; }), label = h?.rain && quarter && quarter.mm < FALLS ? `${h.label} soon` : h?.label ?? '';
  return { ...f, hours, soon: f.soon.filter((s) => Date.parse(s.at) + QUARTER > now), days: f.days.filter((d) => d.date >= today), warnings: f.warnings.filter((w) => !w.to || Date.parse(w.to) > now),
    ...(old || (h && h !== f.hours[0]) ? { say: '' } : {}), ...(old ? { why: undefined } : {}),
    ...(h && later ? { now: { temp: h.temp, feels: h.feels ?? h.temp, wind: h.wind, sky: h.sky, label, ...(h.gust === undefined ? {} : { gust: h.gust }), ...(h.dir === undefined ? {} : { dir: h.dir }) } } : {}) };
}
