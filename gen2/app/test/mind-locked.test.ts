// Ask while Money, Mail or Chats is locked on this iPhone (../src/native/locks.ts): it's offered no way to look there, it says so when that's what's asked, and what it made while one was open goes as it shuts. Nobody in it is real.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Area, LocksNow } from '../src/native/locks.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts'; import * as R from './mind-rig.ts';
const { D, K, M, S, T, asks, last, me, model, runs, state, store, world } = R, L = await import('../src/native/locks.ts'), { everyLook } = await import('../src/screens/ask/mind/looks.ts'), C = await import('../src/screens/ask/mind/change.ts'), { reads } = await import('../src/screens/ask/reads.ts');
const soon = (ms = 30) => new Promise<void>((ok) => { setTimeout(ok, ms); }); let n = 0;
const lock = (shut: Area[], on: Area[] = ['money', 'mail', 'chats']): Promise<void> => L.take({ n: ++n, on, shut, again: 'minute', how: 'face' } satisfies LocksNow, async () => null), page = (o: Partial<Minded>): Minded => ({ id: 'a', asked: 'What’s on Saturday?', on: '/ask', at: Date.now(), state: 'made', finds: [], reply: { title: 'A ride at eight', blocks: [], next: [] }, ...o }) as Minded;
const asked = () => M.minded.peek().map((m) => m.asked), titles = () => M.minded.peek().map((m) => m.reply?.title); K.KEEPS.write = 10;
beforeEach(async () => { await lock([], []); await R.clear(); S.clear(); world.opens = null; });

const SPENT = 'How much have I spent this month?', SAT = 'What’s on this Saturday?', answered = async () => { for (let i = 0; i < 200 && last()?.state !== 'made'; i++) await soon(10); };
test('asked about what’s locked, it says so and asks the model nothing; opened, it’s asked again', async () => {
  model(() => ({ title: 'Nothing yet' })); await lock(['money']); await asks(SPENT); const m = last(); assert.equal(m.opens, 'money'); assert.equal(m.reply!.title, 'Money is locked'); assert.equal(m.reply!.says, 'Open it and ask again.'); assert.deepEqual(m.reply!.next, ['Open with Face ID']); assert.equal(runs.length, 0);
  // (thought better of: it stays as it was, and nothing's said of it)
  const faces: string[] = []; world.opens = async (a) => { faces.push(a); return false; }; await D.put('Open with Face ID'); await soon(); assert.deepEqual(faces, ['money']); assert.deepEqual(titles(), ['Money is locked']); assert.deepEqual(world.told, []);
  world.opens = async () => { await lock([]); return true; }; await D.put('Open with Face ID'); await answered(); assert.deepEqual(asked(), [SPENT], 'and the page that only said so has gone'); assert.equal(last().opens, undefined); assert.ok(runs.length > 0); assert.deepEqual(last().locked, ['money', 'mail', 'chats'], 'it goes as one of them shuts');
});
test('Mail by its own name, and a phone that opens by touch; what isn’t about either is answered', async () => {
  model(() => ({ title: 'Nothing yet' })); await L.take({ n: ++n, on: ['mail'], shut: ['mail'], again: 'now', how: 'touch' }, async () => null); await asks('Any emails from Ada?'); assert.equal(last().reply!.title, 'Mail is locked'); assert.deepEqual(last().reply!.next, ['Open with Touch ID']); assert.equal(runs.length, 0); await asks(SAT); assert.equal(last().opens, undefined); assert.equal(last().asked, SAT); assert.equal(last().state, 'made'); assert.doesNotMatch(JSON.stringify(last()), /locked/);
});
test('no look-up of what’s locked is offered to the model, and the sums still are', async () => {
  const names = async (): Promise<string[]> => Object.values(await everyLook()).flatMap((all) => all.map((l) => l.name)); await lock([]); const all = await names(); await lock(['money', 'mail']); const left = await names(); assert.deepEqual(all.filter((x) => !left.includes(x)).sort(), ['money', 'read_mail']); assert.ok(left.includes('work_out')); await lock(['chats']); assert.deepEqual(await names(), all);
});
test('what it made with one of them open goes as it shuts, and is there again once it’s open', async () => {
  model(() => ({ title: 'Nothing yet' })); await lock([], ['money']); await asks(SPENT); assert.deepEqual(asked(), [SPENT]); await lock(['money'], ['money']); assert.deepEqual(asked(), []); model(() => ({ title: 'Nothing yet' })); await asks(SAT); assert.equal(last().locked, undefined, 'nothing that was locked was open'); assert.deepEqual(asked(), [SAT]);
  // (one that was being worked out, and comes later)
  S.put(page({ id: 'late', asked: 'Boiler cover?', at: Date.now() + 9, locked: ['money'] })); assert.deepEqual(asked(), [SAT]); S.patch('late', { state: 'made' }); assert.deepEqual(asked(), [SAT]);
  await lock([], ['money']); assert.deepEqual(asked(), [SPENT, SAT, 'Boiler cover?']);
});
test('turning a lock on clears the talk: what’s there was made before there was anything to mark', async () => { await lock([], ['money']); model(() => ({ title: 'Nothing yet' })); await asks(SAT); assert.equal(asked().length, 1); await lock([], ['money', 'mail']); assert.deepEqual(asked(), []); });
test('a talk that’s held keeps which were open, and isn’t brought back while one’s shut', async () => {
  const shut = async (): Promise<void> => { const had = [...store]; state.value = 'out'; await soon(5); store.clear(); for (const [k, v] of had) store.set(k, v); const was = me.peek(); me.value = null as never; me.value = { ...was }; state.value = 'in'; await soon(5); };
  await lock([], ['money']); world.key = 'open'; await shut(); await K.bringTalk(); M.minded.value = [page({ id: 'x', asked: SPENT, locked: ['money'] }), page({ id: 'y', asked: SAT })]; await soon(80); await shut(); assert.deepEqual(asked(), []); await lock(['money'], ['money']); assert.equal(await K.bringTalk(), true); assert.deepEqual(asked(), [SAT]); await lock([], ['money']); assert.deepEqual(asked(), [SPENT, SAT]);
});
test('what was answered from records goes too, and their own words stay', async () => {
  await lock([], ['money']); T.talk.value = { ...T.talk.peek(), turns: [{ id: 't', asked: 'What’s due?', at: Date.now(), answer: { title: 'Boiler cover £18' } } as never] }; await lock(['money'], ['money']); const [t] = T.talk.peek().turns; assert.equal(t!.asked, 'What’s due?'); assert.doesNotMatch(JSON.stringify(t), /Boiler/);
});
test('nobody’s written to by a way that’s locked, and it says which', async () => {
  await R.person('Ben Nolan', 'ben@nolan.example'); const to = async () => { const x = await C.someone({ r: reads(), asked: 'Email Ben', known: [] } as never, 'Ben', 'mail'); return 'no' in x ? x.no.say : x.mail; }; await lock(['mail', 'chats']); assert.equal(await to(), 'Mail is locked. Open it and ask again.'); await lock([]); assert.equal(await to(), 'ben@nolan.example');
});
test('a message that goes another way for something being locked says so, and only then', async () => {
  await R.person('Ben Nolan', 'ben@nolan.example'); const { wordsFor } = await import('../src/screens/ask/mind/looks-change.ts'); let has = true;
  const goes = async (asked = 'Tell Ben I’m running late', way?: 'mail' | 'chat') => { const r = reads(), all = await r.people(), c = { r: { ...r, people: async () => all.map((p) => has ? { ...p, account: 'acc_ben' } : p), mail: async () => [] }, asked, before: [], on: '/', known: [], write: async () => null, read: async (n: string) => n === 'chat.sync' ? { home: 'here', chats: [BEN] } : { on: true }, signal: new AbortController().signal }, x = await wordsFor(c as never, { names: ['Ben'], say: 'I’m running late', way }); return 'no' in x ? JSON.stringify(x.no) : [x.words.map((w) => w.via).join(), ...x.notes].join(' | '); };
  const BEN = { id: 'cht_1', kind: 'pair', people: [{ account: 'acc_ben' }], last: '2026-12-21T09:30:00Z', ended: null, left: null };
  await lock([]); assert.equal(await goes(), 'chat'); await lock(['chats']); assert.equal(await goes(), 'mail | Chats are locked, so this goes by mail.'); await lock(['mail']); assert.equal(await goes(), 'chat | Mail is locked, so this goes in Chat.');
  await lock(['chats', 'mail']); assert.match(await goes(), /are locked\. Open them and ask again/); await lock(['money']); assert.equal(await goes(), 'chat');
  // (named, it's as they said; and nobody's told of a chat with somebody who isn't on InFlite)
  await lock(['chats']); assert.equal(await goes('Email Ben that I’m running late', 'mail'), 'mail'); has = false; assert.equal(await goes(), 'mail');
});

const { areasAsked } = await import('../src/screens/ask/mind/locked.ts');
test('which a question’s of goes by its own words, however it’s put', () => {
  const of = (asked: string, ...before: string[]) => { const { needs, may } = areasAsked({ asked, before: before.map((x) => ({ asked: x })) }); return `${needs.join()}${may.length ? ` (${may.join()})` : ''}`; };
  for (const [q, is] of [
    ['What bills are due this week?', 'money'], ['How much is the boiler cover?', 'money'], [SPENT, 'money'], ['Show me my subscriptions', 'money'], ['What do I owe Jo?', 'money'], ['What did the train to Aviemore cost?', 'money (mail)'], ['Can I afford a new bike?', 'money'], ['Move the gas bill to Friday', 'money'], ['Mark the boiler bill as paid', 'money'],
    ['Any letters from Jo this week?', 'mail'], ['Show me my emails about the trip to Whitby this weekend', 'mail'], ['Any emails about the gas bill?', 'mail (money)'], ['Anything in my inbox?', 'mail'], ['Reply to the email from Jo', 'mail'],
    ['What did Jo say about the cottage?', 'mail (chats)'], ['Has the plumber replied?', 'mail (chats)'], ['Have we heard back from the builder?', 'mail (chats)'], ['Who’s written to me today?', 'mail (chats)'],
    ['Any new messages?', 'chats'], ['Has anyone messaged me?', 'chats'], ['Any texts from Sam?', 'chats'],
    ['What’s the booking reference for Whitby?', ' (mail)'], ['When does the boiler cover run out?', ' (money)'],
  ] as const) assert.equal(of(q), is, q);
  for (const q of [SAT, 'What’s on tomorrow?', 'How’s my training going?', 'How much time have I got on Saturday?', 'How much is left of my ride?', 'How much rain is coming?', 'Did I ride on Tuesday?', 'What did you say?', 'What does the weather say?', 'What’s Ben’s email address?', 'What’s Ben’s email?', 'When’s Ada’s birthday?', 'Remind me to pay the gas bill on Friday', 'Add paying the gas bill to my to-dos', 'I need to post a letter', 'Email Ben that I’ll be late', 'Tell Jo I’ve paid', 'Plan my week', 'Where did I put the spare key?']) assert.equal(of(q), '', q);
  // (what goes on from the last one is of what that was of)
  assert.equal(of('What about next week?', 'What bills are due this week?'), 'money'); assert.equal(of('What about next week?', SAT), ''); assert.equal(of(SAT, 'What bills are due this week?'), '');
});
for (const [q, shut, says] of [
  ['What bills are due this week?', ['money'], 'Money is locked'], ['How much is the boiler cover?', ['money'], 'Money is locked'], ['Any letters from Jo this week?', ['mail'], 'Mail is locked'], ['What did Jo say about the cottage?', ['mail', 'chats'], 'Mail is locked'], ['Show me my emails about the trip to Whitby this weekend', ['mail'], 'Mail is locked'], ['Has the plumber replied?', ['mail'], 'Mail is locked'], ['Any new messages?', ['chats'], 'Chats are locked'],
] as [string, Area[], string][]) test(`“${q}” is told that ${says}, first of all or after something else, and nobody’s asked`, async () => {
  for (const first of [null, SAT, SPENT]) { await lock([], []); await R.clear(); S.clear(); model(() => ({ title: 'Nothing yet' })); if (first) { await asks(first); await answered(); } const had = runs.length; await lock(shut, shut); await asks(q); assert.equal(last().reply!.title, says, first ?? 'first of all'); assert.equal(last().reply!.says, `Open ${says.startsWith('Chats') ? 'them' : 'it'} and ask again.`); assert.equal(last().opens, shut[0]); assert.equal(runs.length, had); }
});
test('where it might only have helped, it’s answered without, says so, and whoever answered knew', async () => {
  const q = 'What’s the booking reference for Whitby?'; await lock(['mail']); let found = ''; model(async (t) => { found = await t.look('search_everything', { words: 'Whitby' }); return { title: 'Nothing here says' }; }); await asks(q); const m = last();
  assert.match(runs.map((r) => JSON.stringify(r)).join(), /Mail is locked, so it wasn’t looked in\. Never say there’s nothing in it/); assert.match(found, /Mail is locked, so it wasn’t looked in/); assert.equal(m.reply!.blocks.at(-1)!.id, 'locked'); assert.match(JSON.stringify(m.reply!.blocks), /Mail is locked, so it wasn’t looked in\./); assert.equal(m.reply!.next[0], 'Open with Face ID');
  // (and that opens it and asks again)
  world.opens = async () => { await lock([]); return true; }; model(() => ({ title: 'Nothing yet' })); await D.put('Open with Face ID'); await answered(); assert.deepEqual(asked(), [q]); assert.doesNotMatch(JSON.stringify(last().reply), /locked/);
});
test('something that wasn’t found, with somewhere that couldn’t be looked in, says that too; with nothing locked, it’s as it always was', async () => {
  const q = 'Where’s the spare key?', none = () => ({ title: 'Nothing here says', says: 'There’s no note of it.' }); await lock(['money', 'mail']); model(none); await asks(q); assert.match(JSON.stringify(last().reply!.blocks), /Money and Mail are locked, so they weren’t looked in\./); await lock([], []); await R.clear(); S.clear(); model(none); await asks(q); assert.doesNotMatch(JSON.stringify(last()), /locked/);
});
test('to be reminded of a bill needs nothing that’s locked', async () => { await lock(['money']); model(() => ({ title: 'Nothing yet' })); await asks('Remind me to pay the gas bill on Friday'); assert.equal(last().opens, undefined); });
