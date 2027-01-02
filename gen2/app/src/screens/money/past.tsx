// A bill's earlier payments, on its own sheet: what it's cost before, and those that look like it to say yes to. Nothing is
// ever put down as a bill's until someone has.
import { useState } from 'preact/hooks';
import { Button, Fold, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, failed, online, refresh, useRoute, type Change } from '../../data.ts';
import { putBack } from '../../parts/acts.tsx'; import { useNow } from '../../parts/now.ts'; import { TickRow } from '../../parts/pick.tsx'; import { NeedsConnection, Ready } from '../../parts/state.tsx'; import { count, dateName, money } from '../../parts/words.ts';
import { paidSaid } from './before.ts'; import { under, type Cash } from './sums.ts';

type Found = AnswerOf<'money.past'>; type Maybe = Found['maybe'][number];
const comesRound = (d: Cash['data']) => (d.kind === 'bill' || d.kind === 'subscription') && !!d.repeat && !!d.due;
export const usePast = (item: Cash) => useRoute('money.past', comesRound(item.data) ? { params: { id: item.id } } : null);
const cashOf = (m: { payment: Found['kept'][number]['payment'] }) => m.payment as Cash;
export const looksLike = (n: number) => `${count(n, 'earlier payment')} ${n === 1 ? 'looks' : 'look'} like`;
/** The day it was paid, and which day it was for when that's another. */
export const daysSaid = (m: { payment: Maybe['payment']; on: string }, today: string) => { const i = cashOf(m); return i.allDay && i.allDay !== m.on ? `${dateName(i.allDay, today)}, for ${dateName(m.on, today)}` : dateName(m.on, today); };

/** On a bill's sheet, once there's something to say. Without a connection it's what was last known, or nothing. */
export function Past({ item, onSee }: { item: Cash; onSee: () => void }) {
  const { data } = usePast(item), { today } = useNow(), [open, set] = useState(false); if (!data || (!data.kept.length && !data.maybe.length)) return null;
  const kept = data.kept.map((k) => ({ payment: cashOf(k), on: k.on }));
  return <Stack gap={2}>{data.maybe.length > 0 && <Rows><Row wrap title={`${looksLike(data.maybe.length)} this ${item.data.kind}`} end={<Button onClick={onSee} label={`See them: earlier payments that look like this ${item.data.kind}`}>See them</Button>} /></Rows>}
    {kept.length > 0 && <><Text>{paidSaid(kept, today)}</Text><Fold label="What it’s been before" open={open} onToggle={set}><Rows>{kept.map((k) => <Row key={k.payment.id} title={daysSaid(k, today)} detail={k.payment.title} href={`/item/${encodeURIComponent(k.payment.id)}`} end={<Text as="span" size={2} num>{money(k.payment.data.amount, k.payment.data.currency)}</Text>} />)}</Rows></Fold></>}</Stack>;
}

/** Those that look like it, ticked where the amount's the same. Where it isn't, it says how, and it's for them to tick. */
export function PastSheet({ item, onClose }: { item: Cash; onClose: () => void }) {
  // (what's been ticked is kept by payment, so nothing's lost when the list changes while it's looked at)
  const past = usePast(item), { today } = useNow(), [said, set] = useState<Record<string, boolean>>({}), [busy, wait] = useState(false), [error, no] = useState(''), all = past.data?.maybe;
  if (!all) return <Sheet of="money" title="Earlier payments" onClose={onClose}><Ready of={past} what="Its payments" lines={6}>{() => null}</Ready></Sheet>;
  const ticked = (m: Maybe) => said[m.payment.id] ?? !m.why, on = all.filter(ticked);
  const keep = async () => {
    if (busy || !on.length) return; wait(true); no('');
    try { const { kept, journal } = await call('money.past.keep', { params: { id: item.id }, body: { payments: on.map((m) => ({ id: m.payment.id, on: m.on })) } }); refresh((n) => /^(money|day|journal|items)\./.test(n)); onClose(); say(`${count(kept, 'earlier payment')} of “${item.title}” marked as paid`, () => { void putBack(journal); }); }
    catch (e) { const why = failed(e); no(why.message); wait(false); if (['changed_elsewhere', 'already_done', 'not_found', 'cannot'].includes(why.code)) void past.refresh(); }
  };
  return <Sheet of="money" title="Earlier payments" onClose={onClose} footer={all.length ? <Button kind="go" disabled={busy || !on.length || !online.value} onClick={() => { void keep(); }}>{busy ? 'Marking' : on.length ? `Mark ${on.length} as paid` : 'Mark as paid'}</Button> : undefined}><Stack><span hidden data-shape="c" />
    <Text>{all.length ? `${looksLike(all.length)} “${item.title}”. Tick the ones that were for it, and you’ll see what it’s cost before.` : `There’s nothing else here that looks like “${item.title}”.`}</Text>
    {error && <Text tone="bad" live>{error}</Text>}<NeedsConnection>Marking them needs a connection.</NeedsConnection>
    {all.length > 0 && <Rows>{all.map((m) => { const i = cashOf(m); return <TickRow key={i.id} label={`${money(i.data.amount, i.data.currency)}, ${daysSaid(m, today)}`} detail={under(i.title, m.why)} on={ticked(m)} onChange={(v) => set((x) => ({ ...x, [i.id]: v }))} />; })}</Rows>}</Stack></Sheet>;
}

/** After a bill that comes round is added: if there are payments that look like it, the receipt says so. Otherwise the one that's there stays, with its Undo.
 *  Only while it's still the last thing that happened: with no connection it can be hours before it's saved. */
export async function offerPast(c: Change, see: () => void): Promise<void> {
  const began = Date.now(); try { const { item } = await c.saved; if (item?.type !== 'money' || !comesRound(item.data)) return; const { maybe } = await call('money.past', { params: { id: item.id } }); if (maybe.length && Date.now() - began < 10_000) say(`Added. ${looksLike(maybe.length)} it`, see, 'See them'); } catch { /* it's on the bill's own sheet whenever they look */ }
}
