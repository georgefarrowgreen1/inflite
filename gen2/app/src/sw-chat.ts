// A notice about a chat, as this device has been told to show it. What's sent holds a name and never a word of what was said, since InFlite can't read it. When this device's
// choice is "Names and words", the words are fetched and opened here, with the keys it keeps; when it's "Neither", not even the name is shown. The choice is made in Settings, Chats.
//
// It's the service worker's (public/sw.js, which runs it for these notices, with ./sw-icon.ts for the number on the icon, and with ./sw-share.ts for what's shared from another app), so there may be no page open. It only reads: nothing's written down, and no word leaves
// this file but in the notice itself. Anything it can't be sure of in time (whose words they are, who's in the group, what InFlite has) leaves the notice as it was sent.
import { listAgrees, mineOf, openKept, openKeys, openTo, openWas, type InIt, type List, type Mine, type NewWrap, type Sealed } from '@inflite/crypto';
import type { AnswerOf, ChatPerson, ChatRow, Said } from '@inflite/contract';
import type { Body } from './chat/index.ts';
import type { Groups } from './chat/groups.ts';
import type { ChatDb, Kept } from './chat/store.ts';
import { inShort } from './chat/body.ts';
import { aboutOf, opener } from './chat/open.ts';
import { NO_KEYS, type Keys, type ListSaid } from './chat/trust.ts';
import { ICON, ICONS, type IconNote } from './parts/icon-count.ts';
import { tidied } from './parts/shared-here.ts';
import { LONG, goneBy, type Gone } from '@inflite/client/away.ts';
import { iconOf, type IconDeps } from './sw-icon.ts';
import { takeIn } from './sw-share.ts';

/** What's sent, as services/live/src/push.ts packs it. `chat`: which one it's from, and only on something that was said there. */
export interface Sent { title?: string; body?: string; url?: string; tag?: string; chat?: string }
/** "Names and words", "Names only", "Neither". Settings keeps it as `chat.show`, and nothing kept there means names. */
export type Shows = 'words' | 'names' | 'none';
/** Whatever's kept here, by what it's called. */
export interface Reads { get(table: string, key: string): Promise<unknown>; end(): void }
export interface NoticeDeps {
  /** This device's own store, and Chat's for an account: null when there isn't one. Neither's ever made by looking. */ app(): Promise<Reads | null>; chats(account: string): Promise<Reads | null>;
  /** the newest of what's been said in a chat */ newest(chat: string, limit: number, signal: AbortSignal): Promise<AnswerOf<'chat.older'>>; pause(ms: number): Promise<unknown>;
}
/** How long the words may take: an iPhone gives a notice little more before it says something of its own. And how much of what's been said is asked for. */
export const SOON = 3000, SOME = 5;
/** How many it's about. What's sent says so in its words and nowhere else, and only InFlite knows: this device may not have heard yet what's been read on another. */
const howMany = (m: Sent) => Number(/(\d+) (?:new )?messages$/.exec(m.body ?? '')?.[1] ?? 1);
/** What there is to say with no name in it, for each of what services/chat/src/tell.ts sends. */
const nameless = (m: Sent): Sent => ({ ...m, title: 'InFlite', body: m.chat ? howMany(m) > 1 ? `You have ${howMany(m)} new messages` : 'You have a new message' : m.tag?.startsWith('ask ') ? 'Someone wants to chat' : 'There’s something new in your chats' });

/* ---- what was said ---- */
const SHARED: Record<NonNullable<Body['card']>['is'], string> = { event: 'Shared an event', times: 'Asked when you’re free', note: 'Shared a note', place: 'Shared a place', item: 'Shared something' };
/** (letters that turn others round, or begin a line, could make somebody's words look like somebody else's) */
const plain = (s: string) => s.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').replace(/\p{Bidi_Control}/gu, '').trim();
const saidIn = (b: Body) => plain(!b.t && !b.files?.length && b.card ? SHARED[b.card.is] : inShort(b)), first = (name: string) => plain(name).split(' ')[0]!;

/** The account key's own, kept by session.ts: locked to a private key that this browser won't give up. */
interface Here { wrap: NewWrap; privateKey: CryptoKey; sealed: Sealed[] }
/** This person's Chat keys on this device, the one in use first. */
async function keysOf(here: Here): Promise<Mine[]> {
  const ak = await openTo(here.wrap, here.privateKey), { chat, box, second } = await openKeys(ak, here.sealed), was = await openWas(ak, here.sealed).catch(() => ({ box: [], kem: [] })), kems = [...(second ? [second.seed] : []), ...was.kem];
  const all = await Promise.all([chat, box, ...was.box].map((p) => mineOf(p, kems))); return all.filter((m, i) => all.findIndex((x) => x.key === m.key) === i);
}
/** What the chat's notice says with the words in it: those it's about, oldest first, and how many there were when they aren't all here; or, when it's for something said to this person by name, only
 *  that. Null: it can't be told. */
async function words(d: NoticeDeps, app: Reads, account: string, m: Sent & { chat: string }, signal: AbortSignal): Promise<string | null> {
  const here = await app.get('keys', `${account} device`) as Here | undefined, db = here && await d.chats(account); if (!db) return null;
  try {
    const [c, theirs, list, mine, { said }] = await Promise.all([db.get('chats', m.chat) as Promise<ChatRow | undefined>, db.get('kept', 'keys') as Promise<Kept | undefined>, db.get('kept', `list:${m.chat}`) as Promise<Kept | undefined>, keysOf(here), d.newest(m.chat, SOME, signal)]);
    if (!c || !theirs?.box) return null; const group = c.kind === 'group', of = <T>(k: Kept) => openKept<T>(mine, k.name, k.version, k.box), keys = await of<Keys>(theirs), held = group ? list?.box ? await of<List>(list) : null : undefined; if (held === null) return null;
    // (a chat of two is only ever with whoever it began with, as chat/groups.ts has it)
    const pair = !group && list?.box ? await of<List>(list) : null, with_ = pair ? pair.all.map((p) => p.account) : c.people.filter((p) => p.account !== account).slice(0, 1).map((p) => p.account);
    const people = new Map((await Promise.all([...new Set([...c.people.map((p) => p.account), ...said.map((s) => s.by)])].map((a) => db.get('people', a) as Promise<ChatPerson | undefined>))).flatMap((p) => p ? [[p.account, p] as const] : []));
    // (opened as the app opens it, chat/open.ts, by the keys and the list this device had when it was last looked at. Nobody new is taken on trust here)
    const lists = new Map<string, ListSaid | undefined>(), isIn = (by: InIt) => group ? !!held?.all.some((p) => p.account === by.account || p.key === by.key) : by.account === account || with_.includes(by.account);
    const g = { start: async () => {}, keys: { peek: () => keys ?? NO_KEYS }, row: (id: string) => id === c.id ? c : undefined, person: (a: string) => people.get(a), was: async (_c: string, _at: string, by: InIt) => isIn(by), says: async (s: Said, l: ListSaid | undefined) => { lists.set(s.id, l); } } as unknown as Groups;
    const open = opener({ db: { get: db.get, all: async () => [], page: async () => [] } as unknown as ChatDb, account, me: async () => mine, groups: g });
    /** What one says, and in a group who by. */
    const one = async (s: Said): Promise<{ t: string; who: string } | null> => {
      const o = await open.said(s); if (!('body' in o)) return null; if (held && s.form !== 1 && !await listAgrees(held, aboutOf(s) as Parameters<typeof listAgrees>[1], { account: s.by, key: s.key! }, lists.get(s.id))) return null;
      const t = saidIn(o.body), who = first(people.get(s.by)?.name ?? ''); return t && (who || !group) ? { t, who } : null;
    };
    const those = said.filter((s) => s.chat === c.id && s.by !== account && !s.note).sort((a, b) => a.at < b.at ? 1 : -1), named = new URL(m.url ?? '', 'https://in.example').searchParams.get('at');
    // (that it's to them is worth keeping: "Tom mentioned you: can you bring the tent?")
    if (named) { const s = those.find((x) => x.id === named), o = s && await one(s); return o ? group && m.body ? `${m.body}: ${o.t}` : o.t : null; }
    // (one that's been taken back since still counts, or an earlier one would be shown in its place as if it were new)
    const n = howMany(m), lines: string[] = []; for (const s of those.slice(0, n)) { if (s.back) continue; const o = s.at > c.mine.read ? await one(s) : null; if (!o) break; lines.unshift(group ? `${o.who}: ${o.t}` : o.t); }
    return !lines.length ? null : [...(lines.length < n && m.body ? [m.body] : []), ...lines].join('\n');
  } finally { db.end(); }
}

/** What to show for a notice that's come: the same one, with more in it or less. It never throws, and never takes longer than SOON. */
export const noticeOf = (d: NoticeDeps) => async (m: Sent): Promise<Sent> => {
  // (until this device's choice is known it may be to show no name)
  let now = nameless(m); const late = new AbortController(), go = async () => {
    const app = await d.app(); if (!app) return;
    try {
      const account = await app.get('meta', 'account') as string | undefined, shows = account && (await app.get('keys', `${account} chat.show`) as Shows | undefined ?? 'names'); if (!account || shows === 'none') return; now = m;
      // (they've said, for all their devices, that a notice shouldn't say who it's from: then it doesn't say what they said, either)
      // (nor are the words opened, with what's kept here, once it's 30 days since InFlite said who this is: what it sent is all that's shown)
      const sure = await app.get('meta', 'sure') as number | undefined; if (sure && goneBy(sure, await app.get('meta', 'gone') as Gone | undefined, Date.now()).ms >= LONG) return;
      if (shows === 'words' && m.chat && m.title !== 'InFlite') { const body = await words(d, app, account, { ...m, chat: m.chat }, late.signal); if (body && !late.signal.aborted) now = { ...m, body }; }
    } finally { app.end(); }
  };
  await Promise.race([go().catch(() => {}), d.pause(SOON)]); late.abort(); return now;
};

/* ---- in the worker ---- */
/** A store that's here, only to be read. It's let go of at once if it's being taken away, as when somebody signs out. */
const reads = (name: string): Promise<Reads & { all(table: string): Promise<unknown[]> } | null> => new Promise((ok) => {
  const r = indexedDB.open(name); r.onupgradeneeded = () => { r.transaction!.abort(); }; r.onerror = (e) => { e.preventDefault(); ok(null); };
  r.onsuccess = () => { const db = r.result; db.onversionchange = () => db.close(); const one = <T>(t: string, ask: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((yes, no) => { const q = ask(db.transaction(t).objectStore(t)); q.onsuccess = () => yes(q.result); q.onerror = () => no(q.error); });
    ok({ end: () => db.close(), get: (t, k) => one(t, (s) => s.get(k)), all: (t) => one(t, (s) => s.getAll()) }); };
});
/** `chat.older`'s address, written out: the list of them all is longer than the rest of this. (A test holds the two together) */
export const newestAt = (chat: string, limit: number) => `/v2/chats/${encodeURIComponent(chat)}/said?limit=${limit}`;
(globalThis as { chatNotice?: ReturnType<typeof noticeOf> }).chatNotice = noticeOf({
  app: () => reads('inflite2'), chats: (account) => reads(`inflite2-chat-${account}`), pause: (ms) => new Promise((ok) => { setTimeout(ok, ms); }),
  async newest(chat, limit, signal) { const r = await fetch(newestAt(chat, limit), { credentials: 'same-origin', headers: { accept: 'application/json' }, signal }); if (!r.ok) throw new Error(String(r.status)); return r.json(); },
});
/** Whoever this device has as signed in. */
const whose = async (): Promise<string | undefined> => { const db = await reads('inflite2'); try { return await db?.get('meta', 'account') as string | undefined; } finally { db?.end(); } };
(globalThis as { iconNow?: ReturnType<typeof iconOf> }).iconNow = iconOf({
  async note() { const r = await caches.match(ICON, { cacheName: ICONS }); return r ? await r.json() as IconNote : null; },
  async keep(n) { const c = await caches.open(ICONS); if (n) await c.put(ICON, new Response(JSON.stringify(n))); else await c.delete(ICON); },
  async held(account) {
    const db = await reads(`inflite2-chat-${account}`); if (!db) return null;
    try { const [seq, chats, out] = await Promise.all([db.get('meta', 'seq') as Promise<{ v: number } | undefined>, db.all('chats'), db.all('out')]); return seq ? { seq: seq.v, chats, out } as Awaited<ReturnType<IconDeps['held']>> : null; } finally { db.end(); }
  },
  async ask(path, who, signal) { const r = await fetch(path, { credentials: 'same-origin', headers: { accept: 'application/json', 'x-account': who }, signal }); if (r.status === 401) return null; if (!r.ok) throw new Error(String(r.status)); return r.json(); },
  async put(n) { const { setAppBadge, clearAppBadge } = navigator; if (n === 0) await clearAppBadge?.call(navigator); else await (n === null ? setAppBadge?.call(navigator) : setAppBadge?.call(navigator, n)); },
  whose, now: Date.now, pause: (ms) => new Promise((ok) => { setTimeout(ok, ms); }),
});
const worker = globalThis as { takeShare?: ReturnType<typeof takeIn>; tidyShare?: () => Promise<void> };
worker.takeShare = takeIn({ whose, now: Date.now, own: globalThis.location?.origin, async room() { const e = await navigator.storage?.estimate?.().catch(() => undefined); return e?.quota ? e.quota - (e.usage ?? 0) : Infinity; } }); worker.tidyShare = () => tidied(Date.now());
