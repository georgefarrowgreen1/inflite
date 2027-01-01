// Stage 1f turned off (app/src/screens/ask/next/going.ts): every page of what's asked here, on the way and at the end, is to the letter what it was before any of that was there.
// going-off-data.json was made then, and `MAKE_OFF=1 node --test app/test/going-off.test.ts` makes it again: only ever right for a change that has nothing to do with this, with `GOING.on` false.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
const { ASKED, asked } = await import('./going-off-asked.ts'), { GOING } = await import('../src/screens/ask/next/going.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), DATA = new URL('./going-off-data.json', import.meta.url);
test('with it off, every page of it is as it was to the letter', async () => {
  /* (and what's known of their days has an answer of its own first: ../src/screens/ask/next/facts-on.ts) */ GOING.on = FACTS.on = false; try {
    const now = await asked(); if (process.env['MAKE_OFF']) writeFileSync(DATA, `[\n${now.join(',\n')}\n]\n`); const was = JSON.parse(readFileSync(DATA, 'utf8')) as unknown[];
    assert.equal(now.length, ASKED.length); for (const [i, x] of now.entries()) assert.deepEqual(JSON.parse(x), was[i], `${ASKED[i]!.who}: ${ASKED[i]!.say.join(' / ')}`);
  } finally { GOING.on = FACTS.on = true; }
});
