import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, type RouteName } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts'; import { z } from 'zod';
import { mostOf } from '../src/guard.ts'; import { policyOf, workerPolicy } from '../src/headers.ts';
import { OWN, answerOf, codeOf, names, requestFor, specOf, stage } from './fake.ts';
const closed = (n: RouteName) => specOf(n).access === 'internal' || !specOf(n).path.startsWith('/v2/'), open = names.filter((n) => !closed(n));
const outside = (n: RouteName) => specOf(n).access === 'public' && specOf(n).raw === 'in', write = (n: RouteName) => specOf(n).method !== 'GET';
/** The streams: opened as a WebSocket, and from a page of ours. */
const SOCKETS: RouteName[] = ['live', 'astra.world', 'astra.pair'], socket = (n: RouteName) => SOCKETS.includes(n);
/** Asked of a service itself, or done here: either way, what the front door must never do for someone it refused. */
const nothing = (s: ReturnType<typeof stage>, n: RouteName) => assert.deepEqual(s.names(), [], `${n} reached a service`);

test('what’s for the services alone is never served, whoever asks', async () => {
  const inside = names.filter(closed); assert.ok(inside.length > 15 && inside.includes('actor.resolve') && inside.includes('identity.remove'));
  for (const n of inside) { const s = stage({ actor: { role: 'owner', via: 'session' } }), r = await s.go(requestFor(n, { headers: s.as('good') })); assert.equal(r.status, 404, n); nothing(s, n); }
});
test('signed out: every route but the public ones says so, and nothing is asked', async () => {
  for (const n of open.filter((x) => specOf(x).access !== 'public')) for (const headers of [{}, { cookie: '__Host-inflite=ended' }] as Record<string, string>[]) {
    const s = stage(), r = await s.go(requestFor(n, { headers: socket(n) ? { ...headers, upgrade: 'websocket', origin: OWN } : headers })); assert.equal(await codeOf(r), 'signed_out', n); assert.match(r.headers.get('www-authenticate') ?? '', /resource_metadata="https:\/\/2\.inflite\.ai\/\.well-known\/oauth-protected-resource\/v2"/); nothing(s, n);
  }
});
test('a page that’s one person’s does and reads nothing as another whose sign-in is there now: it can only ask who’s here, and sign out', async () => {
  const may: string[] = []; for (const n of open.filter((x) => !socket(x))) {
    const ask = async (who: string) => { const s = stage({ actor: { role: 'owner', fresh: true } }); return { s, code: await codeOf(await s.go(requestFor(n, { headers: { ...s.as('good'), 'x-account': who } }))) }; }, other = await ask('acc_somebodyelse'), own = await ask(testActor().account);
    if (specOf(n).access === 'public') { assert.equal(other.code, own.code, n); continue; } assert.notEqual(own.code, 'signed_out', `${n} for whoever’s it is`); if (other.code === 'signed_out') nothing(other.s, n); else may.push(n);
  } assert.deepEqual(may.sort(), ['me.get', 'signout']);
});
test('another site can’t write as someone, whatever it leaves out', async () => {
  for (const n of open.filter((x) => write(x) && !outside(x))) for (const [origin, site] of [['https://evil.example', 'cross-site'], ['https://inflite.ai', 'same-site'], ['null', 'cross-site'], [null, 'cross-site'], [null, ''], [OWN, 'cross-site']] as const) {
    const s = stage(), r = await s.go(requestFor(n, { origin, headers: { ...s.as('good'), ...(site ? { 'sec-fetch-site': site } : {}) } })); assert.equal(await codeOf(r), 'not_allowed', `${n} from ${origin} ${site}`); nothing(s, n);
  }
});
test('another site can’t read as someone either', async () => {
  for (const n of open.filter((x) => !write(x) && !socket(x))) for (const site of ['cross-site', 'same-site']) { const s = stage(), r = await s.go(requestFor(n, { headers: { ...s.as('good'), 'sec-fetch-site': site } })); assert.equal(await codeOf(r), 'not_allowed', n); nothing(s, n); }
  const s = stage(); s.answers['connections.back'] = () => new Response(null, { status: 303, headers: { location: '/settings/connections' } });
  const back = await s.go(requestFor('connections.back', { headers: { ...s.as('good'), 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate' } })); assert.equal(back.status, 303, 'coming back from signing in to a service is another site’s link'); assert.equal(back.headers.get('location'), '/settings/connections');
  s.answers['connections.back'] = () => new Response(null, { status: 302, headers: { location: 'https://evil.example/' } }); const old = console.error; console.error = () => {}; assert.equal(await codeOf(await s.go(requestFor('connections.back', { headers: s.as('good') }))), 'broken', 'never sent on somewhere else'); console.error = old;
});
test('a passkey older than ten minutes has to be used again', async () => {
  const some = open.filter((n) => specOf(n).access === 'fresh'); assert.ok(some.includes('me.delete') && some.includes('app.allow'));
  for (const n of some) { const s = stage({ actor: { fresh: false } }); assert.equal(await codeOf(await s.go(requestFor(n, { headers: s.as('good') }))), 'confirm', n); nothing(s, n); }
});
test('guests, and keys without the permission, are refused', async () => {
  for (const n of open.filter((x) => specOf(x).guests === false)) { const s = stage({ actor: { role: 'guest' } }); assert.equal(await codeOf(await s.go(requestFor(n, { headers: s.as('good') }))), 'not_allowed', n); nothing(s, n); }
  for (const n of open.filter((x) => specOf(x).access !== 'public' && !socket(x))) { const s = stage(); s.people['if2_key12345'] = testActor({ via: 'token', scopes: [], fresh: false }); assert.equal(await codeOf(await s.go(requestFor(n, { origin: null, headers: { authorization: 'Bearer if2_key12345' } }))), 'not_allowed', n); nothing(s, n); }
});
test('what’s for whoever runs InFlite is for nobody else', async () => {
  const theirs = open.filter((x) => specOf(x).access === 'owner'); assert.ok(theirs.length > 4);
  for (const n of theirs) { const s = stage(); assert.equal(await codeOf(await s.go(requestFor(n, { headers: s.as('good') }))), 'not_allowed', n); nothing(s, n); }
});
test('someone who’s leaving can keep it, take a copy or go, and nothing else', async () => {
  const may = new Set<RouteName>(['me.get', 'me.keep', 'me.delete', 'me.export', 'keys.get', 'email.cancel', 'signout']); for (const n of may) assert.ok(open.includes(n) && specOf(n).access !== 'public', n);
  for (const n of open.filter((x) => specOf(x).access !== 'public')) {
    const s = stage({ actor: { leaving: true, role: specOf(n).access === 'owner' ? 'owner' : 'member' } }), r = await s.go(requestFor(n, { headers: { ...s.as('good'), ...(socket(n) ? { upgrade: 'websocket', origin: OWN } : {}) } })); if (may.has(n)) { assert.ok(r.ok, `${n}: ${r.status}`); continue; }
    assert.equal(await codeOf(r), 'not_allowed', n); assert.equal((await r.json() as { error: { field?: string } }).error.field, 'leaving', n); nothing(s, n);
  }
  for (const n of ['signin.start', 'signin.finish', 'weather.get'] as const) { const s = stage({ actor: { leaving: true } }); assert.ok((await s.go(requestFor(n, { headers: s.as('good') }))).ok, `${n} is anyone’s, and they confirm it’s them with it`); }
  const s = stage({ actor: { leaving: true } }), older = await s.go('/api/fitness/me', { headers: s.as('good') }); assert.equal(older.status, 403); assert.equal((await older.json() as { field?: string }).field, 'leaving'); assert.equal(s.gen1.length, 0, 'nor by way of the older screens');
});
/** What has to have one thing or another, which its schema can't say. */
const one: Partial<Record<RouteName, unknown>> = { 'chat.ask': { account: 'acc_ada' } };
test('every other route reaches its own service once, with checked input, and its answer comes back', async () => {
  // (the front door's own aren't any one service's. By name, so that a new one is either in a service or thought about here)
  const here = new Set<RouteName>([...SOCKETS, 'signin.gen1', 'signin.gen1.look', 'me.export', 'me.delete', 'access.notme', 'access.sees', 'app.ask', 'app.allow', 'owner.look', 'people.help', 'people.move', 'first.look', 'first.join', 'contact.send', 'mail.people', 'mail.give', 'health', 'access.did', 'plans.hidden', 'jobs.give']);
  // (what has to have one thing or another, which its schema can't say)
  const one: Partial<Record<RouteName, unknown>> = { 'chat.ask': { account: 'acc_ada' } };
  for (const n of open.filter((x) => !here.has(x))) {
    const s = stage({ actor: specOf(n).access === 'owner' ? { role: 'owner' } : {} }); s.answers['spaces.list'] = () => ({ spaces: [] }); if (specOf(n).raw === 'out' && n !== 'connections.back') s.answers[n] = () => new Response('file', { headers: { 'content-type': 'image/png' } }); if (n === 'connections.back') s.answers[n] = () => new Response(null, { status: 204 });
    const r = await s.go(requestFor(n, { headers: { ...s.as('good'), 'idempotency-key': 'key-12345678' }, body: one[n] })); assert.ok(r.ok, `${n}: ${r.status} ${await r.clone().text()}`);
    const mine = s.asked.filter((a) => a.name === n); assert.equal(mine.length, 1, n); assert.equal(mine[0]!.service, specOf(n).service, n); if (write(n)) assert.equal(mine[0]!.call.key, 'key-12345678', n);
    if (!specOf(n).raw) { const want = specOf(n).output.parse(answerOf(n)); if (!['day.get', 'access.list'].includes(n)) assert.deepEqual(await r.json(), JSON.parse(JSON.stringify(want)), n); assert.equal(r.headers.get('cache-control'), 'no-store'); }
  }
});
test('every route that’s the front door’s own has something behind it', async () => {
  const own = open.filter((n) => specOf(n).service === 'web'); assert.ok(own.length >= 7);
  for (const n of own) { const s = stage({ actor: { role: 'owner' } }), r = await s.go(requestFor(n, { headers: s.as('good') })); assert.doesNotMatch(await r.text(), /isn’t ready here yet/, n); }
});
test('input is checked before anyone is asked, and the refusal says where but not what', async () => {
  const s = stage(), post = (body: string, type = 'application/json') => s.go('/v2/spaces', { method: 'POST', headers: { ...s.as('good'), origin: OWN, 'content-type': type }, body });
  const r = await post(JSON.stringify({ name: 'Private words', kind: 'cult' })), t = await r.text(); assert.equal(r.status, 400); assert.equal((JSON.parse(t) as { error: { field: string } }).error.field, 'kind'); assert.doesNotMatch(t, /Private|cult/);
  assert.equal((await post('{')).status, 400); assert.equal((await post(JSON.stringify({ name: 'x', kind: 'group' }), 'text/plain')).status, 400, 'a form can send text/plain from anywhere');
  assert.equal((await s.go('/v2/day?from=yesterday', { headers: s.as('good') })).status, 400); assert.equal((await s.go('/v2/day?from=2026-12-21&from=2026-12-22', { headers: s.as('good') })).status, 400);
  assert.equal((await s.go('/v2/items/%E0%A4%A', { headers: s.as('good') })).status, 400); assert.equal((await s.go('/v2/nothing')).status, 404); assert.deepEqual(s.names(), []);
});
test('too much is refused, whether or not it says how much it is', async () => {
  const s = stage(), h = { ...s.as('good'), origin: OWN, 'content-type': 'application/json' }, much = JSON.stringify({ name: 'x'.repeat(1 << 21), kind: 'group' });
  assert.equal(await codeOf(await s.go('/v2/spaces', { method: 'POST', headers: h, body: much })), 'too_big');
  const drip = new ReadableStream({ start(c) { for (let i = 0; i < 40; i++) c.enqueue(new Uint8Array(1 << 16)); c.close(); } }); assert.equal(await codeOf(await s.go('/v2/spaces', { method: 'POST', headers: h, body: drip, duplex: 'half' } as RequestInit)), 'too_big');
  assert.equal(await codeOf(await s.go(new Request(`${OWN}/v2/files/up1/parts/1`, { method: 'PUT', headers: { ...h, 'content-length': String(200 << 20) }, body: 'x' }))), 'too_big'); assert.deepEqual(s.names(), []);
  assert.equal((await s.go('/v2/mail/files?name=a.pdf', { method: 'POST', headers: { ...h, 'content-type': 'application/octet-stream' }, body: new Uint8Array(15 << 20) })).status, 200, 'as much as a message may carry');
});
test('a route’s own limit holds for one person and not the next', async () => {
  const s = stage(); s.people.other = testActor({ account: 'acc_other' }); const go = (who: string) => s.go(requestFor('money.import', { headers: s.as(who) }));
  for (let i = 0; i < 10; i++) assert.equal((await go('good')).status, 200); const r = await go('good'); assert.equal(await codeOf(r), 'slow_down'); assert.ok(Number(r.headers.get('retry-after')) > 0); assert.equal((await go('other')).status, 200);
});
test('the bindings count too, by the step that fits, and one that’s down lets people in', async () => {
  const keys: string[] = [], no = { limit: async (o: { key: string }) => { keys.push(o.key); return { success: false }; } }, s = stage({ env: { RATE_10: no, RATE: { limit: async () => { throw new Error('down'); } } } });
  assert.equal(await codeOf(await s.go(requestFor('money.import', { headers: s.as('good') }))), 'slow_down'); assert.deepEqual(keys, ['money.import:acc_test1']); assert.equal((await s.go(requestFor('spaces.list', { headers: s.as('good') }))).status, 200);
});
test('what changed is told to the stream, and never sent out', async () => {
  const s = stage(); s.answers['plans.dismiss'] = () => ({ ok: true, body: { ok: true }, touched: [{ space: 'acc_test1', seq: 9 }], tell: [{ account: 'acc_2', title: 't', url: '/' }] });
  const r = await s.go(requestFor('plans.dismiss', { headers: s.as('good') })); assert.deepEqual(await r.json(), { ok: true }); await s.settle(); const t = s.asked.find((a) => a.name === 'live.tell')!; assert.deepEqual((t.call.body as unknown as { touched: unknown }).touched, [{ space: 'acc_test1', seq: 9 }]); assert.equal(t.call.actor!.via, 'system');
  s.asked.length = 0; s.answers['file.part'] = () => Response.json({ etag: 'e', extra: 'secret' }, { headers: { 'x-inflite-after': encodeURIComponent(JSON.stringify({ touched: [{ space: 'spc_1' }], tell: [] })), 'x-other': '1' } });
  const f = await s.go(requestFor('file.part', { headers: s.as('good') })); assert.deepEqual(await f.json(), { etag: 'e' }); assert.equal(f.headers.get('x-inflite-after'), null); assert.equal(f.headers.get('x-other'), null); await s.settle(); assert.ok(s.names().includes('live.tell'));
});
test('telling the stream is tried again, and never spoils the answer', async () => {
  const s = stage(); let n = 0; s.answers['live.tell'] = () => { if (n++ < 1) throw new Error('gone'); return { ok: true }; }; s.answers['plans.dismiss'] = () => ({ ok: true, body: { ok: true }, touched: [{ space: 'acc_test1' }] });
  assert.equal((await s.go(requestFor('plans.dismiss', { headers: s.as('good') }))).status, 200); await s.settle(); assert.equal(n, 2);
});
test('refusals keep their one shape; a service that dies is busy, not a stack', async () => {
  const s = stage(), old = console.error; console.error = () => {};
  s.answers['items.change'] = () => ({ ok: false, error: { code: 'changed_elsewhere', message: 'This was edited on another device.', current: 7 } }); const r = await s.go(requestFor('items.change', { headers: s.as('good') })), b = await r.json() as { error: { current: number; request: string } }; assert.equal(r.status, 409); assert.equal(b.error.current, 7); assert.equal(b.error.request, r.headers.get('x-request'));
  s.answers['spaces.list'] = () => { throw new Error('SELECT secret'); }; const x = await s.go(requestFor('spaces.list', { headers: s.as('good') })); assert.equal(x.status, 503); assert.doesNotMatch(await x.text(), /secret/);
  s.answers['rules.list'] = () => ({ rules: 'nonsense' }); assert.equal(await codeOf(await s.go(requestFor('rules.list', { headers: s.as('good') }))), 'broken', 'an answer the contract doesn’t describe'); console.error = old;
  s.answers['push.key'] = () => ({ key: null, internal: 'x' }); assert.deepEqual(await (await s.go(requestFor('push.key', { headers: s.as('good') }))).json(), { key: null }, 'what the contract doesn’t mention is dropped');
});
test('what a service gives the front door alone, a letter to send, a space to let someone into or a friend to make, never reaches who asked', async () => {
  // (found by what the contract says of them, so that a new one is held to it too)
  const ours = open.flatMap((n) => Object.entries((z.toJSONSchema(specOf(n).output, { io: 'output', unrepresentable: 'any' }) as { properties?: Record<string, { description?: string }> }).properties ?? {}).filter(([, p]) => p.description === 'for the front door only').map(([k]) => [n, k] as const));
  assert.deepEqual([...new Set(ours.map(([n]) => n))].sort(), ['email.change', 'email.confirm', 'invite.accept', 'join.finish', 'join.start', 'me.delete', 'people.remove', 'signin.code']); for (const n of open) for (const k of ['signedOut']) assert.ok(!(k in ((z.toJSONSchema(specOf(n).output, { io: 'output', unrepresentable: 'any' }) as { properties?: object }).properties ?? {})), `${n}: ${k} is the front door’s own word`);
  const given: Record<string, unknown> = { post: { to: 'maya@home.example', kind: 'email-code', values: { code: '123456' } }, enter: { space: 'spc_home', role: 'edit', by: 'acc_tom' }, pal: 'acc_tom' };
  for (const [n, k] of ours) { const s = stage({ actor: specOf(n).access === 'owner' ? { role: 'owner' } : {} }); s.answers[n] = () => ({ ...answerOf(n) as object, [k]: given[k] }); s.answers['actor.of'] = () => ({ actor: null }); const r = await s.go(requestFor(n, { headers: s.as('good') })), t = await r.text(); assert.equal(r.status, 200, `${n}: ${t}`); assert.ok(!(k in (JSON.parse(t) as object)), `${n}: ${k}`); assert.doesNotMatch(t, /123456|maya@home|acc_tom/, n); }
});
test('a key stands alone: it’s never mixed with a session, and a wrong one isn’t signed out quietly', async () => {
  const s = stage(); s.people['if2_key12345'] = testActor({ via: 'token', scopes: ['weather:read'], fresh: false, account: 'acc_key' });
  const r = await s.go('/v2/weather', { headers: { ...s.as('good'), authorization: 'Bearer if2_key12345' } }); assert.equal(r.status, 200); assert.equal(s.asked[0]!.call.actor!.account, 'acc_key');
  assert.equal((await s.go('/v2/weather', { headers: { authorization: 'Bearer if2_wrong123' } })).status, 401); assert.equal((await s.go('/v2/weather', { headers: { authorization: 'Bearer good' } })).status, 401); assert.equal((await s.go('/v2/weather', { headers: { authorization: 'Basic abc' } })).status, 401);
  assert.equal((await s.go('/v2/spaces', { headers: { authorization: 'Bearer x', cookie: '__Host-inflite=good' } })).status, 401); s.people.if2_session1 = testActor(); assert.equal((await s.go('/v2/spaces', { headers: { authorization: 'Bearer if2_session1' } })).status, 401, 'only a key’s own actor');
  assert.equal((await s.go('/v2/weather')).status, 200, 'signed out, the forecast is for anyone'); assert.equal((await s.go('/v2/spaces', { headers: { cookie: '__Host-inflite=good; __Host-inflite=bad' } })).status, 401, 'two cookies are none');
});
test('something a service sends from outside comes in with its own key and nobody’s session', async () => {
  const s = stage(), r = await s.go('/v2/in/apple-health', { method: 'POST', headers: { ...s.as('good'), authorization: 'Bearer theirs', 'x-signature': 'sig', 'x-inflite-call': 'forged', origin: 'https://phone.example', 'content-length': '2' }, body: '{}' });
  assert.equal(r.status, 200); const a = s.asked[0]!; assert.equal(a.call.actor, null); assert.equal(a.request!.headers.get('authorization'), 'Bearer theirs'); assert.equal(a.request!.headers.get('cookie'), null); assert.notEqual(a.request!.headers.get('x-inflite-call'), 'forged'); assert.equal(await a.request!.text(), '{}');
});
test('a stream opens only from this site, and only to the service whose it is', async () => {
  for (const [n, path] of [['live', '/v2/live'], ['astra.world', '/v2/astra/world'], ['astra.pair', '/v2/astra/pair?as=phone']] as const) {
    const s = stage(), go = (h: Record<string, string>) => s.go(path, { headers: { ...s.as('good'), ...h } });
    assert.equal(await codeOf(await go({ origin: OWN })), 'bad_request', n); for (const o of [undefined, 'https://evil.example', 'https://inflite.ai', 'null']) assert.equal(await codeOf(await go({ upgrade: 'websocket', ...(o ? { origin: o } : {}) })), 'not_allowed', `${n} from ${o}`);
    assert.deepEqual(s.names(), []); s.answers[n] = () => new Response('hello'); assert.equal((await go({ upgrade: 'websocket', origin: OWN, 'sec-websocket-key': 'k' })).status, 200); assert.deepEqual([s.asked[0]!.name, s.asked[0]!.service], [n, 'live']); for (const h of ['upgrade', 'sec-websocket-key']) assert.ok(s.asked[0]!.request!.headers.get(h), `${n} ${h}`);
  }
});
test('a ride, a road and a garage each have their own room, and no more', async () => {
  const MB = 1024 * 1024; for (const [n, most] of [['fitness.add', 25 * MB + 64 * 1024], ['workouts.read', 5 * MB], ['astra.road.keep', 2 * MB], ['astra.keep', MB / 2]] as const) assert.equal(mostOf(n), most, n);
  for (const [size, code] of [[25 * MB, 'ok'], [26 * MB, 'too_big']] as const) { const s = stage(), r = await s.go('/v2/fitness/files?name=ride.fit', { method: 'POST', headers: { ...s.as('good'), origin: OWN, 'content-type': 'application/octet-stream', 'content-length': String(size) }, body: 'x' }); assert.equal(r.ok ? 'ok' : await codeOf(r), code); }
});
test('Gen 1’s cookie is read once, for carrying on, and nowhere else', async () => {
  const gen1 = 'g'.repeat(43), s = stage(), head = { cookie: `__Secure-account=${gen1}` };
  const r = await s.go(requestFor('signin.gen1', { headers: head })); assert.equal(r.status, 200, await r.clone().text()); assert.deepEqual(s.asked[0]!.call.headers, { gen1 }); assert.equal(await codeOf(await s.go(requestFor('signin.gen1'))), 'signed_out');
  s.asked.length = 0; await s.go(requestFor('signin.start', { headers: head })); assert.doesNotMatch(JSON.stringify(s.asked), new RegExp(gen1));
});
test('whoever’s cookie it is, looking signs nobody in and sets nothing, and not knowing is an answer', async () => {
  const gen1 = 'g'.repeat(43), at = '2026-12-20T10:00:00Z', none = { name: null, known: false, same: false, at: null }, ask = async (s: ReturnType<typeof stage>, headers: Record<string, string>) => { const r = await s.go(requestFor('signin.gen1.look', { headers })); assert.equal(r.status, 200); assert.deepEqual(r.headers.getSetCookie(), []); return r.json(); };
  const s = stage(), theirs = { cookie: `__Secure-account=${gen1}` }; s.answers['signin.gen1.look'] = () => ({ ok: true, body: { name: 'Tom', known: true, same: false, at }, cookie: ['__Host-inflite=new; Path=/; Secure; HttpOnly'] }); assert.deepEqual(await ask(s, theirs), { name: 'Tom', known: true, same: false, at }); assert.deepEqual(s.asked.map((a) => [a.name, a.call.headers, a.call.actor]), [['signin.gen1.look', { gen1 }, null]]);
  await ask(s, { cookie: `__Host-inflite=good; __Secure-account=${gen1}` }); assert.equal(s.asked.at(-1)!.call.actor!.account, 'acc_test1', 'signed in, it’s asked whether that’s the same one'); s.asked.length = 0;
  for (const cookie of ['', '__Secure-account=short', `__Secure-account=${gen1}; __Secure-account=${gen1}`]) { s.answers['signin.gen1.look'] = () => ({ ok: true, body: { ...none, shut: true } }); assert.deepEqual(await ask(s, cookie ? { cookie } : {}), { ...none, shut: true }); } assert.deepEqual(s.asked.map((a) => [a.name, a.call.headers ?? null]), Array.from({ length: 3 }, () => ['signin.gen1.look', null]), 'with none, all that’s asked is whether the older one’s still used');
  const old = console.error; console.error = () => {}; try { for (const no of [() => ({ ok: false, error: { code: 'busy', message: 'No.' } }), () => { throw new Error('down'); }, () => ({ name: 4 })]) { s.answers['signin.gen1.look'] = no; assert.deepEqual(await ask(s, theirs), none); } } finally { console.error = old; }
});
test('a job’s given only to an assistant that’s connected and may put changes forward, and it’s waited for', async () => {
  const s = stage({}), access = 'app_1', way = (scopes: string[]) => ({ id: access, kind: 'app', name: 'Claude', scopes, created: new Date().toISOString(), reach: { scopes, spaces: [], acts: 'ask', until: null } }), give = () => s.go(requestFor('jobs.give', { headers: s.as('good'), body: { access } })), given = () => s.asked.filter((a) => a.name === 'jobs.given');
  s.answers['access.list'] = () => ({ access: [], recent: [] }); assert.equal((await give()).status, 422); s.answers['access.list'] = () => ({ access: [way(['day:read'])], recent: [] }); assert.equal((await give()).status, 422); assert.equal(given().length, 0);
  s.answers['access.list'] = () => ({ access: [way(['day:read', 'plans:write'])], recent: [] }); let done = () => {}, over = false; s.answers['jobs.given'] = () => new Promise((y) => { done = () => y(answerOf('jobs.given')); }); const sent = give().then((r) => { over = true; return r; }); for (let i = 0; i < 50 && !given().length; i++) await new Promise((r) => setTimeout(r, 5)); assert.equal(over, false); done(); assert.ok((await sent).ok); assert.equal((given()[0]!.call.body as unknown as { access: string }).access, access);
});
test('whatever changes something is waited for, signing in with Gen 1’s cookie too, so that a connection that drops leaves nothing half done', async () => {
  // (what the front door does itself is held where it asks somebody else to do it)
  const asks: Partial<Record<RouteName, RouteName>> = { 'people.help': 'identity.help', 'people.move': 'moves.run', 'first.join': 'identity.join', 'contact.send': 'letter.take' }, one: Partial<Record<RouteName, unknown>> = { 'chat.ask': { account: 'acc_ada' }, 'first.join': { to: 'on' } };
  for (const n of open.filter((x) => write(x) && !specOf(x).raw && !['app.allow', 'me.delete', 'mail.give', 'jobs.give'].includes(x))) {
    const s = stage({ actor: specOf(n).access === 'owner' ? { role: 'owner' } : {} }); let begun = () => {}, done = () => {}, over = false; const at = new Promise<void>((y) => { begun = y; }); const by = asks[n] ?? n; if (n === 'people.move') s.answers['identity.older'] = () => ({ accounts: [decodeURIComponent(new URL(requestFor(n).url).pathname.split('/')[4]!)], rest: [] }); s.answers[by] = () => new Promise((y) => { done = () => y(n === 'people.move' ? { moves: [{ id: 'diary', state: 'moving', canGoBack: false, note: null, counts: [] }] } : answerOf(by)); begun(); });
    const sent = s.go(requestFor(n, { headers: { cookie: `__Host-inflite=good; __Secure-account=${'g'.repeat(43)}` }, body: one[n] })); await Promise.race([at, sent.then(async (r) => assert.fail(`${n}: ${r.status} ${await r.text()}`))]);
    const waited = s.settle().then(() => { over = true; }); await new Promise((r) => setImmediate(r)); assert.equal(over, false, n); done(); await waited; assert.ok((await sent).ok, n);
  }
});
test('cookies: only this site’s own go out, on refusals too', async () => {
  const s = stage(); s.answers['signin.start'] = () => ({ ok: true, body: { ceremony: 'c', options: {} }, cookie: ['__Host-inflite=new; Path=/; Secure; HttpOnly', 'account=x; Domain=inflite.ai', '__Host-x=1; Domain=inflite.ai'] });
  assert.deepEqual((await s.go(requestFor('signin.start'))).headers.getSetCookie(), ['__Host-inflite=new; Path=/; Secure; HttpOnly']);
  s.answers['actor.resolve'] = () => ({ ok: true, body: { actor: null, cookie: ['__Host-inflite=; Max-Age=0; Path=/; Secure'] } }); const r = await s.go('/v2/spaces', { headers: s.as('old') }); assert.equal(r.status, 401); assert.equal(r.headers.getSetCookie().length, 1);
});
test('what’s wrong with InFlite is noted for whoever runs it, once a minute for each kind, and holds nothing of anyone’s', async () => {
  const old = console.error; console.error = () => {}; try {
    const s = stage(), notes = async () => { await s.settle(); return s.asked.filter((a) => a.name === 'trouble.note').map((a) => a.call.body as unknown as { code: string; service: string; what: string }); }, ask = (n: RouteName) => s.go(requestFor(n, { headers: s.as('good') }));
    s.answers['spaces.list'] = () => { throw new Error('Maya’s own words'); }; for (let i = 0; i < 3; i++) await ask('spaces.list'); assert.deepEqual((await notes()).map((x) => [x.code, x.service]), [['core.failing', 'core']]);
    s.answers['me.change'] = () => ({ ok: false, error: { code: 'broken', message: 'Something went wrong here.' } }); await ask('me.change'); s.answers['rules.list'] = () => ({ rules: 'nonsense' }); await ask('rules.list'); s.answers['file.get'] = () => new Response('{}', { status: 500 }); await ask('file.get'); s.env.ASSETS.fetch = async () => { throw new Error('gone'); }; await s.go('/');
    const all = await notes(); assert.deepEqual(all.map((x) => x.code), ['core.failing', 'identity.broken', 'core.contract', 'core.broken', 'web.broken']); assert.doesNotMatch(JSON.stringify(all), /Maya|acc_|spaces\.list/); for (const x of all) { assert.match(x.what, /^[A-Z].*\.$/); specOf('trouble.note').body!.parse(x); }
    for (const code of ['not_found', 'busy', 'source_down', 'cannot']) { s.answers['plans.dismiss'] = () => ({ ok: false, error: { code, message: 'No.' } }); await ask('plans.dismiss'); } assert.equal((await notes()).length, 5, 'being refused is no trouble');
    const t = stage(); t.answers['file.part'] = () => { throw new Error('they went away'); }; assert.equal((await t.go(requestFor('file.part', { headers: { ...t.as('good'), 'content-length': '3' }, body: 'abc' }))).status, 503); await t.settle(); assert.deepEqual(t.names(), ['file.part'], 'nor is somebody who stopped sending');
    const m = stage(); m.people['if2_token123'] = testActor({ via: 'token', fresh: false }); m.answers['day.get'] = () => ({ missing: 5 }); const said = await (await m.go('/mcp', { method: 'POST', headers: { authorization: 'Bearer if2_token123', 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"read_day","arguments":{"from":"2026-12-23"}}}' })).json() as { result: { isError?: boolean } }; assert.equal(said.result.isError, true); await m.settle(); assert.deepEqual(m.asked.filter((x) => x.name === 'trouble.note').map((x) => (x.call.body as unknown as { code: string }).code), ['web.broken'], 'and an assistant finds what breaks here as anyone does');
  } finally { console.error = old; }
});
test('noting a trouble never makes one, and never keeps anyone waiting', async () => {
  const old = console.error; console.error = () => {}; try {
    const s = stage(); s.answers['spaces.list'] = () => { throw new Error('down'); }; s.answers['trouble.note'] = () => { throw new Error('so is live'); }; assert.equal((await s.go(requestFor('spaces.list', { headers: s.as('good') }))).status, 503); await s.settle(); assert.deepEqual(s.names(), ['spaces.list', 'trouble.note']);
    const t = stage(); let done = () => {}; t.answers['spaces.list'] = () => { throw new Error('down'); }; t.answers['trouble.note'] = () => new Promise((y) => { done = () => y({ ok: true }); }); assert.equal((await t.go(requestFor('spaces.list', { headers: t.as('good') }))).status, 503); done(); await t.settle();
    const u = stage(); u.answers['plans.dismiss'] = () => ({ ok: true, body: { ok: true }, touched: [{ space: 'acc_test1' }] }); u.answers['live.tell'] = () => { throw new Error('down'); }; assert.equal((await u.go(requestFor('plans.dismiss', { headers: u.as('good') }))).status, 200); await u.settle(); assert.deepEqual(u.asked.filter((a) => a.name === 'trouble.note').map((a) => (a.call.body as unknown as { code: string }).code), ['live.untold']);
  } finally { console.error = old; }
});
test('a file can be shown from the device it’s on, and the rain map from its own folder', async () => {
  const p = (await stage().go('/')).headers.get('content-security-policy')!, part = (n: string) => p.split('; ').find((x) => x.startsWith(`${n} `))!; assert.equal(part('frame-src'), 'frame-src \'self\' blob:'); assert.match(part('img-src'), / https:\/\/tile\.openstreetmap\.org$/); assert.doesNotMatch(part('script-src'), /blob:/);
  for (const at of ['/weather', '/assets/radar-ABCDEFGH']) assert.equal(policyOf(`${at}/vendor/maplibre-gl-worker.mjs`), workerPolicy.map, at); for (const at of ['/assets/radar-ABCDEFGH/src/radarwork.js', '/assets/radar-ABCDEFGH/maplibre-gl-worker.mjs', '/assets/radar-abc/vendor/maplibre-gl-worker.mjs', '/x/assets/radar-ABCDEFGH/vendor/maplibre-gl-worker.mjs']) assert.equal(policyOf(at), workerPolicy.module, at);
});
test('Refused is told apart by its code even from another copy of the contract', () => { assert.equal(new Refused('busy').name, 'Refused'); });

/* ---- two addresses ---- */
const NEW = 'https://inflite.ai', two = (o: Parameters<typeof stage>[0] = {}) => stage({ ...o, env: { ALSO: NEW, ...o.env } }), at = (where: string, p: string, o?: RequestInit) => new Request(where + p, o);
test('at either address it’s itself: its pages, its cookie, what may be sent from there', async () => {
  const s = two(); for (const where of [OWN, NEW, OWN]) {
    const page = await s.go(at(where, '/')); assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy')!, new RegExp(`connect-src 'self' ${where.replace('https', 'wss').replaceAll('.', '\\.')} `), 'its own stream, and not the other’s'); assert.match(page.headers.get('strict-transport-security')!, /max-age/);
    assert.equal((await s.go(at(where, '/v2/spaces', { headers: s.as('good') }))).status, 200); assert.equal(s.asked.at(-1)!.call.origin, where, 'a service is told which, for the links it makes'); assert.equal((await s.go(at(where, '/people/'))).headers.get('location'), `${where}/people`);
    const write = (origin: string) => s.go(at(where, '/v2/signout', { method: 'POST', headers: { ...s.as('good'), origin } })); assert.equal((await write(where)).status, 200); assert.equal(await codeOf(await write(where === OWN ? NEW : OWN)), 'not_allowed', 'one may not write as the other');
    s.answers.live = () => new Response('hello'); const live = (origin: string) => s.go(at(where, '/v2/live', { headers: { ...s.as('good'), upgrade: 'websocket', origin } })); assert.equal((await live(where)).status, 200); assert.equal(await codeOf(await live(where === OWN ? NEW : OWN)), 'not_allowed');
    assert.match((await s.go(at(where, '/v2/access'))).headers.get('www-authenticate')!, new RegExp(`resource_metadata="${where}/`));
  }
});
test('asked for without a lock, it’s sent to the same place with one, and only an address of ours is', async () => {
  const s = two(); for (const host of ['2.inflite.ai', 'inflite.ai']) { const r = await s.go(new Request(`http://${host}/day?x=1`, { headers: s.as('good') })); assert.equal(r.status, 308); assert.equal(r.headers.get('location'), `https://${host}/day?x=1`); }
  const r = await s.go(new Request('http://web.workers.example/')); assert.equal(r.status, 200); assert.equal(r.headers.get('location'), null); assert.deepEqual(s.names(), []);
});
test('an address that isn’t ours is answered as the first of ours, and nothing’s written from it', async () => {
  const s = two(), there = 'https://web.workers.example'; assert.match((await s.go(at(there, '/'))).headers.get('content-security-policy')!, /connect-src 'self' wss:\/\/2\.inflite\.ai /); assert.equal(await codeOf(await s.go(at(there, '/v2/signout', { method: 'POST', headers: { ...s.as('good'), origin: there } }))), 'not_allowed'); assert.deepEqual(s.names(), []);
});
test('until inflite.ai is one of ours, it’s only the file iPhones look for', async () => {
  const s = stage({ env: { APPLE_APP: 'TEAM.example' } }); for (const p of ['/', '/v2/spaces', '/mcp', '/oauth/token']) { const r = await s.go(at(NEW, p)); assert.equal(r.status, 404, p); assert.equal(r.headers.get('strict-transport-security'), null); }
  assert.equal((await s.go(at(NEW, '/.well-known/apple-app-site-association'))).status, 200); const t = two({ env: { APPLE_APP: 'TEAM.example' } }); for (const p of ['/', '/.well-known/apple-app-site-association']) assert.equal((await t.go(at(NEW, p))).status, 200, p);
});
test('a file opened at its own address isn’t kept by the browser, so Back finds nothing of it with no connection; one that a page asks for is asked about again as ever', async () => {
  const s = stage(), get = async (h: Record<string, string>) => { const r = await s.go('/v2/files/itm_1', { headers: { ...s.as('good'), ...h } }); assert.equal(await r.text(), 'hello'); return r.headers.get('cache-control'); };
  s.answers['file.get'] = () => new Response('hello', { headers: { 'cache-control': 'private, no-cache', etag: '"1"' } });
  for (const dest of ['document', 'iframe']) assert.equal(await get({ 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': dest }), 'private, no-store', dest);
  assert.equal(await get({ 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'image' }), 'private, no-cache');
});
