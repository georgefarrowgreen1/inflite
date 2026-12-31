// After somebody's training has moved, for as long as their Garmin or Strava is connected only in the first generation: it goes on fetching what they
// give it, and nobody opens its page to read it. With its own Fitness, and a Garmin that's pretended (tools/gen1.mjs). It needs a running
// first generation (see gen1.test.ts); services/core/test/carry-waiting.test.ts has the rest of it, with a stand-in for both.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts'; import type {} from './hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null; let s: Stack, b: Browser, d: Device;
before(async () => { if (!skip) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { live: { MOVES: 'fitness:ask' } } }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** Asked there as its own page asks. */
async function there<T>(path: string, method = 'GET', body?: object): Promise<T> { const p = g!.member, r = await fetch(`http://127.0.0.1:${g!.ports.ifl}/api/fitness/${path}`, { method, headers: { cookie: p.cookie, origin: g!.hub, 'x-inflite': '1', 'x-inflite-owner': p.id, 'x-inflite-route-owner': p.id, 'x-forwarded-for': p.ip, ...body ? { 'content-type': 'application/json' } : {} }, ...body ? { body: JSON.stringify(body) } : {} }), text = await r.text(); assert.equal(r.status, 200, `${path}: ${text}`); return JSON.parse(text) as T; }
interface Them { acts: { id: string; name: string; sum: { secs?: number } }[]; garmin: { on: boolean; waiting?: { id: string }[] } }
const until = async (state: string) => { let m; for (let i = 0; i < 400; i++) { m = await d.page.evaluate(async () => (await hands.data.call('moves.list')).moves.find((x) => x.id === 'fitness')); if (m?.state === state) return m; await new Promise((f) => setTimeout(f, 250)); } throw new Error(`It’s ${JSON.stringify(m)}, not ${state}`); };
const start = (step: 'copy' | 'switch' | 'again') => d.page.evaluate(async (step) => { await hands.data.call('moves.start', { params: { id: 'fitness' }, body: { step } as never }); }, step);

test('every ride their Garmin gives the first one comes here, though they never open it, more of them than it names at once; and it has them all still', { skip, timeout: 540_000 }, async () => {
  d = await device(b, s); await d.context.addCookies([{ name: 'account', value: await signInThere(g!, g!.member), url: s.url }]); await d.page.evaluate(async () => { await hands.session.carryOn(); }); const core = await s.db('core'), me = await d.page.evaluate(async () => (await hands.data.call('me.get')).account);
  await start('copy'); await until('waiting'); await start('switch'); await until('moved');
  // (as its own clock fetches them, twenty-five at a time)
  await there('garmin', 'POST', { key: 'test-garmin-personal-api-key' }); for (let i = 0; i < 3; i++) await there('garmin/fetch', 'POST', { force: true }); const at = await there<Them>('me'); assert.equal(at.garmin.waiting!.length, 50); assert.equal(at.acts.filter((a) => a.id.startsWith('g')).length, 0);
  const rides = async () => (await core.prepare("SELECT s.ref FROM fit_sources s JOIN items i ON i.id = s.item WHERE s.account = ?1 AND s.source = 'garmin' AND i.deleted IS NULL").bind(me).all<{ ref: string }>()).results.length, look = async () => { await core.prepare("UPDATE crossings SET looked = 0 WHERE account = ?1 AND area = 'fitness'").bind(me).run(); await start('again'); };
  for (let i = 0; i < 90 && await rides() < 56; i++) { if (i % 6 === 0) await look(); await new Promise((f) => setTimeout(f, 2500)); } assert.equal(await rides(), 56);
  // (they're still being handed over there one at a time, and it reads its own list and what's waiting apart: one that goes between the two is in neither for that look. One that's lost stays lost, however often it's asked)
  let now = await there<Them>('me'); const its = () => now.acts.filter((a) => a.id.startsWith('g')); for (let i = 0; i < 10 && its().length + now.garmin.waiting!.length !== 56; i++) { await new Promise((f) => setTimeout(f, 500)); now = await there<Them>('me'); }
  const own = its(); assert.equal(own.length + now.garmin.waiting!.length, 56, `${own.length} in its own list, ${now.garmin.waiting!.length} waiting`); assert.ok(own.length >= 6 && own.every((a) => a.name.startsWith('By the watch') && a.sum.secs! >= 290)); assert.deepEqual(d.errors, []);
});
