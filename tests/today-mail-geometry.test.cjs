// Render real compose controls in native Mail and Today's real framework sheet.
// Account and delivery dependencies are sample fixtures; no real mail is sent.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile, mkdir } = require('node:fs/promises');
const { readFileSync, existsSync } = require('node:fs');
const { resolve, extname } = require('node:path');
const { chromium, webkit } = require('playwright');
const root = resolve(__dirname, '..'), today = resolve(root, 'today/public'), mail = resolve(root, 'email/public');
const fixture = name => JSON.parse(readFileSync(resolve(__dirname, `fixtures/${name}.json`), 'utf8'));
const day = fixture('day'), build = /const BUILD = "([\d.]+)"/.exec(readFileSync(resolve(today, 'app.js'), 'utf8'))[1];
let browser, todayServer, mailServer;
async function serve(base, hosted = false) {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://test').pathname), alias = hosted && path.startsWith('/mail/') ? mail : base;
      const file = resolve(alias, '.' + (alias === mail && hosted ? path.slice(5) : path === '/' ? '/index.html' : path));
      if (!file.startsWith(alias + '/')) throw new Error('outside public');
      const body = await readFile(file), type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png' }[extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type }); res.end(body);
    } catch { res.writeHead(404); res.end('Not found'); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); return server;
}
before(async () => {
  todayServer = await serve(today, true); mailServer = await serve(mail);
  browser = process.env.WEB_UI_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); await Promise.all([todayServer, mailServer].filter(Boolean).map(s => new Promise(ok => s.close(ok)))); });
async function open({ native = false, width, theme, compose = { subject: 'A clear subject', text: 'Hello,\n\nA little breathing room for every field.' } }) {
  const origin = `http://127.0.0.1:${(native ? mailServer : todayServer).address().port}`;
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: width < 600, isMobile: width < 600 });
  await ctx.addInitScript(width => {
    const viewport = Object.assign(new EventTarget(), { width, height: 844, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
    Object.defineProperties(screen, { width: { get: () => width }, height: { get: () => 844 } });
    window.__geometryViewport = height => { viewport.height = height; viewport.dispatchEvent(new Event('resize')); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); };
    window.__rejections = []; addEventListener('unhandledrejection', e => __rejections.push(String(e.reason)));
  }, width);
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  const view = fixture('session'); view.links = { ...view.links, account: origin, auth: origin };
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== origin) return route.abort();
    if (url.pathname !== '/version' && !url.pathname.startsWith('/api/')) return route.continue();
    const api = { '/version': { build }, '/api/session': view, '/api/boot': { view, cards: day }, '/api/today': day, '/api/hub': { ready: true, roof: true, apps: {} }, '/api/rules': fixture('rules'), '/api/notify': fixture('notify'), '/api/devices': { devices: [], here: [] } };
    return route.fulfill({ status: api[url.pathname] ? 200 : 404, json: api[url.pathname] || { error: 'Sample response unavailable' } });
  });
  if (!native) await page.clock.setFixedTime(new Date(day.at));
  await page.goto(origin + (native ? '/?demo' : '/'));
  await page.locator(native ? 'button[aria-label="New Message"]' : '#top .day-top').waitFor();
  if (native) await page.getByRole('button', { name: 'New Message', exact: true }).click();
  else {
    await page.addStyleTag({ url: '/mail/roof/mailsheets.css' });
    await page.evaluate(async compose => {
      const ui = await import('/roof/ui.js'), { createSheets } = await import('/roof/sheet.js'), { openCompose } = await import('/mail/roof/compose.js'), { createStore } = await import('/mail/roof/store.js');
      const { icon } = await import('/mail/roof/icons.js');
      const sheets = createSheets({ route: { tab: 'today' } }); let slot = null;
      const fw = { ui, session: { user: { id: "geometry-test-owner" } }, signal: new AbortController().signal, toast() {}, sheet: { open: spec => sheets.open({ ...spec, app: 'mail' }) } };
      window.__geometryCompose = openCompose({ fw, store: createStore({ me: { defaultFrom: 'george@example.com', identities: ['george@example.com', 'work@example.com'], signature: 'Sent from iPhone', addresses: [{ email: 'work@example.com', signature: 'George at work' }] } }), logic: {}, icon, open: {},
        api: { saveDraft: async () => ({ id: 'sample-draft' }) }, outbox: { unsent: () => slot, keepUnsent: f => (slot = f, true), dropUnsent: () => { slot = null; }, track: () => () => {}, send: async fields => { window.sentFields = fields; return { ok: true }; } } }, compose);
    }, compose);
  }
  return { ctx, page, errors };
}
async function screenshot(page, name) {
  if (!process.env.GEOMETRY_ARTIFACTS) return;
  await mkdir(process.env.GEOMETRY_ARTIFACTS, { recursive: true });
  await page.screenshot({ path: resolve(process.env.GEOMETRY_ARTIFACTS, `${name}.png`) });
}
async function noErrors(page, errors) { assert.deepEqual(errors, []); assert.deepEqual(await page.evaluate(() => __rejections), []); }
async function roundedInset(locator) {
  const s = await locator.evaluate(el => { const s = getComputedStyle(el); return { radius: parseFloat(s.borderTopLeftRadius), rightRadius: parseFloat(s.borderTopRightRadius), left: parseFloat(s.paddingLeft), right: parseFloat(s.paddingRight) }; });
  assert.ok(s.radius >= 16 && s.rightRadius >= 16, 'the editing surface keeps rounded corners before and after focus');
  assert.ok(s.left >= 16 && s.right >= 16, 'text keeps a full field inset');
}
async function roundedWindow(locator) {
  const radii = await locator.evaluate(el => { const s = getComputedStyle(el); return ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].map(k => parseFloat(s[k])); });
  assert.ok(radii.every(r => r >= 30), 'every sheet corner remains rounded');
  const material = await locator.evaluate(el => {
    const style = getComputedStyle(el), sample = document.createElement('span');
    sample.style.backgroundColor = 'var(--ifl-glass-window)'; el.append(sample);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d');
    const alpha = colour => { ctx.clearRect(0,0,1,1); ctx.fillStyle = colour; ctx.fillRect(0,0,1,1); return ctx.getImageData(0,0,1,1).data[3]; };
    const expected = alpha(getComputedStyle(sample).backgroundColor); sample.remove();
    return {alpha:alpha(style.backgroundColor), expected, filter:style.backdropFilter || style.webkitBackdropFilter || 'none'};
  });
  assert.equal(material.alpha, material.expected, 'compose uses the shared window tint');
  assert.ok(material.alpha >= 163 && material.alpha <= 240, `compose window opacity stays between 64% and 94% (${material.alpha}/255)`);
  assert.match(material.filter, /blur\(/, 'the outer compose window samples its backdrop');
}
async function centredIcons(locator) {
  const icons = await locator.evaluateAll(elements => elements.map(el => {
    const icon = el.querySelector('svg'), b = el.getBoundingClientRect(), i = icon?.getBoundingClientRect();
    return { width: b.width, height: b.height, dx: i ? Math.abs(b.x + b.width / 2 - i.x - i.width / 2) : 0, dy: i ? Math.abs(b.y + b.height / 2 - i.y - i.height / 2) : 0 };
  }));
  assert.ok(icons.length > 0);
  for (const icon of icons) { assert.ok(icon.width >= 44 && icon.height >= 44, 'icon controls retain a 44px target'); assert.ok(icon.dx < 1 && icon.dy < 1, 'glyphs stay centred inside their control'); }
}
for (const [width, theme] of [[320, 'dark'], [390, 'dark'], [1440, 'light']]) test(`Hosted Mail keeps the writing surface aligned and its focused recipient visible at ${width}px ${theme}`, async () => {
  const { ctx, page, errors } = await open({ width, theme });
  try {
    const sheet = page.locator('dialog[data-sheet="mail-compose"]'), input = sheet.getByRole('textbox', { name: 'To', exact: true });
    await roundedWindow(sheet);
    if (width < 600) {
      const rect = await sheet.boundingBox();
      assert.ok(rect.y <= 24 && rect.height >= 820, 'the phone composer occupies the visible screen');
    }
    const headGap = await sheet.evaluate(el => el.querySelector('.mc-row').getBoundingClientRect().top - el.querySelector('.ifs-head').getBoundingClientRect().bottom);
    assert.ok(headGap >= 12, 'the first field keeps at least 12px below the sheet header');
    await input.fill('friend@example.com');
    const ring = await input.evaluate(el => { const i = getComputedStyle(el), r = getComputedStyle(el.closest('.mc-row')); return { innerOutline: i.outlineStyle, innerShadow: i.boxShadow, radius: parseFloat(r.borderTopLeftRadius), shadow: r.boxShadow, top: r.borderTopColor, bottom: r.borderBottomColor, height: el.getBoundingClientRect().height }; });
    assert.equal(ring.innerOutline, 'none', 'the bare inner input must not draw a second square ring'); assert.equal(ring.innerShadow, 'none');
    assert.ok(ring.shadow.includes('inset'), 'the recipient row marks the focused input'); assert.ok(ring.height >= 44);
    const surfaces = await sheet.locator('.mc-row[data-k="to"], .mc-subject, .mc-text').evaluateAll(els => els.map(el => ({ x: el.getBoundingClientRect().left, width: el.getBoundingClientRect().width })));
    assert.equal(surfaces.length, 3);
    assert.ok(surfaces.every(row => Math.abs(row.x - surfaces[0].x) < 1 && Math.abs(row.width - surfaces[0].width) < 1), 'address, subject and body share one writing margin');
    await centredIcons(sheet.locator('.ifs-head button:visible'));
    assert.equal(await sheet.locator('.ifs-head [data-act=send]').getAttribute('aria-label'), 'Send');
    await centredIcons(sheet.locator('.mc-tools .ifl-icon-btn'));
    for (const name of ['Cc/Bcc', 'Add Files']) assert.ok((await sheet.getByRole('button', { name, exact: true }).boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    await screenshot(page, `hosted-${width}-${theme}`);
    if (width < 600) {
      await page.evaluate(() => __geometryViewport(400)); await sheet.locator('input[aria-label="To"]').focus();
      // WebKit commits the synthetic visual viewport change on a later layout.
      // Wait for the required bounds; still fail if either surface stays covered.
      await page.waitForFunction(() => {
        const field = document.querySelector('dialog[data-sheet="mail-compose"] .mc-row[data-k="to"]'), dialog = field?.closest('dialog');
        return field && dialog && field.getBoundingClientRect().bottom <= 400 && dialog.getBoundingClientRect().bottom <= 400;
      }, null, { timeout: 1500 });
      const fit = await input.evaluate(el => ({ bottom: el.closest('.mc-row').getBoundingClientRect().bottom, sheetBottom: el.closest('dialog').getBoundingClientRect().bottom }));
      assert.ok(fit.bottom <= 400 && fit.sheetBottom <= 400, 'the rounded focused row stays above the keyboard');
      await roundedWindow(sheet);
      await screenshot(page, `hosted-${width}-keyboard`);
    }
    await noErrors(page, errors);
  } finally { await ctx.close(); }
});
test('The signature stays editable and follows the sender in a phone reply', async () => {
  const compose = { to: [{ email: 'pat@example.com' }], subject: 'Re: Tomorrow', quote: { of: 'm-1', mode: 'reply' }, snippet: 'See you tomorrow' };
  const { ctx, page, errors } = await open({ width: 390, theme: 'dark', compose });
  try {
    const sheet = page.getByRole('dialog', { name: 'Reply', exact: true });
    const body = sheet.getByRole('textbox', { name: 'Message', exact: true });
    const signature = sheet.getByRole('button', { name: 'Edit signature in this message' });
    assert.equal(await body.inputValue(), '');
    assert.equal(await signature.textContent(), 'Sent from iPhone');
    const footer = sheet.locator('.mc-signoff');
    await footer.locator('img').evaluate(img => img.decode());
    assert.equal(await footer.locator('strong').textContent(),'george@example.com');
    assert.equal(await footer.locator('small').textContent(),'Sent with InFlite');
    await body.fill('See you at nine.');
    await sheet.getByRole('combobox', { name: 'From' }).selectOption('work@example.com');
    assert.equal(await signature.textContent(), 'George at work');
    assert.equal(await footer.locator('strong').textContent(),'work@example.com');
    assert.equal(await footer.locator('small').textContent(),'Sent with InFlite');
    assert.equal(await body.inputValue(), 'See you at nine.');
    await sheet.getByRole('textbox', { name: 'Subject', exact: true }).press('Enter');
    assert.ok(await body.evaluate(el => el === document.activeElement));
    await signature.click();
    await body.press('Backspace');
    await page.keyboard.insertText('George');
    await sheet.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForFunction(() => !!window.sentFields);
    assert.deepEqual(await page.evaluate(() => [sentFields.text, sentFields.from, sentFields.quote.of]), ['See you at nine.\n\nGeorge', 'work@example.com', 'm-1']);
    await noErrors(page, errors);
  } finally { await ctx.close(); }
});
for (const [width, theme] of [[320, 'dark'], [390, 'light'], [1440, 'dark']]) test(`Native Mail compose controls keep rounded focus, insets and centred icons at ${width}px ${theme}`, async () => {
  const { ctx, page, errors } = await open({ native: true, width, theme });
  try {
    const sheet = page.locator('.sheet.open'), input = sheet.getByRole('textbox', { name: 'To', exact: true });
    await sheet.locator('.compose-signoff img').evaluate(img => img.decode());
    assert.equal(await sheet.locator('.compose-signoff small').textContent(),'Sent with InFlite');
    await roundedWindow(sheet);
    await input.fill('friend@example.com');
    const ring = await input.evaluate(el => { const i = getComputedStyle(el), r = getComputedStyle(el.closest('.field')); return { outline: i.outlineStyle, radius: parseFloat(r.borderTopLeftRadius), shadow: r.boxShadow }; });
    assert.equal(ring.outline, 'none'); assert.ok(ring.radius >= 16 && ring.shadow.includes('inset'));
    for (const selector of ['.field[data-k="to"]', '.c-subject', '.compose-text']) await roundedInset(sheet.locator(selector));
    await input.press('Enter');
    await sheet.locator('.token').evaluate(async el => { await Promise.allSettled(el.getAnimations().map(a => a.finished)); });
    assert.ok((await sheet.locator('.token').boundingBox()).height >= 44);
    assert.ok((await sheet.locator('.from-chip').boundingBox()).height >= 44);
    await centredIcons(sheet.locator('.sheet-head .gbtn, .c-tool:not(.c-cc):not([hidden])').filter({ visible: true }));
    const layout = await sheet.evaluate(el => { const a = el.querySelector('.field').getBoundingClientRect(), b = el.querySelector('.c-subject').getBoundingClientRect(), c = el.querySelector('.compose-text').getBoundingClientRect(), d = el.getBoundingClientRect(); return { a: a.x, b: b.x, c: c.x, inset: a.x - d.x, overflow: el.scrollWidth > el.clientWidth + 1 }; });
    assert.equal(layout.a, layout.b); assert.equal(layout.b, layout.c); assert.ok(layout.inset >= 20); assert.equal(layout.overflow, false);
    await screenshot(page, `native-${width}-${theme}`);
    await noErrors(page, errors);
  } finally { await ctx.close(); }
});

async function forcedOuterFocus(page, input, selector) {
  await input.focus();
  await input.evaluate(async (el, selector) => { await Promise.allSettled(el.closest(selector).getAnimations().filter(a => Number.isFinite(a.effect.getComputedTiming().endTime)).map(a => a.finished)); }, selector);
  const focused = await input.evaluate((el, selector) => {
    const inner = getComputedStyle(el), outer = getComputedStyle(el.closest(selector));
    return { active: el === document.activeElement, forced: matchMedia('(forced-colors: active)').matches,
      inner: inner.outlineStyle, outer: outer.outlineStyle, width: parseFloat(outer.outlineWidth), offset: parseFloat(outer.outlineOffset),
      radius: parseFloat(outer.borderTopLeftRadius), shadow: outer.boxShadow };
  }, selector);
  assert.equal(focused.forced, true, 'exercise actual forced-colors emulation');
  assert.equal(focused.active, true);
  assert.equal(focused.inner, 'none', 'keep the duplicate inner ring suppressed');
  assert.equal(focused.shadow, 'none', 'a shadow cannot provide focus in forced colors');
  assert.equal(focused.outer, 'solid'); assert.ok(focused.width >= 2); assert.ok(focused.offset <= -2);
  assert.ok(focused.radius >= 16, 'the visible outline follows the rounded outer surface');
  await input.evaluate(el => el.blur());
  await input.evaluate(async (el, selector) => { await Promise.allSettled(el.closest(selector).getAnimations().filter(a => Number.isFinite(a.effect.getComputedTiming().endTime)).map(a => a.finished)); }, selector);
  assert.equal(await input.evaluate((el, selector) => getComputedStyle(el.closest(selector)).outlineStyle, selector), 'none', 'the outer indicator tracks focus');
}

test('forced-colors: shared fields retain rounded outer focus without a duplicate inner ring', async () => {
  const { ctx, page, errors } = await open({ width: 390, theme: 'dark' });
  try {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.evaluate(async () => { const ui = await import('/roof/ui.js'); __geometryCompose.body.append(ui.field({ label: 'Generic search', placeholder: 'Search' })); });
    await forcedOuterFocus(page, page.locator('.ifl-field input'), '.ifl-field');
    await page.locator('.ifl-field input').focus(); await screenshot(page, 'forced-colors-shared-field');
    await noErrors(page, errors);
  } finally { await ctx.close(); }
});

test('forced-colors: hosted Mail recipient rows retain rounded outer focus without an inner ring', async () => {
  const { ctx, page, errors } = await open({ width: 390, theme: 'dark' });
  try {
    await page.emulateMedia({ forcedColors: 'active' });
    const input = page.locator('.mc-row[data-k="to"] input');
    await forcedOuterFocus(page, input, '.mc-row');
    await input.focus(); await screenshot(page, 'forced-colors-hosted-recipients');
    await noErrors(page, errors);
  } finally { await ctx.close(); }
});

test('forced-colors: native Mail compose, quick reply and compound settings retain visible outer focus', async () => {
  const { ctx, page, errors } = await open({ native: true, width: 390, theme: 'light' });
  try {
    await page.emulateMedia({ forcedColors: 'active' });
    await forcedOuterFocus(page, page.locator('.field[data-k="to"] input'), '.field');
    await page.locator('.field[data-k="to"] input').focus(); await screenshot(page, 'forced-colors-native-recipients');
    await page.locator('.sheet.open').getByRole('button', { name: 'Close', exact: true }).click();
    await page.locator('.sheet').waitFor({ state: 'detached' });
    await page.locator('.row[data-id]').first().click(); await page.locator('.qr-field').waitFor();
    await forcedOuterFocus(page, page.locator('.qr-field'), '.qr');
    const origin = new URL(page.url()).origin;
    await page.goto(origin + '/?demo#settings'); await page.locator('.set-sheet .set-row').first().waitFor();
    await page.locator('.set-row').filter({ hasText: '@' }).first().click();
    await forcedOuterFocus(page, page.locator('.set-sheet .set-input'), '.set-field');
    await page.locator('.set-sheet .set-input').focus(); await screenshot(page, 'forced-colors-native-settings');
    const current = page.locator('.set-page:not(.to-left):not(.to-right)');
    await current.getByRole('button', { name: 'Back to Settings', exact: true }).click();
    await current.locator('.set-add').click();
    await forcedOuterFocus(page, page.locator('.set-sheet .set-local'), '.set-addr');
    await noErrors(page, errors);
  } finally { await ctx.close(); }
});

test('Standalone Mail expands a quick reply with its cursor, recipient and draft text intact', async () => {
  const {ctx,page,errors} = await open({native:true,width:390,theme:'light'});
  try {
    await page.locator('.sheet.open').getByRole('button',{name:'Close',exact:true}).click();
    await page.locator('.sheet').waitFor({state:'detached'});
    const row = page.locator('.row[data-id]').first();
    assert.equal(await row.locator('..').evaluate(el => getComputedStyle(el).backgroundImage), 'none');
    await row.click();
    const field = page.locator('.qr-field');
    await field.waitFor();
    const bar = page.locator('.pane.detail .qr');
    // Visibility does not mean the phone pane has finished sliding into view.
    // Its parents can also still be restoring the scale used behind compose.
    await bar.evaluate(async el => {
      const animations = [];
      for (let node = el; node; node = node.parentElement) {
        animations.push(...node.getAnimations().filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime)));
      }
      await Promise.allSettled(animations.map(a => a.finished));
    });
    assert.equal(await bar.getByRole('button').count(), 2);
    const reading = page.locator('.pane.detail .scroll');
    const scroll = await reading.boundingBox();
    const reply = await bar.boundingBox();
    assert.ok(scroll.y + scroll.height <= reply.y && reply.height <= 56);
    assert.ok(reply.width >= 360 && reply.x >= 0 && reply.x + reply.width <= 390, `Quick reply must fit the phone viewport: ${JSON.stringify(reply)}`);
    await field.fill('Thursday works for me.');
    await field.focus();
    await page.evaluate(() => __geometryViewport(410));
    await page.waitForFunction(() => document.querySelector('.pane.detail .qr').getBoundingClientRect().bottom <= 410);
    await page.evaluate(() => __geometryViewport(844));
    await field.evaluate(el => el.setSelectionRange(3,9,'backward'));
    await page.getByRole('button',{name:'Reply options',exact:true}).click();
    await page.getByRole('menuitem',{name:'Expand reply',exact:true}).click();
    const editor = page.locator('.sheet.open .compose-text');
    assert.equal(await editor.inputValue(),'Thursday works for me.');
    assert.deepEqual(await editor.evaluate(el => [el.selectionStart,el.selectionEnd,el.selectionDirection]),[3,9,'backward']);
    assert.ok(await page.locator('.sheet.open [data-k=to] .token').count());
    assert.equal(await field.inputValue(),'');
    await noErrors(page,errors);
  } finally {await ctx.close();}
});

test('Standalone Mail attaches My card without losing the open draft',async()=>{
  const {ctx,page,errors}=await open({native:true,width:390,theme:'light'});
  try {
    await page.locator('.sheet.open .compose-text').fill('My details for Saturday');
    await page.getByRole('button',{name:'Files',exact:true}).click();
    const picker=page.locator('.ifl-contact-card');
    await picker.getByRole('button',{name:'Share contact'}).click();
    await picker.getByRole('button',{name:'Attach contact card'}).click();
    await page.locator('.sheet.open .mail-vcard').waitFor();
    assert.match(await page.locator('.sheet.open .mail-vcard').innerText(),/Contact card/i);
    assert.equal(await page.locator('.sheet.open .compose-text').inputValue(),'My details for Saturday');
    await noErrors(page,errors);
  }finally{await ctx.close();}
});

test('Standalone Mail keeps all four folder tabs visible beside search in narrow split view', async () => {
  const {ctx, page, errors} = await open({native:true, width:768, theme:'dark'});
  try {
    await page.locator('.sheet.open').getByRole('button',{name:'Close',exact:true}).click();
    await page.locator('.sheet').waitFor({state:'detached'});
    const tabs = page.locator('.pane.list .tabs');
    await tabs.waitFor();
    for (const width of [768, 700, 1024]) {
      await page.setViewportSize({width, height:844});
      await page.waitForFunction(() => document.body.classList.contains('pad') &&
        Math.abs(document.querySelector('.pane.detail').getBoundingClientRect().right - innerWidth) <= 1);
      await page.locator('.pane.list .row[data-id]').first().waitFor();
      await screenshot(page, 'mail-tabs-' + width);
      const layout = await tabs.evaluate(el => {
        const box = el.getBoundingClientRect();
        const entries = [...el.querySelectorAll('[role=tab]')];
        const fit = entries.every(tab => {
          const hit = tab.getBoundingClientRect(), label = tab.querySelector('.tab-l').getBoundingClientRect();
          return hit.width >= 44 && hit.left >= box.left && hit.right <= box.right &&
            label.width > 0 && label.left >= hit.left - 1 && label.right <= hit.right + 1;
        });
        return {count:entries.length, fit, readable:document.querySelector('.pane.detail').clientWidth >= 360};
      });
      assert.deepEqual(layout, {count:4, fit:true, readable:true}, 'Split view at '+width+'px');
      await tabs.getByRole('tab',{name:/^Done/}).click();
      assert.equal(await tabs.getByRole('tab',{name:/^Done/}).getAttribute('aria-selected'),'true');
      await tabs.getByRole('tab',{name:/^People/}).click();
    }
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('Standalone Mail lets the browser pinch to zoom on the page around the inbox', async () => {
  const { mailPage } = await import('../today/src/mailhost.js');
  const env = { ROOF_MAIL: '1', MAIL_ORIGIN: 'https://mail.test', AUTH_ORIGIN: 'https://auth.test' };
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.pathname !== '/mail/standalone/' && url.pathname !== '/mail/host.css') return route.fulfill({ status: 204 });
      const response = await mailPage(new Request(url), env);
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
    });
    await page.goto('https://inflite.test/mail/standalone/');
    const host = await page.evaluate(() => ({
      viewport: document.querySelector('meta[name=viewport]').content,
      gestures: [document.documentElement, document.body, document.querySelector('.mh-bar')].map(el => getComputedStyle(el).touchAction),
      layout: getComputedStyle(document.body).display
    }));
    assert.equal(host.layout, 'flex', 'the host stylesheet must load');
    assert.doesNotMatch(host.viewport, /maximum-scale\s*=|user-scalable\s*=\s*(?:no|0)/i);
    for (const action of host.gestures) assert.match(action, /^(?:auto|manipulation)$|\bpinch-zoom\b/);
  } finally { await page.close(); }
});
