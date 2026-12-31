// What the first generation left here that isn't to be sent. The old Hive's conversations were left behind on purpose, but Ask keeps its own by the same
// names, so before Ask first opens any they're put aside, under names nothing reads. And once everything's across, 30 days on, all of it goes.
import { early, looks, type Left } from './names.ts';
import { left as leftOver } from './places.ts';
import { OUTBOX, STORE, UNSENT, asked, chatting, fits, markOf, opened, small, writers } from './read.ts';
import { notes, type Notes } from './state.ts';
import type { Done } from './send.ts';

const DAY = 864e5, HIVE = 'ifl:hive:', ASIDE = 'left-hive:', KEYS = /^ifl:hive:(memory|goals|voice):/;
/** (what its model had read of the instructions it was given: big, and nobody's words) */
const KEEP = `${HIVE}prompt:`;
const done = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error); });
export const drop = (name: string) => new Promise<void>((ok) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
/** Copies one whole, sees that the copy has as much, and only then empties it. */
async function move(name: string): Promise<void> {
  const from = await opened(name); if (!from) return; const to = ASIDE + name.slice(HIVE.length);
  try {
    const stores = [...from.objectStoreNames]; if (!stores.length) return; const t = from.transaction(stores), all = await Promise.all(stores.map(async (s) => { const o = t.objectStore(s), [keys, rows] = await Promise.all([asked(o.getAllKeys()), asked(o.getAll())]); return { s, keyPath: o.keyPath, keys, rows }; }));
    if (!all.some((x) => x.keys.length)) return; await drop(to);
    const copy = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(to, 1); r.onupgradeneeded = () => { for (const x of all) if (!r.result.objectStoreNames.contains(x.s)) r.result.createObjectStore(x.s, x.keyPath === null ? {} : { keyPath: x.keyPath }); }; r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error ?? new Error('busy')); });
    try { const w = copy.transaction(stores, 'readwrite'), end = done(w); for (const x of all) x.keys.forEach((k, i) => { const o = w.objectStore(x.s); if (x.keyPath === null) o.put(x.rows[i], k); else o.put(x.rows[i]); }); await end; const back = copy.transaction(stores); for (const x of all) if (await asked(back.objectStore(x.s).count()) !== x.keys.length) throw new Error('not all of it'); } finally { copy.close(); }
    const e = from.transaction(stores, 'readwrite'), end = done(e); for (const s of stores) e.objectStore(s).clear(); await end;
  } finally { from.close(); }
}
let going: Promise<boolean> | undefined;
const alone = <T>(go: () => Promise<T>): Promise<T> => navigator.locks ? navigator.locks.request('left-aside', go) as Promise<T> : go();
/** Whether Ask may keep and read conversations here: once the old Hive's are out of the way, or there were none. When they can't be moved Ask goes without,
 *  and says so, and it's tried again the next time. */
export const aside = (n: Notes = notes, first = early()): Promise<boolean> => first ? Promise.resolve(true) : going ??= alone(async () => {
  if (await n.get('aside')) return true; const left = await looks();
  // (what's in the small store goes first, and once: what's there after that is what Ask was told to remember)
  if (left && !await n.get('aside keys')) { for (const k of Object.keys(localStorage)) if (KEYS.test(k)) { localStorage.setItem(ASIDE + k.slice(HIVE.length), localStorage.getItem(k)!); localStorage.removeItem(k); } await n.set('aside keys', true); }
  if (left) for (const s of left.stores) if (s.startsWith(HIVE) && !s.startsWith(KEEP)) await move(s);
  await n.set('aside', true); return true;
}).catch(() => false).then((ok) => { if (!ok) going = undefined; return ok; });
/** What signing out must leave alone, by its name: the first generation's Chat until what it hadn't sent is across, and its Hive until that's aside. */
export async function held(n: Notes = notes, first = early()): Promise<(name: string) => boolean> {
  const none = () => false; if (first || !await looks()) return none; const hive = !await n.get('aside'), over = await n.get<string[]>('chats') ?? [], chat = [...(await chatting()).values()].flat().some((id) => !over.includes(id));
  return (name) => name.startsWith('inflight') ? chat : hive && name.startsWith(HIVE);
}

/** Signing out: what the first generation's modules and Hive kept here goes, but for what `held` says it hadn't sent. (Hive's model and settings are the device's own.) */
export async function emptied(): Promise<void> {
  const keeps = await held();
  try { for (const k of Object.keys(localStorage)) if (/^(ifl:hive:|radar\w*:|inflight-lock$)/.test(k) && !keeps(k)) localStorage.removeItem(k); } catch { /* storage is off */ }
  const named = ['inflight', ...['resume', 'history', 'index', 'prompt', 'sync'].map((x) => `${HIVE}${x}:v1`)]; let all = named;
  try { all = (await indexedDB.databases()).flatMap(({ name }) => name && (name === 'inflight' || name.startsWith(HIVE)) ? [name] : []); } catch { /* not every browser can say what there is */ }
  for (const n of all) if (!keeps(n)) try { indexedDB.deleteDatabase(n); } catch { /* none, or not allowed one */ }
}

/* ---- when it's over ---- */
const HELD = 30 * DAY, YEAR = 365 * DAY;
/** Takes away what's finished with. Nothing goes until this address is InFlite 2's for good (`settled`), and then only what was all answered 30 days ago, with nothing in it since, nor anything that couldn't be saved and that nobody's looked at. What's
 *  another person's waits for them, or a year; and so does what can't be told apart from theirs. */
export async function sweep({ left, notes: n, now, settled }: { left: Left; notes: Notes; now: number; settled: () => Promise<boolean> }): Promise<string[]> {
  const since = await n.get<number>('since') ?? now; if (since === now) await n.set('since', now); const whose = left.stores.filter((s) => s.startsWith(STORE)).map((s) => s.slice(STORE.length)), ids = await n.get<string[]>('accounts') ?? [];
  const over = async (a: string) => { const d = await n.get<Done>(`done ${a}`); return !!d && !d.open && now - d.at >= HELD && d.mark === await markOf(a, left).catch(() => ''); }, old = now - since >= YEAR, mine: string[] = []; for (const a of new Set([...whose, ...ids])) if (old || await over(a)) mine.push(a);
  if (!mine.length && !old || !await settled()) return []; const gone: string[] = [], away = async (s: string) => { await drop(s); gone.push(s); }, key = (k: string) => { localStorage.removeItem(k); gone.push(k); };
  for (const a of mine) { await n.drop(`${a} `); if (whose.includes(a)) await away(STORE + a); for (const k of [STORE + a, `${UNSENT}:${a}`]) if (left.keys.includes(k)) key(k); }
  for (const k of [UNSENT, OUTBOX]) { const o = small<{ owner?: string }>(k)?.owner; if (o && mine.includes(o)) key(k); }
  // (each message is by itself, with whose it is)
  const others = !old && [...whose, ...await writers(left)].some((a) => !mine.includes(a)), box = left.stores.includes('mail-outbox') ? await opened('mail-outbox') : null;
  if (box) { const t = box.transaction('outbox', 'readwrite'), end = done(t), o = t.objectStore('outbox'); let rest = 0; for (const k of await asked(o.getAllKeys())) if (old || mine.includes(String((k as string[])[0]))) o.delete(k); else rest++; await end; box.close(); if (!rest) await away('mail-outbox'); }
  if (others) return gone;
  const theirs = async (all: Promise<Map<string, unknown>>) => !old && [...(await all).keys()].some((a) => !mine.includes(a)), kept = [await theirs(chatting()) && 'inflight', await theirs(fits()) && 'fitness'];
  for (const s of left.stores) if ((s.startsWith(ASIDE) || ['fitness', 'inflite-notes', 'inflight'].includes(s)) && !kept.includes(s)) await away(s);
  // (places are offered, and nobody may have said yet)
  const offered = old || !(await leftOver(n)).length; for (const k of Object.keys(localStorage)) if ((left.keys.includes(k) || k.startsWith(ASIDE)) && (offered || k !== 'wx:places')) key(k); for (const c of left.caches) { await caches.delete(c); gone.push(c); } return gone;
}
