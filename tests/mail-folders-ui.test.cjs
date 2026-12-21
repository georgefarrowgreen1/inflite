// Exercise the actual isolated page and Mail Worker with a disposable SQLite database.
// All assets, accounts, draft bodies and requests are local. No send binding is present.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, mkdirSync } = require('node:fs');
const { resolve, extname } = require('node:path');
const { chromium, webkit } = require('playwright');
const { fixture, COOKIE } = require('./fixtures/mail-private-cache.cjs');
const MAIL = 'https://mail.local.test', PUBLIC = resolve(__dirname, '../email/public');
const out = process.env.MAIL_SHOTS;
let browser;
before(async () => {
  browser = process.env.WEB_UI_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  if (out) mkdirSync(out, { recursive: true });
});
after(async () => browser?.close());

const messages = [
  ['inbox', 'Ada Ellis', 'Saturday by the sea', 'Shall we meet by the lighthouse at eight? I’ve checked the tide and the coast road is open.'],
  ['inbox', 'InFlite Weather', 'Your morning forecast', 'A bright start, with short showers around lunch. The sky clears by 3pm.', 'updates'],
  ['inbox', 'InFlite Account', 'New sign-in on a Mac', 'Your InFlite account was used to sign in on a new device.', 'updates'],
  ['inbox', 'Ben Chen', 'Spring cycling club', 'I booked a table for the whole team at the harbour café.'],
  ['inbox', 'Kira Watts', 'Studio proofs', 'Here are the latest swatches for the gallery.'],
  ['inbox', 'Oscar Bailey', 'Long weekend', 'Would you like to join us on the afternoon ferry?'],
  ['sent', 'Ada Ellis', 'Saturday by the sea', 'Eight works for me. I’ll bring the spare light.'],
  ['sent', 'Ben Chen', 'Club lunch', 'Have you got a table for the club?'],
  ['sent', 'Mina Jones', 'Coastal photographs', 'The copy for the gallery is ready for review.'],
  ['sent', 'Sam Davies', 'Train tickets', 'I will collect the tickets on Thursday.'],
];
async function setup(t, width, colorScheme, hub = false) {
  const mailOrigin = hub ? 'http://email.kit.test' : MAIL;
  const f = await fixture();
  let context;
  t.after(async () => { try { await context?.close(); } finally { await f.close(); } });
  const { env, mail, ctx } = f;
  const objects = new Map(), errors = [];
  const me = { name: 'Rowan Lee', email: env.DEFAULT_FROM };
  env.APPS.fetch = async () => Response.json({ ...me, id: 'u-kit-0001', signedIn: true, admin: true, passkey: true, fresh: true });
  env.MAIL = {
    get: async key => objects.has(key) ? new Response(objects.get(key)) : null,
    put: async (key, value) => objects.set(key, value),
    delete: async keys => [].concat(keys).forEach(key => objects.delete(key)),
  };
  env.ASSETS.fetch = async request => {
    const path = new URL(request.url).pathname;
    const file = resolve(PUBLIC, '.' + (path.endsWith('/') ? path + 'index.html' : path));
    const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[extname(file)];
    if (!type || !file.startsWith(PUBLIC + '/')) return new Response(null, { status: 404 });
    return new Response(readFileSync(file), { headers: { 'Content-Type': type } });
  };
  for (const [i, [folder, name, subject, text, category = 'people']] of messages.entries()) {
    const id = 'message' + (i + 10), other = { name, email: name.toLowerCase().replace(' ', '.') + '@example.test' };
    const [from, to] = folder === 'sent' ? [me, other] : [other, me];
    await env.DB.prepare('INSERT INTO messages (id, folder, thread_id, mailbox, from_name, from_email, to_json, subject, snippet, date, category, unread) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(id, folder, 'conversation' + i, me.email, from.name, from.email, JSON.stringify([to]), subject, text, Date.now() - (i % 6) * 4300000, category, i === 2 ? 1 : 0).run();
    objects.set('body/' + id + '.json', JSON.stringify({ text }));
  }
  // A newer unread inbound reply must not replace the message picked in Sent.
  const answer = 'I found my spare light. See you on Saturday!';
  await env.DB.prepare(`INSERT INTO messages (id, folder, thread_id, mailbox, from_name, from_email, to_json, subject, snippet, date, unread)
    VALUES ('answer', 'inbox', 'conversation6', ?, 'Ada Ellis', 'ada.ellis@example.test', ?, 'Re: Saturday plans', ?, ?, 1)`)
    .bind(me.email, JSON.stringify([me]), answer, Date.now() + 1).run();
  objects.set('body/answer.json', JSON.stringify({ text: answer }));
  context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 950 }, serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme });
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.protocol === 'blob:' && (url.origin === mailOrigin || url.origin === env.HUB_ORIGIN)) return route.continue();
    if (url.origin !== mailOrigin || url.pathname === '/api/send') {
      errors.push('Unexpected request ' + url.origin + url.pathname);
      return route.abort();
    }
    const headers = { ...req.headers(), cookie: COOKIE };
    const res = await mail.fetch(new Request(url, { method: req.method(), headers, body: req.postDataBuffer() }), env, ctx);
    if (!res.ok) errors.push([url.pathname, res.status, (await res.clone().text()).slice(0, 150)]);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  if (hub) {
    const { serveKit, KIT } = await import('../../georgefarrowgreen/.tools/tests/roofkit/serve.mjs');
    env.HUB_ORIGIN = KIT;
    env.HUB_API_TEST = '1';
    await serveKit(context);
  }
  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  p.on('pageerror', e => errors.push(e.message));
  if (!hub) await p.addInitScript(() => { if (window === top) localStorage.setItem('inflite:swipeHint', 'true'); });
  if (hub) {
    await p.goto('http://kit.test/?module=/mail/roof/mail.js&apps=weather,mail');
    await p.waitForFunction(() => window.kit?.ready);
    await p.evaluate(() => window.kit.F.nav.go('/mail/'));
  } else await p.goto(MAIL + '/');
  const shot = async name => {
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' horizontal overflow');
    if (out) await p.screenshot({ path: resolve(out, (hub ? 'unified-' : 'mail-') + width + '-' + colorScheme + '-' + name + '.png'), animations: 'disabled' });
  };
  const checkUnread = async () => {
    const row = await env.DB.prepare("SELECT unread FROM messages WHERE id = 'answer'").first();
    assert.equal(row.unread, 1, 'Sent leaves a newer incoming reply unread');
  };
  return { p, shot, errors, checkUnread };
}
const sizes = [[1440, 'light'], [390, 'dark']];
async function post(p, path, act) {
  const [response] = await Promise.all([
    p.waitForResponse(r => r.url().endsWith('/api/' + path) && r.request().method() === 'POST'),
    act(),
  ]);
  assert.equal(response.status(), 200);
}
async function query(p, field, text) {
  await post(p, 'threads/search', async () => {
    await field.fill(text);
    await field.press('Enter');
  });
}
for (const [width, theme] of sizes) test('Mail folders at ' + width, async t => {
  const { p, errors, shot, checkUnread } = await setup(t, width, theme);
  try {
    const folder = k => p.locator('button[data-folder="' + k + '"]');
    const rows = p.locator('.row-wrap .row');
    const search = p.getByRole('searchbox', { name: 'Search mail' });
    const dialog = p.getByRole('dialog', { name: 'New Message' });
    const back = async () => {
      if (width >= 600) return;
      await p.getByRole('button', { name: /^Back to / }).click();
      await folder('sent').click({ trial: true });
    };
    const pick = async name => {
      await folder(name).press('Enter');
      await p.locator('.mail-folder[aria-pressed="true"][data-folder="' + name + '"]').waitFor();
    };
    await rows.first().waitFor();
    await pick('inbox');
    await rows.filter({ hasText: 'Your morning forecast' }).waitFor();
    await shot('inbox');
    await p.locator('.mail-find').click();
    await query(p, search, 'gallery');
    await rows.filter({ hasText: 'Studio proofs' }).waitFor();
    await rows.nth(1).waitFor({ state: 'detached' });
    assert.equal(await rows.count(), 1, 'a matching Sent-only thread stays out of Inbox search');
    await p.getByRole('button', { name: 'Cancel Search' }).click();
    await rows.filter({ hasText: 'Saturday by the sea' }).press('Enter');
    await p.locator('.pane.detail').getByText(/Shall we meet/).waitFor();
    await shot('reader');
    const reply = p.locator('.qr-field');
    await reply.fill('Eight works for me.');
    await shot('reply');
    await reply.fill('');
    await back();
    await pick('sent');
    await rows.filter({ hasText: 'Coastal photographs' }).waitFor();
    assert.equal(await rows.count(), 4);
    assert.match(await rows.first().innerText(), /Ada Ellis/);
    await shot('sent');
    await p.locator('.mail-find').click();
    await query(p, search, 'Saturday');
    await rows.nth(1).waitFor({ state: 'detached' });
    await rows.filter({ hasText: 'spare light' }).waitFor();
    assert.equal(await rows.count(), 1, 'a matching inbox message stays out of Sent search');
    await shot('search');
    await p.getByRole('button', { name: 'Cancel Search' }).click();
    await rows.filter({ hasText: 'Train tickets' }).waitFor();
    await rows.filter({ hasText: 'Saturday by the sea' }).click();
    await p.locator('.pane.detail').getByText(/Eight works/).waitFor();
    assert.equal(await p.locator('.conv-subject').innerText(), 'Saturday by the sea');
    await shot('sent-reader');
    await back();
    await pick('drafts');
    await p.getByText('No drafts', { exact: true }).waitFor();
    await p.getByRole('button', { name: 'New Message' }).click();
    const subject = dialog.getByLabel('Subject');
    const body = dialog.locator('textarea.compose-text');
    const address = dialog.getByRole('textbox', { name: 'To', exact: true });
    await address.fill('ada.ellis@example.test');
    await address.press('Enter');
    await subject.fill('Saturday lunch');
    await body.fill('I’ll bring a picnic.');
    await shot('compose');
    await dialog.getByLabel('Close').click();
    await post(p, 'drafts', () => p.getByText('Save Draft', { exact: true }).click());
    await dialog.waitFor({ state: 'hidden' });
    await p.reload();
    await rows.filter({ hasText: 'Saturday lunch' }).waitFor();
    assert.equal(await folder('drafts').getAttribute('aria-pressed'), 'true');
    await shot('drafts');
    await p.locator('.mail-find').click();
    await query(p, search, 'Saturday');
    await p.locator('.pane.list .subtitle').getByText(/1 draft/).waitFor({ state: 'attached' });
    await rows.filter({ hasText: 'Saturday lunch' }).waitFor();
    assert.equal(await rows.count(), 1, 'search within Drafts excludes matching inbox and sent messages');
    await rows.first().click();
    await dialog.waitFor();
    assert.equal(await subject.inputValue(), 'Saturday lunch');
    assert.equal(await body.inputValue(), 'I’ll bring a picnic.');
    await checkUnread();
    assert.deepEqual(errors, []);
  } finally {
    if (errors.length) console.log(errors);
    await shot('last');
  }
});

for (const [width, theme] of sizes) test('Unified Mail folders at ' + width, async t => {
  const { p, errors, shot, checkUnread } = await setup(t, width, theme, true);
  try {
    const rows = p.locator('.ml-row');
    // (the places are the header's tabs; a split, the buttons under them)
    const place = async name => {
      await p.locator('#ifl-sec-' + name).click();
      await p.locator('#ifl-sec-' + name + '[aria-selected=true]').waitFor();
    };
    const pick = async name => {
      const button = p.locator('.ml-folder[data-folder="' + name + '"]');
      await button.press('Enter');
      await p.locator('.ml-folder[aria-pressed=true][data-folder="' + name + '"]').waitFor();
    };
    const tabs = await p.locator('#hd [role=tab]').evaluateAll(t => t.map(b => b.dataset.sec));
    assert.deepEqual(tabs, ['inbox', 'later', 'done', 'sent', 'trash']);
    await rows.first().waitFor();
    await p.locator('.ml-folder[aria-pressed=true][data-folder=inbox]').waitFor();
    // One inbox: People and Updates together, to every address
    await rows.filter({ hasText: 'Your morning forecast' }).waitFor();
    await rows.filter({ hasText: 'Saturday by the sea' }).waitFor();
    await shot('inbox');
    await pick('people');
    await rows.filter({ hasText: 'Your morning forecast' }).waitFor({ state: 'detached' });
    await rows.filter({ hasText: 'Spring cycling club' }).waitFor();
    await pick('updates');
    await rows.filter({ hasText: 'Spring cycling club' }).waitFor({ state: 'detached' });
    await rows.filter({ hasText: 'Your morning forecast' }).waitFor();
    await pick('inbox');
    await rows.filter({ hasText: 'Spring cycling club' }).waitFor();
    // Inbox's search looks through all mail but the Trash
    const field = p.locator('.ml-list input[type=search]');
    await p.locator('.ml-find').click();
    await query(p, field, 'gallery');
    await rows.filter({ hasText: 'Studio proofs' }).waitFor();
    await rows.filter({ hasText: 'Coastal photographs' }).waitFor();
    assert.equal(await rows.count(), 2, 'a search from Inbox finds sent mail too');
    await place('sent');
    await pick('drafts');
    await p.getByText('No drafts', { exact: true }).waitFor();
    await shot('drafts-empty');
    await p.locator('#hd [data-act="compose"]').click();
    const dialog = p.getByRole('dialog', { name: 'New message' });
    const subject = dialog.getByRole('textbox', { name: 'Subject', exact: true });
    const body = dialog.getByRole('textbox', { name: 'Message', exact: true });
    await subject.fill('Saturday lunch');
    await body.fill('I’ll bring a picnic.');
    await shot('compose');
    await post(p, 'drafts', () => p.keyboard.press('Escape'));
    await dialog.waitFor({ state: 'hidden' });
    await pick('drafts');
    await rows.filter({ hasText: 'Saturday lunch' }).waitFor();
    await shot('drafts');
    await rows.first().press('Enter');
    await dialog.waitFor();
    assert.equal(await body.inputValue(), 'I’ll bring a picnic.');
    await p.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    // The Trash: a place of its own, with how long things stay and Empty Trash
    await place('trash');
    await p.getByText('Trash is empty', { exact: true }).waitFor();
    assert.equal(await p.locator('.ml-folders').isVisible(), false, 'the Trash has no split');
    await shot('trash-empty');
    await place('inbox');
    await rows.filter({ hasText: 'Long weekend' }).focus();
    await post(p, 'threads/batch', () => p.keyboard.press('Delete'));
    await rows.filter({ hasText: 'Long weekend' }).waitFor({ state: 'detached' });
    await place('trash');
    await rows.filter({ hasText: 'Long weekend' }).waitFor();
    await p.locator('.ml-trashbar').getByRole('button', { name: 'Empty Trash' }).waitFor();
    await shot('trash');
    await place('later');
    await p.getByText('Nothing in Later', { exact: true }).waitFor();
    await shot('later');
    await place('sent');
    await rows.filter({ hasText: 'Train tickets' }).waitFor();
    assert.equal(await rows.count(), 4);
    assert.match(await rows.first().innerText(), /Ada Ellis/);
    await shot('sent');
    await p.locator('.ml-find').click();
    await query(p, field, 'Saturday');
    await rows.filter({ hasText: 'spare light' }).waitFor();
    assert.equal(await rows.count(), 1);
    await shot('search');
    await rows.first().click();
    await p.frameLocator('.mail-body').frameLocator('.mail-frame').getByText(/Eight works/).waitFor();
    const reply = p.locator('.mr-qr-text');
    await reply.waitFor();
    assert.equal(await p.locator('.mr-subject').innerText(), 'Saturday by the sea');
    await shot('reader');
    await reply.click({ trial: true });
    if (width < 600) {
      const bar = p.locator('.ifl-tabs:not(.away):visible');
      if (await bar.count()) {
        const footer = await p.locator('.mr-foot').boundingBox();
        assert.ok(footer.y + footer.height <= (await bar.boundingBox()).y + 1, 'reply toolbar clears bottom navigation');
      }
    }
    await reply.fill('The spare light is in my bag.');
    await shot('reply');
    if (width < 600) {
      await reply.fill('');
      await p.goBack();
      await p.locator('.ml-folder[data-folder=sent][aria-pressed=true]').waitFor();
      await rows.filter({ hasText: 'spare light' }).waitFor();
    }
    await checkUnread();
    assert.deepEqual(errors, []);
  } finally {
    if (errors.length) console.log(errors);
    await shot('last');
  }
});
