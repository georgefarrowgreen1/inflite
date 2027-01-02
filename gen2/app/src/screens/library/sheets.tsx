// What the Library asks: where files go, who can see several things at once, and what becomes of a folder.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, Field, FileButton, Line, Progress, Select, Sheet, Stack, Text, say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { did, failed, items, load, me, useRoute, type Change } from '../../data.ts';
import { allIn, take, undoAll, useFolders } from '../../parts/folders.tsx';
import type { Doc } from '../../parts/note.ts';
import { putUp, waitSaid } from '../../parts/uploads.ts';
import { removedSaid } from '../../parts/removed.ts';
import { staysWith } from '../../parts/rights.ts';
import { above, folderOf, isFolder, startsSaid, under, whyStays } from '../../parts/tree.ts';
import { SpacePick, useSpaces } from '../../parts/where.tsx';
import { count, listOf, sizeName } from '../../parts/words.ts';
import { go } from '../../router.ts';

const MAX = 5 * 1024 ** 3, ROUTE = /\.(gpx|fit|tcx)$/i, opened = (id: string) => go(`/fitness/routes/${encodeURIComponent(id)}`);
/** Bringing in a route, which comes with its map only when it's wanted. */
export function BringSheet(p: { files: File[]; onClose: () => void; onKept?: (id: string) => void }) {
  const [Part, set] = useState<ComponentType<typeof p> | null>(null), [error, fail] = useState(''), get = () => { fail(''); load(() => import('../fitness/routes/bring.tsx')).then((m) => set(() => m.BringRoute), (e: unknown) => fail(failed(e).message)); }; useEffect(get, []);
  return Part ? <Part {...p} /> : <Sheet of="" title="Bring in a file" onClose={p.onClose}>{error ? <Stack><Text tone="bad" live>{error}</Text><div><Button onClick={get}>Try again</Button></div></Stack> : <Progress label="Opening it" />}</Sheet>;
}
/** Which of them are routes, and what's said of each. One that can't be read is a file like any other. */
function useRoutes(all: File[]): ReadonlyMap<File, string> {
  const [found, set] = useState<ReadonlyMap<File, string>>(new Map());
  useEffect(() => { let on = true; const fresh = all.filter((f) => ROUTE.test(f.name) && f.size <= 5 * 1024 ** 2 && !found.has(f)); if (fresh.length) void load.quietly(() => import('../fitness/routes/bring.tsx')).then(async ({ lookIn }) => { const next = new Map(found); for (const f of fresh) { const { all: is } = await lookIn([f]); next.set(f, !is.length ? '' : is.length > 1 ? `“${f.name}” has ${is.length} routes in it.` : is[0]!.read.ridden ? `“${is[0]!.read.title}” is a ride you’ve done.` : `“${is[0]!.read.title}” is a route. Keep it as one?`); } if (on) set(next); }).catch(() => {}); return () => { on = false; }; }, [all]); return found;
}
/** Files, from the button, dropped or pasted: who sees them and which folder, then they're on their way. */
export function FilesSheet({ files, space: at = 'me', folder: into, onAdded, onClose }: { files: File[]; space?: string; folder?: Doc; /** they're on their way, or kept as something else */ onAdded?: () => void; onClose: () => void }) {
  const [all, set] = useState(files), [space, setSpace] = useState(into?.space ?? at), [folder, setFolder] = useState(into?.id ?? ''), routes = useRoutes(all), [one, look] = useState<File | null>(null), every = useFolders(), folders = every.filter((f) => f.space === space);
  // (what there's no room for is said here, before it's sent and refused)
  const room = useRoute('files.room', {}, { fresh: 60e3 }).data, left = room ? Math.max(0, room.limit - room.used) : Infinity, ok: File[] = [], big: File[] = [];
  // (each in turn, as they'd go up: three that would each fit by themselves may not together)
  let rest = left; for (const f of all) if (f.size <= Math.min(MAX, rest)) { ok.push(f); rest -= f.size; } else big.push(f);
  const start = () => { void putUp(ok, { space, ...(folder ? { folder } : {}) }); void waitSaid(ok).then((s) => say(s)); onAdded?.(); onClose(); };
  // (kept as a route, it isn't kept as a file as well)
  if (one) return <BringSheet files={[one]} onClose={() => look(null)} onKept={(id) => { const rest = all.filter((f) => f !== one); look(null); if (rest.length) set(rest); else { onAdded?.(); onClose(); opened(id); } }} />;
  return <Sheet of="" title="Add files" onClose={onClose} footer={<Button kind="go" disabled={!ok.length} onClick={start}>{ok.length > 1 ? `Add ${ok.length} files` : 'Add'}</Button>}><Stack>
    <div data-shape="d"><FileButton multiple wide onPick={(more) => set([...all, ...more])}>{all.length ? 'Choose more' : 'Choose files'}</FileButton></div>
    {ok.length > 0 ? <Text>{`${listOf(ok.slice(0, 3).map((f) => f.name))}${ok.length > 3 ? ` and ${count(ok.length - 3, 'more', 'more')}` : ''}, ${sizeName(ok.reduce((n, f) => n + f.size, 0))}`}</Text> : /* (there's nothing to drop from on a phone) */ !matchMedia('(pointer: coarse)').matches && <Text tone="mut">You can also drop files anywhere in the Library, or paste them.</Text>}
    {all.filter((f) => routes.get(f)).map((f, i) => <Line key={i} gap={2}><Text>{routes.get(f)!}</Text><Button onClick={() => look(f)}>{/^“.*” is a route\./.test(routes.get(f)!) ? 'Keep it as a route' : 'Look at it'}</Button></Line>)}
    {big.length > 0 && <Text tone="bad">{`${listOf(big.map((f) => f.name))} can’t go up${left >= MAX ? ': a file can be up to 5 GB' : `${ok.length && big.every((f) => f.size <= left) ? ' with the others' : ''}: there’s ${sizeName(left)} left for your files`}.`}</Text>}
    {!into && <SpacePick value={space} onChange={(s) => { setSpace(s); setFolder(''); }} />}{!into && folders.length > 0 && <Select label="Folder" value={folder} onChange={setFolder} options={[{ value: '', label: 'No folder' }, ...folders.map((f) => ({ value: f.id, label: above(every, f.id).map((x) => x.title).join(' / ') }))]} />}</Stack></Sheet>;
}
/** Moves things to a space, and what's in them: a folder's contents, a note's pictures. What someone else added stays where they are. */
export function ShareSheet({ of, onClose, onDone }: { of: Item[]; onClose: () => void; onDone?: () => void }) {
  const { nameOf, spaces } = useSpaces(), who = me.value?.account ?? '', stays = (i: Item, to: string) => !!staysWith(i, to, spaces, who), sealed = of.filter((i) => i.sealed), can = of.filter((i) => !i.sealed), [space, set] = useState<string>(can.length && can.every((i) => i.space === can[0]!.space) ? can[0]!.space : 'me'), asked = can.filter((i) => i.space !== space), moving = asked.filter((i) => !stays(i, space)), left = asked.filter((i) => stays(i, space)), one = of.length === 1 ? of[0]! : null, folders = can.filter(isFolder).length;
  const [inside, had] = useState<Item[]>([]); useEffect(() => { let on = true; void Promise.all(of.filter(isFolder).map(allIn)).then((all) => { if (on) had(all.flat()); }, () => {}); return () => { on = false; }; }, [of.map((i) => i.id).join()]);
  const deep = moving.some(isFolder) ? inside.filter((i) => !stays(i, space) && !moving.some((m) => m.id === i.id)) : [], note = startsSaid([...moving, ...deep]);
  async function move() {
    onClose(); try { const { all, stays } = await take(moving, { space }, spaces); say(`${space === 'me' ? 'Only yours now' : `Shared with ${nameOf(space)}`}${stays}`, all.length ? undoAll(all) : undefined); } catch (e) { say(failed(e).message); } onDone?.();
  }
  return <Sheet of="" title={one ? 'Who can see this?' : 'Who can see these?'} onClose={onClose} footer={<Button kind="go" disabled={!moving.length} onClick={() => { void move(); }}>{space === 'me' ? 'Keep to yourself' : 'Share'}</Button>}><Stack>
    {can.length > 0 && <div data-shape="p"><SpacePick value={space} onChange={set} label="Kept in" /></div>}{note && space !== 'me' && moving.length > 0 && <Text live>{note}</Text>}{folders > 0 && <Text>{folders === 1 ? 'What’s in the folder goes with it.' : 'What’s in the folders goes with them.'}</Text>}
    {left.length > 0 && <Text live>{left.length === 1 ? `${one ? '' : `“${left[0]!.title || 'Untitled'}”: `}${staysWith(left[0]!, space, spaces, who)!}` : `${count(left.length, 'thing')} here were added by others, so they stay where they are.`}</Text>}
    {sealed.length > 0 && <Text tone="mut">{can.length ? `${count(sealed.length, 'sealed thing')} ${sealed.length === 1 ? 'stays' : 'stay'} as ${sealed.length === 1 ? 'it is' : 'they are'}: only your devices can open ${sealed.length === 1 ? 'it' : 'them'}.` : 'Sealed things can’t be shared: only your own devices can open them. Unseal one first.'}</Text>}</Stack></Sheet>;
}
export function FolderName({ item, onClose }: { item: Doc; onClose: () => void }) {
  const [name, set] = useState(item.title), [error, setError] = useState(''), save = () => { const title = name.trim(); if (!title) { setError('Give it a name.'); return; } if (title !== item.title) did(`It’s called “${title}” now`, items.change(item.id, { title })); onClose(); };
  return <Sheet of="" title="Rename the folder" onClose={onClose} footer={<Button kind="go" onClick={save}>Save</Button>}><Field label="What’s it called?" value={name} onInput={(v) => { set(v); setError(''); }} error={error || undefined} maxLength={200} autoFocus onEnter={save} /></Sheet>;
}

/* ---- removing ---- */
/** What's chosen, as removing it would go: `tops` are those not in another that's chosen, and `inside` is what's in the folders and wasn't chosen itself, each folder before what's in it. */
export interface Going { tops: Item[]; inside: Item[]; /** why a folder can't go with everything in it, if one can't */ why: string | null }
export async function goingOf(of: Item[]): Promise<Going> {
  const every = await items.all((i) => i.type === 'document'), ids = new Set(of.map((i) => i.id)), folders = every.filter(isFolder), tops = of.filter((i) => !above(folders, folderOf(i)).some((f) => f.id !== i.id && ids.has(f.id))), deep = tops.filter(isFolder).map((f) => under(every, f));
  return { tops, inside: deep.flat().filter((i) => !ids.has(i.id)), why: deep.map(whyStays).find(Boolean) ?? null };
}
/** Removes them, and with a folder everything in it. Says so, with the way back. */
export function removeThese(of: Item[], { tops, inside }: Going): boolean {
  const gone: Change[] = []; let bad = ''; for (const i of tops) try { gone.push(items.remove(i.id, isFolder(i) ? { all: true } : undefined)); } catch (e) { bad = failed(e).message; }
  const n = of.length + inside.length, one = of.length === 1 ? of[0]! : null, name = one && (one.sealed ? 'The sealed note' : `“${one.title || 'Untitled'}”`);
  say(bad || removedSaid(!name ? count(n, 'thing') : inside.length ? `${name} and ${count(inside.length, 'thing')}` : name, n), gone.length ? undoAll(gone) : undefined); return !bad;
}
/** One of them by its id, from a line that was taken aside. */
export async function binThis(id: string): Promise<void> { const all = await items.all((i) => i.id === id); if (all.length) removeThese(all, await goingOf(all)); else say('It isn’t here any more.'); }
/** Removes only the folders. What was straight in one goes where that was, so that nothing's lost sight of. */
async function onlyFolders(of: Item[], { inside }: Going): Promise<void> {
  const ids = new Set(of.map((i) => i.id)), folders = await items.all(isFolder) as Doc[], all: Change[] = [], into = (i: Item) => above(folders, folderOf(i)).filter((f) => !ids.has(f.id) && f.space === i.space).at(-1)?.id ?? null;
  const loose = (await items.all((i) => ids.has(folderOf(i) ?? '') && !ids.has(i.id))); for (const i of loose) all.push(items.change(i.id, { data: { folder: into(i) } }, i));
  // (the deepest first: a folder goes by itself only once there's nothing in it)
  const deep = (i: Item) => above(folders, folderOf(i)).length; for (const i of [...of].sort((a, b) => deep(b) - deep(a))) all.push(items.remove(i.id));
  const one = of.length === 1 ? of[0]! : null, to = one && inside.length ? folders.find((f) => f.id === folderOf(one) && f.space === one.space)?.title ?? 'your Library' : ''; say(`${removedSaid(one ? `“${one.title || 'Untitled'}”` : count(of.length, 'thing'), of.length)}${to ? ` What was in it is in ${to}.` : ''}`, undoAll(all));
}
/** Asks what becomes of what's in a folder, when there's anything in it. */
export function FolderGo({ of, going, onClose, onDone }: { of: Item[]; going: Going; onClose: () => void; onDone: () => void }) {
  const [busy, set] = useState(false), one = of.length === 1 ? of[0]! : null, n = going.inside.length, up = useFolders().find((f) => f.id === (one && folderOf(one)) && f.space === one?.space);
  const only = async () => { set(true); try { await onlyFolders(of, going); onDone(); } catch (e) { say(failed(e).message); set(false); } };
  return <Sheet of="" title={one ? `Remove “${one.title || 'Untitled'}”?` : `Remove ${count(of.length, 'thing')}?`} onClose={onClose}><Stack>
    <Text>{`There ${n === 1 ? 'is one thing' : `are ${n} things`} in ${one ? 'it' : 'the folders'}${one ? '' : ' that you haven’t chosen'}.`}</Text>
    <Stack gap={2}><Button wide kind="bad" disabled={busy || !!going.why} onClick={() => { if (removeThese(of, going)) onDone(); else onClose(); }}>{one ? 'Remove the folder and everything in it' : 'Remove them and everything in the folders'}</Button>{going.why && <Text size={2} tone="mut">{going.why}</Text>}</Stack>
    <Stack gap={2}><Button wide disabled={busy} onClick={() => { void only(); }}>{one ? 'Remove only the folder' : 'Only what I chose'}</Button><Text size={2} tone="mut">{one ? up ? `What’s in it goes in “${up.title}”, where the folder is.` : 'What’s in it stays in your Library.' : 'What’s in the folders stays in your Library.'}</Text></Stack></Stack></Sheet>;
}
