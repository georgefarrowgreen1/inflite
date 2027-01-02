// What's known, before anything's said of it: each payment once, which accounts there are and how far each has been read, and what only moved between them.
import { alike } from './payee.ts';
import { keyOf, payeeIn, sortOf } from './sorts.ts';
import type { By, Cash, PurseIn, Rules } from './types.ts';
import { num } from './working.ts';

/** A payment as the sums use it: `day` in whole days, and everything from both places where it's been written down and read as well. */
export interface P { id: string; on: string; day: number; amount: number; currency: string; title: string; payee: string; key: string; /** which of their accounts, if it's from a statement */ account: string | null; own: boolean; pays?: { bill: string; on: string }; twice?: string; x: Cash; sort?: { id: string; by: By; label: string } | null }
export interface Account { key: string; name: string; first: number; /** how far it's been read */ to: number; days: number[]; live: boolean; /** what's in it, and when that was true */ has?: { amount: number; on: number; currency: string }; newest: number; pays: P[] }
/** More than this many days behind, and nothing's said of today. */
export const FRESH = 3;
export interface Facts {
  today: number; zone: string; me: string; /** in order of day, each once, and none after `end` */ all: P[]; accounts: Account[]; live: Account[]; seen: number; behind: number; /** the last day that's counted */ end: number; /** by hand and not since read, whether counted or not */ hand: P[]; /** here already, and left out: after the last day that's counted, as another account isn't read that far */ later: P[];
  sortOf(p: P): P['sort']; /** it only went between their own accounts */ isMoved(p: P): boolean; /** they've said what it was, or what everything to that payee is, though it may be none of the sorts there are */ isSaid(p: P): boolean; rules: Rules; /** the other side of it, in another of their accounts */ pair: Map<P, P>; /** one by its id, of those that are counted */ one(id: string): P | undefined;
}
const byDay = (a: P, b: P) => a.day - b.day || (a.id < b.id ? -1 : 1), accountKey = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-');
/** Pairs of the same money within three days of each other, looked for by the day so that a great many at one price are still quick. */
function near(as: P[], bs: P[], sum: (p: P) => number, ok: (a: P, b: P) => boolean): { a: P; b: P }[] {
  const at = new Map<number, P[]>(), sums = new Set<number>(), pairs: { a: P; b: P }[] = [], key = (n: number, day: number) => n * 1e5 + day; for (const b of bs) { const n = sum(b), k = key(n, b.day), had = at.get(k); sums.add(n); if (had) had.push(b); else at.set(k, [b]); }
  for (const a of as) { const n = sum(a); if (sums.has(n)) for (let i = -3; i < 4; i++) for (const b of at.get(key(n, a.day + i)) ?? []) if (a.currency === b.currency && ok(a, b)) pairs.push({ a, b }); } return pairs;
}
/** Joins two lists, the nearest in days first, each of them once. */
function joined(pairs: { a: P; b: P }[]): [P, P][] { const used = new Set<P>(), out: [P, P][] = []; for (const { a, b } of pairs.sort((x, y) => Math.abs(x.a.day - x.b.day) - Math.abs(y.a.day - y.b.day) || byDay(x.a, y.a) || byDay(x.b, y.b))) if (!used.has(a) && !used.has(b)) { used.add(a); used.add(b); out.push([a, b]); } return out; }

export function factsOf(o: PurseIn, rules: Rules): Facts {
  const today = num(o.today), names = new Map<string, string>(), called = (s = '') => { let k = names.get(s); if (k === undefined) names.set(s, k = accountKey(s)); return k; }, read: P[] = [], hand: P[] = [], balances: Cash[] = [];
  for (const x of o.items) {
    if (x.deleted) continue; const d = x.data; if (d.kind === 'account') { balances.push(x); continue; } if ((d.kind !== 'payment' && d.kind !== 'income') || !x.allDay || !d.amount) continue; const day = num(x.allDay); if (!(day <= today)) continue;
    const payee = payeeIn(x), own = x.space === 'me' || x.owner === o.me, by = x.source === 'statement'; (by ? read : hand).push({ id: x.id, on: x.allDay, day, amount: d.amount, currency: d.currency, title: x.title, payee, key: keyOf(payee), account: by && own ? called(d.account) : null, own, ...(d.pays ? { pays: d.pays } : {}), x });
  }
  read.sort(byDay); hand.sort(byDay);
  // ---- the accounts, by what their statements call them
  const by = new Map<string, Account>(); for (const p of read) if (p.account !== null) { let a = by.get(p.account); if (!a) by.set(p.account, a = { key: p.account, name: p.x.data.account ?? '', first: p.day, to: p.day, days: [], live: false, newest: p.day, pays: [] }); a.pays.push(p); a.newest = a.to = p.day; if (a.days.at(-1) !== p.day) a.days.push(p.day); }
  for (const x of balances) { const a = by.get(accountKey(x.title)) ?? by.get(accountKey(x.data.account ?? '')); if (!a || !x.allDay || !(x.space === 'me' || x.owner === o.me)) continue; const on = Math.min(today, num(x.allDay)); if (!a.has || on > a.has.on) a.has = { amount: x.data.amount, on, currency: x.data.currency }; a.to = Math.max(a.to, on); }
  const accounts = [...by.values()]; for (const a of accounts) a.live = a.pays.length > 4 && a.pays[a.pays.length - 5]!.day > today - 62;
  // (nothing's been read for two months, and nothing written down since: it's as it was then, and not a month with nothing in it)
  const last = Math.max(...accounts.map((a) => a.newest)); if (accounts.length && !accounts.some((a) => a.live) && !hand.some((p) => p.day > last)) for (const a of accounts) a.live = a.newest > last - 62; const live = accounts.filter((a) => a.live);
  const seen = live.reduce((n, a) => Math.min(n, a.to), today), behind = today - seen, end = behind > FRESH ? seen : today;
  // ---- written down, and then read as well: the statement's is the one that's counted, with what was said of the other
  const left = new Set(hand); if (hand.length && read.length) {
    const pairs = near(hand, read, (p) => p.amount, (a, b) => a.key === b.key || alike(a.payee, b.payee));
    for (const [a, b] of joined(pairs)) { left.delete(a); b.twice = a.id; b.pays ??= a.pays; const { sort, category } = a.x.data; if ((sort && !b.x.data.sort) || (category && !b.x.data.category)) b.x = { ...b.x, data: { ...b.x.data, ...(sort && !b.x.data.sort ? { sort } : {}), ...(category && !b.x.data.category ? { category } : {}) } }; }
  }
  const single = hand.filter((p) => left.has(p)), both = [...read, ...single].sort(byDay), all = both.filter((p) => p.day <= end), later = both.slice(all.length);
  // ---- the same money out of one of their accounts and into another
  const pair = new Map<P, P>(); if (accounts.length > 1) { const mine = all.filter((p) => p.account !== null), pairs = near(mine.filter((p) => p.amount < 0), mine.filter((p) => p.amount > 0), (p) => Math.abs(p.amount), (a, b) => a.account !== b.account); for (const [a, b] of joined(pairs)) { pair.set(a, b); pair.set(b, a); } }
  const said = (p: P) => !!p.x.data.sort || rules.said.has(p.key); let ids: Map<string, P> | undefined; const sorted = (p: P) => p.sort === undefined ? p.sort = sortOf(p.x, rules) : p.sort;
  return { today, zone: o.zone, me: o.me, all, accounts, live, seen, behind, end, hand: single, later, rules, pair, one: (id) => (ids ??= new Map(all.map((p) => [p.id, p]))).get(id), sortOf: sorted, isSaid: said, isMoved: (p) => sorted(p)?.id === 'moved' || (pair.has(p) && !said(p)) };
}
/** The one most of their payments are in, of the last six months if there are any: never this month's alone, which a holiday would turn. */
export function currencyOf(f: Pick<Facts, 'all' | 'today'>, bills: Cash[]): string {
  const most = (all: string[]) => { const n = new Map<string, number>(); for (const c of all) n.set(c, (n.get(c) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0]; }, since = f.today - 183;
  // (their bills say so as well: one lunch written down abroad isn't what all the rest is in)
  const owed = bills.map((b) => b.data.currency), lately = f.all.filter((p) => p.day > since).map((p) => p.currency); return most([...(lately.length ? lately : f.all.map((p) => p.currency)), ...owed]) ?? 'GBP';
}
/** What came in and went out by month and currency, as `money.get` counts them: nothing left out or joined. It's how the page knows that everything's on this device. */
export function monthsIn(items: Cash[]): Map<string, { in: number; out: number }> {
  const out = new Map<string, { in: number; out: number }>(); for (const x of items) { const d = x.data; if (x.deleted || !x.allDay || (d.kind !== 'payment' && d.kind !== 'income')) continue; const k = `${x.allDay.slice(0, 7)} ${d.currency}`; let m = out.get(k); if (!m) out.set(k, m = { in: 0, out: 0 }); if (d.amount > 0) m.in += d.amount; else m.out -= d.amount; } return out;
}
