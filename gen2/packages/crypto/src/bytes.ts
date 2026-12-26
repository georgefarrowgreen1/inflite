// The few things every format here is made of. docs/keys.md has them byte for byte; change neither without the other.
export type Bytes = Uint8Array<ArrayBuffer>;
/** Why something wouldn't open. `wrong_key` is also a changed lock or one meant for something else: they can't be told apart. */
export type LockCode = 'wrong_key' | 'mistyped' | 'unsupported' | 'invalid' | 'too_big' | 'missing';
const say: Record<LockCode, string> = {
  wrong_key: 'That doesn’t open it.', mistyped: 'That recovery key isn’t right. Check each letter against your copy.', unsupported: 'This was locked by a newer InFlite. Update this one to open it.',
  invalid: 'That isn’t a key InFlite can use.', too_big: 'That note is too long to seal. Split it in two.', missing: 'A key that should be here isn’t.',
};
export class LockError extends Error { code: LockCode; constructor(code: LockCode, message = say[code]) { super(message); this.name = 'LockError'; this.code = code; } }
export function check(ok: unknown, code: LockCode = 'invalid'): asserts ok { if (!ok) throw new LockError(code); }

const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
export const utf8 = (s: string): Bytes => encoder.encode(s) as Bytes;
export const text = (b: Uint8Array) => { try { return decoder.decode(b); } catch { throw new LockError('unsupported'); } };
export const json = <T>(b: Uint8Array): T => { try { return JSON.parse(text(b)) as T; } catch { throw new LockError('unsupported'); } };
export const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));
export function join(...parts: Uint8Array[]): Bytes { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; }
export const u32 = (n: number): Bytes => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
export const readU32 = (b: Uint8Array, at: number) => new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(at);
export const b64u = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); };
/** Base64url without padding, and only the one spelling of each value. */
export function unb64u(s: string, code: LockCode = 'invalid'): Bytes {
  check(typeof s === 'string' && /^[A-Za-z0-9_-]*$/.test(s) && s.length % 4 !== 1, code);
  const b = atob(s.replaceAll('-', '+').replaceAll('_', '/')), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  // (the bits left over after the last byte have to be zero)
  const over = s.length % 4; if (over) check(b64u(out.subarray(out.length - (over - 1))) === s.slice(-over), code);
  return out;
}

/** What a lock is for, whose it is and its epoch, as bytes no other list of parts can make: each part after its length. */
export const context = (...parts: (string | number)[]) => join(...parts.flatMap((p) => { const b = utf8(String(p)); return [u32(b.length), b]; }));
export const epochOf = (n: number) => { check(Number.isInteger(n) && n >= 1 && n <= 0xffffffff); return n; };
/** The account key, checked and copied into a buffer of its own. */
export const accountKey = (ak: Uint8Array): Bytes => { check(ak instanceof Uint8Array && ak.length === 32); return new Uint8Array(ak); };

const NONE = new Uint8Array(32);
export async function hkdf(secret: Bytes) { return crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey', 'deriveBits']); }
/** HKDF-SHA-256 to bytes: for what is told, never for what locks. */
export const derive = async (secret: Bytes, about: Bytes, length: number): Promise<Bytes> => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: NONE, info: about }, await hkdf(secret), length * 8));
/** A secret, or one that's been made ready (hkdf) because it's wanted again and again. */
type Secret = Bytes | CryptoKey;
const lockKey = async (secret: Secret, salt: Bytes | null, about: Bytes) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: salt ?? NONE, info: about }, secret instanceof Uint8Array ? await hkdf(secret) : secret, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
/** AES-256-GCM under a key made from `secret` for this context alone. The context is bound in twice: in the key, and as additional data. */
export async function lock(secret: Secret, salt: Bytes | null, about: Bytes, plain: Bytes) {
  const iv = random(12); return { iv, box: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: about }, await lockKey(secret, salt, about), plain)) };
}
export async function unlock(secret: Secret, salt: Bytes | null, about: Bytes, iv: Bytes, box: Bytes): Promise<Bytes> {
  check(iv.length === 12 && box.length >= 16, 'wrong_key'); const key = await lockKey(secret, salt, about);
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: about }, key, box)); } catch { throw new LockError('wrong_key'); }
}
