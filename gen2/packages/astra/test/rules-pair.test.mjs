// What a ride may show its rider's own phone, and what the phone may ask of it: 1.0's rules, tried with frames the engine itself makes.
import test from 'node:test'; import assert from 'node:assert/strict';
import { ALERT_GAP, ALERT_HOURLY, ALONE, GONE, WATCHED, command, due, frame, life, refused, rideAlert } from '../rules/pair.js';
import { rideScreen } from '../engine/astra-club.js'; import { applyEarthChoice, installCourse, roads, spawn, travel, turnBearing } from '../engine/alpine-course.js';
import { continentCourse } from '../engine/astra-continent.js'; import { createPeloton } from '../engine/astra-peloton.js';

const start = (more = {}) => ({ ...spawn('free'), speed: 8, seconds: 23, metres: 200, ...more });
const screen = (st = {}, how = {}, now = { pwr: 211, hr: 123, cad: 84 }) => rideScreen(start(st), now, { mode: 'solo', turns: true, ...how });
/** as it comes over the wire */
const sent = (f) => frame(JSON.parse(JSON.stringify(f)));
const good = (f, why) => { const r = sent(f); assert.ok(r, why); return r; };
const bad = (f, whys) => { for (const w of whys) assert.equal(sent({ ...f, ...w }), null, JSON.stringify(w)); };

test('a frame the engine makes comes through as it was, and nothing else in it does', () => {
  const f = screen({}, { sim: true, social: true }); assert.deepEqual(good(f), JSON.parse(JSON.stringify(f)));
  const more = good({ ...f, name: 'private', gps: [51, 0], owner: 'acc_ada', alert: { id: 'climb:1', kind: 'climb', title: 'Climb' }, s: f.s }); assert.deepEqual(more, good(f));
  // (nothing measured is nothing said, and never a nought)
  const bare = good(screen({}, {}, {})); for (const k of ['pwr', 'hr', 'cad']) assert.ok(!(k in bare), k);
});
test('a frame that can’t be right is refused whole, at each edge', () => {
  const f = screen(); for (const x of [null, undefined, 'x', 1, [], {}]) assert.equal(frame(x), null);
  bad(f, [{ dir: 0 }, { dir: '1' }, { edge: 33 }, { edge: -1 }, { edge: 1.5 }, { pick: 4 }, { s: 61001 }, { s: -1 }, { s: null }, { speed: 51 }, { speed: NaN }, { seconds: 86411 }, { metres: 3600001 }, { climb: -1 }, { remaining: 560001 }, { grade: 41 }, { ahead: f.ahead.slice(1) }, { ahead: f.ahead.with(3, [0, 0]) }, { ahead: f.ahead.with(3, [0, 1101, 0]) }, { ahead: f.ahead.with(3, 'x') }, { pwr: 5001 }, { hr: 261 }, { cad: 301 }, { pwr: '200' }, { draftWatts: 1.5 }, { gear: 0 }, { gear: 13 }, { gear: 2.5 }, { headwind: 71 }, { temperature: 71 }, { grip: 'nearby' }]);
  for (const x of [{ s: 61000 }, { speed: 50 }, { grade: -40 }, { pwr: 5000 }, { hr: 260 }, { gear: 12 }, { headwind: -70 }, { temperature: -80 }, { grip: 'Ice' }]) good({ ...f, ...x }, JSON.stringify(x));
});
test('the weather and the gear come, and where the weather’s from doesn’t', () => {
  const f = good(screen({ virtualGear: 6, headwind: -3.4, conditions: { temp: 2, damp: .8, station: 'private', place: [123, 45] } }));
  assert.deepEqual([f.gear, f.headwind, f.temperature, f.grip], [6, -3.4, 2, 'Wet']); assert.ok(!JSON.stringify(f).includes('private'));
  // (a gear can be asked for only when there is one, and never while the workout has the trainer)
  assert.equal(good({ ...f, shifting: true }).shifting, true); assert.equal(good({ ...f, gear: undefined, shifting: true }).shifting, undefined);
  assert.equal(good({ ...f, shifting: true, cue: { kind: 'work', secs: 60, target: 200, total: 1, step: 1, unit: 'W', scale: 100, left: 5 } }).shifting, undefined);
});
test('an interval and the next one, and neither the workout’s name nor its notes', () => {
  const cue = { kind: 'work', secs: 60, target: 250, end: 300, total: 9, step: 2, unit: 'W', scale: 100, left: 5, cad: [90, 95], next: { kind: 'rest', secs: 120, target: 120 } }, f = screen({}, { cue });
  assert.deepEqual(good({ ...f, cue: { ...cue, name: 'Private', notes: 'x', next: { ...cue.next, name: 'Private' } } }).cue, cue);
  // (the last has nothing after it, whatever's said)
  assert.equal(good({ ...f, cue: { ...cue, step: 9 } }).cue.next, undefined);
  bad(f, [{ unit: 'kg' }, { kind: 'x' }, { secs: 0 }, { target: 32768 }, { unit: '%', target: 1001 }, { left: 61 }, { step: 10 }, { scale: 49 }, { cad: [95, 90] }, { cad: 90 }, { next: null }].map((x) => ({ cue: { ...cue, ...x } })));
});
test('who’s near is a gap and a sign, never a name or a place', () => {
  const st = start(), peer = (gap, more) => ({ ...st, label: 'Private', s: st.s + gap, id: 'Private', ...more }), f = rideScreen(st, { pwr: 234 }, { others: [peer(9, { gesture: 'nice' }), peer(-14)], mode: 'friends', social: true, turns: true });
  const pack = structuredClone(f.pack); Object.assign(pack.wheels[1], { s: 123, id: 'Private', signal: 'Private', name: 'Private' });
  assert.deepEqual(good({ ...f, pack }).pack, { mode: 'friends', count: 2, wheels: [{ gap: 9, speed: 8, signal: 'nice' }, { gap: -14, speed: 8 }] });
  bad(f, [{ count: 0 }, { count: 129 }, { wheels: Array(5).fill(pack.wheels[0]) }, { place: 6 }, { place: 0 }, { mode: 'Private' }, { wheels: [{ gap: 1e9 }] }, { wheels: [null] }, { gate: { kind: 'x', metres: 1 } }].map((x) => ({ pack: { ...pack, ...x } })));
  assert.deepEqual(good({ ...f, pack: { ...pack, place: 3, left: 900, gate: { kind: 'KOM', active: true, metres: 5, name: 'x' } } }).pack.gate, { kind: 'KOM', active: true, metres: 5 });
});
test('the riders of a full world are public markers, and only on the open road', () => {
  const st = start(), clubs = createPeloton(st, 'busy').leaders, f = rideScreen(st, {}, { mode: 'friends', clubs, social: true, turns: true, others: [] }); assert.equal(f.clubs.length, 42); assert.deepEqual(good(f).clubs, f.clubs);
  const row = f.clubs[0]; bad(f, ['x', [null], [row, row], Array(43).fill(row), [[...row, 'private']], ...[5, -1, 24, 61001, 0, 4, 80, -1, 'private'].map((x, i) => [row.with(i, x)])].map((c) => ({ clubs: c })));
  installCourse({ name: 'Private', loop: false, line: [[0, 0, 0], [500, 0, 0], [1000, 0, 0]] });
  try { const own = good({ ...rideScreen({ ...spawn('imported'), s: 250, seconds: 1, metres: 250 }, {}, { mode: 'solo' }), clubs: f.clubs, s: 250, turns: true }); for (const k of ['clubs', 's']) assert.ok(!(k in own), k); assert.equal(own.turns, false); } finally { installCourse(null); }
});
test('the way home says minutes for each exit, once each, and only where there’s a choice', () => {
  const guide = { minutes: 48, budget: 60, options: [{ pick: 0, minutes: 39 }, { pick: 3, minutes: 48 }] }, f = screen({ ...spawn('lake'), edge: 3, s: 2600, pick: 3, homeGuide: guide }); assert.deepEqual(good(f).homeGuide, guide);
  assert.deepEqual(good({ ...f, homeGuide: { ...guide, watts: 250, name: 'x', options: guide.options.map((o) => ({ ...o, location: [1, 2] })) } }).homeGuide, guide);
  bad(f, [{ minutes: 0 }, { minutes: 1441 }, { budget: 1.2 }, { budget: -1441 }, { options: 'x' }, { options: [null] }, { options: [guide.options[0], guide.options[0]] }, { options: [{ pick: 4, minutes: 3 }] }, { options: Array(5).fill(guide.options[0]) }].map((x) => ({ homeGuide: { ...guide, ...x } })));
  for (const x of [{ turns: false }, { paths: 3 }, { pack: { mode: 'group', count: 0, wheels: [] } }]) assert.equal(good({ ...f, pick: 0, ...x }).homeGuide, undefined, JSON.stringify(x));
});
test('the island’s roads need a screen that has the island', () => {
  const f = screen(); assert.equal(sent({ ...f, edge: 32, volcano: false }), null); assert.equal(sent({ ...f, edge: 7, dir: 1, pick: 3, volcano: false }), null); good({ ...f, edge: 32 }); good({ ...f, edge: 7, dir: 1, pick: 3 }); assert.equal(sent({ ...f, edge: 24, pick: 3 }), null);
});
test('a climb’s gap and its steepest part to come, and nothing of the ride it’s against', () => {
  const f = screen({}, { climbInfo: { remaining: 3200.2, gap: -7.5, trace: [[0, 0]], ramp: { grade: .0832, distance: 1432.1, name: 'Private' } } }), pacing = { remaining: 3201, gap: -8, ramp: { grade: .083, distance: 1432 } };
  assert.deepEqual(good({ ...f, pacing: { ...f.pacing, trace: [1], ramp: { ...f.pacing.ramp, name: 'x' } } }).pacing, pacing);
  bad(f, [{ remaining: null }, { gap: '7' }, { gap: 90000 }, { ramp: { grade: .5, distance: 300 } }, { ramp: { grade: .07, distance: 3400 } }].map((x) => ({ pacing: { ...pacing, ...x } })));
});
test('a course of its own: a loop or not, a stage, and a fork that’s known by number', () => {
  try {
    for (const name of ['aurelia-bay', 'aurelia-coast', 'aurelia-free']) { const c = continentCourse(name), road = installCourse(c), st = travel({ ...spawn('imported', 1), seconds: 40, metres: road.length - 23 }, road.length - 23), f = good(rideScreen(st, { pwr: 200 }, { turns: false })); assert.equal(f.circuit, name === 'aurelia-bay' ? true : undefined); assert.equal(!!f.earth, name === 'aurelia-free'); for (const k of ['s', 'name', 'code', 'line', 'place']) assert.ok(!(k in f), k); }
    installCourse({ name: 'Private', loop: true, earth: { fork: { id: 1, indices: [1, 3], names: ['Private A', 'Private B'] } }, line: [[0, 0, 0], [400, 0, 0], [400, 0, 400], [400, 0, 0], [0, 0, 0]] });
    const st = { ...spawn('imported'), s: 300, seconds: 20, metres: 300, speed: 5 }, f = good(rideScreen(st, { pwr: 220 }, { turns: false })); assert.equal(f.earth.distance, 100); assert.deepEqual(f.earth.angles, [turnBearing(st, 0), turnBearing(st, 1)]); assert.ok(!JSON.stringify(f).includes('Private'));
    bad(f, [[0], [0, null], [0, 4], [1, 2, 3], 'x'].map((angles) => ({ earth: { ...f.earth, angles } }))); assert.equal(good({ ...f, earth: { ...f.earth, angles: undefined } }).earth.angles, undefined);
    const turn = command({ kind: 'earth', junction: 1, pick: 1, dir: 1 }); assert.equal(refused(turn, f, 0), null); assert.ok(applyEarthChoice(st, turn.junction, turn.pick));
    for (const x of [{ junction: 2 }, { dir: -1 }]) assert.match(refused({ ...turn, ...x }, f, 0), /passed/); assert.equal(refused(turn, { ...f, earth: { ...f.earth, distance: 250 } }, 0), null); assert.match(refused(turn, { ...f, earth: { ...f.earth, distance: 251 } }, 0), /yet/); travel(st, 105); assert.match(refused(turn, good(rideScreen(st, {}, { turns: false })), 0), /passed|yet/);
  } finally { installCourse(null); }
  assert.deepEqual(good({ ...screen(), edge: 24, expedition: { stage: 2, left: 900, skyline: true, name: 'x' } }).expedition, { stage: 2, left: 900, skyline: true });
});

test('what a phone may ask, and only the words it needs for it', () => {
  assert.deepEqual(command({ kind: 'turn', edge: 7, dir: 1, pick: 3, watts: 400, t: 'do', n: 2 }), { kind: 'turn', edge: 7, dir: 1, pick: 3 }); assert.deepEqual(command({ kind: 'shift', gear: 11, delta: 1 }), { kind: 'shift', gear: 11, delta: 1 }); assert.deepEqual(command({ kind: 'pause', x: 1 }), { kind: 'pause' });
  for (const k of ['lap', 'pause', 'wave', 'wait', 'nice', 'regroup', 'left', 'right', 'hazard', 'slow']) assert.deepEqual(command({ kind: k }), { kind: k });
  for (const x of [null, 'pause', {}, { kind: 'erg' }, { kind: 'resistance', watts: 300 }, { kind: 'constructor' }, { kind: 'turn', edge: 24, dir: 1, pick: 0 }, { kind: 'turn', edge: 33, dir: 1, pick: 0 }, { kind: 'turn', edge: 7, dir: 0, pick: 0 }, { kind: 'turn', edge: 7, dir: 1, pick: 4 }, { kind: 'earth', junction: 0, dir: 1, pick: 0 }, { kind: 'earth', junction: 1, dir: 1, pick: 2 }, { kind: 'shift', gear: 12, delta: 1 }, { kind: 'shift', gear: 1, delta: -1 }, { kind: 'shift', gear: 6, delta: 2 }, { kind: 'shift', gear: 6 }]) assert.equal(command(x), null, JSON.stringify(x));
});
test('a turn is for the junction the ride is at, a gear for the gear it’s in, a wave for company', () => {
  const f = good(screen({ virtualGear: 6 }, { social: true })), turn = { kind: 'turn', edge: f.edge, dir: f.dir, pick: 1 }, shift = { kind: 'shift', gear: 6, delta: 1 };
  assert.equal(refused(turn, f, 0), null); assert.match(refused({ ...turn, edge: f.edge + 1 }, f, 0), /passed/); assert.match(refused({ ...turn, dir: -f.dir }, f, 0), /passed/); assert.match(refused(turn, { ...f, turns: false }, 0), /chooses/);
  assert.equal(refused({ ...turn, pick: 3 }, f, 0), null); assert.ok(refused({ ...turn, pick: 3 }, { ...f, paths: undefined }, 0)); const island = { ...f, edge: 7, dir: 1 }; assert.equal(refused({ kind: 'turn', edge: 7, dir: 1, pick: 3 }, island, 0), null); assert.ok(refused({ kind: 'turn', edge: 7, dir: 1, pick: 3 }, { ...island, volcano: undefined }, 0));
  assert.match(refused(shift, f, 0), /itself/); assert.equal(refused(shift, { ...f, shifting: true }, 0), null); assert.match(refused({ ...shift, gear: 5 }, { ...f, shifting: true }, 0), /gear/);
  assert.equal(refused({ kind: 'wave' }, f, 0), null); assert.match(refused({ kind: 'wave' }, { ...f, social: false }, 0), /with/); for (const k of ['lap', 'pause']) assert.equal(refused({ kind: k }, { ...f, social: false, turns: false }, 0), null);
});
test('nothing’s asked of a ride that hasn’t been heard from: five seconds, and 2.2 for a gear', () => {
  const f = { ...good(screen({ virtualGear: 6 })), shifting: true }, shift = { kind: 'shift', gear: 6, delta: -1 }; assert.deepEqual([life('shift'), life('turn'), life('pause')], [2200, 5000, 5000]);
  assert.equal(refused({ kind: 'pause' }, f, 4999), null); assert.match(refused({ kind: 'pause' }, f, 5000), /answering/); assert.match(refused({ kind: 'pause' }, null, 0), /answering/); assert.equal(refused(shift, f, 2199), null); assert.match(refused(shift, f, 2200), /answering/);
  assert.ok(WATCHED < life('shift') && ALONE < life('turn') && life('turn') < GONE);
});

test('an alert is words for a lock screen, one line and no more than fits', () => {
  assert.deepEqual(rideAlert({ id: 'junction:9', kind: 'junction', title: 'Junction in 250 m', body: 'Left Monte Fiamma\nSuggested: Monte Fiamma', lat: 51.5 }), { id: 'junction:9', kind: 'junction', title: 'Junction in 250 m', body: 'Left Monte Fiamma · Suggested: Monte Fiamma' });
  for (const x of [null, undefined, 'x', { id: 'x', kind: 'climb', title: 't' }, { id: 'climb:1', kind: 'junction', title: 't' }, { id: 'climb:1', kind: 'climb', title: ' ' }, { id: 'climb:1', kind: 'climb' }, { id: ['climb:1'], kind: 'climb', title: 't' }, { id: 'rain:1', kind: 'rain', title: 't' }]) assert.equal(rideAlert(x), null, JSON.stringify(x));
  const long = rideAlert({ id: 'climb:1', kind: 'climb', title: 'x\u0007'.repeat(99), body: 'y'.repeat(400) }); assert.equal(rideAlert({ id: 'climb:1', kind: 'climb', title: 'Climb\tin 500 m' }).title, 'Climb in 500 m'); assert.deepEqual([long.title.length, long.body.length], [60, 200]); assert.doesNotMatch(long.title, /\u0007/);
});
test('alerts are thirty seconds apart, and thirty in an hour', () => {
  let told = due(null, 1e6); assert.ok(told); assert.equal(due(told, 1e6 + ALERT_GAP - 1), null); assert.ok(due(told, 1e6 + ALERT_GAP));
  let now = 1e6; for (let i = 1; i < ALERT_HOURLY; i++) { now += ALERT_GAP; told = due(told, now); assert.ok(told, `${i}`); } assert.equal(due(told, now + ALERT_GAP), null); assert.equal(due(told, 1e6 + 3600e3 - 1), null); assert.deepEqual(due(told, 1e6 + 3600e3), { at: 1e6 + 3600e3, from: 1e6 + 3600e3, n: 1 });
});
