// What the account key locks: the Chat key, the signing key, Ask's key. And showing the account key was opened.
import type { z } from 'zod'; import type { Sealed as SealedShape } from '@inflite/contract';
import { LockError, accountKey, b64u, check, context, epochOf, json, lock, unb64u, unlock, utf8 } from './bytes.ts';
import { ECDH, ECDSA, SIGN, fromJwk, importPair, importPublic, newPrivateJwk, privateJwk, type PrivateJwk } from './pairs.ts';
import { newSeed, secondOf, seedOf, type Seed } from './second.ts';
export type Sealed = z.infer<typeof SealedShape>;
export type SecretName = Sealed['name'];
const about = (name: SecretName, epoch: number) => context('inflite2/secret/1', name, epochOf(epoch));
export async function lockSecret(ak: Uint8Array, epoch: number, name: SecretName, bytes: Uint8Array): Promise<Sealed> { const { iv, box } = await lock(accountKey(ak), null, about(name, epoch), new Uint8Array(bytes)); return { name, iv: b64u(iv), box: b64u(box), epoch }; }
export const openSecret = async (ak: Uint8Array, s: Sealed): Promise<Uint8Array> => unlock(accountKey(ak), null, about(s.name, s.epoch), unb64u(s.iv, 'wrong_key'), unb64u(s.box, 'wrong_key'));

// A Chat key is written as Gen 1's vault holds it, so either generation's client can take it from here.
const lockChatAs = (ak: Uint8Array, epoch: number, name: 'box' | 'chat', ecdh: PrivateJwk) => lockSecret(ak, epoch, name, utf8(JSON.stringify({ ecdh })));
/** The second key (./second.ts). `late`: it was put beside an account key that was there before it, so a copy of that one may have been passed on under P-256 alone. */
export interface Second { seed: Seed; late: boolean }
export async function lockSecond(ak: Uint8Array, epoch: number, late: boolean, seed = newSeed()): Promise<{ sealed: Sealed; pub: string }> { return { sealed: await lockSecret(ak, epoch, 'kem', utf8(JSON.stringify({ kem: b64u(seed), ...(late ? { late } : {}) }))), pub: await secondOf(seed) }; }
export interface Opened { keys: { box: string; sign: string }; box: CryptoKeyPair; sign: CryptoKeyPair }
/** The account's two key pairs: `box` (ECDH: Chat, and what others lock to you) and `sign` (ECDSA). Given a Gen 1 Chat key, `box` is that one, so old conversations carry on. */
export async function newKeys(ak: Uint8Array, epoch: number, chat?: JsonWebKey): Promise<Omit<Opened, 'keys'> & { keys: { box: string; sign: string; kem: string }; sealed: Sealed[] }> {
  const [ecdh, ecdsa] = await Promise.all([chat ? privateJwk(chat) : newPrivateJwk(ECDH), newPrivateJwk(ECDSA)]);
  const [box, sign, second, ...sealed] = await Promise.all([importPair(ecdh, ECDH), importPair(ecdsa, ECDSA), lockSecond(ak, epoch, false), lockChatAs(ak, epoch, 'box', ecdh), lockSecret(ak, epoch, 'sign', utf8(JSON.stringify({ ecdsa })))]);
  return { keys: { box: fromJwk(ecdh), sign: fromJwk(ecdsa), kem: second.pub }, sealed: [...sealed, second.sealed], box, sign };
}
/** A Gen 1 Chat key brought across after the account key was set up: `sealed` and `pub` are the body of `keys.seal` for `chat`. */
export async function lockChat(ak: Uint8Array, epoch: number, chat: JsonWebKey): Promise<{ sealed: Sealed; pub: string }> { const ecdh = privateJwk(chat); await importPair(ecdh, ECDH); return { sealed: await lockChatAs(ak, epoch, 'chat', ecdh), pub: fromJwk(ecdh) }; }
/** On a device that has opened the account key: the pairs back from their locked copies. `chat` is the one conversations use, which is
 *  `box` unless an older one was brought across; `chatJwk` is for Gen 1's own client. `chatShut`: there's an older one that won't open,
 *  which shuts nothing else. It can be brought again. */
export async function openKeys(ak: Uint8Array, sealed: Sealed[]): Promise<Opened & { chat: CryptoKeyPair; chatJwk: PrivateJwk; chatShut: boolean; second: Second | null; /** there is one and it won't open: that shuts nothing else either */ secondShut: boolean }> {
  type Inside = { ecdh?: JsonWebKey; ecdsa?: JsonWebKey; kem?: string; late?: boolean }; const find = async (name: SecretName) => { const s = sealed.find((x) => x.name === name); return s ? json<Inside>(await openSecret(ak, s)) : null; };
  const [box, sign, second, older] = await Promise.all([find('box'), find('sign'), find('kem').then((o): Second | null => o?.kem ? { seed: seedOf(unb64u(o.kem)), late: !!o.late } : null).catch((e: unknown) => { if (e instanceof LockError) return 'shut' as const; throw e; }), find('chat').then(async (o) => { if (!o) return null; const j = privateJwk(o.ecdh ?? {}); return { j, pair: await importPair(j, ECDH) }; }).catch((e: unknown) => { if (e instanceof LockError) return 'shut' as const; throw e; })]); check(box?.ecdh && sign?.ecdsa, 'missing');
  const ecdh = privateJwk(box.ecdh), ecdsa = privateJwk(sign.ecdsa), [b, s] = await Promise.all([importPair(ecdh, ECDH), importPair(ecdsa, ECDSA)]), brought = older && older !== 'shut' ? older : null;
  return { keys: { box: fromJwk(ecdh), sign: fromJwk(ecdsa) }, box: b, sign: s, chat: brought?.pair ?? b, chatJwk: brought?.j ?? ecdh, chatShut: older === 'shut', second: second === 'shut' ? null : second, secondShut: second === 'shut' };
}

/** What's signed (with `proveOpened`) to put the first second key there: so it's only ever made by a device that has the account key open, and only for the account it's for. */
export const secondText = async (s: Pick<Sealed, 'iv' | 'box' | 'epoch'>, pub: string): Promise<string> => `kem:${s.epoch}:${b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', context('inflite2/second/1', s.epoch, s.iv, s.box, pub))))}`;

const said = (what: string) => context('inflite2/opened/1', what);
/** Signs `what` to show the account key was opened here. For `recover.passkey`, `what` is the recovery's id: use something the server chose, so an old signature is no use again. */
export const proveOpened = async (sign: CryptoKeyPair, what: string) => b64u(new Uint8Array(await crypto.subtle.sign(SIGN, sign.privateKey, said(what))));
/** Whether it was signed by the account whose `keys.sign` this is. Runs in the identity service. */
export async function checkOpened(publicSign: string, what: string, sig: string): Promise<boolean> {
  try { return await crypto.subtle.verify(SIGN, await importPublic(publicSign, ECDSA), unb64u(sig), said(what)); } catch { return false; }
}
