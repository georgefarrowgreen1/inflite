// Everything of someone's: given to them whole, and gone from every table when they delete their account.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, as, group, MAYA, NOW, say, TOM, world } from './fakes.ts';
import type { Actor } from '@inflite/contract'; import { testActor, tester } from '@inflite/server/testing.ts';
import * as chat from '../../../tools/older/chat.mjs'; import { older } from '../../../tools/older/index.mjs';
import { Device, talking, type Talking } from './talk.ts'; import { listOf } from './people.ts';
import { handlers } from '../src/handlers.ts'; import { DAY, MIN, keyOf, type Env } from '../src/env.ts'; import { changes, spread } from '../src/feed.ts'; import { bring } from '../src/move/bring.ts'; import { befriend, chatFor, chatsFor, goHome, note, pairKey, recount, saidFor, sure, tie } from '../src/store.ts';

const K = 'K'.repeat(87);
/** The front door, asking for someone. */
const it = (a: string) => ({ ...as(a), via: 'system' as const });
const mark = (db: D1Database, msg: string, by: string, chat: string, to: string[]) => db.batch([db.prepare('INSERT INTO marks (msg, "by", chat, id, form, "key", body, wraps, "at") VALUES (?1, ?2, ?3, ?4, 2, ?5, ?6, ?7, ?8)').bind(msg, by, chat, `mrk_${by}${msg}`, K, 'sealed', JSON.stringify(Object.fromEntries(to.map((a) => [a, 'w']))), NOW), ...spread(db, 'mark', `${msg} ${by}`, chat, { accounts: to })]);
const file = (db: D1Database, id: string, chat: string, by: string, msg: string | null, size = 10) => db.prepare('INSERT INTO files (id, chat, "by", msg, size, hash, "at") VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(id, chat, by, msg, size, 'h', NOW).run();
/** Every place there is that holds this, by table and column. */
async function where(db: D1Database, what: string) {
  const out: string[] = []; for (const { name } of await all<{ name: string }>(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"))
    for (const r of await all(db, `SELECT * FROM "${name}"`)) for (const [k, v] of Object.entries(r)) if (String(v).includes(what)) out.push(`${name}.${k}`); return [...new Set(out)].sort();
}
/** Maya in everything there is: friends with Tom, in a group with both and one with only herself in it, asked by Ada, and a row in every table. */
async function full() {
  const w = await world(), { DB, env } = w, t = tester('chat', handlers, env), pair = (await befriend(DB, MAYA, TOM, NOW))!, both = await group(DB, [MAYA, TOM, ADA]), alone = await group(DB, [MAYA]);
  const hers = await say(DB, pair, MAYA, [TOM], NOW + 1), his = await say(DB, pair, TOM, [MAYA], NOW + 2), inGroup = await say(DB, both, MAYA, [TOM, ADA], NOW + 3), toms = await say(DB, both, TOM, [MAYA, ADA], NOW + 4); await say(DB, alone, MAYA, [], NOW + 5); await DB.batch(note(DB, both, MAYA, { is: 'named', name: 'Sunday walk' }, NOW + 6));
  await mark(DB, his, MAYA, pair, [MAYA, TOM]); await mark(DB, toms, MAYA, both, [MAYA, TOM, ADA]); await mark(DB, toms, ADA, both, [MAYA, TOM, ADA]); await mark(DB, hers, TOM, pair, [MAYA, TOM]);
  for (const [id, chat, by, msg] of [['cfl_hers', pair, MAYA, hers], ['cfl_his', pair, TOM, his], ['cfl_loose', both, MAYA, null]] as const) { await file(DB, id, chat, by, msg); await env.FILES.put(keyOf.file(chat, id), 'sealed'); }
  const run = (sql: string, ...v: unknown[]) => DB.prepare(sql).bind(...v).run(), wraps = JSON.stringify({ [MAYA]: 'w', [TOM]: 'w', [ADA]: 'w' });
  await run('INSERT INTO opened VALUES (?1, ?2, 1)', 'cfl_his', MAYA); await run('INSERT INTO asks (id, "by", "to", "at") VALUES (?1, ?2, ?3, 1)', 'ask_1', ADA, MAYA); await run('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)', 'acc_sam', MAYA); await run('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)', MAYA, 'acc_joe');
  await run('INSERT INTO to_gen1 VALUES (?1, ?2, ?3, 1)', MAYA, TOM, 'block'); await run('INSERT INTO links VALUES (?1, ?2, 1)', 'hash', MAYA); await run('INSERT INTO kept VALUES (?1, ?2, ?3, 1, 1)', MAYA, 'keys', 'sealed'); await run('INSERT INTO counts VALUES (?1, ?2, ?3, 1)', MAYA, 'said', '2026-12-22'); await run('INSERT INTO once (account, key, route, hash, at) VALUES (?1, ?2, ?3, ?4, 1)', MAYA, 'k', 'chat.say', 'h');
  await run('INSERT INTO moved (account, state, "at") VALUES (?1, ?2, 1)', MAYA, 'checked'); await run('INSERT INTO reports (id, "by", who, why, said, "at") VALUES (?1, ?2, ?3, ?4, ?5, 1)', 'rep_1', MAYA, 'acc_joe', 'rude', '[]'); await run('INSERT INTO reports (id, "by", who, why, said, "at") VALUES (?1, ?2, ?3, ?4, ?5, 1)', 'rep_2', ADA, TOM, 'rude', JSON.stringify([{ by: MAYA }])); await run("INSERT INTO facts VALUES ('owner', ?1)", MAYA);
  for (const [id, by] of [['msg_l1', MAYA], ['msg_l2', TOM]]) await run('INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, named, hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)', id, both, by, NOW + 60 * MIN, K, 'sealed', wraps, '[]', JSON.stringify([MAYA, ADA]), 'h');
  await run('UPDATE said SET named = ?2 WHERE id = ?1', toms, JSON.stringify([MAYA, ADA])); await run('UPDATE chats SET fade = 7, fade_by = ?2 WHERE id = ?1', both, MAYA); for (const a of [MAYA, TOM, ADA]) await recount(DB, a, NOW).run();
  return { ...w, t, pair, both, alone, hers, his, inGroup, toms };
}

test('once they’ve deleted their account their id is in no table, but for the notes that everyone follows a group’s list by', async () => {
  const w = await full(), { DB, t } = w; for (const p of ['people.account', 'marks.by', 'files.by', 'opened.account', 'asks.to', 'blocks.who', 'blocks.by', 'to_gen1.by', 'links.by', 'kept.account', 'counts.account', 'once.account', 'moved.account', 'reports.by', 'later.by', 'later.wraps', 'ties.other', 'room.account', 'facts.v']) assert.ok((await where(DB, MAYA)).includes(p), `nothing in ${p} to begin with`);
  await t.ok(it(MAYA), 'chat.remove'); assert.deepEqual(await where(DB, MAYA), ['said.by', 'ties.other']);
  const left = await all<{ chat: string; note: string; body: string | null }>(DB, 'SELECT chat, note, body FROM said WHERE "by" = ?1', MAYA); assert.deepEqual(left.map((s) => [s.chat, JSON.parse(s.note), s.body]), [[w.both, { is: 'left', n: 2 }, null]]);
  // (her side of each tie isn't core's to hear of: only that the others are nobody's friend now, and once it has, that goes too)
  const { ties } = await t.ok(it(TOM), 'chat.ties'); assert.deepEqual(ties.map((x) => [x.account, x.other, x.friends, x.blocked]), [[TOM, MAYA, false, false]]);
  await t.ok(it(TOM), 'chat.ties.told', { body: { told: ties.map(({ account, other, at }) => ({ account, other, at })) } }); assert.deepEqual(await where(DB, MAYA), ['said.by']);
});
test('what the others said stays with them, in a chat that’s ended and a group that’s one fewer, and their devices hear', async () => {
  const w = await full(), { DB, t, files } = w, from = async (a: string) => (await DB.prepare('SELECT seq FROM people WHERE account = ?1').bind(a).first<number>('seq'))!, tom = await from(TOM), ada = await from(ADA);
  const r = await t.call(it(MAYA), 'chat.remove'); assert.ok(r.ok); assert.deepEqual([...new Set(r.touched!.map((x) => x.space))].sort(), [ADA, TOM]);
  const pair = await chatFor(DB, TOM, w.pair); assert.equal(pair.ended, true); assert.deepEqual((await saidFor(DB, TOM, 's.chat = ?2', [w.pair])).map((s) => [s.id, s.files.length]), [[w.his, 1]]); assert.deepEqual([...files.keys()], [keyOf.file(w.pair, 'cfl_his')]);
  const g = await chatFor(DB, ADA, w.both); assert.deepEqual([g.people.map((p) => p.account), g.runs, g.list], [[ADA, TOM], ADA, 2]); assert.equal((await all(DB, 'SELECT id FROM chats WHERE id = ?1', w.alone)).length, 0);
  assert.deepEqual((await all<{ by: string }>(DB, 'SELECT "by" FROM marks')).map((m) => m.by), [ADA]); assert.deepEqual((await all<{ named: string }>(DB, 'SELECT named FROM said WHERE id = ?1', w.toms)).map((s) => s.named), [`["${ADA}"]`]); assert.deepEqual(Object.keys(JSON.parse((await all<{ wraps: string }>(DB, 'SELECT wraps FROM later'))[0]!.wraps)), [TOM, ADA]);
  const said = async (a: string, since: number) => { const c = await changes(DB, a, since, 500); assert.ok(!c.again); return c.rows.map((x) => `${x.kind} ${x.id}`); };
  const his = await said(TOM, tom); for (const x of [`out said ${w.hers}`, `out said ${w.inGroup}`, `said ${w.his}`, `said ${w.toms}`, `chat ${w.pair}`, `chat ${w.both}`]) assert.ok(his.includes(x), x);
  const hers = await said(ADA, ada); for (const x of ['out ask ask_1', `out said ${w.inGroup}`, `said ${w.toms}`]) assert.ok(hers.includes(x), x); assert.ok(!hers.some((x) => x.includes(w.pair)));
  assert.equal((await DB.prepare('SELECT words FROM room WHERE account = ?1').bind(MAYA).first()), null);
});
test('stopped anywhere, asking again finishes it, and asking when there’s nothing says yes', async () => {
  for (let stop = 1; stop < 40; stop += 3) {
    const w = await full(), real = w.DB.batch.bind(w.DB); let n = 0, on = true; (w.DB as { batch: unknown }).batch = (x: D1PreparedStatement[]) => { if (on && ++n === stop) throw new Error('D1_ERROR: gone away'); return real(x); };
    const first = await w.t.call(it(MAYA), 'chat.remove'); on = false; if (!first.ok) await w.t.ok(it(MAYA), 'chat.remove'); assert.deepEqual(await where(w.DB, MAYA), ['said.by', 'ties.other'], `stopped at ${stop}`); assert.equal((await all(w.DB, 'SELECT id FROM said WHERE "by" = ?1', MAYA)).length, 1, 'left once');
  }
  const w = await world({ people: [TOM] }); assert.deepEqual(await tester('chat', handlers, w.env).ok(it(MAYA), 'chat.remove'), { ok: true });
});
test('a thousand messages go as one does, and it can be done after everyone’s gone back', async () => {
  const w = await world(), { DB } = w, c = (await befriend(DB, MAYA, TOM, NOW))!, t = tester('chat', handlers, w.env); for (let i = 0; i < 1000; i++) await say(DB, c, MAYA, [TOM], NOW + i, `msg_n${i}`); const his = await say(DB, c, TOM, [MAYA], NOW + 5000);
  await DB.batch(goHome(DB, 'gen1')); await t.ok(it(MAYA), 'chat.remove'); assert.deepEqual((await all<{ id: string }>(DB, 'SELECT id FROM said')).map((s) => s.id), [his]); assert.deepEqual(await where(DB, 'msg_n999'), ['feed.id']); assert.ok(await sure(DB, []));
});

test('what somebody else said goes too, once they were the last to have it, and so does a friendship that was over long ago', async () => {
  const w = await full(), { DB, t } = w; await t.ok(as(TOM), 'chat.hide', { params: { id: w.pair, msg: w.his } }); assert.deepEqual(await where(DB, w.his), ['feed.id', 'files.msg', 'marks.id', 'marks.msg', 'said.id', 'wraps.msg']);
  await DB.batch([...tie(DB, MAYA, 'acc_joe', NOW), DB.prepare("UPDATE ties SET friends = 0, blocked = 0, told = \"at\" WHERE account IN ('acc_joe', ?1) AND other IN ('acc_joe', ?1)").bind(MAYA)]);
  await t.ok(it(MAYA), 'chat.remove'); assert.deepEqual(await where(DB, w.his), ['feed.id'], 'only that it isn’t there for Tom'); assert.equal((await all(DB, "SELECT * FROM ties WHERE account = 'acc_joe'")).length, 0);
  const has = await DB.prepare('SELECT words FROM room WHERE account = ?1').bind(TOM).first(); await DB.batch([recount(DB, TOM, NOW)]); assert.deepEqual(await DB.prepare('SELECT words FROM room WHERE account = ?1').bind(TOM).first(), has);
});

/** A device that's followed has whatever one that's only now asked has, and a name for everyone in it. */
async function right(w: Talking, d: Device) {
  const had = Object.values(d.all().said); await d.follow(); const n = new Device(w, d.me), now = (await n.follow(), n.all()), was = d.all(); assert.deepEqual([was.chats, was.asks, was.later], [now.chats, now.asks, now.later]);
  // (a new one's newest go further back, now there are fewer. What's earlier than all a device had of a chat it hasn't asked for)
  const first = (c: string) => had.filter((s) => s.chat === c).map((s) => s.at).sort()[0] ?? ''; for (const [id, s] of Object.entries(now.said)) if (was.said[id] || s.at >= first(s.chat)) assert.deepEqual(was.said[id], s); for (const id of Object.keys(was.said)) assert.ok(now.said[id] || was.said[id]!.at < (Object.values(now.said).filter((s) => s.chat === was.said[id]!.chat).map((s) => s.at).sort()[0] ?? ''), `${id} is still there`);
  for (const id of Object.keys(now.marks)) assert.deepEqual(was.marks[id], now.marks[id]); for (const [a, p] of n.people) assert.deepEqual(d.people.get(a), p, a);
}
test('the others’ devices are right by following: whom it named, who’d read it and who’d opened it, as well as what’s gone', async (t) => {
  const w = await talking({}, t), c = await w.pair(MAYA, TOM), g = await w.group([MAYA, TOM, ADA]); await w.DB.prepare('UPDATE chats SET fade = 7 WHERE id = ?1').bind(g).run(); const m = await w.say(TOM, g), n = await w.say(TOM, g, 'words', { named: [MAYA, ADA] }); await w.read(ADA, g, w.now());
  await w.chat.raw(as(TOM), 'chat.file.put', { params: { id: c, file: 'cfl_1' }, query: { once: '1' }, raw: 'sealed' }); await w.say(TOM, c, 'words', { files: ['cfl_1'] }); await w.chat.raw(as(MAYA), 'chat.file.once', { params: { id: c, file: 'cfl_1' } });
  const tom = new Device(w, TOM), ada = new Device(w, ADA); await tom.follow(); await ada.follow(); assert.equal(tom.said.get(m.id)!.readOn, undefined); await w.chat.ok(it(MAYA), 'chat.remove'); await right(w, tom); await right(w, ada); assert.ok(tom.said.get(m.id)!.readOn, 'Ada was the last there was to read it'); assert.deepEqual(ada.said.get(n.id)!.named, [ADA]);
});
test('nobody can put them back in a group while they’re being deleted', async (t) => {
  const w = await talking({}, t), c = await w.pair(MAYA, TOM), g = await w.group([MAYA, TOM]), real = w.DB.batch.bind(w.DB); let tried = ''; const add = () => w.ask(TOM, 'chat.add', { params: { id: g, account: MAYA }, body: { join: listOf(3, [MAYA, TOM]) } });
  // (as soon as she's out of it)
  (w.DB as { batch: unknown }).batch = async (x: never) => { const r = await real(x); if (!tried && await w.DB.prepare('SELECT 1 AS x FROM members WHERE chat = ?1 AND account = ?2 AND left IS NOT NULL').bind(g, MAYA).first()) { tried = 'no'; const a = await add(); tried = a.ok ? 'yes' : a.error.code; } return r; };
  await w.chat.ok(it(MAYA), 'chat.remove'); assert.equal(tried, 'cannot'); assert.equal((await chatFor(w.DB, TOM, c)).ended, true); await w.say(TOM, g);
});

/* ---- and in the older InFlite, where they stay ---- */
/** The three of them, brought here from an older Chat with a little of everything in it. */
async function brought() {
  const clock = { at: NOW }, g = older({ chat }, { key: 'a-key-for-tests-only-0123456789abcdef', now: () => clock.at }); await g.order({ area: 'chat', do: 'fill' }); const s = g.state('chat'); for (const [k, l] of s.list<unknown[]>('said/')) s.put(k, l.slice(k.startsWith('said/g') ? -40 : -12));
  const w = await world({ home: 'gen1', people: [] }), env = { ...w.env, GEN1: g } as unknown as Env, api = tester('chat', handlers, env), who = Object.fromEntries(await Promise.all((['maya', 'tom', 'ada'] as const).map(async (x) => [x, testActor({ account: `acc_${x}`, name: x, via: 'system', role: x === 'tom' ? 'owner' : 'member', gen1: await g.as(x) })] as const))) as Record<'maya' | 'tom' | 'ada', Actor>;
  const run = async (a: Actor) => { for (let i = 0; i < 60; i++) { const r = await bring(env, a, () => clock.at); if (r.next === null || r.next > clock.at) return r.state; } throw new Error('it never finished'); }, old = `old_${who.maya.gen1!.id}`;
  // (what's asked of the service is asked by the same clock that brings them)
  const at = async <T>(f: () => Promise<T>): Promise<T> => { mock.timers.enable({ apis: ['Date'], now: clock.at }); try { return await f(); } finally { mock.timers.reset(); } }, t = { ok: ((...a: Parameters<typeof api.ok>) => at(() => api.ok(...a))) as typeof api.ok, call: ((...a: Parameters<typeof api.call>) => at(() => api.call(...a))) as typeof api.call };
  for (const a of [who.maya, who.tom, who.ada]) assert.equal(await run(a), 'checked');
  const hers = (await all<{ id: string }>(w.DB, 'SELECT id FROM said WHERE "by" = ?1 AND body IS NOT NULL UNION SELECT id FROM marks WHERE "by" = ?1 UNION SELECT id FROM files WHERE "by" = ?1', MAYA)).map((r) => r.id), kinds = new Set(hers.map((x) => x.slice(0, 3))); assert.deepEqual([...kinds].sort(), ['cfl', 'mrk', 'msg'], 'there’s some of each to begin with');
  /** Nothing of hers that was here, under either name. (Something still on its way there may land since, as anything she says there does.) */
  const quiet = async () => { for (const [t, more] of [['said', ''], ['marks', "AND body <> ''"], ['files', '']]) assert.deepEqual(await all(w.DB, `SELECT id FROM ${t} WHERE id IN (SELECT value FROM json_each(?1)) ${more}`, JSON.stringify(hers)), [], t); };
  const pair = async () => (await chatsFor(w.DB, TOM)).find((c) => c.kind === 'pair' && c.people.some((p) => p.account === old || p.account === MAYA))!; return { ...w, env, t, g, clock, who, run, old, quiet, pair };
}
for (const been of [false, true]) test(`their friends’ chats still come from the older one, ${been ? 'once' : 'before'} everyone’s moved, with nothing of theirs brought back`, { timeout: 120_000 }, async () => {
  const w = await brought(), { DB } = w, lone = async () => (await all(DB, `SELECT chat FROM members GROUP BY chat HAVING NOT max(substr(account, 1, 4) <> 'old_')`)).length; if (been) await w.t.ok(w.who.tom, 'chat.home', { body: { home: 'here', may: 'all', anyway: true } }); const toms = await saidFor(DB, TOM, 's."by" = ?1', []), was = await w.pair(); assert.equal(was.ended, false);
  await w.t.ok(w.who.maya, 'chat.remove'); assert.deepEqual((await where(DB, MAYA)).filter((x) => x !== 'ties.other'), been ? ['said.by'] : []); await w.quiet(); assert.equal(await lone(), 0, 'nothing that nobody here can see');
  assert.deepEqual(await all(DB, 'SELECT name, handle, "key" FROM people WHERE account = ?1', w.old), [{ name: 'Someone', handle: null, key: null }]);
  // (she still talks to Tom there: it's in the chat they have until everyone's moved, and after that it stays there)
  const st = w.g.state('chat'), more = crypto.randomUUID(); type Old = { id: string; from: string; sent: number; land: number }; const [k, l] = [...st.list<Old[]>('said/')].find(([key, x]) => !key.startsWith('said/g') && x.some((m) => m.from === 'maya') && x.some((m) => m.from === 'tom'))!; st.put(k, [...l, { ...l.filter((m) => m.from === 'maya').at(-1)!, id: more, sent: w.clock.at + MIN, land: w.clock.at + MIN }]);
  // (looked at again and again, and once a day all of it)
  for (const wait of [11 * MIN, 11 * MIN, DAY + MIN, 11 * MIN]) { w.clock.at += wait; for (const a of [w.who.tom, w.who.ada]) assert.equal(await w.run(a), 'checked'); await w.quiet(); }
  assert.equal((await all(DB, 'SELECT id FROM said WHERE id = ?1', `msg_${more}`)).length, been ? 0 : 1, 'what she’s said there since');
  const now = await w.pair(); assert.deepEqual([now.id, now.ended, now.people.map((p) => p.account).sort()], [was.id, been, [TOM, w.old]]); assert.equal((await DB.prepare('SELECT name FROM people WHERE account = ?1').bind(w.old).first<string>('name'))!.toLowerCase(), 'maya', 'called what Tom’s older Chat calls her');
  const still = new Map((await saidFor(DB, TOM, 's."by" = ?1', [])).map((s) => [s.id, s])); for (const s of toms) assert.deepEqual([still.get(s.id)?.body, still.get(s.id)?.files], [s.body, s.files], 'all of Tom’s is still his'); const g = (await chatsFor(DB, TOM)).find((c) => c.kind === 'group')!; assert.equal(g.people.some((p) => p.account === w.old), !been);
  // She makes another account, and comes in with the same one there.
  const again = testActor({ ...w.who.maya, account: 'acc_new' }); assert.equal(await w.run(again), 'checked'); assert.equal((await where(DB, w.old)).length, 0); assert.equal(await DB.prepare('SELECT account FROM people WHERE gen1 = ?1').bind(again.gen1!.id).first('account'), 'acc_new');
  assert.equal(await befriend(DB, TOM, 'acc_new', w.clock.at), was.id); assert.equal(await DB.prepare('SELECT pair FROM chats WHERE id = ?1').bind(was.id).first('pair'), pairKey(TOM, 'acc_new')); w.clock.at += 11 * MIN; assert.equal(await w.run(w.who.tom), 'checked'); assert.equal((await chatFor(DB, TOM, was.id)).ended, false);
});
test('to everyone here they’re somebody who never came, by the same name on a device that’s followed as on a new one', { timeout: 120_000 }, async () => {
  const w = await brought(); await w.t.ok(w.who.tom, 'chat.home', { body: { home: 'here', may: 'all', anyway: true } }); const asks = { ok: async (a: string, n: 'chat.sync', x: object) => ({ body: await w.t.ok(w.who[a.slice(4) as 'tom'], n, x) }) } as unknown as Talking, all2 = [new Device(asks, TOM), new Device(asks, ADA)];
  for (const d of all2) await d.follow(); await w.t.ok(w.who.maya, 'chat.remove'); for (const d of all2) { await right(asks, d); assert.equal(d.people.get(w.old)?.name, 'Someone'); assert.deepEqual([...d.said.values()].filter((s) => JSON.stringify(s).includes(`"${MAYA}"`) && s.note?.n === undefined).map((s) => s.id), [], d.me); }
});
test('and a device that only had a chat with them is told who that is', async (t) => {
  const w = await talking({}, t), id = '11111111-0000-4000-8000-000000000000'; await w.pair(MAYA, TOM); await w.DB.prepare('UPDATE people SET gen1 = ?1 WHERE account = ?2').bind(id, MAYA).run(); const tom = new Device(w, TOM); await tom.follow(); await w.chat.ok(it(MAYA), 'chat.remove'); await right(w, tom); assert.equal(tom.people.get(`old_${id}`)?.name, 'Someone');
});
test('stopped anywhere, theirs too are left right by asking again', { timeout: 120_000 }, async () => {
  for (const stop of [1, 3, 5, 7, 9, 11, 13, 15]) {
    const w = await brought(), real = w.DB.batch.bind(w.DB); if (stop % 4 === 1) await w.t.ok(w.who.tom, 'chat.home', { body: { home: 'here', may: 'all', anyway: true } }); let n = 0, on = true; (w.DB as { batch: unknown }).batch = (x: D1PreparedStatement[]) => { if (on && ++n === stop) throw new Error('D1_ERROR: gone away'); return real(x); };
    const first = await w.t.call(w.who.maya, 'chat.remove'); on = false; if (!first.ok) { await w.run(w.who.tom).catch(() => {}); await w.t.ok(w.who.maya, 'chat.remove'); } assert.deepEqual((await where(w.DB, MAYA)).filter((x) => x !== 'ties.other' && x !== 'said.by'), [], `stopped at ${stop}`); await w.quiet(); w.clock.at += 11 * MIN; for (const a of [w.who.tom, w.who.ada]) assert.equal(await w.run(a), 'checked', `stopped at ${stop}`); await w.quiet();
  }
});
/** Everything Tom and Ada can see, by who said it: hers is hers whichever name she goes by. */
const seenBy = async (DB: D1Database, a: string, her: string[]) => { const text = JSON.stringify({ said: await saidFor(DB, a, '1', []), marks: await all(DB, 'SELECT k.msg, k."by", k.id, k.body, json_extract(k.wraps, \'$."\' || ?1 || \'"\') AS box FROM marks k JOIN wraps w ON w.msg = k.msg AND w.account = ?1 ORDER BY k.id', a), chats: (await chatsFor(DB, a)).map(({ people, ...c }) => ({ ...c, people: people.map((p) => her.includes(p.account) ? 'HER' : p.account).sort() })) }); return JSON.parse(her.reduce((s, x) => s.replaceAll(x, 'HER'), text)) as { said: { id: string; by: string; files: unknown[] }[]; marks: { by: string }[]; chats: unknown[] }; };
for (const been of [false, true]) test(`someone who never came leaves what they said with their friends, ${been ? 'once' : 'before'} everyone’s moved, and coming after all has it back`, { timeout: 120_000 }, async () => {
  const w = await brought(), { DB } = w, her = [MAYA, w.old, 'acc_new'], looks = async () => [await seenBy(DB, TOM, her), await seenBy(DB, ADA, her)]; if (been) await w.t.ok(w.who.tom, 'chat.home', { body: { home: 'here', may: 'all', anyway: true } });
  const was = await looks(), mine = async (a: string) => (await seenBy(DB, a, her)).said.map((s) => s.id).sort(), hers = await mine(MAYA), bytes = [...w.files.keys()].sort(), pair = await w.pair(), room = async () => { for (const a of [TOM, ADA, w.old]) { const x = () => DB.prepare('SELECT words, files, looked FROM room WHERE account = ?1').bind(a).first<{ words: number; files: number; looked: string | null }>(), had = (await x())!; await recount(DB, a, w.clock.at).run(); if (had.looked !== null) assert.deepEqual({ ...await x(), looked: had.looked }, had, a); } };
  assert.ok(was.every((x) => x.said.some((s) => s.by === 'HER')) && was[0]!.said.some((s) => s.by === 'HER' && s.files.length) && was[0]!.marks.some((k) => k.by === 'HER'), 'there’s some of each to begin with');
  await w.t.ok(w.who.maya, 'chat.remove', { body: { never: true } }); assert.deepEqual((await where(DB, MAYA)).filter((x) => x !== 'ties.other'), []); assert.deepEqual(await looks(), was); assert.equal((await w.pair()).id, pair.id); assert.equal((await all(DB, "SELECT id FROM feed WHERE kind = 'out'")).length, 0);
  assert.deepEqual(await all(DB, 'SELECT account FROM people WHERE gen1 = ?1', w.who.maya.gen1!.id), [{ account: w.old }]); assert.ok([...w.files.keys()].every((k) => bytes.includes(k))); await room();
  // (core hears that they've parted, and asking again finds nothing to do)
  const { ties } = await w.t.ok(w.who.tom, 'chat.ties'); assert.ok(ties.some((x) => x.account === TOM && x.other === MAYA && !x.friends)); assert.ok(!ties.some((x) => x.account.startsWith('old_') || x.other.startsWith('old_'))); await w.t.ok(w.who.maya, 'chat.remove'); assert.deepEqual(await looks(), was);
  // (the older Chat is looked at again, and nothing's different for it)
  w.clock.at += 11 * MIN; for (const a of [w.who.tom, w.who.ada]) assert.equal(await w.run(a), 'checked'); assert.deepEqual((await looks()).map((x) => x.said.filter((s) => s.by === 'HER').map((s) => s.id)), was.map((x) => x.said.filter((s) => s.by === 'HER').map((s) => s.id)));
  // She's brought again, or comes herself.
  const again = testActor({ ...w.who.maya, account: 'acc_new' }); assert.equal(await w.run(again), 'checked'); const m = await w.t.ok(again, 'chat.moving'); assert.equal(m.state, 'checked'); assert.equal(m.apart.find((x) => x.why === 'faded'), undefined); assert.deepEqual(await mine('acc_new'), hers); assert.deepEqual(await where(DB, w.old), []);
  assert.deepEqual((await looks()).map((x) => x.said.map((s) => s.id)), was.map((x) => x.said.map((s) => s.id))); assert.equal(await DB.prepare('SELECT pair FROM chats WHERE id = ?1').bind(pair.id).first('pair'), pairKey(TOM, 'acc_new'));
});
test('stopped anywhere, someone who never came is left right by asking again', { timeout: 120_000 }, async () => {
  for (const stop of [1, 2, 3, 4, 5, 6]) {
    const w = await brought(), her = [MAYA, w.old], was = await seenBy(w.DB, TOM, her), real = w.DB.batch.bind(w.DB); let n = 0, on = true; (w.DB as { batch: unknown }).batch = (x: D1PreparedStatement[]) => { if (on && ++n === stop) throw new Error('D1_ERROR: gone away'); return real(x); };
    const first = await w.t.call(w.who.maya, 'chat.remove', { body: { never: true } }); on = false; if (!first.ok) await w.t.ok(w.who.maya, 'chat.remove', { body: { never: true } }); assert.deepEqual((await where(w.DB, MAYA)).filter((x) => x !== 'ties.other'), [], `stopped at ${stop}`); assert.deepEqual(await seenBy(w.DB, TOM, her), was, `stopped at ${stop}`);
  }
});
test('removed by whoever runs InFlite and stopped anywhere, the night finishes it the same way: with identity, core and the front door as they are', { timeout: 240_000 }, async () => {
  const [{ stage, OWN }, { sweep }, { world: door }, { world: people }, { owner }, core, { envWith }] = await Promise.all([import('../../web/test/fake.ts'), import('../../web/src/across.ts'), import('../../web/src/router.ts'), import('../../identity/test/support/people.ts'), import('../../identity/test/support/owner.ts'), import('../../core/src/handlers.ts'), import('../../core/test/scene.ts')]);
  // (nothing done but that she's marked as gone; anywhere in Chat's part; and with only core's, or only identity's, still to do)
  for (const stop of ['live.remove', 1, 3, 4, 'core.remove', 'identity.remove'] as const) {
    const w = await brought(), her = [MAYA, w.old], looks = async () => [await seenBy(w.DB, TOM, her), await seenBy(w.DB, ADA, her)], was = await looks(), id = people(), ada = await owner(id), s = stage(), kept = tester('core', core.handlers, envWith()); s.people.good = ada.act; await kept.env.DB.prepare('INSERT INTO ties (account, other, friends, at) VALUES (?1, ?2, 1, 1)').bind(TOM, MAYA).run();
    await id.db.prepare("INSERT INTO accounts (id, name, known, role, zone, gen1, created, waiting) VALUES (?1, 'Maya', 'maya', 'member', 'Europe/London', ?2, 1, 1)").bind(MAYA, w.who.maya.gen1!.id).run(); await id.db.prepare("INSERT OR REPLACE INTO ran (what, at) VALUES ('sweep', ?1)").bind(Date.now()).run();
    let on = true, n = 0; const real = w.DB.batch.bind(w.DB); (w.DB as { batch: unknown }).batch = (x: D1PreparedStatement[]) => { if (on && typeof stop === 'number' && ++n >= stop) throw new Error('D1_ERROR: gone away'); return real(x); };
    const to = (names: string[], t: { call: (a: Actor | null, n: never, x: never) => Promise<unknown> }) => { for (const x of names) s.answers[x as 'core.remove'] = (c) => on && x === stop ? { ok: false, error: { code: 'busy', message: 'Busy.' } } : t.call(c.actor, x as never, { params: c.params, body: c.body, key: c.key } as never); }; to(['live.remove'], { call: async () => ({ ok: true, body: { ok: true } }) }); to(['people.remove', 'identity.gone', 'identity.reach', 'identity.remove'], id.t); to(['chat.remove', 'chat.ties', 'chat.ties.told'], w.t as never); to(['people.met', 'people.parted', 'core.remove'], kept);
    const said = console.error; console.error = () => {}; try {
      const r = await s.go(`/v2/owner/people/${MAYA}`, { method: 'DELETE', headers: { ...s.as('good'), origin: OWN, 'content-type': 'application/json' }, body: JSON.stringify({ sure: true, now: true }) }); assert.equal(r.status, 200, await r.text()); await s.settle(); on = false;
      const night = () => sweep(door(s.env, { waitUntil() {} }, OWN, s.oauth)); assert.deepEqual(await night(), { removed: 1, failed: 0 }, `stopped at ${stop}`); assert.deepEqual(await night(), { removed: 0, failed: 0 });
    } finally { console.error = said; }
    assert.deepEqual(await looks(), was, `stopped at ${stop}`); assert.deepEqual((await where(w.DB, MAYA)).filter((x) => x !== 'ties.other'), []); assert.equal(await id.row('SELECT 1 FROM accounts WHERE id = ?', MAYA), null); assert.deepEqual((await kept.env.DB.prepare('SELECT * FROM ties WHERE ?1 IN (account, other)').bind(MAYA).all()).results, []);
  }
});
test('a device that’s followed has them once, by the name they have now', { timeout: 120_000 }, async () => {
  const w = await brought(); await w.t.ok(w.who.tom, 'chat.home', { body: { home: 'here', may: 'all', anyway: true } }); const asks = { ok: async (a: string, n: 'chat.sync', x: object) => ({ body: await w.t.ok(w.who[a.slice(4) as 'tom'], n, x) }) } as unknown as Talking, all2 = [new Device(asks, TOM), new Device(asks, ADA)];
  for (const d of all2) await d.follow(); await w.t.ok(w.who.maya, 'chat.remove', { body: { never: true } }); for (const d of all2) { d.people.clear(); await d.follow(); const n = new Device(asks, d.me); await n.follow(); assert.deepEqual(d.all(), n.all()); assert.equal(d.whole, 2, 'afresh'); assert.ok(d.people.has(w.old) && !d.people.has(MAYA)); assert.ok(!JSON.stringify(d.all()).includes(`"${MAYA}"`)); }
});
test('a block of theirs by someone else still stands, and is still made in the older Chat', async () => {
  const w = await brought(), { DB } = w; await DB.batch([DB.prepare('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)').bind(ADA, MAYA), DB.prepare("INSERT INTO to_gen1 VALUES (?1, ?2, 'block', 1)").bind(ADA, MAYA)]); await w.t.ok(w.who.maya, 'chat.remove');
  assert.deepEqual(await all(DB, 'SELECT "by", who FROM blocks WHERE who IN (?1, ?2)', MAYA, w.old), [{ by: ADA, who: w.old }]); assert.deepEqual(await all(DB, 'SELECT "by", who, what FROM to_gen1'), [{ by: ADA, who: w.old, what: 'block' }]); w.clock.at += 11 * MIN; await w.run(w.who.ada); assert.deepEqual(await all(DB, 'SELECT * FROM to_gen1'), []); assert.ok(w.g.state('chat').get<{ a: string; b: string; is: string }[]>('links')!.some((l) => l.a === 'ada' && l.b === 'maya' && l.is === 'blocked'));
});

test('an export has everything of theirs, nothing of anybody else’s, and what was said as it’s locked', async () => {
  const w = await full(), get = async (who: string, cursor?: string) => JSON.parse(await (await w.t.raw(it(who), 'chat.export', { query: { cursor } })).text()) as Record<string, unknown> & { messages: { id: string; body?: string; wrap?: string; marks: { by: string }[] }[]; next: string | null };
  const x = await get(MAYA); assert.equal((x.me as { account: string }).account, MAYA); assert.deepEqual((x.chats as { id: string }[]).map((c) => c.id).sort(), [w.pair, w.both, w.alone].sort()); assert.deepEqual((x.people as { account: string }[]).map((p) => p.account).sort(), [ADA, TOM]); assert.equal(x.next, null);
  assert.deepEqual(x.blocked, [{ account: 'acc_joe', name: null }]); assert.deepEqual((x.later as { id: string }[]).map((l) => l.id), ['msg_l1']); assert.deepEqual((x.files as { id: string }[]).map((f) => f.id).sort(), ['cfl_hers', 'cfl_loose']); assert.equal((x.reports as unknown[]).length, 1); assert.deepEqual((x.kept as { name: string }[]).map((k) => k.name), ['keys']);
  const his = x.messages.find((m) => m.id === w.his)!; assert.deepEqual([his.body, his.wrap, his.marks.map((m) => m.by)], ['sealed', `for ${MAYA}`, [MAYA]]); assert.equal(x.messages.length, 6);
  const ada = await get(ADA), text = JSON.stringify(ada); assert.ok(!text.includes(w.pair) && !text.includes('rep_1') && !text.includes('msg_l1') && !text.includes(`for ${TOM}`)); assert.equal(((await get('acc_nobody')).messages).length, 0);
});
test('a lot comes in parts, and put together they’re all of it, once each and in order', async () => {
  const w = await world(), { DB } = w, a = await group(DB, [MAYA, TOM]), b = await group(DB, [MAYA, ADA]), t = tester('chat', handlers, w.env), want: string[] = [];
  for (const c of [a, b].sort()) { const rows = Array.from({ length: 13_000 }, (_, i) => ({ id: `msg_${c.slice(4)}${i}`, at: NOW + i })); want.push(...rows.map((r) => r.id)); await DB.batch([DB.prepare('INSERT INTO said (id, chat, "by", "at", form, body, size, hash) SELECT value ->> \'id\', ?2, ?3, value ->> \'at\', 2, \'sealed\', 6, \'h\' FROM json_each(?1)').bind(JSON.stringify(rows), c, MAYA), DB.prepare('INSERT INTO wraps (msg, account, box) SELECT value ->> \'id\', ?2, \'w\' FROM json_each(?1)').bind(JSON.stringify(rows), MAYA)]); }
  const got: string[] = []; let cursor: string | undefined, parts = 0; do { const x = JSON.parse(await (await t.raw(it(MAYA), 'chat.export', { query: { cursor } })).text()) as { messages: { id: string }[]; next: string | null; chats?: unknown }; assert.equal('chats' in x, !cursor); got.push(...x.messages.map((m) => m.id)); cursor = x.next ?? undefined; if (cursor) assert.match(cursor, /^[\w-]{1,400}$/); parts++; } while (cursor);
  assert.equal(parts, 2); assert.deepEqual(got, want); assert.equal((await t.raw(it(MAYA), 'chat.export', { query: { cursor: 'nonsense' } })).status, 400);
});
