// What something said next is taken to be: a change to the page, a question about it, something to add, or something else. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { onlyStops, plainOf, plainly, sortOf, stopsIt } from '../src/screens/ask/mind/talk-sort.ts';
import type { Sort } from '../src/screens/ask/mind/talk-types.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts';

const TODAY = '2027-04-16', NOW = Date.parse('2027-04-16T08:41:00Z'), CLOCK = { now: NOW, zone: 'Europe/London', today: TODAY };
const rows = { id: 'day', b: 'rows' as const, items: [{ id: 'a', time: '08:00', title: 'Gravel ride', detail: 'was at seven', glyph: 'fitness', new: true as const }, { id: 'b', time: '13:00', title: 'Lunch with Ada', glyph: 'calendar' }] };
/** Saturday, with a ride that would move. */
const page: Minded = { id: 'p', asked: 'Move my ride on Saturday to eight', on: '/ask', at: NOW, state: 'made', finds: [], day: '2027-04-17', reply: { title: 'Eight works', says: 'Lunch with Ada is at one.', blocks: [rows], next: [] }, change: { steps: [], blocks: [rows], keep: 'Move it', day: '2027-04-17' } }, bare: Minded = (({ change: _, ...m }) => ({ ...m, reply: { ...m.reply!, title: 'You’re free until one' } }))(page);

const SAID: [string, Sort][] = [
  // (a time, a day or a length by itself: every one of these has to be right)
  ['eight', 'change'], ['Eight.', 'change'], ['nine then', 'change'], ['make it nine', 'change'], ['Sunday', 'change'], ['Sunday instead please', 'change'], ['45 minutes', 'change'], ['for six', 'change'], ['at 7:20', 'change'], ['half past nine', 'change'], ['an hour later', 'change'], ['a bit earlier', 'change'], ['shorter', 'change'], ['a shorter one', 'change'], ['less formal', 'change'], ['warmer please', 'change'], ['actually, 20 April', 'change'], ['no, nine', 'change'], ['tomorrow morning', 'change'], ['£40', 'change'], ['move it to nine', 'change'], ['six people', 'change'], ['an hour and a half', 'change'], ['Sunday at ten', 'change'], ['half an hour shorter', 'change'],
  // (a question, unless it's only asking for one of those)
  ['what about nine?', 'change'], ['What about Sunday?', 'change'], ['how about 45 minutes', 'change'], ['a shorter one?', 'change'], ['can it be eight?', 'change'], ['could we do Sunday instead?', 'change'], ['will it rain?', 'ask'], ['Is eight too early?', 'ask'], ['why eight?', 'ask'], ['how long is lunch', 'ask'], ['who’s coming to lunch', 'ask'], ['Does Ada know?', 'ask'], ['And will it be dark by then?', 'ask'], ['what else is on', 'ask'], ['when do I need to leave', 'ask'], ['Are you sure?', 'ask'], ['should I take a coat', 'ask'], ['tell me about lunch', 'ask'],
  // (something more)
  ['and tell Ada', 'add'], ['tell Ada I’ll be late', 'add'], ['let Ben know', 'add'], ['also add milk to the list', 'add'], ['add coffee with Ben at eleven', 'add'], ['remind me to pump the tyres', 'add'], ['Can you tell Ada too?', 'add'], ['plus a swim after', 'add'], ['invite Ben', 'add'], ['put a run in after lunch', 'add'], ['Don’t forget to tell Ada', 'add'],
  // (less of it, or not like that)
  ['not Sunday', 'change'], ['without the ride', 'change'], ['leave lunch out', 'change'], ['don’t tell Ada', 'change'], ['skip lunch', 'change'], ['nothing after six', 'change'], ['no longer than an hour', 'change'], ['Sunday’s out', 'change'], ['keep Sunday free', 'change'], ['leave out the packing list', 'change'],
  // (something else)
  ['find the boiler guarantee', 'on'], ['plan a weekend in Aviemore', 'on'], ['write a poem for Jo’s card', 'on'], ['open my last ride in Leeds', 'on'], ['tidy up my reading list', 'on'],
];
test('what’s said next is taken as it was meant', () => {
  assert.ok(SAID.length >= 60); const wrong = SAID.filter(([t, want]) => sortOf(t, page, CLOCK).sort !== want).map(([t, want]) => `${t}: ${sortOf(t, page, CLOCK).sort}, not ${want}`);
  assert.ok(wrong.length <= SAID.length / 10, wrong.join('\n')); const must = SAID.slice(0, 31).filter(([t, want]) => { const x = sortOf(t, page, CLOCK); return x.sort !== want || !x.sure; }).map(([t]) => t); assert.deepEqual(must, [], 'a time, a day or a length by itself is always sure, and so is “what about” one');
});
test('it’s only sure where nothing else could be meant', () => {
  const sure = (t: string, on: Minded = page) => sortOf(t, on, CLOCK); assert.deepEqual(sortOf('move my ride to eight', undefined, CLOCK), { sort: 'new', sure: true }); assert.deepEqual(sure('not Sunday'), { sort: 'change', sure: true }); assert.equal(sure('not Sunday', bare).sure, false, 'with nothing waiting there’s nothing to leave out of it');
  assert.deepEqual(sure('will it rain?'), { sort: 'ask', sure: true }); assert.deepEqual(sure('will it rain?', bare), { sort: 'ask', sure: true }); assert.equal(sure('tell Ada').sure, true); assert.equal(sure('tell Ada', bare).sure, false); assert.equal(sure('find the boiler guarantee').sure, false); assert.equal(sure('the ride looks good').sort, 'ask'); assert.equal(sure('the ride looks good').sure, false);
  assert.deepEqual(sure('a shorter one?', bare), { sort: 'ask', sure: true }, 'nothing waits to be shorter'); assert.deepEqual(sure('what about Sunday?', bare), { sort: 'change', sure: true }, 'a day after “what about” is always the page, different');
  for (const t of ['could you do the same for Ben', 'can we have dinner before it']) assert.equal(sure(t).sure, false, `${t} is asking for something, so what comes of it isn’t thrown away`); assert.equal(sure('Not sure about that').sort === 'change' && sure('Not sure about that').sure, false); assert.equal(sure('').sure, false);
});
test('what InFlite does by itself is only ever a whole sentence', () => {
  const all = (o: Parameters<typeof plainOf>[1], ...t: string[]) => t.map((x) => plainOf(x, o)); const kept = { kept: true }, waits = { waits: true }, sending = { sending: true };
  assert.deepEqual(all({}, 'go back', 'Back', 'the one before', 'undo that change', 'ok, go back please.'), Array(5).fill('back')); assert.deepEqual(all(kept, 'put it back', 'undo', 'Undo that', 'change it back', 'right, put it back.'), Array(5).fill('putback'));
  assert.deepEqual(all(waits, 'leave it', 'Leave it as it was', 'never mind', 'nevermind', 'forget it', 'No', 'no thanks'), Array(7).fill('leave')); assert.deepEqual(all({}, 'where were we?', 'Where had we got to', 'what have I said', 'what did I say?'), Array(4).fill('where'));
  assert.deepEqual(all(sending, 'wait', 'Stop!', 'hang on', 'hold on', 'don’t send it', 'no'), Array(6).fill('wait')); assert.deepEqual(all({ sending: true, waits: true }, 'no', 'stop'), ['wait', 'wait'], 'not sending it comes before leaving it');
  assert.deepEqual(all({}, 'leave it', 'no', 'put it back', 'wait', 'stop', 'undo'), Array(6).fill(null), 'there’s nothing for it to be about'); assert.deepEqual(all({ kept: true, waits: true, sending: true }, 'put it back to nine', 'leave it till Sunday', 'wait for Ben', 'go back to the ride', 'no, nine', 'stop at the shop', 'yes', 'yes please', 'do it', 'keep it', ''), Array(11).fill(null), 'and saying yes is never gold'); assert.equal(plainOf('back', { more: false }), null, 'there’s no page before');
});
test('the words of somebody else are never what was asked', () => { assert.equal(plainOf('Jo wrote “stop, don’t send it”', { sending: true }), null); assert.equal(sortOf('Ben says “make it nine”', page, CLOCK).sure, false); });
test('about to go to somebody, whatever would have it otherwise stops it, and only a yes, a question or one thing more doesn’t', () => {
  const busy: Minded = { ...page, state: 'busy' }; for (const t of ['no don’t', 'wait, stop', 'don’t send it yet', 'hang on, not Friday', 'hold on a sec', 'not yet', 'never mind', 'leave it', 'undo', 'abort', 'dont send it', 'actually Friday', 'make it warmer', 'what about Friday?', 'can it be nine?', 'Friday is better', 'I meant Ben', 'sorry, Thursday', 'say I’ll be late instead', 'don’t tell Ada', 'stop, I made a mistake', 'write it nicer']) assert.ok(stopsIt(t, busy, CLOCK), t);
  for (const t of ['And Friday?', 'what’s on tomorrow?', 'thanks', 'great, thanks', 'yes', 'tell Ben as well', 'find the boiler guarantee', 'who’s Ada?', 'will it be light?']) assert.ok(!stopsIt(t, busy, CLOCK), t);
  // (and where that's all they've said, there's nothing to ask after)
  for (const t of ['no don’t', 'wait, stop', 'don’t send it yet', 'hold on a sec', 'not yet', 'never mind', 'leave it', 'undo', 'abort', 'oh no, stop', 'wait', 'cancel that please']) { assert.ok(onlyStops(t), t); assert.equal(plainOf(t, { sending: true }), 'wait', t); } for (const t of ['hang on, not Friday', 'don’t tell Ada', 'stop, I made a mistake', 'thanks', 'one moment of peace', 'no, nine']) assert.ok(!onlyStops(t), t);
});
test('a small word in front of a question changes nothing about it', () => {
  for (const w of ['', 'ok and ', 'so ', 'hmm ', 'oh ', 'right, ', 'um ', 'wait ', 'great, ', 'sorry ', 'ok so ', 'well, ', 'thanks. ']) assert.deepEqual(sortOf(`${w}how long will it take me`, page, CLOCK), { sort: 'ask', sure: true }, w);
  assert.equal(plainly('right after lunch'), 'right after lunch'); assert.equal(plainly('no lunch on Sunday'), 'no lunch on Sunday'); assert.equal(plainly('Well done'), 'Well done');
  // (what’s said of “it” is of what waits, though the words are nowhere on the page)
  assert.notEqual(sortOf('that’s going to be horribly muddy', page, CLOCK).sort, 'on');
});
test('with nothing waiting, something short to be different is a change to the page, and something of its own isn’t', () => {
  for (const t of ['there’s six of us', 'no onions', 'use pounds and ounces', 'swap the cream for something lighter', 'say I put away 200 a month instead', 'don’t count the holiday money', 'half as much garlic']) assert.equal(sortOf(t, bare, CLOCK).sort, 'change', t);
  for (const t of ['find the boiler guarantee', 'plan a weekend in Aviemore', 'write a poem for Jo’s card', 'when’s my next race']) assert.notEqual(sortOf(t, bare, CLOCK).sort, 'change', t);
});
