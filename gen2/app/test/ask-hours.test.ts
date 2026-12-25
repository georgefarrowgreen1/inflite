// What Ask says of a day that the next two days' hours only reach into, asked at every hour of the days before it, against the
// real core's own forecast. weather.get gives 48 hours, so how much of Saturday is there depends on when on Thursday it's asked.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../../services/core/src/env.ts'; import { weatherViews } from '../../services/core/src/views/weather.ts'; import { ada, envWith, home, meteo, online } from '../../services/core/test/scene.ts';
import { answer } from '../src/screens/ask/answers.ts'; import { propose } from '../src/screens/ask/planner.ts'; import { understand } from '../src/screens/ask/read.ts'; import type { Records } from '../src/screens/ask/records.ts';
import { hoursOn, reaches } from '../src/parts/sky.ts'; import { HOUR, addDays, dayAt, instantOn, timeAt } from '../src/parts/words.ts';
import { records } from './ask-world.ts'; import { at as app } from './ask-bin-data.ts';

const ZONE = 'Europe/London', SATURDAY = '2026-12-26', AUTUMN = '2026-10-25', SPRING = '2027-03-28', told = { typed: '', facts: [], id: () => 'itm_new' };
/** The internet's forecast for the fortnight round a day: wet from one time on it to another and dry on every other day, with its strongest wind and its coldest hour at the very end. `mm`: how much falls in a wet hour. */
function around(day: string, from: string, to = '24:00', mm = 1.2) {
  const first = addDays(day, -7), t0 = Date.parse(instantOn(ZONE, first, '00:00')), nth = (time: string) => (Date.parse(instantOn(ZONE, day, time)) - t0) / HOUR, a = nth(from), z = nth('23:00'), j = meteo(ZONE, first, 14, { wet: Array.from({ length: nth(to) - a }, (_, i) => a + i) });
  j.hourly.wind_speed_10m[z] = 18; j.hourly.temperature_2m[z] = 4; Object.assign(j.hourly, { precipitation: j.hourly.precipitation.map((x) => x && mm) }); j.daily.precipitation_sum = j.daily.precipitation_sum.map((x) => x / 1.2 * mm); return j;
}
/** Runs it at an instant, with what Ask reads then. `kept`: there's no connection, and all this device has is the next two days' hours. */
async function when<T>(j: object, at: string | number, run: (r: Records) => Promise<T>, env = envWith(), kept = false): Promise<T> {
  const now = typeof at === 'number' ? at : Date.parse(at); mock.timers.enable({ apis: ['Date'], now });
  try {
    const core = tester('core', weatherViews as unknown as Handlers<'core', Env>, env);
    return await online((u) => u.pathname === '/v1/forecast' ? j : undefined, () => run({ ...records({ things: [], clock: { now, zone: ZONE, today: dayAt(ZONE, now) } }), home, weather: (s, day) => core.ok(ada, 'weather.get', { query: { lat: s.lat, lon: s.lon, label: s.label, ...(day && !kept ? { day } : {}) } }) }));
  } finally { mock.timers.reset(); }
}
async function says(q: string, r: Records): Promise<string> { const i = understand(q, r.clock); if (i.kind === 'ask') return (await answer(i, r, told)).say; assert.ok(i.kind === 'plan', q); const p = await propose(i, r, told); assert.ok('plan' in p, q); return p.plan.steps[0]!.say; }
/** Everything that's said to a question over the two days before one, asked at 28 minutes past every hour: by the hours it's asked in, of the first day's and then the next's ("0-23 24-47"). */
async function over(j: object, day: string, q: string, kept = false): Promise<Record<string, string>> {
  const env = envWith(), out: [string, number, number][] = []; for (let n = 0, t = Date.parse(instantOn(ZONE, addDays(day, -2), '00:28')), end = Date.parse(instantOn(ZONE, day, '00:00')); t < end; t += HOUR, n++) { const x = await when(j, t, (r) => says(q, r), env, kept), last = out.at(-1); if (last?.[0] === x) last[2] = n; else out.push([x, n, n]); }
  return Object.fromEntries(out.map(([x, a, b]) => [`${a}-${b}`, x]));
}
const RIDE = 'Plan Saturday around a long ride', wet = (from: string, to?: string, mm?: number) => around(SATURDAY, from, to, mm);

test('a ride planned two days ahead is told by all of that day’s hours, whenever it’s asked', async () => {
  assert.deepEqual(await over(wet('14:00'), SATURDAY, RIDE), { '0-47': 'Long ride, 3 hours. Dry until 14:00.' });
  assert.deepEqual(await over(wet('04:00', '06:00'), SATURDAY, 'go for a ride on Saturday at 5am'), { '0-47': 'Ride at 05:00. It’s likely to rain.' });
  assert.deepEqual(await over(wet('22:00'), SATURDAY, 'go for a run on Saturday at 10pm'), { '0-47': 'Run at 22:00. It’s likely to rain.' });
  assert.deepEqual(await over(wet('09:00', '10:00'), SATURDAY, 'go for a run on Saturday at 9:30'), { '0-47': 'Run at 09:30. It’s likely to rain.' }, 'the hour it’s in the middle of is wet');
});
test('and it’s put where it’s dry', async () => {
  const at = async (j: object, q: string, now: string, kept = false) => when(j, now, async (r) => { const i = understand(q, r.clock); assert.ok(i.kind === 'plan'); const p = await propose(i, r, told); assert.ok('plan' in p); const s = p.plan.steps[0]!; return `${timeAt(ZONE, s.item!.starts!)} ${s.say.replace(/^.*?(?:hours?|\d\d:\d\d)\. /, '')}`; }, envWith(), kept), RUN = 'go for a run on Saturday';
  for (const now of ['2026-12-24T00:28:00Z', '2026-12-24T12:28:00Z', '2026-12-24T23:28:00Z', '2026-12-25T10:28:00Z']) { assert.equal(await at(wet('09:00', '11:00'), RIDE, now), '11:00 Dry for the rest of the day.', now); assert.equal(await at(wet('07:00', '12:00'), RIDE, now), '12:00 Dry for the rest of the day.', now); assert.equal(await at(wet('08:00', '10:00'), RUN, now), '10:00 Dry for the rest of the day.', now); assert.equal(await at(wet('22:00', '22:00'), RIDE, now), '09:00 Dry all day.', now); }
  // (with only the first of its hours there, the wet ones are still kept out of, and a start is only taken as dry where its hours are known)
  assert.equal(await at(wet('09:00', '11:00'), RIDE, '2026-12-24T14:28:00Z', true), '11:00 Rain from 09:00 to 11:00.'); assert.equal(await at(wet('08:00', '10:00'), RUN, '2026-12-24T12:28:00Z', true), '10:00 Rain from 08:00 to 10:00.');
  assert.equal(await at(wet('14:00'), RIDE, '2026-12-24T09:28:00Z', true), '09:00 Dry until 14:00, then rain.', 'none of the times for it are known yet'); assert.equal(await at(wet('09:00', '14:00'), RUN, '2026-12-24T09:28:00Z', true), '08:00 Rain from 09:00 to 14:00.', 'eight o’clock is known to be dry, and nine isn’t');
});
test('a day, or a part of one, that’s asked about is told by all of its hours too', async () => {
  assert.deepEqual(await over(wet('14:00'), SATURDAY, 'will it rain on Saturday'), { '0-23': 'Yes, rain on Saturday from about 14:00.', '24-47': 'Yes, rain tomorrow from about 14:00.' });
  assert.deepEqual(await over(wet('22:00'), SATURDAY, 'will it rain on Saturday evening'), { '0-23': 'Yes, rain on Saturday from about 22:00.', '24-47': 'Yes, rain tomorrow from about 22:00.' });
  assert.deepEqual(await over(wet('02:00', '05:00'), SATURDAY, 'will it rain on Saturday'), { '0-23': 'Yes, rain on Saturday from about 02:00, on and off until 05:00.', '24-47': 'Yes, rain tomorrow from about 02:00, on and off until 05:00.' });
  assert.deepEqual(await over(wet('00:00', '06:00'), SATURDAY, 'do I need an umbrella on Saturday'), { '0-23': 'Yes, rain on Saturday from about 00:00, on and off until 06:00.', '24-47': 'Yes, rain tomorrow from about 00:00, on and off until 06:00.' });
  assert.deepEqual(await over(wet('14:00', '15:00', .3), SATURDAY, 'will it rain on Saturday'), { '0-23': 'Yes, rain on Saturday from about 14:00, on and off until 15:00.', '24-47': 'Yes, rain tomorrow from about 14:00, on and off until 15:00.' });
  assert.deepEqual(await over(wet('14:00'), SATURDAY, 'will it rain on Saturday morning'), { '0-23': 'No rain expected on Saturday morning.', '24-47': 'No rain expected tomorrow morning.' });
  assert.deepEqual(await over(wet('14:00'), SATURDAY, 'how windy will it be on Saturday evening'), { '0-23': 'Saturday evening: wind up to 18 km/h.', '24-47': 'Tomorrow evening: wind up to 18 km/h.' });
  assert.deepEqual(await over(wet('14:00'), SATURDAY, 'how cold will it be on Saturday evening'), { '0-23': 'Saturday evening: 4° to 9°.', '24-47': 'Tomorrow evening: 4° to 9°.' });
});
test('it isn’t “dry all day” beside rain that’s late or early in it', async () => {
  const of = (j: object, q: string) => when(j, '2026-12-24T10:28:00Z', async (r) => { const i = understand(q, r.clock); assert.ok(i.kind === 'ask'); const a = await answer(i, r, told); return `${a.say} ${a.detail ?? ''}`.trim(); });
  assert.equal(await of(wet('22:00'), 'will it rain on Saturday'), 'Yes, rain on Saturday from about 22:00. Dry from 06:00 to 22:00. 4° to 11°.'); assert.equal(await of(wet('22:00'), 'what’s the weather on Saturday'), 'Saturday: Dry from 06:00 to 22:00. 4° to 11°.'); assert.equal(await of(wet('22:00', '22:00'), 'what’s the weather on Saturday'), 'Saturday: Dry all day. 4° to 11°.');
});
test('nor is any day it’s asked about with others, nor one that’s wet before anybody’s up', async () => {
  const of = (j: object, q: string, now = '2026-12-24T10:28:00Z') => when(j, now, async (r) => { const i = understand(q, r.clock); assert.ok(i.kind === 'ask'); const a = await answer(i, r, told); return `${a.say} ${a.detail ?? ''}`.trim(); }), WEEKEND = 'what’s the weather this weekend';
  // (only the first of them has its hours there: of the rest it’s known from 06:00 to 22:00)
  for (const j of [wet('22:00'), wet('02:00', '05:00')]) assert.equal(await of(j, WEEKEND), 'This weekend: Saturday dry from 06:00 to 22:00, up to 11°; Sunday dry from 06:00 to 22:00, up to 11°.');
  assert.equal(await of(around('2026-12-27', '23:00'), WEEKEND), 'This weekend: Saturday dry all day, up to 11°; Sunday dry from 06:00 to 22:00, up to 11°.'); assert.equal(await of(wet('14:00'), WEEKEND), 'This weekend: Saturday dry until 14:00, then rain, up to 11°; Sunday dry from 06:00 to 22:00, up to 11°.');
  const both = wet('14:00'), early = wet('02:00', '05:00').hourly.precipitation; Object.assign(both.hourly, { precipitation: both.hourly.precipitation.map((x, i) => Math.max(x, early[i]!)) });
  assert.equal(await of(both, 'what’s the weather on Saturday'), 'Saturday: Dry from 06:00 to 14:00, then rain. 4° to 11°.');
});
test('today is only said to be dry for what’s left of it, as what came before six isn’t known any more', async () => {
  const of = (j: object, now: string) => when(j, now, async (r) => { const i = understand('what’s the weather today', r.clock); assert.ok(i.kind === 'ask'); return (await answer(i, r, told)).say; });
  assert.equal(await of(wet('02:00', '05:00'), '2026-12-26T09:28:00Z'), 'Today: Dry for the rest of the day. 4° to 11°.'); assert.equal(await of(wet('02:00', '05:00'), '2026-12-26T00:28:00Z'), 'Today: Dry from 06:00 to 22:00. 4° to 11°.');
  assert.equal(await of(wet('22:00', '22:00'), '2026-12-26T00:28:00Z'), 'Today: Dry all day. 4° to 11°.'); assert.equal(await of(wet('22:00'), '2026-12-26T09:28:00Z'), 'Today: Dry from 06:00 to 22:00. 4° to 11°.');
});
test('one that goes on past midnight is told of the rain there is then', async () => {
  const SUNDAY = '2026-12-27', run = (j: object, q: string, now = '2026-12-24T10:28:00Z', kept = false) => when(j, now, (r) => says(q, r), envWith(), kept), LATE = 'go for a run on Saturday at 11pm for 2 hours';
  assert.equal(await run(around(SUNDAY, '00:00', '03:00'), LATE), 'Run at 23:00, 2 hours. Dry until 00:00.'); assert.equal(await run(around(SUNDAY, '01:00', '03:00'), LATE), 'Run at 23:00, 2 hours. Dry all day.', 'it’s over by then'); assert.equal(await run(around(SUNDAY, '01:00', '03:00'), LATE.replace('2 hours', '3 hours')), 'Run at 23:00, 3 hours. Dry until 01:00.');
  assert.equal(await run(around(SUNDAY, '00:00', '03:00'), LATE.replace('on Saturday', 'today'), '2026-12-26T12:28:00Z'), 'Run at 23:00, 2 hours. Dry until 00:00.', 'asked that day'); assert.equal(await run(wet('23:00'), LATE), 'Run at 23:00, 2 hours. It’s likely to rain.', 'and wet from the start it’s said as ever');
  // (and the night the clocks go back)
  assert.equal(await run(around(AUTUMN, '00:00', '01:00'), LATE, '2026-10-22T10:28:00Z'), 'Run at 23:00, 2 hours. Dry until 00:00.');
});
test('the same when the clocks change that day, and it’s an hour longer or shorter', async () => {
  for (const day of [AUTUMN, SPRING]) {
    assert.deepEqual(await over(around(day, '20:00'), day, 'plan Sunday around a long ride'), { '0-47': 'Long ride, 3 hours. Dry until 20:00.' }, day);
    for (const from of ['20:00', '23:00']) assert.deepEqual(await over(around(day, from), day, 'will it rain on Sunday evening'), { '0-23': `Yes, rain on Sunday from about ${from}.`, '24-47': `Yes, rain tomorrow from about ${from}.` }, day);
  }
});
test('with no connection, and only the next two days kept, a wet hour that’s there is rain, and it’s never dry on hours that aren’t', async () => {
  const off = (j: object, q: string) => over(j, SATURDAY, q, true), NIGHT = 'Dry from 06:00 to 22:00, 40% chance of rain.';
  assert.deepEqual(await off(wet('14:00'), RIDE), { '0-14': 'Long ride, 3 hours. Dry until 14:00, then rain.', '15-47': 'Long ride, 3 hours. Dry until 14:00.' });
  // (the day's own words are of 06:00 to 22:00, so nothing's said of a time outside them)
  assert.deepEqual(await off(wet('04:00', '06:00'), 'go for a ride on Saturday at 5am'), { '0-5': 'Ride at 05:00.', '6-47': 'Ride at 05:00. It’s likely to rain.' }); assert.deepEqual(await off(wet('22:00'), 'go for a run on Saturday at 10pm'), { '0-22': 'Run at 22:00.', '23-47': 'Run at 22:00. It’s likely to rain.' });
  assert.deepEqual(await off(wet('22:00'), 'go for a run on Saturday at 9pm for 2 hours'), { '0-22': 'Run at 21:00, 2 hours.', '23-47': 'Run at 21:00, 2 hours. Dry until 22:00.' }); assert.deepEqual(await off(wet('22:00'), 'go for a ride on Saturday at 10am'), { '0-22': 'Ride at 10:00. Dry from 06:00 to 22:00.', '23-47': 'Ride at 10:00. Dry until 22:00.' });
  assert.deepEqual(await off(wet('22:00'), 'will it rain on Saturday evening'), { '0-22': `Saturday: ${NIGHT}`, '23-23': 'Yes, rain on Saturday from about 22:00.', '24-47': 'Yes, rain tomorrow from about 22:00.' });
  assert.deepEqual(await off(wet('02:00', '05:00'), 'will it rain on Saturday'), { '0-2': `Probably. Saturday: ${NIGHT}`, '3-23': 'Yes, rain on Saturday from about 02:00.', '24-47': 'Yes, rain tomorrow from about 02:00, on and off until 05:00.' });
  assert.deepEqual(await off(wet('14:00', '15:00', .3), 'will it rain on Saturday'), { '0-14': 'Probably. Saturday: Rain from 14:00 to 15:00, 40% chance of rain.', '15-23': 'Yes, rain on Saturday from about 14:00.', '24-47': 'Yes, rain tomorrow from about 14:00, on and off until 15:00.' });
  assert.deepEqual(await off(wet('14:00'), 'how windy will it be on Saturday evening'), { '0-23': 'Saturday: wind up to 20 km/h.', '24-47': 'Tomorrow evening: wind up to 18 km/h.' }); assert.deepEqual(await off(wet('14:00'), 'how cold will it be on Saturday evening'), { '0-23': 'Saturday: 4° to 11°.', '24-47': 'Tomorrow evening: 4° to 9°.' });
});
test('a day’s hours are the ones there are, and whether they reach its end is known', async () => {
  for (const [day, n, env] of [[SATURDAY, 24, envWith()], [AUTUMN, 25, envWith()], [SPRING, 23, envWith()]] as const) for (let t = Date.parse(instantOn(ZONE, addDays(day, -2), '00:28')), from = Date.parse(instantOn(ZONE, day, '00:00')), end = Date.parse(instantOn(ZONE, day, '24:00')); t < end; t += HOUR) {
    const f = await when(around(day, '14:00'), t, (r) => r.weather(home), env), at = `${dayAt(ZONE, t)} ${timeAt(ZONE, t)}`, to = Math.floor(t / HOUR) * HOUR + 48 * HOUR; assert.equal(hoursOn(f, day).length, Math.min(n, (Math.min(to, end) - from) / HOUR, Math.ceil((end - t) / HOUR)), at); assert.equal(reaches(f, day), to >= end, at);
    assert.equal(reaches(f, day, '12:00'), to >= Date.parse(instantOn(ZONE, day, '12:00')), at); assert.equal(reaches({ ...f, hours: [] }, day), false);
  }
});
test('and a forecast that was kept, with no connection since, says only what it reaches', async () => {
  const j = wet('14:00'), kept = await when(j, '2026-12-24T10:28:00Z', (r) => r.weather(home)), later = { ...records({ things: [], offline: true, clock: { now: Date.parse('2026-12-26T07:28:00Z'), zone: ZONE, today: SATURDAY } }), home, weather: async () => kept };
  assert.equal(await says('will it rain today', later), 'Probably. Today: Dry until 14:00, then rain, 40% chance of rain.'); assert.equal(await says('go for a ride today at 9', later), 'Ride at 09:00. Dry until 14:00, then rain.');
});
test('a day is asked for by itself, and when it can’t be, it’s told from the newest there is', async () => {
  registerHooks({ resolve: (s, c, next) => /\/app\/src\//.test(c.parentURL ?? '') && /^(?:\.\.\/)+data\.ts$/.test(s) ? { url: new URL('./ask-bin-data.ts', import.meta.url).href, shortCircuit: true } : next(s, c) }); const { reads } = await import('../src/screens/ask/reads.ts');
  type Kept = { updated: string; old: boolean } | null; const one = { updated: '2026-12-24T10:00:00.000Z', old: false }, early = { updated: '2026-12-22T10:00:00.000Z', old: true }, late = { ...one, old: true };
  const got = async (day: Kept, two: Kept, want: string | undefined = SATURDAY) => { const asked: string[] = []; app.shop = { route: (_: string, { query }: { query: { day?: string } }) => { const which = query.day ? 'day' : 'two', x = query.day ? day : two; asked.push(which); return { refresh: async () => {}, data: { peek: () => x ? { which, updated: x.updated } : undefined }, error: { peek: () => new Error(which) }, stale: { peek: () => !!x?.old } }; } } as never; const r = reads(), f = await r.weather(home, want).catch((e: Error) => ({ which: e.message })); await r.weather(home, want).catch(() => {}); return `${asked.join()}: ${(f as unknown as { which: string }).which}`; };
  assert.equal(await got(one, one), 'day: day', 'one request, once'); assert.equal(await got(null, one, ''), 'two: two', 'today is in the two'); assert.equal(await got(null, late), 'day,two: two'); assert.equal(await got(early, late), 'day,two: two'); assert.equal(await got(late, early), 'day,two: day'); assert.equal(await got(late, late), 'day,two: day'); assert.equal(await got(late, null), 'day,two: day'); assert.equal(await got(null, null), 'day,two: two', 'and says why it can’t');
});
test('with no home known, setting it is one press away, on the page that asks for it', async () => {
  const r = { ...records({ things: [] }), home: null }, i = understand('will it rain tomorrow', r.clock); assert.ok(i.kind === 'ask'); assert.deepEqual((await answer(i, r, told)).next, { label: 'Set your home', href: '/settings/you' });
});
