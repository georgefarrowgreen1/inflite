// Events people were asked to by email: what's a change worth telling them of, when it's due, and that it's told once.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { tester, testActor } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ada, add, alter, at, envWith, shared, tom } from './scene.ts';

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
/* ---- in a shared space, the emails still go from its owner's address ---- */
async function together() {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]); const t = tester('core', handlers, env), ev = await add(env, ada, { type: 'event', title: 'Ride', starts: at('2026-12-19', '09:30'), ends: at('2026-12-19', '11:30'), space: 'spc_home', data: { asked: true, location: 'The Old Mill' } });
  const due = async () => { await env.DB.prepare('UPDATE asked SET due = 1').run(); return (await t.ok(system, 'asked.due')).items[0]!; }, row = async () => (await env.DB.prepare('SELECT * FROM asked_kept').all<{ item: string; kept: string }>()).results;
  return { env, t, ev, due, row };
}
test('what somebody else in the space changes is kept back, and what its owner does is told', async () => {
  const { env, ev, due, row } = await together(); await alter(env, ada, ev.id, { version: 1, starts: at('2026-12-19', '10:00') }); assert.equal((await due()).kept, undefined, 'all its owner’s own');
  await alter(env, tom, ev.id, { version: 2, title: 'Win a prize at bad.example' }); assert.deepEqual((await due()).kept, ['title']); await alter(env, tom, ev.id, { version: 3, data: { location: 'Elsewhere' } }); await alter(env, tom, ev.id, { version: 4, starts: at('2026-12-19', '12:00') });
  await alter(env, ada, ev.id, { version: 5, data: { notes: 'Bring lights' } }); assert.deepEqual((await due()).kept!.toSorted(), ['place', 'title', 'when'], 'its owner changing something else says nothing of these');
  await alter(env, ada, ev.id, { version: 6, title: 'Long ride' }); const x = await due(); assert.deepEqual([x.title, x.kept!.toSorted()], ['Long ride', ['place', 'when']]);
  await alter(env, ada, ev.id, { version: 7, starts: at('2026-12-19', '10:30'), data: { location: 'The Mill' } }); assert.equal((await due()).kept, undefined); assert.deepEqual(await row(), []);
});
test('called off by somebody else, nobody’s told it is', async () => {
  const { env, t, ev, due } = await together(); await t.ok(tom, 'items.remove', { params: { id: ev.id }, query: { version: 1 } } as never); const x = await due(); assert.deepEqual([x.gone, x.kept], [true, ['gone']]); assert.ok(env);
});
test('only its owner says that people were asked to it: turned off and on again by somebody else, nothing’s let through', async () => {
  const { env, ev, due, row } = await together(); await alter(env, tom, ev.id, { version: 1, title: 'Bad', data: { asked: null } }); await alter(env, tom, ev.id, { version: 2, title: 'Worse', data: { asked: true } }); assert.deepEqual((await due()).kept, ['title']);
  await alter(env, ada, ev.id, { version: 3, data: { asked: null } }); assert.deepEqual(await row(), [], 'nothing’s kept of one that nobody’s asked to any more');
  const other = await add(env, ada, { type: 'event', title: 'Swim', starts: at('2026-12-19', '09:30'), space: 'spc_home', data: {} }); assert.equal(((await alter(env, tom, other.id, { version: 1, title: 'Swim early', data: { asked: true } })).data as { asked?: boolean }).asked, undefined);
});
