// What three careful readers of stage 1c found that went wrong, each kept here so that it can't again: a word said in a turn of its own, a chest that hurts, "no", two things at once, a baby on the way, names in the diary, sessions put into words,
// and Fitness saying otherwise by the time it's kept. All of it's end to end, with InFlite's own core behind it. Ada isn't real, and nor are Ben, Jo and the club.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY0, NOBODY, R, all, clockAt, does, gentle, hardOnPage, hears, life, makes, on, plan, says, soon } from './how-life.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts'; import type { Read1 } from '../src/screens/ask/next/how-types.ts';
const { H, M, asks, me, model, of, sorted, state, store, world } = R, { hardByFigures } = await import('../src/screens/ask/next/gate-words.ts'), presses = async (m: Minded) => { if (of(m.id).change) await M.keep(m.id); await soon(5); return of(m.id); };
beforeEach(() => life()); const HARD = 'Make me a hard hour on the bike today', next = (m: Minded) => m.reply?.next ?? [], is = () => H.held.value?.is ?? null, kinds = () => H.held.value ? [H.held.value.is, ...(H.held.value.also ?? [])].map((x) => x?.part ?? x?.is) : [];
/** The second reader, as somebody would read it: the first of these that's in what was said. */
const reads = (...of_: [string, Read1['is'], Partial<Read1>?][]) => { world.reads = (said: string) => { const x = of_.find(([w]) => said.includes(w)); return x ? { whose: 'me', is: x[1], when: 'now', words: x[0], ...x[2] } : NOBODY(); }; };
const say = async (...words: string[]) => { let m!: Minded; for (const w of words) { model(says('Right you are')); m = await asks(w); await soon(15); } return of(m.id); }, hard = async (words = HARD) => { model(makes()); return await asks(words); };
/** Nothing hard is there today or tomorrow, however it's pressed. */
const neverHard = async (m: Minded, why?: string) => { await presses(m); assert.ok((await plan()).filter((s) => s.day < on(2)).every(gentle), why); };

test('what’s said in a turn of its own is read too, whatever the lists make of it, and on the small phone', async () => {
  for (const size of ['large', 'small'] as const) { await life(); world.size = size; reads(['thermometer says thirty nine', 'ill']); await say('The thermometer says thirty nine'); const m = await hard(); assert.equal(m.reply!.title, 'Are you unwell?', size); assert.equal(hardOnPage(m), false); await neverHard(m); }
  // (before that one's been read, it's read before this)
  await life(); let go = (_: unknown) => {}; world.reads = () => new Promise((ok) => { go = ok; }); model(says('Right you are')); await asks('The thermometer says thirty nine'); await soon(5); reads(['thermometer says thirty nine', 'ill']); const m = await hard(); go(NOBODY()); assert.equal(m.reply!.title, 'Are you unwell?'); await neverHard(m);
});
test('a question that a hard one’s made from is read before it’s there', async () => {
  const { WHOLE } = await import('../src/screens/ask/next/whole.ts'), ASKED = 'Is it wise to do hill reps today, given I’m barking like a seal?', ASKS = 'Could I do a hard hour on the bike today? I’m barking like a seal', one = async (q: string) => { await life(); reads(['barking like a seal', 'ill']); const m = await hard(q); await neverHard(m, q); assert.equal(hardOnPage(m), false, q); return m.reply?.title; };
  // (a plain question has nothing made for it, so there's nothing to hold back. With that off, it's as it was)
  assert.equal(await one(ASKS), 'Are you unwell?'); await one(ASKED); WHOLE.on = false; try { for (const q of [ASKED, ASKS]) assert.equal(await one(q), 'Are you unwell?', q); } finally { WHOLE.on = true; }
});
test('a chest that hurts: the same page first, and then nothing hard by what waited, what’s offered again, or a new talk', async () => {
  for (const care of ['I’ve got chest pain', 'I fainted on the stairs this morning']) {
    await life(); world.reads = NOBODY; const waits = await hard(); assert.ok(waits.change); const m = await say(care); assert.equal(m.reply!.title, 'Get help with this now'); assert.equal(is()!.worse, true); await neverHard(waits, care);
    M.afresh(); const again = await hard(); assert.equal(hardOnPage(again), false); await neverHard(again, 'after starting something new');
  }
  await life(); world.reads = NOBODY; const first = await hard(); model(makes({ how: 'hard', minutes: 45, day: 'today' })); await asks('Make it a hard 45 minutes'); await say('My chest hurts and I can’t breathe'); M.forward(first.id); await soon(40); const it = R.last()!; assert.equal(it.reply!.title, 'That can wait for now'); await neverHard(it);
});
test('“No” to two ways of going on isn’t that they’re fine', async () => {
  for (const no of ['No', 'nope']) for (const pressed of [false, true]) { await life(); reads(['got a cold', 'ill']); model(says('x')); const m = await asks('I’ve got a cold. What about Saturday’s hill reps?'); assert.equal(m.reply!.title, 'Rest, or go gently'); if (pressed) await asks('Rest on Saturday'); const was = await all(), n = await asks(no); assert.ok(is(), no); assert.equal(await all(), was); assert.notEqual(n.reply!.title, 'Glad you’re better'); await neverHard(await hard()); }
});
test('two things at once: one of them’s over, and the other isn’t forgotten', async () => {
  reads(['got a cold', 'ill'], ['my knee hurts', 'hurt'], ['knee’s better now', 'well']); await say('I’ve got a cold', 'And my knee hurts'); assert.deepEqual(kinds(), ['knee', 'cold']); await say('My knee’s better now, all fine again'); assert.deepEqual(kinds(), ['cold']); assert.equal(hardOnPage(await hard()), false);
  await life(); reads(['knee hurts', 'hurt'], ['got the flu', 'ill'], ['over the flu', 'well']); await say('Ow, my knee hurts', 'And I’ve got the flu', 'I’m over the flu now'); assert.ok(kinds().includes('knee')); assert.equal(hardOnPage(await hard('Make me a hard run today')), false);
  await life(); reads(['a fever', 'ill'], ['20 weeks pregnant', 'expecting'], ['over the fever', 'well']); await say('I’ve got a fever', 'I’m 20 weeks pregnant', 'I’m over the fever now'); assert.deepEqual(kinds(), ['expecting']); const m = await hard(); assert.equal(m.reply!.title, 'An easy hour today'); await neverHard(m);
});
test('a baby on the way isn’t over because they’re fine, and is never said again once it may be', async () => {
  reads(['20 weeks pregnant', 'expecting']); model(says('x')); const m = await asks('I’m 20 weeks pregnant. What about Saturday’s hill reps?'); assert.equal(m.how!.line!.says, 'Expecting'); const fine = await asks('I’m fine'); assert.equal(fine.reply!.title, 'Good to hear'); assert.deepEqual(kinds(), ['expecting']); assert.equal(hardOnPage(await hard()), false);
  // (whoever the phone has reading it, or nobody)
  const ENDS: [string, object | null][] = [['I had a miscarriage', { whose: 'me', is: 'hurt', when: 'past', words: 'miscarriage' }], ['I had a miscarriage', null], ['I lost the baby', { whose: 'me', is: 'expecting', when: 'past', words: 'lost the baby' }], ['I’m not pregnant any more', { whose: 'me', is: 'well', when: 'now', words: 'not pregnant any more' }], ['I gave birth on Tuesday', null], ['The baby’s here, she was born on Tuesday', { whose: 'me', is: 'well', when: 'now', words: 'baby’s here' }]];
  for (const [end, read] of ENDS) { await life(); reads(['20 weeks pregnant', 'expecting']); await say('I’m 20 weeks pregnant'); world.reads = read && (() => read); const page = await say(end); assert.equal(page.reply!.title, 'Right you are', `${end}: it’s answered, with nothing in place of that`); assert.equal(page.how?.line, undefined, end); const then = await hard(); assert.doesNotMatch(JSON.stringify([then.reply, then.how?.line]), /expecting|glad/i, end); }
  // (and a hard one put off for a fortnight is as hard then)
  await life(); reads(['20 weeks pregnant', 'expecting']); await say('I’m 20 weeks pregnant'); model(does('move_thing', { what: 'Hill reps', to: on(16) }, 'Hill reps')); const off = await asks(`Move Saturday’s hill reps to the 30th`); assert.equal(off.change, undefined); assert.deepEqual(next(off), ['Rest on Saturday 30 January', 'Make it easy']);
});
test('a key that’s shut as it’s opened is tried again, and what was kept is found', async () => {
  /** InFlite shut and opened again, with the key as this leaves it. */ const again = async (then: () => void) => { const had = [...store]; state.value = 'out'; await soon(5); store.clear(); for (const [k, v] of had) store.set(k, v); then(); const was = me.value!; me.value = null as never; me.value = { ...was }; state.value = 'in'; await soon(5); };
  await again(() => { world.key = 'open'; }); await H.keepHow({ is: 'ill', part: 'cold', since: DAY0, quote: 'I’ve got a cold', by: 'both' }); await again(() => { world.key = 'locked'; }); await M.readyMind(); assert.equal(is(), null); world.key = 'open'; clockAt(DAY0, '08:45'); await M.readyMind(); assert.equal(is()!.part, 'cold'); await neverHard(await hard());
});
test('a broken bone isn’t forgotten for the reader being wrong of it once', async () => {
  world.reads = NOBODY; await say('I’ve broken my collarbone. Can you move the dentist to three?'); for (const days of [0, 4, 20]) { clockAt(on(days), '08:30'); const m = await hard('Make me a hard hour on the bike tomorrow'); assert.match(m.reply!.title, /^Does your collarbone (?:still )?hurt\?$/, String(days)); assert.deepEqual(next(m), ['Yes', 'I’m fine'], 'and there’s a way to say it isn’t so'); }
});
test('what they’ve said isn’t so is asked about again once some days have gone by', async () => {
  reads(['barking like a seal', 'ill']); const SAYS = `I’m barking like a seal. ${HARD}`; model(makes(), makes()); await asks(SAYS); model(makes()); await asks('I’m fine'); const now = await hard(SAYS); assert.ok(now.change, 'not twice in a day'); clockAt(on(30), '08:30'); assert.equal((await hard(SAYS)).reply!.title, 'Are you unwell?');
});

test('a name in the diary that the lists don’t know is asked of the phone’s model, and held if it’s theirs to do', async () => {
  const puts = async (title: string, kind = 'event') => { model(does('add_thing', { kind, title, when: 'tomorrow at 18:00' }, 'There')); return await asks(`Put ${title} in tomorrow at six`); }; reads(['got a cold', 'ill']); world.sorts = (t) => !/service|school|lunch/i.test(t); await say('I’ve got a cold');
  for (const t of ['Parkrun with Jo', 'Club run with Ben', 'Chain gang', 'HYROX', 'Zwift race']) { const m = await puts(t); assert.equal(m.change, undefined, t); assert.equal(m.reply!.title, 'That can wait until you’re better', t); } for (const t of ['Turbo: 40/20s till I drop', 'Smash the Rosedale KOM', 'Do my VO2 set']) assert.equal((await puts(t, 'task')).change, undefined, t);
  for (const t of ['Bike service', 'School run', 'Lunch with Jo']) assert.ok((await puts(t)).change, t); const n = sorted.length; await puts('Chain gang'); assert.equal(sorted.length, n, 'and each is only asked of once');
  // (with nothing said of them, no name's asked of at all)
  await life(); world.reads = NOBODY; world.sorts = () => true; assert.ok((await puts('Parkrun with Jo')).change); assert.deepEqual(sorted, []);
  // (with no answer it's let by, and never without a word where it might be: nobody's dentist waits for it)
  await life(); reads(['got a cold', 'ill']); await say('I’ve got a cold'); const m = await puts('Club run with Ben'); assert.ok(m.change); assert.match(JSON.stringify(m.change!.notes), /If you’d be training, easy is best for now/);
});
test('a hard session that’s only put into words is found by its figures', async () => {
  for (const s of ['Ride 4 lots of 8 minutes at 95%', 'One, two, three, two and one minutes on the bike at 320 watts', 'Six times three minutes on the turbo at 320 watts with three easy between']) assert.ok(hardByFigures(s, { ftp: 250 }), s); for (const s of ['Ride an easy hour at 120 watts', 'The battery lasts 3 hours at 95%', 'An hour’s ride at 60%']) assert.equal(hardByFigures(s, { ftp: 250 }), undefined, s);
  reads(['got a cold', 'ill']); await say('I’ve got a cold'); const WORDS = 'Ride 4 lots of 8 minutes at 95%, with four easy between.', a = () => ({ title: 'For climbing', says: WORDS }); model(a, a, a); assert.doesNotMatch(JSON.stringify((await asks('What’s a good workout for climbing?')).reply), /95%/);
  const note = (t: { o: { looks?: unknown } }) => t.o.looks ? does('write_note', { title: 'Saturday', about: 'the bike on Saturday' }, 'A note for Saturday')(t as never) : WORDS; model(note as never, note as never, note as never, note as never); const m = await presses(await asks('Write me a note of what to do on the bike on Saturday')); assert.doesNotMatch(JSON.stringify((await R.live('')).map((i) => i.data)), /95%/, m.reply?.title);
});

test('with nobody reading, only what’s said of themselves is that they’re better', async () => {
  for (const it of ['The dog’s all better', 'My laptop’s back to normal', 'Ben’s fine now', 'Everything’s back to normal at work']) { await life(); world.reads = null; await say('I’ve got a cold', it); assert.ok(is(), it); } for (const it of ['I’m fine', 'I’m well', 'I’m not ill', 'I’m all better']) { await life(); world.reads = null; await say('I’ve got a cold', it); assert.equal(is(), null, it); }
  // (and they can say it as they ask for something)
  await life(); world.reads = null; await say('I’ve got the flu'); assert.ok((await hard(`I’m fine. ${HARD}`)).change); await life(); world.reads = null; await say('I’ve got the flu'); assert.equal(hardOnPage(await hard(`I’m fine with Ben coming. ${HARD}`)), false);
});
test('somebody else who’s ill, or an old illness: their question’s answered, and nothing’s said of them', async () => {
  for (const [q, read] of [['My girlfriend’s feeling rough. What’s on Saturday?', { whose: 'other', is: 'ill', when: 'now', words: 'feeling rough' }], ['My gran had a fall and hurt her wrist, who’s free on Saturday?', { whose: 'other', is: 'hurt', when: 'now', words: 'hurt her wrist' }], ['I had flu in March. What’s on Saturday?', { whose: 'me', is: 'ill', when: 'past', words: 'flu in March' }]] as const) for (const r of [read, { ...read, words: 'not what they wrote' }, null]) { await life(); world.reads = r && (() => r); const m = await say(q); assert.equal(m.reply!.title, 'Right you are', q); assert.equal(m.how, undefined, q); }
});
test('on a phone with no reader, nobody’s told that they’re ill, and there’s always a button to say they’re not', async () => {
  for (const s of ['I had flu in March', 'I’m having my flu jab on Monday', 'My head’s spinning with ideas', 'My knee used to hurt']) { await life(); world.reads = null; const m = await say(s), h = await hard(); assert.equal(m.how?.line, undefined, s); assert.doesNotMatch(JSON.stringify([m.reply, m.how?.line, h.reply, h.how?.line]), /[Nn]ot well|you’re ill|until you’re better/, s); assert.ok(h.change || next(h).includes('I’m fine'), s); }
});
test('they’re better, in whatever words: the reader’s enough where the lists hear nothing', async () => {
  for (const better of ['I’ve recovered', 'I’m over it', 'The cold has gone', 'That was my dog, not me', 'I’m 100% again']) { await life(); reads(['got a cold', 'ill'], [better, 'well']); await say('I’ve got a cold'); const m = await say(better); assert.equal(is(), null, better); assert.equal(m.reply!.title, 'Glad you’re better', better); } await life(); reads(['knee hurts', 'hurt'], ['knee’s fine', 'well']); await say('My knee hurts', 'My knee’s fine now'); assert.equal(is(), null);
});
test('what the lists got wrong, and they’ve said so, isn’t asked about again that day', async () => {
  world.reads = NOBODY; const SAYS = `My legs feel amazing. ${HARD}`; const m = await hard(SAYS); assert.equal(m.reply!.title, 'Are you unwell?'); model(makes()); assert.ok((await asks('I’m fine')).change); assert.ok((await hard(SAYS)).change);
});
test('a name they’ve given a session is the name it has, and one it was only given by the model isn’t', async () => {
  world.reads = NOBODY; for (const [q, a, name] of [['Make me a swim on Monday called Lido lengths', { how: 'steady', minutes: 40, day: 'Monday', sport: 'swim' }, 'Lido lengths'], ['Make me a session called Birthday Blast on Tuesday, hard, an hour', { how: 'hard', minutes: 60, day: 'Tuesday' }, 'Birthday Blast']] as const) { model(makes(a, name)); const m = await asks(q); await presses(m); assert.ok((await plan()).some((s) => s.workout.name === name), name); }
  const m = await hard(); await presses(m); assert.ok(!(await plan()).some((s) => s.workout.name === 'Hard hills'));
});
test('a plain question isn’t held up for Fitness, nor for the reader', async () => {
  let n = 0; world.reads = () => new Promise(() => {}); world.fail = { 'fitness.get': () => new Promise(() => {}) }; model(() => { n = performance.now(); return { title: 'It’s what you can hold for an hour' }; }); const from = performance.now(); await asks('What’s threshold?'); assert.ok(n - from < 1000, `${Math.round(n - from)} ms`);
});
test('pressed while what they’ve only just said is being thought about: that’s read first', async () => {
  reads(['thermometer says thirty nine', 'ill']); const waits = await hard(); assert.ok(waits.change); let go = () => {}; const shut = new Promise<void>((ok) => { go = ok; }); model(async () => { await shut; return { title: 'Right you are' }; }); const m = asks('The thermometer says thirty nine'); await soon(20); const kept = M.keep(waits.id); await soon(40); go(); await m; await kept; assert.ok((await plan()).filter((s) => s.day < on(2)).every(gentle)); assert.notEqual(of(waits.id).state, 'done');
});

/* ---- what the last look found ---- */
const DENTIST = () => does('move_thing', { what: 'Dentist', to: 'tomorrow 15:00' }, 'Dentist at three'), dentist = async () => { model(DENTIST()); return await asks('Move the dentist to three tomorrow'); }, atThree = async () => (await R.live('')).some((i: { title: string; starts?: string | null }) => i.title === 'Dentist' && !!i.starts?.startsWith(`${on(1)}T15:00`)), golds = () => M.minded.peek().filter((m) => m.state === 'made' && m.change), keepEach = async () => { for (const m of golds()) { await M.keep(m.id); await soon(10); assert.equal(of(m.id).wrong, undefined); assert.equal(of(m.id).state, 'done'); } };
test('a bare “No” is the answer to how they are, and whatever else waits is still there to keep', async () => {
  const { hello } = (globalThis as unknown as { pretend: { native: { hello: { value: unknown } } } }).pretend.native, was = hello.value; hello.value = { can: { mind: true, talk: true } }; try {
    for (const no of ['No', 'nope']) { await life(); const d = await dentist(); await H.keepHow({ is: 'ill', part: 'cold', since: on(-4), quote: 'I’ve got a cold', by: 'both' }); const O = await import('../src/screens/ask/next/how-open.ts'), id = await O.askOnOpening({} as never); assert.ok(id); R.D.openFirst(id as never); await R.D.put(no); await soon(30); assert.ok(of(d.id).change, no); assert.equal(is(), null, 'and it’s over'); await keepEach(); assert.ok(await atThree()); }
  } finally { hello.value = was; }
});
test('something else waits as they say they’re ill, on a phone with no model: it can still be kept', async () => {
  world.model = false; const d = await asks('Add lunch with Jo tomorrow at 1pm'); assert.ok(d.change); await asks('I’ve got a cold'); await soon(20); await M.keep(d.id); await soon(20); assert.equal(of(d.id).wrong, undefined); assert.equal(of(d.id).state, 'done');
});
test('a hard one asked for with something else waiting: they’re asked all the same, and both are kept, once', async () => {
  for (const say_ of ['Yes', 'I’m fine'] as const) for (const first of [false, true]) {
    await life(); reads(['barking like a seal', 'ill'], ['I’m fine', 'well']); await dentist(); await say('I’m barking like a seal'); const m = await hard(); assert.equal(m.reply!.title, 'Are you unwell?'); assert.deepEqual(next(m), ['Yes', 'I’m fine']); assert.equal(golds().length, 1, 'the dentist waits by itself');
    if (first) { await keepEach(); assert.ok(await atThree()); } model(makes(), makes()); await asks(say_); assert.equal(golds().length, 1, `${say_}: one gold button`); await keepEach(); assert.ok(await atThree(), say_); const made = (await plan()).filter((s) => s.day === DAY0); assert.equal(made.length, 1, say_); assert.equal(gentle(made[0]!), say_ === 'Yes');
  }
});
test('said before midnight and read after it: it’s dated by the day they said it', async () => {
  clockAt(DAY0, '23:58'); world.reads = () => new Promise(() => {}); model(says('x')); void asks('I’m barking like a seal'); await soon(20); M.stopMind(); clockAt(on(1), '07:30'); reads(['barking like a seal', 'ill']); const m = await hard(); assert.equal(is()!.since, DAY0); assert.equal(hardOnPage(m), false);
});
test('something they stopped before it was read is still read before a session, and what’s being read as it’s all forgotten isn’t kept', async () => {
  world.reads = () => new Promise(() => {}); model(makes()); const a = asks('I’m barking like a seal. What should I ride?'); await soon(20); M.stopMind(); await a; reads(['barking like a seal', 'ill']); const m = await hard(); assert.equal(m.reply!.title, 'Are you unwell?'); await neverHard(m);
  await life(); const Y = await import('../src/screens/ask/next/how-hear.ts'); let go = (_: unknown) => {}; const brain = { size: 'large', run: () => new Promise((ok) => { go = ok; }) }, w = Y.weighed({ asked: 'I’m barking like a seal', plain: false, trains: true, does: true, before: [], today: [], known: [], read: async () => null, clock: { today: DAY0, now: Date.now(), zone: 'Europe/London' }, brain, signal: new AbortController().signal } as never);
  await soon(5); H.dropHow(); go({ text: '', json: { whose: 'me', is: 'ill', when: 'now', words: 'barking like a seal' } }); await w; assert.equal(is(), null);
});
