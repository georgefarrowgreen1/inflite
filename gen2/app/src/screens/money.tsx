// Money: what's due and who owes whom, what's taken by itself, what's gone in and out, and what's held. Every amount is the
// currency's own, and nothing's worth is ever guessed.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Beside, Button, Card, Empty, Figure, Figures, Label, Menu, ReadChart, Row, Rows, Select, Stack, Text, Title, say, type MenuItem } from '@inflite/ui';
import type { ComponentChildren } from 'preact';
import { items, did, failed, me, useRoute, type Patch } from '../data.ts'; import { go, type ScreenProps } from '../router.ts';
import { Acts } from '../parts/acts.tsx'; import { AddSheet } from '../parts/add.tsx'; import { sourceOf, type Action } from '../parts/kinds.ts'; import { useNow } from '../parts/now.ts'; import { Older, Ready } from '../parts/state.tsx'; import { useSpaces } from '../parts/where.tsx';
import { Me } from '../parts/me.tsx'; import { useNames } from '../parts/names.ts';
import { addDays, cap, count, dayShort, dateName, money, monthName } from '../parts/words.ts';
import { axis, between, costAll, costOf, currenciesOf, dueNow, holdingsOf, isCash, monthSaid, monthShort, monthsOf, outBy, owedAfter, shared, sumsSaid, totals, under, type Answer, type Cash } from './money/sums.ts';
import { FormSheet, HeldSheet, LineSheet, StatementSheet, type Open } from './money/sheets.tsx'; import { BetweenSheet, standing } from './money/split.tsx'; import { offerPast } from './money/past.tsx';
import { Accounts } from './money/accounts.tsx'; import { Investments } from './money/invest.tsx'; import Ahead from './money/ahead.tsx'; import Company from './money/company.tsx'; import Income from './money/income.tsx'; import Isa from './money/isa.tsx';

const PARTS = { '': 'Everything', bills: 'Bills', subscriptions: 'Subscriptions', payments: 'In and out', held: 'Accounts and investments' } as const; type Part = keyof typeof PARTS;
/** Screens of their own, by the first word after /money. (/money/held is everything that's held, and /money/held/<its item> is one of them.) */
const OWN = { company: [Company, 'Investment'], income: [Income, 'Dividends'], ahead: [Ahead, 'Looking ahead'], isa: [Isa, 'ISA'] } as const;
function whichOf(rest: string) { const [first = '', ...more] = rest.split('/'), one = more.join('/'), name = first === 'held' && one ? 'company' : first; return { part: (Object.hasOwn(PARTS, rest) ? rest : '') as Part, own: Object.hasOwn(OWN, name) ? OWN[name as keyof typeof OWN] : null, accounts: first === 'accounts', rest: one }; }

/** What to open when Money's next looked at: "See them", pressed on another screen. */
let next: Open | null = null;
export default function Money({ params, pane }: ScreenProps) {
  const [open, set] = useState<Open | null>(() => next), here = useRef(true), see = (o: Open) => { if (here.current) return set(o); next = o; go('/money/bills'); }; useEffect(() => { next = null; here.current = true; return () => { here.current = false; }; }, []);
  const at = whichOf(params.rest ?? ''), { part, own } = at, guest = me.value?.role === 'guest', all = useRoute('money.get', {});
  const add = (form: 'bill' | 'subscription' | 'payment' | 'account' | 'holding'): MenuItem['onPick'] => () => set({ is: 'add', form });
  const more: MenuItem[] = [{ label: 'A bill', glyph: 'money', onPick: add('bill') }, { label: 'A subscription', glyph: 'repeat', onPick: add('subscription') }, { label: 'A payment', glyph: 'plus', onPick: add('payment') }, { label: 'An account', glyph: 'library', onPick: add('account') }, { label: 'An investment', glyph: 'money', onPick: add('holding') }, ...(guest ? [] : [{ label: 'Payments from a statement', glyph: 'file' as const, onPick: () => set({ is: 'statement' }) }])];
  const statement = guest ? null : <Button kind="plain" onClick={() => set({ is: 'statement' })}>Read a statement</Button>;
  return <Stack gap={4}>{!pane && <Title title="Money" detail={own ? own[1] : at.accounts ? 'Accounts' : undefined} part={part && PARTS[part]} sections={(Object.keys(PARTS) as Part[]).map((p) => ({ label: PARTS[p], href: p ? `/money/${p}` : '/money', on: !own && !at.accounts && p === part }))} end={<><Menu label="Add to Money" glyph="plus" items={more} /><Me /></>} />}
    <Ready of={all} what="Money" lines={6} empty={own ? undefined : nothing} none={<Empty title="Nothing in Money yet" action={statement ?? <Button onClick={() => set({ is: 'add', form: 'bill' })}>Add a bill</Button>}>{`Add a bill, and it’s in your day when it’s due. ${guest ? '' : 'Or read a statement from your bank, to see what goes in and out. '}Bills in your mail come here by themselves.`}</Empty>}>{(m) => <><Older of={all} /><Body m={m} at={at} open={set} statement={statement} /></>}</Ready>
    {open && <Opened open={open} m={all.data} set={set} see={see} />}</Stack>;
}
const nothing = (m: Answer) => !m.due.length && !m.subscriptions.length && !m.payments.length && !m.kept.length && !m.owing.length && !m.investments;

function Body({ m, at: { part, own, accounts, rest }, open, statement }: { m: Answer; at: ReturnType<typeof whichOf>; open: (o: Open) => void; statement: ComponentChildren }) {
  const { today } = useNow(), due = dueNow(m), subs = m.subscriptions.filter(isCash), end = addDays(`${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1), bills = outBy(due, end), cost = costAll(subs), cash = totals(m.kept.filter(isCash).filter((i) => i.data.kind === 'account').map((i) => ({ currency: i.data.currency, amount: i.data.amount })));
  if (own) { const [Own] = own; return <Own m={m} rest={rest} />; } if (accounts) return <Accounts m={m} open={open} statement={statement} />;
  if (part === 'bills') return <Stack gap={4}><Due m={m} open={open} /><Between m={m} open={open} /></Stack>;
  if (part === 'subscriptions') return <Subscriptions all={subs} open={open} />; if (part === 'payments') return <><Months m={m} statement={statement} /><Payments m={m} open={open} statement={statement} /></>; if (part === 'held') return <><Accounts m={m} open={open} statement={statement} /><Investments m={m} open={open} /></>;
  return <Beside side={<><Accounts m={m} open={open} statement={statement} /><Investments m={m} open={open} /></>}>
    <Figures><Figure value={sumsSaid(bills, '£0')}>{`to pay by ${dateName(end, today)}`}</Figure><Figure value={sumsSaid(cost.month, '£0')}>{`a month in subscriptions${cost.about ? ', about' : ''}`}</Figure>{cash.length > 0 && <Figure value={sumsSaid(cash, '£0', true)}>in your accounts</Figure>}</Figures>
    <Due m={m} open={open} /><Between m={m} open={open} /><Subscriptions all={subs} open={open} /><Months m={m} statement={statement} /><Payments m={m} open={open} few statement={statement} /></Beside>;
}

/* ---- due ---- */
/** How a bill is paid here: the way core gave, with what everyone else then owes whoever paid it, from the bill as this device knows it
 *  now. (Core says what's owed too, but to whoever asked, and from before a change that's still on its way.) */
function payAs(m: Answer, i: Cash, who: string, today: string): Action | null { const a = m.pay[i.id]; if (!a) return null; const body = a.body as { version: number; data: object }; return i.data.split?.length ? { ...a, body: { ...body, data: { ...body.data, owed: owedAfter(i, who, today) } } } : a; }
function Due({ m, open }: { m: Answer; open: (o: Open) => void }) {
  const { today } = useNow(), { spaces } = useSpaces(), mine = me.value?.account ?? '', due = dueNow(m), when = (i: Cash) => { const d = i.data.due; return !d ? 'No day on it' : d < today ? `Was due ${dayShort(d, today)}` : i.data.amount > 0 ? `Comes ${dayShort(d, today)}` : `Due ${dayShort(d, today)}`; };
  return <div><Label>Due</Label>{!due.length ? <Rows><Row wrap title="Nothing’s due" detail="Bills you add, or that come in your mail, are here until they’re paid." /></Rows> : <Rows>{due.map((i) => { const a = payAs(m, i, mine, today), from = sourceOf(i, spaces), n = i.data.split?.length ?? 0; return <Row key={i.id} wrap title={i.title} detail={under(`${money(i.data.amount, i.data.currency)}, ${when(i).replace(/^./, (c) => c.toLowerCase())}`, from, n > 1 && `Split between ${n}`)} onOpen={() => open({ is: 'item', id: i.id })} end={a && <Acts actions={[{ ...a, label: i.data.amount > 0 ? n > 1 ? 'I got it' : 'It came' : n > 1 ? 'I paid it' : a.label }]} title={i.title} />} />; })}</Rows>}</div>;
}
function Between({ m, open }: { m: Answer; open: (o: Open) => void }) {
  const names = useNames(), all = between(shared(m), me.value?.account ?? ''); if (!all.length) return null;
  return <div><Label>Between you</Label><Rows>{all.map((b) => <Row key={`${b.who} ${b.currency}`} wrap title={standing(names.of(b.who), b)} detail={b.bills.length === 1 ? `For ${b.bills[0]!.bill.title}` : `For ${count(b.bills.length, 'bill')}`} onOpen={() => open({ is: 'between', who: b.who, currency: b.currency })} />)}</Rows></div>;
}

/* ---- subscriptions ---- */
function Subscriptions({ all, open }: { all: Cash[]; open: (o: Open) => void }) {
  const { today } = useNow(), { spaces } = useSpaces(), cost = costAll(all), about = cost.about ? 'about ' : '';
  return <div><Label>Subscriptions</Label>{!all.length ? <Rows><Row wrap title="No subscriptions yet" detail="Add what’s taken by itself, and see what it all comes to over a year." onOpen={() => open({ is: 'add', form: 'subscription' })} /></Rows> : <Stack gap={2}><Rows>{all.map((i) => { const c = costOf(i); return <Row key={i.id} wrap title={i.title} detail={under(i.data.due ? `Next taken ${dayShort(i.data.due, today)}` : 'No day on it', c && i.data.repeat!.every !== 'year' ? `${c.about ? 'About ' : ''}${money(c.year, i.data.currency)} a year` : null, sourceOf(i, spaces))} onOpen={() => open({ is: 'item', id: i.id })} end={<Text as="span" size={2} num>{`${money(i.data.amount, i.data.currency)} ${often(i)}`}</Text>} />; })}</Rows>
    {cost.year.length > 0 && <Text size={2} tone="mut">{`Together, ${about}${sumsSaid(cost.month)} a month, which is ${about}${sumsSaid(cost.year)} a year.${cost.unsaid ? ` ${cost.unsaid === 1 ? 'One doesn’t' : `${cost.unsaid} don’t`} say how often, so ${cost.unsaid === 1 ? 'it isn’t' : 'they aren’t'} in that.` : ''}`}</Text>}</Stack>}</div>;
}
const often = (i: Cash) => { const r = i.data.repeat; if (!r) return ''; const n = r.interval ?? 1; return n === 1 ? r.every === 'week' && (r.on?.length ?? 0) > 1 ? 'each time' : `a ${r.every}` : `every ${n} ${r.every}s`; };

/* ---- in and out ---- */
function Months({ m, statement }: { m: Answer; statement: ComponentChildren }) {
  const { today } = useNow(), all = currenciesOf(m), [pick, set] = useState(''), currency = all.includes(pick) ? pick : all[0]; if (!currency) return null; const months = monthsOf(m, currency, today), last = months[months.length - 1]!;
  return <div><Label end={statement}>In and out</Label><Stack gap={2}>{all.length > 1 && <Select label="Currency" value={currency} onChange={set} options={all.map((c) => ({ value: c, label: c }))} />}
    <Card><ReadChart key={currency} kind="bar" first={months.length - 1} label="Month" names={['In', 'Out']} format={(n) => axis(n, currency)} points={months.map((x) => ({ at: monthShort(x.month, today), tick: monthName(`${x.month}-01`).slice(0, 3), value: x.in, second: x.out, said: monthSaid(x, currency) }))} summary={`This month: ${monthSaid(last, currency)}. ${count(months.length, 'month')} shown.`} /></Card></Stack></div>;
}
function Payments({ m, open, few, statement }: { m: Answer; open: (o: Open) => void; few?: boolean; statement: ComponentChildren }) {
  const { today } = useNow(), all = m.payments.filter(isCash), show = few ? all.slice(0, 6) : all;
  return <div><Label end={few && all.length > 6 && <Button kind="plain" href="/money/payments">See all</Button>}>Payments</Label>{!all.length ? <Empty title="No payments yet" action={statement}>A statement from your bank fills this in. Nothing’s added twice, however often you read one.</Empty> : <Stack gap={2}><Rows>{show.map((i) => <Row key={i.id} wrap title={i.title} detail={under(i.allDay ? cap(dayShort(i.allDay, today)) : null, i.data.account)} onOpen={() => open({ is: 'item', id: i.id })} end={<Text as="span" size={2} num strong={i.data.amount > 0} tone={i.data.amount > 0 ? 'good' : undefined}>{money(i.data.amount, i.data.currency, { sign: i.data.amount > 0 })}</Text>} />)}</Rows>{!few && all.length >= 60 && <Text size={2} tone="mut">These are the latest 60. Older ones are in Library: search for who they were to.</Text>}</Stack>}</div>;
}

/* ---- what's open over it ---- */
function Opened({ open, m, set, see }: { open: Open; m: Answer | undefined; set: (o: Open | null) => void; see: (o: Open) => void }) {
  const { today } = useNow(), shut = () => set(null), mine = me.value?.account ?? '';
  if (open.is === 'statement') return <StatementSheet accounts={[...new Set([...(m?.kept ?? []).filter(isCash).filter((i) => i.data.kind === 'account').map((i) => i.title), ...(m?.payments ?? []).filter(isCash).flatMap((i) => i.data.account ? [i.data.account] : [])])].slice(0, 20)} onClose={shut} />;
  if (open.is === 'add') return open.form === 'bill' || open.form === 'subscription' ? <AddSheet kind="bill" kinds={['bill']} over={open.form === 'subscription' ? { auto: true, repeat: { every: 'month', interval: 1 } } : {}} onClose={shut} onDone={(id, c) => { shut(); void offerPast(c, () => see({ is: 'item', id, past: true })); }} /> : <FormSheet form={open.form} onClose={shut} />;
  if (!m) return null; const held = holdingsOf(m); if (open.is === 'held') { const h = held.find((x) => x.key === open.key); return h ? <HeldSheet of={h} onClose={shut} /> : null; }
  if (open.is === 'between') { const b = between(shared(m), mine).find((x) => x.who === open.who && x.currency === open.currency); return b ? <BetweenSheet of={b} onClose={shut} /> : null; }
  const i = [...m.due, ...m.subscriptions, ...m.payments, ...m.kept, ...m.owing].filter(isCash).find((x) => x.id === open.id); if (!i) return null;
  const paid = m.pay[i.id] && dueNow(m).some((x) => x.id === i.id) ? (who: string) => { const a = payAs(m, i, who, today), { version: _, ...patch } = a!.body as { version: number } & Patch; try { did(`“${i.title}” ${i.data.amount > 0 ? 'has come' : 'is paid'}`, items.change(i.id, patch)); } catch (e) { say(failed(e).message); } } : undefined;
  return <LineSheet item={i} holding={held.find((h) => h.item?.id === i.id)} paid={paid} past={open.past} onClose={shut} />;
}
