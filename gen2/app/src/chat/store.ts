// What this device keeps of Chat: every chat and everything said in it, as it came, sealed. Words are never kept: they're opened when they're wanted and
// only ever in memory. It's a database of its own, so that nothing else kept here is tied to its shape, and each account has one (nameOf), so that nobody
// ever opens another's. Signing out deletes it, once what hasn't been sent has been counted with everything else's. A sign-in that ends by itself loses
// nothing: what's still to go waits there, sealed, until that person's back.
import { newId } from '@inflite/client';
import type { AnswerOf, ChatAsk, ChatMe, ChatPerson, ChatRow, LaterRow, MarkRow, Said } from '@inflite/contract';

export const nameOf = (account: string) => `inflite2-chat-${account}`, VERSION = 1;
/** Each table, what a row's found by, and what else it can be looked up by. Times are as InFlite sends them, so they sort as they are. */
export const TABLES = {
  chats: { by: 'id' }, people: { by: 'account' }, said: { by: ['chat', 'at'], also: { id: 'id', fade: 'fade' } }, marks: { by: ['msg', 'by'] }, asks: { by: 'id' }, later: { by: 'id' }, kept: { by: 'name' },
  out: { by: 'turn' }, files: { by: 'id', also: { used: ['used', 'size'] } }, meta: { by: 'k' },
} as const;
export type Table = keyof typeof TABLES;

/* ---- what's waiting to go ---- */
/** A file that goes with something said. It's sealed already, under its own key, which is in the sealed words; its bytes are in `files` until it's up. */
export interface OutFile { id: string; size: number; once?: true; up?: true }
/** Why something isn't going. `key`: someone's has changed. `who`: the group's list doesn't match InFlite's. Both go by themselves once that's right.
 *  `no`: InFlite wouldn't have it, in its words, and it waits to be tried again or thrown away. */
export interface Trouble { why: 'key' | 'who' | 'no'; said?: string }
/** One thing done here that InFlite hasn't got. They go in turn within a chat. `box`: what's in it, sealed to oneself: it's sealed for the
 *  others as it goes, so that whoever has joined, and a key that's changed, are right by then. */
export type Doing =
  | { do: 'say'; box: string; files: OutFile[]; named?: string[]; answers?: string } | { do: 'edit'; box: string; settle?: true } | { do: 'back' } | { do: 'hide' }
  | { do: 'mark'; /** the mark's own id */ mark: string; /** without one, it's taken off */ box?: string; answer?: true } | { do: 'read'; upto: string } | { do: 'mine'; set: Mine }
  | { do: 'later'; box: string; files: OutFile[]; due: string; named?: string[]; /** the one it changes */ version?: number } | { do: 'drop' };
/** Someone's own way of having a chat: null puts one back. */
export interface Mine { pinned?: boolean; quiet?: string | 'always' | null; only?: 'named' | 'none' | null; again?: boolean }
/** `turn`: sorts in the order things were done, in every tab: the time, then something of its own (newTurn). `id`: the message, or for `read` and `mine` the chat. */
export type Out = { turn: string; chat: string; id: string; at: number; tries: number; /** not before, in ms */ next?: number; trouble?: Trouble } & Doing;

/* ---- the rest ---- */
/** Something kept for oneself: the keys (trust.ts), a group's list, a draft. `mine`: changed here, and not sent yet. */
export type Kept = AnswerOf<'chat.sync'>['kept'][number] & { mine?: true; /** the highest its number has been, where it's more than now */ top?: number; /** what another device has made of it since ours was changed: the two are to be put together (kept.ts) */ theirs?: { box: string; version: number }; /** the last few of ours that set off and weren't answered: one of them that comes back is no news of anybody's */ sent?: string[] };
/** A file's bytes, sealed. The least recently opened go first when there's too much; one that's still to go up never does, and "used" is put at Infinity for it, so that this is
 *  known of it without its bytes. */
export interface FileHere { id: string; chat: string; data: ArrayBuffer; size: number; /** when it was last opened, in ms */ used: number; out?: true; /** when it was made ready, for one that's to go up */ made?: number }
export const MOST_FILES = 300 * 1024 * 1024;
/** `seq`: how far this device has followed. `back:<chat>`: how far back it has gone in one, or true once it has all of it. `bring`: what's come from the older Chat's own store here (bring.ts). `back`: what's
 *  been put back there since (back.ts). `cleared`: when what's past its 30 days was last taken away, by this device's clock. */
export type Meta = { k: 'account'; v: string } | { k: 'seq'; v: number } | { k: 'me'; v: ChatMe } | { /** one to be seen once that's been asked for and hasn't been drawn yet, by its file, and when (once.ts) */ k: `once:${string}`; v: number } | { k: `back:${string}`; v: string | true } | { k: 'bring' | 'back'; v: unknown } | { k: 'cleared'; v: number };
export interface Rows { chats: ChatRow; people: ChatPerson; said: Said; marks: MarkRow; asks: ChatAsk; later: LaterRow; kept: Kept; out: Out; files: FileHere; meta: Meta }
export type KeyOf<T extends Table> = T extends 'said' ? [chat: string, at: string] : T extends 'marks' ? [msg: string, by: string] : string;
export type Write = { [T in Table]: { in: T; put: Rows[T] } | { in: T; drop: KeyOf<T> } }[Table] | { in: Table; clear: true };

/** The same whether it's on the disk or, in a private window that has none, in memory. */
export interface ChatDb {
  /** false: it goes when the page does */ lasting: boolean;
  get<T extends Table>(t: T, key: KeyOf<T>): Promise<Rows[T] | undefined>;
  /** in order of what they're found by */ all<T extends Table>(t: T): Promise<Rows[T][]>;
  /** Part of a chat, oldest first: the newest `most` before a place in it, or the first `most` after one. With neither, the newest. */
  page(chat: string, o: { before?: string; after?: string; most: number }): Promise<Said[]>;
  /** by its id alone */ said(id: string): Promise<Said | undefined>;
  /** those that fade */ fading(): Promise<Said[]>;
  marksOn(ids: string[]): Promise<MarkRow[]>;
  /** What files there are, without their bytes: the least recently opened first, and those still to go up last. */ filesHere(): Promise<{ id: string; used: number; size: number }[]>;
  /** All of them, in this order, or none. */ write(all: Write[]): Promise<void>;
  /** Hears what was written, after it was, in this tab or another (a file from another comes without its bytes). Gives a function that stops. */ heard(f: (all: Write[]) => void): () => void;
}
/** The store on this device. */
export interface ChatStore {
  /** This account's own. Anyone else's here is left as it is, and never read. (`meta.account` only says it's the right one.) */ open(account: string): Promise<ChatDb>;
  /** How many of this account's things haven't been sent, whether it's open or not: what signing out would lose. */ unsent(account: string): Promise<number>;
  /** Their sign-in ended by itself: all of it goes but what's still to be sent, which is `out`, the `files` that are still to go up, and what's `mine` in `kept`. */ ended(account: string): Promise<void>;
  /** They've signed out on purpose: takes all of theirs away. */ empty(account: string): Promise<void>;
}
let last = 0, nth = 0;
/** Several done in one moment, and any done after a clock's been put back, still sort in turn in this tab. */
export const newTurn = (now = last = Math.max(last, Date.now())): string => `${String(now).padStart(15, '0')}-${(nth++).toString(36).padStart(6, '0')}-${newId('key').slice(0, 8)}`;
/** An id made here, so that there's one before there's a connection, and sending it again is the same thing said. It's one the older Chat could have made, so that what goes back there (back.ts), and
 *  comes here again, is known for the same thing. */
export const newChatId = (of: 'cht' | 'msg' | 'mrk' | 'cfl'): string => `${of}_${crypto.randomUUID()}`;

/** What's still to go up is never the oldest. */
const right = (x: Write): Write => x.in === 'files' && 'put' in x && x.put.out && x.put.used !== Infinity ? { in: 'files', put: { ...x.put, used: Infinity } } : x;

/** In memory: for a window that keeps nothing, and for tests. */
export function memoryChats(): ChatDb {
  const tables = Object.fromEntries(Object.keys(TABLES).map((t) => [t, new Map<string, unknown>()])) as Record<Table, Map<string, never>>, hearers = new Set<(all: Write[]) => void>(), copy = <T>(v: T): T => structuredClone(v);
  const keyed = (k: unknown) => Array.isArray(k) ? k.join('\n') : k as string, own = (t: Table, row: object) => { const by = TABLES[t].by; return keyed(typeof by === 'string' ? row[by as never] : by.map((x) => row[x as never])); };
  const all = <T extends Table>(t: T): Rows[T][] => [...tables[t]].sort(([a], [b]) => a < b ? -1 : 1).map(([, v]) => copy(v));
  return {
    lasting: false, get: async (t, k) => copy(tables[t].get(keyed(k))), all: async (t) => all(t),
    page: async (chat, { before, after, most }) => { const those = all('said').filter((s) => s.chat === chat && (before === undefined || s.at < before) && (after === undefined || s.at > after)); return after === undefined ? those.slice(-most) : those.slice(0, most); },
    said: async (id) => all('said').find((s) => s.id === id), fading: async () => all('said').filter((s) => s.fade), marksOn: async (ids) => all('marks').filter((m) => ids.includes(m.msg)),
    filesHere: async () => all('files').sort((a, b) => a.used - b.used).map(({ id, used, size }) => ({ id, used, size })),
    async write(w) {
      const put = w.map((x) => copy(right(x))); for (const x of put) if ('clear' in x) tables[x.in].clear(); else if ('drop' in x) tables[x.in].delete(keyed(x.drop)); else tables[x.in].set(own(x.in, x.put), x.put as never);
      for (const f of hearers) f(copy(put));
    },
    heard(f) { hearers.add(f); return () => { hearers.delete(f); }; },
  };
}

/* ---- on the disk ---- */
const asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** Everything in a chat that's between two places in it. (A list sorts after any letters, so it's the end of anything.) */
const between = (chat: string, before?: string, after?: string) => IDBKeyRange.bound(after === undefined ? [chat] : [chat, after], [chat, before ?? []], after !== undefined, true);
/** What the other tabs are told: not a file's bytes, which they can read for themselves. */
const light = (all: Write[]): Write[] => all.map((x) => x.in === 'files' && 'put' in x ? { in: 'files', put: { ...x.put, data: new ArrayBuffer(0) } } : x);

/** `end`: nothing more's to be read or written with this one, whoever still has it, so that what's been taken away isn't made again. */
export function browserChats(name: string, idb: IDBFactory = indexedDB): ChatDb & { end(): void } {
  let over = false, open: Promise<IDBDatabase> | null = null, at: IDBDatabase | null = null; const shut = () => { open = at = null; }, hearers = new Set<(all: Write[]) => void>(), tell = (all: Write[]) => { for (const f of hearers) f(all); };
  const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel(name) : null; channel?.addEventListener('message', (e: MessageEvent<Write[]>) => tell(e.data));
  const db = () => open ??= new Promise<IDBDatabase>((ok, no) => {
    const r = idb.open(name, VERSION); r.onupgradeneeded = () => { for (const [t, { by, ...x }] of Object.entries(TABLES)) if (!r.result.objectStoreNames.contains(t)) { const s = r.result.createObjectStore(t, { keyPath: by as string | string[] }); for (const [k, v] of Object.entries('also' in x ? x.also : {})) s.createIndex(k, v as string | string[]); } };
    r.onsuccess = () => { const d = at = r.result; d.onclose = shut; d.onversionchange = () => { d.close(); shut(); }; ok(d); }; r.onerror = () => { shut(); no(r.error); };
  });
  // (a phone may close the connection while the app's in the background: once more, on a new one. While it's open, what's written has been handed over by the time this returns)
  const using = async <T>(go: (d: IDBDatabase) => Promise<T>): Promise<T> => { if (over) throw new Error('signed out'); try { return await go(at ?? await db()); } catch (e) { if ((e as Error).name !== 'InvalidStateError') throw e; shut(); return go(await db()); } };
  const table = (d: IDBDatabase, t: Table) => d.transaction(t).objectStore(t);
  const filesHere: ChatDb['filesHere'] = () => using((d) => new Promise((ok, no) => { const out: { id: string; used: number; size: number }[] = [], r = table(d, 'files').index('used').openKeyCursor(); r.onerror = () => no(r.error); r.onsuccess = () => { const c = r.result; if (!c) return ok(out); const [used, size] = c.key as [number, number]; out.push({ id: c.primaryKey as string, used, size }); c.continue(); }; }));
  return {
    lasting: true, end() { over = true; at?.close(); shut(); channel?.close(); hearers.clear(); }, get: (t, k) => using((d) => asked(table(d, t).get(k))), all: (t) => using((d) => asked(table(d, t).getAll())), said: (id) => using((d) => asked(table(d, 'said').index('id').get(id))), fading: () => using((d) => asked(table(d, 'said').index('fade').getAll())),
    page: (chat, { before, after, most }) => using(async (d) => {
      const s = table(d, 'said'), whole = between(chat, before, after); if (after !== undefined || most === Infinity) return asked(s.getAll(whole, most === Infinity ? undefined : most)) as Promise<Said[]>;
      // (back from the end, only by their places, to where these begin: then they're all read at once)
      const first = await new Promise<IDBValidKey | null>((ok, no) => { const r = s.openKeyCursor(whole, 'prev'); let there = most < 2; r.onerror = () => no(r.error); r.onsuccess = () => { const c = r.result; if (!c || there) return ok(c?.key ?? null); there = true; c.advance(most - 1); }; });
      return asked(s.getAll(first ? IDBKeyRange.bound(first, whole.upper, false, true) : whole)) as Promise<Said[]>;
    }),
    marksOn: (ids) => using(async (d) => { const s = table(d, 'marks'); return (await Promise.all(ids.map((id) => asked(s.getAll(IDBKeyRange.bound([id], [id, []])))))).flat() as MarkRow[]; }),
    filesHere,
    async write(all) {
      if (!all.length) return; const w = all.map(right), put = (w: Write[]) => using((d) => new Promise<void>((ok, no) => {
        const tx = d.transaction([...new Set(w.map((x) => x.in))], 'readwrite'); tx.oncomplete = () => ok(); tx.onabort = () => no(tx.error ?? new Error('not kept')); // (not at the error itself: what went wrong is only told by then)
        try { for (const x of w) { const s = tx.objectStore(x.in); if ('clear' in x) s.clear(); else if ('drop' in x) s.delete(x.drop); else s.put(x.put); } } catch (e) { tx.abort(); throw e; } tx.commit?.();
      }));
      try { await put(w); } catch (e) {
        // (the device is full: files that can be had again make way)
        const old = /Quota/.test((e as Error)?.name) ? (await filesHere()).flatMap((f): Write[] => f.used === Infinity ? [] : [{ in: 'files', drop: f.id }]) : []; if (!old.length) throw e; await put(old); await put(w);
      }
      tell(w); try { channel?.postMessage(light(w)); } catch { /* shut */ }
    },
    heard(f) { hearers.add(f); return () => { hearers.delete(f); }; },
  };
}

/** What would be lost with this account's store: what's to be sent, words being written, and keys somebody's agreed to or checked. (That something's been read isn't.) */
const lost = async (db: ChatDb) => (await db.all('out')).filter((o) => o.do !== 'read').length + new Set((await db.all('kept')).flatMap((k) => k.mine && k.box && /^(keys$|draft:|strip:)/.test(k.name) ? [k.name.split(':')[1]] : [])).size;
const readable: Table[] = ['chats', 'people', 'said', 'marks', 'asks', 'later', 'meta'];
/** What nobody signed in here may keep: all but what's still to go, which is sealed. False when that's nothing. */
async function onlyUnsent(db: ChatDb, account: string): Promise<boolean> {
  const kept = await db.all('kept'), files = await db.filesHere(), out = await db.all('out');
  await db.write([...readable.map((t): Write => ({ in: t, clear: true })), { in: 'meta', put: { k: 'account', v: account } }, ...kept.flatMap((k): Write[] => k.mine ? [] : [{ in: 'kept', drop: k.name }]), ...files.flatMap((f): Write[] => f.used === Infinity ? [] : [{ in: 'files', drop: f.id }])]);
  return out.length + kept.filter((k) => k.mine).length + files.filter((f) => f.used === Infinity).length > 0;
}
/** Whether there's one, without making one by looking. */
const isThere = (name: string, idb: IDBFactory) => new Promise<boolean>((ok) => {
  let made = false; try { const r = idb.open(name); r.onupgradeneeded = () => { made = true; r.transaction!.abort(); }; r.onsuccess = () => { r.result.close(); ok(!made); }; r.onerror = (e) => { e.preventDefault(); ok(false); }; } catch { ok(false); }
});
export function chatStore(idb: () => IDBFactory = () => indexedDB): ChatStore {
  /** Those open in this page, and those that are only ever here. */ const open = new Map<string, ChatDb & { end?(): void }>();
  const isHere = (account: string) => isThere(nameOf(account), idb()).catch(() => false);
  const had = async (account: string) => { const now = open.get(account); if (now && !now.lasting) return now; if (await isHere(account)) return now ?? browserChats(nameOf(account), idb()); now?.end?.(); open.delete(account); return null; };
  const empty = async (account: string) => { open.get(account)?.end?.(); open.delete(account); await new Promise<void>((ok) => { try { const r = idb().deleteDatabase(nameOf(account)); r.onsuccess = r.onerror = () => ok(); } catch { ok(); } }); };
  /** One that's only looked into is shut after. */
  const look = async <T>(account: string, none: T, go: (db: ChatDb) => Promise<T>): Promise<T> => { const db: Awaited<ReturnType<typeof had>> = await had(account); if (!db) return none; try { return await go(db); } finally { if (open.get(account) !== db) db.end?.(); } };
  /** One thing at a time with each account's: it isn't opened while it's being taken away. */ const turns = new Map<string, Promise<unknown>>();
  const next = <T>(account: string, go: () => Promise<T>): Promise<T> => { const mine = (turns.get(account) ?? Promise.resolve()).then(go, go); turns.set(account, mine.catch(() => {})); return mine; };
  return {
    open: (account) => next(account, async () => {
      const now = open.get(account); if (now) return now; let db: ChatDb & { end?(): void };
      // (some private windows have none, and what a newer version of the app has kept is left for it, as it is)
      let disk: typeof db | undefined; try { db = disk = browserChats(nameOf(account), idb()); await db.get('meta', 'account'); } catch { disk?.end?.(); db = memoryChats(); }
      open.set(account, db); await db.write([{ in: 'meta', put: { k: 'account', v: account } }]); return db;
    }),
    unsent: (account) => next(account, () => look(account, 0, lost)), empty: (account) => next(account, () => empty(account)),
    // (with nothing to go there's nothing to wait for either, so there's no store)
    ended: (account) => next(account, async () => { const some = await look(account, false, (db) => onlyUnsent(db, account)), now = open.get(account); if (now?.lasting) { now.end?.(); open.delete(account); } if (!some && now?.lasting !== false && await isHere(account)) await empty(account); }),
  };
}
/** This device's. */
export const chatsHere: ChatStore = chatStore();
