// The parts of Ask's talk that are only sums: how hours and days are said, what waits for gold, and how long a talk lasts. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DAYS, HOURS, isOver, talkOf, waitsIn } from '../src/screens/ask/mind/talk-now.ts'; import { daySaid, hourSaid } from '../src/screens/ask/mind/talk-words.ts';
import type { Minded } from '../src/screens/ask/mind/types.ts';

const TODAY = '2027-04-16', NOW = Date.parse('2027-04-16T08:41:00Z'), one = (id: string, more: Partial<Minded> = {}): Minded => ({ id, asked: id, on: '/week', at: NOW, state: 'made', finds: [], reply: { title: id, blocks: [], next: [] }, ...more }), change = (day?: string) => ({ steps: [], blocks: [], keep: 'Keep it', ...(day ? { day } : {}) });
test('an hour and a day are said as anybody would', () => { assert.deepEqual([480, 440, 0, 720, 1080, 805].map(hourSaid), ['eight', '7:20', 'midnight', 'midday', 'six', '1:25']); assert.deepEqual(['2027-04-16', '2027-04-17', '2027-04-22', '2027-04-23', '2027-04-15'].map((d) => daySaid(d, TODAY)), ['today', 'Saturday', 'Thursday', '23 April', 'yesterday']); });
test('what waits for gold waits however much is said since, until it’s kept or its day has gone', () => {
  const ride = one('ride', { change: change('2027-04-17') }), more = Array.from({ length: 9 }, (_, i) => one(`q${i}`)); assert.equal(waitsIn([ride, ...more])?.id, 'ride'); assert.equal(waitsIn([{ ...ride, state: 'done' }, ...more]), undefined); assert.equal(waitsIn([ride], '2027-04-17')?.id, 'ride', 'on the day itself it still can be'); assert.equal(waitsIn([ride], '2027-04-18'), undefined); assert.equal(waitsIn([{ ...ride, first: true }]), undefined, 'an offer isn’t theirs');
});
test('a talk lasts two hours, or as long as something waits, and thirty days at most', () => {
  const said = [one('a'), one('b')], waits = [one('ride', { change: change('2027-04-17') }), one('b')]; assert.equal(isOver([], NOW, TODAY), false); assert.equal(isOver(said, NOW + HOURS, TODAY), false); assert.equal(isOver(said, NOW + HOURS + 1, TODAY), true); assert.equal(isOver(waits, NOW + 20 * 3600e3, '2027-04-17'), false); assert.equal(isOver(waits, NOW + 40 * 3600e3, '2027-04-18'), true, 'its day has gone'); assert.equal(isOver([one('note', { change: change() })], NOW + 40 * 3600e3, '2027-04-18'), false, 'a note has no day to miss'); assert.equal(isOver([one('far', { change: change('2027-08-01') })], NOW + DAYS + 1, '2027-05-17'), true);
  assert.deepEqual(talkOf([one('x', { first: true }), one('y', { reply: undefined }), one('z')]).map((m) => m.id), ['z']);
});
