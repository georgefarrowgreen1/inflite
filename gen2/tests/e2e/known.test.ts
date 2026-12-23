// Status, seen from the app, in a real browser at InFlite's own address: the six real Workers answer for https://2.inflite.ai, and what the status page
// says is made up here. Either can be stopped by itself. (On any other address there's no status page, so nothing would be asked.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as path } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';

const HOME = 'https://2.inflite.ai', STATUS = 'https://status2.inflite.ai', out = process.env.SHOTS ?? mkdtempSync(path(tmpdir(), 'known-')), ago = (min: number) => new Date(Date.now() - min * 60e3).toISOString();
type State = 'fine' | 'slow' | 'down' | 'unknown';
const NAMES = { open: 'Opening InFlite', signin: 'Signing in', day: 'Your day, notes and files', chat: 'Chat', mail: 'Mail', live: 'Notifications and connections', routes: 'Planning routes', jobs: 'Overnight work', 'x-weather': 'Weather forecasts', 'x-strava': 'Strava' };
const says = (states: Partial<Record<keyof typeof NAMES, State>> = {}, more: object = {}) => ({ at: ago(0), state: 'fine', say: 'Everything’s working', parts: Object.entries(NAMES).map(([id, name]) => ({ id, name, state: states[id as 'open'] ?? 'fine', group: id.startsWith('x-') ? 'relies' : 'own' })), ...more });
const broken = () => says({ mail: 'down', live: 'slow', 'x-strava': 'down' }, { state: 'some', say: 'Mail isn’t working', incident: { id: 'inc_1', title: 'Mail isn’t working', words: 'New mail is late. Nothing’s lost, and what you send waits until it can go.', since: ago(20), parts: ['mail'], url: '/i/inc_1' }, works: { title: 'Moving to faster machines', from: ago(-300), to: ago(-330), parts: ['open'] } });

let s: Stack, b: Browser, maya: Device, p: Page, asked = 0; const world = { up: true, status: says() as object | null, fail: '', slow: 0 };
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', vars: { web: { ORIGIN: HOME, ALSO: '' }, identity: { RP_ID: 'inflite.ai', ORIGINS: HOME }, live: { ORIGIN: HOME } } }), launch()]);
  const at = { ...s, url: HOME } as Stack, browser = { newContext: async (o: object) => {
    const x = await b.newContext({ ...o, serviceWorkers: 'block' });
    await x.route(`${HOME}/**`, async (r) => {
      const q = r.request(), u = new URL(q.url());
      // (the app's own files are on a device that's been here, kept by its service worker, which a page that's answered from here can't have)
      if (!world.up && !u.pathname.startsWith('/assets/')) return r.abort('connectionrefused'); if (world.fail && u.pathname.startsWith(world.fail)) return r.fulfill({ status: 503, json: { error: { code: 'busy', message: 'InFlite is busy. Try again in a moment.', request: 'x' } } });
      const got = await r.fetch({ url: s.url + u.pathname + u.search, headers: { ...await q.allHeaders(), host: new URL(s.url).host }, maxRedirects: 0 }), headers = got.headers();
      // (that the front door's own policy lets the status page be asked is services/web/src/headers.ts's, and it isn't in this line yet)
      if (headers['content-security-policy'] && !headers['content-security-policy'].includes(STATUS)) headers['content-security-policy'] = headers['content-security-policy'].replace('connect-src ', `connect-src ${STATUS} `);
      await r.fulfill({ response: got, headers });
    });
    await x.route(`${STATUS}/**`, async (r) => { asked++; if (world.slow) await new Promise((ok) => setTimeout(ok, world.slow)); const h = r.request().headers(); assert.equal(h.cookie, undefined); assert.equal(h.referer, undefined); return world.status ? r.fulfill({ json: world.status, headers: { 'access-control-allow-origin': '*' } }) : r.abort('connectionrefused'); });
    // (nothing's streamed here: one that's made up opens before it can be refused, and InFlite would seem to be back)
    await x.addInitScript(() => { globalThis.WebSocket = class extends EventTarget { readyState = 3; constructor() { super(); setTimeout(() => { for (const n of ['error', 'close'] as const) { const e = new Event(n); this.dispatchEvent(e); (this as unknown as Record<string, ((e: Event) => void) | undefined>)[`on${n}`]?.(e); } }); } send() {} close() {} } as unknown as typeof WebSocket; }); return x;
  } } as unknown as Browser;
  maya = await device(browser, at); p = maya.page; await join(maya, await s.invite(), 'Maya'); p.setDefaultTimeout(8000);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
const open = async (to: string) => { await p.goto(HOME + to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); }, inPlace = (to: string) => p.evaluate((x) => hands.router.go(x), to);
const gives = (x: object | null) => { world.status = x; };
/** Takes this device's connection away, or gives it back. (What's answered by this file would go on answering.) */
const cut = async (gone: boolean) => { world.up = !gone; await maya.context.setOffline(gone); };
/** What /status opens with, as it's seen and as it's read out. */
const answer = async (t: string) => { await p.locator('.i-li, .i-verdict').filter({ hasText: t }).first().waitFor(); await p.locator('[aria-live]').filter({ hasText: t }).waitFor({ state: 'attached' }); };

test('an ordinary visit asks the status page nothing', { timeout: 60_000 }, async () => {
  for (const to of ['/', '/people', '/library', '/mail', '/settings']) { await open(to); await p.locator('h1, h2').first().waitFor(); } await p.waitForTimeout(1500); assert.equal(asked, 0);
});
test('/status says what the status page says: all well, something wrong, and planned work', { timeout: 90_000 }, async () => {
  gives(says()); await open('/status'); await answer('Everything’s working'); await p.getByText('Looked at just now.').waitFor(); assert.equal(await p.getByText('What isn’t right').count(), 0); assert.equal(await p.getByRole('link', { name: 'The last ninety days' }).getAttribute('href'), `${STATUS}/`); assert.deepEqual(await look(p, 'status-fine', out), []);
  gives(broken()); await open('/status'); await answer('Mail isn’t working'); assert.equal(await p.locator('.i-card').filter({ hasText: 'Mail isn’t working' }).count(), 0, 'once is enough'); await p.getByText(/^Since /).waitFor(); await p.getByText('Not InFlite’s, but it needs it').waitFor(); await p.getByText('Moving to faster machines').waitFor(); assert.equal(await p.getByText('Your day, notes and files').count(), 0, 'what’s fine isn’t listed');
  assert.equal(await p.getByRole('link', { name: 'Every update' }).getAttribute('href'), `${STATUS}/i/inc_1`); assert.deepEqual(await look(p, 'status-some', out, { long: true }), []);
});
test('the shell’s line is right when InFlite isn’t answering, and counts what’s waiting', { timeout: 90_000 }, async () => {
  gives(says({ open: 'down', signin: 'down' }, { state: 'down', say: 'InFlite isn’t working' })); await open('/'); world.up = false; await p.evaluate(() => hands.data.call('me.get').catch(() => {})); await p.waitForFunction(() => !hands.data.online.value);
  await p.getByText('InFlite isn’t answering. What’s here still works, and what you change will be sent.').waitFor(); await p.getByText('InFlite isn’t answering, and this hasn’t been opened on this device before.', { exact: false }).waitFor();
  // (the day's own words, and the line's, each change as they hear: neither goes on blaming the device)
  await p.waitForFunction(() => !document.body.innerText.includes('You’re offline')); assert.deepEqual(await look(p, 'not-answering', out), []);
  await p.evaluate(() => { hands.data.items.make({ type: 'task', title: 'Water the tomatoes', data: {} }); }); await p.getByText('and 1 change will be sent when it’s back.').waitFor();
});
test('and what’s waiting goes when it’s back', { timeout: 60_000 }, async () => {
  world.up = true; await p.evaluate(() => hands.data.call('me.get').catch(() => {})); await p.getByText('InFlite isn’t answering', { exact: false }).waitFor({ state: 'detached' }); await p.waitForFunction(() => hands.data.waiting.value === 0);
});
test('/status says so with InFlite not answering, says so when nothing is, and hears by itself that InFlite’s back', { timeout: 90_000 }, async () => {
  gives(says()); await open('/status'); await answer('Everything’s working'); const again = () => p.evaluate(() => { dispatchEvent(new Event('online')); });
  // (InFlite answered the last thing it was asked, which was before either went)
  world.up = false; gives(null); await again(); await answer('Nothing can be reached from here'); assert.equal(await p.getByText('but InFlite is', { exact: false }).count(), 0);
  gives(says({ open: 'down' }, { state: 'down', say: 'InFlite isn’t working' })); await p.getByRole('button', { name: 'Try again' }).click(); await answer('InFlite isn’t working'); await p.getByText('Looked at just now. What’s on this device still works.').waitFor(); assert.deepEqual(await look(p, 'status-down', out), []);
  // (nothing else on this page asks InFlite for anything, so it's this page that finds it's back)
  assert.equal(await p.evaluate(() => hands.data.online.value), false); world.up = true; await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForFunction(() => hands.data.online.value);
});
test('with no connection it’s the device that’s offline, on the shell’s line and on /status', { timeout: 90_000 }, async () => {
  gives(says()); await open('/status'); await answer('Everything’s working'); const before = asked; await cut(true); await p.getByText('So this can’t be looked at. What’s on this device still works.').waitFor(); assert.equal(asked, before, 'nothing’s asked with no connection'); assert.deepEqual(await look(p, 'status-offline', out), []);
  world.slow = 1500; await cut(false); await p.getByLabel('Looking at how InFlite is').waitFor(); assert.equal(await p.getByText('We can’t tell just now').count(), 0, 'not known yet isn’t can’t be known'); await answer('Everything’s working'); world.slow = 0;
  await cut(true); await inPlace('/'); await p.getByText('You’re offline.', { exact: false }).first().waitFor(); assert.equal(await p.getByText('InFlite isn’t answering', { exact: false }).count(), 0); await inPlace('/status'); await answer('You’re offline'); await cut(false);
  gives(null); await open('/status'); await answer('We can’t tell just now'); assert.deepEqual(await look(p, 'status-unknown', out), []); gives(says()); await p.getByRole('button', { name: 'Try again' }).click(); await answer('Everything’s working');
});
test('what fails says that InFlite knows, only when that part’s the one that’s down', { timeout: 90_000 }, async () => {
  // (one that's been opened here before, with nothing in it, says so over what it had; one that hasn't has only that to say)
  const kept = () => p.getByText('Nothing’s kept here yet'); await open('/library'); await kept().waitFor(); await p.waitForTimeout(300);
  world.fail = '/v2/library'; gives(says({ mail: 'down' }, { state: 'some', say: 'Mail isn’t working' })); const n = asked; await open('/library'); await p.getByText('InFlite is busy.', { exact: false }).waitFor(); assert.equal(await kept().count(), 1); assert.deepEqual(await look(p, 'failed-over-none', out), []);
  await open('/library?kind=trip'); await p.getByText('Your Library couldn’t be opened').waitFor(); await p.getByText('InFlite is busy.', { exact: false }).waitFor(); await p.waitForTimeout(500); assert.ok(asked > n); assert.equal(await p.getByText('InFlite knows about this.', { exact: false }).count(), 0, 'Mail being down isn’t why');
  gives(says({ day: 'down' }, { state: 'some', say: 'Your day isn’t working' })); await open('/library'); await p.getByText('InFlite knows about this.', { exact: false }).first().waitFor(); assert.equal(await kept().count(), 1); await open('/library?kind=trip'); await p.getByText('InFlite knows about this.', { exact: false }).first().waitFor(); assert.deepEqual(await look(p, 'failed-known', out), []);
  await p.getByRole('link', { name: 'See what’s happening' }).first().click(); await answer('Your day isn’t working'); assert.equal(new URL(p.url()).pathname, '/status'); world.fail = '';
  assert.deepEqual(maya.errors, []);
});
