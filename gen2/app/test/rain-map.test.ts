// What goes on the rain map: warnings in words, whose areas stay when it's moved, where its middle is, and that it's asked only for what it has.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type * as map from '../../packages/radar/src/radar.d.ts';
import { allFound, closed, drawn, heard, hereSays, hereSoFar, middleOf, rainMap, stillOn, tell, type Found, type OnMap, type Options, type Radar, type Warning } from '../src/parts/rain-map.ts';

// (the app may not import the map's own types, so it says what it uses, and this doesn't build if the map hasn't got it)
const _given = (o: Options): map.Options => o, _got = (r: map.Radar): Radar => r; void [_given, _got];
const Z = 'Europe/London', now = Date.parse('2026-12-21T10:00:00Z'), w = (id: string, x: Partial<Warning> = {}): Warning => ({ id, title: 'Wind warning', level: 'amber', from: '2026-12-21T06:00:00Z', to: '2026-12-21T21:00:00Z', areas: [], ...x });

test('a warning at the middle of the map is said in a line', () => {
  const says = (...all: Warning[]) => hereSays(all, Z, now); assert.equal(says(), ''); assert.equal(says(w('a')), 'Amber wind warning here'); assert.equal(says(w('a'), w('b'), w('c')), 'Amber wind warning here, and 2 more');
  assert.equal(says(w('a', { from: '2026-12-21T18:00:00Z' })), 'Amber wind warning here from 18:00'); assert.equal(says(w('a', { from: '2026-12-22T06:00:00Z', to: undefined })), 'Amber wind warning here from tomorrow, 06:00');
  assert.equal(says(w('a', { title: 'Flood alert: River Wey', level: 'yellow' })), 'Yellow flood alert here: River Wey'); assert.equal(says(w('a', { title: 'Amber wind warning' })), 'Amber wind warning here', 'once'); assert.equal(says(w('a', { title: 'Winter Storm Watch' })), 'Amber Winter Storm Watch here');
});
test('the worst comes first, and what’s over isn’t there', () => {
  assert.deepEqual(stillOn([w('y', { level: 'yellow' }), w('late', { from: '2026-12-21T07:00:00Z' }), w('a'), w('r', { level: 'red' }), w('gone', { to: '2026-12-21T10:00:00Z' }), w('open', { level: 'red', from: '2026-12-21T05:00:00Z', to: undefined })], now).map((x) => x.id), ['open', 'r', 'a', 'late', 'y']);
});
test('an area stays on the map when it’s moved away from, for a while, as it was last heard of', () => {
  const f: Found = new Map([['1,1', { at: now - 5 * 6e4, all: [w('a'), w('b')] }], ['2,2', { at: now - 6e4, all: [w('b', { level: 'red' })] }], ['3,3', { at: now - 31 * 6e4, all: [w('old')] }]]);
  assert.deepEqual(allFound(f, now).map((x) => `${x.id} ${x.level}`), ['b red', 'a amber']); assert.equal(f.has('3,3'), false);
  f.set('1,1', { at: now, all: [] }); assert.deepEqual(allFound(f, now).map((x) => x.id), ['b'], 'taken back where it was'); const r = [52, -1, 52, 0, 51, 0]; assert.deepEqual(closed(r), [...r, 52, -1]); assert.deepEqual(closed(closed(r)), closed(r));
});
test('until its new middle has been heard of, only a warning drawn over it is there', () => {
  const box = [52, -2, 52, -1, 51, -1, 51, -2], notch = [54, 0, 54, 4, 50, 4, 50, 0, 53, 2], f: Found = new Map([['50,-1.5', { at: now, all: [w('box', { areas: [closed(box)] }), w('notch', { level: 'red', areas: [notch, [10, 10, 10, 11, 9, 11]] }), w('undrawn')] }]]), ids = (lat: number, lon: number) => hereSoFar(f, { lat, lon }, now).map((x) => x.id);
  assert.deepEqual(ids(51.5, -1.5), ['box']); assert.deepEqual(ids(51.5, -.5), []); assert.deepEqual(ids(53.9, 2), ['notch']); assert.deepEqual(ids(51.5, .5), [], 'in the notch'); assert.deepEqual(ids(9.8, 10.8), ['notch'], 'its second area'); assert.deepEqual(hereSoFar(f, { lat: 51.5, lon: -1.5 }, now + 31 * 6e4), []);
});
test('an answer that couldn’t be checked all the way doesn’t take away what was known', () => {
  const f: Found = new Map(), at = { lat: 51.45, lon: -.97 }, say = (when: number, checked: boolean, ...all: Warning[]) => { heard(f, at, when, { warnings: all, checked, covered: true }); return hereSoFar(f, at, now).map((x) => x.id); };
  assert.deepEqual(say(now - 20 * 6e4, true, w('wind'), w('flood', { level: 'yellow' })), ['wind', 'flood']); assert.deepEqual(say(now - 15 * 6e4, false), ['wind', 'flood'], 'nothing could be read'); assert.deepEqual(say(now - 10 * 6e4, false, w('ice', { level: 'red' }), w('flood', { level: 'yellow', title: 'Flood warning' })), ['ice', 'wind', 'flood']); assert.equal(hereSoFar(f, at, now)[2]!.title, 'Flood warning', 'the latest of each');
  assert.deepEqual(say(now, true, w('wind')), ['wind'], 'and once it could, that’s all there is'); heard(f, at, now, { warnings: [], checked: false, covered: false }); assert.deepEqual(hereSoFar(f, at, now), []);
});
test('one whose colour or edge has changed is drawn again, and two with no id are two', () => {
  const id = (x: Partial<Warning>) => drawn(w('a', { areas: [[52, -1, 52, 0, 51, 0]], ...x })).id; assert.equal(id({}), id({ title: 'Wind' })); assert.equal(new Set([id({}), id({ level: 'red' }), id({ areas: [[52, -1, 52, 0, 51, .5]] }), id({ areas: [] })]).size, 4);
  assert.deepEqual(allFound(new Map([['1,1', { at: now, all: [w('', { title: 'Wind warning' }), w('', { title: 'Ice warning' })] }]]), now).map((x) => x.title), ['Wind warning', 'Ice warning']);
});
test('the middle is halfway up the screen, not halfway in degrees', () => {
  // (a flat map's own sums, forwards: from a middle and a height, the top and the bottom)
  const y = (lat: number) => Math.asinh(Math.tan(lat * Math.PI / 180)), lat = (n: number) => Math.atan(Math.sinh(n)) * 180 / Math.PI, half = (tall: number, zoom: number) => tall / 256 / 2 ** zoom * Math.PI;
  for (const [mid, zoom, tall] of [[51.45, 7, 640], [-33.9, 4, 900], [64.1, 6, 500], [0, 3, 700]] as const) { const m = y(mid), h = half(tall, zoom), got = middleOf({ zoom, centre: { lat: (lat(m + h) + lat(m - h)) / 2, lon: 190 } }, tall)!; assert.ok(Math.abs(got.lat - mid) < 1e-6, `${mid} came out as ${got.lat}`); assert.equal(got.lon, -170); }
  assert.equal(middleOf(null, 600), null); assert.equal(middleOf({ zoom: 7, centre: null }, 600), null);
});

/* ---- what's newer, on the map that's there ---- */
/** The map's own files, in the place of them: each notes what it's told, by the card it's in. */
const pretend = (told: Map<unknown, string[]>) => {
  const node = { textContent: '', matches: () => false }, card = () => ({ querySelector: (x: string) => x === '.radar-wrap' ? node : null }) as unknown as HTMLElement, g = globalThis as Record<string, unknown>;
  Object.assign(g, { INFLITE_RADAR: `data:text/javascript,${encodeURIComponent(`export const TEMP_STOPS = [], tint = () => [0, 0, 0], radar = (card) => ({ destroy() {}, refresh() {}, place() {}, state: () => null, mark() {}, warnings() {}, others: (all) => globalThis.toldOf.set(card, all.map((o) => o.name)) });`)}//`, toldOf: told, MutationObserver: class { observe() {} disconnect() {} },
    document: { hidden: false, addEventListener() {}, removeEventListener() {}, createElement: () => ({}), head: { appendChild: (l: { onload(): void }) => { queueMicrotask(() => l.onload()); } } } });
  return card;
};
const onIt = (...names: string[]) => ({ f: { lat: 51.45, lon: -.97, place: 'Reading', zone: 'Europe/London', now: { temp: 12 } }, u: { temp: 'c', speed: 'mph', distance: 'mi' }, warnings: [], others: names.map((label, i) => ({ label, lat: 52 + i, lon: -1, open() {} })) }) as unknown as OnMap;
test('one that’s put away as it’s being opened doesn’t take the other’s news with it, whichever of them is done last', async () => {
  const told = new Map<unknown, string[]>(), card = pretend(told), tells = { moved() {}, credits() {} }, cards = [card(), card()], done: number[] = [];
  const ends = await Promise.all(cards.map(async (c, i) => { const end = await rainMap(c, onIt('Nan’s garden'), true, tells); done.push(i); return end; }));
  const last = done.at(-1)!, other = cards[1 - last]!; try { ends[last]!(); tell(onIt('Nan’s garden', 'The lock')); assert.deepEqual(told.get(other), ['Nan’s garden', 'The lock']); } finally { ends[1 - last]!(); }
  // (and one that's gone is told nothing more)
  tell(onIt('The mill')); assert.deepEqual([...told.values()].flat().includes('The mill'), false); tell(null);
});
