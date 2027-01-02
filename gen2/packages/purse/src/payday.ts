// When they're paid. What they've said comes first; then what comes round by itself, if it's plainly their pay; and where there's doubt, it's asked and never used.
// A day it's paid on is worked out month by month (or every four weeks), and a pay belongs to one of those: up to two weeks early it's still that one.
import type { Facts, P } from './facts.ts';
import type { Cash, Income } from './types.ts';
import { firstOf, lastOf, monthAt, num, str, weekdayOf, workingBy, workingFrom } from './working.ts';
import { alike } from './payee.ts';
import { paceOf } from './rounds.ts';

export type Rule = Income['rule'];
/** Its days: `at(i)` is the i-th. Of a month's, `i` is the month; every four weeks, they're counted from one that it came on. */
export interface Days { rule: Rule; at(i: number): number; /** the one nearest a day */ near(day: number): number }
const EARLY = 14, CLOSE = 4;
/** How far off still fits. Four weeks are four weeks, but for a holiday: months of pay can look like them for a while, and aren't. */
const fits = (rule: Rule) => rule === 'four' ? 1 : CLOSE;
/** So many days after the last pay, with no other, nobody knows when they're paid any more. */
export const FORGET = 45;
/** `after`: a day that isn't a working one is paid on the next, and not the one before. */
export function daysOf(rule: Rule, anchor: number, zone: string, after = false): Days {
  const [nth, week = 0] = typeof rule === 'string' ? rule.split(' ').map(Number) : [], at = rule === 'four' ? (i: number) => anchor + 28 * i : (i: number) => {
    const end = lastOf(i), first = firstOf(i); return typeof rule === 'number' ? (after ? workingFrom : workingBy)(Math.min(first + rule - 1, end), zone) : workingBy(!week ? end : nth ? first + (week - weekdayOf(first) + 7) % 7 + 7 * (nth - 1) : end - (weekdayOf(end) - week + 7) % 7, zone); };
  return { rule, at, near: (day) => { const i = rule === 'four' ? Math.round((day - anchor) / 28) : monthAt(day); return rule === 'four' ? i : [i, i + 1, i - 1].sort((a, b) => Math.abs(at(a) - day) - Math.abs(at(b) - day))[0]!; } };
}
/** A pay, and which of its days it was for. */
export interface Came { p: P; slot: number }
/** Whether they're paid oftener than each four weeks: each week, each fortnight or twice a month. */
const isOften = (its: P[]) => { const l = its.slice(-7), gaps = l.slice(1).map((p, i) => p.day - l[i]!.day); return gaps.length > 1 && middle(gaps) < 25; };
/** Puts each to its day, in order. One that's for none of them (a bonus, expenses) is `more`. (Somebody who's paid in between isn't paid early: that one's for its own week) */
function placed(all: P[], days: Days): { came: Came[]; more: P[] } {
  const came: Came[] = [], more: P[] = [], early = isOften(all) ? CLOSE : EARLY;
  for (const p of all) {
    const had = came.at(-1); let slot = days.near(p.day); if (!had) { if (Math.abs(days.at(slot) - p.day) <= CLOSE) came.push({ p, slot }); else more.push(p); continue; }
    // (one came early, and here's another on the day itself: this is the pay, and that was something more)
    if (slot === had.slot && Math.abs(days.at(slot) - p.day) <= CLOSE && days.at(slot) - had.p.day > CLOSE) { more.push(had.p); came[came.length - 1] = { p, slot }; continue; }
    slot = Math.max(slot, had.slot + 1); const on = days.at(slot); if (on - p.day > early || (on - p.day > CLOSE && (p.day - had.p.day) * 2 < on - had.p.day)) more.push(p); else came.push({ p, slot });
  }
  return { came, more };
}
/** What one payee has paid in, a day at a time, less anything far smaller than the rest (expenses, say). */
interface From { key: string; its: P[]; usual: number; /** the smaller ones */ small: P[] }
const middle = (all: number[]) => { const s = [...all].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2]! : Math.round((s[n / 2 - 1]! + s[n / 2]!) / 2); };
function from(key: string, all: P[]): From { const days: P[] = []; for (const p of all) { const had = days.at(-1); if (had?.day === p.day) { if (p.amount > had.amount) days[days.length - 1] = p; } else days.push(p); } const top = Math.max(...days.slice(-6).map((p) => p.amount)), main = days.filter((p) => p.amount * 4 >= top), usual = middle(main.slice(-6).map((p) => p.amount)), its = main.filter((p) => p.amount * 2 >= usual), had = new Set(its); return { key, its, usual, small: days.filter((p) => !had.has(p)) }; }
/** Which way it comes round: whichever has the most of the last six within four days, then the most on the very day, then the one that's next latest, as that makes the least of what's left. `said`: a day they've told us of. */
function ruleOf({ its, small }: Pick<From, 'its' | 'small'>, zone: string, which: 'month' | 'four' | null, said?: number): { days: Days; came: Came[]; more: P[] } | null {
  const six = its.slice(-6), last = six.at(-1); if (!last) return null; const all = [...six.map((p) => p.day), ...(said === undefined ? [] : [said])], rules: [rule: Rule, anchor: number, after?: true][] = [];
  if (which !== 'four') { const on = new Set(all.flatMap((d) => { const m = Number(str(d).slice(8)); return [m, ...(d === lastOf(monthAt(d)) ? [31] : [])]; })); for (const d of [31, ...on]) rules.push([d >= 31 ? 'last' : d, 0]); for (const d of on) if (d < 31) rules.push([d, 0, true]); for (const w of new Set(all.map(weekdayOf))) for (const k of ['last', 1, 2, 3, 4] as const) rules.push([`${k} ${w}`, 0]); } if (which !== 'month') for (const d of new Set(all)) rules.push(['four', d]);
  let best: { days: Days; came: Came[]; more: P[]; score: number[] } | null = null;
  for (const [rule, anchor, after] of rules) {
    const days = daysOf(rule, anchor, zone, after), /* (the ways that are less usual are only taken where they fit better) */ plain = !after && !String(rule).includes(' '), { came, more } = placed(six, days), off = came.map((c) => Math.abs(days.at(c.slot) - c.p.day)), told = said === undefined ? 0 : Number(days.at(days.near(said)) === said), next = came.length ? came.at(-1)!.slot + 1 : 0, exact = off.filter((n) => !n).length; if (!plain && exact * 5 < six.length * 4) continue;
    const score = [/* (whichever day they've said is next, it has to be one the last pay could have come on too) */ Number(came.at(-1)?.p === last), told, off.filter((n) => n <= fits(rule)).length, exact, Number(plain), came.length ? days.at(next) : 0, came.length ? days.at(next + 1) : 0, Number(rule === 'last')]; if (!best || firstMore(score, best.score)) best = { days, came, more, score };
  }
  if (!best) return null; const { days } = best, put = placed(its, days), { came } = put, slots = new Set(came.map((c) => c.slot));
  // (far less than usual, but on the very day and with nothing else there, is still that pay: they were ill, say)
  for (const p of small) { const slot = days.near(p.day); if (Math.abs(days.at(slot) - p.day) < 2 && came.length && slot > came[0]!.slot && !slots.has(slot)) { slots.add(slot); came.push({ p, slot }); } } came.sort((a, b) => a.slot - b.slot); return { days, ...put };
}
const firstMore = (a: number[], b: number[]) => { for (const [i, n] of a.entries()) if (n !== b[i]) return n > b[i]!; return false; };

export interface Pays { /** what the page is told */ income: Income; days: Days; came: Came[]; /** the day they've said is next, where that's still to come */ said?: number; /** and nobody's paid them since they said it */ told?: true; /** when it came since, on an account that's read further than what's counted */ since?: number }
export interface Payday {
  /** theirs, for certain: one, or two they've said are */ pays: Pays[]; /** what might be, to ask about */ found: Income[]; /** they've said something of it, and aren't asked again */ said: boolean; /** it can't be known: they're paid each week, or unevenly */ uneven: boolean;
}
/** Money in that isn't for anything they've bought, and hasn't only moved: what pay is looked for among. */
export function paydayOf(f: Facts, currency: string, bills: Cash[]): Payday {
  const mine = (p: P) => p.amount > 0 && p.x.space === 'me', own = f.all.filter(mine), said = new Map<string, { is: string; next?: string; at: number; p: P }>();
  for (const p of [...own, ...f.later.filter(mine)]) { const s = p.x.data.payday, at = s ? Date.parse(s.at) : 0; if (s && !(at < (said.get(p.key)?.at ?? -1))) said.set(p.key, { ...s, at, p }); }
  const newest = [...said.values()].sort((a, b) => b.at - a.at), closed = newest.find((s) => s.is !== 'no')?.is === 'varies', theirs = closed ? [] : [...said].filter(([, s]) => s.is === 'month' || s.is === 'four').sort((a, b) => b[1].at - a[1].at), none: Payday = { pays: [], found: [], said: said.size > 0, uneven: false };
  const by = new Map<string, P[]>(); for (const p of own) { if (f.isMoved(p) && !said.has(p.key)) continue; const had = by.get(p.key); if (had) had.push(p); else by.set(p.key, [p]); }
  const told = theirs.filter(([, s]) => s.p.currency === theirs[0]![1].p.currency).slice(0, 2).flatMap(([key, s]): Pays[] => { const x = from(key, (by.get(key) ?? []).filter((p) => p.currency === s.p.currency)), { its } = x, next = s.next ? num(s.next) : undefined; if (!its.length) return []; const r = ruleOf(x, f.zone, s.is as 'month' | 'four', next); return r?.came.length ? [asPays(f, r, its, 'told', next, s.p)] : []; });
  if (told.length || closed || theirs.length) return { ...none, pays: told };
  // ---- found by itself: three times at least, the last not long ago, at much the same, and nothing else like it
  const lodger = bills.filter((b) => b.data.amount > 0), isBill = (p: P) => !!p.pays || lodger.some((b) => b.data.currency === p.currency && (alike(p.payee, b.title) || (!!b.data.payee && alike(p.payee, b.data.payee)))), may = [...by].map(([key, all]) => from(key, all.filter((p) => p.currency === currency && !isBill(p)))).filter((x) => x.its.length && Number.isFinite(x.usual) && said.get(x.key)?.is !== 'no' && !/\b(savings?|saver|isa|pots?)\b/i.test(x.its.at(-1)!.payee));
  const round = may.flatMap((x) => { const r = ruleOf(x, f.zone, null); return r && comes(f, r, x) ? [{ x, r, sum: total(x.its, r.came.slice(-6)[0]!.p.day) }] : []; }), lately = may.filter((x) => f.end - x.its.at(-1)!.day <= 100).sort((a, b) => b.usual * b.its.length - a.usual * a.its.length), found = round.map(({ x, r }) => asPays(f, r, x.its, 'found')), best = round.map((_, i) => i).sort((a, b) => round[b]!.sum - round[a]!.sum)[0];
  const asked = { ...none, found: [...found].sort((a, b) => b.income.amount - a.income.amount).map((p) => p.income), uneven: !found.length && ((lately[0]?.its.filter((p) => f.end - p.day <= 100).length ?? 0) > 2 || lately.length > 5) }; if (best === undefined) return asked;
  const { r, sum, x } = round[best]!, start = r.came.slice(-6)[0]!.p.day, came = own.filter((p) => p.day >= start && p.currency === currency && !f.isMoved(p)).reduce((n, p) => n + p.amount, 0);
  // (two jobs, or somebody else's pay in the same account: which is theirs is only theirs to say)
  const others = may.filter((o) => o !== x && total(o.its, start) * 4 >= sum && (round.some((y) => y.x === o) || !!paceOf(o.its.slice(-6).map((p) => p.on)))); return sum * 2 >= came && !others.length ? { ...none, pays: [found[best]!] } : asked;
}
const total = (its: P[], since: number) => its.reduce((n, p) => p.day >= since ? n + p.amount : n, 0);
/** Whether it comes round well enough to be called pay with nobody having said so. */
function comes(f: Facts, { days, came, more }: { days: Days; came: Came[]; more: P[] }, x: From): boolean {
  const three = came.slice(-3); if (isOften(x.its) || three.length < 3 || three.some((c, i) => i > 0 && c.slot !== three[i - 1]!.slot + 1)) return false; const off = three.map((c) => days.at(c.slot) - c.p.day);
  // (one of the three may have come up to two weeks early: paid before Christmas, say)
  if (days.rule === 'four' && off.filter((n) => !n).length < 2) return false; return off.every((n) => n >= -CLOSE && n <= EARLY) && off.filter((n) => n > CLOSE).length < 2 && off[0]! <= CLOSE && f.end - three[2]!.p.day <= FORGET - (days.rule === 'four' ? 3 : 0) && three.every((c) => c.p.amount * 2 >= x.usual) && more.filter((p) => p.day >= three[0]!.p.day).length < 2;
}
/** The day after the last that it's for, as far on as it has to be to be after it. */
export const nextOf = (p: Pays, after = 0): { slot: number; on: number } => {
  let slot = p.came.at(-1)!.slot + 1; const last = p.came.at(-1)!.p.day;
  // (they've said so since that one came, so it's the very next whatever its days look like)
  if (p.told && p.said !== undefined) { const on = { slot: p.days.near(p.said), on: p.said }; if (on.on > after) return on; slot = Math.max(slot, on.slot + 1); }
  for (;;) { const at = p.days.at(slot), on = p.said !== undefined && Math.abs(at - p.said) <= EARLY ? p.said : at; if (on > last && on > after) return { slot, on }; slot++; } };
function asPays(f: Facts, r: { days: Days; came: Came[] }, its: P[], by: Income['by'], next?: number, of?: P): Pays {
  const last = r.came.at(-1)!.p, p: Pays = { income: null!, days: r.days, came: r.came, ...(next !== undefined && next > last.day ? { said: next, ...(of === its.at(-1) || of === last ? { told: true as const } : {}) } : {}) }, three = r.came.slice(-3).map((c) => c.p.amount);
  p.income = { key: last.key, title: last.title, amount: Math.min(...three), last: last.on, next: '', then: '', rule: r.days.rule, by, item: last.id };
  const first = nextOf(p).on, since = f.later.findLast((x) => x.key === last.key && x.currency === last.currency && x.x.space === 'me' && x.amount * 2 >= p.income.amount && x.day >= first - EARLY); if (since) p.since = since.day; const on = comingOf(p).on; Object.assign(p.income, { next: str(on), then: str(comingOf(p, on).on) }); return p;
}
/** The next that hasn't come at all, on any of their accounts: what's counted may stop short of one that has. */
export const comingOf = (p: Pays, after = 0): { slot: number; on: number } => { let on = nextOf(p, after); while (p.since !== undefined && on.on <= p.since + EARLY) on = nextOf(p, on.on); return on; };
/** Every payday to come from this day on, until another. */
export function paydaysOf(pays: Pays[], from: number, until: number): number[] { const all = new Set<number>(); for (const p of pays) for (let on = comingOf(p, from - 1).on; on <= until; on = comingOf(p, on).on) all.add(on); return [...all].sort((a, b) => a - b); }
