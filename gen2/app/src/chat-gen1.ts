// Chat as it is in the first generation: the same conversations, keys and drafts, through its own client run
// with no screen (/chats/roof/core.js, in a Worker). There's one of it, started when this file is first imported if that's
// where chats live (chat/home.ts), and it opens and seals every message on this device. Nothing here or in any InFlite 2 service sees a message's words.
//
//   standing.value    how things are; the words for each are in parts/talk.ts:
//                       opening   finding out
//                       ready     connected
//                       offline   what's on this device; anything sent waits
//                       locked    the account key isn't open here: openKey() asks for the passkey, then this starts by itself
//                       unset     there's no account key yet: setUpKey()
//                       other     the conversations are locked with an older key: bring(password)
//                       none      this account has no chats: there's no first generation beside it, or it isn't connected
//                       away      there are, but they can't be reached
//   rows.value        every chat, with its last line when this device has opened it; null until they're known
//   unread.value      how many messages nobody has looked at
//   newestIn(id, at)  what was said last, `at` its row's own. Nothing is marked as read
//   searchChats(q)    messages on this device
//   useChat(id)       the open chat, live. Only one is open at a time, and opening it marks it read
//   ask(method, …)    anything else the client can do (its header lists them). Throws CallFailed, ready to show
//   again()           has another go, after `away` or `none`
import { useEffect, useState } from 'preact/hooks';
import { computed, effect, signal, type Signal } from '@preact/signals';
import { held, home } from './chat/home.ts';
import { CallFailed, call, kept, load, me, online, refresh, writing } from './data.ts';
import type { Air, ChatView, Friend, Group, KeyWarn, Mine, Outgoing, Request, SearchHit, Standing, TalkRow } from './parts/talk.ts';

export const standing = signal<Standing>('opening');
export const rows = signal<TalkRow[] | null>(null), friends = signal<Friend[]>([]), groups = signal<Group[]>([]), requests = signal<Request[]>([]), air = signal<Air[]>([]), outgoing = signal<Outgoing[]>([]), keywarn = signal<KeyWarn>({ mine: false, friends: [] }), unread = signal(0), mine = signal<Mine | null>(null);
/** Whether there's a client to ask: connected, or working from what's on this device. */
export const live = signal(false);
const chats = new Map<string, Signal<ChatView | null>>(), typing = new Map<string, Signal<boolean>>();
const chatAt = (id: string) => { let s = chats.get(id); if (!s) chats.set(id, s = signal(null)); return s; }, typingAt = (id: string) => { let s = typing.get(id); if (!s) typing.set(id, s = signal(false)); return s; };

/* ---- asking it ---- */
const no = (message: string, code: 'cannot' | 'offline' | 'source_down' = 'cannot') => new CallFailed(code, message);
const AWAY = 'Chats can’t be reached just now. Try again in a minute.';
const WHY: Record<string, () => CallFailed> = {
  offline: () => no('That needs a connection. Try again when you have one.', 'offline'), trust: () => no('Their key has changed, so nothing’s sent until you’ve checked it’s them.'), failed: () => no('That didn’t go through. Try again.', 'source_down'),
};
type Answer = { id: number; ok: boolean; v?: unknown; why?: string; said?: string; t?: undefined } | { t: 'patch'; topic: string; data: unknown };
interface Core { ask<T>(m: string, a: unknown[]): Promise<T>; /** something hasn't been answered yet */ busy(): boolean; end(): void }
let core: Core | null = null;
export function ask<T = unknown>(method: string, ...a: unknown[]): Promise<T> { return core ? core.ask<T>(method, a) : Promise.reject(no(AWAY, 'source_down')); }
/** Everything as it is now, after something that changed it. Its client gives back the look it's already having, if it's having one, and that
 *  may have begun before the change: so it looks once more. */
export async function caughtUp(): Promise<void> { await ask('sync', {}).catch(() => {}); await ask('sync', {}).catch(() => {}); }

/** Its answers and its news. Everything's as it was when `ended`. */
function run(ended: () => void): Core {
  const w = new Worker('/chats/roof/core.js', { type: 'module' }), left = new Map<number, { ok(v: unknown): void; no(e: unknown): void }>(); let n = 0, over = false;
  const end = () => { if (over) return; over = true; w.terminate(); for (const x of left.values()) x.no(no(AWAY, 'source_down')); left.clear(); };
  w.onmessage = ({ data: m }: MessageEvent<Answer>) => {
    if (over) return; if (m.t === 'patch') return heard(m.topic, m.data); const x = left.get(m.id); if (!x) return; left.delete(m.id);
    if (m.ok) x.ok(m.v); else x.no(m.said ? no(m.said) : (WHY[m.why ?? ''] ?? (() => no('That can’t be done in this chat.')))());
  };
  w.onerror = (e) => { e.preventDefault(); if (!over) { end(); ended(); } };
  return { end, busy: () => left.size > 0, ask: (m, a) => over ? Promise.reject(no(AWAY, 'source_down')) : new Promise((ok, bad) => { const id = ++n; left.set(id, { ok: ok as (v: unknown) => void, no: bad }); w.postMessage({ id, m, a }); }) };
}
/** Lines are only sent for the rows on show, so those seen are kept while the row's still at the same message. */
const lines = new Map<string, { at: number; line: string }>();
function heard(topic: string, data: unknown) {
  const [name, id] = topic.split(':') as [string, string | undefined];
  if (name === 'chat' && id) { chatAt(id).value = data as ChatView | null; return; } if (name === 'typing' && id) { typingAt(id).value = !!(data as { on?: boolean } | null)?.on; return; }
  if (name === 'state') { const s = (data as { state: string }).state; if (s === 'ready' || s === 'offline') standing.value = s; else if (s === 'ended' || s === 'signin' || s === 'key') { if (looked) settle('away'); else void start(true); } return; }
  if (name === 'rows') rows.value = (data as TalkRow[] ?? []).map((r) => { if (r.line) lines.set(r.id, { at: r.at, line: r.line }); const had = lines.get(r.id); return !r.line && !r.flying && had?.at === r.at ? { ...r, line: had.line } : r; });
  else if (name === 'friends') befriended(data as Friend[] ?? []); else if (name === 'groups') groups.value = data as Group[] ?? []; else if (name === 'requests') requests.value = data as Request[] ?? []; else if (name === 'air') air.value = data as Air[] ?? [];
  else if (name === 'outbox') outgoing.value = data as Outgoing[] ?? []; else if (name === 'unread') unread.value = data as number ?? 0; else if (name === 'me') mine.value = data as Mine | null; else if (name === 'keywarn') keywarn.value = data as KeyWarn ?? { mine: false, friends: [] };
}

/** Someone new, or gone: whose page is whose is worked out from a list of friends that's kept for a while, so that's asked for again. */
function befriended(now: Friend[]) {
  const ids = (all: Friend[]) => all.map((f) => f.id).sort().join(), had = known; friends.value = now; known = ids(now); if (had === undefined || had === known) return;
  void call('people.list', { query: { friends: 'new' } }).then(() => refresh((n) => n.startsWith('people.')), () => {});
}
let known: string | undefined;

/* ---- starting it ---- */
interface Session { token: string; me: { id: string; pub?: unknown }; priv: CryptoKey; pub: JsonWebKey }
/** The client's own store on this device, as chats/roof/idb.js opens it. */
const store = () => new Promise<IDBDatabase>((ok, bad) => { const r = indexedDB.open('inflight', 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); r.onblocked = () => bad(new Error('blocked')); });
async function stored<T>(go: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const db = await store(); try { return await new Promise<T>((ok, bad) => { const t = db.transaction('kv', 'readwrite'), r = go(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => bad(t.error); }); } finally { db.close(); } }
const point = (k: unknown): { x?: string; y?: string } => { try { return (typeof k === 'string' ? JSON.parse(k) : k) as { x?: string; y?: string } ?? {}; } catch { return {}; } };

type Found = { me: Session['me'] & Record<string, unknown>; blocked?: Blocked[] } | 'none' | 'away' | 'offline';
/** Whose chats these are. The front door asks as this person; no sign-in of the first generation's is ever on this page. */
async function whose(): Promise<Found> {
  let r: Response; try { r = await fetch('/gen1/api/pigeon/sync?quiet=1', { headers: { accept: 'application/json' } }); } catch { return 'offline'; }
  if (r.status === 401 || r.status === 404) return 'none'; if (!r.ok) return 'away'; const d = await r.json().catch(() => null) as Exclude<Found, string> | null; return d?.me?.id ? d : 'away';
}
/** `looked`: this one was started from what's true now, not from what was kept. */
let turn = 0, tries = 0, looked = false, later: ReturnType<typeof setTimeout> | undefined;
function stop() { turn++; clearTimeout(later); core?.end(); core = null; live.value = false; }
function forget() { known = undefined; rows.value = null; mine.value = null; unread.value = 0; for (const s of [friends, groups, requests, air, outgoing]) s.value = []; keywarn.value = { mine: false, friends: [] }; for (const s of chats.values()) s.value = null; lines.clear(); }
/** `anew`: what's kept on this device didn't do, so it's all looked up again. */
async function start(anew = false): Promise<void> {
  stop(); looked = false; const now = turn, who = me.peek(); if (!who || home.peek() !== 'gen1') return; const still = () => now === turn && me.peek()?.account === who.account;
  if (rows.peek() === null) standing.value = 'opening';
  try {
    // (this account's client has been here before: it starts from what it kept, with a connection or without)
    const had = anew ? undefined : await kept.get<{ id: string }>('chat'), was = had && await stored<Session | undefined>((s) => s.get('session')).catch(() => undefined); if (!still()) return;
    if (had && was?.priv && was.me?.id === had.id) return await begin(still);
    // (an account that isn't connected to the first generation has no chats: it's only asked again when someone presses for it)
    const found = anew || who.has.gen1 ? await whose() : 'none'; if (!still()) return; if (typeof found === 'string') return settle(found);
    const session = await load.quietly(() => import('./session.ts')), key = await session.lookForKey(); if (!still()) return;
    if (key !== 'open') { settle(key === 'none' ? 'unset' : 'locked'); const off = session.keyState.subscribe((k) => { if (!still()) queueMicrotask(() => off()); else if (k === 'open') { queueMicrotask(() => off()); void start(true); } }); return; }
    const { chat, chatJwk: { kty, crv, x, y } } = await session.account(), theirs = point(found.me.pub); if (!still()) return; if (theirs.x !== x || theirs.y !== y) return settle('other');
    // (the front door puts the real sign-in on every request and drops this one, which says only that there is one)
    await stored((s) => s.put({ token: 'the-front-door-has-it', me: found.me, priv: chat.privateKey, pub: { kty, crv, x, y } } as Session, 'session'));
    // (gone while it was being put away: what's emptied as they go may have been before it, and it's the way into their chats)
    if (me.peek()?.account !== who.account) { if ((await stored<Session | undefined>((s) => s.get('session')))?.me?.id === found.me.id) await stored((s) => s.delete('session')); return; }
    await kept.set('chat', { id: found.me.id }); looked = true; if (still()) await begin(still);
  } catch { if (still()) settle(online.peek() ? 'away' : 'offline'); }
}
async function begin(still: () => boolean) {
  const c = core = run(() => { if (still()) settle('away'); }); const { protocol } = await c.ask<{ protocol: number }>('hello', [1]); if (!still()) return; if (protocol !== 1) throw new Error('protocol');
  await c.ask('start', [{ visible: seen(), locked: false, screen: true }]); if (!still()) return; live.value = true; await c.ask('rows', [0, 40]); await c.ask('sync', [{}]).catch(() => {}); tries = 0;
  // (a new key since: this device's own copy is looked at again, once)
  if (keywarn.peek().mine && !looked) await start(true);
}
function settle(s: Standing) { core?.end(); core = null; live.value = false; standing.value = s; clearTimeout(later); if (s === 'away') later = setTimeout(() => { void start(); }, Math.min(300, 20 * 2 ** tries++) * 1000); }
const seen = () => document.visibilityState === 'visible';
/** Has another go, for someone who's pressed for it. (What opens the key may be what didn't come.) */
export const again = (): Promise<void> => { const go = () => start(true); return load(() => import('./session.ts')).then(go, go); };
/** Older conversations, opened with the password they were locked with. */
export async function bring(password: string): Promise<void> { await (await load(() => import('./session.ts'))).bringChat(password); await start(true); }

let ending: ReturnType<typeof setTimeout> | undefined; const end = () => { stop(); forget(); standing.value = 'opening'; };
// (whose it is, and whether they're connected there. Nothing else that changes about them is a reason to start again, which would stop what's being sent)
const theirs = computed(() => { const who = me.value; return who && `${who.account} ${who.has.gen1}`; });
// (once chats have moved here it stops, so that only one of the two is ever at work. Its screen goes first, and keeps what was being written; then what it was
//  asked is let finish, since something still being sent is kept nowhere else. If chats go back before that, it's still the one)
let going = false; const over = () => { ending = setTimeout(() => { if (core?.busy()) over(); else end(); }, 1000); };
effect(() => {
  const who = theirs.value, where = home.value, still = going && !!core && live.peek(); clearTimeout(ending); going = !!who && where === 'here' && !!core;
  if (who && where === 'gen1') { if (!still) void start(); } else if (!going) end(); else if (!held.value) over();
});
document.addEventListener('visibilitychange', () => { if (core && live.peek()) void core.ask('start', [{ visible: seen(), locked: false, screen: true }]).catch(() => {}); else if (seen() && (standing.peek() === 'away' || standing.peek() === 'none')) void start(); });
addEventListener('online', () => { if (core) void core.ask('sync', [{}]).catch(() => {}); else if (standing.peek() === 'offline' || standing.peek() === 'away') void start(); });

/* ---- what screens use ---- */
export const newestIn = (id: string, at: number) => live.peek() ? ask<{ said: string } | null>('since', id, at).then((x) => x?.said ?? '', () => '') : Promise.resolve('');
export const searchChats = (q: string) => live.peek() && q.trim().length > 1 ? ask<SearchHit[]>('search', q.trim().slice(0, 100)).catch(() => []) : Promise.resolve([]);
/** A friend's or a member's picture, from the `avatar` a row or a friend has. */
export const pictureOf = (avatar: string | null | undefined) => { const i = avatar?.lastIndexOf(':') ?? -1; return i > 0 ? `/gen1/api/pigeon/avatar/${encodeURIComponent(avatar!.slice(0, i))}?v=${encodeURIComponent(avatar!.slice(i + 1))}` : undefined; };

let open: string | null = null;
/** The open chat. `gone`: there isn't one with them (any more). */
export function useChat(id: string): { chat: ChatView | null; typing: boolean; gone: boolean } {
  const [gone, set] = useState(false), up = live.value;
  useEffect(() => {
    if (!up) return; open = id; set(false); let here = true;
    ask<ChatView>('open', id).then((c) => { if (here && !chatAt(id).peek()) chatAt(id).value = c; }, () => { if (here) set(true); });
    return () => { here = false; if (open === id) { open = null; void ask('leave').catch(() => {}); chatAt(id).value = null; } };
  }, [id, up]);
  // (someone added since: their chat is there the moment they are)
  const known = rows.value?.some((r) => r.id === id); useEffect(() => { if (gone && known && up) { set(false); void ask('open', id).catch(() => set(true)); } }, [known]);
  return { chat: chatAt(id).value, typing: typingAt(id).value, gone };
}
/** A photo or a recording from the open chat, as an address for this page alone. `null`: it can't be opened. */
export function useMedia(ref: string | undefined, type?: string): string | null | undefined {
  const [url, set] = useState<string | null>();
  useEffect(() => { if (!ref) return; let made = '', on = true; void ask<Blob | null>('photo', ref).then((b) => { if (on) set(b ? made = URL.createObjectURL(type ? new Blob([b], { type }) : b) : null); }, () => { if (on) set(null); }); return () => { on = false; if (made) URL.revokeObjectURL(made); }; }, [ref, type]);
  return url;
}
/** Sends now, never by pigeon: what's typed here is instant, as it is everywhere in InFlite 2. (Until it's gone, or waits in the client's own list, the page doesn't go, whatever screen is open by then.) */
export const sendText = (id: string, text: string, replyTo?: string) => writing(ask<{ id: string }>('sendText', id, text, { way: 'instant', ...(replyTo ? { replyTo } : {}) }));
const instant = new Set<string>();
export async function sendMedia(id: string, kind: 'chat' | 'group', blob: Blob, as: 'photo' | 'voice' | 'file'): Promise<void> {
  // (a photo or a recording goes the way the chat's set to, and can't say otherwise: so someone whose chats start by pigeon has this one set to instant first)
  if (mine.peek()?.pigeons && !instant.has(id)) { await ask('meta', 'way', { [kind === 'group' ? 'group' : 'with']: id, way: 'instant' }); await caughtUp(); instant.add(id); }
  await writing(ask('sendBlob', id, blob, as));
}
/** A photo as it's sent: no bigger than it needs to be, and with nothing in it about where it was taken. */
export async function shrunk(file: Blob, most = 1600): Promise<Blob> {
  const b = await createImageBitmap(file).catch(() => { throw no('That picture can’t be opened. Try a JPEG or a PNG.'); }), k = Math.min(1, most / Math.max(b.width, b.height)), c = new OffscreenCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)));
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); b.close(); return c.convertToBlob({ type: 'image/jpeg', quality: .84 });
}

/* ---- friends ---- */
export interface Blocked { id: string; handle: string; name: string }
/** Asks someone to chat, by their name in Chat. Its answer is a sentence, whatever happened. */
export const befriend = async (handle: string) => (await ask<{ message?: string }>('meta', 'friends', { method: 'POST', handle: handle.trim().replace(/^@/, '') })).message ?? 'Asked. You can chat once they say yes.';
/** The same, for someone with an account here. Null: they aren't in Chats yet. */
export async function befriendAccount(account: string): Promise<string | null> { const { chat } = await call('keys.of', { params: { account }, query: { chat: 'yes' } }); return chat ? befriend(chat) : null; }
export const answer = (id: string, accept: boolean) => ask('meta', 'friends-respond', { id, accept });
/** Those this person has blocked, asked for when they're wanted: the client doesn't list them. */
export async function blockedNow(): Promise<Blocked[]> { const d = await whose(); return typeof d === 'object' ? d.blocked ?? [] : []; }
export const block = (id: string, on: boolean) => ask('meta', 'block', { method: on ? 'POST' : 'DELETE', id });
