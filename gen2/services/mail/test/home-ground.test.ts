// What a mailbox of someone's own stands on, before the rest of it is built: every address in one list, a flag that's
// kept, what's still to come said plainly, everything new going when they do, and one list of mail on both sides of a move.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { join } from 'node:path';
import { routes, type Actor, type BodyOf, type RouteSpec } from '@inflite/contract';
import { ownOf } from '../src/addresses.ts'; import { DAY, MIN, type Env } from '../src/env.ts'; import { crossedOf, usesGen1 } from '../src/old/index.ts'; import { tick } from '../src/timer.ts'; import { eml, world, type World } from './fakes.ts';
const src = join(import.meta.dirname, '../src'), code = async (p: Promise<{ ok: boolean; error?: { code: string } }>) => { const r = await p; return r.ok ? 'ok' : r.error!.code; };
const start = async (o: Partial<Env> = {}) => { const w = world(o); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); return w; };
const run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run(), rows = async (w: World, sql: string, ...v: unknown[]) => (await w.env.DB.prepare(sql).bind(...v).all<Record<string, unknown>>()).results;
const box = (w: World, id: string, body: BodyOf<'mail.box'>) => w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id }, body });
/** Two addresses on a domain that's all Ada's, and a connected one. */
async function homely() {
  const w = await start(); await run(w, "INSERT INTO domains VALUES ('marsh.example', 'acc_ada', 'away', 1)"); await run(w, "INSERT INTO home_addresses VALUES ('hello@marsh.example', 'marsh.example', 'acc_ada', 1), ('shop@marsh.example', 'marsh.example', 'acc_ada', 2)");
  await box(w, 'con_1', { address: 'ada@post.example', name: 'Ada at Post', state: 'on', marks: true }); return w;
}

/* ---- their addresses ---- */
test('every address is in one list: their own domain’s, the InFlite one and the connected ones, the main one first', async () => {
  const w = await homely(), of = async () => (await ownOf(w.env, 'acc_ada')).map((a) => `${a.address}${a.main ? ' main' : ''}`); assert.deepEqual(await of(), ['hello@marsh.example main', 'shop@marsh.example', 'ada@me.inflite.ai', 'ada@post.example']);
  await run(w, "INSERT INTO manners (account, address, name, signature, sort, notify, main) VALUES ('acc_ada', 'shop@marsh.example', 'Ada, shop', 'From the shop', 'updates', 'none', 1)"); assert.deepEqual(await of(), ['shop@marsh.example main', 'hello@marsh.example', 'ada@me.inflite.ai', 'ada@post.example']);
  const a = await w.t.ok(w.ada, 'mail.addresses'); assert.deepEqual(a.home, { domain: 'marsh.example', others: 'away' }); assert.equal(a.addresses.filter((x) => x.main).length, 1); assert.deepEqual(a.addresses[0], { address: 'shop@marsh.example', main: true, kind: 'inflite', state: 'on', home: true, name: 'Ada, shop', signature: 'From the shop', sort: 'updates', notify: 'none', mirror: 'cannot', count: 0 }); assert.deepEqual([a.signature, a.asked], ['', false]);
  assert.deepEqual(a.addresses.map((x) => [x.kind, x.home, x.mirror, x.name]).at(-1), ['connected', false, 'on', 'Ada at Post']); await run(w, "UPDATE manners SET main = 1, address = 'gone@marsh.example'"); assert.equal((await ownOf(w.env, 'acc_ada'))[0]!.address, 'hello@marsh.example', 'the main one has gone: the first there is'); assert.deepEqual(await ownOf(w.env, 'acc_tom'), []);
});
test('a mailbox connected now is kept in step from the start; one from before only becomes able to be', async () => {
  const w = await start(); await box(w, 'new', { address: 'a@post.example', state: 'on', marks: true }); await box(w, 'old', { address: 'b@post.example', state: 'on' }); const mirror = async () => (await w.t.ok(w.ada, 'mail.addresses')).addresses.filter((x) => x.kind === 'connected').map((x) => x.mirror).sort(); assert.deepEqual(await mirror(), ['cannot', 'on']);
  await box(w, 'old', { address: 'b@post.example', state: 'on', marks: true }); assert.deepEqual(await mirror(), ['off', 'on']); await run(w, "UPDATE mailboxes SET mirror = 0 WHERE id = 'new'"); await box(w, 'new', { address: '', state: 'signed-out' }); await box(w, 'new', { address: 'a@post.example', state: 'on', marks: true }); assert.deepEqual(await mirror(), ['off', 'off'], 'what they’ve chosen stands');
});

test('their own address on their domain is theirs when mail comes from it, and never unwanted because someone forged it', async () => {
  const w = await homely(), a = { ...w.ada, via: 'connector' as const }, own = { From: 'Ada <hello@marsh.example>', To: 'ada@me.inflite.ai' }; assert.equal((await w.ingest(a, eml(own), 'con_1', '1')).after.tell?.length, 0, 'a note to yourself isn’t news'); assert.ok((await w.ingest(a, eml(), 'con_1', '2')).after.tell?.length);
  await w.deliver(eml({ ...own, Subject: 'Forged' }), 'ada@me.inflite.ai'); const { id } = (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads.find((t) => t.subject === 'Forged')!; await w.t.ok(w.ada, 'mail.change', { params: { id }, body: { box: 'spam' } }); assert.deepEqual(await rows(w, 'SELECT address FROM unwanted'), []);
  await w.t.ok(w.ada, 'mail.change', { params: { id: (await first(w, w.ada, { person: 'maya@lane.example' })).id }, body: { box: 'spam' } }); assert.deepEqual((await rows(w, 'SELECT address FROM unwanted')).map((r) => r.address), ['maya@lane.example'], 'anyone else’s is');
});

/* ---- a conversation ---- */
const first = async (w: World, a = w.ada, query: object = {}) => (await w.t.ok(a, 'mail.list', { query })).threads[0]!;
test('a flag is kept with its conversation, says what it was, and stays through anything else', async () => {
  const w = await start(); await w.deliver(eml(), 'ada@me.inflite.ai'); const { id } = await first(w), set = (body: BodyOf<'mail.change'>) => w.t.ok(w.ada, 'mail.change', { params: { id }, body }), at = async () => (await rows(w, 'SELECT flag FROM threads'))[0]!.flag;
  assert.deepEqual((await set({ flag: true })).before, { unread: true, box: 'inbox', later: null, flag: false, chase: null }); const was = await at(); assert.equal(typeof was, 'number'); assert.equal((await set({ flag: true })).before.flag, true); assert.equal(await at(), was, 'flagged twice, it’s when it was first'); await set({ box: 'archive', unread: false }); assert.equal(await at(), was); assert.deepEqual([(await w.t.ok(w.ada, 'mail.list', { query: { box: 'archive' } })).threads[0]!.flag, (await w.t.ok(w.ada, 'mail.thread', { params: { id } })).thread.flag, (await set({ flag: true })).thread.flag], [true, true, true], 'and wherever it’s shown, it says so'); assert.equal((await set({ flag: false })).thread.flag, undefined); assert.equal(await at(), null);
  assert.equal(await code(w.t.call(w.tom, 'mail.change', { params: { id }, body: { flag: true } })), 'not_found');
});
test('waiting for an answer isn’t built yet, and says so without doing the rest', async () => {
  const w = await start(); await w.deliver(eml(), 'ada@me.inflite.ai'); const { id } = await first(w), set = (body: BodyOf<'mail.change'>) => w.t.call(w.ada, 'mail.change', { params: { id }, body }); assert.equal(await code(set({ chase: new Date(Date.now() + DAY).toISOString(), box: 'archive' })), 'cannot'); assert.equal((await first(w)).id, id, 'still in the inbox'); assert.equal(await code(set({ chase: new Date(Date.now() - DAY).toISOString() })), 'bad_request');
});
test('opening one says who it’s from only once that’s known, and never leaves it out', async () => { const w = await start(); await w.deliver(eml(), 'ada@me.inflite.ai'); const r = await w.t.ok(w.ada, 'mail.thread', { params: { id: (await first(w)).id } }); assert.equal(r.about, null); });

/* ---- what's still to come ---- */
const YET = { 'mail.read': { body: { until: '2026-12-21T09:00:00.000Z' } }, 'mail.unsubscribe': { params: { id: 'x' }, body: { message: 'msg_1234' } }, 'mail.wrong': { params: { id: 'x' }, body: { ref: 'bill:x' } }, 'mail.original': { params: { id: 'x' } }, 'mail.address.set': { body: { address: 'a@b.example', main: true } }, 'mail.address.make': { body: { name: 'shop' } }, 'mail.address.remove': { body: { address: 'a@b.example' } }, 'mail.settings': { body: { signature: 'Ada' } }, 'mail.sender': { body: { address: 'a@b.example', sort: 'people' } }, 'mail.known': {} } as const;
test('what isn’t built says it can’t yet, in words, and what’s between services isn’t for a person', async () => {
  const w = await start(); for (const [n, a] of Object.entries(YET)) { const r = await w.t.call(w.ada, n as 'mail.known', a as never); assert.ok(!r.ok && r.error.code === 'cannot' && /can’t do that yet/.test(r.error.message), `${n} ${JSON.stringify(r)}`); }
  const inside = { 'mail.cross': { body: { do: 'look', may: true } }, 'mail.crossed': { body: { part: 'refs' } }, 'mail.marks': { params: { id: 'x' } }, 'mail.marked': { params: { id: 'x' }, body: { done: [] } }, 'mail.seen': { params: { id: 'x' }, body: { changes: [] } }, 'mail.stopping': { params: { id: 'x' } }, 'mail.stopped': { params: { id: 'x' }, body: { ok: true } } } as const;
  for (const [n, a] of Object.entries(inside)) { assert.notEqual(await code(w.t.call(w.ada, n as 'mail.marks', a as never)), 'cannot', `${n}, asked by a person`); assert.equal(await code(w.t.call({ ...w.ada, via: 'system' }, n as 'mail.marks', a as never)), 'cannot', n); }
  assert.notEqual(await code(w.t.call(w.ada, 'mail.crossing')), 'ok'); assert.equal(await code(w.t.call({ ...w.ada, role: 'owner' }, 'mail.crossing')), 'cannot');
});
test('what’s to come in something that works already is refused, not dropped, and nothing’s done', async () => {
  const w = await start(), day = new Date(Date.now() + DAY).toISOString(), sent: Record<string, unknown> = { sort: 'updates', show: 'files', chase: day, sign: false }, letter = { to: ['maya@lane.example'], subject: 'Hello', text: 'Hi' }; await w.deliver(eml(), 'ada@me.inflite.ai');
  const base: Record<string, object> = { 'mail.list': { query: {} }, 'mail.send': { body: letter }, 'mail.draft': { params: { id: 'msg_draft1' }, body: letter } }, soon = (Object.entries(routes) as [string, RouteSpec][]).filter(([n, r]) => n.startsWith('mail.') && r.soon); assert.ok(soon.every(([n]) => base[n]));
  for (const [n, r] of soon) for (const k of r.soon!) { const at = { ...base[n] } as Record<string, object>, part = r.method === 'GET' ? 'query' : 'body', x = await w.t.call(w.ada, n as 'mail.list', { ...at, [part]: { ...at[part], [k]: sent[k] } } as never); assert.ok(!x.ok && x.error.code === 'cannot' && x.error.field === k, `${n} ${k} ${JSON.stringify(x)}`); }
  assert.deepEqual(await rows(w, "SELECT id FROM messages WHERE state <> 'received'"), []);
});
/** Each is a piece of its own, with tests of its own: these are the places that have to go on calling it. */
const CALLS = { 'timer.ts': ['chased', 'carriedOn', 'stragglers', 'unsaid', 'unanswered', 'cleared', 'reread'], 'handlers.ts': ['chasing', 'wishes', 'wished', 'splitOf', 'aboutOf', 'ownOf', 'usesGen1'] };
test('the clock and the routes still call every piece that’s being built', async () => {
  for (const [f, names] of Object.entries(CALLS)) { const s = readFileSync(join(src, f), 'utf8').replace(/^import .*$/gm, '').replace(/\/\/.*/g, ''); for (const n of names) assert.match(s, new RegExp(`\\b${n}\\(`), `${n} in ${f}`); }
  const ten = /\.\.\.\(tenth \?[\s\S]*?: \[\]\)/.exec(readFileSync(join(src, 'timer.ts'), 'utf8'))![0]; for (const n of CALLS['timer.ts']) assert.equal(ten.includes(`${n === 'cleared' ? 'olderCleared' : n}(`), !['chased', 'carriedOn', 'stragglers'].includes(n), `${n}: each minute, or each ten`);
});
test('the clock does all it did, with nothing new to do', async () => { const w = await homely(), was = console.error, said: unknown[] = []; console.error = (x) => { said.push(x); }; try { for (let i = 0; i < 12; i++) await tick(w.env, Date.now() + i * MIN); } finally { console.error = was; } assert.deepEqual([said, w.jobs], [[], []]); });

/* ---- the tables ---- */
/** The tables a file of these makes. */
const made = () => [...readFileSync(join(import.meta.dirname, '../migrations/0002_home.sql'), 'utf8').matchAll(/CREATE TABLE (\w+)/g)].map((m) => m[1]!);
test('the version before this one runs on the tables as they are now, and rows from before mean what they did', () => {
  const db = new DatabaseSync(':memory:'), dir = join(import.meta.dirname, '../migrations'); const before = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), b = '0002_home.sql'; for (const f of before.slice(0, before.indexOf(b))) db.exec(readFileSync(join(dir, f), 'utf8'));
  db.exec("INSERT INTO mailboxes (account, id, address, name, state, host, at) VALUES ('a', 'm', 'x@post.example', NULL, 'on', NULL, 1)"); db.exec(readFileSync(join(dir, b), 'utf8')); assert.deepEqual({ ...db.prepare('SELECT mirror, marks FROM mailboxes').get() }, { mirror: 0, marks: 0 }); db.exec("INSERT INTO mailboxes (account, id, address, name, state, host, at) VALUES ('a', 'n', 'y@post.example', NULL, 'on', NULL, 1)");
});
test('all that’s new goes when they do, and nobody else’s; one mailbox takes only its own', async () => {
  const w = await homely(), fill = async (who: string) => { for (const t of made()) { const cols = (await rows(w, `SELECT name, type FROM pragma_table_info('${t}')`)) as { name: string; type: string }[], given: Record<string, unknown> = { account: who, address: `${who}@x.example`, domain: `${who}.example`, others: 'keep', sort: null, notify: 'all', way: 'press', state: t === 'stops' ? 'asked' : t === 'crossings' ? 'copied' : 'found', box: null }; await run(w, `INSERT INTO ${t} (${cols.map((c) => c.name).join(', ')}) VALUES (${cols.map((_, i) => `?${i + 1}`).join(', ')})`, ...cols.map((c) => c.name in given ? given[c.name] : c.type === 'INTEGER' ? 1 : 'x')); } };
  await fill('acc_ada'); await fill('acc_tom'); await run(w, "INSERT INTO marks (account, mailbox, uid, n, at) VALUES ('acc_ada', 'con_1', '7', 1, 1)"); await run(w, "INSERT INTO manners (account, address) VALUES ('acc_ada', 'ada@post.example'), ('acc_ada', 'hello@marsh.example')");
  const sys: Actor = { ...w.ada, via: 'system' }, all = await (await w.t.raw(sys, 'mail.export')).json() as Record<string, unknown[]>; for (const t of made()) assert.equal(!!all[t]?.length, !['marks', 'carried'].includes(t), `${t} in a copy of everything`); assert.ok(!JSON.stringify(all.stops).includes('"url"'), 'an address that stops things is a key of a kind');
  await w.t.ok(sys, 'mail.remove', { body: { mailbox: 'con_1' } }); assert.deepEqual((await rows(w, "SELECT address FROM manners WHERE account = 'acc_ada' ORDER BY address")).map((r) => r.address), ['acc_ada@x.example', 'hello@marsh.example']); assert.equal((await rows(w, "SELECT 1 FROM marks WHERE account = 'acc_ada'")).length, 1);
  await w.t.ok(sys, 'mail.remove', { body: {} }); for (const t of made()) assert.deepEqual((await rows(w, `SELECT DISTINCT account FROM ${t}`)).map((r) => r.account), ['acc_tom'], t); assert.deepEqual(await ownOf(w.env, 'acc_ada'), []);
});

/* ---- moving from the first generation ---- */
const older = (list: { id: string; at: number }[]) => ({ async fetch(r: Request) { const u = new URL(r.url).pathname; if (u !== '/api/threads/search') return Response.json({ unread: 0, addresses: [] }); return Response.json({ threads: list, hasMore: false }); } });
const owner = (w: World): Actor => ({ ...w.ada, role: 'owner', gen1: { id: 'g1', cookie: 'c' } });
const crossing = (w: World, state: string) => run(w, "INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'mail', ?1, 1) ON CONFLICT (account, area) DO UPDATE SET state = ?1", state);
test('the first generation’s mail is shown from there until it’s moved here, and again if it goes back', async () => {
  const w = await start({ GEN1MAIL: older([]) }), is = () => usesGen1(w.env, owner(w)); assert.equal(await is(), true); assert.equal(await usesGen1(w.env, w.ada), false); assert.equal(await crossedOf(w.env.DB, 'acc_ada'), null);
  for (const [state, yes] of [['copying', true], ['copied', true], ['switching', false], ['on', false], ['going back', false], ['back', true]] as const) { await crossing(w, state); assert.equal(await is(), yes, state); }
});
test('once it’s moved, one from there is found here by the name it always had', async () => {
  let asked = 0; const w = await start({ GEN1MAIL: { async fetch() { asked++; return Response.json({}, { status: 404 }); } } }), a = owner(w); await w.deliver(eml({ Subject: 'Moved' }), 'ada@me.inflite.ai'); await run(w, "UPDATE threads SET id = 'g1_t1', last = 'g1_m1', lead = 'g1_m1'"); await run(w, "UPDATE messages SET thread = 'g1_t1', id = 'g1_m1'"); await run(w, "UPDATE files SET message = 'g1_m1'"); await crossing(w, 'on');
  assert.equal((await w.t.ok(a, 'mail.thread', { params: { id: 'g1_t1' } })).thread.subject, 'Moved'); assert.equal((await w.t.ok(a, 'mail.change', { params: { id: 'g1_t1' }, body: { flag: true, unread: false } })).thread.unread, false); const l = await w.t.ok(a, 'mail.list', { query: {} }); assert.deepEqual([l.threads.length, l.missing], [1, []]); await w.t.ok(a, 'mail.addresses'); assert.equal(asked, 0); assert.equal(await code(w.t.call(a, 'mail.thread', { params: { id: 'g1_gone' } })), 'not_found');
});
/** Mail here every other minute, and mail that began there in between, all of it here now. */
async function mixed(times: { t: number; g: boolean }[], kind: 'at' | 'later' = 'at') {
  const w = await start({ GEN1MAIL: older([]) }), base = Date.now() - 30 * DAY; for (const [i, x] of times.entries()) { await w.deliver(eml({ Subject: `${i}` }), 'ada@me.inflite.ai', 'x@lane.example', base); const id = (await rows(w, 'SELECT thread FROM messages WHERE subject = ?1', `${i}`))[0]!.thread as string, to = x.g ? `g1_t${String(i).padStart(2, '0')}` : `thr_t${String(i).padStart(2, '0')}`; await run(w, `UPDATE threads SET id = ?2, at = ?3${kind === 'later' ? ', later = ?3' : ''} WHERE id = ?1`, id, to, x.t); await run(w, 'UPDATE messages SET thread = ?2, at = ?3 WHERE thread = ?1', id, to, kind === 'later' ? base : x.t); }
  await crossing(w, 'on'); return { w, page: async (cursor: string, box: 'inbox' | 'later' = 'inbox') => (await w.t.ok(owner(w), 'mail.list', { query: { cursor, limit: 50, box } })).threads.map((t) => Number(t.id.slice(-2))) };
}
test('a list being read as it moves goes on where it was: nothing’s missed and nothing comes twice', async () => {
  const T = Date.parse('2026-12-01T09:00:00Z'), m = await mixed(Array.from({ length: 10 }, (_, i) => ({ t: T - i * MIN, g: i % 2 === 1 }))), at = (i: number) => i % 2 ? `${T - i * MIN}:t0${i}` : `${T - i * MIN}.thr_t0${i}`, rest = (i: number) => Array.from({ length: 9 - i }, (_, k) => i + 1 + k);
  assert.deepEqual(await m.page(`${at(4)}~${at(5)}`), rest(5)); assert.deepEqual(await m.page(`${at(6)}~${at(5)}`), rest(6)); assert.deepEqual(await m.page(`${at(0)}~`), rest(0), 'nothing from there had been reached'); assert.deepEqual(await m.page(`~${at(1)}`), rest(1)); assert.deepEqual(await m.page(`x${at(8)}~${at(5)}`), rest(8), 'one list had come to its end, further down'); assert.deepEqual(await m.page(`-~${at(5)}`), rest(5), 'as it was written before this version'); assert.deepEqual(await m.page(`${at(2)}~-`), rest(2));
});
test('of those put off, which go the other way, none is missed, though many are for the same minute', async () => {
  const T = Date.now() + DAY, m = await mixed(Array.from({ length: 8 }, (_, i) => ({ t: i < 6 ? T : T + DAY, g: i % 2 === 1 })), 'later'), got = await m.page(`${T}.thr_t02~`, 'later'); for (const i of [1, 3, 5, 4, 6, 7]) assert.ok(got.includes(i), `${i}`);
  const plain = world(); assert.equal(await code(plain.t.call(plain.ada, 'mail.list', { query: { cursor: 'nonsense' } })), 'bad_request'); assert.equal(await code(plain.t.call(plain.ada, 'mail.list', { query: { cursor: '' } })), 'ok', 'an empty one is the start');
});
test('only ./old knows how the first generation keeps its mail, and only its way back ever writes there', () => {
  const all = [...readdirSync(src).map((f) => f), ...readdirSync(join(src, 'old')).map((f) => `old/${f}`)].filter((f) => f.endsWith('.ts')), bare = (f: string) => readFileSync(join(src, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  for (const f of all) { const s = bare(f); if (!f.startsWith('old/') && f !== 'env.ts') assert.doesNotMatch(s, /OLD_DB|OLD_MAIL/, f); if (f !== 'old/back.ts') { assert.doesNotMatch(s, /OLD_MAIL!?\??\.(put|delete)|OLD_DB!?\??\.batch/, f); if (f.startsWith('old/')) assert.doesNotMatch(s, /\b(files|older)!?\??\.(put|delete)\(/, f); } }
});
