import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs';
import { gen1, newAccountKey, newKeys, openKeys, PRF_SALT } from '../src/index.ts'; import { un, v, why } from './lib.ts';
const { password, argon2, pbkdf2, passkey } = v.gen1, prf = un(v.prf), shut = why('wrong_key', password), chat = (await openKeys(un(v.ak), v.sealed)).chatJwk;

test('opens a Gen 1 vault by password, older password or passkey', async () => {
  assert.deepEqual(await gen1.openVault({ ...argon2, password }), chat); assert.deepEqual(await gen1.openVault({ ...pbkdf2, password: password.normalize('NFKC') }), chat); assert.deepEqual(await gen1.openVault({ ...passkey, prf }), chat);
});
test('a wrong password, passkey or changed vault is refused', async () => {
  await assert.rejects(gen1.openVault({ ...argon2, password: `${password} ` }), shut); await assert.rejects(gen1.openVault({ ...pbkdf2, password: 'x' }), shut); await assert.rejects(gen1.openVault({ ...passkey, prf: newAccountKey() }), shut);
  const e = JSON.parse(passkey.vault) as { d: string }; await assert.rejects(gen1.openVault({ vault: JSON.stringify({ ...e, d: `A${e.d.slice(1)}` === e.d ? `B${e.d.slice(1)}` : `A${e.d.slice(1)}` }), prf }), shut);
  for (const vault of ['', 'null', '{}', '{"v":2,"iv":"","d":""}', '{"v":1,"iv":3,"d":"?"}']) await assert.rejects(gen1.openVault({ vault, prf }), why('unsupported'));
});

/* Against Gen 1's own client, when its repository is beside this one. */
interface E2E {
  newIdentity(): Promise<{ privJwk: JsonWebKey; pub: JsonWebKey }>; importPriv(j: JsonWebKey): Promise<CryptoKey>; newSalt(): string; fromPassword(p: string, s: string): Promise<{ lockKey: CryptoKey }>; fromSecret(b: Uint8Array): Promise<CryptoKey>; lock(k: CryptoKey, o: object): Promise<string>; unlock(k: CryptoKey, s: string): Promise<{ ecdh: JsonWebKey }>;
  pair(p: CryptoKey, j: object): Promise<CryptoKey>; seal(b: CryptoKey, m: object, o: object): Promise<string>; open(b: CryptoKey, m: object, s: string): Promise<unknown>; prfSalt(): Promise<Uint8Array>;
}
const at = new URL('../../../../../georgefarrowgreen/pigeon/crypto.js', import.meta.url), skip = existsSync(at) ? false : 'Gen 1 isn’t beside this repository';
const old = skip ? null! : (await import(at.href) as { E2E: E2E }).E2E;
test('vaults Gen 1 makes open here', { skip }, async () => {
  const { privJwk, pub } = await old.newIdentity(), salt = old.newSalt(), pw = 'Tom’s kite', a = await old.lock((await old.fromPassword(pw, salt)).lockKey, { ecdh: privJwk }), b = await old.lock(await old.fromSecret(prf), { ecdh: privJwk });
  const mine = await gen1.openVault({ vault: a, salt, password: pw }); assert.equal(mine.d, privJwk.d); assert.deepEqual(gen1.toJwk(gen1.fromJwk(mine)), pub); assert.deepEqual(await gen1.openVault({ vault: b, prf }), mine);
  const s2 = salt.slice(3); assert.deepEqual(await gen1.openVault({ vault: await old.lock((await old.fromPassword(pw, s2)).lockKey, { ecdh: privJwk }), salt: s2, password: pw }), mine);
  assert.deepEqual(new Uint8Array(await old.prfSalt()), new Uint8Array(PRF_SALT)); assert.deepEqual((await old.unlock(await old.fromSecret(prf), passkey.vault)).ecdh, chat);
});
test('Gen 1’s Chat client reads and writes with a key made here, and with one brought across', { skip }, async () => {
  const tom = await old.newIdentity(), tomKey = await old.importPriv(tom.privJwk), ak = newAccountKey(), brought = await old.newIdentity(), m = { type: 'msg', id: 'm1', from: 'tom', to: 'maya' };
  for (const from of [undefined, brought.privJwk]) {
    const made = await newKeys(ak, 1, from), k = await openKeys(ak, made.sealed), pub = gen1.toJwk(k.keys.box); if (from) assert.deepEqual(pub, brought.pub);
    const ct = await old.seal(await old.pair(tomKey, pub), m, { t: 'Kites?' });
    for (const priv of [made.box.privateKey, k.chat.privateKey, await old.importPriv(k.chatJwk)]) assert.deepEqual(await old.open(await old.pair(priv, tom.pub), m, ct), { t: 'Kites?' });
  }
});
