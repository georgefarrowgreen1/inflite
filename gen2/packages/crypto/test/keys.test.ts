import { test } from 'node:test'; import assert from 'node:assert/strict';
import { askCommit, askWords, checkOpened, gen1, joinText, joinWas, keptTo, keyWords, lockChat, lockNote, lockSecret, newAccountKey, newKeys, newPart, noteEpoch, oneTimePair, openKeys, openNote, openSecret, openTo, openWas, proveOpened, renewKeys, renewalText, wrapTo, type Renewal, type Sealed } from '../src/index.ts';
import { WORDS, words } from '../src/words.ts'; import { shared } from '../src/pairs.ts'; import { NewItem, Sealed as SealedShape, routes } from '@inflite/contract'; import { b, flip, un, v, why } from './lib.ts';
/** The two that are worked out as the keys open. The second's isn't (second.test.ts): it takes a library that's only fetched when it's needed. */
const twoOf = ({ box, sign }: { box: string; sign: string }) => ({ box, sign });
const ak = un(v.ak), shut = why('wrong_key', v.ak);

test('opens the keys another client sealed, and they work', async () => {
  const k = await openKeys(ak, v.sealed); assert.deepEqual(k.keys, v.keys); assert.equal(b(await openSecret(ak, v.sealed.find((s) => s.name === 'ask')!)), v.ask);
  assert.deepEqual(await openTo(v.wraps.trusted, k.box.privateKey), ak, 'what was locked to someone trusted opens with their box key');
  assert.ok(await checkOpened(v.keys.sign, v.opened.text, v.opened.sig)); assert.equal(k.chat.privateKey.extractable, false);
});
test('new keys come back the same on another device', async () => {
  const k = await newKeys(ak, 1); for (const s of k.sealed) assert.deepEqual(SealedShape.parse(s), s); assert.deepEqual(k.sealed.map((s) => s.name), ['box', 'sign', 'kem']);
  assert.ok(routes['keys.start'].body!.parse({ keys: k.keys, sealed: k.sealed, wraps: [await wrapTo(ak, 1, 'device', 'dev_1', k.keys.box)] }));
  for (const p of [k.box.privateKey, k.sign.privateKey]) { assert.equal(p.extractable, false); }
  const there = await openKeys(ak, k.sealed), other = await newKeys(newAccountKey(), 1); assert.deepEqual(there.keys, twoOf(k.keys)); assert.notEqual(other.keys.box, k.keys.box);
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
  const both = await openKeys(ak, [...k.sealed, sealed]); assert.deepEqual(both.keys, twoOf(k.keys)); assert.deepEqual(both.chatJwk, old.chatJwk);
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
  assert.equal(words(new Uint8Array(3), 2), `${WORDS[0]} ${WORDS[0]}`); assert.equal(words(new Uint8Array(32).fill(255), 2), `${WORDS[1023]} ${WORDS[1023]}`); assert.equal(words(Uint8Array.of(0, 0x40, 0x10), 2), `${WORDS[1]} ${WORDS[1]}`);
  const { key, nonce, part, commit, say } = v.words, other = (await oneTimePair()).key; assert.equal(await askWords(key, nonce, part), say); for (const x of [[other, nonce, part], [key, part, nonce], [key, nonce, nonce]] as const) assert.notEqual(await askWords(...x), say);
  assert.equal(await askCommit(key, nonce), commit);
});
test('a key that isn’t the one settled at the start is refused, whatever words it would give', async () => {
  const { key, nonce, commit } = v.words, other = (await oneTimePair()).key; assert.equal(await keptTo(commit, key, nonce), true); assert.equal(await keptTo(commit, other, nonce), false); assert.equal(await keptTo(commit, key, newPart()), false); for (const bad of ['', 'AAAA', `${key}A`]) assert.equal(await keptTo(commit, bad, nonce), false);
  await assert.rejects(askWords(key, 'AAAA', newPart()), why('invalid')); await assert.rejects(askWords(key, nonce, ''), why('invalid'), 'nor words without the other’s part'); assert.notEqual(newPart(), newPart());
});
test('six words for a key, the same wherever they’re worked out, and others for anyone else’s', async () => {
  const { account, box, say } = v.keyWords, other = (await oneTimePair()).key; assert.equal(await keyWords(account, box), say); assert.equal(say.split(' ').length, 6); assert.notEqual(await keyWords(account, other), say); assert.notEqual(await keyWords('acc_ada', box), say); await assert.rejects(keyWords(account, 'AAAA'), why('invalid'));
});
test('a Chat key that won’t open shuts nothing else, and can be brought again', async () => {
  const k = await newKeys(ak, 1), junk = { name: 'chat' as const, iv: b(new Uint8Array(12)), box: b(new Uint8Array(64)), epoch: 1 }, got = await openKeys(ak, [...k.sealed, junk]); assert.deepEqual(got.keys, twoOf(k.keys)); assert.equal(got.chatShut, true); assert.equal((await openKeys(ak, k.sealed)).chatShut, false);
  const old = await openKeys(ak, v.sealed), { sealed } = await lockChat(ak, 1, old.chatJwk), again = await openKeys(ak, [...k.sealed, sealed]); assert.deepEqual([again.chatShut, again.chatJwk], [false, old.chatJwk]); await assert.rejects(renewKeys(ak, 1, [...k.sealed, junk]), why('missing'), 'and no conversation’s left behind when the key’s replaced');
});

test('a new account key: the old one opens none of it, and it opens all that the old one did', async () => {
  const k = await newKeys(ak, 1), ask = new Uint8Array(32).fill(7), first = [...k.sealed, await lockSecret(ak, 1, 'ask', ask)], friend = newAccountKey(), theirs = await wrapTo(friend, 1, 'trusted', 'acc_maya', k.keys.box), note = await lockNote(ak, 1, { id: 'doc_1', title: 'T', body: 'B' });
  const two = await renewKeys(ak, 1, first), three = await renewKeys(two.ak, 2, two.sealed); assert.equal(three.epoch, 3);
  for (const [n, was] of [[two, first], [three, two.sealed]] as const) { const now = await openKeys(n.ak, n.sealed); assert.deepEqual(now.keys, twoOf(n.keys)); assert.notEqual(now.keys.box, k.keys.box); assert.deepEqual(now.chatJwk, (await openKeys(ak, first)).chatJwk); assert.equal(n.chat, k.keys.box, 'conversations keep their key'); assert.deepEqual([...await openSecret(n.ak, n.sealed.find((s) => s.name === 'ask')!)], [...ask]); for (const s of n.sealed) await assert.rejects(openSecret(was === first ? ak : two.ak, s), shut, s.name); }
  const w = await openWas(three.ak, three.sealed); assert.deepEqual([w.ak(1), w.ak(2), w.ak(3)], [new Uint8Array(ak), new Uint8Array(two.ak), undefined]); assert.equal(noteEpoch(note), 1); assert.equal((await openNote(w.ak(noteEpoch(note))!, note, 'doc_1')).body, 'B'); assert.equal(w.box.length, 2); assert.deepEqual(await openTo(theirs, w.box[1]!.privateKey), friend, 'what a friend had locked to the first');
  const none = await openWas(ak, first); assert.equal(none.ak(1), undefined); assert.deepEqual(none.box, []); assert.throws(() => noteEpoch('AQ'), shut);
});
test('an earlier key brought back: its notes, conversations and what others locked open beside the present one’s, and nothing’s there twice', async () => {
  // (the first was itself replaced once; then someone started again, and has had Ask's key made anew)
  const k = await newKeys(ak, 1), old = await renewKeys(ak, 1, [...k.sealed, await lockSecret(ak, 1, 'ask', new Uint8Array(32).fill(7))]), then = { ak: old.ak, epoch: 2, sealed: old.sealed }, fresh = newAccountKey(), f = await newKeys(fresh, 3), now = { ak: fresh, epoch: 3, sealed: [...f.sealed, await lockSecret(fresh, 3, 'ask', new Uint8Array(32).fill(8))] };
  const was = await joinWas(now, then), sealed = [...now.sealed, was], w = await openWas(fresh, sealed); assert.deepEqual([was.name, was.epoch, w.ak(1), w.ak(2), w.ak(3)], ['was', 3, new Uint8Array(ak), new Uint8Array(old.ak), undefined]); assert.deepEqual(w.ask.map((x) => [...x]), [Array(32).fill(7)]);
  const friend = newAccountKey(); for (const pub of [k.keys.box, old.keys.box]) { const x = await wrapTo(friend, 1, 'trusted', 'acc_maya', pub); assert.equal((await Promise.all(w.box.map((y) => openTo(x, y.privateKey).then(() => 1, () => 0)))).reduce((n, y) => n + y, 0), 1, 'the Chat key is the first `box`, and it’s there once'); } assert.equal(w.box.length, 2);
  assert.deepEqual((await openWas(fresh, [...now.sealed, await joinWas({ ...now, sealed }, then)])).box.length, 2, 'joined twice'); await assert.rejects(joinWas(then, now), why('invalid')); await assert.rejects(joinWas({ ...now, ak }, then), shut);
  // (it goes on into the next, which may take a number further on; and the text says all of what's signed)
  const next = await renewKeys(fresh, 3, sealed, 9), n = await openWas(next.ak, next.sealed); assert.deepEqual([next.epoch, n.ak(2), n.ak(3), n.box.length, n.ask.length], [9, new Uint8Array(old.ak), new Uint8Array(fresh), 3, 1]); await assert.rejects(renewKeys(fresh, 3, sealed, 3), why('invalid'));
  const says = await joinText(2, 3, was, null); assert.match(says, /^join:2:3:[\w-]{43}$/); for (const x of [joinText(1, 3, was, null), joinText(2, 4, was, null), joinText(2, 3, { ...was, box: flip(was.box, 0) }, null), joinText(2, 3, { ...was, iv: flip(was.iv, 0) }, null), joinText(2, 3, was, was)]) assert.notEqual(await x, says);
});
test('another client’s account of the keys before opens here, and what’s signed for a new key covers every part', async () => {
  const w = await openWas(un(v.was.ak), [v.was.sealed]); assert.deepEqual(w.ak(1), ak); assert.equal(w.box.length, 1);
  const all: Renewal = { from: v.renewal.from, others: v.renewal.others, keys: v.keys, chat: v.words.key, sealed: [v.was.sealed], wraps: [v.wraps.recovery, v.wraps.passkey] }; assert.equal(await renewalText(all), v.renewal.text); assert.equal(await renewalText({ ...all, wraps: [...all.wraps].reverse() }), v.renewal.text, 'in any order');
  for (const x of [{ from: 2 }, { others: false }, { chat: v.keys.box }, { keys: { box: v.keys.sign, sign: v.keys.box } }, { sealed: [] }, { sealed: [{ ...v.was.sealed, box: flip(v.was.sealed.box, 3) }] }, { wraps: [v.wraps.passkey] }, { wraps: [v.wraps.passkey, { ...v.wraps.recovery, proof: 'x' }] }]) assert.notEqual(await renewalText({ ...all, ...x }), v.renewal.text, JSON.stringify(x).slice(0, 60));
});
test('public keys go to Gen 1’s form and back', () => { const j = gen1.toJwk(v.keys.box); assert.deepEqual(Object.keys(j), ['kty', 'crv', 'x', 'y']); assert.equal(gen1.fromJwk(j), v.keys.box); });
