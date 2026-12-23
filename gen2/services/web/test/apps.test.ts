import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { routes, type Actor, type Call, type RouteSpec, type Scope } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { OWN, codeOf, stage, type Stage } from './fake.ts';
const BACK = 'https://assistant.example/back', verifier = 'v'.repeat(50), challenge = createHash('sha256').update(verifier).digest('base64url');
const json = (o: unknown, h: Record<string, string> = {}) => ({ method: 'POST', headers: { origin: OWN, 'content-type': 'application/json', ...h }, body: JSON.stringify(o) });
/** An app, from registering itself to holding a token, with identity remembering what was allowed. */
function app(actor: Partial<Actor> = {}) {
  const s = stage({ actor: { account: 'acc_maya', name: 'Maya', ...actor } }), allowed = new Map<string, { access: string; grant: string }>(); let n = 0;
  s.answers['app.grant'] = (c: Call) => { const b = c.body as unknown as { grant: string; scopes: Scope[] }, access = `app_${++n}`; allowed.set(access, { access, grant: b.grant }); s.people[b.grant] = testActor({ account: c.actor!.account, name: 'Maya', via: 'app', access, scopes: b.scopes, fresh: false }); return { access }; };
  s.answers['access.end'] = (c: Call) => { const x = allowed.get((c.params as unknown as { id: string }).id); if (x) { delete s.people[x.grant]; allowed.delete(x.access); } return { ok: true }; };
  const register = async (o: Record<string, unknown> = {}) => (await (await s.go('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Assistant', redirect_uris: [BACK], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], ...o }) })).json() as { client_id: string }).client_id;
  const request = (client: string, o: Record<string, string> = {}) => new URLSearchParams({ response_type: 'code', client_id: client, redirect_uri: BACK, scope: 'day:read items:read', state: 'st', code_challenge: challenge, code_challenge_method: 'S256', resource: `${OWN}/mcp`, ...o }).toString();
  const allow = async (q: string, scopes: string[], yes = true) => s.go('/v2/apps/allow', json({ request: q, yes, scopes }, s.as('good')));
  const token = (o: Record<string, string>) => s.go('/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });
  const swap = (client: string, code: string, o: Record<string, string> = {}) => token({ grant_type: 'authorization_code', client_id: client, redirect_uri: BACK, code, code_verifier: verifier, ...o });
  const whole = async (o: Record<string, string> = {}, scopes = ['day:read', 'items:read']) => { const client = await register(), url = new URL((await (await allow(request(client, o), scopes)).json() as { url: string }).url), r = await swap(client, url.searchParams.get('code')!, o.resource ? { resource: o.resource } : {}); assert.equal(r.status, 200, await r.clone().text()); return { client, ...await r.json() as { access_token: string; refresh_token: string; scope: string } }; };
  return { s, allowed, register, request, allow, token, swap, whole };
}
const rpc = (s: Stage, token: string | null, m: unknown, h: Record<string, string> = {}) => s.go('/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: `Bearer ${token}` } : {}), ...h }, body: typeof m === 'string' ? m : JSON.stringify(m) });
const call = (method: string, params?: unknown, id = 1) => ({ jsonrpc: '2.0', id, method, params });

test('an assistant finds its own way in: 401, the resource, the server, registering, asking, a token', async () => {
  const { s, register, request, allow, swap } = app(), no = await rpc(s, null, call('initialize')); assert.equal(no.status, 401);
  const about = /resource_metadata="([^"]+)"/.exec(no.headers.get('www-authenticate')!)![1]!, info = await (await s.go(new Request(about))).json() as { resource: string; authorization_servers: string[] }; assert.equal(info.resource, `${OWN}/mcp`);
  const server = await (await s.go('/.well-known/oauth-authorization-server')).json() as Record<string, unknown>; assert.equal(server.issuer, info.authorization_servers[0]); assert.equal(server.authorization_endpoint, `${OWN}/apps/allow`); assert.deepEqual(server.code_challenge_methods_supported, ['S256']);
  const client = await register(), q = request(client), ask = await (await s.go(`/v2/apps/ask?request=${encodeURIComponent(q)}`, { headers: s.as('good') })).json(); assert.deepEqual(ask, { name: 'Assistant', site: null, scopes: ['day:read', 'items:read'], to: 'assistant.example', local: false, known: false });
  assert.equal((await s.go(`/apps/allow?${q}`)).status, 200, 'the page that asks is the app');
  const yes = await allow(q, ['day:read']); assert.equal(yes.status, 200, await yes.clone().text()); const back = new URL((await yes.json() as { url: string }).url); assert.equal(back.origin + back.pathname, BACK); assert.equal(back.searchParams.get('state'), 'st'); assert.equal(back.searchParams.get('iss'), OWN);
  const g = s.asked.find((a) => a.name === 'app.grant')!.call.body as unknown as { grant: string; scopes: string[] }; assert.match(g.grant, /^if2g_/); assert.deepEqual(g.scopes, ['day:read'], 'only what was agreed to');
  const code = back.searchParams.get('code')!; assert.equal((await swap(client, code, { code_verifier: 'x'.repeat(50) })).status, 400, 'a code alone is no use');
  const again = new URL((await (await allow(q, ['day:read'])).json() as { url: string }).url).searchParams.get('code')!, t = await (await swap(client, again)).json() as { access_token: string; scope: string }; assert.equal(t.scope, 'day:read');
  const list = await (await rpc(s, t.access_token, call('tools/list'))).json() as { result: { tools: { name: string }[] } }; assert.deepEqual(list.result.tools.map((x) => x.name), ['read_day']);
  assert.equal((await swap(client, again)).status, 400, 'a code works once');
});
test('what’s asked for is checked again when it’s allowed', async () => {
  const { s, register, request, allow } = app(), client = await register(), q = request(client);
  assert.equal(await codeOf(await allow(q, ['money:read'])), 'bad_request'); assert.equal(await codeOf(await allow(q, [])), 'bad_request');
  for (const bad of [{ redirect_uri: 'https://evil.example/' }, { client_id: 'nobody' }, { code_challenge_method: 'plain' }, { code_challenge: '' }, { scope: 'everything' }, { resource: 'https://evil.example/mcp' }] as Record<string, string>[]) assert.equal(await codeOf(await allow(request(client, bad), ['day:read'])), 'cannot', JSON.stringify(bad));
  assert.ok(!s.names().includes('app.grant'));
  const no = new URL((await (await allow(q, [], false)).json() as { url: string }).url); assert.equal(no.searchParams.get('error'), 'access_denied'); assert.equal(no.searchParams.get('code'), null); assert.ok(!s.names().includes('app.grant'));
  s.people.good = testActor({ fresh: false }); assert.equal(await codeOf(await allow(q, ['day:read'])), 'confirm'); assert.equal(await codeOf(await s.go('/v2/apps/allow', json({ request: q, yes: true, scopes: ['day:read'] }))), 'signed_out');
});
test('a token is for the address it was asked for, and what it was allowed', async () => {
  const { s, whole } = app(), m = await whole(), api = await whole({ resource: `${OWN}/v2` }), day = '/v2/day?from=2026-12-21', get = (p: string, t: string, h = {}) => s.go(p, { headers: { authorization: `Bearer ${t}`, ...h } });
  assert.equal((await get(day, api.access_token)).status, 200); assert.equal((await get('/v2/money', api.access_token)).status, 403); assert.equal((await get('/v2/access', api.access_token, s.as('good'))).status, 403, 'a session beside it lends it nothing');
  assert.equal((await rpc(s, api.access_token, call('ping'))).status, 401, 'a token for the API isn’t one for /mcp'); assert.equal((await rpc(s, m.access_token, call('ping'))).status, 200); assert.equal((await rpc(s, `${m.access_token}x`, call('ping'))).status, 401);
  const who = s.asked.find((a) => a.name === 'day.get')!.call.actor!; assert.deepEqual([who.account, who.via, who.fresh, who.scopes], ['acc_maya', 'app', false, ['day:read', 'items:read']]);
});
test('ending an app in the list of access stops it at once, and it can’t refresh its way back', async () => {
  const { s, allowed, whole, token } = app(), t = await whole(), [access] = [...allowed.keys()];
  const next = await (await token({ grant_type: 'refresh_token', client_id: t.client, refresh_token: t.refresh_token })).json() as { access_token: string; refresh_token: string }; assert.equal((await rpc(s, next.access_token, call('ping'))).status, 200);
  assert.equal((await s.go(`/v2/access/${access}`, { method: 'DELETE', headers: { ...s.as('good'), origin: OWN } })).status, 200); await s.settle(); assert.ok(s.names().includes('live.end'));
  assert.equal((await rpc(s, next.access_token, call('ping'))).status, 401); assert.equal((await token({ grant_type: 'refresh_token', client_id: t.client, refresh_token: next.refresh_token })).status, 400);
});
test('identity having ended it is enough, even if the library’s own copy is still there', async () => {
  const { s, allowed, whole, token } = app(), t = await whole(); delete s.people[[...allowed.values()][0]!.grant];
  assert.equal((await rpc(s, t.access_token, call('ping'))).status, 401); const r = await token({ grant_type: 'refresh_token', client_id: t.client, refresh_token: t.refresh_token }); assert.equal(r.status, 400); assert.equal((await r.json() as { error: string }).error, 'invalid_grant');
});
test('an app that signs itself out leaves the list; connecting again replaces the last time', async () => {
  const { s, allowed, whole, token, allow, request } = app(), t = await whole(); assert.equal(allowed.size, 1);
  await allow(request(t.client), ['day:read']); await s.settle(); assert.deepEqual([...allowed.keys()], ['app_2'], 'the first was ended'); assert.equal((await rpc(s, t.access_token, call('ping'))).status, 401);
  const u = await whole(); assert.equal(allowed.size, 2); assert.equal((await token({ token: u.refresh_token, client_id: u.client })).status, 200); await s.settle(); assert.ok(!allowed.has('app_3')); assert.equal((await rpc(s, u.access_token, call('ping'))).status, 401);
});
test('"this wasn’t me" ends every app', async () => {
  const { s, whole } = app(), t = await whole(); s.answers['connections.list'] = () => ({ connections: [] }); s.answers['hooks.list'] = () => ({ hooks: [] });
  assert.equal((await s.go('/v2/access/not-me', json({}, s.as('good')))).status, 200); assert.equal((await rpc(s, t.access_token, call('ping'))).status, 401);
});
test('without the store, outside apps are said to be not ready, and nothing else stops', async () => {
  const s = stage({ env: { OAUTH_KV: undefined } }); assert.equal((await s.go('/oauth/token', { method: 'POST', body: '' })).status, 503); assert.equal((await s.go('/v2/spaces', { headers: s.as('good') })).status, 200); assert.equal((await rpc(s, 'a:b:c12345', call('ping'))).status, 401);
});

/* ---- a conversation ---- */
const talker = (o: Partial<Actor> = {}) => { const s = stage(); s.people['if2_tok12345'] = testActor({ via: 'token', scopes: ['day:read', 'items:read', 'plans:write'], fresh: false, name: 'Ada', ...o }); return { s, say: async (m: unknown, h?: Record<string, string>) => { const r = await rpc(s, 'if2_tok12345', m, h); return { status: r.status, body: r.status === 202 || r.status === 405 ? null : await r.json() as { id?: unknown; result?: Record<string, unknown>; error?: { code: number } } }; } }; };
test('a whole conversation: hello, what can you do, do it', async () => {
  const { s, say } = talker();
  const hi = await say(call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } })); assert.equal(hi.body!.result!.protocolVersion, '2025-06-18'); assert.deepEqual(hi.body!.result!.capabilities, { tools: { listChanged: false } });
  assert.equal((await say(call('initialize', { protocolVersion: '1999-01-01' }))).body!.result!.protocolVersion, '2025-11-25'); assert.equal((await say({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const tools = (await say(call('tools/list'), { 'mcp-protocol-version': '2025-06-18' })).body!.result!.tools as { name: string; inputSchema: { type: string; properties: object; required?: string[] }; annotations: { readOnlyHint: boolean } }[];
  assert.ok(tools.some((t) => t.name === 'read_day') && tools.some((t) => t.name === 'propose_plan'), tools.map((t) => t.name).join()); assert.ok(!tools.some((t) => /money|mail/.test(t.name)), 'nothing it isn’t allowed'); for (const t of tools) assert.equal(t.inputSchema.type, 'object', t.name);
  assert.deepEqual(tools.find((t) => t.name === 'read_day')!.inputSchema.required, ['from']);
  const got = (await say(call('tools/call', { name: 'read_day', arguments: { from: '2026-12-21' } }))).body!.result as { structuredContent: { days: unknown[] }; content: { text: string }[]; isError?: boolean }; assert.equal(got.isError, undefined); assert.deepEqual(JSON.parse(got.content[0]!.text), got.structuredContent); assert.ok(Array.isArray(got.structuredContent.days));
  assert.deepEqual(s.asked.find((a) => a.name === 'day.get')!.call.query, { from: '2026-12-21' });
});
test('a tool that can’t says why; a mistake in the protocol is told apart', async () => {
  const { s, say } = talker(), use = async (name: string, args: unknown) => (await say(call('tools/call', { name, arguments: args }))).body!;
  const bad = (await use('read_day', { from: 'today' })).result as { isError: boolean; content: { text: string }[] }; assert.equal(bad.isError, true); assert.match(bad.content[0]!.text, /“from”/);
  assert.equal((await use('list_mail', {})).result?.isError, true, 'named or not, it isn’t allowed'); assert.deepEqual(s.names(), []); assert.equal((await use('nothing', {})).error!.code, -32602); assert.equal((await say(call('resources/list'))).body!.error!.code, -32601);
  assert.equal((await say('{')).body!.error!.code, -32700); assert.equal((await say({ hello: 1 })).status, 400); assert.equal((await say(call('ping'), { 'mcp-protocol-version': '2020-01-01' })).status, 400);
  s.answers['day.get'] = () => { throw new Error('secret table'); }; const old = console.error; console.error = () => {}; assert.doesNotMatch(JSON.stringify(await use('read_day', { from: '2026-12-21' })), /secret/); console.error = old;
});
test('no tool changes anything but by proposing', async () => {
  const { tools } = await import('../src/mcp.ts'); assert.deepEqual([...tools].filter(([, t]) => t.spec.method !== 'GET').map(([n]) => n), ['propose_plan']);
});
test('an assistant isn’t offered what isn’t built yet, and one that asks for it anyway is told so, never given all of it as if it were', async () => {
  const { s, say } = talker({ scopes: ['mail:read'], role: 'member' }), tools = (await say(call('tools/list'))).body!.result!.tools as { name: string; inputSchema: { properties: object } }[], has = Object.keys(tools.find((t) => t.name === 'list_mail')!.inputSchema.properties);
  assert.ok(has.includes('box')); for (const k of (routes['mail.list'] as RouteSpec).soon ?? []) assert.ok(!has.includes(k), k); s.answers['mail.list'] = () => ({ threads: [], next: null, unread: 0 }); await say(call('tools/call', { name: 'list_mail', arguments: { show: 'files' } })); assert.equal((s.asked.find((a) => a.name === 'mail.list')!.call.query as { show?: string }).show, 'files', 'mail hears of it, and refuses');
});
test('no cookie works at /mcp, no other site’s page, and there’s no stream to open', async () => {
  const { s, say } = talker(); assert.equal((await rpc(s, null, call('ping'), s.as('good'))).status, 401); assert.equal((await say(call('ping'), { origin: 'https://evil.example' })).status, 403); assert.equal((await say(call('ping'), { origin: OWN })).status, 200);
  assert.equal((await s.go('/mcp', { headers: { authorization: 'Bearer if2_tok12345' } })).status, 405);
});
test('nothing of Mail’s is offered to an app, or by one, for someone who hasn’t got Mail', async () => {
  const { s, register, request, allow } = app(), client = await register(), ask = async (scope: string) => s.go(`/v2/apps/ask?request=${encodeURIComponent(request(client, { scope }))}`, { headers: s.as('good') }), scopes = async (scope: string) => (await (await ask(scope)).json() as { scopes: string[] }).scopes;
  s.answers['mail.access'] = () => ({ on: false }); assert.deepEqual(await scopes('day:read mail:read'), ['day:read']); assert.equal(await codeOf(await ask('mail:read')), 'cannot'); assert.equal(await codeOf(await allow(request(client, { scope: 'day:read mail:read' }), ['day:read', 'mail:read'])), 'bad_request');
  s.answers['mail.access'] = () => ({ on: true }); assert.deepEqual(await scopes('day:read mail:read'), ['day:read', 'mail:read']);
  // (one that was let in to it before)
  const t = talker({ scopes: ['day:read', 'mail:read'], role: 'member' }), names = async () => ((await t.say(call('tools/list'))).body!.result!.tools as { name: string }[]).map((x) => x.name); t.s.answers['mail.access'] = () => ({ on: true }); assert.ok((await names()).includes('list_mail'));
  t.s.answers['mail.access'] = () => ({ on: false }); assert.deepEqual((await names()).filter((n) => /mail/.test(n)), []); assert.ok((await names()).includes('read_day')); t.s.answers['mail.access'] = () => { throw new Error('not now'); }; assert.deepEqual((await names()).filter((n) => /mail/.test(n)), [], 'and if it can’t be asked, they’re left out');
});
test('an assistant is told, before it asks, that an empty read_fitness may be because their training is in the older InFlite', async () => {
  const { say } = talker({ scopes: ['rides:read'], role: 'member' }), tools = (await say(call('tools/list'))).body!.result!.tools as { name: string; title: string; description: string }[], t = tools.find((x) => x.name === 'read_fitness')!; assert.equal(t.title, 'Your training today'); assert.match(t.description, /older InFlite.*empty for that reason.*read_training_week/); assert.ok(tools.some((x) => x.name === 'read_training_week'));
});
