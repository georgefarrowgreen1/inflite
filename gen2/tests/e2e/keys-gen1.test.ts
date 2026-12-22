// A new account key, and conversations: with a real first generation beside it, since that's where Chat is.
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/keys-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { meet, ready, sync, tell, until } from './chatting.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './chat-hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set';
let s: Stack, b: Browser, maya: Device, tom: Device; const who = { maya: '', tom: '' };
before(async () => { if (folder) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/chat-hands.ts', gen1: folder }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** (Chat's client starts again when who's signed in is looked at again, so a moment later is as good) */
const says = (p: Page, chat: string, text: string) => until(`“${text}” is sent`, () => tell(p, chat, text).then(() => true, () => false));
const said = (p: Page, chat: string, text: string) => until(`“${text}” is there`, async () => { await sync(p); return p.evaluate(async ([id, t]) => (await chats.ask<{ msgs: { text?: string }[] } | null>('open', id))?.msgs.some((m) => m.text === t), [chat, text] as const); });
test('Chat knows a friend’s key, so there’s nothing to compare; and after a new account key every conversation opens and goes on, and no friend is warned', { skip, timeout: 170_000 }, async () => {
  [maya, tom] = [await device(b, s), await device(b, s)]; who.maya = (await join(maya, await s.invite(), 'Maya')).account; who.tom = (await join(tom, await s.invite(), 'Tom')).account; const m = maya.page, t = tom.page; assert.equal(await m.evaluate(async (a) => (await hands.session.keyOf(a)).known, who.tom), false, 'before they’ve ever spoken');
  const { to, back } = await meet({ page: m }, { page: t, account: who.tom }); assert.equal(await m.evaluate(async (a) => (await hands.session.keyOf(a)).known, who.tom), true); await says(m, to, 'Before the new key'); await said(t, back, 'Before the new key');
  const code = await m.evaluate(async () => { const r = await hands.session.newKey(true); await r.save(); return r.code; }); assert.equal(await m.evaluate(async () => (await hands.data.call('keys.get')).epoch), 2); await says(m, to, 'After it'); await said(t, back, 'After it'); await says(t, back, 'Still you'); await said(m, to, 'Still you');
  for (const p of [m, t]) assert.deepEqual(await p.evaluate(() => chats.keywarn.value), { mine: false, friends: [] });
  // (somewhere new, with nothing but the new recovery key: what was said before opens there too)
  const d = await device(b, s, { path: '/signin' }); assert.equal(await d.page.evaluate(async (c) => (await hands.session.recoverWith(c)).key, code), 'open'); await ready(d.page); for (const x of ['Before the new key', 'After it', 'Still you']) await said(d.page, to, x);
  assert.equal(await t.evaluate(async (a) => (await hands.session.keyOf(a)).known, who.maya), false, 'her new key isn’t the one Chat has, which is said to be nothing worse'); await d.close(); assert.deepEqual([...maya.errors, ...tom.errors], []);
});
