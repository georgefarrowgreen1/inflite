// SAID: every change says so. A device goes on trusting an answer until it hears that something it's made from has changed (packages/client/src/trust.ts), so a change
// that's written and not said is shown as it was for hours. On the real services in the household of scene.ts, everything that writes is tried, one after another
// (says-ways.ts); the answers a device may trust are read before and after, for the one who did it and for everybody else; and any that's different must have been spoken
// for, to that person, by a note about something it's made from. What InFlite does by itself, with nothing to do, must say nothing.
//
// A new route that writes fails the first test here until somebody has decided: a way of trying it, or why it can't matter. When a change isn't said, touch what it's
// about where it's written, or add the kind to the table. The pieces are in six files, each with a household of its own: this one, -files, -training, -people, -connected and -mail.
// heard.test.ts is what a page makes of what's said.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { routes } from '@inflite/contract';
import { BY_ITSELF, WAYS } from './says-ways.ts'; import { decided, tries } from './says-try.ts'; import { differsBut } from './says.ts';

test('everything that writes is tried, or somebody has said why it can’t matter', () => {
  const writes = Object.entries(routes).flatMap(([n, r]) => r.method === 'GET' ? [] : [n]); assert.deepEqual(writes.filter((n) => !(n in WAYS)), [], 'say in says-ways.ts how each of these is tried, or why it can’t matter');
  assert.deepEqual(Object.keys(WAYS).filter((n) => !writes.includes(n.split(':')[0]!)), [], 'these aren’t routes that write any more'); assert.deepEqual(decided(), [], 'said to come of something that isn’t tried'); assert.deepEqual(BY_ITSELF.filter((n) => !(n in WAYS)), []);
  assert.deepEqual(Object.entries(WAYS).filter(([, w]) => 'no' in w && w.no.length < 12).map(([n]) => n), [], 'and why?');
});
test('what came due between two looks is nobody’s doing, and anything else that’s different still is', () => {
  const T = (t: string) => Date.parse(`2027-01-02T${t}Z`), line = (more: object = {}) => ({ id: 'dental', item: 'dental', type: 'event', slot: 'timed', at: '2027-01-02T09:30:00Z', until: '2027-01-02T10:00:00Z', title: 'Dentist', past: false, ...more }), dinner = { id: 'dinner', item: 'dinner', slot: 'timed', at: '2027-01-02T19:00:00Z', title: 'Dinner', past: false };
  const day = (moments: object[], say = 'Dry until 14:00') => ({ days: [{ date: '2027-01-02', weather: { say, high: 12 }, moments }] }), was = day([line(), dinner]), over = (a: object, b: object, from = '09:59:50', to = '10:00:03') => differsBut(a, b, T(from), T(to));
  // (the Dentist ends, and the hour turns)
  assert.equal(over(was, day([line({ past: true }), dinner], 'Dry for four hours')), null); assert.equal(over(was, day([line({ past: true }), { ...dinner, title: 'Supper' }])), 'days.0.moments.0.title: "Dinner" → "Supper"'); assert.match(over(was, day([line({ past: true })]))!, /^days\.0\.moments\.0: /);
  assert.equal(over(was, { days: [{ ...was.days[0]!, weather: { say: 'Dry until 14:00', high: 9 } }] }), 'days.0.weather.high: 12 → 9');
  // (and with nothing due, nothing's let by)
  assert.equal(over(was, day([line({ past: true }), dinner]), '10:00:20', '10:00:40'), 'days.0.moments.0.past: false → true'); assert.equal(over(was, day([line(), dinner], 'Rain'), '10:05:00', '10:05:20'), 'days.0.weather.say: "Dry until 14:00" → "Rain"');
  // (and what was next with somebody is over: InFlite says so in People, and on their own page)
  const people = (detail: string, name = 'Tom') => ({ people: [{ id: 'tom', name, detail }] }), due = new Map([['dental', 'Dentist']]), with_ = (to: string[], been: string[] = []) => ({ person: { id: 'tom' }, plans: to.map((id) => ({ id })), activity: been.map((id) => ({ id })) }), at = [T('09:59:50'), T('10:00:03'), due] as const;
  assert.equal(differsBut(people('Dentist today'), people('Dinner today'), ...at), null); assert.match(differsBut(people('Dentist today'), people('Dinner today', 'Thomas'), ...at)!, /name/); assert.match(differsBut(people('Supper today'), people('Dinner today'), ...at)!, /detail/); assert.equal(differsBut(with_(['dental', 'dinner']), with_(['dinner'], ['dental']), ...at), null); assert.match(differsBut(with_(['dental', 'dinner']), with_([], ['dental', 'dinner']), ...at)!, /plans/);
  const best = (h: number) => ({ today: { best: h ? { from: `2027-01-02T${h}:00:00Z`, say: 'Best' } : null, session: 'a' } }); assert.equal(over(best(10), best(11), '10:14:50', '10:15:03'), null); assert.match(over(best(10), best(11), '10:16:00', '10:16:20')!, /^today\.best\.from/);
});
tries('THINGS');
