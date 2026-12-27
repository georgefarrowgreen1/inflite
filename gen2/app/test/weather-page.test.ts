// The order of Weather's page, as someone's arranged it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MAIN, SIDE, arranged, moved, turned } from '../src/parts/weather/page.ts';

test('with nothing chosen it’s the usual page', () => { assert.deepEqual(arranged(null), { main: [...MAIN], side: [...SIDE] }); assert.deepEqual(arranged({ order: [], off: [] }), arranged(null)); });
test('what’s off isn’t there, and the rest is in the order they gave', () => { const a = arranged({ order: ['days', 'hours', 'record', 'usual'], off: ['map'] }); assert.ok(!a.main.includes('map')); assert.ok(a.main.indexOf('days') < a.main.indexOf('hours')); assert.ok(a.side.indexOf('record') < a.side.indexOf('usual')); assert.equal(a.main.length, MAIN.length - 1); });
test('a part that’s new since goes where it usually is: after what it usually follows', () => {
  const old = [...MAIN].filter((x) => x !== 'map').reverse(), at = arranged({ order: [...old, ...SIDE], off: [] }).main; assert.equal(at[at.indexOf('changed') + 1], 'map'); assert.equal(arranged({ order: MAIN.slice(1), off: [] }).main[0], MAIN[0]);
});
test('moving one changes places with the one beside it that’s shown, and stops at the ends', () => {
  const p = moved(null, 'days', -1); assert.deepEqual(arranged(p).main.slice(-2), ['days', 'hours']); assert.deepEqual(arranged(moved(null, 'tips', -1)), arranged(null)); assert.deepEqual(arranged(moved(null, 'record', 1)).main, [...MAIN]);
  const off = turned(null, 'hours', false), q = moved(off, 'days', -1); assert.deepEqual(arranged(q).main.slice(-2), ['days', 'good'], 'over one that’s off'); assert.ok(arranged(turned(q, 'hours', true)).main.includes('hours'));
});
test('turned off and on again it’s back where it was', () => { assert.deepEqual(arranged(turned(turned(null, 'map', false), 'map', true)), arranged(null)); });
