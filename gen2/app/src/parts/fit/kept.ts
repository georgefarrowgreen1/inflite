// The samples of the last fifty activities somebody opened, so that they open again at once, and with no connection. They're only ever a
// copy: whatever goes wrong here, it's as if nothing had been kept. A browser's own database, `inflite2-fit`, gone on signing out.

/** `mark`: which recording it's of, as ./read.ts has it. */
export interface Trace { id: string; account: string; mark: string; bytes: ArrayBuffer }
export interface About { id: string; account: string; mark: string; size: number; /** ms */ used: number }
/** None of these ever throws. */
export interface TraceStore { get(id: string, account: string): Promise<{ mark: string; bytes: ArrayBuffer } | null>; put(t: Trace): Promise<void>; drop(id: string): Promise<void> }

export const MOST = 50, ROOM = 100 * 1024 ** 2;
/** Which to let go of: anyone else's, then those not looked at for longest. */
export function overflow(all: readonly About[], account: string, most = MOST, room = ROOM): string[] {
  let n = 0, size = 0; const out: string[] = [];
  for (const a of [...all].sort((x, y) => y.used - x.used)) if (a.account !== account || n >= most || size + a.size > room) out.push(a.id); else { n++; size += a.size; }
  return out;
}

const NAME = 'inflite2-fit', asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export function browserTraces(name = NAME, now = Date.now): TraceStore {
  let open: Promise<IDBDatabase> | null = null; const shut = () => { open = null; };
  const db = () => open ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore('streams'); r.result.createObjectStore('about', { keyPath: 'id' }); };
    // (another tab signing out can't take it away while it's open here)
    r.onsuccess = () => { const d = r.result; d.onclose = shut; d.onversionchange = () => { d.close(); shut(); }; ok(d); }; r.onerror = () => no(r.error);
  }).catch((e: unknown) => { shut(); throw e; });
  /** One change, whole. (A phone may shut the database while the app's in the background: then once more, on a new one.) */
  const using = async <T>(go: (streams: IDBObjectStore, about: IDBObjectStore) => Promise<T>): Promise<T | null> => {
    const once = async () => { const tx = (await db()).transaction(['streams', 'about'], 'readwrite'), done = new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = () => no(tx.error); }); done.catch(() => {}); const r = await go(tx.objectStore('streams'), tx.objectStore('about')); await done; return r; };
    try { return await once().catch((e: Error) => { if (e?.name !== 'InvalidStateError') throw e; shut(); return once(); }); } catch { return null; }
  };
  return {
    get: (id, account) => using(async (streams, about) => { const a = await asked(about.get(id) as IDBRequest<About | undefined>); if (a?.account !== account) return null; const bytes = await asked(streams.get(id) as IDBRequest<ArrayBuffer | undefined>); if (!bytes) return null; about.put({ ...a, used: now() }); return { mark: a.mark, bytes }; }),
    put: async ({ id, account, mark, bytes }) => { await using(async (streams, about) => {
      const size = bytes.byteLength, all = (await asked(about.getAll() as IDBRequest<About[]>)).filter((a) => a.id !== id), it: About = { id, account, mark, size, used: now() }, off = overflow([it, ...all], account);
      for (const x of off) { streams.delete(x); about.delete(x); } if (!off.includes(id)) { streams.put(bytes, id); about.put(it); }
    }); },
    drop: async (id) => { await using(async (streams, about) => { streams.delete(id); about.delete(id); }); },
  };
}
/** Takes all of it away, for signing out. Settles whether or not there was any. */
export const forgetTraces = (name = NAME): Promise<void> => new Promise((ok) => { try { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => ok(); } catch { ok(); } });
