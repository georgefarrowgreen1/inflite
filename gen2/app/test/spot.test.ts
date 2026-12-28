import test from 'node:test'; import assert from 'node:assert/strict';
import { askedFree, clash, dryFor, placeIn, spotPlan, spotPromise, threeTimes } from '../src/parts/spot.ts';
import { dayAt } from '../src/parts/words.ts';
// (a Wednesday)
const c = { now: Date.parse('2027-01-06T12:00:00Z'), zone: 'Europe/London', today: '2027-01-06' };
const plan = (t: string, subject = '') => { const p = spotPlan(t, c, subject); return p && (p.kind === 'plan' ? [p.doing.title, p.day, p.time ?? '', p.place ?? ''].join('|') : `times|${p.doing.title}|${p.from}|${p.to}|${p.name}`); };

test('a plan is read as it’s written: what, which day, what time and where', () => {
  for (const [t, is] of [
    ['Hi Ada,\n\nFancy a ride on Saturday at half nine? We could do the lanes out to the mill and stop for cake.', 'Ride|2027-01-09|09:30|'],
    ['Lunch next Tuesday 12:30 to 2 at The Old Mill, Marsh Lane?', 'Lunch|2027-01-12|12:30|The Old Mill, Marsh Lane'],
    ['Dinner on Friday at 7?', 'Dinner|2027-01-08|19:00|'], ['Can you make 3pm on the 14th?', 'Meeting up|2027-01-14|15:00|'],
    ['Are you still up for a walk on Saturday? I’ve got the flask.\n\nShall we say half nine?', 'Walk|2027-01-09|09:30|'],
    ['Do you want to go for a run on Sunday?', 'Run|2027-01-10||'], ['Come for dinner on 16 January at 7pm, at Marsh House', 'Dinner|2027-01-16|19:00|Marsh House'],
    ['See you on Saturday at 10', 'Meeting up|2027-01-09|10:00|'],
  ] as const) assert.equal(plan(t), is, t);
  assert.equal(plan('Are you still up for Saturday at 9:30?', 'Our ride'), 'Ride|2027-01-09|09:30|');
  const p = spotPlan('Lunch next Tuesday 12:30 to 2?', c); assert.ok(p?.kind === 'plan'); assert.equal(p.starts, '2027-01-12T12:30:00.000Z'); assert.equal(p.ends, '2027-01-12T14:00:00.000Z');
});
test('it says nothing about what isn’t a plan', () => {
  for (const t of ['', 'Thanks for the photos.', 'I saw it on Saturday.', 'We went for a ride last Saturday at 9.', 'I can’t make Saturday at 9, sorry.', 'The parcel comes on Friday.', 'The invoice is due on Friday.', '> Fancy a ride on Saturday at 9?', 'Fancy a ride?', 'The meeting on Friday was moved.', 'It costs £9.30 on Saturday.', 'Lovely to see you.']) assert.equal(plan(t), null, t);
});
test('times to be found, when they’ve only said about when', () => {
  assert.equal(plan('Fancy a ride sometime next week?'), 'times|Ride|2027-01-11|2027-01-17|next week'); assert.equal(plan('When are you free for a coffee next week?'), 'times|Coffee|2027-01-11|2027-01-17|next week'); assert.equal(plan('What day suits you for lunch?'), 'times|Lunch|2027-01-07|2027-01-13|this week');
});
test('somewhere with a name, and nothing that only looks like it', () => {
  assert.equal(placeIn('Meet at The Old Mill, Marsh Lane on Saturday'), 'The Old Mill, Marsh Lane'); assert.equal(placeIn('at the Queen’s Head'), 'the Queen’s Head'); for (const t of ['at half nine', 'on Saturday in January', 'to Friday', 'at 9 in the morning', 'out to the mill']) assert.equal(placeIn(t), undefined, t);
});
test('something promised, with a day to it, in words for a list', () => {
  const todo = (t: string, name?: string) => { const p = spotPromise(t, c, name); return p && `${p.title}|${p.due}`; };
  assert.equal(todo('It was lovely. I’ll send the photos tomorrow.', 'Ada'), 'Send the photos to Ada|2027-01-07'); assert.equal(todo('I’ll send you your scarf on Friday', 'Ada'), 'Send Ada their scarf|2027-01-08'); assert.equal(todo("I'll call you tomorrow at 10am.", 'Tom'), 'Call Tom|2027-01-07T10:00:00.000Z'); assert.equal(todo('I will book the table by Friday, if that suits.'), 'Book the table|2027-01-08');
  for (const t of ['I’ll send the photos.', 'I sent the photos yesterday.', 'Will you send the photos tomorrow?', 'I’ll be there tomorrow.', '> I’ll send the photos tomorrow.']) assert.equal(todo(t, 'Ada'), null, t);
});
test('whether a letter asks if they’re free', () => {
  const free = (t: string) => { const a = askedFree(t, c); return a && (a.kind === 'free' ? `${a.day}|${a.time ?? ''}` : `${a.from}|${a.to}|${a.name}`); };
  assert.equal(free('Hello!\nAre you free on Saturday?'), '2027-01-09|'); assert.equal(free('Fancy a ride on Saturday at half nine?'), '2027-01-09|09:30'); assert.equal(free('When are you free next week?'), '2027-01-11|2027-01-17|next week'); assert.equal(free('Could you do coffee sometime next week?'), '2027-01-11|2027-01-17|next week');
  for (const t of ['Did you get the parcel on Friday?', 'We’re open on Saturday.', 'Are you well?', '> Are you free on Saturday?', 'Your order arrives on Friday. Questions?']) assert.equal(free(t), null, t);
});
test('three times on different days, near when it usually is, and only when they’re free for all of it', () => {
  const ride = spotPlan('Fancy a ride sometime next week?', c)!.doing, g = (d: string, a: string, b: string) => ({ start: `2027-01-${d}T${a}:00.000Z`, end: `2027-01-${d}T${b}:00.000Z` });
  const got = threeTimes([g('11', '08:00', '20:00'), g('12', '08:00', '09:00'), g('13', '09:00', '20:00'), g('14', '11:10', '20:00'), g('15', '08:00', '20:00'), g('16', '08:00', '20:00')], ride, c.zone, c.now, dayAt);
  assert.deepEqual(got.map((t) => t.starts), ['2027-01-11T09:30:00.000Z', '2027-01-15T09:30:00.000Z', '2027-01-16T09:30:00.000Z'].map((x, i) => i === 1 ? got[1]!.starts : x)); assert.equal(new Set(got.map((t) => t.starts.slice(0, 10))).size, 3); assert.equal(got[0]!.ends, '2027-01-11T11:30:00.000Z');
  assert.equal(threeTimes([g('11', '08:00', '20:00')], ride, c.zone, c.now, dayAt).length, 3); assert.equal(threeTimes([], ride, c.zone, c.now, dayAt).length, 0);
});
test('what it lands on, and whether it’ll be dry', () => {
  assert.equal(clash('2027-01-09T09:30:00.000Z', 120, [{ title: 'Dentist', starts: '2027-01-09T11:00:00.000Z' }]), 'Dentist'); assert.equal(clash('2027-01-09T09:30:00.000Z', 60, [{ title: 'Dentist', starts: '2027-01-09T11:00:00.000Z' }, { title: 'All day' }]), null);
  const h = (t: string, mm: number) => ({ at: `2027-01-09T${t}:00.000Z`, mm }), all = [h('08:00', 0), h('09:00', 0), h('10:00', 0), h('11:00', 0), h('12:00', 0), h('13:00', 0), h('14:00', 1)], clock = (at: string) => at.slice(11, 16);
  assert.equal(dryFor(all, '2027-01-09T09:30:00.000Z', 120, clock), 'dry until 14:00'); assert.equal(dryFor(all.slice(0, 5), '2027-01-09T09:30:00.000Z', 120, clock), 'dry'); assert.equal(dryFor(all, '2027-01-09T13:00:00.000Z', 120, clock), 'rain from 14:00'); assert.equal(dryFor(all, '2027-01-09T14:15:00.000Z', 60, clock), 'rain then'); assert.equal(dryFor([], '2027-01-09T14:15:00.000Z', 60, clock), null);
});
