// A ride the iPhone app records, seen from the page: only by whose it is, and only from an app that can.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { app, at, fresh, plug, settle, signIn, state } from './native-world.ts'; const native = await import('../src/native.ts'); type Now = NonNullable<typeof native.ride.value>;
const now = (x: Partial<Now> = {}): Now => ({ id: 'itm_ride-1-abc', account: 'acc_ada', sport: 'ride', state: 'on', ms: 61000, moving: 60000, metres: 400, climb: 3, spd: 7, acc: 5, battery: .8, rows: 61, ...x });

/** (read again each time: it's changed from outside) */
const shown = () => native.ride.value;

test('it’s asked for only where the app says it can, and is seen only by whose it is', async () => {
  plug(); native.begin(); await fresh(); await signIn(); assert.equal(native.ridesHere(), false, 'an older app doesn’t say'); assert.equal(await native.lookForRide(), null); assert.equal(app.asked('ride.look').length, 0);
  (app.hello.can as { ride?: boolean }).ride = true; app.says({ t: 'state', hello: structuredClone(app.hello) }); assert.equal(native.ridesHere(), true); app.does['ride.look'] = () => now(); assert.equal((await native.lookForRide())?.metres, 400);
  app.says({ t: 'ride', now: now({ ms: 62000 }) }); assert.equal(shown()?.ms, 62000); await fresh(); await signIn({ account: 'acc_tom' }); assert.equal(shown(), null, 'Tom never sees Ada’s'); app.says({ t: 'ride', now: now({ ms: 63000 }) }); assert.equal(shown(), null); await fresh(); await signIn(); assert.equal(shown()?.ms, 63000, 'and it’s waiting for her');
});
test('what isn’t a ride is left alone, and one that’s all here is let go of', async () => {
  await fresh(); await signIn(); app.says({ t: 'ride', now: now() }); for (const bad of [null, undefined, 'x', {}, now({ state: 'gone' as never }), now({ ms: NaN })]) app.says({ t: 'ride', now: bad }); assert.equal(shown()?.ms, 61000);
  await native.rideDone('itm_ride-other'); assert.ok(shown()); app.does['ride.done'] = () => { throw new Error('failed'); }; await assert.rejects(native.rideDone('itm_ride-1-abc'), (e: Error) => e.name === 'AppFailed'); assert.ok(shown(), 'not until the app has heard'); app.does = {}; await native.rideDone('itm_ride-1-abc'); assert.equal(shown(), null); await settle();
});
test('each thing asked goes as it’s written down', async () => {
  await fresh(); await signIn(); app.does['ride.start'] = () => now(); await native.ask('ride.start', { id: 'itm_ride-1-abc', account: 'acc_ada', sport: 'ride', words: { pause: 'Pause' } }); await native.ask('ride.mark', { id: 'itm_ride-1-abc', is: 'pause' }).catch(() => {}); app.does['ride.start'] = () => { throw new Error('blocked'); };
  assert.deepEqual(app.heard.filter((h) => h.do.startsWith('ride.')), [{ v: 1, do: 'ride.start', id: 'itm_ride-1-abc', account: 'acc_ada', sport: 'ride', words: { pause: 'Pause' } }, { v: 1, do: 'ride.mark', id: 'itm_ride-1-abc', is: 'pause' }]);
  await assert.rejects(native.plainly(native.ask('ride.start', { id: 'x', account: 'acc_ada', sport: 'ride', words: {} })), /Settings on this iPhone/);
});
test('it’s still theirs while nothing that’s kept is shown, until InFlite says it’s still them; and the app’s told so, not that nobody’s here', async () => {
  await fresh(); app.says({ t: 'ride', now: now() }); at.shut = 'acc_ada'; state.value = 'shut'; await settle(); assert.equal(shown()?.id, 'itm_ride-1-abc'); app.heard = []; await native.latest(); assert.deepEqual(app.asked('hello'), [{ v: 1, do: 'hello', account: 'acc_ada', locks: 1 }]);
  await fresh(); at.shut = 'acc_tom'; state.value = 'shut'; await settle(); assert.equal(shown(), null, 'Tom doesn’t see Ada’s'); await fresh(); app.heard = []; await native.latest(); assert.deepEqual(app.asked('hello'), [], 'nor is anybody named before that’s known');
});
