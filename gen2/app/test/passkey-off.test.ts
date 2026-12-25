// Taking a passkey off, and signing out what used it: who that is, in which order, and what's said when some of it can't be done.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { CallFailed } from '@inflite/client';
import type { Way } from '../src/parts/getting-in.ts'; import { actSaid, named, takeOff, usersOf } from '../src/parts/passkey-off.ts';
const way = (id: string, o: Partial<Way> = {}): Way => ({ id, kind: 'device', name: id, created: '2026-12-01T09:00:00Z', used: '2026-12-02T09:00:00Z', here: false, ...o });
const ALL = [way('Phone', { here: true, passkey: 'k1' }), way('Laptop', { passkey: 'k1' }), way('Tablet', { passkey: 'k1' }), way('Television'), way('Work', { passkey: 'k2' }), way('k1', { kind: 'key' }), way('Planner', { kind: 'app' })], ids = (w: Way[]) => w.map((x) => x.id);
/** InFlite, with what it's asked in order. */
function there(o: { all?: Way[]; no?: Record<string, CallFailed>; list?: CallFailed } = {}) { const asked: string[] = [], one = (id: string) => async () => { asked.push(id); const e = o.no?.[id]; if (e) throw e; }; return { asked, d: { remove: one('k1'), end: (id: string) => one(id)(), list: async () => { asked.push('list'); if (o.list) throw o.list; return o.all ?? ALL; } } }; }

test('who uses it: those that last did, those that might, and never this one among either', () => {
  const u = usersOf(ALL, 'k1'); assert.deepEqual([ids(u.used), ids(u.rest), u.here], [['Laptop', 'Tablet'], ['Television', 'Work'], true]); const other = usersOf(ALL, 'k2'); assert.deepEqual([ids(other.used), ids(other.rest), other.here], [['Work'], ['Laptop', 'Tablet', 'Television'], false]);
  // (an older service says of none of them which they used: then none's said to have)
  const old = usersOf(ALL.map(({ passkey: _, ...w }) => w as Way), 'k1'); assert.deepEqual([old.used, old.rest.length, old.here], [[], 4, false]);
  assert.deepEqual([actSaid('Remove it', u, { used: false, rest: false }), actSaid('Remove it', other, { used: true, rest: false }), actSaid('Remove it', u, { used: true, rest: true })], ['Remove it', 'Remove it and sign out a device', 'Remove it and sign out 4 devices']); assert.deepEqual([named(u.used), named([way('a', { name: 'Mac' }), way('b', { name: 'Mac' })]), named([...u.used, ...u.rest])], ['Laptop and Tablet', '2 devices', '4 devices']);
});
test('it goes first, and only then what used it; this one never does', async () => {
  const w = there(); assert.deepEqual(ids(await takeOff('k1', { used: true, rest: false }, ALL, w.d)), ['Laptop', 'Tablet']); assert.deepEqual(w.asked, ['k1', 'list', 'Laptop', 'Tablet']); const all = there(); await takeOff('k1', { used: true, rest: true }, ALL, all.d); assert.deepEqual(all.asked, ['k1', 'list', 'Laptop', 'Tablet', 'Television', 'Work']); const only = there(); assert.deepEqual(await takeOff('k1', { used: false, rest: false }, ALL, only.d), []); assert.deepEqual(only.asked, ['k1']);
});
test('it’s the last way in, so it can’t go: nobody’s signed out', async () => { const w = there({ no: { k1: new CallFailed('cannot', 'That’s the only passkey') } }); await assert.rejects(takeOff('k1', { used: true, rest: true }, ALL, w.d), /only passkey/); assert.deepEqual(w.asked, ['k1']); });
test('two devices at it at once: what the other has done is done, and one that came in with it meanwhile goes too', async () => {
  const w = there({ all: [...ALL, way('Stranger', { passkey: 'k1' })], no: { k1: new CallFailed('not_found'), Laptop: new CallFailed('not_found'), Tablet: new CallFailed('confirm') } }); assert.deepEqual(ids(await takeOff('k1', { used: true, rest: false }, ALL, w.d)), ['Laptop', 'Tablet', 'Stranger']);
});
test('the connection goes halfway: it says which are still in, and asked again it does those', async () => {
  const w = there({ no: { Tablet: new CallFailed('offline') } }); await assert.rejects(takeOff('k1', { used: true, rest: false }, ALL, w.d), { message: 'The passkey is removed, but Tablet couldn’t be signed out just now. Try again.' }); const again = there({ all: ALL.filter((x) => x.id !== 'Laptop'), no: { k1: new CallFailed('not_found') } }); assert.deepEqual(ids(await takeOff('k1', { used: true, rest: false }, ALL, again.d)), ['Tablet']);
  const none = there({ list: new CallFailed('offline') }); assert.deepEqual(ids(await takeOff('k1', { used: true, rest: false }, ALL, none.d)), ['Laptop', 'Tablet'], 'those that were named'); await assert.rejects(takeOff('k1', { used: true, rest: false }, ALL, there({ no: { Laptop: new CallFailed('signed_out') } }).d), (e: CallFailed) => e.code === 'signed_out');
});
