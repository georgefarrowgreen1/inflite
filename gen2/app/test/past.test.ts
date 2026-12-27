// What's behind us and what isn't: anything whose time has gone, but never something still to do. And how a change is said in one line.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Moment } from '../src/parts/kinds.ts'; import { halves, nextOf, over, type View } from '../src/parts/days.ts'; import { changedSaid, stillNews } from '../src/parts/said.ts';

const today = '2026-12-21', at = (t: string) => `${today}T${t}:00Z`, now = Date.parse(at('13:05')), line = (type: Moment['type'], title: string, t?: string, more: Partial<Moment> = {}): Moment => ({ id: title, type, title, slot: t ? 'timed' : 'to-do', ...(t ? { at: at(t) } : {}), source: 'inflite', space: 'me', past: false, actions: [], ...more });
const call = line('task', 'Call the plumber', '12:00'), dentist = line('event', 'Dentist', '09:30', { until: at('10:00') }), dinner = line('event', 'Dinner', '19:00');
test('a to-do is only behind us once it’s done, however late it is', () => {
  assert.equal(over(call, now), false); assert.equal(over({ ...call, past: true }, now), true); assert.equal(over(dentist, now), true); assert.equal(over(dinner, now), false);
  assert.deepEqual(halves([dentist, call, dinner], now).map((x) => x.map((m) => m.title)), [['Dentist'], ['Call the plumber', 'Dinner']], 'so it’s among what’s next, with its button');
});
test('but it isn’t what’s on now', () => {
  const day = (...moments: Moment[]) => [{ date: today, zone: 'Europe/London', moments } as unknown as View], next = (all: View[]) => nextOf(all, today, today, now, () => true)?.title; assert.equal(next(day(dentist, call, dinner)), 'Dinner'); assert.equal(next(day(dentist, call)), 'Call the plumber', 'unless there’s nothing else');
});
test('what was changed is said in one go', () => {
  const said = (title: string, by: 'member' | 'rule' | 'token', text?: string) => changedSaid({ title, by, text, at: at('06:30'), undo: true }, 'Europe/London', now); assert.equal(said('Tom changed this', 'member'), 'Tom changed this at 06:30.'); assert.equal(said('One of your apps changed this', 'token'), 'One of your apps changed this at 06:30.', 'who did it is said once');
  assert.equal(said('Moved from Sunday', 'rule', 'Sunday is windy all day'), 'Moved from Sunday. Sunday is windy all day. A rule of yours did this at 06:30.'); assert.equal(said('Moved to 19:00', 'member'), 'Moved to 19:00. At 06:30.', 'two times aren’t run together');
});
test('somebody else’s app is never said to be yours', () => {
  const said = (title: string, by: 'token' | 'ask' | 'rule' | 'member', whose?: string) => changedSaid({ title, text: 'Ask everyone in Home', by, at: at('06:30'), undo: true }, 'Europe/London', now, whose);
  assert.equal(said('Ask about “Lunch”', 'token', 'Maya'), 'An app Maya uses wrote this, and Maya asked you at 06:30.'); assert.equal(said('Settle “Lunch”', 'token', 'Maya'), 'Settle “Lunch” Ask everyone in Home. An app someone here uses did this at 06:30.');
  for (const by of ['token', 'ask', 'rule'] as const) assert.doesNotMatch(said('Moved', by, 'Maya'), /you/i); assert.equal(said('Moved', 'token'), 'Moved. Ask everyone in Home. Something you let in did this at 06:30.'); assert.equal(said('Moved to 19:00', 'member', 'Maya'), said('Moved to 19:00', 'member'));
  assert.equal(changedSaid({ title: 'Moved', by: 'token', other: true, at: at('06:30'), undo: true }, 'Europe/London', now), 'Moved. An app someone here uses did this at 06:30.', 'not even to whoever’s it is');
});
test('what was changed is news for a week, and never when it was you', () => {
  const news = (days: number, by: 'rule' | 'you' = 'rule') => stillNews({ title: 'Moved from Sunday', by, at: new Date(now - days * 864e5).toISOString(), undo: true }, now); assert.equal(news(0), true); assert.equal(news(6.9), true); assert.equal(news(7), false); assert.equal(news(1, 'you'), false); assert.equal(stillNews(undefined, now), false);
});
