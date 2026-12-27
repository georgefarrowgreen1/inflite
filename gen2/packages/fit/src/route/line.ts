// Where a route goes: kept in a few characters, measured, and thinned without moving it. Pure, and always in metres. A point is [lat, lon].
export type Point = [lat: number, lon: number];
export type Line = Point[];
const R = 6371e3, rad = Math.PI / 180;

/** Google's encoded polyline, to five places (about a metre): what every other program reads too. */
export function encode(line: Line): string {
  let out = '', lat = 0, lon = 0; const put = (n: number) => { let v = n < 0 ? ~(n << 1) : n << 1; while (v >= 32) { out += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } out += String.fromCharCode(v + 63); };
  for (const [a, b] of line) { const y = Math.round(a * 1e5), x = Math.round(b * 1e5); put(y - lat); put(x - lon); lat = y; lon = x; } return out;
}
/** Nothing at all when any of it can't be read: half a line would send someone half the way. */
export function decode(s: string): Line {
  const out: Line = []; let i = 0, lat = 0, lon = 0; const take = () => { let v = 0, by = 0, c: number; do { c = s.charCodeAt(i++) - 63; if (!(c >= 0 && c < 64) || by > 25) return NaN; v |= (c & 31) << by; by += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
  while (i < s.length) { lat += take(); lon += take(); if (Number.isNaN(lat + lon) || Math.abs(lat) > 9e6 || Math.abs(lon) > 18e6) return []; out.push([lat / 1e5, lon / 1e5]); } return out;
}

/** From one point to another, whichever side of the date line each is. */
export const apart = (a: Point, b: Point): number => { const s = Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2; return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(Math.max(0, 1 - s))); };
/** How far along each point is. The last is how long it all is. */
export function alongs(line: Line): number[] { const out = line.length ? [0] : []; for (let i = 1; i < line.length; i++) out.push(out[i - 1]! + apart(line[i - 1]!, line[i]!)); return out; }
export const lengthOf = (line: Line): number => alongs(line).at(-1) ?? 0;
/** Degrees round to -180 to 180: a step east or west is the short way, and a place is on the map. */
export const wrap = (lon: number): number => lon >= -180 && lon <= 180 ? lon : ((lon + 180) % 360 + 360) % 360 - 180;
/** Metres east and north of `o`. True enough for as far as anyone sees. */
export const flat = (o: Point, p: Point): [east: number, north: number] => [wrap(p[1] - o[1]) * rad * R * Math.cos((o[0] + p[0]) / 2 * rad), (p[0] - o[0]) * rad * R];
/** Which way `b` is from `a`: degrees from north, 0 to 360. */
export const bearing = (a: Point, b: Point): number => { const [x, y] = flat(a, b); return (Math.atan2(x, y) / rad + 360) % 360; };
/** The last of a rising list that's no more than `x`, or the first. */
export function upTo(list: number[], x: number): number { let lo = 0, hi = list.length - 1; while (lo < hi) { const m = lo + hi + 1 >> 1; if (list[m]! <= x) lo = m; else hi = m - 1; } return Math.max(0, lo); }
/** Where someone is after so many metres of it. Before the start is the start, and past the end is the end. `along`: the line's own `alongs`, when there are many to ask. */
export function at(line: Line, metres: number, along: number[] = alongs(line)): Point {
  const i = upTo(along, metres), a = line[i]!, b = line[i + 1]; if (!b || metres <= 0) return [...a]; const f = (metres - along[i]!) / (along[i + 1]! - along[i]!); return [a[0] + (b[0] - a[0]) * f, wrap(a[1] + wrap(b[1] - a[1]) * f)];
}

/** Heights evenly along it, at most `n`, from one for each point of the line. */
export function evenly(line: Line, heights: number[], n = 200): number[] {
  if (line.length < 2 || heights.length !== line.length) return heights.slice(0, n); const along = alongs(line), all = along[along.length - 1]!; if (!all) return [heights[0]!]; let j = 0;
  return Array.from({ length: n }, (_, k) => { const d = all * k / (n - 1); while (j < along.length - 2 && along[j + 1]! < d) j++; const span = along[j + 1]! - along[j]!, f = span ? Math.min(1, Math.max(0, (d - along[j]!) / span)) : 0; return Math.round((heights[j]! + (heights[j + 1]! - heights[j]!) * f) * 10) / 10; });
}

/** At this many at a time, thinning a line made to be slow is little slower than an honest one. */
const TOGETHER = 200, /** and no straight is left with nothing on it for longer than this, or it would look like a hole */ STRAIGHT = 1000;
/** Which points to keep so that nothing's further than `metres` from where it was: sideways, or up and down when there are heights. */
export function keeping(line: Line, metres: number, heights?: number[] | null): number[] {
  const out = line.length ? [0] : [], xs = new Float64Array(TOGETHER + 1), ys = new Float64Array(TOGETHER + 1);
  for (let from = 0; from < line.length - 1; from += TOGETHER) {
    const end = Math.min(line.length - 1, from + TOGETHER), todo: [number, number][] = [[from, end]]; for (let i = from; i <= end; i++) [xs[i - from], ys[i - from]] = flat(line[from]!, line[i]!);
    for (let job; job = todo.pop();) {
      const [a, b] = job, ax = xs[a - from]!, ay = ys[a - from]!, x = xs[b - from]! - ax, y = ys[b - from]! - ay, l = x * x + y * y, h = heights?.[a] ?? 0, rise = heights ? heights[b]! - h : 0; let worst = metres * metres, cut = 0;
      for (let i = a + 1; i < b; i++) {
        const px = xs[i - from]! - ax, py = ys[i - from]! - ay, t = l ? Math.min(1, Math.max(0, (px * x + py * y) / l)) : 0, off = Math.max((px - t * x) ** 2 + (py - t * y) ** 2, heights ? (heights[i]! - h - rise * t) ** 2 : 0); if (off > worst) { worst = off; cut = i; }
      }
      if (!cut && b - a > 1 && l > STRAIGHT ** 2) cut = a + b >> 1; if (cut) todo.push([cut, b], [a, cut]); else out.push(b);
    }
  }
  return out;
}
export const simpler = (line: Line, metres: number): Line => keeping(line, metres).map((i) => line[i]!);
/** The same, moved as little as it need be for there to be at most `most`. */
export function fewer(line: Line, most: number, heights?: number[] | null): number[] { let keep = line.map((_, i) => i); for (let m = .5; keep.length > most && m < 1e6; m *= 2.5) keep = keeping(line, m, heights); return keep; }
/** As it's kept, in at most `most` characters: thinned, a little more each time, until it is. */
export function keepable(line: Line, most = 190_000): string { let s = encode(line); for (let m = .5; s.length > most && m < 1e6; m *= 2.5) s = encode(simpler(line, m)); return s; }
