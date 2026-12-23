// Keeps the pages that have been opened, to be read with no connection, and shows what's sent to say that something's wrong. What's kept is
// only ever shown when nothing answers, and it's marked, so that how things were is never taken for how they are.
// tools/build-status.mjs fills in the list of files, and what it's called.
import { PAGES, ask, keepTold, toldNow } from './ask.ts';

declare const FILES: string[], VERSION: string;
interface Waits extends Event { waitUntil(p: Promise<unknown>): void }
interface Page { url: string; focused: boolean; navigate(u: string): Promise<Page | null>; focus(): Promise<Page> }
interface Told { title?: unknown; body?: unknown; tag?: unknown; url?: unknown }
interface Worker { registration: ServiceWorkerRegistration; clients: { claim(): Promise<void>; matchAll(o: object): Promise<Page[]>; openWindow(u: string): Promise<unknown> }; skipWaiting(): Promise<void>;
  addEventListener(n: 'install' | 'activate', f: (e: Waits) => void): void; addEventListener(n: 'fetch', f: (e: Waits & { request: Request; respondWith(r: Promise<Response>): void }) => void): void; addEventListener(n: 'push', f: (e: Waits & { data?: { json(): unknown } }) => void): void;
  addEventListener(n: 'notificationclick', f: (e: Waits & { notification: Notification }) => void): void; addEventListener(n: 'pushsubscriptionchange', f: (e: Waits & { oldSubscription?: PushSubscription | null; newSubscription?: PushSubscription | null }) => void): void }
const sw = self as unknown as Worker, NAME = `status-files-${VERSION}`, FIRST = ['/', '/offline'], MOST = 40, WAIT = 5e3;

sw.addEventListener('install', (e) => e.waitUntil((async () => {
  const files = await caches.open(NAME), pages = await caches.open(PAGES), get = async (c: Cache, f: string) => { const r = await fetch(f, { cache: 'no-cache', credentials: 'same-origin' }); if (r.status !== 200 || r.redirected) throw new Error('not all there'); await c.put(f, r); };
  await Promise.all([...FILES.map((f) => get(files, f)), ...FIRST.map((f) => get(pages, f))]); await sw.skipWaiting();
})()));
sw.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('status-files-') && k !== NAME) await caches.delete(k); await sw.clients.claim(); })()));

/** One that's kept, marked as such where the page's own style and script look for it. (Those it came with may have gone since, so it's given the ones that are here: without them nothing would say it's old) */
async function kept(at: string): Promise<Response | null> {
  const c = await caches.open(PAGES), had = await c.match(at); if (had) return new Response((await had.text()).replace('<html ', '<html data-kept ').replace(/"\/(page|status)-\w+\.(js|css)"/g, (was, name: string, end: string) => { const f = FILES.find((x) => x.startsWith(`/${name}-`) && x.endsWith(end)); return f ? `"${f}"` : was; }), { headers: had.headers });
  return null;
}
async function page(r: Request, at: string, keeps: (p: Promise<unknown>) => void): Promise<Response> {
  const asked = fetch(r).then((got) => { if (got.status === 200 && !got.redirected) keeps(put(at, got.clone())); return got; }), late = new Promise<null>((ok) => { setTimeout(() => ok(null), WAIT); });
  const got = await Promise.race([asked.catch(() => null), late]); if (got && got.status < 500) return got;
  return await kept(at) ?? got ?? await asked.catch(async (e: unknown) => { const none = await kept('/offline'); if (none) return none; throw e; });
}
async function put(at: string, r: Response) { const c = await caches.open(PAGES); await c.delete(at); await c.put(at, r); const all = (await c.keys()).map((k) => new URL(k.url).pathname).filter((k) => !FIRST.includes(k)); for (const k of all.slice(0, -MOST)) await c.delete(k); }
sw.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (FILES.includes(u.pathname)) e.respondWith((async () => await (await caches.open(NAME)).match(u.pathname) ?? fetch(r))());
  else if (!/\.\w+$/.test(u.pathname) && u.pathname !== '/key' && (r.mode === 'navigate' || r.headers.get('accept') === 'text/html')) e.respondWith(page(r, u.pathname, (p) => e.waitUntil(p.catch(() => {}))));
});

/** Only ever somewhere on this page, whatever's sent. */
const inside = (url: unknown) => { try { const u = new URL(String(url ?? '/'), location.origin); return u.origin === location.origin ? u.pathname + u.hash : '/'; } catch { return '/'; } };
sw.addEventListener('push', (e) => {
  let m: Told = {}; try { m = (e.data?.json() ?? {}) as Told; } catch { /* not one of ours */ } const words = (x: unknown) => x ? String(x) : undefined;
  // (a browser wants something shown for every push, and says nothing of one that takes another's place unless it's asked to: that it's back is news too. The first generation's come in the same shape, for as long as both send to it)
  e.waitUntil(sw.registration.showNotification(words(m.title) ?? 'InFlite status', { body: words(m.body), tag: words(m.tag), ...(m.tag ? { renotify: true } : {}), icon: '/icon-192.png', data: { url: inside(m.url) } }));
});
sw.addEventListener('notificationclick', (e) => {
  e.notification.close(); const url = inside((e.notification.data as { url?: string } | null)?.url);
  e.waitUntil((async () => { const [p] = (await sw.clients.matchAll({ type: 'window' })).sort((a, b) => Number(b.focused) - Number(a.focused)); if (!p) return sw.clients.openWindow(url); try { return await ((await p.navigate(url)) ?? p).focus(); } catch { return sw.clients.openWindow(url); } })());
});
sw.addEventListener('pushsubscriptionchange', (e) => e.waitUntil((async () => {
  const t = await toldNow(), options = e.oldSubscription?.options; if (!t || !options) return;
  const s = (e.newSubscription ?? await sw.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: options.applicationServerKey })).toJSON(), browser = { endpoint: s.endpoint, keys: { p256dh: s.keys?.p256dh, auth: s.keys?.auth } };
  // (the owner's has to be signed in to be told first. If it isn't, it's still told)
  if (t.own) try { await ask('PUT', '/owner/first', browser); return; } catch { await keepTold({ ...t, own: false, asked: true }); }
  await ask('PUT', '/sub', { ...browser, parts: t.parts, works: t.works });
})()));
