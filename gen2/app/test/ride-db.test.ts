// A ride on this device: what a reading is, whose it is, and that it's all kept or none of it. tests/e2e/doors.test.ts puts the same to a browser's own store.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { READING, forgetRides, hasDb, memoryRides, openRides, packed, ridesHere, unpacked, unsaved, type Reading } from '../src/parts/ride/db.ts'; import { isRideOf, rideId } from '../src/parts/rides.ts'; import { Id } from '@inflite/contract'; import { check, ride } from './ride-kept.ts';

test('a reading comes back as it went, and one that was cut short is left out', () => {
  const all: Reading[] = [{ ms: 1766300000123, lat: 51.5, lon: -0.25, acc: 4.5, hr: 0 }, { ms: 1766300001123 }], row = packed(all); assert.equal(READING, 88); assert.equal(row.byteLength, 176); assert.deepEqual(unpacked(row), all, 'nought is a reading, and what wasn’t there isn’t one');
  assert.equal(new DataView(row).getFloat64(0, true), 1766300000123, 'the same way round on every machine'); assert.deepEqual(unpacked(row.slice(0, 170)), all.slice(0, 1)); assert.deepEqual(unpacked(new ArrayBuffer(0)), []);
});
test('it’s kept for whose it is, in order, all of it or none', async () => { const db = memoryRides(); assert.deepEqual(await check(db), []); });
test('what’s given back isn’t what’s kept', async () => { const db = memoryRides(), r = ride('a', 'acc_maya'); await db.write([{ in: 'rides', start: r }]); r.metres = 9; (await db.rides('acc_maya'))[0]!.metres = 8; assert.equal((await db.rides('acc_maya'))[0]!.metres, 0); });
test('where a browser won’t keep anything it says so, and still records', async () => { const db = await openRides(); assert.equal(db.lasting, false); await db.write([{ in: 'rides', start: ride('a', 'acc_maya') }]); assert.equal(await unsaved(db, 'acc_maya'), 1); await forgetRides(db, 'acc_maya'); assert.equal(await unsaved(db, 'acc_maya'), 0); assert.equal(await hasDb('x'), true, 'it can’t say, so it’s looked for'); });
test('what one part of a page keeps, another finds, with a store or without', async () => { const [a, b] = await Promise.all([openRides(), openRides()]); assert.equal(a, b); await a.write([{ in: 'rides', start: ride('b', 'acc_maya') }]); const [here, ...more] = await ridesHere(); assert.equal(more.length, 0); assert.equal(await unsaved(here!, 'acc_maya'), 1); await forgetRides(here!, 'acc_maya'); assert.equal(await unsaved(await openRides(), 'acc_maya'), 0); });
test('a store that’s there and won’t open is never taken for an empty one', async () => {
  const none = globalThis.indexedDB; try { globalThis.indexedDB = { databases: async () => [{ name: 'inflite2-ride' }], open() { throw new Error('no'); } } as unknown as IDBFactory; const all = await ridesHere(); assert.deepEqual(await Promise.all(all.map((db) => unsaved(db, 'acc_maya').catch(() => 'who knows'))), [0, 'who knows'], 'this page’s memory, and the one that won’t open'); } finally { globalThis.indexedDB = none; }
});
test('a ride’s id is the same every time for one person, never another’s, and one InFlite takes', async () => {
  const [a, b, c, d] = await Promise.all([rideId('acc_maya', 1766300000000), rideId('acc_maya', 1766300000000), rideId('acc_tom', 1766300000000), rideId('acc_maya', 1766300000001)]); assert.equal(a, b); assert.notEqual(a, c); assert.notEqual(a, d); assert.match(a, /^itm_ride-1766300000000-[0-9a-f]{12}$/); assert.ok(Id.safeParse(a).success); assert.ok(!a.includes('maya')); assert.deepEqual([await isRideOf(a, 'acc_maya'), await isRideOf(a, 'acc_tom'), await isRideOf('x', 'acc_maya')], [true, false, false]);
});
