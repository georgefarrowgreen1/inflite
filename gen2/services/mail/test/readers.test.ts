// Mail's two readers held to each other, and what's found in a message held to what it says. same.test.ts asks whether
// anything changed on the way from the first generation; this asks whether it's right, and stays when that goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CORPUS, corpus, survey } from '../reader/mail-read/tools/compare.mjs';
import { BOUNDS, readIncoming } from '../reader/reader.js';
import { cleanMessageId, readMessage } from '../reader/read.js';
import { spotEmail } from '../reader/spot.js';
import { parcelsOf, returnBy, trackOf } from '../reader/parcels.js';
import { billsOf, compare, moneyOf, type Paid } from '../reader/bills.js';
import { came, samples, zone } from './samples.ts';

process.env.TZ = 'UTC';   // as a Worker's is
const as = { envelopeFrom: 'x@lane.example', id: 'msg_1', domain: 'me.inflite.ai', now: came }, file = (name: string) => new Uint8Array(readFileSync(`${CORPUS}/${name}`)), DAY = 864e5;
async function by(mode: string | undefined, raw: Uint8Array, load?: () => Promise<never>) { const lines: string[] = [], read = await readIncoming(raw, as, mode, { log: (l) => lines.push(l), ...(load ? { load } : {}) }); return { read, lines, path: lines[0] && (JSON.parse(lines[0]) as { path: string }).path }; }

test('the two readers differ over the awkward messages only as written down, with which is right and why', async () => {
  const s = await survey(), kept = JSON.parse(readFileSync(`${CORPUS}/disagreements.json`, 'utf8')) as { total: number; identical: number; causes: Record<string, { right: string; why: string; entries: string[] }> }, named = Object.values(kept.causes).flatMap((c) => c.entries);
  for (const [cause, c] of Object.entries(kept.causes)) assert.ok(['rust', 'js', 'neither'].includes(c.right) && c.why, cause);
  assert.equal(new Set(named).size, named.length, 'each under one cause'); assert.deepEqual(Object.keys(s.pairs).sort(), named.sort(), 'TZ=UTC node tools/diff-report.mjs --write, in reader/mail-read, writes them down again'); assert.deepEqual([s.total, s.identical], [kept.total, kept.identical]); assert.ok(s.total >= 390);
  for (const one of ['throws-rust-only', 'throws-js-only', 'shape']) assert.deepEqual(s.classes[one] ?? [], []);
});
test('one that the reader in Rust can’t read is read by the other, and the log says nothing of it', async () => {
  const raw = file('generated/forward-rfc822-attachment.eml'), other = await readMessage(raw, as); assert.equal((await by('rust', raw)).path, 'rust');
  for (const load of [() => Promise.reject(new Error('ada@post.example')), () => Promise.resolve({ readMessageShaped() { throw new WebAssembly.RuntimeError('unreachable'); } } as never)]) { const r = await by('rust', raw, load); assert.deepEqual(r.read, other); assert.equal(r.path, 'js-fallback'); assert.ok(!r.lines.join('').includes('@')); }
  const said = (await by('rust', new TextEncoder().encode('From: Maya Lane <maya@lane.example>\r\nSubject: The plan\r\nMessage-ID: <plan@lane.example>\r\n\r\nMeet at eight\r\n'))).lines; assert.equal(said.length, 1); assert.doesNotMatch(said[0]!, /maya|plan|eight|msg_1|@/i);
});
test('one that would take the slower reader seconds never reaches it', async () => {
  for (const name of ['js-hang-seed1-13310.eml', 'js-hang-seed1-12.eml']) { const raw = file(`../fuzz/crashes/${name}`), t = performance.now(), r = await by('shadow', raw); assert.equal(r.path, 'rust-guard'); assert.ok(performance.now() - t < 1500, name); }
  assert.ok(corpus().every((m) => m.raw.length < BOUNDS.bytes));
});
test('a message’s id never brings a line of its own', () => { assert.equal(cleanMessageId(' <a@lane.example>\r\nBcc: b@lane.example '), 'a@lane.example>Bcc:b@lane.example'); assert.equal(cleanMessageId(null), ''); });

test('what a message holds is what it says', async () => {
  const day = (t: number | null) => t === null ? null : new Date(t).toISOString().slice(0, 16), told: Record<string, unknown> = {};
  for (const s of samples) {
    const given = { ...s, mailDate: came, zone, fromName: '' };
    told[s.what] = s.holds === 'booking' ? (await spotEmail({ html: s.html, attachments: s.files, sender: s.sender, zone })).map((b) => [b.kind, b.title, day(b.start), b.status]) : s.holds === 'parcel' ? parcelsOf(given).map((p) => [p.shop, p.carrier, p.stage, p.ref || p.order, p.window ? `${day(p.window.from)} to ${day(p.window.to)}` : day(p.due), p.note]) : billsOf(given).map((b) => [b.kind, b.sender, b.cat, b.amount, day(b.due), b.auto, b.was, b.per]);
  }
  assert.deepEqual(told, {
    'flights there and back': [['flight', 'Flight to Lisbon', '2026-12-18T07:40', 'confirmed'], ['flight', 'Flight to London', '2026-12-22T18:05', 'confirmed']],
    'a hotel, written into the page': [['hotel', 'The Bell & Crown', '2026-12-18T15:00', 'confirmed']],
    'a table that’s been called off': [['restaurant', 'Table at Lane’s', '2026-12-11T19:30', 'cancelled']],
    'a club, every other Thursday but one': [['booking', 'Book club, all welcome', '2026-12-03T19:00', 'confirmed']],
    'one of its evenings, moved': [['booking', 'Book club', '2026-12-18T19:30', 'confirmed']],
    'the whole of it, called off': [['booking', 'Book club', '2026-12-03T19:00', 'cancelled']],
    'out for delivery': [['Lane Books', 'Evri', 2, 'H01AA2B3C4D5', '2026-12-01T11:00 to 2026-12-01T13:00', '']],
    'left somewhere safe': [['Reed & Marsh', 'Royal Mail', 3, 'AB123456789GB', null, 'Left in your safe place']],
    'missed': [['', 'DPD', 1, '15501234567890', null, 'Missed delivery']],
    'an order just placed': [['Amazon', 'Amazon', 0, '204-5512093-7731526', '2026-12-04T00:00', '']],
    'to be paid': [['bill', 'Octopus Energy', 'Home', 8420, '2026-12-15T00:00', false, null, 'm']],
    'that pays itself': [['bill', 'EE', 'Phone and internet', 2300, '2026-12-12T00:00', true, null, 'm']],
    'a trial’s end': [['trial', 'Netflix', 'Subscriptions', 1099, '2026-12-09T00:00', false, null, 'm']],
    'a dearer year': [['renewal', 'Admiral', 'Car', 41250, '2026-12-20T00:00', false, 38800, 'y']],
    'an order, written into the page': [['Zara', 'DPD', 1, '15501234567890', '2026-12-03T09:00 to 2026-12-03T12:00', '']],
    'a bill, written into the page': [['bill', 'Octopus Energy', 'Home', 8420, '2026-12-15T00:00', false, null, null]],
  });
});
test('a way to follow a parcel is the courier’s own, and the last day to send something back is the shop’s', () => {
  assert.equal(trackOf('evri', 'H01AA2B3C4D5', '', 'evri.com'), 'https://www.evri.com/track/parcel/H01AA2B3C4D5'); assert.equal(trackOf('evri', 'not one', '', 'evri.com'), null);
  // (thirty days on, to the end of the day, and across the clocks going forward)
  const ordered = Date.parse('2026-03-10T12:00:00Z'); assert.equal(returnBy('Zara', ordered, zone), Date.parse('2026-04-09T23:00:00Z') - 1); assert.equal(returnBy('John Lewis', ordered, zone), Date.parse('2026-04-14T23:00:00Z') - 1); assert.equal(returnBy('Lane Books', ordered, zone), null); assert.equal(returnBy('Zara', null, zone), null);
});
test('what a bill usually is, what it was a year before, and what a month of them comes to', () => {
  const paid = (ago: number, pence: number, more: Partial<Paid> = {}): Paid => ({ at: came - ago * DAY, pence, kind: 'bill', per: 'm', ...more }), hist = [paid(365, 3800), paid(90, 4200), paid(60, 4350), paid(30, 4100), paid(20, 1, { kind: 'trial' })];
  assert.deepEqual(compare([...hist, paid(0, 8420)], came), { usual: 4150, was: 3800, last: [3800, 4200, 4350, 4100, 8420] }); assert.deepEqual(compare([paid(0, 8420)], came), { usual: null, was: null, last: [8420] });
  const rows = [...hist.map((h) => ({ ...h, sender_key: 'octopus.energy', cat: 'Home' })), { ...paid(40, 12000, { per: 'y' }), sender_key: 'admiral.com', cat: 'Car' }], m = moneyOf(rows, [{ amount: 500 }, { amount: 250 }], came, zone, came - 100 * DAY);
  assert.deepEqual([m.month, m.n, m.cats, m.paidSelf], [5100, 2, [{ name: 'Home', pence: 4100 }, { name: 'Car', pence: 1000 }], { n: 2, pence: 750 }]); assert.deepEqual([m.months.length, m.months[0]], [6, null], 'a month from before any were known isn’t nought');
});
