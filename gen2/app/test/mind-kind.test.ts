// What's only of the world isn't looked for among their things, and the day isn't fine when it's going to rain.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { dayish, tooFine, worldly } from '../src/screens/ask/mind/kind.ts';
import { mind, minded, type Tried } from '../src/screens/ask/mind/mind.ts';
import type { Args, Brain, Read, Run } from '../src/screens/ask/mind/types.ts';
import { WHOLE } from '../src/screens/ask/next/whole.ts'; import { records } from './ask-world.ts';
import { byModel } from './facts-by.ts';

const read = (async (name: string) => { if (name === 'mail.access') return { on: true }; throw new Error(`nobody reads ${name}`); }) as unknown as Read;
type Step = (o: Run) => Promise<unknown> | unknown;
const scripted = (...steps: Step[]): Brain & { runs: Run[] } => { const runs: Run[] = []; return { size: 'large', room: 8192, name: 'stand-in', runs, async run(o) { runs.push(o); const json = await steps[runs.length - 1]?.(o); return json == null ? null : typeof json === 'string' ? { text: json } : { text: '', json }; } }; };
const use = async (o: Run, name: string, a: Args) => { const l = o.looks!.find((x) => x.name === name)!; o.looking?.(l, a); const f = await l.run(a, o.ctx!); o.looking?.(l, a, f); return f; };
const ask = async (asked: string, b: Brain) => mind(asked, { on: '/', trial: { r: records(), brain: b, read, known: [] } satisfies Tried });
beforeEach(() => { minded.value = []; });

test('what’s of the world, and what’s of their life', () => {
  for (const t of ['Write a shopping list for a curry', 'Write me a poem about the sea', 'How do I poach an egg', 'What’s a tempo run?', 'Tell me a joke', 'Why is the sky blue?', 'Give me ideas for a packed lunch']) assert.equal(worldly(t), true, t);
  for (const t of ['Write a shopping list for tomorrow', 'What’s on my list?', 'Write a message to Ada', 'Write a note about the party', 'What’s on on Saturday?', 'Make a list of my bills', 'Where’s the invoice?', 'Move the dentist', 'How much did we spend?', 'Is it going to rain tonight?', 'What did Ben say?', 'How do I get fitter?']) assert.equal(worldly(t), false, t);
  assert.ok(dayish('Am I free tonight?')); assert.ok(!dayish('Where’s the boiler manual?'));
});
test('a list for a curry is asked for as a list, and a poem as a poem, with nothing to look up', async () => {
  // (what the list needs is asked for by itself, then what goes on it, and it's put forward: whether to write one is never left to the model)
  const b = scripted((o) => { assert.ok(!o.looks?.length); assert.deepEqual(o.shape?.map((f) => f.name), ['title', 'about']); return { title: 'Curry for four' }; }, (o) => { assert.ok(!o.shape); return 'Chicken thighs, 600 g\nOnions, 2 large\nGaram masala\nCoconut milk, 400 ml\nBasmati rice, 300 g'; });
  const m = await ask('Write a shopping list for a curry', b); assert.equal(b.runs.length, 2); assert.equal(m.reply!.title, 'Curry for four'); assert.equal(m.reply!.keep, 'Keep the list'); assert.equal(m.change!.steps.length, 1);
  const p = scripted((o) => { assert.ok(!o.looks?.length); assert.ok(!o.shape, 'it’s written as it is'); return 'Grey water, slow and wide,\ncarries the morning in.'; }), w = await ask('Write a poem about the sea', p); assert.equal(w.state, 'made'); assert.equal(p.runs.length, 1); assert.deepEqual(w.reply!.blocks.map((x) => x.b), WHOLE.on ? ['wrote', 'words'] : ['wrote']); if (WHOLE.on) assert.deepEqual(w.reply!.blocks.at(-1), { id: 'general', b: 'words', text: 'This is general, and not from your things.', quiet: true });
});
test('it isn’t a lovely day when there’s rain coming', () => {
  const f = ['Rain from 13:00 to 15:00, today']; assert.ok(tooFine('Lovely day.', f)); assert.ok(tooFine('Lush weather', f)); assert.ok(!tooFine('Lovely day until 13:00', f)); assert.ok(!tooFine('Rain at one, then a lovely evening', f)); assert.ok(!tooFine('Lovely day', ['Dry all day, today'])); assert.ok(!tooFine('Lovely day on Saturday', f));
});
test('no little pictures in what it says, but they may be in what it writes', byModel(async () => {
  const b = scripted((o) => use(o, 'read_day', { day: 'today' }).then(() => ({ title: 'Dinner’s at seven ☀️', says: 'You’re free until then 🎉', blocks: [] }))), m = await ask('Am I free tonight?', b); assert.equal(m.reply!.title, 'Dinner’s at seven'); assert.doesNotMatch(JSON.stringify(m.reply), /☀|🎉/);
}));
test('a day’s picture is only there when the day’s what they asked about', async () => {
  const say = async (o: Run) => { await use(o, 'read_day', { day: 'today' }); return { title: 'Dinner’s at seven', blocks: [] }; }; assert.equal((await ask('Am I free tonight?', scripted(say))).picture?.p, 'day'); assert.equal((await ask('Who’s Tom?', scripted(say))).picture, undefined);
});
