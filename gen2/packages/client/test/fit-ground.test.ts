// What's on screen of Fitness and Astra follows a change to them, and nothing else is asked again for it.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { LiveNote, RouteName } from '@inflite/contract'; import { caller, type Call } from '../src/call.ts'; import { browser, core, person, rest, until } from './core.ts';

test('a change to Fitness or Astra is a look at theirs, and at nobody else’s', async () => {
  const server = core(), asked: string[] = [], call = (async (n: string, a: never) => n === 'me.get' || n === 'sync.pull' ? server.call(n as 'me.get', a) : (asked.push(n), { n })) as unknown as Call, t = browser({ call }).tab(); await t.signedIn(person());
  const names = ['fitness.get', 'plan.get', 'gear.list', 'races.list', 'workouts.list', 'share.list', 'astra.home', 'astra.riding', 'photo.list', 'mail.list', 'weather.get'] as RouteName[]; for (const n of names) t.route(n).use(); await until(() => asked.length === names.length);
  const after = async (kind: Extract<LiveNote, { t: 'changed' }>['kind']) => { asked.length = 0; t.heard({ t: 'changed', kind, space: 'me' }); await rest(40); return [...asked].sort(); };
  assert.deepEqual(await after('fitness'), ['fitness.get', 'gear.list', 'plan.get', 'races.list', 'share.list', 'workouts.list']); assert.deepEqual(await after('astra'), ['astra.home', 'astra.riding']); assert.ok(!(await after('photos')).some((n) => /^(fitness|astra|plan)/.test(n)));
});
test('a whole ride on a slow connection is waited for, and so is a search for a way round', async () => {
  const waits: number[] = [], real = AbortSignal.timeout, call = caller({ fetch: async () => Response.json({}) }); AbortSignal.timeout = (ms) => { waits.push(ms); return real.call(AbortSignal, ms); };
  try { await call('fitness.add', { query: { name: 'loop.fit' }, body: new Uint8Array(3) } as never); await call('routes.find', { body: {} } as never); await call('fitness.get'); } finally { AbortSignal.timeout = real; } assert.deepEqual(waits, [600e3, 90e3, 30e3]);
});
