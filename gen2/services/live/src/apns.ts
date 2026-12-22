// Notifications in the iPhone app. A web page there can't be sent to, so the app is: through Apple, signed with the owner's
// own key. Apple is given the same few general words for every note. The real ones go beside them, locked to that phone as a
// browser's are (push.ts), and the app opens them there. Until the owner's key is set, the app is told this isn't ready.
import { b64u, hashText } from '@inflite/server';
import { lapses, lock, pack, type Sent, type Sub } from './push.ts';
import { after, reach } from './safe.ts';
import { broke, type Deps, type Env, type Note } from './types.ts';

const enc = new TextEncoder(), HOSTS = ['api.push.apple.com', 'api.sandbox.push.apple.com'];
/** At one of Apple's two hosts for apps, whether or not it's an address we'd send to. (Safari's own push is elsewhere.) */
export const atApple = (endpoint: string) => { try { return HOSTS.includes(new URL(endpoint).hostname); } catch { return false; } };
/** One iPhone's address there, exactly as the app makes it. */
export const isApple = (endpoint: string) => HOSTS.some((h) => endpoint.startsWith(`https://${h}/3/device/`) && /^[0-9a-f]{64,200}$/i.test(endpoint.slice(h.length + 18)));
/** The team and the app, from APPLE_APP: TEAMID.bundle.id */
const appOf = (env: Env) => { const m = /^([A-Za-z0-9]+)\.([A-Za-z0-9.-]+)$/.exec(env.APPLE_APP ?? ''); return m && { team: m[1]!, topic: m[2]! }; };
export const appleReady = (env: Env) => !!(appOf(env) && env.APNS_KEY && env.APNS_KEY_ID);

/* ---- the owner's signature ---- */
/** Apple takes one for an hour, and minds a new one more often than every twenty minutes. */
const LASTS = 40 * 60e3;
let signed: { of: string; at: number; text: Promise<string> } | null = null;
async function sign(key: string, kid: string, team: string, now: number): Promise<string> {
  const der = Uint8Array.from(atob(key.replace(/-----[^-]+-----/g, '').replace(/\\[rn]|\s/g, '')), (c) => c.charCodeAt(0)), mine = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (x: unknown) => b64u(enc.encode(JSON.stringify(x))), text = `${part({ alg: 'ES256', kid })}.${part({ iss: team, iat: Math.floor(now / 1000) })}`; return `${text}.${b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, mine, enc.encode(text)))}`;
}
function signature(env: Env, team: string, now: number): Promise<string> {
  const of = `${team} ${env.APNS_KEY_ID} ${env.APNS_KEY}`; if (signed?.of === of && now >= signed.at && now - signed.at < LASTS) return signed.text;
  const mine = signed = { of, at: now, text: sign(env.APNS_KEY!, env.APNS_KEY_ID!, team, now) }; mine.text.catch(() => { if (signed === mine) signed = null; }); return mine.text;
}

/* ---- sending ---- */
const MOST = 4096, GONE = ['BadDeviceToken', 'DeviceTokenNotForTopic', 'Unregistered'];
/** What Apple gets. `box` is what a browser would have been sent; the app's own extension opens it and puts its words in place of these. */
const wrapped = (box?: Uint8Array) => JSON.stringify({ aps: { alert: { title: 'InFlite', body: 'Something new for you' }, sound: 'default', 'mutable-content': 1 }, ...(box ? { box: b64u(box) } : {}) });
export async function sendApple(env: Env, d: Deps, sub: Sub, n: Note, at: number): Promise<Sent> {
  const app = appOf(env); if (!app || !appleReady(env) || !isApple(sub.endpoint)) return 'refused';
  const text = await signature(env, app.team, d.now()), headers: Record<string, string> = { authorization: `bearer ${text}`, 'content-type': 'application/json', 'apns-topic': app.topic, 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-expiration': String(Math.round(lapses(n, at) / 1000)) };
  // (a newer note with the same tag takes the place of the last; Apple sees only a hash, different for each device)
  if (n.tag) headers['apns-collapse-id'] = (await hashText(`${sub.auth} ${n.tag}`)).slice(0, 32);
  // (one that's still too long once it's cut comes as the general words alone, and says the rest when it's opened)
  let body = wrapped(await lock(sub, pack(n, 2700))); if (enc.encode(body).length > MOST) body = wrapped();
  let r: Response, reason = ''; try {
    r = await reach(d, sub.endpoint, { method: 'POST', headers, body, redirect: 'manual' }, { check: (u) => { if (!isApple(u.href)) throw new Error('elsewhere'); }, wait: 10000, most: 64 * 1024 }); if (r.ok) { r.body?.cancel().catch(() => {}); return 'sent'; }
    const said = (await r.json().catch(() => null) as { reason?: unknown } | null)?.reason; if (typeof said === 'string' && /^[A-Za-z]{1,40}$/.test(said)) reason = said;
  } catch { return { again: 60 }; }
  if (r.status === 410 || (r.status === 400 && GONE.includes(reason))) return 'gone'; if (r.status === 429 || r.status >= 500) return { again: after(r, d.now(), 60) };
  if (reason === 'ExpiredProviderToken' && signed && await signed.text.catch(() => '') === text) signed = null;
  broke('push:apple', { name: 'refused', status: r.status }, reason ? { reason } : {}); return 'refused';
}
