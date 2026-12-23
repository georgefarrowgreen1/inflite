// How the route planner says it is.
import test from 'node:test'; import assert from 'node:assert/strict'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { router } from './stand.ts';

const how = async (t: Pick<ReturnType<typeof router>, 'ok'>) => { const h = await t.ok(testActor({ via: 'system' }), 'routes.health'); return [h.ok, h.jobs?.map((j) => j.say) ?? []]; }, answers = (status: number) => router({ answer: () => Response.json({}, { status }) });
test('whether the router answers, asked for something it needs nothing awake to refuse', async () => {
  const t = router({ outside: () => true }); assert.deepEqual(await how(t), [true, []]); assert.deepEqual(t.asked.map(({ pins, profile, points }) => ({ pins, profile, points })), [{ pins: true, profile: 'road-paved', points: [[0, 0], [1, 1]] }]); assert.deepEqual(await how(answers(429)), [true, []]);
  const down = [false, ['The route planner isn’t answering.']]; for (const x of [answers(500), answers(503), router({ answer: () => { throw new Error('gone'); } })]) assert.deepEqual(await how(x), down); assert.deepEqual(await how(tester('routes', handlers, {})), [true, []], 'there’s none in practice');
});
