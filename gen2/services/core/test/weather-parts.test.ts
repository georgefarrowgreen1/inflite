// Weather is in parts (src/weather), each somebody's own to change. This holds what the others lean on.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { registerHooks } from 'node:module';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import type { Purse } from '../src/weather/budget.ts';
// (what's taken from each purse is written down here, in place of being counted. So everything that asks is opened after this)
const taken: Purse[] = [], till = { taken, empty: false }, real = new URL('../src/weather/budget.ts', import.meta.url).href; (globalThis as { till?: typeof till }).till = till;
registerHooks({ resolve: (s, c, next) => /\/budget\.ts$/.test(s) && !c.parentURL?.startsWith('data:') ? { url: `data:text/javascript,export * from '${real}'; export const take = async (_, purse) => { const t = globalThis.till; if (!t.empty) t.taken.push(purse.split(':')[0]); return !t.empty; };`, shortCircuit: true } : next(s, c) });
const { purseFor } = await import('../src/weather/budget.ts'), { handlers } = await import('../src/handlers.ts'), { background } = await import('@inflite/server'), { ada, add, envWith, meteo, online } = await import('./scene.ts');

test('whose allowance a forecast is asked from', () => {
  assert.equal(purseFor(null), 'out'); assert.equal(purseFor(null, true), 'out', 'nobody’s is nobody’s home'); assert.equal(purseFor(ada), 'in:acc_ada'); assert.equal(purseFor(ada, true), 'held:acc_ada');
  assert.equal(purseFor({ ...ada, via: 'token' }), 'in:acc_ada'); for (const via of ['rule', 'system'] as const) assert.equal(purseFor({ ...ada, via }), 'held:acc_ada', 'what InFlite does by itself');
});
/** Which purses a question took from, with nothing kept from before. */
async function from(ask: (core: ReturnType<typeof tester<'core', Env>>, env: Env) => Promise<unknown>): Promise<string> {
  const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env); taken.length = 0;
  await online((u) => u.pathname === '/v1/forecast' && !u.searchParams.has('models') ? meteo('Europe/London', new Date().toISOString().slice(0, 10), 5) : u.pathname === '/v1/search' ? { results: [{ name: 'York', latitude: 53.96, longitude: -1.08 }] } : undefined, async () => { await ask(core, env); await core.settled(); }); return taken.join(' ');
}
test('someone’s home, their places and InFlite’s own work have a purse that nowhere else can spend', async () => {
  const there = { lat: 40, lon: -74 }, spot = (env: Env, saved: boolean) => add(env, ada, { type: 'place', title: 'Allotment', data: { ...there, saved } }), soon = new Date(Date.now() + 26 * 36e5).toISOString(), ride = (env: Env, links: string[] = []) => add(env, ada, { type: 'activity', title: 'Ride', starts: soon, links, data: { sport: 'ride', planned: true, minutes: 60 } });
  // (the forecast, the models, the air and the sea)
  const four = (purse: Purse) => Array(4).fill(purse).join(' ');
  // (how wet the ground is, which can always wait: a look at whether there's room for it, and then what's usual there)
  const ground = ' in in';
  assert.equal(await from((c) => c.ok(null, 'weather.get', { query: there })), four('out')); assert.equal(await from((c) => c.ok(null, 'weather.get', { place: 'York, GB' })), `out ${four('out')}`, 'and finding roughly where they are');
  assert.equal(await from((c) => c.ok(ada, 'weather.get', { query: there })), four('in')); assert.equal(await from((c) => c.ok(ada, 'weather.get')), four('held') + ground);
  assert.equal(await from(async (c, env) => c.ok(ada, 'weather.get', { query: { place: (await spot(env, true)).id } })), four('held') + ground); assert.equal(await from(async (c, env) => c.ok(ada, 'weather.get', { query: { place: (await spot(env, false)).id } })), four('in'), 'linked to something, but not one they keep');
  assert.equal(await from((c) => c.ok(null, 'weather.find', { query: { q: 'York' } })), 'out'); assert.equal(await from((c) => c.ok(ada, 'weather.find', { query: { q: 'York' } })), 'in');
  assert.equal(await from(async (c, env) => { await spot(env, true); await c.ok(ada, 'weather.places'); }), 'held held'); assert.equal(await from((c) => c.ok(ada, 'day.get', { query: { from: soon.slice(0, 10) } })), `held${ground}`);
  assert.equal(await from(async (c, env) => c.ok(ada, 'items.get', { params: { id: (await ride(env)).id } })), 'held', 'it starts from home'); assert.equal(await from(async (c, env) => c.ok(ada, 'items.get', { params: { id: (await ride(env, [(await spot(env, false)).id])).id } })), 'in');
  assert.equal(await from(async (c, env) => { await ride(env); await c.ok(background(ada, 'rule'), 'rules.run'); }), 'held');
});
test('with a purse empty nothing’s asked, and what was kept is still given', async () => {
  const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env), get = () => core.ok(ada, 'weather.get');
  await online((u) => u.pathname === '/v1/forecast' && !u.searchParams.has('models') ? meteo('Europe/London', new Date().toISOString().slice(0, 10), 5) : undefined, async (asked) => {
    till.empty = true; try {
      await assert.rejects(get(), /source_down: The forecast isn’t answering just now\. Try again later\./); assert.deepEqual(asked.filter((u) => u.includes('open-meteo')), []);
      till.empty = false; const first = await get(); await core.settled(); await env.DB.prepare("UPDATE cache SET until = until - 60 * 60000 WHERE key LIKE 'wx3:%'").run(); till.empty = true; const n = asked.length;
      const again = await get(); assert.equal(again.updated, first.updated); assert.equal(asked.length, n); assert.deepEqual(again.missing, ['models', 'air', 'sea']);
    } finally { till.empty = false; }
  });
});
test('the parts of Weather lead one way, and never back through the view that’s made of them', () => {
  const dir = new URL('../src/weather/', import.meta.url), needs = new Map(readdirSync(dir).map((f) => [f, [...readFileSync(new URL(f, dir), 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from '([^']+)'/gm)].map((m) => m[1]!)]));
  for (const [f, all] of needs) assert.ok(!all.includes('../views/weather.ts'), `${f} asks the view`);
  const visit = (f: string, way: string[]) => { assert.ok(!way.includes(f), [...way, f].join(' to ')); for (const to of needs.get(f) ?? []) if (to.startsWith('./')) visit(to.slice(2), [...way, f]); }; for (const f of needs.keys()) visit(f, []);
});
