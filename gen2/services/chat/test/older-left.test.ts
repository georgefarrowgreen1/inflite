// Whose chats are here: everyone's have moved, and theirs were counted.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { Standing, stillThere } from '@inflite/contract'; import { testDb } from '@inflite/server/testing.ts'; import { olderViews } from '../src/older-left.ts';

/** Chat's own tables, or until it's in this release the two that are read here, as it has them. */
const migrations = fileURLToPath(new URL('../migrations', import.meta.url)), its = existsSync(migrations) && readdirSync(migrations).some((f) => f.endsWith('.sql'));
async function world() {
  const db = testDb(its ? migrations : undefined); if (!its) await db.exec("CREATE TABLE facts (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID; INSERT INTO facts (k, v) VALUES ('home', 'gen1'); CREATE TABLE moved (account TEXT PRIMARY KEY, state TEXT NOT NULL CHECK (state IN ('new', 'copying', 'checked', 'failed')), \"at\" INTEGER NOT NULL) WITHOUT ROWID;");
  return { home: (v: string) => db.prepare("UPDATE facts SET v = ? WHERE k = 'home'").bind(v).run(), moved: (account: string, state: string) => db.prepare('INSERT OR REPLACE INTO moved (account, state, "at") VALUES (?, ?, 1)').bind(account, state).run(), asked: async (...accounts: string[]) => (await olderViews['chat.stands']({ env: { DB: db }, body: { accounts } } as never)).rows as Standing[] };
}
test('nobody’s chats are here until chats are, though theirs were counted', async () => { const w = await world(); await w.moved('acc_ada', 'checked'); assert.deepEqual(await w.asked('acc_ada'), []); await w.home('here'); assert.deepEqual(await w.asked('acc_ada'), [Standing.parse({ account: 'acc_ada', part: 'chat', is: 'here' })]); await w.home('gen1'); assert.deepEqual(await w.asked('acc_ada'), [], 'and not once they’ve gone back'); });
test('once they are, whoever wasn’t counted, or nobody mentioned, is still there', async () => {
  const w = await world(); await w.home('here'); await w.moved('acc_ada', 'checked'); await w.moved('acc_tom', 'checked'); for (const state of ['new', 'copying', 'failed']) { await w.moved('acc_maya', state); assert.deepEqual((await w.asked('acc_ada', 'acc_maya', 'acc_nobody')).map((r) => r.account), ['acc_ada'], state); }
  const all = ['acc_ada', 'acc_maya', 'acc_nobody']; assert.equal(stillThere(all, await w.asked(...all)).find((p) => p.part === 'chat')!.n, 2);
});
