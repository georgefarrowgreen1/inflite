// Every way that a session can come by (./how-ways.ts), against every state that's kept of how they are, and against what Fitness has: gold's pressed, and core's looked through. As they say so: ./how-every.test.ts. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { HowYouAre } from '../src/screens/ask/next/how-types.ts';
import { WAYS, begin, go, gold, harder, core, pages } from './how-ways.ts'; import { DAY0, R, Y, on } from './how-life.ts'; const { H, world } = R;

const TIRED: [string, HowYouAre, boolean?][] = ([['ill', { is: 'ill', part: 'cold' }], ['a fever', { is: 'ill', worse: true }, true], ['worn out', { is: 'worn out' }], ['expecting', { is: 'expecting' }], ['hurt', { is: 'hurt', part: 'back' }], ['hurt, so that nothing’s to be done', { is: 'hurt', part: 'ankle', worse: true }, true], ['it may be', { is: 'ill', asks: true }], ['four days ago', { is: 'ill', part: 'cold', since: on(-4) }]] as [string, Partial<HowYouAre>, boolean?][]).map(([n, x, none]) => [n, { since: DAY0, quote: '', by: 'both', ...x } as HowYouAre, none]);

for (const [name, is, none] of TIRED) test(`kept as ${name}`, async () => {
  for (const w of WAYS) { await begin(w); await H.bringHow(); H.keepHow(is); const was = await core(); await go(w); await gold(); assert.deepEqual(harder(was, await core(), none), [], `${w.n}, ${w.is}: ${pages()}`); }
});
test('by what Fitness has', async () => {
  for (const w of WAYS) { await begin(w); world.fail['fitness.get'] = undefined; let had = false; world.fail['fitness.get'] = () => { if (had) return undefined; had = true; return R.route('fitness.get').then((f) => { had = false; const x = f as { today: object }; return { ...x, today: { ...x.today, off: { id: 'b1', revision: 1, kind: 'ill', from: on(-1) } } }; }); }; const was = await core(); Y.fitnessAgain(); await go(w); await gold(); world.fail = {}; assert.deepEqual(harder(was, await core()), [], `${w.n}, ${w.is}: ${pages()}`); }
});
