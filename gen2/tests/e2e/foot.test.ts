// What's at the foot of an iPhone's screen, once its keyboard has gone, in a real browser. On the Home Screen iOS can go on saying the page is as short as
// it was with the keyboard up: the places are left halfway up, with nothing under them. No browser here does that, so the page is made shorter and left so.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs';
import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import { mkdirSync } from 'node:fs';

const TALL = 844, SHORT = 714; let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(10_000); });
after(async () => { await b?.close(); await s?.stop(); });

const size = (page: Page, height: number) => page.setViewportSize({ width: 390, height }), foot = (page: Page, of: string) => page.locator(of).last().evaluate((e) => Math.round(e.getBoundingClientRect().bottom)), short = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--short'));
const box = (page: Page) => page.getByLabel('Ask Hive'), away = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement).blur());
async function on(page: Page, home: boolean, path = '/ask') { if (home) await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); await size(page, TALL); await page.goto(path); await still(page); await page.waitForTimeout(900); }

test('in a browser’s own tab nothing’s moved: its bars come and go, and that’s all it is', { timeout: 40_000 }, async () => {
  await on(p, false); await box(p).focus(); await size(p, SHORT); await away(p); await p.waitForTimeout(1500); assert.equal(await short(p), ''); assert.ok(await foot(p, '.i-dock') < SHORT);
});
test('left short, everything at the foot goes down to where the screen ends, and back when it’s put right', { timeout: 60_000 }, async () => {
  await on(p, true); const was = { dock: await foot(p, '.i-dock'), box: await foot(p, '.i-ask-box form, .i-ask-box > *') }; assert.equal(await short(p), '');
  await box(p).focus(); await size(p, SHORT); await p.waitForTimeout(1200); assert.equal(await short(p), '', 'not while the keyboard’s up');
  await away(p); await p.waitForFunction(() => document.documentElement.style.getPropertyValue('--short') === '130px'); assert.deepEqual({ dock: await foot(p, '.i-dock'), box: await foot(p, '.i-ask-box form, .i-ask-box > *') }, was);
  if (process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); await p.screenshot({ path: `${process.env.SHOTS}/short.png` }); }
  // (the page opened over it covers the whole screen too, and its own foot is at the end of it)
  await p.goto('/settings/you'); await still(p); await p.waitForFunction(() => document.documentElement.style.getPropertyValue('--short') === '130px'); assert.equal(await foot(p, '.i-pane'), TALL);
  await p.goto('/ask'); await still(p); await box(p).focus(); await p.waitForFunction(() => !document.documentElement.style.getPropertyValue('--short')); await size(p, TALL); await away(p); await p.waitForTimeout(1500); assert.equal(await short(p), ''); assert.equal(await foot(p, '.i-dock'), was.dock);
});
test('the page is moved by a hair first, which has iOS look again, and then nothing else is', { timeout: 40_000 }, async () => {
  await on(p, true); await p.exposeFunction('looksAgain', () => size(p, TALL)); await box(p).focus(); await size(p, SHORT); await p.waitForTimeout(400); const at = await p.evaluate(() => { let once = false; addEventListener('scroll', () => { if (!once) { once = true; void (globalThis as unknown as { looksAgain(): void }).looksAgain(); } }); return scrollY; });
  await away(p); await p.waitForFunction((h) => innerHeight === h, TALL); await p.waitForTimeout(1500); assert.equal(await short(p), ''); assert.equal(await p.evaluate(() => scrollY), at); assert.equal(await p.evaluate(() => document.body.style.minHeight), '');
});
test('turned on its side it isn’t short, only lower', { timeout: 40_000 }, async () => {
  await on(p, true); await p.setViewportSize({ width: TALL, height: 390 }); await p.waitForTimeout(1500); assert.equal(await short(p), ''); await size(p, TALL); await p.waitForTimeout(1500); assert.equal(await short(p), '');
});
