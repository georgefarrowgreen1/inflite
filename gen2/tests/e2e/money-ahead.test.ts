// What 2.3 keeps of money, met by this release in a real browser, as it is while the two go out one after the other or when 2.3 is
// gone back from: it's shown, opened, shared, taken away and put back, and nothing this one doesn't know of it is lost. What 2.3
// writes is the recording in tools/test/cases, which core's own test tries whole (services/core/test/shapes.test.ts).
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';

let s: Stack, b: Browser, c: Scene, p: Page; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'money-ahead-')), ids: Record<string, string> = {}, wrote: Record<string, object> = {};
const kept = JSON.parse(readFileSync(new URL('../../tools/test/cases/money-by-2.3.json', import.meta.url), 'utf8')) as { tables: { items: { title: string; data: string; all_day: string | null }[] } };
const row = async (title: string) => (await (await s.db('core')).prepare('SELECT space, deleted, data FROM items WHERE id = ?').bind(ids[title]!).first<{ space: string; deleted: number | null; data: string }>())!;
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(8000);
  // (made as any account is, and then written over as 2.3 wrote it: this release never writes these itself)
  for (const title of ['Acme Rockets', 'Old Mill', 'Blue Kettle', 'Paid into the ISA']) {
    const was = kept.tables.items.find((i) => i.title === title)!, data = was.data.replaceAll('acc_ada', c.maya.account); ids[title] = (await c.maya.make({ type: 'money', title, data: { kind: 'account', amount: 0, currency: 'GBP' } })).id; wrote[title] = JSON.parse(data) as object;
    await (await s.db('core')).prepare('UPDATE items SET data = ?, all_day = ? WHERE id = ?').bind(data, was.all_day, ids[title]!).run();
  }
  await p.reload(); await p.waitForFunction(() => typeof hands !== 'undefined');
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const open = async (path: string) => { await p.evaluate((to) => hands.router.go(to), path); await still(p); }, main = () => p.getByRole('main'), sheet = () => p.getByRole('dialog');
const undo = () => p.getByRole('button', { name: 'Undo', exact: true }).last().click(), more = async (title: string, pick: string) => { await p.locator('#pane').getByRole('button', { name: `More for ${title}`, exact: true }).click(); await p.getByRole('menuitem', { name: pick, exact: true }).click(); };
async function until(title: string, good: (r: Awaited<ReturnType<typeof row>>) => boolean) { let r = await row(title); for (const end = Date.now() + 8000; Date.now() < end && !good(r);) { await new Promise((ok) => setTimeout(ok, 60)); r = await row(title); } assert.ok(good(r), `“${title}” stayed as ${JSON.stringify(r)}`); assert.deepEqual(JSON.parse(r.data), wrote[title], `“${title}” is as it was written`); }

test('it’s all in Money, and nothing’s said to be worth nothing', { timeout: 60_000 }, async () => {
  await open('/money/held'); await main().getByText('Following, sold and put in an ISA').waitFor(); for (const t of Object.keys(ids)) await main().getByText(t, { exact: true }).first().waitFor();
  const line = main().locator('.i-li').filter({ hasText: 'Acme Rockets' }).first(); await line.getByText('No price').waitFor(); assert.equal(await line.getByText('£0').count(), 0); assert.deepEqual(await look(p, 'money-ahead', out), []);
});
test('one that’s followed is opened, shared, taken away and put back, and is still as it was written', { timeout: 60_000 }, async () => {
  await main().getByRole('link', { name: /Blue Kettle/ }).first().click(); await p.locator('#pane').getByRole('heading', { name: 'Blue Kettle' }).waitFor(); assert.deepEqual(await look(p, 'money-ahead-one', out), []); const mine = (await row('Blue Kettle')).space;
  await more('Blue Kettle', 'Who can see it'); await sheet().getByLabel('Kept in', { exact: true }).selectOption(c.ids.home); await sheet().getByRole('button', { name: 'Share it', exact: true }).click(); await sheet().waitFor({ state: 'detached' }); await until('Blue Kettle', (r) => r.space === c.ids.home);
  const tom = (await c.tom.ok('items.get', `/v2/items/${ids['Blue Kettle']!}`)).item; assert.equal((tom.data as { alerts?: unknown }).alerts, undefined, 'her price alert is hers alone'); await undo(); await until('Blue Kettle', (r) => r.space === mine);
  await more('Blue Kettle', 'Remove'); await until('Blue Kettle', (r) => r.deleted !== null); await undo(); await until('Blue Kettle', (r) => r.deleted === null);
});
test('nothing went wrong on her page, and all of it is as it was written', async () => { assert.deepEqual(c.maya.device.errors, []); for (const t of Object.keys(ids)) await until(t, () => true); });
