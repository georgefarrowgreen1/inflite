// The contact page: so much a day, from anybody, and whoever writes can't tell where the edge is.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { newId } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
import { refused, world, type World } from './support/people.ts'; import { ago, DAY, owner, told } from './support/owner.ts';

const sys = testActor({ account: '', via: 'system', access: '', fresh: false }), send = (w: World, from = '192.0.2.1', o: Record<string, string> = {}) => w.t.call(sys, 'letter.take', { body: { name: 'Maya', email: 'maya@home.example', words: 'Hello', from, ...o } });
const kept = async (w: World) => (await w.row<{ n: number }>('SELECT COUNT(*) AS n FROM letters'))!.n, fill = (w: World, n: number, at: number) => w.db.batch(Array.from({ length: n }, () => w.db.prepare("INSERT INTO letters (id, name, email, words, at) VALUES (?, 'Tom', 'tom@home.example', 'Hi', ?)").bind(newId('let'), at)));

test('one comes to the owner, as it was written, and can be read and deleted', async () => {
  const w = world(), ada = await owner(w), r = await send(w, '192.0.2.1', { name: ' Maya\u202e  A ', words: '  First line\r\nsecond\u0007 line\n\n\n\n\n\nlast ' }); assert.ok(r.ok); assert.equal(told(r, ada.id).length, 1); assert.ok(!JSON.stringify(r).includes('First line'), 'a notification doesn’t say what’s in it');
  const { letters: [l], flooded } = await w.t.ok(ada.act, 'letter.list'); assert.deepEqual([l!.name, l!.email, l!.words, l!.read, flooded], ['Maya A', 'maya@home.example', 'First line\nsecond line\n\n\nlast', false, undefined]); assert.equal(told(await send(w), ada.id).length, 0, 'one notice until they’ve been read');
  await w.t.ok(ada.act, 'letter.read', { params: { id: l!.id } }); assert.equal((await w.t.ok(ada.act, 'letter.list')).letters.find((x) => x.id === l!.id)!.read, true); await w.t.ok(ada.act, 'letter.remove', { params: { id: l!.id } }); assert.equal(await kept(w), 1); for (const n of ['letter.read', 'letter.remove'] as const) assert.equal(await refused(w.t.call(ada.act, n, { params: { id: l!.id } })), 'not_found');
});
test('the fifty-first today isn’t kept, and says it was', async () => {
  const w = world(), ada = await owner(w); await fill(w, 49, ago(3600e3)); const a = await send(w, 'a'), b = await send(w, 'b'); assert.ok(a.ok && b.ok); assert.deepEqual(a.body, b.body); assert.equal(await kept(w), 50); assert.ok((await w.t.ok(ada.act, 'letter.list')).flooded);
  await w.db.prepare('UPDATE letters SET at = ?').bind(ago(DAY + 1e3)).run(); await send(w, 'c'); assert.equal(await kept(w), 51); await fill(w, 449, ago(2 * DAY)); assert.ok((await send(w, 'd')).ok); assert.equal(await kept(w), 500, 'and never more than five hundred'); await w.db.prepare("DELETE FROM settings WHERE k = 'flooded'").run(); const [full] = told(await send(w, 'e'), ada.id); assert.match(full!.body!, /500 in all/, 'which only deleting some puts right');
});
test('the sixth from one address isn’t kept either, and nobody else’s is stopped by it', async () => { const w = world(); await owner(w); for (let i = 0; i < 6; i++) assert.ok((await send(w, '2001:db8:1:2::/64')).ok); assert.equal(await kept(w), 5); await send(w, '2001:db8:1:3::/64'); assert.equal(await kept(w), 6); });
test('two at once can’t both be the last', async () => { const w = world(); await owner(w); await fill(w, 49, ago(3600e3)); await Promise.all(['a', 'b', 'c'].map((x) => send(w, x))); assert.equal(await kept(w), 50); });
test('the owner hears of two that came at once, and once', async () => {
  const w = world(), ada = await owner(w), batch = w.db.batch.bind(w.db); let n = 0, go = () => {}; const both = new Promise<void>((r) => { go = r; });
  // (each keeps its letter before either goes on: the first two are for the salt)
  w.db.batch = async (all) => { const nth = ++n, r = await batch(all) as never; if (nth === 4) go(); if (nth > 2) await both; return r; };
  const sent = await Promise.all(['a', 'b'].map((x) => send(w, x))); assert.equal(await kept(w), 2); assert.equal(sent.flatMap((r) => told(r, ada.id)).length, 1);
});
test('the owner’s told once a day', async () => {
  const w = world(), ada = await owner(w); await fill(w, 50, ago(3600e3)); const first = await send(w, 'a'); assert.match(told(first, ada.id)[0]!.title, /being flooded/); assert.equal(told(await send(w, 'b'), ada.id).length, 0); await w.db.prepare("UPDATE settings SET v = ? WHERE k = 'flooded'").bind(String(ago(DAY + 1))).run(); assert.equal(told(await send(w, 'c'), ada.id).length, 1);
});
test('where it came from is only a hash, and yesterday’s go with yesterday’s salt', async () => {
  const w = world(); await owner(w); await send(w); const one = await w.row<{ who: string; v: string }>("SELECT who, v FROM senders, settings WHERE k = 'salt'"); assert.ok(!JSON.stringify((await w.db.prepare('SELECT * FROM senders').all()).results).includes('192.0.2.1'));
  await w.db.prepare("UPDATE settings SET at = at - ? WHERE k = 'salt'").bind(DAY).run(); await w.db.prepare("UPDATE senders SET day = '2020-01-01'").run(); await send(w); const { results } = await w.db.prepare("SELECT who, v, n FROM senders, settings WHERE k = 'salt'").all<{ who: string; v: string; n: number }>(); assert.equal(results.length, 1); assert.notEqual(results[0]!.who, one!.who); assert.notEqual(results[0]!.v, one!.v);
});
test('a year old goes', async () => { const w = world(), ada = await owner(w); await fill(w, 2, ago(366 * DAY)); assert.deepEqual((await w.t.ok(ada.act, 'letter.list')).letters, []); await send(w); assert.equal(await kept(w), 1); });
