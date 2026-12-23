// The older way in, for an app that's been left open: today's shape, from the same search.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tester } from '@inflite/server/testing.ts'; import { apart, lengthOf, type Point } from '@inflite/fit/route/line.ts';
import { handlers } from '../src/handlers.ts'; import { qualityOf } from '../src/choose.ts'; import type { LonLat } from '../src/lonlat.ts'; import { TRACK, ada, answer, bath, drawn, frome, nowhere, router, wells } from './stand.ts';
const at = (p: { lat: number; lon: number }): Point => [p.lat, p.lon];

test('a ride through places, in order', async () => {
  const t = router(), r = await t.ok(ada, 'routes.plan', { body: { points: [bath, frome, wells], by: 'quiet' } }), straight = apart(at(bath), at(frome)) + apart(at(frome), at(wells));
  assert.ok(Math.abs(r.distance / straight - 1.3) < .02, `${r.distance / straight}`); assert.equal(t.asked[0]!.profile, 'road-quiet-paved'); assert.deepEqual(r.line[0], at(bath)); assert.deepEqual(r.line.at(-1), at(wells)); assert.equal(r.heights.length, r.line.length); assert.ok(r.climb > 0); assert.ok(r.minutes > r.distance / 1000 / 22 * 60); assert.match(r.credit, /OpenStreetMap/);
});
test('its answer, to the letter: every point the router gave, a height for each, and nothing it didn’t have', async () => {
  const coords: LonLat[] = [[-.3, 51.45, 20], [-.297123, 51.451234, 24.06], [-.295, 51.45], [-.29, 51.452, 31]], r = await router({ answer: () => answer(drawn(coords, [[900, TRACK]], [[1, 2, 0, 0, 0]])) }).ok(ada, 'routes.plan', { body: { points: [{ lat: 51.45, lon: -.3 }, { lat: 51.452, lon: -.29 }], by: 'gravel' } });
  assert.equal(JSON.stringify(r), '{"distance":855,"climb":11,"minutes":8,"line":[[51.45,-0.3],[51.451234,-0.297123],[51.45,-0.295],[51.452,-0.29]],"heights":[20,24.1,24.1,31],"credit":"© OpenStreetMap contributors. Routes by BRouter."}');
});
test('more places than the router takes at once are joined end to end', async () => {
  const points = Array.from({ length: 25 }, (_, i) => ({ lat: 51.3 + i * .01, lon: -2.3 - i * .01 })), t = router(), r = await t.ok(ada, 'routes.plan', { body: { points: [points[0]!, ...points].slice(0, 25) } });
  assert.equal(t.asked.length, 3); for (let i = 1; i < 3; i++) assert.deepEqual(t.asked[i]!.points[0], t.asked[i - 1]!.points.at(-1)); assert.ok(Math.max(...r.line.slice(1).map((p, i) => apart(r.line[i]!, p))) < 1000, 'no gaps');
});
for (const km of [3, 5, 40, 150]) test(`a loop of ${km} km comes back to where it started, at about that length`, async () => {
  const t = router({ wander: 1.55, tags: TRACK }), r = await t.ok(ada, 'routes.plan', { body: { points: [bath], loop: km * 1000 + .4, by: 'gravel' } }); assert.ok(Math.abs(r.distance / (km * 1000) - 1) < .1, String(r.distance)); assert.deepEqual(r.line[0], r.line.at(-1)); assert.ok(t.asked.length <= 9); assert.ok(!t.asked[0]!.pins); assert.ok(qualityOf(r.line.map(([lat, lon]) => [lon, lat])).overlap < .2); assert.ok(lengthOf(r.line) > 0);
});
test('what it can’t do, it says, and which place is wrong', async () => {
  const no = async (t: ReturnType<typeof router>, body: unknown) => { const r = await t.call(ada, 'routes.plan', { body }); assert.ok(!r.ok); return r.error; }, france = { lat: 48.85, lon: 2.35 };
  assert.equal((await no(router(), { points: [bath] })).code, 'bad_request'); assert.equal((await no(router(), { points: [bath, bath] })).code, 'bad_request'); assert.equal((await no(router(), { points: [bath, { lat: 95, lon: 0 }] })).field, 'points.1');
  const e = await no(router(), { points: [bath, bath, france] }); assert.equal(e.code, 'cannot'); assert.equal(e.field, 'points.2', 'counted as they were sent'); assert.match(e.message, /United Kingdom/); assert.equal((await no(router(), { points: [france], loop: 20000 })).field, 'points.0'); assert.equal((await no(router({ answer: () => nowhere(1) }), { points: [bath, bath, wells] })).field, 'points.2');
  assert.equal((await no(router({ answer: () => nowhere() }), { points: [bath, wells] })).code, 'cannot');
  for (const reply of [() => Response.json({ error: 'route_unavailable' }, { status: 503 }), () => new Response('<h1>oops</h1>'), () => { throw new Error('gone'); }]) assert.equal((await no(router({ answer: reply }), { points: [bath, wells] })).code, 'source_down');
  const none = await tester('routes', handlers, {}).call(ada, 'routes.plan', { body: { points: [bath, wells] } }); assert.ok(!none.ok && none.error.code === 'source_down');
});
