// The recorder from the outside: what it shows and does when the signal goes, the screen's off, the page is closed, the clock's changed, or it's
// open twice. Its disk is ride-store.test.ts's, and saving is ride-save.test.ts's.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Now } from '../src/parts/ride/runner.ts'; import { crank, read, sensors, type Bluetooth } from '../src/parts/ride/sensors.ts'; import { rideName } from '../src/parts/ride/finish.ts';
import { memoryRides } from '../src/parts/ride/db.ts'; import { rideId } from '../src/parts/rides.ts'; import { START } from './ride-made.ts'; import { device, settle } from './ride-world.ts';

const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, not ${b}`), MIN = 60e3, now = (t: { r: { now: { value: Now | null } } }) => t.r.now.value!;

test('it begins at once without a place, counts from the first good one, and leaves out where the phone was an hour ago', async () => {
  const d = device(), t = d.tab(); t.r.ready(); assert.equal(t.r.place.value.is, 'finding'); t.at(0, { old: 36e5 }); assert.equal(t.r.place.value.is, 'finding'); t.at(0, { acc: 60 }); assert.deepEqual(t.r.place.value, { is: 'weak', near: 60 }); t.at(0); assert.deepEqual(t.r.place.value, { is: 'ready', near: 5 });
  await t.r.start({ sport: 'ride' }); assert.deepEqual([now(t).state, now(t).name, now(t).metres, t.watching(), t.awake.on, t.holding.value], ['on', 'Tuesday evening ride', 0, 1, 1, 'Your ride is being recorded.']); await d.pass(8000); assert.equal(now(t).ms, 8000); await t.go(20); near(now(t).metres, 133, 1); near(now(t).spd!, 7, .1); assert.equal(t.r.fixes.value.length, 20);
  await assert.rejects(t.r.start({ sport: 'run' }), /on already/); const at = now(t).ms; await t.r.pause(); assert.deepEqual([now(t).state, t.watching(), t.awake.on], ['paused', 0, 0]); await d.pass(5 * MIN); near(now(t).ms, at, 2); near(now(t).paused!, 5 * MIN, 1000); await t.r.carryOn(); await t.go(10); near(now(t).ms, at + 10e3, 10); near(now(t).metres, 133 + 63, 1);
});
test('with no signal time goes on, the speed isn’t guessed, and it’s asked for again', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); await t.go(30); const asked = d.asked.filter((x) => x === 'place').length; await d.pass(11_000); assert.equal(now(t).quiet, false); await d.pass(9000); assert.deepEqual([now(t).quiet, now(t).spd, now(t).ms, t.said.map((h) => h.is)], [true, null, 50e3, ['lost']]); assert.equal(d.asked.filter((x) => x === 'place').length, asked + 1); near(now(t).metres, 203, 1);
  t.at(7, { to: 350 }); await t.go(5); assert.deepEqual([now(t).quiet, t.said.at(-1)!.is], [false, 'found']); near(now(t).metres, 203 + 35, 1); await t.r.pause(); await t.r.finish(); assert.equal(t.r.done.value!.lost.times, 1); near(t.r.done.value!.lost.metres, 140, 8);
  // (and nothing that was only time is lost if the page goes meanwhile)
  const it = await d.db.marks(t.r.done.value!.ride.id); assert.deepEqual(it.map((m) => m.is), ['start', 'gap', 'pause', 'end']);
});
test('location that’s refused says so, and it can still be recorded', async () => { const d = device(), t = d.tab(); t.r.ready(); t.refuse(1); assert.equal(t.r.place.value.is, 'blocked'); await t.r.start({ sport: 'run' }); t.refuse(1); await d.pass(20e3); assert.deepEqual([t.r.place.value.is, now(t).ms, now(t).metres], ['blocked', 20e3, 0]); assert.equal((await d.db.rows(now(t).id)).length > 1, true, 'the time’s kept as it goes'); });
test('hidden for two minutes is a gap, and says how long; for ten seconds it isn’t', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); await t.go(30); const n = d.asked.filter((x) => x === 'place').length; await t.hide(10e3); t.at(7, { to: 210 + 77 }); await t.go(5); assert.deepEqual([t.r.waited.value, now(t).ms], [null, 45e3]); near(now(t).metres, 203 + 77 + 35, 1);
  assert.ok(d.asked.filter((x) => x === 'place').length > n, 'it may have gone quiet, so it’s asked again'); await t.hide(120e3); near(t.r.waited.value!, 120e3, 1); assert.deepEqual([now(t).quiet, t.awake.on, t.said], [true, 1, []]); t.at(7, { to: 1200 }); await t.go(5); near(now(t).metres, 203 + 77 + 35 + 35, 8); assert.equal(now(t).quiet, false); assert.deepEqual((await d.db.marks(now(t).id)).map((m) => m.is), ['start', 'gap']);
});
test('closed and opened again within a minute it carries on by itself; after that it asks, and the time between isn’t ridden', async () => {
  const d = device(), a = d.tab(); await a.r.start({ sport: 'ride', session: 'itm_s1', steps: [{ name: 'Easy', seconds: 60 }, { name: 'Harder', seconds: 600, watts: [180, 200] }] }); await a.go(30); await a.shut(); await d.pass(20e3); const b = d.tab(); await settle(); assert.deepEqual([now(b).state, now(b).ms, b.watching(), now(b).session], ['on', 30e3, 1, 'itm_s1']); await b.go(40); near(now(b).ms, 70e3, 1); assert.deepEqual([now(b).step!.is.name, now(b).step!.target], ['Harder', '180 to 200 watts']); near(now(b).metres, 203 + 273, 1);
  await b.shut(); await d.pass(5 * MIN); const c = d.tab(); await settle(); const v = now(c); assert.deepEqual([v.state, v.cut, c.watching(), c.holding.value], ['paused', START + 90e3, 0, null]); near(v.ms, 70e3, 1); near(v.metres, 476, 1); c.die(); await d.pass(5 * MIN); const e = d.tab(); await settle(); assert.equal(now(e).cut, START + 90e3, 'and asks again, until they’ve said');
  await e.r.carryOn(); assert.equal(now(e).cut, undefined); await e.go(10); near(now(e).ms, 80e3, 1); near(now(e).metres, 476 + 63, 1); await e.r.pause(); e.die(); await d.pass(1000); const f = d.tab(); await settle(); assert.deepEqual([now(f).state, now(f).cut], ['paused', undefined], 'one they paused stays paused, however soon');
});
test('one that was cut off ends when it was, and after a day that’s all that’s left to do', async () => {
  const d = device(), a = d.tab(); await a.r.start({ sport: 'ride' }); await a.go(90); await a.shut(); await d.pass(1000); d.clock.wall += 90000e3; const b = d.tab(); await settle(); assert.deepEqual([now(b).late, now(b).state], [true, 'paused']); await assert.rejects(b.r.carryOn(), /more than a day ago/); await b.r.finish(); const { ride, of } = b.r.done.value!; assert.deepEqual([ride.state, ride.secs, of.last], ['finished', 90, START + 90e3]); assert.equal(b.holding.value, 'Your ride isn’t saved yet.');
});
test('a clock that’s put back loses nothing, and one that jumps a day ends it where it was', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); await t.go(20); d.clock.wall -= 36e5; await t.go(20); near(now(t).ms, 40e3, 1); near(now(t).metres, 39 * 7, 1); await t.shut(); const b = d.tab(); await settle(); await b.go(10); near(now(b).ms, 50e3, 1); near(now(b).metres, 39 * 7 + 63, 1); d.clock.wall += 36e5; await b.go(1);
  d.clock.wall += 90000e3; await b.go(3); assert.equal(b.r.now.value, null); const { of, ride } = b.r.done.value!; near(of.metres, 39 * 7 + 63, 8); assert.equal(ride.state, 'finished'); assert.ok(of.now().ms < 2 * 36e5);
});
test('in two tabs one records and the other only shows it, and takes over when that one’s gone', async () => {
  const d = device(), a = d.tab(); await settle(); const b = d.tab(); await settle(); await a.r.start({ sport: 'ride' }); await a.go(30); assert.deepEqual([b.r.now.value, b.r.other.value!.state, b.r.other.value!.ms], [null, 'on', 30e3]); near(b.r.other.value!.metres, 203, 8); await assert.rejects(b.r.pause(), /another tab/); await assert.rejects(b.r.start({ sport: 'ride' }), /another tab/);
  const c = d.tab(); await settle(); assert.equal(c.r.other.value!.state, 'on', 'one that’s opened later is told'); await a.r.pause(); await a.r.finish(); await settle(); assert.equal(b.r.other.value?.state, 'finished'); await assert.rejects(b.r.start({ sport: 'ride' }), /isn’t saved yet/); await a.r.save(); await settle(); assert.deepEqual([b.r.other.value, c.r.other.value, b.r.done.value], [null, null, null]);
  await a.r.start({ sport: 'ride' }); await a.go(20); a.die(); await b.hide(1000); assert.equal(now(b).state, 'on'); await b.go(5); near(now(b).ms, 25e3, 1100); assert.equal(c.r.now.value, null);
});
test('a tab that only shows one takes it over by itself soon after the other goes with no goodbye, and never while it’s there', async () => {
  const d = device(), a = d.tab(); await settle(); const b = d.tab(), c = d.tab(); await settle(); await a.r.start({ sport: 'ride' }); await a.go(60); assert.deepEqual([b.r.now.value, c.r.now.value, b.r.other.value!.state], [null, null, 'on']); a.die(); await b.r.look(); await d.pass(12e3); const on = [b, c].filter((t) => t.r.now.value); assert.equal(on.length, 1, 'one of them, and only one'); assert.equal(now(on[0]!).state, 'on'); near(now(on[0]!).ms, 60e3, 13e3);
  // (it had gone, and its lock hadn't yet: nothing says so, so it's asked again)
  const e = device(); let held = true; const x = e.tab(); await x.r.start({ sport: 'ride' }); await x.go(20); await x.shut(); const y = e.tab('acc_maya', { lock: async () => held ? null : () => {} }); await settle(); assert.deepEqual([y.r.now.value, y.r.other.value!.state], [null, 'on']); held = false; await e.pass(6000); assert.deepEqual([now(y).state, y.r.other.value], ['on', null]);
});
test('a phone whose places come late, or whose clock isn’t the satellites’, is found all the same, and one it only remembers still isn’t', async () => {
  // (each five seconds, and said a second after: the time that was written down meanwhile doesn’t put them out)
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); for (let i = 1; i <= 12; i++) { await d.pass(5000); t.at(7, { to: i * 35, old: 1000 }); } await settle(); assert.equal(t.r.fixes.value.length, 12); near((await d.db.rides('acc_maya'))[0]!.metres, 11 * 35, 40);
  // (a minute out, the same each time. The first may be an old one, and nobody can tell)
  const e = device(), c = e.tab(); await c.r.start({ sport: 'ride' }); for (let i = 1; i <= 20; i++) { await e.pass(1000); c.at(7, { to: i * 7, old: 60e3 }); } await e.pass(1000); near(now(c).metres, 18 * 7, 1); assert.equal(c.r.place.value.is, 'ready');
  const f = device(), o = f.tab(); o.r.ready(); o.at(0, { old: 36e5 }); await f.pass(9000); o.at(0, { old: 36e5 + 9000 }); assert.equal(o.r.place.value.is, 'finding');
});
test('location that’s allowed again while they were away is heard from then on', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); t.refuse(1); assert.deepEqual([t.r.place.value.is, t.watching()], ['blocked', 0]); await t.hide(5000); await t.go(10); assert.equal(t.r.place.value.is, 'ready'); near(now(t).metres, 63, 1);
  // (and before one's begun)
  const e = device(), u = e.tab(); u.r.ready(); u.refuse(1); await u.hide(5000); u.at(0); assert.equal(u.r.place.value.is, 'ready');
});
test('the first place may take a while with no connection, so it isn’t begun afresh every few seconds', async () => {
  const d = device(), t = d.tab(), asked = () => d.asked.filter((x) => x === 'place').length; await t.r.start({ sport: 'ride' }); await d.pass(40e3); assert.equal(asked(), 1); await d.pass(7000); assert.equal(asked(), 2);
});
test('a phone that’s letting its screen go off by itself says so', async () => {
  const d = device(); let lost = () => {}; const t = d.tab('acc_maya', { awake: async (f) => { lost = f; return () => { f(); }; } }); await t.r.start({ sport: 'ride' }); await settle(); assert.equal(t.r.sleepy.value, false); lost(); assert.equal(t.r.sleepy.value, true); await t.r.awake(); assert.equal(t.r.sleepy.value, false); await t.r.pause(); assert.equal(t.r.sleepy.value, false);
});
test('somebody else signs in while a ride’s still being read: they’re never shown it', async () => {
  for (const state of ['on', 'finished']) {
    const d = device(), a = d.tab(); await a.r.start({ sport: 'ride' }); await a.go(90); if (state === 'finished') await a.r.finish(); await a.shut(); let read: () => void = () => {}; const slow = new Promise<void>((ok) => { read = ok; }), b = d.tab('acc_maya', { wrap: (db) => ({ ...db, rows: async (...x) => { await slow; return db.rows(...x); } }) });
    await settle(); b.me.value = { account: 'acc_tom', zone: 'Europe/London' }; read(); await settle(); assert.deepEqual([b.r.now.value, b.r.done.value, b.watching(), b.holding.value], [null, null, 0, null], state); await b.r.start({ sport: 'walk' }); await b.go(5, 1); b.me.value = { account: 'acc_maya', zone: 'Europe/London' }; await settle(); assert.equal((b.r.now.value?.ms ?? b.r.done.value?.of.now().ms)! >= 88e3, true, 'and it’s still hers');
  }
});
test('paused in one tab as another’s looking, and gone: it’s paused', async () => {
  const d = device(), a = d.tab(); await a.r.start({ sport: 'ride' }); await a.go(20); let go: () => void = () => {}; const slow = new Promise<void>((ok) => { go = ok; }), b = d.tab('acc_maya', { wrap: (db) => ({ ...db, rides: async (x) => { const all = await db.rides(x); await slow; return all; } }) }); await settle(); await a.r.pause(); a.die(); go(); await settle(); assert.deepEqual([now(b).state, now(b).cut, b.watching()], ['paused', undefined, 0]);
});
test('an id left behind by a tab that’s gone is cleared, and nobody else’s is', async () => {
  const d = device(), id = await rideId('acc_maya', START - 5000); d.key.is = id; const tom = d.tab('acc_tom'); await settle(); assert.equal(d.key.is, id); tom.die(); d.tab(); await settle(); assert.equal(d.key.is, null);
  // (one that another tab has and couldn't write down isn't left behind)
  const e = device({ ...memoryRides(), write: async () => { throw new DOMException('no', 'QuotaExceededError'); } }), a = e.tab(); await a.r.start({ sport: 'ride' }); await a.go(3); const b = e.tab(); await a.go(3); await b.r.look(); assert.deepEqual([e.key.is, b.r.other.value!.state], [now(a).id, 'on']);
  // (and once it's gone with that tab, it isn't said to be on)
  a.die(); await e.pass(20e3); assert.deepEqual([e.key.is, b.r.other.value], [null, null]);
});
test('a run laps by itself each kilometre, says so, and a ride doesn’t', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'run' }); await t.go(510, 4); assert.deepEqual([now(t).laps.length, t.said.filter((h) => h.is === 'far').map((h) => h.words), t.said.filter((h) => h.is === 'lap').length], [2, ['1 km', '2 km'], 2]); near(now(t).laps[0]!.metres, 1000, 5); near(now(t).lap.metres, 2036 - 2000, 10);
  const e = device(), r = e.tab(); await r.r.start({ sport: 'ride' }); await r.go(160); assert.deepEqual([now(r).laps.length, r.said.map((h) => h.words)], [0, ['1 km']]); await r.r.lap(); await r.r.lap(); assert.equal(now(r).laps.length, 1); const f = device(), n = f.tab(); await n.r.start({ sport: 'run', lap: null }); await n.go(300, 4); assert.equal(now(n).laps.length, 0);
});
test('a workout’s parts are said as each begins, with nothing where there’s no target', async () => {
  const d = device(), t = d.tab(); await t.r.start({ sport: 'ride', steps: [{ name: 'Warm up', seconds: 5 }, { name: 'Sweet spot', seconds: 5, watts: [220, 220] }, { name: 'Easy', seconds: 5, cue: 'as slow as you like' }] }); await t.go(3); assert.deepEqual([now(t).step!.next!.name, now(t).step!.of], ['Sweet spot', 3]); await t.go(14); assert.deepEqual([t.said.map((h) => h.words), now(t).step], [['Sweet spot, 220 watts', 'Easy, as slow as you like'], null]);
});
test('a screen that may go off is said, and asked about again each time they’re back', async () => {
  const d = device(), t = d.tab(); t.awake.refused = true; await t.r.start({ sport: 'ride' }); await settle(); assert.equal(t.r.sleepy.value, true); t.awake.refused = false; await t.hide(1000); assert.deepEqual([t.r.sleepy.value, t.awake.on], [false, 1]); await t.r.pause(); await t.r.finish(); assert.equal(t.awake.on, 0);
});
test('saving power, it’s drawn every ten seconds and recorded just the same', async () => { const d = device(), t = d.tab(); await t.r.start({ sport: 'ride' }); t.r.sparing.value = true; let n = 0; const off = t.r.now.subscribe(() => { n++; }); await t.go(40); off(); assert.ok(n <= 6, `${n}`); await t.r.pause(); assert.equal((await d.db.rows(now(t).id)).reduce((k, r) => k + r.byteLength / 88, 0), 40); });
test('it’s named for when it was, where they were', () => {
  assert.deepEqual([rideName('ride', START, 'Europe/London'), rideName('run', START, 'Pacific/Auckland'), rideName('walk', START + 4 * 36e5, 'Europe/London'), rideName('ride', START, 'Nowhere/At all')], ['Tuesday evening ride', 'Wednesday morning run', 'Tuesday night walk', 'Tuesday evening ride']);
});

/* ---- sensors ---- */
const view = (...b: number[]) => new DataView(Uint8Array.from(b).buffer);
test('a heart, a power meter and a cadence sensor are read as the standard writes them, and one cut short isn’t', () => {
  assert.deepEqual([read('hr', view(6, 154)), read('hr', view(1, 146, 0)), read('hr', view(4, 150)), read('hr', view(1, 3)), read('hr', view(0, 0)), read('hr', view(1, 46, 1))], [{ hr: 154 }, { hr: 146 }, {}, null, {}, {}]);
  assert.deepEqual([read('pwr', view(53, 0, 20, 1, 50, 1, 0, 5, 0, 0, 0, 0, 2, 27, 0, 2, 0)), read('pwr', view(0, 0, 246, 255)), read('pwr', view(32, 0, 20, 1, 3)), read('pwr', view(0, 0, 100, 25))], [{ pwr: 276, turns: 27, turned: 2 }, { pwr: 0 }, null, {}]);
  assert.deepEqual([read('cad', view(3, 1, 0, 0, 0, 0, 3, 8, 0, 0, 1)), read('cad', view(2, 8, 0)), read('cad', view(1, 1, 0, 0, 0, 0, 3))], [{ turns: 8, turned: 256 }, null, {}]);
});
test('the pedals: one turn to the next, round the end of its clock, stopped, and first after a stop', () => {
  const c = crank(); assert.deepEqual([c({ turns: 65535, turned: 65000 }, 0), Math.round(c({ turns: 0, turned: 147 }, 700)!), Math.round(c({ turns: 0, turned: 147 }, 1700)!)], [null, 90, 90]); assert.equal(c({ turns: 0, turned: 147 }, 3000), 0); assert.equal(c({ turns: 1, turned: 9000 }, 9000), 0, 'the stop’s in it'); assert.equal(Math.round(c({ turns: 2, turned: 9683 }, 9700)!), 90); assert.equal(c({}, 9800), null);
});
/** One that's joined, says what it's told to, and can go. */
function strap(name = 'Strap') { const point = Object.assign(new EventTarget(), { value: undefined as DataView | undefined, startNotifications: async () => {} }), g = { connected: false, fails: 0, joined: 0, connect: async () => { if (g.fails-- > 0) throw new Error('no'); g.connected = true; g.joined++; return { getPrimaryService: async () => ({ getCharacteristic: async () => point }) }; }, disconnect: () => { g.connected = false; } }, it = Object.assign(new EventTarget(), { id: name, name, gatt: g }); return { it, g, says: (...b: number[]) => { point.value = view(...b); point.dispatchEvent(new Event('characteristicvaluechanged')); }, goes: () => { g.connected = false; it.dispatchEvent(new Event('gattserverdisconnected')); } }; }
test('one that goes is joined again by itself, one that’s old isn’t used, and closing the browser’s list is only an answer', async () => {
  let at = 0, ask: () => Promise<unknown>; const timers: (() => void)[] = [], s = strap(), all = sensors({ bluetooth: { requestDevice: () => ask() } as unknown as Bluetooth, now: () => at, later: (go) => { timers.push(go); return () => {}; } }); ask = async () => s.it; s.g.fails = 0; assert.equal(await all.join('hr'), true); assert.deepEqual(all.all.value, [{ kind: 'hr', name: 'Strap', state: 'on' }]);
  s.says(0, 141); assert.deepEqual(all.values(), { hr: 141 }); at = 5001; assert.deepEqual(all.values(), {}); s.goes(); assert.equal(all.all.value[0]!.state, 'away'); s.g.fails = 1; timers.pop()!(); await settle(); assert.equal(all.all.value[0]!.state, 'away'); timers.pop()!(); await settle(); assert.deepEqual([all.all.value[0]!.state, s.g.joined], ['on', 2]); s.says(0, 150); assert.deepEqual(all.values(), { hr: 150 });
  ask = async () => { throw new DOMException('no', 'NotFoundError'); }; assert.equal(await all.join('pwr'), false); assert.equal(all.all.value.length, 1); ask = async () => { throw new DOMException('no', 'SecurityError'); }; await assert.rejects(all.join('pwr'), /Check that it’s on/); const bad = strap('Meter'); bad.g.fails = 1; ask = async () => bad.it; await assert.rejects(all.join('pwr'), /didn’t answer/); assert.equal(all.all.value.length, 1);
  all.leave('hr'); assert.deepEqual([all.all.value, all.values(), s.g.connected], [[], {}, false]); assert.equal(sensors({ bluetooth: undefined, now: () => 0, later: () => () => {} }).can, false);
});
