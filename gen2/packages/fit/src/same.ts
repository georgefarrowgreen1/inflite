// One outing or two: a watch, the service it sends to and a file all tell of the same ride.
export interface Outing { sport: string; /** ms since 1970 */ start: number; /** how long it took, or 0 when nobody said */ secs: number; /** where it's known from: `strava`, `garmin`, `file` */ from: readonly string[] }

const MIN = 60e3, NEAR = 30 * MIN, MOST = .7;
/** These list each outing once, so two from one of them are two. A person may add the same ride twice, as a FIT and as a GPX. */
const ONCE = new Set(['strava', 'garmin', 'wahoo', 'apple-health']);
const long = (o: Outing) => Math.max(MIN, o.secs * 1000 || 0), over = (a: Outing, b: Outing) => Math.min(a.start + long(a), b.start + long(b)) - Math.max(a.start, b.start);

/** Two tellings of one outing: they began in the same minute, or share most of the shorter and began within half an hour. */
export function sameOuting(a: Outing, b: Outing): boolean {
  if (a.sport !== b.sport && a.sport !== 'other' && b.sport !== 'other') return false; if (a.from.some((s) => ONCE.has(s) && b.from.includes(s))) return false;
  const apart = Math.abs(a.start - b.start); return apart < MIN || apart <= NEAR && over(a, b) >= MOST * Math.min(long(a), long(b));
}
/** Which of these it is: the one that shares most of it, then the one that began nearest. Null when it's none of them. */
export function sameAs<T extends Outing>(a: Outing, all: readonly T[]): T | null {
  let best: T | null = null; const apart = (o: Outing) => Math.abs(o.start - a.start);
  for (const o of all) if (sameOuting(a, o) && (!best || over(a, o) > over(a, best) || over(a, o) === over(a, best) && apart(o) < apart(best))) best = o; return best;
}
/** One that was thrown away here, by when it began: that's all that's left of it once the Bin is emptied. */
export const thrownAway = (start: number, thrown: number): boolean => Math.abs(start - thrown) < MIN;
