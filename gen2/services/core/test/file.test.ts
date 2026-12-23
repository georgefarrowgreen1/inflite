// What a file brought: calendars and contacts chosen by hand. It only ever adds, it's one line of history, and one tap takes it all back.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { Found, Item } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ada, envWith, maya, shared } from './scene.ts';

const stage = () => {
  const env = envWith(), core = tester('core', handlers, env), live = background(ada, 'connector'), bring = async (items: Found[], batch = 'one') => { const { added, changed, removed } = await core.ok(live, 'item.apply', { body: { connector: 'file', items, batch } }); return [added, changed, removed]; };
  const list = async (type = 'event') => (await core.ok(ada, 'items.list', { query: { type, limit: 100 } })).items, told = async () => (await core.ok(ada, 'journal.list', { query: {} })).entries, undo = (id: string) => core.ok(ada, 'journal.undo', { params: { id } });
  const edit = (i: Item, body: object) => core.ok(ada, 'items.change', { params: { id: i.id }, body: { version: i.version, ...body } }), drop = (i: Item) => core.ok(ada, 'items.remove', { params: { id: i.id }, query: { version: i.version } }); return { env, core, bring, list, told, undo, edit, drop };
};
const day = (n: number, o: object = {}): Found => ({ type: 'event', ref: `r${n}`, title: `Match ${n}`, starts: `2027-01-${String(n).padStart(2, '0')}T14:00:00Z`, data: {}, from: 'Fixtures', ...o }) as Found, some = (n: number, from = 1) => Array.from({ length: n }, (_, i) => day(from + i));

test('the same file twice adds nothing', async () => {
  const { bring, list, told } = stage(); assert.deepEqual(await bring(some(3)), [3, 0, 0]); assert.deepEqual(await bring(some(3), 'two'), [0, 0, 0]);
  assert.equal((await list()).length, 3); assert.equal((await told()).length, 1, 'and nothing’s said of it');
});
test('a file in several parts is one line, that says how much has come so far', async () => {
  const { bring, told } = stage(); await bring(some(2)); assert.deepEqual((await told()).map((e) => [e.id, e.by, e.say, e.undo]), [['jrn_one', 'you', 'Added 2 events from “Fixtures”', 'can']]);
  await new Promise((r) => setTimeout(r, 5)); await bring(some(12, 3)); assert.deepEqual((await told()).map((e) => e.say), ['Added 14 events from “Fixtures”']);
});
test('undoing it takes back all of it, and only it; then the same file can be brought in again', async () => {
  const { bring, list, told, undo } = stage(); await bring(some(2), 'other'); await bring(some(2, 3)); await new Promise((r) => setTimeout(r, 5)); await bring(some(2, 5));
  const r = await undo('jrn_one'); assert.deepEqual([r.left, r.item], [[], null]); assert.deepEqual((await list()).map((i) => i.title).sort(), ['Match 1', 'Match 2']); assert.deepEqual((await told()).map((e) => [e.say, e.undo]).slice(0, 2), [['Took back 4 events from “Fixtures”', 'cannot'], ['Added 4 events from “Fixtures”', 'done']]);
  await assert.rejects(undo('jrn_one'), /already_done/); assert.deepEqual(await bring(some(4, 3), 'again'), [4, 0, 0]); await undo('jrn_again'); assert.equal((await list()).length, 2);
});
test('what’s been changed or shared since stays when the rest is taken back, and is named', async () => {
  const { env, bring, list, told, undo, edit } = stage(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); await bring(some(4)); const all = await list(), of = (t: string) => all.find((i) => i.title === t)!;
  await edit(of('Match 2'), { title: 'Match 2, away' }); await edit(of('Match 3'), { space: 'spc_home' }); const r = await undo('jrn_one'); assert.deepEqual(r.left, ['Match 2, away', 'Match 3']);
  assert.deepEqual((await list()).map((i) => i.title).sort(), ['Match 2, away', 'Match 3']); assert.equal((await told()).find((e) => /^Took/.test(e.say))!.say, 'Took back 2 events from “Fixtures”. 2 have been changed or shared since, so they stay as they are');
});
test('a newer copy of it adds what’s new, and leaves what’s here as it’s been left: changed, or removed', async () => {
  const { bring, list, edit, drop, told } = stage(); await bring(some(3)); const all = await list(), of = (t: string) => all.find((i) => i.title === t)!; await edit(of('Match 1'), { title: 'Final' }); await drop(of('Match 2')); const n = (await told()).length;
  assert.deepEqual(await bring([day(1, { data: { location: 'Lewes' } }), day(2), day(3, { data: { location: 'Hove' } }), day(4)], 'newer'), [1, 0, 0]); assert.deepEqual((await list()).map((i) => [i.title, i.type === 'event' && i.data.location]).sort(), [['Final', undefined], ['Match 3', undefined], ['Match 4', undefined]]); assert.equal((await told()).length, n + 1);
});
test('what’s gone for good can be brought in again, and taken back again; what’s in the Bin stays there', async () => {
  const { env, core, bring, list, drop, undo } = stage(); await bring([day(1), day(2, { links: ['r1'] }), day(3)]); for (const i of await list()) await drop(i); assert.deepEqual(await bring(some(3), 'binned'), [0, 0, 0]);
  const id = async (n: number) => (await env.DB.prepare('SELECT id FROM items WHERE ref = ?1').bind(`r${n}`).first<string>('id'))!; await core.ok(ada, 'bin.remove', { params: { id: await id(1) } }); await env.DB.prepare('UPDATE items SET deleted = ?2 WHERE id = ?1').bind(await id(2), Date.now() - 31 * 864e5).run();
  assert.deepEqual(await bring([day(1), day(2, { links: ['r1'] }), day(3)], 'again'), [2, 0, 0]); const all = (await list()).sort((a, b) => a.title < b.title ? -1 : 1); assert.deepEqual([all.map((i) => i.title), all[1]!.links], [['Match 1', 'Match 2'], [all[0]!.id]]); await undo('jrn_again'); assert.equal((await list()).length, 0);
});
test('they’re the person’s own: nothing’s sent anywhere, and a moved time keeps its tie', async () => {
  const { env, bring, list, edit } = stage(); await bring([day(1, { data: { repeat: { every: 'week', interval: 1 } } }), day(9, { links: ['r1'] })]); const [a, b] = (await list()).sort((x, y) => x.starts! < y.starts! ? -1 : 1); assert.deepEqual(b!.links, [a!.id]); assert.ok(!a!.readonly);
  await edit(a!, { title: 'Practice' }); assert.equal(await env.DB.prepare('SELECT count(*) AS n FROM outbox').first('n'), 0);
});
test('people say people, and one is one', async () => {
  const { bring, told } = stage(), who = (n: number): Found => ({ type: 'person', ref: `p${n}`, title: `Tom ${n}`, data: { kind: 'person', emails: [], phones: [] }, from: 'contacts' }); await bring([who(1)]); assert.equal((await told())[0]!.say, 'Added 1 person from “contacts”'); await bring([who(2)]); assert.equal((await told())[0]!.say, 'Added 2 people from “contacts”');
});
test('what a move from the older InFlite brought at once goes in the Bin, where a file’s would go for good', async () => {
  // (a line from before 2.1.3 has what it's about in the other column)
  for (const at_ of ['before', 'after']) {
    const { env, core, list, told, undo, edit } = stage(), at = Date.now() - 5000; for (const t of ['Mill', 'Weir', 'Hill']) await core.ok(ada, 'items.make', { body: { type: 'place', title: t, data: { lat: 50, lon: 0, saved: true } } });
    await env.DB.prepare('UPDATE items SET created = ?1').bind(at).run(); await env.DB.prepare(`INSERT INTO journal (id, account, at, did, by, who, say, ${at_}, space) VALUES ('jrn_move', ?1, ?2, 'said', 'you', 'Ada', 'Brought 3 places', ?3, ?1)`).bind(ada.account, at, JSON.stringify({ type: 'place', source: 'inflite' })).run();
    await edit((await list('place')).find((i) => i.title === 'Weir')!, { title: 'The weir' }); assert.deepEqual((await undo('jrn_move')).left, ['The weir']); assert.deepEqual((await list('place')).map((i) => i.title), ['The weir']); assert.equal((await told()).find((e) => /^Took/.test(e.say))!.say, 'Took back 2 places. They’re in the Bin for 30 days. One has been changed or shared since, so it stays as it is');
    const { items } = await core.ok(ada, 'bin.list'); assert.deepEqual(items.map((i) => i.title).sort(), ['Hill', 'Mill']); await core.ok(ada, 'bin.restore', { params: { id: items[0]!.id } }); assert.equal((await list('place')).length, 2);
  }
});
test('a file’s line, and a move’s, say what they’re about where the version before this doesn’t take them for a statement', async () => {
  const { env, bring, undo } = stage(), line = () => env.DB.prepare("SELECT before, after FROM journal WHERE id = 'jrn_one'").first<{ before: string; after: string | null }>(); await bring(some(2)); await bring(some(1, 3)); assert.deepEqual(await line(), { before: JSON.stringify({ type: 'event', source: 'file', n: 3, from: 'Fixtures' }), after: null }); await undo('jrn_one');
});
