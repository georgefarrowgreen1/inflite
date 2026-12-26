// A person's addresses: how each is treated, which comes first, and those they make on a domain that's all their own.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, BodyOf, Reply } from '@inflite/contract';
import { readFileSync } from 'node:fs'; import { join } from 'node:path'; import { tick } from '../src/timer.ts';
import { ownOf } from '../src/addresses.ts'; import type { Env } from '../src/env.ts'; import { eml, world, type World } from './fakes.ts';
const run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run(), rows = async (w: World, sql: string, ...v: unknown[]) => (await w.env.DB.prepare(sql).bind(...v).all<Record<string, unknown>>()).results;
const no = async (p: Promise<Reply>) => { const r = await p; assert.ok(!r.ok, 'it was allowed'); return r.error; };
const all = async (w: World, a = w.ada) => await w.t.ok(a, 'mail.addresses'), one = async (w: World, address: string, a = w.ada) => (await all(w, a)).addresses.find((x) => x.address === address)!;
const set = (w: World, body: BodyOf<'mail.address.set'>, a = w.ada) => w.t.ok(a, 'mail.address.set', { body }), make = (w: World, name: string, a = w.ada) => w.t.call(a, 'mail.address.make', { body: { name } }), remove = (w: World, address: string, a = w.ada) => w.t.call(a, 'mail.address.remove', { body: { address } });
const box = (w: World, id: string, address: string, marks?: boolean) => w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id }, body: { address, state: 'on', ...(marks === undefined ? {} : { marks }) } });
/** Ada has an InFlite address and a domain; Tom only an InFlite address. */
async function start(o: Partial<Env> = {}) { const w = world(o); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom' } }); await run(w, "INSERT INTO domains (domain, account, at) VALUES ('marsh.example', 'acc_ada', 1)"); return w; }

test('an address is made on their own domain, once, by a name only InFlite’s own domain keeps back', async () => {
  const w = await start(); for (const name of ['hello', 'support', 'a', 'shop.north_1']) assert.deepEqual(await w.t.ok(w.ada, 'mail.address.make', { body: { name } }), { address: `${name}@marsh.example` });
  assert.deepEqual((await all(w)).addresses.map((a) => `${a.address}${a.home ? ' home' : ''}`).sort(), ['a@marsh.example home', 'ada@inflite.ai', 'hello@marsh.example home', 'shop.north_1@marsh.example home', 'support@marsh.example home']);
  const again = await no(make(w, 'hello')); assert.deepEqual([again.code, again.field, again.message], ['cannot', 'name', 'You already have hello@marsh.example.']); assert.equal((await no(make(w, 'a..b'))).code, 'bad_request');
  assert.equal((await rows(w, "SELECT 1 FROM accounts WHERE account = 'acc_ada'")).length, 1, 'their time zone’s known, for reading what comes');
});
test('a hundred is as many as there’s room for, and taking one away makes room', async () => {
  const w = await start(); for (let i = 0; i < 100; i++) await run(w, 'INSERT INTO home_addresses VALUES (?1, ?2, ?3, ?4)', `n${i}@marsh.example`, 'marsh.example', 'acc_ada', i); const e = await no(make(w, 'more')); assert.equal(e.code, 'cannot'); assert.match(e.message, /100 addresses.*Remove one/); assert.equal((await remove(w, 'n7@marsh.example')).ok, true); assert.equal((await make(w, 'more')).ok, true);
});
test('nobody else can make one there, see the domain, or change or remove what’s on it', async () => {
  const w = await start(); await make(w, 'hello'); const e = await no(make(w, 'hello', w.tom)); assert.equal(e.code, 'cannot'); assert.doesNotMatch(e.message, /marsh/); const t = await all(w, w.tom); assert.equal(t.home, null); assert.doesNotMatch(JSON.stringify(t), /marsh/);
  assert.equal((await no(w.t.call(w.tom, 'mail.settings', { body: { others: 'away' } }))).code, 'cannot'); for (const p of [remove(w, 'hello@marsh.example', w.tom), w.t.call(w.tom, 'mail.address.set', { body: { address: 'hello@marsh.example', name: 'Tom', main: true } })]) assert.deepEqual((({ code, field }) => ({ code, field }))(await no(p)), { code: 'not_found', field: 'address' });
  assert.deepEqual(await rows(w, 'SELECT * FROM manners'), []); assert.deepEqual((await all(w)).home, { domain: 'marsh.example', others: 'keep' }); assert.equal((await one(w, 'hello@marsh.example')).home, true);
});
test('how one’s treated is kept, a part at a time, and an emptied name or signature is as if there were none', async () => {
  const w = await start(), at = 'ada@inflite.ai'; const r = await set(w, { address: ' ADA@inflite.ai ', name: 'Ada\r\nBcc: x', signature: '\r\n\r\n  Ada\r\nMarsh Pottery  \r\n\r\n', sort: 'updates', notify: 'all' }), it = r.addresses.find((a) => a.address === at)!;
  assert.deepEqual([it.name, it.signature, it.sort, it.notify], ['Ada Bcc: x', '  Ada\nMarsh Pottery', 'updates', 'all'], 'a name is on one line, a signature on as many as it has'); await set(w, { address: at, notify: 'none' }); const now = await one(w, at); assert.deepEqual([now.name, now.signature, now.sort, now.notify], [it.name, it.signature, 'updates', 'none']);
  const none = (await set(w, { address: at, name: ' ', signature: ' \n ', sort: null })).addresses.find((a) => a.address === at)!; assert.deepEqual([none.name, none.signature, none.sort, none.notify], ['', '', null, 'none']); assert.deepEqual((await rows(w, 'SELECT name, signature FROM manners')), [{ name: null, signature: null }]);
  await box(w, 'con_1', 'ada@post.example'); await run(w, "UPDATE mailboxes SET name = 'Ada at Post'"); await set(w, { address: 'ada@post.example', name: 'Work' }); assert.equal((await one(w, 'ada@post.example')).name, 'Work'); await set(w, { address: 'ada@post.example', name: '' }); assert.equal((await one(w, 'ada@post.example')).name, 'Ada at Post', 'the name its mailbox gives'); assert.deepEqual(await all(w, w.tom).then((x) => x.addresses[0]!.name), '');
});
test('there’s always one main address: the last one chosen, and it’s first', async () => {
  const w = await start(), main = async () => { const l = (await all(w)).addresses; assert.equal(l.filter((a) => a.main).length, 1); assert.ok(l[0]!.main); assert.equal((await ownOf(w.env, 'acc_ada'))[0]!.address, l[0]!.address); return l[0]!.address; }; await make(w, 'hello'); await box(w, 'con_1', 'ada@post.example');
  assert.equal(await main(), 'hello@marsh.example'); for (const address of ['ada@post.example', 'ada@inflite.ai', 'ada@inflite.ai', 'hello@marsh.example']) { await set(w, { address, main: true }); assert.equal(await main(), address); } assert.equal((await rows(w, 'SELECT 1 FROM manners WHERE main = 1')).length, 1);
});
test('one’s removed with how it was treated, and its mail stays; never the main one, the InFlite one or a mailbox', async () => {
  const w = await start(); await make(w, 'hello'); await make(w, 'shop'); await box(w, 'con_1', 'ada@post.example'); await w.deliver(eml({ Subject: 'Kept' }), 'ada@inflite.ai'); await run(w, "UPDATE messages SET came = 'shop@marsh.example'"); await set(w, { address: 'shop@marsh.example', signature: 'From the shop' });
  const main = await no(remove(w, 'hello@marsh.example')); assert.deepEqual([main.code, main.message], ['cannot', 'Choose another main address first.']); assert.match((await no(remove(w, 'ada@post.example'))).message, /Connections/); assert.equal((await no(remove(w, 'ada@inflite.ai'))).code, 'cannot'); assert.equal((await no(remove(w, 'gone@marsh.example'))).code, 'not_found');
  const r = await w.t.ok(w.ada, 'mail.address.remove', { body: { address: 'Shop@marsh.example' } }); assert.deepEqual(r.addresses.map((a) => a.address), ['hello@marsh.example', 'ada@inflite.ai', 'ada@post.example']); assert.deepEqual((await w.t.ok(w.ada, 'mail.list', { query: {} })).threads.map((t) => t.subject), ['Kept']);
  await make(w, 'shop'); assert.equal((await one(w, 'shop@marsh.example')).signature, '', 'made again, it’s new');
});
test('the signature for every address, and what becomes of mail to a name they haven’t made', async () => {
  const w = await start(), put = (body: BodyOf<'mail.settings'>, a = w.ada) => w.t.ok(a, 'mail.settings', { body }); assert.equal((await put({ signature: 'Ada Marsh\r\nPotter\n' })).signature, 'Ada Marsh\nPotter'); const away = await put({ others: 'away' }); assert.deepEqual([away.home, away.signature, away.asked], [{ domain: 'marsh.example', others: 'away' }, 'Ada Marsh\nPotter', false]);
  assert.equal((await put({ asked: true })).asked, true); assert.deepEqual([(await put({ signature: '' })).signature, (await all(w)).asked, (await all(w)).home!.others], ['', true, 'away']); assert.equal((await put({ signature: 'Tom' }, w.tom)).signature, 'Tom'); assert.equal((await all(w)).signature, '');
  const refused = await no(w.t.call(w.tom, 'mail.settings', { body: { signature: 'New', others: 'away' } })); assert.equal(refused.code, 'cannot'); assert.equal((await all(w, w.tom)).signature, 'Tom', 'refused, none of it’s done');
});
test('a mailbox is kept in step only if it can be; turned off, what it hadn’t been told is let go of', async () => {
  const w = await start(); await box(w, 'con_1', 'ada@post.example'); await box(w, 'con_2', 'ada@new.example', true); assert.equal((await no(w.t.call(w.ada, 'mail.address.set', { body: { address: 'ada@post.example', name: 'Post', mirror: true } }))).field, 'mirror'); assert.equal((await one(w, 'ada@post.example')).name, ''); assert.equal((await no(w.t.call(w.ada, 'mail.address.set', { body: { address: 'ada@inflite.ai', mirror: true } }))).code, 'cannot');
  for (const [a, m] of [['acc_ada', 'con_2'], ['acc_ada', 'con_9'], ['acc_tom', 'con_2']]) await run(w, 'INSERT INTO marks (account, mailbox, uid, n, at) VALUES (?1, ?2, ?3, 1, 1)', a, m, '7'); assert.equal((await one(w, 'ada@new.example')).mirror, 'on'); const off = await set(w, { address: 'ada@new.example', mirror: false }); assert.equal(off.addresses.find((a) => a.address === 'ada@new.example')!.mirror, 'off'); assert.equal(off.asked, true, 'they’ve said, so they aren’t asked');
  assert.deepEqual((await rows(w, 'SELECT account, mailbox FROM marks ORDER BY account')).map((r) => `${r.account} ${r.mailbox}`), ['acc_ada con_9', 'acc_tom con_2']); assert.equal((await set(w, { address: 'ada@new.example', mirror: true })).addresses.find((a) => a.address === 'ada@new.example')!.mirror, 'on');
});
test('choosing where an address’s mail goes moves what’s already come to it, but not from someone they’ve decided about', async () => {
  const w = await start(); await make(w, 'shop'); for (const [i, From] of ['Maya <maya@lane.example>', 'Zara <news@zara.example>'].entries()) await w.deliver(eml({ From, Subject: `${i}`, ...(i ? { 'List-Id': '<news.zara.example>' } : {}) }), 'ada@inflite.ai');
  await run(w, "UPDATE messages SET news = NULL, came = CASE WHEN subject = '1' THEN 'shop@marsh.example' END"); const news = async () => (await rows(w, 'SELECT news, bulk FROM messages ORDER BY subject')).map((r) => r.news ?? `(${r.bulk})`); assert.deepEqual(await news(), ['(0)', '(1)']);
  await set(w, { address: 'shop@marsh.example', sort: 'people' }); assert.deepEqual(await news(), ['(0)', 0]); await set(w, { address: 'ada@inflite.ai', sort: 'updates' }); assert.deepEqual(await news(), [1, 0], 'one from before that was kept came to the InFlite address'); await set(w, { address: 'ada@inflite.ai', sort: null }); await set(w, { address: 'shop@marsh.example', sort: null }); assert.deepEqual(await news(), ['(0)', 1], 'as it comes');
  await w.t.ok(w.ada, 'mail.sender', { body: { address: 'news@zara.example', sort: 'updates' } }); await set(w, { address: 'shop@marsh.example', sort: 'people' }); assert.deepEqual(await news(), ['(0)', 1]);
});
test('each says how much has come to it, under both when it came to two', async () => {
  const w = await start(); await make(w, 'hello'); await make(w, 'shop'); await box(w, 'con_1', 'ada@post.example'); for (const Subject of ['1', '2', '3', '4']) await w.deliver(eml({ Subject }), 'ada@inflite.ai'); await w.ingest(w.ada, eml(), 'con_1', '1'); await run(w, "UPDATE messages SET came = 'hello@marsh.example' WHERE subject = '1'"); await run(w, `UPDATE messages SET came = 'hello@marsh.example', also = '["shop@marsh.example"]' WHERE subject = '2'`); await run(w, "UPDATE messages SET came = 'ada@inflite.ai' WHERE subject = '3'");
  assert.deepEqual(Object.fromEntries((await all(w)).addresses.map((a) => [a.address, a.count])), { 'hello@marsh.example': 2, 'shop@marsh.example': 1, 'ada@inflite.ai': 2, 'ada@post.example': 1 }); assert.equal((await all(w, w.tom)).addresses[0]!.count, 0);
});

/* ---- while the first generation still has their mail ---- */
const older = { async fetch(r: Request) { return new URL(r.url).pathname === '/api/me' ? Response.json({ defaultFrom: 'hello@marsh.example', identities: ['hello@marsh.example', 'old@marsh.example'] }) : Response.json({}, { status: 404 }); } };
const owner = (w: World): Actor => ({ ...w.ada, role: 'owner', gen1: { id: 'g1', cookie: 'c' } });
test('until their mail has moved, their domain is the older one’s to look after, and nothing’s changed here that wouldn’t count', async () => {
  const w = await start({ GEN1MAIL: older }), a = owner(w), before = await all(w, a); assert.equal(before.home, null); assert.deepEqual(before.addresses.map((x) => [x.address, x.main]), [['hello@marsh.example', true], ['old@marsh.example', false], ['ada@inflite.ai', false]]);
  for (const e of [await no(make(w, 'new', a)), await no(w.t.call(a, 'mail.settings', { body: { others: 'away' } })), await no(w.t.call(a, 'mail.address.set', { body: { address: 'old@marsh.example', signature: 'Ada' } })), await no(w.t.call(a, 'mail.address.set', { body: { address: 'old@marsh.example', main: true } })), await no(remove(w, 'old@marsh.example', a))]) { assert.equal(e.code, 'cannot'); assert.match(e.message, /older InFlite/); } assert.equal((await no(w.t.call(a, 'mail.address.set', { body: { address: 'x@marsh.example', name: 'X' } }))).code, 'not_found');
  assert.equal((await set(w, { address: 'ada@inflite.ai', main: true }, a)).addresses.find((x) => x.main)!.address, 'ada@inflite.ai'); assert.equal((await set(w, { address: 'hello@marsh.example', main: true }, a)).addresses.find((x) => x.main)!.address, 'hello@marsh.example', 'and back');
});
test('gone back to the older one, what was made here isn’t shown beside it; moved, it’s all here', async () => {
  const w = await start({ GEN1MAIL: older }), a = owner(w), at = (state: string) => run(w, "INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'mail', ?1, 1) ON CONFLICT (account, area) DO UPDATE SET state = ?1", state); await at('on'); assert.equal((await make(w, 'hello', a)).ok, true); await set(w, { address: 'hello@marsh.example', main: true }, a); assert.deepEqual((await all(w, a)).home, { domain: 'marsh.example', others: 'keep' });
  await at('back'); const l = await all(w, a); assert.deepEqual([l.home, l.addresses.map((x) => [x.address, x.main])], [null, [['hello@marsh.example', true], ['old@marsh.example', false], ['ada@inflite.ai', false]]]);
});
test('the older one not answering keeps nothing here from being shown', async () => { const w = await start({ GEN1MAIL: { async fetch() { throw new Error('down'); } } }), l = (await w.t.ok({ ...owner(w), account: 'acc_tom' }, 'mail.addresses')).addresses; assert.deepEqual(l.map((x) => [x.address, x.main]), [['tom@inflite.ai', true]]); });

/* ---- while nobody can choose an InFlite address, and those chosen at the old name, which nothing ever came to ---- */
const OLD = 'ada@me.inflite.ai', soon = () => Date.now() + 31_000, SHUT = { HOME_DOMAIN: 'inflite.ai' };
const why = async (r: Promise<Reply>) => { const e = await no(r); return `${e.code}: ${e.message}`; };
/** Ada chose an address before the name changed. `was` is the version from then, and `w` this one, on the same database. */
const moved = async (o: Parameters<typeof world>[0] = SHUT) => { const was = world({ MAIL_DOMAIN: 'me.inflite.ai' }); await was.t.ok(was.ada, 'mail.claim', { body: { name: 'ada' } }); return { was, w: world({ DB: was.env.DB, MAIL: was.env.MAIL, ...o }) }; };
const connect = (w: World, id = 'con_1', address = 'ada@post.example') => box(w, id, address);
const send = (w: World, body: object = {}) => w.t.call(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Hello', text: 'Hi', ...body } }), listed = async (w: World) => (await all(w)).addresses.map((a) => a.address);

test('nobody can choose an address until mail to the domain comes straight here, and the app is told', async () => {
  const w = world(SHUT); assert.match(await why(w.t.call(w.ada, 'mail.claim', { body: { name: 'ada' } })), /^cannot: InFlite addresses can’t be chosen yet\. You can connect a mailbox you have already, in Settings, under Connections\.$/);
  assert.deepEqual(await rows(w, 'SELECT * FROM addresses'), []); const a = await all(w); assert.deepEqual([a.addresses, a.domain, a.choose], [[], 'inflite.ai', false]); assert.match(a.wait!, /can’t be chosen yet/); await assert.rejects(w.deliver(eml(), 'ada@inflite.ai'), /nobody has this domain yet/, 'it’s neither taken nor turned away: it’s tried again');
  // (a site whose InFlite addresses are at a domain that's nobody's own has nothing to wait for)
  const open = await all(world()); assert.deepEqual([open.choose, open.wait], [true, null]);
});
test('each site sends from a name that’s been set up, and it’s the owner’s own domain, so choosing waits for their mail', () => {
  const c = JSON.parse(readFileSync(join(import.meta.dirname, '../wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string>; env: { next: { vars: Record<string, string> } } };
  assert.deepEqual([c.vars, c.env.next.vars].map((v) => [v.MAIL_DOMAIN, v.HOME_DOMAIN]), [['inflite.ai', 'inflite.ai'], ['home-next.inflite.ai', 'home-next.inflite.ai']]);
});
test('a mailbox of their own is read and written from as before', async () => {
  const w = world(SHUT); assert.match(await why(send(w)), /^cannot: Connect a mailbox first, in Settings, under Connections\.$/); await connect(w); assert.deepEqual(await listed(w), ['ada@post.example']);
  await w.ingest(w.ada, eml({ To: 'ada@post.example', Subject: 'From there' }), 'con_1', '1'); assert.deepEqual((await w.t.ok(w.ada, 'mail.list', { query: {} })).threads.map((t) => t.subject), ['From there']); assert.ok((await send(w)).ok); await tick(w.env, soon()); assert.ok(w.jobs.some((j) => j.do === 'send' && j.mailbox === 'con_1')); assert.equal(w.sent.length, 0);
});
test('an address from before the name changed isn’t shown, written to or sent from, and stays where it was', async () => {
  const { was, w } = await moved(), row = () => w.env.DB.prepare('SELECT * FROM addresses').all().then((r) => r.results), had = await row(); assert.deepEqual(await listed(w), []);
  // (the same name at the new domain isn’t theirs by having had the old one: it could be anyone’s there)
  const free = world({ DB: was.env.DB, MAIL: was.env.MAIL }); for (const to of ['ada@inflite.ai', 'a.d.a+shop@inflite.ai', OLD]) assert.equal(await free.deliver(eml({ To: to }), to), 'This address doesn’t exist.', to);
  assert.match(await why(send(w, { from: OLD })), /Connect a mailbox first/); assert.match(await why(send(w, { from: 'ada@inflite.ai' })), /isn’t one of your addresses/); assert.match(await why(w.t.call(w.ada, 'mail.claim', { body: { name: 'ada' } })), /can’t be chosen yet/);
  assert.deepEqual(await row(), had); assert.deepEqual(await listed(was), [OLD], 'and the version before this still has it'); assert.equal(await was.deliver(eml({ To: OLD }), OLD), null);
  const all = await (await w.t.raw({ ...w.ada, via: 'system' }, 'mail.export')).json() as { addresses: { address: string }[] }; assert.ok(JSON.stringify(all.addresses).includes(OLD), 'it’s in their copy');
  await w.t.ok({ ...w.ada, via: 'system' }, 'mail.remove', { body: {} }); assert.deepEqual(await row(), []);
});
test('what they wrote from it is still there, and goes from the one address they have', async () => {
  const { was, w } = await moved(), id = 'msg_abcdefgh', words = { from: OLD, to: ['maya@lane.example'], subject: 'Begun', text: 'Half a thought' }; await was.t.ok(was.ada, 'mail.draft', { params: { id }, body: words });
  assert.deepEqual((await w.t.ok(w.ada, 'mail.list', { query: { box: 'drafts' } })).threads.map((t) => t.subject), ['Begun']); await connect(w); assert.ok((await send(w, { id, ...words })).ok); assert.equal((await w.t.ok(w.ada, 'mail.thread', { params: { id } })).messages[0]!.from.address, 'ada@post.example');
  await connect(w, 'con_2', 'ada@work.example'); assert.match(await why(send(w, words)), /isn’t one of your addresses/, 'with two, they say which'); assert.match(await why(send(w, { from: 'tom@reed.example' })), /isn’t one of your addresses/);
});
test('a message that was waiting to go from it says so, and never goes', async () => {
  const { was, w } = await moved(), { id } = await was.t.ok(was.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Hello', text: 'Hi' } }); await tick(w.env, soon()); assert.equal(w.sent.length, 0);
  const m = (await w.t.ok(w.ada, 'mail.thread', { params: { id } })).messages[0]!; assert.deepEqual([m.state, m.problem], ['failed', `${OLD} isn’t yours to send from any more. Choose another, and send it again.`]); assert.equal((await w.t.ok(w.ada, 'mail.unsend', { params: { id } })).draft.text, 'Hi');
});
