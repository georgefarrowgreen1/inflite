// Keeps the app itself on this device, so it opens at once and with no connection, and shows notifications. It never
// keeps anything of anyone's: what a person has is in the page's own store, and goes when they sign out.
// tools/build.mjs fills in the version, the list of files, where what reads a chat's notice is (app/src/sw-chat.ts), and what this is called:
// InFlite, or an app that's by itself at an address of its own, which has no chats.
const VERSION = '__VERSION__', CHAT = '__CHAT__', APP = '__APP__', FILES = __FILES__, PREFIX = 'inflite2-app-', NAME = PREFIX + VERSION;
const wanted = new Set(FILES), ELSEWHERE = /^\/((v2|api|gen1|mcp|oauth|frame|\.well-known|auth|account)(\/|$)|hive\/.)/;
// (what the first generation's worker kept, at this address. This takes its place there, and may have to give it back)
const FIRST = '__FIRST__';

/** For a minute after a release some places still answer that a new file isn't there, so each is asked for again, less and less often, before it's given up. */
const WAITS = [1, 2, 4, 8, 15, 30], waits = async (go) => { for (let i = 0; ; i++) try { return await go(); } catch (e) { if (i >= WAITS.length || self.navigator.onLine === false) throw e; await new Promise((ok) => { setTimeout(ok, WAITS[i] * 1000); }); } };
/** Whether a page is this version's own: the same minute may bring the one before, whose files aren't kept here and may be nowhere. */
const ours = (html) => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].every((m) => wanted.has(m[1]));
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const had = await caches.has(NAME);
  try {
    // (a browser only lets a worker have, later on, what it had by the end of this. It's run when there's a notice for it)
    if (CHAT) await waits(() => importScripts(CHAT));
    const cache = await caches.open(NAME);
    await Promise.all(FILES.map(async (f) => {
      // (a file whose name has its content in it hasn't changed since the last version kept it)
      const had = /-[A-Z2-7]{8}\.\w+$/.test(f) && await caches.match(f); if (had) return cache.put(f, had);
      // (an answer that's of no use is let go of: a browser has six connections to a place, and one that's never read may keep its own)
      await waits(async () => { const r = await fetch(f, { cache: 'no-cache', credentials: 'same-origin' }); if (r.status !== 200 || r.redirected || f === '/' && !ours(await r.clone().text())) { void r.body?.cancel(); throw new Error('not all there'); } await cache.put(f, r); });
    }));
  } catch (x) {
    // (the version before stays as it is. Part of this one, left here, would be taken for the one before the next, which is the one that's kept)
    if (!had) await caches.delete(NAME); throw x;
  }
  // (where an app's by itself, the older one's worker took over as soon as it was there, and its page waits for that and never asks: until one of these has been here, it's done its way)
  if (!self.registration.active || APP !== 'InFlite' && await overOlder()) await self.skipWaiting();
})()));
/** Whether it's the older app's worker that's in charge here, and not one of these. */
const overOlder = async () => { const all = await caches.keys(); return all.some((k) => FIRST.test(k)) && !all.some((k) => k.startsWith(PREFIX) && k !== NAME); };
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // (the one before stays: another tab may still be running it, and want a screen it hasn't opened yet)
  const all = await caches.keys(), old = all.filter((k) => k.startsWith(PREFIX) && k !== NAME), first = all.filter((k) => FIRST.test(k)); await Promise.all([...old.slice(0, -1), ...first].map((k) => caches.delete(k)));
  // (it put a number on the icon as well, which nothing here would ever take off)
  if (first.length) await self.navigator.clearAppBadge?.().catch(() => {}); await self.clients.claim();
})()));
self.addEventListener('message', (e) => {
  const m = e.data, say = (x) => e.ports?.[0]?.postMessage(x);
  if (m?.t === 'now') self.skipWaiting(); else if (m?.t === 'astra' && Array.isArray(m.files)) e.waitUntil(keepAstra(m.files).catch(() => { /* the next time it's opened */ }));
  else if (m?.t === 'read' && Array.isArray(m.chats)) e.waitUntil(seen(m.chats)); else if (m?.t === 'out') e.waitUntil(Promise.all([seen(), offIcon(), unshare()]));
  // The first generation's page, open here from before, takes a new version once nothing's being typed. It asks the one that's waiting to take over, which it
  // may while no other window is open, and then that it has, by the number that page had from /version. Then it opens again, as this InFlite.
  else if (m?.ifl === 'activate-shell') e.waitUntil((async () => {
    const others = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).some((w) => w.id !== e.source?.id && w.frameType !== 'nested');
    say(others ? { activating: false, reason: 'other-windows' } : { activating: true }); if (!others) await self.skipWaiting();
  })()); else if (m?.ifl === 'renew') say({ ifl: 'renewed', build: m.build });
});

/** The same page can come with newer rules about what it may do, or, where an app's by itself, with where InFlite is now. A different page waits for its own version, unless it isn't this InFlite's at all. */
const plain = (html) => html.replace(/ data-home="[^"]*"/, '');
async function fresher(cache, had) {
  try { const r = await front(); if (!r) return; if (plain(await r.clone().text()) === plain(await had.text())) await cache.put('/', r); else if (await given(r)) await leave(); } catch { /* no connection */ }
}
const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); }), front = async () => { const r = await fetch('/', { cache: 'no-cache', credentials: 'same-origin' }); return r.status === 200 && !r.redirected ? r : null; };
/** Whether the address has been given back to the first generation: a whole page that isn't one of ours, and its worker there too. (Something in the way, a
 *  hotel's network or an employer's, says the same of everything. And the two addresses that were never the first one's can't be, so that going back a release
 *  there takes nothing from anyone.) */
async function given(r) {
  if (/^2(-next)?\./.test(location.hostname) || !/^text\/html\b/.test(r.headers.get('content-type') ?? '')) return false; const now = await r.text(); if (!now.includes('</html>') || now.includes('<meta name="inflite" content="2">')) return false;
  const w = await fetch('/sw.js', { cache: 'no-store', credentials: 'same-origin' }); return w.status === 200 && /javascript/.test(w.headers.get('content-type') ?? '') && !(await w.text()).includes(PREFIX);
}
/** Whether InFlite asked for this address for notices, and not the first generation (app/src/notices.ts puts the key here). Null when the browser doesn't say what it was made with. */
const asked = async (s) => { const key = await (await caches.match('/key', { cacheName: 'inflite2-device' }))?.text(), its = s?.options?.applicationServerKey; return its ? btoa(String.fromCharCode(...new Uint8Array(its))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') === key : null; };
/** The first generation's page would take one of InFlite's for its own, and nothing it sent would ever come. So it ends as the address goes back, and that page asks for its own again. */
const unheard = async () => { try { const s = await self.registration.pushManager.getSubscription(); if (await asked(s)) await s.unsubscribe(); } catch { /* it goes with this worker, then */ } };
/** Without this, everyone would stay in the copy of InFlite 2 kept on their device. Nothing opens from here from now on, and a page that's open opens again
 *  when it's free (src/shell.tsx). Until then it may want a file it hasn't opened yet, so what's kept is only marked, and goes as it does (`opened`). */
const BACK = '/given-back'; let leaving = false, gone = false; const back = new Set(), mine = async (cache) => leaving || await cache.match(BACK) ? undefined : cache.match('/');
async function leave() {
  void offIcon().catch(() => {}); void unshare(); leaving = true; const cache = await caches.open(NAME); await cache.put(BACK, new Response('')).catch(() => cache.delete('/') /* the device is full */); await unheard();
  // (one that's still opening isn't there yet to be told, or doesn't hear the first time. It's said less and less often, as each time a page that's on its way starts again)
  for (let ms = 1000; !gone && ms < 10e3; ms *= 2) { for (const page of await self.clients.matchAll({ type: 'window' })) if (!back.has(page.id)) page.postMessage({ t: 'elsewhere' }); await pause(ms); }
}
/** A page, from here when it's kept. When it isn't, the browser may have cleared it, or the address is the first generation's again: then the last of ours has
 *  just gone, and so does this. The page is asked for again without it: one it had answered would be its to look after, and a browser keeps it for that. */
async function opened(e) {
  const cache = await caches.open(NAME), had = await mine(cache); if (had) { e.waitUntil(fresher(cache, had.clone())); return had; }
  try {
    // (and it may have come back to this InFlite before the last one went)
    if (!leaving) { const r = await front(); if (r && await given(r)) leaving = true; else if (r) await cache.delete(BACK); }
    if (leaving) {
      // (a page that's opening again is still one of these. One that isn't on the screen is somebody's other tab, unless the browser says it's that page)
      back.add(e.resultingClientId); const still = (await self.clients.matchAll({ type: 'window' })).filter((w) => w.frameType !== 'nested' && !back.has(w.id));
      if (still.length < 2 && (e.request.isReloadNavigation || still[0]?.visibilityState !== 'hidden')) { await Promise.all([unheard(), ...(await caches.keys()).filter((k) => k.startsWith(PREFIX)).map((k) => caches.delete(k))]); if (await self.registration.unregister() && !gone) { gone = true; return Response.redirect(e.request.url); } }
    }
  } catch { /* no connection */ }
  return fetch(e.request);
}
/** An app that's put away and come back to may not open a page for weeks, so another worker waiting to take over is a reason to look as well. */
let looked = 0;
async function look() { const cache = await caches.open(NAME), had = await mine(cache); if (had) await fresher(cache, had); }
/** Hive's own files, as they are now or as they were last used: what someone has downloaded for this device has to work with no connection too. */
/** A script that was kept, handed over as an answer of its own. Chrome before 161 keeps what it has made of a script beside the answer, and when a worker's memory
 *  is tidied between the two it loses a file that had already arrived (crbug.com/587018903): the page went without a part of itself, and opened again to get it. */
const own = (path, r) => r?.body && /\.m?js$/.test(path) ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r, kept = async (path, o) => own(path, await caches.match(path, o));
const HIVE = /^\/(hive\/(roof|local)|assets\/hive-local)\//;
async function hive(r) { const cache = await caches.open('inflite2-hive'); try { const got = await fetch(r); if (got.status === 200) await cache.put(r.url, got.clone()).catch(() => {}); return got; } catch (e) { const had = await cache.match(r.url); if (had) return own(new URL(r.url).pathname, had); throw e; } }
/** One of the app's own files that isn't kept here. Some browsers remember for as long as a page is open that one didn't come, so when that may only be
 *  a lost moment it's asked for once more before the page is told. */
async function fetched(r) { try { const got = await fetch(r); if (got.status < 500) return got; } catch (e) { if (self.navigator.onLine === false) throw e; } await pause(600); return fetch(r); }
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
const from = async (cacheName, path, r) => await kept(path, { cacheName }) ?? await kept(path) ?? fetch(r);
self.addEventListener('fetch', (e) => {
  if (self.registration.waiting && Date.now() - looked > 60e3 && e.request.mode !== 'navigate') { looked = Date.now(); e.waitUntil(look()); }
  const r = e.request, u = new URL(r.url); if (r.method === 'GET' && u.origin === location.origin && HIVE.test(u.pathname) && r.mode !== 'navigate') { e.respondWith(hive(r)); return; }
  if (CHAT && r.method === 'POST' && r.mode === 'navigate' && u.origin === location.origin && u.pathname === '/share') { e.respondWith(shared(r)); return; }
  if (r.method !== 'GET' || u.origin !== location.origin || ELSEWHERE.test(u.pathname)) return;
  if (r.mode === 'navigate') {
    if (/\.\w{1,12}$/.test(u.pathname)) return;
    // (what lets an app in is never a page that was kept: it has to be the one that goes with what InFlite would do now)
    if (u.pathname === '/apps/allow') { e.respondWith(fetch(r).catch(() => opened(e))); return; }
    e.respondWith(opened(e)); return;
  }
  if (ASTRA.test(u.pathname) || RADAR.test(u.pathname)) { e.respondWith(from(ASTRA.test(u.pathname) ? ASTRAS : 'inflite-maps', u.pathname, r)); return; }
  if (wanted.has(u.pathname) || /^\/assets\/[\w-]+-[A-Z2-7]{8}\.\w+$/.test(u.pathname)) e.respondWith((async () => await kept(u.pathname) ?? fetched(r))());
});

/** Something shared from another app (manifest.webmanifest): kept here, sent nowhere, and asked about once the page is open (app/src/sw-share.ts). Without this it would go to InFlite,
 *  which has no use for it: it lets go of it unread (services/web/src/pages.ts). */
async function shared(r) { let is = 'lost'; try { if (!self.takeShare) importScripts(CHAT); is = await self.takeShare(r); } catch { /* it's said that it didn't come */ } return Response.redirect(`${location.origin}/?share=${is}`, 303); }
const unshare = async () => { try { await caches.delete('inflite2-shared'); } catch { /* storage is off, so it isn't there */ } };
/** What nobody's dealt with in a day goes, whenever this is woken. */
const tidy = async () => { try { if (!CHAT || !await caches.has('inflite2-shared')) return; if (!self.tidyShare) importScripts(CHAT); await self.tidyShare(); } catch { /* the page does it too */ } };

/** Only ever somewhere in InFlite, whatever a notification says. The first generation's go on coming to a device until it asks for InFlite 2's, and say which
 *  app they're from and where in that: it's that app's folder here, and the app knows what's there now (packages/contract/src/old.ts). */
const FOLDERS = { chat: 'chats', chats: 'chats', weather: 'weather', finance: 'markets', markets: 'markets', fitness: 'fitness', email: 'mail', mail: 'mail', astra: 'astra' };
const inside = (url, app) => {
  const folder = (a) => Object.hasOwn(FOLDERS, a) ? `/${FOLDERS[a]}/` : null;
  try {
    let u = new URL(typeof url === 'string' ? url : '', location.origin + (folder(app) ?? '/')); const its = folder(/^https:\/\/(\w+)\.inflite\.ai$/.exec(u.origin)?.[1]); if (its && u.origin !== location.origin) u = new URL(its + u.pathname.replace(/^\/+(pigeon\/)?/, '') + u.search + u.hash, location.origin);
    return u.origin === location.origin && !ELSEWHERE.test(u.pathname) ? u.pathname + u.search + u.hash : '/';
  } catch { return '/'; }
};

/* ---- notices about chats ---- */
/** Which chat an address is of. */
const chatAt = (url) => { try { return decodeURIComponent(/^\/people\/(?:chat|group)\/([^/?#]+)/.exec(url ?? '')?.[1] ?? '') || null; } catch { return null; } };
/** How many times chats have been read since this began, and which of those was each one's. `turns`: the last notice under each tag, while it's on its way. */
let reads = 0; const readIn = new Map(), turns = new Map();
/** These chats have been read, here or on another device: what was said of them goes, but for a message that didn't go, which still hasn't. With none named, whoever was here has signed
 *  out, and so does everything that was said to them, whatever it's about. (The page says which: app/src/chat/notice.ts, app/src/data.ts) */
async function seen(chats) {
  reads++; for (const c of chats ?? ['']) readIn.set(c, reads);
  for (const n of await self.registration.getNotifications()) { const c = chatAt(n.data?.url), tag = n.tag ?? ''; if (!chats || !tag.startsWith('later ') && chats.includes(c)) n.close(); }
}
/** One that's about a chat, as this device is to show it: with its words, or not even a name. They're shown in the order they came, however long each one's words took. */
async function ofChat(m, show) {
  const began = reads, tag = String(m.tag ?? ''), before = turns.get(tag), chat = chatAt(inside(m.url, m.app));
  const mine = (async () => {
    let is; try { if (!self.chatNotice) importScripts(CHAT); is = await self.chatNotice(m); } catch { is = { ...m, title: 'InFlite', body: 'There’s something new in your chats' }; }
    await before?.catch(() => {}); await show(is);
    // (read while it was being opened)
    if (Math.max(readIn.get(chat) ?? 0, readIn.get('') ?? 0) > began) for (const n of await self.registration.getNotifications()) if ((n.tag ?? '') === tag && chatAt(n.data?.url) === chat) n.close();
  })();
  turns.set(tag, mine); try { await mine; } finally { if (turns.get(tag) === mine) turns.delete(tag); }
}
/* ---- the number on the icon ---- */
/** Whoever was here has gone, and so does how much was waiting for them, with the note that let it be counted (app/src/parts/icon.tsx). */
const offIcon = async () => { try { if (await caches.has('inflite2-device')) await (await caches.open('inflite2-device')).delete('/icon'); } catch { /* storage is off, so it isn't there */ } await self.navigator?.clearAppBadge?.(); };
/** Counts what's waiting and puts it there (app/src/sw-icon.ts), while no page of InFlite's is being looked at: one that is does it itself. `message`: what came was one. Nothing's asked, or run, where there's no
 *  number to be put right. */
async function icon(message) {
  if (!CHAT || !self.navigator?.setAppBadge) return;
  try {
    if (!await caches.match('/icon', { cacheName: 'inflite2-device' }) || (await self.clients.matchAll({ type: 'window' })).some((w) => w.visibilityState === 'visible')) return;
    if (!self.iconNow) importScripts(CHAT); await self.iconNow(message);
  } catch { /* it's put right when InFlite's next opened */ }
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'icon') e.waitUntil(Promise.all([icon(false), tidy()])); });
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data?.json() ?? {}; } catch { /* not one of ours */ }
  // (a browser wants something shown for every push. One that takes another's place is heard as well, or news about the same thing would come without a sound)
  const show = (n) => self.registration.showNotification(String(n.title || APP), { body: n.body ? String(n.body) : undefined, ...m.tag ? { tag: String(m.tag), renotify: true } : {}, icon: '/icon-192.png', data: { url: inside(m.url, m.app) } });
  e.waitUntil((async () => {
    // (that a message didn't go is this person's own news, with nobody's name in it: it's shown as it is)
    const tag = String(m.tag ?? ''); await (CHAT && (tag.startsWith('ask ') || !tag.startsWith('later ') && chatAt(inside(m.url, m.app))) ? ofChat(m, show) : show(m));
    // (whoever sent a test is looking at the page: it can say that it got this far, and whatever hides it is this device's own)
    if (m.tag === 'test') for (const page of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) page.postMessage({ t: 'came' });
    await icon(/^\/people\/(chat|group|mail)\//.test(inside(m.url, m.app))); await tidy();
  })());
});
self.addEventListener('notificationclick', (e) => {
  const n = e.notification, url = inside(n.data?.url, n.data?.app); n.close();
  // (one the first generation showed had two buttons: that it's been read, and to have it again in an hour, which nothing here can do, so it stays where it is)
  if (e.action === 'seen') return; if (e.action === 'later') { e.waitUntil(self.registration.showNotification(n.title, { body: n.body, tag: n.tag, icon: '/icon-192.png', data: { url }, silent: true })); return; }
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
  // (by itself at the older Weather's address, that may be who tells this device: it's given the new one, as its own worker would)
  if (APP !== 'InFlite' && was && await asked(was) === false) { s ??= await push.subscribe({ userVisibleOnly: true, applicationServerKey: was.options.applicationServerKey }); await fetch('/api/weather/move', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ was: was.endpoint, sub: s.toJSON() }) }); return; }
  if (!s) {
    let key = was?.options?.applicationServerKey; if (!key) { const r = await fetch('/v2/push/key', { credentials: 'same-origin' }); key = r.ok ? (await r.json()).key : null; } if (!key) return;
    s = await push.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  // (what it's called, as the app last said it: see `subscribe` there)
  const name = await (await caches.match('/device', { cacheName: 'inflite2-device' }))?.text(), { endpoint, keys: { p256dh, auth } } = s.toJSON();
  const r = await told('PUT', { endpoint, keys: { p256dh, auth }, device: name || 'A device that changed its address', ...APP === 'Weather' ? { only: 'weather' } : {} });
  // (nobody's signed in here any more. And once it's known by the new one, the old one isn't said to have stopped)
  if (r.status === 401) await s.unsubscribe(); else if (r.ok && was && was.endpoint !== endpoint) await told('DELETE', { endpoint: was.endpoint });
})()));
