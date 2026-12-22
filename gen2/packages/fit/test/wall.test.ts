// Whose day it is: a Worker's clock is always at UTC, and 1.0's engines ask the clock.
process.env.TZ = 'UTC';
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { addDays, startOfDay, DAY } from '../src/gen1.js'; import { dayOf, oldDay, toWall, wallOf } from '../src/wall.ts';

const at = Date.parse, LONDON = 'Europe/London', on = (iso: string, zone: string) => dayOf(toWall(at(iso), zone));

test('twenty past midnight in July in London is that day, and not the day before', () => {
  assert.equal(on('2026-07-11T23:20:00Z', LONDON), '2026-07-12'); assert.equal(on('2026-01-11T23:20:00Z', LONDON), '2026-01-11');
  assert.equal(new Date(toWall(at('2026-07-11T23:20:00Z'), LONDON)).toISOString(), '2026-07-12T00:20:00.000Z');
});
test('1.0’s own start of the day agrees, with the clock here at UTC', () => {
  for (const zone of [LONDON, 'Pacific/Auckland', 'America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Kiritimati', 'Pacific/Niue']) for (let i = 0; i < 400; i++) {
    const wall = toWall(at('2026-01-01T00:20:00Z') + i * 23 * 36e5, zone), day = dayOf(wall);
    assert.equal(startOfDay(wall), wallOf(day), `${zone} ${day}`); assert.equal(dayOf(addDays(startOfDay(wall), 1)), dayOf(wallOf(day) + DAY));
  }
});
test('both clock changes keep every day, once and in order', () => {
  for (const [zone, from, to] of [[LONDON, '2026-03-28', '2026-03-31'], [LONDON, '2026-10-24', '2026-10-27'], ['America/Los_Angeles', '2026-03-07', '2026-03-10'], ['America/Los_Angeles', '2026-10-31', '2026-11-03'], ['Pacific/Auckland', '2026-04-04', '2026-04-07'], ['Pacific/Auckland', '2026-09-26', '2026-09-29'], ['Australia/Lord_Howe', '2026-10-03', '2026-10-06']] as const) {
    const days: string[] = []; for (let t = at(`${from}T12:00:00Z`) - 2 * DAY; t < at(`${to}T12:00:00Z`) + 2 * DAY; t += 5 * 60e3) { const d = dayOf(toWall(t, zone)); if (d !== days.at(-1)) days.push(d); }
    assert.equal(new Set(days).size, days.length, `${zone} ${from}`); days.forEach((d, i) => { if (i) assert.equal(wallOf(d) - wallOf(days[i - 1]!), DAY); });
  }
  // the minute it changes: 00:59:59 then 02:00:00, and 01:59:59 then 01:00:00
  const read = (iso: string) => new Date(toWall(at(iso), LONDON)).toISOString().slice(11, 19);
  assert.deepEqual([read('2026-03-29T00:59:59Z'), read('2026-03-29T01:00:00Z'), read('2026-10-25T00:59:59Z'), read('2026-10-25T01:00:00Z')], ['00:59:59', '02:00:00', '01:59:59', '01:00:00']);
});
test('Auckland is most of a day ahead, and Los Angeles behind', () => {
  assert.equal(on('2026-12-21T11:30:00Z', 'Pacific/Auckland'), '2026-12-22'); assert.equal(on('2026-12-22T07:30:00Z', 'America/Los_Angeles'), '2026-12-21');
  assert.equal(on('2026-12-31T23:30:00Z', 'Asia/Kolkata'), '2027-01-01'); assert.equal(on('2028-02-29T23:30:00Z', LONDON), '2028-02-29');
});
test('1.0’s midnights are their day again, from this phone or one some zones away', () => {
  // midnight on a phone in each zone, or the first moment after it where the clocks skip it, read back for someone at home in London
  const midnight = (day: string, zone: string) => { for (let t = wallOf(day) - 14 * 36e5; ; t += 15 * 60e3) if (toWall(t, zone) >= wallOf(day)) return t; };
  for (const day of ['2026-01-10', '2026-03-28', '2026-03-29', '2026-03-30', '2026-07-12', '2026-10-24', '2026-10-25', '2026-10-26', '2026-12-31'])
    for (const zone of [LONDON, 'Europe/Paris', 'Atlantic/Azores', 'America/New_York', 'America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Noumea']) assert.equal(oldDay(midnight(day, zone), LONDON), day, `${day} from ${zone}`);
  assert.equal(oldDay(midnight('2026-09-27', 'Pacific/Auckland'), 'Pacific/Auckland'), '2026-09-27');
});
test('a day and its midnight are each other’s, and a zone nobody has is said', () => {
  assert.equal(wallOf('2026-07-12'), at('2026-07-12T00:00:00Z')); assert.equal(dayOf(wallOf('2026-07-12')), '2026-07-12'); assert.equal(dayOf(wallOf('2026-07-12') - 1), '2026-07-11'); assert.equal(dayOf(toWall(at('1969-12-31T23:30:00Z'), 'UTC')), '1969-12-31');
  assert.throws(() => toWall(0, 'Atlantis/Middle'), RangeError);
});
