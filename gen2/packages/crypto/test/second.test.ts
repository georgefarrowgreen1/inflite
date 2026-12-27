// The second lock: against OpenSSL's ML-KEM, and that what's locked with it takes both keys, while what's from before still opens.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { ECDH, importPair } from '../src/pairs.ts'; import { ml_kem768 } from '../src/second-lib.ts';
import { b64u, unb64u } from '../src/bytes.ts';
import { checkSecond, joinWas, lockSecond, mineOf, newAccountKey, newKeys, newSeed, oneTimePair, openKept, openKeys, openSaid, openTo, openWas, renewKeys, renewalText, sealKept, sealSaid, secondOf, wrapTo, type About, type Mine } from '../src/index.ts';

interface Whose { jwk: JsonWebKey; key: string; seed: string }
interface Vectors { all: { seed: string; pub: string; ct: string; secret: string; bent: string }[]; wrap: Whose & { ak: string; wrap: Parameters<typeof openTo>[0] }; said: { at: About; says: string; body: string; ada: Whose & { wrap: string }; tom: Whose & { wrap: string } }; draft: { name: string; version: number; says: string; box: string } }
const wrong = { code: 'wrong_key' }, V = JSON.parse(readFileSync(new URL('./second-vectors.json', import.meta.url), 'utf8')) as Vectors, { all } = V;
const pairOf = (x: Whose) => importPair(x.jwk as Parameters<typeof importPair>[0], ECDH);
test('a second key that won’t open shuts nothing else', async () => {
  const ak = newAccountKey(), k = await newKeys(ak, 1), odd = (await lockSecond(newAccountKey(), 1, true)).sealed, all = [...k.sealed.filter((s) => s.name !== 'kem'), odd], o = await openKeys(ak, all); assert.equal(o.second, null); assert.equal(o.secondShut, true); assert.equal(o.keys.box, k.keys.box); assert.equal((await openKeys(ak, k.sealed)).secondShut, false);
});
test('what another program made from the page opens: a copy of the account key, a message to each of two, and a draft', async () => {
  const w = V.wrap; assert.equal(b64u(await openTo(w.wrap, (await pairOf(w)).privateKey, { key: w.key, kems: [unb64u(w.seed)] })), w.ak);
  const { said: s, draft: d } = V, [ada, tom] = await Promise.all([s.ada, s.tom].map(async (x) => mineOf(await pairOf(x), [unb64u(x.seed)]))); assert.equal(ada!.key, s.ada.key);
  for (const [who, x] of [[ada!, s.ada], [tom!, s.tom]] as const) assert.equal(((await openSaid([who], s.at, s.ada.key, s.body, x.wrap)).what as { t: string }).t, s.says); assert.equal((await openKept<{ t: string }>([ada!], d.name, d.version, d.box)).t, d.says);
});
test('it’s the ML-KEM-768 that OpenSSL has: the same public half and the same secret, bent or not', async () => {
  for (const v of all) {
    const k = ml_kem768.keygen(unb64u(v.seed)); assert.equal(b64u(k.publicKey), v.pub); assert.equal(await secondOf(unb64u(v.seed)), v.pub); await checkSecond(v.pub);
    assert.equal(b64u(ml_kem768.decapsulate(unb64u(v.ct), k.secretKey)), v.secret); const bent = unb64u(v.ct); bent[7]! ^= 1; assert.equal(b64u(ml_kem768.decapsulate(bent, k.secretKey)), v.bent);
  }
});
test('a public half that nobody could lock to is refused', async () => {
  const good = unb64u(all[0]!.pub); await assert.rejects(checkSecond(b64u(good.subarray(1))), { code: 'invalid' }); const big = good.slice(); big.fill(255, 0, 3); await assert.rejects(checkSecond(b64u(big)), { code: 'invalid' }); await assert.rejects(checkSecond('!'), { code: 'invalid' });
});

test('a copy of the account key for another device takes both of its keys', async () => {
  const ak = newAccountKey(), pair = await oneTimePair(), other = await oneTimePair(), seed = newSeed(), kem = await secondOf(seed), w = await wrapTo(ak, 3, 'device', 'req_1', pair.key, kem);
  assert.equal(w.alg, 'inflite2/p256+mlkem768/1'); assert.ok(w.salt!.length <= 1600, 'what the server allows'); assert.deepEqual(await openTo(w, pair.privateKey, { key: pair.key, kems: [seed] }), ak);
  assert.deepEqual(await openTo(w, pair.privateKey, { key: pair.key, kems: [newSeed(), seed] }), ak, 'whichever of theirs it was for');
  await assert.rejects(openTo(w, pair.privateKey, { key: pair.key, kems: [newSeed()] }), wrong, 'P-256 alone'); await assert.rejects(openTo(w, other.privateKey, { key: pair.key, kems: [seed] }), wrong, 'ML-KEM alone');
  await assert.rejects(openTo(w, pair.privateKey, { key: other.key, kems: [seed] }), wrong, 'somebody else’s'); await assert.rejects(openTo(w, pair.privateKey), { code: 'unsupported' });
  for (const bent of [{ ...w, for: 'req_2' }, { ...w, epoch: 4 }, { ...w, kind: 'trusted' as const }]) await assert.rejects(openTo(bent, pair.privateKey, { key: pair.key, kems: [seed] }), wrong);
  for (const i of [0, 40, 65, 700, 1152]) { const s = unb64u(w.salt!); s[i]! ^= 1; await assert.rejects(openTo({ ...w, salt: b64u(s) }, pair.privateKey, { key: pair.key, kems: [seed] }), wrong, `byte ${i}`); }
  assert.notEqual((await wrapTo(ak, 3, 'device', 'req_1', pair.key, kem)).salt, w.salt);
});
test('what’s locked the way it was before opens as it did, whoever has a second key by now', async () => {
  const ak = newAccountKey(), pair = await oneTimePair(), w = await wrapTo(ak, 1, 'trusted', 'acc_a', pair.key); assert.equal(w.alg, 'inflite2/p256/1'); assert.equal(w.pub, pair.key);
  assert.deepEqual(await openTo(w, pair.privateKey), ak); assert.deepEqual(await openTo(w, pair.privateKey, { key: pair.key, kems: [newSeed()] }), ak);
  assert.equal((await wrapTo(ak, 1, 'trusted', 'acc_a', pair.key, await secondOf(newSeed()))).pub, pair.key);
});

test('an account has one from the start, or beside the key it has; a new account key brings a new one and keeps the last', async () => {
  const ak = newAccountKey(), k = await newKeys(ak, 1), now = await openKeys(ak, k.sealed); assert.deepEqual(k.sealed.map((s) => s.name).sort(), ['box', 'kem', 'sign']); assert.equal(await secondOf(now.second!.seed), k.keys.kem); assert.equal(now.second!.late, false);
  const older = k.sealed.filter((s) => s.name !== 'kem'); assert.equal((await openKeys(ak, older)).second, null); const added = await lockSecond(ak, 1, true); const then = await openKeys(ak, [...older, added.sealed]); assert.equal(then.second!.late, true); assert.equal(await secondOf(then.second!.seed), added.pub);
  const next = await renewKeys(ak, 1, [...older, added.sealed]), after = await openKeys(next.ak, next.sealed), was = await openWas(next.ak, next.sealed); assert.equal(after.second!.late, false); assert.equal(await secondOf(after.second!.seed), next.keys.kem); assert.notEqual(next.keys.kem, added.pub); assert.deepEqual(await Promise.all(was.kem.map(secondOf)), [added.pub]);
  const again = await renewKeys(next.ak, 2, next.sealed); assert.deepEqual(await Promise.all((await openWas(again.ak, again.sealed)).kem.map(secondOf)), [next.keys.kem, added.pub]);
  const none = await renewKeys(ak, 1, older); assert.deepEqual((await openWas(none.ak, none.sealed)).kem, []);
  // somebody who'd started again gets the earlier one's back with it
  const fresh = newAccountKey(), f = await newKeys(fresh, 2), joined = await joinWas({ ak: fresh, epoch: 2, sealed: f.sealed }, { ak, epoch: 1, sealed: [...older, added.sealed] }); assert.ok((await Promise.all((await openWas(fresh, [...f.sealed, joined])).kem.map(secondOf))).includes(added.pub));
});
test('what’s signed for a new account key says which second key it is, and is as it was without one', async () => {
  const r = { from: 1, keys: { box: 'a', sign: 'b' }, chat: 'c', others: false, sealed: [], wraps: [] }, one = await renewalText(r), two = await renewalText({ ...r, keys: { ...r.keys, kem: 'k' } }); assert.notDeepEqual(one, two); assert.notDeepEqual(two, await renewalText({ ...r, keys: { ...r.keys, kem: 'K' } }));
});

const at: About = { kind: 'said', chat: 'cht_1', id: 'msg_1', n: 0 }, person = async (second: boolean): Promise<Mine & { kem?: string }> => { const k = await newKeys(newAccountKey(), 1), seed = newSeed(); return { ...await mineOf(k.box, second ? [seed] : []), ...(second ? { kem: await secondOf(seed) } : {}) }; };
const size = (w: string) => unb64u(w).length;
test('a message: each copy takes both keys of whoever it’s for, once they have two', async () => {
  const [ada, tom, old] = await Promise.all([person(true), person(true), person(false)]), to = { ada: ada.key, tom: tom.key, old: old.key }, sealed = await sealSaid(ada, at, { v: 1, t: 'hello' }, to, { tom: tom.kem! });
  assert.deepEqual([size(sealed.wraps.ada!), size(sealed.wraps.tom!), size(sealed.wraps.old!)], [77, 1165, 76]); assert.ok(sealed.wraps.tom!.length <= 1600);
  for (const [who, w] of [[ada, 'ada'], [tom, 'tom'], [old, 'old']] as const) assert.equal(((await openSaid([who], at, ada.key, sealed.body, sealed.wraps[w]!)).what as { t: string }).t, 'hello');
  const bare = (m: Mine): Mine => ({ key: m.key, pair: m.pair }), swapped = (m: Mine): Mine => ({ ...bare(m), kems: [newSeed()] });
  for (const [who, w] of [[ada, 'ada'], [tom, 'tom']] as const) for (const less of [bare(who), swapped(who), { ...old, kems: who.kems! }]) await assert.rejects(openSaid([less], at, ada.key, sealed.body, sealed.wraps[w]!), wrong);
  assert.equal(((await openSaid([swapped(tom), { ...tom, kems: [newSeed(), ...tom.kems!] }], at, ada.key, sealed.body, sealed.wraps.tom!)).what as { t: string }).t, 'hello');
  await assert.rejects(openSaid([tom], { ...at, id: 'msg_2' }, ada.key, sealed.body, sealed.wraps.tom!), wrong); await assert.rejects(openSaid([tom], at, old.key, sealed.body, sealed.wraps.tom!), wrong);
  for (const i of [0, 1, 900, 1088, 1089, 1105, 1164]) { const w = unb64u(sealed.wraps.tom!); w[i]! ^= 1; await assert.rejects(openSaid([tom], at, ada.key, sealed.body, b64u(w)), wrong, `byte ${i}`); }
  // (somebody who hasn't one of their own yet still locks to those who have)
  const from = await sealSaid(old, at, { v: 1, t: 'hi' }, to, { ada: ada.kem!, tom: tom.kem! }); assert.deepEqual([size(from.wraps.ada!), size(from.wraps.old!)], [1165, 76]); assert.equal(((await openSaid([ada], at, old.key, from.body, from.wraps.ada!)).what as { t: string }).t, 'hi');
});
test('two messages to one person share nothing but what ML-KEM sent', async () => {
  const [ada, tom] = await Promise.all([person(true), person(true)]), [a, b] = await Promise.all(['msg_1', 'msg_2'].map(async (id) => unb64u((await sealSaid(ada, { ...at, id }, { v: 1, t: 'x' }, { ada: ada.key, tom: tom.key }, { tom: tom.kem! })).wraps.tom!)));
  assert.deepEqual(a!.subarray(0, 1089), b!.subarray(0, 1089)); assert.notDeepEqual(a!.subarray(1089, 1105), b!.subarray(1089, 1105));
});
test('a wrong second key from InFlite stops a message opening, and never makes it easier to read', async () => {
  const [ada, tom] = await Promise.all([person(true), person(true)]), theirs = newSeed(), s = await sealSaid(ada, at, { v: 1, t: 'x' }, { ada: ada.key, tom: tom.key }, { tom: await secondOf(theirs) }); await assert.rejects(openSaid([tom], at, ada.key, s.body, s.wraps.tom!), wrong);
  await assert.rejects(openSaid([{ ...await person(false), kems: [theirs] }], at, ada.key, s.body, s.wraps.tom!), wrong);
});
test('what’s kept for oneself: a draft takes both, lists and trusted keys stay as a page from before can read them, and what’s from before opens', async () => {
  const ada = await person(true), bare: Mine = { key: ada.key, pair: ada.pair }, draft = await sealKept(ada, 'draft:cht_1', 1, { t: 'x' }); assert.deepEqual(await openKept([ada], 'draft:cht_1', 1, draft), { t: 'x' }); await assert.rejects(openKept([bare], 'draft:cht_1', 1, draft), wrong); await assert.rejects(openKept([ada], 'draft:cht_1', 2, draft), wrong);
  for (const name of ['keys', 'list:cht_1']) assert.deepEqual(await openKept([bare], name, 1, await sealKept(ada, name, 1, { v: 1 })), { v: 1 });
  let odd = 0; for (let i = 0; i < 1500 && odd < 2; i++) { const was = await sealKept(bare, 'draft:cht_1', 1, { t: 'y' }); if (unb64u(was)[0] === 3) { odd++; assert.deepEqual(await openKept([ada], 'draft:cht_1', 1, was), { t: 'y' }); } } assert.ok(odd, 'one that begins as the newer kind does');
});
