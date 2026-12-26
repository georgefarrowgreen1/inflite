// The loose ends: what's done rarely, and the ways everything looks to someone who needs it larger, plainer or stiller. In a
// real browser against the six real Workers and the household in scene.ts.
//
//   SHOTS=<folder> node --no-warnings --test tests/e2e/ends.test.ts     leaves the photographs there
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as path } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { SIZES, look, still } from '../../tools/shots.mjs';
import { addDays, instantOn } from '../../app/src/parts/words.ts'; import { WIDE, device } from './people.ts'; import { ZONE, outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts'; import { untilIn } from './until.ts';

let s: Stack, b: Browser, c: Scene, p: Page; const out = process.env.SHOTS ?? mkdtempSync(path(tmpdir(), 'ends-')); mkdirSync(out, { recursive: true });
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b, { context: WIDE }); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(8000); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
const open = async (to: string, page = p) => { await page.goto(to); await still(page); }, sheet = () => p.getByRole('dialog'), pane = () => p.locator('#pane'), button = (name: string | RegExp) => p.getByRole('button', { name, exact: true }), fine = async (name: string) => { assert.deepEqual(await look(p, name, out), []); await p.setViewportSize(WIDE.viewport); };
async function until<T>(f: () => Promise<T>, good: (x: T) => boolean): Promise<T> { let x = await f(); for (let i = 0; i < 120 && !good(x); i++) { await new Promise((r) => setTimeout(r, 50)); x = await f(); } assert.ok(good(x), `it stayed as ${JSON.stringify(x)?.slice(0, 300)}`); return x; }
const box = async (name: string) => (await c.maya.ok('mail.list', `/v2/mail/threads?box=${name}`)).threads;

/* ---- getting in ---- */
let recovery = '';
test('a recovery key is made in Settings, and opens this device’s key when its passkey can’t', { timeout: 60_000 }, async () => {
  await open('/settings/recovery'); await button('Make one').last().click(); await button('Make a recovery key').click(); recovery = (await sheet().locator('code').textContent())!.trim(); await sheet().getByLabel('I’ve kept it somewhere safe').check(); await button('Use this key').click(); await p.getByText('Your recovery key is ready').waitFor(); await fine('ways-back');
  // (as a device is once it's been cleared: signed in, with nothing to open the key)
  await p.evaluate(async () => { await hands.data.kept.set('device', undefined); }); await open(`/note/${c.ids.sealed}`); await button('Use your recovery key').click(); await sheet().getByLabel('Recovery key').fill('ABCD-EFGH'); await button('Open them').click(); await p.locator('[aria-invalid=true]').waitFor(); await fine('recovery-wrong'); await sheet().getByLabel('Recovery key').fill(recovery); await button('Open them').click(); await sheet().waitFor({ state: 'detached' }); await pane().getByText('the blue lamp from the market', { exact: false }).waitFor();
});
test('the others are signed out, and stay out', { timeout: 60_000 }, async () => {
  const d = await device(b, s, { path: '/signin' }); await d.page.getByRole('link', { name: 'I can’t get in' }).click(); await d.page.getByRole('button', { name: /^A recovery key/ }).click(); await d.page.getByLabel('Recovery key').fill(recovery); await d.page.getByRole('button', { name: 'Get back in' }).click(); await d.page.getByRole('link', { name: 'Open Today' }).click(); await d.page.waitForFunction(() => !!document.querySelector('nav'));
  await open('/settings/access'); await button('Sign out the others').click(); await p.getByText(/signed out$/).first().waitFor(); await d.page.waitForFunction(() => hands.data.state.value === 'out'); assert.equal(await d.page.locator('nav').count(), 0); assert.equal(await p.evaluate(() => hands.data.state.value), 'in'); await d.close();
  // (the one that stays is still told of what changes elsewhere, now and after coming back)
  for (const title of ['Buy a bulb', 'Post the form']) { await c.maya.ok('items.make', '/v2/items', { method: 'POST', body: { type: 'task', title, data: { due: c.today } } }); await untilIn(p, async (x) => (await hands.data.items.all((i) => i.title === x)).length > 0, title); await open('/'); }
});
test('signing out with something still to send is asked about first', { timeout: 60_000 }, async () => {
  await open('/'); await p.context().setOffline(true);
  try {
    await p.locator('#main').getByRole('checkbox', { name: 'Renew the passport' }).click(); await p.getByText('1 change will be sent when you’re back.', { exact: false }).waitFor(); await p.evaluate(() => hands.router.go('/settings')); await button('Sign out').focus(); await p.keyboard.press('Enter');
    await sheet().getByText('1 thing from this device is still waiting to be sent.', { exact: false }).waitFor(); await fine('sign-out-waiting'); await button('Stay signed in').click(); await sheet().waitFor({ state: 'detached' });
  } finally { await p.context().setOffline(false); }
  await p.waitForFunction(() => hands.data.waiting.value === 0); assert.equal(await p.evaluate(() => hands.data.state.value), 'in');
});

/* ---- mail ---- */
test('a letter to several is answered to all, sent on, and put off to a time of one’s own', { timeout: 90_000 }, async () => {
  const subject = 'The quiz', sent0 = (await s.sent()).length; await s.deliver('tom@reyes.example', c.address, `Authentication-Results: mx.cloudflare.net; dkim=pass header.d=reyes.example; dmarc=pass header.from=reyes.example policy.dmarc=reject; spf=pass\nFrom: Tom Reyes <tom@reyes.example>\nTo: Maya <${c.address}>, Ada Lind <ada@lind.example>\nSubject: ${subject}\nDate: ${new Date().toUTCString()}\nMessage-ID: <quiz@reyes.example>\nMIME-Version: 1.0\nContent-Type: text/plain; charset=utf-8\n\nShall we enter a team?\n`);
  const it = (await until(() => box('inbox'), (x) => x.some((r) => r.subject === subject))).find((r) => r.subject === subject)!; await open(`/mail/${it.id}`); await pane().getByRole('button', { name: 'Reply to all' }).click(); for (const who of ['Tom Reyes', 'Ada Lind']) await pane().getByRole('button', { name: new RegExp(`${who}$`) }).last().waitFor(); await p.getByRole('textbox', { name: 'Message' }).click(); await p.keyboard.type('Count me in.'); await fine('reply-all'); await button('Send').click(); await p.getByText('Sent', { exact: true }).waitFor();
  const [all] = await until(async () => { await s.tick('mail'); return (await s.sent()).slice(sent0); }, (x) => x.length > 0); for (const who of ['ada@lind.example', 'tom@reyes.example']) assert.ok(JSON.stringify(all).includes(who), `${who} was left out`);
  await open(`/mail/${it.id}`); await pane().getByRole('button', { name: 'Forward' }).last().click(); await p.getByRole('combobox', { name: 'To' }).fill('nan@lane.example,'); await p.getByRole('textbox', { name: 'Message' }).click(); await button('Send').click(); await p.getByText('Sent', { exact: true }).waitFor(); const on = (await until(async () => { await s.tick('mail'); return (await s.sent()).slice(sent0 + 1); }, (x) => x.length > 0))[0]!; assert.match(on.subject, /^Fwd?: The quiz$/); assert.match(on.html ?? on.text!, /Shall we enter a team\?|Count me in/);
  await open(`/mail/${it.id}`); await pane().getByRole('button', { name: 'Later' }).click(); await sheet().getByText('Choose a time').click(); await sheet().getByLabel('Day').fill(addDays(c.today, 5)); await sheet().getByLabel('Time').fill('07:40'); await fine('later-own'); await button('Put it off').click(); const put = await until(() => box('later'), (x) => x.some((r) => r.id === it.id)); assert.equal(put.find((r) => r.id === it.id)!.later, instantOn(ZONE, addDays(c.today, 5), '07:40'));
});
test('with a message open, the keys go through the others', { timeout: 40_000 }, async () => {
  await open('/mail'); await p.locator('#main .i-li', { hasText: 'Dinner' }).getByRole('link').click(); await pane().getByRole('heading', { name: 'Dinner' }).waitFor(); await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await p.keyboard.press('j'); await pane().getByRole('heading', { name: 'Your appointment' }).waitFor(); await p.keyboard.press('k'); await pane().getByRole('heading', { name: 'Dinner' }).waitFor();
});

/* ---- files dropped ---- */
test('files dropped on the Library ask who can see them, then they’re kept', { timeout: 40_000 }, async () => {
  await open('/library'); await p.evaluate(() => { const t = new DataTransfer(); t.items.add(new File(['eight sharp'], 'Bus times.txt', { type: 'text/plain' })); for (const type of ['dragenter', 'dragover', 'drop']) document.querySelector('.i-library-drop')!.dispatchEvent(new DragEvent(type, { dataTransfer: t, bubbles: true, cancelable: true })); });
  await p.getByRole('dialog').getByLabel('Who can see it').waitFor(); await p.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await until(async () => (await c.maya.ok('items.list', '/v2/items?type=document&limit=100')).items, (x) => x.some((i) => /^Bus times/.test(i.title))); await p.getByRole('link', { name: /Bus times/ }).first().waitFor();
});

/* ---- larger, plainer, stiller ---- */
const PLACES = (): [string, string][] => [['day', '/'], ['people', '/people'], ['person', `/people/${c.ids.nan}`], ['library', '/library'], ['find', '/search?q=boiler'], ['note', `/note/${c.ids.note}`], ['list', `/list/${c.ids.shopping}`], ['file', `/file/${c.ids.warranty}`], ['folder', `/library/folder/${c.ids.folder}`], ['item', `/item/${c.ids.longRide}`], ['trip', `/trip/${c.ids.lisbon}`], ['space', `/space/${c.ids.home}`], ['members', `/space/${c.ids.home}?show=people`], ['ask', '/ask'], ['plan', `/ask/plan/${c.ids.plan}`], ['weather', '/weather'], ['fitness', '/fitness'], ['money', '/money'], ['mail', '/mail'], ['writing', '/mail/new'], ['settings', '/settings'], ['rules', '/settings/rules'], ['spaces', '/settings/spaces'], ['connections', '/settings/connections'], ['access', '/settings/access'], ['about', '/about']];
test('everything still fits a phone with its words twice the size', { timeout: 110_000 }, async () => {
  await p.setViewportSize(SIZES.phone); const wrong: string[] = []; for (const [name, to] of PLACES()) {
    await open(to); await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await still(p); if (process.env.SHOTS) await p.screenshot({ path: path(out, `twice-${name}.png`) });
    wrong.push(...(await p.evaluate(() => { const w = document.documentElement.clientWidth, off = (e: Element) => { const r = e.getBoundingClientRect(); return r.width && r.height && (r.right > w + 1 || r.left < -1) && !e.closest('.i-sr, svg, .i-wx, .i-hours, .i-parts[data-row], [data-scroll], pre, table') && e.checkVisibility({ visibilityProperty: true }); }; return document.documentElement.scrollWidth > w + 1 || [...document.querySelectorAll('main *, #pane *, .i-dock *')].some(off) ? [...document.querySelectorAll('main *, #pane *, .i-dock *')].filter(off).map((e) => `${e.className} ${e.textContent!.slice(0, 30)}`).slice(0, 3) : []; })).map((x) => `${name}: ${x}`));
    // (Fitness's six go along sideways, by design: the row itself fits, the open one's in sight, and each of the others can be brought there)
    wrong.push(...(await p.evaluate(() => { const row = document.querySelector<HTMLElement>('.i-parts[data-row]'), w = document.documentElement.clientWidth; if (!row) return []; const fits = (e: Element) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= w + 1; }, open = row.querySelector('[aria-current]'); return [...fits(row) ? [] : ['the row'], .../^(auto|scroll)$/.test(getComputedStyle(row).overflowX) ? [] : ['by a finger, the rest'], ...open && fits(open) ? [] : ['the open one'], ...[...row.children].filter((a) => { a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return !fits(a); }).map((a) => a.textContent!)]; })).map((x) => `${name}: ${x} can’t be reached`));
  } await p.setViewportSize(WIDE.viewport); assert.deepEqual(wrong, []);
});
test('an address with nothing at it says so, and has a way on', { timeout: 60_000 }, async () => {
  for (const [to, title, why, way] of [
    ['/people/nope', 'This person isn’t here', /^They may have been removed/, 'Go to People'], ['/list/nope', 'This list isn’t here', /^It may have been removed/, 'Go to Library'], ['/note/nope', 'This note isn’t here', /^It may have been removed/, 'Go to Library'],
    ['/item/nope', 'This isn’t here', /^It may have been removed/, 'Go to Today'], ['/weather/day/2026-13-45', 'That day isn’t here', 'Choose one of the days ahead.', 'See the weather'], ['/settings/nope', 'That setting isn’t here', 'They’re all in the list.', 'Go to Settings'],
  ] as const) { await open(to); await p.getByText(title, { exact: true }).waitFor(); await p.getByText(why).first().waitFor(); await p.getByRole('link', { name: way, exact: true }).first().waitFor(); }
});
test('Money with nothing in it offers what somebody could begin with', { timeout: 40_000 }, async () => {
  const q = c.ada.device.page; await open('/money', q); await q.getByText('Nothing in Money yet').waitFor(); await q.getByRole('button', { name: 'Add a bill', exact: true }).click(); await q.getByRole('dialog').getByText('New bill').waitFor(); await q.keyboard.press('Escape'); await q.getByRole('dialog').waitFor({ state: 'detached' });
});
test('having no connection is said once, over what was known last', { timeout: 60_000 }, async () => {
  const all = ['/people', '/library', '/money', '/fitness'], twice: string[] = []; for (const to of all) await open(to); await p.context().setOffline(true); try {
    // (each is asked for again when it's come to, and that's what fails)
    for (const to of all) { await p.evaluate((x) => { hands.router.go(x); hands.data.refresh(() => true); }, to); await p.getByText('You’re offline. This is what InFlite knew last.').waitFor(); await p.waitForTimeout(700); if (await p.getByText('InFlite can’t be reached', { exact: false }).filter({ visible: true }).count()) twice.push(to); }
  } finally { await p.context().setOffline(false); } await p.getByText('You’re offline.', { exact: false }).waitFor({ state: 'detached' }); assert.deepEqual(twice, []);
});
test('with colours the reader’s own, what’s chosen and what can be pressed can still be told', { timeout: 60_000 }, async () => {
  await p.emulateMedia({ forcedColors: 'active' }); for (const [name, to] of PLACES().filter(([n]) => ['day', 'library', 'note', 'list', 'plan', 'fitness', 'money', 'settings', 'rules'].includes(n))) {
    await open(to); if (process.env.SHOTS) await p.screenshot({ path: path(out, `forced-${name}.png`) });
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('main .i-btn, main .i-round, #pane .i-btn, #pane [role=switch], .i-side a[aria-current]')].filter((e) => { const st = getComputedStyle(e); return e.checkVisibility() && st.borderStyle === 'none' && st.outlineStyle === 'none' && !['plain'].includes((e as HTMLElement).dataset.kind ?? '') && st.backgroundColor === getComputedStyle(document.body).backgroundColor; }).map((e) => `${e.className} ${e.getAttribute('aria-label') ?? e.textContent}`).slice(0, 5)), [], name);
  } await p.emulateMedia({ forcedColors: 'none' });
});
test('nothing moves for someone who’d rather it didn’t', { timeout: 40_000 }, async () => {
  await p.emulateMedia({ reducedMotion: 'reduce' }); for (const to of ['/', '/ask', '/weather']) { await open(to); assert.deepEqual(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect?.getTiming().duration) > 20).map((a) => ((a.effect as KeyframeEffect).target as Element).className)), [], to); }
  await open('/'); await button('Add').click(); await sheet().waitFor(); assert.equal(await sheet().evaluate((e) => e.getAnimations().filter((a) => Number(a.effect?.getTiming().duration) > 20).length), 0); await p.keyboard.press('Escape'); await p.emulateMedia({ reducedMotion: 'no-preference' });
});
test('nothing went wrong that nobody saw', () => { assert.deepEqual([c.maya, c.tom, c.ada].flatMap((x) => x.device.errors).filter((e) => !/Failed to load resource|ERR_INTERNET|net::/.test(e)), []); });
