import test from 'node:test'; import assert from 'node:assert/strict';
import { routes, type RouteName, type RouteSpec } from '@inflite/contract';
import { addressOf, caller, CallFailed, factOf, newId } from '../src/call.ts'; import { table } from '../src/facts.ts'; import { packed } from '../src/table.ts'; import { live } from '../src/live.ts'; import { rest, until } from './core.ts';
const answers = (...all: (Response | Error)[]) => { const sent: { url: string; init: RequestInit & { headers: Record<string, string> } }[] = []; const reached: boolean[] = []; return { sent, reached, call: caller({ fetch: async (url, init) => { sent.push({ url, init: init as never }); const a = all.shift()!; if (a instanceof Error) throw a; return a; }, reached: (y) => { reached.push(y); } }) }; };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });

test('an address carries its parts, safely', () => {
  assert.equal(addressOf('items.get', { params: { id: 'itm_a/b' } }), '/v2/items/itm_a%2Fb'); assert.match(addressOf('day.get', { query: { from: '2026-12-21', to: undefined } }), /^\/v2\/day\?from=2026-12-21$/);
  assert.equal(factOf('day.get').service, 'core'); assert.throws(() => factOf('actor.resolve'), /No route/, 'a service’s own routes aren’t the browser’s');
});
test('every route is known here as the contract has it', () => {
  for (const [n, r] of Object.entries(routes) as [RouteName, RouteSpec][]) if (r.access !== 'internal' && r.path.startsWith('/v2/')) assert.deepEqual(factOf(n), { method: r.method, path: r.path, service: r.service, open: r.access === 'public', raw: r.raw }, n);
});
test('the list the browser carries says nothing twice, and one that couldn’t be read back the same is never built', () => {
  assert.ok(table.length < 11_000, `${table.length} letters`); assert.doesNotMatch(table, /v2|GET|POST/);
  for (const path of ['/v2/x:y', '/v2/a b', '/v2/a.', '/v2/+a']) assert.throws(() => packed([['x.y', { method: 'GET', path, service: 'core', open: false }]]), /x\.y/, path);
});
test('a dropped connection is tried again with the same key', async () => {
  const a = answers(new TypeError('gone'), json({ ok: true })); await a.call('journal.undo', { params: { id: 'jrn_1' } }); assert.equal(a.sent.length, 2); assert.ok(a.sent[0]!.init.headers['idempotency-key']); assert.equal(a.sent[0]!.init.headers['idempotency-key'], a.sent[1]!.init.headers['idempotency-key']); assert.deepEqual(a.reached, [true]);
});
test('whose page it is goes with what’s asked, as it was when it was asked, and nothing’s said while that’s nobody', async () => {
  let who: string | undefined = 'acc_ada'; const sent: Record<string, string>[] = [], call = caller({ who: () => who, fetch: async (_, init) => { sent.push(init.headers as Record<string, string>); if (sent.length === 1) { who = 'acc_tom'; throw new TypeError('gone'); } return json({ ok: true }); } });
  await call('journal.undo', { params: { id: 'jrn_1' } }); who = undefined; await call('me.get'); assert.deepEqual(sent.map((h) => h['x-account']), ['acc_ada', 'acc_ada', undefined], 'tried again, it’s still the first one’s');
});
test('no connection says so, and a sign-in is never sent twice', async () => {
  const a = answers(new TypeError(), new TypeError()); await assert.rejects(a.call('me.get'), (e: CallFailed) => e.code === 'offline'); assert.deepEqual(a.reached, [false]);
  const b = answers(new TypeError()); await assert.rejects(b.call('signin.finish', { body: {} as never }), (e: CallFailed) => e.code === 'offline'); assert.equal(b.sent.length, 1);
});
test('an error keeps what came with it, and one that isn’t ours never shows its own page', async () => {
  await assert.rejects(answers(json({ error: { code: 'changed_elsewhere', message: 'It changed.', current: 4 } }, 409)).call('me.get'), (e: CallFailed) => e.code === 'changed_elsewhere' && e.current === 4 && e.message === 'It changed.');
  await assert.rejects(answers(...[1, 2].map(() => new Response('<h1>Bad gateway</h1>', { status: 502 }))).call('me.get'), (e: CallFailed) => e.code === 'busy' && !/gateway/i.test(e.message));
  await assert.rejects(answers(new Response('<h1>Sign in to the wifi</h1>')).call('me.get'), (e: CallFailed) => e.code === 'offline');
});
test('an address that can’t be anything’s is of something that isn’t here, and only that is', async () => {
  const no = (code: string, field?: string) => answers(json({ error: { code, message: 'That request isn’t right.', field } }, 400)), codeOf = (p: Promise<unknown>) => p.then(() => 'fine', (e: CallFailed) => e.code), id = { params: { id: 'nope' } };
  assert.equal(await codeOf(no('bad_request', 'id').call('people.get', id)), 'not_found'); assert.equal(await codeOf(no('bad_request', 'on').call('people.get', id)), 'bad_request'); assert.equal(await codeOf(no('bad_request').call('people.get', id)), 'bad_request');
  assert.equal(await codeOf(no('cannot', 'id').call('people.get', id)), 'cannot'); assert.equal(await codeOf(no('bad_request', 'id').call('journal.undo', id)), 'bad_request', 'nor a change that was sent');
});
test('a read that went wrong there is asked once more by itself, a second or two later; a write never is', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const settle = async () => { for (let i = 0; i < 9; i++) await new Promise((r) => setImmediate(r)); }, wait = async (ms: number) => { await settle(); t.mock.timers.tick(ms); await settle(); }, no = (status: number) => status === 502 ? new Response('<h1>Bad gateway</h1>', { status }) : json({ error: { code: status === 500 ? 'broken' : 'busy' } }, status), codeOf = (p: Promise<unknown>) => p.then(() => 'fine', (e: CallFailed) => e.code);
  for (const status of [500, 502, 503]) { const a = answers(no(status), json({ name: 'Maya' })), got = codeOf(a.call('me.get')); await wait(999); assert.equal(a.sent.length, 1, `${status}: not at once`); await wait(1001); assert.equal(a.sent.length, 2); assert.equal(await got, 'fine'); assert.deepEqual(a.reached, [true]); }
  const twice = answers(no(503), no(503), json({})), got = codeOf(twice.call('me.get')); await wait(2000); assert.equal(await got, 'busy'); await wait(9000); assert.equal(twice.sent.length, 2, 'once');
  for (const [status, name] of [[500, 'journal.undo'], [503, 'journal.undo'], [404, 'me.get'], [409, 'me.get'], [429, 'me.get']] as const) { const a = answers(json({ error: { code: status === 429 ? 'slow_down' : 'broken' } }, status), json({})), got = codeOf(name === 'me.get' ? a.call(name) : a.call(name, { params: { id: 'jrn_1' } })); await wait(9000); assert.notEqual(await got, 'fine', `${status} ${name}`); assert.equal(a.sent.length, 1, `${status} ${name}`); }
});
test('but not one that was long in coming, and a service that couldn’t be reached for a moment is', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const settle = async () => { for (let i = 0; i < 9; i++) await new Promise((r) => setImmediate(r)); }, busy = () => json({ error: { code: 'busy', retry: 5 } }, 503);
  const a = answers(busy(), json({ me: 1 })), got = a.call('me.get'); await settle(); t.mock.timers.tick(2100); await got; assert.equal(a.sent.length, 2);
  let n = 0; const slow = caller({ fetch: async () => { n++; t.mock.timers.tick(20e3); return busy(); } }); await assert.rejects(slow('me.get'), { code: 'busy' }); assert.equal(n, 1);
});
test('and nor is a read whose answer is settled, or says how long to wait', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const settle = async () => { for (let i = 0; i < 9; i++) await new Promise((r) => setImmediate(r)); };
  for (const [status, error] of [[502, { code: 'source_signed_out' }], [502, { code: 'source_down' }], [503, { code: 'busy', retry: 30 }]] as const) { const a = answers(json({ error }, status), json({})); let got: CallFailed | undefined; a.call('me.get').catch((e: CallFailed) => { got = e; }); await settle(); assert.deepEqual([got?.code, a.sent.length], [error.code, 1]); }
});
test('ids are the contract’s, and don’t meet', () => { assert.match(newId('event'), /^[a-z]+_[0-9a-hjkmnp-tv-z]{20}$/); assert.equal(new Set(Array.from({ length: 500 }, () => newId('event'))).size, 500); });
test('an open stream means InFlite can be reached, even the first time', () => {
  const w: { onopen?: () => void; close(): void } = { close() {} }, said: string[] = [], l = live({ open: () => w as never, heard() {}, catchUp: () => { said.push('catch up'); }, opened: () => { said.push('open'); }, wanted: () => true });
  l.start(); w.onopen!(); assert.deepEqual(said, ['open', 'catch up'], 'and what changed before it was open is looked for'); l.stop();
});
test('the stream says what changed, and catches up after a gap', async (t) => {
  t.mock.method(Math, 'random', () => 0); const made: { onopen?: () => void; onmessage?: (e: { data: string }) => void; onclose?: () => void; close(): void; send(): void; readyState: number }[] = [], heard: unknown[] = []; let caught = 0, wanted = true;
  const l = live({ open: () => { const w = { close() {}, send() {}, readyState: 1 }; made.push(w); return w as never; }, heard: (n) => { heard.push(n); }, catchUp: () => { caught++; }, wanted: () => wanted });
  l.start(); l.start(); assert.equal(made.length, 1); made[0]!.onopen!(); assert.equal(caught, 1); made[0]!.onmessage!({ data: 'pong' }); made[0]!.onmessage!({ data: '{"t":"changed","kind":"items","space":"me"}' }); assert.equal(heard.length, 1);
  const typing = { t: 'typing', chat: 'cht_1', who: 'acc_tom', on: true }; made[0]!.onmessage!({ data: JSON.stringify(typing) }); assert.deepEqual([heard[1], caught], [typing, 1], 'someone typing is handed on, and nothing’s looked for');
  made[0]!.onclose!(); await until(() => made.length === 2); made[1]!.onopen!(); assert.equal(caught, 2, 'anything may have been missed'); l.stop(); wanted = false; l.start(); await rest(); assert.equal(made.length, 2);
});
test('a stream that never opens and never says so is given up on, what was missed is looked for, and it\'s tried again', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }); t.mock.method(Math, 'random', () => 1);
  type W = { onopen?: (() => void) | null; onmessage?: unknown; closed: boolean; close(): void; send(): void; readyState: number }; const made: W[] = []; let caught = 0, wanted = true;
  const l = live({ open: () => { const w: W = { closed: false, close() { w.closed = true; }, send() {}, readyState: 0 }; made.push(w); return w as never; }, heard() {}, catchUp: () => { caught++; }, wanted: () => wanted });
  l.start(); t.mock.timers.tick(9_999); assert.deepEqual([made.length, caught], [1, 0], 'a slow network has a while');
  t.mock.timers.tick(1); assert.deepEqual([made[0]!.closed, caught], [true, 1], 'let go, and looked for at once'); t.mock.timers.tick(1000); assert.equal(made.length, 2);
  // (longer each time, for a network that's only slow)
  t.mock.timers.tick(19_999); assert.equal(made[1]!.closed, false); t.mock.timers.tick(1); assert.deepEqual([made[1]!.closed, caught], [true, 1], 'after the first time it looks once a minute'); t.mock.timers.tick(2000); assert.equal(made.length, 3);
  // (one that opens in time is kept, and looks for itself)
  made[2]!.readyState = 1; made[2]!.onopen!(); assert.equal(caught, 2); t.mock.timers.tick(31_000); assert.deepEqual([made.length, made[2]!.closed, l.open], [3, false, true]);
  // (stopped while it's opening: nothing is tried again)
  l.stop(); l.start(); assert.equal(made.length, 4); l.stop(); wanted = false; t.mock.timers.tick(120_000); assert.deepEqual([made.length, caught], [4, 2]);
});
test('nothing’s sent down a line that’s closing: it’s given up on, and another’s opened', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }); t.mock.method(Math, 'random', () => 0); const made: { onopen?: () => void; close(): void; send(x: string): void; readyState: number }[] = [], sent: string[] = [];
  const l = live({ open: () => { const w = { close() {}, send: (x: string) => { sent.push(x); }, readyState: 1 }; made.push(w); return w as never; }, heard() {}, catchUp() {}, wanted: () => true });
  l.start(); made[0]!.onopen!(); t.mock.timers.tick(30e3); assert.deepEqual(sent, ['ping']); made[0]!.readyState = 2; t.mock.timers.tick(30e3); assert.equal(sent.length, 1); t.mock.timers.tick(1000); assert.equal(made.length, 2); l.stop();
});
/** A stream whose clock is the test's, and what it asks for. `answers`: whether a ping gets one. */
function told(t: import('node:test').TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1e12 }); t.mock.method(Math, 'random', () => 0); type W = { onopen?: (() => void) | null; onmessage?: ((e: { data: string }) => void) | null; closed: boolean; close(): void; send(x: string): void; readyState: number };
  const it = { made: [] as W[], answers: true, pings: 0, said: [] as string[], heard: [] as string[], wanted: true, tick: (ms: number) => { t.mock.timers.tick(ms); }, open: () => { const w = it.made.at(-1)!; w.readyState = 1; w.onopen!(); }, says: (data: string) => { it.made.at(-1)!.onmessage!({ data }); } };
  const l = live({ open: () => { const w: W = { closed: false, close() { w.closed = true; w.readyState = 3; }, send() { it.pings++; if (it.answers) queueMicrotask(() => { w.onmessage?.({ data: 'pong' }); }); }, readyState: 0 }; it.made.push(w); return w as never; }, heard: (n) => { it.heard.push(n.t); }, catchUp: (open) => { it.said.push(open ? 'open' : 'look'); }, wanted: () => it.wanted }); return Object.assign(it, { l });
}
test('a stream that’s open is hearing of changes for as long as something’s heard on it, and each has a number of its own', async (t) => {
  const s = told(t); assert.equal(s.l.alive(), 0); s.l.start(); assert.equal(s.l.alive(), 0, 'it’s only opening'); s.open(); const one = s.l.alive(); assert.ok(one); for (let i = 0; i < 6; i++) { s.tick(30e3); await Promise.resolve(); assert.equal(s.l.alive(), one, 'it answers every ping'); }
  s.answers = false; s.tick(39e3); assert.equal(s.l.alive(), one); s.tick(2e3); assert.equal(s.l.alive(), 0, 'nothing for forty seconds: nobody can say'); s.l.stop(); s.l.start(); s.open(); assert.ok(s.l.alive() > one); s.l.stop(); assert.equal(s.l.alive(), 0);
});
test('back at the page, a stream proves itself with an answer, and is taken to hear nothing until it has', async (t) => {
  const s = told(t); s.l.start(); s.open(); assert.deepEqual(s.said, ['open']); const one = s.l.alive(); s.answers = false; s.l.prove(); s.l.prove(); assert.deepEqual([s.pings, s.l.alive()], [1, 0]);
  // (what had come before it was away is handed on, and proves nothing)
  s.says('{"t":"changed","kind":"items","space":"me"}'); assert.deepEqual([s.heard, s.l.alive()], [['changed'], 0]); s.says('pong'); assert.deepEqual([s.l.alive(), s.said], [one, ['open', 'open']]); s.tick(5000); assert.equal(s.made.length, 1, 'it’s the same one'); s.l.stop();
});
test('and an answer to an earlier ping isn’t the one that’s waited for', (t) => {
  const s = told(t); s.answers = false; s.l.start(); s.open(); s.tick(30e3); assert.equal(s.pings, 1); s.l.prove(); s.says('pong'); assert.equal(s.l.alive(), 0); s.says('pong'); assert.ok(s.l.alive()); s.l.stop();
});
test('one that doesn’t answer in two seconds is let go of, and another’s opened at once', (t) => {
  const s = told(t); s.answers = false; s.l.start(); s.open(); s.l.prove(); s.tick(1999); assert.equal(s.made.length, 1); s.tick(1); assert.deepEqual([s.made.length, s.made[0]!.closed], [2, true]); s.open(); assert.ok(s.l.alive()); assert.deepEqual(s.said, ['open', 'open']); s.tick(5000); assert.equal(s.made.length, 2);
  // (there's none, or it's closing: one is opened. Nobody's looking: none is)
  s.made[1]!.readyState = 2; s.l.prove(); assert.equal(s.made.length, 3); s.l.stop(); s.l.prove(); assert.equal(s.made.length, 4); s.open(); s.l.prove(); s.wanted = false; s.tick(2000); assert.equal(s.made.length, 4); assert.equal(s.l.open, false);
});
test('how things stand, said while a stream is still to prove itself, is gone by once it has, and never if it doesn’t', async (t) => {
  const s = told(t); s.answers = false; s.l.start(); s.open(); s.l.prove(); s.says('{"t":"hello","at":"x"}'); s.says('{"t":"changed","kind":"items","space":"me"}'); assert.deepEqual([s.heard, s.l.alive()], [['changed'], 0]); s.says('pong'); assert.ok(s.l.alive()); assert.deepEqual(s.heard, ['changed', 'hello']); s.l.prove(); s.says('pong'); assert.deepEqual(s.heard, ['changed', 'hello'], 'once');
  s.l.prove(); s.says('{"t":"hello","at":"y"}'); s.tick(2000); assert.equal(s.made.length, 2); s.open(); s.l.prove(); s.says('pong'); assert.deepEqual(s.heard, ['changed', 'hello']); s.l.stop();
});
test('what comes after a long silence may be from before it: the stream has to prove itself first', async (t) => {
  const s = told(t); s.answers = false; s.l.start(); s.open(); t.mock.timers.setTime(1e12 + 60e3); s.pings = 0; s.says('{"t":"changed","kind":"mail","space":"me"}'); assert.deepEqual([s.heard, s.l.alive()], [['changed'], 0]); const owed = s.pings; for (let i = 0; i < owed + 3 && !s.l.alive(); i++) s.says('pong'); assert.ok(s.l.alive()); s.l.stop();
});
