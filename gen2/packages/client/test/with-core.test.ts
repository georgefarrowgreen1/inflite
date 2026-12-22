import test from 'node:test'; import assert from 'node:assert/strict';
import { lockNote, newAccountKey, noteEpoch, openNote } from '@inflite/crypto';
import { ada, day, maya, shared, world } from './both.ts'; import { rest, until } from './core.ts';
const now = () => new Date().toISOString(), tick = () => ({ data: { done: now() } }), bins = { type: 'task' as const, title: 'Bins', space: 'spc_home', data: { due: day(0), repeat: { every: 'week' as const } } };
async function home() {
  const w = world(); await shared(w.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const a = await w.device(ada), m = await w.device(maya);
  return { w, a, m, /** both devices have it */ both: async (x: Parameters<typeof a.items.make>[0]) => { const { id } = await a.items.make(x).saved; await m.pull(); m.item(id); await rest(); return id; } };
}

test('two people tick one weekly to-do: it moves on once, and the second is told', async () => {
  const { w, a, m, both } = await home(), id = await both(bins); await a.items.change(id, tick()).saved; await m.items.change(id, tick()).saved;
  assert.equal((await w.get(ada, id)).data.due, day(7)); assert.match(m.said.join(), /“Bins” had already moved on to \d+ \w+, so your tick wasn’t counted/); assert.equal(m.problems.value.length, 0);
});
test('one tick whose answer is lost: it moves on once', async () => {
  const { w, a, both } = await home(), id = await both(bins); a.net.lose = 1; const c = a.items.change(id, tick()); await until(() => !a.net.lose);
  // (the stream says something changed, before the next try)
  await a.pull(); await a.flush(); await c.saved; assert.equal((await w.get(ada, id)).data.due, day(7)); assert.doesNotMatch(a.said.join(), /wasn’t counted/, 'it was, as far as anyone here knows');
});
test('put off by one person, then ticked by another who hadn’t heard: it says so, and what else they changed is kept', async () => {
  const { w, a, m, both } = await home(), id = await both(bins); await a.items.change(id, { data: { due: day(1) } }).saved; await m.items.change(id, { title: 'Bins and glass', ...tick() }).saved;
  const i = await w.get(ada, id); assert.deepEqual([i.title, i.data.due, i.data.done], ['Bins and glass', day(1), undefined]); assert.match(m.said.join(), /moved on to/);
});
test('made and ticked with no connection, it comes round again; the last of a few stays done', async () => {
  const w = world(), a = await w.device(ada); a.net.up = false; const made = ['Tablets', 'Last one'].map((title, i) => a.items.make({ type: 'task', title, data: { due: day(0), repeat: { every: 'day', ...i ? { count: 1 } : {} } } })), ticks = made.map((c) => a.items.change(c.id, tick()));
  await ticks[1]!.kept; a.net.up = true; await a.flush(); await Promise.all(ticks.map((t) => t.saved)); const [i, last] = await Promise.all(made.map((c) => w.get(ada, c.id)));
  assert.deepEqual([i!.data.due, i!.data.done], [day(1), undefined]); assert.ok(last!.data.done); assert.equal((a.item(made[0]!.id).item.value as typeof i)!.data.due, day(1), 'and this device shows it');
  await ticks[0]!.undo(); await until(() => !a.waiting.value); assert.equal((await w.get(ada, made[0]!.id)).data.due, day(0));
});
test('undoing a tick that went with another change puts the to-do back on its day', async () => {
  const { w, a, both } = await home(), id = await both(bins); a.net.up = false; a.items.change(id, { title: 'Bins out' }); const c = a.items.change(id, tick()); await rest(); a.net.up = true; await a.flush(); await c.saved; assert.equal((await w.get(ada, id)).data.due, day(7));
  await c.undo(); await until(() => !a.waiting.value); const i = await w.get(ada, id); assert.deepEqual([i.title, i.data.due, i.data.done, i.data.repeat.every], ['Bins out', day(0), undefined, 'week']);
});

const note = { type: 'document' as const, title: 'Shopping', space: 'spc_home', data: { kind: 'note' as const, body: '<p>Milk</p>' } };
for (const heard of [true, false]) {
  const when = heard ? 'which this device has heard of' : 'which it hasn’t heard of yet';
  test(`undoing two changes that went as one leaves what someone has written since, ${when}`, async () => {
    const { w, a, m, both } = await home(), id = await both(note); a.net.up = false; a.items.change(id, { title: 'Shop' }); const c = a.items.change(id, { title: 'Shopping list' }); await rest(); a.net.up = true; await a.flush(); await c.saved;
    await m.pull(); await m.items.change(id, { title: 'Shopping for Saturday' }).saved; if (heard) await a.pull(); const said = await c.undo().then(() => '', (e: Error) => e.message); await until(() => !a.waiting.value); await rest();
    assert.equal((await w.get(ada, id)).title, 'Shopping for Saturday'); assert.match(said + a.said.join(), /changed since/); assert.deepEqual(a.problems.value, [], 'there’s nothing to decide');
  });
  test(`undoing something made and renamed leaves it when someone has added to it, ${when}`, async () => {
    const { w, a, m } = await home(); a.net.up = false; const c = a.items.make(note); a.items.change(c.id, { title: 'Shopping list' }); await rest(); a.net.up = true; await a.flush(); await c.saved;
    await m.pull(); m.item(c.id); await rest(); await m.items.change(c.id, { data: { body: '<p>Milk</p><p>Bread</p>' } }).saved; if (heard) await a.pull(); const said = await c.undo().then(() => '', (e: Error) => e.message); await until(() => !a.waiting.value); await rest();
    assert.equal((await w.get(ada, c.id)).data.body, '<p>Milk</p><p>Bread</p>'); assert.match(said + a.said.join(), /changed since/); assert.deepEqual(a.problems.value, [], 'there’s nothing to decide');
  });
}
test('undoing two changes that went as one, with nobody else about, still does', async () => {
  const { w, a, both } = await home(), id = await both(note); a.net.up = false; a.items.change(id, { title: 'Shop' }); const c = a.items.change(id, { title: 'Shopping list' }); await rest(); a.net.up = true; await a.flush(); await c.saved;
  // (its answer lost on the way: it's done once, and isn't taken for someone else's)
  a.net.lose = 1; await c.undo(); await until(() => !a.net.lose); await a.pull(); await a.flush(); await until(() => !a.waiting.value); assert.equal((await w.get(ada, id)).title, 'Shop'); assert.equal(a.problems.value.length, 0);
  const d = a.items.make(note); await d.saved; await d.undo(); await until(() => !a.waiting.value); await assert.rejects(w.get(ada, d.id));
});

for (const how of ['removed from it', 'only allowed to look'] as const) test(`written with no connection in a space, then ${how}: the words can be kept in one’s own`, async () => {
  const { w, a, m, both } = await home(), id = await both({ ...note, title: 'Rota' }); m.net.up = false; m.items.change(id, { data: { body: '<p>Milk</p><p>Two hours of writing</p>' } });
  const fresh = m.items.make({ ...note, title: 'New one', data: { kind: 'note', body: '<p>All mine</p>' } }); await fresh.kept; await rest();
  await w.env.DB.prepare(how === 'removed from it' ? "DELETE FROM members WHERE account = 'acc_maya' AND space = 'spc_home'" : "UPDATE members SET role = 'view' WHERE account = 'acc_maya' AND space = 'spc_home'").run(); m.net.up = true; await m.catchUp(); await until(() => m.problems.value.length === 2);
  const said = m.problems.value.map((p) => p.message).join(); if (how === 'removed from it') { assert.match(said, /can’t get to that space any more/); assert.doesNotMatch(said, /removed on another device/); } else assert.match(said, /not change it/);
  assert.ok(m.problems.value.every((p) => p.own)); for (const p of [...m.problems.value]) await p.answer('own'); await until(() => !m.waiting.value && !m.problems.value.length);
  const mine = (await w.list(maya, 'me')).map((i) => [i.title, i.space, (i.data as { body?: string }).body]).sort(); assert.deepEqual(mine, [['New one', 'me', '<p>All mine</p>'], ['Rota', 'me', '<p>Milk</p><p>Two hours of writing</p>']]); void a;
});

for (const online of [true, false]) test(`written, removed and put back at once ${online ? 'with' : 'without'} a connection: the words are there`, async () => {
  const w = world(), a = await w.device(ada), { id } = await a.items.make({ ...note, space: 'me' }).saved, body = '<p>Milk</p><p>Two hours of writing</p>', shown = () => (a.item(id).item.value?.data as { body: string } | undefined)?.body;
  for (const sent of [false, true]) { a.net.up = online; a.items.change(id, { title: `${sent}`, data: { body } }); const r = a.items.remove(id); await r.kept; if (sent) { a.net.up = true; await a.flush(); await r.saved; assert.equal(shown(), undefined); } else if (!online) await rest(); await r.undo(); a.net.up = true; await a.flush(); await until(() => !a.waiting.value); await rest(); assert.deepEqual([(await w.get(ada, id)).data.body, shown()], [body, body]); await a.items.change(id, { data: { body: '<p>Milk</p>' } }).saved; }
  assert.deepEqual([a.said, a.problems.value], [[], []]);
});
test('something made with no connection, removed and put back, is there: with what was written in it, once', async () => {
  const w = world(), a = await w.device(ada); a.net.up = false; const m = a.items.make({ ...note, space: 'me' }); await m.kept; await a.items.change(m.id, { title: 'Bags' }).kept; await rest(); const r = a.items.remove(m.id); await r.kept; await rest(); assert.deepEqual([a.item(m.id).item.value, a.waiting.value], [null, 0]);
  await r.undo(); assert.equal(a.item(m.id).item.value?.title, 'Bags'); a.net.up = true; await a.flush(); await until(() => !a.waiting.value); assert.deepEqual((await w.list(ada, 'me')).map((i) => [i.id, i.title]), [[m.id, 'Bags']]);
});
test('removed here after both wrote in it: nobody’s asked, and putting it back brings this device’s words', async () => {
  const { w, a, m, both } = await home(), id = await both(note); m.net.up = false; m.items.change(id, { data: { body: '<p>Bread</p>' } }); const r = m.items.remove(id); await r.kept; await a.items.change(id, { data: { body: '<p>Eggs</p>' } }).saved; m.net.up = true; await m.flush(); await r.saved; await rest();
  assert.deepEqual([m.problems.value, m.waiting.value, (await w.list(ada, 'spc_home')).length], [[], 0, 0]); await r.undo(); await until(() => !m.waiting.value); assert.equal((await w.get(ada, id)).data.body, '<p>Bread</p>');
  // (and one that's gone there already is gone)
  m.net.up = false; m.items.change(id, { title: 'Bags' }); await m.items.remove(id).kept; await a.pull(); await a.items.remove(id).saved; m.net.up = true; await m.flush(); await rest(); assert.deepEqual([m.problems.value, m.waiting.value], [[], 0]);
});
test('put off and ticked together, with the answer lost: it moves on once, from the day it was put off to', async () => {
  const { w, a, both } = await home(), id = await both(bins); a.net.up = false; a.items.change(id, { data: { due: day(1) } }); const c = a.items.change(id, tick()); await c.kept; await rest(); a.net.up = true; a.net.lose = 1; void a.flush(); await until(() => !a.net.lose); assert.equal((await w.get(ada, id)).data.due, day(8));
  await a.pull(); await a.flush(); await c.saved; const i = await w.get(ada, id); assert.deepEqual([i.data.due, i.data.done], [day(8), undefined]);
});
test('what’s owed for a bill is put together line by line: a debt that’s settled stays settled', async () => {
  const { w, a, m, both } = await home(), old = { who: maya.account, to: ada.account, amount: 2500, on: day(-7) }, line = { who: ada.account, to: maya.account, amount: 2500, on: day(0) }, id = await both({ type: 'money', title: 'Rent', space: 'spc_home', data: { kind: 'bill', amount: -5000, currency: 'GBP', due: day(0), split: [ada.account, maya.account], owed: [old] } });
  m.net.up = false; await m.items.change(id, { data: { paid: now(), owed: [old, line] } }).kept; await a.items.change(id, { data: { owed: null } }).saved; m.net.up = true; await m.flush(); await rest(); assert.deepEqual((await w.get(ada, id)).data.owed, [line]); assert.doesNotMatch(m.said.join(), /owed/);
});
for (const how of ['mine', 'both'] as const) test(`written in a sealed note as its key was replaced on another device, and ${how} kept: the words are sealed with the new key, and saved`, async () => {
  const old = newAccountKey(), next = newAccountKey(), seal = (k: Uint8Array, e: number, id: string, body: string) => lockNote(k, e, { id, title: 'T', body }); let shut = true, asked = 0;
  const w = world(), a = await w.device(ada), id = 'itm_sealed00001', reseal = async (words: string, from: string, to: string) => { asked++; if (shut) throw new Error('Your account key isn’t open on this device yet.'); const n = await openNote(noteEpoch(words) === 1 ? old : next, words, from); return lockNote(next, 2, { ...n, id: to }); };
  await a.items.make({ id, type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: await seal(old, 1, id, 'one') } }).saved; const b = await w.device(ada, undefined, { reseal }); b.item(id); await rest(); b.net.up = false; const long = 'one, and a long paragraph written on the train'; await b.items.change(id, { data: { sealed: await seal(old, 1, id, long) } }).kept;
  await a.items.change(id, { data: { sealed: await seal(next, 2, id, 'one') } }).saved; b.net.up = true; await b.flush(); await until(() => b.problems.value.length); await assert.rejects(b.problems.value[0]!.answer(how), /isn’t open/); assert.equal(b.problems.value.length, 1); shut = false; await b.problems.value[0]!.answer(how); await until(() => !b.waiting.value); assert.deepEqual(b.problems.value, []); assert.equal(asked, 2);
  const all = await Promise.all((await w.list(ada, 'me')).map(async (i) => (await openNote(next, (i.data as { sealed: string }).sealed, i.id)).body)); assert.deepEqual(all.sort(), how === 'mine' ? [long] : ['one', long]);
});
