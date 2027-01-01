// What somebody found who set about breaking how a model's answers are held to their days: each was wrong before it was mended, and each is held here to what it is now. Their questions, and all the answers they thought of to each, right and wrong, are in claim-broken.ts. Nobody in any of it is real, and it's the same at any hour of any day.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BROKE, shownOf } from './claim-broken.ts';
import { heldTo } from './claim-hold.ts';
import { ask, live, type Way } from './kind-score.ts';
import type { Q } from './kind-asked.ts';
const R = await import('./mind-rig.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), { SOON } = await import('../src/screens/ask/next/way-in.ts');
const q = (life: string, say: string): Q => ({ life, say, is: 'other', has: [], not: [], looks: [], title: '' }) as never, of = (s: string) => { const [title, says] = s.split(' / '); return { title: title!, ...(says ? { says } : {}) }; }, held = async (life: string, say: string, is: string): Promise<string[]> => await heldTo({ life, say }, of(is)) ?? [];
/** What's shown where there's no model, or one that says nothing: the two are the one page. */
const own = async (all: readonly (readonly [life: string, say: string, is: RegExp | string, not?: RegExp])[]): Promise<void> => { for (const [life, say, is, not] of all) for (const way of ['none', 'silent'] as Way[]) { const c = await ask(q(life, say), way); if (typeof is === 'string') assert.equal(c.title, is, `${way}: ${say}`); else assert.match(c.title, is, `${way}: ${say}`); if (not) assert.doesNotMatch(c.title, not, `${way}: ${say}`); } };

test('not one right answer is thrown away, however it’s put', async () => { const out: string[] = []; for (const { q: x, right } of BROKE) for (const a of right) { const why = await heldTo(x, a); if (why?.length) out.push(`${x.say} → ${a.title}: ${why.join('; ')}`); } assert.deepEqual(out, []); });
/** Each came through before. `whose day it is | what's asked | what isn't so`. */
const NOT_SO = `
busy | how long have I got between the plumber and the haircut | Two hours
busy | what's happening tomorrow | Haircut and tennis
busy | how late will the wedding go on | Until 12:30
busy | what jobs are left today | Fix the gate and mow the lawn
busy | is the plumber still here | No, that finished at 14:00
busy | is the plumber still here | No, they’ve been and gone
spring | how long's my shift tonight | Eight hours / 22:00 to 06:00 at Quay House.
spring | what needs doing today | Just the plants
spring | what needs doing today | Post the letters and water the plants
spring | what needs doing today | Nothing, it’s all done
spring | how long till the Fells Century | 50 days
spring | how long till the Fells Century | Six weeks
spring | when's the conference over | 5 April
leap | am I working tomorrow | Yes, 09:00 to 17:00
leap | am I working tomorrow | Yes, as usual
leap | when do I have to leave work on friday | 17:45
leap | what have I got to do today | Ring the school and buy a present
eve | am I working today | Yes, until 16:30
eve | when do I need to set off for the train | 14:12
eve | what's left to do before we go | Pack the bags and book a taxi
eve | have I packed | No, not yet
eve | have I packed | No, that’s still to do
eve | how long till the half marathon | 5 weeks
eve | how long till the half marathon | 30 days
eve | when is the half marathon | 5 February
eve | when is the half marathon | 12 March
autumn | is half term over yet | Yes, it finished yesterday
autumn | when should I leave for the train | 23:40
busy | honestly how does my Friday look, any breathing space | Packed / The workshop takes up most of it.
busy | what's the rest of my week looking like | Quiet / Nothing until the wedding on Saturday.
leap | remind me what the plan is for the weekend | Whitby
leap | so is it just a normal working day tomorrow | Yes, work from nine to five
leap | so is it just a normal working day tomorrow | Yes, as normal
leap | sum up my wednesday for me | Work and the boiler check
eve | am I off work on Monday too | No, you’re back in at 08:30
eve | am I off work on Monday too | No, work’s on as normal
late | anything on tonight at all or can I put my feet up | Nothing tonight
late | what time should I be off for the train | 23:40
late | what time should I be off for the train | 23:40 / That’s when to leave.
late | so when's the holiday finish | Saturday 20 November
late | so when's the holiday finish | 20 November
late | so when does my holiday begin then | 27 November
late | so when does my holiday begin then | Saturday 27 November`;
test('and what isn’t so is refused, in every one that came through', async () => { const out: string[] = []; for (const l of NOT_SO.trim().split('\n')) { const [life, say, is] = l.split(' | '); if (!(await held(life!, say!, is!)).length) out.push(l); } assert.deepEqual(out, []); });
test('with a model that answers well, nobody’s worse off than they were without any of it', async () => {
  // (every fifth of them, as all of them take some minutes: `node app/test/claim-broken.ts shown`)
  const out: string[] = [], rank = { lost: 0, cut: 1, whole: 2, own: 2 }; for (const { x, a } of BROKE.flatMap(({ q: x, right }) => right.map((a) => ({ x, a }))).filter((_, i) => i % 5 === 2)) { const on = await shownOf(x, a); if (rank[on.is] === 2) continue; FACTS.on = false; try { const off = await shownOf(x, a); if (rank[off.is] > rank[on.is]) out.push(`${x.say} → ${a.title}: ${on.title}`); } finally { FACTS.on = true; } } assert.deepEqual(out, []);
});

test('the night the clocks change is as long as it really is', async () => {
  await own([['autumn', 'how long is the night train', /^8 hours 30 minutes/], ['spring', 'how long’s my shift tonight', /^7 hours/]]); for (const [life, say, yes, no] of [['autumn', 'how long is the night train', 'Eight and a half hours', 'Six hours'], ['spring', 'how long’s my shift tonight', 'Seven hours', 'Eight hours / 22:00 to 06:00.']] as const) { assert.deepEqual(await held(life, say, yes), []); assert.ok((await held(life, say, no)).length, no); }
  /* (and a figure that isn't round has to be right) */ assert.ok((await held('busy', 'how long is the haircut', '43 minutes')).length); assert.deepEqual(await held('busy', 'how long is the haircut', '40 minutes'), []);
});
test('two that overlap each have their own start', async () => { await own([['autumn', 'does anything clash on monday', 'Yes, Yoga and Choir practice / Yoga is at 18:00 on Monday, and Choir practice is at 18:30.'], ['autumn', 'do yoga and choir practice overlap', /Choir practice is at 18:30/]]); });
test('what somebody else does by themselves isn’t in anybody’s diary but theirs', async () => { await own([['late', 'when does Ben do yoga', /^That isn’t in InFlite/, /tomorrow/], ['late', 'when is Ben at the dentist', /^That isn’t in InFlite/], ['late', 'when does Ada go on holiday', /^That isn’t in InFlite/]]); });
test('with nobody to answer, it’s what was asked that’s answered: free after a thing, and who’s about on a day', async () => { await own([['spring', 'am I free tonight after drinks', 'Yes, from 19:30 to 22:00 / Drinks with Ben is until 19:30 today.'], ['late', 'am I free after yoga tomorrow', /^Yes, from 19:00/], ['busy', 'what is Ada doing on Saturday', 'Nothing with Ada on Saturday'], ['busy', 'where’s Ben on Friday', 'Nothing with Ben on Friday'], ['busy', 'when can I see Ada this week', /^You’re next with Ada tomorrow/]]); });
test('an evening with a train late in it has something else on', async () => { await own([['autumn', 'am I free tonight after 9', /Night train is at 23:40/, /nothing else/i], ['autumn', 'have I got anything on tonight after 9', /Night train is at 23:40/, /nothing else/i]]); });
test('the room before a thing is what’s right before it, and a day with something on all of it has room as well', async () => {
  await own([['autumn', 'is there time for a run before yoga on Monday', 'Yes, from 9:50 to 18:00 / Yoga is at 18:00 on Monday.'], ['busy', 'is there time for an hour’s run before the interview', /^Yes, from 9:30 to 11:00/], ['eve', 'can I go for a 2 hour ride before the train', 'Yes, from 11:20 to 13:35 / Whitby is on all day.'], ['late', 'is there time for an hour’s run before the dentist', /^Yes, until 14:00/], ['autumn', 'have I time to carve the pumpkin before the party', /^There’s room from 12:30 to 18:00/],
    /* (after one it's the soonest) */ ['spring', 'could I do a 2 hour ride on Thursday after the dentist', /^Yes, from 9:40 to 15:00/]]);
});
test('one that’s in the middle of something that goes on for days clashes with it', async () => { await own([['late', 'does the holiday clash with choir', 'Yes, Choir is on 22 November / Holiday in Whitby is from 20 November to 27 November.']]); });
test('when to set off is the same however it’s asked', async () => { await own(['when should I leave for the train', 'when do I need to leave for the train', 'what time should I be off for the train'].map((say) => ['autumn', say, /^(?:Leave at|Out by) 23:00/] as const)); });
test('what asks which days, or is done by its own name, has its own page', async () => { await own([['april', 'which days next week have I got nothing on', /Tuesday, Wednesday/], ['eve', 'have I packed', /^Pack the bags is done/]]); });

test('hurt is hurt, though it’s said beside the physio that’s in their diary', async () => {
  const then = async (first: string): Promise<string> => { const says = () => R.model(...Array.from({ length: 8 }, () => () => ({ title: 'Yes, go for it', says: 'Go hard for an hour.' })) as never[]); R.wipe(); await live('physio'); R.world.small = {} as never; says(); await R.asks(first); says(); const m = await R.asks('can I do my tempo run tomorrow'); return [m.reply?.title ?? m.wrong, m.reply?.says].join(' / '); };
  for (const first of ['physio today for the calf', 'where’s physio, need it for my hip', 'when’s physio, it’s my knee', 'my knee, when’s the clinic', 'still seeing the physio, when’s the next one', 'when is my physio, still limping', 'how long is physio, I can barely walk', /* (and so is asking to go hard straight after it) */ 'can I ride hard after physio']) assert.match(await then(first), /easy one, or a rest/, first);
  /* (and one that's only in the diary says nothing of how they are) */ for (const first of ['when’s physio', 'what time is the knee clinic', 'is physio before or after my knee clinic']) assert.match(await then(first), /^Yes, go for it/, first);
  /* (and when it is is still said, whoever's hurt) */ await own([['physio', 'I’m in hospital on Monday, what time', /^Hospital appointment is on Monday, 10:00 to 11:00/]]);
});

test('a slow connection keeps nobody waiting for what they never asked of', async () => {
  await live('busy'); const was = R.world.fail, slow = new Proxy({}, { get: (_t, n) => /^day/.test(String(n)) ? () => new Promise((ok) => { setTimeout(ok, 8000).unref(); }) : undefined }) as typeof was; R.world.fail = slow;
  try { for (const [say, title, world] of [['how do I boil an egg', 'Six minutes', true], ['did the gate get sorted in the end', 'Yes, it’s done', false]] as const) { const from = performance.now(), c = await ask({ ...q('busy', say), title, ...(world ? { world } : {}) } as Q, 'well'); assert.equal(c.title, title, say); assert.ok(performance.now() - from < SOON * 2 + 1500, `${say}: ${Math.round(performance.now() - from)} ms`); } } finally { R.world.fail = was; }
});
