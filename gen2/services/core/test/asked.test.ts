// Events people were asked to by email: what's a change worth telling them of, when it's due, and that it's told once.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { tester, testActor } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ada, add, alter, at, envWith } from './scene.ts';

const system = { ...testActor({ account: 'acc_live' }), via: 'system' as const };
async function stage(asked = true) {
  const env = envWith(), t = tester('core', handlers, env), ev = await add(env, ada, { type: 'event', title: 'Ride', starts: at('2026-12-19', '09:30'), ends: at('2026-12-19', '11:30'), space: 'me', data: { ...(asked ? { asked: true } : {}), notes: 'Bring lights' } });
  const waits = async () => (await env.DB.prepare('SELECT item, due FROM asked').all<{ item: string; due: number }>()).results;
  /** What's due, once its couple of minutes are up. */
  const due = async () => { await env.DB.prepare('UPDATE asked SET due = 1').run(); return (await t.ok(system, 'asked.due')).items; };
  return { env, t, ev, waits, due };
}
test('moved, renamed, put somewhere else: it’s due a couple of minutes after the last change, as it stands then', async () => {
  const { env, t, ev, waits, due } = await stage(); assert.deepEqual(await waits(), [], 'made, there’s nothing to tell');
  await alter(env, ada, ev.id, { version: 1, starts: at('2026-12-19', '10:00') }); await alter(env, ada, ev.id, { version: 2, title: 'Long ride' }); const [one, ...more] = await waits(); assert.equal(more.length, 0, 'once, however often it’s changed'); const wait = one!.due - Date.now(); assert.ok(wait > 100e3 && wait <= 121e3, String(wait)); assert.deepEqual((await t.ok(system, 'asked.due')).items, [], 'not yet');
  const [x] = await due(); assert.deepEqual([x!.id, x!.account, x!.title, x!.starts, x!.gone], [ev.id, 'acc_ada', 'Long ride', at('2026-12-19', '10:00'), false]); assert.ok(!('notes' in x!), 'and nothing of theirs that nobody was sent');
});
test('what they weren’t told of in the first place isn’t a change to them, and nor is anything about an event nobody was asked to', async () => {
  const { env, ev, waits } = await stage(); await alter(env, ada, ev.id, { version: 1, data: { notes: 'Bring cake' } }); assert.deepEqual(await waits(), []);
  const other = await stage(false); await alter(other.env, ada, other.ev.id, { version: 1, title: 'Swim' }); assert.deepEqual(await other.waits(), []);
});
test('called off, it’s said to be; told, it’s done with; changed while it was being told, it’s told again', async () => {
  const { env, t, ev, waits, due } = await stage(); await env.DB.prepare('UPDATE items SET deleted = 5 WHERE id = ?1').bind(ev.id).run(); const [x] = await due(); assert.equal(x!.gone, true);
  await env.DB.prepare('UPDATE items SET deleted = NULL WHERE id = ?1').bind(ev.id).run(); await t.ok(system, 'asked.told', { body: { items: [{ id: ev.id, due: x!.due }] } }); assert.equal((await waits()).length, 1, 'put back meanwhile');
  const [y] = await due(); assert.equal(y!.gone, false); await t.ok(system, 'asked.told', { body: { items: [{ id: ev.id, due: y!.due }] } }); assert.deepEqual(await waits(), []);
});
