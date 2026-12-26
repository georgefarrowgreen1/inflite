// The July 2026 version of the standard, beside the older ones: asked over MCP, answered by core as it is, for Maya, who shares a home with Tom.
import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import { type Actor, type Call, type NewItem } from '@inflite/contract'; import { handle } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../../core/src/handlers.ts'; import { envWith, shared } from '../../core/test/scene.ts';
import { RELEASE } from '../src/openapi.ts';
import { OWN, stage } from './fake.ts';

const NOW = '2027-01-04T09:00:00Z', MINUTE = 60e3, maya = testActor({ account: 'acc_maya', name: 'Maya' }), tom = testActor({ account: 'acc_tom', name: 'Tom' }), KEY = 'if2_tok12345';
const claude: Actor = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', acts: 'ask', known: true, scopes: ['day:read', 'items:read', 'notes:read', 'plans:write'], fresh: false };
const V = '2026-07-28', ALL = [V, '2025-11-25', '2025-06-18', '2025-03-26'], META = 'io.modelcontextprotocol/';
type Answer = { status: number; body: any };
async function talk(o: Partial<Actor> = {}) {
  const env = envWith(), core = tester('core', handlers, env), s = stage({ env: { CORE: { call: (c: Call) => { s.asked.push({ service: 'core', name: c.route, call: c }); return handle('core', handlers, env, c); }, fetch: () => { throw new Error('no bytes here'); } } } }); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'edit']]);
  s.answers['mail.access'] = () => ({ on: false }); let id = 0; const be = (more: Partial<Actor> = {}) => { s.people[KEY] = { ...claude, ...o, ...more }; }; be();
  /** Whatever's put in it, as it is. */
  const raw = async (body: unknown, h: Record<string, string> = {}): Promise<Answer> => { const r = await s.go(new Request(`${OWN}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${KEY}`, ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) })), t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : null }; };
  /** A request as the standard has it, but for what's said otherwise. (`h`: null leaves a header out) */
  const ask = (method: string, params: Record<string, unknown> = {}, x: { can?: object; v?: unknown; meta?: object; h?: Record<string, string | null> } = {}) => {
    const v = x.v ?? V, name = params.name ?? params.uri, h = { 'mcp-protocol-version': String(v), 'mcp-method': method, ...(typeof name === 'string' ? { 'mcp-name': name } : {}), ...x.h };
    return raw({ jsonrpc: '2.0', id: ++id, method, params: { ...params, _meta: x.meta ?? { [`${META}protocolVersion`]: v, [`${META}clientCapabilities`]: x.can ?? {}, [`${META}clientInfo`]: { name: 't', version: '1' } } } }, Object.fromEntries(Object.entries(h).filter((e): e is [string, string] => e[1] !== null)));
  };
  const use = async (name: string, args: object, x: { can?: object; answer?: unknown; more?: object } = {}) => { const r = await ask('tools/call', { name, arguments: args, ...(x.answer === undefined ? {} : { inputResponses: x.answer }), ...x.more }, { can: x.can }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.result; };
  const items = async () => (await core.ok(maya, 'items.list', { query: { limit: 100 } })).items;
  return { env, core, s, be, raw, ask, use, items, make: async (item: NewItem) => (await core.ok(maya, 'items.make', { body: item })).item, titles: async () => (await items()).map((i) => i.title).sort(), waiting: async () => (await core.ok(maya, 'plans.list')).plans.filter((p) => p.state === 'proposed') };
}
type Talk = Awaited<ReturnType<typeof talk>>;
const clocked = (run: (t: Talk, on: (ms: number) => void) => Promise<void>, o: Partial<Actor> = {}) => async () => { mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) }); try { await run(await talk(o), (ms) => mock.timers.setTime(Date.now() + ms)); } finally { mock.timers.reset(); } };
const failed = (r: Answer, status: number, code: number) => { assert.deepEqual([r.status, r.body.error?.code, r.body.result], [status, code, undefined], JSON.stringify(r.body)); return r.body.error; };

/* ---- the standard ---- */
test('it says what it is, how a change is made, and what’s off', async () => {
  const { ask } = await talk(), { status, body } = await ask('server/discover'), r = body.result; assert.equal(status, 200); assert.deepEqual([r.resultType, r.supportedVersions, r.ttlMs, r.cacheScope], ['complete', ALL, 300000, 'private']);
  assert.deepEqual(r.capabilities.tools, {}); assert.match(r.instructions, /^Maya’s day.*propose_plan.*Off for you: people, training and Money\./s); assert.deepEqual(r._meta[`${META}serverInfo`], { name: 'inflite', title: 'InFlite', version: RELEASE });
});
test('the tools are the ones it has always had, and may be kept for five minutes by it alone', async () => {
  const { ask, raw } = await talk(), { result: r } = (await ask('tools/list')).body, was = (await raw({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).body.result; assert.deepEqual(r.tools, was.tools); assert.ok(r.tools.length > 10); assert.deepEqual([r.resultType, r.ttlMs, r.cacheScope, typeof r._meta[`${META}serverInfo`]], ['complete', 300000, 'private', 'object']); assert.deepEqual(Object.keys(was), ['tools'], 'and nothing new is said to an older one');
});
test('a tool answers as it does to an older one, and says that it’s whole', clocked(async ({ use, raw }) => {
  const args = { title: 'Milk' }, r = await use('add_task', args), was = (await raw({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'add_task', arguments: args } })).body.result; const { resultType, _meta, ...rest } = r; assert.equal(resultType, 'complete'); assert.equal(_meta[`${META}serverInfo`].name, 'inflite'); assert.deepEqual(rest, was); assert.equal(r.structuredContent.state, 'waiting');
  const no = await use('add_task', {}); assert.deepEqual([no.isError, no.resultType], [true, 'complete']); assert.match(no.content[0].text, /Check “title”/);
}));
test('each header has to be there, and say what the body does', clocked(async ({ ask, waiting, s }) => {
  const call = (h: Record<string, string | null>) => ask('tools/call', { name: 'add_task', arguments: { title: 'Milk' } }, { h }); for (const h of [{ 'mcp-protocol-version': null }, { 'mcp-protocol-version': '2025-11-25' }, { 'mcp-method': null }, { 'mcp-method': 'tools/list' }, { 'mcp-method': 'Tools/Call' }, { 'mcp-name': null }, { 'mcp-name': 'read_day' }] as Record<string, string | null>[]) failed(await call(h), 400, -32020);
  assert.deepEqual([await waiting(), s.asked.filter((a) => a.service === 'core').length], [[], 0]); assert.equal((await ask('tools/list', {}, { h: { 'mcp-name': null } })).status, 200, 'the name’s only for what has one');
}));
test('another version is told which there are', async () => {
  const { ask } = await talk(); for (const v of ['1900-01-01', '2027-01-01']) assert.deepEqual(failed(await ask('server/discover', {}, { v }), 400, -32022).data, { supported: ALL, requested: v });
  assert.doesNotMatch(JSON.stringify(await ask('server/discover', {}, { v: 'x'.repeat(5000) })), /x{100}/);
});
test('what it has to say each time, and doesn’t, is asked for', async () => {
  const { ask, raw } = await talk(), v = { [`${META}protocolVersion`]: V }; failed(await ask('tools/list', {}, { meta: v }), 400, -32602); failed(await ask('tools/list', {}, { meta: { ...v, [`${META}clientCapabilities`]: 'all' } }), 400, -32602);
  failed(await raw({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'mcp-protocol-version': V, 'mcp-method': 'tools/list' }), 400, -32602); failed(await ask('tools/list', {}, { meta: { ...v, [`${META}protocolVersion`]: 7 } }), 400, -32602); failed(await ask('tools/call', { arguments: {} }), 400, -32602);
});
test('what it hasn’t got isn’t there, and what older ones ask first is an older one asking', async () => {
  const { ask, raw } = await talk(); for (const m of ['ping', 'prompts/list', 'logging/setLevel', 'toString']) failed(await ask(m), 404, -32601); failed(await ask('tools/call', { name: 'nothing' }), 200, -32602);
  const old = await raw({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, _meta: { [`${META}protocolVersion`]: V } } }); assert.deepEqual([old.status, old.body.result.protocolVersion, old.body.result.resultType], [200, '2025-11-25', undefined]); assert.equal((await raw({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: V } })).body.result.protocolVersion, '2025-11-25');
});
test('one thing at a time, and nothing that isn’t a request', clocked(async ({ raw, waiting }) => {
  const h = { 'mcp-protocol-version': V, 'mcp-method': 'tools/call', 'mcp-name': 'add_task' }, meta = { [`${META}protocolVersion`]: V, [`${META}clientCapabilities`]: {} }, one = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'add_task', arguments: { title: 'Milk' }, _meta: meta } };
  failed(await raw([one], h), 400, -32600); failed(await raw([one]), 400, -32600); failed(await raw([], h), 400, -32600); failed(await raw({ jsonrpc: '2.0', id: 1, result: {} }, h), 400, -32600); failed(await raw({ hello: 1 }, h), 400, -32600); failed(await raw('{', h), 400, -32700); assert.deepEqual(await raw({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { _meta: meta } }, h), { status: 202, body: null }); assert.deepEqual(await waiting(), []);
}));
test('one that’s been stopped is told by whom, and nothing else of theirs or of what it was allowed', async () => {
  const { ask, be, use } = await talk(); be({ held: 'person', scopes: [] }); const hi = await ask('server/discover'); assert.equal(hi.body.result.instructions, 'Maya has paused this in InFlite.'); assert.doesNotMatch(JSON.stringify(hi), /London|read_day/); const all = await ask('tools/list'); assert.ok(all.body.result.tools.some((x: { name: string }) => x.name === 'read_mail'), 'the same list whatever it was allowed'); assert.doesNotMatch(JSON.stringify(all), /Maya/); assert.equal((await ask('resources/list')).body.error.message, 'Maya has paused this in InFlite.'); assert.equal((await use('add_task', { title: 'Milk' })).isError, true);
});
