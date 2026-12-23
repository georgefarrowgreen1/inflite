// Weather's places and notices, all the way across and back: what the move (carry/weather.ts), being told from here
// (weather/choices.ts) and the older Weather's own notices (weather/older.ts) do for each other.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { older } from '../../../tools/older/index.mjs'; import * as weather from '../../../tools/older/weather.mjs'; import { handlers } from '../src/handlers.ts'; import { envWith, maya, online } from './scene.ts';
async function across() {
  const old = older({ weather }); await old.order({ area: 'weather', do: 'fill' }); const env = envWith({ GEN1: old }), core = tester('core', handlers, env), me: Actor = { ...maya, gen1: await old.as('maya') }, quietly = <T>(f: () => Promise<T>) => online(() => undefined, f);
  const run = (to: 'here' | 'back') => core.ok(background(me, 'connector'), 'carry.run', { body: { area: 'weather', to } }), go = async () => { for (;;) { const a = await run('here'); Object.assign(me, a.account); if (a.next !== 0) return a; } };
  return { old, core, me, run, go, items: async () => (await core.ok(me, 'items.list', { query: { type: 'place', limit: 100 } })).items, choices: () => quietly(() => core.ok(me, 'weather.choices')), bring: (yes = true) => quietly(() => core.ok(me, 'weather.bring', { body: { yes } })), notify: () => (old.state('weather').get('maya/kept') as { data: { notify: { places: unknown[] } } }).data.notify };
}
const THERE = { rain: ['Lewes'], warn: ['Lewes', 'Whitby'], emails: true, left: false };
test('rain and warnings are told from here once the places are, each at the right one, and from there again on going back', async () => {
  const w = await across(), was = structuredClone(w.notify()); assert.equal((await w.choices()).older!.ready, false); await assert.rejects(w.bring(), /cannot/); await w.go(); const { choices, older: left } = await w.bring(), whitby = (await w.items()).find((i) => i.title === 'Whitby')!.id;
  assert.equal(left, null); assert.deepEqual([choices.rain, choices.warn, w.notify().places], [['home'], ['home', whitby], []], 'and not at the harbour beside it'); const back = await w.run('back'); assert.deepEqual(back.parts.map((p) => [p.id, p.there]), [['places', 0], ['notices', 2]]); assert.deepEqual(w.notify(), was); const c = await w.choices(); assert.deepEqual([c.choices.rain, c.choices.warn, c.older], [[], [], { ...THERE, ready: false }]);
  assert.deepEqual((await w.run('back')).parts, back.parts, 'asked twice, in case the first answer never came, it says the same'); await w.go(); assert.deepEqual([w.notify(), (await w.choices()).older], [was, { ...THERE, ready: true }], 'and moved again, it’s theirs to choose again'); assert.equal((await w.run('back')).parts.length, 1, 'nor was any given back this time');
  await w.go(); assert.deepEqual((await w.bring()).choices.warn, ['home', whitby]);
});
test('left as it is, it stays so across going back and coming again', async () => {
  const w = await across(), was = structuredClone(w.notify()); await w.go(); assert.deepEqual((await w.bring(false)).older, { ...THERE, left: true, ready: true }); await w.run('back'); await w.go(); assert.deepEqual([(await w.choices()).older!.left, w.notify()], [true, was]);
});
test('turned on there by hand after it was brought here: going back keeps both', async () => {
  const w = await across(); await w.go(); await w.bring(); await w.old.order({ area: 'weather', do: 'late' }); await w.go(); await w.run('back'); const { rain, warn } = (await w.choices()).older!; assert.deepEqual([rain.sort(), warn.sort()], [['Keswick', 'Lewes'], ['Lewes', 'Whitby']]);
});
test('what was brought is taken back in one tap, and isn’t brought again', async () => {
  const w = await across(), log = async () => (await w.core.ok(w.me, 'journal.list')).entries; await w.go(); const [e] = await log(); assert.equal(e!.undo, 'can'); await w.core.ok(w.me, 'journal.undo', { params: { id: e!.id } }); assert.deepEqual((await log()).map((x) => [x.say, x.undo]), [['Took back 5 places. They’re in the Bin for 30 days', 'cannot'], ['Brought 5 places from the older InFlite', 'done']]);
  assert.deepEqual(await w.items(), []); const a = await w.go(); assert.deepEqual([a.state, a.left[0], await w.items()], ['on', '5 you’ve removed here are left out.', []]);
});
test('taken back once they’re told of from here, it says so; and put back from the Bin, they’re told of again', async () => {
  const w = await across(); await w.go(); const { warn } = (await w.bring()).choices; assert.equal(warn.length, 2); const [e] = (await w.core.ok(w.me, 'journal.list')).entries; await w.core.ok(w.me, 'journal.undo', { params: { id: e!.id } });
  assert.equal((await w.core.ok(w.me, 'journal.list')).entries[0]!.say, 'Took back 5 places. They’re in the Bin for 30 days, and InFlite won’t tell you about the weather at one of them until you put it back'); assert.deepEqual((await w.choices()).choices.warn, ['home']);
  const { items } = await w.core.ok(w.me, 'bin.list'); assert.equal(items.length, 5); for (const i of items) await w.core.ok(w.me, 'bin.restore', { params: { id: i.id } }); assert.deepEqual((await w.choices()).choices.warn, warn); assert.equal((await w.items()).length, 5); assert.deepEqual((await w.go()).left.filter((x) => /left out/.test(x)), []);
});
