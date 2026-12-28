// The Heart page's words, and what's said to Shortcuts to make the shortcut that fills it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { answers } from './fit-answers.ts'; import { healthPrompt } from '../src/parts/health-prompt.ts';
import { beatPoints, daySaid, heartRows, heartSaid, hrvSaid, todaySaid } from '../src/screens/fitness/heart-said.ts';

const d = answers['fitness.heart'];
test('the day, with a gap wherever the watch was off', () => {
  const p = beatPoints(d); assert.equal(p.length, 96); assert.deepEqual([p[0]!.at, p[0]!.said, p[0]!.tick, p[95]!.at, p[95]!.value, p[95]!.said], ['00:00 to 00:15', '50 a minute, from 47 to 53', '00:00', '23:45 to 00:00', null, 'No reading']); assert.deepEqual(p.filter((x) => x.tick).map((x) => x.tick), ['00:00', '06:00', '12:00', '18:00']);
  assert.equal(daySaid(d), 'From 47 to 82 beats a minute.'); assert.equal(daySaid({ beats: [] }), ''); assert.equal(hrvSaid(d.hrv), 'Variability was last 57 ms, at 06:50.'); assert.equal(hrvSaid([]), ''); assert.equal(beatPoints({ beats: [[3, 1, 60, 60, 60]] })[3]!.said, '60 a minute');
});
test('against what’s usual for them, and one odd reading is only that', () => {
  const night = { day: d.day, source: 'x', asleep: 50, rest: 49, hrv: 58 }, usual = d.usual, say = (n: object) => heartSaid(heartRows({ night: { ...night, ...n }, usual }), true);
  assert.deepEqual(heartRows({ night, usual }).map((r) => [r.name, r.value, r.is]), [['Asleep', '50', 'usual'], ['At rest', '49', 'usual'], ['Variability overnight', '58 ms', 'usual']]); assert.equal(say({}), 'Your heart is as it usually is.'); assert.equal(say({ asleep: 60 }), 'One reading is out of the usual, which happens.'); assert.equal(say({ asleep: 60, hrv: 30 }), 'Your heart is working harder than usual.');
  assert.equal(say({ asleep: 40, rest: 40, hrv: 90 }), 'Your heart is as it usually is.', 'slower, or more variable, is nothing to rest for'); assert.equal(heartSaid(heartRows({ night, usual: {} }), true), 'Still learning what’s usual for you.'); assert.equal(heartSaid([], true), ''); assert.deepEqual(heartRows({ night: null, usual }), []); assert.match(heartSaid(heartRows({ night, usual }), false), /was/);
});
test('what it does to today is in the plan’s own words', () => {
  const f = answers['fitness.get'], s = f.today.session!; assert.deepEqual(todaySaid({ today: { ...f.today, session: { ...s, state: 'planned', eased: null } } }), { title: s.workout.name, detail: 'As planned. Nothing here says to change it.', href: `/fitness/session/${s.id}` }); assert.equal(todaySaid({ today: { ...f.today, session: { ...s, state: 'planned', eased: { was: 'Hard', say: 'You slept badly.' } } } })!.detail, 'You slept badly.'); assert.equal(todaySaid({ today: { ...f.today, session: null } }), null);
});
test('what’s said to Shortcuts has the address, the key and every name that’s read at the other end', () => {
  const p = healthPrompt('https://inflite.ai/v2/in/apple-health', 'Bearer ifk_x'); for (const x of ['https://inflite.ai/v2/in/apple-health\n', 'Authorization: Bearer ifk_x\n', 'Method: POST', '\nheart, heart_at\n', '\nhrv, hrv_at\n', '\nrhr, rhr_at\n', '\nsleep, sleep_at, sleep_to\n', 'Never use Repeat']) assert.ok(p.includes(x), x); assert.ok(p.length < 1100, `${p.length}`);
});
