// What's to be said later: kept, changed and put away by whoever wrote it, and nobody else ever knows it's there.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, as, group, MAYA, say, TOM, world } from './fakes.ts';
import { tester } from '@inflite/server/testing.ts'; import { iso } from '@inflite/server';
import { handlers } from '../src/handlers.ts'; import { DAY, HOUR, MIN, keyOf } from '../src/env.ts'; import { changes } from '../src/feed.ts'; import { swept } from '../src/files.ts'; import { DAILY, befriend, goHome, laterFor, leave, MOST } from '../src/store.ts';

const K = 'K'.repeat(87), told = (r: { ok: boolean; error?: { code: string; message: string } }) => r.ok ? 'yes' : `${r.error!.code} ${r.error!.message}`;
async function start() {
  const w = await world(), { DB } = w, t = tester('chat', handlers, w.env), pair = (await befriend(DB, MAYA, TOM, Date.now()))!, both = await group(DB, [MAYA, TOM, ADA]);
  const to = (people: string[]) => Object.fromEntries(people.map((a) => [a, `for_${a}`])), body = (more: object = {}) => ({ due: iso(Date.now() + HOUR), key: K, body: 'sealed', wraps: to([MAYA, TOM]), files: [] as string[], ...more });
  const put = (more: object = {}, o: { who?: string; chat?: string; msg?: string } = {}) => t.call(as(o.who ?? MAYA), 'chat.later.put', { params: { id: o.chat ?? pair, msg: o.msg ?? 'msg_1' }, body: body(more) as never }), drop = (msg = 'msg_1', who = MAYA, chat = pair) => t.call(as(who), 'chat.later.drop', { params: { id: chat, msg } });
  const inGroup = (more: object = {}, o: object = {}) => put({ wraps: to([MAYA, TOM, ADA]), list: 1, ...more }, { chat: both, ...o }); return { ...w, t, pair, both, to, body, put, drop, inGroup };
}

test('it’s kept, given back only to whoever wrote it, and sent twice it’s one', async () => {
  const w = await start(), due = iso(Date.now() + HOUR), a = await w.put({ due }); assert.equal(told(a), 'yes'); assert.deepEqual(a.ok && a.touched!.map((x) => x.space), [MAYA]); assert.deepEqual(a.ok && a.body, { later: { id: 'msg_1', chat: w.pair, due, key: K, body: 'sealed', wrap: `for_${MAYA}`, files: [], version: 1 } });
  const again = await w.put({ due }); assert.deepEqual(again.ok && again.body, a.ok && a.body); assert.equal((await laterFor(w.DB, MAYA)).length, 1); assert.deepEqual(await laterFor(w.DB, TOM), []); assert.equal((await all(w.DB, "SELECT * FROM feed WHERE account = ?1 AND kind = 'later'", TOM)).length, 0); assert.equal((await all(w.DB, 'SELECT * FROM said')).length, 0);
  assert.match(told(await w.put({ due, body: 'other' })), /^already_done/); assert.match(told(await w.put({ due }, { who: TOM })), /^already_done/); assert.equal(await w.DB.prepare("SELECT n FROM counts WHERE what = 'said'").first('n'), 1); assert.match(told(await w.put({}, { msg: await say(w.DB, w.pair, MAYA, [TOM], Date.now()) })), /^already_done That’s already been sent/);
});
test('a minute to a year ahead, and nothing else', async () => {
  const w = await start(); for (const due of [Date.now() - DAY, Date.now(), Date.now() + 30e3, Date.now() + 400 * DAY]) assert.match(told(await w.put({ due: iso(due) })), /^bad_request Choose a time from a minute to a year from now/); assert.equal(told(await w.put({ due: iso(Date.now() + MIN) })), 'yes'); assert.equal(told(await w.put({ due: iso(Date.now() + 365 * DAY) }, { msg: 'msg_2' })), 'yes');
});
test('it’s for exactly who’s in the chat now, by the list there is now', async () => {
  const w = await start(); assert.equal(told(await w.inGroup()), 'yes'); for (const more of [{ list: 0 }, { list: 2 }, { wraps: w.to([MAYA, TOM]) }, { wraps: w.to([MAYA, TOM, ADA, 'acc_sam']) }, { wraps: w.to([MAYA, TOM, 'acc_sam']) }]) assert.match(told(await w.inGroup(more, { msg: 'msg_2' })), /^changed_elsewhere Someone’s joined or left since/);
  assert.match(told(await w.inGroup({ list: undefined }, { msg: 'msg_2' })), /^bad_request/); await w.DB.batch([leave(w.DB, w.both, TOM)]); assert.match(told(await w.inGroup({}, { msg: 'msg_2' })), /^changed_elsewhere/); assert.equal((await w.inGroup({}, { who: 'acc_sam', msg: 'msg_3' })).ok, false); assert.match(told(await w.put({}, { who: ADA, msg: 'msg_4' })), /^not_found/);
  await w.DB.prepare('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)').bind(TOM, MAYA).run(); assert.match(told(await w.put({}, { msg: 'msg_5' })), /^not_found You can’t chat with them now/); await w.DB.prepare('DELETE FROM blocks').run(); await w.DB.prepare('UPDATE chats SET ended = 1 WHERE id = ?1').bind(w.pair).run(); assert.match(told(await w.put({}, { msg: 'msg_5' })), /^not_found You can’t chat with them now/);
});
test('changed by the version it was, on one device and not two, and changing it starts it again if it was stuck', async () => {
  const w = await start(); await w.put(); await w.DB.prepare("UPDATE later SET stuck = 'keys'").run(); const r = await w.put({ body: 'other', version: 1 }); assert.equal(told(r), 'yes'); assert.deepEqual((await laterFor(w.DB, MAYA)).map((l) => [l.version, l.body, l.stuck]), [[2, 'other', undefined]]); assert.deepEqual(r.ok && r.body, { later: (await laterFor(w.DB, MAYA))[0] });
  const late = await w.put({ body: 'third', version: 1 }); assert.match(told(late), /^changed_elsewhere That was changed on another device/); assert.equal(!late.ok && late.error.current, 2); assert.match(told(await w.put({ version: 1 }, { msg: 'msg_never' })), /^not_found That isn’t waiting to go any more/);
  const same = { due: iso(Date.now() + 2 * HOUR), body: 'fourth', version: 2 }, x = await w.put(same), y = await w.put(same); assert.deepEqual(x.ok && x.body, y.ok && y.body, 'the answer to the first didn’t get back');
});
test('files go with it: none that aren’t whole and theirs, and one taken out of it is let go of', async () => {
  const w = await start(); assert.match(told(await w.put({ files: ['cfl_1'] })), /^cannot One of those files isn’t here any more/); for (const file of ['cfl_1', 'cfl_2']) await w.t.raw(as(MAYA), 'chat.file.put', { params: { id: w.pair, file }, raw: 'x' });
  assert.equal(told(await w.put({ files: ['cfl_1', 'cfl_2'] })), 'yes'); await swept(w.env, Date.now() + 3 * DAY); assert.equal(w.files.size, 2); assert.equal(told(await w.put({ files: ['cfl_2'], version: 1 })), 'yes'); await swept(w.env, Date.now() + 3 * DAY); assert.deepEqual([...w.files.keys()], [keyOf.file(w.pair, 'cfl_2')]);
  assert.equal(told(await w.drop()), 'yes'); await swept(w.env, Date.now() + 3 * DAY); assert.equal(w.files.size, 0);
});
test('put away it’s gone for each of their devices, twice is once, and nobody else can', async () => {
  const w = await start(); await w.put(); assert.equal(told(await w.drop('msg_1', TOM)), 'yes'); assert.equal((await laterFor(w.DB, MAYA)).length, 1); const { seq } = (await w.DB.prepare('SELECT seq FROM people WHERE account = ?1').bind(MAYA).first<{ seq: number }>())!;
  assert.equal(told(await w.drop()), 'yes'); assert.equal(told(await w.drop()), 'yes'); assert.deepEqual(await laterFor(w.DB, MAYA), []); const c = await changes(w.DB, MAYA, seq, 50); assert.deepEqual(!c.again && c.rows.map((r) => `${r.kind} ${r.id}`), ['out later msg_1']);
  // (and once it's been said it can't be)
  assert.match(told(await w.drop(await say(w.DB, w.pair, MAYA, [TOM], Date.now()))), /^cannot That’s already been sent/); await w.put({}, { msg: 'msg_2' }); await w.DB.batch(goHome(w.DB, 'gen1')); assert.match(told(await w.put({}, { msg: 'msg_3' })), /^cannot Chats haven’t moved here yet/); assert.equal(told(await w.drop('msg_2')), 'yes');
});
test('deleted on one device, it isn’t put back by another that never heard it had got here', async () => {
  const w = await start(), due = iso(Date.now() + HOUR); await w.put({ due }); await w.drop(); assert.match(told(await w.put({ due })), /^already_done You deleted that/); assert.deepEqual(await laterFor(w.DB, MAYA), []); assert.equal(told(await w.put({ due }, { msg: 'msg_2' })), 'yes');
});
test('two hundred may wait, and what’s written counts for today', async () => {
  const w = await start(); await w.DB.prepare(`INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, hash) SELECT 'msg_f' || value, ?1, ?2, ?3, 'k', 'b', '{}', '[]', 'h' FROM json_each(?4)`).bind(w.pair, MAYA, Date.now() + DAY, JSON.stringify(Array.from({ length: MOST.later }, (_, i) => i))).run();
  assert.match(told(await w.put()), /^cannot 200 messages are waiting to go\. Delete one first\./); assert.equal(told(await w.put({}, { who: TOM })), 'yes'); await w.DB.prepare('DELETE FROM later').run(); assert.equal(told(await w.put()), 'yes');
  await w.DB.prepare("UPDATE counts SET n = ?1 WHERE what = 'said'").bind(DAILY.said).run(); assert.match(told(await w.put({}, { msg: 'msg_2' })), /^cannot That’s all for today/); assert.equal(told(await w.put({ body: 'other', version: 1 })), 'yes', 'changing one isn’t another');
});
