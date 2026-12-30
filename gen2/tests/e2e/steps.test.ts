// Back and Forward while somebody's joining, signing in or getting back in: to the step before for as long as it's there to go to, and never to
// something that's been done, a key that's been shown, or an invitation that's been used.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs';
import { PHONE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';

let s: Stack, b: Browser, homes = 0;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** A new browser, with a page of InFlite's that anyone can see behind it, which is what Back would leave the steps for. */
async function someone(o: Parameters<typeof device>[2] = {}): Promise<Device> { const d = await device(b, s, { ...PHONE, path: '/about', ...o, extraHTTPHeaders: { 'cf-connecting-ip': `192.0.2.${++homes}` } }); d.context.setDefaultTimeout(10_000); return d; }
const title = (p: Page, name: string | RegExp) => p.getByRole('heading', { level: 1, name, exact: true }).waitFor(), press = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).click(), follow = (p: Page, name: string | RegExp) => p.getByRole('link', { name }).click();
// (the browser's own buttons, and nothing waited for but what's then on the screen)
const back = (p: Page) => p.evaluate(() => { history.back(); }), forward = (p: Page) => p.evaluate(() => { history.forward(); }), path = (p: Page, to: string) => p.waitForURL((u) => u.pathname === to), still = (p: Page) => p.waitForTimeout(400);
const accounts = async () => (await (await s.db('identity')).prepare('SELECT COUNT(*) AS n FROM accounts').first<number>('n'))!;
const addresses = async (p: Page) => (await (await p.context().newCDPSession(p)).send('Page.getNavigationHistory')).entries.map((e) => e.url);

test('an invitation: Back from the name is the invitation, what was typed is kept, and once there’s an account Back is Day', { timeout: 90_000 }, async () => {
  const d = await someone(), p = d.page, n = await accounts(), link = await s.invite(), code = link.split('#')[1]!; await p.goto(link); await title(p, /invited you to InFlite$/);
  await press(p, /^I’m new here/); await title(p, 'What should people call you?'); await p.getByLabel('Your name').fill('Una'); await back(p); await title(p, /invited you to InFlite$/); await p.waitForURL((u) => u.hash === `#${code}`); /* (still there to be opened somewhere else) */
  await forward(p); await title(p, 'What should people call you?'); assert.equal(await p.getByLabel('Your name').inputValue(), 'Una'); await press(p, 'Back'); await title(p, /invited you to InFlite$/);
  await follow(p, /^I already use InFlite/); await title(p, 'Sign in to InFlite'); await back(p); await title(p, /invited you to InFlite$/); await press(p, /^I’m new here/); assert.equal(await p.getByLabel('Your name').inputValue(), 'Una');
  // (opened again half way, it goes on from there)
  await p.reload(); await title(p, 'What should people call you?'); await p.getByLabel('Your name').fill('Una'); await press(p, 'Create account'); await title(p, 'Choose a way back in'); assert.equal((await addresses(p)).filter((u) => u.includes(code)).length, 0, 'the invitation has gone from the history');
  await back(p); await path(p, '/'); await p.waitForFunction(() => hands.data.state.value === 'in'); await still(p); assert.equal(new URL(p.url()).pathname, '/'); assert.equal(await accounts(), n + 1);
  await forward(p); await title(p, 'Choose a way back in'); await press(p, 'Do this later'); await title(p, 'Start your day'); await back(p); await title(p, 'Choose a way back in'); await press(p, 'Do this later'); await press(p, 'Open Today'); await path(p, '/'); await still(p);
  await back(p); await path(p, '/about'); assert.equal(await accounts(), n + 1); assert.deepEqual(d.errors, []); await d.close();
});
test('a recovery key that’s on the screen stays there whatever’s pressed, and is never shown again after', { timeout: 90_000 }, async () => {
  const d = await someone({ prf: false }), p = d.page; await p.goto(await s.invite()); await press(p, /^I’m new here/); await p.getByLabel('Your name').fill('Vera'); await press(p, 'Create account'); await title(p, 'Write this down'); const code = (await p.locator('code').textContent())!;
  for (let i = 0; i < 3; i++) { await back(p); await still(p); await title(p, 'Write this down'); assert.equal(await p.locator('code').textContent(), code); }
  // (nor if the page is drawn again in the moment before it's put back, as when something new has come)
  await p.evaluate(() => { const again = () => { void hands.data.signedIn({ ...hands.data.me.peek()! }); }, w = globalThis as unknown as { still(): void }; addEventListener('popstate', again, true); w.still = () => { removeEventListener('popstate', again, true); }; }); for (let i = 0; i < 2; i++) { await back(p); await still(p); await title(p, 'Write this down'); assert.equal(await p.locator('code').textContent(), code); }
  await p.evaluate(() => { (globalThis as unknown as { still(): void }).still(); });
  await p.getByLabel('I’ve kept it somewhere safe').check();
  // (Back the moment what's next is there, before it's even been seen)
  await p.evaluate(() => { const o = new MutationObserver(() => { if (document.querySelector('h1')?.textContent === 'Choose a way back in') { o.disconnect(); history.back(); } }); o.observe(document.body, { childList: true, subtree: true, characterData: true }); }); await press(p, 'Continue'); await path(p, '/'); await still(p); await forward(p); await title(p, 'Choose a way back in'); await still(p); assert.equal(await p.getByText(code).count(), 0);
  // (making one: Back leaves it, as its own button does, and Forward doesn't bring it back)
  await press(p, /^A recovery key/); await press(p, 'Make a new key'); const made = (await p.locator('code').textContent())!; await back(p); await title(p, 'Choose a way back in'); await forward(p); await title(p, 'A recovery key'); assert.equal(await p.getByText(made).count(), 0); assert.deepEqual(d.errors, []); await d.close();
});
test('a page that’s opened again with the key on it says it hasn’t been kept, and doesn’t show an empty one', { timeout: 60_000 }, async () => {
  const d = await someone({ prf: false }), p = d.page; await p.goto(await s.invite()); await press(p, /^I’m new here/); await p.getByLabel('Your name').fill('Wyn'); await press(p, 'Create account'); await title(p, 'Write this down'); let asked = 0; p.once('dialog', (x) => { asked++; void x.accept(); });
  // (the page is drawn before it's listening for being left, which on a slow machine is long enough to be left in)
  await still(p); await p.reload(); await title(p, 'Choose a way back in'); assert.equal(asked, 1, 'the browser asked first'); assert.equal(await p.getByRole('button', { name: /^A recovery key/ }).getByRole('img', { name: 'Done' }).count(), 0); await d.close();
});
test('getting back in: each step goes back to the one before, and nothing secret is left typed', { timeout: 90_000 }, async () => {
  const e = await someone(), { page: q } = e; await join(e, await s.invite(), 'Xan'); await q.reload(); await q.waitForFunction(() => hands.data.state.value === 'in'); const code = await q.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; });
  const d = await someone(), p = d.page; await p.goto('/signin'); await press(p, 'Use another device'); await title(p, 'Use another device'); await back(p); await title(p, 'Sign in to InFlite'); await follow(p, 'I can’t get in'); await title(p, 'Get back in');
  await press(p, /^An email/); await title(p, 'What address did you use?'); await p.getByLabel('Your email address').fill('xan@lind.example'); await back(p); await title(p, 'Get back in'); await forward(p); await title(p, 'What address did you use?'); assert.equal(await p.getByLabel('Your email address').inputValue(), 'xan@lind.example');
  await press(p, 'Send a code'); await title(p, 'Type the code'); await back(p); await title(p, 'What address did you use?'); assert.equal(await p.getByLabel('Your email address').inputValue(), 'xan@lind.example'); await forward(p); await title(p, 'Type the code'); await press(p, 'Ask for another'); await title(p, 'What address did you use?'); await press(p, 'Other ways back in'); await title(p, 'Get back in');
  await press(p, /^Someone you trust/); await p.getByLabel('Your own name or email address on InFlite').fill('Xan'); await p.getByLabel('Who are you asking?').fill('Tom'); await press(p, 'Back'); await title(p, 'Get back in'); await press(p, /^Someone you trust/); assert.equal(await p.getByLabel('Who are you asking?').inputValue(), 'Tom');
  // (asked, and gone back from: it's still asking, and they aren't sent straight on to it)
  await press(p, 'Ask them'); await title(p, 'Now call them'); await back(p); await title(p, 'Get back in'); await still(p); await title(p, 'Get back in'); await press(p, /^Someone you trust/); await title(p, 'Now call them'); await press(p, 'Stop asking'); await press(p, 'Back');
  await press(p, /^A recovery key/); await p.getByLabel('Recovery key').fill('not one'); await back(p); await title(p, 'Get back in'); await forward(p); await title(p, 'Your recovery key'); assert.equal(await p.getByLabel('Recovery key').inputValue(), '');
  await p.getByLabel('Recovery key').fill(code); await press(p, 'Get back in'); await title(p, 'You’re back in'); await back(p); await path(p, '/'); await p.waitForFunction(() => hands.data.state.value === 'in'); await still(p); assert.equal(new URL(p.url()).pathname, '/'); await back(p); await path(p, '/about'); assert.deepEqual(d.errors, []);
  await d.close(); await e.close();
});
test('signed in on the way to a page: they’re there, and Back is what they had before it', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page; await join(d, await s.invite(), 'Yan'); await d.context.clearCookies(); await p.goto('/about'); await p.goto('/library'); await title(p, 'Sign in to InFlite'); await press(p, 'Use another device'); await title(p, 'Use another device'); await back(p); await title(p, 'Sign in to InFlite');
  await press(p, 'Sign in with a passkey'); await path(p, '/library'); await p.getByRole('heading', { name: 'Library', exact: true }).waitFor(); await forward(p); await p.waitForFunction(() => hands.data.state.value === 'in'); await still(p); assert.equal(await p.getByText('Sign in to InFlite').count(), 0); assert.deepEqual(d.errors, []); await d.close();
});
test('round the page on a phone there’s the sky over it and what’s at its foot under it, as Safari takes both from what’s there', { timeout: 60_000 }, async () => {
  const d = await device(b, s, { path: '/signin', viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }), p = d.page;
  await p.locator('.i-lake [data-front]').waitFor(); const round = () => p.evaluate(() => { const e = document.querySelector('.i-lake-edge')!, r = e.getBoundingClientRect(), of = (v: string) => { const x = document.createElement('i'); x.style.color = v; document.querySelector('.i-lake')!.appendChild(x); const c = getComputedStyle(x).color; x.remove(); return c; }; return { over: getComputedStyle(e).backgroundColor === of(`var(--sky-${document.querySelector('.i-lake-sky')!.getAttribute('data-light')})`), seen: r.top <= 0 && r.bottom > 4 && r.bottom < 12 && r.height > 10 && r.width === innerWidth, under: (['navy', 'ground'] as const).filter((x) => getComputedStyle(document.body).backgroundColor === of(`var(--${x})`)) }; });
  assert.deepEqual(await round(), { over: true, seen: true, under: ['navy'] }); await p.getByRole('link', { name: 'I can’t get in' }).click(); await p.locator('.i-lake > .i-welcome:not([data-front])').waitFor(); assert.deepEqual(await round(), { over: true, seen: true, under: ['ground'] }); await d.close();
});
test('a link with no invitation in it says so, and the right one can be pasted there', { timeout: 60_000 }, async () => {
  const d = await someone(), p = d.page, poor = p.getByText('That link isn’t right, so there’s no invitation to open.', { exact: false }); for (const to of ['/join/nope', '/join#nope']) { await p.goto('/about'); await p.goto(to); await title(p, 'Open your invitation'); await poor.waitFor(); }
  const link = await s.invite(); await p.getByLabel('Invitation link').fill(link); await press(p, 'Continue'); await title(p, /invited you to InFlite$/);
  // (somebody who only came to paste one isn't told that anything's wrong)
  const e = await someone(); await e.page.goto('/join'); await title(e.page, 'Open your invitation'); await e.page.getByText('Paste the link you were sent.', { exact: false }).waitFor(); assert.equal(await e.page.getByText('That link isn’t right', { exact: false }).count(), 0); await e.close(); assert.deepEqual(d.errors, []); await d.close();
});
