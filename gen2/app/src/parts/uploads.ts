// Files on their way to the Library. There's one list of them for the whole app, so leaving a screen neither stops them nor
// hides how they're getting on. Two go at a time; each waits out a lost connection and carries on from the part it was at.
// Nearly all are written down first (files-going.ts), so closing InFlite doesn't stop them either. One too big for that, or in a
// browser that keeps nothing, is only in this page's memory: then closing the page would stop it, and the browser asks first.
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { countUploads, failed, filed, lasting, load, lock, me, online, same, writing } from '../data.ts';
import { upload } from './upload.ts';
import { cameIn, files as disk } from './files-db.ts';
import { lockable, lockedHere, tidy } from './left-files-look.ts';
import { filesGoing, type GoNote, type To } from './files-going.ts';
import { go } from '../router.ts';
import { nowHere } from './now.ts';
import type { Putting } from './pick.tsx';
import { count, dateName, dayAt } from './words.ts';

/** The biggest that's written down. */
const MOST = 200 * 1024 ** 2;
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('inflite2-going') : null;
/** `replaces`: the file it takes the place of. */
export type Up = Putting & { replaces?: string };
const held = signal<Up[]>([]), queue: (() => Promise<void>)[] = [], hush = new Set<string>(), ids = new Map<string, number>(); let n = 0, sending = 0, landed: { all: number; last: string } = { all: 0, last: '' };
const going = filesGoing({
  db: disk, account: () => me.peek()?.account ?? '', day: (at) => { const { zone, today } = nowHere(); return dateName(dayAt(zone, at), today); }, same, now: Date.now, lock, upload, say, marked: () => filed.set('going', true),
  tabs: { post: (m: GoNote) => channel?.postMessage(m), hear: (f) => channel?.addEventListener('message', (e: MessageEvent<GoNote>) => f(e.data)) },
  // (one that took another's place while the page that asked has gone is said here, by the name it has: it isn't one more)
  landed: (id, name, item, over) => { if (hush.delete(id)) return; if (over === item.id) { say(`The new “${item.title}” is in place. The old one is under Earlier versions.`); return; } landed = { all: landed.all + 1, last: name }; setTimeout(told, 0); },
});
const numberOf = (id: string) => { let x = ids.get(id); if (!x) ids.set(id, x = ++n); return x; };
/** Everything on its way up, whichever tab it was added in, and before InFlite was last closed too. */
export const uploads: ReadonlySignal<Up[]> = computed(() => [...going.list.value.map((s): Up => ({ id: numberOf(s.id), name: s.name, replaces: s.replaces, done: s.done, paused: s.paused, error: s.error && failed(s.error), again: s.error && !s.lost ? (() => going.again(s.id)) : undefined, stop: () => { void going.stop(s.id); } })), ...held.value]);
const busy = () => uploads.peek().some((u) => !u.error);
/** Once the last of them is in, they're said together. */
function told() { if (!landed.all || busy()) return; const { all, last } = landed; landed = { all: 0, last: '' }; say(all === 1 ? `“${last}” is in your Library` : `${count(all, 'file')} are in your Library`); }

/* ---- in this page's memory ---- */
const patch = (id: number, p: Partial<Up>) => { held.value = held.peek().map((u) => u.id === id ? { ...u, ...p } : u); }, drop = (id: number) => { held.value = held.peek().filter((u) => u.id !== id); };
function next() { while (sending < 2 && queue.length) { sending++; void queue.shift()!().finally(() => { sending--; next(); }); } told(); }
const hold = (f: File, to: To, quiet: boolean) => new Promise<Item | null>((done) => {
  const id = ++n; let stop = new AbortController(); const stopped = () => { stop.abort(); drop(id); done(null); };
  const go = async () => {
    if (stop.signal.aborted) return; try { const item = await upload(f, to, (d, paused) => patch(id, { done: d, paused }), stop.signal); drop(id); if (!quiet) landed = { all: landed.all + 1, last: f.name }; done(item); }
    catch (e) { if (!stop.signal.aborted) patch(id, { error: failed(e), paused: false, again: () => { stop = new AbortController(); patch(id, { error: undefined, done: 0 }); queue.push(go); next(); } }); }
  };
  held.value = [...held.peek(), { id, name: f.name || 'File', replaces: to.replaces, done: 0, stop: stopped }]; queue.push(go); next();
});

/** Which of these can be written down: not a huge one, and never more than half of the room this device has left. */
async function fitting(files: File[]): Promise<Set<File>> {
  if (!lasting) return new Set(); const e = await navigator.storage?.estimate?.().catch(() => undefined); let left = e?.quota ? (e.quota - (e.usage ?? 0)) / 2 : MOST;
  return new Set(files.filter((f) => f.size <= MOST && f.size <= left && (left -= f.size) >= 0));
}
/** What to say as these are put up: whether there's a connection, and whether InFlite can be closed meanwhile. */
export async function waitSaid(files: File[]): Promise<string> {
  const one = files.length === 1, all = (await fitting(files)).size === files.length;
  return online.peek() ? `${one ? `“${files[0]!.name}” is on its` : `${count(files.length, 'file')} are on their`} way up${all ? '' : `. Keep InFlite open until ${one ? 'it’s' : 'they’re'} up.`}` : `${one ? 'It goes' : 'They go'} up once you’re connected${all ? `, even if you close InFlite and open it again.` : `. Keep InFlite open until ${one ? 'it’s' : 'they’re'} up.`}`;
}
/** Puts files up. `quiet` says nothing when they land: whoever asked will show them. Settles for each once it's in, or null when it was stopped. */
export async function putUp(files: File[], to: To = {}, quiet = false): Promise<(Item | null)[]> {
  // (until each is written, the browser asks before the page goes)
  const begun = await writing((async () => {
    const small = await fitting(files), all: { item: Promise<Item | null> }[] = [];
    for (const f of files) all.push(small.has(f) ? await going.add(f, to).then((g) => { if (quiet) hush.add(g.id); return g; }, () => ({ item: hold(f, to, quiet) })) : { item: hold(f, to, quiet) }); return all;
  })());
  return Promise.all(begun.map((g) => g.item));
}
/** How many InFlite hasn't got yet, which signing out would lose. */
export const left = async (): Promise<number> => held.peek().length + (filed.has('going') ? await going.left() : 0) + await lockedHere();
countUploads(left);
/** Goes on with what's written down: more of it was put back just now. */
export const begin = () => going.begin();

let leaves = false;
effect(() => { const now = !!me.value?.leaves; if (leaves && !now) going.stays(); leaves = now; });
let who = '';
/** Somebody's here. Theirs goes on; anybody else's is locked away for them, which may take a while, and nothing waits for it. */
async function cameBack(now: string) {
  if (filed.has('locked')) await tidy(now).catch(() => {}); await cameIn(disk, now, Date.now(), lockable).catch(() => {}); if (who !== now) return;
  await begin(); if (who !== now) return; if (going.list.peek().some((s) => s.lost)) say('A file you hadn’t sent waited too long on this device, and is gone from it', () => go('/library'), 'Which');
  if ((await disk.keys('going')).some((k) => !k.startsWith(`${now} `)) && who === now) await (await load.quietly(() => import('./left-files-here.ts'))).lockAway();
}
effect(() => {
  const now = me.value?.account ?? ''; if (now === who) return; who = now; queue.length = 0; for (const u of held.peek()) u.stop(); going.forget(); hush.clear(); landed = { all: 0, last: '' };
  if (now) { disk.open(); if (filed.has('going')) void cameBack(now).catch(() => {}); }
});
// (closing the page is the one thing that does stop those that aren't written down)
const warn = (e: BeforeUnloadEvent) => e.preventDefault(); let warns = false;
effect(() => { const some = held.value.some((u) => !u.error); if (some === warns || !globalThis.addEventListener) return; warns = some; if (some) addEventListener('beforeunload', warn); else removeEventListener('beforeunload', warn); });
