// What they have in the older InFlite coming here because it has to, with all of InFlite 2 real beside the stand-in for the older one: somebody with things there meets
// the one page and goes on, and all of it comes with nothing pressed; somebody new hears nothing of it; and everyone's chats change over by themselves, once the last
// person's are here and not before. What each page looks like, however it stands, is must.test.ts's.
import { after, before, describe, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import * as diary from '../../tools/older/diary.mjs'; import * as files from '../../tools/older/files.mjs'; import * as fitness from '../../tools/older/fitness.mjs'; import type { Area } from '../../tools/older/index.mjs'; import * as weather from '../../tools/older/weather.mjs';
import { standIn, type StandIn } from './older.ts'; import { olderBeside, type OlderBeside } from './older-chat.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './chat-move-hands.ts';

const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 60_000): Promise<T> => { let last: unknown; for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) { try { const x = await f(); if (x) return x; last = x; } catch (e) { last = e; } } throw new Error(`never happened: ${what} ${last instanceof Error ? last.message : ''}`); };
const list = (d: Device) => d.page.evaluate(() => hands.data.call('moves.list')), heading = (p: Page, name: string) => p.getByRole('heading', { name, exact: true }).first();
/** Live's clock comes round for one of theirs. */
const round = async (s: Stack, account: string, area: string) => { const o = await s.mf.getDurableObjectNamespace('ACCOUNT', 'live') as unknown as { idFromName(n: string): unknown; get(id: unknown): { run(a: string, op: string, args: unknown[]): Promise<unknown> } }; await o.get(o.idFromName(account)).run(account, 'stir', [area]); };

describe('everything but chats', () => {
  const FIVE = ['diary', 'files', 'photo', 'weather', 'fitness'], TITLE = /^Your things are/; let s: Stack, b: Browser, g: StandIn;
  before(async () => { g = await standIn({ diary, files, weather, fitness: fitness as unknown as Area }); g.state('diary').put('pace', 1e6); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, vars: { live: { MOVES: FIVE.map((a) => `${a}:must`).join() } } }), launch()]); }, { timeout: 100_000 });
  after(async () => { await b?.close(); await s?.stop(); await g?.stop(); });
  /** All of it's here. Files wait a minute at a time for training, so the clock's brought round for them. */
  const here = (account: string, but = '') => until('all of it’s here', async () => { await round(s, account, 'files'); const r = await rows(account); return new Set(r.map((x) => x.area)).size === FIVE.length && r.every((x) => x.state === 'moved' || x.part === but); });
  const rows = async (account: string) => (await (await s.db('live')).prepare("SELECT area, part, state FROM moves WHERE account = ?1 AND area <> 'offer' ORDER BY area, part").bind(account).all<{ area: string; part: string; state: string }>()).results;

  test('somebody new, with nothing there, comes straight in and never hears of it', { timeout: 90_000 }, async (t) => {
    const d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); const { account } = await join(d, await s.invite(), 'Hana'); await here(account);
    for (const at of ['/', '/settings', '/settings/moved', '/settings/bring', '/fitness', '/library', '/people']) { await d.page.goto(at); await d.page.locator('.i-title, h1').first().waitFor(); await still(d.page); assert.doesNotMatch(await d.page.locator('body').innerText(), /older InFlite/i, at); } assert.deepEqual(d.errors, []);
  });
  test('somebody with things there meets the page, goes on, and all of it comes by itself but reminders, which wait until a device can ring or they say to move without; then there’s no going back, nor a word of it', { timeout: 100_000 }, async (t) => {
    const d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); const { account } = await join(d, await s.invite(), 'Tom');
    // (he came from there, and isn't somebody new who had an account made for him: they never hear of it, must-new.test.ts)
    await (await s.db('identity')).prepare('UPDATE accounts SET gen1_made = 0 WHERE id = ?1').bind(account).run();
    await until('it’s to be told', async () => (await list(d)).must?.show); await d.page.goto('/library'); await d.page.getByRole('heading', { name: TITLE }).waitFor(); await d.page.getByRole('button', { name: 'Go on', exact: true }).click(); await heading(d.page, 'Library').waitFor(); assert.equal(new URL(d.page.url()).pathname, '/library');
    await here(account, 'gen1-reminders'); await d.page.goto('/'); const need = d.page.locator('.i-banner', { hasText: 'Turn on notifications, so your reminders can come here' }); await need.waitFor(); await need.getByRole('link', { name: 'Look' }).click(); await d.page.getByRole('button', { name: 'Move without them', exact: true }).click(); await here(account);
    const l = await until('InFlite knows that they went on', async () => { const l = await list(d); return !l.must?.show && l; }); assert.ok(l.moves.every((m) => m.state === 'moved' && !m.canGoBack));
    assert.match(await d.page.evaluate(() => hands.data.confirmThen(() => hands.data.call('moves.back', { params: { id: 'files' } })).then(() => 'it went back', (e: Error) => e.message)), /kept here now/);
    await d.page.goto('/settings/moved'); await d.page.getByText('Your files live here now').waitFor(); await still(d.page); assert.doesNotMatch(await d.page.locator('#pane').innerText(), /Go back|can go back|Stop moving/); await d.page.goto('/'); await d.page.locator('.i-title').first().waitFor(); await still(d.page); assert.equal(await d.page.getByRole('heading', { name: TITLE }).count(), 0); assert.equal(await d.page.getByText('Turn on notifications, so').count(), 0); assert.deepEqual(d.errors, []);
  });
});

describe('everyone’s chats', () => {
  let old: OlderBeside, s: Stack, b: Browser; const all: { name: string; d: Device; account: string }[] = [];
  before(async () => { old = await olderBeside(); old.shut.add('ada'); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/chat-move-hands.ts', gen1: old.folder, vars: { live: { MOVES: 'chat:must' } } }), launch()]); }, { timeout: 100_000 });
  after(async () => { for (const x of all) await x.d.close().catch(() => {}); await b?.close(); await s?.stop(); await old?.stop(); });
  const comesRound = async () => { for (const x of all) await round(s, x.account, 'chat'); };
  const how = async (d: Device) => (await list(d)).moves.find((m) => m.id === 'chat')!, home = (d: Device) => d.page.evaluate(() => moved.home.value);

  test('they move at one moment by themselves, once the last person’s are here and not before, and everybody’s open', { timeout: 200_000 }, async () => {
    for (const name of ['Maya', 'Tom', 'Ada']) { const d = await device(b, s), { account } = await join(d, await s.invite(), name); d.context.setDefaultTimeout(20_000); if (name !== 'Ada') await (await s.db('identity')).prepare('UPDATE accounts SET gen1_made = 0 WHERE id = ?1').bind(account).run(); all.push({ name, d, account }); } const [maya, tom, ada] = all as [typeof all[0], typeof all[0], typeof all[0]]; await (await s.db('identity')).prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(maya.account).run();
    // (Maya and Tom came from there. Ada joined by a link, and is waited for as anybody is, but never told)
    // (two of them talk to each other there. With a whole month of the older Chat there'd be people in it who never come, and then it's the owner's to say)
    old.g.state('chat').put('links', [{ a: 'maya', b: 'tom', is: 'ok' }]);
    const id = await tom.d.page.evaluate(() => olderWay.say('Maya', 'Is the gate still stuck', {})); assert.ok(id);
    for (const x of [maya, tom]) await until(`${x.name}’s are ready`, async () => { await comesRound(); return /ready/.test((await how(x.d)).parts[0]!.note ?? ''); }); for (let i = 0; i < 3; i++) await comesRound(); assert.deepEqual([await home(maya.d), await home(tom.d)], ['gen1', 'gen1'], 'Ada’s aren’t here'); assert.match((await how(tom.d)).parts[0]!.note!, /by themselves/);
    old.shut.delete('ada'); await until('they’ve moved', async () => { await comesRound(); return (await how(maya.d)).state === 'moved'; }, 90_000);
    for (const x of all) await x.d.page.waitForFunction(() => moved.home.value === 'here', undefined, { timeout: 60_000 }); for (const x of [maya, tom]) assert.equal((await how(x.d)).canGoBack, false, x.name); assert.equal(await how(ada.d), undefined, 'and somebody with none there hears nothing of it'); await until('what was said opens', () => maya.d.page.evaluate(async () => (await talk.search('gate still stuck')).length === 1));
    assert.match(await maya.d.page.evaluate(() => hands.data.confirmThen(() => hands.data.call('moves.back', { params: { id: 'chat' } })).then(() => 'they went back', (e: Error) => e.message)), /kept here now/);
  });
});
