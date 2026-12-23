// What a route is on, and where it's on main roads: put in order, made to fit what's kept, and added up.
import type { Busy, Ground } from './route.ts';

/** In order, inside the route, each going on from the last. When there are more than can be kept, the shortest join the one before, until they fit. */
export function tidyGround(ground: Ground, distance: number, most = 400): Ground {
  const all = ground.map(([from, on]): Ground[number] => [Math.max(0, Math.round(from)), on]).filter(([from]) => from < distance).sort((a, b) => a[0] - b[0]); if (!all.length) return [];
  if (all[0]![0] > 0) all.unshift([0, 'unknown']);
  for (let least = 1; ; least = Math.max(50, least * 2)) {
    // (one too short to keep at the very start has nothing before it, so the next begins there instead)
    const out: Ground = []; let from = 0; for (const [i, [begins, on]] of all.entries()) { const ends = all[i + 1]?.[0] ?? distance, last = out.at(-1); if (last) from = begins; if (ends - from < least && (last || i < all.length - 1)) continue; if (last?.[1] !== on) out.push([from, on]); }
    if (out.length <= most) return out;
  }
}
/** In order, with those that touch made one. When there are more than can be kept, the nearest to each other join, until they fit. */
export function tidyBusy(busy: Busy, distance: number, most = 100): Busy {
  const all = busy.map(([a, b]): Busy[number] => [Math.max(0, Math.round(a)), Math.min(Math.round(distance), Math.round(b))]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  for (let gap = 0; ; gap = Math.max(50, gap * 2)) { const out: Busy = []; for (const [a, b] of all) { const last = out.at(-1); if (last && a - last[1] <= gap) last[1] = Math.max(last[1], b); else out.push([a, b]); } if (out.length <= most) return out; }
}
/** How much of it is on each, in whole per cents that come to 100. */
export function shares(ground: Ground, distance: number): { [on in Ground[number][1]]: number } {
  const out = { paved: 0, gravel: 0, rough: 0, unknown: 0 }, all = tidyGround(ground, distance, Infinity), sum = { ...out }; if (!all.length || !(distance > 0)) return { ...out, unknown: 100 };
  for (const [i, [from, on]] of all.entries()) sum[on] += (all[i + 1]?.[0] ?? distance) - from; let left = 100; const each = Object.entries(sum).map(([on, m]) => ({ on: on as keyof typeof out, x: m / distance * 100 }));
  for (const { on, x } of each) left -= out[on] = Math.floor(x); for (const { on } of each.sort((a, b) => b.x % 1 - a.x % 1).slice(0, left)) out[on]++; return out;
}
/** Metres of it on main roads, and the longest stretch of them. */
export function mainRoads(busy: Busy): { all: number; longest: number } { const each = busy.map(([a, b]) => b - a); return { all: each.reduce((n, m) => n + m, 0), longest: Math.max(0, ...each) }; }
