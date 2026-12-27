// An event as a file, read back by what reads everyone else's, and a chosen file made ready to be read.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item } from '@inflite/contract'; import { readFile } from '../../connectors/file.ts';
import { chosen, fileName, givable, icsOf } from '../src/parts/ics.ts';

type Event = Extract<Item, { type: 'event' }>; const L = 'Europe/London', now = Date.parse('2026-12-21T13:05:00Z');
const event = (x: object, data: object = {}) => ({ id: 'itm_1', type: 'event', title: 'Dinner', space: 'me', owner: 'acc_m', source: 'inflite', sealed: false, links: [], version: 3, created: '2026-12-01T00:00:00Z', updated: '2026-12-01T00:00:00Z', data, ...x }) as unknown as Event;
const back = async (i: Event) => { const { items, missed } = await readFile(icsOf(i, { zone: L, now }), L, new Date(now)); assert.deepEqual([items.length, missed], [1, 0]); const f = items[0]!; assert.ok(f.type === 'event'); return f; };

test('what it says comes back as it was', async () => {
  const f = await back(event({ title: 'Dinner; with Tom, at “Mill\\Lane”', starts: '2026-12-26T19:00:00.000Z', ends: '2026-12-26T21:30:00.000Z' }, { location: '1 High Street, Lewes', notes: 'Bring:\n- wine\n- Zoë’s jacket 🧥 '.repeat(20).trim(), alerts: [30], people: ['itm_9'] }));
  assert.deepEqual([f.title, f.starts, f.ends, f.data.location, f.data.people, f.data.alerts], ['Dinner; with Tom, at “Mill\\Lane”', '2026-12-26T19:00:00.000Z', '2026-12-26T21:30:00.000Z', '1 High Street, Lewes', undefined, []]); assert.equal(f.data.notes, 'Bring:\n- wine\n- Zoë’s jacket 🧥 '.repeat(20).trim());
});
test('whole days, and one with no end', async () => {
  const f = await back(event({ allDay: '2027-03-27', allDayUntil: '2027-03-29' })); assert.deepEqual([f.allDay, f.allDayUntil], ['2027-03-27', '2027-03-29']); assert.deepEqual([(await back(event({ allDay: '2026-12-31' }))).allDay, (await back(event({ allDay: '2026-12-31' }))).allDayUntil], ['2026-12-31', undefined]); assert.equal((await back(event({ starts: '2026-12-26T19:00:00.000Z' }))).ends, undefined);
});
test('repeats, on clocks that change, with the times left out', async () => {
  for (const [zone, starts, x] of [[L, '2026-09-07T18:00:00.000Z', '2026-12-14T19:00:00.000Z'], ['America/New_York', '2026-09-07T22:00:00.000Z', '2026-12-14T23:00:00.000Z'], ['Asia/Kolkata', '2026-09-07T12:30:00.000Z', '2026-12-14T12:30:00.000Z'], ['Pacific/Auckland', '2026-09-07T07:00:00.000Z', '2026-12-14T06:00:00.000Z']] as const) {
    const f = await back(event({ starts }, { zone, repeat: { every: 'week', interval: 2, until: '2027-06-28' }, except: [x] })); assert.deepEqual([f.starts, f.data.repeat, f.data.except, f.data.zone], [starts, { every: 'week', interval: 2, until: '2027-06-28' }, [x], zone], zone);
  }
  for (const [starts, repeat] of [['2026-12-31T09:00:00.000Z', { every: 'month', interval: 1, day: 31 }], ['2027-02-28T09:00:00.000Z', { every: 'month', interval: 1, day: 30 }], ['2028-02-29T09:00:00.000Z', { every: 'year', interval: 1, day: 29 }], ['2026-12-21T09:00:00.000Z', { every: 'week', interval: 1, on: [1, 3, 5], count: 12 }], ['2026-12-21T09:00:00.000Z', { every: 'day', interval: 3 }], ['2026-12-21T09:00:00.000Z', { every: 'year', interval: 1 }]] as const) assert.deepEqual((await back(event({ starts }, { repeat }))).data.repeat, repeat, JSON.stringify(repeat));
  const d = await back(event({ allDay: '2026-12-21' }, { repeat: { every: 'week', interval: 1, until: '2027-01-25' }, except: ['2026-12-28T00:00:00.000Z'] })); assert.deepEqual([d.data.repeat?.until, d.data.except], ['2027-01-25', ['2026-12-28T00:00:00.000Z']]);
});
test('a time left out stays out in someone else’s calendar, once the repeat has been moved to another time of day or to whole days', async () => {
  // (known by its day here, and by its very moment there)
  const weekly = { zone: L, repeat: { every: 'week', interval: 1 }, except: ['2026-12-14T19:00:00.000Z'] }, f = await back(event({ starts: '2026-09-07T17:30:00.000Z' }, weekly)); assert.deepEqual(f.data.except, ['2026-12-14T18:30:00.000Z']);
  assert.deepEqual((await back(event({ allDay: '2026-09-07' }, { ...weekly, except: ['2026-09-13T23:30:00.000Z'] }))).data.except, ['2026-09-14T00:00:00.000Z']);
});
test('it’s written as others’ calendars need it: short lines, no line of its own from what’s in it, and its zone beside its name', () => {
  const s = icsOf(event({ title: `${'é'.repeat(100)}\r\nEND:VEVENT`, starts: '2026-09-07T18:00:00.000Z' }, { zone: L, repeat: { every: 'week', interval: 1 }, notes: '<p>Hello<br>there</p>' }), { zone: L, now }), lines = s.split('\r\n');
  assert.ok(lines.every((l) => new TextEncoder().encode(l).length <= 75)); assert.equal(lines.filter((l) => l === 'END:VEVENT').length, 1); assert.ok(!/[^\r]\n/.test(s)); assert.ok(s.includes('BEGIN:DAYLIGHT\r\nDTSTART:20260329T010000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nTZOFFSETFROM:+0000\r\nTZOFFSETTO:+0100')); assert.ok(s.includes('DESCRIPTION:Hello\\nthere')); assert.ok(s.includes('UID:itm_1@inflite.ai'));
});
test('a sealed one, or one nobody’s settled a time for, can’t be given to anyone', () => {
  // (one that had a time, and has been put to a vote since, still has it underneath)
  const vote = (settled?: string) => event({ starts: '2026-12-26T19:00:00Z' }, { poll: { options: [{ id: 'a', starts: '2026-12-27T19:00:00Z', yes: [] }], ...(settled ? { settled } : {}) } }); assert.deepEqual([givable(vote()), givable(vote('a'))], [false, true]);
  assert.equal(givable(event({ starts: '2026-12-26T19:00:00Z' })), true); assert.equal(givable(event({ starts: '2026-12-26T19:00:00Z', sealed: true })), false); assert.equal(givable(event({}, { poll: { options: [] } })), false); assert.equal(givable({ ...event({ starts: '2026-12-26T19:00:00Z' }), type: 'task' } as never), false);
});
test('its file’s name is its own, as far as a file can be called it', () => {
  assert.deepEqual(['Dinner', 'Tom / Ada: “lunch?”', '../../x', '…', '', 'a'.repeat(200), 'CON\u202egpj'].map(fileName), ['Dinner.ics', 'Tom Ada “lunch ”.ics', 'x.ics', '….ics', 'Event.ics', `${'a'.repeat(80)}.ics`, 'CON gpj.ics']);
});
test('a chosen file: however it’s written, without its pictures; and what isn’t one says so', () => {
  const enc = (s: string) => new TextEncoder().encode(s), text = (b: Uint8Array) => { const r = chosen(b); return 'text' in r ? r.text : r.wrong; }, card = (more = '') => `BEGIN:VCARD\r\nFN:Zoë\r\n${more}TEL:1\r\nEND:VCARD\r\n`;
  assert.equal(text(enc(card())), card()); assert.equal(text(Uint8Array.from(card(), (c) => c.charCodeAt(0))), card(), 'an older one'); const wide = new Uint8Array(2 + card().length * 2); wide.set([0xff, 0xfe]); [...card()].forEach((c, i) => { wide[2 + i * 2] = c.charCodeAt(0); }); assert.equal(text(wide), card());
  const photo = `item1.PHOTO;ENCODING=b;TYPE=JPEG:${'A'.repeat(60)}\r\n${` ${'B'.repeat(74)}\r\n`.repeat(100_000)}`, t = Date.now(); assert.equal(text(enc(card(photo))), card()); assert.ok(Date.now() - t < 3000);
  assert.match(text(enc(card(`NOTE:${'Ω'.repeat(3e6)}\r\n`))), /too big/, 'as it’s sent, each of those is two');
  assert.match(text(enc('name,email\nMaya,maya@lind.example')), /ends in \.ics or \.vcf/); assert.match(text(enc('PK\u0003\u0004')), /zip/); assert.match(text(new Uint8Array(0)), /ends in \.ics/); assert.match(text(enc(card(`NOTE:${'x'.repeat(5e6)}\r\n`))), /too big/);
});
