// The iPhone app's bike and rider are made from Astra's own shapes and shader (npm run model): this fails when they've been changed since.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { inflateRawSync } from 'node:zlib'; import { join } from 'node:path';
// @ts-expect-error: a plain script
import { places, placesSwift, shapes, sourceOf } from '../model.mjs';

const at = (name: string) => join(import.meta.dirname, '../../ios/Native/Model', name), STALE = 'run npm run model';
test('the shapes the app has are the engine’s', () => { const now = shapes(), kept = inflateRawSync(readFileSync(at('Shape/astra-model.bin'))); assert.ok(kept.equals(now), STALE); assert.equal(readFileSync(at('ModelPlaces.swift'), 'utf8'), placesSwift(), STALE); assert.equal(places().size, 1584); });
test('so is its shader', () => { assert.equal(/^\/\/ source: (\w+)$/m.exec(readFileSync(at('Model.metal'), 'utf8'))?.[1], sourceOf(), STALE); });
