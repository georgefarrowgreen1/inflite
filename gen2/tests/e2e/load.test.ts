// When a part of the app doesn't come: what's said, and that what's offered works. Some browsers never ask again for a file that
// didn't come while a page is open, and others do, so here a file that's lost stays lost for as long as that page is there.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, p: Page; const WAY = 'Open again', SAID = 'Part of InFlite didn’t arrive.';
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/apart.ts' }), launch()]); maya = await device(b, s, { serviceWorkers: 'block' }); p = maya.page; p.setDefaultTimeout(15_000); await join(maya, await s.invite({ role: 'member' }), 'Maya'); }, { timeout: 180_000 });
after(async () => { await b?.close(); await s?.stop(); });
const inside = () => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in');
/** Someone at an address, with these files lost until the page is opened again. It counts how often it has been. */
async function without(at: string, ...lost: RegExp[]) {
  // (lost before the page is there: it may ask for one by itself as soon as it is)
  await p.unrouteAll({ behavior: 'ignoreErrors' }); const w = { pages: 0, lost: true }; await p.route((u) => lost.some((f) => f.test(u.pathname)), (r) => w.lost ? r.abort() : r.continue());
  await p.goto(at); await inside(); await p.route((u) => u.pathname === new URL(p.url()).pathname, (r) => { if (r.request().isNavigationRequest()) { w.pages++; w.lost = false; } return r.fallback(); });
  await p.evaluate(() => { (globalThis as { same?: boolean }).same = true; }); return w;
}
const same = () => p.evaluate(() => !!(globalThis as { same?: boolean }).same), said = (text: string | RegExp) => p.getByText(text).first().waitFor();
const FILES = /\/v2\/files?(\/|$)/, file = (name: string) => new RegExp(`^/assets/${name}-[A-Z0-9]{8}\\.js$`), again = () => p.getByRole('button', { name: WAY });
const add = async (what: string) => { await p.locator('#main').getByRole('button', { name: 'Add', exact: true }).first().click(); await p.getByRole('menuitem', { name: what, exact: true }).click(); };

test('a screen that didn’t come can be opened, by its own button', { timeout: 60_000 }, async () => {
  const w = await without('/library', file('weather')); await p.evaluate(() => hands.router.go('/weather')); await said('This screen couldn’t be opened'); assert.ok(await same(), 'nothing’s opened again until it’s pressed');
  await p.getByRole('button', { name: 'Try again' }).click(); await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in'); await p.getByRole('heading', { name: 'Weather' }).first().waitFor(); assert.equal(await p.getByText('This screen couldn’t be opened').count(), 0); assert.equal(w.pages, 1); assert.equal(new URL(p.url()).pathname, '/weather');
});
test('a button that needs a part that didn’t come says so, and the way on works', { timeout: 60_000 }, async () => {
  const w = await without('/settings', file('session')); await p.locator('#main').getByRole('button', { name: 'Sign out' }).click(); await said(`${SAID} Try again, or close InFlite and open it again.`); await again().waitFor(); assert.ok(await same());
  // (pressed again, it says it again: never nothing)
  await p.locator('#main').getByRole('button', { name: 'Sign out' }).click(); await again().waitFor(); await again().click(); await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in'); assert.equal(w.pages, 1);
  assert.equal(await p.evaluate(() => hands.session.lookForKey()), 'open', 'signing in’s part is here now');
});
test('what’s being typed in a sheet is never lost to it', { timeout: 60_000 }, async () => {
  await without('/library', file('session')); await add('A note'); const sheet = p.locator('dialog[open]'); await again().waitFor();
  // (it's told apart from having no key, as a note that was to be sealed wouldn't be)
  await sheet.getByText('so this can’t be sealed yet', { exact: false }).waitFor(); assert.ok(await sheet.getByRole('switch', { name: 'Sealed' }).isDisabled());
  const title = sheet.getByLabel('Title'); await title.fill('Presents for Tom'); await again().click(); await said(/^What you’ve typed here isn’t saved/); assert.equal(await title.inputValue(), 'Presents for Tom'); assert.ok(await same());
  // (once there's nothing to lose, the same button does it)
  await title.fill(''); await again().click(); await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in');
});
test('with no connection it says that, nothing’s lost, and it goes on once there’s one', { timeout: 60_000 }, async () => {
  const w = await without('/settings', file('weather')); await maya.context.setOffline(true); await p.waitForFunction(() => !hands.data.online.value); await p.evaluate(() => hands.router.go('/weather')); await said('This screen hasn’t been opened on this device before.');
  await p.getByRole('button', { name: 'Try again' }).click(); await said(/^You’re offline\. Nothing’s lost\./); assert.ok(await same()); assert.equal(w.pages, 0);
  await maya.context.setOffline(false); await p.waitForFunction(() => hands.data.online.value); await p.getByRole('button', { name: 'Try again' }).click(); await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in'); await p.getByRole('heading', { name: 'Weather' }).first().waitFor();
  // (the connection's there, as far as the browser knows, but InFlite isn't)
  await without('/settings', /^\/$/); await p.evaluate(() => hands.data.afresh()); await said(/^InFlite can’t be reached just now\./); assert.ok(await same());
});
test('what’s typed in a note a moment before is there afterwards, sealed or not', { timeout: 90_000 }, async () => {
  for (const sealed of [false, true]) {
    await without('/library'); const id = await p.evaluate(async (sealed) => { const id = hands.data.newId('document'), title = 'Shopping', body = '<p>Oil</p>'; await hands.data.items.make(sealed ? { id, type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: await hands.session.sealNote({ id, title, body }) } } : { id, type: 'document', title, space: 'me', data: { kind: 'note', body } }).saved; return id; }, sealed);
    await p.goto(`/note/${id}`); await inside(); await p.evaluate(() => { (globalThis as { same?: boolean }).same = true; }); const words = p.locator('[contenteditable="true"]'); await words.waitFor(); await words.click(); await p.keyboard.press('ControlOrMeta+End'); await p.keyboard.type(' and lamp wicks'); await p.evaluate(() => { void hands.data.afresh(); });
    await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in'); await p.locator('[contenteditable="true"]').getByText('Oil and lamp wicks').waitFor();
  }
});
test('a sealed note whose part didn’t come says so instead of waiting for ever, and opens afterwards', { timeout: 60_000 }, async () => {
  await without('/library'); const id = await p.evaluate(async () => { const id = hands.data.newId('document'); await hands.data.items.make({ id, type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: await hands.session.sealNote({ id, title: 'Lamps', body: '<p>Trim the wicks</p>' }) } }).saved; return id; });
  await without('/library', file('session')); await p.evaluate((id) => hands.router.go(`/note/${id}`), id); await said('This note couldn’t be opened'); await again().click(); await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in'); await said('Trim the wicks');
});
test('it isn’t opened again while a file’s going up that it couldn’t write down; one that’s written down goes on afterwards, once', { timeout: 60_000 }, async () => {
  await without('/library'); let go = () => {}, held = new Promise<void>((ok) => { go = ok; }); await p.route(FILES, async (r) => { await held; await r.continue().catch(() => {}); }); const sheet = p.locator('dialog[open]');
  const send = async (name: string) => { await add('Files'); await sheet.locator('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from('A lamp') }); await sheet.getByRole('button', { name: 'Add', exact: true }).click(); await sheet.waitFor({ state: 'detached' }); await p.getByText(name, { exact: true }).waitFor(); };
  await p.evaluate(() => { Object.assign(globalThis, { was: navigator.storage.estimate }); navigator.storage.estimate = async () => ({ quota: 1, usage: 1 }); }); await send('lamp.txt'); await p.evaluate(() => hands.data.afresh()); await said(/^Something here isn’t finished yet\./); assert.ok(await same());
  go(); await p.waitForFunction(() => dispatchEvent(new Event('beforeunload', { cancelable: true }))); held = new Promise<void>((ok) => { go = ok; }); await p.evaluate(() => { navigator.storage.estimate = (globalThis as unknown as { was: () => Promise<StorageEstimate> }).was; }); await send('wick.txt'); await p.evaluate(() => hands.data.written()); await p.evaluate(() => { void hands.data.afresh(); }); await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in');
  go(); const there = () => p.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'document' } })).items.filter((i) => i.title === 'wick.txt').length); for (let i = 0; i < 100 && !await there(); i++) await p.waitForTimeout(100); await p.waitForTimeout(300); assert.equal(await there(), 1);
});
test('what Ask remembers says when its part didn’t come, and opens afterwards', { timeout: 60_000 }, async () => {
  await without('/settings', /^\/hive\/roof\/local-private\.js$/); await p.evaluate(() => hands.router.go('/ask/memory')); await said('It can’t be opened just now'); await again().click(); await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in'); await said('Nothing yet'); assert.deepEqual(maya.errors, []);
});
test('what’s been typed and saved, in a page that stays open, doesn’t stand in the way; until it’s changed again', { timeout: 60_000 }, async () => {
  await without('/settings/you'); const name = p.getByLabel('Your name'); await name.fill('Maya O.'); await p.evaluate(() => hands.data.afresh()); await said(/^What you’ve typed here isn’t saved/); assert.ok(await same()); await p.keyboard.press('Enter'); await said('Your name is changed');
  await p.evaluate(() => { void hands.data.afresh(); }); await p.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in'); await p.waitForFunction(() => hands.data.me.value?.name === 'Maya O.'); assert.equal(await p.getByLabel('Your name').inputValue(), 'Maya O.');
});
