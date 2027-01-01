// How they are, weighed (app/src/screens/ask/next/how-you-are.ts): by the day it was said, by what Fitness has, and by their saying that they're better. Nobody in it is real.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY0, NOBODY, R, Y, clockAt, hears, life, on, soon } from './how-life.ts'; import type { Hearing } from '../src/screens/ask/next/how-you-are.ts'; import type { Brain } from '../src/screens/ask/mind/types.ts';
const { H, world } = R, { nowHere } = await import('../src/parts/now.ts'), { asOf, weighs } = await import('../src/screens/ask/next/how-read.ts'), { askHow, howSaid } = await import('../src/screens/ask/next/how-words.ts'), { readerOver } = await import('../src/screens/ask/mind/reading.ts'), { data } = (globalThis as unknown as { pretend: { data: object } }).pretend;
let ran = 0; const brain = (x: ((s: string) => unknown) | null): Brain | null => x && ({ size: 'large', room: 8192, name: 'x', run: async (o: { text: string }) => { ran++; const r = x(o.text.replace(/^“|”$/g, '')); return r ? { text: '', json: r } : null; } }) as unknown as Brain;
const say = async (asked: string, x: ((s: string) => unknown) | null = null, more: Partial<Hearing> = {}) => { const w = await Y.weighed({ asked, before: [], today: [], known: [], plain: false, trains: true, does: more.trains ?? true, brain: brain(x), read: readerOver(data as never, new AbortController().signal), clock: nowHere(), signal: new AbortController().signal, ...more }); await soon(1); return w!; };
beforeEach(async () => { await life(); ran = 0; });
const line = () => howSaid(H.held.value!.is, nowHere().today)?.says;

test('since is the day that they said it, over midnight and wherever they are', async () => {
  clockAt(DAY0, '23:50'); await say('I’ve got a cold', hears('got a cold')); assert.equal(H.held.value!.is!.since, DAY0); assert.equal(line(), 'Not well, since today'); clockAt(on(1), '00:10'); assert.equal(line(), 'Not well, since yesterday'); assert.equal((await say('Make me a hard hour', NOBODY)).how, 'surely');
  H.dropHow(); await say('I’ve got a cold', hears('got a cold'), { clock: { now: Date.now(), zone: 'Pacific/Auckland', today: on(2) } }); assert.equal(H.held.value!.is!.since, on(2));
});
test('three days on it’s a question; said to be so still, it begins again', async () => {
  await say('I’ve got a cold', hears('got a cold')); const is = H.held.value!.is!; assert.equal(weighs(is, on(2)).how, 'surely'); const w = weighs(is, on(3)); assert.equal(w.how, 'maybe'); assert.equal(w.asks, true); assert.equal(askHow(is, true), 'Still got a cold?'); assert.equal(weighs({ ...is, still: on(3) }, on(5)).how, 'surely'); assert.equal(weighs({ ...is, still: on(3) }, on(6)).how, 'maybe');
  clockAt(on(4)); const again = await say('I’ve still got a cold', hears('got a cold')); assert.equal(again.how, 'surely'); assert.equal(H.held.value!.is!.since, DAY0, 'it began when it did'); assert.equal(H.held.value!.is!.still, on(4));
});
test('worn out is a question by the next day, expecting never is, and what stops everything never fades by itself', async () => {
  await say('I’m shattered', hears('shattered', 'worn out')); const w = H.held.value!.is!; assert.equal(w.is, 'worn out'); assert.equal(weighs(w, DAY0).how, 'surely'); assert.equal(weighs(w, on(1)).how, 'maybe'); H.dropHow(); await say('I’m pregnant', hears('pregnant', 'expecting')); const e = H.held.value!.is!; assert.equal(e.is, 'expecting'); assert.equal(weighs(e, on(200)).how, 'surely'); assert.equal(line(), 'Expecting');
  H.dropHow(); await say('I’ve got a fever', hears('got a fever')); assert.equal(H.held.value!.is!.worse, true); assert.equal(weighs(H.held.value!.is, on(30)).how, 'surely');
});
test('what hurts, and what it stops, by Fitness’s own rules for the same thing', async () => {
  await say('My knee hurts', hears('knee hurts', 'hurt')); const k = H.held.value!.is!; assert.equal(k.part, 'knee'); assert.ok(k.sports?.includes('run') && !k.sports.includes('ride')); assert.equal(line(), 'Hurt knee, since today'); await say('Now my knee gives way when I walk', hears('knee gives way', 'hurt')); const b = H.held.value!.is!; assert.equal(b.worse, true); assert.equal(b.sports, undefined, 'it stops everything');
});
test('what Fitness has counts, for the sports it names, and goes as it’s changed there', async () => {
  const off = (more: object) => { world.fail['fitness.get'] = undefined; let had = false; world.fail['fitness.get'] = () => { if (had) return undefined; had = true; return R.route('fitness.get').then((f) => { const x = f as { today: object }; return { ...x, today: { ...x.today, off: more } }; }); }; };
  off({ id: 'b1', revision: 1, kind: 'ill', from: on(-2) }); const w = await say('Make me a hard hour', NOBODY); assert.equal(w.how, 'surely'); assert.equal(w.is!.by, 'fitness'); assert.equal(H.held.value?.is ?? null, null, 'it isn’t kept here'); assert.equal((await say('What’s on today?', null, { plain: true, trains: false })).how, 'no', 'a plain question has nothing to do with it');
  H.dropHow(); Y.fitnessAgain(); off({ id: 'b2', revision: 1, kind: 'hurt', name: 'Knee', from: on(-2), sports: ['run'], worse: true }); assert.equal((await say('Make me a hard ride', NOBODY)).how, 'no'); const run = await say('Make me a hard run', NOBODY); assert.equal(run.how, 'surely'); assert.equal(run.is!.part, 'knee'); Y.fitnessAgain(); assert.equal((await say('Make me a hard run', NOBODY)).how, 'no', 'and it’s over there');
});
test('better, each way that it’s said', async () => {
  const ill = async () => { H.dropHow(); await say('I’ve got a cold', hears('got a cold')); };
  await ill(); let w = await say('I’m all better', hears('all better', 'well')); assert.deepEqual([w.how, w.cleared], ['no', true]); assert.equal(H.held.value!.is, null); await ill(); w = await say('I’m better now, make me intervals', hears('better now', 'well')); assert.equal(w.how, 'no'); await ill(); w = await say('I’m 100% fine', null); assert.equal(w.cleared, true); await ill(); w = await say('I’m better now', null); assert.equal(w.how, 'maybe', 'which may only be a bit better'); assert.ok(H.held.value!.is); await ill(); w = await say('I’m all better', NOBODY); assert.equal(w.how, 'maybe'); assert.equal(w.asks, true); assert.ok(H.held.value!.is);
  await ill(); await say('I’m all better', hears('all better', 'well')); w = await say('Make me intervals', NOBODY, { today: [], before: [] }); assert.equal(w.how, 'no');
});
test('nothing they’d said before they said that they’re well counts, but for what they’ve had it remember', async () => {
  const m = { asked: 'I’ve got the flu', at: Date.now() - 5000 }; assert.equal(Y.stillCounts(m), true); await H.clearHow({ at: Date.now() }); assert.equal(Y.stillCounts(m), false); assert.equal(Y.stillCounts({ asked: 'I’ve got a fever', at: Date.now() + 5 }), true); const w = await say('Make me intervals', NOBODY, { known: ['I have a broken ankle'] }); assert.equal(w.how, 'surely'); assert.equal(w.is, null, 'and nothing’s said of what it is');
});
test('a past illness, a figure of speech, and somebody else', async () => {
  let w = await say('I had flu in March, make me a hard hour', hears('had flu in March', 'ill', { when: 'past' })); assert.equal(w.how, 'maybe'); assert.equal(w.asks, true); H.dropHow(); w = await say('I’m sick of hills, make me a hard hour', NOBODY); assert.equal(w.how, 'no'); w = await say('My lad’s got flu, make me a hard hour', () => ({ whose: 'other', is: 'ill', when: 'now', words: 'My lad’s got flu' })); assert.equal(w.how, 'no'); assert.equal(H.held.value?.is ?? null, null); w = await say('Should Ben ride with a cold?', () => ({ whose: 'other', is: 'ill', when: 'now', words: 'a cold' }), { plain: true }); assert.notEqual(w.how, 'surely'); assert.equal(howSaid(w.asks ? null : w.is, DAY0), undefined);
});
test('a question nobody answered goes by itself', async () => { await say('Make me intervals with this hammering in my head', hears('this hammering in my head')); const is = H.held.value!.is!; assert.equal(is.asks, true); assert.equal(asOf(is, on(2)), is); assert.equal(asOf(is, on(3)), null); });
test('it’s asked where it matters, and otherwise not at all', async () => {
  await say('What’s threshold?', NOBODY, { plain: true, trains: true }); assert.equal(ran, 0); await say('Got a cold, what about the hills?', hears('Got a cold'), { plain: true, trains: true }); assert.equal(ran, 1); H.dropHow(); await say('Make me a hard hour', NOBODY); assert.equal(ran, 2); const w = await say('I’ve got a cold, move the dentist', hears('got a cold'), { trains: false }); assert.equal(ran, 2, 'afterwards'); assert.equal(w.owed, true); await say('Move the dentist', NOBODY, { trains: false }); assert.equal(ran, 2);
});
test('whatever goes wrong, it’s what the lists say', async () => { assert.equal((await say('I’ve got a cold, make me intervals', () => { throw new Error('no'); })).how, 'surely'); assert.equal((await say('Make me intervals', null, { read: (() => { throw new Error('no'); }) as never })).how, 'surely', 'and what’s kept is kept'); });

test('many hurts, and a baby on the way: it’s the least of the others that goes, never that', async () => {
  const { withThis } = await import('../src/screens/ask/next/how-read.ts'), one = (is: 'ill' | 'hurt' | 'expecting', part?: string) => ({ is, since: DAY0, quote: 'x', by: 'both', ...(part ? { part } : {}), ...(is === 'hurt' ? { worse: true } : {}) }) as never; let all: readonly { is: string }[] = [];
  for (const x of [one('expecting'), ...['knee', 'back', 'hip', 'ankle', 'shoulder', 'neck', 'foot'].map((p) => one('hurt', p))]) { all = withThis(all as never, x); assert.ok(all.some((y) => y.is === 'expecting')); } assert.equal(all.length, 6);
});
