// Money: what's due and who owes whom, what's taken by itself, what's gone in and out, and what's held. Every amount is the
// currency's own, and nothing's worth is ever guessed.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Beside, Button, Card, Empty, Figure, Figures, Label, Line, Menu, ReadChart, Row, Rows, Select, Stack, Text, Title, say, type MenuItem } from '@inflite/ui';
import type { ComponentChildren } from 'preact';
import { items, did, failed, me, useRoute, type Patch, type Read } from '../data.ts'; import { go, type ScreenProps } from '../router.ts';
import { Acts } from '../parts/acts.tsx'; import { AddSheet } from '../parts/add.tsx'; import { sourceOf, type Action } from '../parts/kinds.ts'; import { useNow } from '../parts/now.ts'; import { Older, Ready } from '../parts/state.tsx'; import { useSpaces } from '../parts/where.tsx';
import { Tip } from '../parts/tip.tsx'; import { useMayMail } from '../parts/may-mail.tsx'; import { Me } from '../parts/me.tsx'; import { OnItsWay } from '../parts/on-its-way.tsx'; import { useNames } from '../parts/names.ts';
import { addDays, cap, count, dayShort, dateName, money, monthName } from '../parts/words.ts';
import { axis, between, costAll, costOf, currenciesOf, dueNow, holdingsOf, isCash, monthSaid, monthShort, monthsOf, outBy, owedAfter, shared, sumsSaid, totals, under, watchingOf, type Answer, type Cash } from './money/sums.ts';
import { FormSheet, LineSheet, StatementSheet, type Open } from './money/sheets.tsx'; import { BetweenSheet, standing } from './money/split.tsx'; import { offerPast } from './money/past.tsx';
import { Accounts } from './money/accounts.tsx'; import { FindSheet, HoldingSheet, follow, type Pick } from './money/add.tsx'; import { Coming } from './money/coming.tsx'; import { Everything, Investments, actionsHere } from './money/invest.tsx'; import Ahead from './money/ahead.tsx'; import Company from './money/company.tsx'; import Income from './money/income.tsx'; import Isa from './money/isa.tsx';

const PARTS = { '': 'Everything', bills: 'Bills', subscriptions: 'Subscriptions', payments: 'In and out', held: 'Investments', accounts: 'Accounts' } as const, BIN: MenuItem = { label: 'Bin', glyph: 'bin', href: '/bin?kind=money', aside: true }; type Part = keyof typeof PARTS;
/** Screens of their own, by the first word after /money. One investment, at /money/held/<its item> or /money/company, opens beside all of them (../router.ts). */
const OWN = { income: [Income, 'Dividends'], ahead: [Ahead, 'Looking ahead'], isa: [Isa, 'ISA'] } as const;
function whichOf(rest: string) { const [first = '', ...more] = rest.split('/'), one = more.join('/'); return { part: (Object.hasOwn(PARTS, rest) ? rest : '') as Part, own: Object.hasOwn(OWN, first) ? OWN[first as keyof typeof OWN] : null, rest: one }; }

/** What to open when Money's next looked at: "See them", pressed on another screen. */
let next: Open | null = null;
export default function Money({ params, query, pane }: ScreenProps) { return pane ? <Company key={params.id ?? query.symbol} id={params.id} symbol={query.symbol} /> : <Place rest={params.rest ?? ''} />; }
function Place({ rest }: { rest: string }) {
  const [open, set] = useState<Open | null>(() => next), here = useRef(true), see = (o: Open) => { if (here.current) return set(o); next = o; go('/money/bills'); }; useEffect(() => { next = null; here.current = true; return () => { here.current = false; }; }, []);
  const at = whichOf(rest), { part, own } = at, guest = me.value?.role === 'guest', mail = useMayMail(), all = useRoute('money.get', {}), { today } = useNow();
  const add = (form: 'bill' | 'subscription' | 'payment' | 'account' | 'holding'): MenuItem['onPick'] => () => set({ is: 'add', form });
  const more: MenuItem[] = [{ label: 'A bill', glyph: 'money', onPick: add('bill') }, { label: 'A subscription', glyph: 'repeat', onPick: add('subscription') }, { label: 'A payment', glyph: 'plus', onPick: add('payment') }, { label: 'An account', glyph: 'library', onPick: add('account') }, { label: 'An investment', glyph: 'money', onPick: add('holding') }, ...(guest ? [] : [{ label: 'Payments from a statement', glyph: 'file' as const, onPick: () => set({ is: 'statement' }) }])];
  const statement = guest ? null : <Button kind="plain" onClick={() => set({ is: 'statement' })}>Read a statement</Button>;
  return <Stack gap={4}><Title title="Money" detail={own ? own[1] : undefined} part={part && PARTS[part]} sections={[...(Object.keys(PARTS) as Part[]).map((p) => ({ label: PARTS[p], href: p ? `/money/${p}` : '/money', on: own ? p === 'held' : p === part })), BIN, ...(part === 'held' && !own ? actionsHere(all.data, set) : [])]} end={<><Menu label="Add to Money" glyph="plus" items={more} /><Me /></>} />
    <Ready of={all} what="Money" lines={6} empty={own || part === 'held' ? undefined : nothing} none={<OnItsWay of="money"><Empty title="Nothing in Money yet" action={<Line gap={2}><Button onClick={() => set({ is: 'add', form: 'bill' })}>Add a bill</Button>{statement}</Line>}>{`Add a bill, and it’s in your day when it’s due. ${guest ? '' : 'Or read a statement from your bank, to see what goes in and out. '}${mail ? 'Bills in your mail come here by themselves.' : ''}`.trim()}</Empty></OnItsWay>}>{(m) => <><Older of={all} /><Tip of="money" quiet={!!part || !!own || !!all.error || dueNow(m).some((i) => !!i.data.due && i.data.due < today)}>Open a bill to split it with anyone you share a space with. Money keeps count of who owes whom.</Tip><Body m={m} of={all} at={at} open={set} see={see} statement={statement} /></>}</Ready>
    {open && <Opened open={open} m={all.data} set={set} see={see} />}</Stack>;
}
const nothing = (m: Answer) => !m.due.length && !m.subscriptions.length && !m.payments.length && !m.kept.length && !m.owing.length && !m.investments;

function Body({ m, of, at: { part, own, rest }, open, see, statement }: { m: Answer; of: Read<Answer>; at: ReturnType<typeof whichOf>; open: (o: Open) => void; see: (o: Open) => void; statement: ComponentChildren }) {
  const { today } = useNow(), due = dueNow(m), subs = m.subscriptions.filter(isCash), end = addDays(`${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1), bills = outBy(due, end), cost = costAll(subs), cash = totals(m.kept.filter(isCash).filter((i) => i.data.kind === 'account').map((i) => ({ currency: i.data.currency, amount: i.data.amount })));
  if (own) { const [Own] = own; return <Own m={m} rest={rest} />; } if (part === 'accounts') return <Accounts m={m} open={open} statement={statement} />;
  if (part === 'bills') return <Stack gap={4}><Due m={m} open={open} /><Between m={m} open={open} /></Stack>;
  if (part === 'subscriptions') return <Subscriptions all={subs} open={open} />; if (part === 'payments') return <><Months m={m} statement={statement} /><Payments m={m} open={open} statement={statement} /></>; if (part === 'held') return <Everything m={m} of={of} open={open} />;
  return <Beside side={<><Accounts m={m} open={open} statement={statement} /><Investments m={m} open={open} /></>}>
    <Stack gap={3}><Figures><Figure main value={sumsSaid(bills, '£0')}>{`to pay by ${dateName(end, today)}`}</Figure></Figures><Figures><Figure value={sumsSaid(cost.month, '£0')}>{`a month in subscriptions${cost.about ? ', about' : ''}`}</Figure>{cash.length > 0 && <Figure value={sumsSaid(cash, '£0', true)}>in your accounts</Figure>}</Figures></Stack>
    <Due m={m} open={open} /><Between m={m} open={open} /><Subscriptions all={subs} open={open} /><Months m={m} statement={statement} /><Payments m={m} open={open} few statement={statement} /><Coming had={[...m.due, ...m.subscriptions].filter(isCash)} see={see} /></Beside>;
}

/* ---- due ---- */
/** How a bill is paid here: the way core gave, with what everyone else then owes whoever paid it, from the bill as this device knows it
 *  now. (Core says what's owed too, but to whoever asked, and from before a change that's still on its way.) */
function payAs(m: Answer, i: Cash, who: string, today: string): Action | null { const a = m.pay[i.id]; if (!a) return null; const body = a.body as { version: number; data: object }; return i.data.split?.length ? { ...a, body: { ...body, data: { ...body.data, owed: owedAfter(i, who, today) } } } : a; }
function Due({ m, open }: { m: Answer; open: (o: Open) => void }) {
  const { today } = useNow(), { spaces } = useSpaces(), mail = useMayMail(), mine = me.value?.account ?? '', due = dueNow(m), when = (i: Cash) => { const d = i.data.due; return !d ? 'No day on it' : d < today ? `Was due ${dayShort(d, today)}` : i.data.amount > 0 ? `Comes ${dayShort(d, today)}` : `Due ${dayShort(d, today)}`; };
  return <div><Label>Due</Label>{!due.length ? <Rows><Row wrap title="Nothing’s due" detail={`Bills you add${mail ? ', or that come in your mail,' : ''} are here until they’re paid.`} /></Rows> : <Rows>{due.map((i) => { const a = payAs(m, i, mine, today), from = sourceOf(i, spaces), n = i.data.split?.length ?? 0; return <Row key={i.id} wrap title={i.title} detail={under(`${money(i.data.amount, i.data.currency)}, ${when(i).replace(/^./, (c) => c.toLowerCase())}`, from, n > 1 && `Split between ${n}`)} onOpen={() => open({ is: 'item', id: i.id })} end={a && <Acts actions={[{ ...a, label: i.data.amount > 0 ? n > 1 ? 'I got it' : 'It came' : n > 1 ? 'I paid it' : a.label }]} title={i.title} />} />; })}</Rows>}</div>;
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
  if (open.is === 'add') return open.form === 'bill' || open.form === 'subscription' ? <AddSheet kind="bill" kinds={['bill']} over={open.form === 'subscription' ? { auto: true, repeat: { every: 'month', interval: 1 } } : {}} onClose={shut} onDone={(id, c) => { shut(); void offerPast(c, () => see({ is: 'item', id, past: true })); }} /> : open.form === 'holding' ? <Adding m={m} set={set} /> : <FormSheet form={open.form} onClose={shut} />;
  if (open.is === 'follow') return <Adding m={m} set={set} watch />; if (open.is === 'hand') return <FormSheet form="holding" onClose={shut} />;
  if (!m) return null; if (open.is === 'own') { const h = [...watchingOf(m), ...holdingsOf(m)].find((x) => x.item?.id === open.id); return h ? <HoldingSheet item={h.item} now={h.price} sells={h.quoted} onClose={shut} /> : null; }
  if (open.is === 'between') { const b = between(shared(m), mine).find((x) => x.who === open.who && x.currency === open.currency); return b ? <BetweenSheet of={b} onClose={shut} /> : null; }
  const i = [...m.due, ...m.subscriptions, ...m.payments, ...m.kept, ...m.owing].filter(isCash).find((x) => x.id === open.id); if (!i) return null;
  const paid = m.pay[i.id] && dueNow(m).some((x) => x.id === i.id) ? (who: string) => { const a = payAs(m, i, who, today), { version: _, ...patch } = a!.body as { version: number } & Patch; try { did(`“${i.title}” ${i.data.amount > 0 ? 'has come' : 'is paid'}`, items.change(i.id, patch)); } catch (e) { say(failed(e).message); } } : undefined;
  return <LineSheet item={i} paid={paid} past={open.past} onClose={shut} />;
}
/** Finding something to add or to follow, and then what's theirs of it. */
function Adding({ m, watch, set }: { m: Answer | undefined; watch?: boolean; set: (o: Open | null) => void }) {
  const [pick, choose] = useState<Pick | null>(null), shut = () => set(null), held = (m?.kept ?? []).filter(isCash).filter((i) => i.data.symbol && (i.data.kind === 'holding' || i.data.kind === 'watch')), had = pick && held.find((i) => i.data.symbol === pick.symbol && i.data.kind === 'watch' && i.owner === me.value?.account);
  return pick ? <HoldingSheet pick={pick} item={had ?? undefined} onClose={shut} /> : <FindSheet watch={watch} held={held} onHand={() => set({ is: 'hand' })} onClose={shut} onPick={(p) => { if (!watch) return choose(p); try { follow(p); } catch (e) { say(failed(e).message); } shut(); }} />;
}
