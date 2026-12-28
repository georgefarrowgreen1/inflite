// That things have some weight, in a real browser: a list closes up and makes room, what's thrown goes on and can be caught, nothing flashes grey on its way,
// and nobody waits for any of it. The sums are in packages/ui/test/fluid.test.ts.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, CDPSession, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, p: Page, ids: string[] = [], cdp: CDPSession;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); maya = await device(b, s); p = maya.page; await join(maya, await s.invite(), 'Maya');
  ids = await p.evaluate(async () => { const ids: string[] = []; for (let i = 0; i < 9; i++) { const c = hands.data.items.make({ type: 'document', title: `Note ${i}`, data: { kind: 'note', body: `<p>What’s in note ${i}</p>` } }); await c.saved; ids.push(c.id); } return ids; });
  await p.setViewportSize(PHONE.viewport); cdp = await p.context().newCDPSession(p); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const library = async () => { await p.goto(`${s.url}/library`); await p.waitForFunction(() => globalThis.hands && !!hands.router.way.move); await p.getByText('Note 5').first().waitFor(); await p.waitForTimeout(500); };
/** What's gliding, one frame after `go`, and where the row called `name` is then and once it's all over. */
const glides = (id: string, name: string, what: 'remove' | 'add') => p.evaluate(async ({ id, name, what }) => {
  const row = () => [...document.querySelectorAll('.i-ls > *')].find((x) => x.textContent?.includes(name)), top = () => Math.round(row()!.getBoundingClientRect().top), was = top();
  if (what === 'remove') hands.data.items.remove(id); else hands.data.items.make({ type: 'document', title: 'Just now', data: { kind: 'note', body: '<p>New</p>' } });
  let first = was, on: Animation[] = []; for (let i = 0; i < 60 && !on.length; i++) { await new Promise((r) => requestAnimationFrame(r)); on = document.getAnimations().filter((a) => a.id === 'i-glide'); first = top(); }
  const n = on.length, all = row()!.parentElement!, late = all.children.length; await Promise.all(on.map((a) => a.finished.catch(() => {}))); return { n, was, first, last: top(), late, left: document.getAnimations().filter((a) => a.id === 'i-glide').length };
}, { id, name, what });

test('a list closes up over what’s left it, and makes room for what’s come', { timeout: 60_000 }, async () => {
  await library(); const gone = await glides(ids[8]!, 'Note 5', 'remove'); assert.ok(gone.n > 1, 'the list and what’s in it'); assert.ok(gone.last < gone.was, 'it’s further up'); assert.ok(gone.first > gone.last && gone.first <= gone.was, `it goes there: ${JSON.stringify(gone)}`); assert.equal(gone.left, 0);
  const came = await glides('', 'Note 5', 'add'); assert.ok(came.n > 1 && came.last > came.was && came.first < came.last && came.first >= came.was, JSON.stringify(came));
});
test('none of it for someone who’s asked for less motion, and what’s drawn is the same', { timeout: 60_000 }, async () => {
  await p.emulateMedia({ reducedMotion: 'reduce' }); try { await library(); const gone = await glides(ids[7]!, 'Note 5', 'remove'); assert.equal(gone.n, 0); await p.getByText('Note 7').waitFor({ state: 'detached' }); } finally { await p.emulateMedia({ reducedMotion: 'no-preference' }); }
});
test('a sheet that’s thrown goes, one that’s only moved comes back, and it can be caught on its way', { timeout: 60_000 }, async () => {
  await p.goto(s.url + '/'); await p.waitForFunction(() => globalThis.hands && !!hands.router.way.move); await p.waitForTimeout(600); const d = p.locator('dialog[open]'), top = () => d.evaluate((e) => Math.round(e.getBoundingClientRect().top)), touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 100, y }] });
  await p.getByRole('button', { name: /^Add/ }).first().click(); await d.waitFor(); await p.waitForTimeout(500); const at = await top();
  await touch('touchStart', at + 30); for (const y of [20, 50, 80]) { await touch('touchMove', at + 30 + y); await p.waitForTimeout(40); } await p.waitForTimeout(150); await touch('touchEnd');
  // (held where it is a moment into its way back)
  await p.waitForTimeout(40); const mid = await top(); assert.ok(mid > at && mid < at + 80, `on its way back: ${mid} of ${at}`); await touch('touchStart', mid + 30); const held = await top(); await p.waitForTimeout(200); assert.equal(await top(), held, 'it stays where it was caught'); await p.waitForTimeout(100); await touch('touchEnd'); await p.waitForTimeout(500); assert.equal(await top(), at);
  await touch('touchStart', at + 30); await touch('touchMove', at + 50); await touch('touchMove', at + 75); await touch('touchEnd'); await d.waitFor({ state: 'detached' }); await p.waitForFunction(() => !document.querySelector('.i-gone'));
});
test('nothing flashes grey: what’s waited for is only drawn as waiting once it’s been a while, and then in the shape of what’s coming', { timeout: 60_000 }, async () => {
  await library(); const seen = await p.evaluate(async () => {
    const box = document.createElement('div'); box.className = 'i-stack'; box.innerHTML = '<div class="i-skel"></div><div class="i-skel"></div>'; document.querySelector('#main')!.append(box as never); const faint = () => Number(getComputedStyle(box).opacity); const soon = faint(); await new Promise((r) => setTimeout(r, 90)); const still = faint(); await new Promise((r) => setTimeout(r, 500)); const late = faint(), tall = box.getBoundingClientRect().height; box.remove(); return { soon, still, late, tall }; });
  assert.deepEqual(seen, { soon: 0, still: 0, late: 1, tall: 124 });
});
test('what’s pressed is on its way before the finger’s up', { timeout: 60_000 }, async () => {
  await library(); const asked: string[] = []; p.on('request', (r) => { asked.push(new URL(r.url()).pathname); }); await p.evaluate(() => { const a = document.createElement('a'); a.href = '/bin'; a.id = 'to'; a.textContent = 'Bin'; document.querySelector('#main')!.prepend(a as never); });
  const r = (await p.locator('#to').boundingBox())!; await p.mouse.move(r.x + 4, r.y + 4); const n = asked.length; await p.mouse.down(); for (let i = 0; i < 40 && !asked.slice(n).some((x) => x.startsWith('/assets/')); i++) await p.waitForTimeout(50); assert.ok(asked.slice(n).some((x) => x.startsWith('/assets/')), asked.slice(n).join(', ')); assert.ok(p.url().endsWith('/library')); await p.mouse.up(); await p.waitForURL('**/bin');
});
test('the places at the foot make room as someone reads down, from wherever they are, and a page isn’t laid out again on the way', { timeout: 60_000 }, async () => {
  await library(); await p.evaluate(() => { const x = document.createElement('div'); x.style.height = '3000px'; document.querySelector('#main')!.append(x as never); }); await cdp.send('Performance.enable');
  const laid = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount')!.value, went = (by: number[]) => p.evaluate(async (by) => {
    const dock = document.querySelector<HTMLElement>('.i-dock')!, mid = (e: Element) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }, first = dock.firstElementChild!.firstElementChild!, last = dock.lastElementChild!.firstElementChild!, all: number[] = [], frame = () => new Promise((r) => requestAnimationFrame(r));
    all.push(mid(last) - mid(first)); for (const y of by) { scrollBy({ top: y, behavior: 'instant' }); for (let i = 0; i < 4; i++) { await frame(); all.push(mid(last) - mid(first)); } } const soon = dock.offsetWidth; while (dock.getAnimations({ subtree: true }).some((a) => a.id === 'i-dock')) { await frame(); all.push(mid(last) - mid(first)); }
    return { all: all.map(Math.round), soon, small: dock.hasAttribute('data-small'), most: Math.max(...all.slice(1).map((x, i) => Math.abs(x - all[i]!))) };
  }, by);
  const n = await laid(), down = await went([90]); assert.ok(down.small); assert.equal(down.soon, 264, 'it’s that size at once'); assert.equal(down.all.at(-1), 192); assert.ok(down.all[0]! > 250, String(down.all)); assert.ok(new Set(down.all).size > 5, `seen to go there: ${down.all}`); assert.ok(await laid() - n < 6, `${await laid() - n} layouts`);
  const up = await went([-40]); assert.ok(!up.small); assert.equal(up.all.at(-1), down.all[0]);
  // (turned back on its way, it goes from where it is)
  const both = await went([90, -40]); assert.ok(!both.small); assert.equal(both.all.at(-1), down.all[0]); assert.ok(both.most < 60, `no more than a step at a time: ${both.all}`);
  await p.emulateMedia({ reducedMotion: 'reduce' }); const calm = await went([90]); assert.ok(!calm.small); await p.emulateMedia({ reducedMotion: null });
});
