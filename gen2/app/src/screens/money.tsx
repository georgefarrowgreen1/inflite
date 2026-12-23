// Money: what's due and who owes whom, what's taken by itself, what's gone in and out, and what's held. Every amount is the
// currency's own, and nothing's worth is ever guessed.
import { useState } from 'preact/hooks';
import { Beside, Button, Card, Empty, Figure, Figures, Label, Menu, ReadChart, Row, Rows, Select, Stack, Text, Title, say, type MenuItem } from '@inflite/ui';
import type { ComponentChildren } from 'preact';
import { items, did, failed, me, useRoute, type Patch } from '../data.ts'; import type { ScreenProps } from '../router.ts';
import { Acts } from '../parts/acts.tsx'; import { AddSheet } from '../parts/add.tsx'; import { detailOf, hrefOf, sourceOf, type Action } from '../parts/kinds.ts'; import { useNow } from '../parts/now.ts'; import { Older, Ready } from '../parts/state.tsx'; import { useSpaces } from '../parts/where.tsx';
import { Me } from '../parts/me.tsx';
import { addDays, cap, count, dayShort, dateName, money, monthName } from '../parts/words.ts';
import { ageSaid, axis, besides, between, costAll, costOf, currenciesOf, dueNow, gainSaid, heldTotals, holdingsOf, isCash, monthSaid, monthShort, monthsOf, outBy, owedAfter, shared, signed, soldOf, sumsSaid, totals, unitsSaid, type Answer, type Cash } from './money/sums.ts';
import { BetweenSheet, FormSheet, HeldSheet, LineSheet, StatementSheet, useNames, type Open } from './money/sheets.tsx';

const PARTS = { '': 'Everything', bills: 'Bills', subscriptions: 'Subscriptions', payments: 'In and out', held: 'Accounts and investments' } as const, BIN: MenuItem = { label: 'Bin', glyph: 'bin', href: '/bin?kind=money', aside: true }; type Part = keyof typeof PARTS;
/** What a line says under its name: when, and whose it is. */
const under = (...all: (string | false | null | undefined)[]) => all.filter(Boolean).join('. ');

export default function Money({ params, pane }: ScreenProps) {
  const [open, set] = useState<Open | null>(null), part: Part = (params.rest ?? '') in PARTS ? (params.rest ?? '') as Part : '', guest = me.value?.role === 'guest', all = useRoute('money.get', {});
  const add = (form: 'bill' | 'subscription' | 'payment' | 'account' | 'holding'): MenuItem['onPick'] => () => set({ is: 'add', form });
  const more: MenuItem[] = [{ label: 'A bill', glyph: 'money', onPick: add('bill') }, { label: 'A subscription', glyph: 'repeat', onPick: add('subscription') }, { label: 'A payment', glyph: 'plus', onPick: add('payment') }, { label: 'An account', glyph: 'library', onPick: add('account') }, { label: 'An investment', glyph: 'money', onPick: add('holding') }, ...(guest ? [] : [{ label: 'Payments from a statement', glyph: 'file' as const, onPick: () => set({ is: 'statement' }) }])];
  const statement = guest ? null : <Button kind="plain" onClick={() => set({ is: 'statement' })}>Read a statement</Button>;
  return <Stack gap={4}>{!pane && <Title title="Money" part={part && PARTS[part]} sections={[...(Object.keys(PARTS) as Part[]).map((p) => ({ label: PARTS[p], href: p ? `/money/${p}` : '/money', on: p === part })), BIN]} end={<><Menu label="Add to Money" glyph="plus" items={more} /><Me /></>} />}
    <Ready of={all} what="Money" lines={6} empty={nothing} none={<Empty title="Nothing in Money yet" action={statement ?? <Button onClick={() => set({ is: 'add', form: 'bill' })}>Add a bill</Button>}>{`Add a bill, and it’s in your day when it’s due. ${guest ? '' : 'Or read a statement from your bank, to see what goes in and out. '}Bills in your mail come here by themselves.`}</Empty>}>{(m) => <><Older of={all} /><Body m={m} part={part} open={set} statement={statement} /></>}</Ready>
    {open && <Opened open={open} m={all.data} set={set} />}</Stack>;
}
const nothing = (m: Answer) => !m.due.length && !m.subscriptions.length && !m.payments.length && !m.kept.length && !m.owing.length && !m.investments;

function Body({ m, part, open, statement }: { m: Answer; part: Part; open: (o: Open) => void; statement: ComponentChildren }) {
  const { today } = useNow(), due = dueNow(m), subs = m.subscriptions.filter(isCash), end = addDays(`${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1), bills = outBy(due, end), cost = costAll(subs), cash = totals(m.kept.filter(isCash).filter((i) => i.data.kind === 'account').map((i) => ({ currency: i.data.currency, amount: i.data.amount })));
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
  return <div><Label>Between you</Label><Rows>{all.map((b) => <Row key={`${b.who} ${b.currency}`} wrap title={b.amount === 0 ? `You and ${names.of(b.who)} are even` : b.amount > 0 ? `${names.of(b.who)} owes you ${money(b.amount, b.currency)}` : `You owe ${names.of(b.who)} ${money(b.amount, b.currency)}`} detail={b.bills.length === 1 ? `For ${b.bills[0]!.bill.title}` : `For ${count(b.bills.length, 'bill')}`} onOpen={() => open({ is: 'between', who: b.who, currency: b.currency })} />)}</Rows></div>;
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

/* ---- held ---- */
function Accounts({ m, open, statement }: { m: Answer; open: (o: Open) => void; statement: ComponentChildren }) {
  const { now, zone } = useNow(), { spaces } = useSpaces(), all = m.kept.filter(isCash).filter((i) => i.data.kind === 'account'), sums = totals(all.map((i) => ({ currency: i.data.currency, amount: i.data.amount })));
  return <div><Label>Accounts</Label>{!all.length ? <Rows><Row wrap title="No accounts yet" detail={`Write down a balance${statement ? ', or read a statement that has one' : ''}.`} onOpen={() => open({ is: 'add', form: 'account' })} /></Rows> : <Stack gap={2}><Rows>{all.map((i) => <Row key={i.id} wrap title={i.title} detail={under(ageSaid(i.allDay ? `${i.allDay}T12:00:00.000Z` : i.updated, now, zone), sourceOf(i, spaces))} onOpen={() => open({ is: 'item', id: i.id })} end={<Text as="span" size={2} num strong>{signed(i.data.amount, i.data.currency)}</Text>} />)}</Rows>{all.length > 1 && <Text size={2} tone="mut">{`Together, ${sumsSaid(sums, '£0', true)}.`}</Text>}</Stack>}</div>;
}
function Investments({ m, open }: { m: Answer; open: (o: Open) => void }) {
  const { now, zone } = useNow(), all = holdingsOf(m), { sums, unpriced } = heldTotals(all), live = all.some((h) => h.live), inv = m.investments;
  return <div><Label>Investments</Label>{!all.length ? <Rows><Row wrap title="No investments yet" detail="Write down what you hold, what it cost and what it’s worth." onOpen={() => open({ is: 'add', form: 'holding' })} /></Rows> : <Stack gap={3}><Figures><Figure value={sumsSaid(sums, 'No prices just now')}>{live && inv?.change ? `${inv.change > 0 ? 'Up' : 'Down'} ${money(inv.change, inv.currency)} since the last close` : all.length === 1 ? 'in one investment' : `in ${count(all.length, 'investment')}`}</Figure></Figures>
    <Rows>{all.map((h) => <Row key={h.key} wrap title={h.name} detail={under(ageSaid(h.at, now, zone, h.live ? 'Priced' : 'As of'), gainSaid(h) ?? unitsSaid(h.units))} onOpen={() => open(h.item ? { is: 'item', id: h.item.id } : { is: 'held', key: h.key })} end={<Text as="span" size={2} num strong={h.value !== null}>{h.value === null ? 'No price' : money(h.value, h.currency)}</Text>} />)}</Rows>
    <Text size={2} tone="mut">{`${inv?.credit ?? ''}${unpriced ? ` ${unpriced === 1 ? 'One has' : `${unpriced} have`} no price just now, so ${unpriced === 1 ? 'it isn’t' : 'they aren’t'} in the total.` : ''}`.trim()}</Text></Stack>}<Besides m={m} /></div>;
}
/** What a newer InFlite wrote down here, which this one shows and leaves as it is. */
function Besides({ m }: { m: Answer }) {
  const { now, zone } = useNow(), all = besides(m); if (!all.length) return null;
  return <><Label>Following, sold and put in an ISA</Label><Rows>{all.map((i) => <Row key={i.id} wrap title={i.title} detail={soldOf(i) ? 'All sold' : detailOf(i, zone, now)} href={hrefOf(i)} />)}</Rows></>;
}

/* ---- what's open over it ---- */
function Opened({ open, m, set }: { open: Open; m: Answer | undefined; set: (o: Open | null) => void }) {
  const { today } = useNow(), shut = () => set(null), mine = me.value?.account ?? '';
  if (open.is === 'statement') return <StatementSheet accounts={[...new Set([...(m?.kept ?? []).filter(isCash).filter((i) => i.data.kind === 'account').map((i) => i.title), ...(m?.payments ?? []).filter(isCash).flatMap((i) => i.data.account ? [i.data.account] : [])])].slice(0, 20)} onClose={shut} />;
  if (open.is === 'add') return open.form === 'bill' || open.form === 'subscription' ? <AddSheet kind="bill" kinds={['bill']} over={open.form === 'subscription' ? { auto: true, repeat: { every: 'month', interval: 1 } } : {}} onClose={shut} onDone={shut} /> : <FormSheet form={open.form} onClose={shut} />;
  if (!m) return null; const held = holdingsOf(m); if (open.is === 'held') { const h = held.find((x) => x.key === open.key); return h ? <HeldSheet of={h} onClose={shut} /> : null; }
  if (open.is === 'between') { const b = between(shared(m), mine).find((x) => x.who === open.who && x.currency === open.currency); return b ? <BetweenSheet of={b} onClose={shut} /> : null; }
  const i = [...m.due, ...m.subscriptions, ...m.payments, ...m.kept, ...m.owing].filter(isCash).find((x) => x.id === open.id); if (!i) return null;
  const paid = m.pay[i.id] && dueNow(m).some((x) => x.id === i.id) ? (who: string) => { const a = payAs(m, i, who, today), { version: _, ...patch } = a!.body as { version: number } & Patch; try { did(`“${i.title}” ${i.data.amount > 0 ? 'has come' : 'is paid'}`, items.change(i.id, patch)); } catch (e) { say(failed(e).message); } } : undefined;
  return <LineSheet item={i} holding={held.find((h) => h.item?.id === i.id)} paid={paid} onClose={shut} />;
}
