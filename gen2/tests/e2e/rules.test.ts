// The rule that keeps rides dry and clear of the day, in a real browser: a ride that runs into something is moved, Day says into
// what, and Undo is final; and its screen speaks of the older InFlite's rule only while that one may still be going.
//
//   SHOTS=<folder> node --no-warnings --test tests/e2e/rules.test.ts     leaves the photographs there
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import type { Actor, NewItem, ServiceBinding } from '@inflite/contract'; import { launch } from '../../tools/browser.mjs'; import { SIZES, look, still } from '../../tools/shots.mjs';
import { addDays, dayAt, instantOn } from '../../app/src/parts/words.ts'; import { HOME, ZONE, outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';

let s: Stack, b: Browser, c: Scene, p: Page; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'rules-')), LABEL = 'Keep rides dry and clear of your day', BOTH = [['a phone', 'phone'], ['a wide screen', 'wide']] as const;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(10_000); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const go = async (to: string) => { await p.goto(to); await still(p); }, get = async (id: string) => (await c.maya.ok('items.get', `/v2/items/${id}`)).item, remove = async (id: string) => { await c.maya.ok('items.remove', `/v2/items/${id}?version=${(await get(id)).version}`, { method: 'DELETE' }); };
/** What core does by the clock, now. */
const rules = async () => { const actor: Actor = { account: c.maya.account, name: c.maya.name, role: 'owner', via: 'system', access: 'clock', scopes: '*', fresh: false, zone: ZONE, home: HOME }, r = await (await s.mf.getWorker('core') as unknown as ServiceBinding).call({ route: 'rules.run', actor, params: {}, query: {}, body: undefined, request: 'req_clock', origin: '' } as unknown as Parameters<ServiceBinding['call']>[0]); assert.ok(r.ok); };

for (const [where, at] of BOTH) test(`a ride that runs into something is moved, Day says into what, and Undo puts it back for good, on ${where}`, { timeout: 60_000 }, async () => {
  const day = addDays(dayAt(ZONE, Date.now()), 1), on = (t: string) => instantOn(ZONE, day, t), title = `Hill repeats on ${where}`, ride = await c.maya.make({ type: 'activity', title, starts: on('12:00'), data: { sport: 'ride', planned: true, minutes: 30 } } as NewItem), visit = await c.maya.make({ type: 'event', title: 'Boiler service', starts: on('12:15'), ends: on('12:45'), data: {} } as NewItem);
  await rules(); const moved = await get(ride.id); assert.notEqual(moved.starts, on('12:00')); assert.equal(dayAt(ZONE, moved.starts!), day); await p.setViewportSize(SIZES[at]); await go(`/day/${day}`); const line = p.locator(`[data-day="${day}"] .i-moment`, { hasText: title }); await line.getByText('It overlapped Boiler service.', { exact: false }).waitFor(); await line.scrollIntoViewIfNeeded(); assert.deepEqual(await look(p, `rules-day-${at}`, out), []); await p.setViewportSize(SIZES[at]);
  await line.getByRole('link').first().click(); await p.locator('#pane .i-changed').getByRole('button', { name: 'Undo', exact: true }).click(); for (let i = 0; i < 160 && (await get(ride.id)).starts !== on('12:00'); i++) await p.waitForTimeout(50); await rules(); assert.equal((await get(ride.id)).starts, on('12:00'), 'and it isn’t moved again'); await remove(ride.id); await remove(visit.id);
});
test('the older InFlite’s rule is spoken of while it may still be going, and not once their calendar lives here', { timeout: 60_000 }, async () => {
  await p.setViewportSize(SIZES.phone); await go('/settings/rules'); const pane = p.locator('#pane'), theirs = pane.getByText(/The older InFlite has a rule for this too/), off = pane.getByText(/has been turned off, so that a ride’s only moved once/), shows = async () => { await pane.getByRole('radiogroup', { name: LABEL }).waitFor(); await still(p); return [await theirs.count(), await off.count()]; };
  assert.deepEqual(await shows(), [0, 0], 'someone who never had it'); await pane.getByText(/or that runs into something else, to a dry, free time the same day/).waitFor();
  let state = 'offered', mode = 'quiet'; await p.route('**/v2/me', async (r) => { const x = await r.fetch(), me = await x.json(); await r.fulfill({ response: x, json: { ...me, has: { ...me.has, gen1: true } } }); }); await p.route('**/v2/moves', (r) => r.fulfill({ json: { moves: [{ id: 'diary', state, canGoBack: state === 'moved', parts: [{ id: 'gen1-calendar', name: 'Calendar', state, late: 0, held: 0 }], left: [] }] } }));
  await p.route('**/v2/rules', async (r) => { const x = await r.fetch(), all = await x.json(); await r.fulfill({ response: x, json: { rules: all.rules.map((y: { id: string }) => y.id === 'ride-weather' ? { ...y, mode } : y) } }); });
  await go('/settings/rules'); await theirs.waitFor(); assert.deepEqual(await shows(), [1, 0], 'not moved'); assert.deepEqual(await look(p, 'rules-theirs', out), []); await p.setViewportSize(SIZES.phone);
  state = 'moved'; await go('/settings/rules'); await theirs.waitFor({ state: 'detached' }); assert.deepEqual(await shows(), [0, 0], 'moved, and ours is quiet'); assert.deepEqual(await look(p, 'rules-moved', out), []); await p.setViewportSize(SIZES.phone);
  mode = 'do'; await go('/settings/rules'); await off.waitFor(); assert.deepEqual(await shows(), [0, 1], 'moved, and ours is on'); for (const x of ['me', 'moves', 'rules']) await p.unroute(`**/v2/${x}`);
});
