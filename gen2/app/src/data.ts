// Everything a screen needs to read and change InFlite. This is the whole of it; a screen never calls fetch.
//
// READ
//   const day = useRoute('day.get', { query: { from } });          // any GET in the contract; null asks for nothing yet
//     day.data      the answer, with this device's own changes already in it; undefined until there's something to show
//     day.waiting   nothing to show yet, and it's on its way: show <Waiting />
//     day.error     why the last try failed (day.error.message is ready to show). There may still be day.data from before
//     day.stale     day.data is from before, and hasn't been checked since; day.at is when it was answered, in ms
//     day.refresh() asks again. It's done for you when something changes, on coming back, and on reconnecting
//     options: { keep: false } never writes it to this device; { every: ms } asks again while it's on the screen;
//              { fresh: ms } how young an answer isn't asked for again; { hold: true } shows the last answer while the next
//              one comes (turning a week, typing a search)
//   const { item, waiting } = useItem(id);                         // one item, live. null: it isn't there (any more)
//   me.value, online.value, waiting.value, problems.value          // signals: read them in a component and it follows them
//
// CHANGE an item. It shows at once everywhere, works with no connection, and is sent when it can be.
//   const c = items.make({ type: 'task', title, data: {} });       // c.id is there straight away
//   items.change(id, { title });  items.change(id, { data: { done } });   // only what changed; null takes a field away
//   items.change(id, patch, from)                                  // `from`: the item as the person was looking at it, when it may have moved on since
//   items.remove(id, { all: true })                                // a folder and all that's in it, from every screen at once
//   items.remove(id);  items.undo(c);  items.undo(entry.id)        // a change you've just made, or one from the history
//   did('Moved to Thursday', c)                                    // a receipt that passes, with Undo
//   await c.saved                                                  // once InFlite has it, which may be days from now. Only wait
//                                                                  // for it when the next thing needs the server's answer
//   `problems` is what only the person can settle, usually two devices that changed the same words. The shell shows it.
//
// EVERYTHING ELSE
//   const { data, old } = await answer('day.get', { query });      // one read, outside a component; `old`: this device's copy
//   await call('mail.send', { body });                             // any route, by name. Needs a connection. Throws CallFailed,
//                                                                  // whose message can be shown as it is; e.code is the contract's
//   await confirmThen(() => call('invite.make', { body }));        // for routes marked `fresh`: asks for the passkey if it has to
//   refresh((name) => name.startsWith('mail.'))                    // ask again for what's on the screen, after a call that changed it
//   await upload(file, { space, folder }, (done, paused) => {})    // a file of any size; gives its item. Waits out a lost connection
//   addressOf('file.get', { params: { id } })                      // the address of a file. To show one use srcOf in parts/kept-files.ts, which knows what's on this device
//   onLive((note) => {})                                           // the stream's own notes, for chats; gives a function that stops
//   For Chat's own client (./chat/), which keeps a store of its own: `lock` is one at a time across tabs; onMissed(f), when the stream may have missed
//   something; onFlush(f), what else is to be sent before signing out; `seen`, whether the page is looked at; check(), who's signed in, asked again
//   Signing in, keys, sealed notes, the recovery key and notifications are in ./session.ts, loaded when it's needed.
//
// A PART OF THE APP that isn't in the first load. Never a bare import(), after which one lost connection can leave a button dead:
//   const s = await load(() => import('./session.ts'));            // somebody's waiting. It throws CallFailed, and offers to open InFlite again
//   await load.quietly(() => import('./chat.ts'))                  // the same, offering nothing: what asked says so itself, or does without
//   void load.later(() => import('./native.ts')).then(…, () => {}) // nobody's asked: it waits for a connection. Don't make anyone wait for it
//   await afresh()                                                 // the way on, for a button: opens the page again, once nothing would be lost
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { AnswerOf, Item, RouteName } from '@inflite/contract';
import { CallFailed, addressOf, caller, failed, keyOf, live, openDb, store, type Args, type Ask, type Change, type Extra, type RouteOptions, type Store, type TabNote } from '@inflite/client';
import { say, typedHere, unsay } from '@inflite/ui'; import type {} from '@inflite/ui/opening.ts';
import { ALONE } from './alone.ts';
import { load, loadWith, look } from './load.ts';
import type { Far, To } from './parts/files-going.ts';
export { addressOf, CallFailed, failed, messages, newId, patched, type Change, type Patch, type Problem, type Me } from '@inflite/client';

/* ---- one store, with this browser's own database, locks and tabs ---- */
const queues = new Map<string, Promise<unknown>>();
/** One at a time across tabs; where a browser hasn't got that, one at a time in this one. */
export const lock = <T>(name: string, go: () => Promise<T>): Promise<T> => {
  if (navigator.locks) return navigator.locks.request(name, go) as Promise<T>;
  const mine = (queues.get(name) ?? Promise.resolve()).then(go, go); queues.set(name, mine.catch(() => {})); return mine;
};
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('inflite2') : null;
let shop: Store;
export const call = caller({ fetch: (u, i) => fetch(u, i), reached: (yes) => shop.reached(yes), who: () => shop.me.peek()?.account });
/** 'opening' until this device's own copy has been read. 'out': nobody is signed in here. */
export const state = signal<'opening' | 'in' | 'out'>('opening');
shop = store({
  db: await openDb(), call, lock, say, reseal: async (sealed, from, to) => (await load.quietly(() => import('./session.ts'))).reseal(sealed, from, to), part: load, reachable: () => navigator.onLine !== false,
  tabs: { post: (m) => channel?.postMessage(m), hear: (f) => channel?.addEventListener('message', (e: MessageEvent<TabNote>) => f(e.data)) },
  out(whose, how) { state.value = 'out'; stream.stop(); void emptied(); if (whose && how) void filesLeft(whose, how); },
});
/** This browser's own address for notifications is ended, as it was for whoever's gone, and what was said to them is taken down (public/sw.js). */
const hushed = () => void navigator.serviceWorker?.getRegistration().then(async (r) => { r?.active?.postMessage?.({ t: 'out' }); if (ALONE) return (await load.quietly(() => import('./notices.ts'))).hush(); await (await r?.pushManager?.getSubscription())?.unsubscribe(); }).catch(() => {});
/** What the first generation's modules and Hive keep on this device for whoever is signed in, and its way of being told things.
 *  (Hive's model and settings are the device's own.) */
async function emptied() {
  hushed();
  // (the first generation was at this address, and what it hadn't sent isn't InFlite's to empty. When that can't be looked at, nothing it might have is)
  const held = await load.quietly(() => import('./left/aside.ts')).then((m) => m.held()).catch(() => (n: string) => !/^2(-next)?\./.test(location.hostname) && !!n);
  try { for (const k of Object.keys(localStorage)) if ((k.startsWith('ifl:hive:') || k === 'inflight-lock') && !held(k)) localStorage.removeItem(k); } catch { /* storage is off */ }
  const named = ['inflight', ...['resume', 'history', 'index', 'prompt', 'sync'].map((x) => `ifl:hive:${x}:v1`)]; let all = named;
  try { all = (await indexedDB.databases()).flatMap(({ name }) => name && (name === 'inflight' || name.startsWith('ifl:hive:')) ? [name] : []); } catch { /* not every browser can say what there is */ }
  for (const n of all) if (!held(n)) try { indexedDB.deleteDatabase(n); } catch { /* none, or not allowed one */ }
  // (and the samples of rides they've looked at)
  void load.quietly(() => import('./parts/fit/kept.ts')).then((m) => m.forgetTraces()).catch(() => {});
}

/* ---- files on this device, in a database of their own (parts/files-db.ts) ---- */
/** Whether anything's in it, so that nothing of it is loaded, or the database made, before there is. */
export const filed = { has: (what: 'kept' | 'going') => { try { return localStorage.getItem(`ifl2:${what}`) === '1'; } catch { return false; } }, set: (what: 'kept' | 'going', on: boolean) => { if (on) localStorage.setItem(`ifl2:${what}`, '1'); else try { localStorage.removeItem(`ifl2:${what}`); } catch { /* storage is off, so it wasn't there */ } } };
const anyFiled = () => filed.has('kept') || filed.has('going'), unfiled = () => { filed.set('kept', false); filed.set('going', false); };
/** (one tab at a time: another may take the same signing out for a sign-in that ran out, and would write back what's to stay after that) */
const filesLeft = (whose: string, how: 'on purpose' | 'ended') => lock('inflite:files-left', async () => {
  if (!anyFiled()) return; try { const f = await load.quietly(() => import('./parts/files-db.ts')); f.files.open(); if (!await f.left(f.files, whose, how)) unfiled(); }
  // (what can't be sorted through goes, rather than stay to be read)
  catch { unfiled(); try { indexedDB.deleteDatabase('inflite2-files'); } catch { /* none, or not allowed one */ } }
});

export const { me, online, waiting, problems, onLive, refresh } = shop;
/** Goes up whenever an item here may have changed, for what follows them all. And whether this browser is still this person's. */
export const { stirred, same, changes } = shop;
/** False in a private window that forgets everything when it's closed: say so before someone writes much offline. */
export const { lasting } = shop;
/** This device's own small table of keys, wiped on signing out. For ./session.ts. */
export const { kept, signedIn, check, whose } = shop;
const flushes = new Set<() => Promise<unknown>>(), misses = new Set<() => void>(), into = <T>(all: Set<T>) => (f: T) => { all.add(f); return () => { all.delete(f); }; };
export const onFlush = into(flushes), onMissed = into(misses);
export const flush = async (): Promise<void> => { await Promise.all([shop.flush(), ...[...flushes].map((f) => f().catch(() => {}))]); };

/* ---- Chat's own store: a database for each account ---- */
const CHATS = 'inflite2-chat-', chatStore = async () => (await load.quietly(() => import('./chat/store.ts'))).chatsHere; let was: string | undefined, leaving = false;
/** How many things signing out would lose, whatever they're waiting for. */
export const unsent = async (): Promise<number> => { const who = me.peek()?.account, n = await shop.unsent() + await (uploading ?? (filed.has('going') ? async () => (await load.quietly(() => import('./parts/uploads.ts'))).left() : async () => 0))().catch(() => 1); return who ? n + await chatStore().then((c) => c.unsent(who)).catch(() => 1) : n; };
/** Which of those are only half written, by name: nothing sends them (parts/half.ts). */
export const { half } = shop;
/** (parts/uploads.ts says how many are still to go up, once it's loaded) */
let uploading: (() => Promise<number>) | null = null; export const countUploads = (left: () => Promise<number>) => { uploading = left; };
/** Signs this device out for good, once the server has. */
export async function signedOut(): Promise<void> {
  const who = me.peek()?.account ?? was; leaving = true;
  try { await shop.signedOut(); if (who) await chatStore().then((c) => c.empty(who), () => { indexedDB.deleteDatabase(CHATS + who); }); } finally { leaving = false; }
}
// (a sign-in that ended by itself, or somebody else's: only what hadn't been sent stays, sealed, for when they're back)
me.subscribe((who) => { const last = was; was = who?.account; if (last && last !== was && !leaving) void chatStore().then((c) => { if (was !== last) return c.ended(last); }).catch(() => {}); });
/** The same for any that were left when a page couldn't see to it. */
async function swept() { try { for (const { name } of await indexedDB.databases()) if (name?.startsWith(CHATS) && name !== CHATS + me.peek()?.account) await (await chatStore()).ended(name.slice(CHATS.length)).catch(() => {}); } catch { /* not every browser can say what there is */ } }

/* ---- on this device's disk ---- */
/** Counts something as unwritten until it settles. A change to an item is counted by itself. */
export const { writing } = shop;
const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); };
// (only while something isn't written, which is a moment: a page that always asks isn't listened to)
shop.unwritten.subscribe((n) => { if (n) addEventListener('beforeunload', stay); else removeEventListener('beforeunload', stay); });
/** Once everything done here is on this device, so that the page can go. */
export const written = () => new Promise<void>((ok) => { let stop = () => {}; stop = shop.unwritten.subscribe((n) => { if (!n) { ok(); queueMicrotask(() => stop()); } }); });

/* ---- the parts of the app ---- */
/** Everything that would lose something says so as it does to the browser itself: by stopping `beforeunload`. */
const inHand = () => !dispatchEvent(new Event('beforeunload', { cancelable: true })) ? 'Something here isn’t finished yet. When it is, open InFlite again.' : typedHere() ? 'What you’ve typed here isn’t saved, and would go. Finish it, or copy it and close it, then open InFlite again.' : null;
export { afresh, load } from './load.ts';
const first = () => fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(10e3) });
loadWith({
  online, unwritten: shop.unwritten, written, say, inHand, kept: () => !!navigator.serviceWorker?.controller, pause: (ms) => new Promise((ok) => setTimeout(ok, ms)), reload: () => location.reload(),
  there: () => first().then((r) => r.ok, () => false), look, again: () => !!globalThis.openAgain?.(),
  // (a page names all of its own first files, and this is in one of them: the end of its name is what's in it)
  newer: () => first().then(async (r) => r.ok && !(await r.text()).includes(import.meta.url.slice(-11)), () => false),
});

/* ---- the stream ---- */
const stream = live({
  open: () => new WebSocket(location.origin.replace(/^http/, 'ws') + addressOf('live')), heard: shop.heard, catchUp: () => { void shop.catchUp(); for (const f of misses) f(); }, opened: () => shop.reached(true),
  wanted: () => state.peek() === 'in' && document.visibilityState === 'visible' && navigator.onLine !== false,
});
/** Whether the page is being looked at. */
export const seen = signal(document.visibilityState === 'visible');
let hid = 0, rest: ReturnType<typeof setTimeout> | undefined;
document.addEventListener('visibilitychange', () => {
  clearTimeout(rest); seen.value = document.visibilityState === 'visible';
  // (a phone freezes the page soon after this, with a stream it thinks is open)
  if (document.visibilityState !== 'visible') { hid = Date.now(); rest = setTimeout(() => stream.stop(), 20e3); return; }
  if (state.peek() !== 'in') return; if (!stream.open && Date.now() - hid > 2000) void shop.catchUp(); stream.start();
});
addEventListener('online', () => { shop.reached(true); void shop.flush(); stream.start(); });
addEventListener('offline', () => { shop.reached(false); stream.stop(); });
/** Signed in, here or in another tab: `me` says who. */
me.subscribe((who) => {
  // (gone, if only to make way for somebody else who's found to be here. What was said to them, and its Undo, go too)
  if (!who) { unsay(); if (state.peek() === 'in') { state.value = 'out'; stream.stop(); } return; }
  if (state.peek() === 'in') return; state.value = 'in'; stream.start();
  // (what was on its way up goes on, and what's kept here is put right)
  if (filed.has('going')) void load.later(() => import('./parts/uploads.ts')).catch(() => {}); if (anyFiled()) void load.later(() => import('./parts/kept-files.ts')).catch(() => {});
});

/** Opens what this device has, then asks InFlite who this is. Settles as soon as there's something to show. */
export async function open(): Promise<void> {
  shop.reached(navigator.onLine !== false);
  const had = await shop.start(), asked = shop.check().then((who) => { if (who || me.peek()) return; state.value = 'out'; try { if (localStorage.getItem('inflite:notices')) hushed(); } catch { /* storage is off, so none were on */ } });
  // (`hushed`: the page they were signed out on may have gone before it could)
  void asked.then(swept, () => {}); if (!had) await asked;
}

/* ---- reading ---- */
export interface Read<T> { data: T | undefined; error: CallFailed | null; waiting: boolean; stale: boolean; at: number; refresh(): Promise<void> }
// (what was asked for before it was known who's here is forgotten with whoever it might have been for, so it's asked for again)
export function useRoute<N extends RouteName>(name: N, ask: Ask<N> | null, o: RouteOptions & { hold?: boolean } = {}): Read<AnswerOf<N>> {
  const key = ask && keyOf(name, ask), at = useMemo(() => ask && shop.route(name, ask as Ask<N> & Extra, o), [key, me.value?.account]), last = useRef<AnswerOf<N> | undefined>(undefined);
  useEffect(() => at?.use(), [at]);
  const data = at?.data.value; if (data !== undefined) last.current = data;
  const held = data === undefined && o.hold ? last.current : data;
  return { data: held, error: at?.error.value ?? null, waiting: !!at && held === undefined && at.waiting.value, stale: at ? at.stale.value || held !== data : false, at: at?.at.value ?? 0, refresh: at ? at.refresh : async () => {} };
}
/** What this device has of an answer, however it came by it. It's never asked for by this. */
export function useHad<N extends RouteName>(name: N, ask: Ask<N> | null): { data: AnswerOf<N> | undefined; at: number } { const key = ask && keyOf(name, ask), had = useMemo(() => ask && shop.route(name, ask as Ask<N> & Extra), [key]); return { data: had?.data.value, at: had?.at.value ?? 0 }; }
/** One answer now, for something that isn't drawing it: checked with InFlite, or this device's own copy when there's no connection. */
export async function answer<N extends RouteName>(name: N, ask: Ask<N>): Promise<{ data: AnswerOf<N>; old: boolean }> {
  const at = shop.route(name, ask as Ask<N> & Extra); await at.refresh(); const data = at.data.peek(); if (data === undefined) throw at.error.peek() ?? new CallFailed('broken'); return { data, old: at.stale.peek() };
}
/** One item as it is on this device now: undefined while it's being looked for, null when it isn't there. */
export function useItem(id: string | null): { item: Item | null | undefined; waiting: boolean } {
  const at = useMemo(() => id ? shop.item(id) : null, [id]); useEffect(() => at?.look(), [at]);
  const item = at ? at.item.value : null; return { item, waiting: item === undefined };
}

/* ---- changing ---- */
export const items = {
  make: shop.items.make, change: shop.items.change, remove: shop.items.remove,
  /** Takes back a removal InFlite hasn't had yet. False: it has, so it's `bin.restore` that puts it back. */
  unremove: shop.items.unremove,
  /** An item as it is at this moment, this device's own changes in it. Doesn't follow it: that's useItem. Undefined the first
   *  time, for one that hasn't been on the screen: it's then on its way from this device's own copy. */
  now: (id: string): Item | null | undefined => shop.item(id).item.peek(),
  /** Every item on this device that `want` wants: for finding something with no connection. */
  all: shop.items.all,
  /** Brings this device's items up to date first. */
  fetch: shop.pull,
  /** A change just made here, or an entry in the history. Says why if it can't be; true when it has been, or will be once there's a connection.
   *  `left` hears of what an entry about several things couldn't put back. */
  async undo(what: Change | string, left?: (titles: string[]) => void): Promise<boolean> {
    try { if (typeof what === 'string') { const done = await shop.items.undoEntry(what); if (done.left) left?.(done.left); } else await what.undo(); return true; } catch (e) { say(failed(e).message); return false; }
  },
};
/** Says what was done, with the way back. */
export const did = (text: string, c?: Change) => say(text, c && (() => { void items.undo(c); }));

/** Does it, and when InFlite wants to know it's really you, asks for the passkey and does it once more. */
export async function confirmThen<T>(go: () => Promise<T>): Promise<T> {
  try { return await go(); } catch (e) { if (failed(e).code !== 'confirm') throw e; await (await load(() => import('./session.ts'))).confirm(); return go(); }
}

/** Until there's a connection again, or a moment has passed in case nobody noticed there is. */
const reconnected = (signal?: AbortSignal) => new Promise<void>((ok) => {
  const was = online.peek(), end = () => { clearTimeout(t); stop(); signal?.removeEventListener('abort', end); ok(); }, t = setTimeout(end, was ? 3000 : 15e3), stop = online.subscribe((on) => { if (on && !was) end(); }); signal?.addEventListener('abort', end);
});
export const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((ok) => { const end = () => { clearTimeout(t); signal?.removeEventListener('abort', end); ok(); }, t = setTimeout(end, ms); signal?.addEventListener('abort', end); });
/** Puts a file in the Library, a part at a time, four at once. `told` hears how much of it is up, 0 to 1, and whether it's
 *  waiting for a connection: it stays where it was, and carries on by itself. `far`: where it had got to before InFlite was closed,
 *  whose `note` is told each step as it's done. */
export async function upload(file: File, to: To = {}, told: (done: number, paused: boolean) => void = () => {}, signal?: AbortSignal, far?: Far & { note(p: Partial<Far>): Promise<void> }): Promise<Item> {
  let sent = 0, paused = false; const say = (p = paused) => { paused = p; told(file.size ? sent / file.size : 1, p); };
  const send = async <T>(go: () => Promise<T>): Promise<T> => {
    for (let tries = 0, lost = 0, on = online.peek(); ; on = online.peek()) try { const r = await go(); if (paused) say(false); return r; }
    catch (e) {
      const f = failed(e); if (signal?.aborted) throw e;
      // (lost again though everything else gets through, as on a connection that drops whatever's large: it's left longer each time, or it'd be sent over and over)
      if (f.code === 'offline') { say(true); lost = on ? lost + 1 : 0; if (lost > 1) await pause(Math.min(60, 2 ** lost) * 1000, signal); await reconnected(signal); if (signal?.aborted) throw e; continue; }
      if (tries >= 4 || !['busy', 'slow_down', 'broken'].includes(f.code)) throw e; await pause((f.retry ?? 2 ** tries++) * 1000, signal);
    }
  };
  const start = (t: To, key?: string) => send(async () => {
    // (a folder made here goes first)
    if (t.folder && shop.changes.peek().get(t.folder)?.made) { await shop.flush(); if (shop.changes.peek().get(t.folder)?.made) throw new CallFailed('offline'); }
    return call('file.start', { body: { name: file.name.slice(0, 255) || 'File', size: file.size, mime: file.type || 'application/octet-stream', ...t }, signal, key });
  });
  // (its folder may have gone since, or the file it's to replace: it isn't lost for that)
  const up = far?.up ?? await start(to, far?.key).catch((e: unknown) => { const f = failed(e); if (signal?.aborted || !(to.folder || to.replaces) || (f.code !== 'not_found' && f.field !== 'folder')) throw e; const { folder: _, replaces: __, ...t } = to; return start(t); }), etags: (string | null)[] = far?.etags?.slice() ?? new Array<null>(up.parts).fill(null), sizeOf = (n: number) => Math.min(up.part, file.size - n * up.part);
  if (!far?.up) await far?.note({ up, etags }); sent = etags.reduce((n, e, i) => n + (e ? sizeOf(i) : 0), 0); if (sent) say(); const left = etags.flatMap((e, n) => e ? [] : [n]);
  const one = async () => {
    for (let n = left.shift(); n !== undefined; n = left.shift()) { const at = n, part = file.slice(at * up.part, (at + 1) * up.part); etags[at] = (await send(() => call('file.part', { params: { id: up.upload, n: at + 1 }, body: part, signal }))).etag; void far?.note({ etags: etags.slice() }); sent += part.size; say(); }
  };
  await Promise.all(Array.from({ length: Math.min(4, left.length) }, one));
  const { item } = await send(() => call('file.finish', { params: { id: up.upload }, body: { etags: etags as string[] }, signal })); void shop.pull(); return item;
}
export type { Args };
