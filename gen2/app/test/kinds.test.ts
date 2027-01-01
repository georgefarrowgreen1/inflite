// The kind of answer a question wants, read from how it's put and from nothing it names, and which of InFlite's own lines give it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goes, kindsIn, leadOf, more } from '../src/screens/ask/next/kinds.ts';
import * as W from './day-world.ts';
const { event, facts, person, todo } = W, S = '2027-01-16', T = '2027-01-12';
/** What a question's page says, where there's nobody else to answer it. */
const says = async (q: string, l: Parameters<typeof facts>[1]): Promise<string> => { const t = await facts(q, l); return (t?.reply && W.said(t)) ?? 'none'; };
test('each way of putting it asks for its own kind, whatever it names', () => {
  for (const x of ['the vet', 'Ada’s talk', 'kelpy wotsit']) for (const [q, kinds] of [[`When is ${x}?`, 'when'], [`what time does ${x} start`, 'time'], [`What day is ${x}`, 'day'], [`How long is ${x}?`, 'long'], [`How long until ${x}?`, 'left'], [`how many days till ${x}`, 'left'], [`How many hours is ${x}`, 'long'], [`Where’s ${x}?`, 'where'], [`who’s at ${x}`, 'who'], [`Is ${x} on Friday?`, 'yes'], [`have I done ${x}`, 'yes'], [`where is ${x} and how long is it`, 'where long'], [`${x}?`, '']] as const) assert.equal(kindsIn(q).join(' '), kinds, q);
  assert.deepEqual(kindsIn('How old will Ada be on Friday?'), ['age']); assert.deepEqual(kindsIn('what age is Ben'), ['age']); assert.deepEqual(kindsIn('where is Ben when I get back'), ['where'], '“when” in the middle of another asks nothing');
});
test('a sort that doesn’t go with how it’s put isn’t taken, and how it’s put says which it is', () => {
  assert.equal(goes('where', ['long']), false); assert.equal(goes('free', ['age']), false); assert.equal(goes('when', ['yes']), true); assert.equal(goes('until', ['left']), true); assert.equal(goes('all', ['age']), true); assert.equal(leadOf(['long']), 'long'); assert.equal(leadOf(['left']), 'until'); assert.equal(leadOf(['where', 'time']), undefined, 'when it is comes first, with where beside it');
});
test('what holds a question together says nothing more, and anything else does', () => {
  assert.deepEqual(more('when is it', ['when'], false), []); assert.deepEqual(more('how long is it until it', ['left'], false), []); for (const w of ['best', 'early', 'quietest']) assert.deepEqual(more(`what is the ${w} it`, ['what'], false), [w]);
});
test('how each thing stands is carried through to what’s said of it', async () => {
  const off = { repeat: { every: 'week', on: [5] }, except: ['2027-01-15T18:00:00.000Z'] }, l = { things: [event('Yoga', '2027-01-08', '18:00', '19:00', off)] };
  for (const q of ['Is yoga on this Friday?', 'What time is yoga on Friday?']) { const s = await says(q, l); assert.match(s, /off|isn’t on/, `${q}: ${s}`); assert.doesNotMatch(s.split(' / ')[0]!, /^Yoga is on Friday/, q); }
  assert.match(await says('When is yoga?', l), /22 January/, 'and when it’s next is the one after it');
  const done = { ...todo('Post the parcel', '2027-01-11'), data: { due: '2027-01-11', done: '2027-01-11T15:00:00.000Z' } } as never; for (const q of ['Have I posted the parcel?', 'Do I still need to post the parcel?']) { const s = await says(q, { things: [done] }); assert.match(s, /done|ticked/, `${q}: ${s}`); assert.doesNotMatch(s, /still to do|late/, q); }
});
test('the sums that are asked for are there, and nothing else is put in their place', async () => {
  const gala = event('Gala', '2027-01-13', '09:00', '11:30'), at = (now: string) => ({ now, things: [gala] }); assert.match(await says('How long until the gala?', at('20:00')), /^In 13 hours|^13 hours/, 'less than a day off is by the clock, over the night or not'); assert.match(await says('How long is the gala?', at('20:00')), /^2 hours 30 minutes/);
  const ada = person('Ada Lind', '1990-02-03'); assert.match(await says('How old will Ada be on 1 March?', { things: [ada] }), /\b37\b/); assert.match(await says('How old is Ada?', { things: [ada] }), /\b36\b/);
  const days = { things: [event('Camp', '2027-01-14', '09:00', '10:00'), event('Choir', S, '10:00', '11:00')] }; assert.match(await says('When do I finish on Saturday?', days), /all over at 11:00/);
  assert.match(await says('What’s next?', { now: '18:30', things: [event('Workshop', T, '18:00', '18:50'), event('Choir', T, '19:00', '20:00')] }), /^Choir at 19:00 .*on now, until 18:50/);
});
test('how long it is between two is from when the first is over', async () => { const s = await says('How many days between the trip and the talk?', { things: [W.whole('Trip', '2027-01-14', '2027-01-17'), event('Talk', '2027-01-20', '10:00', '11:00')] }); assert.match(s, /\b3 days\b/, s); assert.doesNotMatch(s, /\b6 days\b/); });
