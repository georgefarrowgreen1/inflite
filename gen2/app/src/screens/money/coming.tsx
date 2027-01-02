// Payments that come round and aren't written down as a bill or a subscription, as core finds them. How many there are is said before it's opened.
import { useEffect, useState } from 'preact/hooks';
import { Button, Fold, Line, Row, Rows, Stack, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { did, failed, items, kept, useRoute } from '../../data.ts';
import { useNow } from '../../parts/now.ts'; import { count, dateName, money } from '../../parts/words.ts';
import { offerPast } from './past.tsx'; import type { Cash } from './sums.ts'; import type { Open } from './sheets.tsx';

type Found = AnswerOf<'money.regular'>['found'][number];
export const keyOf = (f: Found) => `${f.payee.toLowerCase()} ${f.currency} ${f.amount > 0 ? 'in' : 'out'}`;
/** A bank shouts some of them: "FILM CLUB" is said "Film club". */
export const named = (s: string) => s === s.toUpperCase() && /[A-Z]{4}/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s;
export const everySaid = (r: Found['repeat']) => { const n = r.interval ?? 1; return n === 1 ? `a ${r.every}` : `every ${n} ${r.every}s`; };
/** `had`: the bills and subscriptions there are. What's just been added is one of them before InFlite has looked for these again, or when it won't yet. */
export function useComing(had: Cash[], see?: (o: Open) => void) {
  const [not, no] = useState<string[] | null>(null), [done, add] = useState<string[]>([]), read = useRoute('money.regular', {}, { fresh: 6e5 }); useEffect(() => { void kept.get<string[]>('money.notthis').catch(() => undefined).then((x) => no(x ?? [])); }, []);
  const all = not && (read.data?.found ?? []).filter((f) => !not.includes(keyOf(f)) && !done.includes(keyOf(f)) && !had.some((i) => i.data.payee === f.payee && i.data.currency === f.currency && i.data.amount > 0 === f.amount > 0)), n = all?.length ?? 0;
  const write = (f: Found, auto: boolean) => { try { const c = items.make({ type: 'money', title: named(f.payee), data: { kind: auto ? 'subscription' : 'bill', amount: f.amount, currency: f.currency, payee: f.payee, due: f.next, repeat: f.repeat } }); add((x) => [...x, keyOf(f)]); did(`“${named(f.payee)}” is ${auto ? 'in your subscriptions' : 'a bill'}`, c); void c.saved.catch(() => add((x) => x.filter((k) => k !== keyOf(f)))); void offerPast(c, () => see?.({ is: 'item', id: c.id, past: true })); } catch (e) { say(failed(e).message); } };
  const dismiss = (f: Found) => { const was = not!, put = (x: string[]) => { no(x); void kept.set('money.notthis', x).catch(() => {}); }; put([...was, keyOf(f)].slice(-200)); say(`“${named(f.payee)}” won’t be asked about on this device`, () => put(was)); };
  return { all: all ?? [], write, dismiss, said: n ? `${count(n, 'payment')} ${n === 1 ? 'comes' : 'come'} round, and ${n === 1 ? 'isn’t' : 'aren’t'} written down` : '' };
}
/** `open`: each of them straight away, in a sheet of its own (the iPhone app's), and not behind how many there are. */
export function Coming({ had, see, open: straight }: { had: Cash[]; see: (o: Open) => void; open?: boolean }) {
  const { today } = useNow(), [open, set] = useState(false), { all, write, dismiss, said } = useComing(had, see); if (!all.length) return straight ? <Text>That’s all of them.</Text> : null;
  const each = <Stack gap={4}>{all.map((f) => <Stack key={keyOf(f)} gap={2}><Rows><Row wrap title={`${named(f.payee)}, ${money(f.amount, f.currency)} ${everySaid(f.repeat)}`} detail={`${count(f.payments.length, 'payment')} so far. The next looks like ${dateName(f.next, today)}.`} /></Rows><Line gap={2}><Button label={`Add as a subscription: ${named(f.payee)}`} onClick={() => write(f, true)}>Add as a subscription</Button><Button label={`It’s a bill: ${named(f.payee)}`} onClick={() => write(f, false)}>It’s a bill</Button><Button kind="plain" label={`Not this: ${named(f.payee)}`} onClick={() => dismiss(f)}>Not this</Button></Line></Stack>)}
    <Text size={2} tone="mut">These are worked out from the payments you’ve read in from statements.</Text></Stack>; return straight ? each : <Fold label={said} open={open} onToggle={set}>{each}</Fold>;
}
