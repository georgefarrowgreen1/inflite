// An assistant that's stopped, by reading too much, by its person or by whoever runs InFlite: all the way through, with identity as it is and the real sign-in library.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import type { Actor, Call, RouteName } from '@inflite/contract'; import { handle } from '@inflite/server';
import { handlers } from '../../identity/src/handlers.ts'; import { join, who, world } from '../../identity/test/support/people.ts';
import { OWN, codeOf, requestFor, stage } from './fake.ts';
const CLAUDE = 'https://claude.ai/api/mcp/auth_callback', OTHER = 'https://assistant.example/back', verifier = 'v'.repeat(50), challenge = createHash('sha256').update(verifier).digest('base64url');
const PAUSED = 'Maya has paused this in InFlite.', OFF = 'Whoever runs this InFlite has turned assistants off.', UNCHECKED = 'Whoever runs this InFlite only allows assistants it can check.';
const IDENTITY: RouteName[] = ['actor.resolve', 'app.grant', 'access.used', 'access.hold', 'access.list', 'access.end', 'access.set', 'assistants.get', 'assistants.set', 'token.make'];
/** Maya, who's just shown it's her, Ada, who runs InFlite, and an assistant of Maya's. */
async function scene() {
  const w = world(), maya = await join(w), ada = await join(w, 'Ada'); await w.db.prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(ada.id).run();
  const s = stage(), told: { title: string }[] = [], stale: { is: boolean } = { is: false }, by: Record<string, Actor> = { maya: { ...await who(w, maya), fresh: true }, ada: { ...await who(w, ada), fresh: true } };
  for (const n of IDENTITY) s.answers[n] = async (c: Call) => { const b = c.body as unknown as { cookie?: string }; if (n === 'actor.resolve' && b.cookie) { const a = by[b.cookie] ?? null; return { actor: a && stale.is ? { ...a, fresh: false } : a }; } const r = await handle('identity', handlers, w.env, c); if (r.ok) told.push(...r.tell ?? []); return r; };
  s.answers['mail.access'] = () => ({ on: true });
  const post = (p: string, o: unknown, as = 'maya', method = 'POST') => s.go(p, { method, headers: { ...s.as(as), origin: OWN, 'content-type': 'application/json' }, body: JSON.stringify(o) });
  const register = (back = CLAUDE) => s.go('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Assistant', redirect_uris: [back], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }) });
  const token = (o: Record<string, string>) => s.go('/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });
  const request = (client: string, back: string, resource: string) => new URLSearchParams({ response_type: 'code', client_id: client, redirect_uri: back, scope: 'day:read items:read mail:read plans:write', state: 'st', code_challenge: challenge, code_challenge_method: 'S256', resource }).toString();
  const connect = async (back = CLAUDE, resource = `${OWN}/mcp`) => {
    const client = (await (await register(back)).json() as { client_id: string }).client_id, r = await post('/v2/apps/allow', { request: request(client, back, resource), yes: true, acts: 'ask', scopes: ['day:read', 'items:read', 'mail:read', 'plans:write'] }); assert.equal(r.status, 200, await r.clone().text());
    const t = await token({ grant_type: 'authorization_code', client_id: client, redirect_uri: back, code: new URL((await r.json() as { url: string }).url).searchParams.get('code')!, code_verifier: verifier, resource }); assert.equal(t.status, 200, await t.clone().text()); const got = await t.json() as { access_token: string; refresh_token: string };
    const rpc = async (method: string, params?: unknown) => (await s.go('/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${got.access_token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json() as Promise<{ result?: { isError?: boolean; content?: { text: string }[]; instructions?: string; tools?: { name: string }[] }; error?: unknown }>;
    const bearer = { authorization: `Bearer ${got.access_token}` };
    return { client, got, rpc, use: async (name: string, args: object) => { const r = (await rpc('tools/call', { name, arguments: args })).result!; return { no: !!r.isError, text: r.content![0]!.text }; }, get: (p: string) => s.go(p, { headers: bearer }), again: () => token({ grant_type: 'refresh_token', client_id: client, refresh_token: got.refresh_token }), take: (x: { access_token: string; refresh_token: string }) => { Object.assign(got, x); bearer.authorization = `Bearer ${x.access_token}`; } };
  };
  const id = async () => (await w.row<{ id: string }>('SELECT id FROM apps ORDER BY created DESC, rowid DESC'))!.id, hold = async (on: boolean, as = 'maya') => post(`/v2/access/${await id()}/hold`, { on }, as), choose = (to: string, as = 'ada') => post('/v2/owner/assistants', { who: to }, as, 'PUT');
  const reached = () => s.asked.filter((x) => x.service !== 'identity' && x.name !== 'jobs.stop').map((x) => x.name), clear = () => { s.asked.length = 0; };
  return { w, s, told, stale, post, register, request, connect, id, hold, choose, reached, clear };
}
const DAY = { from: '2026-12-21' }, V2 = `${OWN}/v2`;
/** What a refused answer said. */
const why = async (r: Response) => (await r.json() as { error: { code: string; message: string } }).error;

test('the 61st email isn’t handed over, by a tool or by the API, and she’s told once', async () => {
  const x = await scene(), c = await x.connect(CLAUDE, V2), one = () => c.get('/v2/mail/threads/thr_1'); for (let i = 0; i < 60; i++) assert.equal((await one()).status, 200, String(i));
  const no = await one(); assert.equal(no.status, 403); assert.deepEqual(await why(no).then((e) => [e.code, e.message]), ['not_allowed', PAUSED]); x.clear(); assert.equal(await codeOf(await one()), 'not_allowed'); assert.equal(await codeOf(await c.get('/v2/day?from=2026-12-21')), 'not_allowed'); assert.deepEqual(x.reached(), [], 'and nothing’s read for it after that');
  await x.s.settle(); assert.deepEqual(x.told.filter((t) => /paused/.test(t.title)).map((t) => t.title), ['Claude is paused']);
});
test('nor is it by a tool, and what it hears says by whom', async () => {
  const x = await scene(), c = await x.connect(), mail = 'read_mail';
  for (let i = 0; i < 60; i++) assert.equal((await c.use(mail, { id: 'thr_1' })).no, false, String(i)); assert.deepEqual(await c.use(mail, { id: 'thr_1' }), { no: true, text: PAUSED }); x.clear(); assert.deepEqual(await c.use('read_day', DAY), { no: true, text: PAUSED }); assert.deepEqual(x.reached(), []);
});
test('of many asked for at once, sixty are handed over', async () => {
  const x = await scene(), c = await x.connect(CLAUDE, V2), all = await Promise.all(Array.from({ length: 75 }, () => c.get('/v2/mail/threads/thr_1'))); assert.equal(all.filter((r) => r.status === 200).length, 60);
});
test('nor is what’s sent as bytes: a whole message is an email opened, and an attachment is one of the 600', async () => {
  const x = await scene(), c = await x.connect(CLAUDE, V2), whole = () => c.get('/v2/mail/messages/msg_1/original'), file = () => c.get('/v2/mail/files/fil_1'); for (const n of ['mail.original', 'mail.file'] as const) x.s.answers[n] = () => ({ ok: true, body: new Response('ZEBRA') });
  for (let i = 0; i < 60; i++) { const r = await whole(); assert.equal(r.status, 200, String(i)); assert.equal(await r.text(), 'ZEBRA'); } const no = await whole(), said = await no.text(); assert.equal(no.status, 403); assert.doesNotMatch(said, /ZEBRA/); assert.ok(said.includes(PAUSED)); x.clear(); assert.equal(await codeOf(await file()), 'not_allowed'); assert.deepEqual(x.reached(), []);
  await x.hold(false); assert.equal((await file()).status, 200); await x.w.db.prepare("UPDATE paces SET n = 599 WHERE what = 'read'").run(); assert.equal((await file()).status, 200, 'the 600th'); const over = await file(); assert.equal(over.status, 403); assert.doesNotMatch(await over.text(), /ZEBRA/);
});
test('if it can’t be counted it isn’t handed over; but what was changed is told', async (t) => {
  t.mock.method(console, 'error', () => {}); const x = await scene(), c = await x.connect(CLAUDE, V2), was = x.s.answers['access.used']!; x.s.answers['access.used'] = () => { throw new Error('down'); }; assert.equal(await codeOf(await c.get('/v2/day?from=2026-12-21')), 'busy');
  const plan = () => x.s.go(requestFor('plans.make', { origin: null, headers: { authorization: `Bearer ${c.got.access_token}` } })); const down = await plan(); assert.ok(down.status < 300, await down.text());
  x.s.answers['access.used'] = async (k) => { await was(k); return { held: true }; }; const over = await plan(); assert.ok(over.status < 300, 'nor is one that was too many: it’s done, and it’s told'); assert.equal(await codeOf(await c.get('/v2/day?from=2026-12-21')), 'not_allowed');
});
test('her own token reads on, and nothing waits for its count', async () => {
  const x = await scene(), { token } = await (await x.post('/v2/tokens', { name: 'Script', scopes: ['mail:read'], days: 1 })).json() as { token: string }; let free!: () => void; const shut = new Promise<void>((y) => { free = y; }), was = x.s.answers['access.used']!; x.s.answers['access.used'] = async (c) => { await shut; return was(c); };
  for (let i = 0; i < 65; i++) assert.equal((await x.s.go('/v2/mail/threads/thr_1', { headers: { authorization: `Bearer ${token}` } })).status, 200, String(i)); free(); await x.s.settle(); assert.equal((await x.s.go('/v2/mail/threads/thr_1', { headers: { authorization: `Bearer ${token}` } })).status, 200);
});

test('paused, /mcp still answers, says why, and tells it nothing else of hers', async () => {
  const x = await scene(), c = await x.connect(), before = (await c.rpc('tools/list')).result!.tools!.map((t) => t.name); assert.equal((await x.hold(true)).status, 200); x.clear();
  const hi = (await c.rpc('initialize', { protocolVersion: '2025-06-18' })).result!; assert.equal(hi.instructions, PAUSED); const names = (await c.rpc('tools/list')).result!.tools!.map((t) => t.name); for (const n of before) assert.ok(names.includes(n), n); assert.ok(names.includes('add_event')); assert.deepEqual((await c.rpc('ping')).result, {});
  for (const n of names) assert.deepEqual(await c.use(n, {}), { no: true, text: PAUSED }, n); assert.deepEqual(x.reached(), [], 'nobody’s asked anything');
});
test('letting it go on needs a passkey, and the same connection works again', async () => {
  const x = await scene(), c = await x.connect(); await x.hold(true); x.stale.is = true; assert.equal(await codeOf(await x.hold(false)), 'confirm'); assert.equal((await c.use('read_day', DAY)).no, true);
  const r = await c.again(); assert.equal(r.status, 200, 'it’s still connected, and may stay so'); c.take(await r.json() as typeof c.got); assert.equal((await c.use('read_day', DAY)).no, true, 'which gets it nothing'); x.stale.is = false; assert.equal((await x.hold(false)).status, 200); assert.equal((await c.use('read_day', DAY)).no, false);
});
test('no app pauses, lets go on, or reads or sets who may connect, not even the owner’s', async () => {
  const x = await scene(), c = await x.connect(CLAUDE, V2), id = await x.id(), send = (method: string, p: string, o?: unknown) => x.s.go(p, { method, headers: { authorization: `Bearer ${c.got.access_token}`, 'content-type': 'application/json' }, ...(o ? { body: JSON.stringify(o) } : {}) }); await x.w.db.prepare("UPDATE accounts SET role = 'owner'").run(); x.clear();
  for (const r of [await send('POST', `/v2/access/${id}/hold`, { on: false }), await send('GET', '/v2/owner/assistants'), await send('PUT', '/v2/owner/assistants', { who: 'anyone' })]) assert.equal(await codeOf(r), 'not_allowed'); assert.deepEqual(x.s.names().filter((n) => n !== 'access.used'), []);
});

test('off stops a held token’s next request, a refresh loses nothing, and anyone brings it back without connecting again', async () => {
  const x = await scene(), c = await x.connect(); assert.equal((await c.use('read_day', DAY)).no, false); assert.equal((await x.choose('off')).status, 200); x.clear();
  assert.deepEqual(await c.use('read_day', DAY), { no: true, text: OFF }); assert.equal((await c.rpc('initialize')).result!.instructions, OFF); assert.deepEqual(x.reached(), []);
  for (let i = 0; i < 3; i++) { const r = await c.again(); assert.equal(r.status, 503); assert.ok(Number(r.headers.get('retry-after')) > 0); assert.equal((await r.json() as { error: string }).error, 'temporarily_unavailable'); }
  await x.choose('anyone'); assert.equal((await c.use('read_day', DAY)).no, false, 'the token it had'); const r = await c.again(); assert.equal(r.status, 200, 'and what it refreshes with'); c.take(await r.json() as typeof c.got); assert.equal((await c.use('read_day', DAY)).no, false);
});
test('checked leaves a checked one alone, and stops one it can’t check, which carries on after', async () => {
  const x = await scene(), claude = await x.connect(), other = await x.connect(OTHER); await x.choose('checked'); assert.equal((await claude.use('read_day', DAY)).no, false); assert.deepEqual(await other.use('read_day', DAY), { no: true, text: UNCHECKED }); const r = await other.again(); assert.equal(r.status, 200); other.take(await r.json() as typeof other.got); assert.equal((await other.use('read_day', DAY)).no, true); await x.choose('anyone'); assert.equal((await other.use('read_day', DAY)).no, false);
});
test('and none that isn’t allowed can be connected: not registered, asked about, or let in', async () => {
  const x = await scene(), client = async (back: string) => (await (await x.register(back)).json() as { client_id: string }).client_id, claude = await client(CLAUDE), other = await client(OTHER), ask = (id: string, back: string) => x.s.go(`/v2/apps/ask?request=${encodeURIComponent(x.request(id, back, `${OWN}/mcp`))}`, { headers: x.s.as('maya') }), allow = (id: string, back: string) => x.post('/v2/apps/allow', { request: x.request(id, back, `${OWN}/mcp`), yes: true, acts: 'ask', scopes: ['day:read'] });
  assert.equal((await ask(other, OTHER)).status, 200); await x.choose('checked'); assert.equal((await ask(claude, CLAUDE)).status, 200); for (const r of [await ask(other, OTHER), await allow(other, OTHER)]) assert.deepEqual(await why(r).then((e) => [e.code, e.message]), ['cannot', `${UNCHECKED} Nothing was connected.`]); assert.equal((await x.register()).status, 201);
  await x.choose('off'); for (const r of [await ask(claude, CLAUDE), await allow(claude, CLAUDE)]) assert.deepEqual(await why(r).then((e) => [e.code, e.message]), ['cannot', `${OFF} Nothing was connected.`]); const r = await x.register(); assert.equal(r.status, 403); assert.deepEqual(await r.json(), { error: 'access_denied', error_description: OFF }); assert.equal((await x.w.row<{ n: number }>('SELECT COUNT(*) AS n FROM apps'))!.n, 0);
});
test('off is nothing to her own token, her own screens, or whoever runs it', async () => {
  const x = await scene(), { token } = await (await x.post('/v2/tokens', { name: 'Script', scopes: ['day:read'], days: 1 })).json() as { token: string }; await x.choose('off'); assert.equal((await x.s.go('/v2/day?from=2026-12-21', { headers: { authorization: `Bearer ${token}` } })).status, 200); assert.equal((await x.s.go('/v2/day?from=2026-12-21', { headers: x.s.as('maya') })).status, 200);
});
test('only whoever runs InFlite reads or sets it, and it names nobody', async () => {
  const x = await scene(); await x.connect(); assert.equal(await codeOf(await x.choose('off', 'maya')), 'not_allowed'); assert.equal(await codeOf(await x.s.go('/v2/owner/assistants', { headers: x.s.as('maya') })), 'not_allowed'); assert.equal(await codeOf(await x.s.go('/v2/owner/assistants')), 'signed_out'); const r = await x.s.go('/v2/owner/assistants', { headers: x.s.as('ada') }); assert.deepEqual(await r.json(), { who: 'anyone', connected: 1 });
});
test('while a connection is stopped, the page of what it sees has nothing in it', async () => {
  const x = await scene(); await x.connect(); const sees = async () => { x.clear(); const r = await x.s.go(`/v2/access/${await x.id()}/sees?day=2026-12-27`, { headers: x.s.as('maya') }); assert.equal(r.status, 200, await r.clone().text()); return x.reached(); };
  assert.ok((await sees()).includes('day.get')); await x.hold(true); assert.deepEqual(await sees(), []); await x.hold(false); await x.choose('off'); assert.deepEqual(await sees(), []);
});
