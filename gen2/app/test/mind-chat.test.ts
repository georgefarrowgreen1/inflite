// Somebody only being friendly is answered as a friend would: nothing's looked up, nothing old's brought out, and nothing's laid out but what's left of today.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { talkOf } from '../src/screens/ask/mind/chat.ts';
import { mind, minded, type Tried } from '../src/screens/ask/mind/mind.ts';
import type { Brain, Read, Run } from '../src/screens/ask/mind/types.ts';
import { records } from './ask-world.ts';

const read = (async (name: string) => { throw new Error(`nobody reads ${name}`); }) as unknown as Read;
const says = (...all: unknown[]): Brain & { runs: Run[] } => { const runs: Run[] = []; return { size: 'large', room: 8192, name: 'stand-in', runs, async run(o) { runs.push(o); const json = all[runs.length - 1]; return json === undefined || json === null ? null : { text: '', json }; } }; };
const ask = async (asked: string, b: Brain) => (await mind(asked, { on: '/', trial: { r: records(), brain: b, read, known: [] } satisfies Tried }));
beforeEach(() => { minded.value = []; });

test('what’s only friendly, and what’s asking for something', () => {
  for (const [t, is] of [['Hey', 'hello'], ['Hi there!', 'hello'], ['Morning 👋', 'hello'], ['Happy new year!', 'hello'], ['Hey, how’s it going?', 'how'], ['Thanks so much', 'thanks'], ['Cool', 'well'], ['I’m bored', 'mood'], ['I’m feeling a bit down today', 'mood'], ['Good night', 'bye'], ['Who are you?', 'who']] as const) assert.equal(talkOf(t), is, t);
  for (const t of ['Morning, what’s on today?', 'Hey what’s on', 'Thank Ada for dinner', 'Good weather today?', 'Lunch', 'I’m tired', 'How’s Ada', 'How are my rides going', 'Evening ride', 'I’m ill', 'Hello Fresh order', 'Great North Run', 'Right, move the dentist', '']) assert.equal(talkOf(t), null, t);
});
test('a hello has no look-ups, what’s left of today with it, and nothing older', async () => {
  const b = says({ title: 'Morning', says: 'Dinner at Tom’s is at 19:00.', blocks: [{ kind: 'list', items: [{ a: 'An old ride' }] }], next: ['What’s on tomorrow?'] }), m = await ask('Hey', b); assert.equal(b.runs.length, 1); assert.ok(!b.runs[0]!.looks?.length); assert.match(b.runs[0]!.text, /Dinner at Tom’s/); assert.equal(m.state, 'made'); assert.equal(m.reply!.title, 'Morning');
  assert.deepEqual(m.reply!.blocks.map((x) => x.b), ['finds']); const f = m.reply!.blocks[0]!; assert.ok(f.b === 'finds' && f.items.every((i) => /^Today/.test(i.detail ?? ''))); assert.doesNotMatch(JSON.stringify(m), /old ride/); assert.equal(m.picture, undefined);
});
test('what isn’t so, or only says it back, is asked for again, and then InFlite’s own words are there', async () => {
  const b = says({ title: 'Hey' }, { title: 'Morning', says: 'Dinner at Tom’s is at 21:45.' }), m = await ask('Hey', b); assert.equal(b.runs.length, 2); assert.match(b.runs[1]!.text, /only says what they said/); assert.doesNotMatch(JSON.stringify(m), /21:45/); assert.ok(m.reply!.title);
  const none = await ask('Hey', says(null)); assert.equal(none.reply!.title, 'Good morning'); assert.match(none.reply!.says!, /Next is Yoga at 18:00/); assert.equal((await ask('Thanks', says(null))).reply!.title, 'Any time'); assert.deepEqual((await ask('Thanks', says({ title: 'Any time' }))).reply!.blocks, []);
});
