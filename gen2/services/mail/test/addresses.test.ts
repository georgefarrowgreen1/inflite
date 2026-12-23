// InFlite addresses while nobody can choose one, and those chosen at the old name, which nothing ever came to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eml, world, type World } from './fakes.ts';
import { tick } from '../src/timer.ts';

const OLD = 'ada@me.inflite.ai', soon = () => Date.now() + 31_000, SHUT = { CHOOSE_ADDRESS: undefined };
const no = async (r: Promise<{ ok: true } | { ok: false; error: { code: string; message: string } }>) => { const x = await r; assert.ok(!x.ok); return `${x.error.code}: ${x.error.message}`; };
/** Ada chose an address before the name changed. `was` is the version from then, and `w` this one, on the same database. */
const moved = async (o: Parameters<typeof world>[0] = SHUT) => { const was = world({ MAIL_DOMAIN: 'me.inflite.ai' }); await was.t.ok(was.ada, 'mail.claim', { body: { name: 'ada' } }); return { was, w: world({ DB: was.env.DB, MAIL: was.env.MAIL, ...o }) }; };
const connect = (w: World, id = 'con_1', address = 'ada@post.example') => w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id }, body: { address, name: 'Ada Marsh', state: 'on', host: 'imap.post.example' } });
const send = (w: World, body: object = {}) => w.t.call(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Hello', text: 'Hi', ...body } }), own = async (w: World) => (await w.t.ok(w.ada, 'mail.addresses')).addresses.map((a) => a.address);

test('nobody can choose an address until it’s opened, and the app is told', async () => {
  const w = world(SHUT); assert.match(await no(w.t.call(w.ada, 'mail.claim', { body: { name: 'ada' } })), /^cannot: InFlite addresses can’t be chosen yet\. You can connect a mailbox you have already, in Settings, under Connections\.$/);
  assert.equal(await w.env.DB.prepare('SELECT count(*) AS n FROM addresses').first('n'), 0); assert.deepEqual(await w.t.ok(w.ada, 'mail.addresses'), { addresses: [], domain: 'inflite.ai', choose: false }); assert.equal(await w.deliver(eml(), 'ada@inflite.ai'), 'This address doesn’t exist.');
  for (const v of ['', '0', 'no']) assert.equal((await world({ CHOOSE_ADDRESS: v }).t.ok(w.ada, 'mail.addresses')).choose, false, v); assert.equal((await world().t.ok(w.ada, 'mail.addresses')).choose, true);
});
test('neither site has it open, and each sends from a name that’s been set up', () => {
  const c = JSON.parse(readFileSync(join(import.meta.dirname, '../wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string>; env: { next: { vars: Record<string, string> } } };
  assert.deepEqual([c.vars, c.env.next.vars].map((v) => [v.MAIL_DOMAIN, v.CHOOSE_ADDRESS]), [['inflite.ai', undefined], ['home-next.inflite.ai', undefined]]);
});
test('a mailbox of their own is read and written from as before', async () => {
  const w = world(SHUT); assert.match(await no(send(w)), /^cannot: Connect a mailbox first, in Settings, under Connections\.$/); await connect(w); assert.deepEqual(await own(w), ['ada@post.example']);
  await w.ingest(w.ada, eml({ To: 'ada@post.example', Subject: 'From there' }), 'con_1', '1'); assert.deepEqual((await w.t.ok(w.ada, 'mail.list', { query: {} })).threads.map((t) => t.subject), ['From there']); assert.ok((await send(w)).ok); await tick(w.env, soon()); assert.ok(w.jobs.some((j) => j.do === 'send' && j.mailbox === 'con_1')); assert.equal(w.sent.length, 0);
});
test('an address from before the name changed isn’t shown, written to or sent from, and stays where it was', async () => {
  const { was, w } = await moved(), row = () => w.env.DB.prepare('SELECT * FROM addresses').all().then((r) => r.results), had = await row(); assert.deepEqual(await own(w), []);
  // (the same name at the new domain isn’t theirs by having had the old one: it could be anyone’s there)
  for (const to of ['ada@inflite.ai', 'a.d.a+shop@inflite.ai', OLD]) assert.equal(await w.deliver(eml({ To: to }), to), 'This address doesn’t exist.', to);
  assert.match(await no(send(w, { from: OLD })), /Connect a mailbox first/); assert.match(await no(send(w, { from: 'ada@inflite.ai' })), /isn’t one of your addresses/); assert.match(await no(w.t.call(w.ada, 'mail.claim', { body: { name: 'ada' } })), /can’t be chosen yet/);
  assert.deepEqual(await row(), had); assert.deepEqual(await own(was), [OLD], 'and the version before this still has it'); assert.equal(await was.deliver(eml({ To: OLD }), OLD), null);
  const all = await (await w.t.raw({ ...w.ada, via: 'system' }, 'mail.export')).json() as { addresses: { address: string }[] }; assert.ok(JSON.stringify(all.addresses).includes(OLD), 'it’s in their copy');
  await w.t.ok({ ...w.ada, via: 'system' }, 'mail.remove', { body: {} }); assert.deepEqual(await row(), []);
});
test('what they wrote from it is still there, and goes from the one address they have', async () => {
  const { was, w } = await moved(), id = 'msg_abcdefgh', words = { from: OLD, to: ['maya@lane.example'], subject: 'Begun', text: 'Half a thought' }; await was.t.ok(was.ada, 'mail.draft', { params: { id }, body: words });
  assert.deepEqual((await w.t.ok(w.ada, 'mail.list', { query: { box: 'drafts' } })).threads.map((t) => t.subject), ['Begun']); await connect(w); assert.ok((await send(w, { id, ...words })).ok); assert.equal((await w.t.ok(w.ada, 'mail.thread', { params: { id } })).messages[0]!.from.address, 'ada@post.example');
  await connect(w, 'con_2', 'ada@work.example'); assert.match(await no(send(w, words)), /isn’t one of your addresses/, 'with two, they say which'); assert.match(await no(send(w, { from: 'tom@reed.example' })), /isn’t one of your addresses/);
});
test('a message that was waiting to go from it says so, and never goes', async () => {
  const { was, w } = await moved(), { id } = await was.t.ok(was.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Hello', text: 'Hi' } }); await tick(w.env, soon()); assert.equal(w.sent.length, 0);
  const m = (await w.t.ok(w.ada, 'mail.thread', { params: { id } })).messages[0]!; assert.deepEqual([m.state, m.problem], ['failed', 'The address it was from doesn’t work. Open it, and send it from another.']); assert.equal((await w.t.ok(w.ada, 'mail.unsend', { params: { id } })).draft.text, 'Hi');
});
