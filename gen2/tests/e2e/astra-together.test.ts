// Astra as it'll be once it's open to everyone, with nothing pretended between its parts: two people new to it open it, each finds theirs here,
// and from then on its rooms let them in and they see each other ride. (Each part has its own tests: astra-new, astra-rooms and astra-look)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, tom: Device;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', vars: { live: { MOVES: 'astra:ask' } } }), launch()]); maya = await device(b, s); await join(maya, await s.invite(), 'Maya'); const url = await maya.page.evaluate(async () => (await hands.data.call('invite.make', { body: { role: 'member', friend: true } })).url); tom = await device(b, s); await join(tom, url, 'Tom'); }, { timeout: 150_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** Says where they are on the open road, over and over as a ride does, until the page is told to stop. What came of the way in: 'in' or 'out'. */
const ride = (d: Device) => d.page.evaluate(() => new Promise<string>((done) => { const ws = new WebSocket(location.origin.replace('http', 'ws') + '/v2/astra/world'), at = { t: 'at', paths: 4, volcano: true, edge: 0, s: 5, dir: 1, speed: 9, pick: 0 }; let n = 0, session: unknown; ws.onerror = () => done('out');
  ws.onmessage = (m) => { const x = JSON.parse(m.data as string) as { t: string; session?: unknown }; if (x.t === 'at') { session ??= x.session; done('in'); } }; ws.onopen = () => { ws.send(JSON.stringify({ ...at, n: ++n, op: 'join' })); setInterval(() => { if (session !== undefined && ws.readyState === 1) ws.send(JSON.stringify({ ...at, n: ++n, op: 'move', session })); }, 1000); }; }));
const go = async (d: Device, to: string) => { await d.page.evaluate((x) => hands.router.go(x), to); await still(d.page); }, lives = (d: Device) => d.page.evaluate(async () => (await hands.data.call('astra.home')).home);

test('two people new to Astra open it, and one sees the other riding', { timeout: 240_000 }, async () => {
  for (const d of [maya, tom]) { d.page.setDefaultTimeout(20_000); assert.equal(await lives(d), 'older'); assert.equal(await ride(d), 'out', 'no way in to the rooms before it’s theirs'); }
  // (Fitness is asked for first, as a ride is saved there: opening Astra opens both)
  for (const d of [maya, tom]) { await go(d, '/astra'); await d.page.getByRole('heading', { name: 'Ride somewhere else today' }).waitFor(); assert.equal(await lives(d), 'here'); assert.equal(await d.page.evaluate(async () => (await hands.data.call('fitness.get')).home), 'here'); }
  assert.equal(await ride(tom), 'in'); await maya.page.reload(); await maya.page.waitForFunction(() => !!globalThis.hands && hands.data.state.value !== 'opening'); await go(maya, '/astra');
  // (who she rides with was last asked before he'd opened his. A room asks again after half a minute, and her page each half a minute)
  const now = maya.page.getByRole('main'); await now.getByText('Riding now').waitFor({ timeout: 90_000 }); await now.getByText('Tom', { exact: true }).first().waitFor(); assert.equal(await ride(maya), 'in'); for (const d of [maya, tom]) assert.deepEqual(d.errors, []);
});
