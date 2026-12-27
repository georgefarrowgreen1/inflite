// A road of their own: its bytes are in before anything says they are, and one that's been taken away stays away.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { gunzipSync, gzipSync } from 'node:zlib';
import { ada, stage, tom } from './astra-scene.ts';

const line = (n: number, x = 0): [number, number, number][] => Array.from({ length: n }, (_, i) => [i * 10 + (i ? x : 0), 4, 0]), pack = (road: unknown) => gzipSync(JSON.stringify(road)), road = (n = 20, x = 0) => ({ line: line(n, x), flat: false });
const code = async (r: Response) => r.ok ? 'ok' : (await r.json() as { error: { code: string } }).error.code;
async function lane() {
  const s = await stage(), keep = (version: number, raw: Uint8Array | string, who = ada) => s.core.raw(who, 'astra.road.keep', { query: { version }, raw: raw as BodyInit }), got = async (who = ada) => { const r = await s.core.raw(who, 'astra.road'); return r.ok ? JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString()) as unknown : await code(r); };
  return { ...s, keep, got, home: async () => (await s.core.ok(ada, 'astra.home')).road, row: async () => (await s.rows<{ version: number; key: string | null }>('SELECT version, key FROM astra_roads'))[0] };
}
test('it’s kept as it came, for them alone, and a device that has it isn’t sent it again', async () => {
  const s = await lane(); assert.equal(await s.got(), 'not_found'); const r = await s.keep(0, pack(road())); assert.deepEqual(await r.json(), { version: 1 }); assert.deepEqual(await s.got(), road()); assert.equal(await s.got(tom), 'not_found');
  const h = await s.home(); assert.deepEqual([h!.version, h!.size, h!.hash], [1, pack(road()).length, createHash('sha256').update(JSON.stringify(road())).digest('hex')], 'by the road itself, however a device packs it');
  const one = await s.core.raw(ada, 'astra.road'), etag = one.headers.get('etag')!; assert.equal(one.headers.get('content-type'), 'application/gzip'); assert.match(one.headers.get('cache-control')!, /private/); assert.equal((await s.core.raw(ada, 'astra.road', { headers: { 'if-none-match': etag } })).status, 304);
});
test('the next takes its place, and the last one’s bytes go', async () => { const s = await lane(); await s.keep(0, pack(road(20))); await s.keep(1, pack(road(30))); assert.deepEqual(await s.got(), road(30)); assert.deepEqual([...s.all.keys()], [(await s.row())!.key]); });
test('its bytes don’t go in: the old road’s still there', async () => {
  const s = await lane(); await s.keep(0, pack(road(20))); s.hooks.put = () => { throw new Error('no'); }; assert.equal(await code(await s.keep(1, pack(road(30)))), 'busy'); s.hooks.put = undefined; assert.deepEqual(await s.got(), road(20)); assert.equal((await s.home())!.version, 1); assert.equal(await code(await s.keep(1, pack(road(30)))), 'ok');
});
test('an old device can’t replace one it hasn’t seen, and two at once don’t lose each other’s bytes', async () => {
  const s = await lane(); await s.keep(0, pack(road(20))); await s.keep(1, pack(road(21))); const r = await s.keep(1, pack(road(22))), b = await r.json() as { error: { code: string; current: number } }; assert.deepEqual([b.error.code, b.error.current], ['changed_elsewhere', 2]);
  assert.deepEqual((await Promise.all([30, 40].map(async (n) => code(await s.keep(2, pack(road(n))))))).sort(), ['changed_elsewhere', 'ok']); assert.equal((await s.got() as { line: unknown[] }).line.length % 10, 0); assert.deepEqual([...s.all.keys()], [(await s.row())!.key]);
});
test('one that’s taken away is gone, bytes and all, and an old device can’t bring it back', async () => {
  const s = await lane(); await s.keep(0, pack(road())); const drop = (version: number) => s.core.call(ada, 'astra.road.drop', { query: { version } }), v = async (n: number) => { const r = await drop(n); return r.ok ? (r.body as { version: number }).version : r.error.code; };
  assert.equal(await v(0), 'changed_elsewhere'); assert.equal(await v(1), 2); assert.equal(await s.got(), 'not_found'); assert.equal(await s.home(), null); assert.equal(s.all.size, 0); assert.equal(await v(1), 2, 'asked again, it’s still gone'); for (const n of [0, 1]) assert.equal(await code(await s.keep(n, pack(road()))), 'changed_elsewhere'); assert.equal(s.all.size, 0); assert.equal(await code(await s.keep(2, pack(road()))), 'ok');
  assert.deepEqual(await s.core.ok(tom, 'astra.road.drop', { query: { version: 0 } }), { version: 0 }, 'there was none');
});
test('what isn’t a road, or is too long, is refused before anything’s kept', async () => {
  const s = await lane(); for (const b of ['x', gzipSync('x'), pack({ line: line(1), flat: true }), pack({ ...road(), name: 'Home' }), pack({ line: [[5, 0, 0], [9, 0, 0]], flat: true }), pack(null), pack(road()).subarray(0, 30)]) assert.equal(await code(await s.keep(0, b)), 'bad_request');
  // (one that's small until it's unpacked, and one that's big as it is)
  assert.equal(await code(await s.keep(0, gzipSync(`${JSON.stringify(road())}${' '.repeat(5 * 1024 ** 2)}`))), 'too_big'); assert.equal(await code(await s.keep(0, new Uint8Array(2 * 1024 ** 2 + 1))), 'too_big'); assert.equal(s.all.size, 0); assert.equal(await s.row(), undefined);
});
test('one replaced while it’s being fetched is fetched from where it is now', async () => {
  const s = await lane(); await s.keep(0, pack(road(20))); const old = (await s.row())!.key!; let once = true; s.hooks.get = () => { if (once) { once = false; const b = pack(road(30)); s.all.delete(old); s.all.set('astra/acc_ada/road/2_new', b); void s.run("UPDATE astra_roads SET version = 2, key = 'astra/acc_ada/road/2_new'"); } }; assert.deepEqual(await s.got(), road(30));
});
