// Everything Money says of this month or this pay, worked out in one go from what's on the device. What can't be known is left out: a day's figure and a verdict are only there with payments seen to within three days, everything that's due taken off, and a payday that's known.
import { asideOf, aheadOf, byFor, LOOK, puttingBy, upOf, type Putting } from './ahead.ts';
import { billsOf, comesIn, dueOf, roundOf, type Bill } from './due.ts';
import { currencyOf, factsOf, FRESH, type Account, type Facts, type P } from './facts.ts';
import { comingOf, paydayOf, type Payday } from './payday.ts';
import type { Found } from './rounds.ts';
import { keyOf, rulesOf } from './sorts.ts';
import { nameOf, slice, spansOf, wholeOf, type Span, type Spans } from './spans.ts';
import { backOf, middle, sortsOf, spender } from './spent.ts';
import type { Offer, Purse, PurseIn } from './types.ts';
import { hundred } from './try.ts';
import { firstOf, lastOf, monthAt, num, str } from './working.ts';

const sum = (all: number[]) => all.reduce((n, x) => n + x, 0), CARD = /\b(credit|card|amex|american express|visa|mastercard)\b/i, SAVES = /\b(savings?|saver|isa)\b/i;
/** What sort of account one is: a card's owed and isn't had, and savings aren't for spending. */
function accountIs(a: Account, f: Facts): 'card' | 'savings' | 'spending' { if (SAVES.test(a.name)) return 'savings'; if (CARD.test(a.name)) return 'card'; const into = a.pays.filter((p) => p.amount > 0), only = (all: P[]) => all.length > 0 && all.every((p) => f.isMoved(p)); if (a.has && a.has.amount < 0 && only(into)) return 'card'; return only(a.pays) ? 'savings' : 'spending'; }

/** What's in the accounts they spend from, less what's been written down since. Null where one of them can't be known: it has no balance, or has payments after it. */
function haveOf(f: Facts, currency: string, is: (a: Account) => string): Purse['have'] {
  const its = f.live.filter((a) => is(a) === 'spending' && a.pays.at(-1)!.currency === currency); if (!its.length || its.some((a) => !a.has || a.has.currency !== currency || a.has.on < a.newest)) return null;
  const since = Math.min(...its.map((a) => a.has!.on)), left = new Map(its.map((a) => [a, a.has!.amount])), norm = (s?: string) => (s ?? '').toLowerCase().trim(); let loose = 0;
  for (const p of f.hand) { if (p.currency !== currency || p.day <= since || p.day > f.today) continue; const a = p.x.data.account ? its.find((x) => norm(x.name) === norm(p.x.data.account)) : undefined; if (a) { if (p.day > a.has!.on) left.set(a, left.get(a)! + p.amount); } else if (!p.x.data.account) loose += p.amount; }
  const low = [...left].sort((a, b) => a[1] - b[1])[0]!; return { amount: sum([...left.values()]) + loose, ...(low[1] < 0 ? { under: { account: low[0].name, amount: -low[1] } } : {}) };
}

export function purseOf(o: PurseIn): Purse {
  const rules = rulesOf(o.items, o.me), f = factsOf(o, rules), cashed = o.items.filter((x) => !x.deleted && (x.data.kind === 'bill' || x.data.kind === 'subscription')); let currency = currencyOf(f, cashed);
  const pay = paydayOf(f, currency, cashed); if (pay.pays.length) currency = pay.pays[0]!.came.at(-1)!.p.currency; const spans = spansOf(f, pay), { now, last } = spans, bills = billsOf(f, cashed), keys = new Set(pay.pays.map((p) => p.income.key));
  const spent = spender(f, currency, backOf(f, currency, keys)), whole = wholeOf(f), kinds = new Map<Account, ReturnType<typeof accountIs>>(), is = (a: Account) => { let k = kinds.get(a); if (!k) kinds.set(a, k = accountIs(a, f)); return k; }, saved = new Set(f.accounts.filter((a) => is(a) === 'savings').map((a) => a.key));
  // (what's been put into savings isn't left to spend, whether or not that account's here to show it arriving)
  const counts = (p: P) => p.currency === currency && !(p.account !== null && saved.has(p.account) && !keys.has(p.key) && (p.amount > 0 || f.isMoved(p))), its = slice(f.all, now.from, last).filter(counts);
  // ---- what's left, a day at a time
  const came = sum(its.map((p) => Math.max(0, p.amount))), out = sum(its.map((p) => Math.max(0, -p.amount))), days: Purse['days'] = []; { let left = 0, i = 0; for (let d = now.from; d <= last; d++) { let most: P | undefined; for (; its[i]?.day === d; i++) { const p = its[i]!; left += p.amount; if (p.amount < 0 && p.amount < (most?.amount ?? 0)) most = p; } days.push({ on: str(d), left, ...(most ? { most: { title: most.title, amount: -most.amount } } : {}) }); } }
  // ---- what has still to go, and what a day comes to
  const round = roundOf(f, currency, bills), { due, also } = dueOf(f, now, currency, bills, round), more = comesIn(f, currency, bills, keys, now.to).filter((a) => a.on >= o.today && num(a.on) > f.end), put = puttingBy(bills, o.tasks, currency), aside = spans.is === 'pay' ? asideOf(f, spans, put, (p) => p.account !== null && saved.has(p.account)) : 0;
  const have = haveOf(f, currency, is), left = came - out, /* (what was put by before is given back to what's left of this pay, and never to what's in the accounts, which has it already) */ free = Math.min(left - Math.min(0, aside), have?.amount ?? Infinity) - sum(due.map((d) => d.amount)) - Math.max(0, aside), toGo = spans.next === undefined ? 0 : spans.next - f.today, others = [...also, ...more].sort((a, b) => a.on < b.on ? -1 : 1);
  const regular = new Set(round.flatMap((r) => r.payments)), wholes = spans.before.filter(whole).slice(0, 6), usual = usualOf(f, spent, wholes, currency, regular), fixed = (s: Span, to?: number) => (spent(s, to).parts.get('bills')?.out ?? 0) + sum(slice(f.all, s.from, to ?? s.to).map((p) => p.amount < 0 && regular.has(p.id) && f.sortOf(p)?.id !== 'bills' ? -p.amount : 0)), bill = wholes.length > 2 ? middle(wholes.map((s) => fixed(s))) : 0, known = fixed(now, last) + sum(due.map((d) => d.amount));
  const rate = spans.is === 'pay' && !spans.waits && f.behind <= FRESH && toGo > 0 && free >= 0 && !have?.under ? { day: Math.round(free / toGo), days: toGo, free, sure: usual !== null && toGo > 3 && !others.some((a) => a.is === 'currency') && !(known * 10 < bill * 9 && bill - known >= 2000) } : null;
  const next = nextSpan(f, pay, spans, currency, bills, round, bill, put), ahead = aheadOf(f, bills, currency).map((a) => { const by = !o.guest && byFor(f, pay.pays, a); return by ? { ...a, by: { each: by.each, on: by.on } } : a; }), year = yearOf(f, spans, whole, currency, left, round, counts), by = byOf(f, pay, put, ahead, currency, o), { sorts, loose } = sortsOf(f, spans, spent, whole), showing = pay.pays.length ? incomeNow(pay, spans, f) : null;
  const between = [...f.pair.keys()].filter((x) => !f.sortOf(x) && !f.isSaid(x)).map((x) => x.id), p: Purse = { currency, seen: str(f.seen), behind: f.behind, span: { is: spans.is, from: str(now.from), to: str(now.to), long: now.to - now.from + 1, name: now.name, ...(spans.waits ? { waits: true as const } : {}) }, in: came, out, left, days, have, due, aside, also: others, up: upOf(f, bills), ...(bills.some((b) => b.x.data.amount < 0) ? { bills: true as const } : {}), payday: showing, rate, ...(next ? { next } : {}), usual, sorts, loose, moved: sum(its.map((x) => x.amount < 0 && f.isMoved(x) ? -x.amount : 0)), ...(between.length ? { between } : {}), year, ahead, by, offer: null };
  if (o.guest) return p.by?.tasks.length ? p : { ...p, by: null }; p.offer = offerOf(o, f, p, pay, put, round); return p;
}

/** A usual day: everything that went out in a whole span but its bills, what only moved, and whatever goes as regularly as a bill though nobody's said it is one. */
function usualOf(f: Facts, spent: ReturnType<typeof spender>, wholes: Span[], currency: string, regular: ReadonlySet<string>): number | null {
  if (wholes.length < 3) return null; const usual = middle(wholes.map((s) => { const x = spent(s), set = sum(slice(f.all, s.from, s.to).map((p) => p.amount < 0 && regular.has(p.id) && !f.isMoved(p) && f.sortOf(p)?.id !== 'bills' ? -p.amount : 0)); return Math.round(Math.max(0, x.all - (x.parts.get('bills')?.out ?? 0) - set) / (s.to - s.from + 1)); }));
  // (spending nothing isn't a usual day: it's spending that's somewhere InFlite can't see, or in another currency)
  return usual || null;
}
/** The pay that's next, with its own next day from today on where this one's gone by with nothing. */
function incomeNow(pay: Payday, spans: Spans, f: Facts): Purse['payday'] {
  const all = pay.pays.map((p) => { const first = comingOf(p, spans.is === 'pay' ? 0 : f.today - 1); return { ...p.income, next: str(first.on), then: str(comingOf(p, first.on).on) }; }).sort((a, b) => a.next < b.next ? -1 : a.next > b.next ? 1 : 0), one = all[0]!; return all[1] && all[1].next < one.then ? { ...one, then: all[1].next } : one;
}
/** What there'll be for each day once they're next paid: the least of their last three pays, less that span's bills (or what bills usually come to, if that's more) and what's to be put by. Nothing of what's left now is counted on. */
function nextSpan(f: Facts, pay: Payday, spans: Spans, currency: string, bills: Bill[], round: Found[], usually: number, put: Putting[]): Purse['next'] {
  const p = pay.pays[0]; if (!p || pay.pays.length > 1 || spans.is !== 'pay') return undefined; const from = comingOf(p), then = comingOf(p, from.on), { due } = dueOf(f, { from: from.on, to: then.on - 1 }, currency, bills, round, true), low = str(from.on), high = str(then.on - 1);
  const aside = sum(put.map((x) => !x.paid && x.on > high && x.days.some((t) => t.on >= low && t.on <= high) ? x.each : 0)); return { free: p.income.amount - Math.max(usually, sum(due.map((d) => d.amount))) - aside, days: then.on - from.on };
}
/** What was kept in each of the last twelve: in less out, with nothing in it that only moved. One that isn't here is a gap and never nothing, and one that's only partly here is said to be. */
function yearOf(f: Facts, spans: Spans, whole: (s: Span) => boolean, currency: string, left: number, round: Found[], counts: (p: P) => boolean): Purse['year'] {
  const m = monthAt(f.end), plain = (n: number): Span => ({ from: firstOf(n), to: lastOf(n), id: str(firstOf(n)).slice(0, 7), name: nameOf(n) }), before = spans.months ? spans.before.slice(0, 11) : Array.from({ length: 11 }, (_, i) => plain(m - 1 - i)), now = spans.months ? spans.now : plain(m);
  const kept = (s: Span) => { const all = slice(f.all, s.from, s.to).filter((p) => p.currency === currency); return all.length ? sum(all.map((p) => f.isMoved(p) ? 0 : p.amount)) : null; }, its = before.map((s) => { const k = kept(s); return { id: s.id, name: s.name, kept: k, ...(k !== null && !whole(s) ? { partly: true as const } : {}) }; }).reverse(); while (its.length && its[0]!.kept === null) its.shift();
  const full = its.filter((x) => x.kept !== null && !x.partly); if (full.length < 3) return null; const year = `${now.id.slice(0, 4)}-01`, from = (full.filter((x) => x.id >= year).length > 2 ? full.find((x) => x.id >= year)! : full[0]!).id;
  return { months: [...its, { id: now.id, name: now.name, kept: spans.months ? left : sum(slice(f.all, now.from, now.to).filter(counts).map((p) => p.amount)), going: true as const }], kept: sum(full.filter((x) => x.id >= from).map((x) => x.kept!)), from, sure: !round.some((r) => asksMoved(f, r) !== null) };
}
/** Something that comes round, £50 or more, that may be savings: nobody's sorted it, and if the bank says anything of it, it's only that it was sent. */
function asksMoved(f: Facts, r: Found): P | null { const p = f.one(r.payments[0]!)!; return -r.amount >= (hundred(r.currency) ? 5000 : 50) && !f.sortOf(p) && !f.isSaid(p) ? p : null; }
/** What's being put by, or what could be: for the soonest bill a good way off that's worth it, and for one at a time. */
function byOf(f: Facts, pay: Payday, put: Putting[], ahead: Purse['ahead'], currency: string, o: PurseIn): Purse['by'] {
  const going = put.find((x) => !x.paid); if (going) return { id: going.b.x.id, title: going.b.x.title, each: going.each, on: going.days.map((t) => t.on), tasks: going.tasks.map((t) => t.id), done: going.days.filter((t) => t.done).length };
  for (const a of ahead) { const by = a.amount >= (hundred(currency) ? 6000 : 60) && !away(o, `by:${a.id}`) && byFor(f, pay.pays, a); if (by) return by; } return null;
}
/** Put away, until a day that's still to come. */
const away = (o: PurseIn, key: string) => { const until = o.away?.[key]; return !!until && until >= o.today; };

/** The one thing there is to offer or ask: the first of these that's so. */
function offerOf(o: PurseIn, f: Facts, p: Purse, pay: Payday, put: Putting[], round: Found[]): Offer | null {
  const ok = (key: string) => !away(o, key), since = str(f.today - 7), waits = !!p.span.waits;
  const ours = o.tasks.filter((t) => t.title === LOOK && !t.done && t.due && t.due.slice(0, 10) >= since && t.due.slice(0, 10) <= o.today).sort((a, b) => a.due! < b.due! ? -1 : 1); if (ours.length) {
    const ids = new Set(ours.map((t) => t.id)), [by, ...more] = put.filter((x) => !x.paid && x.tasks.some((t) => ids.has(t.id))).map((x) => ({ title: x.b.x.title, each: x.each })), cost = o.thought?.findLast((t) => ids.has(t.task))?.cost, [free, days] = waits || !p.rate ? [p.next?.free, p.next?.days] : [p.rate.free, p.rate.days];
    if (by || cost) return { key: `today:${ours[0]!.due!.slice(0, 10)}`, is: 'today', ...(by ? { by } : {}), ...(more.length ? { more } : {}), ...(cost ? { cost, ...(free !== undefined && days && days > 3 && hundred(p.currency) ? { day: Math.max(0, Math.round((free - cost) / days)) } : {}) } : {}), tasks: ours.map((t) => t.id) };
  }
  if (!o.cantRead) { const late = f.live.filter((a) => f.today - a.to >= 14), payIn = pay.pays[0]?.came.at(-1)!.p.account, here = f.live.find((a) => a.key === payIn), all = late.length ? late : waits ? [...(here ? [here] : []), ...f.live].filter((a) => a.to < f.today) : [], a = all.filter((x) => ok(`statement:${x.name}`)).sort((x, y) => late.length ? x.to - y.to : 0)[0]; if (a) return { key: `statement:${a.name}`, is: 'statement', account: a.name, to: str(a.to) }; }
  if (waits && !f.live.length && p.payday && ok(`came:${p.payday.next}`)) return { key: `came:${p.payday.next}`, is: 'came', income: p.payday };
  if (!pay.pays.length && !pay.said && !pay.uneven && ok('payday') && f.all.some((x) => x.amount > 0 && x.x.space === 'me' && x.day > f.end - 100 && !f.isMoved(x))) return { key: 'payday', is: 'payday', found: pay.found };
  if (p.by && !p.by.tasks.length && !p.year && ok(`by:${p.by.id}`)) return { key: `by:${p.by.id}`, is: 'by' };
  for (const r of round) { const x = asksMoved(f, r); if (x?.own && ok(`moved:${x.key}`)) return { key: `moved:${x.key}`, is: 'moved', payee: x.title, amount: -r.amount, payment: x.id, every: r.repeat.every, ...(r.repeat.interval && r.repeat.interval > 1 ? { interval: r.repeat.interval } : {}) }; }
  return yearly(f, p.currency, o, ok);
}
const ONCE = /\b(insurance|licen[cs]e|tax|mot|membership|breakdown)\b/i;
/** Something paid about a year ago that's likely to come round: it's asked, as a boiler's repair isn't due again. */
function yearly(f: Facts, currency: string, o: PurseIn, ok: (key: string) => boolean): Offer | null {
  const least = hundred(currency) ? 4000 : 40, by = new Map<string, P[]>(), first = f.all.find((p) => p.own)?.day ?? f.today; for (const p of f.all) if (p.amount < 0 && p.own && p.currency === currency) { const had = by.get(p.key); if (had) had.push(p); else by.set(p.key, [p]); }
  const bills = new Set(o.items.flatMap((x) => !x.deleted && (x.data.kind === 'bill' || x.data.kind === 'subscription') ? [keyOf(x.title), ...(x.data.payee ? [keyOf(x.data.payee)] : [])] : [])), may: P[] = [];
  for (const its of by.values()) { const p = its.at(-1)!, was = its.at(-2), lately = its.filter((x) => x.day > f.today - 400), soon = p.day + 365 - f.today; if (-p.amount < least || soon <= 0 || soon > 120 || lately.length !== 1 || p.pays || bills.has(p.key)) continue; if ((ONCE.test(p.title) && f.today - first >= 335) || (was && Math.abs(p.day - was.day - 365) <= 10)) may.push(p); }
  const p = may.sort((a, b) => a.day - b.day).find((x) => ok(`yearly:${x.key}`)); return p ? { key: `yearly:${p.key}`, is: 'yearly', payment: p.id, title: p.title, on: p.on } : null;
}
