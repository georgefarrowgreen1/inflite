// The talk that's going on, held for when iOS shuts InFlite: locked, brought back as it was, and nothing sent twice or by itself. Whatever it was in the middle of, it says so. Nobody in it is real.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Minded } from '../src/screens/ask/mind/types.ts'; import * as R from './mind-rig.ts';
import { byModel } from './facts-by.ts';
const { K, M, N, W, asks, last, me, model, moves, state, store, world } = R, soon = (ms = 30) => new Promise<void>((ok) => { setTimeout(ok, ms); });
const row = (): string | undefined => [...store.entries()].find(([k]) => k.startsWith(N.TALK))?.[1], page = (o: Partial<Minded>): Minded => ({ id: 'a', asked: 'What’s on Saturday?', on: '/ask', at: Date.now(), state: 'made', finds: [], reply: { title: 'A ride at eight', blocks: [], next: [] }, ...o }) as Minded;
/** Shut by iOS, and opened again: nothing's left but what this phone holds. */
const shut = async (o: { lost?: true } = {}): Promise<void> => { const had = [...store]; state.value = 'out'; await soon(5); store.clear(); if (!o.lost) for (const [k, v] of had) store.set(k, v); const was = me.peek(); me.value = null as never; me.value = { ...was }; state.value = 'in'; W.PACE.wait = 0; world.fail = {}; await soon(5); };
const words = (to: string, say: string, title = 'Here it is') => async ({ look }: { look(n: string, a?: object): Promise<string> }) => { await look('write_message', { to: [to], say, way: 'mail' }); return { title, keep: 'Send it' }; };
/** Their talk's looked for, there's none, and from then on it's held. */
const begun = async (): Promise<void> => { await R.clear(); await shut({ lost: true }); world.key = 'open'; await K.bringTalk(); };
K.KEEPS.write = 10; beforeEach(begun);

test('held locked, and brought back as it was, resting, with what waits still there to be kept', async () => {
  const it = await R.event('Gravel ride', 1, '07:00', '09:20'); model(moves('Gravel ride', '08:00', 'Eight works')); await asks('Move my gravel ride to eight'); await soon(60); const held = row(); assert.ok(held, 'it’s here'); assert.doesNotMatch(held, /Gravel|Eight/, 'and can’t be read');
  await shut(); assert.equal(M.minded.peek().length, 0); assert.equal(await K.bringTalk(), true); assert.equal(N.rests.peek(), true); const m = last(); assert.equal(m.reply!.title, 'Eight works'); assert.equal(m.state, 'made'); await M.keep(m.id); assert.equal(last().state, 'done'); assert.equal((await R.item(it.id))!.starts, R.when(1, '08:00'));
  // (and what was kept before it was shut can still be put back)
  await soon(60); await shut(); assert.equal(await K.bringTalk(), true); assert.equal(last().state, 'done'); assert.ok(last().undo); await M.undo(last().id); assert.equal((await R.item(it.id))!.starts, R.when(1, '07:00'));
});
test('with Ask’s key shut, nothing’s held, and the key isn’t asked for', async () => {
  world.key = 'locked'; M.minded.value = [page({})]; await soon(60); assert.equal(row(), undefined); world.key = 'none'; await shut({ lost: true }); assert.equal(await K.bringTalk(), false); M.minded.value = [page({})]; await soon(60); assert.equal(row(), undefined);
});
test('it isn’t brought back for somebody else, nor under another key, nor once they’ve signed out', async () => {
  M.minded.value = [page({})]; await soon(60); const had = [...store]; assert.ok(row()); state.value = 'out'; await soon(5); assert.equal(row(), undefined, 'signed out, it’s gone'); assert.equal(M.minded.peek().length, 0);
  const was = me.peek(); for (const o of [{ account: 'acc_ben' }, { epoch: 2 }]) { store.clear(); for (const [k, v] of had) store.set(k, v); state.value = 'out'; for (const [k, v] of had) store.set(k, v); me.value = null as never; me.value = { ...was, ...o }; state.value = 'in'; await soon(5); assert.equal(await K.bringTalk(), false, JSON.stringify(o)); assert.equal(M.minded.peek().length, 0); } me.value = { ...was };
});
test('nothing sealed is in it, by its name or by its id, nor what was said in a chat', () => {
  const none = new Set<string>(), hid = new Set(['itm_x', 'Blood test']); assert.equal(K.mayKeep(page({}), none), true); assert.equal(K.mayKeep(page({ reply: { title: 'Blood test on Friday', blocks: [], next: [] } }), hid), false); assert.equal(K.mayKeep(page({ finds: [{ id: 'r', title: 'A note', href: '/note/itm_x' }] as never }), hid), false); assert.equal(K.mayKeep(page({ asked: 'when’s my blood test?' }), hid), false);
  assert.equal(K.mayKeep(page({ reply: { title: 'Something sealed', blocks: [], next: [] } }), none), false); assert.equal(K.mayKeep(page({ finds: [{ id: 'r', title: 'Ben', href: '/people/chat/c1' }] as never }), none), false); assert.equal(K.mayKeep(page({ state: 'look', reply: undefined }), none), false);
});
test('nothing of a sealed page is written, though the rest of the talk is', async () => {
  const all = [page({ id: 'a' }), page({ id: 'b', asked: 'And that?', reply: { title: 'Something sealed', blocks: [], next: [] } })], h = K.heldOf(all, { sealed: new Set(), account: 'acc_ada', epoch: 1, now: Date.now() })!; assert.deepEqual(h.pages.map((p) => p.id), ['a']);
});
test('a long talk is made to fit: what waits stays whole, and the newest go last', () => {
  const long = 'A long line of it. '.repeat(120), all = Array.from({ length: 60 }, (_, i) => page({ id: `p${i}`, asked: `Thing ${i}`, reply: { title: `Answer ${i}`, blocks: [{ id: 'w', b: 'words', text: long }] as never, next: [] }, ...(i === 3 ? { change: { steps: [{ do: 'create', when: 'Today', say: 'A walk.', item: { type: 'event', title: 'Walk' } }], blocks: [], keep: 'Keep it' } as never } : {}) })), h = K.heldOf(all, { sealed: new Set(), account: 'acc_ada', epoch: 1, now: Date.now() })!;
  assert.ok(new TextEncoder().encode(JSON.stringify([{ id: 'talk', text: JSON.stringify(h), until: 1 }])).byteLength <= K.KEEPS.most); const w = h.pages.find((p) => p.id === 'p3')!; assert.ok(w.change); assert.equal(w.reply!.blocks.length, 1); assert.equal(h.pages.at(-1)!.id, 'p59'); assert.equal(h.pages.at(-1)!.reply!.blocks.length, 1);
});
test('over, it isn’t brought back: two hours on with nothing waiting, but not while something waits', async () => {
  const long = Date.now() - 3 * 3600e3; M.minded.value = [page({ at: long })]; await soon(60); await shut(); assert.equal(await K.bringTalk(), false); assert.equal(row(), undefined);
  await R.event('Gravel ride', 2, '07:00', '09:20'); model(moves('Gravel ride', '08:00', 'Eight works')); await asks('Move my gravel ride to eight'); M.minded.value = M.minded.peek().map((m) => ({ ...m, at: long })); await soon(60); await shut(); assert.equal(await K.bringTalk(), true); assert.equal(last().reply!.title, 'Eight works');
});
test('what it’s about moved while InFlite was shut: it’s said before anything can be sent', async () => {
  const film = await R.event('Film night', 5, '19:00', '21:00'); await R.person('Ben Nolan', 'ben@nolan.example'); model(async ({ look }) => { await look('read_day', { day: R.when(5, '12:00').slice(0, 10) }); await look('write_message', { to: ['Ben'], say: 'Film night is at 19:00', way: 'mail' }); return { title: 'A message to Ben', keep: 'Send it' }; }, () => 'Ben, film night is at 19:00.'); await asks('Tell Ben when film night is'); await soon(60);
  await shut(); await R.elsewhere(film.id, { starts: R.when(5, '20:00'), ends: R.when(5, '22:00') }); assert.equal(await K.bringTalk(), true); assert.equal(last().wrong, 'Film night has changed since this was written. Read it again before you send it.'); assert.equal(world.mails.length, 0); await M.keep(last().id); assert.equal(last().state, 'done', last().wrong); assert.equal(world.mails.length, 1);
});

/* ---- shut in the middle of it ---- */
const toBen = async (): Promise<Minded> => { await R.person('Ben Nolan', 'ben@nolan.example'); model(words('Ben', 'I can’t make it on Saturday.')); await asks('Tell Ben I can’t make it on Saturday'); assert.ok(last().change?.acts?.length, JSON.stringify(last().reply)); return last(); };
test('shut inside the ten seconds: it wasn’t sent, it says so, and it never goes by itself', async () => {
  const m = await toBen(); W.PACE.wait = 5000; void M.keep(m.id); await soon(60); assert.equal(W.sending.peek()?.to, 'Ben'); assert.ok(row()); await shut(); assert.equal(world.mails.length, 0); assert.equal(await K.bringTalk(), true); const b = last(); assert.equal(b.state, 'made'); assert.match(b.wrong!, /^InFlite was shut before that went to Ben, so it wasn’t sent\.$/); assert.equal(b.unsent?.why, 'shut'); await soon(60); assert.equal(world.mails.length, 0);
  // (theirs to send, and it goes once)
  await M.keep(b.id); assert.equal(last().state, 'done'); assert.equal(world.mails.length, 1);
});
test('shut as it was going: it isn’t known whether it went, so it’s never offered again', async () => {
  const m = await toBen(); let went = 0; world.fail['mail.send'] = () => { went++; return new Promise(() => {}); }; void M.keep(m.id); for (let i = 0; i < 50 && !went; i++) await soon(10); assert.equal(went, 1); await shut(); assert.equal(await K.bringTalk(), true); const b = last(); assert.match(b.wrong!, /^InFlite was shut as that was going to Ben\. Look in Mail before you send it again\.$/); assert.equal(b.change, undefined); assert.equal(b.unsent, undefined);
  await M.keep(b.id); assert.equal(world.mails.length, 0); assert.ok(b.reply!.blocks.some((x) => x.b === 'finds' && x.items.some((i) => i.href === '/mail')), 'and there’s somewhere to look');
});
test('where it can’t be noted that it’s going, nothing of the talk’s held at all', async () => {
  const m = await toBen(); await soon(60); assert.ok(row()); let had: string | undefined = 'x'; world.fail['mail.send'] = () => { had = row(); return undefined; }; world.key = 'open'; const set = store.set.bind(store); store.set = (k: string, v: string) => { if (k.startsWith(N.TALK)) throw new Error('full'); return set(k, v); }; try { await M.keep(m.id); } finally { store.set = set; } assert.equal(world.mails.length, 1); assert.equal(had, undefined, 'it’s not there to say that it hadn’t gone');
});
test('sent, and then shut: it’s done, and there’s nothing left to send', async () => {
  const m = await toBen(); await M.keep(m.id); assert.equal(world.mails.length, 1); await soon(60); await shut(); assert.equal(await K.bringTalk(), true); assert.equal(last().state, 'done'); assert.equal(last().unsent, undefined); await M.keep(last().id); assert.equal(world.mails.length, 1);
});
test('ended, begun afresh, or told to forget it: what’s here goes, and what was being written never lands', async () => {
  M.minded.value = [page({})]; await soon(60); assert.ok(row()); await N.endTalk(); assert.equal(row(), undefined); assert.equal(M.minded.peek().length, 0); await soon(60); assert.equal(row(), undefined);
  M.minded.value = [page({})]; await soon(12); const w = K.holdNow(); await K.dropTalk(); await w; await soon(60); assert.equal(row(), undefined, 'one that was half written');
});
test('put away, it’s written there and then', async () => { K.KEEPS.write = 5000; try { M.minded.value = [page({})]; Object.assign(document, { visibilityState: 'hidden' }); R.heard.dispatchEvent(new Event('visibilitychange')); await soon(60); assert.ok(row()); } finally { K.KEEPS.write = 10; Object.assign(document, { visibilityState: 'visible' }); } });
test('something said before it’s come back joins the end of it, and they aren’t sent to the start', async () => { M.minded.value = [page({ id: 'old' })]; await soon(60); await shut(); M.minded.value = [page({ id: 'new', asked: 'And Sunday?' })]; assert.equal(await K.bringTalk(), true); assert.deepEqual(M.minded.peek().map((m) => m.id), ['old', 'new']); assert.equal(N.rests.peek(), false); });
test('what’s been spoilt is thrown away, and Ask goes on without it', async () => { M.minded.value = [page({})]; await soon(60); const k = [...store.keys()].find((x) => x.startsWith(N.TALK))!; await shut(); store.set(k, store.get(k)!.slice(0, -12)); assert.equal(await K.bringTalk(), false); assert.equal(row(), undefined); model(); await asks('What’s on today?'); assert.ok(last().reply); });
test('shut the moment it’s gone, or been put in: it’s done, and there’s nothing to press gold for a second time', async () => {
  // (nothing waited for in between, which is when InFlite's put away)
  world.chats = [{ id: 'cht_ben', state: 'on' }]; K.KEEPS.write = 400; try {
    const m = await toBen(); await M.keep(m.id); assert.equal(world.mails.length, 1); await shut(); assert.equal(await K.bringTalk(), true); assert.equal(last().state, 'done'); await M.keep(last().id); assert.equal(world.mails.length, 1);
    await begun(); model(async ({ look }) => { await look('add_thing', { kind: 'event', title: 'Swim', when: `${R.when(4, '12:00').slice(0, 10)} 18:00` }); return { title: 'A swim at six', keep: 'Put it in' }; }); await asks('Put a swim in at six'); await soon(500); await M.keep(last().id); assert.equal((await R.live('Swim')).length, 1); await shut(); assert.equal(await K.bringTalk(), true); assert.equal(last().state, 'done', 'it’s there, so it was kept'); assert.equal(last().wrong, undefined); assert.ok(last().after?.title); await M.keep(last().id); assert.equal((await R.live('Swim')).length, 1);
  } finally { K.KEEPS.write = 10; world.chats = []; }
});
test('shut with what it makes made and its message not gone: it’s kept, and it’s only the message that’s left', async () => {
  const day = R.when(4, '12:00').slice(0, 10), item = { id: 'itm_swim', type: 'event', title: 'Swim', starts: R.when(4, '18:00'), ends: R.when(4, '19:00') }, word = { is: 'word', id: 'w1', via: 'mail', to: [{ id: 'per_ben', name: 'Ben Nolan' }], text: 'Swim at six.' }, change = { steps: [{ id: 's', do: 'create', say: 'Swim', item }], blocks: [], keep: 'Do both', day, parts: [word], does: ['act~w1'] }, held = { ...page({ id: 'h' }), state: 'busy', doing: 'steps', change } as never;
  const there = K.broughtBack(held, new Map([['itm_swim', item as never]])); assert.equal(there.state, 'done'); assert.deepEqual(there.unsent, { to: 'Ben', why: 'shut' }); assert.equal(there.part!.left[0]!.what, 'steps', 'so it isn’t made again');
  const not = K.broughtBack(held, new Map()); assert.equal(not.state, 'made'); assert.match(not.wrong!, /Look at your day before you do it again/); assert.ok(not.reply!.blocks.some((b) => b.b === 'finds' && b.items.some((i) => i.href === '/mail')), 'and somewhere to see that it hasn’t gone');
});
test('shut while it was looking: what they said is still there, with a way to try it again', async () => {
  model(async () => { await soon(400); return { title: 'x' }; }); void asks('not Monday, and how far is my ride?'); /* (it's kept within moments, and the answer takes 400 ms) */ for (let i = 0; i < 30 && !row(); i++) await soon(10); assert.ok(row(), 'before there’s any answer'); assert.equal(last().state, 'look'); await shut(); assert.equal(await K.bringTalk(), true); const m = last(); assert.equal(m.asked, 'not Monday, and how far is my ride?'); assert.equal(m.state, 'wrong'); assert.equal(m.wrong, 'InFlite was shut before that was answered.'); model();
  // (one of a sealed thing isn't, though it's only their words)
  const h = K.heldOf([page({ id: 'a' }), page({ id: 'b', asked: 'When’s my blood test?', state: 'look', reply: undefined })], { sealed: new Set(['Blood test']), account: 'acc_ada', epoch: 1, now: Date.now() })!; assert.deepEqual(h.pages.map((p) => p.id), ['a']);
});
test('something sealed isn’t held however short its name, nor what’s said to be', () => {
  const says = (title: string) => page({ reply: { title, blocks: [], next: [] } }); assert.equal(K.mayKeep(says('Your GP is on Friday'), new Set(['GP'])), false); assert.equal(K.mayKeep(says('The gp rang'), new Set(['GP'])), false); assert.equal(K.mayKeep(says('The GPS track is there'), new Set(['GP'])), true); assert.equal(K.mayKeep(says('Your note for Friday is sealed'), new Set()), false); assert.equal(K.mayKeep(says('It’s sealed, so I can’t read it'), new Set()), false);
});

/* ---- shut in the very moment it's answered ---- */
test('an answer that’s just come is held at once, and it’s there when InFlite’s opened', byModel(async () => {
  // (what they asked is noted as it's asked, so the answer comes a moment after that)
  const { WHOLE } = await import('../src/screens/ask/next/whole.ts'), was = K.KEEPS.write, one = async () => { await begun(); model(async () => { await soon(40); return { title: 'Nothing’s on' }; }); await asks('What’s on Saturday?'); await soon(20); await shut(); await K.bringTalk(); return last()?.reply?.title; }; K.KEEPS.write = 60_000;
  try { assert.equal(await one(), 'Nothing’s on'); WHOLE.on = false; assert.notEqual(await one(), 'Nothing’s on', 'with it off, it waits as it did'); } finally { K.KEEPS.write = was; WHOLE.on = true; }
}));
test('what a sheet was made from is looked through for what’s sealed', () => { const hid = new Set(['Blood test']); assert.equal(K.mayKeep(page({ sheet: { is: 'how', asks: ['How do I get ready for a blood test?'] } } as never), hid), false); assert.equal(K.mayKeep(page({ sheet: { is: 'how', asks: ['How do I make soup?'] } } as never), hid), true); });
