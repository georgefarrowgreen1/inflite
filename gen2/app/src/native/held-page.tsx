// Investments, for the app to draw from 14 on. It asks for what the web's own page does (../screens/money/invest.tsx), as often, changes the same things, and opens the same sheets. An app from before is left to that page, as it was.
import { useEffect, useState } from 'preact/hooks';
import { Row, Rows, Sheet, say as pass } from '@inflite/ui';
import { failed, items, kept, me, online, useRoute, type Read } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { kinds, pathOf, useKinds } from '../screens/money/add.tsx';
import { AGAINST, ORDERS, inOrder, knowing, manySaid, placed, soldSaid, undatedIn, type Order, type Span } from '../screens/money/held.ts';
import { actionsHere, often, useAgain, useCan, useDetail, useWorth } from '../screens/money/invest.tsx';
import { soldOf, watchingOf, type Answer, type Holding } from '../screens/money/sums.ts';
import { older } from './bits.ts';
import { ALONE, MIXES, SPANS, heldPaper, placeIn, type Held, type Market, type MixBy } from './deep-held.ts';
import { FIRST, MONEY, MORE } from './held-bits.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { over as open } from './money.tsx';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

/** Whether every amount is dots, as they've chosen for Money (./held-bits.ts, `veiled`). */
export const isHidden = (): boolean => !!me.value?.day?.off?.includes('money');
const Investments: Maker = (p) => deep14() ? <Whole {...p} /> : <Not say={p.say} wait={false} />;
export default Investments;
function Whole(p: MakerProps) { const m = useRoute('money.get', {}); return m.data ? <One {...p} m={m.data} of={m} /> : <Until {...p} of={m} what="Your investments" up={MONEY} />; }
/** Until there's anything of Money to go by, and when it can't be read. */
export function Until({ say, of, what, up }: Pick<MakerProps, 'say'> & { of: Read<Answer>; what: string; up: { href: string; label: string } }) { usePaper(say, of.error && !of.waiting ? lost(what, of.error, online.value, { up }) : undefined, { [AGAIN]: () => of.refresh() }); return null; }

/** Which of those with no day they mean to say it of. */
function Undated({ all, shut }: { all: Holding[]; shut: () => void }) { return <Sheet of="money" title="When you bought them" onClose={shut}><Rows>{all.map((h) => <Row key={h.key} wrap title={h.name} detail={manySaid(h.units, h.symbol)} onOpen={() => { shut(); open({ is: 'own', id: h.item!.id }); }} />)}</Rows></Sheet>; }

function One({ at, say, m, of }: MakerProps & { m: Answer; of: Read<Answer> }) {
  const clock = useNow(), { today } = clock, can = useCan(), detail = useDetail(), shell = useShellSaid(at), w = useWorth(m), { inv } = w, watching = watchingOf(m), sold = soldOf(m), may = (h: Holding) => !!h.item && can(h.item); useAgain(of, often([...w.all, ...watching], !!inv?.stale));
  const [by, order] = useState<Order>('worth'), [upTo, more] = useState(FIRST), [moving, move] = useState(false), [over, span] = useState<Span>('month'), [beside, put] = useState<Market | null>(null), [mix, mixed] = useState<MixBy>('holding');
  useEffect(() => { void kept.get<Order>('money.order').then((o) => { if (o && Object.hasOwn(ORDERS, o)) order(o); }).catch(() => {}); }, []);
  const some = w.all.some((h) => h.value !== null), read = useRoute('money.worth', some ? { query: { range: over, ...(beside ? { with: beside } : {}) } } : null, { hold: true, fresh: 60e3 }), d = read.data; useAgain(read, d?.stale ? 30e3 : 0);
  const paid = useRoute('money.income', sold.length ? {} : null, { fresh: 60e3 }), finding = useKinds(w.all.filter((h) => h.value).map((h) => h.symbol), mix === 'kind'), all = inOrder(w.all, by), undated = undatedIn(w.all, d?.left ?? [], can), here = actionsHere(m, open);
  const o: Held = {
    hidden: isHidden(), online: online.value, today, notes: [...shell, ...older(of, online.value, clock)], adds: here.map((a, i) => ({ id: `here:${i}`, label: a.label, ...(a.glyph ? { glyph: a.glyph } : {}), ...(a.on === undefined ? {} : { on: a.on }) })), total: w.total, priced: w.priced, none: w.none, ...(w.move ? { moved: w.move.said } : {}), since: w.since,
    all, by, detail, href: pathOf, may, upTo, moving: moving && by === 'own', over, beside, ...(d ? { worth: d } : read.error && !read.waiting ? { trouble: read.error.code === 'offline' ? 'What it’s been worth comes when you’re online.' : read.error.message } : {}), ...(beside && d && !read.stale && !d.against ? { unbeside: d.stale ? 'late' : 'few' } : {}), undated,
    facts: knowing(w.all, m.isa, today, kinds.value), mix, finding, kinds: kinds.value, watching, credit: inv?.credit, rates: inv?.rates,
    sold: sold.map((i) => { const x = soldSaid(i, (paid.data?.got ?? []).filter((g) => g.item === i.id).reduce((n, g) => n + g.amount, 0), today); return { id: i.id, title: i.title, href: pathOf({ item: i, symbol: '' }), detail: x.detail, said: x.said }; }), ...(paid.error && !paid.data ? { paid: paid.error.code === 'offline' ? 'What they paid you comes when you’re online.' : paid.error.message } : {}),
  };
  const does: Does = {
    [AGAIN]: () => { void of.refresh(); void read.refresh(); }, ...Object.fromEntries(here.map((a, i) => [`here:${i}`, () => a.onPick?.()])), holding: () => open({ is: 'add', form: 'holding' }), follow: () => open({ is: 'follow' }),
    ...Object.fromEntries((Object.keys(ORDERS) as Order[]).map((to) => [`by:${to}`, () => { order(to); move(false); void kept.set('money.order', to).catch(() => {}); }])), reorder: () => move(true), moved: () => move(false), more: () => more(upTo + MORE), first: () => more(FIRST),
    move: (v) => { const cut = v?.lastIndexOf(':') ?? -1; if (cut < 0) return; const to = placeIn(o, Number(v!.slice(cut + 1))); try { for (const { id, order } of placed(all, v!.slice(0, cut), to, can)) items.change(id, { data: { order } }); } catch (e) { pass(failed(e).message); } },
    span: (v) => { if (SPANS.some((s) => s.id === v)) span(v as Span); }, beside: (v) => { if (v === ALONE) put(null); else if (v && Object.hasOwn(AGAINST, v)) put(v as Market); }, mixed: (v) => { if (MIXES.some((x) => x.id === v)) mixed(v as MixBy); },
    undated: () => undated.length === 1 ? open({ is: 'own', id: undated[0]!.item!.id }) : sheet((shut) => <Undated all={undated} shut={shut} />), ...Object.fromEntries(watching.flatMap((h) => h.item ? [[`own:${h.item.id}`, () => open({ is: 'own', id: h.item!.id })]] : [])),
  };
  usePaper(say, heldPaper(o), does); return null;
}
