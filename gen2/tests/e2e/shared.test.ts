// Devices and browsers that aren't only one person's: taking a passkey off with what's signed in by it, and what somebody hadn't sent from a browser another
// person uses since, files and all. In real browsers against the real Workers. SHOTS=<folder> keeps the photographs.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { PHONE, carried, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import { untilIn } from './until.ts'; import type {} from './files-hands.ts';

const out = process.env.SHOTS ?? mkdtempSync(at(tmpdir(), 'shared-')), opened: Device[] = []; let s: Stack, b: Browser;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/files-hands.ts' }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
const fresh = async (o: Parameters<typeof device>[2] = {}) => { const d = await device(b, s, o); d.context.setDefaultTimeout(10_000); opened.push(d); return d; };
const press = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).click(), sheet = (p: Page) => p.getByRole('dialog'), fine = async (p: Page, name: string) => assert.deepEqual(await look(p, name, out), []);
const list = (p: Page) => p.evaluate(async () => (await hands.data.call('access.list')).access.map((w) => ({ kind: w.kind, name: w.name, here: w.here, id: w.id, passkey: w.passkey }))), lately = (p: Page) => p.evaluate(async () => (await hands.data.call('access.list')).recent.map((r) => r.say));

test('a passkey that’s on several devices is taken off: they’re named, and go with it if that’s wanted, but for this one', { timeout: 100_000 }, async () => {
  const phone = await fresh(PHONE), p = phone.page; await join(phone, await s.invite(), 'Maya Okafor'); const names = async () => (await list(p)).filter((w) => w.kind === 'device').length, first = (await list(p)).find((w) => w.kind === 'key')!;
  // (whatever keeps their passkeys in step has it on two computers and a tablet too)
  const others: Device[] = []; for (const n of [1, 2, 3]) { const d = await fresh(); others.push(d); await carried(phone, p, d, d.page, n * 100); await d.page.evaluate(() => hands.session.signIn()); } const [work, laptop, tablet] = others as [Device, Device, Device]; assert.equal(await names(), 4);
  // it's the only way in, so it can't go, and then nobody's signed out
  await p.goto('/settings/access'); await p.getByRole('button', { name: `Made on`, exact: false }).or(p.getByRole('button', { name: new RegExp(`^${first.name}`) })).last().click(); await sheet(p).getByText('Signed in with it').waitFor(); await press(p, 'Remove it and sign out 3 devices'); const no = sheet(p).getByText(/only passkey that can sign you in here/); await no.waitFor(); await still(p); const seen = (await no.boundingBox())!, foot = (await p.getByRole('button', { name: 'Keep it', exact: true }).boundingBox())!; assert.ok(seen.y + seen.height <= foot.y, 'and why is there to be read'); assert.equal(await names(), 4); await press(p, 'Keep it');
  // (with a recovery key there's still something that opens their account key) another's made on the tablet, which shows it's them with that from then on
  await p.evaluate(async () => (await hands.session.newRecovery()).save()); const t = tablet.page, z = tablet.keys.get(t)!; await t.evaluate(() => hands.session.confirm()); await z.cdp.send('WebAuthn.clearCredentials', { authenticatorId: z.id }); await t.evaluate(() => hands.session.addPasskey()); await t.evaluate(() => hands.session.confirm()); const second = (await list(t)).find((w) => w.here)!.passkey; assert.notEqual(second, first.id);
  await p.goto('/settings/recovery'); const remove = p.getByRole('button', { name: `Remove: ${first.name}`, exact: true }).first(); await remove.click(); await sheet(p).getByText('Signed in with it').waitFor(); await sheet(p).getByText(/This device uses it as well, and stays signed in/).waitFor(); await fine(p, 'passkey-off-phone');
  assert.equal(await sheet(p).getByRole('checkbox').first().isChecked(), true); await sheet(p).getByRole('checkbox').first().uncheck(); await p.getByRole('button', { name: 'Remove it', exact: true }).waitFor(); await sheet(p).getByRole('checkbox').first().check();
  await press(p, 'Remove it and sign out 2 devices'); await p.getByText(/^The passkey is removed, and .* signed out$/).first().waitFor(); assert.equal(await names(), 2);
  for (const d of [work, laptop]) await d.page.waitForFunction(() => hands.data.state.value === 'out'); assert.equal(await t.evaluate(() => hands.data.state.value), 'in'); assert.equal(await p.evaluate(() => hands.data.state.value), 'in');
  const said = await lately(t); assert.ok(said.includes('Removed a passkey')); assert.equal(said.filter((x) => /^Signed out /.test(x)).length, 2); assert.ok(!(await list(t)).some((w) => w.id === first.id)); assert.ok(await work.page.evaluate(() => hands.session.signIn().then(() => false, () => true)), 'and it lets nobody in');
  // one that's used on no other device says so, and any of the others can still go
  await t.goto('/settings/access'); await t.setViewportSize({ width: 1366, height: 860 }); const own = (await list(t)).find((w) => w.kind === 'key')!; await t.getByRole('button', { name: new RegExp(`^${own.name}`) }).last().click(); await sheet(t).getByText(/InFlite doesn’t know of another device that uses it/).waitFor(); assert.equal(await sheet(t).getByRole('checkbox').first().isChecked(), false); await fine(t, 'passkey-off-wide');
  assert.deepEqual([phone, ...others].flatMap((d) => d.errors), []);
});
