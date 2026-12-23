// What leads on from a route, for somebody whose training is still in the older InFlite and for somebody whose Fitness is here. Routes are
// everyone's, and the rest of the new Fitness isn't: nothing shown to the first of them may lead to a page that sends them away again.
// InFlite's answers are pretended (fit-pretend.ts).
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { routeOf } from '@inflite/fit/route/route.ts'; import { loop } from '../../app/test/route-made.ts'; import { launch } from '../../tools/browser.mjs'; import { made, never, open as pretend, usual, type Made, type Seen } from './fit-pretend.ts';

let b: Browser, m: Made; before(async () => { [b, m] = await Promise.all([launch(), made()]); }, { timeout: 120_000 }); after(async () => { await b?.close(); });
const ID = 'itm_moor0000000000000000', ROUTE = `/fitness/routes/${ID}`, moor = { ...routeOf({ title: 'Round the moor', line: loop.line, heights: loop.heights, by: 'quiet', made: 'planned' }), id: ID, space: 'me', owner: 'acc_maya', source: 'inflite', sealed: false, readonly: false, version: 1, links: [], created: '2026-12-01T09:00:00Z', updated: '2026-12-01T09:00:00Z' };
const at = (path: string, home: 'here' | 'older' | 'moving' | typeof never) => { const u = usual(); return pretend(b, m, path, { 'fitness.get': home === never ? never : { ...u['fitness.get'] as object, home }, 'items.get': { item: moor, history: [] }, 'sync.pull': { spaces: [{ space: 'spc_maya', seq: 1, items: [moor], gone: [], reset: false }], more: false } }); };
const main = (x: Seen) => x.p.getByRole('main'), ride = (x: Seen) => main(x).getByRole('link', { name: 'Ride it', exact: true }), send = (x: Seen) => main(x).getByRole('button', { name: 'Send to a bike computer' }), plan = (x: Seen) => main(x).getByRole('button', { name: 'Plan a ride with it' });

test('a route whose Fitness is in the older InFlite, or on its way: it’s sent, or put on a day, and there’s no Ride it', { timeout: 60_000 }, async (t) => {
  for (const home of ['older', 'moving'] as const) {
    const x = await at(ROUTE, home); t.after(() => x.close()); await plan(x).waitFor(); assert.equal(await ride(x).count(), 0, home); assert.equal(await x.p.locator('a[href^="/fitness/record"]').count(), 0); await plan(x).click(); await x.p.getByRole('dialog').getByRole('button', { name: 'Plan it' }).waitFor(); await x.p.keyboard.press('Escape'); await send(x).click(); await x.p.getByRole('dialog').getByRole('heading', { name: 'Send to a bike computer' }).waitFor(); assert.deepEqual(x.errors, []);
  }
});
test('a route whose Fitness is here: Ride it, with the route', { timeout: 60_000 }, async (t) => {
  const x = await at(ROUTE, 'here'); t.after(() => x.close()); await ride(x).waitFor(); assert.equal(await ride(x).getAttribute('href'), `/fitness/record?route=${ID}`); assert.equal(await plan(x).count(), 0); await send(x).waitFor(); assert.deepEqual(x.errors, []);
});
test('while that isn’t known, neither is shown', { timeout: 60_000 }, async (t) => { const x = await at(ROUTE, never); t.after(() => x.close()); await send(x).waitFor(); await x.p.clock.fastForward(1500); assert.deepEqual([await ride(x).count(), await plan(x).count()], [0, 0]); });
test('the list of routes has the menu of the Fitness they have, and Record only where it’s here', { timeout: 60_000 }, async (t) => {
  for (const home of ['older', 'here'] as const) {
    const x = await at('/fitness/routes', home), here = home === 'here'; t.after(() => x.close()); await main(x).getByText('Round the moor').waitFor(); const record = main(x).getByRole('link', { name: 'Record', exact: true }); if (here) await record.waitFor(); assert.equal(await record.count(), here ? 1 : 0);
    await x.p.setViewportSize({ width: 390, height: 844 }); await main(x).locator('.i-title').getByRole('button').first().click(); await x.p.getByRole('menuitem').first().waitFor(); const all = await x.p.getByRole('menuitem').or(x.p.getByRole('menuitemradio')).allInnerTexts(), names = all.map((s) => s.trim()); assert.ok(names.includes(here ? 'Bikes and shoes' : 'All of Fitness'), names.join()); assert.ok(!names.includes(here ? 'All of Fitness' : 'Bikes and shoes')); if (!here) for (const no of ['Workouts', 'Races', 'Add a file', 'Plan', 'Friends']) assert.ok(!names.includes(no), no); assert.deepEqual(x.errors, []);
  }
});
test('an address that leads to the recorder takes them to the older one’s week, and says why', { timeout: 60_000 }, async (t) => { const x = await at('/fitness/record', 'older'); t.after(() => x.close()); await x.p.waitForFunction(() => location.pathname === '/fitness'); await x.p.getByText('Recording is in the older Fitness until yours is brought here').waitFor(); assert.deepEqual(x.errors, []); });
