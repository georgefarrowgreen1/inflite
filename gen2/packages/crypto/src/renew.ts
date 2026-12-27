// A new account key in place of one somebody else may have. The new key never goes under the old one: whoever has the old
// one would have both. The old ones do go under the new, so that what they locked still opens on this person's devices.
import type { NewWrap } from './wraps.ts';
import { accountKey, b64u, check, context, epochOf, json, readU32, unb64u, utf8, type Bytes } from './bytes.ts';
import { lockChat, lockSecret, newKeys, openKeys, openSecret, type Sealed, type Second } from './keys.ts';
import { ECDH, importPair, privateJwk, type PrivateJwk } from './pairs.ts';
import { secondOf, seedOf, type Seed } from './second.ts';
import { newAccountKey } from './wraps.ts';

/** Every account key and `box` pair this account has had before, by what's in `was`; and `ask`, where one was started again without and then brought back. */
interface Before { ak: Record<string, string>; box: PrivateJwk[]; ask?: string[]; /** second keys, newest first */ kem?: string[] }
const none = (): Before => ({ ak: {}, box: [] });
async function before(ak: Uint8Array, sealed: Sealed[]): Promise<Before> {
  const s = sealed.find((x) => x.name === 'was'); if (!s) return none(); const b = json<Before | null>(await openSecret(ak, s)); check(b && typeof b.ak === 'object' && Array.isArray(b.box), 'unsupported'); return b;
}
export interface Was { /** the account key that was in use then, if it's one of theirs */ ak(epoch: number): Bytes | undefined; /** newest first */ box: CryptoKeyPair[]; /** Ask's keys from before, newest first */ ask: Bytes[]; /** second keys from before, newest first */ kem: Seed[] }
export async function openWas(ak: Uint8Array, sealed: Sealed[]): Promise<Was> {
  const b = await before(ak, sealed); return { ak: (epoch) => Object.hasOwn(b.ak, String(epoch)) ? unb64u(b.ak[String(epoch)]!) : undefined, box: await Promise.all(b.box.map((j) => importPair(privateJwk(j), ECDH))), ask: (b.ask ?? []).map((x) => unb64u(x)), kem: (b.kem ?? []).map((x) => seedOf(unb64u(x))) };
}
/** Which account key a sealed note takes. */
export const noteEpoch = (sealed: string): number => { const b = unb64u(sealed.slice(0, 8), 'wrong_key'); check(b.length === 6, 'wrong_key'); return readU32(b, 1); };

/** What's said of a second key that won't open, in place of its public half: nobody can carry it, and it's no reason to keep an account key that somebody else has. */
const LOST = 'lost';
export const carried = async (k: { second: Second | null; secondShut: boolean }): Promise<{ kem?: string }> => k.second ? { kem: await secondOf(k.second.seed) } : k.secondShut ? { kem: LOST } : {};
export interface Renewed { ak: Uint8Array; epoch: number; keys: { box: string; sign: string; kem: string }; /** the public half of the Chat key, which stays as it was */ chat: string; /** the public half of the second key that went with the old one, which is in `was` now. `LOST`: there was one, and it won't open */ kem?: string; sealed: Sealed[] }
/** The next account key, with `box` and `sign` to go with it. The Chat key and Ask's are the same ones, locked again. `to`: its number, when that isn't
 *  the next one: an earlier key's takes the one after whichever is in use, so that no number is ever two keys'. */
export async function renewKeys(ak: Uint8Array, epoch: number, sealed: Sealed[], to = epoch + 1): Promise<Renewed> {
  const old = await openKeys(ak, sealed); check(!old.chatShut, 'missing'); const b = await before(ak, sealed), mine = json<{ ecdh: PrivateJwk }>(await openSecret(ak, sealed.find((s) => s.name === 'box')!)).ecdh;
  check(epochOf(to) > epoch); const next = newAccountKey(), k = await newKeys(next, to), chat = await lockChat(next, to, old.chatJwk), ask = sealed.find((s) => s.name === 'ask');
  const was = await lockSecret(next, to, 'was', utf8(JSON.stringify({ ...b, ak: { ...b.ak, [epoch]: b64u(accountKey(ak)) }, box: [privateJwk(mine), ...b.box], ...(old.second || b.kem ? { kem: [...(old.second ? [b64u(old.second.seed)] : []), ...(b.kem ?? [])] } : {}) } satisfies Before)));
  // (one that won't open never held anything: Ask starts with a new one)
  const kept = ask && await openSecret(ak, ask).then((bytes) => lockSecret(next, to, 'ask', bytes), () => lockSecret(next, to, 'ask', newAccountKey()));
  return { ak: next, epoch: to, keys: k.keys, chat: chat.pub, ...await carried(old), sealed: [...k.sealed, chat.sealed, was, ...(kept ? [kept] : [])] };
}

export interface Renewal { from: number; keys: { box: string; sign: string; kem?: string }; chat: string; kem?: string; others: boolean; sealed: Sealed[]; wraps: NewWrap[] }
/** What the old signing key signs (with `proveOpened`) to put this in its place: all of it, so that no part can be changed on the way. */
export async function renewalText(r: Renewal): Promise<string> {
  const name = <T extends { name?: string; id?: string }>(a: T, b: T) => (a.name ?? a.id!) < (b.name ?? b.id!) ? -1 : 1;
  const all = context('inflite2/renew/1', r.from, r.keys.box, r.keys.sign, r.chat, Number(r.others), r.sealed.length, ...[...r.sealed].sort(name).flatMap((s) => [s.name, s.iv, s.box, s.epoch]),
    r.wraps.length, ...[...r.wraps].sort(name).flatMap((w) => [w.id, w.kind, w.for, w.alg, w.salt ?? '', w.iv ?? '', w.box, w.epoch, w.proof ?? '']), ...(r.keys.kem ? ['kem', r.keys.kem] : []), ...(r.kem ? ['was', r.kem] : []));
  return `renew:${r.from}:${b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', all)))}`;
}

export interface Held { ak: Uint8Array; epoch: number; sealed: Sealed[] }
/** `was` for the key in use, `now`, with an earlier one, `then`, and all it had before, put in beside what's there. So whatever either has locked opens. */
export async function joinWas(now: Held, then: Held): Promise<Sealed> {
  const of = async (h: Held, name: 'box' | 'chat') => { const s = h.sealed.find((x) => x.name === name); return s ? privateJwk(json<{ ecdh: JsonWebKey }>(await openSecret(h.ak, s)).ecdh) : null; };
  const [a, b, { chatShut, second }, ask] = await Promise.all([before(now.ak, now.sealed), before(then.ak, then.sealed), openKeys(then.ak, then.sealed), then.sealed.find((s) => s.name === 'ask'), openKeys(now.ak, now.sealed)]); check(then.epoch < now.epoch);
  // (one of these that won't open never did, and is no reason to leave the rest)
  const chat = chatShut ? null : await of(then, 'chat'), box = [...a.box, ...(chat ? [chat] : []), (await of(then, 'box'))!, ...b.box], asks = [...(a.ask ?? []), ...(ask ? await openSecret(then.ak, ask).then((x) => [b64u(new Uint8Array(x))], () => []) : []), ...(b.ask ?? [])], kems = [...new Set([...(a.kem ?? []), ...(second ? [b64u(second.seed)] : []), ...(b.kem ?? [])])];
  return lockSecret(now.ak, now.epoch, 'was', utf8(JSON.stringify({ ak: { ...b.ak, [then.epoch]: b64u(accountKey(then.ak)), ...a.ak }, box: box.filter((j, i) => box.findIndex((x) => x.d === j.d) === i), ...(asks.length ? { ask: [...new Set(asks)] } : {}), ...(kems.length ? { kem: kems } : {}) } satisfies Before)));
}
/** What both signing keys sign to put `was` there: which key is joined to which, and the `was` it's made from (null: none), so that one made from anything older isn't taken. */
export async function joinText(then: number, now: number, was: Sealed, from: Pick<Sealed, 'iv' | 'box'> | null, /** the public half of the earlier one's second key, which is in it */ kem?: string): Promise<string> {
  return `join:${then}:${now}:${b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', context('inflite2/join/1', then, now, was.iv, was.box, from?.iv ?? '', from?.box ?? '', ...(kem ? [kem] : [])))))}`;
}
