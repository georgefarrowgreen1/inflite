// Everything that's kept: the apps, then notes, lists, files, trips and routes, newest first. Each kind is a section of the
// title. A folder is this same screen with only what's in it, and Search is beside it in ./library/search.tsx.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Apps, Banner, Bar, Button, DropArea, Empty, Label, Line, Menu, RoundButton, Rows, Shelf, Stack, Text, Thing, Title, Waiting, say, useNarrow, type AppId, type MenuItem } from '@inflite/ui';
import type { AnswerOf, Brief, Item } from '@inflite/contract';
import { items, me, online, useItem, useRoute, type Read } from '../data.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { Me } from '../parts/me.tsx';
import { AddSheet, type AddKind } from '../parts/add.tsx';
import { CopySheet, FolderNew, FolderSheet } from '../parts/folders.tsx';
import { isOpen, useSendChat } from '../parts/item.tsx';
import { detailOf, glyphOf, hrefOf, kindName } from '../parts/kinds.ts';
import { canKeep, hereOf, keep, keptHere, takeOff } from '../parts/kept-files.ts';
import { useUnlock } from '../parts/locked.tsx';
import { gistOf, type Doc, type Words } from '../parts/note.ts';
import { useInDrive } from '../parts/in-drive.ts';
import { useNow } from '../parts/now.ts';
import { Uploads } from '../parts/pick.tsx';
import { usePinned } from '../parts/pins.ts';
import { key, useOpened } from '../parts/sealed.ts';
import { OnItsWay } from '../parts/on-its-way.tsx';
import { Failed, Gone, More, Older } from '../parts/state.tsx';
import { putUp, uploads } from '../parts/uploads.ts';
import { LookOnly, useSpaces } from '../parts/where.tsx';
import { sizeName } from '../parts/words.ts';
import { useKept } from '../parts/you.tsx';
import { go, opensBeside, useBeside, useTitle, type ScreenProps } from '../router.ts';
import { BringSheet, FilesSheet, FolderGo, FolderName, ShareSheet, goingOf, removeThese, type Going } from './library/sheets.tsx';
import Search from './library/search.tsx';

export type Section = 'all' | 'note' | 'list' | 'file' | 'trip' | 'route';
export const SECTIONS: [Section, string, string][] = [['all', 'Library', 'Everything you keep'], ['note', 'Notes', 'Yours, and shared'], ['list', 'Lists', 'Things to tick off'], ['file', 'Files', 'And their folders'], ['trip', 'Trips', 'Days away'], ['route', 'Routes', 'To ride, run and walk']];
/** What each says with nothing in it: its title, what to do, and that where there's room to drop a file too. */
export const NONE: Record<Section, [string, string, string?]> = {
  all: ['Nothing’s kept here yet', 'Notes, lists, files and trips live here. Add one with +.', 'Notes, lists, files and trips live here. Add one, or drop a file anywhere on this page.'], note: ['No notes yet', 'Write one, and it’s sealed so that only your devices can open it, unless you share it.'], list: ['No lists yet', 'Make one for the shopping or the packing. Share it, and everyone ticks the same one.'],
  file: ['No files yet', 'Add some with the button.', 'Add some with the button, or drop them anywhere on this page.'], trip: ['No trips yet', 'Make one, and its tickets, places and packing list stay together.'], route: ['No routes yet', 'Plan a loop from your door, or bring in a file from another app.'],
};
export default function Library(p: ScreenProps) { return p.params.search ? <Search {...p} /> : p.params.folder ? <Folder key={p.params.folder} id={p.params.folder} {...p} /> : <Home {...p} />; }

function Home({ query, pane }: ScreenProps) {
  const at = SECTIONS.find(([k]) => k === query.kind) ?? SECTIONS[0]!, [kind, name, about] = at, who = me.value, { spaces, nameOf } = useSpaces(), space = query.space && (query.space === 'me' || spaces.some((s) => s.id === query.space)) ? query.space : undefined, mail = useMayMail();
  const to = (k: Section, s?: string) => { const q = new URLSearchParams({ ...(k === 'all' ? {} : { kind: k }), ...(s ? { space: s } : {}) }).toString(); return `/library${q ? `?${q}` : ''}`; }; useTitle(name);
  const shared = spaces.filter((s) => s.kind !== 'private'), filter: MenuItem[] = !shared.length ? [] : [{ label: 'Everything', glyph: 'library', on: !space, onPick: () => go(to(kind), { replace: true }) }, { label: 'Only yours', glyph: 'key', on: space === 'me', onPick: () => go(to(kind, 'me'), { replace: true }) }, ...shared.map((s) => ({ label: s.name, glyph: 'people' as const, on: space === s.id, onPick: () => go(to(kind, s.id), { replace: true }) }))];
  return <Page pane={pane} query={{ kind, space }} filter={filter} none={NONE[kind]} label={space ? space === 'me' ? 'Only yours' : nameOf(space) : 'Recent'} adds={kind === 'all' || kind === 'route' ? undefined : kind}
    title={(end) => !pane && <Title title={name} detail={about} sections={SECTIONS.map(([k, label]) => ({ label: k === 'all' ? 'Everything' : label, on: k === kind, href: to(k, space), glyph: k === 'all' ? 'library' as const : glyphOf({ id: '', type: k === 'trip' ? 'trip' : 'document', data: { kind: k } }) }))} end={<>{end}<Me /></>} />}>
    {who?.role !== 'guest' && (kind === 'all' || kind === 'file') && <><Room /><Stopped /></>}{kind === 'all' && <Apps show={(['weather', 'fitness', 'money', ...(mail ? ['mail'] : [])]) as AppId[]} />}</Page>;
}
/** How much room's left for files, once it's little. */
export function roomSaid(r: AnswerOf<'files.room'>): string {
  const also = [r.bin > 0 && `${sizeName(r.bin)} of that is in the Bin`, r.versions > 0 && `${sizeName(r.versions)} ${r.bin > 0 ? 'is' : 'of that is'} earlier versions of files`].filter(Boolean).join(', and ');
  return `${r.used < r.limit ? `You’ve used ${sizeName(r.used)} of ${sizeName(r.limit)}.` : r.used > r.limit ? `Your files take ${sizeName(r.used)}, ${sizeName(r.used - r.limit)} more than you have room for. You can’t add more until you’ve cleared some.` : `There’s no room left for files: all ${sizeName(r.limit)} of yours is used.`}${also ? ` ${also}.` : ''}`;
}
/** Once there's little room left for files: how much, and what to clear first. */
function Room() {
  const { data: r } = useRoute('files.room', {}, { fresh: 60e3 }), low = !!r && r.used >= .9 * r.limit; if (!r || !low) return null;
  return <Banner action={<Line gap={2}>{r.bin > 0 && <Button href="/bin?kind=file">Open the Bin</Button>}<Button kind={r.bin > 0 ? 'plain' : undefined} href="/settings/storage">Storage</Button></Line>}>{roomSaid(r)}</Banner>;
}
export const stoppedOf = (l?: AnswerOf<'moves.list'>) => l?.moves.find((x) => x.state === 'stuck' && (x.id === 'files' || x.id === 'photo') && !(l.must?.areas.includes(x.id) && !x.parts.some((p) => p.needs)));
/** What was being copied from the older InFlite has stopped for want of them. It isn't sent as a notification, since nothing's lost. Put away, it stays so until it's something else that's stopped. (What has to come is tried again by itself, and Day says so) */
function Stopped() {
  const { data } = useRoute('moves.list', {}, { fresh: 60e3 }), [shut, put] = useKept<string>('moves.shut'), m = stoppedOf(data), what = m && `${m.id} ${m.parts.map((p) => p.note).join(' ')}`; if (!m || shut === undefined || shut === what) return null;
  return <Banner action={<Line gap={2}><Button href="/settings/moved">See what to do</Button><Button kind="plain" onClick={() => put(what!)}>Not now</Button></Line>}>{`${m.id === 'files' ? 'Some of your files' : 'Your photo'} couldn’t be brought from the older InFlite.`}</Banner>;
}
/** That files are still on their way, over what's here already: a few things on their own would look like all of it. */
function Coming() { const { data } = useRoute('moves.list', {}, { fresh: 60e3 }); return stoppedOf(data) ? null : <OnItsWay of="files" line />; }
function Folder({ id, pane }: ScreenProps & { id: string }) {
  const { item } = useItem(id), { may, nameOf } = useSpaces(), [sheet, set] = useState<'' | 'name' | 'move' | 'share' | 'copy' | 'go'>(''), [going, goes] = useState<Going | null>(null), up = useItem(item?.type === 'document' ? item.data.folder ?? null : null).item, pinned = usePinned(id, item ? `“${item.title}”` : undefined), chat = useSendChat(item), shut = () => set(''), guest = me.value?.role === 'guest'; useTitle(item?.title);
  if (item === undefined) return <Stack>{!pane && <Title title="Folder" />}<Waiting lines={4} label="Opening the folder" /></Stack>;
  if (!item || item.type !== 'document' || item.data.kind !== 'folder') return <Stack>{!pane && <Title title="Folder" />}<Gone what="This folder" href="/library" back="Go to Library" /></Stack>;
  const folder = item as Doc, kept = hereOf(id), where = !kept?.asked ? '' : kept.state === 'here' ? ', on this device' : kept.state === 'full' ? ', partly on this device' : ', on its way to this device', edits = may(folder.space) && !folder.readonly, inside = up?.type === 'document' && up.data.kind === 'folder' ? up : null, back = inside ? { label: `Back to ${inside.title}`, href: hrefOf(inside) } : { label: 'Back to Library', href: '/library' }, left = () => { shut(); go(back.href, { replace: true }); };
  const remove = async () => { const g = await goingOf([folder]); if (g.inside.length) { goes(g); set('go'); } else if (removeThese([folder], g)) left(); };
  const menu: MenuItem[] = [...(edits ? [{ label: 'Rename', glyph: 'edit' as const, onPick: () => set('name') }, { label: 'Move', glyph: 'folder' as const, onPick: () => set('move') }, { label: 'Who can see it', glyph: 'people' as const, onPick: () => set('share') }] : []), pinned.item, ...chat.entry, ...(canKeep.value || kept?.asked ? [kept?.asked ? { label: 'Take off this device', glyph: 'close' as const, onPick: () => { void takeOff(folder); } } : { label: 'Keep on this device', glyph: 'down' as const, onPick: () => { void keep(folder); } }] : []), ...(guest ? [] : [{ label: 'Make a copy', glyph: 'plus' as const, onPick: () => set('copy') }]), ...(edits ? [{ label: 'Remove', glyph: 'bin' as const, onPick: () => { void remove(); } }] : [])];
  return <Page query={{ kind: 'all', folder: id }} folder={folder} label={folder.space === 'me' ? 'Only yours' : `Shared in ${nameOf(folder.space)}`} none={['This folder’s empty', ...edits ? ['Add something with +.', 'Add something with +, or drop files anywhere on this page.'] as const : ['Nothing’s been put in it yet.'] as const]}
    title={(end) => !pane && <Title title={folder.title} detail={`Folder${inside ? ` in ${inside.title}` : ''}${where}`} back={back} end={<>{end}<Menu label="More for this folder" items={menu} /><Me /></>} />}>
    <LookOnly item={folder} />{chat.sheet}{sheet === 'name' && <FolderName item={folder} onClose={shut} />}{sheet === 'move' && <FolderSheet of={[folder]} onClose={shut} />}{sheet === 'share' && <ShareSheet of={[folder]} onClose={shut} />}{sheet === 'copy' && <CopySheet item={folder} onClose={shut} />}{sheet === 'go' && going && <FolderGo of={[folder]} going={going} onClose={shut} onDone={left} />}</Page>;
}

export interface Asked { kind: Section; space?: string; folder?: string }
/** The list itself, with adding, dropping files, and choosing several. */
function Page({ query, folder, title, label, filter = [], none, adds, children, pane }: { query: Asked; folder?: Doc; title: (end: ComponentChildren) => ComponentChildren; label: string; filter?: MenuItem[]; none: [string, string, string?]; adds?: Section; children?: ComponentChildren; pane?: boolean }) {
  const [adding, add] = useState<'' | AddKind | 'folder' | 'files' | 'route'>(''), [files, setFiles] = useState<File[]>([]), [chosen, choose] = useState<ReadonlySet<string> | null>(null), [then, does] = useState<'' | 'folder' | 'share' | 'go'>(''), [several, setSeveral] = useState<Item[]>([]), [going, goes] = useState<Going | null>(null), { may } = useSpaces();
  const first = useRoute('library.get', { query }), guest = me.value?.role === 'guest', here = folder ? may(folder.space) : true, space = folder?.space ?? (query.space && may(query.space) ? query.space : undefined), up = uploads.value, narrow = useNarrow(), bare = !!folder && first.data?.items.length === 0; useEffect(() => { choose(null); }, [query.kind, query.space]);
  // (the newest is shown beside it: one that's sealed only where this device can open it)
  const shows = first.data?.items.filter((x) => opensBeside(hrefOf(x)) && (!x.sealed || key.value === 'open')); useBeside(first.data?.items[0]?.sealed && key.value === null ? undefined : shows ? shows[0] ? hrefOf(shows[0]) : null : first.waiting ? undefined : null, (was) => !!shows?.some((x) => hrefOf(x) === was), first.stale);
  const want: MenuItem[] = [{ label: 'A note', glyph: 'note', onPick: () => add('note') }, { label: 'A list', glyph: 'list', onPick: () => add('list') }, ...(guest ? [] : [{ label: 'Files', glyph: 'file' as const, onPick: () => add('files') }]), { label: 'A folder', glyph: 'folder', onPick: () => add('folder') }, ...(folder ? [] : [{ label: 'A trip', glyph: 'trip' as const, onPick: () => add('trip') }, ...(query.kind === 'route' ? [{ label: 'Plan a route', glyph: 'route' as const, href: '/fitness/routes/new' }, { label: 'A route from a file', glyph: 'attach' as const, onPick: () => add('route') }] : [])])];
  const end = <>{!folder && <RoundButton glyph="search" kind="plain" label="Search" href="/search" />}{here && <Menu label="Add" glyph="plus" items={want} />}</>;
  // (in a folder they go where the folder is; otherwise it's asked, when there's anywhere else they could go)
  const took = (all: File[]) => { if (query.kind === 'route' && !folder) { setFiles(all); add('route'); } else if (guest) say('Adding files is for members of this InFlite.'); else if (folder) void putUp(all, { space: folder.space, folder: folder.id }); else { setFiles(all); add('files'); } };
  const act = async (go: (all: Item[]) => void) => { const all = await items.all((i) => chosen!.has(i.id)); setSeveral(all); go(all); }, done = () => { choose(null); does(''); };
  const remove = () => void act((all) => { void goingOf(all).then((g) => { if (g.inside.length) { goes(g); does('go'); } else { removeThese(all, g); done(); } }); });
  const bin = { label: 'Bin', glyph: 'bin' as const, href: folder || query.kind === 'all' ? '/bin' : `/bin?kind=${query.kind}` };
  const choosing = chosen && { chosen, toggle: (id: string, on: boolean) => { const next = new Set(chosen); if (on) next.add(id); else next.delete(id); choose(next); } }, options: MenuItem[] = [...filter, { label: 'Choose several', glyph: 'check', onPick: () => choose(new Set()) }, bin];
  const begin = adds === 'file' ? guest ? null : 'files' : adds === 'trip' ? 'trip' : adds === 'list' ? 'list' : 'note';
  // (`theirs`: their files may still be on the way from the older one, and it's said here whether or not there's anything yet)
  const nothing = <Empty title={none[0]} action={here && query.kind !== 'route' && begin ? <Button kind="go" onClick={() => add(begin)}>{begin === 'files' ? 'Add files' : begin === 'trip' ? 'Plan a trip' : begin === 'list' ? 'Make a list' : 'Write a note'}</Button> : query.kind === 'route' ? <Line gap={2}><Button kind="go" glyph="route" href="/fitness/routes/new">Plan a route</Button><Button glyph="attach" onClick={() => add('route')}>Bring in a file</Button></Line> : undefined}>{!narrow && none[2] || none[1]}</Empty>, theirs = !guest && !folder && !query.space && (query.kind === 'file' || query.kind === 'all'), empty = theirs ? <OnItsWay of="files">{nothing}</OnItsWay> : nothing;
  return <DropArea says={folder ? `Drop to put them in “${folder.title}”` : query.kind === 'route' ? 'Drop a file here to keep its route' : 'Drop to add them'} onFiles={took} off={pane || !here || guest && query.kind !== 'route'}><Stack>{title(end)}{children}{theirs && !!first.data?.items.length && <Coming />}
    {up.length > 0 && <div><Label>{!online.value ? 'Waiting for a connection' : 'On their way up'}</Label><Uploads all={up} /></div>}
    {!chosen && !folder && <Top of={first.data?.pinned} />}
    <div><Label end={chosen ? <Button kind="plain" onClick={() => choose(null)}>Stop choosing</Button> : <Menu label="Show and choose" items={options} />}>{chosen ? 'Choose several' : !bare && label}</Label><List first={first} query={query} choosing={choosing || undefined} empty={empty} filtered={!!query.space} /></div>
    {!chosen && !folder && <Rows><Thing glyph="bin" title="Bin" detail="What you remove waits here for 30 days" href={bin.href} /></Rows>}
    {chosen && <Bar label="What to do with them" says={chosen.size ? `${chosen.size} chosen` : 'Tick what you want'}><Button disabled={!chosen.size} onClick={() => void act(() => does('folder'))}>Folder</Button><Button disabled={!chosen.size} onClick={() => void act(() => does('share'))}>Share</Button><Button kind="bad" disabled={!chosen.size} onClick={remove}>Remove</Button></Bar>}</Stack>
    {(adding === 'note' || adding === 'list' || adding === 'trip') && <AddSheet kind={adding} over={space ? { space } : undefined} onClose={() => add('')} onDone={folder ? (id) => { if (adding !== 'trip') items.change(id, { data: { folder: folder.id } }); go(adding === 'list' ? `/list/${id}` : adding === 'note' ? `/note/${id}` : `/trip/${id}`); } : undefined} />}
    {adding === 'folder' && <FolderNew space={space} folder={folder} onClose={() => add('')} onDone={(id) => { add(''); go(`/library/folder/${id}`); }} />}
    {adding === 'files' && <FilesSheet files={files} space={space} folder={folder} onClose={() => { add(''); setFiles([]); }} />}
    {adding === 'route' && <BringSheet files={files} onClose={() => { add(''); setFiles([]); }} />}
    {then === 'folder' && <FolderSheet of={several} onClose={() => does('')} onDone={done} />}{then === 'share' && <ShareSheet of={several} onClose={() => does('')} onDone={done} />}{then === 'go' && going && <FolderGo of={several} going={going} onClose={() => does('')} onDone={done} />}</DropArea>;
}

/** What they keep at the top, over the rest. */
function Top({ of }: { of?: Brief[] }) { const words = useOpened(of, !!of?.some((x) => x.sealed)); return of?.length ? <div><Label>At the top</Label><Lines of={of} words={words} /></div> : null; }
interface Choosing { chosen: ReadonlySet<string>; toggle: (id: string, on: boolean) => void }
type Got = Read<{ items: Brief[]; next: string | null }>;
function List({ first, query, choosing, empty, filtered }: { first: Got; query: Asked; choosing?: Choosing; empty: ComponentChildren; filtered: boolean }) {
  const { data, error } = first, words = useOpened(data, !!data?.items.some((x) => x.sealed)), offline = !data && error?.code === 'offline', { now } = useNow(), [own, set] = useState<Item[] | null>(null);
  // (never opened on this device, but everything in it may still be here)
  useEffect(() => { if (!offline) return; void items.all((i) => fits(i, query)).then((all) => set(all.sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 200))); }, [offline, query.kind, query.space, query.folder, now]);
  if (offline && own) return own.length ? <Lines of={own} words={words} choosing={choosing} /> : <Failed error={error!} what="Your Library" onRetry={() => { void first.refresh(); }} />;
  if (!data) return error && !first.waiting ? <Failed error={error} what="Your Library" onRetry={() => { void first.refresh(); }} /> : <Waiting lines={5} label="Opening your Library" />;
  // (nothing in it when it was last looked at: that may not be so now, and isn't said as if it were)
  if (!data.items.length) return <>{error && error.code !== 'offline' && <Older of={first} />}{filtered ? <Empty title="Nothing here">Nothing of this kind is kept here. Show everything to see the rest.</Empty> : empty}</>;
  return <Stack gap={3}><Older of={first} />{key.value === 'locked' && data.items.some((x) => x.sealed) && <Locked />}<Lines of={data.items} words={words} choosing={choosing} />{data.next && <Next query={query} cursor={data.next} words={words} choosing={choosing} />}</Stack>;
}
/** The next page, once it's asked for, and the one after that. */
function Next({ query, cursor, words, choosing }: { query: Asked; cursor: string; words: ReadonlyMap<string, Words>; choosing?: Choosing }) {
  const [open, set] = useState(false), got = useRoute('library.get', open ? { query: { ...query, cursor } } : null); if (!got.data) return <>{got.error && !got.waiting && <Text size={2} tone="mut">{got.error.message}</Text>}<More next={cursor} busy={open && got.waiting} onMore={() => { if (open) void got.refresh(); else set(true); }} /></>;
  return <><Lines of={got.data.items} words={words} choosing={choosing} />{got.data.next && <Next query={query} cursor={got.data.next} words={words} choosing={choosing} />}</>;
}
function Lines({ of, words, choosing }: { of: (Brief | Item)[]; words: ReadonlyMap<string, Words>; choosing?: Choosing }) { const there = useInDrive(); return <Rows>{of.map((x) => <One key={x.id} of={x} words={words.get(x.id)} there={there.has(x.id)} choosing={choosing} />)}</Rows>; }
function One({ of: x, words, there, choosing }: { of: Brief | Item; words?: Words; /** it's in their Google Drive */ there?: boolean; choosing?: Choosing }) {
  const { zone, now } = useNow(), { may, ready } = useSpaces(), href = hrefOf(x), name = (words?.title ?? x.title) || 'Untitled', whole = 'data' in x, said = words ? gistOf(words) || 'Only your devices can open this' : whole ? detailOf(x, zone, now) : x.detail, where = there ? said ? `${said}, in Drive` : 'In Drive' : said, detail = keptHere.value.has(x.id) ? where ? `${where}, on this device` : 'On this device' : where, end = whole ? kindName(x) : x.end;
  // (brings it into reach, for what's done to several at once)
  if (choosing) items.now(x.id);
  const no = !choosing ? undefined : !may(x.space) ? ready ? 'You can look at this, but not change it' : '' : undefined;
  return <Shelf name={name} glyph={glyphOf(x)} detail={detail || undefined} end={end} href={href} on={isOpen(href)} sealed={x.sealed} pick={choosing && { on: choosing.chosen.has(x.id), onChange: (on) => choosing.toggle(x.id, on), no }} />;
}
export function fits(i: Item, q: Asked): boolean {
  if (q.space && i.space !== q.space) return false; if (q.folder) return i.type === 'document' && i.data.folder === q.folder; if (i.type === 'trip') return q.kind === 'all' || q.kind === 'trip'; if (i.type !== 'document') return false; const { kind, folder } = i.data;
  return q.kind === 'all' ? !folder : q.kind === 'file' ? !folder && (kind === 'file' || kind === 'folder') : kind === q.kind;
}
/** Sealed names need the account key, which this device hasn't got open. */
function Locked() { const lock = useUnlock(); return <>{lock.trouble}{lock.sheet}<Button wide glyph="lock" disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Opening' : 'Open your sealed notes here'}</Button></>; }
