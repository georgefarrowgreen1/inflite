// Riding in Astra with InFlite round it: opened, ridden, left, carried on with and saved, once; and what's said when it can't be. The engine's real, and so are the Workers. By itself,
// the engine has astra-engine.test.ts.
import { after, afterEach, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { AnswerOf } from '@inflite/contract'; import { bookOf } from '@inflite/astra/rules/book.js'; import { look } from '../../tools/shots.mjs';
import { astra, clear, go, heading, kept, press, ridden, rides, until, type Astra, type Maya } from './astra-hands.ts';

let a: Astra, m: Maya; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'astra-ride-')), RIDE = '/astra/ride?route=lake&dir=1';
before(async () => { a = await astra(); }, { timeout: 240_000 }); after(async () => { await a?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
// (what a page says to its console when it's been told there's no connection, or is signed out, isn't a fault)
afterEach(async () => { const wrong = m.errors.splice(0); await m.close(); assert.deepEqual(wrong, []); });
const at = () => m.page.evaluate(() => location.pathname);

test('ridden, left with Back, carried on with, and saved: in Fitness once, and in their career once', { timeout: 300_000 }, async () => {
  m = await a.maya(); const p = m.page; await go(p, '/astra'); await go(p, RIDE); await heading(p, 'Set up ride'); await press(p, 'Ride'); await ridden(p); await p.goBack(); await clear(p); assert.equal(await at(), '/astra'); const was = await kept(p), start = was['ride-in-progress'].ride.start; assert.ok(was['ride-in-progress'].ride.s.t.at(-1) >= 5, `written down to ${was['ride-in-progress'].ride.s.t}`); assert.equal((await rides(m)).length, 0);
  await go(p, '/astra/ride'); await heading(p, 'Ride paused'); await press(p, 'Resume'); await ridden(p, 3); await press(p, 'Pause'); await heading(p, 'Ride paused'); await press(p, 'Finish'); await press(p, 'Save ride'); await p.getByText('Saved to Fitness').waitFor(); await clear(p); assert.equal(await at(), '/astra');
  const [ride, ...more] = await rides(m); assert.equal(more.length, 0); assert.ok(Math.abs(Date.parse(ride!.starts) - start) <= 1000); assert.ok(ride!.id.startsWith('itm_ride-')); assert.equal(ride!.indoor, true); const now = await kept(p); assert.equal(now['ride-in-progress'], undefined);
  const body = (await until(() => m.ask<AnswerOf<'astra.kept'>>('/v2/astra/kept/career'), (x) => !!x.body)).body as Parameters<typeof bookOf>[0]; assert.equal(bookOf(body, {}).rides, 1); assert.equal(bookOf(body, {}).distance > 5, true);
  await p.getByRole('button', { name: 'Open', exact: true }).click(); assert.equal(await at(), `/fitness/activities/${ride!.id}`);
});
test('a page that’s closed asks only while it’s being recorded, and the ride’s there when it’s opened again', { timeout: 240_000 }, async () => {
  m = await a.maya(); const p = m.page, asked: string[] = []; p.on('dialog', (d) => { asked.push(d.type()); void (asked.length < 2 ? d.dismiss() : d.accept()); }); await go(p, RIDE); await heading(p, 'Set up ride'); assert.equal(await p.evaluate(() => dispatchEvent(new Event('beforeunload', { cancelable: true }))), true); await press(p, 'Ride'); await ridden(p, 7);
  await p.close({ runBeforeUnload: true }); await until(async () => asked.length, (n) => n === 1); assert.equal(p.isClosed(), false); await p.close({ runBeforeUnload: true }); await until(async () => p.isClosed(), Boolean); assert.deepEqual(asked, ['beforeunload', 'beforeunload']);
  // (Chromium won't start a picture in a page that's going, and says so: the engine's own mark, drawn again as it's paused on the way out)
  const quirk = m.errors.findIndex((e) => e.startsWith("Connecting to 'data:image/svg+xml")); if (quirk >= 0) m.errors.splice(quirk, 1);
  m.page = await m.tab('/astra/ride'); await heading(m.page, 'Ride paused'); assert.ok((await kept(m.page))['ride-in-progress'].ride.s.t.length >= 2);
});
test('a second tab says so, and goes back', { timeout: 240_000 }, async () => {
  m = await a.maya(); await go(m.page, RIDE); await heading(m.page, 'Set up ride'); const q = await m.tab('/astra'); await go(q, '/astra/ride'); await q.getByText('A ride’s open in another tab.').waitFor({ timeout: 60_000 }); assert.deepEqual(await look(q, 'astra-elsewhere', out), []); await q.getByRole('button', { name: 'Go back' }).click(); await until(() => q.evaluate(() => location.pathname), (x) => x === '/astra');
});
test('signed out in the middle: it goes on, it’s kept as theirs, and it’s in Fitness once they’re back', { timeout: 300_000 }, async () => {
  m = await a.maya(); const p = m.page; await go(p, RIDE); await heading(p, 'Set up ride'); await press(p, 'Ride'); await ridden(p); const cookies = await m.context.cookies(); await m.context.clearCookies(); await p.evaluate(() => hands.data.check()); await p.waitForFunction(() => hands.data.state.value === 'out'); assert.equal(await p.evaluate(() => hands.data.me.value), null);
  const metres = async () => (await kept(p))['ride-in-progress']?.ride.s.t.length ?? 0, was = await metres(); await until(metres, (n) => n > was); await press(p, 'Pause'); await heading(p, 'Ride paused'); await press(p, 'Finish'); await press(p, 'Save ride'); await p.getByText('Sign in to save this ride. It’s safe on this device.').waitFor(); await clear(p); assert.equal((await kept(p))['ride-in-progress'], undefined);
  await m.context.addCookies(cookies); await p.goto('/astra'); await until(() => rides(m), (x) => x.length === 1);
});
test('signing out says a paused ride would go, and takes it only when they say so', { timeout: 240_000 }, async () => {
  m = await a.maya(); const p = m.page; await go(p, '/astra'); await go(p, RIDE); await heading(p, 'Set up ride'); await press(p, 'Ride'); await ridden(p); await p.goBack(); await clear(p); assert.equal(await p.evaluate(() => hands.session.signOut()), 1); assert.ok((await kept(p))['ride-in-progress']); assert.equal(await p.evaluate(() => hands.data.state.value), 'in');
  assert.equal(await p.evaluate(() => hands.session.signOut(true)), 0); await p.waitForTimeout(500); assert.deepEqual(await kept(p), {});
});
test('signed out for good in another tab: a ride that’s open here closes, and nothing of it’s written down again', { timeout: 240_000 }, async () => {
  m = await a.maya(); const p = m.page; await go(p, RIDE); await heading(p, 'Set up ride'); await press(p, 'Ride'); await ridden(p, 2); const q = await m.tab('/settings'); assert.ok(await q.evaluate(() => hands.session.signOut()) > 0); assert.equal(await p.locator('dialog').count() > 0, true);
  assert.equal(await q.evaluate(() => hands.session.signOut(true)), 0); await clear(p); await p.waitForTimeout(1500); assert.deepEqual(await kept(p), {}); assert.equal(await p.evaluate(() => hands.data.state.value), 'out');
});
test('opened and left ten times, and nothing’s left behind', { timeout: 420_000 }, async () => {
  m = await a.maya(); const p = m.page; await go(p, '/astra'); for (let i = 0; i < 10; i++) { await go(p, RIDE); await heading(p, 'Set up ride'); await p.goBack(); await clear(p); } assert.equal(await at(), '/astra');
});
test('looking round keeps nothing', { timeout: 240_000 }, async () => {
  m = await a.maya(); const p = m.page; await go(p, '/astra'); const said = p.getByText('You were only looking round, so nothing’s been saved.');
  await go(p, `${RIDE}&look=yes`); await heading(p, 'Set up ride'); await press(p, 'Ride'); await ridden(p, 2); await p.goBack(); await said.waitFor(); await clear(p); await said.waitFor({ state: 'hidden' });
  await go(p, `${RIDE}&look=yes`); await heading(p, 'Set up ride'); await press(p, 'Ride'); await ridden(p); await press(p, 'Pause'); await heading(p, 'Ride paused'); await press(p, 'Finish'); await press(p, 'Save ride'); await said.waitFor(); await clear(p);
  const now = await kept(p); assert.deepEqual([now['ride-in-progress'], now['alpine-kit'], now.career?.body.by ?? {}], [undefined, undefined, {}]); assert.equal((await rides(m)).length, 0);
});
test('the garage: what’s changed is kept, here and in InFlite, and Done goes back', { timeout: 240_000 }, async () => {
  m = await a.maya(); const p = m.page; await go(p, '/settings'); await go(p, '/astra/garage'); await p.locator('dialog').getByRole('button', { name: 'Rider setup' }).click({ timeout: 90_000 }); await p.getByLabel('Riding position').selectOption('drops'); await until(async () => (await kept(p))['alpine-kit']?.position, (x) => x === 'drops');
  await p.goBack(); await clear(p); await p.getByText('Saved', { exact: true }).waitFor(); assert.equal(await at(), '/settings'); await until(() => m.ask<AnswerOf<'astra.kept'>>('/v2/astra/kept/garage'), (x) => (x.body as { position?: string } | null)?.position === 'drops');
});
test('getting it: how far it’s got, a way out, and what’s said when it doesn’t come', { timeout: 240_000 }, async () => {
  m = await a.maya({ serviceWorkers: 'block' }); const p = m.page; let hold = true, code = 0; const held: (() => void)[] = []; await m.context.route('**/assets/astra/astra-scene*', async (r) => { if (code) return r.fulfill({ status: code }); if (hold) await new Promise<void>((ok) => held.push(ok)); await r.continue().catch(() => {}); });
  await go(p, '/astra'); await go(p, RIDE); await p.getByText('Getting Astra ready').waitFor(); await p.getByText(/^\d\.\d( of \d\.\d)? MB$/).waitFor(); assert.deepEqual(await look(p, 'astra-getting', out), []); await p.getByRole('button', { name: 'Cancel' }).click(); await until(at, (x) => x === '/astra');
  await go(p, RIDE); await p.getByText('This is taking a while').waitFor(); assert.deepEqual(await look(p, 'astra-late', out), []); hold = false; await p.getByRole('button', { name: 'Try again' }).click(); for (const f of held.splice(0)) f(); await heading(p, 'Set up ride'); await p.goBack(); await clear(p);
  code = 404; await p.reload(); await p.waitForFunction(() => !!globalThis.hands && hands.data.state.value === 'in'); await go(p, RIDE); await p.getByText('Astra has been updated').waitFor(); assert.deepEqual(await look(p, 'astra-updated', out), []); code = 500; await p.reload(); await p.getByText('Couldn’t open Astra').waitFor(); assert.deepEqual(await look(p, 'astra-couldnt', out), []); code = 0; await p.getByRole('button', { name: 'Try again' }).click(); await heading(p, 'Set up ride');
});
