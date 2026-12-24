// Whether the first generation was ever here, told from names alone; what's put aside so that Ask starts empty; and what goes in the end, and when.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { aside, held, sweep } from '../src/left/aside.ts'; import { looks, type Left } from '../src/left/find.ts'; import { markOf } from '../src/left/read.ts'; import { notesIn, type Notes } from '../src/left/state.ts';
import { DAY, MAYA, TOM, change, device, its, letter, half, posted, type World } from './left-world.ts';

let w: World, notes: Notes; beforeEach(() => { w = device(); notes = notesIn(); });
const names = () => [...w.idb.bases.keys()].sort(), hive = async () => {
  await w.put('ifl:hive:history:v1', 'threads', { key: 'a', scope: 's', data: 'one' }, undefined, { keyPath: 'key', index: 'scope' }); await w.put('ifl:hive:history:v1', 'threads', { key: 'b', scope: 's', data: 'two' });
  await w.put('ifl:hive:resume:v1', 'key', await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), 'device'); await w.put('ifl:hive:prompt:v1', 'states', { key: 'p', state: 'big' }, undefined, { keyPath: 'key' }); w.small.setItem('ifl:hive:memory:1:x', 'mine'); w.small.setItem('ifl:hive:model', 'compact');
};
const rows = (n: string, s: string) => [...w.idb.bases.get(n)?.stores.get(s)?.rows.values() ?? []].map((r) => r.value);

test('looking makes no database, and someone who never had the first InFlite here has nothing', async () => {
  assert.equal(await looks(), null); w.small.setItem('theme', 'dark'); w.caches.add('inflite2-abc'); await w.put('inflite2', 'items', 1, 'a'); assert.equal(await looks(), null);
  // (two names are InFlite 2's as well: by themselves they say nothing)
  await w.put('inflight', 'kv', [], 'outbox:x'); await hive(); assert.equal(await looks(), null);
  w.small.setItem('wx:places', '[]'); w.caches.add('roof-mail-2.34.3'); const l = (await looks())!; assert.deepEqual([l.keys, l.caches, l.stores.includes('inflight')], [['wx:places'], ['roof-mail-2.34.3'], true]);
});
test('a browser that can’t list databases: each name is tried, and none’s made by trying', async () => {
  await its(MAYA, [half('Paint')]); const full = await looks(), had = names(); w.idb.databases = undefined; assert.deepEqual(await looks(), full); assert.deepEqual(names(), had); assert.ok(w.idb.opened.includes('mail-outbox'));
  const none = device(); none.idb.databases = undefined; assert.equal(await looks(), null); assert.equal(none.idb.bases.size, 0);
});

test('Hive’s put aside, and Ask starts empty, with its model', async () => {
  w.small.setItem('ifl-build:today', '1'); await hive();
  // one that can't be opened is tried again, and what someone has Ask remember in the meantime is Ask's
  w.idb.stuck.add('ifl:hive:history:v1'); assert.equal(await aside(notes, false), false); assert.equal(w.small.getItem('ifl:hive:memory:1:x'), null); w.small.setItem('ifl:hive:memory:1:y', 'new'); w.idb.stuck.clear();
  assert.equal(await aside(notes, false), true); assert.equal(w.small.getItem('ifl:hive:memory:1:y'), 'new');
  assert.deepEqual([rows('ifl:hive:history:v1', 'threads').length, rows('ifl:hive:resume:v1', 'key').length, rows('left-hive:history:v1', 'threads').length], [0, 0, 2]); assert.ok(rows('left-hive:resume:v1', 'key')[0] instanceof CryptoKey, 'what they’re locked with goes with them');
  assert.equal(rows('ifl:hive:prompt:v1', 'states').length, 1); assert.deepEqual([w.small.getItem('ifl:hive:memory:1:x'), w.small.getItem('left-hive:memory:1:x'), w.small.getItem('ifl:hive:model')], [null, 'mine', 'compact']);
  // what Ask keeps from then on is its own, and stays
  await w.put('ifl:hive:history:v1', 'threads', { key: 'c', scope: 's', data: 'new' }); assert.equal(await aside(notes, false), true); assert.equal(rows('ifl:hive:history:v1', 'threads').length, 1);
});
test('at the address InFlite 2 had first, Ask’s conversations are its own and nothing’s moved', async () => { w.small.setItem('wx:places', '[]'); await hive(); assert.equal(await aside(notesIn('other'), true), true); assert.equal(rows('ifl:hive:history:v1', 'threads').length, 2); assert.equal((await held(notes, true))('inflight'), false); });

test('signing out doesn’t delete Chat’s before it’s across, nor Hive’s before it’s aside', async () => {
  const none = await held(notes, false); assert.equal(none('inflight'), false); w.small.setItem('ifl-build:chats', '1'); await hive(); await w.put('inflight', 'kv', [{ id: 'm1' }], `outbox:${MAYA}`);
  let h = await held(notes, false); assert.deepEqual([h('inflight'), h('inflight-lock'), h('ifl:hive:history:v1')], [true, true, true]);
  await notes.set('aside', true); await notes.set('chats', ['m1']); h = await held(notes, false); assert.deepEqual([h('inflight'), h('ifl:hive:history:v1')], [false, false]);
  await w.put('inflight', 'kv', [{ id: 'm2' }], `outbox:${TOM}`); assert.equal((await held(notes, false))('inflight'), true, 'Tom’s isn’t across because Maya’s is');
  await w.put('inflight', 'kv', [], `outbox:${TOM}`); await w.put('inflight', 'kv', [{ id: 'm3' }], `outbox:${MAYA}`); assert.equal((await held(notes, false))('inflight'), true, 'nor is what she’s written there since');
});

const over = { found: 1, sent: 1, kept: 0, waiting: 0, mark: '', looked: 0, open: 0, unread: 0 }, day = 1e12, go = async (now: number, settled = true, left?: Left) => sweep({ left: left ?? (await looks())!, notes, now, settled: async () => settled });
/** All of Maya's done, as sending leaves it: `mark` is of what was here then. */
const isDone = async (more: object = {}) => notes.set(`done ${MAYA}`, { ...over, at: day, mark: await markOf(MAYA, (await looks())!), ...more });
async function used() { await its(MAYA, [half('Paint')]); await posted(w, letter('a', MAYA)); await w.put('fitness', 'files', '{}', 'me:sums'); w.small.setItem('fitness:units', '1'); w.small.setItem('left-hive:memory:1:x', 'm'); w.small.setItem('theme', 'dark'); w.caches.add('today-app-4'); await notes.set('since', day); await notes.set(`${MAYA} message a`, { is: 'draft', say: 'old.pdf couldn’t come with it.' }); await notes.set('accounts', [MAYA]); await isDone(); }
test('nothing deleted at 29 days, or before it’s settled', async () => {
  await used(); const had = names(); assert.deepEqual(await go(day + 29 * DAY), []); assert.deepEqual(await go(day + 31 * DAY, false), []); await isDone({ open: 1 }); assert.deepEqual(await go(day + 31 * DAY), [], 'nobody’s looked at what couldn’t be saved'); assert.deepEqual(names(), had);
  await isDone(); await go(day + 30 * DAY); assert.deepEqual(names(), ['inflite2-left']); assert.deepEqual(Object.keys(w.small), ['theme']); assert.equal(w.caches.size, 0); assert.equal(await looks(), null); assert.equal(await notes.get(`${MAYA} message a`), undefined, 'nor what was noted of each');
});
test('another person’s wait for them, or a year', async () => {
  await used(); await its(TOM, [half('Tom’s')]); await posted(w, letter('t', TOM)); await go(day + 40 * DAY); assert.deepEqual(names(), ['fitness', `ifl:offline:v1:${TOM}`, 'inflite2-left', 'mail-outbox']); assert.equal(rows('mail-outbox', 'outbox').length, 1);
  await go(day + 364 * DAY); assert.ok(names().includes(`ifl:offline:v1:${TOM}`)); await go(day + 365 * DAY); assert.deepEqual(names(), ['inflite2-left']);
});
test('a ride nobody’s saved, and another person’s changes, keep Fitness’s where it is', async () => {
  await used(); await w.put('fitness', 'files', {}, ['ride-in-progress', TOM]); await go(day + 40 * DAY); assert.ok(names().includes('fitness')); await go(day + 365 * DAY); assert.ok(!names().includes('fitness'));
});
test('a ride paused there since the last was dealt with, or more of the same one, keeps Fitness’s, and its 30 days aren’t the other’s', async () => {
  const ride = (start: number, n: number) => w.put('fitness', 'files', { ride: { start, s: { t: Array.from({ length: n }, (_, i) => i) } } }, ['ride-in-progress', MAYA]); await used(); await ride(1, 3); await isDone();
  for (const [start, n] of [[99, 3], [1, 4]] as const) { await ride(start, n); assert.deepEqual(await go(day + 40 * DAY), []); assert.ok(names().includes('fitness')); } await ride(1, 3); await go(day + 40 * DAY); assert.ok(!names().includes('fitness'));
});
test('something kept there since it was all done keeps it where it is, whoever has or hasn’t looked at it yet', async () => {
  await used(); await its(MAYA, [change('notes', 'Written since')]); assert.deepEqual(await go(day + 40 * DAY), []); assert.ok(names().includes(`ifl:offline:v1:${MAYA}`));
});
test('another person’s message in the small store waits for them too, though they’ve nothing else here', async () => {
  await used(); const theirs = JSON.stringify({ subject: 'Tom’s', to: [], text: 'Not sent yet', stamp: 's', at: 5 }); w.small.setItem(`mail:unsent:v1:${TOM}`, theirs); w.small.setItem('mail:unsent:v1', JSON.stringify({ v: 1, owner: MAYA, value: { subject: 'Hers', to: [], text: '' } })); await isDone(); w.small.setItem('mail:outbox:v1', JSON.stringify({ v: 1, owner: TOM, value: [{ key: 'k', at: 1, draft: { subject: 'And this', to: [], text: 'x' } }] })); await go(day + 40 * DAY);
  assert.equal(w.small.getItem(`mail:unsent:v1:${TOM}`), theirs); assert.ok(w.small.getItem('mail:outbox:v1')); assert.ok(!names().includes(`ifl:offline:v1:${MAYA}`), 'Maya’s own have gone'); assert.equal(w.small.getItem('mail:unsent:v1'), null); await go(day + 365 * DAY); assert.deepEqual(Object.keys(w.small), ['theme']);
});
test('places kept without signing in stay until someone’s said whether they’re theirs, or a year', async () => {
  await used(); w.small.setItem('wx:places', JSON.stringify([{ name: 'Leeds', lat: 53.8, lon: -1.55 }])); await go(day + 40 * DAY); assert.ok(w.small.getItem('wx:places')); assert.ok(!w.small.getItem('fitness:units')); await notes.set('places said', true); await isDone(); await go(day + 40 * DAY); assert.equal(w.small.getItem('wx:places'), null);
});
