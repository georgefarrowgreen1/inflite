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
function repositoryFile(path, extra = {}) { return { kind: 'file', repository: 'fixture/hive', path, ref: 'a'.repeat(40), blobSha: 'b'.repeat(40), mode: '100644', title: path, url: 'https://github.com/fixture/hive/blob/' + 'a'.repeat(40) + '/' + path, ...extra }; }
const now = 1795500000000;
function codingRun(extra = {}) { return { id: 'coding-1', conversationId: 'repo', requestId: 'request-1', repository: 'fixture/hive', baseBranch: 'main', baseSha: 'a'.repeat(40), prompt: 'Build the repository improvement', status: 'running', stage: 'inspecting_repository', summary: '', createdAt: now, updatedAt: now, revision: 1, changes: { added: 0, modified: 0, deleted: 0 }, checks: [], activity: [{ type: 'message', label: 'Hive update', detail: 'Reading repository instructions.', source: 'assistant', truncated: false }], budgetUsd: 2, providerRecordedSpendUsd: null, canContinue: false, reviewReady: false, ...extra }; }
function developerFixture(extra = {}) { return { conversations: [{ id: 'repo', title: 'Repository task', mode: 'developer', repository: 'fixture/hive', created_at: now }], messages: { repo: [] }, ...extra }; }
function defaultFixture() {
  return {
    owner: 'owner-a', ready: true, connected: true, scheduling: true, models: [{ id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', webSearch: true }, { id: 'fixture-alternate', label: 'Fixture alternate', webSearch: false }], model: 'gpt-6.2-sol', tested: true,
    conversations: [{ id: 'alpha', title: 'Alpha research', mode: 'research', archived: false, created_at: now, updated_at: now }, { id: 'beta', title: 'Beta planning', mode: 'personal', archived: false, created_at: now, updated_at: now }],
    messages: { alpha: [{ id: 'alpha-first', prompt: 'Summarize the evidence', answer: 'Evidence here.\n\n| Finding | Status |\n| --- | --- |\n| Safe rendering | Verified |\n\n```js\nconst secure = true;\n```', status: 'completed', sources: [source], context: [], created_at: now }], beta: [{ id: 'beta-first', prompt: 'Plan a project', answer: 'Only beta content belongs here.', status: 'completed', sources: [], context: [], created_at: now }] },
    settings: { memoryEnabled: false, memory: 'Owner A private memory', dailyRequestLimit: 20, dailyBudgetUsd: null, timezone: 'Europe/London' },
    environments: [], environmentsReady: true, tasks: [], briefs: [], patches: [], coding: { ready: true, storageReady: true, message: '' }, codingRuns: [], codingFiles: {}, codingDiffs: {}, requests: [], overrides: new Map(), next: 1, older: null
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
          button.textContent = ({ search: '⌕', plus: '+', more: '…' })[action.icon] || action.label;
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
        fw.workspace = { localTools:{commands:()=>[],editors:()=>({find:async (app,q)=>{window.__find=[app,q];return [{title:"Invoice.pdf",sub:"Files",run:()=>window.__picked=true}]}})},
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
    window.__hiveStream = { owner: 'owner-a', controller: null, request: null, requests: [], cancelled: 0 };
    const actualFetch = window.fetch.bind(window);
    window.fetch = async (input, options = {}) => {
      if (new URL(typeof input === 'string' ? input : input.url, location.href).pathname !== '/hive/api/chat') return actualFetch(input, options);
      const fixture = window.__hiveStream, body = JSON.parse(options.body); fixture.request = body; fixture.requests.push({ body, headers: options.headers });
      const stream = new ReadableStream({ start(controller) { fixture.controller = controller; }, cancel() { fixture.cancelled++; } });
      const abort = () => { try { fixture.controller.error(new DOMException('Stopped', 'AbortError')); } catch {} }; options.signal?.addEventListener('abort', abort, { once: true });
      return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'X-Hive-Owner': fixture.owner } });
    };
    window.__hiveEmit = (event, data) => window.__hiveStream.controller.enqueue(new TextEncoder().encode('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'));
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
    if (path === 'health') return reply({ owner, storage: { ready: fixture.ready, schemaVersion: fixture.ready ? 7 : 5 }, provider: { keySaved: fixture.connected, decryptable: fixture.connected, model: fixture.model, lastSuccessAt: fixture.tested ? now : null, ...fixture.provider }, coding: fixture.coding, environments: { ready: fixture.environmentsReady, storageReady: fixture.environmentsReady }, scheduling: { available: fixture.scheduling }, github: { connected: true, login: 'fixture-owner' }, runs: fixture.runsHealth || { ready: true, backgroundAvailable: false }, thread: fixture.threadHealth });
    if (path === 'session') return reply({ owner, available: true, signedIn: true });
    if (path === 'setup') { fixture.environmentsReady = true; fixture.ready = true; fixture.coding = { ready: true, storageReady: true, message: '' }; return reply({ ready: true, schemaVersion: 7 }); }
    if (path === 'settings') { if (method === 'PATCH') Object.assign(fixture.settings, body); return reply(fixture.settings); }
    if (path === 'models') return reply({ models: fixture.models, selected: fixture.model });
    if (path === 'provider') { if (method === 'POST') { fixture.connected = true; fixture.model = body.model; fixture.tested = false; } else if (method === 'DELETE') fixture.connected = false; return reply({ keySaved: fixture.connected }); }
    if (path === 'provider/test') { fixture.tested = true; return reply({ ok: true, model: fixture.model, checkedAt: now, usage: {} }); }
    if (path === 'github') return reply({ connected: method !== 'DELETE' });
    if (path === 'repositories') return reply({ connected: true, repositories: [{ full_name: 'fixture/hive', private: true }] });
    if (path === 'context/resolve' && method === 'POST') {
      const binding = fixture.conversations.find(c => c.id === body.conversationId)?.repository;
      return reply({ resolution: { status: 'found', repository: body.repository || binding || 'fixture/hive',
        evidence: body.repository ? 'selection' : binding ? 'binding' : 'only-connected', candidates: [], requested: [] } });
    }
    if (path === 'repositories/tree') return reply({ repository: 'fixture/hive', ref: 'a'.repeat(40), files: [{ path: 'src/app.js', sha: 'b'.repeat(40), size: 120 }, { path: 'README.md', sha: 'c'.repeat(40), size: 40 }] });
    if (path === 'repositories/pulls') return reply({ pulls: [{ number: 12, title: 'Improve Hive', head_sha: 'a'.repeat(40), base_sha: 'b'.repeat(40), url: 'https://github.com/fixture/hive/pull/12' }] });
    if (path === 'repositories/jobs') return reply({ jobs: [{ id: 44, name: 'Build', status: 'completed', conclusion: 'failure', head_sha: 'a'.repeat(40) }] });
    if (path === 'repositories/context') return reply({ context: { kind: url.searchParams.get('kind'), repository: 'fixture/hive', path: url.searchParams.get('path') || undefined, ref: url.searchParams.get('ref') || 'a'.repeat(40), title: url.searchParams.get('path') || 'Selected context', text: 'Fixture source content' } });
    if (path === 'conversations') {
      if (method === 'POST') { const conversation = { ...body, id: 'new-' + fixture.next++, created_at: now, updated_at: now, archived: false }; fixture.conversations.unshift(conversation); fixture.messages[conversation.id] = []; return reply({ conversation }, 201); }
      return reply({ conversations: fixture.conversations.filter(c => !!c.archived === (url.searchParams.get('archived') === '1')) });
    }
    let match = /^conversations\/([^/]+)(?:\/(summary|export))?$/.exec(path);
    if (match) {
      const conversation = fixture.conversations.find(c => c.id === match[1]); if (!conversation) return reply({ code: 'not_found', error: 'Conversation missing.' }, 404);
      if (match[2] === 'export') return route.fulfill({ contentType: 'text/markdown', headers: { 'X-Hive-Owner': owner }, body: '# ' + conversation.title });
      if (match[2] === 'summary') { conversation.summary = 'A bounded summary of earlier context.'; return reply({ summary: conversation.summary }); }
      if (method === 'PATCH') Object.assign(conversation, body);
      if (method === 'DELETE') { fixture.conversations = fixture.conversations.filter(c => c.id !== conversation.id); return reply({ deleted: true }); }
      if (url.searchParams.has('before')) return reply({ conversation, messages: fixture.older || [], hasMore: false, nextBeforeId: null });
      return reply({ conversation, messages: fixture.messages[conversation.id] || [], hasMore: !!fixture.older, nextBeforeId: fixture.older ? 'alpha-first' : null });
    }
    if (/^requests\/.+\/cancel$/.test(path)) return reply({ cancelled: true });
    if (path === 'environments') {
      if (method === 'POST') { const environment = { ...body, id: 'environment-' + fixture.next++, revision: 1, createdAt: now, updatedAt: now }; fixture.environments.push(environment); return reply({ environment }, 201); }
      return reply({ environments: fixture.environmentsReady ? fixture.environments : [], ready: fixture.environmentsReady });
    }
    const environmentMatch = /^environments\/([^/]+)$/.exec(path);
    if (environmentMatch) {
      const environment = fixture.environments.find(item => item.id === environmentMatch[1]);
      if (!environment) return reply({ code: 'not_found', error: 'Environment missing.' }, 404);
      if (method === 'DELETE') { fixture.environments = fixture.environments.filter(item => item.id !== environment.id); return reply({ removed: true }); }
      if (method === 'PATCH') { if (body.expectedRevision != null && body.expectedRevision !== environment.revision) return reply({ code: 'environment_changed', error: 'The environment changed. Reload it before saving.' }, 409); Object.assign(environment, body, { revision: environment.revision + 1 }); }
      return reply({ environment });
    }
    if (path === 'runs' && method === 'GET') {
      const filter = url.searchParams.get('filter');
      const items = fixture.codingRuns.filter(run => filter === 'review' ? run.reviewReady : filter === 'active' ? run.status === 'running' : filter === 'finished' ? !run.reviewReady && run.status === 'completed' : true);
      return reply({ items: items.map(run => ({ ...run, kind: 'coding', title: run.prompt })), next: null });
    }
    const timeline = /^runs\/coding\/([^/]+)$/.exec(path);
    if (timeline && method === 'GET') {
      const run = fixture.codingRuns.find(item => item.id === timeline[1]);
      return run ? reply({ run: { ...run, kind: 'coding', title: run.prompt }, events: [], nextAfter: 0, hasMore: false }) : reply({ error: 'Task missing.' }, 404);
    }
    if (path === 'coding/inbox') {
      const filter = url.searchParams.get('filter'), before = url.searchParams.get('before');
      const rows = fixture.codingRuns.filter(run => {
        if (filter === 'review') return run.status === 'completed' && run.reviewReady;
        if (filter === 'active') return run.status === 'running';
        if (filter === 'finished') return run.status === 'published';
        return true;
      });
      const page = before ? rows.slice(1) : rows.slice(0, 1);
      return reply({ runs: page.map(run => ({ ...run, title: run.prompt, conversationTitle: fixture.conversations.find(c => c.id === run.conversationId)?.title })), next: !before && rows.length > 1 ? 'fixture-next' : null });
    }
    if (path === 'coding/runs') {
      if (method === 'POST') { const run = codingRun({ id: 'coding-' + fixture.next++, conversationId: body.conversationId, requestId: body.requestId, prompt: body.prompt, status: 'preparing', stage: 'preparing_workspace', ...(body.retryFromRunId ? { retryFromRunId: body.retryFromRunId, environment: { ...fixture.codingRuns.find(item => item.id === body.retryFromRunId)?.environment } } : body.environmentId ? { environment: { ...fixture.environments.find(item => item.id === body.environmentId), profileId: body.environmentId } } : {}) }); fixture.codingRuns.push(run); return reply({ run }, 202); }
      return reply({ runs: fixture.codingRuns.filter(run => run.conversationId === url.searchParams.get('conversationId')) });
    }
    match = /^coding\/runs\/([^/]+)(?:\/(cancel|continue|changes|checks|diff|publish))?$/.exec(path);
    if (match) {
      const run = fixture.codingRuns.find(item => item.id === match[1]); if (!run) return reply({ code: 'not_found', error: 'Task missing.' }, 404);
      if (match[2] === 'cancel') Object.assign(run, { status: 'cancelled', stage: 'cancelled', canContinue: true, finishedAt: now + 100 });
      if (match[2] === 'continue') Object.assign(run, { status: 'running', stage: 'working', prompt: body.prompt, requestId: body.requestId, revision: run.revision + 1, canContinue: false, reviewReady: false, checks: [] });
      if (match[2] === 'changes') return reply({ run, files: fixture.codingFiles[run.id] || [], checks: run.checks });
      if (match[2] === 'checks') return reply({ headSha: run.pullRequest?.headSha || 'a'.repeat(40), headChanged: false, checks: [], url: run.pullRequest?.url + '/checks' });
      if (match[2] === 'diff') {
        if (url.searchParams.get('revision') !== String(run.revision)) return reply({ code: 'coding_review_changed', error: 'This task has a newer revision. Refresh the review to see its changes.' }, 409);
        const path = url.searchParams.get('path');
        return reply({ path, operation: 'modify', binary: false, diff: fixture.codingDiffs[path] || '- before\n+ after' });
      }
      if (match[2] === 'publish') { Object.assign(run, { status: 'published', canContinue: false, pullRequest: { url: 'https://github.com/fixture/hive/pull/42', number: 42 } }); return reply({ run, pullRequest: run.pullRequest }); }
      return reply({ run });
    }
    if (path === 'usage') return reply({ day: '2026-11-24', limits: { dailyRequestLimit: 20, dailyBudgetUsd: 2 }, totals: { requests: 3, completed: 2, failed: 1, pending: 0, inputTokens: 120, outputTokens: 40, estimatedCostUsd: 0.004, unknownCostRequests: 1 }, requests: [] });
    if (path === 'briefs') { if (method === 'POST') { const message = fixture.messages[body.conversationId]?.find(m => m.id === body.messageId); const brief = { id: 'brief-' + fixture.next++, title: body.title || 'Saved brief', created_at: now, ...message }; fixture.briefs.push(brief); return reply({ brief }, 201); } return reply({ briefs: fixture.briefs }); }
    match = /^briefs\/([^/]+)(?:\/(export))?$/.exec(path);
    if (match) { const brief = fixture.briefs.find(b => b.id === match[1]); if (method === 'DELETE') { fixture.briefs = fixture.briefs.filter(b => b.id !== match[1]); return reply({ deleted: true }); } if (match[2]) return route.fulfill({ contentType: 'text/markdown', headers: { 'X-Hive-Owner': owner }, body: '# ' + brief.title }); return reply({ brief }); }
    if (path === 'patches') return reply({ patches: fixture.patches });
    if (path === 'patches/prepare') { const patch = { id: 'patch-' + fixture.next++, title: 'Reviewable change', repository: body.repository, baseSha: 'a'.repeat(40), summary: 'A small proposed change.', status: 'draft', files: [{ path: 'src/app.js', before: 'one', after: 'two', diff: '- one\n+ two' }], testPlan: ['Run the focused checks.'] }; fixture.patches.push(patch); return reply({ patch }, 201); }
    match = /^patches\/([^/]+)(?:\/(publish))?$/.exec(path);
    if (match) { const patch = fixture.patches.find(p => p.id === match[1]); if (match[2]) { patch.status = 'published'; patch.url = 'https://github.com/fixture/hive/pull/42'; return reply({ url: patch.url, number: 42 }); } return reply({ patch }); }
    if (path === 'tasks') { if (method === 'POST') { const task = { ...body, id: 'task-' + fixture.next++, enabled: false }; fixture.tasks.push(task); return reply({ task }, 201); } if (method === 'PATCH') { const task = fixture.tasks.find(t => t.id === body.id); Object.assign(task, body); return reply({ task }); } return reply({ tasks: fixture.tasks, autonomous: fixture.scheduling }); }
    if (/^tasks\/.+\/runs$/.test(path)) return reply({ runs: [{ id: 'run-fixture', status: 'completed', started_at: now, finished_at: now + 100, result: 'A scheduled result with evidence.', sources: [source], request_id: 'request-fixture' }] });
    if (/^tasks\/.+\/run$/.test(path)) return reply({ run: { status: 'completed' } });
    if (path === 'stop') { fixture.tasks.forEach(t => { t.enabled = false; }); return reply({ stopped: true }); }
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
async function selectRepository(t, repository) {
  await t.page.locator('#composer-options').click();
  const context = t.page.getByRole('dialog', { name: 'Conversation context', exact: true });
  await context.locator('#repository').selectOption(repository);
  await context.locator('[data-close]').click();
}
async function confirmCodingTask(t) {
  const context = t.page.getByRole('dialog', { name: 'Conversation context', exact: true });
  if (!await context.isVisible()) await t.page.getByRole('button', { name: 'Review task', exact: true }).click();
  await context.locator('#start-coding').click();
}
async function eventually(check) { let last; for (let i = 0; i < 60; i++) { try { check(); return; } catch (error) { last = error; await new Promise(resolve => setTimeout(resolve, 20)); } } throw last; }
async function emit(page, event, data) { await page.evaluate(({ event, data }) => window.__hiveEmit(event, data), { event, data }); }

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

test('Hive asks for approximate location only for an explicit live weather turn', async () => {
  const fixture = defaultFixture();
  fixture.messages.alpha[0].prompt = 'What is the weather today?';
  fixture.messages.alpha[0].answer = 'Which town or postcode should I use?';
  const t = await open({ native: true, mobile: true, width: 390, conversation: 'alpha', fixture });
  try {
    const { page } = t;
    await fixtureLocation(page);
    const send = page.getByRole('button', { name: 'Send', exact: true });
    const prompt = page.locator('#prompt');
    await prompt.fill('My current location');
    await send.click();
    await page.getByText('Requesting your approximate location…').waitFor();
    assert.equal(await send.isDisabled(), true);
    assert.equal(await page.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.deepEqual(await page.evaluate(() => window.__hiveLocation.options), { enableHighAccuracy: false, maximumAge: 0, timeout: 7000 });
    await page.evaluate(() => window.__hiveLocation.grant());
    await page.waitForFunction(() => window.__hiveStream.requests.length === 1);
    const body = await page.evaluate(() => window.__hiveStream.request);
    assert.equal(body.prompt, 'My current location');
    assert.equal(body.previousMessageId, 'alpha-first');
    assert.deepEqual(body.weatherLocation, { latitude: 52.84, longitude: 1.38 });
    assert.deepEqual(body.context, []);
    await emit(page, 'done', { message: { answer: 'The forecast is dry this afternoon.' } });

    await prompt.fill('What is the weather near me now?');
    await send.click();
    await page.waitForFunction(() => window.__hiveLocation.calls === 2);
    await page.evaluate(() => window.__hiveLocation.deny());
    await page.waitForFunction(() => window.__hiveStream.requests.length === 2);
    assert.equal(await page.evaluate(() => 'weatherLocation' in window.__hiveStream.request), false);
    await emit(page, 'done', { message: { answer: 'Enter a town or postcode.' } });

    await prompt.fill('Do not use my current location for this weather question.');
    await send.click();
    await page.waitForFunction(() => window.__hiveStream.requests.length === 3);
    assert.equal(await page.evaluate(() => window.__hiveLocation.calls), 2);
    assert.equal(await page.evaluate(() => 'weatherLocation' in window.__hiveStream.request), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Hive discards a late weather location after switching conversations', async () => {
  const t = await open({ native: true, mobile: true, width: 390, conversation: 'alpha' });
  try {
    const { page } = t;
    await fixtureLocation(page);
    const prompt = 'What is the weather around my current location?';
    await page.locator('#prompt').fill(prompt);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForFunction(() => window.__hiveLocation.calls === 1);
    await page.evaluate(() => window.fixtureHiveNav.go('/hive/#conversations=beta'));
    await page.getByRole('heading', { name: 'Beta planning' }).waitFor();
    await page.evaluate(() => window.__hiveLocation.grant());
    assert.equal(await page.evaluate(() => window.__hiveStream.requests.length), 0);
    await page.evaluate(() => window.fixtureHiveNav.go('/hive/#conversations=alpha'));
    await page.waitForFunction(prompt => document.querySelector('#prompt').value === prompt, prompt);
    assert.equal(await page.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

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
    const options = page.getByRole('dialog', { name: 'Conversation context', exact: true });
    await options.waitFor();
    await expectLens(page, options, 'sheet');
    await page.emulateMedia({ contrast: 'more' });
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-refractor'));
    assert.equal(await backdrop(options), 'none');
    assert.equal(await lensLayers.count(), 0);
    await options.getByRole('button', { name: 'Close conversation context' }).click();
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
  const run = codingRun({ status: 'completed', reviewReady: true });
  const fixture = developerFixture({ codingRuns: [run], environments: [cloudEnvironment()], briefs: [{ id: 'research-notes', title: 'Research notes', answer: 'A saved research answer.', sources: [source], created_at: now }] });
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

    for (const [name, content] of [['inbox', '#inbox-list'], ['environments', '.environment-card'], ['briefs', '.record-open'], ['settings', '.settings-section']]) {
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

test('mobile Hive keeps the draft and exposes history, tasks and environment actions through tools', async () => {
  const environments = [cloudEnvironment()], run = codingRun({ status: 'completed', reviewReady: true });
  const t = await open({ native: true, shellLayout: true, wallpaper: true, width: 390, height: 844,
    mobile: true, fixture: developerFixture({ codingRuns: [run], environments }) });
  try {
    const { page } = t;
    await page.locator('#prompt').fill('Keep my draft while I look at tasks');
    await page.getByRole('button', { name: 'Find a conversation', exact: true }).click();
    const history = page.getByRole('dialog', { name: 'Conversations', exact: true });
    await history.getByRole('button', { name: /Repository task/ }).waitFor();
    await history.getByRole('button', { name: 'Close conversations' }).click();
    await history.waitFor({ state: 'hidden' });
    const tasks = await openNativeTool(t, 'inbox');
    await tasks.getByText(run.prompt, { exact: true }).waitFor();
    await tasks.getByLabel('Status').selectOption('active');
    await eventually(() => assert.ok(t.fixture.requests.some(call => call.path === 'runs' && new URLSearchParams(call.search).get('filter') === 'active')));
    await closeTool(tasks);
    const cloud = await openNativeTool(t, 'environments');
    await cloud.getByRole('button', { name: 'Edit Hive development' }).click();
    await cloud.getByRole('button', { name: 'Archive', exact: true }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm action' });
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    assert.equal(t.fixture.requests.some(request => request.method === 'DELETE' && request.path.startsWith('environments/')), false);
    await cloud.getByRole('button', { name: 'Duplicate', exact: true }).click();
    assert.equal(await cloud.locator('#environment-name').inputValue(), 'Hive development copy');
    await closeTool(cloud);
    assert.equal(await page.locator('#prompt').inputValue(), 'Keep my draft while I look at tasks');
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
      assert.ok((await composer.boundingBox()).height <= 56);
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

test('the mobile native shell keeps Hive scrollable above the dock during a coding task', async () => {
  const run = codingRun({ status: 'preparing', stage: 'preparing_workspace', activity: [],
    summary: Array.from({ length: 22 }, (_, i) => `Workspace preparation update ${i + 1}.`).join('\n\n') });
  const briefs = Array.from({ length: 25 }, (_, i) => ({ id: 'brief-' + i, title: 'Saved brief ' + i, created_at: now }));
  const t = await open({ native: true, shellLayout: true, width: 390, height: 750, mobile: true, conversation: 'repo', fixture: developerFixture({ codingRuns: [run], briefs }) });
  try {
    const { page } = t;
    await page.locator('.coding-run[open]').waitFor();
    const composer = page.locator('#composer'), messages = page.locator('#messages');
    const dock = page.getByRole('navigation', { name: 'Dock' });
    const dockTop = (await dock.boundingBox()).y;
    const { y, height } = await composer.boundingBox();
    assert.ok(y + height < dockTop, `composer bottom ${y + height} overlaps dock top ${dockTop}`);
    const available = await messages.evaluate(el => el.scrollHeight - el.clientHeight);
    assert.ok(available > 200, 'the long task must create a scrollable conversation');
    await messages.evaluate(el => { el.scrollTop = 0; });
    if (process.env.WEB_UI_BROWSER === 'webkit') {
      await messages.focus();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
    } else {
      const feed = await messages.boundingBox();
      await page.mouse.move(feed.x + feed.width / 2, feed.y + feed.height / 2);
      await page.mouse.wheel(0, 160);
    }
    await page.waitForFunction(() => document.getElementById('messages').scrollTop > 50);
    assert.equal(await page.evaluate(() => scrollY), 0);
    // Native keyboard and wheel scrolling can finish after Playwright returns.
    // Compare the refresh against a settled reader position.
    const readingPosition = await messages.evaluate(async el => {
      let previous = el.scrollTop, still = 0;
      for (let frame = 0; frame < 60; frame++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        const current = el.scrollTop;
        still = current === previous ? still + 1 : 0;
        if (still === 5) return current;
        previous = current;
      }
      throw Error("The native scroll did not settle.");
    });
    run.summary += '\n\nWorkspace progress was refreshed.';
    await messages.getByText('Workspace progress was refreshed.').waitFor();
    assert.ok(Math.abs(await messages.evaluate(el => el.scrollTop) - readingPosition) <= 2, 'task refresh must preserve the scroll position');

    await page.locator('#prompt').fill('Keep this draft');
    await page.evaluate(() => resizeHiveViewport(420, 18));
    await page.waitForFunction(() => document.getElementById('composer').getBoundingClientRect().bottom <= 438);
    assert.equal(await dock.isVisible(), false);
    await page.locator('#prompt').blur();
    await page.evaluate(() => resizeHiveViewport(innerHeight));
    await dock.waitFor();
    const briefsSheet = await openNativeTool(t, 'briefs');
    const lastBrief = briefsSheet.getByRole('button', { name: /Saved brief 24/ });
    await lastBrief.scrollIntoViewIfNeeded();
    assert.ok(await lastBrief.evaluate(row => {
      const box = row.getBoundingClientRect(), sheet = row.closest('dialog').getBoundingClientRect();
      return box.bottom <= sheet.bottom && box.top >= sheet.top;
    }), 'the last saved brief is reachable');
    await closeTool(briefsSheet);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

for (const [width, theme] of [[320, 'dark'], [1440, 'light']]) test('native Hive keeps one conversation surface and restores legacy tool links at ' + width + 'px', async () => {
  const run = codingRun({ status: 'completed', reviewReady: true });
  const fixture = developerFixture({ codingRuns: [run], environments: [cloudEnvironment()], briefs: [{ id: 'research-notes', title: 'Research notes', answer: 'A saved research answer.', sources: [source], created_at: now }] });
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
    for (const [route, panel] of [['tasks', 'inbox'], ['environments', 'environments'], ['briefs', 'briefs'], ['settings', 'settings']]) {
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
    const context = page.getByRole('dialog', { name: 'Conversation context' });
    assert.equal(await context.locator('#mode:visible, #mode-choices:visible, #intent-ask:visible, #intent-code:visible').count(), 0);
    await closeTool(context);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) test('mobile-first layout fits ' + width + 'px in ' + theme + ' appearance', async () => {
  const t = await open({ width, theme, height: 844, mobile: width < 721 });
  try {
    await t.screenshot('hive-' + width + '-' + theme);
    assert.equal(await t.page.locator('#upgrade-storage').isVisible(), false);
    assert.match(await t.page.locator('#connection-label').textContent(), /Ready/);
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
    await openPanel(t, 'settings');
    await t.page.waitForFunction(() => document.getElementById('model-help').textContent.includes('available to your project'));
    t.fixture.provider = { setupAvailable: false, lastErrorCode: 'provider_encryption_invalid', error: 'HIVE_ENCRYPTION_KEY must be Base64 encoding of exactly 32 bytes.' };
    await t.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await t.page.waitForFunction(() => document.getElementById('provider-health').textContent.includes('Base64 encoding of exactly 32 bytes'));
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('setup runs only when storage requires it, then removes the upgrade action', async () => {
  const t = await open({ fixture: { ready: false } }); try { assert.equal(await t.page.locator('#upgrade-storage').isVisible(), true); await t.page.locator('#upgrade-storage').click(); await t.page.locator('#setup-banner').waitFor({ state: 'hidden' }); assert.equal(t.fixture.requests.filter(r => r.path === 'setup').length, 1); assert.deepEqual(t.errors, []); } finally { await t.close(); }
});

test('Hive opens a conversation while the secondary workspace requests are pending', async () => {
  let releaseRepositories;
  const gate = new Promise(resolve => { releaseRepositories = resolve; });
  const overrides = new Map([['GET repositories', async ({ reply }) => {
    await gate; return reply({ repositories: [{ full_name: 'fixture/hive' }] });
  }]]);
  const t = await open({ fixture: { overrides } });
  try {
    await eventually(() => assert.ok(t.fixture.requests.some(call => call.path === 'repositories')));
    await openThread(t, 'Alpha research');
    await t.page.locator('#prompt').fill('Work while repositories load');
    assert.equal(await t.page.locator('#send').isEnabled(), true);
  } finally { releaseRepositories(); await t.close(); }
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

test('conversation search includes repositories and mode while archive navigation ignores stale results', async () => {
  const t = await open({ fixture: developerFixture() });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const task = t.fixture.conversations[0];
  try {
    await t.page.locator('#conversation-search').fill('developer fixture/hive');
    await t.page.locator('#conversation-list').getByRole('button', { name: /Repository task/ }).waitFor();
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
    await t.page.locator('#conversation-list').getByRole('button', { name: /Repository task/ }).waitFor();
    assert.doesNotMatch(await t.page.locator('#conversation-list').textContent(), /Stale archive/);
  } finally { release(); await t.close(); }
});

test('live replies keep their text node, respect reading position and format once completed', async () => {
  const t = await open({ width: 390, height: 720, mobile: true });
  try {
    await openThread(t, 'Alpha research');
    await t.page.locator('#prompt').fill('A long response');
    await t.page.locator('#send').click();
    await t.page.waitForFunction(() => !!window.__hiveStream.request);
    await emit(t.page, 'delta', { text: 'A long response line.\n'.repeat(80) });
    await t.page.waitForFunction(() => document.querySelector('.streaming-text')?.textContent.length > 1000);
    await t.page.locator('.streaming-text').evaluate(el => { window.__firstStreamNode = el.firstChild; });
    await t.page.locator('#messages').evaluate(el => { el.scrollTop = 0; });
    await t.page.getByRole('button', { name: 'Jump to latest' }).waitFor();
    await emit(t.page, 'delta', { text: 'Another update.' });
    await t.page.waitForFunction(() => document.querySelector('.streaming-text')?.textContent.endsWith('Another update.'));
    assert.equal(await t.page.locator('.streaming-text').evaluate(el => el.firstChild === window.__firstStreamNode), true);
    assert.equal(await t.page.locator('#messages').evaluate(el => el.scrollTop), 0);
    await t.page.getByRole('button', { name: 'Jump to latest' }).click();
    assert.ok(await t.page.locator('#messages').evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop < 3));
    await emit(t.page, 'done', { message: { answer: '**Formatted** answer.', status: 'completed', sources: [] } });
    await t.page.getByText('Formatted', { exact: true }).waitFor();
    assert.equal(await t.page.locator('.streaming-text').count(), 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('stream identity stays with the outgoing conversation after switching threads', async () => {
  const t = await open(); try {
    await openThread(t, 'Alpha research'); await t.page.locator('#prompt').fill('A new alpha question'); await t.page.locator('#send').click(); await t.page.waitForFunction(() => !!window.__hiveStream.request);
    const request = await t.page.evaluate(() => window.__hiveStream.request); assert.equal(request.conversationId, 'alpha');
    await emit(t.page, 'meta', { conversationId: 'alpha', messageId: 'stream-alpha', requestId: request.requestId }); await emit(t.page, 'delta', { text: 'Private alpha answer ' });
    await openThread(t, 'Beta planning'); await emit(t.page, 'delta', { text: 'arrives after the switch.' }); await emit(t.page, 'source', { source }); await emit(t.page, 'done', { message: { id: 'stream-alpha', answer: 'Private alpha answer arrives after the switch.', status: 'completed', sources: [source] } });
    await t.page.locator('#stop-response').waitFor({ state: 'hidden' }); assert.doesNotMatch(await t.page.locator('#messages').textContent(), /Private alpha/); assert.match(await t.page.locator('#messages').textContent(), /Only beta content/);
    const headers = await t.page.evaluate(() => window.__hiveStream.requests[0].headers); assert.equal(headers['X-Hive-Owner'], 'owner-a'); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Stop preserves partial text and sends cancellation; Retry never silently dispatches', async () => {
  const t = await open(); try {
    await openThread(t, 'Alpha research'); await t.page.locator('#prompt').fill('Start an answer'); await t.page.locator('#send').click(); await t.page.waitForFunction(() => !!window.__hiveStream.request); await emit(t.page, 'delta', { text: 'Keep this partial answer.' }); await t.page.locator('#stop-response').click();
    await t.page.locator('#stop-response').waitFor({ state: 'hidden' }); assert.match(await t.page.locator('#messages').textContent(), /Keep this partial answer/); assert.match(await t.page.locator('#messages').textContent(), /Stopped/);
    await eventually(() => assert.equal(t.fixture.requests.filter(r => /requests\/.+\/cancel/.test(r.path)).length, 1)); await t.page.getByRole('button', { name: 'Retry', exact: true }).click(); assert.equal(await t.page.locator('#prompt').inputValue(), 'Start an answer'); assert.equal(await t.page.evaluate(() => window.__hiveStream.requests.length), 1); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('an interrupted response checks the saved turn without resending or discarding a new draft', async () => {
  const t = await open({ native: true, width: 390, mobile: true, conversation: 'alpha' });
  try {
    const { page, fixture } = t;
    const prompt = page.locator('#prompt'), messages = page.locator('#messages');
    const check = page.getByRole('button', { name: 'Check saved result' });
    const question = 'What can you access now?', partial = 'Here is what I can access.';
    await prompt.fill(question);
    await page.locator('#send').click();
    await page.waitForFunction(() => !!window.__hiveStream.request);
    const id = await page.evaluate(() => window.__hiveStream.request.requestId);
    await emit(page, 'delta', { text: partial });
    await page.getByText(partial, { exact: true }).waitFor();
    await page.evaluate(() => window.__hiveStream.controller.error(new TypeError('Load failed')));
    await check.waitFor();
    assert.match(await messages.textContent(), /Check the saved result before trying again/);
    assert.doesNotMatch(await messages.textContent(), /Load failed/);
    assert.equal(await prompt.inputValue(), '');
    await prompt.fill('My next question');

    const refreshCount = () => fixture.requests.filter(r => r.path === 'conversations/alpha' && r.method === 'GET').length;
    const refresh = async () => {
      const before = refreshCount();
      await check.click();
      await eventually(() => assert.ok(refreshCount() > before));
      await page.locator('#messages[aria-busy=true]').waitFor({ state: 'detached' });
      assert.match(await messages.textContent(), /Here is what I can access/);
      assert.equal(await prompt.inputValue(), 'My next question');
    };
    await refresh();
    const saved = { id, prompt: question, answer: '', status: 'running' };
    fixture.messages.alpha.push(saved);
    await refresh();

    Object.assign(saved, { answer: 'The saved response is complete.', status: 'completed' });
    await check.click();
    await page.getByText('The saved response is complete.', { exact: true }).waitFor();
    assert.equal(await check.count(), 0);
    assert.equal(await prompt.inputValue(), 'My next question');
    assert.equal(await page.evaluate(() => window.__hiveStream.requests.length), 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('one Hive conversation routes each message independently and shares private context only for its selected turn', async () => {
  const t = await open({ native: true, width: 390, mobile: true, conversation: 'alpha' });
  try {
    const { page } = t;
    await page.getByRole('heading', { name: 'Alpha research' }).waitFor();
    const turns = [
      ['Research the evidence on ocean temperatures with sources.', 'research'],
      ['Can you explain how the parser in this repository works?', 'developer'],
      ['How was my heart rate on my last ride?', 'fitness'],
      ['How was my cadence on my last ride?', 'fitness'],
      ['Plan my calendar for Wednesday.', 'tasks'],
      ['What music would suit a picnic?', 'personal'],
    ];
    for (const [i, [prompt, mode]] of turns.entries()) {
      await page.locator('#prompt').fill(prompt);
      if (i === 1) await selectRepository(t, 'fixture/hive');
      if (i === 2) {
        await page.locator('#composer-options').click();
        const context = page.getByRole('dialog', { name: 'Conversation context' });
        await context.locator('#fitness-consent').check();
        await closeTool(context);
      }
      await page.locator('#send').click();
      await page.waitForFunction(n => window.__hiveStream.requests.length === n, i + 1);
      const body = await page.evaluate(() => window.__hiveStream.request);
      assert.equal(body.conversationId, 'alpha');
      assert.equal(body.mode, mode);
      assert.equal(body.prompt, prompt);
      assert.equal(body.repository || null, i === 1 ? 'fixture/hive' : null);
      assert.equal(!!body.includeFitness, i === 2);
      assert.equal(!!body.webSearch, i === 0);
      await emit(page, 'meta', { conversationId: 'alpha', messageId: 'turn-' + i, requestId: body.requestId });
      await emit(page, 'done', { message: { id: 'turn-' + i, mode, answer: 'Sample answer ' + i, status: 'completed' } });
      await page.locator('#stop-response').waitFor({ state: 'hidden' });
    }
    assert.equal(t.fixture.requests.filter(r => r.method === 'POST' && r.path === 'conversations').length, 0);
    assert.equal(t.fixture.requests.filter(r => r.method === 'POST' && /^(coding|tasks|actions|project-briefs\/confirm)/.test(r.path)).length, 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

const routeRepo = 'fixture/route-planner', otherRouteRepo = 'club/route-planner';
const repoResolution = (repository, evidence = 'full-name') => ({
  status: 'found', repository, evidence, candidates: [], requested: [],
});
function discoveryFixture(resolveScope) {
  return { overrides: new Map([
    ['GET repositories', ({ reply }) => reply({ connected: true, repositories: [routeRepo, otherRouteRepo].map(full_name => ({ full_name, private: true })) })],
    ['POST context/resolve', resolveScope],
  ]) };
}

test('Hive discovers a named repository in the current conversation and waits for explicit task approval', async () => {
  const t = await open({ native: true, width: 390, height: 844, mobile: true, conversation: 'alpha',
    fixture: discoveryFixture(({ reply }) => reply({ resolution: repoResolution(routeRepo) })) });
  try {
    const { page, fixture } = t, prompt = 'Fix the elevation calculation in the fixture/route-planner repository.';
    await page.locator('#prompt').fill(prompt);
    await page.getByRole('button', { name: 'Review task', exact: true }).click();
    const review = page.getByRole('dialog', { name: 'Conversation context' });
    await review.locator('#repository-discovery').getByText(new RegExp(routeRepo)).waitFor();
    const lookups = fixture.requests.filter(r => r.path === 'context/resolve');
    assert.ok(lookups.length > 0);
    for (const lookup of lookups) {
      assert.equal(lookup.method, 'POST');
      assert.equal(lookup.headers['x-hive-owner'], fixture.owner);
      assert.equal(lookup.headers['x-inflite'], '1');
      assert.equal(lookup.body.prompt, prompt);
      assert.equal(lookup.body.conversationId, 'alpha');
    }
    const runs = () => fixture.requests.filter(r => r.method === 'POST' && r.path === 'coding/runs');
    assert.equal(runs().length, 0);
    assert.equal(await page.evaluate(() => window.__hiveStream.requests.length), 0);
    await t.screenshot('hive-discovered-repository');
    await review.locator('#start-coding').click();
    await eventually(() => assert.equal(runs().length, 1));
    assert.equal(runs()[0].body.repository, routeRepo);
    assert.equal(runs()[0].body.prompt, prompt);
    assert.equal(runs()[0].body.conversationId, 'alpha');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Hive asks which repository to use when two names match and choosing a candidate starts no work', async () => {
  const t = await open({ native: true, mobile: true, width: 320, fixture: discoveryFixture(({ reply, body }) =>
    reply({ resolution: body.repository ? repoResolution(body.repository, 'selection') :
      { status: 'ambiguous', repository: null, evidence: null, candidates: [routeRepo, otherRouteRepo], requested: ['route-planner'] } })) });
  try {
    const { page, fixture } = t;
    await page.locator('#prompt').fill('Update the README in the route-planner repository.');
    await page.getByRole('button', { name: 'Review task', exact: true }).click();
    const review = page.getByRole('dialog', { name: 'Conversation context' }), discovery = review.locator('#repository-discovery');
    const choice = discovery.getByRole('button', { name: new RegExp(otherRouteRepo) });
    await choice.waitFor();
    assert.equal(await discovery.getByRole('button').count(), 2);
    assert.equal(await review.locator('#start-coding').isDisabled(), true);
    assert.equal(await review.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    await choice.click();
    await page.waitForFunction(() => !document.querySelector('#start-coding').disabled);
    assert.equal(fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 0);
    await review.locator('#start-coding').click();
    await eventually(() => assert.equal(fixture.requests.find(r => r.path === 'coding/runs' && r.method === 'POST')?.body.repository, otherRouteRepo));
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('a late repository lookup cannot replace a newer review or authorize a coding run', async () => {
  let release, finish, waiting = false;
  const gate = new Promise(resolve => { release = resolve; });
  const oldRequestFinished = new Promise(resolve => { finish = resolve; });
  const oldPrompt = 'Fix the elevation calculation in the fixture/route-planner repository.';
  const newPrompt = 'Fix the elevation calculation in the club/route-planner repository.';
  const t = await open({ native: true, mobile: true, width: 390, fixture: discoveryFixture(async ({ reply, body }) => {
    if (body.prompt === oldPrompt) {
      waiting = true;
      await gate;
      try { return await reply({ resolution: repoResolution(routeRepo) }); } finally { finish(); }
    }
    return reply({ resolution: repoResolution(otherRouteRepo) });
  }) });
  try {
    const { page, fixture } = t;
    const review = page.getByRole('dialog', { name: 'Conversation context' });
    await page.locator('#prompt').fill(oldPrompt);
    await page.getByRole('button', { name: 'Review task', exact: true }).click();
    await eventually(() => assert.equal(waiting, true));
    assert.equal(await review.locator('#start-coding').isDisabled(), true);
    await closeTool(review);
    await page.locator('#prompt').fill(newPrompt);
    await page.getByRole('button', { name: 'Review task', exact: true }).click();
    await review.locator('#repository-discovery').getByText(new RegExp(otherRouteRepo)).waitFor();
    release();
    await oldRequestFinished;
    assert.match(await review.locator('#repository-discovery-status').textContent(), new RegExp(otherRouteRepo));
    assert.equal(fixture.requests.some(r => r.path === 'coding/runs' && r.method === 'POST'), false);
    await review.locator('#start-coding').click();
    await eventually(() => {
      const runs = fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST');
      assert.equal(runs.length, 1);
      assert.equal(runs[0].body.repository, otherRouteRepo);
      assert.equal(runs[0].body.prompt, newPrompt);
    });
    assert.deepEqual(t.errors, []);
  } finally { release(); await t.close(); }
});

test('a conversation linked to a repository rejects a conflicting discovery and can review a corrected prompt', async () => {
  const conflicting = 'Fix the elevation calculation in the club/route-planner repository.';
  const corrected = 'Fix the elevation calculation in the fixture/route-planner repository.';
  const fixtureData = discoveryFixture(({ reply, body }) => reply({ resolution: body.prompt === conflicting
    ? { status: 'ambiguous', repository: null, evidence: 'binding-conflict', candidates: [routeRepo, otherRouteRepo], requested: [otherRouteRepo] }
    : repoResolution(routeRepo, 'binding') }));
  fixtureData.conversations = [{ id: 'bound', title: 'Pinned work', mode: 'developer', repository: routeRepo, created_at: now }];
  fixtureData.messages = { bound: [] };
  const t = await open({ native: true, mobile: true, width: 390, conversation: 'bound', fixture: fixtureData });
  try {
    const { page, fixture } = t, review = page.getByRole('dialog', { name: 'Conversation context' });
    await page.locator('#prompt').fill(conflicting);
    await page.getByRole('button', { name: 'Review task', exact: true }).click();
    await review.locator('#repository-discovery-status').getByText(new RegExp(routeRepo)).waitFor();
    assert.equal(await review.locator('#repository-discovery button').count(), 0);
    assert.equal(await review.locator('#repository').isDisabled(), true);
    assert.equal(await review.locator('#repository').inputValue(), routeRepo);
    assert.equal(await review.locator('#start-coding').isDisabled(), true);
    await closeTool(review);
    await page.locator('#prompt').fill(corrected);
    await page.getByRole('button', { name: 'Review task', exact: true }).click();
    await review.locator('#repository-discovery-status').getByText(/Found repository/).waitFor();
    const runs = () => fixture.requests.filter(r => r.method === 'POST' && r.path === 'coding/runs');
    assert.equal(runs().length, 0);
    await review.locator('#start-coding').click();
    await eventually(() => assert.equal(runs().length, 1));
    assert.equal(runs()[0].body.conversationId, 'bound');
    assert.equal(runs()[0].body.repository, routeRepo);
    assert.equal(runs()[0].body.prompt, corrected);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('a prompt naming multiple repositories must be narrowed before a task can start', async () => {
  const t = await open({ native: true, mobile: true, width: 320, fixture: discoveryFixture(({ reply }) =>
    reply({ resolution: { status: 'ambiguous', repository: null, evidence: 'full-name', candidates: [routeRepo, otherRouteRepo], requested: [routeRepo, otherRouteRepo] } })) });
  try {
    const { page, fixture } = t;
    await page.locator('#prompt').fill('Fix the README in fixture/route-planner and club/route-planner.');
    await page.getByRole('button', { name: 'Review task', exact: true }).click();
    const review = page.getByRole('dialog', { name: 'Conversation context' });
    await review.locator('#repository-discovery-status').getByText(/name one repository/i).waitFor();
    assert.equal(await review.locator('#repository-discovery button').count(), 0);
    assert.equal(await review.locator('#start-coding').isDisabled(), true);
    assert.equal(fixture.requests.some(r => r.path === 'coding/runs' && r.method === 'POST'), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('repository lookup failure and an unverified repository keep the task waiting for review', async () => {
  let attempts = 0;
  const t = await open({ native: true, mobile: true, width: 390, conversation: 'alpha', fixture: discoveryFixture(({ reply }) => {
    if (++attempts === 1) return reply({ code: 'github_access_or_rate_limit', error: 'Repository access needs attention.' }, 403);
    return reply({ resolution: { status: 'missing', repository: null, evidence: 'full-name', candidates: [], requested: [routeRepo] } });
  }) });
  try {
    const { page, fixture } = t;
    await page.locator('#prompt').fill('Fix the elevation calculation in the fixture/route-planner repository.');
    await page.getByRole('button', { name: 'Review task', exact: true }).click();
    const review = page.getByRole('dialog', { name: 'Conversation context' });
    await review.getByRole('button', { name: 'Try again' }).waitFor();
    assert.equal(await review.locator('#start-coding').isDisabled(), true);
    await review.getByRole('button', { name: 'Try again' }).click();
    await review.locator('#repository-discovery-status').getByText(/verify the repository/i).waitFor();
    assert.equal(await review.locator('#start-coding').isDisabled(), true);
    assert.equal(attempts, 2);
    assert.equal(fixture.requests.some(r => r.path === 'coding/runs' && r.method === 'POST'), false);
    assert.equal(await page.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Hive identifies which repository and named private source were used in distinct conversation turns', async () => {
  const t = await open({ native: true, mobile: true, width: 390, conversation: 'alpha' });
  try {
    const { page, fixture } = t;
    const noteUrl = 'https://inflite.ai/notes/#item=' + 'a'.repeat(32);
    const turns = [
      { prompt: 'Why is the elevation gain rounded in the route-planner repository?', mode: 'developer', label: 'Repository · ' + routeRepo, message: { repository: routeRepo } },
      { prompt: 'Summarize my note titled Launch plan.', label: 'Notes · Launch plan', message: { context: [{ kind: 'app_source', app: 'notes', title: 'Launch plan' }], sources: [{ title: 'Launch plan', url: noteUrl }] } },
    ];
    for (const [i, turn] of turns.entries()) {
      await page.locator('#prompt').fill(turn.prompt);
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await page.waitForFunction(n => window.__hiveStream.requests.length === n, i + 1);
      const body = await page.evaluate(() => window.__hiveStream.request);
      assert.equal(body.conversationId, 'alpha');
      assert.equal(body.prompt, turn.prompt);
      if (turn.mode) assert.equal(body.mode, turn.mode);
      assert.equal(!!body.repository, false);
      assert.deepEqual(body.context, []);
      assert.equal(!!body.includeFitness, false);
      await emit(page, 'meta', { conversationId: 'alpha', messageId: 'scoped-' + i, requestId: body.requestId });
      await emit(page, 'done', { message: { id: 'scoped-' + i, status: 'completed', answer: 'Here is the answer.', ...turn.message } });
      const answer = page.locator('#messages .turn').last();
      await answer.locator('[aria-label="Context used for this response"]').getByText(turn.label, { exact: true }).waitFor();
      assert.equal(await answer.locator('.context-chip').count(), 1);
      if (i === 1) assert.equal(await answer.getByRole('link', { name: /Launch plan/ }).getAttribute('href'), noteUrl);
    }
    assert.equal(fixture.requests.some(r => r.method === 'POST' && /^(coding|tasks|actions)\//.test(r.path)), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('automatic conversation sources link through the shell and reuse can be declined for one message', async () => {
  const t = await open({ conversation: 'alpha', native: true, width: 390, height: 844, mobile: true });
  const { page } = t;
  try {
    await page.locator('#prompt').fill('Based on that, what is worth planning for?');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForFunction(() => window.__hiveStream.requests.length === 1);
    const used = { kind: 'conversation_context', domain: 'weather', conversationId: 'beta', messageId: 'beta-first', title: 'Weekend forecast', url: '/hive/#conversations=beta', revision: now, automatic: true };
    await emit(page, 'done', { message: { status: 'completed', answer: 'Here is what the forecast said.', context: [used, { ...used, title: 'Other origin', url: 'https://example.org/hive/#conversations=beta' }] } });
    await page.getByText('Context used', { exact: true }).click();
    const sourceLink = page.getByRole('link', { name: /Weekend forecast/ });
    assert.equal(await sourceLink.getAttribute('href'), '/hive/#conversations=beta');
    assert.equal(await page.getByRole('link', { name: /Other origin/ }).count(), 0);
    await t.screenshot('hive-context-used');
    await page.getByRole('button', { name: 'Conversation context', exact: true }).click();
    await page.getByRole('checkbox', { name: 'Use matching conversations' }).uncheck();
    await page.getByRole('button', { name: 'Close conversation context' }).click();
    await page.getByRole('button', { name: 'Conversation context, reuse off' }).waitFor();
    await page.locator('#prompt').fill('Could you suggest a different approach?');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForFunction(() => window.__hiveStream.requests.length === 2);
    assert.equal(await page.evaluate(() => window.__hiveStream.request.allowConversationContext), false);
    await emit(page, 'done', { message: { status: 'completed', answer: 'Here is another approach.' } });
    await page.getByRole('button', { name: 'Conversation context', exact: true }).waitFor();
    await sourceLink.click();
    await page.getByText('Only beta content belongs here.', { exact: true }).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('conversation snapshot resumes background work and applies its saved answer in place', async () => {
  let finished = false;
  const conversation = { id: 'alpha', title: 'Alpha research', mode: 'personal' };
  const run = { id: 'run-alpha', kind: 'background', title: 'Find Sunday window', status: 'running', revision: 1, active: true };
  const runEntry = next => ({ kind: 'background', id: run.id, createdAt: now, run: next });
  const { page, fixture, errors, close } = await open({
    conversation: 'alpha', native: true,
    fixture: { threadHealth: { ready: true }, overrides: new Map([['GET conversations/alpha/thread', ({ url, reply }) => {
      if (!url.searchParams.has('after')) return reply({ version: 1, conversation, entries: [runEntry(run)], cursor: 'saved-cursor', hasEarlier: false });
      if (!finished) return reply({ version: 1, changes: [], cursor: 'saved-cursor', hasMore: false });
      const updated = runEntry({ ...run, revision: 2, status: 'completed', active: false });
      const message = { id: 'saved-answer', prompt: 'Find Sunday window', answer: 'Sunday looks drier.', status: 'completed', created_at: now, updated_at: now };
      return reply({ version: 1, cursor: 'finished-cursor', hasMore: false, changes: [
        { kind: 'background', id: run.id, operation: 'upsert', entry: updated },
        { kind: 'answer', id: message.id, operation: 'upsert', entry: { kind: 'answer', id: message.id, message } },
      ] });
    }]]) },
  });
  try {
    await page.getByRole('button', { name: 'Find Sunday window Working' }).waitFor();
    finished = true;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByText('Sunday looks drier.', { exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Find Sunday window Completed' }).waitFor();
    assert.equal(await page.locator('#thread-runs button').count(), 1);
    assert.equal(fixture.requests.some(request => request.path === 'conversations/alpha/thread' && request.search === '?after=saved-cursor'), true);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('saved history retains safe formatting, sources, pagination and explicit briefs', async () => {
  const t = await open({ fixture: { older: [{ id: 'older-first', prompt: 'Older question', answer: 'Older answer', status: 'completed', sources: [], context: [] }] } }); try {
    t.fixture.messages.alpha[0].answer += '\n\n<script>window.__injected=true</script>\n\n[unsafe](javascript:alert(1))'; await openThread(t, 'Alpha research');
    await t.page.locator('#load-older-messages').click(); await t.page.locator('#older-history').waitFor({ state: 'hidden' }); assert.equal(await t.page.locator('.turn').count(), 2); assert.match(await t.page.locator('#messages').textContent(), /Older answer/); assert.equal(await t.page.evaluate(() => !!window.__injected), false); assert.equal(await t.page.locator('#messages script, #messages img, #messages a[href^="javascript:"]').count(), 0);
    await t.page.locator('.turn').last().getByRole('button', { name: 'Save as brief' }).click(); await eventually(() => assert.equal(t.fixture.briefs.length, 1)); await openPanel(t, 'briefs'); await t.page.locator('#briefs-list .record-open').click(); await t.page.locator('#brief-detail .source-list a').waitFor(); assert.match(await t.page.locator('#brief-detail').textContent(), /Research evidence/); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('model changes reuse the saved key and real test status is separate from key storage', async () => {
  const t = await open(); try {
    await openPanel(t, 'settings'); await t.page.locator('#provider-model option[value="fixture-alternate"]').waitFor({ state: 'attached' }); await t.page.locator('#provider-model').selectOption('fixture-alternate'); await t.page.locator('#save-provider').click();
    await eventually(() => { const call = t.fixture.requests.find(r => r.path === 'provider' && r.method === 'POST'); assert.deepEqual(call.body, { model: 'fixture-alternate' }); });
    await t.page.waitForFunction(() => document.getElementById('connection-label').textContent.includes('Key saved')); assert.doesNotMatch(await t.page.locator('#connection-label').textContent(), /Ready/);
    await t.page.locator('#provider-key').fill('sk-fixture-secret-only'); await t.page.locator('#save-provider').click(); await t.page.waitForFunction(() => document.getElementById('provider-key').value === '');
    assert.equal(await t.page.evaluate(() => document.documentElement.outerHTML.includes('sk-fixture-secret-only')), false); assert.equal(await t.page.evaluate(() => Object.values(localStorage).some(v => v.includes('sk-fixture-secret-only'))), false);
    await t.page.locator('#test-provider').click(); await t.page.waitForFunction(() => document.getElementById('connection-label').textContent.includes('Ready')); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('invalid encryption health displays its safe configuration recovery message', async () => {
  const error = 'HIVE_ENCRYPTION_KEY must be Base64 encoding of exactly 32 bytes.';
  const t = await open({ width: 390, height: 844, mobile: true, fixture: { connected: false, tested: false, provider: { setupAvailable: false, lastErrorCode: 'provider_encryption_invalid', error } } });
  try {
    assert.match(await t.page.locator('#connection-label').textContent(), /Connection needs attention/);
    await openPanel(t, 'settings');
    assert.match(await t.page.locator('#provider-health').textContent(), /HIVE_ENCRYPTION_KEY must be Base64 encoding of exactly 32 bytes\./);
    assert.doesNotMatch(await t.page.locator('#provider-health').textContent(), /provider encryption invalid/);
    assert.equal(await t.page.locator('#test-provider').isDisabled(), true);
    await t.screenshot('hive-encryption-recovery-mobile');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('saved unavailable and custom models retain their availability and verification notices', async () => {
  for (const unavailable of [true, false]) {
    const id = unavailable ? 'saved-missing' : 'saved-custom';
    const note = unavailable ? 'The saved model is not listed for this project. Reconnect with an available model.' : 'Saved custom model. Responses and workspace capabilities still need a successful connection test.';
    const t = await open({ fixture: { model: id, models: [{ id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', available: true, capabilitiesVerified: true }, { id, label: id, available: !unavailable, capabilitiesVerified: false, note }] } });
    try {
      await openPanel(t, 'settings'); await t.page.waitForFunction(note => document.getElementById('model-help').textContent === note, note);
      // Playwright's isDisabled follows the enclosing label to its select.
      // Inspect the option itself so availability is tested independently.
      const option = t.page.locator('#provider-model option[value="' + id + '"]'); assert.equal(await option.evaluate(el => el.disabled), unavailable); assert.match(await option.textContent(), unavailable ? /unavailable/ : /capabilities unverified/);
      await t.page.locator('#provider-model').selectOption('gpt-6.2-sol'); assert.match(await t.page.locator('#model-help').textContent(), /available to your project/); assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
  }
});

test('resource permission errors keep the workspace, session failures clear all private state', async () => {
  const t = await open(); try {
    await openThread(t, 'Alpha research'); t.fixture.overrides.set('GET models', ({ reply }) => reply({ code: 'github_access_or_rate_limit', error: 'Repository access needs attention.' }, 403)); await openPanel(t, 'settings');
    await t.page.waitForFunction(() => document.getElementById('toast').textContent.includes('access needs attention')); assert.equal(await t.page.evaluate(() => document.body.classList.contains('session-check')), false); await t.page.locator('#settings-dialog [data-close]').click(); assert.match(await t.page.locator('#messages').textContent(), /Evidence here/);
    t.fixture.overrides.set('GET health', ({ reply }) => reply({ code: 'sign_in_required', error: 'Sign in to continue.' }, 401)); await t.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await t.page.waitForFunction(() => document.body.classList.contains('session-check') && document.getElementById('messages').children.length === 0); assert.equal(await t.page.locator('#memory-text').inputValue(), ''); assert.equal(await t.page.locator('#prompt').inputValue(), ''); assert.equal(await t.page.locator('#conversation-list').textContent(), ''); assert.match(await t.page.locator('#session-notice').textContent(), /Sign in/); assert.deepEqual(t.errors, []);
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

test('reopening native settings preserves the edited field and refreshes untouched preferences',async()=>{
  const t=await open({native:true,mobile:true,width:390});
  try {
    const first=await openNativeTool(t,'settings');
    const memory=first.locator('#memory-text');
    await t.page.waitForFunction(()=>document.getElementById('memory-text').value==='Owner A private memory');
    await memory.fill('Unsaved preference');
    await closeTool(first);
    t.fixture.settings.timezone='Europe/Paris';
    const reopened=await openNativeTool(t,'settings');
    await t.page.waitForFunction(()=>document.getElementById('default-timezone').value==='Europe/Paris');
    assert.equal(await reopened.locator('#memory-text').inputValue(),'Unsaved preference');
    assert.equal(t.fixture.requests.some(r=>r.path==='settings'&&r.method==='PATCH'),false);
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

test('saving a budget preserves memory cleared in another tab and clearing memory keeps pending edits',async()=>{
  const t=await open();
  try {
    await openPanel(t,'settings');
    const memory=t.page.locator('#memory-text'),save=t.page.getByRole('button',{name:'Save preferences'});
    await t.page.waitForFunction(()=>document.getElementById('memory-text').value==='Owner A private memory');
    t.fixture.settings.memory=''; t.fixture.settings.memoryEnabled=false;
    await t.page.locator('#daily-budget').fill('2');
    await save.click();
    await t.page.waitForFunction(()=>document.getElementById('preferences-feedback').textContent==='Preferences saved.');
    assert.equal(await memory.inputValue(),'');
    assert.deepEqual(t.fixture.requests.filter(r=>r.path==='settings'&&r.method==='PATCH').map(r=>r.body),[{dailyBudgetUsd:2}]);
    await t.page.locator('#default-timezone').fill('Europe/Paris');
    await memory.fill('Discard this draft context');
    t.page.once('dialog',dialog=>dialog.accept());
    await t.page.locator('#clear-memory').click();
    await t.page.waitForFunction(()=>document.getElementById('preferences-feedback').textContent.includes('cleared'));
    assert.equal(await memory.inputValue(),'');
    assert.equal(await t.page.locator('#default-timezone').inputValue(),'Europe/Paris');
    await save.click();
    await eventually(()=>assert.equal(t.fixture.settings.timezone,'Europe/Paris'));
    assert.deepEqual(t.fixture.requests.filter(r=>r.path==='settings'&&r.method==='PATCH').at(-1).body,{timezone:'Europe/Paris'});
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
    t.fixture.overrides.set('GET settings', async ({ reply, owner }) => { if (!held) { held = true; t.fixture.overrides.delete('GET settings'); await delayed; try { return await reply({ memoryEnabled: true, memory: 'LATE OWNER A PRIVATE DATA', dailyRequestLimit: 20, timezone: 'UTC' }, 200, owner); } catch { return; } } });
    await openPanel(t, 'settings'); await eventually(() => assert.equal(held, true)); t.fixture.owner = 'owner-b'; t.fixture.settings = { memoryEnabled: false, memory: '', dailyRequestLimit: 20, timezone: 'UTC' }; t.fixture.conversations = []; t.fixture.messages = {};
    await t.page.evaluate(() => window.dispatchEvent(new Event('focus'))); await t.page.waitForFunction(() => !document.body.classList.contains('session-check') && document.getElementById('conversation-title').textContent === 'New conversation'); release();
    await t.page.waitForTimeout(40); assert.equal(await t.page.locator('#prompt').inputValue(), ''); assert.equal(await t.page.locator('#memory-text').inputValue(), ''); assert.doesNotMatch(await t.page.locator('body').textContent(), /LATE OWNER A|Alpha research|Unsent private/); assert.equal(new URL(t.page.url()).searchParams.has('conversation'), false); assert.deepEqual(t.errors, []);
  } finally { release?.(); await t.close(); }
});

test('Send explores a repository without manual sources and Work on task starts independently', async () => {
  const t = await open({ width: 320, height: 844, mobile: true }); try {
    await selectRepository(t, 'fixture/hive');
    await t.page.locator('#composer-options').click();
    assert.equal(await t.page.locator('#repository').isVisible(), true);
    assert.equal(await t.page.locator('#repository').inputValue(), 'fixture/hive');
    assert.equal(await t.page.locator('#repository-note').isVisible(), false);
    assert.equal(await t.page.getByRole('button', { name: /Add specific sources/ }).isVisible(), true);
    await t.page.locator('#task-options-dialog [data-close]').click();
    const geometry = await t.page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, composer: document.getElementById('composer').getBoundingClientRect().toJSON(), height: innerHeight }));
    assert.ok(geometry.scrollWidth <= geometry.width + 1 && geometry.composer.bottom <= geometry.height + 1, JSON.stringify(geometry));
    assert.ok(geometry.composer.height <= 190, JSON.stringify(geometry));
    await t.page.locator('#prompt').fill('Explain the source code in this repository'); await t.page.locator('#send').click();
    await t.page.waitForFunction(() => !!window.__hiveStream.request);
    const request = await t.page.evaluate(() => window.__hiveStream.request), created = t.fixture.requests.find(r => r.path === 'conversations' && r.method === 'POST');
    assert.equal(request.prompt, 'Explain the source code in this repository'); assert.equal(request.mode, 'developer'); assert.equal(request.repository, 'fixture/hive'); assert.deepEqual(request.context, []);
    assert.equal(created.body.mode, 'developer'); assert.equal(created.body.repository, 'fixture/hive');
    assert.equal(t.fixture.requests.some(r => ['repositories/tree', 'repositories/context'].includes(r.path)), false);
    assert.equal(await t.page.locator('#context-dialog').isVisible(), false);
    await emit(t.page, 'status', { stage: 'reading_repository' });
    await t.page.waitForFunction(() => document.getElementById('conversation-status').textContent === 'Reading repository…');
    const files = [repositoryFile('README.md'), repositoryFile('src/app.js')];
    await emit(t.page, 'source', { source: files[1] });
    await emit(t.page, 'done', { message: { status: 'completed', answer: 'I have inspected fixture/hive and its application entry point.', context: [...files, repositoryFile('foreign.js', { repository: 'fixture/other' }), repositoryFile('.github/workflows/deploy.yml'), repositoryFile('symlink.js', { mode: '120000' })], sources: files } });
    await t.page.locator('#stop-response').waitFor({ state: 'hidden' });
    assert.match(await t.page.locator('[aria-label="Context used for this response"]').textContent(), /README\.md.*aaaaaaaaaaaa.*src\/app\.js/s);
    assert.equal(await t.page.locator('.source-list a[href="' + files[1].url + '"]').count(), 1);
    assert.equal(await t.page.locator('#attached-context').textContent(), '');
    const fix = 'Fix the application entry point in this repository';
    await t.page.locator('#prompt').fill(fix);
    await t.page.getByRole('button', { name: 'Review task', exact: true }).click();
    assert.equal(t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 0);
    await t.page.getByRole('button', { name: 'Discuss in chat', exact: true }).click();
    await t.page.waitForFunction(() => window.__hiveStream.requests.length === 2);
    const discussion = await t.page.evaluate(() => window.__hiveStream.request);
    assert.deepEqual([discussion.conversationId, discussion.mode, discussion.prompt], [request.conversationId, 'developer', fix]);
    assert.equal(t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 0);
    await emit(t.page, 'done', { message: { status: 'completed', answer: 'The repository entry point needs an import change.', context: [], sources: [] } });
    await t.page.locator('#stop-response').waitFor({ state: 'hidden' });
    await t.page.locator('#prompt').fill(fix);
    await confirmCodingTask(t);
    await t.page.locator('.coding-run').waitFor();
    const started = t.fixture.requests.find(r => r.path === 'coding/runs' && r.method === 'POST');
    assert.equal(started.body.prompt, 'Fix the application entry point in this repository'); assert.equal(started.body.conversationId, request.conversationId);
    assert.equal(started.body.repository, 'fixture/hive');
    assert.deepEqual(Object.keys(started.body).sort(), ['conversationId', 'prompt', 'repository', 'requestId']);
    assert.equal(t.fixture.requests.filter(r => /\/publish$/.test(r.path)).length, 0);
    assert.equal(t.fixture.requests.some(r => r.path === 'patches/prepare'), false); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

for (const includeExplicit of [false, true]) test('Retry refreshes automatic repository context' + (includeExplicit ? ' while retaining explicit sources' : ' without manual sources'), async () => {
  const automatic = Array.from({ length: 8 }, (_, i) => repositoryFile('src/read-' + i + '.js', { automatic: true }));
  const explicit = includeExplicit ? [repositoryFile('docs/pinned.md')] : [];
  const t = await open({ fixture: { conversations: [{ id: 'repo', title: 'Repository investigation', mode: 'developer', repository: 'fixture/hive', created_at: now }], messages: { repo: [
    { id: 'interrupted', status: 'incomplete', prompt: 'Investigate this repository', answer: 'Partial findings.', context: [...explicit, ...automatic], sources: [] }
  ] } } });
  try {
    await openThread(t, 'Repository investigation'); await t.page.getByRole('button', { name: 'Retry', exact: true }).click();
    assert.equal(await t.page.locator('#prompt').inputValue(), 'Investigate this repository');
    assert.equal(await t.page.locator('#attached-context .context-chip').count(), explicit.length);
    assert.doesNotMatch(await t.page.locator('#attached-context').textContent(), /read-\d/);
    await t.page.locator('#send').click(); await t.page.waitForFunction(() => !!window.__hiveStream.request);
    const request = await t.page.evaluate(() => window.__hiveStream.request);
    assert.deepEqual(request.context, explicit.map(({ kind, repository, path, ref }) => ({ kind, repository, path, ref })));
    assert.equal(request.conversationId, 'repo'); assert.equal(t.fixture.requests.some(r => r.path === 'repositories/tree'), false); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('coding tasks start directly with a repository and prompt at 320px without file selection', async () => {
  const t = await open({ width: 320, height: 844, mobile: true }); try {
    await selectRepository(t, 'fixture/hive');
    await t.page.locator('#prompt').fill('Implement the feature across the repository and run the focused checks.');
    assert.equal(await t.page.locator('#start-coding').isEnabled(), true);
    assert.match(await t.page.locator('#coding-allowance').textContent(), /\$2 task allowance.*best effort.*additional or delayed.*compute.*separately/i);
    await t.page.locator('#composer-options').click(); await t.page.locator('.coding-permissions summary').click(); assert.match(await t.page.locator('.coding-permissions').textContent(), /edit files and run checks in an isolated workspace/); await t.page.locator('#task-options-dialog [data-close]').click();
    const geometry = await t.page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, composer: document.getElementById('composer').getBoundingClientRect().toJSON() }));
    assert.ok(geometry.scrollWidth <= geometry.width + 1 && geometry.composer.left >= 0 && geometry.composer.right <= geometry.width + 1 && geometry.composer.bottom <= geometry.height + 1, JSON.stringify(geometry));
    await confirmCodingTask(t); await t.page.locator('.coding-run').waitFor();
    const created = t.fixture.requests.find(call => call.path === 'conversations' && call.method === 'POST'), started = t.fixture.requests.find(call => call.path === 'coding/runs' && call.method === 'POST');
    assert.equal(created.body.mode, 'developer'); assert.equal(created.body.repository, 'fixture/hive');
    assert.equal(started.body.prompt, 'Implement the feature across the repository and run the focused checks.');
    assert.equal(started.body.repository, 'fixture/hive');
    assert.deepEqual(Object.keys(started.body).sort(), ['conversationId', 'prompt', 'repository', 'requestId']); assert.match(started.body.requestId, /^[a-f0-9-]{36}$/);
    assert.equal(t.fixture.requests.some(call => ['repositories/tree', 'repositories/context', 'patches/prepare'].includes(call.path)), false);
    assert.equal(await t.page.evaluate(() => window.__hiveStream.requests.length), 0);
    assert.match(await t.page.locator('.coding-run').textContent(), /Leaving does not cancel this task/);
    assert.equal(await t.page.locator('#prompt').inputValue(), ''); assert.deepEqual(t.errors, []);
    await t.screenshot('hive-coding-task-320');
  } finally { await t.close(); }
});

test('coding storage upgrade leaves chat available and enables tasks through existing setup', async () => {
  const t = await open({ fixture: { coding: { ready: false, storageReady: false, message: 'Prepare coding task storage.' } } }); try {
    await selectRepository(t, 'fixture/hive'); await t.page.locator('#prompt').fill('Fix the failing tests in this repository');
    assert.equal(await t.page.locator('#send').isEnabled(), true); assert.equal(await t.page.locator('#start-coding').isDisabled(), true);
    assert.equal(await t.page.locator('#upgrade-storage').isVisible(), true); assert.match(await t.page.locator('#setup-message').textContent(), /conversations are ready/);
    await t.page.locator('#upgrade-storage').click();
    // The session privacy mask hides the banner before refreshed health and
    // repository data are ready. Wait for the usable composer, not that mask.
    await t.page.waitForFunction(() => !document.body.classList.contains('session-check') && document.getElementById('setup-banner').hidden && !document.getElementById('start-coding').disabled);
    assert.equal(await t.page.locator('#repository').inputValue(), 'fixture/hive'); assert.equal(await t.page.locator('#prompt').inputValue(), 'Fix the failing tests in this repository');
    assert.equal(await t.page.locator('#start-coding').isEnabled(), true); assert.deepEqual(t.fixture.requests.find(call => call.path === 'setup').body, { confirm: true }); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('coding tasks restore after reload and navigation, poll remote progress and never cancel on detach', async () => {
  const run = codingRun();
  const fixture = developerFixture({ codingRuns: [run] }); fixture.conversations.push({ id: 'other', title: 'Another conversation', mode: 'research', created_at: now }); fixture.messages.other = [];
  const t = await open({ fixture }); try {
    await openThread(t, 'Repository task'); await t.page.locator('.coding-run').waitFor();
    await t.page.reload(); await t.page.locator('.coding-run').waitFor(); assert.match(await t.page.locator('.coding-run').textContent(), /Build the repository improvement/);
    await openThread(t, 'Another conversation'); assert.equal(await t.page.locator('.coding-run').count(), 0);
    await openThread(t, 'Repository task'); await t.page.locator('.coding-run').waitFor();
    Object.assign(run, { status: 'completed', stage: 'completed', summary: 'Implemented and saved the result.', changes: { added: 0, modified: 1, deleted: 0 }, canContinue: true, reviewReady: true });
    await t.page.waitForFunction(() => document.querySelector('.coding-run')?.textContent.includes('Implemented and saved the result.'), undefined, { timeout: 10000 });
    assert.ok(t.fixture.requests.some(call => call.path === 'coding/runs/coding-1' && call.method === 'GET'));
    assert.match(await t.page.locator('.coding-run').textContent(), /Tests are not verified/);
    assert.equal(t.fixture.requests.some(call => /coding\/runs\/.+\/cancel$/.test(call.path)), false);
    assert.equal(t.fixture.requests.some(call => call.path === 'coding/runs' && call.method === 'POST'), false); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Recent runs opens answers, coding and scheduled timelines from the conversation tools', async () => {
  const run = codingRun({ status: 'completed', reviewReady: true });
  const t = await open({ native: true, toolsAction: true, width: 320, height: 844, mobile: true, fixture: {
    codingRuns: [run],
    tasks: [{ id: 'scheduled-1', title: 'Weekly review', schedule_kind: 'interval', interval_minutes: 360 }],
  } });
  const openRuns = () => openNativeTool(t, 'runs');
  const timeline = t.page.getByRole('dialog', { name: 'Run timeline' });
  try {
    const rows = [
      { kind: 'answer', id: 'beta-first', title: 'Beta planning', conversationId: 'beta', status: 'completed', updatedAt: now },
      { kind: 'coding', ...run, title: 'Repository repair' },
      { kind: 'scheduled', id: 'run-fixture', scheduleId: 'scheduled-1', title: 'Weekly review', status: 'completed', updatedAt: now },
    ];
    t.fixture.overrides.set('GET runs', ({ reply }) => reply({ code: 'runs_unavailable', error: 'Runs are temporarily unavailable.' }, 503));
    const dialog = await openRuns();
    await dialog.getByText('Runs are temporarily unavailable.').waitFor();
    t.fixture.overrides.set('GET runs', ({ reply }) => reply({ items: rows }));
    for (const entry of rows) t.fixture.overrides.set('GET runs/' + entry.kind + '/' + entry.id, ({ reply }) =>
      reply({ run: { ...entry, revision: 1, active: false, ...(entry.kind === 'answer' ? { messageId: entry.id } : {}) }, events: [], nextAfter: 0, hasMore: false }));
    await dialog.getByRole('button', { name: 'Refresh runs' }).click();
    await dialog.getByRole('button', { name: /Beta planning/ }).click();
    await timeline.getByRole('button', { name: 'Open conversation' }).click();
    await t.page.getByText('Only beta content belongs here.').waitFor();
    await (await openRuns()).getByRole('button', { name: /Repository repair/ }).click();
    await timeline.getByRole('button', { name: 'Review changes' }).click();
    const review = t.page.getByRole('dialog', { name: 'Review changes', exact: true });
    await review.waitFor();
    await review.getByRole('button', { name: 'Close review' }).click();
    await closeTool(t.page.getByRole('dialog', { name: 'Tasks', exact: true }));
    await (await openRuns()).getByRole('button', { name: /Weekly review/ }).click();
    await timeline.getByRole('button', { name: 'Open scheduled work' }).click();
    await t.page.getByRole('dialog', { name: 'Scheduled tasks' }).getByText('A scheduled result with evidence.').waitFor();
    assert.ok(t.fixture.requests.some(call => call.path === 'runs' && !new URLSearchParams(call.search).has('filter')), 'Recent runs includes every kind of run');
    assert.equal(t.fixture.requests.some(call => call.method !== 'GET'), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Hive alerts open the exact run at 320px and preserve the layout while the keyboard closes', async () => {
  const run = codingRun({ id: 'attention-1', prompt: 'Investigate workspace setup', status: 'waiting', reviewReady: false });
  const t = await open({ native: true, shellLayout: true, width: 320, height: 750, mobile: true, conversation: 'repo', fixture: developerFixture({ codingRuns: [run] }) });
  try {
    t.fixture.overrides.set('GET alerts', ({ reply, route }) => reply({ alerts: [{ reference: 'c_attention-1', revision: 1, status: 'waiting', title: run.prompt }] }, 200, route.request().headers()['x-hive-owner']));
    await t.page.locator('#prompt').fill('A draft to keep');
    await t.page.evaluate(() => window.resizeHiveViewport(440));
    await t.page.locator('#in[data-hive-keyboard]').waitFor();
    await t.page.evaluate(async owner => {
      const [{ createHiveAlerts }, { toast }] = await Promise.all([import('/hive/roof/activity.js'), import('/roof/toast.js')]);
      const controller = new AbortController();
      window.fixtureAlerts = createHiveAlerts({ signal: controller.signal, session: { view: { user: { id: owner }, apps: { mail: true } }, apps: { hive: true } }, nav: window.fixtureHiveNav, toast, on: () => () => {} });
    }, t.fixture.owner);
    const alert = t.page.locator('.ifl-toast');
    await alert.getByRole('button', { name: 'Open run' }).click();
    const timeline = t.page.getByRole('dialog', { name: 'Run timeline' });
    await timeline.getByRole('heading', { name: run.prompt }).waitFor();
    assert.ok(t.fixture.requests.some(entry => entry.method === 'GET' && entry.path === 'runs/coding/' + run.id));
    const action = timeline.getByRole('button', { name: 'Open conversation' });
    await action.scrollIntoViewIfNeeded();
    assert.ok((await action.boundingBox()).y + (await action.boundingBox()).height <= 440);
    await t.page.evaluate(() => window.resizeHiveViewport(750));
    await t.page.getByRole('navigation', { name: 'Dock' }).waitFor();
    await t.page.evaluate(() => window.fixtureAlerts.refresh());
    await alert.waitFor({ state: 'detached' });
    assert.ok(t.fixture.requests.filter(entry => entry.path === 'alerts').length >= 2);
    await t.page.evaluate(() => window.fixtureAlerts.destroy());
    assert.equal(t.fixture.requests.some(entry => entry.path === 'coding/runs' && entry.method === 'POST'), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('a background answer reopens its mobile timeline and resumes the selected revision', async () => {
  const t = await open({ native: true, toolsAction: true, width: 320, height: 844, mobile: true, conversation: 'alpha',
    fixture: { runsHealth: { ready: true, backgroundAvailable: true } },
  });
  const dialog = t.page.getByRole('dialog', { name: 'Run timeline' });
  const event = (seq, checkpoint, status, revision = 1) => ({ seq, checkpoint, status, revision, at: now + seq * 1000 });
  let run, events, runPath;
  const openRuns = async () => {
    const runs = await openNativeTool(t, 'runs');
    await runs.getByRole('button', { name: /Alpha research/ }).click();
  };
  try {
    t.fixture.overrides.set('POST runs', ({ body, reply }) => {
      assert.equal(body.conversationId, 'alpha');
      assert.equal(body.prompt, 'Finish the release summary while I am away');
      run = { id: body.requestId, title: 'Alpha research', conversationId: 'alpha', messageId: 'background-message', kind: 'background',
        status: 'queued', revision: 1, active: true, canStop: true,
      };
      events = [event(1, 'queued', 'queued')];
      runPath = 'runs/background/' + run.id;
      t.fixture.overrides.set('GET ' + runPath, ({ reply, url }) => {
        const after = Number(url.searchParams.get('after'));
        const page = events.filter(event => event.seq > after);
        return reply({ run, events: page, nextAfter: page.at(-1)?.seq ?? after, hasMore: false });
      });
      return reply({ run }, 202);
    });
    t.fixture.overrides.set('GET runs', ({ reply }) => reply({ items: [run] }));
    await t.page.getByRole('textbox', { name: 'Message Hive' }).fill('Finish the release summary while I am away');
    await t.page.getByRole('button', { name: 'Run in background' }).click();
    await dialog.getByText('Hive will start this run in the background.').waitFor();
    assert.equal(await t.page.locator('#prompt').inputValue(), '');
    await closeTool(dialog);
    await t.page.reload();
    await t.page.locator('[data-hive-ready="true"]').waitFor();
    Object.assign(run, { status: 'uncertain', active: false, canStop: false, canResume: true, hasDraft: true });
    events.push(event(2, 'draft_saved', 'running'), event(3, 'interrupted', 'uncertain'));
    await openRuns();
    await dialog.getByText('Saved a partial answer', { exact: true }).waitFor();
    await dialog.getByText('Worker interrupted', { exact: true }).waitFor();
    assert.equal(t.fixture.requests.filter(call => call.method === 'POST').length, 1);
    t.fixture.overrides.set('POST ' + runPath + '/resume', ({ body, reply }) => {
      assert.deepEqual(body, { revision: 1, confirm: true });
      Object.assign(run, { status: 'queued', revision: 2, active: true, canStop: true, canResume: false });
      events.push(event(4, 'resume_queued', 'queued', 2));
      return reply({ run }, 202);
    });
    await dialog.getByRole('button', { name: 'Resume from checkpoint' }).click();
    await t.page.getByRole('dialog', { name: 'Confirm action' }).getByRole('button', { name: 'Continue', exact: true }).click();
    await dialog.getByText('Queued a new attempt', { exact: true }).waitFor();
    assert.equal(await dialog.getByRole('list', { name: 'Saved events' }).getByRole('listitem').count(), 4);
    assert.ok(t.fixture.requests.some(call => call.path === runPath && call.search === '?after=3'));

    Object.assign(run, { status: 'completed', active: false, canStop: false });
    events.push(event(5, 'saved', 'completed', 2));
    t.fixture.messages.alpha.push({ id: run.messageId, prompt: 'Finish the release summary while I am away', answer: 'The durable result is saved in this conversation.', status: 'completed', created_at: now });
    await t.page.goto(ORIGIN + '/hive#runs=b_' + run.id);
    await dialog.getByText('Saved the response', { exact: true }).waitFor();
    assert.equal(await dialog.getByRole('list', { name: 'Saved events' }).getByRole('listitem').count(), 5);
    await dialog.getByRole('button', { name: 'Open conversation' }).click();
    await t.page.getByText('The durable result is saved in this conversation.', { exact: true }).waitFor();
    assert.deepEqual(t.fixture.requests.filter(call => call.method === 'POST').map(call => call.path), ['runs', runPath + '/resume']);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('parallel research confirms its allowance and shows independent evidence in Tasks', async () => {
  const t = await open({ native: true, width: 390, mobile: true, conversation: 'alpha', fixture: {
    runsHealth: { ready: true, backgroundAvailable: true, parallelAvailable: true },
  } });
  try {
    t.fixture.overrides.set('POST runs', ({ body, reply }) => {
      assert.equal(body.plan, 'parallel_research');
      assert.equal(body.confirm, true);
      const run = { kind: 'background', id: body.requestId, status: 'completed', plan: body.plan, revision: 1, conversationId: 'alpha', title: 'Source comparison', subtasks: [
        { step: 'research', status: 'completed', answer: 'First source independently found.', sources: [source] },
        { step: 'verification', status: 'completed', answer: 'Verified against a second source.', sources: [] },
      ] };
      t.fixture.overrides.set('GET runs/background/' + run.id, ({ reply: detail }) => detail({ run, events: [], nextAfter: 0, hasMore: false }));
      return reply({ run }, 202);
    });
    const prompt = t.page.getByRole('textbox', { name: 'Message Hive' });
    await prompt.fill('Compare the sources independently.');
    const start = t.page.getByRole('button', { name: 'Research in parallel' });
    await start.click();
    const confirm = t.page.getByRole('dialog', { name: 'Confirm action', exact: true });
    await confirm.getByText('up to three requests', { exact: false }).waitFor();
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
    await confirm.waitFor({ state: 'hidden' });
    assert.equal(await prompt.inputValue(), 'Compare the sources independently.');
    assert.equal(t.fixture.requests.filter(call => call.method === 'POST').length, 0);
    await start.click();
    await confirm.getByRole('button', { name: 'Continue', exact: true }).click();
    const steps = t.page.getByRole('region', { name: 'Subtasks', exact: true });
    await steps.getByText('Research · Completed', { exact: true }).click();
    await steps.getByText('First source independently found.').waitFor();
    await steps.getByText('Verification · Completed', { exact: true }).click();
    await steps.getByText('Verified against a second source.').waitFor();
    assert.equal(t.fixture.requests.filter(call => call.method === 'POST' && call.path === 'runs').length, 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('completed runs preview cited drafts before opening Mail, Notes and Calendar', async () => {
  const run = { id: 'alpha-first', kind: 'answer', title: 'Alpha research', status: 'completed', revision: 1, conversationId: 'alpha', draftAvailable: true };
  const t = await open({ native: true, width: 390, mobile: true, handoffs: true, conversation: 'alpha' });
  try {
    let draft = { title: run.title, text: 'Summary for review.', sources: [source], mail: { threadId: 'thread-one', messageId: 'message-one' } };
    t.fixture.overrides.set('GET runs/answer/alpha-first', ({ reply }) => reply({ run, events: [], nextAfter: 0, hasMore: false }));
    t.fixture.overrides.set('GET runs/answer/alpha-first/draft', ({ url, reply }) => {
      assert.equal(url.searchParams.get('revision'), '1');
      return reply({ draft });
    });
    await t.page.goto(ORIGIN + '/hive#tasks=a_alpha-first');
    const prepare = t.page.getByRole('button', { name: 'Prepare draft', exact: true });
    const sheet = t.page.getByRole('dialog', { name: 'Draft from this run' });
    await prepare.click();
    await sheet.getByText('Summary for review.', { exact: false }).waitFor();
    assert.equal(await t.page.evaluate(() => window.__runHandoffs.length), 0);
    assert.match(await sheet.locator('#run-draft-preview').textContent(), /Sources/);
    draft = { ...draft, text: 'Updated summary for review.' };
    await sheet.getByRole('button', { name: 'Open Notes draft' }).click();
    await sheet.getByText('The saved result changed. Review this updated draft.').waitFor();
    assert.equal(await t.page.evaluate(() => window.__runHandoffs.length), 0);
    await sheet.getByRole('button', { name: 'Open Notes draft' }).click();
    await sheet.waitFor({ state: 'hidden' });

    await prepare.click();
    await sheet.getByLabel('Destination').selectOption('mail');
    await sheet.getByRole('button', { name: 'Open reply in Mail' }).click();
    await sheet.waitFor({ state: 'hidden' });

    await prepare.click();
    await sheet.getByLabel('Destination').selectOption('calendar');
    await sheet.getByRole('button', { name: 'Open Calendar draft' }).click();
    await sheet.waitFor({ state: 'hidden' });
    const handoffs = await t.page.evaluate(() => window.__runHandoffs);
    assert.deepEqual(handoffs.map(item => [item.app, item.kind]), [['notes', 'note-draft'], ['mail', 'mail-reply'], ['calendar', 'event-draft']]);
    for (const { payload } of handoffs) assert.match(payload.text || payload.description, /Updated summary for review\.[\s\S]*Sources[\s\S]*https:/);
    assert.deepEqual({ thread: handoffs[1].payload.threadId, message: handoffs[1].payload.messageId }, { thread: 'thread-one', message: 'message-one' });
    assert.equal(t.fixture.requests.some(call => call.method !== 'GET'), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  assert.deepEqual(t.security, []);
});

test('the mobile Tasks inbox opens other conversations and reviews saved changes by revision', async () => {
  const reviewable = codingRun({ status: 'completed', reviewReady: true, revision: 3, summary: 'Saved changes are ready.' });
  const active = codingRun({ id: 'coding-other', conversationId: 'other-repo', prompt: 'Prepare another change' });
  const fixture = developerFixture({ codingRuns: [reviewable, active], codingFiles: { 'coding-1': [{ path: 'src/app.js', operation: 'modify' }] } });
  fixture.conversations.push({ id: active.conversationId, title: 'Other repository task', mode: 'developer', repository: 'fixture/hive' });
  const t = await open({ width: 320, height: 844, mobile: true, fixture });
  try {
    await openPanel(t, 'inbox');
    const inbox = t.page.getByRole('dialog', { name: 'Tasks', exact: true });
    await inbox.getByRole('button', { name: 'Load more tasks' }).click();
    await inbox.getByRole('heading', { name: active.prompt }).waitFor();
    assert.ok(t.fixture.requests.some(call => call.path === 'coding/inbox' && new URLSearchParams(call.search).get('before') === 'fixture-next'));
    await inbox.getByLabel('Status').selectOption('review');
    await inbox.getByRole('button', { name: 'Review changes' }).click();
    const review = t.page.getByRole('dialog', { name: 'Review changes' });
    await review.getByText('Revision 3', { exact: false }).waitFor();
    assert.equal(t.fixture.requests.some(call => call.path === 'coding/runs'), false);
    reviewable.revision = 4;
    await review.locator('.patch-file summary').click();
    await review.getByText('This task has a newer revision.', { exact: false }).waitFor();
    assert.equal(await review.locator('#publish-coding').isDisabled(), true);
    await review.getByRole('button', { name: 'Refresh review' }).click();
    await review.getByText('Revision 4', { exact: false }).waitFor();
    await review.locator('.patch-file summary').click();
    await review.getByText('+ after', { exact: false }).waitFor();
    const revisions = t.fixture.requests.filter(call => call.path.endsWith('/diff')).map(call => new URLSearchParams(call.search).get('revision'));
    assert.deepEqual(revisions, ['3', '4']);
    await review.getByRole('button', { name: 'Back to tasks' }).click();
    assert.equal(await inbox.getByLabel('Status').inputValue(), 'review');
    await inbox.getByLabel('Status').selectOption('active');
    await inbox.getByRole('heading', { name: active.prompt }).waitFor();
    await inbox.getByRole('button', { name: 'Open conversation' }).click();
    await t.page.locator('.coding-run[data-run-id="coding-other"][open]').waitFor();
    assert.equal(await t.page.locator('#conversation-title').textContent(), 'Other repository task');
    assert.equal(t.fixture.requests.some(call => call.method === 'POST' && call.path.startsWith('coding/')), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('coding review handles six files, additions, deletions and failed executed commands before explicit publication', async () => {
  const files = Array.from({ length: 6 }, (_, i) => ({ path: 'src/file-' + i + '.js', operation: i < 2 ? 'add' : i === 5 ? 'delete' : 'modify', beforeMode: i < 2 ? null : '100644', afterMode: i === 5 ? null : '100644', bytes: 40 }));
  const run = codingRun({ status: 'completed', stage: 'completed', reviewReady: true, canContinue: true, revision: 3, changes: { added: 2, modified: 3, deleted: 1 }, checks: [{ command: 'npm run test:hive', status: 'completed', outcome: 'failed', source: 'provider_command_execution', exitCode: 1, output: 'One focused test failed: expected a saved result.' }] });
  const t = await open({ width: 320, height: 844, mobile: true, fixture: developerFixture({ codingRuns: [run], codingFiles: { 'coding-1': files } }) }); try {
    await openThread(t, 'Repository task'); await t.page.getByRole('button', { name: 'Review changes', exact: true }).click();
    await t.page.waitForFunction(() => document.querySelectorAll('#patch-detail .patch-file').length === 6);
    assert.match(await t.page.locator('#patch-detail').textContent(), /6 changed files/);
    assert.match(await t.page.locator('#patch-detail .patch-file').first().textContent(), /add · src\/file-0/); assert.match(await t.page.locator('#patch-detail .patch-file').last().textContent(), /delete · src\/file-5/);
    assert.match(await t.page.locator('#patch-detail .coding-checks').textContent(), /Executed commands.*npm run test:hive.*failed.*exit 1/s);
    assert.doesNotMatch(await t.page.locator('#patch-detail').textContent(), /Tests passed|Validation plan/);
    assert.equal(t.fixture.requests.filter(call => /\/diff$/.test(call.path)).length, 0);
    await t.page.locator('#patch-detail .patch-file summary').first().click(); await t.page.waitForFunction(() => document.querySelector('#patch-detail .patch-file pre').textContent.includes('+ after'));
    const diff = t.fixture.requests.filter(call => /\/diff$/.test(call.path)); assert.equal(diff.length, 1); assert.equal(new URLSearchParams(diff[0].search).get('path'), files[0].path);
    await t.page.locator('#patch-detail .coding-check summary').click(); assert.match(await t.page.locator('#patch-detail .coding-check pre').textContent(), /One focused test failed/);
    const size = await t.page.locator('#patches-dialog').evaluate(el => ({ width: innerWidth, right: el.getBoundingClientRect().right, left: el.getBoundingClientRect().left, scroll: document.documentElement.scrollWidth })); assert.ok(size.left >= 0 && size.right <= size.width + 1 && size.scroll <= size.width + 1, JSON.stringify(size));
    t.page.once('dialog', dialog => dialog.dismiss()); await t.page.locator('#publish-coding').click(); assert.equal(t.fixture.requests.filter(call => /\/publish$/.test(call.path)).length, 0);
    t.page.once('dialog', dialog => dialog.accept()); await t.page.locator('#publish-coding').click(); await t.page.locator('#patch-detail').getByRole('link', { name: 'Open draft pull request' }).waitFor();
    assert.deepEqual(t.fixture.requests.find(call => /\/publish$/.test(call.path)).body, { confirm: true, revision: 3 });
    assert.equal(t.fixture.requests.filter(call => /\/publish$/.test(call.path)).length, 1); assert.deepEqual(t.errors, []);
    await t.screenshot('hive-coding-review-320');
  } finally { await t.close(); }
});

test('an interrupted publication offers a confirmed retry after its lease expires', async () => {
  const run = codingRun({ status: 'publishing', reviewReady: true, revision: 3, publishRetryAt: Date.now() + 120000, changes: { modified: 1 } });
  const files = [{ path: 'src/example.js', operation: 'modify' }];
  const t = await open({ fixture: developerFixture({ codingRuns: [run], codingFiles: { [run.id]: files } }) });
  try {
    await openThread(t, 'Repository task');
    await t.page.getByRole('button', { name: 'Review changes', exact: true }).click();
    const review = t.page.getByRole('dialog', { name: 'Review changes' });
    const retry = review.getByRole('button', { name: 'Retry draft pull request' });
    await retry.waitFor();
    assert.equal(await retry.isDisabled(), true);
    assert.equal(t.fixture.requests.some(r => /\/publish$/.test(r.path)), false);
    run.publishRetryAt = Date.now() - 1000;
    await review.getByRole('button', { name: 'Refresh review' }).click();
    await retry.waitFor();
    assert.equal(await retry.isEnabled(), true);
    t.page.once('dialog', dialog => dialog.dismiss());
    await retry.click();
    assert.equal(t.fixture.requests.some(r => /\/publish$/.test(r.path)), false);
    t.page.once('dialog', dialog => dialog.accept());
    await retry.click();
    await review.getByRole('link', { name: 'Open draft pull request' }).waitFor();
    assert.deepEqual(t.fixture.requests.find(r => /\/publish$/.test(r.path)).body, { confirm: true, revision: 3 });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('Stop task is explicit and Continue task submits a new instruction without manual sources', async () => {
  const t = await open({ fixture: developerFixture({ codingRuns: [codingRun()] }) }); try {
    await openThread(t, 'Repository task'); await t.page.getByRole('button', { name: 'Stop task', exact: true }).click();
    await t.page.waitForFunction(() => document.querySelector('.coding-run .message-status')?.textContent === 'Stopped');
    assert.equal(t.fixture.requests.filter(call => /\/cancel$/.test(call.path)).length, 1);
    await t.page.locator('.coding-run').getByRole('button', { name: 'Continue task', exact: true }).click();
    await t.page.locator('#prompt').fill('Fix the remaining failing check and continue.'); assert.equal(await t.page.locator('#start-coding').textContent(), 'Continue task'); await confirmCodingTask(t);
    await eventually(() => assert.equal(t.fixture.requests.filter(call => /\/continue$/.test(call.path)).length, 1));
    const request = t.fixture.requests.find(call => /\/continue$/.test(call.path)); assert.deepEqual(Object.keys(request.body).sort(), ['prompt', 'requestId']); assert.equal(request.body.prompt, 'Fix the remaining failing check and continue.'); assert.notEqual(request.body.requestId, 'request-1');
    assert.equal(t.fixture.requests.some(call => call.path === 'coding/runs' && call.method === 'POST'), false); assert.equal(t.fixture.requests.some(call => call.path === 'repositories/context'), false);
    await t.page.waitForFunction(() => document.querySelector('.coding-run .message-status')?.textContent === 'Working'); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('coding project permission failures stay actionable without clearing the conversation', async () => {
  const t = await open({ fixture: developerFixture() }); try {
    await openThread(t, 'Repository task');
    t.fixture.overrides.set('GET coding/runs/coding-1', ({ reply }) => {
      const run = t.fixture.codingRuns[0]; Object.assign(run, { status: 'failed', stage: 'Task could not start', canContinue: false, error: { code: 'agent_access_unavailable', message: 'This OpenAI key or project does not have access to hosted coding sessions. Enable Agents read and write access and Responses write access for the saved key.' } });
      return reply({ run });
    });
    await t.page.locator('#prompt').fill('Fix the failing function in my repository'); await confirmCodingTask(t);
    await t.page.waitForFunction(() => document.querySelector('.coding-run .message-error')?.textContent.includes('Enable Agents read and write'), undefined, { timeout: 10000 });
    assert.equal(await t.page.locator('#conversation-title').textContent(), 'Repository task'); assert.equal(await t.page.locator('.coding-run .message-status').textContent(), 'Failed');
    assert.equal(await t.page.locator('.coding-run').getByRole('button', { name: 'Continue task', exact: true }).count(), 0);
    await t.page.locator('#prompt').fill('Explain this repository instead');
    assert.equal(await t.page.locator('#send').isEnabled(), true); assert.equal(await t.page.evaluate(() => document.body.classList.contains('session-check')), false); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('account switching clears coding progress and drops a late task response', async () => {
  const t = await open({ fixture: developerFixture({ codingRuns: [codingRun()] }) }); let release; try {
    await openThread(t, 'Repository task'); await t.page.locator('.coding-run').waitFor();
    const delayed = new Promise(resolve => { release = resolve; }); let held = false;
    t.fixture.overrides.set('GET coding/runs/coding-1', async ({ reply, owner }) => { held = true; await delayed; try { return await reply({ run: codingRun({ summary: 'LATE OWNER A CODING CONTENT' }) }, 200, owner); } catch {} });
    await t.page.waitForRequest(request => new URL(request.url()).pathname === '/hive/api/coding/runs/coding-1', { timeout: 10000 });
    await eventually(() => assert.equal(held, true));
    t.fixture.owner = 'owner-b'; t.fixture.settings = { memoryEnabled: false, memory: '', dailyRequestLimit: 20, timezone: 'UTC' }; t.fixture.conversations = []; t.fixture.messages = {}; t.fixture.codingRuns = [];
    // A second owned request observes the account switch while the coding snapshot is delayed.
    await t.page.locator('#open-workspace').click(); await t.page.locator('.workspace-tools [data-open="usage"]').click(); await t.page.waitForFunction(() => !document.body.classList.contains('session-check') && document.getElementById('conversation-title').textContent === 'New conversation'); release();
    await t.page.waitForTimeout(40); assert.equal(await t.page.locator('.coding-run').count(), 0); assert.equal(await t.page.locator('#prompt').inputValue(), '');
    assert.doesNotMatch(await t.page.locator('body').textContent(), /LATE OWNER A|Build the repository improvement|Repository task/);
    assert.equal(t.fixture.requests.some(call => /coding\/runs\/.+\/cancel$/.test(call.path)), false); assert.deepEqual(t.errors, []);
  } finally { release?.(); await t.close(); }
});

test('previously prepared changes remain reviewable and require explicit publication', async () => {
  const patch = { id: 'legacy', title: 'Previous prepared draft', repository: 'fixture/hive', baseSha: 'a'.repeat(40), summary: 'A saved proposal.', status: 'draft', files: [{ path: 'src/app.js', diff: '- one\n+ two' }], testPlan: ['Run focused checks.'] };
  const t = await open({ fixture: { patches: [patch] } }); try {
    await openPanel(t, 'patches'); await t.page.getByRole('button', { name: /Previous prepared draft/ }).click();
    await t.page.locator('#patch-detail .patch-file').waitFor(); assert.match(await t.page.locator('#patch-detail').textContent(), /Validation plan/);
    t.page.once('dialog', dialog => dialog.dismiss()); await t.page.getByRole('button', { name: 'Create draft pull request' }).click(); assert.equal(t.fixture.requests.filter(r => /\/publish$/.test(r.path)).length, 0);
    t.page.once('dialog', dialog => dialog.accept()); await t.page.getByRole('button', { name: 'Create draft pull request' }).click(); await t.page.getByRole('link', { name: 'Open draft pull request' }).waitFor(); assert.equal(t.fixture.requests.filter(r => /\/publish$/.test(r.path)).length, 1); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('daily, weekly and interval tasks save paused and enable only after explicit confirmation', async () => {
  const t = await open(); try {
    await openPanel(t, 'schedules');
    for (const kind of ['daily', 'weekly', 'interval']) { await t.page.locator('#new-schedule').click(); await t.page.locator('#schedule-title').fill(kind + ' research'); await t.page.locator('#schedule-prompt').fill('Prepare an evidence-backed briefing.'); await t.page.locator('#schedule-kind').selectOption(kind); await t.page.locator('#schedule-timezone').fill('Europe/London'); await t.page.locator('#schedule-form button[type="submit"]').click(); await t.page.locator('#schedule-form').waitFor({ state: 'hidden' }); }
    assert.equal(t.fixture.tasks.length, 3); assert.ok(t.fixture.tasks.every(task => !task.enabled && !task.includeFitness)); assert.deepEqual(t.fixture.tasks.map(task => task.schedule_kind), ['daily', 'weekly', 'interval']); assert.deepEqual(t.fixture.tasks[1].weekdays, [1]); assert.equal(t.fixture.tasks[2].interval_minutes, 1440);
    t.page.once('dialog', dialog => dialog.dismiss()); await t.page.locator('#schedules-list').getByRole('button', { name: 'Enable', exact: true }).first().click(); assert.equal(t.fixture.tasks[0].enabled, false);
    t.page.once('dialog', dialog => dialog.accept()); await t.page.locator('#schedules-list').getByRole('button', { name: 'Enable', exact: true }).first().click(); await eventually(() => assert.equal(t.fixture.tasks[0].enabled, true));
    await t.page.locator('#schedules-list').getByRole('button', { name: 'Run history' }).first().click(); await t.page.locator('#schedule-runs-list .source-list a').waitFor();
    t.page.once('dialog', dialog => dialog.accept()); await t.page.locator('#stop-schedules').click(); await eventually(() => assert.ok(t.fixture.tasks.every(task => !task.enabled))); assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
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
    await openPanel(t, 'usage');
    await t.page.locator('#usage-dialog [data-close]').click();
    assert.equal(await t.page.locator('#open-workspace').evaluate(el => document.activeElement === el), true);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('a rejected task start keeps the goal and shows the request reference beside it', async () => {
  const t = await open({ fixture: developerFixture() });
  try {
    await openThread(t, 'Repository task');
    t.fixture.overrides.set('POST coding/runs', ({ reply }) => reply({
      code: 'agent_access_unavailable', error: 'Enable Agents access for the saved connection.', requestId: 'fixture-start-error'
    }, 403));
    const goal = 'Fix the Hive composer in my repository';
    await t.page.locator('#prompt').fill(goal);
    await confirmCodingTask(t);
    const error = t.page.locator('#start-coding-feedback');
    await error.getByText(/fixture-start-error/).waitFor();
    assert.match(await error.innerText(), /Enable Agents access/);
    assert.equal(await t.page.locator('#prompt').inputValue(), goal);
    assert.equal(t.fixture.requests.filter(call => call.path === 'coding/runs' && call.method === 'POST').length, 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('the mobile composer fits the keyboard viewport and recovers a failed send with its sources', async () => {
  const t = await open({ width: 390, mobile: true, fixture: developerFixture() });
  try {
    await openThread(t, 'Repository task');
    await t.page.locator('#composer-options').click(); await t.page.locator('#attach-context').click();
    const file = t.page.locator('#context-list label').filter({ hasText: 'README.md' });
    await file.locator('input').check();
    await t.page.locator('#context-attach').click();
    await t.page.locator('#context-dialog').waitFor({ state: 'hidden' });
    const prompt = t.page.locator('#prompt');
    const goal = 'Explain the README';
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
    await t.page.waitForFunction(() => !!window.__hiveStream.request);
    await emit(t.page, 'error', { code: 'provider_timeout', error: 'The provider timed out.' });
    await t.page.locator('#stop-response').waitFor({ state: 'hidden' });
    assert.equal(await prompt.inputValue(), goal);
    assert.match(await t.page.locator('#attached-context').textContent(), /README\.md/);
    assert.equal(await t.page.getByRole('button', { name: 'Retry', exact: true }).count(), 1);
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


function cloudEnvironment(extra = {}) {
  return { id: 'environment-hive', name: 'Hive development', repository: 'fixture/hive', branch: 'main', setupCommand: 'npm ci', testCommand: 'npm run test:hive', machine: 'medium', network: 'dependencies', revision: 1, createdAt: now, updatedAt: now, ...extra };
}
for (const width of [320, 390, 1440]) test('coding workspace keeps a compact composer and actionable stopped task at ' + width + 'px', async () => {
  const run = codingRun({ status: 'cancelled', stage: 'cancelled', canContinue: false, environment: { ...cloudEnvironment(), profileId: 'environment-hive' }, cloud: { state: 'stopped', label: 'Cloud workspace stopped' }, recovery: { action: 'restart', reason: 'Start again in a new workspace using the original environment settings.' } });
  const t = await open({ width, height: 844, mobile: width < 721, fixture: developerFixture({ codingRuns: [run], environments: [cloudEnvironment()] }) });
  try {
    await openThread(t, 'Repository task');
    assert.equal(await t.page.locator('#start-coding').isVisible(), false);
    assert.equal(await t.page.locator('#send').isVisible(), true);
    assert.equal(await t.page.locator('.coding-run').getByRole('button', { name: 'Start again', exact: true }).isVisible(), true);
    assert.equal(await t.page.locator('#coding-options').isVisible(), false);
    assert.equal(await t.page.getByRole('tab', { name: 'Overview', exact: true }).evaluate(el => getComputedStyle(el).whiteSpace), 'nowrap');
    const geometry = await t.page.evaluate(() => { const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON(); return { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, composer: rect('#composer'), messages: rect('#messages'), toolbar: rect('.conversation-toolbar'), header: rect('.hive-header') }; });
    assert.ok(geometry.scrollWidth <= width + 1, JSON.stringify(geometry));
    assert.ok(geometry.composer.height <= 190, JSON.stringify(geometry));
    assert.ok(geometry.composer.bottom <= geometry.height + 1 && geometry.messages.bottom <= geometry.composer.top + 1, JSON.stringify(geometry));
    assert.ok(geometry.toolbar.top >= geometry.header.bottom - 1 && geometry.messages.height >= 300, JSON.stringify(geometry));
    await t.screenshot('hive-cloud-workspace-' + width);
    assert.equal(await t.page.locator('#coding-environment').isVisible(), false);
    await t.page.locator('#composer-options').click();
    assert.equal(await t.page.locator('#coding-environment').isVisible(), true);
    assert.equal(t.fixture.requests.some(r => r.path === 'coding/runs' && r.method === 'POST'), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('cloud profiles create, edit with revision, duplicate, select and archive without starting a task', async () => {
  const t = await open({ width: 390, height: 844, mobile: true, fixture: developerFixture() });
  try {
    await openThread(t, 'Repository task'); await t.page.locator('#composer-options').click(); await t.page.locator('#manage-environments').click(); await t.page.locator('#create-first-environment').click();
    await t.page.locator('#environment-name').fill('Hive focused checks');
    await t.page.locator('#environment-repository').selectOption('fixture/hive');
    await t.page.locator('#environment-branch').fill('feature/hive');
    await t.page.locator('#environment-setup').fill('npm ci --ignore-scripts');
    await t.page.locator('#environment-test').fill('npm run test:hive');
    await t.page.locator('.environment-advanced summary').click();
    await t.page.locator('#environment-machine').selectOption('large'); await t.page.locator('#environment-network').selectOption('off');
    await t.page.locator('#save-environment').click();
    await t.page.waitForFunction(() => document.getElementById('environment-feedback').textContent.includes('Environment saved'));
    const created = t.fixture.environments[0];
    assert.deepEqual(t.fixture.requests.find(r => r.path === 'environments' && r.method === 'POST').body, { name: 'Hive focused checks', repository: 'fixture/hive', branch: 'feature/hive', setupCommand: 'npm ci --ignore-scripts', testCommand: 'npm run test:hive', machine: 'large', network: 'off' });
    assert.equal(t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 0);
    await t.screenshot('hive-cloud-environment-editor-390');
    await t.page.locator('#environment-name').fill('Hive verified setup'); await t.page.locator('#save-environment').click();
    await eventually(() => assert.equal(created.revision, 2));
    assert.equal(t.fixture.requests.find(r => r.path === 'environments/' + created.id && r.method === 'PATCH').body.expectedRevision, 1);
    await t.page.getByRole('button', { name: 'Edit Hive verified setup', exact: true }).waitFor();
    await t.page.locator('#environments-list').getByRole('button', { name: 'Duplicate', exact: true }).click();
    assert.equal(await t.page.locator('#environment-id').inputValue(), '');
    assert.equal(await t.page.locator('#environment-setup').inputValue(), 'npm ci --ignore-scripts');
    await t.page.locator('#save-environment').click(); await eventually(() => assert.equal(t.fixture.environments.length, 2));
    await t.page.waitForFunction(() => document.getElementById('use-environment').hidden === false);
    await t.page.locator('#use-environment').click(); await t.page.locator('#environments-dialog').waitFor({ state: 'hidden' });
    await t.page.locator('#task-options-dialog [data-close]').click();
    const selected = await t.page.locator('#coding-environment').inputValue(); assert.equal(selected, t.fixture.environments[1].id);
    await t.page.locator('#prompt').fill('Implement a focused improvement to the codebase'); await confirmCodingTask(t);
    await eventually(() => assert.equal(t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 1));
    assert.equal(t.fixture.requests.find(r => r.path === 'coding/runs' && r.method === 'POST').body.environmentId, selected);
    await openPanel(t, 'environments');
    await t.page.locator('.environment-card[data-environment-id="' + selected + '"]').getByRole('button', { name: 'Archive', exact: true }).click();
    await eventually(() => assert.equal(t.fixture.environments.length, 1));
    assert.equal(t.fixture.codingRuns[0].environment.name, 'Hive verified setup copy');
    assert.equal(t.fixture.codingRuns[0].environment.branch, 'feature/hive');
    assert.equal(t.fixture.requests.filter(r => /\/cancel$/.test(r.path)).length, 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('reviewing an inferred repository again keeps the explicitly chosen cloud profile for approval', async () => {
  const environment = cloudEnvironment({ repository: routeRepo });
  const fixture = discoveryFixture(({ reply }) => reply({ resolution: repoResolution(routeRepo) }));
  fixture.environments = [environment];
  const t = await open({ native: true, mobile: true, width: 390, conversation: 'alpha', fixture });
  try {
    const review = t.page.getByRole('dialog', { name: 'Conversation context' });
    const showReview = async () => {
      await t.page.getByRole('button', { name: 'Review task', exact: true }).click();
      await review.locator('#repository-discovery-status').getByText(new RegExp(routeRepo)).waitFor();
    };
    const starts = () => t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST');
    await t.page.locator('#prompt').fill('Fix the elevation calculation in the fixture/route-planner repository.');
    await showReview();
    await review.locator('#coding-environment').selectOption(environment.id);
    await closeTool(review);
    await showReview();
    assert.equal(await review.locator('#coding-environment').inputValue(), environment.id);
    assert.equal(starts().length, 0);
    await review.locator('#start-coding').click();
    await eventually(() => assert.equal(starts().length, 1));
    assert.deepEqual([starts()[0].body.repository, starts()[0].body.environmentId], [routeRepo, environment.id]);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('a stale cloud profile edit preserves the draft and displays the conflict', async () => {
  const environment = cloudEnvironment(), t = await open({ fixture: { environments: [environment] } });
  try {
    await openPanel(t, 'environments'); await t.page.getByRole('button', { name: 'Edit Hive development', exact: true }).click();
    await t.page.locator('#environment-test').fill('npm run test:hive:browser'); environment.revision = 2;
    await t.page.locator('#save-environment').click();
    await t.page.waitForFunction(() => document.getElementById('environment-feedback').textContent.includes('changed'));
    assert.equal(await t.page.locator('#environment-test').inputValue(), 'npm run test:hive:browser');
    assert.equal(environment.testCommand, 'npm run test:hive'); assert.equal(t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('completed expired work can restore a saved revision and preserves retry identity on mobile', async () => {
  const frozen = { ...cloudEnvironment({ id: 'archived-profile', branch: 'release/hive', setupCommand: 'npm ci --ignore-scripts' }), profileId: 'archived-profile' };
  const run = codingRun({ id: 'prior-task', status: 'completed', stage: 'completed', canContinue: false, environment: frozen, cloud: { state: 'expired', label: 'Cloud workspace expired' }, recovery: { action: 'restart', reason: 'The original workspace expired.' }, savedCheckpoint: { revision: 1, fileCount: 3, savedAt: now } });
  const t = await open({ width: 390, height: 844, mobile: true, fixture: developerFixture({ codingRuns: [run], environments: [cloudEnvironment({ id: 'archived-profile', branch: 'changed-branch', setupCommand: 'changed setup' })] }) });
  try {
    await openThread(t, 'Repository task'); await t.page.locator('.coding-run').getByRole('button', { name: 'Start again', exact: true }).click();
    assert.equal(await t.page.locator('#prompt').inputValue(), run.prompt);
    assert.equal(await t.page.locator('#coding-environment').isDisabled(), true);
    assert.match(await t.page.locator('#coding-environment').textContent(), /release\/hive/);
    assert.match(await t.page.locator('#coding-continue-label').textContent(), /original environment settings/);
    assert.equal(t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 0);
    await t.page.locator('.coding-run').getByRole('button', { name: 'Restore saved changes' }).click();
    assert.equal(await t.page.locator('#start-coding').textContent(), 'Restore and continue');
    assert.match(await t.page.locator('#coding-continue-label').textContent(), /saved revision 1 at its original commit/);
    t.fixture.environments = [];
    t.fixture.overrides.set('POST coding/runs', ({ reply }) => {
      t.fixture.overrides.delete('POST coding/runs');
      return reply({ error: 'The connection could not confirm the request.' }, 502);
    });
    await t.page.locator('#prompt').fill('Retry the original task and verify it'); await confirmCodingTask(t);
    await t.page.getByText('The connection could not confirm the request.', { exact: true }).waitFor();
    await confirmCodingTask(t);
    await eventually(() => assert.equal(t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 2));
    const [failed, call] = t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST');
    assert.equal(call.body.requestId, failed.body.requestId);
    assert.equal(call.body.retryFromRunId, 'prior-task'); assert.equal(call.body.restoreRevision, 1);
    assert.equal(Object.hasOwn(call.body, 'environmentId'), false);
    assert.equal(t.fixture.codingRuns[1].environment.branch, 'release/hive'); assert.equal(t.fixture.codingRuns[1].environment.setupCommand, 'npm ci --ignore-scripts');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('published coding review shows exact GitHub checks and prepares a follow-up only on explicit submit', async () => {
  const head = 'd'.repeat(40);
  const run = codingRun({ status: 'published', stage: 'Draft pull request created', canContinue: false, reviewReady: true, pullRequest: { url: 'https://github.com/fixture/hive/pull/42', number: 42, headSha: head } });
  const overrides = new Map([['GET coding/runs/' + run.id + '/checks', ({ reply, url }) => {
    assert.equal(url.searchParams.get('revision'), String(run.revision));
    return reply({ headSha: head, headChanged: false, url: run.pullRequest.url + '/checks', checks: [
      { id: 11, name: 'Lint', status: 'completed', conclusion: 'success', canInvestigate: false },
      { id: 22, name: 'Unit tests', status: 'completed', conclusion: 'failure', canInvestigate: true },
    ] });
  }]]);
  const t = await open({ width: 320, height: 750, mobile: true, fixture: developerFixture({ codingRuns: [run], codingFiles: { [run.id]: [{ path: 'src/app.js', operation: 'modify' }] }, overrides }) });
  try {
    await openThread(t, 'Repository task');
    await t.page.getByRole('button', { name: 'Review changes', exact: true }).click();
    const review = t.page.getByRole('dialog', { name: 'Review changes', exact: true });
    await review.getByRole('heading', { name: 'GitHub checks' }).waitFor();
    await review.getByText('Commit ' + head.slice(0, 12), { exact: true }).waitFor();
    await review.getByText('Passed', { exact: true }).waitFor();
    const failure = review.getByRole('listitem').filter({ hasText: 'Unit tests' });
    await failure.getByRole('button', { name: 'Investigate failed check' }).click();
    await t.page.getByRole('button', { name: 'Review task', exact: true }).click();
    await t.page.getByRole('button', { name: 'Work on follow-up', exact: true }).waitFor();
    assert.equal(t.fixture.requests.filter(entry => entry.path === 'coding/runs' && entry.method === 'POST').length, 0);
    assert.match(await t.page.locator('#prompt').inputValue(), /fix the failed GitHub check/);
    await confirmCodingTask(t);
    await eventually(() => assert.equal(t.fixture.requests.filter(entry => entry.path === 'coding/runs' && entry.method === 'POST').length, 1));
    const { body } = t.fixture.requests.find(entry => entry.path === 'coding/runs' && entry.method === 'POST');
    assert.equal(body.retryFromRunId, run.id);
    assert.equal(body.restoreRevision, run.revision);
    assert.equal(body.checkId, 22);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('task tabs preserve keyboard focus during progress and expose real command output and changed files', async () => {
  const run = codingRun(), t = await open({ fixture: developerFixture({ codingRuns: [run], codingFiles: { 'coding-1': [{ path: 'src/app.js', operation: 'modify' }] } }) });
  try {
    await openThread(t, 'Repository task'); await t.page.getByRole('tab', { name: 'Activity', exact: true }).click();
    run.activity.push({ label: 'Running focused checks', detail: 'Executed npm run test:hive.' }); run.updatedAt += 1;
    await t.page.waitForFunction(() => document.getElementById('task-coding-1-activity')?.textContent.includes('Running focused checks'), undefined, { timeout: 10000 });
    assert.equal(await t.page.getByRole('tab', { name: 'Activity', exact: true }).getAttribute('aria-selected'), 'true');
    assert.equal(await t.page.getByRole('tab', { name: 'Activity', exact: true }).evaluate(el => document.activeElement === el), true);
    Object.assign(run, { status: 'completed', stage: 'completed', summary: 'Ready for review.', reviewReady: true, canContinue: true, revision: 2, checks: [{ command: 'npm run test:hive', exitCode: 1, status: 'completed', outcome: 'failed', output: 'A meaningful check failed.' }], changes: { added: 0, modified: 1, deleted: 0 } });
    await t.page.waitForFunction(() => document.querySelector('.coding-run .message-status')?.textContent === 'Ready to review', undefined, { timeout: 10000 });
    await t.page.getByRole('tab', { name: 'Checks', exact: true }).click();
    await t.page.locator('#task-coding-1-checks .coding-check summary').click();
    assert.match(await t.page.locator('#task-coding-1-checks .coding-check pre').textContent(), /meaningful check failed/);
    await t.page.getByRole('tab', { name: 'Changes', exact: true }).click(); await t.page.locator('#task-coding-1-changes .task-file').waitFor();
    await t.page.locator('#task-coding-1-changes .task-file summary').click();
    await t.page.waitForFunction(() => document.querySelector('#task-coding-1-changes .task-file pre').textContent.includes('+ after'));
    assert.equal(t.fixture.requests.filter(r => /\/publish$/.test(r.path)).length, 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('refreshing one task keeps a different task’s open diff and avoids fetching it again', async () => {
  const saved = codingRun({ id: 'coding-saved', createdAt: now - 60000, status: 'completed', stage: 'completed',
    reviewReady: true, summary: 'Earlier result.' });
  const active = codingRun();
  const t = await open({ fixture: developerFixture({ codingRuns: [saved, active],
    codingFiles: { 'coding-saved': [{ path: 'src/app.js', operation: 'modify' }] } }) });
  try {
    await openThread(t, 'Repository task');
    const card = t.page.locator('[data-run-id="coding-saved"]');
    await card.locator('.task-switch').click();
    await card.getByRole('tab', { name: 'Changes' }).click();
    await card.locator('.task-file summary').click();
    await t.page.waitForFunction(() => document.querySelector('[data-run-id="coding-saved"] .task-file pre')?.textContent.includes('+ after'));
    await card.locator('.task-file').evaluate(el => { window.__hiveSavedDiff = el; });
    active.summary = 'The active task progressed.'; active.updatedAt++;
    await t.page.getByText(active.summary, { exact: true }).waitFor({ timeout: 10000 });
    assert.equal(await card.locator('.task-file').evaluate(el => el.open && el === window.__hiveSavedDiff), true);
    assert.equal(t.fixture.requests.filter(call => call.path === 'coding/runs/coding-saved/diff').length, 1);
  } finally { await t.close(); }
});

test('cloud storage upgrade keeps default coding available and gives an identity confirmation action', async () => {
  const t = await open({ fixture: developerFixture({ environmentsReady: false }) });
  try {
    await openThread(t, 'Repository task'); await t.page.locator('#prompt').fill('Fix the repository bug in the default workspace');
    assert.equal(await t.page.locator('#start-coding').isEnabled(), true);
    t.fixture.overrides.set('POST setup', ({ reply }) => reply({ code: 'identity_confirmation_required', error: 'Confirm your identity to prepare cloud environment settings.' }, 403));
    await t.page.locator('#composer-options').click(); await t.page.locator('#manage-environments').click(); await t.page.locator('#upgrade-environments').click();
    const link = t.page.locator('#environments-feedback').getByRole('link', { name: 'Confirm identity in InFlite' }); await link.waitFor();
    assert.equal(await link.getAttribute('href'), '/#settings=account-confirm');
    assert.equal(await t.page.locator('#new-environment').isDisabled(), true);
    t.fixture.overrides.delete('POST setup'); await t.page.locator('#upgrade-environments').click();
    await t.page.locator('#environments-upgrade').waitFor({ state: 'hidden' }); assert.equal(await t.page.locator('#new-environment').isEnabled(), true);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('owner changes clear environment scripts, selected profiles and late environment responses', async () => {
  const environment = cloudEnvironment({ name: 'OWNER A PRIVATE PROFILE', setupCommand: 'echo OWNER_A_PRIVATE_SETUP' });
  const t = await open({ fixture: developerFixture({ environments: [environment] }) }); let release;
  try {
    await openThread(t, 'Repository task'); await t.page.locator('#composer-options').click(); await t.page.locator('#coding-environment').selectOption(environment.id);
    await t.page.locator('#manage-environments').click(); await t.page.getByRole('button', { name: 'Edit OWNER A PRIVATE PROFILE', exact: true }).click();
    const delayed = new Promise(resolve => { release = resolve; }); let held = false;
    t.fixture.overrides.set('GET environments', async ({ reply, owner }) => { held = true; t.fixture.overrides.delete('GET environments'); await delayed; try { return await reply({ environments: [environment], ready: true }, 200, owner); } catch {} });
    await t.page.locator('#environments-dialog [data-close]').click(); await t.page.locator('#task-options-dialog [data-close]').click(); await openPanel(t, 'environments'); await eventually(() => assert.equal(held, true));
    t.fixture.owner = 'owner-b'; t.fixture.environments = []; t.fixture.conversations = []; t.fixture.messages = {}; t.fixture.codingRuns = [];
    await t.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await t.page.waitForFunction(() => !document.body.classList.contains('session-check') && document.getElementById('conversation-title').textContent === 'New conversation'); release();
    await t.page.waitForTimeout(40);
    assert.equal(await t.page.locator('#environment-setup').inputValue(), ''); assert.equal(await t.page.locator('#environment-name').inputValue(), '');
    assert.doesNotMatch(await t.page.locator('body').textContent(), /OWNER A PRIVATE PROFILE|OWNER_A_PRIVATE_SETUP/);
    assert.equal(await t.page.locator('#coding-environment').inputValue(), ''); assert.deepEqual(t.errors, []);
  } finally { release?.(); await t.close(); }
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


for (const switchEditor of [false, true]) test('a delayed cloud profile save preserves ' + (switchEditor ? 'a different editor draft' : 'newer input in the same editor'), async () => {
  const environment = cloudEnvironment(), t = await open({ fixture: { environments: [environment] } }); let release;
  try {
    await openPanel(t, 'environments'); await t.page.getByRole('button', { name: 'Edit Hive development', exact: true }).click();
    const delayed = new Promise(resolve => { release = resolve; }); let held = false;
    t.fixture.overrides.set('PATCH environments/environment-hive', async ({ reply, body }) => { held = true; t.fixture.overrides.delete('PATCH environments/environment-hive'); await delayed; Object.assign(environment, body, { revision: 2 }); return reply({ environment }); });
    await t.page.locator('#environment-setup').fill('npm ci --ignore-scripts'); await t.page.locator('#save-environment').click(); await eventually(() => assert.equal(held, true));
    if (switchEditor) { await t.page.locator('#cancel-environment-edit').click(); await t.page.locator('#new-environment').click(); await t.page.locator('#environment-name').fill('A separate unsaved environment'); }
    await t.page.locator('#environment-setup').fill('npm ci --ignore-scripts && npm run build');
    release(); await t.page.waitForFunction(() => !document.getElementById('save-environment').disabled);
    assert.equal(await t.page.locator('#environment-setup').inputValue(), 'npm ci --ignore-scripts && npm run build');
    assert.equal(environment.setupCommand, 'npm ci --ignore-scripts');
    if (switchEditor) { assert.equal(await t.page.locator('#environment-name').inputValue(), 'A separate unsaved environment'); assert.equal(await t.page.locator('#environment-id').inputValue(), ''); }
    else {
      assert.match(await t.page.locator('#environment-feedback').textContent(), /newer edits have not been saved/);
      await t.page.locator('#save-environment').click(); await eventually(() => assert.equal(environment.revision, 3));
      assert.equal(t.fixture.requests.filter(r => r.path === 'environments/environment-hive' && r.method === 'PATCH')[1].body.expectedRevision, 2);
    }
    assert.deepEqual(t.errors, []);
  } finally { release?.(); await t.close(); }
});

test('an older environment list cannot resurrect an archived profile after a newer refresh', async () => {
  const environment = cloudEnvironment(), t = await open({ fixture: { environments: [environment] } }); let release;
  try {
    await openPanel(t, 'environments'); await t.page.getByRole('button', { name: 'Edit Hive development', exact: true }).waitFor();
    await t.page.locator('#environments-dialog [data-close]').click(); await t.page.locator('#environments-dialog').waitFor({ state: 'hidden' });
    const delayed = new Promise(resolve => { release = resolve; }); let held = false;
    t.fixture.overrides.set('GET environments', async ({ reply }) => { held = true; t.fixture.overrides.delete('GET environments'); await delayed; return reply({ environments: [environment], ready: true }); });
    await openPanel(t, 'environments'); await eventually(() => assert.equal(held, true));
    await t.page.locator('#environments-list').getByRole('button', { name: 'Archive', exact: true }).click();
    await t.page.waitForFunction(() => document.querySelectorAll('#environments-list .environment-card').length === 0);
    release(); await t.page.waitForTimeout(60);
    assert.equal(await t.page.locator('#environments-list .environment-card').count(), 0); assert.equal(t.fixture.environments.length, 0);
    assert.doesNotMatch(await t.page.locator('#coding-environment').textContent(), /Hive development/); assert.deepEqual(t.errors, []);
  } finally { release?.(); await t.close(); }
});

test('new task dispatch locks repository and environment selection while its conversation is being created', async () => {
  const t = await open({ fixture: { environments: [cloudEnvironment({ repository: 'fixture/other' })] } }); let release;
  try {
    await selectRepository(t, 'fixture/hive');
    const delayed = new Promise(resolve => { release = resolve; }); let held = false;
    t.fixture.overrides.set('POST conversations', async ({ reply, body }) => { held = true; await delayed; const conversation = { ...body, id: 'pending-conversation', created_at: now }; t.fixture.conversations.push(conversation); t.fixture.messages[conversation.id] = []; return reply({ conversation }, 201); });
    await t.page.locator('#prompt').fill('Fix a code bug in the selected repository'); await confirmCodingTask(t); await eventually(() => assert.equal(held, true));
    assert.equal(await t.page.locator('#repository').isDisabled(), true); assert.equal(await t.page.locator('#coding-environment').isDisabled(), true);
    await t.page.locator('#task-options-dialog [data-close]').click();
    await openPanel(t, 'environments'); await t.page.locator('#environments-list .environment-use').waitFor();
    assert.equal(await t.page.locator('#environments-list .environment-use').isEnabled(), false);
    release(); await eventually(() => assert.equal(t.fixture.requests.filter(r => r.path === 'coding/runs' && r.method === 'POST').length, 1));
    assert.equal(await t.page.locator('#repository').inputValue(), 'fixture/hive');
    assert.equal(t.fixture.requests.find(r => r.path === 'coding/runs' && r.method === 'POST').body.conversationId, 'pending-conversation');
    assert.deepEqual(t.errors, []);
  } finally { release?.(); await t.close(); }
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

test('mobile Hive keeps mode controls in one row and shows useful starters without opening Suggestions', async () => {
  const t = await open({ native: true, shellLayout: true, wallpaper: true, mobile: true, width: 390, height: 844 });
  try {
    const { page } = t;
    const welcome = page.locator('.welcome'), suggestions = welcome.getByRole('button', { name: 'Suggestions' });
    const starters = welcome.locator('[data-starter]');
    assert.equal(await suggestions.getAttribute('aria-expanded'), 'false');
    assert.equal(await welcome.locator('.mode-caption, .starter small, h2').count(), 0);
    const extras = welcome.locator('#hive-more');
    assert.equal(await extras.isVisible(), false);
    assert.equal(await welcome.locator('[data-starter]:visible').count(), 3);
    const bounds = await welcome.locator('.welcome-bar').boundingBox();
    assert.ok(bounds.height >= 44 && bounds.height <= 48, 'the controls take one touch target');
    await suggestions.click();
    assert.equal(await extras.isVisible(), true);
    await extras.getByRole('button', {name: 'Draft an email'}).focus();
    await page.keyboard.press('Escape');
    assert.equal(await extras.isVisible(), false);
    assert.ok(await suggestions.evaluate(el => el === document.activeElement));

    await suggestions.focus();
    await page.keyboard.press('Enter');
    assert.equal(await suggestions.getAttribute('aria-expanded'), 'true');
    assert.equal(await welcome.locator('[data-starter]:visible').count(), 3);
    await page.keyboard.press('Tab');
    assert.ok(await starters.first().evaluate(button => button === document.activeElement));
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
    assert.equal(await welcome.getByRole('button', { name: 'Recent runs' }).isVisible(), true);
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
    assert.equal(await page.locator("#fitness-consent").isChecked(),false);
    assert.equal(await page.locator("#fitness-control").evaluate(el=>el.hidden),false);
    await prompt.fill("My unfinished question");
    assert.equal((await handoff()).ok,false);
    assert.equal(await prompt.inputValue(),"My unfinished question");
    assert.deepEqual(t.errors,[]);
  } finally {await t.close();}
});

// The browser suite uses synthetic input and a disconnected provider.
async function localFixture(width, connected = false, handoffs = false) {
  const t = await open({ native: true, wallpaper: true, shellLayout: true, width, height: 844,
    mobile: width < 600, handoffs, fixture: { connected } });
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
        } else if (message.load) reply({ type:'ready' });
        else if (message.text === 'Wait here') window.finishLocal = () => reply({type:'result', text:'Late output'});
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
  await page.locator('[data-chat-mode=local]:visible').click();
  await page.waitForFunction(()=>document.getElementById('send').textContent==='Local');
}

test('Hive Local recovery keeps the latest draft private, bound to the account and clearable', async () => {
  const t=await localFixture(390,true), p=t.page;
  p.setDefaultTimeout(6000);
  try {
    await p.locator('[data-chat-mode=local]:visible').click();
    const text='Private 🐝 draft\n  with spaces ';
    await p.locator('#prompt').fill('older edit');
    await p.locator('#prompt').fill(text);
    assert.equal(await p.evaluate(async()=> (await window.fixtureHiveFlush()).lost),1);
    const saved=await p.evaluate(()=>[sessionStorage.getItem('ifl:hive:resume:v1'),JSON.stringify(localStorage)]);
    assert.ok(saved[0]);
    assert.doesNotMatch(JSON.stringify(saved),/Private|older edit|draft|with spaces/);
    await p.evaluate(()=>localStorage.setItem('inflite-hive-chat-mode','web'));
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),text);
    assert.equal(await p.locator('[data-chat-mode=local]:visible').getAttribute('aria-pressed'),'true');
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    await p.locator('#prompt').fill('');
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('ifl:hive:resume:v1')),null);
    await p.locator('#prompt').fill('Web draft must not be saved here');
    await p.evaluate(()=>window.fixtureHiveFlush());
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('ifl:hive:resume:v1')),null);
    await p.locator('[data-chat-mode=local]:visible').click();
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

test('Hive Local recovery handles Auto, honours the original thread and expires after 30 minutes',async()=>{
  const t=await open({native:true,conversation:'alpha',width:390,height:844,mobile:true}),p=t.page;
  p.setDefaultTimeout(7000);
  try {
    await enableWriting(p);
    await p.locator('[data-chat-mode=auto]:visible').click();
    const draft='Make this friendlier: Please confirm the new time.';
    await p.locator('#prompt').fill(draft);
    assert.equal(await p.locator('#send').textContent(),'Local');
    // Do not call flush before the reload. The browser can discard a page
    // without giving the framework a chance to finish its own cleanup.
    await reloadHive(p);
    assert.equal(await p.locator('#prompt').inputValue(),draft);
    assert.equal(await p.locator('[data-chat-mode=local]:visible').getAttribute('aria-pressed'),'true');
    await p.goto(ORIGIN+'/hive?conversation=beta');
    await p.locator('[data-hive-ready="true"]').waitFor();
    assert.equal(await p.locator('#prompt').inputValue(),'');
    assert.doesNotMatch(await p.locator('#messages').innerText(),/confirm the new time/);
    await p.locator('[data-chat-mode=local]:visible').click();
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
    await p.getByRole('button',{name:'New conversation',exact:true}).first().click();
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
  if (separateScreenshots) test('Hive Local WebKit download screenshots at '+width, async () => {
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
      const pack = {id:'writing',bytes:size,sha256:Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')};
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
    assert.equal(await submit.innerText(),'Local');
    assert.equal(await p.locator('#background-answer').isVisible(),false);
    await submit.click();
    const sheet = p.locator('#local-dialog[open]');
    await p.locator('#local-output').waitFor({timeout:4000});
    assert.equal(await p.locator('#local-output').inputValue(),'72 / 4 = 18');
    await closeTool(sheet);
    assert.equal(await draft.inputValue(),'Calculate: 72 / 4');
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
    assert.equal(await send.innerText(),'Send');
    await manage();
    await p.locator('#local-background').check();
    await p.locator('[data-pack=writing][data-operation=remove]').waitFor({timeout:4000});
    await closeTool(sheet);
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Local');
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
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Local');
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
    assert.equal(await send.innerText(),'Send');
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
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Local',null,{timeout:4000});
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

for (const width of [320,390,1280]) test('Hive Local and Web switch inline, keep the keyboard clear and never sync local turns at '+width,async()=>{
  const t=await localFixture(width,true), p=t.page;
  p.setDefaultTimeout(5500);
  try {
    const mode=value=>p.locator('[data-chat-mode='+value+']:visible');
    const send=p.locator('#send'), prompt=p.locator('#prompt');
    assert.equal(await mode("auto").getAttribute('aria-pressed'),'true');
    await mode('local').click();
    assert.equal(await mode("local").getAttribute('aria-pressed'),'true');
    await prompt.fill('What does a rain cloud look like?');
    assert.equal(await send.innerText(),'Set up');
    await send.click();
    await p.locator('#local-library').waitFor();
    assert.deepEqual(await p.evaluate(()=>window.localCalls),[]);
    await p.locator('#local-background').check();
    await p.locator('[data-pack=writing][data-operation=remove]').waitFor();
    await closeTool(p.locator('#local-dialog[open]'));
    assert.equal(await send.innerText(),'Local');
    await prompt.fill('');
    const geometry=await p.evaluate(()=>{
      const pick= document.querySelector('.welcome .chat-segments').getBoundingClientRect();
      const suggestions=document.querySelector('.welcome .suggestions-toggle').getBoundingClientRect();
      return {x:pick.left, right:pick.right, y: pick.top, h:pick.height, end:suggestions.right, sy:suggestions.top, sh:suggestions.height};
    });
    assert.ok(geometry.right<=width && geometry.h>=44,JSON.stringify(geometry));
    if(width<600) {
      assert.ok(geometry.end<=geometry.x && Math.abs(geometry.y+geometry.h/2-geometry.sy-geometry.sh/2)<=1, JSON.stringify(geometry));
      assert.ok((await p.locator('#composer').boundingBox()).height <= 56);
    }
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
    assert.deepEqual(await p.evaluate(()=>window.localCalls.at(-1)[1].previous),{prompt:'What does a rain cloud look like?',answer:'The forecast has changed and it is raining.'});
    assert.equal(await p.evaluate(()=>window.localCalls.filter(([,v])=>v.load==='writing').length),1);
    await prompt.fill('Wait here');
    await send.click();
    await p.waitForFunction(()=>!!window.finishLocal);
    assert.equal(await mode('web').isDisabled(),true);
    await p.locator('#stop-response').click();
    await p.getByRole('button',{name:'Retry locally'}).waitFor();
    await p.evaluate(()=>window.finishLocal());
    assert.doesNotMatch(await p.locator('#messages').innerText(),/Late output/);
    assert.equal(await p.evaluate(()=>window.__hiveStream.requests.length),0);
    await mode('web').click();
    await prompt.fill('Make this friendlier: Please confirm.');
    assert.equal(await send.innerText(),'Send');
    await send.click();
    await p.waitForFunction(()=>window.__hiveStream.requests.length===1);
    assert.doesNotMatch(JSON.stringify([t.fixture.requests,await p.evaluate(()=>window.__hiveStream.requests)]),/rain cloud|forecast has changed|Why is that|Wait here/);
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
    await p.locator('[data-chat-mode=local]:visible').click();
    const prompt = p.locator('#prompt'), send = p.locator('#send');
    const ask = async (text, index) => {
      await prompt.fill(text);
      assert.equal(await send.innerText(), 'Local');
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
    await p.locator('[data-chat-mode=local]:visible').click();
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

test('Hive Local uses app data ahead of installed Writing and keeps it out of model history and Web', async () => {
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
    await p.locator('[data-chat-mode=local]:visible').click();
    const prompt = p.locator('#prompt'), send = p.locator('#send');
    await p.waitForFunction(() => document.getElementById('send').textContent === 'Local');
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
    await p.locator('[data-chat-mode=web]:visible').click();
    await prompt.fill('What causes a rainbow?');
    await send.click();
    await p.waitForFunction(() => window.__hiveStream.requests.length === 1);
    assert.doesNotMatch(JSON.stringify(await p.evaluate(() => window.__hiveStream.requests)), /Norwich|Rain showers|weather like/);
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
    await p.locator('[data-chat-mode=local]:visible').click();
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
    await p.locator('[data-chat-mode=local]:visible').click();
    for (const [i,text,expected] of [[0,'What’s 72 ÷ 4?', /72 ÷ 4 = 18/], [1,'Find dates: Lunch Friday at 12:30. Bring a drink.',/^Lunch Friday at 12:30\.$/]]) {
      await p.locator('#prompt').fill(text);
      assert.equal(await p.locator('#send').innerText(),'Local');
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
    await p.locator('[data-chat-mode=local]:visible').click();
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Local');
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
    await p.locator('[data-chat-mode=local]:visible').click();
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
  if (separateScreenshots) test('Hive Local WebKit day brief screenshots at '+width, async () => {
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
    await p.locator('[data-chat-mode=local]:visible').click();
    await p.waitForFunction(()=>document.getElementById('send').textContent==='Local');
    const prompt=p.locator('#prompt'),send=p.locator('#send');
    await prompt.fill('Can I fit my training in tomorrow?');
    await send.click();
    await p.locator('.day-brief').waitFor();
    await p.waitForFunction(()=>!!window.finishRanking);
    assert.match(await p.locator('.day-brief').innerText(),/10:00–11:00/);
    assert.doesNotMatch(await p.locator('.day-brief').innerText(),/Hive Local suggests/);
    await p.evaluate(()=>window.finishRanking());
    await p.locator('[data-device] [data-status=completed]').waitFor();
    const text=await p.locator('.day-brief').innerText();
    assert.match(text,/Hive Local suggests 12:00/);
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
    await p.locator('[data-chat-mode=local]:visible').click();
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
    await p.locator('[data-chat-mode=local]:visible').click();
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

for(const width of [320,390,1190]) test('Hive Local shows inbox evidence and answers follow-ups without invented actions at '+width,async()=>{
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
    await p.locator('[data-chat-mode=local]:visible').click();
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
    await p.locator('[data-chat-mode=local]:visible').click();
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
    await p.locator('[data-chat-mode=local]:visible').click();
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

test('a background answer consumes only its own draft and Fitness consent after switching threads', async () => {
  const t = await open({ width: 1200, conversation: 'alpha',
    fixture: { runsHealth: { ready: true, backgroundAvailable: true } },
  });
  const { page, fixture } = t;
  let release, submitted;
  const delayed = new Promise(resolve => { release = resolve; });
  try {
    fixture.overrides.set('POST runs', async ({ body, reply }) => {
      submitted = body;
      await delayed;
      return reply({ run: { id: body.requestId, conversationId: body.conversationId, kind: 'background', status: 'queued' } }, 202);
    });
    await page.locator('#prompt').fill('How was my heart rate on my last ride?');
    await page.locator('#composer-options').click();
    const context = page.getByRole('dialog', { name: 'Conversation context' });
    await context.locator('#fitness-consent').check();
    await context.locator("[data-close]").click();
    await page.locator('#background-answer').click();
    await eventually(() => assert.equal(submitted?.includeFitness, true));
    await openThread(t, 'Beta planning');
    await page.locator('#prompt').fill('Keep this next draft');
    release();
    await page.locator('#send:enabled').waitFor();
    assert.equal(await page.locator('#prompt').inputValue(), 'Keep this next draft');
    await openThread(t, 'Alpha research');
    assert.equal(await page.locator('#prompt').inputValue(), '');
    assert.equal(await page.locator('#fitness-consent').isChecked(), false);
    assert.deepEqual(t.errors, []);
  } finally { release(); await t.close(); }
});

test('an accepted first background answer does not reappear in the next new conversation', async () => {
  const t = await open({ width: 1200, fixture: { runsHealth: { ready: true, backgroundAvailable: true } } });
  const { page, fixture } = t;
  try {
    fixture.overrides.set('POST runs', ({ body, reply }) => {
      const run = { id: body.requestId, conversationId: body.conversationId, kind: 'background', status: 'completed', revision: 1, title: 'Summary' };
      fixture.overrides.set('GET runs/background/' + run.id, ({ reply: detail }) => detail({ run, events: [], nextAfter: 0, hasMore: false }));
      return reply({ run }, 202);
    });
    await page.locator('#prompt').fill('Summarise the notes in the background');
    await page.locator('#background-answer').click();
    const timeline = page.getByRole('dialog', { name: 'Run timeline' });
    await timeline.locator('[data-close]').first().click();
    assert.equal(await page.locator('#prompt').inputValue(), '');
    await page.locator('#new-chat').click();
    await page.waitForFunction(() => document.getElementById('conversation-title').textContent === 'New conversation');
    assert.equal(await page.locator('#prompt').inputValue(), '');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
