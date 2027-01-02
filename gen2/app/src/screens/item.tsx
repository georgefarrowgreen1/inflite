// One thing, whatever it is: what it is, why it moved, what it goes with, who can see it, and what can be done about it.
// It's the page of a file too (/file/…). Notes, lists, trips and people have screens of their own, and are sent on to them.
import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import { Avatar, Button, DateTile, Detail, Drawn, Facts, Figure, Figures, Fold, Label, Links, Line, MapPlace, Out, Row, Rows, Sheet, Stack, Text, Waiting, WeatherStrip, Written, type MenuItem } from '@inflite/ui';
import type { Brief, Item } from '@inflite/contract';
import { did, items, load, me, stirred, useItem, useRoute } from '../data.ts';
import { Acts, act } from '../parts/acts.tsx';
import { AddSheet } from '../parts/add.tsx';
import { ChangeSheet, changesHere } from '../parts/change.tsx';
import { mondayOf, strip } from '../parts/days.ts';
import { addKindOf, onlyThis } from '../parts/draft.ts';
import { useEventOut } from '../parts/event-out.tsx';
import { faceOf } from '../parts/faces.ts';
import { actionsFor, dayOf, factsOf, figuresOf, footOf, leadOf, leafOf, picturesOf, placeIn, votesOf, weatherSaid, webOf, type Fact, type Way } from '../parts/facts.ts';
import { ShareSheet } from '../parts/fit/share.tsx';
import { ItemRow, useOwnScreen, useSendChat } from '../parts/item.tsx';
import { hrefOf, type Moment } from '../parts/kinds.ts';
import { LinkSheet } from '../parts/link.tsx';
import { useNames, withName } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { removedSaid } from '../parts/removed.ts';
import { paysHere, writable } from '../parts/rights.ts';
import { Failed, Gone, NeedsConnection } from '../parts/state.tsx';
import { LookOnly, MoveSheet, useSpaces, useWhyNot } from '../parts/where.tsx';
import { Because, History } from '../parts/why.tsx';
import { addDays, dayAt, dayName, isDay, listOf, within } from '../parts/words.ts';
import { OnlyShown, at, closePane, useTitle, type ScreenProps } from '../router.ts';
import { WithFile, type Filed } from './item/file.tsx';
import { WhoIsComing } from './mail/asked.tsx';
import { owedAfter } from './money/sums.ts';

export default function OneItem({ params, query }: ScreenProps) {
  const id = params.id!, { item } = useItem(id), r = useRoute('items.get', { params: { id } }), moves = useOwnScreen(item), on = query.on && isDay(query.on) ? query.on : undefined; useTitle(item?.title);
  if (moves) return null; if (item === null || r.error?.code === 'not_found') return <Gone what="This" />;
  if (!item) return r.error && !r.waiting ? <Failed error={r.error} what="This" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={4} label="Opening it" />;
  return <Whole item={item} linked={r.data?.linked ?? []} weather={r.data?.weather ?? null} history={r.data?.history ?? []} on={on} />;
}
type Asked = NonNullable<ReturnType<typeof useRoute<'items.get'>>['data']>;
type Sky = NonNullable<ReturnType<typeof useRoute<'day.get'>>['data']>['days'][number]['weather'];
type Open = '' | 'change' | 'move' | 'share' | 'link' | 'remove';
/** The line of the day for it, as core tells it: whether it'll be dry, and what's offered. And that day's weather. */
function useLine(item: Item, on?: string): { line?: Moment; sky?: Sky } {
  const { zone, now } = useNow(), day = dayOf(item, { zone, now }, on), from = day && mondayOf(day), { data } = useRoute('day.get', from ? { query: { from, to: addDays(from, 7) } } : null);
  const its = data?.days.find((d) => d.date === day); return { line: its?.moments.find((m) => m.item === item.id && !m.id.includes('#')), sky: its?.weather };
}
/** What every reminder of Money's is called (../parts/purse.ts): it says nothing of what it's for, as a to-do shows on a locked phone. Its page is the way there. */
const LOOK = 'Have a look in Money';
function Whole({ item, linked, weather, history, on }: { item: Item; linked: Brief[]; weather: Asked['weather']; history: Asked['history']; on?: string }) {
  const { zone, now } = useNow(), { spaces } = useSpaces(), who = me.value?.account ?? '', fixed = useWhyNot(item), { line, sky } = useLine(item, on), [open, set] = useState<Open>(''), [past, look] = useState(false), shut = () => set(''), a = { zone, now }, out = useEventOut(item, on), chat = useSendChat(item, { on });
  const kind = addKindOf(item), file = item.type === 'document' && item.data.kind === 'file' ? item : null, folder = useItem(file?.data.folder ?? null).item, known = factsOf(item, a, { on, linked, drawn: !item.sealed }), all = actionsFor(item, line, now, (i) => ({ owed: owedAfter(i, who, dayAt(zone, now)) })), acts = !fixed ? all : paysHere(item, spaces) ? all.filter((x) => x.kind === 'pay' || x.kind === 'undo') : [], again = item.type === 'event' && item.data.repeat, told = item.type === 'activity' && line?.detail && /^(Dry|Rain|Wet|Wind|Snow)/.test(line.detail) ? line.detail : undefined;
  // (a space that can only be looked at has said so itself, when this is only shown beside it)
  const saidSo = useContext(OnlyShown) && at.value.under.startsWith(`/space/${item.space}`);
  // (a file's own part of the page is given to it by ./item/file.tsx)
  const page = (f: Filed | null) => {
  const facts = [...known, ...f?.facts ?? []];
  // (what's been named already isn't named again)
  const said = new Set(facts.flatMap((f) => [...f.people ?? [], ...(f.ways ?? []).map((w) => w.href)])), others = linked.filter((x) => !said.has(x.id) && !said.has(hrefOf(x)));
  const remove = () => { did(removedSaid(`“${item.title}”`), items.remove(item.id)); shut(); closePane(); };
  // (what's most wanted is in front: two things, or one and Change. The rest are in its menu, Remove last)
  const moves = writable(spaces).length > 0 && !item.sealed && item.type !== 'message', changes = !fixed && !!(kind || changesHere(item)), settles = item.type === 'event' && !!item.data.poll && !item.data.poll.settled, there = item.type === 'activity' && webOf(item.data.outside),
    // (what's been done stays theirs: its figures only go to a space made plain, by sharing it)
    shares = moves && item.type === 'activity' && !item.data.planned && item.space === 'me', ways = f ? f.main : there ? [<Out key="there" href={there} glyph="link">Open it where it was recorded</Out>] : [];
  const reminds = item.type === 'task' && item.title === LOOK && !item.data.done, first = acts.slice(0, reminds ? 1 : 2 - Math.min(ways.length, 1)), leaf = item.type === 'event' ? leafOf(item, a, on) : null, near = changes && !leaf && !reminds && first.length + ways.length < 2, main = (first.length > 0 || ways.length > 0 || near || reminds) && <>{reminds && <Button kind="go" href="/money/spent">Open Money</Button>}<Acts actions={first} title={item.title} main={!settles && !file && !reminds} />{ways}{near && <Button onClick={() => set('change')}>Change</Button>}</>;
  const more: MenuItem[] = [...f?.more ?? [], ...(fixed ? [...out.menu, ...chat.entry] : [...acts.slice(first.length).map((x): MenuItem => x.href && !x.route ? { label: x.label, href: x.href } : { label: x.label, onPick: () => { void act(x, item.title); } }), ...(changes && !near && !leaf ? [{ label: 'Change', glyph: 'edit' as const, onPick: () => set('change') }] : []), ...(moves ? [{ label: shares ? 'Share' : 'Who can see it', glyph: 'people' as const, onPick: () => set(shares ? 'share' : 'move') }] : []),
    ...(item.type !== 'message' ? [{ label: 'Link something', glyph: 'link' as const, onPick: () => set('link') }] : []), ...out.menu, ...chat.entry, { label: 'Remove', glyph: 'bin' as const, onPick: () => again ? set('remove') : remove() }])];
  // (a to-do with no day would lead with its notes, which are here in full)
  const lead = item.type === 'task' && !item.data.due && !item.data.done ? '' : leadOf(item, a, { on, linked, told, drawn: !item.sealed });
  return <Detail title={item.title || 'Untitled'} lead={leaf ? <When of={leaf} /> : lead || undefined} mark={leaf && <LeafTile of={leaf} />} end={leaf && changes && <Button kind="plain" onClick={() => set('change')}>Change</Button>} from={footOf(item, spaces, who)}
    main={main} more={more}>
    {!saidSo && <LookOnly item={item} />}<Because item={item} />
    <Pictured item={item} on={on} linked={linked} mine={!fixed} sky={sky} headed={!!leaf} />{f?.body}{item.type === 'event' && item.data.poll && <Votes item={item} may={!fixed} />}
    <Known facts={[...facts, ...(weather && !told ? [{ name: 'The weather then', text: weatherSaid(weather) }] : [])]} />
    {item.type === 'event' && item.data.asked && <WhoIsComing item={item.source === 'mail' && item.ref || item.id} />}
    {item.type === 'place' && <WeatherThere id={item.id} name={item.title} />}
    {others.length > 0 && <div><Label>Linked</Label><Rows>{others.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>}
    {history.length > 0 && <Fold label="History" open={past} onToggle={look}><History entries={history} label={null} /></Fold>}
    {out.sheet}{open === 'change' && (changesHere(item) ? <ChangeSheet item={item} onClose={shut} /> : <AddSheet item={item} on={on} onClose={shut} onDone={shut} />)}{open === 'move' && <MoveSheet item={item} onClose={shut} />}{open === 'share' && <ShareSheet item={item} onClose={shut} />}{open === 'link' && <LinkSheet item={item} onClose={shut} />}{open === 'remove' && item.type === 'event' && <RemoveSheet item={item} on={on} onAll={remove} onClose={shut} />}{chat.sheet}</Detail>;
  };
  return file ? <WithFile item={file} folder={folder} fixed={!!fixed} onShare={() => set('move')}>{page}</WithFile> : page(null);
}

type Leaf = NonNullable<ReturnType<typeof leafOf>>;
const LeafTile = ({ of }: { of: Leaf }) => <DateTile weekday={of.weekday} date={of.date} month={of.month} label={of.label} />, When = ({ of }: { of: Leaf }) => <>{[of.near, of.hours].filter(Boolean).join(', ')}</>;
/** What it looks like: its day and hours, a session's shape, how far and how hard, where it goes or is, and the weather out there. */
function Pictured({ item, on, linked, mine, sky, headed }: { item: Item; on?: string; linked: Brief[]; mine: boolean; sky?: Sky; /** its day and hours are at the top already */ headed: boolean }) {
  const { zone, now, today } = useNow(), can = picturesOf(item, mine), way = useItem(can.route ?? null).item, route = way?.type === 'document' && !way.sealed ? way.data : undefined, place = usePlace(can.place, linked), a = { zone, now }, leaf = leafOf(item, a, on), figures = figuresOf(item, route);
  const day = dayOf(item, a, on), goes = !!can.route && (way === undefined || !!route?.line), Parts = useParts(!!(can.session && day || goes || can.went || place)), out = item.type === 'activity' && item.data.planned && !item.data.done && !item.data.indoor && OUTSIDE.has(item.data.sport) && !!day && day >= today, hours = out && sky ? strip(sky.hours, now, day === today) : [];
  // (a chart or a map that's on its way has its room kept, and one that never came is left out: what's in words is there without it)
  const shape = !can.session || !day || Parts === null ? null : Parts ? <Parts.SessionShape id={item.id} day={day} /> : <Waiting lines={3} label="Drawing the session" />;
  return <>{leaf && !headed ? <Drawn lead={<LeafTile of={leaf} />} title={leaf.hours ?? leaf.near ?? leaf.label} detail={leaf.hours && leaf.near} picture={shape} figures={figures} /> : figures.length > 0 && <Figures>{figures.map((x) => <Figure key={x.name} value={[x.value, x.unit].filter(Boolean).join(' ')}>{x.name}</Figure>)}</Figures>}
    {goes && Parts !== null && (Parts && way ? <Parts.RouteDrawn id={way.id} /> : <MapPlace size="card" />)}{can.went && Parts && <Parts.WentDrawn id={item.id} title={item.title} />}{place && Parts !== null && (Parts ? <Parts.PlaceDrawn place={place} /> : <MapPlace size="card" />)}
    {hours.length > 0 && <div><Label>Weather</Label><WeatherStrip hours={hours} label="The weather that day, hour by hour" /></div>}</>;
}
const OUTSIDE = new Set(['ride', 'run', 'walk', 'row']);
type Parts = typeof import('./item/drawn.tsx'); let parts: Parts | undefined;
/** What draws the pictures, once there's one to draw: undefined while it's coming, and null when it can't be had. */
function useParts(want: boolean): Parts | null | undefined {
  const [is, set] = useState<Parts | null | undefined>(() => parts); useEffect(() => { if (!want || is) return; let on = true; load.quietly(() => import('./item/drawn.tsx')).then((m) => { parts = m; if (on) set(() => m); }, () => { if (on) set(null); }); return () => { on = false; }; }, [want]); return is;
}
/** The place of theirs that's meant by where it says it is, from what's on this device. */
function usePlace(said: string | undefined, linked: Brief[]) {
  const n = stirred.value, ids = linked.map((x) => x.id), [place, set] = useState<ReturnType<typeof placeIn>>(); useEffect(() => { let on = true; if (!said) set(undefined); else void items.all((i) => i.type === 'place').then((all) => { if (on) set(placeIn(all, said, ids)); }, () => {}); return () => { on = false; }; }, [n, said, ids.join()]); return place;
}

/** Facts drawn: names and addresses are ways to somewhere. */
export function Known({ facts }: { facts: Fact[] }) {
  const names = useRoute('people.list', facts.some((f) => f.people) ? {} : null, { fresh: 60e3 }).data?.people ?? [], called = useNames();
  // (names and addresses are in a column too, unless they're as long as the words that have a line to themselves: see Facts)
  const to = (name: string, ways: Way[]): [string, ComponentChildren, 'long'?] => [name, <Links items={ways} />, ways.map((w) => w.label).join(', ').length > 44 ? 'long' : undefined];
  // (whose photo it is comes from the list of people. The names under them say who they are)
  const faces = (ids: string[]) => <Line gap={1}>{ids.flatMap((id) => { const p = names.find((x) => x.id === id); return p ? [<Avatar key={id} id={id} name={p.name} src={faceOf(p.account)} group={p.kind === 'business'} />] : []; })}</Line>;
  const all = facts.flatMap((f): [string, ComponentChildren, 'long'?][] => {
    if (f.people) { const ways = f.people.flatMap((id) => { const p = names.find((x) => x.id === id); return p ? [{ label: p.name, href: `/people/${id}` }] : []; }); return ways.length ? [[f.name, <>{faces(f.people)}<Links items={ways} /></>]] : []; }
    if (f.accounts) return [[f.name, `${listOf(f.accounts.map(called.of))}, ${f.text}`]]; if (f.ways) return [to(f.name, f.ways)]; return [[f.name, f.words ? <Written>{f.words}</Written> : f.text]];
  });
  return all.length ? <Facts items={all} /> : null;
}
/** Who can make which time. Anyone who can see it can answer; whoever may change it can settle it. */
function Votes({ item, may }: { item: Extract<Item, { type: 'event' }>; may: boolean }) {
  const { zone, now } = useNow(), who = me.value?.account ?? '', names = useNames(), poll = item.data.poll!, all = votesOf(item, { zone, now }, who), name = (id: string) => id === who ? 'you' : names.of(id).replace(/^Someone who/, 'someone who');
  if (poll.settled) return null; const said = (yes: string[]) => { const n = listOf([...yes].sort((x, y) => Number(y === who) - Number(x === who)).map(name)); return n ? withName(`${n.charAt(0).toUpperCase()}${n.slice(1)}`, 'can') : 'No one has said yes yet'; };
  return <div><Label>Which time?</Label><Stack gap={3}><Rows>{all.map((o) => <Row key={o.id} wrap title={o.when} detail={o.past ? 'That time has gone' : said(o.yes)} end={!o.past && <Acts title={o.when} actions={[{ kind: 'vote', label: o.mine ? 'I can’t' : 'I can', route: 'items.vote', params: { id: item.id }, body: { option: o.id, yes: !o.mine } }]} />} />)}</Rows>
    {may && all.some((o) => o.yes.length && !o.past) && <Settle item={item} all={all.filter((o) => o.yes.length && !o.past)} />}<NeedsConnection>Voting needs a connection.</NeedsConnection></Stack></div>;
}
/** The time most people can make is offered first. */
function Settle({ item, all }: { item: Item; all: ReturnType<typeof votesOf> }) {
  const most = [...all].sort((a, b) => b.yes.length - a.yes.length).slice(0, 2);
  return <Line><Acts title={item.title} main actions={most.map((o) => ({ kind: 'approve', label: `Settle on ${within(o.when)}`, route: 'items.settle', params: { id: item.id }, body: { option: o.id, version: item.version } }))} /></Line>;
}
/** The next hours at a place of theirs. */
function WeatherThere({ id, name }: { id: string; name: string }) {
  const { now } = useNow(), { data } = useRoute('weather.get', { query: { place: id } }, { fresh: 600e3 }), hours = data ? strip(data.hours, now, true) : []; if (!hours.length) return null;
  return <div><Label>Weather there</Label><Stack gap={2}><WeatherStrip hours={hours} label={`${name}, hour by hour`} /><Text size={2} tone="mut">{data!.say}</Text></Stack></div>;
}
/** A repeating event: only the time that was opened, or every one. */
export function RemoveSheet({ item, on, onAll, onClose }: { item: Extract<Item, { type: 'event' }>; on?: string; onAll: () => void; onClose: () => void }) {
  const { zone, now, today } = useNow(), one = () => { did(`“${item.title}” is removed, only ${within(dayName(on!, today))}`, items.change(item.id, { data: { except: onlyThis(item, on!, { zone, now }).except } })); onClose(); closePane(); };
  return <Sheet title={`Remove “${item.title}”?`} onClose={onClose}><Text>{on ? 'It comes round again. Remove one time, or all of them.' : 'It comes round again, and this removes every time. To remove one, open it from its day.'}</Text><Stack gap={2}>{on && <Button wide onClick={one}>{`Only ${dayName(on, today)}`}</Button>}<Button wide kind="bad" onClick={onAll}>Every one</Button></Stack></Sheet>;
}
