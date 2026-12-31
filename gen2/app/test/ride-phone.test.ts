// A ride the iPhone app records: what the page asks, which is what the app's own tests take (ios/Fixtures/bridge.json), how it draws one, and
// how all of it is brought here before the app may let it go. The app is played here, and works its rides out by the plain rules of ride-fixture.test.ts.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { device, settle } from './ride-world.ts'; import { BODY, START, along, mark } from './ride-made.ts';
import { forgetRides, memoryRides, packed, unsaved, type Mark, type Reading } from '../src/parts/ride/db.ts'; import { whole, type RideSport } from '../src/parts/ride/machine.ts'; import { missedSaid, restsSaid } from '../src/parts/ride/say.ts'; import { phoneSource } from '../src/parts/ride/phone-source.ts';
import type { RideNow } from '../src/native.ts'; const { app, fresh, plug, signIn } = await import('./native-world.ts'), native = await import('../src/native.ts');

const F = JSON.parse(readFileSync(join(import.meta.dirname, '../../ios/Fixtures/bridge.json'), 'utf8')) as { good: { say: string; message: Record<string, unknown> }[] };
const R = JSON.parse(readFileSync(join(import.meta.dirname, '../../ios/Fixtures/ride.json'), 'utf8')) as { start: number; cases: { name: string; sport: RideSport; marks: [number, Mark['is']][]; readings: (number | null)[][]; at: number; makes: { ms: number; moving: number; metres: number; climb: number } }[] };
const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, not ${b}`), sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
/** The app's half: one ride at a time, its rows, and what's been let go of. */
interface Kept { id: string; account: string; sport: RideSport; started: number; readings: Reading[]; marks: Mark[]; cut?: number; rests?: true; missed?: number }
function iphone({ can = true, piece = 8000 } = {}) {
  const w = { rides: [] as Kept[], wrong: 0, gone: [] as string[], asked: [] as string[] }, state = (r: Kept): RideNow['state'] => r.marks.some((m) => m.is === 'end') ? 'finished' : r.marks.findLast((m) => m.is !== 'lap' && m.is !== 'gap' && m.is !== 'low')!.is === 'pause' ? 'paused' : 'on';
  const now = (r: Kept): RideNow => { const m = whole({ sport: r.sport, indoor: false, started: r.started }, r.readings, r.marks), t = m.now(); return { id: r.id, account: r.account, sport: r.sport, state: state(r), ms: t.ms, moving: t.moving, metres: m.metres, climb: m.climb, spd: m.speed(m.last), acc: m.acc, battery: .7, rows: r.readings.length, ...(r.cut ? { cut: r.cut } : {}), ...(r.rests ? { rests: r.rests } : {}), ...(r.missed ? { missed: r.missed } : {}) }; }, of = (id: unknown) => { const r = w.rides.find((x) => x.id === id); if (!r) throw new Error('failed'); return r; };
  Object.assign(app.does, {
    'ride.start': (m: { id: string; account: string; sport: RideSport }) => { const at = Number(m.id.split('-')[1]); w.rides.push({ id: m.id, account: m.account, sport: m.sport, started: at, readings: [], marks: [{ at, is: 'start' }] }); return now(w.rides.at(-1)!); },
    'ride.look': () => { const mine = w.rides.filter((r) => r.account === 'acc_maya'), r = mine.find((x) => state(x) !== 'finished') ?? mine[0]; return r ? now(r) : null; }, 'ride.mark': (m: { id: string; is: Mark['is'] }) => { const r = of(m.id), at = Math.max(r.readings.at(-1)?.ms ?? 0, r.marks.at(-1)!.at) + 1; r.marks.push({ at: r.cut && m.is === 'end' ? r.cut : at, is: m.is }); if (m.is === 'resume') { delete r.cut; delete r.rests; } return now(r); },
    'ride.rows': (m: { id: string; from: number }) => { const r = of(m.id), some = r.readings.slice(m.from, m.from + piece), next = m.from + some.length, done = next >= r.readings.length, bytes = new Uint8Array(packed(some)); if (w.wrong-- > 0) bytes[3]! ^= 1; return { rows: Buffer.from(bytes).toString('base64'), next, whole: done, ...(done ? { marks: r.marks, ...(state(r) === 'finished' ? { sha256: sha(new Uint8Array(packed(r.readings))) } : {}) } : {}) }; },
    'ride.done': (m: { id: string }) => { if (state(of(m.id)) !== 'finished') throw new Error('busy'); w.gone.push(m.id); w.rides = w.rides.filter((r) => r.id !== m.id); return null; },
  }); (app.hello.can as { ride?: boolean }).ride = can; return Object.assign(w, { now, says: (r: Kept) => { app.says({ t: 'ride', now: now(r) }); } });
}
const source = () => phoneSource({ can: native.ridesHere, ride: native.ride, look: native.lookForRide, done: native.rideDone, ask: native.ask });
/** Someone with InFlite open in the app. */
async function open(o: Parameters<typeof iphone>[0] = {}, db = memoryRides()) { await fresh(); const w = iphone(o); plug(); native.begin(); await signIn({ account: 'acc_maya' }); const d = device(db), tab = () => d.tab('acc_maya', { phone: source() }); return { w, d, tab, t: tab() }; }

test('what it asks is what the app takes, with nothing said that has nothing in it', async () => {
  const { w, t } = await open(); await t.r.start({ sport: 'run', name: 'Out and back', line: '_p~iF~ps|U_ulLnnqC', steps: [{ name: 'Easy', seconds: 300, cue: undefined }, { name: 'Harder', seconds: 60, watts: [200, 220] }], aloud: true }); const id = t.r.now.value!.id; await t.r.lap(); await t.r.pause(); await t.r.carryOn(); await t.r.finish(); await settle();
  const like = (say: string) => F.good.find((g) => g.say === say)!.message, whole = like('one with a workout, a route, laps and everything said'), start = app.asked('ride.start')[0]! as unknown as typeof whole; for (const k of Object.keys(start)) assert.ok(k in whole, k); for (const [k, v] of Object.entries(start.words as object)) { assert.ok(k in (whole.words as object) || ['name', 'time'].includes(k), k); assert.ok(typeof v === 'string' && v.length <= 200, k); }
  assert.deepEqual([start.lap, start.steps, start.account, /^itm_ride-\d+-[0-9a-f]{12}$/.test(id)], [1000, [{ name: 'Easy', seconds: 300 }, { name: 'Harder', seconds: 60, watts: [200, 220] }], 'acc_maya', true]); assert.deepEqual(app.asked('ride.mark').map((m) => Object.keys(m).sort().join()), Array.from({ length: 4 }, () => Object.keys(like('paused')).sort().join())); assert.deepEqual(app.asked('ride.mark').map((m) => m.is), ['lap', 'pause', 'resume', 'end']); assert.deepEqual([Object.keys(app.asked('ride.rows')[0]!).sort(), Object.keys(app.asked('ride.done')[0]!).sort()], [Object.keys(like('and after that')).sort(), Object.keys(like('the page has it all')).sort()]); assert.deepEqual(w.gone, [id]);
});
test('the same rows make the same ride in both', async () => {
  for (const c of R.cases) {
    const { w, d, t } = await open(); const id = `itm_ride-${R.start}-${'a'.repeat(12)}`, readings = c.readings.map(([s, lat, lon, acc, spd, ele, eleAcc]) => ({ ms: R.start + s! * 1000, ...Object.fromEntries(Object.entries({ lat, lon, acc, spd, ele, eleAcc }).filter(([, v]) => v !== null && v !== undefined)) } as Reading)); const marks = c.marks.map(([s, is]) => ({ at: R.start + s * 1000, is })); if (marks.at(-1)!.is !== 'end') marks.push({ at: R.start + c.at * 1000, is: 'end' });
    w.rides.push({ id, account: 'acc_maya', sport: c.sport, started: R.start, readings, marks }); await t.r.look(); await settle(); const { of, ride } = t.r.done.value!; for (const [k, v] of Object.entries({ ...of.now(), metres: of.metres, climb: of.climb })) near(v, c.makes[k as 'ms'], .01, `${c.name}: ${k}`); assert.deepEqual([ride.where, ride.state, (await d.db.rows(id)).length > 0, w.gone], ['phone', 'finished', true, [id]]);
  }
});
test('it’s drawn as the app says it is, with its laps and its line, and the page keeps one row of its own for it', async () => {
  const { w, d, t } = await open(); await t.r.start({ sport: 'ride', session: 'itm_s1' }); const r = w.rides[0]!; assert.deepEqual([t.watching(), t.holding.value, d.key.is, (await d.db.rides('acc_maya')).map((x) => [x.where, x.session])], [0, null, r.id, [['phone', 'itm_s1']]]); assert.equal(await unsaved(d.db, 'acc_maya'), 1);
  r.readings.push(...along(1, 100, 7, 0, BODY).map((x) => ({ ...x, ms: x.ms }))); r.marks.push(mark(60, 'lap')); w.says(r); await d.pass(6000); const v = t.r.now.value!; near(v.metres, 693, 1); assert.deepEqual([v.state, v.laps.length, v.battery, t.r.fixes.value.length, v.session, v.quiet], ['on', 1, .7, 100, 'itm_s1', false]); near(v.lap.metres, 280, 8);
  // (told of from the lock screen, whatever this page thought)
  r.marks.push(mark(101, 'pause')); w.says(r); assert.equal(t.r.now.value!.state, 'paused'); await d.pass(60e3); near(t.r.now.value!.paused!, 60e3, 1500);
});
test('it’s all brought here, looked over, and only then let go of; what isn’t right is asked for again', async () => {
  const { w, d, t } = await open({ piece: 40 }); await t.r.start({ sport: 'ride' }); const r = w.rides[0]!; r.readings.push(...along(1, 100)); w.wrong = 1; await t.r.finish(); await settle(); const { ride, of } = t.r.done.value!; near(of.metres, 693, 1); assert.deepEqual([w.gone, ride.state, ride.name, t.holding.value], [[r.id], 'finished', 'Tuesday evening ride', 'Your ride isn’t saved yet.']);
  await t.r.save({ effort: 3 }); await settle(); assert.deepEqual([d.saved[0]!.effort, d.key.is, t.r.done.value, t.r.now.value], [3, null, null, null]);
  await t.r.start({ sport: 'ride' }); const s = w.rides[0]!; s.readings.push(...along(200, 300)); w.wrong = 99; await t.r.finish(); await settle(); assert.match(t.r.stuck.value!, /couldn’t all be brought here/); assert.deepEqual([w.gone.length, t.r.done.value, t.r.now.value!.state], [1, null, 'finished'], 'and the app has it still'); w.wrong = 0; await t.r.look(); await settle(); assert.equal(t.r.done.value!.ride.id, s.id); assert.equal(w.gone.length, 2); assert.equal(t.r.stuck.value, null);
});
test('finished on the lock screen, it’s waiting when InFlite’s next opened, even if the page never knew of it; and gone in the middle, it’s one ride', async () => {
  const { w, d, t, tab } = await open(); await settle(); assert.equal(t.r.now.value, null); t.die(); const r: Kept = { id: `itm_ride-${START}-${'b'.repeat(12)}`, account: 'acc_maya', sport: 'walk', started: START, readings: along(1, 200, 1), marks: [mark(0, 'start'), mark(200, 'end')] }; w.rides.push(r);
  // (it goes after the ride's here and before the app has heard)
  const does = app.does['ride.done']!; app.does['ride.done'] = () => { throw new Error('failed'); }; const a = tab(); await settle(); assert.equal(a.r.done.value!.ride.id, r.id); a.die(); app.does['ride.done'] = does; const b = tab(); await settle(); assert.deepEqual([b.r.done.value!.ride.id, w.gone, (await d.db.rides('acc_maya')).length, b.r.done.value!.of.count], [r.id, [r.id], 1, 200]); assert.equal(b.r.done.value!.ride.name, 'Tuesday evening walk');
});
test('one the phone stopped is offered as it is, and one nobody has any more isn’t shown', async () => {
  const { w, d, t, tab } = await open(); await t.r.start({ sport: 'ride' }); const r = w.rides[0]!; r.readings.push(...along(1, 50)); r.marks.push(mark(50, 'gap'), mark(50, 'pause')); r.cut = START + 50e3; w.says(r); assert.deepEqual([t.r.now.value!.cut, t.r.now.value!.state], [START + 50e3, 'paused']); await t.r.carryOn(); assert.equal(t.r.now.value!.cut, undefined);
  t.die(); w.rides = []; app.says({ t: 'ride', now: null }); const b = tab(); await settle(); assert.deepEqual([b.r.now.value, b.r.done.value, await d.db.rides('acc_maya')], [null, null, []]);
});
test('one the phone stopped that’s carried on by itself: it goes on, and what was missed is said once', async () => {
  const { w, d, t, tab } = await open(); await t.r.start({ sport: 'ride' }); const r = w.rides[0]!; r.readings.push(...along(1, 50)); w.says(r); assert.equal(t.r.missed.value, null);
  r.marks.push(mark(50, 'gap'), mark(50, 'pause'), mark(290, 'resume')); r.missed = 240e3; w.says(r); assert.deepEqual([t.r.now.value!.state, t.r.now.value!.cut, t.r.missed.value], ['on', undefined, 240e3]); assert.equal(missedSaid(240e3, 'ride'), 'Your iPhone stopped InFlite for 4 minutes. Your ride leaves that out.');
  t.r.missed.value = null; w.says(r); await d.pass(6000); w.says(r); assert.equal(t.r.missed.value, null, 'they’ve read it'); r.missed = 300e3; w.says(r); assert.equal(t.r.missed.value, 300e3, 'and again');
  // (the page goes and the app doesn’t, so it says the same to the next: what they hadn’t read is there still, and what they had isn’t)
  await settle(); t.die(); const a = tab(); await settle(); assert.equal(a.r.missed.value, 300e3); a.r.missed.value = null; await settle(); a.die(); const b = tab(); await settle(); w.says(r); assert.deepEqual([b.r.now.value!.state, b.r.missed.value], ['on', null]);
  r.missed = 60e3; w.says(r); assert.equal(b.r.missed.value, 60e3, 'one more is another'); await b.r.finish(); await settle(); assert.equal(b.r.done.value!.ride.state, 'finished'); await b.r.save({}); await settle(); assert.equal(b.r.missed.value, null);
});
test('signed out on purpose, what the app had is gone from here too; and an app that doesn’t know yet who’s here isn’t believed', async () => {
  const { w, d, t } = await open(); await t.r.start({ sport: 'ride' }); w.rides = []; await forgetRides(d.db, 'acc_maya'); t.me.value = null; await settle(); assert.deepEqual([t.r.now.value, d.key.is], [null, null]); t.me.value = { account: 'acc_maya', zone: 'Europe/London' }; await settle(); assert.equal(t.r.now.value, null); await t.r.start({ sport: 'ride', session: 'itm_s1', gear: 'gea_1' }); t.die();
  // (it says there's none until it's been told, and what's kept of it here is all that knows which session it was)
  let knows = false; const does = app.does['ride.look']!; app.does['ride.look'] = (m) => knows ? does(m) : null; app.says({ t: 'ride', now: null }); const b = d.tab('acc_maya', { phone: source(), ready: async (sure) => { knows ||= !!sure; } }); await settle(); assert.deepEqual([b.r.now.value?.session, (await d.db.rides('acc_maya'))[0]?.gear], ['itm_s1', 'gea_1']);
});
test('location that’s refused leads to Settings, and nothing’s begun', async () => { const { d, t } = await open(); app.does['ride.start'] = () => { throw new Error('blocked'); }; await assert.rejects(t.r.start({ sport: 'ride' }), (e: { field?: string; message: string }) => e.field === 'settings' && /Precise Location/.test(e.message)); assert.deepEqual([t.r.now.value, await d.db.rides('acc_maya'), d.key.is], [null, [], null]); });
test('an older app falls back to the page and says why', async () => {
  const { d, t } = await open({ can: false }); assert.deepEqual(await t.r.before(), { room: 'forgets', old: 'Update InFlite in the App Store to record with the screen off.' }); await t.r.start({ sport: 'ride' }); await t.go(20); assert.deepEqual([t.r.now.value!.where, t.watching(), app.asked('ride.start').length, (await d.db.rides('acc_maya'))[0]!.where, t.holding.value], ['page', 1, 0, 'page', 'Your ride is being recorded.']);
  const b = d.tab('acc_tom'); assert.equal((await b.r.before()).old, null, 'and a browser has nothing to update');
});
test('paused for more than a day, it can be finished and not carried on with, whether or not its readings have come', async () => {
  const { w, d, t } = await open(); await t.r.start({ sport: 'ride' }); const r = w.rides[0]!; r.readings.push(...along(1, 50)); r.marks.push(mark(51, 'pause')); w.says(r); await d.pass(60e3); await t.r.carryOn(); assert.equal(t.r.now.value!.state, 'on');
  r.marks.push({ at: r.marks.at(-1)!.at + 1, is: 'pause' }); w.says(r); d.clock.wall += 9e7; d.clock.ticks += 9e7; await assert.rejects(t.r.carryOn(), /more than a day ago/); assert.equal(w.rides[0]!.marks.at(-1)!.is, 'pause'); await t.r.finish(); await settle(); assert.equal(t.r.done.value!.of.now().ms > 50e3, true);
});
test('paused for hours the app lets go of location: the page says so and for how long, and it’s carried on with nothing lost', async () => {
  const { w, d, t } = await open(); await t.r.start({ sport: 'run' }); const r = w.rides[0]!; r.readings.push(...along(1, 50)); r.marks.push(mark(51, 'pause')); w.says(r); await d.pass(60e3); assert.equal(t.r.now.value!.rests, undefined); t.die();
  // (a page that's opened again hours later hasn't seen it paused: the app's own mark says when that was)
  r.rests = true; d.clock.wall += 4 * 36e5; d.clock.ticks += 4 * 36e5; const b = d.tab('acc_maya', { phone: source() }); await settle(); await d.pass(6000); const v = b.r.now.value!; assert.deepEqual([v.state, v.rests, v.cut, v.ms], ['paused', true, undefined, 51e3]); near(v.paused!, 4 * 36e5, 60e3);
  assert.match(restsSaid(v), /^Your run is all kept\. Location and your sensors are off/); assert.match(restsSaid({ sport: 'ride', paused: 9e7 }), /more than a day ago.*you can finish it/); await b.r.carryOn(); assert.deepEqual([b.r.now.value!.state, b.r.now.value!.rests], ['on', undefined]); await b.r.finish(); await settle(); near(b.r.done.value!.of.metres, 343, 8);
});
