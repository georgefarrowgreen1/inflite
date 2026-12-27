// The same few movements wherever the same thing happens, in a real browser: what comes over something comes up and goes back down, what opens unfolds from
// what was pressed, what's drawn is drawn from its start, and what's pressed gives. That none of it's in anyone's way is held here too.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs';
import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';
declare global { var stirs: string[] }

let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(10_000);
  await p.addInitScript(() => { globalThis.stirs = []; addEventListener('animationstart', (e) => { stirs.push(`${e.animationName} ${(e.target as Element).getAttribute('class') ?? (e.target as Element).tagName}${e.pseudoElement} ${document.documentElement.dataset.turn ?? ''}`); }, true); }); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const go = async (path: string, width = 390, height = 844) => { await p.setViewportSize({ width, height }); await p.goto(path); await still(p); await p.evaluate(() => { stirs.length = 0; }); }, moves = () => p.evaluate(() => stirs), had = async (what: RegExp) => { await p.waitForTimeout(100); const all = await moves(); assert.ok(all.some((x) => what.test(x)), `${what} in ${all.join(', ')}`); };

test('a sheet comes up as what’s behind it dims, and goes back down when it’s shut, in nobody’s way', { timeout: 60_000 }, async () => {
  await go('/'); await p.waitForTimeout(600); const add = p.getByRole('button', { name: /^Add/ }).first(); await add.click(); await p.locator('dialog[open]').waitFor(); await had(/^i-rises i-sheet /); await had(/^i-shows i-sheet::backdrop /);
  const seen = await p.evaluate(async () => { const d = document.querySelector('dialog[open]')!, words = d.querySelector('h2')!.textContent, top = Math.round(d.getBoundingClientRect().top); const shut = d.querySelector('[aria-label="Close"]') as HTMLElement; shut.click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const g = document.querySelector<HTMLElement>('.i-gone')!; return { open: !!document.querySelector('dialog'), same: g?.querySelector('h2')?.textContent === words, off: g?.inert && g.ariaHidden, near: Math.round(g.firstElementChild!.getBoundingClientRect().top) === top, under: document.elementFromPoint(195, 800)?.closest('.i-gone'), here: shut.isConnected }; });
  assert.deepEqual(seen, { open: false, same: true, off: 'true', near: true, under: null, /* (what gives the cursor back asks) */ here: false }); assert.equal(await add.evaluate((e) => e === document.activeElement), true, 'the cursor’s back where it was');
  await p.waitForFunction(() => !document.querySelector('.i-gone')); await add.click(); await p.locator('dialog[open]').waitFor(); assert.equal(await p.locator('.i-gone').count(), 0); await p.keyboard.press('Escape');
});
test('any sheet is pulled down with a thumb, but not by scrolling back up, going sideways, or a little', { timeout: 60_000 }, async () => {
  await go('/', 390, 560); await p.waitForTimeout(600); const cdp = await p.context().newCDPSession(p), d = p.locator('dialog[open]'), open = async () => { await p.getByRole('button', { name: /^Add/ }).first().click(); await d.waitFor(); await p.waitForTimeout(450); }, top = () => d.evaluate((e) => Math.round(e.getBoundingClientRect().top));
  const pull = async (x: number, y: number, dx: number, dy: number, steps = 8) => { const send = (type: string, touchPoints: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchMove', touchPoints }); await send('touchStart', [{ x, y }]); for (let i = 1; i <= steps; i++) { await send('touchMove', [{ x: x + dx * i / steps, y: y + dy * i / steps }]); await p.waitForTimeout(25); } await send('touchEnd', []); };
  await open(); const was = await top(), body = d.locator(':scope > div').first(); await body.evaluate((e) => { const long = document.createElement('div'); long.style.height = '900px'; long.id = 'long'; e.append(long as never); }); await p.waitForTimeout(100); const at = await top(), mid = () => body.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }); assert.ok(at <= was);
  await body.evaluate((e) => { e.scrollTop = 300; }); await pull(200, await mid(), 0, 150); await p.waitForTimeout(300); assert.equal(await d.count(), 1, 'scrolling back up'); assert.ok(await body.evaluate((e) => e.scrollTop) < 300, 'it did scroll'); await body.evaluate((e) => { e.scrollTop = 0; }); await p.waitForTimeout(200);
  await pull(80, at + 40, 200, 30); await p.waitForTimeout(300); assert.deepEqual([await d.count(), await top()], [1, at], 'sideways'); await pull(100, at + 40, 0, 50, 14); await p.waitForTimeout(400); assert.deepEqual([await d.count(), await top()], [1, at], 'a little');
  // (it follows the thumb, and goes on down from there)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: at + 40 }] }); for (const y of [20, 80, 140]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 100, y: at + 40 + y }] }); assert.equal(await top(), at + 140); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await d.waitFor({ state: 'detached' });
  await open(); assert.equal(await top(), was, 'the next is where it should be'); await pull(200, await mid(), 0, 200); await d.waitFor({ state: 'detached' }); await cdp.detach();
});
test('what’s pressed while it’s still coming up is what’s pressed, not what’s behind it', { timeout: 60_000 }, async () => {
  // (everything that can be pressed, at its first moment: what a finger there would find)
  const first = (over: string) => p.evaluate(async (over) => { let e: Element | null = null; for (let i = 0; i < 60 && !e; i++) { await new Promise(requestAnimationFrame); e = document.querySelector(over); } const a = e!.getAnimations()[0]!; a.pause(); a.currentTime = 1; const missed = [...e!.querySelectorAll('button, a, input')].filter((x) => { const r = x.getBoundingClientRect(), y = r.top + r.height / 2; return r.width > 9 && y > 0 && y < innerHeight && !e!.contains(document.elementFromPoint(r.left + r.width / 2, y)); }).length; a.play(); return missed; }, over);
  await go('/'); await p.waitForTimeout(600); await p.getByRole('button', { name: /^Add/ }).first().click(); assert.equal(await first('dialog[open]'), 0, 'a sheet'); await p.keyboard.press('Escape');
  await go('/library'); await p.locator('[aria-haspopup="menu"]').first().click(); assert.equal(await first('.i-pop'), 0, 'a menu'); await p.keyboard.press('Escape');
});
test('a menu unfolds from its button, a message comes up, and a tab goes to the side it’s on', { timeout: 60_000 }, async () => {
  await go('/library'); await p.locator('[aria-haspopup="menu"]').first().click(); await p.getByRole('menu').waitFor(); await had(/^i-unfolds i-pop/); await p.keyboard.press('Escape');
  await go('/fitness', 1000, 900); await p.waitForTimeout(600); const tabs = p.locator('.i-parts a'), turn = () => p.evaluate(() => { const o: string[] = []; for (const x of stirs) if (/^i-turn/.test(x)) o.push(x.split(' ')[0]!); return [...new Set(o)]; }), still = () => p.locator('.i-parts').evaluate((e) => e.getAnimations({ subtree: false }).length);
  await tabs.nth(2).click(); await p.waitForFunction(() => stirs.some((x) => x.startsWith('i-turn'))); assert.deepEqual([await turn(), await still()], [['i-turn-on'], 0], (await moves()).join(' | ')); await p.waitForTimeout(500); await p.evaluate(() => { stirs.length = 0; });
  await tabs.nth(1).click(); await p.waitForFunction(() => stirs.some((x) => x.startsWith('i-turn'))); assert.deepEqual(await turn(), ['i-turn-back']);
});
test('what’s drawn is drawn from its start, once', { timeout: 60_000 }, async () => {
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto('/weather'); await still(p); const drawn = (await moves()).filter((x) => x.startsWith('i-draws')); assert.ok(drawn.length > 0, (await moves()).join(', '));
  const n = drawn.length; await p.waitForTimeout(700); assert.equal((await moves()).filter((x) => x.startsWith('i-draws')).length, n);
});
test('what’s further down waits to be seen, and is drawn then', { timeout: 60_000 }, async () => {
  await go('/library', 390, 500); await p.waitForFunction(() => !!hands.router.way.move); await p.evaluate(() => hands.router.go('/weather')); await still(p); await p.waitForTimeout(1500); const held = () => p.evaluate(() => document.getAnimations().filter((a) => (a as CSSAnimation).animationName === 'i-draws' && a.playState === 'paused').length), n = await held(); assert.ok(n > 0);
  await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 300) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } }); await p.waitForFunction(() => !document.getAnimations().some((a) => (a as CSSAnimation).animationName === 'i-draws'));
});
test('what’s pressed gives, and none of it moves for someone who’s asked for less motion', { timeout: 60_000 }, async () => {
  await go('/library'); const place = p.locator('.i-dock a').nth(1), box = (await place.boundingBox())!; await p.mouse.move(box.x + 20, box.y + 20); await p.mouse.down(); await p.waitForTimeout(250); assert.equal(await place.evaluate((e) => getComputedStyle(e).scale), '0.97'); await p.mouse.move(195, 300); await p.mouse.up();
  await p.emulateMedia({ reducedMotion: 'reduce' }); try { await go('/'); await p.waitForTimeout(600); await p.getByRole('button', { name: /^Add/ }).first().click(); await p.locator('dialog[open]').waitFor(); assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => Number(a.effect?.getComputedTiming().duration) > 0).length), 0);
    assert.equal(await p.evaluate(async () => { (document.querySelector('dialog[open] [aria-label="Close"]') as HTMLElement).click(); await new Promise((r) => requestAnimationFrame(r)); return document.querySelectorAll('.i-gone').length; }), 0); } finally { await p.emulateMedia({ reducedMotion: 'no-preference' }); }
});
