// What core writes is in the units of whoever it's for: the day, people, the library and the weather; and in the usual ones until they've chosen.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor } from '@inflite/contract'; import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts';
import { makeDays } from '../src/views/day.ts'; import { distanceOf, heightOf, lengthOf } from '../src/views/say.ts'; import { addDays, dayAt } from '../src/views/when.ts';
import { why } from '../src/weather/forecast.ts'; import { outdoors } from '../src/weather/say.ts'; import { pressed, wavesOf } from '../src/weather/units.ts'; import { brief } from '../src/words.ts';
import { ada, add, addAll, at, envWith, meteo, online } from './scene.ts';

const T = '2026-12-17', NOW = Date.parse(at(T, '08:10')), us: Actor = { ...ada, units: { temp: 'f', speed: 'mph', rain: 'in', distance: 'mi', pressure: 'inhg' } }, chosen: Actor = { ...ada, units: { temp: 'c', speed: 'kmh', rain: 'mm', distance: 'km', pressure: 'hpa' } };
const sky = (o = {}) => (u: URL) => u.pathname === '/v1/forecast' ? meteo('Europe/London', '2026-12-16', 5, o) : undefined;

test('how far, how high, a wave and the pressure', () => {
  assert.deepEqual([48_000, 9500, 1609.344].flatMap((m) => [distanceOf(m), distanceOf(m, us.units)]), ['48 km', '30 miles', '9.5 km', '5.9 miles', '1.6 km', '1 mile']); assert.deepEqual([heightOf(610), heightOf(610, us.units)], ['610 m', '2,001 ft']);
  assert.deepEqual([wavesOf(1.4, chosen.units!), wavesOf(1.4, us.units!)], ['1.4 m', '4.6 ft']); assert.deepEqual([pressed(6), pressed(6, us.units), pressed(6, { pressure: 'mmhg' })], ['6 hPa', '0.18 inHg', '5 mmHg']);
  const f = { signs: { pressure: -6, wind: null, later: null, cape: 0 } } as unknown as Parameters<typeof why>[0]; assert.match(why(f)!, /falling \(6 hPa over/); assert.match(why(f, us.units)!, /falling \(0\.18 inHg over/);
});
test('a day: its sentence, a ride’s weather, what was done, and how far a pigeon has come', async () => {
  const env = envWith(); await add(env, ada, { type: 'activity', title: 'Endurance ride', starts: at(T, '12:30'), data: { sport: 'ride', planned: true, minutes: 75 } }); await add(env, ada, { type: 'activity', title: 'Morning loop', starts: at(T, '06:30'), data: { sport: 'ride', planned: false, minutes: 60, distance: 24_140, climb: 210 } });
  await add(env, ada, { type: 'message', title: 'A pigeon from Tom', data: { kind: 'pigeon', thread: 't', from: 'Tom Hale', lands: at(T, '14:20'), miles: 212.4 } });
  await online(sky({ gust: 72, temp: () => 10 }), async () => {
    const said = async (who: Actor) => { const d = (await makeDays(env, who, T, addDays(T, 1), NOW)).days[0]!; return [d.weather!.say, d.weather!.hours[0]!.temp, ...d.moments.map((m) => m.detail)].join(' / '); };
    const usual = await said(ada); assert.match(usual, /10°.*72 km\/h/); assert.match(usual, /24 km, 210 m climbing/); assert.match(usual, /Dry, 10° and windy/); assert.match(usual, /212 miles/, 'miles, until they’ve chosen');
    const miles = await said(us); assert.match(miles, /50°.*45 mph/); assert.match(miles, /15 miles, 689 ft climbing/); assert.match(miles, /Dry, 50° and windy/); assert.match(miles, /212 miles/); assert.match(miles, / \/ 10 \/ /, 'the figures drawn are metric: the app changes them'); assert.match(await said(chosen), /342 km/);
  });
  const h = [{ at: at(T, '10:00'), time: '10:00', temp: -3, rain: false, mm: 0, wind: 10, sky: 'clear' }] as unknown as Parameters<typeof outdoors>[0], from = Date.parse(at(T, '10:00')); assert.deepEqual([outdoors(h, from, from + 36e5)?.say, outdoors(h, from, from + 36e5, us.units)?.say], ['Dry, −3°', 'Dry, 27°']);
});
test('a row of the library, one found, and one in a list', async () => {
  const env = envWith(), c = tester('core', handlers as Handlers<'core', Env>, env); const [route] = await addAll(env, ada, [{ type: 'document', title: 'North Downs loop', data: { kind: 'route', distance: 48_000, climb: 610 } }]);
  const rows = async (who: Actor) => [(await c.ok(who, 'library.get')).items[0]!.detail, (await c.ok(who, 'search', { query: { q: 'downs' } })).results[0]!.detail, brief(route!, who.zone, who.units).detail];
  assert.deepEqual(await rows(ada), Array(3).fill('48 km, 610 m climbing')); assert.deepEqual(await rows(us), Array(3).fill('30 miles, 2,001 ft climbing'));
});
test('the weather: a week’s days, and why', async () => {
  const env = envWith(), c = tester('core', handlers as Handlers<'core', Env>, env), today = dayAt('Europe/London', Date.now());
  await online((u) => u.pathname === '/v1/forecast' ? meteo('Europe/London', addDays(today, -1), 17, { gust: 72, temp: () => 10 }) : undefined, async () => { const f = await c.ok(us, 'weather.get', { query: {} }); assert.match(f.say, /50°.*45 mph/); assert.equal(f.now.temp, 10); assert.deepEqual([f.temp, (await c.ok(ada, 'weather.get', { query: {} })).temp], ['f', 'c'], 'which way to show it, for the widgets'); }); await c.settled();
});
test('nothing at all is said in minutes', () => { assert.deepEqual([0, .4, 1, 59.6, 60, 120, 150].map(lengthOf), ['0 min', '0 min', '1 min', '1 hour', '1 hour', '2 hours', '2 h 30 min']); });
