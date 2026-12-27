// What someone brings in by hand: calendars and contacts saved from somewhere else, as people really have them.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from '../file.ts';
import { sound } from './fake.ts';

const now = new Date('2026-12-21T09:00:00Z'), read = (text: string) => readFile(text, 'Europe/London', now), cal = (...l: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...l, 'END:VCALENDAR', ''].join('\r\n'), ev = (...l: string[]) => ['BEGIN:VEVENT', ...l, 'END:VEVENT'].join('\r\n'), card = (...l: string[]) => ['BEGIN:VCARD', ...l, 'END:VCARD', ''].join('\r\n');
const says = async (text: string) => { try { await read(text); } catch (e) { return (e as Error).message; } return ''; };

test('a calendar whole, however old or far off, and each event can be changed here', async () => {
  const f = await read(cal('X-WR-CALNAME:Family', ev('UID:old', 'DTSTART:20090401T090000Z', 'SUMMARY:First day'), ev('UID:far', 'DTSTART;VALUE=DATE:20350401', 'SUMMARY:Passport runs out'), ev('UID:choir', 'DTSTART;TZID=Europe/London:20240902T190000', 'DTEND;TZID=Europe/London:20240902T203000', 'RRULE:FREQ=WEEKLY', 'EXDATE;TZID=Europe/London:20241223T190000', 'SUMMARY:Choir', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'END:VALARM'), ev('UID:off', 'STATUS:CANCELLED', 'DTSTART:20270401T090000Z', 'SUMMARY:Called off')));
  for (const i of f.items) sound(i); assert.deepEqual([f.type, f.name, f.missed, f.items.map((i) => i.title).sort()], ['event', 'Family', 0, ['Choir', 'First day', 'Passport runs out']]);
  const choir = f.items.find((i) => i.title === 'Choir') as Extract<typeof f.items[number], { type: 'event' }>; assert.deepEqual([choir.starts, choir.data.repeat?.every, choir.data.except, choir.data.alerts, choir.readonly], ['2024-09-02T18:00:00.000Z', 'week', ['2024-12-23T19:00:00.000Z'], [15], undefined]);
});
test('a repeat that has no short way to say it is each time it happens, some years on, as nobody reads a file again', async () => {
  const f = await read(cal(ev('UID:club', 'DTSTART;TZID=Europe/London:20260106T190000', 'RRULE:FREQ=MONTHLY;BYDAY=1TU', 'SUMMARY:Book club'))), days = f.items.map((i) => i.type === 'event' ? i.starts!.slice(0, 10) : '');
  assert.equal(days[0], '2026-01-06'); assert.ok(days.includes('2029-02-06')); assert.ok(days.length > 48 && days.length < 100, String(days.length)); assert.equal(new Set(f.items.map((i) => i.ref)).size, days.length);
});
test('a moved time keeps its tie to its repeat', async () => {
  const f = await read(cal(ev('UID:choir', 'DTSTART:20260907T180000Z', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Choir'), ev('UID:choir', 'RECURRENCE-ID:20261214T180000Z', 'DTSTART:20261215T180000Z', 'SUMMARY:Choir')));
  const [all, one] = f.items; assert.equal(f.items.length, 2); assert.deepEqual(one!.links, [all!.ref]);
});
test('the same event is known in another copy of the file, and another one that has its id isn’t taken for it', async () => {
  const refs = async (...l: string[]) => (await read(cal(...l))).items.map((i) => i.ref), one = ev('UID:1', 'DTSTAMP:20260101T000000Z', 'DTSTART:20270105T090000Z', 'SUMMARY:Dentist');
  assert.deepEqual(await refs(one), await refs(one.replace('DTSTAMP:2026', 'DTSTAMP:2027'), ev('UID:2', 'DTSTART:20270106T090000Z', 'SUMMARY:Vet')).then((x) => x.slice(0, 1)));
  assert.notDeepEqual(await refs(one), await refs(ev('UID:1', 'DTSTART:20270105T090000Z', 'SUMMARY:Home match')));
});
test('events nobody gave an id are still events, and what isn’t one is counted', async () => {
  const f = await read(cal(ev('DTSTART:20270105T090000Z', 'SUMMARY:Dentist'), ev('UID:', 'DTSTART:20270106T090000Z', 'SUMMARY:Vet'), ev('UID:x', 'SUMMARY:No time at all'), ev('UID:y', 'DTSTART:soon', 'SUMMARY:Not a time')));
  assert.deepEqual([f.items.map((i) => i.title), f.missed], [['Dentist', 'Vet'], 2]); assert.equal(new Set(f.items.map((i) => i.ref)).size, 2);
});
test('contacts: people and businesses, but not lists of them, with where they work and no photo', async () => {
  const f = await read(card('VERSION:3.0', 'FN:Maya Lind', 'N:Lind;Maya;;;', 'ORG:Mill Lane Bikes', 'EMAIL:maya@lind.example', 'TEL:07700 900123', 'BDAY:1990-03-04', 'NOTE:Met at choir', 'PHOTO;ENCODING=b:AAAA', 'UID:u1') + card('VERSION:4.0', 'KIND:org', 'FN:The Swan', 'TEL:01273 000000') + card('VERSION:3.0', 'X-ADDRESSBOOKSERVER-KIND:group', 'FN:Friends') + card('VERSION:3.0', 'NOTE:nobody'));
  for (const i of f.items) sound(i); assert.deepEqual([f.type, f.missed, f.items.map((i) => i.title)], ['person', 1, ['Maya Lind', 'The Swan']]);
  const [maya, swan] = f.items.map((i) => i.type === 'person' ? i.data : null); assert.deepEqual([maya!.emails, maya!.phones, maya!.birthday, maya!.notes, swan!.kind], [['maya@lind.example'], ['07700 900123'], '1990-03-04', 'Met at choir\n\nOrganisation: Mill Lane Bikes', 'business']); assert.ok(!JSON.stringify(f).includes('AAAA'));
});
test('two people of one name, in a file that has no ids, are two; the same card twice is one', async () => {
  const one = card('VERSION:3.0', 'FN:Tom Reed', 'EMAIL:tom@reed.example'), f = await read(one + one + card('VERSION:3.0', 'FN:Tom Reed', 'TEL:07700 900456')); assert.equal(f.items.length, 2);
});
test('an older phone’s cards, written in another way', async () => {
  const f = await read(['BEGIN:VCARD', 'VERSION:2.1', 'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:L=C3=B8vstr=C3=B8m;Zo=C3=AB;;;', 'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Zo=C3=AB L=C3=B8v=', 'str=C3=B8m', 'TEL;CELL:07700900789', 'ADR;HOME;ENCODING=QUOTED-PRINTABLE:;;1 High Street=3B flat 2;Lewes;;;', 'END:VCARD', ''].join('\r\n'));
  assert.equal(f.items[0]!.title, 'Zoë Løvstrøm'); assert.deepEqual(f.items[0]!.type === 'person' && [f.items[0]!.data.phones, f.items[0]!.data.address], [['07700900789'], '1 High Street; flat 2, Lewes']);
});
test('what isn’t either, or is empty, or has been cut short, says so', async () => {
  assert.match(await says('name,email\nMaya,maya@lind.example'), /isn’t a calendar or contacts/); assert.match(await says('PK\u0003\u0004…'), /Open it first/); assert.match(await says(cal()), /no events in that calendar/); assert.match(await says(card('VERSION:3.0', 'X-ADDRESSBOOKSERVER-KIND:group', 'FN:Friends')), /nobody in that file/);
  assert.match(await says('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20270105T0900'), /Only part of that file/); assert.equal(await says(`\ufeff\r\n${cal(ev('UID:1', 'DTSTART:20270105T090000Z'))}`), '');
});
test('a file made to be slow isn’t', async () => {
  const t = Date.now(); await read(card(`FN;QUOTED-PRINTABLE:${'='.repeat(400_000)}`, 'TEL:1')).catch(() => {}); await read(cal(ev(`X:${'BEGIN:VEVENT'.repeat(30_000)}`, 'UID:1', 'DTSTART:20270105T090000Z'))).catch(() => {}); await read(`BEGIN:VCARD\n${'QUOTED-PRINTABLE'.repeat(200_000)}`).catch(() => {}); assert.ok(Date.now() - t < 4000, `${Date.now() - t} ms`);
});
