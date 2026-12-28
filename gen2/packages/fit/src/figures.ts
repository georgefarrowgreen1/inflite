// A recording worked out, whole: everything kept of an activity but the file itself. Core's one way to 1.0's sums, and the same in a test.
import { activityFromFit, activityFromGpx, activityFromTcx, guessSport, metresBetween, perSecond, readFit, routeShape, stayingOf, summarise, type Activity, type RecordedLap, type Recording, type Samples, type Sum, type Thresholds } from './gen1.js';
import { farCant, loadOf, type How, type Sport } from './load.ts';
import type { Used } from './numbers.ts';
import { encode } from './route/line.ts';
import { soundFit, soundStreams, soundText } from './sound.ts';
import { fromStreams, toStreams, type Streams } from './streams.ts';

/** Which version of the sums these are. One more, and core works every activity out again from its streams, a few at a time. 2: time stopped has no part in its power or its load. */
export const FIGURES = 2;
/** A recording, unpacked. A GPX or TCX is given as its text, so that whoever read it can have let the bytes go. */
export type RideFile = { name?: string } & ({ kind: 'fit'; bytes: Uint8Array } | { kind: 'gpx' | 'tcx'; text: string } | { kind: 'streams'; streams: Streams });
/** 1.0's `sum`, name for name, without what isn't known: `kind` isn't there when there was only its time to go by. */
export type Sums = { [K in keyof Omit<Sum, 'kind' | 'curve'>]?: NonNullable<Sum[K]> } & { kind?: 'power' | 'hr' | 'pace'; /** best watts, by seconds */ curve?: { [secs: string]: number }; /** best seconds, by metres */ fast?: { [metres: string]: number }; /** its outline, x and y in turn, in a box of 100 */ route?: number[]; by?: Used };
export interface Lap { /** seconds from the start */ at: number; secs: number; metres?: number; avgPwr?: number; np?: number; avgHr?: number; avgCad?: number; ascent?: number; kind?: string }
/** `power`: watts, by seconds. `distance`: seconds, by metres. */
export interface BestAt { kind: 'power' | 'distance'; at: number; value: number }
export interface Worked { /** ms */ start: number; sport: Sport; /** the file didn't say its sport, and nor did anyone */ guessed: boolean; indoor: boolean; /** what the file calls it; null when that's only something a machine made up */ name: string | null; device: string | null;
  seconds: number; metres: number | null; climb: number | null; load: number; how: How; sums: Sums; laps: Lap[]; /** where it went, as an encoded polyline to five places */ line: string | null; /** its outline as an SVG path in a box of 100 */ shape: string | null; bests: BestAt[]; streams: Streams;
  /** how many samples were left out, after a jump of more than a day */ cut?: number }

type Col = (number | null)[]; type Read = Pick<Activity, 'sport' | 'guessed' | 'indoor' | 'start' | 'device' | 'laps' | 's' | 'cut'> & { name?: string; temp?: Col };
const to = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places, some = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v != null && (typeof v !== 'number' || Number.isFinite(v)))) as T;

/** One for each activity in it: a triathlon's file has several. `sport` when it's known already, and `numbers` those in force when it began. Throws an Error in words for the person when it can't be read.
 *  Everything's worked out from the streams that are kept, so that doing it again from those alone gives the same. They don't say its laps, its name, its device, or that it was indoors with a place: whoever kept those keeps them.
 *  `stops`: as 1.0 works it out, with a stop wherever there's nothing read for over ten seconds. Only for seeing why its figures are what they are. */
export function work(file: RideFile, sport: Sport | null, numbers: (start: number) => Used, stops = false): Worked[] {
  // (before any of 1.0's readers, always: they've no limits of their own, and this is where anyone's file comes in)
  if (file.kind === 'fit') soundFit(file.bytes); else if (file.kind !== 'streams') soundText(file.text); else soundStreams(file.streams);
  let parts: (Read & { streams: Streams })[]; const damaged = () => new Error('This is damaged, or part of it is missing.');
  try { parts = readOf(file).map((a) => { if (![a.start, ...a.s.t].every(Number.isFinite)) throw damaged(); return { ...a, streams: toStreams(a) }; }); }
  // (what 1.0 says for itself is in words. The rest is what happens to code that's given something it never expected)
  catch (e) { if (e instanceof TypeError || e instanceof RangeError) throw damaged(); throw e; }
  // (somebody who says it was a run means the one there is; of three, each knows what it was)
  return parts.map((a) => { const own = a.sport as Sport, is = parts.length > 1 && !a.guessed ? own : sport ?? own; return workedOut({ ...a, sport: is, guessed: a.guessed && !sport }, is, numbers(a.start), stops); });
}
function readOf(file: RideFile): Read[] {
  if (file.kind === 'streams') return [tidied(fromStreams(file.streams))]; if (file.kind !== 'fit') return file.kind === 'gpx' ? [activityFromGpx(file.text, file.name)] : tcx(file.text, file.name);
  // (1.0 leaves the temperature behind, so the file is gone through for that first, and let go of)
  const warm: [at: number, degrees: number][] = []; let last = -Infinity; for (const r of readFit(file.bytes).messages.record ?? []) if (typeof r.timestamp === 'number' && r.timestamp > last) { last = r.timestamp; if (typeof r.temperature === 'number') warm.push([last, r.temperature]); }
  return activityFromFit(file.bytes, file.name).map((a) => { const from = a.start / 1000; let j = 0; const temp = warm.length ? a.s.t.map((t) => { while (j < warm.length && warm[j]![0] < from + t) j++; return warm[j]?.[0] === from + t ? warm[j]![1] : null; }) : undefined; return { ...a, name: '', temp }; });
}
/** 1.0 reads the first activity in a TCX and no others, so each is given to it by itself. One with nothing in it isn't one, unless it's all there is. */
function tcx(text: string, name?: string): Read[] {
  const all = text.match(/<(?:\w+:)?Activity\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:\w+:)?Activity>)/gi) ?? [text], read: Read[] = []; let why: unknown; if (all.length > 200) throw new Error('This has too many activities in it: 200 is the most. Split it first, then add the parts.');
  for (const x of all) try { read.push({ ...activityFromTcx(x, name), name: '' }); } catch (e) { why ??= e; } if (!read.length) throw why; return read;
}
/** What 1.0 does to a file's samples as it reads them (formats.js, `activity`), for a service that gives samples and no file. */
function tidied({ start, s: { t, ...raw }, temp }: ReturnType<typeof fromStreams>): Read {
  const keep: number[] = []; let cut = 0, last = -Infinity;
  for (let i = 0; i < t.length; i++) { const at = t[i]!; if (at <= last || at < 0) continue; if (keep.length && at - last > 86400) { cut = t.length - i; break; } keep.push(i); last = at; }
  if (keep.length < 2) throw new Error('This has too few readings to be a ride.');
  const col = (c: Col | null | undefined, sensor = true) => c && keep.some((i) => sensor ? c[i]! > 0 : c[i] !== null) ? keep.map((i) => c[i]!) : null, s: Samples = { t: keep.map((i) => t[i]!), lat: col(raw.lat, false), lon: col(raw.lon, false), ele: col(raw.ele, false), hr: col(raw.hr), cad: col(raw.cad), pwr: col(raw.pwr), spd: col(raw.spd), dist: col(raw.dist) }, n = keep.length;
  if (s.lat && s.lon) for (let i = 0; i < n; i++) if (!s.lat[i] && !s.lon[i]) s.lat[i] = s.lon[i] = null;
  if (s.dist) { const from = s.dist.find((v) => v !== null) ?? 0; s.dist = s.dist.map((v) => v === null ? null : v - from); }
  else if (s.lat && s.lon) { let d = 0, p = -1; s.dist = s.lat.map((lat, i) => { if (lat === null || s.lon![i] === null) return null; if (p >= 0) d += metresBetween([s.lon![p]!, s.lat![p]!], [s.lon![i]!, lat]); p = i; return d; }); }
  if (!s.spd && s.dist) { const d = s.dist; s.spd = d.map((v, i) => !i || v === null || d[i - 1] === null ? null : (v - d[i - 1]!) / (s.t[i]! - s.t[i - 1]!)); }
  return { sport: guessSport(s), guessed: true, indoor: !s.lat, start, device: null, laps: [], s, ...(temp ? { temp: keep.map((i) => temp[i]!) } : {}), ...(cut ? { cut } : {}) };
}
function workedOut(a: Read & { streams: Streams }, sport: Sport, used: Used, stops: boolean): Worked {
  const { start, s } = fromStreams(a.streams), rec: Recording = { sport, indoor: a.indoor, s, ...(stops ? { stops } : {}) }, by = some({ ftp: used.ftp, heart: used.heart, max: used.max, run: used.run, swim: used.swim }) as Used;
  // 1.0 has a number of its own for any that's missing. What comes of those is dropped below: a rider's FTP that nobody knows isn't 250
  const n: Thresholds = some({ ftp: by.ftp, lthr: by.heart, maxHr: by.max, runPace: by.run, css: by.swim }), sum = summarise(rec, n), bike = sport === 'ride' || sport === 'row', power = !!s.pwr && bike && !!by.ftp;
  // (its stress can't be from its power, so what would it have been without?)
  const plain = s.pwr && !power ? summarise({ ...rec, s: { ...s, pwr: null } }, n) : sum, heard = plain.kind === 'power' || plain.kind === 'hr';
  // (a distance that can't be isn't one: it's left out, and so is every lap's of it. The rest is as good as it was)
  const far = farCant(sum, sport) ? 0 : sum.dist, laps = far || !sum.dist ? a.laps : a.laps.map((l) => ({ ...l, dist: null }));
  const { load, how } = loadOf({ secs: plain.secs, moving: plain.moving, dist: far, np: sum.np, tss: plain.tss, kind: plain.kind, ...(heard ? { avgHr: plain.avgHr, hrZones: plain.hrZones } : {}) }, sport, by);
  const { kind: _kind, tss: _tss, curve: watts, ...rest } = sum, kind = ({ power: 'power', heart: 'hr', pace: 'pace', given: undefined, time: undefined } as const)[how], curve = Object.fromEntries(Object.entries(watts ?? {}).filter(([, w]) => w! > 0)) as { [secs: string]: number }, fast = fastest(s, sport), route = routeShape(s), found = <T>(is: unknown, x: T) => is ? x : undefined;
  const sums: Sums = some({ ...rest, dist: far || !sum.dist ? sum.dist : undefined, ftp: by.ftp, lthr: by.heart, runPace: by.run, css: by.swim, iF: found(power, sum.iF), zones: found(power, sum.zones), hrZones: found(by.heart, sum.hrZones), avgCad: sum.avgCad || undefined, avgSpd: found(sum.avgSpd, to(sum.avgSpd!, 3)), kind, tss: found(kind, load), ...stayingOf(rec), curve: found(Object.keys(curve).length, curve), fast: found(Object.keys(fast).length, fast), route, by }) as Sums;
  return { start, sport, guessed: a.guessed, indoor: a.indoor, name: a.name && !madeUp(a.name) ? a.name.trim().slice(0, 200) : null, device: a.device?.trim().slice(0, 200) || null, seconds: sum.moving || Math.round(sum.secs), metres: far > 0 ? Math.round(far) : null, climb: s.ele ? sum.ascent : null, load, how, sums, laps: lapsOf(laps, far || !sum.dist ? rec : { ...rec, s: { ...s, dist: null } }), line: lineOf(s), shape: route ? route.map((v, i) => i % 2 ? v : `${i ? 'L' : 'M'}${v}`).join(' ').replaceAll(' L', 'L') : null,
    bests: [...bike ? Object.entries(curve).map(([at, value]) => ({ kind: 'power' as const, at: Number(at), value })) : [], ...Object.entries(fast).map(([at, value]) => ({ kind: 'distance' as const, at: Number(at), value }))], streams: a.streams, ...(a.cut ? { cut: a.cut } : {}) };
}

/** Climbed: rises once they pass 2 m, as 1.0 counts them, so that a satellite's wobble isn't a hill. */
const climbed = (ele: Float64Array) => { let base = Infinity, up = 0; for (const v of ele) if (v < base) base = v; else if (v - base >= 2) { up += v - base; base = v; } return Math.round(up); };
function lapsOf(laps: RecordedLap[], a: Recording): Lap[] {
  const end = a.s.t.at(-1)!, ps = perSecond(a), mean = (c: Float64Array | undefined, over = -1) => { let n = 0, sum = 0; for (const v of c ?? []) if (v > over) { sum += v; n++; } return n ? Math.round(sum / n) : undefined; };
  // (so that a file of laps each as long as the ride isn't gone through for every one)
  let left = 3 * ps.moving.length;
  return laps.filter((l) => l.start >= 0 && l.start < end && l.secs > 0).map((l) => {
    const from = Math.ceil(l.start), till = Math.min(ps.moving.length, Math.ceil(l.start + l.secs)), cut = (c?: Float64Array) => c?.subarray(from, till), lap: Lap = { at: to(l.start, 1), secs: to(l.secs, 1), metres: l.dist ? to(l.dist, 1) : undefined };
    if ((left -= till - from) < 0) return some(lap); const p = cut(ps.pwr)?.filter((_, i) => ps.moving[from + i]), dist = cut(ps.dist)?.filter((v) => !Number.isNaN(v)); if (!lap.metres && dist?.length) lap.metres = to(Math.max(0, dist.at(-1)! - dist[0]!), 1) || undefined;
    let roll = 0, sum = 0; if (p && p.length >= 30) { for (let i = 0; i < p.length; i++) { roll += (p[i]! || 0) - (p[i - 30] || 0); if (i >= 29) sum += (roll / 30) ** 4; } lap.np = Math.round((sum / (p.length - 29)) ** .25); }
    return some({ ...lap, avgPwr: mean(p), avgHr: mean(cut(ps.hr), 0), avgCad: mean(cut(ps.cad), 0), ascent: ps.ele ? climbed(cut(ps.ele)!) : undefined });
  });
}

/** The distances a best is kept for, and the most metres a second anyone goes: past it, a satellite jumped, and no best runs over that. */
const FAST: { [S in Sport]?: { at: number[]; most: number; /** metres that come all at once: a length */ step: number } } = { run: { at: [400, 800, 1000, 1609, 3000, 5000, 10000, 21097, 42195], most: 12.5, step: 1 }, swim: { at: [100, 200, 400, 800, 1500], most: 3, step: 60 } };
function fastest(s: Samples, sport: Sport): { [metres: string]: number } {
  const of = FAST[sport], out: { [metres: string]: number } = {}; if (!of || !s.dist) return out;
  // (only where it moved on. A pool's distance comes a length at a time, and a length begins where the last ended)
  let run: [t: number, d: number][] = []; const parts = [run];
  for (let i = 0; i < s.t.length; i++) { const t = s.t[i]!, d = s.dist[i], last = run.at(-1); if (d == null || last && d === last[1]) continue; if (last && (d < last[1] || d - last[1] > of.most * (t - last[0]) + of.step)) parts.push(run = []); run.push([t, d]); }
  for (const at of of.at) { let best = Infinity;
    for (const run of parts) for (let i = 0, j = 1; j < run.length; j++) { const want = run[j]![1] - at; if (want < run[0]![1]) continue; while (run[i + 1]![1] <= want) i++; const [t, d] = run[i]!, [t2, d2] = run[i + 1]!; best = Math.min(best, run[j]![0] - (t + (want - d) / (d2 - d) * (t2 - t))); }
    if (best < Infinity && best >= at / of.most) out[at] = Math.round(best); }
  return out;
}

/** Its line, thinned: from each point kept, on as far as one straight stretch passes within a few metres of everywhere between. Once through, however long it is. */
function lineOf(s: Samples): string | null {
  const at: [lat: number, lon: number][] = []; for (let i = 0; i < s.t.length; i++) if (s.lat?.[i] != null && s.lon?.[i] != null) at.push([s.lat[i]!, s.lon[i]!]); if (at.length < 2) return null;
  const thin = (near: number) => {
    const kept = [at[0]!], flat = Math.cos(at[0]![0] * Math.PI / 180), TURN = 2 * Math.PI; let a = 0, last = 0, base = 0, lo = 0, hi = 0, far = 0, steps = 30 * at.length + 1000;
    for (let i = 1; i < at.length; i++) {
      // (a line no one could have ridden goes back over itself at every turn: past this many it's every so many points)
      if (--steps < 0) { const each = Math.ceil(at.length / 4000); return at.filter((_, k) => k % each === 0 || k === at.length - 1); }
      const y = (at[i]![0] - at[a]![0]) * 111320, x = ((at[i]![1] - at[a]![1] + 540) % 360 - 180) * 111320 * flat, d = Math.hypot(x, y); if (d <= near && far <= 2 * near) continue;
      const way = Math.atan2(y, x), half = Math.asin(Math.min(1, near / d)); if (!far) { base = way; lo = -half; hi = half; far = d; last = i; continue; }
      let off = way - base; if (off > Math.PI) off -= TURN; else if (off < -Math.PI) off += TURN;
      // (turned off, or come back on itself: the stretch ends at the one before, and this one's looked at again from there)
      if (off < lo || off > hi || d < far - near) { kept.push(at[last]!); a = last; far = 0; i = last; continue; } lo = Math.max(lo, off - half); hi = Math.min(hi, off + half); far = Math.max(far, d); last = i;
    }
    kept.push(at.at(-1)!); return kept;
  };
  let near = 3, points = thin(near); while (points.length > 4000) points = thin(near *= 2);
  // (two that are written the same are one)
  const kept = points.filter((p, i) => !i || points[i - 1]!.some((v, k) => Math.round(v * 1e5) !== Math.round(p[k]! * 1e5))); return kept.length > 1 ? encode(kept) : null;
}

const SPORTS = 'ride|run|swim|walk|hike|row|cycle|workout|activity|strength|weight training|yoga|cycling|biking|running|swimming|walking|hiking|rowing', KINDS = '(?:e-?bike|mountain bike|gravel|road|virtual|indoor|outdoor|trail|track|treadmill|pool|lap|open water)';
const MADE = [new RegExp(`^(?:(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day )?(?:early |late )?(?:morning|lunch|lunchtime|midday|afternoon|evening|night) )?(?:${KINDS} )?(?:${SPORTS})$`, 'i'), /^\S.* (?:Cycling|Biking|Running|Walking|Hiking|Swimming|Rowing)$/, /^[\d\s:./_TZ+-]*$/, /^(?:activity|track|new track|route|course|export|untitled|unnamed)[\s_#-]*\d*(?:\.\w{2,4})?$/i];
/** Whether a title is only what a watch or a service puts when nobody said: "Morning Ride", "Lewes Cycling", a date. One that somebody wrote is better than any of those. */
export const madeUp = (title: string): boolean => MADE.some((m) => m.test(title.trim()));
