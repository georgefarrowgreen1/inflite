// Bringing everyone's chats across from the older Chat, against a stand-in of it with a month of talk in it: that doing it twice is doing it once, that
// it can stop anywhere, that everything's counted and nothing's lost without a name for why, and that nothing there is opened or marked by it.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor } from '@inflite/contract'; import { hashText, iso } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import * as chat from '../../../tools/older/chat.mjs'; import { older, type Older } from '../../../tools/older/index.mjs';
import { DAY, HOUR, MIN, type Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { arrive } from '../src/move/arrive.ts'; import { bring, KEEPS_ON } from '../src/move/bring.ts';
import { drop } from '../src/feed.ts'; import { tick } from '../src/timer.ts';
import { chatsFor, saidFor } from '../src/store.ts'; import { ADA, all, MAYA, NOW, say, TOM, world } from './fakes.ts';

type Who = 'maya' | 'tom' | 'ada'; const TRIO: Who[] = ['maya', 'tom', 'ada'], acc = (w: Who) => `acc_${w}`;
interface Msg { id: string; from: string; sent: number; land: number; text?: string; read?: Record<string, number>; to?: string[]; instant?: boolean; lost?: number; booked?: boolean; ct?: string; fade?: number; file?: { kind: string; once: boolean; gone?: boolean; size: number } }
interface Mark { id: string; msg: string; from: string; at: number; mark: string }
interface Link { a: string; b: string; is: string }
interface Group { id: string; name: string; people: { who: string; by: string; at: number }[] }

/** A Chat with nobody in it yet, and an older one that's full. `small`: the last few of each talk there, which have one of everything. */
async function moving({ small = true } = {}) {
  const clock = { at: NOW }, g = older({ chat }, { key: 'a-key-for-tests-only-0123456789abcdef', now: () => clock.at }); await g.order({ area: 'chat', do: 'fill' }); const s = g.state('chat');
  if (small) for (const [k, l] of s.list<Msg[]>('said/')) s.put(k, l.slice(k.startsWith('said/g') ? -14 : -24));
  const w = await world({ home: 'gen1', people: [] }), env = { ...w.env, GEN1: g } as unknown as Env, actors = Object.fromEntries(await Promise.all(TRIO.map(async (x) => [x, testActor({ account: acc(x), name: x, via: 'system', role: x === 'maya' ? 'owner' : 'member', gen1: await g.as(x) })] as const))) as Record<Who, Actor>;
  const k = { mt: 'u maya tom', ma: 'u ada maya', walk: `g ${s.get<Group[]>('groups')![0]!.id}`, two: `g ${s.get<Group[]>('groups')![1]!.id}` }, api = tester('chat', handlers, env);
  const once = (who: Who, turn?: number) => bring(env, actors[who], () => clock.at, turn);
  /** As the clock on live does it: again while it says so, and no more than it should ever take. */
  const run = async (who: Who, turn?: number) => { for (let i = 0; i < 60; i++) { const r = await once(who, turn); if (r.next !== null && r.next <= clock.at) continue; return r; } throw new Error('it never finished'); };
  return { ...w, env, g, s, clock, actors, k, api, once, run, said: (at: string) => s.get<Msg[]>(`said/${at}`)!, put: (at: string, m: Msg[]) => s.put(`said/${at}`, m), marks: (at: string) => s.get<Mark[]>(`marks/${at}`) ?? [], everyone: async () => { for (const x of TRIO) await run(x); }, moved: (who: Who) => at(clock.at, () => api.ok(actors[who], 'chat.moving')) };
}
type World = Awaited<ReturnType<typeof moving>>;
const at = async <T>(when: number, f: () => Promise<T>): Promise<T> => { mock.timers.enable({ apis: ['Date'], now: when }); try { return await f(); } finally { mock.timers.reset(); } };
const home = (w: World, to: 'here' | 'gen1', o: object = {}, who: Who = 'maya') => at(w.clock.at, () => w.api.call(w.actors[who], 'chat.home', { body: { home: to, may: 'all', ...o } }));
/** Each of them opens InFlite 2, as its app says it does. */
const opened = (w: World, ...who: Who[]) => at(w.clock.at, async () => { for (const x of who) await w.api.ok({ ...w.actors[x], via: 'session' }, 'chat.start'); });
const switched = async (w: World) => { await w.everyone(); const r = await home(w, 'here', { anyway: true }); assert.ok(r.ok, JSON.stringify(r)); w.clock.at += HOUR; };
const one = (from: string, when: number, o: Partial<Msg> = {}): Msg => ({ id: crypto.randomUUID(), from, sent: when, land: when, instant: true, text: 'And another thing', ...o });
const id = async (w: World, who: string) => { const { results } = await w.DB.prepare('SELECT account FROM people WHERE handle = ?1').bind(who).all<{ account: string }>(); return results[0]!.account; };
/** Everything here but what only says when it was looked at, in an order of its own. */
const TABLES = ['people', 'chats', 'members', 'said', 'wraps', 'marks', 'files', 'asks', 'blocks', 'ties', 'room'];
const dump = async (db: D1Database, but: string[] = ['seq', 'floor']) => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, (await all(db, `SELECT * FROM ${t}`)).map((r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !but.includes(k)).map(([k, v]) => [k, k === 'wraps' ? Object.entries(JSON.parse(v as string)).sort() : v])))).sort()] as const)));
const feed = (db: D1Database) => all(db, 'SELECT * FROM feed ORDER BY account, seq');
/** What each account's keeping, counted from what there is. */
const rightRoom = async (db: D1Database) => assert.deepEqual((await all<{ account: string; words: number; files: number }>(db, 'SELECT account, words, files FROM room WHERE words <> 0 OR files <> 0 ORDER BY account')), await all(db, `SELECT p.account, (SELECT coalesce(sum(size), 0) FROM said WHERE "by" = p.account) + (SELECT coalesce(sum(length(k.body) + (SELECT coalesce(sum(length(value)), 0) FROM json_each(k.wraps))), 0) FROM marks k WHERE k."by" = p.account) AS words, (SELECT coalesce(sum(size), 0) FROM files WHERE "by" = p.account AND gone IS NULL) AS files FROM people p WHERE words <> 0 OR files <> 0 ORDER BY p.account`), 'the room each has');

/* ---- once, twice, and in pieces ---- */
test('a whole month comes, every number agrees, and each difference has a name', { timeout: 240_000 }, async () => {
  const w = await moving({ small: false }); for (const who of TRIO) {
    const r = await w.run(who); assert.equal(r.state, 'checked', JSON.stringify(await w.moved(who))); assert.equal(r.next, w.clock.at + 10 * MIN); const m = await w.moved(who), why = Object.fromEntries(m.apart.map((x) => [x.why, x.n]));
    assert.deepEqual([m.here!.friends, m.here!.asks, m.here!.blocked, m.here!.groups, m.here!.people, m.here!.unread], [m.there!.friends, m.there!.asks, m.there!.blocked, m.there!.groups, m.there!.people, m.there!.unread]);
    assert.equal(m.there!.messages - m.here!.messages, why.air ?? 0, 'what isn’t here is on its way'); assert.equal(m.trouble, undefined);
  }
  const m = await w.moved('maya'); assert.deepEqual({ ...m.there!, messages: 0, marks: 0, files: 0 }, { friends: 3, asks: 2, blocked: 1, groups: 2, people: 14, messages: 0, marks: 0, files: 0, unread: 5 }); assert.ok(m.there!.messages > 600); assert.deepEqual(m.apart.map((x) => x.why).sort(), ['air', 'gone', 'once']);
  assert.deepEqual(w.g.noted(), {}, 'nothing to see once was asked for, and it was always asked quietly'); await rightRoom(w.DB);
  const kept = await all<{ chat: string; id: string; size: number; hash: string }>(w.DB, 'SELECT chat, id, size, hash FROM files WHERE gone IS NULL'); assert.equal(kept.length, 3); for (const f of kept) { const b = w.files.get(`${f.chat}/${f.id}`)!; assert.equal(b.length, f.size); assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256', b.slice())).toString('base64url'), f.hash); }
  // As a device would be told of it: what was said, in its order, how it's opened, and nothing of what's been read as new.
  const mt = (await chatsFor(w.DB, MAYA)).find((c) => c.kind === 'pair' && c.people.some((p) => p.account === TOM))!, there = w.said(w.k.mt).filter((x) => !x.lost && x.land <= w.clock.at && x.sent <= w.clock.at); assert.equal(mt.mine.unread, 4);
  const rows = await all<{ id: string; at: number; was: string; form: number }>(w.DB, 'SELECT id, "at", was, form FROM said WHERE chat = ?1 AND note IS NULL ORDER BY "at"', mt.id), late = there.find((x) => !x.instant)!; assert.ok(rows.length >= 290 && rows.every((r) => r.form === 1));
  const place = rows.map((r) => JSON.parse(r.was).id as string); assert.deepEqual(place.filter((x) => x !== late.id), there.filter((x) => place.includes(x.id) && x !== late).sort((a, b) => a.sent - b.sent).map((x) => x.id)); assert.ok(rows.some((r) => r.id === `msg_${late.id}` && JSON.parse(r.was).sentAt === late.sent));
});
test('twice is once: nothing here changes, and no device is told anything', async () => {
  const w = await moving(); await w.everyone(); await w.everyone(); const was = await dump(w.DB), told = await feed(w.DB); w.clock.at += MIN; await w.everyone(); w.clock.at += 25 * MIN; await w.everyone(); assert.deepEqual(await dump(w.DB), was); assert.deepEqual(await feed(w.DB), told);
  // (and once a day, when everything's read again)
  for (const [k, l] of w.s.list<Msg[]>('said/')) w.s.put(k, l.map((m) => m.land > w.clock.at ? { ...m, land: w.clock.at + 3 * DAY, ...(m.booked ? { sent: w.clock.at + 3 * DAY } : {}) } : m.file && !m.file.gone ? { ...m, file: { ...m.file, gone: true } } : m)); w.clock.at += DAY + MIN; await w.everyone(); assert.deepEqual((await dump(w.DB)).said, was.said); assert.deepEqual(await feed(w.DB), told); assert.equal((await w.moved('maya')).state, 'checked');
});
test('stopped at every step and gone on with is the same as straight through', { timeout: 300_000 }, async () => {
  const w = await moving(), kept = w.s.list(''), fresh = async () => { const o = await world({ home: 'gen1', people: [] }); return { ...o, env: { ...o.env, GEN1: w.g } as unknown as Env }; }, go = async (env: Env, who: Who, turn?: number) => { for (let i = 0; i < 60; i++) { const r = await bring(env, w.actors[who], () => w.clock.at, turn); if (r.state === 'checked' && r.next! > w.clock.at) return i; } throw new Error('it never finished'); };
  const straight = await fresh(); for (const x of TRIO) await go(straight.env, x); const want = await dump(straight.DB), files = [...straight.files.keys()].sort(); assert.ok(want.said!.length > 60);
  // One chat, or four files, at a time.
  const slow = await fresh(); let calls = 0; for (const x of TRIO) calls += await go(slow.env, x, 0); assert.ok(calls > 6); assert.deepEqual(await dump(slow.DB), want); assert.deepEqual([...slow.files.keys()].sort(), files);
  // The older Chat stops answering after so many, for each many.
  for (let n = 0; ; n++) { const o = await fresh(); await w.g.order({ area: 'chat', do: 'stop', after: n, times: 1 }); const r = await bring(o.env, w.actors.maya, () => w.clock.at); await w.g.order({ area: 'chat', do: 'back' }); if (r.state === 'checked') { assert.ok(n > 5); break; } assert.equal(r.state, 'copying'); assert.ok(r.next! > w.clock.at); for (const x of TRIO) await go(o.env, x); assert.deepEqual(await dump(o.DB), want, `after ${n}`); }
  // And the Worker itself, gone between one batch and the next.
  for (let n = 1; ; n += 3) { const o = await fresh(), batch = o.DB.batch.bind(o.DB); let i = 0, broke = false; o.DB.batch = (async (all: D1PreparedStatement[]) => { if (++i === n) { broke = true; throw new Error('gone'); } return batch(all); }) as typeof o.DB.batch; await bring(o.env, w.actors.maya, () => w.clock.at).catch(() => {}); o.DB.batch = batch; if (!broke) { assert.ok(n > 10); break; } for (const x of TRIO) await go(o.env, x); assert.deepEqual(await dump(o.DB), want, `at batch ${n}`); }
  assert.deepEqual(w.s.list(''), kept, 'nothing there changed'); assert.deepEqual(w.g.noted(), {});
});
test('whoever comes first, and two at once, it’s the same', async () => {
  const w = await moving(), o = await world({ home: 'gen1', people: [] }), env = { ...o.env, GEN1: w.g } as unknown as Env; await w.everyone(); await w.everyone();
  for (let i = 0; i < 3; i++) await Promise.all([...TRIO].reverse().map((x) => bring(env, w.actors[x], () => w.clock.at))); const but = ['seq', 'floor', 'at', 'told'], a = await dump(w.DB, but), b = await dump(o.DB, but); for (const t of TABLES) assert.deepEqual(b[t], a[t], t);
});

/* ---- what's odd ---- */
test('other words under the same id stop it, and both are kept', async () => {
  const w = await moving(); await w.run('maya'); const was = await dump(w.DB); w.put(w.k.mt, [...w.said(w.k.mt), one('tom', w.clock.at)]); await w.g.order({ area: 'chat', do: 'stop', as: 'words', after: 0 }); w.clock.at += MIN; const r = await w.run('maya'), m = await w.moved('maya');
  assert.equal(r.state, 'failed'); assert.equal(r.next, null, 'until someone’s looked'); assert.match(m.trouble!, /the same number and different words/); assert.deepEqual((await dump(w.DB)).said, was.said); await w.g.order({ area: 'chat', do: 'back' }); assert.equal((await w.run('maya')).state, 'checked'); assert.equal((await w.moved('maya')).trouble, undefined);
});
test('the older Chat not answering, asking for a minute, or not knowing them any more: nothing’s lost, and it says what’s happening', async () => {
  const w = await moving(); for (const [as, says, wait] of [[undefined, /isn’t answering.*carries on/, MIN], ['429', /asked for a minute/, MIN], ['401', /sign in again/, MIN]] as const) {
    await w.g.order({ area: 'chat', do: 'stop', after: 0, ...(as ? { as } : {}) }); const r = await w.once('maya').catch((e) => { throw new Error(`${as}: ${e}`); }); assert.equal(r.state, 'copying'); assert.ok(r.next! >= w.clock.at + wait); assert.match((await w.moved('maya')).trouble!, says); await w.g.order({ area: 'chat', do: 'back' });
  }
  assert.equal((await w.run('maya')).state, 'checked'); assert.equal((await w.moved('maya')).trouble, undefined);
  // Once it's all here, a bad day there doesn't make it unsure of what it has.
  await w.g.order({ area: 'chat', do: 'stop', after: 0 }); w.clock.at += 10 * MIN; const r = await w.once('maya'); assert.equal(r.state, 'checked'); assert.match((await w.moved('maya')).trouble!, /isn’t answering/);
});
test('the older Chat away for hours: it’s asked every ten minutes at most, and what hasn’t arrived just after is given its own few tries. Signed out, it’s an hour', async () => {
  const w = await moving(), waits = async (n: number) => { const all: number[] = []; for (let i = 0; i < n; i++) { const r = await w.once('maya'); all.push(r.next! - w.clock.at); w.clock.at = r.next!; } return all; }; await w.g.order({ area: 'chat', do: 'stop', after: 0 }); assert.deepEqual(await waits(8), [1, 2, 4, 8, 10, 10, 10, 10].map((m) => m * MIN)); await w.g.order({ area: 'chat', do: 'stop', after: 0, as: '401' }); assert.equal((await waits(1))[0], HOUR);
  await w.g.order({ area: 'chat', do: 'back' }); const r = await w.run('maya'); assert.equal(r.state, 'checked');
});
test('someone with nothing in the older Chat has nothing to bring, and that’s all of it', async () => {
  const w = await moving(), r = await bring(w.env, testActor({ account: 'acc_sam' }), () => w.clock.at), m = await w.api.ok(testActor({ account: 'acc_sam', via: 'system' }), 'chat.moving'); assert.deepEqual([r.state, r.next], ['checked', w.clock.at + DAY]); assert.deepEqual(m.there, m.here);
  assert.deepEqual(await bring({ ...w.env, GEN1: undefined } as unknown as Env, testActor({ account: 'acc_ivy' }), () => w.clock.at), { home: 'gen1', state: 'new', next: null, heard: [] });
});
test('a run for someone who hasn’t opened it yet puts them here, by the name and the key their friends know', async () => {
  const w = await moving(); await w.run('maya'); const tom = await id(w, 'tom'); assert.match(tom, /^old_/); const key = (await all(w.DB, 'SELECT "key" FROM people WHERE account = ?1', tom))[0]!.key; await w.run('tom');
  const row = (await all(w.DB, 'SELECT * FROM people WHERE handle = ?1', 'tom'))[0]!; assert.deepEqual([row.account, row.name, row.key], [TOM, 'Tom', key]); assert.equal((await all(w.DB, 'SELECT 1 FROM people WHERE account = ?1', tom)).length, 0);
});

/** The older Chat, with something of someone's own changed in what it says of them. */
const theirs = (w: World, me: () => object) => { const old = w.env.GEN1!; w.env.GEN1 = { fetch: async (url: string, init: RequestInit) => { const a = await old.fetch(url, init); if (!url.includes('/sync')) return a; const b = await a.json() as { me: object }; return Response.json({ ...b, me: { ...b.me, ...me() } }); } } as unknown as Env['GEN1']; };
test('what they’d chosen there is so here until everyone’s moved, and after that it’s theirs to choose', async () => {
  const w = await moving(), is = async () => Object.values((await all(w.DB, 'SELECT receipts, about, typing FROM people WHERE account = ?1', MAYA))[0]!), t = await w.api.ok(w.actors.maya, 'chat.moving'); assert.equal(t.state, 'new'); let chose: object = { receipts: false, showOnline: true, showTyping: false }; theirs(w, () => chose);
  // (it isn't lost by the first go not getting there)
  await w.g.order({ area: 'chat', do: 'stop', after: 0 }); await w.once('maya').catch(() => {}); await w.g.order({ area: 'chat', do: 'back' });
  await w.DB.prepare('INSERT INTO people (account, name, made) VALUES (?1, \'Maya L\', 1)').bind(MAYA).run(); await w.run('maya'); assert.deepEqual(await is(), [0, 1, 0]); assert.equal((await all(w.DB, 'SELECT name FROM people WHERE account = ?1', MAYA))[0]!.name, 'Maya L');
  // What she's read, she doesn't say here either.
  await w.run('tom'); const c = (await chatsFor(w.DB, TOM)).find((x) => x.kind === 'pair' && x.people.some((p) => p.account === MAYA))!; assert.equal(c.people.find((p) => p.account === MAYA)!.read, undefined); assert.ok((await saidFor(w.DB, TOM, 's.chat = ?2 AND s."by" = ?1', [c.id])).every((m) => m.readOn === undefined));
  chose = { receipts: true, showOnline: false, showTyping: true }; w.clock.at += MIN; await w.run('maya'); assert.deepEqual(await is(), [1, 0, 1]);
  await switched(w); await w.DB.prepare('UPDATE people SET receipts = 0, about = 1').run(); await w.run('maya'); assert.deepEqual(await is(), [0, 1, 1]);
});
test('someone who first comes once everyone’s moved still has off what they’d turned off there, and their devices hear of it, once', async () => {
  const w = await moving(); await w.run('maya'); await w.run('ada'); assert.ok((await home(w, 'here', { anyway: true })).ok); w.clock.at += HOUR; theirs(w, () => ({ receipts: false, showOnline: false, showTyping: true })); await w.DB.prepare('INSERT INTO people (account, name, typing, made) VALUES (?1, \'Tom\', 0, 1)').bind(TOM).run(); await w.run('tom');
  const is = async () => Object.values((await all(w.DB, 'SELECT receipts, about, typing FROM people WHERE account = ?1', TOM))[0]!); assert.deepEqual(await is(), [0, 0, 0], 'and nothing’s turned on that’s off here'); assert.equal((await all(w.DB, "SELECT 1 FROM feed WHERE account = ?1 AND kind = 'me'", TOM)).length, 1);
  await w.DB.prepare('UPDATE people SET receipts = 1 WHERE account = ?1').bind(TOM).run(); w.clock.at += DAY; await w.run('tom'); assert.deepEqual(await is(), [1, 0, 0]);
});
test('nothing that fades goes by this clock before everyone’s moved, nor after it before whoever hasn’t read it yet has come for it', async () => {
  for (const when of ['before', 'after']) {
    const w = await moving(), m = one('maya', NOW - 2 * DAY, { to: ['tom', 'ada'], fade: DAY }), has = async (who: Who) => (await saidFor(w.DB, acc(who), 's.id = ?2', [`msg_${m.id}`])).length, on = async (d = 11 * MIN) => { w.clock.at += d; await at(w.clock.at, () => tick(w.env, w.clock.at)); }; w.put(w.k.walk, [...w.said(w.k.walk), m]); await w.run('maya'); assert.equal(await has('maya'), 1);
    if (when === 'after') assert.ok((await home(w, 'here', { anyway: true })).ok); await on(); assert.equal(await has('maya'), 1, when); await w.run('tom'); await on(); await w.run('ada'); await on(); assert.deepEqual(await Promise.all(TRIO.map(has)), [1, 1, 1], when);
    if (when === 'before') assert.ok((await home(w, 'here', { anyway: true })).ok); else { await on(20 * DAY); assert.equal(await has('ada'), 1, 'she still hasn’t read it'); }
    await w.DB.prepare('UPDATE wraps SET read_on = ?2 WHERE msg = ?1 AND account <> ?3').bind(`msg_${m.id}`, w.clock.at, MAYA).run(); await on(KEEPS_ON); assert.deepEqual(await Promise.all(TRIO.map(has)), [0, 0, 0], 'and then it goes, though others in it never came');
  }
});
test('nobody who never comes across keeps a group’s fading messages for ever', async () => {
  const w = await moving(), m = one('maya', NOW - 2 * DAY, { to: ['tom', 'ada'], fade: DAY }), n = async () => (await all(w.DB, 'SELECT 1 FROM said WHERE id = ?1', `msg_${m.id}`)).length; w.put(w.k.walk, [...w.said(w.k.walk), m]); await w.run('maya'); assert.equal(await n(), 1); assert.ok((await home(w, 'here', { anyway: true })).ok); for (const [d, left] of [[HOUR, 1], [KEEPS_ON, 0]] as const) { w.clock.at += d; await at(w.clock.at, () => tick(w.env, w.clock.at)); assert.equal(await n(), left); }
});
test('since when they’ve hidden what they’ve read is known: from their coming, or from its being turned off there', async () => {
  const w = await moving(), hid = async (a = MAYA) => (await all<{ hid: number | null }>(w.DB, 'SELECT hid FROM people WHERE account = ?1', a))[0]!.hid; let chose: object = { receipts: false }; theirs(w, () => chose); await w.run('maya'); const first = w.clock.at; assert.equal(await hid(), first); w.clock.at += 11 * MIN; chose = { receipts: false, showOnline: false }; await w.run('maya'); assert.equal(await hid(), first); chose = { receipts: true }; w.clock.at += 11 * MIN; await w.run('maya'); assert.equal(await hid(), null); chose = { receipts: false }; w.clock.at += 11 * MIN; await w.run('maya'); assert.equal(await hid(), w.clock.at);
  chose = { receipts: true }; await w.run('tom'); await switched(w); await w.DB.prepare('UPDATE people SET receipts = 0, hid = 5 WHERE account = ?1').bind(TOM).run(); chose = { receipts: false }; await w.run('tom'); assert.equal(await hid(TOM), 5, 'and once everyone’s moved it’s theirs to say');
});
test('someone who’s talked here with the same person as there keeps both, and it says it can’t join them', async () => {
  const w = await moving(); await w.run('tom'); const old = await id(w, 'maya'); assert.match(old, /^old_/); await w.DB.batch([w.DB.prepare('INSERT INTO people (account, name, made) VALUES (?1, \'Maya\', 1)').bind(MAYA), w.DB.prepare("INSERT INTO chats (id, kind, pair, made) VALUES ('cht_new', 'pair', ?1, 1)").bind([MAYA, TOM].sort().join(' ')), ...[MAYA, TOM].map((a) => w.DB.prepare("INSERT INTO members (chat, account, joined) VALUES ('cht_new', ?1, 1)").bind(a))]); await say(w.DB, 'cht_new', MAYA, [TOM], w.clock.at);
  const was = await dump(w.DB), r = await w.run('maya'); assert.equal(r.state, 'failed'); assert.match((await w.moved('maya')).trouble!, /Both are kept/); assert.deepEqual(await dump(w.DB), was);
  // One with nothing in it gives way.
  await w.DB.batch([w.DB.prepare("DELETE FROM wraps WHERE msg IN (SELECT id FROM said WHERE chat = 'cht_new')"), w.DB.prepare("DELETE FROM said WHERE chat = 'cht_new'")]);
  // (what's waiting to be said there is something said)
  await w.DB.prepare(`INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, hash) VALUES ('msg_wait', 'cht_new', ?1, ?2, 'K', 'b', '{}', '[]', 'h')`).bind(MAYA, w.clock.at + DAY).run(); assert.equal((await w.run('maya')).state, 'failed'); assert.equal((await all(w.DB, 'SELECT 1 FROM later l JOIN chats c ON c.id = l.chat')).length, 1); await w.DB.prepare('DELETE FROM later').run(); assert.equal((await w.run('maya')).state, 'checked'); assert.equal((await all(w.DB, "SELECT 1 FROM chats WHERE id = 'cht_new'")).length, 0); assert.equal((await all(w.DB, 'SELECT 1 FROM people WHERE account = ?1', old)).length, 0);
});

/* ---- marks, and who's there ---- */
test('a mark changed between two runs is the new one, one taken off goes, and one hidden by a block stays for the others', async () => {
  const w = await moving(); await w.everyone(); const nine = await id(w, 'nine'), walk = w.marks(w.k.walk), msg = `msg_${walk[0]!.msg}`, on = (by: string) => all<{ body: string; id: string; wraps: string }>(w.DB, 'SELECT body, id, wraps FROM marks WHERE msg = ?1 AND "by" = ?2', msg, by);
  assert.deepEqual(Object.keys(JSON.parse((await on(nine))[0]!.wraps)).sort(), [ADA, TOM]); const mt = w.marks(w.k.mt), [mine, toms, toms2] = [mt.find((x) => x.from === 'maya')!, ...mt.filter((x) => x.from === 'tom')];
  await w.g.order({ area: 'chat', do: 'late' }); w.s.put(`marks/${w.k.walk}`, walk.filter((x) => x.from !== 'maya')); w.clock.at += MIN; await w.run('maya'); w.clock.at += DAY; await w.run('maya');
  const row = (m: Mark) => all<{ body: string; id: string }>(w.DB, 'SELECT body, id FROM marks WHERE msg = ?1 AND "by" = ?2', `msg_${m.msg}`, acc(m.from as Who)).then((r) => r[0]!); assert.ok((await row(mine)).body); const now = w.marks(w.k.mt).find((x) => x.from === 'tom')!; assert.equal((await row(toms!)).id, `mrk_${now.id}`); assert.ok((await row(toms!)).body); assert.equal((await row(toms2!)).body, '');
  assert.ok((await on(nine))[0]!.body, 'Nine’s is there for everyone else, though Maya isn’t shown it'); assert.equal((await on(MAYA))[0]!.body, '', 'hers she took off'); await rightRoom(w.DB); assert.equal((await w.moved('maya')).state, 'checked');
});
test('a mark that was made while someone’s own answer was on its way isn’t taken for one that’s gone', async () => {
  const w = await moving(), m = w.said(w.k.mt).filter((x) => x.from === 'maya' && x.land < NOW - DAY && !x.lost).at(-1)!, k = { id: crypto.randomUUID(), msg: m.id, from: 'tom', at: NOW + MIN + 1, mark: '❤️' }; await w.everyone(); const old = w.env.GEN1!, body = async () => (await all<{ body: string }>(w.DB, 'SELECT body FROM marks WHERE id = ?1', `mrk_${k.id}`))[0]?.body; let once = true;
  w.put(w.k.mt, [...w.said(w.k.mt), one('tom', NOW + 1)]); w.clock.at += MIN;
  w.env.GEN1 = { fetch: async (url: string, init: RequestInit) => { const a = await old.fetch(url, init); if (once && url.includes('/messages?') && url.includes(w.actors.tom.gen1!.id)) { once = false; w.s.put(`marks/${w.k.mt}`, [...w.marks(w.k.mt), k]); w.clock.at += 2; await bring({ ...w.env, GEN1: old } as Env, w.actors.tom, () => w.clock.at); assert.ok(await body()); } return a; } } as unknown as Env['GEN1'];
  await w.DB.prepare("UPDATE moved SET place = json_set(place, '$.full', 0) WHERE account = ?1").bind(TOM).run(); await w.run('maya'); assert.equal(once, false); assert.ok(await body()); w.clock.at += DAY; await w.everyone(); assert.ok(await body());
  // And one that has gone still goes.
  w.s.put(`marks/${w.k.mt}`, w.marks(w.k.mt).filter((x) => x.id !== k.id)); w.clock.at += DAY; await w.run('maya'); assert.equal(await body(), ''); await rightRoom(w.DB);
});
test('until everyone’s moved, who’s friends, who’s asked, who’s blocked and who’s in what follow the older Chat', async () => {
  const w = await moving(); await w.everyone(); const four = await id(w, 'four'), seven = await id(w, 'seven'), nine = await id(w, 'nine'), g = w.s.get<Group[]>('groups')!; w.s.put('links', [...w.s.get<Link[]>('links')!.filter((l) => ![l.a, l.b].some((x) => ['four', 'seven', 'nine'].includes(x))), { a: 'seven', b: 'maya', is: 'ok' }, { a: 'maya', b: 'four', is: 'blocked' }]);
  w.s.put('groups', g.map((x, i) => i ? x : { ...x, name: 'Sunday walk', people: [...x.people.filter((p) => p.who !== 'five'), { who: 'thirteen', by: 'tom', at: w.clock.at }].filter((p) => p.who !== 'thirteen') })); w.clock.at += MIN; await w.run('maya'); assert.equal((await w.moved('maya')).state, 'checked', JSON.stringify(await w.moved('maya')));
  assert.deepEqual((await all(w.DB, 'SELECT who FROM blocks WHERE "by" = ?1', MAYA)).map((r) => r.who), [four]); assert.deepEqual(await all(w.DB, 'SELECT "by" FROM asks WHERE "to" = ?1', MAYA), []); assert.notEqual(seven, nine);
  const open = (await chatsFor(w.DB, MAYA)).filter((c) => c.kind === 'pair' && !c.ended).map((c) => c.people.find((p) => p.account !== MAYA)!.account); assert.ok(open.includes(seven) && !open.includes(four)); const walk = (await all<{ id: string; name: string }>(w.DB, 'SELECT id, name FROM chats WHERE was = ?1', g[0]!.id))[0]!; assert.equal(walk.name, 'Sunday walk'); const five = await id(w, 'five'); assert.ok((await all<{ left: number | null }>(w.DB, 'SELECT left FROM members WHERE chat = ?1 AND account = ?2', walk.id, five))[0]!.left);
});
test('someone added to a group in the old Chat after the switch isn’t added here, and what they say there stays there', async () => {
  const w = await moving(), g = w.s.get<Group[]>('groups')!; await switched(w); const t = w.clock.at; w.s.put('groups', g.map((x, i) => i ? { ...x, people: [...x.people, { who: 'five', by: 'four', at: t }] } : x)); w.s.put(`events/${g[1]!.id}`, [...w.s.get<object[]>(`events/${g[1]!.id}`)!, { at: t, kind: 'add', by: 'four', who: 'five' }]);
  w.put(w.k.two, [...w.said(w.k.two), one('five', t + 1, { to: ['four', 'maya'] }), one('four', t + 2, { to: ['maya', 'five'] })]); w.s.put('groups', [...w.s.get<Group[]>('groups')!, { ...g[1]!, id: crypto.randomUUID(), name: 'New there', made: t }]); w.clock.at += MIN; await w.run('maya');
  const two = (await all<{ id: string }>(w.DB, 'SELECT id FROM chats WHERE was = ?1', g[1]!.id))[0]!.id; assert.equal((await all(w.DB, 'SELECT account FROM members WHERE chat = ?1 AND left IS NULL', two)).length, 2); const now = w.said(w.k.two), here = new Set((await saidFor(w.DB, MAYA, 's.chat = ?2', [two])).map((x) => x.id)); assert.ok(here.has(`msg_${now.at(-1)!.id}`)); assert.ok(!here.has(`msg_${now.at(-2)!.id}`));
  assert.equal((await all(w.DB, "SELECT 1 FROM chats WHERE name = 'New there'")).length, 0); const m = await w.moved('maya'); assert.equal(m.state, 'checked', JSON.stringify(m)); assert.ok(m.apart.some((x) => x.why === 'outside' && x.n >= 3), JSON.stringify(m.apart));
});

test('what’s faded here stays gone, what the older Chat has let go of stays here, and more than it gives at once is named', async () => {
  const w = await moving(), many = Array.from({ length: 300 }, (_, i) => one(i % 2 ? 'tom' : 'ada', w.clock.at - DAY + i * MIN, { ct: `sealed ${i} `.padEnd(i > 240 ? 60_000 : 40, 'x'), read: { tom: w.clock.at, ada: w.clock.at } })); w.put('u ada tom', many); await w.run('tom'); assert.equal((await w.moved('tom')).state, 'checked', JSON.stringify(await w.moved('tom'))); await rightRoom(w.DB);
  const why = async () => Object.fromEntries((await w.moved('tom')).apart.map((x) => [x.why, x.n])), n = async () => (await all(w.DB, "SELECT 1 FROM said WHERE id LIKE 'msg_%' AND body LIKE 'sealed %'")).length, was = await why(); assert.equal(await n(), 300);
  // Seven more there, so the first seven of them aren't given any more.
  w.clock.at += MIN; w.put('u ada tom', [...many, ...Array.from({ length: 7 }, (_, i) => one('ada', w.clock.at - 100 + i, { ct: `sealed again ${i}`.padEnd(40, 'x') }))]); await w.run('tom'); assert.equal(await n(), 307); assert.equal((await why()).held, 7); assert.equal((await w.moved('tom')).state, 'checked');
  // One gone here, by the clock: it isn't brought back. And two the older Chat has let go of are still here.
  const [a, b, c] = [many[100]!, many[150]!, many[151]!]; for (const x of [TOM, await id(w, 'ada')]) await hidden(w, x, `msg_${a.id}`); w.put('u ada tom', w.said('u ada tom').filter((m) => m !== b && ![b.id, c.id].includes(m.id))); w.clock.at += DAY; await w.run('tom');
  assert.equal(await n(), 306); assert.equal((await why()).faded, (was.faded ?? 0) + 3, JSON.stringify(await w.moved('tom'))); assert.equal((await w.moved('tom')).state, 'checked');
});

test('what’s past its thirty days there isn’t brought or counted, though the older Chat hasn’t got to it yet, and what’s here goes when it goes there', async () => {
  const w = await moving(), t = w.clock.at, MONTH = 30 * DAY, m = (from: string, ago: number, o: Partial<Msg> = {}) => one(from, t - ago, o), over = [m('tom', MONTH, { instant: true }), m('maya', MONTH + 5 * MIN)], late = m('tom', MONTH + DAY, { instant: false, land: t - MONTH + HOUR }), soon = m('tom', MONTH - HOUR), young = m('maya', DAY, { read: { tom: t } }), g = w.s.get<Group[]>('groups')![0]!;
  w.put(w.k.mt, [...over, late, soon, young]); w.s.put(`marks/${w.k.mt}`, [over[0]!, soon].map((x) => ({ id: crypto.randomUUID(), msg: x.id, from: 'maya', at: t - HOUR, mark: 'heart' }))); w.s.put(`events/${g.id}`, [{ at: t - MONTH - MIN, kind: 'rename', by: 'maya', name: 'Long ago' }, ...w.s.get<object[]>(`events/${g.id}`)!]);
  const old = w.env.GEN1!, has = async (x: Msg) => (await all(w.DB, 'SELECT 1 FROM said WHERE id = ?1', `msg_${x.id}`)).length, agree = async () => { const r = await w.moved('maya'); assert.equal(r.state, 'checked', JSON.stringify(r)); assert.equal(r.here!.unread, r.there!.unread); return r; };
  // (its clock hasn't come round: it still gives what it lets go of next)
  const late2 = async (url: string, init: RequestInit) => { const a = w.clock.at; w.clock.at = Math.min(a, t + (a - t) / 1e6 - 6 * MIN); try { return await old.fetch(url, init); } finally { w.clock.at = a; } }; w.env.GEN1 = { fetch: late2 } as unknown as Env['GEN1'];
  await w.everyone(); await agree(); assert.deepEqual(await Promise.all([...over, late, soon, young].map(has)), [0, 0, 1, 1, 1]); assert.equal((await all(w.DB, "SELECT 1 FROM said WHERE note LIKE '%Long ago%'")).length, 0); assert.equal(JSON.parse((await all<{ was: string }>(w.DB, 'SELECT was FROM said WHERE id = ?1', `msg_${late.id}`))[0]!.was).landed, late.land);
  // An hour on, two more have had theirs, one by when it arrived. They go here whether or not the older Chat has got to them, and aren't given back.
  w.clock.at += HOUR + MIN; await tick(w.env, w.clock.at); assert.deepEqual(await Promise.all([late, soon, young].map(has)), [0, 0, 1]); await w.everyone(); await agree(); w.clock.at += DAY; await w.everyone(); await agree(); assert.deepEqual(await Promise.all([late, soon, young].map(has)), [0, 0, 1]); await rightRoom(w.DB);
  // A device that's kept one brings it to nothing.
  const x = over[0]!, ids = { maya: w.actors.maya.gen1!.id, tom: w.actors.tom.gen1!.id }; assert.deepEqual(await at(w.clock.at, () => w.api.ok({ ...w.actors.maya, via: 'session' }, 'chat.held', { body: { said: [{ was: { id: x.id, from: ids.tom, to: ids.maya, type: 'msg', sentAt: x.sent }, body: 'sealed long ago' }] } })), { kept: 0, had: 1, turned: [] }); assert.equal(await has(x), 0);
});

test('what comes into view there once something newer has gone is brought, however long ago it was said', async () => {
  const w = await moving(), many = Array.from({ length: 310 }, (_, i) => one(i % 2 ? 'tom' : 'ada', w.clock.at - DAY + i * MIN, { read: { tom: w.clock.at, ada: w.clock.at } })), n = async () => (await all(w.DB, 'SELECT 1 FROM said WHERE id IN (SELECT value FROM json_each(?1))', JSON.stringify(many.map((m) => `msg_${m.id}`)))).length; w.put('u ada tom', many); await w.run('tom'); assert.equal(await n(), 300);
  w.put('u ada tom', many.slice(0, 300)); w.clock.at += 10 * MIN; await w.run('tom'); assert.equal(await n(), 310); const m = await w.moved('tom'); assert.equal(m.state, 'checked', JSON.stringify(m));
});

/** Deleted for one person and nobody else, as chat.hide does it: once nobody has it, it's gone. */
const hidden = async (w: World, account: string, msg: string) => { const { chat } = (await all<{ chat: string }>(w.DB, 'SELECT chat FROM said WHERE id = ?1', msg))[0]!; await w.DB.batch([...drop(w.DB, 'said', msg, chat, { accounts: [account] }, w.clock.at), w.DB.prepare('DELETE FROM wraps WHERE msg = ?1 AND account = ?2').bind(msg, account), w.DB.prepare('DELETE FROM marks WHERE msg = ?1 AND NOT EXISTS (SELECT 1 FROM wraps WHERE msg = ?1)').bind(msg), w.DB.prepare('DELETE FROM said WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM wraps WHERE msg = ?1)').bind(msg)]); };
test('what someone’s deleted here for themselves isn’t given back, by the older Chat or by a device of theirs, and the other person keeps it', async () => {
  const w = await moving(), m = one('tom', NOW - 3 * HOUR), last = one('maya', NOW + HOUR - 1), walk = one('ada', NOW - 2 * HOUR, { to: ['maya', 'tom'], text: 'To the walkers' }); w.put(w.k.mt, [...w.said(w.k.mt), m, last]); w.put(w.k.walk, [...w.said(w.k.walk), walk]); w.s.put(`marks/${w.k.mt}`, [...w.marks(w.k.mt), { id: crypto.randomUUID(), msg: m.id, from: 'maya', at: NOW - HOUR, mark: 'heart' }]); await switched(w); await w.everyone();
  const has = async (who: string, x: Msg) => (await saidFor(w.DB, who, 's.id = ?2', [`msg_${x.id}`])).length, out = async (who: string) => (await all<{ id: string }>(w.DB, "SELECT id FROM feed WHERE account = ?1 AND kind = 'out' ORDER BY id", who)).map((r) => r.id); assert.deepEqual([await has(MAYA, m), await has(TOM, m), await has(MAYA, walk), await has(MAYA, last), await has(TOM, last)], [1, 1, 1, 1, 1]);
  await hidden(w, MAYA, `msg_${m.id}`); await hidden(w, MAYA, `msg_${walk.id}`); for (const x of [MAYA, TOM]) await hidden(w, x, `msg_${last.id}`); const was = await out(MAYA); assert.equal(was.length, 3);
  // Something about each of them changes there, and everything's read again.
  w.put(w.k.mt, w.said(w.k.mt).map((x) => x.id === m.id ? { ...x, read: { maya: w.clock.at } } : x)); w.s.put(`marks/${w.k.mt}`, [...w.marks(w.k.mt), { id: crypto.randomUUID(), msg: m.id, from: 'tom', at: w.clock.at, mark: 'heart' }]); for (const wait of [10 * MIN, DAY]) { w.clock.at += wait; for (const x of ['tom', 'maya', 'ada'] as const) await w.run(x); }
  assert.deepEqual([await has(MAYA, m), await has(TOM, m), await has(MAYA, walk), await has(TOM, walk), await has(MAYA, last), await has(TOM, last)], [0, 1, 0, 1, 0, 0]); assert.deepEqual(await out(MAYA), was); assert.equal((await out(TOM)).length, 1); await rightMarks(w.DB); const r = await w.moved('maya'); assert.equal(r.state, 'checked', JSON.stringify(r)); assert.ok(r.apart.some((x) => x.why === 'faded' && x.n >= 3));
  // Her tablet still has them, from the older app.
  const g = w.actors, bodyOf = async (id2: string) => (await all<{ body: string; was: string }>(w.DB, 'SELECT body, was FROM said WHERE id = ?1', id2))[0]!, b = await bodyOf(`msg_${m.id}`), old = JSON.parse(b.was); assert.deepEqual(await at(w.clock.at, () => w.api.ok({ ...g.maya, via: 'session' }, 'chat.held', { body: { said: [{ was: { id: m.id, from: old.from, to: old.to, type: 'msg', sentAt: m.sent }, body: b.body }, { was: { id: last.id, from: old.to, to: old.from, type: 'msg', sentAt: last.sent }, body: 'as it was sealed' }], marks: [{ was: { id: crypto.randomUUID(), from: old.from, to: old.to, type: 'react', sentAt: m.sent }, body: 'a mark', msg: m.id }] } })), { kept: 0, had: 3, turned: [] }); assert.equal(await has(MAYA, m), 0); assert.deepEqual(await out(MAYA), was);
});
/** Nobody's told of a mark on something they haven't got. */
const rightMarks = async (db: D1Database) => assert.deepEqual(await all(db, "SELECT f.account, f.id FROM feed f WHERE f.kind = 'mark' AND substr(f.account, 1, 4) = 'acc_' AND NOT EXISTS (SELECT 1 FROM wraps w WHERE w.account = f.account AND w.msg = substr(f.id, 1, instr(f.id, ' ') - 1))"), []);

/* ---- moving everyone ---- */
test('switching refuses while someone’s missing, when it isn’t for everyone, and from anyone but the owner', async () => {
  const w = await moving(), no = async (o: object = {}, who: Who = 'maya') => { const r = await home(w, 'here', o, who); assert.ok(!r.ok); return `${r.error.code} ${r.error.message}`; };
  assert.match(await no({}, 'tom'), /^not_allowed/); assert.match(await no({ may: 'owner' }), /^cannot Only your own/); assert.match(await no(), /^cannot Your messages aren’t all here yet/); await w.run('maya');
  await w.DB.prepare('UPDATE moved SET state = \'copying\'').run(); assert.match(await no(), /Your messages aren’t all here yet\.$/); await w.run('maya'); const said = await no(); assert.match(said, /Ada, .*Four.* and Twelve haven’t opened the new InFlite yet. What’s sent to them would wait 30 days, and no longer\./); assert.deepEqual((await w.moved('maya')).everyone!.ready, 1); assert.equal((await w.moved('tom')).everyone, undefined); await w.run('tom'); await w.run('ada'); await opened(w, 'tom', 'ada'); assert.doesNotMatch(await no(), /Ada|Tom/);
  assert.equal((await all(w.DB, "SELECT v FROM facts WHERE k = 'home'"))[0]!.v, 'gen1'); const seq = (await all<{ seq: number }>(w.DB, 'SELECT seq FROM people WHERE account = ?1', ADA))[0]!.seq, r = await home(w, 'here', { anyway: true }); assert.ok(r.ok); assert.deepEqual(r.body, { home: 'here', accounts: [ADA, MAYA, TOM] }); assert.equal((await all<{ kind: string }>(w.DB, 'SELECT kind FROM feed WHERE account = ?1 AND seq = ?2', ADA, seq + 1))[0]!.kind, 'me');
  assert.deepEqual((await home(w, 'here')).ok && (await home(w, 'here') as { body: unknown }).body, { home: 'here', accounts: [] }, 'asked twice, it’s done once');
});
test('a copy that was counted days ago isn’t good enough, and someone who’s part of the way is said apart', async () => {
  const w = await moving(); for (const [k, l] of w.s.list<Group[]>('groups')) w.s.put(k, []); w.s.put('links', [{ a: 'maya', b: 'tom', is: 'ok' }]); await w.run('maya'); await w.run('tom'); await opened(w, 'maya', 'tom'); await w.DB.prepare('UPDATE moved SET "at" = ?1 WHERE account = ?2').bind(NOW - 2 * DAY, TOM).run();
  const r = await home(w, 'here'); assert.ok(!r.ok); assert.equal(r.error.message, 'Tom’s messages aren’t all here yet.'); w.clock.at += 10 * MIN; await w.run('tom'); assert.ok((await home(w, 'here')).ok);
});
test('said in the old Chat after the switch, it’s told once here, and what was said before tells nobody', async () => {
  const w = await moving(); await switched(w); const owed = () => all<{ account: string; owed: number | null; held: number }>(w.DB, 'SELECT account, owed, held FROM members WHERE owed IS NOT NULL OR held > 0 ORDER BY account'); assert.deepEqual(await owed(), []);
  await w.g.order({ area: 'chat', do: 'late' }); await w.run('maya'); const got = await owed(), hers = got.filter((x) => x.account === MAYA); assert.deepEqual(hers.map((x) => x.held).sort(), [1, 1, 3]); assert.ok(hers.every((x) => x.owed === w.clock.at)); assert.ok(got.every((x) => !x.account.startsWith('old_')));
  await w.DB.prepare('UPDATE members SET owed = NULL, held = 0').run(); w.clock.at += 10 * MIN; await w.run('maya'); await w.run('tom'); w.clock.at += DAY; await w.run('maya'); assert.deepEqual((await owed()).filter((x) => x.account === MAYA), []);
  const mt = (await chatsFor(w.DB, MAYA)).find((c) => c.people.length === 2 && c.kind === 'pair' && c.people.some((p) => p.account === TOM))!, last = await all<{ was: string; at: number }>(w.DB, 'SELECT was, "at" FROM said WHERE chat = ?1 AND note IS NULL ORDER BY "at" DESC LIMIT 3', mt.id); assert.ok(last.every((x) => x.at >= NOW + HOUR)); assert.ok(mt.mine.unread >= 3);
  // Read there before it's brought, it isn't news.
  w.put(w.k.ma, [...w.said(w.k.ma), one('ada', w.clock.at + 1, { read: { maya: w.clock.at + 2 } })]); await w.DB.prepare('UPDATE members SET owed = NULL, held = 0').run(); w.clock.at += 10 * MIN; await w.run('maya'); assert.deepEqual((await owed()).filter((x) => x.account === MAYA), []);
});
test('said to a group in the old Chat after the switch, everyone it’s for is told, once each, whoever’s run found it', async () => {
  const w = await moving(); await switched(w); await w.everyone(); const c = (await all<{ id: string }>(w.DB, 'SELECT id FROM chats WHERE was = ?1', w.k.walk.slice(2)))[0]!.id, row = async (who: string) => Object.values((await all(w.DB, 'SELECT owed, held FROM members WHERE chat = ?1 AND account = ?2', c, who))[0]!), unread = async (who: string) => (await chatsFor(w.DB, who, [c]))[0]!.mine.unread, to = ['maya', 'tom', 'ada']; await w.DB.prepare('UPDATE members SET "read" = (SELECT last FROM chats WHERE id = chat)').run();
  const [m, n] = [one('four', w.clock.at + 1, { to }), one('four', w.clock.at + 2, { to, read: { ada: w.clock.at + 3 } })]; w.put(w.k.walk, [...w.said(w.k.walk), m, n]); w.clock.at += 10 * MIN; await w.run('maya'); assert.deepEqual(await row(MAYA), [w.clock.at, 2]);
  // (Tom's gone on reading here meanwhile, past where it was put. It's still new to him, and so is what comes after it)
  await say(w.DB, c, MAYA, [TOM, ADA], w.clock.at + 5); await w.DB.prepare('UPDATE members SET "read" = ?3 WHERE chat = ?1 AND account = ?2').bind(c, TOM, w.clock.at + 5).run(); w.clock.at += MIN; const when = w.clock.at; for (const wait of [0, DAY]) { w.clock.at += wait; await w.everyone(); assert.deepEqual([await row(TOM), await row(ADA), await row(MAYA)], [[when, 2], [when, 1], [when - MIN, 2]]); }
  assert.equal(await unread(TOM), 3); assert.equal(await unread(ADA), 3, 'one that’s been read after one that hasn’t is still said by one place'); assert.equal((await all(w.DB, "SELECT 1 FROM members WHERE substr(account, 1, 4) = 'old_' AND (owed IS NOT NULL OR held > 0)")).length, 0);
});
test('read in the old Chat after it came, it’s been read here, as far as something that hasn’t been', async () => {
  const w = await moving(); await switched(w); const c = (await all<{ id: string }>(w.DB, 'SELECT id FROM chats WHERE pair = ?1', [MAYA, TOM].sort().join(' ')))[0]!.id, unread = async () => (await chatsFor(w.DB, MAYA, [c]))[0]!.mine.unread, news = [1, 2, 3].map((n) => one('tom', w.clock.at + n)); await w.run('maya'); await w.DB.prepare('UPDATE members SET "read" = (SELECT last FROM chats WHERE id = ?1) WHERE chat = ?1 AND account = ?2').bind(c, MAYA).run(); assert.equal(await unread(), 0);
  const reads = async (...n: number[]) => { w.put(w.k.mt, w.said(w.k.mt).map((m) => n.some((x) => news[x]!.id === m.id) ? { ...m, read: { maya: w.clock.at } } : m)); w.clock.at += 10 * MIN; await w.run('maya'); return unread(); };
  w.put(w.k.mt, [...w.said(w.k.mt), ...news]); assert.equal(await reads(), 3); assert.equal(await reads(0), 2); assert.equal(await reads(0, 2), 2, 'the one between hasn’t been'); await say(w.DB, c, TOM, [MAYA], w.clock.at + 1); assert.equal(await reads(0, 1, 2), 1, 'what was said here hasn’t either');
  const told = await feed(w.DB); w.clock.at += DAY; await w.run('maya'); assert.deepEqual(await feed(w.DB), told, 'and it’s only said once');
});
test('it goes on for thirty-five days after the switch, and then, with everyone they talk with here, it stops asking', async () => {
  const w = await moving(); w.s.put('groups', []); w.s.put('links', [{ a: 'maya', b: 'tom', is: 'ok' }]); await opened(w, 'maya', 'tom'); await switched(w); assert.equal((await w.once('maya')).next, w.clock.at + 10 * MIN); w.clock.at = NOW + KEEPS_ON + MIN; const n = w.g.noted(); await w.g.order({ area: 'chat', do: 'stop', after: 0 }); assert.equal((await w.once('maya')).next, null); assert.deepEqual(w.g.noted(), n);
});
test('a block here is made there, and tried again until it is', async () => {
  const w = await moving(); await switched(w); const five = await id(w, 'ten'), links = () => w.s.get<Link[]>('links')!.filter((l) => l.is === 'blocked').map((l) => `${l.a} ${l.b}`); await w.g.order({ area: 'chat', do: 'stop', after: 0 });
  await w.DB.batch([w.DB.prepare('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, ?3)').bind(MAYA, five, w.clock.at), w.DB.prepare("INSERT INTO to_gen1 (\"by\", who, what, \"at\") VALUES (?1, ?2, 'block', ?3)").bind(MAYA, five, w.clock.at)]); await w.once('maya'); assert.equal((await all(w.DB, 'SELECT 1 FROM to_gen1')).length, 1); assert.deepEqual(links(), ['maya nine']);
  await w.g.order({ area: 'chat', do: 'back' }); w.clock.at += 10 * MIN; await w.run('maya'); assert.deepEqual(links(), ['maya nine', 'maya ten']); assert.equal((await all(w.DB, 'SELECT 1 FROM to_gen1')).length, 0); assert.equal((await all(w.DB, 'SELECT 1 FROM blocks WHERE who = ?1', five)).length, 1);
  // Lifted here, it's lifted there. Ended here, they aren't friends there, and it isn't taken up again here.
  const four = await id(w, 'four'), c = (await all<{ id: string }>(w.DB, 'SELECT id FROM chats WHERE pair = ?1', [MAYA, four].sort().join(' ')))[0]!.id; await w.DB.batch([w.DB.prepare('DELETE FROM blocks WHERE who = ?1').bind(five), ...[['unblock', five], ['end', four]].map(([what, who]) => w.DB.prepare('INSERT INTO to_gen1 ("by", who, what, "at") VALUES (?1, ?2, ?3, ?4)').bind(MAYA, who, what, w.clock.at)), w.DB.prepare('UPDATE chats SET ended = ?2 WHERE id = ?1').bind(c, w.clock.at)]);
  w.clock.at += 10 * MIN; await w.run('maya'); assert.deepEqual(links(), ['maya nine']); assert.ok(!w.s.get<Link[]>('links')!.some((l) => l.a === 'maya' && l.b === 'four')); w.clock.at += DAY; await w.run('maya'); assert.ok((await all(w.DB, 'SELECT ended FROM chats WHERE id = ?1', c))[0]!.ended); assert.equal((await all(w.DB, 'SELECT 1 FROM blocks WHERE who = ?1', five)).length, 0);
});
test('1.0 going quiet halfway changes nothing: what’s here stays, and it’s all still there', async () => {
  const w = await moving(), kept = w.s.list(''); await w.g.order({ area: 'chat', do: 'stop', after: 4 }); for (let i = 0; i < 4; i++) { const r = await w.once('maya'); assert.equal(r.state, 'copying'); w.clock.at = r.next!; } const n = (await all(w.DB, 'SELECT 1 FROM said')).length; assert.ok(n > 10); assert.deepEqual(w.s.list(''), kept);
  const r = await home(w, 'here'); assert.ok(!r.ok && r.error.code === 'cannot'); await w.g.order({ area: 'chat', do: 'back' }); assert.equal((await w.run('maya')).state, 'checked'); assert.ok((await all(w.DB, 'SELECT 1 FROM said')).length > n);
});
test('back, and forward again: held notices go, what was said since comes, and what was to go meanwhile is asked about', async () => {
  const w = await moving(); await switched(w); await w.g.order({ area: 'chat', do: 'late' }); await w.run('maya'); const c = (await all<{ id: string }>(w.DB, "SELECT id FROM chats WHERE kind = 'pair' LIMIT 1"))[0]!.id; const later = (x: string, due: number) => w.DB.prepare(`INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, hash) VALUES (?1, ?2, ?3, ?4, 'K', 'b', '{}', '[]', 'h')`).bind(x, c, MAYA, due); await w.DB.batch([later('msg_soon', w.clock.at + HOUR), later('msg_after', w.clock.at + 9 * DAY)]);
  const no = await home(w, 'gen1', {}, 'tom'); assert.ok(!no.ok); const r = await home(w, 'gen1'); assert.ok(r.ok); assert.deepEqual((r.body as { accounts: string[] }).accounts, [ADA, MAYA, TOM]); assert.equal((await all(w.DB, 'SELECT 1 FROM members WHERE owed IS NOT NULL OR held > 0')).length, 0); const n = (await all(w.DB, 'SELECT 1 FROM said')).length;
  w.clock.at += DAY; const m = one('tom', w.clock.at - HOUR); w.put(w.k.mt, [...w.said(w.k.mt), m]); await w.run('maya'); assert.equal((await all(w.DB, 'SELECT 1 FROM said')).length, n + 1); assert.equal((await all(w.DB, 'SELECT 1 FROM members WHERE owed IS NOT NULL')).length, 0, 'the older Chat tells of it');
  const first = (await all(w.DB, "SELECT v FROM facts WHERE k = 'first'"))[0]!.v; assert.ok((await home(w, 'here', { anyway: true })).ok); assert.deepEqual(await all(w.DB, 'SELECT id, stuck FROM later ORDER BY id'), [{ id: 'msg_after', stuck: null }, { id: 'msg_soon', stuck: 'missed' }]); assert.equal((await all(w.DB, "SELECT v FROM facts WHERE k = 'first'"))[0]!.v, first); assert.equal((await all(w.DB, "SELECT 1 FROM facts WHERE k = 'told' AND v = 'here'")).length, 1);
});

/* ---- whose it is ---- */
test('someone who was here already has what they keep counted with what comes to them, and isn’t sure of anything until it’s all been looked at', async () => {
  const w = await moving(); await w.run('maya'); await w.DB.prepare("INSERT INTO people (account, name, made) VALUES (?1, 'Tom', 1)").bind(TOM).run(); const c = 'cht_new'; await w.DB.batch([w.DB.prepare("INSERT INTO chats (id, kind, pair, made) VALUES (?1, 'pair', ?2, 1)").bind(c, [ADA, TOM].sort().join(' ')), ...[ADA, TOM].map((a) => w.DB.prepare('INSERT INTO members (chat, account, joined) VALUES (?1, ?2, 1)').bind(c, a))]); await say(w.DB, c, TOM, [ADA], w.clock.at);
  // Before their older account was known here, there was nothing to bring.
  assert.equal((await bring(w.env, testActor({ account: TOM }), () => w.clock.at)).state, 'checked'); w.clock.at += MIN; await arrive(w.DB, w.actors.tom.gen1!.id, TOM, w.clock.at); await rightRoom(w.DB);
  const r = await w.once('tom', 0); assert.equal(r.state, 'copying', 'one chat in, there’s more to come'); assert.equal((await w.run('tom')).state, 'checked'); await rightRoom(w.DB);
});
test('someone who comes later finds everything under their own name, in every table', async () => {
  const w = await moving(); await w.run('maya'); const old = await id(w, 'tom'), gen1 = old.slice(4), others = await all<{ name: string; sql: string }>(w.DB, "SELECT name, sql FROM sqlite_master WHERE type = 'table'");
  // One of everything there can be of someone who's never been here, so that no table's looked through empty.
  const q = (sql: string, ...v: unknown[]) => w.DB.prepare(sql).bind(...v), m = (await all<{ id: string; chat: string }>(w.DB, 'SELECT id, chat FROM said WHERE "by" = ?1 LIMIT 1', old))[0]!;
  await w.DB.batch([q('INSERT INTO opened VALUES (\'cfl_x\', ?1, 1)', old), q("INSERT INTO reports (id, \"by\", who, why, said, \"at\") VALUES ('rpt_1', ?1, ?2, 'spam', ?3, 1)", MAYA, old, JSON.stringify([{ by: old, t: 'said' }])), q('INSERT INTO to_gen1 VALUES (?1, ?2, \'block\', 1)', MAYA, old), q('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)', MAYA, old), q('INSERT INTO asks VALUES (\'ask_x\', ?1, ?2, 1, NULL)', MAYA, old), q("INSERT INTO later (id, chat, \"by\", due, \"key\", body, wraps, files, named, hash) VALUES ('msg_l', ?1, ?2, 9, 'K', 'b', ?3, '[]', ?4, 'h')", m.chat, MAYA, JSON.stringify({ [old]: 'w' }), JSON.stringify([old])),
    q('UPDATE said SET named = ?2, answered = ?3 WHERE id = ?1', m.id, JSON.stringify([old]), old), q('UPDATE chats SET runs = ?1, fade_by = ?1 WHERE kind = \'group\'', old), q('INSERT INTO counts VALUES (?1, \'words\', \'2026-12-22\', 1)', old)]);
  const told = await arrive(w.DB, gen1, TOM, w.clock.at); assert.ok(told!.includes(MAYA)); let looked = 0;
  for (const t of others) for (const r of await all(w.DB, `SELECT * FROM ${t.name}`)) for (const [k, v] of Object.entries(r)) if (typeof v === 'string') { looked++; assert.ok(!v.includes(old), `${t.name}.${k} still has the old one`); } assert.ok(looked > 500);
  assert.equal(await arrive(w.DB, gen1, TOM, w.clock.at), null, 'again, there’s nobody waiting'); assert.equal((await all(w.DB, 'SELECT pair FROM chats WHERE pair LIKE ?1', `%${TOM}%`))[0]!.pair, [MAYA, TOM].sort().join(' ')); await w.DB.prepare('DELETE FROM blocks WHERE who = ?1').bind(TOM).run(); await w.DB.prepare('DELETE FROM to_gen1').run(); await w.DB.prepare("DELETE FROM asks WHERE id = 'ask_x'").run(); await w.run('tom'); assert.equal((await w.moved('tom')).state, 'checked', JSON.stringify(await w.moved('tom')));
});
test('what a device brings is seen only by who brought it, until the other side brings the same', async () => {
  const w = await moving(); await switched(w); const ids = { maya: w.actors.maya.gen1!.id, tom: w.actors.tom.gen1!.id }, sam = crypto.randomUUID(), held = (who: Who, said: object[], marks: object[] = []) => at(w.clock.at, () => w.api.ok({ ...w.actors[who], via: 'session' }, 'chat.held', { body: { said, marks } }));
  const was = (o: object = {}) => ({ id: crypto.randomUUID(), from: ids.tom, to: ids.maya, type: 'msg', sentAt: NOW - 20 * DAY, ...o }), a = { was: was(), body: 'sealed long ago' }, sees = async (who: Who, x: { was: { id: string } }) => (await saidFor(w.DB, acc(who), 's.id = ?2', [`msg_${x.was.id}`])).length;
  assert.deepEqual(await held('maya', [a]), { kept: 1, had: 0, turned: [] }); assert.deepEqual([await sees('maya', a), await sees('tom', a)], [1, 0]); assert.deepEqual(await held('maya', [a]), { kept: 0, had: 1, turned: [] });
  assert.deepEqual((await held('tom', [{ ...a, body: 'other words' }])).turned, [{ id: a.was.id, why: 'other' }]); assert.equal(await sees('tom', a), 0); assert.equal((await held('tom', [a])).kept, 1); assert.equal(await sees('tom', a), 1);
  const bad = [{ was: was({ from: sam }), body: 'x' }, { was: was({ sentAt: w.clock.at + HOUR }), body: 'x' }, { was: was(), body: 'x'.repeat(80_000) }, { was: was({ to: undefined, group: crypto.randomUUID() }), body: 'x', box: 'k' }, { was: was({ id: 'one' }), body: 'x' }, { was: was({ from: ids.maya, to: ids.maya }), body: 'x' }]; assert.deepEqual((await held('maya', bad)).turned.map((x) => x.why), ['between', 'future', 'big', 'between', 'between', 'between']);
  // A mark: on something they can see, and never over one that's there.
  const mark = (msg: string, from = ids.tom, to = ids.maya) => ({ was: was({ type: 'react', from, to }), body: 'a mark', msg }), k = mark(a.was.id); assert.equal((await held('maya', [], [k])).kept, 1); assert.deepEqual(Object.keys(JSON.parse((await all<{ wraps: string }>(w.DB, 'SELECT wraps FROM marks WHERE id = ?1', `mrk_${k.was.id}`))[0]!.wraps)), [MAYA]); assert.equal((await held('maya', [], [mark(a.was.id)])).had, 1); assert.equal((await held('tom', [], [k])).kept, 1); assert.deepEqual((await held('maya', [], [mark(crypto.randomUUID())])).turned.map((x) => x.why), ['between']);
  // In a group, with their own key to it.
  const walk = w.s.get<Group[]>('groups')![0]!, gm = { was: was({ to: undefined, group: walk.id }), body: 'to the walkers', box: 'my key' }; assert.equal((await held('maya', [gm])).kept, 1); assert.equal((await all(w.DB, 'SELECT box FROM wraps WHERE msg = ?1', `msg_${gm.was.id}`))[0]!.box, 'my key'); await rightRoomOf(w.DB, MAYA);
});
/** (nobody's room is filled by what someone else says they wrote, so only who brought it is looked at) */
const rightRoomOf = async (db: D1Database, me: string) => { const [r] = await all<{ words: number }>(db, 'SELECT words FROM room WHERE account = ?1', me), [n] = await all<{ n: number }>(db, 'SELECT (SELECT coalesce(sum(size), 0) FROM said WHERE "by" = ?1) + (SELECT coalesce(sum(length(k.body) + (SELECT coalesce(sum(length(value)), 0) FROM json_each(k.wraps))), 0) FROM marks k WHERE k."by" = ?1) AS n', me); assert.equal(r!.words, n!.n); };
test('what a device brought that the older Chat still has is the older Chat’s, whatever the device said', async () => {
  const w = await moving(); await w.run('maya'); const m = one('tom', w.clock.at - 2 * HOUR, { text: 'The real one' }), wrong = { was: { id: m.id, from: w.actors.tom.gen1!.id, to: w.actors.maya.gen1!.id, type: 'msg', sentAt: m.sent }, body: 'not what was said' }; assert.equal((await at(w.clock.at, () => w.api.ok({ ...w.actors.maya, via: 'session' }, 'chat.held', { body: { said: [wrong] } }))).kept, 1);
  w.put(w.k.mt, [...w.said(w.k.mt), m]); w.clock.at += MIN; assert.equal((await w.run('maya')).state, 'checked', JSON.stringify(await w.moved('maya'))); const r = (await all<{ body: string; was: string; hash: string }>(w.DB, 'SELECT body, was, hash FROM said WHERE id = ?1', `msg_${m.id}`))[0]!; assert.notEqual(r.body, wrong.body); assert.equal(r.hash, await hashText(r.body)); assert.ok(!r.was.includes('held')); assert.equal((await all(w.DB, 'SELECT 1 FROM wraps WHERE msg = ?1', `msg_${m.id}`)).length, 2); await rightRoom(w.DB); assert.ok(iso(m.sent));
});
test('what a device brings has been read, unless something before it hasn’t, and it’s never counted twice', async () => {
  const w = await moving(); w.put(w.k.ma, []); w.s.put(`marks/${w.k.ma}`, []); const gid = (who: Who) => w.actors[who].gen1!.id, c = async () => (await all<{ id: string }>(w.DB, 'SELECT id FROM chats WHERE pair = ?1', [MAYA, await id(w, 'ada')].sort().join(' ')))[0]!.id, unread = async () => (await chatsFor(w.DB, MAYA, [await c()]))[0]!.mine.unread; await w.run('maya'); assert.equal(await unread(), 0);
  const hold = (from: Who, back: number, o: { id?: string; body?: string } = {}) => at(w.clock.at, () => w.api.ok({ ...w.actors.maya, via: 'session' }, 'chat.held', { body: { said: [{ was: { id: o.id ?? crypto.randomUUID(), from: gid(from), to: gid(from === 'maya' ? 'ada' : 'maya'), type: 'msg', sentAt: NOW - back }, body: o.body ?? 'sealed long ago' }], marks: [] } }));
  assert.equal((await hold('ada', 25 * DAY)).kept, 1); assert.equal(await unread(), 0); w.clock.at += DAY; await w.run('maya'); assert.equal(await unread(), 0); assert.equal((await w.moved('maya')).state, 'checked'); await switched(w); await w.everyone(); assert.equal(await unread(), 0);
  // Something new since isn't taken for read by it.
  await say(w.DB, await c(), ADA, [MAYA], w.clock.at); await hold('ada', 24 * DAY); assert.equal(await unread(), 1);
  // One of her own, which the older Chat has in other words: it's those, and only those take room.
  const m = one('maya', w.clock.at - MIN, { text: 'The real one' }); await hold('maya', 23 * DAY); await hold('maya', NOW - m.sent, { id: m.id, body: 'not what was said, and a good deal longer than that was'.repeat(9) }); w.put(w.k.ma, [m]); w.clock.at += MIN; await w.run('maya'); assert.equal((await all(w.DB, "SELECT 1 FROM said WHERE id = ?1 AND body NOT LIKE 'not what%'", `msg_${m.id}`)).length, 1); await rightRoomOf(w.DB, MAYA);
});
