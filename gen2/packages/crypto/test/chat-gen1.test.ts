import { test } from 'node:test'; import assert from 'node:assert/strict';
import { gen1 as older, openGen1File, openGen1Group, openGen1Said, pairGen1, safetyGen1 } from '../src/index.ts'; import * as all from '../src/chat-gen1.ts';
import { gen1 as make, olderOf } from '../../../tools/chat-vectors.mjs'; import { chat, pairOf, type Who } from './chat-lib.ts'; import { b, un, why } from './lib.ts';
const { people, gen1: v } = chat, pub = (w: Who) => older.toJwk(people[w].key), base = async (a: Who, w: Who) => pairGen1((await pairOf(a)).privateKey, pub(w)), named = (id: string) => (Object.keys(people) as Who[]).find((w) => people[w].id === id)!;

test('everything the first generation locked opens, for either of them', async () => {
  assert.deepEqual(v.pairs.map((p) => p.meta.type), [...all.TYPES, 'msg']);
  for (const { meta, sealed, says } of v.pairs) for (const [me, them] of [[named(meta.from), named(meta.to)], [named(meta.to), named(meta.from)]] as const) assert.deepEqual(await openGen1Said(await base(me, them), meta, sealed), says, meta.type);
});
test('a pair’s doesn’t open as another kind, message or person’s, nor once it’s changed', async () => {
  const { meta, sealed } = v.pairs[0]!, k = await base('tom', 'maya'), shut = why('wrong_key');
  for (const other of [{ ...meta, type: 'react' as const }, { ...meta, id: 'x' }, { ...meta, from: meta.to, to: meta.from }]) await assert.rejects(openGen1Said(k, other, sealed), shut);
  await assert.rejects(openGen1Said(await base('ada', 'maya'), meta, sealed), shut); const e = JSON.parse(sealed) as { d: string }; await assert.rejects(openGen1Said(k, meta, JSON.stringify({ ...e, d: (e.d[0] === 'A' ? 'B' : 'A') + e.d.slice(1) })), shut);
  // the newer kind passed off as the older, which bound less
  await assert.rejects(openGen1Said(k, meta, JSON.stringify({ ...e, v: 1 })), shut);
  for (const bad of ['', 'null', '{}', '{"v":3}', '{"v":2}', '{"v":2,"s":"?","iv":"","d":""}']) await assert.rejects(openGen1Said(k, meta, bad), why('unsupported'), bad); await assert.rejects(openGen1Said(k, { ...meta, type: 'other' as never }, sealed), why('unsupported'));
});
test('a group’s opens for each person in it, with their own key to it', async () => {
  assert.equal(v.groups.length, 3); for (const { meta, body, boxes, says } of v.groups) for (const w of Object.keys(boxes) as Who[]) assert.deepEqual(await openGen1Group(await base(w, 'maya'), { ...meta, to: people[w].id }, boxes[w], body), says);
});
test('nobody in a group can put other words in someone’s message', async () => {
  const { meta, boxes, body } = v.groups[0]!, tom = await base('tom', 'maya'), at = { ...meta, to: people.tom.id };
  const { k } = await openGen1Said<{ k: string }>(tom, { type: 'wrap', id: meta.id, from: meta.from, to: at.to }, boxes.tom), key = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64'), 'AES-GCM', false, ['encrypt']);
  // Ada, who has the message's key, locks something else with it, as either kind there's been
  for (const n of [1, 2]) {
    const iv = new Uint8Array(12), aad = n === 2 ? `inflight/group/v2|msg|${meta.id}|${meta.from}|${meta.group}` : `inflight/group/v1|${meta.id}|${meta.from}|${meta.group}`, d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: Buffer.from(aad) }, key, Buffer.from('{"t":"Not Maya’s"}'));
    await assert.rejects(openGen1Group(tom, at, boxes.tom, JSON.stringify({ v: n, iv: Buffer.from(iv).toString('base64'), d: Buffer.from(d).toString('base64') })), why('wrong_key'));
  }
  // …and a newer body needs a hash to go by
  const bare = await all.seal(await base('maya', 'tom'), { type: 'wrap', id: meta.id, from: meta.from, to: at.to }, { k }); await assert.rejects(openGen1Group(tom, at, bare, body), why('wrong_key'));
});
test('photos and recordings open, each only as what it is', async () => {
  for (const f of v.files) { assert.equal(b(await openGen1File(f.id, f, un(f.data), f.kind)), f.plain); await assert.rejects(openGen1File(f.id, f, un(f.data), f.kind === 'photo' ? 'voice' : 'photo'), why('wrong_key')); await assert.rejects(openGen1File('x', f, un(f.data), f.kind), why('wrong_key')); }
});
test('the number it shows for a friend is the same here, whoever looks', async () => {
  assert.deepEqual(await safetyGen1(people.maya.id, pub('maya'), people.tom.id, pub('tom')), v.safety.digits); assert.deepEqual(await safetyGen1(people.tom.id, pub('tom'), people.maya.id, pub('maya')), v.safety.digits);
});

/* Against the first generation's own client, when its repository is beside this one. */
interface E2E {
  importPriv(j: JsonWebKey): Promise<CryptoKey>; pair(p: CryptoKey, j: object): Promise<CryptoKey>; open(b: CryptoKey, m: object, s: string): Promise<unknown>; openGroup(m: object, key: string, body: string): Promise<unknown>; openPhoto(id: string, p: object, data: Uint8Array, kind: string): Promise<ArrayBuffer>; hash(s: string): Promise<string>;
}
const old = await olderOf() as E2E | null, skip = old ? false : 'the first generation isn’t beside this repository';
test('its own file still makes the very same examples', { skip }, async () => { assert.deepEqual(await make(old), v); });
test('what’s locked here for going back opens in its own code', { skip }, async () => {
  const theirs = await old!.pair(await old!.importPriv(people.tom.jwk), pub('maya')), mine = await base('maya', 'tom'), says = { t: 'Back again', z: '   ' };
  for (const type of all.TYPES) { const meta = { type, id: `m-${type}`, from: people.maya.id, to: people.tom.id }; assert.deepEqual(await old!.open(theirs, meta, await all.seal(mine, meta, says)), says); }
  for (const type of ['msg', 'react'] as const) {
    const meta = { type, id: 'g1', from: people.maya.id, group: 'kites' }, { body, key, h } = await all.sealGroup(meta, says), wrap = { type: 'wrap' as const, id: 'g1', from: people.maya.id, to: people.tom.id }, box = await all.seal(mine, wrap, { k: key, h });
    const w = await old!.open(theirs, wrap, box) as { k: string; h: string }; assert.equal(await old!.hash(body), w.h); assert.deepEqual(await old!.openGroup(meta, w.k, body), says); assert.deepEqual(await openGen1Group(await base('tom', 'maya'), { ...meta, to: people.tom.id }, box, body), says);
  }
  const bytes = crypto.getRandomValues(new Uint8Array(50_000)); for (const kind of ['photo', 'voice'] as const) { const f = await all.sealPhoto('p1', bytes, kind); assert.deepEqual(new Uint8Array(await old!.openPhoto('p1', f, f.data, kind)), bytes); }
});
