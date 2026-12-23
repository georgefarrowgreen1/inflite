// Who mail comes from: what's decided about a sender, what a conversation says of them, whose pictures show, and whom this
// person writes to.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { BodyOf, Reply } from '@inflite/contract';
import { aboutOf, pictured, placed, writesTo, wrote } from '../src/senders.ts'; import type { Row } from '../src/env.ts'; import { eml, world, type World } from './fakes.ts';
const run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run(), rows = async (w: World, sql: string, ...v: unknown[]) => (await w.env.DB.prepare(sql).bind(...v).all<Record<string, unknown>>()).results;
const no = async (p: Promise<Reply>) => { const r = await p; assert.ok(!r.ok, 'it was allowed'); return r.error; }, ZARA = 'news@zara.example', MAYA = 'maya@lane.example';
const start = async () => { const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom' } }); return w; };
const decide = async (w: World, body: BodyOf<'mail.sender'>, a = w.ada) => (await w.t.ok(a, 'mail.sender', { body })).before, known = async (w: World, decided = false, a = w.ada) => (await w.t.ok(a, 'mail.known', { query: decided ? { decided: '1' } : {} })).people;
/** One comes, to Ada's InFlite address, as it's kept from this version on: which address, and whether it's proved. Where it belongs is still to be said. */
async function comes(w: World, Subject: string, o: { from?: string; list?: boolean; proved?: boolean; came?: string | null; at?: number; reply?: string; read?: boolean } = {}) {
  await w.deliver(eml({ From: o.from ?? `Zara <${ZARA}>`, Subject, ...(o.list === false ? {} : { 'List-Id': '<news.zara.example>' }), ...(o.reply ? { 'In-Reply-To': `<${o.reply}>` } : {}) }), 'ada@me.inflite.ai'); const m = (await rows(w, "SELECT id, thread FROM messages WHERE subject = ?1 AND state = 'received' ORDER BY at DESC", Subject))[0] as { id: string; thread: string };
  await run(w, 'UPDATE messages SET came = ?2, proved = ?3, at = coalesce(?4, at), unread = ?5, news = NULL WHERE id = ?1', m.id, o.came === undefined ? 'ada@me.inflite.ai' : o.came, o.proved === undefined ? null : Number(o.proved), o.at ?? null, Number(!o.read)); return m;
}
const news = async (w: World) => Object.fromEntries((await rows(w, "SELECT subject, news FROM messages WHERE state = 'received'")).map((r) => [r.subject, r.news]));

/* ---- People and Updates ---- */
test('where a message belongs: its sender’s, then its address’s, then a person’s if it answers them, then what it is', async () => {
  const w = await start(), put = async (id: string) => { await placed(w.env.DB, 'acc_ada', { id }).run(); }, a = await comes(w, 'list'), b = await comes(w, 'person', { from: `Maya <${MAYA}>`, list: false }); await put(a.id); assert.equal((await news(w)).person, null, 'one, and only that one'); await put(b.id); assert.deepEqual(await news(w), { list: 1, person: 0 });
  // (a list they've written to: what answers them is a person's, and what came before that is as it was)
  const { id } = await w.t.ok(w.ada, 'mail.send', { body: { to: [ZARA], subject: 'Re: list', text: 'Where’s my order?', reply: a.id } }); await run(w, "UPDATE messages SET state = 'sent', message_id = 'mine@me.inflite.ai', at = at + 1000 WHERE id = ?1", id);
  const c = await comes(w, 'Re: list', { at: Date.now() + 5000, reply: 'mine@me.inflite.ai' }); assert.equal(c.thread, a.thread); await put(c.id); await put(a.id); assert.deepEqual(await news(w), { list: 1, person: 0, 'Re: list': 0 });
  await w.t.ok(w.ada, 'mail.address.set', { body: { address: 'ada@me.inflite.ai', sort: 'updates' } }); assert.deepEqual(await news(w), { list: 1, person: 1, 'Re: list': 1 }, 'the address they gave for that'); await decide(w, { address: MAYA, sort: 'people' }); assert.equal((await news(w)).person, 0, 'but what they’ve said of someone comes first');
});
test('deciding about a sender moves all that’s come from them, and taking it back puts each where it was', async () => {
  const w = await start(); for (const s of ['one', 'two']) await placed(w.env.DB, 'acc_ada', { id: (await comes(w, s)).id }).run(); await comes(w, 'before', { came: null }); await comes(w, 'other', { from: `Maya <${MAYA}>` }); const was = await news(w); assert.deepEqual(was, { one: 1, two: 1, before: null, other: null });
  assert.deepEqual(await decide(w, { address: ' News@Zara.example', sort: 'people' }), { sort: null, pictures: false, unwanted: false }); assert.deepEqual(await news(w), { one: 0, two: 0, before: 0, other: null }); assert.equal((await decide(w, { address: ZARA, sort: 'updates' })).sort, 'people'); assert.deepEqual(await news(w), { one: 1, two: 1, before: 1, other: null });
  await decide(w, { address: ZARA, sort: null }); assert.deepEqual(await news(w), was); assert.deepEqual(await rows(w, 'SELECT * FROM senders'), [], 'nothing’s kept of someone nothing’s decided about');
});
test('one asked for again puts right what’s here, as two choices at once may have left some behind', async () => {
  const w = await start(); await comes(w, 'one'); await decide(w, { address: ZARA, sort: 'people' }); await run(w, 'UPDATE messages SET news = 1'); await decide(w, { address: ZARA, sort: 'people' }); assert.equal((await news(w)).one, 0);
  const at = 'ada@me.inflite.ai', set = () => w.t.ok(w.ada, 'mail.address.set', { body: { address: at, sort: 'updates' } }); await decide(w, { address: ZARA, sort: null }); await set(); await run(w, 'UPDATE messages SET news = 0'); await set(); assert.equal((await news(w)).one, 1);
});
test('what answers a request to stop isn’t from someone they’ve written to', async () => {
  const w = await start(), { id } = await w.t.ok(w.ada, 'mail.send', { body: { id: 'ask_12345678', to: ['stop@zara.example'], subject: 'Unsubscribe', text: 'Please unsubscribe me.' } }); await run(w, "UPDATE messages SET state = 'sent', message_id = 'mine@me.inflite.ai' WHERE id = ?1", id);
  const m = await comes(w, 'Re: Unsubscribe', { from: 'stop@zara.example', at: Date.now() + 5000, reply: 'mine@me.inflite.ai' }); assert.equal(m.thread, (await rows(w, 'SELECT thread FROM messages WHERE id = ?1', id))[0]!.thread); await placed(w.env.DB, 'acc_ada', { id: m.id }).run(); assert.equal((await news(w))['Re: Unsubscribe'], 1);
});
test('what one person decides is theirs alone', async () => {
  const w = await start(); const m = await comes(w, 'one', { proved: true }); await decide(w, { address: ZARA, sort: 'people', unwanted: true }, w.tom); assert.deepEqual([(await news(w)).one, await known(w, true), (await aboutOf(w.env, 'acc_ada', m.thread))!.sort], [null, [], null]); assert.equal((await known(w, true, w.tom)).length, 1); assert.equal(await aboutOf(w.env, 'acc_tom', m.thread), null);
});

/* ---- pictures ---- */
const shows = async (w: World) => { const all = await rows(w, 'SELECT * FROM messages ORDER BY subject') as unknown as Row[], yes = await pictured(w.env.DB, 'acc_ada', all); return all.filter((m) => yes.has(m.id)).map((m) => m.subject); };
test('pictures always shown for someone aren’t shown for a message only claiming to be from them', async () => {
  const w = await start(); await comes(w, 'a real', { proved: true }); await comes(w, 'b claims', { proved: false }); await comes(w, 'c who knows'); await comes(w, 'd other', { from: `Maya <${MAYA}>`, proved: true }); assert.deepEqual(await shows(w), []);
  assert.equal((await decide(w, { address: ZARA, pictures: true })).pictures, false); assert.deepEqual(await shows(w), ['a real']); assert.equal((await decide(w, { address: ZARA, pictures: false })).pictures, true); assert.deepEqual(await shows(w), []);
});
test('they can’t be always shown for someone InFlite has never been sure of', async () => {
  const w = await start(); await comes(w, 'claims', { proved: false }); const e = await no(w.t.call(w.ada, 'mail.sender', { body: { address: ZARA, pictures: true, sort: 'people' } })); assert.deepEqual([e.code, e.field], ['cannot', 'pictures']); assert.match(e.message, /can’t be sure/); assert.deepEqual([await known(w, true), (await news(w)).claims], [[], null], 'and none of it’s done');
});
test('put back out of Spam, what was decided about pictures holds, though the message that proved it has gone', async () => {
  const w = await start(); await comes(w, 'one', { proved: true }); const was = { sort: null, pictures: true }; await decide(w, { address: ZARA, ...was }); await decide(w, { address: ZARA, unwanted: true }); await run(w, 'DELETE FROM messages'); await decide(w, { address: ZARA, ...was, unwanted: false }); assert.deepEqual((await known(w, true)).map((p) => [p.address, p.pictures, p.unwanted]), [[ZARA, true, false]]);
});
test('sent to Spam, someone’s pictures aren’t shown any more, whichever way they were sent there; put back, it’s as it was', async () => {
  const w = await start(), m = await comes(w, 'one', { proved: true }); await decide(w, { address: ZARA, pictures: true }); assert.deepEqual(await decide(w, { address: ZARA, unwanted: true }), { sort: null, pictures: true, unwanted: false }); assert.deepEqual(await shows(w), []); assert.deepEqual((await known(w, true)).map((p) => [p.address, p.pictures, p.unwanted]), [[ZARA, false, true]]);
  assert.equal((await decide(w, { address: ZARA, unwanted: false })).unwanted, true); assert.deepEqual(await shows(w), ['one']); await w.t.ok(w.ada, 'mail.change', { params: { id: m.thread }, body: { box: 'spam' } }); assert.deepEqual(await shows(w), []); assert.equal((await aboutOf(w.env, 'acc_ada', m.thread))!.pictures, false);
});

/* ---- Spam from now on ---- */
test('someone unwanted goes to Spam from now on, and what’s here already stays where it is', async () => {
  const w = await start(); await comes(w, 'before'); await decide(w, { address: ZARA, unwanted: true }); await decide(w, { address: ZARA, unwanted: true }); await comes(w, 'after'); const at = async () => Object.fromEntries((await rows(w, 'SELECT m.subject, t.box FROM messages m JOIN threads t ON t.id = m.thread')).map((r) => [r.subject, r.box])); assert.deepEqual(await at(), { before: 'inbox', after: 'spam' });
  await decide(w, { address: ZARA, unwanted: false }); await comes(w, 'later'); assert.equal((await at()).later, 'inbox'); assert.deepEqual(await known(w, true), []);
});
test('their own addresses are never unwanted, nor any other on their domain; and what isn’t an address is refused', async () => {
  const w = await start(); await run(w, "INSERT INTO domains (domain, account, at) VALUES ('marsh.example', 'acc_ada', 1)"); await w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on' } });
  for (const address of ['ada@me.inflite.ai', 'ADA@post.example', 'anything@marsh.example']) assert.equal((await no(w.t.call(w.ada, 'mail.sender', { body: { address, unwanted: true } }))).field, 'unwanted', address); assert.deepEqual(await rows(w, 'SELECT * FROM unwanted'), []); assert.equal((await decide(w, { address: 'ada@me.inflite.ai', unwanted: true }, w.tom)).unwanted, false, 'someone else’s may be');
  for (const address of ['nobody', 'a b@c.example', '@@@']) assert.equal((await no(w.t.call(w.ada, 'mail.sender', { body: { address, sort: 'people' } }))).code, 'bad_request', address);
});

/* ---- who a conversation is from ---- */
test('a conversation says who it’s from, what’s decided about them, and whether InFlite can be sure', async () => {
  const w = await start(), m = await comes(w, 'one', { proved: true }), of = async (id = m.thread) => (await w.t.ok(w.ada, 'mail.thread', { params: { id } })).about; assert.deepEqual(await of(), { address: ZARA, name: 'Zara', sort: null, pictures: false, sure: true, stop: null }); await decide(w, { address: ZARA, sort: 'updates', pictures: true }); assert.deepEqual(await of(), { address: ZARA, name: 'Zara', sort: 'updates', pictures: true, sure: true, stop: null });
  for (const [i, proved] of [false, undefined].entries()) assert.equal((await of((await comes(w, `unsure ${i}`, { proved })).thread))!.sure, false);
});
test('it’s whoever wrote last besides them, and nobody when nobody else has', async () => {
  const w = await start(), own = await comes(w, 'to myself', { from: 'Ada <ada@me.inflite.ai>', list: false }); assert.equal(await aboutOf(w.env, 'acc_ada', own.thread), null); const { id } = await w.t.ok(w.ada, 'mail.send', { body: { to: [MAYA], subject: 'Lunch?', text: 'Friday?' } }), sent = (await rows(w, 'SELECT thread FROM messages WHERE id = ?1', id))[0] as { thread: string }; assert.equal((await w.t.ok(w.ada, 'mail.thread', { params: { id: sent.thread } })).about, null);
  await run(w, "UPDATE messages SET state = 'sent', message_id = 'mine@me.inflite.ai' WHERE id = ?1", id); const T = Date.now(); for (const [i, from] of [`Maya <${MAYA}>`, 'Tom <tom@reed.example>', 'Ada <ada@me.inflite.ai>'].entries()) assert.equal((await comes(w, `${'Re: '.repeat(i + 1)}Lunch?`, { from, list: false, reply: 'mine@me.inflite.ai', at: T + 1000 * (i + 1) })).thread, sent.thread); assert.equal((await aboutOf(w.env, 'acc_ada', sent.thread))!.address, 'tom@reed.example', 'not the note they sent themselves since');
  assert.equal(await aboutOf(w.env, 'acc_ada', 'thr_gone'), null); const d = await w.t.ok(w.ada, 'mail.draft', { params: { id: 'msg_draft1' }, body: { to: [MAYA], text: 'Hi', subject: '' } }); assert.equal((await w.t.ok(w.ada, 'mail.thread', { params: { id: d.id } })).about, null);
});
test('how many of their last six were opened, leaving out the one that’s being opened now', async () => {
  const w = await start(), T = Date.now(), first = await comes(w, 'n0', { at: T }); assert.equal('opened' in (await aboutOf(w.env, 'acc_ada', first.thread))!, false, 'there’s nothing to go by'); for (let i = 1; i <= 9; i++) await comes(w, `n${i}`, { at: T - i * 1000, read: i === 2 || i > 6 }); const of = async () => (await aboutOf(w.env, 'acc_ada', first.thread))!.opened; assert.deepEqual(await of(), { of: 6, read: 1 });
  await w.t.ok(w.ada, 'mail.change', { params: { id: first.thread }, body: { unread: false } }); assert.deepEqual(await of(), { of: 6, read: 1 }, 'opening it doesn’t change what it says');
});

/* ---- whom they write to ---- */
const writes = async (w: World, to: string[], o: { at?: number; cc?: string[]; bcc?: string[]; id?: string; subject?: string } = {}) => { const { id } = await w.t.ok(w.ada, 'mail.send', { body: { to, cc: o.cc ?? [], bcc: o.bcc ?? [], subject: o.subject ?? 'Hello', text: 'Hi', ...(o.id ? { id: o.id } : {}) } }); await run(w, "UPDATE messages SET state = 'sent', at = coalesce(?2, at) WHERE id = ?1", id, o.at ?? null); return id; };
test('whom a message went to is remembered once it’s gone, lately first, though it’s deleted since', async () => {
  const w = await start(), T = Date.now(), gone = async (id: string) => { await wrote(w.env.DB, 'acc_ada', id).run(); }; await gone(await writes(w, [MAYA], { at: T - 5000, cc: ['tom@reed.example'] })); await gone(await writes(w, ['tom@reed.example'], { at: T, bcc: ['priya@home.example'] }));
  assert.deepEqual(await rows(w, 'SELECT address, used, last FROM senders ORDER BY address'), [{ address: MAYA, used: 1, last: T - 5000 }, { address: 'priya@home.example', used: 1, last: T }, { address: 'tom@reed.example', used: 2, last: T }]);
  const who = ['priya@home.example', 'tom@reed.example', MAYA]; assert.deepEqual((await known(w)).map((p) => p.address), who); await run(w, 'DELETE FROM messages'); assert.deepEqual((await known(w)).map((p) => p.address), who); assert.deepEqual(await known(w, true), [], 'nothing’s been decided about them'); assert.deepEqual(await known(w, false, w.tom), []);
});
test('so is everyone written to before that was kept, or from another mail app, by what’s still in Sent', async () => {
  const w = await start(), T = Date.now(); await writes(w, [MAYA], { at: T }); await writes(w, ['old@friend.example'], { at: T - 9000 }); await w.t.ok(w.ada, 'mail.send', { body: { to: ['not-yet@gone.example'], subject: 'Going', text: 'Hi' } }); await comes(w, 'one'); assert.deepEqual((await known(w)).map((p) => p.address), [MAYA, 'old@friend.example']);
  assert.deepEqual([await writesTo(w.env.DB, 'acc_ada', 'MAYA@lane.example'), await writesTo(w.env.DB, 'acc_ada', ZARA), await writesTo(w.env.DB, 'acc_ada', 'not-yet@gone.example'), await writesTo(w.env.DB, 'acc_tom', MAYA)], [true, false, false, false]); await run(w, "INSERT INTO senders (account, address, used) VALUES ('acc_ada', ?1, 3)", ZARA); assert.equal(await writesTo(w.env.DB, 'acc_ada', ZARA), true);
});
test('asking a list to stop isn’t writing to someone', async () => { const w = await start(), id = await writes(w, ['stop@zara.example'], { id: 'ask_12345678' }); await wrote(w.env.DB, 'acc_ada', id).run(); assert.deepEqual([await rows(w, 'SELECT * FROM senders'), await known(w), await writesTo(w.env.DB, 'acc_ada', 'stop@zara.example')], [[], [], false]); });
test('each has the name they use themselves, never one from a message that isn’t theirs', async () => {
  const w = await start(); await writes(w, [MAYA, 'tom@reed.example']); await comes(w, 'real', { from: `Maya Lane <${MAYA}>`, at: Date.now() - 5000 }); const f = await comes(w, 'forged', { from: `Your Bank <${MAYA}>` }); await run(w, 'UPDATE messages SET doubt = 1 WHERE id = ?1', f.id); assert.deepEqual((await known(w)).map((p) => [p.address, p.name]), [[MAYA, 'Maya Lane'], ['tom@reed.example', '']]);
  await decide(w, { address: MAYA, sort: 'people' }); await run(w, "DELETE FROM messages WHERE state = 'received'"); assert.deepEqual((await known(w, true)).map((p) => p.name), ['Maya Lane'], 'remembered when they were decided about');
});
test('those decided about are all there, Spam’s among them, and no more than five hundred', async () => {
  const w = await start(); await comes(w, 'one', { proved: true }); await decide(w, { address: ZARA, sort: 'updates', pictures: true }); await decide(w, { address: MAYA, unwanted: true }); await writes(w, ['tom@reed.example']); assert.deepEqual(await known(w, true), [{ address: ZARA, name: 'Zara', sort: 'updates', pictures: true, unwanted: false }, { address: MAYA, name: '', sort: null, pictures: false, unwanted: true }]);
  await decide(w, { address: 'zoe@reed.example', sort: 'people' }); for (let i = 0; i < 510; i++) await run(w, "INSERT INTO unwanted (account, address, at) VALUES ('acc_ada', ?1, 1)", `s${i}@spam.example`); const all = await known(w, true); assert.equal(all.length, 500); assert.deepEqual(all.slice(0, 2).map((p) => p.address), [ZARA, 'zoe@reed.example'], 'those sent to Spam never crowd out the rest');
});
