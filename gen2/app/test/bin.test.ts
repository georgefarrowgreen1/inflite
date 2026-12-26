import test from 'node:test'; import assert from 'node:assert/strict';
import { atOf, backSaid, calledIn, detailIn, emptySaid, inOrder, inTurn, itsKind, keyOf, leftSaid, looksFor, manyBackSaid, nameIn, together, type Binned, type Gone, type Letter } from '../src/parts/bin.ts';
const ZONE = 'Europe/London', NOW = Date.parse('2026-12-23T10:00:00Z'), around = { zone: ZONE, now: NOW, placeOf: (id: string) => id === 'spc_home' ? 'Home' : 'Shared' };
const ago = (ms: number) => new Date(NOW - ms).toISOString(), HOUR = 36e5, DAY = 864e5;
const thing = (id: string, x: Partial<Binned> = {}): Gone => { const removed = x.removed ?? ago(HOUR); return { of: 'thing', row: { id, type: 'document', kind: 'note', title: id, space: 'me', source: 'inflite', updated: removed, removed, goes: new Date(Date.parse(removed) + 30 * DAY).toISOString(), inside: 0, mine: true, ...x } }; };
const letter = (id: string, x: Partial<Letter> = {}): Gone => ({ of: 'letter', row: { id, subject: id, from: 'Ada Reed', address: 'ada@post.example', preview: '', at: ago(9 * DAY), unread: false, count: 1, labels: [], binned: ago(HOUR), files: 0, found: [], ...x } });

test('two lists read as one, newest removed first, and never past what either has shown so far', () => {
  const a = [thing('a1', { removed: ago(1 * HOUR) }), thing('a2', { removed: ago(4 * HOUR) })], b = [letter('b1', { binned: ago(2 * HOUR) }), letter('b2', { binned: ago(6 * HOUR) })], ids = (x: { rows: Gone[] }) => x.rows.map((g) => g.row.id);
  assert.deepEqual(ids(inOrder([{ rows: a, next: false }, { rows: b, next: false }])), ['a1', 'b1', 'a2', 'b2']); assert.deepEqual(inOrder([{ rows: a, next: false }, { rows: b, next: false }]).more, []);
  // (there may be more things between a2 and b2, so b2 waits for them)
  const cut = inOrder([{ rows: a, next: true }, { rows: b, next: false }]); assert.deepEqual(ids(cut), ['a1', 'b1', 'a2']); assert.deepEqual(cut.more, [0]);
  const both = inOrder([{ rows: a, next: true }, { rows: b, next: true }]); assert.deepEqual(ids(both), ['a1', 'b1', 'a2']); assert.deepEqual(both.more, [0], 'the one that’s holding the rest back is asked first');
  assert.deepEqual(inOrder([{ rows: [], next: true }, { rows: b, next: false }]), { rows: [], more: [0] }, 'a page can come back with nothing in it, and more after it'); assert.deepEqual(inOrder([{ rows: [], next: false }]), { rows: [], more: [] });
  // the same thing twice, as when one is removed between two pages, is drawn once; one put back and removed again is another
  assert.deepEqual(ids(inOrder([{ rows: [a[0]!, a[0]!, a[1]!], next: false }])), ['a1', 'a2']); assert.notEqual(keyOf(thing('a1', { removed: ago(1) })), keyOf(thing('a1', { removed: ago(2) })));
});
test('mail that the older one binned is where it was sent, until its time is known', () => { assert.equal(atOf(letter('x', { binned: undefined })), NOW - 9 * DAY); assert.equal(leftSaid(letter('x', { binned: undefined }), around), ''); });
test('how long it has left is in days on a calendar, as it goes at any time of the last', () => {
  const left = (goes: string) => leftSaid(thing('x', { goes }), around); assert.equal(left('2026-12-23T23:30:00Z'), 'Goes today'); assert.equal(left('2026-12-23T09:00:00Z'), 'Goes today'); assert.equal(left('2026-12-24T00:10:00Z'), 'Goes tomorrow'); assert.equal(left('2027-01-21T09:00:00Z'), '29 days left');
  assert.equal(leftSaid(letter('x', { binned: ago(28 * DAY) }), around), '2 days left');
});
test('a row says what it is, where it was, and who removed it when that could be somebody else', () => {
  const says = (x: Partial<Binned>) => detailIn(thing('x', x), around); assert.equal(says({}), 'Note, removed today'); assert.equal(says({ kind: 'file', folder: 'House', removed: ago(DAY) }), 'File in House, removed yesterday');
  assert.equal(says({ space: 'spc_home', shared: true, who: 'Tom Reyes', removed: ago(20 * DAY) }), 'Note in Home, removed 3 December by Tom'); assert.equal(says({ space: 'spc_home', shared: true }), 'Note in Home, removed today by you'); assert.equal(says({ who: 'one of your apps' }), 'Note, removed today by one of your apps');
  assert.equal(says({ kind: 'folder', inside: 12 }), 'Folder with 12 things, removed today'); assert.equal(says({ kind: 'folder', inside: 1, folder: 'House' }), 'Folder in House with 1 thing, removed today'); assert.equal(says({ type: 'task', kind: undefined, folder: 'Shopping' }), 'To-do in Shopping, removed today');
  assert.equal(detailIn(letter('x', { was: 'archive' }), around), 'Mail from Ada Reed in Archive, removed today'); assert.equal(detailIn(letter('x', { was: 'sent', from: 'To Tom' }), around), 'Mail to Tom in Sent, removed today'); assert.equal(detailIn(letter('x', { from: '', binned: undefined }), around), 'Mail from ada@post.example');
});
test('a sealed thing is never named, and a name can’t turn the line round', () => {
  assert.equal(nameIn(thing('Untitled', { sealed: true })), 'A sealed note'); assert.equal(nameIn(thing('Untitled', { sealed: true, kind: 'list' })), 'A sealed list'); assert.equal(nameIn(letter('x', { subject: '' })), 'No subject'); assert.equal(nameIn(letter('x', { subject: 'Hello\u202egnp.exe' })), 'Hello gnp.exe');
});
test('what it says once it’s back is where it is', () => {
  const back = (x: Partial<Binned>, o: { count?: number; folder?: boolean; item?: object } = {}) => backSaid(thing('Lease.pdf', x), { count: 1, folder: true, ...o } as never, around);
  assert.equal(back({ kind: 'file', folder: 'House' }), '“Lease.pdf” is back in House.'); assert.equal(back({ kind: 'file' }), '“Lease.pdf” is back in your Library.'); assert.equal(back({ kind: 'file', folder: 'House' }, { folder: false }), '“Lease.pdf” is back in your Library. The folder it was in has gone.');
  assert.equal(back({ kind: 'folder', inside: 12 }, { count: 13 }), '“Lease.pdf” and the 12 things in it are back in your Library.'); assert.equal(back({ kind: 'folder', inside: 1 }, { count: 2 }), '“Lease.pdf” and the one thing in it are back in your Library.'); assert.equal(back({ sealed: true }), 'The sealed note is back in your Library.');
  assert.equal(back({ type: 'task', kind: undefined, folder: 'Shopping' }), '“Lease.pdf” is back in Shopping.'); assert.equal(back({ type: 'task', kind: undefined }), '“Lease.pdf” is back with your to-dos.'); assert.equal(back({ type: 'task', kind: undefined }, { folder: false }), '“Lease.pdf” is back with your to-dos. The list it was on has gone.');
  assert.equal(back({ type: 'event', kind: undefined }, { item: { type: 'event', starts: '2027-01-04T09:00:00Z' } }), '“Lease.pdf” is back on 4 January.'); assert.equal(back({ type: 'event', kind: undefined }, { item: { type: 'event', allDay: '2026-12-23' } }), '“Lease.pdf” is back, for today.'); assert.equal(back({ type: 'event', kind: undefined }), '“Lease.pdf” is back in your days.');
  assert.equal(back({ type: 'person', kind: 'person' }), 'Lease.pdf is back in People.'); assert.equal(back({ type: 'money', kind: undefined }), '“Lease.pdf” is back in Money.'); assert.equal(back({ type: 'activity', kind: undefined }), '“Lease.pdf” is back in Fitness.'); assert.equal(back({ type: 'place', kind: undefined }), '“Lease.pdf” is back with your places.');
  assert.equal(backSaid(letter('Rent'), { box: 'archive' }, around), '“Rent” is back in Archive.'); assert.equal(backSaid(letter('Rent'), { box: 'inbox' }, around), '“Rent” is back in your Inbox.'); assert.equal(backSaid(letter('Rent', { was: 'sent' }), {}, around), '“Rent” is back in Sent.');
  const lost = (...x: Partial<Binned>[]) => x.map((y, i) => thing(`x${i}`, y)), todo = { type: 'task', kind: undefined } as const;
  assert.equal(manyBackSaid(3, [], 0), '3 things are back where they were.'); assert.equal(manyBackSaid(3, lost({}), 0), '3 things are back. One was in a folder that’s gone, so it’s straight in your Library.'); assert.equal(manyBackSaid(3, lost({}, {}), 1), '3 things are back. 2 were in folders that have gone, so they’re straight in your Library. One couldn’t be put back.'); assert.equal(manyBackSaid(1, [], 2), 'One thing is back where it was. 2 couldn’t be put back.'); assert.equal(manyBackSaid(0, [], 2, 'Putting it back needs a connection.'), 'None of them could be put back. Putting it back needs a connection.');
  assert.equal(manyBackSaid(3, lost(todo), 0), '3 things are back. One was on a list that’s gone.', 'a to-do was never in the Library'); assert.equal(manyBackSaid(3, lost(todo, {}), 1), '3 things are back. 2 were in folders or on lists that have gone. One couldn’t be put back.');
});
test('in a space that’s shared, straight in it is where it’s back; a long name is cut; and the time is there when that’s asked for', () => {
  const at = (x: Partial<Binned>, folder = true) => backSaid(thing('Rota', { space: 'spc_home', ...x }), { count: 1, folder }, around); assert.equal(at({}), '“Rota” is back in Home.'); assert.equal(at({ folder: 'House' }), '“Rota” is back in House.'); assert.equal(at({ folder: 'House' }, false), '“Rota” is back in Home. The folder it was in has gone.');
  assert.equal(calledIn(thing('x', { title: 'a'.repeat(300) })), `“${'a'.repeat(119)}…”`); assert.equal(detailIn(thing('x', { removed: '2026-12-22T14:10:00Z', who: 'Tom Reyes' }), around, true), 'Note, removed yesterday at 14:10 by Tom');
});
test('what was removed at one go is known by its time, and can come back at one go', () => {
  const at = (ms: number, x: Partial<Binned> = {}) => thing(`t${ms}`, { removed: ago(HOUR + ms), ...x }), rows = [at(0), at(1500), at(3200), at(60_000), at(61_000, { who: 'Tom' })], ids = (g: Gone) => together(rows, g).map((x) => x.row.id);
  assert.deepEqual(ids(rows[1]!), ['t0', 't1500', 't3200']); assert.deepEqual(ids(rows[3]!), ['t60000'], 'by somebody else is another time'); assert.deepEqual(together([], rows[0]!), [rows[0]]);
});
test('what things were in goes back before they do, and the outer folder before the inner', () => {
  const all = [thing('plan', { removed: ago(9) }), letter('l'), thing('outer', { kind: 'folder', removed: ago(10) }), thing('milk', { type: 'task', kind: undefined }), thing('shopping', { kind: 'list' }), thing('inner', { kind: 'folder', removed: ago(20) })];
  assert.deepEqual(inTurn([...all].reverse()).map((x) => x.map((g) => g.row.id)), [['outer'], ['inner'], ['shopping'], ['milk', 'l', 'plan']]); assert.deepEqual(inTurn([]), []);
});
test('emptying says how many of each, what it frees, and what stays', () => {
  assert.equal(emptySaid({ things: 41, letters: 0, bytes: 12e8, others: 0 }), 'This removes 41 things for good. That frees 1.2 GB.'); assert.equal(emptySaid({ things: 1, letters: 12, bytes: 0, others: 0 }), 'This removes 1 thing and 12 emails for good.');
  assert.equal(emptySaid({ things: 0, letters: 1, bytes: 0, others: 3 }), 'This removes 1 email for good. What others added to spaces you share stays until its 30 days are up.'); assert.equal(emptySaid({ things: 0, letters: 0, bytes: 0, others: 3 }), 'Everything here was added by others, to spaces you share. It stays until its 30 days are up.');
});
test('its sort is what it’s listed by, a folder with the files; and with no connection it’s still found by its name', () => {
  assert.equal(itsKind(thing('x', { kind: 'folder' })), 'file'); assert.equal(itsKind(thing('x', { type: 'money', kind: 'bill' })), 'money'); assert.equal(itsKind(letter('x')), 'mail'); assert.ok(looksFor('nan’s caf')(thing('Nan’s café'))); assert.ok(looksFor('ada re')(letter('Rent'))); assert.ok(!looksFor('ent')(letter('Rent', { from: 'Tom', address: 't@x.example' }))); assert.ok(!looksFor('x')(thing('x', { sealed: true })), 'nothing sealed is found by a name that isn’t its own');
});
