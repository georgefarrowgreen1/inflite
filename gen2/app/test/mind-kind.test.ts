// What's only of the world isn't looked for among their things, and the day isn't fine when it's going to rain.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { dayish, tooFine, worldly } from '../src/screens/ask/mind/kind.ts';
import { mind, minded, type Tried } from '../src/screens/ask/mind/mind.ts';
import type { Args, Brain, Read, Run } from '../src/screens/ask/mind/types.ts';
import { records } from './ask-world.ts';

const read = (async (name: string) => { if (name === 'mail.access') return { on: true }; throw new Error(`nobody reads ${name}`); }) as unknown as Read;
type Step = (o: Run) => Promise<unknown> | unknown;
const scripted = (...steps: Step[]): Brain & { runs: Run[] } => { const runs: Run[] = []; return { size: 'large', room: 8192, name: 'stand-in', runs, async run(o) { runs.push(o); const json = await steps[runs.length - 1]?.(o); return json == null ? null : { text: '', json }; } }; };
const use = async (o: Run, name: string, a: Args) => { const l = o.looks!.find((x) => x.name === name)!; o.looking?.(l, a); const f = await l.run(a, o.ctx!); o.looking?.(l, a, f); return f; };
const ask = async (asked: string, b: Brain) => mind(asked, { on: '/', trial: { r: records(), brain: b, read, known: [] } satisfies Tried });
beforeEach(() => { minded.value = []; });

test('what’s of the world, and what’s of their life', () => {
  for (const t of ['Write a shopping list for a curry', 'Write me a poem about the sea', 'How do I poach an egg', 'What’s a tempo run?', 'Tell me a joke', 'Why is the sky blue?', 'Give me ideas for a packed lunch', 'What is the capital of France?']) assert.equal(worldly(t), true, t);
  for (const t of ['Write a shopping list for tomorrow', 'What’s on my list?', 'Write a message to Ada', 'Write a note about the party', 'What’s on on Saturday?', 'Make a list of my bills', 'Where’s the invoice?', 'Move the dentist', 'How much did we spend?', 'Is it going to rain tonight?', 'What did Ben say?', 'How do I get fitter?']) assert.equal(worldly(t), false, t);
  assert.ok(dayish('Am I free tonight?')); assert.ok(!dayish('Where’s the boiler manual?'));
});
test('a list for a curry is given only what makes a list', async () => {
  const b = scripted(async (o) => { assert.deepEqual(o.looks?.map((l) => l.name), ['write_list']); return { title: 'Curry for four', says: 'Mild, and done in 40 minutes.' }; }); await ask('Write a shopping list for a curry', b); assert.ok(b.runs.length);
  const p = scripted((o) => { assert.ok(!o.looks?.length); return { title: 'The sea', blocks: [{ kind: 'words', about: 'world', text: 'Grey water, slow and wide.' }] }; }); assert.equal((await ask('Write a poem about the sea', p)).state, 'made');
});
test('it isn’t a lovely day when there’s rain coming', () => {
  const f = ['Rain from 13:00 to 15:00, today']; assert.ok(tooFine('Lovely day.', f)); assert.ok(tooFine('Lush weather', f)); assert.ok(!tooFine('Lovely day until 13:00', f)); assert.ok(!tooFine('Rain at one, then a lovely evening', f)); assert.ok(!tooFine('Lovely day', ['Dry all day, today'])); assert.ok(!tooFine('Lovely day on Saturday', f));
});
test('no little pictures in what it says, but they may be in what it writes', async () => {
  const b = scripted((o) => use(o, 'read_day', { day: 'today' }).then(() => ({ title: 'Dinner’s at seven ☀️', says: 'You’re free until then 🎉', blocks: [] }))), m = await ask('Am I free tonight?', b); assert.equal(m.reply!.title, 'Dinner’s at seven'); assert.doesNotMatch(JSON.stringify(m.reply), /☀|🎉/);
});
test('a day’s picture is only there when the day’s what they asked about', async () => {
  const say = async (o: Run) => { await use(o, 'read_day', { day: 'today' }); return { title: 'Dinner’s at seven', blocks: [] }; }; assert.equal((await ask('Am I free tonight?', scripted(say))).picture?.p, 'day'); assert.equal((await ask('Who’s Tom?', scripted(say))).picture, undefined);
});
