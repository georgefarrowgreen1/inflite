// The Bin: whatever's removed can be found there for thirty days and put back as it was, only by those who may; and what's
// removed for good is gone from everywhere. The first of these do it all again on a real D1 and R2.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { background } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts'; import type { NewItem } from '@inflite/contract';
import { tidy } from '../src/leave.ts'; import { contentOf, emptied, remove } from '../src/store.ts'; import { DAY, code, stage, type Binned, type Stage } from './shelf-bin.ts'; import { ada, ctx, maya, tom } from './scene.ts';
const key = testActor({ account: ada.account, name: 'Ada', via: 'token', access: 'tok_1', scopes: ['items:read', 'notes:read', 'items:write'], fresh: false });
const soon = (days: number) => new Date(Date.now() + days * DAY).toISOString(), day = (days: number) => soon(days).slice(0, 10);

const LIFE: Record<string, (s: Stage) => Promise<void>> = {
  'a removed thing of every type is listed, and comes back as it was': async (s) => {
    const place = await s.put({ type: 'place', title: 'The hall', data: { lat: 50.9, lon: 0, saved: true } }), into = await s.folder('House'), list = await s.put({ type: 'document', title: 'Shopping', data: { kind: 'list', checks: [{ id: '1', text: 'Milk', done: false }] } });
    const all: [NewItem, string][] = [
      [{ type: 'event', title: 'Dinner', starts: soon(2), ends: soon(2.1), links: [place], data: { location: 'The Swan', alerts: [30], poll: { options: [{ id: 'a', starts: soon(2), yes: [] }, { id: 'b', starts: soon(3), yes: [] }] } } }, 'event'], [{ type: 'task', title: 'Oat milk', data: { list, due: day(1), repeat: { every: 'week' } } }, 'task'],
      [{ type: 'person', title: 'Plumber', data: { kind: 'business', emails: ['plumb@home.example'] } }, 'person'], [{ type: 'place', title: 'Station', data: { lat: 51, lon: 0 } }, 'place'], [{ type: 'activity', title: 'Long ride', starts: soon(1), data: { sport: 'ride', planned: true } }, 'activity'], [{ type: 'money', title: 'Water', data: { kind: 'bill', amount: 4200, currency: 'GBP', due: day(4) } }, 'money'],
      [{ type: 'trip', title: 'Whitby', allDay: day(5), allDayUntil: day(7), data: { parts: [], packing: list } }, 'trip'], [{ type: 'document', title: 'Plan', links: [place], data: { kind: 'note', body: '<p>Ring <b>Tom</b></p>', folder: into } }, 'note'], [{ type: 'document', title: 'Party', data: { kind: 'list', checks: [{ id: '1', text: 'Cups', done: true }] } }, 'list'],
      [{ type: 'document', title: 'Loop', data: { kind: 'route', distance: 48000 } }, 'route'], [{ type: 'document', title: 'Papers', data: { kind: 'folder', folder: into } }, 'file'], [{ type: 'document', title: '', data: { kind: 'note', body: '<p>No name</p>' } }, 'note'], [{ type: 'document', title: 'x', data: { kind: 'note', sealed: 'AAAA' } }, 'note'],
    ], ids: string[] = [], was = new Map<string, string>();
    for (const [i] of all) { const id = await s.put(i); ids.push(id); was.set(id, contentOf(await s.item(id))); } ids.push(await s.file('Lease.pdf', 'files/lease', { folder: into })); was.set(ids.at(-1)!, contentOf(await s.item(ids.at(-1)!)));
    for (const id of [...ids].reverse()) await s.remove(id, 1 + ids.indexOf(id) / 100); const got = await s.list(), row = (t: string) => got.items.find((i) => i.title === t)!;
    assert.deepEqual(got.items.map((i) => i.id), ids, 'the last one removed is first'); assert.equal(got.next, null); const kinds = [...all.map((x) => x[1]), 'file'];
    assert.deepEqual(got.kinds, ['note', 'list', 'file', 'route', 'event', 'task', 'person', 'place', 'activity', 'money', 'trip'].map((kind) => { const n = kinds.filter((k) => k === kind).length; return { kind, count: n, mine: n }; }));
    assert.deepEqual([row('Lease.pdf').folder, row('Plan').folder, row('Papers').folder, row('Oat milk').folder, row('Water').folder], ['House', 'House', 'House', 'Shopping', undefined], 'where each was'); assert.ok(row('Untitled')); const sealed = row('Sealed note'); assert.equal(sealed.sealed, true);
    assert.ok(got.items.every((i) => i.mine && i.who === undefined && i.inside === 0 && Date.parse(i.goes) - Date.parse(i.removed) === 30 * DAY)); assert.equal(row('Lease.pdf').detail, '7 bytes');
    for (const id of ids) { const r = await s.back(id); assert.deepEqual([r.count, r.folder, r.item.id, r.item.deleted], [1, true, id, undefined]); assert.equal(contentOf(await s.item(id)), was.get(id)); } assert.deepEqual((await s.list()).items, []); assert.deepEqual((await s.list()).kinds, []);
    assert.deepEqual(await s.shelf({ folder: into }), ['Lease.pdf', 'Papers', 'Plan']); assert.deepEqual((await s.core.ok(ada, 'search', { query: { q: 'ring tom' } })).results.map((r) => r.title), ['Plan'], 'and search finds it again'); assert.deepEqual((await s.core.ok(ada, 'items.list', { query: { link: list } })).items.map((i) => i.title).sort(), ['Oat milk', 'Whitby']);
  },
  'a folder comes back with what went with it, and not with what was removed before it': async (s) => {
    const top = await s.folder('Projects'), house = await s.folder('House', { folder: top }), deep = await s.folder('Boiler', { folder: house }), early = await s.note('Old quote', { folder: house }), quote = await s.note('Quote', { folder: house }), file = await s.file('Manual.pdf', 'files/manual', { folder: deep }); await s.note('Beside it', { folder: top });
    await s.remove(early, 7); const r = await s.remove(house, 2); assert.equal(r.count, 4); assert.deepEqual(await s.shelf({ folder: top }), ['Beside it']);
    const got = await s.list(); assert.deepEqual(got.items.map((i) => [i.title, i.inside, i.folder]), [['House', 3, 'Projects'], ['Old quote', 0, 'House']]); assert.deepEqual(got.kinds, [{ kind: 'note', count: 1, mine: 1 }, { kind: 'file', count: 1, mine: 1 }]);
    const back = await s.back(house); assert.deepEqual([back.count, back.folder, back.item.title], [4, true, 'House']); assert.deepEqual(await s.shelf({ folder: top }), ['Beside it', 'House']); assert.deepEqual(await s.shelf({ folder: house }), ['Boiler', 'Quote']); assert.deepEqual(await s.shelf({ folder: deep }), ['Manual.pdf']); assert.deepEqual(await s.names(), ['Old quote']); assert.ok(await s.has('files/manual'));
    // (and by itself, from what went with a folder)
    await s.remove(house, 1); const one = await s.back(file); assert.deepEqual([one.count, one.folder], [1, false]); assert.ok((await s.shelf()).includes('Manual.pdf')); const rest = await s.back(house); assert.equal(rest.count, 3); assert.deepEqual(await s.shelf({ folder: deep }), []); assert.deepEqual(await s.shelf({ folder: house }), ['Boiler', 'Quote']); assert.equal((await s.item(quote)).deleted, null);
  },
  'undone from the history, a folder brings everything with it too': async (s) => {
    const house = await s.folder('House'), a = await s.note('Quote', { folder: house }), r = await s.remove(house, 1), said = (await s.core.ok(ada, 'journal.list')).entries; assert.deepEqual(said.map((e) => e.say).slice(0, 1), ['Removed “House” and the one thing in it']); assert.equal(said.filter((e) => e.item === a).length, 1, 'said once, not once for each');
    await s.core.ok(ada, 'journal.undo', { params: { id: r.journal } }); assert.deepEqual(await s.shelf({ folder: house }), ['Quote']); assert.deepEqual(await s.names(), []); const [put] = (await s.core.ok(ada, 'journal.list')).entries; assert.equal(put!.say, 'Put back “House” and the one thing in it');
    // (and that undone takes it all away again, leaving nothing loose)
    await s.core.ok(ada, 'journal.undo', { params: { id: put!.id } }); assert.deepEqual(await s.shelf(), []); assert.deepEqual((await s.list()).items.map((i) => [i.title, i.inside]), [['House', 1]]); assert.equal((await s.back(house)).count, 2); assert.deepEqual(await s.shelf({ folder: house }), ['Quote']);
  },
  'where it was has gone: it lands in the Library, or with the to-dos, and says so': async (s) => {
    const house = await s.folder('House'), lease = await s.file('Lease.pdf', 'files/lease', { folder: house }), inner = await s.folder('Boiler', { folder: house }), list = await s.put({ type: 'document', title: 'Shopping', data: { kind: 'list' } }), milk = await s.put({ type: 'task', title: 'Milk', data: { list } });
    for (const [i, id] of [milk, inner, lease, list, house].entries()) await s.remove(id, 5 - i); assert.deepEqual((await s.list()).items.map((i) => i.folder), [undefined, undefined, 'House', 'House', 'Shopping']);
    for (const id of [lease, inner, milk]) assert.deepEqual([(await s.back(id)).folder, 'folder' in JSON.parse((await s.item(id)).data), 'list' in JSON.parse((await s.item(id)).data)], [false, false, false]); assert.deepEqual(await s.shelf(), ['Boiler', 'Lease.pdf']);
    assert.equal((await s.back(house)).folder, true); assert.deepEqual(await s.shelf({ folder: house }), [], 'it isn’t moved in again behind anyone’s back');
  },
  'removed for good leaves no words in the history, search or the store, and nothing brings it back': async (s) => {
    const W = 'heliotrope', house = await s.folder(`${W} house`), id = await s.file(`${W}.txt`, 'files/one', { folder: house }), stay = await s.file('Copy.txt', 'files/both'), other = await s.file(`${W} copy.txt`, 'files/both', { folder: house });
    const row = await s.item(id); await s.core.ok(ada, 'items.change', { params: { id }, body: { version: row.version, title: `${W} two.txt` } }); await s.env.FILES.put('files/before', 'x'); await s.db.batch([s.db.prepare("INSERT INTO stored (key, account, size, mime, made) VALUES ('files/before', 'acc_ada', 1, 'text/plain', 1)"), s.db.prepare("INSERT INTO versions (id, item, key, at) VALUES ('ver_1', ?1, 'files/before', 1)").bind(id), s.db.prepare("INSERT INTO inside (item, key, words) VALUES (?1, 'files/one', ?2)").bind(id, W)]);
    await s.core.ok(ada, 'items.pin', { params: { id }, body: { on: true } }); const plan = await s.core.ok(ada, 'plans.make', { body: { title: 'x', steps: [{ id: 'a', do: 'change', say: 'x', target: id, patch: { version: row.version + 1, title: `${W} three.txt` } }] }, key: 'k1' }); assert.ok(plan); const { journal } = await s.remove(house, 1);
    const said = async () => { const out: string[] = []; for (const { name } of await s.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'found_%'")) if (JSON.stringify(await s.all(`SELECT * FROM "${name}"`)).includes(W)) out.push(name); return out; }; assert.ok((await said()).includes('journal'));
    assert.equal((await s.good(house)).count, 3); assert.deepEqual(await said(), []); assert.deepEqual([await s.has('files/one'), await s.has('files/before'), await s.has('files/both')], [false, false, true], 'a copy somewhere else still opens'); assert.equal((await s.item(stay)).deleted, null); assert.deepEqual((await s.list()).items, []);
    for (const x of [house, id, other]) { assert.equal(await code(s.back(x)), 'not_found'); assert.equal(await code(s.good(x)), 'not_found'); } assert.equal(await code(s.core.ok(ada, 'journal.undo', { params: { id: journal } })), 'cannot'); const said2 = (await s.core.ok(ada, 'journal.list')).entries.map((e) => e.say); assert.ok(said2.includes('Removed something for good')); assert.ok(said2.includes('Added something that’s been removed for good'));
  },
  'after its thirty days it leaves no words either, whoever wrote in it, nor does what went before': async (s) => {
    const W = 'heliotrope', id = await s.note(`${W} one`, { space: 'spc_home', body: W }), old = await s.note(`${W} two`), stays = await s.note('Bins', { space: 'spc_home' }), early = await s.note('Fern', { space: 'spc_home' });
    await s.core.ok(maya, 'items.change', { params: { id }, body: { version: 1, title: `${W} three` } }); await s.core.ok(maya, 'plans.make', { body: { title: 'x', steps: [{ id: 'a', do: 'change', say: 'x', target: id, patch: { version: 2, title: `${W} four` } }] }, key: 'k1' });
    await s.remove(id, 31, maya); await s.remove(old, 31); await s.remove(early, 29); await s.db.prepare("UPDATE items SET title = '', links = '[]', data = ?2 WHERE id = ?1").bind(old, JSON.stringify(emptied('document').data)).run(); await tidy(s.env, ada.account, Date.now());
    const all = JSON.stringify([await s.all('SELECT say, why, before, after FROM journal'), await s.all('SELECT * FROM plans'), await s.all('SELECT * FROM once'), await s.all('SELECT * FROM items')]); assert.doesNotMatch(all, new RegExp(W)); for (const t of ['Bins', 'Fern']) assert.match(all, new RegExp(t)); assert.equal((await s.item(stays)).deleted, null);
    assert.deepEqual((await s.core.ok(maya, 'journal.list')).entries.map((e) => e.say).sort(), ['Added something that’s been removed for good', 'Added “Bins”', 'Added “Fern”', 'Changed something that’s been removed for good', 'Removed something for good', 'Removed “Fern”']);
  },
  'emptying takes nothing removed after the page was read, and nothing of anyone else’s': async (s) => {
    const house = await s.folder('House', { space: 'spc_home' }), mine = await s.note('Mine', { folder: house, space: 'spc_home' }), hers = await s.note('Hers', { folder: house, space: 'spc_home', who: maya }), alone = await s.note('Alone', { space: 'spc_home', who: maya }), old = await s.file('Old.txt', 'files/old'), late = await s.note('Late');
    await s.remove(house, 3); await s.remove(alone, 2, maya); await s.remove(old, 1); const page = await s.list(); assert.deepEqual(page.items.map((i) => [i.title, i.mine]), [['Old.txt', true], ['Alone', true], ['House', true]], 'whoever runs the space may, for any of it'); assert.deepEqual(page.kinds, [{ kind: 'note', count: 1, mine: 0 }, { kind: 'file', count: 2, mine: 2 }]);
    await s.remove(late); assert.equal((await s.empty(page.items[0]!.removed)).count, 2, 'as many as it said'); assert.deepEqual((await s.list()).items.map((i) => [i.title, i.who]), [['Late', undefined], ['Alone', 'Maya'], ['Hers', undefined]], 'what she’d put in it is there by itself, until its thirty days are up'); assert.equal(await s.has('files/old'), false); assert.deepEqual([(await s.item(mine)).title, (await s.item(hers)).title], ['', 'Hers']);
    assert.deepEqual([(await s.back(hers, maya)).folder, (await s.item(hers)).title], [false, 'Hers']); assert.equal((await s.empty(Date.now(), tom)).count, 0); assert.equal((await s.empty()).count, 1); assert.deepEqual(await s.names(), ['Alone']); assert.equal((await s.empty()).count, 0);
  },
  'a person’s own yes ends what going back had put there: it isn’t brought in again': async (s) => {
    const [a, b, c] = [await s.file('A.txt', 'files/a'), await s.file('B.txt', 'files/b'), await s.file('C.txt', 'files/c')]; await s.db.prepare("INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'files', 'copying', 1)").run();
    for (const [i, id] of [a, b, c].entries()) { await s.remove(id, 3 - i); await s.db.prepare("INSERT INTO carried (account, area, ref, item, kind, key, state, out, at) VALUES ('acc_ada', 'files', ?1, ?1, 'file', ?2, 'copied', 2, 1)").bind(id, `files/${'abc'[i]}`).run(); }
    await s.good(a); await s.empty((await s.item(b)).deleted!); assert.deepEqual(await s.all('SELECT key, out FROM carried ORDER BY key'), [{ key: 'files/a', out: null }, { key: 'files/b', out: null }, { key: 'files/c', out: 2 }]); assert.deepEqual([await s.has('files/a'), await s.has('files/b'), await s.has('files/c')], [false, false, true]);
  },
  'found by its name or what it says, whatever it went with, and a page at a time': async (s) => {
    const house = await s.folder('House'); await s.note('Café list', { folder: house, body: 'Marmalade &amp; tea' }); const all: string[] = []; for (let i = 0; i < 7; i++) all.push(await s.note(`Paper ${i}`, { body: i === 3 ? 'about the boiler' : 'x' })); const txt = await s.file('Notes.txt', 'files/n'); await s.db.prepare("INSERT INTO inside (item, key, words) VALUES (?1, 'files/n', 'rhubarb crumble')").bind(txt).run();
    await s.remove(txt, 10); for (const [i, id] of all.entries()) await s.remove(id, 9 - i); await s.remove(house, 1);
    for (const [q, want] of [['cafe', ['Café list']], ['MARM tea', ['Café list']], ['paper', ['Paper 6', 'Paper 5', 'Paper 4', 'Paper 3', 'Paper 2', 'Paper 1', 'Paper 0']], ['boil', ['Paper 3']], ['rhub', ['Notes.txt']], ['aper', []], ['!!', []], [' ', ['House', 'Paper 6', 'Paper 5', 'Paper 4', 'Paper 3', 'Paper 2', 'Paper 1', 'Paper 0', 'Notes.txt']]] as const) assert.deepEqual(await s.names({ q }), want, q);
    const within = (await s.list({ q: 'cafe' })).items[0]!; assert.deepEqual([within.folder, within.mine], ['House', true]); assert.deepEqual((await s.list({ q: 'cafe' })).kinds, [{ kind: 'note', count: 7, mine: 7 }, { kind: 'file', count: 2, mine: 2 }], 'the sorts are all there are, whatever was asked for');
    for (const query of [{}, { q: 'paper' }, { kind: 'note' }]) { const got: Binned[] = []; let cursor: string | undefined, pages = 0; do { const r = await s.list({ ...query, limit: 3, cursor }); assert.equal(r.kinds.length > 0, !cursor); got.push(...r.items); cursor = r.next ?? undefined; pages++; } while (cursor); assert.equal(pages, 3); assert.deepEqual(got.map((i) => i.title), await s.names(query)); }
    assert.deepEqual(await s.names({ kind: 'file' }), ['House', 'Notes.txt']); assert.deepEqual(await s.names({ kind: 'trip' }), []);
  },
};
for (const [name, run] of Object.entries(LIFE)) test(name, async () => run(await stage()));

test('after its thirty days nothing’s left of it, whatever it held and with no name', async () => {
  const s = await stage(), id = await s.put({ type: 'document', title: '', data: { kind: 'list', checks: [{ id: '1', text: 'Milk', done: false }] } }); await s.remove(id, 31); await tidy(s.env, ada.account, Date.now()); assert.equal((await s.item(id)).data, emptied('document').data);
});
test('what a source removed isn’t listed, nor what’s only left to say something’s gone, nor what’s had its thirty days', async () => {
  const s = await stage(), sys = background(ada, 'connector'), body = (o: object) => ({ body: { connector: 'google-calendar', items: [], ...o } });
  await s.core.ok(sys, 'item.apply', body({ items: ['a', 'b'].map((ref) => ({ type: 'event', ref, title: `Event ${ref}`, starts: soon(1), data: {} })) })); await s.core.ok(sys, 'item.apply', body({ gone: ['a'] })); assert.deepEqual(await s.names(), []); const [a] = await s.all<{ id: string }>("SELECT id FROM items WHERE ref = 'a'"); assert.equal(await code(s.back(a!.id)), 'not_found');
  const b = (await s.all<{ id: string }>("SELECT id FROM items WHERE ref = 'b'"))[0]!.id; await s.remove(b); assert.deepEqual(await s.names(), ['Event b']);
  // (its source has let go of it by now, so it's made there again)
  await s.db.prepare('DELETE FROM outbox').run(); await s.back(b); assert.deepEqual((await s.core.ok(sys, 'outbox.take', { body: { connector: 'google-calendar' } })).changes.map((c) => [c.did, c.item.title]), [['made', 'Event b']]);
  const note = await s.note('Over'); await s.remove(note, 30.01); assert.deepEqual(await s.names(), []); assert.equal(await code(s.back(note)), 'not_found'); await s.core.ok(sys, 'source.end', { body: { connector: 'google-calendar', keep: false } }); assert.deepEqual(await s.names(), []);
});
test('notes that also live in the older InFlite come back with their folder, and go there again if it’s let go of them', async () => {
  const s = await stage(), who = { ...ada, gen1: { id: 'g1', cookie: 'c' } }, house = await s.folder('House'), ids = await Promise.all(['One', 'Two'].map((title) => s.put({ type: 'document', title, data: { kind: 'note', folder: house } }, who, { source: 'gen1-notes', ref: `n-${title}` })));
  await s.db.prepare('DELETE FROM outbox').run(); await s.remove(house, 1, who); assert.equal((await s.all('SELECT * FROM outbox')).length, 2, 'it’s told of both'); await s.db.prepare('DELETE FROM outbox WHERE item = ?1').bind(ids[0]).run(); await s.back(house, who);
  assert.deepEqual([(await s.item(ids[0]!)).ref, (await s.item(ids[1]!)).ref], [null, 'n-Two'], 'one has gone from there, and the other never did'); assert.deepEqual((await s.core.ok(background(who, 'connector'), 'outbox.take', { body: { connector: 'gen1-notes' } })).changes.map((c) => [c.did, c.item.title]).sort(), [['changed', 'Two'], ['made', 'One']]);
});
test('removed for good before its source has heard: none of it waits to be sent, and a source that says no doesn’t bring it back', async () => {
  const s = await stage(), who = { ...ada, gen1: { id: 'g1', cookie: 'c' } }, sys = background(who, 'connector'), id = await s.put({ type: 'event', title: 'Heliotrope', starts: soon(1), data: { location: 'Heliotrope Road' } }, who, { source: 'gen1-calendar', ref: 'e1', chip: 'Home' }); await s.db.prepare('DELETE FROM outbox').run();
  await s.remove(id, 0, who); await s.good(id, who); const { changes } = await s.core.ok(sys, 'outbox.take', { body: { connector: 'gen1-calendar' } }); assert.deepEqual(changes.map((x) => [x.did, x.item.ref, x.before]), [['removed', 'e1', undefined]], 'it’s still told');
  await s.core.ok(sys, 'outbox.done', { body: { id: changes[0]!.id, ok: false, message: 'No.' } }); const r = await s.item(id); assert.deepEqual([r.deleted !== null, r.title, r.starts, r.ends, r.chip], [true, '', null, null, null]); assert.deepEqual(await s.names({}, who), []); assert.equal((await s.all('SELECT id FROM outbox')).length, 1, 'and is asked again');
});
test('who may see it, put it back and remove it for good', async () => {
  const s = await stage(), a = await s.note('Hers', { space: 'spc_home', who: maya }), b = await s.note('Ours', { space: 'spc_home' }), mine = await s.note('Secret'); await s.remove(a, 3); await s.remove(b, 2, maya); await s.remove(mine, 1);
  const rows = async (who = ada) => (await s.list({}, who)).items.map((i) => [i.title, i.who, i.mine, i.space]); assert.deepEqual(await rows(), [['Secret', undefined, true, 'me'], ['Ours', 'Maya', true, 'spc_home'], ['Hers', undefined, true, 'spc_home']]);
  assert.deepEqual(await rows(maya), [['Ours', undefined, false, 'spc_home'], ['Hers', 'Ada', true, 'spc_home']]); assert.deepEqual(await rows(tom), [['Ours', 'Maya', false, 'spc_home'], ['Hers', 'Ada', false, 'spc_home']]); assert.deepEqual((await s.list({}, maya)).kinds, [{ kind: 'note', count: 2, mine: 1 }]);
  assert.deepEqual([await code(s.back(b, tom)), await code(s.back(mine, maya)), await code(s.good(b, maya)), await code(s.good(b, tom)), await code(s.good(mine, tom))], ['not_allowed', 'not_found', 'not_allowed', 'not_allowed', 'not_found']);
  await s.good(a, maya); await s.back(b, maya); assert.deepEqual(await rows(), [['Secret', undefined, true, 'me']]); assert.equal(await code(s.back(b)), 'already_done');
  // (only what it's allowed to read, and never for good)
  const bill = await s.put({ type: 'money', title: 'Water', data: { kind: 'bill', amount: 1, currency: 'GBP' } }); await s.remove(bill, 1); assert.deepEqual(await s.names({}, key), ['Secret']); assert.equal(await code(s.back(bill, key)), 'not_found'); assert.deepEqual([await code(s.good(mine, key)), await code(s.empty(Date.now(), key))], ['not_allowed', 'not_allowed']); assert.equal((await s.back(mine, key)).item.title, 'Secret');
  const again = await s.note('By a key'); const { version } = await s.item(again); await s.core.ok(key, 'items.remove', { params: { id: again }, query: { version } }); assert.equal((await s.list()).items.find((i) => i.id === again)!.who, 'one of your apps');
});
test('someone who only added a folder’s contents loses nothing when its owner removes it for good', async () => {
  const s = await stage(), house = await s.folder('House', { space: 'spc_home', who: maya }), sub = await s.folder('Tom’s', { folder: house, space: 'spc_home' }), hers = await s.note('Hers', { folder: house, space: 'spc_home', who: maya }), deep = await s.note('Hers too', { folder: sub, space: 'spc_home', who: maya }); await s.remove(house, 1, maya);
  assert.equal((await s.good(house, maya)).count, 2); assert.deepEqual((await s.list({}, maya)).items.map((i) => [i.title, i.inside, i.who, i.mine]), [['Tom’s', 1, undefined, false]]); assert.deepEqual([(await s.item(hers)).title, (await s.item(deep)).title], ['', 'Hers too']); assert.equal((await s.good(sub)).count, 2);
});
test('removed and put back by two people at once: it’s back once, and nothing’s half done', async () => {
  const s = await stage(), house = await s.folder('House', { space: 'spc_home' }), a = await s.note('One', { folder: house, space: 'spc_home' }); await s.remove(house, 1); const batch = s.db.batch.bind(s.db); let first = true;
  s.db.batch = (async (all: D1PreparedStatement[]) => { if (first) { first = false; await s.back(house, maya); } return batch(all); }) as typeof s.db.batch; assert.equal(await code(s.back(house)), 'already_done'); assert.equal((await s.item(a)).version, 3);
  // (and put back while it's being removed for good: it stays)
  await s.remove(house, 1); first = true; assert.equal((await s.good(house)).count, 0); assert.deepEqual(await s.shelf({ folder: house }), ['One']); assert.equal((await s.item(a)).title, 'One');
});
test('removed one after the other in the same moment, as a plan does, each is by itself and comes back by itself', async () => {
  const s = await stage(), house = await s.folder('House'), note = await s.note('Quote', { folder: house }), c = ctx(s.env, ada, Date.now() - 5000), one = await remove(c, note, 1), two = await remove(c, house, 1); assert.equal((await s.item(note)).deleted, (await s.item(house)).deleted); assert.deepEqual((await s.list()).items.map((i) => [i.title, i.inside]).sort(), [['House', 0], ['Quote', 0]]);
  for (const { journal } of [two, one]) await s.core.ok(ada, 'journal.undo', { params: { id: journal } }); assert.deepEqual(await s.shelf({ folder: house }), ['Quote']);
});
test('an older removal can’t be undone over what was changed after it was put back', async () => {
  const s = await stage(), id = await s.note('Plan'), first = await s.remove(id, 2); await s.back(id); const { version } = await s.item(id); await s.core.ok(ada, 'items.change', { params: { id }, body: { version, title: 'Better plan' } }); const last = await s.remove(id, 1);
  await assert.rejects(s.core.ok(ada, 'journal.undo', { params: { id: first.journal } }), /cannot: It’s been put back and removed again since\./); await s.core.ok(ada, 'journal.undo', { params: { id: last.journal } }); assert.deepEqual(await s.shelf(), ['Better plan']);
});
test('a reminder whose time passed while it was in the Bin isn’t rung as it comes back, and those still to come are', async () => {
  const s = await stage(), now = Date.now(), at = (m: number) => new Date(now + m * 6e4).toISOString(), due = () => s.core.ok(background(ada, 'system'), 'day.alerts', { query: { from: at(-60), to: at(1) } }), rings = async () => (await due()).alerts.map((a) => a.title).sort();
  const dinner = await s.put({ type: 'event', title: 'Dinner', starts: at(10), data: { alerts: [30, 5] } }), bins = await s.put({ type: 'task', title: 'Bins out', data: { due: at(-20) } }), tea = await s.put({ type: 'task', title: 'Tea', data: { due: at(0) } }), was = await s.put({ type: 'task', title: 'Before', data: { due: at(-50) } }); assert.deepEqual(await rings(), ['Before', 'Bins out', 'Dinner', 'Tea']);
  const half = 30 / 1440; for (const id of [dinner, tea, was]) await s.remove(id, half); const { journal } = await s.remove(bins, half); assert.deepEqual(await rings(), []); await s.back(dinner); await s.back(was); await s.back(tea); await s.core.ok(ada, 'journal.undo', { params: { id: journal } });
  // (one from before it was removed was rung then, or is late for a reason of its own; and one that's only just due is still worth saying)
  assert.deepEqual(await rings(), ['Before', 'Tea']); assert.equal((await due()).next, at(5));
  const { version } = await s.item(dinner); await s.core.ok(ada, 'items.change', { params: { id: dinner }, body: { version, title: 'Supper' } }); assert.deepEqual(await rings(), ['Before', 'Tea'], 'nor by a change to it later');
});
test('a space that closes leaves what was in its Bin to whoever added it', async () => {
  const s = await stage(), a = await s.note('Ours', { space: 'spc_home', who: maya }), b = await s.put({ type: 'event', title: 'Dinner', space: 'spc_home', starts: soon(1), data: {} }), c = await s.note('Gone', { space: 'spc_home' }); await s.remove(a, 2); await s.remove(b, 1); await s.remove(c, 1); await s.good(c); await s.core.ok(ada, 'spaces.remove', { params: { id: 'spc_home' } });
  assert.deepEqual([await s.names(), await s.names({}, maya)], [['Dinner'], ['Ours']]); assert.equal((await s.back(a, maya)).item.space, 'me'); assert.deepEqual(await s.all("SELECT id FROM items WHERE space = 'spc_home' OR id = ?1", c), []); assert.deepEqual((await s.core.ok(maya, 'sync.pull', { query: { since: 'me:0' } })).spaces[0]!.items.map((i) => i.title), ['Ours']);
});
test('a big Bin is emptied whole', async () => {
  const s = await stage(), ids: string[] = []; for (let i = 0; i < 450; i++) ids.push(`itm_${i}`); const then = Date.now() - DAY; await s.db.prepare(`INSERT INTO items (id, type, title, space, owner, data, seq, created, updated, deleted, version) SELECT value, 'task', 'T ' || value, 'acc_ada', 'acc_ada', '{}', 1, 1, 1, ?2 - key, 2 FROM json_each(?1)`).bind(JSON.stringify(ids), then).run();
  assert.deepEqual((await s.list()).kinds, [{ kind: 'task', count: 450, mine: 450 }]); assert.equal((await s.empty()).count, 450); assert.deepEqual((await s.list()).items, []); assert.equal((await s.all("SELECT id FROM items WHERE title <> ''")).length, 0);
});
test('what’s in the Bin is looked up, never read through', async () => {
  const s = await stage(), seen: string[] = [], prepare = s.db.prepare.bind(s.db); s.db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof s.db.prepare; const house = await s.folder('House'); await s.note('One', { folder: house }); await s.remove(house); await s.list({ q: 'one' }); await s.list(); await s.back(house); await s.remove(house); await s.good(house); await s.empty(); await s.shelf();
  // (nobody has more than a hundred at the top, so what empties something may look through them)
  for (const sql of new Set(seen.filter((q) => /items i/.test(q) && !/DELETE FROM pins/.test(q)))) { const n = Math.max(0, ...[...sql.matchAll(/\?(\d+)/g)].map((m) => Number(m[1]))), plan = (await prepare(`EXPLAIN QUERY PLAN ${sql}`).bind(...Array.from({ length: n }, () => '[]')).all<{ detail: string }>()).results.map((r) => r.detail).join('\n'); assert.doesNotMatch(plan, /SCAN (i|f|p|j|items|journal|pins)\b/, `${sql}\n${plan}`); }
});
test('the main ones again on a real D1 and a real R2', async () => {
  for (const [name, run] of Object.entries(LIFE)) {
    const mf = new Miniflare(convertV4MiniflareOptions({ cf: false, workers: [{ name: 'core', modules: true, script: 'export default { fetch: () => new Response() }', compatibilityDate: '2026-10-01', d1Databases: { DB: 'core' }, r2Buckets: { FILES: 'files' } }] }));
    try {
      const DB = await mf.getD1Database('DB') as unknown as D1Database, FILES = await mf.getR2Bucket('FILES') as unknown as R2Bucket, dir = new URL('../migrations/', import.meta.url);
      for (const f of readdirSync(dir).sort()) for (const q of readFileSync(new URL(f, dir), 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (q.trim()) await DB.prepare(q).run();
      await run(await stage({ DB, FILES })).catch((e: Error) => { throw new Error(`${name}: ${e.message}`, { cause: e }); });
    } finally { await mf.dispose(); }
  }
});
test('a ride only Strava knows of is in nobody’s Bin but on their own screens', async () => {
  const s = await stage(), ride = (title: string) => s.put({ type: 'activity', title, starts: soon(-3), data: { sport: 'ride', planned: false } }), [secret, own] = [await ride('Kestrel loop'), await ride('Lane loop')], app = { ...key, scopes: ['items:read', 'items:write', 'rides:read'] } as typeof key;
  await s.db.prepare("INSERT INTO fit_sources (account, item, source, ref, said, at) VALUES ('acc_ada', ?1, 'strava', 'v', '{}', 1)").bind(secret).run(); await s.remove(secret); await s.remove(own);
  const seen = await s.list({}, app); assert.deepEqual([seen.items.map((i) => i.title), seen.kinds], [['Lane loop'], [{ kind: 'activity', count: 1, mine: 1 }]]); assert.deepEqual(await s.names({ q: 'kestrel' }, app), []); assert.deepEqual((await s.names()).sort(), ['Kestrel loop', 'Lane loop']);
});
