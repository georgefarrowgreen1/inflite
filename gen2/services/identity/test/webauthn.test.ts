// The passkey checks, one lie at a time: each must be caught by itself, with everything else right.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { b64, bytes, cborOf, Authenticator, type Lie } from './support/authenticator.ts';
import { cbor, checkMade, checkUsed, toMake, toUse, type Passkey } from '../src/webauthn.ts';
const x = { challenge: b64(crypto.getRandomValues(new Uint8Array(32))), rp: 'inflite.ai', origins: ['https://2.inflite.ai'] };
const making = toMake({ challenge: x.challenge, rp: x.rp, user: 'acc_1', name: 'Maya', not: [] }), using = toUse({ challenge: x.challenge, rp: x.rp });
const code = async (p: Promise<unknown>) => p.then(() => 'fine', (e: { name: string; code: string }) => { assert.equal(e.name, 'Refused', String(e)); return e.code; });

for (const alg of [-7, -257] as const) test(`made and used, ${alg === -7 ? 'ES256' : 'RS256'}`, async () => {
  const on = new Authenticator(), p = await checkMade(await on.make(making, alg), x); assert.equal(p.alg, alg); assert.equal(p.key, await on.spki(p.id), 'the key it says is the one it has');
  for (let i = 0; i < 12; i++) assert.deepEqual(await checkUsed(p, await on.use(using), x), { count: 0, user: b64(new TextEncoder().encode('acc_1')) });   // (signatures differ in length)
});
const lies: [string, Lie, string][] = [
  ['another challenge', { challenge: b64(new Uint8Array(32)) }, 'bad_request'], ['another site', { origin: 'https://evil.example' }, 'bad_request'], ['a look-alike', { origin: 'https://2.inflite.ai.evil.example' }, 'bad_request'], ['http', { origin: 'http://2.inflite.ai' }, 'bad_request'],
  ['another RP', { rp: 'evil.example' }, 'bad_request'], ['inside another site', { crossOrigin: true }, 'bad_request'], ['nobody verified', { verified: false }, 'cannot'], ['nobody there', { present: false }, 'bad_request'],
  ['a PRF result left in', { after: (c) => { c.clientExtensionResults = { prf: { results: { first: 'AAAA' } } }; } }, 'bad_request'], ['two names', { after: (c) => { c.rawId = 'AAAA'; } }, 'bad_request'], ['no response', { after: (c) => { (c as Record<string, unknown>).response = null; } }, 'bad_request'],
];
for (const [name, lie, want] of [...lies, ['a use passed off as a making', { type: 'webauthn.get' }, 'bad_request'], ['an id that isn’t the key’s', { after: (c) => { c.id = c.rawId = 'AAAA'; } }, 'bad_request'], ['more after the end', { after: (c) => { c.response.attestationObject = `${c.response.attestationObject}AAAA`; } }, 'bad_request']] as typeof lies)
  test(`making: ${name}`, async () => assert.equal(await code(checkMade(await new Authenticator().make(making, -7, lie), x)), want));
for (const [name, lie, want] of [...lies, ['a making passed off as a use', { type: 'webauthn.create' }, 'bad_request'], ['a changed signature', { after: (c) => { const s = bytes(c.response.signature as string); s[s.length - 1]! ^= 1; c.response.signature = b64(s); } }, 'bad_request'],
  ['a changed count', { after: (c) => { const d = bytes(c.response.authenticatorData as string); d[36] = 9; c.response.authenticatorData = b64(d); } }, 'bad_request'], ['no signature', { after: (c) => { c.response.signature = ''; } }, 'bad_request']] as typeof lies)
  test(`using: ${name}`, async () => { const on = new Authenticator(), p = await checkMade(await on.make(making), x); assert.equal(await code(checkUsed(p, await on.use(using, lie), x)), want); });

test('another passkey’s signature isn’t this one’s, nor is another kind of key', async () => {
  const on = new Authenticator(), p = await checkMade(await on.make(making), x), q = await checkMade(await on.make(making), x), r = await checkMade(await on.make(making, -257), x);
  assert.equal(await code(checkUsed(p, await on.use(using, { signWith: on.held[1] }, p.id), x)), 'bad_request'); assert.equal(await code(checkUsed(p, await on.use(using, {}, q.id), x)), 'bad_request');
  assert.equal(await code(checkUsed({ ...p, key: r.key }, await on.use(using, {}, p.id), x)), 'bad_request');
  assert.equal(await code(checkUsed({ ...p, rp: 'georgefarrowgreen.com' }, await on.use(using, {}, p.id), x)), 'bad_request', 'one made for another RP');
});
test('one that counts has to count up; one that never counts is fine', async () => {
  const on = new Authenticator({ counts: true }), p = await checkMade(await on.make(making), x), use = (count: number, had = p.count): Promise<unknown> => on.use(using, { count }).then((c) => checkUsed({ ...p, count: had } satisfies Passkey, c, x));
  assert.equal(p.count, 1); assert.deepEqual((await use(2) as { count: number }).count, 2); assert.equal(await code(use(1)), 'cannot'); assert.equal(await code(use(0)), 'cannot', 'back to none'); assert.equal(await code(use(7, 9)), 'cannot'); assert.equal((await use(4e9) as { count: number }).count, 4e9);
});
test('CBOR: what isn’t whole, or is deeper than it should be, is refused and never loops', async () => {
  const bad = ['', '5b', '5bffffffffffffffff', '9affffffff', 'bf', '81818181818181818181', 'a2010201 03'.replace(' ', ''), 'f97e00', 'c001', '1cff', '58'].map((h) => new Uint8Array(Buffer.from(h, 'hex')));
  for (const b of bad) assert.throws(() => cbor(b), { name: 'Refused' }, Buffer.from(b).toString('hex'));
  assert.deepEqual(cbor(cborOf(new Map<number, string | number>([[1, 'two'], [-3, 400]])) as Uint8Array<ArrayBuffer>).v, new Map<number, string | number>([[1, 'two'], [-3, 400]]));
  // (every way of cutting a real one short, and every byte changed: refused or fine, never a crash)
  const on = new Authenticator(), c = await on.make(making) as { id: string; response: { attestationObject: string } }, whole = bytes(c.response.attestationObject);
  for (let i = 0; i < whole.length; i++) { const cut = { ...c, response: { ...c.response, attestationObject: b64(whole.slice(0, i)) } }, flip = whole.slice(); flip[i]! ^= 0xff; assert.equal(await code(checkMade(cut, x)), 'bad_request'); await code(checkMade({ ...c, response: { ...c.response, attestationObject: b64(flip) } }, x)); }
});
