import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { OWN, stage } from './fake.ts';
const S = 's'.repeat(43), B = 'b'.repeat(43), gen1: Actor['gen1'] = { id: 'g1', cookie: S, bearer: B }, signed = () => stage({ actor: { gen1 } });
const post = { method: 'POST', body: '{}', headers: { origin: OWN, 'content-type': 'application/json' } };
test('data goes as the person, by the session identity keeps, and no cookie crosses either way', async () => {
  const s = signed(), r = await s.go('/api/fitness/me?x=1', { headers: { cookie: `__Host-inflite=good; __Secure-account=theirs`, authorization: 'Bearer guess', 'x-hub-key': 'forged', 'cf-connecting-ip': '192.0.2.7' } });
  assert.deepEqual(await r.json(), { from: 'gen1' }); assert.equal(r.headers.getSetCookie().length, 0); for (const h of ['access-control-allow-origin', 'clear-site-data']) assert.equal(r.headers.get(h), null, h); assert.match(r.headers.get('content-security-policy')!, /default-src 'none'/);
  const q = s.gen1[0]!, u = new URL(q.url); assert.equal(u.hostname + u.pathname + u.search, 'fitness.inflite.ai/api/fitness/me?x=1'); assert.doesNotMatch(q.headers.get('cookie') ?? '', /__Host-inflite|theirs/); assert.match(JSON.stringify([...q.headers]), new RegExp(S)); assert.equal(q.headers.get('x-hub-key'), 'hub-key'); assert.equal(q.headers.get('x-hub-ip'), '192.0.2.7'); assert.doesNotMatch(JSON.stringify([...q.headers]), /guess|forged/);
});
test('only what’s listed goes through', async () => {
  const s = signed(), h = s.as('good');
  for (const p of ['/api/fitness/logout', '/api/fitness/handback', '/api/pigeon/sessions', '/api/pigeon/passkeys', '/api/pigeon/push', '/api/markets/tick', '/api/account/me', '/api/admin/x', '/api/fitness', '/api/fitness/', '/api/fitness/me/', '/api/fitness//me', '/api/fitness/acts/%2e%2e', '/api/fitness/acts/..%2fsessions', '/api/fitness/acts/a%2Fb', '/api/fitness/me%00', '/api/fitness/%E0%A4%A', '/gen1/api/fitness/logout', '/gen1/', '/gen1/index.html']) assert.equal((await s.go(p, { headers: h })).status, 404, p);
  assert.equal((await s.go('/api/fitness/garmin', { method: 'PATCH', headers: { ...h, origin: OWN } })).status, 404, 'the method counts too'); assert.equal(s.gen1.length, 0);
  assert.equal((await s.go('/api/fitness/acts/a-1/review', { headers: h })).status, 200); assert.equal((await s.go('/gen1/api/markets/quotes?s=a', { headers: h })).status, 200); assert.deepEqual(s.gen1.map((q) => new URL(q.url).pathname), ['/api/fitness/acts/a-1/review', '/api/markets/quotes']);
});
test('signed out, by a key, or without Gen 1 behind them: refused in Gen 1’s own shape', async () => {
  const s = signed(); for (const h of [{}, { authorization: 'Bearer if2_key12345' }] as Record<string, string>[]) { s.people['if2_key12345'] = testActor({ via: 'token', gen1 }); const r = await s.go('/api/fitness/me', { headers: h }); assert.equal(r.status, 401); assert.equal(typeof (await r.json() as { error: unknown }).error, 'string'); }
  assert.equal(s.gen1.length, 0); assert.equal((await s.go('/api/weather/me')).status, 200, 'the weather is for anyone'); assert.equal((await s.go('/api/weather/me', { ...post, method: 'PUT' })).status, 401);
  const none = stage(); assert.equal((await none.go('/api/fitness/me', { headers: none.as('good') })).status, 401); const half = stage({ actor: { gen1: { id: 'g1', cookie: S } } }); assert.equal((await half.go('/api/pigeon/messages', { headers: half.as('good') })).status, 401, 'Chat has a key of its own');
});
test('Chat is asked with its own key', async () => { const s = signed(); assert.equal((await s.go('/api/pigeon/messages', { headers: { ...s.as('good'), authorization: 'Bearer hub' } })).status, 200); assert.equal(s.gen1[0]!.headers.get('authorization'), `Bearer ${B}`); });
test('another site can’t use it, nor a sibling', async () => {
  const s = signed(), h = s.as('good'); for (const o of ['https://evil.example', 'https://chat.inflite.ai']) assert.equal((await s.go('/api/pigeon/messages', { ...post, headers: { ...post.headers, ...h, origin: o } })).status, 403);
  assert.equal((await s.go('/api/fitness/me', { headers: { ...h, 'sec-fetch-site': 'same-site' } })).status, 403); assert.equal((await s.go('/fitness/ride.js', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403); assert.equal(s.gen1.length, 0);
  assert.equal((await s.go('/api/pigeon/messages', { ...post, headers: { ...post.headers, ...h } })).status, 200); assert.equal(await s.gen1[0]!.text(), '{}'); assert.equal((await s.go('/api/pigeon/messages', { ...post, headers: { ...post.headers, ...h, 'content-length': String(20 << 20) } })).status, 413);
});
test('files: the listed kinds, from the right place, never an offline worker or a page', async () => {
  const s = signed(); for (const p of ['/fitness/ride.js', '/chats/vendor/x.js', '/markets/version']) await s.go(p); assert.deepEqual(s.gen1.map((q) => q.url), ['https://fitness.inflite.ai/ride.js', 'https://chat.inflite.ai/_hub/vendor/x.js', 'https://finance.inflite.ai/version']); assert.ok(s.gen1.every((q) => !q.headers.has('cookie')));
  const r = await s.go('/fitness/ride.js'); assert.equal(r.headers.getSetCookie().length, 0); assert.equal(r.headers.get('etag'), '"e"'); assert.match(r.headers.get('content-security-policy')!, /script-src 'self'/); s.gen1.length = 0;
  // (Chat's client is this site's own copy, and may compile; what isn't in it is Gen 1's)
  const core = await s.go('/chats/roof/core.js'); assert.equal(await core.text(), '5'); assert.match(core.headers.get('content-security-policy')!, /'wasm-unsafe-eval'/); assert.equal(core.headers.get('cache-control'), 'no-cache'); assert.equal(s.gen1.length, 0);
  for (const p of ['/gen1/fitness/sw.js', '/gen1/fitness/index.html', '/gen1/fitness/../x.js', '/gen1/fitness/secret/x.js', '/gen1/fitness/handover.js', '/gen1/account/x.js', '/gen1/fitness/.env']) assert.equal((await s.go(p)).status, 404, p); assert.equal(s.gen1.length, 0);
});
test('a redirect, a page or nothing from Gen 1 isn’t passed off as an answer', async () => {
  const s = signed(), from = (r: Response) => { (s.env as { GEN1: unknown }).GEN1 = { fetch: async () => r }; return s.go('/api/fitness/me', { headers: s.as('good') }); };
  assert.equal((await from(new Response(null, { status: 302, headers: { location: 'https://account.inflite.ai/' } }))).status, 502); assert.equal((await from(new Response('<h1>', { headers: { 'content-type': 'text/html' } }))).status, 502); const r = await from(Response.json({ error: 'No.' }, { status: 409 })); assert.equal(r.status, 409); assert.deepEqual(await r.json(), { error: 'No.' });
});
test('once the older InFlite is stopped, nothing’s fetched from it: not there, as any file that isn’t', async () => {
  const s = signed(), first = (join: 'on' | 'shut') => () => ({ accounts: [], rest: [], first: { join, since: null, moved: null, found: 0, brought: 0, stuck: [] } }); s.answers['identity.older'] = first('shut') as never;
  for (const p of ['/fitness/ride.js', '/gen1/weather/radar.js', '/chats/vendor/x.js', '/markets/version']) assert.equal((await s.go(p)).status, 404, p); assert.equal(s.gen1.length, 0); assert.equal(s.names().filter((n) => n === 'identity.older').length, 1, 'asked once for all of them'); assert.equal((await s.go('/chats/roof/core.js')).status, 200, 'this site’s own is still here');
  // (in use, or while identity can't say, they're fetched as before)
  for (const answer of [first('on'), () => { throw new Error('down'); }]) { const t = signed(); t.answers['identity.older'] = answer as never; assert.equal((await t.go('/fitness/ride.js')).status, 200); assert.equal(t.gen1.length, 1); }
});
