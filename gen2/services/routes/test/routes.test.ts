// The older way in, for an app that's been left open: 2.0's shape, from the same search.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tester } from '@inflite/server/testing.ts'; import { apart, lengthOf, type Point } from '@inflite/fit/route/line.ts';
import { handlers } from '../src/handlers.ts'; import { qualityOf } from '../src/choose.ts'; import { TRACK, mapOf } from './made.ts'; import { ada, bath, frome, planner, wells } from './stand.ts';
const at = (p: { lat: number; lon: number }): Point => [p.lat, p.lon], t = planner();

test('a ride through places, in order', async () => {
  const r = await t.ok(ada, 'routes.plan', { body: { points: [bath, frome, wells], by: 'quiet' } }), straight = apart(at(bath), at(frome)) + apart(at(frome), at(wells));
  assert.ok(r.distance > straight && r.distance < straight * 1.6, `${r.distance / straight}`); assert.ok(apart(r.line[0]!, at(bath)) < 250); assert.ok(apart(r.line.at(-1)!, at(wells)) < 250); assert.equal(r.heights.length, r.line.length); assert.ok(r.climb > 0); assert.ok(r.minutes > r.distance / 1000 / 22 * 60); assert.match(r.credit, /OpenStreetMap/); assert.ok(Math.max(...r.line.slice(1).map((p, i) => apart(r.line[i]!, p))) < 1000, 'no gaps');
});
test('its answer, to the letter: every point the map has, a height for each, and nothing it hasn’t', async () => {
  const files = mapOf([{ at: [-.3, 51.45], high: 20 }, { at: [-.29, 51.452], high: 31 }], [{ a: 0, b: 1, is: TRACK, by: [[-.297123, 51.451234], [-.295, 51.45]] }]), r = await planner({ files }).ok(ada, 'routes.plan', { body: { points: [{ lat: 51.45, lon: -.3 }, { lat: 51.452, lon: -.29 }], by: 'gravel' } });
  assert.equal(JSON.stringify(r), '{"distance":855,"climb":11,"minutes":8,"line":[[51.45,-0.3],[51.451234,-0.297123],[51.45,-0.295],[51.452,-0.29]],"heights":[20,23.1,25.7,31],"credit":"© OpenStreetMap contributors"}');
});
for (const km of [3, 5, 40]) test(`a loop of ${km} km comes back to where it started, at about that length`, async () => {
  const r = await t.ok(ada, 'routes.plan', { body: { points: [bath], loop: km * 1000 + .4, by: 'gravel' } }); assert.ok(Math.abs(r.distance / (km * 1000) - 1) < .1, String(r.distance)); assert.ok(apart(r.line[0]!, r.line.at(-1)!) < 25); assert.ok(qualityOf(r.line.map(([lat, lon]) => [lon, lat])).overlap < .3); assert.ok(lengthOf(r.line) > 0);
});
test('what it can’t do, it says, and which place is wrong', async () => {
  const no = async (body: unknown, p = t) => { const r = await p.call(ada, 'routes.plan', { body }); assert.ok(!r.ok); return r.error; }, france = { lat: 48.85, lon: 2.35 };
  assert.equal((await no({ points: [bath] })).code, 'bad_request'); assert.equal((await no({ points: [bath, bath] })).code, 'bad_request'); assert.equal((await no({ points: [bath, { lat: 95, lon: 0 }] })).field, 'points.1');
  const e = await no({ points: [bath, bath, france] }); assert.equal(e.code, 'cannot'); assert.equal(e.field, 'points.2', 'counted as they were sent'); assert.match(e.message, /United Kingdom/); assert.equal((await no({ points: [france], loop: 20000 })).field, 'points.0'); assert.equal((await no({ points: [bath, bath, { lat: 52.2, lon: -2.4 }] })).field, 'points.2');
  assert.equal((await no({ points: [bath, wells] }, planner({ env: { ROADS: { fetch: async () => new Response('<h1>oops</h1>') } } }))).code, 'source_down'); const none = await tester('routes', handlers, {}).call(ada, 'routes.plan', { body: { points: [bath, wells] } }); assert.ok(!none.ok && none.error.code === 'source_down');
});
