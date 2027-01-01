// Where a device keeps things: IndexedDB, or this page's memory where there isn't one (some private windows).
export type Table = 'items' | 'answers' | 'queue' | 'meta' | 'keys';
export const tables: Table[] = ['items', 'answers', 'queue', 'meta', 'keys'];
/** Without `put`, it's deleted. `only`: not unless what's there says so, looked at as it's written, so that nothing can come between the two. */
export interface Write { in: Table; key: string; put?: unknown; only?(now: unknown): boolean }
export interface Db {
  get<T>(t: Table, key: string): Promise<T | undefined>;
  all<T>(t: Table): Promise<[string, T][]>;
  /** all of them or none; `clear` empties whole tables first. `whose`: none of it, unless this browser is still theirs as it's written. (One that names nobody at all
   *  was cleared by the browser itself, under a tab that's open: it's theirs again. Once someone's signed out it's a name with nothing in it, until somebody signs in) */
  write(all: Write[], clear?: Table[], whose?: string): Promise<void>;
  /** false: it goes when the page does */
  lasting: boolean;
  /** takes away what's here that this version couldn't open */ erase?(): void;
}

/* ---- the shape it's kept in ---- */
/** Which shape this version keeps things in. It's the database's own version, so a browser never opens it in two shapes at once.
 *  To change it: add one here, and a step below that takes everything from the shape before. What hasn't been sent, and what's
 *  this device's own, has nowhere else to come from, so a step carries all of it. The rest is a copy of what InFlite has. */
export const SHAPE = 2;
export interface Carried { account?: string; queue: [string, object][]; keys: [string, unknown][] }
const steps: Record<number, (was: Carried) => Carried> = {
  // (from the second, each thing says whose it is)
  1: (was) => ({ ...was, queue: was.queue.map(([n, o]) => [n, { ...o, by: was.account }]), keys: was.keys.map(([k, v]) => [`${was.account} ${k}`, v]) }),
};
/** What to write to bring this device's own things to the present shape. Throws, and so changes nothing, rather than leave one out. */
export function reshaped(from: number, was: Carried): Write[] {
  if (from >= SHAPE) return []; let now = was; for (let n = from; n < SHAPE; n++) now = steps[n]!(now);
  if (now.queue.length < was.queue.length || now.keys.length < was.keys.length) throw new Error('something here would be lost');
  const both = (x: Carried) => [...x.queue.map(([key, put]): Write => ({ in: 'queue', key, put })), ...x.keys.map(([key, put]): Write => ({ in: 'keys', key, put }))]; return [...both(was).map(({ put: _, ...x }) => x), ...both(now)];
}

export function memoryDb(): Db {
  const all = new Map(tables.map((t) => [t, new Map<string, unknown>()])), copy = <T>(v: T): T => { try { return structuredClone(v); } catch { return v; } };
  return {
    lasting: false, get: async (t, k) => copy(all.get(t)!.get(k)) as never,
    all: async (t) => [...all.get(t)!].sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, copy(v)] as never),
    write: async (w, clear = [], whose) => { if (whose !== undefined && (all.get('meta')!.get('account') ?? whose) !== whose) return; const put = w.map((x) => ({ ...x, put: copy(x.put) })); if (whose !== undefined) all.get('meta')!.set('account', whose); for (const t of clear) all.get(t)!.clear(); for (const x of put) if (x.only && !x.only(all.get(x.in)!.get(x.key))) continue; else if (x.put === undefined) all.get(x.in)!.delete(x.key); else all.get(x.in)!.set(x.key, x.put); },
  };
}
const asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const into = (tx: IDBTransaction, all: Write[]) => { for (const x of all) { const s = tx.objectStore(x.in), go = () => { if (x.put === undefined) s.delete(x.key); else s.put(x.put, x.key); }; if (x.only) { const r = s.get(x.key); r.onsuccess = () => { if (x.only!(r.result)) go(); }; } else go(); } };
/** All of it happens or none does: if it can't be finished, what's kept stays in the shape it was. */
function reshape(tx: IDBTransaction, from: number) {
  const read = <T>(t: Table) => { const s = tx.objectStore(t); return [s.getAllKeys(), s.getAll()] as [IDBRequest<IDBValidKey[]>, IDBRequest<T[]>]; }, who = tx.objectStore('meta').get('account'), queue = read<object>('queue'), keys = read<unknown>('keys');
  const pairs = <T>([k, v]: [IDBRequest<IDBValidKey[]>, IDBRequest<T[]>]) => k.result.map((x, i): [string, T] => [String(x), v.result[i]!]); keys[1].onsuccess = () => into(tx, reshaped(from, { account: who.result, queue: pairs(queue), keys: pairs(keys) }));
}
export function browserDb(name = 'inflite2', idb: IDBFactory = indexedDB): Db {
  let open: Promise<IDBDatabase> | null = null, at: IDBDatabase | null = null; const shut = () => { open = at = null; };
  const db = () => open ??= new Promise<IDBDatabase>((ok, no) => {
    const r = idb.open(name, SHAPE); r.onupgradeneeded = (e) => { for (const t of tables) if (!r.result.objectStoreNames.contains(t)) r.result.createObjectStore(t); if (e.oldVersion) reshape(r.transaction!, e.oldVersion); };
    r.onsuccess = () => { const d = at = r.result; d.onclose = shut; d.onversionchange = () => { d.close(); shut(); }; ok(d); };
    r.onerror = () => { shut(); no(r.error); };
  });
  // (a phone may close the connection while the app is in the background: once more, on a new one. While it's open, nothing is waited
  //  for: what's written has been handed over by the time this returns)
  const using = async <T>(go: (d: IDBDatabase) => Promise<T>): Promise<T> => { try { return await go(at ?? await db()); } catch (e) { if ((e as Error).name !== 'InvalidStateError') throw e; shut(); return go(await db()); } };
  return {
    lasting: true, get: (t, k) => using((d) => asked(d.transaction(t).objectStore(t).get(k))),
    all: (t) => using(async (d) => { const s = d.transaction(t).objectStore(t), [k, v] = await Promise.all([asked(s.getAllKeys()), asked(s.getAll())]); return k.map((x, i) => [String(x), v[i]]); }),
    write: (w, clear = [], whose) => using((d) => new Promise<void>((ok, no) => {
      const names = [...new Set([...clear, ...w.map((x) => x.in)])]; if (!names.length) return ok(); if (whose !== undefined && !names.includes('meta')) names.push('meta');
      const tx = d.transaction(names, 'readwrite'); tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => no(tx.error ?? new Error('not kept'));
      const go = () => { for (const t of clear) tx.objectStore(t).clear(); into(tx, w); /* (one that looks first has more to ask) */ if (!w.some((x) => x.only)) tx.commit?.(); }; if (whose === undefined) return go();
      const r = tx.objectStore('meta').get('account'); r.onsuccess = () => { if ((r.result ?? whose) !== whose) return; try { tx.objectStore('meta').put(whose, 'account'); go(); } catch (e) { /* (thrown in here, nobody would hear of it) */ no(e as Error); tx.abort(); } };
    })),
  };
}
/** IndexedDB if this browser lets us have it. What a newer version of the app has kept is left for it, as it is. */
export async function openDb(name = 'inflite2'): Promise<Db> {
  try { const d = browserDb(name); await d.get('meta', 'account'); return d; }
  catch { return { ...memoryDb(), erase: () => { try { indexedDB.deleteDatabase(name); } catch { /* there isn't one */ } } }; }
}
