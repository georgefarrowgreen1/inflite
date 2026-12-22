// Splitting a bill between the people it's shared with, and where two of them stand.
import { useState } from 'preact/hooks';
import { Button, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { did, failed, items, me } from '../../data.ts';
import { useNames } from '../../parts/names.ts'; import { TickRow } from '../../parts/pick.tsx'; import { useSpaces } from '../../parts/where.tsx'; import { listOf, money } from '../../parts/words.ts';
import { sharesOf } from './shares.ts'; import { settledUp, type Between, type Cash } from './sums.ts';

/* ---- who shares it ---- */
export function SplitSheet({ item, people, onClose }: { item: Cash; people: string[]; onClose: () => void }) {
  const names = useNames(), had = item.data.split ?? [], [on, set] = useState<string[]>(had.length ? had.filter((x) => people.includes(x)) : people), shares = on.length ? sharesOf(item.data.amount, on) : [], same = [...on].sort().join() === [...had].sort().join();
  const save = () => { try { const c = items.change(item.id, { data: { split: on.length > 1 ? on : null } }); did(on.length > 1 ? `“${item.title}” is split between ${listOf(on.map((x) => x === me.peek()?.account ? 'you' : names.of(x)))}` : `“${item.title}” isn’t split any more`, c); } catch (e) { say(failed(e).message); } onClose(); };
  return <Sheet title="Who shares it?" onClose={onClose} footer={<Button kind="go" disabled={same || on.length === 1} onClick={save}>{on.length > 1 ? 'Split it' : 'Don’t split it'}</Button>}><Stack>
    <Text>{`“${item.title}” is ${money(item.data.amount, item.data.currency)}. It’s split evenly between everyone ticked, and InFlite keeps count of who owes whom.`}</Text>
    <Rows>{people.map((p) => { const s = shares.find((x) => x.who === p); return <TickRow key={p} label={names.full(p)} detail={s ? money(s.amount, item.data.currency) : 'Not in it'} on={on.includes(p)} onChange={(v) => set((x) => people.filter((q) => q === p ? v : x.includes(q)))} />; })}</Rows>
    {on.length === 1 && <Text size={2} tone="mut" live>Tick at least two people, or none to stop splitting it.</Text>}</Stack></Sheet>;
}

/* ---- where two people stand ---- */
export function BetweenSheet({ of, onClose }: { of: Between; onClose: () => void }) {
  const names = useNames(), { may } = useSpaces(), mine = me.value?.account ?? '', name = names.of(of.who), open = of.bills.filter((b) => !b.bill.readonly && may(b.bill.space));
  const settle = () => { try { const all = open.map((b) => items.change(b.bill.id, { data: { owed: (() => { const left = settledUp(b.bill, mine, of.who); return left.length ? left : null; })() } })); say(`You and ${name} are settled up`, () => { void (async () => { for (const c of all) await items.undo(c); })(); }); } catch (e) { say(failed(e).message); } onClose(); };
  return <Sheet title={of.amount === 0 ? `You and ${name} are even` : of.amount > 0 ? `${name} owes you ${money(of.amount, of.currency)}` : `You owe ${name} ${money(of.amount, of.currency)}`} onClose={onClose} footer={open.length > 0 ? <Button kind="go" onClick={settle}>Settled up</Button> : undefined}><Stack>
    <Rows>{of.bills.map((b) => <Row key={b.bill.id} wrap title={b.bill.title} detail={`${b.amount > 0 ? `${name}’s` : 'Your'} share: ${(b.amount > 0) === (b.bill.data.amount < 0) ? 'you' : name} ${b.bill.data.amount > 0 ? 'got it' : 'paid'}`} end={<Text as="span" size={2} num>{money(b.amount, of.currency)}</Text>} />)}</Rows>
    <Text size={2} tone="mut">{open.length < of.bills.length ? 'Some of these are in a space you can only look at, so someone else there has to settle them.' : 'InFlite doesn’t move money. Pay each other however you usually do, then say it’s settled.'}</Text></Stack></Sheet>;
}
