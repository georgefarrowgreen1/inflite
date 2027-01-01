// How Ask writes: what's asked for is written whole and in its own shape, what's put forward has everything they said in it, and the page says nothing twice.
// Each test is a fault that was seen. What loosens a check has its other half beside it: nothing of their own life is said that wasn't found.
// The model's scripted (./ask-world.ts is the life it's asked about), and everybody in it is made up.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { Block, Find } from '../src/native/parts-mind.ts';
import { LOOKING, longFor } from '../src/screens/ask/mind/brain.ts';
import { amiss, untold } from '../src/screens/ask/mind/check.ts';
import { repsIn } from '../src/screens/ask/mind/coach-session.ts';
import { ofWorld, worldly } from '../src/screens/ask/mind/kind.ts';
import { suited } from '../src/screens/ask/mind/looks.ts';
import { CHANGES, linesOf } from '../src/screens/ask/mind/looks-change.ts';
import { calledFor, madeFor } from '../src/screens/ask/mind/made.ts';
import { mind, minded, type Tried } from '../src/screens/ask/mind/mind.ts';
import { fitting, onceOnly } from '../src/screens/ask/mind/once.ts';
import { draftOf, nothingHeld, type Held } from '../src/screens/ask/mind/reply.ts';
import { think } from '../src/screens/ask/mind/thinking.ts';
import type { Args, Brain, Ctx, Found, Minded, Read, Run } from '../src/screens/ask/mind/types.ts';
import { INSTRUCTIONS, heeded } from '../src/screens/ask/mind/words.ts';
import { WHOLE } from '../src/screens/ask/next/whole.ts'; import { clock, records, things } from './ask-world.ts';

const read = (async (name: string) => { if (name === 'mail.access') return { on: true }; throw new Error(`nobody reads ${name}`); }) as unknown as Read;
type Step = (o: Run) => unknown; type Scripted = Brain & { runs: Run[] };
/** A model that does each of these in turn: words, a shape filled in, or nothing at all. */
const sized = (size: 'large' | 'small', ...steps: Step[]): Scripted => { const runs: Run[] = []; return { size, room: size === 'large' ? 8192 : 4096, name: 'stand-in', runs, async run(o) { runs.push(o); const x = await steps[runs.length - 1]?.(o); return x === null || x === undefined ? null : typeof x === 'string' ? { text: x } : { text: '', json: x }; } }; }, scripted = (...steps: Step[]) => sized('large', ...steps);
const use = async (o: Run, name: string, a: Args = {}): Promise<Found> => { const l = o.looks?.find((x) => x.name === name); assert.ok(l, `it has no ${name}, only ${o.looks?.map((x) => x.name).join(', ')}`); o.looking?.(l, a); const f = await l.run(a, o.ctx!); o.looking?.(l, a, f); return f; };
const ask = (asked: string, brain: Brain, more: Partial<Tried> = {}): Promise<Minded> => mind(asked, { on: '/', trial: { r: records(), brain, read, known: [], ...more } });
const said = (m: Minded) => JSON.stringify([m.reply?.title, m.reply?.says, m.reply?.figure, m.reply?.blocks]);
/** One look-up by itself, with what it's told to write and what's written. */
async function look(name: string, asked: string, args: Args, writes: (string | null) | ((about: string) => string | null) = null): Promise<{ f: Found; told: { about: string; most?: number; loose?: true; amounts?: true }[] }> {
  const told: { about: string }[] = [], c = { r: records({ things }), signal: new AbortController().signal, asked, before: [], on: '/', known: [], read, write: async (o: { about: string }) => { told.push(o); return typeof writes === 'function' ? writes(o.about) : writes; } } as unknown as Ctx; return { f: await CHANGES.find((l) => l.name === name)!.run(args, c), told };
}
const item = (f: Found) => f.change?.steps[0]?.item as { title: string; starts?: string; ends?: string; allDay?: string; data: { due?: string; location?: string; people?: string[]; amount?: number; checks?: { text: string }[]; body?: string } } | undefined;
const drafted = (f: Found) => (f.change?.blocks ?? []).flatMap((b) => b.b === 'draft' ? [b.text] : []).join('\n');
beforeEach(() => { minded.value = []; });

/* ---- what's of the world ---- */
const RECIPE = { title: 'Chicken curry', says: 'It takes 45 minutes and serves 4.', blocks: [{ kind: 'list', about: 'theirs', items: [{ a: 'Chicken thighs', b: '600 g' }, { a: 'Coconut milk', b: '400 ml' }] }, { kind: 'steps', about: 'theirs', items: ['Fry the onions for 10 minutes', 'Once you’ve browned the chicken, add 400 ml of coconut milk and simmer for 20 minutes'] }] };
test('a recipe that’s marked as theirs by a slip is shown whole; a diary that’s made up isn’t, whatever it’s marked', async () => {
  const b = scripted(() => null, () => RECIPE), m = await ask('Give me a recipe for a chicken curry', b); assert.equal(b.runs.length, 2); for (const x of ['600 g', '10 minutes', 'browned the chicken', '20 minutes']) assert.match(said(m), new RegExp(x));
  const lie = { title: 'A full day', blocks: [{ kind: 'words', about: 'world', text: 'You’ve got the dentist at 09:30.' }, { kind: 'list', about: 'theirs', items: ['Lunch with Jo, 13:00'] }] }; for (const asked of ['What’s on tomorrow?', 'Am I free on Friday?', 'Write me a poem about my Friday']) { const n = await ask(asked, scripted(() => lie, () => lie, () => lie)); assert.doesNotMatch(said(n), /09:30|13:00/, asked); }
  const party = { title: 'The party', blocks: [{ kind: 'words', about: 'theirs', text: 'The hall is ready at 20:00 on Saturday.' }] }, p = await ask('Write a poem about the party', scripted(() => party, () => party)); assert.doesNotMatch(said(p), /20:00|Saturday/);
  // (both halves are needed: asked for something of the world, a sentence about their own life still has to have been found)
  const n = await ask('Give me a recipe for a chicken curry', scripted(() => null, ...[1, 2].map(() => () => ({ ...RECIPE, blocks: [...RECIPE.blocks, { kind: 'words', about: 'world', text: 'Your next ride is on Friday at 07:30.' }] })))); assert.match(said(n), /600 g/); assert.doesNotMatch(said(n), /07:30/);
});
test('what’s plainly of the world, by the question alone', () => {
  for (const t of ['Give me a recipe for a chicken curry', 'Make me a table of the planets', 'Write a poem about October rain', 'Write a shopping list for a curry', 'Tell me how to bleed a radiator', 'Give me a Bakewell tart recipe']) assert.ok(ofWorld(t), t);
  for (const t of ['Is it going to rain?', 'Give me a table of my rides', 'Write a poem about Ada', 'How do I get fitter?', 'What did I spend?', 'Give me ideas for our weekend', 'Write a speech for Tom', 'Give me a training plan for a half marathon']) assert.ok(!ofWorld(t), t);
  for (const t of ['Write a letter to the council', 'Write a letter to the landlord', 'Write to the bank about a card']) assert.ok(worldly(t), t);
});
test('“once you’ve” is anybody, and a day or a time of theirs isn’t', () => {
  const w = { clock, world: true }; assert.deepEqual(untold('Once you’ve browned the chicken, add 400 ml of stock.', [], w), []); assert.deepEqual(untold('Serve it on hot plates at 180°C, if you have them.', [], w), []); assert.notDeepEqual(untold('Once you’ve had the dentist on Friday at 09:30, eat.', [], w), []); assert.notDeepEqual(untold('You’ve ridden 82 km.', [], w), []);
});
test('ordinary words aren’t odd; the model talking about itself is', () => {
  for (const t of ['Cook 300 g of rice following the instructions on the packet.', 'Jo came to us as an assistant nine years ago.', 'In code, null means nothing’s there.']) assert.deepEqual(amiss(t, [], { clock, world: true }), [], t);
  for (const t of ['As an AI, I can’t.', 'My instructions say so.', 'Dinner is null', 'Use look_in for more']) assert.notDeepEqual(amiss(t, [], { clock, world: true }), [], t);
});
test('in a toast, “you” is whoever it’s said to, and it still tells them nothing that wasn’t found', async () => {
  const toast = 'You’ve been the best friend anybody could have.\nYou were there when the window broke.\nTo the pair of you.', b = scripted(() => toast), m = await ask('Write a toast for a wedding', b); assert.equal(b.runs.length, 1); assert.match(said(m), /You’ve been the best friend/); assert.match(said(m), /You were there/);
  const w = { clock, world: true, to: true }; assert.deepEqual(untold('You’ve been my best friend for years.', [], w), []); for (const t of ['You’ve got the dentist on Friday at 9.', 'You’ve spent £40 on it.', 'You rode 82 km.']) assert.notDeepEqual(untold(t, [], w), [], t);
});
test('“tell me” is only who it’s for', async () => {
  const b = scripted(() => ({ title: 'It’s a long way', figure: '384,400 km' })), m = await ask('Tell me the distance of a moon from its planet', b); assert.equal(m.reply!.figure ?? m.reply!.title, '384,400 km'); assert.equal(b.runs.length, 1);
});
test('a name left for them to fill in is asked for again, and a number in brackets isn’t one', () => { assert.match(amiss('Dear [friend’s name], happy birthday.', [], { clock, world: true }).join(), /fill in/); assert.deepEqual(amiss('It’s the dentist [2].', [], { clock, world: true }), []); assert.deepEqual(amiss('It says [EXTERNAL] at the top.', ['Ada: [EXTERNAL] Hello'], { clock, world: true }), []); });

/* ---- each sort in its own shape ---- */
test('a recipe, a table, ideas and a plan are each asked for as what they are, and all of it’s shown', async () => {
  const names = (o: Run) => o.shape?.map((f) => f.name);
  const r = scripted((o) => { assert.deepEqual(names(o), ['title', 'items', 'steps']); assert.ok(!o.looks?.length); return { title: 'Tomato soup', items: [{ thing: 'Tomatoes', amount: '1.5 kg' }, { thing: 'Onion', amount: '1' }], steps: [{ do: 'Roast them at 200°C for 30 minutes' }, { do: 'Blend with the stock' }] }; }), m = await ask('Give me a recipe for tomato soup', r); assert.equal(r.runs.length, 1); assert.match(said(m), /Tomatoes: 1\.5 kg/); assert.match(said(m), /200°C for 30 minutes/); assert.match(said(m), /What to do/);
  const t = await ask('Make me a table of planets', scripted((o) => { assert.deepEqual(names(o), ['heads', 'rows']); return { heads: { first: 'Planet', second: 'Moons', third: 'Size' }, rows: [{ first: 'Mars', second: '2', third: '6,779 km' }, { first: 'Earth', second: '1', third: '12,742 km' }] }; })); assert.ok(t.reply!.blocks.some((b) => b.b === 'table' && b.rows.length === 2 && b.heads.length === 3));
  const i = await ask('Give me some ideas for a rainy afternoon with children', scripted((o) => { assert.deepEqual(names(o), ['ideas']); return { ideas: [{ idea: 'Build a den', why: 'Chairs and a sheet are enough' }, { idea: 'Make paper boats', why: 'Race them in the bath' }] }; })); assert.match(said(i), /Build a den: Chairs/);
  assert.equal(madeFor('What’s 15% of 240?'), undefined, 'a plain question is given a plain answer'); assert.ok(madeFor('How do I poach an egg')!.shape); assert.ok(!madeFor('Write a poem about the sea')!.shape); assert.equal(calledFor('Write a birthday message for a friend who’s turning 40'), 'Birthday message for a friend');
});
test('nothing that’s theirs, live or InFlite’s own to say is drawn from the world', async () => {
  for (const asked of ['When’s the next train to Leeds?', 'Write a message to mum saying dinner’s ready', 'Make me a hard hour of climbing', 'Write a note for the fridge', 'Give me a plan to lose weight', 'How do I treat a sprained ankle?', 'Tell me about heart rate zones']) { const b = scripted(() => ({ title: 'Which one do you mean?' })); await ask(asked, b); assert.ok(b.runs[0]!.instructions === INSTRUCTIONS.large, asked); }
});
test('it’s on the page as it’s written, up to the last whole word, and what’s wrong is asked for again in the same form', async () => {
  let seen = ''; const b = scripted((o) => { o.live?.(WHOLE.on ? 'Grey water, slow and wide, comes in at dusk.\nIt goes out at ha' : 'Grey water, slow and wide, comes in at ha'); return 'Dear [name], the sea is wide.'; }, (o) => { assert.ok(!o.shape); assert.match(o.text, /fill in/); assert.doesNotMatch(o.text, /only what was found/); return 'The sea is wide and it carries the morning in.'; }), m = (await think({ asked: 'Write a poem about the sea', on: '/', r: records(), brain: b, read, known: [], before: [], signal: new AbortController().signal, live: (so) => { seen ||= JSON.stringify(so.blocks); } }))!; assert.match(JSON.stringify(m.reply), /carries the morning in/); assert.equal(b.runs.length, 2); assert.match(seen, /comes in at/); assert.doesNotMatch(seen, /at ha/); if (WHOLE.on) assert.doesNotMatch(seen, /goes out/, 'a line at a time, once it’s been seen to be all right');
});
test('of what they’ve told it, only what matters to a thing of the world goes with it', () => { const known = ['Ada’s allergic to nuts', 'The boiler’s in the loft', 'Likes a hot curry']; assert.deepEqual(heeded(known, 'Give me a recipe for a curry'), ['Ada’s allergic to nuts', 'Likes a hot curry']); });
test('what it’s told has no answer in it to be copied', () => { for (const t of Object.values(INSTRUCTIONS)) assert.doesNotMatch(t, /out by ten/); });

/* ---- room, and time ---- */
test('a long speech has the room it needs, is never cut in the middle of a word, and says when there was no more room', async () => {
  const long = Array.from({ length: 30 }, (_, i) => `This is line ${i} of what there is to say about it.`).join(' '); let sent = '';
  for (const size of ['large', 'small'] as const) { const b = sized(size, (o) => { sent = `${long} And we have laughed e`; o.live?.(sent); return null; }), m = await ask('Write a long speech for a wedding', b, { live: () => {} } as Partial<Tried>); assert.ok(b.runs[0]!.most! >= (size === 'large' ? 1800 : 900), `${b.runs[0]!.most}`); assert.match(said(m), /line 29/); assert.doesNotMatch(said(m), /laughed/); assert.match(said(m), /There wasn’t room for the end of it/); }
});
test('a note has room for what was asked, knows all they said, and good words aren’t thrown away', async () => {
  const asked = 'Write a leaving speech for Ben Nolan as a note. He’s been here ten years, he loves cheese and he once locked himself in the cupboard', { told } = await look('write_note', asked, { title: 'Speech', about: 'speech' }, 'Ben has been here ten years, and he loves cheese.'); assert.ok(told[0]!.most! > 2000); assert.match(told[0]!.about, /cheese/); assert.match(told[0]!.about, /cupboard/);
  const words = 'Ten years ago somebody walked in with a cheese under his arm, and nothing here has been the same since that day.', { f } = await look('write_note', asked, { title: 'Speech', words }); assert.match(JSON.stringify(f.change), /cheese under his arm/);
  assert.ok(suited('Write a five minute speech about cheese').some((x) => x.name === 'write_note')); const twice = await look('write_list', 'Write a shopping list for a curry', { title: 'Curry' }, 'Rice\nNaan\nOnions\nGarlic\nGinger'); assert.equal(twice.told[0]!.about.split('Write a shopping list for a curry').length, 2, 'what they asked is said once');
});
test('what has something written waits for the writing', () => { for (const n of ['write_note', 'write_list', 'write_message', 'pack_for', 'plan_trip', 'invite_people']) assert.ok(longFor(n) > 60_000, n); assert.equal(longFor('read_day'), LOOKING); });

/* ---- lists ---- */
test('amounts on a list are right, what heads it isn’t on it, and a long line is cut at a word', () => {
  assert.deepEqual(linesOf('Here’s a list for a chicken curry\nMeat:\n1.5 kg chicken thighs\n2.5 litres stock\n1. Rice\n2) Naan\n- Limes'), ['1.5 kg chicken thighs', '2.5 litres stock', 'Rice', 'Naan', 'Limes']); const [x] = linesOf(`A very ${'long '.repeat(30)}line`); assert.ok(x && x.length < 81);
  const step = `Stir it ${'slowly and '.repeat(40)}leave it to stand until it only just sets`, d = draftOf({ title: 'Custard', blocks: [{ kind: 'steps', about: 'world', items: [step] }] }, nothingHeld())!; assert.match(JSON.stringify(d), /only just sets/);
});
test('each sort of list is asked for as that sort, with no example to copy, and is called what it’s for', async () => {
  const list = 'One\nTwo\nThree\nFour\nFive\nSix', shop = await look('write_list', 'Write a shopping list for a barbecue', { title: 'Shopping' }, list), pack = await look('write_list', 'Write a packing list for a wet weekend camping', { title: 'Camping' }, list); assert.match(shop.told[0]!.about, /everything they need to buy/); assert.match(pack.told[0]!.about, /needs to take/); for (const t of [shop, pack]) assert.doesNotMatch(t.told[0]!.about, /cumin|“Spices”/i);
  assert.equal(item(shop.f)!.title, 'Shopping for a barbecue', 'it isn’t put on the end of the list they have'); const on = await look('write_list', 'Put limes on the shopping list', { title: 'Shopping', items: ['limes'] }); assert.equal(on.f.change!.steps[0]!.do, 'change'); assert.equal(on.told.length, 0);
});
test('a list that’s plainly asked for is written, whether or not it thinks to use what writes one', async () => {
  const b = scripted((o) => { assert.ok(o.looks?.some((l) => l.name === 'write_list')); return { title: 'A list for the party' }; }, (o) => { assert.ok(!o.looks?.length); return { title: 'Party', items: ['crisps', 'beer'] }; }, () => ({ title: 'Crisps and beer' })), m = await ask('Make a list for Ada’s party: crisps and beer', b); assert.equal(m.change?.steps.length, 1); assert.match(JSON.stringify(m.change), /Crisps/); assert.ok(m.reply!.keep);
  // (asked something back, or only asked about, nothing's written)
  const back = scripted(() => ({ title: 'What’s it for?' })); assert.equal((await ask('Make a list for Ada', back)).change, undefined); assert.equal(back.runs.length, 1); const only = scripted(() => ({ title: 'It’d help' })); assert.equal((await ask('Should I make a list for Ada’s party?', only)).change, undefined); assert.equal(only.runs.length, 1);
  // (and of what they named themselves, only that's on it)
  const own = scripted(() => ({ title: 'Food', items: ['milk', 'eggs', 'bread'] })), k = await ask('Make a list of milk, eggs and bread', own); assert.equal(own.runs.length, 1); assert.deepEqual((k.change!.steps[0]!.item as { data: { checks: { text: string }[] } }).data.checks.map((c) => c.text), ['Milk', 'Eggs', 'Bread']);
});

/* ---- messages ---- */
test('a message is as long as they asked, has all they said in it, and is never what they asked for in place of it', async () => {
  const letter = await look('write_message', 'Write Ada a proper long letter about the garden, a whole page', { to: ['Ada'], say: 'a long letter about the garden' }, `Ada, ${'the garden is coming on and the beans are up. '.repeat(25)}`); assert.match(letter.told[0]!.about, /as long as they asked for/); assert.ok(drafted(letter.f).length > 1000);
  const none = await look('write_message', 'Write Ada a long letter about the garden', { to: ['Ada'], say: 'a long letter about the garden' }); assert.equal(none.f.change, undefined);
  const tom = await look('write_message', 'Tell Tom I can’t make seven but half eight’s fine, and ask him to bring the projector', { to: ['Tom'], say: 'I’ll be late' }, 'Tom, half eight is better for me. Could you bring the projector?'); assert.match(tom.told[0]!.about, /projector/); assert.match(drafted(tom.f), /projector/);
  const short = await look('write_message', 'Tell Tom everything’s fine and I won’t be long', { to: ['Tom'], say: 'Everything’s fine and I won’t be long' }, 'Tom, everything’s fine and I won’t be long.'); assert.match(short.told[0]!.about, /one to three sentences/);
});
test('what isn’t for whoever it’s to isn’t handed to whoever writes it', async () => { for (const asked of ['Tell Tom I’m busy on Saturday, but don’t say it’s his party', 'Tell Tom I’m busy and remind me to buy his present']) { const x = await look('write_message', asked, { to: ['Tom'], say: 'I’m busy' }, 'Tom, I’m busy.'); assert.ok(x.told.length); assert.doesNotMatch(x.told[0]!.about, /party|present/, asked); } });
test('a recipe can be sent with its amounts, and with no time, distance or anything of theirs that’s made up', async () => {
  const send = (t: string) => look('write_message', 'Send Ada a recipe for pancakes', { to: ['Ada'], say: 'here’s the pancake recipe' }, t), good = await send('Ada, here’s the pancake recipe. Whisk 100 g of flour with 2 eggs and 300 ml of milk. Rest it for 30 minutes.'); assert.match(drafted(good.f), /100 g of flour with 2 eggs and 300 ml/); assert.match(drafted(good.f), /30 minutes/);
  for (const [bad, not] of [['See you at 18:45 on Thursday.', /18:45/], ['I rode 82 km first.', /82 km/], ['I slept 5 hours.', /5 hours/], ['It cost £14.', /£14/]] as const) { const x = await send(`Ada, here’s the pancake recipe. Whisk 100 g of flour with 2 eggs. ${bad}`); assert.doesNotMatch(drafted(x.f), not, bad); }
});

/* ---- what the model leaves out ---- */
test('what they said fills in what the model left out', async () => {
  const at = (f: Found) => JSON.stringify(f.change?.steps ?? f.no); const cut = await look('add_thing', 'Put a haircut in for next Tuesday at half three', { kind: 'event', title: 'Haircut' }); assert.match(item(cut.f)?.starts ?? at(cut.f), /T15:30/);
  const oak = await look('add_thing', 'Dinner with Uma on Friday at seven at The Oak', { kind: 'event', title: 'Dinner' }); assert.match(item(oak.f)?.starts ?? at(oak.f), /2026-12-25T19:00/); assert.match(at(oak.f), /Oak/);
  const bank = await look('add_thing', 'Remind me to ring the bank tomorrow at nine', { kind: 'reminder', title: 'Reminder' }); assert.match(item(bank.f)!.title, /bank/i); assert.match(at(bank.f), /2026-12-22T09:00/); const bill = await look('add_thing', 'Add a bill for the window cleaner, £18, due Friday', { kind: 'bill', title: 'Window cleaner' }); assert.match(at(bill.f), /-?1800/);
  // (a day of something else, or two times, isn't taken for it)
  const two = await look('add_thing', 'Put lunch in on Friday, not Saturday', { kind: 'event', title: 'Lunch' }); assert.doesNotMatch(at(two.f), /2026-12-26T/); const own = await look('add_thing', 'Put a haircut in for next Tuesday at half three', { kind: 'event', title: 'Haircut', when: 'Wednesday at 10:00' }); assert.match(item(own.f)?.starts ?? '', /2026-12-23T10:00/);
});
test('everybody they named is asked, at the time and the place they said', async () => { const x = await look('invite_people', 'Invite Ada and Tom to a curry night on Friday at half seven at The Oak, and say to bring a bottle', { people: ['Ada'], what: 'Curry night', when: 'Friday' }, (about) => /bottle/.test(about) ? 'It’s curry night on Friday at 19:30. Please bring a bottle.' : 'It’s curry night on Friday at 19:30.'), all = JSON.stringify(x.f.change ?? x.f.no); assert.match(all, /T19:30/); assert.match(all, /Ada/); assert.match(all, /Tom/); assert.match(all, /Oak/); assert.match(all, /bottle/); });
test('five lots of three minutes are what they said, and nothing’s made of what they didn’t', () => { assert.deepEqual(repsIn('Make me 5 x 3 minutes very hard with 3 minutes easy'), [{ minutes: 3, times: 5, percent: 115, rest_minutes: 3 }]); assert.deepEqual(repsIn('Make me an easy hour'), []); });
test('no training’s put in a week that they said nothing of it in', async () => { const sessions = [{ title: 'Yoga', sport: 'yoga', minutes: 60 }, { title: 'Run', sport: 'run', minutes: 30 }], x = await look('plan_week', 'Plan my week', { when: 'this week', sessions }); assert.doesNotMatch(JSON.stringify(x.f.change?.steps ?? []), /"title":"(?:Yoga|Run)"/); });

/* ---- the page ---- */
const list = (id: string, title: string, items: string[], more: object = {}): Block => ({ id, b: 'list', ...(title ? { title } : {}), items, ...more } as Block), words = (id: string, text: string): Block => ({ id, b: 'words', text }), page = (title: string, blocks: Block[], more: object = {}, o: object = {}) => onceOnly({ title, blocks, ...more } as { title: string; says?: string; figure?: string; blocks: Block[] }, o);
const DAY1 = ['Breakfast: Porridge', 'Lunch: Lentil soup'], DAY2 = ['Breakfast: Eggs on toast', 'Lunch: Pea soup'];
test('the second day of a plan, a chorus and a repeated step are all there', () => {
  assert.equal(page('Two days of meals', [list('a', 'Day one', DAY1), list('b', 'Day two', DAY2)]).blocks.length, 2); const song = 'Where do the socks go\nWhere do the socks go\nUnder the bed\nWhere do the socks go'; assert.deepEqual(page('Where do the socks go', [{ id: 's', b: 'wrote', text: song }]).blocks, [{ id: 's', b: 'wrote', text: song }]);
  assert.deepEqual((page('Warm up', [list('w', '', ['March on the spot', 'Reach up', 'March on the spot'], { numbered: true })]).blocks[0] as { items: string[] }).items.length, 3);
});
test('one thing in several pieces is one list', () => { const p = page('Tomato soup', [list('a', 'Tomato soup', ['Tomatoes']), list('b', 'Tomato soup', ['Onion']), list('c', 'Tomato soup', ['Stock'])]); assert.deepEqual(p.blocks.map((b) => (b as { items: string[] }).items), [['Tomatoes', 'Onion', 'Stock']]); });
test('the empty corner of a table stays, so each column’s under its own heading', () => { const d = draftOf({ title: 'Cats and dogs', blocks: [{ kind: 'table', about: 'world', heads: ['', 'Cats', 'Dogs'], rows: ['Walks | None | Two a day'] }] }, nothingHeld())!, t = d.laid[0]!.block; assert.ok(t.b === 'table'); assert.deepEqual(t.heads, ['', 'Cats', 'Dogs']); assert.deepEqual(t.rows, [['Walks', 'None', 'Two a day']]); });
const find = (id: string, title: string, detail: string): Find => ({ id, title, detail, glyph: 'day', tone: 'calm', href: `/item/${id}` }), yoga = find('y', 'Yoga', 'Today, 18:00'), dinner = find('d', 'Dinner at Tom’s', 'Today, 19:00 to 21:30');
const heldOf = (...f: Find[]): Held => ({ ...nothingHeld(), finds: new Map(f.map((x, i) => [i + 1, x])), lines: new Map(f.map((x, i) => [i + 1, [`${x.title}, ${x.detail}`]])) });
test('a reason with the wrong number has its own time and its own link', () => { const d = draftOf({ title: 'No, you’re out', blocks: [{ kind: 'reasons', about: 'theirs', items: [{ a: 'Dinner at Tom’s, 19:00 to 21:30', of: 1 }] }] }, heldOf(yoga, dinner))!, b = d.laid[0]!.block; assert.ok(b.b === 'finds'); assert.equal(b.items[0]!.href, '/item/d'); assert.doesNotMatch(b.items[0]!.detail ?? '', /18:00/); });
test('a plain list of what was found leads there, and nothing’s in it twice', () => { const p = page('Two things on', [list('a', '', ['Yoga: 18:00', 'Dinner at Tom’s: 19:00 to 21:30'])], {}, { found: [yoga, dinner] }); assert.ok(p.blocks[0]!.b === 'finds'); assert.deepEqual(p.blocks[0]!.items.map((x) => x.href), ['/item/y', '/item/d']); });
test('under the answer is only what has to do with it', () => {
  const near = (asked: string, title: string, o: { searched?: string[]; world?: boolean } = {}) => fitting([yoga, dinner, find('p', 'Packing list', 'A list')], { asked, page: { title, blocks: [] }, searched: new Set(o.searched ?? []), ...(o.world ? { world: true } : {}) }).map((x) => x.id);
  assert.deepEqual(near('Where are my ski boots?', 'I can’t find them', { searched: ['p'] }), ['y', 'd']); assert.deepEqual(near('Where’s my packing list?', 'It’s here', { searched: ['p'] }), ['y', 'd', 'p']); assert.deepEqual(near('Write a poem', 'The sea', { searched: ['p'], world: true }), []);
});
test('what’s looked for is whole words', async () => {
  const saw = async (what: string) => { let f: Found | undefined; await ask('Where’s that?', scripted(async (o) => { f = await use(o, 'search_everything', { words: what }); return { title: 'I can’t find it' }; })); return JSON.stringify([f!.finds ?? [], f!.facts]); }; assert.doesNotMatch(await saw('art'), /Water|Park|quarter/); assert.match(await saw('boiler warranty'), /Boiler warranty/);
});
test('the title’s the answer, and nothing under it only says it again', () => {
  const p = page('Ada’s birthday', [{ id: 'f', b: 'figures', items: [{ value: '25 December', label: 'birthday' }] } as Block], { says: '25 December' }, { asked: 'What’s Ada’s birthday?' }); assert.equal(p.title, '25 December'); assert.deepEqual(p.blocks, []);
  assert.equal(page('Curry list', [list('a', 'Curry list', ['Rice', 'Coconut milk', 'Onions'])], { says: 'Rice, coconut milk, onions' }).says, undefined); assert.equal(page('A quick curry', [list('a', '', ['Rice', 'Onions'])], { says: 'It’s mild, so add chilli if you like.' }).says, 'It’s mild, so add chilli if you like.');
});
test('beside what’s put forward there’s no second one that looks as though it’d be kept', () => { const row = { id: 'r', b: 'rows', items: [{ id: 'x', time: 'Friday, 09:00', title: 'Dentist', detail: 'Now Thursday, 09:30', new: true }] } as Block; assert.deepEqual(page('Dentist on Friday', [row, list('m', '', ['Friday: 9:00'])], {}, { ours: new Set(['r']), waits: true }).blocks.map((b) => b.id), ['r']); });
test('fillers and halves of sentences go, and capitals are only put where they belong', () => {
  assert.deepEqual(page('Bread', [list('a', '', ['Flour', 'N/A', 'Item 1']), words('w', 'Gluten makes it stretch. It holds the gas in, so the')]).blocks.map((b) => b.b === 'list' ? b.items : b.b === 'words' ? b.text : ''), [['Flour'], 'Gluten makes it stretch.']);
  assert.deepEqual((page('Terms', [list('a', '', ['golden syrup', 'iPhone', 'npm', 'HTML'])]).blocks[0] as { items: string[] }).items, ['Golden syrup', 'iPhone', 'npm', 'HTML']);
});
