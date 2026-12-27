import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { blend, decode, heaviness, isSnowCode, isWetCode, radarAt, type Codes } from '../src/point.ts';
const src = new URL('../src/', import.meta.url), MIN = 60e3;

test('everything the map asks for by where it is came with it', () => {
  const all = [...readdirSync(src), ...readdirSync(new URL('vendor/', src)).map((f) => `vendor/${f}`)].filter((f) => /\.m?js$/.test(f)); let n = 0;
  for (const f of all) for (const [, to] of readFileSync(new URL(f, src), 'utf8').matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)["'](\.{1,2}\/[^"'?]+)["']/g)) { n++; assert.ok(existsSync(new URL(to!, new URL(f, src))), `${f} asks for ${to}`); }
  assert.ok(n > 15, 'and they were looked for'); for (const f of ['radar.js', 'radar.css', 'vendor/LEAFLET-LICENSE.txt', 'vendor/MAPLIBRE-LICENSE.txt']) assert.ok(existsSync(new URL(f, src)), f);
});
test('the rain at a point is read from the radar with no browser, and leads the forecast', async () => {
  const wet = decode([0x00, 0xa3, 0xe0, 0xff, 0, 0, 0, 0]); assert.equal(wet[1], 0, 'nothing drawn is dry');
  const now = Date.parse('2026-12-17T10:00:00Z'), tile = (v: number): Codes => new Uint8Array(512 * 512).fill(v), asked: string[] = [], rv = { host: 'https://radar.example', radar: { past: [20, 10, 0].map((ago) => ({ time: now / 1000 - ago * 60, path: `/v2/radar/${ago}` })) } };
  const r = await radarAt(50.87, .01, rv, async (url) => { asked.push(url); return tile(url.includes('/coverage/') ? 0 : wet[0]!); }, now);
  assert.equal(r!.at, now); assert.deepEqual([r!.steps[0]!.lead, r!.steps[0]!.seen, r!.steps[0]!.snow], [0, 1, false]); assert.ok(r!.steps[0]!.mmh > .4 && r!.steps[0]!.mmh < 1); assert.ok(asked.every((u) => u.startsWith('https://radar.example/v2/')));
  const led = blend([{ t: now, precip: 0, code: 3 }, { t: now + 180 * MIN, precip: 0, code: 3 }], r!.steps, r!.at); assert.ok(led[0]!.precip! >= .1); assert.equal(isWetCode(led[0]!.code), true); assert.deepEqual(led[1], { t: now + 180 * MIN, precip: 0, code: 3 }, 'past what it sees, the forecast stands');
  assert.equal(await radarAt(50.87, .01, rv, async () => null, now), null); assert.equal(await radarAt(50.87, .01, null, async () => tile(0), now), null, 'with no radar nothing is claimed');
  assert.deepEqual([isWetCode(3), isSnowCode(73), isSnowCode(61), isWetCode(undefined), heaviness(.3), heaviness(2), heaviness(9)], [false, true, false, false, 1, 2, 3]);
});
