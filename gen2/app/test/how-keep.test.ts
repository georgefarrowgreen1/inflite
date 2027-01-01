// How they are, kept on this phone (app/src/screens/ask/next/how-keep.ts): locked, brought back, and gone with whoever it's of. Nobody in it is real.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY0 } from './how-clock.ts'; import type { HowYouAre } from '../src/screens/ask/next/how-types.ts'; import * as R from './mind-rig.ts'; const { H, K, M, me, state, store, world } = R, { HOW, HOW_ROW } = await import('../src/screens/ask/next/on.ts');
const soon = (ms = 20) => new Promise<void>((ok) => { setTimeout(ok, ms); }), rows = () => [...store].filter(([k]) => k.startsWith(HOW_ROW)), ILL: HowYouAre = { is: 'ill', part: 'cold', since: DAY0, quote: 'I’ve got a stinking cold', by: 'both' };
/** Shut, and opened again: nothing's left but what this phone holds. */
const shut = async (then?: () => void): Promise<void> => { const had = [...store]; state.value = 'out'; await soon(5); assert.equal(H.held.value, null, 'gone from the page'); store.clear(); for (const [k, v] of had) store.set(k, v); then?.(); const was = me.peek(); me.value = null as never; me.value = { ...was }; state.value = 'in'; await soon(5); };
beforeEach(async () => { R.wipe(); state.value = 'out'; const was = { account: 'acc_ada', name: 'Ada', role: 'owner', zone: 'Europe/London', epoch: 1, has: {} }; me.value = null as never; me.value = was; state.value = 'in'; await soon(5); world.key = 'open'; HOW.on = true; });

test('it’s locked, and nothing of it can be read here', async () => {
  await H.keepHow(ILL); assert.equal(rows().length, 1); const all = JSON.stringify([...store]); for (const w of ['cold', 'stinking', 'ill"', 'quote', DAY0]) assert.ok(!all.includes(w), w); assert.equal(H.held.value!.is, ILL);
});
test('it comes back when InFlite’s next opened, with what they said wasn’t so', async () => {
  await H.clearHow({ at: 5, not: ['spinning'] }); await H.keepHow(ILL); await H.askedHow(DAY0); await shut(); await H.bringHow(); const h = H.held.value!; assert.deepEqual(h.is, ILL); assert.equal(h.asked, DAY0); assert.equal(h.well, 5); assert.deepEqual(h.no, [{ words: 'spinning', at: 5 }]);
});
test('asked about once, it isn’t again for as long as it’s the same thing, and something else is', async () => { await H.keepHow(ILL); await H.askedHow(DAY0); await H.keepHow({ ...ILL, still: DAY0 }); assert.equal(H.held.value!.asked, DAY0); await H.keepHow({ ...ILL, is: 'hurt', part: 'knee' }); assert.equal(H.held.value!.asked, undefined); });
test('with the key shut it’s only in this page, and nothing’s written', async () => { await shut(() => { world.key = 'locked'; }); await H.keepHow(ILL); assert.equal(H.held.value!.is, ILL); assert.equal(rows().length, 0); await shut(); await H.bringHow(); assert.equal(H.held.value, null); });
test('cleared, there’s nothing of it left but when they said so', async () => { await H.keepHow(ILL); await H.clearHow({ at: 77 }); await shut(); await H.bringHow(); assert.equal(H.held.value!.is, null); assert.equal(H.held.value!.well, 77); assert.equal(JSON.stringify(H.held.value).includes('cold'), false); });
test('it goes as they sign out, as somebody else signs in, and with a new key', async () => {
  await H.keepHow(ILL); state.value = 'out'; await soon(5); assert.equal(rows().length, 0); assert.equal(H.held.value, null); state.value = 'in'; me.value = null as never; me.value = { account: 'acc_ada', name: 'Ada', role: 'owner', zone: 'Europe/London', epoch: 1, has: {} }; await soon(5);
  await H.keepHow(ILL); me.value = { ...me.peek(), account: 'acc_ben' }; await soon(5); assert.equal(rows().length, 0); assert.equal(H.held.value, null); me.value = { ...me.peek(), account: 'acc_ada' }; await soon(5);
  await H.keepHow(ILL); assert.equal(rows().length, 1); me.value = { ...me.peek(), epoch: 2 }; await soon(5); assert.equal(rows().length, 0); assert.equal(H.held.value, null); await H.keepHow(ILL); assert.equal(H.held.value!.epoch, 2);
});
test('somebody else’s row is nobody’s here', async () => { await H.keepHow(ILL); await shut(() => { me.value = { ...me.peek(), account: 'acc_jo' }; }); await H.bringHow(); assert.equal(H.held.value, null); });
test('the end of a talk isn’t the end of it', async () => { await H.keepHow(ILL); await K.dropTalk(); M.afresh(); await soon(); assert.equal(H.held.value!.is, ILL); assert.equal(rows().length, 1); });
test('two at once: the last is what’s so', async () => { void H.keepHow(ILL); void H.keepHow({ ...ILL, worse: true }); await H.keepHow({ ...ILL, is: 'hurt', part: 'knee' }); await shut(); await H.bringHow(); assert.equal(H.held.value!.is!.part, 'knee'); });
test('kept as it’s being let go of, nothing’s left behind', async () => { const w = H.keepHow(ILL); H.dropHow(); await w; await soon(); assert.equal(rows().length, 0); assert.equal(H.held.value, null); });
test('one that’s spoilt is nothing, and nothing’s thrown', async () => {
  for (const spoil of [(v: string) => v.slice(0, 40), () => 'x', () => '{"v":1}', (v: string) => v.replace(/[A-Za-z]/g, 'A')]) { await H.keepHow(ILL); await shut(() => { for (const [k, v] of rows()) store.set(k, spoil(v)); }); await H.bringHow(); assert.equal(H.held.value, null); await H.keepHow(ILL); assert.equal(H.held.value!.is, ILL, 'and it can be kept again'); }
});
test('what’s said before it’s come back is what’s so', async () => { await H.keepHow(ILL); await shut(); const now: HowYouAre = { ...ILL, is: 'hurt', part: 'knee' }; void H.keepHow(now); await H.bringHow(); assert.deepEqual(H.held.value!.is, now); });
test('turned off, it’s swept, and nothing’s kept', async () => { await H.keepHow(ILL); await shut(() => { HOW.on = false; }); await H.bringHow(); assert.equal(rows().length, 0); assert.equal(H.held.value, null); await H.keepHow(ILL); assert.equal(H.held.value, null); assert.equal(rows().length, 0); HOW.on = true; });
