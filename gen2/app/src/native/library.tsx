// Library, for the app to draw: everything that's kept, newest first, as ../screens/library.tsx has it, and the same done with it. A folder, choosing several and
// what's in a sealed note are the web's own.
import { useEffect } from 'preact/hooks';
import { Button, Sheet, Stack, Text, say as pass } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { items, me, online, useRoute } from '../data.ts';
import { AddSheet } from '../parts/add.tsx';
import type { AddKind } from '../parts/draft.ts';
import { FolderNew } from '../parts/folders.tsx';
import { useInDrive } from '../parts/in-drive.ts';
import { keptHere } from '../parts/kept-files.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNow } from '../parts/now.ts';
import { pin } from '../parts/pins.ts';
import { gistOf } from '../parts/note.ts';
import { key, useOpened } from '../parts/sealed.ts';
import { uploads } from '../parts/uploads.ts';
import { useUnlock } from '../parts/locked.tsx';
import { useSpaces } from '../parts/where.tsx';
import { useKept } from '../parts/you.tsx';
import { go } from '../router.ts';
import { NONE, SECTIONS, roomSaid, stoppedOf } from '../screens/library.tsx';
import { BringSheet, FilesSheet, FolderGo, goingOf, removeThese } from '../screens/library/sheets.tsx';
import { addDoes } from './add-menu.tsx';
import { older } from './bits.ts';
import { asksMore, deep14, glassy, rooms10, shelf13, whole as grown } from './here.ts';
import { useInside } from './library-cards.tsx';
import { useTiles } from './library-tiles.tsx';
import { KeptKind } from './library-list.tsx';
import { CARDS, libraryPaper, sayFirst, type Kept } from './library-paper.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { useRooms } from './rooms.tsx';
import { useShelf } from './shelf.tsx';
import { chooseHere, sheet, tried, useOnItsWay, usePages, usePaper, useStrip, useShellSaid } from './wires.tsx';

type Got = AnswerOf<'library.get'>;
/** Into the Bin, with the way back; a folder with things in it asks what becomes of them. */
const remove = (id: string) => tried(async () => {
  const all = await items.all((i) => i.id === id); if (!all.length) return pass('It isn’t on this device yet. Open it first, then remove it.'); const going = await goingOf(all);
  if (going.inside.length) sheet((shut) => <FolderGo of={all} going={going} onClose={shut} onDone={shut} />); else removeThese(all, going);
});
/** What opens their sealed notes on this device: it's asked for as this opens, and what came of it is said here (../parts/locked.tsx). */
function Opening({ shut }: { shut: () => void }) {
  const lock = useUnlock(() => { pass('Your sealed notes are open here'); shut(); }); useEffect(() => { lock.open(); }, []);
  return <><Sheet title="Your sealed notes" onClose={shut} footer={<Button kind="go" disabled={lock.busy} onClick={lock.open}>Open them</Button>}><Stack><Text live>{lock.busy ? 'Checking it’s you' : 'Confirm it’s you once on this device, and they’ll open by themselves after that.'}</Text>{lock.trouble}</Stack></Sheet>{lock.sheet}</>;
}
/** An app with room for it begins with what's in each sort of thing, a page to each in one that has them side by side; each of those, and everything, is the list below. */
const Library: Maker = (p) => rooms10() && !p.query.kind && !p.query.space && (deep14() || !asksMore(p.query, ['folder'])) && me.value ? shelf13() ? <Pages7 {...p} /> : <Rooms {...p} /> : deep14() && me.value ? <Long {...p} /> : <Shelf {...p} />;
/** What both have to say first, and what's done about it. */
function useFirst(at: string) {
  const clock = useNow(), shell = useShellSaid(at), guest = me.value?.role === 'guest', first = useRoute('library.get', { query: { kind: 'all', space: undefined } }), room = useRoute('files.room', me.value && !guest ? {} : null, { fresh: 60e3 }).data, moves = useRoute('moves.list', {}, { fresh: 60e3 }).data, [shut, put] = useKept<string>('moves.shut'), stuck = guest ? undefined : stoppedOf(moves), what = stuck && `${stuck.id} ${stuck.parts.map((p) => p.note).join(' ')}`, coming = useOnItsWay('files', !guest);
  return { notes: [...shell, ...older(first, online.value, clock)], now: sayFirst({ room: room && room.used >= .9 * room.limit ? { text: roomSaid(room), bin: room.bin > 0 } : null, stopped: stuck && shut !== undefined && shut !== what ? stoppedSaid(stuck.id) : null, coming: stuck ? null : coming, uploads: upSaid(), online: online.value }), adds: { ...addAll(), ...upDoes(), again: () => first.refresh(), sealed: () => sheet((shut) => <Opening shut={shut} />), 'stopped:shut': () => put(what!) } as Does };
}
function Rooms({ at, say }: MakerProps) { const o = useFirst(at), x = useRooms(true, [...o.notes, ...o.now], o.adds); usePaper(say, x.paper, x.does, x.kept); return <>{x.draws}</>; }
/** The same as seven pages side by side, for an app at 13: what's over all of them is only ever about the connection and what's waiting, and the rest is on All and Files. */
function Pages7({ at, say, shows }: MakerProps) { const o = useFirst(at), x = useShelf({ shows, notes: o.notes, now: o.now, adds: o.adds }); usePaper(say, x.paper, x.does, x.kept); return <>{x.draws}</>; }
/** One of the long lists, for an app with the rebuilt pages. What's said of files is said where there are files. */
function Long(p: MakerProps) { const o = useFirst(p.at), files = !p.query.kind || p.query.kind === 'all' || p.query.kind === 'file'; return <KeptKind {...p} notes={files && !p.query.space ? o.now : []} does={o.adds} />; }
const stoppedSaid = (id: string) => `${id === 'files' ? 'Some of your files' : 'Your photo'} couldn’t be brought from the older InFlite.`;
const upSaid = () => uploads.value.map((u) => { const up = `${Math.round(u.done * 100)}% up`; return { id: u.id, name: u.name, again: !!u.again, said: u.error ? u.error.message : u.paused ? `Waiting for your connection${u.done ? `, ${up}` : ''}` : u.done >= 1 ? 'Nearly there' : !u.done ? 'Waiting its turn' : up }; });
const upDoes = (): Does => { const does: Does = {}; for (const u of uploads.value) { does[`up:stop:${u.id}`] = () => u.stop(); if (u.again) does[`up:again:${u.id}`] = () => u.again!(); } return does; };
/** Everything that can be added, each with its own sheet. */
function addAll(into?: string): Does {
  const add = (k: AddKind) => sheet((off) => <AddSheet kind={k} over={into ? { space: into } : undefined} onClose={off} />);
  return { ...addDoes({ space: into }), 'add:note': () => add('note'), 'add:list': () => add('list'), 'add:trip': () => add('trip'), 'add:files': () => { const ask = (files: File[]) => sheet((off) => <FilesSheet files={files} space={into} onClose={off} />); if (!chooseHere(ask)) ask([]); }, 'add:route': () => sheet((off) => <BringSheet files={[]} onClose={off} />), 'add:folder': () => sheet((off) => <FolderNew space={into} onClose={off} onDone={(id) => { off(); go(`/library/folder/${id}`); }} />) };
}
const Shelf: Maker = ({ at, query, say }) => {
  const [kind, title, about] = SECTIONS.find(([k]) => k === query.kind) ?? SECTIONS[0]!, { spaces, ready, may, nameOf } = useSpaces(), wants = query.space, space = wants && (wants === 'me' || spaces.some((s) => s.id === wants)) ? wants : undefined, ask = { kind, space }, inner = rooms10(), clock = useNow(), shell = useShellSaid(at), guest = me.value?.role === 'guest', mail = useMayMail(), files = kind === 'all' || kind === 'file';
  const first = useRoute('library.get', { query: ask }), room = useRoute('files.room', me.value && !guest ? {} : null, { fresh: 60e3 }).data, moves = useRoute('moves.list', {}, { fresh: 60e3 }).data, [shut, put] = useKept<string>('moves.shut'), stuck = guest || !files ? undefined : stoppedOf(moves), what = stuck && `${stuck.id} ${stuck.parts.map((p) => p.note).join(' ')}`, coming = useOnItsWay('files', !guest && files && !space), there = useInDrive();
  const rest = usePages<Got>(first.data?.next, (x) => x.next, (cursor) => useRoute('library.get', { query: { ...ask, cursor } }), `${kind} ${space ?? ''} ${first.data?.next ?? ''}`), all: Kept[] = [...first.data?.items ?? [], ...rest.pages.flatMap((p) => p.items)], words = useOpened(first.data, [...first.data?.pinned ?? [], ...all].some((x) => x.sealed)), opened = new Map([...words].map(([id, w]) => [id, { title: w.title, gist: gistOf(w) }]));
  const to = (k: string, s?: string) => { const q = new URLSearchParams({ ...(k === 'all' && !inner ? {} : { kind: k }), ...(s ? { space: s } : {}) }).toString(); go(`${at}${q ? `?${q}` : ''}`, { replace: true }); }, shared = spaces.filter((s) => s.kind !== 'private'), into = space && may(space) ? space : undefined;
  const glass = glassy(), whole = kind === 'all' && !inner, tiles = useTiles(glass && whole, mail, grown()), looks = useInside(glass && whole ? all.slice(0, CARDS) : []);
  const does: Does = {
    ...addAll(into), ...upDoes(),
    kind: (v) => v && v !== kind && to(v, space), space: (v) => v && to(kind, v === 'all' ? undefined : v), more: rest.on, again: () => first.refresh(), sealed: () => sheet((shut) => <Opening shut={shut} />), 'stopped:shut': () => put(what!),
  };
  for (const x of [...first.data?.pinned ?? [], ...all]) { const name = x.sealed ? 'The sealed note' : `“${x.title || 'Untitled'}”`; does[`pin:${x.id}`] = () => pin(x.id, true, name); does[`unpin:${x.id}`] = () => pin(x.id, false, name); does[`bin:${x.id}`] = () => remove(x.id); }
  // (never opened here before: what's on this device is what the web's page can say)
  const known = !asksMore(Object.fromEntries(Object.entries(query).filter(([k]) => k !== 'kind' && k !== 'space')), ['folder']) && (!query.kind || query.kind === kind) && (!wants || !ready || space === wants), lost = !!first.error && !first.waiting && !first.data;
  useStrip(say, 'wood', !known || lost || !me.value ? null : !first.data || wants && !ready ? undefined : libraryPaper({
    at, opens: grown(), title: inner && kind === 'all' ? 'Everything' : title, about, kind, kinds: SECTIONS.map(([id, label]) => ({ id, label: id === 'all' ? 'Everything' : label })), whose: shared.length ? [{ id: 'all', label: 'Everything' }, { id: 'me', label: 'Only yours' }, ...shared.map((s) => ({ id: s.id, label: s.name }))] : [], space: space ?? 'all', label: space ? space === 'me' ? 'Only yours' : nameOf(space) : 'Recent',
    pinned: first.data.pinned, items: all, next: rest.more, busy: rest.busy, stuck: rest.error, none: [NONE[kind][0], NONE[kind][1]], narrowed: !!space, here: keptHere.value, there: new Set(there.keys()), may, opened, locked: key.value !== 'open', glassy: glass, flow: grown(), tiles, inside: looks.inside,
    apps: kind !== 'all' || inner ? [] : [{ id: 'weather', name: 'Weather' }, { id: 'fitness', name: 'Fitness' }, { id: 'money', name: 'Money' }, ...(mail ? [{ id: 'mail', name: 'Mail' }] : [])], room: room && files && room.used >= .9 * room.limit ? { text: roomSaid(room), bin: room.bin > 0 } : null,
    stopped: stuck && shut !== undefined && shut !== what ? stoppedSaid(stuck.id) : null, coming: stuck ? null : coming, online: online.value, guest, notes: [...shell, ...older(first, online.value, clock)],
    uploads: upSaid(), ...(inner ? { up: { href: '/library', label: 'Library' } } : {}),
  }), does);
  return <>{rest.draws}{looks.draws}</>;
};
export default Library;
