// Where to send the next loop, going by the ones the router has already drawn. All of it is a guess at what might join up: only what the router then draws, and what's
// checked after, is ever offered. (1.0's own sums, moved here as they were.)
import { WITHIN, qualityOf, type Excursion, type Wanted } from './choose.ts';
import { inUK } from './coverage.ts';
import { DEGREE, across, isPoint, metresBetween, six, type LonLat, type Track } from './lonlat.ts';
import { LEAST, offRoad, rideable, type Roads, type Stretch } from './roads.ts';
import { builtUp, builtUpEdge } from './settlements.ts';

/** A loop the router has drawn, good or not. */
export interface Drawn { track: Track; roads: Roads | null }
const least = (w: Wanted) => offRoad(w.by) ? LEAST[w.by] : 0;
interface Flat { x: number; y: number }
const gap = (a: Flat, b: Flat) => Math.hypot(a.x - b.x, a.y - b.y), keyOf = (p: LonLat) => `${p[0]},${p[1]}`, bare = (p: LonLat): LonLat => [p[0], p[1]];
const unrepeated = (points: LonLat[]) => points.filter((p, i) => !i || keyOf(p) !== keyOf(points[i - 1]!)), angle = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180);

/** A stretch of quiet lane, gravel or trail that the router knows of. `directions`: 1 for as it's written, 2 for backwards, 3 for both. */
export interface Lane { points: LonLat[]; metres: number; directions: number }
/** A loop along one of them, kept whole. What's left of the length goes on the way out and the way back, which bend round opposite sides. */
export function lanePoints(lanes: unknown[], w: Wanted, towards: number): LonLat[] | null {
  const { start, metres: target } = w, scale = across(start[1]), wander = w.by === 'mtb' ? 1.46 : w.by === 'gravel' ? 1.36 : 1.25;
  const via = (a: LonLat, b: LonLat, direct: number, slack: number, side: number): LonLat => { const off = Math.sqrt(slack * (2 * direct + slack)) / 2; return [six((a[0] + b[0]) / 2 - side * (b[1] - a[1]) * DEGREE / direct * off / scale), six((a[1] + b[1]) / 2 + side * (b[0] - a[0]) * scale / direct * off / DEGREE)]; };
  let best: { points: LonLat[]; cost: number } | null = null;
  for (const [rank, lane] of lanes.slice(0, 16).entries()) {
    const { points, metres, directions } = (lane ?? {}) as Partial<Lane>;
    if (!Array.isArray(points) || points.length !== 3 || points.some((p) => !isPoint(p) || p.length !== 2) || !Number.isInteger(metres) || metres! < 150 || metres! > target * .26 || ![1, 2, 3].includes(directions!)) continue;
    const middle = points[1]!, bearing = (Math.atan2((middle[0] - start[0]) * scale, (middle[1] - start[1]) * DEGREE) * 180 / Math.PI + 360) % 360;
    for (const bit of [1, 2]) {
      if (!(directions! & bit)) continue; const ends = bit === 1 ? points : [...points].reverse(), entry = ends[0]!, exit = ends[2]!, out = metresBetween(start, entry), home = metresBetween(exit, start); if (Math.min(out, home) < target * .08) continue;
      const slack = Math.max(0, (target - metres!) / wander - out - home), side = Math.sign((entry[1] - start[1]) * (exit[0] - start[0]) - (entry[0] - start[0]) * (exit[1] - start[1])) || 1;
      const there = via(start, entry, out, slack * .52, side), back = via(exit, start, home, slack * .48, side); if (!inUK(there) || !inUK(back)) continue;
      const loop = [start, there, ...ends, back, start], cost = builtUp(loop) / target * (offRoad(w.by) ? .87 : .32) + angle(towards, bearing) / 180 * .11 + rank * .008; if (!best || cost < best.cost) best = { points: loop, cost };
    }
  }
  return best?.points ?? null;
}

/** Somewhere along a loop: how far from the start, and how much of that was on what's wanted. */
interface Sample extends Flat { point: LonLat; length: number; terrain: number }
interface Arm { end: Sample; mid: Sample; samples: Sample[] }
function sampled({ track, roads }: Drawn, w: Wanted, backwards: boolean, junctions?: Map<string, Arm[]>): { samples: Sample[]; met: Map<string, Sample> } {
  const total = track.metres, { coords } = track, step = w.metres / 32, limit = Math.min(w.metres * .84, total * .86), scale = across(w.start[1]), factor = roads?.total ? total / roads.total : 1;
  const sections = (roads?.sections ?? []).map(({ start, end }) => backwards ? { from: total - end * factor, to: total - start * factor } : { from: start * factor, to: end * factor }); if (backwards) sections.reverse();
  let length = 0, next = step, section = 0, terrain = 0; const samples: Sample[] = [], met = new Map<string, Sample>(), by = backwards ? -1 : 1;
  for (let i = backwards ? coords.length - 2 : 1; i >= 0 && i < coords.length; i += by) {
    const point = coords[i]!; length += metresBetween(coords[i - by]!, point); if (length > limit) break; const key = junctions ? keyOf(point) : '', meet = !!junctions?.has(key) && !met.has(key); if (length < next && !meet) continue;
    while (section < sections.length && sections[section]!.to <= length) { terrain += sections[section]!.to - sections[section]!.from; section++; }
    const sample: Sample = { point: bare(point), length, x: (point[0] - w.start[0]) * scale, y: (point[1] - w.start[1]) * DEGREE, terrain: terrain + Math.max(0, length - (sections[section]?.from ?? length)) };
    if (meet) met.set(key, sample); if (length >= next) { samples.push(sample); next = (Math.floor(length / step) + 1) * step; }
  }
  return { samples, met };
}
function arms(samples: Sample[], target: number, ends: Iterable<Sample> = samples): Arm[] {
  if (!samples.length) return []; const out: Arm[] = []; let middle = 0;
  for (const end of ends) { if (end.length < target * .16) continue; while ((samples[middle + 1]?.length ?? Infinity) <= end.length * .55) middle++; out.push({ end, mid: samples[middle]!, samples }); } return out;
}
function checkpoints({ samples, end }: Arm): Sample[] {
  const out: Sample[] = []; let i = 0;
  for (const part of [.25, .5, .75]) { const wanted = end.length * part; while (samples[i + 1] && Math.abs(samples[i + 1]!.length - wanted) < Math.abs(samples[i]!.length - wanted)) i++; if (samples[i]!.length < end.length && out.at(-1) !== samples[i]) out.push(samples[i]!); } return [...out, end];
}
/** The way out of one loop and the way back of another, where they come near each other. At most three. */
export function networkPoints(drawn: Drawn[], w: Wanted): LonLat[][] {
  const target = w.metres, off = offRoad(w.by), minimum = least(w), junctions = new Map<string, Arm[]>(), pairs: { a: Arm; b: Arm; score: number }[] = [];
  const outward = drawn.map((d) => { const legs = arms(sampled(d, w, false).samples, target); for (const arm of legs) { const key = keyOf(arm.end.point), there = junctions.get(key); if (there) there.push(arm); else junctions.set(key, [arm]); } return legs; });
  const consider = (a: Arm, b: Arm, joined: boolean) => {
    const between = gap(a.end, b.end); if (between > target * .29 || gap(a.mid, b.mid) < target * .07) return;
    // (each leg's been measured by road; what's between them is only guessed at)
    const error = Math.abs(a.end.length + b.end.length + 1.4 * between - target) / target; if (error > .12) return; const evidence = (a.end.terrain + b.end.terrain) / target; if (off && evidence < minimum * .4) return;
    pairs.push({ a, b, score: error * 8 + between / target * 2.5 + (off ? 4 * Math.max(0, minimum - evidence) - 1.4 * evidence : 0) - (joined ? .32 : 0) });
  };
  const all = outward.flat();
  for (const [i, d] of drawn.entries()) {
    const { samples, met } = sampled(d, w, true, junctions); for (const b of arms(samples, target)) for (const a of all) consider(a, b, false);
    const same = outward[i]![0]?.samples; for (const b of arms(samples, target, met.values())) for (const a of junctions.get(keyOf(b.end.point))!) if (a.samples !== same) consider(a, b, true);
  }
  pairs.sort((a, b) => a.score - b.score); const picked: { forward: Sample[]; reverse: Sample[]; points: LonLat[] }[] = [];
  for (const { a, b } of pairs) {
    const marks = [a.mid, a.end, b.end, b.mid], like = (other: Sample[]) => marks.every((p, i) => gap(p, other[i]!) < target * .10); if (picked.some((other) => like(other.forward) || like(other.reverse))) continue;
    const points: Sample[] = []; for (const p of [...checkpoints(a), ...checkpoints(b).reverse()]) if (!points.length || gap(points.at(-1)!, p) > Math.min(120, target * .012)) points.push(p);
    if (points.length < 3) continue; picked.push({ forward: marks, reverse: marks.toReversed(), points: [w.start, ...points.map((p) => p.point), w.start] }); if (picked.length === 3) break;
  }
  return picked.map((x) => x.points);
}

function along(track: Track) {
  const distance = [0], { coords } = track; for (let i = 1; i < coords.length; i++) distance.push(distance.at(-1)! + metresBetween(coords[i - 1]!, coords[i]!));
  const pointAt = (metres: number, between = false): LonLat => {
    let lo = 0, hi = coords.length - 1; while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (distance[mid]! < metres) lo = mid + 1; else hi = mid; }
    if (between && lo > 0 && metres < distance[lo]!) { const a = coords[lo - 1]!, b = coords[lo]!, t = (metres - distance[lo - 1]!) / (distance[lo]! - distance[lo - 1]!); return [six(a[0] + (b[0] - a[0]) * t), six(a[1] + (b[1] - a[1]) * t)]; }
    return bare(coords[lo]!);
  };
  return { distance, pointAt };
}
/** The same loop without a short trip out and back, for the router to join up some other way. */
export function excursionPoints(track: Track, { from, to }: Excursion, w: Wanted): LonLat[] | null {
  const { distance, pointAt } = along(track), total = distance.at(-1)!, removed = to - from, remaining = total - removed; if (Math.abs(remaining - w.metres) > w.metres * .12) return null;
  const samples = [.12, .30, .50, .70, .88].map((part) => { const at = remaining * part; return at < from ? at : at + removed; }); if (from > 150) samples.push(from - 90); if (total - to > 150) samples.push(to + 90); samples.sort((a, b) => a - b);
  const points = [w.start]; for (const s of samples) { const p = pointAt(s, true); if (metresBetween(p, points.at(-1)!) >= 65 && metresBetween(p, w.start) >= 65) points.push(p); } points.push(w.start); return points.length >= 5 ? points : null;
}

export interface Terrain { points: LonLat[]; anchor: LonLat; via: LonLat; priority: number }
/** Loops that keep one long stretch of what's wanted, ridden the way it was, with what's left of the length round one side or the other. */
export function terrainPoints({ track, roads }: Drawn, w: Wanted): Terrain[] {
  if (!roads?.runs.length) return []; const { start, metres: target } = w, scale = across(start[1]), factor = track.metres / roads.total;
  const runs = roads.runs.filter((r) => r.metres >= target * .019).sort((a, b) => b.metres - a.metres).slice(0, 5); if (!runs.length) return []; const { pointAt } = along(track), out: Terrain[] = [];
  for (const run of runs) {
    const length = (run.end - run.start) * factor, lane = [.03, .27, .5, .73, .97].map((f) => pointAt(run.start * factor + length * f));
    for (const before of [false, true]) {
      const end = before ? lane[0]! : lane.at(-1)!, other = before ? lane.at(-1)! : lane[0]!, direct = metresBetween(start, other), chord = metresBetween(start, end), remaining = (target - length) / (w.by === 'mtb' ? 1.48 : 1.36) - direct;
      if (chord < target * .055 || remaining < chord || remaining > target * .71) continue;
      // (two arcs of the same length join two points, one each side of the line between them)
      const height = Math.sqrt(remaining ** 2 - chord ** 2) / 2, x = (end[0] - start[0]) * scale, y = (end[1] - start[1]) * DEGREE, side = Math.sign(x * (other[1] - start[1]) * DEGREE - y * (other[0] - start[0]) * scale) || 1;
      const via: LonLat = [six(start[0] + (x / 2 + side * y / chord * height) / scale), six(start[1] + (y / 2 - side * x / chord * height) / DEGREE)], points = unrepeated(before ? [start, via, ...lane, start] : [start, ...lane, via, start]);
      if (points.length >= 5) out.push({ points, anchor: lane[2]!, via, priority: run.metres / target - (.12 * direct + .38 * builtUp(points)) / target });
    }
  }
  return out;
}

/** One loop that's nearly the right length, with one part of it made longer or shorter, and the rest held where it is. `scouts`: every loop drawn, for real roads near where the new part would go. */
export function connectorPoints(near: Drawn[], scouts: Drawn[], w: Wanted): LonLat[] | null {
  const target = w.metres, minimum = least(w), scale = across(w.start[1]); if (!near.length) return null;
  const mapped = scouts.flatMap(({ track }) => { const { pointAt } = along(track); return Array.from({ length: 48 }, (_, i) => pointAt(track.metres * (i + 1) / 49)); }); let best: { points: LonLat[]; cost: number } | null = null;
  for (const { track, roads } of near) {
    const total = track.metres, change = target - total, { pointAt } = along(track), factor = roads?.total ? total / roads.total : 1, terrain = w.by === 'mtb' ? roads?.trail : roads?.gravel;
    for (const width of [.25, .38, .5]) for (const begin of [.04, .15, .26, .37, .48, .59, .7]) {
      const from = total * begin, to = from + total * width; if (to >= total * .98) continue; const wanted = to - from + change, a = pointAt(from), b = pointAt(to), direct = metresBetween(a, b); if (direct < target * .06 || wanted < direct * 1.12) continue;
      const lost = (roads?.sections ?? []).reduce((sum, s) => sum + Math.max(0, Math.min(to, s.end * factor) - Math.max(from, s.start * factor)), 0), kept = ((terrain ?? 0) * factor - lost) / target; if (kept < minimum * .92) continue;
      const was = pointAt((from + to) / 2), wander = Math.min(1.65, Math.max(1.12, (to - from) / (metresBetween(a, was) + metresBetween(was, b)))), air = Math.max(direct, wanted / wander), height = Math.sqrt(air ** 2 - direct ** 2) / 2;
      const x = (b[0] - a[0]) * scale, y = (b[1] - a[1]) * DEGREE, middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
      for (const side of height > 0 ? [-1, 1] : [0]) {
        const there: LonLat = [six(middle[0] - side * y / direct * height / scale), six(middle[1] + side * x / direct * height / DEGREE)]; let via = there, off = target * .05;
        if (height > 0) for (const p of mapped) { const moved = metresBetween(there, p); if (moved > off || metresBetween(p, was) < target * .025) continue; const wrong = Math.abs(metresBetween(a, p) + metresBetween(p, b) - air); if (moved + wrong < off) { off = moved + wrong; via = p; } }
        if (height > 0 && metresBetween(via, was) < target * .018) continue;
        const points = unrepeated([w.start, pointAt(from / 3), pointAt(from * .67), a, ...(height > 0 ? [via] : []), b, pointAt(to + (total - to) / 3), pointAt(to + (total - to) * .67), w.start]); if (points.length < 5) continue;
        const cost = 1.7 * (minimum ? builtUp(points) / target : 0) - 2.5 * kept + .9 * ((wanted - direct + off) / target) + Math.abs(change) / target; if (!best || cost < best.cost) best = { points, cost };
      }
    }
  }
  return best?.points ?? null;
}

/** One with what's before each of its points added up: metres, metres of what's wanted, and metres in towns. */
interface Indexed { coords: LonLat[]; keys: string[]; distance: number[]; pointAt: (metres: number) => LonLat; nodes: Map<string, number[]>; total: number; terrain: number[]; urban: number[] }
function indexed({ track, roads }: { track: Track; roads: Roads }, off: boolean): Indexed {
  const { distance, pointAt } = along(track), { coords } = track, keys = coords.map(keyOf), total = distance.at(-1)!, factor = total / roads.total, nodes = new Map<string, number[]>(), terrain: number[] = [], urban = [0]; let section = 0, covered = 0;
  for (const [i, key] of keys.entries()) {
    const had = nodes.get(key); if (had) had[1] = i; else nodes.set(key, [i]); if (!off) continue; const metres = distance[i]!; // (a loop can pass the same junction on its way out and on its way back)
    for (let s: Stretch | undefined; (s = roads.sections[section]) && s.end * factor <= metres; section++) covered += (s.end - s.start) * factor;
    const begins = roads.sections[section]?.start; terrain.push(covered + (begins === undefined ? 0 : Math.max(0, metres - begins * factor))); if (i) urban.push(urban.at(-1)! + builtUpEdge(coords[i - 1]!, coords[i]!, metres - distance[i - 1]!));
  }
  return { coords, keys, distance, pointAt, nodes, total, terrain, urban };
}
interface Join { from: number; to: number }
function joins(a: Indexed, b: Indexed, spacing: number): Join[] {
  const out: Join[] = []; let last = -Infinity;
  for (const [from, key] of a.keys.entries()) {
    const distance = a.distance[from]!; if (from !== a.keys.length - 1 && distance - last < spacing) continue;
    for (const to of b.nodes.get(key) ?? []) { const before = a.keys[from - 1], after = a.keys[from + 1]; if (before && after && before === b.keys[to - 1] && after === b.keys[to + 1]) continue; out.push({ from, to }); last = distance; }
  }
  return out;
}
/** A loop of about the right length with one part swapped for another loop's, between two places they both go through. */
export function junctionPoints(drawn: Drawn[], w: Wanted): LonLat[] | null {
  const target = w.metres, minimum = least(w), over = (list: number[], from: number, to: number) => list[to]! - list[from]!, tracks = drawn.flatMap(({ track, roads }) => roads && rideable(roads, w) ? [indexed({ track, roads }, minimum > 0)] : []);
  const plans: { a: Indexed; b: Indexed; left: Join; right: Join; cost: number }[] = [];
  for (const a of tracks) {
    if (Math.abs(a.total - target) > target * WITHIN) continue;
    for (const b of tracks) {
      if (a === b) continue; const at = joins(a, b, Math.max(100, target * .012));
      for (const [i, left] of at.entries()) for (let j = i + 1; j < at.length; j++) {
        const right = at[j]!; if (right.from <= left.from || right.to <= left.to) continue; const removed = over(a.distance, left.from, right.from), added = over(b.distance, left.to, right.to);
        if (Math.min(removed, added) < target * .04 || a.total - removed < target * .08 || b.total - added < target * .06) continue; const length = a.total - removed + added, error = Math.abs(length - target) / target; if (error > WITHIN - .01) continue;
        let terrain = 0, urban = 0;
        if (minimum) { terrain = a.terrain.at(-1)! - over(a.terrain, left.from, right.from) + over(b.terrain, left.to, right.to); if (terrain < length * minimum) continue; urban = a.urban.at(-1)! - over(a.urban, left.from, right.from) + over(b.urban, left.to, right.to); }
        if (Math.abs(removed - added) < target * .015 && (!minimum || Math.abs(terrain - a.terrain.at(-1)!) < target * .015 && Math.abs(urban - a.urban.at(-1)!) < target * .015) && metresBetween(a.pointAt(a.distance[left.from]! + removed / 2), b.pointAt(b.distance[left.to]! + added / 2)) < 150) continue;
        const cost = 65 * error + (60 * urban - 30 * terrain) / length; if (plans.length >= 36 && cost >= plans.at(-1)!.cost) continue; plans.push({ a, b, left, right, cost }); plans.sort((x, y) => x.cost - y.cost); if (plans.length > 36) plans.pop();
      }
    }
  }
  for (const { a, b, left, right } of plans) {
    const q = qualityOf([...a.coords.slice(0, left.from + 1), ...b.coords.slice(left.to + 1, right.to + 1), ...a.coords.slice(right.from + 1)]); if (q.overlap > .38 || q.back > 10 || q.excursion) continue; const points = [w.start];
    for (const [t, from, to, closes] of [[a, 0, left.from, false], [b, left.to, right.to, false], [a, right.from, a.keys.length - 1, true]] as const) {
      const begins = t.distance[from]!, length = t.distance[to]! - begins; for (const part of length > target * .13 ? [.35, .72] : length > target * .06 ? [.5] : []) points.push(t.pointAt(begins + length * part));
      if (!closes && from !== to && to < t.keys.length - 1) points.push(bare(t.coords[to]!));
    }
    points.push(w.start); const once = unrepeated(points); if (once.length >= 5) return once;
  }
  return null;
}
