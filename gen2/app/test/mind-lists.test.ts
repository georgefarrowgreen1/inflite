// A list that Ask's asked to write is written in full, by itself; one that's theirs is kept just as they said it. No list is said twice.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CHANGES, linesOf } from '../src/screens/ask/mind/looks-change.ts';
import type { Ctx, Found } from '../src/screens/ask/mind/types.ts';
import { records, things } from './ask-world.ts';

const GOOD = ['Chicken thighs, 600 g', 'Onions, 2 large', 'Garlic, 1 bulb', 'Root ginger, a thumb', 'Red chillies, 2', 'Ground cumin', 'Ground coriander', 'Turmeric', 'Garam masala', 'Chopped tomatoes, 400 g tin', 'Coconut milk, 400 ml tin', 'Basmati rice, 300 g', 'Fresh coriander, a bunch', 'Natural yoghurt, 150 g'].join('\n'), THIN = ['spices for flavour', 'seasoning', 'ground peppers'];
/** Asked for a list, with what the model gave and what's written when it's asked for properly. */
async function listed(asked: string, args: object, writes: (string | null)[] = [GOOD], more: object = {}): Promise<{ items: string[]; f: Found; about: string[] }> {
  const about: string[] = [], c = { r: records({ things }), signal: new AbortController().signal, asked, before: [], on: '/', known: [], write: async (o: { about: string }) => { about.push(o.about); return writes[Math.min(about.length, writes.length) - 1] ?? null; }, read: async () => { throw new Error('nothing else is read'); }, ...more } as unknown as Ctx;
  const f = await CHANGES.find((l) => l.name === 'write_list')!.run(args as Record<string, unknown>, c), s = f.change?.steps[0], d = (s?.item?.data ?? s?.patch?.data) as { checks?: { text: string }[] } | undefined; return { items: (d?.checks ?? []).map((x) => x.text), f, about };
}

test('a list that they want thought of is written in full, whatever was put down in a hurry', async () => {
  const x = await listed('Write a shopping list for a curry', { title: 'Curry list', items: THIN }); assert.equal(x.items.length, 14); assert.deepEqual(x.items.slice(0, 2), ['Chicken thighs, 600 g', 'Onions, 2 large']); assert.equal(x.about.length, 1); assert.match(x.about[0]!, /Write a shopping list for a curry/); assert.doesNotMatch(x.about[0]!, /spices for flavour/); assert.equal(x.f.change!.keep, 'Keep the list');
  for (const asked of ['Make me a packing list for a weekend in Wales', 'What do I need to buy for a barbecue?', 'Give me a list of jobs for the garden', 'List of presents for a ten year old']) { const y = await listed(asked, { title: 'Things', items: THIN }); assert.equal(y.items.length, 14, asked); }
});
test('one that’s vague, or far too short, is asked for again; with nothing better, what there was is kept', async () => {
  const x = await listed('Write a shopping list for a curry', { title: 'Curry list' }, ['Some spices\nVegetables\nRice\nChicken\nYoghurt\nNaan', GOOD]); assert.equal(x.about.length, 2); assert.match(x.about[1]!, /“Some spices” could be anything/); assert.equal(x.items.length, 14);
  assert.equal((await listed('Write a shopping list for a curry', { title: 'Curry list' }, ['Rice\nChicken', GOOD])).items.length, 14); assert.deepEqual((await listed('Write a shopping list for a curry', { title: 'Curry', items: THIN }, [null])).items, ['Spices for flavour', 'Seasoning', 'Ground peppers']); assert.match((await listed('Write a list', { title: 'List' }, [null])).f.no ?? '', /./);
});
test('things that they named are the list, just as they said them', async () => {
  for (const [asked, items] of [['Make a list called Weekend: eggs and milk', ['eggs', 'milk']], ['Write a shopping list with bread, butter and jam', ['Bread', 'Butter', 'Jam']], ['Make a list of milk, eggs and bread', ['milk', 'eggs', 'bread']], ['For the party, make a list: crisps, beer', ['crisps', 'beer']]] as const) { const x = await listed(asked, { title: 'Weekend', items }); assert.equal(x.about.length, 0, asked); assert.deepEqual(x.items, items.map((i) => i[0]!.toUpperCase() + i.slice(1)), asked); }
  const on = await listed('Put chives and tofu on the shopping list', { title: 'Shopping', items: ['chives', 'tofu'] }); assert.equal(on.about.length, 0); assert.ok(on.items.includes('Chives') && on.items.includes('Tofu')); const these = await listed('Add these to the shopping list', { title: 'Shopping', items: ['Chives', 'Tofu'] }); assert.equal(these.about.length, 0);
  // (what they named that must be on it is said, and the rest is thought of)
  const y = await listed('Write a shopping list for a curry, and I need oat milk', { title: 'Curry', items: ['oat milk', 'spices'] }); assert.match(y.about[0]!, /must be on it: oat milk\./); assert.equal(y.items.length, 14);
});
test('no headings, numbers or bullets are things on a list', () => assert.deepEqual(linesOf('1. Rice, 300 g\n- Naan\n\nNaan\n• Yoghurt.'), ['Rice, 300 g', 'Naan', 'Yoghurt']));
