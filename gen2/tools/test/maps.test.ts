// What a build says its maps come to, and that none of one is in the first load.
import { test } from 'node:test'; import assert from 'node:assert/strict';
const { mapsOf } = await import(String('../build.mjs')) as { mapsOf(outputs: object, first: string[], text: (f: string) => string): { bytes: number; early: string[] } }, part = (inputs: Record<string, number>) => ({ bytes: Object.values(inputs).reduce((a, b) => a + b, 0), inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, { bytesInOutput: v }])) }), noise = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(33 + i * 7919 % 89)).join('');
test('a map’s share of each file is counted, and the rest of it isn’t', () => {
  const outputs = { app: part({ 'app/src/main.tsx': 900, 'packages/ui/src/more/map.tsx': 100 }), map: part({ 'packages/ui/src/map/map.tsx': 1000 }), trip: part({ 'app/src/screens/trip.tsx': 500, 'app/src/parts/map/engine.ts': 500 }) }, whole = mapsOf({ map: outputs.map }, [], () => noise(1000)).bytes; assert.ok(whole > 0);
  assert.deepEqual(mapsOf(outputs, ['app'], () => noise(1000)), { bytes: Math.round(whole * 1.5), early: [] });
});
test('a map in the first load is named. Whether it’s dark, and what forgets kept maps, may be', () => {
  const first = part({ 'packages/ui/src/map/theme.ts': 10, 'app/src/parts/map/kept.ts': 10, 'app/src/parts/map/engine.ts': 10, 'packages/ui/src/map/live.ts': 10 }); assert.deepEqual(mapsOf({ app: first }, ['app'], () => noise(40)).early, ['app/src/parts/map/engine.ts', 'packages/ui/src/map/live.ts']);
});
