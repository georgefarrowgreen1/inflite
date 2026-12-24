// The best time for a session, on the days that are odd: the ones after the clocks change, and those the sun never rises on.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Actor } from '@inflite/contract'; import { bestTime } from '../src/fitness/sessions.ts'; import { wetOf } from '../src/fitness/plan.ts'; import { addDays, instantOn, timeAt } from '../src/views/when.ts'; import { ada, ctx, envWith, meteo, online, type Sky } from './scene.ts';

const session = (day: string) => ({ id: 'itm_x', day, sport: 'ride' as const, state: 'planned' as const, is: { minutes: 60, load: 50, intensity: .7, hard: false } });
/** Asked at noon on `today`, by someone at home in `zone`, where the forecast begins with yesterday. */
async function best(today: string, day: string, o: { zone?: string; who?: Actor; sky?: Sky; sun?: 'none' } = {}) {
  const zone = o.zone ?? 'Europe/London', who = { ...(o.who ?? ada), zone }, m = meteo(zone, addDays(today, -1), 9, { temp: () => 15, ...o.sky }), daily: Record<string, unknown> = { ...m.daily }; if (o.sun) { daily.sunrise = m.daily.time.map(() => 0); daily.sunset = m.daily.time.map(() => 0); }
  const env = envWith(), c = ctx(env, who, instantOn(zone, today, '12:00')); return online((u) => u.pathname === '/v1/forecast' ? { ...m, daily } : undefined, async () => { const b = await bestTime(c, session(day)); return b && { from: timeAt(zone, Date.parse(b.from)), day: b.from.slice(0, 10), say: b.say }; });
}
test('there’s a best time for the days after the clocks go forward, and by the clock of that day', async () => {
  // (they go forward on Sunday 28 March 2027, and back on 31 October)
  for (const day of ['2027-03-27', '2027-03-28', '2027-03-29']) { const b = await best('2027-03-27', day); assert.ok(b, day); assert.equal(b.day, day); }
  for (const day of ['2027-10-30', '2027-10-31', '2027-11-01']) { const b = await best('2027-10-30', day); assert.ok(b, day); assert.equal(b.day, day); }
  const auckland = await best('2027-09-25', '2027-09-26', { zone: 'Pacific/Auckland' }); assert.ok(auckland);
});
test('nobody’s sent out in the dark where the sun doesn’t rise', async () => {
  const north = { ...ada, home: { label: 'Tromsø', lat: 69.65, lon: 18.96 } }; assert.equal(await best('2026-12-15', '2026-12-16', { zone: 'Europe/Oslo', who: north, sun: 'none' }), null);
  const june = await best('2027-06-15', '2027-06-16', { zone: 'Europe/Oslo', who: north, sun: 'none' }); assert.ok(june, 'and where it never sets, any of the riding hours will do');
});
test('a wet day is wet by its own clock, after they change', async () => {
  // (wet from eight until one on the Monday: five of the ten hours that count. An hour out, it would be four)
  const zone = 'Europe/London', today = '2027-03-27', n = (instantOn(zone, '2027-03-29', '08:00') - instantOn(zone, '2027-03-26', '00:00')) / 36e5, m = meteo(zone, '2027-03-26', 9, { wet: [0, 1, 2, 3, 4].map((h) => n + h) });
  await online((u) => u.pathname === '/v1/forecast' ? m : undefined, async () => { const env = envWith(), c = ctx(env, ada, instantOn(zone, today, '12:00')); await bestTime(c, session(today)); assert.deepEqual(await wetOf(c), ['2027-03-29']); });
});
