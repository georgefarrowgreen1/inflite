import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { Area, DIRECT, Refused, ScopeName, routes, type Actor, type Call, type Reach, type RouteName, type RouteSpec, type Scope } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { OWN, codeOf, names, requestFor, stage, type Stage } from './fake.ts'; import { ranOut } from '../src/apps.ts'; import { FILES, SOCKETS, forgetLimits, fromOutside, gate } from '../src/guard.ts'; import { KNOWN, knownAs } from '../src/known.ts'; import { world } from '../src/router.ts'; import { jobsDue } from '../src/jobs.ts';
const BACK = 'https://assistant.example/back', verifier = 'v'.repeat(50), challenge = createHash('sha256').update(verifier).digest('base64url');
const NEW = 'https://inflite.ai', json = (o: unknown, h: Record<string, string> = {}, origin = OWN) => ({ method: 'POST', headers: { origin, 'content-type': 'application/json', ...h }, body: JSON.stringify(o) });
/** An app, from registering itself to holding a token, with identity remembering what was allowed. */
function app(actor: Partial<Actor> = {}, on = OWN, s = stage({ actor: { account: 'acc_maya', name: 'Maya', ...actor }, env: { ALSO: NEW } })) {
  const go = (p: string, i?: RequestInit) => s.go(new Request(on + p, i)), allowed = new Map<string, { access: string; grant: string }>(); let n = 0;
  s.answers['app.grant'] = (c: Call) => { const b = c.body as unknown as { grant: string; reach: Reach }, access = `${on === OWN ? 'app' : 'new'}_${++n}`; allowed.set(access, { access, grant: b.grant }); s.people[b.grant] = testActor({ account: c.actor!.account, name: 'Maya', via: 'app', access, scopes: b.reach.scopes, acts: b.reach.acts, fresh: false }); return { access }; };
  s.answers['access.end'] = (c: Call) => { const x = allowed.get((c.params as unknown as { id: string }).id); if (x) { delete s.people[x.grant]; allowed.delete(x.access); } return { ok: true }; };
  const register = async (o: Record<string, unknown> = {}) => (await (await go('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Assistant', redirect_uris: [BACK], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], ...o }) })).json() as { client_id: string }).client_id;
  const request = (client: string, o: Record<string, string> = {}) => new URLSearchParams({ response_type: 'code', client_id: client, redirect_uri: BACK, scope: 'day:read items:read', state: 'st', code_challenge: challenge, code_challenge_method: 'S256', resource: `${on}/mcp`, ...o }).toString();
  const allow = async (q: string, scopes: string[], yes = true) => go('/v2/apps/allow', json({ request: q, yes, scopes, acts: 'ask' }, s.as('good'), on));
  const token = (o: Record<string, string>) => go('/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });
  const swap = (client: string, code: string, o: Record<string, string> = {}) => token({ grant_type: 'authorization_code', client_id: client, redirect_uri: BACK, code, code_verifier: verifier, ...o });
  const whole = async (o: Record<string, string> = {}, scopes = ['day:read', 'items:read']) => { const client = await register(), url = new URL((await (await allow(request(client, o), scopes)).json() as { url: string }).url), r = await swap(client, url.searchParams.get('code')!, o.resource ? { resource: o.resource } : {}); assert.equal(r.status, 200, await r.clone().text()); return { client, ...await r.json() as { access_token: string; refresh_token: string; scope: string } }; };
  return { s, allowed, register, request, allow, token, swap, whole };
}
const rpc = (s: Stage, token: string | null, m: unknown, h: Record<string, string> = {}, at = `${OWN}/mcp`) => s.go(new Request(at, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: `Bearer ${token}` } : {}), ...h }, body: typeof m === 'string' ? m : JSON.stringify(m) }));
const call = (method: string, params?: unknown, id = 1) => ({ jsonrpc: '2.0', id, method, params });

test('an assistant finds its own way in: 401, the resource, the server, registering, asking, a token', async () => {
  const { s, register, request, allow, swap } = app(), no = await rpc(s, null, call('initialize')); assert.equal(no.status, 401);
  const about = /resource_metadata="([^"]+)"/.exec(no.headers.get('www-authenticate')!)![1]!, info = await (await s.go(new Request(about))).json() as { resource: string; authorization_servers: string[] }; assert.equal(info.resource, `${OWN}/mcp`);
  const server = await (await s.go('/.well-known/oauth-authorization-server')).json() as Record<string, unknown>; assert.equal(server.issuer, info.authorization_servers[0]); assert.equal(server.authorization_endpoint, `${OWN}/apps/allow`); assert.deepEqual(server.code_challenge_methods_supported, ['S256']);
  const client = await register(), q = request(client), ask = await (await s.go(`/v2/apps/ask?request=${encodeURIComponent(q)}`, { headers: s.as('good') })).json(); assert.deepEqual(ask, { name: 'Assistant', site: null, scopes: ['day:read', 'items:read'], to: 'assistant.example', local: false, known: false });
  assert.equal((await s.go(`/apps/allow?${q}`)).status, 200, 'the page that asks is the app');
  const yes = await allow(q, ['day:read']); assert.equal(yes.status, 200, await yes.clone().text()); const back = new URL((await yes.json() as { url: string }).url); assert.equal(back.origin + back.pathname, BACK); assert.equal(back.searchParams.get('state'), 'st'); assert.equal(back.searchParams.get('iss'), OWN);
  const g = s.asked.find((a) => a.name === 'app.grant')!.call.body as unknown as { grant: string; reach: Reach }; assert.match(g.grant, /^if2g_/); assert.deepEqual(g.reach.scopes, ['day:read'], 'only what was agreed to');
  const code = back.searchParams.get('code')!; assert.equal((await swap(client, code, { code_verifier: 'x'.repeat(50) })).status, 400, 'a code alone is no use');
  const again = new URL((await (await allow(q, ['day:read'])).json() as { url: string }).url).searchParams.get('code')!, t = await (await swap(client, again)).json() as { access_token: string; scope: string }; assert.equal(t.scope, 'day:read');
  const list = await (await rpc(s, t.access_token, call('tools/list'))).json() as { result: { tools: { name: string }[] } }; assert.deepEqual(list.result.tools.map((x) => x.name), ['read_day', 'find_free_time', 'find_better_time', 'read_likes', 'ask_for_more']);
  assert.equal((await swap(client, again)).status, 400, 'a code works once');
});
test('an app’s name is asked about as it’ll be listed: one line, with nothing unseen in it, and inside its quotes', async () => {
  const { s, register, request, allow } = app(), client = await register({ client_name: ' Notes\u202e\u200b\n for “Maya” \u2066' }), q = request(client), name = 'Notes for ‘Maya’';
  assert.equal((await (await s.go(`/v2/apps/ask?request=${encodeURIComponent(q)}`, { headers: s.as('good') })).json() as { name: string }).name, name); await allow(q, ['day:read']); assert.equal((s.asked.find((a) => a.name === 'app.grant')!.call.body as unknown as { name: string }).name, name);
  const none = await register({ client_name: '\u200b\u2060' }); assert.equal((await (await s.go(`/v2/apps/ask?request=${encodeURIComponent(request(none))}`, { headers: s.as('good') })).json() as { name: string }).name, 'An app');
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

/* ---- what each may reach ---- */
const ALL = [...ScopeName.options], grantOf = (s: Stage) => s.asked.filter((a) => a.name === 'app.grant').at(-1)!.call.body as unknown as { name: string; scopes: Scope[]; reach: Reach; asked: Scope[]; known: boolean };
test('what changes things directly is never offered, and what’s chosen goes with it', async () => {
  const { s, allowed, register, request, allow } = app(), client = await register(), q = request(client, { scope: `${ALL.join(' ')} offline_access` }), look = async (r: string) => s.go(`/v2/apps/ask?request=${encodeURIComponent(r)}`, { headers: s.as('good') }), all = (await (await look(q)).json() as { scopes: Scope[] }).scopes;
  assert.deepEqual(all, ALL.filter((x) => !DIRECT.includes(x))); for (const x of DIRECT) assert.equal(await codeOf(await allow(q, ['day:read', x])), 'bad_request', x);
  const none = await look(request(client, { scope: 'items:write mail:send' })); assert.equal(none.status, 422); assert.match((await none.json() as { error: { message: string } }).error.message, /This app can put changes forward, and you approve them\./);
  await allow(q, ['day:read']); assert.deepEqual([grantOf(s).reach, grantOf(s).asked, grantOf(s).known], [{ scopes: ['day:read'], spaces: [], acts: 'ask', until: null }, all, false], 'nothing shared unless it’s said');
  const until = new Date(Date.now() + 864e5).toISOString(), more = (o: object) => s.go('/v2/apps/allow', json({ request: q, yes: true, scopes: ['day:read', 'mail:read'], acts: 'ask', ...o }, s.as('good')));
  // (a page kept from an earlier release says nothing of how it may change things, so nothing's let in by it)
  { const before = allowed.size, r = await more({ acts: undefined }); assert.equal(r.status, 422); assert.match(await r.text(), /this page is from the one before/); assert.equal(allowed.size, before); }
  assert.equal((await more({ spaces: ['spc_home'], until })).status, 200); assert.deepEqual(grantOf(s).reach, { scopes: ['day:read', 'mail:read'], spaces: ['spc_home'], acts: 'ask', until }); s.asked.length = 0;
  assert.equal(await codeOf(await more({ acts: 'own' })), 'cannot'); assert.equal(await codeOf(await more({ until: '2020-01-01T00:00:00Z' })), 'bad_request'); assert.ok(!s.names().includes('app.grant')); assert.equal((await more({ scopes: ['day:read'], acts: 'own', spaces: 'all' })).status, 200); assert.deepEqual([grantOf(s).reach.acts, grantOf(s).reach.spaces], ['own', 'all']);
});
test('what it may do is what identity says now, not what its token was made with', async () => {
  const { s, allowed, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), grant = [...allowed.values()][0]!.grant, get = async (p: string) => (await s.go(p, { headers: { authorization: `Bearer ${t.access_token}` } })).status, may = (o: Partial<Actor>) => { s.people[grant] = { ...s.people[grant]!, ...o }; };
  assert.deepEqual([await get('/v2/day?from=2026-12-21'), await get('/v2/money')], [200, 403]); may({ scopes: ['money:read'], spaces: ['spc_home'] }); assert.deepEqual([await get('/v2/day?from=2026-12-21'), await get('/v2/money')], [403, 200]); assert.deepEqual(s.asked.findLast((a) => a.name === 'money.get')!.call.actor!.spaces, ['spc_home']);
  may({ scopes: '*' }); assert.equal(await get('/v2/money'), 403, 'an app that may do everything is no app of ours');
});
test('either permission is enough for what holds both kinds, and each tool’s offered for either', async () => {
  const { s, say } = talker({ scopes: ['notes:read'] }), tools = ((await say(call('tools/list'))).body!.result!.tools as { name: string }[]).map((x) => x.name); assert.deepEqual(tools.sort(), ['read_item', 'search', 'whats_new']);
  const get = async (p: string) => (await s.go(p, { headers: { authorization: 'Bearer if2_tok12345' } })).status; assert.deepEqual([await get('/v2/items'), await get('/v2/files/itm_1/versions'), await get('/v2/bin')], [200, 200, 403]); s.people['if2_tok12345']!.scopes = ['items:read']; assert.deepEqual([await get('/v2/items'), await get('/v2/files/itm_1/versions'), await get('/v2/room')], [200, 403, 403]);
});
/** Everything an app can ever reach, by what it needs for it. Each only shows something, puts something forward (`plans.make`, `likes.suggest`, and `plans.wish` and `plans.move`, which find its times) or works something out (`routes.plan`). A new route with a
 *  permission fails the test below until it's been thought about and put here: a GET is no promise that nothing changes, as one that opens a stream has shown. */
const REACHES: Partial<Record<Scope | 'nothing', RouteName[]>> = {
  nothing: ['invite.look', 'weather.find', 'health'],
  'day:read': ['me.get', 'day.get', 'day.gaps', 'items.better', 'likes.get'],
  'items:read': ['items.list', 'items.get', 'items.better', 'changes.list', 'library.get', 'search', 'bin.list'],
  'notes:read': ['items.list', 'items.get', 'changes.list', 'library.get', 'search'],
  'people:read': ['people.list', 'people.get', 'photo.list', 'photo.get'],
  'plans:write': ['plans.make', 'plans.wish', 'plans.move', 'likes.suggest'],
  'weather:read': ['weather.get', 'weather.places', 'weather.warnings', 'weather.more', 'weather.record'],
  'rides:read': ['left.look', 'changes.list', 'fitness.get', 'fitness.routes', 'fitness.week', 'fitness.activities', 'fitness.activity', 'fitness.progress', 'fitness.records', 'fitness.year', 'fitness.totals', 'fitness.figures', 'fitness.nights', 'fitness.numbers', 'plan.get', 'session.get', 'workouts.list', 'workouts.get', 'races.list', 'races.get',
    'gear.list', 'share.list', 'astra.home', 'astra.kept', 'astra.board', 'astra.ghost', 'astra.events', 'astra.event', 'astra.riding', 'astra.next', 'routes.plan'],
  'money:read': ['money.get', 'money.company', 'money.chart', 'money.worth', 'money.income', 'money.find', 'money.news', 'money.regular', 'money.past'],
  'mail:read': ['mail.list', 'mail.thread', 'mail.letter', ],
};
const sorted = (x: Iterable<string>) => [...new Set(x)].sort();
test('what an app can reach is on a list, GETs and all, for each permission and with every one', async () => {
  const { s, allowed, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), grant = [...allowed.values()][0]!.grant, every = names.filter((n) => { const r = routes[n] as unknown as RouteSpec; return r.access !== 'internal' && r.path.startsWith('/v2/') && !fromOutside(n); }); assert.ok(every.length > 300);
  for (const has of [...ALL.map((x) => [x]), ALL, []] as Scope[][]) {
    s.people[grant] = { ...s.people[grant]!, scopes: has, role: 'owner' }; const through: string[] = []; for (const n of every) { forgetLimits(); const code = await codeOf(await s.go(requestFor(n, { headers: { authorization: `Bearer ${t.access_token}`, upgrade: 'websocket', origin: OWN } }))); if (code !== 'not_allowed' && code !== 'not_found') through.push(n); }
    assert.deepEqual(sorted(through), sorted([...REACHES.nothing!, ...has.flatMap((x) => REACHES[x] ?? [])]), has.join(' ') || 'nothing');
  }
});
test('there are no files for an app, whatever it was given; a key of theirs, and their own screens, have them', async () => {
  const { s, allowed, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), grant = [...allowed.values()][0]!.grant; s.people[grant] = { ...s.people[grant]!, scopes: ALL, acts: 'own' }; s.people['if2_tok12345'] = testActor({ via: 'token', scopes: ALL, fresh: false }); await s.settle(); s.asked.length = 0;
  for (const p of ['/v2/files/doc_1', '/v2/files/doc_1/versions', '/v2/files/doc_1/versions/ver_1', '/v2/room', '/v2/mail/files/fil_1', '/v2/mail/messages/msg_1/original', '/v2/astra/road']) { assert.equal(await codeOf(await s.go(p, { headers: { authorization: `Bearer ${t.access_token}` } })), 'not_found', p); assert.deepEqual(s.names(), [], 'it goes no further than the front door'); }
  for (const n of FILES) { assert.doesNotThrow(() => gate(n, testActor({ via: 'token', scopes: ALL })), n); assert.doesNotThrow(() => gate(n, testActor({})), n); } assert.equal((await s.go('/v2/room', { headers: { authorization: 'Bearer if2_tok12345' } })).status, 200);
});
test('no app or key of theirs opens a stream, whatever it may do: only InFlite’s own screens', async () => {
  const { s, allowed, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), grant = [...allowed.values()][0]!.grant; s.people[grant] = { ...s.people[grant]!, scopes: ALL, acts: 'own' }; s.people['if2_tok12345'] = testActor({ via: 'token', scopes: ALL, fresh: false }); await s.settle(); s.asked.length = 0;
  const open = (path: string, headers: Record<string, string>) => s.go(path, { headers: { ...headers, upgrade: 'websocket', origin: OWN } }); assert.ok(SOCKETS.size >= 3);
  for (const [n, path] of [['live', '/v2/live'], ['astra.world', '/v2/astra/world'], ['astra.pair', '/v2/astra/pair?as=ride']] as const) {
    assert.ok(SOCKETS.has(n)); for (const key of [t.access_token, 'if2_tok12345']) assert.equal(await codeOf(await open(path, { authorization: `Bearer ${key}` })), 'not_allowed', n); assert.ok(!s.names().includes(n), n); s.answers[n] = () => new Response('hello'); assert.equal((await open(path, s.as('good'))).status, 200, n);
    // (by who's asking, and not only as the contract gives it no permission to go by)
    for (const via of ['app', 'token'] as const) assert.throws(() => gate(n, testActor({ via, scopes: '*' })), /Only InFlite’s own screens/);
  }
});
test('no app changes anything directly, whatever identity says it may do; a token still can', async () => {
  const { s, allowed, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), grant = [...allowed.values()][0]!.grant, as = { authorization: `Bearer ${t.access_token}` }; s.people[grant] = { ...s.people[grant]!, scopes: ALL, role: 'owner' }; s.people['if2_tok12345'] = testActor({ via: 'token', scopes: ALL, fresh: false });
  // (what other services post to with keys of their own is nobody's: whoever's asking isn't looked at)
  const FORWARDS = ['likes.suggest', 'plans.make', 'plans.move', 'plans.wish', 'routes.plan'], writes = names.filter((n) => { const r = routes[n] as unknown as RouteSpec; return r.method !== 'GET' && r.access !== 'internal' && r.path.startsWith('/v2/') && !fromOutside(n); }), through: string[] = []; assert.ok(writes.length > 150); await s.settle(); s.asked.length = 0;
  for (const n of writes) { const r = await s.go(requestFor(n, { headers: as })), code = await codeOf(r); if (code !== 'not_allowed') through.push(n); } assert.deepEqual(through.sort(), FORWARDS); assert.deepEqual([...new Set(s.names())].filter((n) => (routes[n] as unknown as RouteSpec).method !== 'GET' && n !== 'access.used' && n !== 'live.tell').sort(), FORWARDS, 'nor did any of them get further than the front door');
  const no = await s.go(requestFor('items.make', { headers: as })); assert.equal((await no.json() as { error: { message: string } }).error.message, 'This app can put changes forward, and you approve them.');
  for (const n of ['items.make', 'fitness.check', 'items.remove'] as const) { const r = await s.go(requestFor(n, { headers: { authorization: 'Bearer if2_tok12345' } })); assert.equal(r.status, 200, `${n}: ${await r.clone().text()}`); }
});
test('stopped, it gets nothing: by a tool, by asking the API, or what anyone may see', async () => {
  for (const held of ['person', 'owner', 'unchecked'] as const) {
    const { s, allowed, whole } = app(), t = await whole(), api = await whole({ resource: `${OWN}/v2` }), use = async () => (await (await rpc(s, t.access_token, call('tools/call', { name: 'read_day', arguments: { from: '2026-12-21' } }))).json() as { result: { isError?: boolean } }).result, get = async (p: string) => codeOf(await s.go(p, { headers: { authorization: `Bearer ${api.access_token}` } }));
    assert.equal((await use()).isError, undefined); assert.equal(await get('/v2/items'), 200); await s.settle(); s.asked.length = 0; for (const { grant } of allowed.values()) s.people[grant] = { ...s.people[grant]!, held };
    assert.equal((await use()).isError, true); for (const p of ['/v2/items', '/v2/day?from=2026-12-21', '/v2/weather', '/v2/weather/places?q=Leeds', '/v2/me']) assert.equal(await get(p), 'not_allowed', p); assert.deepEqual(s.names(), []);
  }
});

test('one busy assistant doesn’t stop another, or the person', async () => {
  const { s, whole } = app(), busy = await whole(), other = await whole(), ping = async (t: string) => (await rpc(s, t, call('ping'))).status; for (let i = 0; i < 120; i++) assert.equal(await ping(busy.access_token), 200, String(i));
  const r = await rpc(s, busy.access_token, call('ping')); assert.equal(await codeOf(r), 'slow_down'); assert.ok(Number(r.headers.get('retry-after')) > 0); assert.equal(await ping(other.access_token), 200); assert.equal((await s.go('/v2/day?from=2026-12-21', { headers: s.as('good') })).status, 200);
});
test('and so it is with each route: an app’s, a token’s and the person’s own are counted apart', async () => {
  const { s, whole } = app(), n = 'routes.plan', most = (routes[n] as unknown as RouteSpec).limit!, scopes = ['day:read', 'items:read'], one = await whole({ resource: `${OWN}/v2` }, scopes), two = await whole({ resource: `${OWN}/v2` }, scopes); for (const [k, a] of Object.entries(s.people)) if (a?.via === 'app') s.people[k] = { ...a, scopes: ALL };
  for (const id of ['tok_a', 'tok_b']) s.people[`if2_${id}12345`] = testActor({ via: 'token', access: id, scopes: ALL, fresh: false }); const as = (t: string) => ({ authorization: `Bearer ${t}` }), go = async (headers: Record<string, string>) => (await s.go(requestFor(n, { headers }))).status;
  for (let i = 0; i < most; i++) assert.equal(await go(as(one.access_token)), 200); assert.equal(await go(as(one.access_token)), 429); assert.equal(await go(as(two.access_token)), 200); for (let i = 0; i < most; i++) assert.equal(await go(as('if2_tok_a12345')), 200); assert.equal(await go(as('if2_tok_a12345')), 429); assert.equal(await go(as('if2_tok_b12345')), 200); assert.equal(await go(s.as('good')), 200);
});

test('stopped, it’s still answered, and told by whom and nothing else: not what it was allowed, nor anything of theirs', async () => {
  for (const [held, words] of [['person', 'Maya has paused this in InFlite.'], ['owner', 'Whoever runs this InFlite has turned assistants off.'], ['unchecked', 'Whoever runs this InFlite only allows assistants it can check.']] as const) {
    const { s, allowed, whole } = app(), t = await whole(), say = async (m: unknown) => await (await rpc(s, t.access_token, m)).json() as { result?: { isError?: boolean; content?: { text: string }[]; instructions?: string; tools?: { name: string }[] }; error?: { message: string } }; for (const { grant } of allowed.values()) s.people[grant] = { ...s.people[grant]!, held, scopes: [], spaces: [] }; s.asked.length = 0;
    const hi = (await say(call('initialize', { protocolVersion: '2025-06-18' }))).result!; assert.equal(hi.instructions, words); assert.doesNotMatch(JSON.stringify(hi), /London|read_day/); const all = (await say(call('tools/list'))).result!.tools!; assert.ok(all.some((x) => x.name === 'read_mail'), 'the same list whatever it was allowed'); assert.doesNotMatch(JSON.stringify(all), /Maya/);
    const r = (await say(call('tools/call', { name: 'read_day', arguments: { from: '2026-12-21' } }))).result!; assert.equal(r.isError, true); assert.equal(r.content![0]!.text, words); assert.deepEqual(s.names(), []);
  }
});
test('while the front door and identity are of different releases, an app gets less and never more', async () => {
  const { s, allowed, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), grant = [...allowed.values()][0]!.grant, get = async () => s.go('/v2/day?from=2026-12-21', { headers: { authorization: `Bearer ${t.access_token}` } }); assert.equal((await get()).status, 200);
  // (identity from before knows only the first of these, and would give it for good, in every space)
  assert.deepEqual([(s.asked.find((a) => a.name === 'app.grant')!.call.body as unknown as { scopes: Scope[] }).scopes, grantOf(s).reach.scopes], [[], ['day:read', 'items:read']]);
  // (nor does it say how an app may act, or that one's been stopped: so it isn't known, and it's asked again later)
  const { acts: _, ...before } = s.people[grant]!; s.people[grant] = before as Actor; const r = await get(); assert.equal(await codeOf(r), 'busy'); assert.ok(Number(r.headers.get('retry-after')) > 0);
});

/* ---- who's who ---- */
const CLAUDE = 'https://claude.ai/api/mcp/auth_callback';
test('an app’s known by exactly where it’s sent back to, and called what InFlite calls it', async () => {
  const { s, register, request, allow, token } = app(), ask = async (q: string) => await (await s.go(`/v2/apps/ask?request=${encodeURIComponent(q)}`, { headers: s.as('good') })).json() as { name: string; site: string | null; known: boolean; to: string; local: boolean };
  const client = await register({ client_name: 'Totally Claude', redirect_uris: [CLAUDE] }), q = request(client, { redirect_uri: CLAUDE }), a = await ask(q); assert.deepEqual([a.known, a.name, a.site, a.to], [true, 'Claude', 'https://claude.ai', 'claude.ai']);
  const url = new URL((await (await allow(q, ['day:read'])).json() as { url: string }).url); assert.equal(url.origin + url.pathname, CLAUDE, 'and only there is its code sent'); assert.deepEqual([grantOf(s).known, grantOf(s).name], [true, 'Claude']);
  // (and swapped only by naming that address, if any's named, and with what the code was asked for with)
  const swap = (o: Record<string, string>) => token({ grant_type: 'authorization_code', client_id: client, code: url.searchParams.get('code')!, ...o }); for (const o of [{ redirect_uri: BACK, code_verifier: verifier }, { redirect_uri: `${CLAUDE}/x`, code_verifier: verifier }, { redirect_uri: CLAUDE }, { redirect_uri: CLAUDE, code_verifier: 'x'.repeat(50) }] as Record<string, string>[]) assert.equal((await swap(o)).status, 400, JSON.stringify(o)); assert.equal((await swap({ redirect_uri: CLAUDE, code_verifier: verifier })).status, 200);
});
test('nothing like it is known, whatever it calls itself, nor one that has that address and was let in through another', async () => {
  const { s, register, request, allow, token } = app(), ask = async (q: string) => await (await s.go(`/v2/apps/ask?request=${encodeURIComponent(q)}`, { headers: s.as('good') })).json() as { name: string; known: boolean; site: string | null };
  for (const at of [`${CLAUDE}/x`, `${CLAUDE}/`, `${CLAUDE}?x=1`, 'https://claude.ai.example.com/api/mcp/auth_callback', 'https://claude.example.com/api/mcp/auth_callback', 'https://claude.ai/', 'http://localhost:4000/api/mcp/auth_callback', 'http://127.0.0.1/api/mcp/auth_callback']) {
    const client = await register({ client_name: 'Claude', redirect_uris: [at] }), q = request(client, { redirect_uri: at }), a = await ask(q); assert.deepEqual([a.known, a.name, a.site], [false, 'Claude', null], at); await allow(q, ['day:read']); assert.equal(grantOf(s).known, false, at);
  }
  const both = await register({ client_name: 'Claude', redirect_uris: [CLAUDE, BACK] }), theirs = request(both); assert.equal((await ask(theirs)).known, false); const code = new URL((await (await allow(theirs, ['day:read'])).json() as { url: string }).url).searchParams.get('code')!; assert.equal(grantOf(s).known, false); assert.equal((await token({ grant_type: 'authorization_code', client_id: both, redirect_uri: CLAUDE, code, code_verifier: verifier })).status, 400);
  assert.equal(knownAs(CLAUDE, false), 'Claude'); assert.equal(knownAs(CLAUDE, true), null, 'nor on their own computer, whatever’s in the list'); const local = 'http://localhost/back'; assert.equal(knownAs(local, true, new Map([[local, 'Something']])), null); for (const at of KNOWN.keys()) { const u = new URL(at); assert.deepEqual([u.protocol, u.href, u.search, u.hash], ['https:', at, '', '']); }
});
test('a website doesn’t make it known', async (t) => {
  const { s, request, allow } = app(), id = 'https://claude.example.com/client.json', here = globalThis as { Cloudflare?: unknown }; here.Cloudflare = { compatibilityFlags: { global_fetch_strictly_public: true } }; t.after(() => { delete here.Cloudflare; });
  t.mock.method(globalThis, 'fetch', async (u: string | URL | Request) => { assert.equal(String(u instanceof Request ? u.url : u), id); return Response.json({ client_id: id, client_name: 'Claude', redirect_uris: [BACK], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }); });
  const q = request(id), a = await (await s.go(`/v2/apps/ask?request=${encodeURIComponent(q)}`, { headers: s.as('good') })).json() as { known: boolean; site: string; name: string }; assert.deepEqual([a.known, a.site, a.name], [false, 'https://claude.example.com', 'Claude']); assert.equal((await allow(q, ['day:read'])).status, 200); assert.equal(grantOf(s).known, false);
});
test('a request without PKCE by S256 connects nothing', async () => {
  const { s, register, request, allow } = app(), client = await register(); for (const less of [['code_challenge'], ['code_challenge_method'], ['code_challenge', 'code_challenge_method']]) { const q = new URLSearchParams(request(client)); for (const k of less) q.delete(k); assert.equal(await codeOf(await allow(q.toString(), ['day:read'])), 'cannot', less.join()); } assert.ok(!s.names().includes('app.grant'));
});

/* ---- two addresses ---- */
test('a token for the old address works there and not at the new one', async () => {
  const old = app(), { s } = old, t = await old.whole(), now = app({}, NEW, s), there = `${NEW}/mcp`, renew = { grant_type: 'refresh_token', client_id: t.client, refresh_token: t.refresh_token };
  assert.equal((await rpc(s, t.access_token, call('ping'))).status, 200);
  const no = await rpc(s, t.access_token, call('ping'), {}, there); assert.equal(no.status, 401); assert.match(no.headers.get('www-authenticate')!, /resource_metadata="https:\/\/inflite\.ai\/\.well-known\/oauth-protected-resource\/mcp"/, 'and it’s told where to ask, there');
  assert.equal((await now.token(renew)).status, 400, 'nor does it renew there'); const next = await old.token(renew); assert.equal(next.status, 200, await next.clone().text()); assert.equal((await rpc(s, (await next.json() as { access_token: string }).access_token, call('ping'))).status, 200, 'and having been tried there spoils nothing');
  const q = old.request(t.client), code = new URL((await (await old.allow(q, ['day:read'])).json() as { url: string }).url).searchParams.get('code')!; assert.equal((await now.swap(t.client, code)).status, 400, 'nor a code');
  // (let in at the new one too, as itself: neither takes the other's place)
  const u = await now.whole(); assert.equal((await rpc(s, u.access_token, call('ping'), {}, there)).status, 200); assert.equal((await rpc(s, u.access_token, call('ping'))).status, 401);
});
test('what an app asks for at one address is refused at the other, so nobody’s sent on from letting it in', async () => {
  const old = app(), now = app({}, NEW, old.s), q = old.request(await old.register()), looks = (on: string) => old.s.go(new Request(`${on}/v2/apps/ask?${new URLSearchParams({ request: q })}`, { headers: old.s.as('good') }));
  assert.equal((await looks(OWN)).status, 200); assert.equal((await looks(NEW)).status, 422); assert.equal(await codeOf(await now.allow(q, ['day:read'])), 'cannot'); assert.equal((await old.allow(q, ['day:read'])).status, 200);
});
test('one app may be in at both, and neither takes the other’s place', async () => {
  const old = app(), { s } = old, t = await old.whole(), now = app({}, NEW, s), code = new URL((await (await now.allow(now.request(t.client), ['day:read'])).json() as { url: string }).url).searchParams.get('code')!, u = await now.swap(t.client, code); assert.equal(u.status, 200, await u.clone().text()); await s.settle();
  assert.equal((await rpc(s, (await u.json() as { access_token: string }).access_token, call('ping'), {}, `${NEW}/mcp`)).status, 200); assert.equal((await rpc(s, t.access_token, call('ping'))).status, 200); assert.deepEqual([old.allowed.size, now.allowed.size], [1, 1]);
});
test('each address is a server of its own, and says which one an app was let in at', async () => {
  const { s } = app(), get = async (at: string, p: string) => await (await s.go(new Request(at + p))).json() as Record<string, unknown>;
  for (const at of [OWN, NEW]) {
    const server = await get(at, '/.well-known/oauth-authorization-server'); assert.deepEqual([server.issuer, server.token_endpoint, server.authorization_endpoint], [at, `${at}/oauth/token`, `${at}/apps/allow`]);
    const about = await get(at, '/.well-known/oauth-protected-resource/mcp'); assert.deepEqual([about.resource, about.authorization_servers], [`${at}/mcp`, [at]]);
    s.asked.length = 0; await app({}, at, s).whole(); assert.equal((s.asked.find((a) => a.name === 'app.grant')!.call.body as unknown as { site: string }).site, at);
  }
});
test('an address not listed gets ours, not its own issuer', async () => {
  const s = stage({ env: { ALSO: NEW } }), at = 'https://web.workers.example', server = await (await s.go(new Request(`${at}/.well-known/oauth-authorization-server`))).json() as { issuer: string }; assert.equal(server.issuer, OWN);
  assert.match((await rpc(s, null, call('ping'), {}, `${at}/mcp`)).headers.get('www-authenticate')!, /resource_metadata="https:\/\/2\.inflite\.ai\//); assert.equal((await rpc(s, null, call('ping'), { origin: at }, `${at}/mcp`)).status, 403);
  // (what's sent there is put to ours whole)
  const { register, token } = app({}, at, s), client = await register(); assert.ok(client); const r = await token({ grant_type: 'refresh_token', client_id: client, refresh_token: 'a:b:c' }); assert.deepEqual([r.status, (await r.json() as { error: string }).error], [400, 'invalid_grant']);
});
test('/mcp and /oauth/token answer at both, and never redirect', async () => {
  const { s, whole } = app(), t = await whole(), form = { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&client_id=x&refresh_token=y' };
  assert.equal((await rpc(s, t.access_token, call('ping'), {}, `${OWN}/mcp/`)).status, 200, 'with a stroke after it, it’s the same');
  for (const SEND_ON of ['', '1']) for (const at of [OWN, NEW]) {
    s.env.SEND_ON = SEND_ON; const said = async (p: string, init?: RequestInit) => { const r = await s.go(new Request(at + p, init)); assert.ok(!(r.status >= 300 && r.status < 400) && !r.headers.has('location'), `${at}${p}: ${r.status}`); return r.status; };
    assert.equal(await said('/mcp', { method: 'POST', body: '{}' }), 401); assert.equal(await said('/mcp/', { method: 'POST', body: '{}' }), 401); assert.ok([400, 401].includes(await said('/oauth/token', form)));
    for (const p of ['/oauth/token/', '/oauth/register/', '/oauth/nothing']) for (const how of [form, undefined]) assert.equal(await said(p, how), 404, p); assert.equal(await said('/v2/spaces', { headers: s.as('good') }), 200); assert.equal(await said('/v2/spaces/'), 404);
    for (const p of ['/.well-known/oauth-authorization-server', '/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp', '/.well-known/oauth-protected-resource/v2']) assert.equal(await said(p), 200, p); for (const p of ['/.well-known/oauth-authorization-server/', '/.well-known/oauth-protected-resource/mcp/']) await said(p);
  }
});

test('one that gives six addresses at once, as Gemini does, gets in at the one it asked with, and isn’t taken for Gemini by its name', async () => {
  // (Google's address there is anybody's who has a project of Google's, by what's after the last stroke, so it can never be one that's known)
  const f = app(), six = ['', '-sandbox', '-staging'].flatMap((x) => ['r', 'a'].map((k) => `https://oauth-redirect${x}.googleusercontent.com/${k}/user_bound_1`)), client = await f.register({ client_name: 'Gemini', redirect_uris: six, token_endpoint_auth_method: undefined });
  assert.ok(client); const q = f.request(client, { redirect_uri: six[0]! }), asked = await (await f.s.go(new Request(`${OWN}/v2/apps/ask?request=${encodeURIComponent(q)}`, { headers: f.s.as('good') }))).json() as { name: string; to: string; known: boolean };
  assert.deepEqual([asked.name, asked.to, asked.known], ['Gemini', 'oauth-redirect.googleusercontent.com', false]); const url = new URL((await (await f.allow(q, ['day:read'])).json() as { url: string }).url); assert.equal(url.origin + url.pathname, six[0]); assert.ok(url.searchParams.get('code'));
});

/* ---- what they're used for ---- */
const uses = (s: Stage) => s.asked.filter((a) => a.name === 'access.used').map((a) => a.call);
test('what’s used is counted by route and holds no words', async () => {
  const { s, whole } = app(), t = await whole(), api = await whole({ resource: `${OWN}/v2` }), h = { headers: { authorization: `Bearer ${api.access_token}` } }; s.people['if2_tok12345'] = testActor({ account: 'acc_tom', via: 'token', access: 'tok_1', scopes: ['notes:read'], fresh: false }); await s.settle(); s.asked.length = 0;
  await rpc(s, t.access_token, call('tools/call', { name: 'search', arguments: { q: 'Private words' } })); await s.go('/v2/day?from=2026-12-21', h); await s.go('/v2/room', { headers: { authorization: 'Bearer if2_tok12345' } }); await s.settle();
  assert.deepEqual(uses(s).map((c) => [c.actor!.account, c.actor!.via, c.body]), [['acc_maya', 'system', { access: 'app_1', route: 'search', about: { ids: [], n: 0 } }], ['acc_maya', 'system', { access: 'app_2', route: 'day.get', about: { ids: [], from: '2026-12-21', to: '2026-12-21', n: 0 } }], ['acc_tom', 'system', { access: 'tok_1', route: 'files.room' }]]); assert.doesNotMatch(JSON.stringify(uses(s)), /Private/); // (which day it was of is kept, and nothing that was typed)
  // (bytes too, once they're on their way)
  const file = { headers: { authorization: 'Bearer if2_tok12345' } }; s.asked.length = 0; s.answers['file.get'] = () => ({ ok: false, error: { code: 'not_found', message: 'No.' } }); await s.go('/v2/files/itm_1', file); await s.settle(); assert.deepEqual(uses(s), []);
  s.answers['file.get'] = () => new Response('hello'); assert.equal(await (await s.go('/v2/files/itm_1', file)).text(), 'hello'); await s.settle(); assert.deepEqual(uses(s).map((c) => c.body), [{ access: 'tok_1', route: 'file.get' }]);
});
test('only what was answered is counted, only for an app or a token: before an app’s given it, and a token waits for nothing', async () => {
  const { s, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), as = { headers: { authorization: `Bearer ${t.access_token}` } }; await s.settle(); s.asked.length = 0;
  await s.go('/v2/money', as); await s.go('/v2/day?from=soon', as); await s.go('/v2/day?from=2026-12-21', { headers: s.as('good') }); await s.go('/v2/weather'); await s.settle(); assert.deepEqual(uses(s), []);
  let done!: () => void; const held = new Promise<void>((y) => { done = y; }); s.answers['access.used'] = async () => { await held; throw new Error('down'); }; const old = console.error; console.error = () => {}; s.people['if2_tok12345'] = testActor({ via: 'token', access: 'tok_1', scopes: ['day:read'], fresh: false });
  assert.equal((await s.go('/v2/day?from=2026-12-21', { headers: { authorization: 'Bearer if2_tok12345' } })).status, 200, 'answered while it’s still being counted'); let came = false; const app1 = s.go('/v2/day?from=2026-12-21', as).then((r) => { came = true; return r; }); await new Promise((y) => { setTimeout(y, 30); }); assert.equal(came, false, 'an app’s isn’t'); done(); assert.equal(await codeOf(await app1), 'busy', 'nor is it given what couldn’t be'); await s.settle(); console.error = old;
});
/** Identity's list of everyone, and of what each let in: by when, for the ones in `made`, and two days ago for the rest. */
function listed(s: Stage, whose: Record<string, () => string[]>, made: Record<string, string> = {}) {
  const row = (id: string, kind = 'app') => ({ id, kind, name: 'Assistant', created: made[id] ?? new Date(Date.now() - 2 * 864e5).toISOString(), here: false });
  s.answers['people.all'] = () => ({ people: Object.entries(whose).map(([account, apps]) => ({ account, name: 'Maya', role: 'member', email: null, state: 'here', made: '2026-01-01T00:00:00Z', used: null, devices: 1, apps: apps().length, back: { passkeys: 1, recovery: false, trusted: 0, email: false } })), invites: [], log: [] });
  s.answers['access.list'] = (c: Call) => ({ access: [row('ses_1', 'device'), row('tok_1', 'token'), ...whose[c.actor!.account]!().map((id) => row(id))], recent: [], held: [] });
}
const heard = async (f: () => Promise<unknown>) => { const said: string[] = [], was = console.error; console.error = (x: string) => { said.push(x); }; try { await f(); } finally { console.error = was; } return said; };
test('an app nobody’s used for ninety days leaves the list, and one that can’t yet is found again', async () => {
  const { s, allowed, whole } = app(), store = s.env.OAUTH_KV!, tidy = () => ranOut(world(s.env, { waitUntil() {} }, OWN, s.oauth)), names = async () => (await store.list({ prefix: 'grant:' })).keys.map((k) => k.name), ended = () => s.asked.filter((a) => a.name === 'access.end').map((a) => (a.call.params as unknown as { id: string }).id);
  listed(s, { acc_maya: () => [...allowed.keys()], acc_tom: () => [] }); await whole(); await whole(); await s.settle(); s.asked.length = 0;
  assert.equal(await tidy(), 0); assert.deepEqual(s.asked.map((a) => [a.name, a.call.actor!.account, a.call.actor!.role]), [['people.all', 'acc_inflite', 'owner'], ['access.list', 'acc_maya', 'member']], 'nothing’s ended while the library has them, and nobody’s asked about who has none');
  const [one] = await names(); await store.delete(one!); const end = s.answers['access.end']!; s.answers['access.end'] = () => ({ ok: false, error: { code: 'busy', message: 'No.' } }); const said = await heard(async () => assert.equal(await tidy(), 0)); assert.match(said.join(), /still listed/); assert.equal(allowed.size, 2);
  s.answers['access.end'] = end; s.asked.length = 0; assert.equal(await tidy(), 1); assert.deepEqual([...allowed.keys()], ['app_2']); assert.deepEqual(ended(), ['app_1'], 'neither a device nor a token'); const e = s.asked.at(-1)!.call; assert.deepEqual([e.actor!.account, e.actor!.via], ['acc_maya', 'system']); assert.equal(await tidy(), 0);
});
test('one let in today is left, as the library may not list it yet', async () => {
  const { s } = app(); listed(s, { acc_maya: () => ['app_new', 'app_old'] }, { app_new: new Date(Date.now() - 36e5).toISOString() }); await ranOut(world(s.env, { waitUntil() {} }, OWN, s.oauth)); assert.deepEqual(s.asked.filter((a) => a.name === 'access.end').map((a) => a.call.params), [{ id: 'app_old' }]);
});
test('a library that can’t say what it has ends nothing, and one person’s trouble isn’t another’s', async () => {
  const { s } = app(), w = world(s.env, { waitUntil() {} }, OWN, s.oauth), store = s.env.OAUTH_KV!, list = store.list.bind(store), whose = () => s.asked.filter((a) => a.name === 'access.end').map((a) => a.call.actor!.account); listed(s, { acc_ada: () => ['app_a'], acc_maya: () => ['app_m'] });
  store.list = async () => { throw new Error('down'); }; assert.equal((await heard(() => ranOut(w))).length, 2); assert.deepEqual(whose(), []);
  store.list = (async (o: { prefix?: string }) => { if (o.prefix?.includes('acc_ada')) throw new Error('down'); return list(o); }) as typeof store.list; assert.equal((await heard(() => ranOut(w))).length, 1); assert.deepEqual(whose(), ['acc_maya']);
});
test('every night’s tidying does that too, and one that couldn’t is said and stops nothing', async () => {
  const job = (await import('../src/index.ts')).default, { s, allowed, whole } = app(), night = () => heard(async () => { const waits: Promise<unknown>[] = []; await job.scheduled!({ cron: '23 3 * * *', scheduledTime: 0, noRetry() {} } as ScheduledController, s.env, { waitUntil(p: Promise<unknown>) { waits.push(p); }, passThroughOnException() {}, props: {} } as unknown as ExecutionContext); await Promise.allSettled(waits); });
  listed(s, { acc_maya: () => [...allowed.keys()] }); s.answers['identity.gone'] = () => ({ accounts: [] }); await whole(); await s.settle(); assert.deepEqual(await night(), []); assert.equal(allowed.size, 1); const store = s.env.OAUTH_KV!; await store.delete((await store.list({ prefix: 'grant:' })).keys[0]!.name); assert.deepEqual(await night(), []); assert.equal(allowed.size, 0);
  s.asked.length = 0; store.list = async () => { throw new Error('down'); }; const said = await night(); assert.equal(said.length, 1); assert.match(said[0]!, /weren’t tidied/); assert.ok(s.names().includes('identity.gone'));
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
  const got = (await say(call('tools/call', { name: 'read_day', arguments: { from: '2026-12-21' } }))).body!.result as { structuredContent: { days: unknown[] }; content: { text: string }[]; isError?: boolean }; assert.equal(got.isError, undefined); assert.deepEqual(JSON.parse(got.content.at(-1)!.text), got.structuredContent); // (what others may have written comes after a line that says so: lean.test.ts) assert.ok(Array.isArray(got.structuredContent.days));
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
  const { tools } = await import('../src/mcp.ts'); assert.deepEqual([...tools].filter(([, t]) => t.spec.method !== 'GET').map(([n]) => n), ['propose_plan', 'plan_times', 'suggest_like']);
  // (the ones for one change have no route of their own. Whatever they're asked, all that's asked of core is to put it forward, and for a yes only where it may give one)
  const { assist } = await import('../src/assist.ts'), args: Record<string, object> = { add_event: { title: 'X', day: '2027-01-05' }, add_task: { title: 'X' }, add_note: { title: 'X', text: 'x' }, change_item: { id: 'itm_abc1', version: 1, title: 'X' }, remove_item: { id: 'itm_abc1', version: 1 }, draft_message: { to: ['tom@post.example'], text: 'x', via: 'mail' }, ask_people: { title: 'X', times: [{ start: '2099-01-05T12:00:00Z' }, { start: '2099-01-06T12:00:00Z' }] }, settle_vote: { change: 'pln_abc1', option: '1' }, keep_plan: { plan: 'pln_abc1' }, check_change: { change: 'pln_abc1' }, undo_change: { change: 'pln_abc1' }, list_changes: {}, withdraw_change: { change: 'pln_abc1' }, add_route: { start: 'Holt', km: 20 }, set_sessions: { sessions: [{ day: '2027-01-05', workout: 'end90' }] }, how_it_went: { session: 'itm_x', completion: 'completed' }, change_training: { ftp: 250 }, change_goal: { kind: 'ftp', value: 280 }, change_race: { name: 'X', kind: 'race', day: '2099-01-05', matters: 'fun' } }; assert.deepEqual(Object.keys(args).sort(), Object.keys(assist).sort());
  const { s, say } = talker(); for (const [name, a] of Object.entries(args)) await say(call('tools/call', { name, arguments: a })); const asked = s.asked.filter((a) => a.service === 'core'); assert.deepEqual([...new Set(asked.map((a) => a.name))].sort(), ['items.get', 'plans.make', 'plans.no', 'plans.one', 'plans.waiting']); assert.ok(asked.filter((a) => a.name === 'plans.make').length === 8 && asked.filter((a) => a.name === 'plans.make').every((a) => a.call.actor!.via === 'token'));
});
test('an app reads what someone likes and suggests a line, and is refused at the front door whatever would add one or say yes', async () => {
  const { s, allowed, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), grant = [...allowed.values()][0]!.grant, as = { authorization: `Bearer ${t.access_token}` }; s.people[grant] = { ...s.people[grant]!, scopes: ALL, acts: 'own', role: 'owner' }; s.people['if2_tok12345'] = testActor({ via: 'token', scopes: ALL, fresh: false }); await s.settle(); s.asked.length = 0;
  for (const n of ['likes.add', 'likes.answer', 'likes.change', 'likes.remove', 'likes.set', 'likes.waiting'] as const) { for (const headers of [as, { authorization: 'Bearer if2_tok12345' }]) assert.equal(await codeOf(await s.go(requestFor(n, { headers }))), 'not_allowed', n); assert.ok(!s.names().includes(n), n); assert.equal((await s.go(requestFor(n, { headers: s.as('good') }))).status, 200, `${n} is a person’s`); }
  for (const n of ['likes.get', 'likes.suggest'] as const) assert.equal((await s.go(requestFor(n, { headers: as }))).status, 200, n);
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

/* ---- what one of them sees ---- */
/** Maya's account with one app in it, and a core that keeps to what it's told of who's asking, as the real one does. */
function seeing(reach: Partial<Reach> = {}, more: object = {}) {
  const s = stage({ actor: { account: 'acc_maya', name: 'Maya' } }), all = [{ id: 'itm_ride', title: 'Long ride', space: 'me' }, { id: 'itm_lunch', title: 'Sunday lunch', space: 'spc_home' }, { id: 'itm_social', title: 'Club social', space: 'spc_club' }];
  s.people.tom = testActor({ account: 'acc_tom', name: 'Tom' }); const mine = { id: 'app_1', kind: 'app', name: 'Claude', created: '2026-12-20T10:00:00Z', here: false, known: true, asked: ['day:read', 'items:read'], reach: { scopes: ['day:read', 'items:read'], spaces: ['spc_home'], acts: 'own', until: null, ...reach }, ...more };
  s.answers['access.list'] = (c: Call) => ({ access: [{ id: 'dev_1', kind: 'device', name: 'A phone', created: '2026-12-20T10:00:00Z', here: true }, ...(c.actor!.account === 'acc_maya' ? [mine] : [])], recent: [] });
  s.answers['day.get'] = (c: Call) => { const only = c.actor!.spaces; return { days: [{ date: '2026-12-27', zone: 'Europe/London', weather: null, moments: all.filter((m) => m.space === 'me' || !only || only.includes(m.space)).map((m) => ({ ...m, type: 'event', at: '2026-12-27T13:30:00Z', slot: 'timed', source: m.space === 'me' ? 'Yours' : 'Shared', actions: [] })) }], now: '2026-12-26T14:05:00Z', missing: [] }; };
  const see = (id = 'app_1', who = 'good') => s.go(`/v2/access/${id}/sees?day=2026-12-27`, { headers: s.as(who) }); return { s, see, asked: () => s.asked.filter((x) => x.name === 'day.get').map((x) => x.call) };
}
test('what an assistant sees is asked for as that assistant, so nothing of a hidden space is in it', async () => {
  const { see, asked } = seeing(), r = await see(), text = await r.text(); assert.equal(r.status, 200, text); assert.match(text, /Long ride/); assert.match(text, /Sunday lunch/); assert.doesNotMatch(text, /social|club/i);
  const [c] = asked(), a = c!.actor!; assert.equal(asked().length, 1); assert.deepEqual([a.account, a.via, a.access, a.app, a.acts, a.known, a.fresh, a.spaces, a.scopes], ['acc_maya', 'app', 'app_1', 'Claude', 'own', true, false, ['spc_home'], ['day:read', 'items:read']]); assert.deepEqual(c!.query, { from: '2026-12-27' });
});
test('one with every space is asked for with none left out, and one with only theirs with none let in', async () => {
  const every = seeing({ spaces: 'all' }); assert.match(await (await every.see()).text(), /Club social/); assert.equal('spaces' in every.asked()[0]!.actor!, false);
  const own = seeing({ spaces: [] }), text = await (await own.see()).text(); assert.match(text, /Long ride/); assert.doesNotMatch(text, /lunch|social/); assert.deepEqual(own.asked()[0]!.actor!.spaces, []);
});
test('one that can’t see the day, or whose time is up, sees nothing in it, and core isn’t asked', async () => {
  for (const x of [{ scopes: ['people:read'] }, { scopes: ['items:read', 'rides:read'] }, { scopes: [] }, { until: '2026-01-01T00:00:00Z' }] as Partial<Reach>[]) { const { see, asked } = seeing(x), r = await see(); assert.equal(r.status, 200); assert.deepEqual((({ days, open }) => [open, ...days.map((d) => [d.date, d.moments])])(await r.json() as { open: boolean; days: { date: string; moments: unknown[] }[] }), [false, ['2026-12-27', []]], 'it’s said not to open it, as it may still read some of what’s in it'); assert.equal(asked().length, 0, JSON.stringify(x)); }
  const { see, asked } = seeing({ scopes: ['day:read', 'items:write', 'mail:send'] }); assert.equal((await (await see()).json() as { open: boolean }).open, true); assert.deepEqual(asked()[0]!.actor!.scopes, ['day:read'], 'nor is it ever asked for with what no app has');
});
test('only a person asks it, and only of an app of their own', async () => {
  const { s, see, asked } = seeing(); assert.equal(await codeOf(await see('app_1', 'tom')), 'not_found'); assert.equal(await codeOf(await see('app_2')), 'not_found'); assert.equal(await codeOf(await see('dev_1')), 'not_found', 'a device isn’t one'); assert.equal(await codeOf(await see('app_1', 'nobody')), 'signed_out');
  const { s: t, whole } = app(), token = (await whole({ resource: `${OWN}/v2` })).access_token; assert.equal(await codeOf(await t.go('/v2/access/app_1/sees?day=2026-12-27', { headers: { authorization: `Bearer ${token}` } })), 'not_allowed', 'nor does an app of itself');
  assert.equal(asked().length, 0); assert.ok(!s.names().includes('access.used'), 'and it’s no use of the app’s');
});
test('when core isn’t answering, that isn’t said to be a day with nothing in it', async () => { const { s, see } = seeing(); s.answers['day.get'] = () => ({ ok: false, error: { code: 'busy', message: 'Try again in a moment.' } }); assert.equal(await codeOf(await see()), 'busy'); });

/* ---- jobs, when a connection ends ---- */
const stops = (s: Stage) => s.asked.filter((a) => a.name === 'jobs.stop').map((a) => [a.call.actor!.account, (a.call.body as unknown as { access?: string }).access ?? 'all']), backs = (s: Stage) => s.asked.filter((a) => a.name === 'jobs.back').map((a) => a.call.body as unknown as { access: string; client: string; name: string });
test('each way a connection ends stops its jobs', async () => {
  const a = app(); await a.whole(); await a.s.settle(); assert.deepEqual(stops(a.s), []); await a.s.go('/v2/access/app_1', { method: 'DELETE', headers: { ...a.s.as('good'), origin: OWN } }); await a.s.settle(); assert.deepEqual(stops(a.s), [['acc_maya', 'app_1']]);
  const b = app(); await b.whole(); b.s.answers['connections.list'] = () => ({ connections: [] }); b.s.answers['hooks.list'] = () => ({ hooks: [] }); await b.s.go('/v2/access/not-me', json({}, b.s.as('good'))); await b.s.settle(); assert.deepEqual(stops(b.s), [['acc_maya', 'all']]);
  const c = app(), t = await c.whole(); await c.token({ token: t.refresh_token, client_id: t.client }); await c.s.settle(); assert.deepEqual(stops(c.s), [['acc_maya', 'app_1']], 'signing itself out');
  const d = app(); listed(d.s, { acc_maya: () => ['app_old'] }); await ranOut(world(d.s.env, { waitUntil() {} }, OWN, d.s.oauth)); assert.deepEqual(stops(d.s), [['acc_maya', 'app_old']], 'running out');
  // (and with no store of the library's to look in, or one that's down)
  const e = app(); e.s.env.OAUTH_KV!.list = async () => { throw new Error('down'); }; await heard(() => e.s.go('/v2/access/app_9', { method: 'DELETE', headers: { ...e.s.as('good'), origin: OWN } })); assert.deepEqual(stops(e.s), [['acc_maya', 'app_9']]);
  const f = app({ role: 'owner' }); f.s.answers['people.end'] = () => ({ ok: true }); await f.s.go('/v2/owner/people/acc_tom/end', json({}, f.s.as('good'))); await f.s.settle(); if (f.s.names().includes('people.end')) assert.deepEqual(stops(f.s), [['acc_tom', 'all']]); else assert.fail('nobody was signed out');
});
test('the same app connected again: the jobs of its last time stop first, and are then offered to it', async () => {
  const { s, whole, allow, request } = app(), t = await whole(); await s.settle(); assert.deepEqual(backs(s).map((b) => [b.access, b.client, b.name]), [['app_1', t.client, 'Assistant']]); s.asked.length = 0; await allow(request(t.client), ['day:read']); await s.settle();
  assert.deepEqual(stops(s), [['acc_maya', 'app_1']]); assert.deepEqual(backs(s).map((b) => [b.access, b.client]), [['app_2', t.client]]); const order = s.names().filter((n) => n === 'jobs.stop' || n === 'jobs.back'); assert.deepEqual(order, ['jobs.stop', 'jobs.back']); assert.ok(!s.names().includes('jobs.given'), 'nothing starts');
});
test('the timer stops the jobs of a connection that’s gone, paused or whose time is up, and asks nobody when there are none', async () => {
  const { s } = app(), w = world(s.env, { waitUntil() {} }, OWN, s.oauth), way = (id: string, o: object = {}) => ({ id, kind: 'app', name: 'Assistant', created: '2026-12-01T00:00:00Z', here: false, reach: { scopes: ['plans:write'], spaces: [], acts: 'ask', until: null }, ...o }); s.answers['jobs.due'] = () => ({ jobs: [] }); await jobsDue(w); assert.deepEqual(s.names(), ['jobs.due']);
  s.answers['jobs.due'] = () => ({ jobs: [['acc_maya', 'app_on'], ['acc_maya', 'app_gone'], ['acc_maya', 'app_over'], ['acc_maya', 'app_paused'], ['acc_maya', 'app_barred'], ['acc_tom', 'app_down'], ['acc_ada', 'app_none']].map(([account, access]) => ({ account, access })) });
  s.answers['access.list'] = (c: Call) => { if (c.actor!.account === 'acc_tom') throw new Error('down'); return { recent: [], access: c.actor!.account === 'acc_ada' ? [] : [way('app_on'), way('app_over', { reach: { scopes: [], spaces: [], acts: 'ask', until: '2026-01-01T00:00:00Z' } }), way('app_paused', { paused: { at: '2026-12-01T00:00:00Z', why: 'you' } }), way('app_barred', { barred: 'off' })] }; };
  s.asked.length = 0; const said = await heard(() => jobsDue(w)); assert.deepEqual(stops(s).map((x) => x[1]).sort(), ['app_gone', 'app_none', 'app_over', 'app_paused']); assert.equal(s.asked.filter((a) => a.name === 'access.list').length, 3, 'each person once'); assert.ok(said.length >= 1); assert.doesNotMatch(said.join(), /acc_|app_/);
  s.asked.length = 0; await jobsDue(w, 0); assert.deepEqual(s.names(), ['jobs.due'], 'out of time, it leaves the rest for the next hour');
});
test('paused, by its person or by InFlite, its jobs stop with it; let go on, they’re offered to it again and none starts', async () => {
  const { s, whole } = app(), t = await whole(); await s.settle(); const way = (o: object = {}) => ({ id: 'app_1', kind: 'app', name: 'Claude', known: true, created: '2026-12-01T00:00:00Z', here: false, reach: { scopes: ['plans:write'], spaces: [], acts: 'ask', until: null }, ...o }), paused = { paused: { at: '2026-12-01T00:00:00Z', why: 'you' } }, hold = (on: boolean) => s.go('/v2/access/app_1/hold', json({ on }, s.as('good')));
  s.answers['access.hold'] = () => ({ ok: true }); s.answers['access.list'] = () => ({ recent: [], access: [way(paused)] }); s.asked.length = 0; assert.equal((await hold(true)).status, 200); assert.deepEqual(stops(s), [['acc_maya', 'app_1']]); assert.equal(backs(s).length, 0);
  s.asked.length = 0; s.answers['access.list'] = () => ({ recent: [], access: [way()] }); assert.equal((await hold(false)).status, 200); await s.settle(); assert.deepEqual(backs(s), [{ access: 'app_1', client: t.client, name: 'Claude', known: true }]); assert.equal(stops(s).length, 0); assert.ok(!s.names().includes('jobs.given'));
  // (refused, nothing's touched; and let go on by them while whoever runs InFlite still shuts it out, nothing's offered yet)
  s.asked.length = 0; s.answers['access.list'] = () => ({ recent: [], access: [way({ barred: 'off' })] }); await hold(false); await s.settle(); assert.equal(backs(s).length, 0); s.answers['access.hold'] = () => { throw new Refused('not_found'); }; await hold(true); assert.equal(stops(s).length, 0);
  // (and the one read that was too many. One that's only shut out, by whoever runs InFlite, keeps its jobs)
  for (const [o, n] of [[paused, 1], [{ barred: 'off' }, 0]] as const) { const x = talker({ via: 'app', access: 'app_1' }); x.s.answers['access.used'] = () => ({ held: true }); x.s.answers['access.list'] = () => ({ recent: [], access: [way(o)] }); await x.say(call('tools/call', { name: 'read_day', arguments: { from: '2026-12-21' } })); await x.s.settle(); assert.ok(x.s.names().includes('access.used')); assert.equal(stops(x.s).length, n, JSON.stringify(o)); }
});
test('a job’s given only to an assistant that’s theirs, connected, and can put something forward', async () => {
  const { s } = app(), reach = { scopes: ['plans:write'], spaces: [], acts: 'ask', until: null }, give = (access: string) => s.go('/v2/jobs/job_1/give', json({ access }, s.as('good'))); s.answers['access.list'] = () => ({ recent: [], access: [{ id: 'app_1', kind: 'app', name: 'Claude', known: true, created: '2026-12-01T00:00:00Z', here: false, reach }, { id: 'app_2', kind: 'app', name: 'Reader', created: '2026-12-01T00:00:00Z', here: false, reach: { ...reach, scopes: ['day:read'] } }, { id: 'ses_1', kind: 'device', name: 'Phone', created: '2026-12-01T00:00:00Z', here: true }] });
  for (const id of ['app_2', 'app_9', 'ses_1']) assert.equal(await codeOf(await give(id)), 'cannot', id); assert.ok(!s.names().includes('jobs.given')); assert.equal((await give('app_1')).status, 200); assert.deepEqual(s.asked.find((a) => a.name === 'jobs.given')!.call.body, { id: 'job_1', access: 'app_1', name: 'Claude', known: true, client: null });
  s.people['if2_tok12345'] = testActor({ via: 'app', acts: 'own', scopes: ['plans:write'], fresh: false }); assert.equal(await codeOf(await s.go('/v2/jobs/job_1/give', { ...json({ access: 'app_1' }), headers: { 'content-type': 'application/json', authorization: 'Bearer if2_tok12345' } })), 'not_allowed');
});
test('a yes to one whose assistant has been ended since leaves it stopped', async () => {
  const { s } = app(), job = { id: 'job_1', name: 'x', say: 'x', days: [1], at: '18:00', zone: 'Europe/London', made: '2026-12-01T00:00:00Z', state: 'on', app: { id: 'app_1', name: 'Claude', known: true }, back: false, runs: [] }; s.answers['jobs.answer'] = () => ({ job }); s.answers['access.list'] = () => ({ access: [], recent: [] });
  const r = await (await s.go('/v2/jobs/job_1/answer', json({ yes: true }, s.as('good')))).json() as { job: { state: string } }; assert.equal(r.job.state, 'stopped'); assert.deepEqual(stops(s), [['acc_maya', 'app_1']]);
});
/* ---- asking for more ---- */
const MORE = 'ask_for_more', asksFor = (what?: unknown) => call('tools/call', { name: MORE, arguments: what === undefined ? {} : { what } }), saidBy = (b: { result?: Record<string, unknown> } | null) => (b!.result!.content as { text: string }[]).map((x) => x.text).join('\n');
test('an assistant can ask to see more, and gets a link to give its person, and nothing else', async () => {
  const { s, say } = talker({ via: 'app', access: 'app_1' }), open = `${OWN}/ask/more/app_1`; s.answers['access.want'] = () => ({ open }); const list = (await say(call('tools/list'))).body!.result!.tools as { name: string; inputSchema: { properties: { what: { enum: string[] } } } }[], tool = list.find((x) => x.name === MORE)!;
  assert.deepEqual(tool.inputSchema.properties.what.enum, Area.options); const r = (await say(asksFor('shared'))).body!; assert.equal(saidBy(r), `${open}\n\nGive this link to the person. They decide in InFlite.`); assert.ok(!r.result!.isError); assert.doesNotMatch(JSON.stringify(r), /spc_|Home/, 'it’s told of no space');
  // (which app it is comes from its key, and never from what it says)
  const asked = s.asked.filter((x) => x.name === 'access.want'); assert.deepEqual(asked.map((x) => [x.service, x.call.actor!.via, x.call.actor!.access, x.call.body]), [['identity', 'system', 'app_1', { what: 'shared' }]]); await s.settle(); assert.ok(s.asked.some((x) => x.name === 'access.used' && (x.call.body as unknown as { route: string }).route === 'access.want'));
  assert.ok(!s.names().some((n) => n === 'spaces.list'), 'nor is anyone asked');
});
test('what can’t be asked for is said, with no link', async () => {
  const { s, say } = talker({ via: 'app', access: 'app_1' }); s.answers['access.want'] = () => { throw new Refused('cannot', 'It never asked for that.'); }; const no = (await say(asksFor('money'))).body!; assert.equal(no.result!.isError, true); assert.equal(saidBy(no), 'It never asked for that.');
  s.asked.length = 0; for (const x of [undefined, 'everything', 7, ['mail']]) assert.equal((await say(asksFor(x))).body!.result!.isError, true); assert.ok(!s.asked.some((x) => x.name === 'access.want'), 'nor is it passed on');
});
test('only an app asks: not a token, one that’s been stopped, or for someone who’s going', async () => {
  const t = talker(); assert.ok(!((await t.say(call('tools/list'))).body!.result!.tools as { name: string }[]).some((x) => x.name === MORE)); assert.equal((await t.say(asksFor('mail'))).body!.error!.code, -32602);
  for (const o of [{ held: true }, { leaving: true }] as Partial<Actor>[]) { const { s, say } = talker({ via: 'app', access: 'app_1', ...o }), r = await say(asksFor('mail')); assert.ok(r.status !== 200 || r.body!.result!.isError, JSON.stringify(o)); assert.ok(!s.asked.some((x) => x.name === 'access.want')); }
});
test('no app answers its own question by the API', async () => {
  const { s, whole } = app(), t = await whole({ resource: `${OWN}/v2` }), h = { authorization: `Bearer ${t.access_token}`, 'content-type': 'application/json' }; await s.settle(); s.asked.length = 0;
  assert.equal((await s.go('/v2/access/app_1/wanted', { headers: h })).status, 403); assert.equal((await s.go('/v2/access/app_1/more', { method: 'POST', headers: h, body: JSON.stringify({ yes: true, what: 'mail', hour: true }) })).status, 403); assert.ok(!s.asked.some((x) => ['access.wanted', 'access.more'].includes(x.name)));
});
