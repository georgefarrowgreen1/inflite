// A whole domain that's one person's: which of their addresses a message came to, where it belongs, and which one answers it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eml, proved, world, type World } from './fakes.ts';
import { MIN, type Env } from '../src/env.ts';
import { incoming, waiting } from '../src/receive.ts';
import { tick } from '../src/timer.ts';

const HOME = 'marsh.example', NOBODY = 'This address doesn’t exist.', soon = () => Date.now() + 31_000;
const run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run(), rows = async (w: World, sql: string, ...v: unknown[]) => (await w.env.DB.prepare(sql).bind(...v).all<Record<string, unknown>>()).results;
const manner = (w: World, address: string, m: { name?: string; signature?: string; sort?: string; notify?: string; main?: number }) => run(w, 'INSERT OR REPLACE INTO manners (account, address, name, signature, sort, notify, main) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)', 'acc_ada', address, m.name ?? null, m.signature ?? null, m.sort ?? null, m.notify ?? 'people', m.main ?? 0);
/** Ada has all of marsh.example, with two addresses made on it, one at InFlite and a connected one. */
async function homely(others: 'keep' | 'away' = 'keep', o: Partial<Env> = {}) {
  const w = world(o); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom.reed' } });
  await run(w, 'INSERT INTO domains VALUES (?1, ?2, ?3, 1)', HOME, 'acc_ada', others); await run(w, `INSERT INTO home_addresses VALUES ('hello@${HOME}', ?1, 'acc_ada', 1), ('shop@${HOME}', ?1, 'acc_ada', 2)`, HOME);
  await w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on' } }); return w;
}
const one = async (w: World, subject: string) => { const r = await rows(w, "SELECT * FROM messages WHERE subject = ?1 AND state = 'received'", subject); assert.equal(r.length, 1, `${subject}: ${r.length}`); return r[0]! as { id: string; thread: string; account: string; came: string | null; also: string | null; news: number | null; stop: string | null; proved: number | null }; };
/** One sent to an address, and what's kept of it. */
const get = async (w: World, to: string, h: Record<string, string> = {}) => { const Subject = h.Subject ?? `To ${to} ${Math.random()}`; assert.equal(await w.deliver(eml({ To: to, Subject, ...h }), to), null, to); return one(w, Subject); };

/* ---- whose, and which ---- */
test('mail to someone’s own domain is theirs: an address they’ve made, one with a plus, and, while they keep them, any other', async () => {
  const w = await homely(); for (const [to, came] of [['hello@marsh.example', 'hello@marsh.example'], ['Shop@MARSH.example', 'shop@marsh.example'], ['shop+boots@marsh.example', 'shop@marsh.example'], ['never.made@marsh.example', 'never.made@marsh.example'], ['any+thing@marsh.example', 'any@marsh.example'], ['ada+x@me.inflite.ai', 'ada@me.inflite.ai']] as const) { const m = await get(w, to); assert.deepEqual([m.account, m.came, m.also], ['acc_ada', came, null], to); }
  assert.equal((await get(w, 'Tom-Reed@me.inflite.ai')).came, 'tom.reed@me.inflite.ai'); assert.equal((await w.t.ok(w.tom, 'mail.list', { query: {} })).threads.length, 1, 'and nothing of hers is his');
  await run(w, "INSERT INTO home_addresses VALUES ('hello+old@marsh.example', 'marsh.example', 'acc_ada', 3)"); assert.equal((await get(w, 'hello+old@marsh.example')).came, 'hello+old@marsh.example', 'one made with a plus in it is itself');
});
test('while they turn others away, only what they’ve made is let in, and always postmaster and abuse', async () => {
  const w = await homely('away'); for (const to of ['hello@marsh.example', 'shop+x@marsh.example', 'postmaster@marsh.example', 'Abuse@marsh.example']) await get(w, to);
  for (const to of ['never@marsh.example', 'hel.lo@marsh.example', '+x@marsh.example', 'hello@other.example', 'hello@sub.marsh.example', '@marsh.example', 'postmaster@me.inflite.ai']) assert.equal(await w.deliver(eml(), to), NOBODY, to);
});
test('someone else’s domain is nobody’s to use, or to know of', async () => {
  const w = await homely(); assert.equal((await w.t.ok(w.tom, 'mail.addresses')).home, null); const r = await w.t.call(w.tom, 'mail.address.make', { body: { name: 'shop' } }); assert.ok(!r.ok && r.error.code === 'cannot'); assert.doesNotMatch(r.error.message, /marsh/); assert.deepEqual(await rows(w, "SELECT address FROM home_addresses WHERE account = 'acc_tom'"), []);
});
test('a domain that’s to be someone’s, and isn’t yet, has their server try again: nothing sent there is turned away for good', async () => {
  const w = await homely('keep', { HOME_DOMAIN: 'later.example' }); await assert.rejects(w.deliver(eml(), 'hello@later.example')); assert.equal(await w.deliver(eml(), 'hello@elsewhere.example'), NOBODY); await run(w, "INSERT INTO domains VALUES ('later.example', 'acc_ada', 'keep', 1)"); assert.equal(await w.deliver(eml(), 'hello@later.example'), null);
});
test('one kept and not yet read still knows where it came to, though its reader has no InFlite address', async () => {
  const w = await homely(), db = w.env.DB; await run(w, "DELETE FROM addresses WHERE account = 'acc_ada'"); let n = 0; w.env.DB = { prepare: (s: string) => { if (n++ > 0) throw new Error('down'); return db.prepare(s); }, batch: db.batch } as unknown as D1Database;
  const was = console.error; console.error = () => {}; try { assert.equal(await w.deliver(eml({ Subject: 'Kept' }), 'shop+é@marsh.example'), null); } finally { console.error = was; } w.env.DB = db; assert.equal((await rows(w, 'SELECT 1 FROM messages')).length, 0);
  await waiting(w.env, Date.now() + 6 * MIN); assert.equal((await one(w, 'Kept')).came, 'shop@marsh.example');
  // (and one that was waiting when this version began, which didn't say)
  await run(w, "INSERT INTO addresses VALUES ('ada@me.inflite.ai', 'ada', 'acc_ada', 1)"); await w.env.MAIL.put('in/msg_before00000000000001.eml', eml({ Subject: 'Before' }), { customMetadata: { account: 'acc_ada', from: 'maya%40lane.example', tries: '0' } }); await waiting(w.env, Date.now() + 6 * MIN); assert.equal((await one(w, 'Before')).came, 'ada@me.inflite.ai');
});
test('what a connected mailbox brings came to its address, and what it sent came to none', async () => {
  const w = await homely(); await w.ingest(w.ada, eml({ Subject: 'By post' }), 'con_1', '1'); assert.equal((await one(w, 'By post')).came, 'ada@post.example'); await w.ingest(w.ada, eml({ Subject: 'Sent', From: 'ada@post.example', To: 'maya@lane.example' }), 'con_1', '2', true, true); assert.deepEqual(await rows(w, "SELECT state, came, news, stop FROM messages WHERE subject = 'Sent'"), [{ state: 'sent', came: null, news: null, stop: null }]);
});
test('sent to two of theirs, it’s kept once and says both, whichever comes first or at the same moment', async () => {
  const w = await homely(), raw = (id: string) => eml({ Subject: id, 'Message-ID': `<${id}@lane.example>`, To: 'hello@marsh.example, shop@marsh.example' });
  await w.deliver(raw('a'), 'hello@marsh.example'); await w.deliver(raw('a'), 'shop@marsh.example'); await w.deliver(raw('a'), 'shop+again@marsh.example'); await w.ingest(w.ada, raw('a'), 'con_1', '9'); let m = await one(w, 'a'); assert.deepEqual([m.came, JSON.parse(m.also!)], ['hello@marsh.example', ['shop@marsh.example', 'ada@post.example']]);
  await Promise.all(['hello', 'shop', 'ada'].map((x) => w.deliver(raw('b'), `${x}@marsh.example`))); m = await one(w, 'b'); assert.deepEqual([m.came!, ...JSON.parse(m.also!) as string[]].sort(), ['ada@marsh.example', 'hello@marsh.example', 'shop@marsh.example']); assert.equal((await rows(w, "SELECT 1 FROM threads")).length, 2);
});

/* ---- People and Updates ---- */
test('each way a message is People’s or an update, the first that applies', async () => {
  const w = await homely(), bulk = { 'List-Unsubscribe': '<https://news.example/stop>' }, news = async (to: string, h: Record<string, string> = {}) => (await get(w, to, h)).news;
  assert.deepEqual([await news('hello@marsh.example'), await news('hello@marsh.example', bulk)], [0, 1], 'how it looks');
  // (in answer to something of theirs)
  const q = await get(w, 'hello@marsh.example', { Subject: 'Boots', 'Message-ID': '<boots@lane.example>', ...bulk }), answer = { ...bulk, 'In-Reply-To': '<boots@lane.example>', Subject: 'Re: Boots' }; assert.equal(q.news, 1); assert.equal(await news('hello@marsh.example', answer), 1, 'they’ve said nothing there'); await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Re: Boots', text: 'Size 5', reply: q.id } }); assert.equal(await news('hello@marsh.example', { ...answer, Subject: 'Re: Boots ' + 1, References: '<boots@lane.example>' }), 0);
  // (what the address is for)
  await manner(w, 'shop@marsh.example', { sort: 'updates' }); await manner(w, 'hello@marsh.example', { sort: 'people' }); assert.deepEqual([await news('shop@marsh.example'), await news('shop@marsh.example', { ...answer, Subject: 'Re: Boots 2', References: '<boots@lane.example>' }), await news('hello@marsh.example', bulk)], [1, 1, 0]);
  // (what's been said of the sender)
  await run(w, "INSERT INTO senders (account, address, sort) VALUES ('acc_ada', 'maya@lane.example', 'people'), ('acc_ada', 'pat@lane.example', 'updates'), ('acc_tom', 'kit@lane.example', 'updates')"); assert.deepEqual([await news('shop@marsh.example', bulk), await news('hello@marsh.example', { From: 'Pat@Lane.example' }), await news('hello@marsh.example', { From: 'kit@lane.example' })], [0, 1, 0]);
});
test('sent to two of theirs, it’s People’s if either would have it so, in either order', async () => {
  const w = await homely(); await manner(w, 'shop@marsh.example', { sort: 'updates' }); for (const order of [['shop', 'hello'], ['hello', 'shop']]) { const Subject = order.join(' '), raw = eml({ Subject }); for (const x of order) await w.deliver(raw, `${x}@marsh.example`); assert.equal((await one(w, Subject)).news, 0, Subject); }
  // (seen already, so there's nothing to tell them: an open list still hears that it's moved)
  await manner(w, 'shop@marsh.example', { sort: 'updates', notify: 'all' }); const seen = eml({ Subject: 'Seen' }); await w.deliver(seen, 'shop@marsh.example'); w.jobs.length = 0; await w.deliver(seen, 'hello@marsh.example'); assert.deepEqual(w.jobs, [{ do: 'found', account: 'acc_ada', items: [], touched: [{ space: 'acc_ada', kind: 'mail' }] }]); w.jobs.length = 0; await w.deliver(seen, 'hello@marsh.example'); assert.deepEqual(w.jobs, []);
  await manner(w, 'hello@marsh.example', { sort: 'updates' }); const raw = eml({ Subject: 'Both' }); for (const x of ['hello', 'shop']) await w.deliver(raw, `${x}@marsh.example`); assert.equal((await one(w, 'Both')).news, 1);
});
test('stopped half way through saying it’s People’s after all, it’s said the next time', async () => {
  const w = await homely(), db = w.env.DB, raw = eml({ Subject: 'Halfway' }), was = console.error; await manner(w, 'shop@marsh.example', { sort: 'updates' }); await w.deliver(raw, 'shop@marsh.example');
  w.env.DB = { prepare: (s: string) => { if (s.startsWith('UPDATE messages SET came')) throw new Error('down'); return db.prepare(s); }, batch: db.batch.bind(db) } as unknown as D1Database; console.error = () => {}; try { await w.deliver(raw, 'hello@marsh.example'); } finally { console.error = was; w.env.DB = db; }
  await waiting(w.env, Date.now() + 6 * MIN); const m = await one(w, 'Halfway'); assert.deepEqual([m.came, m.also, m.news], ['hello@marsh.example', '["shop@marsh.example"]', 0]);
});
test('whether it’s from who it says is kept with it', async () => {
  const w = await homely(), at = async (r: string | null) => (await get(w, 'hello@marsh.example', r ? { 'Authentication-Results': r } : {})).proved; assert.deepEqual([await at(proved('lane.example')), await at(null), await at('mx.cloudflare.net; dmarc=fail header.from=lane.example policy.dmarc=none')], [1, 0, 0]);
});

/* ---- answering ---- */
test('an answer goes from the address the message came to, with that address’s name and signature', async () => {
  const w = await homely(); await manner(w, 'hello@marsh.example', { name: 'Ada at Marsh', signature: 'Marsh & Co', main: 1 }); await manner(w, 'shop@marsh.example', { name: 'The shop', signature: 'Open 9 to 5' }); await run(w, "INSERT INTO settings (account, signature) VALUES ('acc_ada', 'Ada Marsh, for everything')");
  const send = async (body: object) => { const { id } = await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Re', text: 'Yes', ...body } }); await tick(w.env, soon()); const m = w.sent.at(-1)!, from = m.from as { email: string; name: string }; return { id, said: [from.email, from.name, ['Marsh & Co', 'Open 9 to 5', 'for everything'].filter((x) => m.text.includes(x)).join()] }; };
  const shop = await get(w, 'shop+boots@marsh.example'), first = await send({ reply: shop.id }); assert.deepEqual(first.said, ['shop@marsh.example', 'The shop', 'Open 9 to 5']);
  assert.deepEqual((await send({ reply: first.id })).said, ['shop@marsh.example', 'The shop', 'Open 9 to 5'], 'and so does another after it'); assert.deepEqual((await send({ reply: shop.id, from: 'hello@marsh.example' })).said[0], 'hello@marsh.example', 'unless they choose');
  assert.deepEqual((await send({ reply: (await get(w, 'ada@me.inflite.ai')).id })).said, ['ada@me.inflite.ai', 'Ada Marsh', 'for everything'], 'with none of its own, the one for every address');
  const early = await get(w, 'ada@me.inflite.ai'); await run(w, 'UPDATE messages SET came = NULL WHERE id = ?1', early.id); assert.equal((await send({ reply: early.id })).said[0], 'ada@me.inflite.ai', 'one from before it was kept came to the only one there was');
  assert.deepEqual((await send({ reply: (await get(w, 'never.made@marsh.example')).id })).said[0], 'hello@marsh.example', 'to one they never made: their main one'); assert.equal((await send({})).said[0], 'hello@marsh.example'); await run(w, "DELETE FROM home_addresses WHERE address = 'shop@marsh.example'"); assert.equal((await send({ reply: shop.id })).said[0], 'hello@marsh.example', 'and to one that isn’t theirs any more');
  const r = await w.t.call(w.tom, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'x', text: 'x', from: 'hello@marsh.example' } }); assert.ok(!r.ok && r.error.message === 'That isn’t one of your addresses.');
});

/* ---- moved here ---- */
test('while mail’s on its way here, or back, nobody’s turned away, whatever address they wrote to', async () => {
  const w = await homely('away', { HOME_DOMAIN: HOME }), said = () => w.deliver(eml(), 'nobody@marsh.example'); assert.match((await said())!, /doesn’t exist/);
  for (const state of ['copied', 'switching', 'going back', 'back']) { await run(w, "INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'mail', ?1, 1) ON CONFLICT (account, area) DO UPDATE SET state = ?1", state); assert.ok(!await said(), state); } await run(w, "UPDATE crossings SET state = 'on'"); assert.match((await said())!, /doesn’t exist/);
});
test('the first message to come straight here after the move is noted, once, and nothing else is', async () => {
  const w = await homely('keep', { HOME_DOMAIN: HOME }), direct = async () => (await rows(w, "SELECT direct FROM crossings WHERE account = 'acc_ada'"))[0]?.direct, go = (state: string) => run(w, "INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'mail', ?1, 1) ON CONFLICT (account, area) DO UPDATE SET state = ?1", state), now = Date.now();
  await get(w, 'hello@marsh.example'); for (const state of ['copied', 'going back', 'back']) { await go(state); await get(w, 'hello@marsh.example'); assert.equal(await direct(), null, state); }
  await go('on'); await get(w, 'ada@me.inflite.ai'); assert.equal(await direct(), null, 'at another domain'); await w.deliver(eml(), 'hello@marsh.example', 'x@lane.example', now); await w.deliver(eml(), 'hello@marsh.example', 'x@lane.example', now + MIN); assert.equal(await direct(), now);
});
test('one that can’t be stored isn’t said to have come', async () => { const w = await homely(); w.bucket.broken = true; let no = null as string | null; await assert.rejects(incoming(w.env, { from: 'x@lane.example', to: 'hello@marsh.example', rawSize: 3, raw: new Blob(['a: b']).stream(), setReject: (x) => { no = x; } }, Date.now())); assert.equal(no, null); });
