// What Ask says could be asked of it: every one is understood, answered or made into a plan, at the hours it's shown.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { join } from 'node:path';
import { ASKS, asks } from '../src/parts/asks.ts'; import { answer } from '../src/screens/ask/answers.ts'; import { helpersOf } from '../src/screens/ask/hive.ts'; import { propose } from '../src/screens/ask/planner.ts'; import { understand } from '../src/screens/ask/read.ts'; import type { Records } from '../src/screens/ask/records.ts';
import { records } from './ask-world.ts';

const HIVE = join(import.meta.dirname, '../../packages/hive/roof'), hive = helpersOf(await import(join(HIVE, 'local-router.js')), await import(join(HIVE, 'local-capabilities.js')));
async function comes(q: string, r: Records): Promise<string> {
  const i = understand(q, r.clock, { hive }), t = { typed: q, facts: [] }; let n = 0; if (i.kind === 'ask') { const a = await answer(i, r, t); return `ask ${a.say}`; } if (i.kind === 'plan') { const p = await propose(i, r, { ...t, id: () => `itm_${++n}` }); return 'no' in p ? `no ${p.no.say}` : `plan ${p.plan.steps.map((s) => s.say).join(' / ')}`; } return i.kind === 'sum' ? `sum ${JSON.stringify(i)}` : `${i.kind} (nothing it knows how to do)`;
}
test('each is something Ask understands, and what comes of it is an answer or a plan', async () => {
  const wrong: string[] = []; for (const [q] of ASKS) { const x = await comes(q, records()); if (process.env.SAY) console.log(`${q}  →  ${x}`); if (!/^(ask|plan|sum) /.test(x) || /found|Nothing matches|doesn’t know|didn’t|no today/.test(x)) wrong.push(`${q}: ${x}`); } assert.deepEqual(wrong, []);
});
test('they’re each there once, and short enough for a phone', () => { assert.ok(ASKS.length >= 20); assert.equal(new Set(ASKS.map((x) => x[0])).size, ASKS.length); for (const [q] of ASKS) assert.ok(q.length <= 52, q); });
test('at every hour one that’s for then comes first where there is one, and “tomorrow” isn’t offered by itself after midnight', () => {
  for (let h = 0; h < 24; h++) { const all = asks(h), first = ASKS.find((x) => x[0] === all[0])!; assert.equal(new Set(all).size, all.length); assert.equal(first[1] !== undefined, h >= 5, String(h)); assert.equal(all.includes('What’s on tomorrow?'), h >= 16, String(h)); assert.equal(all.includes('What’s on today?'), h >= 5 && h < 12, String(h)); }
});
