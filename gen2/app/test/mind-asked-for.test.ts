// A question is answered, and nothing else: nothing's put in a diary that wasn't asked for, no page ever has on it what InFlite says to the model, and a button says what it does.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { forIt, noName, onlyAsks, withoutThat } from '../src/screens/ask/mind/asked-for.ts';
import { asksNext, talkOf } from '../src/screens/ask/mind/chat.ts';
import { everyLook, forThat } from '../src/screens/ask/mind/looks.ts';
import { mind, minded, type Tried } from '../src/screens/ask/mind/mind.ts';
import { fitting } from '../src/screens/ask/mind/once.ts';
import { draftOf, nothingHeld, replyFrom } from '../src/screens/ask/mind/reply.ts';
import { trying } from '../src/screens/ask/mind/store.ts';
import type { Args, Brain, Change, Read, Run } from '../src/screens/ask/mind/types.ts';
import { records } from './ask-world.ts';

const read = (async (name: string) => { throw new Error(`nobody reads ${name}`); }) as unknown as Read;
const doing = (go: (o: Run) => Promise<unknown>): Brain & { runs: Run[] } => { const runs: Run[] = []; return { size: 'large', room: 8192, name: 'stand-in', runs, async run(o) { runs.push(o); const json = await go(o); return { text: JSON.stringify(json), json }; } }; };
const use = async (o: Run, name: string, a: Args) => { const l = o.looks?.find((x) => x.name === name); return l ? (await l.run(a, o.ctx!)).text : `(it has no ${name})`; };
const tried = (brain: Brain, o: Partial<Tried> = {}): Tried => ({ r: records(), brain, read, known: [], ...o });
const ENOUGH = 'That’s enough looking things up. Answer now, from what was found.';
beforeEach(() => { minded.value = []; trying.value = false; });

/** What a model does when it's lost: it puts days and InFlite's own words in the diary, looks for them, and hands on what it was told. */
const lost = () => doing(async (o) => { const said: string[] = []; for (const title of ['Thursday', 'Weather', 'People']) said.push(await use(o, 'add_thing', { kind: 'event', title, when: 'Thursday' })); await use(o, 'search_everything', { words: 'days, changes, finding, training' }); return { title: 'Thursday', says: 'Dinner is at 19:00.', blocks: [{ kind: 'words', text: [...said, ENOUGH].join('\n\n') }], keep: 'Tick off' }; });
for (const q of ['What’s next for you?', 'What’s next for me?', 'What’s next?', 'What’s on Thursday?', 'When’s the dentist?', 'Is it going to rain?', 'Who’s coming on Saturday?', 'Put something in for Thursday']) test(`a model that’s lost puts nothing in for “${q}”`, async () => {
  const m = await mind(q, { on: '/', trial: tried(lost()) }), page = JSON.stringify(m.reply ?? {}); assert.equal(m.change, undefined, page); assert.equal(m.reply?.keep, undefined, page); assert.doesNotMatch(page, /looking things up|say yes|their yes|no time was said|Tick off/, page);
});
test('what’s next is read off the diary, with nothing thought up', async () => {
  const b = lost(); for (const q of ['What’s next?', 'what’s next for me', 'What have I got next?', 'What’s coming up?']) { const m = await mind(q, { on: '/', trial: tried(b) }); assert.equal(m.reply!.title, 'Yoga at 18:00', q); assert.equal(m.reply!.says, 'After that it’s Dinner at Tom’s at 19:00.'); } assert.equal(b.runs.length, 0);
  // (a ride for no time in particular is next too)
  const r = records(), days = r.days; const only = (all: Awaited<ReturnType<typeof days>>) => all.map((d) => ({ ...d, moments: d.moments.filter((m) => m.type === 'activity').map((m) => { const { at: _, until: __, ...x } = m; return { ...x, slot: 'all-day' as const }; }) })) as typeof all;
  const m = await mind('What’s next?', { on: '/', trial: tried(b, { r: Object.assign(Object.create(Object.getPrototypeOf(r) as object), r, { days: async (...a: Parameters<typeof days>) => only(await days.apply(r, a)) }) as typeof r }) }); assert.match(m.reply!.title, /ride, (?:today|tomorrow|\w+day)/i);
  for (const q of ['What’s next on the list?', 'What should I do next?', 'When’s my next ride?', 'What’s next for the kitchen?']) assert.equal(asksNext(q), false, q);
});
test('what’s asked of Ask itself is only friendly', () => { for (const q of ['What’s next for you?', 'What are you up to today?', 'What are your plans for the weekend?', 'How was your day?', 'What’s new with you?']) assert.equal(talkOf(q), 'how', q); for (const q of ['What’s next for Tom?', 'What are my plans for the weekend?', 'What are you doing with my mail?', 'How was my week?']) assert.equal(talkOf(q), null, q); });

test('only asked, or asked to do something', () => {
  for (const q of ['What’s next?', 'What’s on Thursday?', 'Is it going to rain?', 'Who’s coming on Saturday?', 'When is the dentist?', 'What’s on my list?', 'What’s the plan for Saturday?', 'Hey, how did my ride go?', 'Do I have anything on tonight?', 'Did Ben reply?'.replace('reply', 'answer'), 'How far did I ride last week?', 'Has Tom answered?', 'What was that note about?']) assert.equal(onlyAsks(q), true, q);
  for (const q of ['Move my ride to Saturday', 'What should I do tonight?', 'Can you put lunch in?', 'When can I fit a ride in?', 'How about a ride tomorrow?', 'What if I move the dentist?', 'Have lunch with Ben on Friday', 'Do my shopping list', 'Is it too late to cancel the dentist?', 'What do I need to pack?', 'Dentist Thursday 9', 'I’m ill', 'Will you tell Tom I’m late?', 'What would be better?', 'Why not make it eight?']) assert.equal(onlyAsks(q), false, q);
});
test('what may change anything is there for whoever asks for it, and for nobody else', async () => {
  const all = await everyLook(), names = (asked: string, o = {}) => Object.values(forThat(all, { asked, before: [], ...o })).flat().map((l) => l.name), some = Object.values(all).flat().map((l) => l.name);
  const plain = names('What’s on Thursday?'); for (const n of ['add_thing', 'move_thing', 'remove_thing', 'tick_off', 'write_message', 'invite_people', 'plan_trip', 'remember', 'make_session', 'make_plan']) { assert.ok(some.includes(n), n); assert.ok(!plain.includes(n), n); } for (const n of ['read_day', 'weather', 'people', 'search_everything', 'read_mail', 'money', 'read_training']) assert.ok(plain.includes(n), n);
  assert.deepEqual(names('Move my ride to Saturday'), some); assert.deepEqual(names('Is that better?', { change: {} }), some); assert.deepEqual(names('What’s this?', { seen: {} }), some); assert.ok(!names('What’s a hard ride for today?').includes('make_session'), 'a question’s told, and nothing’s put forward for it'); { const { WHOLE } = await import('../src/screens/ask/next/whole.ts'); WHOLE.on = false; try { assert.ok(names('What’s a hard ride for today?').includes('make_session')); } finally { WHOLE.on = true; } } assert.ok(names('How’s my training going?').includes('looking_back'));
});
test('a day isn’t a name, and nor’s a word of InFlite’s', () => {
  for (const t of ['Thursday', 'thursday 7 january', 'Weather', 'People', 'Tomorrow evening', 'Event', 'To-do', '', '7 May']) assert.equal(noName(t, 'What’s next for you?'), true, t); for (const t of ['Dinner', 'Weather station talk', 'May', 'Day out with Ada', 'Bank holiday', 'June’s party']) assert.equal(noName(t, 'x'), false, t);
  assert.equal(noName('Training', 'Put training in on Thursday'), false); assert.equal(noName('Thursday', 'Put something in for Thursday'), true);
});

test('all that’s said to the model stays off the page', () => {
  const dir = new URL('../src/screens/ask/mind/', import.meta.url), said = [...readFileSync(new URL('../../ios/App/MindShapes.swift', import.meta.url), 'utf8').matchAll(/static let (?:already|enough|couldnt) = "([^"]+)"/g)].map((m) => m[1]!); assert.equal(said.length, 3);
  for (const f of readdirSync(dir).filter((x) => /^(?:looks|coach).*\.ts$/.test(x))) said.push(...[...readFileSync(new URL(f, dir), 'utf8').matchAll(/'(Ask (?:them|which)\b[^']*)'/g)].map((m) => m[1]!)); assert.ok(said.length > 14, `${said.length}`);
  for (const s of said) assert.equal(withoutThat(s), '', s); assert.equal(withoutThat(`Dinner’s at 19:00.\n\nWeather, Thursday 14 January\nWorth knowing before they say yes: Thursday: no time was said.\n${ENOUGH}`), 'Dinner’s at 19:00.\n\nWeather, Thursday 14 January');
  for (const s of ['Ask them what they charge, and how long it takes.', 'Ask for a table by the window.', 'Nothing was found for that.', 'It could be the boiler.', 'Say yes to the first one.', 'Use the ripe ones first.\n\nThen the rest.', '1. Boil the kettle.\n2. Wait 3.5 minutes!']) { assert.equal(forIt(s), false, s); assert.equal(withoutThat(s), s); }
  const d = draftOf({ title: ENOUGH, says: `It’s dry. ${ENOUGH}`, blocks: [{ kind: 'list', items: [{ a: 'Bread' }, { a: ENOUGH }] }, { kind: 'words', text: ENOUGH }] }, nothingHeld())!; assert.equal(d.title, ''); assert.equal(d.says, 'It’s dry.'); assert.deepEqual(d.laid.map((l) => l.block), [{ id: 'r0', b: 'list', items: ['Bread'] }]); assert.deepEqual(draftOf({ title: 'Dry', next: ['What’s next for you?', 'What’s your goal?', 'What’s next for me?'] }, nothingHeld())!.next, ['What’s next for me?']);
});
test('a button says what it’ll do', () => {
  const step = (o: object) => ({ id: 's', do: 'create', when: 'Thursday', say: 'Lunch on Thursday.', ...o }), keep = (label: string, keep_: string, ...steps: object[]) => replyFrom({ title: 'Ready', laid: [], next: [], keep: label }, { held: nothingHeld(), change: { steps, blocks: [], keep: keep_ } as unknown as Change }).keep;
  assert.equal(keep('Tick off', 'Add it', step({})), 'Add it'); assert.equal(keep('Tick off', 'Tick it off', step({ do: 'change', when: 'Done', say: 'Tick off “Bread”.' })), 'Tick off'); assert.equal(keep('Send it', 'Add it', step({})), 'Add it'); assert.equal(keep('Keep it', 'Keep and send', step({})), 'Keep and send'); assert.equal(keep('Send to Ben', 'Send it'), 'Send to Ben');
  assert.equal(keep('Remove lunch', 'Add it', step({})), 'Add it'); assert.equal(keep('Cancel lunch', 'Remove it', step({ do: 'remove', say: 'Remove lunch.' })), 'Cancel lunch'); assert.equal(keep('Book lunch', 'Add it', step({})), 'Book lunch');
});
test('something found by a word nobody said isn’t what they meant', () => {
  const f = (id: string, title: string) => ({ id, glyph: 'bike' as const, tone: 'go' as const, title, detail: '2 June 2018' }), finds = [f('a', 'Training camp'), f('b', 'Trip to the coast'), f('c', 'Boiler service')], o = { searched: new Set(['a', 'b', 'c']), by: ['training trip', 'boiler'] };
  assert.deepEqual(fitting(finds, { ...o, asked: 'What’s on Thursday?', page: { title: 'Nothing on Thursday', blocks: [] } }), []); assert.deepEqual(fitting(finds, { ...o, asked: 'Who mended the heating?', page: { title: 'Dave did the boiler', blocks: [] } }).map((x) => x.id), ['c']); assert.deepEqual(fitting(finds, { ...o, asked: 'Where was that trip?', page: { title: 'The coast', blocks: [] } }).map((x) => x.id), ['b']);
});
