// The first generation's way of locking what's said: its own client's (pigeon/crypto.js there), moved here line for line but for the types, and a refusal
// said as this package says them. What came from there opens with this for good. Sealing is only for putting back what was said, if everyone goes back to
// its Chat, so only app/src/chat/back.ts may take that (tools/lint-walls.mjs). test/chat-vectors.json has its own examples of all of it.
import { LockError, check, json, random, utf8, type Bytes } from './bytes.ts';
import { digits } from './chat.ts';
import { ECDH, shared, type PublicJwk } from './pairs.ts';

/** `via` and `note` are what was said on the way, `pins` the keys someone trusted, `wrap` a group message's key for one person. */
export const TYPES = ['msg', 'react', 'wrap', 'via', 'note', 'pins', 'draft'] as const;
export type Gen1Type = typeof TYPES[number];
/** What it is, its id, and whose it is: accounts there, by the ids they have there. */
export interface Meta { type: Gen1Type; id: string; from: string; to: string }
export interface GroupMeta { type: 'msg' | 'react'; id: string; from: string; group: string }
export type FileKind = 'photo' | 'voice';

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: unknown): Bytes => { check(typeof s === 'string', 'unsupported'); try { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch { throw new LockError('unsupported'); } };
const aesKey = (raw: Bytes, use: 'encrypt' | 'decrypt') => { check(raw.length === 32, 'wrong_key'); return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]); };
const enc = async (key: CryptoKey, iv: Bytes, aad: string, plain: Bytes): Promise<Bytes> => new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(aad) }, key, plain));
const dec = async (key: CryptoKey, iv: Bytes, aad: string, box: Bytes): Promise<Bytes> => { try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: utf8(aad) }, key, box)); } catch { throw new LockError('wrong_key'); } };
interface Box { v?: number; s?: string; iv?: string; d?: string }
const boxOf = (s: string): Box => { const e = json<Box | null>(utf8(s)); check(e && (e.v === 1 || e.v === 2), 'unsupported'); return e; };

/** What two friends both come to, and nobody else: the same whichever of them works it out. */
export async function pair(priv: CryptoKey, pub: PublicJwk): Promise<CryptoKey> {
  const theirs = await crypto.subtle.importKey('jwk', { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y, ext: true }, ECDH, false, []).catch(() => { throw new LockError('invalid'); });
  return crypto.subtle.importKey('raw', await shared(priv, theirs), 'HKDF', false, ['deriveKey']);
}
const msgKey = (base: CryptoKey, salt: Bytes, use: 'encrypt' | 'decrypt') => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: utf8('inflight/msg/v1') }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
// (v1: from before what it is was bound in as well)
const aad = (v: number | undefined, m: Meta) => v === 2 ? `inflight/v2|${m.type}|${m.id}|${m.from}|${m.to}` : `inflight/v1|${m.id}|${m.from}|${m.to}`;
export async function seal(base: CryptoKey, meta: Meta, what: object): Promise<string> {
  check(TYPES.includes(meta.type)); const salt = random(16), iv = random(12), d = await enc(await msgKey(base, salt, 'encrypt'), iv, aad(2, meta), utf8(JSON.stringify(what)));
  return JSON.stringify({ v: 2, s: b64(salt), iv: b64(iv), d: b64(d) });
}
export async function open<T>(base: CryptoKey, meta: Meta, sealed: string): Promise<T> {
  const e = boxOf(sealed); check(TYPES.includes(meta.type), 'unsupported');
  return json<T>(await dec(await msgKey(base, unb64(e.s), 'decrypt'), unb64(e.iv), aad(e.v, meta), unb64(e.d)));
}
export const hash = async (s: string) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(s))));

/** A photo, a file or a recording, under a key of its own that goes in the message. */
export async function sealPhoto(id: string, bytes: Uint8Array, kind: FileKind = 'photo'): Promise<{ k: string; iv: string; data: Uint8Array }> {
  const raw = random(32), iv = random(12); return { k: b64(raw), iv: b64(iv), data: await enc(await aesKey(raw, 'encrypt'), iv, `inflight/${kind}/v1|${id}`, bytes as Bytes) };
}
export const openPhoto = async (id: string, p: { k: string; iv: string }, data: Uint8Array, kind: FileKind = 'photo'): Promise<Uint8Array> => dec(await aesKey(unb64(p.k), 'decrypt'), unb64(p.iv), `inflight/${kind}/v1|${id}`, data as Bytes);

const groupAad = (v: number | undefined, m: GroupMeta) => v === 2 ? `inflight/group/v2|${m.type}|${m.id}|${m.from}|${m.group}` : `inflight/group/v1|${m.id}|${m.from}|${m.group}`;
/** Once for the group. `key` and `h` then go to each person in it, in a `wrap` (`{ k: key, h }`). */
export async function sealGroup(meta: GroupMeta, what: object): Promise<{ body: string; key: string; h: string }> {
  check(meta.type === 'msg' || meta.type === 'react'); const raw = random(32), iv = random(12), d = await enc(await aesKey(raw, 'encrypt'), iv, groupAad(2, meta), utf8(JSON.stringify(what)));
  const body = JSON.stringify({ v: 2, iv: b64(iv), d: b64(d) }); return { body, key: b64(raw), h: await hash(body) };
}
/** With this person's own wrap of its key. The writer's word is in the wrap: a body that isn't the one they sealed doesn't open, whoever in the group made it. */
export async function openGroup<T>(base: CryptoKey, meta: GroupMeta & { to: string }, box: string, body: string): Promise<T> {
  const w = await open<{ k?: string; h?: string } | null>(base, { type: 'wrap', id: meta.id, from: meta.from, to: meta.to }, box), e = boxOf(body);
  // (one from before that has no hash to go by, and then only a body from before it too)
  check(w?.h ? await hash(body) === w.h : e.v === 1, 'wrong_key');
  return json<T>(await dec(await aesKey(unb64(w?.k), 'decrypt'), unb64(e.iv), groupAad(e.v, meta), unb64(e.d)));
}

/** Sixty digits, for someone who's still only in the first generation: the number it shows them. By account id and key. */
export async function safety(aId: string, aPub: PublicJwk, bId: string, bPub: PublicJwk): Promise<string[]> {
  const [x, y] = aId < bId ? [aPub, bPub] : [bPub, aPub]; return digits(new Uint8Array(await crypto.subtle.digest('SHA-512', utf8(`${x.x}.${x.y}|${y.x}.${y.y}`))));
}
