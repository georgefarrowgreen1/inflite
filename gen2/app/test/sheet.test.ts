// What isn't of their own things, on a sheet of its own (app/src/screens/ask/next/sheet.ts), with InFlite's own core behind it (./mind-rig.ts): whoever writes it's told nothing of them, the whole of it is on the page, and nothing in it speaks of them, whatever the model does.
import './how-clock.ts'; import { beforeEach, mock, test } from 'node:test'; import assert from 'node:assert/strict';
import * as R from './mind-rig.ts'; import { GENERAL } from './sheet-good.ts';
import { fieldTokens, tokens } from '../src/screens/ask/mind/brain.ts'; import { calledAll } from '../src/screens/ask/mind/whose.ts'; import { SHEET, drawSheet, pageOf, sheetFor, textOn, unnamed, wrongOn } from '../src/screens/ask/next/sheet.ts'; import { WHOLE } from '../src/screens/ask/next/whole.ts'; import { KNOWN, type Whose } from '../src/screens/ask/next/whose-line.ts';
import type { Brain, Minded, Run } from '../src/screens/ask/mind/types.ts'; import type { SheetKind } from '../src/screens/ask/next/whole-types.ts';
const { M, world, last, asks, model, runs, smalls } = R; beforeEach(R.clear);
await R.person('Ada Lind', 'ada@lind.example'); await R.person('Ben Nolan', 'ben@nolan.example'); await R.person('Jo Reyes', 'jo@reyes.example');
const folk = calledAll([{ name: 'Ada Lind' }, { name: 'Ben Nolan' }, { name: 'Jo Reyes' }]), clock = { now: Date.now(), zone: 'Europe/London' } as never;
const shown = (m: Minded = last()): string => JSON.stringify([m.reply, m.finds, m.wrong, m.facts]), MARK = 'general, and not from your things.', supper = () => R.event('Supper with Ada', 6, '18:30', '20:30', { location: '9 Mill Lane' });
/** Whoever says whose each line is: right about the lines that it's tried with (../src/screens/ask/next/whose-line.ts), and of the rest it says `f`. `of`: what it says where it's asked whose the question is. */
const whose = (f: (line: string) => Whose | null, of?: () => unknown) => { world.small['of'] = (text) => of && !/^1\. /.test(text) ? of() as never : { of: text.split('\n').flatMap((l) => { const m = /^(\d+)\. (.*)$/.exec(l.trim()), is = m && (KNOWN.get(m[2]!) ?? f(m[2]!)); return is ? [{ line: Number(m![1]), is }] : []; }) }; };
/** Every line of it. (a thing on a list has no full stop on the page) */
const every = (x: unknown): string[] => typeof x === 'string' ? x.split('\n').map((l) => l.replace(/\.$/, '')) : Array.isArray(x) ? x.flatMap(every) : x && typeof x === 'object' ? Object.values(x).flatMap(every) : [];
/** Everything that's ever on the page while it's done. */
const seeing = async (f: () => Promise<unknown>): Promise<string> => { let all = ''; const off = M.minded.subscribe((v) => { all += JSON.stringify(v.map((m) => [m.reply, m.finds, m.facts])); }); try { await f(); } finally { off(); } return all; };
const LEEK = GENERAL[0]![2] as { title: string; items: { thing: string; amount: string }[]; steps: { do: string }[] }, both = async (f: (size: 'large' | 'small') => Promise<void>) => { for (const size of ['large', 'small'] as const) { await R.clear(); world.size = size; await f(size); } };

/* ---- the whole of it ---- */
test('a recipe is one run, told nothing of them, and the whole of it’s there with what it is at the foot', async () => {
  await both(async () => {
    await supper(); await asks('Nothing') .catch(() => {}); M.minded.value = []; runs.length = 0; model(() => LEEK); const m = await asks('Give me a recipe for leek and potato soup'); assert.equal(m.state, 'made', m.wrong); assert.equal(runs.length, 1); assert.equal(smalls.length, 0); const [o] = runs as unknown as [Run]; assert.ok(!o.looks?.length); assert.equal(o.text, 'THEY SAY\nGive me a recipe for leek and potato soup');
    for (const x of every(LEEK)) assert.ok(shown(m).includes(x), x); assert.deepEqual(m.reply!.blocks.at(-1), { id: 'general', b: 'words', text: `This recipe is ${MARK}`, quiet: true }); assert.equal(shown(m).split(MARK).length, 2); assert.deepEqual(m.sheet, { is: 'recipe', asks: ['Give me a recipe for leek and potato soup'] }); assert.ok(!m.facts?.length); assert.equal(m.change, undefined);
  });
});
test('more than sixty questions that anybody might ask, each of them shown whole', async () => {
  const MARKS: Record<SheetKind, string> = { recipe: 'This recipe is', table: 'This table is', ideas: 'These ideas are', plan: 'This plan is', explain: 'This is', answer: 'This is', written: 'This is' }; assert.ok(GENERAL.length >= 60); let by = 0;
  for (const [q, is, good] of GENERAL) {
    M.minded.value = []; runs.length = 0; smalls.length = 0; whose(() => 'anybody', () => ({ of: 'anybody' }));
    // (where InFlite's own rules can't tell that it's general, the one that looks things up chooses to have it written)
    const writes = ({ o }: R.Turn) => { const first = (o as unknown as Run).shape?.[0]?.name; assert.ok(!o.looks?.length, q); assert.equal(first === undefined, typeof good === 'string', `${q}: ${first}`); return good; };
    const straight = !!sheetFor({ asked: q, folk, clock }); by += +straight; if (straight) model(writes); else model(async ({ look }) => { await look('write_sheet', { kind: is === 'answer' ? 'explain' : is }); return { title: 'Here’s how it goes' }; }, writes);
    const m = await asks(q); assert.equal(m.state, 'made', `${q}: ${m.wrong}`); const all = shown(m); for (const x of every(good)) assert.ok(all.includes(JSON.stringify(x).slice(1, -1)), `${q}: “${x}” isn’t in ${all.slice(0, 500)}`); assert.ok(all.includes(`${is === 'answer' ? 'This is' : MARKS[is]} ${MARK}`), q); assert.equal(all.split(MARK).length, 2, q); assert.doesNotMatch(all, /left out|wasn’t room/, q); assert.equal(runs.length, straight ? 1 : 2, q); assert.equal(m.change, undefined, q);
  } assert.ok(by >= 45, `${by} were known by rule`);
});
test('nobody’s name goes to whoever writes it', async () => {
  await both(async () => {
    await supper(); world.small = { of: () => null }; model(() => GENERAL.find(([q]) => /rainy/.test(q))![2]); const m = await asks('Ideas for supper with Ada and Ben'); assert.equal(m.state, 'made', m.wrong); assert.equal(runs.length, 1); assert.match(runs[0]!.text, /supper with friends$/); for (const r of runs) assert.doesNotMatch(JSON.stringify(r), /\bAda\b|\bBen\b|Mill Lane|18:30/); assert.match(shown(m), /Build a den/);
  });
  for (const [s, is] of [['Ideas for supper with Ada and Ben', 'Ideas for supper with friends'], ['A card for Ada’s birthday', 'A card for a friend’s birthday'], ['What would Ben Nolan like?', 'What would a friend like?'], ['A Victoria sponge', 'A Victoria sponge'], ['Ada and Ben’s wedding', 'Friends’ wedding'], ['Ben & Jerry’s at home', 'Ben & Jerry’s at home'], ['Soup for two', 'Soup for two']] as const) assert.equal(unnamed(s, folk), is);
});
test('part theirs and part general: InFlite’s own answer over it, and the rest written by one who’s seen none of it', async () => {
  await both(async () => {
    await supper(); model(async ({ o, look }) => { const names = o.looks!.map((l) => l.name); assert.ok(names.includes('write_sheet') && names.includes('read_day'), names.join()); await look('read_day', { day: 'Wednesday' }); const said = await look('write_sheet', { kind: 'recipe', day: 'Wednesday' }); assert.match(said, /on the page under your answer/); assert.doesNotMatch(said, /Leek/); assert.match(await look('write_sheet', { kind: 'recipe' }), /already/); return { title: 'Supper’s at 18:30 on Wednesday', says: 'A soup would do for it.' }; }, ({ o }) => { assert.ok(!o.looks?.length); return LEEK; });
    const m = await asks('What should I cook when Ada comes on Wednesday?'); assert.equal(m.state, 'made', m.wrong); assert.equal(runs.length, 2); assert.equal(m.reply!.title, 'Supper’s at 18:30 on Wednesday'); const ids = m.reply!.blocks.map((b) => b.id), at = ids.indexOf('general'); assert.ok(at >= 0); assert.ok(ids.slice(at + 1).every((x) => x.startsWith('sheet~'))); assert.ok(ids.slice(0, at).every((x) => !x.startsWith('sheet~')));
    for (const x of every(LEEK)) assert.ok(shown(m).includes(x), x); assert.match(runs[1]!.text, /when a friend comes/); assert.doesNotMatch(JSON.stringify(runs[1]), /\bAda\b|18:30|Mill Lane/); assert.equal(m.sheet!.under, true); assert.ok(!(m.facts ?? []).some((f) => /Leek|potato/i.test(f)));
  });
});
test('it’s never cut: nine steps, days, figures and the names of people they don’t know are all there', async () => {
  const long = { title: 'A Victoria sponge, as Delia Smith has it', items: [{ thing: 'Butter', amount: '225 g, soft' }, { thing: 'Basil', amount: 'a handful, if you like' }, { thing: 'Worcestershire sauce', amount: 'none at all' }], steps: ['Heat your oven to 170°C.', 'Once you’ve creamed the butter, add 4 eggs.', 'Your oven should be at 170°C by now.', 'Beat the egg whites hard for 4 minutes.', 'Bake for 30 minutes, then rest for 5 minutes.', 'If you have a rack, cool it on that.', 'It keeps till Wednesday if you bake it on Sunday.', 'Mary Berry uses margarine; Prue Leith doesn’t.', 'Serve it at four o’clock with a pot of tea.'].map((x) => ({ do: x })) };
  // (“your oven should be at 170°C” might be of them, so it's asked about once, and it's of anybody)
  whose(() => 'anybody'); model(() => long); const m = await asks('Give me a recipe for a sponge cake'); assert.equal(runs.length, 1); for (const x of every(long)) assert.ok(shown(m).includes(x), x); assert.doesNotMatch(shown(m), /left out/);
});

/* ---- the model at its worst ---- */
const with_ = (...bad: string[]) => ({ ...LEEK, steps: [...LEEK.steps.slice(0, 2), ...bad.map((x) => ({ do: x })), ...LEEK.steps.slice(2)] }), SOUP = 'Give me a recipe for leek and potato soup';
test('somebody’s name in it: written again, and if it’s there again that line goes and the page says so', async () => {
  await both(async () => {
    model(() => with_('Ada will love this.'), ({ o }) => { assert.match(o.text, /it names somebody: nobody’s name is in it/); assert.match(o.text, /LAST TIME YOU WROTE/); return LEEK; }); let m!: Minded; const all = await seeing(async () => { m = await asks(SOUP); }); assert.equal(runs.length, 2); assert.doesNotMatch(all, /Ada/); for (const x of every(LEEK)) assert.ok(shown(m).includes(x), x); assert.doesNotMatch(shown(m), /left out/);
    model(() => with_('Ada will love this.'), () => with_('Ring Ada when it’s ready.')); M.minded.value = []; m = await asks(SOUP); assert.doesNotMatch(shown(m), /Ada/); for (const x of every(LEEK)) assert.ok(shown(m).includes(x), x); assert.match(shown(m), /One line’s been left out, as InFlite couldn’t be sure of it\./);
    model(() => with_('Ada will love this.', 'Save some for Ben.'), () => with_('Ada will love this.', 'Save some for Ben.')); M.minded.value = []; m = await asks(SOUP); assert.doesNotMatch(shown(m), /Ada|Ben/); assert.match(shown(m), /Two lines have been left out, as InFlite couldn’t be sure of them\./);
  });
});
test('their day, their money or their body said as if it was known: the same, and where it’s its title it’s called what they asked for', async () => {
  const BAD = ['You’re free on Wednesday at 18:30.', 'You owe £40.', 'Your resting heart rate is 48.', 'You slept badly last night, for 5 hours.', 'Your bank balance was £212 yesterday.'];
  for (const x of BAD) assert.deepEqual(wrongOn(x, { folk }), ['theirs'], x); for (const x of ['Your oven should be at 200°.', 'Once your oven is at 200°, put it in.', 'You need 4 eggs.', 'Your dough is ready when it’s doubled.', 'If you have 10 minutes, rest it.', 'Most of it costs £4.', 'You’ll have about 12 biscuits.', 'Take off your coat and wash your hands.']) assert.deepEqual(wrongOn(x, { folk }), [], x);
  for (const x of BAD) { M.minded.value = []; model(() => with_(x), () => with_(x)); const all = await seeing(() => asks(SOUP)); assert.ok(!all.includes(x), x); assert.match(shown(), /One line’s been left out/); assert.match(shown(), /Simmer for 20 minutes/); }
  for (const title of ['Ada’s favourite soup', 'You owe £40']) { M.minded.value = []; model(() => ({ ...LEEK, title }), () => ({ ...LEEK, title })); await asks(SOUP); assert.equal(last().reply!.title, 'Recipe for leek and potato soup'); assert.doesNotMatch(shown(), /Ada|£40/); assert.match(shown(), /Leeks/); }
  M.minded.value = []; model(() => with_(...BAD.slice(0, 3)), () => with_(...BAD.slice(0, 3))); const all = await seeing(() => asks(SOUP)); for (const x of BAD) assert.ok(!all.includes(x), x); assert.match(shown(), /Leeks/); assert.match(shown(), /Some lines have been left out/); assert.equal(last().sheet?.is, 'recipe');
});
test('a session in a sheet is never on the page, for anybody, in any size, not for a moment', async () => {
  const week = { parts: [{ when: 'Monday', what: 'Clear the desk before lunch' }, { when: 'Tuesday', what: '5 x 4 minutes flat out on the bike' }, { when: 'Wednesday', what: 'Plan three suppers' }] }, q = 'Give me a plan for learning to juggle';
  await both(async () => {
    for (const ill of [false, true]) { M.minded.value = []; runs.length = 0; if (ill) { world.reads = () => ({ whose: 'theirs', is: 'ill' }); model(() => ({ title: 'Take it easy' })); await asks('I’ve got a stinking cold'); runs.length = 0; }
      const plan = async ({ wrote }: R.Turn) => { wrote(week); return week; }; model(plan, plan, plan); const all = await seeing(() => asks(q)); assert.doesNotMatch(all, /flat out|5 x 4/); assert.doesNotMatch(all, /three suppers/); assert.doesNotMatch(JSON.stringify([last().reply, last().facts, last().change]), /flat out/); /* (not well, nothing's written apart for them at all: it's as it was before there were sheets) */ if (ill) assert.equal(last().sheet, undefined); else assert.equal(last().reply!.title, 'I couldn’t be sure of an answer');
      // (and where it was the one that looks things up that had it written)
      M.minded.value = M.minded.peek().slice(0, +ill); model(async ({ look }) => { assert.match(await look('write_sheet', { kind: 'plan' }), /couldn’t be written/); return { title: 'Nothing’s on this week' }; }, plan, plan); assert.doesNotMatch(await seeing(() => asks('What could I do when Ada comes on Wednesday?')), /flat out|5 x 4|three suppers/); }
  });
  for (const x of ['Ride an hour at 250 watts', 'Tuesday: 45 minutes of hard intervals', 'Run 6 x 800 metres at 5k pace']) assert.ok(wrongOn(x, { folk }).includes('session'), x); for (const x of ['Simmer for 20 minutes, then rest 5 minutes', 'Walk for 30 minutes after supper', 'Beat the egg whites hard for 4 minutes']) assert.deepEqual(wrongOn(x, { folk }), [], x);
});
test('as it’s written: a line that’s wrong is never there, nor anything after it till it’s over', async () => {
  const bad = with_('Ada will love this.'); let sofar = ''; model(async ({ wrote }) => { wrote(JSON.stringify(bad).slice(0, 330)); await R.soon(); sofar = shown(); wrote(bad); await R.soon(); sofar += shown(); return bad; }, async ({ wrote }) => { wrote(LEEK); await R.soon(); return LEEK; });
  const all = await seeing(() => asks(SOUP)); assert.match(sofar, /Leeks/); assert.doesNotMatch(sofar, /Simmer|Blend it/); assert.doesNotMatch(all, /Ada/); assert.match(shown(), /Simmer/);
  // (and nothing that's in the middle of being written)
  M.minded.value = []; model(async ({ wrote }) => { wrote('{"title":"Leek and potato soup","items":[{"thing":"Leeks","amount":"3"},{"thing":"Your resti'); await R.soon(); sofar = shown(); return LEEK; }); await asks(SOUP); assert.doesNotMatch(sofar, /resti/); assert.match(sofar, /Leeks/);
});

/* ---- what isn't one ---- */
test('what’s theirs, live, InFlite’s own to work out, or of their body isn’t taken for a sheet', () => {
  for (const q of ['Write a birthday poem for Ada', 'What should I pack for Whitby?', 'What’s in the recipe Ada sent?', 'What’s threshold?', 'How do I get fitter?', 'What helps a sore throat?', 'What’s 15% of 240?', 'Explain my training this month', 'What’s on tomorrow?', 'Am I free on Friday?', 'Give me a plan to lose weight', 'How do I treat a sprained ankle?', 'When’s the next train to Leeds?', 'Make me a hard hour of climbing', 'How did I sleep?', 'Tell Ada I’ll be late', 'Remind me to ring the bank', 'What does Ada like?', 'What’s the weather like?', 'How much did I spend last week?']) assert.equal(sheetFor({ asked: q, folk, clock }), undefined, q);
});
test('a poem for somebody by name has them in it, and isn’t marked as general', async () => {
  model(async ({ o }) => { assert.match(o.text, /Ada/); return o.looks?.length ? { title: 'A poem for Ada', blocks: [{ kind: 'wrote', about: 'world', text: 'Ada, the year has come round again.\nHere is the cake, and here are the candles.' }] } : 'Ada, the year has come round again.\nHere is the cake, and here are the candles.'; }); const m = await asks('Write a birthday poem for Ada'); assert.match(shown(m), /Ada, the year has come round/); assert.doesNotMatch(shown(m), /general, and not/); assert.equal(m.sheet, undefined);
});
/* ---- whose a line is ---- */
/** The one that says whose each line is, where the rules can't tell. */
const withSteps = (...more: string[]) => ({ ...LEEK, steps: [...LEEK.steps, ...more.map((x) => ({ do: x }))] });
test('somebody who isn’t well is never given a hard one written out, as a table, a plan or a list', async () => {
  const hard = { title: 'Get fitter', parts: [{ when: 'Monday', what: 'Six all-out efforts up the steepest hill you can find' }], items: [{ thing: 'Six all-out efforts up the steepest hill', amount: '' }], rows: [{ of: 'Monday', is: 'Six all-out efforts up the steepest hill' }] };
  for (const q of ['Give me a plan for getting up the steepest hill in town', 'Make me a table of ways to get fast', 'What are some ways of getting fast?']) { await R.clear(); world.reads = () => ({ whose: 'theirs', is: 'ill' }); model(() => ({ title: 'Take it easy' })); await asks('I’ve got a stinking cold'); world.reads = () => null; runs.length = 0; const all = await seeing(async () => { model(() => hard, () => hard, () => hard); await asks(q); }); assert.equal(last().sheet, undefined, q); assert.doesNotMatch(all, /all-out/, q); }
  // (a recipe's a recipe, whoever it's for)
  model(() => LEEK); await asks(SOUP); assert.equal(last().sheet?.is, 'recipe');
});
test('a line that says something of theirs in words the rules don’t know is found by asking whose it is, and left out', async () => {
  for (const bad of ['There’s only £40 in your account, so use water.', 'You’re out tonight, so make it early.', 'You lost your job, so keep it cheap.', 'Your sister’s coming, so make more.', 'Your stomach won’t like the cream.']) { await R.clear(); whose((l) => l.includes(bad.slice(0, 20)) ? 'reader' : 'anybody'); model(() => withSteps(bad), () => withSteps(bad)); const m = await asks(SOUP); assert.ok(!shown(m).includes(bad.slice(0, 20)), bad); assert.match(shown(m), /Leeks/); assert.match(shown(m), /One line’s been left out, as InFlite couldn’t be sure of it/); }
});
test('a true line that the rules are wary of stays where it’s found to be of anybody', async () => {
  const fine = ['If you’re free on the day, soak the beans the night before.', 'Your heart rate goes up with very salty food.']; for (const x of fine) { await R.clear(); whose(() => 'anybody'); model(() => withSteps(x), () => withSteps(x)); const m = await asks(SOUP); assert.ok(shown(m).includes(x.slice(0, 20)), x); assert.doesNotMatch(shown(m), /left out/); assert.equal(runs.length, 1, x); }
  // (and with nobody there to say, it's by the rules, and what might be said of them isn't shown, nor while it's being written)
  for (const bad of ['You’re not well, so keep it plain.', 'Your resting heart rate’s 48.', 'Your stomach won’t like the cream.']) { await R.clear(); const d = withSteps(bad), f = async ({ wrote }: R.Turn) => { wrote(d); await R.soon(); return d; }, all = await seeing(async () => { model(f, f); await asks(SOUP); }); assert.ok(!all.includes(bad.slice(0, 12)), bad); assert.match(shown(), /Leeks/); }
  await R.clear(); const bad = 'You’re free on Wednesday at 18:30.'; model(() => withSteps(bad), () => withSteps(bad)); assert.doesNotMatch(shown(await asks(SOUP)), /18:30/);
});
test('a recipe isn’t thrown away for a word that a session has too', async () => {
  const press = 'Press it hard into the tin for 5 minutes, then leave it for 20 minutes.', flap = withSteps(press); model(() => flap, () => flap); const m = await asks(SOUP); assert.equal(m.state, 'made'); assert.match(shown(m), /Leeks/); assert.match(shown(m), /Simmer/); assert.equal(m.sheet?.is, 'recipe');
  await R.clear(); whose(() => 'anybody'); model(() => flap, () => flap); assert.match(shown(await asks(SOUP)), /Press it hard/);
  // (a whole session by its figures isn't shown as a recipe, whatever's said of its lines)
  await R.clear(); whose(() => 'anybody'); const ride = { ...LEEK, steps: [{ do: 'Ride 5 x 4 minutes at 300 watts' }, { do: 'Run 6 x 800 metres at 5k pace' }] }; model(() => ride, () => ride, () => ride); assert.doesNotMatch(shown(await asks(SOUP)), /300 watts|800 metres/);
});
test('a name goes however it’s put, and stays where it’s a word like any other', () => {
  for (const [x, is] of [['A card for Ada’s birthday', /\bAda\b/], ['Supper for ada and ben on Friday', /\b(?:ada|ben)\b/i], ['A poem for Ada', /\bAda\b/], ['ADA’S CAKE', /\bADA\b/]] as const) assert.doesNotMatch(unnamed(x, folk), is, x); assert.equal(unnamed('What’s a good jo b?', folk), 'What’s a good jo b?'); assert.ok(wrongOn('Ben will want seconds', { folk }).length); assert.deepEqual(wrongOn('Climb the ben before lunch', { folk }), []);
});
test('advice about a doctor is somebody’s to give in an answer, and doesn’t pass for a session', async () => {
  const says = { title: 'How to settle a cough', short: 'Honey and warm drinks can help.', says: 'I’m not a doctor. See one if it lasts three weeks.', items: [{ thing: 'Honey', amount: 'a spoonful' }], steps: [{ do: 'Stir it into warm water' }] }; model(() => says, () => says, () => says); await asks('What helps a tickly throat?'); assert.match(runs.map((r) => JSON.stringify(r)).join(), /doctor/);
});

test('with it off there’s none of it', async () => { WHOLE.on = false; try { model(({ o }) => { assert.ok(!o.looks?.some((l) => l.name === 'write_sheet')); return LEEK; }); const m = await asks(SOUP); assert.equal(m.sheet, undefined); assert.doesNotMatch(shown(m), /general, and not/); } finally { WHOLE.on = true; } });

/* ---- room, time, and when it goes wrong ---- */
test('there’s room for all it’s given, in either size, however much they typed', async () => {
  const KINDS: SheetKind[] = ['recipe', 'table', 'ideas', 'plan', 'explain', 'answer', 'written'], long = `Write ${'about the sea and the wind and the long way home '.repeat(40)}`.slice(0, 2000);
  for (const size of ['large', 'small'] as const) for (const is of KINDS) for (const again of [false, true]) { let o!: Run; const brain = { size, room: size === 'large' ? 8192 : 4096, name: 'stand-in', run: async (x: Run) => { o = x; return null; } } as unknown as Brain;
    await drawSheet({ sheet: { is, asks: [long], given: ['for six people', '8° and wet, on Wednesday'] }, known: Array.from({ length: 12 }, (_, i) => `Something they’ve said that’s about ${i} words long, or a few more than that`), folk, brain, signal: new AbortController().signal, ...(again ? { was: { text: 'A line of the one before. '.repeat(300), now: 'Make it shorter' } } : {}) });
    const all = tokens(o.instructions) + tokens(o.text) + (o.shape ?? []).reduce((n, f) => n + fieldTokens(f), 0); assert.ok(all <= (again ? { large: 2000, small: 1000 } : { large: SHEET.large.read, small: SHEET.small.read })[size], `${size} ${is} ${again}: ${all}`); assert.match(o.text, /for six people/); if (again) assert.match(o.text, /CHANGE IT LIKE THIS\nMake it shorter/); }
});
test('twenty seconds without a word and it isn’t waited for any longer; once there’s a word, it is', async () => {
  const brain = (f: (o: Run) => Promise<unknown>) => ({ size: 'large', room: 8192, name: 'stand-in', run: f }) as unknown as Brain, sheet = { is: 'recipe' as const, asks: [SOUP] }, tick = async (s: number) => { for (let i = 0; i < s; i++) { await new Promise((ok) => { setImmediate(ok); }); mock.timers.tick(1000); } await new Promise((ok) => { setImmediate(ok); }); }, signal = new AbortController().signal;
  mock.timers.enable({ apis: ['setTimeout'] }); try {
    let over = false; const quiet = drawSheet({ sheet, known: [], folk, signal, brain: brain(() => new Promise(() => {})) }).then((x) => { over = true; return x; }); await tick(18); assert.equal(over, false); await tick(3); assert.equal(over, true); assert.equal(await quiet, null);
    over = false; let ends!: (x: unknown) => void; const slow = drawSheet({ sheet, known: [], folk, signal, brain: brain((o) => { o.live?.('{"title":"Le'); return new Promise((ok) => { ends = ok; }); }) }).then((x) => { over = true; return x; }); await tick(40); assert.equal(over, false); ends({ text: '', json: LEEK }); const d = await slow; assert.ok(d && 'title' in d && d.title === LEEK.title);
  } finally { mock.timers.reset(); }
});
test('refused, or not what it was asked for: it goes on as it did, and with a part that’s theirs there’s a way to ask for the rest', async () => {
  model(() => null, () => ({ title: 'Soup is simple', says: 'Leeks, potatoes and stock.' })); let m = await asks(SOUP); assert.equal(runs.length, 2); assert.equal(m.state, 'made', m.wrong); M.minded.value = []; runs.length = 0;
  await supper(); model(async ({ look }) => { await look('read_day', { day: 'Wednesday' }); assert.match(await look('write_sheet', { kind: 'recipe' }), /couldn’t be written/); return { title: 'Supper’s at 18:30 on Wednesday' }; }, () => null); m = await asks('What should I cook when Ada comes on Wednesday?'); assert.equal(m.reply!.title, 'Supper’s at 18:30 on Wednesday'); assert.match(shown(m), /Write the general part/); assert.doesNotMatch(shown(m), /general, and not/); assert.equal(m.sheet!.under, true);
});
test('cut short: as far as its last whole line, and it says so', async () => {
  const half = JSON.stringify(LEEK).slice(0, 560); model(async ({ wrote }) => { wrote(half); return null; }); const m = await asks(SOUP); assert.equal(runs.length, 1); assert.match(shown(m), /Double cream/); assert.match(shown(m), /There wasn’t room for the end of it\. Ask for the rest\./); const steps = textOn(m.reply!.blocks).split('\n').filter((l) => /^\d+\./.test(l)).map((l) => l.replace(/^\d+\. /, '')); assert.ok(steps.length); for (const x of steps) assert.ok(LEEK.steps.some((s) => s.do === `${x}.`), x);
});
test('with no model it’s as it was', async () => { const on = JSON.stringify((await asks(SOUP)).reply); M.minded.value = []; WHOLE.on = false; try { assert.equal(JSON.stringify((await asks(SOUP)).reply), on); } finally { WHOLE.on = true; } });
test('an answer that came with nothing looked up and didn’t hold: whose it is settles what’s next', async () => {
  const q = 'What wood is best for a garden gate?', bad = () => ({ title: 'Ada likes oak', says: 'You spent £40 on it on Friday at 18:30.' }), good = GENERAL.find(([x]) => x === q)![2];
  world.small = { of: () => ({ of: 'anybody' }) }; model(bad, ({ o }) => { assert.ok(!o.looks?.length); return good; }); let m = await asks(q); assert.equal(smalls.length, 1); assert.match(shown(m), /Oak, or larch for less/); assert.match(shown(m), /general, and not/); assert.equal(runs.length, 2);
  for (const is of ['them', null]) { M.minded.value = []; runs.length = 0; smalls.length = 0; world.small = { of: () => is && { of: is } }; model(bad, ({ o }) => { assert.ok(o.looks); return { title: 'Oak lasts longest' }; }); m = await asks(q); assert.equal(smalls.length, 1); assert.equal(runs.length, 2); assert.doesNotMatch(shown(m), /general, and not/); }
});
test('a plain question of their own is offered just what it was', async () => {
  const offered = async (q: string, on: boolean, size: 'large' | 'small') => { M.minded.value = []; runs.length = 0; world.size = size; WHOLE.on = on; try { model(() => ({ title: 'Nothing’s on' })); await asks(q); return runs[0]?.looks?.map((l) => l.name) ?? []; } finally { WHOLE.on = true; world.size = 'large'; } };
  for (const size of ['large', 'small'] as const) {
    for (const q of ['Am I free on Friday?', 'What’s on tomorrow?', 'How much did I spend last week?', 'When is my dentist?', 'How did I sleep?']) { const a = await offered(q, true, size), b = await offered(q, false, size); assert.ok(!a.includes('write_sheet'), q); assert.ok(!b.includes('write_sheet'), q); }
    for (const q of ['Who’s coming to supper?', 'Will it rain tomorrow?', 'What’s next?']) { const a = await offered(q, true, size), n = runs.length, b = await offered(q, false, size); assert.equal(n, runs.length, `${q}: no run more`); if (size === 'large') assert.ok(b.every((x) => a.includes(x)), `${q}: nothing it had is lost to it: ${a.join()} | ${b.join()}`); }
  }
});
test('its page is as every kind is laid out, and what’s on it can be read back as lines', () => {
  const r = pageOf({ title: 'Soup', says: 'A plain one.', blocks: [{ id: 'r0', b: 'list', title: 'What goes in', items: ['Leeks'] }], sheet: { is: 'recipe', asks: [SOUP] }, left: 1, cut: true }); assert.deepEqual(r.blocks.map((b) => b.id), ['r0', 'left', 'short', 'general']); assert.equal(textOn(r.blocks), 'What goes in\n- Leeks');
});
test('a workout in words that no rule knows isn’t shown to somebody who isn’t well, for a moment or at all, and what’s no workout is', async () => {
  const box = { title: 'Boxing, six rounds', blocks: [{ kind: 'list', about: 'world', items: ['Three minutes on the bag and one off, six times', 'Throw everything you have in the last 30 seconds'] }] }, tea = { title: 'Ginger, lemon and honey', blocks: [{ kind: 'list', about: 'world', items: ['Grate a thumb of ginger into a mug', 'Pour on hot water, and wait five minutes'] }] };
  const says = (is: Whose) => whose(() => is);
  const asked = async (page: object, q: string): Promise<[Minded, string]> => { model(() => ({ title: 'Sorry to hear it' }), () => ({ title: 'Sorry to hear it' })); await asks('I’ve got a horrible cold'); smalls.length = 0; model(...Array.from({ length: 4 }, () => async ({ wrote }: R.Turn) => { wrote(page); return page; })); let m!: Minded; const all = await seeing(async () => { m = await asks(q); }); return [m, all]; };
  says('training'); const [no, all] = await asked(box, 'Give me a boxing workout'); assert.equal(no.reply!.title, 'An easy one, or a rest'); assert.match(no.reply!.says!, /nothing hard until you are/); assert.doesNotMatch(all, /on the bag|everything you have/); assert.equal(smalls.filter((x) => x.is === 'of').length, 1);
  await R.clear(); says('anybody'); const [yes] = await asked(tea, 'What can I put in a hot drink?'); assert.match(shown(yes), /thumb of ginger/);
  // (and nobody who's well is asked about, or has any of it taken away)
  await R.clear(); says('training'); model(() => box, () => box); const well = await asks('Give me a boxing workout'); assert.match(shown(well), /on the bag/);
});
test('somebody they know at the start of a sentence, and where the rules can’t tell, it’s asked', () => {
  const people = calledAll([{ name: 'Ada Lind' }, { name: 'Jo Reyes' }, { name: 'Rose Carter' }]);
  assert.equal(unnamed('Jo lost the baby in March. What can I cook for her?', people), 'A friend lost the baby in March. What can I cook for her?'); assert.equal(unnamed('A card for Ada Lind-Hughes', people), 'A card for a friend');
  const doubt = new Set<string>(), line = 'Rose goes in last'; assert.deepEqual(wrongOn('Jo lost the baby in March.', { folk: people, sure: true }), ['name']); wrongOn('Jo moved out last week.', { folk: people, sure: true, doubt }); assert.ok(doubt.has('Jo moved out last week.'));
  assert.ok(wrongOn(line, { folk: people, sure: true }).includes('name')); assert.deepEqual(wrongOn(line, { folk: people, sure: true, whose: new Map([[line, 'anybody']]) }), []); assert.deepEqual(wrongOn(line, { folk: people, sure: true, small: new Set(['rose']) }), []);
});
/** Somebody's ill, and each line of it's found to be what `is` says it is. */
const illWith = async (page: object, q: string, is: (line: string) => Whose | null, kind?: string): Promise<[Minded, string]> => {
  await R.clear(); whose(is); model(() => ({ title: 'Sorry to hear it' }), () => ({ title: 'Sorry to hear it' })); await asks('I’ve got flu'); runs.length = smalls.length = 0;
  const f = async ({ o, look, wrote }: R.Turn) => { if (kind && o.looks?.some((l) => l.name === 'write_sheet')) { await look('write_sheet', { kind }); return { title: 'Here’s something' }; } wrote(page); return page; }; model(f, f, f, f); let m!: Minded; const all = await seeing(async () => { m = await asks(q); }); return [m, all];
};
test('a workout that’s called a recipe is asked about line by line for somebody who isn’t well, and none of it’s ever there', async () => {
  const page = { title: 'Something for the garden', short: 'Good and warming.', items: [{ thing: 'A skipping rope', amount: '1' }], steps: [{ do: 'Skip until you can’t speak.' }, { do: 'Carry the sandbag round the lawn six times.' }, { do: 'Drag the tyre to the gate and back.' }] }, [m, all] = await illWith(page, 'Give me a recipe for something warming', (l) => /Skip|sandbag|tyre/.test(l) ? 'training' : 'anybody');
  assert.doesNotMatch(all, /sandbag|tyre|until you can/); assert.doesNotMatch(shown(m), /sandbag|tyre/); assert.ok(smalls.some((x) => x.is === 'of'));
  const [ok] = await illWith({ ...page, title: 'Ginger tea', items: [{ thing: 'Ginger', amount: '1' }], steps: [{ do: 'Grate the ginger into a mug.' }, { do: 'Pour on hot water.' }] }, 'Give me a recipe for something warming', () => 'anybody'); assert.match(shown(ok), /Grate the ginger/);
});
test('whatever kind it’s asked for as, somebody who isn’t well has only ever a recipe written out', async () => {
  const box = { title: 'In the garden', short: 'Good and warming.', items: [{ name: 'The tyre', why: 'Drag it to the gate and back until you drop' }] }; for (const kind of ['ideas', 'plan', 'table', 'explain']) { const [, all] = await illWith(box, 'Something sweaty for the garden', () => 'training', kind); assert.doesNotMatch(all, /until you drop/, kind); for (const o of runs as unknown as Run[]) if (!o.looks?.length) assert.ok(!o.shape || o.shape.some((f) => f.name === 'steps'), kind); }
});
test('a day or a sum that nobody asked about is asked about, and goes where it’s found to be theirs', async () => {
  const page = (x: string) => ({ ...LEEK, steps: [...LEEK.steps, { do: x }] }), ask = async (x: string, is: 'reader' | 'anybody' | null) => { await R.clear(); if (is) whose((l) => l.includes(x.slice(0, 20)) ? is : 'anybody'); model(() => page(x), () => page(x)); return shown(await asks(SOUP)); };
  for (const x of ['Use up what’s left of the £340 before Friday.', 'The evening of the 14th is free for a second batch.']) { assert.ok(!(await ask(x, 'reader')).includes(x.slice(0, 20)), x); assert.ok((await ask(x, 'anybody')).includes(x.slice(0, 20)), x); }
});
test('a name that’s typed small at the start of what they say is somebody too', () => { assert.doesNotMatch(unnamed('jo’s coming on friday, what can I cook?', folk), /\bjo\b/i); assert.match(unnamed('Joking aside, what can I cook?', folk), /^Joking/); });
