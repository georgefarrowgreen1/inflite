// What people found wrong when they tried to break Ask's answers about a day, each held to what it is now (app/src/screens/ask/next/): letters that don't say when somebody's coming, things that go on past midnight or for days, parts of a trip, birthdays, what's been, a model that picks the wrong one, and what couldn't be looked at. Null: facts have nothing to say, so it goes as it would have. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { clockAt } from './how-clock.ts'; import type { Run } from '../src/screens/ask/mind/types.ts'; import type { Life } from './day-world.ts';
const W = await import('./day-world.ts'), { event, whole, session, todo, person, facts, said } = W;
const T = '2027-01-12', H = '2027-01-14', F = '2027-01-15', S = '2027-01-16', LONG = 'Ada’s coming on Saturday. Can I still get my long ride in?', CAN = 'Can I still get my long ride in on Saturday?';
const ada = person('Ada Lind', undefined, 'ada@example.org'), ben = person('Ben Nolan'), jo = person('Jo Reyes', '1989-02-03'), ride = () => session('Long ride', S, '09:30', 180), easy = () => session('Easy run', H, '18:00', 40, 'run'), dentist = () => event('Dentist', H, '10:00', '10:30', { location: '9 Mill Lane, Whitby' });
const mail = (...all: [string, string][]): Life['mail'] => all.map(([text, day]) => ({ who: 'Ada Lind', address: 'ada@example.org', subject: 'The weekend', text, at: W.at(day, '18:00') }));
type Says = Record<string, unknown>; const model = (says: Says) => ({ size: 'large' as const, asked: [] as Run[], says: Object.fromEntries(Object.entries(says).map(([k, v]) => [k, () => v])) }), YES = { there: { there: 'yes' } }, NO = { there: { there: 'no' } }, GETS = 'I’m on the one that gets in at 11:32 on Saturday.';
/** What's asked, of what, and what's said: `GOLD` on the end where a change is put forward. */
type Row = [string, Life, string | null, Says?];
const all = async (rows: Row[]): Promise<void> => { for (const [q, l, is, says] of rows) { const t = await facts(q, l, says ? { model: model(says) } : {}), got = t && `${said(t)}${t.change ? ' GOLD' : ''}`; assert.equal(got, is, `${q} ${JSON.stringify(says ?? '')}`); } };
const MAYBE = 'Be out by 7:30, to be there for 11:32 / Ada’s email says 11:32, so check that’s when they’re coming.';

test('a time in a letter is when somebody’s coming only where whoever’s read it says so', async () => {
  const of = (...m: [string, string][]): Life => ({ things: [ride(), ada], mail: mail(...m) }); await all([
    [LONG, of([GETS, '2027-01-11']), 'Yes, if you’re out by 7:30 / Ada’s email says 11:32. GOLD', YES],
    // (nobody to say: it's what the letter says, and nothing's put forward)
    [LONG, of([GETS, '2027-01-11']), MAYBE], [LONG, of([GETS, '2027-01-11']), MAYBE, { there: null }], [LONG, of([GETS, '2027-01-11']), MAYBE, { there: { there: 'unsure' } }], [LONG, of([GETS, '2027-01-11']), MAYBE, { there: { there: 'perhaps' } }],
    // (it's the time of something else, or they've called it off)
    [LONG, of(['I can’t make the 11:32 any more, so I’m not coming on Saturday.', '2027-01-11']), null, NO], [LONG, of(['My train leaves London at 9:05 on Saturday.', '2027-01-11']), null, NO],
    // (which half of the day, or which of two)
    [LONG, of(['I’ll be with you by 5 on Saturday. Ring me at 6.', '2027-01-11']), null, YES], [LONG, of(['I’ll be with you at 6 on Saturday.', '2027-01-11']), null, YES], [LONG, of(['Between 10 and 11:32 on Saturday.', '2027-01-11']), null, YES],
  ]);
});
test('where they’ve written again since, nothing’s put forward on the strength of the one before', async () => {
  for (const m of [[['Sorry, I can’t come after all.', '2027-01-11'], [GETS, '2027-01-10']], [[GETS, '2027-01-10'], ['Sorry, I can’t come after all.', '2027-01-11']]] as [string, string][][]) { const l = (): Life => ({ things: [ride(), ada], mail: mail(...m) }); await all([[LONG, l(), null], [LONG, l(), null, { there: null }], [LONG, l(), null, NO], [LONG, l(), MAYBE, YES]]); }
  const seen = model(YES); await facts(LONG, { things: [ride(), ada], mail: mail(['Sorry, I can’t come after all.', '2027-01-11'], [GETS, '2027-01-10']) }, { model: seen }); assert.match(seen.asked.find((o) => o.shape?.[0]?.name === 'there')!.text, /can’t come after all/, 'and whoever’s asked is shown them both');
});
test('what goes on past midnight is there until it’s over, with a connection or without', async () => {
  const night = () => event('Night shift', F, '22:00', '10:30'), late = () => event('Late shift', F, '22:00', '02:00'); for (const offline of [false, true]) await all([
    [CAN, { offline, things: [ride(), night()] }, 'After Night shift, from 10:30 GOLD'], ['Can I fit a 1 hour swim in on Saturday?', { offline, things: [night()] }, 'Yes, from 10:30'], ['Am I free on Saturday?', { offline, things: [night()] }, 'Yes, from 10:30'],
    ['Am I free on Saturday?', { offline, things: [late()] }, 'Saturday’s yours'], ['How long is the night shift?', { offline, things: [night()] }, '12 hours 30 minutes / From 22:00 on Friday, to 10:30 on Saturday.'], ['When does the night shift finish?', { offline, things: [night()] }, 'Friday, 22:00 to 10:30 on Saturday'],
  ]);
  const t = await facts('What’s on on Saturday?', { things: [late(), event('Choir', S, '18:00', '19:00')] }); assert.match(JSON.stringify(t!.reply!.blocks), /Saturday, until 02:00/);
});
test('away for days, nobody’s told yes: nor that a day of it is free, and a part of it is answered as itself', async () => {
  const away = () => whole('Keswick with Jo', S, '2027-01-17'), trip = () => whole('Lisbon trip', F, '2027-01-18'), tram = () => event('Tram tour', S, '14:00', '16:00'); await all([
    [CAN, { things: [ride(), away()] }, null], [LONG, { things: [ride(), ada, away()], mail: mail([GETS, '2027-01-11']) }, null, YES], ['Am I free on Saturday?', { things: [trip()] }, 'Lisbon trip is on all day / There’s nothing else on.'],
    ['When’s the tram tour?', { things: [trip(), tram()] }, 'Saturday, 14:00 to 16:00'], ['What’s next?', { things: [whole('Holiday', '2027-01-10', '2027-01-14'), dentist()] }, 'Dentist at 10:00, on Thursday / At 9 Mill Lane.'],
  ]);
});
test('a birthday isn’t seeing somebody, nor a day that’s taken, and nor is a to-do with their name in it', async () => all([
  ['Am I free on 3 February at 15:00?', { things: [jo] }, 'Yes, you’re free at 15:00'], ['Am I free on 3 February?', { things: [jo] }, '3 February’s yours'], ['When am I seeing Jo?', { things: [jo] }, 'Nothing with Jo in the next two months'], ['How long until my birthday?', { things: [jo] }, null], ['When’s Jo’s birthday?', { things: [jo] }, '3 February / 22 days to go, turning 38.'],
  ['When am I seeing Ben?', { things: [ben, todo('Ring Ben', '2027-01-11'), event('Lunch with Ben', '2027-01-18', '12:30', '13:30')] }, 'Monday, for Lunch with Ben / From 12:30 to 13:30.'], ['When am I seeing Ben?', { things: [ben, todo('Ring Ben', '2027-01-11')] }, 'Nothing with Ben in the next two months'],
]));
test('free is by what’s there: early, late, and after the part that was asked about', async () => all([
  ['Am I free on Thursday?', { things: [event('Dentist', H, '06:00', '06:45')] }, 'Free from 7:00'], ['Am I free on Thursday?', { before: '09:00', things: [event('Dentist', H, '08:00', '09:00')] }, 'Free from 9:00'], ['Am I free on Thursday?', { things: [event('Radio', H, '21:45', '22:30')] }, 'Free until 21:45 / Radio is at 21:45.'],
  ['Can I fit an hour’s run in on Saturday afternoon?', { things: [event('Choir', S, '18:00', '21:00')] }, 'Yes, Saturday afternoon’s clear'], ['Can I fit an hour’s run in on Saturday?', { things: [event('Radio', S, '21:45', '22:30')] }, 'Yes, Saturday’s clear'],
  ['Am I free on Thursday?', { things: [dentist(), event('Planning', H, '13:00', '17:00')] }, 'Partly / You’re free 7:00 to 10:00, 10:30 to 13:00 and from 17:00.'],
]));
test('a new one isn’t the one that’s planned, and is as long as they said', async () => all([
  ['Can I fit a 2 hour run in on Thursday?', { things: [easy()] }, 'Yes, if you’re out by 15:30 / Easy run is at 18:00.'], ['Can I fit another run in on Thursday?', { things: [easy()] }, 'Yes, if you’re out by 16:45 / Easy run is at 18:00.'], ['Can I fit my long ride in on Sunday?', { things: [ride()] }, null],
]));
test('a model that picks the wrong one is never what makes a figure, or a yes', async () => {
  const known = ['The dog needs walking for 5 minutes before bed', 'My nan lives 90 minutes away'], wrong = { after: { after: 'k1', way: 'k2' } }, fits = { want: { want: 'fits' } }, both = [ride(), event('Dentist', S, '14:00', '14:30')]; await all([
    ['When must I leave for the dentist?', { things: [dentist()], known }, 'Dentist’s at 10:00 / InFlite doesn’t know how long it takes to get there.', wrong], [LONG, { things: [ride(), ada], mail: mail([GETS, '2027-01-11']), known }, 'Yes, if you’re out by 7:30 / Ada’s email says 11:32. GOLD', { ...YES, ...wrong }],
    ['Is the dentist before my long ride?', { things: both }, '90 minutes between them / Long ride is at 9:30, and Dentist at 14:00.', fits], ['Can I skip my long ride on Saturday?', { things: both }, null, fits], ['Should I do my long ride on Saturday?', { things: both }, null, fits],
  ]);
});
test('nobody’s told when to leave by a time that nobody knows, and both reminders are there', async () => {
  for (const [q, thing, is] of [['When must I leave for the flight?', event('Flight to Oslo', '2027-01-25', '06:40', null, { location: 'Edinburgh Airport' }), 'Flight to Oslo’s at 6:40 / InFlite doesn’t know how long it takes to get there.'], ['When must I leave for choir?', event('Choir', '2027-01-17', '19:00', '20:30'), 'Choir’s at 19:00 / It doesn’t say where that is.']] as const) { const t = await facts(q, { things: [thing] }); assert.equal(said(t), is); assert.equal((t!.reply!.next ?? []).filter((x) => /^Remind me to leave for/.test(x)).length, 2, q); }
});
test('what’s been is said as what was there, and never as still to come', async () => all([
  ['What did I do yesterday?', { things: [event('Walk', '2027-01-11', '10:00', '11:00')] }, 'Just Walk, at 10:00'], ['What did I do on Sunday?', { things: [event('Walk', '2027-01-10', '07:00', '08:00'), event('Lunch', '2027-01-10', '12:00', '13:00')] }, 'Two things on 10 January'], ['What did I do today?', { now: '16:00', things: [event('Walk', T, '10:00', '11:00'), event('Choir', T, '19:00', '20:00')] }, 'Walk, and that’s it'],
]));
test('there being more than one is said, a question with two parts isn’t half answered, and weeks are weeks', async () => {
  const two = [event('School run', F, '08:15', '08:45'), event('School run', F, '15:00', '15:30')]; await all([['When’s the school run?', { things: two }, 'Friday, 8:15 to 8:45 / That’s the soonest. There are others.'], ['When’s the dentist and where is it?', { things: [dentist()] }, 'Dentist is on Thursday, 10:00 to 10:30 / At 9 Mill Lane, Whitby.'], ['How many weeks until the Whitby trip?', { things: [whole('Whitby trip', '2027-01-29', '2027-01-31')] }, '2 weeks and 3 days to go / Friday 29 January.']]);
  const t = await facts('When’s the school run?', { things: two }); assert.equal(t!.reply!.blocks.flatMap((b) => b.b === 'finds' ? b.items : []).length, 2);
});

/* ---- right through Ask ---- */
const made = await import('./facts-off-asked.ts'), R = await import('./mind-rig.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), { world } = R, /** Fitness has them down as ill */ breakOf = () => R.route('breaks.set', { params: { id: `brk_${'0'.repeat(19)}1` }, body: { revision: 0, kind: 'ill', from: '2027-01-11', to: '2027-01-20' } } as never);
const put = (m: Awaited<ReturnType<typeof R.asks>>): string => [m.reply?.title ?? m.wrong, m.reply?.says].filter(Boolean).join(' / ');
test('another length is another sum: it’s over later, and if that’s too late it says so', async () => {
  FACTS.on = true; for (const [say, title, hours] of [['Make it four hours', /late for 11:32/, 4], ['Make it two hours', /^(?!.*late)/, 2]] as const) { await made.life(); clockAt(T, '09:00'); world.small = { there: () => ({ there: 'yes' }) } as never; R.model(() => null, () => null, () => null); const a = await R.asks(LONG); assert.equal(put(a), 'Yes, if you’re out by 7:30 / Ada’s email says 11:32.'); const m = await R.asks(say, { of: a.id }); assert.match(put(m), title); assert.match(put(m), new RegExp(`${hours} hours`)); assert.match(JSON.stringify(m.change!.steps), new RegExp(`"minutes":${hours * 60}`)); }
});
test('where Fitness couldn’t be read, nobody’s told yes', async () => {
  const { fitnessAgain } = await import('../src/screens/ask/next/how-you-are.ts'); FACTS.on = true; for (const off of [false, true]) for (const q of [LONG, CAN, 'Can I fit an hour’s run in tomorrow?']) { await made.life(); clockAt(T, '09:00'); await breakOf(); fitnessAgain(); if (off) { await R.sync(); world.online.value = false; } else world.fail['fitness.get'] = () => { throw new Error('no connection'); }; R.model(); const m = await R.asks(q); assert.equal(m.built, undefined, `${q}: ${put(m)}`); assert.equal(m.change, undefined, q); assert.doesNotMatch(put(m), /\byes\b/i, q); }
  world.online.value = true; fitnessAgain();
});
