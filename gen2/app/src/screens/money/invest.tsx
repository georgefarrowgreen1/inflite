// Investments: what they come to, how that's moved, each of them, what they're made of, what's followed and what's been sold. What's open is beside it.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks'; import { signal } from '@preact/signals';
import { Beside, Button, Card, Choice, Empty, Figure, Figures, Fold, Label, Line, Menu, Mix, Move, Ordered, ReadChart, RoundButton, Row, Rows, Sheet, Stack, Stepped, Text, Valued, Waiting, say, type MenuItem } from '@inflite/ui';
import { call, failed, items, kept, me, online, refresh, useRoute, type Read } from '../../data.ts'; import { at, go } from '../../router.ts';
import { isOpen } from '../../parts/item.tsx'; import { sourceOf } from '../../parts/kinds.ts'; import { useNow } from '../../parts/now.ts'; import { whyNot } from '../../parts/rights.ts'; import { useSpaces } from '../../parts/where.tsx'; import { cap, count, dateName, money } from '../../parts/words.ts';
import { kinds, pathOf, useKinds } from './add.tsx'; import { AGAINST, ORDERS, accountOf, againstLine, drawnOf, inOrder, knowing, leftSaid, lineLeaves, manySaid, mixOf, percent, placed, pricedSaid, sinceSaid, standing, todaySaid, undrawn, worthLine, type Order, type Span } from './held.ts'; import { pooled, priceSaid } from './trades.ts';
import type { Open } from './sheets.tsx'; import { heldTotals, holdingsOf, soldOf, sumsSaid, under, watchingOf, type Answer, type Cash, type Holding } from './sums.ts';

/** Asks again every so often, for as long as someone can see it. */
export function useAgain(of: Pick<Read<unknown>, 'refresh'> | null, ms: number): void {
  const latest = useRef(of); latest.current = of; useEffect(() => { if (!ms) return; const t = setInterval(() => { if (document.visibilityState === 'visible' && online.peek()) void latest.current?.refresh(); }, ms); return () => clearInterval(t); }, [ms]);
}
/** How often prices are worth asking for: each minute while a market's open, sooner when some hadn't come, and otherwise not at all. */
const often = (all: Holding[], stale: boolean) => stale ? 30e3 : all.some((h) => h.session === 'open' || h.session === 'delayed') ? 60e3 : 0;
/** What they come to together: this device's own changes since, and what's only written down, are in it. */
function useWorth(m: Answer) {
  const { now, zone } = useNow(), all = holdingsOf(m, !online.value), inv = m.investments, { sums } = heldTotals(all), alone = !!inv && sums.length === 1 && sums[0]!.currency === inv.currency, { old, late } = inv ? standing(inv, all, now) : { old: false, late: false }, told = alone && sums[0]!.amount === inv.value, priced = inv && all.some((h) => h.price !== null || h.live && h.value !== null) ? `${pricedSaid(inv.priced, old, now, zone)}${late ? '. Some are still on their way' : ''}` : null;
  // (with nobody to ask, that nothing has moved today isn't known)
  return { all, inv, total: sumsSaid(sums, 'No prices yet'), move: told && priced && inv.priced && (inv.change || (!old && online.value)) ? { by: inv.change, said: todaySaid(inv.change, inv.value, inv.currency, inv.priced, now, zone) } : null, since: told ? sinceSaid(inv) : null, priced, none: !sums.length };
}

/* ---- one line ---- */
/** What's at the end of one that's owned: what it's worth, and how it has moved. */
function endOf(h: Holding) { return h.value === null ? <Valued quiet value={h.fresh ? online.value ? 'Getting its price' : 'No price yet' : 'No price just now'} /> : <Valued value={money(h.value, h.currency)} line={h.line}>{h.day !== null && (!!h.day || !h.stale) && <Move by={h.day} said={h.day ? percent(h.day) : undefined} />}</Valued>; }
function useDetail(): (h: Holding) => string { const { spaces } = useSpaces(), away = !online.value; return (h) => under(manySaid(h.units, h.symbol), accountOf(h.item?.data), h.item && sourceOf(h.item, spaces), h.fresh && h.symbol && away && 'Its price comes when you’re online'); }
const Held = ({ h, detail }: { h: Holding; detail: string }) => { const href = pathOf(h); return <Row wrap={h.fresh} title={h.name} detail={detail} href={href} on={isOpen(href)} end={endOf(h)} />; };

/** Whether they may change one, rather than only look at it. */
function useCan(): (i: Cash) => boolean { const { spaces } = useSpaces(); return (i) => !whyNot(i, spaces); }

/* ---- beside everything else in Money ---- */
export function Investments({ m, open }: { m: Answer; open: (o: Open) => void }) {
  const w = useWorth(m), detail = useDetail(); if (!w.all.length) return <div><Label>Investments</Label><Rows><Row wrap title={m.watching.length ? 'You’re only following' : 'No investments yet'} detail="Add what you hold, and see what it’s worth. Or follow something without owning it." href="/money/held" /></Rows></div>;
  return <div><Label end={<RoundButton glyph="plus" kind="plain" label="Add an investment" onClick={() => open({ is: 'add', form: 'holding' })} />}>Investments</Label><Stack gap={3}><Stack gap={1}><Figures><Figure value={w.total}>{w.priced ? `${w.priced.charAt(0).toLowerCase()}${w.priced.slice(1)}` : w.none ? 'nothing here has a price' : 'as you wrote it down'}</Figure></Figures>{w.move && <Move by={w.move.by} said={w.move.said} />}</Stack>
    <Rows>{w.all.slice(0, 3).map((h) => <Held key={h.key} h={h} detail={detail(h)} />)}</Rows><Button wide href="/money/held">{w.all.length > 3 ? `All ${w.all.length} of your investments` : 'All your investments'}</Button></Stack></div>;
}

/* ---- the whole of it ---- */
/** What can be done from here, behind the title. */
export function actionsHere(m: Answer | undefined, open: (o: Open) => void): MenuItem[] {
  // (while the older InFlite has any of what they hold, it's who tells them in the evening, and nothing would come from here)
  const on = asked.value ?? !!m?.plan.evening; return [{ label: 'Add an investment', glyph: 'plus', onPick: () => open({ is: 'add', form: 'holding' }) }, { label: 'Follow something', glyph: 'eye', onPick: () => open({ is: 'follow' }) }, ...(m && !m.older ? [{ label: 'Tell me each evening', glyph: on ? 'check' as const : 'bell' as const, on, onPick: () => { void evening(!on); } }] : [])];
}
/** What they've just chosen, until Money itself says so. */
const asked = signal<boolean | null>(null);
async function evening(on: boolean) {
  asked.value = on; try { await call('money.plan', { body: { evening: on } }); refresh((n) => n === 'money.get'); setTimeout(() => { asked.value = null; }, 5000); if (!on) return say('You won’t be told in the evenings any more'); const deaf = me.peek()?.off.includes('money'); say(deaf ? 'You’d be told on weekday evenings, but Money notifications are off' : 'You’ll be told on weekday evenings, once the markets have shut', deaf ? () => go('/settings/notifications') : undefined, deaf ? 'Change it' : undefined); }
  catch (e) { asked.value = null; say(failed(e).code === 'offline' ? 'This needs a connection. Try again when you’re online.' : failed(e).message); }
}
export function Everything({ m, of, open }: { m: Answer; of: Read<Answer>; open: (o: Open) => void }) {
  const { today } = useNow(), can = useCan(), w = useWorth(m), { all, inv } = w, watching = watchingOf(m), sold = soldOf(m), away = !online.value, mains = all.filter((h) => h.value !== null), left = all.filter((h) => h.value === null && !h.fresh).map((h) => h.name); useAgain(of, often([...all, ...watching], !!inv?.stale));
  if (!all.length && !watching.length && !sold.length) return <Empty title="No investments yet" action={<Line><Button kind="go" onClick={() => open({ is: 'add', form: 'holding' })}>Add an investment</Button><Button onClick={() => open({ is: 'follow' })}>Follow something</Button></Line>}>Add what you hold, and see what it’s worth. Or follow something without owning it.</Empty>;
  const more = <>
    <Knowing all={all} m={m} today={today} />
    {mains.length > 1 && <Made all={all} />}
    {watching.length > 0 && <div><Label end={<RoundButton glyph="plus" kind="plain" label="Follow something" onClick={() => open({ is: 'follow' })} />}>Watching</Label><Going><Rows>{watching.map((h) => { const href = pathOf(h); return <Row key={h.key} title={h.name} href={href} on={isOpen(href)} detail={h.price === null ? h.fresh ? away ? 'Its price comes when you’re online' : 'Getting its price' : 'No price just now' : under(priceSaid(h.price, h.quoted ?? 'GBP'), h.symbol)}
      end={<>{h.price !== null && h.day !== null && (!!h.day || !h.stale) && <Move by={h.day} said={h.day ? percent(h.day) : undefined} />}{h.item && can(h.item) && <RoundButton glyph="plus" kind="plain" label={`Say you’ve bought ${h.name}`} onClick={() => open({ is: 'own', id: h.item!.id })} />}</>} />; })}</Rows></Going></div>}
    {sold.length > 0 && <Sold all={sold} />}
    <Rows><Row wrap title="Dividends" detail="What they’ve paid you, and what may come" href="/money/income" /><Row wrap title="Looking ahead" detail="Twenty years, on your own figures" href="/money/ahead" /><Row wrap title="Your ISA" detail="What you’ve paid in this year, and what’s left" href="/money/isa" /></Rows></>;
  return <Stack gap={4}>{!all.length ? more : <Beside side={more}><Stack gap={4}>
    <Stack gap={2}><Figures><Figure main value={w.total}>{w.priced ?? (w.none ? `${count(all.length, 'investment')}, and no price yet for ${all.length === 1 ? 'it' : 'any of them'}` : 'As you wrote it down')}</Figure></Figures>
      {w.move && <Move by={w.move.by} said={w.move.said} />}{w.since && <Text>{w.since}</Text>}{!w.none && leftSaid(left) && <Text size={2} tone="mut">{leftSaid(left)!}</Text>}</Stack>
    {mains.length > 0 ? <Worth all={all} open={open}><Holdings all={all} /></Worth> : <Holdings all={all} />}
  </Stack></Beside>}
    <Text size={2} tone="mut">{[inv?.credit, inv?.rates && `Exchange rates are from ${dateName(inv.rates, today)}.`, all.some((h) => h.session === 'delayed') && 'Some prices are minutes behind.', 'InFlite shows prices. It doesn’t give advice, and never buys or sells.'].filter(Boolean).join(' ')}</Text>
  </Stack>;
}
/** The arrow keys go through a list, and what's open beside it follows. */
const Going = ({ children }: { children: ComponentChildren }) => <Stepped onAt={(href) => { if (at.peek().pane) go(href, { replace: true, still: true }); }}>{children}</Stepped>;

/* ---- the line ---- */
const SPANS = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }, { value: 'five', label: '5 years' }] as const;
/** The line, with each of them straight after it, and then what the line leaves out and why. */
function Worth({ all, open, children }: { all: Holding[]; open: (o: Open) => void; children: ComponentChildren }) {
  const { today } = useNow(), can = useCan(), [over, set] = useState<Span>('month'), [beside, put] = useState<keyof typeof AGAINST | null>(null), read = useRoute('money.worth', { query: { range: over, ...(beside ? { with: beside } : {}) } }, { hold: true, fresh: 60e3 }), d = read.data; useAgain(read, d?.stale ? 30e3 : 0);
  // (what they come to is in whichever currency the total is: only pounds, so far)
  const against = beside && d?.against, line = !d ? null : against ? againstLine(d.points, against, over, today) : worthLine(d.points, 'GBP', over, today), cost = !!line && 'cost' in line && line.cost, drawn = !!line && line.points.length > 1;
  // (what the older InFlite keeps is changed there until it has moved)
  const undated = all.filter((h) => h.item && h.symbol && h.item.source !== 'gen1-markets' && !h.item.data.trades?.length && !h.item.data.since && can(h.item) && d?.left.some((x) => x.name === h.name)), others = (d?.left ?? []).filter((x) => !undated.some((h) => h.name === x.name)), of = drawnOf(all, d?.left ?? []), [asking, ask] = useState(false), when = (h: Holding) => { ask(false); open({ is: 'own', id: h.item!.id }); };
  return <><Stack gap={3}><Choice label="How far back" value={over} onChange={set} options={[...SPANS]} />{!!line && line.points.length > 1 && d!.left.length > 0 && <Text size={2} tone="mut">{lineLeaves(d!.left)}</Text>}
    {!line ? read.error && !read.waiting ? <Text size={2} tone="mut">{read.error.code === 'offline' ? 'What it’s been worth comes when you’re online.' : read.error.message}</Text> : <Waiting lines={3} label="Working out what it’s been worth" /> : line.points.length < 2 ? <Text size={2} tone="mut">There’s nothing to draw yet: it starts from the day you bought something, or say you did.</Text>
      : <Card><ReadChart key={`${over} ${against ? beside : ''}`} label={against ? `Yours beside ${against.name}` : of} points={line.points} first={line.points.length - 1} summary={line.summary} names={against ? ['Yours', against.name] : cost ? [of, 'What you put in'] : undefined} format={against ? (n) => `${n < 0 ? '−' : ''}${+Math.abs(n).toFixed(1)}%` : (n) => money(Math.round(n), 'GBP')} table={{ head: ['Day', against ? 'Since the first day' : 'Worth'] }} /><Text size={2} tone="mut">{`Past days, not a promise of later ones.${against ? ' Dividends count in both, and money you put in or took out in neither.' : ''}`}</Text></Card>}
    {(drawn || beside) && <Line><Button pressed={!!beside} onClick={() => put(beside ? null : 'ISF.L')}>Against the market</Button></Line>}
    {beside && <Choice label="Which market" value={beside} onChange={put} options={(Object.keys(AGAINST) as (keyof typeof AGAINST)[]).map((value) => ({ value, label: AGAINST[value] }))} />}
    {beside && d && !read.stale && !d.against && <Text size={2} tone="mut" live>{d.stale ? 'That one’s still on its way.' : 'There isn’t enough here yet to set beside it.'}</Text>}</Stack>
    {children}
    {d && d.left.length > 0 && <Stack gap={2}>{undated.length > 0 && <Rows><Row wrap title={undated.length === 1 ? `Say when you bought ${undated[0]!.name}` : `Say when you bought ${undated.length} of these`} detail={`The line above can’t have ${undated.length === 1 ? 'it' : 'them'} in until you do.`} onOpen={() => { if (undated.length === 1) when(undated[0]!); else ask(true); }} /></Rows>}
      {undrawn(others).map((x) => <Text key={x} size={2} tone="mut">{x}</Text>)}</Stack>}
    {asking && <Sheet title="When you bought them" onClose={() => ask(false)}><Rows>{undated.map((h) => <Row key={h.key} wrap title={h.name} detail={manySaid(h.units, h.symbol)} onOpen={() => when(h)} />)}</Rows></Sheet>}</>;
}

/* ---- each of them ---- */
function Holdings({ all }: { all: Holding[] }) {
  const [by, set] = useState<Order>('worth'), detail = useDetail(), can = useCan(); useEffect(() => { void kept.get<Order>('money.order').then((o) => { if (o && Object.hasOwn(ORDERS, o)) set(o); }).catch(() => {}); }, []);
  const list = inOrder(all, by), pick = (o: Order) => { set(o); void kept.set('money.order', o).catch(() => {}); };
  const move = (key: string, to: number) => { try { for (const { id, order } of placed(list, key, to, can)) items.change(id, { data: { order } }); } catch (e) { say(failed(e).message); } };
  return <div><Label end={all.length > 1 && <Menu label={`In order of: ${ORDERS[by]}`} glyph="list" items={(Object.keys(ORDERS) as Order[]).map((o) => ({ label: ORDERS[o], on: o === by, glyph: o === by ? 'check' : undefined, onPick: () => pick(o) }))} />}>Holdings</Label>
    <Going>{by === 'own' ? <Ordered all={list.map((h) => ({ id: h.key, name: h.name, fixed: !h.item || !can(h.item), row: <Held h={h} detail={detail(h)} /> }))} onMove={move} /> : <Rows>{list.map((h) => <Held key={h.key} h={h} detail={detail(h)} />)}</Rows>}</Going></div>;
}
function Knowing({ all, m, today }: { all: Holding[]; m: Answer; today: string }) { const facts = knowing(all, m.isa, today, kinds.value); return !facts.length ? null : <div><Label>Worth knowing</Label><Rows>{facts.map((f) => <Row key={f} wrap title={f} href={/ISA/.test(f) ? '/money/isa' : undefined} />)}</Rows></div>; }
function Made({ all }: { all: Holding[] }) {
  const [by, set] = useState<'holding' | 'kind' | 'account'>('holding'), busy = useKinds(all.filter((h) => h.value).map((h) => h.symbol), by === 'kind'), mix = mixOf(all, by, kinds.value);
  return <div><Label>What it’s made of</Label><Stack gap={3}><Choice label="Shared out" value={by} onChange={set} options={[{ value: 'holding', label: 'By holding' }, { value: 'kind', label: 'By kind' }, { value: 'account', label: 'By account' }]} />{busy && <Text size={2} tone="mut" live>Finding out what each one is</Text>}<Mix label="What it’s made of" rows={mix.rows} rest={mix.rest} /></Stack></div>;
}

/* ---- what's been sold ---- */
/** Kept for what it paid them while it was theirs. That's only asked for once it's looked at. */
function Sold({ all }: { all: Cash[] }) {
  const [open, set] = useState(false), { today } = useNow(), paid = useRoute('money.income', open ? {} : null, { fresh: 60e3 });
  return <Fold label={`Sold, ${all.length}`} open={open} onToggle={set}><Going><Rows>{all.map((i) => { const p = pooled(i.data.trades ?? []), last = i.data.trades?.filter((t) => (t.units ?? 0) < 0).map((t) => t.on).sort().at(-1), got = (paid.data?.got ?? []).filter((x) => x.item === i.id).reduce((n, x) => n + x.amount, 0), quoted = i.data.quoted ?? i.data.currency, href = pathOf({ item: i, symbol: '' });
    return <Row key={i.id} wrap title={i.title} href={href} on={isOpen(href)} detail={under(last && `Sold ${dateName(last, today)}`, got > 0 && `Paid you ${money(got, 'GBP')} while you had it`) || 'You have none now'} end={p.made === null ? undefined : <Move by={p.made} said={p.made ? `${cap(p.made > 0 ? 'up' : 'down')} ${priceSaid(p.made, quoted)}` : 'Even'} />} />; })}</Rows></Going>{paid.error && !paid.data && <Text size={2} tone="mut">{paid.error.code === 'offline' ? 'What they paid you comes when you’re online.' : paid.error.message}</Text>}</Fold>;
}
