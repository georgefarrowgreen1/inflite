// Whether someone is out on a ride, which is all live asks before it holds a notice back.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, ItemOf, NewItem } from '@inflite/contract'; import { tester, testActor } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ada, add, envWith, maya, shared, tom } from './scene.ts';

const DAY = '2026-12-19', at = (t: string) => `${DAY}T${t}:00.000Z`;
/** What core answers at a time that day. */
function riding(env: ReturnType<typeof envWith>) { const core = tester('core', handlers, env); return async (time: string, who: Actor = ada) => { mock.timers.enable({ apis: ['Date'], now: Date.parse(at(time)) }); try { return (await core.ok({ ...who, via: 'system' }, 'day.riding')).until; } finally { mock.timers.reset(); } }; }
const ride = (starts: string | null, data: Partial<ItemOf<'activity'>['data']> = {}, more: Partial<NewItem> = {}) => ({ type: 'activity', title: 'Hills', ...(starts ? { starts: at(starts) } : { allDay: DAY }), ...more, data: { sport: 'ride', planned: true, ...data } }) as NewItem;

test('a ride with a time: from ten minutes before it, for as long as it could take', async () => {
  const env = envWith(), out = riding(env); await add(env, ada, ride('09:00', { minutes: 180 }));
  assert.deepEqual([await out('08:49'), await out('08:50'), await out('11:00'), await out('12:29'), await out('12:30')], [null, at('12:30'), at('12:30'), at('12:30'), null], 'three hours, and half an hour more');
  assert.equal(await out('10:00', maya), null, 'and nobody else is out');
});
test('one that’s short, or doesn’t say how long, is two hours', async () => {
  for (const data of [{}, { minutes: 45 }]) { const env = envWith(), out = riding(env); await add(env, ada, ride('09:00', data)); assert.deepEqual([await out('10:59'), await out('11:00')], [at('11:00'), null]); }
  const env = envWith(); await add(env, ada, ride('09:00', {}, { ends: at('13:00') })); assert.equal(await riding(env)('10:00'), at('13:30'), 'its end says how long, where there’s one');
});
test('a session with only a day holds nothing back, and nor does one that’s done or taken away', async () => {
  const env = envWith(), out = riding(env); await add(env, ada, ride(null, { minutes: 600 })); await add(env, ada, ride('09:00', { done: true })); const gone = await add(env, ada, ride('09:00')); await env.DB.prepare('UPDATE items SET deleted = 1 WHERE id = ?1').bind(gone.id).run();
  for (const t of ['00:01', '09:30', '12:00', '23:59']) assert.equal(await out(t), null, t);
});
test('home as soon as what they did has come, even if they’d set off early', async () => {
  for (const [began, over] of [['08:19', false], ['08:20', true], ['09:05', true]] as const) {
    const env = envWith(), out = riding(env); await add(env, ada, ride('09:00', { minutes: 240 })); await add(env, ada, ride(began, { planned: false, minutes: 60 })); assert.equal(await out('10:30'), over ? null : at('13:30'), began);
  }
  const env = envWith(), out = riding(env); await add(env, ada, ride('09:00')); await add(env, maya, ride('09:00', { planned: false })); assert.equal(await out('10:00'), at('11:00'), 'someone else’s says nothing of theirs');
});
test('two at once: until the later one', async () => {
  const env = envWith(), out = riding(env); await add(env, ada, ride('09:00')); await add(env, ada, ride('10:00', { minutes: 200 })); assert.equal(await out('10:30'), at('13:50')); assert.equal(await out('09:30'), at('11:00'), 'the second hasn’t begun');
});
test('one they agreed to with someone counts, and one in a shared space that isn’t theirs doesn’t', async () => {
  const env = envWith(), out = riding(env); await shared(env, 'spc_club', 'Club', [[tom, 'owner'], [ada, 'view']]); await add(env, tom, ride('09:00', {}, { space: 'spc_club' })); assert.equal(await out('09:30'), null); assert.equal(await out('09:30', tom), at('11:00'));
  await add(env, ada, ride('09:00', {}, { title: 'Ride with Tom', ends: at('12:00') }), { source: 'gen1-fitness', ref: 'offer:1' }); assert.equal(await out('09:30'), at('12:30'));
});
test('it’s only for InFlite itself to ask', async () => { const r = await tester('core', handlers, envWith()).call(testActor(), 'day.riding'); assert.equal(r.ok ? 'ok' : r.error.code, 'not_found'); });
