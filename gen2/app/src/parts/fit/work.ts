// The worker that reads training files, so that a long one never stops the page. tools/build.mjs makes it a file of its own, and only
// ./read.ts talks to it. What it says of a file is to be shown until InFlite has read it too: core works each out again, by the same sums.
// A job hands over one thing at a time and waits to be asked for the next, so that a zip of a thousand rides is never all in memory, and
// what a screen is waiting for goes in between.
import { FILE, activityFromFit, activityFromGpx, activityFromTcx, alignTracks, fromStreams, perSecond, prepare, readFit, routeShape, soundFit, soundText, summarise, unpack, workoutFromCourse, workoutFromFit, workoutFromZwo, type Activity, type LonLat, type Sampled, type Streams, type Track, type Workout } from '@inflite/fit';
import { climbs } from '@inflite/fit/route/climb.ts'; import { apart } from '@inflite/fit/route/line.ts';
import { flatTrials, planTimeTrial, targetPower, type PaceOptions, type PacePlan } from '@inflite/fit/pacing/model.js'; import { compareRace, type RaceSplit } from '@inflite/fit/pacing/comparison.js';

/* ---- what it's asked, and what it answers ---- */
/** Something that was done. `metres` and `climb` are null when they aren't known, and `shape` is its outline, in a box of 100. */
export interface Did { start: number; sport: string; /** the file didn't say its sport */ guessed: boolean; indoor: boolean; name: string; device: string | null; secs: number; metres: number | null; climb: number | null; shape: string | null; /** how many readings were left out, after a jump of more than a day */ cut?: number }
/** One file: by itself, or in a zip, where `at` is its place. `sum`: its SHA-256. A file with several activities in it is a triathlon's. */
export type Found = { at: number; zip: boolean; name: string; size: number; sum: string } & ({ is: 'activity'; /** what it is, whatever it's called */ kind: 'fit' | 'gpx' | 'tcx'; all: Did[] } | { is: 'workout'; workout: Workout } | { is: 'route' } | { is: 'no'; /** what to tell a person */ say: string; /** in a zip, and nothing to do with training */ other?: true });
/** A file's own bytes, or null when it isn't what it was. */
export interface Taken { at: number; bytes: ArrayBuffer | null }
/** `s` is each reading as it was, and `each` the same as one a second, with NaN where there was nothing. */
export type Traces = Sampled & { each: ReturnType<typeof perSecond> };
/** The race as it was planned beside the ride of it. `replayS`: what the plan makes of the power that was really ridden. */
export interface Beside { splits: (RaceSplit & { replay?: number })[]; activityStart: number; raceStart: number; actual: number; distanceM: number; replayS: number | null }
/** What there was beside a place: watts and beats a minute, over the half minute it's in the middle of. */
export interface Felt { watts: number | null; heart: number | null }
/** Where one went, at places as far along it as each other, 240 at most, and their best round there beside it at about eighty of them. Everything's in metres and seconds: the words are for whoever draws it. */
export interface Against {
  /** across and down in a box of 1000, north up */ x: number[]; y: number[]; loop: boolean; metres: number; /** seconds of it moving */ moving: number;
  /** 0 to 1, from its lowest; null: how high it was isn't known, or isn't to be believed */ up: number[] | null; /** how hard, 0 to 1; null: nothing says */ hard: (number | null)[] | null;
  top: { at: number; height: number } | null; /** between which places it climbs, and comes down */ climbs: { from: number; to: number }[]; downs: { from: number; to: number }[];
  /** `at` and `them` are places. `them`: where their best was after as long moving. `gap`: seconds moving, more than nothing is ahead of it. `slope`: % */
  stops: ({ at: number; metres: number; slope: number | null; them?: number; gap?: number; theirs?: Felt } & Felt)[];
  /** the two were on the same road, the same way round. Left out where there was nothing to set it beside */ same?: boolean;
}
export interface Jobs {
  read: { ask: { file: Blob; name: string }; got: Found; done: void };
  take: { ask: { file: Blob; name: string; want: { at: number; sum: string }[] }; got: Taken; done: void };
  /** `packed`: samples as InFlite gives them, or a recording that's still on this device */ trace: { ask: { packed: ArrayBuffer; sport?: string; indoor?: boolean }; got: never; done: Traces };
  plan: { ask: { coords: LonLat[]; options: PaceOptions }; got: never; done: PacePlan };
  goal: { ask: { coords: LonLat[]; options: Omit<PaceOptions, 'ftpWatts'>; secs: number }; got: never; done: { ftpWatts: number; timeS: number } | null };
  flats: { ask: { options: PaceOptions }; got: never; done: { distanceM: number; timeS: number }[] };
  beside: { ask: { plan: { coords: LonLat[]; options: PaceOptions; segments: Parameters<typeof compareRace>[0]['segments'] }; packed: ArrayBuffer }; got: never; /** `why`: the ride's fine, and it isn't of this race */ done: Beside | { why: string } };
  /** `by`: the numbers they had then */ against: { ask: { packed: ArrayBuffer; best?: ArrayBuffer; sport: string; by: { ftp?: number; heart?: number } }; got: never; /** null: it doesn't say where it went */ done: Against | null };
}
export type Asked = { [K in keyof Jobs]: { id: number; do: K; ask: Jobs[K]['ask'] } }[keyof Jobs] | { id: number; stop?: true };
export type Told = { id: number } & ({ got: unknown } | { done: unknown } | { /** as the contract calls it */ error: 'cannot'; /** what to tell a person */ say: string });
export interface Port { postMessage(m: unknown, hand?: Transferable[]): void; addEventListener(t: 'message', f: (e: MessageEvent) => void): void; addEventListener(t: 'error' | 'messageerror', f: () => void): void }
/** What the training package gives. Given another way in a test. */
export interface Reads { fromStreams(s: Streams): Sampled }

/* ---- a file ---- */
const MB = 1024 ** 2, EACH = 25 * MB, ZIP = 500 * MB;
/** One at a time, so what's in a zip may come to more than a device could hold. A recording may be as long as InFlite takes. */
const LIMITS = { each: EACH, all: 4096 * MB, files: 5000 };
const KINDS = 'FIT, GPX, TCX, ZWO, ERG and MRC files', DAMAGED = 'This is damaged, or part of it is missing.', FULL = 'This device hasn’t enough memory free to open this. Close some other apps and choose it again, or add it from a computer.', OURS = /\.(fit|gpx|tcx|zwo|erg|mrc|zip)(\.gz)?$/i;
/** The readers' own refusals are written for a person. Anything else is a file they weren't made for, unless it's this device that couldn't. */
const words = (e: unknown) => e instanceof RangeError && /alloc|memory/i.test(e.message) ? FULL : e instanceof Error && e.constructor === Error ? e.message : DAMAGED;
const sumOf = async (b: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** By itself, to be given away: it may be part of something larger. */
const alone = (b: Uint8Array<ArrayBuffer>) => b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer;

type Kind = 'fit' | 'gpx' | 'tcx' | 'zwo' | 'course';
/** By what's in it, and by its name only when that doesn't say: a file may have been given any name on its way. */
function kindOf(b: Uint8Array, name: string): Kind | null {
  if (String.fromCharCode(...b.subarray(8, 12)) === '.FIT') return 'fit'; const head = new TextDecoder().decode(b.subarray(0, 2000));
  for (const [rx, kind] of [[/<(\w+:)?gpx\b/i, 'gpx'], [/<(\w+:)?TrainingCenterDatabase\b/i, 'tcx'], [/<workout_file\b/i, 'zwo'], [/\[COURSE HEADER\]/i, 'course']] as const) if (rx.test(head)) return kind;
  const end = /\.(fit|gpx|tcx|zwo|erg|mrc)$/i.exec(name)?.[1]?.toLowerCase(); return end === 'erg' || end === 'mrc' ? 'course' : (end as Kind | undefined) ?? null;
}
function read(b: Uint8Array<ArrayBuffer>, name: string): Activity[] | Workout | 'route' | null {
  const kind = kindOf(b, name); if (!kind) return null;
  if (kind === 'fit') { soundFit(b); try { return activityFromFit(b, name); } catch (e) { const type = readFit(b).messages.fileId?.[0]?.type; if (type === FILE.workout) return workoutFromFit(b, name); if (type === FILE.course) return 'route'; throw e; } }
  const text = new TextDecoder().decode(b); if (kind === 'zwo') return workoutFromZwo(text, name); if (kind === 'course') return workoutFromCourse(text, name); soundText(text);
  // (a way to go has places and no times, or one time for all of them. Only a file with no ride in it is looked at for one)
  if (kind === 'gpx') try { return [activityFromGpx(text, name)]; } catch (e) { if ((text.match(/<(?:\w+:)?(?:trkpt|rtept)\b/gi)?.length ?? 0) > 1) return 'route'; throw e; }
  // (1.0's reader takes the first activity in a TCX, so each is given to it by itself, as core does)
  const each = text.match(/<(?:\w+:)?Activity\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:\w+:)?Activity>)/gi) ?? [text], out: Activity[] = []; let why: unknown; if (each.length > 200) throw new Error('This has too many activities in it: 200 is the most. Split it first, then add the parts.');
  for (const x of each) try { out.push(activityFromTcx(x, name)); } catch (e) { why ??= e; } if (out.length) return out; if (/<(?:\w+:)?Course\b/i.test(text)) return 'route'; throw why;
}
function did(a: Activity): Did {
  const sum = summarise(a), box = routeShape(a.s), pairs = box && Array.from({ length: box.length / 2 }, (_, i) => `${box[i * 2]} ${box[i * 2 + 1]}`);
  return { start: a.start, sport: a.sport, guessed: a.guessed, indoor: a.indoor, name: a.name, device: a.device, secs: Math.round(sum.secs), metres: sum.dist > 0 ? Math.round(sum.dist) : null, climb: a.s.ele ? Math.round(sum.ascent) : null, shape: pairs && `M${pairs.join('L')}`, ...a.cut ? { cut: a.cut } : {} };
}
/** What's in it, a file at a time, or why one can't be had. The same each time it's opened, so a place in it is enough to find one again. */
async function* opened(file: Blob, name: string): AsyncGenerator<{ at: number; zip: boolean; name: string } & ({ bytes: Uint8Array<ArrayBuffer> } | { why: string; say: string })> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer()), zip = head[0] === 0x50 && head[1] === 0x4b, most = zip ? ZIP : EACH;
  if (!file.size) return yield { at: 0, zip, name, why: 'empty', say: 'There’s nothing in this file.' };
  if (file.size > most) return yield { at: 0, zip, name, why: 'big', say: zip ? `Too big: ${ZIP / MB} MB is the most in one zip. Unzip it first, then add the files.` : `Too big: ${EACH / MB} MB is the most, packed or not.` };
  let at = 0; for await (const f of unpack(new Uint8Array(await file.arrayBuffer()), { ...LIMITS, name })) yield { ...f, at: at++, zip };
}

/* ---- one, and their best round there ---- */
const ALONG = 240, STOPS = 80, /** seconds each side of a place that what's measured is the middle of */ ROUND = 15, /** the least it's drawn as high as: a canal path isn't a mountain */ HIGH = 60;
interface Ridden { track: Track; each: ReturnType<typeof perSecond>; /** seconds moving, by the second */ moved: Float64Array }
/** (what was run is lined up by the same sums: they ask for a ride, and look at nothing that isn't in both) */
function ridden(s: Sampled['s'], sport: string): Ridden { const each = perSecond({ s, sport, indoor: false }), moved = new Float64Array(each.moving.length + 1); each.moving.forEach((m, i) => { moved[i + 1] = moved[i]! + m; }); return { track: prepare({ sport: 'ride', s }), each, moved }; }
const movedAt = ({ moved }: Ridden, sec: number): number => { const x = Math.min(moved.length - 1, Math.max(0, sec)), i = Math.floor(x); return moved[i]! + ((moved[i + 1] ?? moved[i]!) - moved[i]!) * (x - i); };
function around(c: Float64Array | undefined, sec: number): number | null { let sum = 0, n = 0; if (c) for (let i = Math.max(0, Math.round(sec) - ROUND); i <= Math.min(c.length - 1, Math.round(sec) + ROUND); i++) { const v = c[i]!; if (v === v) { sum += v; n++; } } return n ? sum / n : null; }
const feltAt = ({ each: e }: Ridden, sec: number): Felt => { const read = (c: Float64Array | undefined) => { const v = around(c, sec); return v === null ? null : Math.round(v); }; return { watts: e.pwr?.some((v) => v > 0) ? read(e.pwr) : null, heart: e.hr?.some((v) => v > 0) ? read(e.hr) : null }; };
/** The first sample that's so far along. */
const sampleAt = (t: Track, metres: number): number => { let lo = 0, hi = t.n - 1; while (lo < hi) { const m = lo + hi >> 1; if (t.distance[m]! < metres) lo = m + 1; else hi = m; } return lo; };
/** How high each place is, over the ground nearest it. Null: too little of it was read, or it's all one figure, or it goes up and down as no road does. */
function heightsOf({ s, distance, n }: Track, places: number, step: number): number[] | null {
  if (!s.ele) return null; const sum = new Float64Array(places), of = new Float64Array(places), wide = Math.max(step / 2, 20);
  for (let i = 0; i < n; i++) { const h = s.ele[i]; if (typeof h !== 'number' || !Number.isFinite(h) || h < -450 || h > 9000) continue; for (let k = Math.max(0, Math.ceil((distance[i]! - wide) / step)); k <= Math.min(places - 1, Math.floor((distance[i]! + wide) / step)); k++) { sum[k]! += h; of[k]!++; } }
  const known = Array.from(of, (_, k) => k).filter((k) => of[k]); if (known.length < places * .9) return null; let j = 0;
  const all = Array.from(of, (m, k) => { if (m) return sum[k]! / m; while (j < known.length - 1 && known[j + 1]! < k) j++; const a = known[j]!, b = known[j + 1] ?? a, ha = sum[a]! / of[a]!, hb = sum[b]! / of[b]!; return k <= a || a === b ? ha : k >= b ? hb : ha + (hb - ha) * (k - a) / (b - a); });
  if (Math.max(...all) - Math.min(...all) < 1) return null; const far = Math.max(1, Math.round(50 / step)); let steep = 0; for (let k = far; k < places; k++) if (Math.abs(all[k]! - all[k - far]!) > .4 * far * step) steep++; return steep > places * .02 ? null : all;
}
/** When one was nearest a place it was near at sample `j`: between two samples as often as on one, and half a second of that is four metres of road. */
function passed({ s }: Track, [lat, lon]: [lat: number, lon: number], j: number): number {
  let near = Infinity, at = s.t[j]!; const flat = Math.cos(lat * Math.PI / 180), xy = (i: number): [number, number] | null => { const x = s.lon?.[i], y = s.lat?.[i]; return typeof x === 'number' && typeof y === 'number' ? [(x - lon) * flat, y - lat] : null; };
  for (let i = Math.max(0, j - 4); i < Math.min(s.t.length - 1, j + 4); i++) { const p = xy(i), q = xy(i + 1); if (!p || !q) continue; const dx = q[0] - p[0], dy = q[1] - p[1], long = dx * dx + dy * dy, f = long ? Math.min(1, Math.max(0, -(p[0] * dx + p[1] * dy) / long)) : 0, off = Math.hypot(p[0] + dx * f, p[1] + dy * f); if (off < near) { near = off; at = s.t[i]! + (s.t[i + 1]! - s.t[i]!) * f; } } return at;
}
const two = (v: number) => Math.round(v * 100) / 100, share = (v: number) => two(Math.min(1, Math.max(0, v)));
export function againstOf(a: Ridden, b: Ridden | null, by: { ftp?: number; heart?: number }): Against | null {
  const { track: t, each: e } = a, all = t.length, n = Math.min(ALONG, t.gps.length); if (n < 2 || all < 100) return null; const step = all / (n - 1), on = Array.from({ length: n }, (_, k) => k);
  // where it was, and when, at each place
  const samples = on.map((k) => k === n - 1 ? t.n - 1 : sampleAt(t, k * step)), secs = samples.map((i, k) => { if (!i || i === t.n - 1) return t.s.t[i]!; const from = t.distance[i - 1]!, long = t.distance[i]! - from; return t.s.t[i - 1]! + (t.s.t[i]! - t.s.t[i - 1]!) * (long > 0 ? Math.min(1, (k * step - from) / long) : 1); }); let g = 0;
  const points = on.map((k): [lat: number, lon: number] => { const m = k * step; while (g < t.gps.length - 2 && t.distance[t.gps[g + 1]!.i]! < m) g++; const p = t.gps[g]!, q = t.gps[g + 1]!, from = t.distance[p.i]!, long = t.distance[q.i]! - from, f = long > 0 ? Math.min(1, Math.max(0, (m - from) / long)) : 0; return [p.point[1] + (q.point[1] - p.point[1]) * f, p.point[0] + (q.point[0] - p.point[0]) * f]; });
  const flat = Math.cos(points[0]![0] * Math.PI / 180), xs = points.map((p) => p[1] * flat), ys = points.map((p) => -p[0]), x0 = Math.min(...xs), y0 = Math.min(...ys), wide = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0); if (!(wide > 0)) return null; const box = (v: number, from: number) => Math.round((v - from) / wide * 1000);
  const heights = heightsOf(t, n, step), low = heights ? Math.min(...heights) : 0, tall = heights ? Math.max(...heights) - low : 0, places = (h: number[]) => climbs(h, all).map((c) => ({ from: Math.round(c.from / step), to: Math.round(c.to / step) })), over = Math.max(1, Math.round(100 / step));
  // (half of what they can hold for an hour is the easy end of it, and all of that the hard end; of a heart, which never falls so far, seven tenths)
  const watts = by.ftp && e.pwr?.some((v) => v > 0) ? (sec: number) => { const v = around(e.pwr, sec); return v === null ? null : share((v / by.ftp! - .5) / .5); } : null, beats = !watts && by.heart && e.hr?.some((v) => v > 0) ? (sec: number) => { const v = around(e.hr, sec); return v === null ? null : share((v / by.heart! - .7) / .3); } : null, hard = (watts ?? beats) && secs.map((watts ?? beats)!);
  // Where their best was at the same place, and how long that had taken it, moving. (a gap is the middle of three places, but at each end, as no satellite knows a place to the metre)
  const same = b && alignTracks(t, b.track), mine = secs.map((x) => movedAt(a, x)), there = same && on.map((k) => { const j = same(samples[k]!); return j === null ? null : k && k < n - 1 ? passed(b.track, points[k]!, j) : b.track.s.t[j]!; }), raw = there?.map((x, k) => x === null ? null : movedAt(b!, x) - mine[k]!), gaps = raw?.map((v, k) => v === null ? null : !k ? 0 : k === n - 1 ? v : ((raw[k - 1] ?? v) + v + (raw[k + 1] ?? v)) / 3), known = gaps ? on.filter((k) => gaps[k] !== null) : [], took: number[] = []; for (const k of known) took.push(Math.max(took.at(-1) ?? 0, mine[k]! + gaps![k]!));
  const themAt = (moving: number): number => { let i = 0; while (i < took.length - 2 && took[i + 1]! < moving) i++; const from = took[i]!, long = (took[i + 1] ?? from) - from, f = long > 0 ? Math.min(1, Math.max(0, (moving - from) / long)) : moving > from ? 1 : 0; return Math.round((known[i]! + ((known[i + 1] ?? known[i]!) - known[i]!) * f) * 10) / 10; };
  const every = Math.max(1, Math.round(n / STOPS)), stops = on.filter((k) => k % every === 0 || k === n - 1).map((k): Against['stops'][number] => { const from = Math.max(0, k - over), to = Math.min(n - 1, k + over), gap = gaps?.[k]; return { at: k, metres: k * step, slope: heights ? (heights[to]! - heights[from]!) / ((to - from) * step) * 100 : null, ...feltAt(a, secs[k]!), ...(gap === null || gap === undefined ? {} : { gap, them: themAt(mine[k]!), theirs: feltAt(b!, there![k]!) }) }; });
  return { x: xs.map((v) => box(v, x0)), y: ys.map((v) => box(v, y0)), loop: apart(points[0]!, points[n - 1]!) < Math.min(500, Math.max(100, all * .03)), metres: all, moving: a.moved.at(-1)!, up: heights && heights.map((h) => share((h - low) / Math.max(HIGH, tall))), hard, top: heights && tall >= 10 ? { at: heights.reduce((m, h, k) => h > heights[m]! ? k : m, 0), height: low + tall } : null, climbs: heights ? places(heights) : [], downs: heights ? places([...heights].reverse()).map((c) => ({ from: n - 1 - c.to, to: n - 1 - c.from })).reverse() : [], stops, ...(b ? { same: !!same } : {}) };
}

/* ---- the jobs ---- */
type Doing = { [K in keyof Jobs]: (ask: Jobs[K]['ask'], sums: Reads) => AsyncGenerator<Jobs[K]['got'], Jobs[K]['done']> };
/** Samples as InFlite gives them, or a whole recording. */
async function sampled(packed: ArrayBuffer, sums: Reads): Promise<Sampled & { sport?: string; indoor?: boolean }> {
  for await (const f of unpack(new Uint8Array(packed), { each: 64 * MB, all: 64 * MB, files: 1 })) {
    if (!('bytes' in f)) throw new Error(f.say); if (f.bytes[0] === 0x7b) return sums.fromStreams(JSON.parse(new TextDecoder().decode(f.bytes)) as Streams);
    const all = read(f.bytes, ''); if (Array.isArray(all) && all[0]) return { start: all[0].start, s: all[0].s, sport: all[0].sport, indoor: all[0].indoor };
  }
  throw new Error(DAMAGED);
}
const DO: Doing = {
  async *read({ file, name }) {
    let any = false, zip = false;
    for await (const f of opened(file, name)) {
      zip = f.zip; const about = { at: f.at, zip, name: f.name || name, size: 'bytes' in f ? f.bytes.length : 0, sum: 'bytes' in f ? await sumOf(f.bytes) : '' }, no = (say: string, other = false): Found => ({ ...about, is: 'no', say, ...zip && other ? { other: true } : {} }); let out: Found;
      if (!('bytes' in f)) out = no(f.say, !['many', 'most', 'empty'].includes(f.why) && f.name !== name && !OURS.test(f.name));
      // (a workout's id is from what's in it: by the clock, as 1.0 has it, a zip's would share one, and each would be kept over the last)
      else try { const r = read(f.bytes, f.name); out = r === null ? no(`InFlite can’t read this kind of file. It takes ${KINDS}.`, true) : r === 'route' ? { ...about, is: 'route' } : Array.isArray(r) ? { ...about, is: 'activity', kind: kindOf(f.bytes, f.name) as 'fit' | 'gpx' | 'tcx', all: r.map(did) } : { ...about, is: 'workout', workout: { ...r, id: `w${about.sum.slice(0, 20)}` } }; } catch (e) { out = no(words(e)); }
      any ||= !(out.is === 'no' && out.other); yield out;
    }
    if (zip && !any) yield { at: -1, zip, name, size: 0, sum: '', is: 'no', say: `There’s nothing in this zip that InFlite can read. It takes ${KINDS}.` };
  },
  async *take({ file, name, want }) {
    const left = new Map(want.map((w) => [w.at, w.sum])); if (!left.size) return;
    // (it may have been written over since it was looked at, so each is what it was or it isn't given)
    for await (const f of opened(file, name)) { const sum = left.get(f.at); if (sum === undefined) continue; left.delete(f.at); yield { at: f.at, bytes: 'bytes' in f && await sumOf(f.bytes) === sum ? alone(f.bytes) : null }; if (!left.size) return; }
    for (const at of left.keys()) yield { at, bytes: null };
  },
  async *trace({ packed, sport, indoor }, sums) { const a = await sampled(packed, sums); return { start: a.start, s: a.s, temp: a.temp ?? null, each: perSecond({ s: a.s, sport: sport ?? a.sport ?? 'ride', indoor: indoor ?? a.indoor }) }; },
  async *plan({ coords, options }) { return planTimeTrial(coords, options); },
  async *goal({ coords, options, secs }) { return targetPower(coords, options, secs); },
  async *flats({ options }) { return flatTrials(options); },
  async *beside({ plan, packed }, sums) {
    const a = await sampled(packed, sums); let found; try { found = compareRace(plan, { sport: 'ride', start: a.start, s: a.s }); } catch (e) { return { why: words(e) }; }
    const { recorded, ...review } = found, again = recorded && planTimeTrial(plan.coords, { ...plan.options, recorded });
    return { ...review, splits: again ? review.splits.map((x, i) => ({ ...x, replay: again.segments[i]!.elapsedS })) : review.splits, replayS: again?.timeS ?? null };
  },
  async *against({ packed, best, sport, by }, sums) {
    const a = ridden((await sampled(packed, sums)).s, sport); let b: Ridden | null = null, lost = false; if (best) try { b = ridden((await sampled(best, sums)).s, sport); } catch { lost = true; } const out = againstOf(a, b, by); return out && lost ? { ...out, same: false } : out;
  },
};
/** What's given away rather than copied. */
const hand = (v: unknown): Transferable[] => { const x = (v ?? {}) as Partial<Taken & Traces>; return x.bytes ? [x.bytes] : x.each ? Object.values(x.each).map((c) => c.buffer as ArrayBuffer) : []; };

export function serve(port: Port, sums: Reads = { fromStreams }): void {
  const on = new Map<number, AsyncGenerator<unknown, unknown>>();
  port.addEventListener('message', async ({ data: m }: MessageEvent<Asked>) => {
    const { id } = m; if ('stop' in m) { void on.get(id)?.return(undefined); on.delete(id); return; } if ('do' in m) on.set(id, (DO[m.do] as (ask: unknown, sums: Reads) => AsyncGenerator<unknown, unknown>)(m.ask, sums)); const job = on.get(id); if (!job) return;
    try { const r = await job.next(); if (!on.has(id)) return; if (r.done) on.delete(id); port.postMessage({ id, [r.done ? 'done' : 'got']: r.value }, hand(r.value)); }
    // (one the page can't be reached to read, or has been written over since, says so by a name of its own)
    catch (e) { on.delete(id); port.postMessage({ id, error: 'cannot', say: e instanceof DOMException ? 'This couldn’t be opened. It may have been moved or changed since it was chosen: choose it again.' : words(e) }); }
  });
}
// (the pacing model answers messages itself wherever it's loaded in a worker, so that's taken away first)
if ('WorkerGlobalScope' in globalThis) { (self as unknown as { onmessage: null }).onmessage = null; serve(self as unknown as Port); }
