// Mail for the owner, and for whoever they give it to, in a real browser against the real Workers: what someone without it
// sees, being given it, choosing an address, and having it turned off and on again.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import type { Browser, Locator, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { lookAt, still } from '../../tools/shots.mjs';
import { device, join, mailed, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, tom: Device, id = '', m: Page, t: Page; const out = process.env.SHOTS ?? mkdtempSync(at(tmpdir(), 'mail-people-'));
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); maya = await device(b, s); const { account } = await join(maya, await s.invite(), 'Maya Okafor'); await (await s.db('identity')).prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(account).run();
  await mailed(s, account); m = maya.page; await m.reload(); await m.waitForFunction(() => hands.data.me.value?.role === 'owner'); await m.evaluate(() => hands.data.call('mail.address.make', { body: { name: 'maya' } }));
  tom = await device(b, s, { extraHTTPHeaders: { 'cf-connecting-ip': '203.0.113.9' } }); ({ account: id } = await join(tom, await s.invite(), 'Tom Reyes')); t = tom.page; for (const d of [maya, tom]) d.context.setDefaultTimeout(8000);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const go = async (page: Page, to: string) => { await page.evaluate((x) => hands.router.go(x), to); await still(page); }, sheet = (page: Page) => page.getByRole('dialog'), button = (name: string, on: Page | Locator) => on.getByRole('button', { name, exact: true }), field = () => t.getByRole('textbox', { name: 'Your address' });
/** Nothing on it is wrong on a phone: axe, touch targets and what sticks out. */
const right = async (page: Page, name: string) => { const was = page.viewportSize()!; assert.deepEqual((await lookAt(page, 'phone', name, out)).wrong, [], name); const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp.detach(); await page.setViewportSize(was); await still(page); };
const mailLinks = (page: Page) => page.locator('a[href="/mail"], a[href^="/mail/"], a[href="/settings/mail"]').count(), NONE = 'The owner of this InFlite can turn it on for you.';
const send = (to: string, subject: string) => s.deliver('ada@lind.example', to, `Authentication-Results: mx.cloudflare.net; dkim=pass header.d=lind.example; dmarc=pass header.from=lind.example policy.dmarc=reject; spf=pass\nFrom: Ada Lind <ada@lind.example>\nTo: ${to}\nSubject: ${subject}\nDate: ${new Date().toUTCString()}\nMessage-ID: <${subject.replace(/\W/g, '')}@lind.example>\n\nHello.\n`);

test('without it, Mail isn’t anywhere, and an old link says who can turn it on', { timeout: 90_000 }, async () => {
  await t.setViewportSize({ width: 1366, height: 860 }); await go(t, '/library'); await t.getByRole('link', { name: 'Money' }).first().waitFor(); assert.equal(await mailLinks(t), 0, 'the menu and Library');
  for (const [to, there] of [['/settings', 'Connections'], ['/settings/look', 'Beside the places'], ['/settings/notifications', 'your account’s safety always come'], ['/settings/shortcuts', 'In a menu or a few choices'], ['/people', 'Nobody’s here yet'], ['/search', 'Sealed notes and chats'], ['/money', 'Nothing in Money yet']] as const) {
    await go(t, to); await t.getByText(there, { exact: false }).first().waitFor(); assert.equal(await mailLinks(t), 0, to); assert.equal(await t.locator('#main, #pane').getByText(/\bmail\b/i).count(), 0, `${to} says nothing of mail`);
  }
  for (const to of ['/mail', '/mail/new', '/mail/t_old', '/mail/box/archive', '/people/mail/t_old', '/settings/mail']) { await go(t, to); await t.getByText(NONE, { exact: false }).first().waitFor(); assert.equal(await t.getByText('couldn’t be opened').count(), 0, to); }
  await go(t, '/mail'); await right(t, 'without'); await go(t, '/ask'); await t.getByLabel('Ask Hive').fill('any new mail?'); await t.getByLabel('Ask Hive').press('Enter'); await t.locator('.i-ask-turn').last().getByText('You don’t have Mail here.', { exact: false }).waitFor();
  assert.equal(await t.evaluate(() => hands.data.call('mail.list', { query: {} }).then(() => '', (e: { code: string }) => e.code)), 'not_allowed', 'nor by asking for it directly');
});
test('the owner turns it on, and they choose their own address', { timeout: 120_000 }, async () => {
  await go(t, '/library'); await go(m, '/settings/mail'); const who = m.locator('#pane').locator('.i-li').filter({ hasText: 'Tom Reyes' }); await who.getByText('Off', { exact: true }).waitFor(); await right(m, 'who can'); await who.getByRole('button').click();
  await sheet(m).getByText('They choose their own address at inflite.ai', { exact: false }).waitFor(); await right(m, 'turning on'); await button('Turn it on', sheet(m)).click(); await m.getByText('Mail is on for Tom Reyes').waitFor(); await who.getByText('Hasn’t chosen yet').waitFor();
  // (it's there without opening InFlite again)
  await t.locator('a[href="/mail"]').first().waitFor(); await go(t, '/mail/new'); await button('Choose your address', t).or(t.getByRole('link', { name: 'Choose your address' })).first().click(); await t.getByRole('heading', { name: 'Choose your address' }).waitFor(); await t.getByRole('link', { name: 'Connect a mailbox' }).first().waitFor(); assert.equal(await t.getByLabel('Search mail').count(), 0, 'only choosing, until they have');
  await button('Use tom.reyes', t).waitFor(); await field().fill('ma.ya'); await t.getByText('That one’s taken. Try another.').waitFor(); await field().fill('postmaster'); await t.getByText('That one’s taken. Try another.').waitFor(); await field().fill('to'); await t.locator('.i-hint').getByText('Use at least three letters or numbers.').waitFor(); await right(t, 'choosing');
  await tom.context.setOffline(true); await t.evaluate(() => dispatchEvent(new Event('offline'))); await t.getByText('Choosing an address needs a connection.').waitFor(); assert.ok(await button('Choose this address', t).isDisabled()); await tom.context.setOffline(false); await t.evaluate(() => dispatchEvent(new Event('online'))); await t.getByText('Choosing an address needs a connection.').waitFor({ state: 'detached' });
  await button('Use tom.reyes', t).click(); await t.locator('.i-hint').getByText('tom.reyes@inflite.ai is free.').waitFor(); await field().press('Enter'); await sheet(t).getByText('tom.reyes@inflite.ai').waitFor(); await right(t, 'is this the one'); await button('Choose another', sheet(t)).click(); await sheet(t).waitFor({ state: 'detached' });
  await field().press('Enter'); await button('Yes, it’s mine', sheet(t)).click(); await t.getByText('tom.reyes@inflite.ai is yours').waitFor(); await t.getByRole('heading', { name: 'Inbox' }).waitFor(); await who.getByText('tom.reyes@inflite.ai').waitFor();
  assert.deepEqual(await send('tom.reyes@inflite.ai', 'The allotment'), {}); await t.locator('#main .i-li').filter({ hasText: 'The allotment' }).waitFor(); assert.equal(await m.evaluate(async () => (await hands.data.call('mail.list', { query: {} })).threads.length), 0, 'the owner has none of it');
});
test('turned off, it says everything first and loses nothing; on again, it’s as it was', { timeout: 90_000 }, async () => {
  await go(m, '/settings'); await go(m, `/settings/mail?person=${id}`); for (const x of ['New mail to tom.reyes@inflite.ai is refused', 'waiting to go doesn’t go', 'nothing in it is deleted']) await sheet(m).getByText(x, { exact: false }).waitFor(); await right(m, 'turning off');
  await button('Leave it on', sheet(m)).click(); await sheet(m).waitFor({ state: 'detached' }); assert.match(m.url(), /\/settings\/mail$/); await go(m, `/settings/mail?person=${id}`); await button('Turn it off', sheet(m)).click(); await m.getByText('Mail is off for Tom Reyes').waitFor(); await m.locator('#pane .i-li').filter({ hasText: 'Tom Reyes' }).getByText('Had tom.reyes@inflite.ai').waitFor();
  await t.getByText(NONE, { exact: false }).first().waitFor(); assert.equal(await mailLinks(t), 0); assert.match((await send('tom.reyes@inflite.ai', 'While it’s off')).refused ?? '', /doesn’t exist/); assert.equal(await m.evaluate(async () => (await hands.data.call('mail.list', { query: {} })).threads.length), 0, 'nor does it come to the owner');
  await go(m, `/settings/mail?person=${id}`); await sheet(m).getByText('It all comes back as it was', { exact: false }).waitFor(); await button('Turn it on', sheet(m)).click(); await m.getByText('Mail is on for Tom Reyes').waitFor(); await go(t, '/mail'); const rows = t.locator('#main .i-li'); await rows.filter({ hasText: 'The allotment' }).waitFor(); assert.equal(await rows.count(), 1); assert.deepEqual(await send('tom.reyes@inflite.ai', 'After'), {});
  assert.deepEqual([...maya.errors, ...tom.errors], []);
});
