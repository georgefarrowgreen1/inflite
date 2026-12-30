// The workouts, and one of them, as the app's own pages: what the shelf is given to slide through, and what's lost of neither.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Workout } from '@inflite/contract'; import { WORKOUTS, measured } from '@inflite/fit';
import type { Kept } from '../src/parts/fit/workout.ts'; import type { Paper } from '../src/native/paper.ts';
import { bitsOf, thin, zoneIn } from '../src/native/plan-bits.ts'; import { groupsOf, workoutPaper, type Shown } from '../src/native/workout-paper.ts'; import { haveNow, stopsFor, workoutsPaper, type Shelved } from '../src/native/workouts-paper.ts';
import { TODAY, fitness, on, session } from './fit-answers.ts'; import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts';

const n = { ftp: 250 }, keep = (w: Workout, mine = false): Kept => ({ ...w, about: w.about, is: measured(w as never, n), mine }), theirs = WORKOUTS.map((w) => keep(w as unknown as Workout));
const own: Workout = { id: 'wko_fells', sport: 'ride', kind: 'sweet spot', name: 'Fells rehearsal', about: 'Long climbs with little between them, as the race has.', steps: [{ kind: 'warmup', secs: 900, from: .5, to: .75 }, { repeat: 4, steps: [{ kind: 'work', secs: 600, from: .88, to: .94, cad: [75, 90] }, { kind: 'rest', secs: 180, from: .5 }] }, { kind: 'cooldown', secs: 480, from: .6, to: .4 }] };
const at = (p: ReturnType<typeof workoutsPaper>, where: string): Paper => ({ at: where, ...p }), all = [keep(own, true), ...theirs], ss = theirs.find((w) => w.id === 'ss-3x12')!;
const base: Shelved = { all, numbers: fitness.numbers, days: fitness.settings.days, coming: [{ ...session, workout: ss, is: ss.is }], today: TODAY, finding: false, notes: [] }, shelfOf = (p: { parts: Paper['parts'] }) => { const x = p.parts.find((y) => y.k === 'shelf'); assert.ok(x?.k === 'shelf'); return x; };

test('all of them are on the shelf, by the web’s own groups', () => {
  const p = workoutsPaper(base), s = shelfOf(p); fixture('workouts', at(p, '/fitness/workouts')); assert.equal(s.items.length, all.length); assert.deepEqual([...new Set(s.items.map((x) => x.group))], ['Yours', 'Rides', 'Runs', 'Swims', 'Strength']);
  assert.equal(s.have, 75, 'what they have on a Tuesday'); assert.ok(s.stops.some((x) => x.minutes === s.have && x.says === '1 h 15')); assert.equal(s.stops.at(-1)!.minutes, 0); assert.deepEqual(s.items.filter((x) => x.best).map((x) => [x.id, x.best!.says]), [['ss-3x12', 'It’s on your plan for today']]);
  assert.ok(s.items.every((x) => x.group === 'Strength' ? !x.bits.length && !x.zone : x.bits.length && x.zone >= 1 && x.zone <= 7)); assert.ok(s.items.every((x) => s.kinds.includes(x.kind)), s.kinds.join()); assert.ok(!s.items.find((x) => x.kind.startsWith('VO'))!.find.includes('₂'));
});
test('looking for one puts the field there, and stopping takes it away', () => { assert.equal(shelfOf(workoutsPaper(base)).finding, undefined); const p = workoutsPaper({ ...base, finding: true }); assert.equal(shelfOf(p).finding, true); isPaper(at(p, '/fitness/workouts')); });
test('how long they have: what they’ve said, or today’s session, or an hour', () => {
  const stops = stopsFor(180), none = [0, 0, 0, 0, 0, 0, 0]; assert.deepEqual(stops.map((s) => s.minutes), [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 0]); assert.equal(haveNow({ ...base, days: none }, stops), 75, 'an hour and nine minutes'); assert.equal(haveNow({ ...base, days: none, coming: [] }, stops), 60); assert.equal(haveNow({ ...base, days: undefined, coming: [] }, stops), 60);
  assert.equal(haveNow({ ...base, days: [0, 400, 0, 0, 0, 0, 0] }, stops), 0, 'longer than there is'); assert.equal(haveNow({ ...base, today: '2026-12-27', days: [1, 1, 1, 1, 1, 1, 90] }, stops), 90, 'Sunday’s last'); assert.equal(stopsFor(15).length, 2);
});
test('five hundred of their own, with all that can be written of each, still go', () => {
  const long: Workout = { ...own, name: 'A'.repeat(60), about: 'b'.repeat(500), steps: [{ repeat: 60, steps: [{ kind: 'work', secs: 30, from: 1.2 }, { kind: 'rest', secs: 30, from: .5 }, { kind: 'steady', secs: 60, from: .7 }] }] }, many = Array.from({ length: 500 }, (_, i) => keep({ ...long, id: `wko_${'x'.repeat(16)}${i}` }, true)), p = workoutsPaper({ ...base, all: [...many, ...theirs] });
  isPaper(at(p, '/fitness/workouts')); assert.equal(shelfOf(p).items.length, 500 + theirs.length);
});
test('a shape with too much in it is drawn with less, and is as long', () => {
  const b = bitsOf({ sport: 'ride', steps: [{ repeat: 100, steps: [{ kind: 'work', secs: 60, from: 1.1 }, { kind: 'rest', secs: 60, from: .5 }] }] }, n, 20); assert.ok(b.length <= 20); assert.equal(Math.round(b.reduce((t, x) => t + x[0], 0)), 200); assert.equal(zoneIn(b), 5); assert.equal(zoneIn([]), 0); assert.deepEqual(thin([1, 2, 3], 3, (x) => x, () => 0, (x) => x), [1, 2, 3]);
});

const shown: Shown = { w: all[0]!, numbers: fitness.numbers, its: null, instead: 'Three by twelve', astra: true, online: true, busy: false, notes: [] }, one = (o: Partial<Shown> = {}) => workoutPaper({ ...shown, ...o }), press = (p: { parts: Paper['parts'] }) => { const x = p.parts.find((y) => y.id === 'go'); assert.ok(x?.k === 'acts'); return x.acts; };
test('one of theirs has everything the web’s page does', () => {
  const p = one(); fixture('workout', at(p, '/fitness/workouts/wko_fells')); assert.deepEqual(p.acts!.map((a) => a.id), ['send', 'today', 'copy', 'change', 'delete']); assert.deepEqual(press(p).map((a) => a.id), ['start', 'astra', 'day']); assert.equal(press(p)[0]!.sure!.title, '“Three by twelve” is on for today');
  const f = p.parts.find((x) => x.k === 'figures'); assert.ok(f?.k === 'figures'); assert.deepEqual(f.items.map((x) => [x.label, x.value]), [['About', '1 h 15'], ['Load', String(shown.w.is.load)], ['Hard', '40 min']]);
  const s = p.parts.find((x) => x.k === 'steps'); assert.ok(s?.k === 'steps'); assert.deepEqual(s.groups.map((g) => [g.times, g.rows.length]), [[undefined, 1], ['4 times, 52 min in all', 2], [undefined, 1]]); assert.match(s.groups[1]!.rows[0]!.end!, /^220 to 235 W$/);
});
test('one that’s InFlite’s can’t be changed, and one that’s on for today just begins', () => {
  const p = one({ w: ss, its: { start: '/fitness/record?session=s1', session: '/fitness/session/s1', astra: '/astra/ride?session=s1' }, instead: null, online: false }); isPaper(at(p, '/fitness/workouts/ss-3x12')); assert.deepEqual(p.acts!.map((a) => a.id), ['send', 'today', 'copy']); assert.equal(press(p)[0]!.href, '/fitness/record?session=s1'); assert.ok(!press(p)[0]!.off && !press(p)[0]!.sure);
});
test('with no connection it says so, and with no number to go by it asks for one', () => {
  const p = one({ online: false, numbers: {}, lacks: 'Say what that is.', instead: null }); isPaper(at(p, '/fitness/workouts/wko_fells')); assert.ok(press(p)[0]!.off); assert.match(JSON.stringify(p.parts), /needs a connection/); assert.match(JSON.stringify(p.parts), /88 to 94%/); assert.match(JSON.stringify(p.parts), /\/fitness\/numbers/);
});
test('strength has steps and no shape; every one there is makes a page', () => {
  for (const w of theirs) { const p = one({ w, instead: null }); isPaper(at(p, `/fitness/workouts/${w.id}`)); assert.equal(p.parts.some((x) => x.k === 'blocks'), w.sport !== 'strength', w.id); const s = p.parts.find((x) => x.k === 'steps'); assert.ok(s?.k === 'steps' && s.groups.every((g) => g.rows.every((r) => r.name && r.long)), w.id); }
  assert.deepEqual(groupsOf([]), []);
});
