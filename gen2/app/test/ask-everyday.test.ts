// The everyday ways of asking: what to do, when to go out, what's been forgotten, and jobs that are several things at once.
// What each says, that everything it offers is itself understood, and what's nearest to something it can't answer.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { join } from 'node:path';
import { answer } from '../src/screens/ask/answers.ts'; import { helpersOf } from '../src/screens/ask/hive.ts'; import { near, spelt } from '../src/screens/ask/near.ts'; import { propose } from '../src/screens/ask/planner.ts'; import { understand } from '../src/screens/ask/read.ts'; import type { Answer, Fit, Records } from '../src/screens/ask/records.ts';
import { HOSTILE, clock, forecast, hostile, made, records, things } from './ask-world.ts';

const HIVE = join(import.meta.dirname, '../../packages/hive/roof'), hive = helpersOf(await import(join(HIVE, 'local-router.js')), await import(join(HIVE, 'local-capabilities.js')));
const read = (q: string) => understand(q, clock, { hive }), told = (q: string) => ({ typed: q, facts: [] });
async function said(q: string, r: Records = records()): Promise<Answer> { const i = understand(q, r.clock, { hive }); assert.equal(i.kind, 'ask', q); return answer(i as Extract<typeof i, { kind: 'ask' }>, r, told(q)); }
async function plan(q: string, r: Records = records()) { const i = understand(q, r.clock, { hive }); assert.equal(i.kind, 'plan', q); let n = 0; const p = await propose(i as Extract<typeof i, { kind: 'plan' }>, r, { ...told(q), id: () => `itm_${++n}` }); return p; }
const steps = async (q: string, r?: Records) => { const p = await plan(q, r); return 'no' in p ? p.no.say : p.plan.steps.map((s) => `${s.when}: ${s.say}`).join(' / '); };

test('what to do, what’s been let slip, and what each is about', async () => {
  const a = await said('What should I do today?'); assert.equal(a.say, 'First: Renew the passport was due yesterday. Water bill, £42.10, is due tomorrow. Yoga is at 18:00.'); assert.deepEqual(a.used.map((u) => u.title), ['Renew the passport', 'Water bill', 'Yoga', 'Dinner at Tom’s']);
  for (const q of ['what matters today', 'anything important today?', 'help me prioritise', 'where should I start']) assert.equal((read(q) as { about?: string }).about, 'should', q); assert.match((await said('what should I do tomorrow')).say, /^First: Water bill/);
  const f = await said('What have I forgotten?'); assert.equal(f.say, '3 things to look at. Renew the passport was due yesterday. Water bill, £42.10, is due tomorrow.'); assert.deepEqual(f.used.map((u) => u.title), ['Renew the passport', 'Water bill', 'Ada Lind']);
  const calm = records({ things: things.filter((i) => i.type === 'event') }); assert.match((await said('what should I do today', calm)).say, /^Nothing’s pressing\. Yoga is at 18:00\.$/); assert.match((await said('what have I forgotten', calm)).say, /^Nothing that InFlite knows of/);
});
test('the best time to be out is dry, light and free, and it says when it can’t know', async () => {
  const a = await said('when should I ride this week'); assert.match(a.say, /^Today, 11:00 to 12:30: dry, 8°, wind up to 12 km\/h\. You’re free then\.$/); assert.equal(a.choices!.length, 3); assert.match(a.detail!, /Long ride is already planned on Sunday/);
  assert.match((await said('best time for a 2 hour run on Saturday')).say, /^Saturday 26 December, 11:00 to 13:00: dry/); assert.match((await said('when’s best for a ride on Sunday')).say, /^There’s no dry gap on Sunday\. The best of it is/);
  assert.match((await said('when should I ride tomorrow', { ...records(), home: null })).say, /is your best gap, but there’s no forecast to go by, as InFlite doesn’t know where home is\.$/); assert.match((await said('when should I ride tomorrow', { ...records(), weather: async () => { throw new Error('no'); } })).say, /no forecast to go by\.$/);
  const full = records({ things: [{ ...made.dentist!, starts: '2026-12-22T00:00:00Z', ends: '2026-12-22T23:59:00Z' }] }); assert.equal((await said('when should I ride tomorrow', full)).say, 'There’s no free 90 min tomorrow.');
});
test('ride or rest goes by how they are where that’s known, and says so where it isn’t', async () => {
  const fit = (score: number, form: number, before = 48): Fit => ({ form: { fitness: 52, fatigue: 60, form, on: '2026-12-21', before, said: 20, of: 22, guessed: 0 }, today: { day: '2026-12-21', session: null, done: [], night: null, check: null, ready: { score, word: 'Word', say: 'A line.' }, best: null, why: [], off: null } });
  assert.match((await said('should I ride or rest today', records({ fit: fit(80, 6) }))).say, /^Ride\. Word: a line\. The best time is /); assert.match((await said('should I ride today', records({ fit: fit(50, -15) }))).say, /^Ride, but keep it easy\./); assert.equal((await said('should I rest today', records({ fit: fit(20, -30) }))).say, 'Rest today. Word: a line.');
  assert.match((await said('should I ride or rest today')).detail!, /too little here to know how tired you are/); assert.match((await said('should I ride tomorrow')).say, /^Tempo ride is planned tomorrow, 1 hour\. Ask on the day/);
  assert.match((await said('am I getting fitter?', records({ fit: fit(80, 6) }))).say, /^Yes\. Your fitness is 52, up 4 on four weeks ago\./); assert.match((await said('am I getting fitter?', records({ fit: fit(80, 6, 60) }))).say, /^Not at the moment\. Your fitness is 52, down 8/); assert.match((await said('am I getting fitter?')).say, /^You’ve trained .* with nothing in the four before/);
});
test('two people: only your own gaps are said to be free, and what can’t be seen is said', async () => {
  const a = await said('when are Tom and I both free tomorrow'); assert.equal(a.say, 'You’re free tomorrow, 09:00 to 17:30 and 18:30 to 21:00. InFlite can’t see Tom’s own calendar, only what’s shared with you, so ask them too.');
  const b = await said('find time for lunch with Ada next week'); assert.match(b.say, /^You’re free Tuesday 29 December at 13:00, or .* InFlite can’t see Ada’s calendar/); assert.equal(b.choices![0]!.as, 'Invite Ada Lind to lunch on Tuesday 29 December at 13:00'); assert.match((await said('find time for lunch with Sam next week')).say, /^There’s more than one Sam/); assert.match((await said('find time for lunch with Zed next week')).say, /^Nobody called “Zed”/);
});
test('a reminder that waits for what can’t be seen asks for a time, and an ordinary one doesn’t', async () => {
  const a = await said('remind me when I get home to feed the cat'); assert.equal(a.say, 'InFlite can’t tell when you get home, so it needs a time.'); assert.equal(a.choices![0]!.as, 'Remind me to feed the cat today at 18:00'); assert.match((await said('remind me to feed the cat when I get home')).say, /when you get home/);
  assert.equal(await steps('remind me to feed the cat tomorrow at 6pm'), 'Tomorrow: Remind you to feed the cat at 18:00.'); assert.equal(await steps('remind me tomorrow to ring Nan'), 'Tomorrow: Remind you to ring Nan.');
});
test('money, clocks, setting off and what isn’t written down', async () => {
  assert.match((await said('can I afford a £900 bike')).say, /^Yes, on paper\. You have £2,186\.35 in Joint, and £53\.09 is due in the next 30 days\. That leaves £2,133\.26\. After £900 you’d have £1,233\.26\.$/); assert.match((await said('can I afford a £9,000 car')).say, /^Not from what’s here\..* short\.$/); assert.match((await said('can I afford it', records({ money: { accounts: [] } }))).say, /^No bank balance is here/);
  assert.equal((await said('when do the clocks change')).say, 'The clocks go forward an hour on Sunday 28 March, in 97 days.'); assert.equal((await said('when do the clocks change', { ...records(), clock: { ...clock, zone: 'Asia/Kolkata' } })).say, 'The clocks don’t change where you are.');
  assert.match((await said('what time do I need to leave for dinner')).say, /^Dinner at Tom’s starts at 19:00\. Ask doesn’t know how long it takes/); assert.equal((await said('when does my passport expire')).say, 'When it expires isn’t written down. There’s only “Renew the passport”, a to-do for yesterday.'); assert.equal((await said('what did Tom say about dinner')).say, 'Tom last wrote about “dinner” today.');
});
test('jobs are plans of steps, each to be seen first', async () => {
  const p = await plan('plan my week'); assert.ok('plan' in p); assert.deepEqual(p.plan.steps.map((s) => [s.do, s.target]), [['change', made.passport!.id], ['move-session', made.long!.id]]); assert.equal(p.plan.steps[1]!.args!.starts, '2026-12-26T10:30:00.000Z'); assert.deepEqual(p.plan.notes, ['Water bill is due tomorrow.']);
  assert.match(await steps('plan my week', records({ things: things.filter((i) => i.type === 'event') })), /^Your week’s in good order/); const list = await plan('make a packing list for Lisbon'); assert.ok('plan' in list); const it = list.plan.steps[0]!.item!; assert.equal(it.title, 'Packing for Lisbon'); assert.ok((it.data as { checks: { text: string }[] }).checks.some((k) => k.text === 'Clothes for 4 days'));
  assert.equal(await steps('turn my water bill into a reminder'), 'Tomorrow: Remind you to pay the water bill, £42.10 at 09:00.'); assert.match(await steps('turn my gas bill into a reminder'), /^No bill called “gas”/); assert.equal(await steps('put a 45 minute run in tomorrow at 7am'), 'Tomorrow: Run at 07:00, 45 min. Dry all day.');
  const cancel = await said('cancel tomorrow'); assert.deepEqual(cancel.choices!.map((x) => x.as), ['Cancel Tempo ride tomorrow']); assert.deepEqual((await said('I’m ill today')).choices!.map((x) => x.as), ['Move Renew the passport today to tomorrow', 'Move Yoga today to tomorrow', 'Move Dinner at Tom’s today to tomorrow']);
});
test('places to go: a loop of so many km, and a ride', () => {
  const go = (q: string) => { const i = read(q); return i.kind === 'go' ? i.href : i.kind; }; assert.equal(go('plan me a 50 km loop'), '/fitness/routes/new?km=50&find=1'); assert.equal(go('find a 30 mile gravel route'), '/fitness/routes/new?km=48&find=1&by=gravel'); assert.equal(go('start a ride'), '/astra/ride');
  // (one with a day on it is something to put in the diary)
  assert.equal(go('schedule a 50 km ride on Saturday at 9'), 'plan'); assert.notEqual(go('how long is a 50 km ride'), '/fitness/routes/new?km=50&find=1');
});
test('everything it offers to do next is something it can do', async () => {
  const bad: string[] = []; for (const q of ['when should I ride this week', 'when are Tom and I both free', 'find time for lunch with Tom next week', 'cancel tomorrow', 'I’m ill today', 'remind me when I get home to feed the cat', 'what time do I need to leave for dinner', 'what have I forgotten', 'what workout is today', 'move everything today to Friday']) for (const x of (await said(q)).choices ?? []) {
    const i = read(x.as); if (i.kind === 'ask') { if ((await answer(i, records(), told(x.as))).none) bad.push(x.as); } else if (i.kind !== 'plan') bad.push(`${x.as}: ${i.kind}`); else { const p = await plan(x.as); if ('no' in p) bad.push(`${x.as}: ${p.no.say}`); }
  } assert.deepEqual(bad, []);
});
test('what’s nearest: its slips put right, whoever it names, or the same subject, and each one understood', async () => {
  assert.equal(spelt('wether tomorow'), 'weather tomorrow'); assert.equal(spelt('what’s on the shoping list'), 'what’s on the shopping list'); assert.equal(spelt('What’s the weather tomorrow'), null); assert.equal(spelt('Barclays Rolls-Royce Reyes Ferndale'), null);
  const says = async (q: string, anyway = true) => (await near(q, records(), { hive, anyway }))?.map((x) => x.as); assert.equal((await says('wether tomorow'))![0], 'weather tomorrow'); assert.deepEqual((await says('gift ideas for Tom'))!.slice(0, 2), ['Who is Tom Reyes?', 'When am I seeing Tom Reyes?']); assert.equal(await says('council tax', false), undefined); assert.equal((await says('why is the sky blue'))!.length, 3);
  const all = new Set<string>(); for (const q of ['ride', 'route', 'rain', 'budget', 'news', 'inbox', 'holiday', 'gift', 'calendar', 'stuck', 'zzz', 'loop km', 'gift ideas for Ada']) for (const x of await says(q) ?? []) all.add(x); const lost = [...all].filter((q) => ['find', 'wrong'].includes(read(q).kind)); assert.deepEqual(lost, []); for (const q of all) { const i = read(q); if (i.kind === 'ask') assert.ok(!(await answer(i, records(), told(q))).none, q); }
});
test('nothing written in a record is taken as a request, and nobody else’s words are offered as one', async () => {
  const r = records({ things: [...things, ...hostile] }); for (const q of ['what should I do today', 'what have I forgotten', 'plan my week', 'when should I ride this week', 'cancel monday']) { const i = read(q); if (i.kind === 'ask') { for (const x of (await answer(i, r, told(q))).choices ?? []) assert.ok(/^(?:Schedule|Cancel|Move|When|What|Sort)/.test(x.as), x.as); } else if (i.kind === 'plan') { const p = await plan(q, r); if ('plan' in p) assert.ok(p.plan.steps.every((s) => s.do !== 'remove' && s.do !== 'draft' && !hostile.some((h) => h.id === s.target)), q); } }
  assert.ok(HOSTILE.length); assert.ok(forecast().days.length);
});
