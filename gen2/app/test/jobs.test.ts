// How a job is said, and what's kept of what it left.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { STARTS, byLine, calledSaid, cameSaid, everySaid, halves, kept, leftOff, lineFor, mayHave, missedSaid, ranSaid, standsSaid, whenSaid, type Job, type Run } from '../src/parts/jobs-said.ts'; import type { Way } from '../src/parts/getting-in.ts'; import { look } from '../src/router.ts';
const ZONE = 'Europe/London', now = Date.parse('2027-01-03T19:00:00Z'), at = { now, zone: ZONE }, run = (o: Partial<Run> = {}): Run => ({ id: 'run_1', started: '2027-01-03T18:02:00Z', ended: '2027-01-03T18:05:00Z', put: 4, kept: 3, ...o }), job = (o: Partial<Job> = {}): Job => ({ id: 'job_1', name: 'Plan my week', say: 'Plan two rides.', days: [7], at: '18:00', zone: ZONE, made: '2026-12-26T09:00:00Z', state: 'on', app: { id: 'app_1', name: 'Claude', known: true }, back: false, runs: [], ...o });

test('when it’s for, and the line for the assistant, on the job’s own clock', () => {
  assert.equal(lineFor(job(), ZONE), 'Every Sunday at 18:00, use InFlite to do my job “Plan my week”.'); assert.equal(lineFor(job({ zone: 'America/New_York' }), ZONE), 'Every Sunday at 18:00 New York time, use InFlite to do my job “Plan my week”.');
  assert.deepEqual([[7], [5, 1, 2, 4, 3], [1, 2, 3, 4, 5, 6, 7], [3, 1]].map((days) => [everySaid(days), whenSaid({ days, at: '07:00' })]), [['Every Sunday', 'Sundays, 07:00'], ['Every weekday', 'Weekdays, 07:00'], ['Every day', 'Every day, 07:00'], ['Every Monday and Wednesday', 'Mondays and Wednesdays, 07:00']]);
  assert.deepEqual(STARTS.map((s) => s.name), ['Plan my week', 'Keep my list tidy', 'Get ready for a trip']);
});
test('what came of it', () => {
  assert.deepEqual([job(), job({ runs: [run()] }), job({ runs: [run({ put: 0, kept: 0 })] }), job({ runs: [run({ put: 0, started: '2027-01-02T18:00:00Z' })] }), job({ runs: [run({ put: 0, started: '2026-12-27T18:00:00Z' })] }), job({ runs: [run({ ended: null })] }), job({ missed: '2027-01-03T18:00:00Z', runs: [run()] }), job({ state: 'stopped' }), job({ state: 'stopped', app: null })].map((j) => standsSaid(j, at)),
    ['Not run yet', 'Left you 4 things', 'Nothing to say today', 'Nothing to say yesterday', 'Nothing to say last time', 'Doing it now', 'It didn’t run on Sunday at 18:00', 'Stopped', 'No assistant is doing it yet']);
  assert.deepEqual([run(), run({ kept: 0 }), run({ put: 1, kept: 1 }), run({ put: 0, kept: 0 })].map(cameSaid), ['Left 4 things. You kept 3', 'Left 4 things. You kept none', 'Left 1 thing. You kept 1', 'Nothing to say']); assert.equal(ranSaid(run(), ZONE), 'Sunday 3, 18:02'); assert.equal(byLine({ name: 'Plan my week', app: 'Claude' }, run(), at), 'Plan my week, by Claude. Today, 18:02');
  assert.equal(missedSaid(job(), now), null); assert.equal(missedSaid(job({ missed: '2026-12-20T18:00:00Z' }), now), 'It didn’t run on 20 December at 18:00.'); assert.equal(missedSaid(job({ zone: 'America/New_York', missed: '2027-01-03T23:00:00Z' }), now + 6 * 36e5), 'It didn’t run on Sunday at 18:00.');
});
test('an app InFlite can’t check is only what it calls itself', () => { assert.deepEqual([calledSaid({ name: 'Claude', known: true }), calledSaid({ name: 'Claude', known: false })], ['Claude', '“Claude”']); });
test('only one that’s connected and may put something forward can be given a job', () => {
  const way = (o: object = {}, reach: object = {}) => ({ id: 'app_1', kind: 'app', name: 'Claude', created: '2026-12-01T00:00:00Z', here: false, reach: { scopes: ['plans:write'], spaces: [], acts: 'ask', until: null, ...reach }, ...o }) as unknown as Way;
  assert.deepEqual([way(), way({ kind: 'device' }), way({}, { scopes: ['day:read'] }), way({}, { until: '2027-01-01T00:00:00Z' }), way({ paused: { at: '2027-01-01T00:00:00Z', why: 'you' } }), way({ reach: undefined })].map((w) => mayHave(w, now)), [true, false, false, false, false, false]);
});
test('a line is in two parts, with nothing of it left out', () => {
  assert.deepEqual(halves('Add “Ride”, Tuesday 5 January, 10:00 to 11:30'), { title: 'Add “Ride”', detail: 'Tuesday 5 January, 10:00 to 11:30' }); assert.deepEqual(halves('Remove “Dinner”'), { title: 'Remove “Dinner”' }); assert.deepEqual(halves('Something else'), { title: 'Something else' });
  const long = `Change “${'x'.repeat(300)}”, tomorrow`; assert.deepEqual(halves(long), { title: long });
});
test('what follows on from something goes with it, and brings it back', () => {
  const steps = [{ id: '1', about: 'a' }, { id: '2', about: 'b' }, { id: '3', about: 'a' }, { id: '4' }]; assert.deepEqual(kept(steps, [], '1', false), ['1', '3']); assert.deepEqual(kept(steps, [], '3', false), ['3']); assert.deepEqual(kept(steps, ['1', '3'], '3', true), []); assert.deepEqual(kept(steps, ['1', '3'], '1', true), ['3']); assert.deepEqual(kept(steps, [], '4', false), ['4']);
});
test('the pages that ask are on their own, and the list is beside Settings', () => {
  const ask = look('/ask/job/job_abc'), left = look('/ask/left/run_abc'), one = look('/settings/jobs/job_abc'), all = look('/settings/jobs'); assert.deepEqual([ask.list.screen, ask.list.params.job, ask.bare, ask.open], ['jobs', 'job_abc', true, false]); assert.deepEqual([left.list.screen, left.list.params.run, left.bare], ['jobs', 'run_abc', true]);
  assert.deepEqual([one.pane?.screen, one.pane?.params.id, one.list.screen, all.pane?.screen], ['jobs', 'job_abc', 'settings', 'jobs']); assert.equal(look('/ask/con_abc').list.screen, 'ask');
});
test('a line that comes after the page was opened isn’t kept until it’s ticked', () => {
  const [a, b, c] = ['1', '2', '3'].map((id) => ({ id })) as [{ id: string }, { id: string }, { id: string }]; assert.deepEqual(leftOff([a, b], ['1', '2'], ['2']), ['2']); assert.deepEqual(leftOff([a, b, c], ['1', '2'], ['2']), ['2', '3']); assert.deepEqual(leftOff([a, c], ['1', '2'], []), ['3'], 'one in the place of another is another'); assert.deepEqual(leftOff([a, c], null, []), []); assert.deepEqual(leftOff([a], [], []), ['1'], 'nor the first, on a page that was opened with nothing on it');
});
