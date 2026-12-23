// A list of mail, and what narrows it: People and Updates apart, unread, flagged or with files, one address of several,
// what someone types to find it, and a whole list marked as read.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, BodyOf } from '@inflite/contract';
import { DAY, HOUR, MIN, type Env } from '../src/env.ts'; import { splitOf } from '../src/read-all.ts'; import { dayOf, forOlder } from '../src/search.ts'; import { ownOf } from '../src/addresses.ts'; import { listed } from '../src/store.ts'; import { eml, world, type World } from './fakes.ts';

const start = async (o: Partial<Env> = {}) => { const w = world(o); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom.reed' } }); return w; };
const run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run(), rows = async (w: World, sql: string, ...v: unknown[]) => (await w.env.DB.prepare(sql).bind(...v).all<Record<string, unknown>>()).results;
const get = (w: World, Subject: string, o: Parameters<typeof eml>[0] = {}, to = 'ada@me.inflite.ai') => w.deliver(eml({ Subject, ...o }), to, 'x@lane.example');
const list = (w: World, query: object = {}, a: Actor = w.ada) => w.t.ok(a, 'mail.list', { query }), subjects = async (w: World, query: object = {}, a: Actor = w.ada) => (await list(w, query, a)).threads.map((t) => t.subject);
const code = async (p: Promise<{ ok: boolean; error?: { code: string; field?: string } }>) => { const r = await p; return r.ok ? 'ok' : r.error!.code; };
const idOf = async (w: World, subject: string) => (await rows(w, 'SELECT thread FROM messages WHERE subject = ?1', subject))[0]!.thread as string;
const change = async (w: World, subject: string, body: BodyOf<'mail.change'>) => w.t.ok(w.ada, 'mail.change', { params: { id: await idOf(w, subject) }, body });
const read = (w: World, body: object, a: Actor = w.ada) => w.t.ok(a, 'mail.read', { body: { until: new Date(Date.now() + MIN).toISOString(), ...body } });
/** What was decided about one as it came (./senders.ts and ./receive.ts do it). */
const put = (w: World, subject: string, set: string, ...v: unknown[]) => run(w, `UPDATE messages SET ${set} WHERE subject = ?1`, subject, ...v);
const at = (ago: number) => new Date(Date.now() - ago).toUTCString(), withFile = (name: string, mime: string, more = '', body = 'Here') => ({ 'Content-Type': 'multipart/mixed; boundary=m', body: `--m\nContent-Type: text/plain\n\n${body}\n--m\nContent-Type: ${mime}; name="${name}"\nContent-Disposition: attachment\n${more}\nx\n--m--` });

/* ---- People and Updates ---- */
test('People and Updates: as its newest message was put, and as it says of itself when nobody’s decided', async () => {
  const w = await start(), bulk = { 'List-Unsubscribe': '<https://zara.example/u>', From: 'Zara <news@zara.example>' };
  await get(w, 'From a person'); await get(w, 'A newsletter', bulk); await get(w, 'A receipt I want with people', bulk); await get(w, 'A person I want with updates'); await run(w, 'UPDATE messages SET news = NULL');
  assert.deepEqual([(await subjects(w, { sort: 'people' })).sort(), await subjects(w, { sort: 'updates' })], [['A person I want with updates', 'From a person'], ['A receipt I want with people', 'A newsletter']], 'before anything’s decided, it’s as it was');
  await put(w, 'A receipt I want with people', 'news = 0'); await put(w, 'A person I want with updates', 'news = 1');
  assert.deepEqual([(await subjects(w, { sort: 'people' })).sort(), (await subjects(w, { sort: 'updates' })).sort()], [['A receipt I want with people', 'From a person'], ['A newsletter', 'A person I want with updates']]); assert.equal((await subjects(w)).length, 4, 'left out, it’s everything');
  const by = new Map((await list(w)).threads.map((t) => [t.subject, t])); assert.deepEqual(['A receipt I want with people', 'A person I want with updates'].map((s) => [by.get(s)!.news, by.get(s)!.labels.includes('Updates')]), [[undefined, false], [true, true]]);
});
test('a conversation is where its newest message that came is, whatever you’ve written since', async () => {
  const w = await start(); await get(w, 'Your order', { 'Message-ID': '<o1@zara.example>', Date: at(HOUR) }); await put(w, 'Your order', 'news = 1'); assert.deepEqual(await subjects(w, { sort: 'updates' }), ['Your order']);
  await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Re: Your order', text: 'Thanks', reply: (await rows(w, 'SELECT id FROM messages'))[0]!.id as string } }); assert.deepEqual(await subjects(w, { sort: 'updates' }), ['Your order']);
  await get(w, 'Re: Your order', { 'In-Reply-To': '<o1@zara.example>' }); await run(w, "UPDATE messages SET news = 0 WHERE subject = 'Re: Your order' AND state = 'received'"); assert.deepEqual([await subjects(w, { sort: 'updates' }), await subjects(w, { sort: 'people' })], [[], ['Your order']]);
});
test('how much is unread in each, and who the newest updates are from', async () => {
  const w = await start(); assert.deepEqual((await list(w)).split, { people: 0, updates: 0, from: [] });
  for (const [i, n] of ['Zara', 'Trains', 'Zara', 'Power', 'Water'].entries()) { await get(w, `u${i}`, { From: `${n} <${n.toLowerCase()}${i}@shop.example>`, Date: at((9 - i) * MIN) }); await put(w, `u${i}`, 'news = 1'); } await get(w, 'p'); await get(w, 'read'); await change(w, 'read', { unread: false }); await change(w, 'u4', { box: 'archive' }); await get(w, 'off'); await change(w, 'off', { later: new Date(Date.now() + DAY).toISOString() });
  const l = await list(w, { sort: 'people' }); assert.deepEqual(l.split, { people: 1, updates: 4, from: ['Power', 'Zara', 'Trains'] }); assert.equal(l.unread, 5); assert.deepEqual((await list(w, { box: 'archive' })).split, undefined); assert.deepEqual((await splitOf(w.env, 'acc_tom')).from, []);
  await run(w, "UPDATE messages SET from_name = '' WHERE subject = 'u3'"); assert.equal((await list(w)).split!.from[0], 'power3@shop.example', 'with no name, it’s the address');
});

/* ---- unread, flagged, with files ---- */
test('unread, flagged and with files: in any box, with a search, and page after page', async () => {
  const w = await start(); await get(w, 'Plain'); await get(w, 'With a file', withFile('seat map.pdf', 'application/pdf')); await get(w, 'Read'); await change(w, 'Read', { unread: false }); await change(w, 'Read', { flag: true });
  assert.deepEqual([(await subjects(w, { show: 'unread' })).sort(), await subjects(w, { show: 'flagged' }), await subjects(w, { show: 'files' })], [['Plain', 'With a file'], ['Read'], ['With a file']]); assert.deepEqual(await subjects(w, { show: 'unread', q: 'file' }), ['With a file']); assert.deepEqual(await subjects(w, { show: 'flagged', q: 'file' }), []);
  await change(w, 'Read', { box: 'archive' }); assert.deepEqual([await subjects(w, { show: 'flagged' }), await subjects(w, { show: 'flagged', box: 'archive' })], [[], ['Read']], 'a flag stays through archiving'); assert.equal((await list(w, { box: 'archive' })).threads[0]!.flag, true);
  for (let i = 0; i < 7; i++) await get(w, `N${i}`, { Date: at(DAY + i * MIN) }); await change(w, 'N3', { unread: false }); const seen: string[] = []; let cursor: string | null = null;
  do { const l: Awaited<ReturnType<typeof list>> = await list(w, { show: 'unread', sort: 'people', limit: 2, ...(cursor ? { cursor } : {}) }); seen.push(...l.threads.map((t) => t.subject)); cursor = l.next; } while (cursor); assert.deepEqual(seen.slice(2), ['N0', 'N1', 'N2', 'N4', 'N5', 'N6']); assert.equal(seen.length, 8);
});
test('drafts: with files, by words and by whom they’re to; none is unread, flagged or an update', async () => {
  const w = await start(), { id: file } = await (await w.t.raw(w.ada, 'mail.attach', { query: { name: 'plan.pdf', mime: 'application/pdf' }, raw: new Uint8Array([1, 2]) })).json() as { id: string }, keep = (id: string, body: object) => w.t.ok(w.ada, 'mail.draft', { params: { id }, body });
  await keep('msg_draft0001', { subject: 'With the plan', to: ['priya@shah.example'], files: [file] }); await keep('msg_draft0002', { subject: 'Boiler', to: ['maya@lane.example'], cc: ['priya@shah.example'], text: 'from the plumber' }); const drafts = async (o: object) => (await subjects(w, { box: 'drafts', ...o })).sort();
  assert.deepEqual([await drafts({ show: 'files' }), await drafts({ show: 'unread' }), await drafts({ show: 'flagged' }), await drafts({ sort: 'updates' }), (await drafts({ sort: 'people' })).length], [['With the plan'], [], [], [], 2]);
  for (const [q, want] of [['boiler', ['Boiler']], ['to:priya', ['Boiler', 'With the plan']], ['to:priya boiler', ['Boiler']], ['file:plan', ['With the plan']], ['has:pdf', ['With the plan']], ['after:yesterday', ['Boiler', 'With the plan']], ['before:yesterday', []], ['is:unread', []], ['is:flagged', []], ['in:bin', []], ['from:', []]] as const) assert.deepEqual(await drafts({ q }), want, q);
});

/* ---- what's typed ---- */
/** When one came. (Mail straight to InFlite that says it's from long ago is dated as it came, so an old one is made old here) */
const old = async (w: World, subject: string, when: string) => { const id = await idOf(w, subject); await run(w, 'UPDATE messages SET at = ?2 WHERE thread = ?1', id, Date.parse(when)); await run(w, 'UPDATE threads SET at = ?2 WHERE id = ?1', id, Date.parse(when)); };
/** Mail to look for. Maya writes about a boiler twice; Zoë sends pictures; Zara sells. */
async function full() {
  const w = await start();
  await get(w, 'Boiler quote', { From: 'Priya Shah <priya@shah.example>', ...withFile('Résumé of work.pdf', 'application/pdf', '', 'The boiler is ready.') });
  await get(w, 'Boiler again', { From: 'Maya Lane <maya@lane.example>', To: 'Ada <ada@me.inflite.ai>, Priya Shah <priya@shah.example>', Cc: 'Tom Reed <tom@reed.example>', body: 'Did Priya say when?' });
  await get(w, 'Beach', { From: 'Zoë Hill <zoe@hill.example>', ...withFile('IMG_2034.jpg', 'image/jpeg') });
  await get(w, 'Sale', { From: 'Zara <news@zara.example>', 'List-Id': '<sale.zara.example>', 'Content-Type': 'multipart/related; boundary=r', body: '--r\nContent-Type: text/html\n\n<p>Half price</p><img src="cid:logo">\n--r\nContent-Type: image/png; name=logo.png\nContent-ID: <logo>\n\nx\n--r--' });
  await w.t.ok(w.ada, 'mail.send', { body: { to: ['priya@shah.example'], bcc: ['maya@lane.example'], subject: 'Yes please', text: 'Go ahead with the boiler' } });
  for (const [s, d] of [['Boiler quote', '2025-05-31'], ['Boiler again', '2025-06-01'], ['Beach', '2025-07-10'], ['Sale', '2025-08-02']] as const) await old(w, s, `${d}T12:00:00Z`);
  for (const s of ['Boiler again', 'Beach', 'Sale']) await change(w, s, { unread: false }); await change(w, 'Beach', { flag: true }); await change(w, 'Sale', { box: 'archive' }); return w;
}
test('each word that says where to look, alone and with others', async () => {
  const w = await full(), found = async (q: string) => (await subjects(w, { q })).sort();
  for (const [q, want] of [
    ['from:priya', ['Boiler quote']], ['from:shah@', ['Boiler quote']], ['from:"Priya Shah"', ['Boiler quote']], ['FROM:PRIYA@shah.example', ['Boiler quote']], ['from:zoe', ['Beach']], ['from:Zoë', ['Beach']], ['from:hill', ['Beach']], ['from:riya', []], ['from:ada', ['Yes please']], ['from:logo', []],
    ['to:priya', ['Boiler again', 'Yes please']], ['to:tom', ['Boiler again']], ['to:maya', ['Yes please']], ['to:"priya shah"', ['Boiler again', 'Yes please']], ['to:zoe', []],
    ['file:resume', ['Boiler quote']], ['file:img', ['Beach']], ['file:2034', ['Beach']], ['file:"seat map"', []], ['file:logo', []], ['file:beach', []],
    ['has:file', ['Beach', 'Boiler quote']], ['has:attachment', ['Beach', 'Boiler quote']], ['has:pdf', ['Boiler quote']], ['has:image', ['Beach']], ['has:photos', ['Beach']], ['has:video', []],
    ['is:unread', ['Boiler quote']], ['is:flagged', ['Beach']], ['is:starred', ['Beach']], ['is:done', ['Sale']],
    ['before:2025-06-01', ['Boiler quote']], ['after:2025-08-01 from:zara', ['Sale']], ['after:2025-06-01 before:2025-07-11', ['Beach', 'Boiler again']], ['before:1 June 2025', ['Boiler quote']], ['before:"1 June 2025" boiler', ['Boiler quote']], ['before:June 2025 boiler', ['Boiler quote']], ['after:1 Aug 2025 zara', ['Sale']],
    ['from:priya boiler', ['Boiler quote']], ['boiler from:maya', ['Boiler again']], ['from:maya ready', []], ['from:priya is:unread has:pdf before:2026-01-01 boiler', ['Boiler quote']], ['from:priya from:maya', []], ['from:maya to:tom', ['Boiler again']], ['from:zoe has:pdf', []],
  ] as const) assert.deepEqual(await found(q), want, q);
});
test('one that isn’t known is only a word, and one still being typed asks nothing yet', async () => {
  const w = await full(); await get(w, 'Note', { body: 'subject:cake, has:cheese and 10:30 at the pub, before:lunch' }); const found = (q: string) => subjects(w, { q });
  assert.deepEqual(await found('subject:cake'), ['Note']); assert.deepEqual(await found('has:cheese'), ['Note']); assert.deepEqual(await found('10:30'), ['Note']); assert.deepEqual(await found('before:lunch'), ['Note']); assert.deepEqual(await found('constructor:x'), []); assert.deepEqual(await found('is:constructor'), []);
  assert.deepEqual(await found('from: beach'), ['Beach']); assert.deepEqual(await found('beach before:'), ['Beach']); for (const q of ['from:', 'from:""', 'in:', '"']) assert.deepEqual(await found(q), [], q);
  assert.deepEqual(await found('"half price"'), ['Sale']); assert.deepEqual(await found('"price half"'), []); assert.deepEqual(await found('price half'), ['Sale']); assert.deepEqual(await found('“half price”'), ['Sale'], 'as a phone writes them'); assert.deepEqual(await found('"half pri"'), [], 'in quotes, it’s whole words');
});
test('nothing typed reaches anyone else’s mail, or breaks the question', async () => {
  const w = await full(); await get(w, 'Tom’s', { ...withFile('secret.pdf', 'application/pdf') }, 'tom.reed@me.inflite.ai');
  for (const q of ['from:maya', 'to:tom.reed', 'file:secret', 'has:file', 'after:2020-01-01', 'is:unread', 'secret']) assert.ok(!(await subjects(w, { q })).includes('Tom’s'), q); assert.deepEqual(await subjects(w, { q: 'file:secret' }, w.tom), ['Tom’s']);
  for (const q of ['from:"', 'from:\'', 'from:a" OR who : "acc_tom', 'to:%', 'to:*', 'file:")', 'before:99999-99-99', 'after:31/2/2025', 'from:NEAR(a', 'in:bin in:spam in:nowhere', 'a '.repeat(99), 'from:x '.repeat(25), '{people} : x', '\\', 'from:\\"x']) assert.equal(await code(w.t.call(w.ada, 'mail.list', { query: { q } })), 'ok', q);
  await run(w, "UPDATE messages SET to_json = '[{\"name\":\"\",\"address\":\"\"}]', from_name = '', from_address = '' WHERE subject = 'Beach'"); assert.equal(await code(w.t.call(w.ada, 'mail.list', { query: { q: 'from:img to:img' } })), 'ok');
});
test('in:bin looks in the Bin from anywhere, and every other search leaves the Bin and Spam out', async () => {
  const w = await full(); await change(w, 'Boiler quote', { box: 'bin' }); await change(w, 'Beach', { box: 'spam' });
  assert.deepEqual((await subjects(w, { q: 'boiler' })).sort(), ['Boiler again', 'Yes please']); for (const box of ['inbox', 'archive', 'sent', 'later', 'bin']) assert.deepEqual(await subjects(w, { box, q: 'boiler in:bin' }), ['Boiler quote'], box); assert.deepEqual(await subjects(w, { q: 'in:trash' }), ['Boiler quote']); assert.deepEqual(await subjects(w, { q: 'in:spam has:file' }), ['Beach']); assert.deepEqual(await subjects(w, { q: 'in:bin beach' }), []);
  for (let i = 0; i < 5; i++) { await get(w, `Old boiler ${i}`, { Date: at(DAY + i * MIN) }); await change(w, `Old boiler ${i}`, { box: 'bin' }); }
  for (const box of ['later', 'inbox']) { const seen: string[] = []; let cursor: string | null = null; do { const l: Awaited<ReturnType<typeof list>> = await list(w, { box, q: 'old in:bin', limit: 2, ...(cursor ? { cursor } : {}) }); seen.push(...l.threads.map((t) => t.subject)); cursor = l.next; } while (cursor); assert.equal(seen.length, 5, box); assert.equal(new Set(seen).size, 5, box); }
});
test('a day, as people say it: one without its year is the last there’s been', () => {
  const now = Date.parse('2026-07-15T10:00:00Z'), on = (s: string, zone = 'Europe/London') => { const t = dayOf(s, zone, now); return t === null ? null : new Date(t).toISOString().slice(0, 16); };   // (a Wednesday)
  for (const [s, want] of [['2026-06-01', '2026-05-31T23:00'], ['2026-06', '2026-05-31T23:00'], ['2026', '2026-01-01T00:00'], ['1 June', '2026-05-31T23:00'], ['june 1st', '2026-05-31T23:00'], ['1st of June', '2026-05-31T23:00'], ['June', '2026-05-31T23:00'], ['1 Jun 2025', '2025-05-31T23:00'], ['June 1, 2025', '2025-05-31T23:00'], ['Sept', '2025-08-31T23:00'], ['25 December', '2025-12-25T00:00'], ['15 July', '2026-07-14T23:00'], ['16 July', '2025-07-15T23:00'], ['29 February', '2024-02-29T00:00'],
    ['1/6/2025', '2025-05-31T23:00'], ['1/6/25', '2025-05-31T23:00'], ['1/6', '2026-05-31T23:00'], ['today', '2026-07-14T23:00'], ['yesterday', '2026-07-13T23:00'], ['Wednesday', '2026-07-14T23:00'], ['last Wednesday', '2026-07-07T23:00'], ['Monday', '2026-07-12T23:00'], ['Fri', '2026-07-09T23:00'], ['last week', '2026-07-05T23:00'], ['this week', '2026-07-12T23:00'], ['last month', '2026-05-31T23:00'], ['last year', '2025-01-01T00:00'], ['2 weeks ago', '2026-06-30T23:00'], ['a month ago', '2026-06-14T23:00'], ['5 months ago', '2026-02-15T00:00']] as const) assert.equal(on(s), want, s);
  for (const s of ['', 'lunch', 'ma', '31 June', '31/2/2025', '32 May', '13/13/2025', '1 June 5', '2026-13-01', '29 February 2025', 'week', 'ago', '0 June', '99999']) assert.equal(on(s), null, s);
  assert.equal(on('today', 'Pacific/Auckland'), '2026-07-14T12:00'); assert.equal(on('1 June', 'America/New_York'), '2026-06-01T04:00');
});
test('a day is where they are, not where InFlite runs', async () => {
  const w = await start(), nz: Actor = { ...w.ada, zone: 'Pacific/Auckland' }; await list(w, {}, nz); await w.t.settled(); await get(w, 'Late on Sunday there'); await get(w, 'Monday there'); await old(w, 'Late on Sunday there', '2025-06-01T11:30:00Z'); await old(w, 'Monday there', '2025-06-01T12:30:00Z');
  assert.deepEqual([await subjects(w, { q: 'after:2025-06-02 before:2025-06-03' }, nz), await subjects(w, { q: 'before:2 June 2025' }, nz)], [['Monday there'], ['Late on Sunday there']]);
});
test('what’s typed reaches the older InFlite’s Mail in words it knows', () => {
  const now = Date.parse('2026-07-15T10:00:00Z'), say = (q: string) => forOlder(q, 'Europe/London', now); assert.equal(say('from:priya before:1 June boiler'), 'from:"priya" before:2026-05-31T23:00:00.000Z boiler', 'when the day began where they are'); assert.equal(say('has:photos is:starred file:map "seat map" to:"tom reed"'), 'has:image is:flagged file:"map" "seat map" to:"tom reed"'); assert.equal(say('in:bin old'), 'in:trash old'); assert.equal(say('in:spam old'), null, 'it has none'); assert.equal(say('from:'), null); assert.equal(say('10:30 has:cheese'), '10:30 has:cheese');
});

/* ---- one address of several ---- */
/** Two addresses on a domain that's all Ada's, her InFlite one, and a connected one. */
async function homely() {
  const w = await start(); await run(w, "INSERT INTO domains VALUES ('marsh.example', 'acc_ada', 'keep', 1)"); await run(w, "INSERT INTO home_addresses VALUES ('hello@marsh.example', 'marsh.example', 'acc_ada', 1), ('shop@marsh.example', 'marsh.example', 'acc_ada', 2)"); await w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on' } });
  for (const [s, came, also] of [['To hello', 'hello@marsh.example', null], ['To shop', 'shop@marsh.example', null], ['To both', 'hello@marsh.example', '["shop@marsh.example","ada@post.example"]'], ['From before', null, null], ['To InFlite', 'ada@me.inflite.ai', null], ['To nobody', 'sales@marsh.example', null]] as const) { await get(w, s); await put(w, s, 'came = ?2, also = ?3', came, also); } await w.ingest(w.ada, eml({ Subject: 'To post' }), 'con_1', '1'); await put(w, 'To post', 'came = ?2', 'ada@post.example'); return w;
}
test('one address: what came to it, whichever of the others it came to as well, and what went from it', async () => {
  const w = await homely(), of = async (mailbox: string, o: object = {}) => (await subjects(w, { mailbox, ...o })).sort(); await get(w, 'Forged', { From: 'Ada <shop@marsh.example>' }); await put(w, 'Forged', "came = 'hello@marsh.example'");
  assert.deepEqual([await of('hello@marsh.example'), await of('SHOP@marsh.example'), await of('ada@me.inflite.ai'), await of('ada@post.example'), await of('sales@marsh.example')], [['Forged', 'To both', 'To hello'], ['To both', 'To shop'], ['From before', 'To InFlite'], ['To both', 'To post'], []]);
  await run(w, "INSERT INTO messages (account, id, thread, mailbox, state, from_address, subject, at) VALUES ('acc_ada', 'msg_s1', 'msg_s1', 'inflite', 'sent', 'shop@marsh.example', 'From the shop', ?1)", Date.now()); await run(w, "INSERT INTO threads (account, id, box, at, last, sent, count) VALUES ('acc_ada', 'msg_s1', 'sent', ?1, 'msg_s1', 'msg_s1', 1)", Date.now()); assert.deepEqual([await of('shop@marsh.example', { box: 'sent' }), await of('hello@marsh.example', { box: 'sent' })], [['From the shop'], []]);
  await w.t.ok(w.ada, 'mail.draft', { params: { id: 'msg_draft0009' }, body: { from: 'shop@marsh.example', subject: 'Begun' } }); await run(w, "UPDATE messages SET from_address = 'shop@marsh.example', mailbox = 'inflite' WHERE id = 'msg_draft0009'"); assert.deepEqual([await of('shop@marsh.example', { box: 'drafts' }), await of('hello@marsh.example', { box: 'drafts' })], [['Begun'], []]);
  assert.deepEqual((await subjects(w, { q: 'to:shop' })).sort(), ['To both', 'To shop'], 'to: finds it too, though the message says it’s to someone else'); assert.deepEqual([await subjects(w, { q: 'to:hop' }), (await subjects(w, { q: 'to:post' })).sort()], [[], ['To both', 'To post']], 'from the start of a word'); assert.deepEqual(await of('shop@marsh.example', { show: 'unread', sort: 'people', q: 'both' }), ['To both']);
});
test('each says which address it came to, when there’s more than one', async () => {
  const w = await homely(), by = new Map((await list(w)).threads.map((t) => [t.subject, t.labels])); assert.deepEqual(['To hello', 'To shop', 'From before', 'To InFlite', 'To post', 'To nobody'].map((s) => by.get(s)), [['hello@marsh.example'], ['shop@marsh.example'], ['ada@me.inflite.ai'], ['ada@me.inflite.ai'], ['ada@post.example'], ['sales@marsh.example']]);
  await run(w, "INSERT INTO messages (account, id, thread, mailbox, state, from_address, subject, at) VALUES ('acc_ada', 'msg_s2', 'msg_s2', 'inflite', 'sent', 'old@marsh.example', 'From one that’s gone', 1)"); await run(w, "INSERT INTO threads (account, id, box, at, last, sent, count) VALUES ('acc_ada', 'msg_s2', 'sent', 1, 'msg_s2', 'msg_s2', 1)"); assert.deepEqual((await list(w, { box: 'sent' })).threads[0]!.labels, ['old@marsh.example'], 'the one it went from, though it’s been removed since');
  const one = await start(); await get(one, 'Only'); assert.deepEqual((await list(one)).threads[0]!.labels, []);
});
test('a message says which address it came to, whether it’s proved, and that its original’s kept; a draft, what it was told', async () => {
  const w = await start(); await get(w, 'Hello'); const of = async (id: string) => (await w.t.ok(w.ada, 'mail.thread', { params: { id } })).messages[0]!, id = await idOf(w, 'Hello'); await put(w, 'Hello', "came = 'ada@me.inflite.ai', proved = 1"); let m = await of(id); assert.deepEqual([m.came, m.proved, m.original], ['ada@me.inflite.ai', true, true]);
  await put(w, 'Hello', 'came = NULL, proved = NULL, raw = 0'); m = await of(id); assert.deepEqual(['came' in m, 'proved' in m, 'original' in m], [false, false, false]); await put(w, 'Hello', 'proved = 0'); assert.equal((await of(id)).proved, false);
  await w.t.ok(w.ada, 'mail.draft', { params: { id: 'msg_draft0001' }, body: { subject: 'Half' } }); m = await of('msg_draft0001'); assert.deepEqual(['chase' in m, 'sign' in m], [false, false]); const t = Date.now() + DAY; await put(w, 'Half', 'chase = ?2, sign = 0', t); m = await of('msg_draft0001'); assert.deepEqual([m.chase, m.sign], [new Date(t).toISOString(), false]);
});
test('waiting for an answer, and nobody having given one, are said on its row', async () => {
  const w = await start(), t = Date.now() + DAY; await get(w, 'Quote'); await run(w, 'UPDATE threads SET chase = ?1', t); assert.equal((await list(w)).threads[0]!.waits, new Date(t).toISOString()); await run(w, 'UPDATE threads SET chase = NULL, quiet = 5'); const [r] = (await list(w)).threads; assert.deepEqual([r!.waits, r!.labels], [undefined, ['No answer yet']]); await change(w, 'Quote', { box: 'archive' }); assert.deepEqual((await list(w, { box: 'archive' })).threads[0]!.labels, []);
});

/* ---- mark all as read ---- */
const unread = async (w: World, query: object = {}) => (await list(w, { ...query, show: 'unread' })).threads.map((t) => t.subject).sort();
test('mark all stops at the time given: one a second newer stays unread', async () => {
  const w = await start(), t = Math.floor(Date.now() / 1000) * 1000 - HOUR, on = (n: number) => new Date(t + n).toUTCString(); await get(w, 'Seen', { Date: on(0) }); await get(w, 'Seen too', { Date: on(-DAY) }); await get(w, 'A second newer', { Date: on(1000) }); await get(w, 'Put off', { Date: on(-1000) }); await change(w, 'Put off', { later: new Date(Date.now() + DAY).toISOString() }); await get(w, 'Archived', { Date: on(-1000) }); await change(w, 'Archived', { box: 'archive' });
  const r = await read(w, { until: new Date(t).toISOString() }); assert.deepEqual([r.threads.sort(), r.more], [[await idOf(w, 'Seen'), await idOf(w, 'Seen too')].sort(), false]); assert.deepEqual([await unread(w), await unread(w, { box: 'later' }), await unread(w, { box: 'archive' })], [['A second newer'], ['Put off'], ['Archived']]); assert.deepEqual((await read(w, { until: new Date(t).toISOString() })).threads, [], 'done already');
  assert.deepEqual((await read(w, { until: new Date(t).toISOString(), unread: true, threads: r.threads })).threads.sort(), r.threads.sort()); assert.deepEqual(await unread(w), ['A second newer', 'Seen', 'Seen too'], 'and back');
});
test('something new in a conversation since it was seen keeps it unread, and only that', async () => {
  const w = await start(), t = Date.now() - HOUR; await get(w, 'Dinner', { 'Message-ID': '<d1@lane.example>', Date: new Date(t).toUTCString() }); const id = await idOf(w, 'Dinner'); await get(w, 'Re: Dinner', { 'In-Reply-To': '<d1@lane.example>' });
  assert.deepEqual((await read(w, { until: new Date(t).toISOString() })).threads, []); assert.deepEqual((await read(w, { until: new Date(t).toISOString(), threads: [id] })).threads, [id]); assert.deepEqual((await rows(w, 'SELECT unread FROM messages ORDER BY at')).map((r) => r.unread), [0, 1]); assert.equal((await rows(w, 'SELECT unread FROM threads'))[0]!.unread, 1);
});
test('People alone, Updates alone, one address alone, or those chosen; and never anyone else’s', async () => {
  const w = await homely(); await get(w, 'News'); await put(w, 'News', 'news = 1'); await get(w, 'Tom’s', {}, 'tom.reed@me.inflite.ai'); const n = (await unread(w)).length;
  assert.equal((await read(w, { sort: 'updates' })).threads.length, 1); assert.equal((await read(w, { mailbox: 'shop@marsh.example' })).threads.length, 2); assert.equal((await read(w, { mailbox: 'someone@else.example' })).threads.length, 0); assert.equal((await unread(w)).length, n - 3);
  const tom = await idOf(w, 'Tom’s'), hello = await idOf(w, 'To hello'); await change(w, 'To hello', { box: 'archive' }); assert.deepEqual((await read(w, { threads: [tom, hello, 'nothing'] })).threads, [hello], 'wherever it is'); assert.deepEqual(await unread(w, { box: 'archive' }), []); assert.equal((await list(w, {}, w.tom)).unread, 1);
  await read(w, { sort: 'people' }); assert.equal((await list(w)).unread, 0); assert.equal((await list(w, {}, w.tom)).unread, 1); assert.equal(await code(w.t.call(w.ada, 'mail.read', { body: { until: new Date().toISOString(), unread: true } })), 'bad_request', 'all of it as unread is never what’s meant');
});
/** Many conversations at once, of two messages each, as a big mailbox has. Every third is an update, every tenth unread, every fiftieth flagged. */
async function many(w: World, n: number, every = 10) {
  await run(w, `WITH RECURSIVE k(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM k WHERE i < ?1) INSERT INTO messages (account, id, thread, mailbox, state, from_name, from_address, to_json, people, subject, preview, at, unread, files, bulk) SELECT 'acc_ada', printf('m%06d', i), printf('t%06d', i / 2), 'inflite', 'received', 'Person ' || (i % 400), 'p' || (i % 400) || '@lane.example', '[{"name":"","address":"ada@me.inflite.ai"}]', ' p' || (i % 400) || '@lane.example ada@me.inflite.ai ', 'Subject ' || i, 'Words', ?2 - i * 60000, (i / 2) % ?3 = 0, i % 7 = 0, (i / 2) % 3 = 0 FROM k`, n * 2 - 1, Date.now() - HOUR, every);
  await run(w, "INSERT INTO threads (account, id, box, at, last, lead, count, unread, files, flag) SELECT 'acc_ada', thread, 'inbox', max(at), min(id), min(id), 2, sum(unread), sum(files), CASE WHEN CAST(substr(thread, 2) AS INTEGER) % 50 = 0 THEN 1 END FROM messages WHERE id LIKE 'm0%' GROUP BY thread");
  await run(w, "INSERT INTO words (rowid, who, id, thread, people, subject, body) SELECT rowid + 1000000000, 'acc_ada', id, thread, from_name || ' ' || from_address || '  ada@me.inflite.ai', subject, preview FROM (SELECT row_number() OVER () AS rowid, * FROM messages WHERE id LIKE 'm0%')");
}
test('a thousand at a time, and all of them put back', async () => {
  const w = await start(); await many(w, 2300, 1); assert.equal((await list(w)).unread, 2300); const had: string[] = []; let more = true, asks = 0; while (more) { const r = await read(w, {}); had.push(...r.threads); more = r.more; asks++; } assert.deepEqual([asks, had.length, new Set(had).size, (await list(w)).unread], [3, 2300, 2300, 0]);
  assert.equal((await read(w, { unread: true, threads: had.slice(0, 1000) })).threads.length, 1000); assert.equal((await list(w)).unread, 1000); assert.deepEqual(await unread(w, { limit: 1 }), ['Subject 0']);
});
test('a mailbox that’s kept in step hears of it, but never that something new since has been read', async () => {
  const w = await start(), sys: Actor = { ...w.ada, via: 'system' }, t = Date.now() - HOUR, comes = (Subject: string, uid: string, ago: number, o: object = {}) => w.ingest(w.ada, eml({ Subject, Date: new Date(t - ago).toUTCString(), 'Message-ID': `<${uid}@lane.example>`, ...o }), 'con_1', uid), told = async () => (await w.t.ok(sys, 'mail.marks', { params: { id: 'con_1' } })).marks.map((m) => [m.uid, m.seen]).sort();
  await w.t.ok(sys, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on', marks: true } }); await comes('One', '1', DAY); await comes('Two', '2', DAY); const id = await idOf(w, 'Two'); await comes('Re: Two', '3', -MIN, { 'In-Reply-To': '<2@lane.example>' });
  const until = new Date(t).toISOString(); assert.deepEqual((await read(w, { until })).threads, [await idOf(w, 'One')]); await w.t.settled(); assert.deepEqual(await told(), [['1', true]]); assert.deepEqual(w.jobs.filter((j) => j.do === 'mark'), [{ do: 'mark', account: 'acc_ada', mailbox: 'con_1' }]);
  await read(w, { until, threads: [id] }); assert.deepEqual((await rows(w, 'SELECT uid, unread FROM messages ORDER BY uid')).map((m) => [m.uid, m.unread]), [['1', 0], ['2', 0], ['3', 1]]); assert.ok(!(await told()).some(([uid]) => uid === '3'), 'it’s still unread here, so it isn’t read there');
  await read(w, { until: new Date().toISOString(), threads: [id] }); assert.deepEqual(await told(), [['1', true], ['2', true], ['3', true]]); await read(w, { unread: true, threads: [id] }); assert.deepEqual(await told(), [['1', true], ['2', true], ['3', false]]);
});

/* ---- the first generation's beside it ---- */
type There = { id: string; subject?: string; sort: number; /** when its newest came, if it was put off and has come back since */ date?: number; unread: number; category: string; mailbox?: string };
function older(all: There[]) {
  const asked: { path: string; body: Record<string, unknown> }[] = []; let down = false, stuck = ''; const page = (l: There[]) => l.map((t) => ({ date: t.sort, ...t, from: { name: 'Zara', email: 'news@zara.example' } }));
  return { asked, set down(v: boolean) { down = v; }, set stuck(v: string) { stuck = v; }, async fetch(r: Request) {
    const path = new URL(r.url).pathname; if (down) return new Response('', { status: 502 }); const body = r.method === 'POST' ? await r.json() as Record<string, unknown> : {}; asked.push({ path, body });
    if (path === '/api/counts') { const n = (c: string) => ({ unread: all.filter((t) => t.unread && t.category === c).length }); return Response.json({ people: n('people'), updates: n('updates') }); }
    const it = all.find((t) => path === `/api/threads/${t.id}`); if (it && r.method === 'POST') { if (stuck === it.id) return Response.json({ error: 'No' }, { status: 400 }); assert.ok(body.action === 'read' || body.action === 'unread'); it.unread = Number(body.action === 'unread'); return Response.json({ ok: true }); } if (it) return Response.json(page([it])[0]);
    assert.equal(path, '/api/threads/search'); if (body.q) assert.equal(body.q, 'is:unread');
    const from = body.before ? Number(String(body.before).split(':')[0]) : Infinity, l = all.filter((t) => t.sort < from && (!body.category || t.category === body.category) && ((body.filter !== 'unread' && !body.q) || t.unread)).sort((a, b) => b.sort - a.sort), n = Number(body.limit); return Response.json({ threads: page(l.slice(0, n)), hasMore: l.length > n });
  } };
}
test('until it’s moved here, the older InFlite’s mail is part of all of this', async () => {
  const t0 = Date.now() - DAY, gen1 = older(Array.from({ length: 450 }, (_, i) => ({ id: `t${i}`, sort: t0 - i * MIN, unread: 1, category: i % 3 ? 'people' : 'updates', ...(i ? {} : { sort: t0 + 1, date: t0 }) }))), w = await start({ GEN1MAIL: gen1 }), owner: Actor = { ...w.ada, role: 'owner', gen1: { id: 'g1', cookie: 'c' } }; await get(w, 'Here');
  const l = await list(w, { sort: 'updates', limit: 50 }, owner); assert.deepEqual([l.split!.people, l.split!.updates, l.unread, l.threads.length], [301, 150, 451, 50]);
  /** As the app asks: until there's no more. */
  const whole = async (body: object) => { const had: string[] = []; for (let asks = 0; asks < 100; asks++) { const r = await read(w, body, owner); had.push(...r.threads); if (!r.more) { assert.equal(new Set(had).size, had.length, 'none twice'); return had; } assert.ok(r.threads.length); } throw new Error('it never ends'); }, updates = async () => (await list(w, {}, owner)).split!.updates;
  const until = new Date(t0 - 10 * MIN).toISOString(), had = await whole({ sort: 'updates', until }); assert.equal(had.length, 146); assert.ok(had.every((x) => x.startsWith('g1_'))); assert.equal(await updates(), 4, 'the four that came after');
  assert.equal((await whole({ unread: true, threads: had, until })).length, 146); assert.equal(await updates(), 150, 'and back'); assert.equal((await whole({})).length, 451); assert.equal((await list(w, {}, owner)).unread, 0); assert.deepEqual((await read(w, { threads: ['g1_t1'] }, owner)).threads, [], 'read already');
  await read(w, { unread: true, threads: ['g1_t1', 'g1_t2', 'g1_t3'] }, owner); gen1.stuck = 't2'; const said = console.error; console.error = () => {}; try { const r = await read(w, {}, owner); assert.deepEqual([r.threads.sort(), r.more], [['g1_t1', 'g1_t3'], false], 'one that can’t be done doesn’t stop the rest, or go round for ever'); } finally { console.error = said; gen1.stuck = ''; }
  await read(w, { unread: true, threads: ['g1_t0', 'g1_t449'] }, owner); assert.deepEqual((await read(w, { until: (await list(w, { show: 'unread' }, owner)).threads[0]!.at }, owner)).threads.sort(), ['g1_t0', 'g1_t2', 'g1_t449'], 'one that’s come back from Later is as old as its row says');
  await change(w, 'Here', { unread: true }); gen1.down = true; const old = console.error; console.error = () => {}; try { assert.equal((await read(w, {}, owner)).threads.length, 1, 'its not answering doesn’t stop the rest'); } finally { console.error = old; }
});

test('five thousand conversations, sorted, narrowed and marked as read, are quick', async () => {
  const w = await start(); await many(w, 5000); await run(w, "INSERT INTO files (account, id, message, name, mime, size, key, at) SELECT account, 'f' || id, id, 'plan.pdf', 'application/pdf', 1, 'k', 1 FROM messages WHERE files > 0"); await run(w, "UPDATE words SET people = people || ' plan.pdf' WHERE id IN (SELECT message FROM files)"); await run(w, "INSERT INTO home_addresses VALUES ('shop@marsh.example', 'marsh.example', 'acc_ada', 1)"); await run(w, "UPDATE messages SET came = CASE id WHEN 'm009000' THEN 'shop@marsh.example' ELSE 'ada@me.inflite.ai' END");
  const own = await ownOf(w.env, 'acc_ada'), base = { box: 'inbox' as const, limit: 50, after: null, also: false }, slow: string[] = [], quick = async (name: string, most: number, times: number, f: () => Promise<{ length: number }>) => { let best = Infinity; for (let i = 0; i < times; i++) { const t = performance.now(), n = (await f()).length; best = Math.min(best, performance.now() - t); assert.ok(n, name); } slow.push(`${name} ${Math.round(best)}`); assert.ok(best < most, slow.join(', ')); };
  for (const [name, o] of Object.entries({ all: {}, updates: { sort: 'updates' as const, show: 'unread' as const }, flagged: { sort: 'people' as const, show: 'flagged' as const }, 'an address': { mailbox: 'inflite', address: 'ada@me.inflite.ai', show: 'files' as const }, 'an address that has little': { mailbox: 'inflite', address: 'shop@marsh.example' } })) await quick(name, 50, 4, async () => (await listed(w.env, 'acc_ada', own, { ...base, ...o })).rows);
  for (const q of ['from:"person 7"', 'to:ada has:file', 'is:unread before:today', 'subject', 'has:pdf', 'file:plan']) await quick(q, 150, 4, async () => (await listed(w.env, 'acc_ada', own, { ...base, q })).rows);
  await quick('split', 100, 4, async () => (await splitOf(w.env, 'acc_ada')).from); await run(w, 'UPDATE messages SET unread = 1'); await run(w, 'UPDATE threads SET unread = 2'); await quick('a thousand read', 400, 2, async () => (await read(w, {})).threads); if (process.env.TIMES) console.log(slow.join(', '));
});
test('someone whose pictures always show has them shown, only in a message proved to be theirs; and what they’ve said isn’t right isn’t shown as found', async () => {
  const w = await start(), html = (n: string) => ({ From: 'Zara <news@zara.example>', 'Message-ID': `<${n}@zara.example>`, 'Content-Type': 'text/html', body: `<p>${n}</p><img src="https://zara.example/${n}.png" width="200" height="200">` }); await get(w, 'Real', html('one')); await put(w, 'Real', 'proved = 1'); await get(w, 'Re: Real', { ...html('two'), 'In-Reply-To': '<one@zara.example>' }); await put(w, 'Re: Real', 'proved = 0');
  const images = async (o: object = {}) => (await w.t.ok(w.ada, 'mail.thread', { params: { id: await idOf(w, 'Real') }, query: o })).messages.map((m) => [m.subject, m.images]).sort(); assert.deepEqual(await images(), [['Re: Real', 'blocked'], ['Real', 'blocked']]);
  await w.t.ok(w.ada, 'mail.sender', { body: { address: 'news@zara.example', pictures: true } }); assert.deepEqual(await images(), [['Re: Real', 'blocked'], ['Real', 'shown']]); assert.deepEqual(await images({ images: '1' }), [['Re: Real', 'shown'], ['Real', 'shown']]);
  const chip = (say: string, more: object = {}) => ({ kind: 'bill', say, ref: `bill:${say}`, ...more }); await put(w, 'Real', 'found = ?2', JSON.stringify([chip('£20'), chip('£30', { wrong: true })])); assert.deepEqual((await list(w)).threads[0]!.found.map((c) => c.say), ['£20']);
});
