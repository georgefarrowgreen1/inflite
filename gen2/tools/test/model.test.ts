// The iPhone app's bike and rider are made from Astra's own shapes and shader (npm run model): this fails when they've been changed since.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { inflateRawSync } from 'node:zlib'; import { join } from 'node:path';
// @ts-expect-error: a plain script
import { places, placesSwift, shapes, sourceOf } from '../model.mjs';

const at = (name: string) => join(import.meta.dirname, '../../ios/Native/Model', name), STALE = 'run npm run model';
/** The same shapes: every count and corner as they were, and every place but for the last digit of a sum, which one Node rounds up and another down. */
function same(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length || !a.subarray(0, 32).equals(b.subarray(0, 32))) return false;
  let i = 32; const near = (bytes: number) => { const end = i + bytes; let ok = true; for (; i < end; i += 4) ok &&= Math.abs(a.readFloatLE(i) - b.readFloatLE(i)) < 1e-6; return ok; }, exact = (bytes: number) => a.subarray(i, i + bytes).equals(b.subarray(i, i += bytes));
  if (!near(a.readUInt32LE(0))) return false;
  for (let m = 0; m < 3; m++) if (!near(a.readUInt32LE(4 + m * 8) * 48) || !exact(a.readUInt32LE(8 + m * 8) * 2)) return false;
  return i === a.length;
}
test('the shapes the app has are the engine’s', () => { const now = shapes() as Buffer, kept = inflateRawSync(readFileSync(at('Shape/astra-model.bin'))); assert.ok(same(now, kept), STALE); const other = Buffer.from(now); other.writeFloatLE(other.readFloatLE(60_000) + 1e-3, 60_000); assert.ok(!same(other, kept)); assert.equal(readFileSync(at('ModelPlaces.swift'), 'utf8'), placesSwift(), STALE); assert.equal(places().size, 1584); });
test('so is its shader', () => { assert.equal(/^\/\/ source: (\w+)$/m.exec(readFileSync(at('Model.metal'), 'utf8'))?.[1], sourceOf(), STALE); });
