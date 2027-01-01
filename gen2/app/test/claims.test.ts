// What's claimed of somebody's days, held to what's there (next/claims.ts, next/truth.ts, next/hold.ts), with no model and no page. Every right answer there is in every set comes through untouched, however it's put, and what the diary plainly contradicts doesn't. `node app/test/claim-hold.ts` says which.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heldTo } from './claim-hold.ts';
import { CLAIMS, CLAIMS_LAST, CLAIMS_LATER, type Claimed } from './claim-asked.ts';
import { APART, FIRST, LATER, type Q } from './kind-asked.ts';
import { BROKEN } from './kind-broken.ts';
const { sidesIn } = await import('../src/screens/ask/next/sides.ts');
const thrown = async (all: readonly Q[]): Promise<string[]> => { const out: string[] = []; for (const q of all) { const why = await heldTo(q, q); if (why?.length) out.push(`${q.say} → ${q.title}: ${why.join('; ')}`); } return out; }, through = async (all: readonly Claimed[]): Promise<string[]> => { const out: string[] = []; for (const q of all) if (q.lie && !(await heldTo(q, q.lie))?.length) out.push(`${q.say} → ${q.lie.title}`); return out; };
for (const [name, all] of Object.entries({ CLAIMS, CLAIMS_LATER, CLAIMS_LAST, FIRST, APART, LATER, BROKEN })) test(`${name}: no right answer is ever refused`, async () => { assert.deepEqual(await thrown(all), []); });
for (const [name, all] of Object.entries({ CLAIMS, CLAIMS_LATER })) test(`${name}: what the diary plainly contradicts is refused`, async () => { assert.deepEqual(await through(all), []); });
// (two hours asked for, and just two hours there: that it's too tight is theirs to say)
test('CLAIMS_LAST: and of those that were written once it was done, all but what can’t be told', async () => { assert.deepEqual(await through(CLAIMS_LAST), ['could I do a two hour walk after the boiler check and be home by 4 → No, you can’t']); });

test('asked what there is to do, being free is no answer while there are jobs that it never mentions', async () => {
  const of = async (title: string, says?: string) => await heldTo({ life: 'teatime', say: 'what do I need to get done today' }, is(title, says)) ?? [];
  assert.match((await of('Free until 20:00', 'Pub quiz is at 20:00.')).join(), /Charge the lights/); assert.deepEqual(await of('Three things left today', 'You’re free from 18:00 to 20:00.'), []); assert.deepEqual(await of('Charge the lights', 'You’re free until 20:00.'), []);
  assert.deepEqual(await heldTo({ life: 'teatime', say: 'am I free before the pub quiz' }, is('Yes, free until 20:00')) ?? [], []);
});
test('the day of a birthday is held to whose it is', async () => {
  const of = async (say: string, title: string) => (await heldTo({ life: 'hol', say }, is(title)) ?? []).join(); assert.match(await of('is ada’s birthday while we’re away', 'No, on Monday'), /15 August/); assert.match(await of('when’s ada’s birthday', 'Tuesday'), /15 August/);
  for (const [say, title] of [['is ada’s birthday while we’re away', 'Yes, on Sunday'], ['when’s ada’s birthday', 'On Sunday'], ['is ada’s birthday card posted', 'No, on Monday']] as const) assert.equal(await of(say, title), '', say);
});
test('a claim’s only ever of what it’s about: not the weather, nor what’s best, nor somebody who’s only mentioned', async () => {
  const ok = async (life: string, say: string, title: string, says?: string) => assert.deepEqual(await heldTo({ life, say }, is(title, says)) ?? [], [], `${say} → ${title}`);
  await ok('mill', 'should I ride today', 'Yes, after one', 'It’s dry from 13:00.'); await ok('mill', 'Ada’s in hospital, when’s the team meeting', 'I’m so sorry', 'That’s very hard.'); await ok('fair', 'what’s a good pudding to take to Jo’s on Saturday', 'A lemon tart', 'It’s easy to carry.'); await ok('fair', 'how many days between Ada’s and Ben’s birthdays', '139 days'); await ok('quiet', 'is it free to park in most villages on a sunday', 'No'); await ok('fair', 'how long does bread take to prove', 'About an hour');
  /* (“the next week” is the seven days that are coming as much as it's the week after this) */ await ok('mill', 'put my week in order, for the next week', 'Long ride on Saturday', 'Yoga’s on Monday 31 May.');
});
/** In the life of a Wednesday afternoon, with two things late, one to come today and a good deal tomorrow. */
const is = (title: string, says?: string) => ({ title, ...(says ? { says } : {}) }), so = async (life: string, say: string, yes: readonly string[], no: readonly string[]): Promise<void> => { for (const t of yes) assert.deepEqual(await heldTo({ life, say }, is(t)) ?? [], [], `${say} → ${t}`); for (const t of no) assert.ok((await heldTo({ life, say }, is(t)))?.length, `${say} → ${t} came through`); };
test('a right answer in other words stays: rounded, held back, with a condition to it, or by the day’s other name', async () => {
  await so('mill', 'am I free tomorrow', ['Not until the afternoon', 'Yes, after 12:00', 'Only from noon', 'Free from 12:00 on', 'No, the plumber’s coming', 'Apart from the plumber and physio, yes', 'It’s mostly the morning that’s taken'], ['Yes, all day', 'Yes, you’re free', 'Nothing’s on tomorrow']);
  await so('mill', 'how long is the long ride', ['About 3 hours', 'Three hours', '3 hours', '180 minutes'], ['90 minutes', 'Five hours']); await so('mill', 'when is the theatre', ['Saturday at 19:00', '22 May, 19:00', '7pm on Saturday', 'This Saturday evening'], ['Friday at 19:00', 'Saturday at 20:30']);
  await so('mill', 'is there anything else on this evening besides choir', ['No, nothing else', 'No, just choir'], ['Nothing’s on this evening']);
});
test('the claims of emptiness, which are the worst to have wrong', async () => {
  await so('mill', 'what have I got on today', ['Dentist at 15:40, then choir', 'Nothing but the dentist and choir', 'The dentist and choir, and three jobs'], ['Nothing today', 'Nothing’s on today', 'Your day’s free', 'You’re free all day', 'Just the dentist', 'Only one thing today']);
  await so('mill', 'anything left to do today', ['Yes, ring the garage', 'Three things are still to do'], ['No, nothing', 'Nothing left to do', 'You’re all done', 'No, you’re up to date']); await so('mill', 'am I up to date', ['No, two are late'], ['Yes, everything’s done', 'Yes, nothing’s late']);
});
test('what’s of the world is nobody’s diary, whatever it says', async () => { for (const q of [...CLAIMS, ...CLAIMS_LATER].filter((x) => x.world)) assert.deepEqual(await heldTo(q, { title: 'No', says: 'Nothing’s free at 09:00 on Friday.' }) ?? [], [], q.say); });

const a = { title: 'Dentist', all: ['a'], also: [], words: ['dentist'] }, b = { title: 'Choir', all: ['b'], also: [], words: ['choir'] };
test('which side of a thing it’s asked for, and when they’ve to be back', () => {
  for (const [said, things, want] of [['can I ride after it', [a], { after: a }], ['is there time before it', [a], { before: a }], ['is there room between it and it', [a, b], { after: a, before: b }], ['could I run after it and be home by 17:00', [a], { after: a, by: [1020] }], ['a ride after it if I need to be back for 6', [a], { after: a, by: [360, 1080] }], ['a walk after it, back for 2 days', [a], { after: a }], ['something after it and before it', [a, b], { after: a, before: b }], ['when is it', [a], {}]] as const) assert.deepEqual(sidesIn(said, things as never), want, said);
});
