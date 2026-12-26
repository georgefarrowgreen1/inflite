// The sums behind one activity's page, from its samples as one a second (parts/fit/read.ts): lanes to read, a stretch of them in words, its line
// in colours, and two of them on the same road. A stretch is kept in whole seconds, and `to` is the first that isn't in it. Pure.
import { HR_ZONES, ZONES, type perSecond } from '@inflite/fit';
import { alongs, apart, type Point } from '@inflite/fit/route/line.ts';
import type { Sport } from '@inflite/contract';
import type { EffortLevel, Lane, ReadPoint } from '@inflite/ui';
import { distance, inHeight, lengthName, longWay } from '../../parts/words.ts';

export type Each = ReturnType<typeof perSecond>;
export interface Stretch { from: number; to: number }
/** The most a chart is given: any more are narrower than a finger, or a dot of a screen. And the most a map draws. */
export const PLACES = 900, POINTS = 1500;
const two = (n: number) => String(n).padStart(2, '0'), real = (v: number | undefined): v is number => v !== undefined && Number.isFinite(v);

/* ---- in words ---- */
/** 860 is "14:20" */
export const clock = (secs: number) => { const s = Math.max(0, Math.round(secs)), h = Math.floor(s / 3600); return `${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`; };
/** 465 is "7 min 45" */
export const lasting = (secs: number) => { const s = Math.round(secs); return s < 60 ? `${s} sec` : s < 3600 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ''}` : lengthName(s / 60); };
/** Slower than this is standing still, on foot. */
const STILL = .4, onFoot = (sport: Sport) => sport === 'run' || sport === 'walk', paced = (sport: Sport) => onFoot(sport) || sport === 'swim';
/** What a pace is for: a kilometre, a mile, or 100 metres of a pool, which is in metres everywhere. */
const per = (sport: Sport) => sport === 'swim' ? { metres: 100, unit: 'for 100 m' } : { metres: longWay().metres, unit: `a ${longWay().one}` };
const paceOf = (mps: number, sport: Sport) => mps < STILL ? null : clock(per(sport).metres / mps), speedOf = (mps: number) => (mps * 3600 / longWay().metres).toFixed(1);
/** Metres a second as people say it: "5:23 a km", "1:40 for 100 m", "28.8 km/h" */
export const fastSaid = (mps: number, sport: Sport) => paced(sport) ? (paceOf(mps, sport) ?? 'still') + (mps < STILL ? '' : ` ${per(sport).unit}`) : `${speedOf(mps)} ${longWay().fast}`;
const feet = () => longWay().one !== 'km';
/** A short way in metres, as nobody says 0.9 km of a hill. */
export const wayName = (metres: number) => !feet() && metres < 995 ? `${Math.round(metres)} m` : distance(metres);

/* ---- how fast, second by second ---- */
const fasts = new WeakMap<Each, Float64Array | null>();
/** Its own speed, or what its distance makes of it, over ten seconds, as a watch does. */
function fast(e: Each): Float64Array | null {
  const had = fasts.get(e); if (had !== undefined) return had; let out: Float64Array | null = null;
  if (e.spd?.some((v) => v > 0)) out = e.spd; else if (e.dist?.some((v) => v > 0)) { const d = e.dist, n = d.length; out = new Float64Array(n).fill(NaN); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 5), b = Math.min(n - 1, i + 5), v = (d[b]! - d[a]!) / (b - a); if (Number.isFinite(v)) out[i] = Math.max(0, v); } }
  fasts.set(e, out); return out;
}
const lengthIn = (e: Each) => e.moving.length;
/** The average of what was read, and nothing when nothing was. */
function mean(c: Float64Array | null | undefined, from: number, to: number): number | null { let sum = 0, n = 0; if (c) for (let i = Math.max(0, from); i < Math.min(c.length, to); i++) { const v = c[i]!; if (v === v) { sum += v; n++; } } return n ? sum / n : null; }

/* ---- lanes ---- */
export interface Lanes { /** seconds to a place */ step: number; secs: number; clock: string[]; lanes: Lane[] }
/** One lane for each thing that was measured. Null: nothing was. */
export function lanesOf(e: Each, sport: Sport): Lanes | null {
  const secs = lengthIn(e), step = Math.max(1, Math.ceil(secs / PLACES)), n = Math.ceil(secs / step), some = (c?: Float64Array | null) => !!c && c.some((v) => v > 0), v = fast(e), thin = (c: Float64Array) => Array.from({ length: n }, (_, k) => mean(c, k * step, (k + 1) * step)), whole = (x: number) => String(Math.round(x)), lanes: Lane[] = [];
  if (some(e.pwr)) lanes.push({ name: 'Power', unit: 'W', values: thin(e.pwr!), format: whole }); if (some(e.hr)) lanes.push({ name: 'Heart rate', unit: 'bpm', values: thin(e.hr!), format: whole }); if (some(e.cad)) lanes.push({ name: 'Cadence', unit: onFoot(sport) ? 'steps' : sport === 'ride' ? 'rpm' : 'strokes', values: thin(e.cad!), format: whole });
  if (some(v)) lanes.push(paced(sport) ? { name: 'Pace', unit: per(sport).unit, values: thin(v!).map((x) => x !== null && x < STILL ? null : x), format: (x) => paceOf(x, sport) ?? '–' } : { name: 'Speed', unit: longWay().fast, values: thin(v!), format: speedOf });
  if (e.ele?.some((x) => x === x)) lanes.push({ name: 'Height', unit: feet() ? 'ft' : 'm', values: thin(e.ele), format: (x) => whole(inHeight(x)), ground: true });
  return lanes.length ? { step, secs, clock: Array.from({ length: n }, (_, k) => clock(k * step)), lanes } : null;
}
const within = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** Between places on the chart, both of them in it, and seconds. */
export const secondsOf = (l: Pick<Lanes, 'step' | 'secs'>, [a, b]: [number, number]): Stretch => ({ from: a * l.step, to: Math.min(l.secs, (b + 1) * l.step) });
export const placesOf = (l: Pick<Lanes, 'step' | 'clock'>, s: Stretch): [number, number] => { const last = l.clock.length - 1, a = within(Math.floor(s.from / l.step), 0, last); return [a, within(Math.ceil(s.to / l.step) - 1, a, last)]; };

/* ---- a stretch ---- */
export interface Went { secs: number; power?: number; heart?: number; cad?: number; metres?: number; /** % */ slope?: number }
const edge = (c: Float64Array, i: number, by: 1 | -1, end: number) => { for (let k = i; by > 0 ? k <= end : k >= end; k += by) if (real(c[k])) return c[k]!; return null; };
/** Null: there's nothing there. */
export function stretchOf(e: Each, s: Stretch): Went | null {
  const from = Math.max(0, Math.round(s.from)), to = Math.min(lengthIn(e), Math.round(s.to)); if (to <= from) return null; const out: Went = { secs: to - from }, over = (c?: Float64Array) => c?.some((v) => v > 0) ? mean(c, from, to) : null, p = over(e.pwr), h = over(e.hr), c = over(e.cad), last = Math.min(to, lengthIn(e) - 1);
  if (p !== null) out.power = Math.round(p); if (h !== null) out.heart = Math.round(h); if (c !== null) out.cad = Math.round(c);
  if (e.dist) { const a = edge(e.dist, from, 1, last), b = edge(e.dist, last, -1, from); if (a !== null && b !== null && b > a) out.metres = b - a; } else if (e.spd) { const v = mean(e.spd, from, to); if (v) out.metres = v * (to - from); }
  // (less than a hundred metres is as likely the watch's error as a hill)
  if (e.ele && out.metres && out.metres >= 100) { const a = edge(e.ele, from, 1, last), b = edge(e.ele, last, -1, from); if (a !== null && b !== null) out.slope = (b - a) / out.metres * 100; }
  return out;
}
export const slopeSaid = (pc: number) => Math.abs(pc) < .05 ? 'flat' : `${Math.abs(pc).toFixed(1)}% ${pc < 0 ? 'down' : 'up'}`;
/** "254 W, 158 bpm, 3.1 km, 2.4%". How fast is there when power isn't, or on foot, where it's what they read. */
export const wentSaid = (w: Went, sport: Sport) => [w.power !== undefined && `${w.power} W`, w.heart !== undefined && `${w.heart} bpm`, w.metres !== undefined && (w.power === undefined || paced(sport)) && fastSaid(w.metres / w.secs, sport), w.metres !== undefined && wayName(w.metres), w.slope !== undefined && slopeSaid(w.slope)].filter(Boolean).join(', ');
/** "14:20 to 22:05, 7 min 45: 254 W, 158 bpm, 3.1 km, 2.4%" */
export const stretchSaid = (s: Stretch, w: Went, sport: Sport) => { const said = wentSaid(w, sport); return `${clock(s.from)} to ${clock(s.from + w.secs)}, ${lasting(w.secs)}${said ? `: ${said}` : ''}`; };
/** Where its best was: so many seconds by power, or by speed when there's none; or so many metres, the soonest done. */
export function bestOf(e: Each, of: { secs: number } | { metres: number }): Stretch | null {
  const n = lengthIn(e);
  if ('metres' in of) {
    const d = e.dist; if (!d) return null; let best: Stretch | null = null, a = 0; for (let b = 0; b < n; b++) { if (!real(d[b])) continue; for (;;) { let c = a + 1; while (c < b && !real(d[c])) c++; if (c <= b && (!real(d[a]) || d[b]! - d[c]! >= of.metres)) a = c; else break; } if (d[b]! - d[a]! >= of.metres && (!best || b - a < best.to - best.from)) best = { from: a, to: b }; } return best;
  }
  const c = e.pwr?.some((v) => v > 0) ? e.pwr : fast(e), w = Math.round(of.secs); if (!c || w < 1 || w > n) return null; let sum = 0, best = -1, at = 0;
  for (let i = 0; i < n; i++) { const v = c[i]!; sum += v === v ? v : 0; if (i >= w) { const u = c[i - w]!; sum -= u === u ? u : 0; } if (i >= w - 1 && sum > best + 1e-9) { best = sum; at = i - w + 1; } } return best > 0 ? { from: at, to: at + w } : null;
}

/* ---- its line ---- */
export interface Way { line: Point[]; /** the second each point was at */ secs: number[] }
interface Read { t: ArrayLike<number>; lat?: ArrayLike<number | null> | null; lon?: ArrayLike<number | null> | null }
/** Null: it wasn't found anywhere, or it never went anywhere. */
export function wayOf({ t, lat, lon }: Read): Way | null {
  if (!lat || !lon) return null; const line: Point[] = [], secs: number[] = []; let last = -1;
  for (let i = 0; i < t.length; i++) { const a = lat[i], b = lon[i]; if (a === null || a === undefined || b === null || b === undefined || !a && !b || t[i]! <= last) continue; line.push([a, b]); secs.push(t[i]!); last = t[i]!; }
  if (!line.some((p) => apart(p, line[0]!) > 20)) return null; if (line.length <= POINTS) return { line, secs };
  const keep = Array.from({ length: POINTS }, (_, k) => Math.round(k * (line.length - 1) / (POINTS - 1))); return { line: keep.map((i) => line[i]!), secs: keep.map((i) => secs[i]!) };
}
const before = (all: number[], x: number) => { let lo = 0, hi = all.length - 1; while (lo < hi) { const m = lo + hi + 1 >> 1; if (all[m]! <= x) lo = m; else hi = m - 1; } return lo; };
/** Where they were at a second of it. */
export function whereAt(w: Way, sec: number): Point {
  const i = before(w.secs, sec), a = w.line[i]!, b = w.line[i + 1]; if (!b || sec <= w.secs[i]!) return a; const f = (sec - w.secs[i]!) / (w.secs[i + 1]! - w.secs[i]!); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

/* ---- in colours ---- */
export type Colour = 'power' | 'heart' | 'speed' | 'height';
/** `top`: it's whatever is under this, and not under the one before. `range`: the figures, where its name isn't those already. */
export interface Grade { level: EffortLevel; name: string; range?: string; top: number }
export interface With { ftp?: number; heart?: number }
/** Five are spread over the seven colours, so that the hardest is always the last of them. */
const FIVE: EffortLevel[] = [1, 2, 3, 5, 7];
const zones = (all: { name: string; top: number }[], of: number, unit: string, levels: EffortLevel[]): Grade[] => all.map(({ name, top }, i) => { const lo = i ? Math.round(all[i - 1]!.top * of) : 0, hi = Math.round(top * of); return { level: levels[i]!, name, top: top * of, range: !i ? `under ${hi} ${unit}` : Number.isFinite(top) ? `${lo} to ${hi} ${unit}` : `${lo} ${unit} and over` }; });
/** Null when it can't be coloured by that: it wasn't measured, nobody's numbers are known, or it hardly changed. */
export function gradesOf(e: Each, by: Colour, sport: Sport, n: With): Grade[] | null {
  if (by === 'power') return n.ftp && e.pwr?.some((v) => v > 0) ? zones(ZONES, n.ftp, 'W', [1, 2, 3, 4, 5, 6, 7]) : null; if (by === 'heart') return n.heart && e.hr?.some((v) => v > 0) ? zones(HR_ZONES, n.heart, 'bpm', FIVE) : null;
  const c = by === 'speed' ? fast(e) : e.ele; if (!c) return null; const all = [...c].filter((v) => v === v && (by === 'height' || v >= STILL)).sort((a, b) => a - b); if (all.length < 60) return null;
  // (what nearly all of it was between, so that one wrong reading doesn't leave the rest one colour)
  const lo = all[Math.floor(all.length * .03)]!, hi = all[Math.floor(all.length * .97)]!, pace = by === 'speed' && paced(sport), shown = (v: number) => by === 'height' ? inHeight(v) : pace ? per(sport).metres / v : v * 3600 / longWay().metres, back = (v: number) => by === 'height' ? v / inHeight(1) : pace ? per(sport).metres / v : v * longWay().metres / 3600;
  const wide = Math.abs(shown(hi) - shown(lo)), to = pace ? 5 : by === 'speed' ? 1 : wide > 500 ? 50 : wide > 100 ? 10 : wide > 50 ? 5 : 1; if (by === 'height' ? hi - lo < 10 : wide < to * 5) return null;
  const edges = [1, 2, 3, 4].map((k) => Math.round((shown(lo) + (shown(hi) - shown(lo)) * k / 5) / to) * to); if (new Set(edges).size < 4) return null;
  const unit = by === 'height' ? feet() ? 'ft' : 'm' : pace ? per(sport).unit : longWay().fast, said = (v: number) => pace ? clock(v) : String(v), between = (i: number) => `${said(edges[i - 1]!)} to ${said(edges[i]!)}${pace ? '' : ` ${unit}`}`;
  return FIVE.map((level, i) => ({ level, top: i < 4 ? back(edges[i]!) : Infinity, name: !i ? pace ? `Slower than ${said(edges[0]!)} ${unit}` : `Under ${said(edges[0]!)} ${unit}` : i < 4 ? between(i) : pace ? `${said(edges[3]!)} ${unit} or faster` : `${said(edges[3]!)} ${unit} and over` }));
}
export const coloursOf = (e: Each, sport: Sport, n: With): Colour[] => (['power', 'heart', 'speed', 'height'] as const).filter((by) => gradesOf(e, by, sport, n));
export interface Piece { from: number; to: number; tone: `effort${EffortLevel}` }
/** The line in pieces of one colour each, by where in it they are; where nothing was read there's no piece. */
export function piecesOf(w: Way, e: Each, by: Colour, grades: Grade[]): Piece[] {
  const c = by === 'power' ? e.pwr : by === 'heart' ? e.hr : by === 'speed' ? fast(e) : e.ele, over = by === 'power' ? 15 : by === 'speed' ? 8 : 3, out: Piece[] = []; if (!c) return out;
  for (let i = 0; i < w.line.length - 1; i++) {
    const a = w.secs[i]!, b = w.secs[i + 1]!, mid = Math.floor((a + b) / 2); if (!real(c[mid]) && !real(c[Math.ceil(a)])) continue; const v = mean(c, mid - over, mid + over + 1); if (v === null) continue;
    const g = grades.find((x) => v < x.top) ?? grades.at(-1)!, tone = `effort${g.level}` as const, last = out.at(-1); if (last && last.tone === tone && last.to === i) last.to = i + 1; else out.push({ from: i, to: i + 1, tone });
  } return out;
}
/** The ones there are any of. */
export const shownOf = (grades: Grade[], pieces: Piece[]) => grades.filter((g) => pieces.some((p) => p.tone === `effort${g.level}`));

/* ---- two of them ---- */
export type Beside = 'power' | 'heart' | 'speed';
const kindOf = (e: Each, by: Beside) => by === 'power' ? e.pwr : by === 'heart' ? e.hr : fast(e), far = (e: Each) => e.dist ? edge(e.dist, lengthIn(e) - 1, -1, 0) ?? 0 : 0;
/** What both of them measured. */
export const besideKinds = (a: Each, b: Each): Beside[] => far(a) < 200 || far(b) < 200 ? [] : (['power', 'heart', 'speed'] as const).filter((by) => [a, b].every((e) => kindOf(e, by)?.some((v) => v > 0)));
/** This one and another, by how far along they were. Null: one of them doesn't say. */
export function besideOf(a: Each, b: Each, by: Beside, sport: Sport): { name: string; points: ReadPoint[]; format: (n: number) => string; summary: string } | null {
  if (!besideKinds(a, b).includes(by)) return null; const n = 120, most = Math.max(far(a), far(b)), both = Math.min(far(a), far(b)), unit = by === 'power' ? 'W' : 'bpm', said = (v: number) => by === 'speed' ? fastSaid(v, sport) : `${Math.round(v)} ${unit}`;
  const along = (e: Each) => { const sum = new Float64Array(n), many = new Float64Array(n), c = kindOf(e, by)!, d = e.dist!; for (let i = 0; i < d.length; i++) { const v = c[i]!, x = d[i]!; if (v !== v || x !== x || !e.moving[i]) continue; const k = Math.min(n - 1, Math.floor(x / most * n)); sum[k]! += v; many[k]!++; } return Array.from(sum, (v, k) => many[k] ? v / many[k]! : null); };
  const first = (e: Each) => { let sum = 0, m = 0; const c = kindOf(e, by)!, d = e.dist!; for (let i = 0; i < d.length && !(d[i]! > both); i++) { const v = c[i]!; if (v === v && e.moving[i]) { sum += v; m++; } } return m ? sum / m : 0; };
  // (a fast one has a gap where it was through a place between two readings: the one before stands for it)
  const filled = (e: Each) => { const all = along(e), end = Math.floor(far(e) / most * n); let was: number | null = null; return all.map((v, k) => k > end ? null : was = v ?? was); }, x = filled(a), y = filled(b), every = n / 4;
  return { name: by === 'power' ? 'Power' : by === 'heart' ? 'Heart rate' : paced(sport) ? 'Pace' : 'Speed', format: (v) => by !== 'speed' ? String(Math.round(v)) : paced(sport) ? paceOf(v, sport) ?? '–' : speedOf(v),
    points: x.map((v, k) => { const w = y[k] ?? null, at = (k + .5) / n * most; return { at: wayName(at), value: v, second: w, said: `${v === null ? 'Nothing' : said(v)}, and ${w === null ? 'nothing' : said(w)}`, tick: k % every === 0 && k ? distance(k / n * most) : undefined }; }),
    summary: `Yours was ${said(first(a))} on average over the first ${both < 99_500 && !feet() ? `${(both / 1000).toFixed(1)} km` : distance(both)}, and the other one ${said(first(b))}` };
}
/** How near counts as the same spot: a wide road, and two watches that each are ten metres out. */
const NEAR = 60;
/** The same stretch of road in another of them. Null: it never went there, or not that way round. */
export function sameRoad(mine: Way, s: Stretch, theirs: Way): Stretch | null {
  const far = alongs(mine.line), go = alongs(theirs.line), spot = (w: Way, all: number[], sec: number) => { const i = before(w.secs, sec), f = w.secs[i + 1] === undefined || sec <= w.secs[i]! ? 0 : (sec - w.secs[i]!) / (w.secs[i + 1]! - w.secs[i]!); return all[i]! + (f ? (all[i + 1]! - all[i]!) * f : 0); };
  const A = whereAt(mine, s.from), B = whereAt(mine, s.to), M = whereAt(mine, (s.from + s.to) / 2), long = spot(mine, far, s.to) - spot(mine, far, s.from); if (long < 50) return null;
  // (each time it came past: the nearest point of every pass)
  const passes = (p: Point) => { const out: { i: number; off: number }[] = []; let at: { i: number; off: number } | null = null; theirs.line.forEach((q, i) => { const off = apart(p, q), next = theirs.line[i + 1], gap = next ? go[i + 1]! - go[i]! : 0; if (off <= Math.max(NEAR, gap)) { if (!at || off < at.off) at = { i, off }; } else if (at) { out.push(at); at = null; } }); if (at) out.push(at); return out; };
  let best: { from: number; to: number; off: number } | null = null; const ends = passes(B);
  for (const a of passes(A)) for (const b of ends) { if (b.i <= a.i) continue; const went = go[b.i]! - go[a.i]!, by = Math.abs(went / long - 1); if (by > .2) continue; const half = go[a.i]! + went / 2, m = theirs.line[before(go, half)]!; if (apart(m, M) > NEAR * 2 + long * .2) continue; const off = a.off + b.off + by * long; if (!best || off < best.off) best = { from: theirs.secs[a.i]!, to: theirs.secs[b.i]!, off }; }
  return best && { from: Math.round(best.from), to: Math.round(best.to) };
}
