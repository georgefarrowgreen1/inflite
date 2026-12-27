// Someone's second key in Chat: it's identity's to say, their friends are given it, and having one changes nothing about who they are.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { ADA, group, MAYA, TOM } from './fakes.ts'; import { chat, device } from './people.ts'; import { chatsFor, laterFor, peopleFor, personOf } from '../src/store.ts';

const K = (c: string) => c.repeat(87), S = (c: string) => c.repeat(1579), enter = (w: Awaited<ReturnType<typeof chat>>, who: string, body: object) => w.ok(w.system(who), 'chat.enter', { body: { name: who.slice(4).replace(/^./, (c) => c.toUpperCase()), key: K('E'), ...body } as never });
const theirs = async (w: Awaited<ReturnType<typeof chat>>, me: string, who: string) => (await peopleFor(w.DB, me, [who]))[0]!.kem;

test('one that’s made reaches each of their friends’ devices, and isn’t another key', async () => {
  const w = await chat(); await w.friends(MAYA, TOM); const g = await group(w.DB, [MAYA, TOM, ADA]), pair = (await chatsFor(w.DB, MAYA)).find((c) => c.kind === 'pair')!.id; for (const a of [MAYA, TOM, ADA]) await enter(w, a, {}); const d = [MAYA, TOM, ADA].map((a) => device(w.DB, a)); for (const x of d) await x.sync();
  await w.DB.prepare('INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, hash) VALUES (\'msg_1\', ?1, ?2, 9e14, ?3, \'b\', ?4, \'[]\', \'h\')').bind(pair, MAYA, K('E'), JSON.stringify({ [MAYA]: 'w', [TOM]: 'w' })).run(); const lists = async () => (await w.DB.prepare('SELECT list FROM chats WHERE id = ?1').bind(g).first<number>('list')), had = await lists();
  assert.equal(await theirs(w, MAYA, TOM), undefined); assert.deepEqual(await enter(w, TOM, { kem: S('A') }), { changed: true }); assert.deepEqual(w.touched, [ADA, MAYA, TOM]); assert.equal(await theirs(w, MAYA, TOM), S('A')); for (const x of d) { await x.sync(); await x.right('a second key'); }
  assert.equal(await lists(), had, 'no group’s list is any different'); assert.equal((await laterFor(w.DB, MAYA))[0]!.stuck, undefined, 'and nothing that was waiting to go to them is asked about'); assert.deepEqual(await enter(w, TOM, { kem: S('A') }), { changed: false });
});
test('their own devices hear that there is one; somebody else can’t say so for them; and it goes with the key it’s beside', async () => {
  const w = await chat(), start = async () => (await w.ok(MAYA, 'chat.start')).me; await enter(w, MAYA, {}); assert.equal('second' in await start(), false); assert.match(await w.no(MAYA, 'chat.enter', { body: { name: 'Maya', key: K('E'), kem: S('B') } }), /^not_found/); await enter(w, MAYA, { kem: S('A') }); assert.equal((await start()).second, true);
  await enter(w, MAYA, { key: null }); assert.equal((await personOf(w.DB, MAYA))!.kem, S('A'), 'one that isn’t known just now is left as it was'); await enter(w, MAYA, { key: K('N') }); assert.equal((await personOf(w.DB, MAYA))!.kem, null, 'started again on a device from before'); await enter(w, MAYA, { key: K('N'), kem: S('C') }); assert.equal((await personOf(w.DB, MAYA))!.kem, S('C'));
});
