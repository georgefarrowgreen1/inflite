// With stage 1d's switch back (WHOLE.on, app/src/screens/ask/next/whole.ts), Ask's own tests are as they were: each of them is run again with it off, by itself. And what was kept while it was on opens, reads and goes once it's off.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process';
import * as R from './mind-rig.ts';
const { HOW } = await import('../src/screens/ask/next/on.ts'), { WHOLE } = await import('../src/screens/ask/next/whole.ts'), { wordsIn } = await import('../src/screens/ask/mind/change.ts');
const here = new URL('.', import.meta.url), off = `data:text/javascript,import { WHOLE } from ${JSON.stringify(new URL('../src/screens/ask/next/whole.ts', here).href)}; WHOLE.on = false;`;
/** (these two turn it on and off for themselves, and hold how it is with it off as well as on: run with it off from the start they'd only find it back on) */
const OWN: Record<string, string> = { 'mind-asked-for': 'what may change anything is there for whoever asks for it', 'talk-keep': 'an answer that’s just come is held at once' };
const FILES = ['mind', 'mind-writes', 'mind-tell', 'mind-read', 'mind-private', 'mind-kind', 'mind-asked-for', 'mind-mend', 'mind-mend-378', 'how-held', 'how-talk', 'talk-keep', 'talk-page'];
for (const f of FILES) test(`${f}, with it off`, async () => {
  const env = { ...process.env }; delete env['NODE_TEST_CONTEXT']; const got = await new Promise<{ bad: boolean; said: string }>((ok) => { execFile(process.execPath, ['--import', off, ...(OWN[f] ? [`--test-skip-pattern=${OWN[f]}`] : []), new URL(`${f}.test.ts`, here).pathname], { env, maxBuffer: 1 << 26 }, (e, out) => ok({ bad: !!e, said: out })); }); assert.ok(/^# pass [1-9]/m.test(got.said) || /^ℹ pass [1-9]/m.test(got.said), got.said.slice(-600)); assert.equal(got.bad, false, got.said.split('\n').filter((l) => /^not ok|^✖/.test(l)).join('\n'));
});

const { K, M, W, asks, last, me, model, state, store, world } = R, soon = (ms = 30) => new Promise<void>((ok) => { setTimeout(ok, ms); }); await R.person('Ada Lind', 'ada@lind.example');
/** Shut by iOS, and opened again: nothing's left but what this phone holds. */
const shut = async (lost = false): Promise<void> => { const had = [...store]; state.value = 'out'; await soon(5); store.clear(); if (!lost) for (const [k, v] of had) store.set(k, v); const was = me.peek(); me.value = null as never; me.value = { ...was }; state.value = 'in'; W.PACE.wait = 0; world.fail = {}; await soon(5); }, begun = async () => { await R.clear(); await shut(true); world.key = 'open'; await K.bringTalk(); };
const SOUP = { title: 'Leek soup', short: 'Thick and plain.', items: [{ thing: 'Leeks', amount: '2' }], steps: [{ do: 'Soften the leeks for 10 minutes.' }] }, tells = async ({ look }: R.Turn) => { await look('write_message', { to: ['Ada'], say: 'I can’t make Saturday', way: 'mail' }); return { title: 'A message for Ada', keep: 'Send it' }; }, sorted = () => ({ points: [{ words: 'I can’t make Saturday', is: 'say' }, { words: 'the party', is: 'keep back' }], ready: true });
K.KEEPS.write = 10;
test('what was kept with it on opens and reads with it off, and a message in it goes as it is', async () => {
  try {
    await begun(); model(() => SOUP); await asks('Give me a recipe for leek soup'); await soon(60); WHOLE.on = false; await shut(); assert.equal(await K.bringTalk(), true); assert.equal(last().reply!.title, 'Leek soup'); assert.match(JSON.stringify(last().reply), /Soften the leeks/); model(() => ({ title: 'For six, then' })); const m = await asks('For six people'); assert.equal(m.state, 'made', m.wrong); assert.equal(m.sheet, undefined);
    WHOLE.on = true; await begun(); world.small['points'] = sorted; model(tells); const was = await asks('Tell Ada I can’t make Saturday, but don’t mention the party'); assert.deepEqual(wordsIn(was.change!)[0]!.kept, ['the party']); await soon(60); WHOLE.on = false; await shut(); assert.equal(await K.bringTalk(), true); assert.match(JSON.stringify(last().change!.blocks), /Left out: the party/);
    // (and its button says what it says, like any other words)
    model(() => ({ title: 'What should it say of the party?' })); await asks('Put in “the party”'); assert.equal(world.mails.length, 0); assert.equal(R.of(was.id).state, 'made'); const waits = M.minded.peek().findLast((x) => x.change)!; await M.keep(waits.id); assert.equal(R.of(waits.id).state, 'done', R.of(waits.id).wrong); assert.deepEqual(world.mails.map((x) => x.text), ['Ada, I can’t make Saturday.']);
  } finally { WHOLE.on = true; await R.clear(); }
});
test('with how they are off and this on, a sheet, a change to it and a message are as they ever are', async () => {
  HOW.on = false; try {
    await begun(); model(() => SOUP, () => ({ ...SOUP, items: [{ thing: 'Leeks', amount: '6' }] })); await asks('Give me a recipe for leek soup'); const m = await asks('For six people'); assert.equal(m.sort, 'change', m.wrong); assert.match(JSON.stringify(m.reply), /"6 [Ll]eeks|Leeks, 6|6/); assert.deepEqual(m.sheet!.given, ['for six people']);
    await begun(); world.small['points'] = sorted; model(tells); assert.equal(wordsIn((await asks('Tell Ada I can’t make Saturday, but don’t mention the party')).change!)[0]!.text, 'Ada, I can’t make Saturday.'); model(() => ({ title: 'Nothing’s on tomorrow' })); await asks('Yes I have'); assert.equal(last().how, undefined);
  } finally { HOW.on = true; await R.clear(); }
});
