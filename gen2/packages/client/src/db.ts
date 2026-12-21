// Where a device keeps things: IndexedDB, or this page's memory where there isn't one (some private windows).
export type Table = 'items' | 'answers' | 'queue' | 'meta' | 'keys';
export const tables: Table[] = ['items', 'answers', 'queue', 'meta', 'keys'];
/** Without `put`, it's deleted. */
export interface Write { in: Table; key: string; put?: unknown }
export interface Db {
  get<T>(t: Table, key: string): Promise<T | undefined>;
  all<T>(t: Table): Promise<[string, T][]>;
  /** all of them or none; `clear` empties whole tables first */
  write(all: Write[], clear?: Table[]): Promise<void>;
  /** false: it goes when the page does */
  lasting: boolean;
}
export function memoryDb(): Db {
  const all = new Map(tables.map((t) => [t, new Map<string, unknown>()])), copy = <T>(v: T): T => { try { return structuredClone(v); } catch { return v; } };
  return {
    lasting: false, get: async (t, k) => copy(all.get(t)!.get(k)) as never,
    all: async (t) => [...all.get(t)!].sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, copy(v)] as never),
    write: async (w, clear = []) => { const put = w.map((x) => copy(x)); for (const t of clear) all.get(t)!.clear(); for (const x of put) if (x.put === undefined) all.get(x.in)!.delete(x.key); else all.get(x.in)!.set(x.key, x.put); },
  };
}
const asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export function browserDb(name = 'inflite2', idb: IDBFactory = indexedDB): Db {
  let open: Promise<IDBDatabase> | null = null;
  const db = () => open ??= new Promise<IDBDatabase>((ok, no) => {
    const r = idb.open(name, 1); r.onupgradeneeded = () => { for (const t of tables) if (!r.result.objectStoreNames.contains(t)) r.result.createObjectStore(t); };
    r.onsuccess = () => { const d = r.result; d.onclose = () => { open = null; }; d.onversionchange = () => { d.close(); open = null; }; ok(d); };
    r.onerror = () => { open = null; no(r.error); };
  });
  // (a phone may close the connection while the app is in the background: once more, on a new one)
  const using = async <T>(go: (d: IDBDatabase) => Promise<T>): Promise<T> => { try { return await go(await db()); } catch (e) { if ((e as Error).name !== 'InvalidStateError') throw e; open = null; return go(await db()); } };
  return {
    lasting: true, get: (t, k) => using((d) => asked(d.transaction(t).objectStore(t).get(k))),
    all: (t) => using(async (d) => { const s = d.transaction(t).objectStore(t), [k, v] = await Promise.all([asked(s.getAllKeys()), asked(s.getAll())]); return k.map((x, i) => [String(x), v[i]]); }),
    write: (w, clear = []) => using((d) => new Promise<void>((ok, no) => {
      const names = [...new Set([...clear, ...w.map((x) => x.in)])]; if (!names.length) return ok();
      const tx = d.transaction(names, 'readwrite'); tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => no(tx.error ?? new Error('not kept'));
      for (const t of clear) tx.objectStore(t).clear(); for (const x of w) if (x.put === undefined) tx.objectStore(x.in).delete(x.key); else tx.objectStore(x.in).put(x.put, x.key);
    })),
  };
}
/** IndexedDB if this browser lets us have it. */
export async function openDb(name?: string): Promise<Db> { try { const d = browserDb(name); await d.get('meta', 'account'); return d; } catch { return memoryDb(); } }
