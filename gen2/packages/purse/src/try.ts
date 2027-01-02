// What a cost would leave, and how that is beside a usual day. Whole pounds are compared, as that's what's read.
import type { Purse, Tried } from './types.ts';

const pounds = (pence: number) => Math.round(pence / 100), whole = new Map<string, boolean>();
/** Whether there are a hundred of its pennies to one of it: only then are there steps, and a cost to try. */
export const hundred = (currency: string) => { let is = whole.get(currency); if (is === undefined) { try { is = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits === 2; } catch { is = true; } whole.set(currency, is); } return is; };
/** What a day comes to after a cost, and how that is beside what's usual; null where there's no saying. */
export function tried(p: Purse, cost: number): Tried | null {
  const r = p.rate; if (!r || !hundred(p.currency) || !(cost >= 0)) return null; const day = Math.max(0, Math.round((r.free - cost) / r.days)), plain: Tried = { cost, day, is: 'plain', wait: false }; if (!r.sure || p.usual === null) return plain;
  const d = pounds(day), u = pounds(p.usual), is = cost > r.free ? 'over' : d >= u ? 'easy' : d >= .85 * u ? 'just' : 'tight'; if (is === 'easy') return { cost, day, is, wait: false };
  // (more usually comes in before then, and isn't in the sums: so it may not be tight at all)
  if (is !== 'just' && p.also.some((a) => a.is === 'income')) return plain; return { cost, day, is, wait: !!p.next && pounds(Math.round((p.next.free - cost) / p.next.days)) >= u && p.next.free >= cost };
}
const STEPS = ([[5, 30, 5], [40, 100, 10], [120, 200, 20], [250, 400, 50], [500, 1000, 100], [1500, 2000, 500]] as const).flatMap(([from, to, by]) => { const all: number[] = []; for (let n: number = from; n <= to; n += by) all.push(n * 100); return all; });
/** The costs that can be tried, a step at a time, in pence: up to half as much again as there is, and 30 at most. */
export function costsFor(p: Purse): number[] { if (!p.rate || !hundred(p.currency)) return []; const most = Math.max(5000, p.rate.free * 1.5); return STEPS.filter((n) => n <= most); }
/** Which of them it opens at: the largest that's a third of what there is or less. */
export function opensAt(p: Purse): number { const all = costsFor(p), free = p.rate?.free ?? 0; return Math.max(0, all.findLastIndex((n) => n * 3 <= free)); }
