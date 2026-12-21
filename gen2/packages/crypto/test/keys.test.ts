import { test } from 'node:test'; import assert from 'node:assert/strict';
import { askWords, checkOpened, gen1, lockChat, lockNote, lockSecret, newAccountKey, newKeys, oneTimePair, openKeys, openNote, openSecret, openTo, proveOpened, twoWords, wrapTo, type Sealed } from '../src/index.ts';
import { WORDS } from '../src/words.ts'; import { shared } from '../src/pairs.ts'; import { NewItem, Sealed as SealedShape, routes } from '@inflite/contract'; import { b, flip, un, v, why } from './lib.ts';
const ak = un(v.ak), shut = why('wrong_key', v.ak);

test('opens the keys another client sealed, and they work', async () => {
  const k = await openKeys(ak, v.sealed); assert.deepEqual(k.keys, v.keys); assert.equal(b(await openSecret(ak, v.sealed.find((s) => s.name === 'ask')!)), v.ask);
  assert.deepEqual(await openTo(v.wraps.trusted, k.box.privateKey), ak, 'what was locked to someone trusted opens with their box key');
  assert.ok(await checkOpened(v.keys.sign, v.opened.text, v.opened.sig)); assert.equal(k.chat.privateKey.extractable, false);
});
test('new keys come back the same on another device', async () => {
  const k = await newKeys(ak, 1); for (const s of k.sealed) assert.deepEqual(SealedShape.parse(s), s); assert.deepEqual(k.sealed.map((s) => s.name), ['box', 'sign']);
  assert.ok(routes['keys.start'].body!.parse({ keys: k.keys, sealed: k.sealed, wraps: [await wrapTo(ak, 1, 'device', 'dev_1', k.keys.box)] }));
  for (const p of [k.box.privateKey, k.sign.privateKey]) { assert.equal(p.extractable, false); }
  const there = await openKeys(ak, k.sealed), other = await newKeys(newAccountKey(), 1); assert.deepEqual(there.keys, k.keys); assert.notEqual(other.keys.box, k.keys.box);
  assert.deepEqual(await shared(there.chat.privateKey, other.box.publicKey), await shared(other.box.privateKey, k.box.publicKey));
  assert.deepEqual(await openTo(await wrapTo(ak, 1, 'trusted', 'acc_tom', other.keys.box), other.box.privateKey), ak);
});
test('a secret opens only as what it is, for its epoch, unchanged, with this account’s key', async () => {
  const s = await lockSecret(ak, 2, 'ask', new Uint8Array([1, 2, 3])); assert.deepEqual([...await openSecret(ak, s)], [1, 2, 3]);
  const wrong: [string, Sealed][] = [['another name', { ...s, name: 'chat' }], ['a newer epoch', { ...s, epoch: 3 }], ['changed', { ...s, box: flip(s.box, 0) }], ['tag', { ...s, box: flip(s.box, -1) }], ['iv', { ...s, iv: flip(s.iv, 0) }], ['short', { ...s, box: 'AAAA' }]];
  for (const [what, x] of wrong) await assert.rejects(openSecret(ak, x), shut, what); await assert.rejects(openSecret(newAccountKey(), s), shut); await assert.rejects(openSecret(ak.subarray(1), s), why('invalid'));
  await assert.rejects(openKeys(newAccountKey(), v.sealed), shut); await assert.rejects(openKeys(ak, v.sealed.filter((x) => x.name !== 'sign')), why('missing'));
  // the server swapping two of an account's own secrets
  await assert.rejects(openKeys(ak, v.sealed.map((x) => x.name === 'box' ? { ...x, name: 'sign' as const } : x.name === 'sign' ? { ...x, name: 'box' as const } : x)), shut);
});
test('an older Chat key brought across later is the one conversations use; box still opens wraps', async () => {
  const k = await newKeys(ak, 1), old = await openKeys(ak, v.sealed), { sealed, pub } = await lockChat(ak, 1, old.chatJwk); assert.equal(pub, v.keys.box); assert.equal(sealed.name, 'chat');
  const both = await openKeys(ak, [...k.sealed, sealed]); assert.deepEqual(both.keys, k.keys); assert.deepEqual(both.chatJwk, old.chatJwk);
  assert.deepEqual(await shared(both.chat.privateKey, k.box.publicKey), await shared(k.box.privateKey, old.box.publicKey));
  assert.equal((await newKeys(ak, 1, old.chatJwk)).keys.box, v.keys.box); await assert.rejects(newKeys(ak, 1, { kty: 'EC', crv: 'P-256', x: old.chatJwk.x, y: old.chatJwk.y }), why('invalid'), 'a public half alone'); await assert.rejects(newKeys(ak, 1, { ...old.chatJwk, crv: 'P-384' }), why('invalid'));
});
test('a signature shows the key was opened, for one thing and one account', async () => {
  const k = await newKeys(ak, 1), sig = await proveOpened(k.sign, 'rcv_1'); assert.equal(un(sig).length, 64); assert.ok(await checkOpened(k.keys.sign, 'rcv_1', sig));
  assert.equal(await checkOpened(k.keys.sign, 'rcv_2', sig), false); assert.equal(await checkOpened(v.keys.sign, 'rcv_1', sig), false); assert.equal(await checkOpened(k.keys.box, 'rcv_1', sig), false); assert.equal(await checkOpened(k.keys.sign, 'rcv_1', flip(sig, 9)), false);
  for (const nonsense of ['', '!!', 'AAAA']) { assert.equal(await checkOpened(k.keys.sign, 'rcv_1', nonsense), false); assert.equal(await checkOpened(nonsense, 'rcv_1', sig), false); }
  const bare = b(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.sign.privateKey, new TextEncoder().encode('rcv_1')))); assert.equal(await checkOpened(k.keys.sign, 'rcv_1', bare), false, 'a signature made for something else');
});

test('a sealed note opens on another client’s word and ours, whole', async () => {
  assert.deepEqual(await openNote(ak, v.note.sealed, v.note.id), { id: v.note.id, ...v.note.note });
  for (const note of [{ id: 'doc_1', title: '', body: '' }, { id: 'doc_2', title: 'Lone \ud800 half', body: '<p>é 🪁</p>'.repeat(3000), checks: [{ id: 'a', text: 'Milk', done: false }] }]) { const s = await lockNote(ak, 1, note), back = await openNote(ak, s, note.id); assert.deepEqual(back, note); assert.ok(NewItem.parse({ type: 'document', id: note.id, title: 'Sealed note', sealed: true, data: { kind: 'note', sealed: s } })); }
});
test('a note doesn’t open in another item’s place, another epoch, changed, or with another key', async () => {
  const s = await lockNote(ak, 1, { id: 'doc_1', title: 'T', body: 'B' }); await assert.rejects(openNote(ak, s, 'doc_2'), shut); await assert.rejects(openNote(newAccountKey(), s, 'doc_1'), shut);
  for (const at of [4, 5, 21, 33, -1]) await assert.rejects(openNote(ak, flip(s, at), 'doc_1'), shut, `byte ${at}`); await assert.rejects(openNote(ak, flip(s, 0), 'doc_1'), why('unsupported'));
  for (const x of ['', 'AQ', s.slice(0, 40), `${s}A`, '<p>']) await assert.rejects(openNote(ak, x, 'doc_1'), shut); await assert.rejects(lockNote(ak, 1, { id: '', title: '', body: '' }), why('invalid'));
});
test('a sealed note’s size says little, and one too long for the contract is refused', async () => {
  const size = async (n: number) => (await lockNote(ak, 1, { id: 'doc_1', title: '', body: 'x'.repeat(n) })).length; assert.equal(await size(0), await size(900)); assert.equal(await size(1500), await size(4000)); assert.notEqual(await size(900), await size(1500));
  assert.ok(await size(440000) <= 600000); await assert.rejects(size(450000), why('too_big')); await assert.rejects(lockNote(ak, 1, { id: 'doc_1', title: '', body: '🪁'.repeat(150000) }), why('too_big'));
});

test('two words: 1,024 of them, easy to tell apart, and the same for everyone who holds the same request', async () => {
  assert.equal(WORDS.length, 1024); assert.equal(new Set(WORDS).size, 1024); for (const w of WORDS) assert.match(w, /^[a-z]{3,7}$/);
  const near = new Map<string, string>(); for (const w of WORDS) for (let i = 0; i < w.length; i++) { const k = `${w.slice(0, i)}?${w.slice(i + 1)}`; assert.ok(!near.has(k), `${w} and ${near.get(k)}`); near.set(k, w); }
  assert.equal(twoWords(new Uint8Array(3)), `${WORDS[0]} ${WORDS[0]}`); assert.equal(twoWords(new Uint8Array(32).fill(255)), `${WORDS[1023]} ${WORDS[1023]}`); assert.equal(twoWords(Uint8Array.of(0, 0x40, 0x10)), `${WORDS[1]} ${WORDS[1]}`);
  assert.equal(await askWords(v.words.id, v.words.key), v.words.say); assert.notEqual(await askWords('rcv_2', v.words.key), v.words.say); assert.notEqual(await askWords(v.words.id, (await oneTimePair()).key), v.words.say);
});
test('public keys go to Gen 1’s form and back', () => { const j = gen1.toJwk(v.keys.box); assert.deepEqual(Object.keys(j), ['kty', 'crv', 'x', 'y']); assert.equal(gen1.fromJwk(j), v.keys.box); });
