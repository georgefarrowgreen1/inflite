// Adding something by saying it (../src/native/say-it.ts): what's lifted out of a line, and what's left as its name. Everyone and everywhere in it is made up.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs'; import { heard } from '../src/native/say-it.ts'; import type { Paper } from '../src/native/paper.ts'; import { check, newItemOf } from '../src/parts/draft.ts';
const c = { now: Date.parse('2026-10-15T08:00:00Z'), zone: 'Europe/London', today: '2026-10-15' }, people = [{ id: 'p1', name: 'Priya Shah' }, { id: 'p2', name: 'Tom Bright' }, { id: 'p3', name: 'Tom Hale' }], say = (s: string, o: Parameters<typeof heard>[2] = {}) => heard(s, c, { people, ...o });

test('a plan has its day, its time, its place and who it’s with lifted out', () => {
  const h = say('Lunch with Priya at the Bridge on Saturday at one'); assert.deepEqual([h.sort, h.draft.title, h.draft.day, h.draft.from, h.draft.to, h.draft.place, h.draft.people], ['event', 'Lunch with Priya', '2026-10-17', '13:00', '14:30', 'The Bridge', ['p1']]); assert.deepEqual(h.bits.map((b) => b.of), ['when', 'where', 'who']); assert.match(h.bits[0]!.text, /^Saturday.*, 13:00 to 14:30$/); assert.deepEqual(check(h.draft), {}); assert.equal(newItemOf(h.draft).starts, '2026-10-17T12:00:00.000Z');
  assert.deepEqual(say('Lunch with Tom tomorrow').draft.people, [], 'there are two of them, so neither’s meant');
});
test('somebody’s known whatever letter their name ends in, and only by the whole of it', () => {
  const who = (s: string, ...names: string[]) => heard(s, c, { people: names.map((name, i) => ({ id: String(i), name })) }).draft.people; assert.deepEqual(who('Lunch with Zoë on Saturday at one', 'Zoë Lind'), ['0']); assert.deepEqual(who('Lunch with Priya and André tomorrow', 'Priya Shah', 'André'), ['0', '1']); assert.deepEqual(who('Lunch with Samir tomorrow', 'Sam Hale'), []); assert.deepEqual(who('Lunch with Annë tomorrow', 'Ann Hale'), []);
});
test('something to do is that whatever time it’s at, and what’s said once a week comes round', () => {
  const h = say('Call the builder tomorrow at 10'); assert.deepEqual([h.sort, h.draft.title, h.draft.day, h.draft.from], ['todo', 'Call the builder', '2026-10-16', '10:00']); assert.equal(say('Water the tomatoes').draft.day, ''); assert.deepEqual(say('Water the tomatoes').bits, []); const bins = say('Bins out every Tuesday'); assert.equal(bins.draft.repeat!.every, 'week'); assert.deepEqual(bins.bits.map((b) => b.of), ['when', 'often']); assert.deepEqual(check(bins.draft), {});
});
test('what they’ve chosen isn’t guessed at, and the day it was opened from is the day', () => {
  assert.deepEqual([say('Ideas for Saturday', { sort: 'note' }).draft.title, say('Ideas for Saturday', { sort: 'note' }).bits.length], ['Ideas for Saturday', 0]); const h = say('Dentist', { sort: 'event', over: { day: '2026-10-20' } }); assert.deepEqual([h.draft.day, h.draft.allDay], ['2026-10-20', true]); assert.ok(say('Lunch on 31 November').wrong);
  const days = say('Walking in Wales 3 to 6 November', { sort: 'event' }).draft; assert.deepEqual([days.day, days.until, days.allDay], ['2026-11-03', '2026-11-06', true]);
});
test('somebody’s words from another day are read as of then, and named from today', () => {
  const was = { ...c, now: Date.parse('2026-10-13T08:00:00Z'), today: '2026-10-13' }, h = say('Lunch tomorrow at one', { read: was }); assert.deepEqual([h.draft.day, h.draft.from], ['2026-10-14', '13:00']); assert.match(h.bits[0]!.text, /^Yesterday, 13:00/); assert.equal(say('Lunch on Saturday at one', { read: was }).draft.day, '2026-10-17');
  assert.equal(say('Lunch tomorrow at one').draft.day, '2026-10-16', 'typed now, it’s meant now'); assert.equal(say('Lunch at one', { read: was }).draft.day, '2026-10-13', 'a time and no day was that day’s'); assert.equal(say('Bring proper boots', { read: was, sort: 'event' }).draft.day, '2026-10-15', 'nothing of when is today');
});
test('where each thing was said is known, for it to lift out of the words there', () => {
  const at = (s: string) => say(s).marks.map((m) => [m.of, s.slice(...m.at)]);
  assert.deepEqual(at('Lunch with Priya at the Bridge on Saturday at one'), [['who', 'Priya'], ['where', 'the Bridge'], ['when', 'Saturday at one']]); assert.deepEqual(at('  Call the builder tomorrow at 10'), [['when', 'tomorrow at 10']]); assert.deepEqual(at('Bins out every Tuesday'), [['often', 'every Tuesday']]); assert.deepEqual(at('Water the tomatoes'), []);
});
test('one that’s moved off what it ran into is as long as it was', () => {
  const h = say('Lunch with Priya on Saturday at one', { at: { day: '2026-10-18', from: '15:00' } }); assert.deepEqual([h.draft.day, h.draft.from, h.draft.to, h.draft.title], ['2026-10-18', '15:00', '16:30', 'Lunch with Priya']);
});
test('the app’s own example is what the sheet comes to', () => {
  const words = 'Lunch with Priya on Saturday at one', h = say(words), glyph = { when: 'calendar', often: 'repeat', where: 'pin', who: 'people' }, kinds = [['Plan', 'calendar'], ['To-do', 'check'], ['Note', 'note'], ['List', 'list']], row = (title: string, g: string) => ({ id: `open:${title}`, title, glyph: g, press: `open:${title}` });
  const paper: Paper = { at: '/~over', title: 'Add', look: 'plain', focus: 'type:Say it', parts: [
    { id: 'type:Say it', k: 'input', label: 'Say it', kind: 'text', value: words, most: 500, holds: 'Lunch with Priya on Saturday at one', said: { marks: h.marks.map((m) => m.at), bits: h.bits.map((b) => ({ id: `open:${b.text}`, label: b.text, glyph: glyph[b.of], of: h.marks.findIndex((m) => m.of === b.of) })) } },
    { id: 'choose:What it is', k: 'choose', label: 'What it is', items: kinds.map(([label, g], i) => ({ id: String(i), label: label!, glyph: g! })), on: '0' },
    { id: 'list:Say more about it', k: 'list', rows: [row('Say more about it', 'edit'), row('File or scan', 'file'), row('Route', 'route'), row('Something else', 'more')] }, { id: 'acts:Add it', k: 'acts', acts: [{ id: 'press:Add it', label: 'Add it', kind: 'go' }] }] };
  const at = new URL('../../ios/Fixtures/papers/paper-read-add.json', import.meta.url); if (process.env.WRITE) writeFileSync(at, `${JSON.stringify(paper, null, 2)}\n`); assert.deepEqual(JSON.parse(readFileSync(at, 'utf8')), paper);
});
