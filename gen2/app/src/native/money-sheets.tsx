// Money's own sheets in the iPhone app (from 14): one bill, subscription, payment or account, and the payments that come round. What's on each is made here and kept for the app (./near-over.ts), and what's opened from it (changing it, who
// shares it, its earlier payments, what it was for) is the web's own sheet for that, read into one of the app's shapes.
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Sheet, say as pass } from '@inflite/ui';
import { did, failed, items, me, useRoute } from '../data.ts';
import { putBack } from '../parts/acts.tsx';
import { AddSheet } from '../parts/add.tsx';
import { faceOf } from '../parts/faces.ts';
import { useNames } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { putBy, stopBy, usePurse2 } from '../parts/purse.ts';
import { goesSaid, removedSaid } from '../parts/removed.ts';
import { keptAs } from '../parts/rights.ts';
import { changedSaid, stillNews } from '../parts/said.ts';
import { MoveSheet, useSpaces, useWhyNot } from '../parts/where.tsx';
import { count, dateName, dayAt, money } from '../parts/words.ts';
import { savingFacts } from '../screens/money/accounts.tsx';
import { paidSaid } from '../screens/money/before.ts';
import { everySaid, keyOf, named, useComing } from '../screens/money/coming.tsx';
import { formOf } from '../screens/money/forms.ts';
import { PastSheet, daysSaid, usePast } from '../screens/money/past.tsx';
import { bySaid, putting } from '../screens/money/said.ts';
import { FormSheet, byOf, cameTo, linesAs, nowOn, type Lines, type Open } from '../screens/money/sheets.tsx';
import { SortSheet, useSort } from '../screens/money/sort.tsx';
import { SplitSheet } from '../screens/money/split.tsx';
import { ageSaid, isCash, type Answer, type Cash } from '../screens/money/sums.ts';
import { deep14 } from './here.ts';
import type { Does } from './made.ts';
import { hides, hiding, showing } from './money-bits.ts';
import { roundPaper } from './money-inner.ts';
import { letGo, linePaper, pairOf } from './money-line.ts';
import { keepOwn } from './near-over.ts';
import type { Page } from './page-bits.ts';
import { picOf } from './wires.tsx';

/** What the app draws of a sheet that's all its own. Counted, so that it's looked at again once any of it has changed. */
function Kept({ name, page, does }: { name: string; page: Page; does: Does }) {
  const paper = hides() ? hiding(page) : page, text = JSON.stringify(paper), n = useRef({ text, is: 0 }); if (n.current.text !== text) n.current = { text, is: n.current.is + 1 };
  useLayoutEffect(() => keepOwn(name, { set: () => paper, does: { ...does, ...showing } })); return <span data-near={name} data-n={n.current.is} hidden />;
}
/** A change, and what went wrong with it. */
const tries = (f: () => void) => { try { f(); } catch (e) { pass(failed(e).message); } };

type Doing = '' | 'change' | 'split' | 'share' | 'past' | 'sort';
function OwnLine({ item, paid, past, onClose }: Lines) {
  const [doing, set] = useState<Doing>(past ? 'past' : ''), names = useNames(), form = formOf(item);
  if (doing === 'change') return form ? <FormSheet form={form} item={item} onClose={onClose} /> : <AddSheet kind="bill" item={item} onClose={onClose} />;
  if (doing === 'split') return <SplitSheet item={item} people={names.members(item.space)} onClose={onClose} />; if (doing === 'share') return <MoveSheet item={item} onClose={onClose} />; if (doing === 'past') return <PastSheet item={item} onClose={onClose} />; if (doing === 'sort') return <SortSheet id={item.id} onClose={onClose} />;
  return <Sheet of="money" title={item.title} onClose={onClose}><Drawn item={item} paid={paid} onClose={onClose} open={set} /></Sheet>;
}
function Drawn({ item, paid, onClose, open }: Pick<Lines, 'item' | 'paid' | 'onClose'> & { open: (d: Doing) => void }) {
  const { zone, now, today } = useNow(), fixed = useWhyNot(item), { spaces, may } = useSpaces(), names = useNames(), mine = me.value?.account ?? '', d = item.data, form = formOf(item), bill = d.kind === 'bill' || d.kind === 'subscription', people = names.members(item.space), shared = (d.split?.length ?? 0) > 1, into = d.amount > 0;
  const { is: sort } = useSort(form === 'payment' ? item : null), had = usePast(item).data, { purse } = usePurse2(bill && !fixed), by = bill && !fixed ? byOf(purse, item.id) : null, last = bill && !fixed ? cameTo(item, had?.kept) : null, b = item.because, kept = (had?.kept ?? []).map((k) => ({ payment: k.payment as Cash, on: k.on }));
  const pair = d.split?.length === 2 ? pairOf(d.split, mine) : null, whose = item.owner && item.owner !== mine ? names.of(item.owner) : undefined, pics = Object.fromEntries(people.map((p) => [p, picOf(faceOf(p))]));
  const page = linePaper({ item, form, today, mine, fixed, face: { id: item.id, name: item.title }, people: people.map((id) => ({ id, name: names.full(id), ...(pics[id] ? { pic: pics[id] } : {}) })), names: names.full, ...(d.paid ? { paidOn: dayAt(zone, d.paid) } : {}),
    ...(form === 'account' ? { from: ageSaid(item.allDay ? `${item.allDay}T12:00:00.000Z` : item.updated, now, zone) } : {}), saves: savingFacts(item, today), ...(form === 'payment' ? { sort: sort === undefined ? undefined : sort?.label ?? null } : {}), ...(paid ? { pay: into ? shared ? 'I got it' : 'It’s come' : 'I’ve paid it' } : {}),
    others: paid && shared ? people.filter((p) => p !== mine).map((id) => ({ id, label: `${names.full(id)} ${into ? 'got it' : 'paid it'}` })) : [], share: spaces.some((s) => s.kind !== 'private' && s.members.length > 1 && may(s.id)), ...(last === null ? {} : { last: money(last, d.currency) }), ...(by && purse ? { by: { text: bySaid(by, purse.currency), on: putting(by) } } : {}),
    past: kept.slice(0, 60).map((k) => ({ id: k.payment.id, title: daysSaid(k, today), detail: k.payment.title, amount: money(k.payment.data.amount, k.payment.data.currency) })), pastSaid: kept.length ? paidSaid(kept, today) : '', maybe: had?.maybe.length ?? 0,
    ...(stillNews(b, now) ? { why: { text: changedSaid(b, zone, now, whose), undo: !!b.undo && !!b.journal && !fixed } } : {}), seen: keptAs(item, spaces, mine), goes: goesSaid(item) });
  const does: Does = { change: () => open('change'), who: () => open('split'), 'split:who': () => open('split'), share: () => open('share'), sort: () => open('sort'), past: () => open('past'), ...(paid ? { pay: () => { paid(mine); onClose(); } } : {}),
    split: (at) => tries(() => { const to = pair && letGo(d, pair, at); if (!to || fixed || JSON.stringify(to.shares) === JSON.stringify(d.shares ?? null)) return; did(to.shares ? `“${item.title}” is split ${money(to.shares[0]!.amount!, d.currency)} and ${money(to.shares[1]!.amount!, d.currency)}` : `“${item.title}” is split evenly`, items.change(item.id, { data: { shares: to.shares } })); }),
    remove: () => { tries(() => did(removedSaid(`“${item.title}”`), items.remove(item.id))); onClose(); }, ...(last === null ? {} : { 'last:use': () => nowOn(item, last) }), ...(by && purse ? { 'by:do': () => putBy(purse, by.id), 'by:stop': () => stopBy(purse, by.id) } : {}), ...(b?.journal ? { 'why:undo': () => { void putBack(b.journal!); } } : {}) };
  for (const p of people) if (paid && p !== mine) does[`by:${p}`] = () => { paid(p); onClose(); };
  return <Kept name="line" page={page} does={does} />;
}
/** From here on a line of Money's is drawn by the app, wherever it's opened from. Said by each page that opens one. */
export const ownLines = (): void => { if (deep14()) linesAs(OwnLine); };

/** What comes round and isn't written down yet, each with what can be done about it. One that's to be changed as it's added takes this one's place. */
export function RoundSheet({ m: first, see, onClose }: { m: Answer; see: (o: Open) => void; onClose: () => void }) {
  const m = useRoute('money.get', {}).data ?? first, { today } = useNow(), had = useMemo(() => [...m.due, ...m.subscriptions].filter(isCash), [m]), { all, write, dismiss } = useComing(had, see), does: Does = {};
  for (const f of all) { const key = keyOf(f); does[`auto:${key}`] = () => write(f, true); does[`bill:${key}`] = () => write(f, false); does[`not:${key}`] = () => dismiss(f); }
  return <Sheet of="money" title="Payments that come round" onClose={onClose}><Kept name="round" does={does} page={roundPaper(all.map((f) => ({ key: keyOf(f), title: `${named(f.payee)}, ${money(f.amount, f.currency)} ${everySaid(f.repeat)}`, detail: `${count(f.payments.length, 'payment')} so far. The next looks like ${dateName(f.next, today)}.` })))} /></Sheet>;
}
