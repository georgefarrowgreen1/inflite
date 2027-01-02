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
