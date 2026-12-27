// A step that's so far takes one time, whoever asks: worked by hand here, and the same in what it's measured at.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { flatten, measured, timed, type SessionStep, type SessionWorkout } from '../src/index.ts';

const n = { run: 300, swim: 100, ftp: 250 }, of = (sport: SessionWorkout['sport'], ...steps: SessionStep[]): SessionWorkout => ({ id: 'x', sport, kind: '', name: 'x', about: '', steps }), secs = (w: SessionWorkout, by = n) => flatten(timed(w, by)).map((s) => Math.round(s.secs));
test('a distance takes as long as the middle of what’s asked would take them', () => {
  assert.deepEqual(secs(of('run', { kind: 'steady', metres: 1000, from: 1 }, { kind: 'steady', metres: 4000, from: .7, to: .9 }, { kind: 'rest', secs: 90, from: 0 })), [300, 1500, 90]); assert.deepEqual(secs(of('swim', { kind: 'work', metres: 200, from: .8 })), [250]);
  // (a ride has no pace of its own: 20 km at nine metres a second for all they have, and less for less)
  assert.deepEqual(secs(of('ride', { kind: 'steady', metres: 18_000, from: 1 }, { kind: 'steady', metres: 9000, from: .5 })), [2000, 2000]); assert.equal(measured(of('ride', { kind: 'steady', metres: 16_200, from: .75 }), n).minutes, 40); assert.deepEqual(secs(of('run', { kind: 'steady', metres: 1000, from: 1 }), {} as typeof n), [260]);
});
test('and one that asks for nothing comes to an end', () => { for (const sport of ['ride', 'run', 'swim'] as const) { const m = measured(of(sport, { kind: 'rest', metres: 400, from: 0 }), n); assert.ok(Number.isInteger(m.minutes) && m.minutes > 0 && m.minutes < 20 && m.load === 0 && m.intensity === 0, `${sport}: ${JSON.stringify(m)}`); } });
