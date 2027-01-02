// Splitting a bill between the people it's shared with, and where two of them stand.
import { useState } from 'preact/hooks';
import { AmountField, Button, Choice, Label, Row, Rows, Sheet, Stack, Stepper, Text, say, type Amount } from '@inflite/ui';
import { did, failed, items, me } from '../../data.ts';
import { useNames, withName } from '../../parts/names.ts'; import { TickRow } from '../../parts/pick.tsx'; import { useSpaces } from '../../parts/where.tsx'; import { count, listOf, money } from '../../parts/words.ts';
import { partsOf, placedSaid, sharesFrom } from './before.ts'; import { sharesOf } from './shares.ts'; import { settledUp, type Between, type Cash } from './sums.ts';

/* ---- who shares it ---- */
type How = 'even' | 'parts' | 'amount';
/** Who shares it, and how: evenly, by parts, or what each of them pays. What each choice was told is kept while the others are looked at. */
export function SplitSheet({ item, people, onClose }: { item: Cash; people: string[]; onClose: () => void }) {
  const names = useNames(), d = item.data, had = d.split ?? [], [on, set] = useState<string[]>(had.length ? people.filter((x) => had.includes(x)) : people), was = partsOf(on, d.shares), [how, setHow] = useState<How>(!was ? 'amount' : was.every((p) => p === was[0]) ? 'even' : 'parts');
  const [parts, setParts] = useState<Record<string, number>>(() => Object.fromEntries((d.shares ?? []).map((s) => [s.id, s.parts ?? 1]))), [amounts, setAmounts] = useState<Record<string, Amount>>(() => Object.fromEntries((d.shares ?? []).flatMap((s) => s.amount === undefined ? [] : [[s.id, s.amount]])));
  const sums = sharesFrom(how, on, parts, amounts), shares = sharesOf(d.amount, on, sums ?? []), of = (p: string) => shares.find((x) => x.who === p)?.amount ?? 0, cost = (n: number) => money(n, d.currency), called = (x: string) => x === me.value?.account ? 'you' : names.of(x), split = on.length > 1;
  const placed = how === 'amount' && split ? on.some((p) => amounts[p] === 'unclear') ? { say: 'One of these isn’t an amount yet.', ok: false } : placedSaid(d.amount, d.currency, on.map((id) => { const a = amounts[id]; return { id, ...(typeof a === 'number' ? { amount: a } : {}) }; }), called) : null;
  const key = (who: string[], s: typeof sums) => JSON.stringify([[...who].sort(), [...s ?? []].sort((a, b) => a.id < b.id ? -1 : 1).map((x) => [x.id, x.amount, x.amount === undefined ? x.parts : undefined])]), same = key(on, sums) === key(had, sharesFrom(was ? 'parts' : 'amount', had, Object.fromEntries((d.shares ?? []).map((x) => [x.id, x.parts ?? 1])), Object.fromEntries((d.shares ?? []).map((x) => [x.id, x.amount]))));
  const save = () => {
    try { const c = items.change(item.id, { data: { split: split ? on : null, ...(split && sums ? { shares: sums } : d.shares ? { shares: null } : {}) } }); did(split ? `“${item.title}” is split ${sums ? how === 'parts' ? 'by parts ' : 'by amount ' : ''}between ${listOf(on.map(called))}` : `“${item.title}” isn’t split any more`, c); } catch (e) { say(failed(e).message); } onClose();
  };
  return <Sheet of="money" title="Who shares it?" onClose={onClose} footer={<Button kind="go" disabled={same || on.length === 1 || placed?.ok === false} onClick={save}>{split ? 'Split it' : 'Don’t split it'}</Button>}><Stack>
    <span hidden data-shape="p" /><Text>{`“${item.title}” is ${cost(d.amount)}. InFlite keeps count of who owes whom.`}</Text>
    <Rows>{people.map((p) => <TickRow key={p} label={names.full(p)} detail={!on.includes(p) ? 'Not in it' : placed?.ok === false ? '' : how === 'parts' && split ? `${count(parts[p] ?? 1, 'part')}, ${cost(of(p))}` : cost(of(p))} on={on.includes(p)} onChange={(v) => set((x) => people.filter((q) => q === p ? v : x.includes(q)))} />)}</Rows>
    {split && <Choice label="How it’s split" value={how} onChange={setHow} options={[{ value: 'even', label: 'Evenly' }, { value: 'parts', label: 'By parts' }, { value: 'amount', label: 'By amount' }]} />}
    {split && how === 'parts' && <Rows>{on.map((p) => <Row key={p} wrap title={names.full(p)} end={<Stepper label={`${names.full(p)}, parts`} value={parts[p] ?? 1} onChange={(n) => setParts((x) => ({ ...x, [p]: n }))} step={1} min={1} max={1000} unit={['part', 'parts']} />} />)}</Rows>}
    {split && how === 'amount' && on.map((p) => <AmountField key={p} label={names.full(p)} currency={d.currency} value={amounts[p] ?? null} onChange={(v) => setAmounts((x) => ({ ...x, [p]: v }))} placeholder={placed?.ok ? `${cost(of(p))}, what’s left` : ''} />)}
    {placed && <Text live tone={placed.ok ? 'mut' : 'bad'}>{placed.say}</Text>}
    {on.length === 1 && <Text size={2} tone="mut" live>Tick at least two people, or none to stop splitting it.</Text>}</Stack></Sheet>;
}

/* ---- where two people stand ---- */
/** "Tom owes you £12", "You owe Tom £12", "You and Tom are even". */
export const standing = (name: string, of: Pick<Between, 'amount' | 'currency'>) => { const cost = money(of.amount, of.currency); return of.amount === 0 ? withName(`You and ${name}`, 'are even') : of.amount > 0 ? withName(name, `owes you ${cost}`) : `You owe ${withName(name, cost)}`; };
export function BetweenSheet({ of, onClose }: { of: Between; onClose: () => void }) {
  const names = useNames(), { may } = useSpaces(), mine = me.value?.account ?? '', name = names.of(of.who), open = of.bills.filter((b) => !b.bill.readonly && may(b.bill.space));
  const settle = () => { try { const all = open.map((b) => items.change(b.bill.id, { data: { owed: (() => { const left = settledUp(b.bill, mine, of.who); return left.length ? left : null; })() } })); say(withName(`You and ${name}`, 'are settled up'), () => { void (async () => { for (const c of all) await items.undo(c); })(); }); } catch (e) { say(failed(e).message); } onClose(); };
  return <Sheet of="money" title={standing(name, of)} onClose={onClose} footer={open.length > 0 ? <Button kind="go" onClick={settle}>Settled up</Button> : undefined}><Stack><span hidden data-shape="c" />
    <Rows>{of.bills.map((b) => <Row key={b.bill.id} wrap title={b.bill.title} detail={`${b.amount > 0 ? name.includes(',') ? 'Their' : `${name}’s` : 'Your'} share: ${withName((b.amount > 0) === (b.bill.data.amount < 0) ? 'you' : name, b.bill.data.amount > 0 ? 'got it' : 'paid')}`} end={<Text as="span" size={2} num>{money(b.amount, of.currency)}</Text>} />)}</Rows>
    <Text size={2} tone="mut">{open.length < of.bills.length ? 'Some of these are in a space you can only look at, so someone else there has to settle them.' : 'InFlite doesn’t move money. Pay each other however you usually do, then say it’s settled.'}</Text></Stack></Sheet>;
}
