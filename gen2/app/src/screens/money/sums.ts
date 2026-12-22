// The sums behind Money. Pure, in whole small units (pence), and each currency by itself: nothing here ever adds two together.
import type { AnswerOf, Item, ItemOf } from '@inflite/contract';
import { ago, addDays, dateName, dayAt, dayShort, daysFrom, listOf, money, monthName, unitsOf, weekday, LOCALE } from '../../parts/words.ts';

export type Cash = ItemOf<'money'>; export type Answer = AnswerOf<'money.get'>; export type Owed = NonNullable<Cash['data']['owed']>[number];
export interface Sum { currency: string; amount: number }
export const isCash = (i: Item): i is Cash => i.type === 'money';

/** One total for each currency, the biggest first. */
export function totals(all: Sum[]): Sum[] { const by = new Map<string, number>(); for (const x of all) by.set(x.currency, (by.get(x.currency) ?? 0) + x.amount); return [...by].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)); }
/** "£124.99 and $10". What's owed is said with its sign when `sign`. */
export const sumsSaid = (all: Sum[], none = 'Nothing', sign = false) => all.length ? listOf(all.map((x) => signed(x.amount, x.currency, sign))) : none;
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
/** What each pays, to the penny. What won't divide goes to the first, so put whoever pays the bill there. */
export function sharesOf(amount: number, who: string[]): { who: string; amount: number }[] { const all = [...new Set(who)], total = Math.abs(amount), each = Math.floor(total / all.length), over = total - each * all.length; return all.map((w, n) => ({ who: w, amount: each + (n < over ? 1 : 0) })); }
/** What's owed on a bill once `payer` has paid it: everyone else's share of it, on top of what was owed before. For money coming
 *  in, `payer` is whoever got it, and owes the others theirs. */
export function owedAfter(i: Cash, payer: string, on: string): Owed[] {
  const split = i.data.split ?? [], had = i.data.owed ?? []; if (!split.length) return had; const first = split.includes(payer) ? [payer, ...split] : split;
  return [...had, ...sharesOf(i.data.amount, first).filter((s) => s.who !== payer && s.amount > 0).map((s) => ({ ...(i.data.amount > 0 ? { who: payer, to: s.who } : { who: s.who, to: payer }), amount: s.amount, on }))].slice(-200);
}
type Repeat = NonNullable<Cash['data']['repeat']>;
/** The day a bill comes round to after `on`, or null when that was the last. A month that's too short for its day has it on its last. */
export function nextDue(r: Repeat, first: string, on: string): string | null {
  const n = Math.max(1, r.interval ?? 1), [y, m, d] = first.split('-').map(Number) as [number, number, number], monday = addDays(first, 1 - weekday(first)), days = r.on?.length ? [...new Set(r.on)].sort((a, b) => a - b) : [weekday(first)]; let seen = 0;
  const month = (k: number) => { const last = new Date(Date.UTC(y, m - 1 + k + 1, 0)); return new Date(Date.UTC(y, m - 1 + k, Math.min(r.day ?? d, last.getUTCDate()))).toISOString().slice(0, 10); };
  for (let k = 0; k < 5000; k++) {
    const all = r.every === 'day' ? [addDays(first, k * n)] : r.every === 'week' ? days.map((w) => addDays(monday, k * n * 7 + w - 1)) : [month(k * n * (r.every === 'year' ? 12 : 1))];
    for (const x of k ? all : [first, ...all.filter((x) => x > first)]) { if (r.until && x > r.until) return null; if (x > on) return x; if (r.count && ++seen >= r.count) return null; }
  }
  return null;
}
/** What marking a bill paid changes, the same as core has it (services/core/src/views/day.ts): one that comes round moves on to its
 *  next day, one that doesn't is done with, and either way what the others owe `payer` is put down. */
export function paidPatch(i: Cash, payer: string, on: string, now: number): { paid: string | null; due?: string; repeat?: Repeat; owed?: Owed[] } {
  const r = i.data.repeat, due = i.data.due ?? on, owed = i.data.split?.length ? { owed: owedAfter(i, payer, on) } : {}, next = r && !(r.count && r.count <= 1) ? nextDue({ ...r, count: undefined }, due, due) : null; if (!r || !next) return { paid: new Date(now).toISOString(), ...owed };
  // (moved on to a short month, a bill for the 31st still means the 31st)
  const month = r.every === 'month' || r.every === 'year'; return { due: next, paid: null, ...owed, ...(month || r.count ? { repeat: { ...r, ...(month ? { day: r.day ?? Number(due.slice(8)) } : {}), ...(r.count ? { count: r.count - 1 } : {}) } } : {}) };
}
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

/** The days a statement covers and has nothing for, said for each bill: the bill moves on past them. */
export const passedSaid = (passed: { title: string; days: string[] }[], today: string): string => passed.map(({ title, days }) => `Nothing was found for “${title}” ${days.length > 3 ? `on ${days.length} of its days` : `on ${listOf(days.map((d) => dateName(d, today)))}`}, so ${days.length === 1 ? 'that day is' : 'those days are'} passed over.`).join(' ');

/* ---- what's held ---- */
export interface Holding { key: string; name: string; units: number; symbol: string; currency: string; /** null: there's no price for it just now */ value: number | null; /** percent since the last close, when there's a live price */ day: number | null; at: string | null; item?: Cash; live: boolean; cost?: number }
/** What's invested: what has a live price first, joined to the item it can be changed by, then what's only written down. */
export function holdingsOf(m: Answer): Holding[] {
  const mine = m.kept.filter(isCash).filter((i) => i.data.kind === 'holding'), used = new Set<string>(), inv = m.investments;
  const live = (inv?.holdings ?? []).filter((h) => !h.id).map((h, n): Holding => { const item = mine.find((i) => i.source === 'gen1-markets' && i.data.symbol === h.symbol && !used.has(i.id)); if (item) used.add(item.id); return { key: item?.id ?? `${h.symbol}-${n}`, name: h.name, symbol: h.symbol, units: item?.data.units ?? h.units, currency: inv!.currency, value: h.value, day: h.change, at: inv!.priced, item, live: true, cost: item?.data.currency === inv!.currency ? item.data.cost : undefined }; });
  // (while prices are live, what Money's first generation keeps is all in them: one that isn't has been sold)
  const rest = mine.filter((i) => !used.has(i.id) && !(live.length && i.source === 'gen1-markets')).map((i): Holding => ({ key: i.id, name: i.title, symbol: i.data.symbol ?? '', units: i.data.units ?? 0, currency: i.data.currency, value: i.data.amount, day: null, at: i.allDay ? `${i.allDay}T12:00:00.000Z` : i.updated, item: i, live: false, cost: i.data.cost }));
  return [...live, ...rest].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
}
export const heldTotals = (all: Holding[]) => ({ sums: totals(all.flatMap((h) => h.value === null ? [] : [{ currency: h.currency, amount: h.value }])), unpriced: all.filter((h) => h.value === null).length });
/** How old a price or a balance is: "Priced at 14:20", "As of yesterday", "As of 3 December, 18 days ago" */
export function ageSaid(at: string | null, now: number, zone: string, word = 'As of'): string {
  if (!at) return 'No date on it'; const day = dayAt(zone, at), today = dayAt(zone, now), n = daysFrom(day, today); if (word === 'Priced' && n <= 0) return /^\d\d:/.test(ago(at, now, zone)) ? `Priced at ${ago(at, now, zone)}` : `Priced ${ago(at, now, zone).toLowerCase()}`;
  return `${word} ${dayShort(day, today)}${n > 6 ? `, ${n.toLocaleString(LOCALE)} days ago` : ''}`;
}
/** "Up £120 on what it cost", exact; null when it isn't said what it cost. */
export function gainSaid(h: Pick<Holding, 'value' | 'cost' | 'currency'>): string | null { if (h.value === null || h.cost === undefined) return null; const n = h.value - h.cost; return n ? `${n > 0 ? 'Up' : 'Down'} ${money(n, h.currency)} on what it cost` : 'Worth what it cost'; }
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
