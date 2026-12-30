// The second key (packages/crypto/docs/keys.md, "The second lock"): who may put one there, who's given it, and that nothing's put in its place.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { testActor } from '@inflite/server/testing.ts';
import { b64u } from '@inflite/crypto/bytes.ts';
import { lockSecond, newAccountKey, newSeed, oneTimePair, openKeys, openTo, openWas, proveOpened, renewKeys, renewalText, secondOf, secondText, wrapPasskey, wrapRecovery, newRecoveryKey, wrapTo, type Renewal, type Sealed } from '@inflite/crypto';
import { asking, answered, boxOf, did, join, trust, who, world, type Person, type World } from './support/people.ts';

const code = (r: { ok: boolean; error?: { code: string } }) => r.ok ? 'fine' : r.error!.code, itself = testActor({ account: 'acc_inflite', via: 'system', access: '', fresh: false });
/** As an account from before there was one has it. */
const older = async (w: World, p: Person) => { await w.db.prepare("DELETE FROM sealed WHERE account = ? AND name = 'kem'").bind(p.id).run(); return { ...p, keys: { ...p.keys, sealed: p.keys.sealed.filter((s) => s.name !== 'kem') } }; };
const put = async (p: Person) => { const { sealed: { name: _, ...body }, pub } = await lockSecond(p.ak, 1, true); const { sign } = await openKeys(p.ak, p.keys.sealed); return { ...body, pub, proof: await proveOpened(sign, await secondText(body, pub)) }; };

test('an account from before is given one once, by whichever device is first, with nobody asked to confirm', async () => {
  const w = world(), p = await older(w, await join(w)), a = { ...await who(w, p), fresh: false }, t = await who(w, await join(w, 'Tom')), of = async () => (await w.t.ok(t, 'keys.of', { params: { account: p.id } })).keys.kem; assert.equal(await of(), undefined);
  const seal = (body: object, by = a) => w.t.call(by, 'keys.seal', { params: { name: 'kem' }, body: body as never }), one = await put(p), two = await put(p), { pub: _, ...none } = one;
  assert.equal(code(await seal(none)), 'bad_request'); assert.equal(code(await seal({ ...one, pub: one.pub.slice(4) })), 'bad_request'); const big = new Uint8Array(1184).fill(255); assert.equal(code(await seal({ ...one, pub: b64u(big) })), 'bad_request'); assert.equal(await of(), undefined);
  assert.equal(code(await seal(one)), 'fine'); assert.equal(await of(), one.pub); assert.equal(code(await seal(two)), 'changed_elsewhere'); assert.equal(code(await seal(two, { ...a, fresh: true } as never)), 'changed_elsewhere', 'however lately they confirmed'); assert.equal(await of(), one.pub);
  const got = await w.t.ok(a, 'keys.get'); assert.equal(await secondOf((await openKeys(p.ak, got.sealed as Sealed[])).second!.seed), one.pub);
});
test('only a device that has the account key open can put one there, and only on the account it’s for', async () => {
  const w = world(), p = await older(w, await join(w)), q = await older(w, await join(w, 'Tom')), a = await who(w, p), seal = async (body: object) => code(await w.t.call(a, 'keys.seal', { params: { name: 'kem' }, body: body as never })), good = await put(p), { proof: _, ...unsigned } = good;
  assert.equal(await seal(unsigned), 'not_allowed'); assert.equal(await seal(await put(q)), 'not_allowed', 'somebody else’s, from a page they’ve since signed in at'); assert.equal(await seal({ ...good, pub: (await put(p)).pub }), 'not_allowed'); assert.equal(await seal({ ...good, box: (await put(p)).box }), 'not_allowed');
  assert.equal((await w.t.ok(a, 'keys.get')).sealed.some((s) => s.name === 'kem'), false); assert.equal(await seal(good), 'fine');
});
test('a new account key made without the second one another device has just put there is refused, and nothing changes', async () => {
  const w = world(), p = await older(w, await join(w)), a = await who(w, p), next = await renewKeys(p.ak, 1, p.keys.sealed), { sign } = await openKeys(p.ak, p.keys.sealed), { code: words } = await newRecoveryKey(), had = await put(p); await w.t.ok(a, 'keys.seal', { params: { name: 'kem' }, body: had });
  const all: Renewal = { from: 1, others: false, keys: next.keys, chat: next.chat, sealed: next.sealed, wraps: [await wrapPasskey(next.ak, 2, p.passkey, await p.on.prf(p.passkey)), await wrapRecovery(next.ak, 2, words)] }, send = async (x: Renewal) => code(await w.t.call(a, 'keys.replace', { body: { ...x, proof: await proveOpened(sign, await renewalText(x)) } }));
  assert.equal(next.kem, undefined); assert.equal(await send(all), 'cannot'); assert.equal((await w.t.ok(a, 'keys.get')).epoch, 1);
  const again = await renewKeys(p.ak, 1, (await w.t.ok(a, 'keys.get')).sealed as Sealed[]); assert.equal(again.kem, had.pub); assert.equal(await send({ ...all, keys: again.keys, kem: again.kem!, sealed: again.sealed, wraps: [await wrapPasskey(again.ak, 2, p.passkey, await p.on.prf(p.passkey))] }), 'fine');
});
test('a second key that’s wrong, put there by somebody else who had the account key, is no way to keep theirs from being replaced', async () => {
  const w = world(); for (const [n, name] of ['one that won’t open', 'one with another’s public half'].entries()) {
    const p = await older(w, await join(w, `Maya ${n}`)), a = { ...await who(w, p), fresh: true }, { sign } = await openKeys(p.ak, p.keys.sealed), { sealed: { name: _, ...body } } = await lockSecond(n ? p.ak : newAccountKey(), 1, true), pub = await secondOf(newSeed()); await w.t.ok(a, 'keys.seal', { params: { name: 'kem' }, body: { ...body, pub, proof: await proveOpened(sign, await secondText(body, pub)) } });
    const had = (await w.t.ok(a, 'keys.get')).sealed as Sealed[], next = await renewKeys(p.ak, 1, had); if (n) assert.notEqual(next.kem, pub); else assert.equal(next.kem, 'lost');
    const all: Renewal = { from: 1, others: true, keys: next.keys, chat: next.chat, kem: next.kem!, sealed: next.sealed, wraps: [await wrapPasskey(next.ak, 2, p.passkey, await p.on.prf(p.passkey))] }, { kem: _k, ...quiet } = all, send = async (x: Renewal) => code(await w.t.call(a, 'keys.replace', { body: { ...x, proof: await proveOpened(sign, await renewalText(x)) } as never }));
    assert.equal(await send(quiet), 'cannot', name); assert.equal(await send(all), 'fine', name);
  }
});
test('two devices at once: one of them is taken', async () => {
  const w = world(), p = await older(w, await join(w)), a = await who(w, p), all = await Promise.all([put(p), put(p), put(p)]), r = await Promise.all(all.map((body) => w.t.call(a, 'keys.seal', { params: { name: 'kem' }, body }))); assert.deepEqual(r.map(code).sort(), ['changed_elsewhere', 'changed_elsewhere', 'fine']);
  assert.equal((await w.t.ok(a, 'keys.of', { params: { account: p.id } })).keys.kem, all[r.findIndex((x) => x.ok)]!.pub);
});
test('someone new has one from the start, and is refused with only half of it', async () => {
  const w = world(), p = await join(w), a = await who(w, p); assert.equal((await w.t.ok(a, 'keys.of', { params: { account: p.id } })).keys.kem, p.keys.keys.kem);
  assert.equal((await w.t.ok(itself, 'keys.chat', { params: { account: p.id } })).kem, p.keys.keys.kem);
});
test('a phone lets a screen in under both, and the screen’s second key is what it was given', async () => {
  const w = world(), p = await join(w), a = await who(w, p), pair = await oneTimePair(), seed = newSeed(), kem = await secondOf(seed), start = (o: object) => w.t.call(null, 'signin.qr.start', { body: { device: 'A laptop', key: pair.key, ...o } as never }); assert.equal(code(await start({ kem: b64u(new Uint8Array(1184).fill(255)) })), 'bad_request');
  const q = await did<{ id: string; secret: string }>(start({ kem })), l = await w.t.ok(a, 'signin.qr.look', { params: { id: q.id } }); assert.equal(l.kem, kem);
  const wrap = await wrapTo(p.ak, 1, 'device', q.id, pair.key, l.kem); const typed = (await w.t.ok(a, 'signin.qr.answer', { params: { id: q.id }, body: { yes: true, wrap } })).code; const r = await did<{ state: string; wrap: Parameters<typeof openTo>[0] }>(w.t.call(null, 'signin.qr.wait', { params: { id: q.id }, body: { secret: q.secret, code: typed } })); assert.equal(r.state, 'approved');
  assert.deepEqual(await openTo(r.wrap, pair.privateKey, { key: pair.key, kems: [seed] }), p.ak); await assert.rejects(openTo(r.wrap, pair.privateKey, { key: pair.key, kems: [newSeed()] }), { code: 'wrong_key' });
  const before = await did<{ id: string }>(start({})); assert.equal('kem' in await w.t.ok(a, 'signin.qr.look', { params: { id: before.id } }), false, 'a page from before');
});
test('someone they trust holds a copy under both, and hands it on under both', async () => {
  const w = world(), p = await join(w), h = await join(w, 'Tom'), x = await trust(w, p, h); assert.equal(x.alg, 'inflite2/p256+mlkem768/1'); await assert.rejects(openTo(x, h.keys.box.privateKey, { ...await boxOf(h), kems: [newSeed()] }), { code: 'wrong_key' });
  const s = await asking(w, p.name), on = await answered(w, h, p.id); assert.deepEqual(on.ak, p.ak); await did(on.help(await s.words())); const r = await w.t.ok(null, 'recover.wait', { params: { id: s.id }, body: { secret: s.secret } });
  if (r.state !== 'held') { assert.equal(r.wrap!.alg, 'inflite2/p256+mlkem768/1'); assert.deepEqual(await openTo(r.wrap!, s.pair.privateKey, s.box), p.ak); }
  assert.equal(code(await w.t.call(await who(w, p), 'keys.wrap', { params: { id: 'wrp_long' }, body: { ...x, id: 'wrp_long', salt: 'A'.repeat(1604) } })), 'bad_request');
});
test('a new account key brings a new second one, signed for, and one that’s left out or isn’t sealed is refused', async () => {
  const w = world(), p = await join(w), a = await who(w, p), next = await renewKeys(p.ak, 1, p.keys.sealed), { sign } = await openKeys(p.ak, p.keys.sealed), { code: words } = await newRecoveryKey();
  const all: Renewal = { from: 1, others: false, keys: next.keys, chat: next.chat, ...(next.kem ? { kem: next.kem } : {}), sealed: next.sealed, wraps: [await wrapPasskey(next.ak, 2, p.passkey, await p.on.prf(p.passkey)), await wrapRecovery(next.ak, 2, words)] }, { kem: _, ...two } = next.keys, bare = next.sealed.filter((s) => s.name !== 'kem');
  const send = async (x: Partial<Renewal>, sent: Partial<Renewal> = {}) => { const y = { ...all, ...x }; return code(await w.t.call(a, 'keys.replace', { body: { ...y, proof: await proveOpened(sign, await renewalText(y)), ...sent } as never })); };
  assert.equal(await send({ keys: two }), 'bad_request'); assert.equal(await send({ sealed: bare }), 'bad_request'); assert.equal(await send({ keys: two, sealed: bare }), 'cannot', 'as a page from before would send it'); assert.equal(await send({}, { keys: { ...next.keys, kem: await secondOf(newSeed()) } }), 'not_allowed', 'one that wasn’t signed for');
  assert.equal(await send({}), 'fine'); assert.equal((await w.t.ok(a, 'keys.of', { params: { account: p.id } })).keys.kem, next.keys.kem); const now = (await w.t.ok(a, 'keys.get')).sealed as Sealed[]; assert.deepEqual(await Promise.all((await openWas(next.ak, now)).kem.map(secondOf)), [p.keys.keys.kem]);
});
