// The service that browsers' notifications go by, stood in for, and a browser's own end of it, which has none here. What InFlite sends
// is unlocked with that browser's own key, as only it could, and can then be given to the browser to show.
//
//   const pushes = service();                      stack({ outside: async (u, r) => await pushes.answer(u, r) ?? … })
//   const maya = await pushes.reaches(device);     that browser can be notified, from the next page it opens
//   maya.got                                       what has come, oldest first;  maya.answers = 410   it's refused from now on
//   await maya.show(page, maya.got[0]!)            the browser shows it, and gives what it was shown as
//   await tap(page, title)                         they tap it there: the service worker hears of it, as it would
import { randomUUID } from 'node:crypto'; import type { Page } from 'playwright'; import { Response as Said, type Request as Asked } from 'miniflare';
import { browser } from '../../services/live/test/stand.ts'; import type { Device } from './people.ts';

export interface Notice { title: string; body?: string; url: string; tag?: string }
export interface Reached { got: Notice[]; /** how the service answers for this browser. A new address begins at 201 */ answers: number; /** how many addresses it has had */ addresses: number; show(page: Page, n: Notice): Promise<{ title: string; body: string; url: string }> }
const SERVICE = 'https://fcm.googleapis.com/fcm/send/';
/** Runs in the page. What it holds outlasts the page, as it would. */
const standIn = () => {
  const KEY = 'test:push', un = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)), en = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  interface Had { endpoint: string; keys: { p256dh: string; auth: string }; key: string } const had = () => JSON.parse(localStorage.getItem(KEY) ?? 'null') as Had | null, ask = (globalThis as unknown as { subscribed(): Promise<Omit<Had, 'key'>> });
  const of = (h: Had) => ({ endpoint: h.endpoint, options: { applicationServerKey: un(h.key).buffer }, getKey: (k: 'p256dh' | 'auth') => un(h.keys[k]).buffer, toJSON: () => ({ endpoint: h.endpoint, keys: h.keys }), unsubscribe: () => { if (had()?.endpoint === h.endpoint) localStorage.removeItem(KEY); return Promise.resolve(true); } });
  Object.assign(PushManager.prototype, {
    getSubscription() { const h = had(); return Promise.resolve(h && of(h)); },
    async subscribe(o: { applicationServerKey: Uint8Array }) { const h: Had = { ...await ask.subscribed(), key: en(o.applicationServerKey) }; localStorage.setItem(KEY, JSON.stringify(h)); return of(h); },
  });
};
export function service() {
  const known = new Map<string, { of: Reached; read: Awaited<ReturnType<typeof browser>>['read'] }>();
  return {
    /** Its answer, or null for any address that isn't its own. */
    async answer(u: URL, r: Asked): Promise<Said | null> {
      if (!u.href.startsWith(SERVICE)) return null; const k = known.get(u.href); if (!k) return new Said('', { status: 410 });
      if (k.of.answers === 201) k.of.got.push(await k.read(new Uint8Array(await r.arrayBuffer()))); return new Said('', { status: k.of.answers });
    },
    async reaches(d: Device): Promise<Reached> {
      const of: Reached = { got: [], answers: 201, addresses: 0, show };
      await d.context.grantPermissions(['notifications']); await d.context.exposeFunction('subscribed', async () => { const at = SERVICE + randomUUID(), { sub, read } = await browser(at); known.set(at, { of, read }); of.answers = 201; of.addresses++; return { endpoint: at, keys: sub.keys }; }); await d.context.addInitScript(standIn); return of;
    },
  };
}
/** Given to the service worker by the browser itself, as it would be from the real service. */
async function show(p: Page, n: Notice) {
  const cdp = await p.context().newCDPSession(p), id = new Promise<string>((ok) => { cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { const r = e.registrations.find((x) => !x.isDeleted); if (r) ok(r.registrationId); }); }); await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(p.url()).origin, registrationId: await id, data: JSON.stringify(n) });
  const shown = await p.evaluate(async (title) => { for (let i = 0; i < 300; i++) { const x = (await (await navigator.serviceWorker.ready).getNotifications()).find((x) => x.title === title); if (x) return { title: x.title, body: x.body, url: (x.data as { url: string }).url }; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`the browser never showed “${title}”`); }, n.title); await cdp.detach(); return shown;
}
interface Worker { registration: { getNotifications(): Promise<{ title: string }[]> }; NotificationEvent: new (type: string, o: { notification: object }) => object; dispatchEvent(e: object): void }
/** The service worker's own part of a tap. (Only a real finger may bring a page to the front, so that being refused is let by) */
export async function tap(p: Page, title: string): Promise<void> {
  const c = p.context(), sw = c.serviceWorkers().at(-1) ?? await c.waitForEvent('serviceworker');
  await sw.evaluate(async (title) => { const me = globalThis as unknown as Worker, notification = (await me.registration.getNotifications()).find((x) => x.title === title)!, e = new me.NotificationEvent('notificationclick', { notification }); let done: Promise<unknown> | undefined; Object.defineProperty(e, 'waitUntil', { value: (x: Promise<unknown>) => { done = x; } }); me.dispatchEvent(e); await done?.catch(() => {}); }, title);
}
