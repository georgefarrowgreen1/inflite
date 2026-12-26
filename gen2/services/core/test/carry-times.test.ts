// A recording with a reading only every half a minute: the older Fitness has it as hardly moving, 36 km in one second say. That can't
// be, so it's ours that comes across for those, and only for those; and everything else of the older one's stays as it was there.
import assert from 'node:assert/strict'; import { beforeEach, describe, test } from 'node:test';
import type { Act } from '../../../tools/older/fitness.d.mts'; import { recast } from '../src/fitness/same.ts'; import { known, numbersFor, type Fit } from '../src/fitness/work.ts';
import { HOUR, at, pretend, shown, stage, type Stage } from './carry-fit.ts'; import { ctx } from './scene.ts';

beforeEach(() => pretend());
const none = { watts: undefined, beats: undefined }, sums = (a: Act) => a.sum as Record<string, number | undefined>;
/** Four that can't be, by what their load is from, and three whose times are the older one's to say. */
async function rides(s: Stage) {
  const plain = await s.ride('i-plain', at(-2, 8), { ...none, name: 'Plain', secs: 4500, every: 30, kind: 'tcx' }), power = await s.ride('g201', at(-4, 8), { name: 'Power', secs: 5400, every: 30, kind: 'tcx' }), run = await s.ride('s202', at(-6, 8), { name: 'Run', sport: 'run', watts: undefined, speed: 3, secs: 2700, every: 30, kind: 'gpx' }), other = await s.ride('i-other', at(-8, 8), { ...none, name: 'Another way', secs: 3000, every: 30, kind: 'tcx', off: 9 });
  const usual = await s.ride('g203', at(-10, 8), { name: 'Usual', secs: 3600 }), slow = await s.ride('g204', at(-12, 8), { name: 'Unlikely', secs: 3600 }), away = await s.ride('g205', at(-14, 8), { name: 'Mostly stopped', secs: 3600 });
  // (28.8 km in 25 minutes is 69 km/h, and in 20 it's 86: nobody does that round Lewes, and somebody could)
  for (const [a, moving] of [[slow, 1500], [away, 1200]] as const) { a.sum = { ...a.sum, moving }; s.alter(a.id, { sum: a.sum }); }
  return { plain, power, run, other, usual, slow, away };
}
const fits = async (s: Stage) => new Map((await s.rows<Fit>('SELECT * FROM fit_activities')).map((f) => [(JSON.parse(f.was!) as Act).id, { ...f, of: JSON.parse(f.sums) as Record<string, number | undefined> }]));
const OFF = /come out a little differently/, SAID = '3 activities come out a little differently when they’re worked out again: Another way, Unlikely and Mostly stopped. The older InFlite’s figures are the ones shown.';

describe('a time that can’t be right', () => {
  test('is ours, and only that is, and nobody’s told that the ride differs for it', async () => {
    const s = await stage(), a = await rides(s); for (const x of [a.plain, a.power, a.run, a.other]) assert.ok(sums(x).moving! <= 1, `${x.name} hardly moved there`); const c = await s.until('copy', 'checked');
    assert.deepEqual(c.parts.slice(0, 2).map((p) => [p.there, p.here]), [[7, 7], [7, 7]]); assert.equal(c.stuck, 0); assert.deepEqual(c.left.filter((x) => OFF.test(x)), [SAID]); assert.deepEqual(c.differs, [], 'the figures shown are the ones they had, so nobody’s asked about it');
    const f = await fits(s); for (const [x, secs] of [[a.plain, 4501], [a.power, 5401], [a.run, 2701], [a.other, 3001]] as const) {
      const n = f.get(x.id)!, was = sums(x); assert.equal(n.seconds, secs); assert.equal(n.of.moving, secs); assert.ok(Math.abs(n.of.avgSpd! - was.dist! / secs) < .01, `${n.of.avgSpd}`); assert.equal(n.metres, was.dist); assert.equal(n.load, Math.round(was.tss!)); assert.equal(n.of.tss, was.tss); assert.equal(n.of.np, was.np); assert.equal(n.of.avgHr, was.avgHr); assert.equal(n.of.secs, was.secs);
      // (kept beside it as it was there)
      assert.equal((JSON.parse(n.was!) as { sum: { moving: number } }).sum.moving, was.moving);
    }
    for (const x of [a.usual, a.slow, a.away]) { const n = f.get(x.id)!, was = sums(x); assert.equal(n.seconds, was.moving); assert.equal(n.of.moving, was.moving); assert.equal(n.of.avgSpd, was.avgSpd); }
  });
  test('shows the same once it’s here, back there, and here again, and nothing says it changed', async () => {
    const s = await stage(), a = await rides(s); await s.apply('gen1-fitness', [s.says1(a.plain), s.says1(a.run), s.says1(a.slow)]); const lines = () => s.one<number>("SELECT count(*) FROM journal WHERE did = 'changed'"), minutes = async () => Object.fromEntries((await s.alive()).map((r) => [r.title, (JSON.parse(r.data) as { minutes?: number }).minutes]));
    const first = await s.until('here', 'on'), here = { Plain: 75, Power: 90, Run: 45, 'Another way': 50, Usual: 60, Unlikely: 25, 'Mostly stopped': 20 }; assert.deepEqual(await minutes(), here); const list = async () => (await s.list()).activities.map(({ title, minutes, distance, load }) => ({ title, minutes, distance, load })), was = await list(), before = await fits(s);
    await s.until('back', 'back'); assert.deepEqual(await minutes(), here); const n = await lines(); await s.apply('gen1-fitness', [a.plain, a.power, a.run, a.other].map((x) => s.says1(x))); assert.deepEqual(await minutes(), here); assert.equal(await lines(), n, 'what it says of them there is what’s here');
    const again = await s.until('here', 'on'); assert.deepEqual(again.parts, first.parts); assert.deepEqual(await list(), was); const after = await fits(s); for (const [id, f] of after) { assert.equal(f.seconds, before.get(id)!.seconds); assert.deepEqual(f.of, before.get(id)!.of); }
    s.wait(HOUR); const v = await shown(s); await s.carry('here'); assert.deepEqual(await shown(s), v);
  });
  test('one that’s added there after the switch has ours too', async () => {
    const s = await stage(); await rides(s); await s.until('here', 'on'); s.wait(HOUR); const a = await s.ride('i-late', at(-1, 7), { ...none, name: 'Late', secs: 4500, every: 30, kind: 'tcx' }); assert.equal((await s.carry('here')).state, 'on'); const f = (await fits(s)).get('i-late')!; assert.equal(f.seconds, 4501); assert.equal(f.of.moving, 4501); assert.equal(f.metres, sums(a).dist); assert.equal(f.load, sums(a).tss);
    // (given another name there, which is written over it: its time stays)
    s.alter('i-late', { name: 'Late, and named' }); s.wait(HOUR); await s.carry('here'); const n = (await fits(s)).get('i-late')!; assert.equal(n.seconds, 4501); assert.equal((await s.item(n.item))!.title, 'Late, and named');
  });
  test('one copied before this was mended is copied again, and holds nothing up for longer than that', async () => {
    const s = await stage(), a = await rides(s); await s.until('copy', 'checked'); const f = (await fits(s)).get(a.plain.id)!;
    await s.run("UPDATE fit_activities SET seconds = 1, sums = json_set(sums, '$.moving', 1, '$.avgSpd', 36000) WHERE item = ?1", f.item); await s.run("UPDATE carried SET more = json_set(more, '$.off', json('[\"time\"]')) WHERE ref = ?1", a.plain.id);
    s.wait(HOUR); const c = await s.until('copy', 'checked', { turns: 6 }); assert.equal(c.stuck, 0); assert.equal(c.parts[0]!.here, 7); assert.deepEqual(c.left.filter((x) => OFF.test(x)), [SAID]); assert.equal((await fits(s)).get(a.plain.id)!.seconds, 4501); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('nor does one that had been here before that, and went back: the second time it has ours', async () => {
    const s = await stage(), a = await rides(s); await s.until('here', 'on'); await s.until('back', 'back'); const f = (await fits(s)).get(a.plain.id)!;
    await s.run("UPDATE fit_activities SET seconds = 1, sums = json_set(sums, '$.moving', 1, '$.avgSpd', 36000), wrote = json_set(wrote, '$.minutes', 0) WHERE item = ?1", f.item); await s.run("UPDATE items SET data = json_set(data, '$.minutes', 0) WHERE id = ?1", f.item);
    const c = await s.until('here', 'on', { turns: 8 }); assert.equal(c.stuck, 0); assert.equal((await fits(s)).get(a.plain.id)!.seconds, 4501); assert.equal((JSON.parse((await s.item(f.item))!.data) as { minutes: number }).minutes, 75); assert.equal((await s.list()).activities.length, 7); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('where ours can’t be either, the older one’s stays, and both sides still agree', async () => {
    // (a file nobody can read, so there's no reading of ours; and one said to be further than anyone goes in the whole of it)
    const s = await stage(), cut = await s.ride('i-cut', at(-2, 8), { name: 'Cut', secs: 4500, every: 30, cut: true }), far = await s.ride('i-far', at(-4, 8), { ...none, name: 'Too far', secs: 1800 }); for (const x of [cut, far]) { x.sum = { ...x.sum, moving: 1, dist: 9e6 }; s.alter(x.id, { sum: x.sum }); }
    const c = await s.until('copy', 'checked', { turns: 6 }); assert.equal(c.stuck, 0); assert.deepEqual(c.parts[0], { id: 'activities', name: 'Activities', there: 2, here: 2 }, c.left.join('\n')); assert.deepEqual([...(await fits(s)).values()].map((f) => f.seconds), [1, 1]);
  });
});
test('worked out again from its recording, as for a new FTP, it’s the same time', async () => {
  const s = await stage(), a = await rides(s); await s.until('here', 'on'); const c = ctx(s.env, s.me, s.now()), f = (await fits(s)).get(a.plain.id)!; await recast(c, s.me.account, await numbersFor(c, s.me.account), (await known(s.db, [f.item])).get(f.item)!); assert.equal((await fits(s)).get(a.plain.id)!.seconds, 4501);
});
