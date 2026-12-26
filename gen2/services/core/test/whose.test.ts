// Whose a thing is, wherever it's moved and whoever leaves: everything in a space belongs to someone who's in it, and
// nobody is given, in any answer, what they can't open.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Item, Reply } from '@inflite/contract';
import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { ada, add, envWith, maya, shared, tom } from './scene.ts';

async function stage() {
  const cleared: string[] = [], env = envWith({ FILES: { delete: async (k: string | string[]) => { cleared.push(...[k].flat()); } } as unknown as R2Bucket }), core = tester('core', handlers, env), db = env.DB;
  await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit'], [maya, 'edit']]); await shared(env, 'spc_club', 'Club', [[tom, 'owner'], [ada, 'edit']]);
  const move = (who: Actor, i: { id: string; version: number }, space: string) => core.call(who, 'items.change', { params: { id: i.id }, body: { version: i.version, space } });
  const make = async (who: Actor, title: string, space = 'spc_home', more: object = {}) => (await core.ok(who, 'items.make', { body: { type: 'task', title, space, data: {}, ...more } })).item;
  const gone = (who: Actor, id = 'spc_home', by = who) => core.ok(by, 'spaces.leave', { params: { id, account: who.account } });
  const sync = (who: Actor, items: object[], lost: string[] = []) => core.ok(live(who), 'item.apply', { body: { connector: 'google', items, gone: lost } });
  return { env, core, db, cleared, move, make, gone, sync };
}
const live = (a: Actor) => background(a, 'connector'), inside = (a: Actor): Actor => ({ ...a, via: 'system' });
const found = (o = {}) => ({ type: 'event', ref: 'e1', title: 'Dentist', starts: '2026-12-23T09:00:00Z', ends: '2026-12-23T09:30:00Z', data: {}, updated: 'v1', ...o });
const LOST = 'SELECT i.id, i.space, i.owner FROM items i WHERE i.deleted IS NULL AND i.space <> i.owner AND NOT EXISTS (SELECT 1 FROM members m WHERE m.space = i.space AND m.account = i.owner)';
const lost = async (db: D1Database) => (await db.prepare(LOST).all()).results;
const code = (r: Reply) => r.ok ? 'ok' : r.error.code;

test('something stays with whoever added it: another member can’t take it where they aren’t', async () => {
  const { core, db, move, make } = await stage(), hers = await make(ada, 'Hers'), r = await move(tom, hers, 'me'); assert.equal(code(r), 'cannot');
  assert.equal(!r.ok && r.error.message, 'Only Ada can take this out of Home. Make a copy instead.'); assert.equal((await core.ok(ada, 'items.get', { params: { id: hers.id } })).item.version, 1);
  const m = await make(maya, 'Maya’s'); assert.equal(code(await move(tom, m, 'spc_club')), 'cannot', 'nor to a space she isn’t in');
  assert.equal(code(await move(tom, await make(tom, 'His'), 'me')), 'ok'); assert.equal(code(await move(tom, hers, 'spc_club')), 'ok', 'Ada is in the club too'); assert.deepEqual(await lost(db), []);
});
test('what’s in the space goes on being its maker’s in every way: their week, their calendar, their account', async () => {
  const { core, db, env, cleared, move, make, sync } = await stage();
  const ride = await make(ada, 'Ride', 'spc_home', { type: 'activity', starts: '2026-12-22T09:00:00Z', ends: '2026-12-22T10:00:00Z', data: { sport: 'ride', planned: false } }); assert.equal(code(await move(tom, ride, 'me')), 'cannot');
  await sync(ada, [found()]); const [i] = (await core.ok(ada, 'items.list', { query: { type: 'event' } })).items, s = await move(ada, i!, 'spc_home'); assert.ok(s.ok); assert.equal(code(await move(tom, (s.body as { item: Item }).item, 'me')), 'cannot');
  const scan = await add(env, ada, { type: 'document', title: 'Scan', space: 'spc_home', data: { kind: 'file', file: 'files/scan', mime: 'text/plain', size: 3 } }, { file: true }); assert.equal(code(await move(tom, scan, 'me')), 'cannot');
  assert.ok(JSON.stringify(await core.ok(ada, 'fitness.week', { query: { from: '2026-12-21' } })).includes('Ride')); await move(ada, scan, 'me'); await core.ok(inside(ada), 'core.remove'); assert.deepEqual(cleared, ['files/scan']); assert.deepEqual(await lost(db), []);
});
test('taken out of a space, it’s told there by the name it had, and a space’s name is told to nobody outside it', async () => {
  const { core, make, move } = await stage(), told = async (who: Actor) => JSON.stringify((await core.ok(who, 'journal.list')).entries), change = (id: string, body: object) => core.ok(ada, 'items.change', { params: { id }, body });
  const party = await make(ada, 'Party'); await change(party.id, { version: 1, title: 'Surprise for Maya', space: 'me' }); assert.match(await told(maya), /Moved “Party” from Home to your own/); assert.doesNotMatch(await told(maya), /Surprise/);
  const own = await make(ada, 'Quiet word', 'me'), { journal } = await change(own.id, { version: 1, title: 'Tea', space: 'spc_home' }); await core.ok(ada, 'journal.undo', { params: { id: journal } }); assert.match(await told(maya), /Moved “Tea” from Home to your own/); assert.doesNotMatch(await told(maya), /Quiet word/);
  const plan = async (steps: object[]) => { const { plan: p } = await core.ok(ada, 'plans.make', { body: { title: 'Tidy up', steps }, key: 'k-1' }); return core.ok(ada, 'plans.approve', { params: { id: p.id } }); }, cake = await make(ada, 'Cake');
  await plan([{ id: 'a', do: 'change', say: 'x', target: cake.id, patch: { version: 1, title: 'Marzipan', space: 'me' } }]); assert.match(await told(maya), /Moved “Cake” from Home/); assert.doesNotMatch(await told(maya), /Marzipan/); assert.equal((await core.ok(ada, 'items.get', { params: { id: cake.id } })).item.title, 'Marzipan');
  const bins = await make(ada, 'Bins'); assert.equal(code(await move(ada, bins, 'spc_club')), 'ok'); assert.match(await told(tom), /Moved “Bins” from another space to Club/);
});
test('once someone’s account goes, the reasons for what they did go with their name', async () => {
  const { core, db } = await stage(), { plan } = await core.ok(tom, 'plans.make', { body: { title: 'Ring the clinic', steps: [{ id: 'a', do: 'create', say: 'Add the clinic, about my knee', item: { type: 'task', title: 'Clinic', space: 'spc_home', data: {} } }] }, key: 'k-1' }); await core.ok(tom, 'plans.approve', { params: { id: plan.id } });
  const told = async () => JSON.stringify((await db.prepare("SELECT who, why, say FROM journal WHERE did <> 'said'").all()).results); assert.match(await told(), /knee/); await core.ok(inside(tom), 'core.remove'); assert.deepEqual(JSON.parse(await told()), [{ who: 'Someone who has left', why: null, say: 'Changed something' }]);
});
test('undo and putting back leave whose it is alone', async () => {
  const { core, db, make, gone } = await stage(), x = await make(tom, 'Boiler'), y = await make(tom, 'Bins');
  const e = await core.ok(ada, 'items.change', { params: { id: x.id }, body: { version: 1, title: 'Boiler!' } }), d = await core.ok(ada, 'items.remove', { params: { id: y.id }, query: { version: 1 } }); await gone(tom, 'spc_home', ada);
  assert.equal((await core.ok(ada, 'journal.undo', { params: { id: e.journal } })).item!.title, 'Boiler'); await core.ok(ada, 'journal.undo', { params: { id: d.journal } }); assert.deepEqual(await lost(db), []);
  assert.deepEqual((await core.ok(inside(tom), 'core.export') as { items: unknown[] }).items, []); await core.ok(inside(tom), 'core.remove'); for (const i of [x, y]) assert.equal((await core.ok(ada, 'items.get', { params: { id: i.id } })).item.owner, ada.account);
});
test('undoing a move doesn’t put something back where its maker no longer is', async () => {
  const { core, db, make, move, gone } = await stage(), a = await make(ada, 'Ada’s'), m = await move(ada, a, 'spc_club'); assert.ok(m.ok); await gone(ada);
  const u = await core.call(tom, 'journal.undo', { params: { id: (m.body as { journal: string }).journal } }); assert.equal(!u.ok && u.error.message, 'Ada added this, and isn’t in Home any more, so it can’t go back there.'); assert.deepEqual(await lost(db), []);
});
test('what a leaver’s own calendar had taken away comes back only to them, and everyone still hears it went', async () => {
  const { core, db, move, sync, gone } = await stage(); await sync(tom, [found()]); const [i] = (await core.ok(tom, 'items.list', { query: {} })).items; assert.ok((await move(tom, i!, 'spc_home')).ok);
  const since = (await core.ok(maya, 'sync.pull', { query: {} })).spaces.map((s) => `${s.space}:${s.seq}`).join(); await sync(tom, [], ['e1']); await gone(tom, 'spc_home', ada);
  assert.deepEqual((await core.ok(maya, 'sync.pull', { query: { since } })).spaces.find((s) => s.space === 'spc_home')?.gone, [i!.id]);
  await sync(tom, [found({ updated: 'v2', title: 'Later' })]); assert.deepEqual(await lost(db), []); assert.equal((await core.ok(tom, 'items.get', { params: { id: i!.id } })).item.title, 'Later'); assert.equal(code(await core.call(ada, 'items.get', { params: { id: i!.id } })), 'not_found');
});
test('nor can those who stayed put it back in their name', async () => {
  const { core, db, move, sync, gone } = await stage(); await sync(tom, [found()]); const [i] = (await core.ok(tom, 'items.list', { query: {} })).items, s = await move(tom, i!, 'spc_home'); assert.ok(s.ok);
  const d = await core.ok(ada, 'items.remove', { params: { id: i!.id }, query: { version: (s.body as { item: Item }).item.version } }); await gone(tom, 'spc_home', ada); assert.equal(code(await core.call(ada, 'journal.undo', { params: { id: d.journal } })), 'cannot'); assert.deepEqual(await lost(db), []);
});
test('sealing a note leaves its words with nobody, whoever wrote them', async () => {
  const { core, db, make } = await stage(), n = await make(ada, 'Note', 'spc_home', { type: 'document', data: { kind: 'note', body: '<p>x</p>' } }), change = async (who: Actor, version: number, body: object, key: string) => (await core.ok(who, 'items.change', { params: { id: n.id }, body: { version, ...body }, key: key.repeat(20) })).item;
  const e = await change(tom, 1, { data: { body: '<p>the code is 4417</p>' } }, 'k'); await core.ok(tom, 'plans.make', { body: { title: 'P', steps: [{ id: 'a', do: 'change', say: 'the code is 4417', target: n.id, patch: { version: 2, title: 'N' } }] } });
  const m = await change(ada, e.version, { space: 'me' }, 'm'); await change(ada, m.version, { data: { sealed: 'Y2lwaGVydGV4dA', body: null } }, 's');
  for (const t of ['items', 'journal', 'plans', 'once', 'found', 'cache', 'outbox']) assert.equal(JSON.stringify((await db.prepare(`SELECT * FROM ${t}`).all()).results).includes('code is 4417'), false, t);
});
test('someone who leaves while another’s change is being made isn’t left as its owner', async () => {
  const { core, db, env, make, gone } = await stage(), x = await make(tom, 'Boiler'), real = env.DB.batch.bind(env.DB); let once = true;
  // (Tom goes between the moment the item is read and the moment it's written)
  env.DB.batch = async (all: D1PreparedStatement[]) => { if (once) { once = false; await gone(tom, 'spc_home', ada); } return real(all) as never; };
  await core.call(ada, 'items.change', { params: { id: x.id }, body: { version: 1, title: 'Boiler!' } }); assert.deepEqual(await lost(db), []);
});

/** The same every time for a number: a small generator, so that a failure can be run again. */
const random = (n: number) => <T>(all: readonly T[]): T => { n = (n * 1103515245 + 12345) & 0x7fffffff; return all[(n >> 8) % all.length]!; };
test('whatever is moved, shared, left, removed, undone and read in, everything has an owner who’s there and nobody’s export, sync or week holds what they can’t see', async () => {
  const people = [ada, tom, maya];
  for (let run = 0; run < 30; run++) {
    const pick = random(run + 7), { core, db, sync } = await stage(), ids = new Set<string>(), journal: string[] = [], log: string[] = [];
    for (let i = 0; i < 40; i++) {
      const who = pick(people), id = ids.size ? pick([...ids]) : '', what = pick(['make', 'make', 'move', 'move', 'move', 'edit', 'remove', 'undo', 'undo', 'sync', 'gone', 'leave', 'put out', 'add'] as const), space = pick(['me', 'spc_home', 'spc_club']), row = id ? await db.prepare('SELECT version FROM items WHERE id = ?1').bind(id).first<{ version: number }>() : null, at = row ? { id, version: row.version } : null;
      const r = await (what === 'make' ? core.call(who, 'items.make', { body: { type: 'activity', title: `t${i}`, space, starts: '2026-12-22T09:00:00Z', data: { sport: 'ride', planned: pick([true, false]) } } })
        : what === 'move' && at ? core.call(who, 'items.change', { params: { id }, body: { version: at.version, space } }) : what === 'edit' && at ? core.call(who, 'items.change', { params: { id }, body: { version: at.version, title: `e${i}` } }) : what === 'remove' && at ? core.call(who, 'items.remove', { params: { id }, query: { version: at.version } })
        : what === 'undo' && journal.length ? core.call(who, 'journal.undo', { params: { id: pick(journal) } }) : what === 'sync' ? sync(who, [found({ ref: who.account, updated: `v${i}`, title: `g${i}` })]).then(() => null) : what === 'gone' ? sync(who, [], [who.account]).then(() => null)
        : i > 15 && space !== 'me' && what === 'leave' ? core.call(who, 'spaces.leave', { params: { id: space, account: who.account } }) : i > 15 && space !== 'me' && what === 'put out' ? core.call(who, 'spaces.leave', { params: { id: space, account: pick(people).account } }) : space !== 'me' && what === 'add' ? core.call(who, 'spaces.member', { params: { id: space, account: pick(people).account }, body: { role: pick(['edit', 'view'] as const) } }) : null);
      if (r?.ok) { log.push(`${who.name} ${what} ${space}`); const b = r.body as { journal?: string; item?: Item }; if (b.journal) journal.push(b.journal); if (b.item) ids.add(b.item.id); }
      for (const x of (await db.prepare("SELECT id FROM items WHERE source = 'google'").all<{ id: string }>()).results) ids.add(x.id);
      assert.deepEqual(await lost(db), [], `run ${run}: ${log.slice(-4).join(', ')}`);
    }
    for (const who of people) {
      const { results } = await db.prepare('SELECT id FROM items WHERE deleted IS NULL AND (space = ?1 OR space IN (SELECT space FROM members WHERE account = ?1))').bind(who.account).all<{ id: string }>(), sees = new Set(results.map((r) => r.id));
      const got = { export: (await core.ok(inside(who), 'core.export') as { items: Item[] }).items, sync: (await core.ok(who, 'sync.pull', { query: {} })).spaces.flatMap((s) => s.items), week: (await core.ok(who, 'fitness.week', { query: { from: '2026-12-21' } })).days.flatMap((d) => [...d.planned, ...d.done]) };
      for (const [k, all] of Object.entries(got)) for (const i of all) assert.ok(sees.has(i.id), `run ${run}: ${who.name}’s ${k} has ${i.title}`); assert.equal(new Set(got.sync.map((i) => i.id)).size, sees.size, 'and all of what they can');
    }
  }
});
