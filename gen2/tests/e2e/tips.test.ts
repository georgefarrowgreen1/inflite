// The one thing somebody new is told about Mail and Money, in a real browser against the six real Workers: the first day they open it, until it's put
// away, and then never again on any device of theirs. (Astra's is in astra.test.ts, with what's more pressing there.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs';
import { PHONE, allowed, device, join, mailed, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';

let s: Stack, b: Browser, homes = 0; const out = process.env.SHOTS ?? mkdtempSync(at(tmpdir(), 'tips-'));
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); const o = await device(b, s), { account } = await join(o, await s.invite(), 'Olwen'); await mailed(s, account); await o.close(); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const MAIL = 'Bookings and bills in your mail go into your calendar and Money by themselves. If one’s wrong, say so on its letter.', MONEY = 'Open a bill to split it with anyone you share a space with. Money keeps count of who owes whom.';
async function someone(name: string): Promise<{ d: Device; p: Page; account: string }> { const d = await device(b, s, { ...PHONE, extraHTTPHeaders: { 'cf-connecting-ip': `192.0.2.${++homes}` } }); d.context.setDefaultTimeout(10_000); const { account } = await join(d, await s.invite(), name); await allowed(s, account); return { d, p: d.page, account }; }
const go = (p: Page, to: string) => p.evaluate((x) => hands.router.go(x), to), tip = (p: Page, words: string) => p.getByText(words, { exact: true }), tips = (p: Page) => p.evaluate(async () => (await hands.data.call('me.get')).tips ?? []);
const until = async (what: string, f: () => Promise<boolean>) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 50)); } assert.fail(what); };
/** Everything they've opened so far was opened the day before. */
const nextDay = async (account: string) => { await (await s.db('identity')).prepare("UPDATE settings SET v = replace(v, strftime('%Y-%m-%d', 'now'), '2026-01-01') WHERE k = 'tips:' || ?1").bind(account).run(); };
const bill = (p: Page, title: string, day: number) => p.evaluate(({ title, day }) => hands.data.call('items.make', { body: { type: 'money', space: 'me', title, data: { kind: 'bill', amount: -4200, currency: 'GBP', due: new Date(Date.now() + day * 864e5).toISOString().slice(0, 10) } } as never }), { title, day });

test('Mail says its one thing once there’s an address, stays until it’s put away, and that’s so on every device', { timeout: 90_000 }, async () => {
  const { d, p } = await someone('Una'); await go(p, '/mail'); await p.getByRole('textbox', { name: 'Your address' }).waitFor(); assert.equal(await tip(p, MAIL).count(), 0, 'there’s an address to choose first'); assert.deepEqual(await tips(p), ['mail', 'money', 'astra'], 'and it hasn’t been opened yet');
  await p.evaluate(() => hands.data.call('mail.claim', { body: { name: 'una.lind' } })); await p.reload(); await tip(p, MAIL).waitFor(); assert.deepEqual(await look(p, 'mail', out, { big: true }), []);
  // (a search is what they're doing now)
  await p.getByRole('searchbox', { name: 'Search mail' }).fill('boat'); await tip(p, MAIL).waitFor({ state: 'detached' }); await p.getByRole('searchbox', { name: 'Search mail' }).fill(''); await tip(p, MAIL).waitFor(); await p.reload(); await tip(p, MAIL).waitFor();
  const other = await d.tab('/mail'); await tip(other, MAIL).waitFor(); await p.getByRole('button', { name: 'OK', exact: true }).click(); await tip(p, MAIL).waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => document.activeElement?.id), 'main');
  await until('InFlite has it as put away', async () => !(await tips(p)).includes('mail')); await other.evaluate(() => hands.data.kept.set('tips.away', null)); await other.reload(); await other.getByRole('searchbox', { name: 'Search mail' }).waitFor(); await other.waitForTimeout(300); assert.equal(await tip(other, MAIL).count(), 0); assert.deepEqual(d.errors, []); await d.close();
});
test('Money’s waits for a bill, gives way to one that’s late, and has gone by the next day', { timeout: 90_000 }, async () => {
  const { d, p, account } = await someone('Vera'); await go(p, '/money'); await p.getByText('Nothing in Money yet').waitFor(); assert.equal(await tip(p, MONEY).count(), 0);
  await bill(p, 'Water', 5); await p.reload(); await tip(p, MONEY).waitFor(); assert.deepEqual(await look(p, 'money', out, { big: true }), []); await go(p, '/money/bills'); await tip(p, MONEY).waitFor({ state: 'detached' });
  await bill(p, 'Gas', -3); await go(p, '/money'); await p.reload(); await p.getByText('Gas').first().waitFor(); await p.waitForTimeout(300); assert.equal(await tip(p, MONEY).count(), 0, 'what’s late comes first');
  await nextDay(account); assert.deepEqual(await tips(p), ['mail', 'astra'], 'they’ve used it before today'); await d.close();
});
test('put away with an answer that never came, it’s told again; and nobody who was here before is told anything', { timeout: 90_000 }, async () => {
  const { d, p, account } = await someone('Wyn'); await bill(p, 'Water', 5); await go(p, '/money'); await tip(p, MONEY).waitFor(); await until('it’s been opened', async () => (await (await s.db('identity')).prepare("SELECT v FROM settings WHERE k = 'tips:' || ?1").bind(account).first<string>('v'))!.includes('"money":"20'));
  await p.route('**/v2/me', (r) => r.request().method() === 'PATCH' ? r.abort() : r.continue()); const lost = p.waitForEvent('requestfailed', (r) => r.method() === 'PATCH'); await p.getByRole('button', { name: 'OK', exact: true }).click(); await tip(p, MONEY).waitFor({ state: 'detached' }); await lost; assert.ok((await tips(p)).includes('money')); await p.unroute('**/v2/me');
  await p.reload(); await p.getByText('Water').first().waitFor(); await until('it hears of it this time', async () => !(await tips(p)).includes('money')); assert.equal(await tip(p, MONEY).count(), 0);
  await (await s.db('identity')).prepare("DELETE FROM settings WHERE k = 'tips:' || ?1").bind(account).run(); await p.evaluate(() => hands.data.call('mail.claim', { body: { name: 'wyn.lind' } })); await go(p, '/mail'); await p.reload(); await p.getByRole('searchbox', { name: 'Search mail' }).waitFor(); await p.waitForTimeout(300); assert.equal(await tip(p, MAIL).count(), 0); await d.close();
});
