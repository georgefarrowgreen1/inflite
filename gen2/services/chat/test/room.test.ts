// How much of someone's room their chats fill. (What counts for whom is each write's own, in the same batch: said, files and later have those tests.)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { all, group, MAYA, NOW, say, TOM } from './fakes.ts';
import { chat, listOf } from './people.ts'; import { recount, sizeOf } from '../src/store.ts';

test('nothing yet, what they’ve said, and the most there may be. It’s whoever sent it that fills theirs', async () => {
  const w = await chat({ room: { ROOM_WORDS: '2', ROOM_FILES: '3' } }), most = { words: 2 * 1024 ** 2, files: 3 * 1024 ** 2 }; assert.deepEqual(await w.ok(MAYA, 'chat.room'), { words: 0, files: 0, most }); const g = await group(w.DB, [MAYA, TOM]); await say(w.DB, g, MAYA, [TOM], NOW); assert.deepEqual(await w.ok(MAYA, 'chat.room'), { words: 6 + `for ${MAYA}for ${TOM}`.length, files: 0, most }); assert.deepEqual(await w.ok(TOM, 'chat.room'), { words: 0, files: 0, most });
});
test('a group’s lists count for whoever sealed them, as counting it afresh finds, and one that’s refused counts for nothing', async () => {
  const w = await chat(); await w.friends(MAYA, TOM); const j = listOf(1, [MAYA, TOM]), room = async () => (await w.ok(MAYA, 'chat.room')).words; await w.ok(MAYA, 'chat.group', { body: { id: 'cht_1', name: 'x', people: [TOM], join: j } }); assert.equal(await room(), sizeOf(j.body, j.wraps)); assert.match(await w.no(MAYA, 'chat.out', { params: { id: 'cht_1', account: TOM }, body: { join: listOf(9, [MAYA]) } }), /^changed_elsewhere/); const was = await room(); await w.DB.batch([recount(w.DB, MAYA, NOW)]); assert.equal(await room(), was); assert.equal((await all(w.DB, "SELECT n FROM counts WHERE account = ?1 AND what = 'words'", MAYA))[0]!.n, was);
});
test('everyone’s gone back, and it’s still there to see. Before anyone’s come there’s none', async () => {
  const w = await chat(); await w.DB.prepare("UPDATE facts SET v = 'gen1' WHERE k = 'home'").run(); assert.equal((await w.ok(MAYA, 'chat.room')).words, 0); assert.match(await (await chat({ home: 'gen1' })).no(MAYA, 'chat.room'), /haven’t moved here yet/);
});
