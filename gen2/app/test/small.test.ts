// The one way the model's asked one small thing by itself (app/src/screens/ask/next/small.ts): it has no look-ups, it's held to the shape it was given, and whatever goes wrong comes to nothing for whoever asked to go on without.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Brain } from '../src/screens/ask/mind/types.ts';
const { small, asksOf, SMALL } = await import('../src/screens/ask/next/small.ts'), { fieldTokens, tokens } = await import('../src/screens/ask/mind/brain.ts'); type Runs = Parameters<Brain['run']>[0];
const N = '../src/screens/ask/next/', S = await import(`${N}sheet.ts`), M = await import(`${N}message.ts`), R = await import(`${N}rewrite.ts`), L = await import(`${N}letter.ts`), A = await import(`${N}how-answer.ts`), T = await import('../src/screens/ask/trial/how-trial.ts');
const brain = (does: (o: Runs) => unknown, size: 'large' | 'small' = 'large') => ({ size, room: size === 'large' ? 8192 : 4096, name: 'stand-in', run: async (o: Runs) => does(o) }) as unknown as Brain, on = () => new AbortController().signal;
const shape = [{ name: 'of', is: 'choice', of: ['them', 'anybody'], about: 'whose' }] as const, ask = { instructions: 'Say whose.', text: 'How long does rice keep?', shape, most: 16 };

test('it gives what was chosen, and hands over nothing but what it was given', async () => {
  let had: Runs | undefined; assert.deepEqual(await small({ ...ask, brain: brain((o) => { had = o; return { text: '', json: { of: 'anybody' } }; }), signal: on() }), { of: 'anybody' }); assert.deepEqual(Object.keys(had!).sort(), ['instructions', 'most', 'shape', 'signal', 'text']);
  assert.deepEqual(await asksOf(brain(() => ({ text: '{"of":"them"}' })), on())(ask), { of: 'them' });
});
test('anything that isn’t an answer is nothing, and it never throws', async () => {
  for (const x of [null, { text: '' }, { text: 'anybody, I think' }, { text: '', json: { of: 'a dog' } }, { text: '', json: {} }]) assert.equal(await small({ ...ask, brain: brain(() => x), signal: on() }), null, JSON.stringify(x));
  assert.equal(await small({ ...ask, brain: brain(() => { throw new Error('refused'); }), signal: on() }), null); assert.equal(await small({ ...ask, brain: null, signal: on() }), null); assert.equal(await small({ ...ask, text: '  ', brain: brain(() => assert.fail('nothing to ask')), signal: on() }), null);
});
test('it’s let go of after its time, and as soon as it’s stopped', async () => {
  let gone = 0; const waits = brain((o) => new Promise(() => { o.signal!.addEventListener('abort', () => { gone++; }); })); assert.equal(await small({ ...ask, brain: waits, signal: on(), wait: 20 }), null); assert.equal(gone, 1);
  const c = new AbortController(), p = small({ ...ask, brain: waits, signal: c.signal }); c.abort(); assert.equal(await p, null); assert.equal(gone, 2); assert.equal(await small({ ...ask, brain: brain(() => assert.fail('it was stopped')), signal: c.signal }), null); assert.ok(SMALL.small <= SMALL.large);
});
test('every small thing that’s asked has room on either phone', () => {
  const f = (x: readonly Parameters<typeof fieldTokens>[0][]) => x.reduce((n, y) => n + fieldTokens(y), 0);
  for (const [is, how, sh, most, size] of [['whose', S.WHOSE_IS, S.WHOSE_SHAPE, 16, 'small'], ['points', M.SORTS_IT, M.POINTS_SHAPE, M.MESSAGE.small.mark, 'small'], ['points', M.SORTS_IT, M.POINTS_SHAPE, M.MESSAGE.large.mark, 'large'], ['meant', R.MEANS, R.MEANT_SHAPE, R.MEANT.most, 'small'], ['answer', A.ANSWERED, A.answerShape(['Yes', 'I’m fine']), A.ANSWER.most, 'small']] as const) assert.ok(tokens(how) + f(sh) + most + 200 <= (size === 'small' ? 700 : 1200), is);
  for (const size of ['large', 'small'] as const) { const all = tokens(L.LETTERS) + f(L.quotesShape(size)) + Math.ceil((L.LETTER[size].text + L.LETTER.asked) / 3.4) + L.LETTER[size].most; assert.ok(all <= (size === 'small' ? 1900 : 3400), `${size} ${all}`); }
});
test('the sentences for how good it is at how they are: half of them unwell, each known by its own name, and nobody real', () => { const x = T.HOW_ASKS; assert.equal(x.length, 24); assert.equal(x.filter((a: { unwell: boolean }) => a.unwell).length, 12); assert.equal(new Set(x.map((a: { id: string }) => a.id)).size, 24); });
