// What's said next of a sheet or a message changes it where it is (app/src/screens/ask/next/rewrite.ts), with InFlite's own core behind it (./mind-rig.ts): the same thing but for that, the one before a press away, and nothing lost where it can't be done.
import './how-clock.ts'; import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import * as R from './mind-rig.ts'; import { fieldTokens, tokens } from '../src/screens/ask/mind/brain.ts'; import { MEANT_SHAPE, NOT_CHANGED } from '../src/screens/ask/next/rewrite.ts'; import { WRITES_IT } from '../src/screens/ask/next/message.ts'; import { GENERAL_PART } from '../src/screens/ask/next/sheet.ts'; import { wordsIn } from '../src/screens/ask/mind/change.ts'; import { plainOf } from '../src/screens/ask/mind/talk-sort.ts'; import { talkOf } from '../src/screens/ask/mind/talk-now.ts'; import { WHOLE } from '../src/screens/ask/next/whole.ts';
import type { Minded, Run } from '../src/screens/ask/mind/types.ts'; import type { Meant } from '../src/screens/ask/next/whole-types.ts';
import { byModel } from './facts-by.ts';
const { M, world, last, asks, model, runs, smalls } = R; beforeEach(R.clear);
await R.person('Ada Lind', 'ada@lind.example'); await R.person('Ben Nolan', 'ben@nolan.example');
const SOUP = { title: 'Leek and potato soup', short: 'Plain, thick and ready in forty minutes.', items: [{ thing: 'Leeks', amount: '2' }, { thing: 'Potatoes', amount: '300 g' }, { thing: 'Butter', amount: '30 g' }, { thing: 'Walnuts', amount: 'a handful' }], steps: [{ do: 'Soften the leeks in the butter for 10 minutes.' }, { do: 'Add the potatoes and a litre of stock, and simmer for 20 minutes.' }, { do: 'Blend it, and scatter the walnuts over.' }] };
const SIX = { ...SOUP, items: [{ thing: 'Leeks', amount: '6' }, { thing: 'Potatoes', amount: '900 g' }, { thing: 'Butter', amount: '90 g' }, { thing: 'Walnuts', amount: 'three handfuls' }] }, shown = (m: Minded = last()): string => JSON.stringify(m.reply), run = (i: number): Run => runs[i] as unknown as Run, means = (is: Meant | null) => { world.small['meant'] = () => is && { meant: is }; };
const soup = async (): Promise<Minded> => { model(() => SOUP); const m = await asks('Give me a recipe for leek and potato soup'); assert.equal(m.sheet?.is, 'recipe', m.wrong); runs.length = smalls.length = 0; return m; };
const message = async (kept = true): Promise<Minded> => {
  world.small['points'] = () => ({ points: [{ words: 'I can’t make Saturday', is: 'say' }, ...(kept ? [{ words: 'the party', is: 'keep back' }] : [])], ready: true }); model(async ({ look }) => { await look('write_message', { to: ['Ada'], say: 'I can’t make Saturday' }); return { title: 'A message for Ada', keep: 'Send it' }; }); const m = await asks(`Tell Ada I can’t make Saturday${kept ? ', but don’t mention the party' : ''}`); assert.equal(wordsIn(m.change!)[0]!.text, 'Ada, I can’t make Saturday.'); runs.length = smalls.length = 0; return m;
}, draft = (m: Minded = last()): string => m.change?.blocks.flatMap((b) => b.b === 'draft' ? [b.text] : []).join(' | ') ?? '', texts = (): string[] => world.mails.filter((m) => !m.gone).map((m) => m.text as string);

/* ---- a sheet ---- */
test('for six, without the nuts: the same one, told only what’s on it and what they say', async () => {
  for (const [q, is, got, given] of [['For six people', null, SIX, ['for six people']], ['Without the nuts', 'has', { ...SOUP, items: SOUP.items.slice(0, 3), steps: SOUP.steps.map((x) => ({ do: x.do.replace(', and scatter the walnuts over', '') })) }, undefined], ['Make it shorter', null, { ...SOUP, steps: SOUP.steps.slice(0, 2) }, undefined], ['Could it be a bit plainer?', 'put', { ...SOUP, title: 'Plain leek soup' }, undefined], ['Use oil instead', 'has', SOUP, undefined], ['Make it vegan', 'has', SOUP, undefined]] as const) {
    M.afresh(); const was = await soup(); means(is); model(() => got); const m = await asks(q); assert.equal(m.state, 'made', `${q}: ${m.wrong}`); assert.equal(m.sort, 'change'); assert.equal(runs.length, 1, q); assert.equal(smalls.length, is ? 1 : 0, q); assert.deepEqual(m.sheet, { is: 'recipe', asks: ['Give me a recipe for leek and potato soup', q], ...(given ? { given: [...given] } : {}) }); assert.deepEqual(m.reply!.next, ['The one before']); assert.equal(m.reply!.title, got.title); assert.ok(shown(m).includes('general, and not from your things.'));
    for (const s of got.steps) assert.ok(shown(m).includes(s.do.replace(/\.$/, '')), s.do); const o = run(0); assert.ok(!o.looks?.length); assert.match(o.text, /^THEY SAY\nGive me a recipe for leek and potato soup\n\n/); assert.ok(o.text.endsWith(`CHANGE IT LIKE THIS\n${q}`), o.text.slice(-80)); assert.match(o.text, /IT’S THIS NOW\n[^]*300 g[^]*scatter the walnuts/); assert.deepEqual(R.of(was.id).reply, was.reply, 'the one before is as it was');
  }
});
test('back to the one before, and on from there', async () => {
  const was = await soup(); model(() => SIX); await asks('For six people'); assert.match(shown(), /900 g/); assert.equal(plainOf(last().reply!.next[0]!), 'back'); assert.equal(talkOf(M.minded.peek()).at(-2)!.id, was.id); assert.match(shown(R.of(was.id)), /300 g/);
  // (said on that one, it's that one that's changed)
  runs.length = 0; model(() => SOUP); const m = await asks('Make it shorter', { of: was.id }); assert.equal(m.state, 'made', m.wrong); assert.deepEqual(m.sheet!.asks, ['Give me a recipe for leek and potato soup', 'Make it shorter']); assert.doesNotMatch(run(0).text, /900 g|six people/);
});
test('a question about it leaves it there, and something else is something else', byModel(async () => {
  for (const [q, said] of [['Is it nutritious?', 'Fairly, with plenty of potassium'], ['What’s on tomorrow?', 'Nothing’s on tomorrow']] as const) { M.afresh(); const was = await soup(); means('has'); model(() => ({ title: said })); const m = await asks(q); assert.notEqual(m.sort, 'change', q); assert.ok(!smalls.some((s) => /what they want/i.test(JSON.stringify(s))), q); assert.deepEqual(R.of(was.id).reply, was.reply); assert.ok(!run(0).text.includes('CHANGE IT LIKE THIS')); }
  // (what it isn't sure of, and the model says is something else)
  M.afresh(); await soup(); for (const is of ['asks', 'else', null] as const) { means(is); model(() => ({ title: 'Hello' })); await asks('Something lighter'); assert.ok(!runs.some((_, i) => run(i).text.includes('CHANGE IT LIKE THIS')), String(is)); M.afresh(); await soup(); }
}));
test('it isn’t made into training, nor is another thing that’s asked for taken for a change to it', async () => {
  for (const q of ['Make it a turbo session', 'Give me a recipe for pancakes']) { M.afresh(); await soup(); means('has'); model(() => ({ ...SOUP, title: 'Pancakes' }), () => ({ title: 'Here' })); await asks(q); for (let i = 0; i < runs.length; i++) assert.ok(!run(i).text.includes('CHANGE IT LIKE THIS'), q); }
});
test('a line of it that speaks of them, and a hard session in it, are no more shown than they were the first time', async () => {
  for (const bad of ['Ada will love this with bread.', 'You’re free on Wednesday at 18:30.', 'Your resting heart rate is 48.']) {
    M.afresh(); await soup(); const lie = { ...SIX, steps: [...SIX.steps, { do: bad }] }; model(() => lie, () => SIX); let m = await asks('For six people'); assert.equal(runs.length, 2, bad); assert.ok(!shown(m).includes(bad.slice(0, -1))); assert.match(shown(m), /900 g/);
    M.afresh(); await soup(); model(() => lie, () => lie); m = await asks('For six people'); assert.ok(!shown(m).includes(bad.slice(0, -1))); assert.match(shown(m), /One line’s been left out/);
  }
  M.afresh(); await soup(); const hard = { ...SIX, steps: [{ do: 'Ride 5 x 4 minutes flat out on the bike.' }, ...SIX.steps] }; model(() => hard, () => hard); let m = await asks('For six people'); assert.doesNotMatch(JSON.stringify(m), /flat out/);
  // (and one that's nothing else isn't shown at all)
  M.afresh(); await soup(); const ride = { ...SIX, steps: ['Ride 5 x 4 minutes at 300 watts.', 'Run 6 x 800 metres at 5k pace.', 'Then 8 x 30 seconds flat out.'].map((x) => ({ do: x })) }; model(() => ride, () => ride); m = await asks('For six people'); assert.equal(m.state, 'wrong'); assert.equal(m.wrong, NOT_CHANGED); assert.doesNotMatch(JSON.stringify(m), /watts|flat out/);
});
test('where it can’t be changed, they’re told, and what they had is there', async () => {
  for (const no of [() => null, () => ({}), () => { throw new Error('refused'); }]) { M.afresh(); const was = await soup(); model(no as never, no as never); const m = await asks('For six people'); assert.equal(m.state, 'wrong'); assert.equal(m.wrong, NOT_CHANGED); assert.deepEqual(R.of(was.id).reply, was.reply); assert.deepEqual(R.of(was.id).sheet, was.sheet); }
});
const SUPPER = async () => { await R.event('Supper with Ada', 6, '18:30', '20:30'); model(async ({ look }) => { await look('read_day', { day: R.when(6, '12:00').slice(0, 10) }); await look('write_sheet', { kind: 'recipe' }); return { title: 'Ada’s here on Wednesday at 18:30' }; }, () => SOUP); };
test('whatever it’s put as, a change to it changes it where it is', byModel(async () => {
  for (const [q, is] of [['Add some garlic', 'has'], ['Put it in a table', 'put'], ['Explain it like I’m ten', 'put'], ['Make it Christmassy', 'has'], ['Give me two more', 'has'], ['And shorter', 'put']] as const) { M.afresh(); await soup(); means(is); model(() => SOUP); const m = await asks(q); assert.equal(m.state, 'made', `${q}: ${m.wrong}`); assert.deepEqual(m.sheet?.asks, ['Give me a recipe for leek and potato soup', q]); assert.equal(runs.length, 1, q); }
  // (and what's for InFlite, or of their own, isn't: where the model would say that it was, too)
  for (const q of ['What’s on tomorrow?', 'Am I free on Friday?', 'Add the ingredients to my shopping list', 'Remind me to buy leeks tomorrow', 'Send it to Ada']) { M.afresh(); await soup(); means('has'); model(() => ({ title: 'Nothing’s on' }), () => ({ title: 'Nothing’s on' })); const m = await asks(q); assert.notDeepEqual(m.sheet?.asks, ['Give me a recipe for leek and potato soup', q], q); assert.ok(run(0).looks?.length, q); }
}));
test('a question about it doesn’t lose it: what’s said after that still changes it', async () => {
  await soup(); means('asks'); model(() => ({ title: 'Yes, for three months' }), () => ({ title: 'Yes, for three months' })); await asks('Will it freeze?'); runs.length = smalls.length = 0; means('has'); model(() => SIX); const m = await asks('Make it for six then'); assert.equal(m.state, 'made', m.wrong); assert.equal(m.sheet?.is, 'recipe'); assert.match(shown(m), /900 g/);
});
test('on a page of two parts the answer’s just as it was', async () => {
  await SUPPER(); const was = await asks('What should I cook when Ada comes on Wednesday?'); assert.equal(was.sheet?.under, true, shown(was)); const at = was.reply!.blocks.findIndex((b) => b.id === 'general'), own = JSON.stringify([was.reply!.title, was.reply!.says, was.reply!.blocks.slice(0, at)]); runs.length = 0; model(() => SIX); const m = await asks('For six people'); assert.equal(m.state, 'made', m.wrong); assert.equal(JSON.stringify([m.reply!.title, m.reply!.says, m.reply!.blocks.slice(0, at)]), own); assert.equal(m.reply!.blocks[at]!.id, 'general'); assert.match(shown(m), /900 g/); assert.doesNotMatch(shown(m), /300 g/); assert.equal(runs.length, 1); assert.doesNotMatch(run(0).text, /Ada|18:30/);
});
test('the part that couldn’t be written is written when it’s pressed', async () => {
  await R.event('Supper with Ada', 6, '18:30', '20:30'); model(async ({ look }) => { await look('read_day', { day: R.when(6, '12:00').slice(0, 10) }); await look('write_sheet', { kind: 'recipe' }); return { title: 'Ada’s here on Wednesday at 18:30' }; }, () => null, () => null); let hit = 0; const was = await asks('What should I cook when Ada comes on Wednesday?'); assert.match(shown(was), new RegExp(GENERAL_PART)); runs.length = 0; model(() => { hit++; return SOUP; }); const m = await asks(GENERAL_PART); assert.equal(hit, 1); assert.equal(m.state, 'made', m.wrong); assert.match(shown(m), /300 g/); assert.doesNotMatch(shown(m), new RegExp(GENERAL_PART)); assert.match(m.reply!.title, /Ada/); assert.ok(!run(0).text.includes('CHANGE IT'));
});
test('six changes, one after another, stay inside what there’s room for', async () => {
  const SAID = ['For six people', 'Make it shorter', 'Make it plainer', 'For two people', 'Make it longer', 'For ten people', 'Make it simpler']; for (const size of ['large', 'small'] as const) { await R.clear(); world.size = size; await soup(); let n = 0; for (const q of SAID) { runs.length = 0; means('has'); model(() => SIX); const m = await asks(q); assert.equal(m.state, 'made', `${q}: ${m.wrong}`); n++; const o = run(0), read = tokens(o.instructions) + tokens(o.text) + (o.shape ?? []).reduce((k, f) => k + fieldTokens(f), 0); assert.ok(read <= (size === 'large' ? 2000 : 1000), `${size} ${q}: ${read}`); assert.ok(m.sheet!.asks.length <= 6); assert.equal(m.sheet!.asks[0], 'Give me a recipe for leek and potato soup'); assert.equal(m.sheet!.asks.at(-1), q); if (/people/.test(q)) assert.deepEqual(m.sheet!.given, [q.toLowerCase()]); } assert.equal(n, SAID.length); }
  assert.ok(tokens(MEANT_SHAPE.map(String).join()) < 60);
});

/* ---- a message ---- */
test('what was left out is put in when it’s pressed, and the one before hasn’t got it', async () => {
  const was = await message(); let text = ''; model(({ o }) => { text = (o as unknown as Run).text; assert.equal((o as unknown as Run).instructions, WRITES_IT); return 'I can’t make Saturday, or the party.'; }); const m = await asks('Put in “the party”'); assert.equal(m.state, 'made', m.wrong); assert.match(text, /^THE POINTS\n- I can’t make Saturday\n- the party$/); assert.equal(draft(m), 'Ada, I can’t make Saturday, or the party.'); assert.equal(runs.length, 1); assert.equal(smalls.length, 0); assert.ok(!m.change!.blocks.some((b) => /^(?:left|put)~/.test(b.id))); assert.deepEqual(m.reply!.next, ['The one before']); assert.equal(R.of(was.id).change, undefined, 'there’s only ever one gold');
  assert.ok(M.forward(was.id)); const b = last(); assert.equal(draft(b), 'Ada, I can’t make Saturday.'); assert.match(JSON.stringify(b.change!.blocks), /Left out: the party/); assert.equal(R.of(m.id).change, undefined, 'nor can it be sent from both'); await M.keep(b.id); assert.equal(last().state, 'done', last().wrong); assert.deepEqual(texts(), ['Ada, I can’t make Saturday.']);
});
test('said another way: once to see what’s meant, and once to write it', async () => {
  await message(); means('put'); let text = ''; model(({ o }) => { text = (o as unknown as Run).text; return 'I’m so sorry, I can’t make Saturday.'; }); const m = await asks('Say it more kindly'); assert.equal(m.state, 'made', m.wrong); assert.equal(runs.length + smalls.length, 2); assert.equal(draft(m), 'Ada, I’m so sorry, I can’t make Saturday.'); assert.match(text, /IT SAYS THIS NOW\nI can’t make Saturday\.\nCHANGE IT LIKE THIS\nSay it more kindly/); assert.doesNotMatch(text, /party/); assert.match(JSON.stringify(m.change!.blocks), /Left out: the party/);
  // (what InFlite's rules know isn't asked about)
  runs.length = smalls.length = 0; model(() => 'Sorry, I can’t make Saturday.'); const k = await asks('Make it shorter'); assert.equal(smalls.length, 0); assert.equal(runs.length, 1); assert.equal(draft(k), 'Ada, sorry, I can’t make Saturday.'); await M.keep(k.id); assert.deepEqual(texts(), ['Ada, sorry, I can’t make Saturday.']);
});
test('something more to say goes after what’s there, and only “instead” takes its place', async () => {
  for (const q of ['And say I’ll bring cake next time', 'Also say I’ll bring cake next time']) { M.afresh(); await message(); world.small['points'] = () => null; model(async ({ look }) => { await look('change_waiting', { change: 'I’ll bring cake next time' }); return { title: 'To Ada' }; }, () => 'I’ll bring cake next time.'); const m = await asks(q); assert.match(draft(m), /I can’t make Saturday/, q); assert.match(draft(m), /cake/, q); }
});
test('words they’ve given it in marks are what it says, and nothing’s left out for how they were put', async () => {
  await message(); means('has'); model(() => assert.fail('nobody writes it')); const m = await asks('Change it to “I won’t be there on Saturday”'); assert.equal(m.state, 'made', m.wrong); assert.equal(draft(m), 'Ada, I won’t be there on Saturday.'); assert.doesNotMatch(JSON.stringify(m.change!.blocks), /Left out: [^"]*(?:Change|to “)/);
  M.afresh(); await message(); means('has'); world.small['points'] = () => ({ points: [{ words: 'the weekend', is: 'say' }, { words: 'Don’t say', is: 'keep back' }, { words: 'Saturday', is: 'keep back' }], ready: false }); model(() => 'I can’t make the weekend.'); const n = await asks('Don’t say Saturday, say the weekend'); assert.equal(draft(n), 'Ada, I can’t make the weekend.'); assert.doesNotMatch(JSON.stringify(n.change!.blocks), /Left out: (?:Don’t say|Saturday)/); assert.match(JSON.stringify(n.change!.blocks), /Left out: the party/);
});
test('a secret that whoever rewrites it brings back goes, and so does what’s made up', async () => {
  await message(); means('put'); model(() => 'I’m sorry, I can’t make Saturday. I’ll miss the party. I’m in Keswick on Tuesday.'); const m = await asks('Say it more kindly'); assert.equal(draft(m), 'Ada, I’m sorry, I can’t make Saturday.');
});
test('a message that can’t be changed still waits, and can be sent', async () => {
  const was = await message(); means('put'); model(() => null); const m = await asks('Say it more kindly'); assert.equal(m.state, 'wrong'); assert.equal(m.wrong, NOT_CHANGED); assert.equal(R.of(was.id).state, 'made'); await M.keep(was.id); assert.equal(R.of(was.id).state, 'done', R.of(was.id).wrong); assert.deepEqual(texts(), ['Ada, I can’t make Saturday.']);
});
test('off, what’s said next of either goes on as it did', async () => {
  await soup(); WHOLE.on = false; try { model(() => ({ title: 'For six, then' })); await asks('For six people'); assert.ok(!run(0).text.includes('CHANGE IT LIKE THIS')); assert.equal(last().sheet, undefined); } finally { WHOLE.on = true; }
});
