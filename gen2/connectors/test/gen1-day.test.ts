// What repeats in someone's mail, as the first generation's Today gives it: each date it shows has the next few beside it, so most are given more than once.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import day from '../gen1-day.ts'; import { fake, sync } from './fake.ts';

const DAY = 864e5, t = Date.parse('2026-12-24T18:00:00Z'), WEEK = 7 * DAY, at = (n: number) => new Date(n).toISOString();
/** A ride every Thursday, as its card has it: `on` are the dates it shows, and `dates` all of them, the one on 7 January an hour later than it was. */
const card = (on: number[], dates: { start: number; was?: number; cancelled?: boolean }[], tz: string | null = null, name = (n: number) => `ride~${at(n).slice(0, 10).replaceAll('-', '')}`) => ({ v: 2, tz: 'Europe/London', cards: { mail: { state: 'ok', ahead: on.map((i) => ({ id: name(dates[i]!.was ?? dates[i]!.start), kind: 'booking', title: 'Thursday ride', start: dates[i]!.start, end: dates[i]!.start + 72e5, tz, ...dates[i]!.was ? { was: dates[i]!.was } : {}, next: dates })) } } });
const DATES = [{ start: t }, { start: t + WEEK }, { start: t + 2 * WEEK + 36e5, was: t + 2 * WEEK }, { start: t + 3 * WEEK }];

test('each date of a repeat is there once, under the name its day has there', async () => {
  const { items } = await sync(day, fake({ gen1: () => card([0, 1], DATES) }));
  assert.deepEqual([...items.values()].map((f) => [f.ref, f.starts]).sort(), [['booking:ride~20261224', at(t)], ['booking:ride~20261231', at(t + WEEK)], ['booking:ride~20270107', at(t + 2 * WEEK + 36e5)], ['booking:ride~20270114', at(t + 3 * WEEK)]]);
});
test('a date that comes near enough to be shown by itself is still the same one, and one that’s cancelled goes', async () => {
  let said = card([0, 1], DATES); const api = fake({ gen1: () => said }), a = await sync(day, api); const [, two, three, four] = DATES as [object, typeof DATES[0], typeof DATES[0], typeof DATES[0]]; said = card([0, 1], [two, three, { ...four, cancelled: true }]); const b = await sync(day, api, a);
  assert.deepEqual(b.gone.sort(), ['booking:ride~20261224', 'booking:ride~20270114']); assert.deepEqual([...b.items.keys()].sort(), ['booking:ride~20261231', 'booking:ride~20270107']);
});
test('one that’s been given words of its own is there once, with those', async () => {
  const said = card([0, 1], DATES); said.cards.mail.ahead[1]!.title = 'Thursday ride, the long way'; const { items } = await sync(day, fake({ gen1: () => said }));
  assert.deepEqual([...items.values()].filter((f) => f.starts === at(t + WEEK)).map((f) => f.title), ['Thursday ride, the long way']); assert.equal(items.size, 4);
});
test('a day is by the clock it was booked on; and where the names aren’t days, every one is still there once', async () => {
  // (half past midnight in Auckland is the day before in UTC)
  const nz = [Date.parse('2026-12-23T11:30:00Z'), Date.parse('2026-12-30T11:30:00Z')], a = await sync(day, fake({ gen1: () => card([0], nz.map((start) => ({ start })), 'Pacific/Auckland', () => 'ride~20261224') })); assert.deepEqual([...a.items.keys()].sort(), ['booking:ride~20261224', 'booking:ride~20261231']);
  const b = await sync(day, fake({ gen1: () => card([0, 1], DATES, null, (n) => `odd-${n === t ? 'a' : 'b'}`) })); assert.equal(new Set([...b.items.values()].map((f) => f.starts)).size, b.items.size); assert.equal(b.items.size, 4);
});
