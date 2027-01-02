// How much room there is, what takes it, and what's kept on this device.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Card, Label, Meter, Mix, Row, Rows, Sheet, Stack, Text, Thing, Waiting, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, items, load, me, online, refresh, useRoute, type Read } from '../../data.ts';
import { NO_KEEPING, canKeep, onDevice, takeAllOff, takeOff } from '../../parts/kept-files.ts';
import { DRIVE, roomSaid, standsOf } from '../../parts/drive.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { glyphOf, hrefOf } from '../../parts/kinds.ts';
import { useNow } from '../../parts/now.ts';
import { keptFile, roomParts, type RoomPart } from '../../parts/room-parts.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { count, dateName, dayAt, listOf, sizeName } from '../../parts/words.ts';
import { at, go } from '../../router.ts';
import type { Section, Told } from '../settings.tsx';
import { Drive, Places, again } from './drive.tsx';

type Room = AnswerOf<'files.room'>;
/** For its row in Settings. How much of it is used, '340 MB of 1 GB', or that they're in their Drive. */
export const useStorage = (on: boolean): Told => { const r = useRoute('files.room', on ? {} : null, { fresh: 60e3 }).data; return r && roomSaid(r); };

export const Storage: Section = ({ query }) => {
  const room = useRoute('files.room', {}), guest = me.value?.role === 'guest', links = useRoute('connections.list', guest ? null : {}), [came, set] = useState<Record<string, string> | null>(null), [asked, ask] = useState(false), c = links.data?.connections.find((x) => x.id === DRIVE) ?? (links.data ? null : undefined);
  // (what came of signing in to Google. Said once: the address is put back. And only once it's known how things stand since, not as they were before)
  useEffect(() => { if (query.on !== DRIVE && query.not !== DRIVE) return; ask(true); go(at.peek().path.split('?')[0]!, { replace: true }); void again().then(() => set(query), () => set(query)).finally(() => ask(false)); }, [query.on, query.not]);
  return <Stack><Ready of={room} what="What your files take" lines={4}>{(r) => { const is = standsOf(c, r.drive, me.value); return <>{asked ? <Waiting lines={4} label="Seeing how that went" /> : <><Places r={r} is={is} /><Drive r={r} is={is} came={came} onSeen={() => set(null)} /></>}<InAll r={r} of={room} />{!guest && !r.drive?.count && <Parts used={r.used} count={r.count} />}{!r.drive?.count && <Largest all={r.largest} />}</>; }}</Ready><OnThisDevice /><Maps />{!guest && <FromOlder />}</Stack>;
};

/** What there is to clear, as words that begin a sentence: "The Bin has 200 MB". */
const clearable = (r: Room) => [r.bin > 0 && `the Bin has ${sizeName(r.bin)}`, r.versions > 0 && `earlier versions of your files take ${sizeName(r.versions)}`].filter((x) => x !== false);
/** Said once there's a tenth of it left, or when more than there's room for has come from the older InFlite: what's taking it, and the way to some more. */
export function nearlySaid(r: Room): string | null {
  if (r.used <= r.limit * .9) return null; const left = r.limit - r.used, first = left < 0 ? `Your files take ${sizeName(-left)} more than you have room for, so you can’t add another yet.` : !left ? 'There’s no room left for files.' : `There’s ${sizeName(left)} left for files.`, clear = listOf(clearable(r));
  return `${first} ${clear ? `${clear.charAt(0).toUpperCase()}${clear.slice(1)}, so clear ${r.bin > 0 && r.versions > 0 ? 'those' : r.bin > 0 ? 'that' : 'them'} first.` : 'Removing something large, then emptying the Bin, makes the most.'}`;
}
/** Asked first. (The iPhone app's own page opens it too: ../../native/storage.tsx) */
export function ClearEarlier({ r, of, onClose }: { r: Room; of: Read<Room>; onClose: () => void }) {
  const doing = useDoing();
  // (only what was there when it was looked at, by InFlite's clock and not this device's: a file replaced since keeps what it was before)
  const clear = async () => { const got = await doing.run(() => call('versions.empty', { body: { before: r.now } })); if (!got.ok) return; onClose(); say(got.got.count ? 'Earlier versions are cleared' : 'There was nothing to clear'); await of.refresh(); refresh((name) => name === 'file.versions'); };
  return <Sheet of="" title="Clear earlier versions?" onClose={onClose} footer={<Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void clear(); }}>{doing.busy ? 'Clearing them' : 'Clear them'}</Button>}><Stack><Text>{`You get ${sizeName(r.versions)} back. Your files stay as they are now, but nobody can bring back what they were before.`}</Text><Trouble of={doing.error} /><NeedsConnection /></Stack></Sheet>;
}
function InAll({ r, of }: { r: Room; of: Read<Room> }) {
  const [asking, ask] = useState(false), files = Math.max(0, r.used - r.versions - r.bin), near = nearlySaid(r), share = (n: number) => r.limit > 0 ? n / r.limit : 0;
  // (the water over this says how full it is: this is what there is to clear, when there's something)
  if (!near && !r.bin && !r.versions) return r.count || r.drive ? null : <Text size={2} tone="mut">Files you add, and pictures in your notes, are counted here.</Text>;
  if (!r.bin && !r.versions) return <Banner tone="bad">{near}</Banner>;
  return <><Card><Stack gap={3}><Meter label={`${sizeName(r.used)} used`} said={`of ${sizeName(r.limit)}`} parts={[{ share: share(files), name: `Files, ${sizeName(files)}` }, ...(r.versions > 0 ? [{ share: share(r.versions), name: `Earlier versions, ${sizeName(r.versions)}` }] : []), ...(r.bin > 0 ? [{ share: share(r.bin), name: `The Bin, ${sizeName(r.bin)}` }] : [])]} />
    {near && <Banner tone="bad">{near}</Banner>}
    {r.bin > 0 && <Button wide href="/bin">Open the Bin</Button>}{r.versions > 0 && <Button wide disabled={!online.value} onClick={() => ask(true)}>Clear earlier versions</Button>}{r.versions > 0 && <NeedsConnection>Clearing earlier versions needs a connection.</NeedsConnection>}</Stack></Card>
    {asking && <ClearEarlier r={r} of={of} onClose={() => ask(false)} />}</>;
}
/** What it's made of, by sort: nothing where some of them are in their Drive, as nothing here says which. */
function Parts({ used, count: n }: { used: number; count: number }) {
  const [is, set] = useState<RoomPart[] | null>(null), mine = me.value?.account ?? ''; useEffect(() => { let on = true; void items.all((i) => i.type === 'document' && i.data.kind === 'file').then((all) => { if (on) set(roomParts(all.flatMap((i) => i.type === 'document' ? [keptFile(i, mine)] : []), used, n)); }, () => {}); return () => { on = false; }; }, [used, n, mine]);
  return is && <div><Label>What they are</Label><Card><Mix label="What they are" rows={is.map((p) => ({ name: p.label, share: p.bytes / used, said: sizeName(p.bytes) }))} /></Card></div>;
}
function Largest({ all }: { all: Room['largest'] }) {
  const { zone, today } = useNow(); if (!all.length) return null;
  return <div><Label>Largest</Label><Rows>{all.map((x) => <Thing key={x.id} glyph={glyphOf(x)} title={x.title || 'Untitled'} detail={`${sizeName(x.size)}, ${dateName(dayAt(zone, Date.parse(x.updated)), today)}`} href={hrefOf(x)} />)}</Rows></div>;
}

type Asked = NonNullable<ReturnType<typeof onDevice>>['asked'][number];
/** How something that's been asked for stands on this device: how much of it's here, and why the rest isn't. */
export function keptSaid(r: Asked, on: boolean): string {
  const state = r.state === 'here' ? '' : r.state === 'full' ? 'there isn’t room for the rest' : on ? 'on its way' : 'the rest come once you’re connected', has = r.folder ? r.files ? `${count(r.files, 'file')}, ${sizeName(r.size)}` : r.state === 'here' ? 'Nothing in it yet' : '' : r.size || r.state === 'here' ? sizeName(r.size) : '';
  const more = !has && r.state === 'full' ? 'there isn’t room for it' : !has && !on ? 'it comes once you’re connected' : state; return has && more ? `${has}, ${more}` : has || more.charAt(0).toUpperCase() + more.slice(1);
}
export const hereSaid = (some: boolean) => some ? 'These open with no connection. What you’ve only opened stays while there’s room; what you’ve asked for stays until you take it off.' : 'Nothing’s kept on this device yet. What you open stays for a while, and you can keep a file or a folder here from its own page.';
function OnThisDevice() {
  const here = onDevice(); if (!canKeep.value) return <div><Label>On this device</Label><Text tone="mut">{NO_KEEPING}</Text></div>; if (!here) return <div><Label>On this device</Label><Waiting lines={2} label="Looking at this device" /></div>;
  const some = here.files > 0 || here.asked.length > 0;
  return <div><Label>On this device</Label><Stack gap={3}>{some ? <Text live>{`${count(here.files, 'file')}, ${sizeName(here.size)}`}</Text> : null}<Text size={2} tone="mut">{hereSaid(some)}</Text>
    {here.asked.length > 0 && <Rows>{here.asked.map((r) => <Thing key={r.id} glyph={r.folder ? 'folder' : 'file'} title={r.title || 'Untitled'} detail={keptSaid(r, online.value)} href={r.folder ? `/library/folder/${r.id}` : `/file/${r.id}`} end={<Button label={`Take off “${r.title || 'Untitled'}”`} onClick={() => { void takeOff(r); }}>Take off</Button>} />)}</Rows>}
    {some && <><Button wide onClick={() => { void takeAllOff(); }}>Take them all off</Button><Text size={2} tone="mut">They stay in your Library.</Text></>}</Stack></div>;
}

/** The maps of routes that are kept here. (Fetched as this page opens: most people never keep one) */
function Maps() { const [Its, set] = useState<ComponentType | null>(null); useEffect(() => { let on = true; void load.quietly(() => import('../fitness/routes/keep.tsx')).then((m) => { if (on) set(() => m.KeptMaps); }, () => {}); return () => { on = false; }; }, []); return Its && <Its />; }

type Files = AnswerOf<'moves.list'>['moves'][number];
/** How files are coming across from the older InFlite: '3 files came across'. */
export function acrossSaid(m: Files): string {
  const p = m.parts.find((x) => x.id === 'files') ?? m.parts[0], here = p?.here ?? 0, there = p?.there ?? here, held = m.parts.reduce((n, x) => n + x.held, 0);
  return held ? `${held.toLocaleString('en-GB')} ${held === 1 ? 'needs' : 'need'} a look` : m.state === 'stuck' || m.parts.some((x) => x.state === 'stuck' || x.needs) ? 'Something needs a look' : m.state === 'moved' ? here ? `${count(here, 'file')} came across` : 'There was nothing to bring' : m.state === 'returning' ? 'Going back' : m.state === 'offered' ? there ? `${count(there, 'file')} can come across` : 'Your files can come across' : there ? `${here.toLocaleString('en-GB')} of ${there.toLocaleString('en-GB')} are here so far` : 'On their way';
}
function FromOlder() { const files = useRoute('moves.list', {}, { fresh: 60e3 }).data?.moves.find((m) => m.id === 'files'); return files ? <Rows><Row wrap title="From the older InFlite" detail={acrossSaid(files)} href="/settings/moved" /></Rows> : null; }
