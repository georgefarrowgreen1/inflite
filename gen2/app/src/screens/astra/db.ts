// What Astra keeps on this device: a database of its own, inflite2-astra, apart from everything else here. When a sign-in runs out that's emptied and this isn't, as
// a ride goes on. Every key is a list that ends with whose it is, and nobody else's is ever read. Only signing out on purpose takes it away (./left.ts).
//
//   const mine = await openMine(account);   whose it is, and what this device is called in their career
//   await mine.change([['garage']], ([was]) => [[['garage'], now]])   read and written in one go, and on the disk before it answers
import { newId } from '@inflite/client';

/** Without whose it is, which is added here. */
export type Name = readonly string[];
/** What's to be written. Undefined takes it away. */
export type Writes = readonly (readonly [Name, unknown])[];
export interface AstraDb {
  /** false: this window forgets it when it's closed. */ lasting: boolean;
  get(key: Name): Promise<unknown>; keys(): Promise<Name[]>;
  /** All of it or none, with nobody between the reading and the writing. It's worked out again if it has to be tried twice. */
  change(keys: readonly Name[], to: (had: unknown[]) => Writes): Promise<void>;
}
export interface Mine {
  account: string; device: string; lasting: boolean;
  get<T>(name: Name): Promise<T | undefined>;
  /** Refused with GONE once this account's things have been taken off this device: whoever's writing stops there. */
  change<T extends unknown[]>(names: readonly Name[], to: (had: T) => Writes): Promise<void>;
}
export const NAME = 'inflite2-astra', GONE = 'that isn’t here any more';
const STORE = 'kept', text = (k: Name) => JSON.stringify(k);

export function memoryAstra(): AstraDb {
  const all = new Map<string, unknown>(), get = (k: Name) => structuredClone(all.get(text(k)));
  return { lasting: false, get: async (k) => get(k), keys: async () => [...all.keys()].map((k) => JSON.parse(k) as string[]), change: async (keys, to) => { for (const [k, v] of structuredClone(to(keys.map(get)))) if (v === undefined) all.delete(text(k)); else all.set(text(k), v); } };
}
/** A browser's own, made when it's first asked something. */
export function browserAstra(name = NAME): AstraDb {
  let open: Promise<IDBDatabase> | null = null; const shut = () => { open = null; };
  const db = () => open ??= new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore(STORE); }; r.onsuccess = () => { const d = r.result; d.onclose = shut; d.onversionchange = () => { d.close(); shut(); }; ok(d); }; r.onerror = () => no(r.error); }).catch((e: unknown) => { shut(); throw e; });
  // (a phone may shut it while the app's in the background: once more, on a new one)
  const using = async <T>(go: (d: IDBDatabase) => Promise<T>): Promise<T> => { try { return await go(await db()); } catch (e) { if ((e as Error).name !== 'InvalidStateError') throw e; shut(); return go(await db()); } };
  const read = <T>(ask: (s: IDBObjectStore) => IDBRequest<T>) => using((d) => new Promise<T>((ok, no) => { const r = ask(d.transaction(STORE).objectStore(STORE)); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  return {
    lasting: true, get: (k) => read((s) => s.get(k as string[])), keys: () => read((s) => s.getAllKeys() as IDBRequest<any>),
    change: (keys, to) => using((d) => new Promise<void>((ok, no) => {
      // (strict: on the disk by the time it's done, so that a phone that dies loses nothing it was told is kept)
      const tx = d.transaction(STORE, 'readwrite', { durability: 'strict' }), s = tx.objectStore(STORE), had: unknown[] = keys.map(() => undefined); let left = keys.length, why: unknown;
      tx.oncomplete = () => ok(); tx.onabort = () => no(why ?? tx.error ?? new Error('not kept'));
      const write = () => { try { for (const [k, v] of to(had)) if (v === undefined) s.delete(k as string[]); else s.put(v, k as string[]); } catch (e) { why = e; tx.abort(); } };
      if (!left) return write(); keys.forEach((k, i) => { const r = s.get(k as string[]); r.onsuccess = () => { had[i] = r.result; if (!--left) write(); }; });
    })),
  };
}
const own = browserAstra(); let used: Promise<AstraDb> | null = null;
/** The one on this device, or this page's memory when there can't be one: the same one whoever asks. */
export const openAstraDb = (): Promise<AstraDb> => used ??= own.keys().then(() => own, () => memoryAstra());

/** This account's part of it. The device's name is made by chance and says nothing about it. */
export async function mineOf(db: AstraDb, account: string): Promise<Mine> {
  const HERE = ['here', account], key = (n: Name) => [...n, account]; let device = newId('key');
  await db.change([HERE], ([was]) => { const had = (was as { device?: string } | undefined)?.device; if (had) { device = had; return []; } return [[HERE, { device }]]; });
  return { account, device, lasting: db.lasting, get: async <T>(n: Name) => await db.get(key(n)) as T | undefined, change: (names, to) => db.change([HERE, ...names.map(key)], ([here, ...had]) => { if ((here as { device?: string } | undefined)?.device !== device) throw new Error(GONE); return to(had as Parameters<typeof to>[0]).map(([n, v]) => [key(n), v] as const); }) };
}
export const openMine = async (account: string): Promise<Mine> => mineOf(await openAstraDb(), account);
/** Takes everything of that account's away, and nobody else's. */
export async function forgetMine(db: AstraDb, account: string): Promise<void> {
  // (a ride in another tab may write between the looking and the taking. It can't once this has been round, so it's looked at again until there's nothing)
  for (let keys: Name[]; (keys = (await db.keys()).filter((k) => k.at(-1) === account)).length;) await db.change([], () => keys.map((k) => [k, undefined] as const));
}

/* ---- between tabs ---- */
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel(NAME) : null, heard = new Set<(account: string) => void>();
channel?.addEventListener('message', (e: MessageEvent<string>) => { for (const f of heard) f(e.data); }); (channel as { unref?(): void } | null)?.unref?.();
/** Something of theirs has changed here: every part of every page that shows it is told. */
export const changed = (account: string): void => { channel?.postMessage(account); for (const f of heard) f(account); };
export function onChanged(f: (account: string) => void): () => void { heard.add(f); return () => { heard.delete(f); }; }
