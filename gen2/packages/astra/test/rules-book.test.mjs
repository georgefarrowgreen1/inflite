// A career, kept by every device they ride on and joined in any order. The engine's own sums are used on it, so that what they give back is what's kept.
import test from 'node:test'; import assert from 'node:assert/strict';
import { bookFrom, bookOf, emptyBody, joinBooks, journeyStages, olderBook, rideIn, validBook } from '../rules/book.js';
import { continentCourse, continentRoutes, grandCrossing, summitsTour } from '../engine/astra-continent.js';
import { emptyBook, scoreRide } from '../engine/astra-expeditions.js';
import { markJourney, recordJourney } from '../engine/astra-journeys.js';

const NOW = Date.parse('2026-10-12T09:00:00Z');
/** A flat book after another ride: what the engine writes back. */
const ridden = (was, metres, over = {}) => { const b = structuredClone(was), y = b.years ??= {}, l = y[2026] ??= { metres: 0, seconds: 0, ascent: 0, longest: 0, rides: 0, days: [], regions: [], roads: [], peaks: [] }; b.distance += metres; b.gain += metres / 50; b.rides++; l.metres += metres; l.seconds += metres / 8; l.ascent += metres / 50; l.rides++; l.longest = Math.max(l.longest, metres); return Object.assign(b, over); };
const ride = (body, device, metres, at = NOW, over = {}) => { const given = bookOf(body, {}); return bookFrom(body, given, ridden(given, metres, over), { device, at }).body; };
/** Every order of a list. */
const orders = (l) => l.length < 2 ? [l] : l.flatMap((x, i) => orders([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r]));

test('there’s nothing in a new one, and the engine reads it as it reads its own', () => { assert.ok(validBook(emptyBody())); assert.deepEqual(bookOf(emptyBody(), {}), emptyBook()); });
test('three devices ridden offline come to the same thing in every order, grouping and number of times', () => {
  const base = ride(emptyBody(), 'one', 10_000), a = ride(ride(base, 'one', 5000), 'one', 2000, NOW + 5, { roads: ['7'], effort: 210 }), b = ride(base, 'two', 30_000, NOW + 9, { roads: ['3'], peaks: ['p1'], effort: 190, honours: ['Race winner'], races: 1, wins: 1 }), c = ride(base, 'three', 700, NOW + 3, { roads: ['3', '9'], weeks: { '2026-41': 'Coast' }, encounters: [[4, 2, NOW, 1]] });
  const all = orders([a, b, c]).map(([x, y, z]) => joinBooks(joinBooks(x, y), z)), other = orders([a, b, c]).map(([x, y, z]) => joinBooks(x, joinBooks(y, z)));
  for (const j of [...all, ...other]) assert.deepEqual(j, all[0]); for (const x of [a, b, c, base, all[0]]) assert.deepEqual(joinBooks(all[0], x), all[0]);
  const flat = bookOf(all[0], {}); assert.deepEqual([flat.distance, flat.rides, flat.races, flat.wins, flat.years[2026].metres, flat.years[2026].longest, flat.effort], [47_700, 5, 1, 1, 47_700, 30_000, 190]); assert.deepEqual(flat.roads, ['3', '7', '9']); assert.ok(validBook(all[0]));
});
test('joining changes neither of the two it was given', () => { const a = ride(emptyBody(), 'one', 5000), b = ride(emptyBody(), 'two', 7000), was = JSON.stringify([a, b]); joinBooks(a, b); assert.equal(JSON.stringify([a, b]), was); });
test('what came from the older Astra is one entry: twice adds nothing, and the one with more in it is kept', () => {
  const flat = ridden(ridden(emptyBook(), 40_000), 2000, { roads: ['7'], peaks: ['p'], records: { Coast: { seconds: 600, trace: [[0, 0], [6000, 5000]], when: 5 } } }), one = olderBook(flat), less = olderBook(ridden(emptyBook(), 9000, { roads: ['8'] }));
  assert.deepEqual(one.times, { Coast: { seconds: 600, trace: [[0, 0], [6000, 5000]], when: 5 } }); const twice = joinBooks(joinBooks(one.body, olderBook(flat).body), less.body);
  assert.equal(bookOf(twice, one.times).distance, 42_000); assert.deepEqual(bookOf(twice, {}).roads, ['7', '8']); assert.deepEqual(Object.keys(twice.by), ['older']); assert.deepEqual(bookOf(twice, one.times).records, flat.records);
  assert.equal(bookOf(joinBooks(twice, ride(emptyBody(), 'one', 500)), {}).distance, 42_500);
});
test('a tour that’s further on isn’t lost to one that isn’t, nor a journey', () => {
  const rows = (n) => [{ id: 0, seconds: n }, { id: 1, seconds: n + 2 }], a = ride(emptyBody(), 'one', 10, NOW, { tour: [rows(1), rows(2)], journeys: { grand: { route: grandCrossing[3], progress: 10 }, skyline: { route: summitsTour[1], progress: 900 } } }), b = ride(emptyBody(), 'two', 10, NOW + 99, { tour: [rows(5)], journeys: { grand: { route: grandCrossing[2], progress: 8000 }, skyline: { progress: 0, done: true } } });
  for (const j of [joinBooks(a, b), joinBooks(b, a)]) { const f = bookOf(j, {}); assert.equal(f.tour.length, 2); assert.deepEqual(f.journeys, { grand: { route: grandCrossing[3], progress: 10 }, skyline: { progress: 0, done: true } }); }
});
test('the stages are the engine’s own, in its order', () => assert.deepEqual(journeyStages, { grand: grandCrossing, skyline: summitsTour }));
test('a climb keeps the faster way up it, whole at its ends, and small enough to keep a hundred of', () => {
  const trace = Array.from({ length: 1500 }, (_, i) => [i * 10, i * 6.3]), a = ride(emptyBody(), 'one', 10, NOW, { climbs: { '7:1': { seconds: 1499, trace } } }), b = ride(emptyBody(), 'two', 10, NOW, { climbs: { '7:1': { seconds: 1600, trace: trace.slice(0, 9) } } });
  const j = joinBooks(b, a), climb = bookOf(j, {}).climbs['7:1']; assert.equal(climb.seconds, 1499); assert.deepEqual([climb.trace[0], climb.trace.at(-1)], [trace[0], trace.at(-1)]); assert.ok(climb.trace.length <= 200); assert.deepEqual(ride(j, 'one', 5).climbs, j.climbs);
});
test('the engine’s own book comes back as it was, after its own sums', () => {
  let body = emptyBody(), times = {}, flat = bookOf(body, times);
  for (const [key, finish] of [['Coast Road', 600], ['Coast Road', 590], ['High Pass', 900]]) {
    const st = { metres: 12_345.6, ascent: 210.5, seconds: 1900, joules: 380_000, strength: 185, attempt: { roads: [key], peaks: finish === 900 ? ['Summit'] : [], climbs: {}, key, finish, trace: [[0, 0], [finish * 10, 9000]], assisted: false } };
    const next = scoreRide(flat, st, NOW), from = bookFrom(body, flat, next, { device: 'one', at: NOW }); body = from.body; times = { ...times, ...from.times }; const back = bookOf(body, times);
    for (const k of ['distance', 'gain']) assert.ok(Math.abs(back[k] - next[k]) < .1, k); for (const k of ['rides', 'effort', 'weeks', 'records']) assert.deepEqual(back[k], next[k], k); assert.deepEqual([...back.roads].sort(), [...next.roads].sort()); assert.deepEqual(back.peaks, next.peaks); flat = back;
  }
  assert.equal(times['Coast Road'].seconds, 590); assert.equal(flat.rides, 3);
});
test('only what’s grown since the book it was given is this device’s own', () => {
  const start = ride(emptyBody(), 'one', 10_000), given = bookOf(start, {}), meanwhile = joinBooks(start, ride(start, 'two', 5000)), from = bookFrom(meanwhile, given, ridden(given, 800), { device: 'one', at: NOW });
  assert.equal(from.body.by.one.metres, 10_800); assert.equal(from.body.by.two.metres, 5000); assert.equal(bookOf(from.body, {}).distance, 15_800);
  // (a club's name, chosen in setup, is no ride: it makes no entry for a device that's never saved one)
  const named = bookFrom(emptyBody(), emptyBook(), { ...emptyBook(), club: { name: 'Sunday' } }, { device: 'four', at: NOW }).body; assert.deepEqual(named.by, {}); assert.deepEqual(bookOf(named, {}).club, { name: 'Sunday' });
});
test('one that isn’t right isn’t taken, and rubbish in one that nearly is does no harm', () => {
  for (const bad of [null, [], {}, { v: 2, by: {} }, { v: 1 }, { v: 1, by: { a: 3 } }, { v: 1, by: { a: { rides: -1 } } }, { v: 1, by: Object.fromEntries(Array.from({ length: 301 }, (_, i) => [i, {}])) }, { v: 1, by: {}, roads: 'x' }, { v: 1, by: {}, late: 4 }]) assert.equal(validBook(bad), false, JSON.stringify(bad)?.slice(0, 40));
  const j = joinBooks({ v: 1, by: {}, roads: [3, null, 'ok'], tour: [], encounters: [['x'], [4, 2, 9, 1]], climbs: { a: null, b: { seconds: 'soon' } }, years: { 2026: null } }, emptyBody()); assert.deepEqual([j.roads, j.encounters, j.climbs, j.years], [['ok'], [[4, 2, 9, 1]], {}, {}]);
});
test('a paused ride that’s kept as it is counts as the engine would count it', () => {
  const date = new Date(2026, 9, 12, 9), prior = { ...emptyBook(), roads: ['a'], records: { lake: { seconds: 700, trace: [[0, 0], [7000, 5000]], when: 1 } }, climbs: { up: { seconds: 90, trace: [[0, 0], [900, 400]] } } };
  const world = { name: 'lake', metres: 5230.4, ascent: 61, seconds: 640, joules: 0, attempt: { key: 'lake', roads: ['b'], peaks: ['p'], climbs: { up: { seconds: 80, trace: [[0, 0], [800, 400]] }, over: { seconds: 40, trace: [[0, 0], [400, 100]] } }, finish: 640, trace: [[0, 0], [6400, 5230]] } };
  const engine = scoreRide(prior, world, date.getTime()), ours = rideIn(prior, world, date); for (const k of ['distance', 'gain', 'rides', 'roads', 'peaks', 'climbs', 'records']) assert.deepEqual(ours[k], engine[k], k);
  assert.deepEqual({ ...ours.years[2026] }, { longest: 5230.4, days: [9 * 32 + 12], regions: [], roads: [], peaks: [], metres: 5230.4, ascent: 61, seconds: 640, rides: 1 }); const { body } = bookFrom(emptyBody(), prior, ours, { device: 'd', at: 1 }); assert.equal(bookOf(body, {}).rides, 1);
  assert.deepEqual(rideIn(prior, { metres: 0 }, date), prior); assert.equal(rideIn(prior, { ...world, attempt: { ...world.attempt, assisted: true } }, date).records.lake.seconds, 700); assert.equal(rideIn(prior, undefined, date).rides, 0);
});
test('one on a journey gets them as far as the engine would say, finished or not, and never back', () => {
  const date = new Date(2026, 9, 12, 9), near = (a, b) => { for (const k of ['journeys', 'years', 'weeks', 'rides']) assert.deepEqual(a[k], b[k], k); assert.ok(Math.abs((a.effort ?? 0) - (b.effort ?? 0)) < 1e-9); };
  const length = (route) => continentRoutes.find((r) => r.id === route).length;
  /** Ridden from `from` on, `metres` of it, by the engine's own marks. */
  const world = (id, route, from, metres, at = from) => { const track = continentCourse(route), st = { metres, ascent: 30, seconds: 900, joules: 180_000, expedition: { id, route, progress: at }, attempt: { key: 'personal', roads: [], peaks: [], climbs: {} } }; for (let d = 0; d < metres; d += 500) markJourney(st, from + d, 1, Math.min(500, metres - d), length(route), track.continent); return { st, track }; };
  const both = (prior, { st, track }) => { const engine = scoreRide(prior, st, date.getTime()); recordJourney(engine, st, track, date); const ours = rideIn(prior, st, date); near(ours, engine); return ours; };
  const first = grandCrossing[0], some = both(emptyBook(), world('grand', first, 0, 9000)); assert.deepEqual(some.journeys.grand, { route: first, progress: 9000 }); assert.equal(some.effort, 200);
  const done = both(some, world('grand', first, 9000, length(first) - 9000)); assert.deepEqual(done.journeys.grand, { route: grandCrossing[1], progress: 0, done: false }); assert.ok(done.years[2026].roads.includes(first)); assert.equal(both(done, world('grand', first, 9000, 500)).journeys.grand.route, grandCrossing[1]);
  const end = summitsTour.at(-1), whole = both({ ...emptyBook(), journeys: { skyline: { route: end, progress: 100 } } }, world('skyline', end, 100, length(end) - 100)); assert.equal(whole.journeys.skyline.done, true); both(whole, world('skyline', end, 0, 700)); both(some, world('grand', first, 9900, 300));
  // (and a club's week: each of the seven in turn)
  for (let i = 0; i < 7; i++) for (const key of ['lake', 'summit4', 'pass0', 'pass6', 'summit1', 'pass5', 'summit3']) { const st = { metres: 9, ascent: 0, seconds: 9, joules: 0, attempt: { key, roads: [], peaks: [], climbs: {}, finish: 9, trace: [] } }, at = new Date(date.getTime() + i * 7 * 864e5); assert.deepEqual(rideIn(emptyBook(), st, at).weeks, scoreRide(emptyBook(), st, at.getTime()).weeks); }
});
