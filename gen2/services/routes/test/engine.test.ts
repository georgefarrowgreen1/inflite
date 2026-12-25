// The engine on a few roads drawn by hand, where what it ought to do can be seen: what may be ridden, which way, what's told of it, and the map's own format.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Atlas, WrongMap, join, prune, readCell } from '../src/engine/cells.ts'; import { costOf, tagsOf } from '../src/engine/costs.ts'; import { isLost, through, type Through } from '../src/engine/ways.ts'; import { measured, type LonLat } from '../src/lonlat.ts'; import type { Riding } from '../src/roads.ts';
import { LANE, MAIN, STREET, TRACK, mapOf, net, type Road, type Spot } from './made.ts'; import { atlasFor } from './stand.ts';

const road: Riding = { by: 'road', rough: false }, K = 111320, X = K * Math.cos(51.45 * Math.PI / 180);
/** Metres east and north of a place near the corner of four squares, so that a way soon goes from one to another. */
const at = (x: number, y: number): LonLat => [-.25 + x / X, 51.375 + y / K], spots = (...all: [number, number, number?][]): Spot[] => all.map(([x, y, high]) => ({ at: at(x, y), ...(high !== undefined && { high }) }));
const go = async (s: Spot[], r: Road[], places: [number, number][], riding = road, bans?: [number, number][]): Promise<Through> => { const got = await through(atlasFor(mapOf(s, r, bans)), places.map(([x, y]) => at(x, y)), riding, 250); assert.ok(!isLost(got), JSON.stringify(got)); return got; };
/** The corners it went by, as they're numbered in `s`. */
const by = (s: Spot[], got: Through) => s.flatMap((p, i) => { const n = got.coords.findIndex((c) => Math.hypot((c[0] - p.at[0]) * X, (c[1] - p.at[1]) * K) < 1); return n < 0 ? [] : [[n, i] as const]; }).sort((a, b) => a[0] - b[0]).map(([, i]) => i);

/* a ladder: 0–1–2 along the south, 3–4–5 along the north, a rung between each pair */
const LADDER = spots([-1000, 0], [0, 0], [1000, 0], [-1000, 800], [0, 800], [1000, 800]), rungs = (south = LANE, north = LANE, more: Partial<Road> = {}): Road[] => [{ a: 0, b: 1, is: LANE }, { a: 1, b: 2, is: south, ...more }, { a: 3, b: 4, is: north }, { a: 4, b: 5, is: north }, { a: 0, b: 3, is: LANE }, { a: 1, b: 4, is: LANE }, { a: 2, b: 5, is: LANE }], ENDS: [number, number][] = [[-1000, 0], [1000, 0]];

test('the shortest, over two squares, and drawn to the metre', async () => {
  const got = await go(LADDER, rungs(), ENDS); assert.deepEqual(by(LADDER, got), [0, 1, 2]); assert.ok(Math.abs(measured(got.coords).metres - 2000) < 5); assert.deepEqual(got.rows.map(([m, is]) => [Math.round(m / 10) * 10, is]), [[2000, LANE]]); assert.deepEqual(got.stops, [0, got.coords.length - 1]); assert.deepEqual(got.off.map(Math.round), [0, 0]); assert.deepEqual(got.turns, []);
});
test('never the wrong way along a one-way road, and the right way along it', async () => {
  // (the two ways round are as long, and one has fewer corners)
  const against = rungs(LANE, LANE, { a: 2, b: 1, one: true }); assert.deepEqual(by(LADDER, await go(LADDER, against, ENDS)), [0, 3, 4, 5, 2]); assert.deepEqual(by(LADDER, await go(LADDER, against, ENDS.toReversed())), [2, 1, 0]);
});
test('a turn that’s banned isn’t made, and the same roads the other way are all right', async () => {
  const banned: [number, number][] = [[0, 1]], got = await go(LADDER, rungs(), ENDS, road, banned); assert.deepEqual(by(LADDER, got), [0, 3, 4, 5, 2]); assert.deepEqual(by(LADDER, await go(LADDER, rungs(), ENDS.toReversed(), road, banned)), [2, 1, 0]);
});
test('a road bike keeps off tracks unless they’re all right with it, and a busy road’s gone round', async () => {
  assert.deepEqual(by(LADDER, await go(LADDER, rungs(TRACK), ENDS)), [0, 3, 4, 5, 2]); const only: Road[] = [{ a: 0, b: 1, is: LANE }, { a: 1, b: 2, is: TRACK }], lost = await through(atlasFor(mapOf(LADDER, only)), ENDS.map(([x, y]) => at(x, y)), road, 250); assert.ok(isLost(lost)); assert.deepEqual(by(LADDER, await go(LADDER, only, ENDS, { by: 'road', rough: true })), [0, 1, 2]);
  assert.deepEqual(by(LADDER, await go(LADDER, rungs(`${MAIN.replace('=6', '=7')}`), ENDS, { by: 'quiet', rough: false })), [0, 3, 4, 5, 2]); assert.deepEqual(by(LADDER, await go(LADDER, rungs(STREET), ENDS, { by: 'gravel', rough: false })), [0, 1, 2]);
});
test('which place is wrong: one with no road near it, or none it can be got to', async () => {
  const ask = (r: Road[], places: [number, number][], s = LADDER) => through(atlasFor(mapOf(s, r)), places.map(([x, y]) => at(x, y)), road, 250); assert.deepEqual(await ask(rungs(), [[-1000, 0], [0, 0], [1000, 1500]]), { lost: 'road', place: 2 });
  const island = [...LADDER, ...spots([6000, 0], [8000, 0])], more: Road[] = [...rungs(), { a: 6, b: 7, is: LANE }]; assert.deepEqual(await ask(more, [[-1000, 0], [1000, 0], [7000, 0]], island), { lost: 'way', place: 2 }); assert.deepEqual(await ask(more, [[7000, 0], [1000, 0]], island), { lost: 'way', place: 1 });
  // (nearer to a drive that joins nothing than to the road by it)
  const drive = [...LADDER, ...spots([950, -100], [1200, -100])]; assert.ok(!isLost(await ask([...rungs(), { a: 6, b: 7, is: LANE }], [[-1000, 0], [1000, -90]], drive)));
});
test('left, right, and nothing said of a bend', async () => {
  const s = spots([0, 0], [1000, 0], [1000, 1000], [2000, 1000], [1000, -1000], [1000, 2000], [2000, 2000]), r: Road[] = [{ a: 0, b: 1, is: LANE }, { a: 1, b: 2, is: LANE }, { a: 2, b: 3, is: LANE }, { a: 1, b: 4, is: LANE }, { a: 2, b: 5, is: LANE }, { a: 3, b: 6, is: LANE }], got = await go(s, r, [[0, 0], [2000, 2000]]);
  assert.deepEqual(by(s, got).slice(0, 2), [0, 1]); const said = got.turns.map(([i, way]) => [by(s, { ...got, coords: [got.coords[i]!] })[0], way]); if (by(s, got).includes(3)) assert.deepEqual(said, [[1, 'left'], [2, 'right']], 'and at 3 there’s only one way to go'); else assert.deepEqual(said, [[1, 'left']]);
});
test('places in order, there and back, each where it’s passed; and turning round is said', async () => {
  const got = await go(LADDER, [{ a: 0, b: 1, is: LANE }, { a: 1, b: 2, is: LANE }], [[-1000, 0], [500, 60], [-500, 0]]); assert.equal(got.stops.length, 3); assert.deepEqual(got.stops, [...got.stops].sort((a, b) => a - b)); assert.equal(got.stops.at(-1), got.coords.length - 1); assert.deepEqual(got.off.map((x) => Math.round(x / 10) * 10), [0, 60, 0]); assert.ok(Math.abs(measured(got.coords).metres - 2500) < 20); assert.ok(got.turns.some(([, way]) => way === 'back'));
});
test('hills cost, and the heights come out as they were', async () => {
  const s = spots([-1000, 0, 20], [0, 0, 150], [1000, 0, 20], [-1000, 800, 20], [0, 800, 20], [1000, 800, 20]), got = await go(s, rungs(), ENDS); assert.deepEqual(by(s, got), [0, 3, 4, 5, 2]); const over = await go(s, [{ a: 0, b: 1, is: LANE }, { a: 1, b: 2, is: LANE }], ENDS); assert.equal(Math.max(...over.coords.map((c) => c[2]!)), 150); assert.equal(measured(over.coords).ascent, 130);
});
test('what may never be ridden, on each bike', () => {
  const cost = (is: string, by: Riding['by'], rough = false) => costOf(tagsOf(is), { by, rough }); for (const by of ['road', 'quiet', 'gravel', 'mtb'] as const) assert.equal(cost('highway=track surface=gravel smoothness=impassable', by, true), Infinity);
  assert.equal(cost('highway=path mtb:scale=3', 'mtb'), Infinity); assert.equal(cost('highway=path mtb:scale=2', 'gravel'), Infinity); assert.equal(cost('highway=path surface=asphalt bicycle=mtb', 'road', true), Infinity); assert.equal(cost(TRACK, 'quiet'), Infinity); assert.ok(cost(TRACK, 'quiet', true) < Infinity); assert.ok(cost(MAIN, 'quiet') > 3 * cost(LANE, 'quiet')); assert.ok(cost(LANE, 'mtb') > cost(TRACK, 'mtb')); for (const by of ['road', 'quiet'] as const) for (const is of [LANE, STREET, MAIN]) assert.ok(cost(is, by) >= .9, 'the search counts on it');
});

/* ---- the map itself ---- */
test('a file that isn’t a square of the map, or not all of it, is said to be', async () => {
  const [name, b] = [...mapOf(LADDER, rungs())].find(([n]) => n.endsWith('.bin'))!; assert.equal(`${readCell(b).id}.bin`, name); for (const bad of [new ArrayBuffer(0), new ArrayBuffer(64), new TextEncoder().encode('<h1>oops</h1>'.repeat(9)).buffer]) assert.throws(() => readCell(bad), WrongMap); assert.throws(() => readCell(b.slice(0, -4))); const longer = new Uint8Array(b.byteLength + 4); longer.set(new Uint8Array(b)); assert.throws(() => readCell(longer.buffer), WrongMap); await assert.rejects(new Atlas(async () => null).kinds(), WrongMap);
});
test('cut down to what can be used, it’s the same map: dead ends go, and every road still knows its way back', async () => {
  const files = net([-.25, 51.375], .06, .04), a = atlasFor(files), ids = [...files.keys()].filter((n) => n.endsWith('.bin')).map((n) => parseInt(n, 10)); assert.ok(ids.length >= 4); const cells = await a.cells(ids), kinds = await a.kinds(), cut = join(cells.map((c) => prune(c, (k) => kinds[k] === TRACK, new Set(ids), undefined, () => true))), all = join(cells);
  assert.ok(cut.roads < all.roads); assert.ok(cut.roads > all.roads / 2); for (const r of [all, cut]) for (let i = 0; i < r.roads; i++) { const t = r.twin[i]!; if (t >= 0) { assert.equal(r.twin[t], i); assert.equal(r.metres[t], r.metres[i]); assert.equal(r.up[t], r.down[i]); } } for (let n = 0; n < cut.nodes; n++) { let ways = 0; for (let i = cut.first[n]!; i < cut.first[n + 1]!; i++) { assert.notEqual(kinds[cut.kind[i]!], TRACK); if (cut.to[i]! >= 0) ways++; } assert.ok(ways >= 1); }
});
test('squares used last are kept, and only as many as there’s room for', async () => { const files = net([-.25, 51.375], .3, .16), got: string[] = [], ids = [...files.keys()].filter((n) => n.endsWith('.bin')).map((n) => parseInt(n, 10)), size = files.get(`${ids[0]}.bin`)!.byteLength, a = new Atlas(async (n) => { got.push(n); return files.get(n)?.slice(0) ?? null; }, size * 2.5); await a.cells([ids[0]!]); await a.cells([ids[0]!]); assert.equal(got.length, 1); await a.cells(ids); got.length = 0; await a.cells([ids.at(-1)!]); assert.equal(got.length, 0); await a.cells([ids[0]!]); assert.equal(got.length, 1); a.forget(); await a.cells([ids.at(-1)!]); assert.equal(got.length, 2); });
