// The weather along a way: a day's hours at up to six places, asked for as few times as will do, and what's told when some of it can't be had.
import { test, type TestContext } from 'node:test'; import assert from 'node:assert/strict';
import { routes, type Actor } from '@inflite/contract'; import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { alongViews } from '../src/views/along.ts'; import { addDays } from '../src/views/when.ts'; import { warningViews } from '../src/weather/warnings.ts';
import { encode } from '@inflite/fit/route/line.ts';
import { ada, ctx, envWith, maya, meteo, online } from './scene.ts';

const Z = 'Europe/London', NOW = '2026-12-23T08:20:00Z', TODAY = '2026-12-23', FORECAST = 'api.open-meteo.com';
/** Along the coast, each its own square of the forecast. */
const spots = (n: number) => Array.from({ length: n }, (_, i) => ({ lat: 50.8 + i * .1, lon: -.1 }));
const along = async (env: Env, body: { day: string; spots: { lat: number; lon: number }[] }, now = NOW, actor: Actor = ada) => routes['routes.along'].output.parse(await alongViews['routes.along']({ ...ctx(env, actor, now), body, params: {}, query: {} } as never));
const sky = (from = addDays(TODAY, -1), zone = Z, o = {}) => (u: URL): unknown => u.hostname === FORECAST ? meteo(zone, from, 17, o) : undefined;
const forecasts = (asked: string[]) => asked.filter((u) => u.includes(FORECAST)).map((u) => { const q = new URL(u).searchParams; return `${q.get('latitude')},${q.get('longitude')}`; });
const quiet = async <T>(run: () => Promise<T>) => { const was = console.error; console.error = () => {}; try { return await run(); } finally { console.error = was; } };
const warn = (id: string, o: object = {}) => ({ id, title: 'Wind warning', level: 'yellow', from: '2026-12-24T06:00:00.000Z', to: '2026-12-24T18:00:00.000Z', issuer: 'Met Office', url: 'https://weather.example/w', areas: [[50.8, -.2, 50.9, -.2, 50.9, 0]], ...o });
/** Stands where Weather's own route is, `weather.warnings`: what it says for each latitude, or nothing at all. */
const warned = (t: TestContext, by: (lat: number) => object[] | null) => { const asked: number[] = [], real = warningViews['weather.warnings']; t.after(() => { warningViews['weather.warnings'] = real; }); warningViews['weather.warnings'] = (async (c: { query: { lat: number } }) => { asked.push(c.query.lat); const warnings = by(c.query.lat); if (!warnings) throw new Error('down'); return { warnings, checked: true, covered: true }; }) as never; return asked; };

test('a day’s hours at each place, in the order they were asked, with when it’s light', async () => {
  await online((u) => sky(undefined, Z, { temp: (h: number) => Number(u.searchParams.get('latitude')) > 50.85 ? 20 : h })(u), async (asked) => {
    const r = await along(envWith(), { day: '2026-12-25', spots: spots(2) }); assert.deepEqual(forecasts(asked), ['50.80,-0.10', '50.90,-0.10']);
    assert.deepEqual([r.day, r.zone, r.until, r.credit, r.updated], ['2026-12-25', Z, '2027-01-07', 'Weather by Open-Meteo.com', '2026-12-23T08:20:00.000Z']);
    assert.equal(r.spots.length, 2); for (const s of r.spots) { assert.equal(s.hours.length, 24); assert.equal(s.hours[0]!.at, '2026-12-25T00:00:00.000Z'); assert.equal(s.hours[23]!.time, '23:00'); assert.deepEqual([s.rise, s.set], ['2026-12-25T08:00:00.000Z', '2026-12-25T16:00:00.000Z']); }
    assert.equal(r.spots[0]!.hours[9]!.temp, 9); assert.equal(r.spots[1]!.hours[9]!.temp, 20); const h = r.spots[0]!.hours[9]!; assert.deepEqual([h.wind, h.gust, h.dir, h.chance], [12, 20, 220, 5]);
  });
});
test('places in one square of the forecast ask once, and so does anyone who asks again', async () => {
  await online(sky(), async (asked) => {
    const env = envWith(), body = { day: TODAY, spots: [{ lat: 50.801, lon: -.101 }, { lat: 50.81, lon: -.09 }, { lat: 50.9, lon: -.1 }, { lat: 50.799, lon: -.1 }] };
    const r = await along(env, body); assert.equal(forecasts(asked).length, 2); assert.deepEqual(r.spots.map((s) => s.hours.length), [24, 24, 24, 24]); await along(env, body, NOW, maya); assert.equal(forecasts(asked).length, 2, 'kept for half an hour, whoever asks');
  });
});
test('where they ride is only ever told to within a few kilometres', async () => {
  await online(sky(), async (asked) => { await along(envWith(), { day: TODAY, spots: [{ lat: 50.81234, lon: -.12345 }] }); assert.doesNotMatch(asked.join(' '), /81234|12345/); });
});
test('all of a way is put right by what’s usually wrong where it starts, or none of it is', async () => {
  await online(sky(undefined, Z, { temp: () => 10 }), async () => { const by = (n: number) => JSON.stringify({ by: { temp: Array(8).fill(n), wind: 1 } }), temps = async (kept: [lat: string, n: number][], from = spots(3)) => { const env = envWith(); for (const [lat, n] of kept) await env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3)').bind(`record:${lat},-0.10`, by(n), Date.parse(NOW) + 864e5).run(); return (await along(env, { day: '2026-12-25', spots: from })).spots.map((s) => s.hours[9]!.temp); };
    assert.deepEqual(await temps([['50.80', 2], ['50.90', -3]]), [8, 8, 8]); assert.deepEqual(await temps([['50.90', -3]]), [10, 10, 10], 'the start has none'); });
});
test('today is the whole day, and tells the same story for this hour as the weather screen', async () => {
  await online(sky(undefined, Z, { temp: (h: number) => h }), async () => { const { hours } = (await along(envWith(), { day: TODAY, spots: spots(1) })).spots[0]!; assert.equal(hours.length, 24); assert.deepEqual(['07:00', '08:00', '09:00'].map((t) => hours.find((h) => h.time === t)!.temp), [7, 12, 9], 'what’s measured now, for the hour it is'); });
});
test('a place that doesn’t answer has no hours, and the rest are told', async () => {
  await online((u) => u.searchParams.get('latitude') === '50.80' ? undefined : sky()(u), async () => { const r = await along(envWith(), { day: TODAY, spots: spots(3) }); assert.deepEqual(r.spots.map((s) => s.hours.length), [0, 24, 24]); assert.deepEqual(r.spots[0], { hours: [] }); assert.deepEqual([r.zone, r.until], [Z, '2027-01-07'], 'by one that did'); });
});
test('a place that sends nonsense is like one that didn’t answer', async () => {
  await online((u) => u.searchParams.get('latitude') === '50.90' ? new Response('<html>', { status: 200 }) : sky()(u), async () => { assert.deepEqual((await quiet(() => along(envWith(), { day: TODAY, spots: spots(2) }))).spots.map((s) => s.hours.length), [24, 0]); });
});
test('one whose answer has no days in it doesn’t take the others with it', async () => {
  await online((u) => { const j = sky()(u); return u.searchParams.get('latitude') === '50.80' && j ? { ...j as object, daily: {} } : j; }, async () => { const r = await along(envWith(), { day: TODAY, spots: spots(2) }); assert.deepEqual([r.until, r.spots.map((s) => s.hours.length), 'rise' in r.spots[0]!], ['2027-01-07', [24, 24], false]); });
});
test('none of them answering is refused, in words', async () => {
  await online(() => undefined, async () => { await assert.rejects(along(envWith(), { day: TODAY, spots: spots(2) }), (e: { code: string; message: string }) => { assert.equal(e.code, 'source_down'); assert.match(e.message, /forecast isn’t answering/); return true; }); });
});
test('the forecast’s own age is given: the oldest of what’s told', async () => {
  const env = envWith(), later = '2026-12-23T08:40:00Z';
  await online(sky(), async () => { await along(env, { day: TODAY, spots: spots(1) }); assert.equal((await along(env, { day: TODAY, spots: spots(2) }, later)).updated, '2026-12-23T08:20:00.000Z'); });
});
test('the last day there’s a forecast for is told, and a day past it has none', async () => {
  await online(sky(), async () => {
    const env = envWith(), last = await along(env, { day: '2027-01-07', spots: spots(1) }); assert.equal(last.spots[0]!.hours.length, 24); assert.equal(last.until, '2027-01-07');
    const past = await along(env, { day: '2027-01-08', spots: spots(2) }); assert.deepEqual([past.spots, past.warnings, past.until, past.day], [[], [], '2027-01-07', '2027-01-08']);
    assert.deepEqual((await along(env, { day: '2026-12-01', spots: spots(2) })).spots, [], 'nor has one long gone');
  });
});
test('a day the clocks change has the hours it has', async () => {
  await online(sky('2026-10-23'), async () => { const s = (await along(envWith(), { day: '2026-10-25', spots: spots(1) }, '2026-10-24T09:00:00Z')).spots[0]!; assert.equal(s.hours.length, 25); assert.equal(s.hours.filter((h) => h.time === '01:00').length, 2); assert.equal(new Set(s.hours.map((h) => h.at)).size, 25); });
  await online(sky('2027-03-26'), async () => { const s = (await along(envWith(), { day: '2027-03-28', spots: spots(1) }, '2027-03-27T09:00:00Z')).spots[0]!; assert.equal(s.hours.length, 23); assert.equal(s.hours[0]!.at, '2027-03-28T00:00:00.000Z'); assert.ok(!s.hours.some((h) => h.time === '01:00')); });
});
test('it’s the day where the way is, not where they are', async () => {
  await online(sky(undefined, 'America/New_York'), async () => { const r = await along(envWith(), { day: '2026-12-24', spots: [{ lat: 40.7, lon: -74 }] }); assert.equal(r.zone, 'America/New_York'); assert.equal(r.spots[0]!.hours[0]!.at, '2026-12-24T05:00:00.000Z'); });
});

/* ---- official warnings ---- */
test('warnings for the start, the furthest place and the end, each told once with where it covers, the worst first', async (t) => {
  const asked = warned(t, (lat) => lat === 50.8 ? [warn('w1')] : lat === 51.1 ? [warn('w1'), warn('s1', { title: 'Snow warning', level: 'amber', from: '2026-12-24T12:00:00.000Z' })] : lat === 50.9 ? [warn('f1', { title: 'Flood alert', from: '2026-12-22T06:00:00.000Z', to: undefined })] : [warn('h1', { level: 'red' })]);
  await online(sky(), async () => { const r = await along(envWith(), { day: '2026-12-24', spots: [50.8, 51, 51.1, 51, 50.9].map((lat) => ({ lat, lon: -.1 })) }); assert.deepEqual(asked, [50.8, 51.1, 50.9]); assert.deepEqual(r.warnings.map((x) => [x.id, x.level]), [['s1', 'amber'], ['f1', 'yellow'], ['w1', 'yellow']]); assert.deepEqual(r.warnings[2], warn('w1')); });
});
test('round and back to the start, its warnings are asked for once there', async (t) => { const asked = warned(t, () => []); await online(sky(), async () => { await along(envWith(), { day: '2026-12-24', spots: [50.8, 51, 50.8].map((lat) => ({ lat, lon: -.1 })) }); assert.deepEqual(asked, [50.8, 51]); }); });
test('only those in force that day', async (t) => {
  warned(t, () => [warn('all'), warn('next', { from: '2026-12-25T00:00:00.000Z', to: '2026-12-25T10:00:00.000Z' }), warn('before', { from: '2026-12-23T20:00:00.000Z', to: '2026-12-24T00:00:00.000Z' }), warn('into', { from: '2026-12-23T20:00:00.000Z', to: '2026-12-24T00:30:00.000Z' }), warn('open', { from: '2026-12-22T20:00:00.000Z', to: undefined })]);
  await online(sky(), async () => { assert.deepEqual((await along(envWith(), { day: '2026-12-24', spots: spots(1) })).warnings.map((x) => x.id).sort(), ['all', 'into', 'open']); });
});
test('warnings that can’t be had at one place don’t take the others with them, or the forecast', async (t) => {
  warned(t, (lat) => lat === 50.8 ? null : [warn('w1')]); await online(sky(), async () => { const r = await quiet(() => along(envWith(), { day: '2026-12-24', spots: spots(2) })); assert.deepEqual([r.warnings.map((w) => w.id), r.spots.length], [['w1'], 2]); });
});

test('only someone signed in, and from one place to six', async () => {
  const s = tester('core', alongViews as unknown as Handlers<'core', Env>, envWith()), body = { day: TODAY, spots: spots(1) };
  await online(sky(), async () => { assert.equal((await s.raw(null, 'routes.along', { body } as never)).status, 401); assert.equal((await s.raw(ada, 'routes.along', { body } as never)).status, 200); });
  for (const [n, ok] of [[0, false], [1, true], [6, true], [7, false]] as const) assert.equal(routes['routes.along'].body!.safeParse({ day: TODAY, spots: spots(n) }).success, ok, `${n}`); assert.equal('scope' in routes['routes.along'] && routes['routes.along'].scope !== undefined, false, 'no key or app may ask where somebody rides');
});
test('what someone would meet on a way is how it blows on them, and never where', async () => {
  const ride = async (lines: [number, number][][], starts = '2026-12-25T09:00:00Z') => routes['routes.sky'].output.parse(await alongViews['routes.sky']({ ...ctx(envWith(), ada, NOW), body: { starts, zone: Z, ways: lines.map((l) => ({ line: encode(l), distance: 22000, minutes: 60 })) }, params: {}, query: {} } as never)).ways, up = Array.from({ length: 21 }, (_, i): [number, number] => [50.8 + i * .01, -.1]), down = [...up].reverse();
  // (it blows from the south-west, so going north it's behind and coming south it's against)
  await online(sky(undefined, Z, { temp: (h: number) => h }), async (asked) => {
    const [north, south] = await ride([up, down]); assert.deepEqual([north!.wind, north!.gust, north!.whole, north!.rain], [12, 20, true, 'none']); assert.deepEqual([north!.low, north!.high], [9, 10]); assert.ok(north!.far.behind > 20000, JSON.stringify(north)); assert.equal(north!.far.against, 0); assert.ok(south!.far.against > 20000); assert.ok(north!.home < 0 && south!.home > 0); assert.equal(north!.blows.at(-1)!.is, 'behind');
    assert.doesNotMatch(JSON.stringify([north, south]), /50\.|-0\.1/); assert.equal(new Set(forecasts(asked)).size, forecasts(asked).length || 0); assert.deepEqual(await ride([up], '2027-06-01T09:00:00Z'), [null], 'too far off to say');
  });
  await online((u) => u.hostname === FORECAST ? new Error('down') : undefined, async () => { assert.deepEqual(await quiet(() => ride([up])), [null]); });
});
