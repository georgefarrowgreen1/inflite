// What this browser still had of the older Chat, brought here: whom this person had checked, what was waiting to go, what was being written, and messages that only it has left. Then every
// message that came across is opened, so that somebody can be told that they all do. (InFlite brings what the older Chat's own server has: this is for what no server ever had.)
//
// It may stop anywhere and be done again: each thing goes under the id it had there, and is let go of there only once it's on this device here. What was sent there, and never heard to have
// got there, is looked for there first. The older Chat's store stays, whole but for what was waiting to go, until everything's across, InFlite says so too, and nobody's gone back to it for
// a month: until then its own client can go on from it.
import { signal, type ReadonlySignal } from '@preact/signals';
import { CallFailed, failed, type Call } from '@inflite/client';
import type { ChatRow, Said } from '@inflite/contract';
import { LockError, gen1, openGen1File, openGen1Said, pairGen1, sealKept, type Mine } from '@inflite/crypto';
import type { Body, Put, Sent } from './index.ts';
import type { Here } from './here.ts';
import { waitingName } from './open.ts';
import { WAITS } from './send.ts';
import { newTurn, type ChatDb, type OutFile, type Trouble } from './store.ts';
import { NO_KEYS, trust, type Keys, type Trusted } from './trust.ts';
import { backOf } from './wire.ts';

/** `all`: messages that came from the older Chat, and `open` how many of them open here. `left`: what this browser still has of it that isn't here yet, messages waiting to go and drafts.
 *  `part`: the rest is fetched as they look back. `said`: what there is to say, in words, and `why` more of it, for somebody who asks. */
export interface Brought { state: 'none' | 'looking' | 'done' | 'stopped'; all: number; open: number; left: number; part?: true; said?: string; why?: string }
const NONE: Brought = { state: 'none', all: 0, open: 0, left: 0 }, shown = signal<Brought>(NONE);
export const brought: ReadonlySignal<Brought> = shown;

/* ---- the older Chat's own store ---- */
/** The names in it are `<what>:<id there>`. */
export interface Old { names(): Promise<string[]>; get(name: string): Promise<unknown>; /** in one go, so that nothing its own client does meanwhile is lost */ change(name: string, to: (was: unknown) => unknown): Promise<void>; drop(names: string[]): Promise<void> }
/** As it's handed over from another address: everything in it, by name. */
export const oldOf = (kv: Record<string, unknown>): Old => ({ names: async () => Object.keys(kv), get: async (n) => Object.hasOwn(kv, n) ? kv[n] : undefined, async change(n, to) { kv[n] = to(kv[n]); }, async drop(all) { for (const n of all) delete kv[n]; } });
/** This address's. It isn't made by looking for it, and it goes once there's nothing in it. */
export function oldHere(idb: () => IDBFactory = () => indexedDB): Old {
  const open = () => new Promise<IDBDatabase | null>((ok) => { let r: IDBOpenDBRequest; try { r = idb().open('inflight'); } catch { return ok(null); } r.onupgradeneeded = () => { r.transaction!.abort(); }; r.onsuccess = () => ok(r.result); r.onerror = (e) => { e.preventDefault(); ok(null); }; });
  async function using<T>(mode: IDBTransactionMode, none: T, go: (s: IDBObjectStore, is: (v: T) => void) => void): Promise<T> {
    const db = await open(); if (!db) return none; try { if (!db.objectStoreNames.contains('kv')) return none; return await new Promise<T>((ok, no) => { let v = none; const t = db.transaction('kv', mode); t.oncomplete = () => ok(v); t.onabort = () => no(t.error ?? new Error('not kept')); go(t.objectStore('kv'), (x) => { v = x; }); }); } finally { db.close(); }
  }
  const names = () => using<string[]>('readonly', [], (s, is) => { const r = s.getAllKeys(); r.onsuccess = () => is(r.result.map(String)); });
  return {
    names, get: (n) => using<unknown>('readonly', undefined, (s, is) => { const r = s.get(n); r.onsuccess = () => is(r.result); }), change: (n, to) => using<void>('readwrite', undefined, (s) => { const r = s.get(n); r.onsuccess = () => { s.put(to(r.result), n); }; }),
    async drop(all) { await using<void>('readwrite', undefined, (s) => { for (const n of all) s.delete(n); }); if (!(await names()).length) await new Promise<void>((ok) => { const r = idb().deleteDatabase('inflight'); r.onsuccess = r.onerror = r.onblocked = () => ok(); }); },
  };
}

/* ---- asking the older Chat ---- */
/** Something under /gen1/api/pigeon/, as this person. */
export type Ask = (path: string, init?: RequestInit) => Promise<Response>;
type Point = { x?: string; y?: string } | string | null;
export interface OldNow { me: { id: string; pub?: Point }; friends: { id: string; pub?: Point; vanish?: { ms: number } | null }[]; groups: { id: string; members: { id: string; pub?: Point }[]; vanish?: { ms: number } | null }[] }
/** Null: it says there's no such thing, or nobody there by this name. Throws when it can't be asked. */
export async function there<T>(ask: Ask, path: string): Promise<T | null> {
  let r: Response; try { r = await ask(path); } catch (e) { throw failed(e).code === 'broken' ? new CallFailed('offline') : e; }
  if ([401, 403, 404, 410].includes(r.status)) return null; if (!r.ok) throw new CallFailed(r.status === 429 ? 'slow_down' : 'source_down', undefined, { retry: Number(r.headers.get('retry-after')) || undefined }); return await r.json().catch(() => { throw new CallFailed('source_down'); }) as T;
}
/** A key as the older Chat has it, as this one does. */
export function keyOf(p: Point | undefined): string | undefined { try { const j = typeof p === 'string' ? JSON.parse(p) as { x?: string; y?: string } : p; return j ? gen1.fromJwk({ kty: 'EC', crv: 'P-256', x: j.x, y: j.y }) : undefined; } catch { return undefined; } }
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* ---- the keys somebody trusted there ---- */
/** `<id>`: the key trusted for them, as `x.y`. `old:<id>`: those before it. `v:<id>`: the one that was checked. `g:<id>`: who'd been seen in a group. */
export type Pins = Record<string, unknown>;
const listOf = (x: unknown): string[] => Array.isArray(x) ? x.filter((y) => typeof y === 'string') : [];
/** This browser's and the older server's together, by the older Chat's own rule; but where one of them knows that the other's key was an earlier one, it's right about which is the later. */
export function pinsTogether(mine: Pins, theirs: Pins): Pins {
  const out: Pins = { ...theirs, ...mine };
  for (const [k, v] of Object.entries(theirs)) {
    if (/^(old|g):/.test(k) && Array.isArray(mine[k])) out[k] = [...new Set([...listOf(mine[k]), ...listOf(v)])]; else if (UUID.test(k) && k in mine && v !== mine[k] && listOf(theirs[`old:${k}`]).includes(mine[k] as string) && !listOf(mine[`old:${k}`]).includes(v as string)) { out[k] = v; out[`v:${k}`] = theirs[`v:${k}`]; }
  }
  for (const [k, v] of Object.entries(theirs)) if (k.startsWith('v:') && !(k in mine) && v !== out[k.slice(2)]) delete out[k]; return out;
}
/** `who`: whose account one of its ids is now. */
export function pinsAsKeys(pins: Pins, me: string, who: (id: string) => string): Keys {
  const key = (x: unknown) => { const [x_, y] = typeof x === 'string' ? x.split('.') : []; return keyOf({ x: x_, y }); }, all: Record<string, Trusted> = {};
  for (const [id, x] of Object.entries(pins)) { const is = UUID.test(id) && id !== me ? key(x) : undefined; if (is) all[who(id)] = { key: is, old: [...new Set(listOf(pins[`old:${id}`]).flatMap((o) => key(o) ?? []))].filter((o) => o !== is), ...(pins[`v:${id}`] === x ? { checked: is } : {}) }; } return { v: 1, who: all };
}

/* ---- all of it ---- */
export interface BringDeps {
  here: Pick<Here, 'db' | 'wire' | 'media' | 'kept' | 'groups' | 'open'>; account: string; call: Call; /** one at a time, across tabs */ lock<T>(name: string, go: () => Promise<T>): Promise<T>; /** this person's Chat keys, the one in use first */ me(): Promise<Mine[]>; renew?(): Promise<unknown>;
  ask: Ask; old: Old; /** their id in the older Chat, if this device has heard it */ was?(): Promise<string | undefined>; /** whether InFlite has everything that the older server had */ moved?(): Promise<boolean>;
  online: ReadonlySignal<boolean>; sparing?(): boolean; now?(): number; pause?(ms: number): Promise<unknown>; /** what's found out, for whoever's showing it */ tell?(b: Brought): void;
}
/** One thing that hadn't gone. `meta` is what's sent, sealed: `ct` to one person, or `body` with `keys` to each in a group. `err`: it was refused. */
interface OldOut { id: string; to: string; path: string; meta: { ct?: string; body?: string; keys?: Record<string, string>; once?: boolean; landAt?: number }; blob?: ArrayBuffer | Uint8Array | Blob | null; at?: number; err?: string }
interface OldSeen { id: string; from: string; to?: string; ct?: string | null; body?: string | null; key?: string | null; sentAt: number; msg?: string; [k: string]: unknown }
interface OldTalk { messages?: OldSeen[]; reacts?: OldSeen[] }
/** What's kept of how it's gone. `since`: chats have been here since then, as this device knows it. `done`: what each of these was when it was last brought. `was`: what was being written here, when everyone last went back:
 *  if it's still that, whatever's there now is newer. */
export interface Kept { since?: number; done?: Record<string, string>; was?: Record<string, number>; checked?: { all: number; open: number; at: number }; /** how many InFlite wouldn't have: they're only there, so that store stays */ turned?: number }
type Left = 'who' | 'shut';
export const BRINGING = 'inflite:chat:bring', keptOf = async (db: ChatDb): Promise<Kept> => (await db.get('meta', 'bring'))?.v as Kept | undefined ?? {};
const DAY = 864e5, MONTH = 30 * DAY, AGAIN = 5000, SELDOM = 300e3, BREATH = 200, MOST = 200, MOST_BYTES = 800_000, GONE_BY = 'The time you chose for this went by while it waited in the older Chat. Send it now, or delete it.', REFUSED = 'This didn’t go from the older Chat. Send it now, or delete it.';
const n_ = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : more}`, print = async (x: unknown) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(x)))).slice(0, 12)));
const LOCKED = 'They were locked with a key this device doesn’t have: yours, or theirs from before one of you changed it. They’re kept, and they’ll open if that key’s here again. If it’s one you had a password for, bring it in Settings, under Ways back in, then look again.';
function leftSaid(left: Left[]): string | undefined {
  const some = (n: number, why: string) => n ? `${n_(n, 'unsent message or draft', 'unsent messages or drafts')} from the older Chat ${why}` : '', who = left.filter((x) => x === 'who').length, shut = left.length - who;
  return [some(who, who === 1 ? 'is for someone you don’t chat with here, so it’s still there.' : 'are for people you don’t chat with here, so they’re still there.'), some(shut, shut === 1 ? 'can’t be opened on this device, so it’s still there.' : 'can’t be opened on this device, so they’re still there.')].filter(Boolean).join(' ') || undefined;
}

export type Bringing = ReturnType<typeof bringing>;
export function bringing(d: BringDeps) {
  const { db, wire, media, kept, groups, open } = d.here, now = d.now ?? Date.now, pause = d.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, ms); })); let over = false, state: Brought = { ...NONE }, /** some of it's still to be fetched, and this device is sparing with data */ part = false;
  const tell = (to: Partial<Brought>) => { state = { ...state, ...to }; if (part) state.part = true; else delete state.part; if (!state.said) delete state.said; if (!state.why) delete state.why; if (!over) d.tell?.(state); };
  const keep = async (to: Partial<Kept>) => { const v = await keptOf(db); await db.write([{ in: 'meta', put: { k: 'bring', v: { ...v, ...to } } }]); };
  /** Something that's brought once, for as long as it's as it was. (Stopped half way, it's begun again the next time.) */
  const once = async (name: string, what: unknown, go: () => Promise<void>) => { const is = await print(what); if ((await keptOf(db)).done?.[name] === is) return; await go(); if (over) return; await keep({ done: { ...(await keptOf(db)).done, [name]: is } }); };

  /* ---- whose is whose ---- */
  let theirs: Promise<OldNow | null> | null = null; const asked = () => theirs ??= there<OldNow>(d.ask, 'sync?quiet=1').catch((e) => { theirs = null; throw e; });
  const uidOf = async (): Promise<string | undefined> => await d.was?.() ?? await open.before() ?? (await asked())?.me.id;
  const accountOf = async () => { const by = new Map((await db.all('people')).flatMap((p) => p.gen1 ? [[p.gen1, p.account] as const] : [])); return (id: string) => by.get(id) ?? `old_${id}`; };
  /** The chat here that was one there: with a person, by their id, or a group. */
  const chatOf = async (id: string): Promise<ChatRow | undefined> => { const all = await db.all('chats'), a = (await accountOf())(id); return all.find((c) => c.was === id) ?? all.find((c) => c.kind === 'pair' && c.people.some((p) => p.account === a)); };
  const toSelf = async <T>(sealed: string, type: 'pins' | 'draft', id: string, uid: string): Promise<T | null> => { for (const m of await d.me()) try { return await openGen1Said<T>(await pairGen1(m.pair.privateKey, gen1.toJwk(m.key)), { type, id, from: uid, to: uid }, sealed); } catch (e) { if (!(e instanceof LockError)) throw e; } return null; };
  /** Everything in a chat, here. */
  async function whole(chat: string): Promise<void> { for (;;) { if (over) return; try { if (await wire.older(chat)) return; } catch (e) { if (failed(e).code !== 'not_found') throw e; return; } await pause(BREATH); } }

  /* ---- each ---- */
  async function pins(old: Old, uid: string): Promise<void> {
    const mine = await old.get(`pins:${uid}`) as Pins | undefined, sealed = (await there<{ pins: string | null }>(d.ask, 'pins'))?.pins, theirs = sealed ? await toSelf<Pins>(sealed, 'pins', 'pins', uid) : null; if (!mine && !theirs) return;
    await once('pins', [mine, sealed], async () => {
      const is = pinsAsKeys(pinsTogether(mine ?? {}, theirs ?? {}), uid, await accountOf());
      await kept.change<Keys>('keys', (was) => { const next = trust.merged(was ?? NO_KEYS, is); return Object.keys(is.who).every((a) => JSON.stringify(next.who[a]) === JSON.stringify(was?.who[a])) ? was : next; }); await groups.settled();
    });
  }

  /** What's in one that waits, as it's said here. Null: it doesn't open. */
  async function opened(x: OldOut, uid: string, chat: ChatRow): Promise<Body | null> {
    const group = chat.kind === 'group', body = group ? x.meta.body : x.meta.ct, wrap = x.meta.keys?.[uid]; if (!body) return null;
    const s = { id: `msg_${x.id}`, chat: chat.id, by: d.account, at: '', form: 1, n: 0, body, ...(wrap ? { wrap } : {}), was: { id: x.id, from: uid, ...(group ? { group: x.to } : { to: x.to }), type: 'msg', sentAt: 0 }, files: [] } as Said, o = await open.said(s); return 'body' in o ? o.body : null;
  }
  async function filed(x: OldOut, chat: string, f: Sent): Promise<{ sent: Sent; out: OutFile } | null> {
    const b = x.blob, [k = '', iv = ''] = f.k.split('.'); if (!b) return null; let bytes: Uint8Array; try { bytes = await openGen1File(x.id, { k, iv }, b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : new Uint8Array(b as ArrayBuffer), f.kind === 'voice' ? 'voice' : 'photo'); } catch (e) { if (e instanceof LockError) return null; throw e; }
    const p: Put = { id: x.id, file: new File([bytes as Uint8Array<ArrayBuffer>], f.name ?? 'file', { type: f.mime }), kind: f.kind, ...(f.name ? { name: f.name } : {}), ...(f.secs ? { secs: f.secs } : {}), ...(f.peaks ? { peaks: f.peaks } : {}), ...(x.meta.once !== false ? { once: true } : {}) };
    // (a picture this browser can't draw goes as the file it is)
    return media.ready(chat, p).catch((e) => { if (f.kind !== 'photo') throw e; return media.ready(chat, { ...p, id: `${x.id} file`, kind: 'file', name: 'Photo.jpg' }); });
  }
  /** Here from now on, or why it isn't. `got`: which of a chat's got there. */
  async function one(x: OldOut, uid: string, got: (x: OldOut) => Promise<ReadonlySet<string>>): Promise<Left | null> {
    const id = `msg_${x.id}`, has = async () => !!await db.said(id) || !!await db.get('later', id) || (await db.all('out')).some((o) => o.id === id); if (await has()) return null;
    const chat = await chatOf(x.to); if (!chat || chat.left || chat.ended) return 'who'; if ((await got(x)).has(x.id)) return null;
    const is = await opened(x, uid, chat); if (!is) return 'shut'; const { files: [f] = [], ...rest } = is, file = f ? await filed(x, chat.id, f) : null; if (f && !file) return 'shut';
    const body: Body = { ...rest, ...(file ? { files: [file.sent] } : {}) }, due = Number(x.meta.landAt) || 0, ahead = due > now() + 9e4, [me] = await d.me(); if (!me) throw new LockError('missing');
    const trouble: { trouble?: Trouble } = due && !ahead ? { trouble: { why: 'no', said: GONE_BY } } : x.err ? { trouble: { why: 'no', said: REFUSED } } : {}, row = { turn: newTurn(), chat: chat.id, id, at: Math.max(x.at ?? now(), ahead ? 0 : due), tries: 0, box: await sealKept(me, waitingName({ do: 'say', id }), 0, body), files: file ? [file.out] : [], ...trouble };
    // (another device may have done it while this one was looking)
    if (over || await has()) { if (file) await media.drop([file.out.id]); return null; } await db.write([{ in: 'out', put: ahead ? { ...row, do: 'later', due: new Date(due).toISOString() } : { ...row, do: 'say', ...(body.re ? { answers: body.re.id } : {}) } }]); return null;
  }
  async function waiting(old: Old, uid: string): Promise<Left[]> {
    const name = `outbox:${uid}`, had = await old.get(name), all = (Array.isArray(had) ? had as OldOut[] : []).filter((x) => x && UUID.test(x.id) && x.meta).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)), left: Left[] = [], asked = new Map<string, Promise<ReadonlySet<string>>>();
    const got = (x: OldOut) => { let g = asked.get(x.to); if (!g) { g = there<OldTalk>(d.ask, `${x.path === 'group-messages' ? 'group-messages?id=' : 'messages?with='}${encodeURIComponent(x.to)}&quiet=1`).then((t) => new Set((t?.messages ?? []).map((m) => m.id))); asked.set(x.to, g); } return g; };
    for (const x of all) { if (over) break; const why = await one(x, uid, got).catch((e): Left => { if (failed(e).code !== 'cannot' && failed(e).code !== 'bad_request') throw e; return 'shut'; }); if (why) { left.push(why); continue; } if (!over) await d.lock(`inflight:${name}`, () => old.change(name, (was) => (Array.isArray(was) ? was as OldOut[] : []).filter((y) => y?.id !== x.id))); } return left;
  }

  async function drafts(old: Old, uid: string): Promise<Left[]> {
    const sealed = await old.get(`drafts:${uid}`), left: Left[] = []; if (typeof sealed !== 'string' || !sealed) return left; const all = (await toSelf<{ d?: [string, string][] }>(sealed, 'draft', 'drafts', uid))?.d; if (!Array.isArray(all)) return ['shut'];
    const those = all.filter((x) => Array.isArray(x) && typeof x[1] === 'string' && x[1].trim()), chats = await Promise.all(those.map(([id]) => chatOf(id))); for (const c of chats) if (!c || c.left || c.ended) left.push('who');
    await once('drafts', [sealed, chats.map((c) => c?.id)], async () => {
      const { was = {} } = await keptOf(db); for (const [i, [, t]] of those.entries()) {
        const c = chats[i]; if (!c || c.left || c.ended || over) continue; const row = await db.get('kept', `draft:${c.id}`), strip = await db.get('kept', `strip:${c.id}`);
        // (one that was begun here, or put away here, is newer; but not if it's from before everyone went back there for a while, and then neither's lost)
        const before = !!row && was[c.id] === row.version; if ((row || strip?.box) && !before) continue; const here = await kept.draft(c.id), had = here?.t.trim() ? here.t : ''; await kept.write(c.id, { ...here, t: had.includes(t) ? had : !had || t.includes(had) ? t : `${had}\n${t}` });
      }
    }); return left;
  }

  /** What was seen there and isn't here: still sealed, and for this person alone until somebody else's device brings the same. */
  async function seen(old: Old, uid: string): Promise<void> {
    const cache = await old.get(`cache:${uid}`) as { chats?: [string, OldTalk][] } | undefined; if (!Array.isArray(cache?.chats)) return; const those = await Promise.all(cache.chats.map(async ([id, t]) => [id, t, await chatOf(id)] as const));
    // (one of those chats may not have come across yet, and then it's looked at again)
    await once('cache', [cache.chats, those.map(([, , c]) => c?.id)], async () => {
      type Held = { was: { id: string; from: string; to?: string; group?: string; type: 'msg' | 'react'; sentAt: number }; body: string; box?: string; msg?: string }; const said: Held[] = [], marks: Held[] = [];
      for (const [id, t, c] of those) {
        if (!c) continue; await whole(c.id); if (over) return; const group = c.kind === 'group', t_ = now(), put = new Set<string>();
        const held = (m: OldSeen, type: 'msg' | 'react'): Held | null => { const body = group ? m.body : m.ct; return UUID.test(m.id) && typeof body === 'string' && body && Number.isInteger(m.sentAt) && (!group || typeof m.key === 'string') ? { was: { id: m.id, from: m.from, ...(group ? { group: id } : { to: m.from === uid ? id : uid }), type, sentAt: m.sentAt }, body, ...(group ? { box: m.key! } : {}) } : null; };
        // (not what's still on its way, or was to be seen once, or goes after it's read)
        for (const m of t.messages ?? []) { if (m.flying || m.lost || m.waiting || m.stopover || m.recalled || m.once || m.vanish || m.sentAt > t_ || await db.said(`msg_${m.id}`)) continue; const h = held(m, 'msg'); if (h) { said.push(h); put.add(m.id); } }
        for (const m of t.reacts ?? []) { if (m.flying || !m.msg || !put.has(m.msg) && !await db.said(`msg_${m.msg}`)) continue; const by = m.from === uid ? d.account : (await accountOf())(m.from); if ((await db.marksOn([`msg_${m.msg}`])).some((k) => k.by === by)) continue; const h = held(m, 'react'); if (h) marks.push({ ...h, msg: m.msg }); }
      }
      let turned = 0; const send = async (all: Held[], as: 'said' | 'marks') => {
        for (let i = 0; i < all.length;) { let j = i, size = 0; while (j < all.length && j - i < MOST && (j === i || size + all[j]!.body.length < MOST_BYTES)) size += all[j++]!.body.length + 300; if (over) return; const r = await d.call('chat.held', { body: { said: [], marks: [], [as]: all.slice(i, j) } as never }); if (as === 'said') turned += r.turned.length; i = j; }
      }; await send(said, 'said'); await send(marks, 'marks'); if (over) return; await keep({ turned }); if (said.length || marks.length) await wire.look();
    });
  }

  /** Opens every one that came across, a few at a time. */
  async function check(anew: boolean): Promise<void> {
    const v = await keptOf(db); if (!anew && v.checked && now() - v.checked.at < DAY && now() >= v.checked.at) return tell({ all: v.checked.all, open: v.checked.open });
    // (begun as chats are first opened here, this device has none of them yet)
    await wire.look(); const chats = await db.all('chats');
    // (somebody who's sparing with data has theirs as they look back, unless they've asked)
    const sparing = !anew && !!d.sparing?.(); part = false; for (const c of chats) if (!sparing) await whole(c.id); else part ||= await backOf(db, c.id) !== true; let all = 0, opens = 0;
    for (const c of chats) for (let before: string | undefined; !over;) { const page = await db.page(c.id, { most: 200, ...(before ? { before } : {}) }); if (!page.length) break; before = page[0]!.at; const those = page.filter((s) => s.form === 1 && !s.note && !s.back); all += those.length; opens += (await Promise.all(those.map((s) => open.said(s)))).filter((o) => 'body' in o).length; await pause(0); }
    if (over) return;
    // (how many there are is gone by for a day, once InFlite has them all: until then there are more to come)
    if (!part && all && await d.moved?.().catch(() => false) !== false) await keep({ checked: { all, open: opens, at: now() } }); tell({ all, open: opens });
  }
  /** The older Chat's store goes, once nothing in it is wanted by anybody. */
  async function tidy(old: Old, uid: string): Promise<void> {
    const { since, turned } = await keptOf(db); if (since === undefined || turned || now() - since < MONTH || !await d.moved?.().catch(() => false)) return; const names = await old.names(), s = names.includes('session') ? await old.get('session') as { me?: { id?: string } } | undefined : undefined, go = names.filter((n) => n.endsWith(`:${uid}`) || n === 'session' && s?.me?.id === uid); if (go.length && !over) await old.drop(go);
  }

  /** All of it, from one of the older Chat's stores: what's left there. `theirs`: whether that could be told, as there may be somebody else's in it. */
  async function from(old: Old): Promise<{ left: Left[]; theirs: boolean }> {
    const names = await old.names(); if (!names.some((n) => /^(outbox|drafts|pins|cache):/.test(n))) return { left: [], theirs: true }; const uid = db.lasting ? await uidOf() : undefined; if (!uid) return { left: [], theirs: false }; await wire.look(); await groups.settled(); await pins(old, uid); const left = [...await waiting(old, uid), ...await drafts(old, uid)]; if (!over) await seen(old, uid); return { left, theirs: true };
  }
  function done(left: Left[]) {
    const { all, open: n } = state, shut = all - n, turned = leftSaid(left), says = !all ? '' : shut ? `${shut.toLocaleString('en-GB')} of ${all.toLocaleString('en-GB')} can’t be opened on this device.` : part ? 'This device is saving data, so your older messages come as you look back for them.' : all === 1 ? 'Your message is here, and opens.' : `All ${all.toLocaleString('en-GB')} of your messages are here, and open.`;
    tell({ state: all || left.length ? 'done' : 'none', left: left.length, said: [says, turned].filter(Boolean).join(' ') || undefined, why: shut ? LOCKED : undefined });
  }
  let busy: Promise<unknown> = Promise.resolve(), tries = 0, turn = 0; const inTurn = <T>(go: () => Promise<T>): Promise<T> => { const mine = busy.then(go, go); busy = mine.catch(() => {}); return mine; };
  /** Everything there is to do, now. Throws why it couldn't be, and has another go by itself. */
  const run = (anew = false): Promise<{ left: Left[]; theirs: boolean }> => inTurn(() => d.lock(BRINGING, async () => {
    const mine = ++turn, none = { left: [], theirs: false }; if (over) return none; tell({ state: 'looking', said: undefined, why: undefined });
    try {
      if ((await keptOf(db)).since === undefined) await keep({ since: now() }); if (anew) await d.renew?.().catch(() => {}); const is = await from(d.old), { left } = is; if (!over) await check(anew); if (over) return none; tries = 0; done(left);
      if (!left.length && (await d.old.names()).length) { const uid = await uidOf(); if (uid) await tidy(d.old, uid); } return is;
    } catch (e) {
      const f = failed(e); theirs = null; if (over) return none; tell({ state: 'stopped', said: f.code === 'offline' ? 'There’s no connection, so this will go on when there is.' : !WAITS.has(f.code) ? f.message : 'The older Chat can’t be reached just now, so this will go on in a while.' });
      void pause(Math.max((f.retry ?? 0) * 1000, Math.min(SELDOM, AGAIN * 2 ** tries++))).then(() => { if (mine === turn && !over && d.online.peek()) void run().catch(() => {}); }); throw f.code !== 'broken' ? f : new CallFailed('cannot', 'Your older messages can’t all be brought just now. Try again in a minute.');
    }
  }));
  let on = d.online.peek(); const off = d.online.subscribe((is) => { if (is && !on && state.state === 'stopped') void run().catch(() => {}); on = is; });
  return {
    run, stop() { over = true; off(); }, get now() { return state; },
    lookAgain: async () => { await run(true); }, async addLeft() { const { left } = await run(); if (left.length) throw new CallFailed('cannot', leftSaid(left)); },
    /** Whether nothing's left in this browser's own older Chat. */ leftHere: () => run().then((x) => x.theirs && !x.left.length, () => false),
    /** The same, from a store another address handed over: true once nothing in it is wanted, so that it can go there. Somebody else's in it are left. */
    handedOver: (kv: Record<string, unknown>) => inTurn(() => d.lock(BRINGING, async () => {
      const { left, theirs } = await from(oldOf(kv)), uid = theirs && Object.keys(kv).length ? await uidOf() : undefined; if (over || !theirs || left.length || (await keptOf(db)).turned) return false; const more = Object.entries(kv).some(([n, v]) => /^(outbox|drafts):/.test(n) && n !== `outbox:${uid}` && n !== `drafts:${uid}` && (typeof v === 'string' ? !!v : Array.isArray(v) && v.length > 0)); return !more;
    })),
  };
}

/* ---- the one at work ---- */
let at: Bringing | null = null, waits: ((b: Bringing | null) => void)[] = [];
/** Begins, for whoever's here now. Gives what stops it. (index.ts) */
export function begin(d: Omit<BringDeps, 'tell'>): () => void {
  const b = bringing({ ...d, tell: (x) => { if (at === b) shown.value = x; } }); at = b; for (const f of waits.splice(0)) f(b); void b.run().catch(() => {}); return () => { b.stop(); if (at === b) { at = null; shown.value = NONE; } };
}
/** It's waited for, while chats are being opened. */
const soon = (ms = 20e3): Promise<Bringing | null> => at ? Promise.resolve(at) : new Promise((ok) => { waits.push(ok); setTimeout(() => { waits = waits.filter((f) => f !== ok); ok(at); }, ms); });
const does = async <T>(go: (b: Bringing) => Promise<T>): Promise<T> => { const b = await soon(5000); if (!b) throw new CallFailed('cannot', 'Chats can’t be reached just now. Try again in a minute.'); return go(b); };
/** Opens every one again, as somebody may have put a key right since. */
export const lookAgain = (): Promise<void> => does((b) => b.lookAgain());
/** Has another go at what's `left`. Throws, ready to show, when some of it still can't come. */
export const addLeft = (): Promise<void> => does((b) => b.addLeft());
/** For what's been left in this browser by the first generation (../left/go.ts): whether all of Chat's is across. */
export const leftHere = async (): Promise<boolean> => await (await soon())?.leftHere() ?? false;
/** What another address's page hands over, as `{ kv }`: true once it needn't be kept there. */
export const handedOver = async ({ kv }: { kv: Record<string, unknown> }): Promise<boolean> => await (await soon())?.handedOver(kv).catch(() => false) ?? false;
