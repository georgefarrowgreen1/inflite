// One conversation, kept warm: a question that follows on is put at the end of the one before, where the app still has that and every bit of it is still so, and anything else is begun
// afresh, with what was said told again. Whichever it is, what's said is held against what was found. Nobody in it is real.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { M, asks, clear, event, last, model, runs, wipe, world, type Turn } from './mind-rig.ts';
import { brainOver, tokens } from '../src/screens/ask/mind/brain.ts'; import { LASTS, SPARE, canGoOn, type Talk } from '../src/screens/ask/mind/going-on.ts'; import { choose, everyLook, likely, sameAgain } from '../src/screens/ask/mind/looks.ts'; import { nothingHeld } from '../src/screens/ask/mind/reply.ts'; import { readied, think } from '../src/screens/ask/mind/thinking.ts'; import { world as life } from '../src/screens/ask/trial/world.ts'; import type { Run } from '../src/screens/ask/mind/types.ts';
import { byModel } from './facts-by.ts';

const names = (o: Turn['o']) => (o.looks ?? []).map((l) => l.name), day = (d: string, title: string, says?: string) => async ({ look }: Turn) => { await look('read_day', { day: d }); return { title, ...(says ? { says } : {}) }; }, says = (title: string) => () => ({ title });
beforeEach(async () => { await clear(); wipe(); world.holds = true; await event('Choir', 1, '18:15', '20:40'); await event('Bakery class', 2, '10:20', '12:05'); });
/** The first of a conversation, and what's asked next. */
const then = async (q: string, ...does: Parameters<typeof model>) => { model(day('tomorrow', 'Choir at 18:15'), ...does); await asks('What’s on tomorrow?'); assert.equal(last().reply?.title, 'Choir at 18:15'); return await asks(q); };

test('what follows on goes on from what’s been read already, saying only what’s new', byModel(async () => {
  const m = await then('When does it finish?', says('It’s over at 20:40')); assert.equal(m.reply!.title, 'It’s over at 20:40', 'it was found the time before, and was never said'); assert.equal(runs.length, 2);
  const [a, b] = runs as [Turn['o'], Turn['o']]; assert.ok(a.talk!.id && !a.talk!.more); assert.equal(b.talk!.id, a.talk!.id); assert.deepEqual(names(b), names(a), 'the same look-ups, or it would all be read again');
  assert.match(b.talk!.more!, /THEY SAY\nWhen does it finish\?$/); assert.doesNotMatch(b.talk!.more!, /BEFORE|Choir/); assert.match(b.text, /BEFORE[\s\S]*Choir/, 'and all of it, for an app that hasn’t got it any more');
  model(day('+2', 'Bakery class at 10:20')); await asks('And on the day after?'); assert.equal(runs[2]!.talk!.id, a.talk!.id);
}));
test('it’s held against what was found all the same, and what’s put right is never gone on from', byModel(async () => {
  const m = await then('When does it finish?', says('It’s over at 21:55'), (t) => { assert.equal(t.o.talk, undefined); assert.match(t.o.text, /18:15/); assert.ok(names(t.o).includes('read_day')); return { title: 'It’s over at 20:40' }; }); assert.equal(m.reply!.title, 'It’s over at 20:40');
  model(says('Choir')); await asks('What is it again?'); assert.ok(!runs[3]!.talk!.more && runs[3]!.talk!.id !== runs[0]!.talk!.id);
}));
test('it’s begun afresh when anything it was told may not be so any more', byModel(async () => {
  const fresh = async (why: string, does: () => unknown, q = 'When does it finish?') => { wipe(); world.holds = true; model(day('tomorrow', 'Choir at 18:15'), says('It’s over at 20:40')); await asks('What’s on tomorrow?'); await does(); await asks(q); assert.equal(runs[1]!.talk?.more, undefined, why); assert.notEqual(runs[1]!.talk?.id, runs[0]!.talk!.id, why); };
  await fresh('something of theirs has changed', () => { world.stirred.value++; }); await fresh('they’ve begun again', () => M.afresh()); await fresh('it’s something to write', () => {}, 'Write me a poem about it');
  const { now } = Date; try { await fresh('it was a while ago', () => { const at = now() + LASTS + 1000; Date.now = () => at; }); } finally { Date.now = now; }
  await fresh('they aren’t well', () => {}, 'I’ve got a horrible cold, should I still go?'); await fresh('it needs what it hasn’t been given', () => {}, 'Make me an hour on the turbo');
}));
test('nothing that waits to be kept, or that was kept, is gone on from', byModel(async () => {
  model(async ({ look }) => { await look('move_thing', { what: 'Choir', to: 'tomorrow 19:10' }); return { title: 'Choir at 19:10', keep: 'Move it' }; }, says('Choir at 19:10')); const m = await asks('Move choir to 19:10 tomorrow'); assert.ok(m.change); await M.keep(m.id); assert.equal(last().state, 'done'); await asks('When’s choir?'); assert.equal(runs[1]!.talk!.more, undefined);
}));
test('an app from before keeps none, and is asked as it always was', byModel(async () => { world.holds = false; model(day('tomorrow', 'Choir at 18:15'), says('It’s over at 20:40')); await asks('What’s on tomorrow?'); await asks('When does it finish?'); assert.equal(runs[1]!.talk!.more, undefined); assert.match(runs[1]!.text, /BEFORE/); }));

const clock = { now: Date.parse('2027-01-12T09:00:00Z'), zone: 'Europe/London', today: '2027-01-12' }, talk = (o: Partial<Talk> = {}): Talk => ({ id: 'talk-1', looks: ['read_day'], used: 4000, today: clock.today, zone: clock.zone, known: 'I’m vegetarian', facts: [], told: [], held: nothingHeld(), n: 0, turns: 1, ...o });
test('only on the day, with what they’d told it, and with room to look something up', () => {
  const o = { clock, known: ['I’m vegetarian'], asks: 'And Sunday?', needs: 1800, room: 8192 }; assert.ok(canGoOn(talk(), o)); assert.ok(!canGoOn(talk({ today: '2027-01-11' }), o)); assert.ok(!canGoOn(talk({ zone: 'Europe/Paris' }), o)); assert.ok(!canGoOn(talk(), { ...o, known: [] })); assert.ok(!canGoOn(talk({ turns: 40 }), o));
  const most = 8192 - 1800 - tokens(o.asks) - SPARE; assert.ok(canGoOn(talk({ used: most }), o)); assert.ok(!canGoOn(talk({ used: most + 1 }), o)); assert.ok(!canGoOn(talk({ used: 2600 }), { ...o, room: 4096 }), 'there’s never room for a second in the smallest');
});
test('how much is in it is the phone’s own count where it can say, and otherwise near enough', async () => {
  const sent: Record<string, unknown>[] = [], app = (answer: object) => ({ minding: {}, ask: async (name: string, o: Record<string, unknown>) => { if (name !== 'mind.run') return null; sent.push(o); return { text: 'Yes', held: true, ...answer }; } }) as unknown as Parameters<typeof brainOver>[0], o = { instructions: 'a'.repeat(3400), text: 'b'.repeat(340), most: 300, signal: new AbortController().signal } as Run, brain = (answer: object = {}) => brainOver(app(answer), { size: 'large', room: 8192, name: 'x' });
  assert.equal((await brain().run(o))!.held, undefined, 'it wasn’t asked to keep it'); assert.equal((await brain().run({ ...o, talk: { id: 't' } }))!.held, 1101); assert.equal((await brain({ used: 812 }).run({ ...o, talk: { id: 't' } }))!.held, 812);
  const more = { id: 't', more: { text: 'c'.repeat(34), used: 2000 } }; assert.equal((await brain({ on: true }).run({ ...o, talk: more }))!.held, 2011); assert.equal((await brain().run({ ...o, talk: more }))!.held, 1101, 'it hadn’t got it any more, and began again'); assert.deepEqual(sent.at(-1)!.talk, { id: 't', more: more.more.text });
});

test('with room for every look-up it has them all, and the same for any question', async () => {
  const all = await everyLook(), of = (asked: string, room: number) => choose(likely({ asked, on: '/', before: [] }).groups, all, room, { asked }), qs = ['What’s on tomorrow?', 'How much do I owe?', 'My knee hurts, should I ride?', 'Tell Ada I’ll be late', 'Plan a trip to Keswick', 'hmm'], sets = qs.map((q) => of(q, 9830)); for (const s of sets) { assert.deepEqual(s.rest, []); assert.deepEqual(s.looks.map((l) => l.name), sets[0]!.looks.map((l) => l.name)); assert.ok(!s.looks.some((l) => all.picture.includes(l))); }
  assert.ok(of(qs[0]!, 2457).rest.length, 'and with less, only what’s likely'); const its = await readied({ size: 'large', room: 32768 }); assert.deepEqual(its!.looks.map((l) => l.name), sets[0]!.looks.map((l) => l.name)); assert.equal(await readied({ size: 'large', room: 8192 }), null);
});
test('the look-ups it had are had again only where they’d do', async () => {
  const all = await everyLook(), a = (asked: string) => ({ asked, on: '/ask', before: [] }), had = choose(likely(a('What’s on Saturday?')).groups, all, 2457, { asked: 'What’s on Saturday?' }).looks.map((l) => l.name), again = sameAgain(had, all, a('And on Sunday?')); assert.deepEqual(again!.looks.map((l) => l.name), had); assert.ok(again!.rest.length);
  assert.equal(sameAgain(['read_day'], all, a('How much do I owe?')), null); assert.equal(sameAgain(['read_day'], all, a('Swap my ride and my run')), null); assert.equal(sameAgain(['read_day', 'gone_since'], all, a('And on Sunday?')), null);
});
test('what’s known of how their body is isn’t gone on from: it’s looked up again, and nothing can be said to anybody from it', byModel(async () => {
  const ask = async (asked: string, look: string, a: object, title: string) => { const w = life(), brain = { size: 'large' as const, room: 32768, name: 'x', run: async (o: Run) => { const l = o.looks!.find((x) => x.name === look)!; o.looking?.(l, { ...a }); await l.run({ ...a }, o.ctx!); return { text: '', json: { title }, held: 5000 }; } }; return await think({ asked, on: '/', r: w.r, read: w.read, brain, known: [], before: [], signal: new AbortController().signal }); };
  const plain = await ask('What’s on on Saturday?', 'read_day', { day: 'Saturday' }, 'Ada’s coming'), body = await ask('How’s my training looking?', 'read_training', {}, 'Steady'); assert.ok(plain!.reply && plain!.talk); assert.ok(plain!.talk!.facts.length); assert.ok(body!.reply); assert.equal(body!.talk, undefined);
}));
