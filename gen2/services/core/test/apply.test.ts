import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Found, Item, NewItem } from '@inflite/contract';
import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { ada as someone, envWith, maya, shared } from './scene.ts';

const ada: Actor = { ...someone, gen1: { id: 'g1', cookie: 'c' } }, live = background(ada, 'connector');
const stage = () => { const env = envWith(), core = tester('core', handlers, env);
  // (nothing here has moved, so nothing of it is late, and nothing is held unless that was asked for)
  const apply = async (items: unknown[], o: Record<string, unknown> = {}) => { const { held, late, ...did } = await core.ok(live, 'item.apply', { body: { connector: 'google', items, ...o } }); assert.deepEqual([held, late], [0, []]); return did; };
  const list = async (type?: string) => (await core.ok(ada, 'items.list', { query: { limit: 100, ...(type ? { type } : {}) } })).items;
  const take = async (connector: string) => (await core.ok(live, 'outbox.take', { body: { connector } })).changes, done = (id: string, o: Record<string, unknown>) => core.ok(live, 'outbox.done', { body: { id, ok: true, ...o } });
  const edit = async (i: Item, body: Record<string, unknown>) => (await core.ok(ada, 'items.change', { params: { id: i.id }, body: { version: i.version, ...body } })).item, drop = (i: Item) => core.ok(ada, 'items.remove', { params: { id: i.id }, query: { version: i.version } });
  const make = async (item: NewItem) => (await core.ok(ada, 'items.make', { body: item })).item;
  return { env, db: env.DB, core, apply, list, take, done, edit, drop, make }; };
const dentist = (o: Partial<Extract<Found, { type: 'event' }>> = {}): Found => ({ type: 'event', ref: 'e1', title: 'Dentist', starts: '2026-12-23T09:00:00Z', ends: '2026-12-23T09:30:00Z', data: { location: 'High Street', notes: '' }, from: 'Home calendar', updated: 'v1', ...o });
const code = async (p: Promise<unknown>) => { try { await p; } catch (e) { return String((e as Error).message).split(': ')[1]; } return 'ok'; };

test('reading the same thing twice writes nothing; a change at the source changes it here, and says so', async () => {
  const { db, apply, list, core } = stage(); assert.deepEqual(await apply([dentist()]), { added: 1, changed: 0, removed: 0 });
  const seq = () => db.prepare("SELECT seq FROM spaces_seq WHERE space = 'acc_ada'").first('seq'), before = await seq();
  assert.deepEqual(await apply([dentist()]), { added: 0, changed: 0, removed: 0 }); assert.deepEqual(await apply([dentist({ updated: 'v2' })]), { added: 0, changed: 0, removed: 0 }); assert.equal(await seq(), before);
  assert.deepEqual(await apply([dentist({ updated: 'v3', starts: '2026-12-23T10:00:00Z', ends: '2026-12-23T10:30:00Z' })]), { added: 0, changed: 1, removed: 0 });
  const [i] = await list(); assert.equal(i!.starts, '2026-12-23T10:00:00.000Z'); assert.equal(i!.source, 'google'); const h = (await core.ok(ada, 'journal.list')).entries[0]!; assert.deepEqual([h.by, h.who, h.say, h.undo], ['connector', 'Google', 'Moved “Dentist” to Wed 23 Dec, 10:00', 'can']);
});
test('what the source doesn’t hold is kept, and what it clears is cleared', async () => {
  const { apply, list, edit } = stage(); await apply([dentist()]); const [i] = await list(); await edit(i!, { data: { alerts: [30], leave: '2026-12-23T08:30:00Z' }, links: ['plc_somewhere'] });
  assert.equal((await apply([dentist({ updated: 'v2', title: 'Dentist, Dr Lee', data: { location: '' } })])).changed, 1); const [n] = await list(), d = n!.data as { alerts?: number[]; leave?: string; location?: string; notes?: string }; assert.deepEqual([n!.title, d.alerts, d.leave, d.location, d.notes, n!.links], ['Dentist, Dr Lee', [30], '2026-12-23T08:30:00Z', '', '', ['plc_somewhere']]);
  await apply([dentist({ updated: 'v3', data: {}, clear: ['alerts'] })]); assert.equal(((await list())[0]!.data as { alerts?: number[] }).alerts, undefined);
});
test('when to set off moves with an event its source moves, and goes when its source says it’s somewhere else', async () => {
  const { apply, list, edit } = stage(); await apply([dentist()]); await edit((await list())[0]!, { data: { leave: '2026-12-23T08:30:00Z' } }); const leave = async () => ((await list())[0]!.data as { leave?: string }).leave;
  await apply([dentist({ updated: 'v2', starts: '2026-12-23T12:00:00Z', ends: '2026-12-23T12:30:00Z' })]); assert.equal(await leave(), '2026-12-23T11:30:00.000Z');
  await apply([dentist({ updated: 'v3', starts: '2026-12-23T12:00:00Z', ends: '2026-12-23T12:30:00Z', data: { location: 'Station Road', notes: '' } })]); assert.equal(await leave(), undefined);
});
test('what someone has unlinked stays so when its source speaks before their change has got there', async () => {
  const { apply, list, edit } = stage(); await apply([dentist()]); const i = await edit((await list())[0]!, { links: ['plc_somewhere'] }); await edit(i, { links: [], title: 'Dentist, 9 sharp' });
  await apply([dentist({ updated: 'v2', data: { location: 'High Street', notes: 'Bring the form' } })]); const [n] = await list(); assert.deepEqual([n!.title, (n!.data as { notes?: string }).notes, n!.links], ['Dentist, 9 sharp', 'Bring the form', []]);
});
test('something removed here never comes back by itself; something its source removed may', async () => {
  const { apply, list, drop, take, done } = stage(); await apply([dentist(), dentist({ ref: 'e2', title: 'Lunch' })]); const all = await list(); await drop(all.find((i) => i.title === 'Dentist')!);
  assert.deepEqual(await apply([dentist({ updated: 'v9', title: 'Dentist again' })]), { added: 0, changed: 0, removed: 0 }); const [c] = await take('google'); assert.equal(c!.did, 'removed'); assert.equal(c!.item.ref, 'e1'); await done(c!.id, {}); assert.deepEqual(await take('google'), []);
  assert.deepEqual(await apply([dentist({ updated: 'v10' })]), { added: 0, changed: 0, removed: 0 }); assert.equal((await list()).length, 1);
  assert.deepEqual(await apply([], { gone: ['e2', 'never'] }), { added: 0, changed: 0, removed: 1 }); assert.equal((await list()).length, 0); assert.equal((await apply([dentist({ ref: 'e2', title: 'Lunch' })])).added, 1); assert.deepEqual((await list()).map((i) => i.title), ['Lunch']);
});
test('a person’s edit stands until it’s been pushed, and what only the source changed is still taken', async () => {
  const { apply, list, edit, take, done } = stage(); await apply([dentist()]); const [i] = await list(); await edit(i!, { title: 'Dentist (bring forms)' });
  await apply([dentist({ updated: 'v2', title: 'DENTIST', starts: '2026-12-23T11:00:00Z', ends: '2026-12-23T11:30:00Z' })]); const [n] = await list(); assert.deepEqual([n!.title, n!.starts], ['Dentist (bring forms)', '2026-12-23T11:00:00.000Z']);
  const [c] = await take('google'); assert.deepEqual([c!.did, c!.item.title, c!.item.starts, c!.before?.title], ['changed', 'Dentist (bring forms)', '2026-12-23T11:00:00.000Z', 'DENTIST']); await done(c!.id, { updated: 'v3' });
  assert.deepEqual(await apply([dentist({ updated: 'v3', title: 'Dentist (bring forms)', starts: '2026-12-23T11:00:00Z', ends: '2026-12-23T11:30:00Z' })]), { added: 0, changed: 0, removed: 0 }); assert.equal((await apply([dentist({ updated: 'v4', title: 'Dentist' })])).changed, 1); assert.equal((await list())[0]!.title, 'Dentist');
});
test('changed again while it was on its way: the second change follows, and nothing in between undoes it', async () => {
  const { apply, list, edit, take, done } = stage(); await apply([dentist()]); let i = await edit((await list())[0]!, { title: 'One' }); const [c] = await take('google'); assert.deepEqual(await take('google'), [], 'handed over once'); i = await edit(i, { title: 'Two' });
  await done(c!.id, { updated: 'p1' }); await apply([dentist({ updated: 'p1', title: 'One' })]); assert.equal((await list())[0]!.title, 'Two'); await apply([dentist({ updated: 'x2', title: 'One', data: { location: 'New Road' } })]); assert.deepEqual([(await list())[0]!.title, ((await list())[0]!.data as { location: string }).location], ['Two', 'New Road']);
  const [d] = await take('google'); assert.deepEqual([d!.did, d!.item.title, d!.before?.title], ['changed', 'Two', 'One']); await done(d!.id, {}); assert.deepEqual(await take('google'), []);
});
test('a change the source won’t take is put back, with its reason; one it may take later waits', async () => {
  const { apply, list, edit, take, done, core } = stage(); await apply([dentist()]); await edit((await list())[0]!, { title: 'Mine' }); const [c] = await take('google'); await done(c!.id, { ok: false, again: 60 }); assert.deepEqual(await take('google'), []); assert.equal((await list())[0]!.title, 'Mine');
  mock.timers.enable({ apis: ['Date'], now: Date.now() + 61e3 }); try { const [again] = await take('google'); assert.equal(again!.tries, 2); await done(again!.id, { ok: false, message: 'Only its organiser can change this.' }); } finally { mock.timers.reset(); }
  const [i] = await list(); assert.deepEqual([i!.title, i!.because?.title, i!.because?.text], ['Dentist', 'Put back', 'Only its organiser can change this.']); assert.deepEqual(await take('google'), []); assert.match((await core.ok(ada, 'journal.list')).entries[0]!.say, /^Put back “Dentist”, because Google/);
});
test('one that may have arrived already is asked about, not forgotten or added twice', async () => {
  const { make, edit, take, done, drop, apply, list } = stage(); const add = async (title: string) => { const i = await make({ type: 'person', title, data: {} }); const c = (await take('gen1-people')).find((x) => x.item.id === i.id)!; assert.equal(c.did, 'made'); await done(c.id, { ok: false, again: 5 }); return i; };
  // (no answer came, then it was changed, then it was read back from the source: one person, not two)
  const pat = await edit(await add('Pat'), { data: { note: 'Plumber' } }); await apply([{ type: 'person', ref: 'p1', title: 'Pat', data: {} }], { connector: 'gen1-people' }); assert.deepEqual((await list('person')).map((i) => [i.id, i.ref]), [[pat.id, 'p1']]);
  // (and one removed after that has to be removed there too)
  const sam = await add('Sam'); await drop(sam); const c = (await take('gen1-people')).find((x) => x.item.id === sam.id)!; assert.deepEqual([c.did, c.item.ref], ['removed', undefined]); await done(c.id, { ok: false, message: 'No.' }); assert.deepEqual((await list('person')).map((i) => i.title), ['Pat'], 'and it stays removed here, whatever the answer');
  // (one it was never sent is nobody else’s business)
  await drop(await make({ type: 'person', title: 'Kim', data: {} })); assert.deepEqual((await take('gen1-people')).map((x) => x.item.title).filter((t) => t === 'Kim'), []);
});
test('a link can name another connector’s record, and a ref with a colon in it is still a ref', async () => {
  const { apply, list } = stage(); await apply([dentist({ ref: 'main:e1' })], { connector: 'outlook' }); await apply([dentist({ ref: 'work:b', title: 'One' }), dentist({ ref: 'c', title: 'Two', links: ['work:b', 'outlook:main:e1', 'outlook:nowhere'] })]);
  const all = await list(), id = (t: string) => all.find((i) => i.title === t)!.id; assert.deepEqual(all.find((i) => i.title === 'Two')!.links, [id('One'), id('Dentist')]);
});
test('gone at the source, but changed here: it’s kept, as yours', async () => {
  const { apply, list, edit, take } = stage(); await apply([dentist()]); await edit((await list())[0]!, { data: { notes: 'Ask about the crown' } }); await apply([], { gone: ['e1'] }); const [i] = await list(); assert.deepEqual([i!.source, i!.ref, (i!.data as { notes: string }).notes], ['inflite', undefined, 'Ask about the crown']); assert.deepEqual(await take('google'), []);
});
test('everything a connector has, in parts: only once the last has come is what’s missing gone', async () => {
  const { apply, list, db } = stage(), some = (from: number, n: number) => Array.from({ length: n }, (_, i) => dentist({ ref: `r${from + i}`, title: `T${from + i}` })); await apply(some(0, 40));
  await apply(some(0, 15), { whole: true, batch: 'b1', last: false }); await apply(some(15, 15), { whole: true, batch: 'b1', last: false }); assert.equal((await list()).length, 40);
  assert.deepEqual(await apply(some(30, 5), { whole: true, batch: 'b1', last: true }), { added: 0, changed: 0, removed: 5 }); assert.equal((await list()).length, 35); assert.equal(await db.prepare('SELECT count(*) AS n FROM wholes').first('n'), 0);
  await apply(some(0, 1), { whole: true, batch: 'b2', last: false }); assert.equal((await apply(some(0, 35), { whole: true, batch: 'b3', last: true })).removed, 0, 'an unfinished reading counts for nothing'); assert.equal((await apply(some(0, 34), { whole: true })).removed, 1);
});
test('a first sync is one line of history; 500 at a time is one batch', async () => {
  const { apply, core, list } = stage(); assert.equal((await apply(Array.from({ length: 500 }, (_, i) => dentist({ ref: `r${i}`, title: `T${i}`, links: i ? ['r0'] : [] })))).added, 500);
  const { entries } = await core.ok(ada, 'journal.list'); assert.deepEqual(entries.map((e) => [e.say, e.undo]), [['Google added 500 things', 'cannot']]); const all = await list(), zero = (await core.ok(ada, 'items.list', { query: { limit: 100, link: all[0]!.links[0] } })).items; assert.equal(zero.length, 100, 'links between records become links between items');
});
test('a record that makes no sense refuses the batch, so that it can be found; a clumsy one is tidied', async () => {
  const { apply, list } = stage(); assert.equal(await code(apply([dentist(), { type: 'event', ref: 'x', title: 'No time', data: {} }])), 'bad_request'); assert.equal((await list()).length, 0); assert.equal(await code(apply([{ type: 'nonsense', ref: 'x', title: 'x', data: {} }])), 'bad_request');
  await apply([dentist({ ends: '2026-12-23T08:00:00Z', data: { zone: 'GMT Standard Time' } }), dentist({ ref: 'e2', title: '<b>=HYPERLINK("x")</b>' })]); const all = await list(); assert.equal(all.length, 2); assert.equal(all.find((i) => i.ref === 'e1')!.ends, undefined); assert.equal(all.find((i) => i.ref === 'e2')!.title, '<b>=HYPERLINK("x")</b>', 'a title is text, kept as it is');
});

test('a new private item goes to its first-generation app; what that has no idea of stays here', async () => {
  const { make, take, env, core } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner']]); const at = { starts: '2026-12-23T09:00:00Z' };
  assert.equal((await make({ type: 'event', title: 'A', ...at, data: {} })).source, 'gen1-calendar'); assert.equal((await make({ type: 'document', title: 'B', data: { kind: 'list' } })).source, 'gen1-notes'); assert.equal((await make({ type: 'person', title: 'C', data: {} })).source, 'gen1-people'); assert.equal((await make({ type: 'task', title: 'D', data: {} })).source, 'gen1-reminders');
  for (const i of [{ type: 'event', title: 'R', ...at, data: { repeat: { every: 'week' } } }, { type: 'event', title: 'S', ...at, space: 'spc_home', data: {} }, { type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: 'AA' } }, { type: 'trip', title: 'Rome', data: {} }] as NewItem[]) assert.equal((await make(i)).source, 'inflite', i.title);
  assert.equal((await core.ok(someone, 'items.make', { body: { type: 'person', title: 'Tom', data: {} } })).item.source, 'inflite', 'nor for someone who never had the first generation');
  assert.deepEqual((await take('gen1-calendar')).map((c) => [c.did, c.item.title, c.before]), [['made', 'A', undefined]]);
});
test('made, pushed, and read back is one item, even if it’s read back before the answer comes', async () => {
  const { make, take, done, apply, list } = stage(), at = '2026-12-23T09:00:00Z', record = { type: 'event', ref: 'g9', title: 'A', starts: at, data: { notes: '' } };
  const a = await make({ type: 'event', title: 'A', starts: at, data: {} }), [c] = await take('gen1-calendar'); assert.deepEqual(await apply([record], { connector: 'gen1-calendar' }), { added: 0, changed: 0, removed: 0 }); await done(c!.id, { ref: 'g9', updated: '1' });
  assert.deepEqual((await list()).map((i) => [i.id, i.ref]), [[a.id, 'g9']]); assert.deepEqual(await apply([{ ...record, updated: '1' }], { connector: 'gen1-calendar', whole: true }), { added: 0, changed: 0, removed: 0 });
  await make({ type: 'event', title: 'B', starts: at, data: {} }); const [d] = await take('gen1-calendar'); await done(d!.id, { ref: 'g10' }); assert.equal((await apply([record], { connector: 'gen1-calendar', whole: true })).removed, 0, 'pushed while the list was being read, so its absence says nothing'); assert.equal((await list()).length, 2);
});
test('an item the source has no place for stays only here', async () => { const { make, take, done, list } = stage(); await make({ type: 'person', title: 'C', data: {} }); const [c] = await take('gen1-people'); await done(c!.id, {}); assert.deepEqual((await list()).map((i) => [i.source, i.title]), [['inflite', 'C']]); });
test('added and removed before its source heard of it: nothing is sent; removed while it was on its way: that follows', async () => {
  const { make, take, done, drop } = stage(), i = await make({ type: 'person', title: 'C', data: {} }); await drop(i); assert.deepEqual(await take('gen1-people'), []);
  const j = await make({ type: 'person', title: 'D', data: {} }), [c] = await take('gen1-people'); await drop(j); await done(c!.id, { ref: 'p1' }); const [d] = await take('gen1-people'); assert.deepEqual([d!.did, d!.item.ref], ['removed', 'p1']); await done(d!.id, {}); assert.deepEqual(await take('gen1-people'), []);
});
test('put back after its source has let it go, it’s made there again', async () => {
  const { make, take, done, core, list } = stage(), i = await make({ type: 'person', title: 'C', data: {} }); const [c] = await take('gen1-people'); await done(c!.id, { ref: 'p1' }); const r = await core.ok(ada, 'items.remove', { params: { id: i.id }, query: { version: 1 } }), [d] = await take('gen1-people'); await done(d!.id, {});
  await core.ok(ada, 'journal.undo', { params: { id: r.journal } }); const [e] = await take('gen1-people'); assert.deepEqual([e!.did, e!.item.title, e!.item.ref], ['made', 'C', undefined]); await done(e!.id, { ref: 'p2' }); assert.deepEqual((await list()).map((x) => x.ref), ['p2']);
});
test('sealing a note takes the first generation’s copy away, and it can’t be read back in the clear', async () => {
  for (const pushed of [true, false]) {
    const { make, take, done, edit, apply, list, db } = stage(), n = await make({ type: 'document', title: 'Secret', data: { kind: 'note', body: 'plans' } }), [c] = await take('gen1-notes'); if (pushed) await done(c!.id, { ref: 'n1' });
    const s = await edit(n, { data: { sealed: 'AAAA' } }); assert.equal(s.source, 'inflite'); if (!pushed) await done(c!.id, { ref: 'n1' });
    assert.deepEqual(await apply([{ type: 'document', ref: 'n1', title: 'Secret', data: { kind: 'note', body: 'plans' } }], { connector: 'gen1-notes', whole: true }), { added: 0, changed: 0, removed: 0 }); assert.equal((await list()).length, 1);
    const [d] = await take('gen1-notes'); assert.deepEqual([d!.did, d!.item.ref, d!.item.title], ['removed', 'n1', '']); await done(d!.id, { ok: false, message: 'No' }); assert.deepEqual(await take('gen1-notes'), []); assert.equal(await db.prepare('SELECT count(*) AS n FROM outbox').first('n'), 1, 'asked for again until it has gone');
    assert.doesNotMatch(JSON.stringify((await db.prepare('SELECT * FROM items').all()).results) + JSON.stringify((await db.prepare('SELECT * FROM outbox').all()).results) + JSON.stringify((await db.prepare('SELECT * FROM journal').all()).results), /secret|"plans/i);
  }
});
test('an event given a repeat leaves the first generation, which can’t show it', async () => { const { make, take, done, edit } = stage(), e = await make({ type: 'event', title: 'Choir', starts: '2026-12-23T19:00:00Z', data: {} }), [c] = await take('gen1-calendar'); await done(c!.id, { ref: 'g1' }); const r = await edit(e, { data: { repeat: { every: 'week' } } }); assert.deepEqual([r.source, r.title, r.ref], ['inflite', 'Choir', undefined]); assert.deepEqual((await take('gen1-calendar')).map((x) => [x.did, x.item.ref]), [['removed', 'g1']]); });
test('something read-only is changed only in ways its source needn’t know', async () => {
  const { apply, list, edit, take } = stage(); await apply([dentist({ readonly: true })]); const [i] = await list(); assert.equal(await code(edit(i!, { title: 'X' })), 'cannot'); const n = await edit(i!, { data: { alerts: [10] } }); assert.deepEqual((n.data as { alerts: number[] }).alerts, [10]); assert.deepEqual(await take('google'), []);
  await apply([{ type: 'person', ref: 'p1', title: 'Tom Reyes', data: {}, readonly: true, updated: 'v1' }]); const p = (await list('person'))[0]!; assert.equal(await code(edit(p, { title: 'Tommy' })), 'cannot'); assert.deepEqual(((await edit(p, { data: { same: ['per_x'] } })).data as { same?: string[] }).same, ['per_x'], 'joining two people is InFlite’s own'); assert.deepEqual(await take('google'), []);
});
test('a connection that ends takes what it gave with it, words and history too, or leaves it as yours', async () => {
  const { env, db, core, apply, list, make } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit']]); await apply([dentist(), dentist({ ref: 'e2', title: 'Lunch' }), dentist({ ref: 'e3', title: 'Old' })], {}); await make({ type: 'person', title: 'Tom', data: {} });
  const lunch = (await list()).find((i) => i.title === 'Lunch')!; await core.ok(ada, 'items.change', { params: { id: lunch.id }, body: { version: 1, space: 'spc_home' } }); await core.ok(ada, 'items.remove', { params: { id: (await list()).find((i) => i.title === 'Old')!.id }, query: { version: 1 } }); const hers = (await core.ok(maya, 'sync.pull')).spaces.find((s) => s.space === 'spc_home')!;
  assert.equal((await core.ok(live, 'source.end', { body: { connector: 'google' } })).removed, 2); assert.deepEqual((await list()).map((i) => i.title), ['Tom']); assert.deepEqual((await core.ok(maya, 'sync.pull', { query: { since: `spc_home:${hers.seq}` } })).spaces.find((s) => s.space === 'spc_home')!.gone, [lunch.id]);
  for (const t of ['items', 'found', 'outbox', 'journal']) assert.doesNotMatch(JSON.stringify((await db.prepare(`SELECT * FROM ${t}`).all()).results), /dentist|high street/i, t);
  assert.equal((await apply([dentist(), dentist({ ref: 'e3', title: 'Old' })])).added, 2, 'connected again, it all comes back'); await core.ok(live, 'source.end', { body: { connector: 'google', keep: true } }); assert.deepEqual((await list('event')).map((i) => [i.source, i.ref]), [['inflite', undefined], ['inflite', undefined]]); const { results } = await db.prepare("SELECT seq FROM items WHERE space = 'acc_ada'").all<{ seq: number }>(); assert.equal(new Set(results.map((r) => r.seq)).size, results.length);
});
test('what mail finds follows its rules: put in the day, offered once, or left alone', async () => {
  const { core, apply, list } = stage(), bill = (ref: string): Found => ({ type: 'money', ref, title: 'Water', data: { kind: 'bill', amount: -4210, currency: 'GBP', due: '2026-12-29' } }), mail = (f: Found) => apply([f], { connector: 'mail' });
  await mail(bill('m1')); const [i] = await list('money'); assert.deepEqual([i!.because?.title, i!.because?.by, i!.because?.undo], ['From your mail', 'rule', true]); await core.ok(ada, 'journal.undo', { params: { id: i!.because!.journal! } }); assert.equal((await list('money')).length, 0); await mail(bill('m1')); assert.equal((await list('money')).length, 0, 'undone is undone');
  await mail({ ...bill('m9'), readonly: true }); const [r] = await list('money'); assert.deepEqual([r!.readonly, r!.because?.undo], [true, true]); await core.ok(ada, 'journal.undo', { params: { id: r!.because!.journal! } }); assert.equal((await list('money')).length, 0, 'mail’s own can’t be edited, but can be taken out');
  await core.ok(ada, 'rules.set', { params: { id: 'bills' }, body: { mode: 'suggest' } }); await mail(bill('m2')); await mail(bill('m2')); const { plans } = await core.ok(ada, 'plans.list'); assert.equal(plans.length, 1); assert.equal((await core.ok(ada, 'plans.approve', { params: { id: plans[0]!.id } })).plan.state, 'done'); assert.equal((await list('money')).length, 1); await mail(bill('m2')); assert.equal((await core.ok(ada, 'plans.list')).plans.filter((p) => p.state === 'proposed').length, 0); assert.equal((await list('money')).length, 1);
  await core.ok(ada, 'rules.set', { params: { id: 'bills' }, body: { mode: 'quiet' } }); await mail(bill('m3')); assert.equal((await list('money')).length, 1);
  const back = (n: number): Found => ({ type: 'task', ref: `return:p${n}`, title: 'Last day to send back Zara', readonly: true, data: { due: '2026-12-29', notes: '' } }), offered = async () => (await core.ok(ada, 'plans.list')).plans.filter((p) => p.state === 'proposed').length;
  await core.ok(ada, 'rules.set', { params: { id: 'bookings' }, body: { mode: 'quiet' } }); await mail(back(1)); assert.equal((await list('task')).length, 0, 'a parcel’s last day goes by the same rule as the parcel'); await core.ok(ada, 'rules.set', { params: { id: 'bookings' }, body: { mode: 'suggest' } }); await mail(back(2)); assert.deepEqual([(await list('task')).length, await offered()], [0, 1]); await core.ok(ada, 'rules.set', { params: { id: 'bookings' }, body: { mode: 'do' } }); await mail(back(3)); assert.equal((await list('task')).length, 1);
});
test('a time they offered by email, and somebody picked, goes in their day whatever the rule for bookings is; and out again when it’s none of them', async () => {
  const { core, apply, list } = stage(), picked = (at: string): Found => ({ type: 'event', ref: 'ask:ask_1', title: 'Coffee', starts: `2026-12-2${at}T10:00:00.000Z`, data: { asked: true, zone: 'Europe/London' } } as Found), days = async () => (await list('event')).map((i) => [i.title, i.starts?.slice(0, 10)]);
  for (const mode of ['quiet', 'suggest'] as const) { await core.ok(ada, 'rules.set', { params: { id: 'bookings' }, body: { mode } }); await apply([picked('8')], { connector: 'mail' }); assert.deepEqual(await days(), [['Coffee', '2026-12-28']], mode); assert.equal((await core.ok(ada, 'plans.list')).plans.length, 0); await apply([], { connector: 'mail', gone: ['ask:ask_1'] }); assert.deepEqual(await days(), []); await apply([picked('9')], { connector: 'mail' }); assert.deepEqual(await days(), [['Coffee', '2026-12-29']]); await apply([], { connector: 'mail', gone: ['ask:ask_1'] }); }
});
test('someone else’s connector can’t touch your items, and nobody signed in can call it', async () => { const { apply, core } = stage(); await apply([dentist()]); const r = await core.ok(background(maya, 'connector'), 'item.apply', { body: { connector: 'google', items: [], gone: ['e1'] } }); assert.equal(r.removed, 0); assert.equal(await code(core.ok(ada, 'item.apply', { body: { connector: 'google', items: [] } })), 'not_found'); });
test('a note with a short id somebody chose takes nothing of anyone else’s with it when it’s sealed; and a key that can’t read a kind isn’t given one by “making” it again', async () => {
  const { core, make, edit, db } = stage(); await db.prepare("INSERT INTO once (account, key, route, hash, reply, at) VALUES ('acc_other', 'k', 'x', '', '{\"itm_a\":1}', 1)").run(); const n = await make({ id: 'itm_a', type: 'document', title: 'Mine', data: { kind: 'note', body: 'x' } }); await edit(n, { data: { sealed: 'AAAA' } }); assert.equal(await db.prepare("SELECT count(*) AS n FROM once WHERE account = 'acc_other'").first('n'), 1);
  const open = `itm_${'b'.repeat(20)}`; await make({ id: open, type: 'document', title: 'Open', data: { kind: 'note', body: 'x' } }); const again = async (scopes: string[]) => code(core.ok({ ...ada, via: 'token', scopes } as never, 'items.make', { body: { id: open, type: 'document', title: 'x', data: { kind: 'note' } } })); assert.equal(await again(['items:write']), 'bad_request'); assert.equal(await again(['items:write', 'notes:read']), 'ok');
});
