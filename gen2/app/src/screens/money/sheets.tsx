// Money's sheets: one line of it whole, writing one down by hand, and reading a statement.
import type { ComponentType } from 'preact'; import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Choice, Facts, Field, FileButton, Label, Line, Progress, Row, Rows, Select, Sheet, Stack, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, did, failed, items, me, online, refresh, useItem, useRoute } from '../../data.ts'; import { asks } from '../../router.ts';
import { AddSheet } from '../../parts/add.tsx'; import { putBack } from '../../parts/acts.tsx'; import { useNow } from '../../parts/now.ts'; import { useNames, withName } from '../../parts/names.ts'; import { useSettled } from '../../parts/pick.tsx'; import { goesSaid, removedSaid } from '../../parts/removed.ts'; import { NeedsConnection } from '../../parts/state.tsx'; import { Kept, LookOnly, MoveSheet, useSpaces, useWhyNot } from '../../parts/where.tsx'; import { Because } from '../../parts/why.tsx';
import { count, dayAt, dayShort, daysName, dateName, money, repeatName, cap } from '../../parts/words.ts';
import { AccountForm, savingFacts } from './accounts.tsx'; import { AmountOnDay, FormFrame, currencies, useForm } from './form.tsx'; import { bought, formOf, textOf, type Draft, type Form } from './forms.ts'; import { offSaid, splitName } from './before.ts'; import { Past, PastSheet, usePast } from './past.tsx'; import { owedAfter, sharesOf } from './shares.ts'; import { SplitSheet } from './split.tsx'; import { bySaid, changedSaid, lastTime, putting } from './said.ts'; import { SortSheet, useSort } from './sort.tsx'; import { putBy, stopBy, usePurse2, type Purse } from '../../parts/purse.ts';
import { ageSaid, costOf, isCash, newSaid, passedSaid, signed, unitsSaid, type Answer, type Cash } from './sums.ts';

export type Open = { is: 'item'; id: string; /** straight to its earlier payments */ past?: boolean } | { is: 'add'; form: Form | 'bill' | 'subscription' } | { is: 'follow' } | { /** how many, and what's known of them: one that's followed is then theirs */ is: 'own'; id: string } | { is: 'hand' } | { is: 'between'; who: string; currency: string } | { is: 'statement' };

/* ---- one bill, subscription, payment or account, whole ---- */
export interface Lines { item: Cash; past?: boolean; /** says someone paid it; none when it can't be, or already is */ paid?: (who: string) => void; onClose: () => void }
/** What the iPhone app has in its place, where it draws its own (../../native/money-sheets.tsx). */
let own: ComponentType<Lines> | null = null;
export const linesAs = (made: ComponentType<Lines>): void => { own = made; };
export function LineSheet(x: Lines) { const [Own] = useState(() => own); return Own ? <Own {...x} /> : <WholeLine {...x} />; }
function WholeLine({ item, paid, past, onClose }: Lines) {
  const { zone, now, today } = useNow(), fixed = useWhyNot(item), names = useNames(), mine = me.value?.account ?? '', [doing, set] = useState<'' | 'change' | 'split' | 'share' | 'remove' | 'past' | 'sort'>(past ? 'past' : ''), d = item.data, form = formOf(item), people = names.members(item.space), cost = costOf(item), split = d.split ?? [], off = split.length ? offSaid(d) : '', { is: sort } = useSort(form === 'payment' ? item : null);
  if (doing === 'change') return form ? <FormSheet form={form} item={item} onClose={onClose} /> : <AddSheet kind="bill" item={item} onClose={onClose} />;
  if (doing === 'split') return <SplitSheet item={item} people={people} onClose={onClose} />; if (doing === 'share') return <MoveSheet item={item} onClose={onClose} />; if (doing === 'past') return <PastSheet item={item} onClose={onClose} />; if (doing === 'sort') return <SortSheet id={item.id} onClose={onClose} />;
  const remove = () => { try { did(removedSaid(`“${item.title}”`), items.remove(item.id)); } catch (e) { say(failed(e).message); } onClose(); }, bill = d.kind === 'bill' || d.kind === 'subscription';
  const facts: [string, string][] = [
    [d.kind === 'account' ? 'Balance' : 'Amount', d.kind === 'account' ? signed(d.amount, d.currency) : `${money(d.amount, d.currency)}${bill && d.amount > 0 || d.kind === 'income' ? ' in' : ''}`],
    ...(d.kind === 'account' ? [['Balance from', ageSaid(item.allDay ? `${item.allDay}T12:00:00.000Z` : item.updated, now, zone, '')]] as [string, string][] : []),
    ...(d.paid ? [[bill && d.amount > 0 ? 'Came' : 'Paid', cap(dayShort(dayAt(zone, d.paid), today))]] as [string, string][] : d.due ? [[d.kind === 'subscription' ? 'Next taken' : d.amount > 0 ? 'Comes' : 'Due', cap(dayShort(d.due, today))]] as [string, string][] : []), ...(d.repeat && d.due ? [['Comes round', repeatName(d.repeat, d.due, today)]] as [string, string][] : []), ...(cost && d.repeat!.every !== 'year' ? [['Over a year', `${cost.about ? 'About ' : ''}${money(cost.year, d.currency)}`]] as [string, string][] : []), ...(d.kind === 'subscription' ? [['Paid how', 'Taken by itself']] as [string, string][] : []),
    ...(form === 'payment' && item.allDay ? [['When', cap(dayShort(item.allDay, today))]] as [string, string][] : []), ...(d.account ? [['Account', d.account]] as [string, string][] : []), ...(form === 'payment' ? fixed && sort ? [['Kind', sort.label]] as [string, string][] : [] : d.category ? [['Kind', d.category]] as [string, string][] : []), ...(d.payee && d.payee !== item.title ? [[d.amount > 0 ? 'Comes from' : 'To', d.payee]] as [string, string][] : []), ...savingFacts(item, today)];
  return <Sheet of="money" title={item.title} onClose={onClose} footer={fixed ? undefined : doing === 'remove' ? <><Button onClick={() => set('')}>Keep it</Button><Button kind="bad" onClick={remove}>Remove it</Button></> : <><Button glyph="bin" onClick={() => set('remove')}>Remove</Button><Button glyph="edit" onClick={() => set('change')}>Change</Button></>}>
    <Stack>{doing === 'remove' ? <Text>{goesSaid(item)}</Text> : <>
      <Facts items={facts} />{form === 'payment' && !fixed && <Rows><Row title="Kind" onOpen={() => set('sort')} end={<Text as="span" size={2}>{sort ? sort.label : sort === null ? 'Not sorted' : ''}</Text>} /></Rows>}<Because item={item} />{bill && !fixed && <><Raised item={item} /><ByFor id={item.id} /></>}
      {split.length > 0 && <div><Label end={!fixed && <Button kind="plain" onClick={() => set('split')}>Change who</Button>}>{splitName(d)}</Label>{off && <Text size={2} tone="bad">{off}</Text>}<Rows>{sharesOf(d.amount, split, d.shares).map((s) => <Row key={s.who} wrap title={names.full(s.who)} end={<Text as="span" size={2} num>{money(s.amount, d.currency)}</Text>} />)}</Rows></div>}
      {(d.owed ?? []).length > 0 && <div><Label>Still owed</Label><Rows>{d.owed!.map((o, i) => <Row key={i} wrap title={withName(names.of(o.who), `${o.who === mine ? 'owe' : 'owes'} ${withName(o.to === mine ? 'you' : names.of(o.to), money(o.amount, d.currency))}`)} detail={`Since ${dayShort(o.on, today)}`} />)}</Rows></div>}
      {!fixed && bill && item.space !== 'me' && people.length > 1 && !split.length && <Button glyph="people" wide onClick={() => set('split')}>Split it between you</Button>}
      {!fixed && bill && item.space === 'me' && <SharedWith onShare={() => set('share')} />}
      {paid && split.length > 0 && <div><Label>{d.amount > 0 ? 'Who got it?' : 'Who paid it?'}</Label><Rows>{people.map((p) => <Row key={p} wrap title={names.full(p)} detail={(() => { const all = owedAfter(item, p, today).length > (d.owed ?? []).length || (d.owed ?? []).length >= 200; return all ? d.amount > 0 ? `${p === mine ? 'You owe' : withName(names.of(p), 'owes')} the others their share` : `${p === mine ? 'The others owe you' : `The others owe ${withName(names.of(p), '').trim()}`} their share` : undefined; })()} end={<Button label={`${names.full(p)} ${d.amount > 0 ? 'got it' : 'paid it'}`} onClick={() => { paid(p); onClose(); }}>{d.amount > 0 ? 'Got it' : 'Paid it'}</Button>} />)}</Rows></div>}
      <Past item={item} onSee={() => set('past')} /><LookOnly item={item} /><Kept item={item} /><Button kind="plain" href={`/item/${encodeURIComponent(item.id)}`}>Its history and what it’s linked to</Button></>}</Stack></Sheet>;
}
/** What it came to last time, where that's something else. */
export const cameTo = (item: Cash, kept: readonly { payment: unknown }[] | undefined): number | null => { const d = item.data; return d.split?.length ? null : lastTime(d.amount, (kept ?? []).map((k) => (k.payment as Cash).data).filter((x) => x.currency === d.currency).map((x) => x.amount)); };
export const nowOn = (item: Cash, n: number): void => { try { did(`“${item.title}” is ${money(n, item.data.currency)} from now on`, items.change(item.id, { data: { amount: n } })); } catch (e) { say(failed(e).message); } };
/** One that came to something else last time says so, and it's for them to say that it will from now on. Not one that's different every time, nor one that's shared out. */
function Raised({ item }: { item: Cash }) {
  const { data } = usePast(item), n = cameTo(item, data?.kept); if (n === null) return null; const now = money(n, item.data.currency);
  return <Rows><Row wrap title={`It was ${now} last time`} end={<Button onClick={() => nowOn(item, n)}>{`Use ${now} from now on`}</Button>} /></Rows>;
}
/** How far putting by has got, with its Stop, or the offer of it. */
export function PutBy({ p, b = p.by }: { p: Purse; b?: Purse['by'] }) { return b && <Card><Stack gap={3}><Text>{bySaid(b, p.currency)}</Text><Line gap={2}>{putting(b) ? <Button onClick={() => stopBy(p, b.id)}>Stop</Button> : <Button onClick={() => putBy(p, b.id)}>Do that</Button>}</Line></Stack></Card>; }
/** Putting by for it: how far that's got, or the offer of it. */
export const byOf = (purse: Purse | null | undefined, id: string): Purse['by'] => { if (!purse) return null; if (purse.by?.id === id) return purse.by; const a = purse.ahead.find((x) => x.id === id); return a?.by ? { id, title: a.title, ...a.by, tasks: [], done: 0 } : null; };
function ByFor({ id }: { id: string }) { const { purse } = usePurse2(true), b = byOf(purse, id); return purse && b ? <PutBy p={purse} b={b} /> : null; }
/** One of Money's lines over whatever's here, by its id alone. */
export const lineSheet = (id: string): void => { asks.value = <LineOf id={id} />; };
const shut = () => { asks.value = null; };
function LineOf({ id }: { id: string }) { const { item } = useItem(id); return item && isCash(item) ? <LineSheet item={item} onClose={shut} /> : item === null ? <Sheet of="money" title="Money" onClose={shut}><Text>This isn’t here any more.</Text></Sheet> : null; }
/** A bill of your own can be split once it's in a space someone else is in. */
function SharedWith({ onShare }: { onShare: () => void }) { const { spaces, may } = useSpaces(); return spaces.some((s) => s.kind !== 'private' && s.members.length > 1 && may(s.id)) ? <Button glyph="people" wide onClick={onShare}>Share it, to split it</Button> : null; }

/* ---- writing one down ---- */
type Starting = { /** what a new payment has in it to begin with */ start?: Partial<Draft>; onDone?: (id: string) => void };
export function FormSheet({ form, item, onClose, ...more }: { form: Form; item?: Cash; onClose: () => void } & Starting) { return form === 'account' ? <AccountForm item={item} onClose={onClose} /> : <OtherForm form={form} item={item} onClose={onClose} {...more} />; }
function OtherForm({ form, item, onClose, ...more }: { form: 'payment' | 'holding'; item?: Cash; onClose: () => void } & Starting) {
  const f = useForm({ form, item, onClose, ...more }), { d, set, wrong } = f, counted = bought(item);
  return <FormFrame of={f}>
    {form === 'payment' && <Choice label="Which way it went" value={d.other ? 'in' : 'out'} onChange={(v) => set({ other: v === 'in' })} options={[{ value: 'out', label: 'Money out' }, { value: 'in', label: 'Money in' }]} />}
    <Field label={form === 'payment' ? d.other ? 'Who it was from' : 'Who it was to' : 'Name'} value={d.name} onInput={(v) => set({ name: v })} error={wrong.name} maxLength={200} autoFocus={!item} />
    {form === 'holding' && <>{counted ? <Facts items={[['How many', `${unitsSaid(item!.data.units ?? 0)}, worked out from what you’ve bought and sold`]]} /> : <Field label="How many units" value={d.units} onInput={(v) => set({ units: v })} inputMode="decimal" error={wrong.units} />}<Field label="What all of them cost" value={d.cost} onInput={(v) => set({ cost: v })} inputMode="decimal" error={wrong.cost} /></>}
    <AmountOnDay of={f} amount={form === 'payment' ? 'Amount' : 'What it’s worth now'} day={form === 'payment' ? 'When' : 'What day that was'} hint={form === 'holding' ? 'InFlite shows how old this is, and doesn’t guess what it’s worth since.' : undefined} />
    {form === 'holding' && <Field label="Symbol" value={d.symbol} onInput={(v) => set({ symbol: v })} maxLength={20} hint="If it’s traded and you know it. With one, it can get a price of its own." />}
    <Field label="Account" value={d.account} onInput={(v) => set({ account: v })} maxLength={100} placeholder={form === 'payment' ? 'Current account' : 'ISA'} /></FormFrame>;
}

/* ---- a statement ---- */
type Found = AnswerOf<'money.import'>;
/** What they call each account there is, from what's here. */
export const accountsOf = (m: Answer | undefined) => [...new Set([...(m?.kept ?? []).filter(isCash).filter((i) => i.data.kind === 'account').map((i) => i.title), ...(m?.payments ?? []).filter(isCash).flatMap((i) => i.data.account ? [i.data.account] : [])])].slice(0, 20);
/** Reading one, over whatever's here. `account`: the one it's wanted for. */
export const statementSheet = (account?: string): void => { asks.value = <AnyStatement account={account} />; };
function AnyStatement({ account }: { account?: string }) { const { data, error } = useRoute('money.get', {}), all = accountsOf(data); return data || error ? <StatementSheet accounts={[...new Set([...(account ? [account] : []), ...all])]} onClose={shut} /> : null; }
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
    try { const r = await call('money.import', { body: { account: name, text: file.text, save: true, currency } }); refresh((n) => /^(money|day|journal|items)\./.test(n)); onClose(); say(`${r.fresh ? `${count(r.fresh, 'payment')} added${r.matched ? `, and ${count(r.matched, 'bill')} marked paid` : ''}` : r.matched ? `${count(r.matched, 'bill')} marked paid` : 'There was nothing left to add'}${r.marked ? `. ${r.marked === 1 ? 'One is down as an earlier payment of a bill' : `${r.marked} are down as earlier payments of bills`}` : ''}${r.passed.length ? `. ${passedSaid(r.passed, today)}` : ''}`, r.journal ? () => { void putBack(r.journal!); } : undefined); }
    catch (e) { setError(failed(e).message); setSaving(false); }
  };
  const f = ready, had = f ? f.found - f.fresh : 0;
  return <Sheet of="money" title="Read a statement" onClose={onClose} footer={f && f.fresh + f.matched > 0 ? <Button kind="go" disabled={saving || !connected} onClick={() => { void save(); }}>{f.fresh ? saving ? 'Adding' : `Add ${count(f.fresh, 'payment')}` : saving ? 'Marking' : `Mark ${count(f.matched, 'bill')} paid`}</Button> : undefined}><Stack><span hidden data-shape="d" />
    {!file && <Text>Download a file from your bank’s website: CSV, OFX or QIF. You’ll see what’s in it before anything’s added.</Text>}
    <FileButton onPick={(x) => { void pick(x); }} accept=".csv,.ofx,.qfx,.qif,.txt,text/csv,application/x-ofx" glyph="file" kind={file ? undefined : 'go'} wide disabled={saving}>{file ? 'Choose another file' : 'Choose a file'}</FileButton>
    {file && <Text size={2} tone="mut">{file.name}</Text>}
    {file && <>{accounts.length > 0 && <Select label="Which account is it for?" value={other ? '+' : account} onChange={(v) => { setOther(v === '+'); setAccount(v === '+' ? '' : v); }} options={[...accounts.map((a) => ({ value: a, label: a })), { value: '+', label: 'Another account' }]} />}
      {other && <Field label={accounts.length ? 'Its name' : 'What do you call this account?'} value={account} onInput={setAccount} maxLength={100} placeholder="Current account" hint="Use the same name next time, and nothing’s added twice." />}<Select label="Currency" value={currency} onChange={setCurrency} options={currencies(currency)} /></>}
    <NeedsConnection>Reading a statement needs a connection.</NeedsConnection>
    {error && <><Text tone="bad" live>{error}</Text>{file && <Button onClick={() => retry(again + 1)}>Try again</Button>}</>}
    {file && name && connected && !f && !error && <Progress label="Reading it" />}
    {f && <div role="status"><Text strong>{!f.fresh ? `${f.found === 1 ? 'The only payment in it is' : `All ${count(f.found, 'payment')} are`} here already${f.matched ? '' : ', so there’s nothing to add'}.` : `${count(f.found, 'payment')}${f.first && f.last ? `, ${daysName(f.first, f.last, today)}` : ''}`}</Text><Text size={2} tone="mut">{[f.fresh > 0 && newSaid(f.fresh, had), f.matched > 0 && `${f.matched === 1 ? 'One settles a bill, which will be marked paid.' : `${f.matched} settle bills, which will be marked paid.`}`, f.fresh > 0 && f.marked > 0 && (f.marked === 1 ? 'One is an earlier payment of a bill here, and will be put down as that.' : `${f.marked} are earlier payments of bills here, and will be put down as that.`), passedSaid(f.passed, today), changedSaid(f), f.skipped > 0 && `${count(f.skipped, 'line')} couldn’t be read as a payment, so ${f.skipped === 1 ? 'it isn’t' : 'they aren’t'} counted.`].filter(Boolean).join(' ')}</Text></div>}
    {f && f.sample.length > 0 && <div><Label>{f.found > f.sample.length ? 'The latest of them' : 'What’s in it'}</Label><Rows>{f.sample.map((p, i) => <Row key={i} wrap title={p.payee || 'Payment'} detail={dateName(p.date, today)} end={<Text as="span" size={2} num tone={p.amount > 0 ? 'good' : undefined}>{money(p.amount, p.currency, { sign: p.amount > 0 })}</Text>} />)}</Rows></div>}</Stack></Sheet>;
}
