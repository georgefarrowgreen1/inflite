// What InFlite asks for once and needn't again, on the real services: where chats live, once as it's opened and then once a day; the key that notifications are
// made with, once while a page is open; and a new picture in Library, once for its card. Opened, that's kept on the device as any file is. And with no
// connection, that it says when what's on the page is from.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import sharp from 'sharp';
import type { Browser, BrowserContext, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';

let s: Stack, b: Browser, c: Scene, ctx: BrowserContext, last = 0; const asked: string[] = [], wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), of = (what: RegExp) => asked.filter((x) => what.test(x)).length, HOME = /^PUT \/v2\/chats\/me /, KEY = /^GET \/v2\/push\/key /;
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b, { open: ['maya'] }); ctx = c.maya.device.context; await c.maya.device.page.close();
  // (the service worker asks too, and is heard with the rest)
  ctx.on('request', (r) => { last = Date.now(); asked.push(`${r.method()} ${new URL(r.url()).pathname} ${r.resourceType()}`); });
}, { timeout: 115_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** Till nothing's been asked for in a while. */
const still = async (ms = 1800) => { for (const end = Date.now() + 20_000; Date.now() < end && Date.now() - last < ms;) await wait(100); };
const until = async (what: string, f: () => boolean | Promise<boolean>) => { for (const end = Date.now() + 15_000; !await f(); await wait(100)) if (Date.now() > end) throw new Error(`Never got there: ${what}`); };
const isIn = (p: Page) => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in');
async function open(path = '/'): Promise<Page> { asked.length = 0; const p = await ctx.newPage(); await p.goto(path); await isIn(p); return p; }
const to = async (p: Page, path: string, ms = 500) => { await p.evaluate((x) => hands.router.go(x), path); await wait(ms); };
interface Phone { notices: string; pass: object | null }
/** InFlite in the iPhone app, or what stands in for it. `native`: how much of it that app draws itself. */
async function phone(native: number): Promise<Page> {
  // (on a wide screen Library opens the first thing in it beside the list)
  const p = await ctx.newPage(); await p.setViewportSize({ width: 393, height: 852 }); await p.addInitScript((native) => {
    const hello: Phone & Record<string, unknown> = { v: 1, app: { version: '3.78.1', build: '9' }, ios: '27.0', can: { health: false, model: 'cannot', native }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 };
    const answer = async (m: { do: string; account?: string; id?: string; expires?: string }) => { if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires }; return ['hello', 'native.use', 'token.set'].includes(m.do) ? structuredClone(hello) : m.do === 'shares.take' ? { shares: [] } : null; };
    Object.assign(globalThis, { phone: hello, webkit: { messageHandlers: { inflite: { postMessage: answer } } } });
  }, native); asked.length = 0; await p.goto('/'); await isIn(p); return p;
}

test('where chats live is asked once as InFlite opens, and not again that day once they’re known to be here', { timeout: 110_000 }, async () => {
  let p = await open(); await still(2500); assert.equal(of(HOME), 1, 'in the older InFlite, for all it knows'); await p.close();
  const chat = await s.db('chat'); for (const k of ['home', 'told']) await chat.prepare("UPDATE facts SET v = 'here' WHERE k = ?1").bind(k).run();
  p = await open(); await still(2500); assert.equal(of(HOME), 1, 'it hears that they’ve moved'); await p.close(); for (const path of ['/', '/people']) { p = await open(path); await still(); assert.equal(of(HOME), 0, path); assert.ok(of(/^GET \/v2\/me /), 'and it did open'); await p.close(); }
});
test('with no connection it says when what’s on the page is from, and how many changes are waiting instead once there are any', { timeout: 60_000 }, async () => {
  const p = await open(); await still(); await ctx.setOffline(true); try {
    await p.waitForFunction(() => !hands.data.online.value); await p.getByText(/^You’re offline\. This is from (\d\d?:\d\d|yesterday)\.$/).waitFor();
    await p.evaluate(() => { hands.data.items.make({ type: 'task', title: 'Post the parcel', data: {} } as never); }); await p.getByText('You’re offline. 1 change will be sent when you’re back.').waitFor();
  } finally { await ctx.setOffline(false); } await p.getByText('You’re offline.', { exact: false }).waitFor({ state: 'detached' }); await p.close();
});
test('in the iPhone app the key is asked for once over 23 pages, and notifications turned on in the phone’s own settings are noticed on coming back', { timeout: 90_000 }, async () => {
  await ctx.route('**/v2/push/key', async (r) => r.fulfill({ json: { ...await (await r.fetch()).json() as object, apple: true } })); const p = await phone(11); await still();
  const PAGES = ['/', '/week', '/month', '/people', '/library', '/fitness', '/mail', '/money', '/ask', '/weather', '/bin', '/settings', '/settings/notifications', '/settings/access', '/settings/spaces', '/settings/connections', '/settings/storage', '/settings/privacy', '/library?kind=note', '/library?kind=list', '/library?kind=file', `/item/${c.ids.lisbon}`, `/person/${c.ids.nan}`];
  assert.equal(PAGES.length, 23); for (const x of PAGES) await to(p, x); await still(); assert.equal(of(KEY), 1);
  // (what's left to set up is counted there, and one of them is notifications)
  await to(p, '/settings'); const left = async () => Number(/(\d+) things? left/.exec(await p.locator('#main').textContent() ?? '')?.[1] ?? 0); await until('what’s left to set up', async () => await left() > 0); const had = await left();
  const see = (on: boolean) => p.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x ? 'visible' : 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  await see(false); await p.evaluate(() => { (globalThis as unknown as { phone: Phone }).phone.notices = 'on'; }); await wait(300); assert.equal(await left(), had); await see(true); await until('one less to set up', async () => await left() === had - 1); assert.equal(of(KEY), 1, 'and the key wasn’t asked for again'); await p.close();
});
// (an app that shows Library as cards, and one that begins with its rooms)
for (const native of [9, 11]) test(`a new picture is fetched once for its card in Library, and once more to be kept when it’s opened, by app ${native}`, { timeout: 60_000 }, async () => {
  const p = await phone(native); await to(p, '/people', 0); await still(); const jpeg = new Uint8Array(await sharp({ create: { width: 900, height: 700, channels: 3, background: '#7fb2dd', noise: { type: 'gaussian', mean: 128, sigma: 30 } } }).jpeg().toBuffer());
  const made = await c.maya.file(`Harbour ${native}.jpg`, 'image/jpeg', jpeg) as unknown as { id: string } | string, id = typeof made === 'string' ? made : made.id, its = (how: string) => of(new RegExp(`^GET /v2/files/${id} ${how}$`));
  await to(p, '/library'); await until('its card', () => its('image') > 0); await wait(2500); assert.deepEqual([its('image'), its('fetch')], [1, 0], 'for its card'); await to(p, `/file/${id}`); await until('its being kept', () => its('fetch') > 0); await wait(2500); assert.equal(its('fetch'), 1);
  const n = its('image'); await to(p, '/library', 2500); assert.deepEqual([its('image'), its('fetch')], [n, 1], 'and nothing more on going back'); await p.close();
});
