// A second key (packages/crypto/docs/keys.md, "The second lock") that changes while Chat's open: made on another of their devices, or new with a new account key. What's locked to it by
// then opens without the page being opened again, and so do the groups' lists. (Invented people, all of them.)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newSeed, secondOf, type Mine } from '@inflite/crypto';
import { ADA, MAYA, TOM, nap, phone, until, world, type World } from './chat-world.ts';

const has = (w: World, account: string, kem: string) => w.ok(w.system(account), 'chat.enter', { body: { name: 'Maya', handle: 'maya', key: w.mine(account).key, kem } }).then(() => { w.told(w.touched.map((space) => ({ space, kind: 'chat' }))); });
for (const [name, had] of [['the first, made on another device', false], ['another, with a new account key', true]] as const) test(`${name}: messages and a new group both open here, and what’s said here goes`, async () => {
  const w = await world([MAYA, TOM, ADA]), [one, two] = [newSeed(), newSeed()], k = w.mine(MAYA); for (const [a, b] of [[MAYA, TOM], [TOM, ADA], [MAYA, ADA]] as const) await w.pair(a, b); const chat = await w.pair(MAYA, TOM); if (had) await has(w, MAYA, await secondOf(one));
  let looks = 0, mine: Mine[] = [{ ...k, ...(had ? { kems: [one] } : {}) }]; const m = await phone(w, MAYA, { keys: () => mine, renew: async () => { looks++; await nap(20); mine = [{ ...k, kems: had ? [two, one] : [one] }]; } }), t = await phone(w, TOM);
  await t.h.say(chat, { t: 'Eight at the bridge' }); await t.gone(); await m.look(); assert.equal(looks, 0); await has(w, MAYA, await secondOf(had ? two : one)); await t.look(); const g = await t.h.group('Saturday walk', [MAYA, ADA]); await t.h.say(chat, { t: 'Bring a lamp' }); await t.h.say(g, { t: 'Who has the map' }); await t.gone(); await m.look();
  await until(async () => (await m.words(chat)).includes('Bring a lamp') && (await m.words(g)).includes('Who has the map'), 'both to open'); assert.ok((await m.words(chat)).includes('Eight at the bridge')); await until(() => m.h.groups.who(g).state === 'right', 'the group to be right');
  await m.h.say(g, { t: 'It’s in my bag' }); await m.gone(); assert.equal(looks, 1, 'it looks once for each'); m.stop(); t.stop(); await nap(20);
});
test('put beside the one that’s open here, with nothing said by InFlite: what wouldn’t open is looked at again', async () => {
  const w = await world([MAYA, TOM]), seed = newSeed(), k = w.mine(MAYA), chat = await w.pair(MAYA, TOM); let mine: Mine[] = [k]; await has(w, MAYA, await secondOf(seed)); const m = await phone(w, MAYA, { keys: () => mine, renew: async () => { throw new Error('away'); } }), t = await phone(w, TOM);
  await t.h.say(chat, { t: 'Bring a lamp' }); await t.gone(); await m.look(); assert.deepEqual(await m.words(chat), ['(locked)']); mine = [{ ...k, kems: [seed] }]; await m.h.rekeyed(); assert.deepEqual(await m.words(chat), ['Bring a lamp']); m.stop(); t.stop(); await nap(20);
});
