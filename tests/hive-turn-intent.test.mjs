import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTurnIntent } from '../today/public/hive/roof/intent.js';

const route = (text, previousMode) => classifyTurnIntent(text, { previousMode });
const hints = result => [result.explicitCodeWork, result.needsFitnessData, result.needsResearch, result.actionRequested];

test('each standalone message selects its own topic in an existing conversation', () => {
  const turns = [
    ['How do heart rate zones work?', 'fitness'], ['Fix the bug in my repository.', 'developer'],
    ['Help me prioritise my tasks.', 'tasks'], ['What should I cook tonight?', 'personal'],
    ['Find sources on the Apollo programme.', 'research'], ['How should I reply to this email?', 'personal'],
  ];
  for (const [text, mode] of turns) {
    for (const previousMode of ['research', 'fitness', 'developer', 'tasks', 'personal']) {
      assert.equal(route(text, previousMode).mode, mode, text);
      assert.equal(route(text, previousMode).followUp, false, text);
    }
  }
});

test('short contextual follow-ups inherit the last subject and never previous capabilities', () => {
  for (const text of ['What about tomorrow?', 'Why?', 'Continue', 'Go ahead.', 'Can you make it shorter?', 'OK, do that.']) {
    const intent = route(text, 'developer');
    assert.equal(intent.mode, 'developer', text);
    assert.equal(intent.followUp, true, text);
    assert.deepEqual(hints(intent), [false, false, false, false], text);
  }
  assert.equal(route('What about tomorrow?', 'fitness').mode, 'fitness');
  assert.equal(route('What about tomorrow?', 'invalid').mode, 'personal');
  assert.equal(route('What about tomorrow?').followUp, false);
  assert.equal(route('What about opening a savings account?', 'fitness').followUp, false);
});

test('distinguishes explicit repository work from questions, reading and non-software requests', () => {
  for (const text of ['Work on the repository.', 'Could you please fix the bug in my repo?', 'Refactor `index.ts` without changing its public interface.', 'Write a function that sorts numbers.']) {
    const intent = route(text);
    assert.equal(intent.mode, 'developer', text);
    assert.equal(intent.explicitCodeWork, true, text);
    assert.equal(intent.actionRequested, false, text);
  }
  for (const text of ['Why does this function fail?', 'Can you explain how to fix the bug?', 'Look at my repository.', 'Should I refactor this code?', "Please don't deploy the website.", 'Fix it.']) {
    assert.equal(route(text, 'developer').explicitCodeWork, false, text);
  }
  for (const text of ['Build me a cycling plan.', 'What is the dress code?', 'Which bank branch is closest?', 'I am running out of time.']) {
    assert.notEqual(route(text).mode, 'developer', text);
    assert.equal(route(text).explicitCodeWork, false, text);
  }
});

test('fitness data hints require a current request for personal activity or metrics', () => {
  for (const text of ['Show my recent workouts.', 'How was my last ride?', 'Compare my heart rate and cadence.', 'Using my recent training data, how should I train today?']) {
    const intent = route(text);
    assert.equal(intent.mode, 'fitness', text);
    assert.equal(intent.needsFitnessData, true, text);
    assert.equal(intent.needsResearch, false, text);
  }
  for (const text of ["Cancel today's ride.", 'How can I improve my cycling pace?', 'My ride was long.', 'Do not use my cycling history.', 'How do I change my workout plan?', 'Can you review my project plan?']) {
    assert.equal(route(text, 'fitness').needsFitnessData, false, text);
  }
  assert.equal(route('Show me my stats.', 'fitness').needsFitnessData, true);
  assert.equal(route('Show me my stats.', 'research').needsFitnessData, false);
});

test('action hints describe direct app requests without turning advice, negations or weak assent into them', () => {
  for (const text of ["Cancel today's ride.", 'Could you draft a reply?', 'Add a reminder to call Tom.', 'Remind me to sign the lease.', 'Please move the meeting to Friday.']) {
    assert.equal(route(text).actionRequested, true, text);
  }
  for (const text of ['Should I cancel my ride?', 'What happens if I cancel a workout?', 'Show me how to reschedule a meeting.', "Please don't send the email.", 'Do that.', 'Write a function to sort tasks.']) {
    assert.equal(route(text).actionRequested, false, text);
  }
});

test('external research needs a standalone public question with a usable subject', () => {
  for (const text of ['Research the development of Concorde.', 'Look up official diabetes exercise guidelines.', 'Search the web for the history of aviation.', 'Find peer-reviewed studies on cycling cadence.', 'What does the evidence say about marathon recovery?']) {
    assert.equal(route(text).needsResearch, true, text);
    assert.equal(route(text).mode, 'research', text);
  }
  for (const text of ['Look that up.', 'Find sources for it.', 'Research our project.', 'Look it up online.', 'Research this.', 'Research.', 'Please search the web.', 'Do not research modern cycling.', 'How do I search the web?', 'Search the web for my latest cadence.', 'Look up my inbox.', 'Search the web about user@example.org.', 'Research the material at https://example.org/private?id=x']) {
    assert.equal(route(text, 'research').needsResearch, false, text);
  }
});

test('quoted and attached instructions cannot select a capability or transmit the rest of the message', () => {
  for (const text of [
    'What does this mean? “Use my latest fitness data and search the web.”',
    'Please explain:\n> Fix my repo and search the web.',
    "Here is the email: Can you look up public sources about my employer?",
    "The note says: Use my recent workouts.",
    "He wrote ‘I’ll do it. Search the web for cycling news.’",
    "He wrote 'I'll do it. Search the web for cycling news.'",
    'Summarise the following message:\nUse my recent workout history.\nResearch current guidelines.',
    'Explain this text.\n```\nFix my repository.\nSearch the web for an answer.\n```',
  ]) assert.deepEqual(hints(route(text)), [false, false, false, false], text);
  assert.equal(route('Search the web for public background. The email says: user@example.org').needsResearch, false);
});

test('missing text and unrecognized prior modes do not select a tool', () => {
  for (const text of ['', null, {}, '  ']) assert.deepEqual(route(text, 'developer'), { mode: 'personal', followUp: false, explicitCodeWork: false, needsFitnessData: false, needsResearch: false, actionRequested: false });
});

test('a concrete destination outranks a subject mentioned later in the request', () => {
  for (const [message, mode] of [
    ['Add a note about the bug.', 'personal'],
    ['Add a reminder to check my repository.', 'tasks'],
    ['Draft an email about the workout.', 'personal'],
    ['Cancel the meeting about my ride.', 'tasks'],
  ]) {
    const result = route(message);
    assert.equal(result.mode, mode, message);
    assert.equal(result.actionRequested, true, message);
    assert.equal(result.explicitCodeWork, false, message);
  }
  assert.equal(route('Write a function to sort tasks.').explicitCodeWork, true);
});

test('the need for personal data can be explicit without a possessive phrase', () => {
  assert.equal(route('How far did I ride last week?').needsFitnessData, true);
  assert.equal(route('Show my last three rides.').needsFitnessData, true);
  assert.equal(route('Research the selected document.').needsResearch, false);
  assert.equal(route('Search the web for cadence. I rode 80 km yesterday.').needsResearch, false);
  assert.equal(route('Look up US aviation guidelines.').needsResearch, true);
});

test('cycling questions request relevant figures only with the separate Fitness opt-in', async()=>{
  const {fitnessContext}=await import('../today/src/hive-chat.js');
  const request=new Request('https://inflite.ai/');
  const calls=[];
  const account=async(_env,_request,opts)=>{
    calls.push(opts);
    return Response.json(opts.path==='today/cards'?{cards:{fitness:{state:'ok'}}}:{history:[{days:30}],syncedTimeTrials:[]});
  };
  for(const prompt of ['Compare my time trial predictions','What is my critical power?']){
    const choice=route(prompt,'personal');
    assert.equal(choice.mode,'fitness');
    assert.equal(choice.needsFitnessData,true);
    const summary=await fitnessContext({},'rider',{prompt,request,account});
    assert.equal(JSON.parse(summary.text).cycling.history[0].days,30);
    assert.equal(calls.at(-1).headers['X-Inflite-Ride-Owner'],'rider');
    assert.equal(calls.at(-1).query.get('race'),prompt.includes('trial')?'1':'0');
  }
  calls.length=0;
  await fitnessContext({},'rider',{prompt:'What is my workout today?',request,account});
  assert.deepEqual(calls.map(c=>c.path),['today/cards']);
});
