// Isolated browser contract tests: all network calls use fixtures and no paid
// provider requests, real credentials, or remote GitHub writes are possible.
// Run with: node --test --test-concurrency=1 tests/hive-ui-browser.test.cjs
// Screenshots: set HIVE_UI_SCREENSHOTS to a writable artifact directory.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync, mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');
const PUBLIC = resolve(__dirname, '../today/public');
// Shared appearance intentionally loads account preferences only on canonical
// app hosts. Every request is still intercepted below; none reaches production.
const ORIGIN = 'https://inflite.ai';
let browser, hivePage;
before(async () => {
  ({ hivePage } = await import(pathToFileURL(resolve(__dirname, '../today/src/hive-page.js'))));
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = process.env.WEB_UI_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { await browser?.close(); });
const source = { url: 'https://example.org/research', title: 'Research evidence', start_index: 0, end_index: 14 };
const now = 1795500000000;
function defaultFixture() {
  return {
    owner: 'owner-a', ready: true,
    conversations: [{ id: 'alpha', title: 'Alpha research', mode: 'research', archived: false, created_at: now, updated_at: now }, { id: 'beta', title: 'Beta planning', mode: 'personal', archived: false, created_at: now, updated_at: now }],
    messages: { alpha: [{ id: 'alpha-first', prompt: 'Summarize the evidence', answer: 'Evidence here.\n\n| Finding | Status |\n| --- | --- |\n| Safe rendering | Verified |\n\n```js\nconst secure = true;\n```', status: 'completed', sources: [source], context: [], created_at: now }], beta: [{ id: 'beta-first', prompt: 'Plan a project', answer: 'Only beta content belongs here.', status: 'completed', sources: [], context: [], created_at: now }] },
    briefs: [], requests: [], overrides: new Map(), next: 1, older: null
  };
}
function nativeHivePage(withWallpaper, shellLayout, withHandoffs) {
  const optics = withWallpaper ? readFileSync(join(PUBLIC, 'index.html'), 'utf8').match(/<svg class="ifl-optics"[\s\S]*?<\/svg>/)?.[0] : '';
  if (withWallpaper) assert.ok(optics, 'the shell supplies the refractor SVG');
  const actions = '<div id="fixture-hive-actions" class="ifh-acts"></div>';
  const mount = '<div id="fixture-hive"></div>';
  const shell = shellLayout
    ? `<div id="in" class="today-in" hidden><div id="hd"><header class="ifl-hd ifh"><h1>Hive</h1>${actions}</header></div><div id="views"><main id="m-hive" class="view ifl-screen" data-app="hive">${mount}</main></div><div class="ifl-workspace ws-dock-host"><nav class="ws-dock" aria-label="Dock"><button class="ws-dock-button">Apps</button></nav></div></div>`
    : `<div id="in" hidden></div>${actions}${mount}`;
  const head = hivePage('fixture').split('<body')[0];
  return (shellLayout ? head.replace('</head>', '<link rel="stylesheet" href="/roof/workspace.css"></head>') : head) + `<body>
    <style nonce="fixture">
      ${shellLayout ? '' : 'body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }'}
      #fixture-hive-actions { align-self: flex-end; display: flex; gap: 6px; }
      #fixture-hive-actions button { min-width: 32px; min-height: 32px; }
      #fixture-hive { overflow: hidden; }
    </style>
    ${optics}${withWallpaper ? '<div class="sky" aria-hidden="true"><canvas></canvas></div>' : ''}
    ${shell}
    <script type="module" nonce="fixture">
      import { mount } from '/hive/roof/module.js';
      import { parse } from '/roof/router.js';
      import { createSheets } from '/roof/sheet.js';
      const root = document.querySelector('#fixture-hive');
      const actions = document.querySelector('#fixture-hive-actions');
      const html = document.documentElement;
      const screenEl = document.querySelector('#m-hive');
      if (screenEl) { html.classList.add('ifl-os'); html.dataset.app = 'hive'; }
      const fw = { screenEl, signal: new AbortController().signal, visible: () => true, fill(on) { if (screenEl) html.classList.toggle('ifl-fill', on); }, header: { set(value) {
        actions.replaceChildren(...value.acts.map(action => {
          const button = document.createElement('button');
          button.setAttribute('aria-label', action.label);
          button.dataset.act = action.icon;
          button.textContent = ({ search: '⌕', plus: '+', more: '…', sparkle: '✦' })[action.icon] || action.label;
          if (action.label === 'Hive tools') button.id = 'fixture-hive-tools';
          button.onclick = action.run;
          return button;
        }));
      } },
        tabs: { away(hide) { html.toggleAttribute('data-os-dock-away', hide); document.querySelector('.ws-dock').hidden = hide; } },
        nav: { section: key => show(key), href: (key, arg) => '#' + key + (arg ? '=' + encodeURIComponent(arg) : ''),
          go: path => show(...path.split('#').at(-1).split('=').map(decodeURIComponent)) } };
      window.fixtureHiveNav = fw.nav;
      fw.sheet = createSheets(fw);
      ${withHandoffs ? `window.__runHandoffs = []; fw.toast = message => { window.__toast = message; };
        fw.localAllowed = app => window.__block !== app;
        fw.workspace = { localTools:{commands:()=>[],editors:()=>({find:async (app,q)=>{window.__find=[app,q];return [{title:"Invoice.pdf",sub:"Files",run:()=>window.__picked=true}]}}),
          indexSource:async (app,cursor)=>{(window.__indexReads ||= []).push([app,cursor]);return window.__indexSource ? window.__indexSource(app,cursor) : {records:[],cursor:null};}},
          active: () => true, changed() {}, provide: provider => { window.__workspaceRun=provider.run; return () => {}; },
          handoffs: { take: token => token === "race" ? {kind:"race-question"} : null, send: async (app, kind, payload) => { window.__runHandoffs.push({ app, kind, payload }); return { ok: true }; } } };` : ''}
      const hive = mount(root, fw);
      window.fixtureHiveBusy = () => hive.busy();
      window.fixtureHiveFlush = () => hive.flush();
      window.fixtureHiveSettings = page => hive.settingsPanel(fw, () => true, page);
      async function show(key, arg) {
        fw.sheet.closeAll();
        fw.route = parse('/hive/#' + key + (arg ? '=' + encodeURIComponent(arg) : ''), { roof: true, origin: location.origin });
        await hive.show(fw.route);
      }
      const [key, arg] = location.hash.slice(1).split('=');
      await show(key || 'conversations', arg || new URL(location.href).searchParams.get('conversation'));
      document.querySelector('#in').hidden = false;
      root.dataset.hiveReady = 'true';
    </script></body></html>`;
}
async function open(options = {}) {
  const fixture = Object.assign(defaultFixture(), options.fixture || {}), errors = [], security = [];
  const context = await browser.newContext({ viewport: { width: options.width || 1280, height: options.height || 900 }, deviceScaleFactor: options.deviceScaleFactor, colorScheme: options.theme || 'dark', reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: !!options.mobile, isMobile: !!options.mobile });
  if (options.shellLayout) await context.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), { height: innerHeight, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: viewport });
    window.resizeHiveViewport = (height, offsetTop = 0, event = 'resize') => {
      Object.assign(viewport, { height, offsetTop });
      viewport.dispatchEvent(new Event(event));
    };
  });
  await context.addInitScript(() => {
    // Hive runs on this device. A request to the retired server chat endpoint
    // is recorded so tests can prove that no message ever leaves this way.
    window.__hiveStream = { requests: [] };
    const actualFetch = window.fetch.bind(window);
    window.fetch = async (input, options = {}) => {
      if (new URL(typeof input === 'string' ? input : input.url, location.href).pathname === '/hive/api/chat') window.__hiveStream.requests.push({ body: options.body, headers: options.headers });
      return actualFetch(input, options);
    };
    document.addEventListener('securitypolicyviolation', event => { window.__hivePolicyErrors ||= []; window.__hivePolicyErrors.push(event.violatedDirective + ': ' + event.blockedURI); });
  });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname === '/hive') return route.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': "default-src 'none'; script-src 'self' 'nonce-fixture'; style-src 'self' 'nonce-fixture'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" }, body: options.native ? nativeHivePage(options.wallpaper, options.shellLayout, options.handoffs) : hivePage('fixture') });
    if (url.pathname === '/account/api/account/appearance') return route.fulfill({ json: { signedIn: true, id: fixture.owner, palette: 'inflite', appearance: options.theme || 'dark', glass: options.glass ?? true } });
    if (!url.pathname.startsWith('/hive/api/')) {
      if (!['/theme.js', '/app.css', '/hive.svg', '/apps/fitness.svg', '/apps/calendar.svg', '/apps/markets.svg', '/apps/weather.svg', '/apps/mail.svg', '/apps/chat.svg'].includes(url.pathname) && !url.pathname.startsWith('/roof/') && !url.pathname.startsWith('/hive/assets/') && !url.pathname.startsWith('/hive/roof/')) return route.fulfill({ status: 404, body: '' });
      const type = url.pathname.endsWith('.css') ? 'text/css' : url.pathname.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript';
      try { return route.fulfill({ contentType: type, body: readFileSync(resolve(PUBLIC, '.' + url.pathname)) }); } catch { return route.fulfill({ status: 404, body: '' }); }
    }
    const path = url.pathname.slice('/hive/api/'.length), method = request.method(), owner = fixture.owner;
    let body; try { body = request.postDataJSON(); } catch {}
    fixture.requests.push({ path, method, body, search: url.search, headers: request.headers() });
    const reply = (data, status = 200, capturedOwner = owner) => route.fulfill({ status, headers: { 'X-Hive-Owner': capturedOwner, 'Cache-Control': 'no-store' }, json: data });
    if (fixture.overrides.has(method + ' ' + path)) return fixture.overrides.get(method + ' ' + path)({ route, reply, body, url, owner });
    if (path === 'health') return reply({ owner, storage: { ready: fixture.ready, schemaVersion: fixture.ready ? 16 : 5 }, thread: { ready: fixture.ready, receiptsReady: fixture.ready } });
    if (path === 'session') return reply({ owner, available: true, signedIn: true });
    if (path === 'setup') { fixture.ready = true; return reply({ ready: true, schemaVersion: 16 }); }
    if (path === 'conversations') {
      if (method === 'POST') { const conversation = { ...body, id: 'new-' + fixture.next++, created_at: now, updated_at: now, archived: false }; fixture.conversations.unshift(conversation); fixture.messages[conversation.id] = []; return reply({ conversation }, 201); }
      return reply({ conversations: fixture.conversations.filter(c => !!c.archived === (url.searchParams.get('archived') === '1')) });
    }
    let match = /^conversations\/([^/]+)(?:\/(export))?$/.exec(path);
    if (match) {
      const conversation = fixture.conversations.find(c => c.id === match[1]); if (!conversation) return reply({ code: 'not_found', error: 'Conversation missing.' }, 404);
      if (match[2] === 'export') return route.fulfill({ contentType: 'text/markdown', headers: { 'X-Hive-Owner': owner }, body: '# ' + conversation.title });
      if (method === 'PATCH') Object.assign(conversation, body);
      if (method === 'DELETE') { fixture.conversations = fixture.conversations.filter(c => c.id !== conversation.id); return reply({ deleted: true }); }
      if (url.searchParams.has('before')) return reply({ conversation, messages: fixture.older || [], hasMore: false, nextBeforeId: null });
      return reply({ conversation, messages: fixture.messages[conversation.id] || [], hasMore: !!fixture.older, nextBeforeId: fixture.older ? 'alpha-first' : null });
    }
    if (path === 'briefs') return reply({ briefs: fixture.briefs });
    match = /^briefs\/([^/]+)(?:\/(export))?$/.exec(path);
    if (match) { const brief = fixture.briefs.find(b => b.id === match[1]); if (method === 'DELETE') { fixture.briefs = fixture.briefs.filter(b => b.id !== match[1]); return reply({ deleted: true }); } if (match[2]) return route.fulfill({ contentType: 'text/markdown', headers: { 'X-Hive-Owner': owner }, body: '# ' + brief.title }); return reply({ brief }); }
    return reply({ error: 'Unhandled fixture route: ' + path, code: 'fixture_route_missing' }, 404);
  });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(ORIGIN + '/hive' + (options.conversation ? '?conversation=' + encodeURIComponent(options.conversation) : ''));
  if (options.native) await page.locator('[data-hive-ready="true"]').waitFor();
  else await page.waitForFunction(() => !document.body.classList.contains('session-check'));
  await page.waitForFunction(theme => document.documentElement.dataset.theme === theme, options.theme || 'dark');
  return { page, context, fixture, errors, security, async close() { security.push(...await page.evaluate(() => window.__hivePolicyErrors || [])); await context.close(); }, async screenshot(name) { if (!process.env.HIVE_UI_SCREENSHOTS) return; mkdirSync(process.env.HIVE_UI_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.HIVE_UI_SCREENSHOTS, name + '.png'), fullPage: true }); } };
}
async function openThread(t, title) { if (await t.page.locator('#navigation-toggle').isVisible()) await t.page.locator('#navigation-toggle').click(); await t.page.locator('#conversation-list').getByRole('button', { name: new RegExp(title) }).click(); await t.page.waitForFunction(title => document.getElementById('conversation-title').textContent === title, title); }
async function openPanel(t, name) { await t.page.locator('#open-workspace').click(); await t.page.locator('.workspace-tools [data-open="' + name + '"]').click(); await t.page.locator('#' + name + '-dialog').waitFor({ state: 'visible' }); }
async function openNativeTool(t, tool) {
  await t.page.locator('#fixture-hive-tools').click();
  const menu = t.page.getByRole('dialog', { name: 'Hive tools' });
  await menu.locator('[data-open="' + tool + '"]').click();
  const sheet = t.page.locator('#' + tool + '-dialog[open]');
  await sheet.waitFor();
  return sheet;
}
async function closeTool(sheet) {
  await sheet.locator('.ifs-head [data-close]').first().click();
  await sheet.waitFor({ state: 'hidden' });
}
async function eventually(check) { let last; for (let i = 0; i < 60; i++) { try { check(); return; } catch (error) { last = error; await new Promise(resolve => setTimeout(resolve, 20)); } } throw last; }

async function fixtureLocation(page) {
  await page.evaluate(() => {
    window.__hiveLocation = { calls: 0 };
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition(success, error, options) {
        Object.assign(window.__hiveLocation, {
          calls: window.__hiveLocation.calls + 1,
          grant: () => success({ coords: { latitude: 52.838349, longitude: 1.375481 } }),
          deny: () => error({ code: 1 }),
          options,
        });
      }
    } });
  });
}

function backdrop(locator) {
  return locator.evaluate(node => {
    const style = getComputedStyle(node);
    return style.backdropFilter || style.webkitBackdropFilter || 'none';
  });
}

function material(locator) {
  return locator.evaluate(node => {
    const style = getComputedStyle(node);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d');
    context.fillStyle = style.backgroundColor;
    context.fillRect(0, 0, 1, 1);
    return { radius: parseFloat(style.borderTopLeftRadius), shadow: style.boxShadow, alpha: context.getImageData(0, 0, 1, 1).data[3] };
  });
}

async function expectLens(page, locator, profile) {
  if (process.env.WEB_UI_BROWSER !== 'webkit') {
    const filter = await backdrop(locator);
    assert.ok(filter.includes('#ifl-system-lens-' + profile), filter);
    assert.ok(filter.includes('blur('), filter);
    return;
  }
  assert.match(await backdrop(locator), /blur\(/);
  const surface = await locator.elementHandle();
  await page.waitForFunction(node => {
    const bounds = node.getBoundingClientRect(), wallpaper = document.querySelector('.sky > canvas');
    const density = wallpaper.width / wallpaper.clientWidth;
    return density >= 1.99 && [...document.querySelectorAll('.sky > .ifl-orb-lens')].some(layer => {
      const lens = layer.getBoundingClientRect();
      return Math.abs(lens.x - bounds.x) < 1 && Math.abs(lens.y - bounds.y) < 1 &&
        Math.abs(lens.width - bounds.width) < 1 && Math.abs(lens.height - bounds.height) < 1 &&
        layer.firstElementChild.width >= Math.floor(bounds.width * density);
    });
  }, surface);
}

test('native Hive Liquid Glass uses the shared refractor and removes optics when Glass is Off', async () => {
  const t = await open({ native: true, wallpaper: true, width: 390, mobile: true, deviceScaleFactor: 2, conversation: 'alpha' });
  try {
    const { page } = t;
    const mode = process.env.WEB_UI_BROWSER === 'webkit' ? 'artwork' : 'backdrop';
    await page.locator(`html[data-refractor="${mode}"]`).waitFor({ state: 'attached' });
    const composer = page.locator('#composer');
    const actions = page.locator('#conversation-menu summary');
    const lensLayers = page.locator('.sky > .ifl-orb-lens');
    const expectTranslucency = async surface => {
      const { alpha } = await material(surface);
      assert.ok(alpha > 0 && alpha < 255, `expected a visible translucent tint, got alpha ${alpha}`);
    };
    await expectLens(page, composer, 'control');
    await expectTranslucency(composer);

    await actions.click();
    const menu = page.locator('#conversation-menu[open] > div');
    await expectLens(page, menu, 'sheet');
    await expectTranslucency(menu);
    await page.evaluate(() => InFliteAppearance.setGlass({ glass: false }, { preview: true }));
    assert.equal(await page.locator('html').getAttribute('data-refractor'), null);
    assert.equal(await backdrop(composer), 'none');
    assert.equal(await backdrop(menu), 'none');
    assert.equal((await material(composer)).alpha, 255);
    assert.equal((await material(menu)).alpha, 255);
    assert.equal(await lensLayers.count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Rename', exact: true }).isVisible(), true);

    await page.evaluate(() => InFliteAppearance.cancelGlassPreview());
    await expectLens(page, menu, 'sheet');
    await actions.click();
    await menu.waitFor({ state: 'hidden' });
    if (mode === 'artwork') await page.waitForFunction(() => document.querySelectorAll('.sky > .ifl-orb-lens').length === 1);

    await page.locator('#composer-options').click();
    const options = page.getByRole('dialog', { name: 'Hive', exact: true });
    await options.waitFor();
    await expectLens(page, options, 'sheet');
    await page.emulateMedia({ contrast: 'more' });
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-refractor'));
    assert.equal(await backdrop(options), 'none');
    assert.equal(await lensLayers.count(), 0);
    await options.getByRole('button', { name: 'Close Hive' }).click();
    await options.waitFor({ state: 'hidden' });

    await page.emulateMedia({ contrast: 'no-preference' });
    await page.locator(`html[data-refractor="${mode}"]`).waitFor({ state: 'attached' });
    const mount = page.locator('#fixture-hive');
    await mount.evaluate(root => {
      const pane = document.createElement('div');
      root.before(pane);
      pane.append(root);
      root.classList.add('ifl-in-pane');
    });
    assert.equal(await backdrop(composer), 'none');
    await lensLayers.first().waitFor({ state: 'detached' });
    await mount.evaluate(root => {
      root.classList.remove('ifl-in-pane');
      root.parentElement.replaceWith(root);
    });
    await expectLens(page, composer, 'control');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('the Hive wallpaper keeps its full page height and colour when the keyboard opens', async () => {
  const t = await open({ native: true, shellLayout: true, wallpaper: true, width: 390, height: 844, mobile: true });
  try {
    const { page } = t;
    const sky = page.locator('body > .sky');
    await page.locator('html[data-midnight-lava] .sky > canvas').waitFor();
    const restingHeight = (await sky.boundingBox()).height;
    await page.locator('#prompt').focus();
    await page.evaluate(() => resizeHiveViewport(440, 24));
    await page.locator('#in[data-hive-keyboard]').waitFor();
    // Android's resize-content mode also shortens CSS viewport units.
    await page.setViewportSize({ width: 390, height: 440 });
    await page.evaluate(() => resizeHiveViewport(440));
    let previousGround;
    for (const mode of ['still', 'plain']) {
      await page.evaluate(async mode => (await import('/roof/wallpaper.js')).setWallpaper(mode), mode);
      // Even reduced motion leaves a short colour transition. WebKit can
      // advance the canvas and the document on different animation frames.
      await page.waitForFunction(() => [document.documentElement, document.querySelector('body > .sky')]
        .every(el => !el.getAnimations().some(a => a.transitionProperty === 'background-color')));
      const paint = await sky.evaluate(el => ({
        height: el.getBoundingClientRect().height,
        ground: getComputedStyle(el).backgroundColor,
        page: getComputedStyle(document.documentElement).backgroundColor
      }));
      assert.ok(restingHeight >= 843 && Math.abs(paint.height - restingHeight) < 1, JSON.stringify({ mode, restingHeight, paint }));
      assert.notEqual(paint.ground, 'rgba(0, 0, 0, 0)');
      assert.equal(paint.page, paint.ground);
      if (mode === 'plain') assert.notEqual(paint.ground, previousGround);
      previousGround = paint.ground;
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => resizeHiveViewport(innerHeight));
    await page.locator('#in[data-hive-keyboard]').waitFor({ state: 'detached' });
    assert.equal(await page.locator('html').evaluate(el => el.style.getPropertyValue('--hive-wallpaper-height')), '');
  } finally { await t.close(); }
});

test('native Hive tools keep the conversation visible and group content without nested blur', async () => {
  const fixture = { briefs: [{ id: 'research-notes', title: 'Research notes', answer: 'A saved research answer.', sources: [source], created_at: now }] };
  const t = await open({ native: true, theme: 'light', fixture });
  try {
    const { page } = t;
    const starter = page.locator('.starter-grid');
    const glass = await material(starter);
    assert.ok(glass.radius >= 20 && glass.alpha === 255);
    assert.notEqual(glass.shadow, 'none');
    await page.evaluate(() => InFliteAppearance.setGlass({ glass: false }, { preview: true }));
    assert.equal((await material(starter)).radius, glass.radius);
    await page.evaluate(() => InFliteAppearance.cancelGlassPreview());

    for (const [name, content] of [['briefs', '.record-open'], ['local', '#local-tabs']]) {
      const sheet = await openNativeTool(t, name);
      const group = sheet.locator(content).first();
      await group.waitFor();
      assert.equal(await backdrop(group), 'none');
      assert.equal(await page.locator('#conversation-main').isVisible(), true);
      await closeTool(sheet);
    }
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('mobile Hive keeps the draft and exposes history, briefs and Hive Local through tools', async () => {
  const fixture = { briefs: [{ id: 'research-notes', title: 'Research notes', answer: 'A saved research answer.', sources: [source], created_at: now }] };
  const t = await open({ native: true, shellLayout: true, wallpaper: true, width: 390, height: 844, mobile: true, fixture });
  try {
    const { page } = t;
    await page.locator('#prompt').fill('Keep my draft while I look around');
    await page.getByRole('button', { name: 'Find a conversation', exact: true }).click();
    const history = page.getByRole('dialog', { name: 'Conversations', exact: true });
    await history.getByRole('button', { name: /Alpha research/ }).waitFor();
    await history.getByRole('button', { name: 'Close conversations' }).click();
    await history.waitFor({ state: 'hidden' });
    const briefs = await openNativeTool(t, 'briefs');
    await briefs.getByRole('button', { name: /Research notes/ }).waitFor();
    await closeTool(briefs);
    const local = await openNativeTool(t, 'local');
    await local.locator('#local-tabs').waitFor();
    await closeTool(local);
    const tools = page.getByRole('dialog', { name: 'Hive tools' });
    await page.locator('#fixture-hive-tools').click();
    for (const gone of ['inbox', 'environments', 'runs', 'schedules', 'usage', 'settings', 'patches']) assert.equal(await tools.locator('[data-open="' + gone + '"]').count(), 0, gone + ' is not offered');
    await closeTool(tools);
    assert.equal(await page.locator('#prompt').inputValue(), 'Keep my draft while I look around');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
test('the mobile Hive composer stays against the keyboard and returns above the dock', async () => {
  const t = await open({ native: true, shellLayout: true, width: 390, height: 844, mobile: true });
  try {
    const { page } = t;
    const composer = page.locator('#composer'), prompt = page.locator('#prompt');
    const dock = page.getByRole('navigation', { name: 'Dock' });
    const bottom = () => composer.evaluate(el => el.getBoundingClientRect().bottom);
    const checkLine = async () => {
      const text = await prompt.evaluate(el => {
        const box = el.getBoundingClientRect(), style = getComputedStyle(el);
        return { right: box.right, center: box.top + el.clientTop + parseFloat(style.paddingTop) + parseFloat(style.lineHeight) / 2 };
      });
      const plus = await page.locator('#composer-options').boundingBox(), send = await page.locator('#send').boundingBox();
      assert.ok(text.right <= plus.x + 1 && plus.x + plus.width <= send.x + 1);
      for (const button of [plus, send]) assert.ok(Math.abs(button.y + button.height / 2 - text.center) <= 1,
        'message text, context and Send should share one centreline');
      // The message row stays one line; a setup hint (Hive isn't installed here) sits below it.
      const assistance = await composer.locator('.composer-assistance').evaluate(el => el.getBoundingClientRect().height);
      assert.ok((await composer.boundingBox()).height - assistance <= 56);
    };
    await checkLine();
    const restingBottom = await bottom();
    assert.ok(restingBottom <= (await dock.boundingBox()).y, 'the resting composer clears the dock');
    await prompt.fill('First line\nSecond line\nThird line');
    assert.ok((await prompt.boundingBox()).height > 44, 'longer drafts can still expand');
    await prompt.fill('An unfinished question '.repeat(4));
    assert.ok((await prompt.boundingBox()).height > 44, 'soft wrapping expands without explicit line breaks');
    // Wide system fonts can wrap the same sentence at 390px. Check the
    // return to a single row with a short draft on all supported fonts.
    const draft = 'Unsent question';
    await prompt.fill(draft);
    await checkLine();
    await page.evaluate(() => {
      // Opening a keyboard can change the layout viewport without changing the physical screen.
      const width = screen.width, height = screen.height;
      Object.defineProperties(screen, { width: { value: width }, height: { value: height } });
    });

    // iOS can resize the suggestion bar and pan the visible viewport without
    // changing the layout viewport. Both events must keep the composer attached.
    const checkKeyboard = async (height, offset = 0, event = 'resize') => {
      await page.evaluate(async ([h, y, type]) => {
        resizeHiveViewport(h, y, type);
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, [height, offset, event]);
      const gap = height + offset - await bottom();
      assert.ok(Math.abs(gap) <= 1, `composer gap is ${gap}px after keyboard ${event} (${height}px, offset ${offset}px)`);
      assert.equal(await dock.isVisible(), false);
      assert.equal(await prompt.evaluate(el => el === document.activeElement), true);
    };
    await checkKeyboard(500);
    await checkKeyboard(456);
    // Safari may also scroll the page to reveal the input. Give the headless
    // document enough scroll range to reproduce that automatic adjustment.
    const pageScroll = await page.evaluate(() => {
      const tail = document.createElement('div');
      tail.id = 'fixture-scroll-range';
      tail.style.height = '200vh';
      document.body.append(tail);
      window.scrollTo(0, 64);
      return scrollY;
    });
    assert.ok(pageScroll > 0);
    await checkKeyboard(456, 32, 'scroll');
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('#fixture-scroll-range').remove(); });

    // Some mobile browsers resize both viewports to the keyboard boundary.
    await page.setViewportSize({ width: 390, height: 460 });
    await checkKeyboard(460);

    await prompt.blur();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => resizeHiveViewport(innerHeight));
    await dock.waitFor();
    // WebKit restores dvh on a later frame than the dock's visibility change.
    await page.waitForFunction(resting => Math.abs(document.querySelector('#composer').getBoundingClientRect().bottom - resting) <= 1,
      restingBottom, { timeout: 2000 });
    assert.equal(await prompt.inputValue(), draft);
  } finally { await t.close(); }
});

for (const [width, theme] of [[320, 'dark'], [1440, 'light']]) test('native Hive keeps one conversation surface and restores legacy tool links at ' + width + 'px', async () => {
  const fixture = { briefs: [{ id: 'research-notes', title: 'Research notes', answer: 'A saved research answer.', sources: [source], created_at: now }] };
  const t = await open({ native: true, width, theme, mobile: width < 721, fixture });
  try {
    const { page } = t;
    if (width <= 720) await page.getByRole('button', { name: 'Suggestions', expanded: false }).waitFor();
    else await page.getByRole('group', { name: 'Start a conversation' }).waitFor();
    const sections = await page.evaluate(async () => (await import('/roof/router.js')).REGISTRY.hive.sections);
    assert.deepEqual(sections.map(([key]) => key), ['conversations']);
    assert.equal(await page.locator('[role=tablist]:visible, #fixture-nav:visible, #mode:visible, #intent-code:visible, #intent-ask:visible').count(), 0);
    await page.locator('#prompt').fill('Keep this draft');
    await t.screenshot('hive-native-conversation-' + width);
    // Links saved by earlier releases (Tasks, cloud environments) now open the conversation.
    for (const route of ['tasks', 'environments']) {
      await page.evaluate(route => window.fixtureHiveNav.go('/hive/#' + route), route);
      await page.locator('#conversation-main').waitFor();
      assert.equal(await page.locator('dialog[open]').count(), 0, route + ' opens no sheet');
      assert.equal(await page.locator('#prompt').inputValue(), 'Keep this draft');
    }
    for (const [route, panel] of [['briefs', 'briefs'], ['settings', 'local']]) {
      await page.evaluate(route => window.fixtureHiveNav.go('/hive/#' + route), route);
      const sheet = page.locator('#' + panel + '-dialog[open]');
      await sheet.waitFor();
      assert.equal(await page.locator('#conversation-main').isVisible(), true);
      assert.equal(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, panel + ' fits the viewport');
      if (route === 'briefs') {
        await sheet.getByRole('button', { name: /Research notes/ }).click();
        await sheet.getByText('A saved research answer.').waitFor();
      }
      await t.screenshot('hive-native-' + route + '-' + width);
      await closeTool(sheet);
      assert.equal(await page.locator('#prompt').inputValue(), 'Keep this draft');
    }
    await page.locator('#composer-options').click();
    const local = page.getByRole('dialog', { name: 'Hive' });
    await local.waitFor();
    assert.equal(await page.locator('#mode:visible, #mode-choices:visible, #intent-ask:visible, #intent-code:visible, [data-chat-mode]').count(), 0);
    await closeTool(local);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) test('mobile-first layout fits ' + width + 'px in ' + theme + ' appearance', async () => {
  const t = await open({ width, theme, height: 844, mobile: width < 721 });
  try {
    await t.screenshot('hive-' + width + '-' + theme);
    assert.equal(await t.page.locator('#upgrade-storage').isVisible(), false);
    assert.match(await t.page.locator('#connection-label').textContent(), /On this device|Turn on Hive/);
    const geometry = await t.page.evaluate(() => { const header = document.querySelector('.hive-header').getBoundingClientRect(), composer = document.querySelector('.composer').getBoundingClientRect(), main = document.querySelector('.conversation-main').getBoundingClientRect(); return { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, headerBottom: header.bottom, mainTop: main.top, composerBottom: composer.bottom, composerRight: composer.right, composerLeft: composer.left, theme: document.documentElement.dataset.theme }; });
    assert.ok(geometry.scrollWidth <= geometry.width + 1, JSON.stringify(geometry)); assert.ok(geometry.composerBottom <= geometry.height + 1, JSON.stringify(geometry)); assert.ok(geometry.composerLeft >= 0 && geometry.composerRight <= geometry.width + 1, JSON.stringify(geometry)); assert.ok(geometry.mainTop >= geometry.headerBottom - 1, JSON.stringify(geometry)); assert.equal(geometry.theme, theme);
    await openThread(t, 'Alpha research');
    assert.equal(await t.page.locator('.message-content table').count(), 1); assert.equal(await t.page.getByRole('button', { name: 'Copy code' }).count(), 1); assert.equal(await t.page.locator('.inline-citation').count(), 1);
    await t.screenshot('hive-conversation-' + width + '-' + theme);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

// Playwright's WebKit screenshotter momentarily inserts an unnonced
// <style>body {}</style> to synchronize animations. Keep the application CSP
// strict, and verify its runtime separately without screenshot instrumentation.
// These cases cover both appearances, mobile/desktop navigation, Markdown and
// dynamic connection rendering; no style-src violations are ignored here.
for (const [width, theme] of [[320, 'light'], [1280, 'dark']]) test('strict CSP covers the ' + width + 'px ' + theme + ' workspace without screenshot instrumentation', async () => {
  const t = await open({ width, theme, height: 844, mobile: width < 721 });
  try {
    await openThread(t, 'Alpha research');
    assert.equal(await t.page.locator('.message-content table').count(), 1);
    assert.equal(await t.page.locator('.inline-citation').count(), 1);
    await openPanel(t, 'local');
    await t.page.locator('#local-tabs').waitFor();
    t.fixture.ready = false;
    await t.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await t.page.locator('#connection-label', { hasText: 'Finish setup' }).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('setup runs only when storage requires it, then removes the upgrade action', async () => {
  const t = await open({ fixture: { ready: false } }); try { assert.equal(await t.page.locator('#upgrade-storage').isVisible(), true); await t.page.locator('#upgrade-storage').click(); await t.page.locator('#setup-banner').waitFor({ state: 'hidden' }); assert.equal(t.fixture.requests.filter(r => r.path === 'setup').length, 1); assert.deepEqual(t.errors, []); } finally { await t.close(); }
});

test('a superseded conversation cannot replace a newer selection or its in-progress draft', async () => {
  const t = await open();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    await openThread(t, 'Alpha research');
    t.fixture.overrides.set('GET conversations/beta', async ({ reply }) => {
      await gate;
      return reply({ conversation: t.fixture.conversations.find(c => c.id === 'beta'), messages: t.fixture.messages.beta });
    });
    await t.page.locator('#conversation-list').getByRole('button', { name: /Beta planning/ }).click();
    await t.page.getByText('Loading conversation…', { exact: true }).waitFor();
    await t.page.locator('#prompt').fill('A draft edited during navigation');
    assert.equal(await t.page.locator('#send').isDisabled(), true);
    await openThread(t, 'Alpha research');
    release();
    await t.page.waitForFunction(() => document.getElementById('messages').getAttribute('aria-busy') !== 'true');
    assert.equal(await t.page.locator('#prompt').inputValue(), 'A draft edited during navigation');
    assert.match(await t.page.locator('#messages').textContent(), /Evidence here/);
    assert.equal(await t.page.locator('#send').isEnabled(), true);
    assert.deepEqual(t.errors, []);
  } finally { release(); await t.close(); }
});

test('conversation search includes title and mode while archive navigation ignores stale results', async () => {
  const t = await open();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const task = t.fixture.conversations[1];
  try {
    await t.page.locator('#conversation-search').fill('personal beta');
    await t.page.locator('#conversation-list').getByRole('button', { name: /Beta planning/ }).waitFor();
    assert.equal(await t.page.locator('#conversation-list').getByRole('button', { name: /Alpha research/ }).count(), 0);
    t.fixture.overrides.set('GET conversations', async ({ reply, url }) => {
      if (url.searchParams.get('archived') === '1') {
        await gate;
        return reply({ conversations: [{ ...task, id: 'archived', title: 'Stale archive', archived: true }] });
      }
      return reply({ conversations: [task] });
    });
    await t.page.locator('#show-archived').check();
    await t.page.getByText('Loading conversations…', { exact: true }).waitFor();
    await t.page.locator('#show-archived').uncheck();
    release();
    await t.page.locator('#conversation-list').getByRole('button', { name: /Beta planning/ }).waitFor();
    assert.doesNotMatch(await t.page.locator('#conversation-list').textContent(), /Stale archive/);
  } finally { release(); await t.close(); }
});

test('saved history retains safe formatting, sources, pagination and saved briefs', async () => {
  const briefs = [{ id: 'brief-1', title: 'Saved brief', created_at: now, prompt: 'Summarize the evidence', answer: 'Evidence here.', sources: [source] }];
  const t = await open({ fixture: { briefs, older: [{ id: 'older-first', prompt: 'Older question', answer: 'Older answer', status: 'completed', sources: [], context: [] }] } }); try {
    t.fixture.messages.alpha[0].answer += '\n\n<script>window.__injected=true</script>\n\n[unsafe](javascript:alert(1))'; await openThread(t, 'Alpha research');
    await t.page.locator('#load-older-messages').click(); await t.page.locator('#older-history').waitFor({ state: 'hidden' }); assert.equal(await t.page.locator('.turn').count(), 2); assert.match(await t.page.locator('#messages').textContent(), /Older answer/); assert.equal(await t.page.evaluate(() => !!window.__injected), false); assert.equal(await t.page.locator('#messages script, #messages img, #messages a[href^="javascript:"]').count(), 0);
    assert.equal(await t.page.getByRole('button', { name: 'Save as brief' }).count(), 0); await openPanel(t, 'briefs'); await t.page.locator('#briefs-list .record-open').click(); await t.page.locator('#brief-detail .source-list a').waitFor(); assert.match(await t.page.locator('#brief-detail').textContent(), /Research evidence/); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('resource permission errors keep the workspace, session failures clear all private state', async () => {
  const t = await open(); try {
    await openThread(t, 'Alpha research'); t.fixture.overrides.set('GET briefs', ({ reply }) => reply({ code: 'forbidden', error: 'Briefs access needs attention.' }, 403)); await openPanel(t, 'briefs');
    await t.page.waitForFunction(() => document.getElementById('briefs-list').textContent.includes('access needs attention')); assert.equal(await t.page.evaluate(() => document.body.classList.contains('session-check')), false); await t.page.locator('#briefs-dialog [data-close]').click(); assert.match(await t.page.locator('#messages').textContent(), /Evidence here/);
    t.fixture.overrides.set('GET health', ({ reply }) => reply({ code: 'sign_in_required', error: 'Sign in to continue.' }, 401)); await t.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await t.page.waitForFunction(() => document.body.classList.contains('session-check') && document.getElementById('messages').children.length === 0); assert.equal(await t.page.locator('#prompt').inputValue(), ''); assert.equal(await t.page.locator('#conversation-list').textContent(), ''); assert.match(await t.page.locator('#session-notice').textContent(), /Sign in/); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('a session change cancels an in-progress private export', async () => {
  const t=await open();
  try {
    await openThread(t,'Alpha research');
    await t.page.evaluate(()=>{
      const send=window.fetch;
      window.fetch=(url,options)=>{
        if(!String(url).endsWith('/export')) return send(url,options);
        window.exportStarted=true;
        return new Promise((resolve,reject)=>options.signal?.addEventListener('abort',()=>{
          window.exportAborted=true;
          reject(new DOMException('Cancelled','AbortError'));
        }));
      };
    });
    await t.page.locator('#conversation-menu summary').click();
    await t.page.locator('#export-conversation').click();
    await t.page.waitForFunction(()=>window.exportStarted);
    t.fixture.overrides.set('GET health',({reply})=>reply({code:'sign_in_required',error:'Sign in to continue.'},401));
    await t.page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await t.page.waitForFunction(()=>window.exportAborted&&document.getElementById('messages').children.length===0);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('large histories page on demand and keep private searches out of URLs',async()=>{
  const rows=Array.from({length:201},(_,n)=>({id:'id-'+n,title:n===200?'Older research':'Research '+n,mode:'research',updated_at:now-n}));
  const queries=[];
  const overrides=new Map([
    ['GET conversations',({url,reply})=>reply(url.searchParams.has('before')
      ? {conversations:rows.slice(200),nextCursor:null}
      : {conversations:rows.slice(0,200),nextCursor:'cursor-200'})],
    ['POST conversations/search',({body,reply})=>{queries.push(body);return reply({conversations:rows.slice(200),nextCursor:null});}]
  ]);
  const t=await open({fixture:{overrides}});
  try {
    const list=t.page.locator('#conversation-list'),search=t.page.locator('#conversation-search');
    await list.getByRole('button',{name:'Show more conversations'}).waitFor();
    assert.equal(await list.locator('.hive-disclosure').count(),50);
    for(let i=0;i<4;i++)await list.getByRole('button',{name:'Show more conversations'}).click();
    await list.getByRole('button',{name:/Older research/}).waitFor();
    assert.equal(t.fixture.requests.filter(r=>r.path==='conversations'&&r.search.includes('before=')).length,1);
    // Reload the initial index, then search across its page boundary.
    await t.page.reload();
    await list.getByRole('button',{name:'Show more conversations'}).waitFor();
    await search.evaluate(input=>{
      input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      input.value='Old';
      input.dispatchEvent(new InputEvent('input',{isComposing:true,bubbles:true}));
    });
    await t.page.waitForTimeout(200);
    assert.equal(queries.length,0);
    await search.evaluate(input=>{input.value='Older research';input.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));});
    await list.getByRole('button',{name:/Older research/}).waitFor();
    assert.deepEqual(queries,[{archived:false,query:'older research',before:null}]);
    assert.equal(t.fixture.requests.filter(r=>r.path==='conversations/search')[0].search,'');
    await t.page.locator('#clear-conversation-search').click();
    assert.equal(await list.locator('.hive-disclosure').count(),50);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('account switching drops late private responses and starts the new account cleanly', async () => {
  const t = await open(); let release; try {
    await openThread(t, 'Alpha research'); await t.page.locator('#prompt').fill('Unsent private alpha draft');
    const delayed = new Promise(resolve => { release = resolve; }); let held = false;
    t.fixture.overrides.set('GET briefs', async ({ reply, owner }) => { if (!held) { held = true; t.fixture.overrides.delete('GET briefs'); await delayed; try { return await reply({ briefs: [{ id: 'late-brief', title: 'LATE OWNER A PRIVATE DATA', created_at: now }] }, 200, owner); } catch { return; } } });
    await openPanel(t, 'briefs'); await eventually(() => assert.equal(held, true)); t.fixture.owner = 'owner-b'; t.fixture.briefs = []; t.fixture.conversations = []; t.fixture.messages = {};
    await t.page.evaluate(() => window.dispatchEvent(new Event('focus'))); await t.page.waitForFunction(() => !document.body.classList.contains('session-check') && document.getElementById('conversation-title').textContent === 'New conversation'); release();
    await t.page.waitForTimeout(40); assert.equal(await t.page.locator('#prompt').inputValue(), ''); assert.doesNotMatch(await t.page.locator('body').textContent(), /LATE OWNER A|Alpha research|Unsent private/); assert.equal(new URL(t.page.url()).searchParams.has('conversation'), false); assert.deepEqual(t.errors, []);
  } finally { release?.(); await t.close(); }
});

test('mobile sheets restore focus and Hive chrome respects Glass Off', async () => {
  const t = await open({ width: 390, mobile: true, glass: false });
  try {
    await t.page.waitForFunction(() => document.documentElement.dataset.glass === 'off');
    const chrome = await t.page.locator('.hive-header').evaluate(el => {
      const style = getComputedStyle(el);
      return { blur: style.backdropFilter || style.webkitBackdropFilter, background: style.backgroundColor };
    });
    assert.equal(chrome.blur, 'none');
    assert.equal(chrome.background, 'rgb(27, 27, 27)');
    const toggle = t.page.locator('#navigation-toggle');
    await toggle.click();
    await t.page.locator('#navigation-dialog').waitFor();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    await t.page.keyboard.press('Escape');
    await t.page.locator('#navigation-dialog').waitFor({ state: 'hidden' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await toggle.evaluate(el => document.activeElement === el), true);
    await openPanel(t, 'briefs');
    await t.page.locator('#briefs-dialog [data-close]').click();
    assert.equal(await t.page.locator('#open-workspace').evaluate(el => document.activeElement === el), true);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('the mobile composer fits the keyboard viewport and keeps an unsent message until Hive Local is ready', async () => {
  const t = await open({ width: 390, mobile: true });
  try {
    await openThread(t, 'Alpha research');
    const prompt = t.page.locator('#prompt');
    const goal = 'Explain the evidence';
    await prompt.fill(goal);
    const keyboardLayout = await t.page.evaluate(() => {
      Object.defineProperty(window.visualViewport, 'height', { configurable: true, value: 450 });
      window.visualViewport.dispatchEvent(new Event('resize'));
      return {
        composerBottom: document.getElementById('composer').getBoundingClientRect().bottom,
        viewportHeight: window.visualViewport.height,
        fitted: document.body.classList.contains('hive-keyboard')
      };
    });
    assert.ok(keyboardLayout.fitted && keyboardLayout.composerBottom <= keyboardLayout.viewportHeight + 1, JSON.stringify(keyboardLayout));
    await t.page.evaluate(() => {
      delete window.visualViewport.height;
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await t.page.locator('#send').click();
    await t.page.locator('#local-dialog').waitFor();
    assert.equal(await prompt.inputValue(), goal);
    assert.equal(await t.page.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.equal(t.fixture.requests.some(call => call.path === 'chat'), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('conversation actions rename, export, archive, restore and confirm deletion', async () => {
  const t = await open();
  try {
    await openThread(t, 'Alpha research');
    const actions = () => t.page.locator('#conversation-menu summary').click();
    await actions();
    t.page.once('dialog', dialog => dialog.accept('Renamed research'));
    await t.page.locator('#rename-conversation').click();
    await t.page.waitForFunction(() => document.getElementById('conversation-title').textContent === 'Renamed research');
    await actions();
    const [download] = await Promise.all([
      t.page.waitForEvent('download'),
      t.page.locator('#export-conversation').click()
    ]);
    assert.equal(download.suggestedFilename(), 'Renamed-research.md');
    await t.page.locator('#archive-conversation').click();
    await t.page.waitForFunction(() => document.getElementById('conversation-title').textContent === 'New conversation');
    await t.page.locator('#show-archived').check();
    await openThread(t, 'Renamed research');
    await actions();
    assert.equal(await t.page.locator('#archive-conversation').textContent(), 'Restore conversation');
    await t.page.locator('#archive-conversation').click();
    await t.page.waitForFunction(() => document.getElementById('conversation-title').textContent === 'New conversation');
    await t.page.locator('#show-archived').uncheck();
    await openThread(t, 'Renamed research');
    await actions();
    t.page.once('dialog', dialog => dialog.dismiss());
    await t.page.locator('#delete-conversation').click();
    assert.equal(t.fixture.requests.filter(call => call.method === 'DELETE').length, 0);
    t.page.once('dialog', dialog => dialog.accept());
    await t.page.locator('#delete-conversation').click();
    await t.page.waitForFunction(() => document.getElementById('conversation-title').textContent === 'New conversation');
    assert.equal(t.fixture.requests.filter(call => call.method === 'DELETE').length, 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});


test('an unavailable conversation has a working new-conversation recovery action', async () => {
  const t = await open({ conversation: 'no-longer-exists' });
  try {
    await t.page.getByRole('button', { name: 'Start a new conversation', exact: true }).waitFor();
    await t.page.getByRole('button', { name: 'Start a new conversation', exact: true }).click();
    assert.equal(await t.page.locator('#conversation-title').textContent(), 'New conversation'); assert.equal(new URL(t.page.url()).searchParams.has('conversation'), false);
    await t.page.locator('#prompt').fill('A fresh conversation'); assert.equal(await t.page.locator('#send').isEnabled(), true); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});


test('ride planning reviews current app data and requires a separate confirmation before paired writes', async () => {
  const t = await open({native:true, width:390, height:844, mobile:true, fixture:{connected:false}});
  try {
    const {page,fixture} = t;
    const start = Date.now()-86400000, end = start+7200000;
    let watch = null, stale = true;
    const overrides = fixture.overrides;
    overrides.set('GET ride-watch',({reply})=>reply({watch}));
    overrides.set('POST ride-watch/preview',({reply})=>reply({state:'ready', day:'2026-11-27', minutes:120, returnBy:'12:00', timezone:'Europe/London',
      route:{id:'my-route',name:'Richmond Park',version:'route-version',line:[[-.25,51.46],[-.26,51.45]],pins:[{lon:-.26,lat:51.45,label:'Café gate'}]},
      expectedRevision:0, calendarVersion:0, warningCoverage:'partial', choices:[{start,end,reviewKey:'checked-forecast',rainChance:20,gust:14,forecastPartial:false,daylight:true,warnings:[]}]}));
    const sent=[];
    overrides.set('POST ride-watch/confirm',({body,reply})=>{
      sent.push(body);
      if (stale) {stale=false; return reply({error:'Review changed conditions.'},409);}
      watch={routeName:'Richmond Park',calendarId:'c'.repeat(32),day:'2026-11-27',start,end,minutes:120,timezone:'Europe/London',returnBy:'12:00',status:'watching',expiresAt:start,revision:1,mode:body.mode,maxEarlier:body.maxEarlier};
      return reply({watch});
    });
    overrides.set('POST ride-watch/stop',({body,reply})=>{
      assert.equal(body.expectedRevision,1);
      watch={...watch,revision:2,status:'stopped'}; return reply({watch});
    });
    overrides.set('POST ride-watch/review',({body,reply})=>reply(body.activityId ?
      {comparison:{id:'activity-1',name:'Park loop',start,end:end+600000,elapsedSeconds:7800,avgPower:null,avgHeartRate:120},activities:[]} :
      {comparison:null,activities:[{id:'activity-1',name:'Park loop',start}]}));
    await page.locator('#prompt').fill('Fit a two-hour ride into my weekend and get me home by noon');
    await page.getByRole('button',{name:'Plan ride',exact:true}).click();
    const dialog=page.locator('#ride-watch-dialog[open]');
    await dialog.getByRole('button',{name:'Compare departures'}).waitFor();
    assert.equal(await dialog.getByLabel('Duration (minutes)').inputValue(),'120');
    assert.equal(await dialog.getByLabel('Return by (optional)').inputValue(),'12:00');
    await dialog.getByRole('button',{name:'Compare departures'}).click();
    await dialog.getByRole('img',{name:/Richmond Park route/}).waitFor();
    await dialog.getByText('Café gate').waitFor();
    assert.equal(sent.length,0);
    await dialog.getByRole('button',{name:'Review this departure'}).click();
    await dialog.getByRole('button',{name:'Save ride and Calendar'}).click();
    await dialog.getByText('The ride, calendar or forecast changed.',{exact:false}).waitFor();
    await dialog.getByRole('button',{name:'Compare departures'}).click();
    await dialog.getByRole('button',{name:'Review this departure'}).click();
    await dialog.getByLabel('Allow an earlier departure').check();
    await dialog.getByLabel('Maximum minutes earlier').fill('15');
    await dialog.getByRole('button',{name:'Save ride and Calendar'}).click();
    await dialog.getByRole('heading',{name:'Watching your ride'}).waitFor();
    assert.equal(sent.length,2); assert.equal(sent[0].mode,'suggest'); assert.equal(sent[1].maxEarlier,15);
    assert.equal(sent[1].expectedRevision,0); assert.equal(sent[1].calendarVersion,0); assert.equal(sent[1].routeVersion,'route-version'); assert.equal(sent[1].reviewKey,'checked-forecast');
    assert.match(sent[1].operationId,/^[a-f0-9-]{36}$/);
    assert.equal(await dialog.getByRole('link',{name:'Open Calendar event'}).getAttribute('href'),'/calendar/#item='+'c'.repeat(32));
    await dialog.getByRole('button',{name:'Stop watching'}).click();
    await dialog.getByRole('heading',{name:'Watch stopped'}).waitFor();
    await dialog.getByRole('button',{name:'Compare with a recorded ride'}).click();
    await dialog.getByRole('button',{name:/Park loop/}).click();
    await dialog.getByText('10 min later',{exact:false}).waitFor();
    assert.equal(await dialog.getByText('Average power').count(),0);
    assert.equal(await dialog.getByRole('link',{name:'Open activity in Fitness'}).getAttribute('href'),'/fitness/#act=activity-1');
    assert.equal(await page.evaluate(()=>window.__hiveStream.requests.length),0);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('a reviewed ride saves a receipt in its conversation and restores it on reopen', async () => {
  const t = await open({ native: true, width: 390, height: 844, mobile: true, fixture: { threadHealth: { ready: true, receiptsReady: true } } });
  const { page, fixture } = t;
  const start = Date.parse('2027-01-10T10:00:00Z'), end = start + 10800000;
  let savedEntry, approved, receiptRetry;
  try {
    await page.clock.setFixedTime(new Date('2027-01-08T12:00:00Z'));
    fixture.overrides.set('GET ride-watch', ({ reply }) => reply({ watch: null }));
    fixture.overrides.set('POST ride-watch/preview', ({ body, reply }) => body.day === '2027-01-09'
      ? reply({ state: 'no-window', day: body.day, choices: [] })
      : reply({ state: 'ready', ...body, minutes: 180, timezone: 'Europe/London',
        route: { id: 'r', name: 'Long loop', version: 'route-v', line: [], pins: [] }, expectedRevision: 0, calendarVersion: null,
        warningCoverage: 'complete', choices: [{ start, end, rainChance: 15, gust: 10, daylight: true, reviewKey: 'review-key' }] }));
    fixture.overrides.set('POST ride-watch/confirm', ({ body, reply }) => {
      if (!approved) {
        approved = body;
        return reply({ code: 'ride_receipt_unsaved', error: 'Fitness and Calendar confirmed the departure. Retry the same confirmation to save it in this conversation.' }, 503);
      }
      receiptRetry = body;
      approved = body;
      const calendarId = 'c'.repeat(32);
      const watch = { routeName: 'Long loop', day: body.day, start, end, timezone: 'Europe/London', minutes: 180, status: 'watching', mode: 'suggest', revision: 1, calendarId };
      savedEntry = { kind: 'ride_receipt', id: body.operationId, createdAt: now, receipt: {
        operationId: body.operationId, rideId: 'ride-saved', revision: watch.revision, day: watch.day, start, end, timezone: watch.timezone,
        routeName: watch.routeName, fitnessUrl: '/fitness/#routes', calendarUrl: '/calendar/#item=' + calendarId,
      } };
      return reply({ watch, entry: savedEntry });
    });
    fixture.overrides.set('GET conversations/new-1/thread', ({ reply, url }) => url.searchParams.has('after')
      ? reply({ version: 1, cursor: 'saved', changes: [], hasMore: false })
      : reply({ version: 1, cursor: 'saved', conversation: fixture.conversations.find(conversation => conversation.id === 'new-1'), entries: savedEntry ? [savedEntry] : [], hasEarlier: false }));
    await page.locator('#prompt').fill('Can you find a drier window for my long ride this weekend?');
    await page.getByRole('button', { name: 'Plan ride', exact: true }).click();
    const dialog = page.locator('#ride-watch-dialog[open]');
    await dialog.getByRole('button', { name: 'Compare departures' }).click();
    await dialog.getByRole('button', { name: 'Review this departure' }).click();
    await dialog.getByRole('heading', { name: 'Review departure' }).waitFor();
    assert.equal(approved, undefined);
    assert.equal(fixture.requests.some(request => request.path === 'conversations' && request.method === 'POST'), false);
    await dialog.getByRole('button', { name: 'Save ride and Calendar' }).click();
    await dialog.getByRole('button', { name: 'Save confirmation in conversation' }).click();
    await dialog.getByRole('heading', { name: 'Watching your ride' }).waitFor();
    assert.equal(approved.conversationId, 'new-1');
    assert.equal(approved.reviewKey, 'review-key');
    await dialog.getByRole('button', { name: 'Close ride planner' }).click();
    const card = page.locator('.ride-thread-receipt');
    await card.getByRole('heading', { name: 'Ride saved' }).waitFor();
    assert.equal(await card.getByRole('link', { name: 'Open in Fitness' }).getAttribute('href'), '/fitness/#routes');
    assert.equal(await page.locator('#prompt').inputValue(), '');
    await t.screenshot('hive-ride-receipt');
    await page.evaluate(() => window.fixtureHiveNav.go('/hive/#conversations=beta'));
    await page.getByText('Only beta content belongs here.', { exact: true }).waitFor();
    assert.equal(await card.count(), 0);
    await page.evaluate(() => window.fixtureHiveNav.go('/hive/#conversations=new-1'));
    await card.getByRole('heading', { name: 'Ride saved' }).waitFor();
    assert.equal(await card.count(), 1);
    const confirmations = fixture.requests.filter(request => request.path === 'ride-watch/confirm');
    assert.equal(confirmations.length, 2);
    assert.equal(confirmations[0].body.operationId, receiptRetry.operationId);
    assert.deepEqual(confirmations[0].body, confirmations[1].body);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('the ride-watch deep link opens the current suggestion, keeps its departure, and clears it on account change', async () => {
  const t = await open({native:true, width:320, height:680, mobile:true});
  try {
    const {page,fixture} = t;
    const start = Date.now()+86400000, end=start+7200000;
    const watch={routeName:'Private lake loop',calendarId:'c'.repeat(32),day:'2026-11-30',start,end,minutes:120,timezone:'Europe/London',returnBy:'13:00',status:'suggestion',expiresAt:start,revision:5,mode:'suggest',maxEarlier:0,suggestion:{start:start-900000,reason:'Lower forecast rain chance.'}};
    fixture.overrides.set('GET ride-watch',({reply})=>reply({watch}));
    fixture.overrides.set('POST ride-watch/keep',({reply,body})=>{
      assert.equal(body.expectedRevision,5); return reply({watch:{...watch,status:'watching',suggestion:null,revision:6}});
    });
    await page.evaluate(()=>window.fixtureHiveNav.go('/hive/#ride-watch'));
    const dialog=page.locator('#ride-watch-dialog[open]');
    await dialog.getByText('Lower forecast rain chance.').waitFor();
    await dialog.getByRole('button',{name:'Keep this time'}).click();
    await dialog.getByText('Your departure is unchanged.').waitFor();
    assert.equal(await dialog.locator('.ifs-body').evaluate(el=>el.scrollWidth <= el.clientWidth+1),true);
    fixture.overrides.set('GET ride-watch',({reply})=>reply({code:'session_changed',error:'Session changed.'},409));
    await dialog.getByRole('button',{name:'Refresh plan'}).click();
    await page.waitForFunction(()=>!document.body.textContent.includes('Private lake loop'));
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('a two-day weekend checks Saturday and Sunday, honors an edited date and confirms the available Sunday', async () => {
  const t = await open({native:true,width:390,height:844,mobile:true});
  try {
    const {page,fixture} = t, calls = [], writes = [];
    await page.clock.setFixedTime(new Date('2027-01-08T12:00:00Z'));
    fixture.overrides.set('GET ride-watch',({reply})=>reply({watch:null}));
    fixture.overrides.set('POST ride-watch/preview',({body,reply})=>{
      calls.push(body);
      if (body.day === '2027-01-09') return reply({state:'no-window',day:body.day,choices:[]});
      const start = Date.parse(body.day+'T09:00:00Z');
      return reply({state:'ready',...body, timezone:'Europe/London',route:{id:'r',name:'Park route',version:'route-v',line:[],pins:[]},
        expectedRevision:0,calendarVersion:null,warningCoverage:'complete',choices:[{start,end:start+7200000,rainChance:20,gust:10,daylight:true,reviewKey:'sunday-key'}]});
    });
    fixture.overrides.set('POST ride-watch/confirm',({body,reply})=>{
      writes.push(body); return reply({watch:{routeName:'Park route',day:body.day,start:body.start,end:body.start+7200000,timezone:'Europe/London',minutes:120,status:'watching',mode:'suggest',revision:1}});
    });
    await page.locator('#prompt').fill('Fit a two-hour ride into my weekend and get me home by noon');
    await page.getByRole('button',{name:'Plan ride',exact:true}).click();
    const dialog=page.locator('#ride-watch-dialog[open]');
    await dialog.getByRole('button',{name:'Compare departures'}).click();
    await dialog.getByText(/Sunday departures\. Saturday/).waitFor();
    assert.deepEqual(calls.map(c=>c.day).sort(),['2027-01-09','2027-01-10']);
    assert.ok(calls.every(c=>c.minutes === 120 && c.returnBy === '12:00'));
    assert.equal(writes.length,0);
    await dialog.getByRole('button',{name:'Review this departure'}).click();
    await dialog.getByRole('button',{name:'Save ride and Calendar'}).click();
    await dialog.getByRole('heading',{name:'Watching your ride'}).waitFor();
    assert.equal(writes[0].day,'2027-01-10'); assert.equal(writes[0].reviewKey,'sunday-key');
    await dialog.getByRole('button',{name:'Close ride planner'}).click();
    await page.getByRole('button',{name:'Plan ride',exact:true}).click();
    await dialog.getByLabel('Ride date').fill('2027-01-12');
    await dialog.getByRole('button',{name:'Compare departures'}).click();
    await dialog.getByRole('button',{name:'Review this departure'}).waitFor();
    assert.deepEqual(calls.map(c=>c.day).sort(),['2027-01-09','2027-01-10','2027-01-12']);
    const parse=await page.evaluate(async()=>{
      const {rideRequestDefaults}=await import('/hive/roof/ride-watch.js');
      const sunday=new Date(2027,0,10), friday=new Date(2027,0,8);
      return [rideRequestDefaults('fit a ride into my weekend',sunday),rideRequestDefaults('fit a ride into my weekend on Saturday',friday),rideRequestDefaults('plan a ride for my weekend on 2027-01-17',friday)];
    });
    assert.deepEqual(parse,[{day:'2027-01-10'},{day:'2027-01-09'},{day:'2027-01-17'}]); assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('mobile follow-through cites selected sources and only creates a task or event after review', async () => {
  const t = await open({ native:true, width:320, height:680, mobile:true });
  try {
    const { page, fixture } = t, overrides = fixture.overrides;
    const source = { kind:'hive', id:'alpha', title:'Launch notes', url:'/hive/#conversations=alpha' };
    const evidence = { sourceId:'alpha', app:'hive', title:source.title, url:source.url, excerpt:'We need to check the launch list.' };
    const previews = [], confirmations = [];
    overrides.set('GET project-briefs', ({reply}) => reply({briefs:[]}));
    overrides.set('GET project-briefs/sources', ({reply}) => reply({sources:[source,{...source,id:'beta',title:'Unrelated thread'}]}));
    overrides.set('POST project-briefs/analyze', ({reply,body}) => {
      assert.deepEqual(body,{sources:[{kind:'hive',id:'alpha'}],confirm:true});
      return reply({commitments:[{text:'Check the launch list.',evidence,itemToken:'item-a'}],decisions:[],asks:[],limitations:'Review against the original sources.',partial:false});
    });
    overrides.set('POST project-briefs/preview', ({reply,body}) => {
      previews.push(body);
      return reply({preview:body,previewToken:'signed-'+body.destination});
    });
    let failed = false;
    overrides.set('POST project-briefs/confirm', ({reply,body}) => {
      confirmations.push(body);
      if (!failed) { failed = true; return reply({error:'Temporary connection failure.'},503); }
      const task = body.previewToken === 'signed-task';
      return reply({receipt:{id:'abc',title:'Launch checklist',destination:task?'task':'calendar',url:task?'/#you=action-abc':'/calendar/#item=abc'}});
    });
    await page.evaluate(() => window.fixtureHiveNav.go('/hive/#follow-through'));
    const sheet = page.locator('#follow-through-dialog[open]');
    const action = name => sheet.getByRole('button',{name,exact:true});
    await action('Review commitments').click();
    assert.ok(await action('Review selected sources').isDisabled());
    await sheet.getByLabel('Launch notes').check();
    await action('Review selected sources').click();
    await sheet.getByText('Owner missing',{exact:false}).waitFor();
    assert.equal(await sheet.getByRole('link',{name:'Launch notes'}).getAttribute('href'),source.url);
    assert.equal(await sheet.locator('.ifs-body').evaluate(el => el.scrollWidth <= el.clientWidth+1),true);
    await action('Prepare task').click();
    await sheet.getByLabel('Title',{exact:true}).fill('Launch checklist');
    await action('Review task').click();
    await action('Cancel').click();
    assert.equal(confirmations.length,0);
    await action('Prepare task').click();
    await sheet.getByLabel('Title',{exact:true}).fill('Launch checklist');
    await action('Review task').click();
    await action('Create task').click();
    await sheet.getByText('Temporary connection failure.').waitFor();
    await action('Create task').click();
    assert.equal(await sheet.getByRole('link',{name:'Open task'}).getAttribute('href'),'/#you=action-abc');
    assert.deepEqual(confirmations,[{previewToken:'signed-task',confirm:true},{previewToken:'signed-task',confirm:true}]);
    await action('Back').click();
    await action('Prepare event').click();
    await sheet.getByLabel('Start',{exact:true}).fill('2027-03-03T13:00');
    await sheet.getByLabel('End',{exact:true}).fill('2027-03-03T12:30');
    await action('Review event').click();
    await sheet.getByText('Choose an end later than the start.').waitFor();
    assert.equal(previews.length,2);
    await sheet.getByLabel('End',{exact:true}).fill('2027-03-03T13:30');
    await action('Review event').click();
    await action('Add to Calendar').click();
    assert.equal(await sheet.getByRole('link',{name:'Open in Calendar'}).getAttribute('href'),'/calendar/#item=abc');
    assert.equal(previews[2].end-previews[2].start,1800000);
    assert.equal(previews[2].itemToken,'item-a');
    assert.equal(confirmations[2].previewToken,'signed-calendar');
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
});

test('follow-through reviews a reply only on request and forgets the draft on close', async () => {
  const t = await open({native:true,width:390,height:780,mobile:true});
  try {
    const {page,fixture} = t, overrides = fixture.overrides, checks = [];
    const source = {kind:'mail',id:'thread-1',title:'Design review',url:'/mail/#thread=thread-1'};
    overrides.set('GET project-briefs', ({reply}) => reply({briefs:[]}));
    overrides.set('GET project-briefs/sources', ({reply,url}) => {
      assert.equal(url.searchParams.get('kind'),'mail');
      return reply({sources:[]});
    });
    overrides.set('POST project-briefs/sources/search', ({reply,url,body}) => {
      assert.equal(url.search,'');
      assert.deepEqual(body,{kind:'mail',q:'Private design review'});
      return reply({sources:[source]});
    });
    overrides.set('POST project-briefs/reply', ({reply,body}) => {
      checks.push(body);
      return reply({coverage:[{text:'Can we review the draft?',status:'uncertain',evidence:{title:source.title,url:source.url,excerpt:'Can we review the draft?'},draftExcerpt:'I can review it.'}],newPromises:[{text:'I will send a list.'}],limitations:'Check the original thread.',partial:true});
    });
    await page.evaluate(() => window.fixtureHiveNav.go('/hive/#follow-through'));
    const sheet=page.locator('#follow-through-dialog[open]');
    const action = name => sheet.getByRole('button',{name,exact:true});
    await action('Check a reply').click();
    await sheet.getByLabel('Find a source').fill('Private design review');
    await action('Search').click();
    await sheet.getByLabel('Design review').check();
    await action('Write or paste reply').click();
    const draft='I can review it. I will send a list.';
    await sheet.getByLabel('Draft reply').fill(draft);
    assert.equal(checks.length,0);
    await action('Check reply against sources').click();
    await sheet.getByText('Check the answer').waitFor();
    await sheet.getByText('Possible new promises').waitFor();
    assert.deepEqual(checks,[{sources:[{kind:'mail',id:'thread-1'}],draft,confirm:true}]);
    await action('Edit reply').click();
    assert.equal(await sheet.getByLabel('Draft reply').inputValue(),draft);
    await action('Close follow-through').click();
    await page.waitForFunction(() => !document.querySelector('#follow-through-body textarea'));
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
});

test('follow-through project briefs show the available baseline and use the latest revision for changes', async () => {
  const t = await open({native:true,width:390,height:744,mobile:true});
  try {
    const {page,fixture} = t, overrides = fixture.overrides;
    const s = {kind:'hive',id:'alpha',title:'Launch notes',url:'/hive/#conversations=alpha',summary:'Ready for review.'};
    const week = {since:now-7*86400000,baselineAt:null,changes:[{...s,type:'added'}]};
    const brief = {id:'brief-1',title:'Launch',revision:1,updatedAt:now,sourceCount:2,sources:[s,{kind:'notes',id:'old',title:'Unavailable source',url:'',unavailable:true}],snapshots:[],week};
    const calls=[];
    overrides.set('GET project-briefs', ({reply}) => reply({briefs:[]}));
    overrides.set('GET project-briefs/sources', ({reply}) => reply({sources:[s]}));
    overrides.set('POST project-briefs', ({reply,body}) => {calls.push(body);return reply({brief});});
    overrides.set('POST project-briefs/analyze', ({reply,body}) => {
      assert.deepEqual(body,{sources:[{kind:'hive',id:'alpha'}],confirm:true});
      return reply({commitments:[],decisions:[],asks:[],partial:false});
    });
    overrides.set('POST project-briefs/brief-1/refresh', ({reply,body}) => {
      calls.push(body);return reply({brief:{...brief,revision:2,week:{...week,baselineAt:week.since,changes:[]}}});
    });
    overrides.set('DELETE project-briefs/brief-1', ({reply,body}) => {calls.push(body);return reply({deleted:true});});
    await page.getByRole('button',{name:'Hive tools',exact:true}).click();
    await page.locator('#workspace-dialog [data-open="follow-through"]').click();
    const sheet=page.locator('#follow-through-dialog[open]');
    const action = name => sheet.getByRole('button',{name,exact:true});
    await action('New project brief').click();
    await sheet.getByLabel('Project name').fill('Launch');
    await sheet.getByLabel('Launch notes').check();
    await action('Save project brief').click();
    await sheet.getByText('A full week is not available yet.',{exact:false}).waitFor();
    assert.equal(await sheet.getByRole('link',{name:'Unavailable source'}).count(),0);
    await action('Review commitments').click();
    await sheet.getByRole('heading',{name:'Commitments and decisions'}).waitFor();
    await action('Back').click();
    await sheet.getByRole('heading',{name:'Launch',exact:true}).waitFor();
    await action('Refresh project brief').click();
    await sheet.getByText('No source changes recorded in this period.').waitFor();
    await action('Delete brief').click();
    await action('Keep brief').click();
    assert.equal(calls.length,2);
    await action('Delete brief').click();
    await action('Delete brief').click();
    await action('New project brief').waitFor();
    assert.deepEqual(calls,[{title:'Launch',sources:[{kind:'hive',id:'alpha'}],confirm:true},{expectedRevision:1},{expectedRevision:2}]);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
});

test('mobile Hive puts Suggestions in the header row and shows useful starters without opening it', async () => {
  const t = await open({ native: true, shellLayout: true, wallpaper: true, mobile: true, width: 390, height: 844 });
  try {
    const { page } = t;
    const welcome = page.locator('.welcome'), header = page.locator('#fixture-hive-actions');
    const suggestions = header.getByRole('button', { name: 'Suggestions' });
    const starters = welcome.locator('[data-starter]');
    await suggestions.waitFor();
    assert.equal(await header.getByRole('button', { name: 'New conversation' }).count(), 0, 'the home screen is already a new conversation');
    assert.equal(await suggestions.getAttribute('aria-expanded'), 'false');
    assert.equal(await welcome.locator('.suggestions-toggle').count(), 0);
    assert.equal(await welcome.locator('.welcome-bar').isVisible(), false);
    assert.equal(await welcome.locator('.mode-caption, .starter small, h2').count(), 0);
    const extras = welcome.locator('#hive-more');
    assert.equal(await extras.isVisible(), false);
    assert.equal(await welcome.locator('[data-starter]:visible').count(), 3);
    await t.screenshot('hive-native-home-390');
    await suggestions.click();
    assert.equal(await extras.isVisible(), true);
    assert.equal(await suggestions.getAttribute('aria-expanded'), 'true');
    await t.screenshot('hive-native-suggestions-390');
    await extras.getByRole('button', {name: 'Set a reminder'}).focus();
    await page.keyboard.press('Escape');
    assert.equal(await extras.isVisible(), false);
    assert.ok(await suggestions.evaluate(el => el === document.activeElement));

    await suggestions.focus();
    await page.keyboard.press('Enter');
    assert.equal(await suggestions.getAttribute('aria-expanded'), 'true');
    assert.equal(await welcome.locator('[data-starter]:visible').count(), 3);
    await starters.first().focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#prompt').inputValue(), await starters.first().getAttribute('data-starter'));
    assert.ok(await page.locator('#prompt').evaluate(prompt => prompt === document.activeElement));
    assert.equal(await suggestions.getAttribute('aria-expanded'), 'false');

    await page.setViewportSize({ width: 1100, height: 844 });
    assert.equal(await suggestions.isVisible(), true);
    const draft = await page.locator('#prompt').inputValue();
    await starters.nth(1).click();
    assert.equal(await page.locator('#prompt').inputValue(), draft);
    assert.equal(await welcome.locator('[data-starter]:visible').count(), 3);
    assert.equal(await welcome.getByRole('button', { name: 'Recent runs' }).count(), 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Race Centre opens an editable question with no consent or automatic submission and respects drafts', async () => {
  const t = await open({ native: true, mobile: true, width: 390, handoffs: true, conversation: 'alpha' });
  try {
    const {page}=t;
    const handoff=()=>page.evaluate(()=>window.__workspaceRun("handoff","race"));
    assert.equal((await handoff()).ok,true);
    const prompt=page.locator("#prompt");
    assert.match(await prompt.inputValue(),/synced time trial predictions/);
    assert.equal(await page.locator("#fitness-consent, #fitness-control").count(),0,"Hive needs no Fitness consent to read a question");
    assert.equal(t.fixture.requests.some(call=>call.method==="POST"),false);
    assert.equal(await page.evaluate(()=>window.__hiveStream.requests.length),0);
    await prompt.fill("My unfinished question");
    assert.equal((await handoff()).ok,false);
    assert.equal(await prompt.inputValue(),"My unfinished question");
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

// The browser suite uses synthetic input; Hive has no server model to fall back to.
async function localFixture(width, _unused = false, handoffs = false) {
  const t = await open({ native: true, wallpaper: true, shellLayout: true, width, height: 844,
    mobile: width < 600, handoffs });
  await installFakeWorker(t.page);
  return t;
}
async function installFakeWorker(page) {
  await page.evaluate(async () => {
    const { packs } = await import('/hive/roof/local-model.js');
    const { cacheName, touch } = await import('/hive/roof/local-storage.js');
    window.localCalls = [];
    window.Worker = class {
      constructor(url) { this.url = url; }
      terminate() { this.terminated = true; }
      async postMessage(message) {
        window.localCalls.push([this.url, message]);
        const reply = data => { if (!this.terminated) this.onmessage?.({data}); };
        if (this.url.includes('download')) {
          reply({type:'progress', percent:50});
          await touch(packs[message], await caches.open(cacheName(packs[message])));
          reply({type:'installed'});
        } else if (message.load) reply({ type:'ready', gpu:false });
        else if (message.task === 'photo') {
          const head = message.image instanceof ArrayBuffer ? [...new Uint8Array(message.image, 0, 3)] : [];
          window.photoSeen = { bytes:message.image?.byteLength || 0, jpeg:head.join(',') === '255,216,255', keys:Object.keys(message).sort().join(',') };
          reply({ type:'result', text:window.photoReply ?? 'Norwich Cycling Club\nWinter social\nFriday 9 January · 7:30pm' });
        }
        else if (message.text === 'Wait here') window.finishLocal = () => reply({type:'result', text:'Late output'});
        else if (message.text.includes('Stop after a sentence')) reply({type:'partial', text:'Bees make honey from nectar. They also'});
        else if (message.text.includes('Stop after a claim')) reply({type:'partial', text:'I have checked your calendar and sent the reply. Then'});
        else if (message.text.includes('Stream this')) {
          reply({type:'partial', text:'Bees make'});
          window.finishStream = ok => reply(ok ? {type:'result', text:'Bees make honey from nectar.'} : {type:'error', code:'changed'});
        }
        else reply({type:'result', text:'The forecast has changed and it is raining.'});
      }
    };
  });
}

async function reloadHive(page) {
  await page.reload();
  await page.locator('[data-hive-ready="true"]').waitFor();
}
async function enableWriting(page) {
  await page.evaluate(async () => {
    const {model} = await import('/hive/roof/local-model.js');
    const {cacheName,touch} = await import('/hive/roof/local-storage.js');
    await touch(model,await caches.open(cacheName(model)));
    dispatchEvent(new Event('hive-local-catalog'));
  });
  await page.waitForFunction(()=>document.getElementById('send').textContent==='Send');
}

test('Hive has no Auto, Local or Web switch and a sent message never reaches the server chat endpoint', async () => {
  const t = await localFixture(390), p = t.page;
  p.setDefaultTimeout(5500);
  try {
    assert.equal(await p.locator('[data-chat-mode], .chat-segments').count(), 0);
    assert.equal(await p.locator('#prompt').getAttribute('placeholder'), 'Message Hive…');
    await enableWriting(p);
    await p.locator('#prompt').fill('Tell me something about honeybees');
    assert.equal(await p.locator('#send').innerText(), 'Send');
    assert.match(await p.locator('#composer-hint').innerText(), /On this device/);
    await p.locator('#send').click();
    await p.locator('[data-device] .message-status[data-status=completed]').waitFor();
    assert.equal(await p.evaluate(() => window.localCalls.at(-1)[1].task), 'chat');
    assert.equal(await p.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.equal(t.fixture.requests.some(call => call.path === 'chat' || call.method === 'POST'), false);
    assert.doesNotMatch(JSON.stringify(t.fixture.requests), /honeybees/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('Hive Local streams unchecked words into the turn and replaces them with the reviewed answer', async () => {
  const t = await localFixture(390), p = t.page;
  p.setDefaultTimeout(5500);
  try {
    await enableWriting(p);
    for (const ok of [true, false]) {
      await p.locator('#prompt').fill('Stream this about honeybees');
      await p.locator('#send').click();
      const turn = p.locator('[data-device]').last();
      await turn.locator('.local-draft').waitFor();
      assert.equal(await turn.locator('.local-draft').innerText(), 'Bees make');
      assert.equal(await turn.locator('.message-status').innerText(), 'Writing… not checked yet');
      assert.equal(await turn.getAttribute('aria-busy'), 'true');
      await p.evaluate(ok => window.finishStream(ok), ok);
      await turn.locator('.message-status[data-status=' + (ok ? 'completed' : 'failed') + ']').waitFor();
      assert.equal(await turn.locator('.local-draft').count(), 0, 'Unchecked text never outlives the run');
      if (ok) assert.match(await turn.innerText(), /Bees make honey from nectar\./);
      else assert.doesNotMatch(await turn.innerText(), /Bees make/);
    }
    const load = await p.evaluate(() => window.localCalls.find(([url, m]) => url.includes('engine') && m.load)[1]);
    assert.equal(typeof load.gpu, 'boolean', 'The page decides the backend before loading');
    assert.equal(await p.evaluate(() => localStorage.getItem('hive-local-gpu-guard')), null, 'A settled run leaves no crash guard');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('Hive Local recovery keeps the latest draft private, bound to the account and clearable', async () => {
  const t=await localFixture(390,true), p=t.page;
  p.setDefaultTimeout(6000);
  try {
    const text='Private 🐝 draft\n  with spaces ';
    await p.locator('#prompt').fill('older edit');
    await p.locator('#prompt').fill(text);
    assert.equal(await p.evaluate(async()=> (await window.fixtureHiveFlush()).lost),1);
    const saved=await p.evaluate(()=>[sessionStorage.getItem('ifl:hive:resume:v1'),JSON.stringify(localStorage)]);
    assert.ok(saved[0]);
    assert.doesNotMatch(JSON.stringify(saved),/Private|older edit|draft|with spaces/);
    // A chat mode saved by an earlier release is ignored: Hive runs on this device only.
    await p.evaluate(()=>localStorage.setItem('inflite-hive-chat-mode','web'));
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),text);
    assert.equal(await p.locator('[data-chat-mode]').count(),0);
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    await p.locator('#prompt').fill('');
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('ifl:hive:resume:v1')),null);
    await p.locator('#prompt').fill(text);
    await p.evaluate(()=>window.fixtureHiveFlush());
    t.fixture.owner='owner-b';
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('ifl:hive:resume:v1')),null);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

test('Hive Local recovery honours the original thread and expires after 30 minutes',async()=>{
  const t=await open({native:true,conversation:'alpha',width:390,height:844,mobile:true}),p=t.page;
  p.setDefaultTimeout(7000);
  try {
    await enableWriting(p);
    const draft='Make this friendlier: Please confirm the new time.';
    await p.locator('#prompt').fill(draft);
    assert.equal(await p.locator('#send').textContent(),'Send');
    // Do not call flush before the reload. The browser can discard a page
    // without giving the framework a chance to finish its own cleanup.
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),draft);
    await p.goto(ORIGIN+'/hive?conversation=beta');
    await p.locator('[data-hive-ready="true"]').waitFor();
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.doesNotMatch(await p.locator('#messages').innerText(),/confirm the new time/);
    await p.locator('#prompt').fill('Expires soon');
    await p.evaluate(()=>window.fixtureHiveFlush());
    await p.addInitScript(()=>{
      const now=Date.now.bind(Date);
      Date.now=()=>now()+31*60*1000;
    });
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('ifl:hive:resume:v1')),null);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

test('Hive Local recovery cannot bring back a stopped request or a disabled local draft',async()=>{
  const t=await localFixture(390,true),p=t.page;
  p.setDefaultTimeout(6000);
  try {
    await enableWriting(p);
    await p.locator('#prompt').fill('Wait here');
    await p.locator('#send').click();
    await p.waitForFunction(()=>!!window.finishLocal);
    await p.locator('#stop-response').click();
    await p.locator('[data-device] [data-status=cancelled]').waitFor();
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.equal(await p.locator('[data-device]').count(),0);
    await p.locator('#prompt').fill('Private local text');
    await p.evaluate(async()=>{
      const {savePreferences,preferences}=await import('/hive/roof/local-storage.js');
      savePreferences({...preferences(),enabled:false});
    });
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('ifl:hive:resume:v1')),null);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

for (const next of ['', 'A newer idea']) test('Hive Local recovery protects a running request from updates and restores it on reload'+(next?' alongside another draft':''),async()=>{
  const t=await localFixture(390,true),p=t.page;
  p.setDefaultTimeout(6000);
  try {
    await enableWriting(p);
    await p.locator('#prompt').fill('Wait here');
    await p.locator('#send').click();
    await p.waitForFunction(()=>!!window.finishLocal);
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.equal(await p.evaluate(()=>window.fixtureHiveBusy()),true);
    assert.equal(await p.evaluate(async()=> (await window.fixtureHiveFlush()).lost),1);
    if (next) {
      await p.locator('#prompt').fill(next);
      await p.evaluate(()=>window.fixtureHiveFlush());
    }
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),next || 'Wait here');
    assert.equal(await p.locator('[data-device] [data-status=running]').count(),0);
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    assert.doesNotMatch(JSON.stringify(t.fixture.requests),/Wait here|A newer idea/);
    if (next) {
      assert.equal(await p.locator('[data-device] .user').innerText(),'Wait here');
      await installFakeWorker(p);
      // Even if the browser reclaimed the pack with the discarded page,
      // opening setup must not lose either text or submit a paid request.
      await p.evaluate(async()=>{
        await caches.delete('inflite-hive-weights');
        dispatchEvent(new Event('hive-local-catalog'));
      });
      await p.waitForFunction(()=>document.querySelector('#send').textContent==='Set up');
      await p.getByRole('button',{name:'Retry locally'}).click();
      await p.locator('#local-library').waitFor();
      await closeTool(p.locator('#local-dialog[open]'));
      assert.equal(await p.locator('#prompt').inputValue(),next);
      assert.equal(await p.evaluate(()=>window.localCalls.length),0);
      await enableWriting(p);
      await p.getByRole('button',{name:'Retry locally'}).click();
      await p.waitForFunction(()=>!!window.finishLocal);
      await p.evaluate(()=>window.finishLocal());
      await p.locator('[data-device] [data-status=completed]').waitFor();
      assert.equal(await p.locator('#prompt').inputValue(),next);
      assert.equal(await p.evaluate(()=>window.localCalls.filter(([,v])=>v.text==='Wait here').length),1);
      await p.evaluate(()=>window.fixtureHiveFlush());
      await reloadHive(p);
      assert.match(await p.locator('[data-device]').innerText(),/Late output/);
      assert.equal(await p.locator('#prompt').inputValue(),next);
    }
    // The home screen is already a new conversation: its header offers
    // Suggestions there, so the restored draft is cleared by hand.
    if (next) await p.getByRole('button',{name:'New conversation',exact:true}).first().click();
    else {
      assert.equal(await p.getByRole('button',{name:'New conversation',exact:true}).count(),0);
      await p.locator('#prompt').fill('');
      await p.evaluate(()=>window.fixtureHiveFlush());
    }
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.equal(await p.locator('[data-device]').count(),0);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

test('Hive Local recovery restores the editor without auto-running a tool and forgets it on close',async()=>{
  const t=await localFixture(390,true),p=t.page;
  p.setDefaultTimeout(6000);
  try {
    await openNativeTool(t,'local');
    await p.locator('#local-mode').selectOption('calculate');
    await p.locator('#local-text').fill('501 + 99');
    await p.evaluate(()=>window.fixtureHiveFlush());
    await reloadHive(p);
    await p.locator('#local-text').waitFor();
    assert.equal(await p.locator('#local-text').inputValue(),'501 + 99');
    assert.equal(await p.locator('#local-mode').inputValue(),'calculate');
    assert.equal(await p.locator('#local-output').inputValue(),'');
    await closeTool(p.locator('#local-dialog[open]'));
    await reloadHive(p);
    assert.equal(await p.locator('#local-dialog[open]').count(),0);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

test('Hive Local recovery lets a request finish with unavailable browser storage and releases idle writers',async()=>{
  const t=await localFixture(390,true),p=t.page;
  p.setDefaultTimeout(6000);
  try {
    await enableWriting(p);
    await p.evaluate(()=>{
      Object.defineProperty(window,'indexedDB',{value:undefined});
      window.workers=[];
      window.Worker=class extends window.Worker {constructor(url){super(url);window.workers.push(this);}};
    });
    await p.locator('#prompt').fill('Short question');
    await p.locator('#send').click();
    await p.waitForFunction(()=>!!document.querySelector('[data-device] [data-status=completed]')&&!window.fixtureHiveBusy());
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    assert.deepEqual(await p.evaluate(async()=>{
      const {createLocalChat}=await import('/hive/roof/local-tool.js');
      const another=createLocalChat();
      await another.run({task:'chat',text:'Another question'},new AbortController().signal);
      const active=window.workers.map(w=>!w.terminated);
      window.dispatchEvent(new Event('pagehide'));
      return [active,window.workers.map(w=>!w.terminated)];
    }),[[false,true],[false,false]]);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

// A WebKit screenshot inserts a temporary inline style. Run the identical
// flow in a fresh context for artifacts so the CSP check stays strict.
async function localDownloadFlow(width, capture) {
  const t = await localFixture(width), p=t.page;
  try {
    const sheet = await openNativeTool(t, 'local');
    const input = p.locator('#local-text'), run = p.locator('#local-run');
    await input.waitFor({timeout:5000});
    if (capture) await t.screenshot('home-'+width);
    await input.fill('What is 20 × 4?');
    await run.click();
    assert.equal(await p.locator('#local-output').inputValue(), '20 × 4 = 80');
    await input.fill('Proofread: the forcast has changed and its raining');
    await run.click();
    const install = p.locator('#local-install');
    await install.waitFor({timeout:5000});
    assert.ok(await install.isEnabled());
    assert.equal(await p.locator('#local-setup input').count(),0);
    assert.doesNotMatch(await p.locator('#local-setup').innerText(),/Wi-Fi|I agree|commercial use/i);
    assert.deepEqual(await p.evaluate(() => window.localCalls), []);
    if (capture) await t.screenshot('prompt-'+width);
    await install.click();
    await p.locator('#local-output').waitFor();
    assert.equal(await p.locator('#local-output').inputValue(), 'The forecast has changed and it is raining.');
    assert.equal(await p.locator('#prompt').inputValue(), '');
    assert.equal((await p.evaluate(() => window.__hiveStream.requests)).length,0);
    const calls = await p.evaluate(() => window.localCalls);
    assert.deepEqual(calls.filter(([url])=>url.includes('download')).map(x=>x[1]), ['writing']);
    assert.equal(calls.at(-1)[1].task,'polish');
    assert.ok(await p.locator('#local-tool').evaluate(el => el.scrollWidth<=el.clientWidth+1));
    if (capture) await t.screenshot('editor-'+width);
    const suggestion = await p.locator('#local-output').inputValue();
    await p.locator('#local-reuse').click();
    assert.equal(await p.locator('#local-text').inputValue(),suggestion);
    assert.equal(await p.locator('#local-mode').inputValue(),'rewrite');
    await p.locator('#local-mode').selectOption('title');
    assert.equal(await p.locator('#local-output').inputValue(), '');
    await input.fill('Wait here');
    await run.click();
    await p.waitForFunction(() => !!window.finishLocal);
    await p.locator('#local-stop').click();
    await p.evaluate(() => window.finishLocal());
    assert.equal(await p.locator('#local-output').inputValue(), '');
    assert.equal(await input.inputValue(),'Wait here');
    await closeTool(sheet);
    const reopened = await openNativeTool(t,'local');
    await input.waitFor();
    assert.equal(await input.inputValue(),'');
    await p.locator('#local-manage').click();
    await p.locator('[data-pack=writing][data-operation=remove]').waitFor({timeout:4000});
    if (capture) await t.screenshot('downloads-'+width);
    assert.ok(await p.locator('#local-packs').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.locator('[data-pack=writing][data-operation=remove]').click();
    await p.getByRole('dialog', { name:'Confirm action' }).getByRole('button', { name:'Continue', exact:true }).click();
    await p.locator('[data-pack=writing][data-operation=get]').waitFor();
    assert.equal(await p.locator('#local-total').textContent(), '0 KB');
    await closeTool(reopened);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  return t.security;
}

for (const width of [320,390,1280]) {
  const separateScreenshots = process.env.WEB_UI_BROWSER === 'webkit' && !!process.env.HIVE_UI_SCREENSHOTS;
  test('Hive Local routes requests, asks before installing and keeps text outside chat at '+width, async () => {
    assert.deepEqual(await localDownloadFlow(width, !separateScreenshots), []);
  });
  if (separateScreenshots) test('Hive WebKit download screenshots at '+width, async () => {
    await localDownloadFlow(width, true);
  });
}

test('Hive Local resumes a verified prefix and rejects invalid downloads and altered stored data', async () => {
  const t = await open({native:true}), page=t.page;
  try {
    const { buildSync } = require('esbuild');
    const { createHash } = require('node:crypto');
    const size = 2 * 1024 * 1024 + 3;
    const digest = createHash('sha256').update(Buffer.alloc(size, 7)).digest('hex');
    const hash = buildSync({ stdin:{contents:"export { sha256 } from '@noble/hashes/sha2.js';", resolveDir:__dirname},
      bundle:true, format:'esm', platform:'browser', write:false }).outputFiles[0].text;
    await page.route('**/assets/hive-local/*/hash.js', route => route.fulfill({contentType:'text/javascript', body:hash}));
    // Exercise the real range interface used by the Writing worker with
    // tiny synthetic data, including an alteration after initial verification.
    const ranges = await page.evaluate(async size => {
      const {readWeights}=await import('/hive/roof/local-weights.js');
      const {cacheName,part,touch}=await import('/hive/roof/local-storage.js');
      const data = new Uint8Array(size);
      data.set([1,2,3,4,5], size-5);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',data));
      const pack = {id:'writing',kind:'writing',bytes:size,sha256:Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')};
      const cache = await caches.open(cacheName(pack));
      try {
        await cache.put(part(pack,0),new Response(data.subarray(0,size-3)));
        await cache.put(part(pack,size-3),new Response(data.subarray(size-3)));
        await touch(pack,cache);
        const weights = await readWeights(pack);
        const read = async (start,end) => Array.from(new Uint8Array(await weights.slice(start,end).arrayBuffer()));
        const result = [weights.size,await read(size-5,size-1),await read(size-1,size+5)];
        const full = await new Response(weights.stream()).arrayBuffer();
        result.push(Array.from(new Uint8Array(full).slice(-5)));
        await cache.put(part(pack,0),new Response(new Uint8Array(size-3)));
        try { await read(0,5); } catch (error) { result.push(error.message); }
        await cache.delete(part(pack,0));
        try { await read(0,5); } catch (error) { result.push(error.message); }
        return result;
      } finally { await caches.delete(cacheName(pack)); }
    },size);
    assert.deepEqual(ranges,[size,[1,2,3,4],[5],[1,2,3,4,5],'integrity','missing']);
    const out = await page.evaluate(async ({size,digest}) => {
      const { installWeights, readWeights } = await import('/hive/roof/local-weights.js');
      const {cacheName, cacheKey, stateOf, part} = await import('/hive/roof/local-storage.js');
      const pack={id:'test',bytes:size,sha256:digest,url:'/weight-fixture'};
      const cache=await caches.open(cacheName(pack)), original=window.fetch, checks=[];
      let response;
      const reason = async fn => { try { await fn(); return 'unexpected success'; } catch (e) { return e.message; } };
      window.fetch = (url, options) => {
        if (url !== pack.url || options.credentials !== 'omit' || options.referrerPolicy !== 'no-referrer') throw Error('wrong source');
        if (options.headers.Range) checks.push(options.headers.Range);
        return Promise.resolve(response);
      };
      const install = () => installWeights(pack, () => {});
      try {
        for (const delta of [1,0]) {
          response = new Response(new Uint8Array(size+delta).fill(0));
          checks.push(await reason(install), !!await cache.match(cacheKey(pack)));
          for(const key of await cache.keys())await cache.delete(key);
        }
        response = new Response(new Uint8Array(size-1).fill(7));
        checks.push(await reason(install), (await stateOf(pack)).bytes);
        response = new Response(new Uint8Array([7,7,7]), {status:206});
        await install();
        checks.push((await readWeights(pack)).size, (await cache.keys()).length);
        const last = part(pack,size-3);
        await cache.put(last, new Response(new Uint8Array([7,6,7])));
        checks.push(await reason(()=>readWeights(pack)));
        await cache.delete(last);
        checks.push(await reason(()=>readWeights(pack)), !!await cache.match(cacheKey(pack)));
        // Simulate a storage eviction while a resumed download is writing.
        const put = Cache.prototype.put;
        try {
          Cache.prototype.put = async function (url, body) {
            await put.call(this, url, body);
            if (url === last) await this.delete(part(pack, 0));
          };
          response = new Response(new Uint8Array([7,7,7]), {status:206});
          checks.push(await reason(install), !!await cache.match(cacheKey(pack)), await caches.has(cacheName(pack)));
        } finally { Cache.prototype.put = put; }
      } finally { window.fetch=original; await caches.delete(cacheName(pack)); }
      return checks;
    }, {size,digest});
    assert.deepEqual(out,['integrity',false,'integrity',false,'download',size-3,'bytes=2097152-',size,3,'integrity','missing',false,'bytes=2097152-','storage',false,false]);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

test('Hive Local can start from the composer with no provider and never queues an API turn',async()=>{
  const t = await localFixture(390), p = t.page;
  try {
    const draft = p.locator('#prompt'), submit=p.locator('#send');
    await draft.fill('Calculate: 72 / 4');
    assert.equal(await submit.innerText(),'Send');
    assert.equal(await p.locator('#background-answer').count(),0);
    await submit.click();
    const sheet = p.locator('#local-dialog[open]');
    const turn = p.locator('[data-device]').first();
    await turn.locator('[data-status=completed]').waitFor({timeout:4000});
    assert.match(await turn.locator('.assistant .message-content').innerText(),/72 \/ 4 = 18/);
    assert.equal(await sheet.count(),0);
    assert.equal(await draft.inputValue(),'');
    await draft.fill('/local Check tone: Thank you');
    await submit.click();
    await p.locator('#local-setup').waitFor({timeout:4000});
    assert.equal(await p.locator('#local-name').textContent(),'Tone');
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[]);
    await closeTool(sheet);
    assert.equal((await p.evaluate(()=>window.__hiveStream.requests)).length,0);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
  assert.deepEqual(t.security,[]);
});

test('Hive Local downloads over 4G without extra prompts and cleans up unused tools independently',async()=>{
  const t=await localFixture(390), p=t.page;
  try {
    await p.evaluate(async()=>{
      const {packs}=await import('/hive/roof/local-model.js');
      const {cacheName,cacheKey,touch}=await import('/hive/roof/local-storage.js');
      await (await caches.open(cacheName(packs.tone))).put(cacheKey(packs.tone),
        new Response('fixture',{headers:{'X-Last-Used':String(Date.now()-31*86400000)}}));
      await touch(packs.spelling,await caches.open(cacheName(packs.spelling)));
      const connection=Object.assign(new EventTarget(),{type:'cellular'});
      Object.defineProperty(navigator,'connection',{value:connection,configurable:true});
    });
    const sheet=await openNativeTool(t,'local');
    await p.locator('#local-manage').click();
    await p.locator('[data-pack=tone][data-operation=remove]').waitFor({state:'visible',timeout:4000});
    await p.locator('#local-cleanup').check();
    await p.locator('[data-pack=meaning]').click();
    assert.ok(await p.locator('#local-install').isEnabled());
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[]);
    await p.locator('#local-install').click();
    await p.locator('[data-pack=meaning][data-operation=remove]').waitFor({timeout:4000});
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[['/hive/local/download.js','meaning']]);
    await closeTool(sheet);
    const reopened=await openNativeTool(t,'local');
    await p.locator('#local-manage').click();
    await p.locator('[data-pack=tone][data-operation=get]').waitFor({state:'visible',timeout:4000});
    await p.locator('[data-pack=spelling][data-operation=remove]').waitFor({state:'visible',timeout:4000});
    await p.locator('#local-enabled').uncheck();
    await p.locator('#local-home').click();
    assert.ok(await p.locator('#local-enable').isVisible());
    await p.locator('#local-enable').click();
    await p.locator('#local-text').waitFor({timeout:4000});
    await closeTool(reopened);
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[['/hive/local/download.js','meaning']]);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
  assert.deepEqual(t.security,[]);
});

test('Hive Local opens directly in Downloads from Settings and needs only a tap with an unknown network',async()=>{
  const t=await localFixture(390), p=t.page;
  try {
    await p.evaluate(()=>{
      Object.defineProperty(navigator,'connection',{value:undefined,configurable:true});
      return window.fixtureHiveSettings('local');
    });
    const sheet = p.locator('#local-dialog[open]');
    await p.locator('#local-library').waitFor({timeout:4000});
    assert.equal(await p.locator('#local-editor').isVisible(),false);
    assert.equal(await p.locator('#local-library a[href$="lfm-license.txt"]').count(),1);
    await p.locator('[data-pack=writing][data-operation=get]').click();
    assert.equal(await p.locator('#local-setup input').count(),0);
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[]);
    await p.locator('#local-install').click();
    await p.locator('[data-pack=writing][data-operation=remove]').waitFor({timeout:4000});
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[['/hive/local/download.js','writing']]);
    await closeTool(sheet);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
  assert.deepEqual(t.security,[]);
});

test('Hive Local Downloads explains Safari storage on an iPhone and lets the GPU pause be cleared', async () => {
  const t = await localFixture(390), p = t.page;
  try {
    await p.evaluate(() => {
      Object.defineProperty(navigator, 'userAgent', { configurable:true, get:() => 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1' });
      Object.defineProperty(navigator, 'gpu', { configurable:true, value:{ requestAdapter: async () => null } });
      // (WebKit's fixture page has no navigator.storage; Safari on an iPhone does)
      if (navigator.storage) Object.defineProperty(navigator.storage, 'persisted', { configurable:true, value: async () => false });
      else Object.defineProperty(navigator, 'storage', { configurable:true, value:{ persisted: async () => false } });
      localStorage.setItem('hive-local-gpu-off', String(Date.now()));
    });
    await p.evaluate(() => window.fixtureHiveSettings('local'));
    await p.locator('#local-library').waitFor({ timeout:4000 });
    await p.locator('#local-keep').filter({ hasText:/Add to Home Screen/ }).waitFor({ timeout:4000 });
    assert.match(await p.locator('#local-keep').innerText(), /Safari may remove these files if your iPhone runs low on space/);
    const gpu = p.locator('#local-gpu'), info = p.locator('#local-gpu-info');
    assert.equal(await gpu.isChecked(), true);
    assert.match(await info.innerText(), /Paused after a problem/);
    await gpu.uncheck();
    assert.match(await info.innerText(), /runs on the processor/);
    await gpu.check();
    assert.equal(await p.evaluate(() => localStorage.getItem('hive-local-gpu-off')), null);
    assert.match(await info.innerText(), /Faster on recent iPhones/);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('inflite-hive-local-preferences')).gpu), true);
    await closeTool(p.locator('#local-dialog[open]'));
    await p.evaluate(() => Object.defineProperty(navigator, 'gpu', { configurable:true, value:undefined }));
    await p.evaluate(() => window.fixtureHiveSettings('local'));
    await p.locator('#local-library').waitFor({ timeout:4000 });
    await p.waitForFunction(() => document.getElementById('local-gpu').disabled);
    assert.match(await info.innerText(), /can’t use the graphics processor/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Hive 9.1 lets you choose the Writing model size, shows measured speed and explains a step-down', async () => {
  const t = await localFixture(390), p = t.page;
  try {
    await p.evaluate(() => {
      Object.defineProperty(navigator, 'gpu', { configurable:true, value:{ requestAdapter: async () => null } });
      const now = Date.now();
      // Standard took the page down twice this week, and three answers were measured on the processor.
      localStorage.setItem('hive-local-crashes', JSON.stringify([{ pack:'standard', at:now - 1000 }, { pack:'standard', at:now - 2000 }]));
      localStorage.setItem('hive-local-speed', JSON.stringify({ 'compact:gpu':[[now,12],[now,14],[now,16]] }));
    });
    await p.evaluate(() => window.fixtureHiveSettings('local'));
    await p.locator('#local-library').waitFor({ timeout:4000 });
    const tier = p.locator('#local-tier'), info = p.locator('#local-tier-info');
    assert.deepEqual(await tier.locator('option').allInnerTexts(), ['Automatic', 'Compact · 229 MB', 'Standard · 731 MB', 'Plus · 1.1 GB']);
    assert.equal(await tier.inputValue(), 'auto');
    assert.match(await info.innerText(), /Compact is smaller: the larger model stopped this page twice in two weeks\./);
    assert.match(await p.locator('#local-background-info').innerText(), /^229 MB · /, 'the background download fetches the smaller model');
    assert.match(await p.locator('#local-gpu-info').innerText(), /About 11 words a second here\./, 'the speed of the model in use');
    for (const name of ['Writing · Compact', 'Writing', 'Writing · Plus'])
      await p.locator('#local-packs .local-item strong', { hasText:new RegExp('^' + name + '$') }).waitFor({ timeout:4000 });
    await tier.selectOption('plus');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('inflite-hive-local-preferences')).tier), 'plus');
    await p.locator('#local-gpu').uncheck();
    await p.waitForFunction(() => /Plus needs the graphics processor\./.test(document.getElementById('local-tier-info').textContent));
    await tier.selectOption('auto');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('inflite-hive-local-preferences')).tier), 'auto');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Hive 9.3 reads a photo on the device into text to correct, then a reviewed note or event, and shares answers', async () => {
  const t = await localFixture(390), p = t.page;
  p.setDefaultTimeout(6000);
  try {
    // A real image for the picker: the page draws it again as a small JPEG before the engine sees it.
    const shot = await t.page.context().newPage();
    await shot.setContent('<div style="width:900px;height:1400px;background:#1d3557;color:#fff;font:60px Arial;padding:40px">Winter social</div>');
    const png = await shot.screenshot({ type:'png' });
    await shot.close();
    await p.evaluate(() => { window.shared = []; Object.defineProperty(navigator, 'share', { configurable:true, value:async data => { window.shared.push(data); } }); });
    await enableWriting(p);
    const photo = p.locator('#local-photo');
    await photo.waitFor();
    // Without Photos, the button opens Downloads, where Photos is one row of 332 MB and its projector isn't listed.
    await photo.click();
    await p.locator('#local-packs .local-item strong', { hasText:/^Photos$/ }).waitFor();
    const row = p.locator('#local-packs .local-item', { has:p.locator('strong', { hasText:/^Photos$/ }) });
    assert.match(await row.innerText(), /332 MB/);
    assert.equal(await p.locator('#local-packs .local-item strong', { hasText:/projector/i }).count(), 0);
    await closeTool(p.locator('#local-dialog[open]'));
    await p.evaluate(async () => {
      const { packs } = await import('/hive/roof/local-model.js');
      const { cacheName, touch } = await import('/hive/roof/local-storage.js');
      for (const pack of [packs.photos, packs['photos-projector']]) await touch(pack, await caches.open(cacheName(pack)));
    });
    const chooser = p.waitForEvent('filechooser');
    await photo.click();
    await (await chooser).setFiles({ name:'poster.png', mimeType:'image/png', buffer:png });
    const turn = p.locator('[data-device]').filter({ hasText:'Read a photo' }).last();
    await turn.getByText(/^Read on this device\. Check it against your photo/).waitFor();
    const seen = await p.evaluate(() => window.photoSeen);
    assert.equal(seen.jpeg, true, 'the engine gets a JPEG the page made');
    assert.equal(seen.keys, 'image,task', 'and nothing else');
    assert.ok(seen.bytes > 1000 && seen.bytes < 3 * 1024 * 1024);
    await p.waitForFunction(() => { const img = [...document.querySelectorAll('.local-photo img')].at(-1); return img?.complete && img.naturalWidth > 0; });
    assert.match(await turn.locator('.local-photo img').getAttribute('src'), /^data:image\/jpeg;base64,/, 'allowed by the page\'s image policy');
    const field = turn.getByLabel('Text read from your photo · not checked');
    assert.equal(await field.inputValue(), 'Norwich Cycling Club\nWinter social\nFriday 9 January · 7:30pm');
    // The event comes from the text as it stands: its first line, and the date and time written in it.
    await turn.locator('.local-photo-event').filter({ hasText:/^Event: Norwich Cycling Club · / }).waitFor();
    await field.fill('Winter social\nFriday 9 January · 7:30pm');
    await turn.locator('.local-photo-event').filter({ hasText:/^Event: Winter social · .*(9 Jan|Jan 9)/ }).waitFor();
    await field.fill('Winter social');
    assert.equal(await turn.getByRole('button', { name:'Add event', exact:true }).isHidden(), true, 'no day, no event');
    await field.fill('Winter social\nFriday 9 January · 7:30pm');
    await turn.getByRole('button', { name:'Add event', exact:true }).click();
    const event = p.locator('[data-device]').filter({ hasText:'Add event from a photo' }).last();
    await event.getByText('Winter social').first().waitFor();
    await event.getByText('Save this to Calendar?').waitFor();
    assert.match(await event.innerText(), /(Jan 9, 2027|9 Jan 2027).*(7:30 PM|19:30)/, 'on the date written in the photo, not the next Friday');
    // A photo with no text says so and offers nothing to save.
    await p.evaluate(() => { window.photoReply = ''; }); // the engine turns "No text." into nothing (photoText)
    const again = p.waitForEvent('filechooser');
    await photo.click();
    await (await again).setFiles({ name:'blank.png', mimeType:'image/png', buffer:png });
    const blank = p.locator('[data-device]').filter({ hasText:'Read a photo' }).last();
    await blank.getByText('I couldn’t find any text in this photo.').waitFor();
    assert.equal(await blank.locator('textarea').count(), 0);
    // Share out: an answer goes to the system share sheet.
    await p.locator('#prompt').fill('Tell me something about honeybees');
    await p.locator('#send').click();
    const answer = p.locator('[data-device]').filter({ hasText:'Tell me something about honeybees' }).last();
    await answer.getByRole('button', { name:'Share answer' }).click();
    assert.deepEqual(await p.evaluate(() => window.shared.map(d => Object.keys(d).join())), ['text']);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Hive Local background writing survives sheet close and stops on pause, offline and access loss',async()=>{
  const t=await localFixture(390), p=t.page;
  try {
    await p.evaluate(()=>{
      window.downloads=[];
      window.Worker=class {
        constructor(path){this.path=path;}
        postMessage(id){ this.id=id; window.downloads.push(this); this.onmessage({data:{type:'progress',percent:32}}); }
        terminate(){this.stopped=true;}
      };
    });
    const manage=async()=>{await p.evaluate(()=>window.fixtureHiveSettings('local'));await p.locator('#local-library').waitFor({timeout:4000});};
    const box=p.locator('#local-background'), sheet=p.locator('#local-dialog[open]');
    await manage();
    assert.equal(await box.isChecked(),false);
    assert.equal(await p.evaluate(()=>window.downloads.length),0);
    await box.check();
    await p.locator('[data-pack=writing][data-operation=pause]').waitFor({timeout:4000});
    // Pause appears as soon as the transfer is queued. Wait for the
    // worker's progress message to reach the management sheet as well.
    await p.locator('#local-background-info').filter({hasText:/32%/}).waitFor({timeout:4000});
    await closeTool(sheet);
    assert.deepEqual(await p.evaluate(()=>window.downloads.map(w=>[w.path,w.id,!!w.stopped])),[['/hive/local/download.js','writing',false]]);
    await manage();
    assert.equal(await box.isChecked(),true);
    assert.equal(await p.evaluate(()=>window.downloads.length),1);
    await box.uncheck();
    await p.waitForFunction(()=>window.downloads[0].stopped);
    await box.check();
    await p.waitForFunction(()=>window.downloads.length===2);
    await p.evaluate(()=>window.dispatchEvent(new Event('offline')));
    await p.waitForFunction(()=>window.downloads[1].stopped);
    await p.evaluate(()=>window.dispatchEvent(new Event('online')));
    await p.waitForFunction(()=>window.downloads.length===3);
    await closeTool(sheet);
    await p.evaluate(()=>window.dispatchEvent(new Event('hive-local-revoked')));
    await p.waitForFunction(()=>window.downloads[2].stopped);
    await p.evaluate(()=>window.dispatchEvent(new Event('online')));
    assert.equal(await p.evaluate(()=>window.downloads.length),3);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
  assert.deepEqual(t.security,[]);
});

test('Hive Local prefers installed Writing for short tasks, respects automatic use and removal, and never sends a local failure',async()=>{
  const t=await localFixture(390), p=t.page;
  try {
    const manage=async()=>{await p.evaluate(()=>window.fixtureHiveSettings('local'));await p.locator('#local-library').waitFor({timeout:4000});};
    const sheet=p.locator('#local-dialog[open]'), prompt=p.locator('#prompt'), send=p.locator('#send');
    const message='Please make this friendlier: Thanks for meeting me.';
    await prompt.fill(message);
    assert.equal(await send.innerText(),'Set up','without Writing installed, Hive offers to set it up');
    await manage();
    await p.locator('#local-background').check();
    await p.locator('[data-pack=writing][data-operation=remove]').waitFor({timeout:4000});
    await closeTool(sheet);
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Send');
    await send.click();
    await p.locator('[data-device] .message-status[data-status=completed]').waitFor({timeout:5000});
    const local=await p.evaluate(()=>window.localCalls.at(-1)[1]);
    assert.equal(local.task,'friendly');
    assert.equal(local.text,'Thanks for meeting me.');
    assert.equal(await sheet.count(),0);
    assert.equal(await prompt.inputValue(),'');
    await prompt.fill(message);
    assert.deepEqual(await p.evaluate(()=>window.localCalls.filter(([url])=>url.includes('download'))),[['/hive/local/download.js','writing']]);
    await manage();
    await p.locator('#local-automatic').uncheck();
    await closeTool(sheet);
    assert.equal(await send.innerText(),'Send');
    await manage();
    await p.locator('#local-automatic').check();
    await closeTool(sheet);
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Send');
    await p.evaluate(()=>{window.Worker=class{ postMessage(){ this.onmessage({data:{type:'error', code:'engine'}}); } terminate(){} };});
    await send.click();
    await p.locator('[data-device] .message-error').waitFor({timeout:4000});
    assert.equal(await p.locator('[data-device] .user').last().innerText(),message);
    assert.equal(await p.getByRole('button',{name:'Retry locally'}).isVisible(),true);
    await manage();
    await p.locator('[data-pack=writing][data-operation=remove]').click();
    await p.getByRole('dialog',{name:'Confirm action'}).getByRole('button',{name:'Continue',exact:true}).click();
    await p.locator('[data-pack=writing][data-operation=get]').waitFor({timeout:4000});
    assert.equal(await p.locator('#local-background').isChecked(),false);
    await closeTool(sheet);
    assert.equal(await send.innerText(),'Set up');
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
  assert.deepEqual(t.security,[]);
});

test('Hive Local uses only the current completed answer when asked to shorten it',async()=>{
  const t=await localFixture(390), p=t.page;
  try {
    await p.evaluate(async()=>{
      const {model}=await import('/hive/roof/local-model.js');
      const {cacheName,touch}=await import('/hive/roof/local-storage.js');
      await touch(model,await caches.open(cacheName(model)));
      dispatchEvent(new Event('hive-local-catalog'));
      await window.fixtureHiveNav.go('#conversations=beta');
    });
    const sheet=p.locator('#local-dialog[open]');
    await p.getByText('Only beta content belongs here.', {exact:false}).first().waitFor({timeout:5000});
    await p.locator('#prompt').fill('Make that shorter');
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Send',null,{timeout:4000});
    assert.match(await p.locator('#composer-hint').textContent(),/Last Hive answer/);
    await p.locator('#send').click();
    await p.locator('[data-device] .message-status[data-status=completed]').waitFor({timeout:5000});
    const local=await p.evaluate(()=>window.localCalls.at(-1)[1]);
    assert.equal(local.task,'shorten');
    assert.equal(local.text,t.fixture.messages.beta[0].answer);
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    assert.equal(await sheet.count(),0);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
  assert.deepEqual(t.security,[]);
});

for (const width of [320,390,1280]) test('Hive Local chats inline with no mode switch, keeps the keyboard clear and never syncs local turns at '+width,async()=>{
  const t=await localFixture(width,true), p=t.page;
  p.setDefaultTimeout(5500);
  try {
    const send=p.locator('#send'), prompt=p.locator('#prompt');
    assert.equal(await p.locator('[data-chat-mode]').count(),0,'there is no Auto / Local / Web switch');
    await prompt.fill('What does a rain cloud look like?');
    assert.equal(await send.innerText(),'Set up');
    await send.click();
    await p.locator('#local-library').waitFor();
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[]);
    await p.locator('#local-background').check();
    await p.locator('[data-pack=writing][data-operation=remove]').waitFor();
    await closeTool(p.locator('#local-dialog[open]'));
    assert.equal(await send.innerText(),'Send');
    await prompt.fill('');
    const geometry=await p.evaluate(()=>{
      const card=document.querySelector('.welcome .starter-grid').getBoundingClientRect();
      const toggle=document.querySelector('#fixture-hive-actions [aria-label="Suggestions"]');
      return {right:card.right, header:!!toggle, inPage:!!document.querySelector('.welcome .suggestions-toggle')};
    });
    assert.ok(geometry.right<=width+1 && geometry.header && !geometry.inPage,JSON.stringify(geometry));
    if(width<600) assert.ok((await p.locator('#composer').boundingBox()).height <= 56);
    if(process.env.WEB_UI_BROWSER!=='webkit') await t.screenshot('chat-mode-'+width);
    await prompt.fill('What does a rain cloud look like?');
    await send.click();
    await p.locator('[data-device] .message-status[data-status=completed]').waitFor();
    assert.equal(await p.locator('#local-dialog[open]').count(),0);
    assert.equal(await p.evaluate(()=>window.localCalls.at(-1)[1].task),'chat');
    if(process.env.WEB_UI_BROWSER!=='webkit') await t.screenshot('chat-local-'+width);
    await prompt.fill('Why is that?');
    await send.click();
    await p.locator('[data-device] .message-status[data-status=completed]').nth(1).waitFor();
    assert.deepEqual(await p.evaluate(()=>window.localCalls.at(-1)[1].previous),[{prompt:'What does a rain cloud look like?',answer:'The forecast has changed and it is raining.'}],'Hive 9.0: earlier exchanges are a list');
    assert.equal(await p.evaluate(()=>window.localCalls.filter(([,v])=>v.load==='writing').length),1);
    await prompt.fill('Wait here');
    await send.click();
    await p.waitForFunction(()=>!!window.finishLocal);
    await p.locator('#stop-response').click();
    await p.getByRole('button',{name:'Retry locally'}).waitFor();
    await p.evaluate(()=>window.finishLocal());
    assert.doesNotMatch(await p.locator('#messages').innerText(),/Late output/);
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    assert.equal(t.fixture.requests.some(call=>call.path==='chat'),false);
    assert.doesNotMatch(JSON.stringify(t.fixture.requests),/rain cloud|forecast has changed|Why is that|Wait here/);
    assert.equal(await p.locator('[data-device]').count(),3);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

test('Hive Local reads tomorrow’s forecast and app summaries without sending chat or loading Writing', async () => {
  const t = await localFixture(390), p = t.page;
  p.setDefaultTimeout(5500);
  const lookups = [];
  t.fixture.overrides.set('POST local/data', ({ reply, body }) => {
    lookups.push(body);
    if (body.app === 'weather') return reply({
      state: 'ready', timezone: 'Europe/London', place: 'Norwich', fetchedAt: '2026-12-12T22:44:00Z',
      current: { condition: 'Clear', temperatureC: 4 },
      days: [
        { date: '2026-12-12', condition: 'Overcast', highC: 7, lowC: 1 },
        { date: '2026-12-13', condition: 'Rain showers', highC: 11, lowC: 6, precipitationChance: 70, gustKmh: 32 },
      ],
    });
    if (body.app === 'fitness') return reply({ state:'ready', kind:'session', session:{ name:'Endurance ride', secs:5400 }, best:'09:00–10:30' });
    if (body.app === 'markets') return reply({ state:'ready', owned:2, value:2050.30, traded:true, pct:2.52, change:50.30, missing:1 });
    if (body.app === 'calendar') return reply({ state:'ready', events:[{title:'<b>Review</b>', allDay:true}] });
    return reply({}, 400);
  });
  try {
    await fixtureLocation(p);
    const prompt = p.locator('#prompt'), send = p.locator('#send');
    const ask = async (text, index) => {
      await prompt.fill(text);
      assert.equal(await send.innerText(),'Send');
      assert.equal(lookups.length, index, 'typing should not start a lookup');
      await send.click();
      const turn = p.locator('[data-device]').nth(index);
      await turn.locator('[data-status=completed]').waitFor();
      return turn.locator('.assistant .message-content').innerText();
    };
    const result = await ask('What’s the weather like tomorrow?', 0);
    assert.match(result, /Norwich · Tomorrow, Sun 13 Dec/);
    assert.match(result, /Rain showers.*11°C.*6°C/);
    assert.match(result, /70%.*20 mph/);
    assert.doesNotMatch(result, /Overcast|Clear/);
    assert.deepEqual(lookups,[{app:'weather'}]);
    assert.equal(await p.evaluate(() => window.__hiveLocation.calls), 0);
    assert.match(await p.locator('.local-source').innerText(), /Weather · Open-Meteo · 22:44/);
    if (process.env.WEB_UI_BROWSER !== 'webkit') await t.screenshot('hive-local-weather');
    assert.match(await ask('What about today?', 1), /Overcast.*7°C.*1°C/);
    assert.match(await ask('What’s my workout today?', 2), /Endurance ride · 1 h 30 min/);
    assert.match(await ask('What’s on my calendar tomorrow?', 3), /<b>Review<\/b>/);
    assert.equal(await p.locator('.message-content b').count(), 0);
    assert.match(await ask('How is my portfolio doing?', 4), /£2,050.30[\s\S]*Up £50.30.*2.52%[\s\S]*excluded/);
    assert.deepEqual(lookups.map(r => r.app), ['weather', 'weather', 'fitness', 'calendar', 'markets']);
    await ask('Show my weather and calendar tomorrow',5);
    const summary = p.locator('[data-device]').last().locator('.local-summary');
    assert.equal(await summary.count(),2);
    assert.match(await summary.first().innerText(),/Rain showers/);
    assert.match(await summary.last().innerText(),/<b>Review<\/b>/);
    assert.equal(await summary.locator('b').count(),0);
    assert.deepEqual(lookups.slice(5).map(r=>r.app).sort(),['calendar','weather']);
    assert.doesNotMatch(JSON.stringify(lookups),/Show my weather/);
    assert.deepEqual(await p.evaluate(() => window.localCalls), []);
    assert.equal(await p.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.doesNotMatch(JSON.stringify(t.fixture.requests), /weather like|my workout|my calendar|my portfolio|Endurance ride|<b>Review/);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('Hive Local asks for missing places, respects permissions and stops lookups without Web fallback', async () => {
  const t = await localFixture(320, true), p = t.page;
  p.setDefaultTimeout(5500);
  const lookups = [];
  t.fixture.overrides.set('POST local/data', ({reply, body}) => {
    lookups.push(body);
    return reply({ state: lookups.length === 1 ? 'location_required' : 'unavailable' });
  });
  try {
    await fixtureLocation(p);
    const ask = async text => { await p.locator('#prompt').fill(text); await p.locator('#send').click(); };
    await ask('What’s the weather like tomorrow?');
    await p.getByText(/Which town or UK postcode/).waitFor();
    await ask('My current location');
    await p.waitForFunction(() => window.__hiveLocation.calls === 1);
    await p.evaluate(() => window.__hiveLocation.deny());
    await p.getByText(/couldn’t get your location/).waitFor();
    assert.deepEqual(lookups, [{app:'weather'}]);
    await ask('Weather here tomorrow?');
    await p.waitForFunction(() => window.__hiveLocation.calls === 2);
    await p.evaluate(() => window.__hiveLocation.grant());
    await p.locator('[data-device] [data-status=failed]').waitFor();
    assert.deepEqual(lookups[1], {app:'weather', location:{latitude:52.84, longitude:1.38}});
    await ask('Weather here tomorrow?');
    await p.waitForFunction(() => window.__hiveLocation.calls === 3);
    await p.locator('#stop-response').click();
    await p.evaluate(() => window.__hiveLocation.grant());
    await p.locator('[data-device] [data-status=cancelled]').waitFor();
    assert.equal(lookups.length, 2);
    await p.locator('#composer-options').click();
    await p.locator('#local-manage').click();
    await p.locator('#local-lookups').uncheck();
    await closeTool(p.locator('#local-dialog[open]'));
    await p.locator('#prompt').fill('Weather tomorrow?');
    assert.equal(await p.locator('#send').innerText(), 'Set up');
    await p.locator('#send').click();
    await p.locator('#local-library').waitFor();
    assert.equal(lookups.length, 2);
    assert.equal(await p.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.deepEqual(await p.evaluate(() => window.localCalls), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('Hive Local uses app data ahead of installed Writing and keeps it out of model history', async () => {
  const t = await localFixture(390, true), p = t.page;
  p.setDefaultTimeout(5500);
  t.fixture.overrides.set('POST local/data', ({reply}) => reply({
    state:'ready', place:'Norwich', timezone:'Europe/London', fetchedAt:'2026-12-12T22:44:00Z',
    days:[{date:'2026-12-13', condition:'Rain showers', highC:11, lowC:6, precipitationChance:70, gustKmh:32}],
  }));
  try {
    await p.evaluate(async () => {
      const {model} = await import('/hive/roof/local-model.js');
      const {cacheName,touch} = await import('/hive/roof/local-storage.js');
      await touch(model,await caches.open(cacheName(model)));
      dispatchEvent(new Event('hive-local-catalog'));
    });
    const prompt = p.locator('#prompt'), send = p.locator('#send');
    await p.waitForFunction(() => document.getElementById('send').textContent === 'Send');
    await prompt.fill('What’s the weather like tomorrow?');
    assert.match(await p.locator('#composer-hint').innerText(), /Weather.*Online lookup/);
    await send.click();
    await p.locator('[data-device] .local-source').waitFor();
    await p.locator('[data-device] [data-status=completed]').waitFor();
    const evidence=await p.evaluate(()=>window.localCalls.at(-1)[1]);
    assert.equal(evidence.task,'insight');
    assert.match(evidence.text,/Norwich.*Rain showers.*70%/);
    assert.equal(evidence.previous,undefined);
    if (process.env.WEB_UI_BROWSER !== 'webkit') await t.screenshot('hive-local-forecast');
    await prompt.fill('What does a rain cloud look like?');
    await send.click();
    await p.locator('[data-device] [data-status=completed]').nth(1).waitFor();
    assert.equal(await p.evaluate(() => window.localCalls.at(-1)[1].previous), undefined);
    assert.equal(await p.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.doesNotMatch(JSON.stringify(t.fixture.requests.filter(call => call.path !== 'local/data')), /Norwich|Rain showers|rain cloud/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('Hive Local grounds explanations and follow-ups in the visible app without a Web turn', async () => {
  const t=await localFixture(390,true),p=t.page,reads=[];
  p.setDefaultTimeout(8000);
  t.fixture.overrides.set('POST local/data',({body,reply})=>{
    reads.push(body);
    if(body.app==='markets')return reply({state:'ready',owned:3,traded:true,value:11759.89,change:-55.94,pct:-0.47,
      low:{name:'Example Motors',change:-64},top:{name:'Green Energy',change:8.06}});
    if(body.app==='mail')return reply({state:'ready',items:[{id:'secret-thread',messageId:'secret-id',title:'Club ride',sender:'Alex',excerpt:'Can you confirm by Friday?',unread:true}]});
    if(body.app==='weather')return reply({state:'ready',place:'Norwich',timezone:'Europe/London',fetchedAt:'2026-12-12T22:44:00Z',
      days:[{date:'2026-12-13',condition:'Rain showers',highC:11,lowC:6,precipitationChance:70}]});
    throw Error('Unexpected lookup');
  });
  try {
    await enableWriting(p);
    await p.evaluate(()=>{
      const post=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(m){
        if(m.task!=='insight')return post.call(this,m);
        window.localCalls.push([this.url,m]);
        const text=window.fakeInsight;
        const finish=()=>this.onmessage?.({data:{type:'result',text}});
        if(window.holdInsight)window.finishInsight=finish;
        else finish();
      };
    });
    let i=0;
    const ask=async(question,answer)=>{
      await p.evaluate(text=>window.fakeInsight=text,answer);
      await p.locator('#prompt').fill(question);
      await p.locator('#send').click();
      const turn=p.locator('[data-device]').nth(i++);
      await turn.locator('[data-status=completed]').waitFor();
      if(answer)assert.equal(await turn.locator('.local-insight').innerText(),answer);
      return turn;
    };
    const first=await ask('Review my portfolio','Example Motors lost £64.00, outweighing the £8.06 gain from Green Energy.');
    assert.match(await first.innerText(),/£11,759.89/);
    const why=await ask('Why is that?','Green Energy offset £8.06 of the £64.00 loss on Example Motors.');
    await why.locator('summary').click();
    assert.match(await why.innerText(),/why the prices moved/);
    await ask('What’s the weather like tomorrow?','With a 70% chance of rain, pack a waterproof for Norwich.');
    await ask('Do I need an umbrella?','Yes, rain showers are forecast in Norwich.');
    await ask('Do I have any emails that need attention?','Alex needs confirmation for the club ride by Friday.');
    await ask('Who should I reply to first?','Start with Alex because the club ride needs confirmation by Friday.');
    const calls=await p.evaluate(()=>window.localCalls.map(c=>c[1]).filter(c=>c.task));
    assert.deepEqual(calls.map(c=>c.task),Array(6).fill('insight'));
    assert.match(calls[1].text,/Why is that\?/);
    assert.match(calls[1].text,/Example Motors/);
    assert.match(calls[3].text,/70%/);
    assert.doesNotMatch(calls[3].text,/Motors|pack a waterproof/);
    assert.match(calls[5].text,/Can you confirm by Friday/);
    assert.doesNotMatch(JSON.stringify(calls),/secret-id|secret-thread|previous":/);
    assert.doesNotMatch(calls[5].text,/Norwich|Motors|Alex needs confirmation/);
    assert.equal(reads.length,3);
    assert.deepEqual(reads[0],{app:'markets',view:'allocation'});
    assert.deepEqual(reads[2],{app:'mail',view:'attention'});
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    // The lookup remains usable while Writing runs and after a bad completion.
    await p.evaluate(()=>{window.holdInsight=true;window.fakeInsight='I sent a reply to Alex and set a reminder.';});
    await p.locator('#prompt').fill('Check my inbox');
    await p.locator('#send').click();
    await p.waitForFunction(()=>!!window.finishInsight);
    const last=p.locator('[data-device]').nth(i);
    assert.match(await last.innerText(),/Club ride/);
    await p.evaluate(()=>window.finishInsight());
    await last.locator('[data-status=completed]').waitFor();
    assert.doesNotMatch(await last.innerText(),/sent a reply|set a reminder/);
    assert.equal(await last.locator('.local-insight').count(),0);
    const held=async()=>{
      await p.evaluate(()=>{window.finishInsight=null;});
      await p.locator('#prompt').fill('Check my inbox');
      await p.locator('#send').click();
      await p.waitForFunction(()=>!!window.finishInsight);
    };
    await held();
    await p.locator('#stop-response:visible').click();
    await p.locator('[data-device]').last().locator('[data-status=completed]').waitFor();
    assert.match(await p.locator('[data-device]').last().innerText(),/Club ride/);
    await held();
    await p.evaluate(()=>window.dispatchEvent(new Event('hive-local-settings')));
    await p.waitForFunction(()=>!document.querySelector('[data-device]'));
    await p.evaluate(()=>window.finishInsight());
    assert.equal(await p.locator('[data-device]').count(),0);
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('Hive Local confirms a bare town, recovers one lookup and retries the same turn after going offline', async () => {
  const t = await localFixture(390,true), p = t.page;
  p.setDefaultTimeout(6500);
  const calls = [];
  t.fixture.overrides.set('POST local/data', ({reply,body}) => {
    calls.push(body);
    if (calls.length === 1) return reply({state:'location_required'});
    if (calls.length === 2) return reply({error:'Try again'},503);
    if (calls.length === 5) return reply({state:'unavailable'});
    return reply({state:'ready',place:'Norwich',timezone:'Europe/London',fetchedAt:'2026-12-12T22:44:00Z',
      days:[{date:'2026-12-13',condition:'Light rain',highC:10,precipitationChance:80}]});
  });
  try {
    const ask = async text => {
      await p.locator('#prompt').fill(text);
      await p.locator('#send').click();
    };
    const turns = p.locator('[data-device]');
    await ask('What’s the weather like tomorrow?');
    await p.getByText(/Which town or UK postcode/).waitFor();
    await ask('Norwich');
    const confirm = p.getByRole('button',{name:'Check Weather',exact:true});
    await confirm.waitFor();
    assert.deepEqual(calls,[{app:'weather'}]);
    await confirm.click();
    await turns.nth(1).locator('[data-status=completed]').waitFor();
    assert.match(await turns.nth(1).innerText(),/Norwich · Tomorrow[\s\S]*80%/);
    assert.deepEqual(calls.slice(1),[{app:'weather',place:'Norwich'},{app:'weather',place:'Norwich'}]);
    await p.evaluate(()=>Object.defineProperty(navigator,'onLine',{configurable:true,value:false}));
    await ask('Will it rain?');
    await turns.nth(2).locator('[data-status=failed]').waitFor();
    assert.match(await turns.nth(2).innerText(),/offline/);
    assert.equal(calls.length,3);
    await p.evaluate(()=>{delete navigator.onLine;});
    await turns.nth(2).getByRole('button',{name:'Retry locally'}).click();
    await turns.nth(2).locator('[data-status=completed]').waitFor();
    assert.match(await turns.nth(2).innerText(),/Norwich · Tomorrow/);
    assert.deepEqual(calls[3],{app:'weather',place:'Norwich'});
    await ask('What is the weather like in Norwich tomorrow');
    await turns.nth(3).locator('[data-status=failed]').waitFor();
    assert.match(await turns.nth(3).innerText(),/couldn’t load the forecast for Norwich/);
    assert.doesNotMatch(await turns.nth(3).innerText(),/town or UK postcode/);
    await turns.nth(3).getByRole('button',{name:'Retry locally'}).click();
    await turns.nth(3).locator('[data-status=completed]').waitFor();
    assert.match(await turns.nth(3).innerText(),/Norwich · Tomorrow/);
    assert.deepEqual(calls.slice(4),[{app:'weather',place:'Norwich'},{app:'weather',place:'Norwich'}]);
    assert.equal(await turns.count(),4);
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[]);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

test('Hive Local can calculate and extract dates in chat with no Writing download or provider', async () => {
  const t = await localFixture(320), p = t.page;
  p.setDefaultTimeout(5500);
  try {
    for (const [i,text,expected] of [[0,'What’s 72 ÷ 4?', /72 ÷ 4 = 18/], [1,'Find dates: Lunch Friday at 12:30. Bring a drink.',/^Lunch Friday at 12:30\.$/]]) {
      await p.locator('#prompt').fill(text);
      assert.equal(await p.locator('#send').innerText(),'Send');
      await p.locator('#send').click();
      const turn = p.locator('[data-device]').nth(i);
      await turn.locator('[data-status=completed]').waitFor();
      assert.match(await turn.locator('.assistant .message-content').innerText(),expected);
    }
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[]);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.doesNotMatch(JSON.stringify(t.fixture.requests),/Lunch Friday|72 ÷/);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

test('Hive Local restarts a failed warm worker once and keeps partial answers out of follow-up history', async () => {
  const t = await localFixture(390,true), p = t.page;
  p.setDefaultTimeout(6000);
  try {
    await p.evaluate(async()=>{
      const {model}=await import('/hive/roof/local-model.js');
      const {cacheName,touch}=await import('/hive/roof/local-storage.js');
      await touch(model,await caches.open(cacheName(model)));
      dispatchEvent(new Event('hive-local-catalog'));
      window.Worker=class extends window.Worker {
        postMessage(input) {
          if (input.text === 'Second question' && !window.failedOnce) {
            window.failedOnce=true;
            return this.onerror();
          }
          if (input.text === 'Long answer') return this.onmessage({data:{type:'result',text:'Part of an answer',partial:true}});
          if (input.text === 'Always fails') return this.onerror();
          return super.postMessage(input);
        }
      };
    });
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Send');
    const turns = p.locator('[data-device]');
    const ask = async (index, message, status='completed') => {
      await p.locator('#prompt').fill(message);
      await p.locator('#send').click();
      await turns.nth(index).locator('[data-status='+status+']').waitFor();
    };
    await ask(0,'First question');
    await ask(1,'Second question');
    const loads = () => p.evaluate(()=>window.localCalls.filter(([,input])=>input.load==='writing').length);
    assert.equal(await loads(),2);
    assert.equal(await turns.count(),2);
    await ask(2,'Long answer','partial');
    assert.match(await turns.nth(2).innerText(),/Partial reply/);
    await ask(3,'Another question');
    assert.equal(await p.evaluate(()=>window.localCalls.at(-1)[1].previous),undefined);
    await ask(4,'Always fails','failed');
    assert.equal(await loads(),3);
    assert.equal(await turns.count(),5);
    assert.equal(await turns.nth(4).getByRole('button',{name:'Retry locally'}).isVisible(),true);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  assert.deepEqual(t.security,[]);
});

async function localDayBriefFlow(width, capture) {
  const t = await localFixture(width), p = t.page;
  p.setDefaultTimeout(8000);
  const first = +new Date(2026,11,13);
  const at = h => first + h*3600000;
  const lookups = [];
  let refreshed = false;
  t.fixture.overrides.set('POST local/data', ({body,reply}) => {
    lookups.push(body);
    switch (body.app) {
      case 'weather': return reply(refreshed ? {state:'unavailable'} : {
        state:'ready',place:'North Walsham',timezone:'Europe/London',fetchedAt:'2026-12-13T07:22:00Z',
        days:[{date:'2026-12-13',condition:'Light rain',highC:11,lowC:5,precipitationChance:65}],
      });
      case 'calendar': return reply({state:'ready', events:body.date === '2026-12-14' ? [] : [
        {title:refreshed ? '<b>Review</b>' : 'Design review',start:at(9.5),end:at(10)},
        {title:'Lunch with Alex',start:at(12.5),end:at(13.5)},
      ]});
      case 'fitness': return reply({state:'ready',kind:'session',day:'2026-12-13',
        session:{name:'Endurance ride',secs:5400},window:{start:at(9),end:at(10.5)}});
      default: return reply({},400);
    }
  });
  try {
    await p.clock.setFixedTime(new Date(at(7.5)));
    if (width < 720) await p.getByRole('button',{name:'Suggestions'}).click();
    await p.getByRole('button',{name:'Today’s brief'}).click();
    assert.equal(await p.locator('#prompt').inputValue(),'Brief me on today');
    assert.match(await p.locator('#composer-hint').innerText(),/Calendar, Weather and Fitness/);
    assert.deepEqual(lookups,[]);
    await p.locator('#send').click();
    const card = p.locator('.day-brief'), sources = card.locator('.day-brief-source');
    await card.waitFor();
    assert.equal(await sources.count(),3);
    assert.match(await card.innerText(),/Today · Sun 13 Dec[\s\S]+Design review[\s\S]+North Walsham[\s\S]+Endurance ride/);
    assert.match(await card.locator('.overlap').innerText(),/09:00–10:30 overlaps Design review/);
    assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth+1 && el.getBoundingClientRect().right <= innerWidth));
    assert.deepEqual(lookups.map(b=>b.app).sort(),['calendar','fitness','weather']);
    await p.evaluate(() => { window.briefDestinations = []; window.fixtureHiveNav.go = path => window.briefDestinations.push(path); });
    if (capture) await t.screenshot('local-day-'+width);
    for (const source of await sources.all()) await source.click();
    assert.deepEqual(await p.evaluate(()=>window.briefDestinations),[
      '/calendar/#date=2026-12-13','/weather/#day=2026-12-13','/fitness/#day=2026-12-13',
    ]);
    refreshed = true;
    await p.getByRole('button',{name:'Refresh brief'}).click();
    await card.getByText('Couldn’t check Weather.').waitFor();
    assert.equal(await p.locator('[data-device]').count(),1);
    assert.equal(await card.locator('b').count(),0);
    assert.match(await card.innerText(),/<b>Review<\/b>/);
    assert.doesNotMatch(await card.innerText(),/North Walsham/);
    assert.equal(lookups.length,6);
    await p.locator('#prompt').fill('And tomorrow?');
    await p.locator('#send').click();
    const next = card.nth(1);
    await next.waitFor();
    assert.match(await next.innerText(),/Tomorrow · Mon 14 Dec/);
    assert.match(await next.innerText(),/No workout details for this date/);
    assert.doesNotMatch(await next.innerText(),/Endurance ride|overlaps|North Walsham|Lunch with Alex/);
    await next.locator('.day-brief-source').first().click();
    assert.equal(await p.evaluate(()=>window.briefDestinations.at(-1)),'/calendar/#date=2026-12-14');
    assert.equal(lookups.length,9);
    assert.doesNotMatch(JSON.stringify(t.fixture.requests),/Design review|North Walsham|Endurance ride|Brief me on today/);
    assert.deepEqual(await p.evaluate(()=>[window.__hiveStream.requests.length,window.localCalls]),[0,[]]);
    assert.deepEqual(t.errors,[]);
  } finally { await t.close(); }
  return t.security;
}

// Like the download checks, keep WebKit's injected screenshot style out
// of the strict CSP run. Exercise the same brief in both contexts.
for (const width of [320,390,1280]) {
  const separateScreenshots = process.env.WEB_UI_BROWSER === 'webkit' && !!process.env.HIVE_UI_SCREENSHOTS;
  test('Hive Local day brief opens its sources and refreshes one private turn at '+width, async () => {
    assert.deepEqual(await localDayBriefFlow(width, !separateScreenshots), []);
  });
  if (separateScreenshots) test('Hive WebKit day brief screenshots at '+width, async () => {
    await localDayBriefFlow(width, true);
  });
}

test('Hive Local ranks checked training windows and drafts only a selected starred message',async()=>{
  const t=await localFixture(390,true),p=t.page, reads=[];
  p.setDefaultTimeout(6500);
  const now=+new Date(2026,11,13,8);
  const at=h=>+new Date(2026,11,14,h);
  t.fixture.overrides.set('POST local/data',({reply,body})=>{
    reads.push(body);
    if (body.app==='mail') return reply(body.view==='draft'?{state:'ready',text:'Are you free for dinner?'}:
      {state:'ready',items:[{id:'mt',messageId:'mm',title:'Club dinner'}]});
    if (body.app==='calendar') return reply({state:'ready',events:[{title:'Private event',start:at(9),end:at(10)}]});
    if (body.app==='weather') return reply({state:'ready',place:'Norwich',timezone:'Europe/London',fetchedAt:new Date(now).toISOString(),
      days:[{date:'2026-12-14',condition:'Clear',highC:12,lowC:5}]});
    return reply({state:'ready',day:body.date,kind:'session',sport:'ride',session:{name:'Tempo',secs:3600},
      windows:[9,10,12].map(h=>({start:at(h),end:at(h+1),wind:18,pop:10}))});
  });
  try {
    await p.clock.setFixedTime(new Date(now));
    await p.evaluate(async()=>{
      const {model}=await import('/hive/roof/local-model.js');
      const {cacheName,touch}=await import('/hive/roof/local-storage.js');
      await touch(model,await caches.open(cacheName(model)));
      const original=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(m){
        if (!m.task) return original.call(this,m);
        window.localCalls.push([this.url,m]);
        if (m.task==='priority') window.finishRanking=()=>this.onmessage({data:{type:'result',text:'B'}});
        else this.onmessage({data:{type:'result',text:'Thanks for asking. Where is dinner?'}});
      };
      dispatchEvent(new Event('hive-local-catalog'));
    });
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Send');
    const prompt=p.locator('#prompt'),send=p.locator('#send');
    await prompt.fill('Can I fit my training in tomorrow?');
    await send.click();
    await p.locator('.day-brief').waitFor();
    await p.waitForFunction(()=>!!window.finishRanking);
    assert.match(await p.locator('.day-brief').innerText(),/10:00–11:00/);
    assert.doesNotMatch(await p.locator('.day-brief').innerText(),/Hive suggests/);
    await p.evaluate(()=>window.finishRanking());
    await p.locator('[data-device] [data-status=completed]').waitFor();
    const text=await p.locator('.day-brief').innerText();
    assert.match(text,/Hive suggests 12:00/);
    assert.match(text,/09:00 overlaps Private event/);
    assert.match(text,/Compare departures/);
    assert.equal(reads.find(b=>b.app==='fitness').date,'2026-12-14');
    await t.screenshot('hive-training-options');
    await prompt.fill('Show my starred emails'); await send.click();
    await p.getByText('Club dinner',{exact:true}).waitFor();
    assert.deepEqual(reads.at(-1),{app:'mail',view:'follow-up'});
    await prompt.fill('Keep this unsent');
    await p.getByText('Draft locally',{exact:true}).click();
    await p.getByText('Thanks for asking. Where is dinner?',{exact:true}).waitFor();
    assert.equal(await prompt.inputValue(),'Keep this unsent');
    assert.deepEqual(reads.at(-1),{app:'mail',view:'draft',threadId:'mt',messageId:'mm'});
    const calls=await p.evaluate(()=>window.localCalls.map(c=>c[1]).filter(c=>c.task));
    assert.deepEqual(calls.map(c=>c.task),['priority','insight','insight','reply']);
    assert.doesNotMatch(calls[0].text,/Private event|Norwich|Tempo|09:00/);
    assert.match(calls[1].text,/Tempo/);
    assert.match(calls[2].text,/Club dinner/);
    assert.doesNotMatch(calls[2].text,/Tempo|Private event|Are you free/);
    assert.equal(calls[3].text,'Are you free for dinner?');
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('Hive Local reviews app drafts, queries one provider, and invalidates results on permission changes',async()=>{
  const t=await open({native:true,mobile:true,width:320,height:844,wallpaper:true,shellLayout:true,handoffs:true,fixture:{connected:false}});
  const p=t.page;
  try {
    p.setDefaultTimeout(6000);
    const send = async prompt=>{
      const n = await p.locator('[data-device]').count();
      await p.locator('#prompt').fill(prompt);
      await p.locator('#send').click();
      const turn = p.locator('[data-device]').nth(n);
      await turn.locator('[data-status=completed]').waitFor();
      return turn;
    };
    for (const [q,app,kind,key,value] of [
      ['Create a note: Milk and bread!','notes','note-draft','text','Milk and bread!'],
      ['Draft an email saying See you soon.','mail','text','text','See you soon.'],
      ['Schedule club ride tomorrow at 18:00','calendar','event-draft','title','club ride'],
    ]) {
      const turn=await send(q);
      const count=await p.evaluate(()=>window.__runHandoffs.length);
      await turn.getByRole('button',{name:/Review in/}).click();
      const entries=await p.evaluate(()=>window.__runHandoffs);
      assert.equal(entries.length,count+1);
      assert.equal(entries.at(-1).app,app);
      assert.equal(entries.at(-1).kind,kind);
      const payload=entries.at(-1).payload;
      assert.equal(payload[key],value);
      if(app==='calendar')assert.equal(payload.end-payload.start,1800000);
    }
    const found=await send('Find files for invoice');
    const row=found.getByRole('button',{name:/Invoice.pdf/});
    await row.waitFor();
    assert.deepEqual(await p.evaluate(()=>window.__find),['files','invoice']);
    assert.equal(await p.evaluate(()=>window.__picked),undefined);
    await row.click();
    assert.equal(await p.evaluate(()=>window.__picked),true);
    const combined=await send('Find invoice in Notes and Files');
    assert.equal(await combined.locator('.local-match').count(),2);
    await p.evaluate(()=>{
      window.__picked=false;
      window.__block='files';
      window.dispatchEvent(new CustomEvent('inflite:preference',{detail:{app:'hive'}}));
    });
    assert.equal(await p.locator('.local-action').count(),0);
    await p.locator('#prompt').fill('Find files for secret');
    await p.locator('#send').click();
    await p.locator('[data-status=failed]').waitFor();
    assert.deepEqual(await p.evaluate(()=>window.__find),['files','invoice']);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('Hive Local 5 remembers on approval, ranks ride slots and opens individual plan steps without a Web turn',async()=>{
  const t=await localFixture(390), p=t.page;
  const date='2026-12-14', at=h=>+new Date(2026,11,14,h);
  const calls=[];
  t.fixture.overrides.set('POST local/data',({body,reply})=>{
    calls.push(body);
    if(body.app==='calendar')return reply({state:'ready',events:[{title:'Meeting',start:at(7),end:at(8)}]});
    if(body.app==='weather')return reply({state:'ready',place:'Norwich',timezone:'Europe/London',fetchedAt:'2026-12-13T08:00:00Z',days:[{date,condition:'Rain',highC:10,precipitationChance:60}]});
    if(body.app==='markets' && body.view==='allocation')return reply({state:'ready',owned:2,value:1000,largest:{name:'Sample',percent:75}});
    if(body.app==='fitness' && body.view==='performance')return reply({state:'ready',history:[{days:30,recent:{rides:5},previous:{rides:4}}]});
    if(body.app==='notes')return reply({state:'ready',items:[{id:'abc',title:'Travel checklist'}]});
    if(body.app==='fitness')return reply({state:'ready',day:date,sport:'ride',kind:'session',place:'Norwich',session:{name:'Club ride',secs:3600},
      windows:[7,14,9].map(h=>({start:at(h),end:at(h+1),pop:10,wind:11}))});
    if(body.app==='mail')return reply(body.view==='draft'?{state:'ready',text:"I’ll bring the tickets by Friday. Can you confirm the venue?"}:
      {state:'ready',items:[{id:'thread',messageId:'message',title:'Travel plans'}]});
    return reply({},400);
  });
  try {
    p.setDefaultTimeout(5500);
    await p.clock.setFixedTime(new Date(2026,11,13,8));
    const turns=p.locator('[data-device]');
    async function ask(q) {
      const n=await turns.count();
      await p.locator('#prompt').fill(q);await p.locator('#send').click();
      await turns.nth(n).locator('[data-status=completed]').waitFor();return turns.nth(n);
    }
    const memory=await ask('Remember that I prefer morning rides');
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('ifl:hive:memory:'))),false);
    await memory.locator('select').selectOption('7');
    await memory.getByText('Save memory',{exact:true}).click();
    await turns.nth(1).getByText('Forget',{exact:true}).waitFor();
    assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/morning rides/);
    const ride=await ask('Find the best ride window tomorrow and add it to Calendar');
    assert.match(await ride.innerText(),/saved morning preference/);
    assert.match(await ride.locator('.local-action-button').first().innerText(),/09:00/);
    assert.doesNotMatch(await ride.innerText(),/07:00.*rain/);
    if (process.env.HIVE_PLAN_SHOT)await p.screenshot({path:process.env.HIVE_PLAN_SHOT});
    await ride.locator('.local-action-button').first().click();
    await turns.nth(3).getByText('Club ride',{exact:true}).waitFor();
    const plan=await ask('Create a note: milk and bread then remind me to buy eggs tomorrow at noon');
    await plan.getByText('Review step 2').click();
    await turns.nth(5).getByText('buy eggs',{exact:true}).waitFor();
    const mail=await ask('Review my commitments');
    await mail.getByText('Travel plans').click();
    await turns.nth(7).getByText('Promise',{exact:true}).waitFor();
    assert.match(await turns.nth(7).innerText(),/Owner unclear/);
    const review=await ask('Compare two documents');
    await review.locator('input[type=file]').setInputFiles(['40','60'].map(n=>({name:n+'.txt',mimeType:'text/plain',buffer:Buffer.from('Total GBP '+n+'\n<em>Invoice</em>')})));
    await review.getByText('Only in 40.txt').waitFor();
    assert.equal(await review.locator('em').count(),0);
    const list=await ask('Show my memories');
    await list.getByText('Forget',{exact:true}).click();
    await list.getByText(/No saved memories/).waitFor();
    const performance=await ask('Review my cycling performance');
    assert.match(await performance.innerText(),/Rides · 5/);
    const markets=await ask('Explain my portfolio');
    assert.match(await markets.innerText(),/Sample accounts for 75%/);
    const related=await ask('Find items related to travel in Notes and Mail');
    assert.match(await related.innerText(),/Travel checklist/);
    assert.match(await related.innerText(),/Travel plans/);
    assert.doesNotMatch(JSON.stringify(calls),/morning rides|Invoice|eggs|tickets|Club ride|travel/i);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

for(const width of [320,390,1190]) test('Hive 6 keeps goals private, reviews training and links context at '+width,async()=>{
  const t=await localFixture(width,true),p=t.page,reads=[];
  t.fixture.overrides.set('POST local/data',({body,reply})=>{
    reads.push(body);
    if(body.app==='calendar')return reply({state:'ready',events:[{title:'Call',start:body.from+7*3600000,end:body.from+9*3600000}]});
    if(body.app==='weather')return reply({state:'ready',place:'Norwich',days:Array.from({length:7},(_,i)=>({date:'2026-12-'+(15+i),precipitationChance:i===2?80:10,gustKmh:18,condition:'Cloudy'}))});
    if(body.app==='fitness' && body.weather===false)return reply({state:'ready',kind:'none'});
    if(body.app==='fitness')return reply({state:'ready',loadKnown:true,trend:{high:false},week:{recent:{rides:3,hours:5},previous:{rides:2,hours:4}},history:[{days:30,recent:{rides:12,hours:20,estimatedCriticalPowerW:260},previous:{rides:9,hours:16}}]});
    if(body.app==='markets')return reply({state:'ready',owned:3,value:5000,largest:{name:'Example',percent:40}});
    if(body.app==='mail')return reply({state:'ready',items:[{title:'Travel arrangements',id:'thread'}]});
    return reply({},400);
  });
  t.fixture.overrides.set('POST ride-watch/preview',({reply})=>reply({state:'ready',route:{name:'Norfolk loop',line:[[1,52],[1.5,52.5],[1.7,52.4]]},choices:[{start:Date.now()+600000,end:Date.now()+4200000,rainChance:10,gust:18,daylight:true}]}));
  try {
    p.setDefaultTimeout(6000);
    await p.clock.setFixedTime(new Date(2026,11,14,8));
    const turns=p.locator('[data-device]');
    const last=turns.last();
    const click=name=>last.getByRole('button',{name,exact:true}).first().click();
    const ask=async text=>{
      const n=await turns.count();
      await p.locator('#prompt').fill(text);
      await p.locator('#send').click();
      await turns.nth(n).locator('[data-status=completed]').waitFor();
    };
    const shot=async name=>{
      assert.ok(await last.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no overflow at '+width+' in '+name);
      if(width===390 && process.env.HIVE6_SHOTS)await p.screenshot({path:join(process.env.HIVE6_SHOTS,'hive6-'+name+'.png')});
    };
    await ask('I want to complete a 10-mile time trial in under 22 minutes.');
    await last.getByText(/km\/h · target 22:00/).waitFor();
    assert.equal(reads.length,0);
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('ifl:hive:goals:'))),false);
    await last.getByLabel('Total kg').fill('82.5');
    await last.getByLabel('CdA (m²)').fill('0.246');
    await shot('target');
    await click('Save goal');
    await last.getByText('Update progress').waitFor();
    await last.getByText('Update progress').click();
    await last.getByLabel('Progress (%)').fill('30');
    await last.getByLabel('What changed?').fill('Aero bars fitted');
    await click('Save changes');
    await last.getByText(/Goal · 30%/).waitFor();
    await ask('Project note: Club event closes Friday');
    await last.getByLabel('Link to a goal').selectOption({index:1});
    await click('Save context');
    await last.getByText('Edit excerpt').waitFor();
    assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/Club event|Aero bars|mile time trial/);
    await ask('Using my goals, what about the time trial?');
    await last.getByText('Saved sources · 2').waitFor();
    assert.match(await last.innerText(),/Aero bars fitted/);
    await ask('Show my goals');
    await last.getByText('Linked context · 1').waitFor();
    await shot('goals');
    await click('Review training and power');
    await last.getByText('Training plan',{exact:true}).waitFor();
    assert.equal(reads.filter(r=>r.app==='calendar').length,7);
    assert.match(await last.innerText(),/Indoor · Tempo/);
    assert.equal(await last.getByLabel('Total kg').inputValue(),'82.5');
    assert.equal(await last.getByLabel('CdA (m²)').inputValue(),'0.246');
    await last.getByText('Data coverage · 22 of 23 checks').waitFor();
    await last.getByLabel('Power (W)').fill('300');
    await click('Log estimate');
    await last.getByText('Progress history').click();
    await last.getByText(/at 300 W/).waitFor();
    await click('Review training and power');
    await last.getByText(/Choose a time/).first().click();
    assert.equal(await last.getByLabel('Power (W)').inputValue(),'300');
    assert.match(await last.getByLabel('Available starts').first().innerText(),/09:00/);
    await shot('week');
    await click('Review event');
    await last.getByText('Edit event').click();
    await last.getByLabel('Edit title').fill('Test ride');
    await click('Review changes');
    await last.getByText('Test ride',{exact:true}).waitFor();
    await ask('Find free time tomorrow');
    await last.getByLabel('Calendar title').waitFor();
    await ask('Explain my portfolio');
    await last.getByText(/100\.00/).waitFor();
    await last.getByRole('slider').fill('10');
    await last.getByText(/200\.00/).waitFor();
    await shot('market');
    await ask('Show my route forecast tomorrow');
    await last.locator('svg.ride-line-map').waitFor();
    await shot('route');
    await ask('Show overdue replies');
    await last.getByText('Travel arrangements').waitFor();
    await ask('Search my knowledge for club');
    await last.getByText('Club event closes Friday',{exact:true}).waitFor();
    assert.doesNotMatch(JSON.stringify(reads),/Club event|Test ride|Aero bars|mile time trial/);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

for(const width of [320,390,1190]) test('Hive shows inbox evidence and answers follow-ups without invented actions at '+width,async()=>{
  const t=await localFixture(width,true),p=t.page,reads=[];
  const received=Date.now()-4500000;
  t.fixture.overrides.set('POST local/data',({reply,body})=>{
    reads.push(body);
    if(body.app==='notes')return reply(body.view==='detail'?{state:'ready',title:'List',text:'Fruit and vegetables'}:{state:'ready',items:[{id:'N',title:'List'}]});
    if(body.app==='calendar')return reply({state:'ready',events:[{title:'Sprint planning',start:body.from+36000000,end:body.from+39600000}]});
    if(body.app==='chats')return reply({state:'ready',items:[{title:'Mia',count:2}]});
    if(body.app!=='mail')return reply({},400);
    const item={id:'A',messageId:'M',sender:'Alex Morgan',address:'alex@example.org',title:'Saturday club ride',unread:true,date:received,excerpt:'Can you confirm by Friday whether you’re joining us?'};
    if(body.view==='unread')return reply({state:'ready',items:Array.from({length:9},(_,i)=>({...item,id:'a'+i,messageId:'m'+i,title:'Club update '+(i+1)}))});
    if(body.view==='message')return reply({state:'ready',item,text:'Can you confirm by Friday whether you’re joining us? Meet at 09:30.'});
    return reply({state:'ready',items:[
      {id:'B',messageId:'B1',sender:'Shop',title:'Your receipt',unread:false,date:received,excerpt:'Order received.'},
      item,{id:'C',messageId:'C1',sender:'Sam Turner',title:'Autumn routes',unread:true,date:received-3900000,excerpt:'I have attached the updated GPX.'}]});
  });
  try {
    p.setDefaultTimeout(6500);
    const turns=p.locator('[data-device]'),last=turns.last();
    const ask=async text=>{
      const n=await turns.count();
      await p.locator('#prompt').fill(text);await p.locator('#send').click();
      await turns.nth(n).locator('[data-status=completed]').waitFor();
      return last.locator('.message.assistant').innerText();
    };
    for(const message of ['Do I have any emails that need attention','Yes','What have you found?']){
      const text=await ask(message);
      assert.match(text,/Alex Morgan/);
      assert.match(text,/confirm by Friday/);
      assert.match(text,/Sam Turner/);
      assert.doesNotMatch(text,/saved|reminder|receipt|I.ll check/i);
      assert.equal(await last.locator('.local-mail-item').count(),2);
      assert.ok(await last.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    assert.deepEqual(reads,[{app:'mail',view:'attention'}]);
    if(width===390 && process.env.HIVE6_SHOTS)await p.screenshot({path:join(process.env.HIVE6_SHOTS,'hive-mail.png')});
    assert.match(await ask('Read the first one'),/Meet at 09:30/);
    assert.deepEqual(reads.at(-1),{app:'mail',view:'message',threadId:'A',messageId:'M'});
    assert.match(await ask('When is it due?'),/by Friday/);
    assert.match(await ask('Which emails need a reply?'),/Friday/);
    assert.equal(reads.at(-1).view,'replies');
    assert.doesNotMatch(await last.innerText(),/Sam Turner/);
    assert.match(await ask('What did Alex say?'),/Meet at 09:30/);
    assert.match(await ask('Show my unread emails'),/Club update 6/);
    const count=reads.length;
    assert.match(await ask('Show more'),/Club update 9/);
    assert.doesNotMatch(await last.innerText(),/Club update 6/);
    assert.equal(reads.length,count);
    assert.match(await ask('Show my recent notes'),/List/);
    assert.match(await ask('Read it'),/Fruit and vegetables/);
    assert.match(await ask('Do I have any meetings tomorrow?'),/Sprint planning/);
    assert.match(await ask('What did you find?'),/Sprint planning/);
    assert.match(await ask('Read the first one'),/Sprint planning/);
    assert.match(await ask('Do I have any unread chats?'),/Mia · 2 unread/);
    assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/Sam Turner|GPX|confirm by Friday|Sprint planning/);
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[]);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('Hive routines can run and open a Mail result even when scheduling is unavailable',async()=>{
  const t=await localFixture(390,true),p=t.page,ops=[];
  t.fixture.overrides.set('POST local/routines',({reply,body})=>{
    ops.push(body.op);
    return reply({},503);
  });
  t.fixture.overrides.set('POST local/data',({reply,body})=>{
    if(body.app==='mail' && body.view==='conversation')return reply({state:'ready',rows:[{sender:'sam@example.org',text:'Meet at the station.'}],total:1,attachments:[]});
    if(body.app==='mail')return reply({state:'ready',items:[{id:'c1',messageId:'m1',sender:'Sam',date:Date.now(),title:'Travel',unread:true,excerpt:'Please confirm the train.'}]});
    if(body.app==='chats')return reply({state:'ready',items:[]});
    return reply({},503);
  });
  try {
    p.setDefaultTimeout(10000);
    await p.locator('#prompt').fill('Show my routines');
    await p.locator('#send').click();
    await p.getByText('Scheduling unavailable.',{exact:true}).waitFor();
    assert.equal(await p.locator('.routine-schedule').count(),0);
    await p.getByRole('button',{name:'Run inbox review',exact:true}).click();
    const result=p.locator('.routine-results');
    await result.getByRole('button',{name:/Read conversation.*Sam.*Travel/}).click();
    await p.locator('[data-device]').last().getByText(/Meet at the station/).waitFor();
    assert.deepEqual(ops,['list']);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  }finally{await t.close();}
});

test('Hive 9.4 keeps your voice on this device after approval and writes drafts with it',async()=>{
  const t=await localFixture(390),p=t.page;
  try {
    p.setDefaultTimeout(9000);
    await enableWriting(p);
    const turns=p.locator('[data-device]'),last=turns.last();
    const ask=async text=>{
      const n=await turns.count();
      await p.locator('#prompt').fill(text);await p.locator('#send').click();
      await turns.nth(n).locator('[data-status=completed]').waitFor();
      return last.locator('.message.assistant').innerText();
    };
    const tap=async name=>last.getByRole('button',{name,exact:true}).click();
    const drafts=()=>p.evaluate(()=>localCalls.map(([,m])=>m).filter(m=>m.task==='draft'));
    assert.match(await ask('Show my voice'),/Add a few messages you’ve written/);
    assert.match(await ask('Learn my voice from: Cheers both, back on Monday with the numbers!'),/Review this example/);
    assert.equal(await last.getByRole('textbox',{name:'A message you wrote'}).inputValue(),'Cheers both, back on Monday with the numbers!');
    await tap('Keep this example');
    assert.equal((await drafts()).length,0);
    await tap('Confirm change');
    await last.getByText('Kept on this device. Hive will write more like this.').waitFor();
    assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/back on Monday/,'kept encrypted');
    assert.match(await ask('Show my voice'),/1 of your messages/);
    await last.getByText('Cheers both, back on Monday with the numbers!').waitFor();
    await ask('Write a short message to Ana saying thanks for the lift home');
    let sent=await drafts();
    assert.equal(sent.length,1);
    assert.deepEqual(sent[0].voice,['Cheers both, back on Monday with the numbers!']);
    await last.getByText(/Written in your voice/).waitFor();
    const history=await p.evaluate(()=>JSON.stringify(localStorage)+document.querySelector('#prompt').value);
    assert.doesNotMatch(history,/back on Monday/);
    await ask('Show my voice');
    await tap('Forget');await tap('Confirm change');
    await last.getByText('Forgot this example on this device.').waitFor();
    await ask('Write a short message to Ana saying thanks for the lift home');
    sent=await drafts();
    assert.equal(sent.length,2);
    assert.equal(sent[1].voice,undefined);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

for(const width of [320,390,1190]) test('Hive 7 schedules only on approval, ranks race windows, reads conversations and recalls approved facts at '+width,async()=>{
  const t=await localFixture(width,true),p=t.page,writes=[];
  t.fixture.overrides.set('POST local/routines',({reply,body})=>{
    if(body.op!=='list')writes.push(body);
    return reply({items:writes.map(r=>({...r,version:'abc',expires:Date.now()+1000000}))});
  });
  t.fixture.overrides.set('POST local/data',({reply,body})=>{
    if(body.app==='fitness')return reply({state:'ready',week:{recent:{rides:4,hours:5}},loadKnown:true,trend:{high:false}});
    if(body.app==='mail' && body.view==='conversation')return reply({state:'ready',rows:[{sender:'sam@example.org',text:'Please confirm the train time.'}],total:1,attachments:[],reply:{to:'sam@example.org',subject:'Re: travel',inReplyTo:'m@x.test'}});
    if(body.app==='mail')return reply({state:'ready',items:[{id:'c1',messageId:'m1',sender:'Sam',date:Date.now(),title:'Travel',unread:true,excerpt:'Can you confirm this trip?'}]});
    if(body.app==='chats')return reply({state:'ready',items:[]});
    return reply({},503);
  });
  t.fixture.overrides.set('POST ride-watch/preview',({reply,body})=>{
    const start=Date.parse(body.day+'T23:50:00Z');
    return reply({state:'ready',day:body.day,route:{name:'Club circuit'},warningCoverage:'complete',
      choices:[{start,end:start+1800000,rainChance:8,gust:22,warnings:[],forecastPartial:false,calendarConflict:false,daylight:true}]});
  });
  try {
    p.setDefaultTimeout(7500);
    const turns=p.locator('[data-device]'),last=turns.last();
    const ask=async text=>{
      const n=await turns.count();
      await p.locator('#prompt').fill(text);await p.locator('#send').click();
      await turns.nth(n).locator('[data-status=completed]').waitFor();
      assert.ok(await last.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      return last.locator('.message.assistant').innerText();
    };
    const tap=async name=>last.getByRole('button',{name,exact:true}).click();
    await ask('Show my routines');
    const cards=last.locator('[data-routine]');
    assert.equal(await cards.count(),5);
    assert.equal(await last.locator('.routine-editor:visible').count(),0);
    assert.equal(await last.getByRole('img',{name:'Calendar, Weather, Reminders, Mail, Fitness'}).count(),1);
    for (const card of await cards.all()) {
      const title=await card.locator('h3').innerText();
      const play=card.getByRole('button',{name:'Run '+title.toLowerCase(),exact:true});
      const schedule=card.getByRole('button',{name:'Set schedule for '+title,exact:true});
      for (const control of [play,schedule]) {
        const rect=await control.boundingBox();
        assert.ok(rect.width>=44 && rect.height>=44,title+' has a touch-sized target');
      }
      assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await tap('Set schedule for Morning briefing');
    await tap('Review schedule');
    await last.getByRole('button',{name:'Confirm change'}).waitFor();
    await tap('Set schedule for Inbox review');
    assert.equal(await last.locator('.routine-editor:visible').count(),1);
    assert.equal(await last.locator('.h7-approval').count(),0);
    await last.locator('.routine-editor:visible select').press('Escape');
    assert.equal(await last.locator('.routine-editor:visible').count(),0);
    assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Set schedule for Inbox review');
    assert.deepEqual(writes,[]);
    assert.match(await ask('Every Sunday evening review my training and calendar'),/Training week/);
    await tap('Review schedule');
    assert.equal(writes.length,0);
    await tap('Cancel');assert.equal(writes.length,0);
    await tap('Review schedule');await tap('Confirm change');
    await last.getByText(/Training week scheduled/).waitFor();
    assert.equal(writes.length,1);assert.equal(writes[0].minute,1080);assert.equal(writes[0].weekday,0);
    await ask('Show my routines');
    assert.equal(await last.locator('.routine-when').innerText(),'Sun · 18:00');
    await tap('Edit schedule for Training week');
    await tap('Stop routine');
    await tap('Cancel');
    assert.equal(writes.length,1);
    await tap('Close schedule for Training week');
    assert.match(await ask('When should I do my time trial this weekend?'),/Club circuit/);
    if(process.env.HIVE7_SHOTS)await p.screenshot({path:join(process.env.HIVE7_SHOTS,'race-'+width+'.png')});
    assert.match(await ask('Why that time?'),/gust speed/);
    assert.match(await ask('Remember relationship Sam is my cycling coach'),/Review this memory/);
    await tap('Review memory');await tap('Confirm change');
    await last.getByText(/Saved on this device for/).waitFor();
    assert.match(await ask('Search memory for coach'),/Sam is my cycling coach/);
    assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/Sam is my cycling coach/);
    assert.match(await ask('Check my inbox'),/Travel/);
    assert.match(await ask('Summarise the thread'),/confirm the train time/);
    await last.getByLabel('Message',{exact:true}).fill('Confirmed');
    await tap('Review send');await tap('Cancel');
    assert.equal(writes.length,1);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('Hive 9.5 builds a personal index on this device, finds things by meaning and offers memories for review',async()=>{
  const t=await localFixture(390,false,true),p=t.page;
  try {
    p.setDefaultTimeout(9000);
    await enableWriting(p);
    await p.evaluate(async()=>{
      const {packs}=await import('/hive/roof/local-model.js');
      const {cacheName,touch}=await import('/hive/roof/local-storage.js');
      await touch(packs.meaning,await caches.open(cacheName(packs.meaning)));
      const topics=['bike','dentist','budget'];
      window.meaningOf=line=>Array.from({length:384},(_,i)=>{const n=topics.findIndex(w=>line.toLowerCase().includes(w));return i===(n>=0?n:50)?1:0.01;});
      const post=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(m){
        if(m.task==='insight'){window.localCalls.push([this.url,m]);return this.onmessage?.({data:{type:'result',text:'Your dentist check-up is at 9am.'}});}
        if(m.task!=='vectors')return post.call(this,m);
        window.localCalls.push([this.url,m]);
        this.onmessage?.({data:{type:'result',vectors:m.text.split('\n').map(window.meaningOf)}});
      };
      window.__indexSource=async app=>({cursor:null,records:app==='notes'?[{id:'a'.repeat(32),title:'Bike service',text:'New brakes and chain',version:1,at:1}]:
        app==='calendar'?[{id:'b'.repeat(32),title:'Check-up',text:'Dentist at 9am',version:1,at:2}]:app==='people'?[{id:'c'.repeat(32),title:'Sam Lee',text:'Budget review',version:1,at:3}]:[]});
      window.fixtureHiveNav.go=path=>{window.__went=path;};
      dispatchEvent(new Event('hive-local-catalog'));
    });
    await p.waitForFunction(()=>window.localCalls.filter(([,m])=>m.task==='vectors').length>=3,null,{timeout:20000});
    const vectors=await p.evaluate(()=>window.localCalls.filter(([,m])=>m.task==='vectors').map(([,m])=>m.text));
    assert.deepEqual(vectors,['Bike service · New brakes and chain','Sam Lee · Budget review','Check-up · Dentist at 9am']);
    assert.deepEqual(await p.evaluate(()=>window.__indexReads.map(r=>r[0])),['notes','people','calendar']);
    const stored=await p.evaluate(()=>new Promise(done=>{const r=indexedDB.open('ifl:hive:index:v1');r.onsuccess=()=>{const q=r.result.transaction('items').objectStore('items').getAll();q.onsuccess=()=>done(q.result.map(row=>({key:row.key,plain:new TextDecoder().decode(row.sealed)})));};}));
    assert.equal(stored.length,4,'three items and the build\'s progress');
    assert.doesNotMatch(JSON.stringify(stored),/Bike|brakes|Dentist|Sam Lee/,'kept encrypted');
    await p.waitForTimeout(1500);
    const turns=p.locator('[data-device]'),last=turns.last();
    const ask=async text=>{
      const n=await turns.count();
      await p.locator('#prompt').fill(text);await p.locator('#send').click();
      await turns.nth(n).locator('[data-status=completed]').waitFor();
      return last.locator('.message.assistant').innerText();
    };
    const found=await ask('What do I have about my dentist appointment?');
    assert.match(found,/1 match from your index/);
    assert.match(found,/Check-up/);
    assert.match(found,/Your dentist check-up is at 9am/);
    assert.doesNotMatch(found,/still building/);
    assert.doesNotMatch(found,/Bike service|Sam Lee/);
    await last.getByRole('button',{name:'Open in Calendar',exact:true}).click();
    assert.equal(await p.evaluate(()=>window.__went),'/calendar/#item='+'b'.repeat(32));
    const question=await p.evaluate(()=>window.localCalls.filter(([,m])=>m.task==='vectors').at(-1)[1].text);
    assert.equal(question,'my dentist appointment');
    assert.match(await ask('Find anything about knitting'),/Nothing in your index matches that closely/);
    await ask('I prefer aisle seats on long flights');
    await last.getByRole('button',{name:'Remember this?',exact:true}).click();
    await turns.last().locator('[data-status=completed]').waitFor();
    assert.match(await last.locator('.message.assistant').innerText(),/Review this memory before saving it/);
    assert.equal(await last.getByRole('textbox',{name:'Preference'}).inputValue(),'I prefer aisle seats on long flights');
    assert.equal(await turns.nth(-2).getByRole('button',{name:'Remember this?'}).count(),0,'offered once');
    assert.doesNotMatch(JSON.stringify(t.fixture.requests),/brakes|Dentist|dentist|aisle/);
    assert.deepEqual(await p.evaluate(()=>window.__hiveStream.requests),[]);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('Hive Local combines visible results and revises the answer as the conversation evolves',async()=>{
  const t=await localFixture(390,true,true),p=t.page,reads=[];
  p.setDefaultTimeout(10000);
  t.fixture.overrides.set('POST local/data',({body,reply})=>{
    reads.push(body);
    if(body.app==='calendar') return reply({state:'ready',events:[{title:'Club meeting',allDay:true}]});
    if(body.app==='weather') return reply({state:'ready',place:'Norwich',timezone:'Europe/London',fetchedAt:'2026-12-12T22:44:00Z',
      days:[{date:'2026-12-12',condition:'Overcast',highC:7,lowC:1},{date:'2026-12-13',condition:'Rain showers',highC:11,lowC:6,precipitationChance:70}]});
    if(body.app==='mail')return reply({state:'ready',items:[{id:'not-shared',messageId:'hidden-id',title:'Club ride',sender:'Alex',excerpt:'Can you confirm by Friday?',unread:true}]});
    throw Error('Unexpected lookup');
  });
  try {
    await enableWriting(p);
    await p.evaluate(()=>{
      const post=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(m){
        if(m.task!=='insight')return post.call(this,m);
        window.localCalls.push([this.url,m]);
        const finish=()=>this.onmessage({data:{type:'result',text:window.fakeInsight}});
        if(window.holdInsight)window.finishInsight=finish;
        else finish();
      };
    });
    let i=0;
    const ask=async(question,answer,hold=false)=>{
      await p.evaluate(([text,hold])=>{window.fakeInsight=text;window.holdInsight=hold;},[answer,hold]);
      await p.locator('#prompt').fill(question);
      await p.locator('#send').click();
      const turn=p.locator('[data-device]').nth(i++);
      if(hold){
        await p.waitForFunction(()=>window.finishInsight!==undefined);
        assert.match(await turn.innerText(),/Club meeting/);
        assert.match(await turn.innerText(),/Rain showers/);
        await p.evaluate(()=>window.finishInsight());
      }
      await turn.locator('[data-status=completed]').waitFor();
      if(answer)assert.equal(await turn.locator('.local-insight').innerText(),answer);
      return turn;
    };
    const last=()=>p.evaluate(()=>window.localCalls.map(c=>c[1]).filter(c=>c.task).at(-1));
    await ask('Review my inbox','Alex needs confirmation by Friday.');
    await ask('What’s the weather like in Norwich tomorrow?','Pack a waterproof for the rain showers.');
    const joint=await ask('How does that fit with my calendar?','The rain could affect your trip to the club meeting.',true);
    assert.deepEqual(reads.map(r=>r.app),['mail','weather','calendar']);
    assert.match((await last()).text,/Rain showers/);
    assert.match((await last()).text,/Club meeting/);
    assert.doesNotMatch((await last()).text,/Alex|hidden-id|waterproof/);
    assert.equal(await joint.locator('details.local-evidence').getAttribute('open'),null);
    await joint.locator('summary').click();
    assert.equal(await joint.locator('.local-summary').count(),2);
    assert.match(await joint.innerText(),/Norwich/);
    await ask('I only have 45 minutes','Allow extra time for rain on the way to the meeting.');
    await ask('What if I walk instead?','Take a rain jacket for the walk to the club meeting.');
    const follow=await last();
    assert.match(follow.text,/45 minutes/);
    assert.match(follow.text,/What if I walk instead/);
    assert.match(follow.text,/Rain showers/);
    assert.doesNotMatch(follow.text,/extra time|waterproof|Alex/);
    assert.equal(reads.length,3);
    await ask('What about today instead?','It is overcast for the club meeting.');
    assert.deepEqual(reads.slice(3).map(r=>r.app).sort(),['calendar','weather']);
    assert.equal(reads.findLast(r=>r.app==='weather').place,'Norwich');
    assert.doesNotMatch((await last()).text,/Rain showers/);
    await ask('What does a rain cloud look like?');
    assert.equal((await last()).task,'chat');
    assert.equal((await last()).previous,undefined);
    const fresh=await ask('Given my calendar and the weather tomorrow, should I walk?','Expect rain on the walk to the club meeting.');
    assert.equal(await fresh.locator('summary').count(),1);
    assert.doesNotMatch((await last()).text,/45 minutes|Alex/);
    assert.deepEqual(reads.slice(5).map(r=>r.app).sort(),['calendar','weather']);
    await p.evaluate(()=>window.__block='calendar');
    await p.locator('#prompt').fill('Why is that?');
    await p.locator('#send').click();
    await p.locator('[data-device]').last().locator('[data-status=failed]').waitFor();
    assert.equal(reads.length,7);
    assert.doesNotMatch(JSON.stringify(reads),/45 minutes|Club meeting|should I walk|check my|forecast/i);
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
  assert.deepEqual(t.security,[]);
});

test('Hive 9.0 keeps a local conversation on this device, encrypted, lists it in History and opens it again after a reload', async () => {
  const t = await localFixture(390), p = t.page;
  p.setDefaultTimeout(6500);
  try {
    await enableWriting(p);
    await p.locator('#prompt').fill('Tell me something about honeybees');
    await p.locator('#send').click();
    await p.locator('[data-device] .message-status[data-status=completed]').waitFor();
    await p.waitForFunction(() => new Promise(r => { const o = indexedDB.open('ifl:hive:history:v1'); o.onsuccess = () => {
      const tx = o.result.transaction('threads'); const q = tx.objectStore('threads').count(); q.onsuccess = () => r(q.result === 1); }; o.onerror = () => r(false); }));
    // (what IndexedDB holds is ciphertext: no question, no answer, no account id)
    const raw = await p.evaluate(() => new Promise(r => { const o = indexedDB.open('ifl:hive:history:v1'); o.onsuccess = () => {
      const q = o.result.transaction('threads').objectStore('threads').getAll(); q.onsuccess = () => r(JSON.stringify(q.result.map(x => [x.key, x.scope, Array.from(x.sealed).map(b => String.fromCharCode(b)).join('')]))); }; }));
    assert.doesNotMatch(raw, /honeybees|forecast|owner/);
    await reloadHive(p);
    const openHistory = async () => {
      const link = p.locator('[data-history]:visible');
      if (await link.count()) await link.first().click();
      else if (await p.locator('#navigation-toggle').isVisible()) await p.locator('#navigation-toggle').click();
    };
    await openHistory();
    const list = p.locator('#conversation-list');
    await list.getByText('On this device', { exact: true }).waitFor();
    const row = list.getByRole('button', { name: /^Tell me something about honeybees/ });
    await row.click();
    const turn = p.locator('[data-device]').last();
    await turn.locator('.message-status', { hasText: 'Kept on this device' }).waitFor();
    assert.equal(await p.locator('[data-device]').count(), 1);
    assert.match(await turn.innerText(), /Tell me something about honeybees[\s\S]*The forecast has changed and it is raining\./);
    assert.equal(await turn.locator('.message-status').innerText(), 'Kept on this device');
    await reloadHive(p);
    await openHistory();
    await list.getByRole('button', { name: /Delete “Tell me something about honeybees” from this device/ }).click();
    await list.getByText('On this device', { exact: true }).waitFor({ state: 'detached' });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('Hive 9.0 Stop keeps the complete sentences written so far when they pass review, and drops them when they do not', async () => {
  const t = await localFixture(390), p = t.page;
  p.setDefaultTimeout(6500);
  try {
    await enableWriting(p);
    await p.locator('#prompt').fill('Stop after a sentence about honeybees');
    await p.locator('#send').click();
    await p.locator('[data-device] .local-draft').waitFor();
    await p.locator('#stop-response').click();
    const kept = p.locator('[data-device]').last();
    await kept.locator('.message-status[data-status=stopped]').waitFor();
    assert.equal(await kept.locator('.message-status').innerText(), 'Stopped early, on this device');
    assert.match(await kept.innerText(), /Bees make honey from nectar\./);
    assert.doesNotMatch(await kept.innerText(), /They also/, 'only complete sentences are kept');
    await p.locator('#prompt').fill('Stop after a claim about my day');
    await p.locator('#send').click();
    await p.locator('[data-device]').last().locator('.local-draft').waitFor();
    await p.locator('#stop-response').click();
    const dropped = p.locator('[data-device]').last();
    await dropped.locator('.message-status[data-status=cancelled]').waitFor();
    assert.doesNotMatch(await dropped.innerText(), /checked your calendar/, 'words that fail review are not kept');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('Hive 10.0.1 checks this device for sync, on the device, sending nothing',async()=>{
  const t=await localFixture(390,false,true),p=t.page;
  try {
    p.setDefaultTimeout(9000);
    await enableWriting(p);
    t.fixture.overrides.set('GET sync',({reply})=>reply({sync:'off'}));
    const before=t.fixture.requests.length, streams=await p.evaluate(()=>window.__hiveStream.requests.length);
    await p.locator('#composer-options').click();
    await p.locator('#local-manage').click();
    const button=p.locator('#local-sync-check');
    await button.scrollIntoViewIfNeeded();
    await p.waitForFunction(()=>/end to end encrypted/.test(document.querySelector('#local-sync-info').textContent));
    await button.click();
    await p.waitForFunction(()=>/ready for sync|can’t/.test(document.querySelector('#local-sync-info').textContent));
    assert.match(await p.locator('#local-sync-info').innerText(),/^This device is ready for sync/);
    assert.equal(await button.isDisabled(),false);
    // The throwaway keys are gone, and nothing went to the server.
    assert.ok(!(await p.evaluate(async()=>(await indexedDB.databases()).map(d=>d.name))).includes('hive-sync-check'));
    // (the sync screen asks whether sync is on for the account; the check itself sends nothing)
    assert.deepEqual(t.fixture.requests.slice(before).filter(r=>/sync/.test(JSON.stringify(r))).map(r=>r.method+' '+r.path),['GET sync']);
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),streams);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

// Hive 10.1: the sync screens on two devices, over the real sync routes (today/src/hive-sync.js) on a local D1.
test('Hive 10.1 turns on sync, approves a second device by matching words, syncs History to it, removes it and lets it back with the recovery key', async () => {
  const { Miniflare, convertV4MiniflareOptions } = await import('miniflare');
  const { handleSync } = await import(pathToFileURL(resolve(__dirname, '../today/src/hive-sync.js')).href);
  const { upgradeStorage } = await import(pathToFileURL(resolve(__dirname, '../today/src/hive-store.js')).href);
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default {fetch(){return new Response("")}}', compatibilityDate: '2026-10-01', cf: false, d1Databases: ['HIVE_DB'] }));
  const env = { HIVE_DB: await mf.getD1Database('HIVE_DB') };
  await upgradeStorage(env);
  const MARKER = '0123456789abcdef0123456789abcdef', sent = [];
  const device = async () => {
    const t = await open({ native: true, wallpaper: true, shellLayout: true, width: 390, height: 844, mobile: true, handoffs: true, fixture: { owner: MARKER } });
    await installFakeWorker(t.page);
    await t.context.route('**/hive/api/sync**', async route => {
      const request = route.request(), url = new URL(request.url()), headers = { 'X-Hive-Owner': MARKER, 'Cache-Control': 'no-store' };
      sent.push(request.postData() || '');
      try {
        const result = await handleSync({ env, owner: 'owner', marker: request.headers()['x-hive-owner'], path: url.pathname.slice('/hive/api'.length), method: request.method(),
          input: async () => JSON.parse(request.postData() || '{}'), fresh: async () => {}, url, schemaVersion: 18 });
        return route.fulfill(result ? { headers, json: result } : { status: 404, headers, json: { code: 'not_found', error: 'Missing.' } });
      } catch (e) { return route.fulfill({ status: e.status || 500, headers, json: { code: e.code || 'error', error: e.message } }); }
    });
    t.page.setDefaultTimeout(12000);
    await enableWriting(t.page);
    return t;
  };
  const settings = async p => { await p.locator('#composer-options').click(); await p.locator('#local-manage').click(); await p.locator('#local-sync-body').scrollIntoViewIfNeeded(); };
  const info = p => p.locator('#local-sync-info');
  const until = (p, re) => p.waitForFunction(re => new RegExp(re).test(document.getElementById('local-sync-info').textContent), re.source);
  const accept = p => p.locator('.hive-confirm, [data-sheet="hive-confirm"]').getByRole('button', { name: 'Continue', exact: true }).or(p.getByRole('button', { name: 'Continue', exact: true })).first().click();
  const a = await device(), b = await device(), A = a.page, B = b.page;
  try {
    await A.locator('#prompt').fill('Tell me something about honeybees');
    await A.locator('#send').click();
    await A.locator('[data-device] .message-status[data-status=completed]').waitFor();
    // Turning on: the key is shown once, and two of its groups are typed back.
    await settings(A);
    await until(A, /end to end encrypted/);
    await A.locator('[data-sync=on]').click();
    await accept(A);
    await A.locator('.local-sync-key code').first().waitFor();
    const key = await A.locator('.local-sync-key code').allInnerTexts();
    assert.equal(key.length > 4, true);
    await A.locator('[data-sync=next]').click();
    const [, g1, g2] = /group (\d+) and group (\d+)/.exec(await info(A).innerText()).map(Number);
    const inputs = A.locator('.local-sync-group');
    await inputs.nth(0).fill(key[g1 - 1].toLowerCase());
    await inputs.nth(1).fill(key[g2 - 1]);
    await A.locator('[data-sync=confirm]').click();
    await until(A, /^Sync is on/);
    await A.locator('[data-sync=now]').click();
    await until(A, /^Sync is on/);
    // The second device asks to join; the first approves it by matching words, both ways.
    await settings(B);
    await until(B, /Sync is on for your account/);
    await B.locator('[data-sync=pair]').click();
    await until(B, /already syncs/);
    await A.locator('[data-sync=approve]').click();
    const waiting = A.locator('[data-sync=waiting]');
    for (let i = 0; i < 10 && !await waiting.count(); i++) { await A.getByRole('button', { name: 'Refresh', exact: true }).click(); await A.waitForTimeout(300); }
    await waiting.first().click();
    await B.locator('.local-sync-words').waitFor();
    const shown = await B.locator('.local-sync-words').innerText();
    await A.locator('[data-sync=choice]').first().waitFor();
    await A.locator('[data-sync=choice]', { hasText: shown }).click();
    await until(A, /^Added/);
    const back = await A.locator('.local-sync-words').innerText();
    await B.locator('[data-sync=choice]').first().waitFor();
    await B.locator('[data-sync=choice]', { hasText: back }).click();
    await until(B, /^Sync is on/);
    assert.equal(await B.locator('.local-sync-devices li').count(), 2);
    // The conversation arrives on the second device, in History.
    await B.locator('[data-sync=now]').click();
    await until(B, /^Sync is on/);
    await B.reload(); await B.locator('[data-hive-ready="true"]').waitFor();
    const link = B.locator('[data-history]:visible');
    if (await link.count()) await link.first().click();
    else if (await B.locator('#navigation-toggle').isVisible()) await B.locator('#navigation-toggle').click();
    await B.locator('#conversation-list').getByRole('button', { name: /^Tell me something about honeybees/ }).waitFor();
    // The server never saw the words.
    const rows = await env.HIVE_DB.prepare('SELECT sealed FROM hive_sync_records').all();
    assert.ok(rows.results.length >= 1);
    assert.doesNotMatch(JSON.stringify(rows.results) + sent.join(''), /honeybees|forecast/);
    // Removing the second device: it is told, keeps what it has, and can come back with the recovery key.
    await A.getByRole('button', { name: 'Done', exact: true }).click();
    await until(A, /^Sync is on/);
    assert.equal(await A.locator('.local-sync-devices li').count(), 2);
    await A.locator('[data-sync=now]').click();
    await until(A, /^Sync is on/);
    await A.locator('[data-sync=remove]').click();
    await accept(A);
    await A.waitForFunction(() => document.querySelectorAll('.local-sync-devices li').length === 1);
    await B.keyboard.press('Escape');
    await B.locator('#navigation-dialog[open]').waitFor({ state: 'detached' }).catch(() => {});
    await settings(B);
    await until(B, /was removed from sync/);
    await B.getByRole('button', { name: 'Use a recovery key', exact: true }).click();
    await B.locator('.local-sync-recovery').fill(key.join(' ').toLowerCase());
    await B.locator('[data-sync=continue]').click();
    await until(B, /^The key works/);
    await B.locator('[data-sync=join]').click();
    await until(B, /^Sync is on/);
    // The first device is shown the change and asked whether it was you.
    await A.locator('[data-sync=now]').click();
    await until(A, /added .*Was that you/);
    await A.locator('[data-sync=ack]').click();
    await until(A, /^Sync is on/);
    assert.deepEqual(a.errors, []);
    assert.deepEqual(b.errors, []);
  } finally { await a.close(); await b.close(); await mf.dispose(); }
  assert.deepEqual(a.security, []);
  assert.deepEqual(b.security, []);
});
