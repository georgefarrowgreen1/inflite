// The long lists of what's kept, for an app with the rebuilt pages to draw: one sort of it or everything, a folder, and what's in a space. It asks for what the web's pages do (../screens/library.tsx),
// and does the same with it: several at once, what's sealed opened here, and with no connection whatever's on this device. What's on each is in ./deep-library.ts.
import { useEffect, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import type { AnswerOf, Item } from '@inflite/contract';
import { items, me, online, useItem, useRoute } from '../data.ts';
import { AddSheet } from '../parts/add.tsx';
import type { AddKind } from '../parts/draft.ts';
import { CopySheet, FolderNew, FolderSheet } from '../parts/folders.tsx';
import { faceOf } from '../parts/faces.ts';
import { useInDrive } from '../parts/in-drive.ts';
import { useSendChat } from '../parts/item.tsx';
import { canKeep, hereOf, keep, keptHere, takeOff } from '../parts/kept-files.ts';
import { detailOf, glyphOf, hrefOf, kindName } from '../parts/kinds.ts';
import { useUnlock } from '../parts/locked.tsx';
import { gistOf, type Doc } from '../parts/note.ts';
import { useNow } from '../parts/now.ts';
import { pin, usePinned } from '../parts/pins.ts';
import { key, useOpened } from '../parts/sealed.ts';
import { putUp } from '../parts/uploads.ts';
import { useSpaces, useWhyNot } from '../parts/where.tsx';
import { useNames } from '../parts/names.ts';
import { listOf } from '../parts/words.ts';
import { go } from '../router.ts';
import { NONE, SECTIONS, fits, type Asked } from '../screens/library.tsx';
import { BringSheet, FilesSheet, FolderGo, FolderName, ShareSheet, goingOf, removeThese } from '../screens/library/sheets.tsx';
import { older, quietly } from './bits.ts';
import { listPaper, type Sort, type Thing } from './deep-library.ts';
import { deep14 } from './here.ts';
import { useInside } from './library-cards.tsx';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost, type Page } from './page-bits.ts';
import type { Act, Face, Part } from './paper.ts';
import type { FileLook } from './shelf-paper.ts';
import { Not, chooseHere, picOf, sheet, tried, usePages, usePaper, useReadOn, useShellSaid } from './wires.tsx';

type Got = AnswerOf<'library.get'>;
const LOOKS = 80, LIBRARY = { href: '/library', label: 'Library' };
/** Into the Bin, with the way back. A folder with things in it asks what becomes of them first. */
const binThese = (all: Item[], done?: () => void) => tried(async () => { const going = await goingOf(all); if (going.inside.length) sheet((shut) => <FolderGo of={all} going={going} onClose={shut} onDone={() => { shut(); done?.(); }} />); else if (removeThese(all, going)) done?.(); });
/** The others a space is shared with, as they're known here. */
export function useWith(space: string | undefined): { with?: string; faces: Face[] } {
  const { spaces } = useSpaces(), names = useNames(), s = spaces.find((x) => x.id === space), own = me.value?.account, all = !s || s.kind === 'private' ? [] : s.members.filter((m) => m.account !== own); if (!s || !all.length) return { faces: [] };
  const face = (account: string, name: string): Face => { const pic = picOf(faceOf(account)); return { id: account, name, ...(pic ? { pic } : {}) }; }; return { with: all.length > 2 ? `shared in ${s.name}` : `with ${listOf(all.map((m) => all.length > 1 ? names.of(m.account) : names.full(m.account)))}`, faces: all.slice(0, 4).map((m) => face(m.account, m.name)) };
}
export interface Wanted { at: string; say: MakerProps['say']; query: Asked; title: string; up: NonNullable<Page['up']>; folder?: Doc; kinds?: { on: string; items: { id: string; label: string }[] }; /** who it's with, where it's one space's */ whose: { with?: string; faces: Face[] }; none: { title: string; text?: string; acts?: Act[] }; /** may something be added, and where does it go */ into: string | undefined | false; notes?: Part[]; more?: Act[]; does?: Does; what: string; /** the Bin, as it's narrowed to these */ bin: string }
/** One of these lists: it's asked for, and said as it comes. */
export function KeptList({ at, say, query, title, up, folder, kinds, whose, none, into, notes = [], more = [], does: also = {}, what, bin }: Wanted) {
  const clock = useNow(), { today, zone, now } = clock, { may } = useSpaces(), shell = useShellSaid(at), guest = me.value?.role === 'guest', there = useInDrive(), lock = useUnlock(), [sort, setSort] = useState<Sort>('all'), [chosen, choose] = useState<ReadonlySet<string> | null>(null), [own, setOwn] = useState<Thing[]>(), trouble = (lock.trouble as { props?: { of?: { message: string } | null } }).props?.of?.message; useEffect(() => { if (trouble) pass(trouble); }, [trouble]);
  const first = useRoute('library.get', { query }), rest = usePages<Got>(first.data?.next, (x) => x.next, (cursor) => useRoute('library.get', { query: { ...query, cursor } }), JSON.stringify(query), true), once = new Set<string>(), offline = !first.data && first.error?.code === 'offline';
  // (never opened on this device, but everything in it may still be here)
  useEffect(() => { if (!offline) return setOwn(undefined); let on = true; void items.all((i) => fits(i, query)).then((all) => { if (on) setOwn(all.sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 200).map((i) => ({ id: i.id, type: i.type, title: i.title, ...(i.type === 'document' ? { kind: i.data.kind } : {}), detail: detailOf(i, zone, now), end: kindName(i), space: i.space, ...(i.sealed ? { sealed: true } : {}), updated: i.updated }))); }); return () => { on = false; }; }, [offline, JSON.stringify(query)]);
  const top = first.data?.pinned ?? [], all: Thing[] = first.data ? [...first.data.items, ...rest.pages.flatMap((p) => p.items)].filter((x) => !once.has(x.id) && !!once.add(x.id)) : own ?? [], look = useReadOn(rest, all.length, JSON.stringify(query)), words = useOpened(first.data ?? all, [...top, ...all].some((x) => x.sealed)), opened = new Map([...words].map(([id, w]) => [id, { title: w.title, gist: gistOf(w) }])), looks = useInside([...top, ...all].filter((x, i, a) => x.kind === 'file' && a.findIndex((y) => y.id === x.id) === i).slice(0, LOOKS)), seen = new Map([...looks.inside].flatMap(([id, x]): [string, FileLook][] => x.pic ? [[id, { mime: 'image/jpeg', pic: x.pic }]] : []));
  useEffect(() => { choose(null); setSort('all'); }, [query.kind, query.space, query.folder]); /* (brought into reach, for what's done to several at once) */ if (chosen) for (const x of all) items.now(x.id);
  const space = into || undefined, add = (k: AddKind) => sheet((shut) => <AddSheet kind={k} over={space ? { space } : undefined} onClose={shut} onDone={folder ? (id) => { shut(); if (k !== 'trip') items.change(id, { data: { folder: folder.id } }); go(`/${k}/${id}`); } : undefined} />), files = (got: File[]) => { if (folder && got.length) void putUp(got, { space: folder.space, folder: folder.id }); else sheet((shut) => <FilesSheet files={got} space={space} folder={folder} onClose={shut} />); };
  const picked = (then: (all: Item[]) => void) => () => tried(async () => then(await items.all((i) => chosen!.has(i.id)))), done = () => choose(null), one = (id: string, then: (x: Item) => void) => tried(async () => { const [x] = await items.all((i) => i.id === id); if (!x) throw new Error('It isn’t on this device yet. Open it first.'); then(x); });
  const does: Does = { ...also, kind: (v) => also.kind?.(v), sort: (v) => v && setSort(v as Sort), more: look.on, [AGAIN]: () => first.refresh(), unseal: () => lock.open(), choose: () => choose(new Set()), 'choose:stop': done,
    'chosen:folder': picked((of) => sheet((shut) => <FolderSheet of={of} onClose={shut} onDone={() => { shut(); done(); }} />)), 'chosen:share': picked((of) => sheet((shut) => <ShareSheet of={of} onClose={shut} onDone={done} />)), 'chosen:remove': picked((of) => void binThese(of, done)),
    'add:note': () => add('note'), 'add:list': () => add('list'), 'add:trip': () => add('trip'), 'add:files': () => { if (!chooseHere(files)) files([]); }, 'add:route': () => sheet((shut) => <BringSheet files={[]} onClose={shut} />), 'add:folder': () => sheet((shut) => <FolderNew space={space} folder={folder} onClose={shut} onDone={(id) => { shut(); go(`/library/folder/${id}`); }} />) };
  for (const x of [...top, ...all]) { const name = x.sealed ? 'The sealed note' : `“${x.title || 'Untitled'}”`; does[`pin:${x.id}`] = () => pin(x.id, true, name); does[`unpin:${x.id}`] = () => pin(x.id, false, name); does[`bin:${x.id}`] = () => one(x.id, (i) => void binThese([i])); does[`move:${x.id}`] = () => one(x.id, (i) => sheet((shut) => <FolderSheet of={[i]} onClose={shut} onDone={shut} />)); does[`pick:${x.id}`] = (v) => choose((was) => { const next = new Set(was ?? []); if (v === 'on' || v === undefined && !next.has(x.id)) next.add(x.id); else next.delete(x.id); return next; }); }
  const adds: Act[] | null = into === false ? null : [...(query.kind === 'route' ? [{ id: 'plan', label: 'Plan a route', glyph: 'route', href: '/fitness/routes/new' }, { id: 'add:route', label: 'Route from a file', glyph: 'attach' }] : []), { id: 'add:note', label: 'Note', glyph: 'note' }, { id: 'add:list', label: 'List', glyph: 'list' }, ...(guest ? [] : [{ id: 'add:files', label: 'File or scan', glyph: 'file' }]), { id: 'add:folder', label: 'Folder', glyph: 'folder' }, ...(folder ? [] : [{ id: 'add:trip', label: 'Trip', glyph: 'trip' }])];
  usePaper(say, first.data || offline && own?.length ? listPaper({
    title, up, ...whose, ...(kinds ? { kinds } : {}), sort, top, items: all, next: !!first.data && rest.more, stuck: look.stuck, today, zone, notes: [...shell, ...older(first, online.value, clock), ...notes], none, looks: seen, here: keptHere.value, there: new Set(there.keys()), opened, locked: key.value !== 'open', may, chosen, adds,
    more: [...more, { id: 'bin', label: 'Open the Bin', glyph: 'bin', href: bin }],
  }) : first.error && !first.waiting && (!offline || own) ? lost(what, first.error, online.value, { up }) : undefined, does);
  return <>{rest.draws}{looks.draws}{lock.sheet}</>;
}
/** One sort of what's kept, or everything, as Library's own “all of them” opens it. */
export function KeptKind({ at, query, say, notes, does }: MakerProps & { notes: Part[]; does: Does }) {
  const [kind, name] = SECTIONS.find(([k]) => k === query.kind) ?? SECTIONS[0]!, { spaces, ready, may, nameOf } = useSpaces(), wants = query.space, space = wants && (wants === 'me' || spaces.some((s) => s.id === wants)) ? wants : undefined, whose = useWith(space), shared = spaces.filter((s) => s.kind !== 'private'), guest = me.value?.role === 'guest';
  const to = (k: string, s?: string) => go(`${at}?${new URLSearchParams({ kind: k, ...(s ? { space: s } : {}) })}`, { replace: true }); if (wants && !ready) return <Not say={say} wait />;
  const begins: Act[] = kind === 'route' ? [{ id: 'plan', label: 'Plan a route', glyph: 'route', href: '/fitness/routes/new', kind: 'go' }, { id: 'add:route', label: 'Bring in a file', glyph: 'attach' }] : kind === 'file' && guest ? [] : [{ note: { id: 'add:note', label: 'Write a note' }, list: { id: 'add:list', label: 'Make a list' }, file: { id: 'add:files', label: 'Add files' }, trip: { id: 'add:trip', label: 'Plan a trip' }, all: { id: 'add:note', label: 'Write a note' } }[kind]].map((a): Act => ({ ...a, kind: 'go' }));
  return <KeptList at={at} say={say} query={{ kind, space }} title={space && space !== 'me' ? kind === 'all' ? nameOf(space) : `${name} in ${nameOf(space)}` : kind === 'all' ? 'Everything' : name} up={LIBRARY} whose={space === 'me' ? { with: 'only yours', faces: [] } : whose} what="Your Library" bin={kind === 'all' ? '/bin' : `/bin?kind=${kind}`} notes={notes} into={space && !may(space) ? undefined : space}
    kinds={{ on: kind, items: kind === 'all' ? SECTIONS.map(([id, label]) => ({ id, label: id === 'all' ? 'All' : label })) : [{ id: kind, label: name }] }} none={space ? { title: 'Nothing here', text: 'Nothing of this kind is kept here. Show everything to see the rest.', acts: [{ id: 'whose:all', label: 'Show everything' }] } : { title: NONE[kind][0], text: NONE[kind][1].replace('with +', 'with the plus').replace('with the button', 'with the plus'), acts: begins }}
    more={!shared.length ? [] : [{ id: 'whose:all', label: 'Everyone’s', glyph: 'library', on: !space }, { id: 'whose:me', label: 'Only yours', glyph: 'key', on: space === 'me' }, ...shared.map((s) => ({ id: `whose:${s.id}`, label: s.name, glyph: 'people', on: space === s.id }))]}
    does={{ ...does, kind: (v) => v && v !== kind && to(v, space), 'whose:all': () => to(kind), 'whose:me': () => to(kind, 'me'), ...Object.fromEntries(shared.map((s) => [`whose:${s.id}`, () => to(kind, s.id)])) }} />;
}
const Folder: Maker = (p) => { const { item } = useItem(p.id ?? null), ok = deep14() && !!me.value && !!p.id; return !ok ? <Not say={p.say} wait={false} /> : item === undefined ? <Not say={p.say} wait /> : item?.type === 'document' && item.data.kind === 'folder' ? <OneFolder key={p.id} {...p} folder={item as Doc} /> : <NoFolder say={p.say} />; };
export default Folder;
function NoFolder({ say }: { say: MakerProps['say'] }) { usePaper(say, lost('This folder', { code: 'not_found', message: '' }, online.value, { up: LIBRARY })); return null; }
function OneFolder({ at, say, folder }: MakerProps & { folder: Doc }) {
  const { may } = useSpaces(), why = useWhyNot(folder), above = useItem(folder.data.folder ?? null).item, inside = above?.type === 'document' && above.data.kind === 'folder' ? above : null, up = inside ? { href: hrefOf(inside), label: inside.title } : LIBRARY, edits = may(folder.space) && !folder.readonly, kept = hereOf(folder.id), guest = me.value?.role === 'guest', pinned = usePinned(folder.id, `“${folder.title}”`), chat = useSendChat(folder), whose = useWith(folder.space), left = () => go(up.href, { replace: true });
  const where = !kept?.asked ? '' : kept.state === 'here' ? 'On this iPhone' : kept.state === 'full' ? 'Partly on this iPhone' : 'On its way to this iPhone', over = (Is: typeof FolderName) => () => sheet((shut) => <Is item={folder} onClose={shut} />);
  const does: Does = { 'folder:name': over(FolderName), 'folder:move': () => sheet((shut) => <FolderSheet of={[folder]} onClose={shut} />), 'folder:share': () => sheet((shut) => <ShareSheet of={[folder]} onClose={shut} />), 'folder:copy': () => sheet((shut) => <CopySheet item={folder} onClose={shut} />), 'folder:pin': () => pinned.item.onPick?.(), 'folder:chat': () => chat.entry[0]?.onPick?.(), 'folder:keep': () => kept?.asked ? takeOff(folder) : keep(folder), 'folder:bin': () => binThese([folder], left) };
  const more: Act[] = [...(edits ? [{ id: 'folder:name', label: 'Rename', glyph: 'edit' }, { id: 'folder:move', label: 'Move', glyph: 'folder' }, { id: 'folder:share', label: 'Who can see it', glyph: 'people' }] : []), { id: 'folder:pin', label: pinned.item.label, glyph: pinned.on ? 'minus' : 'up' }, ...chat.entry.map((e) => ({ id: 'folder:chat', label: e.label, glyph: 'chat' })), ...(canKeep.value || kept?.asked ? [{ id: 'folder:keep', label: kept?.asked ? 'Take off this iPhone' : 'Keep on this iPhone', glyph: kept?.asked ? 'close' : 'down' }] : []), ...(guest ? [] : [{ id: 'folder:copy', label: 'Make a copy', glyph: 'plus' }]), ...(edits ? [{ id: 'folder:bin', label: 'Move to the Bin', glyph: 'bin', kind: 'danger' as const }] : [])];
  return <>{chat.sheet}<KeptList at={at} say={say} query={{ kind: 'all', folder: folder.id }} folder={folder} title={folder.title} up={up} whose={whose} what="This folder" bin="/bin" into={may(folder.space) ? folder.space : false} more={more} does={does} notes={[...(why ? quietly('looks', why) : []), ...(where ? quietly('where', where) : [])]} none={{ title: 'This folder’s empty', text: edits ? 'Add something with the plus.' : 'Nothing’s been put in it yet.' }} /></>;
}
