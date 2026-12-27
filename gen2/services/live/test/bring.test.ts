// Bringing in a file: what's said before anything's kept, what's handed to core, and what's said when it can't be.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Refused } from '@inflite/contract';
import { world } from './stand.ts';

const cal = (...l: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...l, 'END:VCALENDAR', ''].join('\r\n'), ev = (uid: string, start: string, title: string, ...l: string[]) => ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART${start}`, `SUMMARY:${title}`, ...l, 'END:VEVENT'].join('\r\n');
const many = (n: number) => cal(...Array.from({ length: n }, (_, i) => ev(`m${i}`, `:20270105T${String(i % 24).padStart(2, '0')}0000Z`, `Event ${i}`)));
/** Core as it is for a file: it knows what it has, and only adds. */
const keeps = async (o: Parameters<typeof world>[0] = {}) => { const have = new Set<string>(), calls: { batch?: string; connector: string; n: number }[] = [], w = await world({ ...o, core: { 'item.apply': (c) => { const b = c.body as unknown as { connector: string; batch?: string; items: { ref: string }[] }; calls.push({ batch: b.batch, connector: b.connector, n: b.items.length }); const added = b.items.filter((i) => !have.has(i.ref)); for (const i of added) have.add(i.ref); return { ok: true, body: { added: added.length, changed: 0, removed: 0 }, touched: added.length ? [{ space: 'acc_ada', kind: 'items', seq: calls.length }] : [], tell: [], cookie: [], status: 200 }; }, ...o.core } });
  return { w, have, calls, bring: (text: string, save = false, name = 'basic.ics') => w.t.ok(w.ada, 'import.file', { body: { name, text, save } }) }; };

test('it says what’s in it first, and keeps nothing until it’s asked to', async () => {
  const { bring, calls } = await keeps(), text = cal('X-WR-CALNAME:Family', ev('old', ':20200301T090000Z', 'Long ago'), ev('d', ':20261223T090000Z', 'Dentist'), ev('p', ';VALUE=DATE:20270601', 'Passport runs out'), ev('c', ';TZID=Europe/London:20261207T190000', 'Choir', 'RRULE:FREQ=WEEKLY'), ev('x', ':soon', 'Not a time'));
  assert.deepEqual(await bring(text), { kind: 'event', found: 4, skipped: 1, sample: [{ title: 'Long ago', detail: 'Sunday 1 March 2020, 09:00' }, { title: 'Choir', detail: 'Monday 7 December, 19:00, and repeats' }, { title: 'Dentist', detail: 'Wednesday 23 December, 09:00' }, { title: 'Passport runs out', detail: 'Tuesday 1 June 2027' }] }); assert.equal(calls.length, 0);
});
test('saved, it’s handed over in parts that are one reading, and the way back is what undoes it all', async () => {
  const { bring, calls, w } = await keeps(), r = await bring(many(230), true); assert.equal(r.found, 230); assert.deepEqual(calls.map((c) => [c.connector, c.n]), [['file', 100], ['file', 100], ['file', 30]]); assert.equal(new Set(calls.map((c) => c.batch)).size, 1); assert.equal(r.journal, `jrn_${calls[0]!.batch}`);
  const again = await w.t.call(w.ada, 'import.file', { body: { name: 'basic.ics', text: many(231), save: true } }); assert.ok(again.ok); assert.equal((again.body as { found: number }).found, 1); assert.deepEqual(again.touched, [{ space: 'acc_ada', kind: 'items', seq: 6 }], 'their other devices hear of it');
});
test('the same file twice adds nothing, and there’s nothing to undo', async () => {
  const { bring } = await keeps(); await bring(many(3), true); const r = await bring(many(3), true); assert.deepEqual([r.found, r.journal], [0, undefined]);
});
test('each is marked with the calendar’s own name, or the file’s', async () => {
  for (const [text, name, from] of [[cal('X-WR-CALNAME:Family', ev('d', ':20261223T090000Z', 'Dentist')), 'basic.ics', 'Family'], [many(1), 'School terms.ics', 'School terms'], [many(1), '.ics', 'a file']] as const) { let got: unknown; const { bring } = await keeps({ core: { 'item.apply': (c) => { got = (c.body as unknown as { items: { from: string }[] }).items[0]!.from; return { added: 1, changed: 0, removed: 0 }; } } }); await bring(text, true, name); assert.equal(got, from); }
});
test('contacts', async () => {
  const { bring } = await keeps(), r = await bring('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Maya Lind\r\nEMAIL:maya@lind.example\r\nEND:VCARD\r\nBEGIN:VCARD\r\nVERSION:3.0\r\nNOTE:nobody\r\nEND:VCARD\r\n', false, 'contacts.vcf'); assert.deepEqual(r, { kind: 'person', found: 1, skipped: 1, sample: [{ title: 'Maya Lind', detail: 'maya@lind.example' }] });
});
test('one record core won’t have doesn’t hold up the rest, and is counted', async () => {
  const w = await keeps({ core: { 'item.apply': (c) => { const all = (c.body as unknown as { items: { title: string }[] }).items; if (all.some((i) => i.title === 'Event 7')) throw new Refused('bad_request', 'no'); return { added: all.length, changed: 0, removed: 0 }; } } }), r = await w.bring(many(20), true); assert.deepEqual([r.found, r.skipped], [19, 1]);
});
test('stopped halfway, it says what to do, and the same file again adds the rest', async () => {
  let down = false, n = 0; const have = new Set<string>(), { bring, w } = await keeps({ core: { 'item.apply': (c) => { if (down && n++) throw new Refused('busy'); const all = (c.body as unknown as { items: { ref: string }[] }).items, fresh = all.filter((i) => !have.has(i.ref)); for (const i of fresh) have.add(i.ref); return { added: fresh.length, changed: 0, removed: 0 }; } } }), phone = w.socket('acc_ada', 'ses_1');
  down = true; await assert.rejects(bring(many(150), true), /busy: Not all of it could be added just now/); assert.equal(have.size, 100); assert.deepEqual(phone.said.map((n) => n.t === 'changed' && n.kind), ['items'], 'their other devices hear of what did go in'); down = false; assert.equal((await bring(many(150), true)).found, 50);
});
test('what isn’t a calendar or contacts is refused in words, with nothing asked of core', async () => {
  const { bring, calls } = await keeps(); await assert.rejects(bring('hello', true), /cannot: That isn’t a calendar or contacts/); assert.equal(calls.length, 0);
});
