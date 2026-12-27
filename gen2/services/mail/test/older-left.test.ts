// Whose mail is here, and what still arrives at the first one.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts'; import { world as mail } from './fakes.ts';

const DAY = 864e5, asks = (account: string, role: Actor['role'] = 'owner') => testActor({ account, role, via: 'system', access: '', fresh: false }), MAYA = asks('acc_maya'), US = asks('acc_inflite', 'member');
/** `acc_maya` is whose InFlite this is. */
async function world() {
  // (as mail has it from 2.3 on)
  const w = mail(), db = w.env.DB; if (!await db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'crossings'").first()) await db.exec("CREATE TABLE crossings (account TEXT NOT NULL, area TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('copying', 'copied', 'switching', 'on', 'going back', 'back')), started INTEGER NOT NULL, direct INTEGER, old INTEGER, PRIMARY KEY (account, area)) WITHOUT ROWID;");
  return { crossed: (state: string, direct: number | null = null, old: number | null = null, account = 'acc_maya') => db.prepare("INSERT OR REPLACE INTO crossings (account, area, state, started, direct, old) VALUES (?, 'mail', ?, 1, ?, ?)").bind(account, state, direct, old).run(),
    asked: async (as: Actor, ...accounts: string[]) => { const { rows, rest } = await w.t.ok(as, 'mail.stands', { body: { accounts } }); return { rows: rows.map((r) => `${r.account} ${r.part} ${r.is}`), rest }; } };
}
test('it’s one mailbox, for one person: theirs is here once it’s on, and nobody else had one', async () => {
  const w = await world(); assert.deepEqual((await w.asked(MAYA, 'acc_maya', 'acc_tom', 'acc_tom')).rows, ['acc_tom mail none']);
  for (const state of ['copying', 'copied', 'switching', 'going back', 'back']) { await w.crossed(state); assert.deepEqual(await w.asked(MAYA, 'acc_maya', 'acc_tom'), { rows: ['acc_tom mail none'], rest: [] }, state); }
  await w.crossed('on', Date.now()); assert.deepEqual((await w.asked(MAYA, 'acc_maya', 'acc_tom')).rows, ['acc_maya mail here', 'acc_tom mail none']);
});
test('asked as nobody in particular, it can’t say that somebody had nothing there', async () => {
  const w = await world(); assert.deepEqual((await w.asked(US, 'acc_maya', 'acc_tom')).rows, []); await w.crossed('on', 1); assert.deepEqual((await w.asked(US, 'acc_maya', 'acc_tom')).rows, ['acc_maya mail here']);
});
test('someone whose mail began to cross isn’t said to have had none, whoever runs this now', async () => { const w = await world(); await w.crossed('copying', null, null, 'acc_tom'); assert.deepEqual((await w.asked(MAYA, 'acc_tom', 'acc_ada')).rows, ['acc_ada mail none']); });
test('until a message has come straight here, new mail still goes there first', async () => {
  const w = await world(); await w.crossed('on'); assert.deepEqual((await w.asked(MAYA, 'acc_maya')).rest, [{ what: 'new-mail', n: 1, stops: 'shut', say: 'New mail still arrives at the older InFlite.' }]); assert.deepEqual((await w.asked(MAYA, 'acc_tom')).rest, [], 'and it’s only said of who was asked about');
});
test('and for thirty days after the last that came the old way', async () => {
  const w = await world(), now = Date.now(); await w.crossed('on', now - 60 * DAY, now - 29 * DAY); const { rows, rest } = await w.asked(MAYA, 'acc_maya'); assert.deepEqual(rows, ['acc_maya mail here'], 'their mail is here all the same');
  const day = new Date(now - 29 * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' }); assert.deepEqual(rest, [{ what: 'new-mail', n: 1, stops: 'shut', say: `New mail still arrived at the older InFlite on ${day}.` }]);
  await w.crossed('on', now - 60 * DAY, now - 31 * DAY); assert.deepEqual((await w.asked(MAYA, 'acc_maya')).rest, []); await w.crossed('on', now - DAY); assert.deepEqual((await w.asked(MAYA, 'acc_maya')).rest, []);
});
