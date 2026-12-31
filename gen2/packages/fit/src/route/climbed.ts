// A climb as something to be ridden: its parts, each of about one steepness, and how long each takes at a power. For a session indoors that's like
// a real hill. Pure.
import { climbs, type Climb } from './climb.ts';

/** `metres` of it at `grade` per cent. */
export interface Part { from: number; metres: number; grade: number }
/** The one that's the most work: the most climbing, and the steeper of two that are near enough the same. */
export const hardest = (heights: readonly number[], distance: number): Climb | null => climbs(heights, distance).sort((a, b) => b.up * (1 + b.grade / 50) - a.up * (1 + a.grade / 50))[0] ?? null;
/** The climb by itself, as heights evenly along it. */
export function onlyClimb(heights: readonly number[], distance: number, c: Pick<Climb, 'from' | 'to'>, places = 40): number[] {
  const n = heights.length - 1, at = (d: number) => { const x = Math.min(1, Math.max(0, d / distance)) * n, i = Math.floor(x), a = heights[i]!; return a + ((heights[i + 1] ?? a) - a) * (x - i); }; return Array.from({ length: places }, (_, i) => at(c.from + (c.to - c.from) * i / (places - 1)));
}
/** Cut where its steepness changes, into `most` at the most: the two that are most alike are made one, over and over. None is under a twelfth of it. */
export function partsOf(heights: readonly number[], length: number, most = 4): Part[] {
  const n = heights.length - 1; if (n < 1 || !(length > 0)) return []; const step = length / n; let all: Part[] = Array.from({ length: n }, (_, i) => ({ from: i * step, metres: step, grade: (heights[i + 1]! - heights[i]!) / step * 100 }));
  const one = (a: Part, b: Part): Part => ({ from: a.from, metres: a.metres + b.metres, grade: (a.grade * a.metres + b.grade * b.metres) / (a.metres + b.metres) });
  for (;;) {
    let at = -1, least = Infinity; for (let i = 1; i < all.length; i++) { const a = all[i - 1]!, b = all[i]!, small = Math.min(a.metres, b.metres), cost = (a.grade - b.grade) ** 2 * a.metres * b.metres / (a.metres + b.metres) * (small < length / 12 ? 1e-3 : 1); if (cost < least) { least = cost; at = i; } }
    const alike = at > 0 && Math.abs(all[at - 1]!.grade - all[at]!.grade) < 1.5, short = all.some((p) => p.metres < length / 12); if (at < 0 || all.length <= most && !alike && !short) break; all = [...all.slice(0, at - 1), one(all[at - 1]!, all[at]!), ...all.slice(at + 1)];
  }
  return all.map((p) => ({ from: Math.round(p.from), metres: Math.round(p.metres), grade: Math.round(p.grade * 10) / 10 }));
}
/** Metres a second on a bike at so many watts, up (or down) a grade. `mass` is all of it: them, the bike and what's carried. */
export function speedUp(watts: number, grade: number, mass: number, cda = .35, crr = .005): number {
  const slope = Math.atan(grade / 100), pull = mass * 9.81 * (Math.sin(slope) + crr * Math.cos(slope)), needs = (v: number) => (pull * v + .5 * 1.2 * cda * v ** 3) / .97; let lo = .8, hi = 25; if (needs(lo) >= watts) return lo; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (needs(m) > watts) hi = m; else lo = m; } return lo;
}
/** How long a part takes, in seconds. */
export const secondsUp = (p: Pick<Part, 'metres' | 'grade'>, watts: number, mass: number): number => p.metres / speedUp(watts, p.grade, mass);
