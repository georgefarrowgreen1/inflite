// What people say to each other: locked on the writer's device to each person in the chat, and opened on theirs. InFlite passes on letters it can't read.
// docs/keys.md, "Chat", has every format byte for byte, what it doesn't promise, and what a caller has to check for itself. The one thing opened off
// people's devices is a message somebody reports: its own key comes with the report (openShown), and opens nothing else.
import { LockError, b64u, check, context, hkdf, join, json, lock, random, readU32, u32, unb64u, unlock, utf8, type Bytes } from './bytes.ts';
import { ECDH, importPublic, rawPublic, shared } from './pairs.ts';
import { CT, bothFrom, bothSelf, bothTo, type Seed } from './second.ts';

const FORMAT = 'inflite2/chat/1', IV = 12, SALT = 16, TAG = 16, WRAP = SALT + IV + 32 + TAG;
/** Wraps with the second lock begin with one of these: to somebody else, with what ML-KEM sends, or to oneself. */
const SECOND = 'inflite2/chat/2', TO = 2, SELF = 3;
/** `later`: said to go at a time to come, so it can't be passed off as said now. `join`: a group's own list. */
export type Kind = 'said' | 'mark' | 'later' | 'join';
/** What it is and where it belongs, all of it bound in: a lock moved anywhere else doesn't open. `n`: 0, then one more for each edit; for a list, its own number.
 *  Something that was locked to go later is still `later` once it's gone, and an edit of it is `said`.
 *  `on`: the message a mark's on, so that a yes can't be moved to something else that was asked. */
export type About = { kind: Exclude<Kind, 'mark'>; chat: string; id: string; n: number } | { kind: 'mark'; chat: string; id: string; n: number; on: string };
/** One of this person's Chat keys. They may have had others before it (openWas), and what was said then opens only with those. */
export interface Mine { key: string; pair: CryptoKeyPair; /** their second keys, the one in use first. None: this device hasn't got one yet */ kems?: Seed[] }
export const mineOf = async (pair: CryptoKeyPair, kems: Seed[] = []): Promise<Mine> => ({ key: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer)), pair, ...(kems.length ? { kems } : {}) });

type Parts = (string | number)[];
function partsOf(a: About): Parts { check(a.chat && a.id && Number.isSafeInteger(a.n) && a.n >= 0 && (a.kind !== 'mark' || a.on)); return [a.kind, a.chat, a.id, a.n, ...a.kind === 'mark' ? [a.on] : []]; }
const sha256 = async (b: Bytes) => b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', b)));
/** The most bytes a body may be, locked: what the contract takes, as letters. (A test holds the two together.) */
const MOST = { said: 48_000, later: 48_000, join: 48_000, mark: 3_000 };
// The JSON is filled out with spaces, in `z`, to 1, 4 or 8 KB and then to whole 4 KBs, so that a short answer, a photo and a plan look much the same.
const filled = (n: number) => [1024, 4096, 8192].find((s) => s >= n) ?? Math.ceil(n / 4096) * 4096;
function written(what: object, most: number, tooLong: string): Bytes {
  check(what && typeof what === 'object' && !Array.isArray(what)); const bare = { ...what, z: '' }, n = utf8(JSON.stringify(bare)).length, size = filled(n);
  if (size > most - IV - TAG) throw new LockError('too_big', tooLong); return utf8(JSON.stringify({ ...bare, z: ' '.repeat(size - n) }));
}
function readBack<T>(plain: Bytes): T { const o = json<Record<string, unknown> | null>(plain); check(o && typeof o === 'object' && !Array.isArray(o), 'unsupported'); const { z: _, ...what } = o; return what as T; }

/** What one of my keys and somebody's make together, ready to make locks from. It's the same for all they ever say, so it's worked out once: with thousands to open that's a third of the work. It can't be taken out, and goes with the key. */
const made = new WeakMap<CryptoKey, Map<string, Promise<CryptoKey>>>();
function between(mine: CryptoKey, key: string): Promise<CryptoKey> {
  let all = made.get(mine); if (!all) made.set(mine, all = new Map()); let p = all.get(key); if (p) return p; const had = all;
  p = (async () => hkdf(await shared(mine, await importPublic(key, ECDH))))(); had.set(key, p); p.catch(() => had.delete(key)); return p;
}
// The same with the second lock, each once for as long as the page is open. What ML-KEM sends is made once for each person and goes with every wrap, so that any one of them can be opened by itself; each wrap still has
// a salt of its own, and so a key of its own.
const once = new WeakMap<object, Map<string, Promise<unknown>>>(), MOST_ONCE = 2000;
function onceFor<T>(of: object, id: string, go: () => Promise<T>): Promise<T> { let all = once.get(of); if (!all) once.set(of, all = new Map()); const had = all.get(id) as Promise<T> | undefined; if (had) return had; if (all.size >= MOST_ONCE) all.clear(); const p = go(), a = all; a.set(id, p); p.catch(() => a.delete(id)); return p; }
const toThem = (me: Mine, key: string, kem: string) => onceFor(me.pair.privateKey, `to ${key} ${kem}`, async () => { const { ct, secret } = await bothTo(me.pair.privateKey, key, kem); return { ct, h: await sha256(ct), k: await hkdf(secret) }; });
const fromThem = (m: Mine, from: string, seed: Seed, ct: Bytes, h: string) => onceFor(seed, `from ${m.key} ${from} ${h}`, async () => hkdf(await bothFrom(m.pair.privateKey, from, seed, ct)));
const toSelf = (m: Mine, seed: Seed) => onceFor(seed, `self ${m.key}`, async () => hkdf(await bothSelf(m.pair.privateKey, m.key, seed)));
/** One body under a key of its own, and that key locked to each of these. The wrap holds the body's hash too, so nobody who has the key can put another body in its place. */
async function sealFor(me: Mine, parts: Parts, plain: Bytes, to: Record<string, string>, seconds: Record<string, string> = {}, alone = false): Promise<{ body: Bytes; wraps: Record<string, Bytes> }> {
  const k = random(32), { iv, box } = await lock(k, null, context(FORMAT, 'body', ...parts, me.key), plain), body = join(iv, box), hash = await sha256(body);
  return { body, wraps: Object.fromEntries(await Promise.all(Object.entries(to).map(async ([who, key]) => {
    const salt = random(SALT), seed = me.kems?.[0], kem = own(seconds, who);
    if (seed && key === me.key && !alone) { const w = await lock(await toSelf(me, seed), salt, context(SECOND, 'wrap', ...parts, key, key, hash, 'self'), k); return [who, join(Uint8Array.of(SELF), salt, w.iv, w.box)] as const; }
    if (kem && key !== me.key) { const { ct, h, k: z } = await toThem(me, key, kem), w = await lock(z, salt, context(SECOND, 'wrap', ...parts, me.key, key, hash, h), k); return [who, join(Uint8Array.of(TO), ct, salt, w.iv, w.box)] as const; }
    const w = await lock(await between(me.pair.privateKey, key), salt, context(FORMAT, 'wrap', ...parts, me.key, key, hash), k); return [who, join(salt, w.iv, w.box)] as const;
  }))) };
}
const openBody = <T>(k: Bytes, parts: Parts, from: string, body: Bytes): Promise<T> => { check(k.length === 32, 'wrong_key'); return unlock(k, null, context(FORMAT, 'body', ...parts, from), body.subarray(0, IV), body.subarray(IV)).then(readBack<T>); };
async function openFor<T>(mine: Mine[], parts: Parts, from: string, body: Bytes, wrap: Bytes): Promise<{ what: T; k: string }> {
  const self = wrap.length === WRAP + 1 && wrap[0] === SELF, both = wrap.length === WRAP + 1 + CT && wrap[0] === TO; check(self || both || wrap.length === WRAP, 'wrong_key'); const hash = await sha256(body);
  if (self || both) {
    const ct = both ? wrap.slice(1, 1 + CT) : null, h = ct ? await sha256(ct) : 'self', w = wrap.subarray(1 + (ct ? CT : 0));
    // (without a second key of their own this device is only behind: it isn't said to be somebody else's)
    check(mine.some((m) => m.kems?.length), 'wrong_key');
    for (const m of mine) for (const seed of self && m.key !== from ? [] : m.kems ?? []) {
      let k: Bytes; try { k = await unlock(await (ct ? fromThem(m, from, seed, ct, h) : toSelf(m, seed)), w.slice(0, SALT), context(SECOND, 'wrap', ...parts, from, m.key, hash, h), w.subarray(SALT, SALT + IV), w.subarray(SALT + IV)); }
      catch (e) { if (e instanceof LockError && e.code === 'wrong_key') continue; throw e; }
      return { what: await openBody<T>(k, parts, from, body), k: b64u(k) };
    }
    throw new LockError('wrong_key');
  }
  for (const m of mine) {
    let k: Bytes; try { k = await unlock(await between(m.pair.privateKey, from), wrap.slice(0, SALT), context(FORMAT, 'wrap', ...parts, from, m.key, hash), wrap.subarray(SALT, SALT + IV), wrap.subarray(SALT + IV)); }
    catch (e) { if (e instanceof LockError && e.code === 'wrong_key') continue; throw e; }
    return { what: await openBody<T>(k, parts, from, body), k: b64u(k) };
  }
  throw new LockError('wrong_key');
}

// (a list is sent under its own number. One that said a far higher one inside would have every change after it passed over)
const numbered = (a: About, what: unknown) => a.kind !== 'join' || (what as { n?: unknown }).n === a.n;
/** Locks something to everyone in `to`: by account, the key of theirs that this device trusts. The writer has to be among them, or they couldn't read their own
 *  words, except for the list of someone who's leaving. `seconds`: the second keys of those who have one, by account, and what's locked to them takes both to open. `key`, `body` and `wraps` are what the contract takes. */
export async function sealSaid(me: Mine, a: About, what: object, to: Record<string, string>, seconds?: Record<string, string>): Promise<{ key: string; body: string; wraps: Record<string, string> }> {
  const keys = Object.values(to); check(keys.length && (a.kind === 'join' || keys.includes(me.key)), 'missing'); check(numbered(a, what));
  const { body, wraps } = await sealFor(me, partsOf(a), written(what, MOST[a.kind], 'That’s too long to send in one.'), to, seconds); return { key: me.key, body: b64u(body), wraps: Object.fromEntries(Object.entries(wraps).map(([who, w]) => [who, b64u(w)])) };
}
/** `from` is the writer's key, and has to be one this device trusts for whoever it's said to be from: what opens was written by whoever has that key, and nothing more is known.
 *  `k` opens this one body and no other: it goes only in a report of it. */
export const openSaid = async <T>(mine: Mine[], a: About, from: string, body: string, wrap: string): Promise<{ what: T; k: string }> => {
  const o = await openFor<T>(mine, partsOf(a), from, unb64u(body, 'wrong_key'), unb64u(wrap, 'wrong_key')); check(numbered(a, o.what), 'unsupported'); return o;
};
/** One that was reported, with the key that was shown for it. That it opens says these are the words `from` locked. */
export const openShown = async <T>(a: About, from: string, k: string, body: string): Promise<T> => openBody<T>(unb64u(k, 'wrong_key'), partsOf(a), from, unb64u(body, 'wrong_key'));

/* ---- kept for oneself ---- */
/** The most each may be, locked, as the contract has it. Anything else (what's waiting to go, on this device) may be as long as a message. */
const room = (name: string) => name === 'keys' ? 128 * 1024 : name.startsWith('list:') ? 16 * 1024 : name.startsWith('draft:') ? 32 * 1024 : MOST.said + WRAP;
const kept = (name: string, version: number): Parts => { check(name && Number.isSafeInteger(version) && version >= 0); return ['kept', 'me', name, version]; };
/** Whose keys they trust and who's in a group: public keys and names of accounts, and nothing that was said. These stay as they were, since a page that's been open since before the second lock would put its own in place of one it couldn't open. */
const PLAIN = (name: string) => name === 'keys' || name.startsWith('list:');
/** Locks something to this person alone: the keys they trust, a group's list, a draft. `version` is the one it will be, one more than the one it's made from. */
export async function sealKept(me: Mine, name: string, version: number, what: object): Promise<string> {
  const { body, wraps } = await sealFor(me, kept(name, version), written(what, room(name) - WRAP, 'There’s too much here to keep.'), { me: me.key }, {}, PLAIN(name)); return b64u(join(wraps.me!, body));
}
/** With whichever of their keys it was locked with. */
export async function openKept<T>(mine: Mine[], name: string, version: number, box: string): Promise<T> {
  const b = unb64u(box, 'wrong_key'), parts = kept(name, version);
  // (one from before may begin with any byte, so what begins like the newer kind is tried as either)
  for (const n of b[0] === SELF ? [WRAP + 1, WRAP] : [WRAP]) for (const m of mine) try { return (await openFor<T>([m], parts, m.key, b.subarray(n), b.subarray(0, n))).what; } catch (e) { if (!(e instanceof LockError && e.code === 'wrong_key')) throw e; }
  throw new LockError('wrong_key');
}

/* ---- files ---- */
const PAGE = 16 * 1024;
/** Under a key of its own, `k`, which goes inside the message. Filled out to whole 16 KBs. */
export async function sealFile(chat: string, file: string, bytes: Uint8Array): Promise<{ k: string; data: Uint8Array }> {
  check(chat && file); const k = random(32), plain = new Uint8Array(Math.ceil((4 + bytes.length) / PAGE) * PAGE); plain.set(u32(bytes.length)); plain.set(bytes, 4);
  const { iv, box } = await lock(k, null, context(FORMAT, 'file', chat, file), plain); return { k: b64u(k), data: join(iv, box) };
}
export async function openFile(chat: string, file: string, k: string, data: Uint8Array): Promise<Uint8Array> {
  const key = unb64u(k, 'wrong_key'), b = data as Bytes; check(key.length === 32, 'wrong_key');
  const plain = await unlock(key, null, context(FORMAT, 'file', chat, file), b.subarray(0, IV), b.subarray(IV)), n = plain.length >= 4 ? readU32(plain, 0) : Infinity; check(n <= plain.length - 4, 'unsupported'); return plain.slice(4, 4 + n);
}

/* ---- whether it's them ---- */
/** Twelve groups of five digits from a hash's first sixty bytes, as the first generation makes them. */
export const digits = (h: Uint8Array): string[] => Array.from({ length: 12 }, (_, i) => String(h.subarray(i * 5, i * 5 + 5).reduce((v, b) => (v * 256 + b) % 100000, 0)).padStart(5, '0'));
/** Sixty digits both of them see if nobody's in between. (Words would be shorter, and too few: whoever could swap both keys may choose freely for each.) */
export async function safety(A: string, B: string): Promise<string[]> { rawPublic(A); rawPublic(B); return digits(new Uint8Array(await crypto.subtle.digest('SHA-512', context('inflite2/chat-safety/1', ...[A, B].sort())))); }

/* ---- who's in a group: its own list, which InFlite can hide but never change ---- */
export interface InIt { account: string; key: string }
/** What a device holds, and seals to: `n` is the number of the change that made it so. */
export interface List { n: number; all: InIt[] }
/** What's inside a `join`: the whole list as it is from now on. `add` and `out` only say what happened, for showing. */
export interface Listed { v: 1; n: number; add?: string[]; out?: string[]; all: InIt[] }
/** `old`: that number has been passed, so it changes nothing. `missed`: there's one before it to take first. `stranger`: whoever sealed it isn't in the list held.
 *  `key`: these people have a key in it that was never trusted for them, which somebody has to check first. */
export type Taken = { list: List } | { no: 'old' | 'missed' | 'stranger' } | { no: 'key'; who: string[] };
const MOST_IN = 50;
/** What a message in a group says it was sealed for, with `n`. By key and not by account: a friend who comes across later has another account here and the same key. */
export const listHash = async (chat: string, n: number, keys: string[]): Promise<string> => sha256(context('inflite2/chat-list/1', chat, n, ...[...keys].sort()));
/** Whether what's said of a list is this one: its number, and what it comes to. */
export const sameList = async (chat: string, held: List, list: { n?: unknown; h?: unknown } | null | undefined): Promise<boolean> => list?.n === held.n && list.h === await listHash(chat, held.n, held.all.map((p) => p.key));
/** Whether something said in a group belongs with the list held here at its place in the chat: `by`, who wrote it and with which key, is in it, and it was locked for just that
 *  list. InFlite can work out a list's hash, so without the first somebody who's been taken out could still be heard with its help. An edit, and what was locked to go
 *  later, were locked at another time than they're shown at, so what they say of a list isn't asked. */
export const listAgrees = async (held: List, a: About & { kind: 'said' | 'later' }, by: InIt, list: { n?: unknown; h?: unknown } | null | undefined): Promise<boolean> =>
  held.all.some((p) => p.account === by.account || p.key === by.key) && (a.kind === 'later' || a.n > 0 || await sameList(a.chat, held, list));
/** Every key this person has trusted for each of these, by account: the one they trust now, and then the ones before it. An earlier one is still in a list from then, which a
 *  device that's catching up takes in on its way: so before anything's sealed to a list, each key in it has to be the one that's trusted now. */
export type Trusts = Record<string, readonly string[]>;
const own = <T>(r: Record<string, T>, who: string) => Object.hasOwn(r, who) ? r[who] : undefined, isKey = (k: unknown) => { try { rawPublic(k as string); return true; } catch { return false; } };
/** A list somebody sealed, against the one held here: the list to hold now, or why not. `from` is the key it opened with, and this person's own are
 *  among `trusted`. A device that holds none, or one with nobody in it, takes its first only from someone in `friends`: the accounts this person already chats
 *  with, and their own, since they may have made the group on another device. (Somebody who leaves keeps the number, `{ n, all: [] }`, so that if they're added again an older
 *  list can't be shown to them as the new one.) */
export function takeList(held: List | null, got: Listed, from: string, trusted: Trusts, friends: string[]): Taken {
  const all: unknown = got?.all, n = got?.n;
  check(got?.v === 1 && Number.isSafeInteger(n) && n >= 1 && Array.isArray(all) && all.length && all.length <= MOST_IN && all.every((p: Partial<InIt> | null) => p && typeof p.account === 'string' && isKey(p.key)) && new Set(got.all.map((p) => p.account)).size === got.all.length, 'unsupported');
  if (held && n <= held.n) return { no: 'old' };
  if (!(held?.all.length ? held.all.some((p) => p.key === from) : friends.some((who) => own(trusted, who)?.includes(from)))) return { no: 'stranger' };
  // (someone never seen before has no key to go against: this is the first of theirs)
  const known = (who: string) => { const t = own(trusted, who); return t?.length ? t : held?.all.filter((p) => p.account === who).map((p) => p.key) ?? []; }, who = got.all.filter((p) => known(p.account).length && !known(p.account).includes(p.key)).map((p) => p.account);
  return who.length ? { no: 'key', who } : { list: { n, all: got.all.map(({ account, key }) => ({ account, key })) } };
}
/** A change with nothing sealed: somebody's gone (`left`), or has a new key, `now`. InFlite says so by itself, so it only ever makes a list shorter, or gives someone who's in it
 *  a key that this person has already agreed to. It has to be the very next one: with one missed in between, what's held would be called newer than it is.
 *  A friend may have come across since the list was sealed: if nobody in it goes by the account they have now, they're the `old_` one whose key was trusted for them. */
export function takeBare(held: List, n: number, what: { left: string } | { who: string; now: string }, trusted: Trusts): Taken {
  if (n <= held.n) return { no: 'old' }; if (n !== held.n + 1) return { no: 'missed' };
  const who = 'left' in what ? what.left : what.who, named = held.all.some((p) => p.account === who), theirs = (p: InIt) => named ? p.account === who : p.account.startsWith('old_') && !!own(trusted, who)?.includes(p.key);
  if ('left' in what) return { list: { n, all: held.all.filter((p) => !theirs(p)) } };
  if (held.all.some(theirs) && !own(trusted, who)?.includes(what.now)) return { no: 'key', who: [who] };
  return { list: { n, all: held.all.map((p) => theirs(p) ? { account: who, key: what.now } : p) } };
}
