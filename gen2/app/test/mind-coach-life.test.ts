// Life in the way of training, and the words nothing softens.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { badOf, helpNow, partOf } from '../src/screens/ask/mind/coach-care.ts';
import { weekdaysIn } from '../src/screens/ask/mind/coach-reads.ts';
import { COACH } from '../src/screens/ask/mind/looks-coach.ts';
import { keep, on, run, seasonOf, sound, world } from './mind-coach-world.ts';

const look = (name: string) => COACH.find((l) => l.name === name)!, life = look('life_in_the_way');

test('somebody who needs help now is told so, in words that are always the same', () => {
  for (const said of ['My chest hurts when I ride', 'I’ve got a tight chest', 'pain in my chest since this morning', 'I can’t breathe properly', 'I coughed up blood', 'I fainted after the climb', 'I passed out on the trainer', 'came off and hit my head', 'banged my head, feel fine', 'I’ve got a temperature of 40', 'a really high fever', 'my arm’s gone numb', 'I can’t feel my legs', 'not sure but my chest hurts', 'No, I can’t breathe', 'my heart won’t slow down', 'I feel faint', 'my calf is swollen and hot', 'I want to die']) assert.match(helpNow(said) ?? '', /999|111|A&E/, said);
  for (const said of ['Work’s mad until the 20th, and my knee’s sore', 'chest day at the gym', 'I’ve a chesty cough', 'no chest pain, just a cold', 'I haven’t had any chest pain', 'can we knock it on the head this week', 'I’m banging my head against a wall', 'struggling to breathe on the climbs is normal', 'my legs felt weak', 'temperature of 24 outside', 'a headwind all the way', 'it nearly killed me', 'How’s it going?', 'my heart was racing on the hill']) assert.equal(helpNow(said), null, said);
});
test('every look-up that’s about them stops for it, and offers nothing to press', async () => {
  for (const name of ['life_in_the_way', 'after_ride', 'make_plan', 'make_session', 'swap_days']) { const w = world({ asked: 'That last one felt awful and I had chest pain' }), f = await run(look(name), { ways: [{ kind: 'hurt', what: 'chest' }], title: 'x' }, w); assert.match(f.no ?? '', /call 999 now/, name); assert.equal(f.change, undefined, name); assert.equal(f.blocks?.[0]?.id, 'care-now', name); assert.deepEqual(w.asked, [], name); assert.deepEqual(f.facts, [f.no], name); assert.ok(f.text.includes(f.no!), name); }
});
test('busy and hurt at once: the picture, what stops, what it costs, and when to get it looked at', async () => {
  const w = world({ asked: 'Work’s mad until the 20th, and my knee’s sore' }), f = await run(life, { ways: [{ kind: 'busy', what: 'work', to: 'the 20th' }, { kind: 'hurt', what: 'my knee’s sore' }] }, w), c = f.change!;
  assert.deepEqual(sound(f), []); assert.equal(c.keep, 'Change the plan'); assert.equal(c.acts!.length, 2); assert.equal(f.picture?.p, 'line'); if (f.picture?.p !== 'line') return;
  assert.ok(f.picture.was!.at(-1)! > f.picture.points.at(-1)!); assert.ok(f.picture.dip![0] === f.picture.now && f.picture.dip![1] > f.picture.dip![0]); assert.equal(f.picture.flag!.label, 'Fell Hundred');
  assert.deepEqual(f.finds!.map((x) => x.title), ['3 hours this week, not 6 hours', 'Shorter sessions for 20 days', 'No running for now', 'You’d lose a little']); assert.equal(f.finds!.at(-1)!.detail, 'Fitness of about 53 on the day of Fell Hundred, not 56');
  assert.match(JSON.stringify(c.blocks), /See a physio or a doctor if it swells, gives way or still hurts next Friday/); assert.equal(w.did.length, 0);
  const undo = await keep(f), sent = w.did.map((d) => d.ask.body!); assert.deepEqual(sent.map((b) => [b['kind'], b['from'], b['to'], b['revision']]), [['busy', on(0), '2027-01-20', 0], ['hurt', on(0), undefined, 0]]); assert.equal(sent[1]!['worse'], true); assert.deepEqual(sent[1]!['sports'], ['run']); assert.notEqual(w.did[0]!.ask.params!['id'], w.did[1]!.ask.params!['id']);
  for (const u of undo) await u(); assert.deepEqual(w.did.slice(2).map((d) => d.name), ['breaks.remove', 'breaks.remove']); assert.deepEqual(w.did.slice(2).map((d) => d.ask.params!['id']), w.did.slice(0, 2).map((d) => d.ask.params!['id']));
});
test('ill with a fever: nothing until it’s gone, no guess at what it costs, and no race', async () => {
  const f = await run(life, { ways: [{ kind: 'ill', what: 'flu, with a fever' }] }, world({ asked: 'I’ve got flu' })); assert.deepEqual(sound(f), []); assert.equal(f.change!.keep, 'Hold my plan'); assert.match(f.text, /No training until it’s gone/); assert.doesNotMatch(f.text, /You’d lose/); assert.match(f.change!.notes!.join(' '), /Call 999 for sudden chest pain/);
});
test('time away with no end is asked about, and nothing’s made of it', async () => { const f = await run(life, { ways: [{ kind: 'away', what: 'Whitby' }] }, world()); assert.equal(f.change, undefined); assert.match(f.text, /ask until when/); });
test('one that’s down already is changed, and undoing it puts back what was there', async () => {
  const had = { id: 'brk_old', revision: 3, kind: 'hurt' as const, from: on(-4), name: 'Knee', asks: on(0), sports: ['run' as const] }, w = world({ reads: { 'season.get': { season: seasonOf(0, [had]) } } }), f = await run(life, { ways: [{ kind: 'hurt', what: 'my knee’s worse' }] }, w), undo = await keep(f); assert.equal(w.did[0]!.ask.params!['id'], 'brk_old'); assert.equal(w.did[0]!.ask.body!['revision'], 3); assert.equal(w.did[0]!.ask.body!['from'], on(-4));
  for (const u of undo) await u(); assert.equal(w.did.at(-1)!.name, 'breaks.set'); assert.equal(w.did.at(-1)!.ask.body!['revision'], 4); assert.equal(w.did.at(-1)!.ask.body!['asks'], on(0));
});
test('said again while it waits, it takes the place of what was there and leaves the rest', async () => {
  const w = world({ asked: 'I’m in Whitby until the 10th' }), first = await run(life, { ways: [{ kind: 'away', what: 'Whitby', to: 'the 10th' }] }, w), mixed = { ...first.change!, steps: [{ id: 'other', do: 'remove' as const, say: 'x' }] }, f = await run(life, { ways: [{ kind: 'away', what: 'Whitby', to: 'the 12th' }] }, world({ change: mixed })); assert.equal(f.change!.steps.length, 1); assert.equal(f.change!.acts!.length, 1); assert.equal(f.change!.blocks.length, 1); assert.equal(f.change!.blocks[0]!.id, first.change!.blocks[0]!.id); assert.match(f.text, /12 January/);
});
test('parts, how bad, and days of the week are heard as they’re said', () => {
  assert.equal(partOf('my left calf').part, 'ankle'); assert.equal(partOf('I’ll be back on Monday').part, 'other'); assert.equal(partOf('my back’s gone').part, 'back'); assert.equal(badOf('a bit sore'), 'some'); assert.equal(badOf('sore'), 'moves'); assert.equal(badOf('can’t walk on it'), 'stops');
  assert.deepEqual(weekdaysIn(['Tuesdays', 'Thursday', 'weekends']), [1, 3, 5, 6]); assert.deepEqual(weekdaysIn(['Mon', 'wed']), [0, 2]); assert.deepEqual(weekdaysIn(['the month']), []);
});
