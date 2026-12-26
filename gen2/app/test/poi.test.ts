// Places to stop beside a route, read out of the map's own squares.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Line } from '@inflite/fit/route/line.ts';
import { placesBy, placesIn } from '../src/parts/map/poi.ts'; import { squareAt } from '../src/parts/map/tiles.ts'; import { poiTile, type Place } from './poi-tile.ts';

const at = (lat: number, lon: number, cls: string, subclass?: string, name?: string, en?: string): Place => ({ lat, lon, class: cls, subclass, name, en }), squareOf = (p: { lat: number; lon: number }) => `14/${squareAt(p.lat, p.lon).map(Math.floor).join('/')}`;
const line: Line = [[52, -1], [52, -.9]], way = { line, distance: 6846 }, from = (all: Place[]) => async (path: string) => poiTile(path.slice(1), all).buffer as ArrayBuffer;

test('each kind by its own words, and nothing that only sounds like one', () => {
  const kinds: [string, string | undefined, string | null][] = [['cafe', 'cafe', 'cafe'], ['ice_cream', 'ice_cream', 'cafe'], ['bakery', 'bakery', 'cafe'], ['beer', 'pub', 'pub'], ['bar', 'bar', 'pub'], ['bar', 'nightclub', null], ['grocery', 'supermarket', 'shop'], ['grocery', 'department_store', null], ['shop', 'convenience', 'shop'], ['shop', 'newsagent', 'shop'], ['shop', 'kiosk', 'shop'], ['shop', 'clothes', null], ['drinking_water', 'drinking_water', 'water'], ['toilets', 'toilets', 'toilet'], ['bicycle', 'bicycle', 'bike'], ['bicycle_parking', 'bicycle_parking', null], ['bicycle', 'bicycle_rental', null], ['railway', 'station', 'station'], ['railway', 'halt', 'station'], ['railway', 'subway', null], ['bus', 'bus_station', null], ['fuel', 'fuel', null], ['restaurant', undefined, null]];
  const all = kinds.map(([c, s], i) => at(52.001 + i * 1e-4, -.99, c, s, `n${i}`)), got = placesIn(poiTile(squareOf(all[0]!), all), squareOf(all[0]!)); for (const [i, [c, s, want]] of kinds.entries()) assert.equal(got.find((g) => g.label === `n${i}`)?.kind ?? null, want, `${c} ${s}`);
  const one = got.find((g) => g.label === 'n0')!; assert.ok(Math.abs(one.lat - 52.001) < 1e-5 && Math.abs(one.lon + .99) < 1e-5);
});
test('its name is the one they’d know it by, tidied; with none it has none; and one over the edge is the next square’s', () => {
  const p = at(52.001, -.99, 'cafe', 'cafe', 'Caffè  del\u202e Mare', 'Sea Café'), q = at(52.001, -.989, 'cafe', 'cafe', 'Caffè  del\u202e Mare'), r = at(52.001, -.9888, 'toilets', 'toilets'), got = placesIn(poiTile(squareOf(p), [p, q, r]), squareOf(p)); assert.deepEqual(got.map((g) => g.label), ['Sea Café', 'Caffè del Mare', undefined]);
  const [x, y] = squareAt(52, -.99).map(Math.floor) as [number, number], all = Array.from({ length: 60 }, (_, i) => at(52.001, -1 + i * .001, 'cafe', 'cafe', `c${i}`)), a = placesIn(poiTile(`14/${x}/${y}`, all, true), `14/${x}/${y}`), b = placesIn(poiTile(`14/${x + 1}/${y}`, all, true), `14/${x + 1}/${y}`); assert.equal(a.filter((g) => b.some((h) => h.label === g.label)).length, 0); assert.ok(a.length > 5 && b.length > 5);
});
test('a square that can’t be read is nothing, never a page that stops', () => {
  const p = at(52.001, -.99, 'cafe', 'cafe', 'The Mill'), whole = poiTile(squareOf(p), [p]); assert.deepEqual(placesIn(new Uint8Array(0), '14/1/1'), []); assert.throws(() => placesIn(whole.slice(0, whole.length - 7), squareOf(p))); assert.throws(() => placesIn(Uint8Array.from([26, 255, 255, 255, 255, 15, 1]), '14/1/1')); assert.throws(() => placesIn(new TextEncoder().encode('<!doctype html><html>'), '14/1/1'));
});
test('those within 300 m, in the order they come, with how far along and how far off', async () => {
  const all = [at(52.0007, -.92, 'beer', 'pub', 'The Plough'), at(52.0036, -.95, 'cafe', 'cafe', 'Too far'), at(51.9995, -.98, 'cafe', 'cafe', 'The Mill'), at(52, -.96, 'drinking_water')], { found, missed } = await placesBy(way, { piece: from(all) });
  assert.equal(missed, false); assert.deepEqual(found.map((f) => f.label ?? f.kind), ['The Mill', 'water', 'The Plough']); const [mill, tap] = found; assert.ok(Math.abs(mill!.at - 1369) < 10, String(mill!.at)); assert.ok(Math.abs(mill!.off - 56) < 4); assert.ok(tap!.off < 2);
  // (by the route's own count of itself, which may not be the line's)
  assert.ok(Math.abs((await placesBy({ line, distance: 13_692 }, { piece: from(all) })).found[0]!.at - 2738) < 20);
});
test('there and back is said the first time by; the same place mapped twice is one', async () => {
  const back: Line = [[52, -1], [52, -.9], [52.00005, -1]], all = [at(52.0004, -.98, 'cafe', 'cafe', 'The Mill'), at(52.0005, -.9801, 'cafe', 'cafe', 'the mill'), at(52.0004, -.95, 'cafe', 'cafe', 'The Mill'), at(52, -.93, 'toilets'), at(52.0001, -.9301, 'toilets')], { found } = await placesBy({ line: back, distance: 13_692 }, { piece: from(all) });
  assert.deepEqual(found.map((f) => Math.round(f.at / 100)), [14, 34, 48]);
});
test('four squares at a time, saying how it’s going; one that doesn’t come is said to be missed, and none is why', async () => {
  const told: number[] = []; let open = 0, most = 0, n = 0; const all = [at(52, -.98, 'cafe', 'cafe', 'The Mill')], piece = async (path: string) => { most = Math.max(most, ++open); await new Promise((r) => setTimeout(r, 2)); open--; if (++n === 5) throw new Error('lost'); return from(all)(path); }, long: Line = [[52, -1], [52, 0]];
  const got = await placesBy({ line: long, distance: 68_460 }, { piece, told: (x) => told.push(x) }); assert.deepEqual([got.missed, got.lost], [true, true]); assert.ok(most > 1 && most <= 4); assert.ok(told.every((x, i) => !i || x > told[i - 1]!) && told.at(-1) === 1); assert.equal(got.found.length, 1);
  await assert.rejects(placesBy(way, { piece: async () => { throw new TypeError('Failed to fetch'); } }), { code: 'offline' }); await assert.rejects(placesBy(way, { piece: async () => { throw Object.assign(new Error('503'), { status: 503 }); } }), { code: 'source_down' }); assert.deepEqual(await placesBy(way, { piece: async () => { throw Object.assign(new Error('404'), { status: 404 }); } }), { found: [], missed: false, lost: false }, 'nothing there is nothing there');
});
test('a very long ride is looked along here and there, 160 squares at most, and says so', async () => {
  const seen = new Set<string>(), long: Line = [[50, -3], [57, -3]], got = await placesBy({ line: long, distance: 778_000 }, { piece: async (p) => { seen.add(p); return from([])(p); } }); assert.deepEqual([got.missed, got.lost], [true, false]); assert.ok(seen.size <= 160 && seen.size > 120, String(seen.size)); const stop = new AbortController(); let n = 0; await assert.rejects(placesBy({ line: long, distance: 778_000 }, { piece: async (p) => { if (++n === 6) stop.abort(); return from([])(p); }, signal: stop.signal })); assert.ok(n < 12);
});
