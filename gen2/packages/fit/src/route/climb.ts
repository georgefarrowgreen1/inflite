// Up and down: how much climbing there is, where the climbs are, and how long it all takes. One rule for each, wherever it's asked.

/** A rise counts once it's 3 m, so that ground data's own noise comes to nothing. (1.0's rule: what its loops are scored by.) */
export function climbOf(heights: readonly number[]): number { let up = 0, from = heights[0] ?? 0; for (const h of heights) if (Math.abs(h - from) >= 3) { if (h > from) up += h - from; from = h; } return Math.round(up); }
/** How high it is so many metres along, from heights evenly along it. */
export function heightAt(heights: readonly number[], distance: number, along: number): number { const x = Math.min(1, Math.max(0, distance ? along / distance : 0)) * (heights.length - 1), i = Math.floor(x), a = heights[i] ?? 0; return a + ((heights[i + 1] ?? a) - a) * (x - i); }

/** `from`, `to`: metres along. `up`: metres. `grade`: per cent, all of it. `steepest`: the hardest 100 m, or as near to that as the heights can say. */
export interface Climb { from: number; to: number; up: number; grade: number; steepest: number }
const UP = 30, OVER = 400, GRADE = .03, /** down 10 m over 200 m, and it's still one climb */ DIP = 10 + 200 * GRADE, SHOWN = 12;
/** The climbs worth knowing of: 30 m up or more, over 400 m or more, at 3% or more. At most twelve, the longest there are, in the order they come. `heights` are evenly along it. */
export function climbs(heights: readonly number[], distance: number): Climb[] {
  const n = heights.length - 1, step = distance / n, out: Climb[] = []; if (n < 1 || !(distance > 0)) return out;
  // Held against a slope of 3%, a climb is what still rises: so it begins at the foot and ends at the top, with no flat road at either end of it.
  const over = (i: number) => heights[i]! - i * step * GRADE, wide = Math.min(n, Math.max(1, Math.round(100 / step))); let foot = 0, top = 0;
  const done = () => { const up = heights[top]! - heights[foot]!, long = (top - foot) * step; if (up < UP || long < OVER) return; let most = 0; for (let i = foot; i + wide <= top; i++) most = Math.max(most, heights[i + wide]! - heights[i]!); out.push({ from: Math.round(foot * step), to: Math.round(top * step), up: Math.round(up), grade: Math.round(up / long * 1000) / 10, steepest: Math.round(Math.max(most / (wide * step), up / long) * 1000) / 10 }); };
  for (let i = 1; i <= n; i++) { if (over(i) > over(top)) top = i; else if (over(i) < over(foot) || over(top) - over(i) > DIP) { done(); foot = top = i; } }
  done(); const long = (c: Climb) => c.to - c.from; return out.sort((a, b) => long(b) - long(a) || a.from - b.from).slice(0, SHOWN).sort((a, b) => a.from - b.from);
}

/** The person's own usual speeds, in km/h (`fitness.get`). */
export interface Pace { road?: number; offroad?: number }
const SLOWER = { road: 1, quiet: 1, gravel: 1.25, mtb: 1.6 };
/** How long it takes, in minutes: their usual speed, or 22 km/h, two minutes for each 60 m up, and five for junctions. (1.0's rule.) A speed kept from rides off road is already slower. */
export function minutesOf(distance: number, climb: number | null | undefined, by: keyof typeof SLOWER = 'road', pace?: Pace | null): number {
  const off = by === 'gravel' || by === 'mtb', own = off && pace?.offroad || null, speed = Math.min(40, Math.max(own ? 5 : 10, own ?? (pace?.road || 22))); return Math.max(1, Math.round(distance / 1000 / speed * (own ? 1 : SLOWER[by]) * 60 + (climb ?? 0) / 30 + 5));
}
