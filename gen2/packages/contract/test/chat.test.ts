import { test } from 'node:test'; import assert from 'node:assert/strict'; import { z } from 'zod';
import { GROUP_MOST, KeptName, NoticeKind, Wraps, chatRoutes, keptMost, routes, statusRoutes, type RouteSpec } from '../src/index.ts';
const chat = Object.entries(routes).filter(([, r]) => r.service === 'chat') as [string, RouteSpec][], open = chat.filter(([, r]) => r.access !== 'internal');
const fields = (s: z.ZodType | undefined) => Object.keys((s ? z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' }) as { properties?: object } : {}).properties ?? {}), key = 'k'.repeat(87);

test('no address of Chat’s has a code, a handle, a name or anything said in it', () => {
  const may = new Set(['id', 'msg', 'file', 'account', 'hash', 'name', 'since', 'limit', 'before', 'after', 'once', 'cursor']);
  for (const [n, r] of chat) for (const f of [...r.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).concat(fields(r.params), fields(r.query))) { assert.ok(may.has(f), `${n}: ${f}`); if (f === 'name') assert.equal(n, 'chat.keep'); }
  // (the one `name` is what a kept thing is, never what anybody's called)
  assert.ok(KeptName.safeParse('keys').success && KeptName.safeParse('draft:cht_1').success && !KeptName.safeParse('Maya').success);
});
test('nothing of Chat’s is for a key, an app or an assistant, and only the owner’s two are the owner’s', () => {
  for (const [n, r] of chat) { assert.equal(r.scope, undefined, n); assert.equal(r.tool, undefined, n); assert.equal(r.guests, undefined, `${n}: guests chat too`); }
  assert.deepEqual(open.filter(([, r]) => r.access !== 'member').map(([n, r]) => `${n} ${r.access}`), ['chat.reports owner', 'chat.report.done owner']); assert.equal(Object.keys(chatRoutes).length + 1, chat.length, 'and chat.health');
});
test('each has the address and way of asking that no other has, and inside ones are only inside', () => {
  const said = Object.entries(routes).map(([, r]) => `${r.method} ${r.path.replace(/\{\w+\}/g, '{}')}`); assert.equal(new Set(said).size, said.length);
  for (const [n, r] of chat) assert.equal(r.path.startsWith('/internal/chat/'), r.access === 'internal', n);
});
test('a wrap for each person: one to fifty, by their id', () => {
  const some = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`acc_${i}`, 'box']));
  assert.ok(Wraps.safeParse(some(1)).success && Wraps.safeParse(some(GROUP_MOST)).success); assert.ok(!Wraps.safeParse({}).success && !Wraps.safeParse(some(GROUP_MOST + 1)).success); assert.ok(!Wraps.safeParse({ Maya: 'box' }).success && !Wraps.safeParse({ acc_1: 'b'.repeat(1601) }).success && !Wraps.safeParse({ acc_1: '' }).success); assert.ok(Wraps.safeParse({ acc_1: 'b'.repeat(1554) }).success, 'one with the second lock');
  assert.ok(Wraps.safeParse({ 'old_6f1c2d9e-0a1b-4c3d-8e5f-0123456789ab': 'box' }).success, 'and someone who hasn’t come across');
});
test('who to ask is said one way, and a mark is one thing or the other', () => {
  const ask = routes['chat.ask'].body, mark = routes['chat.mark'].body; assert.ok(ask.safeParse({ handle: 'maya' }).success); assert.ok(!ask.safeParse({}).success && !ask.safeParse({ handle: 'maya', account: 'acc_1' }).success);
  assert.deepEqual(mark.parse({ none: true }), { none: true }); assert.ok(mark.safeParse({ id: 'mrk_1', key, body: 'x', wraps: { acc_1: 'b' } }).success && !mark.safeParse({}).success);
});
test('a message of the most there may be fits what a request may hold, and so does what’s kept', () => {
  const wraps = Object.fromEntries(Array.from({ length: GROUP_MOST }, (_, i) => [`acc_${'x'.repeat(20)}${i}`, 'b'.repeat(120)])), say = { key, list: 3, body: 'b'.repeat(64_000), wraps, files: [], named: Object.keys(wraps) };
  assert.ok(routes['chat.say'].body.safeParse(say).success); assert.ok(JSON.stringify(say).length < 1024 * 1024 / 8);
  assert.equal(keptMost('list:cht_1'), 21846); assert.ok(keptMost('keys') > keptMost('draft:cht_1')); assert.ok(routes['chat.keep'].body.safeParse({ box: '', version: 1 }).success, 'put away');
});
test('the status page’s own table is no part of what the front door serves', () => {
  for (const [n, r] of Object.entries(statusRoutes) as [string, RouteSpec][]) { assert.equal(r.service, 'status', n); assert.ok(!r.path.startsWith('/v2/') && !r.path.startsWith('/internal/'), n); assert.ok(r.access === 'public' || r.access === 'owner', n); assert.ok(!Object.hasOwn(routes, n), n); if (r.access === 'owner') assert.match(r.path, /^\/owner\//, n); }
  assert.deepEqual(Object.entries(routes).filter(([, r]) => (r.service as string) === 'status').map(([n]) => n), ['status.owners', 'status.out']);
});
test('what’s told with a word from Chat, and what’s said of someone typing, get through to live', () => {
  const b = routes['live.tell'].body.parse({ touched: [{ space: 'acc_1', kind: 'chat', soon: { chat: 'cht_1', who: 'acc_2', typing: true } }], tell: [{ account: 'acc_1', title: 'Maya', body: 'Sent you a message', url: '/chats/cht_1', kind: 'chat', chat: 'cht_1' }] });
  assert.deepEqual(b.touched[0]!.soon, { chat: 'cht_1', who: 'acc_2', typing: true }); assert.equal(b.tell[0]!.chat, 'cht_1'); assert.ok(NoticeKind.options.includes('chat'));
});
