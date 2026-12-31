// Two rides round one loop, made so that how far apart they are is known at every place of it; and what the worker makes of the pair (../src/parts/fit/work.ts, againstOf),
// over the same channel the page has.
import { after, test } from 'node:test'; import assert from 'node:assert/strict'; import { gzipSync } from 'node:zlib';
import type { Finished, Streams } from '@inflite/fit';
import { reader, type Traced } from '../src/parts/fit/read.ts'; import type { TraceStore } from '../src/parts/fit/kept.ts'; import type { Against } from '../src/parts/fit/work.ts'; import { quit, works } from './fit-made.ts';
after(quit);

const LONG = 12_000, HILL = 150;
/** Out of Whitby and back to it, a circle 12 km round, with one hill between 5 and 8 km along. */
const spot = (m: number): [lat: number, lon: number] => { const r = LONG / (2 * Math.PI), a = m / LONG * 2 * Math.PI, lat = 54.48 + r * Math.sin(a) / 111_195; return [lat, -.62 + (r * Math.cos(a) - r) / (111_195 * Math.cos(54.48 * Math.PI / 180))]; };
const high = (m: number) => m < 5000 || m > 11_000 ? 20 : m < 8000 ? 20 + HILL * (m - 5000) / 3000 : 20 + HILL * (11_000 - m) / 3000;
interface Way { /** metres a second, so far along */ speed(m: number): number; /** stood still, so far along, for so many seconds */ stop?: [at: number, secs: number]; back?: boolean; every?: number; watts?(m: number): number; heart?(m: number): number; ele?: ((m: number) => number) | null; far?: number }
function round({ speed, stop, back, every = 1, watts = () => 200, heart = () => 140, ele = high, far = LONG }: Way): Finished['s'] {
  const s = { t: [] as number[], lat: [] as number[], lon: [] as number[], ele: [] as number[], pwr: [] as number[], hr: [] as number[], spd: [] as number[], dist: [] as number[], cad: null }; let m = 0, t = 0, stood = 0;
  const put = (v: number) => { const at = back ? LONG - m : m, [lat, lon] = spot(at); s.t.push(t); s.lat.push(lat); s.lon.push(lon); s.ele.push(ele ? ele(at) : 0); s.pwr.push(v ? watts(m) : 0); s.hr.push(heart(m)); s.spd.push(v); s.dist.push(m); };
  for (; m < far; t += every) { const v = speed(m); if (stop && m >= stop[0] && stood < stop[1]) { put(0); stood += every; continue; } put(v); m = Math.min(far, m + v * every); } put(speed(far)); return { ...s, ele: ele ? s.ele : null } as unknown as Finished['s'];
}
const packed = (s: Finished['s']) => new Uint8Array(gzipSync(JSON.stringify({ start: 0, s }))).buffer, of = (id: string, sport = 'ride') => ({ id, sport, indoor: false, recorded: true }) as Traced;
/** What the page is told of them, and what it had to fetch for it. */
async function set(a: Finished['s'], b: Finished['s'] | null, by = { ftp: 250, heart: 170 }, sport = 'ride'): Promise<Against & { asked: string[] }> {
  const asked: string[] = [], kept: TraceStore = { get: async () => null, put: async () => {}, drop: async () => {} }, r = reader({ make: works({ fromStreams: (s: Streams) => ({ ...(s as unknown as { start: number; s: Finished['s'] }), temp: null }) }).make, later: () => () => {}, kept, account: () => 'acc_ada', waiting: async () => null, fetch: async (id) => { asked.push(id); return packed(id === 'mine' ? a : b!); } });
  const got = await r.against(of('mine', sport), b && of('best', sport), by, { in: 'try' }); assert.ok(got, 'nothing was made of them'); return { ...got, asked };
}
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, and it’s ${b}`);
/** How long it takes to get so far, by what it was made with. */
const takes = (speed: (m: number) => number, to: number) => { let t = 0; for (let m = 0; m < to; m += 5) t += Math.min(5, to - m) / speed(m); return t; };

test('two rides round one loop are as far apart as they were made to be, all the way round', async () => {
  // 8 a second to halfway and 10 after it, against 8.5 all the way: behind at first, level at two thirds or so, and ahead by the end
  const mine = (m: number) => m < 6000 ? 8 : 10, best = () => 8.5, a = await set(round({ speed: mine, watts: (m) => m < 6000 ? 210 : 240, heart: () => 141 }), round({ speed: best, watts: () => 186, heart: () => 138 })); assert.equal(a.same, true); assert.deepEqual(a.asked, ['best', 'mine']); assert.equal(a.stops.length, 81);
  for (const s of a.stops) near(s.gap!, takes(best, s.metres) - takes(mine, s.metres), 1.6, `${Math.round(s.metres)} m along`); const last = a.stops.at(-1)!, half = a.stops.find((s) => s.metres >= 6000)!; near(last.gap!, 12_000 / 8.5 - 1350, 1, 'by the end'); assert.ok(half.gap! < -40 && last.gap! > 60);
  // where they were at the same moment: behind it where they're ahead, and past it where they're not
  const step = LONG / 239; for (const s of a.stops) { near(s.them!, Math.min(239, 8.5 * takes(mine, s.metres) / step), .4, `them, ${Math.round(s.metres)} m along`); if (Math.abs(s.gap!) > 2 && s.at < 239 && s.them! < 239) assert.equal(s.them! < s.at, s.gap! > 0, `${s.at}`); }
  assert.deepEqual([half.theirs, a.stops[4]!.watts, last.watts, last.heart], [{ watts: 186, heart: 138 }, 210, 240, 141]); near(a.moving, 1350, 2, 'moving');
});
test('one behind all the way has its best over the line before it', async () => { const a = await set(round({ speed: () => 7 }), round({ speed: () => 8 })), last = a.stops.at(-1)!; near(last.gap!, 1500 - LONG / 7, 1, 'behind'); assert.equal(last.them, 239); assert.ok(a.stops.slice(1).every((s) => s.them! > s.at || s.at === 239)); });
test('a stop for coffee isn’t time lost, whoever’s it was', async () => {
  const plain = round({ speed: () => 8 }), coffee = round({ speed: () => 8, stop: [7000, 900] }); for (const [a, b] of [[plain, coffee], [coffee, plain], [coffee, coffee]] as const) { const got = await set(a, b); assert.equal(got.same, true); for (const s of got.stops) near(s.gap!, 0, 1.5, `${s.at}`); near(got.moving, 1500, 3, 'moving'); }
});
test('and one that was written down only every few seconds is as near as it can be', async () => { const a = await set(round({ speed: () => 9, every: 4 }), round({ speed: () => 8, every: 5 })); for (const s of a.stops) near(s.gap!, s.metres / 8 - s.metres / 9, 3, `${s.at}`); });
test('and where a watch thinks it is, a few metres off all the way, moves none of it by much', async () => {
  // (slow wandering, as it is on the road, and each of them its own)
  const off = (s: Finished['s'], k: number): Finished['s'] => ({ ...s, lat: s.lat!.map((v, i) => v! + 4 * Math.sin(i / (17 + k) + k) / 111_195), lon: s.lon!.map((v, i) => v! + 4 * Math.cos(i / (23 - k) + 2 * k) / 64_600) }) as Finished['s'], a = await set(off(round({ speed: () => 9 }), 1), off(round({ speed: () => 8 }), 5));
  assert.equal(a.same, true); for (const s of a.stops) near(s.gap!, takes(() => 8, s.metres) - takes(() => 9, s.metres), 4, `at ${Math.round(s.metres)} m`);
});
test('the loop ridden the other way round isn’t set beside it, nor one that’s of somewhere else or can’t be read', async () => {
  const mine = round({ speed: () => 8 }); for (const b of [round({ speed: () => 9, back: true }), round({ speed: () => 9, far: 9000 }), { t: [0] } as unknown as Finished['s']]) { const a = await set(mine, b); assert.equal(a.same, false); assert.ok(a.stops.every((s) => s.gap === undefined && s.them === undefined && !s.theirs && s.watts === 200)); }
  const alone = await set(mine, null); assert.deepEqual([alone.same, alone.asked], [undefined, ['mine']]);
});
test('where it went is drawn evenly along it, with north at the top, its hill where it is, and how hard it was', async () => {
  const a = await set(round({ speed: () => 8, watts: (m) => m > 5000 && m < 8000 ? 250 : 125 }), null); assert.deepEqual([a.x.length, a.y.length, a.up!.length, a.hard!.length, a.loop], [240, 240, 240, 240, true]); assert.deepEqual([Math.min(...a.x), Math.max(...a.x), Math.min(...a.y)], [0, 1000, 0]); assert.ok(a.x.every(Number.isInteger));
  // (it sets off northwards from the east of its circle)
  assert.equal(a.x[0], 1000); assert.ok(a.y[20]! < a.y[0]!); near(a.y[60]!, 0, 2, 'its northmost, a quarter of the way'); const gaps = a.x.slice(1).map((x, i) => Math.hypot(x - a.x[i]!, a.y[i + 1]! - a.y[i]!)); assert.ok(Math.max(...gaps) - Math.min(...gaps) < 3, 'evenly');
  near(a.top!.at, 8000 / LONG * 239, 1, 'top'); near(a.top!.height, 20 + HILL, 1.5, 'height'); assert.equal(a.up![0], 0); assert.equal(Math.max(...a.up!), 1); assert.equal(a.climbs.length, 1); near(a.climbs[0]!.from, 5000 / LONG * 239, 3, 'from'); near(a.climbs[0]!.to, 8000 / LONG * 239, 3, 'to'); assert.equal(a.downs.length, 1); near(a.downs[0]!.to, 11_000 / LONG * 239, 3, 'down'); near(a.stops.find((s) => s.metres > 6000)!.slope!, 5, .1, 'slope');
  assert.deepEqual([a.hard![20], a.hard![130]], [0, 1]);
});
test('and no higher or harder than is known', async () => {
  const flat = await set(round({ speed: () => 8, ele: () => 0 }), null); assert.deepEqual([flat.up, flat.top, flat.climbs, flat.stops[3]!.slope], [null, null, [], null], 'nought all the way is a file that doesn’t know');
  let i = 0; const wild = await set(round({ speed: () => 8, ele: () => Math.floor(i++ / 40) % 2 * 300 }), null); assert.equal(wild.up, null, 'no road does that'); const low = await set(round({ speed: () => 8, ele: (m) => high(m) * .06 }), null); near(Math.max(...low.up!), .15, .01, 'nine metres isn’t a mountain'); assert.equal(low.top, null);
  const heart = await set(round({ speed: () => 3, watts: () => 0, heart: () => 153, ele: null }), null, { ftp: 250, heart: 170 }, 'run'); assert.equal(heart.hard![50], .67); assert.deepEqual([heart.up, heart.stops[3]!.watts, heart.stops[3]!.heart], [null, null, 153]); assert.equal((await set(round({ speed: () => 8 }), null, {} as never)).hard, null, 'against nothing');
});
test('one with no places in it has nothing to draw', async () => { const s = round({ speed: () => 8 }), kept: TraceStore = { get: async () => null, put: async () => {}, drop: async () => {} }, r = reader({ make: works({ fromStreams: (x: Streams) => ({ ...(x as unknown as { start: number; s: Finished['s'] }), temp: null }) }).make, later: () => () => {}, kept, account: () => 'acc_ada', waiting: async () => null, fetch: async () => packed({ ...s, lat: null, lon: null }) }); assert.equal(await r.against(of('mine'), null, {}), null); });
