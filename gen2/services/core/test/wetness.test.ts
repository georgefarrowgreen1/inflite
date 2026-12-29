// How wet the ground is: the last three months' rain beside what's usual then. It's never waited for, and hardly ever asked for. The places are made up.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { dayViews } from '../src/views/day.ts'; import { weatherViews } from '../src/views/weather.ts'; import { addDays, dayAt, daysFrom } from '../src/views/when.ts';
import { groundAt, usualOf, wetness, type Usual } from '../src/weather/ground.ts';
import { type Purse } from '../src/weather/budget.ts';
import { ada, envWith, home, meteo, online } from './scene.ts';
const ZONE = 'Europe/London', DAY = 864e5, today = () => dayAt(ZONE, Date.now());
/** Days' rain from one date to another: `mm` a day, and rather more or less from year to year. */
const rained = (from: string, to: string, mm: (date: string) => number) => { const time = Array.from({ length: daysFrom(from, to) + 1 }, (_, i) => addDays(from, i)); return { daily: { time, precipitation_sum: time.map(mm) } }; };
const usually = (date: string) => 2 + (Number(date.slice(3, 4)) % 2 ? .3 : -.3);
const world = (mm: number, o: { archive?: boolean; lately?: boolean } = {}) => (u: URL) => u.pathname === '/v1/archive' ? o.archive === false ? new Response('', { status: 503 }) : rained(u.searchParams.get('start_date')!, u.searchParams.get('end_date')!, usually)
  : u.searchParams.get('past_days') === '92' ? o.lately === false ? new Response('', { status: 503 }) : rained(addDays(today(), -92), today(), () => mm) : u.pathname === '/v1/forecast' && !u.searchParams.has('models') ? meteo(ZONE, addDays(today(), -1), 17) : undefined;
const its = (asked: string[]) => asked.filter((u) => /past_days=92|\/v1\/archive\?.*daily=precipitation_sum&/.test(u));

test('what’s usual for each month is the three before it, over the years', () => {
  const { daily } = rained('2010-10-01', '2020-12-31', (d) => d.slice(5, 7) >= '10' ? 4 : 1), u = usualOf(daily.precipitation_sum, '2010-10-01')!;
  assert.equal(u.length, 12); assert.ok(u[0]![0] > 350, 'New Year follows a wet autumn'); assert.equal(u[6]![0], 90); assert.equal(u[6]![1], 0);
  assert.equal(usualOf(daily.precipitation_sum.slice(0, 900), '2010-10-01'), null, 'two years are too few'); assert.equal(usualOf(daily.precipitation_sum.map((x, i) => i % 4 ? x : null), '2010-10-01'), null, 'and so are years with holes in them');
});
test('wet and dry are beside what’s usual at that time of year, and a dry place isn’t in drought for want of a shower', () => {
  const usual: Usual = Array.from({ length: 12 }, (_, m) => m === 0 ? [300, 60] : m === 6 ? [100, 40] : [200, 50]);
  assert.equal(wetness(300, usual, '2026-01-01'), 0); assert.equal(wetness(360, usual, '2026-01-01'), .5); assert.equal(wetness(900, usual, '2026-01-01'), 1); assert.equal(wetness(0, usual, '2026-01-01'), -1); assert.equal(wetness(100, usual, '2026-07-01'), 0);
  assert.equal(wetness(250, usual, '2026-01-16'), Math.round((250 - 251.6129) / 55.1613 / 2 * 100) / 100 + 0, 'it goes evenly from one month to the next'); assert.equal(wetness(200, usual, '2026-12-01'), 0); assert.ok(wetness(0, Array<[number, number]>(12).fill([6, 5]), '2026-06-10') > -.25);
});
test('it’s worked out behind the forecast, once a week, and the days have it too', async () => {
  const env = envWith(), c = tester('core', { ...weatherViews, ...dayViews } as unknown as Handlers<'core', Env>, env);
  await online(world(3), async (asked) => {
    const a = await c.ok(ada, 'weather.get'); assert.equal(a.ground, undefined, 'the first to look isn’t kept waiting'); await c.settled(); assert.equal(its(asked).length, 2);
    const b = await c.ok(ada, 'weather.get'); assert.ok(b.ground! > .5 && b.ground! <= 1); await c.settled(); assert.equal(its(asked).length, 2, 'and it’s not asked for again');
    const day = await c.ok(ada, 'day.get', { query: { from: today() } }); assert.equal(day.days[0]!.weather!.ground, b.ground); assert.equal((await c.ok(null, 'weather.get', { query: { lat: home.lat, lon: home.lon } })).ground, undefined, 'nobody signed out is told');
    assert.ok(its(asked).every((u) => /latitude=-?\d+\.\d&longitude=-?\d+\.\d&/.test(u)), 'only to ten kilometres');
  });
  // (a week on, last week's will do until this week's is in; and what's usual isn't asked for again)
  const later: Promise<unknown>[] = [], on = Date.now() + 8 * DAY; await online(world(1), async (asked) => { const was = await groundAt(env, home, on, 'held', (p) => later.push(p)); assert.ok(was.ground! > .5); await Promise.all(later); assert.equal(its(asked).length, 1); assert.ok((await groundAt(env, home, on, 'held')).ground! < -.5); });
});
test('when it can’t be known it’s left out, the forecast is as it was, and it’s not tried again that day', async () => {
  for (const o of [{ archive: false }, { lately: false }]) {
    const c = tester('core', weatherViews as unknown as Handlers<'core', Env>, envWith()); await online(world(3, o), async (asked) => { for (let i = 0; i < 3; i++) { const a = await c.ok(ada, 'weather.get'); assert.equal(a.ground, undefined); assert.ok(a.hours.length); await c.settled(); } assert.ok(its(asked).length <= 2); });
  }
});
test('somewhere that isn’t theirs is never asked about', async () => {
  const env = envWith(), later: Promise<unknown>[] = []; await online(world(3), async (asked) => { for (const p of ['in', 'out'] satisfies Purse[]) assert.deepEqual(await groundAt(env, { lat: 51.2, lon: -2.4 }, Date.now(), p, (x) => later.push(x)), {}); assert.equal(later.length + asked.length, 0); });
});
