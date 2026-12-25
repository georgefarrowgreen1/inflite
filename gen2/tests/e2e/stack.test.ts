// The Workers together, wired as their own configurations say: what one service does reaches the others.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join as path } from 'node:path';
import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, join, mailed, type Device } from './people.ts'; import { migrate, stack, statements, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, tom: Device;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', roads: [-.1, 51.5] }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>): Promise<T> => { for (let i = 0; i < 100; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`never happened: ${what}`); };

test('a migration is split into its statements, and is only ever applied once', async () => {
  assert.deepEqual(statements("CREATE TABLE a (b TEXT DEFAULT ';'); -- not; here\nCREATE TRIGGER t AFTER INSERT ON a BEGIN UPDATE a SET b = 1; DELETE FROM a; END;\nINSERT INTO a VALUES ('it''s; fine')"), ["CREATE TABLE a (b TEXT DEFAULT ';')", 'CREATE TRIGGER t AFTER INSERT ON a BEGIN UPDATE a SET b = 1; DELETE FROM a; END', "INSERT INTO a VALUES ('it''s; fine')"]);
  await migrate(await s.db('core'), path(import.meta.dirname, '../../services/core/migrations'));
});
test('only the front door answers, and never for what’s between the services', async () => {
  for (const [at, status] of [['/', 200], ['/library', 200], ['/no/such/place', 404], ['/sw.js', 200], ['/v2/me', 401], ['/internal/resolve', 404], ['/v2/nothing', 404]] as const) assert.equal((await fetch(s.url + at)).status, status, at);
});
test('someone invited to a space sees what’s in it, and what changes there', { timeout: 90_000 }, async () => {
  maya = await device(b, s); await join(maya, await s.invite(), 'Maya');
  const made = await maya.page.evaluate(async () => { const { space } = await hands.data.call('spaces.make', { body: { name: 'Home', kind: 'household' } }); const c = hands.data.items.make({ type: 'task', title: 'Order the oil', space: space.id, data: {} }); await c.saved; const { url } = await hands.data.confirmThen(() => hands.data.call('invite.make', { body: { space: space.id, spaceName: 'Home', spaceKind: 'household', role: 'member' } })); return { id: c.id, space: space.id, url }; });
  tom = await device(b, s); await join(tom, made.url, 'Tom'); const title = () => tom.page.evaluate((id) => hands.data.call('items.get', { params: { id } }).then((x) => x.item.title, () => null), made.id); assert.equal(await title(), 'Order the oil');
  const heard = tom.page.evaluate((space) => new Promise<string>((ok) => { hands.data.onLive((n) => { if (n.t === 'changed' && n.space === space) ok(space); }); }), made.space);
  await maya.page.evaluate(async (id) => { await hands.data.items.change(id, { title: 'Order the heating oil' }).saved; }, made.id); assert.equal(await heard, made.space); assert.equal(await title(), 'Order the heating oil');
});
test('mail arrives, is announced, and goes out again', { timeout: 90_000 }, async () => {
  await mailed(s, 'acc_owner', [await maya.page.evaluate(() => hands.data.me.value!.account)]); const address = await maya.page.evaluate(async () => (await hands.data.call('mail.claim', { body: { name: 'maya' } })).address), heard = maya.page.evaluate(() => new Promise<string>((ok) => { hands.data.onLive((n) => { if (n.t === 'changed' && n.kind === 'mail') ok('mail'); }); }));
  assert.match((await s.deliver('shop@post.example', `nobody@${address.split('@')[1]}`, `From: shop@post.example\nTo: x\nSubject: Hello\n\nHello`)).refused ?? '', /doesn’t exist/);
  assert.deepEqual(await s.deliver('ada@post.example', address, `From: Ada <ada@post.example>\nTo: ${address}\nSubject: The allotment\nMessage-ID: <one@post.example>\nDate: ${new Date().toUTCString()}\nContent-Type: text/plain; charset=utf-8\n\nAre you there on Saturday?`), {});
  assert.equal(await heard, 'mail'); const row = await until('the message is listed', () => maya.page.evaluate(async () => (await hands.data.call('mail.list', { query: {} })).threads.find((t) => t.subject === 'The allotment') ?? null)); assert.equal(row.address, 'ada@post.example');
  await maya.page.evaluate(() => hands.data.call('mail.send', { body: { to: ['ada@post.example'], subject: 'Re: The allotment', text: 'Yes, from ten.' } }));
  const out = await until('it’s sent', async () => { await s.tick('mail'); return (await s.sent()).find((m) => m.subject === 'Re: The allotment'); }); assert.match(out.text ?? '', /Yes, from ten\./);
});
test('a message is read by the quick reader, as the live site reads it', { timeout: 60_000 }, async () => {
  // (the other, which stands in for it when it can't be loaded, takes that name as it's written: utf-8''☕ tables.gif)
  const raw = readFileSync(path(import.meta.dirname, '../../services/mail/reader/mail-read/corpus/mail-parser/eml/regressions/readme-example.eml'), 'latin1'); assert.deepEqual(await s.deliver('art@post.example', 'maya@inflite.ai', raw), {});
  const row = await until('the message is listed', () => maya.page.evaluate(async () => (await hands.data.call('mail.list', { query: {} })).threads.find((t) => /^Why not both/.test(t.subject)) ?? null));
  assert.deepEqual(await maya.page.evaluate(async (id) => (await hands.data.call('mail.thread', { params: { id }, query: {} })).messages[0]!.files.map((f) => f.name), row.id), ['Book about ☕ tables.gif']);
});
test('a route is planned through its own service', { timeout: 60_000 }, async () => {
  const r = await maya.page.evaluate(() => hands.data.call('routes.plan', { body: { points: [{ lat: 51.5, lon: -0.1 }, { lat: 51.52, lon: -0.12 }] } })); assert.ok(r.distance > 2600 && r.distance < 4500, `${r.distance}`);
});
test('Chat’s asked through the front door, and until chats have moved here it says so', { timeout: 30_000 }, async () => {
  const say = await maya.page.evaluate(() => hands.data.call('chat.room').then(() => '', (e: Error) => e.message)); assert.equal(say, 'Chats haven’t moved here yet.'); assert.equal(await (await s.db('chat')).prepare("SELECT v FROM facts WHERE k = 'home'").first('v'), 'gen1');
});
test('leaving takes everything with it, from every service', { timeout: 60_000 }, async () => {
  const account = await maya.page.evaluate(() => hands.data.me.value!.account);
  // (what her page would hear if it asked who it was the moment it was told she’d been signed out)
  await maya.page.evaluate(() => { Object.assign(globalThis, { asked: new Promise<number>((ok) => { hands.data.onLive((n) => { if (n.t === 'signed-out') ok(fetch('/v2/me').then((r) => r.status)); }); }) }); });
  await maya.page.evaluate(() => hands.data.confirmThen(() => hands.data.call('me.delete', { body: { sure: 'delete my account', now: true } })));
  const left = async () => (await Promise.all([['identity', 'SELECT COUNT(*) n FROM accounts WHERE id = ?'], ['core', 'SELECT COUNT(*) n FROM items WHERE owner = ? AND deleted IS NULL'], ['mail', 'SELECT COUNT(*) n FROM messages WHERE account = ?']].map(async ([d, sql]) => (await (await s.db(d as 'core')).prepare(sql!).bind(account).first<{ n: number }>())!.n))).reduce((a, x) => a + x, 0);
  await until('it’s all gone', async () => await left() === 0 && true); await maya.page.waitForFunction(() => hands.data.state.value === 'out'); assert.equal(await maya.page.evaluate(() => (globalThis as unknown as { asked: Promise<number> }).asked), 401, 'told she’s out once she is, and not before'); assert.deepEqual([...maya.errors, ...tom.errors], []);
});
