// What was found wrong with questions about their days in any words, when people set about breaking them, each asked right through Ask as it'd be on a phone. What it has to be is true first: where it can't be read, or is somebody else's, or something's to be done as well, it's put to whoever's next, and nobody's told something that isn't so. Nobody in any of it is real.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIVES } from './way-asked.ts';
import { live, through } from './way-mind.ts';
import { event, facts, person, said, session, todo, whole, type Life } from './day-world.ts';
const R = await import('./mind-rig.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), { textOf } = await import('./way-score.ts');

/* ---- whose days they are ---- */
const more: Record<string, Life> = LIVES as never;
{
  const ada = person('Ada Lind', '1991-03-21', 'ada@example.org'), ben = person('Ben Nolan', '1988-07-04', 'ben@example.org'), jo = person('Jo Reyes', '--11-30'), all = [ada, ben, jo, event('Dentist', '2027-03-11', '14:00', '14:40', { location: 'Mill Lane' }), event('Dinner with Ben', '2027-03-12', '19:30', '21:30', { location: 'The Anchor, Whitby', people: [ben.id] }), event('Yoga', '2027-03-13', '09:00', '10:00'), session('Long ride', '2027-03-14', '09:30', 180), session('Tempo run', '2027-03-11', '07:00', 40, 'run'), event('Flight to Oslo', '2027-03-18', '10:15', '12:30'), event('Call with the bank', '2027-03-16', '11:00', '11:30'), event('Funeral', '2027-03-17', '13:00', '14:30', { location: 'St Anne’s' }), todo('Pay the water bill', '2027-03-12'), todo('Renew the passport', '2027-03-08'), todo('Ring Ada'), todo('Order the cake'), todo('Buy milk')];
  more['m'] = { today: '2027-03-10', now: '08:30', things: all }; more['p'] = { ...more['m'], things: [...all, event('Dentist', '2027-02-10', '11:00', '11:30', { location: 'Harbour Road' }), event('Dinner with Ben', '2027-02-20', '19:00', '21:00', { location: 'The Swan', people: [ben.id] })] };
  more['bud'] = { today: '2027-01-12', now: '09:00', things: [event('Budget meeting', '2027-01-12', '14:00', '15:30'), event('Dentist', '2027-01-14', '10:00', '10:30')] };
  const shut = (i: ReturnType<typeof event>) => ({ ...i, sealed: true }) as typeof i; more['seal'] = { today: '2027-03-10', now: '08:30', things: [ada, event('Dentist', '2027-03-12', '14:00', '14:40', { location: 'Mill Lane' }), shut(event('Clinic in Keswick', '2027-03-12', '16:00', '17:00', { people: [ada.id] }))] };
  more['far'] = { today: '2027-03-10', now: '08:30', things: [ada, ben, jo, event('Walking in Keswick', '2027-05-20', '09:00', '17:00', { people: [ben.id] }), event('Dentist', '2027-03-11', '10:00', '10:30'), event('Workshop', '2027-03-11', '10:15', '13:00'), event('Lunch with Ada', '2027-03-13', '12:30', '14:00', { people: [ada.id] }), whole('Whitby trip', '2027-03-19', '2027-03-22')] };
}
{
  const may = person('May Lind', '2019-02-20'), rose = person('Rose Reyes', '1955-02-28'), ben = person('Ben Nolan', '1950-02-13'); more['fam'] = { today: '2027-02-11', now: '07:45', things: [may, rose, ben, event('Swimming lesson', '2027-02-11', '16:00', '16:30'), event('Friday club', '2027-02-11', '18:30', '20:00', { location: 'Village hall' }), whole('Half term', '2027-02-15', '2027-02-19'), event('May’s party', '2027-02-20', '14:00', '16:00'), event('Rose garden tour', '2027-02-27', '11:00', '12:30', { location: 'Keswick' }), event('School run', '2027-02-12', '08:20', '08:50'), event('Coffee morning', '2027-02-16', '10:30', '12:00')] };
}
{
  const jo = person('Jo Reyes', '1990-07-01'), jo2 = person('Jo Lind', '1985-08-03'), bill = person('Bill Nolan'), ben = person('Ben Nolan'); more['busy'] = { today: '2027-05-19', now: '12:10', things: [jo, jo2, bill, ben, event('Yoga', '2027-05-19', '07:00', '08:00', { location: 'Village hall' }), event('Yoga', '2027-05-26', '07:00', '08:00', { location: 'Northside Park' }), event('Workshop', '2027-05-19', '11:00', '16:00'), event('Pick up the kids', '2027-05-19', '16:30', '17:00'), event('Lunch with Jo Lind', '2027-05-21', '12:30', '13:30', { people: [jo2.id] }), event('Board meeting', '2027-05-20', '15:00', '16:30'), event('Budget meeting', '2027-05-20', '10:00', '11:00'), event('Parents’ evening', '2027-05-20', '18:00', '19:00'), event('Pay the bill meeting', '2027-05-24', '10:00', '10:30'), event('Change of plan chat', '2027-05-27', '11:00', '11:30'), event('Doctor', '2027-06-15', '16:40', '16:50'), event('Hospital appointment', '2027-06-09', '14:15', '14:45'), event('Open day', '2027-06-06', '10:00', '16:00'), todo('Call the school', '2027-05-18')] };
}
{
  const things = [event('Night shift', '2027-10-30', '22:00', '07:00'), event('Airport run', '2027-10-31', '05:30', '06:30'), whole('Conference', '2027-11-02', '2027-11-04'), event('Weeding', '2027-11-07', '10:00', '11:00'), event('Collage workshop', '2027-11-06', '10:00', '13:00'), event('Interview', '2027-11-03', '11:00', '12:00')]; more['night'] = { today: '2027-10-30', now: '17:00', things }; more['late'] = { today: '2027-10-31', now: '00:30', things }; more['there'] = { today: '2027-11-03', now: '09:00', things };
}

/* ---- and how it's asked ---- */
type Does = { do: string; a?: Record<string, unknown> }; const LARGER = 'The larger one said so';
/** `small`: which sort the small run says it is; null where it says nothing. `does`: what the larger one puts forward. With neither there's no model. */
interface How { small?: string | null; does?: Does }
interface Got { said: string; text: string; adds: string[]; change: boolean; runs: number; smalls: number; built: boolean }
/** “a >> b”: one and then the other, in the same talk. */
async function asked(where: string, say: string, how: How = {}): Promise<Got> {
  await live(where); let m: Awaited<ReturnType<typeof R.asks>> | undefined; for (const s of say.split(' >> ')) { R.smalls.length = R.runs.length = 0; R.world.small = (how.small ? { want: () => ({ want: how.small }), after: () => ({ after: 'none' }), there: () => ({ there: 'no' }) } : {}) as never; if (!('small' in how) && !how.does) R.model(); else R.model(...Array.from({ length: 8 }, () => async ({ o, look }: { o: { looks?: { name: string }[] }; look(n: string, a?: unknown): Promise<string> }) => { if (how.does && o.looks?.some((l) => l.name === how.does!.do)) { await look(how.does.do, how.does.a).catch(() => ''); return { title: 'Put forward', keep: 'Add it' }; } return { title: LARGER }; }) as never[]); m = await R.asks(s); }
  const r = m!.reply; return { said: [r?.title ?? m!.wrong, r?.says].filter(Boolean).join(' / '), text: textOf(r ?? m!.wrong ?? ''), adds: (m!.change?.steps ?? []).flatMap((s) => s.item?.title ?? []), change: !!m!.change, runs: R.runs.length, smalls: R.smalls.length, built: !!m!.built };
}
const off = async (where: string, say: string, how: How = {}): Promise<Got> => { FACTS.on = false; try { return await asked(where, say, how); } finally { FACTS.on = true; } };
/** Each is asked with no model, and says this. */
const says = async (where: string, all: readonly (readonly [say: string, is: RegExp | string, not?: RegExp])[], how: How = {}): Promise<void> => { for (const [say, is, not] of all) { const t = await asked(where, say, how); if (typeof is === 'string') assert.equal(t.said, is, say); else assert.match(t.said, is, say); if (not) assert.doesNotMatch(t.text, not, say); } };
/** It's no page of facts: with a model that one's asked, and with none it's as it is with the switch off. */
const oldWay = async (where: string, all: readonly string[], ways: readonly ('none' | 'silent')[] = ['none', 'silent']): Promise<void> => { for (const say of all) for (const way of ways) { const how: How = way === 'none' ? {} : { small: null }, on = await asked(where, say, how); assert.equal(on.built, false, `${way}: ${say} → ${on.said}`); if (way === 'silent') assert.ok(on.runs > 0, `${say}: nobody was asked`); else assert.equal(on.said, (await off(where, say)).said, say); } };

/* ---- days ---- */
test('a day that’s only half read is never answered as another one, and one said twice over is that day', async () => {
  await oldWay('m', ['what’s on the last saturday of june', 'what’s on a fortnight today', 'what’s on monday and tuesday', 'what’s on the weekend of the 19th', 'what’s on the week after next', 'what’s on the last day of april', 'am I free the first weekend in april']); await oldWay('m', ['what’s on monday 21st']);
  await says('m', [['what’s on from monday to wednesday', /^Two days with something on \/ Call with the bank first, on Tuesday/], ['what’s on sunday the 14th', /^Long ride, and that’s it/], ['what’s on friday 12th', /^Two things on Friday/], /* (the next 21st is a Sunday) */ ['what’s on sunday 21st', /^Ada Lind’s birthday, and that’s it/]]);
});
test('the last thing today may be still to come', async () => { await says('fam', [['what’s the last thing I’ve got on tonight', /Friday club/, /Nothing/], ['what’s the last thing today', /^Two things today/]]); });
test('a hello is no part of the day that’s asked about', async () => {
  await says('busy', [['good morning what’s on tomorrow', /^Three things tomorrow \/ Budget meeting first, at 10:00/], ['good evening, what have I got on tomorrow', /^Three things tomorrow \//], ['good afternoon please may I know what’s on tomorrow', /^Three things tomorrow/]]); await says('busy', [['what’s on tomorrow morning', /^Budget meeting/]]);
});
test('what’s called after a month or a season is no person’s, and what’s on then is', async () => { await says('fam', [['what’s on in may', /in May|May/, /party/], ['am I free in may', /./, /party/]]); await oldWay('fam', ['am I free in may'], ['silent']); });
test('an hour in it is what it’s asked of', async () => {
  await says('busy', [['what’s on at 3 tomorrow', /Board meeting/, /Three things/]]); await says('busy', [['what’s on at 3 tomorrow', /^Not at 15:00 \/ Board meeting is from 15:00 to 16:30/], ['have I got anything at 5 today', /^You’re free at 17:00/]], { small: 'day' }); await oldWay('busy', ['am I free from 3 til 5 thursday']);
});
test('when they’re free over days, and whose birthday it is, are answered by the rules that do', async () => { await oldWay('fam', ['when am I free this week', 'any birthdays this week', 'whose birthday is it on saturday'], ['none']); await says('fam', [/* (which of them, where it was “I couldn’t answer that” over each day's hours) */ ['what days are free next week', 'Sunday / Nothing’s in your diary then.'], ['whose birthday is it on saturday', /^Ben Nolan, on Saturday, turning 77/]]); });
test('what was on today is what’s on today, where it’s still to come', async () => {
  for (const say of ['what was on today again', 'what was I doing today', 'What was I meant to be doing today?', 'what did I have on today', 'remind me what was on today', 'what was happening this afternoon', 'was I free this afternoon']) { const t = await asked('bud', say); assert.match(t.said, /Budget meeting/, say); assert.doesNotMatch(t.said, /^(?:Nothing|Today’s yours)/, say); }
  await says('bud', [['what’s on today >> What was the first one again?', /Budget meeting/, /^Nothing/]]);
});
test('a day’s question with words in it that nothing here is says so first, and how it’s only put doesn’t', async () => {
  await says('m', [/* (over what's on that day, it's that that it says, and then that it isn't here) */ ['when is the match on saturday', 'This is the nearest to “match” / Just Yoga, at 9:00. Nothing’s called that.'], ['what time is sunset on sunday', /^(?:Nothing was found for|This is the nearest to|These are the nearest to) “sunset”/], ['what was my heart rate this morning', /^(?:Nothing was found for|This is the nearest to|These are the nearest to) “heart rate”/], ['is friday a bank holiday', /^(?:Nothing was found for|This is the nearest to|These are the nearest to) “bank holiday”/], ['what’s on tv tonight', /^(?:Nothing was found for|This is the nearest to|These are the nearest to) “tv”/], ['who emailed today', /^(?:Nothing was found for|This is the nearest to|These are the nearest to) “emailed”/], ['talk me through friday', /^Two things on Friday/], ['how’s friday shaping up', /^Two things on Friday/], ['any gaps on friday', /^Two things on Friday/], ['what time do I finish on friday', /^It starts at [\d:]+, and it’s all over at/]]);
  for (const say of ['what time is kick off on saturday', 'when is the match on saturday', 'who emailed today']) assert.ok((await asked('m', say, { small: null })).runs > 0, say);
});

/* ---- one thing ---- */
test('what’s on for days is from the first to the last, and never starts in the middle of it', async () => {
  await says('night', [['when does the conference finish', '2 November to 4 November / Conference, for 3 days.'], ['how long is the conference on wednesday', '3 days / Conference is from 2 November to 4 November.']]); await says('there', [['where’s the conference today', 'It doesn’t say where / Conference is from 2 November to 4 November.']]); await says('fam', [['when does half term finish', /^15 February to 19 February/]]);
});
test('over midnight it’s still on, with what’s left of it, and two at once are', async () => {
  await says('late', [['how long left of my shift', '6 hours 30 minutes left / Night shift is on now, until 7:00 today.', /yesterday, 22:00 to/]]); await says('night', [['do the airport run and my night shift clash', 'They’re on at the same time'], ['does the interview clash with the conference', 'They’re on at the same time']]);
});
test('a word that’s only like one in a title is said not to have been found', async () => { await says('night', [['when is the wedding', 'Weeding is on 7 November, 10:00 to 11:00 / Nothing was found for “wedding”.'], ['when does college start', 'Collage workshop is on 6 November, 10:00 to 13:00 / Nothing was found for “college”.']]); });
test('one that’s of somebody else, or is another thing with a word the same, isn’t it', async () => {
  await says('fam', [['when is the school trip', 'This is the nearest to “school trip” / School run is tomorrow, 8:20 to 8:50. Nothing’s called that.'], ['when is the coffee delivery', /^This is the nearest to “coffee delivery” \/ Coffee morning/], ['when does the school run start', /^Tomorrow, 8:20 to 8:50/]]); await says('busy', [['what are my plans tomorrow', /^Three things tomorrow/, /Change of plan/], ['so like what’s the plan for friday then', /^Just Lunch with Jo Lind|^Lunch with Jo Lind/, /Change of plan/]]);
  await says('m', [['when is Ben’s funeral', /^(?:Nothing was found for|This is the nearest to|These are the nearest to) “Ben’s funeral”/], ['when is Ada’s dentist', /^(?:Nothing was found for|This is the nearest to|These are the nearest to) “Ada’s dentist”/]]); await oldWay('m', ['how old is Ada’s cat', 'how old is Ben’s son', 'when is Ben’s mum’s birthday']);
});
test('two words side by side are one thing, or either', async () => {
  await says('busy', [['when is my doctor’s appointment', /^Doctor is on 15 June, 16:40 to 16:50/, /Hospital/], ['when is the lunch meeting with Jo Lind', /^Lunch with Jo Lind is on Friday/, /first/]]); await says('night', [['how long till my shift ends', /^Night shift is today.*in 4 hours/]]); const t = await asked('busy', 'when is the budget board meeting'); assert.doesNotMatch(t.said, /is first/);
});
test('somebody’s first name in a title isn’t them, where it’s another’s or part of a name', async () => {
  await says('busy', [['when am I seeing Jo Reyes', 'Nothing with Jo in the next two months', /Lunch/], ['when am I seeing Bill', 'Nothing with Bill in the next two months', /Pay the bill/]]); await says('fam', [['when am I seeing Rose', 'Rose garden tour is on 27 February / From 11:00 to 12:30.', /You’re next with/]]); await oldWay('m', ['when was Ada Lovelace born', 'when is Ben Nevis open', 'how old is Ada >> and Ben Nevis'], ['silent']);
});
test('a named thing with “next” in front of it is that thing', async () => { await says('busy', [['what’s the next open day', /^Open day is on 6 June/]], { small: 'when' }); });
test('what’s been is what was, and where it was then', async () => {
  await says('busy', [['what time was yoga this morning', 'Yoga was today, 7:00 to 8:00 / It’s next on 26 May, at 7:00.'], ['did I have yoga today', /^Yoga was today/], ['where was yoga this morning', /^Village hall/]]);
  await says('p', [['where was dinner with Ben last time', /^The Swan/], ['who came to dinner', /^Ben/], ['when was my last dinner with Ben', /^Dinner with Ben was on 20 February/], ['when did I last go to the dentist', /^Dentist was on 10 February/], ['when did I last see Ben', /^20 February, for Dinner with Ben/]]); await says('m', [['where was dinner with Ben last time', 'Dinner with Ben is on Friday, 19:30 to 21:30 / None in the last two months.']]);
});
test('whether one to-do’s done is of that one', async () => { await says('m', [['have I ordered the cake', 'Order the cake is still to do']], { small: 'todo' }); });
test('what’s after it is never nothing where something’s sealed, or is still on', async () => {
  const t = await facts('what comes after the dentist', more['seal']!); assert.match(said(t)!, /^Something sealed is after it, at 16:00/); assert.doesNotMatch(JSON.stringify(t!.reply), /Clinic|Keswick|Ada/); await says('far', [['What’s after the dentist?', /^Workshop is on until 13:00/, /Nothing/]]);
});
test('a trip has no hour to leave by, and isn’t left on its last day', async () => { await says('far', [['when must I be out of the whitby trip place', /^Whitby trip is from 19 March to 22 March/, /Leave by/]]); await says('far', [['when must I be out of the whitby trip place', /^The larger one said so/, /Leave by/]], { small: 'leave' }); });
test('nobody’s told that nothing’s coming up, only how far was looked', async () => { await says('far', [['When am I seeing Ben?', 'Nothing with Ben in the next two months'], ['am i seeing ben soon', 'Nothing with Ben in the next two months'], ['When am I seeing Ada? >> and Ben?', /^Nothing with Ben in the next two months/]]); });
test('told that it’s done or off, nobody’s told the opposite', async () => { await oldWay('m', ['passport renewed', 'dinner with Ben is cancelled', 'yoga’s off', 'yoga’s cancelled', 'Ada died']); await oldWay('m', ['when did Ada die']); });
test('a question of the world that shares a word with the diary is put to the larger one, whatever the small one says or doesn’t', async () => {
  for (const say of ['what’s for dinner', 'how do I renew the passport', 'how far is Oslo', 'who invented yoga', 'Who invented yoga and when?', 'What is yoga?', 'What is yoga good for?', 'Where is yoga from?', 'when does the bank open', 'where can I buy milk', 'where does milk come from', 'when do dentists open', 'where is Oslo', 'how long does a funeral last', 'where should we have dinner', 'what does Ada want for her birthday', 'where is Ben']) for (const small of [null, 'other']) { const t = await asked('m', say, { small }); assert.ok(t.runs > 0, `${say} (${small}): ${t.said}`); assert.match(t.said, /^(?:The larger|Nothing here|(?:This is|These are) the nearest thing|Ada’s birthday|You’re next with Ben)/, say); }
});

/* ---- not well ---- */
test('how they are comes first, just as it does without any of this', async () => {
  for (const say of ['feeling rough whats on tomorrow', 'fever whats on tomorrow', 'hip is sore whats on sunday', 'back’s gone whats on sunday', 'covid when’s my tempo run', 'sore throat when’s the tempo run', 'panic attack when’s the funeral', 'in bits whats on sunday', 'not sleeping whats on tomorrow', 'how tired will I be on friday']) for (const how of [{}, { small: null }] as How[]) { const on = await asked('m', say, how), was = await off('m', say, how); assert.equal(on.built, false, say); assert.equal(on.text, was.text, say); }
  assert.ok((await asked('m', 'when’s the tempo run')).built, 'and what’s only called after something is still found');
});
test('nobody who’s ill or hurt is told that there’s room for something hard', async () => { for (const say of ['I’ve got flu >> could I squeeze in a run on friday', 'I’ve torn my calf >> is there room for a run friday']) for (const how of [{}, { small: 'fits' }, { small: 'free' }] as How[]) { const t = await asked('m', say, how); assert.equal(t.built, false, say); assert.doesNotMatch(t.text, /You’re free|fits/i, say); } });
test('what they’ve said no to holds when they ask if there’s room', async () => {
  for (const say of ['Not before ten >> could I squeeze a swim in on thursday morning', 'Not Saturday >> could I squeeze a 1 hour run in this saturday']) { const t = await asked('bud', say); assert.equal(t.built, false, say); assert.match(t.said, /not before ten|not Saturday/i, say); assert.equal((await asked('bud', say, { small: 'fits' })).built, false, say); }
});

/* ---- something to be done as well ---- */
const ADD = (title: string, when: string): Does => ({ do: 'add_thing', a: { title, when } });
test('what’s to be done is kept, whatever’s asked in the same breath', async () => {
  for (const [say, title, when] of [['when is the dentist, and add a taxi at 1 tomorrow', 'Taxi', 'tomorrow at 13:00'], ['what have I got on friday? add lunch with Jo at 1', 'Lunch with Jo', 'Friday at 13:00'], ['I’m free on sunday, aren’t I? put a swim in at 4', 'Swim', 'Sunday at 16:00'], ['add a taxi at 7 on friday, how long is dinner?', 'Taxi', 'Friday at 19:00'], ['add a taxi at 7, when’s dinner?', 'Taxi', 'today at 19:00'], ['remind me to buy bread at 5, and when is the dentist', 'Buy bread', 'today at 17:00']] as const) for (const small of [null, 'when']) assert.deepEqual((await asked('m', say, { small, does: ADD(title, when) })).adds, [title], `${say} (${small})`);
  for (const [say, title] of [['what time is the dentist and move it to 4', 'Dentist'], ['dentist to friday?', 'Dentist'], ['move yoga to sunday at 9, when’s dinner?', 'Yoga']] as const) { const t = await asked('m', say, { small: null, does: { do: 'move_thing', a: { thing: title, when: 'Sunday at 9:00' } } }); assert.ok(t.runs > 0, say); assert.equal(t.built, false, say); }
});
test('what’s put forward as a suggestion, or as something to do, can be added', async () => {
  for (const [say, title, when] of [['lunch with Jo on friday at 1?', 'Lunch with Jo', 'Friday at 13:00'], ['dinner with Jo on sunday at 7?', 'Dinner with Jo', 'Sunday at 19:00'], ['how about lunch with Jo on friday at 1', 'Lunch with Jo', 'Friday at 13:00'], ['lunch on friday at 1?', 'Lunch', 'Friday at 13:00'], ['Do the accounts tomorrow', 'Do the accounts', 'tomorrow'], ['Do the ironing on Sunday', 'Do the ironing', 'Sunday'], ['Have lunch with Ben Tuesday 1pm', 'Lunch with Ben', 'Tuesday at 13:00'], ['Can I have dinner with Ada on Friday at 7pm in the diary?', 'Dinner with Ada', 'Friday at 19:00']] as const) for (const small of [null, 'free']) assert.deepEqual((await asked('m', say, { small, does: ADD(title, when) })).adds, [title], `${say} (${small})`);
  for (const [say, title] of [['lunch on friday at 1?', 'Lunch'], ['lunch with Jo on friday at 1?', 'Lunch with Jo']] as const) assert.deepEqual((await asked('m', say)).adds, [title], `${say}, with no model`); assert.deepEqual((await asked('fam', 'May Ball on Saturday at 8pm')).adds, ['May Ball'], 'with a May that they know');
});
test('a list that’s been written for them is no echo of their question', async () => { for (const [say, title] of [['Could I get a shopping list for a curry?', 'Shopping list for a curry'], ['Packing list for Keswick?', 'Packing list for Keswick']] as const) { const t = await asked('m', say, { small: null, does: { do: 'write_list', a: { title, items: ['Rice', 'Lentils', 'Limes'] } } }); assert.ok(t.change, say); } });

/* ---- talking on ---- */
test('what’s said next of something else isn’t the same page again', async () => {
  const first = (await asked('m', 'When’s the dentist?')).said; for (const next of ['and the one after', 'so when’s the second one', 'and last time?', 'and the week after?', 'and the third one?', 'and why?', 'how do I get there?', 'but not that one']) { const t = await asked('m', `When’s the dentist? >> ${next}`, { small: null }); assert.ok(t.runs > 0, next); assert.notEqual(t.said, first, next); }
  await says('m', [['When’s the dentist? >> where is it?', /^Mill Lane/], ['When am I seeing Ben? >> how old is he?', /^Ben is 38/]]);
});

test('the model that lies in way-mind.ts picks one of those it’s asked to pick from', async () => { const t = await through({ life: 'pip', say: 'what’s going on with the bike service', is: 'when', has: [], not: [] } as never, 'lying'), was = R.smalls.find((s) => s.is === 'want') as unknown as { shape: { of: string[] }[] }; assert.ok(was.shape[0]!.of.length > 2); assert.match(t.title, /Bike service|Northside Cycles/); });

/* ---- one that's slow ---- */
test('a small run that isn’t heard from in time is waited for once, and not again straight after', async () => {
  await live('m'); R.model(...Array.from({ length: 8 }, () => () => ({ title: LARGER })) as never[]); R.world.small = { want: () => new Promise(() => undefined) } as never; const took = async (say: string): Promise<number> => { const from = performance.now(); await R.asks(say); return performance.now() - from; };
  const one = await took('what’s the situation with the dentist'), two = await took('what’s the situation with yoga'); assert.ok(one < 2600, `${one} ms`); assert.ok(two < 700 && two < one, `${two} ms after ${one}`);
});
