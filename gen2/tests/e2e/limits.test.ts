// A step of a browser test that would wait for ever says which it was, and what the page was doing (tools/limits.mjs).
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright';
process.env.STEP_LIMIT = '1500'; const { launch } = await import('../../tools/browser.mjs'); let b: Browser, p: Page; const told: string[] = [], log = console.log;
before(async () => { b = await launch(); p = await (await b.newContext()).newPage(); await p.goto('data:text/html,<h1>Here</h1>'); console.log = (...x) => { told.push(x.join(' ')); }; }); after(async () => { console.log = log; await b?.close(); });

test('what a page is asked may take longer, so long as the page answers, and it’s said that it did', { timeout: 30_000 }, async () => {
  assert.equal(await p.evaluate(() => new Promise((ok) => setTimeout(ok, 3500, 'done'))), 'done'); assert.match(told.join('\n'), /page\.evaluate\(.* isn’t back after 2 s, and the page answers/);
});
test('a page that’s stopped answering fails the step that was waiting for it, by name', { timeout: 30_000 }, async () => {
  await p.evaluate(() => { setTimeout(() => { for (;;); }, 50); }); await new Promise((r) => setTimeout(r, 300));
  await assert.rejects(p.evaluate(() => document.title), /page\.evaluate\(\(\) => document\.title\) on data:.* isn’t back after \d+ s, and the page doesn’t answer/); await assert.rejects(p.emulateMedia({ colorScheme: 'dark' }), /page\.emulateMedia\(\{"colorScheme":"dark"\}\)/); assert.match(told.join('\n'), /Pages’ processes: .*\d+ R \d+%/);
});
test('one that goes somewhere while it’s being asked says where, and that it was opened again', { timeout: 30_000 }, async () => {
  const c = await b.newContext(), q = await c.newPage(); await c.route('http://here.example/**', (r) => r.request().url().endsWith('.js') ? r.abort() : r.fulfill({ contentType: 'text/html', body: '<h1>Weather</h1><script src="/part.js"></script>' })); await q.goto('http://here.example/weather');
  await assert.rejects(q.evaluate(() => new Promise(() => { setTimeout(() => { location.reload(); }, 50); })), /context was destroyed.* It went to http:\/\/here\.example\/weather \d+ ms ago, then http:\/\/here\.example\/weather \d+ ms ago\. Now: \{"type":"reload".*"says":"Weather".*What didn’t come: .*\/part\.js \(net::ERR_FAILED\)/s); await c.close();
});
test('and one beside it is as it was', { timeout: 30_000 }, async () => { const c = await b.newContext(), q = await c.newPage(); await c.setOffline(true); assert.equal(await q.evaluate(() => navigator.onLine), false); await c.setOffline(false); await c.close(); });
