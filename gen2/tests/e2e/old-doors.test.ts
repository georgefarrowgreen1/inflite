// The first InFlite's old addresses once they're opened here, all the way through: from an address someone still has, by the doors' real Worker, to the right
// screen of the real InFlite, and past it to the first InFlite when that's what's wanted. Its stand-in has both ends of that (tools/older), at staging's names.
// (Every state of the page there, at every width, is in doors-device.test.ts.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module';
import type { BrowserContext, BrowserContextOptions, Page } from 'playwright'; import { areas } from '../../tools/older/gather.mjs'; import { older, type Older } from '../../tools/older/index.mjs'; import { addresses, until, type Addresses } from './addresses.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
const KEY = 'the-key-that-the-two-of-them-have-here', APPS = { weather: 'Weather', mail: 'Mail', chat: 'Chat', fitness: 'Fitness' } as const, at = (app: keyof typeof APPS, path = '/') => `https://1-${app}.2-next.inflite.ai${path}`; let g: Older, s: Stack, a: Addresses, wayIn: string, d: Device;
before(async () => {
  g = older(await areas(), { key: KEY }); wayIn = /#(\w+)$/.exec((await g.order({ area: 'pages', do: 'fill' })).words!)![1]!; s = await stack({ as: 'next', entry: 'tests/e2e/hands.ts', gen1: { key: KEY, fetch: (r) => g.fetch(r) } }); a = await addresses(s, 'next', (r) => g.fetch(r)); for (const step of ['home', ...Object.keys(APPS)]) a.lay(step);
  // someone who's at home in InFlite, on this browser
  d = await device(a.browser, a.at(a.own)); d.context.setDefaultTimeout(20_000); await join(d, await s.invite(), 'Wren'); await d.page.goto(`${a.home}/signin`); await d.page.getByRole('button', { name: 'Sign in with a passkey', exact: true }).click(); await isIn(d.page);
}, { timeout: 180_000 });
after(async () => { await d?.close(); await a?.stop(); await s?.stop(); });
test.afterEach(() => { a.asked = []; });

const isIn = (p: Page) => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'), button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }), link = (p: Page, name: string) => p.getByRole('link', { name, exact: true }), theirs = (p: Page, app: keyof typeof APPS) => p.getByRole('heading', { name: `The older ${APPS[app]}, for practice` }).waitFor();
/** (the page goes on by itself while it's still opening, which a goto may call an error) */
const open = (p: Page, url: string) => p.goto(url).catch((e: Error) => { if (!/ERR_ABORTED|interrupted/.test(e.message)) throw e; }), comes = (p: Page, path: string | RegExp) => p.waitForURL((u) => u.origin === a.home && (typeof path === 'string' ? u.pathname + u.search === path : path.test(u.pathname + u.search)));
/** Somebody else's browser, who's only ever had the first InFlite. */
const another = async (run: (p: Page, c: BrowserContext) => Promise<void>, o: BrowserContextOptions = {}) => { const c = await a.browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', timezoneId: 'Europe/London', viewport: { width: 1280, height: 800 }, ...o }); c.setDefaultTimeout(20_000); try { await run(await c.newPage(), c); } catch (e) { for (const p of c.pages()) console.log(p.url(), (await p.locator('body').ariaSnapshot()).slice(0, 700), a.asked.slice(-12).map((x) => `${x.who} ${x.status} ${x.method} ${x.host}${x.path}`)); throw e; } finally { await c.close(); } };
/** Whether the older one's worker keeps its page on this device. */
const keeps = (p: Page) => p.evaluate(async () => (await caches.keys()).includes('older-1'));
/** What the older one there had and hadn't sent, left by its own page: it's that one's again for as long as its door isn't laid. Its worker opens it from the
 *  device once more after that, as it always has, and is let go of meanwhile. It's the next time that they come to the door. */
const leave = async (p: Page, app: keyof typeof APPS) => { a.back(app); try { await p.goto(at(app)); await theirs(p, app); await button(p, 'Leave something here').click(); await p.getByText(/^Kept here/).waitFor(); await p.waitForFunction(() => !!navigator.serviceWorker.controller); await p.reload(); await until('it’s kept here', () => keeps(p)); } finally { a.lay(app); } await p.goto(at(app)); await theirs(p, app); await until('its worker has gone', async () => !await keeps(p)); await p.goto('about:blank'); };

test('with nothing left there, each goes straight to the screen that was asked for', { timeout: 180_000 }, async () => {
  const p = d.page;
  for (const [from, to] of [
    [at('weather'), '/weather'], [at('weather', '/#radar'), '/weather/map'], [at('weather', '/?lat=53.8&lon=-1.55&name=Leeds#day=2027-01-04'), '/weather/day/2027-01-04?lat=53.8&lon=-1.55&label=Leeds'], [at('fitness', '/#progress'), '/fitness/progress'], [at('mail', '/#later'), '/mail/box/later'], [at('mail', '/#settings'), '/settings/mail'],
    // (what an email about a message had in it)
    [at('chat', '/#open=5f1c0a'), '/people/chat/5f1c0a'], [at('chat', '/#friends'), '/people'],
  ] as const) { await open(p, from); await comes(p, to).catch(() => assert.fail(`${from} came to ${p.url()}`)); }
  // nobody's asked to sign in on the way, and nothing's kept at the address it came by
  await isIn(p); const c = d.context; for (const [host] of [[at('chat', '/api/x')], [at('mail', '/api/x')]] as const) { const q = await c.newPage(); await q.goto(host); assert.deepEqual(await q.evaluate(async () => [(await indexedDB.databases()).length, localStorage.length]), [0, 0]); await q.close(); }
});
test('a link to a conversation that’s gone shows them the list, and says so', { timeout: 60_000 }, async () => { const p = d.page; await p.goto(`${a.home}/mail`); await button(p, 'Get this address').click(); await p.getByRole('heading', { name: 'Choose your address' }).waitFor({ state: 'detached' }); await open(p, at('mail', '/#thread=5f1c0a9e')); await comes(p, /^\/mail/); await p.getByText('That conversation isn’t here any more.').waitFor().catch(async (e: Error) => { console.log(p.url(), (await p.locator('body').ariaSnapshot()).slice(0, 2500)); throw e; }); });
test('something it hadn’t sent: they’re told, it opens and is quiet, and once it’s gone they go on', { timeout: 180_000 }, async () => {
  for (const [app, hash] of [['chat', '#open=5f1c0a'], ['fitness', '#plan'], ['mail', '#later']] as const) await another(async (p) => {
    await leave(p, app); await open(p, at(app, `/${hash}`)); await p.getByRole('heading', { name: 'Before you go on' }).waitFor(); const on = new URL((await link(p, 'Go to InFlite now').getAttribute('href'))!); assert.equal(on.origin, a.home); assert.equal(on.hash, hash);
    await link(p, `Open the older ${APPS[app]}`).click(); await theirs(p, app); assert.equal(p.url(), at(app, `/${hash}`)); a.asked = []; await p.reload(); await theirs(p, app); assert.ok(a.asked.some((x) => x.who === 'doors' && x.path === '/' && x.status === 200)); await button(p, 'Count what’s here').click(); await p.getByText(/^[1-9]\d* kept here/).waitFor();
    // (what it sends goes by its own address, which only passes it on)
    await p.evaluate(() => fetch('/api/anything')); await until('it was asked', async () => a.asked.some((x) => x.who === 'first' && x.path === '/api/anything')); await button(p, 'Send what’s waiting').click(); await p.getByText('nothing’s kept here now', { exact: false }).waitFor();
    // within the hour that address is the older one's. Told to stop, it looks, finds nothing, and goes on
    await open(p, at(app, '/~/stop')); await p.waitForURL((u) => u.origin === a.home);
  });
});
test('Weather’s places go with them, though they’re only on this device', { timeout: 60_000 }, () => another(async (p) => {
  await leave(p, 'weather'); await open(p, at('weather')); await p.waitForURL((u) => u.origin === a.home); assert.match(a.asked.filter((x) => x.who === 'web').map((x) => x.path).join(' '), /^\/weather/);
}));
test('opened from an icon of its own, it says where the new one’s to be had, and stays', { timeout: 60_000 }, () => another(async (p, c) => {
  await c.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); }); await open(p, at('weather', '/#radar')); await p.getByRole('heading', { name: 'Weather is part of InFlite now' }).waitFor(); assert.ok(await p.getByText(/^To have it on your Home Screen, open 1\.2-next\.inflite\.ai in Safari/).isVisible()); assert.equal(p.url(), at('weather', '/#radar')); assert.equal(await link(p, 'Open InFlite').getAttribute('href'), `${a.home}/weather/#radar`);
}, { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)' }));
test('without scripts there’s still one way on, and it leads there', { timeout: 60_000 }, () => another(async (p) => { await p.goto(at('chat')); const on = p.locator('a:visible'); assert.equal(await on.count(), 1); await on.click(); await p.waitForURL((u) => u.origin === a.home); }, { javaScriptEnabled: false }));
test('the page there is right to look at and to use, on a phone, a tablet and a computer, light and dark', { timeout: 120_000 }, async () => {
  const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  await another(async (p) => { await leave(p, 'chat'); for (const [width, height] of [[390, 844], [820, 1180], [1366, 900]] as const) for (const colorScheme of ['light', 'dark'] as const) {
    await p.setViewportSize({ width, height }); await p.emulateMedia({ colorScheme }); await open(p, at('chat')); await p.getByRole('heading', { name: 'Before you go on' }).waitFor(); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} ${colorScheme} sticks out`);
    await p.evaluate(axe); assert.deepEqual(await p.evaluate(async () => (await (globalThis as unknown as { axe: { run(): Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run()).violations.map((v) => `${v.id}: ${v.nodes[0]!.html}`)), [], `${width} ${colorScheme}`);
  } });
});
test('given back, the older one is there again with all that waited, whatever its door had put there', { timeout: 120_000 }, () => another(async (p, c) => {
  await p.goto(`${a.home}/auth/#${wayIn}`); await button(p, 'Tom').click(); await p.waitForURL(`${a.home}/`); await leave(p, 'chat'); await open(p, at('chat')); await p.getByRole('heading', { name: 'Before you go on' }).waitFor();
  a.back('chat'); try { const q = await c.newPage(); await p.close(); await q.goto(at('chat')); await theirs(q, 'chat'); await q.getByText('Signed in as Tom.').waitFor(); await button(q, 'Count what’s here').click(); await q.getByText(/^[1-9]\d* kept here/).waitFor(); await q.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); }); await until('its own worker is here', () => q.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r?.active && !r.installing && !r.waiting; })); await q.reload(); await until('and keeps it again', () => keeps(q)); } finally { a.lay('chat'); }
}));
