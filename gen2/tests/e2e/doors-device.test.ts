// The page at an old address, in a real browser, with what the older apps really leave on a device: their stores, their worker, their icon.
// Only the doors: the first generation and InFlite are played here. SHOTS=<folder> photographs every state at every width.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { createServer, type Server } from 'node:http'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import type { AddressInfo } from 'node:net'; import { resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, BrowserContextOptions, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { untilIn } from './until.ts';

const APPS = { today: 'os', chat: 'chat', weather: 'weather', fitness: 'fitness', mail: 'email' }, OLD = '<!DOCTYPE html><title>old</title><h1>The older app</h1><script>navigator.serviceWorker.register("/sw.js")</script>', SHOTS = process.env.SHOTS;
/** The worker the older apps had: it keeps the page, and opens it from there ever after. */
const KEEPER = `self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open('wx-1').then((c) => c.put('/', new Response('<title>kept</title>kept', { headers: { 'content-type': 'text/html' } })))); }); self.addEventListener('activate', (e) => e.waitUntil(clients.claim())); self.addEventListener('fetch', (e) => { if (e.request.mode === 'navigate') e.respondWith(caches.match('/')); });`;
/** (as long as staging's own address, which has to fit on the narrowest screen) */
const HOST = 'inflite-as-it-is-now';
let b: Browser, web: Server, port = 0, gone = false, laid = true; const counted: string[] = [], fetched: string[] = [], html = { headers: { 'content-type': 'text/html' } };
const at = (name: string, path = '/') => `http://${name}.localhost:${port}${path}`;
before(async () => {
  // (put together as it's deployed, names kept: what the browser is sent is made from the functions themselves)
  const [out] = (await build({ entryPoints: [resolve(import.meta.dirname, '../../services/doors/src/index.ts')], bundle: true, write: false, format: 'cjs', keepNames: true, target: 'es2024' })).outputFiles, made = { exports: {} as { default: { fetch(r: Request, env: object, ctx: object): Promise<Response> } } }; new Function('module', 'exports', out!.text)(made, made.exports); const doors = made.exports.default;
  const older = { async fetch(r: Request) { if (gone) throw new TypeError('gone'); return new Response(new URL(r.url).pathname.startsWith('/api/') ? 'api' : OLD, html); } };
  // (as the older Mail does: opened by itself, its page sends you on)
  const mail = { fetch: async (r: Request) => new URL(r.url).pathname === '/' && r.headers.get('sec-fetch-dest') === 'document' ? new Response(null, { status: 308, headers: { location: at(HOST, '/mail/standalone/'), 'cache-control': 'no-store' } }) : older.fetch(r) };
  web = createServer((q, s) => { void (async () => {
    const parts: Buffer[] = []; for await (const c of q) parts.push(c as Buffer); const host = q.headers.host!, url = `http://${host}${q.url}`;
    const DB = { prepare: () => ({ bind: (...v: string[]) => ({ run: async () => { counted.push(v.slice(1).join(' ')); } }) }) }, env = { APPS: older, EMAIL: mail, TODAY: older, NEXT: older, HOME: at(HOST, ''), HOSTS: Object.entries(APPS).map(([a, h]) => `${h}.localhost=${a}`).join(','), DB };
    if (host.startsWith(`${HOST}.`)) fetched.push(q.url!); const r = host.startsWith(`${HOST}.`) ? new Response('<title>InFlite</title>', html) : !laid ? q.url === '/sw.js' ? new Response(KEEPER, { headers: { 'content-type': 'text/javascript' } }) : new Response(OLD, html) : await doors.fetch(new Request(url, { method: q.method!, headers: Object.entries(q.headers).map(([k, v]): [string, string] => [k, String(v)]), ...(parts.length ? { body: Buffer.concat(parts) } : {}) }), env, { waitUntil() {} });
    s.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
  })(); }); await new Promise<void>((ok) => { web.listen(0, '127.0.0.1', ok); }); port = (web.address() as AddressInfo).port; b = await launch();
});
after(async () => { await b?.close(); web?.closeAllConnections(); web?.close(); });

/** A device of its own. Whatever goes wrong in the page (the policy's refusals too) ends the test. */
async function device(run: (p: Page) => Promise<void>, o: BrowserContextOptions = {}, may = /503|ERR_FAILED/) { const c = await b.newContext({ locale: 'en-GB', ...o }), p = await c.newPage(), wrong: string[] = []; p.on('pageerror', (e) => wrong.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !may.test(m.text())) wrong.push(m.text()); }); try { await run(p); assert.deepEqual(wrong, []); } finally { await c.close(); } }
const home = (p: Page) => p.waitForURL((u) => u.hostname === `${HOST}.localhost`), link = (p: Page, name: string) => p.getByRole('link', { name, exact: true });
/** What the older apps wrote, as they wrote it. */
const LEFT = { chat: ['inflight', 'kv', null, null, [[[{ id: 'a' }], 'outbox:u1']]], mail: ['mail-outbox', 'outbox', ['owner', 'id'], null, [[{ owner: 'o', id: '1', c: { attachments: [{ name: 'a.pdf' }] } }]]], fitness: ['fitness', 'files', null, null, [[{ ride: {} }, ['ride-in-progress', 'u1']]]], today: ['ifl:offline:v1:u1', 'work', 'id', 'kind', [[{ id: '1', kind: 'organise-notes' }], [{ id: '2', kind: 'upload' }], [{ id: '3', kind: 'capture' }]]] } as const;
async function leave(p: Page, app: keyof typeof LEFT) {
  await p.goto(at(APPS[app], '/api/x')); await p.evaluate(([db, store, keyPath, index, rows]) => new Promise<void>((ok, no) => { const r = indexedDB.open(db, 1); r.onupgradeneeded = () => { const s = r.result.createObjectStore(store, keyPath ? { keyPath: keyPath as string | string[] } : {}); if (index) s.createIndex(index, index); }; r.onsuccess = () => { const t = r.result.transaction(store, 'readwrite'); for (const [v, k] of rows as unknown as [unknown, IDBValidKey?][]) t.objectStore(store).put(v, k); t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = () => { no(t.error!); }; }; r.onerror = () => { no(r.error!); }; }), LEFT[app]);
}
const stuck = (p: Page) => p.addInitScript(() => { IDBFactory.prototype.open = () => ({}) as IDBOpenDBRequest; });

test('with nothing left behind, it goes straight on, hash and all, and makes nothing on the device', { timeout: 60_000 }, () => device(async (p) => {
  await p.goto(at('chat', '/#open=abc')).catch(() => {}); await home(p); assert.equal(p.url(), at(HOST, '/chats/#open=abc')); await p.goto(at('chat', '/api/x')); assert.deepEqual(await p.evaluate(() => indexedDB.databases()), []); assert.ok(counted.includes('chat.localhost on'));
  await p.goto(at('weather', '/api/x')); await p.evaluate(() => { localStorage.setItem('wx:places', JSON.stringify([{ name: 'Leeds', lat: 53.8, lon: -1.55 }])); }); await p.goto(at('weather')).catch(() => {}); await home(p); assert.match(p.url(), /\/weather\/#places=[\w-]+$/);
}));
test('with a message unsent, the older Chat opens and stays open, and once it’s sent the way is clear', { timeout: 60_000 }, () => device(async (p) => {
  await leave(p, 'chat'); await p.goto(at('chat', '/#open=x')); await link(p, 'Open the older Chat').waitFor(); assert.equal(await p.evaluate(() => document.activeElement?.tagName), 'H1'); assert.equal(await link(p, 'Go to InFlite now').getAttribute('href'), at(HOST, '/chats/#open=x'));
  await link(p, 'Open the older Chat').click(); await p.getByText('The older app').waitFor(); assert.equal(p.url(), at('chat', '/#open=x'), 'the hash follows'); const [kept] = await p.context().cookies(); assert.equal(kept!.name, '__Host-older'); assert.ok(kept!.httpOnly && kept!.secure && kept!.expires - Date.now() / 1000 <= 3600); await p.reload(); await p.getByText('The older app').waitFor();
  gone = true; try { await p.reload(); await p.getByRole('heading', { name: 'The older Chat isn’t answering' }).waitFor(); assert.equal(await p.locator('main a').first().getAttribute('href'), at(HOST, '/chats/#open=x')); assert.deepEqual(await p.context().cookies(), []); } finally { gone = false; }
  await p.evaluate(() => new Promise<void>((ok, no) => { const r = indexedDB.deleteDatabase('inflight'); r.onsuccess = () => { ok(); }; r.onerror = r.onblocked = () => { no(new Error('still open')); }; })); await p.goto(at('chat')).catch(() => {}); await home(p);
}));
test('the older Mail opens where its messages are, not where InFlite is', { timeout: 60_000 }, () => device(async (p) => {
  await leave(p, 'mail'); await p.goto(at('email', '/#later')); await link(p, 'Open the older Mail').click(); await p.getByText('The older app').waitFor(); assert.equal(p.url(), at('email', '/#later')); assert.equal(await p.evaluate(async () => (await indexedDB.databases())[0]?.name), 'mail-outbox'); assert.ok(counted.includes('email.localhost waiting'));
}));
test('a device that still opens the older app from its own store is let go of', { timeout: 60_000 }, () => device(async (p) => {
  laid = false; try { await p.goto(at('weather')); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => !!navigator.serviceWorker.controller); await p.goto(at('weather')); assert.equal(await p.title(), 'kept'); } finally { laid = true; }
  await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); }); await untilIn(p, async () => !(await caches.keys()).length);
  // (what's still sent to that address is shown, with InFlite's own picture)
  const origin = at('weather', ''), dev = await p.context().newCDPSession(p), known = new Promise<string>((ok) => { dev.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: [r] }) => { if (r) ok(r.registrationId); }); }); await p.context().grantPermissions(['notifications'], { origin }); await dev.send('ServiceWorker.enable'); await dev.send('ServiceWorker.deliverPushMessage', { origin, registrationId: await known, data: JSON.stringify({ title: 'Rain soon', tag: 'rain', url: './#radar' }) });
  await untilIn(p, async () => (await (await navigator.serviceWorker.ready).getNotifications())[0]?.title === 'Rain soon'); for (let i = 0; i < 50 && !fetched.includes('/icon-192.png'); i++) await p.waitForTimeout(100); assert.ok(fetched.includes('/icon-192.png'), 'its icon is let through');
  await p.goto(at('weather')).catch(() => {}); await home(p); assert.ok(counted.includes('weather.localhost worker'));
}));
test('without its script, by choice or by a poor connection, there’s still one way on', { timeout: 60_000 }, async () => {
  await device(async (p) => { await p.goto(at('weather')); assert.equal(await p.locator('h1:visible').count(), 1); assert.equal(await p.locator('a:visible').count(), 1); const [h, a] = [await p.locator('h1:visible').boundingBox(), await p.locator('a:visible').boundingBox()]; assert.ok(a!.y - h!.y - h!.height >= 12, 'the words and the way on don’t touch'); if (SHOTS) await p.screenshot({ path: `${SHOTS}/noscript.png` }); }, { javaScriptEnabled: false });
  await device(async (p) => { await p.route('**/~/look.js', (r) => r.abort()); await p.goto(at('weather')); assert.equal(await p.locator('a:visible').count(), 0); await p.locator('.late a').waitFor({ timeout: 9000 }); assert.equal(await p.locator('h1:visible').count(), 1); assert.equal(await p.locator('a:visible').count(), 1); });
});
test('every state is right to look at and to use, at every width, light and dark, and with text twice the size', { timeout: 300_000 }, async () => {
  const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8'), iPhone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)' };
  const states: [string, keyof typeof APPS, (p: Page) => Promise<unknown>, RegExp, BrowserContextOptions?][] = [
    ['message', 'chat', (p) => leave(p, 'chat'), /Before you go on/], ['file', 'mail', (p) => leave(p, 'mail'), /Before you go on/], ['ride', 'fitness', (p) => leave(p, 'fitness'), /Before you go on/], ['several', 'today', (p) => leave(p, 'today'), /Before you go on/],
    ['icon', 'weather', (p) => p.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); }), /Weather is part of InFlite now/, iPhone], ['unsure', 'chat', stuck, /couldn’t be looked at/],
  ];
  for (const [name, app, set, says, o] of states) for (const [width, height] of [[390, 844], [820, 1180], [1366, 900], [320, 640]] as const) for (const colorScheme of ['light', 'dark'] as const) await device(async (p) => {
    const where = `${name} ${width} ${colorScheme}`; await set(p); await p.goto(at(APPS[app])); await p.getByRole('heading', { name: says }).waitFor(); if (width === 320) await p.evaluate(() => { const s = new CSSStyleSheet(); s.replaceSync(':root{font-size:200%}'); document.adoptedStyleSheets = [s]; }); await p.waitForTimeout(400);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}-${width}-${colorScheme}.png`, fullPage: width === 320 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} sticks out`); for (const a of await p.locator('a:visible').all()) assert.ok((await a.boundingBox())!.height >= 44, `${where}: too small to press`);
    await p.evaluate(axe); assert.deepEqual(await p.evaluate(async () => (await (globalThis as unknown as { axe: { run(): Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run()).violations.map((v) => `${v.id}: ${v.nodes[0]!.html}`)), [], where);
  }, { viewport: { width, height }, colorScheme, ...o });
  if (SHOTS) await device(async (p) => { await stuck(p); await p.goto(at('weather')); await p.waitForTimeout(1000); await p.screenshot({ path: `${SHOTS}/looking.png` }); }, { viewport: { width: 390, height: 844 } });
});
