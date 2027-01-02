// One investment or company, for the app to draw, theirs or not. It asks for what the web's own page does (../screens/money/company.tsx), changes it as that does, and opens its sheets.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { failed, me, online, useRoute } from '../data.ts'; import { putBack } from '../parts/acts.tsx'; import { useNames } from '../parts/names.ts'; import { useNow } from '../parts/now.ts'; import { keptAs } from '../parts/rights.ts'; import { changedSaid, stillNews } from '../parts/said.ts'; import { MoveSheet, useSpaces, useWhyNot } from '../parts/where.tsx'; import { dayAt } from '../parts/words.ts'; import { go } from '../router.ts';
import { HoldingSheet, learn, pathOf, spent } from '../screens/money/add.tsx'; import { AlertSheet, alertSaid, ownAlert } from '../screens/money/alert.tsx'; import { Past, followIt, removeAsk, removeIt, useSplit, whichOf } from '../screens/money/company.tsx'; import { boughtIn, type Over } from '../screens/money/held.ts'; import { useAgain } from '../screens/money/invest.tsx'; import { FormSheet } from '../screens/money/sheets.tsx'; import { isSold, type Answer } from '../screens/money/sums.ts'; import { TradeSheet } from '../screens/money/trade.tsx'; import { quotedOf } from '../screens/money/trades.ts';
import { older as aged } from './bits.ts'; import { veiled } from './held-bits.ts'; import { deep14 } from './here.ts'; import { SPANS, drawnOf, investPaper } from './invest-paper.ts'; import type { Does, MakerProps } from './made.ts'; import { openOut } from './out.ts'; import { AGAIN, lost } from './page-bits.ts'; import type { Part } from './paper.ts'; import type { PriceDrawn } from './parts-invest.ts'; import { sheet, usePaper, useShellSaid } from './wires.tsx';

const UP = { href: '/money/held', label: 'Investments' };
type Props = MakerProps & { symbol?: string };
/** (another company's at the same path, so until this one's known the page says it's opening, and never what was there before) */
export function Invested(p: Props) {
  const all = useRoute('money.get', {}), clock = useNow(), shell = useShellSaid(p.at), m = all.data; if (m) return <One {...p} m={m} notes={[...shell, ...aged(all, online.value, clock)]} again={all.refresh} />;
  return <Until say={p.say} error={all.waiting ? null : all.error} what="This investment" name={p.symbol} again={all.refresh} />;
}
function Until({ say, error, what, name, again }: Pick<Props, 'say'> & { error: Parameters<typeof lost>[1] | null; what: string; name?: string; again: () => unknown }) { usePaper(say, error ? lost(what, error, online.value, { up: UP }) : name ? { title: name, look: 'plain', up: UP, waiting: true, parts: [] } : undefined, { [AGAIN]: again }); return null; }

function One({ say, id, symbol: wants, m, notes, again }: Props & { m: Answer; notes: Part[]; again: () => Promise<void> }) {
  const clock = useNow(), { now, zone, today } = clock, x = whichOf(m, id, wants, !online.value), item = x?.item, of = x?.of, d = item?.data, symbol = x?.symbol ?? '', read = useRoute('money.company', symbol ? { query: { symbol } } : null), c = read.data, quoted = c?.quoted ?? of?.quoted ?? (d ? quotedOf(d) : 'GBP'), session = c?.session ?? of?.session, live = session === 'open' || session === 'delayed', stale = c?.stale ?? of?.stale ?? false;
  const [over, span] = useState<Over>('year'), chart = useRoute('money.chart', symbol ? { query: { symbol, range: over } } : null, { fresh: 60e3 }), news = useRoute('money.news', symbol ? { query: { symbol } } : null, { fresh: 6e5 }), held = d?.kind === 'holding', income = useRoute('money.income', symbol && held ? {} : null, { fresh: 60e3 }), [allNews, moreNews] = useState(false), [allTrades, moreTrades] = useState(false);
  // (what Investments is made of goes by what sort each is, as it's learnt here)
  useEffect(() => { if (c) void learn(c.symbol, c.kind); }, [c?.symbol, c?.kind]);
  useAgain(read, !symbol ? 0 : stale ? 30e3 : live ? 60e3 : 0); useAgain(chart, !symbol ? 0 : chart.data?.stale ? 30e3 : over === 'day' && live ? 60e3 : 0);
  const { spaces } = useSpaces(), names = useNames(), fixed = useWhyNot(item), because = item && stillNews(item.because, now) ? item.because : undefined, whose = item?.owner && item.owner !== me.value?.account ? names.of(item.owner) : undefined, noUndo = useWhyNot(because?.by === 'rule' && item ? { space: item.space } : item), older = item?.source === 'gen1-markets', name = item?.title ?? of?.name ?? c?.name ?? symbol, own = d ? boughtIn(d, quoted) : quoted, price = c?.price ?? of?.price ?? null, made = item ? dayAt(zone, item.created) : today;
  const split = useSplit(item && !fixed && !older && c ? item : undefined, c?.splits ?? [], made, own, name);
  // (the last there was stays while another's on its way, by its own days)
  const got = chart.data, line = useMemo(() => got && drawnOf(got, over, now, zone, d?.trades, own), [got, over, today, zone, d?.trades, own]), last = useRef<PriceDrawn | undefined>(undefined), followed = useRef(false); useEffect(() => { followed.current = false; }, [item?.id]); useEffect(() => { if (line) last.current = line; }, [line]);
  const none = got ? line ? undefined : over === 'day' ? 'There’s nothing to draw for today. Some things are only priced once a day.' : 'There’s nothing to draw for that long.' : chart.error && !chart.waiting ? chart.error.code === 'offline' ? 'What its price has done comes when you’re online.' : chart.error.message : undefined, shown = line ?? (none ? undefined : last.current);

  const each = own === quoted ? price : null, sells = c?.quoted ?? of?.quoted, stories = news.data?.stories ?? [], does: Does = {
    [AGAIN]: () => { void again(); void read.refresh(); void chart.refresh(); }, over: (v) => { if (SPANS.some((s) => s.id === v)) span(v as Over); }, 'news:all': () => moreNews(true), 'trades:all': () => moreTrades(true), ...Object.fromEntries(stories.map((s, i) => [`news:${i}`, () => { openOut(s.url); }])),
    // (pressed twice before the app has gone to it, it's still followed once)
    follow: () => { if (!followed.current) followed.current = followIt(symbol, c); }, 'split:yes': () => split?.yes(), 'split:no': () => split?.no(), 'because:undo': () => because?.journal ? putBack(because.journal) : undefined,
    own: () => sheet((shut) => <HoldingSheet item={item} pick={item ? undefined : { symbol, name }} now={price} sells={sells} onClose={shut} onDone={(made) => { if (!item) go(pathOf({ item: { id: made }, symbol }), { replace: true, still: true }); }} />),
    ...(item ? {
      buy: () => sheet((shut) => <TradeSheet item={item} now={each} quoted={own} onClose={shut} />), sell: () => sheet((shut) => <TradeSheet item={item} sale now={each} quoted={own} onClose={shut} />), ...Object.fromEntries((d?.trades ?? []).map((t) => [`trade:${t.id}`, () => sheet((shut) => <TradeSheet key={t.id} item={item} was={t} now={each} quoted={own} onClose={shut} />)])),
      change: () => sheet((shut) => symbol ? <HoldingSheet item={item} now={price} sells={sells} onClose={shut} /> : <FormSheet form="holding" item={item} onClose={shut} />), alert: () => sheet((shut) => <AlertSheet item={item} now={price} quoted={quoted} sells={sells} onClose={shut} />), share: () => sheet((shut) => <MoveSheet item={item} onClose={shut} />), history: () => sheet((shut) => <Past item={item} onClose={shut} />), remove: () => fixed ? pass(fixed) : removeIt(item),
    } : {}),
  };
  const error = !read.waiting && read.error || null, blank = !!symbol && !c && !item && !of;
  // (with Money hidden every amount is dots, as on the pages it's come to from)
  const hide = (page: ReturnType<typeof investPaper>) => veiled(page, deep14() && !!me.value?.day?.off?.includes('money'));
  usePaper(say, !x ? lost('That investment', { code: 'not_found', message: '' }, online.value, { up: UP }) : blank ? error ? spent(error) ? { title: symbol, says: error.message, look: 'plain', up: UP, parts: [] } : lost(symbol, error, online.value, { up: UP }) : { title: symbol, look: 'plain', up: UP, waiting: true, parts: [] } : hide(investPaper({
    ...(symbol ? {} : { written: true as const }), symbol, name, item, of, every: x.every, c, ...(error ? { trouble: failed(error).message } : {}), over, ...(shown ? { line: shown } : {}), ...(none ? { none } : {}), split: split?.says, income: income.data, news: news.data, allNews, allTrades, ...(because ? { because: { text: changedSaid(because, zone, now, whose), undo: !!because.undo && !!because.journal && !noUndo } } : {}),
    fixed, older, sold: !!item && isSold(item), alert: alertSaid(ownAlert(item), quoted), kept: item ? keptAs(item, spaces, me.value?.account ?? '') : '', ...(item ? { ask: removeAsk(item) } : {}), online: online.value, now, zone, today, notes: [...notes, ...(c ? aged(read, online.value, clock, 'price:again') : [])],
  })), { ...does, 'price:again': () => read.refresh() }); return null;
}
