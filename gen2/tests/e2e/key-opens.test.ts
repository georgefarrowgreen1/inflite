// What looks for someone's key, while something else opens it: a slow answer never shuts what has been opened since (app/src/session.ts, `lookForKey`).
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { device, join } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './chat-move-hands.ts';
let s: Stack, b: Browser; before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/chat-move-hands.ts' }), launch()]); }, { timeout: 90_000 }); after(async () => { await b?.close(); await s?.stop(); });
test('a key that’s opened while it was being looked for stays open, and chats open with it', { timeout: 90_000 }, async (t) => {
  const d = await device(b, s); t.after(() => d.close()); const p = d.page; await join(d, await s.invite(), 'Maya'); await (await s.db('chat')).prepare("UPDATE facts SET v = 'here' WHERE k = 'home'").run();
  // (this device's own copy has gone, so it takes the passkey, and what looks for it asks InFlite how it stands)
  await p.evaluate(() => hands.data.kept.set('device', undefined)); let let_go = () => {}, asked = () => {}; const held = new Promise<void>((ok) => { let_go = ok; }), began = new Promise<void>((ok) => { asked = ok; }); await p.reload(); await p.waitForFunction(() => !!globalThis.hands?.data.me.value);
  let first = true; await p.route(/\/v2\/keys$/, async (r) => { if (r.request().method() !== 'GET' || !first) return r.fallback(); first = false; const a = await r.fetch(); asked(); await held; await r.fulfill({ response: a }); });
  const looks = p.evaluate(() => hands.session.lookForKey()); /* (whichever looked first, this or the page itself, is the one that's kept waiting) */ await began; await p.evaluate(() => hands.session.openKey()); assert.equal(await p.evaluate(() => hands.session.keyState.value), 'open'); let_go(); await looks;
  const chats = await p.waitForFunction(() => moved.home.value === 'here' && talk.standing.value === 'ready', undefined, { timeout: 15_000 }).then(() => 'ready', () => p.evaluate(() => talk.standing.value)); assert.deepEqual([await p.evaluate(() => hands.session.keyState.value), chats], ['open', 'ready']);
});
