// Coming in as someone who's here already: an invitation, a passkey from the old address, and an email address that was changed.
// The older InFlite is stood in for here, by what the front door says of it; b1-gen1.test.ts tries it with the real one.
// SHOTS=<folder> keeps a photograph of each step.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs'; import { hashText } from '../../packages/server/src/seal.ts';
import { PHONE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';

let s: Stack, b: Browser, maya: Device, tom: Device, garden: string, mayas: string; const out = process.env.SHOTS ?? mkdtempSync(at(tmpdir(), 'coming-in-'));
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); [maya, tom] = [await someone(), await someone()];
  mayas = (await join(maya, await s.invite(), 'Maya')).account; await join(tom, await s.invite(), 'Tom'); garden = await tom.page.evaluate(async () => (await hands.data.call('spaces.make', { body: { name: 'Allotment', kind: 'group' } })).space.id);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

let homes = 0;
/** A new browser, at a home of its own, so that nobody's minute is anybody else's. */
async function someone(path = '/', o: Parameters<typeof device>[2] = {}): Promise<Device> { const d = await device(b, s, { ...PHONE, path, ...o, extraHTTPHeaders: { 'cf-connecting-ip': `192.0.2.${++homes}` } }); d.context.setDefaultTimeout(10_000); return d; }
const title = (p: Page, name: string | RegExp) => p.getByRole('heading', { level: 1, name, exact: true }).waitFor(), press = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).click(), sheet = (p: Page) => p.getByRole('dialog'), says = (p: Page, text: string | RegExp) => p.getByText(text).first().waitFor(), fine = async (p: Page, name: string) => assert.deepEqual(await look(p, name, out, { big: true }), []);
const invites = (body: object, who = tom) => who.page.evaluate(async (body) => (await hands.data.confirmThen(() => hands.data.call('invite.make', { body: body as never }))).url, body), toGarden = () => invites({ space: garden, spaceRole: 'edit', role: 'member' });
const spaces = (p: Page) => p.evaluate(async () => (await hands.data.call('spaces.list')).spaces.filter((x) => x.kind !== 'private').map((x) => x.name)), toast = (p: Page, text: string) => p.locator('.i-toast').filter({ hasText: text }).first().waitFor(), accounts = async () => (await (await s.db('identity')).prepare('SELECT COUNT(*) AS n FROM accounts').first<number>('n'))!;
const path = (p: Page, to: string) => p.waitForURL((u) => u.pathname === to);

/* ---- an invitation ---- */
test('an invitation, already here: one tap, in the space, and still one account', { timeout: 60_000 }, async () => {
  const p = maya.page, n = await accounts(), link = await toGarden(); await p.goto(link); await title(p, 'Tom invited you to Allotment'); await says(p, 'You’re signed in as Maya.'); await says(p, 'You’ll join Allotment, a group. You can leave at any time.'); await fine(p, 'invited-here');
  await press(p, 'Join as Maya'); await path(p, `/space/${garden}`); await toast(p, 'You’re in Allotment'); await p.getByRole('heading', { name: 'Allotment' }).first().waitFor(); assert.deepEqual(await spaces(p), ['Allotment']); assert.equal(await accounts(), n);
  // (it's gone from this browser, and the same link says what's become of it)
  await p.goto('/join'); await title(p, 'Open your invitation'); await p.goto(link); await title(p, 'This invitation can’t be used'); await press(p, 'Open Today'); await path(p, '/');
  // (another to where she is already)
  await p.goto(await toGarden()); await press(p, 'Join as Maya'); await path(p, `/space/${garden}`); await toast(p, 'You’re already in Allotment'); assert.deepEqual(maya.errors, []);
});
test('one with nothing in it for them is left for somebody else, and their own isn’t used up', { timeout: 60_000 }, async () => {
  const p = maya.page, link = await invites({ role: 'member' }); await p.goto(link); await title(p, 'You already have everything this invitation gives'); await says(p, 'You can pass it on to someone else.'); await fine(p, 'invited-nothing'); await press(p, 'Open Today'); await path(p, '/');
  const d = await someone(), q = d.page; await q.goto(link); await title(q, 'Tom invited you to InFlite');
  await tom.page.goto(await toGarden()); await press(tom.page, 'Join as Tom'); await title(tom.page, 'This is your own invitation'); await says(tom.page, 'Give this link to the person it’s for.'); assert.equal(await tom.page.getByLabel('The invitation').inputValue().catch(() => tom.page.getByText('/join#').innerText()), tom.page.url()); assert.equal(await tom.page.getByRole('button', { name: 'Join as Tom' }).count(), 0); await fine(tom.page, 'invited-own'); await press(tom.page, 'Open Today'); await path(tom.page, '/'); await d.close();
});
test('someone else’s browser: they sign out, after being asked, and the invitation is still there to join with', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page; await join(d, await s.invite(), 'Ada'); await p.goto(await toGarden()); await press(p, 'I’m someone else'); await sheet(p).getByText('This invitation stays open', { exact: false }).waitFor(); await fine(p, 'invited-other'); await press(p, 'Stay signed in'); await sheet(p).waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => hands.data.me.value?.name), 'Ada');
  await press(p, 'I’m someone else'); await press(p, 'Sign out'); await title(p, 'Tom invited you to InFlite'); await fine(p, 'invited-new'); assert.equal(await p.getByText('Already have InFlite?').count(), 0, 'there’s a button for that');
  // (and she can come back in after all, and use it)
  await p.getByRole('link', { name: /^I already use InFlite/ }).click(); await title(p, 'Sign in to InFlite'); await says(p, 'Sign in first. Then you can use your invitation.'); await fine(p, 'invited-signin'); await p.getByRole('link', { name: 'Back to your invitation' }).click(); await title(p, 'Tom invited you to InFlite'); await p.getByRole('link', { name: /^I already use InFlite/ }).click();
  await press(p, 'Sign in with a passkey'); await title(p, 'Tom invited you to Allotment'); await press(p, 'Join as Ada'); await path(p, `/space/${garden}`); assert.deepEqual(await spaces(p), ['Allotment']); assert.deepEqual(d.errors, []); await d.close();
});
test('a guest is given all of InFlite, and a space that couldn’t be opened to somebody says who to ask', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page; await join(d, await invites({ space: garden, spaceRole: 'view', role: 'guest' }), 'Gil'); await p.goto(await invites({ role: 'member' })); await title(p, 'Tom invited you to InFlite'); await says(p, 'You’re a guest now. This gives you all of InFlite.'); await press(p, 'Join as Gil'); await path(p, '/'); await toast(p, 'You have all of InFlite now'); await p.waitForFunction(() => hands.data.me.value?.role === 'member');
  // (as when whoever sent it has left the space since, a moment before it was used)
  await p.route('**/v2/invites/accept', (r) => r.fulfill({ json: { space: { name: 'Shed', kind: 'group' }, already: false } })); await p.goto(await toGarden()); await press(p, 'Join as Gil'); await title(p, 'You couldn’t be added to Shed'); await says(p, 'The invitation has been used, but Shed isn’t open to you. Ask Tom to add you to it.'); await fine(p, 'invited-shut'); await press(p, 'Open Today'); await path(p, '/'); assert.deepEqual(d.errors, []); await d.close();
});
test('new here: the name, a passkey, and in the space with it', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page; await p.goto(await toGarden()); await press(p, /^I’m new here/); await title(p, 'What should people call you?'); await p.waitForFunction(() => document.activeElement?.tagName === 'INPUT'); await says(p, 'Already have InFlite? Sign in, and this invitation still works.'); await press(p, 'Back'); await press(p, /^I’m new here/);
  await p.getByLabel('Your name').fill('Uma'); await press(p, 'Create account'); await title(p, 'Choose a way back in'); await press(p, 'Do this later'); await press(p, 'Open Today'); await path(p, '/'); assert.deepEqual(await spaces(p), ['Allotment']); await p.goto('/join'); await title(p, 'Open your invitation'); assert.deepEqual(d.errors, []); await d.close();
});
test('with no connection it waits, and opens by itself; and another link opened over it is the one that counts', { timeout: 60_000 }, async () => {
  const [one, two] = [await toGarden(), await invites({ role: 'member' })], d = await someone('/signin'), p = d.page; await title(p, 'Sign in to InFlite'); await d.context.setOffline(true); await p.evaluate((to) => hands.router.go(to), new URL(one).pathname + new URL(one).hash); await title(p, 'Your invitation couldn’t be opened'); await says(p, /^Opening an invitation needs a connection\./); await fine(p, 'invited-offline');
  await d.context.setOffline(false); await title(p, 'Tom invited you to InFlite'); await says(p, /^You’ll join Allotment/); await p.evaluate((h) => { location.hash = h; }, new URL(two).hash); await says(p, /^You’ll have a day of your own here\./); await d.close();
});
test('one that somebody else uses first is gone for the second, with a way on, and isn’t kept', { timeout: 60_000 }, async () => {
  const link = await toGarden(), [d, e] = [await someone(), await someone()], [p, q] = [d.page, e.page]; await join(d, await s.invite(), 'Hal'); await p.goto(link); await title(p, 'Tom invited you to Allotment'); await q.goto(link); await press(q, /^I’m new here/); await q.getByLabel('Your name').fill('Ivo');
  await press(p, 'Join as Hal'); await path(p, `/space/${garden}`); await press(q, 'Create account'); await title(q, 'This invitation can’t be used'); await says(q, /^That invitation has been used, taken back or run out\./); await q.goto('/signin'); await title(q, 'Sign in to InFlite'); assert.ok(await q.getByRole('link', { name: 'I have an invitation' }).isVisible(), 'and nothing here still speaks of it'); assert.deepEqual([...d.errors, ...e.errors], []); await d.close(); await e.close();
});
test('the same link opened again over itself opens again', { timeout: 60_000 }, async () => {
  const link = await toGarden(), d = await someone('/join'), p = d.page; await p.getByLabel('Invitation link').fill(link); await press(p, 'Continue'); await title(p, 'Tom invited you to InFlite'); await p.evaluate((h) => { location.hash = h; }, new URL(link).hash); await p.waitForFunction(() => location.hash.length > 1); await still(p); await title(p, 'Tom invited you to InFlite'); await d.close();
});
/** Someone with an account here, whose browser is signed in to the older InFlite and not to this one. */
async function signedInThere(name: string) {
  const d = await someone(), p = d.page; await join(d, await s.invite(), name); const jar = await d.context.cookies(), there = { name: name as string | null, down: false }; await d.context.clearCookies(); await p.reload(); await title(p, 'Sign in to InFlite');
  await d.context.route('**/v2/signin/current/look', (r) => there.down ? r.abort() : r.fulfill({ json: { name: there.name, known: true, same: false, at: new Date().toISOString() } }));
  await d.context.route('**/v2/signin/current', async (r) => { await d.context.addCookies(jar); const me = await (await d.context.request.get(`${s.url}/v2/me`, { headers: { 'cf-connecting-ip': `192.0.2.${homes}` } })).json() as object; await r.fulfill({ json: { me, sealed: [], first: false } }); }); return { d, p, there };
}
test('signed in to the older InFlite: a look that fails takes nothing away, and stopping half way loses nothing', { timeout: 60_000 }, async () => {
  const { d, p, there } = await signedInThere('Jan'), n = await accounts(); await p.goto(await toGarden()); await title(p, 'Tom invited you to Allotment'); const carry = p.getByRole('button', { name: 'Carry on as Jan' }); await carry.waitFor(); await says(p, 'You already have an InFlite account, and everything in it comes with you.'); await fine(p, 'invited-there');
  there.down = true; const looked = p.waitForEvent('requestfailed', (r) => r.url().endsWith('/look')); await back(p); await looked; await still(p); assert.ok(await carry.isVisible()); there.down = false;
  // (somebody else by the time it's pressed: nobody's carried on as whoever isn't on the button)
  there.name = 'Tom'; await carry.click(); await says(p, 'The older InFlite is signed in as Tom in this browser now.'); assert.equal(await p.evaluate(() => hands.data.me.value), null); there.name = 'Jan'; await back(p); await carry.waitFor();
  // (they're in, and then it couldn't be used)
  await p.route('**/v2/invites/accept', (r) => r.fulfill({ status: 503, json: { error: { code: 'busy', message: 'InFlite is busy. Try again in a moment.' } } }), { times: 1 }); await carry.click(); await says(p, 'You’re signed in as Jan.'); await says(p, 'InFlite is busy. Try again in a moment.'); await press(p, 'Join as Jan'); await path(p, `/space/${garden}`); await toast(p, 'You’re in Allotment'); assert.equal(await accounts(), n); assert.deepEqual(d.errors, []); await d.close();
});
test('someone who says they’re someone else isn’t offered the older account of whoever they’re not', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page; await join(d, await s.invite(), 'Kit'); await d.context.route('**/v2/signin/current/look', (r) => r.fulfill({ json: { name: 'Kit', known: true, same: true, at: new Date().toISOString() } })); await p.goto(await toGarden()); await press(p, 'I’m someone else'); await press(p, 'Sign out');
  await title(p, 'Tom invited you to InFlite'); assert.equal(await p.getByRole('button', { name: 'Carry on as Kit' }).count(), 0); assert.ok(await p.getByRole('button', { name: /^I’m new here/ }).isVisible()); await d.close();
});

/* ---- a passkey from the old address ---- */
interface There { name: string | null; same: boolean; at: string | null }
/** Someone whose only passkey is from the old address, signed in here for an hour: this browser refuses it, as a real one would. */
async function fromBefore(name: string, o: { recovery?: boolean } = {}) {
  const d = await someone(), p = d.page, { account } = await join(d, await s.invite(), name), db = await s.db('identity'), there: { now: There } = { now: { name: null, same: false, at: null } }, code = o.recovery ? await p.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; }) : '';
  const older = () => db.prepare('UPDATE sessions SET proved = 1 WHERE account = ?').bind(account).run(); await db.prepare("UPDATE accounts SET gen1 = ?2, gen1_made = 0 WHERE id = ?1").bind(account, `there-${account}`).run(); await db.prepare('UPDATE passkeys SET rp = ?2 WHERE account = ?1').bind(account, 'georgefarrowgreen.com').run(); await older();
  await d.context.route('**/v2/signin/current/look', (r) => r.fulfill({ json: { known: there.now.same, ...there.now } }));
  let carried = 0; await d.context.route('**/v2/signin/current', async (r) => { carried++; await db.prepare('UPDATE sessions SET proved = ?2 WHERE account = ?1').bind(account, Date.parse(there.now.at!)).run(); const me = await (await d.context.request.get(`${s.url}/v2/me`, { headers: { 'cf-connecting-ip': `192.0.2.${homes}` } })).json() as object; await r.fulfill({ json: { me, sealed: [], first: false } }); });
  // (what's at the older InFlite's own address: only that they went there is wanted)
  await d.context.route('https://inflite.ai/auth', (r) => r.fulfill({ contentType: 'text/html', body: '<title>Sign in</title>Sign in' }));
  await p.goto('/settings/access'); await p.waitForFunction(() => hands.data.me.value?.has.older === 'here'); await still(p); return { d, p, account, there, code, older, carried: () => carried };
}
/** Something that needs them to show it's them, from a tap of theirs, as every one does. */
const token = (p: Page) => p.evaluate(() => { const w = globalThis as { got?: string }; w.got = undefined; void hands.data.confirmThen(() => hands.data.call('invite.make', { body: { role: 'guest', name: 'Vera' } })).then((x) => { w.got = x.url; }, (e: Error) => { w.got = `no: ${e.message}`; }); }), got = (p: Page) => p.waitForFunction(() => (globalThis as { got?: string }).got).then((h) => h.jsonValue());
const back = (p: Page) => p.evaluate(() => { dispatchEvent(new Event('focus')); });
const OLD = 'Your passkey is from InFlite’s old address';

test('an old passkey: the sheet, the way there and back, and the very thing they asked for is done', { timeout: 60_000 }, async () => {
  const { d, p, there, carried } = await fromBefore('Wren'); await token(p); const box = p.getByRole('dialog', { name: OLD }); await box.waitFor(); await says(p, 'This browser can’t use it here. Sign in to the older InFlite once, and you’ll carry on from where you were.'); await fine(p, 'older');
  const tab = d.context.waitForEvent('page'); await press(p, 'Sign in to the older InFlite'); assert.equal((await tab).url(), 'https://inflite.ai/auth'); await (await tab).close(); await back(p); await p.getByRole('button', { name: 'I’ve signed in' }).waitFor(); assert.equal(await box.getByRole('status').count(), 0, 'nobody there yet: it stays as it was');
  await press(p, 'I’ve signed in'); await says(p, 'InFlite can’t see that you’re signed in there. Sign in with this browser, then come back.'); await fine(p, 'older-nobody'); assert.equal(carried(), 0);
  there.now = { name: 'Wren', same: true, at: new Date().toISOString() }; await back(p); await box.waitFor({ state: 'detached' }); assert.match(await got(p) as string, /\/join#/); assert.equal(carried(), 1); assert.equal(await p.evaluate(() => hands.session.keyState.value), 'open', 'what was open here still is'); assert.deepEqual(d.errors, []); await d.close();
});
test('a page that’s closed while they’re away has done nothing, and the next time they ask, that sign-in is found by itself', { timeout: 60_000 }, async () => {
  const { d, p, there, carried } = await fromBefore('Lev'); await token(p); await sheet(p).waitFor(); await p.reload(); await p.waitForFunction(() => hands.data.me.value?.name === 'Lev'); assert.equal(await sheet(p).count(), 0); assert.equal(await p.evaluate(async () => (await hands.data.call('invite.list')).invites.length), 0);
  there.now = { name: 'Lev', same: true, at: new Date().toISOString() }; await token(p); assert.match(await got(p) as string, /\/join#/); assert.equal(carried(), 1); await sheet(p).waitFor({ state: 'detached' }); assert.deepEqual(d.errors, []); await d.close();
});
test('somebody else signs in there between the look and carrying on: nobody’s shown as anybody they’re not, and it says why', { timeout: 60_000 }, async () => {
  const { d, p, there } = await fromBefore('Mia'); await d.context.route('**/v2/signin/current', async (r) => { const me = await (await d.context.request.get(`${s.url}/v2/me`, { headers: { 'cf-connecting-ip': `192.0.2.${homes}` } })).json() as object; await r.fulfill({ json: { me: { ...me, account: 'acc_somebody', name: 'Tom' }, sealed: [], first: false } }); });
  there.now = { name: 'Mia', same: true, at: new Date().toISOString() }; await token(p); await sheet(p).getByText('Somebody else is signed in to the older InFlite in this browser now, so you’ve been signed out here.', { exact: false }).waitFor(); await p.waitForFunction(() => hands.data.me.value === null); await p.getByRole('dialog', { name: 'You’ve been signed out' }).waitFor(); await fine(p, 'older-signed-out'); await press(p, 'Sign in again'); await sheet(p).waitFor({ state: 'detached' }); await title(p, 'Sign in to InFlite'); assert.match(await got(p) as string, /^no: /); assert.deepEqual(d.errors, []); await d.close();
});
test('the same, when signing out takes its time: it says why at once, nothing else can be done there, and it’s over before anybody signs in again', { timeout: 60_000 }, async () => {
  const { d, p, there } = await fromBefore('Una'); let go = () => {}; const held = new Promise<void>((ok) => { go = ok; }); await d.context.route('**/v2/signin/current', async (r) => { const me = await (await d.context.request.get(`${s.url}/v2/me`, { headers: { 'cf-connecting-ip': `192.0.2.${homes}` } })).json() as object; await r.fulfill({ json: { me: { ...me, account: 'acc_somebody', name: 'Tom' }, sealed: [], first: false } }); });
  await d.context.route('**/v2/signout', async (r) => { const x = await r.fetch(); await held; await r.fulfill({ response: x }); });
  there.now = { name: 'Una', same: true, at: new Date().toISOString() }; await token(p); await p.getByRole('dialog', { name: 'You’ve been signed out' }).getByText('Somebody else is signed in to the older InFlite in this browser now, so you’ve been signed out here.', { exact: false }).waitFor(); /* (however long that takes, and with nothing there that whoever's in by now could do for them) */ await p.evaluate(() => { void navigator.locks.request('inflite:who', () => { (globalThis as { free?: boolean }).free = true; }); }); await p.waitForTimeout(6000); assert.equal(await p.evaluate(() => (globalThis as { free?: boolean }).free), undefined); const why = p.getByRole('dialog', { name: 'You’ve been signed out' }); assert.equal(await why.count(), 1); assert.equal(await p.getByRole('dialog').getByText('Use another device').count(), 0); assert.ok(await why.getByRole('button', { name: 'Sign in again' }).isDisabled()); go(); await p.waitForFunction(() => hands.data.me.value === null && (globalThis as { free?: boolean }).free && !document.querySelector('dialog[open] footer button:disabled'));
  /* (and it's there when they've looked away and come back) */ await p.waitForTimeout(1500); await back(p); await p.waitForTimeout(1000); await p.getByRole('dialog', { name: 'You’ve been signed out' }).waitFor({ timeout: 1000 }); await press(p, 'Sign in again'); await sheet(p).waitFor({ state: 'detached' }); await title(p, 'Sign in to InFlite'); assert.match(await got(p) as string, /^no: /); assert.deepEqual(d.errors, []); await d.close();
});
test('signed out in another tab: the sheet goes too', { timeout: 60_000 }, async () => {
  const { d, p } = await fromBefore('Nia'); await token(p); await sheet(p).waitFor(); const other = await d.tab('/'); await other.evaluate(() => hands.session.signOut()); await title(p, 'Sign in to InFlite'); await sheet(p).waitFor({ state: 'detached' }); assert.match(await got(p) as string, /^no: /); await d.close();
});
test('an invitation, for someone in with only an old passkey, opens the space at once', { timeout: 60_000 }, async () => {
  const { d, p } = await fromBefore('Oda'); await p.goto(await toGarden()); await press(p, 'Join as Oda'); await path(p, `/space/${garden}`); await toast(p, 'You’re in Allotment'); assert.deepEqual(d.errors, []); await d.close();
});
test('signed in there as someone else: it says so, and carries on as nobody', { timeout: 60_000 }, async () => {
  const { d, p, there, carried } = await fromBefore('Xan'), box = p.getByRole('dialog', { name: OLD }); there.now = { name: 'Tom', same: false, at: new Date().toISOString() }; await token(p); await box.waitFor(); await says(p, 'The older InFlite is signed in as Tom in this browser. Sign in there as Xan.'); await fine(p, 'older-other'); await press(p, 'Sign in to the older InFlite'); await back(p); await press(p, 'I’ve signed in'); await says(p, 'The older InFlite is signed in as Tom in this browser. Sign in there as Xan.'); assert.equal(carried(), 0);
  there.now = { name: 'Xan', same: true, at: new Date(Date.now() - 3600e3).toISOString() }; await press(p, 'I’ve signed in'); await says(p, 'You’re signed in there, but not recently enough. Sign out there, then sign in again.');
  await press(p, 'Not now'); await box.waitFor({ state: 'detached' }); assert.equal(await got(p), 'no: InFlite couldn’t check that it’s you, so nothing was changed. Try again when you’re ready.'); assert.equal(await p.evaluate(() => hands.data.me.value?.name), 'Xan'); assert.deepEqual(d.errors, []); await d.close();
});
test('the other ways through that sheet: a recovery key, never anybody else’s, and a passkey made on another device', { timeout: 90_000 }, async () => {
  const { d, p, code, account, older } = await fromBefore('Yves', { recovery: true }), theirs = await maya.page.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; }); await token(p); await sheet(p).waitFor();
  await d.context.setOffline(true); await says(p, 'This needs a connection.'); assert.ok(await p.getByRole('button', { name: /^Use another device/ }).isDisabled()); await fine(p, 'older-offline'); await d.context.setOffline(false);
  await press(p, /^Use another device/); await sheet(p).getByText('Go to Settings, then Ways back in', { exact: false }).waitFor(); await fine(p, 'older-device'); await press(p, 'Use my new passkey'); await p.getByRole('alert').filter({ hasText: OLD }).waitFor(); await sheet(p).getByRole('button', { name: 'Back' }).click();
  await press(p, /^Use your recovery key/); await p.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA'); await p.getByRole('textbox', { name: 'Recovery key' }).fill(theirs); await press(p, 'Use this key'); await says(p, 'That isn’t the recovery key in use. A newer one may have been made.'); await fine(p, 'older-key-wrong'); assert.equal(await p.evaluate(() => hands.data.me.value?.account), account);
  // (the sign-in this one takes the place of is ended first, and the stream may say so here before the new one's answer has come)
  const finish = '**/v2/recover/*/finish'; await p.route(finish, async (r) => { const q = r.request(), a = await fetch(q.url(), { method: 'POST', headers: await q.allHeaders(), body: q.postData() }), body = await a.text(); await p.waitForTimeout(1500); await r.fulfill({ status: a.status, headers: { 'content-type': 'application/json', 'set-cookie': a.headers.getSetCookie().join('\n') }, body }); });
  await p.getByRole('textbox', { name: 'Recovery key' }).fill(code); await press(p, 'Use this key'); await sheet(p).waitFor({ state: 'detached' }); await p.unroute(finish); assert.match(await got(p) as string, /\/join#/); assert.equal(await p.evaluate(() => hands.data.me.value?.account), account);
  // (and with one that works here, as when it's been made on another device)
  const at = async (rp: string) => { await (await s.db('identity')).prepare('UPDATE passkeys SET rp = ?2 WHERE account = ?1').bind(account, rp).run(); }; await at('georgefarrowgreen.com'); await older(); await token(p); await press(p, /^Use another device/); await at('localhost'); await press(p, 'Use my new passkey'); await sheet(p).waitFor({ state: 'detached' }); assert.match(await got(p) as string, /\/join#/); assert.deepEqual(d.errors, []); await d.close();
});
test('where there’s no older InFlite for them, only the ways that work are offered', { timeout: 60_000 }, async () => {
  const { d, p } = await fromBefore('Zoe', { recovery: true }); await (await s.db('identity')).prepare("UPDATE accounts SET gen1 = NULL WHERE name = 'Zoe'").run(); await p.reload(); await p.waitForFunction(() => !!globalThis.hands && hands.data.me.value?.has.older === undefined); await token(p); await says(p, 'This browser can’t use it here. Show it’s you another way, and you’ll carry on from where you were.'); assert.equal(await p.getByRole('button', { name: 'Sign in to the older InFlite' }).count(), 0); await fine(p, 'older-none'); await p.keyboard.press('Escape'); assert.match(await got(p) as string, /^no: /); await d.close();
});
test('someone who’s never made a passkey is told so, and can sign in there all the same', { timeout: 60_000 }, async () => {
  const { d, p, account, there } = await fromBefore('Ned'); await (await s.db('identity')).batch([(await s.db('identity')).prepare('DELETE FROM passkeys WHERE account = ?').bind(account)]); await token(p); await p.getByRole('dialog', { name: 'You need a passkey for this' }).waitFor(); await says(p, 'You haven’t made one here yet. Sign in to the older InFlite once, and you’ll carry on from where you were.'); await fine(p, 'older-first');
  await press(p, /^Use another device/); await sheet(p).getByText('Carry on from the older InFlite there, then choose Make a passkey').waitFor(); await fine(p, 'older-first-device'); await sheet(p).getByRole('button', { name: 'Back' }).click(); there.now = { name: 'Ned', same: true, at: new Date().toISOString() }; await back(p); await sheet(p).waitFor({ state: 'detached' }); assert.match(await got(p) as string, /\/join#/); assert.deepEqual(d.errors, []); await d.close();
});
test('someone whose older account has gone, and who has no passkey here, is offered one where it went wrong', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page, { account } = await join(d, await s.invite(), 'Bea'), db = await s.db('identity'); await db.batch([db.prepare("UPDATE accounts SET gen1 = 'gone', gen1_gone = ?2 WHERE id = ?1").bind(account, Date.now() + 1000), db.prepare('UPDATE sessions SET proved = 1, passkey = NULL WHERE account = ?').bind(account), db.prepare('DELETE FROM passkeys WHERE account = ?').bind(account), db.prepare('DELETE FROM wraps WHERE account = ?').bind(account)]);
  // (her passkey went with the older account, and so the device hasn't got one either)
  await p.goto('/settings/tools'); await p.getByRole('button', { name: 'Make one' }).click(); await p.getByLabel('What’s it for?').fill('My script'); await press(p, 'Make it'); await p.getByRole('alert').filter({ hasText: 'Add a passkey to this device first' }).waitFor(); assert.ok(await p.getByRole('button', { name: 'Add a passkey' }).evaluate((e) => { const r = e.getBoundingClientRect(), f = e.closest('dialog')!.querySelector('footer')!.getBoundingClientRect(); return r.top > 0 && r.bottom <= f.top + 1; }), 'where it can be seen, under a long form'); await fine(p, 'first-passkey');
  await press(p, 'Add a passkey'); await says(p, 'Your passkey is added. Now try that again.'); await fine(p, 'first-passkey-added'); await press(p, 'Make it'); await p.getByRole('dialog', { name: 'Copy your token' }).waitFor(); assert.deepEqual(d.errors, []); await d.close();
});

/* ---- an address that was changed ---- */
test('a changed email address is put back by whoever has the old one, once', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page, code = 'x'.repeat(43), db = await s.db('identity'); await p.goto('/undo'); await title(p, 'This link can’t be used');
  const put = async (code: string) => db.prepare('INSERT INTO email_undos (hash, account, email, at, expires) VALUES (?, ?, ?, ?, ?)').bind(await hashText(code), mayas, 'maya@before.example', Date.now(), Date.now() + 864e5).run(); await put(code);
  await p.goto(`/undo#${code}`); await title(p, 'Put your old email address back?'); await says(p, 'This also signs out every device.'); await fine(p, 'undo'); await press(p, 'Put it back'); await title(p, 'Your address is back'); await fine(p, 'undo-back'); assert.equal(await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(mayas).first('email'), 'maya@before.example');
  await p.getByRole('link', { name: 'Sign in' }).click(); await title(p, 'Sign in to InFlite'); await p.goto('about:blank'); await p.goto(`${s.url}/undo#${code}`); await press(p, 'Put it back'); await title(p, 'This link can’t be used'); await says(p, 'This link has been used, or it’s more than seven days old.'); await fine(p, 'undo-used');
  // (one of her own devices is signed out by it, and says so the next time it's asked for anything)
  await maya.page.goto('/settings/access'); await title(maya.page, 'Sign in to InFlite'); assert.deepEqual(d.errors, []); await d.close();
});
test('having put it back, signing in goes on to what can get in', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page, { account } = await join(d, await s.invite(), 'Pia'), code = 'y'.repeat(43); await (await s.db('identity')).prepare('INSERT INTO email_undos (hash, account, email, at, expires) VALUES (?, ?, ?, ?, ?)').bind(await hashText(code), account, 'pia@before.example', Date.now(), Date.now() + 864e5).run();
  await p.evaluate(() => hands.session.signOut()); await p.goto(`/undo#${code}`); await press(p, 'Put it back'); await title(p, 'Your address is back'); await p.getByRole('link', { name: 'Sign in' }).click(); await press(p, 'Sign in with a passkey'); await path(p, '/settings/access'); assert.deepEqual(d.errors, []); await d.close();
});
