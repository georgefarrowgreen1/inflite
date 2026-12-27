// Locking at rest what a service must be able to read back: connection keys, first-generation sessions, feed addresses.
// AES-256-GCM under a key made for one purpose from KEEP_KEY, bound to whose it is, so a row copied elsewhere won't open.
// (What only a person's devices may read is sealed in packages/crypto, and never has its key here.)
import { b64u, unb64u } from './ids.ts';
const enc = new TextEncoder(), dec = new TextDecoder(), keys = new Map<string, Promise<CryptoKey>>();
function keyFor(master: string, purpose: string) {
  if (!master || master.length < 32) throw new Error('KEEP_KEY is missing or too short');
  const id = `${purpose}\n${master}`; let k = keys.get(id);
  if (!k) { if (keys.size > 32) keys.clear(); keys.set(id, k = crypto.subtle.importKey('raw', enc.encode(master), 'HKDF', false, ['deriveKey']).then((m) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(`inflite/keep/1/${purpose}`) }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']))); }
  return k;
}
export async function keep(master: string, purpose: string, whose: string, text: string) { const iv = crypto.getRandomValues(new Uint8Array(12)), box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(whose) }, await keyFor(master, purpose), enc.encode(text)); return `k1.${b64u(iv)}.${b64u(box)}`; }
export async function reveal(master: string, purpose: string, whose: string, kept: string) { const [v, iv, box] = kept.split('.'); if (v !== 'k1' || !iv || !box) throw new Error('not a kept value'); return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv), additionalData: enc.encode(whose) }, await keyFor(master, purpose), unb64u(box))); }
export const hashText = async (s: string) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
/** Compares two secrets without saying how much of them matched. */
export function same(a: string, b: string) { const x = enc.encode(a), y = enc.encode(b); let d = x.length ^ y.length; for (let i = 0; i < x.length; i++) d |= x[i]! ^ (y[i % (y.length || 1)] ?? 0); return d === 0; }
export async function hmac(secretText: string, text: string) { const k = await crypto.subtle.importKey('raw', enc.encode(secretText), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(text))); }
