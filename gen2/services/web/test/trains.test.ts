// What an assistant says about someone's training, as a plan of core's that waits, all the way through to it being done.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Call } from '@inflite/contract'; import { handle } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../../core/src/handlers.ts'; import { envWith } from '../../core/test/scene.ts'; import { addDays, dayAt } from '../../core/src/views/when.ts';
import { OWN, stage } from './fake.ts';

const maya = testActor({ account: 'acc_maya', name: 'Maya' }), claude: Actor = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', acts: 'own', scopes: ['day:read', 'items:read', 'rides:read', 'plans:write'], fresh: false }, today = dayAt('Europe/London', Date.now()), ahead = (n: number) => addDays(today, n);
async function talk(o: Partial<Actor> = {}) {
  const env = envWith(), core = tester('core', handlers, env), s = stage({ env: { CORE: { call: async (c: Call) => { s.asked.push({ service: 'core', name: c.route, call: c }); return handle('core', handlers, env, c); }, fetch: () => { throw new Error('no bytes here'); } } } }); s.people.if2_tok12345 = { ...claude, ...o };
  await env.DB.prepare("INSERT INTO homes (account, part, at) VALUES ('acc_maya', 'gen1-fitness', 1)").run();
  const send = async (method: string, params: unknown) => (await s.go(new Request(`${OWN}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer if2_tok12345' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }))).json() as Promise<any>;
  return { s, core, env, yes: async (id: string) => (await core.ok(maya, 'plans.approve', { params: { id } })).plan, tools: async () => ((await send('tools/list', {})).result.tools as { name: string }[]).map((t) => t.name), use: async (name: string, args: unknown) => { const { result: r } = await send('tools/call', { name, arguments: args }); return { out: r.structuredContent as any, text: r.content[0].text as string, isError: !!r.isError }; } };
}
const HILLS = { name: 'Four by eight', kind: 'Threshold', steps: [{ kind: 'warmup', seconds: 600, percent: 50, to_percent: 65 }, { repeat: 4, steps: [{ kind: 'work', seconds: 480, percent: 95, cadence: [90, 95] }, { kind: 'rest', seconds: 240, percent: 55 }] }, { kind: 'free', seconds: 300 }] };

test('a session with its own intervals waits, is said back whole, and is there once they’ve said yes', async () => {
  const t = await talk(); await t.core.ok(maya, 'fitness.number.set', { params: { what: 'ftp', day: today }, body: { value: 250 } }); const { out } = await t.use('set_sessions', { sessions: [{ day: ahead(2), workout: HILLS }, { day: ahead(3), workout: { ...HILLS, name: 'Run', sport: 'run', steps: [{ kind: 'steady', metres: 5000, percent: 80 }] } }] });
  assert.equal(out.state, 'waiting'); assert.match(out.open, /\/plan|\/ask|inflite/); const plan = (await t.core.ok(maya, 'plans.list')).plans[0]!; assert.match(plan.steps[0]!.say, /10 min to warm up, 50% to 65% \(125 to 163 W\); 4 times \(8 min at 95% \(238 W\), 90 to 95 rpm, then 4 min easy at 55% \(138 W\)\); 5 min as they like\.$/); assert.match(plan.steps[1]!.say, /5 km at 80%\.$/);
  assert.equal((await t.yes(plan.id)).state, 'done'); const [x] = (await t.core.ok(maya, 'plan.get', { query: { from: ahead(2), to: ahead(3) } })).sessions; assert.deepEqual([x!.workout.name, x!.workout.sport, x!.is.minutes], ['Four by eight', 'ride', 63]); assert.equal((await t.use('check_change', { change: out.change })).out.state, 'done');
  // (and how it went, the same way)
  const now = (await t.use('set_sessions', { sessions: [{ day: today, workout: HILLS }] })).out; await t.yes(now.change); const [y] = (await t.core.ok(maya, 'plan.get', { query: { from: today, to: ahead(1) } })).sessions, went = (await t.use('how_it_went', { session: y!.id, completion: 'reduced', reason: 'time' })).out; assert.equal(went.state, 'waiting'); assert.match((await t.core.ok(maya, 'plans.list')).plans.find((p) => p.id === went.change)!.steps[0]!.say, /done in part, because of not enough time, without saying how hard it was/); assert.equal((await t.yes(went.change)).state, 'done');
});
test('numbers and what the plan goes by, with the days they didn’t name left as they are', async () => {
  const t = await talk(), had = (await t.core.ok(maya, 'fitness.get')).settings.days, { out } = await t.use('change_training', { ftp: 262, weight: 71.5, days: { tuesday: 45, sunday: 0 }, aim: 'threshold' }); assert.equal(out.state, 'waiting'); assert.equal((await t.yes(out.change)).state, 'done');
  const f = await t.core.ok(maya, 'fitness.get'); assert.deepEqual([f.numbers.ftp?.value, f.numbers.weight?.value, f.settings.aim], [262, 71.5, 'threshold']); assert.deepEqual(f.settings.days, had.map((m, i) => i === 1 ? 45 : i === 6 ? 0 : m));
});
test('what makes no sense goes no further, and it’s only for one that sees their training', async () => {
  const t = await talk(), no = async (name: string, a: unknown) => { const r = await t.use(name, a); assert.ok(r.isError, r.text); return r.text; }; await no('change_training', {}); await no('change_training', { days: { funday: 60 } }); await no('set_sessions', { sessions: [] });
  assert.match(await no('set_sessions', { sessions: [{ day: today, workout: { name: 'X', steps: [{ kind: 'work', seconds: 60 }] } }] }), /^Say how hard, as a percentage of threshold\. Check “sessions\.0\.workout\.steps\.0”\.$/); assert.match(await no('change_training', { ftp: 5 }), /50 and 600/); assert.match(await no('how_it_went', { session: 'itm_nowhere', completion: 'completed' }), /isn’t here/); assert.deepEqual((await t.core.ok(maya, 'plans.list')).plans, []);
  const names = ['set_sessions', 'how_it_went', 'change_training'], u = await talk({ scopes: ['items:read', 'plans:write'] }); assert.deepEqual((await t.tools()).filter((n) => names.includes(n)), names); assert.deepEqual((await u.tools()).filter((n) => names.includes(n)), []); assert.ok((await u.use('change_training', { ftp: 250 })).isError);
});
