// What a page is made of comes whole from the worker that keeps it, even while the browser tidies that worker's memory. Chrome before 161 lost files that way
// (crbug.com/587018903), and a page that had lost one opened itself again. Here it's tidied all the time, which otherwise loses some at nearly every page.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';
let s: Stack, b: Browser, c: Scene;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch({ args: ['--js-flags=--expose-gc'] })]); c = await scene(s, b, { open: ['maya'] }); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
test('a page never goes without a part of itself while the worker’s memory is tidied', { timeout: 120_000 }, async () => {
  const { page: p, context } = c.maya.device, lost: string[] = []; let handed = 0; await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  // (or most of it comes from the page's own memory, and the worker's never asked)
  const cdp = await context.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const tidies = await context.serviceWorkers()[0]!.evaluate(() => { const gc = (globalThis as { gc?: () => void }).gc; if (gc) setInterval(gc, 4); return !!gc; }); assert.ok(tidies, 'its memory can be tidied from here');
  p.on('response', (r) => { if (/\/assets\/.*\.js$/.test(r.url()) && r.fromServiceWorker()) handed++; });
  for (const to of ['/people', '/library', '/weather', '/', '/people', '/library', '/weather', '/']) {
    // (only while a page stays: leaving one lets go of what it was still asking for)
    const failed = (r: { url(): string }) => { if (/\.js$/.test(r.url())) lost.push(`${to} ${new URL(r.url()).pathname}`); }; await p.goto(to); p.on('requestfailed', failed);
    await p.waitForFunction(() => globalThis.hands && hands.data.state.value !== 'opening'); await p.waitForTimeout(700); p.off('requestfailed', failed); assert.equal(await p.evaluate(() => sessionStorage['inflite:again'] ?? null), null, `${to} opened once`);
  }
  assert.ok(handed > 100, `the worker handed over ${handed}`); assert.deepEqual(lost, []);
});
