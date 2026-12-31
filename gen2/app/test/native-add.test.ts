// The sheet something's added by, as the app draws it (../src/native/letter-add.ts, letter-told.ts): the line it's said in, what it came to, and every sort of thing there is. Everyone in it is made up.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync, writeFileSync } from 'node:fs';
import { addPaper, type Told } from '../src/native/letter-add.ts'; import { thenOf, toldOf } from '../src/native/letter-told.ts'; import type { Paper, Part } from '../src/native/paper.ts'; import { heard, type Sort } from '../src/native/say-it.ts'; import { isPaper } from './native-good.ts';
const c = { now: Date.parse('2026-12-30T09:41:00Z'), zone: 'Europe/London', today: '2026-12-30' }, people = [{ id: 'p1', name: 'Tom Marsh' }, { id: 'p2', name: 'Priya Shah' }], ADD = new URL('../../ios/Fixtures/papers/paper-add.json', import.meta.url);
type Adding = Extract<Part, { k: 'adding' }>; const adding = (p: Omit<Paper, 'at'>): Adding => p.parts.find((x): x is Adding => x.k === 'adding')!, say = (s: string, sort?: Sort) => heard(s, c, { people, ...(sort ? { sort } : {}) });
type Day = NonNullable<Parameters<typeof thenOf>[1]>; const hour = (time: string, temp: number) => ({ time, at: `2027-01-01T${time}:00Z`, temp, rain: false, mm: 0, wind: 6, sky: 'moon', label: 'Clear' }), day = (moments: { title: string; at: string; until: string }[] = [], hours = [hour('18:00', 2), hour('19:00', 1)]) => ({ date: '2027-01-01', zone: c.zone, moments: moments.map((m, i) => ({ id: `m${i}`, type: 'event', slot: 'timed', ...m })), weather: { hours } }) as unknown as Day;
/** The sheet as it's read, as say-it.tsx sets it out for an app from 8 on. */
function sheet(words: string, o: { sort?: Sort; runs?: string; free?: string[]; error?: string } = {}): Omit<Paper, 'at'> {
  const h = say(words, o.sort), glyph = { when: 'calendar', often: 'repeat', where: 'pin', who: 'people' }, row = (title: string, g: string) => ({ id: `row:${title}`, title, glyph: g, press: `open:row:${title}` }), kinds = [['Plan', 'calendar', 'event'], ['To-do', 'check', 'todo'], ['Note', 'note', 'note'], ['List', 'list', 'list']];
  return { title: 'Add', look: 'plain', focus: 'type:Say it', parts: [
    { id: 'type:Say it', k: 'input', label: 'Say it', kind: 'text', value: words, most: 500, holds: 'Lunch with Priya on Saturday at one', said: { marks: h.marks.map((m) => m.at), bits: h.bits.map((b) => ({ id: `open:row:${b.text}`, label: b.text, glyph: glyph[b.of], of: h.marks.findIndex((m) => m.of === b.of) })) } },
    ...(o.error ? [{ id: `note:${o.error}`, k: 'note', text: o.error, bad: true } satisfies Part] : []), ...(o.runs ? [{ id: `say:${o.runs}`, k: 'say', text: o.runs, quiet: true, size: 2 } satisfies Part] : []), ...(o.free ? [{ id: `acts:${o.free[0]}`, k: 'acts', acts: o.free.map((x) => ({ id: `press:${x}`, label: x })) } satisfies Part] : []),
    { id: 'choose:What it is', k: 'choose', label: 'What it is', items: kinds.map(([label, g], i) => ({ id: String(i), label: label!, glyph: g! })), on: words || o.sort ? String(kinds.findIndex((k) => k[2] === h.sort)) : '' },
    { id: 'list:Say more about it', k: 'list', rows: [row('Say more about it', 'edit'), row('File or scan', 'file'), row('Route', 'route'), row('Trip', 'trip'), row('Person', 'people'), row('Bill', 'money'), row('Place', 'pin')] }, { id: 'acts:Add it', k: 'acts', acts: [{ id: 'press:Add it', label: 'Add it', kind: 'go' }] }] };
}
const TOM = { id: 'p1', name: 'Tom Marsh' }, WORDS = 'Dinner with Tom on Friday at seven', told = (s: string, then?: Told['then'], faces = [] as Told['who']) => toldOf(say(s), { today: c.today, faces, then });

test('the app’s own example is what the sheet comes to', () => {
  const paper: Paper = { at: '/~over', ...addPaper(sheet(WORDS), told(WORDS, thenOf(say(WORDS), day(), [], c), [TOM])) }; isPaper(paper); const a = adding(paper), card = a.card!;
  assert.deepEqual([card.title, card.leaf, card.when, card.foot], ['Dinner with Tom', { week: 'Fri', day: '1', month: 'January' }, '19:00 to 21:00', { glyph: 'moon', text: '1° and clear. You’re free' }]); assert.deepEqual(a.say.marks.map((m) => WORDS.slice(...m)), ['Tom', 'Friday at seven']); assert.equal(a.main.id, 'press:Add it');
  if (process.env.WRITE) writeFileSync(ADD, `${JSON.stringify(paper, null, 2)}\n`); assert.deepEqual(JSON.parse(readFileSync(ADD, 'utf8')), paper);
});
test('every sort of thing is there, and each is pressed as it is on the sheet', () => {
  const a = adding(addPaper(sheet(WORDS), told(WORDS))); assert.deepEqual(a.kinds.map((k) => k.label), ['Plan', 'To-do', 'Note', 'List', 'Route', 'Trip', 'File', 'Person']); assert.deepEqual(a.more.map((k) => k.label), ['Bill', 'Place', 'All of it']); assert.deepEqual(a.kinds.filter((k) => k.on).map((k) => [k.press, k.value]), [['choose:What it is', '0']]);
  const was = sheet(WORDS), all = new Set(JSON.stringify(was).match(/(?:open:row|press|choose|type):[^"]+/g)!.filter((id) => !/Friday|With/.test(id))), now = JSON.stringify(addPaper(was, told(WORDS))); for (const id of all) assert.ok(now.includes(id), `${id} is lost`);
});
test('what it runs into is said on the card, with the times near it that are free', () => {
  const a = adding(addPaper(sheet(WORDS, { runs: 'Overlaps Quiz night, 19:30 to 21:30', free: ['Free at 17:15', 'Saturday, 16:45'] }), told(WORDS, thenOf(say(WORDS), day([{ title: 'Quiz night', at: '2027-01-01T19:30:00Z', until: '2027-01-01T21:30:00Z' }]), [], c)))); assert.deepEqual(a.card!.foot, { glyph: 'moon', text: '1° and clear. Overlaps Quiz night, 19:30 to 21:30', bad: true }); assert.deepEqual(a.card!.moves.map((m) => m.id), ['press:Free at 17:15', 'press:Saturday, 16:45']);
});
test('they’re only said to be free when it’s known', () => {
  const h = say(WORDS); assert.equal(thenOf(h, undefined, [], c), undefined); assert.equal(thenOf(h, { ...day(), weather: null }, [{ source: 'calendar' }], c), undefined); assert.deepEqual(thenOf(h, { ...day(), weather: null }, [], c), { glyph: 'calendar', free: 'You’re free' });
  assert.equal(thenOf(say('Lunch on Friday'), day(), [], c)!.free, 'You’ve nothing on that day'); assert.equal(thenOf(say('Call Tom on Friday at ten'), day(), [], c), undefined); assert.equal(thenOf(h, day([{ title: 'Quiz night', at: '2027-01-01T19:30:00Z', until: '2027-01-01T21:30:00Z' }]), [], c)!.free, 'You have Quiz night at 19:30');
});
test('a holiday or a trip that day is said, and a time that’s being voted on isn’t somewhere to be', () => {
  const on = (o: { id?: string; type?: string; slot?: string; title: string; at?: string; until?: string }[]) => ({ ...day(), weather: null, moments: o.map((m, i) => ({ id: `m${i}`, type: 'event', slot: 'all-day', ...m })) }) as unknown as Day, lunch = say('Lunch on Friday'), h = say(WORDS), free = (d: Day, x = h) => thenOf(x, d, [], c), away = { title: 'Holiday in Wales' }, quiz = { title: 'Quiz night', slot: 'timed', at: '2027-01-01T19:30:00Z', until: '2027-01-01T21:30:00Z' };
  assert.equal(free(on([away]), lunch)!.free, 'Holiday in Wales is on that day'); assert.deepEqual(free(on([{ ...away, type: 'trip' }])), { glyph: 'calendar', free: 'Holiday in Wales is on that day' }); assert.equal(thenOf(lunch, on([away]), [{ source: 'calendar' }], c), undefined);
  const both = free(on([away, quiz]))!; assert.deepEqual([both.free, both.busy], ['You have Quiz night at 19:30', true]); assert.equal(free(on([away, quiz]), lunch)!.free, 'You have Quiz night that day');
  for (const [type, id] of [['person', 'p1'], ['money', 'm1'], ['activity', 'a1'], ['event', 'pln_1'], ['event', 'e1#2'], ['trip', 't1#0']] as const) assert.equal(free(on([{ title: 'Something', type, id }]), lunch)!.free, 'You’ve nothing on that day', type);
  const votes = [1, 2, 3].map((n) => ({ ...quiz, title: 'Team dinner?', id: `e1#${n}` })); assert.equal(free(on(votes), lunch)!.free, 'You’ve nothing on that day'); assert.deepEqual(free(on([...votes, { ...quiz, id: 'pln_2' }])), { glyph: 'calendar', free: 'You’re free' });
  assert.ok(free(on([{ title: 'A very long name for it '.repeat(20) }]), lunch)!.free!.length < 90);
});
test('nothing said yet has no card, what’s wrong is said, and another sheet’s left as it was', () => {
  const none = addPaper(sheet(''), null); assert.equal(adding(none).card, undefined); assert.ok(!adding(none).kinds.some((k) => k.on)); assert.ok(addPaper(sheet('', { error: 'Say what it is.' }), null).parts.some((x) => x.k === 'note' && x.bad));
  const other: Omit<Paper, 'at'> = { title: 'New note', look: 'plain', parts: [{ id: 'type:Title', k: 'input', label: 'Title', kind: 'text', value: '' }] }; assert.equal(addPaper(other, null), other);
});
test('something to do, a note and a repeat each say what they are', () => {
  const todo = told('Call the builder tomorrow at 10'); assert.deepEqual([todo.glyph, todo.when, todo.leaf?.week], ['check', 'At 10:00', 'Thu']); const bare = told('Water the tomatoes'); assert.deepEqual([bare.leaf, bare.when], [undefined, undefined]); assert.equal(told('Bins out every Tuesday').more, 'Every Tuesday'); assert.equal(toldOf(say('Paint', 'note'), { today: c.today, faces: [] }).glyph, 'note'); assert.equal(toldOf(say('Walking 3 to 6 January', 'event'), { today: c.today, faces: [] }).when, 'Until 6 January');
});
