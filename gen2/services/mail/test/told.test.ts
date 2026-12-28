// What Mail tells someone's devices of: which messages are worth it, what kind each notice is, and nothing twice. When it
// comes, and whether at all, is live's to say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eml, world, type World, knowsMaya } from './fakes.ts';
import { DAY, HOUR, MIN } from '../src/env.ts';
import { tick } from '../src/timer.ts';

const run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run(), told = (w: World) => w.jobs.flatMap((j) => j.do === 'found' ? j.tell ?? [] : []), bulk = { 'List-Unsubscribe': '<https://news.example/stop>' };
const manner = (w: World, address: string, notify: string, sort: string | null = null) => run(w, 'INSERT OR REPLACE INTO manners (account, address, notify, sort) VALUES (?1, ?2, ?3, ?4)', 'acc_ada', address, notify, sort);
async function start() { const w = world(); await knowsMaya(w); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await run(w, "INSERT INTO domains VALUES ('marsh.example', 'acc_ada', 'keep', 1)"); await run(w, "INSERT INTO home_addresses VALUES ('hello@marsh.example', 'marsh.example', 'acc_ada', 1), ('shop@marsh.example', 'marsh.example', 'acc_ada', 2)"); return w; }
/** How many notices one message to these of her addresses makes. */
const tells = async (w: World, to: string[], h: Record<string, string> = {}) => { w.jobs.length = 0; const raw = eml(h); for (const x of to) await w.deliver(raw, x.includes('@') ? x : `${x}@marsh.example`); return told(w).length; };

test('each address says what’s worth telling of: people, everything or nothing', async () => {
  const w = await start(), both = async (to: string) => [await tells(w, [to]), await tells(w, [to], bulk)]; assert.deepEqual(await both('hello'), [1, 0], 'nothing said: people'); assert.deepEqual(await both('never.made'), [1, 0]);
  await manner(w, 'hello@marsh.example', 'all'); await manner(w, 'shop@marsh.example', 'none'); await manner(w, 'ada@inflite.ai', 'people'); assert.deepEqual([await both('hello'), await both('shop'), await both('ada@inflite.ai')], [[1, 1], [0, 0], [1, 0]]);
});
test('it’s where a message belongs that counts, not how it looks', async () => {
  const w = await start(); await manner(w, 'shop@marsh.example', 'people', 'updates'); assert.equal(await tells(w, ['shop']), 0); await run(w, "INSERT OR REPLACE INTO senders (account, address, sort) VALUES ('acc_ada', 'maya@lane.example', 'people')"); assert.equal(await tells(w, ['hello'], bulk), 1); await run(w, "UPDATE senders SET sort = 'updates'"); assert.equal(await tells(w, ['hello']), 0);
});
test('sent to two of theirs, they’re told once, if either would be told of it', async () => {
  const w = await start(); assert.equal(await tells(w, ['hello', 'shop']), 1); await manner(w, 'shop@marsh.example', 'none'); assert.deepEqual([await tells(w, ['shop', 'hello']), await tells(w, ['hello', 'shop']), await tells(w, ['shop', 'shop+x'])], [1, 1, 0]); await manner(w, 'shop@marsh.example', 'people', 'updates'); assert.deepEqual([await tells(w, ['shop', 'hello']), await tells(w, ['hello', 'shop']), await tells(w, ['shop', 'hello'], bulk)], [1, 1, 0]);
  // (read, or put away, in the moment between: they know of it)
  await manner(w, 'shop@marsh.example', 'none'); const raw = eml({ Subject: 'Seen' }); await w.deliver(raw, 'shop@marsh.example'); const { id } = (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads.find((t) => t.subject === 'Seen')!; await w.t.ok(w.ada, 'mail.change', { params: { id }, body: { unread: false } }); w.jobs.length = 0; await w.deliver(raw, 'hello@marsh.example'); assert.deepEqual(told(w), []);
});
test('what was never worth telling of still isn’t, whatever an address says', async () => {
  const w = await start(); await manner(w, 'hello@marsh.example', 'all'); await run(w, "INSERT INTO unwanted VALUES ('acc_ada', 'deals@loud.example', 1)"); assert.equal(await tells(w, ['hello'], { From: 'deals@loud.example' }), 0, 'spam'); assert.equal(await tells(w, ['hello'], { From: 'Ada <shop@marsh.example>' }), 0, 'from yourself');
  await w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on' } }); await manner(w, 'ada@post.example', 'all'); const by = async (uid: string, h: Record<string, string>, seen = false) => (await w.ingest(w.ada, eml(h), 'con_1', uid, seen)).after.tell?.length ?? 0; assert.deepEqual([await by('1', bulk), await by('2', {}, true), await by('3', { Date: new Date(Date.now() - 2 * DAY).toUTCString() })], [1, 0, 0], 'read there already, or days old');
});
test('every notice has its kind: only what comes at a time they chose is a reminder', async () => {
  const w = await start(), T = Date.now(), at = (t: number) => new Date(t).toISOString(), send = (body: object) => w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Plan', text: 'Hi', ...body } });
  await w.deliver(eml({ Subject: 'New' }), 'hello@marsh.example'); await w.t.ok(w.ada, 'mail.change', { params: { id: (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads[0]!.id }, body: { later: at(T + HOUR) } }); await send({ chase: at(T + HOUR), subject: 'Waiting' }); await tick(w.env, T + 40_000); w.mood.send = () => { throw Object.assign(new Error('no'), { code: 'E_DELIVERY_FAILED' }); }; await send({}); await tick(w.env, T + 2 * MIN); await tick(w.env, T + 2 * HOUR);
  assert.deepEqual(told(w).map((t) => [t.title.replace(/ from .*/, ''), t.body?.split(':')[0], t.kind]).sort(), [['Maya Lane', 'Back from Later', 'reminder'], ['Maya Lane', 'New', 'mail'], ['No answer yet', 'Waiting', 'reminder'], ['Your message wasn’t sent', 'It couldn’t be delivered. Check the addresses and try again.', 'mail']]); for (const t of told(w)) assert.ok(!('urgent' in t) && t.account === 'acc_ada' && t.url.startsWith('/people/mail/') && t.tag);
});
test('one from nobody can say who says so as it comes back too, and one that’s proved says nothing of it', async () => {
  const w = await start(), T = Date.now(); for (const [how, Subject] of [['fail', 'A quick question'], ['pass', 'The accounts']] as const) await w.deliver(eml({ 'Authentication-Results': `mx.cloudflare.net; dkim=${how} header.d=bank.example; dmarc=${how} header.from=bank.example; spf=${how}`, From: 'Your Bank <help@bank.example>', Subject }), 'hello@marsh.example');
  for (const t of (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads) await w.t.ok(w.ada, 'mail.change', { params: { id: t.id }, body: { later: new Date(T + HOUR).toISOString() } }); w.jobs.length = 0; await tick(w.env, T + 2 * HOUR); assert.deepEqual(told(w).map((t) => t.body).sort(), ['Back from Later: The accounts', 'Back from Later: Unverified: A quick question']);
});
