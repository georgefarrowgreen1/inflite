// Whether what someone was to be told of their mail, and wasn't yet, is still so: asked as it's about to be told.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eml, world, type World } from './fakes.ts';
import { tick } from '../src/timer.ts';

const start = async () => { const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom.reed' } }); return w; };
/** What came, by the tag they're to be told of it under. */
const came = async (w: World, o: Record<string, string | null> = {}) => { w.jobs.length = 0; await w.env.DB.prepare("INSERT OR IGNORE INTO senders (account, address, known) VALUES ('acc_ada', 'maya@lane.example', 1)").run(); assert.equal(await w.deliver(eml(o), 'ada@inflite.ai', 'maya@lane.example'), null); const tag = w.jobs.flatMap((j) => 'tell' in j ? j.tell ?? [] : [])[0]?.tag; assert.ok(tag); return tag; };
const over = async (w: World, tags: string[], a = w.ada) => (await w.t.ok({ ...a, via: 'system' }, 'mail.still', { body: { tags } })).over;

test('a letter is told of while it’s unread, and not once it’s read, or it’s in the Bin or Spam, or it has gone', async () => {
  const w = await start(), [read, bin, spam, gone, stays, away] = [await came(w, { Subject: 'One' }), await came(w, { Subject: 'Two' }), await came(w, { Subject: 'Three' }), await came(w, { Subject: 'Four' }), await came(w, { Subject: 'Five' }), await came(w, { Subject: 'Six' })] as const, all = [read, bin, spam, gone, stays, away]; assert.deepEqual(await over(w, all), []);
  await w.t.ok(w.ada, 'mail.change', { params: { id: read }, body: { unread: false } }); for (const [id, box] of [[bin, 'bin'], [spam, 'spam'], [gone, 'bin'], [away, 'archive']] as const) await w.t.ok(w.ada, 'mail.change', { params: { id }, body: { box } }); await w.t.ok(w.ada, 'mail.erase', { params: { id: gone } });
  assert.deepEqual((await over(w, all)).sort(), [read, bin, spam, gone].sort()); assert.deepEqual(await over(w, []), []);
});
test('another letter in one that’s been read is news again', async () => {
  const w = await start(), tag = await came(w, { 'Message-ID': '<a@lane.example>', Subject: 'Dinner' }); await w.t.ok(w.ada, 'mail.change', { params: { id: tag }, body: { unread: false } }); assert.deepEqual(await over(w, [tag]), [tag]); assert.equal(await came(w, { 'In-Reply-To': '<a@lane.example>', Subject: 'Re: Dinner' }), tag); assert.deepEqual(await over(w, [tag]), []);
});
test('one of theirs that couldn’t be sent is told of until they’ve taken it up again', async () => {
  const w = await start(); w.mood.send = () => { throw Object.assign(new Error('no'), { code: 'E_RECIPIENT_SUPPRESSED' }); }; const { id } = await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Hello', text: 'Hi' } }); w.jobs.length = 0; await tick(w.env, Date.now() + 31_000); assert.equal(w.jobs.flatMap((j) => 'tell' in j ? j.tell ?? [] : [])[0]?.tag, id);
  assert.deepEqual(await over(w, [id]), []); await w.t.ok(w.ada, 'mail.unsend', { params: { id } }); assert.deepEqual(await over(w, [id]), [id]);
});
test('it’s only ever said of their own', async () => { const w = await start(), tag = await came(w); assert.deepEqual(await over(w, [tag], w.tom), [tag], 'as if there were none'); assert.deepEqual(await over(w, [tag]), []); });
