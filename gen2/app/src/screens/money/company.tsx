// One company, fund or anything else with a price: what it's done, and what's yours of it. At /money/held/<its item>, or /money/company?symbol= for
// one that's nobody's yet. One that was only written down, with no price of its own, is here too.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Detail, Facts, Figure, Figures, Label, Line, Move, Range, ReadChart, Reads, Row, Rows, Select, Sheet, Stack, Text, Waiting, Why, say, type MenuItem } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { did, failed, items, kept, me, online, useRoute } from '../../data.ts'; import { closePane, go, useTitle } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { Failed, Gone, Ready } from '../../parts/state.tsx'; import { Kept, LookOnly, MoveSheet, useWhyNot } from '../../parts/where.tsx'; import { Because, History } from '../../parts/why.tsx'; import { ago, coins, count, dateName, dayAt, money } from '../../parts/words.ts';
import { HoldingSheet, follow, learn, pathOf, spent } from './add.tsx'; import { AlertSheet, alertSaid, ownAlert } from './alert.tsx'; import { useAgain } from './invest.tsx'; import { FormSheet } from './sheets.tsx'; import { TradeSheet } from './trade.tsx';
import { EXPLAINED, accountOf, boughtIn, gainOf, manySaid, moveSaid, partOf, priceLine, pricedSaid, sidePrice, whatSaid, type Over } from './held.ts';
import { askew, cameTo, many, ordered, pooled, priceSaid, quotedOf, short, splitAsk, splitName, splitPatch, tradeSaid, type Trade } from './trades.ts';
import { ageSaid, holdingsOf, isCash, isSold, watchingOf, type Answer, type Cash, type Holding } from './sums.ts';

export type Told = AnswerOf<'money.company'>; type Doing = { is: 'buy' | 'sell' | 'change' | 'own' | 'alert' | 'share' | 'history' | 'remove' } | { is: 'trade'; id: string };
export default function Company({ id, symbol }: { id?: string; symbol?: string }) {
  const all = useRoute('money.get', {}), wants = symbol?.trim().toUpperCase();
  return <Ready of={all} what="This investment" lines={6}>{(m) => {
    const x = whichOf(m, id, wants, !online.value); if (!x) return <Gone what="That investment" href="/money/held" back="Go to Investments" />; const { item, of, every, symbol: symbolOf } = x;
    return symbolOf ? <Priced key={symbolOf} m={m} item={item} of={of} all={every} symbol={symbolOf} /> : <Written item={item!} of={of} all={every} />;
  }}</Ready>;
}

/** Which of theirs it is, by its item or else by its symbol, and everything they hold. Null: there's no such one, and nothing to look up. */
export function whichOf(m: Answer, id: string | undefined, wants: string | undefined, away: boolean): { item?: Cash; of?: Holding; every: Holding[]; symbol?: string } | null {
  const mine = m.kept.filter(isCash).filter((i) => i.data.kind === 'holding' || i.data.kind === 'watch'), item = id ? mine.find((i) => i.id === id) : wants ? mine.filter((i) => i.data.symbol === wants).sort((a, b) => Number(isSold(a)) - Number(isSold(b)) || Number(b.data.kind === 'holding') - Number(a.data.kind === 'holding'))[0] : undefined, symbol = item ? item.data.symbol : wants;
  if (!item && !wants) return null; const every = holdingsOf(m, away); return { item, symbol, every, of: [...every, ...watchingOf(m)].find((h) => item ? h.item?.id === item.id : h.symbol === symbol) };
}

/* ---- what every one of them has ---- */
/** What taking one away is asked with, and doing it. */
export const removeAsk = (item: Cash) => { const held = item.data.kind === 'holding'; return { title: held ? `Remove ${item.title}?` : `Stop following ${item.title}?`, label: held ? 'Remove it' : 'Stop following', detail: `${held ? 'It goes from your investments, with what you’ve bought and sold of it. If you’ve sold it all, add a sale instead, and what it paid you is kept.' : 'It goes from what you follow, with any alert on it.'}${item.space === 'me' ? '' : ' It goes for everyone who shares it.'} You can undo it afterwards.` }; };
export const removeIt = (item: Cash): void => { try { did(item.data.kind === 'holding' ? `“${item.title}” is removed` : `You’re not following “${item.title}” any more`, items.remove(item.id)); closePane(); } catch (e) { say(failed(e).message); } };
/** Follows one that isn't theirs, and goes to it. False: it couldn't be. */
export const followIt = (symbol: string, c: Told | undefined): boolean => { try { const n = follow({ symbol, name: c?.name ?? symbol, quoted: c?.quoted }); go(pathOf({ item: n, symbol }), { replace: true, still: true }); return true; } catch (e) { say(failed(e).message); return false; } };
/** The sheets, and what's behind its menu. */
function useDoing(item: Cash | undefined, now: number | null, quoted: string, symbolIs: string, name: string, /** what it's known to be sold in */ sells?: string | null) {
  const [doing, set] = useState<Doing | null>(null), fixed = useWhyNot(item), older = item?.source === 'gen1-markets', shut = () => set(null), held = item?.data.kind === 'holding', symbol = item?.data.symbol, own = item ? boughtIn(item.data, quoted) : quoted, each = own === quoted ? now : null;
  const remove = () => { removeIt(item!); shut(); }, asks = item && doing?.is === 'remove' ? removeAsk(item) : undefined, trade = doing?.is === 'trade' ? item?.data.trades?.find((t) => t.id === doing.id) : undefined;
  const more: MenuItem[] = !item ? [] : [...(fixed || !held || isSold(item) ? [] : [{ label: 'Change', glyph: 'edit' as const, onPick: () => set({ is: 'change' }) }]), ...(fixed || older ? [] : [{ label: 'Share with a space', glyph: 'people' as const, onPick: () => set({ is: 'share' }) }]), { label: 'Its history', glyph: 'clock', onPick: () => set({ is: 'history' }) }, ...(fixed ? [] : [{ label: held ? 'Remove' : 'Stop following', glyph: 'bin' as const, onPick: () => set({ is: 'remove' }) }])];
  const sheet = !doing ? null : doing.is === 'own' ? <HoldingSheet item={item} pick={item ? undefined : { symbol: symbolIs, name }} now={now} sells={sells} onClose={shut} onDone={(id) => { if (!item) go(pathOf({ item: { id }, symbol: symbolIs }), { replace: true, still: true }); }} /> : !item ? null
    : doing.is === 'buy' || doing.is === 'sell' ? <TradeSheet item={item} sale={doing.is === 'sell'} now={each} quoted={own} onClose={shut} /> : doing.is === 'trade' ? trade ? <TradeSheet key={trade.id} item={item} was={trade} now={each} quoted={own} onClose={shut} /> : null
    : doing.is === 'change' ? symbol ? <HoldingSheet item={item} now={now} sells={sells} onClose={shut} /> : <FormSheet form="holding" item={item} onClose={shut} /> : doing.is === 'alert' ? <AlertSheet item={item} now={now} quoted={quoted} sells={sells} onClose={shut} /> : doing.is === 'share' ? <MoveSheet item={item} onClose={shut} /> : doing.is === 'history' ? <Past item={item} onClose={shut} />
    : <Sheet of="money" title={asks!.title} onClose={shut} footer={<><Button onClick={shut}>Keep it</Button><Button kind="bad" onClick={remove}>{asks!.label}</Button></>}><Text>{asks!.detail}</Text></Sheet>;
  return { set, fixed, older, more, sheet };
}
export function Past({ item, onClose }: { item: Cash; onClose: () => void }) { const of = useRoute('items.get', { params: { id: item.id } }); return <Sheet of="money" title="Its history" onClose={onClose}><Ready of={of} what="Its history" empty={(d) => !d.history.length} none={<Text>Nothing has changed since it was added.</Text>}>{(d) => <History entries={d.history} label={null} few={20} onUndone={() => { void of.refresh(); }} />}</Ready></Sheet>; }

/* ---- one with a price ---- */
function Priced({ m, item, of, all, symbol }: { m: Answer; item?: Cash; of?: Holding; all: Holding[]; symbol: string }) {
  const { now, zone, today } = useNow(), read = useRoute('money.company', { query: { symbol } }), c = read.data, d = item?.data, price = c?.price ?? of?.price ?? null, quoted = c?.quoted ?? of?.quoted ?? (d ? quotedOf(d) : 'GBP'), session = c?.session ?? of?.session, stale = c?.stale ?? of?.stale ?? false, at = c?.at ?? of?.at ?? null, old = stale && (!at || now - Date.parse(at) > 9e5), name = item?.title ?? of?.name ?? c?.name ?? symbol;
  const { set, fixed, older, more, sheet } = useDoing(item, price, quoted, symbol, name, c?.quoted ?? of?.quoted), owned = d?.kind === 'holding' || (!item && !!of && of.units > 0), sold = !!item && isSold(item), theirs = owned && !sold && of, buyable = !c || (c.kind !== 'index' && c.kind !== 'currency'), made = item ? dayAt(zone, item.created) : today;
  useAgain(read, stale ? 30e3 : session === 'open' || session === 'delayed' ? 60e3 : 0); useTitle(name); useEffect(() => { if (c) void learn(c.symbol, c.kind); }, [c?.symbol, c?.kind]);
  // (one that isn't theirs is all the source's to say: with nothing from it there's nothing to show)
  if (!c && !item && !of) return read.error && !read.waiting ? spent(read.error) ? <Detail title={symbol}><Text live>{read.error.message}</Text></Detail> : <Failed error={read.error} what={symbol} onRetry={() => { void read.refresh(); }} /> : <Waiting lines={6} label="Getting its price" />;
  const wrong = item && short(d?.trades ?? []), explained = c && EXPLAINED[c.kind];
  return <><Detail title={name} lead={c ? whatSaid({ ...c, symbol }) : symbol} more={more}>
    <Stack gap={4}>
      <Stack gap={1}><Figures><Figure main value={price === null ? c || !online.value || read.error && !read.waiting ? 'No price' : 'One moment' : priceSaid(price, quoted)}>{price === null ? !online.value ? 'Its price comes when you’re online' : c ? undefined : read.error ? read.error.message : 'Getting its price' : `${pricedSaid(at, old, now, zone, true)}${old ? '' : session === 'delayed' ? ', delayed 15 minutes' : session === 'shut' ? '. Its market is shut' : ''}`}</Figure></Figures>
        {c && c.change !== null && price !== null && <Move by={c.change} said={moveSaid(c.change, c.percent, quoted, at, now, zone)} />}</Stack>
      {item && !fixed && !older && c && <SplitAsked item={item} splits={c.splits} made={made} quoted={boughtIn(item.data, quoted)} name={name} />}
      {wrong && <Banner tone="bad">{askew(wrong, today)}</Banner>}
      <Drawn symbol={symbol} quoted={quoted} trades={d?.trades} open={session === 'open' || session === 'delayed'} />
      {!owned && !fixed && <Line>{!item && <Button kind="go" onClick={() => followIt(symbol, c)}>Follow</Button>}{buyable && <Button onClick={() => set({ is: 'own' })}>I own this</Button>}</Line>}
      {(theirs || sold) && <Yours of={of} item={item} all={all} sold={sold} price={price} quoted={quoted} act={!item || fixed ? null : older ? <Button onClick={() => set({ is: 'change' })}>Change</Button> : <><Button kind={sold ? undefined : 'go'} onClick={() => set({ is: 'buy' })}>Add a buy</Button>{!sold && <Button onClick={() => set({ is: 'sell' })}>Add a sale</Button>}</>} />}
      {older && !fixed && <Text size={2} tone="mut">This is still kept in the older InFlite. How many you have and what they cost can be changed here, and the rest of it once your investments have moved.</Text>}
      {!item && of && <Text size={2} tone="mut">This comes from the older InFlite, and is changed there until your investments have moved.</Text>}
      {!!d?.trades?.length && <Trades all={d.trades} quoted={boughtIn(d, quoted)} onOpen={fixed || older ? undefined : (id) => set({ is: 'trade', id })} />}
      {c && c.year && c.year.high > c.year.low && <Ranges c={c} />}
      {c?.dividend || (owned && item) ? <Paying c={c} item={owned ? item : undefined} units={of?.units ?? 0} quoted={quoted} /> : null}
      {item && !sold && (ownAlert(item) || (!older && (!fixed || item.space !== 'me'))) && <div><Label>Alert</Label><Rows><Row wrap title={alertSaid(ownAlert(item), quoted) ?? 'No alert on it'} detail={older ? 'The older InFlite tells you of it, and it’s changed there until your investments have moved.' : fixed ? 'Only people who can change this can have an alert on it.' : ownAlert(item) ? 'Only you’re told. Press it to change it.' : 'Be told when it moves a lot in a day, or goes past a price.'} onOpen={fixed || older ? undefined : () => set({ is: 'alert' })} /></Rows></div>}
      <News symbol={symbol} />
      {explained && <Why title={explained[0]}>{explained[1]}</Why>}
      {item && <><Because item={item} /><LookOnly item={item} /><Kept item={item} /></>}
      <Text size={2} tone="mut">{[c?.credit, 'InFlite shows prices. It doesn’t give advice, and never buys or sells.'].filter(Boolean).join(' ')}</Text>
    </Stack></Detail>{sheet}</>;
}

/* ---- its line ---- */
const OVER: { value: Over; label: string }[] = [{ value: 'day', label: 'A day' }, { value: 'week', label: 'A week' }, { value: 'month', label: 'A month' }, { value: 'year', label: 'A year' }, { value: 'five', label: 'Five years' }];
function Drawn({ symbol, quoted, trades, open }: { symbol: string; quoted: string; trades?: Trade[]; open: boolean }) {
  const { now, zone } = useNow(), [over, set] = useState<Over>('month'), read = useRoute('money.chart', { query: { symbol, range: over } }, { hold: true, fresh: 60e3 }), d = read.data, line = d && priceLine(d, over, now, zone, trades), top = d?.points.length ? Math.max(...d.points.map((p) => p.price)) : 0; useAgain(read, d?.stale ? 30e3 : over === 'day' && open ? 60e3 : 0);
  // (a slip of half a per cent shouldn't look like a cliff)
  return <Stack gap={3}><Select label="Over" value={over} onChange={set} options={OVER} />{!line ? read.error && !read.waiting ? <Text size={2} tone="mut">{read.error.code === 'offline' ? 'What its price has done comes when you’re online.' : read.error.message}</Text> : <Waiting lines={3} label="Getting what its price has done" /> : line.points.length < 2 ? <Text size={2} tone="mut">{over === 'day' ? 'There’s nothing to draw for today. Some things are only priced once a day.' : 'There’s nothing to draw for that long.'}</Text>
    : <ReadChart key={over} label="What its price has done" points={line.points} first={line.points.length - 1} summary={line.summary} names={over === 'day' && d.before !== null ? ['Its price', 'The last close'] : undefined} format={sidePrice(quoted)} least={top * .02} marks={line.marks} table={{ head: [over === 'day' ? 'Time' : 'Day', 'Price'] }} />}</Stack>;
}

/* ---- what's theirs ---- */
function Yours({ of, item, all, sold, price, quoted, act }: { of?: Holding; item?: Cash; all: Holding[]; sold: boolean; price: number | null; quoted: string; act: ComponentChildren }) {
  const d = item?.data, each = d?.each !== undefined && (d.quoted ?? quoted) === quoted ? d.each : null, gain = of && !sold ? gainOf({ ...of, price: of.live ? of.price ?? price : null, quoted }, each) : null, account = accountOf(d), made = d?.trades?.length ? pooled(d.trades).made : null, part = partOf(of, all);
  const facts: [string, ComponentChildren][] = sold ? [['You have', 'None now'], ...(made === null ? [] : [['Selling them', <Move by={made} said={made ? `Made ${made > 0 ? '' : 'a loss of '}${priceSaid(made, quoted)}` : 'Came out even'} />] as [string, ComponentChildren]])]
    : [['You have', `${manySaid(of!.units, of!.symbol)}${account ? `. ${account}` : ''}`], ['Worth', of!.value === null ? 'Known once it has a price' : `${coins(of!.value, of!.currency)}${part ? `, ${part.replace('Under', 'under')} of all you hold` : ''}`], ...(each !== null ? [['Average', `${priceSaid(each, quoted)} each`] as [string, string]] : of!.cost !== undefined ? [['Cost', money(of!.cost, of!.currency)] as [string, string]] : []), ...(gain ? [['Since you bought', <Gain of={gain} />] as [string, ComponentChildren]] : []), ...(of!.back ? [['Dividends', `${coins(of!.back, of!.currency)} so far`] as [string, string]] : []), ...(made ? [['Made by selling', `${made < 0 ? '−' : ''}${priceSaid(made, quoted)}`] as [string, string]] : [])];
  return <div><Label>Yours</Label><Stack gap={3}><Facts items={facts} />{!sold && of!.value !== null && gain === null && !!act && <Text size={2} tone="mut">It isn’t written down what they cost, so there’s no saying what they’ve made.</Text>}{act && <Line>{act}</Line>}</Stack></div>;
}
/** How it has done: in what it's sold in, coloured, and under that quietly in theirs. */
const Gain = ({ of }: { of: NonNullable<ReturnType<typeof gainOf>> }) => <><Move by={of.by} said={of.said} />{of.also && <Text size={2} tone="mut">{of.also}</Text>}</>;
function Trades({ all, quoted, onOpen }: { all: Trade[]; quoted: string; onOpen?: (id: string) => void }) {
  const { today } = useNow(), [more, show] = useState(false), list = ordered(all).reverse(), seen = more ? list : list.slice(0, 6);
  return <div><Label>Buys and sales</Label><Rows>{seen.map((t) => { const n = cameTo(t, quoted); return <Row key={t.id} wrap title={tradeSaid(t, quoted)} detail={`${t.id === 'start' ? 'Since ' : ''}${dateName(t.on, today)}`} onOpen={onOpen && (() => onOpen(t.id))} end={n === null ? undefined : <Text as="span" size={2} num>{money(n, quoted)}</Text>} />; })}</Rows>{list.length > seen.length && <Button kind="plain" onClick={() => show(true)}>{`Show all ${list.length}`}</Button>}</div>;
}
/** A split since they bought it changes how many they have, which only they can say. No is remembered on this device. */
export function useSplit(item: Cash | undefined, splits: Told['splits'], made: string, quoted: string, name: string): { says: string; yes: () => void; no: () => void } | null {
  const { today } = useNow(), [no, set] = useState<Record<string, string[]> | null>(null); useEffect(() => { void kept.get<Record<string, string[]>>('money.splits').catch(() => undefined).then((x) => set(x ?? {})); }, []);
  const ask = item && no && splitAsk(item.data, made, splits, today, no[item.id]); if (!ask) return null; const own = ownAlert(item), told = own && (own.above !== undefined || own.below !== undefined);
  const yes = () => { try { did(`You have ${many(ask.now)} now${told ? `, and the prices in your alert are ${ask.times >= 1 ? `divided by ${many(ask.times)}` : 'changed to match'} too` : ''}`, items.change(item.id, { data: splitPatch(item.data, ask, made, quoted, me.value?.account ?? '') })); } catch (e) { say(failed(e).message); } };
  return { says: `${name} split ${splitName(ask.times)} on ${dateName(ask.on, today)}. Did your ${many(ask.was)} become ${many(ask.now)}?`, yes, no: () => { const next = { ...no, [item.id]: [...no[item.id] ?? [], ask.on] }; set(next); void kept.set('money.splits', next).catch(() => {}); } };
}
function SplitAsked({ item, splits, made, quoted, name }: { item: Cash; splits: Told['splits']; made: string; quoted: string; name: string }) {
  const ask = useSplit(item, splits, made, quoted, name); return ask && <Banner action={<Line gap={2}><Button onClick={ask.yes}>Yes</Button><Button onClick={ask.no}>No</Button></Line>}>{ask.says}</Banner>;
}

/* ---- what's known of it ---- */
function Ranges({ c }: { c: Told }) {
  // (the part shares its width out by these, and does it wrong for anything under one)
  const by = 1000 / (c.year!.high - c.year!.low), side = (n: number) => priceSaid(+(n / by).toPrecision(4), c.quoted), mark = c.price === null ? undefined : c.price * by; return <div><Label>Range</Label><Stack gap={3}>{([['A day', c.day], ['A year', c.year]] as const).map(([label, r]) => r && r.high > r.low && <div key={label}><Text size={2} tone="mut">{label}</Text><Range low={r.low * by} high={r.high * by} from={r.low * by} to={r.high * by} format={side} mark={mark} label="Now" /></div>)}</Stack></div>;
}
function Paying({ c, item, units, quoted }: { c?: Told; item?: Cash; units: number; quoted: string }) {
  const { today } = useNow(), read = useRoute('money.income', item ? {} : null, { fresh: 60e3 }), next = read.data?.coming.filter((x) => x.item === item?.id && x.on >= today).sort((a, b) => a.on < b.on ? -1 : 1)[0], pays = read.data?.payers.find((x) => x.item === item?.id), v = c?.dividend, got = read.data?.got.filter((x) => x.item === item?.id) ?? []; if (!v && !next && !got.length) return null;
  const facts: [string, string][] = [...(v ? [['Last one', `${priceSaid(v.each, quoted)} a share, on ${dateName(v.last, today)}`] as [string, string]] : []), ...(next ? [['Next one', `About ${coins(next.amount, 'GBP')}, around ${dateName(next.on, today)}`] as [string, string]] : []), ...(v ? [['Over a year', `${priceSaid(v.year, quoted)} a share${pays && pays.year > 0 && units > 0 ? `, ${coins(pays.year, 'GBP')} for yours` : ''}`] as [string, string]] : []), ...(c?.price && v ? [['Of its price', `${(v.year / c.price * 100).toFixed(1)}% a year`] as [string, string]] : [])];
  return <div><Label end={item && got.length > 0 && <Button kind="plain" href="/money/income">All your dividends</Button>}>Dividends</Label><Stack gap={2}><Facts items={facts} />{(next || v) && <Text size={2} tone="mut">{next ? 'The next one goes by what it paid last year. Nobody has promised it.' : 'That’s what it has paid, and no promise of what it will.'}</Text>}</Stack></div>;
}
/** Only where there's any to give: where there isn't, or it isn't answering, nothing's said of it. Each opens its own page, beside this one. */
function News({ symbol }: { symbol: string }) {
  const { now, zone } = useNow(), read = useRoute('money.news', { query: { symbol } }, { fresh: 6e5 }), all = read.data?.offered ? read.data.stories : []; if (!all.length) return null; const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  return <div><Label>News</Label><Reads all={all.slice(0, 6).map((s) => ({ title: s.title, href: s.url, detail: `${s.by}${s.also.length ? `, and ${count(s.also.length, 'other')}` : ''}. ${ago(s.at, now, zone)}. Opens ${host(s.url)}` }))} />{read.data!.credit && <Text size={2} tone="mut">{read.data!.credit}</Text>}</div>;
}

/* ---- one that was only written down ---- */
function Written({ item, of, all }: { item: Cash; of?: Holding; all: Holding[] }) {
  const { now, zone } = useNow(), { set, fixed, more, sheet } = useDoing(item, null, item.data.currency, '', item.title), d = item.data, value = of?.value ?? d.amount, gain = of && gainOf(of, null), account = accountOf(d), part = partOf(of, all); useTitle(item.title);
  return <><Detail title={item.title} lead="Written down by hand" more={more}><Stack gap={4}><Figures><Figure main value={money(value, d.currency)}>{ageSaid(of?.at ?? null, now, zone, 'As you wrote it down')}</Figure></Figures>
    <Facts items={[['You have', `${manySaid(d.units ?? 0, '')}${account ? `. ${account}` : ''}`], ...(part ? [['Of what you hold', part] as [string, string]] : []), ...(d.cost !== undefined ? [['Cost', money(d.cost, d.currency)] as [string, string]] : []), ...(gain ? [['Since you bought', <Gain of={gain} />] as [string, ComponentChildren]] : [])]} />
    {!fixed && <Line><Button glyph="edit" onClick={() => set({ is: 'change' })}>Change</Button></Line>}{!fixed && <Text size={2} tone="mut">It has no price of its own, so it’s worth what you last wrote. If it’s traded, change it and give its symbol, and InFlite follows its price.</Text>}<Because item={item} /><LookOnly item={item} /><Kept item={item} /></Stack></Detail>{sheet}</>;
}
