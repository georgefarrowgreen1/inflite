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
//   items.remove(id);  items.undo(c);  items.undo(entry.id)        // a change you've just made, or one from the history
//   did('Moved to Thursday', c)                                    // a receipt that passes, with Undo
//   await c.saved                                                  // once InFlite has it, which may be days from now. Only wait
//                                                                  // for it when the next thing needs the server's answer
//   `problems` is what only the person can settle, usually two devices that changed the same words. The shell shows it.
//
// EVERYTHING ELSE
//   await call('mail.send', { body });                             // any route, by name. Needs a connection. Throws CallFailed,
//                                                                  // whose message can be shown as it is; e.code is the contract's
//   await confirmThen(() => call('invite.make', { body }));        // for routes marked `fresh`: asks for the passkey if it has to
//   refresh((name) => name.startsWith('mail.'))                    // ask again for what's on the screen, after a call that changed it
//   await upload(file, { space, folder }, (done) => {})            // a file of any size; gives its item
//   addressOf('file.get', { params: { id } })                      // the address of a file, for a link or a picture
//   onLive((note) => {})                                           // the stream's own notes, for chats; gives a function that stops
//   Signing in, keys, sealed notes, the recovery key and notifications are in ./session.ts: import() it when it's needed.
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { AnswerOf, Item, RouteName } from '@inflite/contract';
import { CallFailed, addressOf, caller, failed, keyOf, live, newId, openDb, store, type Args, type Ask, type Change, type Extra, type RouteOptions, type Store, type TabNote } from '@inflite/client';
import { say } from '@inflite/ui';
export { addressOf, CallFailed, failed, messages, newId, scopeWords, type Change, type Patch, type Problem, type Me } from '@inflite/client';

/* ---- one store, with this browser's own database, locks and tabs ---- */
const queues = new Map<string, Promise<unknown>>();
/** One at a time across tabs; where a browser hasn't got that, one at a time in this one. */
const lock = <T>(name: string, go: () => Promise<T>): Promise<T> => {
  if (navigator.locks) return navigator.locks.request(name, go) as Promise<T>;
  const mine = (queues.get(name) ?? Promise.resolve()).then(go, go); queues.set(name, mine.catch(() => {})); return mine;
};
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('inflite2') : null;
let shop: Store;
export const call = caller({ fetch: (u, i) => fetch(u, i), reached: (yes) => shop.reached(yes) });
/** 'opening' until this device's own copy has been read. 'out': nobody is signed in here. */
export const state = signal<'opening' | 'in' | 'out'>('opening');
shop = store({
  db: await openDb(), call, lock, say, reachable: () => navigator.onLine !== false,
  tabs: { post: (m) => channel?.postMessage(m), hear: (f) => channel?.addEventListener('message', (e: MessageEvent<TabNote>) => f(e.data)) },
  out() { state.value = 'out'; stream.stop(); void emptied(); },
});
/** What the first generation's modules and Hive keep on this device for whoever is signed in. (Hive's model and settings are the device's own.) */
async function emptied() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('ifl:hive:') || k === 'inflight-lock') localStorage.removeItem(k); } catch { /* storage is off */ }
  const named = ['inflight', ...['resume', 'history', 'index', 'prompt', 'sync'].map((x) => `ifl:hive:${x}:v1`)]; let all = named;
  try { all = (await indexedDB.databases()).flatMap(({ name }) => name && (name === 'inflight' || name.startsWith('ifl:hive:')) ? [name] : []); } catch { /* not every browser can say what there is */ }
  for (const n of all) try { indexedDB.deleteDatabase(n); } catch { /* none, or not allowed one */ }
}

export const { me, online, waiting, problems, onLive, refresh } = shop;
/** False in a private window that forgets everything when it's closed: say so before someone writes much offline. */
export const { lasting } = shop;
/** This device's own small table of keys, wiped on signing out. For ./session.ts. */
export const { kept, signedIn, signedOut } = shop;
export const flush = shop.flush;

/* ---- the stream ---- */
const stream = live({
  open: () => new WebSocket(location.origin.replace(/^http/, 'ws') + addressOf('live')), heard: shop.heard, catchUp: () => { void shop.catchUp(); },
  wanted: () => state.peek() === 'in' && document.visibilityState === 'visible' && navigator.onLine !== false,
});
let hid = 0, rest: ReturnType<typeof setTimeout> | undefined;
document.addEventListener('visibilitychange', () => {
  clearTimeout(rest);
  // (a phone freezes the page soon after this, with a stream it thinks is open)
  if (document.visibilityState !== 'visible') { hid = Date.now(); rest = setTimeout(() => stream.stop(), 20e3); return; }
  if (state.peek() !== 'in') return; if (!stream.open && Date.now() - hid > 2000) void shop.catchUp(); stream.start();
});
addEventListener('online', () => { shop.reached(true); void shop.flush(); stream.start(); });
addEventListener('offline', () => { shop.reached(false); stream.stop(); });
/** Signed in, here or in another tab: `me` says who. */
me.subscribe((who) => { if (who && state.peek() !== 'in') { state.value = 'in'; stream.start(); } });

/** Opens what this device has, then asks InFlite who this is. Settles as soon as there's something to show. */
export async function open(): Promise<void> {
  shop.reached(navigator.onLine !== false);
  const had = await shop.start(), asked = shop.check().then((who) => { if (!who && !me.peek()) state.value = 'out'; });
  if (!had) await asked;
}

/* ---- reading ---- */
export interface Read<T> { data: T | undefined; error: CallFailed | null; waiting: boolean; stale: boolean; at: number; refresh(): Promise<void> }
export function useRoute<N extends RouteName>(name: N, ask: Ask<N> | null, o: RouteOptions & { hold?: boolean } = {}): Read<AnswerOf<N>> {
  const key = ask && keyOf(name, ask), at = useMemo(() => ask && shop.route(name, ask as Ask<N> & Extra, o), [key]), last = useRef<AnswerOf<N> | undefined>(undefined);
  useEffect(() => at?.use(), [at]);
  const data = at?.data.value; if (data !== undefined) last.current = data;
  const held = data === undefined && o.hold ? last.current : data;
  return { data: held, error: at?.error.value ?? null, waiting: !!at && held === undefined && at.waiting.value, stale: at ? at.stale.value || held !== data : false, at: at?.at.value ?? 0, refresh: at ? at.refresh : async () => {} };
}
/** One item as it is on this device now: undefined while it's being looked for, null when it isn't there. */
export function useItem(id: string | null): { item: Item | null | undefined; waiting: boolean } {
  const at = useMemo(() => id ? shop.item(id) : null, [id]); useEffect(() => at?.look(), [at]);
  const item = at ? at.item.value : null; return { item, waiting: item === undefined };
}

/* ---- changing ---- */
export const items = {
  make: shop.items.make, change: shop.items.change, remove: shop.items.remove,
  /** Every item on this device that `want` wants: for finding something with no connection. */
  all: shop.items.all,
  /** A change just made here, or an entry in the history. */
  async undo(what: Change | string): Promise<void> {
    try { if (typeof what === 'string') await shop.items.undoEntry(what); else await what.undo(); } catch (e) { say(failed(e).message); }
  },
};
/** Says what was done, with the way back. */
export const did = (text: string, c?: Change) => say(text, c && (() => { void items.undo(c); }));

/** Does it, and when InFlite wants to know it's really you, asks for the passkey and does it once more. */
export async function confirmThen<T>(go: () => Promise<T>): Promise<T> {
  try { return await go(); } catch (e) { if (failed(e).code !== 'confirm') throw e; await (await import('./session.ts')).confirm(); return go(); }
}

/** Puts a file in the Library, a part at a time, four at once. `told` hears how much of it is up, 0 to 1. */
export async function upload(file: File, to: { space?: string; folder?: string } = {}, told: (done: number) => void = () => {}, signal?: AbortSignal): Promise<Item> {
  const up = await call('file.start', { body: { name: file.name.slice(0, 255) || 'File', size: file.size, mime: file.type || 'application/octet-stream', ...to }, signal });
  const etags: string[] = new Array(up.parts); let next = 0, sent = 0;
  const one = async () => {
    while (next < up.parts) {
      const n = next++, part = file.slice(n * up.part, (n + 1) * up.part);
      for (let tries = 0; ; tries++) try { etags[n] = (await call('file.part', { params: { id: up.upload, n: n + 1 }, body: part, signal })).etag; break; }
      catch (e) { const f = failed(e); if (signal?.aborted || tries >= 4 || !['offline', 'busy', 'slow_down', 'broken'].includes(f.code)) throw e; await new Promise((r) => setTimeout(r, (f.retry ?? 2 ** tries) * 1000)); }
      sent += part.size; told(file.size ? sent / file.size : 1);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, up.parts) }, one));
  const { item } = await call('file.finish', { params: { id: up.upload }, body: { etags }, signal }); void shop.pull(); return item;
}
export type { Args };
