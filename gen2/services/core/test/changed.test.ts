// What's changed since yesterday: when it's said, and what it's compared with.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, startOf } from '../src/views/when.ts';
import { changedSince } from '../src/weather/changed.ts'; import { asItWas, type Forecast } from '../src/weather/forecast.ts'; import { PLAIN } from '../src/weather/units.ts';
import { forecast } from './purse.ts'; import { ada, envWith, home, meteo, online } from './scene.ts';
const ZONE = 'Europe/London', D = '2026-12-16', HOUR = 36e5, now = Date.parse('2026-12-16T09:00:00Z'), SAT = 3;
type D1 = { high?: number; mm?: number; chance?: number };
const days = (over: Record<number, D1> = {}): Forecast['days'] => Array.from({ length: 16 }, (_, i) => ({ date: addDays(D, i), high: 10, low: 4, mm: 0, chance: 10, wind: 10, sky: 'part', say: '', ...over[i] }));
const said = (was: Record<number, D1>, is: Record<number, D1>, o: { at?: number; now?: number; units?: typeof PLAIN } = {}) => changedSince({ at: o.at ?? now - 24 * HOUR, days: days(was) }, { zone: ZONE, days: days(is) }, o.now ?? now, o.units ?? PLAIN);

test('nothing is said for a small change', () => {
  assert.equal(said({}, {}), null); assert.equal(said({ 3: { high: 10, chance: 10, mm: 0 } }, { 3: { high: 11.9, chance: 39, mm: 4.9 } }), null); assert.ok(said({}, { 3: { high: 12 } })); assert.ok(said({}, { 3: { chance: 40 } })); assert.ok(said({}, { 3: { mm: 5 } }));
  assert.ok(said({ 3: { high: 3.1 } }, { 3: { high: 5.1 } }), 'two degrees is two degrees, whatever a computer makes of 5.1 less 3.1');
});
test('what’s changed, the biggest first, and three at the most', () => {
  assert.deepEqual(said({ [SAT]: { chance: 80 } }, { [SAT]: { chance: 20 } }), { since: 'yesterday', say: 'Since yesterday: Saturday looks drier.', days: [{ date: '2026-12-19', say: 'Drier: a 20% chance of rain, down from 80%.' }] });
  const all = said({ 0: { mm: 1 }, 4: { high: 12 }, 5: { mm: 12 } }, { 0: { mm: 14 }, 1: { high: 14 }, 2: { high: 7 }, 4: { high: 9 }, 5: { mm: 0 } })!; assert.equal(all.say, 'Since yesterday: today looks wetter.');
  assert.deepEqual(all.days.map((d) => d.say), ['Wetter: 14 mm of rain, up from 1 mm.', 'Drier: no rain, down from 12 mm.', 'Warmer: a high of 14°, up from 10°.']);
  assert.equal(said({}, { 2: { high: 6 } })!.days[0]!.say, 'Colder: a high of 6°, down from 10°.'); assert.equal(said({ 1: { mm: 2 } }, { 1: { mm: 15.24, high: 14 } }, { units: { temp: 'f', rain: 'in' } })!.days[0]!.say, 'Wetter: 0.6 in of rain, up from 0.08 in.'); assert.equal(said({}, { 1: { high: 14 } }, { units: { temp: 'f', rain: 'in' } })!.days[0]!.say, 'Warmer: a high of 57°, up from 50°.');
  assert.ok(said({ 6: { high: 4 } }, { 6: { high: 18 } })); for (const i of [7, 8]) assert.equal(said({ [i]: { high: 4 } }, { [i]: { high: 18 } }), null, 'more than a week off it changes every day'); assert.equal(said({ 3: { chance: undefined as unknown as number } }, { 3: { chance: 90 } }), null, 'and what wasn’t known hasn’t changed');
});
test('since when, as someone would say it', () => {
  const since = (at: string, t: string) => said({}, { 3: { high: 20 } }, { at: Date.parse(at), now: Date.parse(t) })!.since; assert.equal(since('2026-12-15T23:30:00Z', '2026-12-16T12:00:00Z'), 'yesterday'); assert.equal(since('2026-12-16T07:00:00Z', '2026-12-16T20:00:00Z'), 'this morning'); assert.equal(since('2026-12-14T21:00:00Z', '2026-12-16T08:00:00Z'), 'Monday');
});
test('only a snapshot 12 to 36 hours old is used, and the nearest to a day', async () => {
  const env = envWith(), get = (t: number, high: number) => online(() => { const j = meteo(ZONE, addDays(new Date(t).toISOString().slice(0, 10), -1), 12); j.daily.temperature_2m_max = j.daily.temperature_2m_max.map(() => high); return j; }, () => forecast(env, home, t)), T = Date.parse('2026-12-16T13:00:00Z'), was = async (h: number) => (await asItWas(env.DB, home, T + h * HOUR))?.days[0]?.high;
  await get(T, 10); assert.equal(await was(11.9), undefined); assert.equal(await was(12), 10); assert.equal(await was(36), 10); assert.equal(await was(36.1), undefined);
  await get(T + 2 * HOUR, 11); assert.equal(await was(24), 10, 'the first of a half day is the one that’s kept'); await get(T + 12 * HOUR, 20); assert.equal(await was(24), 10); assert.equal(await was(31), 20); assert.equal(await was(47), 20);
  assert.equal(await asItWas(env.DB, { lat: 51.5, lon: 0 }, T + 24 * HOUR), null, 'nor another place’s'); const { results } = await env.DB.prepare("SELECT key, value, until FROM cache WHERE key LIKE 'was:%' ORDER BY key").all<{ key: string; value: string; until: number }>(); assert.deepEqual(results.map((r) => r.key), ['was:50.85,0.00:2026-12-16:1', 'was:50.85,0.00:2026-12-17:0']); assert.equal(results[0]!.until, T + 72 * HOUR); assert.ok(results.every((r) => (JSON.parse(r.value) as { days: unknown[] }).days.length === 9));
});
test('told the same on every device, and named when there’s nothing to compare with', async () => {
  const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env), T = startOf(ZONE, D) + 9 * HOUR; let high = 9; mock.timers.enable({ apis: ['Date'], now: T }); const more = () => core.ok(ada, 'weather.more', { query: { lat: home.lat, lon: home.lon } });
  try {
    await online((u) => u.pathname !== '/v1/forecast' ? undefined : (() => { const j = meteo(ZONE, addDays(new Date().toISOString().slice(0, 10), -1), 12); j.daily.temperature_2m_max = j.daily.temperature_2m_max.map(() => high); return j; })(), async () => {
      const a = await more(); assert.equal(a.changed, null); assert.ok(a.missing.includes('changed')); mock.timers.setTime(T + 24 * HOUR); high = 13; const b = await more(); assert.equal(b.changed!.say, 'Since yesterday: today looks warmer.'); assert.equal(b.changed!.days.length, 3); assert.ok(!b.missing.includes('changed'));
      assert.deepEqual((await more()).changed, b.changed); mock.timers.setTime(T + 48 * HOUR); const c = await more(); assert.equal(c.changed, null); assert.ok(!c.missing.includes('changed'), 'nothing has changed, which is known');
    }); await core.settled();
  } finally { mock.timers.reset(); }
});
