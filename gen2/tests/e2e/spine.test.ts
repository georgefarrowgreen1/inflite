// InFlite from end to end with nothing of the first generation's beside it: each thing someone does first, in the order they
// would, asked of the front door as any program would ask it. Only joining needs a browser: that's where a passkey is.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Access, AnswerOf, Connection, ErrorBody, LiveNote, RouteName } from '@inflite/contract'; import type { Browser } from 'playwright'; import type { z } from 'zod'; import { Response as Said } from 'miniflare';
import { launch } from '../../tools/browser.mjs'; import { SERVICES } from '../../tools/cloud.mjs'; import { device, join } from './people.ts'; import { services, stack, type Stack } from './stack.ts';

type Failed = z.infer<typeof ErrorBody>; interface Asked { method?: string; body?: unknown; headers?: Record<string, string> }
/** Someone, or something of theirs, asking: the answer, or a test that fails saying what was said instead. */
interface Caller { headers: Record<string, string>; ask(path: string, o?: Asked): Promise<Response>; ok<N extends RouteName>(name: N, path: string, o?: Asked): Promise<AnswerOf<N>>; no(path: string, o?: Asked): Promise<[number, string]> }
interface Person extends Caller { account: string }
interface Socket { notes: { at: number; note: LiveNote }[]; /** Told to close. (The connection beneath takes this runtime a while longer.) */ ended(): boolean; heard(what: string, f: (n: LiveNote) => boolean): Promise<number>; shut(): void }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), DAY = 864e5, day = new Date(Date.now() + DAY).toISOString().slice(0, 10), today = `/v2/day?from=${day}`;
async function until<T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 10_000): Promise<T> { for (const end = Date.now() + ms; Date.now() < end; await wait(50)) { const x = await f(); if (x) return x; } throw new Error(`never happened: ${what}`); }

let s: Stack, b: Browser, maya: Person, tom: Person, home = '', dinner = { id: '', version: 0 }, first: Socket, second: Socket, toms: Socket, token = { id: '', token: '' };
/** The outside world: one calendar with a link, and the names it takes to find it. */
let fixtures = ['Quiz night'], reads = 0;
const outside = (u: URL) => {
  if (u.hostname === 'cloudflare-dns.com') return Said.json({ Status: 0, Answer: u.searchParams.get('type') === 'A' ? [{ type: 1, data: '93.184.215.14' }] : [] });
  if (u.href !== 'https://club.example/fixtures.ics') return new Said('No such address.', { status: 404 });
  reads++; const at = day.replaceAll('-', ''), of = (x: string, i: number) => `BEGIN:VEVENT\r\nUID:${i}@club.example\r\nSUMMARY:${x}\r\nDTSTART:${at}T1${5 + i}0000Z\r\nDTEND:${at}T1${6 + i}0000Z\r\nEND:VEVENT\r\n`;
  return new Said(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Club//EN\r\nX-WR-CALNAME:Club fixtures\r\n${fixtures.map(of).join('')}END:VCALENDAR\r\n`, { headers: { 'content-type': 'text/calendar' } });
};
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); }, { timeout: 120_000 });
after(async () => { for (const x of [first, second, toms]) x?.shut(); await b?.close(); await s?.stop(); });

function caller(who: Record<string, string>): Caller {
  const ask = (path: string, { method = 'GET', body, headers }: Asked = {}) => fetch(s.url + path, { method, headers: { ...who, ...(method === 'GET' ? {} : { origin: s.url }), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { headers: who, ask,
    async ok<N extends RouteName>(name: N, path: string, o?: Asked) { const r = await ask(path, o), text = await r.text(); assert.ok(r.ok, `${name}: ${r.status} ${text.slice(0, 300)}`); return JSON.parse(text) as AnswerOf<N>; },
    async no(path, o) { const r = await ask(path, o), x = await r.json() as Failed; assert.ok(!r.ok, path); return [r.status, x.error.code]; } };
}
/** Joins in a browser with a passkey of its own, then carries on with the cookie it was given. */
async function joined(link: string, name: string): Promise<Person> {
  const d = await device(b, s), { account } = await join(d, link, name), c = (await d.context.cookies()).find((x) => x.name === '__Host-inflite'); assert.ok(c?.httpOnly && c.secure && c.sameSite !== 'None', 'a cookie no script can read'); assert.deepEqual(d.errors, []); await d.close();
  return { account, ...caller({ cookie: `${c.name}=${c.value}` }) };
}
async function listen(p: Caller): Promise<Socket> {
  const ws = new WebSocket(`${s.url.replace('http', 'ws')}/v2/live`, { headers: { ...p.headers, origin: s.url } } as unknown as string[]), notes: Socket['notes'] = [];
  ws.addEventListener('message', (e) => { notes.push({ at: Date.now(), note: JSON.parse(String(e.data)) as LiveNote }); });
  await new Promise<void>((yes, no) => { ws.addEventListener('open', () => yes()); ws.addEventListener('error', () => no(new Error('The stream was refused.'))); }); const heard = async (what: string, f: (n: LiveNote) => boolean) => (await until(`hearing ${what}`, async () => notes.find((x) => f(x.note)))).at; await heard('hello', (n) => n.t === 'hello'); return { notes, ended: () => ws.readyState >= WebSocket.CLOSING, heard, shut: () => ws.close() };
}
const titles = async (p: Caller) => (await p.ok('day.get', today)).days.flatMap((d) => d.moments.map((m) => m.title));
const changed = (kind: string, space: string) => (n: LiveNote) => n.t === 'changed' && n.kind === kind && n.space === space;

test('every Worker a release sends is up, without the first generation, and only one has an address', async () => {
  assert.deepEqual([...services].sort(), [...SERVICES].sort()); const r = await fetch(`${s.url}/`); assert.equal(r.status, 200); assert.match(r.headers.get('content-security-policy') ?? '', /default-src 'none'/);
  const nobody = caller({}); assert.deepEqual(await nobody.no('/v2/me'), [401, 'signed_out']); assert.deepEqual(await nobody.no('/v2/invites', { method: 'POST', body: { role: 'member' } }), [401, 'signed_out']); assert.equal((await nobody.ask('/internal/resolve', { method: 'POST', body: {} })).status, 404); assert.equal((await nobody.ask('/api/fitness/me')).status, 401);
});
test('the first person joins with a passkey; being the owner isn’t something anyone can ask for', { timeout: 60_000 }, async () => {
  const link = await s.invite(); maya = await joined(link, 'Maya'); const me = await maya.ok('me.get', '/v2/me'); assert.deepEqual([me.name, me.role, me.has.passkeys, me.has.gen1, me.fresh], ['Maya', 'member', 1, false, true]);
  assert.deepEqual(await maya.no('/v2/invites', { method: 'POST', body: { role: 'owner' } }), [400, 'bad_request']); assert.equal((await maya.ok('me.change', '/v2/me', { method: 'PATCH', body: { role: 'owner', theme: 'dark' } })).theme, 'dark'); assert.equal((await maya.ok('me.get', '/v2/me')).role, 'member');
  // (only by writing in the database itself, which is on this machine and gone when the test is)
  await (await s.db('identity')).prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(maya.account).run(); assert.equal((await maya.ok('me.get', '/v2/me')).role, 'owner');
  const look = await caller({}).ask(`/v2/invites/${link.split('#')[1]}`); assert.notEqual(look.status, 200, 'an invitation works once');
});
test('an event made here is on the day, and a second screen hears of it within a second', async () => {
  [first, second] = await Promise.all([listen(maya), listen(maya)]); const sent = Date.now(), key = crypto.randomUUID(), event = { type: 'event', title: 'Dinner', starts: `${day}T19:00:00Z`, ends: `${day}T21:00:00Z`, data: { location: 'The Oak' } };
  const { item } = await maya.ok('items.make', '/v2/items', { method: 'POST', body: event, headers: { 'idempotency-key': key } }); dinner = item; for (const x of [first, second]) { const took = await x.heard('the event', changed('items', 'me')) - sent; assert.ok(took < 1000, `${took} ms`); }
  assert.equal((await maya.ok('items.make', '/v2/items', { method: 'POST', body: event, headers: { 'idempotency-key': key } })).item.id, item.id, 'sent twice, made once'); assert.deepEqual((await titles(maya)).filter((t) => t === 'Dinner'), ['Dinner']);
  assert.deepEqual(await maya.no('/v2/items', { method: 'POST', body: event, headers: { origin: 'https://evil.example' } }), [403, 'not_allowed']); await assert.rejects(listen({ ...maya, headers: {} }), 'the stream isn’t for someone signed out');
});
test('a plan does nothing until it’s approved, and undoing it puts everything back', async () => {
  const steps = [{ id: 'a', do: 'create', say: 'Add a taxi', item: { type: 'task', title: 'Book a taxi', data: { due: day } } }, { id: 'b', do: 'change', say: 'Dinner at eight', target: dinner.id, patch: { version: dinner.version, title: 'Dinner at eight', starts: `${day}T20:00:00Z` } }];
  const { plan } = await maya.ok('plans.make', '/v2/plans', { method: 'POST', body: { title: 'A later dinner', steps } }), at = `/v2/plans/${plan.id}`; assert.equal(plan.state, 'proposed'); assert.deepEqual(await titles(maya), ['Dinner']);
  const { plan: did } = await maya.ok('plans.approve', `${at}/approve`, { method: 'POST', body: {} }); assert.equal(did.state, 'done'); assert.ok(did.results.every((r) => r.ok)); assert.deepEqual((await titles(maya)).sort(), ['Book a taxi', 'Dinner at eight']);
  assert.equal((await maya.ok('plans.undo', `${at}/undo`, { method: 'POST' })).plan.state, 'undone'); assert.deepEqual(await titles(maya), ['Dinner']); const { item } = await maya.ok('items.get', `/v2/items/${dinner.id}`); assert.equal(Date.parse(item.starts!), Date.parse(`${day}T19:00:00Z`)); dinner = item;
});
test('a space, someone invited to it, and something shared with them', { timeout: 60_000 }, async () => {
  const { space } = await maya.ok('spaces.make', '/v2/spaces', { method: 'POST', body: { name: 'Home', kind: 'household' } }); home = space.id;
  const { url } = await maya.ok('invite.make', '/v2/invites', { method: 'POST', body: { name: 'Tom', space: home, role: 'member' } }); tom = await joined(url, 'Tom'); toms = await listen(tom);
  assert.deepEqual((await tom.ok('spaces.list', '/v2/spaces')).spaces.find((x) => x.id === home)?.members.map((m) => m.name), ['Maya', 'Tom']); assert.deepEqual(await tom.no(`/v2/items/${dinner.id}`), [404, 'not_found'], 'not shared yet'); assert.deepEqual(await titles(tom), []);
  const { item } = await maya.ok('items.change', `/v2/items/${dinner.id}`, { method: 'PATCH', body: { version: dinner.version, space: home } }); await toms.heard('what’s shared', changed('items', home)); assert.deepEqual(await titles(tom), ['Dinner']);
  const theirs = await tom.ok('items.change', `/v2/items/${dinner.id}`, { method: 'PATCH', body: { version: item.version, title: 'Dinner with Ada' } }); assert.deepEqual(await maya.no(`/v2/items/${dinner.id}`, { method: 'PATCH', body: { version: item.version, title: 'Dinner' } }), [409, 'changed_elsewhere']); dinner = theirs.item; assert.deepEqual(await titles(maya), ['Dinner with Ada']);
});
test('someone removed from a space can’t see it, change it or hear about it', async () => {
  assert.deepEqual(await tom.no(`/v2/spaces/${home}/members/${maya.account}`, { method: 'DELETE' }), [403, 'not_allowed']); await maya.ok('spaces.leave', `/v2/spaces/${home}/members/${tom.account}`, { method: 'DELETE' });
  assert.deepEqual(await titles(tom), []); assert.deepEqual(await tom.no(`/v2/items/${dinner.id}`), [404, 'not_found']); assert.deepEqual(await tom.no(`/v2/items/${dinner.id}`, { method: 'PATCH', body: { version: dinner.version, title: 'Mine' } }), [404, 'not_found']); assert.ok(!(await tom.ok('spaces.list', '/v2/spaces')).spaces.some((x) => x.id === home));
  await wait(300); const heard = toms.notes.length, mine = second.notes.length; dinner = (await maya.ok('items.change', `/v2/items/${dinner.id}`, { method: 'PATCH', body: { version: dinner.version, title: 'Dinner for two' } })).item; await until('Maya’s own screen hearing', async () => second.notes.length > mine); await wait(300); assert.equal(toms.notes.length, heard, 'nothing more is said to him');
});
test('a token does what it was made for and nothing else, and stops when it’s ended', async () => {
  assert.deepEqual(await tom.no('/v2/tokens', { method: 'POST', body: { name: 'x', scopes: ['everything'] } }), [400, 'bad_request']); token = await maya.ok('token.make', '/v2/tokens', { method: 'POST', body: { name: 'My script', scopes: ['day:read', 'plans:write'], days: 1 } }); const script = caller({ authorization: `Bearer ${token.token}` });
  assert.deepEqual(await titles(script), ['Dinner for two']); for (const [path, o] of [['/v2/items', undefined], ['/v2/items', { method: 'POST', body: { type: 'task', title: 'x', data: {} } }], ['/v2/spaces', undefined], ['/v2/me/export', undefined], ['/v2/tokens', { method: 'POST', body: { name: 'x', scopes: ['day:read'] } }], ['/v2/me', { method: 'DELETE', body: { sure: 'delete my account' } }]] as [string, Asked?][]) { const [status, code] = await script.no(path, o); assert.equal(status, 403, `${o?.method ?? 'GET'} ${path}: ${status} ${code}`); }
  await assert.rejects(listen(script), 'nor listen');
  const { plan } = await script.ok('plans.make', '/v2/plans', { method: 'POST', body: { title: 'From a script', steps: [{ id: 'a', do: 'create', say: 'Add milk', item: { type: 'task', title: 'Milk', data: {} } }] } }); assert.equal((await script.no(`/v2/plans/${plan.id}/approve`, { method: 'POST', body: {} }))[0], 403, 'it can ask, and not say yes');
  const { access } = await maya.ok('access.list', '/v2/access'); assert.deepEqual(access.find((a: z.infer<typeof Access>) => a.id === token.id)?.scopes, ['day:read', 'plans:write']);
});
test('an assistant is offered the tools it was let in for, and uses one', async () => {
  const script = caller({ authorization: `Bearer ${token.token}` }); let id = 0; const rpc = async <T>(c: Caller, method: string, params?: object) => { const r = await c.ask('/mcp', { method: 'POST', body: { jsonrpc: '2.0', id: ++id, method, params } }); return { status: r.status, body: await r.json() as { result: T } }; };
  const { body } = await rpc<{ tools: { name: string; inputSchema: { type: string } }[] }>(script, 'tools/list'); assert.deepEqual(body.result.tools.map((t) => t.name).sort(), ['add_event', 'add_note', 'add_task', 'ask_people', 'change_item', 'check_change', 'draft_message', 'find_better_time', 'find_free_time', 'finish_job', 'how_to', 'keep_plan', 'list_changes', 'plan_times', 'propose_plan', 'read_day', 'read_likes', 'remove_item', 'settle_vote', 'start_job', 'suggest_job', 'suggest_like', 'undo_change', 'withdraw_change']); assert.ok(body.result.tools.every((t) => t.inputSchema.type === 'object'));
  const used = await rpc<{ isError?: boolean; content: { text: string }[] }>(script, 'tools/call', { name: 'read_day', arguments: { from: day } }); assert.ok(!used.body.result.isError); assert.match(JSON.stringify(used.body.result), /Dinner for two/); assert.equal((await rpc(maya, 'tools/list')).status, 401, 'a cookie is no way in');
  await maya.ok('access.end', `/v2/access/${token.id}`, { method: 'DELETE' }); assert.deepEqual(await script.no(today), [401, 'signed_out']); assert.equal((await rpc(script, 'tools/list')).status, 401);
});
test('a connection brings its events in, stops when it’s paused, and carries on after', { timeout: 60_000 }, async () => {
  const add = '/v2/connections/calendar-link/start', state = async (id: string) => (await maya.ok('connections.list', '/v2/connections')).connections.find((c: z.infer<typeof Connection>) => c.id === id)!; assert.equal((await state('calendar-link')).state, 'off');
  for (const url of ['https://127.0.0.1/x.ics', 'http://club.example/fixtures.ics', 'https://localhost/x.ics']) assert.deepEqual(await maya.no(add, { method: 'POST', body: { fields: { url } } }), [422, 'cannot'], url);
  const got = await maya.ok('connections.start', add, { method: 'POST', body: { fields: { url: 'https://club.example/fixtures.ics' } } }), at = `/v2/connections/${got.id}`; assert.equal(got.state, 'on'); await until('its event on the day', async () => (await titles(maya)).includes('Quiz night')); await until('it’s settled', async () => (await state(got.id!)).state === 'on'); assert.equal((await state('calendar-link')).state, 'off', 'and there’s room for another');
  assert.equal((await maya.ok('connections.set', at, { method: 'PATCH', body: { paused: true } })).connection.state, 'paused'); fixtures = ['Quiz night', 'Darts']; const had = reads; await maya.ask(at, { method: 'PATCH', body: { sync: true } }); await maya.ok('me.get', '/v2/me'); await wait(1500); assert.equal(reads, had, 'nothing is read while it’s paused'); assert.deepEqual((await titles(maya)).sort(), ['Dinner for two', 'Quiz night']);
  await maya.ok('connections.set', at, { method: 'PATCH', body: { paused: false } }); await until('what it missed', async () => (await titles(maya)).includes('Darts')); assert.ok((await maya.ok('connections.log', `${at}/log`)).log.some((l) => l.did === 'paused'));
});
test('everything held about someone comes out in one file, and then none of it is left', { timeout: 60_000 }, async () => {
  const r = await maya.ask('/v2/me/export'); assert.equal(r.status, 200); assert.match(r.headers.get('content-disposition') ?? '', /^attachment; filename="inflite-/); const text = await r.text(), x = JSON.parse(text) as Record<string, unknown>; assert.deepEqual(Object.keys(x), ['inflite', 'made', 'account', 'items', 'mail', 'chats', 'connections']);
  for (const w of ['Maya', 'Dinner for two', 'Quiz night', 'Home', 'calendar-link']) assert.ok(text.includes(w), w); assert.ok(!text.includes(token.token)); assert.ok(!text.includes(maya.headers.cookie!.split('=')[1]!));
  assert.deepEqual(await maya.no('/v2/me', { method: 'DELETE', body: { sure: 'yes' } }), [400, 'bad_request']); await maya.ok('me.delete', '/v2/me', { method: 'DELETE', body: { sure: 'delete my account', now: true } }); assert.deepEqual(await maya.no('/v2/me'), [401, 'signed_out']); for (const x of [first, second]) { await x.heard('it’s signed out', (n) => n.t === 'signed-out'); await until('its stream ending', async () => x.ended()); } assert.ok(!toms.ended());
  // (a file kept for a while, and an item's ref, may outlast it; nothing that says who or what may)
  for (const name of ['identity', 'core', 'mail', 'chat', 'live'] as const) {
    const db = await s.db(name), { results } = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE '%_fts%' AND name <> 'd1_migrations'").all<{ name: string }>(); assert.ok(results.length);
    await until(`${name} has nothing of hers`, async () => { const found = (await Promise.all(results.map(async (t) => JSON.stringify((await db.prepare(`SELECT * FROM "${t.name}"`).all()).results).includes(maya.account) ? t.name : ''))).filter(Boolean); return !found.length || (console.error(name, found), false); }, 5000);
  }
  assert.equal((await tom.ok('me.get', '/v2/me')).name, 'Tom', 'and nobody else’s went with it');
});
