// Weather by itself, in a real browser: at an address of its own beside InFlite's, from the same six Workers. Its page is the build for that address, so what's
// in it, what isn't, where its links go and who it lets in are as they'll be. (What the forecast itself shows is weather.test.ts's.)
//
//   SHOTS=<folder> node --no-warnings --test tests/e2e/alone.test.ts     leaves the photographs there
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { join as path } from 'node:path';
import type { BrowserContextOptions, Page } from 'playwright'; import { still } from '../../tools/shots.mjs';
import { addresses, until, type Addresses } from './addresses.ts'; import { PHONE, WIDE, device, join, type Device } from './people.ts'; import { service } from './pushes.ts'; import { outside } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8'), SHOTS = process.env.SHOTS;
const pushes = service(); let s: Stack, a: Addresses, maya: string, ivy: string, its: string, n = 0;
before(async () => {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true }); s = await stack({ as: 'next', entry: 'tests/e2e/hands.ts', outside: async (u, q) => await pushes.answer(u, q) ?? outside(u) }); a = await addresses(s, 'next', async () => new Response('The older one.')); a.lay('home'); a.lay('weather'); its = 'https://1-weather.2-next.inflite.ai'; // (Maya, who's from Reading and goes to Lisbon)
  const d = await device(a.browser, a.at(a.home), { ignoreHTTPSErrors: true }); await join(d, await s.invite(), 'Maya Okafor'); await d.page.evaluate(async () => {
    await hands.data.call('me.change', { body: { home: { label: 'Reading', lat: 51.45, lon: -.97 } } }); await hands.data.call('items.make', { body: { type: 'place', title: 'Lisbon', data: { lat: 38.72, lon: -9.14, saved: true } } });
  }); maya = (await d.context.cookies(a.home)).find((x) => x.name === '__Host-inflite')!.value; await d.close();
  // (and Ivy, who's asked little of the weather: each person may only ask so much of it in a minute)
  const e = await device(a.browser, a.at(a.home), { ignoreHTTPSErrors: true }); await join(e, await s.invite(), 'Ivy Bell'); await e.page.evaluate(() => hands.data.call('me.change', { body: { home: { label: 'Bath', lat: 51.38, lon: -2.36 } } })); ivy = (await e.context.cookies(a.home)).find((x) => x.name === '__Host-inflite')!.value; await e.close();
}, { timeout: 180_000 });
after(async () => { await a?.stop(); await s?.stop(); });

const link = (p: Page, name: string | RegExp) => p.getByRole('link', { name, exact: typeof name === 'string' }), seen = (p: Page) => p.getByText('The days ahead').first().waitFor();
/** Somebody at Weather's address, who hasn't been there before. */
const someone = async (run: (p: Page, d: Device) => Promise<void>, o: BrowserContextOptions & { path?: string } = {}) => { const d = await device(a.browser, a.at(its), { ignoreHTTPSErrors: true, extraHTTPHeaders: { 'cf-connecting-ip': `203.0.113.${++n}` }, ...o }); d.context.setDefaultTimeout(15_000); await d.context.route((u) => !u.hostname.endsWith('inflite.ai'), (r) => r.abort()); try { await run(d.page, d); assert.deepEqual(d.errors, []); } finally { await d.close(); } };
const shot = async (p: Page, name: string) => { if (SHOTS) for (const colorScheme of ['light', 'dark'] as const) { await p.emulateMedia({ colorScheme }); await still(p); await p.screenshot({ path: path(SHOTS, `${name}-${colorScheme}.png`) }); } };
/** Maya, or somebody else, signed in here: with the session they have at InFlite, which signing in here gives them one like. */
const asMaya = (d: Device, who = maya) => d.context.addCookies([{ name: '__Host-inflite', value: who, url: its, secure: true, httpOnly: true, sameSite: 'Lax' }]);

test('its address is the weather, signed out, and nothing of the rest of InFlite is there', { timeout: 60_000 }, () => someone(async (p, d) => {
  const asked: string[] = []; d.context.on('request', (r) => asked.push(new URL(r.url()).pathname)); await p.goto('/'); await p.getByText('Where do you want the weather for?').waitFor();
  assert.equal(new URL(p.url()).pathname, '/weather'); assert.equal(await p.title(), 'Weather'); await p.goto('/weather?lat=51.45&lon=-0.97&label=Reading'); await seen(p); assert.equal(await p.title(), 'Weather in Reading · Weather'); assert.equal(await p.locator('.i-dock').count(), 0); assert.ok(await link(p, 'Open InFlite').first().isVisible());
  assert.equal(await link(p, 'Open InFlite').first().getAttribute('href'), `${a.own}/`); for (const x of ['Day', 'People', 'Library', 'Ask']) assert.equal(await link(p, x).count(), 0, x);
  assert.deepEqual(asked.filter((x) => /^\/v2\/(chat|mail|spaces|day|items)/.test(x)), []); await shot(p, 'out-phone');
}, PHONE));
test('an address people had for the older Weather still means what it did', { timeout: 60_000 }, () => someone(async (p) => {
  for (const [from, to] of [['/#radar', '/weather/map'], ['/?lat=38.72&lon=-9.14&name=Lisbon', '/weather?lat=38.72&lon=-9.14&label=Lisbon'], ['/index.html', '/weather']] as const) { await p.goto(from); await p.waitForURL((u) => u.pathname + u.search === to).catch(() => assert.fail(`${from} came to ${p.url()}`)); }
}));
test('what isn’t weather opens InFlite, asked for or pressed', { timeout: 60_000 }, () => someone(async (p) => {
  await p.goto('/item/some-note?x=1').catch(() => {}); await p.waitForURL(`${a.own}/item/some-note?x=1`); await p.goto(`${its}/weather`); await still(p); await p.evaluate(() => hands.router.go('/settings/notifications')).catch(() => {}); await p.waitForURL((u) => u.origin === a.own);
}));
test('on a computer its parts and their places are beside it, and a day opens there', { timeout: 90_000 }, () => someone(async (p, d) => {
  await asMaya(d); await p.goto('/'); await still(p); await seen(p); const side = p.getByRole('navigation', { name: 'Weather' }); await side.getByText('Your places').waitFor(); assert.ok(await side.getByRole('link', { name: 'Rain map' }).isVisible()); const reading = side.getByRole('link', { name: /Reading/ }); await reading.waitFor(); assert.match(await reading.innerText(), /-?\d+°/); assert.equal(await reading.getAttribute('aria-current'), 'page'); assert.ok(await side.getByRole('link', { name: 'Open InFlite' }).isVisible());
  await shot(p, 'in-wide'); await p.getByRole('link', { name: /Tomorrow/ }).first().click(); await p.locator('#pane').waitFor(); assert.ok(await p.getByText('The days ahead').first().isVisible()); await shot(p, 'in-wide-day'); await p.keyboard.press('Escape'); await p.locator('#pane').waitFor({ state: 'detached' }); assert.equal(new URL(p.url()).pathname, '/weather');
}, WIDE));
test('they sign in there with the passkey they have, and see the weather when they have', { timeout: 90_000 }, async () => {
  const d = await device(a.browser, a.at(a.home), { ignoreHTTPSErrors: true, ...PHONE, extraHTTPHeaders: { 'cf-connecting-ip': '203.0.113.200' } }), p = d.page; try {
    await join(d, await s.invite(), 'Wren'); await p.goto(its); await still(p); assert.equal(await p.evaluate(() => hands.data.state.value), 'out'); await p.goto(`${its}/signin`); const go = p.getByRole('button', { name: 'Sign in with a passkey', exact: true }); await go.waitFor(); assert.match(await p.title(), /Weather$/); await shot(p, 'signin-phone');
    await go.click(); await p.waitForFunction(() => 'hands' in globalThis && hands.data.state.value === 'in'); await p.waitForURL((u) => u.origin === its && u.pathname === '/weather'); await still(p); await shot(p, 'in-phone'); assert.deepEqual(d.errors, []);
  } finally { await d.close(); }
});
test('it’s right to look at and to use at every width, light and dark', { timeout: 120_000 }, () => someone(async (p, d) => {
  await asMaya(d); for (const [width, height] of [[320, 640], [390, 844], [820, 1180], [1366, 900]] as const) for (const colorScheme of ['light', 'dark'] as const) for (const path of ['/weather', '/weather/map']) {
    await p.setViewportSize({ width, height }); await p.emulateMedia({ colorScheme }); await p.goto(path); await still(p); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} ${width} sticks out`); await p.evaluate(AXE);
    const wrong = await p.evaluate(async () => (await (globalThis as unknown as { axe: { run(): Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run()).violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 200)}`)); assert.deepEqual(wrong, [], `${path} ${width} ${colorScheme}`);
  }
}));
const menu = async (p: Page, name: string) => { await p.getByRole('button', { name: /^(More|What else you can do)/ }).first().click(); await p.getByRole('menuitem', { name, exact: true }).click(); };
test('with no account, places, home, a commute and the page as they like it are kept on the device; and go to the account they sign in to', { timeout: 120_000 }, () => someone(async (p, d) => {
  const kept = () => p.evaluate(() => localStorage.getItem('inflite:weather')), sheet = p.getByRole('dialog'); await p.goto('/weather?lat=53.8&lon=-1.55&label=Leeds'); await seen(p); await menu(p, 'Save this place'); await p.getByText('Leeds is kept on this device').waitFor();
  await p.goto('/weather?lat=54.49&lon=-0.61&label=Whitby'); await seen(p); await menu(p, 'Make this home'); await p.getByText(/is home now/).waitFor(); await p.goto('/'); await seen(p); assert.match(await p.title(), /^Weather in (Home|Whitby) · Weather$/, 'it opens there from now on');
  const saved = p.locator('#main').getByRole('heading', { name: 'Saved on this device' }); await saved.waitFor(); await p.locator('#main').getByRole('link', { name: 'Leeds', exact: true }).waitFor(); await shot(p, 'out-kept');
  await menu(p, 'Your commute'); await sheet.getByLabel('Going').fill('07:40'); await sheet.getByRole('button', { name: 'Save' }).click(); await sheet.waitFor({ state: 'detached' });
  await menu(p, 'Arrange this page'); const down = sheet.getByRole('button', { name: 'Move Rain map down' }); await down.click(); await p.waitForFunction(() => (document.activeElement as HTMLElement | null)?.ariaLabel === 'Move Rain map down'); await sheet.getByRole('switch', { name: 'Show The days ahead' }).click(); await shot(p, 'arrange'); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' }); assert.equal(await p.locator('#main').getByRole('heading', { name: 'The days ahead' }).count(), 0);
  await p.reload(); await still(p); await saved.waitFor(); assert.equal(await p.locator('#main').getByRole('heading', { name: 'The days ahead' }).count(), 0, 'and it stays so'); assert.ok(await kept());
  // (Maya has a home and has never said how she likes the page. Her home's hers, and the rest is offered or given)
  await asMaya(d); await p.goto('/'); await p.getByText('This device had 2 places saved').waitFor(); await shot(p, 'offered'); await p.getByRole('button', { name: 'Add them' }).click(); await p.getByText('2 places are yours now').waitFor(); await p.waitForFunction(() => !localStorage.getItem('inflite:weather') && !hands.data.waiting.value);
  const has = await p.evaluate(async () => { const c = (await hands.data.call('weather.choices')).choices, all = (await hands.data.call('items.list', { query: { type: 'place', limit: 100 } })).items; return { page: c.page, commute: c.commute, places: all.map((i) => i.title).sort(), home: hands.data.me.value!.home!.label }; }); assert.deepEqual([has.places, has.home, has.commute!.am, has.page!.off], [['Leeds', 'Lisbon', has.places.at(-1), ].sort(), 'Reading', '07:40', ['days']]);
}, WIDE));
test('with twenty places, a home and older ones beside them, every one is offered, and nothing goes from here that the account hasn’t got', { timeout: 120_000 }, () => someone(async (p, d) => {
  const of = (n: number, from: number, what: string) => Array.from({ length: n }, (_, i) => ({ name: `${what} ${i}`, lat: from + i, lon: 20 })); await p.goto(`${its}/weather`); await still(p);
  await p.evaluate(([own, older]) => { localStorage.setItem('inflite:weather', JSON.stringify({ v: 1, places: own, home: { name: 'Buxton', lat: 53.26, lon: -1.91 }, page: null, commute: null })); localStorage.setItem('wx:places', JSON.stringify(older)); }, [of(20, 0, 'Own'), of(5, 30, 'Older')] as const);
  await p.reload(); await seen(p); await p.waitForFunction(() => (JSON.parse(localStorage.getItem('inflite:weather')!) as { places: unknown[] }).places.length === 25); await p.getByRole('button', { name: 'Show all 26 places saved on this device' }).waitFor();
  await asMaya(d, ivy); await p.goto('/'); await p.getByText('This device had 26 places saved').waitFor(); await p.getByRole('button', { name: 'Add them' }).click(); await p.getByText('26 places are yours now').waitFor(); await p.waitForFunction(() => !localStorage.getItem('inflite:weather') && !hands.data.waiting.value);
  const titles = await p.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'place', limit: 100 } })).items.map((i) => i.title)); for (const x of ['Buxton', ...of(20, 0, 'Own').map((s) => s.name), ...of(5, 30, 'Older').map((s) => s.name)]) assert.ok(titles.includes(x), x);
}, WIDE));
test('until it’s known what they chose, neither their commute nor the page can be saved over; and it says so when it can’t be read', { timeout: 90_000 }, () => someone(async (p, d) => {
  await asMaya(d, ivy); let saved = 0, how: 'wait' | 'fail' | 'go' = 'wait', go = () => {}; const held = new Promise<void>((ok) => { go = ok; }); await p.route(/\/v2\/weather\/choices/, async (r) => { if (r.request().method() !== 'GET') saved++; if (how === 'wait') await held; if (how === 'fail') await r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'busy', message: 'It’s busy.' } }) }); else await r.continue(); });
  await p.route(/\/now\.json$/, (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await p.goto('/'); await seen(p); const sheet = p.getByRole('dialog'); await menu(p, 'Your commute'); await sheet.waitFor(); assert.ok(await sheet.getByRole('button', { name: 'Save' }).isDisabled()); assert.equal(await sheet.getByRole('switch').count(), 0); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
  await menu(p, 'Arrange this page'); await sheet.waitFor(); assert.equal(await sheet.getByRole('switch').count(), 0); how = 'fail'; go(); await sheet.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 40_000 }); how = 'go'; await sheet.getByRole('button', { name: 'Try again' }).click(); await sheet.getByRole('switch', { name: 'Show Rain map' }).waitFor(); assert.equal(saved, 0);
}, WIDE));
test('a place kept there is taken off again, and put back', { timeout: 60_000 }, () => someone(async (p) => {
  await p.goto('/about').catch(() => {}); await p.goto(`${its}/weather`); await p.evaluate(() => localStorage.setItem('inflite:weather', JSON.stringify({ v: 1, places: [{ name: 'Leeds', lat: 53.8, lon: -1.55 }], home: null, page: null, commute: null }))); await p.reload(); const leeds = p.locator('#main').getByRole('link', { name: 'Leeds', exact: true }); await leeds.waitFor();
  await p.locator('#main').getByRole('button', { name: 'Take Leeds off your places' }).click(); await leeds.waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => localStorage.getItem('inflite:weather')), null); await p.getByRole('button', { name: 'Undo' }).click(); await leeds.waitFor();
}, PHONE));
test('notifications turned on there are Weather’s: both are listed, a test comes to both, and nothing but the weather to it', { timeout: 120_000 }, () => someone(async (p, d) => {
  await asMaya(d); const at = await pushes.reaches(d); await p.goto('/weather'); await p.waitForFunction(() => 'hands' in globalThis && hands.data.state.value === 'in'); await p.evaluate(async () => { await navigator.serviceWorker.ready; }); await p.locator('#main .i-title').getByRole('button', { name: 'More' }).click(); await p.getByRole('menuitem', { name: 'Tell me about rain and warnings' }).click(); const on = p.getByRole('dialog').getByRole('switch', { name: 'Notifications on this device' }); await on.click(); await until('it’s on', async () => (await p.evaluate(() => hands.data.call('push.list'))).devices.length === 1, 15_000);
  assert.deepEqual((await p.evaluate(() => hands.data.call('push.list'))).devices.map((x) => x.only), ['weather']); at.got.length = 0;
  // the same phone, in InFlite: another address, so a store of its own
  const c = await a.browser.newContext({ ignoreHTTPSErrors: true, baseURL: a.home, locale: 'en-GB', timezoneId: 'Europe/London', serviceWorkers: 'allow' }), q = await c.newPage(); c.setDefaultTimeout(15_000); try {
    await c.addCookies([{ name: '__Host-inflite', value: maya, url: a.home, secure: true, httpOnly: true, sameSite: 'Lax' }]); const home = await pushes.reaches({ context: c, page: q } as unknown as Device); await q.goto('/settings/notifications'); await q.waitForFunction(() => 'hands' in globalThis && hands.data.state.value === 'in'); await q.evaluate(async () => { await navigator.serviceWorker.ready; }); await q.getByRole('switch', { name: 'Notifications on this device', exact: true }).click(); await until('it’s on there too', async () => (await q.evaluate(() => hands.data.call('push.list'))).devices.length === 2, 15_000); await q.getByText(/^Weather on /).first().waitFor(); assert.deepEqual((await q.evaluate(() => hands.data.call('push.list'))).devices.map((x) => x.only ?? 'all').sort(), ['all', 'weather']); home.got.length = 0;
    await q.evaluate(() => hands.data.call('push.test')); for (let i = 0; i < 50 && !(at.got.length && home.got.length); i++) await q.waitForTimeout(100); assert.deepEqual([at.got.map((x) => x.title), home.got.map((x) => x.title)], [['It works'], ['It works']]);
    if (SHOTS) await q.screenshot({ path: path(SHOTS, 'inflite-devices.png'), fullPage: true });
  } finally { await c.close(); }
}));
