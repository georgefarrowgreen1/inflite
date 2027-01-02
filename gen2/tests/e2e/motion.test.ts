// One screen giving way to the next, in a real browser: what moves, that nothing waits for it, and that none of it changes where anyone is, what has the
// cursor, or what can be pressed. Which way each goes is worked out in app/test/motion.test.ts.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { PHONE, WIDE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, notes: string[] = [];
/** What moved, as this page's own hand saw it; `slow` makes each take that long. */
declare global { var seen: string[], pictures: number }
const watch = () => {
  globalThis.seen = []; globalThis.pictures = 0; const animate = Element.prototype.animate; Element.prototype.animate = function (frames, how) { const a = animate.call(this, frames, how), clip = (frames as PropertyIndexedKeyframes)?.clipPath; /* (a sheet going back down isn't a page: motion-all.test.ts) */ if (clip && !this.closest('.i-gone')) seen.push(`${(how as KeyframeAnimationOptions).pseudoElement ? 'shut' : 'open'} ${String(clip)}`); return a; };
  const start = document.startViewTransition; if (start) document.startViewTransition = function (f) { pictures++; return start.call(document, f); };
  document.addEventListener('animationstart', (e) => { if (e.animationName.startsWith('i-turn')) seen.push(document.documentElement.dataset.turn + (/^(on|back)$/.test(document.documentElement.dataset.turn ?? '') && !e.animationName.endsWith(document.documentElement.dataset.turn!) ? ', but not to the side' : '')); }, true);
};
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); maya = await device(b, s); await join(maya, await s.invite(), 'Maya');
  notes = await maya.page.evaluate(async () => { const ids: string[] = []; for (let i = 0; i < 24; i++) { const c = hands.data.items.make({ type: 'document', title: `Note ${i}`, data: { kind: 'note', body: `<p>What’s in note ${i}</p>` } }); await c.saved; ids.push(c.id); } return ids; }); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** Library, on a page of its own that's had time to fetch what moves things. */
async function library(o: { size?: { width: number; height: number }; slow?: string; without?: boolean; reduced?: boolean; at?: string } = {}): Promise<Page> {
  const p = await maya.context.newPage(); await p.setViewportSize(o.size ?? PHONE.viewport); await p.emulateMedia({ reducedMotion: o.reduced ? 'reduce' : 'no-preference' }); if (o.without) await p.addInitScript(() => { delete (Document.prototype as Partial<Document>).startViewTransition; }); await p.addInitScript(watch);
  await p.goto(o.at ?? '/library?kind=note'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.locator('#main a[href^="/note/"]').nth(20).waitFor(); if (!o.without) await p.waitForFunction(() => !!hands.router.way.move);
  if (o.slow) await p.evaluate((t) => { const c = new CSSStyleSheet(); c.replaceSync(`:root:root { --move: ${t}; --quick: ${t}; }`); document.adoptedStyleSheets = [...document.adoptedStyleSheets, c]; }, o.slow); await p.evaluate(() => { seen.length = 0; }); return p;
}
const line = (p: Page, n: number) => p.locator(`#main a[href="/note/${notes[n]}"]`), where = (p: Page) => p.evaluate(() => location.pathname), focused = (p: Page, id: string) => p.waitForFunction((id) => document.activeElement?.id === id || document.activeElement?.getAttribute('href') === id, id), moved = (p: Page) => p.evaluate(() => [...seen, ...(pictures ? [`${pictures} pictures`] : [])]);
const edges = (clip: string) => [...clip.matchAll(/inset\(([^)]*?) round/g)].map((m) => m[1]!.split(' ').map((x) => Math.round(parseFloat(x))));

test('on a phone an item grows out of its line and goes back into it, with the list where it was and the cursor on what was opened', { timeout: 60_000 }, async () => {
  const p = await library(); await line(p, 6).scrollIntoViewIfNeeded(); await p.evaluate(() => { scrollBy(0, 120); }); const y = await p.evaluate(() => scrollY), box = (await line(p, 6).locator('xpath=ancestor::div[contains(@class,"i-li ") or @class="i-li"]').boundingBox())!; assert.ok(y > 100);
  await line(p, 6).click(); await focused(p, 'pane'); await p.locator('#pane').getByText('What’s in note 6').waitFor(); const [open] = await moved(p), [from, to] = edges(open!); assert.match(open!, /^open/); assert.ok(Math.abs(from![0]! - box.y) < 2 && Math.abs(from![3]! - box.x) < 2 && Math.abs(from![2]! - (844 - box.y - box.height)) < 2, `${from} from ${JSON.stringify(box)}`); assert.deepEqual(to, [0, 0, 0, 0]);
  await p.waitForTimeout(400); assert.equal(await p.locator('#pane').evaluate((e) => getComputedStyle(e).clipPath + e.getAnimations().length), 'none0', 'nothing’s left on it');
  await p.getByRole('button', { name: 'Back' }).click(); await focused(p, `/note/${notes[6]}`); await p.waitForTimeout(400); const [, shut, n] = await moved(p); assert.match(shut!, /^shut/); assert.equal(n, '1 pictures'); assert.deepEqual(edges(shut!).reverse(), [from, to], 'to where it came from');
  assert.equal(await p.evaluate(() => scrollY), y); assert.equal(await p.evaluate(() => document.getAnimations().length + document.querySelectorAll('[data-leaving], [data-turn]').length), 0); assert.equal(await where(p), '/library'); await p.close();
});
test('what’s under a page that’s going can be pressed while it goes, and so can what’s in one that’s coming', { timeout: 60_000 }, async () => {
  const p = await library({ slow: '3s' }); await line(p, 20).click(); await p.locator('#pane').getByRole('button', { name: 'Back' }).click({ timeout: 2000 }); await p.waitForFunction(() => !document.querySelector('#pane') && document.getAnimations().length > 0);
  // (it's still nearly all of the screen: a finger goes through it to what's there now)
  await line(p, 22).click({ timeout: 1500 }); await p.waitForFunction((id) => location.pathname === `/note/${id}` && document.querySelector('#pane')?.textContent.includes('What’s in note 22'), notes[22]!); await p.close();
});
test('however fast someone goes, they’re where the last press took them, with nothing left over', { timeout: 60_000 }, async () => {
  const p = await library(), at = () => p.evaluate(() => hands.router.at.value.path);
  await p.evaluate(([a, c]) => { const { go, closePane } = hands.router; go(`/note/${a}`); closePane(); go(`/note/${c}`); }, [notes[1]!, notes[2]!]); await p.waitForTimeout(500); assert.equal(await at(), await p.evaluate(() => location.pathname + location.search)); assert.equal(await p.locator('#pane').count(), (await at()).startsWith('/note') ? 1 : 0);
  await p.goto('/library?kind=note'); await p.waitForFunction(() => !!globalThis.hands?.router.way.move); await line(p, 20).click(); await p.locator('#pane').waitFor();
  // (Back, and in the same moment another place: what was held is drawn, and then that)
  await p.evaluate(async () => { const gone = new Promise((ok) => addEventListener('popstate', ok, { once: true })); hands.router.closePane(); await gone; hands.router.go('/people'); }); await p.locator('#main').getByRole('heading', { name: 'People' }).waitFor(); await focused(p, 'main'); assert.equal(await p.locator('#pane').count(), 0);
  for (const to of ['/library', '/', '/ask', '/people', '/library']) await p.evaluate((to) => hands.router.go(to), to); await p.locator('#main').getByRole('heading', { name: 'Library' }).waitFor(); await p.waitForTimeout(500); assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === 1).length + document.querySelectorAll('[data-turn]').length), 0); await p.close();
});
test('nobody waits for it: not for a screen that hasn’t come, nor for a browser that never draws', { timeout: 60_000 }, async () => {
  const p = await library(); await line(p, 20).click(); await p.locator('#pane').getByText('What’s in note 20').waitFor(); await p.waitForTimeout(300);
  await p.evaluate(() => { const no = new Promise<never>(() => {}); document.startViewTransition = () => ({ ready: no, finished: no, updateCallbackDone: no, skipTransition() {} }) as unknown as ViewTransition; }); await p.getByRole('button', { name: 'Back' }).click(); await p.locator('#pane').waitFor({ state: 'detached', timeout: 1000 }); await focused(p, `/note/${notes[20]}`);
  // (one that's opened before what it's made of is here says so at once, as it always has)
  await p.route(/\/assets\/trip-/, () => {}); const q = await maya.context.newPage(); await q.route(/\/assets\/trip-/, () => {}); await q.setViewportSize(PHONE.viewport); await q.goto('/library'); await q.waitForFunction(() => !!globalThis.hands?.router.way.move); await q.evaluate(() => hands.router.go('/trip/itm_none')); await q.locator('#pane [role=status]').waitFor({ timeout: 1000 }); await q.close(); await p.close();
});
test('nothing moves for someone who’s asked for that, in a browser that can’t, beside its list, round what’s being typed, under a sheet, or after a swipe that showed it moving', { timeout: 90_000 }, async () => {
  const there = async (p: Page, back = true) => { await line(p, 20).click(); await p.locator('#pane').getByText('What’s in note 20').waitFor(); if (back) { await p.goBack(); await p.waitForFunction(() => !document.querySelector('#pane')); } };
  for (const o of [{ reduced: true }, { without: true }, { size: WIDE.viewport }]) { const p = await library(o); await there(p); if (!o.size) { await p.evaluate(() => hands.router.go('/people')); await p.locator('#main').getByRole('heading', { name: 'People' }).waitFor(); } await p.waitForTimeout(100); assert.deepEqual(await moved(p), [], JSON.stringify(o)); await p.close(); }
  const p = await library(); await p.evaluate(() => { Object.defineProperty(PopStateEvent.prototype, 'hasUAVisualTransition', { get: () => true }); }); await there(p); assert.deepEqual((await moved(p)).map((x) => x.slice(0, 4)), ['open'], 'opened, and not shut again'); await focused(p, `/note/${notes[20]}`);
  await p.evaluate(() => hands.router.go('/search')); await p.getByRole('searchbox').waitFor(); await p.waitForTimeout(500); await p.getByRole('searchbox').focus(); await p.evaluate(() => { seen.length = 0; hands.router.go('/people'); }); await p.locator('#main').getByRole('heading', { name: 'People' }).waitFor(); assert.deepEqual(await moved(p), []);
  await p.getByRole('button', { name: 'Start something' }).click(); await p.getByRole('menuitem', { name: 'Someone new' }).click(); await p.getByRole('dialog').waitFor(); await p.evaluate(() => { hands.router.go('/library'); }); await p.locator('#main').getByRole('heading', { name: 'Library' }).waitFor(); assert.deepEqual(await moved(p), []); await p.close();
});
test('another place comes up quietly, the days go to the side they’re on, and with room for part of the list an item comes over it', { timeout: 60_000 }, async () => {
  const p = await library(); for (const [to, is] of [['/', 'place'], ['/week', 'on'], ['/month', 'on'], ['/', 'back'], ['/day/2030-01-05', 'on']] as const) { await p.evaluate(() => { seen.length = 0; }); await p.evaluate((to) => hands.router.go(to), to); await p.waitForFunction(() => seen.length > 0); assert.equal((await moved(p))[0], is, to); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.waitForTimeout(450); }
  // (what turns a week is where it was all the while, so a second press of it lands too)
  const slow = await library({ slow: '1s' }); await slow.evaluate(() => hands.router.go('/week')); const next = slow.getByRole('link', { name: 'The week after' }), left = () => next.evaluate((e) => Math.round(e.getBoundingClientRect().left)); await next.waitFor(); await slow.waitForTimeout(1200); const was = await left();
  await slow.evaluate(() => { seen.length = 0; }); await next.click(); await slow.waitForFunction(() => seen.length > 0); assert.deepEqual([await left(), (await moved(slow))[0]], [was, 'on']);
  assert.ok(await p.evaluate(() => scrollY === 0)); await p.close(); const q = await library({ size: { width: 820, height: 1180 } }); await line(q, 20).click(); await focused(q, 'pane'); await q.waitForFunction(() => seen.length > 0); assert.deepEqual([...new Set(await moved(q))], ['over']); await q.close(); assert.deepEqual(maya.errors, []);
});
