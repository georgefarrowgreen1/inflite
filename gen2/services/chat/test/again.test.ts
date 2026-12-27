// Somebody closes their account here and comes back by the older sign-in, as the same person there: another account here, and the same older id.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import { testActor, tester } from '@inflite/server/testing.ts';
import * as chat from '../../../tools/older/chat.mjs'; import { older } from '../../../tools/older/index.mjs';
import { DAY, HOUR, type Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { bring } from '../src/move/bring.ts'; import { all, NOW, world } from './fakes.ts';

for (const lives of ['here', 'gen1'] as const) test(`closed and back as the same person there, with chats living ${lives === 'here' ? 'here' : 'there still'}: theirs come again, and everyone they talked with goes on`, { timeout: 120_000 }, async () => {
  const clock = { at: NOW }, g = older({ chat }, { key: 'a-key-for-tests-only-0123456789abcdef', now: () => clock.at }); await g.order({ area: 'chat', do: 'fill' }); const s = g.state('chat');
  for (const [k, l] of s.list<unknown[]>('said/')) s.put(k, l.slice(k.startsWith('said/g') ? -14 : -24));
  const w = await world({ home: 'gen1', people: [] }), env = { ...w.env, GEN1: g } as unknown as Env, api = tester('chat', handlers, env), who = async (x: string, account = `acc_${x}`) => testActor({ account, name: x, via: 'system', role: x === 'maya' ? 'owner' : 'member', gen1: await g.as(x) });
  const maya = await who('maya'), tom = await who('tom'), ada = await who('ada');
  const at = async <T>(f: () => Promise<T>): Promise<T> => { mock.timers.enable({ apis: ['Date'], now: clock.at }); try { return await f(); } finally { mock.timers.reset(); } };
  const run = async (a: typeof maya) => { let r = await bring(env, a, () => clock.at); for (let i = 0; i < 40 && r.next !== null && r.next <= clock.at; i++) r = await bring(env, a, () => clock.at); return r.state; };
  for (const a of [maya, tom, ada]) assert.equal(await run(a), 'checked');
  if (lives === 'here') { const r = await at(() => api.call(maya, 'chat.home', { body: { home: 'here', may: 'all', anyway: true } })); assert.ok(r.ok, JSON.stringify(r)); clock.at += HOUR; for (const a of [maya, tom, ada]) await run(a); }
  const hers = async (a: string) => (await all<{ id: string; n: number }>(w.DB, "SELECT c.id, (SELECT count(*) FROM wraps x JOIN said s ON s.id = x.msg WHERE s.chat = c.id AND x.account = ?1) AS n FROM chats c JOIN members m ON m.chat = c.id WHERE m.account = ?1 AND c.kind = 'pair' ORDER BY c.id", a)).filter((c) => c.n), were = await hers('acc_ada'); assert.ok(were.length);
  await at(() => api.ok(ada, 'chat.remove')); clock.at += HOUR; for (const a of [maya, tom]) assert.equal(await run(a), 'checked', 'with her gone');
  // (signing in again there ends the session before)
  const back = await who('ada', 'acc_ada2'); assert.equal(back.gen1!.id, ada.gen1!.id); clock.at += HOUR; assert.equal(await run(back), 'checked', 'her, back'); const are = await hers('acc_ada2'); assert.deepEqual(are.map((c) => c.id), were.map((c) => c.id), 'the same chats');
  for (let d = 0; d < 2; d++) { clock.at += DAY + HOUR; for (const a of [maya, tom, back]) assert.equal(await run(a), 'checked', `${a.name} after`); }
  assert.equal((await all(w.DB, "SELECT account FROM people WHERE gen1 = ?1", ada.gen1!.id)).length, 1);
});
test('several in one group have another key there at once, and nobody’s chats wait for it', { timeout: 120_000 }, async () => {
  const clock = { at: NOW }, g = older({ chat }, { key: 'a-key-for-tests-only-0123456789abcdef', now: () => clock.at }); await g.order({ area: 'chat', do: 'fill' });
  const w = await world({ home: 'gen1', people: [] }), env = { ...w.env, GEN1: g } as unknown as Env, api = tester('chat', handlers, env), maya = await testActor({ account: 'acc_maya', name: 'maya', via: 'system', role: 'owner', gen1: await g.as('maya') });
  const run = async () => { let r = await bring(env, maya, () => clock.at); for (let i = 0; i < 40 && r.next !== null && r.next <= clock.at; i++) r = await bring(env, maya, () => clock.at); return r.state; };
  assert.equal(await run(), 'checked'); mock.timers.enable({ apis: ['Date'], now: clock.at }); try { const r = await api.call(maya, 'chat.home', { body: { home: 'here', may: 'all', anyway: true } }); assert.ok(r.ok, JSON.stringify(r)); } finally { mock.timers.reset(); }
  // (each group has a list by now, and what's known here of those in one is a key they had before)
  await w.DB.prepare("UPDATE chats SET list = 4 WHERE kind = 'group'").run(); const others = (await all<{ account: string; chat: string }>(w.DB, "SELECT m.account, m.chat FROM members m JOIN people p ON p.account = m.account JOIN chats c ON c.id = m.chat WHERE c.name = 'Saturday walk' AND m.left IS NULL AND p.\"key\" IS NOT NULL AND substr(p.account, 1, 4) = 'old_' ORDER BY m.account")); assert.ok(others.length > 1);
  await w.DB.prepare("UPDATE people SET \"key\" = 'before' WHERE account IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(others.map((x) => x.account))).run();
  clock.at += HOUR; assert.equal(await run(), 'checked'); assert.equal((await all<{ list: number }>(w.DB, 'SELECT list FROM chats WHERE id = ?1', others[0]!.chat))[0]!.list, 4 + others.length);
  const said = (await all<{ note: string }>(w.DB, "SELECT note FROM said WHERE chat = ?1 AND note->>'is' = 'key' ORDER BY note->>'n'", others[0]!.chat)).map((r) => JSON.parse(r.note) as { n: number }); assert.deepEqual(said.map((x) => x.n), others.map((_x, i) => 5 + i)); assert.equal((await all(w.DB, "SELECT account FROM people WHERE \"key\" = 'before'")).length, 0);
});
