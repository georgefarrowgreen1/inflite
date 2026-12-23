// inflite.ai given to InFlite 2 and given back, with the real first InFlite on the other side of it and somebody's phone filled by using it: its own pages,
// with no connection, at its own address. (What the command does and undoes is switch.test.ts's, against the stand-in)
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/switch-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { devices, type BrowserContext, type Page } from 'playwright'; import { addresses, firstAs, until, type Addresses } from './addresses.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null; let s: Stack, a: Addresses, c: BrowserContext, account = '';
before(async () => {
  if (!g) return; s = await stack({ as: 'live', entry: 'tests/e2e/hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id } } }); a = await addresses(s, 'live', firstAs(g)); account = await signInThere(g);
  // (as it's on a phone's Home Screen, which is where it opens with no connection. A still minute is a second and a half: that's its own way for tests)
  c = await a.browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', timezoneId: 'Europe/London', ...devices['Pixel 7'] }); c.setDefaultTimeout(20_000); await c.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); Object.assign(globalThis, { __iflQuiet: 1500 }); });
  await c.addCookies([{ name: '__Secure-account', value: account, domain: '.inflite.ai', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
}, { timeout: 180_000 });
after(async () => { await c?.close(); await a?.stop(); await s?.stop(); });

const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).first(), nav = (p: Page, name: string) => p.getByRole('navigation', { name: 'Apps' }).getByRole('button', { name, exact: true }).click(), box = (p: Page, name: string) => p.getByRole('textbox', { name, exact: true }).filter({ visible: true }).first();
const file = (name: string, text: string) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) }), show = async (what: string, p: Page) => { console.log(`======== ${what} ${p.url()}\n${(await p.locator('body').ariaSnapshot().catch(() => 'shut')).slice(0, 6000)}`); };
/** What the first InFlite has under this name, asked as its own pages ask. */
const has = async (what: 'notes' | 'calendar' | 'people' | 'actions' | 'files', name: string) => {
  const ask = (path: string, body?: object) => firstAs(g!)(new Request(`https://inflite.ai/api/${path}`, { method: body ? 'POST' : 'GET', headers: { cookie: `__Secure-account=${account}`, origin: 'https://inflite.ai', 'content-type': 'application/json' }, ...body ? { body: JSON.stringify(body) } : {} })).then(async (r) => { const t = await r.text(); assert.ok(r.ok, `${path}: ${r.status} ${t.slice(0, 200)}`); return t; });
  return (what === 'actions' ? await ask('system/actions?view=all&status=open') : what === 'files' ? await ask('files/list') : await ask('organise/list', { kind: what, limit: 100 })).split(JSON.stringify(name)).length - 1;
};
const rows = async <T>(who: 'core' | 'live' | 'mail', q: string) => (await (await s.db(who)).prepare(q).all<T>()).results, ours = (p: Page) => p.locator('meta[name="inflite"][content="2"]').waitFor({ state: 'attached', timeout: 120_000 }), stands = async () => (await rows<{ found: number; sent: number; kept: number; waiting: number }>('live', 'SELECT found, sent, kept, waiting FROM left_devices ORDER BY at DESC LIMIT 1'))[0];

/** Somebody at a computer, writing a note there when the address is given. */
const writing = async (reminder: boolean, run: (p: Page) => Promise<void>) => {
  const d = await a.browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', timezoneId: 'Europe/London', viewport: { width: 1280, height: 860 } }); d.setDefaultTimeout(20_000); await d.addInitScript(() => { Object.assign(globalThis, { __iflQuiet: 1500 }); });
  await d.addCookies([{ name: '__Secure-account', value: account, domain: '.inflite.ai', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  try {
    const p = await d.newPage(); await p.goto(a.home); await p.getByRole('navigation', { name: 'Apps' }).waitFor(); await p.waitForFunction(() => !!navigator.serviceWorker.controller); await p.waitForLoadState('networkidle');
    if (reminder) { await d.setOffline(true); await button(p, 'New reminder').click(); await box(p, 'Reminder title').fill('Oil the oak'); await button(p, 'Add reminder').click(); await box(p, 'Reminder title').waitFor({ state: 'detached' }); await p.waitForTimeout(1500); a.lay('home'); await d.setOffline(false); }
    await p.evaluate(() => { location.hash = ''; }); await p.goto(`${a.home}/notes/#new`); console.log('AT', p.url(), await p.locator('meta[name="inflite"]').count()); await run(p);
  } catch (e) { for (const x of d.pages()) await show('wrong', x); console.log(a.asked.filter((x) => /^inflite/.test(x.host) && !/assets/.test(x.path)).slice(-30).map((x) => `${x.who} ${x.status} ${x.method} ${x.path}`).join('\n')); throw e; } finally { await d.close(); a.back('home'); }
};
test('PROBE plain', { skip, timeout: 240_000 }, () => writing(false, async (p) => {
  await box(p, 'Title').fill('Oak, or ash'); await box(p, 'Note').fill('Oak'); await p.waitForTimeout(1500); a.asked = []; a.lay('home'); await p.evaluate(() => dispatchEvent(new Event('online')));
  await until('it has looked', async () => a.asked.some((x) => x.path === '/version')); for (let n = 0; n < 8; n++) { await box(p, 'Note').pressSequentially('.'); await p.waitForTimeout(1000); } assert.equal(await box(p, 'Note').inputValue(), 'Oak........');
  const t = Date.now(); await button(p, 'Back to Notes').click().catch(() => p.keyboard.press('Escape')); await ours(p); console.log('PLAIN MOVED in', Date.now() - t);
}));
test('PROBE with a reminder', { skip, timeout: 240_000 }, async () => {
  const d = await a.browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', timezoneId: 'Europe/London', viewport: { width: 1280, height: 860 } }); d.setDefaultTimeout(20_000); await d.addInitScript(() => { Object.assign(globalThis, { __iflQuiet: 1500 }); });
  await d.addCookies([{ name: '__Secure-account', value: account, domain: '.inflite.ai', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]); const p = await d.newPage();
  try {
    await p.goto(a.home); await p.getByRole('navigation', { name: 'Apps' }).waitFor(); await p.waitForFunction(() => !!navigator.serviceWorker.controller); await p.waitForLoadState('networkidle');
    await d.setOffline(true); await button(p, 'New reminder').click(); await box(p, 'Reminder title').fill('Oil the oak'); await button(p, 'Add reminder').click(); await p.waitForTimeout(1500); await show('reminder kept', p); a.lay('home'); a.asked = []; await d.setOffline(false); await p.waitForTimeout(3500); await p.evaluate(() => dispatchEvent(new Event('online')));
    const moved = await p.locator('meta[name="inflite"][content="2"]').waitFor({ state: 'attached', timeout: 60_000 }).then(() => true, () => false); console.log('REMINDER MOVED', moved, a.asked.filter((x) => /^inflite/.test(x.host) && !/assets/.test(x.path)).map((x) => `${x.who} ${x.status} ${x.method} ${x.path}`).join('\n')); await show('after', p);
    if (!moved) { await p.close(); const q = await d.newPage(); await q.goto(a.home); await ours(q); console.log('REOPENED IS OURS'); }
  } finally { await d.close(); a.back('home'); }
});

test('filled by using it, given, given back, and given again', { skip, timeout: 540_000 }, async () => {
  const p = await c.newPage(), wrong: string[] = []; p.on('pageerror', (e) => wrong.push(e.message));
  try {
    // used with a connection first, as it has been, so that its worker has what it needs
    for (const x of ['/', '/notes/', '/calendar/']) { await p.goto(a.home + x); await p.getByRole('navigation', { name: 'Apps' }).waitFor(); await p.waitForLoadState('networkidle'); }
    await p.goto(`${a.home}/chats/`); await p.getByRole('link', { name: 'Unlock Chats' }).click(); await p.locator('input[type=password]').filter({ visible: true }).fill(g!.admin.password); await button(p, 'Continue').click(); await p.getByText('Max').filter({ visible: true }).first().click().catch(() => show('chats', p)); await box(p, 'Message').waitFor().catch(() => show('chat', p));
    const mail = await c.newPage(); await mail.goto(`${a.home}/mail/`); await button(mail, 'Write').click(); await box(mail, 'To').fill('harlow@example.com'); await mail.keyboard.press('Enter'); await box(mail, 'Subject').fill('The oak worktop'); await box(mail, 'Message').fill('Yes please, the oak.');
    const files = await c.newPage(); await files.goto(a.home); await nav(files, 'Files'); await button(files, 'Upload').waitFor();
    // and then with none
    await c.setOffline(true); const chosen = files.waitForEvent('filechooser'); await button(files, 'Upload').click(); await (await chosen).setFiles(file('Alcove.txt', '2,410 mm')); await files.waitForTimeout(3000); await show('files', files); await button(mail, 'Send').click(); await new Promise((ok) => setTimeout(ok, 8000)); await show('mail sent', mail);
    if (await box(p, 'Message').isVisible()) { await box(p, 'Message').fill('The oak is twelve weeks'); await button(p, 'Send').click(); await p.waitForTimeout(1500); await show('said', p); } await files.close(); await mail.close();
    await p.goto(a.home); await nav(p, 'Today'); await button(p, 'New reminder').click(); await box(p, 'Reminder title').fill('Measure the alcove'); await show('reminder', p); await button(p, /^(Save|Create|Add)/).click(); await p.waitForTimeout(1500); await show('reminder', p);
    await nav(p, 'Calendar'); await button(p, 'New event').click(); await box(p, 'Title').fill('Collect the worktop'); await button(p, 'Save').click(); await p.waitForTimeout(1500); await show('event', p);
    await p.goto(`${a.home}/notes/#new`); await box(p, 'Title').fill('Worktop lead times'); await box(p, 'Note').fill('Twelve weeks for the oak'); await p.waitForTimeout(1500); await show('note', p);
    // given while that note's being written: it's told, and stays for as long as they're writing
    a.lay('home'); a.asked = []; await c.setOffline(false);
    // (a page that was opened with no connection isn't told by this browser that there's one again, as a phone would tell it. The first InFlite looks at most every three seconds)
    await p.waitForTimeout(4000); await p.evaluate(() => dispatchEvent(new Event('online'))); const told = () => a.asked.some((x) => x.path.startsWith('/version')); for (let n = 0, after = 0; after < 10 && n < 100; n++) { await box(p, 'Note').pressSequentially('.'); await p.waitForTimeout(1000); if (told()) after++; } console.log(a.asked.filter((x) => /^inflite/.test(x.host) && !/assets|organise.record/.test(x.path)).map((x) => `${x.who} ${x.status} ${x.method} ${x.path}`).join('\n')); assert.match(await box(p, 'Note').inputValue(), /oak\.+$/); console.log(a.asked.filter((x) => /^inflite/.test(x.host) && !/assets|organise.record/.test(x.path)).map((x) => `${x.who} ${x.status} ${x.method} ${x.path}`).join('\n')); a.asked = [];
    await button(p, 'Back to Notes').click(); await ours(p); await p.waitForTimeout(3000); await show('ours', p);
    await button(p, 'Carry on from the older InFlite').click(); await until('it’s gone', async () => ((await stands())?.waiting ?? 9) < 2, 90_000).catch((e: Error) => console.log(e.message)); console.log(await stands()); await p.waitForTimeout(5000); await show('in', p); await p.goto(`${a.home}/settings`); await show('settings', p);
    console.log(JSON.stringify(await rows('core', "SELECT type, title FROM items WHERE title LIKE '%orktop%' OR title LIKE '%lcove%' OR title LIKE '%Drawing%'")), JSON.stringify(await rows('mail', 'SELECT state, subject, files FROM messages'))); for (const [k, n] of [['notes', 'Worktop lead times'], ['calendar', 'Collect the worktop'], ['actions', 'Measure the alcove'], ['files', 'Alcove.txt']] as const) console.log(k, await has(k, n).catch((e: Error) => e.message));
    // given back
    a.back('home'); a.asked = []; await p.goto(a.home); await p.getByRole('navigation', { name: 'Apps' }).waitFor(); await p.waitForTimeout(15_000); await show('theirs again', p); console.log(a.asked.filter((x) => /^inflite/.test(x.host) && !/assets|organise.record/.test(x.path)).map((x) => `${x.who} ${x.status} ${x.method} ${x.path}`).join('\n')); await p.goto(`${a.home}/chats/`); await p.waitForTimeout(6000); await show('chats again', p);
    for (const [k, n] of [['notes', 'Worktop lead times'], ['calendar', 'Collect the worktop'], ['actions', 'Measure the alcove'], ['files', 'Alcove.txt']] as const) console.log(k, await has(k, n).catch((e: Error) => e.message));
    // and given again
    a.lay('home'); const q = await c.newPage(); await p.close(); await q.goto(a.home); await ours(q); await q.waitForTimeout(15_000); await show('ours again', q); console.log(await stands()); console.log(JSON.stringify(await rows('core', "SELECT type, title FROM items WHERE title LIKE '%orktop%' OR title LIKE '%lcove%' OR title LIKE '%Drawing%'")), JSON.stringify(await rows('mail', 'SELECT state, subject, files FROM messages')));
  } finally { console.log(wrong); for (const x of c.pages()) await show('at the end', x); }
});
