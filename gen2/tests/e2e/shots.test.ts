// The photographer notices what it's there to notice: a page made wrong on purpose, and the same page made right.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readdirSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs';
let b: Browser; const out = mkdtempSync(join(tmpdir(), 'shots-')); before(async () => { b = await launch(); }); after(async () => { await b.close(); rmSync(out, { recursive: true, force: true }); });
const page = (body: string, css = '') => `<!DOCTYPE html><html lang="en-GB"><title>A page</title><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#fff;color:#111}button{min-width:44px;min-height:44px}${css}</style><main><h1>Fences</h1>${body}</main></html>`;
test('what’s wrong is named, with the size it’s wrong at', { timeout: 40_000 }, async () => {
  const p = await b.newPage(); await p.setContent(page('<button class="tiny">Save</button><button></button><div class="far">Too far</div>', '.tiny{min-height:20px;height:20px}.far{width:360px}')); const wrong = await look(p, 'bad', out), has = (x: RegExp) => assert.ok(wrong.some((w) => x.test(w)), `${x} isn’t in:\n${wrong.join('\n')}`);
  has(/^phone: under 44px: “Save” \d+×20$/); has(/^320px: sticks out sideways: the page, by 40px$/); has(/^wide light: button-name/); assert.ok(!wrong.some((w) => /^(phone|middle|wide): sticks out/.test(w))); assert.equal(readdirSync(out).length, 6);
});
test('nothing is said of a page with nothing wrong', { timeout: 40_000 }, async () => { const p = await b.newPage(); await p.setContent(page('<button>Save</button><p>Six panels, and <a href="#x">a link in a sentence</a>.</p>')); assert.deepEqual(await look(p, 'good', out), []); });
