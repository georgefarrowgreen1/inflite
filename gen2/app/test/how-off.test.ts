// Stage 1c turned off (app/src/screens/ask/next/on.ts): twenty things asked, and every page, every session, everything in the diary and every word the model was given are to the letter what they were before any of it was there.
// how-off-data.json was made then. `MAKE_OFF=1 node --test app/test/how-off.test.ts` makes it again, which is only ever right for a change that's nothing to do with how they are, with `HOW.on` false.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
import { byModel } from './facts-by.ts';
const { ASKED, asked } = await import('./how-off-asked.ts'), { HOW, HOW_ROW } = await import('../src/screens/ask/next/on.ts'), { readings, store, world } = await import('./mind-rig.ts'), DATA = new URL('./how-off-data.json', import.meta.url);
test('with it off, Ask is as it was to the letter', byModel(async () => {
  HOW.on = false; try {
    const now = await asked(); if (process.env['MAKE_OFF']) writeFileSync(DATA, `[\n${now.join(',\n')}\n]\n`); const was = JSON.parse(readFileSync(DATA, 'utf8')) as unknown[];
    assert.equal(now.length, ASKED.length); for (const [i, x] of now.entries()) assert.deepEqual(JSON.parse(x), was[i], ASKED[i]!.say); assert.equal([...store.keys()].some((k) => k.startsWith(HOW_ROW)), false); assert.equal(readings.length, 0);
  } finally { HOW.on = true; }
}));
