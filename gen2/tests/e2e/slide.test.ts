// What a finger takes sideways, and the places at the foot making room, in a real browser. The sums are in packages/ui/test/fluid.test.ts, and Mail's own rows in lists.test.ts.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, CDPSession, Locator, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, p: Page, cdp: CDPSession;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); maya = await device(b, s, { ...PHONE }); p = maya.page; await join(maya, await s.invite(), 'Maya');
  await p.evaluate(async () => { for (let i = 0; i < 24; i++) await hands.data.items.make({ type: 'document', title: `Note ${i}`, data: { kind: 'note', body: '<p>Some words</p>' } }).saved; const day = new Date().toISOString().slice(0, 10); await hands.data.items.make({ type: 'task', title: 'Water the plants', data: { due: day } } as never).saved; });
  cdp = await p.context().newCDPSession(p); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** For looking at, when they're asked for. */
const shot = async (p: Page, name: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const open = async (path: string) => { await p.goto(s.url + path); await p.waitForFunction(() => globalThis.hands && !!hands.router.way.move); await p.waitForTimeout(700); };
const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y! }] });
/** A finger goes `by` across something, stops there, and lets go unless `hold`. */
const take = async (on: Locator, by: number, hold = false) => { const r = (await on.boundingBox())!, x = by > 0 ? 60 : 320, y = r.y + r.height / 2; await touch('touchStart', x, y); for (let i = 1; i <= 8; i++) { await touch('touchMove', x + by * i / 8, y); await p.waitForTimeout(16); } if (hold) return; await p.waitForTimeout(140); await touch('touchEnd'); };
const row = (name: string) => p.locator('.i-ls > .i-li', { has: p.getByText(name, { exact: true }) });

test('a note goes in the Bin, and comes back; short of far enough it stays, and it isn’t opened either way', { timeout: 60_000 }, async () => {
  await open('/library'); await row('Note 20').waitFor(); await take(row('Note 20'), -60); await p.waitForTimeout(500); assert.ok(p.url().endsWith('/library')); assert.equal(await p.locator('.i-slide, [data-sliding]').count(), 0); assert.ok(await row('Note 20').isVisible());
  await take(row('Note 20'), 200); await p.waitForTimeout(500); assert.ok(await row('Note 20').isVisible(), 'there’s nothing the other way');
  await take(row('Note 20'), -200, true); assert.equal(await p.locator('.i-slide[data-on]').innerText(), 'Remove'); await shot(p, 'slide-note'); await p.waitForTimeout(140); await touch('touchEnd'); await row('Note 20').waitFor({ state: 'detached' }); assert.ok(p.url().endsWith('/library'));
  await p.locator('.i-toast').getByRole('button', { name: 'Undo' }).click(); await row('Note 20').waitFor(); assert.equal(await p.locator('.i-slide').count(), 0);
});
test('what’s to do is ticked, and not ticked', { timeout: 60_000 }, async () => {
  await open('/'); const it = p.locator('.i-today-row, .i-checks li', { has: p.getByRole('checkbox', { name: 'Water the plants' }) }).first(), tick = it.getByRole('checkbox'); await it.scrollIntoViewIfNeeded(); assert.equal(await tick.isChecked(), false);
  // (there's nothing to do to it the other way, so that takes the whole day, as anywhere else on it would)
  await take(it, -230); await p.waitForURL(/\/day\/\d{4}-\d\d-\d\d$/); await open('/'); await it.scrollIntoViewIfNeeded(); assert.equal(await tick.isChecked(), false);
  await take(it, 190, true); assert.equal(await p.locator('.i-slide').innerText(), 'Done'); await shot(p, 'slide-tick'); await p.waitForTimeout(140); await touch('touchEnd'); await p.waitForFunction(() => document.querySelector<HTMLInputElement>('input[aria-label="Water the plants"]')?.checked !== false); await p.waitForTimeout(400); assert.equal(await p.locator('.i-slide').count(), 0);
});
test('one day is taken aside for the next, and a week by its arrows; down the page is still down the page', { timeout: 60_000 }, async () => {
  await open('/'); await p.evaluate(() => { scrollTo(0, 0); }); const main = p.locator('#main > *').first(); await take(p.locator('#main h1').first(), -230); await p.waitForURL(/\/day\/\d{4}-\d\d-\d\d$/); await p.waitForTimeout(500); assert.equal(await p.evaluate(() => document.getElementById('main')!.style.cssText), ''); await main.waitFor();
  await take(p.locator('#main h1').first(), 230); await p.waitForURL(s.url + '/'); await open('/week'); const was = await p.locator('.i-week-turn h2').innerText(); await take(p.locator('.i-week-page > :not(.i-week-head)').first(), -230); await p.waitForFunction((was) => document.querySelector('.i-week-turn h2')?.textContent !== was, was); await p.waitForTimeout(400);
  await take(p.locator('.i-week-page > :not(.i-week-head)').first(), 60); await p.waitForTimeout(400); assert.notEqual(await p.locator('.i-week-turn h2').innerText(), was);
  // (back from a Monday is another week, which is asked for as soon as a finger's on its way there)
  const on = new Date(), day = (n: number) => new Date(Date.UTC(on.getUTCFullYear(), on.getUTCMonth(), on.getUTCDate() + n)).toISOString().slice(0, 10), monday = 8 - (on.getUTCDay() || 7); await open(`/day/${day(monday)}`);
  const asked = p.waitForRequest((r) => r.url().includes(`/v2/day?from=${day(monday - 7)}&`), { timeout: 5000 }); await take(p.locator('#main h1').first(), 230, true); await asked; assert.ok(p.url().endsWith(day(monday))); await p.waitForTimeout(140); await touch('touchEnd'); await p.waitForURL((u) => u.pathname === (monday === 1 ? '/' : `/day/${day(monday - 1)}`));
});
test('the light goes along to the place that’s chosen, and the places make room as a page is read', { timeout: 60_000 }, async () => {
  await open('/library'); await p.getByRole('link', { name: 'People', exact: true }).click(); const on = await p.evaluate(async () => { for (let i = 0; i < 40; i++) { const a = document.getAnimations().find((x) => x.id === 'i-glide' && (x.effect as KeyframeEffect).pseudoElement === '::before'); if (a) return (a.effect as KeyframeEffect).target!.textContent; await new Promise((r) => requestAnimationFrame(r)); } return null; }); assert.equal(on, 'People');
  await open('/library'); const dock = p.locator('.i-dock'), tall = async () => Math.round((await dock.boundingBox())!.height), all = await tall(); await p.mouse.move(180, 300); await p.mouse.wheel(0, 300); await p.waitForTimeout(600); const small = await tall(); assert.ok(small < all - 10, `${small} of ${all}`); await shot(p, 'dock-small');
  for (const a of await dock.locator('a').all()) { const r = (await a.boundingBox())!; assert.ok(r.width >= 44 && r.height >= 44); } assert.equal(await p.getByRole('link', { name: 'Today', exact: true }).count(), 1, 'it’s called what it was');
  await p.mouse.wheel(0, -60); await p.waitForTimeout(600); assert.equal(await tall(), all);
});
test('for someone who’s asked for less motion a line still does what it does, and nothing else moves', { timeout: 60_000 }, async () => {
  await p.emulateMedia({ reducedMotion: 'reduce' }); try { await open('/library'); await p.mouse.move(180, 300); await p.mouse.wheel(0, 300); await p.waitForTimeout(300); assert.equal(await p.locator('.i-dock[data-small]').count(), 0); await p.mouse.wheel(0, -400); await p.waitForTimeout(200); await take(row('Note 19'), -200); await row('Note 19').waitFor({ state: 'detached' }); } finally { await p.emulateMedia({ reducedMotion: 'no-preference' }); }
});
