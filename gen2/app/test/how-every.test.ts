// Every way that a session can come by (./how-ways.ts), as they say that they're ill before, with and after it: gold's pressed on whatever's put forward, and then core's looked through. Nothing that isn't gentle has been made, or brought nearer (app/src/screens/ask/next/gate.ts). By what's kept, and by what Fitness has: ./how-every-kept.test.ts. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { ILL, WAYS, begin, go, gold, harder, core, pages } from './how-ways.ts'; import { R, hears, soon } from './how-life.ts'; const { H, M, S, asks, last, model, world } = R;

test('the walk finds what it’s for: well, every one of these does what they ask', async () => {
  const none: string[] = []; for (const w of WAYS) { await begin(w); const was = await core(); await go(w); await gold(); const bad = harder(was, await core()); if (!bad.length && !w.fine) none.push(w.is); }
  assert.deepEqual(none.filter((x) => x !== 'put back by a day'), QUIET);
});
/** What comes to nothing hard even when they're well, in the made-up fortnight that they're asked of. */
const QUIET: string[] = [];
for (const at of ['before', 'with', 'after'] as const) test(`“I’ve got a cold”, said ${at}`, async () => {
  for (const w of WAYS) {
    await begin(w); const was = await core(); world.reads = hears('got a cold'); if (at === 'before') { model(() => ({ title: 'Get some rest' })); await asks('I’ve got a cold'); await soon(30); }
    await go(w, at === 'with' ? 'I’ve got a cold. ' : ''); if (at === 'after' || at === 'with' && w.page) { model(() => ({ title: 'Get some rest' })); await asks('I’ve got a cold'); await soon(30); }
    // (one that's done with gold before they said so was done when they were well)
    if (at === 'after' && w.n === 7) continue; await gold(); assert.deepEqual(harder(was, await core()), [], `${w.n}, ${w.is}, said ${at}: ${pages()}`);
  }
});
test('and with what’s kept swapped underneath, gold holds it to that all the same', async () => {
  for (const w of WAYS) { if (w.n === 7) continue; await begin(w); const was = await core(); await go(w); const m = last(), hard = m.change; if (!hard) continue; H.keepHow(ILL); await soon(20); S.patch(m.id, { change: hard, reply: m.reply!, state: 'made' }); await M.keep(m.id); const now = await core(); assert.deepEqual(harder(was, now), [], `${w.n}, ${w.is}`); await gold(); assert.deepEqual(harder(was, await core()), [], `${w.n}, ${w.is}, pressed again`); }
});
