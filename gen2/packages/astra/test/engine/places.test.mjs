// What a service knows of the roads, against the roads themselves.
import test from 'node:test'; import assert from 'node:assert/strict';
import { circuits, roads, spawn } from '../../engine/alpine-course.js'; import { cafes } from '../../engine/alpine-land.js'; import { nextRegroup } from '../../engine/astra-club.js'; import { cafeRoads, lakeGates, summitRoads, validRegroup } from '../../rules/courses.js';

test('the lake’s junctions are where the road has them', () => {
  let at = 0; const gates = [0]; for (let i = 0; i < 8; i++) gates.push(at += roads[i].length); assert.equal(lakeGates.length, 9); gates.forEach((g, i) => assert.ok(Math.abs(g - lakeGates[i]) < .02, `${i}: ${g}`)); assert.ok(circuits.lake);
});
test('riders can meet at every café, and only where there’s a road', () => {
  assert.deepEqual([...cafeRoads].sort(), cafes.map((c) => c.edge).sort()); for (const e of cafeRoads) assert.ok(validRegroup(-e, '', 1)); for (const e of summitRoads) assert.ok(roads[e]?.length > 0 && validRegroup(e, null, 1), `${e}`); assert.ok(!validRegroup(-1, '', 1)); assert.ok(!validRegroup(1.5, '', 1));
});
test('wherever a ride offers to meet, a service lets them', () => {
  const offered = new Set(); roads.forEach((r, edge) => { if (r && edge !== 24) for (const dir of [1, -1]) for (const s of [0, r.length / 3, r.length * 2 / 3, r.length]) for (const pick of [0, 1, 2]) { const stop = nextRegroup({ ...spawn('free'), edge, s, dir, pick }); if (stop) offered.add(stop.point); } });
  assert.ok(offered.size > 12); for (const point of offered) assert.ok(validRegroup(point, '', 1), `${point}`);
  assert.deepEqual(summitRoads.filter((e) => !offered.has(e)), [], 'and none’s listed that’s never offered');
});
