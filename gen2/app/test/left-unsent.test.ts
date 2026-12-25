// What somebody hadn't sent from a browser that another person has signed in to since: locked to their own key, and put back when that's open here again.
import test from 'node:test'; import assert from 'node:assert/strict'; import { memoryDb, type Db } from '@inflite/client'; import { newAccountKey, newKeys, renewKeys, openKeys, openWas } from '@inflite/crypto';
import { LOCK, LOCKED, lockOthers, putBack } from '../src/parts/left-unsent.ts';
const op = { n: '1.a', id: 'tsk_1', did: 'make', at: 1, by: 'acc_ada', from: { title: 'Post the parcel' }, merged: 1, tries: 0, state: 'waiting' }, letter = [{ key: 'k', do: 'send', draft: { text: 'All of my words' } }], half = { was: {}, now: { body: 'An hour of writing' } };
const here = (db: Db, account: string) => db.write([{ in: 'meta', key: 'account', put: account }, { in: 'meta', key: 'me', put: { account } }]);
async function shared(box?: string) { const db = memoryDb(); await here(db, 'acc_tom'); await db.write([{ in: 'queue', key: op.n, put: op }, { in: 'keys', key: 'acc_ada mail.post', put: letter }, { in: 'keys', key: 'acc_ada draft:doc_x', put: half }, ...box ? [{ in: 'keys' as const, key: `acc_ada ${LOCK}`, put: box }] : [], { in: 'queue', key: '2.b', put: { ...op, n: '2.b', by: 'acc_tom', from: { title: 'His own' } } }, { in: 'keys', key: 'acc_tom mail.post', put: [] }]); return db; }
const disk = async (db: Db) => JSON.stringify([await db.all('queue'), await db.all('keys')]);

test('nobody can read it meanwhile, it’s left alone the next time, and it’s all as it was once they’re back', async () => {
  const k = await newKeys(newAccountKey(), 1), db = await shared(k.keys.box); assert.equal(await lockOthers(db, 5), true); assert.doesNotMatch(await disk(db), /parcel|words|writing|doc_x/); assert.deepEqual((await db.all('queue')).map(([n]) => n), ['2.b'], 'his stays'); assert.deepEqual(await db.get('keys', 'acc_tom mail.post'), []);
  const once = await disk(db); assert.equal(await lockOthers(db, 6), true); assert.equal(await disk(db), once);
  assert.deepEqual(await putBack(db, 'acc_ada', [k.box]), [], 'not while the browser’s his'); assert.equal(await disk(db), once);
  await here(db, 'acc_ada'); assert.deepEqual((await putBack(db, 'acc_ada', [k.box])).sort(), ['draft:doc_x', 'mail.post']); assert.deepEqual([await db.get('queue', op.n), await db.get('keys', 'acc_ada mail.post'), await db.get('keys', 'acc_ada draft:doc_x'), await db.get('keys', `acc_ada ${LOCKED}`)], [op, letter, half, undefined]);
});
test('what was left twice comes back together, with what they’ve done since on top', async () => {
  const k = await newKeys(newAccountKey(), 1), db = await shared(k.keys.box); await lockOthers(db, 5); await db.write([{ in: 'keys', key: 'acc_ada mail.post', put: [{ key: 'l' }] }]); await lockOthers(db, 6); assert.equal((await db.get<unknown[]>('keys', `acc_ada ${LOCKED}`))!.length, 2);
  await here(db, 'acc_ada'); await db.write([{ in: 'keys', key: 'acc_ada draft:doc_x', put: { was: {}, now: { body: 'Newer' } } }, { in: 'keys', key: 'acc_ada mail.post', put: [{ key: 'm' }] }]); await putBack(db, 'acc_ada', [k.box]);
  assert.deepEqual((await db.get<{ key: string }[]>('keys', 'acc_ada mail.post'))!.map((j) => j.key), ['k', 'l', 'm']); assert.equal((await db.get<typeof half>('keys', 'acc_ada draft:doc_x'))!.now.body, 'Newer');
});
test('somebody else’s key doesn’t open it, and nothing’s lost for being tried; one that’s taken the place of theirs since does', async () => {
  const ak = newAccountKey(), k = await newKeys(ak, 1), db = await shared(k.keys.box), other = await newKeys(newAccountKey(), 1); await lockOthers(db, 5); const once = await db.get('keys', `acc_ada ${LOCKED}`); await here(db, 'acc_ada'); assert.deepEqual(await putBack(db, 'acc_ada', [other.box]), []); assert.deepEqual(await db.get('keys', `acc_ada ${LOCKED}`), once);
  const { ak: next, sealed } = await renewKeys(ak, 1, k.sealed), now = await openKeys(next, sealed); assert.notEqual(now.keys.box, k.keys.box); await putBack(db, 'acc_ada', [now.box, ...(await openWas(next, sealed)).box]); assert.deepEqual(await db.get('queue', op.n), op);
});
test('with no key of theirs here it stays as it is, and with nothing left there’s nothing to look for', async () => {
  const db = await shared(), once = await disk(db); assert.equal(await lockOthers(db, 5), false); assert.equal(await disk(db), once);
  const bare = memoryDb(); await here(bare, 'acc_tom'); assert.equal(await lockOthers(bare, 5), false); assert.equal(await lockOthers(memoryDb(), 5), true, 'and it’s looked at again when somebody’s in');
});
