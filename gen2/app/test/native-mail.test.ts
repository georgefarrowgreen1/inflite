// The inbox as the app draws it (../src/native/mail-paper.ts). What the guard found has to be there in words. Nobody in it is real.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Row } from '../src/parts/mail.ts'; import { laidOut, letterRow, mailPaper, type LineIn, type MailIn } from '../src/native/mail-paper.ts'; import type { Part } from '../src/native/paper.ts';
const now = Date.parse('2026-12-21T12:00:00Z'), row = (o: Partial<Row> = {}): Row => ({ id: 'thr_1', subject: 'Dinner', from: 'Maya Lane', address: 'maya@lane.example', preview: 'Dinner. Is eight all right?', at: '2026-12-21T10:00:00Z', unread: true, count: 1, labels: [], files: 0, found: [], ...o });
const of: LineIn = { now, zone: 'Europe/London', usual: 'ada@inflite.ai', who: () => undefined, face: () => 'pic:maya', added: () => false }, lay = (rows: Row[], strange: Row[] = [], o: Partial<Parameters<typeof laidOut>[2]> = {}) => laidOut(rows, strange, { moving: [], now, next: false, gone: new Set(), isIn: () => false, apart: () => false, ...o });
const page = (o: Partial<MailIn> = {}) => mailPaper({ ...of, at: '/mail', letters: lay([row()]), every: false, next: false, busy: false, stuck: '', left: null, unread: 1, addresses: ['ada@inflite.ai'], out: 0, mayRead: true, crossing: false, step: [], waits: [], notes: [], ...o }), lists = (p: { parts: Part[] }) => p.parts.flatMap((x) => x.k === 'list' ? [x] : []);

test('a letter: who, what about, and archived or binned by taking it sideways', () => {
  const r = letterRow(row({ count: 3, files: 2, flag: true }), of); assert.deepEqual([r.title, r.detail, r.tone, r.href, r.right!.id, r.left!.id, r.face!.pic], ['Maya Lane (3)', 'Dinner\nFlagged · 2 files\nIs eight all right?', 'unread', '/mail/thr_1', 'archive:thr_1', 'bin:thr_1', 'pic:maya']);
});
test('one that isn’t who it says is called by where it’s from, with no face, and says so before what it’s about', () => {
  const r = letterRow(row({ wary: true as unknown as Row['wary'], from: 'Your Bank', address: 'help@bank-secure.example', stranger: true as unknown as Row['stranger'] }), of); assert.equal(r.title, 'bank-secure.example'); assert.match(r.detail!, /^Not who it says: Dinner/); assert.deepEqual([r.tone, r.face, r.glyph], ['late', undefined, 'alert']); assert.ok(!JSON.stringify(r).includes('Your Bank'));
  const u = letterRow(row({ labels: ['Unverified'] }), of); assert.match(u.detail!, /^Unverified: Dinner/); assert.deepEqual([u.tone, u.face!.pic], ['late', undefined]); const s = letterRow(row({ stranger: true as unknown as Row['stranger'] }), of); assert.match(s.detail!, /New to you/); assert.equal(s.face!.pic, undefined);
});
test('whoever’s new is apart and under what’s known, unless they’re somebody after all', () => {
  const strange = row({ id: 'thr_9', from: 'Sam Hill', address: 'sam@hill.example', at: '2026-12-21T11:00:00Z', stranger: true as unknown as Row['stranger'] }), x = lay([row()], [strange]); assert.deepEqual([x.known.map((r) => r.id), x.strange.map((r) => r.id), x.rest], [['thr_1'], ['thr_9'], []]); const p = lists(page({ letters: x })); assert.deepEqual(p.slice(0, 2).map((l) => [l.id, l.title]), [['known', undefined], ['new', 'New to you']]);
  const y = lay([row()], [strange], { isIn: () => true }); assert.deepEqual([y.known.map((r) => [r.id, r.stranger]), y.strange], [[['thr_9', undefined], ['thr_1', undefined]], []]); assert.deepEqual(lay([row()], [], { gone: new Set(['thr_1']) }).known, []);
  const many = lay([], Array.from({ length: 7 }, (_, i) => ({ ...strange, id: `thr_s${i}` }))); assert.deepEqual([lists(page({ letters: many })).find((l) => l.id === 'new')!.rows.length, lists(page({ letters: many })).find((l) => l.id === 'new')!.end!.label], [5, 'Show 2 more']);
});
test('what was kept out, what’s waiting to go and what’s in Updates are all said', () => {
  const p = page({ out: 4, left: { people: 1, updates: 12 }, waits: [{ id: 'msg_1', subject: 'Boat' }], step: ['ada@lind.example'] }), all = lists(p).flatMap((l) => l.rows); assert.equal(p.says, '1 unread · ada@inflite.ai'); const by = (id: string) => all.find((r) => r.id === id)!;
  assert.deepEqual([by('out').title, by('out').href, by('updates').detail, by('waits:msg_1').title, by('waits:msg_1').acts![0]!.id], ['4 kept out today', '/mail/box/spam', '12 unread', '“Boat” is waiting to go', 'hold:msg_1']); assert.match(by('step').title, /^Keep ada@lind\.example in step/);
  assert.equal(lists(page({ letters: lay([]), left: { people: 0, updates: 3 } })).find((l) => l.id === 'none')!.rows[0]!.detail, 'Updates has 3 unread.'); assert.ok(!page({ mayRead: false }).parts.some((x) => x.id === 'all'));
});
