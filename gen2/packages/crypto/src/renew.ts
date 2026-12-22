// A new account key in place of one somebody else may have. The new key never goes under the old one: whoever has the old
// one would have both. The old ones do go under the new, so that what they locked still opens on this person's devices.
import type { NewWrap } from './wraps.ts';
import { accountKey, b64u, check, context, epochOf, json, readU32, unb64u, utf8, type Bytes } from './bytes.ts';
import { lockChat, lockSecret, newKeys, openKeys, openSecret, type Sealed } from './keys.ts';
import { ECDH, importPair, privateJwk, type PrivateJwk } from './pairs.ts';
import { newAccountKey } from './wraps.ts';

/** Every account key and `box` pair this account has had before, by what's in `was`. */
interface Before { ak: Record<string, string>; box: PrivateJwk[] }
const none = (): Before => ({ ak: {}, box: [] });
async function before(ak: Uint8Array, sealed: Sealed[]): Promise<Before> {
  const s = sealed.find((x) => x.name === 'was'); if (!s) return none(); const b = json<Before | null>(await openSecret(ak, s)); check(b && typeof b.ak === 'object' && Array.isArray(b.box), 'unsupported'); return b;
}
export interface Was { /** the account key that was in use then, if it's one of theirs */ ak(epoch: number): Bytes | undefined; /** newest first */ box: CryptoKeyPair[] }
export async function openWas(ak: Uint8Array, sealed: Sealed[]): Promise<Was> {
  const b = await before(ak, sealed); return { ak: (epoch) => Object.hasOwn(b.ak, String(epoch)) ? unb64u(b.ak[String(epoch)]!) : undefined, box: await Promise.all(b.box.map((j) => importPair(privateJwk(j), ECDH))) };
}
/** Which account key a sealed note takes. */
export const noteEpoch = (sealed: string): number => { const b = unb64u(sealed.slice(0, 8), 'wrong_key'); check(b.length === 6, 'wrong_key'); return readU32(b, 1); };

export interface Renewed { ak: Uint8Array; epoch: number; keys: { box: string; sign: string }; /** the public half of the Chat key, which stays as it was */ chat: string; sealed: Sealed[] }
/** The next account key, with `box` and `sign` to go with it. The Chat key and Ask's are the same ones, locked again. */
export async function renewKeys(ak: Uint8Array, epoch: number, sealed: Sealed[]): Promise<Renewed> {
  const old = await openKeys(ak, sealed); check(!old.chatShut, 'missing'); const b = await before(ak, sealed), mine = json<{ ecdh: PrivateJwk }>(await openSecret(ak, sealed.find((s) => s.name === 'box')!)).ecdh;
  const to = epochOf(epoch + 1), next = newAccountKey(), k = await newKeys(next, to), chat = await lockChat(next, to, old.chatJwk), ask = sealed.find((s) => s.name === 'ask');
  const was = await lockSecret(next, to, 'was', utf8(JSON.stringify({ ak: { ...b.ak, [epoch]: b64u(accountKey(ak)) }, box: [privateJwk(mine), ...b.box] } satisfies Before)));
  // (one that won't open never held anything: Ask starts with a new one)
  const kept = ask && await openSecret(ak, ask).then((bytes) => lockSecret(next, to, 'ask', bytes), () => lockSecret(next, to, 'ask', newAccountKey()));
  return { ak: next, epoch: to, keys: k.keys, chat: chat.pub, sealed: [...k.sealed, chat.sealed, was, ...(kept ? [kept] : [])] };
}

export interface Renewal { from: number; keys: { box: string; sign: string }; chat: string; others: boolean; sealed: Sealed[]; wraps: NewWrap[] }
/** What the old signing key signs (with `proveOpened`) to put this in its place: all of it, so that no part can be changed on the way. */
export async function renewalText(r: Renewal): Promise<string> {
  const name = <T extends { name?: string; id?: string }>(a: T, b: T) => (a.name ?? a.id!) < (b.name ?? b.id!) ? -1 : 1;
  const all = context('inflite2/renew/1', r.from, r.keys.box, r.keys.sign, r.chat, Number(r.others), r.sealed.length, ...[...r.sealed].sort(name).flatMap((s) => [s.name, s.iv, s.box, s.epoch]),
    r.wraps.length, ...[...r.wraps].sort(name).flatMap((w) => [w.id, w.kind, w.for, w.alg, w.salt ?? '', w.iv ?? '', w.box, w.epoch, w.proof ?? '']));
  return `renew:${r.from}:${b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', all)))}`;
}
