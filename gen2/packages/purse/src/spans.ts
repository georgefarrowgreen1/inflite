// The stretch "left" runs over: from one pay to the day before the next, or a calendar month where that's not known. And the ones before it, and which of those were seen whole.
import type { Account, Facts, P } from './facts.ts';
import { FORGET, nextOf, type Payday, type Pays } from './payday.ts';
import { firstOf, lastOf, monthAt, str } from './working.ts';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const nameOf = (month: number) => MONTHS[month % 12]!;
const idOf = (month: number) => `${Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, '0')}`, dayOf = (n: number) => { const s = str(n); return `${Number(s.slice(8))} ${MONTHS[Number(s.slice(5, 7)) - 1]!}`; };
export interface Span { from: number; /** its last day */ to: number; id: string; name: string; /** the pay it began with, and which of its days that was for */ slot?: number }
/** A stretch longer than this can't be drawn: they've said the next is a good way off, and it's the month's until it's nearer. */
const LONG = 50;
export interface Spans { is: 'pay' | 'month'; now: Span; /** up to which day of it is counted */ last: number; /** payday's come, and the pay isn't here */ waits: boolean; /** the ones before, the latest first: a year of them */ before: Span[]; /** the next payday, in days: with `is: 'pay'` alone */ next?: number; /** whether the year goes by these */ months: boolean }
const month = (m: number): Span => ({ from: firstOf(m), to: lastOf(m), id: idOf(m), name: nameOf(m) });
/** The days one income starts a span on, the latest first: the pay's own where it's here, and where it isn't the day it would have come. */
function* starts(p: Pays): Generator<{ on: number; slot: number }> { const came = new Map(p.came.map((c) => [c.slot, c.p.day])); let last = Infinity; for (let slot = p.came.at(-1)!.slot; ; slot--) { const on = came.get(slot) ?? p.days.at(slot); if (on < last) { yield { on, slot }; last = on; } } }

export function spansOf(f: Facts, pay: Payday): Spans {
  const m = monthAt(f.end), plain: Spans = { is: 'month', now: month(m), last: f.end, waits: false, before: Array.from({ length: 12 }, (_, i) => month(m - 1 - i)), months: true }, last = Math.max(...pay.pays.map((p) => p.came.at(-1)!.p.day)); if (!pay.pays.length || f.end - last > FORGET) return plain;
  const next = Math.min(...pay.pays.map((p) => nextOf(p, last).on)); if (next - last > LONG) return plain; /* (come, on an account that's read further than another, it's not waited for) */ const waits = f.today >= next && !pay.pays.some((p) => p.since !== undefined), on = waits && f.seen >= next + 5, to = on ? f.end : next - 1, one = pay.pays.length === 1 ? pay.pays[0]! : null, months = !!one && one.days.rule !== 'four';
  // (paid up to the 15th, it's that month's; later, or on its last working day, it's for the month after. So no two have the same name)
  const named = (from: number, end: number, slot?: number): Span => { if (!months || slot === undefined) return { from, to: end, id: str(from), name: `${dayOf(from)} to ${dayOf(end)}` }; const of = typeof one!.days.rule === 'number' && one!.days.rule <= 15 ? slot : slot + 1; return { from, to: end, id: idOf(of), name: nameOf(of), slot }; };
  const first: { on: number; slot?: number }[] = []; for (const p of pay.pays) for (const s of starts(p)) { if (s.on < last - 420) break; first.push(one ? s : { on: s.on }); } first.sort((a, b) => b.on - a.on); const its = first.filter((s, i) => !i || s.on < first[i - 1]!.on);
  return { is: 'pay', now: named(its[0]!.on, to, its[0]!.slot), last: Math.min(f.end, to), waits, before: its.slice(1, 13).map((s, i) => named(s.on, its[i]!.on - 1, s.slot)), next, months };
}

/** The longest run of days in a stretch with nothing from this account: from the payment before it to the one after. */
function gap(a: Account, from: number, to: number): number { let most = 0; for (let i = 1; i < a.days.length; i++) { const x = a.days[i - 1]!, y = a.days[i]!; if (y > from && x < to) most = Math.max(most, y - x); } const end = a.days.at(-1)!; return end < to ? Math.max(most, Math.min(to, a.to) - end) : most; }
/** Whether everything in a stretch is likely here. Each account that's live now had begun by its fifth day, was read to within five days of its end, and has no hole in it far longer than is usual for it: a card added since, or a fortnight nobody read, would make it look like less was spent. */
export function wholeOf(f: Facts): (s: Span) => boolean {
  const usual = new Map(f.live.map((a) => { const all: number[] = []; for (let to = a.to; to - 30 >= a.first && all.length < 13; to -= 30) all.push(gap(a, to - 30, to)); all.sort((x, y) => x - y); return [a, /* (a hole's in two of these months as often as in one, and with only a few of them that would make it usual: so it's one from the shorter end) */ all.length ? all[Math.floor((all.length - 1) / 3)]! : Infinity]; })), first = f.all[0]?.day ?? Infinity, had = new Map<Span, boolean>();
  return (s) => { let is = had.get(s); if (is === undefined) had.set(s, is = (f.live.length ? f.live.every((a) => a.first <= s.from + 4 && a.to >= s.to - 5 && gap(a, s.from, s.to) <= Math.max(10, 2 * usual.get(a)!)) : first <= s.from + 4) && within(f.all, s.from, s.to, 3)); return is; };
}
/** Where the first on or after a day is, in a list by day. */
export function at(all: P[], day: number): number { let lo = 0, hi = all.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (all[mid]!.day < day) lo = mid + 1; else hi = mid; } return lo; }
export const slice = (all: P[], from: number, to: number) => all.slice(at(all, from), at(all, to + 1));
const within = (all: P[], from: number, to: number, n: number) => at(all, to + 1) - at(all, from) >= n;
