import test from 'node:test'; import assert from 'node:assert/strict';
import { lockNote, newAccountKey, noteEpoch, openNote } from '@inflite/crypto';
import { ada, day, maya, shared, world } from './both.ts'; import { rest, until } from './core.ts'; import { memoryDb, type Db } from '../src/db.ts';
import { make as put } from '../../../services/core/src/store.ts'; import { ctx } from '../../../services/core/test/scene.ts';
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
test('removed here after both wrote in it: nobody’s asked until it’s put back, and neither’s words are lost', async () => {
  const { w, a, m, both } = await home(), body = async (id: string) => (await w.get(ada, id)).data.body as string, wrote = async (then: (r: ReturnType<typeof m.items.remove>, id: string) => Promise<unknown>) => {
    const id = await both(note); m.net.up = false; m.items.change(id, { title: 'Bags', data: { body: '<p>Bread</p>' } }); await rest(); const r = m.items.remove(id); await r.kept; await rest(); await a.items.change(id, { data: { body: '<p>Eggs</p>' } }).saved;
    await then(r, id); await until(() => m.problems.value.length); assert.equal(await body(id), '<p>Eggs</p>', 'theirs is there'); const [p] = m.problems.value; assert.deepEqual([p!.kind, p!.clashes.map((c) => [c.mine, c.theirs])], ['both-edited', [['<p>Bread</p>', '<p>Eggs</p>']]], 'and so is this device’s, to choose from');
    await p!.answer('mine'); await until(() => !m.waiting.value); const now = await w.get(ada, id); assert.deepEqual([now.title, now.data.body], ['Bags', '<p>Bread</p>']); return id;
  }, sent = async (r: { saved: Promise<unknown> }) => { m.net.up = true; await m.flush(); await r.saved; await rest(); assert.deepEqual([m.problems.value, m.waiting.value, (await w.list(ada, 'spc_home')).filter((i) => i.title === 'Bags').length - before], [[], 0, 0]); }; let before = 0;
  const id = await wrote(async (r) => { await sent(r); await r.undo(); }); before = 1; await wrote(async (r) => { await sent(r); m.net.up = false; await r.undo(); await rest(); m.net.up = true; await m.flush(); }); before = 2;
  // (from the history, and before it had gone)
  await wrote(async (r) => { await sent(r); await m.items.undoEntry((await r.saved).journal!); }); before = 3; await wrote(async (r) => { await r.undo(); m.net.up = true; await m.flush(); });
  // (and one that's gone there already is gone)
  m.net.up = false; m.items.change(id, { title: 'Bags' }); await m.items.remove(id).kept; await a.pull(); await a.items.remove(id).saved; m.net.up = true; await m.flush(); await rest(); assert.deepEqual([m.problems.value, m.waiting.value], [[], 0]);
});
test('undo pressed at any moment as a removal goes brings it back', async () => {
  const slow = (): Db => { const b = memoryDb(), wait = () => rest(4); return { ...b, get: async (t, k) => { await wait(); return b.get(t, k) as never; }, all: async (t) => { await wait(); return b.all(t) as never; }, write: async (w, c) => { const d = b.write(w, c); await wait(); return d; } }; };
  await Promise.all(Array.from({ length: 24 }, async (_, i) => {
    const w = world(), a = await w.device(ada, slow()), { id } = await a.items.make({ ...note, space: 'me' }).saved; await rest(40); a.net.up = false; const r = a.items.remove(id); await r.kept; await rest(60);
    a.net.up = true; void a.flush(); await rest(i * 2); await r.undo(); await until(async () => { await a.flush(); return !a.waiting.value; }); await rest(40); assert.deepEqual([(await w.list(ada, 'me')).length, !!a.item(id).item.value], [1, true], `after ${i * 2} ms`);
  }));
});
test('what a device keeps for when there’s no connection says nothing of a space that’s been left, or of a note since sealed', async () => {
  const { w, a } = await home(), db = memoryDb(), m = await w.device(maya, db), kept = async (words: RegExp) => (await db.all('answers')).flatMap(([k, v]) => words.test(JSON.stringify({ ...v as object, /* when it was asked for is a long number, which can have the code's in it */ at: 0 })) ? [k] : []);
  const look = async (id: string) => { for (const [n, q] of [['items.list', { query: { space: 'spc_home' } }], ['items.get', { params: { id } }], ['library.get', { query: {} }], ['journal.list', { query: {} }], ['spaces.list', {}], ['search', { query: { q: 'cellar' } }]] as const) { const r = m.route(n as 'items.get', q as never), off = r.use(); await until(() => r.data.value); await rest(); off(); } };
  const code = (await a.items.make({ ...note, title: 'Cellar', data: { kind: 'note', body: '<p>Code 4417</p>' } }).saved).id, list = (await a.items.make({ ...note, title: 'Bags' }).saved).id; await m.pull(); await look(code); await look(list); assert.ok((await kept(/4417|Cellar/)).length > 2);
  // (taken out of the space, sealed on another device, and then the space itself)
  await a.items.change(code, { space: 'me' }).saved; await m.pull(); assert.deepEqual(await kept(/4417|Cellar/), []); assert.ok((await kept(/Bags/)).length > 1);
  const mine = (await m.items.make({ ...note, space: 'me', title: 'Attic', data: { kind: 'note', body: '<p>Code 9920</p>' } }).saved).id, other = await w.device(maya); await look(mine); assert.ok((await kept(/9920|Attic/)).length > 2);
  await other.pull(); other.item(mine); await rest(); await other.items.change(mine, { data: { sealed: 'AAAA' } }).saved; await m.pull(); assert.deepEqual(await kept(/9920|Attic/), []); assert.ok((await kept(/Bags/)).length > 1);
  await w.env.DB.prepare("DELETE FROM members WHERE account = 'acc_maya'").run(); await m.pull(); assert.deepEqual(await kept(/Bags|spc_home|Household|Home/), []);
});
test('an answer that already says what’s just changed is kept as it was given, however late word of the change comes', async () => {
  const { w, a } = await home(), db = memoryDb(), m = await w.device(maya, db), { id } = await a.items.make({ type: 'task', title: 'Renew the passport', space: 'spc_home', data: { due: day(-1) } }).saved, has = (v: unknown) => JSON.stringify(v ?? '').includes('Renew the passport');
  await a.items.change(id, tick()).saved; await m.pull(); await a.items.change(id, { data: { done: null } }).saved; const r = m.route('day.get', { query: { from: day(0) } }), off = r.use(); await until(() => has(r.data.value)); await rest();
  await m.pull(); assert.ok(has(r.data.value), 'on the screen'); assert.ok(has(await db.all('answers')), 'and for when there’s no connection'); off();
});
test('a file renamed here that can’t be saved stays as it is there: only the new name can be let go', async () => {
  for (const how of ['left', 'removed'] as const) {
    const { w, a, m } = await home(), f = (await put(ctx(w.env, ada, Date.now()), { type: 'document', title: 'Will.pdf', space: 'spc_home', data: { kind: 'file', file: 'acc_ada/x', mime: 'application/pdf', size: 10 } }, { file: true, source: 'inflite' })).item;
    await m.pull(); m.item(f.id); await a.pull(); a.item(f.id); await rest(); m.net.up = false; await m.items.change(f.id, { title: 'Will, signed.pdf' }).kept; await rest(); if (how === 'left') await w.env.DB.prepare("DELETE FROM members WHERE account = 'acc_maya'").run(); else await a.items.remove(f.id).saved;
    m.net.up = true; await m.flush(); await until(() => m.problems.value.length); const [p] = m.problems.value; assert.deepEqual([p!.own, p!.again], [false, false]); assert.equal(p!.message, how === 'left' ? 'You can’t get to that space any more. The file is still in it, but your changes to “Will, signed.pdf” couldn’t be saved.' : 'The file “Will, signed.pdf” was removed on another device after you changed it here.');
    await p!.answer('drop'); await until(() => !m.problems.value.length); assert.equal(m.waiting.value, 0);
  }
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

/* ---- a route's one thing ---- */
const up = (from: number, n = 30) => Array.from({ length: n }, (_, i) => from + i), wayIn = (line: string, distance: number, from: number, n = 30) => ({ line, distance, heights: up(from, n), climb: 29, busy: [[from, from + 50]] as [number, number][], turns: [[from, 'left']] as [number, 'left'][] }), cafe = { lat: 54.4, lon: -.9, kind: 'cafe' as const, label: 'Ford Cafe', at: 4000 };
const road = { type: 'document' as const, title: 'By the ford', space: 'spc_home', data: { kind: 'route' as const, ...wayIn('old', 9000, 100) } }, THEIRS = wayIn('theirs', 9200, 700), MINE = wayIn('mine', 8800, 300), wayOf = (i: { data: object }) => { const { kind: _, ...d } = i.data as Record<string, unknown>; return d; };
/** Ada's gone another way, and Maya, who hasn't heard, does `mine`. */
async function twoWays(mine: object, theirs: object = THEIRS, title?: string) { const h = await home(), id = await h.both(road as never); h.m.net.up = false; const c = h.m.items.change(id, { ...title ? { title } : {}, ...Object.keys(mine).length ? { data: mine } : {} } as never); await rest(); await h.a.items.change(id, { data: theirs } as never).saved; h.m.net.up = true; await h.m.flush(); await rest(); return { ...h, id, c, there: () => h.w.get(ada, id) }; }
// (a stop by itself, with everything as the planner sends it, another way, and one with more heights than two of them joined could have)
for (const [what, mine, theirs] of [['a stop added', { stops: [cafe] }, THEIRS], ['a stop added, with all the rest as it was', { ...wayIn('old', 9000, 100), ground: null, stops: [cafe] }, THEIRS], ['another way', { ...MINE, stops: null }, THEIRS], ['another way, with 400 heights', wayIn('mine', 8800, 300, 400), wayIn('theirs', 9200, 700, 400)]] as const) for (const how of ['mine', 'theirs', 'both'] as const)
  test(`a route changed on two devices, ${what}: it’s asked about, and what’s kept is all one device’s (${how})`, async () => {
    const { w, m, there } = await twoWays(mine, theirs); await until(() => m.problems.value.length); assert.deepEqual(wayOf(await there()), theirs, 'nothing’s joined, or written over, until they say'); const [p] = m.problems.value; assert.equal(p!.kind, 'both-edited');
    const whole = Object.fromEntries(Object.entries({ ...wayOf(road), ...mine }).filter(([, v]) => v !== null)); assert.deepEqual(wayOf(p!.mine!), whole);
    await p!.answer(how); await until(() => !m.waiting.value && !m.problems.value.length); assert.deepEqual(wayOf(await there()), how === 'mine' ? whole : theirs); const copies = (await w.list(ada, 'spc_home')).filter((i) => i.title === 'By the ford (from this device)'); assert.deepEqual(copies.map(wayOf), how === 'both' ? [whole] : []); assert.deepEqual(m.said, []);
  });
test('a route given another name here goes on being the way another device made it, and one that’s only gone another way here is sent', async () => {
  const x = await twoWays({}, THEIRS, 'Over the ford'), i = await x.there(); assert.deepEqual([i.title, wayOf(i), x.m.problems.value], ['Over the ford', THEIRS, []]);
  const y = await twoWays({ ...MINE, stops: [cafe] }, { folder: null }); assert.deepEqual([wayOf(await y.there()), y.m.problems.value], [{ ...MINE, stops: [cafe] }, []]);
  const z = await twoWays(THEIRS); assert.deepEqual([wayOf(await z.there()), z.m.problems.value], [THEIRS, []], 'both went the same way');
});
// (two that went as one are taken back from here, not by core)
test('a route’s change that’s undone once another device has gone another way is left, and says so', async () => {
  const { w, a, m, both } = await home(), id = await both(road as never); m.net.up = false; m.items.change(id, { title: 'By the mill' }); const c = m.items.change(id, { data: { stops: [cafe] } } as never); await rest(); m.net.up = true; await m.flush(); await c.saved; await a.pull(); await a.items.change(id, { data: { ...THEIRS, stops: null } } as never).saved;
  const said = await c.undo().then(() => '', (e: Error) => e.message); await until(() => !m.waiting.value); await rest(); assert.deepEqual([wayOf(await w.get(ada, id)), m.problems.value], [THEIRS, []]); assert.match(said + m.said.join(), /changed since/);
});
for (const how of ['mine', 'theirs'] as const) test(`a way that was changed again here before they’d said: the whole of it goes, or none (${how})`, async () => {
  const { m, id, there } = await twoWays(MINE), more = { stops: [cafe], ground: [[0, 'gravel']] }; await until(() => m.problems.value.length); await m.items.change(id, { data: more } as never).kept; await rest(); await m.problems.value[0]!.answer(how); await until(() => !m.waiting.value && !m.problems.value.length); assert.deepEqual(wayOf(await there()), how === 'mine' ? { ...MINE, ...more } : THEIRS);
});

/** InFlite's database is put back to how it was on Sunday (docs/going-live.md), and `n` other things have been written in it since. */
async function putBack(n = 0) {
  const w = world(), D = w.env.DB, t = await w.device(ada), TABLES = ['items', 'spaces_seq'], { id } = await t.items.make({ type: 'task', title: 'Sunday', data: {} }).saved, all = (x: string) => D.prepare(`SELECT * FROM ${x}`).all<Record<string, string>>().then((r) => r.results); await t.pull();
  const was = await Promise.all(TABLES.map(all)); for (const title of ['Monday', 'Tuesday', 'Wednesday']) await t.items.change(id, { title }).saved; await t.pull(); t.item(id);
  for (const [i, x] of TABLES.entries()) { await D.prepare(`DELETE FROM ${x}`).run(); for (const r of was[i]!) await D.prepare(`INSERT INTO ${x} (${Object.keys(r).join()}) VALUES (${Object.keys(r).map(() => '?').join()})`).bind(...Object.values(r)).run(); }
  const other = await w.device(ada); for (let i = 0; i < n; i++) await other.items.make({ type: 'task', title: 'Since', data: {} }).saved; return { w, t, id };
}
test('InFlite put back to an earlier day: a device that was here later shows what InFlite has', async () => { const { w, t, id } = await putBack(); await t.pull(); assert.equal(t.item(id).item.value!.title, 'Sunday'); assert.equal((await w.get(ada, id)).title, 'Sunday'); });
test('and what’s written there next still goes, and holds nothing else up, whether or not it’s heard of it first', async () => {
  for (const [n, heard] of [[0, true], [0, false], [9, true]] as const) {
    const { w, t, id } = await putBack(n); if (heard) await t.pull(); t.items.change(id, { data: { notes: 'Written after' } }); const next = t.items.make({ type: 'task', title: 'Something else', data: {} }); await until(() => !t.waiting.value); assert.equal(((await w.get(ada, id)).data as { notes?: string }).notes, 'Written after', `${n} ${heard}`); assert.equal((await w.get(ada, next.id)).title, 'Something else');
  }
});
