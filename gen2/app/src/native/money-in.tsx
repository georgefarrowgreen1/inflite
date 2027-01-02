// The pages inside Money, for the app to draw (from 14): bills, subscriptions, what's gone in and out, accounts, and where it goes. Each asks for what the web's page does, uses its sums and its words, and does the same things
// (../screens/money.tsx, ../screens/money/**). What's on each is ./money-inner.ts's and ./money-spent.ts's to say.
import { useEffect, useRef, useState } from 'preact/hooks';
import { me, online, useItem } from '../data.ts';
import { act } from '../parts/acts.tsx';
import { amountOf } from '../parts/draft.ts';
import { faceOf } from '../parts/faces.ts';
import { sourceOf } from '../parts/kinds.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNames } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { putBy, remindOn, stopBy, usePurse2 } from '../parts/purse.ts';
import { whyNot } from '../parts/rights.ts';
import { useSpaces } from '../parts/where.tsx';
import { addDays, cap, count, dayAt, dayShort, money } from '../parts/words.ts';
import { often, payHere } from '../screens/money.tsx';
import { AccountForm, isaSaid, ratesSaid } from '../screens/money/accounts.tsx';
import { useComing } from '../screens/money/coming.tsx';
import { HELD, earning, hasItCome } from '../screens/money/earn.ts';
import { dueRow } from '../screens/money/front.tsx';
import { offerDoes, paydaySheet } from '../screens/money/payday.tsx';
import { headSaid } from '../screens/money/said.ts';
import { lineSheet, statementSheet } from '../screens/money/sheets.tsx';
import { sortSheet } from '../screens/money/sort.tsx';
import { standing } from '../screens/money/split.tsx';
import { ageSaid, between, costAll, costOf, currenciesOf, dueNow, isCash, monthsOf, outBy, shared, signed, sumsSaid, totals, under, type Answer, type Cash, type Sum } from '../screens/money/sums.ts';
import type { Does } from './made.ts';
import { faced } from './money-alike.ts';
import { inMoney, useMoneyPaper, type Inner } from './money-bits.ts';
import { accountsPaper, billsPaper, paymentsPaper, subsPaper, type Lined } from './money-inner.ts';
import { monthIn, monthsPart } from './money-months.ts';
import { RoundSheet, ownLines } from './money-sheets.tsx';
import { FEW, MANY, adding, sortPaper, spentPaper, wentPart } from './money-spent.ts';
import { over } from './money.tsx';
import { OFFER } from './purse-paper.ts';
import { picOf, sheet } from './wires.tsx';

ownLines();
const all = (m: Answer): Cash[] => [...m.due, ...m.subscriptions, ...m.payments, ...m.kept, ...m.owing].filter(isCash);
/** What each line opens, and what can be added from any page of it. */
const opens = (m: Answer, guest: boolean, ids: Iterable<string>): Does => { const known = new Set(all(m).map((i) => i.id)); return { ...Object.fromEntries([...ids].map((id) => [`open:${id}`, () => { if (known.has(id)) over({ is: 'item', id }); else lineSheet(id); }])), ...Object.fromEntries((['bill', 'subscription', 'payment', 'account', 'holding'] as const).map((form) => [`add:${form}`, () => over({ is: 'add', form })])), ...(guest ? {} : { statement: () => statementSheet() }) }; };
/** What's to pay before the month ends, as the page for it has it and the way to it says. */
const toPay = (m: Answer, today: string): { all: Sum[]; first: string; rest: string } => { const end = addDays(`${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1), sums = outBy(dueNow(m), end); return { all: sums, first: sumsSaid(sums.slice(0, 1), '£0'), rest: sums.length > 1 ? sumsSaid(sums.slice(1)) : '' }; };
const bySoon = (a: Cash, b: Cash) => (a.data.due ?? '9').localeCompare(b.data.due ?? '9'), its = (i: Cash) => faced(i.id, i.title);

export const Bills = inMoney({ what: 'Bills' }, ({ say, of, m, guest, notes }: Inner) => {
  const { today } = useNow(), { spaces } = useSpaces(), names = useNames(), mail = useMayMail(), due = dueNow(m).sort(bySoon), pay = toPay(m, today), us = between(shared(m), me.value?.account ?? ''), [paid, put] = useState<(Lined & { due: string })[]>([]), was = useRef(new Map<string, Lined & { due: string }>());
  const lines = due.map((i): Lined & { due: string } => { const r = dueRow(i, today, () => {}, { from: sourceOf(i, spaces) }), a = payHere(m, i, today); return { id: i.id, title: r.title, detail: r.detail ?? '', amount: r.amount, late: !!r.late, ...its(i), ...(a ? { pay: a.label } : {}), due: i.data.due ?? '' }; }), here = JSON.stringify(due.map((i) => [i.id, i.data.due, i.data.amount, i.title]));
  // (one that's gone from here because it's been paid is under “Paid” until this is left; and back where it was, if that's undone)
  useEffect(() => { const now = new Map(lines.map((l) => [l.id, l])), gone = [...was.current.values()].filter((l) => now.get(l.id)?.due !== l.due), paidNow = gone.filter((l) => { const i = all(m).find((x) => x.id === l.id); return !!i && (!!i.data.paid || (i.data.due ?? '') > l.due && !!i.data.repeat); }); was.current = now; put((x) => { const kept = [...paidNow, ...x.filter((l) => !paidNow.some((g) => g.id === l.id))].filter((l) => now.get(l.id)?.due !== l.due); return kept.length === x.length && kept.every((l, i) => l === x[i]) ? x : kept; }); }, [here]);
  const does: Does = opens(m, guest, [...due.map((i) => i.id), ...paid.map((l) => l.id)]); for (const i of due) { const a = payHere(m, i, today); if (a) does[`pay:${i.id}`] = () => act(a, i.title); } for (const b of us) does[`see:${b.who} ${b.currency}`] = () => over({ is: 'between', who: b.who, currency: b.currency });
  useMoneyPaper({ say, of }, billsPaper({ guest, notes, toPay: pay.first, ...(pay.rest ? { also: pay.rest } : {}), due: lines, paid, mail, between: us.map((b) => { const pic = picOf(faceOf(b.who)); return { id: `${b.who} ${b.currency}`, title: standing(names.of(b.who), b), detail: b.bills.length === 1 ? `For ${b.bills[0]!.bill.title}` : `For ${count(b.bills.length, 'bill')}`, face: { id: b.who, name: names.of(b.who), ...(pic ? { pic } : {}) } }; }) }), does); return null;
});
export const Subscriptions = inMoney({ what: 'Subscriptions' }, ({ say, of, m, guest, notes }: Inner) => {
  const { today } = useNow(), { spaces } = useSpaces(), subs = m.subscriptions.filter(isCash), cost = costAll(subs);
  const lines = subs.map((i): Lined => { const c = costOf(i), r = dueRow(i, today, () => {}, { taken: true, from: under(c && i.data.repeat!.every !== 'year' ? `${c.about ? 'About ' : ''}${money(c.year, i.data.currency)} a year` : null, sourceOf(i, spaces)) }), each = often(i); return { id: i.id, title: r.title, detail: r.detail ?? '', amount: each ? `${r.amount} ${each}` : r.amount, late: !!r.late, ...its(i) }; });
  useMoneyPaper({ say, of }, subsPaper({ guest, notes, all: lines, month: cost.year.length ? sumsSaid(cost.month) : '', year: cost.year.length ? sumsSaid(cost.year) : '', about: !!cost.about, unsaid: cost.unsaid }), opens(m, guest, subs.map((i) => i.id))); return null;
});
export const AccountsPage = inMoney({ what: 'Accounts' }, ({ say, of, m, guest, notes }: Inner) => {
  const { now, zone, today } = useNow(), { spaces } = useSpaces(), own = m.kept.filter(isCash).filter((i) => i.data.kind === 'account'), earned = earning(own), does: Does = opens(m, guest, own.map((i) => i.id));
  const asked = own.flatMap((i) => { const ask = whyNot(i, spaces) ? '' : hasItCome(i, i.allDay ?? dayAt(zone, i.updated), today); return ask ? [{ id: i.id, title: i.title, ask, i }] : []; }).slice(0, 3); for (const { i } of asked) does[`balance:${i.id}`] = () => sheet((shut) => <AccountForm item={i} day={today} onClose={shut} />);
  useMoneyPaper({ say, of }, accountsPaper({ guest, notes, total: sumsSaid(totals(own.map((i) => ({ currency: i.data.currency, amount: i.data.amount }))), '£0', true), earns: earned.length ? sumsSaid(earned.map((s) => ({ ...s, amount: s.amount >= 1000 ? Math.round(s.amount / 100) * 100 : s.amount }))) : '', asked: asked.map(({ i: _, ...a }) => a), isa: isaSaid(m, now),
    all: own.map((i) => ({ id: i.id, title: i.title, detail: under(ageSaid(i.allDay ? `${i.allDay}T12:00:00.000Z` : i.updated, now, zone), i.data.interest && i.data.amount >= 0 && ratesSaid(i.data), i.data.held && i.data.held !== 'gia' && HELD[i.data.held], sourceOf(i, spaces)), amount: signed(i.data.amount, i.data.currency), ...its(i) })) }), does); return null;
});
export const Payments = inMoney({ what: 'In and out' }, ({ say, of, m, guest, notes }: Inner) => {
  const { today } = useNow(), monies = currenciesOf(m), [pick, set] = useState(''), currency = monies.includes(pick) ? pick : monies[0] ?? '', pays = m.payments.filter(isCash), { purse } = usePurse2(true), round = useComing([...m.due, ...m.subscriptions].filter(isCash)), pay = toPay(m, today), some = purse && (purse.in || purse.out) ? purse : null, head = some && headSaid(some, today);
  const by = new Map<string, Lined[]>(); for (const i of pays) { const at = i.allDay?.slice(0, 7) ?? ''; by.set(at, [...by.get(at) ?? [], { id: i.id, title: i.title, detail: under(i.allDay ? cap(dayShort(i.allDay, today)) : null, i.data.account), amount: money(i.data.amount, i.data.currency, { sign: i.data.amount > 0 }) }]); }
  useMoneyPaper({ say, of }, paymentsPaper({ guest, notes, currencies: monies, currency, months: currency ? monthsPart(monthsOf(m, currency, today), currency, today) : null, went: some && some.currency === currency ? wentPart(some) : null, goes: head ? `${head.value} ${head.says}` : '', toPay: pay.all.length ? sumsSaid(pay.all) : '', round: round.said, more: pays.length >= 60,
    all: [...by].map(([at, rows]) => ({ id: at || 'none', name: at ? monthIn(at, today) : 'No day on them', rows })) }), { ...opens(m, guest, pays.map((i) => i.id)), currency: (c) => { if (c) set(c); }, round: () => sheet((shut) => <RoundSheet m={m} see={over} onClose={shut} />) }); return null;
});

/** Where it goes, and one colour of it. Each is told by its own address, or by `?of=` where its name isn't one that can be in an address. */
export const Spent = inMoney({ what: 'Where it goes' }, ({ say, of, m, guest, notes, id, query }: Inner) => {
  const { today } = useNow(), { purse: p } = usePurse2(true), one = id ?? query.of, [typed, type] = useState(''), [shown, show] = useState(one ? MANY : FEW), amount = p ? amountOf(typed, p.currency) : null, o = p?.offer, { item } = useItem(o?.is === 'yearly' || o?.is === 'moved' ? o.payment : null), { spaces } = useSpaces(), named = [...m.due, ...m.subscriptions, ...m.kept].filter(isCash);
  const pays = [...(p?.sorts ?? []).flatMap((s) => s.pays), ...(p?.loose ?? [])], does: Does = { ...opens(m, guest, [...(p?.due ?? []).map((d) => d.id), ...(p?.ahead ?? []).map((a) => a.id), ...Object.keys(p?.up ?? {})]), ...Object.fromEntries(pays.map((x) => [`sort:${x.id}`, () => sortSheet(x.id)])), payday: paydaySheet, more: () => show(shown + MANY), cost: (v) => type((v ?? '').slice(0, 20)), 'cost:no': () => type('') };
  if (p) { if (p.by) { does['by:stop'] = () => stopBy(p); does['by:do'] = () => putBy(p); } if (o) { const [yes, no] = OFFER[o.is], its = offerDoes(p, o, today); does[yes] = its.yes; if (no) does[no] = its.no; } if (p.payday && amount) { const on = p.payday.next; does['cost:remind'] = () => { remindOn(on, amount); type(''); }; } }
  useMoneyPaper({ say, of }, one ? p ? sortPaper({ guest, notes, purse: p, id: one, today, shown }) : p === undefined ? adding({ guest, notes }) : spentPaper({ guest, notes, purse: p, today, online: online.value, named, cost: { typed: '', amount: null }, shown }) : spentPaper({ guest, notes, purse: p, today, online: online.value, named, cost: { typed, amount: amount && amount > 0 ? amount : null }, shown, ...(item && isCash(item) ? { offered: { amount: item.data.amount, fixed: !!whyNot(item, spaces) } } : {}) }), does); return null;
});
