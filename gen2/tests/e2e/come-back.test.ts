// Coming back in with nothing: a code to an address, a link from whoever runs InFlite, stopping one, and starting with a new key; then getting in touch,
// and what's let in. In a real browser against the six real Workers. SHOTS=<folder> keeps a photograph of every state.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import type { Browser, Page } from 'playwright'; import { hashText, newId, secret } from '@inflite/server'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs';
import { PHONE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

let s: Stack, b: Browser; const out = process.env.SHOTS ?? mkdtempSync(at(tmpdir(), 'back-')), opened: Device[] = [], DAY = 864e5, MIN = 60e3;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const fine = async (p: Page, name: string) => assert.deepEqual(await look(p, name, out, { big: true }), []), title = (p: Page, name: string | RegExp) => p.getByRole('heading', { level: 1, name }).waitFor(), press = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).click(), says = (p: Page, words: string | RegExp) => p.getByText(words).first().waitFor();
const fresh = async (path: string) => { const d = await device(b, s, { ...PHONE, path }); d.context.setDefaultTimeout(8000); opened.push(d); return d; }, sql = async (q: string, ...v: unknown[]) => (await s.db('identity')).prepare(q).bind(...v).run();
/** Someone who has an account, and an address on it that's theirs, and has lost everything they got in with. `trusts`: they'd chosen someone. */
async function lost(name: string, email: string, { recovery = false, note = false } = {}) {
  const d = await device(b, s, PHONE), { account } = await join(d, await s.invite(), name); let code = '';
  if (recovery) code = await d.page.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; });
  if (note) await d.page.evaluate(async () => { const id = hands.data.newId('document'); await hands.data.items.make({ id, type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: await hands.session.sealNote({ id, title: 'Present ideas', body: '<p>A kite</p>' }) } }).saved; });
  await d.close(); if (!recovery) for (const t of ['passkeys', 'wraps']) await sql(`DELETE FROM ${t} WHERE account = ?`, account); await sql('DELETE FROM sessions WHERE account = ?', account); await sql('UPDATE accounts SET email = ?, email_own = 1 WHERE id = ?', email, account); return { account, code };
}
/** A link as whoever runs InFlite makes one, and the way to stop it. */
async function link(account: string, ready = Date.now(), expires = ready + DAY) {
  const id = newId('bk'), code = secret(), stop = secret(24); await sql('INSERT INTO backs (id, account, by, hash, stop, session, ready, created, expires) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)', id, account, 'owner', await hashText(`${id}.${code}`), await hashText(stop), ready, Date.now(), expires);
  return { id, in: `/welcome/back#${id}.${code}`, stop: `/welcome/stop#${id}.${stop}` };
}
/** The code in the last email to an address. */
async function codeTo(email: string) { for (let i = 0; i < 100; i++) { const all = (await s.sent()).filter((m) => JSON.stringify(m).includes(email)), c = /\b(\d{6})\b/.exec(all.at(-1)?.subject ?? '')?.[1]; if (c) return c; await new Promise((r) => setTimeout(r, 100)); } throw new Error('no code came'); }

test('back in with a code sent to an address, and a passkey made before anything else', { timeout: 150_000 }, async () => {
  await lost('Tom Reyes', 'tom@reyes.example'); const d = await fresh('/signin'), p = d.page; await p.getByRole('link', { name: 'I can’t get in' }).click(); await title(p, 'Get back in'); await fine(p, 'recover'); await press(p, /^An email to the address I used/);
  await title(p, 'What address did you use?'); await p.waitForFunction(() => document.activeElement?.tagName === 'INPUT'); assert.ok(await p.getByRole('button', { name: 'Send a code' }).isDisabled()); await fine(p, 'email-1');
  await d.context.setOffline(true); await says(p, 'Getting back in needs a connection.'); await p.getByLabel('Your email address').fill('tom@reyes.example'); assert.ok(await p.getByRole('button', { name: 'Send a code' }).isDisabled()); await fine(p, 'email-offline'); await d.context.setOffline(false);
  await press(p, 'Send a code'); await title(p, 'Type the code'); await says(p, 'If that address can be used to get in, a code’s on its way. It works for 15 minutes.'); assert.equal(new URL(p.url()).pathname, '/welcome/back'); await fine(p, 'email-2');
  const code = await codeTo('tom@reyes.example'), wrong = code === '111111' ? '222222' : '111111'; await p.getByLabel('Six-digit code').fill(wrong); await press(p, 'Go on'); await p.locator('[aria-invalid=true]').waitFor(); await fine(p, 'email-wrong');
  // (the phone let the page go while they were reading the email)
  await p.reload(); await title(p, 'Type the code'); await p.getByLabel('Six-digit code').fill(`${code.slice(0, 3)} ${code.slice(3)}`); await press(p, 'Go on');
  await title(p, 'Welcome back, Tom Reyes'); assert.equal(await p.getByRole('button', { name: 'Not now' }).count(), 0, 'this can’t be left for later'); await fine(p, 'back-passkey'); assert.equal(new URL(p.url()).hash, '');
  await p.goto('/'); await says(p, 'You don’t have a passkey yet'); await fine(p, 'day-no-passkey'); await p.getByRole('link', { name: 'Make one' }).click(); await title(p, 'Welcome back, Tom Reyes');
  // (there was a key, and nothing here opens it)
  await press(p, 'Make a passkey'); await title(p, 'Open your notes and messages'); await says(p, 'Your sealed notes and old messages are locked with a key this device doesn’t have.'); assert.equal(await p.evaluate(() => hands.data.me.value?.has.passkeys), 1); await fine(p, 'no-key-none');
  await press(p, 'Start with a new key'); await title(p, 'Start with a new key?'); await says(p, /We keep your earlier key for 30 days, so if your recovery key or an old device turns up by \d+ \w+/); await fine(p, 'start-again'); await press(p, 'Back'); await press(p, 'Not now'); await p.waitForFunction(() => location.pathname === '/'); assert.equal(await p.getByText('You don’t have a passkey yet').count(), 0);
  await p.goto('/settings/recovery'); await p.getByRole('link', { name: 'I can’t open them' }).click(); await title(p, 'Open your notes and messages'); assert.deepEqual(d.errors, []);
});
test('someone who has never been here makes their key with the one passkey, and nobody’s offered the older InFlite once it’s shut', { timeout: 90_000 }, async () => {
  const { account } = await lost('Nan Lane', 'nan@lane.example'), l = await link(account); await sql('DELETE FROM sealed WHERE account = ?', account); await sql('UPDATE accounts SET epoch = 0, box = NULL, sign = NULL, waiting = ? WHERE id = ?', Date.now(), account);
  // (whether it's shut is pretended: identity doesn't say yet)
  const d = await fresh('/'), p = d.page; await title(p, 'Sign in to InFlite'); await p.getByRole('button', { name: 'Carry on from the older InFlite' }).waitFor(); await p.route('**/v2/signin/current/look', (r) => r.fulfill({ json: { name: null, known: false, same: false, at: null, shut: true } })); await p.goto('/signin'); await p.reload(); await title(p, 'Sign in to InFlite'); await p.getByRole('button', { name: 'Carry on from the older InFlite' }).waitFor({ state: 'detached' }); await fine(p, 'signin-shut');
  await p.goto(l.in); await press(p, 'Come in'); await title(p, 'Welcome back, Nan Lane'); await press(p, 'Make a passkey'); await title(p, 'Choose a way back in'); assert.equal(await p.evaluate(() => hands.session.keyState.value), 'open'); assert.deepEqual(d.errors, []);
});
test('an address nobody has says just the same', { timeout: 60_000 }, async () => {
  const d = await fresh('/recover'), p = d.page; await press(p, /^An email to the address I used/); await p.getByLabel('Your email address').fill('nobody@reyes.example'); await p.keyboard.press('Enter'); await says(p, 'If that address can be used to get in, a code’s on its way. It works for 15 minutes.'); await p.getByLabel('Six-digit code').fill('123456'); await p.keyboard.press('Enter'); await says(p, 'That code isn’t right, or it’s run out. Check it, or ask for another.');
  await press(p, 'Ask for another'); await title(p, 'What address did you use?'); await press(p, 'Other ways back in'); await title(p, 'Get back in'); assert.deepEqual(d.errors, []);
});
test('a link from whoever runs InFlite waits for its time, works once, and leaves the address', { timeout: 150_000 }, async () => {
  const { account, code } = await lost('Ada Lind', 'ada@lind.example', { recovery: true, note: true }), held = await link(account, Date.now() + DAY), d = await fresh(held.in), p = d.page; await title(p, 'Come back in to InFlite?'); await fine(p, 'link'); await press(p, 'Come in'); await title(p, 'Not quite yet'); await says(p, /^This starts working on \w+ at \d\d:\d\d\.$/); await fine(p, 'link-held');
  // (asked again too soon, it stays where it is and only waits)
  await p.evaluate(() => { const seen: string[] = []; Object.assign(globalThis, { seen }); new MutationObserver(() => seen.push(document.querySelector('h1')?.textContent ?? '')).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }); }); await press(p, 'Try again'); await p.getByRole('button', { name: 'Looking' }).waitFor({ state: 'detached' }); await p.waitForTimeout(500); assert.deepEqual(await p.evaluate(() => [...new Set((globalThis as unknown as { seen: string[] }).seen)]), ['Not quite yet']);
  await sql('UPDATE backs SET ready = ? WHERE id = ?', Date.now() - 1, held.id); await press(p, 'Try again'); await title(p, 'Welcome back, Ada Lind'); assert.equal(new URL(p.url()).hash, '', 'what gets someone in isn’t left in the address'); await p.reload(); await title(p, 'Welcome back, Ada Lind');
  await press(p, 'Make a passkey'); await title(p, 'Open your notes and messages'); await fine(p, 'no-key'); assert.ok(await p.getByRole('button', { name: 'I have neither' }).isVisible()); await press(p, /^Use a recovery key/); await title(p, 'Your recovery key'); await p.getByLabel('Recovery key').fill('ABCD-EFGH'); await press(p, 'Open them'); await p.locator('[aria-invalid=true]').waitFor(); await fine(p, 'no-key-recovery');
  await p.getByLabel('Recovery key').fill(code); await press(p, 'Open them'); await p.waitForFunction(() => location.pathname === '/'); assert.equal(await p.evaluate(async () => { const [i] = (await hands.data.call('items.list', { query: { type: 'document' } })).items; return (await hands.session.openSealed(i!)).title; }), 'Present ideas');
  // (opened again: here by whoever's in, and anywhere else once it's been used)
  await p.goto(held.in); await title(p, 'You’re already signed in'); await fine(p, 'link-already'); const e = await fresh(held.in), q = e.page; await press(q, 'Come in'); await title(q, 'That link’s been used or has run out'); await fine(q, 'link-used');
  await q.goto('/welcome/back#half'); await q.reload(); await title(q, 'That link isn’t whole'); await fine(q, 'link-half'); assert.deepEqual([...d.errors, ...e.errors], []);
});
test('a way in is stopped from the email about it, which says nothing of whose it is', { timeout: 90_000 }, async () => {
  const { account } = await lost('Maya Okafor', 'maya@okafor.example'), l = await link(account), d = await fresh(l.stop), p = d.page; await title(p, 'Stop someone getting into this account?'); assert.ok(!/Maya|okafor/i.test(await p.locator('main').innerText())); await fine(p, 'stop'); await press(p, 'Stop it'); await title(p, 'Stopped'); await says(p, 'Whoever it was can’t get any further with it.'); await fine(p, 'stopped');
  const e = await fresh(l.in), q = e.page; await press(q, 'Come in'); await title(q, 'That link’s been used or has run out'); await p.goto('/welcome/stop#bk_none.nothinghere'); await p.reload(); await press(p, 'Stop it'); await title(p, 'Stopped'); assert.deepEqual([...d.errors, ...e.errors], []);
});
test('anyone can write to whoever runs InFlite, and nothing written is lost with the connection', { timeout: 90_000 }, async () => {
  const d = await fresh('/contact'), p = d.page; await title(p, 'Get in touch'); await fine(p, 'contact'); await p.getByLabel('Your name').fill('Nan Lane'); await p.getByLabel('Your email address').fill('nan@lane.example'); await d.context.setOffline(true); await p.getByLabel('Your message').fill('I can’t find the invitation.'); await says(p, 'You’re offline.'); assert.ok(await p.getByRole('button', { name: 'Send' }).isDisabled()); await fine(p, 'contact-offline');
  await d.context.setOffline(false); assert.equal(await p.getByLabel('Your message').inputValue(), 'I can’t find the invitation.'); await press(p, 'Send'); await title(p, 'Sent'); await says(p, 'If it needs an answer, it’ll come to nan@lane.example.'); await fine(p, 'contact-sent'); const { results } = await (await s.db('identity')).prepare('SELECT name, email, words FROM letters').all(); assert.deepEqual(results, [{ name: 'Nan Lane', email: 'nan@lane.example', words: 'I can’t find the invitation.' }]);
  await p.goto('/privacy'); await says(p, 'shows it to no one else who uses InFlite'); await says(p, 'The rest is kept private, but not locked against whoever runs InFlite.'); await fine(p, 'privacy'); await p.getByRole('link', { name: 'get in touch', exact: true }).click(); await title(p, 'Get in touch'); assert.deepEqual(d.errors, []);
});
test('an assistant is a row in Tools, with what it’s done and may do, and ended from there', { timeout: 90_000 }, async () => {
  const d = await fresh('/'), p = d.page, { account } = await join(d, await s.invite(), 'Maya'), now = Date.now(); await sql('INSERT INTO apps (id, account, name, scopes, hash, created, used, site) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'app_1', account, 'Claude', '["day:read","plans:write"]', 'x', now - 9 * DAY, now - 5 * MIN, s.url);
  for (const [route, n] of [['day.get', 12], ['search', 3]] as const) await sql('INSERT INTO uses (account, access, route, day, n) VALUES (?, ?, ?, ?, ?)', account, 'app_1', route, new Date(now).toISOString().slice(0, 10), n);
  await p.goto('/settings/tools'); await says(p, /^Read your day and searched, last \d min ago\.$/); await fine(p, 'tools'); await press(p, 'Claude'); const sheet = p.getByRole('dialog'); await sheet.getByText('Read your day 12 times, searched 3 times.').waitFor(); await fine(p, 'tools-one'); await sheet.getByRole('button', { name: 'End its access' }).click(); await sheet.waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Claude' }).waitFor({ state: 'detached' }); assert.deepEqual(d.errors, []);
});
test('someone whose passkey was on this device all along uses that one, and is never stuck', { timeout: 90_000 }, async () => {
  const d = await device(b, s, PHONE); opened.push(d); d.context.setDefaultTimeout(8000); const p = d.page, { account } = await join(d, await s.invite(), 'Ada Lind'); await sql('DELETE FROM sessions WHERE account = ?', account); const l = await link(account); await p.goto(l.in); await p.reload(); await p.waitForFunction(() => hands.data.state.value === 'out');
  await press(p, 'Come in'); await title(p, 'Welcome back, Ada Lind'); await press(p, 'Make a passkey'); await says(p, 'This device already has a passkey for InFlite.'); await fine(p, 'back-has-one'); await press(p, 'Use one I already have'); await p.waitForFunction(() => location.pathname === '/');
  assert.equal(await p.evaluate(() => hands.session.keyState.value), 'open'); assert.equal(await p.evaluate(() => hands.data.kept.get('back')), undefined, 'it’s signed in with a passkey now, not a link'); assert.deepEqual(d.errors, []);
});
test('let in from another tab, a page that was asking says so', { timeout: 90_000 }, async () => {
  const { account } = await lost('Tom Reyes', 'tom2@reyes.example'), l = await link(account), d = await fresh(l.in), p = d.page; await title(p, 'Come back in to InFlite?'); const q = await d.tab(l.in); await press(q, 'Come in'); await title(q, 'Welcome back, Tom Reyes'); await title(p, 'You’re already signed in'); assert.deepEqual(d.errors, []);
});
test('one that’s stopped says nothing of the next: each is stopped by itself', { timeout: 90_000 }, async () => {
  const { account } = await lost('Maya Okafor', 'maya2@okafor.example'), one = await link(account), two = await link((await lost('Nan Lane', 'nan2@lane.example')).account), d = await fresh(one.stop), p = d.page, was = async (id: string) => (await (await s.db('identity')).prepare('SELECT stopped FROM backs WHERE id = ?').bind(id).first<number | null>('stopped')) !== null;
  await press(p, 'Stop it'); await title(p, 'Stopped'); assert.deepEqual([await was(one.id), await was(two.id)], [true, false]);
  // (as a notification opens it, in the page that's there already)
  await p.evaluate((to) => hands.router.go(to), two.stop); await title(p, 'Stop someone getting into this account?'); await press(p, 'Stop it'); await title(p, 'Stopped'); assert.equal(await was(two.id), true); assert.deepEqual(d.errors, []);
});
test('someone who’s signed in is known on the contact page, and what a program fills in goes nowhere', { timeout: 90_000 }, async () => {
  const d = await fresh('/'), p = d.page, { account } = await join(d, await s.invite(), 'Tom Reyes'), kept = async () => (await (await s.db('identity')).prepare('SELECT name, email, words FROM letters WHERE name LIKE ?').bind('Tom%').all()).results; await sql('UPDATE accounts SET email = ?, email_own = 1 WHERE id = ?', 'tom3@reyes.example', account);
  await p.goto('/contact'); await p.waitForFunction(() => document.querySelector<HTMLInputElement>('input[type=email]')?.value === 'tom3@reyes.example'); assert.equal(await p.getByLabel('Your name').inputValue(), 'Tom Reyes'); await p.getByLabel('Your message').fill('x'.repeat(4000)); await says(p, 'That’s as long as it can be, so check the end of it.'); await p.getByLabel('Your message').fill('Buy this'); assert.equal(await p.getByLabel('Leave this empty').isVisible(), false);
  await p.evaluate(() => { const x = document.querySelector<HTMLInputElement>('input[name=sent]')!; x.value = 'https://club.example'; x.dispatchEvent(new Event('input', { bubbles: true })); }); await press(p, 'Send'); await title(p, 'Sent'); assert.deepEqual(await kept(), []);
  await p.goto('/contact'); await p.reload(); await p.getByLabel('Your message').fill('Where’s my invitation?'); await press(p, 'Send'); await title(p, 'Sent'); assert.deepEqual(await kept(), [{ name: 'Tom Reyes', email: 'tom3@reyes.example', words: 'Where’s my invitation?' }]); assert.deepEqual(d.errors, []);
});
