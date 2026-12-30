// A trainer in the iPhone app, joined by Astra's own engine as if it were a browser's: what it says gets there, what it's told goes to the app, and when it's lost that's known.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { signal } from '@preact/signals';
import type { RideSensor, TrainerNow } from '../src/native.ts'; import { aimOf, appBluetooth, bikeData, hearts, type Joined, type TrainerDeps } from '../src/parts/ride/trainer.ts';
// @ts-expect-error (the engine is plain JavaScript)
const { Sensors, decodeSensor, pairFailure, simulationBytes } = await import('../../packages/astra/engine/ride-recorder.js');

const KESTREL: Joined = { id: '6f1c1f0e-3a54-4c55-9f1c-0d4b8a1f2c33', name: 'Kestrel 5' }, STRAP: Joined = { id: '0a1c1f0e-3a54-4c55-9f1c-0d4b8a1f2c44', name: 'Strap' }, tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
function app(more: Partial<TrainerNow> = {}) {
  const now = signal<TrainerNow | null>(null), asked: object[] = [], a = { now, asked, state: 'on' as 'on' | 'away', picks: KESTREL as Joined | null, was: {} as Partial<Record<'trainer' | 'heart', Joined>>, takes: true, off: false, is: { watts: 180, ...more } as Partial<TrainerNow>,
    see: (x: Partial<TrainerNow> = {}): TrainerNow => ({ found: [{ ...KESTREL, state: a.state, steers: true }], range: [25, 1500], ...a.is, ...x }), says: (x: Partial<TrainerNow> = {}) => { now.value = a.see(x); } };
  const d: TrainerDeps = {
    now, choose: async () => a.picks, joined: async () => a.was, join: (role, one) => { a.was = { ...a.was, [role]: one }; },
    ask: (async (what: string, body: { how: string; watts?: number; grade?: number; free?: true }) => { asked.push({ what, ...body }); if (what === 'ride.sensors') return { sensors: [{ ...STRAP, gives: ['hr'], state: 'on' }] }; if (body.how === 'aim') { if (a.off) throw Object.assign(new Error(), { code: 'off' }); const { how: _, ...aim } = body; a.is = { ...a.is, aim: a.takes ? aim as TrainerNow['aim'] : undefined }; } return a.see(); }) as TrainerDeps['ask'],
  };
  return Object.assign(a, { bluetooth: appBluetooth(d), aims: () => asked.filter((x) => (x as { how: string }).how === 'aim').map(({ what: _, how: __, ...x }: any) => x) });
}

test('what it says is what the engine reads, and what it hasn’t got isn’t there', () => {
  assert.deepEqual(decodeSensor('trainer', bikeData({ speed: 30.24, cadence: 88.5, watts: 211 })), { spd: 3024 / 360, cad: 88.5, pwr: 211 }); assert.deepEqual(decodeSensor('trainer', bikeData({ watts: 0 })), { pwr: 0 }); assert.deepEqual(decodeSensor('trainer', bikeData({ cadence: 90 })), { cad: 90 }); assert.equal(bikeData({}), null);
});
test('a slope goes as it is on tarmac, a rougher road as a little more of one, and only what a trainer can be told goes at all', () => {
  const at = (grade: number, rolling: number) => aimOf(simulationBytes(grade, rolling).bytes); assert.deepEqual(at(4.5, 45), { how: 'aim', grade: 4.5 }); assert.deepEqual(at(-3, 45), { how: 'aim', grade: -3 }); assert.deepEqual(at(0, 100), { how: 'aim', grade: .55 });
  assert.deepEqual(aimOf(new Uint8Array([5, 250, 0])), { how: 'aim', watts: 250 }); assert.deepEqual(aimOf(new Uint8Array([8, 2])), { how: 'aim', free: true }); assert.equal(aimOf(new Uint8Array([0])), null); assert.equal(aimOf(new Uint8Array([4, 10])), undefined, 'a level isn’t one of the app’s');
});
test('the engine joins it, rides on it, holds a power and lets it go', async () => {
  const a = app(), s = new Sensors(a.bluetooth, true), lost: string[] = []; await s.pair('trainer', () => {}, (why: string) => lost.push(why)); const item = s.devices.get('trainer'), t = item.control; assert.deepEqual(a.was.trainer, KESTREL); assert.deepEqual(t.ranges.erg, { min: 25, max: 1500, step: 1 }); assert.ok(t.ranges.terrain); assert.equal(t.ranges.level, undefined); assert.equal(item.supportsPower, true);
  a.says({ watts: 211, cadence: 88, speed: 30 }); assert.deepEqual(s.metrics(performance.now(), 2105), { hr: null, pwr: 211, cad: 88, spd: 3000 / 360 }); await t.begin({ reading: () => item.received }); assert.ok(t.active); await t.set('erg', 240); assert.deepEqual(a.aims(), [{ watts: 240 }]); assert.equal(t.target, 240);
  await t.stop(true); assert.deepEqual(a.aims().at(-1), { free: true }); a.says({ aim: { free: true } }); a.says({ aim: undefined }); a.says({ aim: undefined }); assert.deepEqual(lost, [], 'let go on purpose is nothing lost'); s.close();
});
test('a slope follows the road', async () => {
  const a = app(), s = new Sensors(a.bluetooth, true); await s.pair('trainer', () => {}, () => {}); const { control: t, ...item } = s.devices.get('trainer'); a.says(); await t.begin({ reading: () => performance.now() }); assert.ok(item); await t.set('terrain', 4.5, 45); assert.deepEqual(a.aims(), [{ grade: 4.5 }]); s.close(); assert.deepEqual(a.aims().at(-1), { free: true }, 'shut without a stop, it’s still set free');
});
test('one that something else has taken hold of says so, once, and not for a word that crossed on the way', async () => {
  const a = app(), s = new Sensors(a.bluetooth, true), lost: string[] = []; await s.pair('trainer', () => {}, (why: string) => lost.push(why)); const item = s.devices.get('trainer'), t = item.control; a.says(); await t.begin({ reading: () => item.received }); await t.set('erg', 200);
  a.says({ aim: undefined }); a.says(); a.says({ aim: undefined }); assert.deepEqual(lost, []); a.says({ aim: undefined }); assert.equal(lost.length, 1); assert.match(lost[0]!, /control lost/); a.says({ aim: undefined }); a.says({ aim: undefined }); assert.equal(lost.length, 1); s.close();
});
test('one it won’t take is a refusal', async () => { const a = app(), s = new Sensors(a.bluetooth, true); await s.pair('trainer', () => {}, () => {}); const t = s.devices.get('trainer').control; a.says(); a.takes = false; await assert.rejects(t.call([5, 200, 0]), /refused/); s.close(); });
test('one that’s gone for a moment didn’t answer, which isn’t a refusal, so the ride goes on', async () => { const a = app(), s = new Sensors(a.bluetooth, true); await s.pair('trainer', () => {}, () => {}); const t = s.devices.get('trainer').control; a.says(); a.off = true; await assert.rejects(t.call([5, 200, 0]), /did not respond/); s.close(); });
test('one that goes away is lost, and can be joined again with nothing asked', async () => {
  const a = app(), s = new Sensors(a.bluetooth, true), lost: string[] = []; await s.pair('trainer', () => {}, (why: string) => lost.push(why)); a.says(); a.state = 'away'; a.says(); assert.match(lost[0]!, /disconnected/); assert.equal(s.devices.size, 0); await assert.rejects(s.pair('trainer', () => {}, () => {}, KESTREL.id)); a.state = 'on'; a.picks = null; await s.pair('trainer', () => {}, () => {}, KESTREL.id); assert.equal(s.devices.size, 1); s.close();
});
test('a strap’s heart rate comes with the trainer’s, and it’s the app that listens', async () => {
  const a = app({ heart: undefined }), s = new Sensors(a.bluetooth, true); a.picks = STRAP; await s.pair('heart', () => {}, () => {}); assert.deepEqual(a.asked, [{ what: 'ride.sensors', how: 'use', id: STRAP.id }, { what: 'trainer', how: 'find' }]); a.says(); assert.equal(s.metrics(performance.now(), 2105).hr, null); a.says({ heart: 148 }); assert.equal(s.metrics(performance.now(), 2105).hr, 148); s.close(); await tick();
  assert.deepEqual(hearts([{ id: 'a', name: 'A', gives: ['hr'], state: 'on' }, { id: 'b', name: 'B', gives: [], state: 'found' }, { id: 'c', name: 'C', gives: ['pwr'], state: 'found' }] satisfies RideSensor[]).map((x) => x.id), ['a', 'b']);
});
test('shutting the list says nothing, and what the app can’t join says so', async () => {
  const a = app(), s = new Sensors(a.bluetooth, true), why = async (kind: string) => pairFailure(await s.pair(kind, () => {}, () => {}).then(() => null, (e: Error) => e)); a.picks = null; assert.equal(await why('trainer'), ''); assert.match(await why('power'), /can’t join one of those/); s.close();
});
