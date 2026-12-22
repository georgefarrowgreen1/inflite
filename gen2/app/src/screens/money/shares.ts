// Who pays what of a bill that's shared, what they then owe each other, and what marking one paid changes. Pure, in whole small
// units (pence).
import { addDays, weekday } from '../../parts/words.ts';
import type { Cash, Owed } from './sums.ts';

/** What each pays, to the penny. What won't divide goes to the first, so put whoever pays the bill there. */
export function sharesOf(amount: number, who: string[]): { who: string; amount: number }[] { const all = [...new Set(who)], total = Math.abs(amount), each = Math.floor(total / all.length), over = total - each * all.length; return all.map((w, n) => ({ who: w, amount: each + (n < over ? 1 : 0) })); }
/** What's owed on a bill once `payer` has paid it: everyone else's share of it, on top of what was owed before. For money coming
 *  in, `payer` is whoever got it, and owes the others theirs. */
export function owedAfter(i: Cash, payer: string, on: string): Owed[] {
  const split = i.data.split ?? [], had = i.data.owed ?? []; if (!split.length) return had; const first = split.includes(payer) ? [payer, ...split] : split;
  return [...had, ...sharesOf(i.data.amount, first).filter((s) => s.who !== payer && s.amount > 0).map((s) => ({ ...(i.data.amount > 0 ? { who: payer, to: s.who } : { who: s.who, to: payer }), amount: s.amount, on }))].slice(-200);
}
type Repeat = NonNullable<Cash['data']['repeat']>;
/** The day a bill comes round to after `on`, or null when that was the last. A month that's too short for its day has it on its last. */
export function nextDue(r: Repeat, first: string, on: string): string | null {
  const n = Math.max(1, r.interval ?? 1), [y, m, d] = first.split('-').map(Number) as [number, number, number], monday = addDays(first, 1 - weekday(first)), days = r.on?.length ? [...new Set(r.on)].sort((a, b) => a - b) : [weekday(first)]; let seen = 0;
  const month = (k: number) => { const last = new Date(Date.UTC(y, m - 1 + k + 1, 0)); return new Date(Date.UTC(y, m - 1 + k, Math.min(r.day ?? d, last.getUTCDate()))).toISOString().slice(0, 10); };
  for (let k = 0; k < 5000; k++) {
    const all = r.every === 'day' ? [addDays(first, k * n)] : r.every === 'week' ? days.map((w) => addDays(monday, k * n * 7 + w - 1)) : [month(k * n * (r.every === 'year' ? 12 : 1))];
    for (const x of k ? all : [first, ...all.filter((x) => x > first)]) { if (r.until && x > r.until) return null; if (x > on) return x; if (r.count && ++seen >= r.count) return null; }
  }
  return null;
}
/** What marking a bill paid changes, the same as core has it (services/core/src/views/day.ts): one that comes round moves on to its
 *  next day, one that doesn't is done with, and either way what the others owe `payer` is put down. */
export function paidPatch(i: Cash, payer: string, on: string, now: number): { paid: string | null; due?: string; repeat?: Repeat; owed?: Owed[] } {
  const r = i.data.repeat, due = i.data.due ?? on, owed = i.data.split?.length ? { owed: owedAfter(i, payer, on) } : {}, next = r && !(r.count && r.count <= 1) ? nextDue({ ...r, count: undefined }, due, due) : null; if (!r || !next) return { paid: new Date(now).toISOString(), ...owed };
  // (moved on to a short month, a bill for the 31st still means the 31st)
  const month = r.every === 'month' || r.every === 'year'; return { due: next, paid: null, ...owed, ...(month || r.count ? { repeat: { ...r, ...(month ? { day: r.day ?? Number(due.slice(8)) } : {}), ...(r.count ? { count: r.count - 1 } : {}) } } : {}) };
}
