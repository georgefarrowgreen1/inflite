// What a model's own answer says that what was found says otherwise is caught, and an answer that's right, however it's put, never is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gainsaid, type Known } from '../src/screens/ask/next/gainsaid.ts';
const TODAY = '2027-01-12', k = (more: Partial<Known> = {}): Known => ({ kinds: [], today: TODAY, it: 'Dentist', things: [{ name: 'Dentist', times: [615, 645, 590], days: ['2027-01-14'] }, { name: 'Choir practice', times: [1170, 1260], days: ['2027-01-15'] }, { name: 'Post the parcel', times: [], days: ['2027-01-11'], done: true }, { name: 'Ring Ben', times: [], days: ['2027-01-13'], open: true }], long: 30, left: [2880], ...more });
const d = (title: string, says?: string) => ({ title, ...(says ? { says } : {}), laid: [] }), wrong = (title: string, says?: string, more: Partial<Known> = {}): number => gainsaid(d(title, says), k(more)).length;
test('another thing’s hour or day put to this one is caught', () => {
  assert.equal(wrong('The dentist is at 19:30'), 1); assert.equal(wrong('Dentist is on Friday'), 1); assert.equal(wrong('Choir practice starts at 10:15'), 1); assert.equal(wrong('Choir practice is tomorrow'), 1);
  for (const s of ['The dentist is at 10:15', 'The dentist is on Thursday', 'The dentist is on Thursday at 10:15, and choir practice is at 19:30 on Friday', 'The dentist isn’t on Friday', 'After the dentist it’s clear until 19:30', 'The dentist is from 10:15 to 10:45, so leave at 9:50', 'Choir practice is in 3 days', 'The dentist is on 14 January']) assert.deepEqual(gainsaid(d(s), k()), [], s);
});
test('what’s done isn’t still to do, and what isn’t done hasn’t been', () => { assert.equal(wrong('Post the parcel is still to do'), 1); assert.equal(wrong('Ring Ben is done'), 1); for (const s of ['Post the parcel is done', 'Post the parcel was ticked off yesterday', 'Ring Ben isn’t done yet', 'Ring Ben is still to do']) assert.deepEqual(gainsaid(d(s), k()), [], s); });
test('a length, a wait and an age are held to what they come to, where that’s what was asked', () => {
  assert.equal(wrong('45 minutes', undefined, { kinds: ['long'] }), 1); assert.equal(wrong('30 minutes', 'It’s from 10:15 to 10:45.', { kinds: ['long'] }), 0); assert.equal(wrong('Half an hour', undefined, { kinds: ['long'] }), 0); assert.equal(wrong('45 minutes'), 0, 'nobody asked how long it is');
  assert.equal(wrong('5 days', undefined, { kinds: ['left'] }), 1); assert.equal(wrong('2 days', undefined, { kinds: ['left'] }), 0); assert.equal(wrong('41', undefined, { kinds: ['age'], ages: [36, 37] }), 1); assert.equal(wrong('37', undefined, { kinds: ['age'], ages: [36, 37] }), 0);
});
test('what’s there isn’t told as missing, nor what’s in the Bin as on', () => { assert.equal(wrong('The dentist isn’t in your diary'), 1); assert.equal(wrong('No, it isn’t on Friday'), 0); const { it: _, ...gone } = k({ gone: 'Piano exam', things: [] }); assert.equal(gainsaid(d('Yes, at 10:00'), gone).length, 1); assert.equal(gainsaid(d('No, it was removed'), gone).length, 0); });
test('where it may be another thing that they mean, nobody’s held to it', () => { const { it: _, long: __, left: ___, ...loose } = k({ kinds: ['long'] }); assert.deepEqual(gainsaid(d('About 90 minutes'), loose), []); });
test('what could be isn’t held to what is, and saying that something isn’t here is so where more was asked than was read', () => {
  for (const s of ['The dentist could be moved to Friday', 'You might fit the dentist in on Friday', 'Choir practice would have to be at 18:00']) assert.deepEqual(gainsaid(d(s), k()), [], s); assert.equal(wrong('The dentist is on Friday', 'It could be moved.'), 1, 'and what is still is');
  assert.equal(wrong('Nothing here says'), 1); assert.equal(wrong('Nothing here says', undefined, { unread: true }), 0); assert.equal(wrong('The dentist isn’t here', undefined, { unread: true }), 1, 'it’s there, whatever else was asked of it');
});
test('nights are one fewer than the days, and between two of them is what it comes to', () => {
  const trip = { kinds: ['long'] as Known['kinds'], long: 4 * 1440, nights: 3 * 1440 }; assert.equal(wrong('3 nights', undefined, trip), 0); assert.equal(wrong('4 days', undefined, trip), 0); assert.equal(wrong('5 nights', undefined, trip), 1); assert.equal(wrong('3 days', undefined, trip), wrong('3 days', undefined, { kinds: ['long'], long: 4 * 1440 }), 'days are never held to the nights');
  const { it: _, long: __, left: ___, ...two } = k({ kinds: ['long'], apart: [645] }); assert.deepEqual(gainsaid(d('11 hours'), two), []); assert.equal(gainsaid(d('2 days'), two).length, 1);
});
