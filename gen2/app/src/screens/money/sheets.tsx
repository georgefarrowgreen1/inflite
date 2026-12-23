// Money's sheets: one line of it whole, splitting a bill, writing one down by hand, and reading a statement.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Choice, Facts, Field, FileButton, Label, Progress, Row, Rows, Select, Sheet, Stack, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, did, failed, items, me, online, refresh } from '../../data.ts';
import { AddSheet } from '../../parts/add.tsx'; import { putBack } from '../../parts/acts.tsx'; import { useNow } from '../../parts/now.ts'; import { useSettled, TickRow } from '../../parts/pick.tsx'; import { removedSaid } from '../../parts/removed.ts'; import { NeedsConnection } from '../../parts/state.tsx'; import { Kept, LookOnly, MoveSheet, SpacePick, useSpaces, useWhyNot } from '../../parts/where.tsx'; import { Because } from '../../parts/why.tsx';
import { calledIn, count, dayAt, dayShort, daysName, dateName, listOf, money, repeatName, cap } from '../../parts/words.ts';
import { ageSaid, costOf, costSaid, gainSaid, passedSaid, settledUp, sharesOf, signed, unitsSaid, type Between, type Cash, type Holding } from './sums.ts';
import { offSaid, splitName } from './before.ts';
import { blank, bought, draftOf, formOf, itemFrom, patchFrom, textOf, wrongWith, type Draft, type Form } from './forms.ts';

export type Open = { is: 'item'; id: string } | { is: 'add'; form: Form | 'bill' | 'subscription' } | { is: 'held'; key: string } | { is: 'between'; who: string; currency: string } | { is: 'statement' };
const MONEY = ['GBP', 'EUR', 'USD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'JPY', 'AUD', 'CAD'];
export const currencies = (own: string) => [...new Set([...MONEY, own])].map((c) => ({ value: c, label: c }));

const GONE = 'Someone who’s left';
/** Who's in a space, by as much of their name as tells them from the others; "You" for yourself. */
export function useNames(): { of: (account: string) => string; full: (account: string) => string; members: (space: string) => string[] } {
  const { spaces } = useSpaces(), mine = me.value?.account ?? '', all = spaces.flatMap((s) => s.members), known = new Map(all.map((m) => [m.account, m.name] as const));
  return { of: (a) => a === mine ? 'You' : calledIn(all, a) ?? GONE, full: (a) => a === mine ? 'You' : known.get(a) ?? GONE, members: (space) => spaces.find((s) => s.id === space)?.members.map((m) => m.account) ?? [] };
}

/* ---- one bill, subscription, payment or account, whole ---- */
export function LineSheet({ item, holding, paid, onClose }: { item: Cash; holding?: Holding; /** says someone paid it; none when it can't be, or already is */ paid?: (who: string) => void; onClose: () => void }) {
  const { zone, now, today } = useNow(), fixed = useWhyNot(item), names = useNames(), mine = me.value?.account ?? '', [doing, set] = useState<'' | 'change' | 'split' | 'share' | 'remove'>(''), d = item.data, form = formOf(item), people = names.members(item.space), cost = costOf(item), split = d.split ?? [];
  if (doing === 'change') return form ? <FormSheet form={form} item={item} live={holding?.live} onClose={onClose} /> : <AddSheet kind="bill" item={item} onClose={onClose} />;
  if (doing === 'split') return <SplitSheet item={item} people={people} onClose={onClose} />; if (doing === 'share') return <MoveSheet item={item} onClose={onClose} />;
  const remove = () => { try { did(removedSaid(`“${item.title}”`), items.remove(item.id)); } catch (e) { say(failed(e).message); } onClose(); }, bill = d.kind === 'bill' || d.kind === 'subscription', gain = holding && gainSaid(holding);
  const facts: [string, string][] = [
    [d.kind === 'account' ? 'Balance' : d.kind === 'holding' ? 'Worth' : 'Amount', d.kind === 'holding' ? holding?.value === null ? 'No price just now' : money(holding?.value ?? d.amount, holding?.currency ?? d.currency) : d.kind === 'account' ? signed(d.amount, d.currency) : `${money(d.amount, d.currency)}${bill && d.amount > 0 || d.kind === 'income' ? ' in' : ''}`],
    ...(d.kind === 'holding' ? [['How many', unitsSaid(d.units ?? 0)], ['Cost', costSaid(d) ? `${costSaid(d)}${gain ? `. ${gain}` : ''}` : 'Not written down'], [holding?.live ? 'Price' : 'Value', holding?.live ? ageSaid(holding.at, now, zone, 'Priced') : ageSaid(holding?.at ?? null, now, zone, 'Written down')]] as [string, string][] : []),
    ...(d.kind === 'account' ? [['Balance from', ageSaid(item.allDay ? `${item.allDay}T12:00:00.000Z` : item.updated, now, zone, '')]] as [string, string][] : []),
    ...(d.paid ? [['Paid', cap(dayShort(dayAt(zone, d.paid), today))]] as [string, string][] : d.due ? [[d.kind === 'subscription' ? 'Next taken' : 'Due', cap(dayShort(d.due, today))]] as [string, string][] : []), ...(d.repeat && d.due ? [['Comes round', repeatName(d.repeat, d.due, today)]] as [string, string][] : []), ...(cost && d.repeat!.every !== 'year' ? [['Over a year', `${cost.about ? 'About ' : ''}${money(cost.year, d.currency)}`]] as [string, string][] : []), ...(d.kind === 'subscription' ? [['Paid how', 'Taken by itself']] as [string, string][] : []),
    ...(form === 'payment' && item.allDay ? [['When', cap(dayShort(item.allDay, today))]] as [string, string][] : []), ...(d.account ? [['Account', d.account]] as [string, string][] : []), ...(d.symbol ? [['Symbol', d.symbol]] as [string, string][] : []), ...(d.category ? [['Kind', d.category]] as [string, string][] : []), ...(d.payee && d.payee !== item.title ? [['To', d.payee]] as [string, string][] : [])];
  return <Sheet title={item.title} onClose={onClose} footer={fixed ? undefined : doing === 'remove' ? <><Button onClick={() => set('')}>Keep it</Button><Button kind="bad" onClick={remove}>Remove it</Button></> : <><Button glyph="bin" onClick={() => set('remove')}>Remove</Button><Button glyph="edit" onClick={() => set('change')}>Change</Button></>}>
    <Stack>{doing === 'remove' ? <Text>{`“${item.title}” goes in the Bin for 30 days${item.space === 'me' ? '' : ', for everyone who shares it'}. You can put it back until then.`}</Text> : <>
      <Facts items={facts} /><Because item={item} />
      {split.length > 0 && <div><Label end={!fixed && <Button kind="plain" onClick={() => set('split')}>Change who</Button>}>{splitName(d)}</Label><Rows>{sharesOf(d.amount, split, d.shares).map((s) => <Row key={s.who} title={names.full(s.who)} end={<Text as="span" size={2} num>{money(s.amount, d.currency)}</Text>} />)}</Rows>{offSaid(d) && <Text size={2} tone="mut">{offSaid(d)}</Text>}</div>}
      {(d.owed ?? []).length > 0 && <div><Label>Still owed</Label><Rows>{d.owed!.map((o, i) => <Row key={i} wrap title={`${names.of(o.who)} ${o.who === mine ? 'owe' : 'owes'} ${o.to === mine ? 'you' : names.of(o.to)} ${money(o.amount, d.currency)}`} detail={`Since ${dayShort(o.on, today)}`} />)}</Rows></div>}
      {!fixed && bill && item.space !== 'me' && people.length > 1 && !split.length && <Button glyph="people" wide onClick={() => set('split')}>Split it between you</Button>}
      {!fixed && bill && item.space === 'me' && <SharedWith onShare={() => set('share')} />}
      {paid && split.length > 0 && <div><Label>{d.amount > 0 ? 'Who got it?' : 'Who paid it?'}</Label><Rows>{people.map((p) => <Row key={p} title={names.full(p)} detail={(() => { const all = split.includes(p) ? split.length - 1 : split.length; return all ? d.amount > 0 ? `${p === mine ? 'You owe' : `${names.of(p)} owes`} the others their share` : `${p === mine ? 'The others owe you' : `The others owe ${names.of(p)}`} their share` : undefined; })()} end={<Button label={`${names.full(p)} ${d.amount > 0 ? 'got it' : 'paid it'}`} onClick={() => { paid(p); onClose(); }}>{d.amount > 0 ? 'Got it' : 'Paid it'}</Button>} />)}</Rows></div>}
      <LookOnly item={item} /><Kept item={item} /><Button kind="plain" href={`/item/${encodeURIComponent(item.id)}`}>Its history and what it’s linked to</Button></>}</Stack></Sheet>;
}
/** A bill of your own can be split once it's in a space someone else is in. */
function SharedWith({ onShare }: { onShare: () => void }) { const { spaces, may } = useSpaces(); return spaces.some((s) => s.kind !== 'private' && s.members.length > 1 && may(s.id)) ? <Button glyph="people" wide onClick={onShare}>Share it, to split it</Button> : null; }

function SplitSheet({ item, people, onClose }: { item: Cash; people: string[]; onClose: () => void }) {
  const names = useNames(), had = item.data.split ?? [], [on, set] = useState<string[]>(had.length ? had.filter((x) => people.includes(x)) : people), shares = on.length ? sharesOf(item.data.amount, on, item.data.shares) : [], same = [...on].sort().join() === [...had].sort().join();
  const save = () => { try { const c = items.change(item.id, { data: { split: on.length > 1 ? on : null } }); did(on.length > 1 ? `“${item.title}” is split between ${listOf(on.map((x) => x === me.peek()?.account ? 'you' : names.of(x)))}` : `“${item.title}” isn’t split any more`, c); } catch (e) { say(failed(e).message); } onClose(); };
  return <Sheet title="Who shares it?" onClose={onClose} footer={<Button kind="go" disabled={same || on.length === 1} onClick={save}>{on.length > 1 ? 'Split it' : 'Don’t split it'}</Button>}><Stack>
    <Text>{`“${item.title}” is ${money(item.data.amount, item.data.currency)}. ${item.data.shares?.length ? 'What each pays stays as it was set, and anyone new pays one part' : 'It’s split evenly between everyone ticked'}, and InFlite keeps count of who owes whom.`}</Text>
    <Rows>{people.map((p) => { const s = shares.find((x) => x.who === p); return <TickRow key={p} label={names.full(p)} detail={s ? money(s.amount, item.data.currency) : 'Not in it'} on={on.includes(p)} onChange={(v) => set((x) => people.filter((q) => q === p ? v : x.includes(q)))} />; })}</Rows>
    {on.length === 1 && <Text size={2} tone="mut" live>Tick at least two people, or none to stop splitting it.</Text>}</Stack></Sheet>;
}

/* ---- where two people stand ---- */
export function BetweenSheet({ of, onClose }: { of: Between; onClose: () => void }) {
  const names = useNames(), { may } = useSpaces(), mine = me.value?.account ?? '', name = names.of(of.who), open = of.bills.filter((b) => !b.bill.readonly && may(b.bill.space));
  const settle = () => { try { const all = open.map((b) => items.change(b.bill.id, { data: { owed: (() => { const left = settledUp(b.bill, mine, of.who); return left.length ? left : null; })() } })); say(`You and ${name} are settled up`, () => { void (async () => { for (const c of all) await items.undo(c); })(); }); } catch (e) { say(failed(e).message); } onClose(); };
  return <Sheet title={of.amount === 0 ? `You and ${name} are even` : of.amount > 0 ? `${name} owes you ${money(of.amount, of.currency)}` : `You owe ${name} ${money(of.amount, of.currency)}`} onClose={onClose} footer={open.length > 0 ? <Button kind="go" onClick={settle}>Settled up</Button> : undefined}><Stack>
    <Rows>{of.bills.map((b) => <Row key={b.bill.id} wrap title={b.bill.title} detail={`${b.amount > 0 ? `${name}’s` : 'Your'} share: ${(b.amount > 0) === (b.bill.data.amount < 0) ? 'you' : name} ${b.bill.data.amount > 0 ? 'got it' : 'paid'}`} end={<Text as="span" size={2} num>{money(b.amount, of.currency)}</Text>} />)}</Rows>
    <Text size={2} tone="mut">{open.length < of.bills.length ? 'Some of these are in a space you can only look at, so someone else there has to settle them.' : 'InFlite doesn’t move money. Pay each other however you usually do, then say it’s settled.'}</Text></Stack></Sheet>;
}

/* ---- a holding with no item behind it ---- */
export const HeldSheet = ({ of, onClose }: { of: Holding; onClose: () => void }) => { const { now, zone } = useNow(); return <Sheet title={of.name} onClose={onClose}><Stack><Facts items={[['Worth', of.value === null ? 'No price just now' : money(of.value, of.currency)], ['How many', unitsSaid(of.units)], ['Price', ageSaid(of.at, now, zone, 'Priced')], ['Symbol', of.symbol]]} />
  <Text size={2} tone="mut">This comes from the InFlite you had before. Once Money is connected there, you can change it here too.</Text><Button href="/settings/connections">Connections</Button></Stack></Sheet>; };

/* ---- writing one down ---- */
const TITLES: Record<Form, [string, string]> = { payment: ['Add a payment', 'Change this payment'], account: ['Add an account', 'Change this account'], holding: ['Add an investment', 'Change this investment'] };
export function FormSheet({ form, item, live, onClose }: { form: Form; item?: Cash; live?: boolean; onClose: () => void }) {
  const { today, zone } = useNow(), first = useRef(item ? draftOf(item, zone) : blank(form, today)).current, [d, setD] = useState<Draft>(first), [space, setSpace] = useState('me'), [tried, setTried] = useState(false), [leaving, setLeaving] = useState(false), [error, setError] = useState(''), wrong = tried ? wrongWith(d, today, live, item) : {}, set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const close = () => { if (!leaving && JSON.stringify(d) !== JSON.stringify(first)) setLeaving(true); else onClose(); };
  const save = () => {
    if (Object.keys(wrongWith(d, today, live, item)).length) { setTried(true); requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus())); return; }
    try { const name = d.name.trim(); if (item) { const p = patchFrom(d, item, zone, live); if (p) did(`“${name}” is changed`, items.change(item.id, p)); } else did(`“${name}” is added`, items.make({ ...itemFrom(d), space })); onClose(); } catch (e) { setError(failed(e).message); }
  };
  const amount = <Field label={form === 'payment' ? 'Amount' : form === 'account' ? 'How much is in it' : 'What it’s worth now'} value={d.amount} onInput={(v) => set({ amount: v })} inputMode="decimal" error={wrong.amount} />, currency = <Select label="Currency" value={d.currency} onChange={(v) => set({ currency: v })} options={currencies(d.currency)} />, day = <Field label={form === 'payment' ? 'When' : form === 'account' ? 'On what day' : 'What day that was'} type="date" max={today} value={d.day} onInput={(v) => set({ day: v })} error={wrong.day} hint={form === 'holding' ? 'InFlite shows how old this is, and doesn’t guess what it’s worth since.' : undefined} />;
  return <Sheet title={leaving ? 'Leave without saving?' : TITLES[form][item ? 1 : 0]} onClose={close} footer={leaving ? <><Button onClick={() => setLeaving(false)}>Keep going</Button><Button kind="bad" onClick={onClose}>Leave</Button></> : <Button kind="go" onClick={save}>{item ? 'Save' : 'Add'}</Button>}><Stack>
    {error && <Text tone="bad" live>{error}</Text>}
    {form === 'payment' && <Choice label="Which way it went" value={d.other ? 'in' : 'out'} onChange={(v) => set({ other: v === 'in' })} options={[{ value: 'out', label: 'Money out' }, { value: 'in', label: 'Money in' }]} />}
    {!live && <Field label={form === 'payment' ? d.other ? 'Who it was from' : 'Who it was to' : 'Name'} value={d.name} onInput={(v) => set({ name: v })} error={wrong.name} maxLength={200} autoFocus={!item} />}
    {live && <Text>{`${d.name} is valued by its price, so only how many you have and what they cost are yours to change.`}</Text>}
    {form === 'account' && <Choice label="Whether it’s yours or owed" value={d.other ? 'owed' : 'have'} onChange={(v) => set({ other: v === 'owed' })} options={[{ value: 'have', label: 'You have it' }, { value: 'owed', label: 'You owe it' }]} />}
    {form === 'holding' && <>{bought(item) ? <Text size={2} tone="mut">How many you have comes from what you’ve bought and sold.</Text> : <Field label="How many units" value={d.units} onInput={(v) => set({ units: v })} inputMode="decimal" error={wrong.units} />}<Field label="What all of them cost" value={d.cost} onInput={(v) => set({ cost: v })} inputMode="decimal" error={wrong.cost} /></>}
    {!live && <>{amount}{currency}{day}</>}
    {form === 'holding' && !live && <Field label="Symbol" value={d.symbol} onInput={(v) => set({ symbol: v })} maxLength={20} hint="If it’s traded and you know it. With one, it can get a price of its own." />}
    {(form === 'payment' || form === 'holding') && !live && <Field label="Account" value={d.account} onInput={(v) => set({ account: v })} maxLength={100} placeholder={form === 'payment' ? 'Current account' : 'ISA'} />}
    {!item && <SpacePick value={space} onChange={setSpace} />}</Stack></Sheet>;
}

/* ---- a statement ---- */
type Found = AnswerOf<'money.import'>;
export function StatementSheet({ accounts, onClose }: { accounts: string[]; onClose: () => void }) {
  const { today } = useNow(), [file, setFile] = useState<{ name: string; text: string } | null>(null), [account, setAccount] = useState(accounts[0] ?? ''), [other, setOther] = useState(!accounts.length), [currency, setCurrency] = useState('GBP'), [found, setFound] = useState<{ of: string; f: Found } | null>(null), [error, setError] = useState(''), [saving, setSaving] = useState(false), [again, retry] = useState(0);
  const name = useSettled(account.trim(), 500), ask = file && name ? JSON.stringify([file.name, file.text.length, name, currency]) : '', ready = found?.of === ask ? found.f : null, connected = online.value;
  useEffect(() => {
    if (!ask || !file || !connected) return; const stop = new AbortController(); setError('');
    call('money.import', { body: { account: name, text: file.text, save: false, currency }, signal: stop.signal }).then((f) => setFound({ of: ask, f }), (e) => { if (!stop.signal.aborted) setError(failed(e).message); }); return () => stop.abort();
  }, [ask, again, connected]);
  const pick = async (all: File[]) => { const f = all[0]!; setError(''); setFound(null); if (/\.(pdf|xlsx?|numbers)$/i.test(f.name)) { setFile(null); return setError('That’s not a file InFlite can read payments from. In your bank’s website, look for Export or Download, and choose CSV, OFX or QIF.'); } try { const text = textOf(new Uint8Array(await f.arrayBuffer())); if (text === null) { setFile(null); return setError('That file’s too long to read in one go. Export a shorter stretch of it.'); } setFile({ name: f.name, text }); } catch { setFile(null); setError('That file couldn’t be opened. Choose it again.'); } };
  const save = async () => {
    if (saving || !file || !ready) return; setSaving(true); setError('');
    try { const r = await call('money.import', { body: { account: name, text: file.text, save: true, currency } }); refresh((n) => /^(money|day|journal|items)\./.test(n)); onClose(); say(`${count(r.fresh, 'payment')} added${r.matched ? `, and ${count(r.matched, 'bill')} marked paid` : ''}${r.passed.length ? `. ${passedSaid(r.passed, today)}` : ''}`, r.journal ? () => { void putBack(r.journal!); } : undefined); }
    catch (e) { setError(failed(e).message); setSaving(false); }
  };
  const f = ready, had = f ? f.found - f.fresh : 0;
  return <Sheet title="Read a statement" onClose={onClose} footer={f && f.fresh > 0 ? <Button kind="go" disabled={saving || !connected} onClick={() => { void save(); }}>{saving ? 'Adding' : `Add ${count(f.fresh, 'payment')}`}</Button> : undefined}><Stack>
    {!file && <Text>Download a file from your bank’s website: CSV, OFX or QIF. You’ll see what’s in it before anything’s added.</Text>}
    <FileButton onPick={(x) => { void pick(x); }} accept=".csv,.ofx,.qfx,.qif,.txt,text/csv,application/x-ofx" glyph="file" kind={file ? undefined : 'go'} wide disabled={saving}>{file ? 'Choose another file' : 'Choose a file'}</FileButton>
    {file && <Text size={2} tone="mut">{file.name}</Text>}
    {file && <>{accounts.length > 0 && <Select label="Which account is it for?" value={other ? '+' : account} onChange={(v) => { setOther(v === '+'); setAccount(v === '+' ? '' : v); }} options={[...accounts.map((a) => ({ value: a, label: a })), { value: '+', label: 'Another account' }]} />}
      {other && <Field label={accounts.length ? 'Its name' : 'What do you call this account?'} value={account} onInput={setAccount} maxLength={100} placeholder="Current account" hint="Use the same name next time, and nothing’s added twice." />}<Select label="Currency" value={currency} onChange={setCurrency} options={currencies(currency)} /></>}
    <NeedsConnection>Reading a statement needs a connection.</NeedsConnection>
    {error && <><Text tone="bad" live>{error}</Text>{file && <Button onClick={() => retry(again + 1)}>Try again</Button>}</>}
    {file && name && connected && !f && !error && <Progress label="Reading it" />}
    {f && <div role="status"><Text strong>{!f.fresh ? `All ${count(f.found, 'payment')} are here already, so there’s nothing to add.` : `${count(f.found, 'payment')}${f.first && f.last ? `, ${daysName(f.first, f.last, today)}` : ''}`}</Text><Text size={2} tone="mut">{[f.fresh > 0 && (had ? `${f.fresh.toLocaleString('en-GB')} are new. ${had === 1 ? 'One is' : `${had.toLocaleString('en-GB')} are`} here already and won’t be added again.` : 'None of them are here yet.'), f.fresh > 0 && f.matched > 0 && `${f.matched === 1 ? 'One settles a bill, which will be marked paid.' : `${f.matched} settle bills, which will be marked paid.`}`, passedSaid(f.passed, today), f.skipped > 0 && `${count(f.skipped, 'line')} couldn’t be read as a payment, so ${f.skipped === 1 ? 'it isn’t' : 'they aren’t'} counted.`].filter(Boolean).join(' ')}</Text></div>}
    {f && f.sample.length > 0 && <div><Label>{f.found > f.sample.length ? 'The latest of them' : 'What’s in it'}</Label><Rows>{f.sample.map((p, i) => <Row key={i} wrap title={p.payee || 'Payment'} detail={dateName(p.date, today)} end={<Text as="span" size={2} num tone={p.amount > 0 ? 'good' : undefined}>{money(p.amount, p.currency, { sign: p.amount > 0 })}</Text>} />)}</Rows></div>}</Stack></Sheet>;
}
