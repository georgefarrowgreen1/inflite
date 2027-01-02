// The days that banks and payrolls work: not weekends, and in the United Kingdom not England and Wales's bank holidays either. They're by rule, so there's no list to run out. Days are counted in whole ones since 1970 (`num`).
/** A day as a number, so that thousands of payments are quick to go through. */
const nums = new Map<string, number>(), strs = new Map<number, string>();
export function num(day: string): number { let n = nums.get(day); if (n === undefined) { if (nums.size > 20000) nums.clear(); nums.set(day, n = Math.round(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / 864e5)); } return n; }
export function str(n: number): string { let s = strs.get(n); if (s === undefined) { if (strs.size > 20000) strs.clear(); strs.set(n, s = new Date(n * 864e5).toISOString().slice(0, 10)); } return s; }
/** Months are counted too: twelve to a year. */
export const monthAt = (n: number) => { const s = str(n); return Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1; };
/** That month's first day, and its last. */
export const firstOf = (month: number) => Math.round(Date.UTC(Math.floor(month / 12), month % 12, 1) / 864e5), lastOf = (month: number) => firstOf(month + 1) - 1;
/** Monday is 1 and Sunday 7. (The first day of 1970 was a Thursday.) */
export const weekdayOf = (n: number) => ((n + 3) % 7 + 7) % 7 + 1;

/** Easter Sunday, as it's reckoned in the west. */
function easter(y: number): number {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), month = Math.floor((h + l - 7 * m + 114) / 31), day = (h + l - 7 * m + 114) % 31 + 1;
  return Math.round(Date.UTC(y, month - 1, day) / 864e5);
}
const years = new Map<number, Set<number>>();
function holidays(y: number): Set<number> {
  let all = years.get(y); if (all) return all; const first = (month: number) => { let n = firstOf(y * 12 + month); while (weekdayOf(n) !== 1) n++; return n; }, last = (month: number) => { let n = lastOf(y * 12 + month); while (weekdayOf(n) !== 1) n--; return n; }, sunday = easter(y);
  years.set(y, all = new Set([sunday - 2, sunday + 1, first(4), last(4), last(7)]));
  // (one that falls on a weekend has the next working day in its place)
  const christmas = firstOf(y * 12 + 11) + 24, kept = [firstOf(y * 12), christmas, christmas + 1].map((n) => ({ n, moves: weekdayOf(n) > 5 })); for (const { n, moves } of kept) if (!moves) all.add(n); for (const { n, moves } of kept) if (moves) { let to = n; while (weekdayOf(to) > 5 || all.has(to)) to++; all.add(to); } return all;
}
export const works = (n: number, zone: string) => weekdayOf(n) < 6 && !(zone === 'Europe/London' && holidays(Number(str(n).slice(0, 4))).has(n));
/** This day, or the last working one before it. */
export const workingBy = (n: number, zone: string) => { while (!works(n, zone)) n--; return n; };
/** This day, or the first working one after it. */
export const workingFrom = (n: number, zone: string) => { while (!works(n, zone)) n++; return n; };
/** The last working day of a month. */
export const lastWorking = (month: number, zone: string) => workingBy(lastOf(month), zone);
