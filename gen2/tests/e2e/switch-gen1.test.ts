// inflite.ai given to InFlite 2 and given back, with the real first InFlite on the other side of it and somebody's phone filled by using it: its own pages,
// with no connection, at its own address. (What the command does and undoes is switch.test.ts's, against the stand-in)
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/switch-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { devices, type BrowserContext, type BrowserContextOptions, type Page } from 'playwright'; import { addresses, firstAs, until, within, type Addresses } from './addresses.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null; let s: Stack, a: Addresses, c: BrowserContext, account = '';
before(async () => {
  if (!g) return; s = await stack({ as: 'live', entry: 'tests/e2e/hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id }, live: { MOVES: 'diary:all,files:all' } } }); a = await addresses(s, 'live', firstAs(g)); account = await signInThere(g);
  // (what they have lives here by the time the address is given: it moves by itself as they come)
  // (as it's on a phone's Home Screen, which is where it opens with no connection. A still minute is a second and a half: that's its own way for tests)
  c = await holding({ ...devices['Pixel 7'] }, true);
}, { timeout: 180_000 });
after(async () => { await c?.close(); await a?.stop(); await s?.stop(); });

/** Somebody's device, signed in to the first InFlite. `phone`: on its Home Screen, which is where that opens with no connection. A still minute is a second and a half: that's its own way for tests. */
async function holding(as: BrowserContextOptions, phone = false): Promise<BrowserContext> {
  const d = await a.browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', timezoneId: 'Europe/London', ...as }); d.setDefaultTimeout(30_000); if (phone) await d.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); }); await d.addInitScript(() => { Object.assign(globalThis, { __iflQuiet: 1500 }); });
  await d.addCookies([{ name: '__Secure-account', value: account, domain: '.inflite.ai', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]); return d;
}
const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).first(), box = (p: Page, name: string) => p.getByRole('textbox', { name, exact: true }).filter({ visible: true }).first(), says = (p: Page, text: string | RegExp) => p.getByText(text).filter({ visible: true }).first().waitFor();
const apps = (p: Page) => p.getByRole('navigation', { name: 'Apps' }),  mark = (p: Page) => p.locator('meta[name="inflite"][content="2"]'), ours = (p: Page) => mark(p).waitFor({ state: 'attached', timeout: 120_000 });
/** One of its places, by its button: pressed again if it was still opening, as it goes back then to where it was the last time. */
const nav = (p: Page, name: string, has: string) => until(`${name} opens`, async () => { await apps(p).getByRole('button', { name, exact: true }).click({ timeout: 5000 }); await button(p, has).waitFor({ timeout: 5000 }); return true; });
const asks = (r: Request) => within(r.url, firstAs(g!)(r));
/** How many times the first InFlite has these words, asked as its own pages ask. */
const there = async (what: 'notes' | 'calendar' | 'actions' | 'files', words: string) => {
  const body = what === 'notes' || what === 'calendar' ? JSON.stringify({ kind: what, limit: 100 }) : undefined, r = await asks(new Request(`https://inflite.ai/api/${body ? 'organise/list' : what === 'files' ? 'files/list' : 'system/actions?status=all'}`, { method: body ? 'POST' : 'GET', headers: { cookie: `__Secure-account=${account}`, origin: 'https://inflite.ai', 'content-type': 'application/json', 'x-inflite': '1', 'x-inflite-owner': g!.admin.id, 'x-inflite-files-owner': g!.admin.id }, ...body ? { body } : {} })), said = await r.text();
  assert.ok(r.ok, `${what}: ${r.status} ${said.slice(0, 200)}`); return said.split(JSON.stringify(words)).length - 1;
};
const rows = async <T>(who: 'core' | 'live' | 'mail', q: string) => (await within(q, s.db(who).then((d) => d.prepare(q).all<T>()))).results;
/** How many of the message the first InFlite's Mail has in Sent, and in Drafts. */
const posted = (subject = 'The oak worktop') => Promise.all((['sent', 'drafts'] as const).map(async (view) => {
  const r = await asks(new Request(`https://email.inflite.ai/api/threads?view=${view}`, { headers: { cookie: `__Secure-account=${account}` } })), b = await r.json() as { threads?: { subject?: string }[]; drafts?: { subject?: string }[] }; assert.ok(r.ok, `${view}: ${r.status}`); return ((view === 'sent' ? b.threads : b.drafts) ?? []).filter((x) => x.subject === subject).length;
}));
/** What InFlite 2 has, by name, and how often. */
const here = async () => { const n: Record<string, number> = {}; for (const { title } of await rows<{ title: string }>('core', 'SELECT title FROM items WHERE deleted IS NULL')) n[title] = (n[title] ?? 0) + 1; for (const { subject } of await rows<{ subject: string }>('mail', "SELECT subject FROM messages WHERE state = 'draft'")) n[subject] = (n[subject] ?? 0) + 1; return n; };
/** They show that it's them, as the first InFlite's Mail only opens for a sign-in with a passkey. (Their sign-in there is looked at again five seconds after the last time at the soonest) */
const proves = async (p: Page) => {
  const cdp = await p.context().newCDPSession(p); await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await p.waitForTimeout(5500); await p.evaluate(async () => { await hands.session.addPasskey(); await hands.session.confirm(); }); await p.reload(); await ours(p);
};
const stands = async () => (await rows<{ found: number; sent: number; kept: number; waiting: number }>('live', 'SELECT found, sent, kept, waiting FROM left_devices ORDER BY at DESC LIMIT 1'))[0];
/** The page that's open has seen that there's another InFlite. A browser that was told it had no connection doesn't tell a page opened then that it's back, as a phone would. */
const sees = (p: Page) => until('it looks whether InFlite has changed', async () => { await p.evaluate(() => dispatchEvent(new Event('online'))); return a.asked.some((x) => x.who === 'web' && x.path === '/version'); });
/** Goes on writing for longer than it leaves someone who's stopped. */
const writes = async (p: Page, was: string) => { for (let n = 1; n <= 9; n++) { await box(p, 'Note').pressSequentially('.', { timeout: 3000 }); assert.equal(await box(p, 'Note').inputValue(), was + '.'.repeat(n)); await p.waitForTimeout(1000); } return `${was}.........`; };
const carryOn = async (p: Page) => { await button(p, /^(Continue|Carry on from the older InFlite)$/).click(); await button(p, 'Not now').click(); };
const NAMES = ['Worktop lead times', 'Collect the worktop', 'Measure the alcove', 'Alcove.txt', 'The oak worktop'], ONCE = NAMES.map((n) => [n, 1]), once = async (names = NAMES) => { const n = await here(); return names.map((x) => [x, n[x] ?? 0]); };
const THERE = [['notes', 'Worktop lead times'], ['calendar', 'Collect the worktop'], ['actions', 'Measure the alcove'], ['files', 'Alcove.txt']] as const, inBoth = () => Promise.all(THERE.map(async ([k, n]) => [n, await there(k, n)]));

test('a phone filled by using it, with no connection: given, everything’s here once. Given back, it’s all there once. Given again, nothing’s twice', { skip, timeout: 780_000 }, async () => {
  let p = await c.newPage(); const wrong: string[] = []; c.on('weberror', (e) => wrong.push(e.error().message));
  // used with a connection first, as it has been, so that its worker has what it needs
  for (const x of ['/', '/notes/', '/calendar/']) { await p.goto(a.home + x); await apps(p).waitFor(); await p.waitForLoadState('networkidle'); }
  await p.goto(`${a.home}/chats/`); await p.getByRole('link', { name: 'Unlock Chats' }).click(); await p.locator('input[type=password]').filter({ visible: true }).fill(g!.admin.password); await button(p, 'Continue').click(); await p.getByText('Max').filter({ visible: true }).first().click(); await box(p, 'Message').waitFor();
  const mail = await c.newPage(); await mail.goto(`${a.home}/mail/`); await button(mail, 'Write').click(); await box(mail, 'To').fill('harlow@example.com'); await mail.keyboard.press('Enter'); await box(mail, 'Subject').fill('The oak worktop'); await box(mail, 'Message').fill('Yes please, the oak.');
  const files = await c.newPage(); await files.goto(a.home); await nav(files, 'Files', 'Upload'); const day = await c.newPage(); await day.goto(a.home); await nav(day, 'Today', 'New reminder');
  // and then with none. (Its Mail won't take a file then: a message kept with its files, by the Mail before it, is left.test.ts's)
  await c.setOffline(true); const chosen = files.waitForEvent('filechooser'); await button(files, 'Upload').click(); await (await chosen).setFiles({ name: 'Alcove.txt', mimeType: 'text/plain', buffer: Buffer.from('2,410 mm') }); await says(files, 'waiting for a connection'); await files.close();
  await button(mail, 'Send').click(); await says(mail, /Queued/); await mail.close(); await box(p, 'Message').fill('The oak is twelve weeks'); await button(p, 'Send').click(); await says(p, /Queued/);
  await button(day, 'New reminder').click(); await box(day, 'Reminder title').fill('Measure the alcove'); await button(day, 'Add reminder').click(); await says(day, /changes? kept on this device/);
  await nav(day, 'Calendar', 'New event'); await button(day, 'New event').click(); await box(day, 'Title').fill('Collect the worktop'); await button(day, 'Save').click(); await says(day, /Kept on this device/); await day.close();
  await p.goto(`${a.home}/notes/#new`); await box(p, 'Title').fill('Worktop lead times'); await box(p, 'Note').fill('Twelve weeks for the oak'); await says(p, /Kept on this device/); for (const n of await inBoth()) assert.equal(n[1], 0);

  // given while that note's being written
  a.asked = []; a.lay('home'); await c.setOffline(false); await sees(p); const text = await writes(p, 'Twelve weeks for the oak'); await button(p, 'Back to Notes').click(); await says(p, 'InFlite has changed. Close it and open it again.');
  { const next = await c.newPage(); await p.close(); p = next; } await p.goto(a.home); await ours(p); await says(p, 'This device still has 6 things the older InFlite hadn’t sent.'); await carryOn(p);
  // (what was said in Chat goes when Chat's opened, and is counted until then)
  await until('all but the chat has gone', async () => { const n = await stands(); return n?.found === 6 && n.sent === 5 && n.waiting === 1; }, 90_000); await until('and it’s here', async () => JSON.stringify(await once()) === JSON.stringify(ONCE), 90_000).catch(async () => { const n = await once(); assert.equal(JSON.stringify(n), JSON.stringify(ONCE), JSON.stringify([n, Date.now(), await rows('live', "SELECT id, state, fails, note, last, next FROM connections WHERE id LIKE 'gen1-%'"), await rows('live', 'SELECT area, part, state, step, note FROM moves')])); });
  assert.equal((await rows('core', `SELECT id FROM items WHERE title = 'Worktop lead times' AND data LIKE '%${text}%'`)).length, 1, 'with the last of what was typed'); for (const [k, n] of THERE.slice(0, 3)) assert.equal(await there(k, n), 1, `${n}, there`); assert.equal(await there('files', 'Alcove.txt'), 0, 'a file comes here, not to an InFlite that’s going');
  // (its sign-in and account are still its own, though InFlite 2's worker has the address)
  const other = await c.newPage(); a.asked = []; await other.goto(`${a.home}/auth/`); assert.equal(await mark(other).count(), 0); assert.equal(a.asked.find((x) => x.path === '/auth/')?.who, 'first'); await other.close();

  // (nor has the message gone: here it's a draft. There it may be one too, as its Mail saves what's being written every five seconds, while there's a connection)
  assert.equal((await posted())[0], 0);

  // given back, and opened as anyone would
  a.back('home'); await p.close(); p = await c.newPage(); await until('the older one opens', async () => { await p.goto(a.home); await apps(p).waitFor({ timeout: 8000 }); return !await mark(p).count(); }, 60_000); await p.goto(`${a.home}/notes/`); await p.getByRole('button', { name: /^Worktop lead times/ }).waitFor(); assert.equal(await p.getByRole('button', { name: /^Worktop lead times/ }).count(), 1);
  await until('what waited there has gone', async () => (await inBoth()).every(([, n]) => n === 1), 60_000).catch(async () => assert.deepEqual(await inBoth(), THERE.map(([, n]) => [n, 1])));
  await p.goto(`${a.home}/chats/`); await p.getByRole('link', { name: /The oak is twelve weeks/ }).click(); await box(p, 'Message').waitFor(); await until('it was said, once', async () => await p.getByRole('button', { name: 'You: The oak is twelve weeks' }).count() === 1 && await p.getByText(/Queued/).count() === 0);

  // (they'd pressed Send there, so its Mail sends it by itself)
  await p.goto(`${a.home}/mail/`); await until('its Mail sends what waited', async () => (await posted())[0] === 1, 60_000).catch(async () => assert.deepEqual(await posted(), [1, 0]));

  // and given again: the older one opens from the device, and goes over by itself
  a.lay('home'); await p.close(); p = await c.newPage(); a.asked = []; await p.goto(a.home); await ours(p); await until('nothing’s waiting', async () => (await stands())?.waiting === 0, 90_000); assert.deepEqual(await once(), ONCE); assert.ok((await inBoth()).every(([, n]) => n === 1));
  // (that file was sent from here first, and then there by its own page. The ordinary copy finds it there, a minute after it last looked, and it's the one that's here)
  let opened = Date.now(); await until('its files have been looked at since', async () => { if (Date.now() - opened > 20_000) { opened = Date.now(); await p.reload(); } return (await rows('core', "SELECT ref FROM carried WHERE area = 'files' AND state = 'here' AND json_extract(raw, '$.name') = 'Alcove.txt'")).length === 1; }, 150_000); assert.deepEqual(await once(), ONCE);
  // (reminders wait for a device with notifications on, and this has none. The rest of both lives here)
  assert.deepEqual(await rows('live', "SELECT part, state FROM moves WHERE area IN ('diary', 'files') AND state <> 'moved'"), [{ part: 'gen1-reminders', state: 'waiting' }]);
  // (there's nothing left to ask them: the note was sent from here and from there, and it's the same note, and the message has gone, once. Its pages may still have
  // on the device what they've sent)
  await p.goto(`${a.home}/settings/moved`); await button(p, 'See what was here').click(); await button(p, 'Hide what was here').waitFor(); const list = (await p.locator('body').innerText()).split('Hide what was here')[1]!.trim().split(/\n+/);
  for (const t of [/wasn’t sent/, /had also changed here/, /still to send/]) assert.equal(await p.getByText(t).count(), 0, String(t)); assert.ok(list.includes('Your files live here now') && !list.includes('The oak worktop'), list.join('\n')); assert.deepEqual(await once(), ONCE); assert.deepEqual(await posted(), [1, 0]);
  // (and its draft here says so, and doesn't send it again)
  await proves(p); const [d] = await rows<{ id: string }>('mail', "SELECT id FROM messages WHERE state = 'draft' AND subject = 'The oak worktop'"); await p.goto(`${a.home}/mail/${d!.id}`); await says(p, 'The older InFlite has sent this. It’s in Sent.'); await button(p, 'Send').click(); await says(p, /^The older InFlite has already sent this/); assert.deepEqual(await posted(), [1, 0]); assert.deepEqual(wrong, []);
});

test('a message that waited in the older Mail and was sent from here doesn’t go again when the address is given back', { skip, timeout: 420_000 }, async () => {
  a.back('home'); const d = await holding({ ...devices['Pixel 7'] }, true), subject = 'The ash worktop';
  try {
    const mail = await d.newPage(); await mail.goto(a.home); await apps(mail).waitFor(); await mail.goto(`${a.home}/mail/`); await button(mail, 'Write').click(); await box(mail, 'To').fill('harlow@example.com'); await mail.keyboard.press('Enter'); await box(mail, 'Subject').fill(subject); await box(mail, 'Message').fill('Ash after all.'); await d.setOffline(true); await button(mail, 'Send').click(); await says(mail, /Queued/); await mail.close();
    a.lay('home'); await d.setOffline(false); let p = await d.newPage(); await p.goto(a.home); await ours(p); const draft = async () => (await rows<{ id: string; state: string }>('mail', `SELECT id, state FROM messages WHERE subject = '${subject}'`))[0]; await carryOn(p); await until('it’s a draft here', async () => (await draft())?.state === 'draft', 90_000); assert.equal((await posted(subject))[0], 0);
    // (from the first InFlite's own address, as it was to go: so it's in Sent there, once it's gone)
    await proves(p); await p.goto(`${a.home}/mail/${(await draft())!.id}`); await button(p, 'Send').click(); await until('it goes', async () => (await posted(subject))[0] === 1, 90_000); const kept = () => p.evaluate(() => localStorage.getItem('mail:outbox:v1')); assert.doesNotMatch(await kept() ?? '', /"key":/);
    a.back('home'); await p.close(); p = await d.newPage(); await until('the older one opens', async () => { await p.goto(a.home); await apps(p).waitFor({ timeout: 8000 }); return !await mark(p).count(); }, 60_000); await p.goto(`${a.home}/mail/`); await button(p, 'Write').waitFor(); await p.waitForTimeout(5000); await p.reload(); await button(p, 'Write').waitFor(); await p.waitForTimeout(3000); assert.equal((await posted(subject))[0], 1); assert.equal(await p.getByText(/Queued/).count(), 0);
  } finally { await d.close(); }
});

test('open at a computer, with a note being written: it stays for as long as they write, then goes over by itself, and every word is here', { skip, timeout: 300_000 }, async () => {
  a.back('home'); const d = await holding({ viewport: { width: 1280, height: 860 } });
  try {
    const p = await d.newPage(); await p.goto(a.home); await apps(p).waitFor(); await p.waitForFunction(() => !!navigator.serviceWorker.controller); await p.waitForLoadState('networkidle');
    await p.goto(`${a.home}/notes/#new`); await box(p, 'Title').fill('Oak, or ash'); await box(p, 'Note').fill('Ash is cheaper'); await says(p, 'Saved to your account');
    a.asked = []; a.lay('home'); await sees(p); const text = await writes(p, 'Ash is cheaper'); await button(p, 'Back to Notes').click(); await ours(p);
    await says(p, 'This device still has 1 thing the older InFlite hadn’t sent.'); await carryOn(p); await until('it’s here, to the last word', async () => (await rows('core', `SELECT id FROM items WHERE title = 'Oak, or ash' AND data LIKE '%${text}%'`)).length === 1, 90_000); assert.deepEqual(await once(['Oak, or ash']), [['Oak, or ash', 1]]); assert.equal(await there('notes', 'Oak, or ash'), 1);
  } finally { await d.close(); }
});
