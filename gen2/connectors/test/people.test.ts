import test from 'node:test'; import assert from 'node:assert/strict';
import type { Change, ItemOf } from '@inflite/contract';
import { birthdayFrom, nameParts, person, readCards, writeCard } from '../lib/vcard.ts';
import { held, item, sound } from './fake.ts';

const now = new Date('2026-12-21T09:00:00Z'), card = (...l: string[]) => ['BEGIN:VCARD', ...l, 'END:VCARD', ''].join('\r\n');
const apple = card('VERSION:3.0', 'N:Doe;Ada;;Dr.;', 'FN:Dr. Ada Doe', 'ORG:Mill Lane\\, Ltd;Design', 'EMAIL;type=INTERNET;type=HOME:ada@home.example', 'EMAIL;type=INTERNET;type=WORK;type=pref:Ada@Work.example', 'item1.TEL;type=pref:+44 20 7946 0000', 'item1.X-ABLabel:_$!<HomeFax>!$_', 'TEL;type=CELL:07700 900123', 'item2.ADR;type=HOME:;;1 Mill Lane\\nFlat 2;Bath;;BA1 1AA;UK', 'NOTE:Likes\\nhills\\, tea', 'BDAY;X-APPLE-OMIT-YEAR=1604:1604-04-02', 'PHOTO;ENCODING=b;TYPE=JPEG:AAAA', ' BBBB', 'UID:u-1');
test('version 3, with Apple’s own ways', () => {
  const [c] = readCards(apple), f = sound(person(c!, '/a.vcf', '"1"')) as { title: string; data: ItemOf<'person'>['data'] }; assert.equal(f.title, 'Dr. Ada Doe');
  assert.deepEqual(f.data, { kind: 'person', emails: ['ada@work.example', 'ada@home.example'], phones: ['+44 20 7946 0000', '07700 900123'], birthday: '--04-02', address: '1 Mill Lane, Flat 2, Bath, BA1 1AA, UK', notes: 'Likes\nhills, tea' });
});
test('version 4, organisations, groups and people with no name', () => {
  const [a, b, g, n, m] = readCards(card('VERSION:4.0', 'KIND:individual', 'FN:Tom', 'TEL;VALUE=uri;PREF=2:tel:+44-1', 'TEL;VALUE=uri;PREF=1:tel:+44-2', 'EMAIL;PREF=1:mailto:tom@home.example', 'BDAY:19900402', 'UID:urn:uuid:9') + card('VERSION:4.0', 'KIND:org', 'FN:The Swan') + card('VERSION:3.0', 'X-ADDRESSBOOKSERVER-KIND:group', 'FN:Friends') + card('VERSION:3.0', 'EMAIL:not an address', 'EMAIL:maya@home.example') + card('VERSION:3.0', 'N:Lee;Maya'));
  assert.deepEqual([a!.phones, a!.birthday, a!.uid, a!.emails], [['+44-2', '+44-1'], '1990-04-02', '9', ['tom@home.example']]); assert.equal(b!.business, true); assert.equal(g!.group, true); assert.deepEqual([n!.name, n!.emails], ['maya@home.example', ['maya@home.example']]); assert.equal(m!.name, 'Maya Lee');
});
test('birthdays', () => { assert.equal(birthdayFrom('--0229'), '--02-29'); assert.equal(birthdayFrom('1990-04-02T00:00:00Z'), '1990-04-02'); for (const x of ['', '1990-13-02', '1990-02-30', 'soon', '19900431']) assert.equal(birthdayFrom(x), undefined, x); assert.deepEqual(nameParts('Ada van Doe'), { given: 'Ada van', family: 'Doe' }); assert.deepEqual(nameParts('Ada'), { given: 'Ada', family: '' }); });
test('a change keeps labels, the photograph and everything else', () => {
  const before = held(person(readCards(apple)[0]!, '/a.vcf')) as ItemOf<'person'>, after = { ...before, data: { ...before.data, phones: ['07700 900123', '01225 000000'], emails: ['ada@home.example'], birthday: '1990-04-02', notes: 'x,y' } }, out = writeCard(apple, 'u-1', { did: 'changed', before, item: after } as Change, now);
  for (const l of ['PHOTO;ENCODING=b;TYPE=JPEG:AAAABBBB', 'TEL;type=CELL:07700 900123', 'TEL;TYPE=CELL:01225 000000', 'EMAIL;type=INTERNET;type=HOME:ada@home.example', 'BDAY:1990-04-02', 'NOTE:x\\,y', 'N:Doe;Ada;;Dr.;', 'ORG:Mill Lane\\, Ltd;Design', 'REV:2026-12-21T09:00:00Z']) assert.ok(out.includes(`${l}\r\n`), l);
  assert.doesNotMatch(out, /Work\.example|HomeFax|7946/); const c = readCards(out)[0]!; assert.deepEqual([c.phones, c.emails, c.birthday, c.notes], [after.data.phones, after.data.emails, '1990-04-02', 'x,y']);
});
test('someone new, there and back', () => {
  for (const d of [{ emails: ['maya@home.example'], phones: ['+44 1'], birthday: '--02-29', address: '1 Mill Lane; Bath', notes: 'a\r\nTEL:999' }, { kind: 'business' }]) { const i = item('person', { title: 'Maya Lee', data: d }), t = writeCard(null, 'n', { did: 'made', item: i }, now), c = readCards(t)[0]!; assert.deepEqual([c.name, c.emails, c.phones, c.birthday, c.address, c.business], ['Maya Lee', i.data.emails, i.data.phones, i.data.birthday, i.data.address, i.data.kind === 'business']); }
});
