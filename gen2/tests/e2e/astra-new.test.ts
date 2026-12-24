// Somebody new, who joins by a link and has nothing in the older Astra: while MOVES doesn't name Astra they have its pages, and
// once Astra's open to everyone theirs is InFlite 2's own from the first time they go to it. Somebody with a time there stays with it, and
// is offered the move. Their accounts there are the stand-in's (tools/older/astra.mjs).
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import * as astra from '../../tools/older/astra.mjs'; import * as diary from '../../tools/older/diary.mjs'; import * as fitness from '../../tools/older/fitness.mjs'; import type { Area } from '../../tools/older/index.mjs';
import { standIn, type StandIn } from './older.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

let b: Browser, g: StandIn, s: Stack | undefined;
// (Ada's garage there can't be read, which isn't nothing: this one has never been to Astra at all)
before(async () => { [g, b] = await Promise.all([standIn({ diary, fitness: fitness as unknown as Area, astra: astra as unknown as Area }), launch()]); g.state('diary').put('pace', 1e6); g.state('astra').delete('garage/ada'); }, { timeout: 150_000 });
after(async () => { await b?.close(); await s?.stop(); await g?.stop(); });
const lives = (d: Device) => d.page.evaluate(async () => (await hands.data.call('astra.home')).home), main = (d: Device) => d.page.getByRole('main'), /** (its frame, or what's said once it's been tried: the stand-in has none of its pages) */ older = (d: Device) => d.page.locator('iframe.i-fitness-page').or(d.page.getByText(/^Astra (didn’t open|can’t be reached)$/)), three = () => g.asked.filter((x) => /\/api\/fitness\/astra-(setup|road)/.test(x)).length;
const go = async (d: Device, to = '/astra') => { await d.page.evaluate((x) => hands.router.go(x), to); await still(d.page); }, who = async (name: string) => { const d = await device(b, s!); d.page.setDefaultTimeout(20_000); await join(d, await s!.invite(), name); return d; };

test('while Astra isn’t in MOVES: the older pages, and nothing’s asked there or begun', { timeout: 240_000 }, async (t) => {
  s = await stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, vars: { live: { MOVES: '' } } }); t.after(async () => { await s?.stop(); s = undefined; }); const d = await who('Ada'), answered = d.page.waitForResponse((r) => r.url().endsWith('/v2/astra/open')); await go(d); assert.deepEqual(await (await answered).json(), { home: 'older' }); await older(d).first().waitFor({ state: 'attached' }); assert.equal(await lives(d), 'older'); assert.equal(three(), 0); assert.equal(await (await s.db('core')).prepare("SELECT count(*) AS n FROM crossings WHERE area = 'astra'").first('n'), 0); await d.close();
});
test('once it’s open to everyone, as the live site is: hers is here the first time she goes to it, and not before, with nothing offered her to move', { timeout: 240_000 }, async () => {
  s = await stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, vars: { live: { MOVES: 'astra:all' } } }); const d = await who('Ada'); await go(d, '/fitness'); assert.equal(await lives(d), 'older', 'Fitness opens only itself'); assert.equal(await d.page.evaluate(async () => (await hands.data.call('moves.list')).moves.length), 0);
  await go(d); await d.page.getByRole('heading', { name: 'Ride somewhere else today' }).waitFor(); assert.equal(await lives(d), 'here'); assert.equal(await older(d).count(), 0); assert.equal(await main(d).getByText('older InFlite').count(), 0); await go(d, '/astra/times'); await d.page.getByRole('heading', { name: 'Times' }).first().waitFor();
  assert.equal(await d.page.evaluate(async () => (await hands.data.call('moves.list')).moves.some((m) => m.id === 'astra')), false); assert.deepEqual(d.errors, []); await d.close();
});
test('and somebody with a time there keeps the older one, and is offered the move', { timeout: 120_000 }, async () => {
  const d = await who('Tom'); await go(d); await d.page.getByRole('heading', { name: 'Astra has a new home' }).waitFor(); await main(d).getByText('Your rides are saved in Fitness, so move that here first.').waitFor(); assert.equal(await lives(d), 'older'); await d.page.getByRole('button', { name: 'Not now' }).click(); await older(d).first().waitFor({ state: 'attached' }); assert.deepEqual(d.errors, []); await d.close();
});
