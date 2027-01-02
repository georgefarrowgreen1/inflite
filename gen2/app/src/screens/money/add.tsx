// Adding an investment, or following one: found by its name, then how many and what they cost. And changing what's written down of one.
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { AmountField, Button, Choice, Empty, Field, Row, Rows, Select, Sheet, Stack, Text, Waiting, type Amount } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { answer, did, failed, type CallFailed, items, kept, me, online, useRoute } from '../../data.ts'; import { go } from '../../router.ts';
import { deep14 } from '../../native/here.ts'; import { useNow } from '../../parts/now.ts'; import { useSettled } from '../../parts/pick.tsx'; import { SpacePick } from '../../parts/where.tsx'; import { isDay, money, unitsOf } from '../../parts/words.ts';
import { unitsFrom } from './forms.ts'; import { HELD, manySaid, whatSaid, type Kind } from './held.ts'; import { EachField, useEach } from './trade.tsx'; import { many, priceSaid, typedMany } from './trades.ts'; import { isSold, type Cash } from './sums.ts';

/** Where one of them opens, beside Investments. */
export const pathOf = (of: { item?: { id: string } | null; symbol: string }) => of.item ? `/money/held/${encodeURIComponent(of.item.id)}` : `/money/company?symbol=${encodeURIComponent(of.symbol)}`;

/* ---- what kind of thing each is ---- */
/** By symbol, as they've been learnt on this device: what's held doesn't say. */
export const kinds = signal<Record<string, Kind | undefined>>({}); let whose = '';
async function recall() { const who = me.peek()?.account ?? ''; if (whose === who) return; whose = who; const had = await kept.get<Record<string, Kind>>('money.kinds').catch(() => undefined); if (whose === who) kinds.value = { ...had }; }
export async function learn(symbol: string, kind: Kind) { await recall(); if (kinds.peek()[symbol] === kind) return; kinds.value = { ...kinds.peek(), [symbol]: kind }; void kept.set('money.kinds', kinds.peek()).catch(() => {}); }
/** Asks what each is, one at a time, for as long as that's wanted. Gives whether any are still to come. */
export function useKinds(symbols: string[], wanted: boolean): boolean {
  const [busy, set] = useState(false), all = [...new Set(symbols.filter(Boolean))].sort().join(' '); useEffect(() => { void recall(); }, []);
  useEffect(() => {
    if (!wanted || !all || !online.value) return; let on = true; void (async () => { await recall(); for (const symbol of all.split(' ')) { if (!on) return; if (kinds.peek()[symbol]) continue; set(true); try { const { data } = await answer('money.company', { query: { symbol } }); await learn(symbol, data.kind); } catch (e) { if (failed(e).code === 'slow_down') break; } } if (on) set(false); })(); return () => { on = false; };
  }, [all, wanted, online.value]); return busy;
}

/* ---- finding one ---- */
export interface Pick { symbol: string; name: string; quoted?: string; kind?: Kind; /** written without a connection: its name is theirs to say */ typed?: boolean }
type Found = AnswerOf<'money.find'>['found'][number];
/** They've looked up as many new names as they can in a day, which core says in words and trying again won't change. (Too many tries in a minute is over in one.) */
export const spent = (e: CallFailed | null) => e?.code === 'slow_down' && (e.retry ?? 0) > 60;
/** What's typed, when it could be a symbol. Said as one, since nobody has checked. */
const symbolIn = (s: string) => { const t = s.trim().toUpperCase(); return /^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$/.test(t) ? t : null; };
export function follow(p: Pick, space = 'me') { const c = items.make({ type: 'money', title: p.name, space, data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: p.symbol, ...(p.quoted ? { quoted: p.quoted } : {}) } }); did(`You’re following “${p.name}”`, c); return c; }
/** `watch`: to follow, and not to own. */
export function FindSheet({ watch, held, onPick, onHand, onClose }: { watch?: boolean; /** what's there already, by its symbol */ held: Cash[]; onPick: (p: Pick) => void; onHand: () => void; onClose: () => void }) {
  const [typed, set] = useState(''), q = useSettled(typed.trim(), 350), on = online.value, found = useRoute('money.find', q && on ? { query: { q } } : null, { keep: false, fresh: 60e3 }), all = found.data?.found.filter((f) => watch || (f.kind !== 'index' && f.kind !== 'currency')), settled = q === typed.trim() && !found.waiting, symbol = symbolIn(typed), out = spent(found.error), away = !on || found.error?.code === 'offline';
  // (nobody can own an index or a currency, though a fund can follow one)
  const mine = (f: { symbol: string }) => held.filter((i) => i.data.symbol === f.symbol && i.owner === me.value?.account).sort((a, b) => Number(isSold(a)) - Number(isSold(b)))[0], open = (i: Cash) => { onClose(); go(pathOf({ item: i, symbol: '' })); };
  const choose = (f: Found) => { const i = mine(f); void learn(f.symbol, f.kind); if (i && (watch || i.data.kind === 'holding')) open(i); else onPick({ symbol: f.symbol, name: f.name, quoted: f.quoted, kind: f.kind }); };
  const hand = !watch && <Button wide={!all?.length} onClick={onHand}>Add it by hand</Button>, had = symbol ? mine({ symbol }) : undefined, here = had && (watch || had.data.kind === 'holding'), bySymbol = symbol && <Button wide onClick={() => { if (here) open(had); else onPick({ symbol, name: symbol, typed: true }); }}>{here ? `Open ${had.title}` : `${watch ? 'Follow' : 'Use the symbol'} ${symbol}`}</Button>;
  return <Sheet of="money" title={watch ? 'Follow something' : 'Add an investment'} onClose={onClose}><Stack>
    {/* (an app that draws its own sheets keeps this over what's found, as it's told that it's for looking) */}<Field label="Its name or symbol" type={deep14() ? 'search' : undefined} value={typed} onInput={set} autoFocus maxLength={60} hint={!typed ? 'A company, a fund, an investment trust or a cryptocurrency. RR.L is a symbol.' : undefined} />
    {away ? typed.trim() && <Stack gap={3}><Text>{`You’re offline, so InFlite can’t look it up. ${here ? 'You have that one here already.' : symbol ? 'If that’s its symbol, its price comes when you’re online.' : watch ? 'Write its symbol to follow it now, or try again when you’re online.' : 'You can write it down yourself.'}`}</Text>{bySymbol}{hand}</Stack>
      : out ? <Stack gap={3}><Text live>{found.error!.message}</Text>{bySymbol}{hand}</Stack> : found.error && !all ? <Stack gap={3}><Text live tone="bad">{found.error.message}</Text><Button onClick={() => { void found.refresh(); }}>Try again</Button>{hand}</Stack>
      : !q || !typed.trim() ? null : !all || !settled && !all.length ? <Waiting lines={3} label="Looking it up" /> : !all.length ? <Empty title={`Nothing found for “${q}”`} action={hand}>{watch ? 'Try its full name, or its symbol. One that isn’t traded can’t be followed, as it has no price.' : 'Try its full name, or its symbol. One that isn’t traded can still be written down.'}</Empty>
      : <Stack gap={3}><Rows>{all.map((f) => { const i = mine(f); return <Row key={f.symbol} wrap title={f.name} detail={whatSaid(f)} onOpen={() => choose(f)} end={i ? i.data.kind === 'watch' ? 'Following' : isSold(i) ? 'You had this' : 'You have this' : undefined} />; })}</Rows>{hand && <div>{hand}</div>}</Stack>}</Stack></Sheet>;
}

/* ---- how many, and what they cost ---- */
const AMONG = [{ value: '', label: 'Not said' }, ...Object.entries(HELD).map(([value, label]) => ({ value, label }))];
/** One that's been found, one that was only followed and is now theirs, or (`item`, a holding) changing what's written down. */
export function HoldingSheet({ pick, item, now, sells, onClose, onDone }: { pick?: Pick; item?: Cash; /** what one sells for, when that's known already */ now?: number | null; /** and what it's sold in */ sells?: string | null; onClose: () => void; onDone?: (id: string) => void }) {
  const { today } = useNow(), d = item?.data, was = d?.kind === 'holding' ? d : null, symbol = d?.symbol ?? pick?.symbol ?? '', told = useRoute('money.company', symbol && now === undefined ? { query: { symbol } } : null, { fresh: 60e3 }), into = sells ?? told.data?.quoted, known = d?.quoted ?? into ?? pick?.quoted, quoted = known ?? d?.currency ?? 'GBP', price = into && into !== quoted ? null : now ?? told.data?.price ?? null;
  const older = item?.source === 'gen1-markets', bought = !!was?.trades?.length, had = was?.each !== undefined && (was.quoted ?? quoted) === quoted ? was.each : null, whole = was !== null && had === null && was.cost !== undefined, first = useState({ name: item?.title ?? (pick?.typed ? '' : pick?.name ?? ''), units: was?.units ? typedMany(was.units) : '', since: was?.since ?? '', held: d?.held ?? '', account: d?.account ?? '' })[0];
  const [name, setName] = useState(first.name), [units, setUnits] = useState(first.units), [by, setBy] = useState<'each' | 'all'>(whole ? 'all' : 'each'), [all, setAll] = useState<Amount>(was?.cost ?? null), [since, setSince] = useState(first.since), [held, setHeld] = useState<string>(first.held), [account, setAccount] = useState(first.account), [space, setSpace] = useState('me'), [tried, tryIt] = useState(false), [error, no] = useState(''), [leaving, leave] = useState(false), each = useEach(had, price, quoted);
  const n = unitsFrom(units), sinceWrong = !since ? '' : !isDay(since) ? 'Choose a day.' : since > today ? 'That day hasn’t come yet.' : '', nameWrong = !name.trim() ? pick?.typed ? `What’s ${symbol} called?` : 'Give it a name.' : '', costWrong = by === 'all' ? all === 'unclear' : each.unsure, okay = (bought || n !== null) && !sinceWrong && !nameWrong && (bought || !costWrong);
  const changed = name !== first.name || units !== first.units || since !== first.since || held !== first.held || account !== first.account || (by === 'all' ? all !== (was?.cost ?? null) : each.price !== had);
  const typedCost = typeof each.price === 'number' && by === 'each' ? each.price : null, sum = n !== null && typedCost !== null ? Math.round(n * typedCost * unitsOf(quoted)) : null;
  const save = () => {
    if (!okay) return tryIt(true); const paid = typeof all === 'number' ? all : null, costs = by === 'all' ? { cost: paid, each: paid !== null && quoted === 'GBP' ? +(paid / 100 / n!).toPrecision(10) : null } : { each: typedCost, cost: sum !== null && quoted === 'GBP' ? sum : null };
    // (how many and what they cost always go together: neither means anything without the other. What it's sold in is only said when it's known, or it's what they've given a price in)
    const counts = bought ? {} : { kind: 'holding' as const, units: n!, quoted: known || typedCost !== null ? quoted : null, ...costs }, place = older ? {} : { held: held || null, account: account.trim() || null, ...(bought ? {} : { since: since || null }) }, tidy = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));
    try {
      if (item) { const data = Object.fromEntries(Object.entries({ ...counts, ...place }).filter(([k, v]) => 'units' in counts && k in counts || (v ?? undefined) !== (d as Record<string, unknown>)[k])), title = name.trim(); did(was ? `“${title}” is changed` : `“${title}” is in your investments`, items.change(item.id, { ...(title === item.title || older ? {} : { title }), data })); onDone?.(item.id); }
      else { const c = items.make({ type: 'money', title: name.trim(), space, data: { amount: 0, currency: 'GBP', symbol, ...tidy(counts), ...tidy(place) } as unknown as Cash['data'] }); did(`“${name.trim()}” is in your investments`, c); onDone?.(c.id); }
      onClose();
    } catch (e) { no(failed(e).message); }
  };
  if (leaving) return <Sheet of="money" title="Leave without saving?" onClose={() => leave(false)} footer={<><Button onClick={() => leave(false)}>Keep going</Button><Button kind="bad" onClick={onClose}>Leave</Button></>}><Text>What you’ve typed won’t be kept.</Text></Sheet>;
  return <Sheet of="money" title={was ? 'Change this investment' : name && !pick?.typed ? name : symbol} onClose={() => { if (changed) leave(true); else onClose(); }} footer={<Button kind="go" disabled={(tried || each.unsure) && !okay} onClick={save}>{was ? 'Save' : 'Add it'}</Button>}><Stack>
    {error && <Text tone="bad" live>{error}</Text>}
    {!was && price !== null && <Text>{`${symbol} is ${priceSaid(price, quoted)} now.`}</Text>}{!was && pick?.typed && !online.value && <Text>Its price comes when you’re online.</Text>}
    {older ? <Text>{`Its name, and when you bought it, are still changed in the older InFlite, until your investments have moved here.`}</Text> : (was || pick?.typed) && <Field label="Name" value={name} onInput={setName} maxLength={200} error={tried ? nameWrong || undefined : undefined} />}
    {bought ? <Text>{`You have ${manySaid(was!.units ?? 0, symbol)}, worked out from what you’ve bought and sold. Change those to change it.`}</Text> : <>
      <Field label="How many" value={units} onInput={(v) => { setUnits(v); no(''); }} inputMode="decimal" autoFocus={!was && !pick?.typed} error={tried && n === null ? 'How many? Write it as a number, like 40 or 10.5.' : undefined} onEnter={save} />
      <Choice label="What you know of the cost" value={by} onChange={setBy} options={[{ value: 'each', label: 'What each cost' }, { value: 'all', label: 'What all of it cost' }]} />
      {by === 'each' ? <EachField of={each} label="What each cost" use={false} hint="On average. Leave it empty if you don’t know." onEnter={save} /> : <AmountField label="What all of it cost" value={all} onChange={setAll} currency="GBP" hint="Fees can go in too. Leave it empty if you don’t know." onEnter={save} />}
      {sum !== null && !each.unsure && <Text live>{`${many(n!)} at ${priceSaid(typedCost!, quoted)} is ${money(sum, quoted)}.`}</Text>}
      {!older && <Field label="When you bought it" type="date" max={today} value={since} onInput={setSince} error={sinceWrong || undefined} hint={`${since ? '' : 'Leave it empty if you don’t know. '}Its dividends are counted from here.`} />}</>}
    {!older && <><Select label="What it’s held in" value={held} onChange={setHeld} options={AMONG} /><Field label="Account" value={account} onInput={setAccount} maxLength={100} hint="Whoever looks after it, if you’d like that said." /></>}
    {!item && <SpacePick value={space} onChange={setSpace} />}<Text size={2} tone="mut">This only writes it down. Nothing is bought.</Text></Stack></Sheet>;
}
