// Stage 1e turned off (app/src/screens/ask/next/facts-on.ts): what's asked here about a day comes to pages, messages to the model and reads of InFlite that are to the letter what they were before any of it was there, with no model, an honest one, a silent one and a lying one, large and small.
// facts-off-data.json was made then, and `MAKE_OFF=1 node --test app/test/facts-off.test.ts` makes it again: only ever right for a change that has nothing to do with this, with `FACTS.on` false.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
const { ASKED, WAYS, asked } = await import('./facts-off-asked.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), DATA = new URL('./facts-off-data.json', import.meta.url);
/** (each thing that came of any of them is there once, as most of them come to the same) */
interface Kept { parts: unknown[]; all: { say: string; how: string; came: Record<string, number> }[] }
test('with it off, Ask is as it was to the letter', async () => {
  FACTS.on = false; try {
    const now = await asked(); if (process.env['MAKE_OFF']) { const parts: string[] = [], at = (x: unknown): number => { const s = JSON.stringify(x), i = parts.indexOf(s); return i >= 0 ? i : parts.push(s) - 1; }, all = now.map((x) => JSON.stringify({ say: x.say.join(' / '), how: `${x.how} ${x.size}`, came: Object.fromEntries(Object.entries(x.came).map(([k, v]) => [k, at(v)])) })); writeFileSync(DATA, `{"parts":[\n${parts.join(',\n')}\n],"all":[\n${all.join(',\n')}\n]}\n`); }
    const was = JSON.parse(readFileSync(DATA, 'utf8')) as Kept; assert.equal(now.length, ASKED.length * WAYS.length); assert.equal(was.all.length, now.length);
    for (const [i, x] of now.entries()) { const w = was.all[i]!, name = `${x.say.join(' / ')}, ${x.how} ${x.size}`; assert.equal(`${w.say}, ${w.how}`, name); for (const k of ['pages', 'things', 'asked', 'runs'] as const) assert.deepEqual(x.came[k], was.parts[w.came[k]!], `${name}: ${k}`); assert.ok(!JSON.stringify(x.came).includes('"built"')); }
  } finally { FACTS.on = true; }
});
