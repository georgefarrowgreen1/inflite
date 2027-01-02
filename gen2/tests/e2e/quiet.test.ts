// The web page under the iPhone app's own isn't read out, a sheet or a window open over it included, and is as it was once it's seen. Nothing here needs InFlite running.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { quiet } from './quiet.ts';

let b: Browser, p: Page; before(async () => { b = await launch(); p = await b.newPage(); }, { timeout: 60_000 }); after(() => b?.close());
const PAGE = '<body><main><h1>The page</h1><input id="f"></main><div id="own" aria-hidden="true">Never read</div><dialog><p>The sheet</p><button>Choose</button></dialog></body>';
/** What can't be read: each has it on itself or on something round it. */
const unread = (...all: string[]) => p.evaluate((its) => its.map((x) => !!document.querySelector(x)!.closest('[aria-hidden="true"]')), all);
/** And each on itself, as one on a window that's open is taken no notice of. */
const itself = (...all: string[]) => p.evaluate((its) => its.map((x) => document.querySelector(x)!.getAttribute('aria-hidden') === 'true'), all);

test('a window that opens over it isn’t read out, nor what comes in it later', async () => {
  await p.setContent(PAGE); await p.evaluate(quiet(true)); assert.deepEqual(await unread('h1', '#own'), [true, true]);
  await p.evaluate(() => { document.querySelector('dialog')!.showModal(); }); assert.deepEqual(await itself('dialog p', 'dialog button'), [true, true]);
  await p.evaluate(() => { const x = document.createElement('p'); x.id = 'late'; x.textContent = 'Late'; document.querySelector('dialog')!.appendChild(x); const d = document.createElement('dialog'); d.id = 'next'; d.innerHTML = '<i>Another</i>'; document.querySelector('main')!.appendChild(d); d.showModal(); });
  assert.deepEqual(await itself('#late', '#next i'), [true, true]);
});
test('a key still goes to where it’s typed, and what’s locked can’t be reached', async () => {
  await p.setContent(PAGE); await p.evaluate(quiet(true)); await p.locator('#f').focus(); await p.keyboard.type('hello'); assert.equal(await p.locator('#f').inputValue(), 'hello');
  await p.evaluate(quiet(true, true)); assert.equal(await p.evaluate(() => document.documentElement.inert), true);
});
test('seen again, it’s as it was, and what comes after is left alone', async () => {
  await p.setContent(PAGE); await p.evaluate(quiet(true)); await p.evaluate(() => { document.querySelector('dialog')!.showModal(); }); await p.evaluate(quiet(false));
  assert.deepEqual(await unread('h1', 'dialog p', '#own'), [false, false, true]); assert.equal(await p.locator('[data-unread]').count(), 0);
  await p.evaluate(() => { document.body.appendChild(Object.assign(document.createElement('p'), { id: 'after' })); }); await p.waitForTimeout(50); assert.deepEqual(await unread('#after'), [false]);
});
