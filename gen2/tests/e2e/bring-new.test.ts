// Somebody new, who joins InFlite 2 by a link once everything may be brought from the older one: an account's made for them there all the
// same, and while it holds nothing they never hear of it. With anything of theirs in it, they're offered it as anybody else is. All of
// InFlite 2 is real here, beside the stand-in. What each screen says is bring-all.test.ts's, and every way of asking is services/live/test/bring-nothing.test.ts's.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import * as diary from '../../tools/older/diary.mjs'; import * as files from '../../tools/older/files.mjs'; import * as fitness from '../../tools/older/fitness.mjs'; import type { Area } from '../../tools/older/index.mjs'; import * as weather from '../../tools/older/weather.mjs';
import { standIn, type StandIn } from './older.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

const CARD = 'Bring your things from the older InFlite', OLDER = /older InFlite/i; let s: Stack, b: Browser, g: StandIn;
before(async () => { g = await standIn({ diary, files, weather, fitness: fitness as unknown as Area }); g.state('diary').put('pace', 1e6); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, vars: { live: { MOVES: 'diary:ask,files:ask,photo:ask,weather:ask,fitness:ask' } } }), launch()]); }, { timeout: 150_000 });
after(async () => { await b?.close(); await s?.stop(); await g?.stop(); });

const known = async (account: string) => { const r = await (await s.db('live')).prepare("SELECT json_extract(was, '$.there') AS t FROM moves WHERE account = ?1 AND area = 'offer'").bind(account).first<string>('t'); return r ? JSON.parse(r) as { of: string[]; in?: string } : null; };
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 30_000): Promise<T> => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) { const x = await f(); if (x) return x; } throw new Error(`never happened: ${what}`); };
const list = (d: Device) => d.page.evaluate(() => hands.data.call('moves.list')), body = (d: Device) => d.page.locator('body').innerText();
async function comes(name: string): Promise<{ d: Device; account: string }> { const d = await device(b, s); d.page.setDefaultTimeout(20_000); const { account } = await join(d, await s.invite(), name); assert.equal(await (await s.db('identity')).prepare('SELECT gen1_made AS made FROM accounts WHERE id = ?1').bind(account).first('made'), 1); return { d, account }; }

test('somebody new, with nothing there, never hears of it; and with a file put there since, they’re offered it another day', { timeout: 100_000 }, async (t) => {
  const { d, account } = await comes('Hana'); t.after(() => d.close()); assert.deepEqual(await list(d), { moves: [] }, 'before it’s known'); assert.deepEqual((await until('it’s found that there’s nothing', () => known(account))), { of: ['diary', 'files', 'photo', 'weather', 'fitness'], next: (await known(account) as unknown as { next: number }).next }); assert.deepEqual(await list(d), { moves: [] });
  for (const at of ['/', '/settings', '/settings/rules', '/settings/notifications', '/settings/storage', '/settings/moved', '/settings/bring']) { await d.page.goto(at); await d.page.locator('.i-title, h1').first().waitFor(); await still(d.page); assert.doesNotMatch(await body(d), OLDER, at); }
  // (whoever it is there: the account that was made for them)
  const gen1 = (await (await s.db('identity')).prepare('SELECT gen1 FROM accounts WHERE id = ?1').bind(account).first<string>('gen1'))!; files.hands(g.state('files'), gen1).file('one', 'One.txt', 'text/plain', 'One.'); await (await s.db('live')).prepare("UPDATE moves SET was = json_set(was, '$.there.next', 0) WHERE account = ?1").bind(account).run();
  await until('it’s found', async () => { await d.page.goto('/'); await still(d.page); return (await known(account))?.in === 'files'; }, 90_000); await d.page.getByText(CARD).waitFor(); assert.deepEqual((await list(d)).offer?.show, true); assert.deepEqual(d.errors, []);
});
test('somebody whose account there was made for them and has things in it is offered them on Day, a moment after they come in', { timeout: 90_000 }, async (t) => {
  const { d, account } = await comes('Tom'); t.after(() => d.close()); await d.page.getByText(CARD).waitFor(); assert.ok((await known(account))?.in); assert.deepEqual((await list(d)).offer?.areas, ['diary', 'files', 'photo', 'weather', 'fitness']); await d.page.goto('/settings'); await d.page.getByRole('link', { name: /From the older InFlite/ }).waitFor(); assert.deepEqual(d.errors, []);
});
