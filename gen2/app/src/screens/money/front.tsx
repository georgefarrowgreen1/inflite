// The front of Money: what they have, what's coming up, where it all is, and what would fill in the rest. A part with nothing in it isn't there.
import { useEffect, useState } from 'preact/hooks'; import type { ComponentChildren } from 'preact';
import { Adds, Banner, Beside, Button, Card, DueRows, Earns, Glance, Glances, InOut, Label, Row, Rows, Stack, Text, Valued, Worth, WorthMark, type DueRow, type GlyphName, type ViewLight } from '@inflite/ui';
import { kept, me, useRoute } from '../../data.ts'; import { isOpen } from '../../parts/item.tsx'; import { lightOf } from '../../parts/lake.ts'; import { useNow } from '../../parts/now.ts'; import { whyNot } from '../../parts/rights.ts'; import { useSpaces } from '../../parts/where.tsx';
import { addDays, cap, count, dateName, dayAt, dayShort, daysFrom, money, monthName } from '../../parts/words.ts';
import { pathOf } from './add.tsx'; import { earning, growing, hasItCome, pounds, project, rateSaid, roughly, startOf, yearly } from './earn.ts'; import { leftSaid, manySaid } from './held.ts'; import { endOf, useWorth } from './invest.tsx'; import { AccountForm } from './accounts.tsx';
import { ageSaid, costAll, currenciesOf, dueNow, isCash, monthsOf, signed, sumsSaid, totals, under, type Answer, type Cash, type Sum } from './sums.ts'; import type { Open } from './sheets.tsx'; import { LeftCard } from './spent.tsx';

export const SHOWN = 6; const main = (all: Sum[]) => all[0]?.currency ?? 'GBP';

/** `acts`: how a bill is paid on its line. `extra`: what stands between people, and what comes round and isn't written down. */
export function Front({ m, open, acts, between, coming, statement }: { m: Answer; open: (o: Open) => void; acts: (i: Cash) => ComponentChildren; between: ComponentChildren; coming: ComponentChildren; statement: boolean }) {
  const accounts = m.kept.filter(isCash).filter((i) => i.data.kind === 'account'), w = useWorth(m);
  return <Beside side={<><Have accounts={accounts} w={w} open={open} /><Few m={m} accounts={accounts} /><Rest m={m} accounts={accounts} w={w} open={open} statement={statement} /></>}>
    <Whole accounts={accounts} w={w} /><LeftCard /><Asked accounts={accounts} /><ComingUp m={m} open={open} acts={acts} />{between}<Month m={m} open={open} />{coming}</Beside>;
}
type W = ReturnType<typeof useWorth>;

/* ---- all of it ---- */
/** The sky over it goes by the clock, and by how long the days are. */
const skyOf = (now: number, zone: string, today: string): ViewLight => { const l = lightOf(null, now, zone, today); return l === 'sunset' ? 'dusk' : l === 'dawn' || l === 'night' ? l : 'day'; };
/** What it all comes to, in words: null when there's nothing of it. (The iPhone app's own page says it too: ../../native/money.tsx) */
export function useWhole(accounts: Cash[], w: W) {
  const { now, zone, today } = useNow(), cash = totals(accounts.map((i) => ({ currency: i.data.currency, amount: i.data.amount }))), has = w.all.length > 0, read = useRoute('money.worth', has ? { query: { range: 'year' } } : null, { fresh: 6e5 }); if (!accounts.length && !has) return null;
  const all = totals([...cash, ...w.sums]), c = main(all), of = (x: Sum[]) => Math.max(0, x.find((s) => s.currency === c)?.amount ?? 0), here = of(cash), held = of(w.sums), left = w.all.filter((h) => h.value === null && !h.fresh).map((h) => h.name), one = accounts.length === 1 ? accounts[0]! : null, fund = w.all.length === 1 ? w.all[0]! : null;
  return { value: sumsSaid(all, '£0', true), deep: here + held ? has ? here / (here + held) : 1 : 0, ridge: read.data?.points.map((p) => ({ day: dateName(p.on, today), said: money(p.value, 'GBP'), value: p.value })), label: fund ? `What ${fund.name} has been worth, over a year` : 'What your investments have been worth, over a year', but: w.none && has ? 'Without your investments, which have no price just now' : leftSaid(left),
    land: has ? { name: fund?.name ?? 'Investments', value: accounts.length || !w.sums.length ? w.total : undefined, href: '/money/held', ...(w.move ? { by: w.move.by ?? 0, said: w.move.said } : {}) } : undefined, water: accounts.length ? { name: one?.title ?? 'Accounts', value: has ? sumsSaid(cash, '£0', true) : undefined, href: '/money/accounts', detail: one ? ageSaid(one.allDay ? `${one.allDay}T12:00:00.000Z` : one.updated, now, zone) : undefined } : undefined };
}
function Whole({ accounts, w }: { accounts: Cash[]; w: W }) {
  const { now, zone, today } = useNow(), x = useWhole(accounts, w); return x && <Worth name="Altogether" value={x.value} light={skyOf(now, zone, today)} deep={x.deep} ridge={x.ridge} label={x.label} land={x.land} water={x.water}>{x.but && <p>{x.but}</p>}</Worth>;
}
/** Interest that's due by now: whether it has come is theirs to say. */
export function useAsked(accounts: Cash[]): { i: Cash; ask: string }[] { const { zone, today } = useNow(), { spaces } = useSpaces(); return accounts.flatMap((i) => { const ask = whyNot(i, spaces) ? '' : hasItCome(i, i.allDay ?? dayAt(zone, i.updated), today); return ask ? [{ i, ask }] : []; }).slice(0, 2); }
function Asked({ accounts }: { accounts: Cash[] }) {
  const { today } = useNow(), [id, set] = useState(''), it = accounts.find((i) => i.id === id), all = useAsked(accounts);
  return <>{all.map(({ i, ask }) => <Banner key={i.id} action={<Button label={`Change the balance of ${i.title}`} onClick={() => set(i.id)}>Change the balance</Button>}>{`${i.title}. ${ask}`}</Banner>)}{it && <AccountForm item={it} day={today} onClose={() => set('')} />}</>;
}

/* ---- the next thirty days ---- */
/** One that's to pay, to come, or `taken` by itself, on its day. */
export function dueRow(i: Cash, today: string, open: (o: Open) => void, { act, taken, from, often }: { act?: ComponentChildren; taken?: boolean; from?: string | null; often?: string }): DueRow {
  const d = i.data.due, late = !!d && d < today, n = i.data.split?.length ?? 0, away = d ? daysFrom(today, d) : 0, when = away < 7 ? dayShort(d ?? today, today) : away < 60 ? `in ${away} days` : dateName(d!, today), day = !d ? 'No day on it' : late ? `${count(-away, 'day')} late` : i.data.amount > 0 ? `Comes ${when}` : taken ? `Taken ${when}` : cap(when);
  return { key: i.id, ...(d ? { month: monthName(d).slice(0, 3), n: Number(d.slice(8)), day: dateName(d, today) } : {}), late, title: i.title, detail: under(day, from, n > 1 && `Split between ${n}`), often, amount: money(i.data.amount, i.data.currency, { sign: i.data.amount > 0 }), more: i.data.amount > 0, onOpen: () => open({ is: 'item', id: i.id }), act };
}
/** What's to pay or to come in thirty days, soonest first. `ids`: the ones that are theirs to pay, rather than taken by itself. */
export function comingUp(m: Answer, today: string): { list: Cash[]; ids: Set<string>; out: Sum[] } {
  const till = addDays(today, 30), bills = dueNow(m), ids = new Set(bills.map((i) => i.id)), list = [...bills, ...m.subscriptions.filter(isCash).filter((i) => !ids.has(i.id) && i.data.due && i.data.due >= today)].filter((i) => !i.data.due || i.data.due <= till).sort((a, b) => (a.data.due ?? '9').localeCompare(b.data.due ?? '9'));
  return { list, ids, out: totals(list.filter((i) => i.data.amount < 0).map((i) => ({ currency: i.data.currency, amount: -i.data.amount }))) };
}
function ComingUp({ m, open, acts }: { m: Answer; open: (o: Open) => void; acts: (i: Cash) => ComponentChildren }) {
  const { today } = useNow(), [all, set] = useState(false), { list, ids, out } = comingUp(m, today); if (!list.length) return null;
  const rows = (all || list.length <= SHOWN + 1 ? list : list.slice(0, SHOWN)).map((i) => dueRow(i, today, open, ids.has(i.id) ? { act: acts(i) } : { taken: true }));
  return <div><Label end={out.length > 0 && list.length > 1 && <Text as="span" size={2} tone="mut" num>{`${sumsSaid(out)} to pay`}</Text>}>Coming up</Label><DueRows label="Coming up" rows={rows} foot={list.length > SHOWN + 1 && <Button kind="plain" wide expanded={all} onClick={() => set(!all)}>{all ? 'Show fewer' : `All ${list.length}`}</Button>} /></div>;
}

/* ---- where it is ---- */
function Have({ accounts, w, open }: { accounts: Cash[]; w: W; open: (o: Open) => void }) {
  const { now, zone } = useNow(); if (accounts.length < 2 && w.all.length < 2) return null; /* (the view has said it already) */ const more = w.all.length > 4 ? 3 : 4;
  return <div><Label>What you have</Label><Rows>{accounts.map((i) => <Row key={i.id} wrap lead={<WorthMark of={i.data.amount < 0 ? 'owed' : 'water'} glyph="money" />} title={i.title} detail={under(ageSaid(i.allDay ? `${i.allDay}T12:00:00.000Z` : i.updated, now, zone), i.data.interest && i.data.amount >= 0 && `${rateSaid(i.data.interest.rate)} interest`)} onOpen={() => open({ is: 'item', id: i.id })} end={<Valued value={signed(i.data.amount, i.data.currency)} />} />)}
    {w.all.slice(0, more).map((h) => { const href = pathOf(h); return <Row key={h.key} wrap lead={<WorthMark of="land" glyph="up" line={h.line} />} title={h.name} detail={h.units ? manySaid(h.units, h.symbol) : undefined} href={href} on={isOpen(href)} end={endOf(h)} />; })}
    {w.all.length > more && <Row title={`All ${w.all.length} of your investments`} href="/money/held" />}</Rows></div>;
}

/* ---- a glance ---- */
export function useFew(m: Answer, accounts: Cash[]) {
  const { today } = useNow(), cost = costAll(m.subscriptions.filter(isCash)), interest = earning(accounts).find((s) => s.currency === 'GBP')?.amount ?? 0, holds = !!m.investments?.holdings.length, r = useRoute('money.income', holds ? {} : null, { fresh: 6e5 }).data, paid = r ? yearly(r.payers) : 0, all = interest + paid, isa = m.isa, left = isa?.allowance ? isa.allowance - isa.paid : null;
  const from = r && startOf(m, r, me.value?.account ?? ''), ahead = from && project({ ...from, growth: growing(m.plan, r.growth), adding: m.plan.adding, reinvest: m.plan.reinvest }).income;
  const glances: { id: string; href: string; value: string; name: string; used?: number; line?: number[] }[] = [...(cost.month.length ? [{ id: 'subs', href: '/money/subscriptions', value: `${cost.about ? 'About ' : ''}${sumsSaid(cost.month)}`, name: 'a month in subscriptions' }] : []),
    ...(isa && isa.allowance && left !== null ? [{ id: 'isa', href: '/money/isa', value: `${pounds(Math.max(0, left))} left`, name: 'to put in ISAs this tax year', used: isa.paid / isa.allowance }] : []), ...(ahead ? [{ id: 'ahead', href: '/money/ahead', value: `About ${roughly(Math.round(ahead[20]! / 12))} a month`, name: `in dividends by ${Number(today.slice(0, 4)) + 20}, at this rate`, line: ahead }] : [])];
  return { glances, earns: all > 0 ? { value: `About ${roughly(all)} a year`, name: interest && paid ? 'coming in by itself' : interest ? 'in interest' : 'in dividends', parts: [...(interest ? [{ of: 'water' as const, name: 'Interest', value: roughly(interest), share: interest / all, href: '/money/accounts' }] : []), ...(paid ? [{ of: 'land' as const, name: 'Dividends', value: roughly(paid), share: paid / all, href: '/money/income' }] : [])] } : null };
}
function Few({ m, accounts }: { m: Answer; accounts: Cash[] }) {
  const { earns, glances } = useFew(m, accounts); return <>{earns && <Earns value={earns.value} name={earns.name} parts={earns.parts} />}{glances.length > 0 && <Glances>{glances.map((g) => <Glance key={g.id} href={g.href} value={g.value} name={g.name} used={g.used} line={g.line} />)}</Glances>}</>;
}

/* ---- this month ---- */
export function monthNow(m: Answer, today: string) {
  const currency = currenciesOf(m)[0], all = m.payments.filter(isCash); if (!currency || !all.length) return null; const x = monthsOf(m, currency, today).at(-1)!, top = Math.max(x.in, x.out), n = x.in - x.out;
  return { currency, all, x, top, said: n ? `${money(n, currency)} more ${n > 0 ? 'in than out' : 'out than in'}` : 'As much in as out' };
}
function Month({ m, open }: { m: Answer; open: (o: Open) => void }) {
  const { today } = useNow(), it = monthNow(m, today); if (!it) return null; const { currency, all, x, top, said } = it;
  return <div><Label end={<Button kind="plain" href="/money/payments">See all</Button>}>In and out</Label><Stack gap={2}>{top > 0 && <Card><InOut title={monthName(today)} href="/money/payments" said={said} parts={[{ of: 'in', name: 'In', value: money(x.in, currency), share: x.in / top }, { of: 'out', name: 'Out', value: money(x.out, currency), share: x.out / top }]} /></Card>}
    <Rows>{all.slice(0, 4).map((i) => <Row key={i.id} wrap title={i.title} detail={i.allDay ? dayShort(i.allDay, today).replace(/^./, (c) => c.toUpperCase()) : undefined} onOpen={() => open({ is: 'item', id: i.id })} end={<Text as="span" size={3} num strong tone={i.data.amount > 0 ? 'good' : undefined}>{money(i.data.amount, i.data.currency, { sign: i.data.amount > 0 })}</Text>} />)}</Rows></Stack></div>;
}

/* ---- what isn't here yet ---- */
/** Everything there's none of, in one place, until they've had enough of being asked. */
function Rest({ m, accounts, w, open, statement }: { m: Answer; accounts: Cash[]; w: W; open: (o: Open) => void; statement: boolean }) {
  const [off, set] = useState(true); useEffect(() => { void kept.get<boolean>('money.rest').catch(() => undefined).then((x) => set(!!x)); }, []); if (off) return null;
  const add = (form: 'bill' | 'subscription' | 'account' | 'holding') => () => open({ is: 'add', form }), all: { glyph: GlyphName; name: string; label: string; onOpen: () => void }[] = [...(statement && !m.payments.length ? [{ glyph: 'file' as const, name: 'Statement', label: 'Read a statement', onOpen: () => open({ is: 'statement' }) }] : []), ...(!dueNow(m).length ? [{ glyph: 'day' as const, name: 'Bill', label: 'Add a bill', onOpen: add('bill') }] : []),
    ...(!m.subscriptions.length ? [{ glyph: 'repeat' as const, name: 'Subscription', label: 'Add a subscription', onOpen: add('subscription') }] : []), ...(!accounts.length ? [{ glyph: 'library' as const, name: 'Account', label: 'Add an account', onOpen: add('account') }] : []), ...(!w.all.length ? [{ glyph: 'up' as const, name: 'Investment', label: 'Add an investment', onOpen: add('holding') }] : [])];
  return !all.length ? null : <div><Label end={<Button kind="plain" onClick={() => { set(true); void kept.set('money.rest', true).catch(() => {}); }}>Not now</Button>}>Fill in the rest</Label><Adds all={all} /></div>;
}
