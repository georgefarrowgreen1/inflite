// What somebody's files take up, and which run out, as the app's Library has them (../src/native/space-sums.ts). Made-up files.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { endsOf, runsSaid, sortOfFile, spaceOf, type KeptFile, type Room } from '../src/native/space-sums.ts'; import { spaceOf as onWeb } from '../src/screens/settings/space-sums.ts'; import { addDays } from '../src/parts/words.ts'; import type { Item } from '@inflite/contract';
import { isShelf, isSpace, shelfPage as page } from './native-shelf-good.ts'; import { FILES, ROOM, TODAY, shelfOf, spaced } from './native-shelf-made.ts';
const MB = 1e6, file = (id: string, o: Partial<KeptFile> = {}): KeptFile => ({ id, title: id, own: true, ...o }), room = (used: number, count: number, o: Partial<Room> = {}): Room => ({ used: used * MB, limit: 1000 * MB, count, ...o }), href = (id: string) => `/file/${id}`;
const SOME = [file('a.pdf', { size: 210 * MB }), file('b', { mime: 'image/jpeg', size: 260 * MB })];

test('what sort each is, by what it says it is, and by its name where that says nothing', () => {
  for (const [title, mime, is] of [['Lease', 'application/pdf', 'papers'], ['Lease.PDF', undefined, 'papers'], ['Letter.docx', 'application/octet-stream', 'papers'], ['Sums', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'papers'], ['Words', 'text/plain; charset=utf-8', 'papers'], ['Lake', 'image/heic', 'photos'], ['Lake.JPG', '', 'photos'], ['Waves', 'video/mp4', 'photos'], ['Home.gpx', 'application/xml', 'rides'], ['Home.fit', 'application/octet-stream', 'rides'], ['Home.tcx', undefined, 'rides'], ['Song', 'audio/mpeg', 'other'], ['All of it.zip', 'application/zip', 'other'], ['Lease', undefined, 'other']] as const) assert.equal(sortOfFile({ title, ...(mime === undefined ? {} : { mime }) }).is, is, `${title} ${mime}`);
});
test('what’s left over of what’s used is Other, so the Bin and what files were are in it', () => {
  const s = spaceOf(SOME, room(620, 2)); isSpace(s); assert.deepEqual([s.value, s.says], ['2 files', '620 MB of your 1 GB']); assert.deepEqual(s.sorts!.map((x) => [x.label, x.value, x.part]), [['Papers', '210 MB', .339], ['Photos', '260 MB', .419], ['Other', '150 MB', .242]]);
  assert.equal(spaceOf([...SOME, file('c.mov', { size: 90 * MB })], room(620, 3)).sorts![1]!.label, 'Photos and videos'); assert.equal(spaceOf([file('a.pdf', { size: 5 * MB })], room(5, 1)).sorts, undefined, 'all of it’s one thing');
});
test('there’s no strip where it can’t be all of it, and always how many and how much', () => {
  for (const [what, s] of [['more of them than there’s room used', spaceOf(SOME, room(400, 2))], ['some in their Drive', spaceOf(SOME, room(620, 2, { drive: {} }))], ['this device hasn’t them all', spaceOf(SOME, room(620, 9))], ['not looked through yet', spaceOf(undefined, room(620, 2))], ['nothing used', spaceOf([], room(0, 0))]] as const) { assert.equal(s.sorts, undefined, what); assert.ok(s.value && s.says, what); }
  assert.equal(spaceOf([...SOME, file('theirs.pdf', { size: 500 * MB, own: false })], room(620, 2)).sorts!.length, 3, 'somebody else’s isn’t theirs');
  for (let n = 1; n < 200; n++) { const files = [file('a.pdf', { size: n * 7919 * 1000 }), file('b.jpg', { size: n * n * 1009 * 10 }), file('c.gpx', { size: n * 104729 * 3 })]; isSpace(spaceOf(files, { used: files.reduce((m, f) => m + f.size!, 0) + n % 7 * 1e6, limit: 1e12, count: 3 })); }
});
test('the web’s Storage has the same of it', () => { const items = SOME.map((f) => ({ id: f.id, type: 'document', owner: 'acc_me', title: f.title, data: { kind: 'file', mime: f.mime, size: f.size } })) as unknown as Item[], w = onWeb(items, 'acc_me', 620 * MB)!, a = spaceOf(SOME, room(620, 2)).sorts!; assert.deepEqual(w.parts.map((x) => [x.id, x.name]), a.map((x) => [x.id, x.label])); });
test('when a thing runs out is said by its day', () => {
  assert.deepEqual(['2027-03-14', '2026-12-23', '2026-12-22', '2026-12-21', '2026-12-25', '2026-12-03'].map((d) => runsSaid(d, TODAY)), ['Runs out 14 March', 'Runs out tomorrow', 'Runs out today', 'Ran out yesterday', 'Runs out on Friday', 'Ran out on 3 December']);
  for (let n = -31; n <= 183; n++) assert.match(runsSaid(addDays(TODAY, n), TODAY), n < 0 ? /^Ran out (?:yesterday|on [A-Z]\w+day|on \d+ [A-Z]\w+( \d{4})?)$/ : /^Runs out (?:today|tomorrow|on [A-Z]\w+day|\d+ [A-Z]\w+( \d{4})?)$/);
});
test('what runs out is soonest first, in folders or not, from a month gone to six ahead: and never one that’s sealed', () => {
  const all = [-32, -31, 183, 184, 5].map((n) => file(`d${n}`, { expires: addDays(TODAY, n) })); assert.deepEqual(endsOf(all, { today: TODAY, inside: () => undefined, href }).map((e) => e.id), ['d-31', 'd5', 'd183']); assert.deepEqual(endsOf([file('x', { expires: addDays(TODAY, 3), sealed: true })], { today: TODAY, inside: () => undefined, href }), []);
  assert.equal(endsOf(Array.from({ length: 9 }, (_, i) => file(`n${i}`, { expires: addDays(TODAY, i) })), { today: TODAY, inside: () => undefined, href }).length, 6); assert.deepEqual(endsOf([file('b', { title: 'Boiler guarantee', expires: '2027-03-14', folder: 'f' })], { today: TODAY, inside: (f) => f === 'f' ? 'Papers' : undefined, href }), [{ id: 'b', title: 'Boiler guarantee', says: 'Runs out 14 March, in Papers', href: '/file/b' }]);
});
test('on the page: the room they take for an app that draws it, and never for a guest; and the old words till this device has been looked through', () => {
  const on = (o: Parameters<typeof spaced>[0] = {}, more = {}) => { const p = shelfOf({ files: spaced(o), ...more }); isShelf(p); return page(p, 'shelfFiles').got!; }; assert.equal(on().space!.value, '112 files'); assert.equal(on().space!.sorts!.length, 4); assert.deepEqual(on().ends.map((e) => e.says), ['Ran out on 3 December', 'Runs out tomorrow, in Papers', 'Runs out 14 March, in Papers']); assert.equal(on({}, { guest: true, mail: false, post: null }).space, undefined);
  const old = shelfOf(); isShelf(old); assert.equal(page(old, 'shelfFiles').got!.space, undefined); assert.match(page(old, 'shelfFiles').got!.ends[0]!.says, /^Expires in March/); assert.equal(FILES.filter((f) => f.own).length, ROOM.count);
});
