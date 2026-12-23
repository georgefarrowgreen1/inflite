import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs';
import { inUK } from '../src/coverage.ts'; import { builtUp, density } from '../src/settlements.ts'; import type { LonLat } from '../src/lonlat.ts';
const beside = new URL('../../../../../georgefarrowgreen/workers/routing/src/', import.meta.url), skip = existsSync(new URL('coverage.js', beside)) ? false : 'the first generation isn’t beside this';

test('what’s in the United Kingdom, and what isn’t', () => {
  for (const p of [[-2.359, 51.3811], [-3.19, 55.95], [-5.93, 54.6], [-6.3, 49.92], [-1.15, 60.15]] as LonLat[]) assert.ok(inUK(p), String(p)); for (const p of [[2.35, 48.85], [-6.26, 53.35], [-14, 40], [10, 55]] as LonLat[]) assert.ok(!inUK(p), String(p));
});
test('where the towns are', () => {
  assert.equal(density(1.18, 52.633), 0); assert.ok(density(1.2935, 52.62838) >= 3); assert.ok(density(-5.9301, 54.5973) >= 3); assert.equal(density(100, 0), 0);
  assert.ok(builtUp([[1.18, 52.628], [1.48, 52.628]]) > 5000, 'a city between two places in the country isn’t missed');
});
test('the same answers as the older InFlite’s, anywhere', { skip }, async () => {
  const was = await import(new URL('coverage.js', beside).href) as { inUK: typeof inUK }, towns = await import(new URL('settlements.js', beside).href) as { settlementDensity: typeof density; builtUpMetres: typeof builtUp }; let seed = 7, inside = 0, built = 0; const next = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < 500; i++) { const p: LonLat = [-9 + next() * 12, 49 + next() * 12]; assert.equal(inUK(p), was.inUK(p), String(p)); inside += Number(inUK(p)); const here: LonLat = [-3 + next() * 3.5, 51 + next() * 3], there: LonLat = [here[0] + next() * .2, here[1] + next() * .1]; assert.equal(density(...here as [number, number]), towns.settlementDensity(...here as [number, number])); assert.equal(builtUp([here, there]), towns.builtUpMetres([here, there])); built += Number(density(here[0], here[1]) > 0); }
  assert.ok(inside > 50 && inside < 450); assert.ok(built > 20);
});
