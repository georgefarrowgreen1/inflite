// The map of a route kept on this device: which squares, how much, what goes to make room, and what's left when it's stopped, loses its connection or is taken off.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { caches as pretend, had } from './caches.ts'; Object.assign(globalThis, { caches: pretend });
import type { Line } from '@inflite/fit/route/line.ts';
import { squareAt, squaresBy, placeAt } from '../src/parts/map/tiles.ts';
const { forgetMaps, lacks, mapsFor, mapsHere, openMaps, planOf } = await import('../src/parts/map/kept.ts');

const loop = (km: number, lat = 52, lon = -1): Line => { const r = km / 2 / Math.PI / 1.02; return Array.from({ length: 181 }, (_, i) => { const t = i / 180 * 2 * Math.PI, w = 1 + .1 * Math.sin(5 * t); return [lat + r * w * Math.sin(t) / 111.2, lon + r * w * Math.cos(t) / 111.2 / Math.cos(lat * Math.PI / 180)]; }); };
const MB = 1e6, DAY = 864e5, names = () => [...had.get('inflite-maps')?.keys() ?? []], squares = () => names().filter((n) => /kept\/\d+\//.test(n)).map((n) => n.slice('https://maps.kept/'.length)), row = (id: string) => names().includes(`https://maps.kept/route/${id}`);

/** A device, and an internet that answers when it's let. */
function device({ size = 1000, asked = [] as string[] } = {}) {
  const d = { size, now: Date.UTC(2026, 8, 3, 9), on: true, got: [] as string[], files: [] as string[], most: 0, open: 0, said: [] as string[], persisted: 0, asked, account: 'acc_maya', wait: null as Promise<void> | null, wrong: null as ((path: string) => Error | null) | null };
  const maps = mapsHere({ account: () => d.account, now: () => d.now, say: (t) => { d.said.push(t); }, persist: () => { d.persisted++; }, told: () => {}, pause: async () => {}, lock: (() => { const last = new Map<string, Promise<unknown>>(); return <T>(name: string, go: () => Promise<T>) => { const p = (last.get(name) ?? Promise.resolve()).then(go, go); last.set(name, p.catch(() => {})); return p; }; })(),
    asked: { get: async () => d.asked, set: async (ids) => { d.asked = ids; } },
    file: async (path) => { if (!d.on) throw new TypeError('Failed to fetch'); d.files.push(path); return new Response('engine'); },
    piece: async (path) => { const here = await pretend.match(`https://maps.kept${path}`, { cacheName: 'inflite-maps' }); if (here) return here.arrayBuffer(); d.open++; d.most = Math.max(d.most, d.open); try { await d.wait; await new Promise((r) => setImmediate(r)); if (!d.on) throw new TypeError('Failed to fetch'); const e = d.wrong?.(path); if (e) throw e; d.got.push(path); return new ArrayBuffer(path.startsWith('/fonts/') ? 100 : d.size); } finally { d.open--; } } });
  return Object.assign(d, { maps });
}
beforeEach(() => { had.clear(); });

test('the squares a line goes by: every one it’s within so far of, at each zoom, and none far off', () => {
  const [x, y] = squareAt(51.2542, -.3107); assert.deepEqual([Math.floor(x), Math.floor(y)], [8177, 5466]); const [lat, lon] = placeAt(x, y); assert.ok(Math.abs(lat - 51.2542) < 1e-9 && Math.abs(lon + .3107) < 1e-9);
  const line = loop(33), near = new Set(squaresBy(line, 500)); for (const [a, b] of line) for (const [u, v] of [[0, 0], [.0044, 0], [-.0044, 0], [0, .007], [0, -.007]] as const) { const [i, j] = squareAt(a + u, b + v); assert.ok(near.has(`14/${Math.floor(i)}/${Math.floor(j)}`)); }
  for (const s of near) { const [, i, j] = s.split('/').map(Number) as [number, number, number], [c, e] = placeAt(i + .5, j + .5); assert.ok(line.some(([a, b]) => Math.hypot((a - c) * 111, (b - e) * 68) < 3), `${s} is by it`); }
  // (a long straight has nothing between its ends, and one over the date line is on both sides of it)
  assert.ok(squaresBy([[52, -1], [52, 0]], 500).length >= 46); assert.deepEqual(new Set(squaresBy([[0, 179.99], [0, -179.99]], 300).map((s) => s.split('/')[1])), new Set(['16383', '0']));
});
test('what’s to be kept: from zoom 6, wide ones first, at most 600; a long one stops at 13, and one that’s too long isn’t', () => {
  const short = planOf(loop(33)); assert.ok(short); assert.equal(short.to, 14); const zooms = short.tiles.map((t) => Number(t.split('/')[0])); assert.equal(Math.min(...zooms), 6); assert.deepEqual(zooms, [...zooms].sort((a, b) => a - b)); assert.equal(new Set(short.tiles).size, short.tiles.length); assert.ok(short.about > 4 * MB && short.about < 9 * MB, String(short.about));
  const day = planOf(loop(145))!; assert.equal(day.to, 14); assert.ok(day.about > 15 * MB && day.about < 32 * MB, String(day.about)); const long = planOf(loop(300))!; assert.equal(long.to, 13); assert.ok(long.tiles.length <= 600); assert.ok(long.tiles.every((t) => !t.startsWith('14/'))); assert.equal(planOf(loop(2000)), null); assert.equal(planOf([]), null);
});
test('kept: the land, what draws it and its letters, four at a time; it says how far it’s got, and it’s there when it’s looked for again', async () => {
  const d = device(), line = loop(20), want = planOf(line)!.tiles, seen: number[] = []; const stop = d.maps.going.subscribe((g) => { const x = g.get('r1'); if (x) seen.push(x.done); });
  assert.equal(await d.maps.keep('r1', 'Harcourt loop', line), true); stop(); assert.deepEqual(new Set(squares()), new Set(want)); assert.ok(d.most > 1 && d.most <= 4, `${d.most} at once`); assert.equal(d.persisted, 1); assert.equal(d.files.length, 4); assert.ok(d.files.every((f) => f.includes('/vendor/maplibre-gl'))); assert.ok(names().some((n) => n.includes('/fonts/Noto%20Sans%20Regular/0-255.pbf')));
  assert.ok(seen.length > 5 && seen.every((n, i) => !i || n >= seen[i - 1]!) && seen.at(-1)! <= 1); assert.equal(d.maps.going.peek().size, 0); const r = d.maps.rows.peek()!.get('r1')!; assert.equal(r.whole, true); assert.equal(r.size, want.length * 1000); assert.equal(r.to, 14); assert.equal(r.title, 'Harcourt loop'); assert.equal(r.day, d.now); assert.deepEqual(d.asked, ['r1']);
  const again = device({ asked: d.asked }); assert.equal(again.maps.rows.peek(), null); await again.maps.look(); assert.deepEqual(again.maps.rows.peek()!.get('r1'), r); assert.equal(again.maps.gone.peek().size, 0); await again.maps.keep('r2', 'Another', line); assert.equal(again.got.filter((p) => !p.startsWith('/fonts')).length, 0, 'what another has kept isn’t fetched twice'); assert.equal(again.files.length, 0);
});
test('taken off: what another uses stays, and with the last one everything goes', async () => {
  const d = device(), a = loop(20), b = loop(20, 52, -.98); await d.maps.keep('a', 'A', a); await d.maps.keep('b', 'B', b); const both = planOf(b)!.tiles; assert.ok(both.some((t) => planOf(a)!.tiles.includes(t)) && planOf(a)!.tiles.some((t) => !both.includes(t)));
  assert.equal(d.maps.size.peek() < d.maps.rows.peek()!.get('a')!.size + d.maps.rows.peek()!.get('b')!.size, true, 'what they share is counted once'); await d.maps.takeOff('a'); assert.deepEqual(new Set(squares()), new Set(both)); assert.equal(row('a'), false); assert.deepEqual([...d.maps.rows.peek()!.keys()], ['b']); assert.deepEqual(d.asked, ['b']); assert.equal(d.maps.gone.peek().size, 0);
  await d.maps.takeOff('b'); assert.equal(had.has('inflite-maps'), false); assert.deepEqual(d.asked, []);
});
test('stopped: only what it brought goes, nothing of anyone else’s, and it isn’t called gone', async () => {
  const d = device(), a = loop(20); await d.maps.keep('a', 'A', a); let free = () => {}; const p = d.maps.keep('b', 'B', loop(40)); while (squares().length < planOf(a)!.tiles.length + 6) await new Promise((r) => setImmediate(r)); d.wait = new Promise((r) => { free = r; }); d.maps.stop('b'); assert.equal(d.maps.going.peek().has('b'), false, 'at once'); free(); assert.equal(await p, false);
  assert.deepEqual(new Set(squares()), new Set(planOf(a)!.tiles)); assert.equal(row('b'), false); assert.deepEqual(d.asked, ['a']); assert.deepEqual(d.maps.gone.peek(), new Set()); const one = device(), q = one.maps.keep('c', 'C', a); one.maps.stop('c'); await q; assert.equal(row('c'), false);
});
test('stopped and asked for again at once: what the first takes back isn’t the second’s, and nothing’s left when both are stopped', async () => {
  const d = device(), line = loop(20), p = d.maps.keep('a', 'A', line); while (squares().length < 6) await new Promise((r) => setImmediate(r)); d.maps.stop('a'); const q = d.maps.keep('a', 'A', line); assert.equal(await p, false); assert.equal(await q, true); assert.deepEqual(new Set(squares()), new Set(planOf(line)!.tiles)); assert.ok(row('a')); assert.deepEqual(d.asked, ['a']); await d.maps.takeOff('a');
  const r = d.maps.keep('b', 'B', line); while (squares().length < 6) await new Promise((x) => setImmediate(x)); d.maps.stop('b'); const s = d.maps.keep('b', 'B', line); d.maps.stop('b'); await Promise.all([r, s]); assert.equal(had.has('inflite-maps'), false); assert.deepEqual(d.asked, []); assert.equal(d.maps.going.peek().size, 0);
});
test('a lost connection leaves what came, says so, and it goes on from there: by itself once there’s one, or when it’s asked', async () => {
  const d = device(), line = loop(20), all = planOf(line)!.tiles.length, p = d.maps.keep('a', 'A', line); while (squares().length < 8) await new Promise((r) => setImmediate(r)); d.on = false; assert.equal(await p, false); const left = squares().length; assert.ok(left >= 8 && left < all); assert.equal(d.maps.rows.peek()!.get('a')!.whole, false); assert.equal(d.maps.going.peek().get('a')?.error, 'offline'); assert.deepEqual(d.maps.ready.peek(), new Map(), 'half a map isn’t one to rely on');
  const later = device({ asked: d.asked }); await later.maps.look(); assert.equal(later.maps.rows.peek()!.get('a')!.whole, false); assert.equal(later.maps.going.peek().size, 0); assert.equal(later.maps.gone.peek().size, 0);
  d.on = true; d.got = []; await d.maps.back(); assert.equal(d.maps.rows.peek()!.get('a')!.whole, true); assert.equal(d.got.filter((x) => !x.startsWith('/fonts')).length, all - left); assert.equal(d.maps.rows.peek()!.get('a')!.size, all * 1000); assert.deepEqual([...d.maps.ready.peek()], [['a', { to: 14 }]]);
});
test('one piece that isn’t there is only missing; when the map isn’t answering it’s tried again, then said', async () => {
  const d = device(), line = loop(20), all = planOf(line)!.tiles, bad = (status: number) => Object.assign(new Error(String(status)), { status }); d.wrong = (p) => p === `/${all[5]}` ? bad(404) : null; assert.equal(await d.maps.keep('a', 'A', line), true); assert.equal(squares().length, all.length - 1);
  let n = 0; d.wrong = (p) => !p.startsWith('/fonts') && !n++ ? bad(503) : null; assert.equal(await d.maps.keep('b', 'B', loop(20, 53)), true, 'once is nothing'); d.wrong = () => bad(503); assert.equal(await d.maps.keep('c', 'C', loop(20, 54)), false); assert.equal(d.maps.going.peek().get('c')?.error, 'down'); d.wrong = null; assert.equal(await d.maps.keep('c', 'C', loop(20, 54)), true); assert.equal(d.maps.going.peek().size, 0);
});
test('no room on the device: it says so and takes back what it brought', async () => {
  const d = device(), a = loop(20); await d.maps.keep('a', 'A', a); const c = await pretend.open('inflite-maps'), real = pretend.open; let n = 0; pretend.open = async () => ({ ...c, put: async (r: string, x: Response) => { if (/\/14\//.test(r) && ++n > 5) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); return c.put(r, x); } });
  try { assert.equal(await d.maps.keep('b', 'B', loop(20, 53)), false); } finally { pretend.open = real; } assert.equal(d.maps.going.peek().get('b')?.error, 'full'); assert.deepEqual(new Set(squares()), new Set(planOf(a)!.tiles)); assert.equal(row('b'), false); d.maps.clear('b'); assert.equal(d.maps.going.peek().size, 0);
});
test('50 MB for one: past that its closest squares go, and it’s kept to 13', async () => {
  const line = loop(60), p = planOf(line)!, wide = p.tiles.filter((t) => !t.startsWith('14/')), d = device({ size: Math.ceil(50 * MB / (wide.length + 20)) }); assert.equal(await d.maps.keep('a', 'A', line), true); const r = d.maps.rows.peek()!.get('a')!; assert.equal(r.to, 13); assert.deepEqual(new Set(squares()), new Set(wide)); assert.ok(r.size <= 50 * MB); assert.deepEqual([...d.maps.ready.peek()], [['a', { to: 13 }]]);
});
test('200 MB in all: the one that’s gone longest without being used goes first, it’s said, and its page says it isn’t here any more', async () => {
  const d = device(), put = async (id: string, lat: number) => { d.now += DAY; d.size = Math.floor(45 * MB / planOf(loop(20, lat))!.tiles.length); await d.maps.keep(id, `Route ${id}`, loop(20, lat)); }; for (const [i, id] of ['a', 'b', 'c', 'd'].entries()) await put(id, 40 + i * 4); assert.equal(d.maps.rows.peek()!.size, 4); d.now += DAY; await d.maps.used('a');
  assert.deepEqual(d.maps.toMakeRoom('e', 45 * MB).map((r) => r.id), ['b']); assert.deepEqual(d.maps.toMakeRoom('e', 5 * MB), []); await put('e', 60); assert.deepEqual([...d.maps.rows.peek()!.keys()].sort(), ['a', 'c', 'd', 'e']); assert.deepEqual([...d.maps.gone.peek()], ['b']); assert.equal(d.said.at(-1), 'The map of “Route e” is on this device. “Route b” came off to make room'); assert.equal(d.said[0], 'The map of “Route a” is on this device'); assert.equal(squares().some((t) => planOf(loop(20, 44))!.tiles.slice(20).includes(t)), false);
  const again = device({ asked: d.asked }); await again.maps.look(); assert.deepEqual([...again.maps.gone.peek()], ['b']); await again.maps.takeOff('b'); assert.equal(again.maps.gone.peek().size, 0); had.clear(); const bare = device({ asked: again.asked }); await bare.maps.look(); assert.deepEqual([...bare.maps.gone.peek()].sort(), ['a', 'c', 'd', 'e'], 'the browser may have cleared them all');
});
test('after 90 days it offers to fetch it afresh: the new in place of the old, which stays if it can’t be had', async () => {
  const d = device(), line = loop(20), all = planOf(line)!.tiles; await d.maps.keep('a', 'A', line); assert.equal(d.maps.old('a'), false); d.now += 91 * DAY; assert.equal(d.maps.old('a'), true); d.got = []; d.on = false; assert.equal(await d.maps.keep('a', 'A', line), false); assert.equal(d.maps.rows.peek()!.get('a')!.whole, true); assert.equal(squares().length, all.length); assert.deepEqual([...d.maps.ready.peek().keys()], ['a']);
  d.on = true; d.size = 2000; assert.equal(await d.maps.keep('a', 'A', line), true); assert.equal(d.got.filter((p) => !p.startsWith('/fonts')).length, all.length); assert.equal(d.maps.rows.peek()!.get('a')!.size, all.length * 2000); assert.equal(d.maps.old('a'), false);
  d.now += 91 * DAY; const p = d.maps.keep('a', 'A', line); await new Promise((r) => setTimeout(r, 5)); d.maps.stop('a'); await p; assert.equal(squares().length, all.length, 'stopping leaves the map that was there'); assert.deepEqual([...d.maps.ready.peek().keys()], ['a']);
});
test('a route that’s been changed: its map says it lacks some, only that’s fetched, and what it no longer goes by is let go of', async () => {
  const d = device(), a = loop(20), b = loop(20, 52, -.98), of = (l: Line) => planOf(l)!, now = () => d.maps.rows.peek()!.get('a')!; await d.maps.keep('a', 'A', a); const day = now().day; assert.equal(lacks(now(), of(a)), false); assert.equal(lacks(now(), of(b)), true); d.now += DAY; d.got = []; assert.equal(await d.maps.keep('a', 'A', b), true);
  assert.deepEqual(new Set(d.got.filter((p) => !p.startsWith('/fonts')).map((p) => p.slice(1))), new Set(of(b).tiles.filter((t) => !of(a).tiles.includes(t)))); assert.deepEqual(new Set(squares()), new Set(of(b).tiles)); assert.equal(lacks(now(), of(b)), false); assert.equal(now().day, day, 'most of it is as old as it was');
  // (stopped half way, what was here still is, and nothing's left over)
  const p = d.maps.keep('a', 'A', loop(40)); while (squares().length < of(b).tiles.length + 5) await new Promise((r) => setImmediate(r)); d.maps.stop('a'); await p; assert.deepEqual(new Set(squares()), new Set(of(b).tiles)); assert.equal(now().whole, true); assert.deepEqual([...d.maps.ready.peek().keys()], ['a']);
  // (and one that had only half come when the route was changed)
  await d.maps.takeOff('a'); const q = d.maps.keep('a', 'A', a); while (squares().length < of(a).tiles.length - 6) await new Promise((r) => setImmediate(r)); d.on = false; assert.equal(await q, false); d.on = true; assert.equal(await d.maps.keep('a', 'A', loop(20, 53)), true); assert.deepEqual(new Set(squares()), new Set(of(loop(20, 53)).tiles));
});
test('one kept to 13 for its size doesn’t lack its closest squares', async () => { const line = loop(60), p = planOf(line)!, d = device({ size: Math.ceil(50 * MB / (p.tiles.filter((t) => !t.startsWith('14/')).length + 20)) }); await d.maps.keep('a', 'A', line); assert.equal(lacks(d.maps.rows.peek()!.get('a')!, p), false); });
test('some of a map went, by the browser’s doing or a page shut while it was had afresh: it says so, and only that’s fetched', async () => {
  const d = device(), line = loop(20), plan = planOf(line)!; await d.maps.keep('a', 'A', line); const c = await pretend.open('inflite-maps'), lost = plan.tiles.slice(-3); for (const t of lost) await c.delete(`https://maps.kept/${t}`); const again = device({ asked: d.asked }), row = () => again.maps.rows.peek()!.get('a')!; await again.maps.look(); assert.equal(lacks(row(), plan), true); assert.deepEqual([...again.maps.ready.peek().keys()], ['a'], 'the rest is still worth drawing');
  assert.equal(await again.maps.keep('a', 'A', line), true); assert.deepEqual(again.got.filter((p) => !p.startsWith('/fonts')).sort(), lost.map((t) => `/${t}`).sort()); assert.equal(lacks(row(), plan), false); assert.equal('short' in JSON.parse(await (await c.match('https://maps.kept/route/a'))!.text()), false);
});
test('taken off while it’s being had afresh, and while another comes in: nothing’s left of the first, and nothing’s missing from the second', async () => {
  const d = device(), a = loop(20), b = loop(20, 52, -.98), far = loop(20, 57); await d.maps.keep('f', 'F', far); await d.maps.keep('a', 'A', a); d.now += 91 * DAY; let free = () => {}; d.wait = new Promise((r) => { free = r; }); const p = d.maps.keep('a', 'A', a); while (d.open < 4) await new Promise((r) => setImmediate(r)); const off = d.maps.takeOff('a'); free(); await Promise.all([p, off]); assert.deepEqual(new Set(squares()), new Set(planOf(far)!.tiles)); assert.equal(row('a'), false);
  d.wait = null; for (let n = 0; n < 12; n++) { await d.maps.keep('a', 'A', a); const q = d.maps.keep('b', 'B', b); for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); await Promise.all([d.maps.takeOff('a'), q]); assert.deepEqual(new Set(squares()), new Set([...planOf(b)!.tiles, ...planOf(far)!.tiles]), `${n}`); await d.maps.takeOff('b'); }
});
test('one whose connection went isn’t carried on with for whoever comes next; and the next one’s first map isn’t refused for finding someone else’s', async () => {
  const d = device(), line = loop(20), p = d.maps.keep('a', 'A', line); while (squares().length < 8) await new Promise((r) => setImmediate(r)); d.on = false; await p; await forgetMaps(); for (const id of d.maps.going.peek().keys()) d.maps.stop(id); d.account = 'acc_tom'; d.asked = []; d.on = true; d.said = []; await d.maps.back(); assert.deepEqual(d.said, []); assert.equal(had.has('inflite-maps'), false);
  await (await openMaps('acc_maya')).put('https://maps.kept/14/1/2', new Response('land')); assert.equal(await d.maps.keep('t', 'T', line), true); assert.deepEqual(new Set(squares()), new Set(planOf(line)!.tiles));
});
test('they’re only ever one person’s: signing out stops what’s going, and nothing’s written after', async () => {
  const d = device(), p = d.maps.keep('a', 'A', loop(40)); while (squares().length < 6) await new Promise((r) => setImmediate(r)); await forgetMaps(); assert.equal(await p, false); assert.equal(had.has('inflite-maps'), false); await d.maps.look(); assert.equal(d.maps.rows.peek()!.size, 0);
  await d.maps.keep('a', 'A', loop(20)); await mapsFor('acc_tom'); d.account = 'acc_tom'; d.asked = []; await d.maps.look(); assert.equal(d.maps.rows.peek()!.size, 0); assert.equal(d.maps.gone.peek().size, 0);
});
test('after an update what draws them is fetched again, once, and the old goes', async () => {
  const d = device(); await d.maps.keep('a', 'A', loop(20)); const c = await openMaps('acc_maya'), from = names().filter((n) => n.includes('/vendor/')); assert.equal(from.length, 4); for (const n of from) await c.delete(n); await c.put('/assets/radar-00000000/vendor/maplibre-gl.mjs', new Response('before')); const real = globalThis.fetch, asked: string[] = [];
  try { globalThis.fetch = (async (u: string) => { asked.push(u); return new Response('now'); }) as never; await mapsFor('acc_maya'); assert.equal(asked.length, 4); assert.deepEqual(names().filter((n) => n.includes('/vendor/')).sort(), from.sort()); await mapsFor('acc_maya'); assert.equal(asked.length, 4); } finally { globalThis.fetch = real; }
});
