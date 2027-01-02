// This tax year's ISA: what's gone in, to any of them, and what's left of the allowance. It's one person's, so only their own
// payments count, and it's all as they've said: nothing here is asked of a provider, and nothing says what they may still do.
import { useState } from 'preact/hooks';
import { AmountField, Button, Card, Choice, Empty, Field, Figure, Figures, Fold, Label, Meter, Row, Rows, Sheet, Stack, Text, say, type Amount } from '@inflite/ui';
import { did, failed, items, me } from '../../data.ts';
import { sourceOf } from '../../parts/kinds.ts'; import { useNow } from '../../parts/now.ts'; import { LookOnly, useSpaces, useWhyNot } from '../../parts/where.tsx'; import { cap, dayAt, dayShort, isDay } from '../../parts/words.ts';
import { ISA, isaKind, isaLeft, isaYears, pounds, taxYearOf, type IsaYear } from './earn.ts';
import { isCash, under, type Cash, type MoneyScreen } from './sums.ts';

export default function Isa({ m }: MoneyScreen) {
  const { now } = useNow(), today = dayAt('Europe/London', now), [open, set] = useState<Cash | 'new' | null>(null), [past, see] = useState(0), kept = m.kept.filter(isCash), [year, ...before] = isaYears(kept, me.value?.account ?? '', today) as [IsaYear, ...IsaYear[]];
  // (core says the allowance once something's been paid in. What was added here a moment ago is counted before it's heard of that)
  const allowance = m.isa?.from === year.from ? m.isa.allowance : null, add = (kind: 'go' | 'plain') => <Button kind={kind} glyph="plus" onClick={() => set('new')}>Add a payment in</Button>, it = open && open !== 'new' ? kept.find((i) => i.id === open.id) : undefined, last = [...year.all, ...before.flatMap((y) => y.all)].find((i) => i.data.category)?.data.category;
  const list = (all: Cash[]) => <Rows>{all.map((i) => <Line key={i.id} i={i} today={today} onOpen={() => set(i)} />)}</Rows>;
  const left = isaLeft(year.paid, allowance, year.to, today); return <Stack gap={4}>{!year.all.length ? <Empty title={`Nothing paid in yet, ${year.name}`} action={add('go')}>Say what you’ve paid in this tax year, to any ISA.</Empty> : <>
    <div role="status"><Figures><Figure main value={left.figure}>{left.of}</Figure></Figures></div>
    <Card><Stack gap={2}>{allowance ? <Meter label={`Paid in, ${year.name}`} said={`${pounds(year.paid)} of ${pounds(allowance)}`} parts={([[ISA.cash, year.cash], [ISA.shares, year.shares], ['Not said which', year.unsaid]] as const).filter(([, n]) => n > 0).map(([name, n]) => ({ name: `${name}, ${pounds(n)}`, share: n / allowance }))} /> : <Text strong>{`${pounds(year.paid)} paid in, ${year.name}`}</Text>}
      {left.more && <Text>{left.more}</Text>}</Stack></Card>
    <div><Label end={add('plain')}>What you’ve paid in</Label>{list(year.all)}</div></>}
    {(year.all.length > 0 || before.length > 0) && <Text size={2} tone="mut">This is what you’ve written down, for all your ISAs together. Check with your provider if you’ve taken money out and put it back.</Text>}
    {before.length > 0 && <div><Label>Years before</Label><Stack gap={2}>{before.map((y) => <Fold key={y.start} label={`${y.name}: ${pounds(y.paid)} paid in`} open={past === y.start} onToggle={(on) => see(on ? y.start : 0)}>{list(y.all)}</Fold>)}</Stack></div>}
    {open === 'new' ? <IsaSheet today={today} last={last === 'shares' ? 'shares' : 'cash'} onClose={() => set(null)} /> : it && <IsaSheet key={it.id} item={it} today={today} last="cash" onClose={() => set(null)} />}</Stack>;
}
function Line({ i, today, onOpen }: { i: Cash; today: string; onOpen: () => void }) { const { spaces } = useSpaces(); return <Row wrap title={isaKind(i)} detail={under(i.source === 'gen1-markets' ? null : cap(dayShort(i.allDay!, today)), sourceOf(i, spaces))} onOpen={onOpen} end={<Text as="span" size={2} num strong>{pounds(i.data.amount)}</Text>} />; }

/** One payment in: added, changed or taken away. */
export function IsaSheet({ item: given, today, last, onClose }: { item?: Cash; today: string; last: 'cash' | 'shares'; onClose: () => void }) {
  // (as it was when it was opened: what another device changes meanwhile isn't put back by saving this)
  const [item] = useState(given), older = item?.source === 'gen1-markets', fixed = useWhyNot(item), was = item?.data.category === 'cash' || item?.data.category === 'shares' ? item.data.category : null;
  const [amount, setAmount] = useState<Amount>(item?.data.amount ?? null), [day, setDay] = useState(item?.allDay ?? today), [kind, setKind] = useState<'cash' | 'shares'>(was ?? last), [tried, attempt] = useState(false), [doing, set] = useState<'' | 'remove' | 'leave'>(''), [error, fail] = useState('');
  const wrong = { amount: amount === null || amount === 0 ? 'How much did you pay in?' : undefined, day: !isDay(day) ? 'Choose a day.' : day > today ? 'That day hasn’t come yet.' : undefined }, bad = amount === 'unclear' || !!wrong.amount || !!wrong.day, touched = amount !== (item?.data.amount ?? null) || day !== (item?.allDay ?? today) || (item ? kind !== (was ?? last) : false), year = isDay(day) ? taxYearOf(day) : null;
  if (older || fixed) return <Sheet of="money" title={isaKind(item!)} onClose={onClose}><Stack><Text strong num>{pounds(item!.data.amount)}</Text>{fixed ? <LookOnly item={item!} /> : <Text>This is the total you gave the older InFlite. Change it there, until your investments have moved here. What you add here is counted as well as it.</Text>}</Stack></Sheet>;
  const save = () => {
    if (bad) { attempt(true); requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"], dialog[open] input')?.focus())); return; }
    try { if (!item) did(`${pounds(amount as number)} is down as paid into your ISA`, items.make({ type: 'money', title: 'Paid into your ISA', allDay: day, data: { kind: 'isa', currency: 'GBP', amount: amount as number, category: kind } })); else if (touched || !was) did('That payment is changed', items.change(item.id, { ...(day === item.allDay ? {} : { allDay: day }), data: { ...(amount === item.data.amount ? {} : { amount: amount as number }), ...(kind === was ? {} : { category: kind }) } }, item)); onClose(); } catch (e) { fail(failed(e).message); }
  };
  const remove = () => { try { did(`${pounds(item!.data.amount)} paid into your ISA is removed`, items.remove(item!.id)); } catch (e) { say(failed(e).message); } onClose(); };
  return <Sheet of="money" title={doing === 'leave' ? 'Leave without saving?' : doing === 'remove' ? 'Remove this payment?' : item ? 'Change this payment in' : 'Add a payment in'} onClose={() => { if (touched && !doing) set('leave'); else onClose(); }} footer={doing === 'leave' ? <><Button onClick={() => set('')}>Keep going</Button><Button kind="bad" onClick={onClose}>Leave</Button></> : doing === 'remove' ? <><Button onClick={() => set('')}>Keep it</Button><Button kind="bad" onClick={remove}>Remove it</Button></> : <>{item && <Button glyph="bin" onClick={() => set('remove')}>Remove</Button>}<Button kind="go" onClick={save}>{item ? 'Save' : 'Add'}</Button></>}><Stack>
    {error && <Text tone="bad" live>{error}</Text>}
    {doing === 'remove' ? <Text>{`${pounds(item!.data.amount)} is taken off what you’ve paid in. You can undo it afterwards.`}</Text> : <>
      <AmountField label="How much" value={amount} onChange={setAmount} currency="GBP" error={tried ? wrong.amount : undefined} autoFocus={!item} onEnter={save} />
      <Field label="On what day" type="date" max={today} value={day} onInput={setDay} error={tried ? wrong.day : undefined} hint={!year || day > today || year.start === taxYearOf(today).start ? undefined : `That’s in ${year.name}, so it counts towards that year’s allowance.`} />
      <Choice label="What kind of ISA" value={kind} onChange={setKind} options={[{ value: 'cash', label: 'Cash' }, { value: 'shares', label: 'Stocks and shares' }]} /></>}</Stack></Sheet>;
}
