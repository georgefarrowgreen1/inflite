// How mail says it is: what's late, what couldn't go, and that its minute-by-minute work is being done. Never whose.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { testActor } from '@inflite/server/testing.ts'; import { healthy } from '../src/health.ts'; import { eml, world } from './fakes.ts';

const itself = testActor({ account: 'acc_inflite', via: 'system' }), NOW = Date.parse('2026-12-22T14:20:00Z'), MIN = 60e3;
const stage = async () => {
  const w = world(); await w.env.DB.prepare("INSERT INTO accounts (account, name, zone, looked) VALUES ('acc_ada', 'Ada Marsh', 'Europe/London', '2026-12-22'), ('acc_tom', 'Tom Reed', 'Europe/London', NULL)").run();
  let n = 0; const put = (o: { state: string; at?: number; leaves?: number | null; claimed?: number | null; mailbox?: string; account?: string }) => w.env.DB.prepare('INSERT INTO messages (account, id, thread, mailbox, state, at, leaves, claimed, subject) VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8)').bind(o.account ?? 'acc_ada', `msg_${++n}`, o.mailbox ?? 'inflite', o.state, o.at ?? NOW - MIN, o.leaves ?? null, o.claimed ?? null, 'Dinner on Friday').run();
  return { ...w, put, look: (now = NOW) => healthy(w.env, now), n: async (label: string, now = NOW) => (await healthy(w.env, now)).numbers.find((x) => x.label === label)?.n };
};
const bad = (h: Awaited<ReturnType<typeof healthy>>) => h.jobs!.filter((j) => !j.ok).map((j) => j.say);

test('all well: it says so, with numbers and times and nobody in them', async () => {
  const s = await stage(); await s.put({ state: 'sending', leaves: NOW + 5000 }); await s.put({ state: 'sent' }); const h = await s.look();
  assert.equal(h.ok, true); assert.deepEqual(h.jobs, [{ name: 'Sending mail', at: '2026-12-22T14:20:00.000Z', ok: true }, { name: 'Daily look through mail', at: '2026-12-22T00:00:00.000Z', ok: true }]);
  assert.deepEqual(h.numbers.slice(0, 3), [{ label: 'Messages on their way out', n: 1 }, { label: 'Messages that couldn’t be sent since yesterday', n: 0 }, { label: 'New messages waiting to be read in', n: 0 }]); assert.doesNotMatch(JSON.stringify(h), /acc_|Ada|Tom|Dinner|@/);
  assert.equal((await s.t.ok(itself, 'mail.health')).numbers.length, h.numbers.length); const r = await s.t.call(s.ada, 'mail.health'); assert.ok(!r.ok && r.error.code === 'not_found', 'nobody but InFlite may ask');
});
test('a message that should have gone isn’t well, and one that’s only waiting to be tried again is', async () => {
  const s = await stage(); await s.put({ state: 'sending', leaves: NOW - 4 * MIN }); await s.put({ state: 'sending', leaves: NOW + 3 * MIN }); assert.equal((await s.look()).ok, true);
  // (a connected mailbox's is live's to finish, which it's given a day for)
  await s.put({ state: 'sending', leaves: NOW - 60 * MIN, claimed: NOW - 59 * MIN, mailbox: 'imap_1' }); assert.equal((await s.look()).ok, true);
  await s.put({ state: 'sending', leaves: NOW - 40 * MIN }); let h = await s.look(); assert.equal(h.ok, false); assert.deepEqual(bad(h), ['A message should have gone by now, and hasn’t.']); assert.equal(h.numbers[0]!.n, 4);
  await s.put({ state: 'sending', leaves: NOW - 40 * MIN, claimed: NOW - 39 * MIN }); assert.deepEqual(bad(await s.look()), ['2 messages should have gone by now, and haven’t.']);
});
test('what couldn’t be sent is counted for a day, everyone’s, and is no fault of its own', async () => {
  const s = await stage(); await s.put({ state: 'failed' }); await s.put({ state: 'failed', account: 'acc_tom' }); await s.put({ state: 'failed', at: NOW - 25 * 60 * MIN }); assert.equal(await s.n('Messages that couldn’t be sent since yesterday'), 2); assert.equal((await s.look()).ok, true);
});
test('new mail that can’t be read in shows, and so does a store that isn’t answering', async () => {
  const s = await stage(); await s.env.MAIL.put('in/msg_1.eml', eml()); s.bucket.all.get('in/msg_1.eml')!.at = NOW - 20 * MIN; await s.env.MAIL.put('in/msg_2.eml', eml()); s.bucket.all.get('in/msg_2.eml')!.at = NOW - MIN; assert.equal(await s.n('New messages waiting to be read in'), 1, 'not one that’s just come'); assert.equal((await s.look()).ok, true);
  s.bucket.all.get('in/msg_1.eml')!.at = NOW - 90 * MIN; assert.deepEqual(bad(await s.look()), ['New mail has waited over an hour to be read in.']);
  // (one behind more than a hundred others is still seen)
  const many = await stage(); for (let i = 0; i < 150; i++) { const key = `in/msg_${String(i).padStart(3, '0')}.eml`; await many.env.MAIL.put(key, 'x'); many.bucket.all.get(key)!.at = NOW - (i === 149 ? 90 : 20) * MIN; } assert.equal(await many.n('New messages waiting to be read in'), 150); assert.equal((await many.look()).ok, false);
  const was = console.error; console.error = () => {}; s.env.MAIL.list = async () => { throw new Error('storage is down'); }; const h = await s.look(); console.error = was; assert.equal(h.ok, false); assert.deepEqual(bad(h), ['Where messages are kept isn’t answering.']); assert.equal(h.numbers.length, 2);
});
test('the daily look not done by one in the morning says the timer has stopped; just after midnight it doesn’t', async () => {
  const s = await stage(); assert.equal((await s.look(Date.parse('2026-12-23T00:20:00Z'))).ok, true); const h = await s.look(Date.parse('2026-12-23T01:10:00Z')); assert.equal(h.ok, false); assert.deepEqual(bad(h), ['The daily look through mail hasn’t run today.']);
  const none = world(); assert.deepEqual((await healthy(none.env, NOW)).jobs!.map((j) => j.name), ['Sending mail'], 'with nobody here there’s nothing to look through');
});
test('a database over half full is said before it’s full', async () => {
  const s = await stage(), all = s.env.DB.batch.bind(s.env.DB); let size = 3.2e6; s.env.DB.batch = (async (x: D1PreparedStatement[]) => (await all(x)).map((r) => ({ ...r, meta: { ...r.meta, size_after: size } }))) as typeof s.env.DB.batch;
  assert.equal(await s.n('Size of its database, in MB'), 3); assert.equal((await s.look()).ok, true); size = 5.1e9; assert.deepEqual(bad(await s.look()), ['The database for mail is over half full.']);
});
