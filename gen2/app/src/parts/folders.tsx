// Folders: which there are, making one, and putting things in one.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Field, Glyph, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { did, failed, items, me, type Change } from '../data.ts';
import type { Doc } from './note.ts';
import { staysWith } from './rights.ts';
import { SpacePick, useSpaces } from './where.tsx';
import { count } from './words.ts';

const isFolder = (i: Item): i is Doc => i.type === 'document' && i.data.kind === 'folder';
/** Every folder this person can see, by name. `when`: looks again when it changes. */
export function useFolders(when?: unknown): Doc[] { const [all, set] = useState<Doc[]>([]); useEffect(() => { let on = true; void items.all(isFolder).then((x) => { if (on) set((x as Doc[]).sort((a, b) => a.title.localeCompare(b.title, 'en-GB'))); }); return () => { on = false; }; }, [when, me.value]); return all; }
/** What's in a folder, on this device. */
export const insideOf = (folder: string) => items.all((i) => i.type === 'document' && i.data.folder === folder);
export function FolderNew({ space = 'me', onClose, onDone }: { space?: string; onClose: () => void; onDone: (id: string, space: string) => void }) {
  const [name, set] = useState(''), [at, setAt] = useState(space), [error, setError] = useState('');
  const make = () => { const title = name.trim(); if (!title) { setError('Give it a name.'); return; } const c = items.make({ type: 'document', title, space: at, data: { kind: 'folder' } }); did(`“${title}” is added`, c); onDone(c.id, at); };
  return <Sheet title="New folder" onClose={onClose} footer={<Button kind="go" onClick={make}>Add</Button>}><Field label="What’s it called?" value={name} onInput={(v) => { set(v); setError(''); }} error={error || undefined} autoFocus onEnter={make} maxLength={200} /><SpacePick value={at} onChange={setAt} /></Sheet>;
}
/** Puts several changes back at once. */
export const undoAll = (all: Change[]) => () => { void (async () => { for (const c of [...all].reverse()) await items.undo(c); })(); };
/** Puts things in a folder, or takes them out of theirs. Something in a folder is seen by whoever sees the folder, so that's said first. */
export function FolderSheet({ of, onClose, onDone }: { of: Item[]; onClose: () => void; onDone?: () => void }) {
  const { may, nameOf, spaces } = useSpaces(), folders = useFolders(of.length), [making, make] = useState(false), sealed = of.some((i) => i.sealed), own = of.filter((i): i is Doc => i.type === 'document' && i.data.kind !== 'folder'), now = new Set(own.map((i) => i.data.folder ?? '')), seen = folders.filter((f) => may(f.space) && (!sealed || f.space === 'me') && !own.some((i) => staysWith(i, f.space, spaces, me.peek()?.account ?? '')));
  const put = (folder: string | null, space?: string, name?: string) => {
    try { const all = own.filter((i) => (i.data.folder ?? null) !== folder).map((i) => items.change(i.id, { data: { folder }, ...(space && space !== i.space ? { space } : {}) }, i)); say(folder ? `${own.length === 1 && !own[0]!.sealed ? `“${own[0]!.title || 'Untitled'}” is` : own.length === 1 ? 'It’s' : `${count(own.length, 'thing')} are`} in ${name}` : 'Out of the folder', undoAll(all)); } catch (e) { say(failed(e).message); }
    onClose(); onDone?.();
  };
  if (making) return <FolderNew space={own[0]?.space} onClose={() => make(false)} onDone={(id, space) => put(id, space, 'the new folder')} />;
  return <Sheet title="Which folder?" onClose={onClose}><Stack>
    {sealed && folders.some((f) => f.space !== 'me') && <Banner>Sealed things can only go in a folder that’s yours alone.</Banner>}{!seen.length && <Text tone="mut">There are no folders yet. Make one, and it goes straight in.</Text>}
    <Rows>{seen.map((f) => <Row key={f.id} lead={<Glyph name="folder" />} title={f.title} on={now.size === 1 && now.has(f.id)} detail={own.some((i) => i.space !== f.space) ? f.space === 'me' ? 'Yours alone, so nobody else will see it' : `Shared with ${nameOf(f.space)}, so they’ll see it too` : f.space === 'me' ? undefined : nameOf(f.space)} end={now.size === 1 && now.has(f.id) ? 'It’s here' : undefined} onOpen={() => put(f.id, f.space, `“${f.title}”`)} />)}
      <Row lead={<Glyph name="plus" />} title="A new folder" onOpen={() => make(true)} />{[...now].some(Boolean) && <Row lead={<Glyph name="close" />} title="No folder" detail="Straight in the Library" onOpen={() => put(null)} />}</Rows></Stack></Sheet>;
}
