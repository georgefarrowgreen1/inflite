// What live says of a race: only ever forward, however often it's said and in whatever order.
import test from 'node:test'; import assert from 'node:assert/strict';
import { ada, iso, stage, tom } from './astra-scene.ts';

const at = (s: number) => iso(1_800_000_000_000 + s * 1000);
async function race() { const s = await stage(); await s.club(); const id = await s.make(ada, { space: 'spc_club' }); await s.enter(tom, id); return { ...s, id, row: async (who = 'acc_ada') => { const [r] = await s.rows<{ metres: number; stamp: number | null; sensor: number | null; finish: number | null }>('SELECT metres, stamp, sensor, finish FROM astra_entries WHERE account = ?1', who); return [r!.metres, r!.stamp && iso(r!.stamp), r!.sensor, r!.finish]; } }; }
const R = (metres: number, s: number, finish: number | null = null, sensor: boolean | null = true) => [{ account: 'acc_ada', metres, stamp: at(s), sensor, finish }];
test('twice, late and out of order: how far is the furthest, and a finish never changes', async () => {
  const s = await race(); await s.progress(s.id, R(500, 10)); await s.progress(s.id, R(500, 10)); assert.deepEqual(await s.row(), [500, at(10), 1, null]); await s.progress(s.id, R(300, 5)); assert.deepEqual(await s.row(), [500, at(10), 1, null]);
  await s.progress(s.id, R(21800, 90, 90500)); await s.progress(s.id, R(21800, 99, 80000)); await s.progress(s.id, R(900, 20)); assert.deepEqual(await s.row(), [21800, at(99), 1, 90500]); assert.deepEqual(await s.row('acc_tom'), [0, null, null, null], 'his is his own');
});
test('a sensor that was missing once is missing for good', async () => { const s = await race(); await s.progress(s.id, R(10, 1, null, null)); assert.equal((await s.row())[2], null); await s.progress(s.id, R(20, 2)); assert.equal((await s.row())[2], 1); await s.progress(s.id, R(30, 3, null, false)); await s.progress(s.id, R(40, 4)); await s.progress(s.id, R(50, 5, null, null)); assert.equal((await s.row())[2], 0); });
test('several readings of one rider in one go, and riders and races that aren’t there', async () => {
  const s = await race(); await s.progress(s.id, [...R(700, 9), ...R(200, 3, null, false), { account: 'acc_nobody' }, { account: 'acc_tom', metres: 50 }]); assert.deepEqual(await s.row(), [700, at(9), 0, null]); assert.equal((await s.row('acc_tom'))[0], 50); await s.progress('ast_none', R(1, 1)); assert.equal((await s.rows('SELECT * FROM astra_entries')).length, 2); await s.progress(s.id, []);
});
test('a finish is news to everyone with the race open, and how far somebody’s got isn’t', async () => {
  const s = await race(), touched = async (rows: ReturnType<typeof R>) => { const r = await s.core.call({ ...ada, via: 'system' }, 'astra.progress', { body: { event: s.id, rows } }); assert.ok(r.ok); return r.touched!.map((t) => `${t.kind} ${t.space}`).sort(); };
  assert.deepEqual(await touched(R(100, 1)), []); assert.deepEqual(await touched(R(21800, 90, 90000)), ['astra acc_ada', 'astra acc_tom', 'astra spc_club']); assert.deepEqual(await touched(R(21800, 90, 90000)), []);
});
test('it’s taken from live whoever it speaks as, as a race is no one rider’s', async () => { const s = await race(); await s.here(ada, 'back'); await s.progress(s.id, R(60, 1)); assert.equal((await s.row())[0], 60); });
test('what was heard of the ride before isn’t put down to the new one', async () => { const s = await race(); await s.rows('UPDATE astra_entries SET joined = 1800000050000 WHERE account = ?1', 'acc_ada'); await s.progress(s.id, R(21800, 40, 40000)); assert.deepEqual(await s.row(), [0, null, null, null]); await s.progress(s.id, R(60, 51)); assert.equal((await s.row())[0], 60); });
