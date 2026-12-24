// Once Fitness is here, what Garmin and Strava go on giving the older one: it only fetches their files, and a page of its own reads them,
// so for somebody who never opens it again each has to be read here.
import assert from 'node:assert/strict'; import { beforeEach, describe, test } from 'node:test';
import type { Act } from '../../../tools/older/fitness.d.mts'; import type { Fit, Src } from '../src/fitness/work.ts';
import { HOUR, MIN, at, day, pretend, stage, type Stage } from './carry-fit.ts'; import { five } from './carry-whole.ts';

beforeEach(() => pretend());
const on = async () => { const s = await stage(); await five(s); s.settle(); await s.until('here', 'on'); s.wait(HOUR); return s; }, titles = async (s: Stage) => (await s.list()).activities.map((x) => x.title), acts = (s: Stage) => s.state.list('act/maya/').map(([, a]) => a as Act), waits = (s: Stage) => ['garmin', 'strava'].map((x) => s.state.list(`wait/${x}/maya/`).length);

describe('a ride the older one has been given, and nobody’s opened it to read', () => {
  test('comes from Garmin and from Strava at the next look, once, with its recording, and stays where it is there', async () => {
    const s = await on(); s.waits('g555', at(-1, 7), { name: 'Along the Ouse' }); s.waits('s666', at(-1, 18), { name: 'Home the long way' });
    const a = await s.carry('here'); assert.equal(a.state, 'on'); assert.ok(a.next! <= 3600); assert.deepEqual(a.parts[0], { id: 'activities', name: 'Activities', there: 7, here: 7 }); assert.deepEqual((await titles(s)).slice(0, 2), ['Home the long way', 'Along the Ouse']); assert.equal((await titles(s)).length, 7);
    for (const t of ['Along the Ouse', 'Home the long way']) { const f = (await s.rows<Fit>('SELECT a.* FROM fit_activities a JOIN items i ON i.id = a.item WHERE i.title = ?1', t))[0]!; assert.ok(f.file && f.streams, t); assert.ok(f.load > 0, t); }
    assert.deepEqual((await s.rows<Src>("SELECT * FROM fit_sources WHERE ref IN ('555', '666') ORDER BY source")).map((x) => `${x.source} ${x.ref}`), ['garmin 555', 'strava 666']); assert.deepEqual(waits(s), [1, 1]); assert.equal(acts(s).length, 5);
    s.wait(HOUR); const v = await s.alive(); await s.carry('here'); assert.deepEqual(await s.alive(), v); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('one that’s here already, by its own connection, isn’t doubled; and one they’ve removed here stays removed', async () => {
    const s = await on(); await s.apply('garmin', [s.says('777', at(-1, 6), { title: 'Early' })]); s.waits('g777', at(-1, 6), { name: 'Early' }); s.waits('g778', at(-1, 12), { name: 'Lunch' }); await s.carry('here'); assert.deepEqual((await titles(s)).slice(0, 2), ['Lunch', 'Early']); assert.equal((await titles(s)).length, 7);
    const l = (await s.list()).activities[0]!; await s.core.ok(s.me, 'items.remove', { params: { id: l.id }, query: { version: (await s.item(l.id))!.version } }); s.wait(HOUR); await s.carry('here'); assert.equal((await titles(s)).length, 6);
  });
  test('when somebody opens the older one after all, and it reads it, it’s still one ride here', async () => {
    const s = await on(); s.waits('g555', at(-1, 7), { name: 'Along the Ouse' }); await s.carry('here'); s.state.delete('wait/garmin/maya/555'); await s.ride('g555', at(-1, 7), { name: 'Along the Ouse' }); s.wait(HOUR);
    const a = await s.carry('here'); assert.deepEqual(a.parts[0], { id: 'activities', name: 'Activities', there: 6, here: 6 }); assert.equal((await titles(s)).length, 6); s.alter('g555', { name: 'Named there' }); s.wait(HOUR); await s.carry('here'); assert.equal((await titles(s))[0], 'Named there');
  });
  test('one that it lets go of before it could be read here is nothing that’s missing', async () => {
    const s = await on(); s.waits('g555', at(-1, 7), { cut: true, kind: 'gpx' }); await s.carry('here'); s.state.delete('wait/garmin/maya/555'); for (let i = 0; i < 8; i++) { s.wait(HOUR * 6); const a = await s.carry('here'); assert.ok(a.left.every((x) => !/couldn’t be brought/.test(x)), a.left.join()); assert.equal(a.stuck, 0); }
  });
  test('it names fifty at a time. When it’s full, those that are here are put in its own list as its page would have, so that the next ones are named, and nothing’s lost there', async () => {
    const s = await on(); for (let i = 0; i < 60; i++) s.waits(`g${1000 + i}`, at(-1, 1) - (60 - i) * 2 * HOUR, { name: `Waited ${i}`, secs: 300 });
    for (let i = 0; i < 30 && (await titles(s)).length < 65; i++) { const a = await s.carry('here'); s.wait(Math.max(5 * MIN, a.next! * 1000)); }
    const all = await titles(s); assert.equal(all.length, 65); assert.equal(new Set(all).size, 65); const kept = acts(s).filter((a) => /^g10\d\d$/.test(a.id)); assert.equal(kept.length + waits(s)[0]!, 60); assert.ok(waits(s)[0]! < 50); assert.ok(kept.every((a) => (a.sum as { secs: number }).secs === 300 && a.type === 'fit' && a.name.startsWith('Waited')));
  });
  test('nights its Garmin and its Apple Health go on giving come too, and one somebody’s written here isn’t touched', async () => {
    const s = await on(), had = s.state.get<{ garmin?: object[]; health?: object[] }>('well/maya')!, n = { day: day(1), hrv: 71, hrv_lo: 55, hrv_hi: 80, rhr: 46, sleep: 7 * 3600, score: 84 }; s.wait(24 * HOUR); await s.core.ok(s.me, 'fitness.night', { params: { day: day(1) }, body: { minutes: 300 } } as never); s.state.put('well/maya', { garmin: [...had.garmin ?? [], n], health: [...had.health ?? [], { day: day(1), rhr: 45 }] });
    await s.carry('here'); assert.deepEqual(await s.rows('SELECT source, hrv, rest, minutes, score FROM fit_nights WHERE day = ?1 ORDER BY source', day(1)), [{ source: 'apple-health', hrv: null, rest: 45, minutes: null, score: null }, { source: 'garmin', hrv: 71, rest: 46, minutes: 420, score: 84 }, { source: 'you', hrv: null, rest: null, minutes: 300, score: null }]);
  });
});
