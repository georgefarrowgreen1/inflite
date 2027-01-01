// What's pressed and said on Ask's page in an app that has the line (../src/native/mind-does.ts), with InFlite's own core behind it (./mind-rig.ts): what InFlite does by itself, that nothing said is lost while
// something's being kept, that a talk lasts, and that nothing's done twice.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import * as R from './mind-rig.ts'; import { rests, talkOf } from '../src/screens/ask/mind/talk-now.ts'; import { PACE, sending, tenSeconds } from '../src/screens/ask/mind/talk-wait.ts'; import { limitsOf } from '../src/screens/ask/mind/talk-limits.ts'; const { nowHere } = await import('../src/parts/now.ts'); import { minded, reply } from './native-mind-made.ts';
import { byModel } from './facts-by.ts';
const { M, D, S, world, model } = R, hello = (globalThis as unknown as { pretend: { native: { hello: { value: unknown } } } }).pretend.native.hello, line = (on: boolean) => { hello.value = { can: { mind: true, ...(on ? { talk: true } : {}) } }; };
beforeEach(async () => { await R.clear(); D.chosen.value = undefined; rests.value = false; sending.value = null; world.told.length = 0; line(true); });
const at = async (id: string) => (await R.item(id))?.starts, all = () => M.minded.peek(), last = () => all().at(-1)!, says = (title: string) => minded({ id: title, asked: title, at: Date.now(), reply: reply({ title }) }), swim = () => R.event('Pool swim', 2, '18:00', '19:00'), later = async (what = 'Pool swim') => { model(R.moves(what, 'an hour later', `${what} an hour later`)); await D.put(`Move my ${what.toLowerCase()} an hour later`, { on: '/week' }); model(); return last(); };

test('back, and where were we: it goes there, and asks nobody', async () => {
  for (const x of ['One', 'Two', 'Three']) S.put(says(x)); await D.put('Go back'); assert.equal(D.chosen.peek(), 'Two'); await D.put('back'); assert.equal(D.chosen.peek(), 'One'); rests.value = true; D.chosen.value = undefined; await D.put('Where were we?'); assert.equal(D.chosen.peek(), 'Three'); assert.equal(rests.peek(), false); assert.equal(all().length, 3); assert.equal(R.runs.length, 0);
});
test('leave it: only what it would have done goes, and the page stays for what it says', async () => {
  const its = await swim(), m = await later(); assert.ok(m.change); await D.put('Never mind'); assert.equal(all().length, 1); assert.equal(last().change, undefined); assert.equal(last().reply!.title, 'Pool swim an hour later'); assert.deepEqual(world.told, ['Everything’s as it was']); assert.equal(await at(its.id), its.starts); assert.deepEqual(world.went, []);
  // (pressed, in today's foot, it's the same: the rest of the talk is still there)
  S.put(says('One')); const n = await later(); await D.press('drop', n); assert.equal(all().length, 3); assert.deepEqual(world.went, []); assert.equal(last().change, undefined);
});
test('put it back is the page they’re at, and yes is never gold', async () => {
  const its = await swim(), m = await later(); await D.put('Yes'); assert.equal(await at(its.id), its.starts); const waits = all().findLast((x) => x.change)!; await D.press('keep', waits); assert.equal(await at(its.id), R.when(2, '19:00')); assert.ok(S.at(waits.id)!.pressed, 'the words they pressed'); assert.notEqual(S.at(waits.id)!.pressed, 'Keep it'); await D.put('Put it back'); assert.equal(await at(its.id), its.starts); assert.ok(m);
});
test('what’s said while something’s being kept isn’t lost: it’s asked once that’s over, and only the last of it', async () => {
  S.put({ ...says('One'), state: 'busy' }); await D.put('What about the garden?'); await D.put('And Friday?'); assert.equal(all().length, 1); assert.equal(world.told.length, 2); model(async () => ({ title: 'Nothing on Friday' })); S.patch('One', { state: 'done' }); for (let i = 0; i < 100 && all().length < 2; i++) await new Promise((ok) => { setTimeout(ok, 5); }); assert.deepEqual(all().map((m) => m.asked), ['One', 'And Friday?']); await new Promise((ok) => { setTimeout(ok, 30); }); assert.equal(all().length, 2, 'once'); assert.equal(R.runs.filter((r) => /the garden/.test(r.text)).length, 0); model();
});
test('something new: what was being kept goes on, and is there to go back to', async () => {
  S.put(says('One')); S.put({ ...says('Two'), state: 'busy' }); await D.put('And Friday?'); await D.press('new', last()); assert.deepEqual(all().map((m) => m.id), ['Two']); assert.equal(rests.peek(), true); S.patch('Two', { state: 'done' }); await new Promise((ok) => { setTimeout(ok, 20); }); assert.equal(all().length, 1, 'and what they said to the talk that’s over went with it'); await D.press('new', undefined); assert.deepEqual(all(), []); assert.equal(rests.peek(), false);
});
test('Ask’s start ends nothing, and carrying on is to what waits', async () => {
  await swim(); const m = await later(); S.put(says('Two')); await D.press('rest', last()); assert.equal(rests.peek(), true); assert.equal(all().length, 2); await D.press('carry', undefined); assert.equal(D.chosen.peek(), m.id); assert.equal(rests.peek(), false); await D.press({ show: 'Two' }, m); assert.equal(D.chosen.peek(), 'Two');
});
test('an earlier page used after all goes on the end, and can’t be kept from both', async () => {
  const its = await swim(), m = await later(); S.put(says('Two')); D.chosen.value = m.id; await D.press('use', m); assert.equal(all().length, 3); assert.equal(D.chosen.peek(), undefined); assert.equal(S.at(m.id)!.change, undefined); assert.ok(last().change); assert.notEqual(last().id, m.id); assert.equal(last().of, m.id); await D.press('keep', S.at(m.id)); assert.equal(await at(its.id), its.starts); await D.press('keep', last()); assert.equal(await at(its.id), R.when(2, '19:00')); await D.press('undo', last());
});
test('what’s put right while the next thing’s thought about is on the page that’s there', async () => {
  S.put({ ...says('One'), reply: reply({ title: 'One', blocks: [{ id: 'w', b: 'wrote', text: 'Rain.' }] }) }); S.put(minded({ id: 'b', of: 'One', state: 'look' })); await D.press({ edit: 'w', of: 'One' }, last(), 'More rain.'); const b = S.at('One')!.reply!.blocks[0]!; assert.ok(b.b === 'wrote' && b.text === 'More rain.');
});
test('an app that hasn’t the line is as it was: “never mind” is said to the mind, and ✕ ends it', async () => {
  line(false); await swim(); await later(); await D.put('Never mind'); assert.equal(talkOf(all()).length, 2); assert.match(last().reply!.title, /put away|as it was/); await later(); const n = last(); await D.press('drop', n); assert.ok(!all().some((x) => x.change)); assert.equal(all().length, 0); assert.ok(world.went.length > 0, 'and it goes back');
});
test('about to go to somebody: “wait” and Stop both stop it, and anything else said waits for it to be over', async () => {
  const was = PACE.wait; PACE.wait = 60_000; try {
    for (const stop of [() => D.put('Wait'), () => D.put('Don’t send it'), () => D.press('stop', last())]) { S.put({ ...says('One'), state: 'busy' }); const goes = tenSeconds('One', 'Ben'); assert.ok(sending.peek()); await D.put('And Friday?'); assert.equal(all().length, 1); await stop(); assert.equal(await goes, 'stopped'); assert.equal(world.told.at(-1), 'Nothing was sent'); assert.equal(sending.peek(), null); await D.press('new', undefined); S.patch('One', { state: 'made' }); M.minded.value = []; rests.value = false; }
  } finally { PACE.wait = was; }
});
test('on Ask’s start with a talk behind it: an app with the line goes on with it, and one without begins afresh, as it can’t see it’s there', async () => {
  for (const on of [true, false]) { line(on); M.minded.value = []; D.chosen.value = undefined; S.put(says('One')); rests.value = true; await D.put('And Friday?'); assert.equal(rests.peek(), false); assert.equal(all().some((m) => m.id === 'One'), on); assert.equal(last().asked, 'And Friday?'); }
  // (but a message that never went is never put behind the start, nor ended unseen)
  M.minded.value = []; S.put({ ...says('One'), unsent: { to: 'Ben', why: 'shut' }, wrong: 'InFlite was shut before that went to Ben, so it wasn’t sent.' }); rests.value = true; await D.put('And Friday?'); assert.ok(all().some((m) => m.id === 'One'));
});
test('about to go to somebody: said in anybody’s words it’s stopped, and what else they said of it is asked once that’s over', async () => {
  const was = PACE.wait; PACE.wait = 60_000; try {
    for (const on of [true, false]) for (const t of ['no don’t', 'wait, stop', 'don’t send it yet', 'hold on a sec', 'leave it', 'abort']) { line(on); S.put({ ...says('One'), state: 'busy' }); const goes = tenSeconds('One', 'Ben'); await D.put(t); assert.equal(await goes, 'stopped', t); assert.equal(all().length, 1, t); S.patch('One', { state: 'made' }); await new Promise((ok) => { setTimeout(ok, 5); }); assert.equal(all().length, 1, 'nobody’s asked anything'); M.minded.value = []; }
    line(true); S.put({ ...says('One'), state: 'busy' }); const goes = tenSeconds('One', 'Ben'); model(async () => ({ title: 'Thursday, then' })); world.told.length = 0; await D.put('hang on, not Friday'); assert.equal(await goes, 'stopped'); assert.deepEqual(world.told, ['Nothing was sent']); S.patch('One', { state: 'made' }); for (let i = 0; i < 100 && all().length < 2; i++) await new Promise((ok) => { setTimeout(ok, 5); }); assert.equal(last().asked, 'hang on, not Friday'); model();
  } finally { PACE.wait = was; }
});
test('said before the ten seconds have even begun, it doesn’t go', async () => {
  const was = PACE.wait; PACE.wait = 60_000; try {
    await R.person('Ben Nolan', 'ben@nolan.example'); const its = await swim(); model(async ({ look }) => { await look('move_thing', { what: 'Pool swim', to: '19:00' }); await look('write_message', { to: ['Ben'], say: 'It’s at seven now.', way: 'mail' }); return { title: 'Seven, and Ben’s told', keep: 'Move it and tell Ben' }; }, () => 'It’s at seven now.'); await D.put('Move my swim to seven and tell Ben'); model();
    let open = () => {}; const gate = new Promise<void>((ok) => { open = ok; }); world.fail['plans.make'] = async () => { await gate; return undefined; }; const k = D.press('keep', last()); await new Promise((ok) => { setTimeout(ok, 20); }); assert.equal(sending.peek(), null); await D.put('Wait'); assert.deepEqual(world.told, ['That wasn’t sent']); open(); world.fail = {}; await k; assert.equal(world.mails.length, 0); assert.equal(last().unsent?.to, 'Ben'); assert.equal(await at(its.id), R.when(2, '19:00'));
  } finally { PACE.wait = was; world.fail = {}; }
});
test('said while it’s still looking, nothing’s lost: a second thing is asked with the first, and “stop” is Stop', byModel(async () => {
  const slow = async () => { await new Promise((ok) => { setTimeout(ok, 60); }); return { title: 'x' }; }; model(slow, async () => ({ title: 'Ten, and Ada’s told' })); const p = D.put('Move my ride to ten'); await new Promise((ok) => { setTimeout(ok, 15); }); await D.put('and tell Ada'); await p; assert.deepEqual(all().map((m) => m.asked), ['Move my ride to ten, and tell Ada']); assert.match(R.runs.at(-1)!.text, /Move my ride to ten, and tell Ada/);
  M.minded.value = []; model(slow, async () => ({ title: 'x' })); const q = D.put('not Monday'); await new Promise((ok) => { setTimeout(ok, 15); }); await D.put('Find a better day for my ride'); await q; assert.equal(last().asked, 'not Monday. Find a better day for my ride');
  // (stopped, what it rules out still holds, and there's no page of it)
  M.minded.value = []; for (const stop of [() => D.press('stop', last()), () => D.put('never mind')]) { M.minded.value = []; model(slow); const s = D.put('not Monday, and nothing before nine'); await new Promise((ok) => { setTimeout(ok, 15); }); await stop(); await s; assert.equal(talkOf(all()).length, 0); assert.deepEqual(limitsOf(all(), nowHere()).map((l) => l.said), ['Not Monday', 'Nothing before nine']); }
  model(slow); M.minded.value = []; const w = D.put('What’s on Friday?'); await new Promise((ok) => { setTimeout(ok, 15); }); await D.press('stop', last()); await w; assert.deepEqual(all(), []); model();
}));
test('left open for two hours, what’s said next is of a new talk', async () => {
  S.put({ ...says('One'), at: Date.now() - 3 * 3600e3 }); model(async () => ({ title: 'Friday’s free' })); await D.put('And Friday?'); assert.deepEqual(all().map((m) => m.asked), ['And Friday?']); assert.equal(last().of, undefined); model();
});
