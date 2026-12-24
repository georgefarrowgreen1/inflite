// Moving everyone's chats when some of them come late, or never: somebody whose account there is gone, somebody brought who's never opened InFlite 2,
// somebody who first comes months after, and whoever goes on writing in the older Chat. Nobody's message is lost, and nobody holds the rest up who can't be waited for.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor } from '@inflite/contract'; import { testActor, tester } from '@inflite/server/testing.ts';
import * as chat from '../../../tools/older/chat.mjs'; import { older } from '../../../tools/older/index.mjs';
import { DAY, HOUR, MIN, type Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { bring, KEEPS_ON } from '../src/move/bring.ts';
import { chatsFor, peopleFor, saidFor } from '../src/store.ts'; import { ADA, all, MAYA, NOW, TOM, world } from './fakes.ts';

type Who = 'maya' | 'tom' | 'ada'; const TRIO: Who[] = ['maya', 'tom', 'ada'], acc = (w: Who) => `acc_${w}`;
interface Msg { id: string; from: string; sent: number; land: number; text?: string; instant?: boolean; read?: Record<string, number>; to?: string[] }
interface Link { a: string; b: string; is: string }
/** The older Chat with a month of talk in it, and nobody here yet. `only`: these are all the friends there are, and there's no group. */
async function moving(only?: [string, string][]) {
  const clock = { at: NOW }, g = older({ chat }, { key: 'a-key-for-tests-only-0123456789abcdef', now: () => clock.at }); await g.order({ area: 'chat', do: 'fill' }); const s = g.state('chat');
  for (const [k, l] of s.list<Msg[]>('said/')) s.put(k, l.slice(k.startsWith('said/g') ? -14 : -24)); if (only) { s.put('groups', []); s.put('links', only.map(([a, b]) => ({ a, b, is: 'ok' }))); }
  const w = await world({ home: 'gen1', people: [] }), env = { ...w.env, GEN1: g } as unknown as Env, actors = Object.fromEntries(await Promise.all(TRIO.map(async (x) => [x, testActor({ account: acc(x), name: x, via: 'system', role: x === 'maya' ? 'owner' : 'member', gen1: await g.as(x) })] as const))) as Record<Who, Actor>;
  const api = tester('chat', handlers, env), at = async <T>(f: () => Promise<T>): Promise<T> => { mock.timers.enable({ apis: ['Date'], now: clock.at }); try { return await f(); } finally { mock.timers.reset(); } }, once = (who: Who, actor = actors[who]) => bring(env, actor, () => clock.at);
  const run = async (who: Who, actor?: Actor) => { for (let i = 0; i < 60; i++) { const r = await once(who, actor); if (r.next !== null && r.next <= clock.at) continue; return r; } throw new Error('it never finished'); };
  /** InFlite 2 opened, as its app does it each time. */
  const opens = (who: Who) => at(() => api.ok({ ...actors[who], via: 'session' }, 'chat.start')), here = (o: object = {}) => at(() => api.call(actors.maya, 'chat.home', { body: { home: 'here', may: 'all', ...o } })), missing = async () => (await at(() => api.ok(actors.maya, 'chat.moving'))).everyone!.missing;
  const gone = (who: Who): Actor => { const { gen1: _, ...a } = actors[who]; return { ...a, gen1gone: true } as Actor; };
  return { ...w, env, g, s, clock, actors, at, api, once, run, opens, here, missing, gone, put: (k: string, ...m: Msg[]) => s.put(`said/${k}`, [...s.get<Msg[]>(`said/${k}`) ?? [], ...m]), comes: async (...who: Who[]) => { for (const x of who) { await opens(x); await run(x); } } };
}
type World = Awaited<ReturnType<typeof moving>>;
const one = (from: string, when: number, o: Partial<Msg> = {}): Msg => ({ id: crypto.randomUUID(), from, sent: when, land: when, instant: true, text: 'And another thing', ...o }), has = async (w: World, who: string, m: Msg) => (await saidFor(w.DB, who, 's.id = ?2', [`msg_${m.id}`])).length;
const oldOf = async (w: World, handle: string) => (await all<{ account: string }>(w.DB, 'SELECT account FROM people WHERE handle = ?1', handle))[0]!.account;

/* ---- who holds everyone up ---- */
test('somebody whose account there is gone since has nothing left to bring, and holds nobody up', async () => {
  const w = await moving([['maya', 'tom']]); await w.comes('maya', 'tom'); const n = (await all(w.DB, 'SELECT 1 FROM said')).length; assert.ok(n);
  w.clock.at += 2 * DAY; const r = await w.run('tom', w.gone('tom')); assert.equal(r.state, 'checked'); assert.equal(r.next, w.clock.at + DAY); const m = await w.at(() => w.api.ok(w.gone('tom'), 'chat.moving')); assert.equal(m.trouble, undefined); assert.ok(m.here!.messages, 'what had come is still counted');
  assert.equal((await all(w.DB, 'SELECT 1 FROM said')).length, n); await w.run('maya'); assert.deepEqual(await w.missing(), []); assert.ok((await w.here()).ok);
});
test('gone before all of it had come, what came is theirs and that’s all of it', async () => {
  const w = await moving([['maya', 'tom']]); await w.comes('maya', 'tom'); await w.DB.prepare("UPDATE moved SET state = 'copying' WHERE account = ?1").bind(TOM).run(); assert.equal((await w.run('tom', w.gone('tom'))).state, 'checked'); assert.deepEqual(await w.missing(), []);
});
test('not known there just now is another thing: it says to sign in, and waits', async () => {
  const w = await moving([['maya', 'tom']]); await w.comes('maya', 'tom'); const { gen1: _, ...out } = w.actors.tom; w.clock.at += 2 * DAY; await w.run('maya'); await w.once('tom', out as Actor); assert.match((await w.at(() => w.api.ok(w.actors.tom, 'chat.moving'))).trouble!, /sign in again/); assert.deepEqual((await w.missing()).map((x) => x.toLowerCase()), ['tom']);
});
test('a chat that’s over, however lately anything was said in it, isn’t one to wait for', async () => {
  const w = await moving([['maya', 'tom'], ['maya', 'four']]); w.put('u four maya', one('four', NOW - DAY)); await w.comes('maya', 'tom'); assert.equal((await w.missing()).length, 1); const four = await oldOf(w, 'four');
  w.s.put('links', w.s.get<Link[]>('links')!.filter((l) => l.b !== 'four')); w.clock.at += 10 * MIN; await w.run('maya'); assert.ok((await all(w.DB, 'SELECT c.ended FROM chats c JOIN members m ON m.chat = c.id WHERE m.account = ?1', four))[0]!.ended); assert.deepEqual(await w.missing(), []); assert.ok((await w.here()).ok);
});
test('somebody whose chats were brought for them, and who’s never opened InFlite 2, is waited for: they’d never see an answer', async () => {
  const w = await moving([['maya', 'tom']]); await w.comes('maya'); await w.run('tom'); assert.deepEqual(await w.missing(), ['Tom']);
  const r = await w.here(); assert.ok(!r.ok); assert.equal(r.error.message, 'Tom hasn’t opened the new InFlite yet. What’s sent to them would wait 30 days, and no longer.'); await w.opens('tom'); assert.deepEqual(await w.missing(), []); assert.ok((await w.here()).ok);
});
test('moved all the same, whoever writes to them is told that they haven’t opened it, until they do', async () => {
  const w = await moving([['maya', 'tom'], ['maya', 'ada']]); await w.comes('maya', 'ada'); await w.run('tom'); assert.ok((await w.here({ anyway: true })).ok); const came = async () => Object.fromEntries((await peopleFor(w.DB, MAYA, [TOM, ADA])).map((p) => [p.account, p.came]));
  assert.deepEqual(await came(), { [TOM]: false, [ADA]: true }); const told = async () => (await all(w.DB, "SELECT 1 FROM feed WHERE account = ?1 AND kind = 'person' AND id = ?2", MAYA, TOM)).length; await w.DB.prepare('DELETE FROM feed').run(); await w.opens('tom'); assert.deepEqual(await came(), { [TOM]: true, [ADA]: true }); assert.equal(await told(), 1, 'and hears that they have');
  const seq = () => all(w.DB, 'SELECT seq, seen FROM people ORDER BY account'), was = await seq(); w.clock.at += DAY; await w.opens('tom'); assert.deepEqual(await seq(), was, 'which is said once');
});
test('somebody who never had an account there has come by being here', async () => {
  const w = await moving([['maya', 'tom']]); await w.DB.prepare("INSERT INTO people (account, name, made) VALUES ('acc_new', 'Noor', 1)").run(); assert.equal((await peopleFor(w.DB, MAYA, ['acc_new']))[0]!.came, true);
});

/* ---- long after ---- */
test('somebody who first comes months after everyone’s moved has all that’s still there, and what they’d turned off there is off', async () => {
  const w = await moving([['maya', 'tom'], ['tom', 'four']]); await w.comes('maya'); assert.ok((await w.here({ anyway: true })).ok); w.clock.at += KEEPS_ON + 5 * DAY; const m = one('four', w.clock.at - DAY); w.put('u four tom', m);
  await w.opens('tom'); const r = await w.run('tom'); assert.equal(r.state, 'checked'); assert.equal(await has(w, TOM, m), 1); assert.equal((await chatsFor(w.DB, TOM)).length, 2);
});
test('what somebody who’s never come goes on writing there is still brought, however long it’s been; once everyone has come it stops', async () => {
  const w = await moving([['maya', 'tom'], ['maya', 'four']]); await w.comes('maya', 'tom'); assert.ok((await w.here({ anyway: true })).ok); await w.run('maya'); await w.run('tom'); w.clock.at += KEEPS_ON + DAY; const m = one('four', w.clock.at - HOUR); w.put('u four maya', m);
  const r = await w.run('maya'); assert.equal(await has(w, MAYA, m), 1); assert.equal(r.next, w.clock.at + HOUR, 'less often than at first'); assert.equal((await w.once('tom')).next, null, 'everyone he talks with has come');
  // Someone who's come, and whom she'd never know hadn't: brought, and not opened.
  await w.DB.prepare("UPDATE people SET account = 'acc_four', seen = ?1 WHERE handle = 'four'").bind(w.clock.at).run(); await w.DB.prepare("UPDATE members SET account = 'acc_four' WHERE account LIKE 'old%'").run(); assert.equal((await w.once('maya')).next, null);
});
test('and somebody new, with no account there, isn’t looked for once it’s over', async () => {
  const w = await moving([['maya', 'tom']]); await w.comes('maya', 'tom'); assert.ok((await w.here()).ok); w.clock.at += KEEPS_ON + DAY; const noor = testActor({ account: 'acc_new', name: 'Noor', via: 'system' }); assert.equal((await bring(w.env, noor, () => w.clock.at)).state, 'checked'); assert.equal((await bring(w.env, noor, () => w.clock.at)).next, null);
});
