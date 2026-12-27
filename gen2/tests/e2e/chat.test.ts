// People, one person, and Chat, in a real browser against the six real Workers and the household in scene.ts. Chats need the
// first generation beside them, so those are only run when it's told where one is:
//   GEN1_STATE=/tmp/gen1 GEN1_PORT=9300 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/chat.test.ts
import { after, before, describe, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { live, meet, ready, sync, tell, until } from './chatting.ts'; import { outside, scene, type Scene } from './scene.ts'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts';

const folder = process.env.GEN1_STATE, out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'chat-')); after(() => { if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
let b: Browser; before(async () => { b = await launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }); }); after(async () => { await b?.close(); });
const at = async (p: Page, path: string) => { await p.evaluate((x) => hands.router.go(x), path); await still(p); }, press = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' }).click(), pick = async (p: Page, menu: string, item: string) => { await press(p, menu); await p.getByRole('menuitem', { name: item }).click(); };
/** Opens what can be done with a message, with the keyboard: pressing it is the same, but for a link in it. */
const act = async (p: Page, words: string) => { const b = p.getByRole('button', { name: `What you can do with “${words}` }); await b.focus(); await p.keyboard.press('Enter'); };
/** A receipt, not the words of a sheet that's still open. */
const says = (p: Page, text: string | RegExp) => p.locator('[aria-live] .i-toast').getByText(text).waitFor();

describe('people, with no first generation beside them', () => {
  let s: Stack, c: Scene, p: Page; before(async () => { s = await stack({ entry: 'tests/e2e/chat-hands.ts', outside }); c = await scene(s, b, { open: ['maya', 'ada'] }); p = c.maya.device.page; for (const x of [c.maya, c.ada]) x.device.context.setDefaultTimeout(8000); }, { timeout: 120_000 }); after(async () => { await s?.stop(); });
  const main = () => p.locator('#main'), pane = () => p.locator('#pane');
  test('mail, what’s shared, birthdays and everyone are there, and it says chats can’t be reached', { timeout: 60_000 }, async () => {
    await at(p, '/people'); await main().getByText('Chats can’t be reached').waitFor(); assert.deepEqual(await main().getByRole('heading', { level: 2 }).allTextContents(), ['Shared with you', 'Birthdays soon', 'Everyone']);
    const line = main().locator('.i-li', { hasText: 'Alder Dental' }).first(); assert.match((await line.textContent())!, /Mail/); assert.equal(await main().locator('.i-ls').last().getByRole('link', { name: 'Tom Reyes' }).count(), 1, 'everyone once'); assert.equal(await p.getByRole('menuitem', { name: 'A chat' }).count(), 0);
    assert.deepEqual(await look(p, 'people-alone', out, { long: true }), []);
  });
  test('looking someone up finds people and mail, and says when there’s nothing', { timeout: 40_000 }, async () => {
    await at(p, '/people'); await press(p, 'Find someone or something said'); const box = main().getByRole('searchbox'); await box.fill('rey'); await main().getByRole('link', { name: 'Tom Reyes' }).first().waitFor(); await box.fill('alder'); await main().getByText('In your mail').waitFor();
    assert.deepEqual(await look(p, 'people-search', out), []); await box.fill('zzyzx'); await main().getByText('Nothing matches “zzyzx”').waitFor(); await press(p, 'Stop looking'); await main().getByText('Everyone', { exact: true }).waitFor();
  });
  test('one person’s page: reaching them, plans, what’s shared, and their birthday', { timeout: 60_000 }, async () => {
    await at(p, `/people/${c.ids.tomPerson}`); await pane().getByRole('heading', { name: 'Tom Reyes' }).waitFor(); assert.equal(await pane().getByRole('link', { name: 'Call Tom Reyes' }).getAttribute('href'), 'tel:07700900123'); assert.equal(await pane().getByRole('link', { name: 'Mail', exact: true }).first().getAttribute('href'), '/mail/new?to=tom%40reyes.example');
    const heads = await pane().getByRole('heading', { level: 2 }).allTextContents(); for (const h of ['Coming up with Tom', 'Shared with Tom', 'How to reach them']) assert.ok(heads.includes(h), `${h}: ${heads}`); await pane().getByText('14 February', { exact: false }).waitFor(); assert.equal(await pane().getByRole('link', { name: 'Chat', exact: true }).count(), 0, 'no way into a chat that isn’t there');
    assert.deepEqual(await look(p, 'person', out, { long: true }), []);
  });
  test('someone added, changed, joined to another record of them, and put back', { timeout: 60_000 }, async () => {
    await at(p, '/people'); await pick(p, 'Start something', 'Someone new'); const sheet = p.getByRole('dialog'); await sheet.getByLabel('Name', { exact: true }).fill('Nana Joan'); await sheet.getByRole('button', { name: 'Add', exact: true }).click(); await pane().getByRole('heading', { name: 'Nana Joan' }).waitFor(); await pane().getByText('There’s only Nana’s name here so far', { exact: false }).waitFor();
    await pick(p, 'More', 'They’re also someone else here'); await sheet.getByLabel('Find them').fill('nan'); await sheet.getByRole('button', { name: 'Nan', exact: true }).click(); await sheet.getByRole('button', { name: 'They’re the same person' }).click(); await says(p, 'are one person now');
    await pane().getByText('0118 496 0000').first().waitFor(); const names = async () => (await c.maya.ok('people.list', '/v2/people')).people.map((x) => x.name).filter((n) => /^Nan/.test(n)); assert.equal((await names()).length, 1); await p.locator('.i-toast').getByRole('button', { name: 'Undo' }).click(); await until('they’re two again', async () => (await names()).length === 2); await main().getByRole('link', { name: 'Nan', exact: true }).first().waitFor();
  });
  test('a guest sees who they share with and isn’t offered mail', { timeout: 40_000 }, async () => {
    const a = c.ada.device.page; await at(a, '/people'); await a.locator('#main').getByRole('link', { name: 'Maya Okafor' }).first().waitFor(); await a.getByRole('button', { name: 'Start something' }).click(); assert.deepEqual(await a.getByRole('menuitem').allTextContents(), ['Someone new']); await a.keyboard.press('Escape'); assert.deepEqual(c.ada.device.errors, []);
  });
  test('with no connection it’s all still there', { timeout: 40_000 }, async () => {
    await at(p, '/people'); await c.maya.device.context.setOffline(true); await p.getByText('You’re offline', { exact: false }).first().waitFor(); await at(p, `/people/${c.ids.tomPerson}`); await pane().getByRole('heading', { name: 'Tom Reyes' }).waitFor(); await main().getByRole('link', { name: 'Nan', exact: true }).first().waitFor(); await c.maya.device.context.setOffline(false); assert.deepEqual(c.maya.device.errors, []);
  });
});

describe('chats, with a real first generation beside it', { skip: folder ? false : 'GEN1_STATE isn’t set' }, () => {
  let s: Stack, c: Scene, m: Page, t: Page, a: Page, tom = '', maya = '', ada = ''; const pane = (p: Page) => p.locator('#pane');
  before(async () => {
    // (chats as they are until everybody's have moved: nothing moves here)
    s = await stack({ entry: 'tests/e2e/chat-hands.ts', outside, gen1: folder, vars: { live: { MOVES: '' } } }); c = await scene(s, b, { context: { permissions: ['microphone', 'clipboard-read', 'clipboard-write'] } }); [m, t, a] = [c.maya, c.tom, c.ada].map((x) => { x.device.context.setDefaultTimeout(10_000); return x.device.page; }) as [Page, Page, Page];
  }, { timeout: 150_000 }); after(async () => { await s?.stop(); });

  test('asking someone from their page, and their yes', { timeout: 60_000 }, async () => {
    await Promise.all([m, t, a].map(ready)); await at(m, `/people/${c.ids.tomPerson}`); await press(m, 'Ask to chat'); await says(m, 'Asked. You can chat once Tom says yes.');
    await at(t, '/people'); await until('Tom hears of it', async () => { await sync(t); return t.getByText('Someone wants to chat').isVisible(); }); await press(t, 'Chat with Maya Okafor'); await says(t, 'You and Maya Okafor can chat now');
    [tom, maya] = await Promise.all([t, m].map((p) => p.evaluate(() => chats.mine.value!.id))) as [string, string]; ({ to: ada } = await meet({ page: m }, { page: a, account: c.ada.account })); await sync(m); await pane(m).getByRole('link', { name: 'Chat', exact: true }).first().waitFor();
  });
  test('a message is typed, sent at once, and read', { timeout: 60_000 }, async () => {
    await at(m, `/people/chat/${tom}`); await pane(m).getByText('Nothing’s been said yet').waitFor(); await pane(m).getByLabel('Message Tom').fill('Did you find the lamp oil?\nhttps://shop.example/oil <b>not bold</b>'); await m.keyboard.press('Enter');
    await pane(m).getByText('Did you find the lamp oil?', { exact: false }).waitFor(); assert.equal(await pane(m).locator('.i-msg b').count(), 0, 'what someone writes is only ever text'); const link = pane(m).getByRole('link', { name: 'https://shop.example/oil' }); assert.match((await link.getAttribute('rel'))!, /noopener/);
    await at(t, '/people'); const line = t.locator('#main .i-li', { hasText: 'Did you find the lamp oil?' }); await until('it’s in Tom’s list', async () => { await sync(t); return line.isVisible(); }); assert.match((await line.textContent())!, /Unread: 1/); assert.match((await t.locator('.i-title p').textContent())!, /waiting for you/);
    await at(t, `/people/chat/${maya}`); await pane(t).getByText('Did you find the lamp oil?', { exact: false }).waitFor(); await until('Maya sees that it’s read', async () => { await sync(m); return pane(m).getByText(/\d\d:\d\d, read/).first().isVisible(); }); assert.equal(await t.evaluate(() => chats.unread.value), 0);
  });
  test('an answer to one message, a mark on it, and copying', { timeout: 60_000 }, async () => {
    await act(t, 'Did you find'); await press(t, 'Answer'); await t.keyboard.type('Yes, on the shelf'); await t.keyboard.press('Enter'); await pane(t).getByText('Yes, on the shelf').waitFor(); await act(t, 'Did you find'); await press(t, 'Love'); await pane(t).getByText('Love, you too', { exact: false }).waitFor();
    const quote = pane(m).locator('.i-msg', { hasText: 'Yes, on the shelf' }); await until('Maya has both', async () => { await sync(m); return await quote.isVisible() && pane(m).locator('.i-chat-marks').first().isVisible(); }); assert.match((await quote.textContent())!, /You.*Did you find the lamp oil/); await act(m, 'Yes, on'); await press(m, 'Copy'); await says(m, 'Copied'); assert.equal(await m.evaluate(() => navigator.clipboard.readText()), 'Yes, on the shelf');
  });
  /** While `go` is done, its client is already looking, and will be told how things were before it. */
  const already = async (x: Page, go: () => Promise<void>) => { const ctx = x.context(); let one = true; const began = new Promise<void>((ok) => { void ctx.route(/pigeon\/sync/, async (r) => { if (!one) return r.continue(); one = false; const was = await r.fetch(); ok(); await new Promise((w) => setTimeout(w, 1500)); await r.fulfill({ response: was }).catch(() => {}); }).then(() => x.evaluate(() => { void chats.ask('sync', {}); })); }); await began; await go(); };
  test('a photo is seen once, one to keep stays, and a recording can be played', { timeout: 90_000 }, async () => {
    const file = Buffer.from(await m.evaluate(async () => { const c = new OffscreenCanvas(320, 240), x = c.getContext('2d')!; x.fillStyle = '#7ab'; x.fillRect(0, 0, 320, 240); x.fillStyle = '#486'; x.fillRect(0, 150, 320, 90); return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())]; }));
    const send = async (name: string) => { await press(m, 'Send something else'); const [chooser] = await Promise.all([m.waitForEvent('filechooser'), press(m, name)]); await chooser.setFiles({ name: 'hill.png', mimeType: 'image/png', buffer: file }); };
    await send('Photo, seen once'); await pane(m).getByText('Photo, to see once').waitFor(); await send('Photo to keep'); await pane(m).getByRole('button', { name: 'Photo from You: see it larger' }).waitFor(); await press(m, 'Send something else'); await press(m, 'Record'); await m.getByText('Recording, 0:01').waitFor(); await press(m, 'Send it'); await pane(m).getByLabel('Recording from You').waitFor();
    const one = pane(t).getByRole('button', { name: 'See the photo from Maya Okafor, once' }); await until('Tom has them', async () => { await sync(t); return one.isVisible(); }); await pane(t).getByRole('button', { name: 'Photo from Maya Okafor: see it larger' }).waitFor(); await already(t, () => one.click()); const seen = t.getByRole('dialog').getByRole('img'); await seen.waitFor(); assert.ok(await seen.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth > 0))); await t.keyboard.press('Escape');
    await pane(t).getByText('A photo you’ve seen').waitFor({ timeout: 4000 }); await t.context().unrouteAll(); assert.ok(await pane(t).getByLabel('Recording from Maya Okafor').evaluate((e: HTMLAudioElement) => new Promise((ok) => { if (e.readyState) ok(true); e.onloadedmetadata = () => ok(true); e.onerror = () => ok(false); })));
  });
  test('a pigeon says when it lands, and not what it carries', { timeout: 60_000 }, async () => {
    await live(m, 'Reading', 51.45, -.97); await live(t, 'Lisbon', 38.72, -9.14); await sync(m); await sync(t); const { id } = await tell(t, maya, 'Sealed with wax', { way: 'pigeon' }); await until('it’s seen coming', async () => { await sync(m); return pane(m).getByText(/pigeon is on its way\. It lands .*at \d\d:\d\d/).isVisible(); }); assert.equal(await m.getByText('Sealed with wax').count(), 0);
    await pane(t).getByText(/By pigeon, lands/).waitFor(); await act(t, 'Sealed with wax'); await press(t, 'Take it back'); await says(t, 'Taken back'); await until('it’s gone', async () => { await sync(t); return !await t.evaluate((x) => chats.ask<{ msgs: { id: string; recalled: boolean }[] }>('open', chats.rows.value![0]!.id).then((c) => c.msgs.some((y) => y.id === x && !y.recalled)), id); });
    await tell(t, maya, 'Another one', { way: 'pigeon' }); await sync(m);
  });
  test('a draft is there after going away, and in the next visit', { timeout: 60_000 }, async () => {
    await at(m, `/people/chat/${tom}`); await pane(m).getByLabel('Message Tom').fill('Half a thought'); await at(m, '/people'); await at(m, `/people/chat/${tom}`); assert.equal(await pane(m).getByLabel('Message Tom').inputValue(), 'Half a thought');
    await m.reload(); await ready(m); await still(m); assert.equal(await pane(m).getByLabel('Message Tom').inputValue(), 'Half a thought', 'the chat opens again by itself, with nothing to unlock'); await pane(m).getByLabel('Message Tom').fill('');
  });
  test('what’s being typed is there when InFlite is opened again that moment, and one that can’t be kept stops it', { timeout: 60_000 }, async () => {
    const box = pane(m).getByLabel('Message Tom'), same = () => m.evaluate(() => !!(globalThis as { same?: boolean }).same); await at(m, `/people/chat/${tom}`); await m.evaluate(() => { (globalThis as { same?: boolean }).same = true; });
    // (longer than a draft can be, so the end of it is only here)
    await box.fill('a'.repeat(4001)); await m.evaluate(() => hands.data.afresh()); await says(m, /^What you’ve typed here isn’t saved/); assert.ok(await same());
    await box.fill('Half a thought more'); await m.evaluate(() => { void hands.data.afresh(); }); await m.waitForFunction(() => !(globalThis as { same?: boolean }).same && globalThis.hands?.data.state.value === 'in'); await ready(m); await still(m); assert.equal(await box.inputValue(), 'Half a thought more'); await box.fill('');
  });
  test('with no connection it can be read, and what’s written waits and then goes', { timeout: 60_000 }, async () => {
    await c.maya.device.context.setOffline(true); await pane(m).getByLabel('Message Tom').fill('From the tunnel'); await m.keyboard.press('Enter'); await pane(m).getByText('Waiting to send').waitFor(); await pane(m).getByText('Yes, on the shelf').first().waitFor();
    // (it comes back, but the message is refused: that's said, and it's kept to try again)
    const ctx = c.maya.device.context; await ctx.route(/pigeon\/messages/, (r) => r.request().method() === 'POST' ? r.fulfill({ status: 400, json: { error: 'No' } }) : r.continue()); await ctx.setOffline(false); await until('it’s refused', async () => { await sync(m).catch(() => {}); return pane(m).getByText('Not sent', { exact: true }).isVisible(); }); await ctx.unrouteAll(); await press(m, 'Try again');
    await until('it goes', async () => { await sync(m); return m.evaluate(() => chats.outgoing.value.length === 0); }); await until('Tom has it', async () => { await sync(t); return t.evaluate(() => chats.rows.value![0]!.line === 'From the tunnel'); });
  });
  test('a group, its names and its people', { timeout: 90_000 }, async () => {
    await at(m, '/people'); await pick(m, 'Start something', 'A group'); const sheet = m.getByRole('dialog'); await sheet.getByLabel('What’s it called?').fill('Ride club'); await sheet.getByRole('checkbox', { name: 'Tom Reyes' }).check(); await sheet.getByRole('checkbox', { name: 'Ada Lind' }).check(); await press(m, 'Start it'); await pane(m).getByRole('heading', { name: 'Ride club' }).waitFor(); await pane(m).getByText(/^You, (Tom and Ada|Ada and Tom)$/).waitFor();
    const id = await m.evaluate(() => chats.groups.value[0]!.id); await until('Tom’s in it', async () => { await sync(t); return t.evaluate(() => chats.groups.value.length); }); for (const x of ['Sunday at 8 or 9?', 'The long way round', 'Bring lights']) await tell(t, id, x); await until('Ada’s in it', async () => { await sync(a); return a.evaluate(() => chats.groups.value.length); }); await tell(a, id, 'Nine, please'); await until('Maya reads them', async () => { await sync(m); return pane(m).getByText('Nine, please').isVisible(); }); assert.deepEqual(await pane(m).locator('.i-chat-who').allTextContents(), ['Tom Reyes', 'Ada Lind']);
    await pick(m, 'More about this chat', 'Change its name'); await sheet.getByLabel('What’s it called?').fill('Sunday riders'); await press(m, 'Save'); await pane(m).getByRole('heading', { name: 'Sunday riders' }).waitFor(); await pick(m, 'More about this chat', 'People in it'); await sheet.getByText('You', { exact: true }).waitFor(); assert.equal(await sheet.locator('.i-li').count(), 3); await m.keyboard.press('Escape'); assert.deepEqual(await look(m, 'group', out), []);
    await a.evaluate((x) => chats.ask('meta', 'group-leave', { id: x }), id); await until('someone who’s left is still said to have been there', async () => { await sync(m); return pane(m).getByText('Someone who’s left').first().isVisible(); });
  });
  test('beside the list a chat’s only shown: it isn’t read until it’s opened, and then it opens at the newest', { timeout: 90_000 }, async () => {
    await m.setViewportSize({ width: 1366, height: 700 }); await at(m, '/library'); await tell(t, maya, 'I’m nearly there'); await tell(t, maya, 'Is the gate shut?'); await sync(m); await at(m, '/people'); const side = m.locator('#beside'); await side.getByText('Is the gate shut?', { exact: true }).waitFor(); await side.getByText(/^The newest of \d+$/).waitFor(); assert.equal(await side.locator('.i-msg').count(), 1, 'one message, not several run together'); await m.waitForTimeout(1500); await sync(m); await sync(t);
    assert.ok(await m.evaluate(() => chats.unread.value) > 0); assert.equal(await m.evaluate(() => location.pathname), '/people'); await at(t, `/people/chat/${maya}`); assert.equal(await pane(t).locator('.i-msg', { hasText: 'Is the gate shut?' }).getByText(/, read$/).count(), 0, 'Tom isn’t told it’s been read');
    await side.getByRole('link', { name: 'Read and answer' }).click(); await m.waitForURL(`**/people/chat/${tom}`); await pane(m).getByLabel('Message Tom').waitFor(); await until('it’s read', async () => { await sync(m); return await m.evaluate(() => chats.unread.value) === 0; });
    const foot = () => pane(m).evaluate((e) => Math.round(e.scrollHeight - e.scrollTop - e.clientHeight)); await until('the newest is in sight', async () => await foot() < 4); for (const [width, height] of [[390, 844], [1366, 700], [820, 900], [1366, 700]] as const) { await m.setViewportSize({ width, height }); await m.waitForTimeout(400); assert.ok(await foot() < 4, `${width}: ${await foot()}`); }
    for (let i = 0; i < 3; i++) { await at(m, '/people'); await at(m, `/people/chat/${tom}`); await m.waitForTimeout(300); assert.ok(await foot() < 4, `again: ${await foot()}`); }
  });
  test('how it all looks', { timeout: 120_000 }, async () => {
    await tell(t, maya, 'Shall I bring dessert?'); await tell(a, maya, 'See you Sunday').catch(() => {}); await sync(m); await at(m, '/people'); assert.deepEqual(await look(m, 'people', out, { long: true }), []); await at(m, `/people/chat/${tom}`); assert.deepEqual(await look(m, 'chat', out), []); await act(m, 'Yes, on'); await press(m, 'Send something else'); assert.deepEqual(await look(m, 'chat-open', out), []); await at(m, `/people/${c.ids.tomPerson}`); assert.deepEqual(await look(m, 'person-chat', out, { long: true }), []);
    await at(m, '/people'); await pick(m, 'Start something', 'A chat'); await m.getByRole('dialog').getByRole('link', { name: 'Tom Reyes' }).waitFor(); assert.deepEqual(await look(m, 'chat-new', out), []); await m.keyboard.press('Escape');
  });
  test('the numbers that show it’s them, and a key that’s changed', { timeout: 90_000 }, async () => {
    await at(m, `/people/chat/${tom}`); await pick(m, 'More about this chat', 'Check it’s them'); const digits = m.getByRole('dialog').getByText(/^(\d{5} ){11}\d{5}$/); await digits.waitFor(); const theirs = await t.evaluate((id) => chats.ask<{ digits: string }>('safety', id), maya); assert.equal((await digits.textContent())!.replaceAll(' ', ''), theirs.digits, 'both see the same'); assert.deepEqual(await look(m, 'chat-safety', out), []); await press(m, 'They match'); await says(m, 'Checked. It’s Tom');
    // (as if Tom had started again: the key this device trusted is another one)
    await m.evaluate(async (id) => { const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('inflight', 1); r.onsuccess = () => ok(r.result); }), me = chats.mine.value!.id, s = db.transaction('kv', 'readwrite').objectStore('kv'); await new Promise<void>((ok) => { const g = s.get(`pins:${me}`); g.onsuccess = () => { const v = g.result as Record<string, unknown>; v[id] = `${String(v[id]).slice(0, -4)}AAAA`; s.put(v, `pins:${me}`).onsuccess = () => ok(); }; }); db.close(); }, tom);
    await m.reload(); await still(m); await pane(m).getByText('Tom’s key has changed', { exact: false }).waitFor(); assert.equal(await pane(m).getByLabel('Message Tom').count(), 0, 'nothing can be sent until it’s checked'); assert.deepEqual(await look(m, 'chat-key', out), []); await press(m, 'Check it’s them'); await press(m, 'They match'); await pane(m).getByLabel('Message Tom').waitFor();
  });
  test('blocked, let back, and a chat that’s ended', { timeout: 60_000 }, async () => {
    await pick(m, 'More about this chat', 'Block Tom'); await already(m, () => press(m, 'Block')); await says(m, 'Tom is blocked'); await at(m, `/people/chat/${tom}`); await pane(m).getByText('You can’t chat with them now').waitFor({ timeout: 4000 }); await m.context().unrouteAll(); await at(m, '/people'); await pick(m, 'Start something', 'A chat'); await press(m, 'Unblock Tom Reyes'); await m.getByRole('button', { name: 'Unblock Tom Reyes' }).waitFor({ state: 'detached' }); await m.keyboard.press('Escape');
  });
  test('signing out leaves nothing of them here', { timeout: 40_000 }, async () => {
    const left = await a.evaluate(async () => { await hands.session.signOut(true); await new Promise((r) => setTimeout(r, 500)); return { names: (await indexedDB.databases()).map((d) => d.name), rows: chats.rows.value, live: chats.live.value }; }); assert.deepEqual([left.names.includes('inflight'), left.rows, left.live], [false, null, false]); for (const x of [c.maya, c.tom, c.ada]) assert.deepEqual(x.device.errors, []);
  });
});

describe('someone who’s chatted in the first generation for years', { skip: folder ? false : 'GEN1_STATE isn’t set' }, () => {
  const g = folder ? gen1Of(folder) : null!; let s: Stack, d: Device, p: Page; const main = () => p.locator('#main');
  before(async () => { s = await stack({ entry: 'tests/e2e/chat-hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id }, live: { MOVES: '' } } }); d = await device(b, s); d.context.setDefaultTimeout(10_000); p = d.page; await d.context.addCookies([{ name: 'account', value: await signInThere(g), url: s.url }]); await p.evaluate(() => hands.session.carryOn()); await p.evaluate(() => hands.session.addPasskey()); }, { timeout: 120_000 }); after(async () => { await d?.context.close(); await s?.stop(); });
  test('a key is made, then the old password brings what they’d said', { timeout: 60_000 }, async () => {
    await at(p, '/people'); await main().getByText('Chats need your account key').waitFor(); assert.deepEqual(await look(p, 'people-unset', out), []); await press(p, 'Make my key'); const code = p.getByRole('dialog', { name: 'Write this down' }); await Promise.race([code.waitFor(), main().getByText('Bring your old messages').waitFor()]); if (await code.isVisible()) { await code.getByLabel('I’ve kept it somewhere safe').check(); await press(p, 'Done'); }
    await main().getByText('Bring your old messages').waitFor(); await main().getByRole('button', { name: 'Bring them' }).click(); const box = p.getByRole('dialog').getByLabel('Your old password'); await box.fill('not-the-password-at-all'); await box.press('Enter'); await p.getByRole('dialog').getByText('isn’t the password', { exact: false }).waitFor(); await box.fill(g.admin.password); await box.press('Enter');
    await ready(p); await main().getByRole('link', { name: 'Max Member' }).first().waitFor(); await p.getByRole('dialog').waitFor({ state: 'detached' }); assert.equal(await main().getByText('Bring your old messages').count(), 0); assert.deepEqual(d.errors, []);
  });
});
