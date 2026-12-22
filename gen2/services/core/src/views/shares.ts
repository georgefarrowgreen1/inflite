// A bill between people: what each one's part of it is, and what they owe whoever paid. The app shows the same sums before
// they're saved (app/src/screens/money/sums.ts); both are tested with the same bills.
import type { ItemData } from '@inflite/contract';
type Money = ItemData['money'];
export type Owed = NonNullable<Money['owed']>[number];
/** Who paid it, or got it when it's money coming in, and the day they did. */
export interface Payer { who: string; on: string }

/** What each pays, to the penny. What won't divide goes to the first, so put whoever pays the bill there. */
export function sharesOf(amount: number, who: string[]): { who: string; amount: number }[] { const all = [...new Set(who)], total = Math.abs(amount), each = Math.floor(total / all.length), over = total - each * all.length; return all.map((w, n) => ({ who: w, amount: each + (n < over ? 1 : 0) })); }
/** What a bill says is owed once it's paid: everyone else's part of it, on top of what was owed before. Whoever got
 *  money that came in owes the others theirs. Nothing, for one that isn't shared. */
export function owedAfter(d: Pick<Money, 'amount' | 'split' | 'owed'>, by: Payer): { owed?: Owed[] } {
  const split = d.split ?? []; if (!split.length) return {}; const first = split.includes(by.who) ? [by.who, ...split] : split;
  return { owed: [...d.owed ?? [], ...sharesOf(d.amount, first).filter((s) => s.who !== by.who && s.amount > 0).map((s) => ({ ...(d.amount > 0 ? { who: by.who, to: s.who } : { who: s.who, to: by.who }), amount: s.amount, on: by.on }))].slice(-200) };
}
