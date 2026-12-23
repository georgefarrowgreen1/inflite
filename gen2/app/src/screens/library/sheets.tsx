// What the Library asks: where files go, who can see several things at once, and what becomes of a folder.
import { useState } from 'preact/hooks';
import { Button, Field, FileButton, Select, Sheet, Stack, Text, say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { did, failed, items, me, online, useRoute, type Change } from '../../data.ts';
import { insideOf, undoAll, useFolders } from '../../parts/folders.tsx';
import { picturesIn, type Doc } from '../../parts/note.ts';
import { putUp } from '../../parts/uploads.ts';
import { removedSaid } from '../../parts/removed.ts';
import { staysWith } from '../../parts/rights.ts';
import { SpacePick, useSpaces } from '../../parts/where.tsx';
import { count, listOf, sizeName } from '../../parts/words.ts';
import { go } from '../../router.ts';

const MAX = 5 * 1024 ** 3;
/** Files, from the button, dropped or pasted: who sees them and which folder, then they're on their way. */
export function FilesSheet({ files, space: at = 'me', folder: into, onClose }: { files: File[]; space?: string; folder?: Doc; onClose: () => void }) {
  const [all, set] = useState(files), [space, setSpace] = useState(into?.space ?? at), [folder, setFolder] = useState(into?.id ?? ''), folders = useFolders().filter((f) => f.space === space);
  // (what there's no room for is said here, before it's sent and refused)
  const room = useRoute('files.room', {}, { fresh: 60e3 }).data, left = room ? Math.max(0, room.limit - room.used) : Infinity, ok: File[] = [], big: File[] = [];
  // (each in turn, as they'd go up: three that would each fit by themselves may not together)
  let rest = left; for (const f of all) if (f.size <= Math.min(MAX, rest)) { ok.push(f); rest -= f.size; } else big.push(f);
  const start = () => { void putUp(ok, { space, ...(folder ? { folder } : {}) }); say(online.value ? `${ok.length === 1 ? `“${ok[0]!.name}” is` : `${count(ok.length, 'file')} are`} on ${ok.length === 1 ? 'its' : 'their'} way up` : `${ok.length === 1 ? 'It goes' : 'They go'} up once you’re connected. Keep InFlite open until then.`); onClose(); };
  return <Sheet title="Add files" onClose={onClose} footer={<Button kind="go" disabled={!ok.length} onClick={start}>{ok.length > 1 ? `Add ${ok.length} files` : 'Add'}</Button>}><Stack>
    <FileButton multiple wide onPick={(more) => set([...all, ...more])}>{all.length ? 'Choose more' : 'Choose files'}</FileButton>
    {ok.length > 0 ? <Text>{`${listOf(ok.slice(0, 3).map((f) => f.name))}${ok.length > 3 ? ` and ${count(ok.length - 3, 'more', 'more')}` : ''}, ${sizeName(ok.reduce((n, f) => n + f.size, 0))}`}</Text> : <Text tone="mut">You can also drop files anywhere in the Library, or paste them.</Text>}
    {big.length > 0 && <Text tone="bad">{`${listOf(big.map((f) => f.name))} can’t go up${left >= MAX ? ': a file can be up to 5 GB' : `${ok.length && big.every((f) => f.size <= left) ? ' with the others' : ''}: there’s ${sizeName(left)} left for your files`}.`}</Text>}
    {!into && <SpacePick value={space} onChange={(s) => { setSpace(s); setFolder(''); }} />}{!into && folders.length > 0 && <Select label="Folder" value={folder} onChange={setFolder} options={[{ value: '', label: 'No folder' }, ...folders.map((f) => ({ value: f.id, label: f.title }))]} />}</Stack></Sheet>;
}
/** Moves things to a space, and what's in them: a folder's contents, a note's pictures. What someone else added stays where they are. */
export function ShareSheet({ of, onClose, onDone }: { of: Item[]; onClose: () => void; onDone?: () => void }) {
  const { nameOf, spaces } = useSpaces(), who = me.value?.account ?? '', stays = (i: Item, to: string) => !!staysWith(i, to, spaces, who), sealed = of.filter((i) => i.sealed), can = of.filter((i) => !i.sealed), [space, set] = useState<string>(can.length && can.every((i) => i.space === can[0]!.space) ? can[0]!.space : 'me'), asked = can.filter((i) => i.space !== space), moving = asked.filter((i) => !stays(i, space)), left = asked.filter((i) => stays(i, space)), one = of.length === 1 ? of[0]! : null;
  async function move() {
    try {
      let others = 0; const all: Change[] = [], put = (i: Item) => { if (i.space !== space && stays(i, space)) { others++; return; } all.push(items.change(i.id, { space, ...(i.type === 'document' && i.data.folder && !moving.some((m) => m.id === (i.data as { folder?: string }).folder) ? { data: { folder: null } } : {}) }, i)); };
      for (const i of moving) { put(i); if (i.type !== 'document') continue; if (i.data.kind === 'folder') for (const x of await insideOf(i.id)) { if (!x.sealed || space === 'me') put(x); } const inIt = new Set(picturesIn(i.data.body ?? '')); if (inIt.size) for (const x of await items.all((x) => inIt.has(x.id) && x.space === i.space)) if (stays(x, space)) others++; else all.push(items.change(x.id, { space }, x)); }
      say(`${space === 'me' ? 'Only yours now' : `Shared with ${nameOf(space)}`}${others ? `. ${count(others, 'thing')} someone else added ${others === 1 ? 'stays' : 'stay'} where ${others === 1 ? 'it was' : 'they were'}` : ''}`, undoAll(all));
    } catch (e) { say(failed(e).message); } onClose(); onDone?.();
  }
  return <Sheet title={one ? 'Who can see this?' : 'Who can see these?'} onClose={onClose} footer={<Button kind="go" disabled={!moving.length} onClick={() => { void move(); }}>{space === 'me' ? 'Keep to yourself' : 'Share'}</Button>}><Stack>
    {can.length > 0 && <SpacePick value={space} onChange={set} label="Kept in" />}{one?.type === 'document' && one.data.kind === 'folder' && <Text>What’s in the folder goes with it.</Text>}
    {left.length > 0 && <Text live>{left.length === 1 ? `${one ? '' : `“${left[0]!.title || 'Untitled'}”: `}${staysWith(left[0]!, space, spaces, who)!}` : `${count(left.length, 'thing')} here were added by others, so they stay where they are.`}</Text>}
    {sealed.length > 0 && <Text tone="mut">{can.length ? `${count(sealed.length, 'sealed thing')} ${sealed.length === 1 ? 'stays' : 'stay'} as ${sealed.length === 1 ? 'it is' : 'they are'}: only your devices can open ${sealed.length === 1 ? 'it' : 'them'}.` : 'Sealed things can’t be shared: only your own devices can open them. Unseal one first.'}</Text>}</Stack></Sheet>;
}
export function FolderName({ item, onClose }: { item: Doc; onClose: () => void }) {
  const [name, set] = useState(item.title), [error, setError] = useState(''), save = () => { const title = name.trim(); if (!title) { setError('Give it a name.'); return; } if (title !== item.title) did(`It’s called “${title}” now`, items.change(item.id, { title })); onClose(); };
  return <Sheet title="Rename the folder" onClose={onClose} footer={<Button kind="go" onClick={save}>Save</Button>}><Field label="What’s it called?" value={name} onInput={(v) => { set(v); setError(''); }} error={error || undefined} maxLength={200} autoFocus onEnter={save} /></Sheet>;
}
/** A folder goes, and what was in it stays, in the Library. */
export function FolderGo({ item, onClose }: { item: Doc; onClose: () => void }) {
  const [busy, set] = useState(false); async function remove() {
    set(true); try { const all: Change[] = (await insideOf(item.id)).map((i) => items.change(i.id, { data: { folder: null } }, i)); all.push(items.remove(item.id)); say(removedSaid(`“${item.title}”`), undoAll(all)); onClose(); go('/library', { replace: true }); } catch (e) { say(failed(e).message); set(false); }
  }
  return <Sheet title={`Remove “${item.title}”?`} onClose={onClose} footer={<Button kind="bad" disabled={busy} onClick={() => { void remove(); }}>Remove the folder</Button>}><Text>Only the folder goes. What’s in it stays in your Library.</Text></Sheet>;
}
