// One outing or two.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { thrownAway, sameAs, sameOuting, type Outing } from '../src/same.ts';

const T = Date.parse('2026-07-12T08:00:00Z'), MIN = 60e3, H = 3600;
const outing = (after = 0, o: Partial<Outing> = {}): Outing => ({ sport: 'ride', start: T + after * MIN, secs: 2 * H, from: [], ...o });
/** Asked both ways round, because which arrived first can't matter. */
const same = (a: Outing, b: Outing) => { const s = sameOuting(a, b); assert.equal(sameOuting(b, a), s, 'the same either way round'); return s; };

test('begun within a minute of each other', () => {
  assert.ok(same(outing(), outing(.5))); assert.ok(same(outing(), outing(.5, { secs: 0 }))); assert.ok(same(outing(0, { secs: 0 }), outing(0, { secs: 0 })));
  assert.ok(same(outing(), outing(.9, { secs: 5 * 60 })), 'a watch stopped early');
  // 1.0 says less than a minute, and so does this: with little of either shared, a whole minute is two
  assert.ok(!same(outing(0, { secs: 70 }), outing(1, { secs: 70 })));
});
test('or most of the shorter one is shared, and they began within half an hour', () => {
  assert.ok(same(outing(), outing(10, { secs: 1.8 * H }))); assert.ok(same(outing(), outing(30, { secs: H })));
  assert.ok(!same(outing(), outing(31, { secs: H }))); assert.ok(!same(outing(), outing(29, { secs: 2 * H, start: T + 100 * MIN })));
  // exactly seven tenths is, a second under isn't
  assert.ok(same(outing(0, { secs: 1000 }), outing(5, { secs: 1000 }))); assert.ok(!same(outing(0, { secs: 999 }), outing(5, { secs: 999 })));
});
test('two back to back stay two, and so do two with a stop between', () => {
  assert.ok(!same(outing(0, { secs: 25 * 60 }), outing(25, { secs: 40 * 60 }))); assert.ok(!same(outing(0, { secs: 20 * 60 }), outing(28, { secs: 20 * 60 })));
});
test('not the same sport, unless one of them doesn’t know which it was', () => {
  assert.ok(!same(outing(), outing(0, { sport: 'run' }))); assert.ok(same(outing(), outing(0, { sport: 'other' }))); assert.ok(same(outing(0, { sport: 'other' }), outing(.2, { sport: 'other' })));
});
test('a service that lists each ride once has never listed one twice', () => {
  for (const s of ['strava', 'garmin', 'wahoo', 'apple-health']) assert.ok(!same(outing(0, { from: [s] }), outing(0, { from: [s] })), s);
  assert.ok(same(outing(0, { from: ['strava'] }), outing(0, { from: ['garmin'] }))); assert.ok(!same(outing(0, { from: ['file', 'strava'] }), outing(0, { from: ['garmin', 'strava'] })));
  // but a person may well add the same ride as a FIT and a GPX, or a file of what they recorded here
  assert.ok(same(outing(0, { from: ['file'] }), outing(0, { from: ['file'] }))); assert.ok(same(outing(0, { from: ['recorder'] }), outing(.1, { from: ['file'] })));
});
test('of several, the one that shares most; and of those, the nearest', () => {
  const near = outing(20, { secs: 2 * H }), most = outing(4, { secs: 2 * H }), other = outing(0, { sport: 'swim' });
  assert.equal(sameAs(outing(), [near, other, most]), most); assert.equal(sameAs(outing(), [most, near]), most); assert.equal(sameAs(outing(), [other]), null); assert.equal(sameAs(outing(), []), null);
  // both lie wholly inside it: the overlap is the same, and one began nearer
  const a = outing(12, { secs: H }), b = outing(3, { secs: H }); assert.equal(sameAs(outing(), [a, b]), b); assert.equal(sameAs(outing(), [b, a]), b);
  // a ride begun in the same minute that doesn't say how long it was is still found
  const short = outing(.1, { secs: 0 }); assert.equal(sameAs(outing(), [short]), short);
});
test('a time that isn’t one matches nothing', () => { for (const start of [NaN, Infinity]) { assert.ok(!same(outing(), outing(0, { start }))); assert.ok(!thrownAway(T, start)); } assert.ok(same(outing(), outing(0, { secs: NaN }))); assert.ok(same(outing(), outing(0, { secs: -5 }))); });
test('one thrown away here is known by when it began, and by nothing else', () => { assert.ok(thrownAway(T, T + 59_999)); assert.ok(thrownAway(T + 59_999, T)); assert.ok(!thrownAway(T, T + MIN)); });
