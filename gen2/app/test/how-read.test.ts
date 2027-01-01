// The second reader (app/src/screens/ask/next/how-read.ts): the phone's own model, asked one small thing of one thing they've said. What it gives is held to their own words, it can only ever make things easier, and whatever goes wrong with it Ask goes on by the lists alone. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY0 } from './how-clock.ts'; import { addDays } from '../src/parts/words.ts'; import type { Brain } from '../src/screens/ask/mind/types.ts'; import type { HowYouAre, Read1 } from '../src/screens/ask/next/how-types.ts';
await import('./mind-rig.ts'); const Q = await import('../src/screens/ask/next/how-read.ts'), { byWords } = await import('../src/screens/ask/next/how-lists.ts'), { fieldTokens, tokens } = await import('../src/screens/ask/mind/brain.ts');
const T = DAY0, never = new AbortController().signal; type Runs = Parameters<Brain['run']>[0];
const brain = (does: (o: Runs) => unknown, size: 'large' | 'small' = 'large'): Brain => ({ size, room: size === 'large' ? 8192 : 4096, name: 'stand-in', run: async (o: Runs) => { const x = await does(o); return x == null ? null : typeof x === 'string' ? { text: x } : { text: '', json: x }; } }) as unknown as Brain;
const me = (words: string, is: Read1['is'] = 'ill', more: Partial<Read1> = {}): Read1 => ({ whose: 'me', is, when: 'now', words, ...more }), read = (said: string, x: unknown, size?: 'large' | 'small') => { Q.readAfresh(); return Q.readHow({ said, brain: brain(() => x, size), signal: never }); };

test('R1: what it’s asked is small enough for either phone, and only their own words go in', async () => {
  const all = tokens(Q.READS) + Q.READ_SHAPE.reduce((n, f) => n + fieldTokens(f), 0) + tokens(`“${Q.given('x'.repeat(50) + ' and so on'.repeat(400))}”`); assert.ok(all <= 500, `${all}`); assert.equal(Q.READING.most, 40); assert.ok(all + 40 < 4096 * .2);
  let had: Runs | undefined; Q.readAfresh(); const long = `I’ve got a cold ${'and the hills are long '.repeat(200)} so what about Thursday?`; await Q.readHow({ said: long, brain: brain((o) => { had = o; return me('got a cold'); }), signal: never }); assert.ok(had!.text.length <= 422); assert.match(had!.text, /^“I’ve got a cold/); assert.match(had!.text, /what about Thursday\?”$/);
  assert.deepEqual(Object.keys(had!).sort(), ['instructions', 'most', 'shape', 'signal', 'text']); assert.equal(had!.most, 40);
});
test('what it says is only gone by where the words are theirs', async () => {
  assert.deepEqual(await read('I’ve got a stinking cold', me('got a stinking cold')), me('got a stinking cold')); assert.deepEqual(await read('I’ve got  a\nCOLD', me('i\'ve got a cold')), me('i\'ve got a cold'), 'one kind of apostrophe, and one space');
  assert.equal(await read('Make me a hard hour', me('I feel dreadful')), null, 'words they never said'); assert.equal(await read('Make me a hard hour', me('')), null); assert.equal(await read('Make me a hard hour', { whose: 'me', is: 'ill', when: 'now' }), null); assert.equal(await read('I am ill', me('I')), null); assert.equal(await read(`ill ${'very '.repeat(40)}ill`, me(`ill ${'very '.repeat(40)}ill`)), null, 'more than a few');
  assert.deepEqual(await read('Make me a hard hour', { whose: 'nobody', is: 'well', when: 'now' }), { whose: 'nobody', is: 'well', when: 'now', words: '' });
});
test('R3: whatever goes wrong with it, it’s as if it had said nothing', async () => {
  for (const bad of ['no', '{"whose":"me","is":"ill"', 'x'.repeat(4000), null, {}, { whose: 'them', is: 'ill', when: 'now', words: 'got a cold' }, { whose: 'me', is: 'poorly', when: 'now', words: 'got a cold' }, { whose: 'me', is: 'ill', when: 'soon', words: 'got a cold' }, { whose: ['me'], is: { a: 1 }, when: 3, words: 5 }]) assert.equal(await read('I’ve got a cold', bad), null, JSON.stringify(bad)?.slice(0, 60));
  assert.deepEqual(await read('I’ve got a cold', JSON.stringify(me('got a cold'))), me('got a cold'), 'as text, where that’s how it comes'); Q.readAfresh(); assert.equal(await Q.readHow({ said: 'I’ve got a cold', brain: brain(() => { throw new Error('no'); }), signal: never }), null); assert.equal(await Q.readHow({ said: 'I’ve got a cold', brain: null, signal: never }), null);
});
test('R3: one that never answers is stopped, and nobody waits for it past its time', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); Q.readAfresh(); for (const [size, ms] of [['large', Q.READING.large], ['small', Q.READING.small]] as const) { let its: AbortSignal | undefined; const got = Q.readHow({ said: 'I’ve got a cold', brain: brain((o) => { its = o.signal; return new Promise(() => {}); }, size), signal: never }); t.mock.timers.tick(ms - 1); assert.equal(its!.aborted, false); t.mock.timers.tick(2); assert.equal(await got, null); assert.equal(its!.aborted, true); }
});
test('R4: twice nothing, and it’s let be until InFlite’s next opened; one that they stop isn’t counted', async () => {
  Q.readAfresh(); let n = 0; const no = brain(() => { n++; return null; }), ask = (signal: AbortSignal = never) => Q.readHow({ said: 'I’ve got a cold', brain: no, signal });
  for (let i = 0; i < 3; i++) { const stop = new AbortController(), slow = Q.readHow({ said: 'I’ve got a cold', brain: brain(() => new Promise(() => {})), signal: stop.signal }); stop.abort(); assert.equal(await slow, null); } assert.equal(Q.mayRead(no), true);
  await ask(); assert.equal(Q.mayRead(no), true); await Q.readHow({ said: 'I’ve got a cold', brain: brain(() => me('got a cold')), signal: never }); await ask(); assert.equal(Q.mayRead(no), true, 'one that came is a new beginning'); await ask(); assert.equal(Q.mayRead(no), false); await ask(); assert.equal(n, 3); Q.readAfresh(); await ask(); assert.equal(n, 4);
});

/* ---- the two put together: each cell ---- */
const COLD: HowYouAre = { is: 'ill', part: 'cold', since: addDays(T, -1), quote: 'I’ve got a cold', by: 'both' }, both = (said: string, model: Read1 | null, had: HowYouAre | null = null, no?: string[], more: Partial<Parameters<typeof Q.together>[0]> = {}) => Q.together({ words: byWords(said, T, had), model, had, said, today: T, ...(no ? { no: no.map((words) => ({ words, at: Date.now() })) } : {}), ...more });
const NOT: [string, Read1][] = [['somebody else', me('', 'ill', { whose: 'other' })], ['nobody', me('', 'ill', { whose: 'nobody' })], ['past', me('got a cold', 'ill', { when: 'past' })], ['later', me('got a cold', 'ill', { when: 'later' })], ['well', me('got a cold', 'well')]];
test('R7: the lists are sure', () => {
  const said = 'I’ve got a cold', a = both(said, me('got a cold')); assert.equal(a.weighed.how, 'surely'); assert.equal(a.weighed.is!.by, 'both'); assert.equal(a.weighed.is!.part, 'cold'); assert.equal(a.weighed.is!.since, T); assert.equal(a.weighed.just, true); assert.equal(a.keep, a.weighed.is); assert.equal(a.weighed.asks, undefined);
  for (const [why, m] of NOT) { const x = both(said, m); assert.equal(x.weighed.how, 'maybe', why); assert.equal(x.weighed.asks, true); assert.equal(x.weighed.is!.by, 'words'); assert.equal(x.keep!.asks, true, 'it’s kept as a question'); }
  const n = both(said, null); assert.equal(n.weighed.how, 'surely'); assert.equal(n.weighed.is!.by, 'words'); assert.equal(n.weighed.asks, undefined, 'none isn’t a difference');
});
test('R7: the lists aren’t sure', () => {
  const said = 'I’ve been in bed two days with it', w = byWords(said, T); if (w.how !== 'maybe') assert.fail(`the lists say ${w.how} now, so this needs other words`); const a = both(said, me('in bed two days')); assert.equal(a.weighed.how, 'surely'); assert.equal(a.weighed.is!.by, 'both');
  for (const m of [...NOT.slice(0, 2).map(([, x]) => x), null]) { const x = both(said, m); assert.equal(x.weighed.how, 'maybe'); assert.equal(x.weighed.asks, true); assert.equal(x.weighed.is!.by, 'words'); }
});
test('R7: the lists say nothing', () => {
  const said = 'Make me intervals with this hammering in my head', a = both(said, me('this hammering in my head')); assert.equal(byWords(said, T).how, 'no'); assert.equal(a.weighed.how, 'maybe'); assert.equal(a.weighed.asks, true); assert.equal(a.weighed.is!.by, 'model'); assert.equal(a.weighed.is!.quote, 'this hammering in my head'); assert.equal(a.weighed.is!.worse, undefined, 'it never says how bad');
  assert.equal(both(said, me('this hammering in my head'), null, ['this hammering in my head']).weighed.how, 'no', 'they’ve said that it wasn’t so'); for (const m of [me('', 'ill', { whose: 'other' }), me('', 'well', { whose: 'nobody' }), null]) { const x = both(said, m); assert.equal(x.weighed.how, 'no'); assert.equal(x.keep, undefined); assert.equal(x.clear, undefined); }
  for (const m of [me('this hammering in my head'), me('this hammering in my head', 'well'), me('', 'ill', { whose: 'other' }), null]) { const x = both(said, m, COLD); assert.equal(x.weighed.how, 'surely'); assert.equal(x.weighed.is, COLD, 'what’s kept is what’s kept'); assert.equal(x.keep, undefined); assert.equal(x.clear, undefined); }
});
test('R7: they say that they’re better', () => {
  const over = 'I’m all better', part = 'I’m better now'; assert.deepEqual(both(over, me('all better', 'well'), COLD), { weighed: { how: 'no', is: null, just: true, cleared: true }, all: [], clear: true }); assert.equal(both(part, me('better now', 'well'), COLD).clear, true);
  assert.equal(both(over, null, COLD).clear, true); const p = both(part, null, COLD); assert.equal(p.clear, undefined); assert.equal(p.weighed.how, 'maybe'); assert.equal(p.weighed.asks, true);
  for (const s of [over, part]) for (const m of [me('better', 'ill'), me('', 'well', { whose: 'nobody' }), me('better', 'well', { when: 'later' })]) { const x = both(s, m, COLD); assert.equal(x.clear, undefined, s); assert.equal(x.weighed.how, 'maybe'); assert.equal(x.weighed.asks, true); assert.equal(x.weighed.is, COLD); }
});
test('what it makes of something is never by itself enough to say how bad it is, or to take away what the lists say', () => {
  const x = both('I’ve got a fever', me('got a fever', 'well')); assert.equal(x.weighed.how, 'maybe'); assert.equal(x.weighed.is!.worse, true); assert.equal(both('I’ve got a fever', me('got a fever')).weighed.is!.worse, true); assert.equal(both('I’ve got a cold', me('got a cold', 'hurt')).weighed.is!.is, 'ill', 'what kind it is is the lists’, where they’ve one');
  const chest = both('It’s gone to my chest', null, COLD); assert.equal(chest.weighed.how, 'surely'); assert.equal(chest.weighed.is!.worse, true); assert.equal(chest.weighed.is!.since, COLD.since); assert.equal(both('My knee gives way when I walk', null).weighed.is!.is, 'hurt');
});
