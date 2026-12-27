// What's kept of a ride while it goes on, whatever happens to the page, the disk or the sign-in. tests/e2e/record-kept.test.ts puts the same to a browser.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { GONE, READING, forgetRides, memoryRides, packed, unpacked, unsaved, type RideDb, type RideWrite } from '../src/parts/ride/db.ts'; import { keeper, readingsOf } from '../src/parts/ride/rows.ts'; import { opener, roomFor, theirs, whole } from '../src/parts/ride/store.ts';
import { rideId } from '../src/parts/rides.ts'; import { ride } from './ride-kept.ts'; import { START, along } from './ride-made.ts'; import { device, settle } from './ride-world.ts';

const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, not ${b}`);
/** A disk that says no when `bad` says so, and what it was asked to write. */
function disk(db: RideDb = memoryRides()) { const d = { bad: (_: RideWrite[]): Error | null => null, wrote: [] as RideWrite[][], db: null as unknown as RideDb }; d.db = { ...db, write: async (all) => { const no = d.bad(all); if (no) throw no; await db.write(all); d.wrote.push(all); } }; return d; }
const full = () => new DOMException('no room', 'QuotaExceededError'), kept = async (db: RideDb, account = 'acc_maya') => { const [r] = await db.rides(account); return r ? whole(db, r) : null; };

test('killed at any write, at most five seconds are lost', async () => {
  for (let n = 1; n <= 14; n++) {
    const k = disk(), d = device(k.db), t = d.tab(); let i = 0, dead = false; k.bad = () => { if (++i === n) { dead = true; t.die(); } return null; }; void t.r.start({ sport: 'ride' }); await settle(); let secs = 0; while (!dead && secs < 60) { await t.go(1); secs++; if (secs === 17) void t.r.lap(); if (secs === 23) { void t.r.pause(); void t.r.carryOn(); await settle(); } } await settle();
    // (the write it died in may have got there, but nothing's counted on that. And if it never began, nor did the ride)
    const it = await kept(k.db); if (!it) { assert.equal(secs, 0); continue; } const last = Math.max(it.readings.at(-1)?.ms ?? START, it.marks.at(-1)!.at); assert.ok(d.clock.wall - last <= 5000, `write ${n}: ${d.clock.wall - last} ms`);
    const next = d.tab(); await settle(); /* (gone as they carried on: it's paused still) */ if (it.marks.at(-1)!.is === 'pause') await next.r.carryOn(); const now = next.r.now.value!; assert.equal(now.state, 'on', 'and it goes on by itself'); near(now.ms, last - START, 1, `write ${n}`); await next.go(10); near(next.r.now.value!.metres, (secs - 1) * 7 + 63, 5 * 7 + 1); next.die();
  }
});
test('with no place and no sensor at all, at most five seconds are lost either', async () => { for (let secs = 1; secs <= 22; secs++) { const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); await d.pass(secs * 1000); t.die(); const it = (await kept(d.db))!, last = Math.max(it.readings.at(-1)?.ms ?? START, it.marks.at(-1)!.at); assert.ok(d.clock.wall - last <= 5000, `${secs} s: ${d.clock.wall - last} ms`); } });
test('half a row at the end is left out', async () => {
  const all = along(1, 5), cut = packed(all).slice(0, READING * 4 + 40); assert.deepEqual(readingsOf([packed(all.slice(0, 2)), cut]).map((r) => r.ms), [...all.slice(0, 2), ...all.slice(0, 4)].map((r) => r.ms)); assert.deepEqual(unpacked(new ArrayBuffer(40)), []);
});
test('nothing written is written again, and a lap or a pause is there at once', async () => {
  const k = disk(), d = device(k.db), t = d.tab(); await t.r.start({ sport: 'ride' }); await t.go(23); await t.r.lap(); await t.go(4); await t.r.pause(); const seen = new Set<string>(), at: number[] = [];
  for (const w of k.wrote) for (const x of w) if (x.in === 'rows' || x.in === 'marks') { const id = `${x.in} ${x.n}`; assert.ok(!seen.has(id), id); seen.add(id); if (x.in === 'rows') at.push(...unpacked(x.put).map((r) => r.ms)); } assert.equal(new Set(at).size, 27); assert.equal(at.length, 27);
  const it = (await kept(k.db))!; assert.deepEqual([it.marks.map((m) => m.is), it.readings.length, it.ride.state, it.ride.metres], [['start', 'lap', 'pause'], 27, 'paused', 182]); assert.ok(it.n.rows <= 8, `${it.n.rows} rows, and not one for each reading`);
});
test('a write that fails is tried again and nothing in between is lost', async () => {
  const k = disk(), d = device(k.db), t = d.tab(); await t.r.start({ sport: 'ride' }); await t.go(20); k.bad = full; await t.go(40); assert.ok(t.r.now.value!.held >= 35, 'and it says so'); await t.r.lap(); await t.go(5); assert.equal(t.r.now.value!.metres > 420, true, 'it goes on all the same'); const before = (await kept(k.db))!.readings.length;
  k.bad = () => null; await d.pass(5000); assert.ok(before < 21); const it = (await kept(k.db))!; assert.deepEqual([it.readings.slice(0, 65).map((r) => r.ms), it.marks.map((m) => m.is), t.r.held.value], [along(1, 65).map((r) => r.ms), ['start', 'lap'], 0]);
});
test('with no room even to begin, it’s recorded, and goes on the disk as soon as there is some', async () => {
  const k = disk(), d = device(k.db), t = d.tab(); k.bad = full; await t.r.start({ sport: 'run' }); await t.go(30, 3); assert.equal(await kept(k.db), null); near(t.r.now.value!.metres, 87, 1);
  // (with nobody signed in, nothing's put where there was nothing: they may have signed out on purpose)
  t.me.value = null; k.bad = () => null; await t.go(20, 3); assert.deepEqual([await kept(k.db), t.r.now.value!.state], [null, 'on']); t.me.value = { account: 'acc_maya', zone: 'Europe/London' }; await d.pass(6000); const it = (await kept(k.db))!; assert.ok(it.readings.length >= 50); assert.equal(it.marks[0]!.is, 'start');
});
test('with the battery nearly gone it’s written every second', async () => {
  const k = disk(), d = device(k.db), t = d.tab(); await t.r.start({ sport: 'ride' }); t.power.value = { level: .3, charging: false }; await t.go(20); const slow = k.wrote.length; t.power.value = { level: .1, charging: false }; await t.go(20); assert.ok(slow < 8, String(slow)); assert.ok(k.wrote.length - slow >= 20); assert.equal((await kept(k.db))!.readings.length, 40);
  assert.deepEqual(t.said.map((h) => h.is), ['low']); assert.ok((await kept(k.db))!.marks.some((m) => m.is === 'low')); t.power.value = { level: .05, charging: false }; await t.go(9); assert.deepEqual(t.said.map((h) => h.words), ['Your battery’s low.', 'Finish soon. Everything so far is safe.']);
  const f = disk(), e = device(f.db), u = e.tab(); await u.r.start({ sport: 'ride' }); f.bad = full; await u.go(9); u.power.value = { level: .05, charging: false }; await u.go(2); assert.equal(u.said.at(-1)!.words, 'Finish soon.', 'and not that it’s safe when it isn’t');
});
test('another person’s ride is never listed, and isn’t steered or lost by whoever’s here', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); await t.go(30); const id = d.key.is; t.me.value = { account: 'acc_tom', zone: 'Europe/London' }; await settle(); assert.deepEqual([t.r.now.value, t.r.done.value, t.r.other.value, t.watching(), t.holding.value], [null, null, null, 0, null]); assert.deepEqual(await theirs(d.db, 'acc_tom'), []); await assert.rejects(t.r.carryOn(), /no ride on/);
  await t.r.start({ sport: 'walk' }); await t.go(70, 1); assert.notEqual(d.key.is, id); await t.r.pause(); await t.r.finish(); await t.r.save(); assert.deepEqual([d.key.is, (await d.db.rides('acc_tom')).length, d.saved[0]!.account], [id, 0, 'acc_tom'], 'and hers is the open one again');
  t.me.value = { account: 'acc_maya', zone: 'Europe/London' }; await settle(); const now = t.r.now.value!; assert.deepEqual([now.id, now.state, now.cut], [id, 'paused', undefined]); near(now.metres, 203, 1); near(now.ms, 30e3, 2);
  // (and whatever happens to the page while hers is under his, or if he signs out on purpose)
  for (const out of [false, true]) { t.me.value = { account: 'acc_tom', zone: 'Europe/London' }; await settle(); const u = d.tab('acc_tom'); await u.r.start({ sport: 'walk' }); await u.go(9, 1); await u.shut(); const v = d.tab('acc_tom'); await settle(); if (out) { const was = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: d.storage }); await forgetRides(d.db, 'acc_tom'); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: was }); } else { await v.r.finish(); await v.r.throwAway(); } assert.deepEqual([d.key.is, d.key.under], [id, null], String(out)); v.die(); }
});
test('signing out counts it, and anyway deletes it, whatever a page is still doing', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); await t.go(30); assert.equal(await unsaved(d.db, 'acc_maya'), 1); const all: string[] = []; d.key.is = d.key.is!; await forgetRides(d.db, 'acc_maya'); await t.go(9); assert.deepEqual([t.r.now.value, t.holding.value, d.key.is, await unsaved(d.db, 'acc_maya'), (await d.db.rides('acc_maya')).length, t.watching(), all], [null, null, null, 0, 0, 0, []]);
  // (one that was paused writes nothing that would tell it, so it looks as they go)
  await t.r.start({ sport: 'ride' }); await t.go(5); await t.r.pause(); await forgetRides(d.db, 'acc_maya'); t.me.value = null; await settle(); assert.deepEqual([t.r.now.value, await unsaved(d.db, 'acc_maya')], [null, 0]);
  // (nor can one that never got to the disk be looked for there: ../src/session.ts lets go of what it held up)
  const k = disk(); k.bad = full; const e = device(k.db), u = e.tab(); await u.r.start({ sport: 'ride' }); await u.go(5); u.holding.value = null; u.me.value = null; await settle(); assert.deepEqual([u.r.now.value, u.watching(), e.key.is], [null, 0, null]);
});
test('a sign-in that only ran out deletes nothing: it goes on, and is still theirs', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); await t.go(30); t.me.value = null; await t.go(30); await t.r.pause(); await t.r.finish(); assert.equal(await unsaved(d.db, 'acc_maya'), 1); assert.equal((await kept(d.db))!.readings.length, 60); await t.r.save({ effort: 6 }); assert.deepEqual([d.saved[0]!.account, d.saved[0]!.effort], ['acc_maya', 6]);
});
test('the open one’s id is put back when it was only covered, and a store that refuses says who to stop', async () => {
  let under: string | null = null; const key = { is: 'a' as string | null }, o = opener({ get: () => key.is, set: (id) => { key.is = id; } }, { get: () => under, set: (id) => { under = id; } }); o.open('b'); assert.equal(key.is, 'b'); o.open('b'); o.shut('b'); assert.equal(key.is, 'a'); o.shut('b'); assert.equal(key.is, 'a'); o.open('a'); o.shut('a'); assert.equal(key.is, null);
  const db = memoryRides(), r = ride(await rideId('acc_maya', 1), 'acc_maya'), said: string[] = [], k = keeper({ db, later: () => () => {}, gone: () => said.push('gone'), unkept: (n) => said.push(String(n)) }, r); assert.equal(await k.mark({ at: 1, is: 'start' }, {}), true); await forgetRides(db, 'acc_maya'); assert.equal(await k.mark({ at: 2, is: 'lap' }, {}), false); assert.deepEqual([said, await db.rides('acc_maya'), await k.flush()], [['gone'], [], false]); await assert.rejects(db.write([{ in: 'rides', put: r }]), { message: GONE });
  assert.deepEqual([await roomFor(db, async () => 1e9), await roomFor({ ...db, lasting: true }, async () => 1e6), await roomFor({ ...db, lasting: true }, async () => 1e9), await roomFor({ ...db, lasting: true }, async () => null)], ['forgets', 'full', null, null]);
});
