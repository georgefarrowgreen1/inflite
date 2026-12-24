// Fitness's six parts in a row on a phone, and the two of them that are pages of their own since: Ride and You. InFlite's answers are pretended
// (fit-pretend.ts). SHOTS=<folder> keeps the photographs.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import type { Browser } from 'playwright';
import { routeOf } from '@inflite/fit/route/route.ts'; import { loop } from '../../app/test/route-made.ts'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs'; import { fitness, made, no, open as pretend, usual, type Made, type Says, type Seen } from './fit-pretend.ts';

let b: Browser, m: Made; const out = process.env.SHOTS ?? join(tmpdir(), 'fitness-pages'); before(async () => { [b, m] = await Promise.all([launch(), made()]); }, { timeout: 120_000 }); after(async () => { await b?.close(); });
const NARROW = { width: 320, height: 640 }, SIX = ['Today', 'Plan', 'Progress', 'Ride', 'Friends', 'You'], main = (x: Seen) => x.p.getByRole('main'), row = (x: Seen) => x.p.getByRole('navigation', { name: 'Fitness', exact: true });
const ID = 'itm_moor0000000000000000', moor = { ...routeOf({ title: 'Round the moor', line: loop.line, heights: loop.heights, by: 'quiet', made: 'planned' }), id: ID, space: 'me', owner: 'acc_maya', source: 'inflite', sealed: false, readonly: false, version: 1, links: [], created: '2026-12-01T09:00:00Z', updated: '2026-12-01T09:00:00Z' }, kept: Says = { 'sync.pull': { spaces: [{ space: 'spc_maya', seq: 1, items: [moor], gone: [], reset: false }], more: false } };
const sideways = (x: Seen) => x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('on a phone the six are in a row, the open one is in sight, and the menu has the rest', { timeout: 60_000 }, async (t) => {
  const x = await pretend(b, m, '/fitness', {}, { phone: true }); t.after(() => x.close());
  for (const size of [{ width: 390, height: 844 }, NARROW]) {
    await x.p.setViewportSize(size); for (const name of SIX) {
      await row(x).getByRole('link', { name, exact: true }).click(); const on = row(x).locator('[aria-current=page]'); await x.p.waitForFunction((n) => document.querySelector('.i-parts [aria-current=page]')?.textContent === n, name); assert.deepEqual(await row(x).getByRole('link').allInnerTexts(), SIX);
      const at = (await on.boundingBox())!; assert.ok(at.x >= 0 && at.x + at.width <= size.width, `${name} at ${size.width}px: ${JSON.stringify(at)}`); assert.ok(at.height >= 44 && at.width >= 44, `${name}: ${at.width} by ${at.height}`); assert.equal(await sideways(x), 0, `${name} at ${size.width}px`); assert.equal(await main(x).getByRole('heading', { level: 1 }).count(), 1);
    }
  }
  await x.p.locator('.i-menu-title').click(); const has = await x.p.getByRole('menuitem').allInnerTexts(); for (const y of ['Activities', 'Routes', 'Workouts', 'Your numbers', 'Add a file']) assert.ok(has.includes(y), `${y}: ${has.join()}`); for (const y of SIX) assert.ok(!has.includes(y), y); await x.p.getByRole('menuitem', { name: 'Activities' }).click(); await x.p.waitForURL('**/fitness/activities'); assert.equal(await row(x).locator('[aria-current=page]').count(), 0); assert.deepEqual(x.errors, []);
});
test('somebody whose training is still in the older InFlite has no row of what isn’t theirs yet', { timeout: 30_000 }, async (t) => {
  const x = await pretend(b, m, '/fitness/routes', { 'fitness.get': { ...usual()['fitness.get'] as object, home: 'older' } }, { phone: true }); t.after(() => x.close()); await x.p.locator('.i-menu-title').waitFor(); assert.equal(await row(x).count(), 0); assert.deepEqual(x.errors, []);
});
test('Ride has the three ways to go, and the routes that are kept', { timeout: 90_000 }, async (t) => {
  const x = await pretend(b, m, '/fitness/ride', kept); t.after(() => x.close()); await main(x).getByRole('link', { name: /Round the moor/ }).waitFor();
  assert.equal(await main(x).getByRole('link', { name: 'Record one now' }).getAttribute('href'), '/fitness/record'); assert.equal(await main(x).getByRole('link', { name: /^Astra/ }).getAttribute('href'), '/astra'); assert.equal(await main(x).getByRole('link', { name: /^Plan a route/ }).getAttribute('href'), '/fitness/routes/new'); assert.deepEqual(await look(x.p, 'ride', out, { long: true, big: true }), []);
  await main(x).getByRole('link', { name: /Round the moor/ }).click(); await x.p.waitForURL(`**/fitness/routes/${ID}`); assert.deepEqual(x.errors, []);
});
test('Ride says what to do first when there are no routes', { timeout: 60_000 }, async (t) => { const x = await pretend(b, m, '/fitness/ride'); t.after(() => x.close()); await main(x).getByText('No routes yet').waitFor(); assert.deepEqual(await look(x.p, 'ride-none', out, { long: true }), []); await main(x).getByRole('button', { name: 'Bring in a file' }).click(); await x.p.getByRole('dialog').waitFor(); assert.deepEqual(x.errors, []); });
test('You has who it is, how much by week, month and year, what was done last and the numbers', { timeout: 90_000 }, async (t) => {
  const x = await pretend(b, m, '/fitness/you'); t.after(() => x.close()); await main(x).getByRole('heading', { name: 'Maya Lind' }).waitFor(); await main(x).getByText('4 days in a row').waitFor(); await main(x).getByText('This week', { exact: true }).waitFor(); await main(x).getByText('28 km', { exact: true }).waitFor(); assert.deepEqual(await look(x.p, 'you', out, { long: true, big: true }), []);
  await main(x).getByText('Year', { exact: true }).click(); await main(x).getByText('2026', { exact: true }).waitFor(); await main(x).getByText('121', { exact: true }).waitFor(); await main(x).getByText('Month', { exact: true }).click(); await main(x).getByText('December', { exact: true }).waitFor();
  assert.equal(await main(x).getByRole('link', { name: /^FTP/ }).getAttribute('href'), '/fitness/numbers'); await main(x).getByRole('link', { name: /^Ditchling loop/ }).first().click(); await x.p.waitForURL('**/fitness/activities/*'); assert.deepEqual(x.errors, []);
});
test('You for somebody new, with a long name, and when part of it can’t be opened', { timeout: 90_000 }, async (t) => {
  const none = { count: 0, minutes: 0, distance: 0, climb: 0 }, who = { ...usual()['me.get'] as object, name: 'Maximiliana Featherstonehaugh-Cholmondeley' }, x = await pretend(b, m, '/fitness/you', { 'me.get': who, 'fitness.get': { ...fitness, count: 0, first: null }, 'fitness.totals': { on: '2026-12-22', sport: null, week: none, month: none, year: none, row: 0 }, 'fitness.numbers': { ...usual()['fitness.numbers'] as object, entries: [] } }); t.after(() => x.close());
  await main(x).getByText('What you do adds up here').waitFor(); await main(x).getByText('Nothing recorded yet').waitFor(); await main(x).getByText('Add what you know').waitFor(); await x.p.setViewportSize(NARROW); assert.equal(await sideways(x), 0); assert.deepEqual(await look(x.p, 'you-new', out, { long: true }), []); assert.deepEqual(x.errors, []);
  const y = await pretend(b, m, '/fitness/you', { 'fitness.totals': no(500, 'server') }); t.after(() => y.close()); await main(y).getByText(/^Your totals couldn’t be opened/).waitFor(); await main(y).getByRole('link', { name: /^Ditchling loop/ }).first().waitFor(); y.says['fitness.totals'] = usual()['fitness.totals']; await main(y).getByRole('button', { name: 'Try again' }).click(); await main(y).getByText('This week', { exact: true }).waitFor(); assert.deepEqual(y.errors, []);
});
