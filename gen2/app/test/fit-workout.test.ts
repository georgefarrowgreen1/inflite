// A workout read the same wherever it is (parts/fit/workout.ts), and one being written (screens/fitness/workout-draft.ts): the shape, the
// steps with what each asks of them, how long and how hard, in the units they read; and what's wrong with one before it's kept.
import { FELT as FIVE } from '../src/screens/fitness/season-words.ts';
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { join, resolve } from 'node:path';
import { Workout } from '@inflite/contract'; import { WORKOUTS } from '@inflite/fit'; import { lengthOf } from '@inflite/ui/more/written.ts';
import * as r from '../src/parts/fit/workout.ts'; import { TO, kindsFor } from '../src/parts/fit/send.ts'; import * as d from '../src/screens/fitness/workout-draft.ts'; import { METRIC, units, type Units } from '../src/parts/words.ts';
import { fitness, workout } from './fit-answers.ts';

const N = { ftp: 250, run: 300, swim: 108 }, of = (id: string) => WORKOUTS.find((w) => w.id === id) as unknown as Workout, words = (w: Workout, n: r.Used = N) => r.readOf(w, n).map((p) => [p.title, p.detail, p.steps.map((s) => [s.times, s.said, s.detail, s.end, s.level, s.steps?.map((x) => [x.said, x.detail, x.end])])]);
const run: Workout = { id: 'x', sport: 'run', kind: 'Threshold', name: 'Miles', about: '', steps: [{ kind: 'warmup', metres: 2000, from: .8 }, { repeat: 3, steps: [{ kind: 'work', metres: 1609.344, from: 1 }, { kind: 'rest', secs: 90, from: .7 }] }] };
beforeEach(() => { units.value = METRIC; });

test('its shape: every repeat drawn, as long as each takes', () => {
  const s = r.drawnOf(workout, N); assert.equal(s.length, 8); assert.deepEqual(s[0], { minutes: 10, from: .5, to: .75, level: 2 }); assert.deepEqual(s[1], { minutes: 12, from: .88, to: .92, level: 4 }); assert.equal(s.reduce((n, x) => n + x.minutes, 0), 68);
  // (a distance takes as long as it would at their pace; one they do as they like is open; and rest at the wall is still drawn)
  assert.equal(Math.round(r.drawnOf(run, N)[1]!.minutes * 60), 483); assert.ok(r.drawnOf(run, {})[1]!.minutes > 0); assert.equal(r.drawnOf(of('free-ride'), N)[0]!.open, true); assert.equal(r.drawnOf(of('swim-css'), N)[2]!.level, 1);
  for (const w of WORKOUTS) for (const x of r.drawnOf(w as unknown as Workout, {})) assert.ok(x.minutes > 0 && Number.isFinite(x.from) && Number.isFinite(x.to), w.id); assert.deepEqual(r.drawnOf({ ...run, steps: [] }, N), []);
});
test('its steps, in phases: a repeat said once, watts large, the share and the zone named, and a cue the first time', () => {
  assert.deepEqual(words(workout), [
    ['Warm up', '10 min', [[undefined, 'Warm up, 10 min', 'Recovery to Tempo, 50 to 75% of FTP. Spin up gradually. Nothing hard yet.', '125 to 188 W', 2, undefined]]],
    ['Main set', '48 min', [[3, '12 min hard, 4 min easy', '48 min in all', undefined, undefined, [['Hard, 12 min', 'Tempo to Threshold, 88 to 92% of FTP, 85 to 95 rpm. Hard but steady: a few words at a time.', '220 to 230 W'], ['Easy, 4 min', 'Recovery, 50% of FTP. Spin easy and let your breathing settle.', '125 W']]]]],
    ['Cool down', '10 min', [[undefined, 'Cool down, 10 min', 'Endurance to Recovery, 60 to 40% of FTP. Ease right off and spin the legs out.', '150 to 100 W', 1, undefined]]]]);
  assert.deepEqual(words(of('endurance-90')).map((p) => p[0]), ['Warm up', 'Main set', 'Cool down']); assert.deepEqual(words(of('run-easy-40')).map((p) => p[0]), ['All of it'], 'one that’s all the same has no phases');
  // (twice over, a cue is only said once)
  const all = JSON.stringify(words(of('hill-6x3'))); assert.equal(all.split('let your breathing settle').length, 2);
});
test('with no number to go by it’s a share, and never a made-up figure', () => {
  const [, main] = r.readOf(workout, {}); assert.deepEqual([main!.steps[0]!.steps![0]!.end, main!.steps[0]!.steps![0]!.detail], ['88 to 92%', 'Tempo to Threshold, 85 to 95 rpm. Hard but steady: a few words at a time.']); assert.doesNotMatch(JSON.stringify(words(workout, {})), / W"/); assert.equal(r.hardSaid('ride', 1, {}), '100%'); assert.equal(r.hardSaid('ride', .951, N), '238 W');
  const s = r.readOf(of('strength-heavy'), N), flat = JSON.stringify(s); assert.doesNotMatch(flat, /%|FTP| W|Threshold/, 'strength has no share of anything'); assert.match(flat, /Back squat × 5/); assert.doesNotMatch(JSON.stringify(r.readOf(of('free-ride'), N)), /%| W/);
});
test('a run and a swim go by pace, and a mile is a mile for whoever reads them', () => {
  assert.equal(r.hardSaid('run', 1, N), '5:00 a km'); assert.equal(r.hardSaid('swim', .9, N), '2:00 for 100 m'); const set = r.readOf(of('swim-css'), N)[1]!.steps[0]!, rest = set.steps![1]!; assert.equal(set.said, '100 m hard, 15 s rest'); assert.deepEqual([rest.said, rest.end], ['Rest at the wall, 15 s', undefined]);
  assert.deepEqual([r.farSaid({ metres: 5000 }), r.farSaid({ metres: 800 }), r.farSaid({ secs: 90 })], ['5 km', '800 m', '1 min 30 s']); assert.match(JSON.stringify(words(run)), /Hard, 1\.61 km/);
  units.value = { ...METRIC, distance: 'mi' }; assert.equal(r.hardSaid('run', 1, N), '8:03 a mile'); assert.deepEqual([r.farSaid({ metres: 5000 }), r.farSaid({ metres: 1609.344 }), r.farSaid({ metres: 800 })], ['3.11 miles', '1 mile', '800 m']); assert.match(JSON.stringify(words(run)), /Hard, 1 mile/); assert.equal(r.hardSaid('swim', 1, N), '1:48 for 100 m', 'a pool’s still in metres');
  for (const m of [100, 400, 1609.344, 5000, 42_195]) assert.ok(Math.abs(lengthOf(r.farSaid({ metres: m }))!.metres! - m) <= 10, `${m} reads back as itself`);
  // (and none of the other four has anything to do with it)
  for (const u of [{ temp: 'f' }, { speed: 'mph' }, { rain: 'in' }, { pressure: 'inhg' }] as Partial<Units>[]) { units.value = { ...METRIC, ...u }; assert.equal(r.hardSaid('run', 1, N), '5:00 a km'); assert.equal(r.farSaid({ metres: 5000 }), '5 km'); }
});
test('a run’s zones are a run’s: easy is easy, and threshold is what they can hold', () => {
  const zones = (id: string) => r.readOf(of(id), N).flatMap((p) => p.steps.flatMap((s) => s.steps ?? [s])).map((s) => String(s.detail).split(',')[0]); assert.deepEqual(zones('run-easy-40'), ['Easy']); assert.deepEqual(zones('run-tempo'), ['Easy', 'Tempo', 'Easy']); assert.deepEqual(zones('run-800s'), ['Easy', 'Fast', 'Easy', 'Easy']); assert.equal(zones('swim-css')[1], 'Threshold');
  assert.deepEqual(r.levelsFor('run'), { 1: 'Easy', 2: 'Steady', 3: 'Tempo', 5: 'Threshold', 7: 'Fast' }); assert.deepEqual(r.levelsFor('ride'), r.ZONE_NAMES); assert.equal(r.zonesFor('swim').length, 5); assert.equal(r.zonesFor('ride').length, 7);
  for (const w of WORKOUTS) for (const x of r.drawnOf(w as unknown as Workout, N)) assert.ok(r.levelsFor(w.sport as Workout['sport'])[x.level], w.id);
});
test('how long and how hard in a line, and the numbers as the sums want them', () => {
  assert.equal(r.sizeOf({ minutes: 68, load: 72, intensity: .8, hard: true }), '1 h 8 min, load 72'); assert.equal(r.sizeOf({ minutes: 150, load: 0 }), '2 h 30 min', 'and of what’s planned, which says no more than that'); assert.equal(r.sizeOf({ minutes: 27, load: 20, intensity: .6, hard: false }, 'strength'), '27 min', 'a load means nothing for strength'); assert.equal(r.sizeOf({ minutes: 0, load: 0, intensity: 0, hard: false }), ''); assert.deepEqual(r.usedOf(fitness.numbers), { ftp: 250, heart: 168, max: 188 }); assert.deepEqual(r.usedOf(undefined), {});
});

test('where one can be sent goes by what it is, and each says what to do there', () => {
  assert.deepEqual([kindsFor('ride').length, kindsFor('run'), kindsFor('swim')], [5, ['garmin', 'wahoo', 'zwift'], ['garmin', 'wahoo']]); for (const [k, t] of Object.entries(TO)) { assert.ok(t.steps(false).length > 1, k); if (t.share) assert.match(t.steps(true)[0]!, /^Share/); assert.match(t.steps(false)[0]!, /^Download/); }
});

/* ---- one of their own ---- */
test('one that’s written goes back to what it was', () => {
  for (const w of [workout, run, ...WORKOUTS.map((x) => Workout.parse(JSON.parse(JSON.stringify(x, (_, v: unknown) => v ?? undefined))))]) { const x = d.draftFrom(w, 'change', 1); assert.deepEqual(d.bodyOf(x, w.id).steps, w.steps, w.id); assert.equal(new Set(x.steps.flatMap((s) => 'repeat' in s ? [s.id, ...s.steps.map((y) => y.id)] : [s.id])).size, x.steps.reduce((n, s) => n + 1 + ('repeat' in s ? s.steps.length : 0), 0)); }
  const copy = d.draftFrom(workout, 'copy', 1); assert.equal(copy.name, 'Three by twelve, yours'); assert.equal(copy.id, null); assert.equal(copy.kind, 'Tempo', 'however it was written'); assert.equal(d.draftFrom({ ...workout, name: 'x'.repeat(60) }, 'copy', 1).name.length, 60); assert.equal(d.draftFrom(workout, 'file', 1).id, workout.id, 'the same file kept twice is one'); assert.equal(d.draftFrom({ ...workout, kind: 'Imported' }, 'file', 1).kind, 'Endurance');
});
test('what’s wrong with it is said beside the step it’s about', () => {
  const x = d.blank(1), step = { id: 'a', kind: 'work' as const, secs: 60, from: 1 }; assert.deepEqual(d.wrongWith({ ...x, name: 'Mine' }), { name: null, steps: {}, all: 'Add a step first.' }); assert.deepEqual(d.wrongWith({ ...x, steps: [step] }), { name: 'Give it a name.', steps: {}, all: null });
  assert.deepEqual(d.wrongWith({ ...x, name: 'Mine', steps: [step, { ...step, id: 'b', secs: undefined }, { id: 'r', repeat: 3, steps: [{ ...step, id: 'c', secs: undefined }] }] }), { name: null, steps: { b: 'Give this step a length.', c: 'Give this step a length.' }, all: null });
  assert.equal(d.wrongWith({ ...x, name: 'Mine', steps: [{ ...step, secs: 80_000 }, { ...step, id: 'b', secs: 80_000 }] }).all, 'That’s more than a day long.'); assert.equal(d.wrongWith({ ...x, name: 'Mine', steps: [{ id: 'r', repeat: 100, steps: Array.from({ length: 21 }, (_, i) => ({ ...step, id: `s${i}`, secs: 1 })) }] }).all, 'That’s too many steps for one workout: 2,000 is the most, with every repeat counted.');
  assert.equal(d.fine(d.wrongWith({ ...x, name: 'Mine', steps: [step] })), true); assert.equal(d.fine(d.wrongWith(x)), false); assert.equal(d.begun(x), false); assert.equal(d.begun({ ...x, about: 'x' }), true);
});
test('what’s begun is kept a week, each by the way it was begun, and as something that hasn’t been sent', () => { for (const q of [{}, { file: 'yes' }, { from: 'a' }, { change: 'a' }]) assert.match(d.whichOf(q as Record<string, string>), /^draft:workout:/); assert.equal(new Set([{}, { file: 'yes' }, { from: 'a' }, { change: 'a' }, { change: 'b' }].map((q) => d.whichOf(q as Record<string, string>))).size, 5); const x = d.blank(1000); assert.deepEqual(d.keptWorkout(x, 1000 + 6 * 864e5), x); assert.equal(d.keptWorkout(x, 1000 + 7 * 864e5), null); assert.equal(d.keptWorkout(undefined, 0), null); assert.equal(d.keptWorkout({ v: 9, at: 0 }, 0), null); });
test('the nine kinds, and which one a workout is', () => {
  assert.deepEqual(d.KINDS, ['Endurance', 'Recovery', 'Tempo', 'Sweet spot', 'Threshold', 'VO₂ max', 'Anaerobic', 'Test', 'Strength']); for (const w of WORKOUTS) assert.ok(d.KINDS.some((k) => d.isKind(w as unknown as Workout, k)), w.id); assert.equal(d.isKind({ ...workout, kind: 'tempo' }, 'Tempo'), true); assert.equal(d.isKind({ ...workout, kind: 'VO2 max' }, 'VO₂ max'), true);
  const list = [{ ...workout, is: fitness.today.session!.is, mine: true }, ...WORKOUTS.map((w) => ({ ...(w as unknown as Workout), is: fitness.today.session!.is, mine: false }))], names = (o: Parameters<typeof d.shownOf>[1]) => d.shownOf(list, o).map((g) => [g.name, g.all.length]);
  assert.deepEqual(names({ words: '', kind: '' }), [['Yours', 1], ['Rides', 15], ['Runs', 4], ['Swims', 2], ['Strength', 2]]); assert.deepEqual(names({ words: '', kind: 'Test' }), [['Rides', 2]]); assert.deepEqual(names({ words: 'long  RIDE', kind: '' }), [['Rides', 1]]); assert.deepEqual(names({ words: 'vo2', kind: '' }), [['Rides', 2], ['Runs', 1]], 'typed as anyone would'); assert.deepEqual(names({ words: 'zebra', kind: '' }), []);
});

test('how hard it was is asked in the same words wherever it’s asked, and they’re the words its own ten is read out in', () => {
  const src = resolve(import.meta.dirname, '../src'), all = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).flatMap((f) => [...readFileSync(join(src, f), 'utf8').matchAll(/<Scale\b.*?\bends=(\{.*?\}|"[^"]*")/gs)].map((m) => [f, m[1]!] as const));
  assert.ok(all.length >= 5, `only ${all.length} found`); assert.deepEqual(all.filter(([, ends]) => ends !== '{FELT_ENDS}'), []);
  const said = [.../const FELT = \[(.*?)\]/.exec(readFileSync(resolve(src, '../../packages/ui/src/more/training.tsx'), 'utf8'))![1]!.matchAll(/'([^']*)'/g)].map((m) => m[1]); assert.deepEqual([said[0], said.at(-1), said.length], [...r.FELT_ENDS, 10]);
  // (straight after one there are five to press, each reading out as the same word on its own page)
  assert.deepEqual(FIVE.map((f) => Number(f.value)), [2, 4, 6, 8, 10]); assert.deepEqual(FIVE.slice(0, 4).map((f) => f.label), [2, 4, 6, 8].map((n) => said[n - 1]));
});
