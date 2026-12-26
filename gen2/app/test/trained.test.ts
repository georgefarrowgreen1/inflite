// A plan about their training, once it's been said yes to, and when its day has gone.
import test from 'node:test'; import assert from 'node:assert/strict';
import { receiptOf } from '../src/screens/ask/planner.ts'; import { gone } from '../src/screens/ask/leave-out.ts'; import type { Step } from '../src/screens/ask/records.ts'; import type { Clock } from '../src/screens/ask/when.ts';

const NOW = Date.parse('2027-01-04T09:00:00Z'), c = { now: NOW, zone: 'Europe/London', today: '2027-01-04' } as Clock, step = (id: string, training: object, args = {}) => ({ id, do: 'training', when: '', say: 'All of it, at length.', training, args }) as unknown as Step;
const hills = { id: 'session', sport: 'ride', kind: 'Threshold', name: 'Four by eight', about: '', steps: [{ kind: 'steady', secs: 3600, from: .7 }] }, session = (day: string, more = {}) => step('1', { what: 'session', day, workout: hills, ...more }, { minutes: 60 });
test('what came of it is short, and says where to look', () => {
  assert.deepEqual(receiptOf([session('2027-01-05')], c, 'p'), { title: 'Done. One thing changed.', text: '“Four by eight” is in your calendar.', go: { label: 'See the day', href: '/day/2027-01-05' } });
  const r = receiptOf([step('1', { what: 'number', name: 'ftp', value: 262, day: c.today }), step('2', { what: 'number', name: 'weight', value: 71, day: c.today }), step('3', { what: 'settings', aim: 'threshold' })], c, 'p'); assert.equal(r.text, 'Your numbers are changed. Your plan’s been made again.'); assert.deepEqual(r.go, { label: 'Open Fitness', href: '/fitness' });
  assert.equal(receiptOf([step('1', { what: 'went', completion: 'completed', reason: 'none', effort: 5 })], c, 'p').text, 'How it went is kept.');
});
test('a session’s time goes by; a number’s doesn’t', () => {
  const made = NOW - 3 * 864e5, over = (s: Step) => gone(s, made, c); assert.deepEqual([over(session('2027-01-03')), over(session('2027-01-04')), over(session('2027-01-04', { starts: '2027-01-04T07:30:00Z' })), over(session('2027-01-04', { starts: '2027-01-04T08:30:00Z' }))], [true, false, true, false]);
  assert.equal(over(step('1', { what: 'number', name: 'ftp', value: 262, day: '2027-01-02' })), false);
});
