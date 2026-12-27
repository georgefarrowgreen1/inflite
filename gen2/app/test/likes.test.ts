// How what someone likes is said: the three InFlite checks, and who suggested a line.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { beforeSaid, byOf, clearSaid, heedSaid, onceSaid, roomSaid, suggestedSaid } from '../src/parts/likes.ts'; import { look } from '../src/router.ts';
const ZONE = 'Europe/London', now = Date.parse('2026-12-21T09:00:00Z');

test('times kept clear are said the way anyone would', () => {
  for (const [days, from, to, want] of [[[7], '17:00', '22:00', 'Sunday evenings'], [[1, 2, 3, 4, 5], '18:00', '00:00', 'Weekday evenings'], [[6, 7], '08:00', '12:00', 'Weekend mornings'], [[1, 5], '12:00', '17:00', 'Monday and Friday afternoons'], [[1, 2, 3, 4, 5, 6, 7], '18:00', '23:00', 'Every evening'], [[7], '00:00', '00:00', 'Sundays'], [[1, 2, 3, 4, 5, 6, 7], '12:30', '13:15', 'Every day, 12:30 to 13:15'],
    [[6, 7], '09:00', '09:00', 'Weekends, 09:00 to 09:00 the next day'], [[5], '22:00', '06:00', 'Fridays, 22:00 to 06:00 the next day'], [[2, 4, 6], '14:00', '15:30', 'Tuesdays, Thursdays and Saturdays, 14:00 to 15:30']] as const) assert.equal(onceSaid({ days: [...days], from, to }), want);
  assert.equal(clearSaid([]), 'Nothing yet'); assert.equal(clearSaid([{ days: [7], from: '17:00', to: '22:00' }, { days: [1, 2, 3, 4, 5], from: '12:30', to: '13:15' }]), 'Sunday evenings. Weekdays, 12:30 to 13:15');
});
test('so are the other two', () => { assert.deepEqual([beforeSaid('08:00'), beforeSaid(null)], ['08:00', 'Any time']); assert.deepEqual([0, 15, 30, 60, 75, 90, 120].map(roomSaid), ['None', '15 minutes', '30 minutes', '1 hour', '1 hour 15 minutes', '1 hour 30 minutes', '2 hours']); });
test('who suggested it, and never as if InFlite knew who that is when it doesn’t', () => {
  const x = { who: 'Claude', known: true, mailed: true, at: '2026-12-21T08:59:30Z' }; assert.equal(suggestedSaid(x, ZONE, now), 'Claude suggested it, just now.'); assert.equal(heedSaid(x), 'Claude has been able to read Mail, so this could have come from an email.'); assert.equal(heedSaid({ ...x, mailed: false }), null);
  assert.equal(suggestedSaid({ ...x, known: false, at: '2026-12-21T07:30:00Z' }, ZONE, now), 'An app that calls itself “Claude” suggested it, at 07:30.'); assert.equal(heedSaid({ ...x, known: false }), 'It has been able to read Mail, so this could have come from an email.'); assert.equal(suggestedSaid({ ...x, at: '2026-12-20T07:30:00Z' }, ZONE, now), 'Claude suggested it, yesterday at 07:30.');
});
test('in the list, too', () => { assert.deepEqual([{ who: 'Claude', known: true }, { who: 'Claude', known: false }, {}].map(byOf), ['Claude', 'An app that calls itself “Claude”', 'An assistant']); });
test('the page that asks is on its own, and the list is beside Settings', () => {
  const ask = look('/ask/like/lik_abc'), list = look('/settings/likes'); assert.deepEqual([ask.list.screen, ask.list.params.like, ask.bare, ask.open], ['likes', 'lik_abc', true, false]); assert.deepEqual([list.pane?.screen, list.list.screen, list.bare], ['likes', 'settings', false]); assert.equal(look('/ask/con_abc').list.screen, 'ask'); assert.equal(look('/ask/plan/pln_abc').list.screen, 'ask');
});
