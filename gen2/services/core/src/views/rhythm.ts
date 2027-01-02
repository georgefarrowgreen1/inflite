// A bill's earlier days and the payments that were for them. What comes round, and who a payment's to, are Money's own sums (packages/purse), and are said again here under the same names.
// Nothing here is ever marked: it's found, and a person says yes. Pure.
import { alike } from '@inflite/purse/payee.ts';
import { daysBefore, reach, type Paid, type Round } from '@inflite/purse/rounds.ts';
import { current } from './day.ts';
import { money } from './say.ts';
import { cycle, addDays, daysFrom, nextDay, repeatDays } from './when.ts';
export { alike } from '@inflite/purse/payee.ts';
export { daysBefore, paceOf, reach, regular, rhythmOf, type Found, type Paid, type Round } from '@inflite/purse/rounds.ts';

/* ---- a bill's days ---- */
const FAR = 60;
/** The days of it that are over with, the latest first, and the one it's waiting for: a subscription takes itself, so its next. */
export function daysOf({ data: d, paidOn, how }: Round, today: string): { now: string | null; days: string[] } {
  if (!d.due || !d.repeat) return { now: null, days: [] }; const due = d.due, waits = current(due, d.repeat, paidOn, how), now = d.kind === 'subscription' && (!waits || waits < today) ? nextDay(d.repeat, due, addDays(today, -1), how) : waits, days: string[] = [];
  // (only as far back as will be kept: one that began very long ago isn't gone through day by day)
  const to = now ?? paidOn ?? due, most = (FAR + 2) * cycle(d.repeat), from = daysFrom(due, to) > most ? addDays(to, -most) : due;
  for (const x of repeatDays(d.repeat, due, from, how)) { if (now ? x >= now : x > (paidOn ?? due)) break; days.push(x); if (days.length > FAR) days.shift(); }
  days.reverse(); for (const x of daysBefore(d.repeat, due, how)) { if (days.length >= FAR) break; days.push(x); } return { now, days };
}

/* ---- its payments ---- */
export interface Match<P> { payment: P; on: string; why: string }
/** Payments that look like a bill's, each for a day of it that has gone by: the same money going the same way, near the day, to a payee that sounds like
 *  it. One payment is for one day, and the same amount counts before another that's within a quarter of it. `taken`: days that have theirs. */
export function pastOf<P extends Paid>(bill: Round, all: Iterable<P>, today: string, taken: ReadonlySet<string> = new Set()): Match<P>[] {
  const d = bill.data, { now, days } = daysOf(bill, today), name = `${bill.title} ${d.payee ?? ''}`; if (!d.amount || !days.length) return [];
  // (near enough halfway between two days it can only be for one of them, and what's nearer the day it's waiting for is for that)
  const spans = days.map((on, i) => ({ on, ...reach(on, i ? days[i - 1]! : now) })), first = addDays(days.at(-1)!, -10), pairs: { p: P; on: string; away: number; off: number }[] = [], heard = new Map<string, boolean>();
  const same = (p: P) => { let ok = heard.get(p.payee); if (ok === undefined) heard.set(p.payee, ok = alike(p.payee, name) || (!!d.payee && alike(p.payee, d.payee))); return ok; };
  for (const p of all) {
    const off = Math.abs(p.amount) - Math.abs(d.amount); if (p.pays || p.currency !== d.currency || p.amount > 0 !== d.amount > 0 || Math.abs(off) * 4 > Math.abs(d.amount) || p.on < first || p.on > today || !same(p)) continue; const left = now ? Math.abs(daysFrom(now, p.on)) : Infinity;
    for (const { on, early, late } of spans) { const n = daysFrom(on, p.on), away = Math.abs(n); if (n >= -early && n <= late && away <= left && !taken.has(on)) pairs.push({ p, on, away, off }); }
  }
  const used = new Set<P>(), full = new Set<string>(), out: Match<P>[] = [];
  for (const { p, on, off } of pairs.sort((a, b) => Number(!!a.off) - Number(!!b.off) || a.away - b.away || Math.abs(a.off) - Math.abs(b.off) || (a.p.on < b.p.on ? -1 : 1))) { if (used.has(p) || full.has(on)) continue; used.add(p); full.add(on); out.push({ payment: p, on, why: off ? `${money(off, d.currency)} ${off > 0 ? 'more' : 'less'} than now` : '' }); }
  return out.sort((a, b) => a.on < b.on ? 1 : -1);
}
