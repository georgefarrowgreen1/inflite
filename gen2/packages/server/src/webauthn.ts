// Passkeys, checked here: the least of CBOR and COSE, and every check WebAuthn asks of a site. Nothing in this file
// knows about accounts. Whoever calls has already used up the challenge, and saves the new count itself. (Two do: identity, and
// the status page, which has to know the owner when nothing else answers.)
import { Refused } from '@inflite/contract';
import { b64u, unb64u } from './ids.ts';

export type Algorithm = -7 | -257;
export interface Passkey { id: string; key: string; alg: Algorithm; count: number; rp: string }
export interface Expected { challenge: string; rp: string; origins: string[] }
type Bytes = Uint8Array<ArrayBuffer>;
const PRESENT = 1, VERIFIED = 4, ELIGIBLE = 8, BACKED_UP = 16, HAS_KEY = 64, HAS_MORE = 128;
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const, P256 = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const wrong = () => new Refused('bad_request', 'That passkey didn’t answer as it should. Try again.', { field: 'passkey' });
function must(ok: unknown): asserts ok { if (!ok) throw wrong(); }
const sha256 = async (b: Bytes): Promise<Bytes> => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/* ---- reading ---- */
type Cbor = number | string | boolean | null | Bytes | Cbor[] | Map<Cbor, Cbor>;
/** One CBOR value and where it ends. Definite lengths only, and never more work than its bytes are worth. */
export function cbor(b: Bytes, at = 0, depth = 0): { v: Cbor; at: number } {
  must(at < b.length && depth < 8); const head = b[at++]!, major = head >> 5, info = head & 31; let n = info;
  if (info >= 24) { const size = [1, 2, 4][info - 24]; must(size && at + size <= b.length); n = 0; for (let i = 0; i < size; i++) n = n * 256 + b[at++]!; }
  const bytes = () => { must(at + n <= b.length); const x = b.slice(at, at + n); at += n; return x; };
  const next = () => { const r = cbor(b, at, depth + 1); at = r.at; return r.v; };
  switch (major) {
    case 0: return { v: n, at };
    case 1: return { v: -1 - n, at };
    case 2: { const v = bytes(); return { v, at }; }
    case 3: { const v = new TextDecoder().decode(bytes()); return { v, at }; }
    case 4: { must(n <= b.length - at); const v: Cbor[] = []; for (let i = 0; i < n; i++) v.push(next()); return { v, at }; }
    case 5: { must(n * 2 <= b.length - at); const v = new Map<Cbor, Cbor>(); for (let i = 0; i < n; i++) { const k = next(); must(!v.has(k)); v.set(k, next()); } return { v, at }; }
    case 7: { const v = info === 20 ? false : info === 21 ? true : info === 22 ? null : undefined; must(v !== undefined); return { v, at }; }
    default: throw wrong();
  }
}
/** A public key as authenticators write it → SPKI. */
async function readKey(m: Cbor): Promise<{ key: string; alg: Algorithm }> {
  must(m instanceof Map); const alg = m.get(3), part = (k: number) => { const x = m.get(k); must(x instanceof Uint8Array); return x; }; let k: CryptoKey;
  try {
    if (alg === -7) { must(m.get(1) === 2 && m.get(-1) === 1); const x = part(-2), y = part(-3); must(x.length === 32 && y.length === 32); k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64u(x), y: b64u(y) }, P256, true, ['verify']); }
    else { must(alg === -257 && m.get(1) === 3); const n = part(-1), e = part(-2); must(n.length >= 256 && n.length <= 512); k = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: b64u(n), e: b64u(e) }, RS256, true, ['verify']); }
  } catch { throw wrong(); }
  return { key: b64u(await crypto.subtle.exportKey('spki', k) as ArrayBuffer), alg };
}
interface AuthData { count: number; made?: { id: string; key: Cbor } }
/** What the authenticator says: for this site, someone there and verified. */
async function readAuthData(b: Bytes, rp: string, making: boolean): Promise<AuthData> {
  must(b.length >= 37 && equal(b.subarray(0, 32), await sha256(new TextEncoder().encode(rp) as Bytes)));
  const flags = b[32]!, count = new DataView(b.buffer, b.byteOffset).getUint32(33); must(flags & PRESENT);
  if (!(flags & VERIFIED)) throw new Refused('cannot', 'That passkey didn’t check it was you. Turn on a screen lock, Face ID or a PIN for it, then try again.', { field: 'passkey' });
  must(flags & ELIGIBLE || !(flags & BACKED_UP)); must(!!(flags & HAS_KEY) === making);
  let at = 37, made: AuthData['made'];
  if (making) { must(b.length >= 55); const n = (b[53]! << 8) | b[54]!; must(n >= 1 && n <= 1023 && b.length > 55 + n); const k = cbor(b, 55 + n); made = { id: b64u(b.subarray(55, 55 + n)), key: k.v }; at = k.at; }
  if (flags & HAS_MORE) at = cbor(b, at).at;
  must(at === b.length); return { count, made };
}
/** What the browser says: this kind of request, this challenge, one of our own pages and not one inside another site's. */
async function checkClient(b: Bytes, type: string, x: Expected): Promise<Bytes> {
  let c: { type?: unknown; challenge?: unknown; origin?: unknown; crossOrigin?: unknown; topOrigin?: unknown };
  try { c = JSON.parse(new TextDecoder().decode(b)); } catch { throw wrong(); }
  must(c && typeof c === 'object' && c.type === type && c.challenge === x.challenge && typeof c.origin === 'string' && x.origins.includes(c.origin) && (c.crossOrigin === undefined || c.crossOrigin === false) && c.topOrigin === undefined);
  return sha256(b);
}
export interface Credential { id?: unknown; rawId?: unknown; type?: unknown; response?: unknown; clientExtensionResults?: unknown }
function open(c: Credential, ...need: string[]) {
  const r = c.response as Record<string, unknown> | undefined; must(typeof c.id === 'string' && /^[A-Za-z0-9_-]{1,1364}$/.test(c.id) && c.rawId === c.id && c.type === 'public-key' && r && typeof r === 'object');
  // (what a passkey's PRF gives opens the account key, so it must never leave the device. Better to stop than to have seen it)
  const prf = (c.clientExtensionResults as { prf?: { results?: unknown } } | undefined)?.prf; if (prf?.results) throw new Refused('bad_request', 'That passkey answer had something secret in it, so it wasn’t used.', { field: 'passkey' });
  const bytes = (v: unknown): Bytes => { must(typeof v === 'string' && v.length <= 100000); try { return unb64u(v); } catch { throw wrong(); } };
  return { id: c.id, parts: need.map((k) => bytes(r[k])), user: typeof r.userHandle === 'string' && r.userHandle ? r.userHandle : null };
}
export const idOf = (c: Credential) => open(c).id;

/** A new passkey. (Who made the authenticator isn't asked for: `attestation: 'none'`.) */
export async function checkMade(c: Credential, x: Expected): Promise<Passkey> {
  const { id, parts: [client, object] } = open(c, 'clientDataJSON', 'attestationObject'); await checkClient(client!, 'webauthn.create', x);
  const { v, at } = cbor(object!); must(v instanceof Map && at === object!.length); const data = v.get('authData'); must(data instanceof Uint8Array);
  const a = await readAuthData(data, x.rp, true); must(a.made && a.made.id === id);
  if (id.length > 200) throw new Refused('cannot', 'That kind of passkey can’t be kept here. Try your phone or your computer instead.', { field: 'passkey' });
  return { id, ...await readKey(a.made.key), count: a.count, rp: x.rp };
}
/** A passkey used. Gives its new count, and whose it says it is. */
export async function checkUsed(p: Passkey, c: Credential, x: Expected): Promise<{ count: number; user: string | null }> {
  const { id, user, parts: [client, data, sig] } = open(c, 'clientDataJSON', 'authenticatorData', 'signature'); must(id === p.id && p.rp === x.rp);
  const hash = await checkClient(client!, 'webauthn.get', x), a = await readAuthData(data!, x.rp, false), signed = new Uint8Array(data!.length + 32); signed.set(data!); signed.set(hash, data!.length);
  const spki = unb64u(p.key); let ok = false;
  const raw = p.alg === -7 ? rawSignature(sig!) : sig!;
  // (a key that isn't the kind it's kept as can't have signed anything)
  try {
    if (p.alg === -7) ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('spki', spki, P256, false, ['verify']), raw, signed);
    else if (p.alg === -257) ok = await crypto.subtle.verify(RS256.name, await crypto.subtle.importKey('spki', spki, RS256, false, ['verify']), raw, signed);
  } catch { ok = false; }
  must(ok);
  // (one that counts must count up: one that's fallen behind is a copy)
  if ((a.count || p.count) && a.count <= p.count) throw new Refused('cannot', 'That passkey may have been copied, so it wasn’t used. Use another one, and remove it in Settings.', { field: 'passkey' });
  return { count: a.count, user };
}
/** An ECDSA signature as authenticators write it (DER) → the 64 bytes Web Crypto wants. */
function rawSignature(b: Bytes): Bytes {
  must(b.length >= 8 && b.length <= 72 && b[0] === 0x30 && b[1] === b.length - 2); const out = new Uint8Array(64); let at = 2;
  for (const end of [32, 64]) { must(b[at] === 2); let n = b[at + 1]!; at += 2; must(n >= 1 && at + n <= b.length && !(b[at]! & 0x80)); if (b[at] === 0 && n > 1) { must(b[at + 1]! & 0x80); at++; n--; } must(n <= 32); out.set(b.subarray(at, at + n), end - n); at += n; }
  must(at === b.length); return out;
}

/* ---- asking ---- */
/** SHA-256 of `inflight/prf/v1`: the first generation's, so one prompt opens both. */
const PRF = 'NBTZI9-f6bLPIJ3A6IPjoazSWLwkp1yn0QSnxPMr79A', extensions = { prf: { eval: { first: PRF } } }, WAIT = 120000;
const listed = (ids: string[]) => ids.map((id) => ({ type: 'public-key', id }));
export const toMake = (o: { challenge: string; rp: string; user: string; name: string; not: string[] }): Record<string, unknown> => ({
  challenge: o.challenge, rp: { id: o.rp, name: 'InFlite' }, user: { id: b64u(new TextEncoder().encode(o.user)), name: o.name, displayName: o.name }, timeout: WAIT, attestation: 'none',
  pubKeyCredParams: [-7, -257].map((alg) => ({ type: 'public-key', alg })), excludeCredentials: listed(o.not), authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, extensions,
});
type Using = { challenge: string; rp: string; only?: string[] };
/** To say who it is and no more: for a page where nothing's opened, which so never has what would open the account key. */
export const toProve = (o: Using): Record<string, unknown> => ({ challenge: o.challenge, rpId: o.rp, timeout: WAIT, userVerification: 'required', allowCredentials: listed(o.only ?? []) });
/** To say who it is, and open what's theirs. */
export const toUse = (o: Using): Record<string, unknown> => ({ ...toProve(o), extensions });
