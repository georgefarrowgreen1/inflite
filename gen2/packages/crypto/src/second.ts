// The second lock: ML-KEM-768 (FIPS 203), which a quantum computer isn't known to break, beside P-256, which one could. Whatever's locked with it takes
// both secrets to open, so it's never weaker than P-256 alone, whatever may be found out about either. docs/keys.md, "The second lock".
import { b64u, check, context, derive, hkdf, join, random, unb64u, type Bytes } from './bytes.ts';
import { ECDH, importPublic, rawPublic, shared } from './pairs.ts';

/** The private half, as it's kept: 64 random bytes that the rest is worked out from. */
export type Seed = Bytes;
export const SEED = 64, CT = 1088, PUB = 1184;
const lib = async () => (await import('./second-lib.ts')).ml_kem768;
export const newSeed = (): Seed => random(SEED);
export const seedOf = (b: Uint8Array): Seed => { check(b.length === SEED); return new Uint8Array(b); };
const made = new WeakMap<Seed, Promise<{ key: string; secretKey: Uint8Array }>>();
function whole(seed: Seed) {
  let p = made.get(seed); if (!p) { p = (async () => { check(seed.length === SEED); const k = (await lib()).keygen(seed); return { key: b64u(k.publicKey), secretKey: k.secretKey }; })(); made.set(seed, p); p.catch(() => made.delete(seed)); } return p;
}
/** The public half, as base64url of its 1,184 bytes. */
export const secondOf = async (seed: Seed): Promise<string> => (await whole(seed)).key;
const public_ = (kem: string): Bytes => { const b = unb64u(kem); check(b.length === PUB); return b; };
/** One that could be locked to: the right length, and every number in it in range. */
export async function checkSecond(kem: string): Promise<void> { const b = public_(kem); try { (await lib()).encapsulate(b); } catch { check(false); } }

const to = async (kem: string) => { const k = public_(kem), l = await lib(); let r: { cipherText: Uint8Array; sharedSecret: Uint8Array }; try { r = l.encapsulate(k); } catch { check(false); } return { ct: new Uint8Array(r.cipherText), secret: new Uint8Array(r.sharedSecret) }; };
// (one that was made for another key gives another secret and says nothing, so it's the lock itself that doesn't open)
const from = async (seed: Seed, ct: Bytes): Promise<Bytes> => { check(ct.length === CT, 'wrong_key'); const { secretKey } = await whole(seed); return new Uint8Array((await lib()).decapsulate(ct, secretKey)); };

/** Both secrets as one, for `lock`: P-256's 32 bytes, then ML-KEM's. */
export async function bothTo(mine: CryptoKey, key: string, kem: string): Promise<{ ct: Bytes; secret: Bytes }> { const [z, k] = await Promise.all([importPublic(key, ECDH).then((p) => shared(mine, p)), to(kem)]); return { ct: k.ct, secret: join(z, k.secret) }; }
export async function bothFrom(mine: CryptoKey, key: string, seed: Seed, ct: Bytes): Promise<Bytes> { const [z, k] = await Promise.all([importPublic(key, ECDH).then((p) => shared(mine, p)), from(seed, ct)]); return join(z, k); }
/** What's locked to oneself needs nothing sent: the second secret is made from the seed. */
export async function bothSelf(mine: CryptoKey, key: string, seed: Seed): Promise<Bytes> { rawPublic(key); check(seed.length === SEED); return join(await shared(mine, await importPublic(key, ECDH)), await derive(seed, context('inflite2/self/1'), 32)); }
export const ready = (secret: Bytes) => hkdf(secret);
