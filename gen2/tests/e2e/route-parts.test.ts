// A route's parts (packages/ui/gallery/routes.tsx) by finger, mouse and key: its places put in order and taken out, the wind, and when to set off.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Page } from 'playwright'; import { look } from '../../tools/shots.mjs'; import { FINGER, gallery, type Gallery } from './gallery.ts';

let g: Gallery; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'route-parts-'));
before(async () => { g = await gallery(); }, { timeout: 60_000 });
after(async () => { await g?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
const names = (p: Page) => p.locator('.i-route-place .i-li-b > :first-child').allInnerTexts(), pins = (p: Page) => p.locator('.i-route-pin').allInnerTexts(), grip = (p: Page, name: string) => p.getByRole('button', { name: new RegExp(`^Move ${name}, `) }), on = (p: Page) => p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
const middle = async (p: Page, name: string): Promise<[number, number]> => { const b = (await grip(p, name).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2]; };

test('every state looks as it should at every size', { timeout: 200_000 }, async () => {
  const p = await g.open('routes/places'), wrong: string[] = [];
  for (const name of ['places', 'places-start', 'places-none', 'places-wrong', 'places-long', 'places-many', 'places-to-see', 'wind', 'wind-one', 'wind-many', 'start', 'start-plain', 'start-not-now']) { await p.goto(p.url().replace(/#.*/, `#routes/${name}`)); await p.reload(); wrong.push(...(await look(p, `routes-${name}`, out, { big: true })).map((x) => `${name}: ${x}`)); }
  assert.deepEqual(wrong, []); assert.deepEqual(g.errors, []); await p.context().close();
});
test('a place is moved by its grip with a mouse and a finger, and Escape puts it back', { timeout: 60_000 }, async () => {
  for (const how of [{}, FINGER]) {
    const p = await g.open('routes/places', how), [x, y] = await middle(p, 'Leatherhead'), [, to] = await middle(p, 'Box Hill'), cdp = 'hasTouch' in how ? await p.context().newCDPSession(p) : null, touch = (type: string, at?: [number, number]) => cdp!.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] } as never);
    if (cdp) { await touch('touchStart', [x, y]); for (let i = 1; i <= 8; i++) await touch('touchMove', [x, y + (to - 6 - y) * i / 8]); assert.equal(await p.locator('.i-route-place[data-held]').count(), 1); await touch('touchEnd'); } else { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, to - 6, { steps: 8 }); await p.mouse.up(); }
    await p.waitForTimeout(80); assert.deepEqual(await names(p), ['Richmond', 'Leatherhead', 'Box Hill', 'On the map near Dorking']); assert.deepEqual(await pins(p), ['S', '1', '2', '3']); assert.equal(await p.getByRole('menu').count(), 0, 'letting go isn’t a press');
    if (!cdp) { const [a, b] = await middle(p, 'Leatherhead'); await p.mouse.move(a, b); await p.mouse.down(); await p.mouse.move(a, b + 130, { steps: 5 }); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(80); assert.deepEqual((await names(p))[1], 'Leatherhead'); } await p.context().close();
  }
});
test('it’s all there by key: arrows on the grip, its menu, and taking one out, with the keys left somewhere that makes sense', { timeout: 60_000 }, async () => {
  const p = await g.open('routes/places'); await grip(p, 'Box Hill').focus(); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(80); assert.deepEqual(await names(p), ['Richmond', 'On the map near Dorking', 'Box Hill', 'Leatherhead']); assert.equal(await on(p), 'Move Box Hill, 3 of 4'); await p.getByText('Box Hill, now 2 of 3').waitFor({ state: 'attached' });
  await p.keyboard.press('Home'); await p.waitForTimeout(80); assert.equal((await names(p))[0], 'Box Hill'); await p.getByText('Box Hill, now the start').waitFor({ state: 'attached' }); await p.keyboard.press('Enter'); assert.deepEqual(await p.getByRole('menuitem').allInnerTexts(), ['Move down', 'Take it out']); await p.getByRole('menuitem', { name: 'Move down' }).click(); await p.waitForTimeout(80); assert.equal((await names(p))[1], 'Box Hill');
  await p.getByRole('button', { name: 'Take out Box Hill' }).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(80); assert.deepEqual(await names(p), ['Richmond', 'On the map near Dorking', 'Leatherhead']); assert.equal(await on(p), 'Take out On the map near Dorking'); await p.getByText('Box Hill is taken out').waitFor({ state: 'attached' });
  for (let i = 0; i < 3; i++) { await p.locator('[data-out] button').first().click(); await p.waitForTimeout(80); } assert.equal((await names(p)).length, 0); assert.equal(await on(p), 'Places'); assert.equal(await p.getByRole('switch', { name: 'Ride back to the start' }).isChecked(), true); await p.context().close();
  const q = await g.open('routes/places'); await q.getByRole('button', { name: 'Box Hill', exact: true }).click(); await q.getByText('Opened Box Hill').waitFor(); await q.context().close(); const r = await g.open('routes/places-to-see'); assert.equal(await r.getByRole('button', { name: /^(Move|Take)/ }).count(), 0); assert.equal(await r.getByRole('switch').isDisabled(), true); await r.context().close();
});
test('when to set off goes by quarter hours, says its time, and finds the ride’s own again', { timeout: 60_000 }, async () => {
  const p = await g.open('routes/start'), s = p.getByRole('slider', { name: 'Leave at' }), at = () => s.getAttribute('aria-valuetext'); assert.equal(await at(), '09:00'); await s.focus(); await p.keyboard.press('ArrowRight'); assert.equal(await at(), '09:15'); await p.keyboard.press('ArrowRight'); assert.equal(await at(), '09:30, the ride’s time'); assert.equal(await p.getByRole('button', { name: 'The ride’s time, 09:30' }).isDisabled(), true);
  await p.keyboard.press('PageUp'); assert.equal(await at(), '10:30'); await p.keyboard.press('Home'); assert.equal(await at(), '07:45', 'first light, to the quarter after it'); await p.keyboard.press('PageDown'); assert.equal(await at(), '07:45'); await p.keyboard.press('End'); assert.equal(await at(), '15:45'); await p.getByRole('button', { name: 'The ride’s time, 09:30' }).click(); assert.equal(await at(), '09:30, the ride’s time'); assert.equal(await p.locator('.i-route-start output').innerText(), '09:30'); await p.context().close();
});
test('the wind is a part for each change of it, said whole', { timeout: 30_000 }, async () => {
  const p = await g.open('routes/wind'); assert.equal(await p.getByRole('img', { name: /^Against you for the first 18 km/ }).count(), 1); assert.deepEqual(await p.locator('.i-route-wind > div > span').evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.is)), ['against', 'across', 'behind', 'across', 'behind']); const w = await p.locator('.i-route-wind > div > span').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().width)); assert.ok(Math.abs(w[0]! / w[1]! - 18 / 8) < .1, String(w)); await p.context().close(); assert.deepEqual(g.errors, []);
});
