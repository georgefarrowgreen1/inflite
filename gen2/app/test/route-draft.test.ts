// What a planner is in the middle of: its places in order, what's asked for them, what came back, and the way back from each step.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { decode, encode, lengthOf, type Line } from '@inflite/fit/route/line.ts'; import { routeOf, wayOf } from '@inflite/fit/route/route.ts';
import { MOST, add, asked, atPlace, begin, bodyOf, called, dottedOf, drawnFrom, first, foundBy, fromRoute, insert, matches, keyOf, labelOf, may, move, moveTo, movedOn, near, newRoute, nextOf, out, patchOf, rowsOf, sameSpot, turned, wayIn, wrongAt, type Draft, type Found, type Left, type Way } from '../src/screens/fitness/routes/draft.ts';
import { groundSaid, landOf, metresAlong, piecesOf, roadsSaid, spotOn } from '../src/screens/fitness/route.ts'; import { again, amend, back, on, start, step } from '../src/screens/fitness/routes/undo.ts';
import { spotIn } from '../src/parts/given.ts';

const HOME = { lat: 51.46, lon: -.3, label: 'Richmond' }, DORKING = { lat: 51.2328, lon: -.3306, label: 'Dorking' }, BOX = { lat: 51.2536, lon: -.3108, label: 'Box Hill' }, SEA = { lat: 50.5, lon: -.3 };
const names = (d: Draft) => d.places.map((p) => p.label ?? '-'), to = (...all: { lat: number; lon: number; label?: string }[]): Draft => all.reduce<Draft>((d, p) => add(d, p), begin({ sort: 'to' }));
/** Straight between them, with a point every so often, as the planner might answer. */
const way = (points: { lat: number; lon: number }[], x: Partial<Way> = {}): Way => {
  const line: Line = [], at: number[] = []; for (const [i, p] of points.entries()) { const from = points[i - 1]; if (from) for (let k = 1; k <= 20; k++) line.push([from.lat + (p.lat - from.lat) * k / 20, from.lon + (p.lon - from.lon) * k / 20]); else line.push([p.lat, p.lon]); at.push(Math.round(lengthOf(line))); }
  const distance = Math.round(lengthOf(line)); return { distance, climb: 310, line: encode(line), heights: Array.from({ length: 200 }, (_, i) => 40 + 30 * Math.sin(i / 12)), through: at, off: points.map(() => 4), ground: [[0, 'paved'], [Math.round(distance * .8), 'gravel']], busy: [[1000, 2100], [3000, 5100]], ...x };
};
const found = (d: Draft, ...ways: Way[]): Found => ({ of: keyOf(d)!, ids: d.places.map((p) => p.id), ways, pick: 0, again: 0 });

test('places are added in order, moved, put in another order, taken out, and one can be made the start', () => {
  let d = to(HOME, DORKING, BOX); assert.deepEqual(names(d), ['Richmond', 'Dorking', 'Box Hill']); assert.equal(new Set(d.places.map((p) => p.id)).size, 3);
  assert.deepEqual(names(move(d, 2, 1)), ['Richmond', 'Box Hill', 'Dorking']); assert.deepEqual(names(move(d, 0, 2)), ['Dorking', 'Box Hill', 'Richmond']); assert.equal(move(d, 1, 1), d); assert.equal(move(d, 1, 7), d);
  assert.deepEqual(names(out(d, d.places[1]!.id)), ['Richmond', 'Box Hill']); assert.deepEqual(names(first(d, d.places[2]!.id)), ['Box Hill', 'Richmond', 'Dorking']);
  // (one that's moved isn't where its name is any more, unless it's hardly moved)
  const id = d.places[1]!.id; assert.deepEqual(moveTo(d, id, [51.2329, -.3307]).places[1], { id, lat: 51.2329, lon: -.3307, label: 'Dorking' }); d = moveTo(d, id, [51.21, -.35]); assert.equal(d.places[1]!.label, undefined); assert.equal(d.places[1]!.near, 'Dorking'); assert.equal(labelOf(d.places[1]!), 'On the map near Dorking'); assert.equal(labelOf({ id: 'x', lat: 0, lon: 0 }), 'On the map');
});
test('one that’s added goes last, and there are only so many', () => {
  let d = begin({ sort: 'to' }); for (let i = 0; i < 40; i++) d = add(d, { lat: 51 + i / 100, lon: 0 }); assert.equal(d.places.length, MOST - 1, 'with the ride back'); assert.equal(may(d), false); const one = { ...d, back: false }; assert.equal(may(one), true); assert.equal(add(one, HOME).places.length, MOST); assert.equal(may(add(one, HOME)), false);
  // (riding back is one more place, so with as many as there can be there isn't room for it)
  assert.equal(bodyOf({ ...add(one, HOME), back: true }), null);
});
test('a loop has one place: moving the start is all a press does, and the others are still there for later', () => {
  const d = { ...to(HOME, DORKING), sort: 'loop' as const }; assert.deepEqual(names(atPlace(d, { ...BOX, label: 'Box Hill' })), ['Box Hill', 'Dorking']); assert.deepEqual(bodyOf({ ...d, metres: 48_000 }), { points: [{ lat: 51.46, lon: -.3 }], loop: 48_000, by: 'quiet', rough: false, again: 0 });
  assert.equal(bodyOf({ ...d, metres: null }), null); assert.equal(bodyOf(begin({ metres: 30_000 })), null, 'it needs somewhere to start');
  assert.deepEqual(names(atPlace(to(HOME, DORKING), BOX)), ['Richmond', 'Dorking', 'Box Hill']);
});
test('what’s asked for is the places in order, and the start again for the ride back', () => {
  const d = to(HOME, DORKING), spot = ({ lat, lon }: { lat: number; lon: number }) => ({ lat, lon }); assert.deepEqual(bodyOf(d), { points: [HOME, DORKING, HOME].map(spot), by: 'quiet', rough: false, again: 0 }); assert.deepEqual(bodyOf({ ...d, back: false })!.points, [HOME, DORKING].map(spot)); assert.equal(bodyOf(to(HOME)), null);
  assert.equal(bodyOf({ ...d, paved: false })!.rough, true); assert.equal(bodyOf({ ...d, paved: false, by: 'gravel' })!.rough, false, 'it’s only asked of a road'); assert.equal(bodyOf(d, 3)!.again, 3);
  // (a name isn't part of what's asked, nor is which other loops there were)
  assert.equal(keyOf(d), keyOf({ ...d, places: d.places.map((p) => ({ ...p, label: 'x' })), title: 'y' })); assert.notEqual(keyOf(d), keyOf({ ...d, by: 'road' })); assert.equal(keyOf(to(HOME)), null);
});
test('a line that’s dragged has a new place on it, in the order the way goes', () => {
  const d = to(HOME, DORKING, BOX), f = found(d, way([HOME, DORKING, BOX, HOME])), at = (part: number) => Math.round(60 * part);
  assert.deepEqual([.1, .5, .9].map((p) => insert(d, f, at(p), [51.3, -.4])!.places.findIndex((x) => x.lat === 51.3)), [1, 2, 3], 'before the first, between the two, and on the way back'); const one = insert({ ...d, back: false }, found({ ...d, back: false }, way([HOME, DORKING, BOX])), 39, [51.3, -.4])!; assert.equal(one.places.findIndex((x) => x.lat === 51.3), 2, 'never after the end');
  // (the line may be from before the last change: its places are known by who they are, not by where they come)
  const less = out(d, d.places[1]!.id); assert.equal(insert(less, f, at(.5), [51.3, -.4])!.places.findIndex((x) => x.lat === 51.3), 1); assert.equal(insert(less, f, at(.9), [51.3, -.4])!.places.findIndex((x) => x.lat === 51.3), 2);
});
test('a loop that’s dragged becomes the places it goes through, and the new one', () => {
  const round = Array.from({ length: 41 }, (_, i) => ({ lat: HOME.lat + .06 * Math.sin(i / 40 * 2 * Math.PI), lon: HOME.lon - .1 + .1 * Math.cos(i / 40 * 2 * Math.PI) })), d = { ...begin({ metres: 40_000 }), places: to(HOME).places }, w = way(round, { through: [0] }), f = found(d, w), n = insert(d, f, 200, [51.6, -.4])!;
  assert.equal(n.sort, 'to'); assert.equal(n.back, true); assert.equal(n.places[0]!.label, 'Richmond'); assert.ok(n.places.length >= 4 && n.places.length <= 9, String(n.places.length)); const i = n.places.findIndex((p) => p.lat === 51.6); assert.ok(i > 0 && i < n.places.length, String(i)); assert.ok(bodyOf(n));
  for (const [k, p] of n.places.entries()) for (const q of n.places.slice(k + 1)) assert.ok(!sameSpot(p, q), 'none of them twice');
});
test('a refusal is said beside the place it’s about, the way back to the start being the start', () => {
  const d = to(HOME, DORKING, SEA), no = (field?: string) => wrongAt(d, { message: 'There’s no road or trail near there. Move it closer to one.', field }); assert.deepEqual(no('points.2'), { place: d.places[2]!.id, say: 'There’s no road or trail near there. Move it closer to one.' }); assert.equal(no('points.3').place, d.places[0]!.id); assert.deepEqual(no('points'), { say: no().say }); assert.equal(no('points.9').place, undefined); assert.equal(no('loop').far, true); assert.equal(no('points.2').far, undefined);
  const rows = rowsOf(d, null, { of: keyOf(d)!, ...no('points.2') }); assert.deepEqual(rows.map((r) => [r.name, r.wrong]), [['Richmond', undefined], ['Dorking', undefined], ['On the map', no().say]]); assert.equal(rows[0]!.detail, 'Where it starts');
  // (once the place has moved it isn't wrong any more)
  assert.ok(rowsOf(moveTo(d, d.places[2]!.id, [51.2, -.3]), null, { of: keyOf(d)!, ...no('points.2') }).every((r) => !r.wrong));
  // (how far along each is, and one that's a way off the road says so)
  const f = found(d, way([HOME, DORKING, SEA, HOME], { off: [3, 4, 640, 3] })), far = rowsOf(d, f, null); assert.match(far[1]!.detail!, /^25 km in$/); assert.match(far[2]!.detail!, /in, 640 m from the nearest road$/);
});
test('each step can be gone back on, with what was found for it, and forward again', () => {
  const a = to(HOME, DORKING), fa = found(a, way([HOME, DORKING, HOME])); let p = start<{ d: Draft; f: Found | null }>({ d: a, f: null }); assert.equal(back(p), p); p = amend(p, (x) => ({ ...x, f: fa })); assert.equal(p.before.length, 0, 'an answer isn’t a step'); const b = add(a, BOX); p = step(p, { d: b, f: fa }); assert.equal(matches(p.now.f, p.now.d), false, 'the old line isn’t for these places');
  const was = back(p); assert.equal(was.now.d, a); assert.equal(matches(was.now.f, was.now.d), true, 'so nothing’s asked again'); assert.equal(on(was).now.d, b); assert.equal(on(on(was)).now.d, b); assert.equal(step(was, { d: a, f: null }).after.length, 0, 'something new is the only way on');
  // (each letter of a number isn't a step, and nor is a slider's every stop)
  let q = start(1); for (const n of [2, 3, 4]) q = step(q, n, 'far'); assert.deepEqual([q.now, q.before], [4, [1]]); q = step(q, 5); q = step(q, 6, 'far'); assert.deepEqual(q.before, [1, 4, 5]); let r = start(0); for (let i = 1; i < 200; i++) r = step(r, i); assert.ok(r.before.length <= 60); assert.equal(back(r).now, 198); assert.equal(again(q).key, undefined);
});
test('a search is made by itself only once there’s a way, for one through places, and never twice for the same thing', () => {
  const d = to(HOME, DORKING), f = found(d, way([HOME, DORKING, HOME])), more = add(d, BOX); assert.equal(nextOf(d, null, null), false, 'the first is asked for'); assert.equal(nextOf(d, f, null), false); assert.equal(nextOf(more, f, null), true); assert.equal(nextOf(more, f, keyOf(more)), false, 'it was refused'); assert.equal(nextOf({ ...more, sort: 'loop', metres: 30_000 }, f, null), false, 'a loop takes a minute'); assert.equal(nextOf(to(HOME), f, null), false);
  assert.equal(asked({ ...d, sort: 'loop', metres: 30_000 }), 'Find a loop'); assert.equal(asked(d), 'Find the way');
});
test('it’s called by where it goes', () => {
  const loop = { ...begin({ metres: 48_000 }), places: to(HOME).places }; assert.equal(called(loop, 48_200), 'Loop from Richmond, 48 km'); assert.equal(called(to(HOME, DORKING), 80_000), 'Richmond to Dorking and back'); assert.equal(called({ ...to(HOME, BOX, DORKING), back: false }, 40_000), 'Richmond to Dorking'); const un = { lat: 51, lon: -.2 };
  assert.equal(called({ ...loop, places: to(un).places }, 48_000), 'Loop, 48 km'); assert.equal(called(to(un, DORKING), 48_000), 'To Dorking and back'); assert.equal(called(to(HOME, un), 48_000), 'Out from Richmond and back, 48 km'); assert.equal(called({ ...to(HOME, un), back: false }, 48_000), 'From Richmond, 48 km'); assert.equal(called(to(un, un), 48_000), 'Route, 48 km');
  assert.equal(called({ ...loop, places: loop.places.map((p) => ({ ...p, here: true, label: 'Where you are' })) }, 48_000), 'Loop, 48 km', 'where someone was standing isn’t a name for anywhere');
});
test('what’s kept says what it was planned from, and comes back as it was', () => {
  const d = { ...to(HOME, DORKING), by: 'gravel' as const }, f = found(d, way([HOME, DORKING, HOME])), made = newRoute(d, f, 'Over the hill and back'); assert.equal(made.title, 'Over the hill and back'); assert.equal(made.data.made, 'planned'); assert.equal(made.data.by, 'gravel'); assert.deepEqual(made.data.through!.map((t) => t.label), ['Richmond', 'Dorking', 'Richmond']); assert.equal(made.data.through![1]!.at, f.ways[0]!.through[1]); assert.equal(made.data.heights!.length, 200); assert.deepEqual(made.data.busy, [[1000, 2100], [3000, 5100]]);
  const got = fromRoute(wayOf({ type: 'document', title: made.title, data: made.data })!); assert.deepEqual(names(got.draft), ['Richmond', 'Dorking']); assert.equal(got.draft.back, true); assert.equal(got.draft.sort, 'to'); assert.equal(got.draft.by, 'gravel'); assert.equal(got.file, false); assert.equal(matches(got.found, got.draft), true, 'it’s there at once, with nothing asked'); assert.equal(got.draft.title, 'Over the hill and back');
  // (a loop of a length is still one)
  const l = { ...begin({ metres: 48_000 }), places: to(HOME).places }, again = fromRoute(wayOf({ type: 'document', title: 'Loop', data: newRoute(l, found(l, way([HOME, BOX, DORKING, HOME], { through: [0] })), 'Loop').data })!); assert.equal(again.draft.sort, 'loop'); assert.ok(Math.abs(again.draft.metres! - 51_000) < 2000, String(again.draft.metres)); assert.equal(again.draft.places.length, 1);
  // (one that has only ever been called what it was by itself goes on saying how long it is)
  const own = fromRoute(wayOf({ type: 'document', title: called(l, 51_300), data: { ...newRoute(l, found(l, way([HOME, BOX, DORKING, HOME], { through: [0] })), 'x').data, distance: 51_300 } })!); assert.equal(own.draft.title, undefined); assert.equal(again.draft.title, 'Loop');
  // (where they were isn't kept by that name)
  const h = to({ ...HOME, label: 'Where you are' }, DORKING), here = { ...h, places: h.places.map((p, i) => i ? p : { ...p, here: true as const }) }; assert.equal(newRoute(here, f, 'x').data.through![0]!.label, undefined);
});
test('one from a file has places put along it, and is as it was until something’s changed', () => {
  const line: Line = Array.from({ length: 401 }, (_, i) => [51.2 + .1 * Math.sin(i / 400 * 2 * Math.PI), -.4 + .1 * Math.cos(i / 400 * 2 * Math.PI)]), kept = routeOf({ title: 'From a friend', line, made: 'file' }), got = fromRoute(wayOf(kept)!); assert.equal(got.file, true); assert.equal(got.draft.sort, 'to'); assert.equal(got.draft.back, true); assert.ok(got.draft.places.length >= 4 && got.draft.places.length <= 9, String(got.draft.places.length)); assert.equal(matches(got.found, got.draft), true); assert.equal(got.found.ways[0]!.distance, kept.data.distance); assert.deepEqual([newRoute(got.draft, got.found, 'x', wayOf(kept)!).data.made, newRoute(got.draft, got.found, 'x', wayOf(kept)!).data.through], ['file', undefined], 'a copy of it’s from a file too'); assert.equal(newRoute(got.draft, found(got.draft, way([HOME, DORKING, HOME])), 'x', wayOf(kept)!).data.made, 'planned');
  const there = fromRoute(wayOf(routeOf({ title: 'One way', line: line.slice(0, 200), made: 'file' }))!); assert.equal(there.draft.back, false); assert.ok(sameSpot(there.draft.places.at(-1)!, { lat: line[199]![0], lon: line[199]![1] }));
});
test('a change to a kept one takes off what the new way hasn’t got, and leaves its stops on it', () => {
  const d = to(HOME, DORKING), f = found(d, way([HOME, DORKING, HOME])), was = wayOf({ type: 'document', title: 'x', data: { ...newRoute(d, f, 'x').data, turns: [[300, 'left']], stops: [{ lat: 51.3465, lon: -.3153, kind: 'cafe', label: 'The Ford', at: 12_600 }, { lat: 52, lon: 1, kind: 'pub', at: 4 }] } })!;
  const p = patchOf({ ...d, stops: was.stops! }, f, 'New name', was); assert.equal(p.title, 'New name'); assert.equal(p.data!.turns, null); assert.equal(p.data!.line, f.ways[0]!.line); assert.equal(p.data!.stops!.length, 1, 'one that’s miles from it now goes'); assert.ok(Math.abs(p.data!.stops![0]!.at - 12_500) < 800, String(p.data!.stops![0]!.at));
  // (only its name: nothing else is written, so a change from another device to where it goes isn't put back)
  assert.deepEqual(patchOf(d, f, 'New name', was, true), { title: 'New name' });
  // (and the other way about: a new way says nothing of a name nobody touched)
  assert.equal('title' in patchOf(d, f, was.title, was), false);
});
test('a route that went another way since a change to it was begun has moved on; one that’s only called something else hasn’t', () => {
  const d = to(HOME, DORKING), held = { id: 'itm_1', ...newRoute(d, found(d, way([HOME, DORKING, HOME])), 'x') } as unknown as NonNullable<Left['held']>, but = (x: object) => ({ ...held, version: 2, data: { ...held.data, ...x } }) as typeof held;
  assert.equal(movedOn(held, { ...but({}), title: 'y' }), false); assert.equal(movedOn(held, but({ turns: null, through: held.data.through!.map(({ lat, lon, ...x }) => ({ ...x, lon, lat })) })), false, 'the same, said in another order'); assert.equal(movedOn(held, but({ line: 'x' })), true); assert.equal(movedOn(held, but({ stops: [{ lat: 51.3, lon: -.3, kind: 'cafe', at: 9 }] })), true);
  // (it's kept with the draft, for as long as that is)
  const left = { at: 5, draft: d, found: null, change: 'itm_1', held }; assert.deepEqual(drawnFrom(JSON.parse(JSON.stringify(left))), left); for (const bad of [{ id: 'itm_1' }, { ...held, id: 'itm_2' }, 'x']) assert.equal(drawnFrom({ ...left, held: bad })!.held, undefined);
});
test('a way that’s only been found is drawn and said as it will be once it’s kept', () => {
  const d = to(HOME, DORKING), w = way([HOME, DORKING, HOME], { heights: Array.from({ length: 200 }, (_, i) => 140 + 100 * Math.sin(i / 12)) }), now = wayIn(w), kept = wayOf(newRoute(d, found(d, w), 'x'))!, land = landOf(now)!, all = metresAlong(now); assert.equal(groundSaid(now), '80% tarmac, 20% gravel.'); assert.equal(roadsSaid(now), '3.2 km on main roads, the longest 2.1 km.');
  assert.deepEqual([groundSaid(now), roadsSaid(now), piecesOf(now, all)], [groundSaid(kept), roadsSaid(kept), piecesOf(kept, metresAlong(kept))]); assert.deepEqual([land.summary, land.marks, land.pieces, land.points.map((p) => p.tick)], ((l) => [l.summary, l.marks, l.pieces, l.points.map((p) => p.tick)])(landOf(kept)!)); assert.ok(land.climbs.length); assert.ok(land.points.every((p) => / m high$/.test(p.said))); assert.deepEqual(spotOn(now, 0, all), [HOME.lat, HOME.lon]);
  assert.equal(roadsSaid(wayIn({ ...w, busy: [] })), 'None of it is on main roads.'); assert.equal(groundSaid(wayIn({ ...w, ground: [] })), ''); assert.equal(landOf(wayIn({ ...w, heights: [] })), null, 'with no heights there’s none to draw');
  // (nobody has looked at the roads of one from a file, until it's found again)
  const file = wayOf(routeOf({ title: 'x', line: decode(w.line), made: 'file' }))!, same = fromRoute(file).found.ways[0]!; assert.equal(roadsSaid(wayIn(same, file)), ''); assert.equal(roadsSaid(wayIn({ ...w, busy: [], line: encode(decode(w.line).slice(1)) }, file)), 'None of it is on main roads.');
});
test('while it’s looking, what’s moved is joined to those beside it by dots, and nothing else is', () => {
  const d = to(HOME, DORKING, BOX), f = found(d, way([HOME, DORKING, BOX, HOME])), ids = (n: Draft) => dottedOf(n, f).map((l) => l.map((p) => p.map((x) => +x.toFixed(2)))); assert.deepEqual(ids(d), []); assert.deepEqual(ids(moveTo(d, d.places[1]!.id, [51, 0])), [[[51.46, -.3], [51, 0], [51.25, -.31]]]);
  assert.deepEqual(ids(add(d, SEA)), [[[51.25, -.31], [50.5, -.3], [51.46, -.3]]], 'the last is joined to the way back'); assert.deepEqual(ids(out(d, d.places[1]!.id)), [[[51.46, -.3], [51.25, -.31]]], 'and one that’s gone leaves the two it was between'); assert.deepEqual(dottedOf(to(HOME, DORKING), null).length, 1, 'before there’s a way, the order they’re in');
});
test('a draft that was left comes back whole, and one that can’t be read is no draft', () => {
  const d = to(HOME, DORKING), kept = { at: 5, draft: d, found: found(d, way([HOME, DORKING, HOME])), for: 'itm_1' }; assert.deepEqual(drawnFrom(JSON.parse(JSON.stringify(kept))), kept); for (const bad of [undefined, null, {}, { at: 5 }, { at: 5, draft: { places: 'x' } }, { at: 'x', draft: d }]) assert.equal(drawnFrom(bad), null, JSON.stringify(bad));
  // (an answer that's not in the shape this one reads goes, and the places stay)
  assert.deepEqual(drawnFrom({ ...kept, found: { of: 'x', ways: [{}] } }), { ...kept, found: null }); assert.equal(drawnFrom({ at: 5, draft: begin({}) }), null, 'nothing was begun');
});
test('one put on the map is near whichever place they know is nearest', () => {
  const known = [HOME, DORKING, BOX]; assert.equal(near({ lat: 51.24, lon: -.34 }, known), 'Dorking'); assert.equal(near({ lat: 53, lon: -2 }, known), undefined);
});
test('a place can be its numbers, or a link to a map', () => {
  const at = (s: string) => { const r = spotIn(s); return r && typeof r === 'object' ? [r.lat, r.lon, ...(r.label ? [r.label] : [])] : r; };
  for (const s of ['51.45, -0.29', '51.45,-0.29', '51.45 -0.29', ' 51.45°, −0.29° ', '51.45N 0.29W', '51.45° N, 0.29° W', 'geo:51.45,-0.29', '51°27′0″N 0°17′24″W', '51°27\'00.0"N 0°17\'24.0"W']) assert.deepEqual(at(s), [51.45, -.29], s);
  for (const s of ['https://www.google.com/maps/@51.45,-0.29,15z', 'https://www.google.co.uk/maps?q=51.45,-0.29', 'google.com/maps/search/?api=1&query=51.45%2C-0.29', 'https://maps.google.com/?ll=51.45,-0.29&z=12', 'https://maps.apple.com/?ll=51.45,-0.29', 'https://maps.apple.com/place?coordinate=51.45,-0.29', 'https://www.openstreetmap.org/#map=15/51.45/-0.29', 'https://www.openstreetmap.org/?mlat=51.45&mlon=-0.29', 'Look at this https://maps.apple.com/?ll=51.45,-0.29 it’s lovely']) assert.deepEqual(at(s), [51.45, -.29], s);
  assert.deepEqual(at('https://www.google.com/maps/place/Box+Hill/@51.2,-0.3,14z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d51.2536!4d-0.3108'), [51.2536, -.3108, 'Box Hill'], 'the pin, not the middle of the picture'); assert.deepEqual(at('https://maps.apple.com/?ll=51.2536,-0.3108&q=Box%20Hill'), [51.2536, -.3108, 'Box Hill']);
  for (const s of ['https://maps.app.goo.gl/AbC123', 'https://goo.gl/maps/xyz', 'https://maps.apple/p/abc', 'https://www.google.com/maps/place/Dorking']) assert.equal(spotIn(s), 'nowhere', s);
  for (const s of ['', 'Dorking', 'RH4 1AB', '12 High Street', '14, 16 Mill Lane', '51', '51.45', '95.2, 10.1', 'https://example.com/recipes', 'A24, 3.5 miles']) assert.equal(spotIn(s), null, s);
});

test('the other way round is the same places from the other end, and a loop’s is where it went', () => {
  const d = begin({ sort: 'to', back: true, places: [] }), three = [HOME, DORKING, BOX].reduce((x, p) => add(x, p), d), w = way([HOME, DORKING, BOX, HOME]);
  assert.deepEqual(turned(three, w).places.map((p) => p.label), [HOME.label, BOX.label, DORKING.label]); assert.deepEqual(turned({ ...three, back: false }, w).places.map((p) => p.label), [BOX.label, DORKING.label, HOME.label]);
  const loop = turned(add(begin({ metres: 40_000 }), HOME), w); assert.equal(loop.sort, 'to'); assert.equal(loop.back, true); assert.equal(loop.places[0]!.label, HOME.label); assert.ok(loop.places.length > 3 && bodyOf(loop));
});
test('the map says who found it in the answer’s own words, once', () => {
  assert.equal(foundBy('© OpenStreetMap contributors. Routes by BRouter.'), 'Routes by BRouter'); assert.equal(foundBy('Made-up roads, for practice.'), 'Made-up roads, for practice'); assert.equal(foundBy(), undefined); assert.equal(foundBy('© OpenStreetMap contributors'), undefined);
});
