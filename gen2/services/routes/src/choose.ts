// Which of the loops that were found are worth offering, and what to call each: by its length, what's ridden twice, traffic, towns, and what it's on.
// Most of the numbers were settled on real loops, by 1.0: a change to one is a change to what people are sent.
import { DEGREE, across, metresBetween, type LonLat, type Track } from './lonlat.ts';
import type { Way } from '@inflite/fit/route/route.ts';
import { offRoad, type By, type Riding, type Roads } from './roads.ts';
import { builtUp } from './settlements.ts';

/** How far from the length asked for a loop may be. */
export const WITHIN = .10;
export interface Wanted extends Riding { start: LonLat; metres: number; /** another number gives other loops */ seed: number }
/** A short trip out and back in the middle of a loop, in metres along. */
export interface Excursion { from: number; to: number }
/** `overlap`: how much of it is ridden twice, 0 to 1, and `inside` without what's at both ends. `back`: metres of the longest turn round. */
export interface Quality { overlap: number; inside: number; back: number; excursion: Excursion | null }
export interface Loop extends Track { name?: string; roads: Roads | null; quality?: Quality; turns?: [point: number, way: Way][] }

interface Vertex { point: LonLat; key: string; metres: number }
function shortExcursion(vertices: Vertex[], total: number): Excursion | null {
  const limit = Math.min(1800, total * .12), visits = new Map<string, number>();
  // It can turn round by a small circuit, or on a piece that was measured differently each way. Coming to the same junction twice shows both, without the roads between having to match.
  for (const [i, vertex] of vertices.entries()) {
    const previous = visits.get(vertex.key); visits.set(vertex.key, i); if (previous === undefined) continue;
    const length = vertex.metres - vertices[previous]!.metres; if (length < 55 || length > limit) continue;
    let from = previous, to = i; while (from > 0 && to < vertices.length - 1 && vertices[from - 1]!.key === vertices[to + 1]!.key) { from--; to++; } // (with any of the way there that's the way back too)
    return { from: vertices[from]!.metres, to: vertices[to]!.metres };
  }
  // The two sides of a road can meet again a few metres from the same junction. So look for a narrow trip out and back, after which the way goes on as it was going.
  // A bend between two roads that then part is a proper one.
  const spacing = 20, samples: { x: number; y: number }[] = [], start = vertices[0]?.point; if (!start || limit < 160) return null; const scale = across(start[1]);
  for (let i = 1, at = 0; i < vertices.length; i++) {
    const a = vertices[i - 1]!, b = vertices[i]!, length = b.metres - a.metres;
    for (; at <= b.metres; at += spacing) { const t = (at - a.metres) / length; samples.push({ x: (a.point[0] + t * (b.point[0] - a.point[0]) - start[0]) * scale, y: (a.point[1] + t * (b.point[1] - a.point[1]) - start[1]) * DEGREE }); }
  }
  const gap = (i: number, j: number) => (samples[i]!.x - samples[j]!.x) ** 2 + (samples[i]!.y - samples[j]!.y) ** 2, lookback = Math.floor(limit / spacing);
  for (let to = 10; to < samples.length - 2; to++) {
    const exit = samples[to]!, after = samples[to + 2]!, oldest = Math.max(2, to - lookback);
    for (let from = to - 8; from >= oldest; from--) {
      if (gap(from, to) > 24 ** 2) continue; const entry = samples[from]!, before = samples[from - 2]!, dx = entry.x - before.x, dy = entry.y - before.y, ex = after.x - exit.x, ey = after.y - exit.y;
      if (dx * ex + dy * ey < -.2 * Math.hypot(dx, dy) * Math.hypot(ex, ey)) continue;
      const length = (to - from) * spacing; if (gap(from, Math.floor((from + to) / 2)) < (length * .36) ** 2 || [1, 2, 3].some((n) => gap(from + n, to - n) > 32 ** 2)) continue;
      return { from: from * spacing, to: to * spacing };
    }
  }
  return null;
}
/** What of it is ridden twice, whether it turns round anywhere, and any short trip out and back. */
export function qualityOf(coords: LonLat[]): Quality {
  const seen = new Set<string>(), stack: { key: string; point: LonLat }[] = [], ridden: { edge: string; length: number }[] = [], vertices: Vertex[] = []; let repeated = 0, total = 0, returning = 0, back = 0;
  for (const point of coords) {
    const key = `${point[0].toFixed(6)},${point[1].toFixed(6)}`, last = vertices.at(-1); if (last?.key === key) continue;
    if (stack.length > 1 && stack.at(-2)!.key === key) { returning += metresBetween(stack.at(-1)!.point, point); back = Math.max(back, returning); stack.pop(); } else { returning = 0; stack.push({ key, point }); }
    if (last) { const a = last.key, edge = a < key ? `${a}|${key}` : `${key}|${a}`, length = metresBetween(last.point, point); total += length; if (seen.has(edge)) repeated += length; seen.add(edge); ridden.push({ edge, length }); }
    vertices.push({ point, key, metres: total });
  }
  let ends = 0; for (let i = 0, j = ridden.length - 1; i < j && ridden[i]!.edge === ridden[j]!.edge; i++, j--) ends += ridden[i]!.length;
  return { overlap: total ? repeated / total : 1, inside: total ? Math.max(0, repeated - ends) / total : 1, back, excursion: back <= 10 ? shortExcursion(vertices, total) : null };
}

/** The squares, 40 m across, that each goes through, and how much of it is in each. */
const squares = new WeakMap<Track, { cells: Map<string, number>; total: number }>();
function squaresOf(t: Track) {
  const had = squares.get(t); if (had) return had; const cells = new Map<string, number>(), scale = across(t.start[1]); let total = 0;
  for (let i = 1; i < t.coords.length; i++) {
    const a = t.coords[i - 1]!, b = t.coords[i]!, length = metresBetween(a, b), steps = Math.max(1, Math.ceil(length / 25)), each = length / steps;
    for (let n = 0; n < steps; n++) { const f = (n + .5) / steps, key = `${Math.round((a[0] + (b[0] - a[0]) * f - t.start[0]) * scale / 40)},${Math.round((a[1] + (b[1] - a[1]) * f - t.start[1]) * DEGREE / 40)}`; cells.set(key, (cells.get(key) ?? 0) + each); } total += length;
  }
  const out = { cells, total }; squares.set(t, out); return out;
}
/** How much of the shorter is on the other's roads, 0 to 1, whichever way round each goes. */
export function sharedBy(a: Track, b: Track): number { const x = squaresOf(a), y = squaresOf(b); let both = 0; for (const [key, length] of x.cells) both += Math.min(length, y.cells.get(key) ?? 0); return both / Math.max(1, Math.min(x.total, y.total)); }

/** Lower is better. */
export function scoreOf(loop: Loop, w: Pick<Wanted, 'metres' | 'by'>): number {
  const { roads } = loop, error = Math.abs(loop.metres - w.metres) / w.metres, overlap = loop.quality?.overlap ?? 0, inside = loop.quality?.inside ?? overlap * .45, ends = Math.max(0, overlap - inside);
  const score = 100 * (Math.max(0, error - .03) + .55 * Math.min(error, .03)) + 12 * overlap + 36 * inside + 18 * Math.max(0, ends - .08); if (!roads) return score; const total = Math.max(loop.metres, roads.total);
  if (offRoad(w.by)) {
    const exposure = (60 * builtUp(loop.coords) + 8 * roads.longestBusy) / total, stretch = Math.min(3000, Math.max(1250, total * .075)), sustained = roads.runs.reduce((sum, r) => sum + r.metres * Math.min(1, r.metres / stretch), 0) / total, longest = Math.min(1, roads.longest / (total * .20));
    return w.by === 'gravel' ? score + exposure - 7 * sustained - 3 * longest + 18 * (1 - roads.gravel / total) + (12 * roads.traffic + 3 * roads.unknown) / total : score + exposure - 9 * sustained - 3 * longest + 23 * (1 - (roads.trail + .6 * roads.untold) / total) + (16 * roads.traffic + 4 * roads.unknown) / total;
  }
  const quiet = w.by === 'quiet', kind = quiet ? (12 * roads.traffic + 6 * roads.longestBusy) / total : (10 * roads.traffic + 4 * roads.longestBusy + 2 * Math.max(0, total - roads.main)) / total; return score + (35 * roads.unpaved + 8 * (quiet ? roads.path - roads.quietPath : roads.path)) / total + kind;
}

/** What it has over the best one, only when that's been measured and is enough to notice, and how much it should count for. */
function better(loop: Loop, best: Loop, w: Pick<Wanted, 'metres' | 'by'>): { name: string | null; weight: number } {
  const off = offRoad(w.by), here = loop.roads, there = best.roads, towns = off ? builtUp(loop.coords) - builtUp(best.coords) : 0;
  if (here && there) {
    const what = w.by === 'mtb' ? 'trail' : 'gravel', more = here[what] / here.total - there[what] / there.total, quieter = there.traffic / there.total - here.traffic / here.total;
    if (off && towns <= w.metres * .10 && more >= .10 && here[what] - there[what] >= 650) return { name: w.by === 'mtb' ? 'More trail' : 'More gravel', weight: Math.min(5, 2.5 + 10 * more) };
    if (quieter >= .12 && there.traffic - here.traffic >= 600 && towns <= w.metres * .06) return { name: 'Quieter roads', weight: Math.min(4, 2 + 8 * quieter) };
    if (towns <= -Math.max(900, w.metres * .1)) return { name: 'Less town riding', weight: Math.min(4, 2 - 8 * towns / w.metres) };
  }
  if (loop.ascent !== null && best.ascent !== null && towns <= w.metres * .10) {
    const more = loop.ascent - best.ascent, enough = Math.max(30, best.ascent * .15), slope = loop.ascent / loop.metres, its = best.ascent / best.metres;
    if (more <= -enough && slope <= its * .9) return { name: 'Flatter loop', weight: 3 }; if (more >= enough && slope >= its * 1.1) return { name: 'More climbing', weight: 2.5 };
  }
  return { name: null, weight: 0 };
}
/** The best, then at most two that are really different from it and from each other, each named by how. */
export function choose(loops: Loop[], w: Pick<Wanted, 'metres' | 'by'>): Loop[] {
  const [best, ...rest] = loops.map((loop) => ({ loop, score: scoreOf(loop, w) })).sort((a, b) => a.score - b.score); if (!best) return []; best.loop.name = 'Recommended';
  // One more is of use when what it has is worth what it's worse by.
  const others = rest.flatMap(({ loop, score }) => { const shared = sharedBy(loop, best.loop); if (shared > .65) return []; const has = better(loop, best.loop, w), gap = score - best.score - has.weight; return gap > 17 ? [] : [{ loop, has, cost: gap + 7 * shared }]; }).sort((a, b) => a.cost - b.cost);
  if (!others.length) return [best.loop];
  // (the best two together can cover more ground than the best, and then the best of what's left)
  let picked = [others[0]!], least = Infinity;
  for (const [i, a] of others.entries()) for (const b of others.slice(i + 1)) {
    const shared = sharedBy(a.loop, b.loop); if (shared > .65) continue;
    const cost = a.cost + b.cost + 10 * shared + (a.has.name && a.has.name === b.has.name ? Math.min(a.has.weight, b.has.weight) : 0); if (cost < least) { least = cost; picked = [a, b]; }
  }
  const names = new Set<string>(); for (const { loop, has } of picked) { loop.name = has.name && !names.has(has.name) ? has.name : names.size ? 'Another way round' : 'Different roads'; names.add(loop.name); }
  return [best.loop, ...picked.map((x) => x.loop)];
}
