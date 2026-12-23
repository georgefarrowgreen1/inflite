import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eml, proved, world, type World } from './fakes.ts';
import { DAY, MIN } from '../src/env.ts';
import { indexed, waiting } from '../src/receive.ts';

const start = async (w = world()) => { await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom.reed' } }); return w; };
const inbox = (w: World, a = w.ada, query: object = {}) => w.t.ok(a, 'mail.list', { query });
const first = async (w: World, a = w.ada, query: object = {}) => { const l = await inbox(w, a, query); assert.ok(l.threads[0], 'nothing came'); return (await w.t.ok(a, 'mail.thread', { params: { id: l.threads[0].id } })); };

test('mail to an address reaches whoever has it, and nobody else', async () => {
  const w = await start(); assert.equal(await w.deliver(eml({ Subject: 'Lunch on Friday?' }), 'ada@inflite.ai', 'maya@lane.example'), null);
  const l = await inbox(w); assert.equal(l.threads.length, 1); assert.equal(l.unread, 1); assert.deepEqual([l.threads[0]!.from, l.threads[0]!.subject, l.threads[0]!.unread, l.threads[0]!.preview], ['Maya Lane', 'Lunch on Friday?', true, 'Hello there.']);
  assert.equal((await inbox(w, w.tom)).threads.length, 0);
  const id = l.threads[0]!.id; for (const [n, a] of [['mail.thread', {}], ['mail.change', { body: { unread: false } }]] as const) { const r = await w.t.call(w.tom, n, { params: { id }, ...a }); assert.ok(!r.ok && r.error.code === 'not_found', n); }
  const j = w.jobs[0]!; assert.ok(j.do === 'found'); assert.deepEqual(j.tell, [{ account: 'acc_ada', title: 'Maya Lane', body: 'Lunch on Friday?', url: `/people/mail/${id}`, tag: id, kind: 'mail' }]); assert.deepEqual(j.received, [id]);
});
test('an address is the same with dots, dashes, capitals or something after a plus, and one that isn’t anyone’s is turned away', async () => {
  const w = await start(); for (const to of ['tomreed@inflite.ai', 'Tom.Reed@InFlite.AI', 'tom-reed+shop@inflite.ai']) assert.equal(await w.deliver(eml({ To: to }), to), null);
  assert.equal((await inbox(w, w.tom)).threads.length, 3);
  for (const to of ['nobody@inflite.ai', 'ada@elsewhere.example', 'ada', '+x@inflite.ai']) assert.equal(await w.deliver(eml(), to), 'This address doesn’t exist.');
  const near = await w.t.call({ ...w.ada, account: 'acc_other' }, 'mail.claim', { body: { name: 'tom-reed' } }); assert.ok(!near.ok && near.error.code === 'cannot');
  for (const name of ['admin', 'status', 'post-master', 'support1', 'inflite.team']) { const r = await w.t.call({ ...w.ada, account: 'acc_other' }, 'mail.claim', { body: { name } }); assert.ok(!r.ok, name); }
});
test('a forged copy that came first doesn’t stand for the real one, and more of either are kept once', async () => {
  const w = await start(), MAYA = 'maya@lane.example', put = (auth: string) => w.deliver(eml({ 'Message-ID': '<offer@lane.example>', From: `Maya Lane <${MAYA}>`, Subject: 'The offer', 'Authentication-Results': auth }), 'ada@inflite.ai', MAYA), no = 'mx.cloudflare.net; dkim=fail header.d=lane.example; dmarc=fail header.from=lane.example policy.dmarc=reject; spf=fail', kept = async () => (await w.env.DB.prepare("SELECT t.box, m.doubt, m.proved FROM messages m JOIN threads t ON t.account = m.account AND t.id = m.thread ORDER BY m.doubt DESC").all<{ box: string; doubt: number; proved: number }>()).results;
  await put(no); const [f] = await kept(); assert.equal(f!.doubt, 1); assert.equal((await inbox(w)).threads.length, 0); await put(proved('lane.example')); const all = [{ box: 'spam', doubt: 1, proved: 0 }, { box: 'inbox', doubt: 0, proved: 1 }]; assert.deepEqual(await kept(), all); assert.deepEqual((await inbox(w)).threads.map((t) => t.subject), ['The offer']);
  for (const a of [proved('lane.example'), no]) { await put(a); assert.deepEqual(await kept(), all, a); }
});
test('a forged copy that came first doesn’t stand for the real one, and more of either are kept once', async () => {
  const w = await start(), MAYA = 'maya@lane.example', put = (auth: string) => w.deliver(eml({ 'Message-ID': '<offer@lane.example>', From: `Maya Lane <${MAYA}>`, Subject: 'The offer', 'Authentication-Results': auth }), 'ada@inflite.ai', MAYA), no = 'mx.cloudflare.net; dkim=fail header.d=lane.example; dmarc=fail header.from=lane.example policy.dmarc=reject; spf=fail', kept = async () => (await w.env.DB.prepare('SELECT t.box, m.doubt FROM messages m JOIN threads t ON t.account = m.account AND t.id = m.thread ORDER BY m.doubt DESC').all<{ box: string; doubt: number }>()).results;
  await put(no); const [f] = await kept(); assert.equal(f!.doubt, 1); assert.equal((await inbox(w)).threads.length, 0); await put(proved('lane.example')); const all = [{ box: 'spam', doubt: 1 }, { box: 'inbox', doubt: 0 }]; assert.deepEqual(await kept(), all); assert.deepEqual((await inbox(w)).threads.map((t) => t.subject), ['The offer']);
  for (const a of [proved('lane.example'), no]) { await put(a); assert.deepEqual(await kept(), all, a); }
});
test('the same message twice is kept once, and one that only borrows its id is kept as its own', async () => {
  const w = await start(), one = eml({ 'Message-ID': '<same@lane.example>', Subject: 'Once' }); await w.deliver(one, 'ada@inflite.ai'); await w.deliver(one, 'ada@inflite.ai'); assert.equal((await inbox(w)).threads.length, 1);
  await Promise.all([1, 2, 3].map(() => w.deliver(eml({ 'Message-ID': '<race@lane.example>', Subject: 'At once' }), 'ada@inflite.ai'))); assert.equal((await inbox(w)).threads.length, 2);
  await w.deliver(eml({ 'Message-ID': '<same@lane.example>', From: 'mallory@bad.example', Subject: 'Once' }), 'ada@inflite.ai'); assert.equal((await inbox(w)).threads.length, 3);
  assert.equal([...w.bucket.all.keys()].filter((k) => k.includes('/raw/')).length, 3, 'copies let go');
});
test('an answer joins its conversation; a stranger who knows its id doesn’t', async () => {
  const w = await start(); await w.deliver(eml({ 'Message-ID': '<a@lane.example>', Subject: 'Weekend' }), 'ada@inflite.ai'); const { thread } = await first(w);
  await w.deliver(eml({ 'In-Reply-To': '<a@lane.example>', References: '<a@lane.example>', Subject: 'Re: Weekend', body: 'And bring boots.' }), 'ada@inflite.ai');
  const t = await first(w); assert.equal(t.thread.id, thread.id); assert.equal(t.thread.count, 2); assert.deepEqual(t.messages.map((m) => m.text.trim()), ['Hello there.', 'And bring boots.'], 'oldest first');
  await w.deliver(eml({ From: 'mallory@bad.example', 'In-Reply-To': '<a@lane.example>', Subject: 'Your account' }), 'ada@inflite.ai'); assert.equal((await inbox(w)).threads.length, 2);
});
test('something new brings a conversation back from Archive and from Later, but not from the bin', async () => {
  const w = await start(), send = (n: number) => w.deliver(eml({ 'Message-ID': `<w${n}@lane.example>`, ...(n ? { References: '<w0@lane.example>' } : {}), Subject: 'Weekend' }), 'ada@inflite.ai'); await send(0); const { thread: { id } } = await first(w), set = (body: object) => w.t.ok(w.ada, 'mail.change', { params: { id }, body });
  assert.deepEqual((await set({ box: 'archive' })).before, { unread: true, box: 'inbox', later: null, flag: false, chase: null }); assert.equal((await inbox(w)).threads.length, 0); await send(1); assert.equal((await inbox(w)).threads[0]!.id, id);
  await set({ later: new Date(Date.now() + DAY).toISOString() }); assert.equal((await inbox(w)).threads.length, 0); assert.equal((await inbox(w, w.ada, { box: 'later' })).threads.length, 1); await send(2); assert.equal((await inbox(w)).threads[0]!.id, id);
  await set({ box: 'bin' }); await send(3); const l = await inbox(w); assert.equal(l.threads.length, 1); assert.notEqual(l.threads[0]!.id, id); assert.equal((await inbox(w, w.ada, { box: 'bin' })).threads[0]!.id, id);
});

/* ---- who it's really from ---- */
test('a message that isn’t from where it says is marked, or goes to Spam when that address asks for it', async () => {
  const w = await start(), fail = (p: string) => `mx.cloudflare.net; dkim=none; dmarc=fail header.from=bank.example policy.dmarc=${p}; spf=softfail`;
  await w.deliver(eml({ 'Authentication-Results': fail('none'), From: 'Your Bank <help@bank.example>', Subject: 'Quick question' }), 'ada@inflite.ai'); assert.deepEqual((await inbox(w)).threads[0]!.labels, ['Unverified']); assert.equal((await first(w)).messages[0]!.unproved, true);
  await w.deliver(eml({ 'Authentication-Results': fail('reject'), From: 'Your Bank <help@bank.example>', Subject: 'Account locked' }), 'ada@inflite.ai'); assert.equal((await inbox(w)).threads.length, 1);
  assert.equal((await inbox(w, w.ada, { box: 'spam' })).threads[0]!.subject, 'Account locked'); assert.equal(w.jobs.filter((j) => j.do === 'found' && j.tell).length, 1, 'no notice for spam');
});
test('a name made to look like another address isn’t shown', async () => {
  const w = await start(); await w.deliver(eml({ From: '"help@bank.example" <x9@bad.example>' }), 'ada@inflite.ai'); assert.equal((await inbox(w)).threads[0]!.from, 'x9@bad.example');
  await w.deliver(eml({ From: '=?UTF-8?B?TWF5YQ0KQmNjOiB4QGJhZC5leGFtcGxl?= <x9@bad.example>', Subject: '=?UTF-8?Q?Hi=0D=0ABcc:_y=40bad.example?=' }), 'ada@inflite.ai'); const m = (await inbox(w)).threads.find((t) => t.subject.startsWith('Hi'))!; assert.ok(!/[\r\n]/.test(m.from + m.subject));
});
test('putting someone in Spam keeps them there, until they’re taken out', async () => {
  const w = await start(), from = (Subject: string) => w.deliver(eml({ From: 'Deals <deals@loud.example>', Subject }), 'ada@inflite.ai'); await from('One'); const { id } = (await inbox(w)).threads[0]!;
  await w.t.ok(w.ada, 'mail.change', { params: { id }, body: { box: 'spam' } }); await from('Two'); assert.equal((await inbox(w)).threads.length, 0); assert.equal((await inbox(w, w.ada, { box: 'spam' })).threads.length, 2);
  await w.t.ok(w.ada, 'mail.change', { params: { id }, body: { box: 'inbox' } }); await from('Three'); assert.deepEqual((await inbox(w)).threads.map((t) => t.subject).sort(), ['One', 'Three']);
});

/* ---- when something's wrong ---- */
test('a word is found by itself wherever a page breaks its lines, and so is one with an accent in it', async () => {
  const w = await start(), found = async (q: string) => (await inbox(w, w.ada, { q })).threads.map((t) => t.subject), page = (Subject: string, body: string) => w.deliver(eml({ Subject, 'Content-Type': 'text/html; charset=utf-8', body }), 'ada@inflite.ai');
  const BLOCKS = ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'ul', 'ol', 'dl', 'section', 'article', 'header', 'footer', 'main', 'nav', 'aside', 'center', 'pre', 'address', 'figure', 'figcaption', 'fieldset', 'form'], missing: string[] = [];
  for (const [i, b] of BLOCKS.entries()) await page(b, `Before${i}x<${b}>Inside${i}x</${b}>After${i}x`); for (const [i, b] of BLOCKS.entries()) for (const x of ['before', 'inside', 'after']) if (!(await found(`${x}${i}x`)).includes(b)) missing.push(`${x} ${b}`);
  for (const [name, body, words] of [['table', 'Yours<table><tr><td>Hosepipe<td>Garden</table>Thanks', ['yours', 'hosepipe', 'garden', 'thanks']], ['list', 'Bring<ul><li>Candles<li>Matches</ul>', ['bring', 'candles', 'matches']], ['terms', '<dl><dt>Seat<dd>Window</dl>', ['seat', 'window']], ['rule', 'Regards<hr>Office', ['regards', 'office']], ['joined', 'Hose<b>pipe</b>', ['hosepipe']], ['accents', '<p>Votre r&eacute;servation au Caf&eacute; M&uuml;ller, &OElig;uvres</p>', ['réservation', 'reservation', 'café', 'müller']]] as const) { await page(name, body); for (const x of words) if (!(await found(x)).includes(name)) missing.push(`${x} in ${name}`); }
  assert.deepEqual(missing, []); const it = (await inbox(w, w.ada, { q: 'müller' })).threads[0]!; assert.equal(it.preview, 'Votre réservation au Café Müller, Œuvres'); await w.deliver(eml({ Subject: 'plain', body: 'Write caf&eacute; for it.' }), 'ada@inflite.ai'); assert.equal((await inbox(w, w.ada)).threads.find((t) => t.subject === 'plain')!.preview, 'Write caf&eacute; for it.', 'what’s typed as code stays as it was typed');
});
test('nothing that comes is lost: the database down has it sent again, and a run cut short is picked up', async () => {
  const w = await start(), db = w.env.DB; w.env.DB = { prepare() { throw new Error('down'); } } as unknown as D1Database; await assert.rejects(w.deliver(eml(), 'ada@inflite.ai')); w.env.DB = db;
  // (kept, then the database goes)
  let n = 0; w.env.DB = { prepare: (s: string) => { if (n++ > 1) throw new Error('down'); return db.prepare(s); }, batch: db.batch } as unknown as D1Database; assert.equal(await w.deliver(eml({ Subject: 'Kept' }), 'ada@inflite.ai'), null); w.env.DB = db;
  assert.equal((await inbox(w)).threads.length, 0); await waiting(w.env, Date.now()); assert.equal((await inbox(w)).threads.length, 0, 'the run may still be going'); await waiting(w.env, Date.now() + 6 * MIN); assert.equal((await inbox(w)).threads[0]!.subject, 'Kept');
  assert.equal([...w.bucket.all.keys()].filter((k) => k.startsWith('in/')).length, 0); await waiting(w.env, Date.now() + 60 * MIN); assert.equal((await inbox(w)).threads.length, 1);
});
test('one that stops the reader every time is shown as it came, to open elsewhere', async () => {
  const w = await start(), raw = eml({ Subject: 'Poison' }); await w.env.MAIL.put('in/msg_poison00000000000001.eml', raw, { customMetadata: { account: 'acc_ada', from: encodeURIComponent('maya@lane.example'), tries: '2' } }); await waiting(w.env, Date.now() + 6 * MIN);
  const t = await first(w); assert.match(t.thread.subject, /couldn’t read/); assert.equal(t.messages[0]!.files[0]!.name, 'message.eml'); const r = await w.t.raw(w.ada, 'mail.file', { params: { id: t.messages[0]!.files[0]!.id } }); assert.equal(await r.text(), raw); assert.match(r.headers.get('content-disposition')!, /^attachment/);
});
test('too big is turned away, saying why', async () => { const w = await start(); let no = ''; const { incoming } = await import('../src/receive.ts'); await incoming(w.env, { from: 'x@y.example', to: 'ada@inflite.ai', rawSize: 26 * 1024 * 1024, raw: new Blob(['x']).stream(), setReject: (r) => { no = r; } }, Date.now()); assert.match(no, /25 MB/); });
test('a date that can’t be right is when it came', async () => {
  const w = await start(); for (const d of ['Tue, 1 Jan 2097 00:00:00 +0000', 'Tue, 1 Jan 1980 00:00:00 +0000', 'whenever', null]) await w.deliver(eml({ Date: d }), 'ada@inflite.ai');
  for (const t of (await inbox(w)).threads) assert.ok(Math.abs(Date.parse(t.at) - Date.now()) < MIN, t.at);
});
test('nothing in the log says whose mail it was or what it said', async () => {
  const w = await start(), lines: string[] = [], was = console.error; console.error = (...a: unknown[]) => { lines.push(a.join(' ')); };
  try { w.mood.queue = false; await w.deliver(eml({ Subject: 'Secret plan' }), 'ada@inflite.ai', 'maya@lane.example'); w.bucket.broken = true; await w.deliver(eml({ Subject: 'Secret plan' }), 'ada@inflite.ai', 'maya@lane.example').catch(() => {}); } finally { console.error = was; }
  assert.ok(lines.length); assert.ok(!/ada|maya|secret|plan/i.test(lines.join('\n')), lines.join('\n'));
});
test('how a message says to stop is found as it comes, and not in Spam, where nothing’s offered', async () => {
  const w = await start(), h = { 'List-Unsubscribe': '<https://news.example/stop?u=1>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', From: 'News <news@news.example>' }, at = async (Subject: string) => (await w.env.DB.prepare('SELECT stop, proved FROM messages WHERE subject = ?1').bind(Subject).first<{ stop: string | null; proved: number }>())!;
  await w.deliver(eml({ ...h, Subject: 'Proved', 'Authentication-Results': proved('news.example') }), 'ada@inflite.ai'); await w.deliver(eml({ ...h, Subject: 'Not' }), 'ada@inflite.ai'); await w.deliver(eml({ Subject: 'None' }), 'ada@inflite.ai'); await w.env.DB.prepare("INSERT INTO unwanted VALUES ('acc_ada', 'news@news.example', 1)").run(); await w.deliver(eml({ ...h, Subject: 'Spam' }), 'ada@inflite.ai');
  const way = async (s: string) => { const m = await at(s); return [m.proved, m.stop && (JSON.parse(m.stop) as { way: string }).way]; }; assert.deepEqual([await way('Proved'), await way('Not'), await way('None'), await way('Spam')], [[1, 'press'], [0, 'page'], [0, ''], [0, null]]);
});
test('a great many read in the same moment never share a place among the words', () => {
  const m = { account: 'acc_ada', id: 'x', thread: 'x', people: [], files: [], subject: '', text: '' }, seen = new Set<unknown>(), db = { prepare: (s: string) => ({ bind: (...v: unknown[]) => { if (s.startsWith('UPDATE messages SET word')) seen.add(v[2]); return {}; } }) } as unknown as D1Database; for (let i = 0; i < 5000; i++) indexed(db, m); assert.equal(seen.size, 5000);
});
