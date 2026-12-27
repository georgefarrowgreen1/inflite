// The sums behind Money. Pure, in whole small units (pence), and each currency by itself: nothing here ever adds two together.
import type { AnswerOf, Item, ItemOf } from '@inflite/contract';
import { ago, addDays, dateName, dayAt, dayShort, daysFrom, listOf, money, monthName, unitsOf, weekday, LOCALE } from '../../parts/words.ts';

export type Cash = ItemOf<'money'>; export type Answer = AnswerOf<'money.get'>; export type Owed = NonNullable<Cash['data']['owed']>[number];
export interface Sum { currency: string; amount: number }
/** What each of Money's own screens is given: what's in Money, and what comes after its name in the address (an item's id, or nothing). */
export interface MoneyScreen { m: Answer; rest: string }
export const isCash = (i: Item): i is Cash => i.type === 'money';

/** One total for each currency, the biggest first. */
export function totals(all: Sum[]): Sum[] { const by = new Map<string, number>(); for (const x of all) by.set(x.currency, (by.get(x.currency) ?? 0) + x.amount); return [...by].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)); }
/** "£124.99 and $10". What's owed is said with its sign when `sign`. */
export const sumsSaid = (all: Sum[], none = 'Nothing', sign = false) => all.length ? listOf(all.map((x) => signed(x.amount, x.currency, sign))) : none;
/** What a line says under its name: when, and whose it is. */
export const under = (...all: (string | false | null | undefined)[]) => all.filter(Boolean).join('. ');
/** An amount that may be below nothing: "£40", "−£40". */
export const signed = (minor: number, currency: string, sign = true) => `${sign && minor < 0 ? '−' : ''}${money(minor, currency)}`;

/* ---- what a subscription really costs ---- */
const YEARLY = { day: 365.25, week: 365.25 / 7, month: 12, year: 1 };
/** Over a year and a month, in small units. `about` when the calendar means it isn't the same every time. Null: it doesn't say how often. */
export function costOf(i: Cash): { year: number; month: number; about: boolean } | null {
  const r = i.data.repeat; if (!r) return null; const times = YEARLY[r.every] * (r.every === 'week' ? Math.max(1, new Set(r.on ?? []).size) : 1) / (r.interval ?? 1), year = Math.round(Math.abs(i.data.amount) * times);
  return { year, month: Math.round(year / 12), about: r.every === 'day' || r.every === 'week' || year % 12 !== 0 };
}
/** All of them together, each currency by itself. `unsaid` don't say how often they're taken, so aren't in it. */
export function costAll(all: Cash[]): { month: Sum[]; year: Sum[]; about: boolean; unsaid: number } {
  const out = all.filter((i) => i.data.amount < 0).map((i) => ({ i, c: costOf(i) })), known = out.flatMap(({ i, c }) => c ? [{ currency: i.data.currency, ...c }] : []), year = totals(known.map((c) => ({ currency: c.currency, amount: c.year })));
  // (a month is a twelfth of the year they add up to, so the two always agree)
  return { year, month: year.map((y) => ({ ...y, amount: Math.round(y.amount / 12) })), about: known.some((c) => c.about) || year.some((y) => y.amount % 12 !== 0), unsaid: out.length - known.length };
}

/* ---- a bill between people ---- */
export { nextDue, owedAfter, paidPatch, sharesOf } from './shares.ts';
export interface Between { who: string; currency: string; /** above nothing: they owe you */ amount: number; /** the bills it's from */ bills: { bill: Cash; amount: number }[] }
/** Where `account` stands with each person, in each currency. */
export function between(all: Cash[], account: string): Between[] {
  const by = new Map<string, Between>();
  for (const bill of all) for (const o of bill.data.owed ?? []) {
    if (o.who === o.to || o.who !== account && o.to !== account) continue; const who = o.who === account ? o.to : o.who, key = `${who} ${bill.data.currency}`, n = o.to === account ? o.amount : -o.amount, had = by.get(key) ?? { who, currency: bill.data.currency, amount: 0, bills: [] };
    had.amount += n; const same = had.bills.find((b) => b.bill.id === bill.id); if (same) same.amount += n; else had.bills.push({ bill, amount: n }); by.set(key, had);
  }
  return [...by.values()].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}
/** What's left owed on a bill once these two are settled. */
export const settledUp = (i: Cash, a: string, b: string): Owed[] => (i.data.owed ?? []).filter((o) => !(o.who === a && o.to === b || o.who === b && o.to === a));

/* ---- what's due ---- */
/** Still to be paid as this device knows it: one paid here a moment ago is gone, though core hasn't heard yet. */
export function dueNow(m: Pick<Answer, 'due' | 'pay'>): Cash[] {
  return m.due.filter(isCash).filter((i) => { const next = (m.pay[i.id]?.body as { data?: { due?: string | null } } | undefined)?.data?.due; return !i.data.paid && !(next && i.data.due && i.data.due >= next); });
}
/** Every bill someone owes a part of, whichever list it's in. */
export const shared = (m: Answer): Cash[] => [...new Map([...m.owing, ...m.due, ...m.subscriptions].filter(isCash).map((i) => [i.id, i])).values()].filter((i) => i.data.owed?.length);
/** What goes out by a day, each currency by itself: bills, and what's taken by itself. */
export const outBy = (all: Cash[], day: string) => totals(all.filter((i) => i.data.amount < 0 && !!i.data.due && i.data.due <= day).map((i) => ({ currency: i.data.currency, amount: -i.data.amount })));

/** Which of what's in a statement is new: "2 are new. One is here already and won’t be added again." */
export const newSaid = (fresh: number, had: number): string => { const are = (n: number) => n === 1 ? 'One is' : `${n.toLocaleString(LOCALE)} are`; return had ? `${are(fresh)} new. ${are(had)} here already and won’t be added again.` : fresh === 1 ? 'It isn’t here yet.' : 'None of them are here yet.'; };
/** The days a statement covers and has nothing for, said for each bill: the bill moves on past them. */
export const passedSaid = (passed: { title: string; days: string[] }[], today: string): string => passed.map(({ title, days }) => `Nothing was found for “${title}” ${days.length > 3 ? `on ${days.length} of its days` : `on ${listOf(days.map((d) => dateName(d, today)))}`}, so ${days.length === 1 ? 'that day is' : 'those days are'} passed over.`).join(' ');

/* ---- what's held ---- */
export interface Holding {
  key: string; name: string; units: number; symbol: string; currency: string; /** null: there's no price for it just now */ value: number | null; /** per cent, today; null when that isn't known */ day: number | null; at: string | null; item?: Cash; /** it's worth what its price says, and not what someone wrote down */ live: boolean; cost?: number;
  /** each, in `quoted`, in its main unit */ price: number | null; quoted: string | null; session: 'open' | 'shut' | 'delayed' | null; /** the last price there was, as they aren't answering */ stale: boolean; /** what it has paid them since they bought it */ back: number | null; /** its closes over the last month */ line?: number[]; /** written down here, and core hasn't been heard from since */ fresh?: boolean;
}
const theirs = { price: null, quoted: null, session: null, stale: false, back: null } as const;
/** All sold: kept for what it made and what it paid while it was theirs. */
export const isSold = (i: Cash) => i.data.kind === 'holding' && i.data.units === 0 && !!(i.data.trades?.length || i.data.symbol);
export const soldOf = (m: Pick<Answer, 'kept'>) => m.kept.filter(isCash).filter(isSold);
/** What's invested: what core has worked out, each joined to its item, and with this device's own changes since; then what core hasn't heard of yet.
 *  One the first InFlite prices is as it says there, however many the item says, until there's no connection (`away`) to ask it by. */
export function holdingsOf(m: Pick<Answer, 'kept' | 'investments'>, away = false): Holding[] {
  const held = m.kept.filter(isCash).filter((i) => i.data.kind === 'holding'), used = new Set<string>(), inv = m.investments, by = new Map(held.map((i) => [i.id, i])), told = inv?.holdings ?? [], named = new Set(told.flatMap((h) => h.id ? [h.id] : []));
  const live = told.flatMap((h, n): Holding[] => {
    // (one with an item that isn't here now has been taken away, or is only followed, since this was worked out)
    const item = h.id ? by.get(h.id) : held.find((i) => i.source === 'gen1-markets' && i.data.symbol === h.symbol && !used.has(i.id) && !named.has(i.id)); if (h.id && !item) return []; if (item) used.add(item.id); if (item && isSold(item) && (h.id || away)) return [];
    const units = item && (h.id || away) ? item.data.units ?? h.units : h.units, value = h.value !== null && h.price !== null && h.units && units !== h.units ? Math.round(h.value / h.units * units) : h.price === null && h.value !== null && item && item.data.currency === inv!.currency && !item.data.symbol ? item.data.amount : h.value;
    return [{ key: item?.id ?? `${h.symbol}-${n}`, name: h.id ? item!.title : h.name, symbol: item?.data.symbol ?? h.symbol, units, currency: inv!.currency, value, day: h.change, at: h.at ?? (h.id ? null : inv!.priced), item, live: !h.id || h.price !== null || h.value === null, cost: item?.data.currency === inv!.currency ? item.data.cost : undefined, price: h.price, quoted: h.quoted, session: h.session, stale: h.stale, back: h.back, ...(h.line ? { line: h.line } : {}) }];
  });
  // (while the first InFlite's prices are here, what it keeps is all in them: one that isn't has been sold. One added here that it hasn't been told of yet has no ref)
  const older = told.some((h) => !h.id), rest = held.filter((i) => !used.has(i.id) && !isSold(i) && !(older && i.source === 'gen1-markets' && (i.ref || live.some((l) => l.symbol === i.data.symbol)))).map((i): Holding => ({ ...theirs, key: i.id, name: i.title, symbol: i.data.symbol ?? '', units: i.data.units ?? 0, currency: i.data.currency, value: i.data.symbol ? null : i.data.amount, day: null, at: i.data.symbol ? null : i.allDay ? `${i.allDay}T12:00:00.000Z` : i.updated, item: i, live: !!i.data.symbol, cost: i.data.cost, fresh: true }));
  return [...live, ...rest].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
}
/** What's followed and not owned, with one core hasn't heard of yet. */
export function watchingOf(m: Pick<Answer, 'kept' | 'watching'>): Holding[] {
  const mine = m.kept.filter(isCash).filter((i) => i.data.kind === 'watch' && i.data.symbol), by = new Map(m.kept.filter(isCash).map((i) => [i.id, i])), seen = new Set(m.watching.flatMap((h) => h.id ? [h.id] : [])), base = { units: 0, currency: 'GBP', value: null, live: true };
  return [...m.watching.flatMap((h): Holding[] => { const item = h.id ? by.get(h.id) : undefined; return h.id && item?.data.kind !== 'watch' ? [] : [{ ...base, key: h.id ?? h.symbol, name: item?.title ?? h.name, symbol: h.symbol, day: h.change, at: h.at, item, price: h.price, quoted: h.quoted, session: h.session, stale: h.stale, back: null }]; }),
    ...mine.filter((i) => !seen.has(i.id)).map((i): Holding => ({ ...theirs, ...base, key: i.id, name: i.title, symbol: i.data.symbol!, day: null, at: null, item: i, fresh: true }))];
}
export const heldTotals = (all: Holding[]) => ({ sums: totals(all.flatMap((h) => h.value === null ? [] : [{ currency: h.currency, amount: h.value }])), unpriced: all.filter((h) => h.value === null).length });
/** How old a price or a balance is: "Priced at 14:20", "As of yesterday", "As of 3 December, 18 days ago" */
export function ageSaid(at: string | null, now: number, zone: string, word = 'As of'): string {
  if (!at) return 'No date on it'; const day = dayAt(zone, at), today = dayAt(zone, now), n = daysFrom(day, today); if (word === 'Priced' && n <= 0) return /^\d\d:/.test(ago(at, now, zone)) ? `Priced at ${ago(at, now, zone)}` : `Priced ${ago(at, now, zone).toLowerCase()}`;
  return `${word} ${dayShort(day, today)}${n > 6 ? `, ${n.toLocaleString(LOCALE)} days ago` : ''}`;
}
export const unitsSaid = (n: number) => `${n.toLocaleString(LOCALE, { maximumFractionDigits: 8 })} ${n === 1 ? 'unit' : 'units'}`;

/* ---- by month ---- */
export interface Month { month: string; in: number; out: number }
/** The currencies there have been payments in, the busiest first. */
export const currenciesOf = (m: Pick<Answer, 'months'>) => [...new Set(m.months.map((x) => x.currency))].sort((a, b) => count(m, b) - count(m, a));
const count = (m: Pick<Answer, 'months'>, c: string) => m.months.filter((x) => x.currency === c).length;
/** Every month from the first there's anything in (four at least) to this one, in one currency: a month with nothing is a month with nothing. */
export function monthsOf(m: Pick<Answer, 'months'>, currency: string, today: string): Month[] {
  const all = m.months.filter((x) => x.currency === currency), here = today.slice(0, 7), back = (n: number) => { let d = `${here}-01`; for (let i = 0; i < n; i++) d = `${addDays(d, -1).slice(0, 7)}-01`; return d.slice(0, 7); }, first = all.map((x) => x.month).sort()[0];
  return Array.from({ length: 12 }, (_, i) => back(11 - i)).filter((k, i) => i >= 8 || (first !== undefined && k >= first)).map((month) => { const x = all.find((y) => y.month === month); return { month, in: x?.in ?? 0, out: x?.out ?? 0 }; });
}
/** "In £2,450, out £1,075.70, so £1,374.30 more came in than went out" */
export function monthSaid(x: Month, currency: string): string { const n = x.in - x.out; return !x.in && !x.out ? 'Nothing in or out' : `${money(x.in, currency)} in, ${money(x.out, currency)} out${n && x.in && x.out ? `: ${money(n, currency)} ${n > 0 ? 'more came in' : 'more went out'}` : ''}`; }
export const monthShort = (month: string, today: string) => month === today.slice(0, 7) ? 'This month' : `${monthName(`${month}-01`)}${month.slice(0, 4) === today.slice(0, 4) ? '' : ` ${month.slice(0, 4)}`}`;
export const axis = (minor: number, currency: string) => { const v = minor / unitsOf(currency), short = v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : String(Math.round(v)); return money(0, currency).replace('0', short); };
