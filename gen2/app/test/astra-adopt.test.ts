// What the older Astra left in this browser, brought over: once, only its owner's, and with nothing there changed.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { OldStore } from '../src/parts/fit/older.ts'; import { olderOf } from '../src/parts/fit/older.ts';
import { adopt, adoptRide, lengthOf, movedOf, seenMoved, type AdoptDeps } from '../src/screens/astra/adopt.ts'; import { MAYA, TOM, WORLD, paused } from './fit-older.ts'; import { NOW, device, kit, rides, there, type Device } from './astra-there.ts';

const SINCE = '2026-10-01T00:00:00.000Z', LATER = '2026-11-01T00:00:00.000Z', flat = (distance: number, more: object = {}) => ({ records: {}, roads: ['7'], peaks: [], weeks: {}, distance, gain: 90, rides: 3, ...more }), R = ['ride-in-progress'];
/** The older store. `read`: every key that's been asked for. */
function older(rows: [IDBValidKey, unknown][]) {
  const all = new Map(rows.map(([k, v]) => [JSON.stringify(k), v])), read: string[] = [], store: OldStore = { keys: async () => [...all.keys()].map((k) => JSON.parse(k) as IDBValidKey), get: async (k) => { read.push(JSON.stringify(k)); return structuredClone(all.get(JSON.stringify(k))); }, put: async (k, v) => { all.set(JSON.stringify(k), structuredClone(v)); }, drop: async () => { throw new Error('nothing there is taken away'); } };
  return { all, read, store };
}
/** `free`: whether each recorder's lock is, the older one's and ours. */
function from(d: Device, o: ReturnType<typeof older> | null, x: { id?: string | null; there?: boolean; here?: boolean } = {}): AdoptDeps {
  const m = { account: 'acc_maya', zone: 'Europe/London' }, id = x.id === undefined ? MAYA : x.id;
  const page = olderOf({ store: async () => o?.store ?? null, call: (async () => ({ account: id, on: true })) as never, fitness: async () => { throw new Error('not asked'); }, me: () => m, kept: { get: async () => undefined, set: async () => {} }, lock: (_, go) => go(), recorder: { trying: (_, go) => go(x.there ?? true), held: async () => false }, save: async () => { throw new Error('it’s Astra’s'); }, now: () => NOW });
  return { mine: d.mine, store: async () => o?.store ?? null, whose: async () => id, now: () => NOW, paused: (p) => page.pausedRide(p), trying: (go) => go(x.here ?? true) };
}
const theirs = (): [IDBValidKey, unknown][] => [[['alpine-kit', MAYA], kit(4)], [['astra', MAYA], flat(42_000, { records: { lake: { seconds: 900, trace: [[0, 0], [9000, 21_800]], when: 5 }, personal: { seconds: 7, trace: [[0, 0], [70, 50]], when: 5 } } })], [['astra-preferences', MAYA], { onboarded: true }], [['sensors', MAYA], { x: 1 }], [['alpine-kit', TOM], kit(9)], [['astra', TOM], flat(9e6)], [`${MAYA}:s1`, 'a file'], [['tt-race', MAYA, 'bike', 'x'], {}]];

test('everything of theirs comes over, whole, and nobody else’s is so much as read', async () => {
  const t = there(), d = await device(t), o = older(theirs()), was = JSON.stringify([...o.all]); assert.equal(await adopt(from(d, o), SINCE), true); assert.equal(JSON.stringify([...o.all]), was); assert.ok(!o.read.some((k) => k.includes(TOM) || k.includes('tt-race') || k.includes(':s1')), String(o.read));
  const f = await d.k.flat(); assert.deepEqual([f.distance, f.rides, f.roads, Object.keys(f.records).sort()], [42_000, 3, ['7'], ['lake', 'personal']]); assert.deepEqual([await d.mine.get(['alpine-kit']), await d.mine.get(['astra-preferences'])], [kit(4), { onboarded: true }]);
  await d.k.sync(); assert.deepEqual([t.body('career').by.older.metres, t.body('garage'), [...t.times.keys()]], [42_000, kit(4), ['lake']]);
});
test('twice is the same as once, and it’s asked once until they’ve been back there', async () => {
  const d = await device(there()), o = older(theirs()); await adopt(from(d, o), SINCE); await rides(d, 500, 1); const asked = o.read.length; assert.equal(await adopt(from(d, o), SINCE), false); assert.equal(o.read.length, asked); await d.k.store().put(['alpine-kit', 'acc_maya'], kit(5));
  assert.equal(await adopt(from(d, o), LATER), true); assert.deepEqual([(await d.k.flat()).distance, await d.mine.get(['alpine-kit'])], [42_500, kit(5)]); o.all.set(JSON.stringify(['astra', MAYA]), flat(43_000)); await adopt(from(d, o), SINCE); assert.equal((await d.k.flat()).distance, 43_500);
  // (their own career, further on: nobody else's was any smaller)
  assert.equal(await movedOf(d.mine), null);
});
test('closed between writing it and saying it’s done: there’s no such moment, and stopped before it nothing’s here', async () => {
  const d = await device(there()), o = older(theirs()), go = from(d, o); await assert.rejects(adopt({ ...go, mine: { ...d.mine, change: async () => { throw new Error('gone'); } } }, SINCE)); assert.equal((await d.k.flat()).distance, 0); await adopt(go, SINCE); assert.equal((await d.k.flat()).distance, 42_000);
});
test('none there, never there, and not known whose: nothing’s made, and the last is asked again', async () => {
  const d = await device(there()); assert.equal(await adopt(from(d, null), SINCE), false); assert.equal(await adopt(from(await device(there()), older(theirs()), { id: null }), SINCE), false);
  const e = await device(there()), o = older(theirs()); await assert.rejects(adopt({ ...from(e, o), whose: async () => { throw new Error('offline'); } }, SINCE)); assert.deepEqual(o.read, []); assert.equal(await adopt(from(e, o), SINCE), true);
});
test('two devices with careers of their own there: the larger’s kept, and it’s said once', async () => {
  const t = there(), a = await device(t), b = await device(t); await adopt(from(a, older(theirs())), SINCE); await a.k.sync(); assert.equal(await movedOf(a.mine), null); await b.k.sync(); await adopt(from(b, older([[['astra', MAYA], flat(50_000, { roads: ['9'] })]])), SINCE);
  assert.match((await movedOf(b.mine))!, /^This device’s older career had more/); assert.deepEqual([(await b.k.flat()).distance, (await b.k.flat()).roads], [50_000, ['7', '9']]); await seenMoved(b.mine); assert.equal(await movedOf(b.mine), null); assert.equal(await adopt(from(b, older(theirs())), SINCE), false);
});
test('a ride paused there is carried on with here, once. One of Fitness’s is left for Fitness', async () => {
  const d = await device(there()), o = older([[['ride-in-progress', MAYA], paused(600, { world: WORLD })]]); assert.equal(await adoptRide(from(d, o)), 'taken'); assert.equal(lengthOf(await d.mine.get(R)), 600); assert.equal(await adoptRide(from(d, o)), 'none');
  const e = await device(there()), f = older([[['ride-in-progress', MAYA], paused()]]); assert.equal(await adoptRide(from(e, f)), 'waiting'); assert.equal(await e.mine.get(R), undefined); assert.equal(f.all.size, 1);
});
test('closed before it’s marked, it’s done again and is the same ride', async () => {
  const d = await device(there()), o = older([[['ride-in-progress', MAYA], paused(600, { world: WORLD })]]), put = o.store.put; o.store.put = async () => { throw new Error('gone'); }; await assert.rejects(adoptRide(from(d, o))); o.store.put = put; assert.equal(await adoptRide(from(d, o)), 'taken'); assert.equal(lengthOf(await d.mine.get(R)), 600);
});
test('closed before it’s marked, and dealt with here by then: it doesn’t come back, or wait for ever', async () => {
  for (const next of [undefined, paused(9, { world: WORLD, start: NOW })]) {
    const d = await device(there()), o = older([[['ride-in-progress', MAYA], paused(600, { world: WORLD })]]), put = o.store.put; o.store.put = async () => { throw new Error('gone'); }; await assert.rejects(adoptRide(from(d, o))); o.store.put = put;
    await d.mine.change([], () => [[R, next]]); assert.equal(await adoptRide(from(d, o)), 'taken'); assert.equal(lengthOf(await d.mine.get(R)), next ? 9 : 0); assert.equal(await adoptRide(from(d, o)), 'none');
  }
});
test('one paused here already, or still being ridden in either: the older one waits its turn', async () => {
  const d = await device(there()), o = older([[['ride-in-progress', MAYA], paused(600, { world: WORLD })]]); for (const x of [{ there: false }, { here: false }]) assert.equal(await adoptRide(from(d, o, x)), 'waiting'); assert.equal(await d.mine.get(R), undefined);
  await d.k.store().put(['ride-in-progress', 'acc_maya'], paused(9, { world: WORLD, start: NOW })); assert.equal(await adoptRide(from(d, o)), 'waiting'); assert.equal(lengthOf(await d.mine.get(R)), 9); await d.k.store().del(['ride-in-progress', 'acc_maya']); assert.equal(await adoptRide(from(d, o)), 'taken');
});
test('ridden on there since it came, it’s taken again, unless it’s been ridden on here as well', async () => {
  const d = await device(there()), key = JSON.stringify(['ride-in-progress', MAYA]), o = older([[['ride-in-progress', MAYA], paused(600, { world: WORLD })]]); await adoptRide(from(d, o)); o.all.set(key, paused(700, { world: WORLD })); assert.equal(await adoptRide(from(d, o)), 'taken'); assert.equal(lengthOf(await d.mine.get(R)), 700);
  const on = paused(720, { world: WORLD }); on.ride.s.t = on.ride.s.t.map((t) => t > 700 ? t + 40 : t); await d.k.store().put(['ride-in-progress', 'acc_maya'], on); o.all.set(key, paused(900, { world: WORLD })); assert.equal(await adoptRide(from(d, o)), 'waiting'); assert.equal(lengthOf(await d.mine.get(R)), 720);
});
