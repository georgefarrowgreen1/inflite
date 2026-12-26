// The July 2026 version of the standard, beside the older ones: asked over MCP, answered by core as it is, for Maya, who shares a home with Tom.
import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import { type Actor, type Call, type NewItem } from '@inflite/contract'; import { handle } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../../core/src/handlers.ts'; import { envWith, shared } from '../../core/test/scene.ts';
import { STOPPED } from '../src/guard.ts'; import { RELEASE } from '../src/openapi.ts';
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
test('one that’s been stopped is told that, and not whose it is', async () => {
  const { ask, be, use } = await talk(); be({ held: 'person' }); for (const m of ['server/discover', 'tools/list']) { const r = await ask(m); assert.equal(r.body.error.message, STOPPED); assert.doesNotMatch(JSON.stringify(r), /Maya/); } assert.equal((await use('add_task', { title: 'Milk' })).isError, true);
});

/* ---- a yes in InFlite, without losing the chat ---- */
const LINK = { elicitation: { form: {}, url: {} } }, bins = { title: 'Bins', space: 'spc_home' }, said = (action: string, content?: object) => ({ approve: { action, ...(content ? { content } : {}) } }), of = (r: any) => r.structuredContent as { state: string; change: string; say: string; open?: string; item?: string };
/** The one thing it's asked to put to them. */
const asked = (r: any) => { assert.deepEqual([r.resultType, Object.keys(r.inputRequests ?? {}), r.requestState, r.content, r.structuredContent], ['input_required', ['approve'], undefined, undefined, undefined], JSON.stringify(r)); assert.equal(r.inputRequests.approve.method, 'elicitation/create'); return r.inputRequests.approve.params as { mode: string; message: string; url: string; requestedSchema?: { type: string; properties: Record<string, object> } }; };
test('a change that waits comes with a link to it, which holds its id and nothing else, and is given once', clocked(async ({ use, waiting }) => {
  const q = asked(await use('add_task', bins, { can: LINK })), [plan] = await waiting(); assert.deepEqual(q, { mode: 'url', message: `${plan!.title}. It needs your yes in InFlite.`, url: `${OWN}/ask/plan/${plan!.id}` }); assert.match(q.message, /“Bins”/);
  const again = await use('add_task', bins, { can: LINK }); assert.deepEqual([again.resultType, again.isError, again.inputRequests, of(again).state, of(again).change], ['complete', undefined, undefined, 'waiting', plan!.id]); assert.equal((await waiting()).length, 1);
}));
test('one that can’t open a link is told that it waits, as ever, and nobody’s told it was shown', clocked(async ({ use, core }) => {
  for (const [title, can] of [['A', {}], ['B', { elicitation: {} }], ['C', { elicitation: { form: {} } }], ['D', { elicitation: 'url' }], ['E', { elicitation: { url: true } }]] as const) { const r = await use('add_task', { ...bins, title }, { can }); assert.deepEqual([r.resultType, of(r).state], ['complete', 'waiting'], title); assert.equal((await core.ok({ ...claude, via: 'system' }, 'plans.one', { params: { id: of(r).change } })).shown, undefined); }
}));
test('each thing that can wait has one, several together among them; what was done at once, or only asked after, has none', clocked(async ({ use, be, make }) => {
  const post = await make({ type: 'task', title: 'Post', data: {} }); for (const [n, a] of [['remove_item', { id: post.id, version: 1 }], ['draft_message', { to: ['tom@post.example'], text: 'Lunch?', via: 'chat' }], ['propose_plan', { title: 'Shop', steps: [{ id: '1', do: 'create', say: 'x', item: { type: 'task', title: 'Tea', data: {} } }, { id: '2', do: 'create', say: 'x', item: { type: 'task', title: 'Eggs', space: 'spc_home', data: {} } }] }]] as const) assert.equal(asked(await use(n, a, { can: LINK })).mode, 'url', n);
  const waits = await use('add_task', { title: 'Milk' }); assert.equal((await use('check_change', { change: of(waits).change }, { can: LINK })).resultType, 'complete'); be({ acts: 'own' }); assert.deepEqual(of(await use('add_task', { title: 'Pens' }, { can: LINK })).state, 'done');
}));
test('sent again with what they did: a yes in InFlite is done, a no is a no, and neither is done twice', clocked(async ({ use, core, titles, waiting }, on) => {
  const id = (r: any) => asked(r).url.split('/').at(-1)!, yes = id(await use('add_task', bins, { can: LINK })), tubs = { ...bins, title: 'Tubs' }, no = id(await use('add_task', tubs, { can: LINK })); await core.ok(maya, 'plans.approve', { params: { id: yes } }); await core.ok(maya, 'plans.dismiss', { params: { id: no } }); on(2 * MINUTE);
  for (let i = 0; i < 2; i++) { const r = await use('add_task', bins, { can: LINK, answer: said('accept') }); assert.deepEqual([r.resultType, r.isError, of(r).state, of(r).change], ['complete', undefined, 'done', yes]); assert.match(of(r).say, /^Maya said yes/); } assert.deepEqual(await titles(), ['Bins']);
  const r = await use('add_task', tubs, { can: LINK, answer: said('accept') }); assert.deepEqual([r.resultType, of(r).state], ['complete', 'declined']); assert.deepEqual([await titles(), await waiting()], [['Bins'], []]);
}));
test('a note that was added to is the same change once it’s been said yes to', clocked(async ({ use, core, make, items }) => {
  const note = await make({ type: 'document', title: 'Cake', data: { kind: 'note', body: '<p>For <b>15</b></p><ul><li>Jam &amp; tea</li></ul>' } }); for (const [version, notes] of [[1, 'For 15\nJam & tea\n\nCandles <3'], [2, 'Something else\n\naltogether']] as const) {
    const args = { id: note.id, version, notes }, id = asked(await use('change_item', args, { can: LINK })).url.split('/').at(-1)!; await core.ok(maya, 'plans.approve', { params: { id } }); const r = await use('change_item', args, { can: LINK, answer: said('accept') }); assert.deepEqual([r.isError, of(r)?.state, of(r)?.change], [undefined, 'done', id], JSON.stringify(r)); assert.equal((await items())[0]!.version, version + 1); }
}));
test('whatever it says they pressed, nothing’s approved but in InFlite', clocked(async ({ use, titles, waiting, s }) => {
  const id = asked(await use('add_task', bins, { can: LINK })).url.split('/').at(-1)!;
  for (const [answer, bad] of [[said('accept'), true], [said('accept', { s0: true, approve: true }), true], [{}, true], [{ approve: true }, true], ['yes', true], [null, true], [said('decline'), undefined], [said('cancel'), undefined]] as const) {
    const r = await use('add_task', bins, { can: LINK, answer, more: { requestState: id, approved: true } }); assert.deepEqual([r.resultType, r.isError, r.inputRequests, of(r).state, of(r).open], ['complete', bad, undefined, 'waiting', `${OWN}/ask/plan/${id}`], JSON.stringify(answer)); assert.equal(of(r).say, 'Maya hasn’t answered yet. It’s waiting in InFlite. Use check_change later.');
  }
  assert.deepEqual(await titles(), []); assert.equal((await waiting()).length, 1); assert.ok(!s.names().some((n) => n === 'plans.yes' || n === 'plans.approve'));
  // (said of one nobody's been shown, it's no answer at all: it's put to them as if nothing had been said)
  assert.equal(asked(await use('add_task', { ...bins, title: 'Tubs' }, { can: LINK, answer: said('accept', { s0: true }) })).mode, 'url'); assert.deepEqual(await titles(), []);
}));
test('asked twice at one moment, the link’s given to one of them', clocked(async ({ use, waiting }) => {
  const all = await Promise.all([1, 2, 3].map(() => use('add_task', bins, { can: LINK }))); assert.deepEqual(all.map((r) => r.resultType).sort(), ['complete', 'complete', 'input_required']); assert.equal((await waiting()).length, 1);
}));
test('one she’s changed meanwhile is hers: there’s no link to the old one, and nothing of hers is said', clocked(async ({ use, core }) => {
  const r = await use('add_task', bins), p = (await core.ok(maya, 'plans.list')).plans[0]!; await core.ok(maya, 'plans.make', { body: { title: p.title, instead: p.id, steps: [{ ...p.steps[0]!, item: { ...p.steps[0]!.item!, title: 'ZEBRA' } }] } }); const again = await use('add_task', bins, { can: LINK }); assert.deepEqual([again.resultType, of(again).state, of(again).change], ['complete', 'waiting', of(r).change]); assert.doesNotMatch(JSON.stringify(again), /ZEBRA/);
}));
test('what they’re asked, and what came of it, is in no log', clocked(async ({ use, s }) => {
  const old = console.error, all: string[] = []; console.error = (...x: unknown[]) => { all.push(x.join(' ')); }; try { await use('add_task', { ...bins, title: 'ZEBRA' }, { can: LINK }); await use('add_task', { ...bins, title: 'ZEBRA' }, { can: LINK, answer: said('accept', { ZEBRA: true }) }); await s.settle(); } finally { console.error = old; } assert.doesNotMatch(all.join('\n'), /ZEBRA/); assert.doesNotMatch(JSON.stringify(s.asked.filter((a) => a.service !== 'core')), /ZEBRA/);
}));

/* ---- asking for more, in the same way ---- */
test('asking to see more comes with its own link, and what it hears afterwards is what they said in InFlite', clocked(async ({ use, s }) => {
  const open = `${OWN}/ask/more/app_claude`, bodies = () => s.asked.filter((x) => x.name === 'access.want').map((x) => x.call.body), words = (r: any) => r.content.map((x: { text: string }) => x.text).join(' '); let state: string | undefined; s.answers['access.want'] = () => ({ open, ...(state ? { state } : {}) });
  const q = asked(await use('ask_for_more', { what: 'mail' }, { can: LINK })); assert.deepEqual(q, { mode: 'url', message: 'Claude asks to see Mail. You decide in InFlite.', url: open }); assert.deepEqual(bodies(), [{ what: 'mail' }]);
  for (const [is, action, bad, say] of [['waiting', 'accept', true, 'Maya hasn’t answered yet. The page is open for ten minutes.'], ['waiting', 'cancel', undefined, 'Maya hasn’t answered yet. The page is open for ten minutes.'], ['no', 'accept', undefined, 'Maya said not now. Don’t ask for this again today.'], ['on', 'decline', undefined, 'It’s on now, so you can look.']] as const) { state = is; const r = await use('ask_for_more', { what: 'mail' }, { can: LINK, answer: said(action, { s0: true }) }); assert.deepEqual([r.resultType, r.isError, words(r)], ['complete', bad, say]); }
  assert.deepEqual(bodies().slice(1), Array.from({ length: 4 }, () => ({ what: 'mail', again: true }))); state = undefined; assert.equal(asked(await use('ask_for_more', { what: 'mail' }, { can: LINK, answer: said('accept') })).url, open, 'an answer to what was never asked is asked');
  const plain = await use('ask_for_more', { what: 'mail' }); assert.deepEqual([plain.resultType, words(plain)], ['complete', `${open}\n\nGive this link to the person. They decide in InFlite.`]); assert.equal((await use('ask_for_more', { what: 'all' }, { can: LINK })).isError, true);
}));
