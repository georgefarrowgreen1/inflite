// Keeps the app itself on this device, so it opens at once and with no connection, and shows notifications. It never
// keeps anything of anyone's: what a person has is in the page's own store, and goes when they sign out.
// tools/build.mjs fills in the version and the list of files.
const VERSION = '__VERSION__', FILES = __FILES__, PREFIX = 'inflite2-app-', NAME = PREFIX + VERSION;
const wanted = new Set(FILES), ELSEWHERE = /^\/(v2|api|gen1|mcp|oauth|frame|\.well-known|hive)(\/|$)/;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(NAME);
  await Promise.all(FILES.map(async (f) => {
    // (a file whose name has its content in it hasn't changed since the last version kept it)
    const had = /-[A-Z2-7]{8}\.\w+$/.test(f) && await caches.match(f); if (had) return cache.put(f, had);
    const r = await fetch(f, { cache: 'no-cache', credentials: 'same-origin' }); if (r.status !== 200 || r.redirected) throw new Error('not all there'); await cache.put(f, r);
  }));
  if (!self.registration.active) await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // (the one before stays: another tab may still be running it, and want a screen it hasn't opened yet)
  const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== NAME); await Promise.all(old.slice(0, -1).map((k) => caches.delete(k))); await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data?.t === 'now') self.skipWaiting(); else if (e.data?.t === 'astra' && Array.isArray(e.data.files)) e.waitUntil(keepAstra(e.data.files).catch(() => { /* the next time it's opened */ })); });

/** The same page can come with newer rules about what it may do. A different page waits for its own version. */
async function fresher(cache, had) { try { const r = await fetch('/', { cache: 'no-cache', credentials: 'same-origin' }); if (r.status === 200 && await r.clone().text() === await had.text()) await cache.put('/', r); } catch { /* no connection */ } }
/** Hive's own files, as they are now or as they were last used: what someone has downloaded for this device has to work with no connection too. */
const HIVE = /^\/(hive\/(roof|local)|assets\/hive-local)\//;
async function hive(r) { const cache = await caches.open('inflite2-hive'); try { const got = await fetch(r); if (got.status === 200) await cache.put(r.url, got.clone()).catch(() => {}); return got; } catch (e) { const had = await cache.match(r.url); if (had) return had; throw e; } }
/** One of the app's own files that isn't kept here. Some browsers remember for as long as a page is open that one didn't come, so when that may only be
 *  a lost moment it's asked for once more before the page is told. */
async function fetched(r) { try { const got = await fetch(r); if (got.status < 500) return got; } catch (e) { if (self.navigator.onLine === false) throw e; } await new Promise((ok) => { setTimeout(ok, 600); }); return fetch(r); }
/** Astra's own files: too large for every device, so they're kept once it's been opened, in a cache no new version clears. Older ones are only let go of
 *  when all of the new are here, so that it's never a mix of two. */
const ASTRA = /^\/assets\/astra\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*$/, ASTRAS = 'inflite2-astra';
async function keepAstra(files) {
  const all = new Set(files.filter((f) => typeof f === 'string' && ASTRA.test(f))); if (!all.size) return; const cache = await caches.open(ASTRAS);
  await Promise.all([...all].map(async (f) => { if (await cache.match(f)) return; const r = await fetch(f, { credentials: 'same-origin' }); if (r.status !== 200 || r.redirected) throw new Error('not all there'); await cache.put(f, r); }));
  for (const k of await cache.keys()) if (!all.has(new URL(k.url).pathname)) await cache.delete(k);
}
/** What draws a map is kept with the maps someone has kept, so that they open with no connection (src/parts/map/kept.ts). */
const RADAR = /^\/assets\/radar-[\w-]+\//;
/** (by name, so that looking in one that isn't there doesn't make it) */
const from = async (cacheName, path, r) => await caches.match(path, { cacheName }) ?? await caches.match(path) ?? fetch(r);
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method === 'GET' && u.origin === location.origin && HIVE.test(u.pathname) && r.mode !== 'navigate') { e.respondWith(hive(r)); return; }
  if (r.method !== 'GET' || u.origin !== location.origin || ELSEWHERE.test(u.pathname)) return;
  if (r.mode === 'navigate') {
    if (/\.\w{1,12}$/.test(u.pathname)) return;
    e.respondWith((async () => { const cache = await caches.open(NAME), had = await cache.match('/'); if (!had) return fetch(r); e.waitUntil(fresher(cache, had.clone())); return had; })()); return;
  }
  if (ASTRA.test(u.pathname) || RADAR.test(u.pathname)) { e.respondWith(from(ASTRA.test(u.pathname) ? ASTRAS : 'inflite-maps', u.pathname, r)); return; }
  if (wanted.has(u.pathname) || /^\/assets\/[\w-]+-[A-Z2-7]{8}\.\w+$/.test(u.pathname)) e.respondWith((async () => await caches.match(u.pathname) ?? fetched(r))());
});

/** Only ever somewhere in InFlite, whatever a notification says. */
const inside = (url) => { try { const u = new URL(url ?? '/', location.origin); return u.origin === location.origin && !ELSEWHERE.test(u.pathname) ? u.pathname + u.search + u.hash : '/'; } catch { return '/'; } };
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data?.json() ?? {}; } catch { /* not one of ours */ }
  // (a browser wants something shown for every push. One that takes another's place is heard as well, or news about the same thing would come without a sound)
  e.waitUntil((async () => {
    await self.registration.showNotification(String(m.title || 'InFlite'), { body: m.body ? String(m.body) : undefined, ...m.tag ? { tag: String(m.tag), renotify: true } : {}, icon: '/icon-192.png', data: { url: inside(m.url) } });
    // (whoever sent a test is looking at the page: it can say that it got this far, and whatever hides it is this device's own)
    if (m.tag === 'test') for (const page of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) page.postMessage({ t: 'came' });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const url = inside(e.notification.data?.url);
  e.waitUntil((async () => {
    const [page] = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).sort((a, b) => Number(b.focused) - Number(a.focused));
    if (!page) return self.clients.openWindow(url); page.postMessage({ t: 'go', url }); return page.focus().catch(() => self.clients.openWindow(url));
  })());
});
const told = (method, body) => fetch('/v2/push', { method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify(body) });
/** The browser has changed this device's address, or ended it: InFlite is given the new one. Some browsers don't say what the old one was. If this can't be
 *  done now, the app does it when it's next opened (app/src/notices.ts). */
self.addEventListener('pushsubscriptionchange', (e) => e.waitUntil((async () => {
  const push = self.registration.pushManager, was = e.oldSubscription; let s = e.newSubscription ?? await push.getSubscription();
  if (!s) {
    let key = was?.options?.applicationServerKey; if (!key) { const r = await fetch('/v2/push/key', { credentials: 'same-origin' }); key = r.ok ? (await r.json()).key : null; } if (!key) return;
    s = await push.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  // (what it's called, as the app last said it: see `subscribe` there)
  const name = await (await caches.match('/device', { cacheName: 'inflite2-device' }))?.text(), { endpoint, keys: { p256dh, auth } } = s.toJSON();
  const r = await told('PUT', { endpoint, keys: { p256dh, auth }, device: name || 'A device that changed its address' });
  // (nobody's signed in here any more. And once it's known by the new one, the old one isn't said to have stopped)
  if (r.status === 401) await s.unsubscribe(); else if (r.ok && was && was.endpoint !== endpoint) await told('DELETE', { endpoint: was.endpoint });
})()));
