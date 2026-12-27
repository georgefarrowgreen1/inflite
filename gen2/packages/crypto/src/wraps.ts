// Locked copies of the account key. The server keeps them and can open none.
import type { z } from 'zod'; import type { Wrap as WrapShape } from '@inflite/contract';
import { LockError, accountKey, b64u, check, context, epochOf, join, lock, random, unb64u, unlock, type Bytes } from './bytes.ts';
import { ECDH, importPublic, shared } from './pairs.ts'; import { recoveryHint, recoveryProof, recoverySecret } from './recovery.ts'; import { CT, bothFrom, bothTo, type Seed } from './second.ts';
export type Wrap = z.infer<typeof WrapShape>;
export type NewWrap = Omit<Wrap, 'created'> & { proof?: string; pub?: string };
/** SHA-256 of `inflight/prf/v1`: Gen 1's, so one passkey prompt opens both generations. Ask for it as `prf.eval.first`. */
export const PRF_SALT: Bytes = Uint8Array.of(52, 20, 217, 35, 223, 159, 233, 178, 207, 32, 157, 192, 232, 131, 227, 161, 172, 210, 88, 188, 36, 167, 92, 167, 209, 4, 167, 196, 243, 43, 239, 208);
const ALG = { passkey: 'inflite2/prf/1', recovery: 'inflite2/recovery/1', device: 'inflite2/p256/1', trusted: 'inflite2/p256/1' } as const, BOTH = 'inflite2/p256+mlkem768/1', RAW = 65;
type Kind = keyof typeof ALG;
export const newAccountKey = (): Uint8Array => random(32);

const about = (kind: Kind, whose: string, epoch: number) => context('inflite2/wrap', ALG[kind], kind, whose, epochOf(epoch));
const aboutBoth = (kind: 'device' | 'trusted', whose: string, epoch: number, key: string) => context('inflite2/wrap', BOTH, kind, whose, epochOf(epoch), key), sha256 = async (b: Bytes): Promise<Bytes> => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
async function wrap(ak: Uint8Array, epoch: number, kind: Kind, whose: string, secret: Bytes, salt: Bytes): Promise<NewWrap> {
  check(whose); const { iv, box } = await lock(secret, salt, about(kind, whose, epoch), accountKey(ak));
  return { id: `wrp_${b64u(random(15))}`, kind, for: whose, alg: ALG[kind], salt: b64u(salt), iv: b64u(iv), box: b64u(box), epoch };
}
function parts(w: NewWrap, ...kinds: Kind[]) {
  check(kinds.includes(w.kind as Kind)); const kind = w.kind as Kind; check(w.alg === ALG[kind], 'unsupported'); check(w.salt && w.iv, 'wrong_key');
  return { salt: unb64u(w.salt, 'wrong_key'), iv: unb64u(w.iv, 'wrong_key'), box: unb64u(w.box, 'wrong_key'), about: about(kind, w.for, w.epoch) };
}
async function open(p: ReturnType<typeof parts>, secret: Bytes): Promise<Uint8Array> { const ak = await unlock(secret, p.salt, p.about, p.iv, p.box); check(ak.length === 32, 'wrong_key'); return ak; }
const prfBytes = (prf: Uint8Array | ArrayBuffer): Bytes => { const b = new Uint8Array(prf); check(b.length === 32); return b; };

/** For the passkey whose PRF result (`prf.results.first`) this is. `credentialId` is base64url, as WebAuthn's JSON has it. */
export const wrapPasskey = async (ak: Uint8Array, epoch: number, credentialId: string, prf: Uint8Array | ArrayBuffer) => wrap(ak, epoch, 'passkey', credentialId, prfBytes(prf), random(16));
export const openPasskey = async (w: Omit<Wrap, 'created'>, prf: Uint8Array | ArrayBuffer) => open(parts(w, 'passkey'), prfBytes(prf));

/** For a recovery key. `for` is its hint, and `proof` is what the server keeps hashed. */
export async function wrapRecovery(ak: Uint8Array, epoch: number, code: string): Promise<NewWrap & { proof: string }> { return { ...await wrap(ak, epoch, 'recovery', await recoveryHint(code), recoverySecret(code), random(16)), proof: await recoveryProof(code) }; }
export const openRecovery = async (w: Omit<Wrap, 'created'>, code: string) => open(parts(w, 'recovery'), recoverySecret(code));

/** To whoever holds the private half of `publicBox`: a device, or someone you trust. `id` is that device's or that account's.
 *  It says nothing about who locked it, and nothing here can say whether `publicBox` is really theirs: docs/keys.md, “What to check”.
 *  For someone trusted it's sent along (`pub`), and the server refuses one they've since replaced. `kem`: their second key, when they have one, and then it takes both to open. */
export async function wrapTo(ak: Uint8Array, epoch: number, kind: 'device' | 'trusted', id: string, publicBox: string, kem?: string | null): Promise<NewWrap> {
  check(kind === 'device' || kind === 'trusted'); const to = await importPublic(publicBox, ECDH), once = await crypto.subtle.generateKey(ECDH, false, ['deriveBits']) as CryptoKeyPair;
  const from = new Uint8Array(await crypto.subtle.exportKey('raw', once.publicKey) as ArrayBuffer), pub = kind === 'trusted' ? { pub: publicBox } : {};
  if (kem) {
    check(id); const { ct, secret } = await bothTo(once.privateKey, publicBox, kem), salt = join(from, ct), { iv, box } = await lock(secret, await sha256(salt), aboutBoth(kind, id, epoch, publicBox), accountKey(ak));
    return { id: `wrp_${b64u(random(15))}`, kind, for: id, alg: BOTH, salt: b64u(salt), iv: b64u(iv), box: b64u(box), epoch, ...pub };
  }
  return { ...await wrap(ak, epoch, kind, id, await shared(once.privateKey, to), from), ...pub };
}
/** `box`: whose pair this is, and their second keys, newest first. Without them one that takes both is `unsupported`. */
export async function openTo(w: Omit<Wrap, 'created'>, privateKey: CryptoKey, box?: { key: string; kems: Seed[] }): Promise<Uint8Array> {
  if (w.alg === BOTH) {
    check(w.kind === 'device' || w.kind === 'trusted'); check(box?.kems.length, 'unsupported'); check(w.salt && w.iv, 'wrong_key'); const salt = unb64u(w.salt, 'wrong_key'); check(salt.length === RAW + CT, 'wrong_key');
    const from = b64u(salt.subarray(0, RAW)), about = aboutBoth(w.kind, w.for, w.epoch, box.key), hash = await sha256(salt), iv = unb64u(w.iv, 'wrong_key'), sealed = unb64u(w.box, 'wrong_key'); try { await importPublic(from, ECDH); } catch { throw new LockError('wrong_key'); }
    for (const seed of box.kems) try { const ak = await unlock(await bothFrom(privateKey, from, seed, salt.slice(RAW)), hash, about, iv, sealed); check(ak.length === 32, 'wrong_key'); return ak; } catch (e) { if (!(e instanceof LockError && e.code === 'wrong_key')) throw e; }
    throw new LockError('wrong_key');
  }
  const p = parts(w, 'device', 'trusted'), from = await importPublic(b64u(p.salt), ECDH).catch(() => { throw new LockError('wrong_key'); });
  return open(p, await shared(privateKey, from));
}
