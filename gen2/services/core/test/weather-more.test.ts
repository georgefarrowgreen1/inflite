// What Weather shows beside the forecast: how sure it is, the air, the sea, the next few hours by the quarter, and where a warning came from.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts';
import { agree, airOf, sayHours, seaOf, shape, weatherViews } from '../src/views/weather.ts';
import { addDays, dayAt, startOf } from '../src/views/when.ts';
import { alert, box, feeds, flood } from './feeds.ts';
import { ada, add, envWith, gen1, maya, meteo, online } from './scene.ts';
const ZONE = 'Europe/London', core = (env: Env) => tester('core', weatherViews as unknown as Handlers<'core', Env>, env), today = () => dayAt(ZONE, Date.now()), HOUR = 36e5, iso = (t: number) => new Date(t).toISOString();
const sky = () => ({ ...meteo(ZONE, addDays(today(), -1), 17), minutely_15: { time: Array.from({ length: 20 }, (_, i) => Math.floor(Date.now() / 9e5) * 900 + i * 900), precipitation: Array.from({ length: 20 }, (_, i) => i === 3 ? .4 : 0), weather_code: Array.from({ length: 20 }, () => 61) } });
const names = ['ecmwf_ifs', 'ukmo_seamless', 'gfs_seamless', 'icon_seamless'];
const said = (days: [number, number][][], from = today()) => ({ timezone: ZONE, daily: { time: days.map((_, i) => startOf(ZONE, addDays(from, i)) / 1000), ...Object.fromEntries(names.flatMap((m, k) => [[`temperature_2m_max_${m}`, days.map((d) => d[k]?.[0] ?? null)], [`precipitation_sum_${m}`, days.map((d) => d[k]?.[1] ?? null)]])) } });
const air = (index: number | null, grass = 0) => ({ current: { european_aqi: index, pm2_5: 6.4 }, hourly: { time: [Math.floor(Date.now() / HOUR) * 3600], grass_pollen: [grass], birch_pollen: [null] } });

test('models that agree are sure, and ones that don’t say on what', () => {
  const r = agree(said([[[10, 0], [10.4, 0], [9.8, 0], [10, 0]], [[10, 4], [9, 0], [10, 3], [11, 0]], [[4, 0], [12, 0], [9, 2], [6, 5]], [[10, 0], [11, 0]]], '2026-12-17'));
  assert.deepEqual(r['2026-12-17'], { level: 'high', models: 4, wet: 0, high: [9.8, 10.4] }); assert.equal(r['2026-12-18']!.level, 'medium'); assert.equal(r['2026-12-18']!.wet, 2); assert.equal(r['2026-12-19']!.level, 'low'); assert.equal(r['2026-12-20'], undefined, 'two models are too few to say'); assert.deepEqual(agree({}), {});
});
test('the air now, and the worst pollen coming', () => {
  assert.deepEqual(airOf(air(18, 90), Date.now()), { index: 18, fine: 6, pollen: { kind: 'Grass', level: 'high' } }); assert.equal(airOf(air(null), Date.now()), null); assert.equal(airOf({ current: { european_aqi: 70 } }, Date.now())!.pollen, null, 'outside Europe no one knows');
});
test('the sea near by, its tides between the hours, and nothing inland', () => {
  const now = Date.parse('2026-12-17T00:00:00Z'), n = 30, j = { latitude: 50.75, longitude: 0, hourly: { time: Array.from({ length: n }, (_, i) => now / 1000 + i * 3600), sea_surface_temperature: Array(n).fill(9.4), wave_height: Array(n).fill(1.25), sea_level_height_msl: Array.from({ length: n }, (_, i) => Math.cos((i - 5.2) / 12.4 * 2 * Math.PI)) } };
  const s = seaOf(j, { lat: 50.8, lon: 0 }, now)!; assert.deepEqual([s.km, s.temp, s.wave], [6, 9.4, 1.3]); assert.deepEqual(s.tides.map((x) => [x.at.slice(5, 16), x.high]), [['12-17T05:15', true], ['12-17T11:30', false], ['12-17T17:30', true], ['12-17T23:45', false]]);
  assert.equal(seaOf(j, { lat: 52, lon: 0 }, now), null); assert.equal(seaOf({}, { lat: 52, lon: 0 }, now), null);
});
test('the sentences in the units someone reads, and the numbers always metric', () => {
  const h = shape(meteo(ZONE, '2026-12-17', 2, { gust: 72, temp: () => 10 }), Date.parse('2026-12-17T08:10:00Z')).hours.slice(8, 20); assert.equal(sayHours(h, true, { temp: 'f', speed: 'mph' }), 'Dry all day. High 50°. Gusts of 45 mph.'); assert.equal(sayHours(h, true), 'Dry all day. High 10°. Gusts of 72 km/h.');
});
test('weather.get gives what’s beside the forecast, one day’s hours when it’s asked, and names what’s missing', async () => {
  const t = Date.now(), wind = alert('w', t, { expires: t + HOUR, description: 'Gusts of 60 mph', instruction: 'Tie things down', area: 'South East', web: 'http://weather.example/w', polygon: box(50.7, -.3, 51, .3) });
  // (two floods: where one of them is can't be read)
  const official = feeds(t, { uk: { warnings: [wind] }, floods: { items: [flood('HERE', 2, t, { message: 'Act now', description: 'The Ouse' }), flood('SOMEWHERE', 1, t)] }, outline: (id) => id === 'HERE' ? { type: 'Polygon', coordinates: [[[0, 50.8], [.1, 50.8], [.1, 50.9], [0, 50.9], [0, 50.8]]] } : undefined }), env = envWith(), c = core(env); let marine = 400;
  await online((u) => u.hostname.startsWith('air-') ? air(18) : u.hostname.startsWith('marine-') ? new Response('{}', { status: marine }) : u.searchParams.has('models') ? said([[[10, 0], [10, 0], [10, 0], [10, 0]]]) : official(u) ?? (u.hostname === 'api.open-meteo.com' ? sky() : undefined), async (asked) => {
    const a = await c.ok(ada, 'weather.get'); assert.equal(a.days[0]!.sure!.level, 'high'); assert.equal(a.air!.index, 18); assert.equal(a.sea, null); assert.deepEqual(a.missing, [], 'a 400 is only “no sea here”'); assert.equal(a.hours[0]!.dir, 220);
    assert.ok(a.soon.length >= 15); assert.deepEqual(a.soon.filter((x) => x.mm > 0).map((x) => x.mm), [.4]); assert.equal(Date.parse(a.soon.find((x) => x.mm > 0)!.at), Math.floor(Date.now() / 9e5) * 9e5 + 2 * 9e5, 'the rain is in the quarter it falls in');
    assert.deepEqual([a.checked, a.covered], [false, true]); assert.deepEqual(a.warnings.map((w) => [w.title, w.level, w.issuer, w.advice, w.url, !!w.to]), [['Flood warning', 'amber', 'Environment Agency', undefined, 'https://check-for-flooding.service.gov.uk/target-area/HERE', false], ['Wind warning', 'yellow', 'Met Office', 'Tie things down', undefined, true]]); assert.deepEqual(a.warnings.map((w) => [w.id, w.text, w.area]), [['ea-HERE-2', 'Act now', 'The Ouse'], ['w', 'Gusts of 60 mph', 'South East']]);
    assert.ok(asked.every((u) => !/Lewes|Ada|acc_/.test(u))); const day = addDays(today(), 9), b = await c.ok(ada, 'weather.get', { query: { day } }); assert.equal(b.hours.length, 24); assert.ok(b.hours.every((h) => dayAt(ZONE, Date.parse(h.at)) === day)); assert.deepEqual((await c.ok(ada, 'weather.get', { query: { day: addDays(today(), 40) } })).hours, []);
  });
  marine = 503; await online((u) => u.hostname === 'api.open-meteo.com' && !u.searchParams.has('models') ? sky() : undefined, async () => { const a = await core(envWith()).ok(ada, 'weather.get'); assert.deepEqual(a.missing, ['models', 'air', 'sea']); assert.equal(a.days[0]!.sure, undefined); assert.ok(a.hours.length); });
});
test('weather.places: home, places saved here, then the first generation’s, once each and only their own', async () => {
  const env = envWith({ GEN1: gen1({ '/api/weather/me': { data: { places: [{ name: 'Whitby', lat: 54.49, lon: -.61 }, { name: 'The allotment', lat: 50.9, lon: .1 }, { name: 'Nowhere' }] } } }) }), c = core(env), here = { ...ada, gen1: { id: 'x', cookie: 'y' } };
  await add(env, ada, { type: 'place', title: 'Allotment', data: { lat: 50.9, lon: .1, saved: true } }); await add(env, ada, { type: 'place', title: 'Passed through', data: { lat: 1, lon: 1 } });
  await online(() => sky(), async () => {
    const { places } = await c.ok(here, 'weather.places'); assert.deepEqual(places.map((p) => [p.label, !!p.id, !!p.home]), [['Lewes', false, true], ['Allotment', true, false], ['Whitby', false, false]]); assert.equal(places[0]!.now!.temp, 9);
    assert.deepEqual((await c.ok(maya, 'weather.places')).places, []); await assert.rejects(c.ok(null, 'weather.places'), /signed_out/);
  });
  await online(() => undefined, async () => { const { places } = await core(envWith()).ok(ada, 'weather.places'); assert.deepEqual(places.map((p) => [p.label, p.now]), [['Lewes', null]]); });
});
