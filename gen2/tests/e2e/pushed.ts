// Notices, the whole way: a browser whose push address the test holds the key to. What live really sent it is opened here as that browser would, given to
// the real service worker, and pressed. The one thing that's pretend is the company in between.
//
//   const post = postbox();  await stack({ outside: post.outside })
//   const phone = await notified(device, s, post)       notices turned on in Settings, as a person does it
//   const n = await phone.next()                        the next that's come: { title, body, url, tag, chat }
//   await phone.show(n)                                 what this device shows for it: { title, body, tag }
//   await phone.press(tag)                              and where that takes them, as a path
//   await phone.look()                                  every one that's come, once all that were on their way have: so that what isn't among them never went
import assert from 'node:assert/strict'; import type { Page, Worker } from 'playwright'; import { Response as Said, type Request as Asked } from 'miniflare';
import type { FoundJob } from '@inflite/contract'; import type { Device } from './people.ts'; import type { Stack } from './stack.ts'; import type {} from './hands.ts';

export const SERVICE = 'https://fcm.googleapis.com/fcm/send/';
export interface Sent { title: string; body?: string; url: string; tag?: string; chat?: string }
export interface Shown { title: string; body?: string; tag: string }
type Bytes = Uint8Array<ArrayBuffer>;
export interface Postbox { outside(u: URL, r: Asked): Promise<Said>; /** what's come for an address, still shut */ of(endpoint: string): Bytes[] }
/** What stands between InFlite and a browser. */
export function postbox(): Postbox {
  const all = new Map<string, Bytes[]>(), of = (at: string) => { let l = all.get(at); if (!l) all.set(at, l = []); return l; };
  return { of, async outside(u, r) { if (!u.href.startsWith(SERVICE)) return new Said('', { status: 503 }); of(u.href).push(new Uint8Array(await r.arrayBuffer())); return new Said('', { status: 201 }); } };
}
/** Runs in the page: a browser that can be notified, and which leaves its key where the test can have it. */
const standIn = (SERVICE: string) => {
  const KEY = 'test:push', un = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)), en = (b: ArrayBuffer | Bytes) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const had = () => JSON.parse(localStorage.getItem(KEY) ?? 'null') as Had | null, of = (h: Had) => ({ endpoint: h.endpoint, options: { applicationServerKey: un(h.key).buffer }, getKey: (k: 'p256dh' | 'auth') => un(h[k]).buffer, unsubscribe: async () => { localStorage.removeItem(KEY); return true; } });
  Object.assign(PushManager.prototype, {
    async getSubscription() { const h = had(); return h && of(h); },
    async subscribe(o: { applicationServerKey: Bytes }) {
      const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
      const h: Had = { endpoint: SERVICE + crypto.randomUUID(), key: en(o.applicationServerKey), p256dh: en(await crypto.subtle.exportKey('raw', k.publicKey)), auth: en(crypto.getRandomValues(new Uint8Array(16))), own: await crypto.subtle.exportKey('jwk', k.privateKey) }; localStorage.setItem(KEY, JSON.stringify(h)); return of(h);
    },
  });
};
interface Had { endpoint: string; key: string; p256dh: string; auth: string; own: JsonWebKey }
/** Opens one, as RFC 8291 has it: nobody without the browser's own key could. */
async function opened(h: Had, body: Bytes): Promise<Sent> {
  const un = (s: string) => new Uint8Array(Buffer.from(s, 'base64url')), enc = new TextEncoder(), P256 = { name: 'ECDH', namedCurve: 'P-256' }, pub = un(h.p256dh), salt = body.slice(0, 16), theirs = body.slice(21, 86);
  const hkdf = async (salt: Bytes, from: ArrayBuffer | Bytes, info: Bytes, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', from, 'HKDF', false, ['deriveBits']), n * 8));
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, P256, false, []) } as never, await crypto.subtle.importKey('jwk', h.own, P256, false, ['deriveBits']), 256), from = await hkdf(un(h.auth), shared, new Uint8Array([...enc.encode('WebPush: info\0'), ...pub, ...theirs]), 32);
  const k = await crypto.subtle.importKey('raw', await hkdf(salt, from, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']), text = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(salt, from, enc.encode('Content-Encoding: nonce\0'), 12) }, k, body.slice(86)));
  return JSON.parse(new TextDecoder().decode(text.slice(0, text.lastIndexOf(2)))) as Sent;
}

interface There { shows: Shown[]; opens: string[]; registration: ServiceWorkerRegistration; clients: { openWindow(u: string): Promise<unknown> } }
export interface Notified { /** the next one, waited for */ next(): Promise<Sent>; show(n: Sent): Promise<Shown>; /** what's up, by its tag */ up(): Promise<Shown[]>; press(tag: string): Promise<string>; /** the page that's nothing of InFlite's */ bare: Page; worker: Worker; wrong: string[]; /** all there are, the last of them come */ look(): Promise<Sent[]> }
const until = async <T>(what: string, f: () => Promise<T | undefined | false> | T | undefined | false, ms = 30_000): Promise<T> => { for (const end = Date.now() + ms; ; await new Promise((ok) => { setTimeout(ok, 60); })) { const x = await f(); if (x) return x; if (Date.now() > end) assert.fail(`never happened: ${what}`); } };
/** Turns notices on for this device, in Settings, as a person does it. Its page has to be signed in. */
export async function notified(d: Device, s: Stack, post: Postbox): Promise<Notified> {
  await d.context.addInitScript(standIn, SERVICE); await d.context.grantPermissions(['notifications']); const p = await d.context.newPage(), wrong: string[] = []; await p.goto(`${s.url}/settings/notifications`); await p.evaluate(async () => { await navigator.serviceWorker.ready; });
  const sw = p.getByRole('switch', { name: 'Notifications on this device', exact: true }); await sw.waitFor(); if (!await sw.isChecked()) await sw.click(); const had = await until('this device can be told', () => p.evaluate(() => JSON.parse(localStorage.getItem('test:push') ?? 'null') as Had | null ?? undefined)); await until('InFlite has its address', () => p.evaluate(async () => (await hands.data.call('push.list')).devices.some((x) => x.here))); const account = await p.evaluate(async () => (await hands.data.call('me.get')).account);
  // (what's left open is a picture: nothing of InFlite's helps with what's shown)
  const bare = p; await bare.goto(`${s.url}/icon-192.png`); const worker = await until('the service worker', () => d.context.serviceWorkers()[0]), cdp = await d.context.newCDPSession(bare), reg = new Promise<string>((ok) => { cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { const r = e.registrations.find((x) => !x.isDeleted); if (r) ok(r.registrationId); }); });
  cdp.on('ServiceWorker.workerErrorReported', (e) => wrong.push(e.errorMessage.errorMessage)); await cdp.send('ServiceWorker.enable'); const registrationId = await reg;
  // (asking a browser for its notifications while one's on its way can lose it, so the worker says when each is there)
  await worker.evaluate(() => { const w = globalThis as unknown as There, show = w.registration.showNotification.bind(w.registration); w.shows = []; w.opens = []; w.registration.showNotification = async (title, o) => { await show(title, o); w.shows.push({ title, body: o?.body, tag: o?.tag ?? '' }); }; w.clients.openWindow = async (u) => { w.opens.push(u); return null; }; });
  const sent: Sent[] = [], LAST = 'the last'; let read = 0, took = 0, n = 0, last = 0; const open = async () => { const all = post.of(had.endpoint); while (read < all.length) { const x = await opened(had, all[read++]!); if (x.tag === LAST) last++; else sent.push(x); } };
  // (one goes from the queue to live, and to the queue again, before it's here. So one that's only the test's goes the same way behind them, twice, as those that go together may come in any order)
  const jobs = await s.mf.getQueueProducer<FoundJob>('JOBS', 'live'), look = async () => {
    for (let i = 0; i < 2; i++) { const was = last; await jobs.send({ do: 'found', account, items: [], tell: [{ account, title: 'The last', url: '/', tag: LAST, kind: 'account' }] }); await until('all that’s on its way is here', async () => { await open(); return last > was; }); } return sent;
  };
  return {
    bare, worker, wrong, look,
    next: () => until('a notice comes', async () => { await open(); return sent.length > took && sent[took++]; }),
    async show(m) { const at = n++; await cdp.send('ServiceWorker.deliverPushMessage', { origin: s.url, registrationId, data: JSON.stringify(m) }); return until('it’s shown', () => worker.evaluate((at) => (globalThis as unknown as There).shows[at], at)); },
    up: () => worker.evaluate(async () => (await (globalThis as unknown as There).registration.getNotifications()).map((x) => ({ title: x.title, body: x.body, tag: x.tag }))),
    // (an event that a script makes can't be waited for, and may only open a window if a person really pressed: the first is lent to it, and the second's written down)
    press: (tag) => worker.evaluate(async (tag) => {
      const w = globalThis as unknown as There, had = w.opens.length, [notification] = await w.registration.getNotifications({ tag }); if (!notification) throw new Error('there’s none to press'); let done: Promise<unknown> = Promise.resolve();
      const e = new (globalThis as unknown as { NotificationEvent: new (t: string, o: object) => Event }).NotificationEvent('notificationclick', { notification }); Object.defineProperty(e, 'waitUntil', { value: (p: Promise<unknown>) => { done = p; } }); globalThis.dispatchEvent(e); await done; return w.opens[had] ?? '';
    }, tag),
  };
}
