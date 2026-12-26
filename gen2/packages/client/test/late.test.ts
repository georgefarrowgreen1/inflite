// An answer that comes once they've signed out, or once somebody else has signed in here, is put nowhere: not on the disk, not on the screen, and nothing's said of it.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Item } from '@inflite/contract';
import { memoryDb, tables, type Db } from '../src/db.ts'; import type { TabNote } from '../src/store.ts'; import { browser, core, person, rest, until } from './core.ts';
const post = { type: 'task' as const, title: 'Post the parcel', data: {} }, tom = () => person('acc_tom', 'Tom');
const gate = () => { let free = () => {}; const held = new Promise<void>((r) => { free = r; }); return { held, free }; };
/** Everything on the disk that has words in it. (What she did and hadn't been told had gone is hers, and waits for her) */
const words = async (db: Db, but = '') => JSON.stringify([await db.all('items'), await db.all('answers'), await db.all('meta'), (await db.all<{ by?: string }>('queue')).filter(([, o]) => !but || o.by !== but)]);
/** Ada's tab, with one thing in it. What's asked from here on is done there, and its answer waits for `free`. */
async function ada(o: { quiet?: boolean } = {}) {
  const server = core(), db = memoryDb(), b = browser(server, db); let g: ReturnType<typeof gate> | null = null, on = 0; const slow = (async (name: string, a: object) => { const r = await server.call(name as never, a as never); if (g && name !== 'me.get') { on++; await g.held; } return r; }) as unknown as typeof server.call, t = b.tab({ call: slow });
  await t.signedIn(person()); const { id } = await t.items.make(post).saved; await t.pull(); await rest(); b.quiet = !!o.quiet; const now = g = gate();
  /** Tom signs in here, the way `how` says, and then Ada's answer comes. (What's there for him is nothing: he has a core of his own) */
  const next = async (how: 'signedOut' | 'ended' | 'tab', from = t, free = now.free) => { await until(() => on); if (how !== 'tab') await from[how](); const his = core(); his.who = tom(); const u = b.tab({ call: his.call }); await u.signedIn(tom()); u.item(id); await rest(); free(); await rest(40); return u; };
  return { server, db, b, t, id, next, free: now.free, on: () => on };
}
const WAYS = ['signedOut', 'ended', 'tab'] as const;
for (const quiet of [false, true]) for (const how of WAYS) if (!quiet || how === 'tab') {
  const says = `${how === 'signedOut' ? 'signed out' : how === 'ended' ? 'a sign-in ended' : 'someone else in another tab'}${quiet ? ' that hasn’t been heard' : ''}`, none = async (w: Awaited<ReturnType<typeof ada>>, u: ReturnType<ReturnType<typeof browser>['tab']>) => {
    assert.doesNotMatch(await words(w.db, how === 'signedOut' ? '' : 'acc_ada'), /parcel|Ada|acc_ada/); assert.deepEqual([(await u.items.all()).length, u.item(w.id).item.value ?? null, u.waiting.value, u.problems.value.length], [0, null, 0, 0]); assert.deepEqual([...u.said, ...w.t.said], []);
  };
  test(`a change on its way: ${says}`, async () => { const w = await ada({ quiet }); w.t.items.change(w.id, { title: 'Ada’s parcel' }).saved.catch(() => {}); const u = await w.next(how); if (quiet) await w.db.write((await w.db.all<{ by?: string }>('queue')).flatMap(([key, o]) => o.by === 'acc_ada' ? [{ in: 'queue' as const, key }] : [])); await none(w, u); });
  test(`what’s changed there on its way: ${says}`, async () => { const w = await ada({ quiet }); w.server.there(w.id, { title: 'Ada’s parcel' }); void w.t.pull(); await none(w, await w.next(how)); });
  test(`an answer on its way: ${says}`, async () => { const w = await ada({ quiet }); const off = w.t.route('items.list').use(); await none(w, await w.next(how)); off(); });
  test(`something looked for on its way: ${says}`, async () => { const w = await ada({ quiet }); await w.db.write([{ in: 'items', key: w.id }]); w.t.item(w.id).look(); await none(w, await w.next(how)); });
  test(`an undo from the history on its way: ${says}`, async () => { const w = await ada({ quiet }), { journal } = await (async () => { w.free(); return w.t.items.change(w.id, { title: 'Ada’s parcel' }).saved; })(); await rest(); const g = gate(), t = w.b.tab({ call: (async (n: string, a: object) => { const r = await w.server.call(n as never, a as never); if (n === 'journal.undo') await g.held; return r; }) as never }); await t.start(); void t.items.undoEntry(journal!).catch(() => {}); await rest(); await none(w, await w.next(how, t, g.free)); });
}
test('an undo still being worked out as they sign out is never the next person’s', async () => {
  const w = await ada(), { get } = w.db, g = gate(); w.free(); const c = w.t.items.change(w.id, { title: 'Ada’s parcel' }); await c.saved; await rest(); let on = false; w.db.get = async (t, k) => { const v = await get(t, k); if (t === 'items' && k === w.id && !on) { on = true; await g.held; } return v as never; };
  const u = c.undo(); u.catch(() => {}); await until(() => on); await w.t.signedOut(); w.server.items.clear(); await w.t.signedIn(tom()); g.free(); await assert.rejects(u); await rest(); assert.equal(w.t.waiting.value, 0); assert.equal(w.t.item(w.id).item.value ?? null, null); assert.doesNotMatch(await words(w.db), /parcel/);
});
test('another tab’s late word of what someone did isn’t shown to whoever’s here now, and their own still is', async () => {
  let hear = (_: TabNote) => {}; const server = core(), t = browser(server).tab({ tabs: { post: () => {}, hear: (f) => { hear = f; } } }), item = { ...post, id: 'tsk_00000000000000000001', title: 'Ada’s parcel', space: 'me', links: [], sealed: false, version: 2 } as unknown as Item; await t.signedIn(tom()); const off = t.route('items.list').use(), list = t.route('items.list'); await until(() => list.data.value);
  const done = (by: string): TabNote => ({ t: 'done', n: '1', merged: 1, by, done: { id: item.id, item } }); hear(done('acc_ada')); await rest(); assert.equal(t.item(item.id).item.value ?? null, null); assert.deepEqual(list.data.value!.items, []); hear(done('acc_tom')); assert.equal(t.item(item.id).item.value?.title, 'Ada’s parcel'); off();
});
test('a tab that never heard somebody else sign in shows nothing of the last person’s once it finds out', async () => {
  const w = await ada({ quiet: true }); w.free(); assert.equal(w.t.item(w.id).item.value?.title, 'Post the parcel'); const u = w.b.tab(); await u.signedIn(tom()); w.server.items.clear(); w.server.who = tom(); const seen = w.t.item(w.id).item; await w.t.check(); assert.equal(w.t.me.value?.account, 'acc_tom'); assert.equal(seen.value ?? null, null); assert.equal(w.t.item(w.id).item.value ?? null, null);
});

test('what’s kept under their name is handed over at once, as the page may be going, and doesn’t stay once this browser is somebody else’s', async () => {
  const { db, b, t } = await ada(), asked: string[] = [], { write, get } = db; db.write = (...a) => { asked.push('write'); return write(...a); }; db.get = ((...a: Parameters<typeof get>) => { asked.push('get'); return get(...a); }) as typeof get;
  const kept = t.kept.set('draft:one', 'Post the parcel'); assert.deepEqual(asked, ['write']); await kept; assert.equal(await t.kept.get('draft:one'), 'Post the parcel');
  b.quiet = true; await b.tab({ call: core().call }).signedIn(tom()); await t.kept.set('draft:one', 'Post the parcel').catch(() => {}); assert.deepEqual((await db.all('keys')).filter(([k]) => k.startsWith('acc_ada')), []);
});

/* ---- a sign-in that ends, storage that's cleared, and what was under way as it was ---- */
test('words half written in one tab in the moment another finds the sign-in has ended are there when they’re back', async () => {
  const server = core(), db = memoryDb(), b = browser(server, db), t = b.tab(), u = b.tab(); await t.signedIn(person()); await u.start(); const { all } = db; let n = 0;
  // (kept just after what's here has been looked at)
  db.all = async (x) => { const had = await all(x); if (x === 'keys' && !n++) await u.kept.set('draft:note', 'An hour of writing'); return had as never; };
  server.who = null; await t.check(); await rest(); db.all = all; assert.ok(n); server.who = person(); await t.signedIn(person()); assert.equal(await t.kept.get('draft:note'), 'An hour of writing');
});
test('a page of changes on its way to one tab as another finds the sign-in has ended leaves nothing out once they’re back', async () => {
  const server = core(), b = browser(server), t = b.tab(), g = gate(); let on = false; await t.signedIn(person()); for (const title of ['One', 'Two', 'Three']) await t.items.make({ ...post, title }).saved; await t.pull(); await rest();
  const u = b.tab({ call: (async (name: string, a: object) => { const r = await server.call(name as never, a as never); if (name === 'sync.pull') { on = true; await g.held; } return r; }) as unknown as typeof server.call }); await u.start(); server.there([...server.items.keys()][0]!, { data: { notes: 'New' } }); void u.pull(); await until(() => on);
  server.who = null; b.quiet = true; await t.check(); g.free(); await rest(); b.quiet = false; server.who = person(); await t.signedIn(person()); await t.pull(); await t.pull(); await rest(50); assert.equal((await t.items.all()).length, 3);
});
test('a browser that clears its storage under an open tab: what’s written there next is kept, and goes', async () => {
  const server = core(), db = memoryDb(), t = browser(server, db).tab(); await t.signedIn(person()); await t.items.make(post).saved; await rest(); await db.write([], tables);
  await t.kept.set('draft:note', 'An hour of writing'); await t.items.make({ ...post, title: 'Written after' }).kept; await until(() => [...server.items.values()].some((i) => i.title === 'Written after')); await until(() => !t.waiting.value);
  await t.catchUp(); await rest(60); assert.equal(await t.kept.get('draft:note'), 'An hour of writing'); assert.equal((await t.items.all()).length, 2); assert.equal(await db.get('meta', 'account'), 'acc_ada'); assert.deepEqual(t.said, []);
});
test('words kept there by themselves say whose the browser is again, and are there when it’s opened next', async () => {
  const server = core(), db = memoryDb(), b = browser(server, db), t = b.tab(); await t.signedIn(person()); await rest(); await db.write([], tables);
  await t.kept.set('draft:note', 'An hour of writing'); assert.ok(await t.same()); const u = b.tab(); await u.start(); await u.check(); assert.equal(await u.kept.get('draft:note'), 'An hour of writing');
});
test('and with no connection it waits, and goes once there is one', async () => {
  const server = core(), db = memoryDb(), t = browser(server, db).tab(); await t.signedIn(person()); await rest(); server.net = 'down'; await db.write([], tables); await t.items.make({ ...post, title: 'Written after' }).kept; await rest(); assert.equal(t.waiting.value, 1);
  server.net = 'up'; await t.catchUp(); await until(() => !t.waiting.value); assert.deepEqual([...server.items.values()].map((i) => i.title), ['Written after']);
});
test('signing out isn’t taken for that: what another tab was putting away as it went isn’t there after', async () => {
  const server = core(), db = memoryDb(), b = browser(server, db), t = b.tab(), u = b.tab(); await t.signedIn(person()); const { id } = await t.items.make(post).saved; await u.start(); b.quiet = true; const { write } = db; let at: Promise<unknown> | null = null;
  // (as soon as it's emptied)
  db.write = async (...x) => { await write(...x); if (x[1]?.includes('items')) at ??= (async () => { await write([{ in: 'items', key: id, put: { title: 'Ada’s' } }], [], 'acc_ada'); await u.kept.set('draft:note', 'Ada’s'); assert.deepEqual([await db.all('items'), await db.all('keys')], [[], []]); await u.signedIn(person()); assert.equal(u.me.value, null); })(); };
  const out = t.signedOut(); await until(() => at !== null); await at; await out; assert.equal(await words(db), '[[],[],[["account",""]],[]]');
});
test('and a tab that hears nothing of it goes out as soon as it asks, with nothing of theirs left for whoever’s next', async () => {
  const server = core(), db = memoryDb(), b = browser(server, db), t = b.tab(), u = b.tab(); await t.signedIn(person()); await t.items.make(post).saved; await u.start(); b.quiet = true; await t.signedOut(); server.who = null; u.items.make({ ...post, title: 'Ada’s' }).saved.catch(() => {}); await until(() => !u.me.value); await rest(); assert.deepEqual(await db.all('items'), []);
  server.items.clear(); server.who = tom(); const v = b.tab(); await v.signedIn(tom()); await rest(40); assert.ok(!(await words(db)).includes('Ada')); assert.deepEqual(await v.items.all(), []);
});
for (const net of ['up', 'down'] as const) test(`a tab that missed the sign-out writes nothing of theirs back, and finds out as soon as it tries${net === 'up' ? '' : ', with no connection too'}`, async () => {
  for (const how of ['words', 'a change', 'an answer']) {
    const server = core(), db = memoryDb(), b = browser(server, db), t = b.tab(), u = b.tab(); await t.signedIn(person()); const { id } = await t.items.make(post).saved; await u.start(); await rest(); b.quiet = true; await t.signedOut(); server.who = null; server.net = net; assert.ok(u.me.value);
    // (well after it's all been emptied, for the second time too)
    if (how === 'words') await u.kept.set('draft:note', 'Ada’s'); else if (how === 'a change') u.items.change(id, { title: 'Ada’s' }).saved.catch(() => {}); else await db.write([{ in: 'items', key: id, put: { title: 'Ada’s' } }], [], 'acc_ada');
    if (how !== 'an answer') await until(() => !u.me.value); await rest(); assert.deepEqual([await words(db), await db.all('keys'), u.outs()], ['[[],[],[["account",""]],[]]', [], how === 'an answer' ? 0 : 1], how);
  }
});
test('someone who signs in here in the moment it’s emptied for the second time stays signed in', async () => {
  const server = core(), db = memoryDb(), b = browser(server, db), t = b.tab(), g = gate(); await t.signedIn(person()); const { get } = db; let on = false;
  const out = t.signedOut(); await until(async () => await get('meta', 'account') === ''); db.write = ((write) => async (...x: Parameters<Db['write']>) => { if (!on && x[1]?.includes('items')) { on = true; await g.held; } return write(...x); })(db.write);
  await until(() => on); await db.write([{ in: 'meta', key: 'account', put: 'acc_tom' }]); g.free(); await out; assert.equal(await db.get('meta', 'account'), 'acc_tom');
});
for (const other of [false, true]) test(`what InFlite says of someone, being put away as they sign out${other ? ' in another tab' : ''}, doesn’t sign them in again`, async () => {
  const server = core(), base = memoryDb(), g = gate(); let slow = false, on = false; const db: Db = { ...base, get: async <T,>(x: 'meta', k: string) => { const had = await base.get<T>(x, k); if (slow && k === 'account') { slow = false; on = true; await g.held; } return had; } } as Db, b = browser(server, db), t = b.tab(), u = other ? b.tab() : t;
  await t.signedIn(person()); await t.items.make(post).saved; await rest(); if (other) await u.start(); slow = true; const p = t.signedIn({ ...person(), name: 'Ada B' }); await until(() => on); const out = u.signedOut(); server.who = null; server.net = 'down'; await rest(); g.free(); await p; await out; await rest();
  assert.equal(t.me.value, null); assert.equal(await base.get('meta', 'me'), undefined); assert.ok(!await base.get('meta', 'account'));
});
test('a change that’s been written down is kept and sent, though this browser can’t be read just after', async () => {
  const server = core(), base = memoryDb(); let armed = false, lost = false; const db: Db = { ...base, write: async (w, ...x) => { await base.write(w, ...x); if (armed && w[0]?.in === 'queue') { armed = false; lost = true; } }, get: async <T,>(x: 'meta', k: string) => { if (lost) { lost = false; throw new DOMException('lost', 'UnknownError'); } return base.get<T>(x, k); } } as Db, t = browser(server, db).tab();
  await t.signedIn(person()); await rest(); armed = true; const c = t.items.make({ type: 'task', title: 'Milk', data: {} }); assert.equal((await c.saved).item?.title, 'Milk'); await rest(); assert.deepEqual([lost, server.items.size, t.waiting.value], [false, 1, 0]); await c.undo(); await rest(); assert.equal(t.waiting.value, 0);
});
