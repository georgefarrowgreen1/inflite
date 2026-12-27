// Reading the rain at a point from RainViewer's tiles, with no browser: a picture's pixels, and where they may come from.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { deflateSync } from 'node:zlib';
import { radarFor, readPng, type RadarEnv } from '../src/weather/radar-point.ts'; import { envWith, online } from './scene.ts';
const MIN = 60e3, NOW = Date.parse('2026-12-17T14:05:00Z'), HERE = { lat: 50.87, lon: .01 }, WET = [0x00, 0xa3, 0xe0, 0xff], DRY = [0, 0, 0, 0];
const part = (kind: string, data: Uint8Array) => { const n = Buffer.alloc(4); n.writeUInt32BE(data.length); return Buffer.concat([n, Buffer.from(kind), data, Buffer.alloc(4)]); };
/** A PNG of these pixels, each row written the way `how` says. */
function png(w: number, h: number, at: (x: number, y: number) => number[], { how = () => 0, each = 4, head = {} }: { how?: (y: number) => number; each?: 3 | 4; head?: { deep?: number; laced?: number; w?: number } } = {}): Uint8Array<ArrayBuffer> {
  const wide = w * each, raw = Buffer.alloc(h * (wide + 1)), px = (y: number) => Array.from({ length: w }, (_, x) => at(x, y).slice(0, each)).flat(); let above = Array<number>(wide).fill(0);
  for (let y = 0; y < h; y++) { const row = px(y), f = how(y); raw[y * (wide + 1)] = f; row.forEach((v, x) => { const a = x >= each ? row[x - each]! : 0, b = above[x]!, c = x >= each ? above[x - each]! : 0, p = a + b - c, [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)]; raw[y * (wide + 1) + 1 + x] = v - [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]!; }); above = row; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(head.w ?? w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = head.deep ?? 8; ihdr[9] = each === 4 ? 6 : 2; ihdr[12] = head.laced ?? 0; const data = deflateSync(raw), half = data.length >> 1;
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', ihdr), part('IDAT', data.subarray(0, half)), part('tEXt', Buffer.from('x')), part('IDAT', data.subarray(half)), part('IEND', Buffer.alloc(0))]));
}
const all = (c: number[]) => png(512, 512, () => c), wet = all(WET), dry = all(DRY), pic = (b: Uint8Array<ArrayBuffer>) => new Response(b);
const frames = (now = NOW, name = 'f') => [20, 10, 0].map((ago) => ({ time: (now - ago * MIN) / 1000, path: `/v2/radar/${name}${ago}` }));

test('a picture’s pixels are as they were drawn, whichever way each row is written', async () => {
  const at = (x: number, y: number) => [(x * 37 + y * 11) % 256, (x * y * 7) % 256, (x ^ y) * 5 % 256, (x + y) % 3 ? 255 : 90], want = Array.from({ length: 20 }, (_, y) => Array.from({ length: 31 }, (_, x) => at(x, y)).flat()).flat();
  for (const f of [0, 1, 2, 3, 4]) assert.deepEqual([...(await readPng(png(31, 20, at, { how: () => f })))!.rgba], want, `way ${f}`); assert.deepEqual([...(await readPng(png(31, 20, at, { how: (y) => y % 5 })))!.rgba], want);
  const rgb = await readPng(png(31, 20, at, { how: (y) => y % 5, each: 3 })); assert.deepEqual([...rgb!.rgba], want.map((v, i) => i % 4 === 3 ? 255 : v)); assert.deepEqual([rgb!.width, rgb!.height], [31, 20]);
});
test('anything that isn’t one is nothing, and a small file can’t become a huge one', async () => {
  const ok = png(8, 8, () => WET); for (const [b, why] of [[new Uint8Array(0), 'empty'], [new TextEncoder().encode('<html>Sorry, we’re busy just now. Come back later.</html>'), 'a page'], [ok.slice(0, 60), 'cut off'], [png(8, 8, () => WET, { head: { deep: 16 } }), 'deep'], [png(8, 8, () => WET, { head: { laced: 1 } }), 'interlaced'], [png(8, 8, () => WET, { how: () => 7 }), 'no such way'], [png(513, 2, () => DRY), 'too big'], [png(8, 8, () => WET, { head: { w: 500 } }), 'smaller than it says']] as [Uint8Array<ArrayBuffer>, string][]) assert.equal(await readPng(b), null, why);
  assert.equal((await readPng(png(8, 8, () => DRY, { head: { w: 2 } })))!.rgba.length, 2 * 8 * 4, 'no more is unpacked than it says it is');
});
test('reads a tile’s rain', async () => {
  const answer = (u: URL) => u.pathname === '/public/weather-maps.json' ? { radar: { past: frames(NOW, 'a') } } : pic(u.pathname.includes('/coverage/') ? dry : wet); const r = await online(answer, () => radarFor(envWith(), NOW)(HERE)); assert.equal(r!.at, NOW); assert.ok(r!.steps[0]!.mmh > .4 && r!.steps[0]!.mmh < 1, String(r!.steps[0]!.mmh)); assert.equal(r!.steps[0]!.seen, 1);
  const blind = await online((u) => u.pathname === '/public/weather-maps.json' ? { radar: { past: frames(NOW, 'b') } } : pic(u.pathname.includes('/coverage/') ? all([0, 0, 0, 90]) : dry), () => radarFor({ ...envWith(), RAINVIEWER_URL: 'https://radar.example' } as RadarEnv, NOW)(HERE)); assert.equal(blind!.steps[0]!.seen, 0, 'and says where it can’t see');
});
test('nowhere but RainViewer’s own address, whatever its list says', async () => {
  const odd = [{ time: 1, path: '//elsewhere.example/x' }, { time: 2, path: '/v2/radar/../../x' }, { time: 'now', path: '/v2/radar/n' }, { path: '/v2/radar/m' }, null]; let asked: string[] = [];
  await online((u) => u.pathname === '/public/weather-maps.json' ? { host: 'https://elsewhere.example', radar: { past: [...odd, ...frames(NOW, 'c')] } } : pic(u.pathname.includes('/coverage/') ? dry : wet), async (a) => { await radarFor(envWith(), NOW)(HERE); asked = a; });
  assert.equal(asked[0], 'https://api.rainviewer.com/public/weather-maps.json'); assert.ok(asked.length > 2); assert.deepEqual(asked.slice(1).filter((u) => !/^https:\/\/tilecache\.rainviewer\.com\/v2\/(radar\/c\d+|coverage\/0)\/512\/6\/\d+\/\d+\//.test(u)), []);
  await online(() => ({ radar: { past: odd } }), async (a) => { assert.equal(await radarFor(envWith(), NOW)(HERE), null); assert.equal(a.length, 1, 'with nothing in it to go by, nothing’s fetched'); });
});
test('each tile is asked for once, a picture that’s been read isn’t asked for again, and there’s an end to it', async () => {
  const answer = (name: string) => (u: URL) => u.pathname === '/public/weather-maps.json' ? { radar: { past: frames(NOW, name) } } : pic(u.pathname.includes('/coverage/') ? dry : wet), tiles = (a: string[]) => a.filter((u) => !u.endsWith('.json'));
  await online(answer('d'), async (a) => { const look = radarFor(envWith(), NOW); await Promise.all([look(HERE), look(HERE), look({ lat: 50.88, lon: .02 })]); assert.equal(new Set(a).size, a.length); }); await online(answer('d'), async (a) => { assert.ok(await radarFor(envWith(), NOW + MIN)(HERE)); assert.deepEqual(tiles(a), []); });
  await online(answer('e'), async (a) => { const look = radarFor({ ...envWith(), RAINVIEWER_URL: 'https://radar.example' } as RadarEnv, NOW); await Promise.all(Array.from({ length: 80 }, (_, i) => look({ lat: -60 + i * 1.5, lon: -170 + i * 4 }))); assert.ok(tiles(a).length <= 60, String(a.length)); });
});
test('all of it together is waited for once, so a slow radar never keeps a warning back', async () => {
  const real = AbortSignal.timeout, by: AbortSignal[] = [], given: unknown[] = [], waits = mock.method(AbortSignal, 'timeout', (ms: number) => { assert.ok(ms <= 10e3); by.push(real.call(AbortSignal, ms)); return by.at(-1)!; }), m = mock.method(globalThis, 'fetch', async (u: string, o: RequestInit) => { given.push(o.signal); return u.endsWith('.json') ? Response.json({ radar: { past: frames(NOW, 's') } }) : pic(u.includes('/coverage/') ? dry : wet); });
  try { const look = radarFor(envWith(), NOW); assert.ok(await look({ lat: 10, lon: 10 })); await look({ lat: 40, lon: 60 }); assert.ok(given.length > 5); assert.equal(by.length, 1); assert.ok(given.every((s) => s === by[0])); } finally { waits.mock.restore(); m.mock.restore(); }
});
test('with it down, broken or slow there’s no radar to go on, and nothing’s thrown', async () => {
  for (const a of [() => undefined, () => new Response('{'), () => ({ radar: null }), (u: URL) => u.pathname.endsWith('.json') ? { radar: { past: frames(NOW, 'z') } } : new Response('no', { status: 404 }), (u: URL) => u.pathname.endsWith('.json') ? { radar: { past: frames(NOW, 'y') } } : new Response('<html>')]) assert.equal(await online(a, () => radarFor(envWith(), NOW)(HERE)), null);
  const m = mock.method(globalThis, 'fetch', async () => { throw new TypeError('no network'); }); try { assert.equal(await radarFor(envWith(), NOW)(HERE), null); } finally { m.mock.restore(); }
});
