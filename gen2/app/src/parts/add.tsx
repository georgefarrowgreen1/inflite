// Adding and changing, in one sheet for everything a person makes by hand. What most of them need is there at once; the
// rest is under More. It's saved on this device straight away, connection or not, and ends in a receipt with Undo.
//
//   <AddButton over={{ day }} />                                   the round + at the top of a place
//   <AddSheet kind="event" over={{ day, space }} onClose={shut} />  no `kind`: it asks which
//   <AddSheet item={item} on="2026-12-26" onClose={shut} />         changes one; `on`: which time of a repeat it was opened from
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, Choice, Field, Fold, Glyph, Grid, Hidden, Line, Row, RoundButton, Rows, Select, Sheet, Stack, Switch, Text, say, type GlyphName } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import type { KeyState } from '../session.ts';
import { did, failed, items, load, newId, useRoute, type Change } from '../data.ts';
import { go } from '../router.ts';
import { allRead, clashSaid, clashesOf, freeNear, keptAs, sameAs, weeksFor, type Free, type How, type Near } from './clashes.ts';
import type { View } from './days.ts';
import { REMIND, addKindOf, begins, blank, bodyOf, check, checksOf, draftOf, endDay, fromNowOn, newItemOf, oftenOf, onlyThis, ownItemOf, patchOf, repeatOf, type AddKind, type Draft, type Often, type Wrong } from './draft.ts';
import { glyphOf, hrefOf } from './kinds.ts';
import { nowHere, useNow } from './now.ts';
import { PeoplePick, PlacePick, useSettled } from './pick.tsx';
import { LookOnly, SpacePick, useWhyNot } from './where.tsx';
import { addDays, beforeName, dayAt, dayName, dayShort, listOf, repeatName } from './words.ts';

export type { AddKind, Draft } from './draft.ts';
const KIND: Record<AddKind, { name: string; adds: string; glyph: GlyphName; title: string }> = {
  event: { name: 'Event', adds: 'Something at a time, or all day', glyph: glyphOf({ id: '', type: 'event' }), title: 'What is it?' }, todo: { name: 'To-do', adds: 'With a day, or whenever', glyph: glyphOf({ id: '', type: 'task' }), title: 'What is there to do?' },
  note: { name: 'Note', adds: 'Sealed, unless you share it', glyph: 'note', title: 'Title' }, list: { name: 'List', adds: 'Things to tick off', glyph: 'list', title: 'What’s it called?' }, place: { name: 'Place', adds: 'Somewhere to come back to', glyph: glyphOf({ id: '', type: 'place' }), title: 'What do you call it?' },
  person: { name: 'Person', adds: 'Someone you know, or a business', glyph: glyphOf({ id: '', type: 'person' }), title: 'Name' }, bill: { name: 'Bill', adds: 'With when it’s due', glyph: 'money', title: 'Who’s it to?' }, trip: { name: 'Trip', adds: 'Days away, tickets and packing', glyph: 'trip', title: 'Where to?' },
};
const ALL = Object.keys(KIND) as AddKind[], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], MONEY = ['GBP', 'EUR', 'USD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'JPY', 'AUD', 'CAD'];

/** Opens the sheet. One of `kinds` goes straight to it; several, or none given, asks which. `onOpen`: the sheet's kept by whoever has the button, as a page that's drawn again when the date changes must, or it'd go with what's been typed in it. */
export function AddButton({ kinds, over, label, onOpen }: { kinds?: AddKind[]; over?: Partial<Draft>; label?: string; onOpen?: () => void }) {
  const [open, set] = useState(false), one = kinds?.length === 1 ? kinds[0] : undefined;
  return <><RoundButton glyph="plus" label={label ?? (one ? `Add ${/^[aeiou]/i.test(KIND[one].name) ? 'an' : 'a'} ${KIND[one].name.toLowerCase()}` : 'Add')} popup="dialog" onClick={onOpen ?? (() => set(true))} />{open && <AddSheet kind={one} kinds={kinds} over={over} onClose={() => set(false)} />}</>;
}
export interface AddProps { kind?: AddKind; /** only offer these */ kinds?: AddKind[]; over?: Partial<Draft>; /** change this one instead */ item?: Item; on?: string; /** the one this is a copy of: it’s on then too, which is no clash */ of?: Item; onClose: () => void; /** hears of what was made or changed; without it, a new note or trip opens */ onDone?: (id: string, c: Change) => void }
export function AddSheet({ kind, kinds = ALL, item, ...rest }: AddProps) {
  const [chosen, set] = useState(item ? addKindOf(item) : kind ?? null);
  if (item && !chosen) return <Sheet of="" title="Change" onClose={rest.onClose}><Text>This can’t be changed here. Change it where it came from.</Text></Sheet>;
  if (!chosen) return <Sheet of="" title="Add" onClose={rest.onClose}><Rows>{kinds.map((k) => <Row key={k} lead={<Glyph name={KIND[k].glyph} />} title={KIND[k].name} detail={KIND[k].adds} onOpen={() => set(k)} />)}</Rows></Sheet>;
  return <Form key={chosen} kind={chosen} item={item} {...rest} />;
}

function Form({ kind, item, over, on, of, onClose, onDone }: Omit<AddProps, 'kind' | 'kinds'> & { kind: AddKind }) {
  const { today } = useNow(), a = useRef(nowHere()).current, own = item?.type === 'event' && item.data.repeat && on ? onlyThis(item, on, a) : null, [one, setOne] = useState(!!own);
  const first = (alone: boolean) => item ? draftOf(alone && own ? own.item : item, a) : blank(kind, a, over), [was, setWas] = useState(() => first(!!own)), [d, setD] = useState(was), set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const [tried, setTried] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [leaving, setLeaving] = useState(false), [more, setMore] = useState(() => !!(item ?? of) && deeper(was)), [key, setKey] = useState<KeyState | 'lost' | null>(null), sealable = !!key && key !== 'none' && key !== 'lost', fixed = useWhyNot(item);
  const [onward, setOnward] = useState(false), after = item ? fromNowOn(was, d) : null;
  const wrong: Wrong = tried ? check(d) : {}, words = KIND[kind], writes = kind === 'note' || kind === 'list', canSeal = writes && !item && d.space === 'me', dirty = JSON.stringify(d) !== JSON.stringify(was);
  // (a new note is sealed unless its writer says otherwise, once it's known that this device can. What seals it may not have come, which isn't the same as having no key)
  useEffect(() => { if (!writes || item) return; void load(() => import('../session.ts')).then((s) => s.lookForKey().catch(() => 'none' as const), () => 'lost' as const).then((k) => { setKey(k); if (kind === 'note' && k !== 'none' && k !== 'lost') { setD((x) => x.space === 'me' ? { ...x, sealed: true } : x); setWas((x) => x.space === 'me' ? { ...x, sealed: true } : x); } }); }, []);
  const which = (alone: boolean) => { const next = first(alone); setOne(alone); setWas(next); setD(next); };
  const close = () => { if (dirty && !leaving && !busy) setLeaving(true); else onClose(); };

  async function save() {
    if (busy) return; const bad = check(d); setError('');
    if (Object.keys(bad).length) { setTried(true); if (bad.last || bad.until || (bad.day && !d.vote && kind === 'bill')) setMore(true); requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus())); return; }
    setBusy(true);
    try {
      const title = d.title.trim(); let c: Change;
      if (item) {
        const patch = patchOf(was, after && onward ? { ...d, repeat: after } : d); if (!patch) return onClose();
        if (one && own && item.type === 'event') { c = items.make(ownItemOf(own.item, was, d)); const rest = items.change(item.id, { data: { except: own.except } }); say(`“${title}” is changed, only this time`, () => { void items.undo(c).then(() => items.undo(rest)); }); }
        else { c = items.change(item.id, patch); did(`“${title}” is changed`, c); }
      } else {
        if (d.sealed && canSeal) {
          const s = await load(() => import('../session.ts')); if (!await s.openKey()) throw new Error('That passkey can’t open your account key. Open it in Settings, or turn off Sealed.');
          const id = newId('document'), sealed = await s.sealNote({ id, title, body: kind === 'note' ? bodyOf(d.notes) : '', checks: kind === 'list' ? checksOf(d.lines, () => newId('document')) : undefined }); c = items.make({ id, type: 'document', title: '', sealed: true, data: { kind: kind === 'list' ? 'list' : 'note', sealed } });
        } else c = items.make(newItemOf(d));
        did(`“${title}” is added`, c);
      }
      onClose(); if (onDone) onDone(c.id, c); else if (!item && (writes || kind === 'trip')) go(hrefOf({ id: c.id, type: writes ? 'document' : 'trip', data: { kind } }));
    } catch (e) { setError(e instanceof Error && e.name === 'Error' ? e.message : failed(e).message); } finally { setBusy(false); }
  }

  const title = <Field label={words.title} value={d.title} onInput={(v) => set({ title: v })} error={wrong.title} maxLength={500} autoFocus={kind !== 'place'} onEnter={() => { void save(); }} />;
  const space = !item && <SpacePick value={d.space} onChange={(v) => set({ space: v, sealed: v === 'me' && kind === 'note' && sealable, vote: v !== 'me' && d.vote })} />;
  const notes = <Field label="Notes" rows={3} value={d.notes} onInput={(v) => set({ notes: v })} />;
  const seal = canSeal && key && <Rows><Row wrap title="Sealed" detail={key === 'lost' ? 'What seals it didn’t arrive, so this can’t be sealed yet. Check your connection, then open InFlite again.' : key === 'none' ? 'This needs an account key open on this device. You can see to that in Settings.' : 'Only your devices can open it, and search can’t find it.'} end={<Switch label="Sealed" on={d.sealed} disabled={!sealable} onChange={(v) => set({ sealed: v })} />} /></Rows>;
  const day = (label: string) => <Field label={label} type="date" value={d.day} onInput={(v) => setD(begins(d, { day: v }))} error={wrong.day} />;
  return <Sheet of={kind === 'bill' ? 'money' : ''} title={item ? `Change ${words.name.toLowerCase()}` : `New ${words.name.toLowerCase()}`} onClose={close} footer={fixed ? undefined : leaving ? <><Button onClick={() => setLeaving(false)}>Keep going</Button><Button kind="bad" onClick={onClose}>{item ? 'Leave it as it was' : 'Throw it away'}</Button></> : <Button kind="go" disabled={busy} onClick={() => { void save(); }}>{busy ? 'Saving' : item ? 'Save' : 'Add'}</Button>}>
    {item && fixed ? <LookOnly item={item} /> : <>{item && <span data-own={item.id} hidden />}
      {leaving && <Banner>{item ? 'You haven’t saved what you changed.' : 'You haven’t added this yet.'}</Banner>}{error && <Banner tone="bad">{error}</Banner>}
      {own && <Choice label="Which ones" value={one ? 'one' : 'all'} onChange={(v) => which(v === 'one')} options={[{ value: 'one', label: `Only ${dayName(on!, today)}` }, { value: 'all', label: 'Every one' }]} />}
      {kind === 'place' && <PlacePick label={item ? 'Move it' : 'Find it'} chosen={d.at ? d.address || d.title || 'a place' : undefined} error={wrong.at} onPick={(p) => set({ at: { lat: p.lat, lon: p.lon }, address: p.detail ? `${p.label}, ${p.detail}` : p.label, title: d.title || p.label })} />}
      {title}
      {kind === 'event' && <>
        <Choice label="When" value={d.vote ? 'vote' : d.allDay ? 'day' : 'time'} onChange={(v) => { const n = { vote: v === 'vote', allDay: v === 'day' }; set(v === 'time' && !d.from ? { ...n, from: '09:00', to: '10:00' } : v === 'vote' && !d.times.length ? { ...n, times: [d.day, d.day].map((x, i) => ({ id: `t${i + 1}`, day: x, from: i ? '' : d.from })) } : n); }} options={[{ value: 'time', label: 'At a time' }, { value: 'day', label: 'All day' }, ...(d.space !== 'me' && (!item || was.vote) ? [{ value: 'vote' as const, label: 'Vote on it' }] : [])]} />
        {d.vote ? <Times d={d} set={set} error={wrong.times} item={item} /> : d.allDay ? <Grid min="small">{day('First day')}<Field label="Last day" type="date" value={d.until || d.day} min={d.day} onInput={(v) => set({ until: v === d.day ? '' : v })} error={wrong.until} /></Grid>
          : <>{day('Day')}<Grid min="small"><Field label="Starts" type="time" value={d.from} onInput={(v) => setD(begins(d, { from: v }))} error={wrong.from} hint={d.repeat && d.zone !== a.zone ? `On ${d.zone.split('/').pop()!.replaceAll('_', ' ')}’s clocks` : undefined} /><Field label="Ends" type="time" value={d.to} onInput={(v) => set({ to: v })} error={wrong.to} hint={d.day && endDay(d) > d.day ? dayName(endDay(d), today) : undefined} /></Grid><Clash d={d} setD={setD} item={item ?? of} how={item ? one ? 'one' : 'all' : was.repeat ? 'copy' : null} /></>}</>}
      {kind === 'todo' && <Grid min="small">{day('Day, if it has one')}{d.day && <Field label="Time, if it matters" type="time" value={d.from} onInput={(v) => set({ from: v })} />}</Grid>}
      {kind === 'note' && !item && <Field label="What do you want to keep?" rows={6} value={d.notes} onInput={(v) => set({ notes: v })} />}
      {kind === 'list' && !item && <Field label="What’s on it" rows={6} hint="One on each line." value={d.lines} onInput={(v) => set({ lines: v })} />}
      {kind === 'person' && <><Field label="Email" type="text" inputMode="email" autoComplete="off" value={d.email} onInput={(v) => set({ email: v })} error={wrong.email} /><Field label="Phone" type="tel" autoComplete="off" value={d.phone} onInput={(v) => set({ phone: v })} /></>}
      {kind === 'bill' && <Grid min="small"><Field label={`How much (${d.currency})`} inputMode="decimal" value={d.amount} placeholder="42.10" onInput={(v) => set({ amount: v })} error={wrong.amount} />{day('Due')}</Grid>}
      {after && <Stack gap={2}><Choice label="Which ones" value={onward ? 'all' : 'one'} onChange={(v) => setOnward(v === 'all')} options={[{ value: 'one', label: 'Only this one' }, { value: 'all', label: 'This and all after' }]} /><Text size={2} tone="mut" live>{`After this one, ${repeatName(onward ? after : d.repeat!, d.day, today).replace(/^E/, 'e')}.`}</Text></Stack>}
      {kind === 'trip' && <Grid min="small">{day('First day')}<Field label="Last day" type="date" value={d.until || d.day} min={d.day} onInput={(v) => set({ until: v === d.day ? '' : v })} error={wrong.until} /></Grid>}
      {space}{kind === 'note' && seal}
      {!writes || (kind === 'list' && !item) ? <Fold label={more ? 'Less' : 'More'} open={more} onToggle={setMore}><Deeper d={d} set={set} wrong={wrong} notes={notes} today={today} seal={kind === 'list' ? seal : null} /></Fold> : null}
    </>}</Sheet>;
}
const deeper = (d: Draft) => !!(d.place || (d.notes && d.kind !== 'note') || d.repeat || d.alerts.length || d.people.length || d.birthMonth || d.address && d.kind === 'person' || d.auto);
type Set = (p: Partial<Draft>) => void;
/** What only some of them need. */
function Deeper({ d, set, wrong, notes, today, seal }: { d: Draft; set: Set; wrong: Wrong; notes: ComponentChildren; today: string; seal: ComponentChildren }) {
  switch (d.kind) {
    case 'event': return <><Field label="Where" value={d.place} onInput={(v) => set({ place: v })} maxLength={300} />{!d.vote && <Repeats d={d} set={set} wrong={wrong} today={today} />}<Reminder d={d} set={set} /><PeoplePick value={d.people} onChange={(people) => set({ people })} />{notes}</>;
    case 'todo': return <><Repeats d={d} set={set} wrong={wrong} today={today} />{d.day && <Reminder d={d} set={set} />}{notes}</>;
    case 'person': return <><Choice label="What they are" value={d.business ? 'business' : 'person'} onChange={(v) => set({ business: v === 'business' })} options={[{ value: 'person', label: 'A person' }, { value: 'business', label: 'A business' }]} />{!d.business && <Birthday d={d} set={set} error={wrong.birthday} />}<Field label="Address" rows={2} value={d.address} onInput={(v) => set({ address: v })} />{notes}</>;
    case 'place': return <Field label="Address" rows={2} value={d.address} onInput={(v) => set({ address: v })} maxLength={500} />;
    case 'bill': return <><Repeats d={d} set={set} wrong={wrong} today={today} /><Select label="Currency" value={d.currency} onChange={(currency) => set({ currency })} options={[...new Set([...MONEY, d.currency])].map((c) => ({ value: c, label: c }))} /><Rows><Row wrap title="Taken by itself" detail="A subscription, or a direct debit you don’t have to remember." end={<Switch label="Taken by itself" on={d.auto} onChange={(auto) => set({ auto })} />} /></Rows></>;
    case 'trip': return <><Field label="Place" value={d.place} onInput={(v) => set({ place: v })} maxLength={200} />{notes}</>;
    default: return <>{seal}</>;
  }
}
function Repeats({ d, set, wrong, today }: { d: Draft; set: Set; wrong: Wrong; today: string }) {
  const often = oftenOf(d.repeat, d.day), own = often === 'own' && d.repeat ? [{ value: 'own' as const, label: repeatName(d.repeat, d.day || today, today) }] : [];
  return <><Select<Often> label="Repeats" value={often} onChange={(v) => set({ repeat: repeatOf(v, d.repeat) })} options={[{ value: 'no', label: 'Never' }, { value: 'day', label: 'Every day' }, { value: 'weekdays', label: 'Every weekday' }, { value: 'week', label: 'Every week' }, { value: 'fortnight', label: 'Every two weeks' }, { value: 'month', label: 'Every month' }, { value: 'year', label: 'Every year' }, ...own]} />
    {d.repeat && !d.repeat.count && <Field label="Until, if it stops" type="date" value={d.repeat.until ?? ''} min={d.day} error={wrong.last} onInput={(v) => { const { until: _, ...rest } = d.repeat!; set({ repeat: v ? { ...rest, until: v } : rest }); }} />}</>;
}
function Reminder({ d, set }: { d: Draft; set: Set }) {
  const timed = d.kind === 'event' ? !d.allDay : !!d.from, saying = (m: number) => timed ? beforeName(m) : m === 0 ? 'On the day, at 09:00' : `${beforeName(m)}, at 09:00`, usual: readonly number[] = timed ? REMIND.timed : REMIND.day, now = d.alerts.join();
  // (a to-do with a time is always said at that time, so there's no choosing not to be told)
  const none = d.kind === 'todo' && timed ? 'At the time' : 'No reminder', shown = usual.filter((m) => !(d.kind === 'todo' && timed && m === 0));
  return <Select label="Reminder" value={now} onChange={(v) => set({ alerts: v ? v.split(',').map(Number) : [] })} options={[{ value: '', label: none }, ...shown.map((m) => ({ value: String(m), label: saying(m) })), ...(now && !shown.map(String).includes(now) ? [{ value: now, label: listOf(d.alerts.map(saying)) }] : [])]} />;
}
function Birthday({ d, set, error }: { d: Draft; set: Set; error?: string }) {
  return <Stack gap={2}><Grid min="small"><Select label="Birthday month" value={d.birthMonth} onChange={(birthMonth) => set({ birthMonth })} options={[{ value: '', label: 'Not known' }, ...MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))]} /><Field label="Day" inputMode="numeric" value={d.birthDay} onInput={(birthDay) => set({ birthDay })} maxLength={2} error={error} /><Field label="Year, if you know it" inputMode="numeric" value={d.birthYear} onInput={(birthYear) => set({ birthYear })} maxLength={4} /></Grid></Stack>;
}
/* ---- what else is on then ---- */
/** The days round these times, a week at a time, as Day asks for them: so what's here already is enough with no connection. */
function useRound(all: Draft[], item: Item | undefined, how: How = null): { days: View[]; near: Near; read: boolean } {
  const { now, zone } = useNow(), [kin, know] = useState<string[] | null>(item ? null : []), own = item?.type === 'event' && item.data.series;
  useEffect(() => { if (item) void items.all(sameAs(item)).then((x) => know(x.map((i) => i.id)), () => know([])); }, [item?.id]);
  const near: Near = { zone, now, ...keptAs(item, how, zone), except: [...item ? [item.id] : [], ...own ? [own] : [], ...kin ?? []], links: item?.links }, weeks = useSettled(weeksFor(all, near).slice(0, WEEKS).join()).split(',');
  // (always as many calls, as hooks have to be: one with nothing to ask for asks for nothing)
  const got = Array.from({ length: WEEKS }, (_, i) => useRoute('day.get', weeks[i] ? { query: { from: weeks[i], to: addDays(weeks[i], 7) } } : null, { fresh: 60e3 }).data);
  return { near, ...useMemo(() => { const here = got.flatMap((x) => x ?? []); return { days: kin ? here.flatMap((x) => x.days) : [], read: here.every((x) => allRead(x.missing)) }; }, [kin, ...got]) };
}
/** Five times of a repeat, each of which may go on into another week. */
const WEEKS = 10;
/** What the time chosen runs into, said quietly and never in the way of adding it, with times near it that are free. */
export function Clash({ d, setD, item, how }: { d: Draft; setD: (f: (d: Draft) => Draft) => void; item?: Item; how: How }) {
  // (worked out when a time or a day changes, and not again for each letter of a name)
  const { days, near, read } = useRound([d], item, how), when = [days, near.now, near.zone, how, d.day, d.until, d.from, d.to, d.repeat], said = useMemo(() => clashSaid(clashesOf(d, days, near), near), when), [took, take] = useState<Free | null>(null), still = took?.from === d.from && (!!d.repeat || took.day === d.day);
  const free = useMemo(() => said && read ? freeNear(d, days, near) : [], [said, read, ...when]);
  const move = (f: Free, at: HTMLElement) => {
    // (the buttons go once there's no clash, and would take a keyboard's cursor with them. A finger's would only bring up the clock)
    if (at.matches(':focus-visible')) at.closest('dialog')?.querySelector<HTMLElement>('input[type="time"]')?.focus();
    setD((x) => begins(x, x.repeat ? { from: f.from } : { day: f.day, from: f.from })); take(f);
  };
  return <><Hidden live>{said || (still ? `Moved to ${dayShort(took!.day, dayAt(near.zone, near.now))}, ${took!.from}` : '')}</Hidden>{said && <Stack gap={2}><Text size={2} tone="mut">{said}</Text>{free.length > 0 && <Line>{free.map((f) => <Button key={f.label} onClick={(e) => move(f, e.currentTarget)}>{f.label}</Button>)}</Line>}</Stack>}</>;
}
/** The times people are asked to choose between. */
function Times({ d, set, error, item }: { d: Draft; set: Set; error?: string; item?: Item }) {
  const change = (id: string, p: Partial<Draft['times'][number]>) => set({ times: d.times.map((t) => t.id === id ? { ...t, ...p } : t) }), next = () => `t${Math.max(0, ...d.times.map((t) => Number(/^t(\d+)$/.exec(t.id)?.[1] ?? 0))) + 1}`;
  const each = d.times.map((t): Draft => ({ ...d, vote: false, allDay: false, repeat: null, day: t.day, until: '', from: t.from, to: '' })), { days, near } = useRound(each, item), over = each.map((x) => clashSaid(clashesOf(x, days, near), near));
  return <Stack gap={3}>{d.times.map((t, i) => <Stack key={t.id} gap={2}><Grid min="small"><Field label={`Day ${i + 1}`} type="date" value={t.day} onInput={(day) => change(t.id, { day })} error={i ? undefined : error} /><Field label={`Time ${i + 1}`} type="time" value={t.from} onInput={(from) => change(t.id, { from })} /></Grid>{over[i] && <Text size={2} tone="mut">{over[i]}</Text>}</Stack>)}
    <Hidden live>{over.flatMap((x, i) => x ? [`Time ${i + 1}: ${x}.`] : []).join(' ')}</Hidden>
    <Stack gap={2}>{d.times.length < 8 && <Button glyph="plus" onClick={() => set({ times: [...d.times, { id: next(), day: d.times.at(-1)?.day ?? d.day, from: '' }] })}>Another time</Button>}{d.times.length > 2 && <Button onClick={() => set({ times: d.times.slice(0, -1) })}>Take out the last one</Button>}</Stack></Stack>;
}
