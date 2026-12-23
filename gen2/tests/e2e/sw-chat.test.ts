// A chat's notices in a real browser: the built service worker, with what it reads them with, two people who chat, and every Worker as it's deployed. Only the service that carries
// notices is pretend: the browser gives them to the worker itself, as that would. (Invented people, both of them.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page, Worker } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './sw-chat-hands.ts';

let s: Stack, b: Browser, maya: Device, tom: Device, bare: Page, send: (m: object) => Promise<unknown>, worker: Worker, id: string;
const wrong: string[] = [], ready = (p: Page) => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in' && talks.standing.value === 'ready' && !!talks.chats.value, undefined, { timeout: 30_000 });
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/sw-chat-hands.ts' }), launch()]); const chat = await s.db('chat'); for (const k of ['home', 'told']) await chat.prepare("INSERT INTO facts (k, v) VALUES (?1, 'here') ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(k).run();
  maya = await device(b, s); tom = await device(b, s); await maya.context.grantPermissions(['notifications']); await join(maya, await s.invite(), 'Maya'); const link = await maya.page.evaluate(async () => (await hands.data.call('invite.make', { body: { role: 'member', friend: true } })).url); await join(tom, link, 'Tom');
  await Promise.all([ready(maya.page), ready(tom.page)]); await maya.page.evaluate(() => talks.caughtUp()); await maya.page.waitForFunction(() => talks.chats.value!.length === 1); id = await maya.page.evaluate(() => talks.chats.value![0]!.id);
  // (a page of InFlite's address with nothing of InFlite in it: whatever's shown, nothing that's open helped)
  await maya.page.evaluate(async () => { await navigator.serviceWorker.ready; }); worker = maya.context.serviceWorkers()[0]!; bare = await maya.context.newPage(); await bare.goto(`${s.url}/icon-192.png`);
  const cdp = await maya.context.newCDPSession(bare), reg = new Promise<string>((ok) => { cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { const r = e.registrations.find((x) => !x.isDeleted); if (r) ok(r.registrationId); }); }); cdp.on('ServiceWorker.workerErrorReported', (e) => wrong.push(e.errorMessage.errorMessage)); await cdp.send('ServiceWorker.enable'); const registrationId = await reg;
  send = (m) => cdp.send('ServiceWorker.deliverPushMessage', { origin: s.url, registrationId, data: JSON.stringify(m) });
  // (asking a browser for its notifications while one's on its way can lose it, so the worker says when each is there)
  await worker.evaluate(() => { const w = globalThis as unknown as There, show = w.registration.showNotification.bind(w.registration); w.there = []; w.registration.showNotification = async (title, o) => { await show(title, o); w.there.push(`${title}: ${o?.body}`); }; });
}, { timeout: 150_000 });
after(async () => { await b?.close(); await s?.stop(); });
interface There { there: string[]; registration: ServiceWorkerRegistration }
/** What's shown for one that's sent, whichever tag it has. */
let n = 0; const shows = async (m: object) => { await send(m); n++; for (let i = 0; i < 160; i++) { const all = await worker.evaluate(() => (globalThis as unknown as There).there); if (all.length >= n) return all[n - 1]; await new Promise((ok) => { setTimeout(ok, 50); }); } throw new Error('it never came'); };
const up = () => worker.evaluate(async () => (await (globalThis as unknown as There).registration.getNotifications()).map((x) => x.tag).sort()), note = (more: object = {}) => ({ title: 'Tom', body: 'Sent you a message', url: `/people/chat/${id}`, tag: id, chat: id, ...more });
const until = async (what: string, is: () => Promise<boolean>) => { for (let i = 0; !await is(); i++) { assert.ok(i < 150, what); await new Promise((ok) => { setTimeout(ok, 100); }); } };
let said = 0; const says = async (t: string) => { await tom.page.evaluate(([id, t]) => talks.say(id!, { t: t! }), [id, t]); said++; const at = await s.db('chat'); await until('it’s been said', async () => (await at.prepare('SELECT count(*) AS n FROM said WHERE note IS NULL').first<{ n: number }>())!.n >= said); };
const choose = (v: 'words' | 'names' | 'none') => maya.page.evaluate((v) => hands.data.kept.set('chat.show', v), v);

test('with nothing of InFlite open, what was said is opened and shown; or only who by, or neither', { timeout: 90_000 }, async () => {
  await choose('words'); await maya.page.goto(`${s.url}/icon-180.png`); await says('Eight at the bridge?'); assert.equal(await shows(note()), 'Tom: Eight at the bridge?');
  await maya.page.goto(s.url); await ready(maya.page); await choose('names'); assert.equal(await shows(note()), 'Tom: Sent you a message'); await choose('none'); assert.equal(await shows(note()), 'InFlite: You have a new message');
  // (the words are in the notice, and nowhere else that the worker keeps anything)
  assert.equal(await bare.evaluate(async () => { for (const c of await caches.keys()) for (const r of await (await caches.open(c)).keys()) if (new URL(r.url).pathname.startsWith('/v2/')) return r.url; return ''; }), ''); assert.deepEqual(wrong, []);
});
test('with InFlite out of reach it’s shown as it was sent', { timeout: 60_000 }, async () => {
  await choose('words'); await worker.evaluate(() => { const w = globalThis as unknown as { fetch: typeof fetch; was?: typeof fetch }; w.was = w.fetch; w.fetch = (_, o) => new Promise((_ok, no) => { o?.signal?.addEventListener('abort', () => { no(new Error('late')); }); }); });
  const at = Date.now(); assert.equal(await shows(note()), 'Tom: Sent you a message'); assert.ok(Date.now() - at >= 2900, 'it’s given three seconds'); await worker.evaluate(() => { const w = globalThis as unknown as { fetch: typeof fetch; was: typeof fetch }; w.fetch = w.was; });
});
test('once the chat’s been read, its notices go, and one about a message that didn’t go stays; signed out, nothing said to her is left', { timeout: 90_000 }, async () => {
  await says('Bring lights'); assert.equal(await shows(note()), 'Tom: Bring lights'); await shows(note({ chat: undefined, tag: 'msg_1', body: 'Reacted to your message', url: `/people/chat/${id}?at=msg_1` })); await shows({ title: 'A message didn’t go', body: 'Open it to send it again', url: `/people/chat/${id}`, tag: `later ${id}` }); await shows({ title: 'Ada', body: 'Reacted to your message', url: '/people/chat/cht_other?at=msg_2', tag: 'msg_2' });
  assert.deepEqual(await up(), [id, `later ${id}`, 'msg_1', 'msg_2'].sort()); await maya.page.evaluate(() => talks.caughtUp()); await maya.page.waitForFunction((id) => talks.chats.value!.find((c) => c.id === id)!.unread > 0, id);
  await maya.page.evaluate((id) => talks.read(id, talks.chats.value!.find((c) => c.id === id)!.at), id); await until('they go', async () => (await up()).length === 2); assert.deepEqual(await up(), [`later ${id}`, 'msg_2'].sort());
  // (looked at, though there was nothing more to read)
  await shows(note()); await maya.page.bringToFront(); await maya.page.evaluate((id) => { talks.here(id, true); }, id); await until('it goes', async () => (await up()).length === 2); await maya.page.evaluate(() => hands.session.signOut()); await until('nothing’s left', async () => (await up()).join() === `later ${id}`);
  // (one that was on its way as she signed out has no name in it, and goes when InFlite's next opened)
  assert.equal(await shows(note()), 'InFlite: You have a new message'); await maya.page.goto(s.url); await until('that goes too', async () => (await up()).join() === `later ${id}`); assert.deepEqual(wrong, []);
});
