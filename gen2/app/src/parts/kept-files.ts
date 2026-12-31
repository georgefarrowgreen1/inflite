// A file's own bytes: from this device when they're kept here, and from InFlite when they aren't. Whatever shows a file, or sends
// one on, asks here, so that it needn't know which. What's kept and why is worked out in files-here.ts.
import { computed, effect } from '@preact/signals';
import { say } from '@inflite/ui';
import { CallFailed, addressOf, call, changes, failed, filed, items, lasting, lock, me, online, same, shut, stirred } from '../data.ts';
import { cameIn, files, marks } from './files-db.ts';
import { lockable } from './left-files-look.ts';
import { NO_KEEPING, filesHere, type Doc, type Here, type HereNote } from './files-here.ts';

export type FileItem = Doc; export type { Here };
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('inflite2-kept') : null, connection = () => (navigator as { connection?: { saveData?: boolean } }).connection;
/** The bytes, whole. (They're still arriving after it's answered, so they can be lost on the way) */
const fetched = async (id: string, signal?: AbortSignal): Promise<Blob> => { const r = await call('file.get', { params: { id }, signal }); return r.blob().catch((e: unknown) => { throw signal?.aborted ? e : new CallFailed('offline'); }); };
/** What's kept here hasn't been gone through since there was last something to go by. */
let left = true;
const here = filesHere({
  // (nothing's opened, or made, until something's been kept)
  db: { ...files, all: (s, who) => filed.has('kept') ? files.all(s, who) : Promise.resolve([]) }, account: () => me.peek()?.account ?? '', same, now: Date.now, online, lock, say, bytes: fetched,
  // (none are read while what's kept is shut, screens/connect.tsx, which isn't to say there are none: that would take their files off this device)
  all: async () => { const no = shut(), all = await items.all((i) => i.type === 'document' && (i.data.kind === 'file' || i.data.kind === 'folder')).catch(() => null); if (!no && !shut()) return all as Doc[] | null; left = true; return null; }, leaving: () => new Set([...changes.peek()].flatMap(([id, c]) => c.item ? [] : [id])),
  address: (id) => addressOf('file.get', { params: { id } }), saving: () => !!connection()?.saveData, persist: () => { void navigator.storage?.persist?.().catch(() => false); }, marked: () => filed.set('kept', true),
  url: (b) => URL.createObjectURL(b), unurl: (u) => URL.revokeObjectURL(u), later: (go, ms) => { setTimeout(go, ms); }, tabs: { post: (n: HereNote) => channel?.postMessage(n), hear: (f) => channel?.addEventListener('message', (e: MessageEvent<HereNote>) => f(e.data)) },
});

/** Where a file is shown from. Read it while drawing: the screen is drawn again when it changes. Undefined while this device is still looking. `card`: as one of many, which doesn't count as opening it. */
export const srcOf = (item: FileItem, how?: { card?: boolean }): string | undefined => here.src(item, how);
/** The file itself, just as if it had been chosen on this device. */
export async function bytesOf(item: FileItem, signal?: AbortSignal): Promise<File> {
  if (!item.data.file) throw new CallFailed('cannot', 'This one is kept somewhere else, so only its page can be opened here.');
  const as = (b: Blob) => new File([b], item.title || 'File', { type: item.data.mime || b.type }), had = await here.bytes(item); if (had) return as(had);
  try { const got = await fetched(item.id, signal); void here.wasOpened(item, got); return as(got); }
  catch (e) { if (!signal?.aborted && failed(e).code === 'offline') throw new CallFailed('offline', 'That file isn’t on this device, so it needs a connection.'); throw e; }
}
/** Whether a file or a folder is on this device, on its way, or waiting for room. Read it while drawing. Undefined: it isn't, and nobody's asked for it. */
export const hereOf = (id: string): Here | undefined => here.hereOf(id);
/** The ids of the files that are here, for a list of them. */
export const keptHere = here.there;
/** Keeps a file here, or everything in a folder with what's added to it later; and takes it off again. Each says what it did. */
export const { keep, takeOff, takeAllOff } = here;
/** False where a browser won't keep files, and why that is to be said: `NO_KEEPING`. */
export const canKeep = computed(() => lasting && here.able.value); export { NO_KEEPING };
/** What's on this device, for Storage. Read it while drawing; undefined while this device is still looking. */
export const onDevice = () => here.ready.value ? here.sum() : undefined;

let who = '';
effect(() => { const now = me.value?.account ?? ''; if (now === who) return; who = now; here.forget(); if (!now) return; files.open(); void (filed.has('kept') || filed.has('going') ? cameIn(files, now, Date.now(), lockable).then(() => marks(files, filed)) : Promise.resolve()).catch(() => {}).then(() => { if (who === now) void here.begin(); }); });
let soon: ReturnType<typeof setTimeout> | undefined; effect(() => { void stirred.value; clearTimeout(soon); soon = setTimeout(() => { void here.right(); }, 800); });
effect(() => { void me.value; if (!online.value) left = true; else if (left && !shut()) { left = false; void here.again(); } });
