// Choosing a file in a real browser, on the real Workers and the household in scene.ts: one or several, in folders and out of them, only so large, only of a
// kind, only what's in the Library already, and with no connection.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts'; import type {} from './pick-hands.tsx';

let s: Stack, b: Browser, c: Scene, p: Page; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'pick-'));
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/pick-hands.tsx', outside }), launch()]); c = await scene(s, b, { open: ['maya'] }); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(8000); await p.waitForFunction(() => typeof choosing === 'function'); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const sheet = () => p.getByRole('dialog'), press = (name: string) => sheet().getByRole('button', { name, exact: true }).click(), gone = async () => { await sheet().waitFor({ state: 'detached' }); await p.locator('.i-gone').waitFor({ state: 'detached' }); }, given = () => p.evaluate(() => chose), find = () => sheet().getByRole('searchbox'); // (its label's id is the app's too, as the two are drawn apart here)
const ask = async (asked: Parameters<typeof choosing>[0]) => { await p.setViewportSize({ width: 1280, height: 800 }); await p.evaluate((x) => choosing(x), asked); await sheet().waitFor(); await still(p); };
const file = (name: string, size = 4) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.alloc(size, 7) }), put = (...all: ReturnType<typeof file>[]) => sheet().locator('input[type=file]').setInputFiles(all), tick = (name: string) => sheet().getByRole('checkbox', { name });

test('one: what’s in a folder is there as well, it’s found by its name, and one from this device goes in the Library', { timeout: 60_000 }, async () => {
  await ask({}); await sheet().getByText('Choose a file').waitFor(); await sheet().getByText('Boiler warranty', { exact: true }).waitFor(); await sheet().getByText('Ground floor plan', { exact: false }).first().waitFor();
  await find().fill('zzqx'); await sheet().getByText('No file has that in its name.').waitFor(); await find().fill('boil'); await sheet().getByText('Found').waitFor(); await sheet().getByText('Boiler warranty', { exact: true }).click(); await gone(); assert.deepEqual(await given(), ['Boiler warranty']);
  await ask({}); await put(file('Fence quote.bin')); await gone(); assert.deepEqual(await given(), ['Fence quote.bin']);
});
test('one that can’t go up says why, and can be tried again or left', { timeout: 60_000 }, async () => {
  await p.route('**/v2/files', (r) => r.fulfill({ status: 413, contentType: 'application/json', body: JSON.stringify({ error: { code: 'too_big', message: 'That’s 2.1 GB, and you have 1.4 GB left.', field: 'room' } }) })); await ask({}); await put(file('Too much.bin')); await sheet().getByText('That’s 2.1 GB, and you have 1.4 GB left.').waitFor(); assert.deepEqual(await look(p, 'refused', out), []); assert.equal(await sheet().getByRole('link', { name: 'Open Storage' }).or(sheet().getByRole('button', { name: 'Open Storage' })).getAttribute('href'), '/settings/storage');
  await p.setViewportSize({ width: 390, height: 844 }); const said = (await sheet().getByText('That’s 2.1 GB').boundingBox())!, leave = (await sheet().getByRole('button', { name: 'Leave it: Too much.bin' }).boundingBox())!; assert.ok(leave.y > said.y + 16 && said.width > 250, 'on a phone what to do is under the words, not squeezed beside them'); await p.setViewportSize({ width: 1280, height: 800 });
  // (once some has been cleared, it's worth trying again)
  assert.equal(await sheet().getByRole('button', { name: 'Try again: Too much.bin' }).count(), 0); await p.route('**/v2/room', async (r) => { const x = await (await r.fetch()).json() as { used: number }; await r.fulfill({ json: { ...x, used: x.used - 1 } }); }); await p.evaluate(() => hands.data.refresh((n) => n === 'files.room')); await sheet().getByRole('button', { name: 'Try again: Too much.bin' }).waitFor(); await p.unroute('**/v2/room');
  await p.unroute('**/v2/files'); await press('Leave it: Too much.bin'); await sheet().getByText('Too much.bin').waitFor({ state: 'detached' }); await put(file('Too much.bin')); await gone(); assert.deepEqual(await given(), ['Too much.bin']);
});
test('several: ticked, put up and given together, and only as much as there’s room for', { timeout: 90_000 }, async () => {
  await ask({ several: true, most: 2_000_000 }); await sheet().getByText('Choose files').waitFor(); assert.ok(await sheet().getByRole('button', { name: 'Add', exact: true }).isDisabled()); await tick('View from Box Hill.jpg').check();
  await put(file('Too long a film.bin', 2_500_000)); await sheet().getByText('“Too long a film.bin” is too large for a message.').waitFor();
  await put(file('Scan one.bin', 300_000), file('Scan two.bin', 300_000), file('Scan three.bin', 900_000)); await sheet().getByText('“Scan three.bin” is too large for a message.').waitFor(); await tick('Scan two.bin').waitFor(); assert.ok(await tick('Scan two.bin').isChecked()); assert.deepEqual(await look(p, 'several', out), []);
  await tick('Scan one.bin').uncheck(); await press('Add 2 files'); await gone(); assert.deepEqual([...(await given())!].sort(), ['Scan two.bin', 'View from Box Hill.jpg']);
  await ask({ several: true, most: 100_000 }); await sheet().getByText('Too large for a message').first().waitFor(); assert.equal(await tick('View from Box Hill.jpg').count(), 0, 'what’s too large isn’t there to be ticked'); await press('Close'); await gone();
});
test('only of a kind, and only what’s in the Library', { timeout: 60_000 }, async () => {
  await ask({ kinds: ['.fit', '.gpx'] }); await sheet().getByText('There are no .fit or .gpx files in your Library yet.').waitFor(); assert.equal(await sheet().locator('input[type=file]').getAttribute('accept'), '.fit,.gpx'); assert.deepEqual(await look(p, 'none-of-a-kind', out), []); await put(file('Hill photo.png')); await sheet().getByText('Choose .fit or .gpx files.').waitFor(); await put(file('Hill repeats.FIT')); await gone(); assert.deepEqual(await given(), ['Hill repeats.FIT']);
  await ask({ kinds: ['.fit'], own: false }); await sheet().getByText('From your Library').waitFor(); await sheet().getByText('Hill repeats.FIT').waitFor(); assert.equal(await sheet().locator('input[type=file]').count(), 0); assert.equal(await sheet().getByText('Boiler warranty').count(), 0); await press('Close'); await gone();
});
test('on a phone or a tablet every file can be seen, as it hides the kinds it hasn’t heard of, and the wrong sort is still said', { timeout: 60_000 }, async () => {
  const touch = (n: number) => p.evaluate((n) => { Object.defineProperty(navigator, 'maxTouchPoints', { value: n, configurable: true }); }, n), accept = () => sheet().locator('input[type=file]').getAttribute('accept'); await touch(5);
  try {
    await ask({ kinds: ['.fit', '.gpx'] }); assert.equal(await accept(), null); await put(file('Rota.zip')); await sheet().getByText('Choose .fit or .gpx files.').waitFor(); await put(file('Morning ride.gpx')); await gone(); assert.deepEqual(await given(), ['Morning ride.gpx']);
    // (photos and films it does know)
    await ask({ accept: 'image/*,video/*' }); assert.equal(await accept(), 'image/*,video/*'); await press('Close'); await gone();
  } finally { await touch(0); }
});
test('with no connection: what’s known is there, and one that has to be read here says it needs a connection', { timeout: 60_000 }, async () => {
  await ask({}); await sheet().getByText('Boiler warranty', { exact: true }).waitFor(); await press('Close'); await gone(); await c.maya.device.context.setOffline(true); await p.waitForFunction(() => !hands.data.online.value);
  try {
    await ask({ reads: true }); await sheet().getByText('Adding a file needs a connection.').waitFor(); await sheet().getByText('It isn’t on this device, so it needs a connection').first().waitFor(); assert.deepEqual(await look(p, 'no-connection', out), []); await press('Close'); await gone();
    await ask({}); await sheet().getByText('Boiler warranty', { exact: true }).click(); await gone(); assert.deepEqual(await given(), ['Boiler warranty'], 'what’s only named can be chosen');
  } finally { await c.maya.device.context.setOffline(false); }
});
