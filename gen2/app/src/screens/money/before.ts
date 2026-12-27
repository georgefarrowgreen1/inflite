// What's said of a bill's earlier payments, and of how it's shared. Pure.
import { count, dateName, daysFrom, listOf, money } from '../../parts/words.ts';
import { offOf, type Share } from './shares.ts';
import type { Cash } from './sums.ts';

/** "Paid 9 times. £42 last time, £38 a year ago." The payments are the latest first. */
export function paidSaid(kept: { payment: { data: { amount: number; currency: string } }; on: string }[], today: string): string {
  const [last, ...rest] = kept; if (!last) return ''; const cost = (k: typeof last) => money(k.payment.data.amount, k.payment.data.currency), times = kept.length === 1 ? 'Paid once' : kept.length === 2 ? 'Paid twice' : `Paid ${count(kept.length, 'time')}`; if (!rest.length) return `${times}: ${cost(last)}, for ${dateName(last.on, today)}.`;
  if (rest.every((k) => cost(k) === cost(last))) return `${times}, ${cost(last)} each time.`;
  // (a year ago, if one was near enough then; or else the first there is)
  const year = rest.map((k) => ({ k, off: Math.abs(daysFrom(k.on, last.on) - 365) })).sort((a, b) => a.off - b.off)[0]!, first = rest.at(-1)!; return `${times}. ${cost(last)} last time, ${year.off <= 20 ? `${cost(year.k)} a year ago` : `${cost(first)} on ${dateName(first.on, today)}`}.`;
}
/** Money that comes in is got, and the rest is paid. */
const does = (amount: number) => amount > 0 ? 'get' : 'pay';
type Split = Pick<Cash['data'], 'amount' | 'currency' | 'split' | 'shares'>;
/** The parts someone has of what's shared, or null when it's by amounts. One each, unless it says. */
export function partsOf(split: string[], shares: Share[] = []): number[] | null { const its = split.map((w) => shares.find((s) => s.id === w)); return its.some((s) => s?.amount !== undefined) ? null : its.map((s) => s?.parts ?? 1); }
/** "Split evenly", "Split 2 to 1" or "Split by amount"; and once the amounts don't make the bill, to look at them again. */
export function splitName(d: Split): string {
  const split = d.split ?? [], parts = partsOf(split, d.shares); if (!parts) return offOf(d.amount, split, d.shares) ? `Check who ${does(d.amount)}s what` : 'Split by amount'; if (parts.every((p) => p === parts[0])) return 'Split evenly'; return parts.length > 4 ? 'Split by parts' : `Split ${parts.join(' to ')}`;
}
/** What's wrong with the amounts now, if anything is. */
export function offSaid(d: Split): string { const off = offOf(d.amount, d.split ?? [], d.shares); return !off ? '' : off > 0 ? `${money(off, d.currency)} isn’t in anyone’s part. Until you change it, everyone ${does(d.amount)}s more in the same proportion.` : `Their parts come to ${money(off, d.currency)} more than it is. Until you change it, everyone ${does(d.amount)}s less in the same proportion.`; }
/** How the amounts someone's typing are coming along: what's still to place, what's too much, or that they come to it. `empty`: who has none yet, and shares what's left. */
export function placedSaid(amount: number, currency: string, shares: { id: string; amount?: number }[], names: (id: string) => string): { say: string; ok: boolean } {
  const total = Math.abs(amount), left = total - shares.reduce((n, s) => n + (s.amount ?? 0), 0), empty = shares.filter((s) => s.amount === undefined);
  if (left < 0) return { say: `${money(left, currency)} too much`, ok: false }; if (!empty.length) return left ? { say: `${money(left, currency)} still to place`, ok: false } : { say: `That comes to ${money(total, currency)}.`, ok: true };
  if (!left && empty.length) return { say: `That comes to ${money(total, currency)}, so ${listOf(empty.map((s) => names(s.id)))} ${empty.length === 1 && names(empty[0]!.id) !== 'you' ? `${does(amount)}s` : does(amount)} nothing.`, ok: true };
  return { say: empty.length === 1 ? `${money(left, currency)} left, for ${names(empty[0]!.id)}.` : `${money(left, currency)} left, shared by ${listOf(empty.map((s) => names(s.id)))}.`, ok: true };
}
/** What's kept for how it's shared. Nothing for an even split, which needs none, so an older device reads it as it always did. */
export function sharesFrom(how: 'even' | 'parts' | 'amount', on: string[], parts: Record<string, number>, amounts: Record<string, number | null | 'unclear' | undefined>): Share[] | null {
  if (how === 'even') return null; if (how === 'parts') { const all = on.map((id) => ({ id, parts: parts[id] ?? 1 })); return all.every((s) => s.parts === all[0]!.parts) ? null : all; }
  const all = on.flatMap((id) => { const a = amounts[id]; return typeof a === 'number' ? [{ id, amount: a }] : []; }); return all.length ? all : null;
}
