import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createDecipheriv, createHash, hkdfSync } from 'node:crypto';
import { PRF_SALT, newAccountKey, newRecoveryKey, oneTimePair, openPasskey, openRecovery, openTo, recoveryHint, recoveryProof, wrapPasskey, wrapRecovery, wrapTo, type NewWrap } from '../src/index.ts';
import { importPair, ECDH } from '../src/pairs.ts'; import { Wrap, routes } from '@inflite/contract'; import { b, flip, un, v, why } from './lib.ts';
const ak = un(v.ak), prf = un(v.prf), device = (await importPair(v.device, ECDH)).privateKey, CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const NewWrapShape = routes['keys.wrap'].body!;

test('opens every wrap another client made from the documentation', async () => {
  assert.equal(b(PRF_SALT), v.prfSalt); assert.equal(b(PRF_SALT), createHash('sha256').update('inflight/prf/v1').digest('base64url'));
  assert.deepEqual(new Uint8Array(await openPasskey(v.wraps.passkey, prf)), ak); assert.deepEqual(await openRecovery(v.wraps.recovery, v.recovery.code), ak); assert.deepEqual(await openTo(v.wraps.device, device), ak);
  assert.equal(await recoveryHint(v.recovery.code), v.recovery.hint); assert.equal(await recoveryProof(v.recovery.code), v.recovery.proof);
});
test('another client written from the documentation opens ours', async () => {
  const w = await wrapPasskey(ak, 4, 'Y3JlZA', prf), ctx = Buffer.concat(['inflite2/wrap', 'inflite2/prf/1', 'passkey', 'Y3JlZA', '4'].flatMap((s) => { const n = Buffer.alloc(4); n.writeUInt32BE(Buffer.byteLength(s)); return [n, Buffer.from(s)]; }));
  const box = un(w.box), d = createDecipheriv('aes-256-gcm', new Uint8Array(hkdfSync('sha256', prf, un(w.salt!), ctx, 32)), un(w.iv!)).setAAD(ctx).setAuthTag(box.subarray(-16));
  assert.equal(Buffer.concat([d.update(box.subarray(0, -16)), d.final()]).toString('base64url'), v.ak);
});
test('each wrap opens with its own key and is what the contract takes', async () => {
  const k = newAccountKey(), pair = await oneTimePair(), r = await newRecoveryKey(), id = `dev_${'x'.repeat(20)}`; assert.equal(k.length, 32); assert.notDeepEqual(k, newAccountKey());
  const all: [NewWrap, () => Promise<Uint8Array>][] = [];
  const p = await wrapPasskey(k, 1, 'Y3JlZA', prf.buffer.slice(prf.byteOffset, prf.byteOffset + 32)); all.push([p, () => openPasskey(p, prf)]);
  const c = await wrapRecovery(k, 1, r.code); all.push([c, () => openRecovery(c, r.code)]); assert.equal(c.for, r.hint); assert.equal(c.proof, await recoveryProof(r.code));
  for (const kind of ['device', 'trusted'] as const) { const t = await wrapTo(k, 1, kind, id, pair.key); all.push([t, () => openTo(t, pair.privateKey)]); }
  for (const [w, open] of all) { assert.deepEqual(NewWrapShape.parse(w), w); assert.deepEqual(new Uint8Array(await open()), new Uint8Array(k)); assert.ok(!JSON.stringify(w).includes(b(k))); }
  assert.ok(!('proof' in Wrap.parse({ ...c, created: '2026-12-21T09:00:00Z' })), 'the proof isn’t part of a wrap that comes back');
  assert.notEqual((await wrapPasskey(k, 1, 'Y3JlZA', prf)).box, p.box); assert.equal(new Set(all.map(([w]) => w.id)).size, all.length);
});
test('a wrong key, another purpose, person or epoch, and any change: it stays shut', async () => {
  const { passkey, recovery, device: d } = v.wraps, other = await newRecoveryKey(), pair = await oneTimePair(), shut = why('wrong_key', v.ak, v.prf, v.recovery.code);
  await assert.rejects(openPasskey(passkey, newAccountKey()), shut); await assert.rejects(openRecovery(recovery, other.code), shut); await assert.rejects(openTo(d, pair.privateKey), shut);
  for (const w of [passkey, recovery, d]) {
    const open = (x: NewWrap) => x.kind === 'passkey' ? openPasskey(x, prf) : x.kind === 'recovery' ? openRecovery(x, v.recovery.code) : openTo(x, device);
    await assert.rejects(open({ ...w, epoch: w.epoch + 1 }), shut, 'an old epoch passed off as a new one'); await assert.rejects(open({ ...w, for: `${w.for}2` }), shut, 'someone else’s');
    for (const at of [0, 20, -1]) await assert.rejects(open({ ...w, box: flip(w.box, at) }), shut);
    await assert.rejects(open({ ...w, iv: flip(w.iv!, 3) }), shut); await assert.rejects(open({ ...w, salt: flip(w.salt!, 5) }), shut); await assert.rejects(open({ ...w, salt: undefined }), shut); await assert.rejects(open({ ...w, box: '' }), shut); await assert.rejects(open({ ...w, box: 'not base64!' }), shut);
    await assert.rejects(open({ ...w, alg: 'inflite3/prf/1' }), why('unsupported'));
  }
  await assert.rejects(openTo({ ...d, kind: 'trusted' }, device), shut, 'a device’s wrap isn’t a trusted person’s');
  await assert.rejects(openTo({ ...passkey }, device), why('invalid')); await assert.rejects(openPasskey(d, prf), why('invalid'));
});
test('won’t lock what it’s wrongly given', async () => {
  const pair = await oneTimePair(), bad = why('invalid');
  await assert.rejects(wrapPasskey(new Uint8Array(31), 1, 'a', prf), bad); await assert.rejects(wrapPasskey(ak, 1, 'a', new Uint8Array(0)), bad); await assert.rejects(wrapPasskey(ak, 1, '', prf), bad);
  for (const e of [0, 1.5, -1, NaN, 2 ** 32]) await assert.rejects(wrapPasskey(ak, e, 'a', prf), bad);
  for (const key of ['', pair.key.slice(1), flip(pair.key, 40), b(new Uint8Array(65)), v.device.x]) await assert.rejects(wrapTo(ak, 1, 'device', 'dev_1', key), bad, 'a public key that isn’t one');
});
test('a one-time private key can’t be taken out', async () => { const p = await oneTimePair(); assert.equal(p.privateKey.extractable, false); await assert.rejects(crypto.subtle.exportKey('jwk', p.privateKey)); assert.equal(un(p.key).length, 65); });

test('a recovery key is random, printed in fours, and read however it’s typed', async () => {
  const seen = new Set<string>(); for (let i = 0; i < 200; i++) { const { code, hint } = await newRecoveryKey(); assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{2}$/); assert.match(hint, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/); seen.add(code); } assert.equal(seen.size, 200);
  assert.equal(new Set([...seen].flatMap((c) => [...c.replaceAll('-', '').slice(0, 25)])).size, 32, 'every character is used');
  const { code } = v.recovery, plain = code.replaceAll('-', '');
  for (const typed of [plain, code.toLowerCase(), ` ${code.replaceAll('-', ' ')}\n`, code.replaceAll('-', '–'), code.replaceAll('1', 'l'), code.replaceAll('1', 'I'), [...plain].join('\u200b')]) assert.equal(await recoveryProof(typed), v.recovery.proof, JSON.stringify(typed));
  let zero = ''; while (!zero.includes('0')) zero = (await newRecoveryKey()).code; assert.equal(await recoveryProof(zero.replaceAll('0', 'o')), await recoveryProof(zero));
});
test('one wrong character, any two swapped, one missing or one too many is a typing mistake, not a wrong key', async () => {
  const s = v.recovery.code.replaceAll('-', ''), bad = why('mistyped', s);
  const tries = new Set<string>(['', 'nonsense', s.slice(1), `${s}0`, `${s.slice(0, 25)}U`]);
  for (let i = 0; i < s.length; i++) { for (const c of CROCKFORD) if (c !== s[i]) tries.add(s.slice(0, i) + c + s.slice(i + 1)); for (let j = i + 1; j < s.length; j++) if (s[i] !== s[j]) { const a = [...s]; [a[i], a[j]] = [a[j]!, a[i]!]; tries.add(a.join('')); } }
  assert.ok(tries.size > 1000); for (const t of tries) await assert.rejects(recoveryProof(t), bad);
  await assert.rejects(openRecovery(v.wraps.recovery, s.slice(2)), bad); await assert.rejects(wrapRecovery(ak, 1, s.slice(2)), bad);
});
