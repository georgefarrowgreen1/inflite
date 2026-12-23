import test from 'node:test'; import assert from 'node:assert/strict';
import { testActor, tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { away, climbOf, handlers, lengthOf, metres, twice } from '../src/handlers.ts';
// A router that holds every request to the real one's rules (its handler.js), then goes between the points on roads 1.3 times as long.
function router(o: { wander?: number; outside?: (lon: number, lat: number) => boolean; answer?: () => Response | Promise<Response> } = {}) {
  const asked: { mode: string | null; profile: string; points: [number, number][] }[] = [];
  const fetch = async (r: Request) => {
    const text = await r.text(), f = new URLSearchParams(text), pins = f.get('mode') === 'pins', raw = f.get('lonlats')!.split('|');
    assert.equal(new URL(r.url).pathname, '/route'); assert.equal(new URL(r.url).search, ''); assert.ok(text.length <= 4096); assert.equal([...f].length, pins ? 3 : 2); assert.match(r.headers.get('content-type')!, /^application\/x-www-form-urlencoded/);
    assert.ok(['road-paved', 'road-quiet-paved', 'gravel'].includes(f.get('profile')!)); assert.ok(raw.length >= (pins ? 2 : 5) && raw.length <= 10); for (const p of raw) assert.match(p, /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/);
    const points = raw.map((p) => p.split(',').map(Number) as [number, number]); if (pins) for (let i = 1; i < points.length; i++) assert.notDeepEqual(points[i], points[i - 1]); else assert.deepEqual(points[0], points.at(-1));
    asked.push({ mode: f.get('mode'), profile: f.get('profile')!, points }); if (o.answer) return o.answer();
    const bad = (pins ? points : points.slice(0, 1)).findIndex(([lon, lat]) => o.outside?.(lon, lat)); if (bad >= 0) return Response.json({ error: 'outside_coverage', pointIndex: bad }, { status: 422 });
    // (a zigzag to one side and the other, so that it's longer than a straight line by just that much)
    const w = o.wander ?? 1.3, side = Math.sqrt(w * w - 1) / 2, out: number[][] = [[...points[0]!, 20]];
    for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1]!, points[i]!], k = Math.cos(a[1] * Math.PI / 180), dx = (b[0] - a[0]) * k, dy = b[1] - a[1]; for (let j = 1; j <= 8; j++) { const t = j / 8, s = j % 2 ? side / 4 : 0; out.push([a[0] + (dx * t - dy * s) / k, a[1] + dy * t + dx * s, 20 + (j % 4) * 10]); } }
    return Response.json({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: out } }] });
  };
  return { asked, ...tester('routes', handlers, { ROUTER: { fetch } } satisfies Env) };
}
const ada = testActor(), bath = { lat: 51.3811, lon: -2.359 }, frome = { lat: 51.2308, lon: -2.3203 }, wells = { lat: 51.2094, lon: -2.6474 };

test('a ride through places, in order', async () => {
  const t = router(), r = await t.ok(ada, 'routes.plan', { body: { points: [bath, frome, wells], by: 'quiet' } }), straight = metres([bath.lat, bath.lon], [frome.lat, frome.lon]) + metres([frome.lat, frome.lon], [wells.lat, wells.lon]);
  assert.ok(Math.abs(r.distance / straight - 1.3) < .02, `${r.distance / straight}`); assert.equal(t.asked[0]!.profile, 'road-quiet-paved'); assert.deepEqual(r.line[0], [bath.lat, bath.lon]); assert.deepEqual(r.line.at(-1), [wells.lat, wells.lon]); assert.equal(r.heights.length, r.line.length); assert.ok(r.climb > 0); assert.ok(r.minutes > r.distance / 1000 / 22 * 60); assert.match(r.credit, /OpenStreetMap/);
});
test('more places than the router takes at once are joined end to end', async () => {
  const points = Array.from({ length: 25 }, (_, i) => ({ lat: 51.3 + i * .01, lon: -2.3 - i * .01 })), t = router(), r = await t.ok(ada, 'routes.plan', { body: { points: [points[0]!, ...points] .slice(0, 25) } });
  assert.equal(t.asked.length, 3); for (let i = 1; i < 3; i++) assert.deepEqual(t.asked[i]!.points[0], t.asked[i - 1]!.points.at(-1)); assert.ok(Math.max(...r.line.slice(1).map((p, i) => metres(r.line[i]!, p))) < 1000, 'no gaps');
});
for (const km of [5, 40, 150]) test(`a loop of ${km} km comes back to where it started, at about that length`, async () => {
  const t = router({ wander: 1.55 }), r = await t.ok(ada, 'routes.plan', { body: { points: [bath], loop: km * 1000, by: 'gravel' } }); assert.ok(Math.abs(r.distance / (km * 1000) - 1) < .08, String(r.distance)); assert.deepEqual(r.line[0], r.line.at(-1)); assert.ok(t.asked.length <= 4); assert.equal(t.asked[0]!.mode, null); assert.ok(twice(r.line) < .2);
});
test('what it can’t do, it says, and which place is wrong', async () => {
  const no = async (t: ReturnType<typeof router>, body: unknown) => { const r = await t.call(ada, 'routes.plan', { body }); assert.ok(!r.ok); return r.error; }, france = { lat: 48.85, lon: 2.35 }, off = (lon: number, lat: number) => lat < 50 && lon > 0;
  assert.equal((await no(router(), { points: [bath] })).code, 'bad_request'); assert.equal((await no(router(), { points: [bath, bath] })).code, 'bad_request'); assert.equal((await no(router(), { points: [bath, { lat: 95, lon: 0 }] })).field, 'points.1');
  const e = await no(router({ outside: off }), { points: [bath, bath, france] }); assert.equal(e.code, 'cannot'); assert.equal(e.field, 'points.2', 'counted as they were sent'); assert.match(e.message, /United Kingdom/); assert.equal((await no(router({ outside: off }), { points: [france], loop: 20000 })).field, 'points.0');
  assert.equal((await no(router({ answer: () => Response.json({ error: 'no_route' }, { status: 422 }) }), { points: [bath, wells] })).code, 'cannot');
  for (const answer of [() => Response.json({ error: 'route_unavailable' }, { status: 503 }), () => new Response('<h1>oops</h1>'), () => { throw new Error('gone'); }]) assert.equal((await no(router({ answer }), { points: [bath, wells] })).code, 'source_down');
  const none = await tester('routes', handlers, {} as Env).call(ada, 'routes.plan', { body: { points: [bath, wells] } }); assert.ok(!none.ok && none.error.code === 'source_down');
});
test('climbing ignores the ground data’s noise', () => { assert.equal(climbOf([10, 12, 10, 13, 11, 12]), 0); assert.equal(climbOf([10, 60, 58, 100, 20, 50]), 120); assert.equal(climbOf([]), 0); });
test('twice sees a road ridden there and back', () => { const out = Array.from({ length: 50 }, (_, i): [number, number] => [51.3 + i * .001, -2.3]); assert.ok(twice([...out, ...out.toReversed()]) > .4); assert.ok(lengthOf(out) > 5000); const p = away(bath, 1000, 90); assert.ok(Math.abs(metres([bath.lat, bath.lon], [p.lat, p.lon]) - 1000) < 1); });
test('how it is: whether the router answers, asked for something it needs nothing awake to refuse', async () => {
  const at = async (env: Env) => { const h = await tester('routes', handlers, env).ok(testActor({ via: 'system' }), 'routes.health'); return [h.ok, h.jobs?.map((j) => j.say) ?? []]; }, answers = (status: number) => router({ answer: () => Response.json({}, { status }) }).env;
  const t = router({ outside: () => true }); assert.deepEqual(await at(t.env), [true, []]); assert.deepEqual(t.asked, [{ mode: 'pins', profile: 'road-paved', points: [[0, 0], [1, 1]] }]); assert.deepEqual(await at(answers(429)), [true, []]);
  const down = [false, ['The route planner isn’t answering.']]; for (const env of [answers(500), answers(503), router({ answer: () => { throw new Error('gone'); } }).env]) assert.deepEqual(await at(env), down); assert.deepEqual(await at({}), [true, []], 'there’s none in practice');
});
