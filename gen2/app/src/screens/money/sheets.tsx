// Money's sheets: one line of it whole, writing one down by hand, and reading a statement.
import { useEffect, useState } from 'preact/hooks';
import { Button, Choice, Facts, Field, FileButton, Label, Progress, Row, Rows, Select, Sheet, Stack, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, did, failed, items, me, online, refresh } from '../../data.ts';
import { AddSheet } from '../../parts/add.tsx'; import { putBack } from '../../parts/acts.tsx'; import { useNow } from '../../parts/now.ts'; import { useNames, withName } from '../../parts/names.ts'; import { useSettled } from '../../parts/pick.tsx'; import { removedSaid } from '../../parts/removed.ts'; import { NeedsConnection } from '../../parts/state.tsx'; import { Kept, LookOnly, MoveSheet, useSpaces, useWhyNot } from '../../parts/where.tsx'; import { Because } from '../../parts/why.tsx';
import { count, dayAt, dayShort, daysName, dateName, money, repeatName, cap } from '../../parts/words.ts';
import { AccountForm } from './accounts.tsx'; import { AmountOnDay, FormFrame, currencies, useForm } from './form.tsx'; import { bought, formOf, textOf, type Form } from './forms.ts'; import { offSaid, splitName } from './before.ts'; import { Past, PastSheet } from './past.tsx'; import { owedAfter, sharesOf } from './shares.ts'; import { SplitSheet } from './split.tsx';
import { ageSaid, costOf, gainSaid, passedSaid, signed, unitsSaid, type Cash, type Holding } from './sums.ts';

export type Open = { is: 'item'; id: string; /** straight to its earlier payments */ past?: boolean } | { is: 'add'; form: Form | 'bill' | 'subscription' } | { is: 'held'; key: string } | { is: 'between'; who: string; currency: string } | { is: 'statement' };

/* ---- one bill, subscription, payment or account, whole ---- */
export function LineSheet({ item, holding, paid, past, onClose }: { item: Cash; holding?: Holding; past?: boolean; /** says someone paid it; none when it can't be, or already is */ paid?: (who: string) => void; onClose: () => void }) {
  const { zone, now, today } = useNow(), fixed = useWhyNot(item), names = useNames(), mine = me.value?.account ?? '', [doing, set] = useState<'' | 'change' | 'split' | 'share' | 'remove' | 'past'>(past ? 'past' : ''), d = item.data, form = formOf(item), people = names.members(item.space), cost = costOf(item), split = d.split ?? [], off = split.length ? offSaid(d) : '';
  if (doing === 'change') return form ? <FormSheet form={form} item={item} live={holding?.live} onClose={onClose} /> : <AddSheet kind="bill" item={item} onClose={onClose} />;
  if (doing === 'split') return <SplitSheet item={item} people={people} onClose={onClose} />; if (doing === 'share') return <MoveSheet item={item} onClose={onClose} />; if (doing === 'past') return <PastSheet item={item} onClose={onClose} />;
  const remove = () => { try { did(removedSaid(`“${item.title}”`), items.remove(item.id)); } catch (e) { say(failed(e).message); } onClose(); }, bill = d.kind === 'bill' || d.kind === 'subscription', gain = holding && gainSaid(holding);
  const facts: [string, string][] = [
    [d.kind === 'account' ? 'Balance' : d.kind === 'holding' ? 'Worth' : 'Amount', d.kind === 'holding' ? holding?.value === null ? 'No price just now' : money(holding?.value ?? d.amount, d.currency) : d.kind === 'account' ? signed(d.amount, d.currency) : `${money(d.amount, d.currency)}${bill && d.amount > 0 || d.kind === 'income' ? ' in' : ''}`],
    ...(d.kind === 'holding' ? [['How many', unitsSaid(d.units ?? 0)], ['Cost', d.cost === undefined ? 'Not written down' : `${money(d.cost, d.currency)}${gain ? `. ${gain}` : ''}`], [holding?.live ? 'Price' : 'Value', holding?.live ? ageSaid(holding.at, now, zone, 'Priced') : ageSaid(holding?.at ?? null, now, zone, 'Written down')]] as [string, string][] : []),
    ...(d.kind === 'account' ? [['Balance from', ageSaid(item.allDay ? `${item.allDay}T12:00:00.000Z` : item.updated, now, zone, '')]] as [string, string][] : []),
    ...(d.paid ? [['Paid', cap(dayShort(dayAt(zone, d.paid), today))]] as [string, string][] : d.due ? [[d.kind === 'subscription' ? 'Next taken' : 'Due', cap(dayShort(d.due, today))]] as [string, string][] : []), ...(d.repeat && d.due ? [['Comes round', repeatName(d.repeat, d.due, today)]] as [string, string][] : []), ...(cost && d.repeat!.every !== 'year' ? [['Over a year', `${cost.about ? 'About ' : ''}${money(cost.year, d.currency)}`]] as [string, string][] : []), ...(d.kind === 'subscription' ? [['Paid how', 'Taken by itself']] as [string, string][] : []),
    ...(form === 'payment' && item.allDay ? [['When', cap(dayShort(item.allDay, today))]] as [string, string][] : []), ...(d.account ? [['Account', d.account]] as [string, string][] : []), ...(d.symbol ? [['Symbol', d.symbol]] as [string, string][] : []), ...(d.category ? [['Kind', d.category]] as [string, string][] : []), ...(d.payee && d.payee !== item.title ? [['To', d.payee]] as [string, string][] : [])];
  return <Sheet title={item.title} onClose={onClose} footer={fixed ? undefined : doing === 'remove' ? <><Button onClick={() => set('')}>Keep it</Button><Button kind="bad" onClick={remove}>Remove it</Button></> : <><Button glyph="bin" onClick={() => set('remove')}>Remove</Button><Button glyph="edit" onClick={() => set('change')}>Change</Button></>}>
    <Stack>{doing === 'remove' ? <Text>{`“${item.title}” will be taken out of Money${item.space === 'me' ? '' : ' for everyone who shares it'}. You can undo it afterwards.`}</Text> : <>
      <Facts items={facts} /><Because item={item} />
      {split.length > 0 && <div><Label end={!fixed && <Button kind="plain" onClick={() => set('split')}>Change who</Button>}>{splitName(d)}</Label>{off && <Text size={2} tone="bad">{off}</Text>}<Rows>{sharesOf(d.amount, split, d.shares).map((s) => <Row key={s.who} wrap title={names.full(s.who)} end={<Text as="span" size={2} num>{money(s.amount, d.currency)}</Text>} />)}</Rows></div>}
      {(d.owed ?? []).length > 0 && <div><Label>Still owed</Label><Rows>{d.owed!.map((o, i) => <Row key={i} wrap title={withName(names.of(o.who), `${o.who === mine ? 'owe' : 'owes'} ${withName(o.to === mine ? 'you' : names.of(o.to), money(o.amount, d.currency))}`)} detail={`Since ${dayShort(o.on, today)}`} />)}</Rows></div>}
      {!fixed && bill && item.space !== 'me' && people.length > 1 && !split.length && <Button glyph="people" wide onClick={() => set('split')}>Split it between you</Button>}
      {!fixed && bill && item.space === 'me' && <SharedWith onShare={() => set('share')} />}
      {paid && split.length > 0 && <div><Label>{d.amount > 0 ? 'Who got it?' : 'Who paid it?'}</Label><Rows>{people.map((p) => <Row key={p} wrap title={names.full(p)} detail={(() => { const all = owedAfter(item, p, today).length > (d.owed ?? []).length || (d.owed ?? []).length >= 200; return all ? d.amount > 0 ? `${p === mine ? 'You owe' : withName(names.of(p), 'owes')} the others their share` : `${p === mine ? 'The others owe you' : `The others owe ${withName(names.of(p), '').trim()}`} their share` : undefined; })()} end={<Button label={`${names.full(p)} ${d.amount > 0 ? 'got it' : 'paid it'}`} onClick={() => { paid(p); onClose(); }}>{d.amount > 0 ? 'Got it' : 'Paid it'}</Button>} />)}</Rows></div>}
      <Past item={item} onSee={() => set('past')} /><LookOnly item={item} /><Kept item={item} /><Button kind="plain" href={`/item/${encodeURIComponent(item.id)}`}>Its history and what it’s linked to</Button></>}</Stack></Sheet>;
}
/** A bill of your own can be split once it's in a space someone else is in. */
function SharedWith({ onShare }: { onShare: () => void }) { const { spaces, may } = useSpaces(); return spaces.some((s) => s.kind !== 'private' && s.members.length > 1 && may(s.id)) ? <Button glyph="people" wide onClick={onShare}>Share it, to split it</Button> : null; }

/* ---- a holding with no item behind it ---- */
export const HeldSheet = ({ of, onClose }: { of: Holding; onClose: () => void }) => { const { now, zone } = useNow(); return <Sheet title={of.name} onClose={onClose}><Stack><Facts items={[['Worth', of.value === null ? 'No price just now' : money(of.value, of.currency)], ['How many', unitsSaid(of.units)], ['Price', ageSaid(of.at, now, zone, 'Priced')], ['Symbol', of.symbol]]} />
  <Text size={2} tone="mut">This comes from the InFlite you had before. Once Money is connected there, you can change it here too.</Text><Button href="/settings/connections">Connections</Button></Stack></Sheet>; };

/* ---- writing one down ---- */
export function FormSheet({ form, item, live, onClose }: { form: Form; item?: Cash; live?: boolean; onClose: () => void }) { return form === 'account' ? <AccountForm item={item} onClose={onClose} /> : <OtherForm form={form} item={item} live={live} onClose={onClose} />; }
function OtherForm({ form, item, live, onClose }: { form: 'payment' | 'holding'; item?: Cash; live?: boolean; onClose: () => void }) {
  const f = useForm({ form, item, live, onClose }), { d, set, wrong } = f, counted = bought(item);
  return <FormFrame of={f}>
    {form === 'payment' && <Choice label="Which way it went" value={d.other ? 'in' : 'out'} onChange={(v) => set({ other: v === 'in' })} options={[{ value: 'out', label: 'Money out' }, { value: 'in', label: 'Money in' }]} />}
    {!live && <Field label={form === 'payment' ? d.other ? 'Who it was from' : 'Who it was to' : 'Name'} value={d.name} onInput={(v) => set({ name: v })} error={wrong.name} maxLength={200} autoFocus={!item} />}
    {live && <Text>{`${d.name} is valued by its price, so only ${counted ? 'what they cost is' : 'how many you have and what they cost are'} yours to change here.`}</Text>}
    {form === 'holding' && <>{counted ? <Facts items={[['How many', `${unitsSaid(item!.data.units ?? 0)}, worked out from what you’ve bought and sold`]]} /> : <Field label="How many units" value={d.units} onInput={(v) => set({ units: v })} inputMode="decimal" error={wrong.units} />}<Field label="What all of them cost" value={d.cost} onInput={(v) => set({ cost: v })} inputMode="decimal" error={wrong.cost} /></>}
    {!live && <AmountOnDay of={f} amount={form === 'payment' ? 'Amount' : 'What it’s worth now'} day={form === 'payment' ? 'When' : 'What day that was'} hint={form === 'holding' ? 'InFlite shows how old this is, and doesn’t guess what it’s worth since.' : undefined} />}
    {form === 'holding' && !live && <Field label="Symbol" value={d.symbol} onInput={(v) => set({ symbol: v })} maxLength={20} hint="If it’s traded and you know it. With one, it can get a price of its own." />}
    {!live && <Field label="Account" value={d.account} onInput={(v) => set({ account: v })} maxLength={100} placeholder={form === 'payment' ? 'Current account' : 'ISA'} />}</FormFrame>;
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
    try { const r = await call('money.import', { body: { account: name, text: file.text, save: true, currency } }); refresh((n) => /^(money|day|journal|items)\./.test(n)); onClose(); say(`${count(r.fresh, 'payment')} added${r.matched ? `, and ${count(r.matched, 'bill')} marked paid` : ''}${r.marked ? `. ${r.marked === 1 ? 'One is down as an earlier payment of a bill' : `${r.marked} are down as earlier payments of bills`}` : ''}${r.passed.length ? `. ${passedSaid(r.passed, today)}` : ''}`, r.journal ? () => { void putBack(r.journal!); } : undefined); }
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
    {f && <div role="status"><Text strong>{!f.fresh ? `All ${count(f.found, 'payment')} are here already, so there’s nothing to add.` : `${count(f.found, 'payment')}${f.first && f.last ? `, ${daysName(f.first, f.last, today)}` : ''}`}</Text><Text size={2} tone="mut">{[f.fresh > 0 && (had ? `${f.fresh.toLocaleString('en-GB')} are new. ${had === 1 ? 'One is' : `${had.toLocaleString('en-GB')} are`} here already and won’t be added again.` : 'None of them are here yet.'), f.fresh > 0 && f.matched > 0 && `${f.matched === 1 ? 'One settles a bill, which will be marked paid.' : `${f.matched} settle bills, which will be marked paid.`}`, f.fresh > 0 && f.marked > 0 && (f.marked === 1 ? 'One is an earlier payment of a bill here, and will be put down as that.' : `${f.marked} are earlier payments of bills here, and will be put down as that.`), passedSaid(f.passed, today), f.skipped > 0 && `${count(f.skipped, 'line')} couldn’t be read as a payment, so ${f.skipped === 1 ? 'it isn’t' : 'they aren’t'} counted.`].filter(Boolean).join(' ')}</Text></div>}
    {f && f.sample.length > 0 && <div><Label>{f.found > f.sample.length ? 'The latest of them' : 'What’s in it'}</Label><Rows>{f.sample.map((p, i) => <Row key={i} wrap title={p.payee || 'Payment'} detail={dateName(p.date, today)} end={<Text as="span" size={2} num tone={p.amount > 0 ? 'good' : undefined}>{money(p.amount, p.currency, { sign: p.amount > 0 })}</Text>} />)}</Rows></div>}</Stack></Sheet>;
}
