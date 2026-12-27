// What a file's page works out for itself: words that can be read there, names it's sent under, and what's said of a replacement.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { isWords, madeSaid, nameIn, noMail, placedSaid, sentAs, shortOf, wordsOf, type Versions } from '../src/screens/item/plain.ts';

const now = Date.parse('2026-12-10T12:00:00Z'), a = { zone: 'Europe/London', now }, bytes = (...x: number[]) => new Uint8Array(x);
const v = (id: string, made: string, who = 'Maya Lind', size = 10) => ({ id, name: 'Lease.pdf', size, mime: 'application/pdf', made, who }), OLD = 'The new one is in place. The old one is under Earlier versions.';

test('plain words are told from anything else', () => {
  for (const [mime, name] of [['text/plain', 'a'], ['text/csv; charset=utf-8', 'a'], ['text/markdown', 'a'], ['application/json', 'a'], ['', 'a.md'], ['application/octet-stream', 'a.LOG'], ['application/vnd.ms-excel', 'a.csv']] as const) assert.ok(isWords(mime, name), `${mime} ${name}`);
  for (const [mime, name] of [['text/html', 'a.txt'], ['image/svg+xml', 'a.txt'], ['application/pdf', 'a.txt'], ['', 'a.html'], ['application/vnd.ms-excel', 'a.xls'], ['text/calendar', 'a']] as const) assert.ok(!isWords(mime, name), `${mime} ${name}`);
});
test('they’re read whichever way they were written', () => {
  assert.equal(wordsOf(new TextEncoder().encode('\ufeffCafé\r\nTwo\n\n')), 'Café\nTwo'); assert.equal(wordsOf(bytes(0x43, 0x61, 0x66, 0xe9)), 'Café'); assert.equal(wordsOf(bytes(0xff, 0xfe, 0x48, 0, 0x69, 0)), 'Hi'); assert.equal(wordsOf(bytes(0x50, 0x4b, 0, 1)), null); assert.equal(wordsOf(bytes()), '');
});
test('a long one is cut where a line or a word ends', () => {
  assert.equal(shortOf('one\ntwo'), 'one\ntwo'); const lines = Array.from({ length: 60 }, (_, i) => `Line ${i + 1}`).join('\n'); assert.ok(shortOf(lines).endsWith('Line 24')); const long = 'word '.repeat(900).trim(), short = shortOf(long); assert.ok(short.length <= 1800 && short.endsWith('word')); assert.equal(shortOf('x'.repeat(5000)).length, 1600);
});
test('it’s sent with an ending on its name, once', () => {
  assert.equal(sentAs('Boiler warranty', 'application/pdf'), 'Boiler warranty.pdf'); assert.equal(sentAs('Lease.pdf', 'application/pdf'), 'Lease.pdf'); assert.equal(sentAs('Bill 12.50', 'application/pdf'), 'Bill 12.50.pdf'); assert.equal(sentAs('Song.mp3', 'audio/mpeg'), 'Song.mp3'); assert.equal(sentAs('Thing', 'application/x-odd'), 'Thing'); assert.equal(sentAs(' ', undefined), 'File'); assert.equal(sentAs('Lease.final', 'application/pdf'), 'Lease.final.pdf'); assert.equal(sentAs('Shed.JPEG', 'image/jpeg'), 'Shed.JPEG'); assert.equal(sentAs('ride.gpx', 'text/plain'), 'ride.gpx'); assert.equal(sentAs('Book.epub', 'application/zip'), 'Book.epub');
});
test('one that’s too large for a message says so, and what to do', () => {
  assert.equal(noMail(1000), null); assert.equal(noMail(40e6), 'That’s 40 MB, and a message can carry 18. Share it in a space instead.'); assert.equal(noMail(2e9), 'That’s 2 GB, and a message can carry 18 MB. Share it in a space instead.'); assert.equal(noMail(0), 'There’s nothing in it to send.');
});
test('when a version was made', () => { assert.equal(madeSaid('2026-12-10T09:02:00Z', a), 'Today, 09:02'); assert.equal(madeSaid('2026-12-03T14:02:00Z', a), '3 December, 14:02'); });
test('what’s said of a replacement, when someone else made one meanwhile and when nobody did', () => {
  const first = v('v1', '2026-12-01T10:00:00Z'), was: Versions = { now: first, versions: [] }, mine = v('v3', '2026-12-10T12:00:00Z');
  assert.equal(placedSaid(was, { now: mine, versions: [first] }, 'Maya Lind', a), OLD); assert.equal(placedSaid(null, null, 'Maya Lind', a), OLD); assert.equal(placedSaid({ now: mine, versions: [first] }, { now: mine, versions: [first] }, 'Maya Lind', a), OLD, 'how it stood was only heard afterwards');
  const said = (made: string, who?: string) => placedSaid(was, { now: mine, versions: [{ ...v('v2', made, who), who }, first] }, 'Maya Lind', a);
  assert.equal(said('2026-12-10T11:59:10Z', 'Tom Reyes'), 'Tom replaced this a minute ago too. Theirs is under Earlier versions.'); assert.equal(said('2026-12-10T11:40:00Z'), 'Someone else replaced this 20 minutes ago too. Theirs is under Earlier versions.'); assert.equal(said('2026-12-10T11:59:10Z', 'Maya Lind'), 'You replaced this a minute ago too. That one is under Earlier versions.');
});
test('who made each, told apart when they share a first name', () => {
  const of = (...who: string[]): Versions => ({ now: v('v0', '2026-12-01T10:00:00Z', who[0]), versions: who.slice(1).map((w, i) => v(`v${i + 1}`, '2026-12-01T09:00:00Z', w)) });
  assert.equal(nameIn(of('Maya Lind', 'Tom Reyes'), 'Tom Reyes'), 'Tom'); assert.equal(nameIn(of('Tom Lind', 'Tom Reyes'), 'Tom Reyes'), 'Tom Reyes');
});
