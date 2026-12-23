// The weather along a route: which places to ask about, and the wind against someone at the time they get to each part.
import { alongs, at, bearing, flat, upTo, type Line, type Point } from './line.ts';

export interface Spot { lat: number; lon: number; /** metres along */ at: number }
/** The points that say the most of where it goes: the start, the middle and the end, then wherever it's furthest from what they'd say. `bend` and `far`: how many metres out, or apart, are worth another. */
function telling(line: Line, most: number, bend: number, far: number): number[] {
  const along = alongs(line), all = along.at(-1)!, marks = [0, all / 2, all], point = (m: number) => at(line, m, along);
  while (marks.length < most) {
    let best = 1, where = 0, metres = 0;
    for (let i = 1; i < marks.length; i++) for (const part of [.25, .5, .75]) {
      const a = marks[i - 1]!, b = marks[i]!, m = a + (b - a) * part, [x, y] = flat(point(a), point(b)), [px, py] = flat(point(a), point(m)), score = Math.max(Math.hypot(px - x * part, py - y * part) / bend, part === .5 ? (b - a) / far : 0); if (score > best) { best = score; where = i; metres = m; }
    }
    if (!where) break; marks.splice(where, 0, metres);
  }
  return marks;
}
/** Where to ask for the forecast, at most `most` places. To about a kilometre and no closer, which is as near as a forecast knows, and says no more than it must of where someone rides. */
export function spots(line: Line, most = 6): Spot[] { const along = alongs(line), to = (n: number) => Number(n.toFixed(2)); return line.length < 2 ? [] : telling(line, most, 1200, 12_000).map((m) => { const [lat, lon] = at(line, m, along); return { lat: to(lat), lon: to(lon), at: Math.round(m) }; }); }
/** Places that would plan the same sort of way again, for a line that came with none: its start, its end, and up to `between`. */
export function places(line: Line, between = 8): Spot[] { const along = alongs(line), all = along.at(-1) ?? 0, six = (n: number) => Number(n.toFixed(6)); return line.length < 2 ? [] : telling(line, between + 2, Math.min(1200, all / 30), all / (between + 1)).map((m) => { const [lat, lon] = at(line, m, along); return { lat: six(lat), lon: six(lon), at: Math.round(m) }; }); }

/** What's used of the contract's `Hour`: `wind` and `gust` in km/h, `dir` the degrees it blows from. */
export interface HourThen { at: string; wind?: number; gust?: number; dir?: number }
/** A place asked about, with its hours. None when there's no forecast for it. */
export interface Forecast<H extends HourThen = HourThen> { at: number; hours: readonly H[] }
/** The forecast for so many metres along at a moment, in ms: from the nearest place that has one. */
export function hourAt<H extends HourThen>(forecasts: readonly Forecast<H>[], along: number, when: number): H | null {
  for (const f of [...forecasts].sort((a, b) => Math.abs(a.at - along) - Math.abs(b.at - along))) for (const h of f.hours) { const begins = Date.parse(h.at); if (begins <= when && when < begins + 36e5) return h; } return null;
}
/** One stretch of it. `against`: km/h into someone's face, or below zero at their back; `across`: from their right, or below zero from their left. A winding stretch has less of either. */
export interface Wind { from: number; to: number; wind: number; gust?: number; against: number; across: number; is: 'against' | 'across' | 'behind' }
/** The wind along it, a kilometre at a time, for someone who leaves at `start` (ms) and takes `minutes`. Where there's no forecast, nothing's said. */
export function wind(line: Line, forecasts: readonly Forecast[], start: number, minutes: number): Wind[] {
  const along = alongs(line), all = along.at(-1) ?? 0, n = Math.max(1, Math.round(all / 1000)), out: Wind[] = []; if (!(all > 0)) return out;
  for (let k = 0; k < n; k++) {
    const from = all * k / n, to = all * (k + 1) / n, h = hourAt(forecasts, (from + to) / 2, start + minutes * 60e3 * (k + .5) / n); if (h?.wind === undefined || h.dir === undefined) continue;
    // (ends to ends, over how long it was: what the wind comes to over every bend in it, so that a loop has as much of it against as behind)
    const points: Point[] = [at(line, from, along), ...line.slice(upTo(along, from) + 1, upTo(along, to) + 1), at(line, to, along)]; let x = 0, y = 0; for (let i = 1; i < points.length; i++) { const [e, nth] = flat(points[i - 1]!, points[i]!); x += e; y += nth; }
    const straight = Math.min(1, Math.hypot(x, y) / (to - from)), turn = (h.dir - bearing([0, 0], [y * 1e-6, x * 1e-6])) * Math.PI / 180, against = h.wind * Math.cos(turn), across = h.wind * Math.sin(turn), one = (v: number) => Math.round(v * straight * 10) / 10 || 0;
    out.push({ from: Math.round(from), to: Math.round(to), wind: h.wind, ...(h.gust === undefined ? {} : { gust: h.gust }), against: one(against), across: one(across), is: Math.cos(turn) > .5 ? 'against' : Math.cos(turn) < -.5 ? 'behind' : 'across' });
  }
  return out;
}
