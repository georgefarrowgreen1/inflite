// The first generation's locks, opened to bring a Chat key across, and its way of writing public keys. Nothing here locks anything.
import { LockError, check, json, utf8, type Bytes } from './bytes.ts';
import { fromJwk, privateJwk, toJwk, type PrivateJwk } from './pairs.ts';
export type Vault = { vault: string; salt: string; password: string } | { vault: string; prf: Uint8Array | ArrayBuffer };
// (Gen 1 writes standard base64 in a vault and base64url in a salt)
const bytes = (s: unknown): Bytes => { check(typeof s === 'string', 'unsupported'); try { return Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)); } catch { throw new LockError('unsupported'); } };
const aes = (raw: Bytes) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
async function passwordKey(password: string, salt: string) {
  const pw = utf8(password.normalize('NFKC'));
  if (salt.startsWith('a2:')) {
    // Loaded only when a password is typed; in turns, so the page doesn't stop for the seconds it takes.
    const { argon2idAsync } = await import('@noble/hashes/argon2.js');
    return aes(new Uint8Array(await argon2idAsync(pw, bytes(salt.slice(3)), { m: 65536, t: 3, p: 1, dkLen: 64, asyncTick: 16 })).slice(0, 32));
  }
  // (an account that hasn't used its password since before that; Workers refuse this many rounds, and no Worker has a password)
  const base = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
  return aes(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: 600000 }, base, 512)).slice(0, 32));
}
async function passkeyKey(prf: Uint8Array | ArrayBuffer) {
  const secret = new Uint8Array(prf); check(secret.length === 32); const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8('inflight/passkey-vault/v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
/** The Chat key out of a Gen 1 vault, as a private JWK for `newKeys` or `lockChat`. A wrong password is `wrong_key`. */
async function openVault(v: Vault): Promise<PrivateJwk> {
  const e = json<{ v?: number; iv?: string; d?: string } | null>(utf8(v.vault)); check(e?.v === 1, 'unsupported'); const iv = bytes(e.iv), d = bytes(e.d);
  const key = 'prf' in v ? await passkeyKey(v.prf) : await passwordKey(v.password, v.salt); let plain: ArrayBuffer;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: utf8('inflight/vault/v1') }, key, d); } catch { throw new LockError('wrong_key'); }
  const inside = json<{ ecdh?: JsonWebKey } | null>(new Uint8Array(plain)); check(inside?.ecdh, 'unsupported'); return privateJwk(inside.ecdh);
}
/** What a password takes, which isn't loaded until one's typed. To be asked for first, where a file that doesn't come is dealt with. */
const ready = async (salt: string | null): Promise<void> => { if (salt?.startsWith('a2:')) await import('@noble/hashes/argon2.js'); };
export const gen1 = { openVault, ready, toJwk, fromJwk };
