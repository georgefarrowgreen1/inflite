// Which questions about a day Ask has the answer to by facts, and what it takes each for (app/src/screens/ask/next/sort.ts): by the reader that's there, and by what's really in their diary. Any other is null, and goes as it would have. `?`: the model's asked which sort it is, by one small run.
import { test } from 'node:test'; import assert from 'node:assert/strict';
const W = await import('./day-world.ts'), { dayAsk, whichOf } = await import('../src/screens/ask/next/sort.ts'); type Was = Parameters<typeof dayAsk>[0]['before'][number];
const { event, todo, session, whole, person } = W, THINGS = [session('Long ride', '2027-01-16', '09:30', 180), event('Dentist', '2027-01-14', '10:00', '10:30', { location: '9 Mill Lane, Whitby' }), event('Quarterly planning', '2027-01-14', '13:00', '17:00'), event('Workshop', '2027-01-15', '09:30', '12:30'), event('Film night with Jo', '2027-01-15', '19:00', '21:30'), event('Budget meeting', '2027-01-12', '14:00', '15:30'), todo('Renew the passport', '2027-01-15'), whole('Whitby trip', '2027-01-29', '2027-01-31'), person('Jo Reyes', '1989-02-03'), person('Ada Lind'), person('Ben Nolan')], AHEAD = '2027-01-12..2027-03-14';
type A = Awaited<ReturnType<typeof dayAsk>>; const name = (id: string): string | undefined => THINGS.find((i) => i.id === id)?.title;
/** As it's written here: the sort and what of it, when it isn't the two months to come, how long and which sport, and who and what it's of. */
const put = (a: A): string => !a ? 'null' : [`${a.want}${a.field ? `.${a.field}` : ''}${a.sure ? '' : '?'}`, ...(`${a.from}..${a.to}` === AHEAD ? [] : [a.to === a.from ? a.from : `${a.from}..${a.to}`]), a.part, a.time, a.minutes, a.sport, [...a.names, ...(a.on ?? []).map(name)].join(', ')].filter(Boolean).join(' ');
const sort = (asked: string, before: Was[] = [], things = THINGS) => dayAsk({ asked, r: W.life({ things }).r, before, known: [] });
const TABLE = `
  Ada’s coming on Saturday. Can I still get my long ride in? => fits 2027-01-16 ride Ada Lind, Long ride
  What’s on Thursday? => day 2027-01-14
  When’s the dentist? => one.when Dentist
  Am I free on Friday afternoon? => free 2027-01-15 afternoon
  What’s next? => next
  When must I leave for the dentist? => leave Dentist
  How long until the Whitby trip? => until Whitby trip
  How old is Jo? => age Jo Reyes
  How many days between the dentist and Whitby? => between? 2027-01-14 Dentist, Whitby trip
  What have I got to do this week? => day 2027-01-11..2027-01-17
  Can I fit an hour’s swim in tomorrow? => fits 2027-01-13 60 swim
  When am I seeing Jo? => with Jo Reyes
  Is there anything on Sunday? => day 2027-01-17
  When’s the optician? => null
  What do I take to the dentist if I’m nervous? => null
  What should I cook when Jo comes for film night? => null
  What do we call a baby dentist? => null
  What’s on Thursday and how much is the boiler? => null
  What’s on Thursday? Tell Jo => null
  What’s on Saturday and will it rain? => null
  Is Jo free on Thursday? => null
  When’s the next bank holiday? => null
  When are they coming to read the meter? => null
  What time do I need to set off? => null
  What’s due? => null
  When’s the next train to Whitby? => null
  What’s the weather on Saturday? => null
  Can you move my long ride to Sunday? => null
  Could we move the dentist to three? => null
  How long is it? => null
  Where is it? => null
  Who’s that with? => null
  And Friday? => null
  How long until Jo’s birthday? => until Jo Reyes
  What’s on? => day 2027-01-12
  What’s on at 3 on Thursday? => null
  Am I free at 3 on Friday? => free 2027-01-15 15:00
  When am I free on Friday? => free.when 2027-01-15
  Am I free this weekend? => null
  How does my week look? => day 2027-01-11..2027-01-17
  What’s on this weekend? => day 2027-01-16..2027-01-17
  What did I do on Saturday? => day 2027-01-09
  What was on last Sunday? => null
  Can I do my long ride on Sunday instead? => null
  Should I do my long ride on Saturday? => null
  Am I free for an hour on Friday afternoon? => free 2027-01-15 afternoon 60
  What have I got on tomorrow morning? => day 2027-01-13 morning
  What to-dos have I got? => todo 2027-01-12
  What’s overdue? => todo.last 2027-01-12
  What do I need to do today? => todo 2027-01-12
  What tasks are due this week? => todo 2027-01-11..2027-01-17
  When did I last see Jo? => with.last 2026-11-12..2027-01-12 Jo Reyes
  When must I leave on Saturday? => null
  Who’s coming to the film night? => one.who evening Film night with Jo
  What time is the film night with Jo? => one.when evening Film night with Jo
  What’s on from Thursday to Saturday? => null
  How long do I have until the meeting? => null
  Is the long ride still on? => null
  Will it be light for my long ride? => null
  Have I got time for a run before the dentist on Thursday? => fits? 2027-01-14 run Dentist
  How long between the dentist and the film night? => between? 2027-01-14 Dentist, Film night with Jo
  Can I still make the workshop if I go riding? => null
  How long is it till the dentist? => until Dentist
  What’s on 29 January? => day 2027-01-29
  Is anything on between 1 and 3 tomorrow? => null
  What’s my day like? => day 2027-01-12
  Do I have anything on Friday? => day 2027-01-15
  What’s on at the cinema on Friday? => null
  Whose birthday is next? => age
  How many days between Jo and Ada’s birthdays? => between Jo Reyes, Ada Lind
  How much did the dentist cost? => null
  What should I do today? => null
  Write to Ada about Saturday => null
  Is Ada coming on Saturday? => null
  What did Ada say about Saturday? => null
  Where’s the dentist? => one.where Dentist
  How long is the workshop? => one.long Workshop
  What’s the capital of France? => null
  Am I busy on Friday? => free 2027-01-15
  Am I busy at 10 on Friday? => free 2027-01-15 10:00
  Should I buy a new bike? => null
  My knee hurts. Can I still ride on Saturday? => null
  How did my ride go? => null
  Find a time to see Jo next week => null
  Cancel the dentist => null
  Remind me about the dentist => null
  What’s on in June? => day 2027-06-01..2027-06-30
  When’s Jo’s birthday? => age.when Jo Reyes
  Do I need a coat on Thursday? => null
  Can I fit a run in on Thursday? => fits 2027-01-14 run
  How fit am I? => null
  Can I still do my long ride on Saturday if it snows? => null
  Can I still do my long ride on Saturday in the gale? => null
  Can I still do my long ride on Saturday with no bike? => null
  Can I still get my long ride in with my cast on? => null
  Can I still do my long ride on Saturday with a wonky heart? => null
  Ada’s coming on Saturday. Can I still get my long ride in with my cast on? => null
  I gave blood. Can I still get my long ride in? => null
  Can I still skip my long ride on Saturday? => null
  Can I still fit a swim in tomorrow if the pool’s shut? => null
  Do I really need to do my long ride on Saturday? => null
  Is the dentist before my long ride? => null
  Is the dentist before the workshop? => null
  Can I fit another run in on Thursday? => fits 2027-01-14 run
  Can I fit in a 4 hour ride on Saturday? => fits 2027-01-16 240 ride
  Can I get my long ride in after the dentist on Saturday? => null
  Can I fit in a 30 minute swim after my long ride on Saturday? => null
  Could I squeeze in an easy ride on Sunday morning? => fits 2027-01-17 morning ride
  Can I still manage my long ride on Saturday? => fits 2027-01-16 ride Long ride
  Can I still get my long ride in on Sunday? => null
  Can I fit my long ride in on Sunday? => null
  Ada gets in on Saturday 16 January. Can I still get my long ride in? => fits 2027-01-16 ride Ada Lind, Long ride
  Should I go to the workshop or the dentist? => null
  Can I make both the workshop and film night? => null
  Tips for the Whitby trip? => null
  What’s the point of a budget meeting? => null
  When’s the dentist and where is it? => null
  Where’s the dentist and how do I get there? => null
  When’s the workshop and who is there? => null
  When should I leave to get to the dentist by 9:45? => null
  What do I need to do for Jo’s birthday? => null
  What do I need to do before the dentist? => null
  What’s left to do for the Whitby trip? => null
  How long until my birthday? => null
  How many weeks until the Whitby trip? => until Whitby trip
  How old will Jo be on her birthday? => age Jo Reyes
  How many years between Jo and Ada’s birthdays? => null
  How many days between Jo’s birthday and the dentist? => null
  How many weeks between the dentist and Whitby? => null
`;
test('what each question is taken for, and which aren’t any of these', async () => { const all = TABLE.trim().split('\n').map((l) => l.trim().split(' => ') as [string, string]); assert.ok(all.length >= 83); for (const [q, is] of all) assert.equal(put(await sort(q)), is, q); });
test('with nothing of that name in their diary, it isn’t one of these', async () => {
  for (const q of ['When’s the dentist?', 'How long until the Whitby trip?', 'When must I leave for the dentist?', 'Can I still get my long ride in?', 'How many days between the dentist and Whitby?', 'When am I seeing Jo?', 'How old is Jo?', 'Where’s the workshop?', 'How long is the workshop?']) assert.equal(await sort(q, [], []), null, q); assert.equal(put(await sort('What’s on Thursday?', [], [])), 'day 2027-01-14', 'but an empty day is an answer');
  const two = [...THINGS, person('Jo Park')]; assert.equal(await sort('When am I seeing Jo?', [], two), null, 'nor one that could be either of two people'); const secret = [{ ...event('Surprise party', '2027-01-15', '18:00', '20:00'), sealed: true }] as typeof THINGS; assert.equal(await sort('When’s the surprise party?', [], secret), null, 'nor anything that’s sealed');
  assert.equal(await sort(`What’s on Thursday? ${'and so on '.repeat(40)}`), null, 'nor a page of writing'); assert.equal(await sort(''), null);
});
test('a question that goes on from the one before is the same again of another day, part of it or thing', async () => {
  const on = async (first: string, then: string) => { const ask = await sort(first); assert.ok(ask, first); return put(await sort(then, [{ asked: first, built: { ask, title: 'x.0' } } as unknown as Was])); };
  for (const [a, b, is] of [['What’s on Thursday?', 'And Friday?', 'day 2027-01-15'], ['What’s on Thursday?', 'What about Friday?', 'day 2027-01-15'], ['What’s on Thursday?', 'and the evening?', 'day 2027-01-14 evening'], ['Am I free on Friday afternoon?', 'And Saturday afternoon?', 'free 2027-01-16 afternoon'], ['Am I free on Friday afternoon?', 'And Saturday?', 'free 2027-01-16 afternoon'], ['When’s the dentist?', 'How long is it?', 'one.long Dentist'], ['When’s the dentist?', 'Where is it?', 'one.where Dentist'], ['When’s the dentist?', 'And the workshop?', 'one.when Workshop'], ['How long until the dentist?', 'And Whitby?', 'until Whitby trip'], ['How old is Jo?', 'And Ada?', 'age Ada Lind'], ['When am I seeing Jo?', 'And will Ada mind?', 'null'], ['What’s on Thursday?', 'Tell Jo', 'null'], ['What’s on Thursday?', 'Why?', 'null']] as const) assert.equal(await on(a, b), is, `${a} ${b}`);
  assert.equal(await sort('And Friday?', [{ asked: 'What’s on Thursday?' } as Was]), null, 'and of nothing, where the page before had no facts'); const ask = await sort('What’s on Thursday?'); assert.equal(await sort('And Friday?', [{ asked: 'What’s on Thursday?', old: true, built: { ask, title: 'x.0' } } as unknown as Was]), null, 'or was long ago');
});
test('which sort it is, where nobody’s sure, is one short run, and only ever one of those there are', async () => {
  const says = (x: unknown) => whichOf('How many days between the dentist and Whitby?', async (o) => { assert.deepEqual((o.shape[0] as { of?: string[] }).of, ['fits', 'between', 'one', 'other']); assert.ok(o.most <= 12 && o.wait! <= 2500); return x as never; }, 2500); assert.equal(await says({ want: 'between' }), 'between'); assert.equal(await says({ want: 'tea' }), null); assert.equal(await says(null), null); assert.equal(await whichOf('x', async () => assert.fail('there isn’t the time'), 200), null);
});
