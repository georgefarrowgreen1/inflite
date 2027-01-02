// What's still to leave before the span's end: each day of each bill that no payment is down for or near, and what comes round though nobody's written it down.
// A bill that's been marked paid stays in it until a statement has the payment, so that marking one never leaves more to spend.
import type { Facts, P } from './facts.ts';
import { runsOn, words } from './payee.ts';
import { daysBefore, reach, regular, type Found } from './rounds.ts';
import { sharesOf } from './shares.ts';
import { keyOf } from './sorts.ts';
import type { Cash, Due, Purse } from './types.ts';
import { dayAt, nextDay, repeatDays, shortOf } from './when.ts';
import { num, str } from './working.ts';
import { at, type Span } from './spans.ts';

const close = (a: number, b: number) => a > 0 === b > 0 && Math.abs(a - b) * 4 <= Math.abs(b), LATE = 14;
/** A bill or a subscription, what of it is theirs to pay, and the payments that were for it. */
export interface Bill { x: Cash; /** the next day it waits for; null when it's over with */ waits: string | null; paidOn?: string; /** their own part, above nothing: nothing when none of it is theirs */ part: number; /** each, latest first */ its: P[]; /** what the next is likely to come to */ next: number }
/** Whether a payee sounds like any of these, as `alike` has it: with each name only taken apart once, as there are hundreds of payees to each bill. */
const apart = new Map<string, { key: string; words: Set<string> }>(), taken = (s: string) => { let a = apart.get(s); if (!a) { if (apart.size > 20000) apart.clear(); apart.set(s, a = { key: keyOf(s), words: words(s) }); } return a; };
const sounds = (payee: string, names: string[]) => { const a = taken(payee); return names.some((n) => { const b = taken(n); if (runsOn(a.key, b.key)) return true; for (const w of a.words) if (b.words.has(w)) return true; return false; }); };

/** Every bill of theirs there's something to pay for. */
export function billsOf(f: Facts, items: Cash[]): Bill[] {
  const outs = new Map<string, P[]>(), down = new Map<string, P[]>(), since = f.end - 800; for (const p of f.all) { if (p.day < since) continue; if (p.pays) { const had = down.get(p.pays.bill); if (had) had.push(p); else down.set(p.pays.bill, [p]); } else { const k = `${p.amount > 0 ? '+' : ''}${p.payee}`, had = outs.get(k); if (had) had.push(p); else outs.set(k, [p]); } }
  return items.flatMap((x): Bill[] => {
    const d = x.data; if (x.deleted || (d.kind !== 'bill' && d.kind !== 'subscription') || !d.amount || (!d.due && !d.paid)) return []; const paidOn = d.paid ? dayAt(f.zone, Date.parse(d.paid)) : undefined, how = shortOf(x), whole = Math.abs(d.amount);
    const waits = !d.due ? null : !paidOn ? d.due : d.repeat ? nextDay(d.repeat, d.due, paidOn > d.due ? paidOn : d.due, how) : null, split = d.split ?? [], mine = !split.length ? whole : sharesOf(d.amount, split.includes(f.me) ? [f.me, ...split] : split, d.shares).find((s) => s.who === f.me)?.amount ?? 0;
    const its = [...down.get(x.id) ?? []]; for (const [k, all] of outs) { const p = all[0]!; if (k.startsWith('+') === d.amount > 0 && sounds(p.payee, x.data.payee ? [x.title, x.data.payee] : [x.title])) its.push(...all.filter((q) => q.currency === d.currency && (close(q.amount, d.amount) || (mine !== whole && close(Math.abs(q.amount), mine))))); } its.sort((a, b) => b.day - a.day || (a.id < b.id ? 1 : -1));
    // (split, it's their own part, unless they've paid all of it these last two times)
    const last = its[0] ? Math.abs(its[0].amount) : 0, all = mine !== whole && its.length > 1 && its.slice(0, 2).every((p) => p.own && close(Math.abs(p.amount), whole)), part = all ? whole : mine; return [{ x, waits, ...(paidOn ? { paidOn } : {}), part, its, next: !mine ? 0 : mine !== whole && !all ? part : Math.max(part, last) }];
  });
}
interface Once { b: Bill; on: string; day: number; /** the day it was due, where it was marked paid long before */ of?: string }
/** Whether it may have been marked paid at all. Core puts down which day of the month a monthly or a yearly one is for as it moves it on, and touches any other: one that was only written down for a day that's a good way off has never been paid. */
const wasTicked = ({ x, paidOn }: Bill) => !!paidOn || (x.updated > x.created && (!/^(?:month|year)$/.test(x.data.repeat?.every ?? '') || x.data.repeat!.day !== undefined));
/** The days of a bill from one day to another, before the one it waits for as well as after, if it's been marked paid: but not to before it was written down, less a week, unless it's the very one that's just been ticked. */
function daysIn(b: Bill, from: string, to: string, zone: string, touched: boolean): string[] {
  const { x, waits, paidOn } = b, past = wasTicked(b), d = x.data, first = d.due ?? paidOn!; if (!d.repeat) return first >= from && first <= to ? [first] : []; const out: string[] = [], made = str(num(dayAt(zone, Date.parse(x.created))) - 7), low = made > from ? made : from, how = shortOf(x);
  for (const on of repeatDays(d.repeat, first, from > first ? from : first, how)) { if (on > to) break; if (on >= from && (on >= (waits ?? '9999') || (past && on >= low))) out.push(on); } if (!past) return out; let one = touched; for (const on of daysBefore(d.repeat, first, how)) { if (on < low && !one) break; one = false; if (on >= from && on <= to) out.push(on); } return out.sort();
}
/** One from before the span is only asked after until its next is nearly here. It goes by the day alone: whether the next has been ticked or not would change what's left. */
const stale = (b: Bill, on: string, today: number) => { const r = b.x.data.repeat, next = r && nextDay(r, on, on, shortOf(b.x)); return !!next && today >= num(next) - 3; };
/** One that isn't due till after the span, and was marked paid in it: it left on the day they said so. (Changing a bill touches it too: of one by the month, core puts its day down as it's ticked.) */
function early({ x, waits, paidOn }: Bill, to: string, f: Facts): { on: string; of: string } | null {
  const { repeat: r, due } = x.data; if (paidOn) return due && due > to ? { on: paidOn, of: due } : null; if (!r || !waits || waits <= to || ((r.every === 'month' || r.every === 'year') && r.day === undefined)) return null;
  for (const of of daysBefore(r, waits, shortOf(x))) return of > to ? { on: str(Math.min(f.today, num(dayAt(f.zone, Date.parse(x.updated))))), of } : null; return null;
}
/** Takes out the days that have their payment: one that's down for that very day, or else the nearest that's near enough, each of them once. */
function unpaid(all: Once[]): Once[] {
  const paid = new Set<Once>(), used = new Set<P>(), pairs: { o: Once; p: P; away: number }[] = [];
  for (const o of all) for (const p of o.b.its) if (p.pays && p.pays.on === (o.of ?? o.on)) { paid.add(o); used.add(p); }
  for (const o of all) for (const p of o.b.its) { if (p.pays) continue; const r = o.b.x.data.repeat, { early, late } = reach(o.on, r ? nextDay(r, o.on, o.on, shortOf(o.b.x)) : null), n = p.day - o.day; if (n < -early) break; if (n <= late) pairs.push({ o, p, away: Math.abs(n) }); }
  for (const { o, p } of pairs.sort((a, b) => a.away - b.away || a.o.day - b.o.day)) if (!paid.has(o) && !used.has(p)) { paid.add(o); used.add(p); } return all.filter((o) => !paid.has(o));
}
/** What comes round and isn't written down (but for what only goes to another of their accounts that's here too), as it's known at the last day that's been seen. */
export function roundOf(f: Facts, currency: string, bills: Bill[]): Found[] {
  // (once a year takes more than two years to see, and is only for who's seldom paid: everybody else's last year is enough)
  const since = f.end - 800, its = f.all.slice(at(f.all, since)).filter((p) => p.currency === currency && p.amount < 0 && !f.pair.has(p)), n = new Map<string, number>(); for (const p of its) n.set(p.key, (n.get(p.key) ?? 0) + 1);
  return regular(its.filter((p) => p.day > f.end - 400 || n.get(p.key)! < 9).map((p) => ({ id: p.id, on: p.on, payee: p.payee, amount: p.amount, currency: p.currency, ...(p.pays ? { pays: p.pays } : {}) })), bills.filter((b) => b.x.data.amount < 0).map((b) => ({ title: b.x.title, data: b.x.data })), str(Math.min(f.seen, f.end)));
}
/** The days of one of those that are still to come, from a few before what's been seen: one may be a day or two late. */
export function comesOn(r: Found, last: number, seen: number, to: number): string[] {
  const out: string[] = []; for (const on of daysBefore(r.repeat, r.next)) { const n = num(on); if (n < seen - 4 || (n - last) * 2 <= num(r.next) - n) break; if (n <= to) out.push(on); } out.reverse();
  for (const on of repeatDays(r.repeat, r.next)) { if (num(on) > to) break; out.push(on); } return out;
}
/** `coming`: the span hasn't begun, so nothing from before it is asked of. */
export function dueOf(f: Facts, { from, to }: Pick<Span, 'from' | 'to'>, currency: string, bills: Bill[], round: Found[], coming = false): { due: Due[]; also: Purse['also'] } {
  const a = str(from), z = str(to), today = str(f.today), due: Due[] = [], also: Purse['also'] = [], all: Once[] = [];
  for (const b of bills) {
    // (one from just before the span that's still to be paid, or was only marked so since, has still to leave as well)
    if (!b.next) continue; const was = str(from - LATE), touched = (b.paidOn ?? (b.x.data.repeat && b.x.updated > b.x.created ? dayAt(f.zone, Date.parse(b.x.updated)) : '')) >= a; for (const on of daysIn(b, a, z, f.zone, touched)) all.push({ b, on, day: num(on) }); if (b.x.data.kind === 'bill' && !coming) for (const on of daysIn(b, was, str(from - 1), f.zone, touched)) if (((b.waits && on >= b.waits) || touched) && !stale(b, on, f.today)) all.push({ b, on, day: num(on) });
    if (touched && !coming) { const soon = early(b, z, f); if (soon && soon.on >= a && soon.on <= z) all.push({ b, ...soon, day: num(soon.on) }); }
  }
  for (const { b, on, day } of unpaid(all)) {
    const d = b.x.data, sub = d.kind === 'subscription', marked = !sub && !(b.waits && on >= b.waits); if (d.amount > 0) { if (!marked && day >= f.today) also.push({ title: b.x.title, on, amount: b.next, currency: d.currency, is: d.currency === currency ? 'income' : 'currency' }); continue; }
    // (a subscription takes itself, and isn't waited for for ever)
    if (sub && f.seen >= day + 5 && day < f.today) continue; if (d.currency !== currency) { if (!marked) also.push({ title: b.x.title, on, amount: b.next, currency: d.currency, is: 'currency' }); continue; }
    due.push({ id: b.x.id, title: b.x.title, on, amount: b.next, is: marked ? 'ticked' : on >= today ? 'due' : sub ? 'taken' : 'late' });
  }
  for (const r of round) { const last = f.one(r.payments[0]!)!; for (const on of comesOn(r, last.day, f.seen, to)) if (num(on) >= from) due.push({ id: last.id, title: last.title, on, amount: -r.amount, is: 'regular' }); }
  type Row = { on: string; title: string; amount: number; id?: string }; const told = (x: Row) => `${x.on} ${x.title} ${x.id ?? x.amount}`, order = (x: Row, y: Row) => told(x) < told(y) ? -1 : 1; return { due: due.sort(order), also: also.sort(order) };
}
/** Money that usually comes in, besides their pay and what's written down. */
export function comesIn(f: Facts, currency: string, bills: Bill[], pay: ReadonlySet<string>, to: number): Purse['also'] {
  const mine = f.all.slice(at(f.all, f.end - 400)).filter((p) => p.amount > 0 && p.currency === currency && !p.pays && !f.isMoved(p) && !pay.has(p.key)), found = regular(mine.map((p) => ({ id: p.id, on: p.on, payee: p.payee, amount: -p.amount, currency })), bills.filter((b) => b.x.data.amount > 0).map((b) => ({ title: b.x.title, data: { ...b.x.data, amount: -b.x.data.amount } })), str(Math.min(f.seen, f.end)));
  return found.flatMap((r) => { const last = f.one(r.payments[0]!)!; return comesOn(r, last.day, f.seen, to).map((on) => ({ title: last.title, on, amount: -r.amount, currency, is: 'income' as const })); });
}
