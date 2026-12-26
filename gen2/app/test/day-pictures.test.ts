// What a line of a day is drawn with (parts/day-pictures.ts): which have a picture at all, whose session it is, the line it's to be done on, whose faces, and what each picture says to whoever can't see it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { AnswerOf, Item, Session } from '@inflite/contract'; import { encode } from '@inflite/fit/route/line.ts';
import * as p from '../src/parts/day-pictures.ts'; import { drawnOf, levelsFor } from '../src/parts/fit/workout.ts'; import type { Moment } from '../src/parts/kinds.ts'; import { workout } from './fit-answers.ts';

const line = (x: object = {}) => ({ id: 'itm_s', item: 'itm_s', type: 'activity', slot: 'all-day', title: 'Threshold, 1 h 8 min', source: 'inflite', space: 'me', actions: [], past: false, session: { sport: 'ride', indoor: false }, ...x }) as unknown as Moment;
const item = (type: string, data: object, id = 'itm_x') => ({ id, type, title: 'X', space: 'me', data }) as unknown as Item, LINE: [number, number][] = [[54, -1], [54.01, -1.02], [54.02, -1], [54, -1]];

test('a session of theirs that’s still to do is drawn, and nothing else is', () => {
  assert.ok(p.draws(line())); assert.ok(p.draws(line({ slot: 'timed', at: '2026-12-28T09:00:00Z' })));
  for (const [why, x] of Object.entries({ 'it’s over': { past: true }, 'it’s done, so it’s no session': { session: undefined }, 'it’s sealed': { sealed: true }, 'it’s in a space, where others see it': { space: 'spc_club' }, 'there’s no such item': { item: undefined }, 'lifting has no shape': { session: { sport: 'strength', indoor: true } }, 'it’s only suggested': { id: 'pln_1' } })) assert.ok(!p.draws(line(x)), why);
});
test('room is kept for a shape that’s likely to come, and not for a ride that only has a name', () => {
  assert.deepEqual(['Threshold 3 × 8 min', 'Long endurance ride, 3 hours', 'Tempo, 1 h 8 min', 'Sweet spot, 81 min', 'Club spin', 'Ride 100', '3 hills'].map((title) => p.expects({ title })), [true, true, true, true, false, false, false]);
});
test('a day is drawn as the first session on it', () => {
  const day = (...moments: Moment[]) => ({ moments }); assert.equal(p.trainingIn(day(line({ type: 'event', session: undefined }), line({ id: 'itm_a' }), line({ id: 'itm_b' })))?.id, 'itm_a'); assert.equal(p.trainingIn(day(line({ past: true }))), undefined); assert.equal(p.trainingIn(day()), undefined);
});
test('its session is found in its week by its id, and one with no steps has nothing to draw', () => {
  const s = (id: string, steps: unknown[] = workout.steps) => ({ id, workout: { ...workout, steps } }) as unknown as Session, week = { days: [{ sessions: [s('itm_a')] }, { sessions: [s('itm_b'), s('itm_none', [])] }] } as unknown as AnswerOf<'fitness.week'>;
  assert.equal(p.sessionIn(week, 'itm_b')?.id, 'itm_b'); assert.equal(p.sessionIn(week, 'itm_none'), null); assert.equal(p.sessionIn(week, 'itm_c'), null); assert.equal(p.sessionIn(undefined, 'itm_a'), null);
  assert.equal(p.sessionIn({ days: [{}] } as unknown as AnswerOf<'fitness.week'>, 'itm_a'), null, 'an answer from before there were any');
});
test('the route it’s on, and that route’s line, or nothing', () => {
  assert.equal(p.routeOf(item('activity', { planned: true, route: 'itm_r' })), 'itm_r'); for (const x of [item('activity', { planned: true }), item('event', { route: 'itm_r' }), item('activity', { route: 'x:3' }), null, undefined]) assert.equal(p.routeOf(x), null);
  const way = item('document', { kind: 'route', line: encode(LINE), distance: 5200, climb: 60 }); assert.deepEqual(p.lineOf(way)?.line, LINE); assert.equal(p.lineOf(way)?.item, way);
  for (const x of [item('document', { kind: 'route' }), item('document', { kind: 'route', line: '' }), item('document', { kind: 'route', line: '\u0001?' }), item('document', { kind: 'note', line: encode(LINE) }), item('document', { kind: 'route', line: encode(LINE.slice(0, 1)) }), item('activity', {}), null, undefined]) assert.equal(p.lineOf(x), null);
});
test('faces: who it’s with, or whose birthday it is, a few at most, and never on what’s sealed or over', () => {
  const who = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `itm_${i}`, name: `P${i}` })), on = (x: object) => p.facesOf(line({ type: 'event', session: undefined, ...x }));
  assert.deepEqual(on({ with: who(2) }), who(2)); assert.equal(on({ with: who(8) }).length, 4); assert.deepEqual(on({}), []); assert.deepEqual(on({ with: who(2), sealed: true }), []); assert.deepEqual(on({ with: who(2), past: true }), []);
  assert.deepEqual(on({ type: 'person', item: 'itm_p', title: 'Pat’s birthday' }), [{ id: 'itm_p', name: 'Pat’s birthday' }]); assert.deepEqual(on({ type: 'person', item: undefined }), []);
});
test('what the shape says to whoever can’t see it: how long, and how hard it gets', () => {
  const names = levelsFor('ride'); assert.equal(p.shapeSaid('Sweet spot', '1 h 8 min, load 72', drawnOf(workout, { ftp: 250 }), names), 'Sweet spot: 1 h 8 min, load 72. Threshold at its hardest, for 36 min.');
  assert.equal(p.shapeSaid('Long ride', '3 h, load 130', [{ minutes: 90, from: .6, to: .6, level: 2 }, { minutes: 90, from: .65, to: .65, level: 2 }], names), 'Long ride: 3 h, load 130. Endurance all the way.');
  assert.equal(p.shapeSaid('Endurance 90', '1 h 30 min', [{ minutes: 10, from: .5, to: .5, level: 1 }, { minutes: 80, from: .65, to: .65, level: 2 }], names), 'Endurance 90: 1 h 30 min. Mostly endurance.');
  assert.equal(p.shapeSaid('As you like', '1 h', [{ minutes: 60, from: .6, to: .6, level: 2, open: true }], names), 'As you like: 1 h.'); assert.equal(p.shapeSaid('Bare', '', [], names), 'Bare.');
});
