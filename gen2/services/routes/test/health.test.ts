// How the route planner says it is.
import test from 'node:test'; import assert from 'node:assert/strict'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { planner } from './stand.ts';

const how = async (t: Pick<ReturnType<typeof planner>, 'ok'>) => { const h = await t.ok(testActor({ via: 'system' }), 'routes.health'); return [h.ok, h.jobs?.map((j) => j.say) ?? []]; };
test('whether its map’s there, asked for the least of it', async () => {
  const t = planner(); assert.deepEqual(await how(t), [true, []]); assert.deepEqual(t.asked, ['kinds.json']); const down = [false, ['The route planner has no map.']];
  for (const answer of [() => new Response(null, { status: 404 }), () => new Response(null, { status: 500 }), () => new Response('oops'), () => { throw new Error('gone'); }]) assert.deepEqual(await how(planner({ env: { ROADS: { fetch: async () => answer() } } })), down); assert.deepEqual(await how(tester('routes', handlers, {})), [true, []], 'there needn’t be one in practice');
});
