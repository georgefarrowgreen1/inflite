// The clock: what was to go later goes once, or says why it didn't; what's had its time goes; and one part failing leaves the rest.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, as, group, MAYA, NOW, person, say, TOM, world } from './fakes.ts';
import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { DAY, HOUR, MIN, keyOf } from '../src/env.ts'; import { changes, spread } from '../src/feed.ts'; import { withFiles } from '../src/files.ts'; import { befriend, chatFor, goHome, homeOf, laterFor, leave, recount, saidFor, sure, tie } from '../src/store.ts'; import { tick } from '../src/timer.ts';

const K = 'K'.repeat(87);
async function start(o: Parameters<typeof world>[0] = {}) {
  const w = await world(o), { DB, env, jobs } = w, pair = (await befriend(DB, MAYA, TOM, NOW))!, both = await group(DB, [MAYA, TOM, ADA]);
  // (nobody's owed word of where chats live, unless a test is about that)
  await DB.prepare("UPDATE facts SET v = (SELECT v FROM facts WHERE k = 'home') WHERE k = 'told'").run();
  const later = (id: string, due: number, { chat = pair, by = MAYA, files = [], named }: { chat?: string; by?: string; files?: string[]; named?: string[] } = {}) => DB.prepare('INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, named, hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)').bind(id, chat, by, due, K, 'sealed', JSON.stringify(Object.fromEntries((chat === pair ? [MAYA, TOM] : [MAYA, TOM, ADA]).map((a) => [a, `for ${a}`]))), JSON.stringify(files), named ? JSON.stringify(named) : null, 'h').run();
  const file = async (id: string, chat: string, by: string, once = 0) => { await DB.prepare('INSERT INTO files (id, chat, "by", size, hash, once, "at") VALUES (?1, ?2, ?3, 5, ?4, ?5, ?6)').bind(id, chat, by, 'h', once, NOW).run(); await env.FILES.put(keyOf.file(chat, id), 'bytes'); await DB.batch([recount(DB, by, NOW)]); };
  const run = async (now: number) => { jobs.length = 0; await tick(env, now); return jobs.flatMap((j) => (j.tell ?? []).map((x) => ({ ...x, account: j.account }))); }, touched = () => [...new Set(jobs.flatMap((j) => (j.touched ?? []).map((x) => x.space)))].sort();
  const texts = (id: string) => all<{ by: string; form: number; at: number }>(DB, 'SELECT * FROM said WHERE id = ?1', id), stuck = async (id: string) => (await DB.prepare('SELECT stuck FROM later WHERE id = ?1').bind(id).first<{ stuck: string | null }>())?.stuck;
  return { ...w, pair, both, later, file, run, touched, texts, stuck };
}
/** A batch that fails when what it's of matches, as a database that's gone away does. */
const failing = (db: D1Database, on: RegExp) => { const real = db.prepare.bind(db); let n = 0; (db as { prepare: unknown }).prepare = (sql: string) => { if (on.test(sql)) { n++; throw new Error('D1_ERROR: gone away'); } return real(sql); }; return { times: () => n, mend: () => { (db as { prepare: unknown }).prepare = real; } }; };

test('it’s said when it’s due and not before, with its place given then, and they’re told', async () => {
  const w = await start(); await w.file('cfl_1', w.pair, MAYA); await w.later('msg_l', NOW + HOUR, { files: ['cfl_1'] }); await w.run(NOW + HOUR - 1); assert.equal((await w.texts('msg_l')).length, 0); const before = await say(w.DB, w.pair, TOM, [MAYA], NOW + 30 * MIN);
  const told = await w.run(NOW + HOUR); const [s] = await w.texts('msg_l'); assert.deepEqual([s!.by, s!.form, s!.at], [MAYA, 3, NOW + HOUR]); assert.deepEqual((await saidFor(w.DB, TOM, 's.chat = ?2', [w.pair])).map((x) => [x.id, x.wrap, x.files.length]), [[before, `for ${TOM}`, 0], ['msg_l', `for ${TOM}`, 1]]);
  assert.deepEqual(told.map((n) => [n.account, n.title, n.body]), [[TOM, 'Maya', 'Sent you a message']]); assert.deepEqual(w.touched(), [MAYA, TOM]); assert.deepEqual(await laterFor(w.DB, MAYA), []); assert.equal(await w.DB.prepare('SELECT words FROM room WHERE account = ?1').bind(MAYA).first('words'), 6 + 12 + 11);
  const c = await changes(w.DB, MAYA, 0, 99); assert.ok(!c.again && c.rows.some((r) => r.kind === 'out' && r.id === 'later msg_l') && c.rows.some((r) => r.kind === 'said' && r.id === 'msg_l'));
});
test('however many clocks run at once, it goes once and they’re told once', async () => {
  const w = await start(); for (let i = 0; i < 5; i++) await w.later(`msg_l${i}`, NOW + i); w.jobs.length = 0; await Promise.all([tick(w.env, NOW + MIN), tick(w.env, NOW + MIN), tick(w.env, NOW + MIN)]); await tick(w.env, NOW + 2 * MIN);
  assert.deepEqual((await saidFor(w.DB, TOM, 's.chat = ?2', [w.pair])).map((s) => s.id), [0, 1, 2, 3, 4].map((i) => `msg_l${i}`)); assert.equal(w.jobs.flatMap((j) => j.tell ?? []).length, 1);
});
test('it goes to who’s still there and was when it was written, and nobody else', async () => {
  const w = await start(); await w.later('msg_l', NOW + HOUR, { chat: w.both, named: [TOM, ADA] }); await w.DB.batch([leave(w.DB, w.both, TOM)]); await person(w.DB, 'acc_sam'); await w.DB.prepare('INSERT INTO members (chat, account, joined) VALUES (?1, ?2, ?3)').bind(w.both, 'acc_sam', NOW).run();
  const told = await w.run(NOW + HOUR); assert.deepEqual((await all<{ account: string }>(w.DB, "SELECT account FROM wraps WHERE msg = 'msg_l' ORDER BY account")).map((r) => r.account), [ADA, MAYA]); assert.deepEqual(told.map((n) => n.account), [ADA]); assert.equal(await w.DB.prepare("SELECT named FROM said WHERE id = 'msg_l'").first('named'), `["${ADA}"]`); assert.deepEqual(await saidFor(w.DB, 'acc_sam', '1', []), []);
});
test('what can’t go says why and is told of once: the chat ended, a block, its writer left, or nobody’s left who could open it', async () => {
  for (const [why, sql, chat] of [['ended', 'UPDATE chats SET ended = 1', 'pair'], ['ended', `INSERT INTO blocks ("by", who, "at") VALUES ('${TOM}', '${MAYA}', 1)`, 'pair'], ['ended', `UPDATE members SET left = 1 WHERE account = '${MAYA}'`, 'both'], ['people', `UPDATE members SET left = 1 WHERE account <> '${MAYA}'`, 'both']] as const) {
    const w = await start(); await w.later('msg_l', NOW, { chat: w[chat] }); await w.DB.prepare(sql).run(); const told = await w.run(NOW + 1); assert.deepEqual(told.map((n) => n.account), [MAYA], why + sql); assert.match(`${told[0]!.title} ${told[0]!.body}`, /didn’t go/); assert.equal(await w.stuck('msg_l'), why);
    assert.equal((await laterFor(w.DB, MAYA))[0]!.stuck, why); assert.deepEqual(w.touched(), [MAYA]); assert.deepEqual(await w.run(NOW + MIN), []); assert.equal((await w.texts('msg_l')).length, 0);
  }
});
test('if its writer can’t be told, it isn’t stuck yet: it’s tried again', async () => {
  const w = await start(); await w.later('msg_l', NOW); await w.DB.prepare('UPDATE chats SET ended = 1').run(); const send = w.env.JOBS.send; w.env.JOBS.send = async () => { throw new Error('gone away'); }; await w.run(NOW + 1); assert.equal(await w.stuck('msg_l'), null); w.env.JOBS.send = send; assert.equal((await w.run(NOW + MIN)).length, 1); assert.equal(await w.stuck('msg_l'), 'ended');
});
test('one their device has sent at once meanwhile isn’t said twice, and one put off as the clock comes to it waits', async () => {
  const w = await start(); await w.later('msg_l', NOW); await say(w.DB, w.pair, MAYA, [TOM], NOW, 'msg_l'); await w.later('msg_m', NOW); const real = w.DB.batch.bind(w.DB); let once = false;
  (w.DB as { batch: unknown }).batch = async (x: { sql: string }[]) => { if (!once && x.some((s) => s.sql.startsWith('INSERT INTO said'))) { once = true; await w.DB.prepare("UPDATE later SET due = ?1, version = 2 WHERE id = 'msg_m'").bind(NOW + DAY).run(); } return real(x as never); };
  await w.run(NOW + 1); assert.ok(once); assert.equal((await w.texts('msg_l')).length, 1); assert.deepEqual((await laterFor(w.DB, MAYA)).map((l) => [l.id, l.version, l.stuck]), [['msg_m', 2, undefined]]); assert.equal((await w.texts('msg_m')).length, 0);
});

test('nothing goes and nothing’s told while everyone’s back in the older InFlite, half way through a round too', async () => {
  const w = await start(); await w.later('msg_l', NOW); await w.DB.prepare('UPDATE members SET owed = 1, held = 1 WHERE account = ?1').bind(TOM).run(); const real = w.DB.batch.bind(w.DB); let gone = false;
  (w.DB as { batch: unknown }).batch = async (x: { sql: string }[]) => { if (!gone && x.some((s) => s.sql.startsWith('INSERT INTO said'))) { gone = true; await real(goHome(w.DB, 'gen1') as never); } return real(x as never); };
  assert.deepEqual(await w.run(NOW + 1), []); assert.ok(gone); assert.equal((await homeOf(w.DB)).home, 'gen1'); assert.equal((await w.texts('msg_l')).length, 0); assert.equal(await w.stuck('msg_l'), null);
});
test('gone back, one that’s overdue is said to have been missed, once however many there are. Here again, it’s asked about and not sent', async () => {
  const w = await start(); for (const id of ['msg_a', 'msg_b']) await w.later(id, NOW); await w.later('msg_c', NOW + DAY); await w.later('msg_t', NOW, { by: TOM }); await w.DB.batch(goHome(w.DB, 'gen1')); assert.deepEqual((await w.run(NOW + 4 * MIN)).map((n) => n.title), []);
  const told = await w.run(NOW + 6 * MIN); assert.deepEqual(told.map((n) => n.account).sort(), [MAYA, TOM]); assert.deepEqual([await w.stuck('msg_a'), await w.stuck('msg_b'), await w.stuck('msg_c')], ['back', 'back', null]); assert.deepEqual(await w.run(NOW + 7 * MIN), []);
  await w.DB.batch(goHome(w.DB, 'here')); await w.run(NOW + 8 * MIN); assert.equal((await w.texts('msg_a')).length, 0); assert.equal(await w.stuck('msg_a'), 'back'); await w.run(NOW + DAY); assert.equal((await w.texts('msg_c')).length, 1);
});
test('due while they were back and nobody noticed: it’s missed, and isn’t said hours late', async () => {
  const w = await start(); await w.later('msg_l', NOW + HOUR); await w.later('msg_m', NOW + 3 * HOUR - MIN); await w.DB.prepare("UPDATE facts SET v = 'gen1' WHERE k = 'told'").run(); const told = await w.run(NOW + 3 * HOUR); assert.equal(await w.stuck('msg_l'), 'missed'); assert.equal((await w.texts('msg_l')).length, 0); assert.equal((await w.texts('msg_m')).length, 1); assert.ok(told.some((n) => n.account === MAYA && /didn’t go/.test(n.title + n.body)));
});
test('one that was missed while they were back isn’t said late because its writer couldn’t be told, or there were too many to see to at once', async () => {
  const w = await start(); await w.later('msg_l', NOW + HOUR); const back = () => w.DB.prepare("UPDATE facts SET v = 'gen1' WHERE k = 'told'").run(); await back(); const send = w.env.JOBS.send; w.env.JOBS.send = async () => { throw new Error('gone away'); }; await w.run(NOW + 3 * HOUR); assert.equal((await w.texts('msg_l')).length, 0); w.env.JOBS.send = send;
  assert.ok((await w.run(NOW + 3 * HOUR + MIN)).some((n) => n.account === MAYA)); assert.equal(await w.stuck('msg_l'), 'missed'); assert.equal((await w.texts('msg_l')).length, 0);
  await back(); await w.DB.prepare(`INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, hash) SELECT 'msg_m' || value, ?1, ?2, ?3, 'k', 'b', ?4, '[]', 'h' FROM json_each(?5)`).bind(w.pair, MAYA, NOW + 4 * HOUR, JSON.stringify({ [MAYA]: 'w', [TOM]: 'w' }), JSON.stringify(Array.from({ length: 700 }, (_, i) => i))).run();
  await w.run(NOW + 9 * HOUR); await w.run(NOW + 9 * HOUR + MIN); await w.run(NOW + 9 * HOUR + 2 * MIN); assert.deepEqual(await all(w.DB, "SELECT stuck, count(*) AS n FROM later WHERE id <> 'msg_l' GROUP BY stuck"), [{ stuck: 'missed', n: 700 }]); assert.equal((await all(w.DB, 'SELECT id FROM said')).length, 0);
});
test('everyone’s devices hear where chats live, once, and nobody who hasn’t come across', async () => {
  const w = await start(); await person(w.DB, 'old_7'); await w.DB.prepare('UPDATE members SET owed = 1, held = 2 WHERE account = ?1').bind(TOM).run(); await w.DB.batch(goHome(w.DB, 'gen1')); await w.run(NOW + MIN); assert.deepEqual(w.touched(), [ADA, MAYA, TOM]); assert.equal(await w.DB.prepare("SELECT v FROM facts WHERE k = 'told'").first('v'), 'gen1'); assert.equal((await all(w.DB, "SELECT * FROM feed WHERE kind = 'me'")).length, 3); assert.equal((await all(w.DB, 'SELECT * FROM members WHERE owed IS NOT NULL OR held > 0')).length, 0);
  await w.run(NOW + 2 * MIN); assert.deepEqual(w.touched(), []); await w.DB.batch(goHome(w.DB, 'here')); const send = w.env.JOBS.send; w.env.JOBS.send = async () => { throw new Error('gone away'); }; await w.run(NOW + 3 * MIN); w.env.JOBS.send = send; await w.run(NOW + 4 * MIN); assert.deepEqual(w.touched(), [ADA, MAYA, TOM]);
});

test('one part failing leaves the rest, is written down, and is done the next time', async () => {
  const w = await start(), now = Date.now(); await w.later('msg_l', now); await w.DB.prepare("INSERT INTO links VALUES ('h', ?1, ?2)").bind(MAYA, now - 1).run(); const f = failing(w.DB, /s\.fade IS NOT NULL/); await w.run(now); assert.ok(f.times()); f.mend(); await w.run(now + MIN); assert.equal((await w.texts('msg_l')).length, 1); assert.equal((await all(w.DB, 'SELECT * FROM links')).length, 0);
  const t = tester('chat', handlers, w.env), sys = { ...as(MAYA), via: 'system' as const }, bad = await t.ok(sys, 'chat.health'); assert.equal(bad.ok, false); assert.match(bad.jobs![0]!.say!, /^Not done last time: messages that fade\.$/); await w.run(now + 10 * MIN); const h = await t.ok(sys, 'chat.health'); assert.equal(h.ok, true); assert.deepEqual(h.jobs!.map((j) => [j.name, j.ok]), [['Chat’s clock', true]]); assert.ok(h.numbers.every((n) => Number.isInteger(n.n)) && !JSON.stringify(h).includes('acc_'));
  // (a friend who's only in the older InFlite isn't one that core's kept waiting for)
  const owed = async () => (await t.ok(sys, 'chat.health')).numbers.find((n) => /not passed on/.test(n.label))!.n; await w.DB.prepare('UPDATE ties SET told = "at"').run(); await person(w.DB, 'old_7'); await w.DB.batch(tie(w.DB, MAYA, 'old_7', now - DAY)); assert.equal(await owed(), 0); await w.DB.prepare('UPDATE ties SET told = NULL WHERE other = ?1').bind(TOM).run(); assert.equal(await owed(), 1);
});
test('health says when the clock’s stopped, when what was to go is late, and when the database is half full', async () => {
  const w = await start(), t = tester('chat', handlers, w.env), sys = { ...as(MAYA), via: 'system' as const }, now = Date.now(); assert.deepEqual((await t.ok(sys, 'chat.health')).jobs, []); await w.run(now - HOUR); assert.match((await t.ok(sys, 'chat.health')).jobs![0]!.say!, /hasn’t run for half an hour/); await w.run(now); await w.later('msg_l', now - HOUR); assert.match((await t.ok(sys, 'chat.health')).jobs![0]!.say!, /are late/);
  await w.run(now + 1); const real = w.DB.batch.bind(w.DB); let gb = 6; (w.DB as { batch: unknown }).batch = async (x: never) => (await real(x) as { meta: object }[]).map((r) => ({ ...r, meta: { ...r.meta, size_after: gb * 1024 ** 3 } })); const half = await t.ok(sys, 'chat.health'); assert.equal(half.ok, false); assert.equal(half.jobs!.at(-1)!.say, 'Chat’s database is half full.'); assert.equal(half.numbers.find((n) => n.label === 'Database, MB')!.n, 6144); gb = 9.5; assert.equal((await t.ok(sys, 'chat.health')).jobs!.at(-1)!.say, 'Chat’s database is nearly full.');
});

const fades = (db: D1Database, msg: string, days = 1) => db.prepare('UPDATE said SET fade = ?2 WHERE id = ?1').bind(msg, days).run(), reads = (db: D1Database, msg: string, who: string, at: number) => db.prepare('UPDATE wraps SET read_on = ?3 WHERE msg = ?1 AND account = ?2').bind(msg, who, at).run();
test('what fades goes its time after the last of them read it, with its file, its marks and its room', async () => {
  const w = await start(), { DB } = w; await w.file('cfl_1', w.both, MAYA); const m = await say(DB, w.both, MAYA, [TOM, ADA], NOW), stays = await say(DB, w.both, MAYA, [TOM, ADA], NOW + 1); await sure(DB, withFiles(DB, { chat: w.both, msg: m, by: MAYA, files: ['cfl_1'] })); await fades(DB, m);
  await DB.batch([DB.prepare('INSERT INTO marks (msg, "by", chat, id, form, body, wraps, "at") VALUES (?1, ?2, ?3, ?4, 2, ?5, ?6, 1)').bind(m, TOM, w.both, 'mrk_1', 'sealed', JSON.stringify({ [MAYA]: 'w', [TOM]: 'w', [ADA]: 'w' })), ...spread(DB, 'mark', `${m} ${TOM}`, w.both, { chat: w.both }), ...[MAYA, TOM].map((a) => recount(DB, a, NOW))]);
  await reads(DB, m, TOM, NOW + HOUR); await w.run(NOW + 9 * DAY); assert.equal((await w.texts(m)).length, 1, 'Ada hasn’t read it'); await reads(DB, m, ADA, NOW + 9 * DAY); await w.run(NOW + 10 * DAY - HOUR); assert.equal((await w.texts(m)).length, 1); await w.run(NOW + 10 * DAY); assert.equal((await w.texts(m)).length, 0);
  assert.deepEqual(w.touched(), [ADA, MAYA, TOM]); assert.equal(w.files.size, 0); for (const t of ['marks', 'files']) assert.equal((await all(DB, `SELECT * FROM ${t}`)).length, 0, t); assert.deepEqual((await all<{ msg: string }>(DB, 'SELECT DISTINCT msg FROM wraps')).map((r) => r.msg), [stays]);
  for (const a of [MAYA, TOM]) { const has = await DB.prepare('SELECT words, files FROM room WHERE account = ?1').bind(a).first(); await DB.batch([recount(DB, a, NOW)]); assert.deepEqual(await DB.prepare('SELECT words, files FROM room WHERE account = ?1').bind(a).first(), has, a); }
  const c = await changes(DB, ADA, 0, 99); assert.ok(!c.again && c.rows.some((r) => r.kind === 'out' && r.id === `said ${m}`) && !c.rows.some((r) => r.kind === 'mark')); assert.equal((await chatFor(DB, TOM, w.both)).last, new Date(NOW + 2).toISOString());
});
test('where someone hides whether they’ve read, it goes from when it was sent; someone who’s left isn’t waited for', async () => {
  const w = await start(), { DB } = w, a = await say(DB, w.pair, MAYA, [TOM], NOW), b = await say(DB, w.both, MAYA, [TOM, ADA], NOW + 1), c = await say(DB, w.both, ADA, [TOM, MAYA], NOW + 2), d = await say(DB, w.pair, MAYA, [TOM], NOW + 3); for (const m of [a, b, c]) await fades(DB, m); await fades(DB, d, 7); await DB.prepare('UPDATE people SET receipts = 0 WHERE account = ?1').bind(ADA).run();
  await w.run(NOW + DAY + 5); assert.deepEqual((await all<{ id: string }>(DB, "SELECT id FROM said WHERE note IS NULL AND fade IS NOT NULL ORDER BY \"at\"")).map((s) => s.id), [a, d]); const e = await say(DB, w.both, MAYA, [TOM, ADA], NOW + DAY); await fades(DB, e); await DB.prepare('UPDATE people SET receipts = 1').run(); await reads(DB, e, TOM, NOW + DAY); await w.run(NOW + 3 * DAY); assert.equal((await w.texts(e)).length, 1); await DB.batch([leave(DB, w.both, ADA)]); await w.run(NOW + 3 * DAY + 11 * MIN); assert.equal((await w.texts(e)).length, 0);
});
test('hiding whether they’ve read takes away nothing that’s waiting to be read: it goes its time after they began to', async () => {
  const w = await start(), { DB } = w, t = tester('chat', handlers, w.env), clock = (now: number) => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now }); }, set = (a: string, receipts: boolean) => t.ok(as(a), 'chat.set', { body: { receipts } }), n = async (...m: string[]) => (await Promise.all(m.map(async (x) => (await w.texts(x)).length))).join(' ');
  try {
    const a = await say(DB, w.pair, MAYA, [TOM], NOW), b = await say(DB, w.pair, TOM, [MAYA], NOW + 1); for (const m of [a, b]) await fades(DB, m, 7); clock(NOW + 8 * DAY); await set(TOM, false); await w.run(NOW + 8 * DAY); assert.equal(await n(a, b), '1 1'); clock(NOW + 9 * DAY); await set(TOM, false); await t.ok(as(TOM), 'chat.set', { body: { typing: false } }); await w.run(NOW + 15 * DAY - MIN); assert.equal(await n(a, b), '1 1');
    await w.run(NOW + 15 * DAY + 10 * MIN); assert.equal(await n(a, b), '0 0'); const c = await say(DB, w.pair, MAYA, [TOM], NOW + 16 * DAY); await fades(DB, c); clock(NOW + 18 * DAY); await set(TOM, true); await w.run(NOW + 18 * DAY); assert.equal(await n(c), '1', 'shown again, it waits to be read'); await set(TOM, false); await w.run(NOW + 19 * DAY - MIN); assert.equal(await n(c), '1'); await w.run(NOW + 19 * DAY + 10 * MIN); assert.equal(await n(c), '0');
  } finally { mock.timers.reset(); }
});
test('someone who’s left and come back isn’t waited for over what was said before: they begin afresh', async () => {
  const w = await start(), { DB } = w, m = await say(DB, w.both, MAYA, [TOM, ADA], NOW); await fades(DB, m); await reads(DB, m, TOM, NOW + HOUR); await DB.batch([leave(DB, w.both, ADA)]); await DB.prepare('UPDATE members SET left = NULL, joined = ?3, "read" = ?3 WHERE chat = ?1 AND account = ?2').bind(w.both, ADA, NOW + 2 * HOUR).run();
  const n = await say(DB, w.both, MAYA, [TOM, ADA], NOW + 3 * HOUR), p = await say(DB, w.pair, TOM, [MAYA], NOW + 3 * HOUR); for (const x of [n, p]) await fades(DB, x); await reads(DB, n, TOM, NOW + 4 * HOUR); await DB.prepare('UPDATE members SET joined = ?2 WHERE chat = ?1').bind(w.pair, NOW + DAY).run();
  await w.run(NOW + 9 * DAY); assert.deepEqual(await Promise.all([m, n, p].map(async (x) => (await w.texts(x)).length)), [0, 1, 1]);
});
test('every ten minutes and not between: old links, counts, answered reports and files never sent', async () => {
  const w = await start(), { DB } = w, now = NOW + 40 * DAY; await w.run(now); await w.file('cfl_1', w.pair, MAYA); await DB.batch([DB.prepare("INSERT INTO links VALUES ('h', ?1, ?2)").bind(MAYA, now), DB.prepare("INSERT INTO counts VALUES (?1, 'said', '2026-12-22', 3)").bind(MAYA), DB.prepare('INSERT INTO reports (id, "by", who, why, "at", done) VALUES (\'rep_1\', ?1, ?2, \'x\', 1, 2), (\'rep_2\', ?1, ?2, \'x\', 1, NULL)').bind(MAYA, TOM), ...tie(DB, MAYA, TOM, NOW), DB.prepare('UPDATE room SET words = 999 WHERE account = ?1').bind(MAYA), DB.prepare('UPDATE room SET looked = NULL')]);
  await w.run(now + 5 * MIN); assert.equal(w.files.size, 1); await w.run(now + 10 * MIN); assert.equal(w.files.size, 0); assert.deepEqual([(await all(DB, 'SELECT * FROM links')).length, (await all(DB, 'SELECT * FROM counts')).length], [0, 0]); assert.deepEqual((await all<{ id: string }>(DB, 'SELECT id FROM reports')).map((r) => r.id), ['rep_2']); assert.deepEqual(await DB.prepare('SELECT words, files FROM room WHERE account = ?1').bind(MAYA).first(), { words: 0, files: 0 });
});
