// Notifications to a browser: Web Push. What's sent is locked to the device (RFC 8291, aes128gcm), so Apple, Google or Mozilla's
// service sees that something was sent and never what; and signed (RFC 8292) with a key made here on first use. Nothing in this
// file knows who's told, or keeps where they are. (Two do: live, for people's devices, and the status page, for anyone's.)
import { b64u, unb64u } from './ids.ts';
import { hashText, keep, reveal } from './seal.ts';

const enc = new TextEncoder(), EC = { name: 'ECDSA', namedCurve: 'P-256' } as const, DH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const join = (...a: Uint8Array[]) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of a) { out.set(x, at); at += x.length; } return out; };
/** The services browsers use. Any other address is refused, so a subscription can't point this at anywhere else. (Apple's two for
 *  apps are under the same name as Safari's, and take another signature: services/live/src/apns.ts.) */
const SERVICES = ['fcm.googleapis.com', 'android.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com', '*.push.apple.com', '*.notify.windows.com'], APPS = ['api.push.apple.com', 'api.sandbox.push.apple.com'];
export const pushable = (endpoint: string) => { try { const u = new URL(endpoint); return endpoint.length <= 1000 && u.protocol === 'https:' && !u.port && !u.username && !u.password && !APPS.includes(u.hostname) && SERVICES.some((s) => s.startsWith('*.') ? u.hostname.endsWith(s.slice(1)) : u.hostname === s); } catch { return false; } };

/* ---- the key that says it's InFlite ---- */
/** Whoever has this has a `meta` table (k, v). KEEP_KEY locks the key there. */
export interface Keeps { DB: D1Database; KEEP_KEY: string }
export interface Vapid { pub: string; key: CryptoKey }
const keys = new WeakMap<D1Database, Vapid>();
async function makeOrRead({ DB, KEEP_KEY }: Keeps, whose: string): Promise<Vapid> {
  const read = () => DB.prepare("SELECT v FROM meta WHERE k = 'vapid'").first<{ v: string }>(); let row = await read();
  if (!row) {
    const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']) as CryptoKeyPair, v = { pub: b64u(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer), key: await keep(KEEP_KEY, 'vapid', whose, JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey))) };
    // (two at once: the first kept is the one both use)
    await DB.prepare("INSERT INTO meta (k, v) VALUES ('vapid', ?1) ON CONFLICT DO NOTHING").bind(JSON.stringify(v)).run(); row = await read();
  }
  const v = JSON.parse(row!.v) as { pub: string; key: string };
  return { pub: v.pub, key: await crypto.subtle.importKey('jwk', JSON.parse(await reveal(KEEP_KEY, 'vapid', whose, v.key)), EC, false, ['sign']) };
}
/** `whose`: the service, always by the same name. Every browser's subscription is tied to this key, so one that won't open is an error and never made again.
 *  (It's kept once it's here, not while it's on its way: a request that's given up never gets its answer, and whoever waited for it wouldn't either) */
export async function vapid(env: Keeps, whose: string): Promise<Vapid> { let v = keys.get(env.DB); if (!v) keys.set(env.DB, v = await makeOrRead(env, whose)); return v; }
export async function authorization(v: Vapid, endpoint: string, contact: string, now: number): Promise<string> {
  const part = (x: unknown) => b64u(enc.encode(JSON.stringify(x))), text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact })}`;
  return `vapid t=${text}.${b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc.encode(text)))}, k=${v.pub}`;
}

/* ---- locking a note to a device ---- */
export interface Sub { endpoint: string; p256dh: string; auth: string }
/** Whether a note could be locked with these: to be asked before a subscription's kept. */
export async function keysLoad(k: Pick<Sub, 'p256dh' | 'auth'>): Promise<boolean> { try { const p = unb64u(k.p256dh); if (p.length !== 65 || p[0] !== 4 || unb64u(k.auth).length !== 16) return false; await crypto.subtle.importKey('raw', p, DH, false, []); return true; } catch { return false; } }
async function hkdf(salt: Uint8Array<ArrayBuffer>, from: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, n: number) { return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', from, 'HKDF', false, ['deriveBits']), n * 8)); }
/** `mine` and `salt` are made fresh each time; only a test gives them. */
export async function lock(sub: Pick<Sub, 'p256dh' | 'auth'>, text: Uint8Array, mine?: CryptoKeyPair, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array<ArrayBuffer>> {
  const pair = mine ?? await crypto.subtle.generateKey(DH, true, ['deriveBits']) as CryptoKeyPair, theirs = unb64u(sub.p256dh), pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, DH, false, []) } as SubtleCryptoDeriveKeyAlgorithm & EcdhKeyDeriveParams, pair.privateKey, 256));
  const from = await hkdf(unb64u(sub.auth), shared, join(enc.encode('WebPush: info\0'), theirs, pub), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, from, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, from, enc.encode('Content-Encoding: nonce\0'), 12);
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(text, new Uint8Array([2])))), head = new Uint8Array(21);
  head.set(salt); new DataView(head.buffer).setUint32(16, 4096); head[20] = pub.length; return join(head, pub, box);
}
/** A note as the device gets it, never over what one message may hold: a long body is cut, not refused. */
export function fit(n: { title?: string; body?: string | undefined; url?: string; tag?: string | undefined; k?: string }, most = 3900): Uint8Array {
  // (what's past `most` could never fit, and cutting it off forty at a time could take seconds)
  let body = (n.body ?? '').slice(0, most + 1), out = enc.encode(JSON.stringify({ ...n, body }));
  while (out.length > most && body) { body = [...body].slice(0, -40).join('').trimEnd(); out = enc.encode(JSON.stringify({ ...n, body: body && `${body}…` })); }
  return out;
}

/* ---- sending ---- */
/** `gone`: that browser's subscription is over, so let go of it. `again`: worth another go in so many seconds. */
export type Sent = 'sent' | 'gone' | 'refused' | { again: number };
export interface Pushing {
  key: Vapid; /** where whoever runs a notification service can find whoever's sending */ contact: string;
  now: number; /** when it stops being worth bringing */ until: number; /** a newer note with the same tag takes the place of one still waiting */ tag?: string | undefined;
  /** how it goes out: whoever calls says how long to wait */ post(url: string, init: RequestInit): Promise<Response>;
  /** told of an answer nobody expected, for the log */ refused?(status: number): void;
}
/** Sends one browser what `fit` made. Throws only if it couldn't be made ready to go: the browser's keys, or ours, don't load. */
export async function push(sub: Sub, text: Uint8Array, o: Pushing): Promise<Sent> {
  if (!pushable(sub.endpoint)) return 'refused';
  const headers: Record<string, string> = { authorization: await authorization(o.key, sub.endpoint, o.contact, o.now), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(Math.max(0, Math.round((o.until - o.now) / 1000))), urgency: 'high' }, body = await lock(sub, text);
  // (the service sees only a hash, different for each device)
  if (o.tag) headers.topic = (await hashText(`${sub.auth} ${o.tag}`)).slice(0, 32);
  let r: Response; try { r = await o.post(sub.endpoint, { method: 'POST', headers, body, redirect: 'manual' }); } catch { return { again: 60 }; }
  r.body?.cancel().catch(() => {});
  if (r.ok) return 'sent'; if (r.status === 404 || r.status === 410) return 'gone';
  if (r.status === 429 || r.status >= 500) return { again: after(r, o.now, 60) };
  o.refused?.(r.status); return 'refused';
}
/** Retry-After, in seconds or as a date. */
export function after(r: Response, now: number, otherwise = 300): number {
  const v = r.headers.get('retry-after'), s = v === null ? NaN : /^\d+$/.test(v.trim()) ? Number(v) : (Date.parse(v) - now) / 1000;
  return Number.isFinite(s) ? Math.min(86400, Math.max(10, Math.ceil(s))) : otherwise;
}
