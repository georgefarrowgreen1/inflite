// inflite.ai changing hands and back in a real browser, by nobody doing anything: the first generation's page, with its own updater (tools/older/pages.mjs), becomes
// this InFlite, as it's built and as services/web answers there; and once the address is given back, the device goes back too, with all that was kept on it.
// In Chromium, and in WebKit where there is one, as on GitHub: an iPhone's browser is WebKit's, but not that build of it, so the practice on a real one stays.
import { after, before, describe, test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { createServer as proxying, type Server as Proxy } from 'node:http'; import { createServer, type Server } from 'node:https'; import { connect, type AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { extname, join } from 'node:path';
import { webkit, type Browser, type BrowserContext, type Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { run } from '../../tools/build.mjs'; import { HOMES } from '../../tools/doors.mjs'; import { areas } from '../../tools/older/gather.mjs'; import { older, type Older } from '../../tools/older/index.mjs'; import { stage, type Stage } from '../../services/web/test/fake.ts';

const HOME = `https://${HOMES.next}`, OWN = 'https://2-next.inflite.ai', dir = mkdtempSync(join(tmpdir(), 'names-')), out = join(dir, 'public'), TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
// (an app of its own that Weather was, before the first InFlite had it in its one page: a device that hasn't been back since still has its worker)
const LEFT = "self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(caches.open('wx-3').then(() => self.clients.claim()))); self.addEventListener('fetch', (e) => { if (e.request.mode === 'navigate') e.respondWith(new Response('<title>Weather, as it was</title><p>Dry until four.</p></html>', { headers: { 'content-type': 'text/html' } })); });";
const through = new Set<{ destroy(): void }>(); let g: Older, web: Stage, s: Server, way: Proxy, b: Browser, code: string, two = false, away = false, asked: string[] = [];
const assets = { fetch: async (r: Request) => { const f = join(out, new URL(r.url).pathname); return existsSync(f) && extname(f) ? new Response(readFileSync(f), { headers: { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' } }) : new Response('no', { status: 404 }); } };
before(async () => {
  await run({ out, quick: true, say: () => {} }); web = stage({ own: OWN, env: { ALSO: HOME, ASSETS: assets as never } });
  g = older(await areas()); code = /#(\w+)$/.exec((await g.order({ area: 'pages', do: 'fill' })).words!)![1]!; execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k'), '-out', join(dir, 'c'), '-days', '2', '-subj', '/CN=practice.example'], { stdio: 'ignore' });
  s = createServer({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, (q, r) => { const all: Buffer[] = []; q.on('data', (c: Buffer) => all.push(c)).on('end', () => { void (async () => {
    const url = `https://${q.headers.host}${q.url}`, init = { method: q.method, headers: Object.entries(q.headers).filter(([k]) => !k.startsWith(':')).map(([k, v]) => [k, String(v)] as [string, string]), ...(all.length ? { body: Buffer.concat(all) } : {}) }; 
    const a = !two && q.url === '/weather/sw.js' ? new Response(LEFT, { headers: { 'content-type': 'text/javascript' } }) : two ? await web.go(new Request(url, { redirect: 'manual', ...init })) : await g.fetch(url, init);
    if (two && url.startsWith(HOME)) asked.push(`${a.status} ${q.url}`); r.writeHead(a.status, { ...Object.fromEntries(a.headers), ...(a.headers.getSetCookie().length ? { 'set-cookie': a.headers.getSetCookie() } : {}) }); r.end(Buffer.from(await a.arrayBuffer()));
  })().catch((e: Error) => { r.writeHead(500); r.end(e.message); }); }); });
  await new Promise<void>((ok) => { s.listen(0, '127.0.0.1', ok); });
  // (WebKit can't be told where a name is, so everything it asks for goes through something that takes it here)
  const { port } = s.address() as AddressInfo; way = proxying().on('connect', (_, from) => { if (away) return void from.destroy(); through.add(from); from.on('close', () => { through.delete(from); }); const to = connect(port, '127.0.0.1', () => { from.write('HTTP/1.1 200 OK\r\n\r\n'); to.pipe(from).pipe(to); }); for (const x of [to, from]) x.on('error', () => { to.destroy(); from.destroy(); }); }); await new Promise<void>((ok) => { way.listen(0, '127.0.0.1', ok); });
}, { timeout: 180_000 });
after(async () => { s?.closeAllConnections(); s?.close(); way?.closeAllConnections(); way?.close(); rmSync(dir, { recursive: true }); });

const theirs = (p: Page) => p.getByRole('heading', { name: 'The older InFlite, for practice' }), ours = (p: Page, o: { timeout?: number } = {}) => p.locator('meta[name="inflite"][content="2"]').waitFor({ state: 'attached', ...o }), kept = (p: Page) => p.evaluate(() => caches.keys()), press = (p: Page, name: string) => p.getByRole('button', { name }).click();
/** With no connection, or with one again. (Told it has none, WebKit won't open a page that its worker has, so there what it goes through stops instead) */
const offline = async (c: BrowserContext, off: boolean) => { if (b.browserType() !== webkit) return c.setOffline(off); away = off; if (off) for (const x of through) x.destroy(); };
const controlled = (p: Page) => p.waitForFunction(() => !!navigator.serviceWorker.controller), until = async (what: string, f: () => Promise<boolean>) => { for (let i = 0; i < 150; i++) { if (await f().catch(() => false)) return; await new Promise((ok) => setTimeout(ok, 200)); } assert.fail(what); };
/** Its worker is the one here now, and not only ours on its way out: it opens with no connection. */
async function theirsAgain(c: BrowserContext, p: Page) {
  const how = () => p.evaluate(async () => { const n = navigator.serviceWorker, r = await n.getRegistration(); return [r?.active?.state, r?.waiting?.state, r?.installing?.state, n.controller?.state, !!r && n.controller === r.active].join(' '); });
  let was = ''; await until('their worker has it', async () => (was = await how()) === 'activated   activated true').catch(() => assert.fail(`their worker hasn’t got it: ${was}`)); await offline(c, true); await p.reload(); await theirs(p).waitFor(); await offline(c, false);
}
/** A browser that InFlite's first page has been open in, with something of Tom's still to send. */
async function arrived(): Promise<[BrowserContext, Page]> {
  two = false; asked = []; const c = await b.newContext({ ignoreHTTPSErrors: true }), p = await c.newPage(); await c.addInitScript(() => { (window as unknown as { __iflQuiet: number }).__iflQuiet = 1500; });
  await p.goto(`${HOME}/auth/#${code}`); await press(p, 'Tom'); await p.getByText('Signed in as Tom.').waitFor(); await press(p, 'Fill this browser'); await p.getByText('Filled, as Tom.').waitFor(); await controlled(p); return [c, p];
}

const ENGINES: [name: string, skip: string | false, open: () => Promise<Browser>][] = [
  ['Chromium', false, () => launch({ proxy: undefined, args: [`--host-resolver-rules=MAP * 127.0.0.1:${(s.address() as AddressInfo).port}`, '--ignore-certificate-errors', '--no-proxy-server'] })],
  // (on GitHub it has to be there: one that's missing is a fault, not a reason to pass)
  ['WebKit', process.env.CI || existsSync(webkit.executablePath()) ? false : 'there’s no WebKit on this machine', () => webkit.launch({ proxy: { server: `http://127.0.0.1:${(way.address() as AddressInfo).port}` } })],
];
for (const [name, skip, open] of ENGINES) describe(name, () => {
before(async () => { if (!skip) b = await open(); }); after(async () => { await b?.close(); });
test(`${name}: the page people have open becomes this InFlite, once it’s the only one; and goes back when the address does`, { skip, timeout: 300_000 }, async () => {
  const [c, p] = await arrived(), other = await c.newPage(); await other.goto(HOME); await theirs(other).waitFor(); await p.evaluate(() => { localStorage.setItem('mine', '1'); }); two = true;
  // while another window has it open, nothing changes in either
  await press(p, 'Look for a new version'); await p.getByText(/There’s another version, InFlite \d+\.\d+\.\d+\./).waitFor(); await p.waitForTimeout(5000); assert.ok(await theirs(p).isVisible()); assert.ok(await theirs(other).isVisible()); assert.ok((await kept(p)).includes('today-app-3'));
  // (it looks again half a minute later)
  await other.close(); await ours(p, { timeout: 90_000 }); await p.getByRole('heading', { level: 1 }).first().waitFor(); assert.equal(new URL(p.url()).origin, HOME); await until('what the first one kept to open from has gone', async () => { const k = await kept(p); return k.some((x) => x.startsWith('inflite2-app-')) && !k.some((x) => /^(inflite-shell-set-|today-app-|roof-)/.test(x)); });
  assert.deepEqual(asked.filter((x) => /^(4\d\d|5\d\d) \/(?!v2\/|api\/)/.test(x)), [], 'everything it asked for was there');
  // it opens with no connection, and what a page of the first one's asks is answered so that it waits
  await offline(c, true); await p.goto(`${HOME}/hive`); await ours(p); await offline(c, false); assert.deepEqual(await p.evaluate(async () => { const r = await fetch('/api/session'); return [r.status, r.headers.get('retry-after')]; }), [503, '3600']);
  // given back: what's opened next is InFlite 2 for as long as it takes to look, and then it isn't
  // (its page may find that out for itself in the same moment, now there's a connection, and open the first one's: then it's asked for once more)
  two = false; await p.goto(HOME).catch(async (e: Error) => { if (!/interrupted by another navigation/.test(e.message)) throw e; await p.waitForLoadState(); await p.goto(HOME); }); await theirs(p).waitFor({ timeout: 60_000 }); await until('nothing’s left to open InFlite 2 from', async () => !(await kept(p)).some((x) => x.startsWith('inflite2-app-')));
  await p.getByText('Signed in as Tom.').waitFor(); await press(p, 'Count what’s here'); await p.getByText('8 kept to send').waitFor(); assert.equal(await p.evaluate(() => localStorage.getItem('mine')), '1'); await theirsAgain(c, p);
  // and to this one again, as it may be a second time. (In a window of its own: the first one's page won't try the same version twice in ten minutes in one)
  const again = await c.newPage(); await again.goto(HOME); await theirs(again).waitFor(); await p.close(); two = true; await press(again, 'Look for a new version'); await ours(again, { timeout: 90_000 }); await c.close();
});
test(`${name}: one that’s only put away and come back to finds out too, and waits for what’s being typed`, { skip, timeout: 240_000 }, async () => {
  two = true; asked = []; const c = await b.newContext({ ignoreHTTPSErrors: true }), p = await c.newPage(); await p.goto(`${HOME}/join`); await ours(p); await controlled(p); const field = p.locator('textarea, input').first(); await field.fill('Half a thought'); assert.ok(await field.evaluate((x) => x === document.activeElement));
  two = false; await p.evaluate(async () => { const r = (await navigator.serviceWorker.getRegistration())!; await r.update(); }); await until('the first one’s worker is waiting', () => p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting));
  await p.evaluate(() => fetch('/v2/me').catch(() => {})); await until('it’s let go', () => p.evaluate(async () => { return !!await caches.match('/given-back'); })); await p.waitForTimeout(5000); assert.equal(await field.inputValue(), 'Half a thought'); await field.blur(); await p.getByText('There’s nothing at this address.').waitFor({ timeout: 60_000 }); assert.ok(!(await kept(p)).some((x) => x.startsWith('inflite2-app-'))); await p.goto(HOME); await theirs(p).waitFor(); await theirsAgain(c, p); await c.close();
});
test(`${name}: an app’s own worker from before that lets go of its folder, and the link still opens in the right place`, { skip, timeout: 180_000 }, async () => {
  two = false; asked = []; const c = await b.newContext({ ignoreHTTPSErrors: true }), p = await c.newPage(); await p.goto(HOME); await theirs(p).waitFor(); await p.evaluate(async () => { const r = await navigator.serviceWorker.register('/weather/sw.js', { scope: '/weather/' }), w = r.installing ?? r.waiting ?? r.active!; if (w.state !== 'activated') await new Promise<void>((ok) => w.addEventListener('statechange', () => { if (w.state === 'activated') ok(); })); });
  await p.goto(`${HOME}/weather/#radar`); await p.getByText('Dry until four.').waitFor(); two = true; await p.reload().catch(() => {});
  // (WebKit's lets go of it all as well, but the page that was open stays as it was until they open it again)
  if (name === 'WebKit') { await until('its worker has let go', async () => !(await kept(p)).includes('wx-3') && await p.evaluate(async () => !(await navigator.serviceWorker.getRegistrations()).some((r) => r.scope.endsWith('/weather/')))); await p.reload(); }
  await until('the page it had open is this InFlite’s map', async () => new URL(p.url()).pathname === '/weather/map' && await p.locator('meta[name="inflite"]').count() === 1).catch(async (e: Error) => assert.fail(`${e.message}: ${JSON.stringify([p.url(), await p.title(), await kept(p), asked.filter((x) => x.includes('/weather')), await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => [r.scope, r.active?.state, r.waiting?.state, r.installing?.state]))])}`)); assert.deepEqual((await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname))).filter((x) => x === '/weather/'), []); assert.ok(!(await kept(p)).includes('wx-3')); await c.close();
});
});
