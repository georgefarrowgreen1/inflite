// With stage 1e's switch back (FACTS.on, app/src/screens/ask/next/facts-on.ts), Ask's own tests are as they were: each that it touches is run again with it off, by itself. And what was kept while it was on opens, reads and goes once it's off.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process';
import { clockAt } from './how-clock.ts';
const { life } = await import('./facts-off-asked.ts'), R = await import('./mind-rig.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts');
const here = new URL('.', import.meta.url), off = `data:text/javascript,import { FACTS } from ${JSON.stringify(new URL('../src/screens/ask/next/facts-on.ts', here).href)}; FACTS.on = false;`;
const FILES = ['plain-ask', 'mind', 'mind-truth', 'mind-writes', 'mind-talk', 'mind-mend', 'mind-decide', 'mind-change', 'mind-once', 'mind-read', 'mind-past', 'mind-safe', 'mind-care', 'mind-trial', 'how-talk', 'how-held', 'how-page', 'talk-keep', 'talk-page', 'talk-join', 'talk-given', 'native-mind'];
for (const f of FILES) test(`${f}, with it off`, async () => {
  const env = { ...process.env }; delete env['NODE_TEST_CONTEXT']; const got = await new Promise<{ bad: boolean; said: string }>((ok) => { execFile(process.execPath, ['--import', off, new URL(`${f}.test.ts`, here).pathname], { env, maxBuffer: 1 << 26 }, (e, out) => ok({ bad: !!e, said: out })); }); assert.ok(/^# pass [1-9]/m.test(got.said) || /^ℹ pass [1-9]/m.test(got.said), got.said.slice(-600)); assert.equal(got.bad, false, got.said.split('\n').filter((l) => /^not ok|^✖/.test(l)).join('\n'));
});

const { K, M, W, last, me, state, store, world } = R, soon = (ms = 30) => new Promise<void>((ok) => { setTimeout(ok, ms); }); K.KEEPS.write = 10;
/** Shut by iOS, and opened again: nothing's left but what this phone holds. */
const shut = async (lost = false): Promise<void> => { const had = [...store]; state.value = 'out'; await soon(5); store.clear(); if (!lost) for (const [k, v] of had) store.set(k, v); const was = me.peek(); me.value = null as never; me.value = { ...was }; state.value = 'in'; W.PACE.wait = 0; await soon(5); };
test('what was kept with it on opens and reads with it off, goes on from there, and is moved by gold as it was put forward', async () => {
  try {
    await life(); clockAt('2027-01-12', '09:00'); await shut(true); world.key = 'open'; await K.bringTalk(); world.small = { there: () => ({ there: 'yes' }) } as never; R.model(() => null, () => null); const m = await R.asks('Ada’s coming on Saturday. Can I still get my long ride in?'); assert.ok(m.built); await soon(80); FACTS.on = false; await shut(); assert.equal(await K.bringTalk(), true); assert.equal(last().reply!.title, 'Yes, if you’re out by 7:30'); const eight = await R.asks('Make it eight', { of: last().id }); assert.equal(eight.built, undefined); assert.match(JSON.stringify(eight.change!.steps), /2027-01-16T08:00/); await M.keep(eight.id); assert.equal((await R.live('Long ride'))[0]!.starts, '2027-01-16T08:00:00.000Z');
    await life(); const day = await R.asks('What’s on Thursday?'); assert.equal(day.built, undefined); const fri = await R.asks('And Friday?', { of: day.id }); assert.equal(fri.built, undefined); assert.equal(fri.state, 'made');
  } finally { FACTS.on = true; await R.clear(); }
});
