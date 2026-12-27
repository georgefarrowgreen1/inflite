// What was checked in a plan, and what it runs into, in words: ../src/parts/checked-said.ts.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { clashSaid, hadSaid, lookedAt, nowSaid, untickSaid, type Checked } from '../src/parts/checked-said.ts';

const c = { today: '2027-01-04', zone: 'Europe/London' }, spin = { id: '1', item: { type: 'activity', title: 'Long ride', data: { sport: 'ride' }, starts: '2027-01-05T10:00:00.000Z' } }, gran = { id: '2', item: { type: 'event', title: 'See Gran', data: {}, starts: '2027-01-12T14:00:00.000Z' } };
const thing = (o: Partial<Checked['things'][number]> = {}): Checked['things'][number] => ({ key: '1', title: 'Long ride', type: 'activity', sport: 'ride', times: [{ start: '2027-01-09T09:00:00.000Z', end: '2027-01-09T12:00:00.000Z', sky: 'Dry until 13:00' }], had: '2027-01-10T14:00:00.000Z', why: ['wet', 'dark'], ...o }), week = (o: Partial<Checked> = {}): Checked => ({ title: 'Next week', by: 'Claude', waiting: true, unseen: false, from: '2027-01-05', to: '2027-01-12', things: [thing()], ...o });

test('what it runs into, and that the app isn’t told', () => {
  const at = { step: '1', space: 'Home', title: 'Birthday tea', start: '2027-01-05T10:30:00.000Z' }; assert.equal(clashSaid(at, [spin, gran], 'Claude', c), 'Your ride on Tuesday runs into “Birthday tea” at Home. Claude can’t see that, and isn’t told.');
  assert.equal(clashSaid({ ...at, step: '2', space: '' }, [spin, gran], 'Claude', c), '“See Gran” on Tuesday 12 January runs into “Birthday tea”. Claude can’t see that, and isn’t told.'); assert.match(clashSaid({ ...at, seen: true, since: true }, [spin], 'Claude', c), /“Birthday tea” at Home\. It’s been added since this was put forward\.$/); assert.match(clashSaid({ ...at, seen: true }, [spin], 'Claude', c), /at Home\. Claude can see that\.$/); assert.ok(!clashSaid({ ...at, seen: true }, [spin], 'Claude', c).includes('can’t see'));
  assert.equal(untickSaid([at], [spin, gran], 'Claude'), 'Untick the ride if you’d rather not. Claude is told only which ones you approved, and never why.'); assert.match(untickSaid([at, { ...at, step: '2' }], [spin, gran], 'Claude'), /^Untick those/); assert.match(untickSaid([at], [spin], 'Claude'), /throw it away/);
});
test('what it had first, why not, and when it is now', () => {
  assert.equal(hadSaid(thing(), 'Claude', c), 'Claude had Sunday at 14:00. Rain, and dark for part of it.'); assert.equal(nowSaid(thing(), c), 'Saturday at 09:00. Dry until 13:00.');
  assert.equal(hadSaid(thing({ why: ['busy'], had: '2027-01-05T15:00:00.000Z', into: { title: 'Dentist', start: '2027-01-05T15:30:00.000Z' } }), 'Claude', c), 'Claude had Tuesday at 15:00. “Dentist” is on at 15:30.'); assert.equal(hadSaid(thing({ why: ['busy'] }), undefined, c), 'It had Sunday at 14:00. Something else on then.');
  assert.equal(nowSaid(thing({ times: [{ start: '2027-01-07T14:00:00.000Z', end: '2027-01-07T15:00:00.000Z', leave: '2027-01-07T13:25:00.000Z' }] }), c), 'Thursday at 14:00. Leave at 13:25.');
});
test('what couldn’t be looked at is said', () => {
  assert.deepEqual(lookedAt(week()).map((x) => [x.title, x.not]), [['What’s already in your day', undefined], ['Time to get there', undefined], ['Weather and daylight', undefined], ['How you like things', undefined]]);
  const not = lookedAt(week({ unseen: true, things: [thing({ unchecked: ['weather', 'travel'] })] })).map((x) => x.not); assert.equal(not[0], 'Only what Claude can see'); assert.match(not[1]!, /“Long ride”/); assert.match(not[2]!, /“Long ride”/); assert.equal(not[3], undefined);
});
