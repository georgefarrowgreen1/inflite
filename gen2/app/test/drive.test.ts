// What's said of someone's Google Drive, and where it stands.
import test from 'node:test'; import assert from 'node:assert/strict';
import { backSaid, moveSaid, opens, roomSaid, standsOf, staysSaid, whyNot, type Drive } from '../src/parts/drive.ts';
import { connectionSaid, saidOnce, type Connection } from '../src/parts/getting-in.ts';

const d = (o: Partial<Drive> = {}): Drive => ({ who: 'maya@example.com', state: 'on', count: 0, size: 0, used: 6.2e9, limit: 15e9, full: false, here: { count: 38, size: 894e6 }, ...o }), r = { used: 912e6, limit: 1e9 }, me = { role: 'member' };
test('where it stands: offered only where it can be, and never as working when Google has signed it out', () => {
  assert.equal(standsOf(undefined, undefined, me), 'none'); assert.equal(standsOf({ state: 'soon' }, undefined, me), 'none'); assert.equal(standsOf({ state: 'soon' }, undefined, { role: 'owner' }), 'keys'); assert.equal(standsOf({ state: 'off' }, undefined, { role: 'guest' }), 'none');
  assert.equal(standsOf({ state: 'off' }, undefined, me), 'off'); assert.equal(standsOf({ state: 'off' }, d({ state: 'off', count: 3 }), me), 'left'); assert.equal(standsOf({ state: 'on' }, d(), me), 'on'); assert.equal(standsOf({ state: 'on' }, d({ state: 'back' }), me), 'back'); assert.equal(standsOf({ state: 'signed-out' }, d({ state: 'back' }), me), 'out'); assert.equal(standsOf({ state: 'failing' }, d(), me), 'down');
  assert.ok(opens('on') && opens('back')); assert.ok(!opens('out') && !opens('left'));
});
test('why it didn’t connect: each its own, and nothing when they said no themselves', () => {
  assert.equal(whyNot('no'), null); const all = ['late', 'down', 'ticked', 'failed', 'other'].map((x) => whyNot(x)); assert.equal(new Set(all).size, 5); assert.ok(all.every(Boolean)); assert.match(whyNot('other', { who: 'maya@example.com', count: 2 })!, /maya@example\.com’s Drive/);
});
test('moving and bringing back say how many, how much, and whether there’s room', () => {
  assert.deepEqual(moveSaid(r, d()), { ask: 'Move the 38 that are here too? That’s 894 MB, and frees nearly all of your room in InFlite.', go: 'Move all 38' });
  const one = moveSaid(r, d({ used: 14.9e9, here: { count: 1, size: 400e6 } })); assert.equal(one.go, 'Move it'); assert.match(one.ask, /^Move the one that is here too\? That’s 400 MB, and leaves 512 MB here\.$/); assert.match(one.tight!, /has 100 MB free/);
  assert.deepEqual(backSaid({ used: 18e6, limit: 1e9 }, d({ size: 894e6 })), { fits: true, say: '894 MB. There’s room for them.' }); assert.equal(backSaid(r, d({ size: 894e6 })).fits, false);
  assert.match(staysSaid({ used: 18e6 }, d({ here: { count: 0, size: 0 } })), /^18 MB: pictures in your notes/); assert.match(staysSaid({ used: 0 }, d({ here: { count: 0, size: 0 } })), /^Notes, your diary/);
  assert.equal(roomSaid({ ...r, drive: d({ count: 38 }) } as never), 'Google Drive, 38 files'); assert.equal(roomSaid(r as never), '912 MB of 1 GB');
});
test('in Connections it keeps files, and is never said to have been read', () => {
  const now = Date.parse('2026-12-22T10:00:00Z'), c = (id: string, kind: string) => ({ id, name: id, kind, state: 'on', signIn: 'oauth', account: 'maya@example.com', gives: '', reads: [], writes: [], read: 0, changed: 0, lastSync: '2026-12-22T09:55:00Z' }) as unknown as Connection;
  assert.equal(connectionSaid(c('google-drive', 'files'), now, 'Europe/London'), 'Keeps your files, in maya@example.com’s Drive'); assert.equal(saidOnce([c('a', 'calendar'), c('b', 'calendar'), c('google-drive', 'files')], now, 'Europe/London').rows[2]!.detail, 'Keeps your files, in maya@example.com’s Drive');
});
