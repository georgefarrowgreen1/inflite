// The number on InFlite's icon in a real browser: the built app and service worker, chats and mail as they're deployed, and somebody reading on another device. What the browser would put on
// the icon is only written down, since a browser with no window has none. (Invented people, all of them.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page, Worker } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join, mailed, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './sw-chat-hands.ts';

let s: Stack, b: Browser, maya: Device, tom: Device, worker: Worker, id: string, address: string, push: (m: object) => Promise<unknown>; const NONE = 'nothing yet';
interface Icon { there: number | '.' | typeof NONE; navigator: { setAppBadge(n?: number): Promise<void>; clearAppBadge(): Promise<void> } }
/** Writes down what's put on the icon. A dot is '.', as it's a badge with no number. */
const writes = () => { const w = globalThis as unknown as Icon; w.there = 'nothing yet'; w.navigator.setAppBadge = async (n) => { w.there = n ?? '.'; }; w.navigator.clearAppBadge = async () => { w.there = 0; }; };
const icon = (at: Page | Worker) => (at as Page).evaluate(() => (globalThis as unknown as Icon).there), ready = (p: Page) => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in' && talks.standing.value === 'ready' && !!talks.chats.value, undefined, { timeout: 30_000 });
const until = async (what: string, is: () => Promise<boolean>, got?: () => Promise<unknown>) => { for (let i = 0; !await is(); i++) { assert.ok(i < 200, `${what}${got ? `, and it’s ${JSON.stringify(await got())}` : ''}`); await new Promise((ok) => { setTimeout(ok, 100); }); } };
const shows = (at: Page | Worker, n: Icon['there']) => until(`the icon has ${n}`, async () => await icon(at) === n, () => icon(at));
const says = (t: string) => tom.page.evaluate(async ([id, t]) => { await talks.say(id!, { t: t! }); await talks.caughtUp(); }, [id, t]);
let sent = 0; const letter = async (subject: string, more = '') => { const { refused } = await s.deliver('ada@post.example', address, `From: Ada Lind <ada@post.example>\nTo: ${address}\nSubject: ${subject}\nMessage-ID: <${++sent}@post.example>\n${more}Date: ${new Date().toUTCString()}\nContent-Type: text/plain; charset=utf-8\n\nHello`); assert.equal(refused, undefined); };
/** InFlite's shut: its page is somewhere that has nothing of it, and what comes is the worker's to count. */
const shut = () => maya.page.goto(`${s.url}/icon-180.png`), chatNote = () => ({ title: 'Tom', body: 'Sent you a message', url: `/people/chat/${id}`, tag: id, chat: id });
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/sw-chat-hands.ts' }), launch()]); const chat = await s.db('chat'); for (const k of ['home', 'told']) await chat.prepare("INSERT INTO facts (k, v) VALUES (?1, 'here') ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(k).run();
  maya = await device(b, s); tom = await device(b, s); await maya.context.grantPermissions(['notifications']); await maya.context.addInitScript(writes); await maya.context.addInitScript(() => { localStorage.setItem('inflite:installed', '1'); });
  const { account } = await join(maya, await s.invite(), 'Maya'); await mailed(s, 'acc_owner', [account]); address = await maya.page.evaluate(async () => (await hands.data.call('mail.claim', { body: { name: 'maya' } })).address);
  await join(tom, await maya.page.evaluate(async () => (await hands.data.call('invite.make', { body: { role: 'member', friend: true } })).url), 'Tom'); await Promise.all([ready(maya.page), ready(tom.page)]); await maya.page.evaluate(() => talks.caughtUp()); await maya.page.waitForFunction(() => talks.chats.value!.length === 1); id = await maya.page.evaluate(() => talks.chats.value![0]!.id);
  await maya.page.evaluate(async () => { await navigator.serviceWorker.ready; }); worker = maya.context.serviceWorkers()[0]!; await worker.evaluate(writes); const bare = await maya.context.newPage(); await bare.goto(`${s.url}/icon-192.png`);
  const cdp = await maya.context.newCDPSession(bare), reg = new Promise<string>((ok) => { cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { const r = e.registrations.find((x) => !x.isDeleted); if (r) ok(r.registrationId); }); }); await cdp.send('ServiceWorker.enable'); const registrationId = await reg; push = (m) => cdp.send('ServiceWorker.deliverPushMessage', { origin: s.url, registrationId, data: JSON.stringify(m) });
  // (a tab in front is one that's looked at, whatever it shows: this one's put behind, as every tab is once an app's shut)
  await worker.evaluate(() => { const w = globalThis as unknown as { clients: { matchAll(o: object): Promise<{ url: string }[]> } }, all = w.clients.matchAll.bind(w.clients); w.clients.matchAll = async (o) => (await all(o)).filter((c) => !c.url.endsWith('.png')); });
}, { timeout: 150_000 });
after(async () => { await b?.close(); await s?.stop(); });

test('open, it’s how many chats and letters wait, the same as People says, and goes down as they’re read', { timeout: 110_000 }, async () => {
  await maya.page.reload(); await ready(maya.page); await shows(maya.page, 0); await says('Eight at the bridge?'); await says('Or nine'); await shows(maya.page, 1); await letter('The allotment'); await letter('The gate'); await shows(maya.page, 3);
  // (news isn't somebody waiting)
  await letter('What to sow', 'List-Unsubscribe: <https://post.example/stop>\nList-Id: <news.post.example>\n'); await until('it’s all there', async () => (await maya.page.evaluate(async () => (await hands.data.call('mail.list', { query: { limit: 1 } })).unread)) === 3); assert.equal(await icon(maya.page), 3);
  await maya.page.evaluate(() => hands.router.go('/people')); await maya.page.locator('.i-title p', { hasText: '3 waiting for you' }).waitFor(); await maya.page.evaluate((id) => talks.setChat(id, { quiet: 'always' }), id); await shows(maya.page, 2); await maya.page.locator('.i-title p', { hasText: '2 waiting for you' }).waitFor(); await maya.page.evaluate((id) => talks.setChat(id, { quiet: null }), id); await shows(maya.page, 3);
});
test('shut, the worker counts what comes, and what’s been read on another device by then', { timeout: 110_000 }, async () => {
  await shut(); await push({ title: 'Rain soon', body: 'From 14:00', url: '/weather', tag: 'rain' }); await shows(worker, 3); await letter('The keys'); await push({ title: 'Ada Lind', body: 'The keys', url: '/people/mail/thr_1', tag: 'thr_1' }); await shows(worker, 4);
  const phone = await maya.context.request.fetch(`${s.url}/v2/mail/read`, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), origin: s.url }, data: { until: new Date().toISOString(), sort: 'people' } }); assert.equal(phone.status(), 200); await push(chatNote()); await shows(worker, 1);
  // (out of reach, all that's known is that something came; and then it's put right)
  await worker.evaluate(() => { const w = globalThis as unknown as { fetch: unknown; was: unknown }; w.was = w.fetch; w.fetch = async () => { throw new TypeError('no connection'); }; }); await push(chatNote()); await shows(worker, '.'); await worker.evaluate(() => { const w = globalThis as unknown as { fetch: unknown; was: unknown }; w.fetch = w.was; }); await push(chatNote()); await shows(worker, 1);
  assert.deepEqual(await worker.evaluate(async () => { const c = await caches.open('inflite2-device'); return Object.keys(await (await c.match('/icon'))!.json() as object).sort(); }), ['chats', 'mail', 'n', 'quiet', 'who', 'zone'], 'nothing of what was said, or who by, is kept');
});
test('its switch is in Settings, at every size; off, there’s none, open or shut; signed out, none either', { timeout: 110_000 }, async () => {
  const p = maya.page, box = p.getByRole('switch', { name: 'Number on the icon' }); await p.goto(`${s.url}/settings/notifications`); await ready(p); await box.waitFor(); await shows(p, 1); assert.equal(await box.getAttribute('aria-checked') ?? String(await box.isChecked()), 'true');
  if (process.env.SHOTS) { await p.setViewportSize({ width: 1280, height: 800 }); await p.screenshot({ path: `${process.env.SHOTS}/icon-wide.png` }); await p.setViewportSize(PHONE.viewport); await p.screenshot({ path: `${process.env.SHOTS}/icon-phone.png` }); }
  await p.setViewportSize({ width: 320, height: 640 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.setViewportSize({ width: 1280, height: 800 });
  await box.click(); await shows(p, 0); await p.reload(); await ready(p); await box.waitFor(); await until('it stays off', async () => (await box.getAttribute('aria-checked') ?? String(await box.isChecked())) === 'false'); await shut(); await worker.evaluate(writes); await push(chatNote()); await until('it’s shown', () => worker.evaluate(async () => (await (globalThis as unknown as { registration: ServiceWorkerRegistration }).registration.getNotifications()).length > 0)); assert.equal(await icon(worker), NONE);
  await p.goto(`${s.url}/settings/notifications`); await ready(p); await box.click(); await shows(p, 1); await p.evaluate(() => hands.session.signOut()); await shows(worker, 0); await shut(); await worker.evaluate(writes); await push(chatNote()); await new Promise((ok) => { setTimeout(ok, 500); }); assert.equal(await icon(worker), NONE); 
  // (the browser's own page for a picture, which stands for InFlite being shut, has styles that a picture's rules don't let it have)
  assert.deepEqual(maya.errors.filter((e) => !e.includes('default-src \'none\'')), []);
});
