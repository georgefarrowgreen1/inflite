import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts';
import { forecast, hourAt, outdoors, sayHours, shape, strip, weatherFor, weatherViews } from '../src/views/weather.ts';
import { addDays, dayAt } from '../src/views/when.ts';
import { ada, add, at, envWith, gen1, home, maya, meteo, online } from './scene.ts';
const D = '2026-12-17', now = Date.parse('2026-12-17T08:10:00Z');
const made = (wet: number[], o = {}) => shape(meteo('Europe/London', D, 3, { wet, ...o }), now);
const core = (env: Env) => tester('core', weatherViews as unknown as Handlers<'core', Env>, env);
const today = () => dayAt('Europe/London', Date.now());
const sky = (zone = 'Europe/London', o = {}) => (u: URL) => u.pathname === '/v1/forecast' ? meteo(zone, addDays(today(), -1), 17, o) : undefined;

test('rain belongs to the hour it falls in, not the one after', () => {
  const f = made([17]); assert.deepEqual(f.hours.filter((h) => h.rain).map((h) => [h.time, h.mm, h.chance, h.sky, h.label]), [['17:00', 1.2, 90, 'rain', 'Rain']]);
  assert.equal(f.hours[0]!.sky, 'part'); assert.equal(made([], { code: 0 }).hours[2]!.sky, 'moon'); assert.equal(made([], { code: 0 }).hours[12]!.sky, 'sun');
});
test('an hour that says dry never shows rain, and a wet one always does', () => {
  const j = meteo('Europe/London', D, 1, { wet: [9] }); j.hourly.weather_code = j.hourly.weather_code.map((_, i) => i === 9 ? 3 : 61);
  const f = shape(j, now); for (const h of f.hours) assert.equal(h.sky === 'rain', h.rain, h.time);
});
test('a day in a sentence', () => {
  const say = (wet: number[], from = 8, whole = false) => sayHours(made(wet, { temp: (h: number) => h === 14 ? 12 : 6 }).hours.slice(from, 24), whole);
  assert.equal(say([]), 'Dry for the rest of the day. High 12°.'); assert.equal(say([17, 18, 19, 20, 21, 22, 23]), 'Dry until 17:00, then rain. High 12°.'); assert.equal(say([8, 9, 10]), 'Rain until 11:00. High 12°.');
  assert.equal(say([13, 14]), 'Rain from 13:00 to 15:00. High 12°.'); assert.equal(say([9, 12, 16]), 'Rain on and off from 09:00. High 12°.'); assert.equal(say([8, 12, 16]), 'Rain on and off. High 12°.');
  assert.equal(say([], 18), 'Dry tonight. Down to 6°.'); assert.equal(say([], 6, true), 'Dry all day. High 12°.');
  assert.match(sayHours(made([], { gust: 72 }).hours.slice(8, 20), true), /Gusts of 72 km\/h\.$/); assert.equal(sayHours([], true), '');
});
test('what the weather means for a ride', () => {
  const t = (s: string) => Date.parse(at(D, s)), h = made([17, 18]).hours;
  assert.equal(outdoors(h, t('17:30'), t('18:45'))?.say, 'Expect rain'); assert.equal(outdoors(h, t('16:30'), t('18:00'))?.say, 'Rain from 17:00'); assert.equal(outdoors(h, t('12:30'), t('13:45'))?.say, 'Dry until 17:00');
  assert.equal(outdoors(h, t('19:00'), t('20:00'))?.say, 'Dry, 9°'); assert.equal(outdoors(made([], { gust: 50 }).hours, t('10:00'), t('11:00'))?.say, 'Dry, 9° and windy');
  assert.equal(outdoors(h, t('10:00') + 30 * 864e5, t('11:00') + 30 * 864e5), null, 'past the end of the forecast nothing is claimed');
});
test('hours follow the clocks when they change', () => {
  const f = shape(meteo('Europe/London', '2026-10-25', 1), Date.parse('2026-10-25T00:00:00Z')); assert.equal(f.hours.length, 25); assert.deepEqual(f.hours.slice(0, 4).map((h) => h.time), ['00:00', '01:00', '01:00', '02:00']); assert.equal(f.days[0]!.date, '2026-10-25');
  assert.equal(shape(meteo('Australia/Lord_Howe', '2026-10-04', 1), 0).days[0]!.date, '2026-10-04');
});
test('a day’s strip: what’s left of today, and all of tomorrow', () => {
  const f = made([]), t = (day: string) => Date.parse(at(day, '00:00')); assert.equal(strip(f, t(D), t('2026-12-18'), now)!.hours[0]!.time, '08:00'); assert.equal(strip(f, t(D), t('2026-12-18'), Date.parse(at(D, '22:15')))!.hours.length, 12);
  assert.equal(strip(f, t('2026-12-18'), t('2026-12-19'), now)!.hours.length, 24); assert.equal(strip(f, t('2026-12-28'), t('2026-12-29'), now), null);
});
test('kept for half an hour, and what was kept still does while the source is down', async () => {
  const env = envWith(); let up = true;
  await online((u) => up ? sky()(u) : undefined, async (asked) => {
    const t = Date.now(); await forecast(env, home, t); await forecast(env, { lat: 50.874, lon: .012 }, t + 20 * 60e3); assert.equal(asked.length, 1, 'a spot a few hundred metres away is the same forecast');
    assert.doesNotMatch(asked[0]!, /Ada|acc_|50\.874/); up = false; assert.ok((await forecast(env, home, t + 45 * 60e3)).hours.length); assert.equal(asked.length, 2); await assert.rejects(forecast(env, home, t + 9 * 36e5), /isn’t answering/);
  });
  await online(() => ({ hourly: { time: ['<script>', null] } }), async () => { await assert.rejects(forecast(envWith(), home), /isn’t answering/); });
});
test('weather.get: at home, somewhere given, a saved place, and for someone not signed in', async () => {
  const warnings = { warnings: [{ event: 'Wind', level: 3, onset: new Date(Date.now() - 36e5).toISOString(), expires: new Date(Date.now() + 36e5).toISOString(), text: '<b>Gusts</b>' }, { event: 'Old', level: 4, onset: '2020-01-01T00:00:00Z', expires: '2020-01-02T00:00:00Z' }, { event: 'Minor', level: 1 }], missing: [] };
  const env = envWith({ GEN1: gen1({ '/api/weather/warnings': warnings, '/api/weather/me': { data: { places: [{ name: 'Whitby', lat: 54.49, lon: -.61 }] } } }) }), c = core(env);
  await online((u) => u.pathname === '/v1/search' ? { results: [{ name: 'York', admin1: 'England', country: 'United Kingdom', latitude: 53.96, longitude: -1.08 }, { name: 7 }] } : sky()(u), async () => {
    const a = await c.ok(ada, 'weather.get'); assert.equal(a.place, 'Lewes'); assert.equal(a.credit, 'Weather by Open-Meteo.com'); assert.equal(a.hours.length, 48); assert.equal(a.days[0]!.date, today()); assert.equal(a.days.length, 16);
    assert.deepEqual(a.warnings.map((w) => [w.title, w.level, w.text]), [['Wind', 'amber', '<b>Gusts</b>']]); assert.equal(a.checked, true); assert.match(a.why!, /Pressure is falling/); assert.ok(Date.parse(a.hours[0]!.at) > Date.now() - 36e5);
    assert.equal((await c.ok(null, 'weather.get', { query: { lat: 1, lon: 2, label: 'There' } })).place, 'There'); assert.equal((await c.ok({ ...maya, gen1: { id: 'x', cookie: 'y' } }, 'weather.get')).place, 'Whitby'); assert.equal((await c.ok(null, 'weather.get', { place: 'York, GB' })).place, 'York');
    const spot = await add(env, ada, { type: 'place', title: 'Allotment', data: { lat: 50.9, lon: .1 } }); assert.equal((await c.ok(ada, 'weather.get', { query: { place: spot.id } })).place, 'Allotment');
    await assert.rejects(c.ok(maya, 'weather.get', { query: { place: spot.id } }), /not_found/); await assert.rejects(c.ok(null, 'weather.get', { query: { place: spot.id } }), /not_found/); await assert.rejects(c.ok(maya, 'weather.get'), /cannot: Choose a place/); await assert.rejects(c.ok(ada, 'weather.get', { query: { lat: 1 } }), /bad_request/);
    assert.deepEqual(await c.ok(null, 'weather.find', { query: { q: 'York' } }), { places: [{ label: 'York', detail: 'England, United Kingdom', lat: 53.96, lon: -1.08 }] });
    const h = await weatherFor(env, ada, Date.now() + 36e5); assert.ok(h && Date.parse(h.at) <= Date.now() + 36e5); assert.equal(await weatherFor(env, maya, Date.now()), null);
  });
});
test('warnings that can’t be read are said to be unread, never none', async () => {
  await online(sky(), async () => { const a = await core(envWith()).ok(ada, 'weather.get'); assert.deepEqual(a.warnings, []); assert.equal(a.checked, false); });
  await online(sky(), async () => { const a = await core(envWith({ GEN1: gen1({ '/api/weather/warnings': { warnings: [], uncovered: true } }) })).ok(ada, 'weather.get'); assert.equal(a.checked, false); });
  await online(() => undefined, async () => { await assert.rejects(core(envWith()).ok(ada, 'weather.get'), /source_down: The forecast isn’t answering/); });
  assert.equal(hourAt(made([]), now)!.time, '08:00');
});
