// Accounts: what's in each and how long ago that was so, what it earns, and writing one down. Interest is only ever an estimate, and
// never changes a balance: when a day it's paid has come, it asks.
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Banner, Button, Choice, Field, Fold, Label, Row, Rows, Select, Stack, Switch, Text } from '@inflite/ui';
import { me } from '../../data.ts'; import { amountOf } from '../../parts/draft.ts'; import { sourceOf } from '../../parts/kinds.ts'; import { useNow } from '../../parts/now.ts'; import { whyNot } from '../../parts/rights.ts'; import { useSpaces } from '../../parts/where.tsx';
import { dayAt, money } from '../../parts/words.ts';
import { HELD, earning, hasItCome, interestSaid, pounds, rateSaid, taxYearOf } from './earn.ts';
import { AmountOnDay, FormFrame, useForm, type Writing } from './form.tsx'; import { savingOf, type Draft } from './forms.ts'; import type { Open } from './sheets.tsx';
import { ageSaid, isCash, signed, sumsSaid, totals, under, type Answer, type Cash } from './sums.ts';

export function Accounts({ m, open, statement }: { m: Answer; open: (o: Open) => void; statement: ComponentChildren }) {
  const { now, zone, today } = useNow(), { spaces } = useSpaces(), [changing, change] = useState(''), all = m.kept.filter(isCash).filter((i) => i.data.kind === 'account'), sums = totals(all.map((i) => ({ currency: i.data.currency, amount: i.data.amount }))), earned = earning(all), it = all.find((i) => i.id === changing);
  const asked = all.flatMap((i) => { const ask = whyNot(i, spaces) ? '' : hasItCome(i, i.allDay ?? dayAt(zone, i.updated), today); return ask ? [{ i, ask }] : []; }).slice(0, 3);
  return <div><Label>Accounts</Label>{!all.length ? <Rows><Row wrap title="No accounts yet" detail={`Write down a balance${statement ? ', or read a statement that has one' : ''}.`} onOpen={() => open({ is: 'add', form: 'account' })} /></Rows> : <Stack gap={2}>
    {asked.map(({ i, ask }) => <Banner key={i.id} action={<Button label={`Change the balance of ${i.title}`} onClick={() => change(i.id)}>Change the balance</Button>}>{`${i.title}. ${ask}`}</Banner>)}
    <Rows>{all.map((i) => <Row key={i.id} wrap title={i.title} detail={under(ageSaid(i.allDay ? `${i.allDay}T12:00:00.000Z` : i.updated, now, zone), i.data.interest && i.data.amount >= 0 && ratesSaid(i.data), i.data.held && i.data.held !== 'gia' && HELD[i.data.held], sourceOf(i, spaces))} onOpen={() => open({ is: 'item', id: i.id })} end={<Text as="span" size={2} num strong>{signed(i.data.amount, i.data.currency)}</Text>} />)}</Rows>
    {(all.length > 1 || earned.length > 0) && <Text size={2} tone="mut">{[all.length > 1 && `Together, ${sumsSaid(sums, '£0', true)}.`, earned.length > 0 && `About ${sumsSaid(earned.map((s) => ({ ...s, amount: s.amount >= 1000 ? Math.round(s.amount / 100) * 100 : s.amount })))} a year in interest, at today’s ${all.length > 1 ? 'balances' : 'balance'}.`].filter(Boolean).join(' ')}</Text>}</Stack>}
    <IsaLine m={m} />{it && <AccountForm item={it} day={today} onClose={() => change('')} />}</div>;
}
/** A way to this year's ISA for someone with savings alone: with investments, it's among theirs. */
function IsaLine({ m }: { m: Answer }) {
  const { now } = useNow(), today = dayAt('Europe/London', now), kept = m.kept.filter(isCash).filter((i) => i.owner === me.value?.account); if (kept.some((i) => i.data.kind === 'holding') || !kept.some((i) => i.data.kind === 'isa' || i.data.held === 'isa')) return null;
  const year = taxYearOf(today), paid = kept.some((i) => i.data.kind === 'isa') && m.isa?.from === year.from ? `${pounds(m.isa.paid)}${m.isa.allowance === null ? '' : ` of ${pounds(m.isa.allowance)}`} paid in, ${year.name}` : 'What you’ve paid in, and what’s left of the allowance'; return <Rows><Row wrap title="ISA" detail={paid} href="/money/isa" /></Rows>;
}

/** "4.25% interest", "4.25% interest up to £1,000, then 1.1%" */
export const ratesSaid = ({ interest: n, currency }: Pick<Cash['data'], 'interest' | 'currency'>): string => !n ? '' : `${rateSaid(n.rate)} interest${n.above ? ` up to ${money(n.above.limit, currency)}, then ${rateSaid(n.above.rate)}` : ''}`;
/** What an account's own sheet says of what it earns, and what it's held in: rows for its facts. */
export function savingFacts(i: Cash, today: string): [string, string][] { const d = i.data; return d.kind !== 'account' ? [] : [...(d.interest ? [['Interest', d.amount < 0 ? ratesSaid(d) : `${ratesSaid(d)}. ${interestSaid(d, today)}`]] as [string, string][] : []), ...(d.held ? [['Held in', HELD[d.held]]] as [string, string][] : [])]; }

const EVERY = { '': 'Not said', month: 'Monthly', quarter: 'Every three months', year: 'Yearly', once: 'Once' } as const, of = <T extends string>(all: Record<T, string>) => (Object.keys(all) as T[]).map((value) => ({ value, label: all[value] }));
export function AccountForm({ item, day, onClose }: { item?: Cash; day?: string; onClose: () => void }) {
  const f = useForm({ form: 'account', item, day, onClose }), { d, set, wrong } = f;
  return <FormFrame of={f}><Field label="Name" value={d.name} onInput={(v) => set({ name: v })} error={wrong.name} maxLength={200} autoFocus={!item} />
    <Choice label="Whether it’s yours or owed" value={d.other ? 'owed' : 'have'} onChange={(v) => set({ other: v === 'owed' })} options={[{ value: 'have', label: 'You have it' }, { value: 'owed', label: 'You owe it' }]} /><AmountOnDay of={f} amount="How much is in it" day="On what day" />
    {!d.other && (item?.source === 'gen1-markets' ? (item.data.interest || item.data.held) && <Text size={2} tone="mut">{`${item.data.interest ? 'Its interest and what it’s held in are' : 'What it’s held in is'} changed in the InFlite you had before, until your investments have moved here.`}</Text> : <Saving of={f} />)}</FormFrame>;
}
/** What it earns, and what it's held in. */
function Saving({ of: f }: { of: Writing }) {
  const { d, set, wrong, today } = f, [open, toggle] = useState(!!d.rate), more = open || !!(wrong.rate || wrong.limit || wrong.rest || wrong.from), amount = amountOf(d.amount, d.currency), saving = savingOf(d), comes = saving && amount !== null ? interestSaid({ amount, currency: d.currency, interest: saving }, today) : '', once = d.every === 'once';
  return <><Select label="What kind of account it is" value={d.held === 'gia' ? '' : d.held} onChange={(held: Draft['held']) => set({ held })} options={[{ value: '', label: 'Neither an ISA nor a pension' }, { value: 'isa', label: 'ISA' }, { value: 'sipp', label: 'Pension' }]} />
    <Fold label="Interest" open={more} onToggle={toggle}><Stack>
      <Field label="Interest a year, per cent" value={d.rate} onInput={(rate) => set({ rate })} inputMode="decimal" error={wrong.rate} placeholder="4.25" />
      <Rows><Row wrap title="A different rate above an amount" detail="Some accounts pay less, or more, on what’s over a limit." end={<Switch label="A different rate above an amount" on={d.over} onChange={(over) => set({ over })} />} /></Rows>
      {d.over && <><Field label="Above how much" value={d.limit} onInput={(limit) => set({ limit })} inputMode="decimal" error={wrong.limit} placeholder="1,000" /><Field label="The rate above that, per cent" value={d.rest} onInput={(rest) => set({ rest })} inputMode="decimal" error={wrong.rest} placeholder="1.1" /></>}
      <Select label="Interest is paid" value={d.every} onChange={(every) => set({ every })} options={of(EVERY)} />
      {d.every && <Field label={once ? 'On what day' : 'The first day'} type="date" value={d.from} onInput={(from) => set({ from })} error={wrong.from} />}
      {d.every && !once && <Rows><Row wrap title="At the end of the month" detail="Its last day, however long the month is." end={<Switch label="At the end of the month" on={d.end} onChange={(end) => set({ end })} />} /></Rows>}
      <Text size={2} tone="mut" live>{comes || 'An estimate of what it earns is worked out from this. It never changes the balance.'}</Text></Stack></Fold></>;
}
