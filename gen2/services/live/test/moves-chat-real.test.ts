// Everyone's chats moved and taken back by live's clock, with the real Chat behind it, the older Chat's stand-in, and what the older InFlite tells people really turned off.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Call } from '@inflite/contract'; import { testActor, tester } from '@inflite/server/testing.ts';
import * as chat from '../../../tools/older/chat.mjs'; import { older } from '../../../tools/older/index.mjs';
import { handlers } from '../../chat/src/handlers.ts'; import { NOW, world as chats } from '../../chat/test/fakes.ts';
import { browser, world } from './stand.ts';
const MIN = 60e3, HOUR = 60 * MIN;
test('with the real Chat: copied, moved together, quiet there only for whoever’s told here, and all of it back', { timeout: 200_000 }, async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const w = await world({ at: new Date(NOW).toISOString() }), g = older({ chat }, { key: 'a-key-for-tests-only-0123456789abcdef', now: w.now }); await g.order({ area: 'chat', do: 'fill' }); const s = g.state('chat');
  for (const [k, l] of s.list<any[]>('said/')) s.put(k, l.slice(-24));
  const told: Record<string, any> = {}, there = (a: string) => told[a] ??= { chat: { on: 1, kinds: { messages: true, landed: false }, names: true, emails: { messages: true } } }; let who = '';
  const cw = await chats({ home: 'gen1', people: [] }), GEN1 = { fetch: async (r: Request | string, i?: RequestInit) => { const u = new URL(typeof r === 'string' ? r : r.url); if (!u.pathname.endsWith('/today/notify')) return (g as any).fetch(r, i); const auth = JSON.stringify([...new Headers(i?.headers ?? (r as Request).headers)].filter(([k]) => k === 'cookie' || k === 'authorization')), t = there(auth); if (i?.method === 'PATCH') { const b = JSON.parse(String(i.body)).chat; for (const k in t.chat.kinds) if (b[k] !== undefined) t.chat.kinds[k] = b[k]; if (b.email !== undefined) for (const k in t.chat.emails) t.chat.emails[k] = b.email; Object.assign(t.chat.emails, b.emails); } return Response.json(t); } };
  const env = { ...cw.env, GEN1 } as any, api = tester('chat', handlers, env); w.env.GEN1 = GEN1 as never; w.env.MOVES = 'chat:all';
  w.env.CHAT = { async call(c: Call) { mock.timers.setTime(Math.max(Date.now(), w.now())); return api.call(c.actor!, c.route as never, { params: c.params, query: c.query, body: c.body } as never); }, fetch: async () => { throw new Error(); } } as never;
  const A: Record<string, Actor> = {}; for (const x of ['maya', 'tom', 'ada'] as const) { A[x] = testActor({ account: `acc_${x}`, name: x, access: `ses_${x}`, role: x === 'maya' ? 'owner' : 'member', gen1: await g.as(x) } as never); w.actors[`acc_${x}`] = A[x]!; }
  await w.t.ok(A.tom!, 'push.on', { body: (await browser()).sub });
  for (const a of Object.values(A)) await w.t.ok({ ...a, via: 'system' }, 'live.sync'); await w.pass(5 * MIN);
  const list = async (x: string) => (await w.t.ok(A[x]!, 'moves.list')).moves.find((m) => m.id === 'chat')!;
  const r = await w.t.call(A.maya!, 'moves.start', { params: { id: 'chat' }, body: { step: 'switch' } }); const y = r.ok ? r : await w.t.call(A.maya!, 'moves.start', { params: { id: 'chat' }, body: { step: 'switch', anyway: true } }); assert.ok(y.ok, JSON.stringify(y)); await w.t.settled(); await w.pass(MIN);
  for (const x of ['maya', 'tom', 'ada']) { const m = await list(x); assert.deepEqual([m.state, m.parts[0]!.needs], ['moved', x === 'tom' ? undefined : 'notify']); }
  assert.equal(Object.values(told).filter((t) => !t.chat.kinds.messages && !t.chat.emails.messages).length, 1);
  await w.pass(HOUR); const b = await w.t.call(A.maya!, 'moves.back', { params: { id: 'chat' } }); assert.ok(b.ok, JSON.stringify(b)); await w.t.settled(); await w.pass(11 * MIN);
  for (const x of ['maya', 'tom', 'ada']) assert.equal((await list(x)).state, 'waiting', JSON.stringify(await list(x))); assert.deepEqual(Object.values(told).map((t) => [t.chat.kinds, t.chat.emails]).filter(([k]) => !k.messages), []);
  mock.timers.reset();
});
