// Which of someone's numbers counted on which day.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { numbersOn, usedOn, type NumberEntry } from '../src/numbers.ts';
const ftp = (day: string, value: number, how: NumberEntry['how'] = 'you'): NumberEntry => ({ what: 'ftp', day, value, how });

test('an FTP changed on the 14th counts from the 14th, and nothing before it moves', () => {
  const all = [ftp('2026-01-01', 240), ftp('2026-11-14', 260)];
  assert.equal(usedOn(all, '2026-11-13').ftp, 240); assert.equal(usedOn(all, '2026-11-14').ftp, 260); assert.equal(usedOn(all, '2027-03-01').ftp, 260); assert.deepEqual(numbersOn(all, '2026-11-20'), { ftp: { value: 260, since: '2026-11-14', how: 'you' } });
});
test('before the first there’s none, and it isn’t there', () => {
  assert.deepEqual(numbersOn([ftp('2026-06-01', 240)], '2026-05-31'), {}); assert.deepEqual(usedOn([], '2026-05-31'), {}); assert.ok(!('ftp' in usedOn([ftp('2026-06-01', 240)], '2026-05-31')));
});
test('any order gives the same, and of two on one day what they said themselves wins', () => {
  const all: NumberEntry[] = [ftp('2026-03-01', 230, 'older'), ftp('2026-05-01', 250, 'seen'), ftp('2026-05-01', 245), { what: 'heart', day: '2026-02-01', value: 168, how: 'you' }, { what: 'weight', day: '2026-05-01', value: 71.5, how: 'you' }, { what: 'swim', day: '2026-05-02', value: 104, how: 'you' }];
  const want = numbersOn(all, '2026-05-01'); assert.deepEqual(want, { ftp: { value: 245, since: '2026-05-01', how: 'you' }, heart: { value: 168, since: '2026-02-01', how: 'you' }, weight: { value: 71.5, since: '2026-05-01', how: 'you' } });
  for (const some of [[...all].reverse(), [all[2]!, all[0]!, all[5]!, all[1]!, all[4]!, all[3]!]]) assert.deepEqual(numbersOn(some, '2026-05-01'), want);
  // two the same way on one day: the higher, whichever's read first
  assert.equal(usedOn([ftp('2026-05-01', 250), ftp('2026-05-01', 245)], '2026-05-01').ftp, usedOn([ftp('2026-05-01', 245), ftp('2026-05-01', 250)], '2026-05-01').ftp);
});
test('only what the sums use goes with a sum', () => {
  const all: NumberEntry[] = (['ftp', 'heart', 'max', 'rest', 'weight', 'height', 'run', 'swim'] as const).map((what, i) => ({ what, day: '2026-01-01', value: 100 + i, how: 'you' }));
  assert.deepEqual(usedOn(all, '2026-02-01'), { ftp: 100, heart: 101, max: 102, run: 106, swim: 107 });
});
