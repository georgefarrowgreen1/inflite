import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Brief, NewItem } from '@inflite/contract';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts';
import { libraryViews, expiry, spanName } from '../src/views/library.ts'; import { peopleViews } from '../src/views/people.ts'; import { searchViews, wordsFor } from '../src/views/search.ts';
import { addDays, dayAt, instantOn } from '../src/views/when.ts';
import { ada, add, addAll, alter, envWith, gen1, maya, shared, tom } from './scene.ts';
const core = (env: Env) => tester('core', { ...peopleViews, ...libraryViews, ...searchViews } as unknown as Handlers<'core', Env>, env);
const today = dayAt('Europe/London', Date.now()), soon = (n: number, t = '10:00') => new Date(instantOn('Europe/London', addDays(today, n), t)).toISOString();
const person = (title: string, data: Record<string, unknown> = {}): NewItem => ({ type: 'person', title, data }) as NewItem;
const row = (b: Brief) => [b.title, b.detail, b.end].filter(Boolean).join(' / '), names = async (env: Env, who: Actor = ada, q?: string) => (await core(env).ok(who, 'people.list', { query: q === undefined ? {} : { q } })).people.map((p) => p.name);

test('one person in three address books, a space and Chats is one row', async () => {
  const env = envWith({ GEN1: gen1({ '/api/pigeon/sync': { friends: [{ id: 'f1', name: 'Maya Okafor', handle: 'mayao' }, { id: 'f2', name: 'Tom Reyes', handle: 'tomr' }, { id: 'bad id!', name: 'x' }] } }) }), who: Actor = { ...ada, gen1: { id: 'g', cookie: 'c', bearer: 'b' } };
  await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [{ ...maya, name: 'Maya' }, 'edit']]);
  const main = await add(env, ada, person('Maya', { emails: ['maya@okafor.example'], account: maya.account })); await add(env, ada, person('Maya Okafor', { emails: ['Maya@Okafor.example'], phones: ['+44 7700 900123'] }), { source: 'google', ref: 'g1' }); await add(env, ada, person('Maya Okafor', { phones: ['07700 900 123'], birthday: '--03-02' }), { source: 'icloud', ref: 'i1' });
  const r = await core(env).ok(who, 'people.list'); assert.deepEqual(r.people.map((p) => [p.name, p.gen1, p.account]), [['Maya', 'f1', maya.account], ['Tom Reyes', 'f2', undefined]]);
  const g = await core(env).ok(who, 'people.get', { params: { id: main.id } }); if (g.person.type !== 'person') throw new Error(); assert.deepEqual(g.person.data.emails, ['maya@okafor.example']); assert.equal(g.person.data.phones.length, 1); assert.equal(g.birthday!.date.slice(5), '03-02'); assert.equal(g.person.version, 1);
  const t = await core(env).ok(who, 'people.get', { params: { id: 'per_gen1-f2' } }); assert.equal(t.person.title, 'Tom Reyes'); assert.equal(t.person.readonly, true); assert.equal(t.gen1, 'f2');
});
test('someone who’s just said yes in Chat has a page at once, not when the kept list of friends runs out', async () => {
  const friends = [{ id: 'f1', name: 'Maya Okafor', handle: 'mayao' }], env = envWith({ GEN1: gen1({ '/api/pigeon/sync': { friends } }) }), who: Actor = { ...ada, gen1: { id: 'g', cookie: 'c', bearer: 'b' } };
  assert.equal((await core(env).ok(who, 'people.list')).people.length, 1); friends.push({ id: 'f2', name: 'Tom Reyes', handle: 'tomr' });
  assert.equal((await core(env).ok(who, 'people.get', { params: { id: 'per_gen1-f2' } })).person.title, 'Tom Reyes'); assert.equal((await core(env).call(who, 'people.get', { params: { id: 'per_gen1-f3' } })).ok, false);
  friends.push({ id: 'f4', name: 'Nan', handle: 'nan' }); assert.equal((await core(env).ok(who, 'people.list')).people.length, 2); assert.equal((await core(env).ok(who, 'people.list', { query: { friends: 'new' } })).people.length, 3);
});
test('people who only share something stay apart', async () => {
  const env = envWith(); await addAll(env, ada, [person('Ada Okafor', { emails: ['family@okafor.example'], phones: ['020 7946 0000'] }), person('Maya Okafor', { emails: ['family@okafor.example'], phones: ['020 7946 0000'] }), person('Sam Hill'), person('Sam Hill'), person('Hill & Co', { kind: 'business', emails: ['sam@hill.example'] }), person('Hill', { emails: ['sam@hill.example'] })]);
  assert.deepEqual(await names(env), ['Ada Okafor', 'Hill', 'Hill & Co', 'Maya Okafor', 'Sam Hill', 'Sam Hill']);
});
test('looking someone up: by part of any name, without its accents, or by number', async () => {
  const env = envWith(); await addAll(env, ada, [person('Zoë Quinn', { phones: ['07700 900456'] }), person('Tom Reyes', { emails: ['treyes@post.example'] })]);
  for (const [q, n] of [['zoe', 'Zoë Quinn'], ['QUI', 'Zoë Quinn'], ['reyes to', 'Tom Reyes'], ['treyes', 'Tom Reyes'], ['900456', 'Zoë Quinn'], ['+44', undefined], ['oë', undefined]] as const) assert.deepEqual(await names(env, ada, q), n ? [n] : [], q);
});
test('joining two is kept, can be undone, and loses nothing', async () => {
  const env = envWith(), a = await add(env, ada, person('Nan')), b = await add(env, ada, person('Edith Hill', { phones: ['01273 555019'] }), { source: 'google', ref: 'g' }), c = core(env);
  const r = await c.ok(ada, 'people.join', { params: { id: a.id }, body: { with: b.id } }); assert.equal(r.item.id, a.id); assert.deepEqual(await names(env), ['Nan']); const g = await c.ok(ada, 'people.get', { params: { id: b.id } }); assert.equal(g.person.id, a.id, 'the other one’s address still leads to them'); assert.equal(g.person.type === 'person' && g.person.data.phones[0], '01273 555019');
  await assert.rejects(c.ok(ada, 'people.join', { params: { id: a.id }, body: { with: b.id } }), /already_done/); await assert.rejects(c.ok(maya, 'people.join', { params: { id: a.id }, body: { with: b.id } }), /not_found/);
  assert.equal((await env.DB.prepare('SELECT count(*) n FROM items WHERE deleted IS NULL').first<number>('n')), 2); await alter(env, ada, a.id, { version: r.item.version, data: { same: null } }); assert.deepEqual(await names(env), ['Edith Hill', 'Nan']);
  const shop = await add(env, ada, person('Shop', { kind: 'business' })); await assert.rejects(c.ok(ada, 'people.join', { params: { id: a.id }, body: { with: shop.id } }), /One of those is a business/);
});
test('a member of a shared space can be joined to a contact, and two accounts never', async () => {
  const env = envWith(), c = core(env); await shared(env, 'spc_club', 'Club', [[ada, 'owner'], [maya, 'edit'], [tom, 'edit']]); const m = await add(env, ada, person('Mum’s friend')); assert.deepEqual(await names(env), ['Maya', 'Mum’s friend', 'Tom']);
  assert.equal((await c.ok(ada, 'people.join', { params: { id: maya.account }, body: { with: m.id } })).item.id, m.id); assert.deepEqual(await names(env), ['Mum’s friend', 'Tom']); assert.equal((await c.ok(ada, 'people.get', { params: { id: maya.account } })).person.title, 'Mum’s friend');
  await assert.rejects(c.ok(ada, 'people.join', { params: { id: m.id }, body: { with: tom.account } }), /own InFlite account/);
});
test('one person: what’s coming, what you share, what’s been', async () => {
  const env = envWith(), c = core(env); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const m = await add(env, ada, person('Maya', { account: maya.account, birthday: `1986-${addDays(today, 3).slice(5)}` }));
  await add(env, ada, { type: 'event', title: 'Dinner', starts: soon(2, '19:00'), data: { people: [m.id] } }); await add(env, ada, { type: 'event', title: 'Choir', starts: soon(-13, '19:30'), data: { people: [m.id], repeat: { every: 'week' } } }); await add(env, ada, { type: 'event', title: 'Lunch', starts: soon(-5), data: { people: [m.id] } }); await add(env, ada, { type: 'activity', title: 'Sunday loop', starts: soon(-4), links: [m.id], data: { sport: 'ride', planned: false, distance: 48000 } });
  await add(env, ada, { type: 'trip', title: 'Lisbon trip', space: 'spc_home', data: { parts: [] } }); await add(env, maya, { type: 'document', title: 'Hers alone', data: { kind: 'note' } });
  const g = await c.ok(ada, 'people.get', { params: { id: m.id } }); assert.deepEqual(g.plans.map((p) => p.title), ['Choir', 'Dinner']); assert.match(g.plans[0]!.end!, /^Tomorrow, 19:30$/); assert.deepEqual(g.shared.map(row), ['Lisbon trip / Shared with Maya / Trip']); assert.deepEqual(g.activity.map((x) => x.title), ['Sunday loop', 'Lunch']); assert.equal(g.activity[0]!.detail, '48 km'); assert.equal(g.birthday!.date, addDays(today, 3)); assert.ok(g.birthday!.turns);
  const l = (await c.ok(ada, 'people.list')).people[0]!; assert.match(l.detail!, /^Birthday on /);
});
test('shared with you: what’s new, and what’s left', async () => {
  const env = envWith(), c = core(env); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const part = (id: string) => ({ id, kind: 'other' as const, title: id, starts: soon(9) });
  const trip = await add(env, ada, { type: 'trip', title: 'Lisbon trip', space: 'spc_home', data: { parts: [part('a')] } }); await alter(env, maya, trip.id, { version: 1, data: { parts: ['a', 'b', 'c', 'd', 'e'].map(part) } }, { by: 'member', title: 'Maya added two tickets', who: maya.name }, Date.now() - 36e5);
  const list = await add(env, ada, { type: 'document', title: 'Shopping', space: 'spc_home', data: { kind: 'list', checks: [{ id: '1', text: 'Milk', done: false }, { id: '2', text: 'Bread', done: true }] } }, {}, Date.now() - 7e6); for (const t of ['Lamp oil', 'Stamps']) await add(env, ada, { type: 'task', title: t, space: 'spc_home', data: { list: list.id } });
  assert.deepEqual((await c.ok(ada, 'people.list')).shared.map(row), ['Lisbon trip / Maya added two tickets / 5 items', 'Shopping / Milk, Lamp oil, Stamps / 3 left']); assert.deepEqual((await c.ok(tom, 'people.list')).shared, []);
});
test('the library as drawn', async () => {
  const env = envWith(), c = core(env); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const year = Number(today.slice(0, 4)) + (today.slice(5) > '01-20' ? 1 : 0); let t = Date.now(); const put = (i: NewItem, x = {}) => add(env, ada, i, x, t -= 60e3);
  await put({ type: 'trip', title: 'Lisbon trip', space: 'spc_home', data: { parts: [] } }); await put({ type: 'document', title: 'Packing list', data: { kind: 'note', checks: Array.from({ length: 14 }, (_, i) => ({ id: String(i), text: `Thing ${i}`, done: i < 8 })) } });
  await put({ type: 'document', title: 'Boiler warranty', data: { kind: 'file', expires: `${year}-03-20`, file: 'k', mime: 'application/pdf', size: 1000 } }, { file: true }); await put({ type: 'document', title: 'North Downs loop', data: { kind: 'route', distance: 48210, climb: 610 } });
  const f = await put({ type: 'document', title: 'Papers', data: { kind: 'folder' } }), n = await put({ type: 'document', title: '', data: { kind: 'note', body: '<p>Ring <b>Tom</b></p><p>second</p>', folder: f.id } }); await put({ type: 'document', title: 'x', sealed: true, data: { kind: 'note', sealed: 'AAAA' } });
  assert.deepEqual((await c.ok(ada, 'library.get')).items.map(row), ['Lisbon trip / Shared with Maya / Trip', 'Packing list / 8 of 14 done / Note', 'Boiler warranty / Expires in March / File', 'North Downs loop / 48 km, 610 m climbing / Route', 'Papers / 1 thing / Folder', 'Sealed note / Only your devices can open this / Note']);
  assert.deepEqual((await c.ok(ada, 'library.get', { query: { folder: f.id } })).items.map(row), ['Untitled / Ring Tom / Note']); assert.equal((await c.ok(ada, 'library.get', { query: { kind: 'note' } })).items.length, 3); assert.deepEqual((await c.ok(maya, 'library.get')).items.map((x) => x.title), ['Lisbon trip']); assert.equal((await c.ok(maya, 'library.get', { query: { folder: f.id } })).items.length, 0);
  const got: string[] = []; let cursor: string | undefined; do { const r = await c.ok(ada, 'library.get', { query: { limit: 2, cursor } }); got.push(...r.items.map((x) => x.id)); cursor = r.next ?? undefined; } while (cursor); assert.equal(got.length, 6); assert.equal(new Set(got).size, 6); assert.ok(!got.includes(n.id));
});
test('dates as the library says them', () => {
  const T = '2026-12-17'; for (const [d, s] of [['2026-12-17', 'Expires today'], ['2026-12-18', 'Expires tomorrow'], ['2026-12-20', 'Expires on Sunday'], ['2027-01-10', 'Expires on 10 January'], ['2027-03-20', 'Expires in March'], ['2028-03-20', 'Expires in March 2028'], ['2026-12-16', 'Expired yesterday'], ['2026-12-03', 'Expired on 3 December'], ['2026-04-03', 'Expired in April'], ['2025-04-03', 'Expired in April 2025']] as const) assert.equal(expiry(d, T), s);
  assert.equal(spanName('2026-12-18', '2026-12-20', T), '18 to 20 December'); assert.equal(spanName('2026-12-30', '2027-01-02', T), '30 December to 2 January');
});
test('finding things: names first, parts of words, never what’s sealed, removed or someone else’s', async () => {
  const env = envWith(), c = core(env); await addAll(env, ada, [{ type: 'event', title: 'Boiler service', starts: soon(3), data: {} }, { type: 'document', title: 'House', data: { kind: 'note', body: '<p>The boiler was fitted by <b>Hill & Co</b> in 2019</p>' } }, { type: 'person', title: 'Zoë', data: {} }, { type: 'document', title: 'boiler', sealed: true, data: { kind: 'note', sealed: 'AAAA' } }]); await add(env, maya, { type: 'task', title: 'Boiler', data: {} });
  const f = async (q: string, who: Actor = ada, o = {}) => (await c.ok(who, 'search', { query: { q, ...o } })).results.map((r) => r.title);
  assert.deepEqual(await f('boil'), ['Boiler service', 'House']); assert.deepEqual(await f('zoe'), ['Zoë']); assert.deepEqual(await f('boiler hill'), ['House']); assert.deepEqual(await f('boiler unicorn'), ['Boiler service', 'House'], 'nothing with every word, so anything with one'); assert.deepEqual(await f('boiler', ada, { type: 'event' }), ['Boiler service']); assert.deepEqual(await f('zoe', { ...ada, via: 'token', scopes: ['items:read'] }), []);
  assert.match((await c.ok(ada, 'search', { query: { q: 'fitted' } })).results[0]!.detail!, /boiler was fitted/); for (const q of ['"', 'title:x', 'a OR b', '* AND (', "'; DROP TABLE items", 'NEAR(boiler)', '😀', '-']) assert.ok(Array.isArray(await f(q)), q); assert.deepEqual(wordsFor('He said "Hi" hi*'), ['"he"*', '"said"*', '"hi"*']);
});
