// Where it goes: what's left until payday and what's been taken off it, what each sort came to, a cost to try, the year, and what's ahead. Every figure is the sums' own (../../parts/purse.ts),
// and every word said.ts's, so this says what the iPhone app does. Where InFlite isn't sure of a figure it isn't here.
import { useState } from 'preact/hooks';
import { AmountField, Beside, Button, Card, Empty, Figure, Figures, Glance, Glances, Label, Line, ReadChart, Row, Rows, Spends, Stack, Text, Waiting, type Amount } from '@inflite/ui';
import { me, online, useItem } from '../../data.ts'; import { useNow } from '../../parts/now.ts'; import { useWhyNot } from '../../parts/where.tsx'; import { addDays, cap, dateName, dayShort, money } from '../../parts/words.ts';
import { remindOn, tried, usePurse2, type Pay, type Purse, type Sort } from '../../parts/purse.ts';
import { offerDoes, paydaySheet } from './payday.tsx'; import { aheadSaid, alsoSaid, asAt, besideSaid, dayNear, dueSaid, endOf, headSaid, inBefore, monthKept, offerSaid, paydaySaid, putting, ruleSaid, sortSaid, triedSaid, upSaid, yearSaid } from './said.ts'; import { PutBy, lineSheet, statementSheet } from './sheets.tsx'; import { sortSheet } from './sort.tsx';
import { axis, isCash, under, type MoneyScreen } from './sums.ts';

export default function Spent({ m, rest }: MoneyScreen) {
  const { purse: p } = usePurse2(true); if (p === undefined) return <Waiting lines={6} label="Adding it up" />;
  if (!p) return <Empty title="Not all of it is here yet" action={<Button href="/money/payments">See what’s gone in and out</Button>}>This is added up on this device, from every payment. It’s here once they all are.</Empty>;
  const id = decoded(rest); return id ? <OneSort key={id} p={p} id={id} /> : !p.sorts && !p.loose.length && !p.in && !p.out ? <Empty title="Nothing’s gone in or out" action={me.value?.role === 'guest' ? undefined : <Button onClick={() => statementSheet()}>Read a statement</Button>}>{me.value?.role === 'guest' ? 'Payments you write down are added up here: what’s left, and what it went on.' : 'A statement from your bank fills this in: what’s left, and what it went on.'}</Empty> : <All p={p} named={[...m.due, ...m.subscriptions, ...m.kept].filter(isCash)} />;
}
/** A statement is read by InFlite, so it needs a connection, and a guest has none to read. */
const reads = () => online.value && me.value?.role !== 'guest';
const decoded = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const Sum = ({ n, currency, back }: { n: number; currency: string; /** money that came back is said as coming in */ back?: boolean }) => <Text as="span" size={2} num tone={back ? 'good' : undefined}>{money(n, currency, { sign: back })}</Text>;

/** The card on Money's front that leads here. Nothing at all until it's known. */
export function LeftCard() { const { purse: p } = usePurse2(true), { today } = useNow(); if (!p || !p.days.length || (!p.in && !p.out)) return null; const x = headSaid(p, today); return <Glances><Glance href="/money/spent" value={x.value} name={x.says} line={p.days.length > 2 ? p.days.map((d) => d.left) : undefined} /></Glances>; }

/* ---- the page ---- */
function All({ p, named }: { p: Purse; named: { id: string; title: string }[] }) {
  const { today } = useNow(), x = headSaid(p, today), also = alsoSaid(p, today), past = !!asAt(p), [cost, type] = useState<Amount>(null), t = typeof cost === 'number' && cost > 0 && p.rate ? tried(p, cost) : null, words = t && triedSaid(p, t, today), off = !past && p.payday && p.span.is === 'pay' ? p.due : [], /* what's put by this time; or what was before, for one that goes now */ each = !past && p.aside > 0 ? { title: p.by?.each === p.aside ? `Put by for ${p.by.title}` : 'Put by for bills to come', detail: 'From this payday' } : !past && p.aside < 0 && endOf(p) !== (p.have?.amount ?? Infinity) - p.due.reduce((n, d) => n + d.amount, 0) ? { title: 'Already put by', detail: 'From the paydays before, so it’s added back' } : null;
  const top = p.sorts?.[0]?.out ?? 0;
  return <Beside side={<><Year p={p} /><Coming p={p} named={named} offered={p.offer?.is === 'by'} />{/* (asked once: it's above where it's what's offered) */}{p.offer?.is !== 'payday' && <div><Label>Payday</Label><Rows><Row wrap title={p.payday ? paydaySaid(p.payday, today) : 'When are you paid?'} detail={p.payday ? cap(ruleSaid(p.payday)) : 'So that InFlite can say what’s left a day'} onOpen={paydaySheet} /></Rows></div>}</>}>
    <Stack gap={2}><Figures><Figure main value={x.value}>{x.says}</Figure></Figures>{also && <Text size={2} tone="mut">{also}</Text>}
      {p.behind > 3 && (p.offer?.is !== 'statement' || !reads()) && <Rows><Row wrap title={`Up to date to ${dateName(p.seen, today)}`} detail="A newer statement shows what’s left a day" onOpen={reads() ? () => statementSheet() : undefined} /></Rows>}</Stack>
    {(off.length > 0 || each) && <div><Label>{`Still to go before ${dayNear(p.payday!.next, today)}`}</Label><Rows>{off.map((d, i) => <Row key={`${d.id} ${i}`} wrap title={d.title} detail={dueSaid(d, today)} onOpen={d.is === 'regular' ? undefined : () => lineSheet(d.id)} end={<Sum n={d.amount} currency={p.currency} />} />)}{each && <Row wrap title={each.title} detail={each.detail} end={<Sum n={Math.abs(p.aside)} currency={p.currency} back={p.aside < 0} />} />}</Rows></div>}
    <Offered p={p} gold={!words} />
    {p.sorts && p.sorts.length > 0 && <div><Label>{`What it went on, ${p.span.name}`}</Label><Spends label="What it went on" rows={p.sorts.map((s) => ({ id: s.id, name: s.id === 'other' ? 'Everything else' : s.label, detail: cap(besideSaid(p, s)) || undefined, value: money(s.out, p.currency), share: top ? s.out / top : 0, ink: s.ink, href: `/money/spent/${encodeURIComponent(s.id)}` }))} /></div>}
    {p.loose.length > 0 && <div><Label>Not sorted yet</Label><Stack gap={2}>{!p.sorts && <Text>Sort a few payments to see where it goes.</Text>}<Pays all={p.loose} currency={p.currency} few /></Stack></div>}
    {p.rate && <div><Label>Try a cost</Label><Stack gap={3}><AmountField label="If you spent" value={cost} onChange={type} currency={p.currency} placeholder="£120" />
      {words && <Card><Stack gap={3}><Figures><Figure main value={words.value}>{words.says}</Figure></Figures><div role="status"><Text><strong>{words.title}</strong></Text>{words.then && <Text>{words.then}</Text>}</div>{words.note && <Text size={2} tone="mut">{words.note}</Text>}<Line gap={2}>{words.remind && <Button kind="go" onClick={() => { remindOn(p.payday!.next, t.cost); type(null); }}>Remind me then</Button>}<Button onClick={() => type(null)}>Never mind</Button></Line></Stack></Card>}</Stack></div>}
  </Beside>;
}
/** Payments, newest first, each with its sort to press. */
function Pays({ all, currency, few }: { all: Pay[]; currency: string; few?: boolean }) {
  const { today } = useNow(), [whole, see] = useState(!few), shown = whole || all.length < 8 ? all : all.slice(0, 6);
  return <Rows>{shown.map((x) => <Row key={x.id} wrap title={x.title} detail={under(cap(dayShort(x.on, today)), x.amount > 0 && 'Money back', x.twice && 'Written down too')} onOpen={() => sortSheet(x.id)} end={<Sum n={x.amount} currency={currency} back={x.amount > 0} />} />)}{shown.length < all.length && <Row title={`All ${all.length}`} onOpen={() => see(true)} />}</Rows>;
}

/* ---- the one thing there is to offer, or to ask ---- */
function Offered({ p, gold }: { p: Purse; gold: boolean }) {
  const { today } = useNow(), o = p.offer, { item } = useItem(o?.is === 'yearly' || o?.is === 'moved' ? o.payment : null), fixed = useWhyNot(item), x = o && offerSaid(p, o, today, item && isCash(item) ? item.data.amount : undefined); if (!o || !x || o.is === 'statement' && !reads() || o.is === 'moved' && fixed) return null; const does = offerDoes(p, o, today);
  return <Card><Stack gap={3}><div><Text><strong>{x.text}</strong></Text>{x.then && <Text>{x.then}</Text>}</div><Line gap={2}><Button kind={gold ? 'go' : undefined} onClick={does.yes}>{x.yes}</Button>{x.no && <Button onClick={does.no}>{x.no}</Button>}</Line></Stack></Card>;
}

/* ---- the year ---- */
function Year({ p }: { p: Purse }) {
  const y = p.year; if (!y) return null; const x = yearSaid(p, y), now = y.months.findIndex((m) => m.going), most = Math.max(0, ...y.months.filter((m) => !m.going).map((m) => m.kept ?? 0)), least = Math.min(0, ...y.months.filter((m) => !m.going).map((m) => m.kept ?? 0));
  // (this one's still filling in, so it's never drawn past the rest of them: what it says is what it is)
  return <div><Label>The year</Label><Card><Stack gap={3}><Figures><Figure main value={x.value}>{x.says}</Figure></Figures><ReadChart kind="bar" label="What was left of each month" first={now < 0 ? y.months.length - 1 : now} format={(n) => n < 0 ? `−${axis(-n, p.currency)}` : axis(n, p.currency)} summary={`${x.value} ${x.says}.`} table={{ head: ['Month', 'Left of it'] }}
    points={y.months.map((m) => ({ at: m.name, tick: m.name.slice(0, 3), value: m.kept === null ? null : m.going ? Math.min(most, Math.max(least, m.kept)) : m.kept, said: monthKept(p, y, m) }))} /></Stack></Card></div>;
}

/* ---- what's ahead ---- */
function Coming({ p, named, offered }: { p: Purse; named: { id: string; title: string }[]; offered: boolean }) {
  const { today } = useNow(), ups = Object.entries(p.up).flatMap(([id, u]) => { const i = named.find((x) => x.id === id); return i && !p.ahead.some((a) => a.id === id) ? [{ id, u, title: i.title }] : []; }), by = p.by && (putting(p.by) || !offered) ? p.by : null; if (!p.ahead.length && !ups.length && !by) return null;
  return <div><Label>Coming up</Label><Stack gap={3}>{(p.ahead.length > 0 || ups.length > 0) && <Rows>{p.ahead.slice(0, 5).map((a) => <Row key={a.id} wrap title={a.title} detail={under(aheadSaid(a, today), p.up[a.id] && upSaid(p.up[a.id]!, p.currency))} onOpen={() => lineSheet(a.id)} end={<Sum n={a.amount} currency={p.currency} />} />)}{ups.map(({ id, u, title }) => <Row key={id} wrap title={title} detail={upSaid(u, p.currency)} onOpen={() => lineSheet(id)} end={<Sum n={u.now} currency={p.currency} />} />)}</Rows>}
    {by && <PutBy p={p} />}</Stack></div>;
}

/* ---- one sort ---- */
function OneSort({ p, id }: { p: Purse; id: string }) {
  const { today } = useNow(), s = p.sorts?.find((x) => x.id === id) ?? null; if (!s) return <Empty title="Nothing on this" action={<Button href="/money/spent">See where it goes</Button>}>{`Nothing’s gone on it in ${p.span.name}.`}</Empty>; const x = sortSaid(p, s, today);
  return <Stack gap={4}><Figures><Figure main value={x.value}>{x.says}</Figure></Figures><Run p={p} s={s} />
    <div><Label>{s.pays.length === 1 ? 'The one payment' : `All ${s.pays.length}`}</Label><Stack gap={2}><Pays all={s.pays} currency={p.currency} />
      {s.pays.some((y) => y.by === 'name') ? <Text size={2} tone="mut">Some are sorted from their names. Press one to change it.</Text> : s.id === 'other' && <Text size={2} tone="mut">Press one to say what it was for.</Text>}{s.id === 'cash' && <Text size={2} tone="mut">What you’ve written down as spent counts too.</Text>}</Stack></div></Stack>;
}
/** What had gone on it by the end of each day, and by the same day of the one before. */
function Run({ p, s }: { p: Purse; s: Sort }) {
  const { today } = useNow(), was = s.was?.days, n = Math.max(s.days.length, was?.length ?? 0), on = s.days.length - 1, of = (v: number) => money(v, p.currency); if (on < 1) return null;
  return <Card><ReadChart key={s.id} label={`What had gone ${s.id === 'other' ? 'on everything else' : `on ${s.label.toLowerCase()}`}, day by day`} zero first={on} names={s.was && [cap(p.span.name), cap(s.was.name)]} format={(v) => axis(v, p.currency)} summary={`${of(s.out)} by ${dateName(addDays(p.span.from, on), today)}.`} table={{ head: ['By the end of', 'What had gone'] }}
    points={Array.from({ length: n }, (_, i) => { const day = addDays(p.span.from, i), a = s.days[i] ?? null, b = was?.[i] ?? null; return { at: i <= on || day <= p.span.to ? cap(dateName(day, today)) : `Day ${i + 1}`, value: a, second: was ? b : undefined, tick: i % 7 === 0 ? String(Number(day.slice(8))) : undefined, said: [a !== null && of(a), b !== null && `${of(b)} by then ${inBefore(s.was!.name)}`].filter(Boolean).join(', ') }; })} /></Card>;
}
