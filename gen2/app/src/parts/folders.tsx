// Folders: which there are, making one, putting things in one, taking one somewhere with all that's in it, and copying one.
// What's inside what is worked out in ./tree.ts.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Field, Glyph, Row, Rows, Select, Sheet, Stack, Text, say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { call, did, failed, items, me, online, refresh, type Change } from '../data.ts';
import { go } from '../router.ts';
import { Trouble, useDoing } from './doing.tsx';
import { hrefOf, type Space } from './kinds.ts';
import { picturesIn, type Doc } from './note.ts';
import { staysWith } from './rights.ts';
import { NeedsConnection } from './state.tsx';
import { above, folderOf, isFolder, placesFor, startsSaid, under } from './tree.ts';
import { SpacePick, useSpaces } from './where.tsx';
import { count } from './words.ts';

/** Every folder this person can see, by name. `when`: looks again when it changes. */
export function useFolders(when?: unknown): Doc[] { const [all, set] = useState<Doc[]>([]); useEffect(() => { let on = true; void items.all(isFolder).then((x) => { if (on) set((x as Doc[]).sort((a, b) => a.title.localeCompare(b.title, 'en-GB'))); }); return () => { on = false; }; }, [when, me.value]); return all; }
/** What's straight in a folder, on this device. */
export const insideOf = (folder: string) => items.all((i) => folderOf(i) === folder);
/** Everything that goes where a folder does, however far down, each folder before what's in it. */
export const allIn = async (folder: Pick<Item, 'id' | 'space'>) => under(await items.all((i) => !!folderOf(i)), folder);
/** `folder`: what it's made in. */
export function FolderNew({ space = 'me', folder, onClose, onDone }: { space?: string; folder?: Doc; onClose: () => void; onDone: (id: string, space: string) => void }) {
  const [name, set] = useState(''), [at, setAt] = useState(folder?.space ?? space), [error, setError] = useState('');
  const make = () => { const title = name.trim(); if (!title) { setError('Give it a name.'); return; } const c = items.make({ type: 'document', title, space: at, data: { kind: 'folder', ...(folder ? { folder: folder.id } : {}) } }); did(folder ? `“${title}” is in “${folder.title}”` : `“${title}” is added`, c); onDone(c.id, at); };
  return <Sheet of="" title="New folder" onClose={onClose} footer={<Button kind="go" onClick={make}>Add</Button>}><Field label="What’s it called?" value={name} onInput={(v) => { set(v); setError(''); }} error={error || undefined} autoFocus onEnter={make} maxLength={200} />{!folder && <SpacePick value={at} onChange={setAt} />}</Sheet>;
}
/** Puts several changes back at once. */
export const undoAll = (all: Change[]) => () => { void (async () => { for (const c of [...all].reverse()) await items.undo(c); })(); };

/** Takes things to a space, a folder or both, and with them what's in them: everything in a folder, and the pictures in a note. Each folder goes before what's
 *  in it, so that wherever it stops nothing's in a folder that isn't there. What someone else added stays where they are, as does what's sealed. */
export async function take(of: Item[], to: { space?: string; folder?: string | null }, spaces: Space[]): Promise<{ all: Change[]; stays: string }> {
  const who = me.peek()?.account ?? '', every = await items.all((i) => i.type === 'document'), folders = every.filter(isFolder), ids = new Set(of.map((i) => i.id)), all: Change[] = [], met = new Set<string>(); let others = 0, sealed = 0;
  const going = (i: Item) => to.space !== undefined && to.space !== i.space, stay = (i: Item) => { if (!going(i)) return false; if (i.sealed && to.space !== 'me') { sealed++; return true; } if (staysWith(i, to.space!, spaces, who)) { others++; return true; } return false; };
  const put = (i: Item, top: boolean) => {
    if (met.has(i.id)) return; met.add(i.id); if (stay(i)) return; const from = folderOf(i) ?? null, into = !top ? from : to.folder !== undefined ? to.folder : going(i) ? null : from, moves = going(i);
    if (into !== from || moves) all.push(items.change(i.id, { ...(moves ? { space: to.space } : {}), ...(into !== from ? { data: { folder: into } } : {}) }, i)); if (!moves || i.type !== 'document') return;
    // (a folder that stays keeps what's in it, so this goes down only from those that went)
    if (isFolder(i)) for (const x of every) if (folderOf(x) === i.id && x.space === i.space) put(x, false);
    const inIt = new Set(picturesIn(i.data.body ?? '')); if (inIt.size) for (const x of every) if (inIt.has(x.id) && x.space === i.space) put(x, folderOf(x) !== i.data.folder);
  };
  // (one that's chosen along with the folder it's in goes in that)
  for (const i of of) if (!above(folders, folderOf(i)).some((f) => ids.has(f.id))) put(i, true);
  const said = (n: number, what: string) => `. ${count(n, 'thing')} ${what} ${n === 1 ? 'stays where it was' : 'stay where they were'}`; return { all, stays: `${others ? said(others, 'someone else added') : ''}${sealed ? `. ${count(sealed, 'sealed thing')} ${sealed === 1 ? 'stays' : 'stay'} yours alone` : ''}` };
}

const MANY = 8;
/** Puts things in a folder, folders among them, or takes them out of theirs. Something in a folder is seen by whoever sees the folder, so that's said first. */
export function FolderSheet({ of, onClose, onDone }: { of: Item[]; onClose: () => void; onDone?: () => void }) {
  const { may, nameOf, spaces } = useSpaces(), folders = useFolders(of.length), [making, make] = useState(false), [q, find] = useState(''), sealed = of.some((i) => i.sealed), own = of.filter((i): i is Doc => i.type === 'document'), who = me.peek()?.account ?? '', now = new Set(own.map((i) => i.data.folder ?? ''));
  const seen = placesFor(folders, own).filter((f) => may(f.space) && (!sealed || f.space === 'me') && !own.some((i) => staysWith(i, f.space, spaces, who))), words = q.trim().toLowerCase(), some = words ? seen.filter((f) => above(folders, f.id).some((x) => x.title.toLowerCase().includes(words))) : seen;
  const put = async (folder: string | null, space?: string, name?: string) => {
    onClose(); try { const { all, stays } = await take(own.filter((i) => (i.data.folder ?? null) !== folder), { folder, ...(space ? { space } : {}) }, spaces); say(`${folder ? `${own.length === 1 && !own[0]!.sealed ? `“${own[0]!.title || 'Untitled'}” is` : own.length === 1 ? 'It’s' : `${count(own.length, 'thing')} are`} in ${name}` : 'Out of the folder'}${stays}`, all.length ? undoAll(all) : undefined); } catch (e) { say(failed(e).message); } onDone?.();
  };
  const about = (f: Doc) => { const up = above(folders, f.data.folder).at(-1), shared = f.space !== 'me', moves = own.some((i) => i.space !== f.space); return [up && `In ${up.title}`, moves ? shared ? `Shared with ${nameOf(f.space)}, so they’ll see it too` : 'Yours alone, so nobody else will see it' : shared && nameOf(f.space)].filter(Boolean).join('. ') || undefined; };
  const starts = seen.some((f) => f.space !== 'me' && own.some((i) => i.space !== f.space)) ? startsSaid(own.filter((i) => i.space === 'me'), 'Whoever a folder’s shared with') : '';
  if (making) return <FolderNew space={own[0]?.space} onClose={() => make(false)} onDone={(id, space) => { void put(id, space, 'the new folder'); }} />;
  return <Sheet of="" title={`Move ${own.length === 1 ? own[0]!.sealed ? 'it' : `“${own[0]!.title || 'Untitled'}”` : count(own.length, 'thing')} to`} onClose={onClose}><Stack>
    {sealed && folders.some((f) => f.space !== 'me') && <Banner>Sealed things can only go in a folder that’s yours alone.</Banner>}{starts && <Text>{starts}</Text>}{!seen.length && <Text tone="mut">{folders.length && own.some(isFolder) ? 'There’s no other folder it can go in. Make one, and it goes straight in.' : 'There are no folders yet. Make one, and it goes straight in.'}</Text>}
    {seen.length > MANY && <Field label="Find a folder" type="search" value={q} onInput={find} />}{words && !some.length && <Text size={2} tone="mut" live>No folder has that in its name.</Text>}
    <Rows>{some.map((f) => { const here = now.size === 1 && now.has(f.id); return <Row key={f.id} lead={<Glyph name="folder" />} title={f.title} on={here} detail={about(f)} end={here ? 'It’s here' : undefined} onOpen={() => { void put(f.id, f.space, `“${f.title}”`); }} />; })}
      <Row lead={<Glyph name="plus" />} title="A new folder" onOpen={() => make(true)} />{[...now].some(Boolean) && <Row lead={<Glyph name="library" />} title="No folder" detail="Straight in the Library" onOpen={() => { void put(null); }} />}</Rows></Stack></Sheet>;
}

/** A copy of a file, or of a folder and everything in it: what it's called and where it goes. Someone who can only look has theirs in their own Library. */
export function CopySheet({ item, onClose, onDone }: { item: Doc; onClose: () => void; onDone?: (copy: Item) => void }) {
  const { may, ready } = useSpaces(), beside = item.space === 'me' || may(item.space), [name, rename] = useState(`Copy of ${item.title || 'Untitled'}`.slice(0, 200)), [at, setAt] = useState<string | null>(null), space = at ?? (beside ? item.space : 'me'), all = useFolders(), folders = all.filter((f) => f.space === space), [to, setTo] = useState<string | null>(null), folder = to ?? (space === item.space ? item.data.folder ?? '' : ''), { busy, error, run } = useDoing(), [shut, check] = useState(false), whole = isFolder(item);
  useEffect(() => { if (whole) void allIn(item).then((x) => check(x.some((i) => i.sealed))); }, [item.id]);
  const copy = async () => {
    const r = await run(() => call('file.copy', { params: { id: item.id }, body: { space, folder: folders.some((f) => f.id === folder) ? folder : null, name: name.trim() || undefined } })); if (!r.ok) return; const { item: made, count: n } = r.got; void items.fetch(); void refresh((_, s) => s === 'core'); onClose(); onDone?.(made);
    say(`“${made.title}”${n > 1 ? ` and ${n === 2 ? 'the one thing' : `the ${n - 1} things`} in it are` : ' is'} in ${folders.find((f) => f.id === folder)?.title ?? 'your Library'}`, () => go(hrefOf(made)), 'Open it');
  };
  return <Sheet of="" title={whole ? 'Copy the folder' : 'Make a copy'} onClose={onClose} footer={<Button kind="go" disabled={!!busy || !online.value || shut || !ready} onClick={() => { void copy(); }}>{busy ? 'Copying' : 'Copy'}</Button>}><Stack><Trouble of={error} />
    <Field label="What’s the copy called?" value={name} onInput={rename} maxLength={200} autoFocus onEnter={() => { if (!busy && online.value && !shut) void copy(); }} />
    <SpacePick value={space} onChange={(s) => { setAt(s); setTo(''); }} />{folders.length > 0 && <Select label="Folder" value={folders.some((f) => f.id === folder) ? folder : ''} onChange={setTo} options={[{ value: '', label: 'No folder' }, ...folders.map((f) => ({ value: f.id, label: above(all, f.id).map((x) => x.title).join(' / ') }))]} />}
    {shut ? <Text tone="bad">There’s a sealed note in this folder, which only your devices can open, so InFlite can’t copy it. Move it out first.</Text> : whole && <Text tone="mut">Everything in it is copied too.</Text>}<NeedsConnection>Making a copy needs a connection.</NeedsConnection></Stack></Sheet>;
}
