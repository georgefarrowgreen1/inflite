// What this device keeps of Chat: every chat and everything said in it, as it came, sealed. Words are never kept: they're opened when they're wanted and
// only ever in memory. It's a database of its own, so that nothing else kept here is tied to its shape, and each account has one (nameOf), so that nobody
// ever opens another's. Signing out deletes it, once what hasn't been sent has been counted with everything else's. A sign-in that ends by itself loses
// nothing: what's still to go waits there, sealed, until that person's back.
import { newId } from '@inflite/client';
import type { AnswerOf, ChatAsk, ChatMe, ChatPerson, ChatRow, LaterRow, MarkRow, Said } from '@inflite/contract';

export const nameOf = (account: string) => `inflite2-chat-${account}`, VERSION = 1;
/** Each table, what a row's found by, and what else it can be looked up by. Times are as InFlite sends them, so they sort as they are. */
export const TABLES = {
  chats: { by: 'id' }, people: { by: 'account' }, said: { by: ['chat', 'at'], also: { id: 'id' } }, marks: { by: ['msg', 'by'] }, asks: { by: 'id' }, later: { by: 'id' }, kept: { by: 'name' },
  out: { by: 'turn' }, files: { by: 'id', also: { used: 'used' } }, meta: { by: 'k' },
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
export type Kept = AnswerOf<'chat.sync'>['kept'][number] & { mine?: true };
/** A file's bytes, sealed. The least recently opened go first when there's too much; one that's still to go up never does. */
export interface FileHere { id: string; chat: string; data: ArrayBuffer; size: number; /** when it was last opened, in ms */ used: number; out?: true }
export const MOST_FILES = 300 * 1024 * 1024;
/** `seq`: how far this device has followed. `back:<chat>`: how far back it has gone in one, or true once it has all of it. `bring`: what's come from the older Chat's own store here (bring.ts). */
export type Meta = { k: 'account'; v: string } | { k: 'seq'; v: number } | { k: 'me'; v: ChatMe } | { k: `back:${string}`; v: string | true } | { k: 'bring'; v: unknown };
export interface Rows { chats: ChatRow; people: ChatPerson; said: Said; marks: MarkRow; asks: ChatAsk; later: LaterRow; kept: Kept; out: Out; files: FileHere; meta: Meta }
export type KeyOf<T extends Table> = T extends 'said' ? [chat: string, at: string] : T extends 'marks' ? [msg: string, by: string] : string;
export type Write = { [T in Table]: { in: T; put: Rows[T] } | { in: T; drop: KeyOf<T> } | { in: T; clear: true } }[Table];

/** The same whether it's on the disk or, in a private window that has none, in memory. */
export interface ChatDb {
  /** false: it goes when the page does */ lasting: boolean;
  get<T extends Table>(t: T, key: KeyOf<T>): Promise<Rows[T] | undefined>;
  /** in order of what they're found by */ all<T extends Table>(t: T): Promise<Rows[T][]>;
  /** Part of a chat, oldest first: the newest `most` before a place in it, or the first `most` after one. With neither, the newest. */
  page(chat: string, o: { before?: string; after?: string; most: number }): Promise<Said[]>;
  /** by its id alone */ said(id: string): Promise<Said | undefined>;
  marksOn(ids: string[]): Promise<MarkRow[]>;
  /** All of them, in this order, or none. */ write(all: Write[]): Promise<void>;
  /** Hears what was written, after it was, in this tab or another. Gives a function that stops. */ heard(f: (all: Write[]) => void): () => void;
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
/** An id made here, so that there's one before there's a connection, and sending it again is the same thing said. */
export const newChatId = (of: 'cht' | 'msg' | 'mrk' | 'cfl'): string => `${of}_${newId('key')}`;

/** In memory: for a window that keeps nothing, and for tests. */
export function memoryChats(): ChatDb {
  const tables = Object.fromEntries(Object.keys(TABLES).map((t) => [t, new Map<string, unknown>()])) as Record<Table, Map<string, never>>, hearers = new Set<(all: Write[]) => void>(), copy = <T>(v: T): T => structuredClone(v);
  const keyed = (k: unknown) => Array.isArray(k) ? k.join('\n') : k as string, own = (t: Table, row: object) => { const by = TABLES[t].by; return keyed(typeof by === 'string' ? row[by as never] : by.map((x) => row[x as never])); };
  const all = <T extends Table>(t: T): Rows[T][] => [...tables[t]].sort(([a], [b]) => a < b ? -1 : 1).map(([, v]) => copy(v));
  return {
    lasting: false, get: async (t, k) => copy(tables[t].get(keyed(k))), all: async (t) => all(t),
    page: async (chat, { before, after, most }) => { const those = all('said').filter((s) => s.chat === chat && (before === undefined || s.at < before) && (after === undefined || s.at > after)); return after === undefined ? those.slice(-most) : those.slice(0, most); },
    said: async (id) => all('said').find((s) => s.id === id), marksOn: async (ids) => all('marks').filter((m) => ids.includes(m.msg)),
    async write(w) {
      const put = w.map(copy); for (const x of put) if ('clear' in x) tables[x.in].clear(); else if ('drop' in x) tables[x.in].delete(keyed(x.drop)); else tables[x.in].set(own(x.in, x.put), x.put as never);
      for (const f of hearers) f(copy(put));
    },
    heard(f) { hearers.add(f); return () => { hearers.delete(f); }; },
  };
}
