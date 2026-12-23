// Mail's part of the Bin: what's in it, put back where it was, and removed for good, here and in the first generation's own Mail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
// @ts-expect-error Gen 1 has no types
import gen1Mail from '../../../../email/src/index.js';
import { testDb } from '@inflite/server/testing.ts';
import { Bucket, eml, world, type World } from './fakes.ts';
import { DAY, MIN } from '../src/env.ts';
import { flush } from '../src/send.ts';
import { tick } from '../src/timer.ts';

const start = async () => { const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom.reed' } }); return w; };
const get = (w: World, Subject: string, o: Record<string, string | null> = {}, to = 'ada@me.inflite.ai') => w.deliver(eml({ Subject, ...o }), to, 'x@lane.example');
const list = (w: World, box = 'bin', query: object = {}, a = w.ada) => w.t.ok(a, 'mail.list', { query: { box, ...query } }), names = async (w: World, box = 'bin', query: object = {}, a = w.ada) => (await list(w, box, query, a)).threads.map((t) => t.subject);
const idOf = async (w: World, subject: string, box = 'inbox', a = w.ada) => { const t = (await list(w, box, {}, a)).threads.find((x) => x.subject === subject); assert.ok(t, `${subject} is in ${box}`); return t.id; };
const change = (w: World, id: string, body: object, a = w.ada) => w.t.ok(a, 'mail.change', { params: { id }, body }), put = async (w: World, subject: string, box: string, from = 'inbox', a = w.ada) => { const id = await idOf(w, subject, from, a); await change(w, id, { box }, a); return id; };
const refused = async (p: Promise<{ ok: boolean; error?: { code: string; message: string } }>) => { const r = await p; return r.ok ? 'ok' : r.error!.code; };
/** What's done after answering. (A message waiting to be taken back is that too, and takes longer than there's need to wait) */
const done = (w: World) => Promise.race([w.t.settled(), new Promise((f) => setTimeout(f, 2000))]);
const erase = (w: World, id: string, a = w.ada) => w.t.call(a, 'mail.erase', { params: { id } }), empty = async (w: World, until = Date.now(), box = 'bin', a = w.ada) => { const r = await w.t.ok(a, 'mail.empty', { body: { box, until: new Date(until).toISOString() } }); await done(w); return r; };
const rows = async (w: World, sql: string) => (await w.env.DB.prepare(sql).all<Record<string, unknown>>()).results, left = async (w: World) => Object.fromEntries(await Promise.all(['threads', 'messages', 'files', 'words'].map(async (t) => [t, (await rows(w, `SELECT count(*) AS n FROM ${t}`))[0]!.n])));
/** It went in the Bin this long ago. */
const ago = (w: World, id: string, ms: number) => w.env.DB.prepare('UPDATE threads SET binned = binned - ?2 WHERE id = ?1').bind(id, ms).run();
/** The timer's own clock: the minute it does everything in. */
const tenth = (at = Date.now()) => Math.ceil(at / (10 * MIN)) * 10 * MIN;
const withFile = { 'Content-Type': 'multipart/mixed; boundary=m', body: '--m\nContent-Type: text/plain\n\nHere\n--m\nContent-Type: text/csv; name=a.csv\nContent-Disposition: attachment\n\n1,2\n--m--' };
const sent = async (w: World, subject: string, o: object = {}) => { const r = await w.t.ok(w.ada, 'mail.send', { body: { to: ['tom@reed.example'], subject, text: 'From me', ...o } }); await tick(w.env, Date.now() + 31_000); return r.id; };

/* ---- what's in it ---- */
test('what’s in the Bin is in the order it went there, and says when, where it was and how many there are', async () => {
  const w = await start(); for (const s of ['One', 'Two', 'Three', 'Junk', 'Put off']) await get(w, s); await sent(w, 'Mine'); const later = new Date(Date.now() + 2 * DAY).toISOString(), t0 = Date.now();
  await put(w, 'Two', 'archive'); await put(w, 'Junk', 'spam'); await change(w, await idOf(w, 'Put off'), { later });
  // (the oldest message goes last, so that the order can't be the messages' own)
  let n = 0; for (const [s, from] of [['Three', 'inbox'], ['Two', 'archive'], ['Junk', 'spam'], ['Put off', 'later'], ['Mine', 'sent'], ['One', 'inbox']] as const) await ago(w, await put(w, s, 'bin', from), (9 - n++) * MIN);
  const l = await list(w); assert.deepEqual(l.threads.map((t) => [t.subject, t.was]), [['One', 'inbox'], ['Mine', 'sent'], ['Put off', 'later'], ['Junk', 'spam'], ['Two', 'archive'], ['Three', 'inbox']]); assert.equal(l.count, 6);
  assert.ok(l.threads.every((t) => { const at = Date.parse(t.binned!); return at >= t0 - 9 * MIN && at <= Date.now(); })); assert.equal(l.threads[2]!.later, later, 'and until when, if that’s still to come');
  assert.equal((await list(w, 'bin', { q: 'two' })).count, 6, 'the count is of the Bin, not of what was looked for'); assert.equal((await list(w, 'inbox')).count, undefined); assert.equal((await list(w, 'bin', { mailbox: 'ada@me.inflite.ai' })).count, undefined, 'one address’s part of it isn’t all that would go'); assert.equal((await list(w, 'spam')).count, 0);
  const opened = (await w.t.ok(w.ada, 'mail.thread', { params: { id: l.threads[4]!.id } })).thread; assert.deepEqual([opened.was, opened.binned], ['archive', l.threads[4]!.binned], 'opened, it says the same');
});
test('page after page of it, nothing’s missed and nothing comes twice, even when many went at once', async () => {
  const w = await start(); for (let i = 0; i < 11; i++) await put(w, (await get(w, `N${i}`), `N${i}`), 'bin'); await w.env.DB.prepare('UPDATE threads SET binned = binned - binned % 60000').run();
  const seen: string[] = []; let cursor: string | null = null, pages = 0; do { const l: Awaited<ReturnType<typeof list>> = await list(w, 'bin', { limit: 4, ...(cursor ? { cursor } : {}) }); assert.equal(l.count, pages++ ? undefined : 11); seen.push(...l.threads.map((t) => t.subject)); cursor = l.next; } while (cursor); assert.deepEqual([seen.length, new Set(seen).size, pages], [11, 11, 3]);
});

/* ---- put back ---- */
test('put back, each is exactly where it was, and nowhere says it was ever gone', async () => {
  const w = await start(); for (const s of ['In', 'Filed', 'Junk', 'Put off']) await get(w, s); await sent(w, 'Mine'); await put(w, 'Filed', 'archive'); await put(w, 'Junk', 'spam'); const later = new Date(Date.now() + 2 * DAY).toISOString(); await change(w, await idOf(w, 'Put off'), { later });
  const boxes = ['inbox', 'archive', 'spam', 'later', 'sent'], was = await Promise.all(boxes.map((b) => names(w, b)));
  for (const [s, from, now] of [['In', 'inbox', 'inbox'], ['Filed', 'archive', 'archive'], ['Junk', 'spam', 'spam'], ['Put off', 'later', 'later'], ['Mine', 'sent', 'sent']] as const) {
    const id = await put(w, s, 'bin', from), r = await change(w, id, { box: 'back' }); assert.deepEqual([r.box, r.before.box, r.thread.was, r.thread.binned], [now, 'bin', undefined, undefined], s); if (s === 'Put off') assert.equal(r.thread.later, later);
    const again = await change(w, id, { box: 'back' }); assert.equal(again.box, now, 'asked twice, it stays there');
  }
  assert.deepEqual(await Promise.all(boxes.map((b) => names(w, b))), was); assert.deepEqual(await names(w), []); assert.deepEqual(await rows(w, 'SELECT id FROM threads WHERE was IS NOT NULL'), []);
  // (and to undo that)
  const id = await idOf(w, 'Put off', 'later'); await change(w, id, { box: 'bin' }); const back = await change(w, id, { box: 'back' }); await change(w, id, { box: back.before.box, later: back.before.later }); assert.deepEqual((await list(w)).threads.map((t) => [t.was, t.later]), [['later', later]]);
});
test('put off until a time that comes while it’s in the Bin: nobody’s told, and it goes back to the inbox', async () => {
  const w = await start(), now = Date.now(); await get(w, 'Renew the lease'); const id = await idOf(w, 'Renew the lease'); await change(w, id, { later: new Date(now + 60 * MIN).toISOString() }); await change(w, id, { box: 'bin' }); w.jobs.length = 0;
  await tick(w.env, now + 61 * MIN); assert.deepEqual(w.jobs.flatMap((j) => j.do === 'found' ? j.tell ?? [] : []), []); const [t] = (await list(w)).threads; assert.deepEqual([t!.was, t!.later], ['inbox', undefined]); assert.equal((await change(w, id, { box: 'back' })).box, 'inbox'); assert.deepEqual(await names(w, 'inbox'), ['Renew the lease']);
});
test('put back before its time, it still comes back from Later, with its notice', async () => { const w = await start(), now = Date.now(); await get(w, 'Lease'); const id = await idOf(w, 'Lease'); await change(w, id, { later: new Date(now + 60 * MIN).toISOString() }); await change(w, id, { box: 'bin' }); await change(w, id, { box: 'back' }); w.jobs.length = 0; await tick(w.env, now + 61 * MIN); assert.deepEqual(w.jobs.flatMap((j) => j.do === 'found' ? j.tell ?? [] : []).map((t) => t.body), ['Back from Later: Lease']); });
test('asked for in the inbox or Archive instead, that’s where it goes', async () => { const w = await start(); await get(w, 'A'); const id = await idOf(w, 'A'); await change(w, id, { later: new Date(Date.now() + DAY).toISOString() }); await change(w, id, { box: 'bin' }); const r = await change(w, id, { box: 'inbox' }); assert.deepEqual([r.box, r.thread.later], ['inbox', undefined]); await change(w, id, { box: 'bin' }); assert.equal((await change(w, id, { box: 'archive' })).box, 'archive'); });
test('one that went before it was kept where from goes to the inbox, or to Sent if it’s only yours', async () => {
  const w = await start(); await get(w, 'Old'); await sent(w, 'Mine'); const a = await put(w, 'Old', 'bin'), b = await put(w, 'Mine', 'bin', 'sent'); await w.env.DB.prepare('UPDATE threads SET was = NULL').run(); assert.deepEqual((await list(w)).threads.map((t) => t.was), [undefined, undefined], 'and doesn’t guess at it');
  assert.equal((await change(w, a, { box: 'back' })).box, 'inbox'); assert.equal((await change(w, b, { box: 'back' })).box, 'sent');
});
test('from Spam to the Bin and back, its sender is still unwanted; said not to be spam, they aren’t', async () => {
  const w = await start(), unwanted = async () => (await rows(w, 'SELECT address FROM unwanted')).map((r) => r.address); await get(w, 'Offer'); const id = await put(w, 'Offer', 'spam'); await change(w, id, { box: 'bin' }); await change(w, id, { box: 'back' }); assert.deepEqual([await names(w, 'spam'), await unwanted()], [['Offer'], ['maya@lane.example']]);
  await change(w, id, { box: 'bin' }); await change(w, id, { box: 'inbox' }); assert.deepEqual([await names(w, 'inbox'), await unwanted()], [['Offer'], []]);
});

/* ---- one at a time ---- */
test('removed for good, from the Bin or Spam alone: its words, files and original go, and nobody can bring it back', async () => {
  const w = await start(); await get(w, 'Goes', withFile); await get(w, 'Stays', withFile); await get(w, 'Junk'); const id = await idOf(w, 'Goes'), r = await erase(w, id); assert.ok(!r.ok && r.error.code === 'cannot'); assert.match(r.error.message, /Put it in the Bin first/); assert.equal((await names(w, 'inbox')).length, 3);
  await change(w, id, { box: 'bin' }); assert.equal(await refused(erase(w, id, w.tom)), 'not_found'); assert.equal(await refused(erase(w, id, { ...w.ada, via: 'token' })), 'not_allowed', 'nor may a key'); const had = w.bucket.all.size; assert.equal(await refused(erase(w, id)), 'ok'); await done(w); assert.equal(had - w.bucket.all.size, 3, 'the original, its words and its file');
  assert.deepEqual(await left(w), { threads: 2, messages: 2, files: 1, words: 2 }); assert.equal(await refused(erase(w, id)), 'not_found'); assert.equal(await refused(w.t.call(w.ada, 'mail.change', { params: { id }, body: { box: 'back' } })), 'not_found'); assert.equal(await refused(w.t.call(w.ada, 'mail.thread', { params: { id } })), 'not_found');
  assert.equal(await refused(erase(w, await put(w, 'Junk', 'spam'))), 'ok'); await done(w); assert.deepEqual([await names(w, 'spam'), await names(w), (await rows(w, 'SELECT address FROM unwanted')).length], [[], [], 1], 'its sender’s still unwanted'); assert.equal(await refused(erase(w, 'msg_nothing1')), 'not_found');
});
test('it’s gone at once, whatever becomes of what’s stored, and the timer finishes it', async () => {
  const w = await start(); await get(w, 'Goes'); const id = await put(w, 'Goes', 'bin'), del = w.bucket.delete.bind(w.bucket); w.bucket.delete = async () => { throw new Error('storage is down'); };
  assert.equal(await refused(erase(w, id)), 'ok'); await done(w); assert.equal((await left(w)).messages, 1, 'still to go'); const l = await list(w); assert.deepEqual([l.threads.length, l.count], [0, 0]); assert.deepEqual(await names(w, 'bin', { q: 'goes' }), []);
  for (const box of ['back', 'inbox'] as const) assert.equal(await refused(w.t.call(w.ada, 'mail.change', { params: { id }, body: { box } })), 'not_found'); assert.equal(await refused(w.t.call(w.ada, 'mail.thread', { params: { id } })), 'not_found'); assert.equal(await refused(erase(w, id)), 'not_found'); assert.equal((await empty(w)).count, 0);
  w.bucket.delete = del; await tick(w.env, tenth() + MIN); assert.deepEqual([await left(w), w.bucket.all.size], [{ threads: 0, messages: 0, files: 0, words: 0 }, 0]);
});
test('something in it that’s still being sent holds it back, and a draft answer to it is kept', async () => {
  const w = await start(); await get(w, 'Dinner'); await get(w, 'Other'); const id = await idOf(w, 'Dinner'), reply = (await w.t.ok(w.ada, 'mail.thread', { params: { id } })).messages[0]!.id; await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Re: Dinner', text: 'Yes', reply } }); await change(w, id, { box: 'bin' }); const other = await put(w, 'Other', 'bin');
  await w.t.ok(w.ada, 'mail.draft', { params: { id: 'msg_draft0001' }, body: { subject: 'Re: Other', text: 'Half', reply: other } });
  const r = await erase(w, id); assert.ok(!r.ok && r.error.code === 'cannot'); assert.match(r.error.message, /still being sent/); assert.equal((await list(w)).count, 1, 'nor is it counted'); assert.equal((await empty(w)).count, 1); assert.deepEqual(await names(w), ['Dinner']);
  await tick(w.env, Date.now() + 31_000); assert.equal(w.sent.length, 1); assert.equal((await empty(w)).count, 1); assert.deepEqual(await names(w, 'drafts'), ['Re: Other'].map(() => 'Other')); assert.equal((await w.t.ok(w.ada, 'mail.thread', { params: { id: 'msg_draft0001' } })).messages[0]!.text, 'Half');
});
test('an answer sent while the rest was on its way out is kept, in Sent', async () => {
  const w = await start(); await get(w, 'Dinner'); const id = await put(w, 'Dinner', 'bin'), reply = (await w.t.ok(w.ada, 'mail.thread', { params: { id } })).messages[0]!.id, del = w.bucket.delete.bind(w.bucket); w.bucket.delete = async () => { throw new Error('storage is down'); }; await empty(w); w.bucket.delete = del;
  const { id: mine } = await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Re: Dinner', text: 'Yes', reply } }); await tick(w.env, Date.now() + 5000); await tick(w.env, Date.now() + 31_000); assert.equal(w.sent.length, 1); assert.deepEqual([await names(w, 'sent'), await names(w)], [['Dinner'], []]); assert.deepEqual((await rows(w, 'SELECT id FROM messages')).map((m) => m.id), [mine]);
});
test('nor is one that had already left when the timer came to finish', async () => {
  const w = await start(); await get(w, 'Dinner'); const id = await put(w, 'Dinner', 'bin'), reply = (await w.t.ok(w.ada, 'mail.thread', { params: { id } })).messages[0]!.id, del = w.bucket.delete.bind(w.bucket); w.bucket.delete = async () => { throw new Error('storage is down'); }; await empty(w);
  const { id: mine } = await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Re: Dinner', text: 'Yes', reply } }); await flush(w.env, Date.now() + 31_000); assert.equal(w.sent.length, 1); assert.match(w.sent[0]!.headers!['In-Reply-To']!, /lane\.example/, 'and still an answer'); w.bucket.delete = del; await tick(w.env, Date.now() + 60_000);
  assert.deepEqual([await names(w, 'sent'), await names(w)], [['Dinner'], []]); assert.deepEqual((await rows(w, 'SELECT id FROM messages')).map((m) => m.id), [mine]);
});
test('mail that comes just as its conversation is binned, or removed for good, isn’t lost with it', async () => {
  for (const how of ['binned', 'removed', 'half removed']) {
    const w = await start(); await get(w, 'Dinner', { 'Message-ID': '<q@lane.example>' }); const id = await idOf(w, 'Dinner'), keep = w.bucket.put.bind(w.bucket), del = w.bucket.delete.bind(w.bucket); let once = true;
    // (what's stored of it is put away after its conversation is chosen, and before its row is written)
    w.bucket.put = async (key, v, o) => {
      if (once && key.includes('/raw/')) { once = false; await change(w, id, { box: 'bin' }); if (how === 'half removed') w.bucket.delete = async (k) => { if ([k].flat().some((x) => x.includes(id))) throw new Error('storage is down'); await del(k); }; if (how !== 'binned') { assert.equal(await refused(erase(w, id)), 'ok'); await w.t.settled(); } }
      return keep(key, v, o);
    };
    await get(w, 'Re: Dinner', { 'In-Reply-To': '<q@lane.example>', References: '<q@lane.example>' }); assert.equal(once, false); w.bucket.delete = del; await tick(w.env, Date.now());
    assert.deepEqual((await list(w, 'inbox')).threads.map((t) => t.count), [1], how); assert.equal((await list(w)).count, how === 'binned' ? 1 : 0); assert.equal(w.bucket.all.size, how === 'binned' ? 4 : 2, 'and only what’s wanted is stored');
  }
});

/* ---- all of it ---- */
test('emptied up to when it was looked at: what’s gone in since stays, and so does everyone else’s', async () => {
  const w = await start(); for (const s of ['One', 'Two', 'Since']) await get(w, s, withFile); await get(w, 'Tom’s', {}, 'tom.reed@me.inflite.ai'); await put(w, 'Tom’s', 'bin', 'inbox', w.tom); for (const s of ['One', 'Two', 'Since']) await ago(w, await put(w, s, 'bin'), s === 'Since' ? 0 : MIN); await get(w, 'Kept'); await put(w, (await get(w, 'Junk'), 'Junk'), 'spam');
  assert.deepEqual(await empty(w, Date.now() - 30_000), { count: 2, more: false, missing: [] }); assert.deepEqual([await names(w), await names(w, 'inbox'), await names(w, 'spam'), await names(w, 'bin', {}, w.tom)], [['Since'], ['Kept'], ['Junk'], ['Tom’s']]); assert.deepEqual(await left(w), { threads: 4, messages: 4, files: 1, words: 4 });
  assert.equal((await empty(w, Date.now() - 30_000)).count, 0, 'asked again, there’s no more to do'); assert.equal(await refused(w.t.call({ ...w.ada, role: 'guest' }, 'mail.empty', { body: { box: 'bin', until: new Date().toISOString() } })), 'not_allowed');
});
test('Spam is emptied the same way, by when each got there and not by the date it gives itself', async () => {
  const w = await start(); await get(w, 'First'); await put(w, 'First', 'spam'); await w.env.DB.prepare('UPDATE threads SET binned = NULL, at = at - 60000').run(); const looked = Date.now(); await new Promise((f) => setTimeout(f, 5));
  await get(w, 'Just come', { Date: new Date(looked - DAY).toUTCString() }); await get(w, 'Fine', { From: 'Tom <tom@reed.example>', Date: new Date(looked - DAY).toUTCString() }); assert.equal((await list(w, 'spam')).count, 2); await new Promise((f) => setTimeout(f, 5)); await put(w, 'Fine', 'spam');
  assert.equal((await empty(w, looked, 'spam')).count, 1); assert.deepEqual((await names(w, 'spam')).sort(), ['Fine', 'Just come']); assert.ok((await list(w, 'spam')).threads.every((t) => t.binned === undefined && t.was === undefined), 'only the Bin has days left'); assert.equal((await list(w)).count, 0);
});
test('hundreds at once, and everything of theirs goes', async () => {
  const w = await start(); await get(w, 'Kept'); const ids = Array.from({ length: 430 }, (_, i) => `msg_many${i}`), now = Date.now(); await w.env.DB.batch(ids.flatMap((id) => [w.env.DB.prepare("INSERT INTO threads (account, id, box, at, binned, last, lead, count) VALUES ('acc_ada', ?1, 'bin', ?2, ?2, ?1, ?1, 1)").bind(id, now), w.env.DB.prepare("INSERT INTO messages (account, id, thread, mailbox, state, at, body, raw) VALUES ('acc_ada', ?1, ?1, 'inflite', 'received', ?2, ?3, 1)").bind(id, now, `a/acc_ada/body/${id}/x`)])); for (const id of ids) { await w.bucket.put(`a/acc_ada/body/${id}/x`, '{}'); await w.bucket.put(`a/acc_ada/raw/${id}`, 'x'); }
  assert.equal((await list(w)).count, 430); assert.equal((await empty(w, now)).count, 430); assert.deepEqual([await left(w), w.bucket.all.size], [{ threads: 1, messages: 1, files: 0, words: 1 }, 2]);
});

/* ---- thirty days ---- */
test('thirty days and it goes by itself, unless it’s been put back or is still being sent; Spam never does', async () => {
  const w = await start(), now = tenth(); for (const s of ['Old', 'Back', 'Junk', 'New']) await get(w, s); for (const s of ['Old', 'Back', 'New']) await put(w, s, 'bin'); const junk = await put(w, 'Junk', 'spam'); for (const s of ['Old', 'Back']) await ago(w, await idOf(w, s, 'bin'), 2 * DAY); await ago(w, junk, 60 * DAY);
  await tick(w.env, now + 27 * DAY); assert.equal((await list(w)).count, 3); await change(w, await idOf(w, 'Back', 'bin'), { box: 'back' }); await tick(w.env, now + 29 * DAY); assert.deepEqual([await names(w), await names(w, 'inbox'), await names(w, 'spam')], [['New'], ['Back'], ['Junk']]); assert.equal(w.bucket.all.size, 6, 'an original and its words for each that’s left');
});
test('deleting an account takes all of this with it', async () => { const w = await start(); await get(w, 'One'); await put(w, 'One', 'bin'); await w.env.DB.prepare("INSERT INTO older_bin (account, id, at) VALUES ('acc_ada', 'g1_a', 1), ('acc_tom', 'g1_b', 1)").run(); await w.t.ok({ ...w.ada, via: 'system' }, 'mail.remove', { body: {} }); assert.deepEqual((await rows(w, 'SELECT account FROM older_bin')).map((r) => r.account), ['acc_tom']); assert.equal((await rows(w, 'SELECT id FROM threads')).length, 0); });
test('the version before runs on with it: what it bins and takes out is still right', () => {
  const db = new DatabaseSync(':memory:'); for (const f of ['0001_mail.sql', '0002_bin.sql']) db.exec(readFileSync(join(import.meta.dirname, '../migrations', f), 'utf8'));
  db.exec("INSERT INTO threads (account, id, box, at) VALUES ('a', 't', 'inbox', 1); UPDATE threads SET box = 'bin', binned = 5, later = NULL WHERE account = 'a' AND id = 't'"); assert.deepEqual({ ...db.prepare('SELECT box, binned, was FROM threads').get() }, { box: 'bin', binned: 5, was: null });
});

/* ---- the first generation's own Trash ---- */
const COOKIE = 'c'.repeat(40);
/** Gen 1's real code, on a database made for the test. */
async function both() {
  const wait: Promise<unknown>[] = [], mood = { on: 'in' as 'in' | 'reauth' | 'down' }, asked: string[] = [], ctx = { waitUntil: (p: Promise<unknown>) => { wait.push(p.catch(() => {})); }, passThroughOnException() {} }, there = new Bucket();
  const env1 = { DB: testDb(), MAIL: there, DOMAIN: 'inflite.ai', DEFAULT_FROM: 'hello@inflite.ai', ACCOUNT_ORIGIN: 'https://account.inflite.ai', MAIL_READER: 'rust', EMAIL: { async send() { return { messageId: '<g@inflite.ai>' }; } },
    APPS: { async fetch(r: Request) { const on = (r.headers.get('cookie') ?? '').includes(COOKIE); return new URL(r.url).pathname === '/api/account/mail/me' ? Response.json(on ? { signedIn: true, admin: true, passkey: true, fresh: mood.on === 'in', id: 'u1', name: 'Ada Marsh', handle: 'ada', email: 'ada@post.example' } : { signedIn: false }) : Response.json({}); } } };
  const w = world({ GEN1MAIL: { async fetch(r) { if (mood.on === 'down') throw new Error('down'); asked.push(`${r.method} ${new URL(r.url).pathname}`); return gen1Mail.fetch(r, env1, ctx) as Promise<Response>; } } }); w.ada = { ...w.ada, role: 'owner', gen1: { id: 'u1', cookie: COOKIE } } as typeof w.ada; await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } });
  return { w, mood, asked, there, db: env1.DB,
    async get(Subject: string, o: Record<string, string | null> = {}) { const b = new TextEncoder().encode(eml({ Subject, To: 'hello@inflite.ai', ...o }).replace(/\r?\n/g, '\r\n')); await gen1Mail.email({ from: 'maya@lane.example', to: 'hello@inflite.ai', rawSize: b.length, raw: new Blob([b]).stream(), headers: new Headers(), setReject: assert.fail }, env1, ctx); await Promise.all(wait); },
    /** something done in Gen 1's own Mail, by someone who's there */
    async does(id: string, action: string) { const r = await gen1Mail.fetch(new Request(`https://email.inflite.ai/api/threads/${id.slice(3)}`, { method: 'POST', headers: { cookie: `__Secure-account=${COOKIE}`, 'x-inflite': '1', origin: 'https://email.inflite.ai', 'content-type': 'application/json' }, body: JSON.stringify({ action }) }), env1, ctx) as Response; assert.equal(r.status, 200); },
    left: async () => (await env1.DB.prepare('SELECT folder FROM messages').all<{ folder: string }>()).results.map((m) => m.folder).sort(),
  };
}
test('there: binned from here, it says when and where it was, and goes back there', async () => {
  const s = await both(), w = s.w; for (const x of ['In', 'Filed', 'Put off']) await s.get(x); await put(w, 'Filed', 'archive'); const later = new Date(Math.floor(Date.now() / 1000) * 1000 + DAY).toISOString(); await change(w, await idOf(w, 'Put off'), { later }); const t0 = Date.now();
  for (const [x, box, now] of [['In', 'inbox', 'inbox'], ['Filed', 'archive', 'archive'], ['Put off', 'later', 'later']] as const) {
    const id = await put(w, x, 'bin', box), l = await list(w), [t] = l.threads; assert.deepEqual([t!.subject, t!.was, l.count], [x, now, 1]); assert.ok(Date.parse(t!.binned!) >= t0 - 1); assert.equal((await w.t.ok(w.ada, 'mail.thread', { params: { id } })).thread.was, now);
    const r = await change(w, id, { box: 'back' }); assert.deepEqual([r.box, r.before.box, r.thread.binned, r.thread.was], [now, 'bin', undefined, undefined], x); assert.deepEqual(await names(w, box), [x]); assert.equal((await list(w)).count, 0); if (x === 'Put off') assert.equal(r.thread.later, later); assert.equal((await change(w, id, { box: 'back' })).box, now, 'asked twice, it stays there');
  }
  assert.deepEqual(await rows(w, 'SELECT id FROM older_bin'), []);
});
test('there: binned in the older Mail, it isn’t said when, and it still goes back where it was', async () => {
  const s = await both(), w = s.w; await s.get('Filed'); const id = await put(w, 'Filed', 'archive'); await s.does(id, 'trash'); const [t] = (await list(w)).threads; assert.deepEqual([t!.binned, t!.was], [undefined, undefined]); await done(w); assert.deepEqual([(await list(w)).threads[0]!.binned], [undefined], 'seen here since, that still isn’t when it went'); assert.equal((await change(w, id, { box: 'back' })).box, 'archive'); assert.deepEqual(await names(w, 'archive'), ['Filed']);
});
test('there: taken out and binned again in the older Mail, what was known of the first time isn’t said of the second', async () => {
  const s = await both(), w = s.w; await s.get('A'); const id = await put(w, 'A', 'bin'); await s.does(id, 'restore'); await list(w); await done(w); assert.deepEqual(await rows(w, 'SELECT id FROM older_bin'), []); await s.does(id, 'trash'); assert.equal((await list(w)).threads[0]!.binned, undefined);
});
test('there: removed for good one at a time, and never the part of a conversation that’s still wanted', async () => {
  const s = await both(), w = s.w; await s.get('Goes', withFile); await s.get('Dinner', { 'Message-ID': '<q@lane.example>' }); const goes = await idOf(w, 'Goes'), dinner = await idOf(w, 'Dinner'), no = await erase(w, goes); assert.ok(!no.ok && no.error.code === 'cannot'); assert.equal(await refused(erase(w, 'g1_nothing')), 'not_found');
  await change(w, goes, { box: 'bin' }); await change(w, dinner, { box: 'bin' }); await s.get('Re: Dinner', { 'In-Reply-To': '<q@lane.example>', References: '<q@lane.example>' }); assert.equal(await idOf(w, 'Dinner'), dinner, 'an answer brings it back, but not what was binned'); assert.equal((await list(w)).count, 2);
  for (const id of [goes, dinner]) assert.equal(await refused(erase(w, id)), 'ok'); assert.deepEqual([await names(w), await names(w, 'inbox'), await s.left()], [[], ['Dinner'], ['inbox']]); assert.equal((await w.t.ok(w.ada, 'mail.thread', { params: { id: dinner } })).messages.length, 1); assert.equal([...s.there.all.keys()].filter((k) => /^(body|raw|att)\//.test(k)).length, 2); assert.equal(await refused(erase(w, goes)), 'not_found'); assert.deepEqual(await rows(w, 'SELECT id FROM older_bin'), []);
});
test('there: emptied along with what’s here, up to when it was looked at, and only what had been seen', async () => {
  const s = await both(), w = s.w; for (const x of ['One', 'Two', 'Three', 'Kept']) await s.get(x); await get(w, 'Here'); const [three] = await Promise.all(['Three'].map((x) => idOf(w, x))); await s.does(await idOf(w, 'One'), 'trash'); await put(w, 'Two', 'bin'); await put(w, 'Here', 'bin'); const l = await list(w); await done(w); assert.equal(l.count, 3); const looked = Date.now(); await new Promise((f) => setTimeout(f, 5)); await s.does(three!, 'trash');
  assert.deepEqual(await empty(w, looked), { count: 3, more: false, missing: [] }); assert.deepEqual([await names(w), await names(w, 'inbox'), await s.left()], [['Three'], ['Kept'], ['inbox', 'trash']], 'nothing had shown them Three was there'); await done(w); assert.equal((await empty(w)).count, 1, 'and now it has'); assert.deepEqual(await s.left(), ['inbox']);
  assert.ok(!s.asked.includes('POST /api/trash/empty'), 'which would take everything, whenever it went'); assert.equal((await empty(w, Date.now(), 'spam')).count, 0);
});
test('there: a great many go a part at a time, and it says there are more', async () => {
  const s = await both(), w = s.w; await s.get('Seed'); const all = Array.from({ length: 1030 }, (_, i) => i); for (let i = 0; i < all.length; i += 200) await s.db.batch(all.slice(i, i + 200).map((n) => s.db.prepare("INSERT INTO messages (id, thread_id, folder, from_email, subject, date, trashed_at) VALUES (?1, ?2, 'trash', 'maya@lane.example', 'Many', ?3, 1)").bind(`m${n}`, `t${Math.floor(n / 2)}`, 1000 + Math.floor(n / 40))));
  assert.equal((await list(w)).count, 515); await done(w); let count = 0, turns = 0, r: Awaited<ReturnType<typeof empty>>; do { r = await empty(w); count += r.count; turns++; } while (r.more && turns < 9); assert.deepEqual([count, await s.left()], [515, ['inbox']]); assert.ok(turns > 1);
});
test('there: one long conversation, below more than can be looked through, is still removed for good', async () => {
  const s = await both(), w = s.w; await s.get('Seed'); const add = (id: string, thread: string, at: number) => s.db.prepare("INSERT INTO messages (id, thread_id, folder, from_email, subject, date, trashed_at) VALUES (?1, ?2, 'trash', 'maya@lane.example', 'Many', ?3, 1)").bind(id, thread, at);
  await s.db.batch([...Array.from({ length: 3100 }, (_, n) => add(`m${n}`, `t${n}`, 5000 + n)), ...Array.from({ length: 130 }, (_, n) => add(`o${n}`, 'old', 1000 + n))]); assert.equal(await refused(erase(w, 'g1_old')), 'ok'); assert.equal((await s.left()).length, 3101); assert.equal(await refused(erase(w, 'g1_old')), 'not_found');
});
test('there: stopped partway, it says so, and asked again it finishes', async () => {
  const s = await both(), w = s.w; await s.get('Seed'); await s.db.batch(Array.from({ length: 250 }, (_, n) => s.db.prepare("INSERT INTO messages (id, thread_id, folder, from_email, subject, date, trashed_at) VALUES (?1, ?1, 'trash', 'maya@lane.example', 'Many', ?2, 1)").bind(`m${n}`, 1000 + n))); await list(w); await done(w);
  const real = w.env.GEN1MAIL!.fetch; let batches = 0; w.env.GEN1MAIL!.fetch = async (r) => { if (r.url.endsWith('/batch') && ++batches === 2) throw new Error('down'); return real(r); };
  const r = await empty(w); assert.deepEqual([r.count, r.missing[0]?.source, (await s.left()).length], [0, 'gen1-mail', 151]); assert.equal((await empty(w)).count, 150); assert.deepEqual(await s.left(), ['inbox']);
});
test('there: down, or signed out, what’s here is still emptied, and it says what wasn’t', async () => {
  const s = await both(), w = s.w; await s.get('There'); await get(w, 'Here'); await put(w, 'There', 'bin'); for (const on of ['reauth', 'down'] as const) { s.mood.on = 'in'; await put(w, (await get(w, `Here ${on}`), `Here ${on}`), 'bin'); s.mood.on = on; const l = await list(w); assert.deepEqual([l.count, l.missing.length], [1, 1]); const r = await empty(w); assert.deepEqual([r.count, r.more, r.missing[0]?.source], [1, false, 'gen1-mail']); }
  s.mood.on = 'in'; assert.deepEqual(await names(w), ['There']); assert.equal((await empty(w)).count, 1);
});
