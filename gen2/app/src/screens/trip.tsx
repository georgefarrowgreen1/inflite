// A trip: its days, with what's booked and what's planned on each, and everything that goes with it, to look at together.
import { useMemo, useState } from 'preact/hooks';
import { Button, DayNote, Detail, Field, Fold, Glyph, Grid, Grow, Label, Line, Moment, RouteLine, Row, Rows, Select, Sheet, Stack, Switch, Text, Waiting, Written, say, type GlyphName } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { did, failed, items, newId, useItem, useRoute, type Change } from '../data.ts';
import { AddSheet, type AddKind, type Draft } from '../parts/add.tsx';
import { runName, type View } from '../parts/days.ts';
import { footOf, leadOf, plainOf } from '../parts/facts.ts';
import { ItemRow, MomentLine, useSendChat } from '../parts/item.tsx';
import { hrefOf, kindOf } from '../parts/kinds.ts';
import { LinkSheet } from '../parts/link.tsx';
import { MapView } from '../parts/map/map.tsx';
import { useNow } from '../parts/now.ts';
import { FilePick, TickRow } from '../parts/pick.tsx';
import { removedSaid } from '../parts/removed.ts';
import { staysWith, writable } from '../parts/rights.ts';
import { toKm } from '../parts/sky.ts';
import { Failed, Gone, MissingSources } from '../parts/state.tsx';
import { PARTS, GOES, blankPart, checkPart, costOf, draftPart, inForecast, partOf, partsIn, stopsOn, tripDays, withPart, type Part, type PartDraft, type Stop, type Trip } from '../parts/trip.ts';
import { LookOnly, SpacePick, useSpaces, useWhyNot } from '../parts/where.tsx';
import { Because, History } from '../parts/why.tsx';
import { addDays, count, degrees, listOf } from '../parts/words.ts';
import { closePane, go, useTitle, type ScreenProps } from '../router.ts';
import { me } from '../data.ts';
import { decode } from '@inflite/fit/route/line.ts'; import { drawn, lineSaid } from './fitness/route.ts';

export default function OneTrip({ params }: ScreenProps) {
  const id = params.id!, { item } = useItem(id), r = useRoute('items.get', { params: { id } }); useTitle(item?.title);
  if (item === null || r.error?.code === 'not_found' || (item && item.type !== 'trip')) return <Gone what="This trip" href="/library?kind=trip" back="Go to your trips" />;
  if (!item) return r.error && !r.waiting ? <Failed error={r.error} what="This trip" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={5} label="Opening the trip" />;
  return <Whole trip={item} history={r.data?.history ?? []} />;
}
export type Open = '' | 'add' | 'change' | 'share' | 'link' | 'remove' | { part: Part | null } | { kind: AddKind; over?: Partial<Draft> };
function Whole({ trip, history }: { trip: Trip; history: Parameters<typeof History>[0]['entries'] }) {
  const { zone, now, today } = useNow(), { spaces } = useSpaces(), fixed = useWhyNot(trip), [open, set] = useState<Open>(''), [past, look] = useState(false), shut = () => set(''), chat = useSendChat(trip), a = { zone, now }, days = tripDays(trip, zone);
  const with_ = useRoute('items.list', { query: { link: trip.id, limit: 100 } }), linked = (with_.data?.items ?? []).filter((x) => x.id !== trip.data.packing), goes = new Set([...linked.map((x) => x.id), ...trip.links]), plans = useRoute('day.get', days.length ? { query: { from: days[0]!, to: addDays(days.at(-1)!, 1) } } : null);
  const { groups, costs, placed } = goesWith(linked);
  const notes = plainOf(trip.data.notes);
  return <Detail title={trip.title} lead={[leadOf(trip, a), trip.data.place && !trip.title.includes(trip.data.place) && trip.data.place].filter(Boolean).join(', ') || undefined} from={footOf(trip, spaces, me.value?.account ?? '')}
    main={!fixed && <><Button kind="go" glyph="plus" onClick={() => set('add')}>Add to the trip</Button><Button onClick={() => set('change')}>Change</Button></>}
    more={fixed ? chat.entry : [...(writable(spaces).length > 0 ? [{ label: 'Who can see it', glyph: 'people' as const, onPick: () => set('share') }] : []), ...chat.entry, { label: 'Remove', glyph: 'bin', onPick: () => { did(removedSaid(`“${trip.title}”`), items.remove(trip.id)); closePane(); } }]}>
    <LookOnly item={trip} /><Because item={trip} />{notes && <Written>{notes}</Written>}
    {plans.data && <MissingSources all={plans.data.missing} />}
    {days.length ? <Days trip={trip} days={days} views={plans.data?.days} goes={goes} place={placed.find((p) => p.type === 'place')?.id} onPart={fixed ? undefined : (part) => set({ part })} /> : <Text tone="mut">{fixed ? 'It has no dates yet.' : 'It has no dates yet. Add what’s booked, or choose Change to say when it is.'}</Text>}
    <Where trip={trip} linked={linked} /><Packing trip={trip} fixed={!!fixed} />
    {groups.map(([name, all]) => all.length > 0 && <div key={name}><Label>{name}</Label><Rows>{all.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>)}
    {costs.length > 0 && <div><Label end={<Text as="span" num>{costOf(costs)}</Text>}>Costs</Label><Rows>{costs.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>}
    {history.length > 0 && <Fold label="History" open={past} onToggle={look}><History entries={history} label={null} /></Fold>}
    <Over trip={trip} linked={with_.data?.items ?? []} open={open} set={set} />{chat.sheet}</Detail>;
}
/** What goes with it, by what it is. (The iPhone app's own page has the same: ../native/trip.tsx) */
export function goesWith(linked: Item[]): { groups: [string, Item[]][]; costs: Item[]; placed: Item[] } {
  const has = (...kinds: string[]) => linked.filter((x) => kinds.includes(kindOf(x))), placed = has('place'), polls = linked.filter((x) => x.type === 'event' && x.data.poll && !x.data.poll.settled);
  return { placed, costs: has('bill', 'payment', 'subscription', 'money'), groups: [['To decide', polls], ['Places', placed], ['Tickets and files', has('file', 'folder')], ['Notes and lists', has('note', 'list', 'document')], ['Routes', has('route')], ['To do', has('task')], ['People', has('person', 'business')]] };
}
/** Whatever's open over it: what can be added, one booking, who can see it. */
export function Over({ trip, linked, open, set }: { trip: Trip; linked: Item[]; open: Open; set: (o: Open) => void }) {
  const { zone, today } = useNow(), days = tripDays(trip, zone), shut = () => set(''), over: Partial<Draft> = { space: trip.space, ...(days[0] ? { day: days[0] < today && days.at(-1)! >= today ? today : days[0] } : {}) };
  const add = (id: string) => { shut(); try { items.change(trip.id, { links: [...trip.links, id] }); } catch (e) { say(failed(e).message); } };
  return <>{open === 'add' && <AddTo shared={trip.space !== 'me'} onPick={set} onClose={shut} />}{open === 'link' && <LinkSheet item={trip} onClose={shut} />}{open === 'change' && <AddSheet item={trip} onClose={shut} onDone={shut} />}{open === 'share' && <Share trip={trip} linked={linked} onClose={shut} />}
    {typeof open === 'object' && 'kind' in open && <AddSheet kind={open.kind} over={{ ...over, ...open.over }} onClose={shut} onDone={add} />}{typeof open === 'object' && 'part' in open && <PartSheet trip={trip} part={open.part} day={over.day ?? today} onClose={shut} />}</>;
}

/* ---- its days ---- */
export interface Stretch { from: string; to: string; stops: Stop[]; /** the weather there, once it's near enough to know */ sky?: string }
/** Each day of it, or a run of them with nothing on. */
export function useStretches({ trip, days, views, goes, place }: { trip: Trip; days: string[]; views?: View[]; goes: Set<string>; place?: string }): Stretch[] {
  const { zone, now } = useNow(), near = inForecast(days, { zone, now }), found = useRoute('weather.find', near && !place && (trip.data.place?.trim().length ?? 0) > 1 ? { query: { q: trip.data.place!.trim() } } : null, { fresh: 864e5 }).data?.places[0];
  const sky = new Map(useRoute('weather.get', near && (place || found) ? { query: place ? { place } : toKm({ lat: found!.lat, lon: found!.lon, label: found!.label }) } : null, { fresh: 600e3 }).data?.days.map((d) => [d.date, `${degrees(d.high)} by day, ${degrees(d.low)} by night${d.mm >= 1 ? ', some rain' : ''}`]));
  const out: Stretch[] = []; for (const d of days) { const stops = stopsOn(trip, d, views?.find((v) => v.date === d), goes, zone), last = out.at(-1); if (!stops.length && last && !last.stops.length && !sky.has(d)) last.to = d; else out.push({ from: d, to: d, stops, ...(sky.has(d) ? { sky: sky.get(d)! } : {}) }); } return out;
}
function Days({ onPart, ...of }: Parameters<typeof useStretches>[0] & { onPart?: (p: Part) => void }) {
  const { zone, now, today } = useNow(), out = useStretches(of);
  return <div>{out.map((r) => <div key={r.from}><Label end={r.sky && <Text as="span" size={2} tone="mut">{r.sky}</Text>}>{runName(r.from, r.to, today)}</Label>
    {r.stops.length ? r.stops.map((s) => s.moment ? <MomentLine key={s.id} of={s.moment} zone={zone} /> : <Moment key={s.id} time={s.time} dateTime={s.at} title={s.title} detail={s.detail} past={Date.parse(s.part!.ends ?? s.at!) <= now} onOpen={onPart && (() => onPart(s.part!))} actions={s.part!.ticket ? <Button href={`/file/${s.part!.ticket}`}>Ticket</Button> : undefined} />) : <DayNote>Nothing planned.</DayNote>}</div>)}</div>;
}
/** One booking: everything on the ticket that anyone will ask for on the day. */
function PartSheet({ trip, part, day, onClose }: { trip: Trip; part: Part | null; day: string; onClose: () => void }) {
  const { zone } = useNow(), [d, setD] = useState<PartDraft>(() => part ? draftPart(part, zone) : blankPart(day)), [tried, setTried] = useState(false), [error, setError] = useState(''), [pick, picking] = useState(false), set = (p: Partial<PartDraft>) => setD({ ...d, ...p }), wrong = tried ? checkPart(d) : {}, goes = GOES.has(d.kind), stay = d.kind === 'stay', ticket = useItem(d.ticket || null).item;
  const put = (p: Part | null, text: string) => { try { const id = part?.id ?? p!.id; did(text, items.change(trip.id, { data: { parts: withPart(partsIn(trip), id, p) }, ...(p?.ticket && !trip.links.includes(p.ticket) ? { links: [...trip.links, p.ticket] } : {}) })); onClose(); } catch (e) { setError(failed(e).message); } };
  const save = () => { if (Object.keys(checkPart(d)).length) return setTried(true); const p = partOf(d, part?.id ?? newId('key'), zone); put(p, `“${p.title}” is ${part ? 'changed' : 'added'}`); };
  if (pick) return <FilePick title="Choose the ticket" space={trip.space === 'me' ? undefined : trip.space} onClose={() => picking(false)} onPick={(f) => { set({ ticket: f.id }); picking(false); }} />;
  return <Sheet of="" title={part ? 'Change booking' : 'Something booked'} onClose={onClose} footer={<Button kind="go" onClick={save}>{part ? 'Save' : 'Add'}</Button>}>
    <Select label="What it is" value={d.kind} onChange={(kind) => set({ kind })} options={PARTS} />
    {goes && <Grid min="small"><Field label="From" value={d.leaves} onInput={(leaves) => set({ leaves })} maxLength={200} /><Field label="To" value={d.arrives} onInput={(arrives) => set({ arrives })} maxLength={200} /></Grid>}
    <Field label={goes ? 'Name, if it needs one' : stay ? 'Where you’re staying' : 'What is it?'} value={d.title} onInput={(title) => set({ title })} error={wrong.title} maxLength={200} />{!goes && <Field label={stay ? 'Address' : 'Where'} value={d.leaves} onInput={(leaves) => set({ leaves })} maxLength={200} />}
    <Grid min="small"><Field label={stay ? 'Arrive' : 'Day'} type="date" value={d.day} onInput={(x) => set({ day: x, ...(d.endDay && d.endDay < x ? { endDay: x } : {}) })} error={wrong.day} /><Field label={stay ? 'From' : goes ? 'Leaves' : 'Starts'} type="time" value={d.from} onInput={(from) => set({ from })} error={wrong.from} /></Grid>
    <Grid min="small"><Field label={stay ? 'Leave' : 'Ends on, if it’s another day'} type="date" min={d.day} value={d.endDay === d.day && !stay ? '' : d.endDay} onInput={(endDay) => set({ endDay })} error={stay ? wrong.to : undefined} /><Field label={stay ? 'By' : goes ? 'Arrives' : 'Ends'} type="time" value={d.to} onInput={(to) => set({ to })} error={stay ? undefined : wrong.to} /></Grid>
    <Field label="Reference" value={d.reference} onInput={(reference) => set({ reference })} maxLength={80} /><Field label="Notes" rows={2} value={d.notes} onInput={(notes) => set({ notes })} maxLength={2000} />
    <Rows><Row wrap title="Ticket" detail={d.ticket ? ticket?.title ?? 'A file' : 'A PDF or a picture, so that it’s to hand on the day.'} end={d.ticket ? <Button label="Take the ticket off" onClick={() => set({ ticket: '' })}>Take off</Button> : <Button label="Choose the ticket" onClick={() => picking(true)}>Choose</Button>} /></Rows>
    {error && <Text tone="bad" live>{error}</Text>}{part && <Button kind="bad" glyph="bin" onClick={() => put(null, `“${part.title}” is taken out`)}>Take it out of the trip</Button>}</Sheet>;
}

/* ---- where it all is ---- */
/** Its places and its routes, on one map. Nothing with a spot of its own, and there's none. */
function Where({ trip, linked }: { trip: Trip; linked: Item[] }) {
  const [open, set] = useState(false), [picked, pick] = useState(''), on = linked.find((x) => x.id === picked), points = linked.flatMap((x) => x.type === 'place' && !x.sealed ? [{ id: x.id, at: [x.data.lat, x.data.lon] as [number, number], kind: 'place' as const, label: x.title, picked: x.id === picked }] : []);
  const kept = linked.flatMap((x) => x.type === 'document' && !x.sealed && x.data.kind === 'route' && x.data.line ? [x] : []), key = kept.map((x) => x.id + x.data.line).join(), lines = useMemo(() => kept.flatMap((x) => { const line = decode(x.data.line!); return line.length > 1 ? [{ id: x.id, line }] : []; }), [key]);
  if (!points.length && !lines.length) return null; const one = kept.find((x) => x.id === lines[0]?.id), box = one && drawn(lines[0]!.line), said = [points.length && count(points.length, 'place'), lines.length && count(lines.length, 'route')].filter(Boolean).join(' and ');
  return <div><Label>On the map</Label><MapView label={`${trip.title}: ${said}`} lines={lines} points={points} view={{ is: 'fit' }} use={open ? 'open' : 'still'} onOpen={() => set(true)} size="card" onPoint={(id) => pick(id === picked ? '' : id)} onAway={() => pick('')} foot={open && on && <Line><Grow><Text strong live>{on.title}</Text></Grow><Button kind="plain" href={hrefOf(on)}>Open it</Button></Line>}
    instead={box ? <RouteLine {...box} label={lineSaid(lines[0]!.line, one.data.distance ?? 0, one.data.climb ?? 0)} /> : <Text tone="mut">{`${points.length > 4 ? count(points.length, 'place') : listOf(points.map((x) => x.label))}.`}</Text>} /></div>;
}

/* ---- packing ---- */
export function startPacking(trip: Trip): void { try { const c = items.make({ type: 'document', title: `Packing for ${trip.title}`, space: trip.space, data: { kind: 'list', checks: [] } }); items.change(trip.id, { links: [...trip.links, c.id], data: { packing: c.id } }); say('There’s a packing list now'); } catch (e) { say(failed(e).message); } }
function Packing({ trip, fixed }: { trip: Trip; fixed: boolean }) {
  const id = trip.data.packing ?? null, { item } = useItem(id), locked = useWhyNot(item), [q, set] = useState(''), [all, show] = useState(false); if (!id && fixed) return null;
  const start = () => startPacking(trip);
  if (!id || item === null) return fixed ? null : <div><Label>Packing</Label><Line><Button glyph="list" onClick={start}>Start a packing list</Button></Line></div>;
  if (!item || item.type !== 'document') return null; if (item.sealed) return <div><Label>Packing</Label><Rows><ItemRow of={item} /></Rows></div>;
  const checks = item.data.checks ?? [], left = checks.filter((c) => !c.done), done = checks.length - left.length, few = all ? [...left, ...checks.filter((c) => c.done)] : left.slice(0, 6), save = (next: typeof checks) => { try { items.change(item.id, { data: { checks: next } }); } catch (e) { say(failed(e).message); } }, more = checks.length - few.length;
  const put = () => { const text = q.trim().slice(0, 500); if (text) { save([...checks, { id: newId('key'), text, done: false }]); set(''); } };
  return <div><Label end={<Button kind="plain" href={`/list/${item.id}`}>Open the list</Button>}>Packing</Label><Stack gap={3}><Text size={2} tone="mut" live>{!checks.length ? 'Nothing on it yet.' : left.length ? `${done} of ${checks.length} packed` : 'All packed'}</Text>
    {few.length > 0 && <Rows>{few.map((c) => locked ? <Row key={c.id} wrap title={c.text} end={c.done ? 'Packed' : undefined} /> : <TickRow key={c.id} label={c.text} on={c.done} onChange={(v) => save(checks.map((x) => x.id === c.id ? { ...x, done: v } : x))} />)}</Rows>}
    {(more > 0 || all) && checks.length > 0 && <Line><Button onClick={() => show(!all)}>{all ? 'Show what’s left' : left.length > 6 ? `Show all ${checks.length}` : `Show ${count(more, 'packed thing')}`}</Button></Line>}
    {!locked && <Field label="Something else to pack" value={q} onInput={set} onEnter={put} maxLength={500} />}{!locked && q.trim() && <Line><Button onClick={put}>Add it</Button></Line>}</Stack></div>;
}

/* ---- adding, and sharing it all ---- */
function AddTo({ shared, onPick, onClose }: { shared: boolean; onPick: (o: Open) => void; onClose: () => void }) {
  const all: [string, string, GlyphName, Open][] = [['Something booked', 'A flight, a train, somewhere to stay', 'trip', { part: null }], ['Something planned', 'With a day and a time', 'day', { kind: 'event' }], ...(shared ? [['A vote on when', 'Everyone says which times suit them', 'check', { kind: 'event', over: { vote: true } }] as [string, string, GlyphName, Open]] : []),
    ['A to-do', 'Before you go, or while you’re there', 'check', { kind: 'todo', over: { day: '' } }], ['A place', 'Somewhere to find again', 'pin', { kind: 'place' }], ['A cost', 'What it came to', 'money', { kind: 'bill' }], ['A note', 'Anything worth writing down', 'note', { kind: 'note' }], ['Something you have already', 'A ticket, a file, a route', 'link', 'link']];
  return <Sheet title="Add to the trip" onClose={onClose}><Rows>{all.map(([title, detail, glyph, to]) => <Row key={title} lead={<Glyph name={glyph} />} title={title} detail={detail} onOpen={() => onPick(to)} />)}</Rows></Sheet>;
}
/** Sharing a trip, with its tickets, places and packing, so that no one's asked for them twice. What others added stays where they are. */
function Share({ trip, linked, onClose }: { trip: Trip; linked: Item[]; onClose: () => void }) {
  const [space, set] = useState<string>(trip.space), [too, setToo] = useState(true), { may, nameOf, spaces } = useSpaces(), who = me.value?.account ?? '', stays = staysWith(trip, space, spaces, who), along = linked.filter((x) => x.space !== space && x.space === trip.space && may(x.space) && !x.sealed && !x.readonly && x.type !== 'person' && x.type !== 'message'), moving = along.filter((x) => !staysWith(x, space, spaces, who)), others = along.length - moving.length, sealed = linked.filter((x) => x.sealed).length;
  const go = () => {
    const made: Change[] = []; try { made.push(items.change(trip.id, { space })); if (too) for (const x of moving) made.push(items.change(x.id, { space })); } catch (e) { say(failed(e).message); }
    onClose(); if (made.length) say(space === 'me' ? `“${trip.title}” is only yours now` : `“${trip.title}” is shared with ${nameOf(space)}`, () => { void (async () => { for (const c of made.reverse()) await items.undo(c); })(); });
  };
  return <Sheet title="Who can see this trip?" onClose={onClose} footer={<Button kind="go" disabled={space === trip.space || !!stays} onClick={go}>{space === 'me' ? 'Keep it to yourself' : 'Share it'}</Button>}><div data-shape="p"><SpacePick value={space} onChange={set} label="Kept in" /></div>
    {stays && <Text live>{stays}</Text>}{!stays && others > 0 && <Text size={2} tone="mut">{`${count(others, 'thing')} that goes with it ${others === 1 ? 'was' : 'were'} added by someone else, and ${others === 1 ? 'stays' : 'stay'} in ${nameOf(trip.space)}.`}</Text>}
    {!stays && space !== trip.space && moving.length > 0 && <Rows><Row wrap title="And what goes with it" detail={`${moving.slice(0, 4).map((x) => x.title).join(', ')}${moving.length > 4 ? ` and ${moving.length - 4} more` : ''}`} end={<Switch label="And what goes with it" on={too} onChange={setToo} />} /></Rows>}{space !== 'me' && sealed > 0 && <Text size={2} tone="mut">{`${count(sealed, 'sealed note')} will stay yours. Only your devices can open ${sealed === 1 ? 'it' : 'them'}.`}</Text>}
    {!stays && space !== trip.space && trip.space !== 'me' && <Text size={2} tone="mut">{`People in ${nameOf(trip.space)} won’t see it any more.`}</Text>}</Sheet>;
}
