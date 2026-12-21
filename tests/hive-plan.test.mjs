import test from 'node:test';
import assert from 'node:assert/strict';
import { planClauses, planSteps, proposal, whenOf, guessed, maxSteps } from '../today/public/hive/roof/local-plan.js';
import { localPrompt, planSchema, localTasks } from '../today/public/hive/roof/local-model.js';

const now = new Date('2026-11-02T10:00:00'); // a Monday

test('Hive 9.2 splits a request into steps only before a command word', () => {
  assert.deepEqual(planClauses('Remind me to book the table tomorrow at 9am and add dinner with Sam on Friday at 19:30').map(c => c.text),
    ['Remind me to book the table tomorrow at 9am', 'add dinner with Sam on Friday at 19:30']);
  assert.equal(planClauses('remind me to buy milk and eggs'), null, '"and eggs" is part of the reminder');
  assert.equal(planClauses('Remind me to call mum'), null, 'one step is an ordinary request');
  assert.deepEqual(planClauses('Book the dentist tomorrow, then put lunch with Jo on Thursday at 1pm').map(c => c.text),
    ['Book the dentist tomorrow', 'put lunch with Jo on Thursday at 1pm']);
  const many = Array.from({ length:maxSteps + 1 }, (_, i) => 'remind me to do thing ' + i).join(' and ');
  assert.equal(planClauses(many), null, 'more than four steps is not a plan');
  assert.equal(planClauses('remind me to a\u202e and add b on friday'), null, 'direction controls are refused');
  assert.equal(planClauses('remind me to <b>x</b> and add y on friday'), null);
  assert.equal(planClauses(42), null);
});

test('Hive 9.2 reads "Plan Saturday around …" as events on that day, with the times the owner gave', async () => {
  const clauses = planClauses('Plan Saturday around the long ride and dinner at 7');
  assert.deepEqual(clauses.map(c => [c.text, c.day, c.event]), [['the long ride', 'saturday', true], ['dinner at 7', 'saturday', true]]);
  const { steps, skipped } = await planSteps('Plan Saturday around the long ride and dinner at 7', { now });
  assert.deepEqual(skipped, []);
  assert.deepEqual(steps.map(s => [s.input.action, s.input.title, s.input.day]), [['event', 'Long ride', 'saturday'], ['event', 'Dinner', 'saturday']]);
  assert.equal(steps[0].input.dueAt, undefined, 'no time was given for the ride');
  assert.ok(steps[1].input.ambiguous || !steps[1].input.dueAt, '"7" alone needs am or pm');
});

test('Hive 9.2 makes each step a draft from the owner\'s own words', async () => {
  const { steps, skipped } = await planSteps('Remind me to book the table tomorrow at 9am and add dinner with Sam on Friday at 19:30', { now });
  assert.deepEqual(skipped, []);
  assert.equal(steps.length, 2);
  assert.ok(steps.every(s => s.input.planned));
  assert.deepEqual([steps[0].input.app, steps[0].input.title], ['reminders', 'book the table']);
  assert.equal(new Date(steps[0].input.dueAt).getHours(), 9);
  assert.deepEqual([steps[1].input.app, steps[1].input.action, steps[1].input.title], ['calendar', 'event', 'Dinner with Sam']);
  const friday = new Date(steps[1].input.dueAt);
  assert.deepEqual([friday.getDay(), friday.getHours(), friday.getMinutes()], [5, 19, 30]);
  const note = await planSteps('jot down the wifi code is 4471 and remind me to call mum tonight', { now });
  assert.deepEqual(note.steps.map(s => s.input.action), ['note', 'reminder']);
  assert.equal(note.steps[0].input.body, 'the wifi code is 4471');
  assert.equal(guessed('add the shopping', now), null, 'a calendar verb without a day or time is not an event');
});

test('Hive 9.2 asks the Writing model only what kind of step a clause is, and never takes its words, day or time', async () => {
  const asked = [];
  const typed = async clause => { asked.push(clause); return { type:'reminder', title:'Dentist at 3pm on Sunday' }; };
  const { steps, skipped } = await planSteps('Remind me to pay rent tomorrow at 9am and then check the tyre pressure', { now, typed });
  assert.deepEqual(asked, ['check the tyre pressure'], 'only the clause the rules can\'t read');
  assert.deepEqual(skipped, []);
  assert.equal(steps[1].input.title, 'check the tyre pressure', 'the title is the clause\'s own');
  assert.equal(steps[1].input.dueAt, undefined, 'the model\'s 3pm is not used');
  assert.equal(steps[1].input.day, undefined, 'nor its Sunday');
  // A clause with a day or time is read without the model: an event when it's a meal or meeting or with someone.
  const ruled = await planSteps('Remind me to pay rent tomorrow; check haircut friday; grab coffee with Ana thursday at 10:30; the bins go out tonight', { now, typed });
  assert.equal(asked.length, 1, 'the model wasn\'t asked again');
  assert.deepEqual(ruled.steps.map(s => [s.input.action, s.input.title, s.input.day]), [
    ['reminder', 'pay rent', 'tomorrow'], ['reminder', 'check haircut', 'friday'],
    ['event', 'Grab coffee with Ana', 'thursday'], ['reminder', 'bins go out', 'tonight']]);
  const coffee = new Date(ruled.steps[2].input.dueAt);
  assert.deepEqual([coffee.getDay(), coffee.getHours(), coffee.getMinutes()], [4, 10, 30]);
  const odd = await planSteps('Remind me to pay rent tomorrow and then check the tyre pressure', { now, typed:async () => ({ type:'delete' }) });
  assert.deepEqual(odd.skipped, ['check the tyre pressure'], 'only reminder, event or note');
  const none = await planSteps('Remind me to pay rent tomorrow and then check the tyre pressure', { now, typed:async () => ({ type:'none' }) });
  assert.deepEqual(none.skipped, ['check the tyre pressure']);
  const broken = await planSteps('Remind me to pay rent tomorrow and then check the tyre pressure', { now, typed:async () => { throw Error('model'); } });
  assert.deepEqual(broken.skipped, ['check the tyre pressure'], 'a model failure skips that step only');
  const asked2 = [];
  const q = await planSteps('Remind me to pay rent tomorrow; what is the capital of France', { now, typed:async c => { asked2.push(c); return { type:'note' }; } });
  assert.deepEqual(asked2, [], 'a question is never typed into a step');
  assert.deepEqual(q.skipped, ['what is the capital of France']);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(planSteps('Remind me to pay rent tomorrow and then check the tyre pressure', { now, signal:controller.signal }));
});

test('Hive 9.2 reads the model\'s answer only as the plan schema', () => {
  assert.deepEqual(proposal('{"type":"note","title":"wifi"}'), { type:'note' }, 'only the kind is kept');
  assert.equal(proposal('note: wifi'), null);
  assert.equal(proposal('{"type":1}'), null);
  assert.equal(proposal('null'), null);
  assert.deepEqual(planSchema.properties.type.enum, ['reminder', 'event', 'note', 'none']);
  assert.equal(planSchema.additionalProperties, false);
  assert.deepEqual(Object.keys(planSchema.properties), ['type'], 'the model never writes a title');
  assert.ok(localTasks.plan);
  assert.match(localPrompt('plan', 'check haircut friday'), /Request: "check haircut friday"$/);
  assert.equal(whenOf('add dinner on Friday at 19:30'), 'on friday at 19:30');
  assert.equal(whenOf('the long ride', 'saturday'), 'on saturday');
});
