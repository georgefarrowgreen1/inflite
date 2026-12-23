// How far someone has got in a race: the first generation's rules, each of its cases, and the same reading twice.
import test from 'node:test'; import assert from 'node:assert/strict';
import { installCourse, spawn, travel } from '../engine/alpine-course.js'; import { summitCourse, summits } from '../engine/astra-expeditions.js'; import { raceCourse, raceSetup } from '../engine/astra-racing.js';
import { NotSo } from '../rules/position.js'; import { courseCode, score } from '../rules/progress.js'; import { championship, classify, eventLength, venues } from '../rules/race-rules.js'; import { astraCourses } from '../rules/courses.js';

const T = Date.parse('2026-12-20T10:00:00Z'), S = 1000;
/** Somebody in a race: what they say goes on from what's been heard of them. `ok` is what a reading came to, and `no` that it can't have been so. */
function rider(race, more = {}) {
  const e = { team: 1, joined: T - 60 * S, metres: 0, stamp: null, sensor: null, finish: null, ...more }, all = { course: 'lake', starts: T, entries: [e], ...race }, venue = venues[race.kind];
  const pulse = (progress, o = {}) => ({ edge: venue ? 24 : 0, s: venue ? progress % venue.lap : progress, dir: 1, progress, sensor: true, ...o }), ask = (at, progress, o) => score(all, e, pulse(progress, o), T + at);
  return { e, all, ask, ok(at, progress, o) { const r = ask(at, progress, o); if (r) Object.assign(e, { finish: null }, r); return r; }, no(at, progress, o) { const was = { ...e }; assert.throws(() => ask(at, progress, o), NotSo); assert.deepEqual(e, was); } };
}

test('a finish between two readings is worked out from both, by our clock', () => {
  const a = rider({ kind: 'qualifier', series: 'srs_1' }); a.no(0, 900); a.no(0, 0, { sensor: 1 }); a.no(0, 0, { s: 100 }); a.no(0, 0, { dir: -1 });
  assert.deepEqual(a.ok(0, 0), { metres: 0, stamp: T, sensor: true }); for (let i = 1; i < 8; i++) assert.equal(a.ok(i * 10 * S, i * 120).metres, i * 120); a.ok(80 * S, 980); assert.deepEqual(a.ok(82 * S, 1020), { metres: 1000, finish: 81 * S, stamp: T + 82 * S, sensor: true });
  assert.equal(a.ok(92 * S, 1050, { sensor: false }), null, 'nothing after it counts'); assert.equal(a.e.finish, 81 * S);
});
test('after a gap a finish is when it was heard, never earlier', () => {
  const at = (gap, stamp = T + 70 * S) => { const r = rider({ kind: 'qualifier' }, { metres: 980, stamp }); return r.ask(70 * S + gap, 1020).finish; }; assert.equal(at(8000), 74 * S); assert.equal(at(8001), 78001); assert.equal(rider({ kind: 'qualifier' }, { metres: 980, stamp: T + 70 * S }).ask(72 * S, 1000).finish, 72 * S, 'on the line itself');
});
test('the same reading twice, an older one and a late one change nothing', () => {
  const a = rider({ kind: 'qualifier', series: 's' }); a.ok(0, 0); a.ok(10 * S, 120); const was = { ...a.e }, twice = a.ask(10 * S, 120); assert.deepEqual({ ...was, ...twice }, was); assert.equal(a.ask(11 * S, 119), null); assert.equal(a.ask(9 * S, 120), null, 'the clock went back'); a.ok(20 * S, 240); assert.deepEqual([a.e.metres, a.e.stamp], [240, T + 20 * S]);
  const end = rider({ kind: 'tt' }, { metres: 21790, stamp: T + 2400 * S }); const first = end.ok(2402 * S, 21810).finish; assert.equal(end.ask(2402 * S, 21810), null); assert.equal(end.ask(2404 * S, 21900), null); assert.equal(end.e.finish, first);
});
test('nobody goes further than the clock allows', () => {
  const a = rider({ kind: 'tt' }); a.no(0, 11); a.ok(0, 10); a.no(1000, 46); a.ok(1000, 45); a.no(60 * S, 2200); a.ok(60 * S, 2100); const late = rider({ kind: 'tt' }, { joined: T + 600 * S }); late.no(601 * S, 46); late.ok(601 * S, 45); assert.equal(rider({ kind: 'tt' }).ask(-1, 0), null, 'before the start');
  const first = rider({ kind: 'tt' }); first.no(60 * S, 66); assert.equal(first.ok(60 * S, 65).metres, 65, 'the first thing heard is that they’ve set off');
  for (const kind of ['tt', 'race']) for (const progress of [-1, 1.5, '9', NaN, Infinity, 1e9]) rider({ kind }).no(3000 * S, progress); assert.equal(rider({ kind: 'tt' }).ask(S, undefined).metres, 0); rider({ kind: 'race' }).no(36000 * S, 21803); rider({ kind: 'tt' }).no(36000 * S, 22001);
});
test('in a championship a sensor that was missing once is missing for good, and it doesn’t stop them racing', () => {
  const a = rider({ kind: 'qualifier', series: 's' }); a.ok(0, 0, { sensor: false }); for (let i = 1; i <= 8; i++) a.ok(i * 10 * S, i * 120); assert.equal(a.e.sensor, false); a.ok(82 * S, 1005); assert.ok(a.e.finish > 0); assert.equal(classify([{ ...a.e, sensor: +a.e.sensor }]).length, 0, 'but they aren’t placed');
  const b = rider({ kind: 'qualifier', series: 's' }); b.ok(0, 0); b.ok(5 * S, 50, { sensor: undefined }); b.ok(10 * S, 100); assert.equal(b.e.sensor, false); const c = rider({ kind: 'qualifier' }); assert.equal(c.ok(0, 0, { sensor: false }).sensor, null, 'and only there');
});
test('a race or a group ride goes by distance, and a reading that’s ahead of itself waits', () => {
  const a = rider({ kind: 'race' }); assert.equal(a.ask(S, 200), null); assert.deepEqual(a.ok(S, 105, { s: 9999, dir: -1, edge: 30 }), { metres: 105, stamp: T + S, sensor: null }, 'it’s any road'); assert.equal(a.ok(700 * S, 21802).finish, 700 * S); assert.equal(a.e.metres, 21800); assert.equal(a.ok(701 * S, 21802), null);
});
test('a relay’s second rider counts only once the first has finished, and nobody else ever does', () => {
  const half = eventLength('relay', astraCourses.lake), one = rider({ kind: 'relay' }), e = (joined, more = {}) => ({ team: 1, joined, metres: 0, stamp: null, finish: null, ...more }), two = e(T - 5), three = e(T - 4), away = e(T - 3, { team: 2 }), all = { ...one.all, entries: [one.e, two, three, away] }, at = (who, s, metres) => score(all, who, { progress: metres, s: 0, dir: 1, edge: 0 }, T + s * S);
  assert.equal(half, 10900); assert.equal(at(one.e, 60, 500).metres, 500); assert.equal(at(two, 60, 500), null); assert.equal(at(away, 60, 500).metres, 500, 'the other team’s first'); Object.assign(one.e, at(one.e, 300, half + 5)); assert.equal(one.e.finish, 300 * S); assert.equal(one.e.metres, half); assert.equal(at(two, 301, 500).metres, 500); Object.assign(two, at(two, 700, half)); assert.equal(two.finish, 700 * S); assert.equal(at(three, 900, 500), null);
});
test('each race is on the road its code says', () => {
  for (const [kind, v] of Object.entries(venues)) { assert.equal(courseCode({ kind, course: 'lake' }), v.code); assert.equal(raceCourse({ kind, course: 'lake', series: 's', grid: 1 }).code, v.code); } summits.forEach((s) => assert.equal(courseCode({ kind: 'hill', course: s.key }), s.code)); assert.equal(courseCode({ kind: 'race', course: 'lake' }), ''); assert.equal(courseCode({ kind: 'group', course: 'volcano' }), '');
});
test('on a circuit they’re where that many laps would have them', () => {
  const a = rider({ kind: 'track' }, { metres: 500, stamp: T + 40 * S }); a.no(41 * S, 510, { s: 20 }); a.no(41 * S, 510, { s: 260 }); a.ok(41 * S, 510, { s: 11.9 }); a.ok(42 * S, 549, { s: 49 }); const line = rider({ kind: 'track' }, { metres: 700, stamp: T + 40 * S }); assert.equal(line.ok(42 * S, 749, { s: .5 }).metres, 749, 'either side of the line is near it'); assert.ok(rider({ kind: 'track' }, { metres: 3990, stamp: T + 300 * S }).ask(330 * S, 4200, { s: 90 }).finish, 'once it’s over it doesn’t matter');
});
test('the summit’s turn and every junction of the lake agree with the road itself', (t) => {
  t.after(() => installCourse(null));
  for (const round of championship.slice(2)) {
    const course = round.kind === 'hill' ? summitCourse(6) : null; installCourse(course); const st = spawn(course ? 'imported' : 'lake'), event = { ...round, series: 's' }; raceSetup(st, event, false); const r = rider(event), at = (o = {}) => ({ edge: st.edge, s: st.s, dir: st.dir, ...o });
    r.no(0, 0, at({ s: 50 })); if (!course) r.no(0, 0, at({ edge: 8 })); assert.ok(r.ok(0, 0, at())); let n = 0; for (let metres = 220; metres < st.raceGoal + 220; metres += 220) { travel(st, 220); assert.ok(r.ok(++n * 10 * S, metres, at()), `${round.kind} ${metres}`); }
    assert.ok(r.e.finish > 0); assert.equal(r.e.metres, st.raceGoal); assert.equal(st.raceGoal, eventLength(round.kind, astraCourses[round.course]));
  }
});
