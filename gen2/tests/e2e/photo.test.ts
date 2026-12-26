// Someone's photo: chosen, moved about, saved and taken away, and everywhere it goes beside a name. In a real browser against the real Workers and the
// household in scene.ts. Where it's cut is known by its colours: the picture is four squares of them.
//
//   GEN1_STATE=/tmp/gen1 GEN1_PORT=9300 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/photo.test.ts     for the chats too
//   SHOTS=<folder> node --test tests/e2e/photo.test.ts     leaves the photographs there
import { after, before, describe, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import sharp from 'sharp'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { meet, ready, sync, tell, until } from './chatting.ts'; import { outside, scene, type Scene, type Someone } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './photo-hands.ts';

declare global { var sent: number[] | undefined }
let b: Browser; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'photo-')), folder = process.env.GEN1_STATE;
before(async () => { b = await launch(); }); after(async () => { await b?.close(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

/* ---- pictures ---- */
type Colour = 'red' | 'green' | 'blue' | 'gold'; const COLOURS: Record<Colour, [number, number, number]> = { red: [200, 30, 40], green: [30, 150, 60], blue: [30, 60, 200], gold: [230, 180, 30] };
/** Red, green, gold and blue from the top left round to the bottom left, as a phone would take it: with where, and any other way up it may say. */
async function squares(wide: number, high: number, held = 1): Promise<Buffer> {
  const half = (c: Colour, left: number, top: number) => ({ input: { create: { width: wide / 2, height: high / 2, channels: 3 as const, background: `rgb(${COLOURS[c].join()})` } }, left, top });
  return sharp({ create: { width: wide, height: high, channels: 3, background: 'white' } }).composite([half('red', 0, 0), half('green', wide / 2, 0), half('gold', wide / 2, high / 2), half('blue', 0, high / 2)]).withExif({ IFD0: { Make: 'A phone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '51/1 27/1 0/1' } }).withMetadata({ orientation: held }).jpeg({ quality: 92 }).toBuffer();
}
/** The colours of a photo's corners, from its top left round, each looked at well inside it. */
async function seen(jpeg: Buffer): Promise<Colour[]> {
  const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true }), n = info.width; assert.equal(info.height, n, 'it’s square');
  return [[.2, .2], [.8, .2], [.8, .8], [.2, .8]].map(([x, y]) => { const i = (Math.floor(y! * n) * n + Math.floor(x! * n)) * info.channels, at = [data[i]!, data[i + 1]!, data[i + 2]!], far = (c: Colour) => Math.hypot(...COLOURS[c].map((v, k) => v - at[k]!)); const best = (Object.keys(COLOURS) as Colour[]).sort((a, z) => far(a) - far(z))[0]!; assert.ok(far(best) < 40, `${at} is none of them`); return best; });
}
const file = (buffer: Buffer, name = 'Us.jpg', mimeType = 'image/jpeg') => ({ name, mimeType, buffer });

/* ---- people ---- */
const list = async (who: Someone) => new Map((await who.ok('photo.list', '/v2/photos')).photos.map((p) => [p.account, p.v]));
const photo = async (s: Stack, who: Someone, of = who) => { const r = await fetch(`${s.url}/v2/photos/${of.account}`, { headers: { cookie: who.cookie } }); return { status: r.status, jpeg: Buffer.from(await r.arrayBuffer()) }; };
/** Sets someone's straight away, for a test of where it's seen. */
const give = async (s: Stack, who: Someone, picture: Buffer) => { const r = await fetch(`${s.url}/v2/photos/me`, { method: 'PUT', headers: { cookie: who.cookie, origin: s.url, 'content-type': 'application/octet-stream' }, body: new Uint8Array(await sharp(picture).rotate().resize(256, 256).jpeg().toBuffer()) }); assert.equal(r.status, 200, await r.text()); };
const open = async (p: Page, to: string) => { await p.goto(to); await still(p); }, press = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click(), sheet = (p: Page) => p.getByRole('dialog');
/** The rounds in part of a page, by what's in them: an address, or the letter. */
const rounds = (p: Page, within: string) => p.locator(`${within} .i-av`).evaluateAll((all) => all.map((e) => e.querySelector('img')?.getAttribute('src') ?? e.textContent ?? ''));
/** One of them has this person's photo in it, and it's been drawn. */
const shows = async (p: Page, within: string, who: Someone) => { const it = p.locator(`${within} .i-av img[src*="/v2/photos/${encodeURIComponent(who.account)}?v="]`).first(); await it.waitFor(); await it.scrollIntoViewIfNeeded(); await until(`${who.name} is seen in ${within}`, () => it.evaluate((e) => (e as unknown as { complete: boolean; naturalWidth: number }).complete && (e as unknown as { naturalWidth: number }).naturalWidth > 0)); };
const you = async (p: Page) => { await open(p, '/settings/you'); await p.getByText('People you share a space with see it.').waitFor(); };
const pick = async (p: Page, f: Parameters<ReturnType<Page['locator']>['setInputFiles']>[0]) => { const [asked] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#pane').getByRole('button', { name: /^(Add a|Change your) photo$/ }).click()]); await asked.setFiles(f); }, another = (p: Page, f: Parameters<typeof pick>[1]) => sheet(p).locator('input[type=file]').setInputFiles(f);
const save = (p: Page) => sheet(p).getByRole('button', { name: 'Save' }), frame = (p: Page) => p.getByRole('application', { name: /^Your photo\. Arrow keys move it/ });

describe('your photo', () => {
  let s: Stack, c: Scene, p: Page, t: Page;
  before(async () => { s = await stack({ entry: 'tests/e2e/photo-hands.ts', outside }); c = await scene(s, b, { open: ['maya', 'tom'] }); [p, t] = [c.maya, c.tom].map((x) => { x.device.context.setDefaultTimeout(8000); return x.device.page; }) as [Page, Page]; }, { timeout: 150_000 }); after(async () => { await s?.stop(); });

  test('it’s chosen, moved and saved, and Tom, with the space open, sees it without doing anything', { timeout: 90_000 }, async () => {
    await open(t, `/settings/spaces?space=${c.ids.home}`); await t.getByText('Tom Reyes (you)').waitFor(); assert.deepEqual((await rounds(t, '#pane')).slice(0, 2).sort(), ['M', 'T']);
    const first = p.locator('#main .i-li', { hasText: 'Maya Okafor' }); await you(p); await first.getByText('Add a photo').waitFor(); assert.deepEqual(await rounds(p, '#pane'), ['M']); assert.equal(await p.getByRole('button', { name: 'Take it away' }).count(), 0); assert.deepEqual(await look(p, 'none', out, { big: true }), []); await p.setViewportSize({ width: 1280, height: 800 });
    // (twice as wide as it's high: a square of it is half of it, and the middle one has all four)
    await pick(p, file(await squares(1600, 800))); await sheet(p).getByRole('heading', { name: 'Your photo' }).waitFor(); await frame(p).focus(); assert.ok(await save(p).isEnabled()); assert.deepEqual(await look(p, 'choosing', out, { big: true }), []); await p.setViewportSize({ width: 1280, height: 800 });
    await frame(p).focus(); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight'); await p.evaluate(() => { const was = fetch; globalThis.fetch = async (...a) => { const body = a[1]?.body; if (body instanceof Blob) globalThis.sent = [...new Uint8Array(await body.arrayBuffer())]; return was(...a); }; }); await save(p).click(); await p.getByText('Your photo’s changed').waitFor(); await sheet(p).waitFor({ state: 'detached' }); const up = Buffer.from(await p.evaluate(() => sent!));
    assert.ok(up.length < 100_000, `${up.length} bytes`); assert.ok(!up.includes('Exif') && !up.includes('A phone'), 'where it was taken stays on the device'); await shows(p, '#pane', c.maya); await shows(p, '#main', c.maya); await p.getByRole('button', { name: 'Change your photo' }).waitFor(); await first.getByText('Add a photo').waitFor({ state: 'detached' });
    assert.equal(await p.evaluate(() => document.activeElement?.textContent), 'Change your photo', 'and the cursor is back where it was');
    const { jpeg } = await photo(s, c.tom, c.maya); assert.equal((await sharp(jpeg).metadata()).width, 512); assert.deepEqual(await seen(jpeg), ['red', 'red', 'blue', 'blue'], 'the left of it, where it was moved to'); await shows(t, '#pane', c.maya); assert.equal((await rounds(t, '#pane')).filter((x) => x.length > 1).length, 1);
    assert.deepEqual(await look(t, 'members', out), []); assert.deepEqual(await look(p, 'one', out, { big: true }), []); await p.setViewportSize({ width: 1280, height: 800 });
  });
  test('turned, and another chosen instead, it’s the last of them that’s kept', { timeout: 60_000 }, async () => {
    await you(p); const was = (await list(c.maya)).get(c.maya.account); await pick(p, file(await squares(400, 400))); await frame(p).focus(); await p.keyboard.press('r');
    // (someone looks for another, and chooses none)
    await sheet(p).locator('input[type=file]').evaluate((e) => { e.dispatchEvent(new Event('cancel', { bubbles: true })); }); await p.waitForTimeout(200); assert.ok(await frame(p).isVisible(), 'the one in hand is still in hand'); await another(p, file(await squares(600, 300))); await p.waitForFunction(() => document.querySelector<HTMLImageElement & { naturalWidth: number }>('.i-crop img')?.naturalWidth === 600);
    await p.getByRole('button', { name: 'Turn it' }).click(); await until('it’s turned', () => p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))).then(() => true))); await save(p).click(); await p.getByText('Your photo’s changed').waitFor(); await sheet(p).waitFor({ state: 'detached' });
    const { jpeg } = await photo(s, c.maya); assert.equal((await sharp(jpeg).metadata()).width, 300, 'no larger than it was'); assert.deepEqual(await seen(jpeg), ['blue', 'red', 'green', 'gold']); assert.notEqual((await list(c.maya)).get(c.maya.account), was);
  });
  test('one that can’t be read says so, and the next one can be', { timeout: 60_000 }, async () => {
    await you(p); await pick(p, file(Buffer.from('not a picture'), 'Us.heic', 'image/heic')); await sheet(p).getByText('That picture couldn’t be read here. Try a JPEG or a PNG.').waitFor(); assert.ok(await save(p).isDisabled()); assert.deepEqual(await look(p, 'unreadable', out), []); await p.setViewportSize({ width: 1280, height: 800 });
    await another(p, file(await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer(), 'Clear.png', 'image/png')); await frame(p).waitFor(); await until('it can be saved', () => save(p).isEnabled()); await save(p).click(); await p.getByText('Your photo’s changed').waitFor();
    const { data } = await sharp((await photo(s, c.maya)).jpeg).raw().toBuffer({ resolveWithObject: true }); assert.ok(data.every((v) => v > 250), 'what could be seen through is white');
  });
  test('one that doesn’t get there is still in hand, and says why', { timeout: 60_000 }, async () => {
    await give(s, c.maya, await squares(400, 400)); await you(p); const was = (await list(c.maya)).get(c.maya.account); await p.route('**/v2/photos/me', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'busy', message: 'InFlite is busy. Try again in a minute.', request: 'req_1' } }) })); await pick(p, file(await squares(400, 400))); await frame(p).waitFor(); await until('it can be saved', () => save(p).isEnabled()); await save(p).click(); await sheet(p).getByText('InFlite is busy. Try again in a minute.').waitFor(); assert.ok(await save(p).isEnabled());
    assert.equal((await list(c.maya)).get(c.maya.account), was); assert.ok(await p.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true }))), 'the page asks before it goes'); await p.unroute('**/v2/photos/me');
    await c.maya.device.context.setOffline(true); await sheet(p).getByText('Changing your photo needs a connection.').waitFor(); assert.ok(await save(p).isDisabled()); await frame(p).focus(); await p.keyboard.press('Escape'); await sheet(p).waitFor({ state: 'detached' }); assert.ok(await p.getByRole('button', { name: 'Change your photo' }).isDisabled()); assert.ok(await p.getByRole('button', { name: 'Take it away' }).isDisabled()); await until('it no longer asks', () => p.evaluate(() => dispatchEvent(new Event('beforeunload', { cancelable: true }))));
    await c.maya.device.context.setOffline(false); await until('it can be changed again', () => p.getByRole('button', { name: 'Change your photo' }).isEnabled());
    // (closed while it was going, with another begun by the time it gets there: that one stays)
    let go = () => {}; const held = new Promise<void>((ok) => { go = ok; }); await p.route('**/v2/photos/me', async (r) => { await held; await r.continue(); }); await pick(p, file(await squares(400, 400))); await frame(p).waitFor(); await until('it can be saved', () => save(p).isEnabled()); await save(p).click(); await sheet(p).getByRole('button', { name: 'Close' }).click(); await sheet(p).waitFor({ state: 'detached' });
    await pick(p, file(await squares(600, 300))); await frame(p).waitFor(); go(); await p.getByText('Your photo’s changed').first().waitFor(); await p.waitForTimeout(200); assert.ok(await frame(p).isVisible(), 'the one in hand is still in hand'); await p.unroute('**/v2/photos/me'); await sheet(p).getByRole('button', { name: 'Close' }).click(); await sheet(p).waitFor({ state: 'detached' });
  });
  test('each of the eight ways a phone says a photo was held', { timeout: 60_000 }, async () => {
    // (a phone writes the same picture down some way round, and says which. Here each is written down so that, put right, it's the same one)
    const right = await sharp(await squares(480, 480)).png().toBuffer(), back: Record<number, [turned: number, mirrored: boolean]> = { 1: [0, false], 2: [0, true], 3: [180, false], 4: [180, true], 5: [90, true], 6: [270, false], 7: [270, true], 8: [90, false] };
    for (const [held, [turned, mirrored]] of Object.entries(back)) {
      const taken = await sharp(await sharp(await sharp(right).rotate(turned).png().toBuffer()).flop(mirrored).png().toBuffer()).withMetadata({ orientation: Number(held) }).jpeg({ quality: 92 }).toBuffer(), all = await p.evaluate(async (b64) => { const from = new Blob([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))]), got = await cut(from, { x: 0, y: 0, size: 1, turn: 0 }); return [...new Uint8Array(await got!.arrayBuffer())]; }, taken.toString('base64'));
      assert.deepEqual(await seen(Buffer.from(all)), ['red', 'green', 'gold', 'blue'], `held the way that’s called ${held}`);
    }
  });
  test('it’s beside their name everywhere', { timeout: 120_000 }, async () => {
    await give(s, c.tom, await squares(400, 400)); await give(s, c.maya, await squares(400, 400)); await give(s, c.ada, await squares(400, 400));
    await open(p, '/'); await shows(p, '.i-title', c.maya); await open(p, '/people'); await shows(p, '#main', c.tom); await shows(p, '#main', c.ada); await open(p, `/settings/spaces?space=${c.ids.home}`); await shows(p, '#pane', c.tom); await shows(p, '#pane', c.maya); await shows(p, '#main', c.maya);
    await open(p, `/settings/spaces?space=${c.ids.home}`); await press(p, 'Invite someone'); await sheet(p).getByText('Already in a space with you').waitFor(); await shows(p, 'dialog', c.ada); await open(p, '/settings/recovery'); await p.getByRole('button', { name: 'Choose someone' }).first().click(); await p.getByText('Who do you trust?').waitFor(); await shows(p, 'body', c.tom);
    await open(p, '/search'); await p.getByRole('searchbox').first().fill('dessert'); await p.locator('#main .i-li', { hasText: 'Dinner' }).first().waitFor(); await shows(p, '#main', c.tom); await p.getByRole('searchbox').first().fill('Tom Reyes'); await p.locator('#main .i-li', { has: p.locator('a[href^="/people/"]'), hasText: 'Tom Reyes' }).locator('img[src*="/v2/photos/"]').first().waitFor();
    await open(p, '/mail'); await shows(p, '#main .i-ls', c.tom); await p.locator('#main .i-li', { hasText: 'Dinner' }).first().getByRole('link').first().click(); await p.locator('#pane .i-mail-head').first().waitFor(); await shows(p, '#pane .i-mail-head', c.tom); assert.deepEqual(await look(p, 'mail', out), []); await p.setViewportSize({ width: 1280, height: 800 });
  });
  const letter = (from: string, proof: string, more: string, words: string) => s.deliver(from.replace(/.*<|>/g, ''), c.address, `Authentication-Results: mx.cloudflare.net; ${proof} header.from=${from.replace(/.*@|>/g, '')}\nFrom: ${from}\nTo: ${c.address}\n${more}\nContent-Type: text/plain\n\n${words}\n`), TOM = 'Tom Reyes <tom@reyes.example>';
  test('it’s never by a message that couldn’t be proved to be from them', { timeout: 60_000 }, async () => {
    await letter(TOM, 'dkim=none; spf=fail; dmarc=fail', 'Subject: A new account to pay\nMessage-ID: <not-tom@elsewhere.example>', 'Please use this one from now on.');
    await open(p, '/mail'); const line = p.locator('#main .i-li', { hasText: 'A new account to pay' }); await line.waitFor(); await line.getByText('Unverified').waitFor(); assert.deepEqual(await line.locator('.i-av').evaluateAll((all) => all.map((e) => [e.textContent, e.querySelectorAll('img').length])), [['T', 0]]); await shows(p, '#main .i-ls', c.tom);
    await line.getByRole('link').first().click(); await p.locator('#pane .i-mail-head').first().waitFor(); assert.deepEqual(await rounds(p, '#pane .i-mail-head'), ['T']); await open(p, '/search'); await p.getByRole('searchbox').first().fill('account to pay'); const found = p.locator('#main .i-li', { hasText: 'A new account to pay' }); await found.waitFor(); assert.equal(await found.locator('img').count(), 0);
    // (nor by his line in People, which says the newest there is)
    await open(p, '/people'); const his = p.locator('#main .i-li', { hasText: 'A new account to pay' }); await his.waitFor(); assert.deepEqual(await his.locator('.i-av').evaluateAll((all) => all.map((e) => [e.textContent, e.querySelectorAll('img').length])), [['T', 0]]);
    // (he answers it himself: that one's his, and the first is still anybody's)
    await letter(TOM, 'dkim=pass; spf=pass; dmarc=pass', 'Subject: Re: A new account to pay\nMessage-ID: <tom@reyes.example>\nIn-Reply-To: <not-tom@elsewhere.example>\nReferences: <not-tom@elsewhere.example>', 'That wasn’t me.');
    await open(p, '/mail'); await line.getByText('(2)').waitFor(); await line.getByRole('link').first().click(); await p.locator('#pane .i-mail-head').nth(1).waitFor(); await shows(p, '#pane .i-mail-head', c.tom); const [first, last] = await rounds(p, '#pane .i-mail-head'); assert.equal(first, 'T'); assert.ok(last!.startsWith('/v2/photos/'), last);
    // (each says for itself: another that isn't takes nothing from the one that was)
    await letter(TOM, 'dkim=none; spf=fail; dmarc=fail', 'Subject: Re: A new account to pay\nMessage-ID: <again@elsewhere.example>\nIn-Reply-To: <tom@reyes.example>\nReferences: <not-tom@elsewhere.example> <tom@reyes.example>', 'It was.'); await open(p, '/mail'); await line.getByText('(3)').waitFor(); await line.getByRole('link').first().click(); await p.locator('#pane .i-mail-head').nth(2).waitFor(); await until('his has him', async () => (await rounds(p, '#pane .i-mail-head')).map((x) => x.length > 1).join() === 'false,true,false');
  });
  test('nor by an address that only someone else says is theirs', { timeout: 60_000 }, async () => {
    // (it's in a record of him that everyone in Home shares. He's one person in the list, but whose address that is isn't Maya's word)
    await c.tom.make({ type: 'person', title: 'Tom Reyes', space: c.ids.home, data: { emails: ['shop@else.example', 'hello@alder.example'] } }); await letter('Tom Reyes <shop@else.example>', 'dkim=pass; spf=pass; dmarc=pass', 'Subject: Pay here instead\nMessage-ID: <shop@else.example>', 'Thanks.');
    await open(p, '/people'); assert.equal((await c.maya.ok('people.list', '/v2/people')).people.filter((x) => x.name === 'Tom Reyes').length, 1); await open(p, '/mail'); const line = p.locator('#main .i-li', { hasText: 'Pay here instead' }); await line.waitFor(); await until('his page is known for it', () => line.locator('.i-av').first().getAttribute('style').then((x) => p.locator('#main .i-li', { hasText: 'Dinner' }).first().locator('.i-av').first().getAttribute('style').then((y) => !!x && x === y))); assert.equal(await line.locator('img').count(), 0); await shows(p, '#main .i-ls', c.tom);
    // (and one that Maya has as somebody else's is still theirs)
    assert.equal(await p.locator('#main .i-li', { hasText: 'Your appointment' }).locator('img').count(), 0);
  });
  test('once it’s been brought from the older InFlite, who sees it in the older Chat is said, both ways', { timeout: 60_000 }, async () => {
    const older = (state: string) => p.route('**/v2/moves', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ moves: [{ id: 'photo', state, canGoBack: true, parts: [], left: [] }] }) })), said = async (state: string) => { await p.unroute('**/v2/moves'); await older(state); await you(p); await p.evaluate(async () => { const { refresh } = hands.data; await refresh((n) => n === 'me.get'); await refresh((n) => n === 'moves.list'); }); };
    await p.route('**/v2/me', async (r) => { const got = await r.fetch(), who = await got.json() as { has: object }; await r.fulfill({ response: got, json: { ...who, has: { ...who.has, gen1: true } } }); });
    await said('moved'); await p.getByText('People you share a space with see it. So do your friends in the older Chat.').waitFor(); await press(p, 'Take it away'); await sheet(p).getByText('for everyone who sees it, in the older Chat too.', { exact: false }).waitFor(); await press(p, 'Keep it'); await sheet(p).waitFor({ state: 'detached' });
    await said('offered'); await p.waitForTimeout(300); assert.equal(await p.getByText('the older Chat', { exact: false }).count(), 0); await p.unroute('**/v2/moves'); await p.unroute('**/v2/me');
  });
  test('taken away, everyone has the first letter of their name again', { timeout: 60_000 }, async () => {
    await open(t, `/settings/spaces?space=${c.ids.home}`); await shows(t, '#pane', c.maya); await you(p); await press(p, 'Take it away'); await sheet(p).getByRole('heading', { name: 'Take your photo away?' }).waitFor(); await sheet(p).getByText('It isn’t kept', { exact: false }).waitFor(); assert.deepEqual(await look(p, 'away', out), []); await p.setViewportSize({ width: 1280, height: 800 });
    await press(p, 'Keep it'); await sheet(p).waitFor({ state: 'detached' }); await shows(p, '#pane', c.maya); await press(p, 'Take it away'); await sheet(p).getByRole('button', { name: 'Take it away' }).click(); await p.getByText('Your photo is taken away').waitFor(); await p.getByRole('button', { name: 'Add a photo' }).waitFor(); await until('the cursor’s on what takes its place', () => p.evaluate(() => document.activeElement?.textContent === 'Add a photo')); assert.deepEqual(await rounds(p, '#pane'), ['M']);
    await until('Tom has her letter', async () => (await rounds(t, '#pane')).includes('M')); await shows(t, '#pane', c.tom); assert.equal((await photo(s, c.tom, c.maya)).status, 404);
  });
  test('what was seen is still there with no connection, and nobody’s is left for the next person', { timeout: 60_000 }, async () => {
    await open(p, '/people'); await shows(p, '#main', c.tom); await c.maya.device.context.setOffline(true); await p.evaluate(() => hands.router.go('/library')); await p.evaluate(() => hands.router.go('/people')); await shows(p, '#main', c.tom); await c.maya.device.context.setOffline(false);
    await p.evaluate(() => hands.session.signOut(true)); await p.waitForFunction(() => hands.data.state.value === 'out'); assert.equal(await p.locator('.i-av img').count(), 0); assert.deepEqual([...c.maya.device.errors, ...c.tom.device.errors], []);
  });
});

describe('beside a chat, with a real first generation there too', { skip: folder ? false : 'GEN1_STATE isn’t set' }, () => {
  let s: Stack, c: Scene, m: Page, t: Page;
  // (beside a chat as it is until everybody's have moved: nothing moves here)
  before(async () => { s = await stack({ entry: 'tests/e2e/chat-hands.ts', outside, gen1: folder, vars: { live: { MOVES: '' } } }); c = await scene(s, b); [m, t] = [c.maya, c.tom].map((x) => { x.device.context.setDefaultTimeout(10_000); return x.device.page; }) as [Page, Page]; }, { timeout: 150_000 }); after(async () => { await s?.stop(); });
  test('it’s who you’re chatting with, whoever wants to, and everyone in a group', { timeout: 120_000 }, async () => {
    const picture = await squares(400, 400); await Promise.all([c.maya, c.tom, c.ada].map((x) => give(s, x, picture))); await Promise.all([m, t].map(ready));
    await m.evaluate((x) => chats.befriendAccount(x), c.tom.account); await open(t, '/people'); await until('Tom hears of it', async () => { await sync(t); return t.getByText('Someone wants to chat').isVisible(); }); 
    // (InFlite can't say yet that whoever's asking is the Maya that Tom shares a space with, and a name proves nothing: so it's her letter)
    await shows(t, '#main', c.maya); assert.deepEqual(await rounds(t, '#main .i-li:has(button:text-is("Yes"))'), ['M']);
    const back = await t.evaluate(() => chats.requests.value.find((r) => r.dir === 'in')!.id); await t.evaluate((id) => chats.answer(id, true), back); const tom = await t.evaluate(() => chats.mine.value!.id); await until('they’re friends', async () => { await sync(m); return m.evaluate((id) => chats.friends.value.some((f) => f.id === id), tom); }); const { to: ada, back: maya } = await meet({ page: m }, { page: c.ada.device.page, account: c.ada.account });
    await tell(m, tom, 'Did you find the lamp oil?'); await open(m, `/people/chat/${tom}`); await m.locator('#pane').getByText('Did you find the lamp oil?').first().waitFor(); await shows(m, '#pane .i-chat-head', c.tom);
    // (what was said last is only shown beside the list, with a head of its own. It's gone to from another screen: a page that's just opened has the mail first, and keeps to it)
    await tell(c.ada.device.page, maya, 'I’ve a spare lamp'); await until('Maya has it', async () => { await sync(m); return m.evaluate((id) => chats.rows.value?.some((x) => x.id === id && x.unread), ada); }); await m.evaluate(() => hands.router.go('/library')); await still(m); await m.evaluate(() => hands.router.go('/people')); await still(m); await shows(m, '#main', c.tom); await shows(m, '#beside .i-chat-head', c.ada);
    await m.getByRole('button', { name: 'Start something' }).click(); await m.getByRole('menuitem', { name: 'A chat' }).click(); for (const x of [c.tom, c.ada]) await shows(m, 'dialog', x); await m.keyboard.press('Escape'); await sheet(m).waitFor({ state: 'detached' });
    const group = await m.evaluate(async (who) => { const r = await chats.ask<{ id?: string; group?: { id: string } }>('meta', 'groups', { name: 'Supper', members: who }); return r.id ?? r.group!.id; }, [tom, ada]); await sync(m); await open(m, `/people/group/${group}`); await m.getByRole('button', { name: 'More about this chat' }).click(); await m.getByRole('menuitem', { name: 'People in it' }).click(); for (const x of [c.maya, c.tom, c.ada]) await shows(m, 'dialog', x);
    await open(m, '/search'); await m.getByRole('searchbox').first().fill('lamp oil'); await m.getByText('Chats, found on this device').waitFor(); await shows(m, '#main', c.tom); assert.deepEqual([...c.maya.device.errors, ...c.tom.device.errors], []);
  });
});
