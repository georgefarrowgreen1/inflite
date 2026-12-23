// Notifications: Web Push. What's sent is locked to the device (RFC 8291, aes128gcm), so Apple, Google or Mozilla's
// service sees that something was sent and never what; and signed (RFC 8292) with a key made here on first use. The iPhone app's
// go the same way with another signature: ./apns.ts.
import { Refused } from '@inflite/contract';
import { b64u, hashText, keep, ms, reveal, unb64u } from '@inflite/server';
import { appleReady, atApple, isApple, sendApple } from './apns.ts';
import { after, reach } from './safe.ts';
import { broke, type Deps, type Env, type Note } from './types.ts';

const enc = new TextEncoder(), EC = { name: 'ECDSA', namedCurve: 'P-256' } as const, DH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const join = (...a: Uint8Array[]) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of a) { out.set(x, at); at += x.length; } return out; };
/** The services browsers use. Any other address is refused, so a subscription can't point this at anywhere else. */
const SERVICES = ['fcm.googleapis.com', 'android.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com', '*.push.apple.com', '*.notify.windows.com'];
export const pushable = (endpoint: string) => { try { const u = new URL(endpoint); return endpoint.length <= 1000 && u.protocol === 'https:' && !u.port && !u.username && !u.password && SERVICES.some((s) => s.startsWith('*.') ? u.hostname.endsWith(s.slice(1)) : u.hostname === s) && (!atApple(endpoint) || isApple(endpoint)); } catch { return false; } };

/* ---- the key that says it's InFlite ---- */
interface Vapid { pub: string; key: CryptoKey }
const keys = new WeakMap<D1Database, Promise<Vapid>>();
async function makeOrRead(env: Env): Promise<Vapid> {
  const read = () => env.DB.prepare("SELECT v FROM meta WHERE k = 'vapid'").first<{ v: string }>(); let row = await read();
  if (!row) {
    const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']) as CryptoKeyPair, v = { pub: b64u(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer), key: await keep(env.KEEP_KEY, 'vapid', 'live', JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey))) };
    // (two at once: the first kept is the one both use)
    await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('vapid', ?1) ON CONFLICT DO NOTHING").bind(JSON.stringify(v)).run(); row = await read();
  }
  const v = JSON.parse(row!.v) as { pub: string; key: string };
  return { pub: v.pub, key: await crypto.subtle.importKey('jwk', JSON.parse(await reveal(env.KEEP_KEY, 'vapid', 'live', v.key)), EC, false, ['sign']) };
}
export function vapid(env: Env): Promise<Vapid> { let v = keys.get(env.DB); if (!v) { v = makeOrRead(env); keys.set(env.DB, v); v.catch(() => keys.delete(env.DB)); } return v; }
export async function authorization(v: Vapid, endpoint: string, contact: string, now: number): Promise<string> {
  const part = (x: unknown) => b64u(enc.encode(JSON.stringify(x))), text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact })}`;
  return `vapid t=${text}.${b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc.encode(text)))}, k=${v.pub}`;
}

/* ---- locking a note to a device ---- */
export interface Sub { endpoint: string; p256dh: string; auth: string }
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
/** A note as the device gets it, never over what one message may hold: a long body is cut, not refused. (Its kind has done its work here.) */
export function pack({ kind: _k, urgent: _u, until: _t, ...n }: Note, most = 3900): Uint8Array {
  let body = n.body ?? '', out = enc.encode(JSON.stringify({ ...n, body }));
  while (out.length > most && body) { body = [...body].slice(0, -40).join('').trimEnd(); out = enc.encode(JSON.stringify({ ...n, body: body && `${body}…` })); }
  return out;
}

/* ---- devices ---- */
export async function remember(env: Env, account: string, access: string, s: Sub, name: string, now: number) {
  if (!pushable(s.endpoint)) throw new Refused('cannot', 'This browser’s notifications go through a service InFlite doesn’t know.');
  if (isApple(s.endpoint) && !appleReady(env)) throw new Refused('cannot', 'Notifications in the app aren’t set up yet.');
  let ok = false; try { const p = unb64u(s.p256dh); ok = p.length === 65 && p[0] === 4 && unb64u(s.auth).length === 16; if (ok) await crypto.subtle.importKey('raw', p, DH, false, []); } catch { ok = false; }
  if (!ok) throw new Refused('bad_request', 'Those notification keys aren’t right.');
  const hash = await hashText(s.endpoint), sub = await keep(env.KEEP_KEY, 'push', account, JSON.stringify(s));
  await env.DB.batch([
    // (an app says this each time it opens, so how it has been doing is kept: turning it off and on begins again)
    env.DB.prepare('INSERT INTO devices (hash, account, access, name, sub, made) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (hash) DO UPDATE SET sent = CASE WHEN account = ?2 THEN sent END, failing = CASE WHEN account = ?2 THEN failing END, why = CASE WHEN account = ?2 THEN why END, account = ?2, access = ?3, name = ?4, sub = ?5, made = ?6').bind(hash, account, access, name, sub, now),
    env.DB.prepare('DELETE FROM devices WHERE account = ?1 AND hash NOT IN (SELECT hash FROM devices WHERE account = ?1 ORDER BY made DESC LIMIT 20)').bind(account),
    // (the one that stopped is this one, back under another address)
    env.DB.prepare('DELETE FROM lost WHERE account = ?1 AND (hash = ?2 OR name = ?3)').bind(account, hash, name),
  ]);
}
/** When a note stops being worth bringing: a day on, or sooner if it says so. */
export const endsAt = (n: Pick<Note, 'until'>, at: number) => Math.min(at + 864e5, n.until ? ms(n.until) : Infinity);
export type Sent = 'sent' | 'gone' | 'refused' | { again: number };
export async function sendTo(env: Env, d: Deps, sub: Sub, n: Note, at: number): Promise<Sent> {
  if (isApple(sub.endpoint)) return sendApple(env, d, sub, n, at);
  const contact = env.ORIGIN ?? 'https://2.inflite.ai', headers: Record<string, string> = { authorization: await authorization(await vapid(env), sub.endpoint, contact, d.now()), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(Math.max(0, Math.round((endsAt(n, at) - d.now()) / 1000))), urgency: 'high' };
  // (a newer note with the same tag takes the place of one still waiting; the service sees only a hash, different for each device)
  if (n.tag) headers.topic = (await hashText(`${sub.auth} ${n.tag}`)).slice(0, 32);
  let r: Response; try { r = await reach(d, sub.endpoint, { method: 'POST', headers, body: await lock(sub, pack(n)), redirect: 'manual' }, { check: (u) => { if (!pushable(u.href)) throw new Error('elsewhere'); }, wait: 10000, most: 64 * 1024 }); } catch { return { again: 60 }; }
  r.body?.cancel().catch(() => {});
  if (r.ok) return 'sent'; if (r.status === 404 || r.status === 410) return 'gone';
  if (r.status === 429 || r.status >= 500) return { again: after(r, d.now(), 60) };
  broke('push', { name: 'refused', status: r.status }); return 'refused';
}
/** How it went with one device. `later`: its service asked to wait, or didn't answer, and says how many seconds. */
export interface Went { hash: string; name: string; went: 'sent' | 'refused' | 'gone' | 'later'; seconds?: number }
/** Writes down how a device is doing. `later` is for one that has been tried enough. One that has gone is kept as lost, so that they can be told it stopped. */
export async function stands(env: Env, account: string, { hash, name, went }: Went, now: number): Promise<void> {
  const db = env.DB, one = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(account, hash, now, ...v);
  try {
    if (went === 'gone') await db.batch([one('INSERT INTO lost (account, hash, name, at) VALUES (?1, ?2, ?4, ?3) ON CONFLICT (account, hash) DO UPDATE SET name = ?4, at = ?3', name), db.prepare('DELETE FROM devices WHERE account = ?1 AND hash = ?2').bind(account, hash)]);
    else if (went === 'sent') await one('UPDATE devices SET sent = ?3, failing = NULL, why = NULL WHERE account = ?1 AND hash = ?2').run();
    else await one('UPDATE devices SET failing = coalesce(failing, ?3), why = ?4 WHERE account = ?1 AND hash = ?2', went === 'refused' ? 'refused' : 'unreachable').run();
  } catch (e) { broke('push:device', e); }
}
/** Sends a note to an account's devices, all at once, and says how it went with each. (Whether it should go is ./notices.ts's to say, and nothing else calls this) */
export async function notify(env: Env, d: Deps, account: string, n: Note, at: number, only?: string): Promise<Went[]> {
  const { results } = await env.DB.prepare(`SELECT hash, name, sub FROM devices WHERE account = ?1${only ? ' AND hash = ?2' : ''}`).bind(...only ? [account, only] : [account]).all<{ hash: string; name: string; sub: string }>();
  return Promise.all(results.map(async ({ hash, name, sub }) => {
    let s: Sent = 'refused'; try { s = await sendTo(env, d, JSON.parse(await reveal(env.KEEP_KEY, 'push', account, sub)) as Sub, n, at); } catch (e) { broke('push', e); }
    if (typeof s !== 'string') return { hash, name, went: 'later', seconds: s.again }; const went = { hash, name, went: s }; await stands(env, account, went, d.now()); return went;
  }));
}
