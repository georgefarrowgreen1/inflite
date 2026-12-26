// Where files are kept on this device: a database of their own, beside the main one, so that a big file never holds that up
// and signing out takes it away whole. Everything in it says whose it is, in its key.
//   kept    what's here and why. Never the bytes, so all of it can be read at once
//   bytes   the files themselves, under the same key; and those still to go up, under theirs
//   going   files added here that InFlite hasn't got yet (files-going.ts)
export type Shelf = 'kept' | 'bytes' | 'going';
/** Without `put`, it's deleted. */
export interface Put { in: Shelf; key: string; put?: unknown }
export interface FilesDb {
  get<T>(s: Shelf, key: string): Promise<T | undefined>;
  /** everything of theirs, or everyone's */
  all<T>(s: Shelf, who?: string): Promise<[string, T][]>;
  /** only what there is, by its key */
  keys(s: Shelf, who?: string): Promise<string[]>;
  /** all of them or none. `sure`: it's on the disk itself by the time it's answered, as what's to be deleted after that needs */
  write(all: Put[], sure?: boolean): Promise<void>;
  /** the whole of it, and nothing's written again until `open`: a tab that was half way through something mustn't bring it back */
  destroy(): Promise<void>; open(): void;
}
/** The public half of what opens somebody's own, kept in the main database while they're in, under whose it is. What they haven't sent is locked to it once somebody else is. */
export const LOCK = 'lock';
export const keyFor = (who: string, id: string) => `${who} ${id}`;
export const FILES = 'inflite2-files';
const rangeOf = (who?: string) => who ? IDBKeyRange.bound(`${who} `, `${who} \uffff`) : undefined;
const SHELVES: Shelf[] = ['kept', 'bytes', 'going'], DAY = 864e5;
const shutNow = () => new DOMException('signed out', 'AbortError');

const asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export function browserFiles(name = FILES): FilesDb {
  let opening: Promise<IDBDatabase> | null = null, at: IDBDatabase | null = null, shut = false; const close = () => { at?.close(); opening = at = null; };
  const db = () => opening ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const s of SHELVES) r.result.createObjectStore(s); };
    // (the only thing that wants another version is another tab deleting it: nobody's signed in there any more)
    r.onsuccess = () => { const d = r.result; if (shut) { d.close(); no(shutNow()); return; } at = d; d.onclose = () => { opening = at = null; }; d.onversionchange = () => { shut = true; close(); }; ok(d); };
    r.onerror = () => { opening = null; no(r.error); };
  });
  // (a phone may close the connection while the app's in the background: once more, on a new one)
  const using = async <T>(go: (d: IDBDatabase) => Promise<T>): Promise<T> => { for (let i = 0; ; i++) { if (shut) throw shutNow(); try { return await go(at ?? await db()); } catch (e) { if (i || (e as Error).name !== 'InvalidStateError') throw e; opening = at = null; } } };
  return {
    get: (s, k) => using((d) => asked(d.transaction(s).objectStore(s).get(k))),
    all: (s, who) => using(async (d) => { const t = d.transaction(s).objectStore(s), of = rangeOf(who), [k, v] = await Promise.all([asked(t.getAllKeys(of)), asked(t.getAll(of))]); return k.map((x, i) => [String(x), v[i]]); }),
    keys: (s, who) => using(async (d) => (await asked(d.transaction(s).objectStore(s).getAllKeys(rangeOf(who)))).map(String)),
    write: (all, sure) => !all.length ? Promise.resolve() : using((d) => new Promise<void>((ok, no) => {
      const tx = d.transaction([...new Set(all.map((x) => x.in))], 'readwrite', sure ? { durability: 'strict' } : undefined); tx.oncomplete = () => ok();
      // (not as soon as one of them fails, when it doesn't say yet that it's for want of room)
      tx.onabort = () => no(tx.error ?? new Error('not kept'));
      for (const x of all) if (x.put === undefined) tx.objectStore(x.in).delete(x.key); else tx.objectStore(x.in).put(x.put, x.key); tx.commit?.();
    })),
    destroy: () => { shut = true; close(); return new Promise((ok) => { try { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = () => ok(); } catch { ok(); } }); },
    open: () => { shut = false; },
  };
}
/** In this page's memory, for a test. `room.left` is how much more it'll take before it's full. */
export function memoryFiles(room = { left: Infinity }): FilesDb & { shelves: Record<Shelf, Map<string, unknown>> } {
  const shelves: Record<Shelf, Map<string, unknown>> = { kept: new Map(), bytes: new Map(), going: new Map() }; let shut = false; const size = (v: unknown) => v instanceof Blob ? v.size : 0, may = () => { if (shut) throw shutNow(); };
  return {
    shelves, get: async (s, k) => { may(); return shelves[s].get(k) as never; }, all: async (s, who) => { may(); return [...shelves[s]].filter(([k]) => !who || k.startsWith(`${who} `)) as never; },
    keys: async (s, who) => { may(); return [...shelves[s].keys()].filter((k) => !who || k.startsWith(`${who} `)); },
    write: async (all) => {
      may(); const need = all.reduce((n, x) => n + size(x.put) - size(shelves[x.in].get(x.key)), 0); if (need > room.left) throw new DOMException('full', 'QuotaExceededError'); room.left -= need;
      for (const x of all) if (x.put === undefined) shelves[x.in].delete(x.key); else shelves[x.in].set(x.key, x.put);
    },
    destroy: async () => { shut = true; for (const s of SHELVES) shelves[s].clear(); }, open: () => { shut = false; },
  };
}

/** Their sign-in here has ended. On purpose, all of it goes. Otherwise nothing of theirs stays to be read but what InFlite hasn't got yet, and
 *  which files they'd asked for, so that both are as they were when they come back. Gives whether anything's left. */
export async function left(db: FilesDb, who: string, how: 'on purpose' | 'ended'): Promise<boolean> {
  const [kept, bytes, going] = await Promise.all([db.all<{ want?: string }>('kept', who), db.keys('bytes', who), db.keys('going', who)]), stay = new Set(how === 'ended' ? going : []);
  await db.write([...bytes.flatMap((key): Put[] => stay.has(key) ? [] : [{ in: 'bytes', key }]), ...going.flatMap((key): Put[] => stay.has(key) ? [] : [{ in: 'going', key }]),
    // (no name either, and no word of what was in it)
    ...kept.map(([key, r]): Put => how === 'ended' && r.want ? { in: 'kept', key, put: { ...r, file: undefined, size: 0, title: '' } } : { in: 'kept', key })]);
  // (somebody else's, not sent yet, are still theirs)
  const some = (await db.keys('going')).length + (await db.keys('kept')).length; if (!some) await db.destroy(); return some > 0;
}
/** Takes away the note that says to look here from a shelf with nothing on it, anybody's. (Then it's looked at once more: another tab may
 *  have put something there, and what's still to go up mustn't be forgotten) */
export async function marks(db: FilesDb, note: { set(what: 'kept' | 'going', on: boolean): void }): Promise<void> {
  for (const s of ['kept', 'going'] as const) if (!(await db.all(s)).length) { note.set(s, false); if ((await db.all(s)).length) note.set(s, true); }
}
/** How long a file that can't be locked away waits here for whoever added it. */
export const MONTH = 30 * DAY;
/** What stays of one that couldn't wait any longer: that there was one, and when, so that they're told. */
export const lostOf = <T extends { at: number }>(g: T) => ({ ...g, name: '', mime: '', size: 0, to: {}, up: undefined, etags: undefined, lost: true });
/** Somebody's signed in: what anyone else kept here goes, except what they hadn't sent. That's locked away for them (left-files.ts) when there's something of
 *  theirs here to lock it to, which `lockable` says; when there isn't, it waits a month, shown to nobody, and then only word of it does. */
export async function cameIn(db: FilesDb, who: string, now: number, lockable: (account: string) => Promise<boolean> = async () => false): Promise<void> {
  const others = (k: string) => !k.startsWith(`${who} `), going = (await db.all<{ at: number; lost?: true }>('going')).filter(([k]) => others(k)), waits = new Set(going.map(([k]) => k)), w: Put[] = [];
  for (const [key, g] of going) if (!g.lost && now - g.at >= MONTH && !await lockable(key.split(' ', 1)[0]!)) { waits.delete(key); w.push({ in: 'going', key, put: lostOf(g) }); }
  await db.write([...w, ...(await db.keys('kept')).flatMap((key): Put[] => others(key) ? [{ in: 'kept', key }] : []), ...(await db.keys('bytes')).flatMap((key): Put[] => others(key) && !waits.has(key) ? [{ in: 'bytes', key }] : [])]);
}

/** This browser's own. */
export const files = browserFiles();
/** What's locked away in it for people who aren't here (left-files.ts), in a database by itself: nothing that sends files, of whatever age, finds it. */
export const lockedAway = browserFiles('inflite2-files-locked');
/** Their sign-in here has ended (`left`). What's locked is as good where it is, unless it was on purpose: then it goes as well. Gives whether anything's left but that. */
export async function gone(who: string, how: 'on purpose' | 'ended'): Promise<boolean> {
  if (how === 'on purpose') { lockedAway.open(); await dropLocked(lockedAway, who).catch(() => {}); } files.open(); return left(files, who, how);
}
/** Lets go of everything locked for them, or of one file; and of the whole database when that was the last. */
export async function dropLocked(db: FilesDb, who: string, id?: string): Promise<void> {
  const at = id && keyFor(who, id), of = (k: string) => !at || k === at || k.startsWith(`${at} `);
  await db.write((await Promise.all((['going', 'bytes'] as const).map(async (s) => (await db.keys(s, who)).filter(of).map((key): Put => ({ in: s, key }))))).flat()); if (!id && !(await db.keys('going')).length && !(await db.keys('bytes')).length) await db.destroy();
}
/** How many files are locked away for them. */
export const lockedFor = async (db: FilesDb, who: string): Promise<number> => (await db.keys('going', who)).length;
/** They're back, and what was never finished being locked is as it was; of what was, only the locked copy counts. Before anything of theirs is sent. */
export async function tidyOwn(db: FilesDb, away: FilesDb, who: string): Promise<void> {
  const rows = new Set(await db.keys('going', who)), bytes = new Set(await db.keys('bytes', who)), whole = new Set(await away.keys('going', who)), begun = new Set((await away.keys('bytes', who)).map((k) => k.slice(0, k.lastIndexOf(' '))));
  for (const key of new Set([...whole, ...begun])) { const id = key.slice(who.length + 1); if (rows.has(key) && (bytes.has(key) || !whole.has(key)) || !whole.has(key)) await dropLocked(away, who, id); else if (rows.has(key)) await db.write([{ in: 'going', key }]); }
}
