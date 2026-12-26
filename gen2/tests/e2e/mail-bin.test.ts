// The Bin's mail on the real thing: Workers, their own database and storage, asked from a page.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, join, mailed, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const until = async (what: string, f: () => Promise<boolean>) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`never happened: ${what}`); };

test('mail in the Bin is put back where it was, removed one at a time, and emptied', { timeout: 90_000 }, async () => {
  maya = await device(b, s); const { account } = await join(maya, await s.invite(), 'Maya'); await mailed(s, 'acc_owner', [account]); const address = await maya.page.evaluate(async () => (await hands.data.call('mail.claim', { body: { name: 'maya' } })).address);
  for (const n of ['One', 'Two', 'Three', 'Four']) assert.deepEqual(await s.deliver('ada@post.example', address, `From: Ada <ada@post.example>\nTo: ${address}\nSubject: ${n}\nMessage-ID: <${n}@post.example>\nDate: ${new Date().toUTCString()}\nContent-Type: text/plain; charset=utf-8\n\nThis is ${n}.`), {});
  const box = (box: 'inbox' | 'archive' | 'bin') => maya.page.evaluate(async (box) => { const l = await hands.data.call('mail.list', { query: { box } }); return { count: l.count, all: l.threads.map((t) => ({ id: t.id, subject: t.subject, was: t.was, binned: t.binned })) }; }, box);
  const change = (id: string, to: 'archive' | 'bin' | 'back') => maya.page.evaluate(async ([id, box]) => (await hands.data.call('mail.change', { params: { id }, body: { box } })).box, [id, to] as const);
  const ids = Object.fromEntries((await box('inbox')).all.map((t) => [t.subject, t.id])); assert.equal(await change(ids.One!, 'archive'), 'archive'); for (const n of ['One', 'Two', 'Three', 'Four']) assert.equal(await change(ids[n]!, 'bin'), 'bin');
  const l = await box('bin'); assert.equal(l.count, 4); assert.deepEqual(l.all.map((t) => [t.subject, t.was]), [['Four', 'inbox'], ['Three', 'inbox'], ['Two', 'inbox'], ['One', 'archive']]); assert.ok(l.all.every((t) => t.binned)); assert.equal(await change(ids.One!, 'back'), 'archive'); assert.deepEqual((await box('archive')).all.map((t) => t.subject), ['One']);
  // (and at the address Mail's own Bin had, which leads to the one there is: to the archive it came from, not the inbox)
  assert.equal(await change(ids.One!, 'bin'), 'bin'); const p = maya.page, one = p.locator('#main .i-li', { has: p.getByRole('button', { name: 'One', exact: true }) }); await p.evaluate(() => hands.router.go('/mail/box/bin')); await p.waitForURL((u) => u.pathname === '/bin' && u.search === '?kind=mail'); await one.hover(); await p.getByRole('button', { name: 'Put back: One', exact: true }).click(); await p.getByText('“One” is back in Archive.').waitFor(); await one.waitFor({ state: 'detached' });
  await until('it’s in the archive again', async () => (await box('archive')).all.some((t) => t.subject === 'One')); assert.deepEqual((await box('inbox')).all, []);
  await maya.page.evaluate((id) => hands.data.call('mail.erase', { params: { id } }), ids.Two!); assert.deepEqual((await box('bin')).all.map((t) => t.subject), ['Four', 'Three']); assert.equal(await maya.page.evaluate((id) => hands.data.call('mail.erase', { params: { id } }).then(() => 'ok', (e: { code?: string }) => e.code), ids.One!), 'cannot');
  const db = await s.db('mail'), at = (n: string) => db.prepare('SELECT binned FROM threads WHERE id = ?').bind(ids[n]!).first<number>('binned'), three = await at('Three'); assert.ok(three! < (await at('Four'))!);
  const r = await maya.page.evaluate((until) => hands.data.call('mail.empty', { body: { box: 'bin', until } }), new Date(three!).toISOString()); assert.deepEqual(r, { count: 1, more: false, missing: [] }); assert.deepEqual((await box('bin')).all.map((t) => t.subject), ['Four']);
  await until('their messages have gone', async () => await db.prepare('SELECT count(*) AS n FROM messages').first<number>('n') === 2 && await db.prepare('SELECT count(*) AS n FROM threads').first<number>('n') === 2);
  // (stopped halfway, as if the Worker had gone: the timer finishes it)
  await db.prepare("UPDATE threads SET binned = 0 WHERE box = 'bin'").run(); assert.equal((await box('bin')).all.length, 0); await until('the timer finishes it', async () => { await s.tick('mail'); return await db.prepare('SELECT count(*) AS n FROM messages').first<number>('n') === 1; });
  assert.deepEqual(maya.errors.filter((e) => !/409|cannot/.test(e)), []);
});
