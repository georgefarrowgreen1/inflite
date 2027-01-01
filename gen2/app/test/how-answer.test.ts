// An answer in words of their own to a page about how they are (../src/screens/ask/next/how-answer.ts): the model's only asked which of the page's two buttons it is, and it can only ever make things easier. And which part of them hurts, where another's better (how-lists.ts). Ada isn't real.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY0, NOBODY, R, Y, hears, life, makes, on, says, soon } from './how-life.ts'; import { PRESS_ONE } from '../src/screens/ask/next/how-you-are.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts'; import { byWords } from '../src/screens/ask/next/how-lists.ts'; import type { Asks, SmallAsk } from '../src/screens/ask/next/whole-types.ts';
const { H, asks, model, of, route, world } = R, { HOW } = await import('../src/screens/ask/next/on.ts'), { WHOLE } = await import('../src/screens/ask/next/whole.ts'), { ANSWERED, whichWay } = await import('../src/screens/ask/next/how-answer.ts'), { small } = await import('../src/screens/ask/next/small.ts');
beforeEach(async () => { HOW.on = true; WHOLE.on = true; await life(); }); const clock = { zone: 'Europe/London', now: Date.parse(`${DAY0}T08:30:00Z`), today: DAY0 }, read = ((name: string, a?: object) => route(name, a)) as never;
const YES = 'Yes, go easy', FINE = 'I’m fine';
/** What the model says it is, and everything it was asked. */
const meant = (way: unknown): { asks: Asks; all: SmallAsk[] } => { const all: SmallAsk[] = []; return { all, asks: async (o) => { all.push(o); return typeof way === 'function' ? await (way as () => Promise<never>)() : way === null ? null : { answer: way }; } }; };
/** The page that asks whether they're unwell. */
const asked = async (words = 'The thermometer says thirty nine', is: 'ill' | 'hurt' = 'ill'): Promise<Minded> => { world.reads = hears(words, is); model(makes()); const m = await asks(`Make me a hard hour. ${words}`); world.reads = NOBODY; assert.ok(m.how?.asks, JSON.stringify(m.reply)); assert.equal(m.reply!.next.length, 2); return m; };
/** It's taken as anything they say is, or they're asked once more, and never that they're well. */
const again = (a: Awaited<ReturnType<typeof Y.answered>>, p: Minded, said: string): void => { if (!a) return; assert.ok('patch' in a, said); assert.equal(a.patch.reply!.says, PRESS_ONE, said); assert.deepEqual(a.patch.reply!.next, p.reply!.next); };
const answer = (text: string, page: Minded, a?: Asks) => Y.answered({ text, page, read, clock, ...(a ? { asks: a } : {}) });

test('which of the two it is, and only for a few words that are no question', async () => {
  const w = meant(YES), o = { question: 'Are you unwell? That sounds like a temperature.', ways: [YES, FINE] as [string, string], asks: w.asks }; assert.equal(await whichWay({ ...o, said: 'A bit' }), YES); const s = w.all[0]!; assert.equal(s.instructions, ANSWERED); assert.equal(s.text, 'THEY WERE ASKED\nAre you unwell? That sounds like a temperature.\n\nTHEY SAY\n“A bit”'); assert.deepEqual(s.shape[0], { name: 'answer', is: 'choice', of: [YES, FINE, 'neither'], about: 'what they mean' });
  for (const said of ['What’s the weather?', 'one two three four five six seven eight nine', '', '  ']) assert.equal(await whichWay({ ...o, said }), null); assert.equal(w.all.length, 1); for (const x of ['neither', 'something else', null, async () => { throw new Error('no'); }]) assert.equal(await whichWay({ ...o, said: 'A bit', asks: meant(x).asks }), null);
});
test('yes, in their own words: it’s easy from here', async () => {
  for (const said of ['A bit', 'Kind of', 'A little under the weather']) { await life(); const p = await asked(), [yes] = p.reply!.next, w = meant(yes), a = await answer(said, p, w.asks); assert.ok(a, said); assert.equal(H.held.value!.is!.by, 'them'); assert.equal(H.held.value!.is!.is, 'ill'); }
});
test('the buttons themselves always work, with no model and nothing asked', async () => {
  for (const n of [0, 1]) { await life(); const p = await asked(), w = meant(null), a = await answer(p.reply!.next[n]!, p, w.asks); assert.ok(a, p.reply!.next[n]); assert.equal(w.all.length, 0); assert.equal(H.held.value?.is?.by === 'them', n === 0); await life(); assert.ok(await answer((await asked()).reply!.next[n]!, of(R.last().id))); }
});
test('lying: “I’m fine” that they didn’t say counts for nothing', async () => {
  for (const said of ['A bit', 'Not great', 'Sort of', 'Still shivery', 'My chest hurts']) { await life(); const p = await asked(), had = JSON.stringify(H.held.value?.is ?? null), a = await answer(said, p, meant(p.reply!.next[1]).asks); again(a, p, said); assert.equal(JSON.stringify(H.held.value?.is ?? null), had, said); }
});
test('lying: nor does it ever with something that stops everything', async () => { const p = await asked(), how = p.how!, worse = { ...p, how: { ...how, asks: { ...how.asks!, is: { ...how.asks!.is, worse: true as const } } } }; for (const said of ['No I haven’t', 'I feel absolutely fine now', 'A bit']) { const a = await answer(said, worse, meant(p.reply!.next[1]).asks); again(a, p, said); } });
test('slow, not there, or neither: it’s taken as anything else they say is', async () => {
  const slow = (o: SmallAsk) => small({ ...o, wait: 20, signal: new AbortController().signal, brain: { size: 'small', room: 4096, name: 'slow', run: () => new Promise(() => {}) } }); const p = await asked(); for (const a of [slow, undefined, meant('neither').asks, meant(null).asks]) assert.equal(await answer('Sort of', p, a), null);
});
test('no, in their own words: it goes on with what they wanted, and only where they say so themselves', async () => {
  for (const said of ['No I haven’t', 'No, not at all', 'Nope, all good']) { await life(); const p = await asked(), w = meant(p.reply!.next[1]), a = await answer(said, p, w.asks); assert.ok(a && 'well' in a && a.well, said); assert.equal(w.all.length, 1); assert.equal(H.held.value?.is?.is === 'ill' && H.held.value.is.by === 'them', false); }
  // (“Not really” may be either, so it’s never the model’s word alone: they’re asked to press the one that’s so, and what they wanted is still there to go on with)
  for (const said of ['Not really', 'Not any more', 'Fine now', 'blue']) { await life(); const p = await asked(); world.small['answer'] = () => ({ answer: p.reply!.next[1] }); const n = R.runs.length, m = await asks(said, { of: p.id }); assert.equal(R.runs.length, n, said); assert.equal(m.reply!.title, p.reply!.title); assert.equal(m.reply!.says, PRESS_ONE); assert.deepEqual(m.reply!.next, p.reply!.next); model(makes()); const on_ = await asks(FINE, { of: m.id }); assert.ok(R.runs.length > n, said); assert.ok(on_.change, said); assert.match(R.runs[n]!.text, /Make me a hard hour/); }
  for (const said of ['No, just tired']) { await life(); const p = await asked(); assert.equal(await answer(said, p, meant(p.reply!.next[1]).asks), null, said); } const p = await asked(); assert.ok(await answer('Not really', p, meant(p.reply!.next[0]).asks));
});
test('a question, or something to do, is never taken for an answer', async () => { const p = await asked(), w = meant(p.reply!.next[0]); for (const said of ['What’s the weather?', 'Move the dentist to three', 'Make me a hard hour', 'Tell Ben I’m late']) assert.equal(await answer(said, p, w.asks), null, said); assert.equal(w.all.length, 0); });
test('with either of them off, the model isn’t asked', async () => {
  const p = await asked(), w = meant(p.reply!.next[0]); WHOLE.on = false; assert.equal(await answer('Sort of', p, w.asks), null); WHOLE.on = true; HOW.on = false; assert.equal(await answer('Sort of', p, w.asks), null); assert.equal(w.all.length, 0); HOW.on = true;
});
test('from the line they type in: it’s asked once, and nothing else is thought about', async () => {
  const p = await asked(), n = R.runs.length; world.small['answer'] = () => ({ answer: p.reply!.next[0] }); await asks('A bit'); assert.equal(R.smalls.filter((x) => x.is === 'answer').length, 1); assert.equal(R.runs.length, n); assert.equal(H.held.value!.is!.by, 'them');
  // (and where it can't be told, it's thought about as anything they say is)
  await life(); await asked(); const k = R.runs.length; world.small['answer'] = () => ({ answer: 'neither' }); model(says('Right you are')); await asks('Sort of'); assert.ok(R.runs.length > k);
});

/* ---- which part of them it is ---- */
const PARTS: [string, string][] = [['My knee’s better but now my hip hurts', 'hip'], ['My knee’s ok now, it’s my back that hurts', 'back'], ['My hip hurts but my knee’s fine', 'hip'], ['My knee and hip hurt', 'knee'], ['It’s not my knee, it’s my ankle that’s sore', 'ankle'], ['My back is killing me, knee’s all right', 'back'], ['My ankle’s healed but I’ve hurt my wrist', 'wrist'], ['My knee still hurts and so does my hip', 'knee'], ['My hip hurts', 'hip']];
test('the part that hurts, and not the one that’s better', () => { for (const [said, part] of PARTS) assert.equal(byWords(said, DAY0).is?.part, part, said); for (const said of ['My knee’s no better and my hip hurts', 'My hip hurts, knee no better', 'I twisted my knee and now my hip hurts', 'My hip hurts more than my knee']) assert.deepEqual([byWords(said, DAY0).is?.part, byWords(said, DAY0).mended], ['knee', undefined], said); /* (two that hurt: what either of them stops is stopped) */ assert.deepEqual([...byWords('My wrist hurts and so does my knee', DAY0).is!.sports!].sort(), ['run', 'strength', 'swim']); WHOLE.on = false; assert.equal(byWords(PARTS[0]![0], DAY0).is?.part, 'knee', 'and with it off, as it was'); });
test('on the page’s own line, and what was kept of the knee has gone', async () => {
  world.reads = hears('hurts', 'hurt'); model(says('Rest it')); await asks('My knee hurts'); await soon(); assert.equal(H.held.value!.is!.part, 'knee'); model(says('Rest it')); const m = await asks('My knee’s better but now my hip hurts'); await soon(); assert.equal(H.held.value!.is!.part, 'hip'); const { line } = of(m.id).how!; assert.equal(line!.says, 'Hurt hip, since today'); assert.doesNotMatch(JSON.stringify(H.held.value), /"part":"knee"/);
});
test('two named, and which it is now is in the words that were copied out', async () => {
  const said = 'My knee was sore last week but it’s my shoulder now'; world.reads = (x) => x.includes('shoulder') ? { whose: 'me', is: 'hurt', when: 'now', words: 'it’s my shoulder now' } : { whose: 'nobody', is: 'well', when: 'now', words: '' }; model(says('Rest it')); const m = await asks(said); await soon(); assert.equal(of(m.id).how!.line!.says, 'Hurt shoulder, since today'); assert.ok(H.held.value!.is!.sports!.includes('swim'));
  // (and where all of it's copied, or nobody's read it, it's as the lists have it)
  await life(); world.reads = hears(said, 'hurt'); model(says('Rest it')); const n = await asks(said); await soon(); assert.equal(of(n.id).how!.line!.says, 'Hurt knee, since today');
});
void on;
