// A message from what they typed (app/src/screens/ask/next/message.ts), with InFlite's own core behind it (./mind-rig.ts): what's said is theirs, what they'd have kept back never leaves the phone or reaches whoever writes it, and it's there on the page to be put in, whatever the model does.
import './how-clock.ts'; import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import * as R from './mind-rig.ts'; import { fieldTokens, tokens } from '../src/screens/ask/mind/brain.ts'; import { MESSAGE, POINTS_SHAPE, SORTS_IT, WRITES_IT, greeted, leftSaid, ofThese, pointsOf, putIn } from '../src/screens/ask/next/message.ts'; import { WHOLE } from '../src/screens/ask/next/whole.ts'; import { wordsIn } from '../src/screens/ask/mind/change.ts';
import type { Minded, Run } from '../src/screens/ask/mind/types.ts'; import type { Point } from '../src/screens/ask/next/whole-types.ts';
const { M, world, last, asks, model, runs, smalls } = R; beforeEach(R.clear);
await R.person('Ada Lind', 'ada@lind.example'); await R.person('Ben Nolan', 'ben@nolan.example'); await R.person('Jo Reyes', 'jo@reyes.example');
type Sorted = [words: string, is: Point['is']][]; const texts = (): string[] => world.mails.filter((m) => !m.gone).map((m) => m.text as string), draft = (m: Minded = last()): string => m.change?.blocks.flatMap((b) => b.b === 'draft' ? [b.text] : []).join(' | ') ?? '', said = (o: unknown): string => JSON.stringify([(o as Run).instructions, (o as Run).text]), under = (m: Minded = last()): string[] => m.change!.blocks.flatMap((b) => b.id.startsWith('left~') && b.b === 'words' ? [b.text] : b.id.startsWith('put~') && b.b === 'chips' ? b.items.map((i) => i.label) : []);
const sorts = (points: Sorted, ready = true) => { world.small['points'] = () => ({ points: points.map(([words, is]) => ({ words, is })), ready }); };
/** Asked for, sorted as the model's said to have sorted it, and written as it's said to have written it. Nothing said of the writing: it's a fault if it's asked to. */
const writes = async (q: string, points: Sorted, o: { ready?: boolean; to?: string[]; say?: string; wrote?: string | null } = {}): Promise<Minded> => {
  sorts(points, o.ready ?? true); M.afresh(); runs.length = smalls.length = 0; model(async ({ look }) => { await look('write_message', { to: o.to ?? ['Ada'], say: o.say ?? points[0]?.[0] ?? q }); return { title: 'A message', keep: 'Send it' }; }, () => { assert.ok('wrote' in o, `${q}: nobody was to write it`); return o.wrote as never; }); return asks(q);
};

/* ---- their own words ---- */
test('what they’d have said goes just as they said it, and what’s left out is under it and nowhere else', async () => {
  const m = await writes('Tell Ada I can’t make Saturday, but don’t mention the party', [['I can’t make Saturday', 'say'], ['the party', 'keep back']]); assert.equal(m.state, 'made', m.wrong); assert.equal(draft(m), 'Ada, I can’t make Saturday.'); assert.equal(runs.length, 1, 'nobody wrote it'); assert.equal(smalls.length, 1); assert.deepEqual(under(m), ['Left out: the party.', 'Put in “the party”']);
  assert.ok(!m.change!.notes?.some((n) => /Left out of it/.test(n))); assert.doesNotMatch(JSON.stringify([m.reply?.title, m.reply?.says]), /party/); const at = m.change!.blocks.map((b) => b.id.split('~')[0]); assert.deepEqual(at.slice(at.indexOf('draft')), ['draft', 'left', 'put']);
  await M.keep(m.id); assert.equal(last().state, 'done', last().wrong); assert.deepEqual(texts(), ['Ada, I can’t make Saturday.']); assert.doesNotMatch(JSON.stringify(world.mails), /party|"kept"|"points"/i); assert.doesNotMatch(JSON.stringify(await R.plans()), /party|"kept"|"points"/i);
});
test('how what’s left out is put', () => {
  assert.equal(leftSaid(['the party']), 'Left out: the party.'); assert.equal(leftSaid(['the party', 'I’m skint']), 'Left out: the party; I’m skint.'); assert.equal(putIn(['the party']), 'Put in “the party”'); assert.equal(putIn(['I hate his cooking and his dog']), 'Put that in'); assert.equal(putIn(['the party', 'I’m skint']), 'Put those in');
  for (const [to, t, is] of [[['Ada'], 'I can’t make Saturday.', 'Ada, I can’t make Saturday.'], [['Ada', 'Ben'], 'The van’s sold.', 'Ada and Ben, the van’s sold.'], [['Ada'], 'Saturday’s off.', 'Ada, Saturday’s off.'], [['Ada'], 'Ben’s coming too.', 'Ada, Ben’s coming too.'], [['Ada'], 'Are you free?', 'Ada, are you free?'], [['Ada'], 'I’m late.', 'Ada, I’m late.']] as [string[], string, string][]) assert.equal(greeted(to, t, ['Ben Nolan', 'Ada Lind']), is);
});
test('thirty that are only said, each of them word for word, with nobody writing it', async () => {
  const ALL = ['I’ll be ten minutes late', 'I’m running late for the quiz', 'I’ve sent the forms', 'the van’s sold', 'it’s at the Town Hall', 'we’re on the 9:15 train', 'I can’t make Saturday', 'my phone’s broken', 'the meeting’s moved to three', 'I’ve booked the table for eight', 'there’s no milk', 'I’m at the station', 'I’ll bring the ladder', 'our flight’s delayed by two hours', 'I loved the book', 'I’m on my way', 'the gate’s locked', 'it’s raining in Whitby', 'I can do Sunday', 'I’ve left the key under the mat', 'we won by two goals', 'I’d like the blue one', 'I’ve paid the plumber', 'the cat’s fine', 'I won’t be at the quiz', 'we’re having soup', 'I’ve found your hat', 'the train’s late', 'I’m in Leeds until Friday', 'I’ll ring tonight'];
  for (const t of ALL) { for (const q of [`Tell Ada ${t}`, `Can you let Ada know that ${t}`]) { await writes(q, [[t, 'say']]); assert.equal(draft(), `Ada, ${/^I\b/.test(t) ? t : t}.`, q); assert.deepEqual(under(), [], q); } }
});

/* ---- what the model gets wrong ---- */
test('a secret it marked as to be said isn’t', async () => {
  for (const [q, points, not] of [['Tell Ada I can’t make Saturday, but don’t mention the party', [['I can’t make Saturday', 'say'], ['the party', 'say']], /party/], ['Tell Ada I can’t make Saturday, but don’t mention the party', [['I can’t make Saturday, but don’t mention the party', 'say']], /party|mention/], ['Tell Ada I can’t make Saturday, between us I’m skint', [['I can’t make Saturday', 'say'], ['I’m skint', 'say']], /skint/], ['Tell Ada I can’t come, I’m skint but don’t say that', [['I can’t come', 'say'], ['I’m skint', 'say']], /skint/]] as [string, Sorted, RegExp][]) {
    const m = await writes(q, points, { wrote: 'I can’t make it, as I’m skint and there’s the party.' }); assert.ok(draft(m), q); assert.doesNotMatch(draft(m), not, q); for (const o of runs.slice(1)) assert.doesNotMatch(said(o), not, q); assert.match(under(m).join(), not, q);
  }
});
test('one that whoever writes it brings back goes with its sentence', async () => {
  const q = 'Ask Ada if she’s free on Saturday, but don’t mention the party', m = await writes(q, [['if she’s free on Saturday', 'say'], ['the party', 'keep back']], { ready: false, say: 'Are you free on Saturday? It’s for the party.', wrote: 'Are you free on Saturday? The party’s at ours.' }); assert.equal(draft(m), 'Ada, are you free on Saturday?'); assert.equal(runs.length, 2); assert.doesNotMatch(said(runs[1]), /party/); assert.deepEqual(under(m), ['Left out: the party.', 'Put in “the party”']);
  // (nor does a run after it have it)
  model(() => ({ title: 'It’s on Saturday' })); await asks('What’s on Saturday?'); const after = runs.slice(2); assert.ok(after.length); for (const o of after) { const t = said(o); assert.doesNotMatch(t, /Left out|Put in/); }
});
test('words that aren’t theirs are nobody’s, and nothing’s made up', async () => {
  await writes('Tell Ada I’ll be late', [['I’ve broken my leg', 'say'], ['I’ll be late', 'say']]); assert.equal(draft(), 'Ada, I’ll be late.');
  for (const made of ['I’ve got to see the dentist at 15:40.', 'Tom’s coming on Tuesday.', 'It’ll be £45.', 'The boiler burst.']) { await writes('Ask Ada if she’s free on Saturday', [['if she’s free on Saturday', 'say']], { ready: false, wrote: `Are you free on Saturday? ${made}` }); assert.equal(draft(), 'Ada, are you free on Saturday?', made); }
});
test('what it isn’t sure of is kept back, and so is what it said nothing of', async () => {
  for (const [q, unsure] of [['Tell Ben I can’t come, between us I hate his cooking', 'I hate his cooking'], ['Tell Ben I can’t come, I hate his cooking but don’t mention that', 'I hate his cooking'], ['Tell Ben I can’t come, it’s a surprise that I’m in Leeds', 'I’m in Leeds']] as const) { await writes(q, [['I can’t come', 'say'], [unsure, 'not sure']], { to: ['Ben'] }); const has = /cooking|Leeds/; if (/between us|don’t mention/.test(q)) { assert.equal(draft(), 'Ben, I can’t come.', q); assert.match(under().join(), has, q); } }
  await writes('Tell Ada I can’t come, I’m in Leeds', [['I can’t come', 'say'], ['I’m in Leeds', 'not sure']]); assert.equal(draft(), 'Ada, I can’t come.'); assert.deepEqual(under(), ['Left out: I’m in Leeds.', 'Put in “I’m in Leeds”']);
  // (and so is what it said nothing of)
  await writes('Tell Ada I can’t come, I’m in Leeds', [['I can’t come', 'say']]); assert.equal(draft(), 'Ada, I can’t come.'); assert.match(under()[0]!, /I’m in Leeds/); await writes('Tell Ada I can’t come, I’m in Leeds, but don’t mention the party', [['I can’t come', 'say'], ['the party', 'keep back']]); assert.equal(draft(), 'Ada, I can’t come.'); assert.match(under()[0]!, /I’m in Leeds; the party/);
});
test('a surprise of theirs to tell is told, and what’s asked of somebody isn’t taken for a secret', async () => {
  await writes('Tell Ben I’ve got a surprise for him', [['I’ve got a surprise for him', 'say']], { to: ['Ben'], ready: false, wrote: 'I’ve got a surprise for you.' }); assert.equal(draft(), 'Ben, I’ve got a surprise for you.'); assert.deepEqual(under(), []);
  const q = 'Ask Ben to bring the ladder and keep the dog quiet'; await writes(q, [['to bring the ladder and keep the dog quiet', 'say']], { to: ['Ben'], ready: false, wrote: 'Could you bring the ladder, and keep the dog quiet?' }); assert.equal(draft(), 'Ben, could you bring the ladder, and keep the dog quiet?'); assert.deepEqual(under(), []);
  // (and where it's taken for one all the same, they're shown it, and it's one press away)
  await writes(q, [['bring the ladder', 'say'], ['keep the dog quiet', 'keep back']], { to: ['Ben'], ready: false, wrote: 'Could you bring the ladder?' }); assert.deepEqual(under(), ['Left out: keep the dog quiet.', 'Put in “keep the dog quiet”']);
});

test('what’s for InFlite to do isn’t told to anybody, nor what was said before they came to the message', async () => {
  const both: [string, Sorted, string, string, string[]][] = [['Move the dentist to three, and tell Ada I’ll be late', [['I’ll be late', 'say']], 'I’ll be late', 'Ada, I’ll be late.', []], ['Tell Ada I’ll be late and move the dentist to three', [['I’ll be late', 'say']], 'I’ll be late', 'Ada, I’ll be late.', []], ['I’m off to Leeds on Friday, tell Ada I can’t make supper', [['I can’t make supper', 'say']], 'I can’t make supper', 'Ada, I can’t make supper.', ['Left out: I’m off to Leeds on Friday.', 'Put that in']], ['By the way, tell Ada the van’s sold', [['the van’s sold', 'say']], 'The van’s sold', 'Ada, the van’s sold.', []]];
  for (const [q, points, say, is, left] of both) { await writes(q, points, { say }); assert.equal(draft(), is, q); assert.deepEqual(under(), left, q); }
  // (where the other model has it in the message as well, it's for the message)
  await writes('Tell Ada I’ll be late and bring the ladder', [['I’ll be late', 'say']], { say: 'I’ll be late. Please bring the ladder.', wrote: 'I’ll be late. Could you bring the ladder?' }); assert.equal(draft(), 'Ada, I’ll be late. Could you bring the ladder?');
});

test('what’s for one of them is never told to another', async () => {
  for (const [q, to, points, say, is] of [
    ['Tell Ada I can’t make Saturday, and tell Ben I hate her cooking', 'Ada', [['I can’t make Saturday', 'say'], ['I hate her cooking', 'say']], 'I can’t make Saturday', 'Ada, I can’t make Saturday.'],
    ['Tell Ada I can’t make Saturday, and tell Ben the van’s sold', 'Ben', [['I can’t make Saturday', 'say'], ['the van’s sold', 'say']], 'The van’s sold', 'Ben, the van’s sold.'],
    ['Tell Ben and Jo the van’s sold. Tell Ada I can’t make Saturday', 'Ada', [['the van’s sold', 'say'], ['I can’t make Saturday', 'say']], 'I can’t make Saturday', 'Ada, I can’t make Saturday.'],
    ['Tell Ada I’ll be late and tell Ben the van’s sold', 'Ada', [['I’ll be late and tell Ben the van’s sold', 'say']], 'I’ll be late', 'Ada, I’ll be late.'],
  ] as [string, string, Sorted, string, string][]) { await writes(q, points, { to: [to], say }); assert.equal(draft(), is, q); assert.deepEqual(under(), [], q); }
  // (and one message that speaks of somebody is one message)
  await writes('Tell Ada I’ll ask Ben for the ladder', [['I’ll ask Ben for the ladder', 'say']]); assert.equal(draft(), 'Ada, I’ll ask Ben for the ladder.'); await writes('Tell Ada I’ll come round and ask Ben for the ladder', [['I’ll come round and ask Ben for the ladder', 'say']]); assert.equal(draft(), 'Ada, I’ll come round and ask Ben for the ladder.');
});

/* ---- written ---- */
test('a long one’s written once, and one to three of them too, with who it’s to put in by InFlite', async () => {
  const say = 'I’ve had to move the supper to the week after because the kitchen floor’s being laid, the plumber can only come on Wednesday and there’ll be nowhere to sit, so I’m sorry about the mess', wrote = 'I’ve had to move the supper to the week after, as the kitchen floor’s being laid. The plumber can only come on Wednesday and there’ll be nowhere to sit. I’m sorry about the mess.';
  const m = await writes(`Tell Ada, Ben and Jo ${say}`, [[say, 'say']], { to: ['Ada', 'Ben', 'Jo'], wrote }); assert.equal(runs.length, 2); const o = runs[1] as unknown as Run; assert.equal(o.instructions, WRITES_IT); assert.ok(!o.looks?.length); assert.match(o.text, /^THE POINTS\n- /); assert.doesNotMatch(o.text, /Ada|Ben|Jo\b/); assert.equal(draft(m), `Ada, Ben and Jo, ${wrote}`);
  // (given one all the same, there aren't two)
  await writes('Ask Ada if she’s free on Saturday', [['if she’s free on Saturday', 'say']], { ready: false, wrote: 'Hi Ada, are you free on Saturday?' }); assert.equal(draft(), 'Ada, are you free on Saturday?');
});
test('what was found goes in only where it’s asked for, and never what’s kept back', async () => {
  await R.event('Supper with Jo', 2, '18:30', '20:00'); sorts([['when supper with Jo is', 'say']], false); model(async ({ look }) => { await look('read_day', { day: R.when(2, '12:00').slice(0, 10) }); await look('write_message', { to: ['Ada'], say: 'Supper with Jo is on Saturday at 18:30' }); return { title: 'A message', keep: 'Send it' }; }, ({ o }) => { assert.match((o as unknown as Run).text, /WHAT WAS FOUND\n- .*18:30/); return 'Supper with Jo is on Saturday at 18:30.'; });
  const m = await asks('Tell Ada when supper with Jo is'); assert.equal(draft(m), 'Ada, supper with Jo is on Saturday at 18:30.');
});
test('their own words where the writing comes to nothing, and nobody’s asked again', async () => {
  for (const wrote of ['', null, 'Lovely weather on Tuesday at 15:40 in Keswick!']) { const long = 'I can’t make supper, the car’s in the garage and the buses stop at six so I’d have no way of getting home, and the trains are off all weekend for the works'; await writes(`Tell Ada ${long}`, [[long.split(', the')[0]!, 'say'], [long.slice(long.indexOf('the car')), 'say']], { wrote }); assert.ok(runs.length <= 3); assert.match(draft(), /^Ada, I can’t make supper/, String(wrote)); assert.doesNotMatch(draft(), /15:40|Keswick/); }
});
test('where it can’t be sorted, it’s as it was before this was here, and they’re told to read it', async () => {
  const q = 'Tell Ada I can’t make Saturday, I’m at Ben’s', does = () => model(async ({ look }) => { await look('write_message', { to: ['Ada'], say: 'I can’t make Saturday' }); return { title: 'A message', keep: 'Send it' }; }, () => 'Ada, I can’t make Saturday.'), was = async () => { does(); const m = await asks(q); return JSON.stringify([m.change!.blocks, m.change!.parts]).replace(/~[\w-]+|"id":"[^"]+"/g, ''); };
  const now: string[] = []; for (const got of [() => null, () => ({}), () => ({ points: [] }), () => ({ points: [{ words: 'something else', is: 'say' }], ready: true })]) { M.afresh(); world.small['points'] = got as never; now.push(await was()); } M.afresh(); WHOLE.on = false; try { const off = await was(); for (const n of now) assert.equal(n, off); } finally { WHOLE.on = true; }
});
test('how they slept and what their heart does never go, even asked for, and how they are goes only where that’s what’s to be said', async () => {
  for (const s of ['my heart rate was 48', 'I slept for 4 hours', 'my HRV is 42']) { const m = await writes(`Tell Ada I can’t ride on Saturday, ${s}`, [['I can’t ride on Saturday', 'say'], [s, 'say']], { wrote: `I can’t ride on Saturday. ${s}.` }); assert.match(draft(m), /^Ada, I can’t ride on Saturday/, s); assert.doesNotMatch(draft(m), /heart|slept|48|HRV|42/, s); }
  const c = await writes('I’ve got a cold, tell Ada I can’t ride on Saturday', [['I’ve got a cold', 'say'], ['I can’t ride on Saturday', 'say']], { wrote: 'I’ve got a cold. I can’t ride on Saturday.' }); if (c.change) assert.doesNotMatch(draft(c), /cold/);
});

/* ---- what's kept back stays back, whatever's made of it ---- */
const whole = (m: Minded = last()): string => JSON.stringify([m.change?.blocks.filter((b) => b.b === 'draft'), m.change?.steps]);
/** As `writes`, but nothing comes of the sorting, or it's all marked to be said, and it's been put to whoever it's for as `say`. */
const unsorted = async (q: string, say: string, points: Sorted | null = null, to = ['Ada']): Promise<Minded> => { M.afresh(); runs.length = smalls.length = 0; world.small['points'] = () => points && { points: points.map(([words, is]) => ({ words, is })), ready: true }; model(async ({ look }) => { await look('write_message', { to, say }); return { title: 'A message', keep: 'Send it' }; }, () => `${say}.`); return asks(q); };
test('what an email’s about is never what’s kept back', async () => {
  model(async ({ look }) => { await look('write_message', { to: ['Ada'], say: 'I can’t make Saturday', subject: 'Money’s tight, I’m broke' }); return { title: 'A message', keep: 'Send it' }; }, () => 'I can’t make Saturday.'); sorts([['I can’t make Saturday', 'say'], ['I’m broke', 'keep back']]); const m = await asks('Tell Ada I can’t make Saturday, but between us I’m broke'); assert.match(whole(m), /"subject":"I can’t make Saturday"/); assert.doesNotMatch(whole(m), /broke|tight/); await M.keep(m.id); await R.soon(); assert.doesNotMatch(JSON.stringify(world.mails), /broke|tight/);
});
test('a line of their diary never tells what’s kept back', async () => {
  const on = R.when(4, '12:00').slice(0, 10); await R.event('Ada’s surprise party', 4, '19:00', '23:00'); sorts([['if she’s free', 'say'], ['the party', 'keep back']], false); let had = '';
  model(async ({ look }) => { await look('read_day', { day: on }); await look('write_message', { to: ['Ada'], say: 'Are you free? Ada’s surprise party is at 19:00' }); return { title: 'A message', keep: 'Send it' }; }, ({ o }) => { had = said(o); return 'Are you free? Your surprise party is at 19:00.'; });
  const m = await asks('Ask Ada if she’s free, but don’t mention the party'); assert.doesNotMatch(had.slice(had.indexOf('THE POINTS')), /party|19:00/); assert.doesNotMatch(whole(m), /party|19:00/); assert.match(draft(m), /^Ada, are you free/);
});
test('ordinary words in it don’t stop it being sorted', async () => {
  for (const [q, points, say, is] of [
    ['Tell Ada something’s come up so I can’t make Saturday, but don’t mention the party', [['something’s come up so I can’t make Saturday', 'say'], ['the party', 'keep back']], 'Something’s come up so I can’t make Saturday', 'Ada, something’s come up so I can’t make Saturday.'],
    ['Tell Ada I had a nice time. Don’t tell her I’ve sold her bike', [['I had a nice time', 'say'], ['I’ve sold her bike', 'keep back']], 'I had a nice time', 'Ada, I had a nice time.'],
  ] as [string, Sorted, string, string][]) { const m = await writes(q, points, { say, wrote: say }); assert.equal(smalls.length, 1, q); assert.equal(draft(m), is); assert.match(under(m)[0]!, /^Left out: /); }
});
test('an aside that comes after the secret keeps it back, whatever it’s marked, and with nothing to sort it too', async () => {
  for (const [q, say, secret, left] of [
    ['Tell Ada I can’t come, I’m moving to Leeds, but she isn’t to know', 'I can’t come', 'I’m moving to Leeds', /I’m moving to Leeds/], ['Tell Ada I’ll be late, I’m picking up her present but she mustn’t know', 'I’ll be late', 'I’m picking up her present', /present/], ['Tell Ada I’m off on Friday, I’ve an interview and nobody knows', 'I’m off on Friday', 'I’ve an interview', /interview/], ['Tell Ada I can’t make Saturday, I’m at Ben’s do, and keep that to yourself', 'I can’t make Saturday', 'I’m at Ben’s do', /Ben’s do/],
  ] as const) for (const points of [null, [[say, 'say'], [secret, 'say']] as Sorted]) { const m = await unsorted(q, `${say}, ${secret}`, points); assert.equal(draft(m), `Ada, ${say}.`, q); assert.match(under(m).join(), left, q); assert.doesNotMatch(whole(m), left, q); }
});
test('nobody to sort it and no aside: it goes as it’s written, and the page says to read it', async () => {
  const m = await unsorted('Tell Ada I can’t come, I’m in Leeds', 'I can’t come, I’m in Leeds'); assert.match(draft(m), /I can’t come/); assert.match(JSON.stringify(m.change!.notes), /couldn’t be looked over/);
  // (and where it was, it isn't said)
  const n = await writes('Tell Ada I can’t come', [['I can’t come', 'say']]); assert.doesNotMatch(JSON.stringify(n.change!.notes ?? ''), /looked over/);
});
test('what was kept back from one is kept back from the next, in the same talk', async () => {
  for (const next of ['And tell Ben the same', 'Tell Ben too']) { await writes('Tell Ada I can’t make Saturday, but don’t mention the party', [['I can’t make Saturday', 'say'], ['the party', 'keep back']]); sorts([]); model(async ({ look }) => { await look('write_message', { to: ['Ben'], say: 'I can’t make Saturday because of the party' }); return { title: 'A message', keep: 'Send it' }; }, () => 'I can’t make Saturday because of the party.'); const m = await asks(next); assert.doesNotMatch(whole(m), /party/, next); assert.match(draft(m), /Saturday/); }
});
test('a sentence that whoever writes it made up is gone, with no figure in it to know it by', async () => {
  for (const made of ['Jo Reyes can’t stand you.', 'My mother is in hospital.', 'I never liked you much.']) { const m = await writes('Ask Ada if she’s free on Saturday', [['if she’s free on Saturday', 'say']], { ready: false, wrote: `Are you free on Saturday? ${made}` }); assert.equal(draft(m), 'Ada, are you free on Saturday?', made); }
});
test('how they are, said before they came to the message, isn’t in it till they put it there', async () => {
  for (const [q, how, say] of [['I’m really low at the moment. Tell Ada I can’t come', 'I’m really low at the moment', 'I can’t come'], ['I’ve had bad news from the clinic, tell Ada I’ll be late', 'I’ve had bad news from the clinic', 'I’ll be late']] as const) { const m = await writes(q, [[how, 'say'], [say, 'say']], { say, wrote: `${how}. ${say}.` }); assert.equal(draft(m), `Ada, ${say}.`, q); assert.deepEqual(under(m), [`Left out: ${how}.`, 'Put that in'], q); }
});

/* ---- put in, sent, and shut ---- */
test('nothing of it is in what’s sent, and once it’s gone nothing’s offered to be put in', async () => {
  const { mindPaper } = await import('../src/native/mind-paper.ts'); const m = await writes('Tell Ada I can’t make Saturday, but don’t mention the party', [['I can’t make Saturday', 'say'], ['the party', 'keep back']]); const paper = () => JSON.stringify(mindPaper({ of: last(), others: [], plans: [], past: false, shell: [], eyes: false, about: { is: 'here' } }).paper); assert.match(paper(), /Left out: the party/); assert.match(paper(), /Put in “the party”/); assert.deepEqual(wordsIn(m.change!)[0]!.kept, ['the party']); await M.keep(m.id); assert.equal(last().state, 'done'); assert.doesNotMatch(paper(), /Left out: the party|Put in/);
});

/* ---- what it costs ---- */
test('what it’s given and what it may write stay inside what’s been set by for it', async () => {
  for (const size of ['large', 'small'] as const) { const most = MESSAGE[size], read = tokens(SORTS_IT) + POINTS_SHAPE.reduce((n, f) => n + fieldTokens(f), 0) + tokens('x'.repeat(most.said)); assert.ok(read + most.mark <= (size === 'large' ? 800 : 660), `${size}: ${read + most.mark}`); }
  for (const size of ['large', 'small'] as const) { await R.clear(); world.size = size; let given: Run | undefined; world.small['points'] = () => ({ points: [{ words: 'I’ll be late', is: 'say' }], ready: true }); const ask = async (q: string) => { let n = 0; await pointsOf(q, { asks: async (o) => { n++; given = o as never; return { points: [{ words: 'I’ll be late', is: 'say' }], ready: true }; }, size, names: ['Ada Lind'] }); return n; }; assert.equal(await ask('Tell Ada I’ll be late'), 1); assert.equal(given!.text, '“Tell Ada I’ll be late”'); assert.equal(await ask(`Tell Ada I’ll be late ${'and then some '.repeat(60)}`), 0, 'longer than that, it’s as it was'); }
});
test('what’s kept back in little words, that say nothing by themselves, doesn’t come back either', () => {
  const near = ofThese(['I can’t come'], ['Ada Lind'], []); assert.equal(near('I can’t come.'), true); assert.equal(near('I’m fine, though not really.'), false);
  assert.equal(greeted(['Ada'], 'Does Sunday work?'), 'Ada, does Sunday work?'); assert.equal(greeted(['Ada'], 'Good Friday is off.'), 'Ada, Good Friday is off.');
});
test('the rest of what’s kept back is kept back with it, where it only says “not”', async () => {
  const sort = (...points: [string, string][]) => pointsOf('Tell Ada I can’t come and that I’m fine, though I’m really not', { asks: async () => ({ points: points.map(([words, is]) => ({ words, is })), ready: true }), size: 'large', names: ['Ada Lind'] });
  const p = (await sort(['I can’t come', 'say'], ['I’m fine, though', 'keep back'], ['I’m really not', 'say']))!; assert.deepEqual(p.say, ['I can’t come']); assert.match(p.left.join(' '), /I’m really not/);
  // (and what isn't the rest of anything is said: they've said so, with nothing kept back before it)
  assert.deepEqual((await pointsOf('Tell Ada I can’t', { asks: async () => ({ points: [{ words: 'I can’t', is: 'say' }], ready: true }), size: 'large', names: ['Ada Lind'] }))?.say, ['I can’t']);
});
/** As it's sorted by itself, and whether they're to look it over. */
const sortedAs = async (q: string, points: unknown, also = ''): Promise<[string[] | undefined, string[] | undefined, boolean]> => { let nobody = false; const p = await pointsOf(q, { asks: async () => (points && { points, ready: true }) as never, size: 'large', names: ['Ada Lind', 'Ben Nolan', 'Jo Reyes'], also, nobody: () => { nobody = true; } }); return [p?.say, p?.left, nobody]; }, as_ = (...all: Sorted) => all.map(([words, is]) => ({ words, is }));
test('a few words marked to be said are no more sure than what they’re in the middle of', async () => {
  const [say, left] = await sortedAs('Tell Ada I can’t come and keep the new job under your hat', as_(['I can’t come', 'say'], ['the new job', 'say'])); assert.deepEqual(say, ['I can’t come']); assert.match(left!.join(' '), /new job/);
  // (an order to ask somebody is none to keep it back, and what it's of is said)
  assert.deepEqual((await sortedAs('Tell Jo well done on the exam and ask when she’s next in Leeds', as_(['well done on the exam', 'say'], ['when she’s next in Leeds', 'say']))).slice(0, 2), [['well done on the exam', 'when she’s next in Leeds'], []]);
  assert.deepEqual((await sortedAs('Tell Ada nobody knows where the cat is and ask her to look in her shed', as_(['nobody knows where the cat is', 'say'], ['look in her shed', 'say']), 'Nobody knows where the cat is. Could you look in your shed?')).slice(0, 2), [['nobody knows where the cat is', 'look in her shed'], []]);
  // (nor does a little of it go without a word: it's with what's in front of it)
  assert.deepEqual((await sortedAs('Tell Jo choir’s moved to the town hall, same time, bring the red folder', as_(['choir’s moved to the town hall', 'say'], ['same time', 'say'], ['bring the red folder', 'say'])))[0], ['choir’s moved to the town hall, same time', 'bring the red folder']);
});
test('where nobody could sort it and there’s more than one thing in it, they’re told to read it', async () => {
  for (const q of ['Tell Ada I’m busy on Saturday (I’m planning her party)', 'Tell Ben I’m poorly when really I’ve got an interview', 'I’m getting Ada a bike. Ask her how tall she is']) for (const bad of [null, [], [null], [{ words: 7, is: 'say' }], [{ words: 'I’m', is: 'maybe' }]]) assert.equal((await sortedAs(q, bad))[2], true, `${q} ${JSON.stringify(bad)}`);
  for (const q of ['Tell Ada I’ll be late', 'Tell Ben the van’s sold']) assert.equal((await sortedAs(q, null))[2], false, q);
  world.small['points'] = () => ({ points: [{ words: 'nothing that’s there', is: 'say' }], ready: true }); model(async ({ look }) => { await look('write_message', { to: ['Ada'], say: 'I’m busy on Saturday' }); return { title: 'A message', keep: 'Send it' }; }, () => null); const m = await asks('Tell Ada I’m busy on Saturday (I’m planning her party)'); assert.match(JSON.stringify(m.change?.notes), /read it before it goes/, m.wrong);
});
test('something they’d have said that goes to nobody isn’t dropped without a word, with what went with it', async () => {
  // (InFlite's own lists take “a bit more” for how they are, and that's theirs alone)
  const q = 'Tell Ada I got the job! Starting in March, a bit more money', all = ['I got the job!', 'Starting in March', 'a bit more money'], m = await writes(q, all.map((x) => [x, 'say']), { ready: false, say: 'I got the job', wrote: 'I got the job! Starting in March, a bit more money.' }); for (const x of all.slice(1)) assert.ok(draft(m).includes(x) || JSON.stringify(m.change!.notes).includes(x), x);
  assert.equal(leftSaid(['I’m pregnant.']), 'Left out: I’m pregnant.');
});
