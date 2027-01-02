// Library's seven pages as the iPhone app may keep them to open on (../src/native/shelf-kept.ts): what notes, lists and files are called and the day a file came, and the ways to everything, whatever else the pages themselves say.
// (What an app from before them keeps is in ./native-library-kept.test.ts)
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs'; import { mock, test } from 'node:test';
import { fitting } from '../src/native/cover.ts'; import { keeping, sure } from '../src/native/keep.ts'; import type { Act, Paper } from '../src/native/paper.ts'; import { SHELF_IDS, type ShelfParts } from '../src/native/parts-shelf.ts';
import { keptShelf, type ShelfKeptIn } from '../src/native/shelf-kept.ts'; import { shelfPaper, type FileLook, type ShelfIn, type Thing } from '../src/native/shelf-paper.ts';
import { isShelf, SHELF_MOST, shelfPage as page } from './native-shelf-good.ts'; import { ABOVE, checks, doc, LAKE, letter, LISTS, madeIn, NOTES, NOW, PAPERS, post, purse, TICKETS, TODAY, trip, WHITBY, ZONE } from './native-shelf-made.ts';

type Answer = ShelfKeptIn['all'];
const at = (day: number, time = '12:00') => `2026-12-${String(day).padStart(2, '0')}T${time}:00.000Z`, got = (items: Thing[], pinned?: Thing[]): Answer => ({ data: { items, ...(pinned ? { pinned } : {}) }, error: null, waiting: false });
/** Each thing on the pages themselves that isn't for keeping, said once. */
const NOT = {
  sender: 'Hollin', subject: 'The boat on Friday', asks: 'Can you still take the tiller?', then: 'You’re free till noon', left: '£9,731', bill: 'Harbour dues', cost: '£60.01', spent: 'Bike shop', sort: 'Chandlery', words: 'Move the sink under the window', ticks: '2 of 5 done', item: 'Inner tubes', left2: '3 left', trip: 'Three days in Oban', stop: 'Sleeper to Oban', pack: '1 of 2 packed',
  opened: 'Present for Ada', shut: 'Sealed note', folder: 'Old papers', inside: 'Boiler guarantee', runs: 'Expires in March', shares: 'Shared with Ben Nolan', picture: 'made:lake', size: '2.1 MB', route: 'Over the moor', room: '4.8 GB of 5 GB', up: 'Harbour map', failed: 'Library couldn’t be reached', said: '3 new', updates: '9 unread',
};
const files = [{ ...LAKE, detail: NOT.shares }, doc('ruins', 'file', 'Lease', at(17), { detail: NOT.runs }), ABOVE, TICKETS, doc('old', 'folder', NOT.folder, at(20), { detail: '12 things' }), doc('hid', 'file', 'Shut away', at(22, '09:00'), { sealed: true })];
const notes = [doc('s1', 'note', 'Shut words', at(22, '08:00'), { sealed: true, detail: 'Only your devices can open this' }), doc('kitchen', 'note', 'Kitchen, second go', at(20), { detail: NOT.words }), doc('bare', 'note', '', at(18))], lists = [doc('s2', 'list', 'Shut list', at(22, '07:00'), { sealed: true }), doc('shopping', 'list', 'Shopping', at(21), { detail: NOT.ticks }), doc('camp', 'list', 'Camping', at(12), { detail: NOT.shares })];
const TRIP = trip('oban', NOT.trip, { allDay: '2027-01-08', allDayUntil: '2027-01-11' }, [{ id: 'one', kind: 'train', title: NOT.stop, starts: '2027-01-08T20:00:00.000Z', ends: '2027-01-09T07:00:00.000Z', from: 'Leeds', to: 'Oban' }]), GOING = { x: { ...WHITBY.x, id: 'oban', title: NOT.trip, detail: NOT.shares }, trip: TRIP };
const pinned = [notes[0]!, GOING.x, lists[1]!, doc('way', 'route', NOT.route, at(1)), files[4]!, files[1]!], MINE = letter('t_boat', `${NOT.sender} Marsh`, NOT.subject, at(22, '09:01'), { unread: true, preview: NOT.asks });
const LOOKS = new Map<string, FileLook>([['lake', { mime: 'image/jpeg', size: 2_100_000, pic: NOT.picture, created: at(21, '08:00') }], ['above', { mime: 'image/heic', created: at(2) }], ['tickets', { created: at(16, '07:00') }]]);
/** All of it, on the pages themselves. */
const full = (o: Partial<ShelfIn> = {}): Paper => ({ at: '/library', ...shelfPaper(madeIn({
  post: { is: post({ rows: [MINE, { ...MINE, id: 't_b' }, { ...MINE, id: 't_c' }], ask: { row: MINE, says: NOT.asks, then: NOT.then, acts: [{ id: 'ask:yes:t_boat', label: 'I’m in', kind: 'go' }] }, words: new Map() }) }, purse: { is: purse({ value: NOT.left, bills: [{ id: 'bill:h', title: NOT.bill, when: 'Late', amount: NOT.cost, href: '/item/h', late: true }] }, { sorts: [{ name: NOT.sort, out: 60000 }] }) },
  files: { is: { items: files, looks: LOOKS, inside: new Map([['old', [doc('boiler', 'file', NOT.inside, at(8), { detail: NOT.runs })]]]) } }, jots: { is: { items: notes, words: new Map([['kitchen', { body: `<p>${NOT.words}</p>` }]]) } }, lists: { is: { items: lists.map((x) => x.id === 'shopping' ? { x, checks: checks([NOT.item, 'Oats', 'Rice'], ['Tea', 'Salt']) } : { x }), held: new Set(), may: () => true } }, trips: { is: { items: [GOING], packs: new Map([['oban', checks(['Coat'], ['Hat'])]]) } },
  pinned, opened: new Map([['s2', { title: NOT.opened }]]), notes: [{ id: 'older', k: 'say', text: NOT.failed }], now: [{ id: 'room', k: 'say', text: NOT.room }, { id: 'up', k: 'say', text: NOT.up }], ...o })) });
const input = (o: Partial<ShelfKeptIn> = {}): ShelfKeptIn => ({ all: got([...files, ...notes, ...lists], pinned), files: got(files), notes: got(notes), lists: got(lists), came: LOOKS, today: TODAY, zone: ZONE, mail: true, guest: false, hidden: false, ...o }), NONE = { all: got([], []), files: got([]), notes: got([]), lists: got([]) };
const keep = (o: Partial<ShelfKeptIn> = {}): Paper => { const x = keptShelf(input(o)); assert.ok(x); const p: Paper = { at: '/library', ...x }; isShelf(p, true); return p; }, waits = (p: Paper) => (p.parts as ShelfParts[]).filter((x) => x.waits).map((x) => x.id);
/** Every name of anything that's anywhere in it. */
const keysIn = (x: unknown, into = new Set<string>()): Set<string> => { if (Array.isArray(x)) x.forEach((y) => keysIn(y, into)); else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) { into.add(k); keysIn(y, into); } return into; };

test('it has the names of notes, lists and files, and nothing of what’s in them, in Mail, in Money, in a folder, sealed, on a trip, opened, on its way or gone wrong', () => {
  const its = JSON.stringify(full()), p = keep(), text = JSON.stringify(p); for (const [k, x] of Object.entries(NOT)) { assert.ok(!text.includes(x), k); if (!['sender', 'subject', 'size', 'route', 'inside', 'shut'].includes(k)) assert.ok(its.includes(x), `the pages themselves say ${k}`); }
  for (const x of ['The lake', 'Above Keswick', 'Whitby tickets', 'Lease', 'Kitchen, second go', 'Untitled', 'Shopping', 'Camping']) assert.ok(text.includes(x), x);
  for (const x of ['ealed', 'hut ', 'lock', 'Only your devices', '"s1"', '"s2"', '"hid"', 'oban', '"old"', '"way"', 't_boat', 'bill:h', 'ask:', '£', '•', 'new letter', '"pic"', 'idden', 'left', 'quiet', 'tick:', 'one yet', 'mpty', 'othing', 'Try again', 'example', 'hared', ' done"', 'xpires', '"older"', '"room"', 'due']) assert.ok(!text.includes(x), x);
  assert.deepEqual(waits(p), ['mail', 'money', 'trips']); for (const id of ['mail', 'money', 'trips'] as const) { const x = p.parts.find((y) => y.id === id)! as ShelfParts; assert.deepEqual(Object.keys(x).sort(), ['add', 'doors', 'id', 'k', 'label', 'says', 'waits']); assert.equal(x.says, `${x.label}, not here yet`); }
});
test('page by page, it’s this and no more', () => {
  const p = keep(), said = p.parts.map((x) => (x as ShelfParts).says); assert.deepEqual(Object.keys(p).sort(), ['at', 'look', 'parts', 'title']); assert.deepEqual(said, ['All', 'Mail, not here yet', 'Money, not here yet', 'Files, The lake, yesterday', 'Notes, Kitchen, second go', 'Lists, Shopping', 'Trips, not here yet']);
  assert.deepEqual(page(p, 'shelfAll').got, { files: { end: 'The lake, yesterday' }, lines: [{ to: 'notes', title: 'Kitchen, second go', text: 'Notes' }, { to: 'lists', title: 'Shopping', text: 'Lists' }], top: [{ id: 'shopping', title: 'Shopping', href: '/list/shopping' }, { id: 'ruins', title: 'Lease', href: '/file/ruins' }] });
  // (one that was changed on another day than it came has no day, for the page would say another)
  assert.deepEqual(page(p, 'shelfFiles').got, { items: [{ id: 'lake', title: 'The lake', href: '/file/lake', when: 'Yesterday', glyph: 'file', sort: 'other' }, { id: 'above', title: 'Above Keswick', href: '/file/above', glyph: 'file', sort: 'other' }, { id: 'ruins', title: 'Lease', href: '/file/ruins', glyph: 'file', sort: 'other' }, { id: 'tickets', title: 'Whitby tickets', href: '/file/tickets', when: '16 December', glyph: 'file', sort: 'other' }], ends: [], folders: [] });
  assert.deepEqual(page(p, 'shelfNotes').got, { items: [{ id: 'kitchen', title: 'Kitchen, second go', href: '/note/kitchen' }, { id: 'bare', title: 'Untitled', href: '/note/bare' }] }); assert.deepEqual(page(p, 'shelfLists').got, { now: 0, lists: [{ id: 'shopping', title: 'Shopping', href: '/list/shopping', done: 0, of: 0, items: [] }, { id: 'camp', title: 'Camping', href: '/list/camp', done: 0, of: 0, items: [] }] });
  // what one of them is, by its name: a picture is grey till it's here, and only what's known by its name is said to be one
  const named = keep({ files: got([doc('a', 'file', 'Quay.JPG', at(22)), doc('b', 'file', 'Lease.pdf', at(21)), doc('c', 'file', 'Track.gpx', at(20))]), came: new Map([['a', { created: at(22, '06:00') }]]) }); assert.deepEqual(page(named, 'shelfFiles').got!.items.map((x) => [x.sort, x.glyph, x.when]), [['picture', 'picture', 'Today'], ['paper', 'file', undefined], ['other', 'file', undefined]]);
});
test('whatever comes to be said of anything later isn’t kept until it’s put there', () => {
  const more = (x: Thing) => ({ ...x, end: 'SECRET', note: 'SECRET', source: 'SECRET', words: ['SECRET'], pic: 'SECRET', data: { body: 'SECRET' } }) as Thing, wide = (a: Thing[], top?: Thing[]) => ({ ...got(a.map(more)), said: 'SECRET', data: { items: a.map(more), pinned: top?.map(more) ?? [], total: 'SECRET' } }) as Answer;
  assert.deepEqual(keep({ all: wide([...files, ...notes, ...lists], pinned), files: wide(files), notes: wide(notes), lists: wide(lists), came: new Map([...LOOKS].map(([id, x]) => [id, { ...x, by: 'SECRET' }])), post: 'SECRET', purse: 'SECRET' } as Partial<ShelfKeptIn>), keep());
  // (and there's no word for anything else in it at all)
  assert.deepEqual([...keysIn(keep())].sort(), ['acts', 'add', 'at', 'done', 'doors', 'end', 'ends', 'files', 'folders', 'glyph', 'got', 'href', 'id', 'items', 'k', 'label', 'lines', 'lists', 'look', 'now', 'of', 'parts', 'says', 'sort', 'text', 'title', 'to', 'top', 'waits', 'when']);
});
test('somebody with things that are sealed has the very page of somebody without them, wherever they are, however many and however lately they were touched', () => {
  const open = (a: Thing[]) => a.filter((x) => !x.sealed), shut = (kind: string) => Array.from({ length: 12 }, (_, i) => doc(`x${kind}${i}`, kind, `Shut ${i}`, at(22, '09:30'), { sealed: true })), without = keep({ all: got([], open(pinned)), files: got(open(files)), notes: got(open(notes)), lists: got(open(lists)) });
  assert.deepEqual(keep(), without); assert.deepEqual(keep({ all: got([], [...shut('note'), ...pinned]), files: got([...shut('file'), ...files]), notes: got([...shut('note'), ...notes]), lists: got([...shut('list'), ...lists]) }), without);
  assert.deepEqual(keep({ all: got([], shut('note')), files: got(shut('file')), notes: got(shut('note')), lists: got(shut('list')) }), keep(NONE), 'and with nothing else, that of somebody with nothing'); assert.equal(page(keep({ files: got([LAKE, ...shut('file')]) }), 'shelfFiles').got!.act?.id, 'add:files');
});
test('hidden, Money is as it is for everybody, and so is a name with an amount in it: it isn’t there, and nor is it to be seen that something isn’t', () => {
  assert.deepEqual(keep({ hidden: true }), keep()); const owed = (kind: string) => doc(`owed-${kind}`, kind, 'Rent, £950 a month', at(22, '09:00')), its = { files: got([owed('file'), ...files]), notes: got([owed('note'), ...notes]), lists: got([owed('list'), ...lists]), all: got([], [owed('note'), ...pinned]) };
  assert.deepEqual(keep({ ...its, hidden: true }), keep()); assert.ok(JSON.stringify(keep(its)).includes('£950'), 'it’s only what it’s called where Money isn’t hidden');
  // (one of three, and it's as with the two: what's offered under fewer than three would say that there was another)
  for (const some of [[LAKE], [LAKE, ABOVE]]) { const p = keep({ files: got(some), hidden: true }); assert.ok(page(p, 'shelfFiles').got!.act); assert.deepEqual(keep({ files: got([owed('file'), ...some]), hidden: true }), p); assert.deepEqual(keep({ files: got([...some, owed('file'), doc('x', 'file', 'Shut away', at(20), { sealed: true })]), hidden: true }), p); } assert.equal(page(keep({ files: got([owed('file'), LAKE, ABOVE]) }), 'shelfFiles').got!.act, undefined, 'and not hidden, it’s one of them');
  assert.deepEqual(keep({ all: got([], [owed('note')]), files: got([owed('file')]), notes: got([owed('note')]), lists: got([owed('list')]), hidden: true }), keep(NONE));
});
test('there are seven, and six for a guest or where Mail isn’t theirs, with the ways and + that the pages themselves have', () => {
  assert.deepEqual(keep().parts.map((x) => x.id), SHELF_IDS); for (const [o, on] of [[{ mail: false }, { mail: false, post: null }], [{ mail: true, guest: true }, { mail: false, guest: true, post: null }], [{ mail: false, guest: true }, { mail: false, guest: true, post: null }], [{}, {}]] as [Partial<ShelfKeptIn>, Partial<ShelfIn>][]) {
    const p = keep(o), its = full({ ...on, trips: null, ...(on.mail === false ? {} : { post: null }), purse: null, files: { is: { items: files.slice(0, 4), looks: LOOKS, inside: new Map() } }, notes: [], now: [] }); assert.deepEqual(p.parts.map((x) => [x.id, x.k, (x as ShelfParts).label]), its.parts.map((x) => [x.id, x.k, (x as ShelfParts).label])); assert.deepEqual((p.parts as ShelfParts[]).map((x) => [x.doors, x.add]), (its.parts as ShelfParts[]).map((x) => [x.doors, x.add]));
    if (!('mail' in o) || o.mail && !o.guest) assert.equal(p.parts.length, 7); else { assert.equal(p.parts.length, 6); assert.ok(!JSON.stringify(p.parts).includes('shelfMail')); } if (o.guest) assert.doesNotMatch(JSON.stringify(p), /storage|add:files|add:folder/);
  }
});
test('all there is to press leads somewhere, but for what + always has', () => {
  for (const guest of [false, true]) { const p = keep({ guest, files: got([LAKE]) }), deeds: Act[] = [], look = (x: unknown): void => { if (Array.isArray(x)) return x.forEach(look); if (!x || typeof x !== 'object') return; const o = x as Act; if (o.id && o.label && !('k' in o)) deeds.push(o); Object.values(x).forEach(look); }; look(p.parts.map((x) => { const { add: _, ...rest } = x as ShelfParts; return rest; }));
    // (the one thing more, under fewer than three files: it's what + on Files begins with)
    assert.deepEqual(deeds.map((a) => a.id), guest ? [] : ['add:files']); assert.equal(page(p, 'shelfFiles').add.acts![0]!.id, guest ? 'add:event' : 'add:files'); assert.doesNotMatch(JSON.stringify(p), /"(?:tick|press|sure|turn|off|on)":/); }
  assert.equal(page(keep(), 'shelfFiles').got!.act, undefined);
});
test('as it fills in it’s the same things in the same places: what’s kept is the beginning of what the pages say', () => {
  const open = { files: got(files.filter((x) => !x.sealed)), notes: got(notes.filter((x) => !x.sealed)), lists: got(lists.filter((x) => !x.sealed)) }, p = keep(open), its = full({ files: { is: { items: open.files.data!.items, looks: LOOKS, inside: new Map() } }, jots: { is: { items: open.notes.data!.items, words: new Map() } }, lists: { is: { items: open.lists.data!.items.map((x) => ({ x })), held: new Set(), may: () => true } } }), names = (l: { id: string; title: string; href: string }[]) => l.map(({ id, title, href }) => [id, title, href]);
  assert.deepEqual(names(page(p, 'shelfFiles').got!.items), names(page(its, 'shelfFiles').got!.items)); assert.deepEqual(names(page(p, 'shelfNotes').got!.items), names(page(its, 'shelfNotes').got!.items)); assert.deepEqual(names(page(p, 'shelfLists').got!.lists), names(page(its, 'shelfLists').got!.lists)); assert.equal(page(p, 'shelfAll').got!.files!.end, page(its, 'shelfAll').got!.files!.end); for (const x of page(p, 'shelfFiles').got!.items) if (x.when) assert.equal(x.when, page(its, 'shelfFiles').got!.items.find((y) => y.id === x.id)!.when);
});
test('it’s refused while any of what it’s made from is on its way or couldn’t be read, even with one from before', () => {
  const LOST = { code: 'broken', message: NOT.failed }; for (const k of ['all', 'files', 'notes', 'lists'] as const) for (const bad of [{ data: undefined, waiting: true }, { data: undefined, error: LOST }, { data: undefined }, { error: LOST }, { waiting: true }]) assert.equal(keptShelf(input({ [k]: { ...input()[k], ...bad } })), null, `${k} ${JSON.stringify(bad)}`);
});
test('somebody with nothing to name has only the ways to things, whatever that’s for, and nobody’s told that there’s nothing', () => {
  const bare = keep(NONE); assert.deepEqual(waits(bare), SHELF_IDS); assert.doesNotMatch(JSON.stringify(bare), /othing|"none"|one yet|"got"/); assert.deepEqual(keep({ all: got([], [GOING.x, files[4]!, pinned[3]!]), files: got([files[4]!]), notes: got([]), lists: got([]) }), bare, 'only a trip, a folder and a route'); assert.deepEqual(waits(keep({ ...NONE, notes: got(notes) })), ['mail', 'money', 'files', 'lists', 'trips']);
  assert.deepEqual(page(keep({ ...NONE, all: got([], [lists[1]!]) }), 'shelfAll').got, { lines: [], top: [{ id: 'shopping', title: 'Shopping', href: '/list/shopping' }] });
});
test('what’s removed isn’t named again; and nothing’s kept of an answer from before something was taken back', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW }); const sent: Paper[] = [], k = keeping({ can: () => true, who: () => 'acc_ada', till: () => '2026-12-23T00:00:00Z', keep: async (p) => { sent.push(p); } }), last = () => JSON.stringify(sent.at(-1));
  // (as ./shelf.tsx has it)
  const draw = (o: Partial<ShelfKeptIn>, stale = false) => { k.put('/library', sure({ stale: false }, { stale }) ? keptShelf(input(o)) : null); mock.timers.tick(3000); };
  try {
    draw({}); assert.ok(last().includes('Kitchen, second go')); const n = sent.length; draw({ notes: { ...got([]), waiting: true } }); assert.equal(sent.length, n, 'nothing’s said of it while it isn’t known'); draw(NONE); assert.ok(!last().includes('Kitchen, second go'));
    draw({}); assert.ok(last().includes('Kitchen, second go')); draw({}, true); k.again(); const of = () => sent.filter((p) => p.at === '/library'), bare = of().length; assert.equal(of().at(-1)!.parts.length, 0); draw({}, true); assert.ok(of().slice(bare).every((p) => !p.parts.length), 'it may have what was taken back on it'); draw({}); assert.equal(of().at(-1)!.parts.length, 7);
  } finally { k.drop(); mock.timers.reset(); }
});
test('there’s no more of it than there is on the pages themselves, and it’s small enough for the app to take', () => {
  const many = (kind: string) => Array.from({ length: 60 }, (_, i) => doc(`${kind}${i}`, kind, `${'x'.repeat(300)} ${i} 🚲`, at(20))), p = keep({ all: got([], many('note')), files: got(many('file')), notes: got(many('note')), lists: got(many('list')) }), size = new TextEncoder().encode(JSON.stringify(p)).length;
  assert.deepEqual([page(p, 'shelfAll').got!.top.length, page(p, 'shelfFiles').got!.items.length, page(p, 'shelfNotes').got!.items.length, page(p, 'shelfLists').got!.lists.length], [6, 10, 6, 5]); assert.ok(size < SHELF_MOST / 2, `${size}`); assert.ok(fitting('/library', p));
});
// (written with WRITE=1, and as it's written otherwise. It's what the app would have kept of paper-shelf.json, so one can be looked at beside the other)
test('the made-up one, which the app’s own tests draw, is as it’s made', () => {
  const jobs = doc('jobs', 'note', 'House jobs', at(2)), lease = doc('lease', 'file', 'Lease', at(2)), p = keep({ all: got([], [jobs, lease, doc('keys', 'note', 'Spare keys', at(2), { sealed: true })]), files: got([LAKE, ABOVE, TICKETS, PAPERS]), notes: got(NOTES), lists: got(LISTS.map((l) => l.x)), came: new Map([['lake', { created: at(21, '08:00') }], ['above', { created: at(18, '08:00') }], ['tickets', { created: at(16, '08:00') }]]) });
  const file = new URL('../../ios/Fixtures/papers/paper-shelf-kept.json', import.meta.url), text = `${JSON.stringify(p, null, 1)}\n`; if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text);
});
test('nothing of what Money can be gone into is kept, nor of the room files take', () => { const p = keep(), text = JSON.stringify(p); assert.ok(waits(p).includes('money')); assert.doesNotMatch(text, /"(?:more|spent|sorts|space|offer|year)":[[{]/); assert.doesNotMatch(text, /[£€$]\d|Runs out|Ran out/); });
