// Somebody new, who joins InFlite 2 by a link and has never used the older one: an account's made for them there all the same, for Chat,
// and Fitness is InFlite 2's own from the start, though they've never opened it. Whoever has training there has it on its way.
// It’s as the live site is: MOVES has `must` for all that moves, and somebody who joined by a link is never told of an older InFlite.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import * as diary from '../../tools/older/diary.mjs'; import * as fitness from '../../tools/older/fitness.mjs'; import type { Area } from '../../tools/older/index.mjs';
import { standIn, type StandIn } from './older.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

let s: Stack, b: Browser, g: StandIn;
before(async () => { g = await standIn({ diary, fitness: fitness as unknown as Area }); g.state('diary').put('pace', 1e6); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder }), launch()]); }, { timeout: 150_000 });
after(async () => { await b?.close(); await s?.stop(); await g?.stop(); });
const home = (d: Device) => d.page.evaluate(async () => (await hands.data.call('fitness.get')).home), open = async (d: Device) => { await d.page.evaluate(() => hands.router.go('/fitness')); await still(d.page); }, main = (d: Device) => d.page.getByRole('main');
const made = async (account: string) => (await s.db('identity')).prepare('SELECT gen1_made AS made, gen1_kept IS NOT NULL AS signed FROM accounts WHERE id = ?1').bind(account).first();

test('who joins by a link sees the new Fitness’s front page, though an account was made for them in the older one', { timeout: 90_000 }, async (t) => {
  const d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); const { account } = await join(d, await s.invite(), 'Ada'); assert.deepEqual(await made(account), { made: 1, signed: 1 });
  await open(d); await main(d).getByRole('link', { name: 'Say when you can train' }).waitFor(); assert.equal(await home(d), 'here'); assert.equal(await main(d).getByText('older InFlite').count(), 0); assert.ok(g.asked.some((x) => x === 'fitness GET /api/fitness/me')); assert.deepEqual(d.errors, []);
});
test('who’s new and has only looked at Settings, at a space or at a page with a map has Fitness here already', { timeout: 90_000 }, async (t) => {
  const d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); const { account } = await join(d, await s.invite(), 'Eve'), homes = async () => (await s.db('core')).prepare("SELECT count(*) AS n FROM homes WHERE account = ?1 AND part = 'gen1-fitness' AND back IS NULL").bind(account).first('n');
  await d.page.setViewportSize({ width: 1280, height: 800 }); for (const at of ['/settings', '/settings/connections', '/settings/look', '/library']) { await d.page.evaluate((x) => hands.router.go(x), at); await still(d.page); }
  const trip = await d.page.evaluate(async () => { const at = hands.data.items.make({ type: 'place', title: 'The cottage', data: { lat: 54.4, lon: -.9 } }); await at.saved; const to = hands.data.items.make({ type: 'trip', title: 'A week on the moor', allDay: '2027-03-01', allDayUntil: '2027-03-06', links: [at.id], data: {} }); await to.saved; return to.id; });
  await d.page.evaluate((x) => hands.router.go(`/trip/${x}`), trip); await d.page.getByRole('button', { name: 'Show the map' }).waitFor(); await still(d.page);
  assert.equal(await home(d), 'here'); assert.equal(await homes(), 1); await d.page.evaluate(() => hands.router.go('/settings')); await still(d.page); await main(d).getByText('Your numbers, goals, maps and recording').waitFor();
  await open(d); await main(d).getByRole('link', { name: 'Say when you can train' }).waitFor(); assert.equal(await homes(), 1); assert.equal(await main(d).getByText('older InFlite').count(), 0); assert.deepEqual(d.errors, []);
});
test('who has rides there has them brought, and isn’t asked to begin afresh meanwhile', { timeout: 90_000 }, async (t) => {
  const d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); const { account } = await join(d, await s.invite(), 'Tom'); assert.deepEqual(await made(account), { made: 1, signed: 1 });
  for (let i = 0; i < 100 && await home(d) === 'older'; i++) await d.page.waitForTimeout(100); // (it's begun a moment after they're here)
  assert.equal(await home(d), 'moving'); await open(d); assert.equal(await main(d).getByRole('link', { name: 'Say when you can train' }).count(), 0); assert.equal(await (await s.db('core')).prepare("SELECT count(*) AS n FROM homes WHERE account = ?1 AND part = 'gen1-fitness'").bind(account).first('n'), 0, 'and it isn’t used here until it has all come'); assert.deepEqual(d.errors, []);
});
