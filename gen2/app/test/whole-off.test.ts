// Stage 1d turned off (app/src/screens/ask/next/whole.ts): what's asked here comes to pages, messages and words for the model that are to the letter what they were before any of it was there, and the model's never asked one small thing by itself.
// whole-off-data.json was made then, and `MAKE_OFF=1 node --test app/test/whole-off.test.ts` makes it again: only ever right for a change that has nothing to do with this, with `WHOLE.on` false.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
const { ASKED, asked } = await import('./whole-off-asked.ts'), { WHOLE } = await import('../src/screens/ask/next/whole.ts'), { smalls } = await import('./mind-rig.ts'), DATA = new URL('./whole-off-data.json', import.meta.url);
test('with it off, Ask is as it was to the letter', async () => {
  WHOLE.on = false; try {
    const now = await asked(); if (process.env['MAKE_OFF']) writeFileSync(DATA, `[\n${now.join(',\n')}\n]\n`); const was = JSON.parse(readFileSync(DATA, 'utf8')) as unknown[];
    assert.equal(now.length, ASKED.length); for (const [i, x] of now.entries()) assert.deepEqual(JSON.parse(x), was[i], ASKED[i]!.say.join(' / ')); assert.equal(smalls.length, 0);
  } finally { WHOLE.on = true; }
});
