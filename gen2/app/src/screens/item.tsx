// One thing, whatever it is: what it is, why it moved, what it goes with, who can see it, and what can be done about it.
// It's the page of a file too (/file/…). Notes, lists, trips and people have screens of their own, and are sent on to them.
import type { ComponentChildren } from 'preact';
import { useContext, useState } from 'preact/hooks';
import { Button, Detail, Facts, FileLink, Fold, Label, Links, Line, Out, Preview, Row, Rows, Sheet, Stack, Text, Waiting, WeatherStrip, Written, type MenuItem } from '@inflite/ui';
import type { Brief, Item } from '@inflite/contract';
import { addressOf, did, items, me, online, useItem, useRoute } from '../data.ts';
import { Acts, act } from '../parts/acts.tsx';
import { AddSheet } from '../parts/add.tsx';
import { ChangeSheet, changesHere } from '../parts/change.tsx';
import { mondayOf, strip } from '../parts/days.ts';
import { addKindOf, onlyThis } from '../parts/draft.ts';
import { actionsFor, addedSaid, dayOf, factsOf, footOf, leadOf, showsAs, votesOf, weatherSaid, webOf, type Fact, type Way } from '../parts/facts.ts';
import { ShareSheet } from '../parts/fit/share.tsx';
import { ItemRow, useOwnScreen } from '../parts/item.tsx';
import { hrefOf, type Moment } from '../parts/kinds.ts';
import { LinkSheet } from '../parts/link.tsx';
import { useNow } from '../parts/now.ts';
import { removedSaid } from '../parts/removed.ts';
import { writable } from '../parts/rights.ts';
import { Failed, Gone, NeedsConnection } from '../parts/state.tsx';
import { LookOnly, MoveSheet, useSpaces, useWhyNot } from '../parts/where.tsx';
import { Because, History } from '../parts/why.tsx';
import { addDays, cap, dayAt, dayName, isDay, listOf } from '../parts/words.ts';
import { OnlyShown, at, closePane, useTitle, type ScreenProps } from '../router.ts';
import { owedAfter } from './money/sums.ts';

export default function OneItem({ params, query }: ScreenProps) {
  const id = params.id!, { item } = useItem(id), r = useRoute('items.get', { params: { id } }), moves = useOwnScreen(item), on = query.on && isDay(query.on) ? query.on : undefined; useTitle(item?.title);
  if (moves) return null; if (item === null || r.error?.code === 'not_found') return <Gone what="This" />;
  if (!item) return r.error && !r.waiting ? <Failed error={r.error} what="This" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={4} label="Opening it" />;
  return <Whole item={item} linked={r.data?.linked ?? []} weather={r.data?.weather ?? null} history={r.data?.history ?? []} on={on} />;
}
type Asked = NonNullable<ReturnType<typeof useRoute<'items.get'>>['data']>;
type Open = '' | 'change' | 'move' | 'share' | 'link' | 'remove';
/** The line of the day for it, as core tells it: whether it'll be dry, and what's offered. */
function useLine(item: Item, on?: string): Moment | undefined {
  const { zone, now } = useNow(), day = dayOf(item, { zone, now }, on), from = day && mondayOf(day), { data } = useRoute('day.get', from ? { query: { from, to: addDays(from, 7) } } : null);
  return data?.days.find((d) => d.date === day)?.moments.find((m) => m.item === item.id && !m.id.includes('#'));
}
function Whole({ item, linked, weather, history, on }: { item: Item; linked: Brief[]; weather: Asked['weather']; history: Asked['history']; on?: string }) {
  const { zone, now } = useNow(), { spaces } = useSpaces(), who = me.value?.account ?? '', fixed = useWhyNot(item), line = useLine(item, on), [open, set] = useState<Open>(''), [past, look] = useState(false), shut = () => set(''), a = { zone, now };
  const kind = addKindOf(item), file = item.type === 'document' && item.data.kind === 'file' ? item : null, folder = useItem(file?.data.folder ?? null).item, facts = [...factsOf(item, a, { on, linked }), ...(file ? kept(file, folder, a) : [])], acts = fixed ? [] : actionsFor(item, line, now, (i) => ({ owed: owedAfter(i, who, dayAt(zone, now)) })), again = item.type === 'event' && item.data.repeat, told = item.type === 'activity' && line?.detail && /^(Dry|Rain|Wet|Wind|Snow)/.test(line.detail) ? line.detail : undefined;
  // (a space that can only be looked at has said so itself, when this is only shown beside it)
  const saidSo = useContext(OnlyShown) && at.value.under.startsWith(`/space/${item.space}`);
  // (what's been named already isn't named again)
  const said = new Set(facts.flatMap((f) => [...f.people ?? [], ...(f.ways ?? []).map((w) => w.href)])), others = linked.filter((x) => !said.has(x.id) && !said.has(hrefOf(x)));
  const remove = () => { did(removedSaid(`“${item.title}”`), items.remove(item.id)); shut(); closePane(); };
  // (what's most wanted is in front: two things, or one and Change. The rest are in its menu, Remove last)
  const moves = writable(spaces).length > 0 && !item.sealed && item.type !== 'message', changes = !fixed && !!(kind || changesHere(item)), settles = item.type === 'event' && !!item.data.poll && !item.data.poll.settled, there = item.type === 'activity' && webOf(item.data.outside),
    // (what's been done stays theirs: its figures only go to a space made plain, by sharing it)
    shares = moves && item.type === 'activity' && !item.data.planned && item.space === 'me', ways = file ? waysTo(file) : there ? [<Out key="there" href={there} glyph="link">Open it where it was recorded</Out>] : [];
  const first = acts.slice(0, 2 - Math.min(ways.length, 1)), near = changes && first.length + ways.length < 2, main = (first.length > 0 || ways.length > 0 || near) && <><Acts actions={first} title={item.title} main={!settles && !file} />{ways}{near && <Button onClick={() => set('change')}>Change</Button>}</>;
  const more: MenuItem[] = fixed ? [] : [...acts.slice(first.length).map((x): MenuItem => x.href && !x.route ? { label: x.label, href: x.href } : { label: x.label, onPick: () => { void act(x, item.title); } }), ...(changes && !near ? [{ label: 'Change', glyph: 'edit' as const, onPick: () => set('change') }] : []), ...(moves ? [{ label: shares ? 'Share' : 'Who can see it', glyph: 'people' as const, onPick: () => set(shares ? 'share' : 'move') }] : []),
    ...(item.type !== 'message' ? [{ label: 'Link something', glyph: 'link' as const, onPick: () => set('link') }] : []), { label: 'Remove', glyph: 'bin', onPick: () => again ? set('remove') : remove() }];
  // (a to-do with no day would lead with its notes, which are here in full)
  const lead = item.type === 'task' && !item.data.due && !item.data.done ? '' : leadOf(item, a, { on, linked, told });
  return <Detail title={item.title || 'Untitled'} lead={lead || undefined} from={footOf(item, spaces, who)}
    main={main} more={more}>
    {!saidSo && <LookOnly item={item} />}<Because item={item} />
    {file && <TheFile item={file} />}{item.type === 'event' && item.data.poll && <Votes item={item} may={!fixed} />}
    <Known facts={[...facts, ...(weather && !told ? [{ name: 'The weather then', text: weatherSaid(weather) }] : [])]} />
    {item.type === 'place' && <WeatherThere id={item.id} name={item.title} />}
    {others.length > 0 && <div><Label>Linked</Label><Rows>{others.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>}
    {history.length > 0 && <Fold label="History" open={past} onToggle={look}><History entries={history} label={null} /></Fold>}
    {open === 'change' && (changesHere(item) ? <ChangeSheet item={item} onClose={shut} /> : <AddSheet item={item} on={on} onClose={shut} onDone={shut} />)}{open === 'move' && <MoveSheet item={item} onClose={shut} />}{open === 'share' && <ShareSheet item={item} onClose={shut} />}{open === 'link' && <LinkSheet item={item} onClose={shut} />}{open === 'remove' && item.type === 'event' && <RemoveSheet item={item} on={on} onAll={remove} onClose={shut} />}</Detail>;
}

/** Facts drawn: names and addresses are ways to somewhere. */
export function Known({ facts }: { facts: Fact[] }) {
  const names = useRoute('people.list', facts.some((f) => f.people) ? {} : null, { fresh: 60e3 }).data?.people ?? [], { spaces } = useSpaces(), mine = me.value?.account, member = (id: string) => id === mine ? 'You' : spaces.flatMap((s) => s.members).find((m) => m.account === id)?.name.split(' ')[0] ?? 'Someone';
  // (names and addresses are in a column too, unless they're as long as the words that have a line to themselves: see Facts)
  const to = (name: string, ways: Way[]): [string, ComponentChildren, 'long'?] => [name, <Links items={ways} />, ways.map((w) => w.label).join(', ').length > 44 ? 'long' : undefined];
  const all = facts.flatMap((f): [string, ComponentChildren, 'long'?][] => {
    if (f.people) { const ways = f.people.flatMap((id) => { const p = names.find((x) => x.id === id); return p ? [{ label: p.name, href: `/people/${id}` }] : []; }); return ways.length ? [to(f.name, ways)] : []; }
    if (f.accounts) return [[f.name, `${listOf(f.accounts.map(member))}, ${f.text}`]]; if (f.ways) return [to(f.name, f.ways)]; return [[f.name, f.words ? <Written>{f.words}</Written> : f.text]];
  });
  return all.length ? <Facts items={all} /> : null;
}
/** Who can make which time. Anyone who can see it can answer; whoever may change it can settle it. */
function Votes({ item, may }: { item: Extract<Item, { type: 'event' }>; may: boolean }) {
  const { zone, now } = useNow(), who = me.value?.account ?? '', { spaces } = useSpaces(), poll = item.data.poll!, all = votesOf(item, { zone, now }, who), members = spaces.find((s) => s.id === item.space)?.members ?? [], name = (id: string) => id === who ? 'you' : members.find((m) => m.account === id)?.name.split(' ')[0] ?? 'someone';
  if (poll.settled) return null; const said = (yes: string[]) => { const n = listOf([...yes].sort((x, y) => Number(y === who) - Number(x === who)).map(name)); return n ? `${n.charAt(0).toUpperCase()}${n.slice(1)} can` : 'No one has said yes yet'; };
  return <div><Label>Which time?</Label><Stack gap={3}><Rows>{all.map((o) => <Row key={o.id} wrap title={o.when} detail={o.past ? 'That time has gone' : said(o.yes)} end={!o.past && <Acts title={o.when} actions={[{ kind: 'vote', label: o.mine ? 'I can’t' : 'I can', route: 'items.vote', params: { id: item.id }, body: { option: o.id, yes: !o.mine } }]} />} />)}</Rows>
    {may && all.some((o) => o.yes.length && !o.past) && <Settle item={item} all={all.filter((o) => o.yes.length && !o.past)} />}<NeedsConnection>Voting needs a connection.</NeedsConnection></Stack></div>;
}
/** The time most people can make is offered first. */
function Settle({ item, all }: { item: Item; all: ReturnType<typeof votesOf> }) {
  const most = [...all].sort((a, b) => b.yes.length - a.yes.length).slice(0, 2);
  return <Line><Acts title={item.title} main actions={most.map((o) => ({ kind: 'approve', label: `Settle on ${o.when.charAt(0).toLowerCase() === 't' ? o.when.charAt(0).toLowerCase() + o.when.slice(1) : o.when}`, route: 'items.settle', params: { id: item.id }, body: { option: o.id, version: item.version } }))} /></Line>;
}
type AFile = Extract<Item, { type: 'document' }>;
const fileAt = (item: AFile) => addressOf('file.get', { params: { id: item.id } });
/** Opening a file, and keeping a copy: whichever of them can be done with this one, now. */
function waysTo(item: AFile): ComponentChildren[] {
  const src = fileAt(item), page = webOf(item.data.outside);
  // (one that's kept somewhere else is only opened there)
  if (!item.data.file) return page ? [<FileLink key="page" href={page} glyph="link">Open it where it’s kept</FileLink>] : []; if (!online.value) return [];
  return showsAs(item.data.mime) ? [<FileLink key="open" href={src}>Open it</FileLink>, <Out key="save" href={src} save={item.title}>Download</Out>] : [<FileLink key="save" href={src} save={item.title}>Download</FileLink>];
}
/** Where a file is, and since when. (Its line has what it is, and when it runs out.) */
function kept(item: AFile, folder: Item | null | undefined, a: { zone: string; now: number }): Fact[] {
  const page = item.data.file && webOf(item.data.outside);
  return [...(folder ? [{ name: 'In', ways: [{ label: folder.title || 'Untitled', href: hrefOf(folder) }] }] : []), ...(page ? [{ name: 'Also kept', ways: [{ label: 'Where it came from', href: page, out: true }] }] : []), { name: 'Added', text: cap(addedSaid(item.created, a).replace('Added ', '')) }];
}
function TheFile({ item }: { item: AFile }) {
  if (!item.data.file) return null; if (!online.value) return <Text tone="mut">The file itself needs a connection. What InFlite knows about it is here.</Text>; const how = showsAs(item.data.mime);
  // (pages are read in a tab of their own, which its main button opens: a browser's viewer, with its own tools, never goes inside this)
  if (how === 'pages') return null;
  return how ? <Preview kind={how} src={fileAt(item)} label={item.title} fail="This one can’t be shown here. Download it to open it." /> : <Text tone="mut">There’s no preview of this kind of file. Download it to open it.</Text>;
}
/** The next hours at a place of theirs. */
function WeatherThere({ id, name }: { id: string; name: string }) {
  const { now } = useNow(), { data } = useRoute('weather.get', { query: { place: id } }, { fresh: 600e3 }), hours = data ? strip(data.hours, now, true) : []; if (!hours.length) return null;
  return <div><Label>Weather there</Label><Stack gap={2}><WeatherStrip hours={hours} label={`${name}, hour by hour`} /><Text size={2} tone="mut">{data!.say}</Text></Stack></div>;
}
/** A repeating event: only the time that was opened, or every one. */
function RemoveSheet({ item, on, onAll, onClose }: { item: Extract<Item, { type: 'event' }>; on?: string; onAll: () => void; onClose: () => void }) {
  const { zone, now, today } = useNow(), one = () => { did(`“${item.title}” is removed, only ${/^[TY]/.test(dayName(on!, today)) ? dayName(on!, today).toLowerCase() : dayName(on!, today)}`, items.change(item.id, { data: { except: onlyThis(item, on!, { zone, now }).except } })); onClose(); closePane(); };
  return <Sheet title={`Remove “${item.title}”?`} onClose={onClose}><Text>{on ? 'It comes round again. Remove one time, or all of them.' : 'It comes round again, and this removes every time. To remove one, open it from its day.'}</Text><Stack gap={2}>{on && <Button wide onClick={one}>{`Only ${dayName(on, today)}`}</Button>}<Button wide kind="bad" onClick={onAll}>Every one</Button></Stack></Sheet>;
}
