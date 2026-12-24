// What You says of how much has been done, and when that was.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { noneSaid, rowSaid, sinceSaid, spanName, totalsOf } from '../src/screens/fitness/you-said.ts'; import { answers } from './fit-answers.ts';

const t = answers['fitness.totals'];
test('a week, a month and a year are called what they are, though what’s kept is from before', () => {
  assert.equal(spanName('week', '2026-12-22', '2026-12-24'), 'This week'); assert.equal(spanName('week', '2026-12-20', '2026-12-21'), 'Last week'); assert.match(spanName('week', '2026-11-18', '2026-12-24'), /16.*22 November/); assert.equal(spanName('month', '2026-11-30', '2026-12-01'), 'November'); assert.equal(spanName('month', '2026-12-31', '2027-01-01'), 'December 2026'); assert.equal(spanName('year', '2026-12-31', '2027-01-01'), '2026');
});
test('only what there’s something of is said, the furthest first', () => {
  assert.deepEqual(totalsOf(t, 'week').map((x) => x.label), ['distance', 'climbing', 'time', 'ride']); assert.deepEqual(totalsOf(t, 'year').map((x) => [x.value, x.label])[3], ['121', 'rides']); const flat = { ...t, sport: 'swim' as const, week: { count: 2, minutes: 90, distance: 3000, climb: 0 } }; assert.deepEqual(totalsOf(flat, 'week').map((x) => x.label), ['distance', 'time', 'swims']);
  assert.deepEqual(totalsOf({ ...t, sport: 'strength', week: { count: 1, minutes: 40, distance: 0, climb: 0 } }, 'week').map((x) => x.label), ['time', 'activity']); assert.deepEqual(totalsOf({ ...t, week: { count: 0, minutes: 0, distance: 0, climb: 0 } }, 'week'), []);
});
test('with none of what’s added up, it says of what', () => { assert.equal(noneSaid('ride'), 'No rides recorded.'); assert.equal(noneSaid('strength'), 'No strength work recorded.'); assert.equal(noneSaid('other'), 'Nothing recorded.'); assert.equal(noneSaid(null), 'Nothing recorded.'); });
test('days in a row are said when there’s a row of them, and only while that’s known to be so', () => { assert.equal(rowSaid(t, t.on), '4 days in a row'); assert.equal(rowSaid({ ...t, row: 1 }, t.on), ''); assert.equal(rowSaid(t, '2026-12-28'), ''); assert.equal(rowSaid(undefined, t.on), ''); });
test('how many and since when', () => { assert.equal(sinceSaid(148, '2021-10-04', '2026-12-22'), '148 activities since 4 October 2021'); assert.equal(sinceSaid(1, null, '2026-12-22'), '1 activity'); assert.equal(sinceSaid(0, null, '2026-12-22'), 'Nothing recorded yet'); });
