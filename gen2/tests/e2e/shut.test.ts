// A device that hasn't connected for 30 days, in a real browser with the real Workers and the app's own service worker: it shows nothing it's kept, says so, and once it has
// connected and it's still them, it's all there and what they hadn't sent goes. The device's clock is what's moved. (Invented people.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './shut-hands.ts';

let s: Stack, b: Browser; const DAY = 864e5, SAYS = 'Connect once to open InFlite', SAFE = 'What you haven’t sent is safe.', words = ['Packing for the Lakes', 'Dinner with Nell', 'Boots and a map', 'Buy a stove', 'Ada'];
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/shut-hands.ts' }), launch()]); }, { timeout: 118_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** Ada, who's opened her day, a note and Library here, and then made something with no connection. */
async function away(o: Parameters<typeof device>[2] = {}, first?: (d: Device) => Promise<void>) {
  const d = await device(b, s, o), p = d.page; /* (from before a page is opened, as each holds on to the clock it opens with) */ await d.context.clock.setFixedTime(Date.now()); await first?.(d); await join(d, await s.invite(), 'Ada Lind');
  const note = await p.evaluate(async () => { const { items } = hands.data; await items.make({ type: 'event', title: 'Dinner with Nell', allDay: new Date().toLocaleDateString('en-CA', { timeZone: hands.data.me.value!.zone }), data: {} } as never).saved; return (await items.make({ type: 'document', title: 'Packing for the Lakes', space: 'me', data: { kind: 'note', body: '<p>Boots and a map</p>' } }).saved).id; });
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => undefined)); for (const at of [`/item/${note}`, '/library', '/']) { await p.goto(at); await inside(p); await p.getByText(at === '/' ? 'Dinner with Nell' : 'Packing for the Lakes').first().waitFor(); }
  await p.waitForFunction(() => !!navigator.serviceWorker.controller); await p.waitForTimeout(1500); await d.context.setOffline(true); await p.evaluate(() => hands.data.items.make({ type: 'task', title: 'Buy a stove', data: {} }).kept); return { d, p, note };
}
const inside = (p: Page) => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'), page = (p: Page) => p.evaluate(() => `${document.title} ${document.documentElement.outerHTML}`), later = (d: Device, days: number, from = Date.now()) => d.context.clock.setFixedTime(from + days * DAY);
async function shut(p: Page) { await p.getByRole('heading', { name: SAYS }).waitFor(); await p.getByText(SAFE).waitFor(); const all = await page(p); for (const x of words) assert.ok(!all.includes(x), `${x} is on it`); }
const sent = async (title: string) => { const r = await (await s.db('core')).prepare('SELECT COUNT(*) AS n FROM items WHERE title = ?1').bind(title).first<{ n: number }>(); return r!.n; };

test('30 days with no connection: it says so and shows nothing it’s kept, and connecting once brings it all back, with what wasn’t sent', { timeout: 100_000 }, async () => {
  const { d, note } = await away(), from = Date.now(); await d.page.close(); const p = await d.context.newPage();
  // 29 days: all of it
  await later(d, 29, from); await p.goto('/library'); await inside(p); await p.getByText('Packing for the Lakes').first().waitFor(); assert.equal(await p.getByText(SAYS).count(), 0);
  // 31: none, at any address, opened again, and with the clock put back
  await later(d, 31, from); for (const at of ['/', '/library', `/item/${note}`, '/people', '/weather', '/ask', '/settings', '/signin']) { await p.goto(at); await shut(p); }
  await later(d, 2, from); await p.goto('/library'); await shut(p); await p.getByRole('button', { name: 'Try again' }).click(); await p.getByText('InFlite can’t be reached yet.', { exact: false }).waitFor(); await shut(p); assert.equal(await sent('Buy a stove'), 0);
  assert.deepEqual(await p.evaluate(async () => [hands.data.me.value, hands.data.waiting.value, (await hands.data.items.all()).length]), [null, 0, 0]); assert.equal((await d.context.newPage().then(async (q) => { await q.goto('/about'); await q.getByRole('heading').first().waitFor(); const n = await q.getByText(SAYS).count(); await q.close(); return n; })), 0, 'what’s about InFlite itself is still there');
  // connected: it opens by itself, where they were
  await d.context.setOffline(false); await inside(p); await p.getByText('Packing for the Lakes').first().waitFor({ timeout: 20_000 }); await p.waitForFunction(() => hands.data.waiting.value === 0); assert.equal(await sent('Buy a stove'), 1); await p.goto(`/item/${note}`); await p.getByText('Boots and a map').first().waitFor();
  // and there with no connection again, from then
  await d.context.setOffline(true); await p.goto('/library'); await inside(p); await p.getByText('Packing for the Lakes').first().waitFor(); assert.deepEqual(d.errors, []); await d.close();
});
test('a page that’s left open goes the same way, in both its tabs, and what was being written is still kept', { timeout: 100_000 }, async () => {
  const were = await sent('Buy a stove'), { d, p } = await away(), q = await d.context.newPage(); await q.goto('/library'); await inside(q); await q.getByText('Packing for the Lakes').first().waitFor();
  const back = (x: Page) => x.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await later(d, 29); for (const x of [p, q]) { await back(x); await x.waitForTimeout(500); assert.equal(await x.getByText(SAYS).count(), 0); }
  await later(d, 31); for (const x of [p, q]) { await back(x); await shut(x); } await p.evaluate(() => hands.data.kept.set('draft:doc_x', 'Half a line'));
  await d.context.setOffline(false); for (const x of [p, q]) await inside(x); /* (the dinner was a month ago now, so it isn't on their day) */ await p.evaluate(() => { hands.router.go('/library'); }); await p.getByText('Packing for the Lakes').first().waitFor(); await q.getByText('Packing for the Lakes').first().waitFor(); await p.waitForFunction(() => hands.data.waiting.value === 0); assert.equal(await sent('Buy a stove'), were + 1, 'once'); assert.equal(await p.evaluate(() => hands.data.kept.get('draft:doc_x')), 'Half a line'); assert.deepEqual(d.errors, []); await d.close();
});
test('signed out meanwhile: it’s the way in that opens, with nothing of theirs left to read', { timeout: 100_000 }, async () => {
  const { d, p } = await away(); await later(d, 31); await p.goto('/'); await shut(p); await d.context.clearCookies(); await d.context.setOffline(false); await p.waitForFunction(() => hands.data.state.value === 'out'); assert.equal(await p.getByText(SAYS).count(), 0); const all = await page(p); for (const x of words) assert.ok(!all.includes(x), x);
  assert.deepEqual(await p.evaluate(async () => { const { disk } = hands.data; return [(await disk.all('items')).length, (await disk.all('answers')).length, (await disk.all('queue')).length]; }), [0, 0, 1]); await d.close();
});
/** What an iPhone app has been told, with this page's own store as what it keeps. */
interface App { asked: { do: string; path?: string; account?: string | null; finds?: unknown[]; paper?: { at: string; parts: unknown[] }; training?: unknown }[] }
declare global { var appOf: App }
const inApp = () => away({ ...PHONE }, async (d) => { await d.context.addInitScript(() => {
    if (top !== self || !/^http/.test(location.protocol)) return; const g: App = globalThis.appOf = { asked: [] }, hello = { v: 1, app: { version: '3.80.1', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 11, keeps: true, finds: true }, training: true, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 };
    Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: App['asked'][number]) => { g.asked.push(JSON.parse(JSON.stringify(m)) as App['asked'][number]); return ['hello', 'native.use', 'token.set'].includes(m.do) ? structuredClone(hello) : m.do === 'shares.take' ? { shares: [] } : m.do === 'files.take' ? { files: [] } : null; } } } } });
  }); });
test('in the iPhone app: what this page gave it is taken back, nobody’s signed out, and it’s given again', { timeout: 100_000 }, async () => {
  const { d, p } = await inApp(), asked = () => p.evaluate(() => appOf.asked); await later(d, 31); await p.goto('/library'); await shut(p); await p.waitForFunction(() => appOf.asked.some((m) => m.do === 'native.keep')); await p.waitForTimeout(1000);
  const all = await asked(), text = JSON.stringify(all); for (const x of words) assert.ok(!text.includes(x), x); for (const path of ['/', '/library', '/people', '/fitness']) assert.ok(all.some((m) => m.do === 'native.none' && m.path === path), path);
  assert.ok(all.some((m) => m.do === 'finds.keep' && m.account && !m.finds!.length)); assert.ok(all.some((m) => m.do === 'widgets.keep' && m.training === null)); assert.deepEqual(all.filter((m) => m.do === 'native.keep').map((m) => [m.paper!.at, m.paper!.parts.length]).toSorted(), [['/fitness', 0], ['/library', 0], ['/month', 0], ['/people', 0], ['/week', 0]]); assert.ok(!all.some((m) => m.do === 'out' || m.do === 'hello' && !m.account), 'nothing in it is anybody else’s'); assert.ok(!all.some((m) => m.do === 'native.paper'));
  await d.context.setOffline(false); await inside(p); await p.waitForFunction(() => appOf.asked.some((m) => m.do === 'native.paper' && JSON.stringify(m).includes('Packing for the Lakes')), undefined, { timeout: 30_000 }); await d.close();
});
for (const typing of [false, true]) test(`in the iPhone app, a page that’s stayed open${typing ? ', with something typed on it' : ''}: every page the app was given is taken back, whatever its address`, { timeout: 100_000 }, async () => {
  const { d, p, note } = await inApp(), dinner = await p.evaluate(async () => (await hands.data.items.all((i) => i.title === 'Dinner with Nell'))[0]!.id), papers = () => p.evaluate(() => { const has = new Map<string, unknown>(); for (const m of appOf.asked) if (m.do === 'native.paper') has.set(m.paper!.at, m.paper); else if (m.do === 'native.none') has.delete(m.path!); return [...has.keys()].filter((x) => !x.startsWith('/~')); });
  await d.context.setOffline(false); for (const at of ['/people', `/item/${dinner}`, `/note/${note}`, '/settings', '/settings/you', '/']) { await p.evaluate((to) => { hands.router.go(to); }, at); await p.waitForTimeout(1200); } await p.waitForTimeout(1500); const had = await papers(); assert.ok(had.some((x) => x.startsWith('/item/') || x.startsWith('/note/')) && had.includes('/settings/you'), had.join()); await d.context.setOffline(true);
  if (typing) await p.evaluate(() => { const stop = (e: Event) => { e.preventDefault(); }; addEventListener('beforeunload', stop); });
  await later(d, 31); await comeBack(p); await goes(p, 5000); await p.waitForTimeout(1500); assert.deepEqual(await papers(), []); assert.equal(await p.evaluate(() => hands.data.state.value), typing ? 'in' : 'shut'); const from = await p.evaluate(() => appOf.asked.length); await p.waitForTimeout(6500);
  const since = JSON.stringify((await p.evaluate(() => appOf.asked)).slice(from)); for (const x of words) assert.ok(!since.includes(x), x);
  await d.context.setOffline(false); await p.waitForFunction((from) => appOf.asked.slice(from).some((m) => m.do === 'native.paper' && m.paper!.at === '/'), from, { timeout: 30_000 }); assert.equal(await said(p).count(), 0); await d.close();
});

/* ---- a page that's stayed open ---- */
const until = async (is: () => Promise<boolean>, what: string, ms = 10_000) => { for (const end = Date.now() + ms; !await is();) { assert.ok(Date.now() < end, what); await new Promise((ok) => setTimeout(ok, 80)); } };
const comeBack = (x: Page) => x.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }), said = (p: Page) => p.getByRole('heading', { name: SAYS });
/** Until it says so, in this many ms. */
const goes = (p: Page, ms: number) => said(p).waitFor({ timeout: ms });
test('a tab nobody was looking at as InFlite said it’s still them has its 30 days as well', { timeout: 100_000 }, async () => {
  const { d, p } = await away(); await later(d, 31); await p.goto('/library'); await shut(p);
  const q = await d.context.newPage(); await q.addInitScript(() => { Object.assign(globalThis, { is: 'hidden' }); Object.defineProperty(document, 'visibilityState', { get: () => (globalThis as unknown as { is: string }).is }); }); await q.goto('/library'); await shut(q);
  await d.context.setOffline(false); await inside(p); await inside(q); await q.getByText('Packing for the Lakes').first().waitFor(); await q.waitForTimeout(1000); await d.context.setOffline(true);
  await later(d, 62); await q.evaluate(() => { Object.assign(globalThis, { is: 'visible' }); }); await comeBack(q); await shut(q); assert.deepEqual(d.errors, []); await d.close();
});
test('a page in view the whole time goes too: at the first thing that’s done there, and by itself soon after', { timeout: 100_000 }, async () => {
  const { d, p } = await away(), q = await d.context.newPage(); for (const x of [p, q]) { await x.goto('/library'); await inside(x); await x.getByText('Packing for the Lakes').first().waitFor(); } await p.waitForTimeout(1500); await later(d, 31);
  // (nothing tells a page that the computer it's on has been asleep)
  await p.evaluate(() => { dispatchEvent(new PointerEvent('pointerdown')); }); await goes(p, 3000); await shut(p); await goes(q, 25_000); await shut(q); await d.close();
});
test('Get in touch, left open, doesn’t say who they are any more; and what they’d been told, outside the page, is taken down', { timeout: 100_000 }, async () => {
  const { d, p } = await away({}, (d) => d.context.grantPermissions(['notifications'])); await d.context.setOffline(false); await p.evaluate(() => { hands.router.go('/contact'); }); const name = p.getByLabel('Your name'); await name.waitFor(); assert.equal(await name.inputValue(), 'Ada Lind');
  await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; await r.showNotification('Tom', { body: 'Eight at the bridge?', tag: 'cht_x', data: { url: '/people/chat/cht_x' } }); await r.showNotification('A message didn’t go', { tag: 'later cht_x' }); });
  /* (an answer still on its way would be InFlite's word as it came, by the clock that's been moved) */ await p.waitForTimeout(1500); await d.context.setOffline(true); await later(d, 31); await comeBack(p); await p.waitForFunction(() => hands.data.state.value === 'shut'); assert.equal(await name.inputValue(), ''); assert.equal(await p.getByLabel('Your email address').inputValue(), '');
  await p.evaluate(() => { hands.router.go('/library'); }); await shut(p); await until(() => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).length < 2), 'one goes'); assert.deepEqual(await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title)), ['A message didn’t go']); await d.close();
});
test('files: one opened by itself isn’t there by going Back, and those kept here are still kept once it’s open again', { timeout: 100_000 }, async () => {
  const { d, p } = await away(); await d.context.setOffline(false); await p.waitForFunction(() => hands.data.waiting.value === 0);
  const id = await p.evaluate(async () => { const f = (await (await parts.up()).putUp([new File(['Hut key 533'], 'Hut.txt', { type: 'text/plain' })], {}, true))[0]!, k = await parts.kept(); await k.keep(f as Parameters<typeof k.keep>[0]); return f.id; }), here = (x: Page) => until(() => x.evaluate(async (id) => (await parts.kept()).hereOf(id)?.state === 'here', id), 'it’s here'), bytes = (x: Page) => x.evaluate(() => new Promise<number>((ok) => { const o = indexedDB.open('inflite2-files'); o.onsuccess = () => { const r = o.result.transaction('bytes').objectStore('bytes').count(); r.onsuccess = () => { o.result.close(); ok(r.result); }; }; })); await here(p);
  const f = await d.context.newPage(); await f.goto('/library'); await inside(f); await f.goto(`/v2/files/${id}`); assert.equal((await f.evaluate(() => document.body.innerText)).trim(), 'Hut key 533'); await f.goto('/about'); const n = await bytes(p); assert.ok(n > 0);
  await d.context.setOffline(true); await later(d, 31); await f.goBack().catch(() => {}); await f.waitForTimeout(800); assert.ok(!(await f.evaluate(() => document.body.innerText).catch(() => '')).includes('Hut key')); await f.close();
  // (it's the page that's open that would have been told there were none)
  await comeBack(p); await shut(p); await d.context.setOffline(false); await inside(p); await p.waitForTimeout(2500); assert.equal(await bytes(p), n); await here(p); await d.close();
});

/* ---- what's being done ---- */
/** InFlite last said so this long ago. (What's done by the clock, a ride or a sheet for today, is as it was: so that's moved, and not the clock.) It's for a page that hasn't heard from InFlite itself. */
const heardLast = (p: Page, days: number) => p.evaluate(async (days) => { const at = Date.now() - days * 864e5; await hands.data.disk.write([{ in: 'meta', key: 'sure', put: at }, { in: 'meta', key: 'gone', put: { of: at, ms: 0, last: at } }]); }, days);
for (const [where, open] of Object.entries<(p: Page) => Promise<void>>({
  'something being added': async (p) => { await p.getByRole('button', { name: 'Add', exact: true }).first().click(); await p.getByRole('dialog').getByRole('button', { name: /^Event/ }).click(); await p.getByRole('dialog').getByRole('textbox').first().pressSequentially('Speech for the wedding'); },
  'Ask’s box': async (p) => { await p.evaluate(() => { hands.router.go('/ask'); }); await p.locator('textarea').first().pressSequentially('Speech for the wedding'); },
})) test(`${where} is covered, not lost, and is there again as it was`, { timeout: 100_000 }, async () => {
  const { d, p } = await away(), typed = () => p.evaluate(() => [...document.querySelectorAll<HTMLInputElement>('input, textarea')].some((x) => x.value === 'Speech for the wedding' && x.checkVisibility())); await d.context.setOffline(false); await p.goto('/ask'); await inside(p); await p.waitForTimeout(1000); await d.context.setOffline(true); await p.goto('/'); await inside(p);
  await open(p); const title = await p.title(); assert.ok(await typed()); await heardLast(p, 29); await comeBack(p); await p.waitForTimeout(500); assert.ok(await typed()); await heardLast(p, 31); await comeBack(p); await goes(p, 3000); const seen = async () => { assert.equal(await typed(), false); const text = await p.evaluate(() => document.body.innerText); for (const x of [...words, 'Speech']) assert.ok(!text.includes(x), x); };
  await seen(); assert.equal(await p.title(), 'Connect once'); /* (as fast as they'll go, and what's underneath isn't to hear of one) */ await Promise.all(Array.from({ length: 12 }, () => p.keyboard.press('Escape'))); await p.keyboard.press('Control+k'); await p.waitForTimeout(300); await seen(); await p.getByRole('button', { name: 'Try again' }).click(); await p.getByText('InFlite can’t be reached yet.', { exact: false }).waitFor();
  await d.context.setOffline(false); await p.waitForFunction(() => !document.querySelector('.i-asked-over'), undefined, { timeout: 25_000 }); assert.ok(await typed()); assert.equal(await p.title(), title); assert.equal(await said(p).count(), 0); assert.deepEqual(d.errors, []); await d.close();
});
test('something being typed, and they’ve been signed out meanwhile: it goes, with everything else', { timeout: 100_000 }, async () => {
  const { d, p } = await away(); await p.goto('/'); await inside(p); await p.getByRole('button', { name: 'Add', exact: true }).first().click(); await p.getByRole('dialog').getByRole('button', { name: /^Event/ }).click(); await p.getByRole('dialog').getByRole('textbox').first().pressSequentially('Speech for the wedding');
  await heardLast(p, 31); await comeBack(p); await goes(p, 3000); assert.equal(await p.evaluate(() => hands.data.state.value), 'in', 'it’s only covered'); await d.context.clearCookies(); await d.context.setOffline(false); await p.waitForFunction(() => hands.data.state.value === 'out'); await p.waitForTimeout(500); assert.equal(await said(p).count(), 0); const all = await page(p); for (const x of [...words, 'Speech']) assert.ok(!all.includes(x), x); await d.close();
});
test('a ride that’s on goes on: the page let go of and opened again, it’s taken up, can be paused and finished, and is all there to save', { timeout: 100_000 }, async () => {
  const { d, p } = await away({ geolocation: { latitude: 51, longitude: -.1, accuracy: 5 }, permissions: ['geolocation'] }); await d.context.setOffline(false); await p.evaluate(async () => { await parts.ride(); }); await p.waitForTimeout(500); await d.context.setOffline(true); let n = 0;
  await d.context.clock.resume(); const ride = async (secs: number) => { for (let i = 0; i < secs; i++) { await p.waitForTimeout(0).catch(() => {}); await new Promise((r) => setTimeout(r, 1000)); await d.context.setGeolocation({ latitude: 51 + (n += 7) / 111195, longitude: -.1, accuracy: 5 }); } }, now = (x: Page) => x.evaluate(async () => { const v = (await parts.ride()).recorder.now.value; return v && { state: v.state, secs: v.ms / 1000, metres: v.metres }; });
  await p.evaluate(async () => { await (await parts.ride()).recorder.start({ sport: 'ride' }); }); await ride(5); await heardLast(p, 31);
  const went = p.waitForEvent('crash'); void (await d.context.newCDPSession(p)).send('Page.crash').catch(() => {}); await went; await p.close(); const q = await d.context.newPage(); await q.goto('/'); await shut(q); await q.getByText('Your ride is still being recorded.').waitFor(); const a = await now(q); await ride(6); const b = await now(q); assert.equal(b?.state, 'on'); assert.ok(b.secs > a!.secs + 4 && b.metres > a!.metres + 20, JSON.stringify([a, b]));
  await q.getByRole('button', { name: 'Pause' }).click(); await q.getByText('Your ride is paused.').waitFor(); await q.getByRole('button', { name: 'Carry on' }).click(); await q.getByText('Your ride is still being recorded.').waitFor(); await q.getByRole('button', { name: 'Finish' }).click(); await q.getByText('Your ride is safe on this device.', { exact: false }).waitFor(); await shut(q);
  await d.context.setOffline(false); await inside(q); await q.getByText('Your ride isn’t saved yet', { exact: false }).waitFor(); assert.ok(await q.evaluate(async () => (await parts.ride()).recorder.done.value!.of.metres) >= b.metres); await d.close();
});
