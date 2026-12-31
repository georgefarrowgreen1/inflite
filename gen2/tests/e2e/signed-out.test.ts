// What a browser has kept by itself of somebody's files, once they've signed out of InFlite in it: nothing.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { device, join } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

let s: Stack, b: Browser;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** Whether the browser has it with nothing asked of InFlite. */
const has = (p: Page, at: string) => p.evaluate((at) => fetch(at, { cache: 'only-if-cached', mode: 'same-origin' }).then((r) => r.ok, () => false), at);
/** A file of theirs, put in the Library and looked at. */
const looked = (p: Page) => p.evaluate(async () => {
  const to = async (at: string, method: string, body: string) => (await fetch(`/v2/files${at}`, { method, body, headers: { 'content-type': method === 'PUT' ? 'application/octet-stream' : 'application/json', 'idempotency-key': crypto.randomUUID() } })).json() as Promise<{ upload: string; etag: string; item: { id: string } }>;
  const { upload } = await to('', 'POST', JSON.stringify({ name: 'Letter.txt', size: 5, mime: 'text/plain' })), at = `/${encodeURIComponent(upload)}`, { etag } = await to(`${at}/parts/1`, 'PUT', 'Hello'), { item } = await to(`${at}/finish`, 'POST', JSON.stringify({ etags: [etag] }));
  const file = `/v2/files/${item.id}`; if (await (await fetch(file)).text() !== 'Hello') throw new Error('it isn’t what was put there'); return file;
});
const gone = async (p: Page, at: string) => { for (let i = 0; await has(p, at); i++) { assert.ok(i < 100, 'it’s still there'); await p.waitForTimeout(100); } };

test('a file that was opened isn’t in the browser once they’ve signed out, nor once their sign-in was ended somewhere else', { timeout: 90_000 }, async () => {
  const d = await device(b, s), p = d.page; await join(d, await s.invite(), 'Maya'); let at = await looked(p); assert.ok(await has(p, at), 'the browser keeps one by itself');
  await p.evaluate(() => hands.session.signOut(true)); await p.waitForFunction(() => hands.data.state.value === 'out'); await gone(p, at);

  await join(d, await s.invite(), 'Tom'); at = await looked(p); assert.ok(await has(p, at)); await d.context.clearCookies(); await p.evaluate(() => hands.data.call('spaces.list').catch(() => {})); await p.evaluate(() => hands.data.refresh(() => true)); await p.waitForFunction(() => hands.data.state.value === 'out'); await gone(p, at);
  await d.close();
});
test('signing out needs nothing more to arrive than has: with no part of the app to be had they’re out all the same, and asked first when something can’t be looked at', { timeout: 90_000 }, async () => {
  // (no service worker, which would have them)
  const d = await device(b, s, { serviceWorkers: 'block' }), p = d.page, stop = (r: { abort(): Promise<void> }) => r.abort(), files = (u: URL) => !u.pathname.startsWith('/v2/'), out = (anyway: boolean) => p.evaluate((x) => hands.session.signOut(x), anyway);
  await join(d, await s.invite(), 'Ben Nolan'); await d.context.route(files, stop); assert.equal(await out(true), 0); await p.waitForFunction(() => hands.data.state.value === 'out'); await d.context.unroute(files, stop);
  await p.goto('/'); await join(d, await s.invite(), 'Jo Reyes'); await p.evaluate(() => new Promise<void>((ok, no) => { const r = indexedDB.open('inflite2-astra', 1); r.onupgradeneeded = () => { r.result.createObjectStore('here'); }; r.onsuccess = () => { r.result.close(); ok(); }; r.onerror = () => no(r.error); }));
  await d.context.route(files, stop); assert.equal(await out(false) - await p.evaluate(() => hands.data.unsent()), 1, 'it may have a ride in it'); assert.equal(await p.evaluate(() => hands.data.state.value), 'in'); assert.equal(await out(true), 0); await p.waitForFunction(() => hands.data.state.value === 'out'); await d.close();
});
