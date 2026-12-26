// The first minute after a release: some of Cloudflare's edges answer 404 for the new build's files while the new page is already being
// sent. Here a server in front of the real one does that, for files that are chosen, for a while or for good; and what's on the screen
// meanwhile, how often the page is opened again, and what the service worker keeps are all looked at. (Invented people.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { createServer, request, type Server } from 'node:http'; import type { AddressInfo } from 'node:net';
import type { Browser, BrowserContext, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, join } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, front: Server, home = '';
/** What's answered with a 404, and until when. `asked`: every address, in order. `sent`: what's changed in an answer on its way. */
let lost: { is: RegExp; till: number }[] = [], asked: { path: string; status: number; page: boolean }[] = [], sent: ((path: string, text: string) => string) | null = null;
const lose = (is: RegExp, seconds = Infinity) => { lost.push({ is, till: Date.now() + seconds * 1000 }); }, pages = () => asked.filter((a) => a.page).length;
const anew = () => { lost = []; asked = []; sent = null; };
before(async () => {
  front = createServer((q, a) => {
    const path = new URL(q.url!, 'http://x').pathname, page = q.headers['sec-fetch-mode'] === 'navigate', put = (status: number) => asked.push({ path, status, page });
    if (lost.some((l) => l.is.test(path) && Date.now() < l.till)) { put(404); q.resume(); a.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end('Not found'); return; }
    // (what's changed on its way is sent whole, never as 'the same as you have')
    if (sent) delete q.headers['if-none-match'];
    const to = new URL(s.url), on = request({ host: '127.0.0.1', port: to.port, path: q.url, method: q.method, headers: { ...q.headers, 'accept-encoding': 'identity' } }, (r) => {
      put(r.statusCode!); if (!sent) { a.writeHead(r.statusCode!, r.headers); r.pipe(a); return; }
      const all: Buffer[] = []; r.on('data', (x: Buffer) => all.push(x)).on('end', () => { const was = Buffer.concat(all), now = sent && /html|javascript/.test(r.headers['content-type'] ?? '') ? Buffer.from(sent(path, was.toString())) : was, { 'content-length': _, 'transfer-encoding': __, etag: ___, ...h } = r.headers; a.writeHead(r.statusCode!, h); a.end(now); });
    }); on.on('error', () => { a.destroy(); }); q.pipe(on);
  });
  await new Promise<void>((ok) => { front.listen(0, '127.0.0.1', ok); }); home = `http://localhost:${(front.address() as AddressInfo).port}`;
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/apart.ts', vars: { web: { ORIGIN: home }, identity: { ORIGINS: home }, live: { ORIGIN: home } } }), launch()]);
}, { timeout: 180_000 });
after(async () => { await b?.close(); front?.closeAllConnections(); front?.close(); await s?.stop(); });

const NAME = (n: string, ext = 'js') => new RegExp(`^/assets/${n}-[A-Z0-9]{8}\\.${ext}$`), CALM = 'Opening InFlite', NOT = 'InFlite couldn’t be opened';
/** A device that's never been here, and what its browser refused to do. */
async function fresh(workers: 'allow' | 'block' = 'block') { const c = await b.newContext({ baseURL: home, locale: 'en-GB', serviceWorkers: workers }), p = await c.newPage(), refused: string[] = []; p.setDefaultTimeout(30_000); p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) refused.push(m.text()); }); return { c, p, refused }; }
const welcome = (p: Page) => p.locator('#main').getByRole('heading').first().waitFor(), styled = (p: Page) => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ground').trim() !== '');
const mark = (p: Page) => p.evaluate(() => { (globalThis as { same?: boolean }).same = true; }), same = (p: Page) => p.evaluate(() => !!(globalThis as { same?: boolean }).same);

for (const [what, is] of [['the first script', NAME('app')], ['a part the first script needs', NAME('chunk')]] as const) test(`${what} isn’t there for the first seconds: something calm is said, and it opens by itself`, { timeout: 90_000 }, async () => {
  anew(); const { c, p, refused } = await fresh(); lose(is, 3.5); await p.goto('/'); await p.getByText(CALM).waitFor(); await welcome(p); assert.ok(await styled(p)); assert.equal(await p.getByText(CALM).count(), 0); assert.ok(pages() >= 2 && pages() <= 4, `${pages()} pages`); assert.deepEqual(refused, []); await c.close();
});
test('the stylesheet isn’t there for the first seconds: nobody sees it without, and it’s put right where it is', { timeout: 90_000 }, async () => {
  anew(); const { c, p, refused } = await fresh(); lose(NAME('ui', 'css'), 3.5); await p.goto('/'); await p.getByText(CALM).waitFor(); await mark(p); await p.getByText(CALM).waitFor({ state: 'detached' }); await welcome(p); assert.ok(await styled(p)); assert.ok(await same(p)); assert.equal(pages(), 1); assert.deepEqual(refused, []); await c.close();
});
test('the welcome’s own file isn’t there for the first seconds: it opens by itself', { timeout: 90_000 }, async () => {
  anew(); const { c, p } = await fresh(); lose(NAME('welcome'), 3.5); await p.goto('/');
  // (its name is there while it's waited for; what can be pressed comes with it)
  await p.locator('#main').getByRole('button').or(p.locator('#main').getByRole('link')).first().waitFor(); assert.equal(await p.getByText('This screen couldn’t be opened').count(), 0); assert.ok(asked.some((a) => a.status === 404)); assert.ok(pages() <= 2); await c.close();
});
test('only the page’s own first files count: with InFlite open, nothing else that doesn’t come covers it or opens it again', { timeout: 60_000 }, async () => {
  anew(); const { c, p } = await fresh(); await p.goto('/'); await welcome(p); await mark(p);
  // (as the rain map puts its own stylesheet in, and as what someone's added to their browser puts in a script)
  for (const [tag, at] of [['link', '/assets/radar-ABCDEFGH/radar.css'], ['script', '/theirs.js']] as const) {
    await p.evaluate(([tag, at]) => new Promise<void>((ok) => { const e = document.createElement(tag) as HTMLLinkElement & HTMLScriptElement; e.onerror = () => { e.remove(); ok(); }; if (tag === 'link') { e.rel = 'stylesheet'; e.href = at; } else e.src = at; document.head.appendChild(e); }), [tag, at] as const);
    await p.waitForTimeout(2500); assert.equal(await p.getByText(CALM).count(), 0, at); assert.ok(await same(p), at);
  }
  assert.equal(pages(), 1); await c.close();
});
test('they never come: it stops, says so, and a press opens it once they’re there', { timeout: 240_000 }, async () => {
  for (const is of [NAME('app'), NAME('ui', 'css')]) {
    anew(); const { c, p } = await fresh(); lose(is); await p.goto('/'); await p.getByText(NOT).waitFor({ timeout: 100_000 }); assert.equal(pages(), 4); const n = asked.length; await p.waitForTimeout(6000); assert.equal(asked.filter((a) => a.page || a.status === 404).length, asked.slice(0, n).filter((a) => a.page || a.status === 404).length, 'nothing more is asked for');
    lost = []; await p.getByRole('button', { name: 'Try again' }).click(); await welcome(p); assert.ok(await styled(p)); assert.equal(pages(), 5); await c.close();
  }
});

/** Someone who's in, on a device with no service worker of ours, at an address. */
async function inside(at: string) { const d = await device(b, { ...s, url: home }, { serviceWorkers: 'block' }); d.page.setDefaultTimeout(30_000); await join(d, await s.invite({ role: 'member' }), 'Maya'); await d.page.goto(at); await d.page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); return d; }
const SCREEN = NAME('about'), go = (p: Page, to: string) => p.evaluate((to) => { hands.router.go(to); }, to), there = (p: Page) => p.getByRole('heading', { name: 'About InFlite' }).waitFor();
test('a screen’s file isn’t there for the first seconds: it opens by itself', { timeout: 120_000 }, async () => {
  anew(); const d = await inside('/settings'), p = d.page; asked = []; lose(SCREEN, 3.5); await go(p, '/about'); await there(p); assert.equal(await p.getByText('This screen couldn’t be opened').count(), 0); assert.ok(pages() <= 1); assert.equal(new URL(p.url()).pathname, '/about');
  await d.close();
});
test('one that wasn’t there when it was fetched ahead, which a browser may remember, opens by itself once it is', { timeout: 90_000 }, async () => {
  anew(); lose(NAME('library')); const d = await inside('/settings'), p = d.page; for (let i = 0; !asked.some((a) => a.status === 404); i++) { assert.ok(i < 200, 'it’s fetched ahead'); await p.waitForTimeout(100); }
  await p.waitForTimeout(1500); lost = []; asked = []; await go(p, '/library'); await p.locator('#main').getByRole('button', { name: 'Add', exact: true }).first().waitFor(); assert.equal(await p.getByText('This screen couldn’t be opened').count(), 0); assert.ok(pages() <= 1); await d.close();
});
test('a screen’s file never comes: it’s opened again a few times and no more, and then says so, with a way on', { timeout: 180_000 }, async () => {
  anew(); const d = await inside('/settings'), p = d.page; asked = []; lose(SCREEN); await go(p, '/about'); await p.getByText('This screen couldn’t be opened').waitFor({ timeout: 100_000 }); assert.equal(pages(), 3); const n = pages(); await p.waitForTimeout(5000); assert.equal(pages(), n); await p.getByRole('button', { name: 'Try again' }).waitFor();
  lost = []; await p.getByRole('button', { name: 'Try again' }).click(); await there(p); await d.close();
});
test('what’s typed isn’t lost to it: with something in hand it only offers', { timeout: 90_000 }, async () => {
  anew(); const d = await inside('/library'), p = d.page; asked = []; await mark(p); await p.locator('#main').getByRole('button', { name: 'Add', exact: true }).first().click(); await p.getByRole('menuitem', { name: 'A note', exact: true }).click(); const title = p.locator('dialog[open]').getByLabel('Title'); await title.fill('Presents for Tom');
  await p.evaluate(() => { addEventListener('beforeunload', (e) => { e.preventDefault(); }); }); lose(SCREEN); await go(p, '/about'); await p.getByText('This screen couldn’t be opened').waitFor(); assert.ok(await same(p)); assert.equal(pages(), 0); await d.close();
});
test('an older page asks for a file the new build doesn’t have: it’s opened again at once, as the new one', { timeout: 90_000 }, async () => {
  anew(); const d = await inside('/settings'), p = d.page; asked = []; lose(SCREEN);
  // (the new build: its page names other files, which are the same ones here, and once that page is open its own screens are there)
  const real = new Map<string, string>(); sent = (path, text) => path.startsWith('/assets/') ? text : text.replace(/(\/assets\/\w+-)([A-Z0-9]{8})\.js/g, (was, name: string, hash: string) => { const now = `${name}NEW${hash.slice(0, 5)}.js`; real.set(now, was); return now; });
  const on = front.listeners('request')[0] as (q: { url?: string }, a: unknown) => void; front.removeAllListeners('request'); front.on('request', (q, a) => { if (q.headers['sec-fetch-mode'] === 'navigate') lost = []; q.url = real.get(q.url!) ?? q.url; on(q, a); });
  try { const at = Date.now(); await go(p, '/about'); await there(p); assert.equal(pages(), 1); assert.ok(Date.now() - at < 8000); assert.match(await p.evaluate(() => document.querySelector<HTMLScriptElement>('script[type=module]')!.src), /-NEW/); } finally { front.removeAllListeners('request'); front.on('request', on as never); }
  await d.close();
});

/** What the service worker keeps, by the name of each of its caches. */
const kept = (p: Page) => p.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).filter((k) => k.startsWith('inflite2-app-')).map(async (k) => [k, (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname).sort()] as const))));
const files = async () => { const t = await (await fetch(`${s.url}/sw.js`)).text(); return { all: (JSON.parse(/FILES = (\[[^\]]*\])/.exec(t)![1]!) as string[]).sort(), version: /VERSION = "([0-9a-f]+)"/.exec(t)![1]! }; };
const offline = async (c: BrowserContext, p: Page) => { await c.setOffline(true); await p.goto('/'); await welcome(p); assert.ok(await styled(p)); await c.setOffline(false); };
test('the service worker waits for a file that isn’t there yet, and has all of them when it’s finished', { timeout: 90_000 }, async () => {
  anew(); const { c, p } = await fresh('allow'), { all, version } = await files(); lose(NAME('sw-chat'), 4); lose(SCREEN, 9); await p.goto('/'); await welcome(p); await p.evaluate(async () => { await navigator.serviceWorker.ready; }); assert.deepEqual(await kept(p), { [`inflite2-app-${version}`]: all }); for (const is of [SCREEN, NAME('sw-chat')]) assert.ok(asked.some((a) => a.status === 404 && is.test(a.path)), String(is)); await offline(c, p); await c.close();
});
test('a new version with a file that never comes doesn’t take over from a whole one, and leaves nothing behind', { timeout: 180_000 }, async () => {
  anew(); const { c, p } = await fresh('allow'), { all, version } = await files(); await p.goto('/'); await welcome(p); await p.evaluate(async () => { await navigator.serviceWorker.ready; }); lose(/^\/assets\/ghost-/);
  sent = (path, text) => path === '/sw.js' ? text.replace(version, 'f'.repeat(12)).replace('FILES = [', 'FILES = ["/assets/ghost-ABCDEFGH.js",') : text;
  await p.evaluate(async () => { void (await navigator.serviceWorker.getRegistration())!.update().catch(() => {}); });
  const how = () => p.evaluate(async () => { const r = (await navigator.serviceWorker.getRegistration())!; return { installing: r.installing?.state ?? null, waiting: r.waiting?.state ?? null, active: r.active?.state ?? null, caches: (await caches.keys()).filter((k) => k.startsWith('inflite2-app-')).length }; });
  // (it's on its way for about a minute, and then it's gone)
  const until = async (is: (h: Awaited<ReturnType<typeof how>>) => boolean, most: number) => { let h = await how(); for (const end = Date.now() + most; !is(h); h = await how()) { assert.ok(Date.now() < end, JSON.stringify([h, asked.filter((a) => a.path.includes('ghost') || a.path === '/sw.js')])); await p.waitForTimeout(250); } };
  await until((h) => h.installing === 'installing' && h.caches === 2, 15_000); await until((h) => !h.installing && !h.waiting && h.caches === 1, 90_000); assert.equal((await how()).active, 'activated'); assert.ok(asked.filter((a) => a.path.includes('ghost')).length > 5);
  assert.deepEqual(await kept(p), { [`inflite2-app-${version}`]: all }); await offline(c, p); await c.close();
});
