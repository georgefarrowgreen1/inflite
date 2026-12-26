// A bill between people: what each one's part of it is, and what they owe whoever paid. The app shows the same sums before
// they're saved (app/src/screens/money/shares.ts); both are tested with the same bills (tools/test/cases/shares.json).
import type { ItemData } from '@inflite/contract';
type Money = ItemData['money'];
export type Owed = NonNullable<Money['owed']>[number];
export type Share = NonNullable<Money['shares']>[number];
/** Who paid it, or got it when it's money coming in, and the day they did. */
export interface Payer { who: string; on: string }

/** Divides `total` by whole weights, to the penny. What won't divide goes a penny each to the first who pay anything. (Pence by pence can be too much for a number.) */
function dealt(total: number, weights: number[]): number[] {
  const sum = weights.reduce((n, w) => n + BigInt(w), 0n); if (!sum) return weights.map(() => 0);
  const out = weights.map((w) => Number(BigInt(total) * BigInt(w) / sum)); let over = total - out.reduce((n, x) => n + x, 0); return out.map((x, i) => weights[i]! > 0 && over > 0 ? (over--, x + 1) : x);
}
/** A part as a whole number, as someone may have half of one. */
const weight = (parts = 1) => Math.max(1, Math.round(parts * 1e6));
/** What each pays, to the penny. A set amount is paid as it is, and the rest is divided by parts, one each unless it says. What won't
 *  divide goes to the first, so put whoever pays the bill there. When the set amounts can't make the bill, they're scaled to it (`offOf`). */
export function sharesOf(amount: number, who: string[], shares: Share[] = []): { who: string; amount: number }[] {
  const all = [...new Set(who)], by = new Map(shares.map((s) => [s.id, s])), total = Math.abs(amount), set = all.map((w) => by.get(w)?.amount), sum = set.reduce<number>((n, x) => n + (x ?? 0), 0), open = set.some((x) => x === undefined);
  const own = sum > total || (!open && sum && sum !== total) ? dealt(total, set.map((x) => x ?? 0)) : null, rest = own ? [] : dealt(Math.max(0, total - sum), all.map((w, i) => set[i] !== undefined && (open || sum) ? 0 : weight(by.get(w)?.parts)));
  return all.map((w, i) => ({ who: w, amount: own ? own[i]! : (set[i] ?? 0) + rest[i]! }));
}
/** What's in nobody's part, now that the set amounts don't make the bill: fewer than none when they come to more than it. */
export function offOf(amount: number, who: string[], shares: Share[] = []): number {
  const all = [...new Set(who)], by = new Map(shares.map((s) => [s.id, s.amount])), sum = all.reduce((n, w) => n + (by.get(w) ?? 0), 0), left = Math.abs(amount) - sum; return left < 0 || (all.length > 0 && all.every((w) => by.get(w) !== undefined)) ? left : 0;
}
/** What a bill says is owed once it's paid: everyone else's part of it, on top of what was owed before. Whoever got
 *  money that came in owes the others theirs. Nothing, for one that isn't shared. */
export function owedAfter(d: Pick<Money, 'amount' | 'split' | 'shares' | 'owed'>, by: Payer): { owed?: Owed[] } {
  const split = d.split ?? []; if (!split.length) return {}; const first = split.includes(by.who) ? [by.who, ...split] : split;
  return { owed: [...d.owed ?? [], ...sharesOf(d.amount, first, d.shares).filter((s) => s.who !== by.who && s.amount > 0).map((s) => ({ ...(d.amount > 0 ? { who: by.who, to: s.who } : { who: s.who, to: by.who }), amount: s.amount, on: by.on }))].slice(-200) };
}
