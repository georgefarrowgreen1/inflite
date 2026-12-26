// Who's met and who's parted, as Chat tells it: late, twice and in any order. And that a new friend is one person here, not two.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, NewItem } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { ada, add, alter, envWith, gen1, maya, shared, tom } from './scene.ts';

const person = (title: string, data: Record<string, unknown> = {}): NewItem => ({ type: 'person', title, data }) as NewItem, old = { id: 'g', cookie: 'c', bearer: 'b' };
/** The front door tells it as each account in turn, with no name but InFlite's own. */
const inside = (account: string): Actor => ({ ...background(ada, 'system'), account, name: 'InFlite', zone: 'UTC' });
function stage(o: Parameters<typeof envWith>[0] = {}) {
  const env = envWith(o), core = tester('core', handlers, env), db = env.DB; let clock = 1000;
  const met = (a: Actor, b: Actor, at = ++clock, name = b.name) => core.ok(inside(a.account), 'people.met', { body: { account: a.account, other: b.account, name, at } }), parted = (a: Actor, b: Actor, blocked = false, at = ++clock) => core.ok(inside(a.account), 'people.parted', { body: { account: a.account, other: b.account, blocked, at } });
  return { env, core, db, met, parted, both: async (a: Actor, b: Actor) => { const at = ++clock; await met(a, b, at); await met(b, a, at); }, tie: async (a: Actor, b: Actor) => { const t = await db.prepare('SELECT friends, blocked, at FROM ties WHERE account = ?1 AND other = ?2').bind(a.account, b.account).first<{ friends: number; blocked: number; at: number }>(); return t && [t.friends, t.blocked, t.at]; },
    list: async (who: Actor = ada) => (await core.ok(who, 'people.list')).people, rows: (who: Actor = ada) => db.prepare("SELECT count(*) AS n FROM items WHERE type = 'person' AND deleted IS NULL AND space = ?1").bind(who.account).first<number>('n') };
}

/* ---- one person ---- */
test('a new friend nobody here knew has a page, once, for each of the two', async () => {
  const s = await stage(); await s.both(ada, tom); assert.deepEqual((await s.list()).map((p) => [p.name, p.account, p.kind]), [['Tom', tom.account, 'person']]); assert.deepEqual((await s.list(tom)).map((p) => [p.name, p.account]), [['Ada', ada.account]]); assert.deepEqual(await s.list(maya), []);
  const [p] = await s.list(), g = await s.core.ok(ada, 'people.get', { params: { id: p!.id } }); assert.equal(g.person.space, 'me'); assert.ok(!g.person.readonly, 'theirs to name and add to'); assert.equal((await s.core.ok(ada, 'journal.list')).entries[0]!.say, 'You and Tom are friends in Chat');
});
test('a friend who’s in the address book already is that person, and nothing there is lost', async () => {
  const s = stage(), t = await add(s.env, ada, person('Tom Reyes', { emails: ['tom@reyes.example'], notes: 'Rides on Sundays' })), before = await s.rows(); await s.met(ada, { ...tom, name: 'Tom Reyes' }); const all = await s.list(); assert.deepEqual(all.map((p) => [p.id, p.name, p.account, p.detail]), [[t.id, 'Tom Reyes', tom.account, 'tom@reyes.example']]); assert.equal(await s.rows(), before);
  // (as a change like any other, so it can be taken back)
  const e = (await s.core.ok(ada, 'journal.list')).entries[0]!; await s.core.ok(ada, 'journal.undo', { params: { id: e.id } }); assert.equal((await s.list())[0]!.account, undefined);
});
test('one kept in another service, one that can’t be changed, and one only in a shared space are each still one person', async () => {
  const s = stage(), t = { ...tom, name: 'Tom Reyes' }, m = { ...maya, name: 'Maya Okafor' }, zed = { ...tom, account: 'acc_zed', name: 'Zed Hill' }; await shared(s.env, 'spc_club', 'Club', [[ada, 'owner'], [maya, 'edit']]);
  await add(s.env, ada, person('Tom Reyes', { phones: ['07700 900123'] }), { source: 'google', ref: 'g1' }); const fixed = await add(s.env, ada, person('Maya Okafor', { phones: ['07700 900456'] }), { source: 'icloud', ref: 'i1' }); await s.db.prepare('UPDATE items SET readonly = 1 WHERE id = ?1').bind(fixed.id).run(); await add(s.env, maya, { ...person('Zed Hill', { emails: ['zed@hill.example'] }), space: 'spc_club' });
  await s.db.prepare("DELETE FROM outbox").run(); for (const who of [t, m, zed]) await s.met(ada, who); assert.deepEqual((await s.list()).map((p) => [p.name, p.account]).sort(), [['Maya Okafor', m.account], ['Tom Reyes', t.account], ['Zed Hill', zed.account]]);
  assert.equal(await s.db.prepare('SELECT count(*) AS n FROM outbox').first('n'), 0, 'who someone is here is never sent to an address book'); assert.equal(await s.db.prepare("SELECT count(*) AS n FROM items WHERE space = 'spc_club' AND data LIKE '%acc_%'").first('n'), 0, 'nor written where others would read it');
});
test('someone in a space with you, or said to be them already, stays one, and is still there once you share nothing', async () => {
  const s = stage(); await shared(s.env, 'spc_club', 'Club', [[ada, 'owner'], [tom, 'edit']]); await s.met(ada, tom); assert.deepEqual((await s.list()).map((p) => [p.name, p.account, p.goesBy]), [['Tom', tom.account, 'Tom']]);
  await s.db.prepare("DELETE FROM members WHERE account = 'acc_tom'").run(); assert.deepEqual((await s.list()).map((p) => [p.name, p.account]), [['Tom', tom.account]]);
  const friend = await add(s.env, ada, person('My running friend', { account: maya.account })); await s.met(ada, maya); assert.deepEqual((await s.list()).map((p) => [p.id === friend.id, p.name]).sort(), [[false, 'Tom'], [true, 'My running friend']]);
  const s2 = stage(); await shared(s2.env, 'spc_club', 'Club', [[ada, 'owner'], [tom, 'edit']]); const mum = await add(s2.env, ada, person('Mum’s friend', { same: [tom.account] })); await s2.met(ada, tom); await s2.db.prepare("DELETE FROM members WHERE account = 'acc_tom'").run(); assert.deepEqual((await s2.list()).map((p) => [p.id, p.account]), [[mum.id, tom.account]]);
});
test('two with one name, a business, and one who’s somebody else’s account already are left as they are', async () => {
  const s = stage(); for (const x of [person('Sam Hill'), person('Sam Hill'), person('Tom', { kind: 'business' }), person('Maya', { account: 'acc_other' })]) await add(s.env, ada, x); await s.met(ada, { ...tom, account: 'acc_sam', name: 'Sam Hill' }); await s.met(ada, tom); await s.met(ada, maya);
  const all = await s.list(); assert.deepEqual(all.map((p) => [p.name, p.account ?? '', p.kind]).sort(), [['Maya', 'acc_maya', 'person'], ['Maya', 'acc_other', 'person'], ['Sam Hill', '', 'person'], ['Sam Hill', '', 'person'], ['Sam Hill', 'acc_sam', 'person'], ['Tom', '', 'business'], ['Tom', 'acc_tom', 'person']]);
});
test('someone the first generation lists as a friend, with an account here too, is one, and their old address still leads to them', async () => {
  const friends = [{ id: 'f1', name: 'Tom Reyes', handle: 'tomr' }, { id: 'f2', name: 'Nan', handle: 'nan' }], s = stage({ GEN1: gen1({ '/api/pigeon/sync': { friends } }) }), who: Actor = { ...ada, gen1: old }, t = { ...tom, name: 'Tom Reyes' };
  assert.deepEqual((await s.list(who)).map((p) => [p.name, p.gen1]), [['Nan', 'f2'], ['Tom Reyes', 'f1']]); await s.met(ada, t); const now = await s.list(who); assert.deepEqual(now.map((p) => [p.name, p.account, p.gen1]), [['Nan', undefined, 'f2'], ['Tom Reyes', tom.account, 'f1']]);
  const at = async (id: string) => (await s.core.ok(who, 'people.get', { params: { id } })).person.id; assert.equal(await at('per_gen1-f1'), now[1]!.id); assert.equal(await at(now[1]!.id), now[1]!.id);
  // (called something else since: still one)
  await alter(s.env, ada, now[1]!.id, { version: 1, title: 'Tommo' }); assert.deepEqual((await s.list(who)).map((p) => [p.name, p.gen1]), [['Nan', 'f2'], ['Tommo', 'f1']]); assert.equal(await at('per_gen1-f1'), now[1]!.id);
});
test('with two of that name here, the first generation’s friend is the one who’s a friend in Chat', async () => {
  const s = stage({ GEN1: gen1({ '/api/pigeon/sync': { friends: [{ id: 'f1', name: 'Tom Reyes' }] } }) }), who: Actor = { ...ada, gen1: old }; await add(s.env, ada, person('Tom Reyes')); await add(s.env, ada, person('Tom Reyes')); await s.met(ada, { ...tom, name: 'Tom Reyes' }); assert.deepEqual((await s.list(who)).map((p) => [p.account, p.gen1]).sort(), [[tom.account, 'f1'], [undefined, undefined], [undefined, undefined]].sort());
});
test('someone you’ve removed isn’t brought back by hearing of it again, nor by letting them chat again', async () => {
  const s = stage(); await s.met(ada, tom, 50); const [p] = await s.list(); await s.core.ok(ada, 'items.remove', { params: { id: p!.id }, query: { version: 1 } }); assert.deepEqual(await s.list(), []); await s.met(ada, tom, 50); await s.parted(ada, tom, true, 60); await s.met(ada, tom, 70); assert.deepEqual(await s.list(), []);
  await s.parted(ada, tom, false, 80); await s.met(ada, tom, 90); assert.deepEqual((await s.list()).map((x) => x.name), ['Tom'], 'friends afresh is news');
  // (blocked in the first generation, before anyone was a friend here)
  await s.parted(ada, maya, true, 10); assert.equal((await s.list()).length, 1); await s.met(ada, maya, 20); assert.deepEqual((await s.list()).map((x) => x.name), ['Maya', 'Tom']);
});

/* ---- what's kept ---- */
test('late, twice and out of order: the newest stands', async () => {
  const s = stage(); await s.parted(ada, tom, true, 200); await s.met(ada, tom, 100); assert.deepEqual(await s.tie(ada, tom), [0, 1, 200]); assert.deepEqual(await s.list(), [], 'and someone blocked since is nobody new'); await s.met(ada, tom, 300); await s.met(ada, tom, 300); await s.parted(ada, tom, true, 200); assert.deepEqual(await s.tie(ada, tom), [1, 0, 300]); assert.equal(await s.rows(), 1);
  // (both within one millisecond: whichever is heard last, the block holds)
  await s.parted(ada, maya, true, 400); await s.met(ada, maya, 400); assert.deepEqual(await s.tie(ada, maya), [0, 1, 400]); await s.met(maya, ada, 400); await s.parted(maya, ada, true, 400); assert.deepEqual(await s.tie(maya, ada), [0, 1, 400]);
});
test('blocked in Chat is parted both ways, stays so, and says which of them did it only to that one', async () => {
  const s = stage(); await s.both(ada, tom); await s.parted(ada, tom, true); await s.parted(tom, ada); assert.deepEqual([(await s.tie(ada, tom))!.slice(0, 2), (await s.tie(tom, ada))!.slice(0, 2)], [[0, 1], [0, 0]]); await s.met(ada, tom, 1); await s.met(tom, ada, 1); assert.deepEqual([(await s.tie(ada, tom))![0], (await s.tie(tom, ada))![0]], [0, 0]);
  const of = async (who: Actor) => (await s.core.ok(background(who, 'system'), 'core.export') as { friends: unknown }).friends; assert.deepEqual(await of(ada), [{ other: tom.account, friends: 0, blocked: 1, at: 1002 }]); assert.deepEqual(await of(tom), [{ other: ada.account, friends: 0, blocked: 0, at: 1003 }]);
});
test('across a block nobody’s put in another space, whichever made it: they’re asked, and nothing says why. One they share stays as it is', async () => {
  const s = stage(); await shared(s.env, 'spc_club', 'Club', [[tom, 'owner'], [ada, 'edit']]); const id = (await s.core.ok(tom, 'spaces.make', { body: { name: 'Rides', kind: 'group' } })).space.id, put = async (space = id) => s.core.call(tom, 'spaces.member', { params: { id: space, account: ada.account }, body: { role: 'view' } }), no = async () => { const r = await put(); assert.ok(!r.ok); assert.deepEqual([r.error.code, r.error.message], ['cannot', 'Invite them first, so that they can say yes.']); };
  await s.parted(ada, tom, true); await no(); assert.ok((await put('spc_club')).ok); await s.parted(ada, tom); await s.parted(tom, ada, true); await no(); assert.deepEqual((await s.core.ok(ada, 'spaces.list')).spaces.map((x) => x.id), ['me', 'spc_club']); await s.parted(tom, ada); const r = await put(); assert.ok(r.ok); assert.deepEqual(r.tell!.map((t) => t.account), [ada.account]);
});
test('heard twice at once, there’s still one of them', async () => { const s = stage(); await Promise.allSettled([1, 2, 3].map(() => s.met(ada, tom, 5))); await s.met(ada, tom, 5); assert.equal(await s.rows(), 1); assert.deepEqual(await s.tie(ada, tom), [1, 0, 5]); });
test('both of them are told that whose photo they may see has changed, and who may ride with them, and only when something has', async () => {
  const s = stage(), touched = async (n: 'people.met' | 'people.parted', at: number) => { const r = await s.core.call(inside(ada.account), n, { body: { account: ada.account, other: tom.account, at, ...(n === 'people.met' ? { name: 'Tom' } : { blocked: true }) } as never }); assert.ok(r.ok); const [photos, astra] = ['photos', 'astra'].map((k) => (r.touched ?? []).filter((t) => t.kind === k).map((t) => t.space).sort()); assert.deepEqual(astra, photos); return photos!; };
  assert.deepEqual(await touched('people.met', 5), [ada.account, tom.account]); assert.deepEqual(await touched('people.met', 5), []); assert.deepEqual(await touched('people.parted', 6), [ada.account, tom.account]); assert.deepEqual(await touched('people.met', 5), []);
});
test('only InFlite itself says who’s met, and only of the one it’s asked as', async () => {
  const s = stage(), body = { account: ada.account, other: tom.account, name: 'Tom', at: 1 }; for (const who of [ada, maya]) { const r = await s.core.call(who, 'people.met', { body }); assert.ok(!r.ok && r.error.code === 'not_found'); } const r = await s.core.call(inside(maya.account), 'people.met', { body }); assert.ok(!r.ok); assert.equal(await s.tie(ada, tom), null); await s.met(ada, ada); assert.deepEqual(await s.list(), []);
});
test('someone who deletes their account is in nobody’s, and what they knew goes with them', async () => {
  const s = stage(); await s.both(ada, tom); await s.both(ada, maya); await s.core.ok(inside(ada.account), 'core.remove'); assert.equal(await s.db.prepare('SELECT count(*) AS n FROM ties').first('n'), 0); assert.equal((await s.list(tom)).length, 1, 'whom they knew keeps the page: it’s theirs');
});

/* ---- photos ---- */
test('which of these have a photo: asked by InFlite, whoever they are to each other', async () => {
  const s = stage(), row = (a: string, key: string | null, v: string) => s.db.prepare("INSERT INTO photos (account, key, v, size, sha, at, gen1, owed) VALUES (?1, ?2, ?3, 1, '', 1, NULL, 0)").bind(a, key, v).run(); await row('acc_tom', 'photos/x', 'x'); await row('acc_maya', null, 'gone'); await row('acc_zed', 'photos/z', 'z');
  const some = async (accounts: string[]) => (await s.core.ok(inside(ada.account), 'photo.some', { body: { accounts } })).photos; assert.deepEqual(await some(['acc_tom', 'acc_maya', 'acc_nobody', 'acc_tom']), [{ account: 'acc_tom', v: 'x' }]); assert.deepEqual(await some([]), []); assert.equal((await some(Array.from({ length: 498 }, (_, i) => `acc_n${i}`).concat('acc_tom', 'acc_zed'))).length, 2);
  const r = await s.core.call(ada, 'photo.some', { body: { accounts: ['acc_tom'] } }); assert.ok(!r.ok && r.error.code === 'not_found');
});
