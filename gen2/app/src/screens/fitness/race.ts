// Races: which is next, what's typed for a time, how a course is paced and how that's kept, the day itself, and how it went beside it. The sums of
// it are done in the worker (parts/fit/read.ts); this says what they're asked, and what their answers mean. Pure.
import type { FitBrief, Gear, Race, Workout } from '@inflite/contract';
import type { LonLat } from '@inflite/fit'; import type { CourseWind, Cue, PaceOptions, PacePlan } from '@inflite/fit/pacing/model.js';
import { climbOf, heightAt } from '@inflite/fit/route/climb.ts'; import { alongs, decode, encode, evenly, fewer, type Line } from '@inflite/fit/route/line.ts'; import type { RouteWay } from '@inflite/fit/route/route.ts'; import type { Spot } from '@inflite/fit/route/sample.ts';
import { HOUR, MIN, addDays, count, dayName, daysFrom, distance, isDay, listOf, longWay, speed, timeAt } from '../../parts/words.ts';
import type { Along } from './routes/start.ts'; import { eating } from './week.ts';

export type Kind = Race['kind'];
/** Those that are ridden, which are the ones that can be paced. */
export const RIDDEN: ReadonlySet<Kind> = new Set(['sportive', 'race', 'tt', 'tri', 'other']);

/* ---- the list ---- */
/** The next one, those after it, and those that have been, the latest first. One today is still to come until they've said how it went. */
export function sorted(all: readonly Race[], today: string): { next: Race | null; ahead: Race[]; done: Race[] } {
  const ahead = all.filter((r) => r.day >= today && !r.result).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.starts ?? '~') < (b.starts ?? '~') ? -1 : 1), done = all.filter((r) => r.day < today || r.result).sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : 0); return { next: ahead[0] ?? null, ahead: ahead.slice(1), done };
}
export const daysSaid = (day: string, today: string): string => { const n = daysFrom(today, day); return n < 0 ? dayName(day, today) : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${count(n, 'day')} to go`; };
/** What's wrong with the day that's typed for one, or nothing. Years outside these are ones InFlite can't be asked about, and nearly always a year that's half typed. */
export const dayWrong = (day: string, today: string): string => !isDay(day) ? 'Choose a day.' : day < '1900-01-01' ? 'That’s before 1900. Check the year.' : day > addDays(today, 3650) ? 'That’s more than ten years off. Check the year.' : '';
/** "Sunday 31 January, 09:00" */
export const whenSaid = (r: Pick<Race, 'day' | 'starts'>, zone: string, today: string): string => [dayName(r.day, today), r.starts && timeAt(zone, r.starts)].filter(Boolean).join(', ');

/* ---- times ---- */
const two = (n: number) => String(n).padStart(2, '0');
/** 1:05:00, or 24:31 */
export function timeSaid(seconds: number): string { const s = Math.max(0, Math.round(seconds)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; }
/** What's typed for one, in seconds: 1:05:00 or 24:31, and "1h 5m" too. Null when it's no time. */
export function secondsFrom(typed: string): number | null {
  const t = typed.trim().toLowerCase(), c = /^(?:(\d{1,2})[:.](?=\d\d[:.]))?(\d{1,3})[:.]([0-5]\d)$/.exec(t); if (c) { const m = Number(c[2]); return c[1] && m > 59 ? null : Number(c[1] ?? 0) * 3600 + m * 60 + Number(c[3]) || null; }
  const w = /^(?:(\d{1,2})\s*h(?:ours?|rs?)?)?\s*(?:(\d{1,3})\s*m(?:in(?:ute)?s?)?)?\s*(?:(\d{1,2})\s*s(?:ec(?:ond)?s?)?)?$/.exec(t); return w && (w[1] || w[2] || w[3]) ? Number(w[1] ?? 0) * 3600 + Number(w[2] ?? 0) * 60 + Number(w[3] ?? 0) || null : null;
}
/** How far apart two are: "38 seconds", "2 min 5 s". */
export function gapSaid(seconds: number): string { const s = Math.abs(Math.round(seconds)); return s < 60 ? count(s, 'second') : s < 3600 ? [`${Math.floor(s / 60)} min`, s % 60 && `${s % 60} s`].filter(Boolean).join(' ') : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`; }
/** `now` beside `was`, both in seconds. */
export const quickerSaid = (now: number, was: number): string => Math.round(now) === Math.round(was) ? 'The same' : `${gapSaid(now - was)} ${now < was ? 'quicker' : 'slower'}`;
/** How far in, to a tenth, in what they read. */
export function inSaid(metres: number): string { const { metres: per, one, many } = longWay(), n = (metres / per).toFixed(1).replace(/\.0$/, ''); return `${n} ${one === 'km' || n === '1' ? one : many}`; }
/** "4:59 a km" for a run. */
export const eachSaid = (seconds: number, metres: number): string => { const { metres: per, one } = longWay(); return `${timeSaid(seconds / metres * per)} a ${one}`; };

/* ---- its course ---- */
/** A course as it's kept with its pacing: on its own, so that a route changed or removed since doesn't change what a race was paced on. */
export interface Course { line: string; heights: number[] | null; distance: number }
export const LONGEST = 500_000, SHORTEST = 100; const POINTS = 4000;
export function courseOf(way: Pick<RouteWay, 'line' | 'heights' | 'distance'>): Course { const line = way.line.length > POINTS ? fewer(way.line, POINTS).map((i) => way.line[i]!) : way.line; return { line: encode(line), heights: way.heights, distance: way.distance }; }
/** As the pacing reads it: longitude first, with how high each is. */
export function coordsOf(c: Course): LonLat[] { const line = decode(c.line), h = c.heights, along = alongs(line), all = along.at(-1) || 1; return line.map(([lat, lon], i): LonLat => h ? [lon, lat, heightAt(h, all, along[i]!)] : [lon, lat]); }
/** As anything that draws a route wants it. */
export const wayFor = (c: Course, title: string): RouteWay => ({ title, line: decode(c.line), heights: c.heights, distance: c.distance, climb: c.heights && climbOf(c.heights) });
/** Why it can't be paced, or null. */
export const courseWrong = (way: Pick<RouteWay, 'distance'>): string | null => way.distance > LONGEST ? `This is ${distance(way.distance)}. Pacing works for up to ${distance(LONGEST)}, so choose the part you want paced.` : way.distance < SHORTEST ? 'This is too short to pace. It needs at least 100 m.' : null;

/* ---- what it's paced for ---- */
export type Position = 'bike' | 'bars' | 'drops' | 'upright' | 'own'; export type Road = 'bike' | 'smooth' | 'usual' | 'rough' | 'gravel'; export type Shelter = 'open' | 'some' | 'most';
export const POSITIONS: Record<Exclude<Position, 'bike' | 'own'>, { name: string; cda: number }> = { bars: { name: 'On aero bars', cda: .27 }, drops: { name: 'On the drops', cda: .32 }, upright: { name: 'Upright', cda: .4 } };
export const ROADS: Record<Exclude<Road, 'bike'>, { name: string; crr: number }> = { smooth: { name: 'Smooth tarmac', crr: .003 }, usual: { name: 'Ordinary tarmac', crr: .004 }, rough: { name: 'Rough tarmac', crr: .006 }, gravel: { name: 'Gravel', crr: .009 } };
export const SHELTERS: Record<Shelter, { name: string; share: number }> = { open: { name: 'Open country', share: 1 }, some: { name: 'Some hedges and houses', share: .8 }, most: { name: 'Mostly sheltered', share: .55 } };
/** What they've chosen. Null follows what InFlite knows, so that it's right again when that changes. */
export interface Setup { aim: number | null; position: Position; cda: number | null; road: Road; shelter: Shelter; rolling: boolean; /** kilos of kit and bottles */ kit: number; power: number | null; weight: number | null }
export const USUAL_BIKE = 8;
export const setupFor = (kind: Kind, bike?: Pick<Gear, 'cda' | 'crr'> | null, aim?: number): Setup => ({ aim: aim || null, position: bike?.cda ? 'bike' : kind === 'tt' || kind === 'tri' ? 'bars' : 'drops', cda: null, road: bike?.crr ? 'bike' : 'usual', shelter: 'some', rolling: kind === 'sportive', kit: 1, power: null, weight: null });
export interface Known { bike?: Pick<Gear, 'name' | 'weight' | 'cda' | 'crr'> | null; power?: number; weight?: number; /** from their own rides: what they can hold, and the work above it */ model?: { critical: number; reserve: number } | null }
export const LIMITS = { power: [40, 650], weight: [25, 250], kit: [0, 40], cda: [.12, .9] } as const;
const within = (n: number, [lo, hi]: readonly [number, number]) => n >= lo && n <= hi;
/** What the worker's asked with; or what InFlite has to be told first. */
export function optionsOf(s: Setup, k: Known): { options: PaceOptions } | { wants: 'power' | 'weight' } {
  const power = s.power ?? k.power, weight = s.weight ?? k.weight; if (!power || !within(power, LIMITS.power)) return { wants: 'power' }; if (!weight || !within(weight, LIMITS.weight)) return { wants: 'weight' }; const m = k.model;
  const cda = s.position === 'own' ? s.cda ?? .3 : s.position === 'bike' ? k.bike?.cda ?? .32 : POSITIONS[s.position].cda, crr = s.road === 'bike' ? k.bike?.crr ?? .004 : ROADS[s.road].crr;
  // (their own curve says more than their threshold does, but only for as long as nothing else has been asked for)
  return { options: { ftpWatts: Math.round(power), riderKg: weight, bikeKg: Math.min(60, Math.max(3, (k.bike?.weight || USUAL_BIKE) + s.kit)), cda, crr, exposure: SHELTERS[s.shelter].share, ...(s.rolling ? { startKph: 25 } : {}), ...(s.power === null && !s.aim && m && within(m.critical, [28, 780]) && within(m.reserve, [3000, 40_000]) ? { capacity: { cp: m.critical, joules: m.reserve } } : {}) } };
}
/** The wind along it on the day, as the pacing wants it, with how thick the air is at that height and that warm. Null when there isn't a forecast at the start. */
export function windFor(along: Along, asked: readonly Spot[], starts: string, c: Pick<Course, 'heights' | 'distance'>): CourseWind | null {
  const start = Date.parse(starts), end = asked.at(-1)?.at || 0; if (asked.length < 3 || !end || asked.some((_, i) => !along.spots[i]?.hours.some((h) => Date.parse(h.at) <= start && Date.parse(h.at) > start - HOUR))) return null;
  return { start, fractions: asked.map((s, i) => i ? i === asked.length - 1 ? 1 : s.at / end : 0), stations: asked.map((s, i) => { const up = c.heights ? heightAt(c.heights, end, s.at) : 0; return along.spots[i]!.hours.map((h) => ({ t: Date.parse(h.at), speed: h.wind, from: h.dir ?? null, density: Math.round(101_325 * Math.exp(-up / 8400) / (287.05 * (h.temp + 273.15)) * 1000) / 1000 })); }) };
}

/* ---- paced, and kept ---- */
/** One stretch: in metres, at so many watts and km/h. `by` is when they'd be at its end. */
export interface Part { from: number; to: number; grade: number; watts: number; kph: number; secs: number; by: number; /** km/h in their face */ head?: number }
/** A course, paced: all that's shown of it, all that's sent, and all it takes to hold a ride up beside it afterwards. */
export interface Paced { at: string; course: Course; set: Setup | null; options: PaceOptions | null; bike: string | null; secs: number; watts: number; /** what it's like for the body */ effort: number; /** the same effort at one power all the way */ even: number | null; low?: number; high?: number; still?: number; heights: PacePlan['elevationMode']; corners: number; turnarounds: number; parts: Part[]; cues: Part[]; /** from the older InFlite */ older?: true }
const to1 = (n: number) => Math.round(n * 10) / 10, part = (s: PacePlan['segments'][number] | Cue): Part => ({ from: Math.round(s.startM), to: to1(s.endM), grade: to1(s.gradePct), watts: Math.round(s.targetWatts), kph: to1(s.speedKph), secs: to1(s.timeS), by: to1(s.elapsedS), ...(s.headKph === undefined ? {} : { head: to1(s.headKph) }) });
export function pacedOf(p: PacePlan, { course, set, options, bike, now }: { course: Course; set: Setup; options: PaceOptions; bike: string | null; now: number }): Paced {
  return { at: new Date(now).toISOString(), course, set, options, bike, secs: to1(p.timeS), watts: Math.round(p.averageWatts), effort: Math.round(p.effortWatts), even: to1(p.evenTimeS), ...(p.wind ? { low: Math.round(p.wind.lowS), high: Math.round(p.wind.highS), still: to1(p.wind.stillTimeS) } : {}), heights: p.elevationMode, corners: p.turns.filter((t) => t.kind === 'corner').length, turnarounds: p.turns.filter((t) => t.kind === 'turnaround').length, parts: p.segments.map(part), cues: p.cues.map(part) };
}
/** What a race's `plan` is, from here on. */
export const toKeep = (p: Paced) => ({ v: 2, ...p });
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** What's kept with a race, or what the older InFlite kept with it. Null for none, or for something this can't read: it's worked out again then. */
export function paceKept(plan: unknown): Paced | null {
  if (!obj(plan)) return null; if (plan.v === 2) return obj(plan.course) && typeof plan.course.line === 'string' && num(plan.secs) && Array.isArray(plan.parts) && Array.isArray(plan.cues) ? plan as unknown as Paced : null; if ('v' in plan || !num(plan.timeS)) return null;
  const was = plan as { savedAt?: unknown; bike?: unknown; coords?: unknown; distanceM?: unknown; timeS: number; averageWatts?: unknown; effortWatts?: unknown; evenTimeS?: unknown; goalS?: unknown; elevationMode?: unknown; segments?: unknown; cues?: unknown; options?: unknown; wind?: { lowS?: unknown; highS?: unknown; stillTimeS?: unknown } };
  const spots = (Array.isArray(was.coords) ? was.coords : []).filter((p): p is LonLat => Array.isArray(p) && num(p[0]) && num(p[1])), line: Line = spots.map((p) => [p[1], p[0]]), high = spots.map((p) => p[2]), segs = (x: unknown) => (Array.isArray(x) ? x : []).filter((s): s is Cue => obj(s) && ['startM', 'endM', 'targetWatts', 'timeS', 'elapsedS', 'speedKph'].every((k) => num(s[k]))).map((s) => part({ ...s, gradePct: s.gradePct || 0 })), parts = segs(was.segments), secs = was.timeS, n = (x: unknown) => num(x) ? x : undefined;
  return { at: typeof was.savedAt === 'string' ? was.savedAt : num(was.savedAt) ? new Date(was.savedAt).toISOString() : '', older: true, set: null, options: obj(was.options) && num(was.options.ftpWatts) ? was.options as unknown as PaceOptions : null, bike: typeof was.bike === 'string' ? was.bike : null, course: { line: line.length > 1 ? encode(line) : '', heights: line.length > 1 && high.every(num) ? evenly(line, high as number[], Math.min(500, Math.max(2, line.length))) : null, distance: Math.round(n(was.distanceM) ?? alongs(line).at(-1) ?? 0) },
    secs, watts: Math.round(n(was.averageWatts) ?? (secs ? parts.reduce((m, p) => m + p.watts * p.secs, 0) / secs : 0)), effort: Math.round(n(was.effortWatts) ?? 0), even: n(was.evenTimeS) ?? null, low: n(was.wind?.lowS), high: n(was.wind?.highS), still: n(was.wind?.stillTimeS), heights: was.elevationMode === 'flat' || was.elevationMode === 'partial' ? was.elevationMode : 'measured', corners: 0, turnarounds: 0, parts, cues: segs(was.cues).length ? segs(was.cues) : parts };
}
/** What the ride's held up beside. Null when there isn't enough of it: the older InFlite kept some without their course. */
export const askedOf = (p: Paced): { coords: LonLat[]; options: PaceOptions; segments: { startM: number; endM: number; targetWatts: number; speedKph: number; elapsedS: number }[] } | null => p.course.line && p.options && p.parts.length ? { coords: coordsOf(p.course), options: p.options, segments: p.parts.map((s) => ({ startM: s.from, endM: s.to, targetWatts: s.watts, speedKph: s.kph, elapsedS: s.by })) } : null;
const wrote = (x: unknown): string => JSON.stringify(x, (_, v: unknown) => obj(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
/** Whether it was worked out from just this, so that it needn't be again. */
export const stillRight = (p: Paced | null, course: Course, options: PaceOptions, set: Setup): p is Paced => !!p && !p.older && p.course.line === course.line && wrote([p.options, p.course.heights, p.set?.aim]) === wrote([set.aim ? { ...options, ftpWatts: p.options?.ftpWatts } : options, course.heights, set.aim]);

/* ---- read along it ---- */
/** When they'd be so far along. */
export function clockAt(parts: readonly Part[], metres: number): number { const p = parts.find((x) => metres <= x.to) ?? parts.at(-1); return p ? Math.min(p.by, p.by - p.secs + p.secs * Math.max(0, metres - p.from) / Math.max(1, p.to - p.from)) : 0; }
/** …and how far along at a time. */
export function metresAt(parts: readonly Part[], seconds: number): number { const p = parts.find((x) => seconds <= x.by) ?? parts.at(-1); return p ? Math.min(p.to, p.from + (p.to - p.from) * Math.max(0, seconds - p.by + p.secs) / (p.secs || 1)) : 0; }
const partAt = (parts: readonly Part[], metres: number) => parts.find((x) => metres < x.to) ?? parts.at(-1)!;
export interface Reading { at: number[]; power: number[]; speed: number[]; ground: number[] | null; by: number[]; wind: number[] | null }
/** What it's like all the way along, at `n` places as far apart as each other. */
export function readingOf(p: Paced, n = 200): Reading { const end = p.parts.at(-1)?.to ?? 0, at = Array.from({ length: n }, (_, i) => end * i / (n - 1)), its = at.map((m) => partAt(p.parts, m)), h = p.course.heights; return { at, power: its.map((x) => x.watts), speed: its.map((x) => x.kph), by: at.map((m) => clockAt(p.parts, m)), ground: h && at.map((m) => heightAt(h, end, m)), wind: its.some((x) => x.head !== undefined) ? its.map((x) => x.head ?? 0) : null }; }
export interface Split { at: number; by: number; secs: number; watts: number; kph: number }
/** Where to look down, a round number apart and at most a dozen of them, and the end. */
export function splitsOf(p: Paced): Split[] {
  const end = p.parts.at(-1)?.to ?? 0, per = longWay().metres; if (!end) return []; const each = [1, 2, 5, 10, 20, 25, 50].find((n) => end / per / n <= 12.2) ?? 50, out: Split[] = []; let from = 0, was = 0;
  for (let m = each * per; ; m += each * per) { const last = m >= end - each * per * .15, to = last ? end : m, by = clockAt(p.parts, to), work = p.parts.reduce((w, x) => { const a = Math.max(from, x.from), b = Math.min(to, x.to); return b > a ? w + x.watts * x.secs * (b - a) / (x.to - x.from) : w; }, 0), secs = by - was; out.push({ at: to, by, secs, watts: Math.round(work / (secs || 1)), kph: (to - from) * 3.6 / (secs || 1) }); if (last) return out; from = to; was = by; }
}
const steep = (g: number) => g > 1.5 ? `up at ${Math.round(g)}%` : g < -1.5 ? `down at ${Math.round(-g)}%` : 'near enough flat', wattsSaid = (w: number) => w ? `${w} W` : 'Coast';
/** Each stretch with a power of its own, as rows of a table. */
export const stretchesSaid = (p: Paced): string[][] => p.cues.map((c) => [`${inSaid(c.from).replace(/ .*$/, '')} to ${inSaid(c.to)}`, steep(c.grade), wattsSaid(c.watts), speed(c.kph), timeSaid(c.by)]);
export const splitsSaid = (p: Paced): string[][] => splitsOf(p).map((s) => [inSaid(s.at), timeSaid(s.by), wattsSaid(s.watts), speed(s.kph)]);
export const splitsFile = (p: Paced): string => [['Kilometres', 'Time', 'Seconds', 'Average watts', 'Average km/h'], ...splitsOf(p).map((s) => [(s.at / 1000).toFixed(2), timeSaid(s.by), s.by.toFixed(1), s.watts, s.kph.toFixed(1)])].map((r) => r.join(',')).join('\r\n') + '\r\n';
/** The range a person would call it: "245 to 290 W", from what most of it is ridden at. */
export function rangeSaid(p: Paced): string { const all = p.cues.filter((c) => c.watts > 0).sort((a, b) => a.watts - b.watts), total = all.reduce((n, c) => n + c.secs, 0); if (!total) return ''; const at = (share: number) => { let n = 0; for (const c of all) if ((n += c.secs) >= total * share) return c.watts; return all.at(-1)!.watts; }, lo = at(.1), hi = at(.9); return hi - lo < 5 ? `${Math.round((lo + hi) / 2)} W` : `${lo} to ${hi} W`; }

/* ---- what it says ---- */
/** The whole of it in a few words, for someone who only reads that far. */
export function pacedSaid(p: Paced, today: { aim: number | null; power?: number }): string[] {
  const out: string[] = [], gain = p.even === null ? 0 : Math.round(p.even - p.secs), needs = p.options?.ftpWatts;
  if (today.aim && needs && today.power) { const over = Math.round(needs - today.power); out.push(over > 0 ? `${timeSaid(today.aim)} asks for an FTP of ${needs} W. That’s ${over} W more than yours.` : over < 0 ? `${timeSaid(today.aim)} asks for an FTP of ${needs} W, and yours is ${Math.round(today.power)} W. You’ve something in hand.` : `${timeSaid(today.aim)} is just what your FTP of ${needs} W can do.`); }
  if (gain >= 2) out.push(`Harder where it’s slow and easier where it’s fast: ${gapSaid(gain)} quicker than the same effort held level.`);
  if (p.low && p.high && p.high - p.low >= 4) out.push(`If the wind’s a fifth more or less than forecast, it’s ${timeSaid(p.low)} to ${timeSaid(p.high)}.`); return out;
}
/** What it was worked out from, and what it can't know. */
export function workedSaid(p: Paced, kind: Kind): string[] {
  const o = p.options, seen = [p.corners && count(p.corners, 'sharp corner'), p.turnarounds && count(p.turnarounds, 'turn', 'turns') + ' back the way you came'].filter((x): x is string => !!x);
  return ['It’s an estimate. InFlite rides the course on paper, stretch by stretch, and looks for the power for each that gets you to the end soonest and that you can still hold.',
    o ? `It took ${[`${o.capacity ? `${Math.round(o.capacity.cp)} W you can hold, from your own best efforts` : `an FTP of ${o.ftpWatts} W`}`, `${to1(o.riderKg + (o.bikeKg ?? 9))} kg all told`, `a drag area of ${(o.cda ?? .27).toFixed(3)} m²`, `a rolling resistance of ${(o.crr ?? .004).toFixed(4)}`].join(', ')}.` : 'What it was worked out from wasn’t kept.',
    o?.wind ? 'The wind is the forecast at each part of the course, for when you’d be there.' : 'It’s for still air: there’s no forecast in it.',
    p.heights === 'flat' ? 'How high the course goes isn’t known, so it’s as if it were flat. A hilly one takes longer.' : p.heights === 'partial' ? 'How high it goes is only known for some of it. The rest is filled in.' : '',
    seen.length ? `It slows down for ${listOf(seen)}.` : '', kind === 'race' || kind === 'sportive' ? 'It’s for riding on your own. In a group you’d be quicker for the same power.' : kind === 'tri' ? 'It’s for the bike, and as if nothing came after it. Hold something back for the run.' : '', 'It can’t know about traffic, junctions, wet roads or how you feel on the day.'].filter(Boolean);
}
/** Why the wind isn't in it, or null when it is. */
export function noWindSaid(r: Pick<Race, 'day' | 'starts'>, today: string, asked: 'yes' | 'waiting' | 'none' | 'failed'): string | null {
  const from = addDays(r.day, -6); return asked === 'yes' ? null : !r.starts ? 'It’s for still air. Say when you start, and the wind can be worked in once there’s a forecast.' : from > today ? `It’s for still air. The forecast comes in on ${dayName(from, today)}.` : asked === 'waiting' ? 'It’s for still air until the forecast’s here.' : asked === 'failed' ? 'It’s for still air: the forecast needs a connection.' : 'It’s for still air: there’s no forecast for all of it.';
}
/** Whether there might be a forecast yet. */
export const forecastable = (day: string, today: string): boolean => { const n = daysFrom(today, day); return n >= 0 && n <= 6; };

/* ---- what if ---- */
export interface If { id: string; name: string; options: PaceOptions }
/** One thing changed at a time. A power is asked for by itself, so that it means the same whichever way they were paced. */
export function ifsOf(o: PaceOptions, bikes: readonly Pick<Gear, 'id' | 'name' | 'weight' | 'cda' | 'crr'>[] = [], kit = 1): If[] {
  const all: If[] = [{ id: 'power', name: '10 W more', options: { ...o, ftpWatts: Math.min(650, o.ftpWatts + 10), ...(o.capacity ? { capacity: { ...o.capacity, cp: o.capacity.cp + 10 } } : {}) } }, { id: 'low', name: 'A lower position', options: { ...o, cda: Math.max(.12, (o.cda ?? .27) - .01) } }, { id: 'tyres', name: 'Faster tyres', options: { ...o, crr: Math.max(.001, (o.crr ?? .004) - .001) } }, { id: 'kit', name: 'A kilo less', options: { ...o, bikeKg: Math.max(3, (o.bikeKg ?? 9) - 1) } }];
  return [...all, ...bikes.slice(0, 3).map((b): If => ({ id: b.id, name: `On ${b.name}`, options: { ...o, bikeKg: Math.min(60, Math.max(3, (b.weight || USUAL_BIKE) + kit)), ...(b.cda ? { cda: b.cda } : {}), ...(b.crr ? { crr: b.crr } : {}) } }))];
}

/* ---- to a bike computer ---- */
const STEPS = 50;
/** Its stretches as a workout by distance: fifty at most, as that's what a Garmin takes. Watts as they are, whatever FTP the device thinks they have. */
export function deviceOf(p: Paced, name: string): { name: string; sport: 'ride'; engine: 'race-pacing'; targetFtp: number; steps: { name: string; metres: number; from: number; kind: 'work' | 'free' }[] } {
  const ftp = p.options?.ftpWatts ?? 250, each = Math.ceil(p.cues.length / STEPS), steps: ReturnType<typeof deviceOf>['steps'] = []; let was = 0;
  for (let i = 0; i < p.cues.length; i += each) { const some = p.cues.slice(i, i + each), end = Math.round(some.at(-1)!.to), secs = some.reduce((n, c) => n + c.secs, 0), watts = Math.round(some.reduce((n, c) => n + c.secs * c.watts, 0) / (secs || 1)); if (end <= was) continue; steps.push({ name: wattsSaid(watts), metres: end - was, from: watts / ftp, kind: watts ? 'work' : 'free' }); was = end; }
  return { name: name.slice(0, 31), sport: 'ride', engine: 'race-pacing', targetFtp: ftp, steps };
}
/** A name any computer takes for a file. */
export const fileNamed = (name: string, end: string): string => `${name.replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Race'}.${end}`;

/* ---- the morning of it ---- */
type Step = Extract<Workout['steps'][number], { kind: string }>;
/** Longer and with harder efforts the shorter it is; and nothing before one that takes most of a morning, whose first miles do it. */
export function warmUp(seconds: number): { minutes: number; steps: Step[] } | null {
  if (seconds >= 9000) return null; const all: [number, number, Step['kind']][] = seconds < 2700 ? [[10, .55, 'warmup'], [6, .78, 'steady'], [1, 1.02, 'work'], [3, .55, 'rest'], [1, 1.02, 'work'], [4, .5, 'cooldown']] : [[8, .52, 'warmup'], [4, .76, 'steady'], [3, .5, 'cooldown']];
  return { minutes: all.reduce((n, [m]) => n + m, 0), steps: all.map(([m, from, kind]) => ({ kind, secs: m * 60, from })) };
}
const GO = 10;
/** The times to have in mind, once it's known when it starts: "06:00", and what for. */
export function morningOf(starts: string | undefined, seconds: number, zone: string): [at: string, what: string][] {
  const warm = warmUp(seconds), at = (before: number) => starts ? timeAt(zone, Date.parse(starts) - before * MIN) : `${before >= 60 ? count(before / 60, 'hour') : `${before} min`} before`;
  return [[at(180), 'Eat: something you’ve had before a hard ride, mostly carbohydrate.'], ...(warm ? [[at(warm.minutes + GO), `Begin your warm-up, ${warm.minutes} minutes.`] as [string, string]] : []), [at(GO), warm ? 'Roll to the start, and stay warm.' : 'Roll to the start. Its first 20 minutes are your warm-up, so ride them gently.']];
}
/** On the way: what InFlite says for any long ride, and where along this one that is. */
export function foodOf(p: Pick<Paced, 'secs' | 'parts'>): { say: string; when: { in: string; at: string; much: string }[] } {
  const e = eating({ minutes: Math.round(p.secs / 60), hard: true }, 'ride'); if (!e) return { say: 'It’s short enough to do on what you’ve eaten beforehand. Have a drink before you start, and take a small bottle if it’s warm.', when: [] };
  return { say: e.say, when: p.parts.length ? e.when.map((w) => { const [h, m] = w.at.split(':').map(Number); return { in: w.at, at: inSaid(metresAt(p.parts, (h! * 60 + m!) * 60)), much: w.much }; }) : [] };
}

/* ---- how it went ---- */
/** What was recorded that could be it, the likeliest first: its sport, on its day, near its start and nearly as long. `sure`: there's only the one. */
export function likeliest(r: Pick<Race, 'kind' | 'day' | 'starts'>, all: readonly FitBrief[], metres?: number): { all: FitBrief[]; sure: FitBrief | null } {
  const sport = r.kind === 'run' ? 'run' : r.kind === 'tri' || r.kind === 'other' ? null : 'ride', begins = r.starts ? Date.parse(r.starts) : null, same = all.filter((a) => a.day === r.day && !a.indoor && (!sport || a.sport === sport));
  const fits = same.filter((a) => (!metres || !a.distance || a.distance >= metres * .9) && (begins === null || Date.parse(a.starts) > begins - 3 * HOUR && Date.parse(a.starts) < begins + 2 * HOUR)), rest = same.filter((a) => !fits.includes(a)).sort((a, b) => (b.distance ?? 0) - (a.distance ?? 0));
  return { all: [...fits, ...rest], sure: fits.length === 1 && (metres !== undefined || begins !== null || same.length === 1) ? fits[0]! : null };
}
/** "24:31, 26 seconds behind the plan" */
export const wentSaid = (seconds: number, p: Pick<Paced, 'secs'> | null): string => { if (!p) return ''; const d = Math.round(seconds - p.secs); return d === 0 ? 'Just as it was planned.' : `${gapSaid(d)} ${d > 0 ? 'behind' : 'ahead of'} the plan.`; };
/** Where the most was lost and won: the stretch whose own difference was largest each way. */
export function turnedOn(splits: readonly { endM: number; delta: number | null }[]): { lost: { from: number; to: number; by: number } | null; won: { from: number; to: number; by: number } | null } {
  let was = 0, from = 0, lost: ReturnType<typeof turnedOn>['lost'] = null, won: ReturnType<typeof turnedOn>['won'] = null; for (const s of splits) { if (s.delta === null) continue; const by = s.delta - was, x = { from, to: s.endM, by }; if (by > (lost?.by ?? 2)) lost = x; if (by < (won?.by ?? -2)) won = x; was = s.delta; from = s.endM; } return { lost, won };
}
/** The best of the others on the same course that have a time. */
export const bestBefore = (r: Race, all: readonly Race[]): Race | null => !r.route ? null : all.filter((x) => x.id !== r.id && x.route === r.route && x.result && x.day < r.day).sort((a, b) => a.result!.seconds - b.result!.seconds)[0] ?? null;
/** Where what was done is looked for: on its day, and no other. */
export const aroundIt = (day: string) => ({ from: day, to: addDays(day, 1) });
