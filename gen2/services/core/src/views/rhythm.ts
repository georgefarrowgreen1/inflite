// What comes round: a bill's earlier days and the payments that were for them, and payments nobody has written down as a
// bill. Nothing here is ever marked: it's found, and a person says yes. Pure.
import type { ItemData } from '@inflite/contract';
import { current } from './day.ts';
import { money } from './say.ts';
import { payeeKey } from './statement.ts';
import { cycle, addDays, dayOfWall, daysFrom, nextDay, repeatDays, wallOf, weekday, type Repeat, type Short } from './when.ts';

/* ---- payees ---- */
const NOISE = new Set(['the', 'and', 'ltd', 'plc', 'limited', 'bill', 'payment', 'direct', 'debit', 'card', 'com', 'www', 'services', 'service', 'group']);
const words = (s: string) => new Set(s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !NOISE.has(w)));
const runsOn = (x: string, y: string) => !!x && !!y && Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x));
/** Whether two names are likely the same payee: one runs on from the other, or they share a telling word. */
export function alike(a: string, b: string): boolean { if (runsOn(payeeKey(a), payeeKey(b))) return true; const w = words(b); return [...words(a)].some((v) => w.has(v)); }

/* ---- a bill's days ---- */
/** How many days before and after the day it's due a payment can be for it: up to halfway to the next (`then`). */
export function reach(due: string, then: string | null): { early: number; late: number } { const gap = daysFrom(due, then ?? addDays(due, 60)); return { early: Math.min(10, Math.floor(gap / 2)), late: Math.min(21, Math.ceil(gap / 2)) }; }
/** The days it would have fallen on before `due`, the latest first. It's told where it is and not where it began, so there's no end to them. */
export function* daysBefore(rule: Repeat, due: string, how: Short = 'last'): Generator<string> {
  const n = Math.max(1, rule.interval ?? 1), y = Number(due.slice(0, 4)), m = Number(due.slice(5, 7)) - 1, meant = rule.day ?? Number(due.slice(8)), on = rule.on?.length ? [...new Set(rule.on)].sort((a, b) => b - a) : [weekday(due)], monday = addDays(due, 1 - weekday(due));
  for (let k = 0; k < 5000; k++) {
    if (rule.every === 'day') { if (k) yield addDays(due, -k * n); continue; }
    if (rule.every === 'week') { for (const d of on) { const x = addDays(monday, d - 1 - k * n * 7); if (x < due) yield x; } continue; }
    if (!k) continue; const month = m - k * n * (rule.every === 'year' ? 12 : 1), last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate(); if (meant <= last || rule.day || how === 'last') yield dayOfWall(Date.UTC(y, month, Math.min(meant, last)));
  }
}
/** What's asked of a bill to look for its payments. `paidOn`: the day it was last said to be paid. */
export interface Round { title: string; data: Pick<ItemData['money'], 'kind' | 'amount' | 'currency' | 'payee' | 'due' | 'repeat'>; paidOn?: string; how: Short }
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
export interface Paid { id: string; on: string; payee: string; amount: number; currency: string; /** what it's down as having settled already */ pays?: { bill: string; on: string } }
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

/* ---- what comes round and isn't written down ---- */
/** How often a thing can be paid. `slack`: how far out a gap can be and still be one of them. */
const PACES = ([['week', 1, 7, 2], ['week', 2, 14, 2], ['week', 4, 28, 4], ['month', 1, 30.44, 4], ['month', 3, 91.31, 4], ['year', 1, 365.25, 10]] as const).map(([every, interval, days, slack]) => ({ every, interval, days, slack }));
type Pace = typeof PACES[number];
/** The pace the latest of these days go at, and how many of them do: at least three. The days are in order. */
export function paceOf(days: string[]): { pace: Pace; n: number } | null {
  let best: { pace: Pace; n: number; off: number } | null = null;
  for (const pace of PACES) { let n = 1; while (n < days.length && Math.abs(daysFrom(days[days.length - n - 1]!, days[days.length - n]!) - pace.days) <= pace.slack) n++; if (n < 3) continue; const off = Math.abs(daysFrom(days[days.length - n]!, days.at(-1)!) / (n - 1) - pace.days); if (!best || n > best.n || (n === best.n && off < best.off)) best = { pace, n, off }; }
  return best && { pace: best.pace, n: best.n };
}
const most = <T>(all: T[], less: (a: T, b: T) => number): T => { const n = new Map<T, number>(); for (const x of all) n.set(x, (n.get(x) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || less(a[0], b[0]))[0]![0]; };
/** When it's next likely to be paid, and how to say it as a bill's repeat: on the day of the month it mostly goes, or its last when it goes then. */
export function rhythmOf(days: string[], pace: Pace, today: string): { repeat: Repeat; next: string } | null {
  const last = days.at(-1)!, half = addDays(last, Math.floor(pace.days / 2)), after = half < today ? addDays(today, -1) : half, rule: Repeat = { every: pace.every, interval: pace.interval };
  if (pace.every === 'week') { const on = most(days.map(weekday), (a, b) => a - b), first = addDays(last, on - weekday(last)), next = nextDay(rule, Math.abs(daysFrom(last, first)) > 3 ? addDays(first, first < last ? 7 : -7) : first, after); return next ? { repeat: rule, next } : null; }
  const ends = days.every((d) => addDays(d, 1).endsWith('-01')) && new Set(days.map((d) => d.slice(8))).size > 1, day = ends ? 31 : most(days.map((d) => Number(d.slice(8))), (a, b) => a - b);
  // (paid on the 1st, and on the 30th when that's a Sunday, it's still the 1st's. So it's counted from whichever month has that day nearest the last one)
  const near = [-1, 0, 1].map((k) => { const y = Number(last.slice(0, 4)), m = Number(last.slice(5, 7)) - 1 + k; return dayOfWall(Date.UTC(y, m, Math.min(day, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()))); }).sort((a, b) => Math.abs(daysFrom(a, last)) - Math.abs(daysFrom(b, last)))[0]!;
  const next = nextDay({ ...rule, day }, near, after); return next ? { repeat: Number(next.slice(8)) === day ? rule : { ...rule, day }, next } : null;
}
export interface Found { payee: string; amount: number; currency: string; repeat: Repeat; next: string; payments: string[] }
interface Group { currency: string; key: string; said: Set<string>; its: Paid[] }
/** Bills and subscriptions somebody hasn't written down: three or more payments to the same payee, evenly spaced, the last of them not long ago.
 *  A year apart, that takes more than two years to see; the rest are looked for in the last 400 days. */
export function regular(payments: Paid[], bills: Pick<Round, 'title' | 'data'>[], today: string): Found[] {
  const all = payments.filter((p) => p.amount < 0 && !p.pays && p.on <= today).sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : a.id < b.id ? -1 : 1), left = new Set(all), out: (Found & { year: number })[] = [], since = addDays(today, -400);
  // (it's written down if a bill sounds like it at near enough that amount; or at any amount, if it's to that very payee as often)
  const known = (p: Paid, pace: Pace) => bills.some(({ title, data: d }) => {
    if ((d.kind !== 'bill' && d.kind !== 'subscription') || d.currency !== p.currency || d.amount > 0) return false; const names = [title, d.payee ?? ''];
    return (Math.abs(d.amount - p.amount) * 4 <= Math.abs(p.amount) && names.some((n) => alike(p.payee, n))) || (d.repeat?.every === pace.every && (d.repeat.interval ?? 1) === pace.interval && names.some((n) => runsOn(payeeKey(p.payee), payeeKey(n))));
  });
  /** Looks among these for ones that come round, the latest amount first: all of them the same, or within a quarter of it. */
  const look = (its: Paid[], close: boolean) => {
    // (each amount's own put together first: someone's years of payments are thousands, and looking through them all for each is slow)
    const tried = new Set<number>(), same = new Map<number, Paid[]>(); if (!close) for (const x of its) { const at = same.get(x.amount); if (at) at.push(x); else same.set(x.amount, [x]); }
    for (const p of its.toReversed()) {
      if (!left.has(p) || tried.has(p.amount)) continue; tried.add(p.amount); const from = same.get(p.amount) ?? its, near = (x: Paid) => Math.abs(x.amount - p.amount) * 4 <= Math.abs(p.amount) && left.has(x), ends: string[] = [];
      // (what comes round has its last three days at some pace. Hardly any do, and it's quick to see, so that the rest are only gone through for those)
      for (let i = from.length; i-- && ends.length < 3;) { const x = from[i]!; if (ends[0] !== x.on && near(x)) ends.unshift(x.on); } if (!paceOf(ends)) continue;
      const those: Paid[] = []; for (const x of from) if (near(x) && those.at(-1)?.on !== x.on) those.push(x);
      const found = [those, those.filter((x) => x.on >= since)].map((set) => ({ set, at: paceOf(set.map((x) => x.on)) })).find(({ at }, i) => at && (at.pace.every === 'year') === !i); if (!found?.at) continue;
      // (a shop someone goes to each week isn't a bill, however near the same it comes to: only the same to the penny is, with hardly anything else paid there)
      const { pace, n } = found.at, run = found.set.slice(-n), last = run.at(-1)!; if ((pace.every === 'week' && pace.interval < 4 && (close || its.filter((x) => x.on >= run[0]!.on && x.on <= last.on).length > n * 1.25)) || daysFrom(last.on, today) > pace.days * 1.5) continue;
      const when = rhythmOf(run.map((x) => x.on), pace, today); if (!when) continue; for (const x of run) left.delete(x); if (known(last, pace)) continue;
      out.push({ payee: last.payee, amount: last.amount, currency: last.currency, ...when, payments: run.map((x) => x.id).reverse(), year: Math.abs(last.amount) * 365 / pace.days });
    }
  };
  // Those who are plainly one payee, less the numbers a bank puts after it, and only then those who sound it: "Acme Prime" is found before it's lost among everything else from Acme.
  for (const loose of [false, true]) {
    const groups: Group[] = [], by = new Map<string, Group>(), keyed = new Map<string, number>(), wordy = new Map<string, number>(); /* (the first with each key, and with each word: not looked through one by one, for each) */ const index = (m: Map<string, number>, k: string) => { if (!m.has(k)) m.set(k, groups.length); };
    for (const p of all) if (left.has(p)) {
      const named = `${p.currency} ${p.payee}`; let g = by.get(named);
      if (!g) {
        const raw = payeeKey(p.payee), key = raw.replace(/\d+/g, '') || raw, said = words(p.payee), at = [keyed.get(`${p.currency} ${key}`), ...(loose ? [...[...said].map((w) => wordy.get(`${p.currency} ${w}`)), ...(groups.length <= 1000 ? [groups.findIndex((x) => x.currency === p.currency && runsOn(x.key, key))] : [])] : [])].filter((n): n is number => n !== undefined && n >= 0);
        g = at.length ? groups[Math.min(...at)] : undefined; if (!g) { index(keyed, `${p.currency} ${key}`); for (const w of said) index(wordy, `${p.currency} ${w}`); groups.push(g = { currency: p.currency, key, said, its: [] }); } by.set(named, g);
      }
      g.its.push(p);
    }
    for (const { its } of groups) if (its.length > 2) { look(its, false); look(its, true); }
  }
  return out.sort((a, b) => b.year - a.year).slice(0, 20).sort((a, b) => a.next < b.next ? -1 : a.next > b.next ? 1 : a.payee < b.payee ? -1 : 1).map(({ year: _, ...f }) => f);
}
