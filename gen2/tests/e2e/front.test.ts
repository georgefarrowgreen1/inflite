// The first ten minutes and trust, whole: what someone's told, on the device they're told on, what they do about it, and leaving. Everything
// here goes through the six real Workers; only the internet is pretend. Each test has people of its own, so any of them can be run alone.
//
// The rest of it is where its own screens are: coming in as someone who's here already, an old passkey and a changed address in
// coming-in.test.ts, with the real first generation in b1-gen1.test.ts and gen1.test.ts; every state of the notifications page in
// notices.test.ts, of their own account in account.test.ts, and of the owner's page in running.test.ts.
// SHOTS=<folder> keeps a photograph of each step.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import type { Browser, Page } from 'playwright'; import { Response as Said } from 'miniflare'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs'; import { addDays, dayAt, timeAt } from '../../app/src/parts/words.ts';
import { PHONE, allowed, device, join, mailed, type Device } from './people.ts'; import { service, tap, type Notice, type Reached } from './pushes.ts'; import { HOME, ZONE, outside } from './scene.ts'; import { stack, type Stack } from './stack.ts';

const DAY = 864e5, MIN = 60e3, NOTICES = '/settings/notifications', SWITCH = 'Notifications on this device', HOOK = 'https://hook.example/told', pushes = service(), hook = { up: true, told: [] as string[] }, out = process.env.SHOTS ?? mkdtempSync(at(tmpdir(), 'front-'));
let s: Stack, b: Browser;
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside: async (u, r) => { if (u.href === HOOK) { if (hook.up) hook.told.push(r.headers.get('webhook-id') ?? ''); return new Said('', { status: hook.up ? 200 : 503 }); } return await pushes.answer(u, r) ?? outside(u); } }), launch()]); await mailed(s, 'acc_owner');
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

/* ---- people ---- */
let homes = 0;
interface Person extends Device { account: string; name: string; on: Reached }
/** Someone new, on a phone that could be notified, at a home of their own, so that nobody's minute is anybody else's. */
async function someone(name: string, invite?: string): Promise<Person> { const d = await browserOf(), { account } = await join(d, invite ?? await s.invite(), name); return Object.assign(d, { account, name, on: await pushes.reaches(d) }); }
async function browserOf(path = '/'): Promise<Device> { const d = await device(b, s, { ...PHONE, path, extraHTTPHeaders: { 'cf-connecting-ip': `192.0.2.${++homes}` } }); d.context.setDefaultTimeout(15_000); return d; }
const db = async (of: Parameters<Stack['db']>[0]) => s.db(of), first = async <T>(of: Parameters<Stack['db']>[0], sql: string, ...v: unknown[]) => (await db(of)).prepare(sql).bind(...v).first<T>(), set = async (sql: string, ...v: unknown[]) => { await (await db('identity')).prepare(sql).bind(...v).run(); };
/** Whoever runs this InFlite, and nobody else does. */
const owns = async (p: Person) => { await set("UPDATE accounts SET role = CASE id WHEN ?1 THEN 'owner' ELSE 'member' END WHERE role = 'owner' OR id = ?1", p.account); await p.page.evaluate(async () => { await hands.data.signedIn(await hands.data.call('me.get')); }); };
/** Their own clockwork in live, told that a time has come which a test can't wait for. */
async function clock(p: Person, op: 'held' | 'nudge', arg: number | 'tidy') { const n = await s.mf.getDurableObjectNamespace('ACCOUNT', 'live') as unknown as { idFromName(x: string): unknown; get(id: unknown): { run(account: string, op: string, args: unknown[]): Promise<{ ok: boolean }> } }; assert.ok((await n.get(n.idFromName(p.account)).run(p.account, op, [arg])).ok); }
const night = async () => { await s.tick('identity', '17 3 * * *'); await s.tick('web', '41 3 * * *'); };

/* ---- what they see and do ---- */
async function until<T>(what: string, f: () => T | Promise<T>, good: (x: T) => unknown = Boolean): Promise<T> { let x: T; for (const end = Date.now() + 25_000; ;) { x = await f(); if (good(x)) return x; if (Date.now() > end) throw new Error(`never happened: ${what}. It stayed as ${JSON.stringify(x)?.slice(0, 400)}`); await new Promise((r) => setTimeout(r, 60)); } }
const open = async (p: Page, to: string) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.evaluate(async () => { await navigator.serviceWorker.ready; }); await still(p); };
const press = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click(), says = (p: Page, text: string | RegExp) => p.getByText(text).filter({ visible: true }).first().waitFor(), title = (p: Page, name: string | RegExp) => p.getByRole('heading', { level: 1, name }).waitFor(), sheet = (p: Page) => p.getByRole('dialog'), signedOut = (p: Page) => p.waitForFunction(() => hands.data.state.value === 'out'), path = (p: Page, to: string) => p.waitForURL((u) => u.pathname === to);
const fine = async (p: Page, name: string, o: object = {}) => { assert.deepEqual(await look(p, name, out, o), []); await p.setViewportSize(PHONE.viewport); };
const setup = (p: Page) => p.getByRole('heading', { name: /^Finish setting up/ }), quiet = (...all: Device[]) => assert.deepEqual(all.flatMap((d) => d.errors), []);
/** As they'd turn them on. */
const turnOn = async (who: Person) => { await open(who.page, NOTICES); await who.page.getByRole('switch', { name: SWITCH, exact: true }).click(); await says(who.page, /^On\. Reminders/); };
/** One that has reached them, by its title. */
const reaches = (who: Person, t: string | RegExp, n = 1): Promise<Notice> => until(`“${t}” reaches ${who.name}`, () => who.on.got.filter((x) => typeof t === 'string' ? x.title === t : t.test(x.title)), (l) => l.length >= n).then((l) => l.at(-1)!);
/** Something about their account's safety, which is told whatever the hour. */
const MADE = 'A token was made', makeToken = (p: Page) => p.evaluate(async () => { await hands.data.confirmThen(() => hands.data.call('token.make', { body: { name: 'A script', scopes: ['day:read'], days: 1 } })); });
/** The browser shows it, they tap it, and the page they have goes where it says. */
const tapped = async (who: Person, n: Notice) => { const x = await who.on.show(who.page, n); assert.deepEqual([x.title, x.body, x.url], [n.title, n.body ?? '', n.url]); await tap(who.page, n.title); await who.page.waitForURL((u) => u.pathname + u.search + u.hash === n.url); await still(who.page); };
const letter = (to: string, subject: RegExp) => until(`a letter to ${to}: ${subject}`, async () => (await s.sent()).find((m) => [m.to].flat().includes(to) && subject.test(m.subject))).then((m) => m!);

/* ---- the first days ---- */
test('signing in ends with whether this device may tell them things: one press, or not now, and not where it’s on or can’t be', { timeout: 120_000 }, async () => {
  const maya = await someone('Nina'), p = maya.page, ASK = 'Turn on notifications?', asks = p.getByRole('heading', { level: 1, name: ASK }), here = () => p.evaluate(() => hands.session.notifying()), signOut = async () => { await open(p, '/settings'); await press(p, 'Sign out'); await title(p, 'Sign in to InFlite'); };
  const signIn = async (to = '/') => { await p.goto(to); await title(p, 'Sign in to InFlite'); await p.evaluate(() => { const w = globalThis as unknown as { said: string[] }; w.said = []; new MutationObserver(() => { const t = document.querySelector('h1')?.textContent ?? ''; if (w.said.at(-1) !== t) w.said.push(t); }).observe(document.body, { childList: true, subtree: true, characterData: true }); }); await press(p, 'Sign in with a passkey'); }, said = () => p.evaluate(() => (globalThis as unknown as { said: string[] }).said.filter((x) => x && !/^Sign in to|^Welcome/.test(x)));
  await open(p, '/'); await signOut(); await signIn('/settings/you'); await title(p, ASK); assert.deepEqual(await said(), [ASK], 'and nothing’s shown between'); await fine(p, 'tell-me'); await press(p, 'Turn on'); await path(p, '/settings/you'); await p.getByLabel('Your name').waitFor(); assert.equal(await here(), 'on'); await still(p); assert.equal(new URL(p.url()).pathname, '/settings/you');
  // (its sign-in ran out, and it isn't they who ended it: what was on is on)
  await maya.context.clearCookies(); await signIn(); await p.waitForFunction(() => hands.data.state.value === 'in' && location.pathname === '/'); await still(p); assert.equal(await asks.count(), 0); assert.equal((await said()).includes(ASK), false); await until('it’s on again', here, (x) => x === 'on');
  // (signed out, it's nobody's; not now is only for now, and what the page is opened again on is where they were going)
  await signOut(); await signIn(); await title(p, ASK); await press(p, 'Not now'); await path(p, '/'); await still(p); await p.reload(); await p.waitForFunction(() => hands.data.state.value === 'in'); assert.equal(await asks.count(), 0); assert.equal(await here(), 'off');
  // (turned down in the browser, there's nothing to ask)
  await signOut(); await maya.context.addInitScript(() => { Object.defineProperty(Notification, 'permission', { get: () => 'denied' }); }); await signIn(); await p.waitForFunction(() => hands.data.state.value === 'in' && location.pathname === '/'); await still(p); assert.equal(await asks.count(), 0); quiet(maya); await maya.close();
});
test('what’s left to set up is done from Day, one thing after another, and when it’s all done it’s gone', { timeout: 120_000 }, async () => {
  const maya = await someone('Maya'), p = maya.page, card = p.locator('.i-checks', { hasText: 'Finish setting up' }), left = (n: string) => p.getByRole('heading', { name: `Finish setting up, ${n} left` }).waitFor(); await open(p, '/'); await left('4 things'); await fine(p, 'setup');
  await press(p, '1 more'); await sheet(p).getByRole('button', { name: 'Turn on notifications' }).click(); await path(p, NOTICES); await p.getByRole('switch', { name: SWITCH, exact: true }).click(); await says(p, /^On\. Reminders/); await open(p, '/'); await left('3 things');
  await card.getByRole('link', { name: 'Connect a calendar' }).click(); await path(p, '/settings/connections'); await open(p, '/settings/connections/calendar-link'); await p.locator('#pane').getByRole('textbox').fill('https://club.example/fixtures.ics'); await press(p, 'Connect this calendar'); await p.waitForURL('**/settings/connections/calendar-link~*'); await open(p, '/'); await left('2 things');
  // (both are done by hand in b1.test.ts)
  await p.evaluate(async (home) => { await hands.data.signedIn(await hands.data.call('me.change', { body: { home } })); }, HOME); await left('1 thing'); await card.getByRole('link', { name: 'Choose a way back in' }).waitFor(); await p.evaluate(async () => { await hands.session.newRecovery().then((r) => r.save()); await hands.data.signedIn(await hands.data.call('me.get')); }); await setup(p).waitFor({ state: 'detached' });
  await open(p, '/'); await p.locator('.i-today-cols').first().waitFor(); assert.equal(await setup(p).count(), 0); await open(p, '/settings'); await says(p, 'On, on this device'); assert.equal(await p.getByText('Finish setting up').count(), 0); quiet(maya); await maya.close();
});

/* ---- being told ---- */
test('signing in again on this browser, notifications carry on, through the next day’s tidy as well', { timeout: 120_000 }, async () => {
  const maya = await someone('Maya'), p = maya.page, rows = async () => (await (await db('live')).prepare('SELECT access, name FROM devices WHERE account = ? ORDER BY made').bind(maya.account).all<{ access: string; name: string }>()).results; await turnOn(maya); const was = (await rows())[0]!.access;
  // (it runs out by itself, which tells nobody: live still has this browser under a sign-in that isn't there)
  await set('DELETE FROM sessions WHERE account = ?', maya.account); await p.goto('/'); await signedOut(p); await title(p, 'Sign in to InFlite'); await press(p, 'Sign in with a passkey'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); const now = (await until('this browser’s known under the new sign-in', rows, (l) => l.some((x) => x.access !== was))).find((x) => x.access !== was)!.access;
  await (await db('live')).prepare("INSERT INTO devices (hash, account, access, name, sub, made) SELECT 'long-gone', account, ?2, 'An old tablet', sub, made - ?3 FROM devices WHERE account = ?1 LIMIT 1").bind(maya.account, was, DAY).run(); await clock(maya, 'nudge', 'tidy');
  assert.deepEqual(await until('what isn’t signed in any more is tidied', rows, (l) => l.length === 1).then((l) => l.map((x) => x.access)), [now]); await open(p, NOTICES); await says(p, /^On\. Reminders/); await makeToken(p); await tapped(maya, await reaches(maya, MADE)); await says(p, 'What can get in'); quiet(maya); await maya.close();
});
test('nothing’s reaching them: Day says so, what was missed is there, and turned on again the next one comes', { timeout: 120_000 }, async () => {
  const maya = await someone('Maya'), p = maya.page, CARD = 'Notifications aren’t reaching any device'; await turnOn(maya); maya.on.answers = 403; await makeToken(p); await until('it’s kept to show her', () => first<number>('live', 'SELECT 1 FROM missed WHERE account = ? AND waits = 0', maya.account));
  await open(p, '/'); await says(p, CARD); await says(p, `“${MADE}” didn’t arrive.`); assert.equal(await setup(p).count(), 0, 'one at a time'); await fine(p, 'unreached'); await press(p, 'Turn on here'); await says(p, 'Notifications are on here.'); await p.getByText(CARD).waitFor({ state: 'detached' }); await setup(p).waitFor(); assert.equal(maya.on.addresses, 2, 'at a new address: the old one was refused');
  await press(p, 'See what you missed'); await path(p, NOTICES); await says(p, 'What you missed'); await p.getByRole('link', { name: MADE }).waitFor(); await press(p, 'Send a test'); await maya.on.show(p, await reaches(maya, 'It works')); await says(p, 'This device. It arrived here'); await fine(p, 'reached', { long: true });
  await makeToken(p); await tapped(maya, await reaches(maya, MADE)); await open(p, '/'); assert.equal(await p.getByText(CARD).count(), 0); quiet(maya); await maya.close();
});
test('quiet hours set, a message at midnight waits, and is there in the morning', { timeout: 120_000 }, async () => {
  const maya = await someone('Maya'), p = maya.page, clockAt = (min: number) => timeAt(ZONE, Date.now() + min * MIN); await turnOn(maya); await allowed(s, maya.account); const address = await p.evaluate(async () => (await hands.data.call('mail.claim', { body: { name: 'maya-at-night' } })).address); await p.evaluate(() => hands.data.call('mail.sender', { body: { address: 'ada@post.example', known: true } }));
  // (it's midnight whenever this is run: they're quiet from two hours ago until two hours from now)
  const [from, to] = [clockAt(-120), clockAt(120)]; await p.getByRole('switch', { name: 'Quiet hours', exact: true }).click(); await p.getByLabel('From').fill(from); await p.getByLabel('To', { exact: true }).fill(to); await press(p, `Change them to ${from} to ${to}`); await until('they’re kept', () => p.evaluate(async () => (await hands.data.call('me.get')).quiet), (q) => q === `${from}-${to}`);
  assert.deepEqual(await s.deliver('ada@post.example', address, `Authentication-Results: mx.cloudflare.net; dkim=pass header.d=post.example; dmarc=pass header.from=post.example policy.dmarc=reject; spf=pass\nFrom: Ada Lind <ada@post.example>\nTo: ${address}\nSubject: The allotment\nMessage-ID: <night@post.example>\nDate: ${new Date().toUTCString()}\nContent-Type: text/plain; charset=utf-8\n\nThe frost is coming. Can you cover the beans?`), {});
  const kept = () => first<{ held: string; waits: number }>('live', 'SELECT held, waits FROM missed WHERE account = ?', maya.account); assert.deepEqual(await until('it’s waiting', kept), { held: 'quiet', waits: 1 });
  // (what's about her account comes at any hour, and what's waiting still waits. An older one of the same letter is let go of when they're looked at again, which is how it's known that they have been)
  await makeToken(p); await reaches(maya, MADE); await (await db('live')).prepare('INSERT INTO missed (account, at, note, held, waits) SELECT account, at - ?2, note, held, waits FROM missed WHERE account = ?1').bind(maya.account, MIN).run(); await clock(maya, 'held', Date.now());
  await until('they’ve been looked at again', () => first<{ n: number }>('live', 'SELECT count(*) n FROM missed WHERE account = ?', maya.account), (x) => x?.n === 1); assert.deepEqual(await kept(), { held: 'quiet', waits: 1 }); assert.equal(maya.on.got.filter((n) => n.title === 'Ada Lind').length, 0);
  // and then it's morning
  await set('UPDATE accounts SET quiet = ? WHERE id = ?', `${clockAt(-240)}-${clockAt(-1)}`, maya.account); await clock(maya, 'held', Date.now()); const n = await reaches(maya, 'Ada Lind'); assert.equal(n.body, 'The allotment'); await tapped(maya, n); await says(p, 'The frost is coming. Can you cover the beans?');
  await open(p, NOTICES); await says(p, 'While it was quiet'); await p.getByRole('link', { name: 'Ada Lind' }).waitFor(); await fine(p, 'morning-after', { long: true }); assert.equal(maya.on.got.filter((x) => x.title === 'Ada Lind').length, 1, 'once'); quiet(maya); await maya.close();
});

/* ---- when something's wrong ---- */
test('a screen that breaks is reported, whoever runs InFlite is told and answers, and the answer comes back', { timeout: 120_000 }, async () => {
  const [maya, tom] = [await someone('Maya'), await someone('Tom')], p = maya.page, q = tom.page, day = addDays(dayAt(ZONE, Date.now()), 1); await owns(maya); await turnOn(maya); await turnOn(tom);
  await q.route('**/v2/day?*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ days: [{ date: day }], now: '', missing: [] }) })); await q.goto(`/day/${day}`); await press(q, 'Report it'); await press(q, 'What’s sent with it'); await says(q, /^TypeError: /); await sheet(q).getByLabel(/^What/).first().fill('It went when I turned my phone'); await fine(q, 'broke'); await sheet(q).getByRole('button', { name: 'Send', exact: true }).click(); await says(q, /^It’s IF-[A-Z0-9-]+\./);
  const n = await reaches(maya, 'A screen stopped working for someone'), code = /^IF-[A-Z0-9-]+/.exec(n.body!)![0]; assert.doesNotMatch(JSON.stringify(n), /Tom|turned/, 'not whose, or what they said'); await tapped(maya, n); await says(p, new RegExp(code)); await press(p, /^It went when I turned my phone/); await press(p, 'What broke'); await sheet(p).getByText(/TypeError: /).waitFor(); await sheet(p).getByLabel('An answer for Tom, if there’s one').fill('It’s mended. Open it again.'); await fine(p, 'broke-read'); await press(p, 'Send and mark it done'); await says(p, 'None waiting to be read.');
  const back = await reaches(tom, `${code} has been looked at`); assert.equal(back.body, 'It’s mended. Open it again.'); await q.unroute('**/v2/day?*'); await tapped(tom, back);
  // (this phone still has the day that broke it, until it's had a good one)
  await open(q, `/day/${day}`); await until('it opens again', async () => { if (await q.locator('[data-day]').count()) return true; await q.getByRole('button', { name: 'Open it again' }).click({ timeout: 1000 }).catch(() => {}); return false; }); assert.equal(await q.getByText('This screen stopped working').count(), 0); quiet(maya, tom); await maya.close(); await tom.close();
});
test('whoever runs InFlite is told of a job that was given up on, tries it again, and it goes', { timeout: 90_000 }, async () => {
  const maya = await someone('Maya'), p = maya.page; await owns(maya); await turnOn(maya); const id = await p.evaluate(async (url) => { await hands.data.confirmThen(() => hands.data.call('hooks.make', { body: { url, events: ['item.made'] } })); return (await hands.data.call('hooks.list')).hooks[0]!.id; }, HOOK);
  // (as Cloudflare hands over what failed every time it was tried)
  hook.told.length = 0; const live = await s.mf.getWorker('live') as unknown as { queue(name: string, messages: object[]): Promise<{ outcome: string }> }; await live.queue('inflite2-jobs-dead', [{ id: 'job-that-failed', timestamp: new Date(), attempts: 1, body: { do: 'deliver', hook: id, id: 'dlv_again', body: '{"id":"dlv_again","events":[]}', tries: 0 } }]);
  const n = await reaches(maya, 'Something is going wrong'); assert.equal(n.body, 'Webhooks aren’t being told what changed.'); await tapped(maya, n); await p.getByRole('heading', { name: '1 thing needs you' }).waitFor(); await fine(p, 'given-up', { long: true }); assert.deepEqual(hook.told, []);
  await press(p, 'Try again: Telling a webhook what changed'); await says(p, 'It’s being tried again.'); await until('it’s told', () => hook.told, (l) => l.length === 1); assert.deepEqual(hook.told, ['dlv_again']); await p.getByRole('heading', { name: 'Everything’s working' }).waitFor(); assert.equal(await first('live', 'SELECT 1 FROM given_up'), null); quiet(maya); await maya.close();
});
test('somebody else changes their address: the letter to the old one puts it back, and has them out', { timeout: 120_000 }, async () => {
  const tom = await someone('Tom'), p = tom.page, [old, theirs] = ['tom@before.example', 'somebody@else.example'], to = async (email: string) => { await p.evaluate((email) => hands.data.confirmThen(() => hands.data.call('email.change', { body: { email } })), email); const code = /\d{6}/.exec((await letter(email, /code is \d{6}/)).subject)![0]; await p.evaluate((code) => hands.data.call('email.confirm', { body: { code } }), code); }; await to(old); await turnOn(tom); await to(theirs);
  assert.equal((await reaches(tom, 'Your email address was changed')).url, '/settings/access'); const link = /https?:\S+\/undo#[\w-]+/.exec((await letter(old, /was changed/)).text!)![0];
  // (he opens it wherever his mail is, where he isn't signed in. The browser it was done in is out as soon as that's done)
  const elsewhere = await browserOf(), q = elsewhere.page; await q.goto(new URL(link).pathname + new URL(link).hash); await title(q, 'Put your old email address back?'); await press(q, 'Put it back'); await title(q, 'Your address is back'); await fine(q, 'address-back'); await signedOut(p); assert.deepEqual(await first('identity', 'SELECT email FROM accounts WHERE id = ?', tom.account), { email: old });
  await title(p, 'Sign in to InFlite'); await press(p, 'Sign in with a passkey'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await open(p, '/settings/you'); await says(p, old); quiet(tom, elsewhere); await tom.close(); await elsewhere.close();
});

/* ---- leaving ---- */
/** How many rows name someone, in every table of every database, so that a table nobody thought of can't be missed. */
async function named(account: string): Promise<Record<string, number>> {
  const all: Record<string, number> = {}; for (const where of ['identity', 'core', 'mail', 'live'] as const) {
    const d = await db(where), { results } = await d.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations'").all<{ name: string; sql: string }>(), made = results.filter((t) => /^CREATE VIRTUAL/i.test(t.sql)).map((t) => t.name);
    // (a search's own tables hold words, each under its item's number: core's and mail's own tests see that those go)
    for (const { name } of results) { if (made.some((v) => name === v || name.startsWith(`${v}_`))) continue; const cols = (await d.prepare(`SELECT name FROM pragma_table_info('${name}')`).all<{ name: string }>()).results.map((c) => `instr(CAST("${c.name}" AS TEXT), ?1) > 0`); const n = await d.prepare(`SELECT count(*) n FROM "${name}" WHERE ${cols.join(' OR ')}`).bind(account).first<number>('n'); if (n) all[`${where}.${name}`] = n; }
  } return all;
}
const stored = async () => (await Promise.all((['core:FILES', 'mail:MAIL'] as const).map(async (x) => { const [of, name] = x.split(':') as [string, string]; return (await (await s.mf.getR2Bucket(name, of)).list()).objects.map((o) => `${of}:${o.key}`); }))).flat().sort();
test('let the days pass, and only they are gone: from every table, with a letter, and nobody else’s things are touched', { timeout: 240_000 }, async () => {
  const ada = await someone('Ada'), { space, url } = await ada.page.evaluate(async () => { const { space } = await hands.data.call('spaces.make', { body: { name: 'Allotment', kind: 'group' } }); return { space: space.id, url: (await hands.data.confirmThen(() => hands.data.call('invite.make', { body: { space: space.id, spaceRole: 'edit', role: 'member' } }))).url }; }), before = await stored(), tom = await someone('Tom', url), p = tom.page, q = ada.page;
  /** Something of every kind that's kept for someone. */
  const fill = async (who: Person, box: string) => {
    await turnOn(who); await allowed(s, who.account); await set('UPDATE accounts SET email = ?2, email_own = 1 WHERE id = ?1', who.account, `${box}@home.example`);
    const address = await who.page.evaluate(async ({ space, box, name }) => {
      const { call, items } = hands.data, make = async (x: Parameters<typeof items.make>[0]) => { await items.make(x).saved; }, starts = new Date(Date.now() + 7 * 864e5).toISOString(); await hands.session.newRecovery().then((r) => r.save());
      await make({ type: 'event', title: `${name}’s dentist`, starts, data: {} }); await make({ type: 'document', title: `${name}’s seeds`, data: { kind: 'note', body: '<p>Broad beans</p>' } }); await make({ type: 'task', title: `${name} turns the compost`, space, data: {} });
      const { upload } = await call('file.start', { body: { name: 'Plot.txt', size: 5, mime: 'text/plain' } }), to = `/v2/files/${encodeURIComponent(upload)}`, { etag } = await (await fetch(`${to}/parts/1`, { method: 'PUT', body: 'beans' })).json() as { etag: string }; await call('file.finish', { params: { id: upload }, body: { etags: [etag] } });
      await hands.data.confirmThen(() => call('connections.start', { params: { id: 'calendar-link' }, body: { fields: { url: 'https://club.example/fixtures.ics' } } })); await hands.data.confirmThen(() => call('hooks.make', { body: { url: 'https://club.example/hook', events: ['plan.done'] } })); await call('report.make', { body: { kind: 'problem', words: 'The week won’t open' } }); return (await call('mail.claim', { body: { name: box } })).address;
    }, { space, box, name: who.name }); await makeToken(who.page); await s.deliver('shop@post.example', address, `From: Shop <shop@post.example>\nTo: ${address}\nSubject: Your seeds\nMessage-ID: <${box}@post.example>\nDate: ${new Date().toUTCString()}\nContent-Type: text/plain; charset=utf-8\n\nThey’re on their way.`); await until('it’s in', () => first('mail', 'SELECT 1 FROM messages WHERE account = ?', who.account)); await until('the club’s fixtures come', () => who.page.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'event' } })).items.some((x) => x.title === 'Quiz night')));
  };
  await fill(tom, 'tom-leaves'); const his = (await stored()).filter((k) => !before.includes(k)); for (const x of ['core', 'mail']) assert.ok(his.some((k) => k.startsWith(`${x}:`)), `there’s a file of his in ${x}`); await fill(ada, 'ada-stays'); const had = await named(tom.account); for (const t of ['identity.accounts', 'identity.passkeys', 'identity.wraps', 'identity.tokens', 'identity.reports', 'core.items', 'core.members', 'core.journal', 'mail.messages', 'mail.addresses', 'live.connections', 'live.devices', 'live.hooks']) assert.ok(had[t], `there’s something to go in ${t}`);
  // he asks to go, and until the day he can still think better of it
  await open(p, '/settings/delete'); await p.getByRole('textbox').last().fill('delete my account'); await press(p, 'Delete my account'); await title(p, /^Your account will be deleted on/); await letter('tom-leaves@home.example', /will be deleted on/); await night(); await p.reload(); await title(p, /^Your account will be deleted on/); assert.ok(await first('identity', 'SELECT 1 FROM accounts WHERE id = ? AND gone IS NULL', tom.account)); assert.ok((await named(tom.account))['core.items']);
  // the days pass, and he's told once more
  await set('UPDATE accounts SET leaves = ? WHERE id = ?', Date.now() + DAY, tom.account); await s.tick('web', '*/10 * * * *'); await until('he’s told again', () => first<{ t: number | null }>('identity', 'SELECT leaves_told t FROM accounts WHERE id = ?', tom.account), (x) => x?.t); await until('by a letter', async () => (await s.sent()).filter((m) => [m.to].flat().includes('tom-leaves@home.example') && /will be deleted on/.test(m.subject)), (l) => l.length === 2);
  await set('UPDATE accounts SET leaves = ?, leaves_told = ? WHERE id = ?', Date.now() - MIN, Date.now() - 2 * DAY - MIN, tom.account); const hers = await named(ada.account), files = await stored(), lists = (x: Page) => x.evaluate(async () => (await hands.data.call('items.list', { query: { limit: 100 } as never })).items.map((i) => i.title).sort()), things = await lists(q); await night();
  await until('he’s gone', async () => !await first('identity', 'SELECT 1 FROM accounts WHERE id = ?', tom.account)); await letter('tom-leaves@home.example', /has been deleted/); assert.deepEqual(await named(tom.account), {}, 'nothing anywhere names him');
  // he's signed out the next time he looks, and there's nothing to go back in to
  await p.reload(); await signedOut(p); await title(p, 'Sign in to InFlite'); await press(p, 'Sign in with a passkey'); await says(p, /^InFlite doesn’t know that passkey\./); await fine(p, 'gone');
  // everything of hers is as it was
  // (what he'd added for everyone names her now, who runs it)
  // (`cache` has only a mark that her own daily tidying has been done, which may come at any moment)
  const lasting = ({ 'core.cache': _, ...x }: Record<string, number>) => x; assert.deepEqual(lasting(await named(ada.account)), { ...lasting(hers), 'core.items': hers['core.items']! + 1 }); assert.deepEqual(await lists(q), things); assert.ok(things.includes('Tom turns the compost')); assert.deepEqual(await until('his files are gone', stored, (l) => !l.some((k) => his.includes(k))), files.filter((k) => !his.includes(k)), 'and hers are there'); await open(q, `/space/${space}`); await says(q, 'Tom turns the compost'); await makeToken(q); await reaches(ada, MADE, 2); quiet(tom, ada); await tom.close(); await ada.close();
});
