// Astra's courses in words agree with the engine's own roads, and with what core will take.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { FILE, NAMES, named, written } from '../../tools/astra-courses.mjs';
import { astraCourses, cafeRoads } from '@inflite/astra/rules/courses.js';
import { COURSES, cafes, courseOf } from '../src/screens/astra/courses.ts';

test('the list is what the engine’s roads make today', () => { assert.equal(readFileSync(FILE, 'utf8'), written(), 'Run: node tools/astra-courses.mjs'); assert.equal(readFileSync(NAMES, 'utf8'), named(), 'Run: node tools/astra-courses.mjs'); });
test('every course core knows has words, a length and a line inside its box, and no name is used twice', () => {
  assert.deepEqual(COURSES.map((c) => c.id).sort(), Object.keys(astraCourses).sort()); assert.equal(new Set(COURSES.map((c) => c.name)).size, COURSES.length);
  for (const c of COURSES) { assert.equal(c.metres, astraCourses[c.id]); assert.ok(c.name && c.kind && c.climb >= 0, c.id); const n = c.line.d.match(/-?\d+/g)!.map(Number); assert.ok(n.length > 8 && n.every((v, i) => v >= 0 && v <= (i % 2 ? c.line.h : c.line.w)), c.id); }
});
test('a climb ends somewhere else, and a loop where it began', () => { assert.ok(courseOf('summit0')!.line.to); assert.equal(courseOf('lake')!.line.to, undefined); });
test('laps are of their own course, and a road that isn’t Astra’s has no words', () => { assert.deepEqual(courseOf('lake', 'crit')!.laps, { n: 6, metres: 1200 }); assert.equal(courseOf('lake', 'qualifier')!.metres, 1000); assert.equal(courseOf('lake', 'track')!.name, 'Astra Oval'); for (const id of ['road:abc', 'toString', '']) assert.equal(courseOf(id), null); });
test('the cafés are those core will take', () => { assert.deepEqual(cafes.map((c) => c.road).sort(), [...cafeRoads].sort()); });
