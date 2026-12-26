import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Item, NewItem } from '@inflite/contract';
import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { ada, add, envWith, maya, online, shared, tom } from './scene.ts';

const stage = () => { const env = envWith(); return { env, db: env.DB, core: tester('core', handlers, env) }; };
type Core = ReturnType<typeof stage>['core'];
const dinner: NewItem = { type: 'event', title: 'Dinner', starts: '2026-12-24T19:00:00Z', ends: '2026-12-24T21:00:00Z', data: {} };
const made = async (core: Core, who: Actor, item: NewItem) => (await core.ok(who, 'items.make', { body: item }));
const code = async (p: Promise<unknown>) => { try { await p; } catch (e) { return String((e as Error).message).split(': ')[1]; } return 'ok'; };
const pull = async (core: Core, who: Actor, since = '') => core.ok(who, 'sync.pull', { query: { since } });
const reach = (r: Awaited<ReturnType<typeof pull>>) => r.spaces.map((s) => `${s.space}:${s.seq}`).join();

test('an item is made, changed, removed, and put back, each with its reason in the history', async () => {
  const { core } = stage(), { item, journal } = await made(core, ada, dinner);
  assert.equal(item.space, 'me'); assert.equal(item.version, 1); assert.equal(item.because, undefined);
  const b = await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, starts: '2026-12-24T20:00:00Z', data: { location: 'Tom’s' } } });
  assert.equal(b.item.ends, '2026-12-24T22:00:00.000Z', 'moving the start keeps the length'); assert.equal(b.item.version, 2);
  const got = await core.ok(ada, 'items.get', { params: { id: item.id } }); assert.deepEqual(got.history.map((h) => h.say), ['Moved “Dinner” to Thu 24 Dec, 20:00', 'Added “Dinner”']); assert.deepEqual(got.history.map((h) => h.undo), ['can', 'cannot']);
  assert.equal(await code(core.ok(ada, 'journal.undo', { params: { id: journal } })), 'cannot');
  const back = await core.ok(ada, 'journal.undo', { params: { id: b.journal } }); assert.equal(back.item?.starts, '2026-12-24T19:00:00.000Z'); assert.equal((back.item!.data as { location?: string }).location, undefined); assert.equal(back.entry.undo, 'done');
  assert.equal(await code(core.ok(ada, 'journal.undo', { params: { id: b.journal } })), 'already_done');
  const gone = await core.ok(ada, 'items.remove', { params: { id: item.id }, query: { version: 3 } });
  assert.equal(await code(core.ok(ada, 'items.get', { params: { id: item.id } })), 'not_found');
  const again = await core.ok(ada, 'journal.undo', { params: { id: gone.journal } }); assert.equal(again.item?.title, 'Dinner'); assert.equal(again.item?.deleted, undefined);
  const undone = (await core.ok(ada, 'journal.list')).entries; assert.equal(undone[0]!.say, 'Put back “Dinner”');
});
test('the same id sent twice makes one, and never someone else’s', async () => {
  const { core, db } = stage(), id = 'itm_fromaphone1', a = await made(core, ada, { ...dinner, id }), b = await made(core, ada, { ...dinner, id });
  assert.deepEqual(a, b); assert.equal(await db.prepare('SELECT count(*) AS n FROM items').first('n'), 1);
  assert.equal(await code(made(core, maya, { ...dinner, id })), 'bad_request');
  assert.equal(await code(made(core, ada, { type: 'person', id: 'itm_x', title: 'Tom', data: {} })), 'bad_request');
});
test('a stale edit is refused with the version that’s live, and changes nothing', async () => {
  const { core } = stage(), { item } = await made(core, ada, dinner); await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, title: 'Supper' } });
  const r = await core.call(ada, 'items.change', { params: { id: item.id }, body: { version: 1, title: 'Lunch' } }); assert.ok(!r.ok); assert.equal(r.error.code, 'changed_elsewhere'); assert.equal(r.error.current, 2);
  assert.equal(await code(core.ok(ada, 'items.remove', { params: { id: item.id }, query: { version: 1 } })), 'changed_elsewhere'); assert.equal((await core.ok(ada, 'items.get', { params: { id: item.id } })).item.title, 'Supper');
});
test('an edit that changes nothing writes nothing', async () => {
  const { core } = stage(), a = await made(core, ada, dinner), b = await core.ok(ada, 'items.change', { params: { id: a.item.id }, body: { version: 1, title: 'Dinner ' } });
  assert.equal(b.item.version, 1); assert.deepEqual((await core.ok(ada, 'journal.list')).entries.map((e) => e.id), [a.journal]);
  // (and what it gives back to undo isn't the entry for something else: that one took it off altogether)
  assert.equal(await code(core.ok(ada, 'journal.undo', { params: { id: b.journal } })), 'not_found'); assert.equal((await core.ok(ada, 'items.get', { params: { id: a.item.id } })).item.title, 'Dinner');
});
test('many devices writing at once: every write has its own place in the history, and one edit of each version wins', async () => {
  const { core, db } = stage(); await Promise.all(Array.from({ length: 30 }, (_, i) => made(core, ada, { ...dinner, title: `Thing ${i}` })));
  const { results } = await db.prepare('SELECT seq FROM items ORDER BY seq').all<{ seq: number }>(); assert.deepEqual(results.map((r) => r.seq), Array.from({ length: 30 }, (_, i) => i + 1));
  const { item } = await made(core, ada, dinner), tries = await Promise.all(Array.from({ length: 8 }, (_, i) => core.call(ada, 'items.change', { params: { id: item.id }, body: { version: 1, title: `Try ${i}` } })));
  assert.equal(tries.filter((r) => r.ok).length, 1); assert.equal((await core.ok(ada, 'items.get', { params: { id: item.id } })).item.version, 2);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM guard').first('n'), 0);
});
test('what makes no sense is refused with the field that’s wrong', async () => {
  const { core } = stage(), bad = async (i: NewItem) => { const r = await core.call(ada, 'items.make', { body: i }); assert.ok(!r.ok); return [r.error.code, r.error.field]; };
  assert.deepEqual(await bad({ ...dinner, ends: '2026-12-24T18:00:00Z' } as NewItem), ['bad_request', 'ends']); assert.deepEqual(await bad({ type: 'event', title: 'When?', data: {} }), ['bad_request', 'starts']); assert.deepEqual(await bad({ ...dinner, title: '  ' } as NewItem), ['bad_request', 'title']);
  assert.deepEqual(await bad({ type: 'event', title: 'X', allDay: '2026-12-24', allDayUntil: '2026-12-23', data: {} }), ['bad_request', 'allDayUntil']);
  assert.deepEqual(await bad({ type: 'document', title: 'Mine', data: { kind: 'file', file: 'acc_maya/secret' } }), ['cannot', 'data.file'], 'nobody can point an item at someone else’s stored file');
  const { item } = await made(core, ada, { type: 'document', title: 'Mine', data: { kind: 'note' } }); assert.equal(await code(core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, data: { file: 'acc_maya/secret' } } })), 'cannot');
  const r = await core.call(ada, 'items.change', { params: { id: item.id }, body: { version: 1, data: { kind: 'nonsense' } } }); assert.ok(!r.ok); assert.equal(r.error.field, 'data.kind');
});
test('a note keeps safe HTML and nothing else', async () => {
  const { core } = stage(), { item } = await made(core, ada, { type: 'document', title: '', data: { kind: 'note', body: '<p onclick=x>Hi <b>there</b><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">a</a> <a href="https://example.com/?a=1&b=2" target=x>b</a> 1 < 2</p><svg><script>x</script></svg>' } });
  assert.equal((item.data as { body: string }).body, '<p>Hi <b>there</b><a>a</a> <a href="https://example.com/?a=1&amp;b=2">b</a> 1 &lt; 2</p>');
  assert.equal((await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, data: { body: (item.data as { body: string }).body } } })).item.version, 1, 'what was cleaned once is left alone');
});
test('a picture in a note is one of its owner’s files and nothing else, and a note can be sealed and unsealed', async () => {
  const { core } = stage(), src = '/v2/files/itm_abc', { item } = await made(core, ada, { type: 'document', title: 'Hill', data: { kind: 'note', body: `<p>Up<img src="${src}" alt="A &quot;hill&quot; &lt;b&gt;" onerror="x"><img src="https://x.example/a.png"><img src="/v2/files/../me"><img src="data:image/png;base64,AA"></p>` } }), body = `<p>Up<img src="${src}" alt="A &quot;hill&quot; &lt;b&gt;"></p>`;
  assert.equal((item.data as { body: string }).body, body); const again = (await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, data: { body } } })).item; assert.equal(again.version, 1, 'what was cleaned once is left alone');
  const sealed = (await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, data: { sealed: 'abc', body: null, checks: null } } })).item; assert.deepEqual([sealed.sealed, sealed.title, sealed.data], [true, 'Sealed note', { kind: 'note', sealed: 'abc' }]);
  const open = (await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 2, title: 'Hill', data: { sealed: null, body } } })).item; assert.deepEqual([open.sealed, open.title, open.data], [false, 'Hill', { kind: 'note', body }]);
});
test('all day and at a time are one or the other, whichever was said last', async () => {
  const { core } = stage(), { item } = await made(core, ada, dinner), a = await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, allDay: '2026-12-25', allDayUntil: '2026-12-27' } });
  assert.deepEqual([a.item.starts, a.item.ends, a.item.allDay, a.item.allDayUntil], [undefined, undefined, '2026-12-25', '2026-12-27']);
  const b = await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 2, allDay: '2026-12-31' } }); assert.equal(b.item.allDayUntil, '2027-01-02', 'moving a run of days keeps its length');
  const c = await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 3, starts: '2026-12-31T10:00:00Z' } }); assert.deepEqual([c.item.allDay, c.item.allDayUntil, c.item.starts], [undefined, undefined, '2026-12-31T10:00:00.000Z']);
});
test('one that was made and done before it was ever sent comes round again too', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-21T12:00:00Z') });
  try {
    const { core } = stage(), task = (data: object) => made(core, ada, { type: 'task', title: 'Tablets', data: { due: '2026-12-21', done: '2026-12-21T11:00:00Z', ...data } } as NewItem);
    assert.deepEqual((await task({ repeat: { every: 'day' } })).item.data, { due: '2026-12-22', repeat: { every: 'day', interval: 1 } }); const last = (await task({ repeat: { every: 'day', count: 1 } })).item; assert.equal(last.type === 'task' && last.data.done, '2026-12-21T11:00:00Z', 'the last of them is done with'); const once = (await task({})).item; assert.equal(once.type === 'task' && once.data.done, '2026-12-21T11:00:00Z');
  } finally { mock.timers.reset(); }
});
test('a repeating task that’s done comes round again on the same clock, and undo brings back the one that was due', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-31T12:00:00Z') });
  try {
    const { core } = stage(), { item } = await made(core, ada, { type: 'task', title: 'Rent', data: { due: '2027-01-31', repeat: { every: 'month' } } }), done = { done: '2027-01-31T12:00:00Z' };
    const a = await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, data: done } }); assert.deepEqual([(a.item.data as { due: string }).due, (a.item.data as { done?: string }).done], ['2027-02-28', undefined]);
    mock.timers.setTime(Date.parse('2027-02-28T12:00:00Z')); const b = await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 2, data: done } }); assert.equal((b.item.data as { due: string }).due, '2027-03-31', 'the 31st, not the 28th');
    assert.equal((await core.ok(ada, 'journal.undo', { params: { id: b.journal } })).item!.version, 4);
    const pills = await made(core, ada, { type: 'task', title: 'Pills', data: { due: '2027-03-27T08:00:00Z', repeat: { every: 'day' } } }); mock.timers.setTime(Date.parse('2027-03-27T09:00:00Z'));
    const p = await core.ok(ada, 'items.change', { params: { id: pills.item.id }, body: { version: 1, data: { done: '2027-03-27T09:00:00Z' } } }); assert.equal((p.item.data as { due: string }).due, '2027-03-28T07:00:00.000Z', 'eight o’clock on the wall, the day the clocks go forward');
  } finally { mock.timers.reset(); }
});

test('a shared space: who can see, who can edit, and how a change reads to everyone else', async () => {
  const { env, core } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit'], [tom, 'view']]);
  const { item } = await made(core, ada, { ...dinner, space: 'spc_home' }), get = async (a: Actor) => (await core.ok(a, 'items.get', { params: { id: item.id } })).item;
  assert.equal((await get(ada)).because, undefined, 'your own doing needs no telling'); assert.equal((await get(maya)).because?.title, 'Ada added this'); assert.equal((await get(maya)).space, 'spc_home');
  assert.equal(await code(core.ok(tom, 'items.change', { params: { id: item.id }, body: { version: 1, title: 'X' } })), 'not_allowed'); assert.equal(await code(made(core, tom, { ...dinner, space: 'spc_home' })), 'not_allowed');
  const stranger = { ...tom, account: 'acc_else' }; assert.equal(await code(core.ok(stranger, 'items.get', { params: { id: item.id } })), 'not_found'); assert.equal(await code(core.ok(stranger, 'items.list', { query: { space: 'spc_home' } })), 'not_found'); assert.equal(await code(made(core, stranger, { ...dinner, space: 'spc_home' })), 'not_allowed');
  const b = await core.ok(maya, 'items.change', { params: { id: item.id }, body: { version: 1, title: 'Supper' } }), told = (await core.ok(tom, 'journal.list')).entries[0]!; assert.deepEqual([told.by, told.who, told.say, told.undo], ['member', 'Maya', 'Renamed “Dinner” to “Supper”', 'cannot']);
  assert.equal(await code(core.ok(tom, 'journal.undo', { params: { id: b.journal } })), 'cannot'); assert.equal((await core.ok(ada, 'journal.undo', { params: { id: b.journal } })).item!.title, 'Dinner');
});
test('what somebody shares of their own can’t be put back by anyone else, and its own page offers that no more than Changes does', async () => {
  const { env, core } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit']]); await shared(env, 'spc_club', 'Club', [[ada, 'owner'], [maya, 'edit']]); const { item } = await made(core, ada, dinner), says = async (a: Actor) => { const { because } = (await core.ok(a, 'items.get', { params: { id: item.id } })).item; return [because?.title, because?.undo, (await core.ok(a, 'journal.list')).entries.find((e) => e.id === because?.journal)?.undo]; };
  await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, space: 'spc_home' } }); assert.deepEqual(await says(maya), ['Ada changed this', false, 'cannot']);
  // (a change to it where it is, or from one space of theirs to another, is anyone’s to put back)
  await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 2, title: 'Supper' } }); assert.deepEqual(await says(maya), ['Ada changed this', true, 'can']); await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 3, space: 'spc_club' } }); assert.deepEqual(await says(maya), ['Ada changed this', true, 'can']);
});
test('taking something out of a shared space tells the others it’s gone, and only its owner can bring it back', async () => {
  const { env, core } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit']]);
  const { item } = await made(core, ada, { ...dinner, space: 'spc_home' }), before = reach(await pull(core, maya)), hers = reach(await pull(core, ada));
  const m = await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, space: 'me' } });
  const now = await pull(core, maya, before); assert.deepEqual(now.spaces.map((s) => [s.space, s.items.length, s.gone]), [['spc_home', 0, [item.id]]]);
  const own = await pull(core, ada, hers); assert.deepEqual(own.spaces.flatMap((s) => s.gone), [], 'it moved: it isn’t gone for her'); assert.equal(own.spaces.flatMap((s) => s.items)[0]?.space, 'me');
  assert.equal(await code(core.ok(maya, 'journal.undo', { params: { id: m.journal } })), 'cannot'); assert.equal((await core.ok(ada, 'journal.undo', { params: { id: m.journal } })).item!.space, 'spc_home');
  assert.equal((await pull(core, maya, reach(now))).spaces.find((s) => s.space === 'spc_home')?.items[0]?.id, item.id);
});
test('catching up: only what changed, page after page, and nothing kept of a space you’re no longer in', async () => {
  const { env, core } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit']]);
  const big = 'x'.repeat(390000), n = 14; for (let i = 0; i < n; i++) await made(core, ada, { type: 'document', title: `Note ${i}`, data: { kind: 'note', body: big } }); await made(core, maya, { ...dinner, space: 'spc_home' });
  const got: Item[] = []; let since = '', turns = 0; for (;;) { const r = await pull(core, ada, since); for (const s of r.spaces) { got.push(...s.items); since = [...since.split(',').filter((x) => x && !x.startsWith(`${s.space}:`)), `${s.space}:${s.seq}`].join(); } turns++; if (!r.more) break; }
  assert.ok(turns > 1 && turns < 6, `${turns} pages`); assert.equal(new Set(got.map((i) => i.id)).size, n + 1); assert.equal(got.length, n + 1, 'nothing twice'); assert.deepEqual((await pull(core, ada, since)).spaces, []);
  await core.ok(ada, 'items.remove', { params: { id: got[0]!.id }, query: { version: 1 } }); assert.deepEqual((await pull(core, ada, since)).spaces.map((s) => [s.items, s.gone]), [[[], [got[0]!.id]]]);
  const theirs = reach(await pull(core, maya)); await core.ok(ada, 'spaces.leave', { params: { id: 'spc_home', account: maya.account } });
  const out = await pull(core, maya, theirs); assert.deepEqual(out.spaces, [{ space: 'spc_home', seq: 0, items: [], gone: [], reset: true }]);
  const ahead = await pull(core, ada, 'me:9999'); assert.equal(ahead.spaces[0]!.reset, true, 'a history shorter than the device remembers starts again'); assert.ok(ahead.spaces[0]!.items.length);
});
test('a token reads and writes only the kinds of thing it was given', async () => {
  const { core } = stage(), key: Actor = { ...ada, via: 'token', scopes: ['items:read', 'notes:read', 'items:write'] };
  await made(core, ada, dinner); const { item: bill } = await made(core, ada, { type: 'money', title: 'Water', data: { kind: 'bill', amount: -4210, currency: 'GBP' } }), { item: friend } = await made(core, ada, { type: 'person', title: 'Tom', data: {} });
  assert.deepEqual((await core.ok(key, 'items.list')).items.map((i) => i.type), ['event']); assert.equal(await code(core.ok(key, 'items.get', { params: { id: bill.id } })), 'not_found'); assert.equal(await code(core.ok(key, 'items.change', { params: { id: friend.id }, body: { version: 1, title: 'X' } })), 'not_found');
  assert.equal(await code(made(core, key, { type: 'money', title: 'Fake', data: { kind: 'bill', amount: 1, currency: 'GBP' } })), 'not_allowed'); const own = await made(core, key, dinner); assert.equal((await core.ok(ada, 'items.get', { params: { id: own.item.id } })).item.because?.by, 'token');
});

test('sealing a note leaves nothing readable behind, here or in the history', async () => {
  const { env, core, db } = stage(), { item, journal } = await made(core, ada, { type: 'document', title: 'Biopsy results', data: { kind: 'note', body: '<p>Call Dr Okafor</p>' } });
  await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, title: 'Biopsy, second opinion' }, key: 'k1' });
  await core.ok(ada, 'plans.make', { body: { title: 'File it', steps: [{ id: 'a', do: 'change', say: 'Rename Biopsy', target: item.id, patch: { version: 2, title: 'Biopsy done' } }] } });
  const s = await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 2, title: 'Biopsy', data: { sealed: 'Y2lwaGVy' } } }); assert.equal(s.item.title, 'Sealed note'); assert.equal(s.item.sealed, true); assert.deepEqual(s.item.data, { kind: 'note', sealed: 'Y2lwaGVy' });
  for (const t of ['items', 'journal', 'plans', 'once', 'outbox', 'found', 'links']) { const { results } = await db.prepare(`SELECT * FROM ${t}`).all(); assert.doesNotMatch(JSON.stringify(results), /biopsy|okafor/i, t); }
  assert.equal(await code(core.ok(ada, 'journal.undo', { params: { id: journal } })), 'cannot'); assert.equal(await code(core.ok(ada, 'journal.undo', { params: { id: s.journal } })), 'cannot');
  await shared(env, 'spc_home', 'Household', [[ada, 'owner']]); assert.equal(await code(core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 3, space: 'spc_home' } })), 'cannot');
  assert.equal(await code(core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 3, data: { body: 'plain' } } })), 'bad_request'); assert.equal(await code(made(core, ada, { type: 'document', title: 'x', sealed: true, data: { kind: 'note', body: 'plain' } })), 'bad_request');
});
test('notes, lists and files need a permission of their own: with events and tasks alone they aren’t there at all', async () => {
  const { core } = stage(), as = (via: 'app' | 'token', ...scopes: string[]) => ({ ...ada, via, scopes }) as Actor, note = (await made(core, ada, { type: 'document', title: 'Lantern plans', data: { kind: 'note', body: 'the lantern' } })).item, event = (await made(core, ada, { ...dinner, title: 'Lantern dinner' })).item;
  for (const via of ['app', 'token'] as const) for (const [scope, sees, not] of [['items:read', event, note], ['notes:read', note, event]] as const) {
    const a = as(via, scope); assert.equal(await code(core.ok(a, 'items.get', { params: { id: not.id } })), 'not_found'); assert.equal((await core.ok(a, 'items.get', { params: { id: sees.id } })).item.title, sees.title);
    assert.deepEqual((await core.ok(a, 'items.list', { query: {} as never })).items.map((i) => i.id), [sees.id], `${via} ${scope}`); assert.deepEqual((await core.ok(a, 'search', { query: { q: 'lantern' } as never })).results.map((r) => r.id), [sees.id]);
  }
  // (a personal token that may write but not read them writes as it always did)
  assert.equal((await core.ok(as('token', 'items:write'), 'items.make', { body: { type: 'document', title: 'From the phone', data: { kind: 'note', body: 'x' } } })).item.title, 'From the phone');
});
test('an app or a key can’t say what a sealed note holds or who someone is, and whatever it may do can be put back', async () => {
  const env = envWith(), core = tester('core', handlers, env), note = (sealed?: string) => add(env, ada, { type: 'document', title: 'Diary', data: { kind: 'note', ...(sealed ? { sealed } : { body: '<p>Ten years of it</p>' }) } }), words = await note(), shut = await note('AQAAAAE'), nan = await add(env, ada, { type: 'person', title: 'Nan Green', data: { kind: 'person', emails: [], phones: ['07700 900123'], same: ['per_nan2'] } }), said = async (id: string) => (await core.ok(ada, 'items.get', { params: { id } })).item;
  for (const via of ['app', 'token'] as const) {
    const app = { ...ada, via, scopes: ['items:read', 'notes:read', 'items:write', 'people:read'] } as typeof ada, change = async (id: string, data: object) => { const r = await core.call(app, 'items.change', { params: { id }, body: { version: (await said(id)).version, data } } as never); return r.ok ? 'fine' : `${r.error.code} ${r.error.field}`; }, make = async (body: object) => { const r = await core.call(app, 'items.make', { body } as never); return r.ok ? 'fine' : r.error.code; };
    for (const [id, data] of [[words.id, { sealed: 'AAAA' }], [shut.id, { sealed: 'AfQkoAA' }], [shut.id, { sealed: null, body: 'Open' }], [shut.id, { sealed: null }]] as const) assert.equal(await change(id, data), 'cannot data.sealed', JSON.stringify(data));
    for (const [data, field] of [[{ account: 'acc_tom' }, 'account'], [{ same: null }, 'same'], [{ same: ['per_nan2', 'per_tom'] }, 'same']] as const) assert.equal(await change(nan.id, data), `cannot data.${field}`);
    assert.equal(await make({ type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: 'AAAA' } }), 'cannot'); assert.equal(await make({ type: 'person', title: 'Nan', data: { account: 'acc_tom' } }), 'cannot'); assert.equal(await make({ type: 'person', title: 'Nan', data: {} }), 'fine');
    assert.deepEqual([(await said(words.id)).data, (await said(shut.id)).data, (await said(nan.id)).data], [words.data, shut.data, nan.data]);
    // (anything else is like any change: a new number for Nan, the note's words, and taking either note away)
    assert.equal(await change(nan.id, { phones: ['07700 900456'] }), 'fine'); assert.equal(await change(nan.id, { phones: ['07700 900123'] }), 'fine');
    for (const x of [words, shut]) { const r = await core.ok(app, 'items.remove', { params: { id: x.id }, query: { version: (await said(x.id)).version } }); await core.ok(ada, 'journal.undo', { params: { id: r.journal } }); assert.deepEqual((await said(x.id)).data, x.data); }
  }
  assert.equal((await core.ok(ada, 'items.change', { params: { id: nan.id }, body: { version: (await said(nan.id)).version, data: { account: 'acc_tom' } } })).item.type, 'person', 'and the person themselves still can');
});
test('answers to a vote are each person’s own', async () => {
  const { env, core } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit'], [tom, 'view']]);
  const options = [{ id: 'a', starts: '2026-12-28T19:00:00Z', yes: ['acc_tom'] }, { id: 'b', starts: '2026-12-29T19:00:00Z', ends: '2026-12-29T21:00:00Z' }], { item } = await made(core, ada, { type: 'event', title: 'Film', space: 'spc_home', data: { poll: { options } } });
  const yes = (i: Item) => (i.data as { poll: { options: { yes: string[] }[] } }).poll.options.map((o) => o.yes); assert.deepEqual(yes(item), [[], []], 'nobody answers for anyone else');
  await Promise.all([ada, maya, tom].map((a) => core.ok(a, 'items.vote', { params: { id: item.id }, body: { option: 'b', yes: true } }))); const now = (await core.ok(ada, 'items.get', { params: { id: item.id } })).item; assert.deepEqual(yes(now)[1]!.sort(), ['acc_ada', 'acc_maya', 'acc_tom']);
  const e = await core.ok(maya, 'items.change', { params: { id: item.id }, body: { version: now.version, data: { poll: { options: [options[0], { ...options[1], yes: [] }] } } } }); assert.equal(yes(e.item)[1]!.length, 3);
  assert.equal(await code(core.ok(tom, 'items.settle', { params: { id: item.id }, body: { option: 'b', version: e.item.version } })), 'not_allowed');
  const r = await core.call(ada, 'items.settle', { params: { id: item.id }, body: { option: 'b', version: e.item.version } }); assert.ok(r.ok); const { item: set } = r.body as { item: Item }; assert.deepEqual([set.starts, set.ends], ['2026-12-29T19:00:00.000Z', '2026-12-29T21:00:00.000Z']); assert.deepEqual(r.tell?.map((t) => t.account).sort(), ['acc_maya', 'acc_tom']);
  assert.equal(await code(core.ok(tom, 'items.vote', { params: { id: item.id }, body: { option: 'a', yes: true } })), 'already_done');
});
test('lists come in pages, newest change first, and by link, type and time', async () => {
  const { env, core } = stage(), place = await add(env, ada, { type: 'place', title: 'Lewes station', data: { lat: 50.87, lon: 0.01 } }, {}, 1000), all: Item[] = []; for (let i = 0; i < 7; i++) all.push(await add(env, ada, { ...dinner, title: `Day ${i}`, starts: `2026-12-2${i}T19:00:00Z`, ends: undefined, links: i === 3 ? [place.id] : [] } as NewItem, {}, 2000 + i));
  const got: string[] = []; let cursor: string | undefined; do { const r = await core.ok(ada, 'items.list', { query: { limit: 3, ...(cursor ? { cursor } : {}) } }); got.push(...r.items.map((i) => i.title)); cursor = r.next ?? undefined; } while (cursor); assert.deepEqual(got, ['Day 6', 'Day 5', 'Day 4', 'Day 3', 'Day 2', 'Day 1', 'Day 0', 'Lewes station']);
  assert.deepEqual((await core.ok(ada, 'items.list', { query: { link: place.id } })).items.map((i) => i.title), ['Day 3']); assert.deepEqual((await core.ok(ada, 'items.list', { query: { link: all[3]!.id } })).items.map((i) => i.title), ['Lewes station']);
  assert.deepEqual((await core.ok(ada, 'items.list', { query: { type: 'event', from: '2026-12-22T00:00:00Z', to: '2026-12-24T00:00:00Z' } })).items.map((i) => i.title), ['Day 3', 'Day 2']); const got3 = await online(() => undefined, () => core.ok(ada, 'items.get', { params: { id: all[3]!.id } })); assert.deepEqual([got3.linked.map((l) => l.title), got3.weather], [['Lewes station'], null], 'and a forecast that’s down is no reason not to show it');
});
test('a folder with something in it isn’t removed', async () => {
  const { core } = stage(), { item: folder } = await made(core, ada, { type: 'document', title: 'Trips', data: { kind: 'folder' } }), { item: note } = await made(core, ada, { type: 'document', title: 'Packing', data: { kind: 'note', folder: folder.id } });
  assert.equal(await code(core.ok(ada, 'items.remove', { params: { id: folder.id }, query: { version: 1 } })), 'cannot'); await core.ok(ada, 'items.remove', { params: { id: note.id }, query: { version: 1 } }); assert.equal(await code(core.ok(ada, 'items.remove', { params: { id: folder.id }, query: { version: 1 } })), 'ok');
});
test('the words of an item are found while it’s here, where it is', async () => {
  const { env, core, db } = stage(), words = async (q: string) => (await db.prepare('SELECT f.space, i.title FROM found f JOIN items i ON i.n = f.rowid WHERE found MATCH ?1').bind(q).all<{ space: string; title: string }>()).results.map((r) => `${r.space} ${r.title}`);
  await shared(env, 'spc_home', 'Household', [[ada, 'owner']]); const { item } = await made(core, ada, { type: 'document', title: 'Café list', data: { kind: 'note', body: '<p>Marmalade</p>' } }); assert.deepEqual(await words('marmalade'), ['acc_ada Café list']); assert.deepEqual(await words('cafe'), ['acc_ada Café list']);
  await core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: 1, space: 'spc_home', data: { body: '<p>Honey</p>' } } }); assert.deepEqual(await words('marmalade'), []); assert.deepEqual(await words('honey'), ['spc_home Café list']); await core.ok(ada, 'items.remove', { params: { id: item.id }, query: { version: 2 } }); assert.deepEqual(await words('honey'), []);
});
test('nothing is put back into a space you can no longer change', async () => {
  const { env, core, db } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit']]); const { item } = await made(core, maya, { ...dinner, space: 'spc_home' } as NewItem);
  const { journal } = await core.ok(maya, 'items.change', { params: { id: item.id }, body: { version: 1, space: 'me' } }); await db.prepare("UPDATE members SET role = 'view' WHERE account = 'acc_maya'").run();
  assert.equal(await code(core.ok(maya, 'journal.undo', { params: { id: journal } })), 'cannot'); assert.equal((await core.ok(maya, 'items.get', { params: { id: item.id } })).item.space, 'me');
  await db.prepare("UPDATE members SET role = 'edit' WHERE account = 'acc_maya'").run(); await core.ok(maya, 'journal.undo', { params: { id: journal } }); assert.equal((await core.ok(maya, 'items.get', { params: { id: item.id } })).item.space, 'spc_home');
});
