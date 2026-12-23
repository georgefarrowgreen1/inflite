// A garage, a career, times and a road on more than one device, with answers lost and pages closed between any two things.
import test from 'node:test'; import assert from 'node:assert/strict'; import { astraCourses } from '@inflite/astra/rules/courses.js';
import { forgetMine, memoryAstra, mineOf } from '../src/screens/astra/db.ts'; import { owed, same, type GarageRow } from '../src/screens/astra/kept.ts'; import { NOW, device, kit, rides, there } from './astra-there.ts';

const total = async (d: Awaited<ReturnType<typeof device>>) => { const f = await d.k.flat(); return [f.distance, f.rides]; }, left = (d: Awaited<ReturnType<typeof device>>) => owed(d.mine.get), KIT = ['alpine-kit', 'acc_maya'] as const;

test('a ride’s in the career on this device at once, and on the next one once it’s been sent', async () => {
  const t = there(), a = await device(t), b = await device(t); await rides(a, 5000, 1); assert.deepEqual([await total(a), await left(a)], [[5000, 1], 1]); await a.k.sync(); await b.k.sync(); assert.deepEqual([await total(b), await left(a), await left(b), t.kept.career!.version], [[5000, 1], 0, 0, 1]);
  await rides(b, 700, 2); await rides(a, 300, 3); await b.k.sync(); await a.k.sync(); await b.k.sync(); assert.deepEqual([await total(a), await total(b)], [[6000, 3], [6000, 3]]); const asked = t.asked.length; await a.k.sync(); assert.deepEqual(t.asked.slice(asked), ['astra.home']);
});
test('the answer lost to every send, and a ride in between: nothing’s counted twice', async () => {
  const t = there(), a = await device(t); for (let i = 1; i <= 4; i++) { await rides(a, 1000, i); t.lose = 1; await assert.rejects(a.k.sync()); await rides(a, 10, i * 100); assert.equal(await left(a), 1); }
  await a.k.sync(); assert.deepEqual([await total(a), await left(a)], [[4040, 8], 0]); assert.equal(t.body('career').by[a.mine.device].metres, 4040); const b = await device(t); await b.k.sync(); assert.deepEqual(await total(b), [4040, 8]);
});
test('closed between writing it and sending it: it goes the next time, from what’s on the disk', async () => { const t = there(), a = await device(t); await rides(a, 5000, 1); const again = await device(t, 'acc_maya', a.db); assert.equal(again.mine.device, a.mine.device); await again.k.sync(); assert.deepEqual([t.body('career').by[a.mine.device].metres, await left(again)], [5000, 0]); });
test('the same ride saved twice, as one that’s closed before its paused copy goes is, counts once', async () => { const t = there(), a = await device(t); await rides(a, 5000, 1); await rides(await device(t, 'acc_maya', a.db), 5000, 1); await rides(a, 40, 2); assert.deepEqual(await total(a), [5040, 2]); });
test('a career that came in from another device while they rode isn’t lost by the book the engine writes back', async () => {
  const t = there(), a = await device(t), b = await device(t); await rides(b, 9000, 1); const s = a.k.store(), book = await s.get(['astra', 'acc_maya']); await b.k.sync(); await a.k.sync(); s.counts(2); await s.put(['astra', 'acc_maya'], { ...book, distance: 100, rides: 1, roads: ['7'] });
  assert.deepEqual(await total(a), [9100, 2]); await s.put(['astra', 'acc_maya'], { ...book, distance: 100, rides: 1, roads: ['7'] }); assert.deepEqual(await total(a), [9100, 2]);
});
test('signed in as someone else, or signed out: what was here stays its owner’s, or is gone, and nothing late brings it back', async () => {
  const t = there(), a = await device(t); await rides(a, 5000, 1); t.away = 'signed_out'; await assert.rejects(a.k.sync()); await rides(a, 60, 2); const tom = await device(there(), 'acc_tom', a.db); assert.deepEqual([await total(tom), await left(tom), await total(a)], [[0, 0], 0, [5060, 2]]);
  await rides(tom, 7, 1); await assert.rejects(tom.k.store().get(['astra', 'acc_maya'])); await forgetMine(a.db, 'acc_maya'); await assert.rejects(rides(a, 9, 3), /isn’t here/); assert.deepEqual((await a.db.keys()).filter((k) => k.at(-1) === 'acc_maya'), []); assert.deepEqual(await total(tom), [7, 1]); const back = await device(t, 'acc_maya', a.db); assert.notEqual(back.mine.device, a.mine.device);
});
test('written in another tab while it’s being taken away: that goes too', async () => {
  const db = memoryAstra(), mine = await mineOf(db, 'acc_maya'), keys = db.keys; let n = 0; await forgetMine({ ...db, keys: async () => { const all = await keys(); if (!n++) await mine.change([], () => [[['ride-in-progress'], { ride: 1 }]]); return all; } }, 'acc_maya'); assert.deepEqual(await db.keys(), []);
});
test('a garage: the one that changed is used, and only the answer lost asks nothing', async () => {
  const t = there(), a = await device(t), b = await device(t); await a.k.store().put(KIT, kit(1)); t.lose = 1; await assert.rejects(a.k.sync()); await a.k.sync(); assert.deepEqual([await left(a), t.kept.garage!.version], [0, 1]); await b.k.sync(); assert.deepEqual(await b.k.store().get(KIT), kit(1));
  await a.k.store().put(KIT, kit(2)); t.lose = 1; await assert.rejects(a.k.sync()); await a.k.store().put(KIT, kit(3)); await a.k.sync(); assert.ok(same(t.body('garage'), kit(3))); assert.equal((await a.mine.get<GarageRow>(['garage']))!.asks, undefined);
  // (one that's open isn't changed under whoever has it open)
  b.riding = true; await b.k.sync(); assert.deepEqual(await b.k.store().get(KIT), kit(1)); b.riding = false; await b.k.sync(); assert.deepEqual(await b.k.store().get(KIT), kit(3)); const asked = t.asked.length; await b.k.store().put(KIT, kit(3)); await b.k.sync(); assert.deepEqual(t.asked.slice(asked), ['astra.home']);
});
test('a garage changed on two devices is asked about, and either will do', async () => {
  for (const which of ['here', 'theirs'] as const) {
    const t = there(), a = await device(t), b = await device(t); await a.k.store().put(KIT, kit(1)); await a.k.sync(); await b.k.sync(); await a.k.store().put(KIT, kit(2)); await b.k.store().put(KIT, kit(3)); await a.k.sync(); await b.k.sync();
    assert.deepEqual([(await b.mine.get<GarageRow>(['garage']))!.asks?.body, await left(b), t.body('garage')], [kit(2), 1, kit(2)]); await b.k.sync(); await b.k.choose(which); const is = kit(which === 'here' ? 3 : 2); assert.deepEqual([await b.k.store().get(KIT), t.body('garage'), await left(b)], [is, is, 0]); await a.k.sync(); assert.deepEqual(await a.k.store().get(KIT), is);
  }
});
test('a best time goes once, the faster’s kept, and one that’s removed goes from here too', async () => {
  const t = there(), a = await device(t), b = await device(t), metres = astraCourses.lake!, run = (s: number) => ({ seconds: s, trace: [[0, 0], [s * 10, metres]], when: NOW }); await rides(a, 10, 1, { records: { lake: run(900), personal: run(5), summit0: run(3) } }); t.lose = 1; await assert.rejects(a.k.sync()); await a.k.sync();
  assert.deepEqual([[...t.times.keys()], await left(a)], [['lake'], 0]); await b.k.sync(); assert.equal((await b.k.flat()).records.lake!.seconds, 900); await rides(b, 10, 2, { records: { lake: run(850) } }); await b.k.sync(); await a.k.sync(); assert.equal((await a.k.flat()).records.lake!.seconds, 850);
  t.times.delete('lake'); await a.k.sync(); assert.deepEqual(Object.keys((await a.k.flat()).records).sort(), ['personal', 'summit0']);
});
test('a road of their own: kept, taken by another device, and two kept side by side', async () => {
  const road = (h: number) => ({ name: `Road ${h}`, code: String(h).padStart(32, '0'), kind: 'Saved on this device', line: [[0, h, 0], [100, h + 2, 40]], flat: false, surface: 'Gravel' }), E = ['earth', 'acc_maya'] as const, t = there(), a = await device(t), b = await device(t), heights = async (d: typeof a) => { const r = await d.k.store().get(E); return r ? [r, ...r.more ?? []].map((x: any) => x.line[0][1]) : []; };
  await a.k.store().put(E, { ...road(1), more: [] }, { commit: true }); t.lose = 1; await assert.rejects(a.k.sync()); await a.k.sync(); await b.k.sync(); assert.deepEqual([await heights(b), await left(a), await left(b)], [[1], 0, 0]); assert.match((await b.k.store().get(E)).code, /^[0-9a-f]{32}$/);
  await a.k.store().put(E, { ...road(2), more: [road(1)] }); await b.k.store().put(E, { ...road(3), more: [] }); await a.k.sync(); await b.k.sync(); assert.deepEqual([await heights(b), JSON.parse(t.road.text!).line[0][1], await left(b)], [[3, 2], 3, 0]);
  await b.k.store().del(E); await b.k.sync(); assert.equal(t.road.text, null); await a.k.sync(); assert.deepEqual([await heights(a), await left(a)], [[2, 1], 0]); await a.k.store().put(E, { ...road(4), more: [] }); await a.k.sync(); assert.equal(JSON.parse(t.road.text!).line[0][1], 4);
});
test('while Astra’s still in the older InFlite nothing’s sent, and a window that forgets says so when it’s asked to be sure', async () => {
  const t = there(); t.home = 'older'; const a = await device(t); await rides(a, 5, 1); await a.k.sync(); assert.deepEqual(t.asked, ['astra.home']); const m = await device(t, 'acc_maya', memoryAstra()), R = ['ride-in-progress', 'acc_maya'] as const; await assert.rejects(m.k.store().put(R, { ride: 1 }, { commit: true }), /forgets/); assert.deepEqual(await m.k.store().get(R), { ride: 1 });
});
test('one account’s device has one name, however often it’s opened', async () => { const db = memoryAstra(), all = await Promise.all([1, 2, 3].map(() => mineOf(db, 'acc_maya'))); assert.equal(new Set(all.map((m) => m.device)).size, 1); });
