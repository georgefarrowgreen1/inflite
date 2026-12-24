// Somebody else signing in to the same browser in another tab, as a page with the whole app in it hears of it.
import type { Page } from 'playwright';
/** Tom's here now, and InFlite says so too. */
export async function nextOne(p: Page): Promise<void> {
  const tom = await p.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('inflite2'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), names = ['items', 'answers', 'queue', 'meta', 'keys'];
    const who = await new Promise<object>((ok) => { const r = db.transaction('meta').objectStore('meta').get('me'); r.onsuccess = () => ok(r.result as object); }), tom = { ...who, account: 'acc_tom', name: 'Tom Reyes', email: null };
    await new Promise<void>((ok) => { const t = db.transaction(names, 'readwrite'); for (const n of names) t.objectStore(n).clear(); t.objectStore('meta').put('acc_tom', 'account'); t.objectStore('meta').put(tom, 'me'); t.oncomplete = () => ok(); }); db.close(); return tom;
  });
  await p.context().route('**/v2/me', (r) => r.fulfill({ json: tom }));
  await p.evaluate(async (me) => { const c = new BroadcastChannel('inflite2'); c.postMessage({ t: 'out' }); await new Promise((ok) => { setTimeout(ok, 100); }); c.postMessage({ t: 'me', me }); await new Promise((ok) => { setTimeout(ok, 300); }); c.close(); }, tom);
}
/** What's kept here under his name, as text. */
export const keptAs = (p: Page, account = 'acc_tom') => p.evaluate(async (account) => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('inflite2'); r.onsuccess = () => ok(r.result); }), s = db.transaction('keys').objectStore('keys'), k = s.getAllKeys(), v = s.getAll(); await new Promise<void>((ok) => { v.onsuccess = () => ok(); }); db.close(); return JSON.stringify(k.result.map((x, i) => [String(x), v.result[i] as unknown]).filter(([x]) => (x as string).startsWith(account)));
}, account);
/** Holds what's asked at `path` until it's let go. */
export async function held(p: Page, path: string | RegExp): Promise<{ on: Promise<void>; go(): void }> {
  let go = () => {}, there = () => {}; const gate = new Promise<void>((ok) => { go = ok; }), on = new Promise<void>((ok) => { there = ok; }); await p.context().route(path, async (r) => { there(); await gate; await r.fallback(); }); return { on, go };
}
