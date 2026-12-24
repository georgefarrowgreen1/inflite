// Somebody who has only ever used the older InFlite, brought here from the real one, who comes for the first time once it's stopped and there's nothing to ask:
// their old password opens what's kept of their key, and Chat's is in it. Everything else about bringing people is in first.test.ts.
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/first-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { everyone, moved, type Everybody } from './older.ts'; import { PHONE, device, join } from './people.ts'; import { gen1Of, stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', real = folder ? gen1Of(folder) : undefined; let s: Stack, b: Browser, g: Everybody;
before(async () => { if (real) { g = await everyone(real); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, /* (what has come is written down by the test, so nothing goes by itself) */ vars: { live: { MOVES: '' } } }), launch()]); } }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); await g?.stop(); });

test('brought, and here for the first time when the older one’s gone: a code lets them in, and the password they had opens their old key', { skip, timeout: 150_000 }, async () => {
  const them = real!.member, db = await s.db('identity'), maya = await device(b, s), owner = (await join(maya, await s.invite(), 'Maya')).account, now = Date.now();
  // (what tools/older/accounts.mjs would have found, had it looked)
  await db.batch([db.prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(owner), db.prepare('INSERT INTO found (gen1, at) VALUES (?, ?)').bind(them.id, now), db.prepare("INSERT INTO settings (k, v, at) VALUES ('found_at', '', ?)").bind(now)]); await maya.page.reload(); await maya.page.waitForFunction(() => globalThis.hands?.data.me.value?.role === 'owner');
  assert.equal((await maya.page.evaluate(() => hands.data.confirmThen(() => hands.data.call('first.bring')))).brought, 1); const row = await db.prepare('SELECT id, email, password, waiting FROM accounts WHERE gen1 = ?').bind(them.id).first<{ id: string; email: string; password: number; waiting: number | null }>(); assert.deepEqual([row!.email, row!.password, !!row!.waiting], [them.email, 1, true]);

  // (everything's here, inflite.ai came a month ago and more, and nothing's been sent there since: so it can be stopped, and it's told so itself)
  await moved(s, owner, [], true); await moved(s, row!.id); await db.prepare("INSERT INTO settings (k, v, at) VALUES ('moved_at', '', ?)").bind(now - 40 * 864e5).run();
  assert.equal(await maya.page.evaluate(() => hands.data.confirmThen(() => hands.data.call('first.join', { body: { to: 'shut' } })).then((x) => x.join, (e: Error) => e.message)), 'shut');
  // (chats were only written down as moved, so nobody told her page: it would go on looking for the older one's)
  await maya.close(); g.shut = true; g.asked.length = 0; const d = await device(b, s, { ...PHONE, path: '/recover' }), q = d.page, press = (name: string | RegExp) => q.getByRole('button', { name, exact: typeof name === 'string' }).click(), title = (name: string | RegExp, ms = 15_000) => q.getByRole('heading', { level: 1, name }).waitFor({ timeout: ms }).catch(async () => { throw new Error(`It isn’t “${name}”. It says: ${(await q.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600)}`); });
  await press(/^An email to the address I used/); await q.getByLabel('Your email address').fill(them.email); await press('Send a code'); let code: string | undefined; for (const end = Date.now() + 20_000; !code; await new Promise((r) => setTimeout(r, 100))) { assert.ok(Date.now() < end, 'a code comes'); code = /\b(\d{6})\b/.exec((await s.sent()).filter((m) => [m.to].flat().includes(them.email)).at(-1)?.subject ?? '')?.[1]; }
  await q.getByLabel('Six-digit code').fill(code); await press('Go on'); await title(/^Welcome back/); await press('Make a passkey'); await title('Bring your old messages');
  await q.getByLabel('Your old password').fill(`${them.password}-not`); await press('Bring them'); await q.locator('[aria-invalid=true]').waitFor({ timeout: 60_000 }); await q.getByLabel('Your old password').fill(them.password); await press('Bring them'); await title('Choose a way back in', 60_000);
  assert.equal(await q.evaluate(() => hands.session.keyState.value), 'open'); assert.ok(await q.evaluate(async () => (await hands.data.call('keys.get')).sealed.some((x) => x.name === 'chat')), 'Chat’s key is theirs here'); assert.equal((await q.evaluate(() => hands.data.call('me.get'))).account, row!.id);
  assert.deepEqual(d.errors, []); assert.deepEqual(g.asked, [], 'and nothing was asked of it');
});
