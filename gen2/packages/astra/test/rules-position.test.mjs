// Where a rider may say they are, and what of them others are shown. Checked against the engine that says it.
import test from 'node:test'; import assert from 'node:assert/strict';
import { roads, spawn } from '../engine/alpine-course.js'; import { summits } from '../engine/astra-expeditions.js';
import { cafeRoads, summitRoads } from '../rules/courses.js'; import { IMPORTED, NotSo, VOLCANO, hasRoad, placeOf, readCourse, readPose, readRider, supportsVolcano, usesVolcano, validPosition } from '../rules/position.js';

const now = { paths: 4, volcano: true }, at = { edge: 7, s: 984, dir: 1, speed: 7, pick: 0 }, code = (n) => summits[n].code, mine = 'f'.repeat(32), wrong = (b, course = '', racing) => assert.throws(() => readRider({ ...now, ...at, ...b }, course, racing), NotSo, JSON.stringify(b));
const pose = { seq: 1, ...at, lane: 1, standing: false, sampleMs: 40 }, read = (o, after = 0, course = '', volcano = true) => readPose(JSON.parse(JSON.stringify({ ...pose, ...o })), after, course, volcano);

test('a place is on one of Astra’s roads, and goes no faster than anyone can', () => {
  for (const [edge, r] of roads.entries()) if (r && edge !== IMPORTED) for (const s of [0, r.length]) for (const dir of [1, -1]) assert.ok(validPosition({ ...at, edge, s, dir }, '', true), `${edge}`);
  for (const bad of [{ edge: -1 }, { edge: 33 }, { edge: 1.5 }, { edge: '7' }, { edge: IMPORTED }, { s: -1 }, { s: 61001 }, { s: null }, { s: '9' }, { dir: 0 }, { speed: -1 }, { speed: 36 }, { speed: Infinity }, { pick: 4 }, { pick: -1 }]) assert.ok(!validPosition({ ...at, ...bad }, '', true), JSON.stringify(bad));
  assert.ok(validPosition({ ...at, edge: IMPORTED, s: 550000 }, mine)); assert.ok(!validPosition({ ...at, edge: IMPORTED, s: 550001 }, mine)); assert.ok(!validPosition(at, mine), 'a road by itself is the only one there is'); assert.ok(!validPosition({ ...at, edge: IMPORTED, pick: 3 }, mine, true));
  const st = spawn('free'); assert.ok(validPosition({ edge: st.edge, s: st.s, dir: st.dir, speed: st.speed, pick: 0 }, ''));
});
test('the island, and the turn to it, are only for an app that has them', () => {
  assert.ok(supportsVolcano(now)); for (const old of [{}, null, { paths: 4 }, { paths: 3, volcano: true }, { paths: 4, volcano: 'true' }]) assert.ok(!supportsVolcano(old));
  assert.ok(usesVolcano(VOLCANO, 1, 0)); assert.ok(usesVolcano(7, 1, 3)); assert.ok(usesVolcano(1, -1, 3)); assert.ok(!usesVolcano(7, -1, 3)); assert.ok(!usesVolcano(7, 1, 2));
  assert.ok(!validPosition({ ...at, edge: VOLCANO }, '')); assert.ok(!validPosition({ ...at, pick: 3 }, '')); assert.ok(validPosition({ ...at, edge: 3, pick: 3 }, '')); assert.ok(validPosition({ ...at, pick: 3 }, '', true));
  const seen = (app, o) => hasRoad(app, { ...at, ...o }); assert.ok(seen(now, { edge: VOLCANO })); assert.ok(!seen({ paths: 4 }, { edge: VOLCANO })); assert.ok(!seen({ paths: 4 }, { pick: 3 })); assert.ok(seen({ paths: 4 }, { edge: 31 }));
  assert.ok(!seen({}, { edge: 25 })); assert.ok(seen({}, {})); assert.ok(!seen({}, { edge: 3, pick: 3 }));
});
test('a pose is read whole or not at all', () => {
  assert.deepEqual(read({}), { seq: 1, pose: { ...at, lane: 1, standing: false, sampleMs: 40 } }); assert.deepEqual(read({ coasting: true, watts: 250, name: 'Maya', t: 'p' }).pose, { ...at, lane: 1, standing: false, coasting: true, sampleMs: 40 }, 'what it doesn’t know stays behind');
  for (const bad of [{ seq: 0 }, { seq: 1.5 }, { seq: '2' }, { seq: 2 ** 53 }, { lane: 3.46 }, { lane: null }, { standing: 1 }, { standing: null }, { coasting: 'no' }, { sampleMs: 751 }, { sampleMs: -1 }, { sampleMs: 2.5 }, { sampleMs: undefined }, { edge: 40 }, { pick: 4 }]) assert.equal(read(bad), null, JSON.stringify(bad));
  assert.equal(read({ seq: 5 }, 5), null, 'the same one again'); assert.equal(read({ seq: 4 }, 5), null, 'one from before'); assert.equal(read({ seq: 9 }, 5).seq, 9);
  assert.equal(read({ edge: VOLCANO }, 0, '', false), null); for (const none of ['', '{', null, 3, [], undefined, new ArrayBuffer(8)]) assert.equal(readPose(none, 0, '', true), null);
});
test('what’s shown of a rider is their look and their place, and nothing of their effort', () => {
  const kit = [9, 5, 7, 6, 9, 5, 2, 2], said = { ...now, ...at, kit, style: { build: 2, primary: '#aabbcc', ftp: 300 }, lane: -3.45, standing: true, sampleMs: 487, gesture: 'wave', broadcast: { metres: 94, seconds: 15, watts: 200 }, scene: { light: 'gold', weather: 'live', where: 'here' }, meet: -7, progress: 400, sensor: true, session: 'x', watts: 250, name: 'Somebody' };
  assert.deepEqual(readRider(said, ''), { ...at, outfit: kit, broadcast: { metres: 94, seconds: 15 }, scene: { light: 'gold', weather: 'live' }, lane: -3.45, standing: true, style: { build: 2, primary: '#aabbcc' }, meet: -7, sampleMs: 487, gesture: 'wave' });
  assert.deepEqual(readRider({ ...now, ...at, kit: null, lane: null, meet: null, broadcast: null }, ''), at);
  for (const b of [{ edge: 33 }, { kit: [0] }, { kit: [10, 0, 0, 0, 0, 0, 0, 0] }, { kit: 'x' }, { kit: [0, 0, 0, 0, 0, 0, 0, .5] }, { broadcast: { metres: -1, seconds: 1 } }, { broadcast: { metres: 1, seconds: 86402 } }, { broadcast: { metres: 3200001, seconds: 0 } }, { broadcast: 'yes' },
    { scene: { light: 'day', weather: 'clear' } }, { broadcast: { metres: 1, seconds: 1 }, scene: { light: 'noon', weather: 'clear' } }, { broadcast: { metres: 1, seconds: 1 }, scene: { light: 'day', weather: 'fog' } }, { lane: 3.5 }, { lane: 'left' }, { standing: 'yes' }, { sampleMs: -1 }, { sampleMs: 751 }, { sampleMs: 2.5 }, { sampleMs: '50' }, { sampleMs: Date.now() }]) wrong(b);
  const g = (gesture, racing) => readRider({ ...now, ...at, gesture }, '', racing).gesture; for (const s of ['wave', 'wait', 'nice', 'regroup', 'left', 'right', 'hazard', 'slow']) assert.equal(g(s), s);
  assert.equal(g('lead'), undefined); assert.equal(g('lead', true), 'lead'); for (const s of ['dance', 'constructor', '<b>', { a: 1 }, 4]) assert.equal(g(s, true), undefined);
});
test('riders wait for each other at a café, at a summit or at the top of their climb, and never in a race', () => {
  for (const e of cafeRoads) assert.equal(readRider({ ...now, ...at, meet: -e }, '').meet, -e); for (const e of summitRoads) assert.equal(readRider({ ...now, ...at, meet: e }, '').meet, e);
  for (const meet of [0, 5, '-7', 24, -30.1, { name: 'Café' }, 1000]) wrong({ meet }); wrong({ meet: -7 }, '', true); wrong({ meet: VOLCANO, volcano: false });
  const up = { edge: IMPORTED, meet: IMPORTED }; assert.equal(readRider({ ...now, ...at, ...up }, code(1)).meet, IMPORTED); wrong({ ...up }, mine); wrong({ ...up, dir: -1 }, code(1));
});
test('a road is one everyone has, or a code', () => {
  for (const none of [{}, { course: null }, { course: '' }]) assert.equal(readCourse(none), ''); assert.equal(readCourse({ course: mine }), mine); for (const course of ['lake', 'F'.repeat(32), 'f'.repeat(33), 5, {}, ['a']]) assert.throws(() => readCourse({ course }), NotSo);
});
test('every road and climb is called what the ride calls it', () => {
  for (const [i, r] of roads.entries()) if (r && i !== IMPORTED) assert.equal(placeOf(i), r.name); summits.forEach((s, i) => assert.equal(placeOf(IMPORTED, code(i)), s.name)); assert.equal(placeOf(IMPORTED, mine), 'A road of their own', 'and one of theirs is never named'); assert.equal(placeOf(99), 'Astra'); assert.equal(placeOf(IMPORTED), 'Astra');
});
