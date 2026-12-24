// The orb is alive: its edge ripples, its colours wander and it breathes, quicker while Ask is busy. The gallery draws it (packages/ui/gallery/orb.tsx), so
// nothing has to be running. What it mustn't do is as much of it: take any room, move for someone who'd rather nothing did, work while nobody can see it,
// or be needed, where there's no graphics chip to draw it.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Page } from 'playwright';
import { FINGER, WIDE, gallery, type Gallery } from './gallery.ts';

let g: Gallery; before(async () => { g = await gallery(); }, { timeout: 120_000 }); after(async () => { await g?.stop(); });
const LARGE = '.i-orb[data-size="large"]', MEDIUM = '.i-orb[data-size="medium"]', DOCK = '.i-dock .i-orb', end = (p: Page) => p.context().close();
declare global { var drawn: { at: number; t: number }[] }
/** A page where it's drawn, though these machines have no graphics chip (`chip: false` has it told so), and which notes when it is, and how long it says it's been awake. */
async function open(at: string, { chip = true, ...how }: Parameters<Gallery['open']>[1] & { chip?: boolean } = {}): Promise<Page> {
  const p = await (await g.browser.newContext({ viewport: WIDE, ...how })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => g.errors.push(`${at}: ${e.message}`));
  await p.addInitScript((chip) => {
    globalThis.drawn = []; const get = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown, set = WebGLRenderingContext.prototype.uniform1f, draw = WebGLRenderingContext.prototype.drawArrays, big = new WeakSet<object>(), last = new WeakMap<object, number>();
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, o?: object) { const c = chip ? get.call(this, kind, { ...o, failIfMajorPerformanceCaveat: false }) as object | null : null; if (c && this.parentElement?.dataset.size === 'large') big.add(c); return c; } as never;
    WebGLRenderingContext.prototype.uniform1f = function (where, v) { last.set(this, v); set.call(this, where, v); }; WebGLRenderingContext.prototype.drawArrays = function (...a) { if (big.has(this)) globalThis.drawn.push({ at: performance.now(), t: last.get(this)! }); draw.apply(this, a); };
  }, chip); await p.goto(`file://${g.dir}/index.html#${at}`); await p.locator('.i-orb').first().waitFor({ state: 'attached' }); return p;
}
const awake = (p: Page, which: string) => p.locator(`${which}[data-live] canvas`).waitFor(), asleep = (p: Page, which: string) => p.waitForFunction((w) => { const e = document.querySelector<HTMLElement>(w)!; return !e.firstChild && e.dataset.live === undefined; }, which);
const picture = async (p: Page, which: string) => (await p.locator(which).screenshot()).toString('base64'), box = (p: Page, which: string) => p.locator(which).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, document.documentElement.scrollWidth, document.documentElement.scrollHeight].join(); });
/** How much of its own time goes by in a second of ours, from here on for a while. */
const pace = async (p: Page) => { await p.waitForTimeout(1500); return p.evaluate(async () => { const n = drawn.length; await new Promise((ok) => { setTimeout(ok, 1500); }); const [a, b] = [drawn[n]!, drawn.at(-1)!]; return (b.t - a.t) / (b.at - a.at) * 1000; }); };

test('it’s alive wherever it’s large, sharp, and takes no room to be', { timeout: 40_000 }, async () => {
  const p = await open('orb/sizes', { deviceScaleFactor: 3 }); for (const which of [LARGE, MEDIUM]) {
    const was = await box(p, which); await awake(p, which); await p.waitForTimeout(500); const seen = await picture(p, which); await p.waitForTimeout(1200); assert.notEqual(await picture(p, which), seen, `${which} is seen to move`); assert.equal(await box(p, which), was, 'and what’s round it stays where it is');
    assert.ok(await p.locator(`${which} canvas`).evaluate((c: HTMLCanvasElement) => c.width >= Math.floor(c.clientWidth * devicePixelRatio)), 'as many dots as the screen has');
  } assert.equal(await p.locator('.i-orb:not([data-size]) canvas').count(), 0, 'a small one in a list is still'); await end(p);
});
test('it quickens while Ask is busy, and never jumps', { timeout: 40_000 }, async () => {
  const p = await open('orb/sizes'); await awake(p, LARGE); const calm = await pace(p); await p.getByRole('button', { name: 'Ask', exact: true }).click(); const busy = await pace(p); assert.ok(busy > calm * 2, `${calm} and then ${busy}`);
  await p.getByRole('button', { name: 'Done' }).click(); const after = await pace(p); assert.ok(after < busy / 2, `${busy} and then ${after}`);
  const steps = await p.evaluate(() => drawn.slice(1).map((d, i) => d.t - drawn[i]!.t)); assert.ok(Math.min(...steps) >= 0 && Math.max(...steps) < .16, `${Math.min(...steps)} to ${Math.max(...steps)}`); await end(p);
});
test('it rests while it can’t be seen, and goes on from there', { timeout: 40_000 }, async () => {
  const p = await open('orb/sizes'); await awake(p, LARGE); const put = (y: string) => p.locator(LARGE).evaluate((e, y) => { e.style.translate = `0 ${y}`; }, y), count = () => p.evaluate(() => drawn.length);
  await put('-3000px'); await p.waitForTimeout(400); const n = await count(); await p.waitForTimeout(500); assert.equal(await count(), n, 'nothing’s drawn'); await put('0'); await p.waitForFunction((n) => drawn.length > n + 1, n); assert.ok(await p.evaluate((n) => drawn[n]!.t - drawn[n - 1]!.t < .16, n)); await end(p);
});
test('the small one in the dock wakes in Ask, and only there', { timeout: 40_000 }, async () => {
  const p = await open('ask', FINGER); await awake(p, DOCK); await p.evaluate(() => { location.hash = 'day'; }); await asleep(p, DOCK); await p.evaluate(() => { location.hash = 'ask'; }); await awake(p, DOCK); await end(p);
});
test('it’s still for someone who’d rather nothing moved, from the start or from when they say so, and busy can be told all the same', { timeout: 40_000 }, async () => {
  const p = await open('orb/sizes', { reducedMotion: 'reduce' }), look = () => p.locator(LARGE).evaluate((e) => getComputedStyle(e).opacity); await p.waitForTimeout(300); await asleep(p, LARGE); assert.equal(await look(), '1');
  await p.getByRole('button', { name: 'Ask', exact: true }).click(); await p.getByRole('button', { name: 'Done' }).waitFor(); assert.equal(await look(), '0.75'); await end(p);
  const q = await open('orb/sizes'); await awake(q, LARGE); await q.emulateMedia({ reducedMotion: 'reduce' }); await asleep(q, LARGE); await end(q);
});
test('with no graphics chip it’s as it is at rest', { timeout: 40_000 }, async () => {
  const p = await open('orb/sizes', { chip: false }); await p.waitForTimeout(300); await asleep(p, LARGE); assert.equal(await p.locator(LARGE).evaluate((e) => getComputedStyle(e, '::before').opacity), '1'); await end(p);
});
test('nothing went wrong on any of those pages', () => assert.deepEqual(g.errors, []));
