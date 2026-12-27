// A file that hadn't been sent from a browser somebody else uses since, locked in pieces: each opens only for its owner, and only in its own place.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { PIECE_MORE, lockPiece, newAccountKey, newKeys, openKeys, openPiece, openWas, renewKeys } from '../src/index.ts';
const wrong = { name: 'LockError', code: 'wrong_key' }, plain = new TextEncoder().encode('A piece of a film') as Uint8Array<ArrayBuffer>, at = { id: 'key_1', n: 1, of: 3 };
test('a piece opens with its owner’s key and nobody else’s, and with one that’s taken its place since', async () => {
  const ak = newAccountKey(), k = await newKeys(ak, 1), x = await lockPiece(k.keys.box, 'acc_ada', at, plain); assert.equal(x.length, plain.length + PIECE_MORE); assert.deepEqual(await openPiece([k.box], 'acc_ada', at, x), plain);
  await assert.rejects(openPiece([(await newKeys(newAccountKey(), 1)).box], 'acc_ada', at, x), wrong); await assert.rejects(openPiece([], 'acc_ada', at, x), { code: 'missing' });
  const { ak: next, sealed } = await renewKeys(ak, 1, k.sealed); assert.deepEqual(await openPiece([(await openKeys(next, sealed)).box, ...(await openWas(next, sealed)).box], 'acc_ada', at, x), plain);
  assert.notDeepEqual(await lockPiece(k.keys.box, 'acc_ada', at, plain), x, 'never the same twice');
});
test('changed, cut short, moved, or somebody else’s, it doesn’t open', async () => {
  const k = await newKeys(newAccountKey(), 1), x = await lockPiece(k.keys.box, 'acc_ada', at, plain), bent = x.slice(); bent[bent.length - 1]! ^= 1; const odd = x.slice(); odd[3]! ^= 1;
  for (const [who, p, b] of [['acc_ada', at, bent], ['acc_ada', at, odd], ['acc_ada', at, x.slice(0, 40)], ['acc_ada', { ...at, n: 0 }, x], ['acc_ada', { ...at, of: 2 }, x], ['acc_ada', { ...at, id: 'key_2' }, x], ['acc_tom', at, x]] as const) await assert.rejects(openPiece([k.box], who, p, b), wrong);
  await assert.rejects(lockPiece(k.keys.box, 'acc_ada', { ...at, n: 3 }, plain), { code: 'invalid' });
});
