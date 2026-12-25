// The rain map's own folder: how the build makes it, that its address is one the front door keeps for good, and what each file in it may do.
import { after, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, cpSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import * as build from '../../../tools/build.mjs'; import { OWN, stage } from './fake.ts'; import { policyOf, workerPolicy } from '../src/headers.ts';
const { radarFiles } = build as unknown as { radarFiles(out: string, o?: { from?: string }): string };

const from = resolve(import.meta.dirname, '../../../packages/radar/src'), tmp = mkdtempSync(join(tmpdir(), 'radar-')); after(() => rmSync(tmp, { recursive: true, force: true }));
const at = radarFiles(join(tmp, 'one')), all = (dir: string) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.\w+$/.test(f)).map((f) => f.replaceAll('\\', '/')).sort();

test('every file but its types is beside the app, exactly as it is here', () => {
  assert.match(at, /^\/assets\/radar-[A-Z2-7]{8}\/$/); const there = all(join(tmp, 'one', at)); assert.deepEqual(there, all(from).filter((f) => !f.endsWith('.ts')));
  for (const f of ['radar.js', 'radar.css', 'rainmap.js', 'radarwork.js', 'vendor/maplibre-gl-worker.mjs', 'vendor/leaflet.js', 'vendor/MAPLIBRE-LICENSE.txt', 'vendor/LEAFLET-LICENSE.txt']) assert.ok(there.includes(f), f);
  for (const f of there) assert.ok(readFileSync(join(tmp, 'one', at, f)).equals(readFileSync(join(from, f))), f);
});
test('its address is the same until something in it changes', () => {
  assert.equal(radarFiles(join(tmp, 'again')), at); const other = join(tmp, 'src'); cpSync(from, other, { recursive: true }); assert.equal(radarFiles(join(tmp, 'copy'), { from: other }), at);
  writeFileSync(join(other, 'point.ts'), '// only a service reads this'); assert.equal(radarFiles(join(tmp, 'types'), { from: other }), at); writeFileSync(join(other, 'vendor/leaflet.js'), '// newer'); assert.notEqual(radarFiles(join(tmp, 'newer'), { from: other }), at);
});
test('it’s kept for good, and only its worker may fetch a map', async () => {
  const s = stage(), env = { ...s.env, ASSETS: { fetch: async () => new Response('x', { headers: { 'content-type': 'text/javascript' } }) } } as unknown as typeof s.env, page = stage({ env } as never);
  for (const f of all(from).filter((x) => /\.m?js$/.test(x))) {
    const r = await page.go(at + f); assert.equal(r.status, 200, f); assert.match(r.headers.get('cache-control')!, /immutable/, f); const p = r.headers.get('content-security-policy');
    assert.equal(p, f === 'vendor/maplibre-gl-worker.mjs' ? workerPolicy.map : workerPolicy.module, f); if (p !== workerPolicy.map) assert.doesNotMatch(p!, /https:/, f);
  }
  assert.match((await page.go(`${at}radar.css`)).headers.get('cache-control')!, /immutable/);
});
test('the page may ask for all the map needs: its rain, its forecast, its tiles, and the tiles for a browser that can’t draw it', async () => {
  const p = (await stage().go('/weather/map')).headers.get('content-security-policy')!, part = (n: string) => p.split('; ').find((x) => x.startsWith(`${n} `))!, asked = new Set(all(from).filter((f) => /^\w+\.js$/.test(f)).flatMap((f) => [...readFileSync(join(from, f), 'utf8').matchAll(/["'`](https:\/\/[\w.{}-]+)\//g)].map((m) => m[1]!)));
  for (const u of ['https://api.rainviewer.com', 'https://api.open-meteo.com', 'https://tiles.openfreemap.org']) { assert.ok(asked.has(u), `it doesn’t ask ${u}`); assert.ok(part('connect-src').includes(u), u); }
  for (const u of ['https://tilecache.rainviewer.com', 'https://tile.openstreetmap.org']) assert.ok(part('img-src').includes(u), u); assert.match(part('worker-src'), /'self'/); assert.doesNotMatch(part('script-src'), /https:/);
  for (const u of asked) if (!/w3\.org|creativecommons|openstreetmap\.org$|openmaptiles|github|leafletjs|maplibre\.org/.test(u)) assert.ok(p.includes(u.replace('{s}.', '')), `the page can’t reach ${u}`);
  // (and nowhere that nothing asks)
  for (const u of p.match(/(?:https|wss):\/\/[^\s;]+/g)!.filter((u) => u !== `wss://${new URL(OWN).host}`)) assert.ok(asked.has(u) || u === 'https://tilecache.rainviewer.com', `nothing asks ${u}`);
});
test('the first generation’s Fitness still has the map it was made with', () => { assert.equal(policyOf('/weather/vendor/maplibre-gl-worker.mjs'), workerPolicy.map); });
