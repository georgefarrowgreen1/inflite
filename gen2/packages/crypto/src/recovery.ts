// The recovery key: 25 random Crockford characters (125 bits) and one that checks them, printed in fours.
import { check, context, derive, b64u, random, utf8, type Bytes } from './bytes.ts';
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', LENGTH = 26;
// The check character makes x → 2x + d over GF(32) end at zero. That catches every single wrong character and every two
// swapped, since doubling takes 31 steps to come round and the key is shorter than that.
const twice = (x: number) => ((x << 1) ^ (x & 16 ? 0x25 : 0)) & 31;
const sum = (s: string) => [...s].reduce((x, c) => twice(x) ^ ALPHABET.indexOf(c), 0);
const fours = (s: string) => s.match(/.{1,4}/g)!.join('-');
/** The key as its 26 characters, however it was typed. Throws `mistyped`. */
export function readRecovery(code: string): string {
  check(typeof code === 'string' && code.length <= 200, 'mistyped');
  const s = code.normalize('NFKC').toUpperCase().replace(/[\s\p{Pd}\p{Cf}]/gu, '').replaceAll('O', '0').replace(/[IL]/g, '1');
  check(s.length === LENGTH && [...s].every((c) => ALPHABET.includes(c)) && sum(s) === 0, 'mistyped'); return s;
}
export const recoverySecret = (code: string): Bytes => utf8(readRecovery(code));
/** What the wrap is filed under, so the key alone finds its account. It says nothing about the key. */
export async function recoveryHint(code: string) {
  let n = 0n; for (const b of await derive(recoverySecret(code), context('inflite2/recovery-hint/1'), 5)) n = (n << 8n) | BigInt(b);
  let s = ''; for (let i = 35n; i >= 0n; i -= 5n) s += ALPHABET[Number((n >> i) & 31n)]; return fours(s);
}
/** Shows the server you hold the key, without helping it open anything. The server keeps only a hash of this, and asks for it before handing over the wrap. */
export const recoveryProof = async (code: string) => b64u(await derive(recoverySecret(code), context('inflite2/recovery-proof/1'), 32));
/** A new recovery key: `code` to write down (shown once, never sent), and `hint`, which is safe to keep. */
export async function newRecoveryKey(): Promise<{ code: string; hint: string }> {
  let s = ''; for (const b of random(LENGTH - 1)) s += ALPHABET[b & 31];
  s += ALPHABET[twice(sum(s))]; return { code: fours(s), hint: await recoveryHint(s) };
}
