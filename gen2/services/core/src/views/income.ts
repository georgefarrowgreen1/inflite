// What something someone holds has paid them, and may: which dividends were one-offs, how dependable a payer has been, a year of
// them to expect again, the tax year, and where it could get to. Pure: nothing here reads the time, a database or the network.
// From 1.0's markets/income.js and functions/_markets.js (hadBefore). Per cents are per cents: 4.5, never 0.045. The app has its own
// copy of what it works out before anything's saved: both are tested with tools/test/cases/income.json.
import type { ItemData } from '@inflite/contract';
import type { History, Paid } from '../prices/index.ts';
import { unitsOn } from './pool.ts';
import { DAY, addDays, dayOfWall, wallOf } from './when.ts';

const YEAR = 365.25 * DAY, sum = (all: readonly { amount: number }[]) => all.reduce((n, d) => n + d.amount, 0), to1 = (n: number) => Math.round(n * 10) / 10 || 0;
/** A dividend, and whether it was a one-off (a special), which is no guide to the next. */
export interface Marked extends Paid { special: boolean }

/** Each with whether it was a one-off: more than twice the average of what was paid in the three years either side, and more than 1.8
 *  times the largest of the others there that weren't. It takes two others to say what's usual. A final twice its interim is usual. */
export function marked(divs: readonly Paid[]): Marked[] {
  const all = divs.toSorted((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0).map((d) => ({ d, at: wallOf(d.on) }));
  return all.map((x) => {
    const near = all.filter((e) => Math.abs(e.at - x.at) < 3 * YEAR), mean = sum(near.map((e) => e.d)) / near.length, usual = near.filter((e) => e !== x && e.d.amount <= 2 * mean).map((e) => e.d.amount);
    return { ...x.d, special: usual.length >= 2 && x.d.amount > 2 * mean && x.d.amount > 1.8 * Math.max(...usual) };
  });
}
/** A year of its dividends, to expect again: its last year's, counted by how often it pays and not by the calendar, so that one paid a
 *  few days later this year isn't missed, nor one paid earlier counted twice. One that's stopped paying isn't expected to again. */
export function yearDivs(all: readonly Marked[], today: string): Marked[] {
  const now = wallOf(today), been = all.filter((d) => d.on <= today), usual = been.filter((d) => !d.special), recent = usual.map((d) => wallOf(d.on)).filter((at) => at > now - 3 * YEAR);
  // (how often is from three years of them, however unevenly spaced: an interim and a final are two a year. A few funds pay every week, which 1.0 took for twelve)
  const gap = recent.length > 1 ? (recent.at(-1)! - recent[0]!) / (recent.length - 1) : YEAR, n = Math.max(1, Math.min(53, Math.round(YEAR / gap))), from = now - YEAR - Math.min(gap / 2, 61 * DAY);
  const keep = new Set([...usual.slice(-n).filter((d) => wallOf(d.on) >= from), ...been.filter((d) => d.special && wallOf(d.on) >= now - YEAR)]); return been.filter((d) => keep.has(d));
}
/** The same day a year on. 29 February is the 28th. */
const yearOn = (day: string) => { const y = Number(day.slice(0, 4)) + 1, d = `${y}${day.slice(4)}`; return dayOfWall(wallOf(d)) === d ? d : `${y}-02-28`; };
/** What each is expected to pay in the year ahead, soonest first: what it paid last year, a year on. One that's late is due any day, so it's today's. */
export const coming = (all: readonly Marked[], today: string): Paid[] => yearDivs(all, today).filter((d) => !d.special).map((d) => { const on = yearOn(d.on); return { on: on < today ? today : on, amount: d.amount }; }).sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0);

export interface Health { raised: number; held: number; cut: number | null; growth: number | null; years: number; /** how many of those years it paid anything */ paid: number }
/** How dependable a payer has been, from its usual dividends in each whole calendar year. A year with a different number of payments (one
 *  slipped across New Year) isn't compared at all. Growth is the last two years against the two five years before them. */
export function health(all: readonly Marked[], today: string): Health | null {
  const usual = all.filter((d) => !d.special && d.on <= today), yearOf = (d: string) => Number(d.slice(0, 4)), now = yearOf(today); if (!usual.length) return null;
  // (the first year is where the history starts, and only part of one)
  const ys = Array.from({ length: Math.max(0, now - yearOf(usual[0]!.on) - 1) }, (_, i) => { const y = yearOf(usual[0]!.on) + 1 + i, its = usual.filter((d) => yearOf(d.on) === y); return { y, v: sum(its), n: its.length }; }), n = ys.length;
  const against = (i: number) => { const a = ys[i]!, b = ys[i - 1]!; return a.n && b.n && a.n !== b.n ? 0 : a.v > b.v * 1.005 ? 1 : a.v < b.v * .95 ? -1 : a.v >= b.v * .97 ? .5 : -.5; };
  let raised = 0, held = 0, cut: number | null = null;
  for (let i = n - 1; i > 0; i--) { const c = against(i); if (c === 1) raised++; else if (c !== 0) break; }
  for (let i = n - 1; i > 0 && against(i) >= 0; i--) held++;
  for (let i = n - 1; i > 0 && ys[i]!.y >= now - 6; i--) if (against(i) === -1) { cut = ys[i]!.y; break; }
  const late = n >= 7 ? ys[n - 1]!.v + ys[n - 2]!.v : 0, early = n >= 7 ? ys[n - 6]!.v + ys[n - 7]!.v : 0;
  return { raised, held, cut, growth: late > 0 && early > 0 ? to1(((late / early) ** (1 / 5) - 1) * 100) : null, years: n, paid: ys.filter((y) => y.n).length };
}
/** How fast what theirs pay has grown, a year: each payer's, by how much of it is theirs. Between a 5% fall and a 10% rise, as nothing goes on like that. */
export function growthOf(payers: readonly { year: number; growth: number | null }[]): number | null {
  const known = payers.filter((p) => p.growth !== null), all = known.reduce((n, p) => n + p.year, 0); return all ? to1(Math.max(-5, Math.min(10, known.reduce((n, p) => n + p.year * p.growth!, 0) / all))) : null;
}

export interface Got { on: string; /** a share */ each: number; units: number; /** all of it, in the main unit of the currency it's sold in, and not rounded */ amount: number; special: boolean }
/** What a holding has paid since it was bought, oldest first: each dividend, on what was held the day before it went ex-dividend (bought that
 *  day is too late). Null when nothing says when it was bought. */
export function paidTo(d: Pick<ItemData['money'], 'units' | 'trades' | 'since'>, history: History, today: string): Got[] | null {
  if (!d.trades?.length && !d.since) return null;
  return marked(history.divs).flatMap((x) => { const units = x.on <= today ? unitsOn(d, addDays(x.on, -1), history.splits) ?? 0 : 0; return units > 0 ? [{ on: x.on, each: x.amount, units, amount: x.amount * units, special: x.special }] : []; });
}

/** The UK's tax year a day is in: 6 April to 5 April, both in it. `start` is its first year. (Hand it London's day.) */
export const taxYearOf = (day: string) => taxYear(Number(day.slice(0, 4)) - (day.slice(5) >= '04-06' ? 0 : 1));
export const taxYear = (start: number) => ({ start, name: `${start}–${String((start + 1) % 100).padStart(2, '0')}`, from: `${start}-04-06`, to: `${start + 1}-04-05` });

/** What a year's dividends could come to, for twenty years: from what it's all worth, what that yields, how prices and dividends grow
 *  together, what's added each month, and whether dividends are put back in. `reach` is how many years until a year's come to `goal`, within
 *  sixty; `taken`, what's paid out over the twenty when they aren't put back. Arithmetic, and not a forecast. */
export function project(o: { worth: number; yield: number; growth: number; adding?: number; reinvest?: boolean; goal?: number }): { income: number[]; reach: number | null; taken: number } {
  const { adding = 0, reinvest = true, goal = 0 } = o, income: number[] = []; let worth = o.worth, reach: number | null = null, taken = 0;
  for (let t = 0; t <= 60 && (t <= 20 || (goal > 0 && reach === null)); t++) {
    const year = worth * o.yield / 100; if (t <= 20) income.push(year); if (reach === null && goal > 0 && year >= goal) reach = t; if (!reinvest && t < 20) taken += year;
    worth = worth * (1 + o.growth / 100) + (reinvest ? year : 0) + adding * 12;
  }
  return { income, reach, taken };
}
/** Rows for a spreadsheet. Words one would take for a formula are made plain words; a number stays a number. */
export const csv = (rows: readonly (readonly (string | number | null)[])[]) => rows.map((r) => `${r.map((c) => { const s = c === null ? '' : typeof c === 'string' && /^[=+\-@\t\r]/.test(c) ? `'${c}` : String(c); return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }).join(',')}\r\n`).join('');
