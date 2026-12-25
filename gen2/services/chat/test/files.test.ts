// Files, sealed: sent up, sent again, had by whoever was sent them, seen once and no more, and gone from both places. And groups' pictures.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, as, group, MAYA, NOW, say, TOM, world } from './fakes.ts';
import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { DAY, HOUR, MIN, keyOf } from '../src/env.ts'; import { canSay, letGo, onceDone, ready, spare, swept, whyFiles, withFiles } from '../src/files.ts'; import { plain, unseen } from '../src/pictures.ts'; import { DAILY, befriend, filled, goHome, must, recount, saidFor, sure } from '../src/store.ts';

const code = (p: Promise<unknown>) => p.then(() => 'no', (e: { code?: string; message: string }) => `${e.code} ${e.message}`), told = async (r: Response) => { const { error } = await r.json() as { error: { code: string; message: string } }; return `${error.code} ${error.message}`; };
async function start(o: Parameters<typeof world>[0] = {}) {
  const w = await world(o), { DB } = w, t = tester('chat', handlers, w.env), chat = o.home === 'gen1' ? await group(DB, [MAYA, TOM]) : (await befriend(DB, MAYA, TOM, NOW))!;
  const up = (who: string, file: string, body: string | Uint8Array, more: { once?: '1'; chat?: string; headers?: Record<string, string> } = {}) => t.raw(as(who), 'chat.file.put', { params: { id: more.chat ?? chat, file }, query: more.once ? { once: '1' } : {}, raw: body as BodyInit, headers: more.headers });
  const get = (who: string, file: string, headers?: Record<string, string>) => t.raw(as(who), 'chat.file.get', { params: { id: chat, file }, headers }), open = (who: string, file: string) => t.raw(as(who), 'chat.file.once', { params: { id: chat, file } });
  const send = async (by: string, to: string, ids: string[], at = NOW + 1) => { const m = await say(DB, chat, by, [to], at); assert.ok(await sure(DB, withFiles(DB, { chat, msg: m, by, files: ids }))); return m; };
  const room = async (a: string) => (await DB.prepare('SELECT files FROM room WHERE account = ?1').bind(a).first<number>('files')) ?? 0; return { ...w, t, chat, up, get, open, send, room };
}
/** The hour a test's clock is on isn't the service's: rows are moved back instead. */
const back = (db: D1Database, table: string, by: number) => db.prepare(`UPDATE ${table} SET "at" = "at" - ?1 WHERE "at" > 0`).bind(by).run();

test('a file goes up, and the same one again is the same file. Another under its id isn’t', async () => {
  const w = await start(); const r = await w.up(MAYA, 'cfl_1', 'sealed'); assert.equal(r.status, 200); assert.deepEqual(await r.json(), { id: 'cfl_1', size: 6 }); assert.deepEqual([...w.files.keys()], [keyOf.file(w.chat, 'cfl_1')]);
  assert.deepEqual(await (await w.up(MAYA, 'cfl_1', 'sealed')).json(), { id: 'cfl_1', size: 6 }); assert.equal(await w.room(MAYA), 6); assert.equal(await w.DB.prepare("SELECT n FROM counts WHERE account = ?1 AND what = 'filed'").bind(MAYA).first('n'), 1);
  for (const x of [await w.up(MAYA, 'cfl_1', 'other!'), await w.up(TOM, 'cfl_1', 'sealed'), await w.up(MAYA, 'cfl_1', 'sealed', { once: '1' })]) assert.match(await told(x), /^already_done/); assert.equal(new TextDecoder().decode(w.files.get(keyOf.file(w.chat, 'cfl_1'))), 'sealed');
});
test('one that didn’t get there whole leaves nothing that can be had or sent, and goes up again', async () => {
  const w = await start(), put = w.env.FILES.put; (w.env.FILES as { put: unknown }).put = async () => { throw new Error('gone away'); }; assert.equal((await w.up(MAYA, 'cfl_1', 'sealed')).status, 500); (w.env.FILES as { put: unknown }).put = put;
  assert.equal((await w.get(MAYA, 'cfl_1')).status, 404); assert.equal(await sure(w.DB, ready(w.DB, { chat: w.chat, by: MAYA, files: ['cfl_1'] })), false); assert.match(await told(await w.up(MAYA, 'cfl_1', 'other!')), /^busy/);
  assert.equal((await w.up(MAYA, 'cfl_1', 'sealed')).status, 200); assert.equal((await w.get(MAYA, 'cfl_1')).status, 200); assert.equal(await w.room(MAYA), 6); assert.equal(await sure(w.DB, ready(w.DB, { chat: w.chat, by: MAYA, files: ['cfl_1'] })), true);
  // (stopped for good: after five minutes something else may have its place)
  (w.env.FILES as { put: unknown }).put = async () => { throw new Error('gone away'); }; await w.up(MAYA, 'cfl_2', 'sealed'); (w.env.FILES as { put: unknown }).put = put; await back(w.DB, 'files', 6 * MIN); assert.equal((await w.up(MAYA, 'cfl_2', 'longer!!')).status, 200); assert.equal(await w.room(MAYA), 14);
});
test('one whose place is gone by the time its bytes are kept leaves none behind, and isn’t said to be here', async () => {
  const w = await start(), put = w.env.FILES.put, meanwhile = (sql: string) => { (w.env.FILES as { put: unknown }).put = async (k: string, v: Uint8Array) => { const r = await put(k, v); await w.DB.prepare(sql).run(); return r; }; };
  meanwhile('DELETE FROM files'); assert.match(await told(await w.up(MAYA, 'cfl_1', 'sealed')), /^not_found/); assert.equal(w.files.size, 0);
  // (the same one sent twice at once is the one that’s here)
  meanwhile("UPDATE files SET hash = substr(hash, 2) WHERE substr(hash, 1, 1) = '~'"); assert.equal((await w.up(MAYA, 'cfl_2', 'sealed')).status, 200); assert.equal((await w.get(MAYA, 'cfl_2')).status, 200);
});
test('too big, empty, no room, too many today and a chat that’s over are each said, and nothing’s kept', async () => {
  const w = await start({ room: { ROOM_FILES: '1' } }), big = new Uint8Array(26 * 1024 * 1024); assert.match(await told(await w.up(MAYA, 'cfl_1', big)), /^too_big A file sent in a chat can be up to 25 MB/); assert.match(await told(await w.up(MAYA, 'cfl_1', big, { headers: { 'content-length': '10' } })), /^too_big A file/);
  assert.match(await told(await w.up(MAYA, 'cfl_1', new Uint8Array())), /^bad_request That file’s empty/); assert.match(await told(await w.up(MAYA, 'cfl_1', big.slice(0, 2 * 1024 * 1024))), /^too_big Your chats have filled their room/);
  await w.DB.prepare("INSERT INTO counts VALUES (?1, 'filed', ?2, ?3)").bind(MAYA, new Date().toISOString().slice(0, 10), DAILY.filed).run(); assert.match(await told(await w.up(MAYA, 'cfl_1', 'x')), /^cannot That’s all for today/);
  await w.DB.prepare('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)').bind(MAYA, TOM).run(); assert.match(await told(await w.up(TOM, 'cfl_1', 'x')), /^not_found You can’t chat with them now/); assert.equal(await canSay(w.DB, TOM, w.chat), false);
  assert.equal((await w.up(ADA, 'cfl_1', 'x')).status, 404); assert.equal(w.files.size, 0); assert.equal((await all(w.DB, 'SELECT * FROM files')).length, 0); assert.equal(await w.room(MAYA), 0);
});
test('only whoever was sent the message has its file, for a year, and a browser never shows it', async () => {
  const w = await start(); await w.up(MAYA, 'cfl_1', 'sealed'); assert.equal((await w.get(MAYA, 'cfl_1')).status, 200); assert.equal((await w.get(TOM, 'cfl_1')).status, 404, 'not sent yet'); await w.send(MAYA, TOM, ['cfl_1']);
  const r = await w.get(TOM, 'cfl_1'); assert.equal(await r.text(), 'sealed'); assert.match(r.headers.get('cache-control')!, /private.*immutable/); assert.equal(r.headers.get('content-type'), 'application/octet-stream'); assert.equal(r.headers.get('content-disposition'), 'attachment'); assert.equal((await w.get(TOM, 'cfl_1', { 'if-none-match': r.headers.get('etag')! })).status, 304);
  for (const x of [await w.get(ADA, 'cfl_1'), await w.get(ADA, 'cfl_never')]) assert.match(await told(x), /^not_found/); assert.match(await told(await w.open(TOM, 'cfl_1')), /^cannot That isn’t one to be seen once/);
  // (read still after everyone’s gone back; nothing sent up)
  await w.DB.batch(goHome(w.DB, 'gen1')); assert.equal((await w.get(TOM, 'cfl_1')).status, 200); assert.match(await told(await w.up(MAYA, 'cfl_2', 'x')), /^cannot Chats haven’t moved here yet/);
});
test('a file goes with one message, its sender’s own, in the chat it was sent up to', async () => {
  const w = await start(), a = { chat: w.chat, by: MAYA, files: ['cfl_1'] }; await w.up(MAYA, 'cfl_1', 'sealed'); const g = await group(w.DB, [MAYA, TOM]);
  for (const x of [{ ...a, by: TOM }, { ...a, chat: g }, { ...a, files: ['cfl_1', 'cfl_never'] }]) { assert.equal(await sure(w.DB, withFiles(w.DB, { ...x, msg: 'msg_x' })), false); assert.match(await code(whyFiles(w.DB, x)), /^cannot One of those files isn’t here any more/); }
  assert.equal(await code(whyFiles(w.DB, a)), 'no'); await w.send(MAYA, TOM, ['cfl_1', 'cfl_1']); assert.equal(await sure(w.DB, withFiles(w.DB, { ...a, msg: 'msg_x' })), false); assert.equal(await sure(w.DB, withFiles(w.DB, { ...a, files: [], msg: 'msg_x' })), true);
});

test('once is once, with five minutes’ grace, never for its sender, and two askings at once count as one', async () => {
  const w = await start(); await w.up(MAYA, 'cfl_1', 'sealed', { once: '1' }); assert.match(await told(await w.open(MAYA, 'cfl_1')), /^cannot Only whoever you sent it to/); const m = await w.send(MAYA, TOM, ['cfl_1']);
  for (const who of [MAYA, TOM]) assert.match(await told(await w.get(who, 'cfl_1')), /^cannot That can only be opened once/); assert.match(await told(await w.open(MAYA, 'cfl_1')), /^cannot/); assert.equal((await w.open(ADA, 'cfl_1')).status, 404); assert.equal((await all(w.DB, 'SELECT * FROM opened')).length, 0);
  const both = await Promise.all([w.open(TOM, 'cfl_1'), w.open(TOM, 'cfl_1')]); assert.deepEqual(await Promise.all(both.map((r) => r.text())), ['sealed', 'sealed']); assert.equal((await all(w.DB, 'SELECT * FROM opened')).length, 1); assert.equal(both[0]!.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await saidFor(w.DB, MAYA, 's.id = ?2', [m]))[0]!.files[0]!.opened, [TOM]); await w.DB.prepare('INSERT INTO opened VALUES (?1, ?2, 1)').bind('cfl_1', ADA).run(); const seen = async (who: string) => (await saidFor(w.DB, who, 's.id = ?2', [m]))[0]!.files[0]!.opened; assert.deepEqual([(await seen(MAYA)).length, await seen(TOM)], [2, [TOM]], 'nobody but its sender hears who else has'); await w.DB.prepare('DELETE FROM opened WHERE account = ?1').bind(ADA).run(); assert.equal((await w.open(TOM, 'cfl_1')).status, 200); await back(w.DB, 'opened', 6 * MIN); assert.match(await told(await w.open(TOM, 'cfl_1')), /^cannot You’ve already opened this photo/);
});
test('one taken back in the moment it’s being opened isn’t sent', async () => {
  const w = await start(); await w.up(MAYA, 'cfl_1', 'sealed', { once: '1' }); const m = await w.send(MAYA, TOM, ['cfl_1']), real = w.DB.batch.bind(w.DB); let once = true;
  (w.DB as { batch: unknown }).batch = async (x: never) => { if (once) { once = false; await real(letGo(w.DB, [m])); } return real(x); }; assert.match(await told(await w.open(TOM, 'cfl_1')), /^not_found/); assert.equal((await all(w.DB, 'SELECT * FROM opened')).length, 0);
});
test('one seen by everyone goes, one nobody’s opened goes after a fortnight, and the message says so', async () => {
  const w = await start(), now = Date.now(); for (const id of ['cfl_seen', 'cfl_not', 'cfl_old']) await w.up(MAYA, id, 'sealed', { once: '1' }); const seen = await w.send(MAYA, TOM, ['cfl_seen'], now), not = await w.send(MAYA, TOM, ['cfl_not'], now + 1), old = await w.send(MAYA, TOM, ['cfl_old'], now + 2);
  await w.open(TOM, 'cfl_seen'); assert.deepEqual(await onceDone(w.env, now), [], 'within the grace'); await w.DB.prepare('UPDATE said SET "at" = ?2 WHERE id = ?1').bind(old, now - 15 * DAY).run();
  assert.deepEqual((await onceDone(w.env, now + 6 * MIN)).sort(), [MAYA, TOM]); assert.deepEqual([...w.files.keys()], [keyOf.file(w.chat, 'cfl_not')]); assert.equal(await w.room(MAYA), 6); const gone = async (m: string) => (await saidFor(w.DB, TOM, 's.id = ?2', [m]))[0]!.files[0]!.gone;
  assert.deepEqual([await gone(seen), await gone(not), await gone(old)], [true, false, true]); assert.match(await told(await w.open(TOM, 'cfl_old')), /^not_found That isn’t here any more/); assert.deepEqual(await onceDone(w.env, now + 6 * MIN), []); await w.DB.batch([recount(w.DB, MAYA, NOW)]); assert.equal(await w.room(MAYA), 6);
});
test('one never sent goes after a day, unless it’s waiting to go later. One let go of goes at once', async () => {
  const w = await start(), now = Date.now(); for (const id of ['cfl_new', 'cfl_old', 'cfl_later', 'cfl_sent', 'cfl_put_off']) await w.up(MAYA, id, 'sealed'); const m = await w.send(MAYA, TOM, ['cfl_sent']);
  await w.DB.prepare(`UPDATE files SET "at" = ?1 WHERE id <> 'cfl_new'`).bind(now - 25 * HOUR).run(); await w.DB.prepare(`INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, hash) VALUES ('msg_l', ?1, ?2, ?3, 'k', 'b', '{}', '["cfl_later"]', 'h')`).bind(w.chat, MAYA, now + DAY).run(); await w.DB.batch(spare(w.DB, ['cfl_put_off'], now));
  const has = () => [...w.files.keys()].map((k) => k.split('/')[1]).sort(); await swept(w.env, now); assert.deepEqual(has(), ['cfl_later', 'cfl_new', 'cfl_put_off', 'cfl_sent']); assert.equal(await w.room(MAYA), 24);
  // (the words and the room go in one batch, and the bytes after, however late)
  await w.DB.batch(letGo(w.DB, [m])); assert.equal(await w.room(MAYA), 18); assert.equal((await w.get(MAYA, 'cfl_sent')).status, 404); await swept(w.env, now); assert.ok(!has().includes('cfl_sent')); assert.equal(await w.room(MAYA), 18); assert.equal((await all(w.DB, 'SELECT id FROM files')).length, 3); await swept(w.env, now + 2 * HOUR); assert.ok(!has().includes('cfl_put_off'));
});
test('if the bytes can’t be deleted the row stays, and it’s tried again', async () => {
  const w = await start(), del = w.env.FILES.delete; await w.up(MAYA, 'cfl_1', 'sealed'); const m = await w.send(MAYA, TOM, ['cfl_1']); await w.DB.batch(letGo(w.DB, [m])); (w.env.FILES as { delete: unknown }).delete = async () => { throw new Error('gone away'); }; await assert.rejects(swept(w.env, NOW)); assert.equal((await all(w.DB, 'SELECT id FROM files')).length, 1);
  (w.env.FILES as { delete: unknown }).delete = del; await swept(w.env, NOW); assert.equal(w.files.size, 0); assert.equal((await all(w.DB, 'SELECT id FROM files')).length, 0); assert.ok(await sure(w.DB, [must(w.DB, 'SELECT 1'), filled(w.DB, MAYA, {})]));
});

/* ---- a group's picture ---- */
const seg = (mark: number, ...b: number[]) => [0xff, mark, (b.length + 2) >> 8, (b.length + 2) & 255, ...b], text = (s: string) => [...s].map((c) => c.charCodeAt(0));
/** A JPEG, as far as its parts go. */
const jpeg = ({ w = 400, h = 300, said = [] as number[], after = [] as number[] } = {}) => new Uint8Array([0xff, 0xd8, ...seg(0xe0, ...text('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0), ...said, ...seg(0xdb, ...new Array<number>(65).fill(1)), ...seg(0xc0, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0), ...seg(0xda, 1, 1, 0, 0, 63, 0), 1, 2, 0xff, 0, 3, 0xff, 0xd0, 4, 0xff, 0xd9, ...after]);
test('a group’s picture keeps nothing its camera wrote, and nothing after its end', () => {
  const secret = seg(0xe1, ...text('Exif\0\0 51.5 -0.1')), note = seg(0xfe, ...text('Taken by Maya')); const out = plain(jpeg({ said: [...secret, ...note], after: [...jpeg({ said: secret })] })); assert.deepEqual(out, plain(jpeg())); assert.ok(!new TextDecoder('latin1').decode(out).includes('Exif')); assert.deepEqual(out, jpeg());
  assert.throws(() => plain(new Uint8Array(text('GIF89a'))), /isn’t a JPEG/); for (const n of [2, 10, 60, jpeg().length - 2]) assert.throws(() => plain(jpeg().slice(0, n)), /didn’t arrive whole/); assert.throws(() => plain(jpeg({ w: 9000 })), /9,000 by 300 pixels/);
});
test('it’s set by anyone in the group, had by whoever’s in it now, and the one before goes', async () => {
  const w = await start(), g = await group(w.DB, [MAYA, TOM]), set = (who: string, b: Uint8Array, id = g) => w.t.raw(as(who), 'chat.picture', { params: { id }, raw: b as BodyInit }), get = (who: string, hash: string, headers?: Record<string, string>) => w.t.raw(as(who), 'chat.picture.get', { params: { id: g, hash }, headers });
  const one = (await (await set(TOM, jpeg())).json() as { picture: string }).picture, r = await get(MAYA, one); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), jpeg()); assert.equal((await get(MAYA, one, { 'if-none-match': r.headers.get('etag')! })).status, 304); assert.equal((await get(ADA, one)).status, 404); assert.deepEqual(await (await set(MAYA, jpeg())).json(), { picture: one });
  const two = (await (await set(MAYA, jpeg({ w: 500 }))).json() as { picture: string }).picture; assert.notEqual(two, one); assert.deepEqual([...w.files.keys()], [keyOf.picture(g, two)]); assert.equal((await get(MAYA, one)).status, 404); assert.match(await told(await set(MAYA, jpeg(), w.chat)), /^cannot Only a group/); assert.equal((await set(ADA, jpeg())).status, 404);
  assert.match(await told(await set(MAYA, new Uint8Array(500 * 1024))), /^too_big That picture is over 400 KB/); await unseen(w.env); assert.equal(w.files.size, 1); await w.DB.prepare('UPDATE members SET left = 1 WHERE chat = ?1').bind(g).run(); assert.equal((await get(MAYA, two)).status, 404); await unseen(w.env); assert.equal(w.files.size, 0);
});
test('two changing it at once leave only the one it has', async () => {
  const w = await start(), g = await group(w.DB, [MAYA, TOM]), set = (who: string, b: Uint8Array) => w.t.raw(as(who), 'chat.picture', { params: { id: g }, raw: b as BodyInit }); await set(MAYA, jpeg()); const real = w.env.FILES.delete; let once = true;
  // (Tom's is set as Maya's is tidying away the one before)
  (w.env.FILES as { delete: unknown }).delete = async (k: string) => { if (once) { once = false; await set(TOM, jpeg({ w: 600 })); } return real(k); }; await set(MAYA, jpeg({ w: 500 })); assert.deepEqual([...w.files.keys()], [keyOf.picture(g, (await w.DB.prepare('SELECT picture FROM chats WHERE id = ?1').bind(g).first<string>('picture'))!)]);
});
