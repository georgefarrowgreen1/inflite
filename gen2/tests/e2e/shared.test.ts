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
  await p.goto('/settings/access'); await p.getByRole('button', { name: `Made on`, exact: false }).or(p.getByRole('button', { name: new RegExp(`^${first.name}`) })).last().click(); await sheet(p).getByText('Signed in with it').waitFor(); await press(p, 'Remove and sign out 3'); const no = sheet(p).getByText(/only passkey that can sign you in here/); await no.waitFor(); await still(p); const seen = (await no.boundingBox())!, foot = (await p.getByRole('button', { name: 'Keep it', exact: true }).boundingBox())!; assert.ok(seen.y + seen.height <= foot.y, 'and why is there to be read'); assert.equal(await names(), 4); await press(p, 'Keep it');
  // (with a recovery key there's still something that opens their account key) another's made on the tablet, which shows it's them with that from then on
  await p.evaluate(async () => (await hands.session.newRecovery()).save()); const t = tablet.page, z = tablet.keys.get(t)!; await t.evaluate(() => hands.session.confirm()); await z.cdp.send('WebAuthn.clearCredentials', { authenticatorId: z.id }); await t.evaluate(() => hands.session.addPasskey()); await t.evaluate(() => hands.session.confirm()); const second = (await list(t)).find((w) => w.here)!.passkey; assert.notEqual(second, first.id);
  await p.goto('/settings/recovery'); const remove = p.getByRole('button', { name: `Remove: ${first.name}`, exact: true }).first(); await remove.click(); await sheet(p).getByText('Signed in with it').waitFor(); await sheet(p).getByText(/This device uses it as well, and stays signed in/).waitFor(); await fine(p, 'passkey-off-phone');
  assert.equal(await sheet(p).getByRole('checkbox').first().isChecked(), true); await sheet(p).getByRole('checkbox').first().uncheck(); await p.getByRole('button', { name: 'Remove it', exact: true }).waitFor(); await sheet(p).getByRole('checkbox').first().check();
  await press(p, 'Remove and sign out 2'); await p.getByText(/^The passkey is removed, and .* signed out$/).first().waitFor(); assert.equal(await names(), 2);
  for (const d of [work, laptop]) await d.page.waitForFunction(() => hands.data.state.value === 'out'); assert.equal(await t.evaluate(() => hands.data.state.value), 'in'); assert.equal(await p.evaluate(() => hands.data.state.value), 'in');
  const said = await lately(t); assert.ok(said.includes('Removed a passkey')); assert.equal(said.filter((x) => /^Signed out /.test(x)).length, 2); assert.ok(!(await list(t)).some((w) => w.id === first.id)); assert.ok(await work.page.evaluate(() => hands.session.signIn().then(() => false, () => true)), 'and it lets nobody in');
  // one that's used on no other device says so, and any of the others can still go
  await t.goto('/settings/access'); await t.setViewportSize({ width: 1366, height: 860 }); const own = (await list(t)).find((w) => w.kind === 'key')!; await t.getByRole('button', { name: new RegExp(`^${own.name}`) }).last().click(); await sheet(t).getByText(/InFlite doesn’t know of another device that uses it/).waitFor(); assert.equal(await sheet(t).getByRole('checkbox').first().isChecked(), false); await fine(t, 'passkey-off-wide');
  assert.deepEqual([phone, ...others].flatMap((d) => d.errors), []);
});

/** What's in each of the databases files are in here: the rows, and the keys of the bytes. Null when there isn't one. */
const inside = (p: Page) => p.evaluate(async () => {
  const has = (await indexedDB.databases()).map((d) => d.name), read = async (name: string) => {
    if (!has.includes(name)) return null; const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), shelves = ['kept', 'bytes', 'going'], at = db.transaction(shelves);
    // (all at one moment: a file and what's said of it go together, and looked at one after the other one could be seen without the other)
    const [kept, bytes, going] = await Promise.all(shelves.map((t) => new Promise<string[]>((ok) => { const r = at.objectStore(t).getAllKeys(); r.onsuccess = () => ok(r.result.map(String)); }))), all = { kept: kept!, bytes: bytes!, going: going! }; db.close(); return all;
  }; return { plain: await read('inflite2-files'), locked: await read('inflite2-files-locked') };
});
async function until<T>(f: () => Promise<T>, good: (x: T) => boolean, ms = 15_000): Promise<T> { let x = await f(); for (const end = Date.now() + ms; Date.now() < end && !good(x);) { await new Promise((r) => setTimeout(r, 80)); x = await f(); } assert.ok(good(x), `it stayed as ${JSON.stringify(x)?.slice(0, 400)}`); return x; }
const up = (q: Page) => q.waitForFunction(() => !!globalThis.hands && hands.data.state.value !== 'opening' && !!globalThis.files), account = (q: Page) => q.evaluate(() => hands.data.me.value!.account);

test('a file somebody was still adding is locked for them once another person signs in, and goes on by itself when they’re back', { timeout: 110_000 }, async () => {
  // (a passkey that's carried by the browser's stand-in signs in, but opens nothing: hers is made here, and it's her phone that has the copy)
  const shared = await fresh(), p = shared.page, z = shared.keys.get(p)!; await join(shared, await s.invite(), 'Maya Okafor'); const own = await fresh(PHONE), o = own.page; await carried(shared, p, own, o, 100); await o.evaluate(() => hands.session.signIn()); await up(p); const maya = await account(p);
  // (one that's kept for reading here, too: that's another thing, and goes with her)
  await p.evaluate(async () => { const [i] = await files.up.putUp([new File(['Café on Saturday'], 'Rota.txt', { type: 'text/plain' })], {}, true); await files.kept.keep(i as never); }); await until(() => inside(p), (x) => x.plain?.kept.length === 1 && x.plain.bytes.length === 1);
  let block = true; const parts: string[] = [], starts: string[] = []; shared.context.on('request', (r) => { const { pathname } = new URL(r.url()); if (r.method() === 'PUT' && /\/parts\//.test(pathname)) parts.push(pathname.split('/').at(-1)!); if (r.method() === 'POST' && pathname === '/v2/files') starts.push(pathname); });
  await shared.context.route(/\/parts\/[34]$/, (r) => block ? undefined : r.fallback()); await p.waitForFunction(() => hands.session.keyState.value === 'open');
  await p.evaluate(() => { void files.up.putUp([new File([new Uint8Array(30 * 1024 ** 2).fill(7)], 'Film.bin')]); }); await until(() => p.evaluate(() => files.up.uploads.value[0]?.done ?? 0), (d) => d > .5, 30_000); await p.waitForTimeout(300);
  // her sign-in here is ended from her phone, and Tom joins in the same browser
  const id = (await list(p)).find((w) => w.here)!.id; await o.evaluate((id) => hands.data.confirmThen(() => hands.data.call('access.end', { params: { id } })), id); await p.waitForFunction(() => hands.data.state.value === 'out'); assert.deepEqual((await until(() => inside(p), (x) => x.plain?.bytes.length === 1)).plain!.going.length, 1);
  const passkeys = async () => (await z.cdp.send('WebAuthn.getCredentials', { authenticatorId: z.id })).credentials.map((c) => c.credentialId), hers = await passkeys(); await join(shared, await s.invite(), 'Tom Reyes'); const toms = (await passkeys()).find((c) => !hers.includes(c))!; await up(p); assert.notEqual(await account(p), maya); const there = await until(() => inside(p), (x) => !x.plain?.going.length && x.locked?.going.length === 1); assert.deepEqual([there.plain?.bytes ?? [], there.plain?.kept ?? [], there.locked!.bytes.length], [[], [], 8]);
  assert.ok(there.locked!.going[0]!.startsWith(`${maya} `)); assert.equal(await p.evaluate(() => files.up.uploads.value.length), 0); assert.equal(await p.evaluate(() => hands.data.unsent()), 0, 'none of it’s Tom’s to lose'); await p.reload(); await up(p); await p.waitForTimeout(500); assert.equal((await inside(p)).locked?.bytes.length, 8);
  // he signs out, and it's still hers
  await p.evaluate(() => hands.session.signOut()); await p.waitForFunction(() => hands.data.state.value === 'out'); await p.waitForTimeout(300); assert.equal((await inside(p)).locked?.going.length, 1);
  // she's back, with her passkey: it goes on from the parts that are up, as the same one
  block = false; parts.length = starts.length = 0; await z.cdp.send('WebAuthn.removeCredential', { authenticatorId: z.id, credentialId: toms }); await (await s.db('identity')).prepare('UPDATE passkeys SET count = 0 WHERE account = ?').bind(maya).run(); await p.goto('/signin'); await up(p); await p.evaluate(() => hands.session.signIn()); assert.equal(await account(p), maya);
  await until(() => p.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'document', limit: 100 } })).items.filter((i) => i.title === 'Film.bin').length), (n) => n === 1, 30_000); assert.deepEqual([[...parts].sort(), starts.length], [['3', '4'], 0]);
  assert.equal(await p.evaluate(async () => { const i = (await hands.data.call('items.list', { query: { type: 'document', limit: 100 } })).items.find((x) => x.title === 'Film.bin')!, b = new Uint8Array(await (await files.kept.bytesOf(i as never)).arrayBuffer()); return b.length === 30 * 1024 ** 2 && b.every((x) => x === 7); }), true);
  await until(() => inside(p), (x) => !x.plain?.going.length && !x.locked?.going.length && !x.locked?.bytes.length); assert.equal(await p.evaluate(() => localStorage.getItem('ifl2:locked')), null); assert.equal(await p.evaluate(() => hands.data.unsent()), 0); assert.deepEqual([...own.errors, ...shared.errors], []);
});
