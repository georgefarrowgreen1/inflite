// A recording's samples as they're kept and sent: whole numbers, and those that only creep along as differences, so that three hours gzip to
// under 100 KB. The contract has this type too, since a connector makes one without the sums and this package imports nothing.
import type { Samples } from './gen1.js';

type Run = (number | null)[]; type Column = 'lat' | 'lon' | 'alt' | 'dist' | 'power' | 'heart' | 'cadence' | 'speed' | 'temp';
/** `t`, `lat`, `lon`, `alt` and `dist` are each the first value and then differences. A gap is null, and the next difference is from the last there was. */
export interface Streams { v: 1; /** an instant, ISO 8601 */ start: string; n: number; /** seconds */ t: number[]; /** millionths of a degree */ lat?: Run; lon?: Run; /** tenths of a metre */ alt?: Run; /** metres */ dist?: Run; power?: Run; heart?: Run; cadence?: Run; /** centimetres a second */ speed?: Run; /** tenths of a degree */ temp?: Run }
/** The same as the sums take it. `temp` is degrees, which 1.0's samples have no column for. */
export interface Sampled { start: number; s: Samples; temp?: (number | null)[] | null }

/** Each column: 1.0's name for it, how many of ours to one of its, and whether it's kept as differences. */
const COLUMNS: [Column, Exclude<keyof Samples, 't'> | 'temp', per: number, creeps: boolean][] = [['lat', 'lat', 1e6, true], ['lon', 'lon', 1e6, true], ['alt', 'ele', 10, true], ['dist', 'dist', 1, true], ['power', 'pwr', 1, false], ['heart', 'hr', 1, false], ['cadence', 'cad', 1, false], ['speed', 'spd', 100, false], ['temp', 'temp', 10, false]];
const damaged = (): never => { throw new Error('This is damaged, or part of it is missing.'); };
const unCrept = (run: Run) => { let last = 0; return run.map((v) => v === null ? null : last += v); };

/** One reading a second at most: two in the same second are one, with whichever of them said a thing last. One that goes back in time is left out. */
export function toStreams(a: Sampled): Streams {
  const { t } = a.s, secs: number[] = [], into = new Int32Array(t.length);
  for (let i = 0; i < t.length; i++) { const at = Math.round(t[i]!), last = secs.at(-1); if (!Number.isFinite(at) || last !== undefined && at < last) { into[i] = -1; continue; } if (at !== last) secs.push(at + 0); into[i] = secs.length - 1; }
  const n = secs.length, out: Streams = { v: 1, start: new Date(a.start).toISOString(), n, t: secs.map((v, i) => i ? v - secs[i - 1]! : v) };
  // (half a place, or one off the earth, isn't a place)
  const { lat, lon } = a.s, placed = (i: number) => lat?.[i] != null && lon?.[i] != null && Math.abs(lat[i]!) <= 90 && Math.abs(lon[i]!) <= 180;
  for (const [name, theirs, per, creeps] of COLUMNS) {
    const from = theirs === 'temp' ? a.temp : a.s[theirs]; if (!from) continue; const col: Run = new Array<null>(n).fill(null), place = theirs === 'lat' || theirs === 'lon'; let any = false;
    for (let i = 0; i < t.length; i++) { const v = from[i]; if (into[i]! < 0 || v == null || !Number.isFinite(v) || place && !placed(i)) continue; col[into[i]!] = Math.round(v * per) + 0; any = true; }
    if (!any) continue; if (creeps) { let last = 0; for (let i = 0; i < n; i++) { const v = col[i]!; if (v === null) continue; col[i] = v - last; last = v; } } out[name] = col;
  }
  return out;
}
/** Throws when it isn't one, or its columns aren't of a length. */
export function fromStreams(s: Streams): Sampled {
  const start = s && typeof s === 'object' && s.v === 1 && typeof s.start === 'string' ? Date.parse(s.start) : NaN, whole = (run: unknown, gaps: boolean): run is Run => Array.isArray(run) && run.length === s.n && run.every((v) => gaps && v === null || Number.isFinite(v));
  if (!Number.isFinite(start) || !whole(s.t, false) || !s.lat !== !s.lon) damaged();
  const out = { t: unCrept(s.t) as number[] } as Samples; let temp: Run | null = null;
  for (const [name, theirs, per, creeps] of COLUMNS) { const run = s[name]; if (run !== undefined && !whole(run, true)) damaged(); const col = run ? (creeps ? unCrept(run) : run).map((v) => v === null ? null : v / per) : null; if (theirs === 'temp') temp = col; else out[theirs] = col; }
  return { start, s: out, temp };
}
/** Whether `a` is the one to use of two recordings of one outing: the one with power, then heart rate, then a place, then the most samples. No when there's nothing in it. */
export function better(a: Pick<Streams, 'n' | 'power' | 'heart' | 'lat'>, b: Pick<Streams, 'n' | 'power' | 'heart' | 'lat'>): boolean {
  // (some devices write noughts for a sensor they haven't got)
  const heard = (run?: Run) => !!run?.some((v) => v !== null && v > 0);
  for (const [x, y] of [[heard(a.power), heard(b.power)], [heard(a.heart), heard(b.heart)], [!!a.lat?.some((v) => v !== null), !!b.lat?.some((v) => v !== null)]]) if (x !== y) return !!x;
  return a.n > b.n;
}
