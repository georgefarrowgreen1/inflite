import { readFileSync } from 'node:fs'; import type { LockCode, NewWrap, Sealed } from '../src/index.ts'; import type { PrivateJwk } from '../src/pairs.ts';
interface Vectors {
  ak: string; prf: string; prfSalt: string; ask: string; recovery: { code: string; hint: string; proof: string }; device: PrivateJwk; keys: { box: string; sign: string }; sealed: Sealed[];
  wraps: Record<'passkey' | 'recovery' | 'device' | 'trusted', NewWrap>; note: { id: string; epoch: number; sealed: string; note: { title: string; body: string } }; opened: { text: string; sig: string }; words: { key: string; nonce: string; part: string; commit: string; say: string };
  keyWords: { account: string; box: string; say: string }; was: { ak: string; sealed: Sealed }; renewal: { from: number; others: boolean; text: string };
  gen1: { password: string; argon2: { salt: string; vault: string }; pbkdf2: { salt: string; vault: string }; passkey: { vault: string } };
}
/** One of each format, made by another implementation (Python's cryptography, from docs/keys.md) with invented keys. */
export const v = JSON.parse(readFileSync(new URL('./vectors.json', import.meta.url), 'utf8')) as Vectors;
export const un = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'));
export const b = (x: Uint8Array) => Buffer.from(x).toString('base64url');
/** For assert.rejects: refused for this reason, and saying nothing it was given. */
export const why = (code: LockCode, ...secrets: string[]) => (e: unknown) => { const x = e as { name: string; code: string; message: string }; return x.name === 'LockError' && x.code === code && !secrets.some((s) => x.message.includes(s)); };
/** The same text with one bit changed at a byte. */
export const flip = (s: string, at: number) => { const x = un(s); x[at < 0 ? x.length + at : at]! ^= 1; return b(x); };
