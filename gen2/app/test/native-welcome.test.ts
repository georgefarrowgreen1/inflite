// The first time as the app has it (../src/native/welcome-paper.ts). Somebody made up.
import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { NONE, turned } from '../src/parts/shows.ts'; import type { FirstSays } from '../src/native/first.ts'; import { sceneIn } from '../src/native/way-in.ts'; import { welcomePaper, type Asked } from '../src/native/welcome-paper.ts'; import type { LateParts } from '../src/native/parts-late.ts';
const scene = sceneIn(Date.parse('2026-12-30T09:30:00Z'), 'Europe/London'), nothing = () => {}, day = (o: Partial<Extract<FirstSays, { is: 'day' }>> = {}): FirstSays => ({ is: 'day', calendars: [], open: nothing, next: 'Open InFlite', go: nothing, ...o }), back = (o: Partial<Extract<FirstSays, { is: 'back' }>> = {}): FirstSays => ({ is: 'back', device: false, key: false, trusted: false, to: nothing, ...o });
const paper = (o: Partial<Asked> = {}) => { const p = welcomePaper({ is: day(), name: 'Priya', shows: NONE, chosen: false, scene, notes: [], ...o }); isPaper({ at: '/welcome', ...p }); return { p, first: p.parts.find((x) => x.k === 'first') as Extract<LateParts, { k: 'first' }> }; };

test('what’s in their days: each is there until it’s left out, and it’s over the lake', () => {
  const { p, first } = paper({ shows: turned(NONE, 'money', false) }); fixture('welcome', { at: '/welcome', ...p }); assert.equal(first.big, 'Hello, Priya. What’s in your days?'); assert.deepEqual([p.look, first.at, first.steps, first.next.label, first.next.kind], ['full', 1, 3, 'Next', 'go']); assert.deepEqual(first.pills!.map((x) => [x.id, x.label, x.on]), [['shows:weather', 'Weather', true], ['shows:birthdays', 'Birthdays', true], ['shows:trips', 'Trips', true], ['shows:training', 'Training', true], ['shows:money', 'Money', false]]);
  assert.equal(paper({ name: '' }).first.big, 'Hello. What’s in your days?');
});
test('a way back in comes first, and it can be left for later until there is one', () => {
  const none = paper({ is: back() }).first; assert.deepEqual([none.at, none.next.label, none.ways!.map((w) => w.id)], [0, 'Do this later', ['way:back-device', 'way:back-key', 'way:back-trust']]); const one = paper({ is: back({ key: true }) }).first; assert.equal(one.next.label, 'Continue'); assert.deepEqual(one.ways!.map((w) => !!w.done), [false, true, false]);
});
test('and last what starts their day, with what’s on already said', () => {
  const none = paper({ chosen: true }).first; assert.deepEqual([none.at, none.next.label, none.ways!.map((w) => w.title)], [2, 'Open InFlite', ['Say where home is', 'Connect a calendar', 'Morning summary']]); const some = paper({ chosen: true, is: day({ home: 'Keswick', calendars: ['Work', 'Family'], morning: '07:30' }) }).first; assert.deepEqual(some.ways!.map((w) => [w.title, w.detail, w.done]), [['Home', 'Keswick', true], ['Calendar', 'Work and Family', true], ['Morning summary', 'At 07:30', true]]);
  assert.equal(paper({ chosen: true, is: day({ calendars: undefined }) }).first.ways!.length, 2, 'a guest has no calendars to connect');
});
