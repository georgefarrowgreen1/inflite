// The rules several routes keep: who may see what, that two people have one chat however it's made, and that room and counts are right.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, as, group, MAYA, NOW, person, say, TOM, world } from './fakes.ts';
import { tester } from '@inflite/server/testing.ts'; import { iso, notYet } from '@inflite/server'; import { MarkRow, ChatRow, Said, ChatPerson, ChatAsk, LaterRow } from '@inflite/contract';
import { tie, ALWAYS_QUIET, asksFor, befriend, chatFor, chatsFor, counted, DAILY, dayOf, filled, fits, goHome, gated, hadChat, here, homeOf, inChat, laterFor, leave, marksOn, must, note, owe, pairKey, peopleAround, peopleFor, put, recount, saidFor, saidTo, sure, unsaid, whyFull, MARK_SIZE } from '../src/store.ts';
import { handlers } from '../src/handlers.ts'; import { DAY, MIN } from '../src/env.ts'; import { changes } from '../src/feed.ts';

const code = (p: Promise<unknown>) => p.then(() => 'no', (e: { code?: string; message: string }) => e.code ?? e.message), block = (db: D1Database, by: string, who: string) => db.prepare('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)').bind(by, who).run();
const everything = (db: D1Database, me: string) => saidFor(db, me, '1', []), ids = (x: { id: string }[]) => x.map((s) => s.id);

test('a batch that relied on something that’s changed does none of it, and one that broke says so', async () => {
  const { DB } = await world(), set = DB.prepare("UPDATE people SET name = 'New' WHERE account = 'acc_maya'"); assert.equal(await sure(DB, [must(DB, "SELECT 1 FROM people WHERE name = 'Nobody'"), set]), false); assert.equal((await all(DB, "SELECT 1 FROM people WHERE name = 'New'")).length, 0);
  assert.equal(await sure(DB, [must(DB, 'SELECT 1 FROM people WHERE account = ?1', MAYA), set]), true); assert.equal((await all(DB, 'SELECT * FROM guard')).length, 0); await assert.rejects(sure(DB, [DB.prepare('INSERT INTO nowhere VALUES (1)')]));
});
test('where chats live: not here to start with, here, and gone back with what was said still there to read', async () => {
  const { DB } = await world({ home: 'gen1' }); assert.deepEqual(await homeOf(DB), { home: 'gen1', been: false }); assert.equal(await sure(DB, [here(DB)]), false);
  await DB.batch(goHome(DB, 'here')); assert.deepEqual(await homeOf(DB), { home: 'here', been: true }); assert.equal(await sure(DB, [here(DB)]), true); await DB.batch(goHome(DB, 'gen1')); assert.deepEqual(await homeOf(DB), { home: 'gen1', been: true });
});
test('until chats live here nothing’s said, asked or changed. What a device needs first is answered, and after going back so is reading', async () => {
  const w = await world({ home: 'gen1' }), ran: string[] = [], yes = Object.fromEntries(Object.keys(handlers).map((n) => [n, () => { ran.push(n); return {}; }])) as unknown as typeof handlers, g = gated(yes) as unknown as Record<string, (c: unknown) => Promise<unknown>>;
  const open = async () => { ran.length = 0; for (const n of Object.keys(g)) try { await g[n]!({ env: w.env }); } catch (e) { assert.equal((e as { code: string }).code, 'cannot'); assert.match((e as Error).message, /Chats haven’t moved here yet/); } return [...ran].sort(); };
  const first = await open(); for (const n of ['chat.start', 'chat.sync', 'chat.held', 'chat.keep', 'chat.report', 'chat.bring', 'chat.home', 'chat.export', 'chat.remove']) assert.ok(first.includes(n), n); for (const n of ['chat.say', 'chat.ask', 'chat.group', 'chat.block', 'chat.older', 'chat.later.put', 'chat.file.put', 'chat.link']) assert.ok(!first.includes(n), n);
  await w.DB.batch([...goHome(w.DB, 'here'), ...goHome(w.DB, 'gen1')]); assert.deepEqual((await open()).filter((n) => !first.includes(n)), ['chat.file.get', 'chat.later.drop', 'chat.older', 'chat.picture.get', 'chat.room']); await w.DB.batch(goHome(w.DB, 'here')); assert.deepEqual(await open(), Object.keys(handlers).sort());
});
test('someone who isn’t in a chat is told just what they’d be told of one that never was', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM]), m = await say(DB, c, MAYA, [TOM], NOW), said = async (p: Promise<unknown>) => { try { await p; } catch (e) { return `${(e as { code: string }).code} ${(e as Error).message}`; } return 'no'; };
  const never = await said(inChat(DB, ADA, 'cht_never')); assert.match(never, /^not_found/); for (const p of [() => inChat(DB, ADA, c), () => hadChat(DB, ADA, c), () => saidTo(DB, ADA, c, m), () => saidTo(DB, MAYA, 'cht_never', m), () => chatFor(DB, ADA, c)]) assert.equal(await said(p()), never);
  assert.equal((await inChat(DB, MAYA, c)).chat.name, 'Saturday walk'); assert.equal((await saidTo(DB, TOM, c, m)).id, m); await DB.prepare('UPDATE members SET left = ?1 WHERE account = ?2').bind(NOW + 1, TOM).run(); assert.equal(await code(inChat(DB, TOM, c)), 'not_found'); assert.equal((await hadChat(DB, TOM, c)).mine.left, NOW + 1); assert.equal((await chatFor(DB, TOM, c)).left, iso(NOW + 1));
});
test('who sees something said is exactly who has a wrap, and a bare note is for whoever was in then', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM], NOW), one = await say(DB, c, MAYA, [TOM], NOW + 10); await DB.batch(note(DB, c, MAYA, { is: 'fades', days: 7 }, NOW + 20));
  await DB.batch([DB.prepare('INSERT INTO members (chat, account, joined) VALUES (?1, ?2, ?3)').bind(c, ADA, NOW + 30), ...note(DB, c, MAYA, { is: 'joined', who: [ADA] }, NOW + 30)]); const two = await say(DB, c, TOM, [MAYA, ADA], NOW + 40);
  const at = async (a: string) => (await everything(DB, a)).map((s) => s.note?.is ?? s.id); assert.deepEqual(await at(TOM), [one, 'fades', 'joined', two]); assert.deepEqual(await at(ADA), ['joined', two]);
  await DB.prepare('UPDATE members SET left = ?1 WHERE account = ?2').bind(NOW + 40, TOM).run(); await DB.batch(note(DB, c, MAYA, { is: 'named', name: 'Sunday walk' }, NOW + 50)); await say(DB, c, MAYA, [ADA], NOW + 60); assert.deepEqual(await at(TOM), [one, 'fades', 'joined', two]);
  const [s] = await everything(DB, ADA).then((x) => x.filter((y) => y.body)); assert.equal(s!.wrap, `for ${ADA}`); Said.parse(s); assert.equal(JSON.stringify(s).includes(`for ${TOM}`), false);
});
test('what’s put in a chat comes after everything there, however the clock goes, and what fades is as the chat was then', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM]); await say(DB, c, MAYA, [TOM], NOW + 100); await DB.prepare('UPDATE chats SET fade = 7').run(); await say(DB, c, TOM, [MAYA], NOW + 50); await DB.batch(note(DB, c, TOM, { is: 'fades', days: 7 }, NOW + 50));
  const r = await all<{ at: number; fade: number | null; size: number }>(DB, 'SELECT "at", fade, size FROM said ORDER BY "at"'); assert.deepEqual(r.map((x) => [x.at - NOW, x.fade]), [[100, null], [101, 7], [102, null]]);
  const words = async (a: string) => (await all<{ words: number }>(DB, 'SELECT words FROM room WHERE account = ?1', a))[0]?.words ?? 0; assert.equal(await words(MAYA), 6 + `for ${MAYA}for ${TOM}`.length); const was = await words(MAYA);
  await DB.batch([DB.prepare("INSERT INTO marks (msg, \"by\", chat, id, form, body, wraps, \"at\") SELECT id, ?1, chat, 'mrk_1', 2, 'abc', '{\"x\":\"12345\"}', 1 FROM said LIMIT 1").bind(MAYA), DB.prepare("INSERT INTO files (id, chat, \"by\", size, hash, \"at\") VALUES ('cfl_1', ?1, ?2, 900, 'h', 1), ('cfl_2', ?1, ?2, 50, 'h', 1)").bind(c, MAYA), DB.prepare("UPDATE files SET gone = 1 WHERE id = 'cfl_2'")]);
  assert.equal((await all<{ n: number }>(DB, `SELECT ${MARK_SIZE} AS n FROM marks`))[0]!.n, 8); await DB.batch([recount(DB, MAYA, NOW)]); assert.deepEqual(await all(DB, 'SELECT words, files, looked FROM room WHERE account = ?1', MAYA), [{ words: was + 8, files: 900, looked: dayOf(NOW) }]);
});
test('someone who’s blocked the writer, or been blocked, isn’t sent what’s said. A group’s own list still is', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM, ADA]); await block(DB, ADA, MAYA); await say(DB, c, MAYA, [TOM, ADA], NOW + 1); await say(DB, c, ADA, [MAYA, TOM], NOW + 2); await say(DB, c, TOM, [MAYA, ADA], NOW + 3);
  const n = async (a: string) => (await everything(DB, a)).map((s) => s.by); assert.deepEqual(await n(TOM), [MAYA, ADA, TOM]); assert.deepEqual(await n(ADA), [ADA, TOM]); assert.deepEqual(await n(MAYA), [MAYA, TOM]);
  await DB.batch(put(DB, { id: 'msg_list', chat: c, by: MAYA, now: NOW + 4, body: 'the list', key: 'E'.repeat(87), wraps: { [MAYA]: 'a', [TOM]: 'b', [ADA]: 'c' }, note: { is: 'key', who: [ADA] } })); assert.equal((await everything(DB, ADA)).at(-1)!.id, 'msg_list');
});
test('a chat as each sees it: what’s unread is what was sent them, and who’s read shows only between two who both let it', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM, ADA]); await say(DB, c, MAYA, [TOM, ADA], NOW + 1); await say(DB, c, TOM, [MAYA], NOW + 2); await DB.prepare('UPDATE members SET "read" = ?1, got = ?1 WHERE account = ?2').bind(NOW + 1, TOM).run();
  const [m] = await chatsFor(DB, MAYA); ChatRow.parse(m); assert.equal(m!.mine.unread, 1); assert.equal(m!.last, iso(NOW + 2)); assert.equal(m!.people.find((p) => p.account === TOM)!.read, iso(NOW + 1)); const a = await chatFor(DB, ADA, c); assert.equal(a.mine.unread, 1); assert.equal(a.last, iso(NOW + 1), 'one that wasn’t sent them doesn’t show');
  await DB.prepare('UPDATE people SET receipts = 0 WHERE account = ?1').bind(TOM).run(); const t = async (me: string, of: string) => { const p = (await chatFor(DB, me, c)).people.find((x) => x.account === of)!; return [p.read ?? null, p.got ?? null]; };
  assert.deepEqual(await t(MAYA, TOM), [null, null]); assert.deepEqual(await t(TOM, MAYA), [null, null], 'someone who hides theirs doesn’t see others’'); assert.notEqual((await t(TOM, TOM))[0], null); assert.notEqual((await t(MAYA, ADA))[0], null);
  const q = async (v: number | null) => { await DB.prepare('UPDATE members SET quiet = ?1 WHERE account = ?2').bind(v, MAYA).run(); return (await chatsFor(DB, MAYA, [c], NOW))[0]!.mine.quiet; }; assert.equal(await q(ALWAYS_QUIET), 'always'); assert.equal(await q(NOW + 60_000), iso(NOW + 60_000)); assert.equal(await q(NOW - 1), undefined);
});
test('someone who’s left a group goes on seeing it as it was when they went: not what it’s called since, who’s come, or who reads what', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM]); await say(DB, c, TOM, [MAYA], NOW + 1); await DB.prepare("UPDATE members SET owed = 1, held = 3, here = 1 WHERE account = ?1").bind(TOM).run(); await DB.batch([...put(DB, { id: 'msg_out', chat: c, by: MAYA, now: NOW + 5, note: { is: 'out', who: [TOM] } }), leave(DB, c, TOM)]);
  assert.deepEqual(await all(DB, 'SELECT left, owed, held, here FROM members WHERE account = ?1', TOM), [{ left: NOW + 5, owed: null, held: 0, here: null }]); assert.deepEqual(ids(await everything(DB, TOM)).at(-1), 'msg_out', 'that they’ve gone is the last they see');
  await DB.batch([DB.prepare("UPDATE chats SET name = 'Without Tom', picture = 'newhash1', runs = ?2, fade = 7, list = 9 WHERE id = ?1").bind(c, ADA), DB.prepare('INSERT INTO members (chat, account, joined) VALUES (?1, ?2, ?3)').bind(c, ADA, NOW + 9), DB.prepare('UPDATE members SET "read" = ?1, got = ?1 WHERE account = ?2').bind(NOW + 9, MAYA)]);
  const t = await chatFor(DB, TOM, c); ChatRow.parse(t); assert.equal(t.name, 'Saturday walk'); assert.equal(t.left, iso(NOW + 5)); assert.deepEqual(t.people.map((p) => p.account).sort(), [MAYA, TOM]); assert.equal(t.people.find((p) => p.account === MAYA)!.read, undefined); for (const k of ['picture', 'runs', 'fade'] as const) assert.equal(t[k], undefined, k); assert.equal(t.list, 0, 'nor how often it’s changed since'); const now = await chatFor(DB, MAYA, c); assert.deepEqual([now.name, now.list], ['Without Tom', 9]);
  await DB.batch([...note(DB, c, MAYA, { is: 'left' }, NOW + 20), leave(DB, c, MAYA)]); assert.deepEqual((await chatFor(DB, TOM, c)).people.map((p) => p.account).sort(), [MAYA, TOM], 'and whoever goes after them was still there then');
  // (what’s there to read has its writer’s name, whoever’s gone since, on a device that’s only just been opened)
  assert.deepEqual((await peopleAround(DB, TOM)).sort(), [MAYA]); assert.deepEqual((await peopleAround(DB, MAYA)).sort(), [ADA, TOM]); assert.deepEqual(await peopleAround(DB, ADA), [MAYA], 'nobody who’d gone before they came');
});
test('coming back into a group takes nobody’s name away from what they wrote there', async () => {
  const back = (DB: D1Database, c: string, a: string, at: number) => DB.prepare('UPDATE members SET joined = ?3, left = NULL WHERE chat = ?1 AND account = ?2').bind(c, a, at).run(), go = (DB: D1Database, c: string, a: string, at: number) => DB.batch([...note(DB, c, a, { is: 'left' }, at), leave(DB, c, a)]);
  // (Maya's the one who comes back, after Tom's gone; then Tom is, after Maya's gone)
  { const { DB } = await world(), c = await group(DB, [MAYA, TOM, ADA]); await say(DB, c, TOM, [MAYA, ADA], NOW + 1); await go(DB, c, TOM, NOW + 5); await go(DB, c, MAYA, NOW + 9); await back(DB, c, MAYA, NOW + 20); assert.deepEqual((await everything(DB, MAYA)).filter((s) => s.body).map((s) => s.by), [TOM]); assert.deepEqual((await peopleAround(DB, MAYA)).sort(), [ADA, TOM]); }
  { const { DB } = await world(), c = await group(DB, [MAYA, TOM, ADA]); await say(DB, c, TOM, [MAYA, ADA], NOW + 1); await go(DB, c, MAYA, NOW + 5); await go(DB, c, TOM, NOW + 9); await back(DB, c, TOM, NOW + 20); assert.deepEqual((await peopleAround(DB, MAYA)).sort(), [ADA, TOM]); }
});
test('read, on what was said: when I read theirs, and when the last of them read mine', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM, ADA]), m = await say(DB, c, MAYA, [TOM, ADA], NOW + 1), read = (a: string, at: number) => DB.prepare('UPDATE wraps SET read_on = ?1 WHERE msg = ?2 AND account = ?3').bind(at, m, a).run(), on = async (a: string) => (await saidFor(DB, a, 's.id = ?2', [m]))[0]!.readOn;
  await read(TOM, NOW + 5); assert.equal(await on(TOM), iso(NOW + 5)); assert.equal(await on(MAYA), undefined); await read(ADA, NOW + 9); assert.equal(await on(MAYA), iso(NOW + 9)); for (const who of [ADA, MAYA]) { await DB.prepare('UPDATE people SET receipts = (account <> ?1)').bind(who).run(); assert.equal(await on(MAYA), undefined, who); }
});
test('when someone was last here shows to the minute, between two who can chat and both let it', async () => {
  const { DB } = await world(), seen = async (me: string, who: string) => (await peopleFor(DB, me, [who]))[0]!.seen; await DB.prepare('UPDATE people SET seen = ?1').bind(NOW + 59_000).run(); assert.equal(await seen(MAYA, TOM), undefined, 'they’re not friends'); await befriend(DB, MAYA, TOM, NOW);
  assert.equal(await seen(MAYA, TOM), iso(NOW)); assert.equal(NOW % MIN, 0); await DB.prepare('UPDATE people SET about = 0 WHERE account = ?1').bind(MAYA).run(); assert.equal(await seen(MAYA, TOM), undefined); assert.equal(await seen(TOM, MAYA), undefined); await DB.prepare('UPDATE people SET about = 1').run();
  await block(DB, TOM, MAYA); assert.equal(await seen(MAYA, TOM), undefined); assert.equal(await seen(TOM, MAYA), undefined); await person(DB, 'old_7', { gen1: '7' }); const [o] = await peopleFor(DB, MAYA, ['old_7']); ChatPerson.parse(o); assert.equal(o!.came, false); assert.equal(o!.gen1, '7'); assert.deepEqual(await peopleAround(DB, MAYA), [TOM]);
});
test('a mark is there for whoever it was sealed to, taken off or not', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM, ADA]), m = await say(DB, c, MAYA, [TOM, ADA], NOW); await DB.prepare("INSERT INTO marks (msg, \"by\", chat, id, form, \"key\", body, wraps, \"at\") VALUES (?1, ?2, ?3, 'mrk_1', 2, ?4, 'sealed', ?5, ?6)").bind(m, TOM, c, 'E'.repeat(87), JSON.stringify({ [MAYA]: 'w', [TOM]: 'v' }), NOW).run();
  const [k] = await marksOn(DB, MAYA, [m]); MarkRow.parse(k); assert.equal(k!.wrap, 'w'); assert.deepEqual(await marksOn(DB, ADA, [m]), []); assert.deepEqual(await marksOn(DB, MAYA, []), []);
  await DB.prepare("UPDATE marks SET body = '', wraps = ?1").bind(JSON.stringify({ [MAYA]: '', [TOM]: '' })).run(); const [off] = await marksOn(DB, MAYA, [m]); assert.equal(off!.body, ''); assert.equal(off!.wrap, undefined);
});
test('two people have one chat, however and however often they’re made friends', async () => {
  const { DB } = await world(); await DB.batch([DB.prepare("INSERT INTO asks (id, \"by\", \"to\", \"at\") VALUES ('ask_1', ?1, ?2, 1), ('ask_2', ?2, ?1, 2)").bind(MAYA, TOM)]); ChatAsk.parse((await asksFor(DB, TOM))[0]);
  const id = await befriend(DB, MAYA, TOM, NOW); assert.ok(id); assert.equal(await befriend(DB, TOM, MAYA, NOW + 5), id); assert.equal((await all(DB, 'SELECT 1 FROM chats')).length, 1); assert.equal((await all(DB, 'SELECT 1 FROM asks')).length, 0);
  const c = await chatFor(DB, TOM, id!); assert.equal(c.kind, 'pair'); assert.deepEqual(c.people.map((p) => p.account).sort(), [MAYA, TOM]); assert.equal(c.list, 0); assert.deepEqual(await all(DB, 'SELECT account, other, friends, blocked, "at", told FROM ties ORDER BY account'), [{ account: MAYA, other: TOM, friends: 1, blocked: 0, at: NOW, told: null }, { account: TOM, other: MAYA, friends: 1, blocked: 0, at: NOW, told: null }], 'and what hasn’t changed isn’t told again');
  const f = await changes(DB, MAYA, 0, 50); assert.ok(!f.again && ['chat', 'person'].every((k) => f.rows.some((r) => r.kind === k)) && f.rows.filter((r) => r.kind === 'out').length === 2);
  await DB.prepare('UPDATE chats SET ended = 1').run(); assert.equal((await chatFor(DB, MAYA, id!)).ended, true); assert.equal(await befriend(DB, MAYA, TOM, NOW + 9), id); assert.equal((await chatFor(DB, MAYA, id!)).ended, false); assert.equal(pairKey(MAYA, TOM), pairKey(TOM, MAYA));
});
test('what core’s been told of two people is told again once it’s different, as newer, and not before', async () => {
  const { DB } = await world(); assert.ok(await befriend(DB, MAYA, TOM, NOW)); await DB.prepare('UPDATE ties SET told = "at"').run();
  const ties = () => all<{ account: string; friends: number; blocked: number; at: number; told: number | null }>(DB, 'SELECT account, friends, blocked, "at", told FROM ties ORDER BY account'), its = async (a: string) => (await ties()).find((t) => t.account === a)!, was = await its(MAYA), toms = await its(TOM); assert.equal(was.told, was.at);
  // (in the same millisecond: it's still newer than what core has)
  await block(DB, MAYA, TOM); await DB.batch(tie(DB, MAYA, TOM, NOW)); const now = await its(MAYA); assert.deepEqual([now.friends, now.blocked, now.told], [1, 1, null]); assert.ok(now.at > was.at); assert.deepEqual(await its(TOM), toms, 'nothing’s different the other way');
  const both = await ties(); await DB.batch(tie(DB, MAYA, TOM, NOW + 50)); assert.deepEqual(await ties(), both, 'nor the second time');
  await DB.prepare('UPDATE ties SET told = "at"').run(); await DB.prepare('DELETE FROM blocks').run(); await DB.batch(tie(DB, TOM, MAYA, NOW)); const then = await its(MAYA); assert.deepEqual([then.blocked, then.told], [0, null]); assert.ok(then.at > now.at); assert.deepEqual(await its(TOM), toms);
});
test('two who make friends at the same moment still have one chat', async () => { const { DB } = await world(), [a, b] = await Promise.all([befriend(DB, MAYA, TOM, NOW), befriend(DB, TOM, MAYA, NOW)]); assert.ok(a); assert.equal(a, b); assert.equal((await all(DB, 'SELECT 1 FROM chats')).length, 1); });
test('someone who asks at the very moment the other makes friends with them isn’t left waiting', async () => {
  const { DB } = await world(); let once = true; const late = { prepare: (q: string) => DB.prepare(q), batch: async (b: D1PreparedStatement[]) => { if (once) { once = false; await DB.prepare("INSERT INTO asks (id, \"by\", \"to\", \"at\") VALUES ('ask_1', ?1, ?2, 1)").bind(TOM, MAYA).run(); } return DB.batch(b); } } as unknown as D1Database;
  assert.ok(await befriend(late, MAYA, TOM, NOW)); assert.equal((await all(DB, 'SELECT 1 FROM asks')).length, 0); const f = await changes(DB, MAYA, 0, 50); assert.ok(!f.again && f.rows.some((r) => r.kind === 'out' && r.id === 'ask ask_1'), 'and their devices hear that it’s been answered');
});
test('nobody’s made friends with themselves, with nobody, or past a block, and nothing’s left half done', async () => {
  const { DB } = await world(); assert.equal(await befriend(DB, MAYA, MAYA, NOW), null); assert.equal(await befriend(DB, MAYA, 'acc_nobody', NOW), null); await block(DB, TOM, MAYA); assert.equal(await befriend(DB, MAYA, TOM, NOW), null); assert.equal(await befriend(DB, MAYA, ADA, NOW, [must(DB, 'SELECT 1 WHERE 0')]), null);
  for (const t of ['chats', 'members', 'ties', 'feed']) assert.equal((await all(DB, `SELECT 1 FROM ${t}`)).length, 0, t);
});
test('someone who’s said no, or blocked whoever asked, looks to them just like someone who hasn’t looked yet', async () => {
  const { DB } = await world(); await DB.prepare("INSERT INTO asks (id, \"by\", \"to\", \"at\") VALUES ('ask_1', ?1, ?2, 1)").bind(MAYA, TOM).run(); const before = await asksFor(DB, MAYA); assert.equal(before[0]!.dir, 'out'); assert.equal((await asksFor(DB, TOM))[0]!.who.account, MAYA);
  await DB.prepare('UPDATE asks SET no = 5').run(); assert.deepEqual(await asksFor(DB, MAYA), before); assert.deepEqual(await asksFor(DB, TOM), []); await DB.prepare('UPDATE asks SET no = NULL').run(); await block(DB, TOM, MAYA); assert.deepEqual(await asksFor(DB, MAYA), before); assert.deepEqual(await asksFor(DB, TOM), []);
});
test('what’s still to be done in the older Chat is only for two who were both there. Lifting a block takes the block’s place, and nothing else’s', async () => {
  const { DB } = await world({ people: [MAYA] }); await person(DB, 'old_7', { gen1: '7' }); let at = 0; const owed = async () => (await all<{ what: string }>(DB, 'SELECT what FROM to_gen1 WHERE "by" = ?1 AND who = ?2 ORDER BY what', MAYA, 'old_7')).map((r) => r.what), did = async (what: 'block' | 'unblock' | 'end') => { await DB.batch(owe(DB, MAYA, 'old_7', what, ++at)); return owed(); };
  assert.deepEqual(await did('block'), [], 'Maya never had an account there'); await DB.prepare("UPDATE people SET gen1 = '3' WHERE account = ?1").bind(MAYA).run();
  assert.deepEqual(await did('block'), ['block']); assert.deepEqual(await did('end'), ['block', 'end'], 'ending it after doesn’t let them write there'); assert.deepEqual(await did('unblock'), ['end', 'unblock'], 'and it stays ended'); assert.deepEqual(await did('block'), ['block', 'end']);
  await DB.prepare("DELETE FROM to_gen1 WHERE what = 'block'").run(); assert.ok(await befriend(DB, 'old_7', MAYA, NOW)); assert.deepEqual(await owed(), [], 'friends again: there’s nothing to end there any more');
});
test('what’s taken away isn’t left behind in the answers kept for a call that’s sent twice', async () => {
  const { DB } = await world(), kept = (a: string, key: string, route: string, reply: string | null) => DB.prepare("INSERT INTO once (account, key, route, hash, reply, at) VALUES (?1, ?2, ?3, 'h', ?4, 1)").bind(a, key, route, reply).run();
  await kept(MAYA, '1', 'chat.say', 'sealed'); await kept(MAYA, '2', 'chat.edit', 'sealed'); await kept(MAYA, '3', 'chat.later.put', 'sealed'); await kept(MAYA, '4', 'chat.group', 'made'); await kept(MAYA, '5', 'chat.say', null); await kept(TOM, '1', 'chat.say', 'his'); await DB.batch([unsaid(DB, MAYA)]);
  assert.deepEqual((await all(DB, 'SELECT account, key FROM once ORDER BY account, key')).map((r) => `${r.account} ${r.key}`), [`${MAYA} 4`, `${MAYA} 5`, `${TOM} 1`]);
});
test('a day’s most, and a person’s room: the last that fits is let through, one more isn’t, and it says which', async () => {
  const { DB, env } = await world({ room: { ROOM_WORDS: '1', ROOM_FILES: '1' } }), more = (n: number, now = NOW) => sure(DB, counted(DB, MAYA, 'asks', n, now)); assert.equal(await more(DAILY.asks - 1), true); assert.equal(await more(1), true); assert.equal(await more(1), false); assert.equal(await more(1, NOW + DAY), true); assert.equal((await all<{ n: number }>(DB, 'SELECT n FROM counts WHERE day = ?1', dayOf(NOW)))[0]!.n, DAILY.asks);
  assert.equal(await sure(DB, [fits(env, MAYA, { files: 1024 * 1024 }), filled(DB, MAYA, { files: 1024 * 1024 })]), true); assert.equal(await sure(DB, [fits(env, MAYA, { files: 1 })]), false); assert.equal(await sure(DB, [fits(env, MAYA, { words: 10 })]), true, 'words have room of their own'); assert.equal(await sure(DB, [fits(env, TOM, { files: 1 })]), true);
  const why = async (a: Parameters<typeof whyFull>[2]) => { try { await whyFull(env, MAYA, a, NOW); return null; } catch (e) { return [(e as { code: string }).code, (e as Error).message]; } };
  assert.deepEqual(await why({ room: { files: 1 } }), ['too_big', 'Your chats have filled their room. Delete some photos or files first.']); assert.deepEqual(await why({ counts: { asks: 1 } }), ['cannot', 'That’s all for today. Try again tomorrow.']); assert.equal(await why({ counts: { said: 1 }, room: { words: 5 } }), null);
  await DB.batch([filled(DB, MAYA, { files: -9e9 })]); assert.equal((await all<{ files: number }>(DB, 'SELECT files FROM room'))[0]!.files, 0);
});
test('what’s to go later is its writer’s alone', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM]); await DB.prepare("INSERT INTO later (id, chat, \"by\", due, \"key\", body, wraps, files, hash, stuck) VALUES ('msg_1', ?1, ?2, ?3, ?4, 'sealed', ?5, '[\"cfl_1\"]', 'h', 'keys')").bind(c, MAYA, NOW + DAY, 'E'.repeat(87), JSON.stringify({ [MAYA]: 'mine', [TOM]: 'his' })).run();
  const [l] = await laterFor(DB, MAYA); LaterRow.parse(l); assert.deepEqual([l!.wrap, l!.stuck, l!.files], ['mine', 'keys', ['cfl_1']]); assert.equal(JSON.stringify(l).includes('his'), false); assert.deepEqual(await laterFor(DB, TOM), []);
});
test('a group of fifty is said something, and told of it, within what the database takes at once', async () => {
  const many = Array.from({ length: 50 }, (_, i) => `acc_p${i}`), { DB } = await world({ people: many }), c = await group(DB, many); const m = await say(DB, c, many[0]!, many.slice(1), NOW + 1); assert.equal((await all(DB, 'SELECT 1 FROM feed WHERE id = ?1', m)).length, 50); assert.equal((await chatFor(DB, many[49]!, c)).people.length, 50); assert.equal((await peopleFor(DB, many[0]!, many)).length, 50);
});
test('what isn’t built yet says so, and before chats have moved says that', async () => {
  const w = await world(), t = tester('chat', gated({ ...handlers, 'chat.room': notYet }), w.env), r = await t.call(as(MAYA), 'chat.room'); assert.equal(r.ok, false); assert.doesNotMatch(r.ok ? '' : r.error.message, /haven’t moved/); await w.DB.batch(goHome(w.DB, 'gen1')); await w.DB.prepare("UPDATE facts SET v = '0' WHERE k = 'been'").run(); const b = await t.call(as(MAYA), 'chat.room'); assert.match(b.ok ? '' : b.error.message, /haven’t moved/);
});
