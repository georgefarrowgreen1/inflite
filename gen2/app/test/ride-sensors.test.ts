// A ride the page records inside the iPhone app, with what the app hears of their sensors: a pretend app answers, on the recorder's own pretend device.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { RideSensor } from '../src/native.ts'; import { appSensors, valuesOf } from '../src/parts/ride/app-sensors.ts'; import type { Now } from '../src/parts/ride/runner.ts'; import { device } from './ride-world.ts';

const strap = (more: Partial<RideSensor> = {}): RideSensor => ({ id: 's1', name: 'Strap', gives: ['hr'], state: 'on', mine: true, now: { hr: 142 }, ...more }), meter = (more: Partial<RideSensor> = {}): RideSensor => ({ id: 's2', name: 'Pedals', gives: ['pwr', 'cad'], state: 'on', mine: true, now: { pwr: 214, cad: 88.4 }, ...more });
/** A tab in the app. `w.sensors` null: it's too old to say. */
function open(sensors: RideSensor[] | null) {
  const w = { sensors, asked: 0 }, d = device(), t = d.tab('acc_maya', { sensors: ({ now }) => appSensors({ now, who: () => t.me.peek()?.account ?? null, shown: () => !t.hidden.peek(), near: async () => { w.asked++; if (!w.sensors) throw new Error('wrong'); return { sensors: structuredClone(w.sensors), bluetooth: 'on' }; } }) });
  return { w, d, t, now: (): Now => t.r.now.value! };
}
test('indoors in the app, heart rate, power and cadence are shown and kept, and an hour of it isn’t short', async () => {
  const { w, d, t, now } = open([strap(), meter()]); assert.equal(t.r.sensors.can, false); await d.pass(5000); assert.equal(w.asked, 0, 'nothing’s asked before it begins');
  await t.r.start({ sport: 'ride', indoor: true }); await d.pass(90e3); assert.deepEqual([now().where, now().hr, now().pwr, now().cad, now().metres], ['page', 142, 214, 88, 0]); assert.ok(w.asked >= 85 && w.asked <= 95, `asked once a second, not ${w.asked} times`);
  const { id } = now(), m = (await d.db.rows(id)).length; assert.ok(m >= 1); await t.r.finish(); const r = t.r.done.value!; assert.deepEqual([r.short, !!r.of.sensed], [false, true]); const n = w.asked; await d.pass(5000); assert.equal(w.asked, n, 'nor once it’s over');
});
test('one that goes quiet is a dash in a few seconds, and is back as it’s heard again', async () => {
  const { w, d, t, now } = open([strap(), meter()]); await t.r.start({ sport: 'ride', indoor: true }); await d.pass(10e3); w.sensors = [strap({ state: 'away', now: undefined }), meter()]; await d.pass(3000); assert.deepEqual([now().hr, now().pwr], [undefined, 214]);
  w.sensors = null; await d.pass(6000); assert.deepEqual([now().hr, now().pwr, now().cad], [undefined, undefined, undefined], 'an answer isn’t believed for long'); w.sensors = [strap(), meter()]; await d.pass(12e3); assert.deepEqual([now().hr, now().pwr], [142, 214]);
});
test('an app that can’t say is asked only now and then, and the time’s recorded all the same', async () => { const { w, d, t, now } = open(null); await t.r.start({ sport: 'ride', indoor: true }); await d.pass(60e3); assert.deepEqual([now().ms, now().hr], [60e3, undefined]); assert.ok(w.asked <= 7, `${w.asked}`); });
test('of theirs that are on, the first that gives a thing is the one', () => { assert.deepEqual(valuesOf({ sensors: [strap({ mine: false, now: { hr: 90 } }), strap({ state: 'found', now: { hr: 91 } }), strap({ now: { hr: 0 } }), strap()] }), { hr: 0 }); });
test('an answer meant for somebody else is let go by, and one that never comes doesn’t stop the asking', async () => {
  let at = 0, who = 'acc_maya', n = 0; const waits: ((x: RideSensor[]) => void)[] = [], s = appSensors({ now: () => at, who: () => who, shown: () => true, near: () => { n++; return new Promise((ok) => { waits.push((sensors) => ok({ sensors })); }); } }), turn = () => new Promise((ok) => setImmediate(ok));
  assert.deepEqual(s.values(), {}); who = 'acc_tom'; waits[0]!([strap()]); await turn(); assert.deepEqual(s.values(1), {}); at = 1000; s.values(); assert.equal(n, 2); at = 5000; s.values(); assert.equal(n, 2); at = 10_000; s.values(); assert.equal(n, 3); waits[2]!([strap()]); await turn(); waits[1]!([strap({ now: { hr: 60 } })]); await turn(); assert.deepEqual(s.values(), { hr: 142 }); who = 'acc_maya'; assert.deepEqual(s.values(), {});
});
