// A page's map as the iPhone app draws it: what's on it, and what a finger does to it there understood as it would be on the page's own. The made-up page is the app's
// example of one (ios/Fixtures/papers): `node --test` with WRITE=1 writes it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
import { decode } from '@inflite/fit/route/line.ts'; import type { At, MapProps } from '@inflite/ui/map/map.tsx'; import { seen } from '@inflite/ui/map/seen.ts';
import { chartOf, done } from '../src/native/chart.ts'; import type { Paper } from '../src/native/paper.ts';

const round: At[] = [[54.4597, -3.0244], [54.4662, -3.0301], [54.4731, -3.0418], [54.4826, -3.0467], [54.4905, -3.0402], [54.4921, -3.0248], [54.4868, -3.0117], [54.4774, -3.0072], [54.4683, -3.0128], [54.4597, -3.0244]];
const map = (more: Partial<MapProps> = {}): MapProps => ({ label: 'Where the route goes', size: 'fill', use: 'open', instead: null, view: { is: 'fit', key: 'a' }, lines: [{ id: 'way', line: round, hold: true }],
  points: [{ id: 'a', at: round[0]!, kind: 'start', label: 'Start: The bridge', moves: true }, { id: 'b', at: round[4]!, kind: 'number', n: 2, label: 'Place 2: The old mill', moves: true, picked: true }, { id: 'c', at: round[6]!, kind: 'stop', glyph: 'pin', label: 'The tea room' }], ...more });
// (a map's colours are its page's, which is asked for them by putting a word on it)
Object.assign(globalThis, { document: { documentElement: { dataset: { theme: 'light' } }, createElement: () => ({ style: {}, remove() {} }) }, getComputedStyle: () => ({ color: 'red' }) }); const page = () => ({ appendChild() {} }) as unknown as Element;
const put = (p: MapProps): Element => { const el = page(); seen.set(el, p); return el; }, say = (el: Element, x: unknown) => done(el, JSON.stringify(x));
const drawn = (p: MapProps, o: Partial<Parameters<typeof chartOf>[2]> = {}) => chartOf(page(), p, { ink: () => '#ee5b62ff', foot: [], acts: [], ...o });

test('what’s on a map is said once, whole, and only what can be drawn', () => {
  const c = drawn(map({ onPoint: () => {}, onTap: () => {}, onMove: () => {}, me: { at: [54.48, -3.02], near: 12.4 }, cursor: [NaN, 2] }));
  assert.deepEqual(decode(c.lines[0]!.line), round); assert.equal(c.lines[0]!.hold, true); assert.equal(c.taps, true); assert.equal(c.picks, true); assert.deepEqual(c.me, { at: [54.48, -3.02], near: 12 }); assert.equal(c.cursor, undefined, 'nowhere isn’t a place');
  assert.deepEqual(c.points.map((p) => [p.id, !!p.moves, !!p.picked]), [['a', true, false], ['b', true, true], ['c', false, false]]);
  const still = drawn(map()); assert.equal(still.taps, undefined); assert.equal(still.picks, undefined); assert.ok(still.points.every((p) => !p.moves), 'nothing moves where nothing listens');
  const many = drawn(map({ points: Array.from({ length: 70 }, (_, i) => ({ id: `${i}`, at: [54 + i / 100, -3], kind: 'stop', label: `${i}` })) })); assert.equal(many.points.length, 60); assert.equal(many.dots!.length, 10);
});
test('a finger on the app’s map does what it would on the page’s', () => {
  const did: unknown[] = [], on = map({ onPoint: (id) => did.push(['point', id]), onMove: (id, to) => did.push(['move', id, to]), onTap: (at) => did.push(['tap', at]), onLine: (id) => did.push(['line', id]), onHold: (id, i, to, end) => did.push(['hold', id, i, to, end]) }), el = put(on);
  say(el, { t: 'point', id: 'c' }); say(el, { t: 'move', id: 'a', at: [54.46, -3.02] }); say(el, { t: 'hold', id: 'way', from: [54.4826, -3.0466], at: [54.485, -3.06] }); say(el, { t: 'tap', at: [54.5012345678, -3.1], near: 40 }); say(el, { t: 'tap', at: [54.48265, -3.0467], near: 60 });
  assert.deepEqual(did, [['point', 'c'], ['move', 'a', [54.46, -3.02]], ['hold', 'way', 3, [54.485, -3.06], true], ['tap', [54.501235, -3.1]], ['line', 'way']]);
  did.length = 0; for (const x of ['', '{', 'null', '[]', '7']) done(el, x); say(el, { t: 'point', id: 'no' }); say(el, { t: 'move', id: 'c', at: [1, 1] }); say(el, { t: 'move', id: 'a', at: ['x', 1] }); say(el, { t: 'tap', at: [95, 0] }); say(el, { t: 'hold', id: 'no', from: [1, 1], at: [1, 1] }); done({} as Element, '{"t":"tap"}'); assert.deepEqual(did, []);
  let away = 0; const other = put(map({ onAway: () => { away++; } })); say(other, { t: 'tap', at: [54.6, -3.3], near: 10 }); assert.equal(away, 1);
});
test('the app has an example of one', () => {
  const p: Paper = { at: '/fitness/routes/new', title: 'Plan a route', look: 'plain', parts: [
    { id: 'chart:Where the route goes', ...drawn(map({ chip: '9.6 km, 140 m up', onPoint: () => {}, onTap: () => {}, onMove: () => {} }), { acts: [{ id: 'press:Undo', label: 'Undo', glyph: 'undo' }, { id: 'press:Redo', label: 'Redo', glyph: 'redo', off: true }] }) },
    { id: 'figures:9.6', k: 'figures', items: [{ value: '9.6 km', label: 'distance' }, { value: '140 m', label: 'climbing' }, { value: '31 min', label: 'about how long' }] }, { id: 'choose:What sort', k: 'choose', label: 'What sort', items: [{ id: '0', label: 'A loop' }, { id: '1', label: 'To a place' }], on: '0' } ] as Paper['parts'] };
  const file = new URL('../../ios/Fixtures/papers/paper-read-chart.json', import.meta.url), text = `${JSON.stringify(p, null, 1)}\n`; if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text);
});
