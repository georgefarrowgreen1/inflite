// A passkey, and the browser it's used from, in software. It makes and signs just what a real one does (`make`, `use`),
// and can be told to get any part wrong. The result is what PublicKeyCredential.toJSON() gives, less the PRF result, which
// a real page takes out before it sends anything: ask `prf` for that.
const enc = new TextEncoder();
export const b64 = (b: Uint8Array | ArrayBuffer) => Buffer.from(b as Uint8Array).toString('base64url');
export const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'));
const cat = (...all: Uint8Array[]) => new Uint8Array(Buffer.concat(all));
const sha = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', b as Uint8Array<ArrayBuffer>));

type Cbor = number | string | Uint8Array | Map<Cbor, Cbor>;
export function cborOf(v: Cbor): Uint8Array {
  const head = (major: number, n: number) => n < 24 ? Uint8Array.of(major << 5 | n) : n < 256 ? Uint8Array.of(major << 5 | 24, n) : Uint8Array.of(major << 5 | 25, n >> 8, n & 255);
  if (typeof v === 'number') return v < 0 ? head(1, -1 - v) : head(0, v);
  if (typeof v === 'string') return cat(head(3, enc.encode(v).length), enc.encode(v));
  if (v instanceof Uint8Array) return cat(head(2, v.length), v);
  return cat(head(5, v.size), ...[...v].flatMap(([k, x]) => [cborOf(k), cborOf(x)]));
}
/** Web Crypto's 64-byte signature → DER, as authenticators write it. */
function der(sig: Uint8Array) {
  const int = (b: Uint8Array) => { let i = 0; while (i < b.length - 1 && !b[i]) i++; const x = b.subarray(i), y = x[0]! & 128 ? cat(Uint8Array.of(0), x) : x; return cat(Uint8Array.of(2, y.length), y); };
  const both = cat(int(sig.subarray(0, 32)), int(sig.subarray(32))); return cat(Uint8Array.of(0x30, both.length), both);
}
export interface Held { id: string; rp: string; user: string; alg: -7 | -257; keys: CryptoKeyPair; count: number; secret: Uint8Array }
/** Each is what it would be if nobody lied. */
export interface Lie { origin?: string; challenge?: string; type?: string; rp?: string; crossOrigin?: boolean; verified?: boolean; present?: boolean; count?: number; id?: string; user?: string | null; signWith?: Held; after?: (credential: Record<string, unknown> & { response: Record<string, unknown> }) => void }
export interface MakeOptions { challenge: string; rp: { id: string }; user: { id: string }; excludeCredentials?: { id: string }[]; authenticatorSelection?: { userVerification?: string } }
export interface UseOptions { challenge: string; rpId: string; allowCredentials?: { id: string }[] }

export class Authenticator {
  held: Held[] = []; origin: string; counts: boolean;
  constructor(o: { origin?: string; counts?: boolean } = {}) { this.origin = o.origin ?? 'https://2.inflite.ai'; this.counts = o.counts ?? false; }
  async make(options: Record<string, unknown>, alg: -7 | -257 = -7, lie: Lie = {}): Promise<Record<string, unknown>> {
    const o = options as unknown as MakeOptions; if (this.held.some((h) => o.excludeCredentials?.some((x) => x.id === h.id))) throw new Error('InvalidStateError');
    const keys = await (alg === -7 ? crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) : crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1) }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const h: Held = { id: lie.id ?? b64(crypto.getRandomValues(new Uint8Array(20))), rp: o.rp.id, user: o.user.id, alg, keys, count: this.counts ? 1 : 0, secret: crypto.getRandomValues(new Uint8Array(32)) }, j = await crypto.subtle.exportKey('jwk', keys.publicKey) as JsonWebKey, raw = bytes(h.id);
    const cose = alg === -7 ? new Map<Cbor, Cbor>([[1, 2], [3, -7], [-1, 1], [-2, bytes(j.x!)], [-3, bytes(j.y!)]]) : new Map<Cbor, Cbor>([[1, 3], [3, -257], [-1, bytes(j.n!)], [-2, bytes(j.e!)]]);
    const data = cat(await this.#about(h, lie, 0x40), new Uint8Array(16), Uint8Array.of(raw.length >> 8, raw.length & 255), raw, cborOf(cose));
    const c = { id: h.id, rawId: h.id, type: 'public-key', authenticatorAttachment: 'platform', clientExtensionResults: { prf: { enabled: true } }, response: { clientDataJSON: this.#client('webauthn.create', o.challenge, lie), attestationObject: b64(cborOf(new Map<Cbor, Cbor>([['fmt', 'none'], ['attStmt', new Map()], ['authData', data]]))), transports: ['internal'] } };
    this.held.push(h); lie.after?.(c); return c;
  }
  async use(options: Record<string, unknown>, lie: Lie = {}, pick?: string): Promise<Record<string, unknown>> {
    const o = options as unknown as UseOptions, only = o.allowCredentials?.length ? o.allowCredentials.map((x) => x.id) : null;
    const h = this.held.find((x) => pick ? x.id === pick : x.rp === o.rpId && (!only || only.includes(x.id))); if (!h) throw new Error('NotAllowedError'); if (this.counts) h.count++;
    const client = this.#client('webauthn.get', o.challenge, lie), data = await this.#about(h, lie), by = lie.signWith ?? h, signed = cat(data, await sha(bytes(client))) as Uint8Array<ArrayBuffer>;
    const sig = new Uint8Array(await crypto.subtle.sign(by.alg === -7 ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5', by.keys.privateKey, signed)), user = lie.user === undefined ? h.user : lie.user;
    const c = { id: lie.id ?? h.id, rawId: lie.id ?? h.id, type: 'public-key', authenticatorAttachment: 'platform', clientExtensionResults: {}, response: { clientDataJSON: client, authenticatorData: b64(data), signature: b64(by.alg === -7 ? der(sig) : sig), ...(user ? { userHandle: user } : {}) } };
    lie.after?.(c); return c;
  }
  /** What the passkey's PRF gives for InFlite's salt: 32 bytes that never leave the device. */
  async prf(id: string): Promise<Uint8Array> { const h = this.held.find((x) => x.id === id)!; return new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', h.secret as Uint8Array<ArrayBuffer>, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode('inflight/prf/v1'))); }
  async spki(id: string) { return b64(await crypto.subtle.exportKey('spki', this.held.find((x) => x.id === id)!.keys.publicKey) as ArrayBuffer); }
  async #about(h: Held, lie: Lie, more = 0) {
    const n = lie.count ?? h.count; return cat(await sha(enc.encode(lie.rp ?? h.rp)), Uint8Array.of((lie.present === false ? 0 : 1) | (lie.verified === false ? 0 : 4) | 8 | 16 | more), Uint8Array.of(n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255));
  }
  #client(type: string, challenge: string, lie: Lie) { return b64(enc.encode(JSON.stringify({ type: lie.type ?? type, challenge: lie.challenge ?? challenge, origin: lie.origin ?? this.origin, crossOrigin: lie.crossOrigin ?? false }))); }
}
