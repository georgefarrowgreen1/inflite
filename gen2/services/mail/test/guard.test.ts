import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alikeTo, asking, isCode, isNew, linksIn, near, siteOf, weigh } from '../src/guard.ts';
import { entries, plainName, whatIs, without } from '../src/files.ts';
import type { Letter } from '../src/read.ts';
import { eml, knowsMaya, world } from './fakes.ts';

const letter = (over: Partial<Letter> & { name?: string; address?: string }): Letter => ({ from: { name: over.name ?? '', address: over.address ?? 'someone@place.example' }, to: [], cc: [], replyTo: null, subject: '', messageId: 'x@x', ownId: true, reply: null, refs: [], at: 0, text: '', html: '', preview: '', files: [], bulk: false, auto: false, fromName: '', proof: { from: 'proved', junk: false }, ...over });
const said = (over: Parameters<typeof letter>[0], files: Parameters<typeof weigh>[1] = [], theirs: string[] = [], spam = 0) => weigh(letter(over), files, { theirs, spam });

test('a name that’s been borrowed is said, with where its links go; so plainly a scam is kept out', () => {
  const l = { name: 'Royal Mail', address: 'hello@quick-post.example', subject: 'Your parcel is being held', text: 'Pay the £1.45 fee today or it will be returned.', html: '<p>Pay the £1.45 fee today or it will be returned.</p><a href="https://quick-post.example/t?x=1&amp;y=2">Track <b>my</b> parcel</a>' }, r = said(l);
  assert.deepEqual(r.wary, { is: 'borrowed', who: 'Royal Mail', links: [{ says: 'Track my parcel', to: 'quick-post.example' }] }); assert.ok(r.score >= 5 && r.score < 8, String(r.score));
  assert.ok(said({ ...l, html: '<a href="https://203.0.113.9/x">royalmail.com</a>', text: `${l.text} Verify your account.` }).score >= 8);
  for (const name of ['HMRC', 'HMRC Refunds', 'Apple Support', 'PayPal', 'Ρаypal']) assert.equal(said({ ...l, name }).wary?.is, 'borrowed', name);
});
test('the real ones, and people whose names only begin the same way, are left alone', () => {
  for (const [name, address] of [['Royal Mail', 'no-reply@royalmail.com'], ['HMRC', 'no.reply@advice.hmrc.gov.uk'], ['PayPal', 'service@paypal.co.uk'], ['Apple Tree Nursery', 'jo@appletree.example'], ['Halifax Harriers', 'sec@harriers.example'], ['Maya Marsh', 'maya@marsh.example']] as const) assert.equal(said({ name, address, subject: 'Verify your account', text: 'Please confirm your account. The delivery fee is £2.' }).wary, null, name);
  // (a letter that asks for a lot, and has nothing else wrong with it, is only a letter)
  assert.equal(said({ name: 'Northside Roofing', address: 'jo@northside.example', text: 'The balance is outstanding, please pay £200 today or we will be in touch.' }).wary, null);
  assert.equal(said({ name: 'A shop', bulk: true, html: '<a href="https://click.mailer.example/1">www.shop.example</a> Confirm your account', text: 'Confirm your account' }).wary, null, 'every newsletter’s links go by somewhere else');
});
test('an address made to look like another is, whatever letters it’s in', () => {
  assert.equal(alikeTo('paypa1.com', []), 'paypal.com'); assert.equal(alikeTo('mail.paypa1.com', []), 'paypal.com'); assert.equal(alikeTo('marshsupp1ies.example', ['marshsupplies.example']), 'marshsupplies.example'); assert.equal(alikeTo('marshsuplies.example', ['marshsupplies.example']), 'marshsupplies.example');
  for (const h of ['paypal.com', 'e.paypal.com', 'finance.com', 'marsh.example', 'marshsupplies.example']) assert.equal(alikeTo(h, ['marshsupplies.example']), null, h);
  assert.ok(near('santander', 'santandr') && near('abcd', 'abdc') && !near('abcd', 'abxy') && !near('abcd', 'abcdef')); assert.equal(siteOf('a.b.co.uk'), 'b.co.uk'); assert.equal(siteOf('a.b.example'), 'b.example');
  assert.equal(said({ name: 'Accounts', address: 'jo@marshsupp1ies.example', text: 'We have new bank details. Please pay £900 today.' }, [], ['marshsupplies.example']).wary?.is, 'alike');
});
test('one that couldn’t be proved, asks for money, or brings a program', () => {
  assert.deepEqual(said({ text: 'Pay the £3 fee today or it closes', proof: { from: 'false', junk: false } }).wary?.is, 'unproved'); assert.equal(said({ text: 'Lunch?', proof: { from: 'false', junk: false } }).wary, null, 'that’s said another way');
  assert.equal(said({ text: 'Your invoice is overdue: the unpaid fee is attached.' }, ['unlike']).wary?.is, 'file'); assert.equal(said({ text: 'Verify your account. Your mailbox is full. Act now.' }, ['page']).wary?.is, 'pressing'); assert.equal(said({ text: 'Here you are' }, ['macro']).wary, null);
  assert.ok(asking('buy gift cards and send me the codes') >= 3); assert.equal(asking('shall we have lunch on friday?'), 0);
});
test('reading its links takes no longer for one made to be slow', () => {
  const t = performance.now(); linksIn('<a href="'.repeat(60_000), ''); linksIn('<a href=x>'.repeat(50_000), ''); said({ html: '<a '.repeat(200_000), text: 'a@'.repeat(200_000), name: 'x.'.repeat(5000) }); assert.ok(performance.now() - t < 1500);
  assert.deepEqual(linksIn('', 'Go to https://a.example/x now').map((l) => l.to), ['a.example']);
});
test('codes, receipts and notices don’t wait with whoever’s new', () => {
  const o = { known: false, now: 0, news: false, found: false, seen: false }, is = (over: Parameters<typeof letter>[0], more = {}) => isNew(letter(over), { ...o, ...more });
  assert.ok(is({ name: 'Priya Shah', address: 'priya@lane.example', text: 'Would you lead it?' })); for (const a of ['no-reply', 'bookings', 'orders+12', 'support']) assert.ok(!is({ address: `${a}@lane.example` }), a);
  assert.ok(!is({ text: 'Your code is 482913' })); assert.ok(isCode(letter({ subject: '4821 is your sign-in code' }))); assert.ok(!isCode(letter({ text: 'We met in 2019' }))); for (const more of [{ known: true }, { news: true }, { found: true }, { seen: true }]) assert.ok(!is({}, more)); assert.ok(!is({ auto: true }) && !is({ proof: { from: 'false', junk: false } }));
});

/* ---- files ---- */
const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0)), TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crc = (b: Uint8Array) => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8); return ~c >>> 0; };
function zip(files: Record<string, string>, flags = 0): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [], list: Uint8Array[] = []; let at = 0;
  for (const [name, text] of Object.entries(files)) { const n = bytes(name), d = bytes(text), h = new Uint8Array(30), v = new DataView(h.buffer); v.setUint32(0, 0x04034b50, true); v.setUint16(6, flags, true); v.setUint32(14, crc(d), true); v.setUint32(18, d.length, true); v.setUint32(22, d.length, true); v.setUint16(26, n.length, true); const l = new Uint8Array(46), c = new DataView(l.buffer); c.setUint32(0, 0x02014b50, true); l.set(h.subarray(4, 30), 6); c.setUint32(42, at, true); list.push(l, n); parts.push(h, n, d); at += 30 + n.length + d.length; }
  const size = list.reduce((s, x) => s + x.length, 0), e = new Uint8Array(22), v = new DataView(e.buffer), n = Object.keys(files).length; v.setUint32(0, 0x06054b50, true); v.setUint16(8, n, true); v.setUint16(10, n, true); v.setUint32(12, size, true); v.setUint32(16, at, true); const all = [...parts, ...list, e], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; } return out;
}
test('a file is what’s inside it, not what it’s called', () => {
  const exe = bytes(`MZ${'\0'.repeat(100)}`), pdf = bytes('%PDF-1.7 hello');
  assert.equal(whatIs('Invoice.pdf', exe), 'unlike'); assert.equal(whatIs('setup.exe', exe), 'program'); assert.equal(whatIs('setup', exe), 'program'); assert.equal(whatIs('photo.jpg.exe ', pdf), 'program'); assert.equal(whatIs('note.lnk', bytes('x')), 'program'); assert.equal(whatIs('Invoice.pdf', bytes('<html><body>Sign in')), 'unlike'); assert.equal(whatIs('Statement.html', bytes('<!doctype html>')), 'page');
  for (const [n, b] of [['Route sheet.pdf', pdf], ['photo.jpg', bytes('\xff\xd8\xff')], ['notes.txt', bytes('#! not really')], ['from example.com', bytes('Hello')], ['a.csv', bytes('a,b')], ['Costs.xlsx', zip({ '[Content_Types].xml': 'x', 'xl/workbook.xml': 'x' })], ['x.zip', zip({ 'a.txt': 'hi' })]] as const) assert.equal(whatIs(n, b), '', n);
  assert.equal(whatIs('Costs.xlsm', zip({ 'xl/vbaProject.bin': 'x' })), 'macro'); assert.equal(whatIs('Tickets.zip', zip({ 'a.pdf': 'x' }, 1)), 'locked'); assert.equal(whatIs('Papers.zip', zip({ 'a.pdf.exe': 'x' })), 'program'); assert.equal(whatIs('Costs.xlsx', bytes('Hello')), 'unlike');
  const ole = (s: string) => bytes(`\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1${'\0'.repeat(50)}${[...s].join('\0')}`); assert.equal(whatIs('a.xlsx', ole('EncryptedPackage')), 'locked'); assert.equal(whatIs('a.xls', ole('_VBA_PROJECT')), 'program'); assert.equal(whatIs('a.doc', ole('WordDocument')), '');
  for (const b of [new Uint8Array(0), bytes('PK\x03\x04'), bytes('PK\x05\x06')]) assert.doesNotThrow(() => whatIs('a.zip', b));
});
test('a spreadsheet’s program is left out, and the rest is as it was', async () => {
  const was = zip({ '[Content_Types].xml': '<Types><Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/></Types>', 'xl/workbook.xml': '<workbook/>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="1" Target="sheet1.xml"/><Relationship Id="2" Target="vbaProject.bin"/></Relationships>', 'xl/vbaProject.bin': 'EVIL' }), now = await without(was), s = new TextDecoder('latin1').decode(now);
  assert.deepEqual(entries(now)!.map((e) => e.name), ['[Content_Types].xml', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels']); assert.doesNotMatch(s, /EVIL|vbaProject|macroEnabled/); assert.match(s, /spreadsheetml\.sheet\.main\+xml/); assert.match(s, /sheet1\.xml/); assert.match(s, /<workbook\/>/); assert.equal(whatIs('Costs.xlsx', now), ''); assert.equal(plainName('Costs.XLSM'), 'Costs.XLSx');
  for (const e of entries(now)!) { const v = new DataView(now.buffer), from = e.at + 30 + v.getUint16(e.at + 26, true), d = now.subarray(from, from + e.size); assert.equal(crc(d), e.crc, e.name); } await assert.rejects(without(bytes('nothing')));
});

/* ---- as it comes ---- */
const SCAM = { From: 'Royal Mail <hello@quick-post.example>', Subject: 'Your parcel is being held', body: 'Pay the £1.45 fee today or it will be returned: https://quick-post.example/t' };
async function started() { const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await knowsMaya(w); const come = (o: Parameters<typeof eml>[0]) => w.deliver(eml(o), 'ada@inflite.ai'), list = (more = {}) => w.t.ok(w.ada, 'mail.list', { query: { apart: '1', ...more } }), told = () => w.jobs.splice(0).flatMap((j) => 'tell' in j ? j.tell ?? [] : []).length; return { w, come, list, told }; }
test('whoever’s new goes with the others who are, quietly, until they’re answered or let in', async () => {
  const { w, come, list, told } = await started(); await come({ Subject: 'Papers' }); assert.equal(told(), 1); await come({ From: 'Priya Shah <priya@else.example>', Subject: 'The spring ride' }); assert.equal(told(), 0, 'nobody’s phone goes for it');
  let l = await list(); assert.deepEqual([l.threads.map((t) => t.subject), l.strangers!.map((t) => [t.subject, t.stranger])], [['Papers'], [['The spring ride', true]]]); assert.equal((await w.t.ok(w.ada, 'mail.list', { query: {} })).threads.length, 2, 'whoever asks as before has both'); assert.equal((await list({ show: 'unread' })).strangers!.length, 1);
  const { thread, messages } = await w.t.ok(w.ada, 'mail.thread', { params: { id: l.strangers![0]!.id }, query: {} }); assert.ok(thread.stranger && messages[0]!.stranger);
  await w.t.ok(w.ada, 'mail.sender', { body: { address: 'priya@else.example', known: true } }); assert.equal((await list()).strangers!.length, 0); await w.t.ok(w.ada, 'mail.sender', { body: { address: 'priya@else.example', known: false } }); assert.equal((await list()).strangers!.length, 1, 'taken back, they’re as they were'); await w.t.ok(w.ada, 'mail.sender', { body: { address: 'priya@else.example', known: true } }); l = await list(); assert.deepEqual([l.threads.length, l.strangers!.length], [2, 0]); await come({ From: 'Priya Shah <priya@else.example>', Subject: 'Another' }); assert.equal(told(), 1); assert.equal((await list()).strangers!.length, 0);
});
test('a scam says what it isn’t, isn’t told of, and takes nothing into the day; saying it’s fine is remembered', async () => {
  const { w, come, list, told } = await started(); await come(SCAM); assert.equal(told(), 0); let l = await list(); const t = [...l.threads, ...l.strangers!][0]!; assert.equal(t.wary, true); let m = (await w.t.ok(w.ada, 'mail.thread', { params: { id: t.id }, query: {} })).messages[0]!; assert.equal(m.wary?.is, 'borrowed'); assert.equal(m.wary?.who, 'Royal Mail');
  await w.t.ok(w.ada, 'mail.sender', { body: { address: 'hello@quick-post.example', known: true } }); m = (await w.t.ok(w.ada, 'mail.thread', { params: { id: t.id }, query: {} })).messages[0]!; assert.equal(m.wary, undefined); await come({ ...SCAM, Subject: 'Again' }); assert.equal((await list()).threads.find((x) => x.subject === 'Again')?.wary, undefined);
});
test('one that’s plainly a scam goes to Spam by itself, is counted, and comes back out known', async () => {
  const { w, come, list } = await started(); await come({ ...SCAM, From: 'PayPal <security@paypa1.example>', body: 'Verify your account within 24 hours: https://203.0.113.9/in' }); const l = await list(); assert.deepEqual([l.threads.length, l.strangers!.length, l.out], [0, 0, 1]);
  const s = (await w.t.ok(w.ada, 'mail.list', { query: { box: 'spam' } })).threads[0]!; assert.equal(s.wary, true); await w.t.ok(w.ada, 'mail.change', { params: { id: s.id }, body: { box: 'inbox' } }); const now = await list(); assert.deepEqual([now.threads.length, now.threads[0]!.wary, now.out], [1, undefined, undefined]);
});
test('somebody new with the name of somebody they know', async () => {
  const { w, come, list } = await started(); await w.env.DB.prepare("UPDATE senders SET name = 'Maya Lane', used = 1").run(); await come({ From: 'Maya Lane <maya.lane@else.example>', Subject: 'New number' }); const t = (await list()).strangers![0]!; assert.equal(t.wary, undefined); assert.deepEqual((await w.t.ok(w.ada, 'mail.thread', { params: { id: t.id }, query: {} })).messages[0]!.wary, { is: 'namesake', who: 'Maya Lane' });
});
