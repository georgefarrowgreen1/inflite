// The bin as the app has it (../src/native/bin-paper.ts). Made-up things.
import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { addDays } from '../src/parts/words.ts';
import { keyOf, type Binned, type Gone, type Letter } from '../src/parts/bin.ts'; import { backId, binPaper, groupOf, openId, whatIn, type Asked } from '../src/native/bin-paper.ts'; import type { Part } from '../src/native/paper.ts';
const now = Date.parse('2026-12-30T09:41:00Z'), around = { zone: 'Europe/London', now, placeOf: (s: string) => s === 'spc_home' ? 'Home' : '' };
const thing = (id: string, title: string, ago: number, o: Partial<Binned> = {}): Gone => { const day = addDays('2026-12-30', -ago); return { of: 'thing', row: { id, type: 'document', kind: 'note', title, space: 'me', source: 'inflite', updated: `${day}T08:00:00Z`, removed: `${day}T08:00:00Z`, goes: `${addDays(day, 30)}T08:00:00Z`, inside: 0, mine: true, ...o } as Binned }; };
const letter = (o: Partial<Letter> = {}): Gone => ({ of: 'letter', row: { id: 'thr_1', subject: 'Parking', from: 'Priya Shah', address: 'priya@example.com', preview: '', at: '2026-12-20T08:00:00Z', labels: [], unread: false, ...o } as unknown as Letter });
const rows = [thing('itm_1', 'Paint colours', 0), thing('itm_2', 'Coffee with Sam', 0, { type: 'event', kind: undefined }), thing('itm_3', 'Camping', 7, { kind: 'list', detail: '12 things' }), thing('itm_4', 'Old insurance', 9, { kind: 'file', detail: 'PDF, 2.1 MB' }), thing('itm_5', 'Canal loop', 26, { kind: 'route', detail: '24 km' }), thing('itm_6', 'Ideas', 28)];
const made = (o: Partial<Asked> = {}) => binPaper({ rows, around, sorts: [{ id: 'file', n: 1 }, { id: 'note', n: 2 }], q: '', words: '', all: rows.length, more: false, busy: false, stuck: '', chosen: null, mine: false, off: false, notes: [], ...o }), gone = (p: { parts: Part[] }) => p.parts.flatMap((x) => x.k === 'gone' ? [x] : []);

test('each is under how long ago it went, with the days it has left, and what’s nearly gone is last', () => {
  const p = made(); fixture('bin', { at: '/bin', ...p }); assert.deepEqual(gone(p).map((g) => [g.title, g.rows.map((r) => [r.title, r.detail, r.left])]), [['Today', [['Paint colours', 'Note', 30], ['Coffee with Sam', 'Event', 30]]], ['Last week', [['Camping', 'List, 12 things', 23], ['Old insurance', 'File, PDF, 2.1 MB', 21]]], ['Nearly gone', [['Canal loop', 'Route, 24 km', 4], ['Ideas', 'Note', 2]]]]);
  assert.ok(gone(p).every((g) => g.rows.every((r) => r.part! >= 0 && r.part! <= 1 && r.back.label === 'Put back'))); assert.deepEqual(p.acts!.map((a) => a.label), ['Empty it', 'More']); assert.match(gone(p)[1]!.rows[0]!.said, /23 days left/); assert.ok(!p.parts.some((x) => x.k === 'find'));
});
test('what somebody else removed from a space says so, a folder how much went with it, and a sealed note is only one', () => {
  assert.equal(whatIn(thing('itm_7', 'House', 3, { kind: 'folder', space: 'spc_home', inside: 4, who: 'Tom Lee' }), around), 'Folder in Home, 4 things, by Tom'); assert.equal(gone(made({ rows: [thing('itm_8', '', 3, { sealed: true })] }))[0]!.rows[0]!.title, 'A sealed note'); assert.equal(whatIn(letter(), around), 'Mail from Priya Shah');
});
test('mail whose time isn’t known has no days, and isn’t said to be nearly gone', () => { const g = letter({ binned: undefined } as Partial<Letter>), r = gone(made({ rows: [g] }))[0]!; assert.equal(r.title, 'Before that'); assert.equal(r.rows[0]!.left, undefined); assert.equal(groupOf(letter({ binned: '2026-12-28T08:00:00Z' } as Partial<Letter>), around), 'In the last few days'); });
test('with more in it there’s a way to look among it, by name and by sort', () => {
  const p = made({ all: 40, sort: 'note', q: 'id', words: 'id' }); isPaper({ at: '/bin', ...p }); const s = p.parts.find((x) => x.k === 'sorts'); assert.ok(s?.k === 'sorts' && s.on === 'note' && s.items[0]!.id === 'all'); assert.ok(p.parts.some((x) => x.k === 'find' && x.value === 'id'));
  const none = made({ rows: [], all: 40, q: 'zz', words: 'zz' }).parts.find((x) => x.k === 'none'); assert.ok(none?.k === 'none' && none.title.includes('zz')); assert.ok(made({ rows: [], all: 0 }).parts.some((x) => x.k === 'none' && x.title === 'The Bin’s empty')); assert.deepEqual(made({ rows: [], all: 0 }).acts, []);
});
test('several are chosen, and only what’s theirs can be removed for good', () => {
  const p = made({ chosen: new Set([keyOf(rows[0]!)]), mine: true }); isPaper({ at: '/bin', ...p }); assert.equal(p.says, '1 chosen'); assert.deepEqual(gone(p)[0]!.rows.map((r) => r.chosen), [true, false]); const a = p.parts.find((x) => x.id === 'chosen'); assert.ok(a?.k === 'acts' && a.acts.every((x) => !x.off)); const b = made({ chosen: new Set() }).parts.find((x) => x.id === 'chosen'); assert.ok(b?.k === 'acts' && b.acts.every((x) => x.off)); assert.notEqual(openId(rows[0]!), backId(rows[0]!));
});
