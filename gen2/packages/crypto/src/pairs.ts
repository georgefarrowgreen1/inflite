// P-256 key pairs. Public halves are written as base64url of the 65 raw bytes (0x04, x, y); private halves only ever as
// a JWK inside something locked.
import { LockError, b64u, check, join, unb64u, type Bytes } from './bytes.ts';
export const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const, ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const, SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;
export interface PublicJwk { kty: 'EC'; crv: 'P-256'; x: string; y: string }
export interface PrivateJwk extends PublicJwk { d: string }
export function rawPublic(pub: string): Bytes { const raw = unb64u(pub); check(raw.length === 65 && raw[0] === 4); return raw; }
/** A public half as Gen 1 keeps it. */
export function toJwk(pub: string): PublicJwk { const raw = rawPublic(pub); return { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33)) }; }
/** Gen 1's public (or private) JWK, as this generation's public half. */
export function fromJwk(j: { kty?: string; crv?: string; x?: string; y?: string }): string {
  check(j && j.kty === 'EC' && j.crv === 'P-256' && j.x && j.y); const x = unb64u(j.x), y = unb64u(j.y); check(x.length === 32 && y.length === 32); return b64u(join(Uint8Array.of(4), x, y));
}
const refused = () => { throw new LockError('invalid'); };
// (importing refuses a point that isn't on the curve)
export const importPublic = (pub: string, kind: typeof ECDH | typeof ECDSA): Promise<CryptoKey> => crypto.subtle.importKey('raw', rawPublic(pub), kind, true, kind === ECDSA ? ['verify'] : []).catch(refused);
/** Only the fields that matter, checked: what other software put beside them isn't carried along. */
export function privateJwk(j: { kty?: string; crv?: string; x?: string; y?: string; d?: string }): PrivateJwk {
  const pub = toJwk(fromJwk(j)); check(j.d && unb64u(j.d).length === 32); return { ...pub, d: j.d };
}
/** Both halves from the private JWK. The private half can't be taken out again. */
export async function importPair(jwk: PrivateJwk, kind: typeof ECDH | typeof ECDSA): Promise<CryptoKeyPair> {
  const [privateKey, publicKey] = await Promise.all([crypto.subtle.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, kind, false, kind === ECDSA ? ['sign'] : ['deriveBits']).catch(refused), importPublic(fromJwk(jwk), kind)]);
  return { privateKey, publicKey };
}
export async function newPrivateJwk(kind: typeof ECDH | typeof ECDSA): Promise<PrivateJwk> {
  const pair = await crypto.subtle.generateKey(kind, true, kind === ECDSA ? ['sign', 'verify'] : ['deriveBits']) as CryptoKeyPair;
  return privateJwk(await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey);
}
export const shared = async (privateKey: CryptoKey, publicKey: CryptoKey): Promise<Bytes> => new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey } as unknown as EcdhKeyDeriveParams, privateKey, 256));
/** A pair for this device alone: `key` is public, `privateKey` can be kept in IndexedDB but never taken out of it. For a device's own copy of the account key, a QR sign-in, or asking someone you trust. */
export async function oneTimePair(): Promise<{ key: string; privateKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey(ECDH, false, ['deriveBits']) as CryptoKeyPair;
  return { key: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer)), privateKey: pair.privateKey };
}
