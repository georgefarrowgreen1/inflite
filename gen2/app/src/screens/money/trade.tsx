// Writing down a buy or a sale, and changing or taking off one that's there. It's only ever written down: nothing is bought.
import { useState } from 'preact/hooks';
import { AmountField, Button, Field, Line, Sheet, Stack, Text, type Amount } from '@inflite/ui';
import { did, failed, items, newId } from '../../data.ts';
import { useNow } from '../../parts/now.ts'; import { dateName, dayAt, isDay, money } from '../../parts/words.ts';
import { unitsFrom } from './forms.ts';
import { cameTo, inPence, many, penceMeant, pooled, priceSaid, short, splitName, tooMany, tradesPatch, typedMany, withTrade, type Trade } from './trades.ts';
import type { Cash } from './sums.ts';

/** What one cost. A price that was meant in pence is asked about, and until that's answered it's `unsure`. */
export function useEach(first: Amount, now: number | null, quoted: string) { const [price, set] = useState<Amount>(first), [meant, say] = useState<number | null>(null), pence = typeof price === 'number' && price !== meant ? penceMeant(price, now, quoted) : null; return { price, set, say, pence, now, quoted, unsure: pence !== null || price === 'unclear' }; }
export const EachField = ({ of: e, label = 'Price each', hint, use = true, onEnter }: { of: ReturnType<typeof useEach>; label?: string; hint?: string; /** offers what it sells for now */ use?: boolean; onEnter?: () => void }) => <Stack gap={2}><AmountField label={label} value={e.price} onChange={e.set} currency={e.quoted} price hint={hint} onEnter={onEnter} />
  {e.pence !== null ? <div role="status"><Stack gap={2}><Text>{`Did you mean ${inPence(e.pence)}?`}</Text><Line gap={2}><Button onClick={() => e.set(e.pence)}>{`Yes, ${inPence(e.pence)}`}</Button><Button onClick={() => e.say(e.price as number)}>{`No, ${priceSaid(e.price as number, e.quoted)}`}</Button></Line></Stack></div> : use && e.now !== null && e.price === null && <Line><Button onClick={() => e.set(e.now)}>{`Use ${priceSaid(e.now, e.quoted)}`}</Button></Line>}</Stack>;

/** `was`: the one being changed. `now` is what one sells for, in `quoted`, when that's known. */
export function TradeSheet({ item, sale: selling = false, was, now, quoted, onClose }: { item: Cash; sale?: boolean; was?: Trade; now: number | null; quoted: string; onClose: () => void }) {
  const { today, zone } = useNow(), d = item.data, made = dayAt(zone, item.created), sale = was ? (was.units ?? 0) < 0 : selling, start = was?.id === 'start', first = useState({ units: was?.units === undefined ? '' : typedMany(Math.abs(was.units)), price: was?.price ?? null as Amount, on: was?.on ?? today })[0];
  const [units, setUnits] = useState(first.units), [on, setOn] = useState(first.on), each = useEach(first.price, now, quoted), { price } = each, [tried, tryIt] = useState(false), [error, no] = useState(''), [leaving, leave] = useState(false), [id] = useState(() => was?.id ?? newId('key'));
  const n = unitsFrom(units), dayWrong = !isDay(on) ? 'Choose a day.' : on > today ? 'That day hasn’t come yet.' : '', okay = n !== null && !dayWrong && price !== 'unclear';
  const next: Trade | null = okay ? { id, on, units: sale ? -n : n, ...(typeof price === 'number' ? { price } : {}) } : null, list = next && withTrade(d, next, made, quoted), over = list && short(list, d.trades), left = list && pooled(list).units, cost = next && cameTo(next, quoted), closed = !next || !!over || each.unsure;
  const name = start ? 'What you had before' : was ? sale ? 'This sale' : 'This buy' : sale ? 'Add a sale' : 'Add a buy';
  const close = () => { if (!leaving && (units !== first.units || price !== first.price || on !== first.on)) leave(true); else onClose(); };
  const save = () => { if (closed || !list) return tryIt(true); try { did(was ? `“${item.title}” is changed` : `${sale ? 'Sale' : 'Buy'} written down: ${many(n!)} of “${item.title}”`, items.change(item.id, { data: tradesPatch(d, list, quoted) })); onClose(); } catch (e) { no(failed(e).message); } };
  const off = () => { const rest = (d.trades ?? []).filter((t) => t.id !== was!.id); try { did(rest.length || !d.symbol ? 'It’s taken off' : `There are no buys of “${item.title}” left, so you’re only following it`, items.change(item.id, { data: tradesPatch(d, rest, quoted) })); onClose(); } catch (e) { no(failed(e).message); } };
  // (taking off a buy can leave a later sale short, which is said where it can be put right)
  const lone = was && (d.trades ?? []).filter((t) => t.id !== was.id), broken = lone && short(lone, d.trades);
  const needed = broken && <Text size={2} tone="mut">{`It can’t be ${was.times === undefined ? 'removed' : 'taken off'} while a sale needs it: ${many(broken.sale.units ?? 0)} sold on ${dateName(broken.sale.on, today)}.`}</Text>;
  if (leaving) return <Sheet of="money" title="Leave without saving?" onClose={() => leave(false)} footer={<><Button onClick={() => leave(false)}>Keep going</Button><Button kind="bad" onClick={onClose}>Leave</Button></>}><Text>What you’ve typed won’t be kept.</Text></Sheet>;
  if (was?.times !== undefined) return <Sheet of="money" title={`Split ${splitName(was.times)}`} onClose={onClose} footer={<Button kind="bad" disabled={!!broken} onClick={off}>Take it off</Button>}><Stack><Text>{`Each one became ${many(was.times)}. Take it off if that didn’t happen to yours.`}</Text>{needed}{error && <Text tone="bad" live>{error}</Text>}</Stack></Sheet>;
  return <Sheet of="money" title={name} onClose={close} footer={<>{was && <Button glyph="bin" disabled={!!broken} onClick={off}>Remove</Button>}<Button kind="go" disabled={(tried || !!over || each.unsure) && closed} onClick={save}>{was ? 'Save' : sale ? 'Add the sale' : 'Add the buy'}</Button></>}><Stack>
    {error && <Text tone="bad" live>{error}</Text>}
    <Field label="How many" value={units} onInput={(v) => { setUnits(v); no(''); }} inputMode="decimal" autoFocus={!was} error={tried && n === null ? 'How many? Write it as a number, like 40 or 10.5.' : undefined} onEnter={save} />
    <EachField of={each} hint="Leave it empty if you don’t know." use={!start} onEnter={save} />
    <Field label={start ? 'Since' : 'Day'} type="date" max={today} value={on} onInput={setOn} error={dayWrong && (tried || on !== first.on) ? dayWrong : undefined} />
    {over ? <Text tone="bad" live>{tooMany(over, today)}</Text> : next && !each.unsure && <Text live>{`${cost === null ? '' : `${many(n!)} at ${priceSaid(price as number, quoted)} is ${money(cost, quoted)}. `}You’d have ${many(left!)}.`}</Text>}
    {needed}
    <Text size={2} tone="mut">{`This only writes it down. Nothing is ${sale ? 'sold' : 'bought'}.`}</Text></Stack></Sheet>;
}
