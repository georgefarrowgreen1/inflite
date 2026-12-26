import test from 'node:test'; import assert from 'node:assert/strict';
import { clip, cursorOf, each, emailOf, htmlOf, notesOf, splitExtras, textOf, titled, withExtras } from '../lib/text.ts';
import { differing } from '../lib/since.ts';
import { addDays, dayIn, instantAt, iso, startOf, wallOf, zoneNamed } from '../lib/time.ts';
import { all, at, parseXml, words } from '../lib/xml.ts';
import { parseBlocks, parseLine, splitValue, unescapeText, escapeText, writeBlock } from '../lib/lines.ts';

test('markup becomes words, and hostile markup nothing', () => {
  assert.equal(textOf('<p>One<br>two</p><ul><li>a</li><li>b</li></ul><script>alert(1)</script>'), 'One\ntwo\n• a\n• b');
  assert.equal(textOf('a &lt;script&gt; &amp;amp; &#8217; &#xD800; &bogus;'), 'a <script> &amp; ’ &bogus;');
  assert.equal(textOf('<style>x{}'), ''); assert.equal(textOf('2 < 3 and 5 > 4'), '2 < 3 and 5 > 4');
  assert.equal(htmlOf('<img src=x onerror=alert(1)>\n\nb\nc'), '<p>&lt;img src=x onerror=alert(1)&gt;</p><p>b<br>c</p>');
  assert.equal(notesOf('plain & simple'), 'plain & simple'); assert.equal(titled('\u202eevil\u0000  name\n', 'x'), 'evil name'); assert.equal(titled(' \n', 'Untitled'), 'Untitled');
  const cut = clip(`${'a'.repeat(8)}😀bbb`, 10); assert.equal(cut, `${'a'.repeat(8)}…`);
});
test('extras go at the end of notes and come back', () => {
  const s = withExtras('Bring cake', [['Where', 'The Swan,\nBath'], ['Title', '']]); assert.equal(s, 'Bring cake\n\nWhere: The Swan, Bath');
  assert.deepEqual(splitExtras(s, ['Where']), { notes: 'Bring cake', extras: { Where: ['The Swan, Bath'] } });
  assert.deepEqual(splitExtras('We ask:\nWhere: dunno', ['Where']), { notes: 'We ask:\nWhere: dunno', extras: {} });
  assert.deepEqual(splitExtras('Where: Bath', ['Where']), { notes: '', extras: { Where: ['Bath'] } });
});
test('addresses', () => { assert.equal(emailOf(' Maya@Mail.Example '), 'maya@mail.example'); for (const x of ['x', 'a@b', 'a b@c.example', 'a..b@c.example', '<a@b.example>', null]) assert.equal(emailOf(x), null); });
test('a cursor that isn’t one starts again', () => { for (const x of [null, '', 'null', '[1]', '{', '3']) assert.deepEqual(cursorOf(x), {}); assert.deepEqual(cursorOf('{"a":1}'), { a: 1 }); });
test('several at once stay in order', async () => { let now = 0, most = 0; const r = await each([3, 1, 2], 2, async (n) => { most = Math.max(most, ++now); await new Promise((f) => setTimeout(f, n)); now--; return n * 2; }); assert.deepEqual(r, [6, 2, 4]); assert.equal(most, 2); });

test('only what differs is given again, and what only slid into the past isn’t gone', async () => {
  const f = (ref: string, title: string, allDay?: string) => ({ type: 'event' as const, ref, title, ...(allDay ? { allDay } : {}), data: {} }), one = await differing(undefined, [f('a', 'A', '2026-01-01'), f('b', 'B', '2026-12-25'), f('b', 'again')]);
  assert.deepEqual(one.items.map((x) => x.title), ['A', 'B']); assert.ok(one.items.every((x) => x.updated));
  const two = await differing(one.marks, [f('b', 'B2', '2026-12-25')], '2026-06-01'); assert.deepEqual([two.items.map((x) => x.title), two.gone], [['B2'], []]); assert.notEqual(two.items[0]!.updated, one.items[1]!.updated);
  assert.deepEqual((await differing(one.marks, [], '2026-06-01')).gone, ['b']); assert.deepEqual((await differing(two.marks, [f('b', 'B2', '2026-12-25')])).items, []);
});

test('clocks: skipped, repeated and ordinary times', () => {
  assert.equal(iso(instantAt('Europe/London', Date.UTC(2026, 2, 29, 1, 30))), '2026-03-29T01:30:00.000Z'); // skipped: an hour on
  assert.equal(iso(instantAt('Europe/London', Date.UTC(2026, 9, 25, 1, 30))), '2026-10-25T00:30:00.000Z'); // twice: the first
  assert.equal(iso(instantAt('America/New_York', Date.UTC(2026, 6, 1, 9))), '2026-07-01T13:00:00.000Z');
  assert.equal(iso(startOf('Pacific/Auckland', '2026-12-21')), '2026-12-20T11:00:00.000Z'); assert.equal(dayIn('Pacific/Auckland', Date.parse('2026-12-20T11:00:00Z')), '2026-12-21');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29'); assert.equal(iso(wallOf('2026-12-21')), '2026-12-21T00:00:00.000Z');
  assert.equal(zoneNamed('GMT Standard Time'), 'Europe/London'); assert.equal(zoneNamed('/mozilla.org/20050126_1/Europe/Paris'), 'Europe/Paris'); assert.equal(zoneNamed('Customised Time Zone 1'), null); assert.equal(zoneNamed(undefined), null);
});

test('xml: prefixes, CDATA, comments, and nothing it could reach for', () => {
  const x = parseXml('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><D:multistatus xmlns:D="DAV:"><!-- <D:response/> --><D:response><D:href>/a&amp;b/</D:href><D:prop a="x>y"><C:data><![CDATA[BEGIN <&> END]]></C:data><e/>&x;</D:prop></D:response></D:multistatus>');
  assert.equal(all(x, 'response').length, 1); const r = all(x, 'response')[0]!; assert.equal(words(at(r, 'href')), '/a&b/'); assert.equal(words(at(r, 'prop', 'data')), 'BEGIN <&> END'); assert.equal(words(at(r, 'prop')), '&x;');
  for (const s of ['', '<a', '<a><b></a>', '</x>', '<!-- x', '<a b="']) assert.doesNotThrow(() => parseXml(s));
});

test('lines: folding, quotes, parameters, and back again', () => {
  assert.deepEqual({ ...parseLine('ATTENDEE;CN="Doe; Ada: the first";ROLE=CHAIR:mailto:ada@home.example')!, raw: 0 }, { name: 'ATTENDEE', params: { CN: 'Doe; Ada: the first', ROLE: 'CHAIR' }, value: 'mailto:ada@home.example', raw: 0 });
  assert.equal(parseLine('item1.TEL;type=CELL;type=pref:1')!.params.TYPE, 'CELL,pref'); assert.equal(parseLine('TEL;WORK:1')!.params.TYPE, 'WORK'); assert.equal(parseLine('no colon'), null); assert.equal(parseLine('X;A="open:1')?.value, '1');
  const b = parseBlocks('BEGIN:VCALENDAR\r\nX:a\r\n b\r\n\tc\r\nBEGIN:VEVENT\r\nEND:NOPE\r\nUID:1\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:2')[0]!; assert.equal(b.props[0]!.value, 'abc'); assert.equal(b.blocks.length, 2);
  assert.deepEqual(splitValue('a\\;b;c\\\\;d', ';').map(unescapeText), ['a;b', 'c\\', 'd']); assert.equal(unescapeText(escapeText('a,b;c\\n\nd')), 'a,b;c\\n\nd');
  const long = { name: 'VEVENT', props: [{ name: 'SUMMARY', params: { X: 'a"b;c' }, value: 'é😀'.repeat(60) }], blocks: [] }, out = writeBlock(long);
  for (const l of out.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75, l); const p = parseBlocks(out)[0]!.props[0]!; assert.equal(p.value, long.props[0]!.value); assert.equal(p.params.X, 'a"b;c');
});
