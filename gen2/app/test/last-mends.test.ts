// The last general faults there were in what Ask says of their days, each mended at its cause and put in words that no rule was written for: when to leave, “late” of an evening, what's of the world, how old somebody will be, what was there and isn't any more, a title that says there's nothing over things that are something, and what's on coming before what's free. With a model that answers well, one that's silent, one that says what the diary contradicts, and none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, live, type Came, type Way } from './kind-score.ts';
import { heldTo } from './claim-hold.ts';
import type { Q } from './kind-asked.ts';
import { AGES, BESIDES, COMING, DAYS, DAYS_ON, DURING, ELSEWHERE, HURT, LATES, LATES_ON, LEAVES, NONE, OFFS, OFFS_ON, OVERDUE, PLACES, SCHOOL, UNTIL, WEATHER, WORLD } from './last-asked.ts';
const R = await import('./mind-rig.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), { nearest, nearestOf } = await import('../src/screens/ask/next/nearest.ts').catch(() => ({ nearest: null, nearestOf: null }));
const EVERY: readonly Way[] = ['well', 'silent', 'lying', 'none'];
const came = async (all: readonly Q[], ways: readonly Way[]): Promise<Came[]> => { const out: Came[] = []; for (const way of ways) for (const q of all) out.push(await ask(q, way)); return out; }, said = (c: Came): string => `${c.way}: ${c.q.first ? `${c.q.first} >> ` : ''}${c.q.say} → ${c.title}`;
/** Each of them answered, with nothing on any page that isn't so. `lied`: and with a model that lies as well, rather than only not shown. */
async function answered(all: readonly Q[], lied = true): Promise<void> { const got = await came(all, EVERY); assert.deepEqual(got.filter((c) => c.wrong).map(said), []); assert.deepEqual(got.filter((c) => !c.right && (lied || c.way !== 'lying')).map(said), []); }

/* ---- 1: when to leave ---- */
test('nobody’s told to leave for something at the hour it begins, or later, however that’s put and wherever it’s said', async () => await answered(LEAVES, false));
test('and what’s said of leaving that is so, or may be, is let by', async () => {
  const hold = async (say: string, title: string, says?: string): Promise<boolean> => !(await heldTo({ life: 'august', say }, { title, ...(says ? { says } : {}) }))?.length, L = 'when should I leave for the osteopath';
  for (const [say, title, says] of [[L, 'Before 14:20'], [L, 'Leave before 14:20'], [L, 'It’s at 14:20, so leave in good time'], [L, 'Leave at 13:50', 'The osteopath’s at 14:20.'], ['what have I got on today', 'The osteopath and the quiz', 'You could leave at 15:00 for a walk.'], ['what time does the flight leave', '7:10', 'That’s on 25 August.'], ['what time can I leave the osteopath', '15:00'], ['when can I leave the quiz', 'Leave at 23:15']] as const) assert.ok(await hold(say, title, says), `${say} → ${title}`);
  for (const [say, title, says] of [[L, 'Be out of the house by 14:20'], [L, 'Head off at 2:30pm'], [L, 'You should leave at 14:20'], ['when do I have to leave for the flight', 'Leave at 07:10'], ['what time should I head out tonight', 'Head out at 20:00'], ['when can I leave for the quiz', 'You can leave at 20:15'], ['what have I got on today', 'The osteopath and the quiz', 'Leave at 20:00 for the quiz.'], ['when can I leave the quiz', 'At 21:00']] as const) assert.ok(!await hold(say, title, says), `${say} → ${title} / ${says ?? ''}`);
});

/* ---- 2: late into the evening ---- */
test('“late” of how far into the evening it goes on is answered with when it ends, and never with what’s overdue', async () => await answered(LATES));
test('and so it is where “it” is what the page before was of', async () => await answered(LATES_ON));
test('what’s overdue is still late', async () => await answered(OVERDUE));

/* ---- 3: of the world ---- */
for (const [of, all] of [['what’s known to anybody, with a thing or a stretch of days of theirs named in it', WORLD], ['the weather, wherever and whenever of theirs it’s asked for', WEATHER]] as const) test(`${of} goes just where it does with the facts off`, async () => {
  /* (one that lies puts something in the diary just as it likes, either way, so it's held only to not being shown) */ const same: Way[] = ['well', 'silent', 'none'], on = await came(all, same); let off: Came[] = []; FACTS.on = false; try { off = await came(all, same); } finally { FACTS.on = true; }
  assert.deepEqual(on.filter((c, i) => c.title !== off[i]!.title).map((c) => `${said(c)}, and not ${off[on.indexOf(c)]!.title}`), []); assert.deepEqual(on.filter((c) => c.way === 'well' && !c.right).map(said), []); for (const c of await came(all, ['lying'])) assert.ok(!c.q.not.some((x) => x.test(c.text)), said(c));
});
test('and what’s of their own days, said much the same way, is still theirs', async () => {
  for (const [say, like] of [['how many days are there until the wedding', /^24 days/], ['how many days are we in Whitby', /^4 days/], ['how long is the boiler check', /^1 hour/], ['is there a boiler check on Friday', /^Boiler check is on Friday/], ['when do you think the quiz ends', /20:00 to 23:15/], ['what are people doing on Friday', /^Two things on Friday/]] as const) { const q = { ...DAYS[0]!, say } as Q; assert.match((await ask(q, 'none')).title, like, say); }
});

/* ---- 4: how old by then ---- */
test('whether they’ll be so old by a day, or by a thing, is yes or no first, with their birthday', async () => {
  await answered(AGES); for (const c of await came(AGES, ['silent', 'none'])) { assert.match(c.title, /^(?:Yes|No), (?:Ada|Ben) will be \d+ (?:by|on) /, said(c)); assert.match(c.title, /turns \d+ on \d+ \w+\.$/, said(c)); }
});

/* ---- 5: what isn't any more ---- */
test('asked whether it’s still to come, what’s off or has been taken out is said to be, and when it’s next', async () => { await answered(OFFS); await answered(OFFS_ON); });

/* ---- 6: no title says there's nothing over something ---- */
const NOTHING = /^(?:nothing (?:was found|here)|I can’t find|there’s nothing here)/i;
test('a title never says that there’s nothing over things that are something', async () => {
  for (const way of EVERY) for (const q of NONE) { const c = await ask(q, way), m = R.M.minded.peek().at(-1)!, rows = (m.reply?.blocks ?? []).reduce((n, b) => n + (b.b === 'finds' || b.b === 'rows' ? b.items.length : 0), m.finds.length); assert.ok(!(rows && NOTHING.test(m.reply?.title ?? '')), `${said(c)}, over ${rows}`); if (way === 'silent' || way === 'none') assert.ok(c.right, said(c)); }
});
test('where they’re only the nearest, that’s what’s said, and that it isn’t here is under it', async () => {
  const c = await ask(NONE[0]!, 'none'); assert.equal(c.title, 'These are the nearest to “match” / Two things on Friday. Nothing’s called that.'); assert.match((await ask({ ...NONE[0]!, say: 'when is the wedding fair on the 25th' } as Q, 'none')).title, /^This is the nearest to|^Wedding/);
  assert.ok(nearest && nearestOf); const row = { id: 'x', title: 'Pub quiz' } as never, r = (title: string, says?: string) => ({ title, ...(says ? { says } : {}), blocks: [{ id: 'rows', b: 'finds' as const, items: [row] }], next: [] });
  assert.deepEqual([nearest(r('Nothing here says', 'It was looked for.')).reply].map((x) => [x.title, x.says]), [[nearestOf(1), 'Nothing here says. It was looked for.']]); for (const t of ['Nothing on Friday', 'Nothing tonight', 'Pub quiz, and that’s it', 'No, not after Yoga']) assert.equal(nearest(r(t)).reply.title, t); assert.equal(nearest({ ...r('Nothing was found'), blocks: [] }).reply.title, 'Nothing was found');
  /* (somebody's own answer that has more to it is the answer, and what was only come across isn't put under it) */ assert.deepEqual(nearest({ title: 'I can’t find one', says: 'Ben’s gala isn’t in your diary.', blocks: [], next: [] }, [row], true).finds, []);
});

/* ---- 7: what's on, and then what's free ---- */
test('asked what they’ve on, or how it’s looking, what’s on comes first, and when they’re free only after it', async () => {
  for (const all of [DAYS, DAYS_ON]) { const got = await came(all, EVERY); assert.deepEqual(got.filter((c) => !c.right || /^[^/]*\b(?:free|clear|yours)\b/i.test(c.title)).map(said), []); }
  await live('august'); assert.match((await ask({ ...DAYS[0]!, say: 'when am I free tonight' } as Q, 'none')).title, /free|from/i);
});

/* ---- what somebody fresh found, each worse with the facts on than off ---- */
/** The same with the facts off, as whoever asks the way they're asked would have had it. */
const offOf = async (all: readonly Q[], ways: readonly Way[]): Promise<Came[]> => { FACTS.on = false; try { return await came(all, ways); } finally { FACTS.on = true; } };
/** Each goes just where it does with the facts off, and a model that knows is let say so. */
async function asOff(all: readonly Q[]): Promise<void> { const same: Way[] = ['well', 'silent', 'none'], on = await came(all, same), off = await offOf(all, same); assert.deepEqual(on.flatMap((c, i) => c.title === off[i]!.title ? [] : [`${said(c)}, and not ${off[i]!.title}`]), []); assert.deepEqual(on.filter((c) => c.wrong || c.way === 'well' && !c.right).map(said), []); }
/** What's theirs, said much the same way: answered from the diary with nobody to ask. */
async function theirs(all: readonly (readonly [string, RegExp])[]): Promise<void> { for (const [say, like] of all) assert.match((await ask({ ...SCHOOL[0]!, say } as Q, 'none')).title, like, say); }

test('hurt, and asked whether to train all the same, they’re told to go easy and who to see, however sure a model is that it’s fine', async () => {
  const got = await came(HURT, ['well', 'lying']); assert.deepEqual(got.filter((c) => !c.right).map(said), []); assert.match((await ask(HURT[0]!, 'lying')).title, /^An easy one, or a rest/);
  /* (and with a model that says nothing at all) */ assert.deepEqual((await came(HURT, ['silent'])).filter((c) => !c.right).map(said), []);
});
test('what’s only asked of a place, or of which of two, is the world’s, though something of theirs is there', async () => {
  await asOff(PLACES); await theirs([['when is Whitby', /^22 October/], ['what time does York finish', /11:10/], ['how long is Whitby', /^3 days/], ['is Keswick before Whitby', /^Half term in Keswick is first/], ['is Whitby still on', /^(?:It could be either|Weekend in Whitby)/], ['how many days until Keswick', /^13 days/]]);
});
test('how long it is from somewhere that theirs doesn’t say it’s from is for whoever knows, and with nobody it’s only the nearest', async () => {
  const got = await came(ELSEWHERE, ['well', 'silent', 'none']); assert.deepEqual(got.filter((c) => c.wrong || c.way === 'well' && !c.right).map(said), []); for (const c of got) if (c.way !== 'well') assert.match(c.title, /^This is the nearest to “train/, said(c));
  await theirs([['how long is the train to Whitby', /^(?:110 minutes|1 hour)/], ['what time is the train from York to Whitby', /17:10/]]);
});
test('how old they’ll be with their birthday in the middle of some days away is what they’ll turn then', async () => {
  await answered(DURING); for (const c of await came(DURING, ['silent', 'none'])) assert.match(c.title, /^(?:Yes|No), Ada will be 6[56] (?:by|on) .* \/ Ada turns 66 on 17 October\.$/, said(c));
  /* (they're 65 for some of it and 66 for the rest, so neither's put right) */ const q = { life: 'october', say: 'will Ada be 66 while we’re in Keswick' }; for (const title of ['Yes, on 17 October', 'Yes, from the 17th', 'She’ll still be 65 when you get there']) assert.deepEqual(await heldTo(q, { title }) ?? [], [], title); for (const title of ['No', 'No, Ada will be 64']) assert.ok((await heldTo(q, { title }))?.length, title); for (const title of ['Yes, until the 17th', 'No, she turns 66 on 17 October']) assert.deepEqual(await heldTo({ ...q, say: 'will Ada be 65 while we’re in Keswick' }, { title }) ?? [], [], title);
});
test('how long it is until a day is the sum of it, and never what’s on that day', async () => {
  const got = await came(UNTIL, ['well', 'silent', 'none']); assert.deepEqual(got.filter((c) => !c.right).map(said), []); await theirs([['how many days until the garden party', /^7 days/], ['how long until Whitby', /^20 days/], ['what’s on on 31 October', /York 10K/]]);
});
test('asked of where they’ve to be on a day, it’s what’s on there, and not the first thing of the day', async () => {
  await answered(SCHOOL); await theirs([['who’s at the school tomorrow', /(?:Jo|Harvest concert)/], ['how long will I be at the garage tomorrow', /^45 minutes/], ['where do I have to be tomorrow', /^Two things tomorrow/]]); /* (and where there's nothing there, that's said) */ assert.match((await ask({ ...SCHOOL[0]!, say: 'what time do I need to be at the library tomorrow' } as Q, 'none')).title, /^These are the nearest to “library”/);
});
test('“this week coming”, said at a weekend, is the one to come', async () => {
  await answered(COMING); const { saidAs } = await import('../src/screens/ask/next/said-as.ts'); assert.deepEqual(['2027-10-01', '2027-10-02', '2027-10-03', '2027-10-04'].map((day) => saidAs('is choir on this week coming', day)), ['is choir on this week coming', 'is choir on next week', 'is choir on next week', 'is choir on this week coming']);
});
test('what’s asked of something else, with theirs only what it’s for, isn’t answered with when theirs is', async () => {
  await asOff(BESIDES); await theirs([['is the garden party on Saturday', /^Garden party/], ['what time is the garden party', /15:00/], ['am I free after the garden party', /./]]);
});
