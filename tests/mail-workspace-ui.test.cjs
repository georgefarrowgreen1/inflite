// The real Mail entry, list, isolated reader and native compose/viewer run with
// the existing demo Mail transport. No service or personal mailbox is contacted.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve, extname } = require('node:path');
const { chromium, webkit } = require('playwright');
const PUBLIC = resolve(__dirname, '../today/public'), MAIL = resolve(__dirname, '../email/public/roof'), ORIGIN = 'http://kit.test';
let browser, routeMail;
before(async () => {
  ({ routeMail } = await import('../../georgefarrowgreen/.tools/tests/mocks/mailmock.mjs'));
  browser = process.env.WEB_UI_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
});
after(async () => browser?.close());
const fixture = `import * as ui from '/roof/ui.js';import {createSheets} from '/roof/sheet.js';import {mount} from '/mail/roof/mail.js';
const T=window.T={provider:null,headers:[],navigations:[],toasts:[],changes:0,active:true,owner:'owner-a',removed:0},controller=new AbortController();
const listeners=new Map();T.emit=event=>{for(const fn of listeners.get(event)||[])fn()};
const F={ui,signal:controller.signal,route:{kind:'tab',tab:'workspace'}};F.sheet=createSheets(F);
const root=document.getElementById('mail'),slot=document.getElementById('slot');
const fw=T.fw={ui,signal:controller.signal,theme:()=> 'light',on:(event,fn)=>{const subs=listeners.get(event)||new Set();listeners.set(event,subs);subs.add(fn);return()=>subs.delete(fn)},visible:()=>!root.hidden,toast:s=>T.toasts.push(s),
 session:{user:{id:T.owner},lost(){},hubAgain(){}},header:{set:s=>T.headers.push(s)},
 search:{provide:p=>{T.search=p;return()=>{T.search=null}}},lazy:fn=>T.holdLazy?new Promise(r=>T.lazyRelease=()=>r(fn(''))):fn(''),
 sheet:{open:spec=>F.sheet.open({...spec,app:'mail'})},
 nav:{depth:()=>0,href:(key,id)=>key==='thread'?'/mail/#thread='+id:'/mail/',section:lens=>T.go(lens==='inbox'?'/mail/':'/mail/#'+lens),
 go:path=>T.go(path),back:()=>T.go('/mail/')},
 workspace:{enabled:true,active:()=>T.active,provide:p=>{T.provider=p;return()=>{T.removed++;T.provider=null}},changed:()=>T.changes++}};
T.instance=await mount(root,fw);T.go=path=>{T.navigations.push(path);let hash=path.split('#')[1]||'',id=new URLSearchParams(hash).get('thread');T.route=id?{key:'thread',arg:id,section:'inbox'}:{key:hash||'inbox',section:({people:'inbox',updates:'inbox',drafts:'sent'})[hash]||hash||'inbox'};return T.instance.show(T.route)};
T.openSettings=()=>T.instance.settingsPanel({...fw,sheet:{open:spec=>F.sheet.open({...spec,app:'settings'})}},()=>true);
await T.go('/mail/');await T.instance.workspace();
T.setPane=async pane=>{T.instance.hide();const full=document.getElementById('full');slot.hidden=!pane;full.hidden=pane;root.classList.toggle('ifl-in-pane',pane);(pane?slot:full).append(root);await T.instance.show(T.route);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))};
T.abort=()=>{controller.abort();T.instance.unmount()};T.ready=true;
`;
async function open({ width = 1440, paneWidth = 500, access = 'ok', owner = 'owner-a', emptyMailbox = false, origin = ORIGIN } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), unknown = [];
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.protocol === 'blob:') return r.continue();
    if (u.origin !== origin) { unknown.push(u.href); return r.abort(); }
    const p = u.pathname;
    if (p === '/') return r.fulfill({ contentType: 'text/html', body: `<!doctype html><html data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/roof/roof.css"><link rel="stylesheet" href="/mail/roof/mail.css"><link rel="stylesheet" href="/mail/roof/reader.css"><link rel="stylesheet" href="/mail/roof/mailsheets.css"><link rel="stylesheet" href="/mail/roof/workspace.css"><link rel="stylesheet" href="/fixture.css"><script type="module" src="/fixture.js"></script></head><body data-app="mail"><button id="focus">Mail actions</button><section id="slot" class="ws-module-slot" data-workspace-slot="mail"><div class="m-mail ifl-in-pane" id="mail"></div></section><section id="full"></section></body></html>` });
    if (p === '/fixture.js') return r.fulfill({ contentType: 'text/javascript', body: fixture });
    if (p === '/fixture.css') return r.fulfill({ contentType: 'text/css', body: `body{padding:20px;margin:0}#slot{width:${paneWidth}px;max-width:100%;height:740px;overflow:auto;border-radius:24px;background:var(--ifl-surface)}#full{width:100%}#mail{box-sizing:border-box}` });
    const base = p.startsWith('/mail/roof/') ? MAIL : PUBLIC, path = p.startsWith('/mail/roof/') ? p.slice('/mail/roof'.length) : p, file = resolve(base, '.' + decodeURIComponent(path));
    if (!file.startsWith(base + '/') || !existsSync(file)) { unknown.push(p); return r.fulfill({ status: 404, body: '' }); }
    return r.fulfill({ contentType: ({ '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' })[extname(file)] || 'application/octet-stream', body: readFileSync(file) });
  });
  const mail = await routeMail(ctx, { origin, access, owner });
  if (origin.startsWith('https:')) await ctx.route('https://email.kit.test/**', mail.handle);
  if (emptyMailbox) mail.msgs.length = 0;
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin); await page.waitForFunction(() => window.T?.ready);
  const clean = async () => {
    assert.deepEqual(errors, []); assert.deepEqual(unknown, []);
    assert.ok(mail.log.every(r => !/^\/api\/messages\/[^/]+$/.test(r.path)), 'Root never fetches a message body');
    assert.equal(mail.sends.length, 0, 'an OS action never sends a message');
  };
  return { ctx, page, mail, clean };
}

test('Mail empty tabs match the position and style of the Updates message', async () => {
  const t = await open({ width: 390, emptyMailbox: true });
  try {
    const { page } = t;
    await page.evaluate(() => T.setPane(false));
    const list = page.locator('.ml-list');
    // (the height alike among tabs with the same controls above: Inbox's and Sent's splits, or none)
    let reference;
    const heights = {};
    for (const [view, title] of [['updates', 'No updates waiting'], ['inbox', 'All caught up'], ['people', 'All caught up'], ['later', 'Nothing in Later'], ['done', 'Nothing done yet'],
      ['sent', 'Nothing sent yet'], ['drafts', 'No drafts'], ['trash', 'Trash is empty']]) {
      await page.evaluate(path => T.go(path), view === 'inbox' ? '/mail/' : `/mail/#${view}`);
      // (Inbox's tab keeps the split last chosen: All is chosen under it)
      if (view === 'inbox') await list.locator('.ml-folder[data-folder=inbox]').click();
      const message = list.getByText(title, { exact: true });
      await message.waitFor();
      const layout = await message.evaluate(node => {
        const rect = node.getBoundingClientRect(), list = node.closest('.ml-list').getBoundingClientRect();
        const style = getComputedStyle(node);
        return { y: rect.top - list.top, center: rect.left + rect.width / 2 - list.left,
          font: style.font, color: style.color };
      });
      reference ??= layout;
      const split = await list.locator('.ml-folders').isVisible();
      heights[split] ??= layout.y;
      assert.ok(Math.abs(layout.center - reference.center) < 1, `${view} centers its message`);
      assert.equal(layout.y, heights[split], `${view} puts its message at the same height`);
      assert.equal(layout.font, reference.font);
      assert.equal(layout.color, reference.color);
      assert.equal(await list.locator('.ml-rows :is(svg, p)').count(), 0);
    }
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail keeps the visible conversation in place when new mail arrives above it', async () => {
  const t = await open({ width: 390, paneWidth: 390 });
  try {
    const { page, mail } = t;
    await page.locator('.ml-row[data-thread="t-1"]').waitFor();
    const original = mail.msgs[0];
    for (let i = 1; i <= 10; i++) {
      mail.msgs.push({ ...original, id: `older-${i}`, threadId: `older-${i}`, subject: `Older conversation ${i}`, date: original.date - i * 60000 });
    }
    await page.evaluate(() => T.emit('visible'));
    await page.locator('.ml-row[data-thread="older-10"]').waitFor();
    const before = await page.locator('#slot').evaluate(slot => {
      slot.style.height = '340px';
      slot.style.overflowAnchor = 'none';
      slot.scrollTop = 240;
      const top = slot.getBoundingClientRect().top;
      const row = [...slot.querySelectorAll('.ml-row')].find(el => el.getBoundingClientRect().bottom > top);
      return { id: row.dataset.thread, y: row.getBoundingClientRect().top, scroll: slot.scrollTop };
    });
    mail.msgs.push({ ...original, id: 'just-arrived', threadId: 'just-arrived', subject: 'Just arrived', date: original.date + 60000 });
    await page.evaluate(() => T.emit('visible'));
    await page.locator('.ml-row[data-thread="just-arrived"]').waitFor();
    const after = await page.locator('#slot').evaluate((slot, id) => ({
      y: slot.querySelector(`.ml-row[data-thread="${CSS.escape(id)}"]`).getBoundingClientRect().top,
      scroll: slot.scrollTop,
    }), before.id);
    assert.ok(after.scroll > before.scroll + 20, JSON.stringify({ before, after }));
    assert.ok(Math.abs(after.y - before.y) <= 1, JSON.stringify({ before, after }));
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail narrow panes follow their own width and preserve native reply draft nodes and focus through resize and full-app moves', async () => {
  const t = await open(); try {
    await t.page.locator('.ml-row[data-thread="t-1"]').waitFor();
    assert.equal(await t.page.locator('#mail').getAttribute('data-layout'), 'phone');
    await t.page.locator('.ml-row[data-thread="t-1"]').click();
    await t.page.locator('.mr-subject').waitFor();
    assert.equal(await t.page.locator('.ml-list').isHidden(), true);
    assert.equal(await t.page.locator('.mr-frame iframe').count() || await t.page.locator('.ml-reader iframe').count(), 1);
    const sandbox = await t.page.locator('.ml-reader iframe').getAttribute('sandbox');
    assert.match(sandbox, /allow-scripts/); assert.match(sandbox, /allow-same-origin/);
    await t.page.evaluate(() => document.getElementById('focus').focus());
    assert.equal(await t.page.evaluate(async () => (await T.provider.run('reply', 't-1', { current: () => true })).ok), true);
    const editor = t.page.locator('dialog[data-sheet="mail-compose"] textarea'); await editor.waitFor(); await editor.fill('Keep this unsent draft while moving Mail.');
    await t.page.evaluate(() => { T.editor = document.querySelector('dialog[data-sheet="mail-compose"] textarea'); document.getElementById('slot').style.width = '860px'; });
    await t.page.waitForFunction(() => document.getElementById('mail').dataset.layout === 'pad');
    assert.equal(await editor.inputValue(), 'Keep this unsent draft while moving Mail.');
    assert.equal(await t.page.evaluate(() => document.querySelector('dialog[data-sheet="mail-compose"] textarea') === T.editor && document.activeElement === T.editor), true);
    await t.page.evaluate(() => { document.getElementById('slot').style.height = '340px'; });
    await t.page.waitForFunction(() => document.getElementById('mail').dataset.layout === 'phone');
    assert.equal(await editor.inputValue(), 'Keep this unsent draft while moving Mail.');
    await t.page.evaluate(() => { document.getElementById('slot').style.height = '740px'; });
    await t.page.waitForFunction(() => document.getElementById('mail').dataset.layout === 'pad');
    await t.page.evaluate(() => T.setPane(false));
    assert.equal(await editor.inputValue(), 'Keep this unsent draft while moving Mail.');
    await t.page.evaluate(() => T.setPane(true));
    assert.equal(await t.page.evaluate(() => document.querySelector('dialog[data-sheet="mail-compose"] textarea') === T.editor), true);
    assert.equal(await editor.inputValue(), 'Keep this unsent draft while moving Mail.');
    await t.page.locator('dialog[data-sheet="mail-compose"] [data-close]').click();
    assert.equal(await t.page.locator('#focus').evaluate(n => document.activeElement === n), true);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail Files finds attachments beyond the selected conversation; PDF uses native navigation while raster uses its existing viewer', async () => {
  const t = await open({ paneWidth: 360, width: 1000 }); try {
    const files = await t.page.evaluate(() => T.provider.files());
    assert.equal(files.status, 'ready'); assert.ok(files.files.length >= 8);
    const pdf = files.files.find(f => f.mime === 'application/pdf'), image = files.files.find(f => f.mime === 'image/png');
    assert.ok(pdf); assert.ok(image); assert.doesNotMatch(JSON.stringify(files.files), /https?:|snippet|body|maya@/);
    await t.page.evaluate(id => T.provider.run('download-file', id, { current: () => true }), pdf.objectId);
    const link = t.page.getByRole('link', { name: 'Download from Mail', exact: true }); await link.waitFor();
    assert.equal(new URL(await link.getAttribute('href')).origin, 'http://email.kit.test'); assert.equal(new URL(await link.getAttribute('href')).searchParams.has('download'), true);
    assert.equal(t.mail.log.some(r => /^\/api\/attachments\//.test(r.path) && !r.navigate), false, 'PDF is not fetched cross origin');
    const dialog = t.page.locator('dialog[open]'), bounds = await dialog.evaluate(n => ({ width: n.getBoundingClientRect().width, scroll: n.scrollWidth, client: n.clientWidth }));
    assert.ok(bounds.scroll <= bounds.client + 1); await dialog.locator('[data-close]').click();
    await t.page.evaluate(id => T.provider.run('open-file', id, { current: () => true }), image.objectId);
    await t.page.locator('dialog[data-sheet="mail-viewer"] img').waitFor();
    assert.ok(t.mail.log.some(r => /^\/api\/attachments\//.test(r.path) && !r.navigate));
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail actual gate and a delayed optional compose import respect account and operation cancellation', async () => {
  const locked = await open({ access: 'reauth' }); try {
    assert.equal(await locked.page.getByRole('button', { name: 'Confirm It’s You', exact: true }).count(), 1);
    const snap = await locked.page.evaluate(() => T.provider.snapshot()); assert.equal(snap.status, 'locked'); assert.deepEqual(snap.files, []);
    assert.equal((await locked.page.evaluate(() => T.provider.files())).status, 'locked');
    assert.equal(locked.mail.log.some(r => r.path === '/api/threads/search'), false);
    await locked.clean();
  } finally { await locked.ctx.close(); }
  const t = await open(); try {
    await t.page.locator('.ml-row').first().waitFor();
    await t.page.evaluate(() => { T.holdLazy = true; T.pending = T.provider.run('compose', null, { current: () => T.owner === 'owner-a' }); });
    await t.page.waitForFunction(() => !!T.lazyRelease);
    await t.page.evaluate(() => { T.owner = 'owner-b'; T.fw.session.user.id = 'owner-b'; T.lazyRelease(); });
    assert.equal(await t.page.evaluate(async () => (await T.pending).ok), false);
    assert.equal(await t.page.locator('dialog[data-sheet="mail-compose"]').count(), 0);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail reauthentication removes private surfaces and cancels a pending composer', async () => {
  const t = await open({ width: 390, paneWidth: 390 });
  try {
    await t.page.locator('.ml-row[data-thread="t-1"]').click();
    await t.page.locator('.mr-subject').waitFor();
    assert.ok(await t.page.evaluate(() => T.search.search('Liquid Glass').some(result => result.title === 'Liquid Glass explorations — round 2')));
    await t.page.evaluate(() => { void T.openSettings(); });
    await t.page.locator('dialog[data-app="settings"] [data-address="support@inflite.ai"]').waitFor();
    await t.page.evaluate(() => T.headers.at(-1).acts.find(action => action.label === 'Conversation actions').run());
    await t.page.locator('dialog[data-sheet="mail-rowmenu"]').waitFor();
    await t.page.evaluate(() => {
      T.holdLazy = true;
      T.pending = T.provider.run('compose', null, { current: () => true });
    });
    await t.page.waitForFunction(() => !!T.lazyRelease);
    t.mail.set({ access: 'reauth' });
    await t.page.evaluate(() => T.emit('visible'));
    await t.page.getByRole('button', { name: 'Confirm It’s You' }).waitFor();
    await t.page.evaluate(() => { T.holdLazy = false; T.lazyRelease(); });
    assert.equal(await t.page.evaluate(async () => (await T.pending).ok), false);
    assert.equal(await t.page.locator('.ml-reader iframe, .mr-subject, .ml-row, dialog[data-sheet="mail-rowmenu"], dialog[data-sheet="mail-settings"]').count(), 0);
    assert.deepEqual(await t.page.evaluate(() => T.search.search('Liquid Glass')), []);
    await t.page.keyboard.press('c');
    await t.page.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await t.page.locator('dialog[data-sheet="mail-compose"]').count(), 0);
    t.mail.set({ access: 'ok' });
    await t.page.evaluate(() => T.emit('visible'));
    await t.page.locator('.mr-subject').waitFor();
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail keeps native draft recovery pending until the mailbox confirms the same account', async () => {
  const t = await open({ owner: null });
  try {
    await t.page.evaluate(() => {
      localStorage.setItem('mail:unsent:v1', JSON.stringify({ v: 1, owner: 'owner-a', value: { text: 'Keep this for its owner', at: Date.now() } }));
      T.emit('visible');
    });
    await t.page.locator('.ml-row').first().waitFor();
    assert.equal(await t.page.locator('.ml-resume-draft').isHidden(), true);
    assert.equal(t.mail.log.some(r => r.method === 'POST' && ['/api/send', '/api/drafts'].includes(r.path)), false);
    t.mail.set({ owner: 'owner-a' });
    await t.page.evaluate(() => T.emit('visible'));
    await t.page.locator('.ml-resume-draft').waitFor();
    await t.page.locator('.ml-resume-draft').getByRole('button', { name: 'Continue' }).click();
    assert.equal(await t.page.locator('dialog[data-sheet="mail-compose"] textarea').inputValue(), 'Keep this for its owner');
    await t.clean();
  } finally { await t.ctx.close(); }
});

for (const action of ['done','trash','later']) {
  test('Phone Mail returns to the list when filing from the animated conversation menu with '+action, async () => {
    const t=await open({width:390,paneWidth:390});
    try {
      const { page }=t;
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.evaluate(async()=>{
        await T.setPane(false);
        T.fw.nav.depth=()=>1;
        // The real frame sends Back to the top sheet before the app route.
        T.fw.nav.back=()=>{
          T.blocked=!!document.querySelector('dialog[open]');
          if (!T.blocked) return T.go('/mail/');
        };
      });
      const row=page.locator('.ml-row[data-thread="t-1"]');
      await row.click();
      await page.locator('.mr-card.open').first().waitFor();
      await page.evaluate(()=>T.headers.at(-1).acts.find(a=>a.icon==='more').run());
      await page.locator('dialog[open][data-sheet=mail-rowmenu] [data-act='+action+']').click();
      if (action==='later') await page.locator('dialog[open][data-sheet=mail-later] .ifs-body button').first().click();
      assert.equal(await page.evaluate(()=>T.blocked),false);
      await page.waitForFunction(()=>T.route.key==='inbox');
      await row.waitFor({state:'detached'});
      await t.clean();
    } finally { await t.ctx.close(); }
  });
}

test('Phone Mail reveals search on demand and keeps text tools and Send inside the writing sheet', async () => {
  const t = await open({ width: 390, paneWidth: 390 });
  try {
    await t.page.evaluate(() => T.setPane(false));
    await t.page.locator('.ml-row').first().waitFor();
    const search = t.page.getByRole('searchbox', { name: 'Search Mail', includeHidden: true });
    assert.equal(await search.isHidden(), true);
    await t.page.evaluate(() => T.headers.at(-1).acts.find(a => a.icon === 'search').run(document.getElementById('focus')));
    await search.fill('unmatched phrase');
    await search.press('Escape');
    assert.equal(await search.isHidden(), true);
    assert.equal(await t.page.evaluate(() => document.activeElement.id), 'focus');
    await t.page.evaluate(() => { T.headers.at(-1).acts.find(a => a.icon === 'compose').run(); });
    const sheet = t.page.getByRole('dialog', { name: 'New message' });
    await sheet.waitFor();
    assert.equal(await sheet.locator('.ifs-head').getByRole('button', { name: 'Send' }).isVisible(), true);
    await sheet.getByRole('button', { name: 'Cc/Bcc' }).click();
    assert.equal(await sheet.getByRole('textbox', { name: 'Bcc', exact: true }).isVisible(), true);
    const body = sheet.locator('textarea');
    await body.fill('Meet at nine');
    await sheet.getByRole('button', { name: 'Text tools' }).click();
    await sheet.getByRole('button', { name: 'Bullet list' }).click();
    assert.equal(await body.inputValue(), '• Meet at nine');
    await sheet.getByText('Saved on device', { exact: true }).waitFor();
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('The compact compose toolbar fits five named actions at 320px and protects the draft', async () => {
  const t = await open({ width: 320, paneWidth: 320 });
  try {
    await t.page.evaluate(() => {
      T.fw.workspace.files = { open: async () => [new File(['notes'], 'notes.txt', { type: 'text/plain' })] };
      T.headers.at(-1).acts.find(action => action.icon === 'compose').run();
    });
    const sheet = t.page.getByRole('dialog', { name: 'New message' });
    const group = sheet.getByRole('group', { name: 'Message tools' });
    await group.waitFor();
    assert.equal(await group.getByRole('button').count(), 5);
    const rects = await group.locator('button').evaluateAll(nodes => nodes.map(n => {
      const {x, y, right, width, height} = n.getBoundingClientRect();
      return {x, y, right, width, height};
    }));
    assert.ok(rects.every(r => r.x >= 0 && r.right <= 320 && r.width >= 44 && r.height >= 44 && r.y === rects[0].y));
    await group.getByRole('button', { name: 'Attach from InFlite Files' }).click();
    await sheet.getByText('notes.txt', {exact: true}).waitFor();
    await group.getByRole('button', {name:'Follow up if unanswered'}).click();
    const due = sheet.getByLabel('Follow up in People if unanswered');
    assert.equal(await due.isVisible(), true);
    await group.getByRole('button', {name:'Text tools'}).click();
    assert.equal(await due.isVisible(), false);
    await group.getByRole('button', {name:'Delete draft'}).click();
    const confirm = t.page.getByRole('dialog', {name:'Delete draft?'});
    await confirm.getByRole('button', {name:'Keep writing'}).click();
    assert.equal(await sheet.isVisible(), true);
    await group.getByRole('button', {name:'Delete draft'}).click();
    await confirm.getByRole('button', {name:'Delete draft', exact:true}).click();
    await sheet.waitFor({state:'hidden'});
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail opens a native time review, accepts an explicit change, and offers an editable reply', async () => {
  const t = await open();
  try {
    const threadId = 't-1', evidence = 'Can we make it 09:30 instead?';
    const msg = t.mail.msgs.find(m => m.threadId === threadId);
    const start = new Date(Date.now() + 3*86400000).setUTCHours(8,0,0,0);
    const record = {id:'a'.repeat(32),kind:'calendar',version:4,title:'Club ride',timezone:'UTC',description:'Meet outside',links:[],start,end:start+3600000,allDay:false};
    await t.page.route(/\/api\/threads\/t-1(?:\?|$)/, route => route.fulfill({
      headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Credentials':'true'},json:{
        id:threadId,subject:record.title,latestId:msg.id,messages:[{...msg,date:Date.now(),snippet:evidence}],
        timeChange:{messageId:msg.id,evidence,time:'09:30'}
      }
    }));
    const writes = [];
    await t.page.route('**/api/organise/**', async route => {
      const req = route.request();
      assert.equal(req.headers()['x-inflite-owner'],'owner-a');
      if (req.url().endsWith('/list')) return route.fulfill({json:{records:[record],cursor:null}});
      if (req.method()==='GET') return route.fulfill({json:{record}});
      writes.push(req.postDataJSON());
      return route.fulfill({json:{record:{...record,...writes.at(-1).value,version:5}}});
    });
    await t.page.evaluate(async () => {
      // The fixture runs over http://kit.test. Production has a secure context.
      if (!crypto.randomUUID) crypto.randomUUID = () => 'a'.repeat(32);
      const {matchChange} = await import('/organise/mail-calendar.js');
      T.fw.workspace.calendarChange = (spec,current) => matchChange(T.fw,spec,current);
    });
    await t.page.locator('.ml-row[data-thread="t-1"]').click();
    const suggestion = t.page.getByText('Time change proposed', {exact:true});
    await suggestion.click();
    let review = t.page.getByRole('dialog',{name:'Review change'});
    assert.equal(await review.locator('blockquote').textContent(),evidence);
    assert.match(await review.innerText(),/08:00/);
    assert.match(await review.innerText(),/09:30/);
    await review.getByRole('button',{name:'View message'}).click();
    assert.deepEqual(writes,[]);
    await suggestion.click();
    await review.getByRole('button',{name:'Update Calendar'}).click();
    await t.page.getByRole('button',{name:'Reply with time'}).click();
    const editor = t.page.locator('dialog[data-sheet="mail-compose"] textarea');
    await editor.waitFor();
    assert.match(await editor.inputValue(),/09:30 works for me/);
    await editor.fill('Let me know by Friday.');
    const follow = t.page.getByRole('button',{name:/^Follow up .* if unanswered$/});
    await follow.click();
    const due = t.page.getByLabel('Follow up in People if unanswered');
    assert.ok(Date.parse(await due.inputValue()) > Date.now());
    const clock = t.page.getByRole('button', {name:/^Follow up if unanswered/});
    assert.equal(await clock.getAttribute('aria-expanded'), 'true');
    await t.page.getByRole('button', { name: 'Clear follow-up time' }).click();
    assert.equal(await due.inputValue(), '');
    assert.equal(await clock.getAttribute('aria-expanded'), 'false');
    assert.equal(await clock.getAttribute('aria-label'), 'Follow up if unanswered');
    assert.equal(await editor.inputValue(),'Let me know by Friday.');
    assert.equal(writes.length,1);
    assert.deepEqual(writes[0].value,{title:record.title,description:record.description,links:[],timezone:'UTC',allDay:false,start:start+5400000,end:start+9000000});
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('A pending message has one visible Undo, including after another notification replaces it', async () => {
  const t = await open({ width: 390, paneWidth: 390 });
  try {
    await t.page.evaluate(async () => {
      const { toast } = await import('/roof/toast.js');
      T.fw.toast = (message, options) => toast(message, { ...options, app: 'mail' });
      T.headers.at(-1).acts.find(action => action.icon === 'compose').run();
    });
    const dialog = t.page.getByRole('dialog', { name: 'New message' });
    const to = dialog.getByRole('textbox', { name: 'To', exact: true });
    await to.fill('alongrecipientaddress@example.com');
    await to.press('Enter');
    await dialog.getByRole('textbox', { name: 'Subject' }).fill('Lunch on Thursday');
    await dialog.getByRole('textbox', { name: 'Message' }).fill('Does noon work?');
    await dialog.getByRole('button', { name: 'Send', exact: true }).click();
    const undo = t.page.getByRole('button', { name: 'Undo', exact: true });
    await t.page.locator('.ifl-toast.on').getByRole('button', { name: 'Undo' }).waitFor();
    assert.equal(await undo.count(), 1);
    const text = await t.page.locator('.ifl-toast.on .ifm-note-tx').boundingBox();
    const action = await undo.boundingBox();
    assert.ok(text.y >= action.y && text.y + text.height <= action.y + action.height, 'Undo shares a line with the status');
    assert.equal(await t.page.locator('.ml-out').isVisible(), false);
    await t.page.evaluate(() => T.fw.toast('Copied'));
    await t.page.locator('.ml-out').getByRole('button', { name: 'Undo' }).waitFor();
    assert.equal(await undo.count(), 1);
    await undo.click();
    await dialog.waitFor();
    assert.equal(await dialog.getByRole('textbox', { name: 'Subject' }).inputValue(), 'Lunch on Thursday');
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail reveals a rounded swipe action and cancels a drag without filing the conversation', async () => {
  const t = await open({ width: 390 });
  try {
    await t.page.evaluate(() => T.go('/mail/#done'));
    const row = t.page.locator('.ml-row[data-thread]').first();
    const wrap = row.locator('..');
    await row.waitFor();
    const before = t.mail.log.filter(r => r.path === '/api/threads/batch').length;
    const b = await row.boundingBox(), y = b.y + b.height / 2, x = b.x + b.width / 2;
    await t.page.mouse.move(x, y);
    await t.page.mouse.down();
    await t.page.mouse.move(x - 75, y, { steps: 8 });
    await t.page.mouse.up();
    const later = wrap.getByRole('button', { name: 'Later', exact: true });
    await later.waitFor();
    assert.equal(await wrap.getAttribute('data-swipe'), 'right');
    assert.ok(await later.evaluate(el => el.offsetHeight >= 44 && parseFloat(getComputedStyle(el).borderRadius) >= 16));
    assert.equal(t.mail.log.filter(r => r.path === '/api/threads/batch').length, before);
    await later.click();
    const picker = t.page.locator('dialog[data-sheet="mail-later"]');
    await picker.waitFor();
    await picker.locator('[data-close]').click();
    assert.equal(await wrap.getAttribute('data-swipe'), null);

    await t.page.mouse.move(b.x + 30, y);
    await t.page.mouse.down();
    await t.page.mouse.move(b.x + b.width - 12, y, { steps: 12 });
    await t.page.waitForFunction(() => document.querySelector('.ml-wrap[data-armed]'));
    await row.dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', bubbles: true });
    await t.page.mouse.up();
    assert.equal(await wrap.getAttribute('data-swipe'), null);
    assert.equal(t.mail.log.filter(r => r.path === '/api/threads/batch').length, before);
    assert.equal(await t.page.locator('.mr-subject').count(), 0);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail gives the desktop message body its own scroll area and keeps the reply outside it', async () => {
  const t = await open({ width: 1150 });
  try {
    await t.ctx.route('**/body/**', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><main style="height:1350px">Sample receipt</main>
      <p>End of sample receipt</p><script>
      const args = new URLSearchParams(location.hash.slice(1));
      parent.postMessage({ifl:"mailbody",v:1,id:args.get("m"),h:1440,designed:true},args.get("p"));
      </script>` }));
    await t.page.evaluate(() => T.setPane(false));
    await t.page.locator('.ml-row[data-thread]').first().click();
    const frame = t.page.locator('.mr-msgs iframe.mail-body.designed');
    await frame.waitFor();
    await t.page.locator('.mr-qr').waitFor();
    await t.page.waitForFunction(() => {
      const frame = document.querySelector('.mr-msgs iframe.mail-body.designed');
      const scroll = frame?.closest('.mr-content');
      return frame?.getAttribute('height') === '1440' && scroll.scrollHeight > scroll.clientHeight + 100;
    });
    const layout = await frame.evaluate(async el => {
      const scroll = el.closest('.mr-content'), foot = scroll.nextElementSibling;
      scroll.scrollTop = scroll.scrollHeight;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return {
        forward: scroll.scrollTop,
        end: el.getBoundingClientRect().bottom,
        foot: foot.getBoundingClientRect().top,
        replyHeight: foot.offsetHeight,
        bodyWidth: el.offsetWidth,
        listWidth: el.closest('.m-mail').querySelector('.ml-list').offsetWidth,
      };
    });
    assert.ok(layout.forward > 100 && layout.end <= layout.foot, `the end of the email clears the reply bar (${JSON.stringify(layout)})`);
    assert.ok(layout.replyHeight <= 56 && layout.bodyWidth > layout.listWidth * 1.7);
    assert.doesNotMatch(await t.page.locator('.mr-head').textContent(), /null/);
    assert.ok(await t.page.locator('.mr-heading').getByRole('button', { name: 'Conversation actions' }).isVisible());
    await t.page.locator('.mr-heading').getByRole('button', { name: 'Conversation actions' }).click();
    const actions = t.page.locator('dialog[data-sheet="mail-rowmenu"]');
    assert.ok(await actions.getByRole('link', { name: 'Open Original' }).isVisible());
    assert.equal(await actions.getByRole('button', { name: 'Forward' }).count(), 0);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail opens the newest message and hands a selected quick reply to a saved compose draft', async () => {
  const t = await open({width:390,paneWidth:390});
  try {
    const newest = t.mail.msgs.find(m => m.from.name === 'Leo Martins' && m.folder === 'inbox');
    const older = t.mail.msgs.find(m => m.threadId === newest.threadId && m.id !== newest.id);
    const row = t.page.locator(`.ml-row[data-thread="${newest.threadId}"]`);
    assert.equal(await row.evaluate(el => getComputedStyle(el).backgroundImage), 'none');
    await row.click();
    const latest = t.page.locator('.mr-msgs .mr-card');
    // (a pane in Fitness's glass: its still top light, never a pointer sheen)
    assert.doesNotMatch(await latest.evaluate(el => getComputedStyle(el).backgroundImage), /radial-gradient|--ifl-pointer/);
    assert.equal(await latest.getAttribute('data-mid'), newest.id);
    await latest.locator('.mr-mhead').click();
    assert.ok((await latest.locator('.mr-addresses').innerText()).includes(newest.from.email));
    const earlier = t.page.locator(`.mr-older [data-mid="${older.id}"]`);
    assert.equal(await earlier.locator('iframe').count(),0);
    await earlier.locator('.mr-mhead').click();
    await earlier.locator('iframe').waitFor({state:'attached'});
    await earlier.locator('.mr-mhead').click();
    assert.equal(await earlier.locator('iframe').count(),0);
    const words = 'Friday works. See you there!';
    const input = t.page.getByRole('textbox',{name:'Reply to Leo'});
    await input.fill(words);
    await input.evaluate(el => el.setSelectionRange(7,12,'backward'));
    await t.page.getByRole('button',{name:'Reply options',exact:true}).click();
    await t.page.getByRole('dialog',{name:'Reply options',exact:true}).getByRole('button',{name:'Expand reply',exact:true}).click();
    const sheet = t.page.getByRole('dialog',{name:'Reply',exact:true});
    const body = sheet.getByRole('textbox',{name:'Message',exact:true});
    assert.equal(await body.inputValue(), words);
    assert.deepEqual(await body.evaluate(el => [el.selectionStart,el.selectionEnd,el.selectionDirection]),[7,12,'backward']);
    assert.equal(await sheet.locator('.mc-chip').first().getAttribute('title'),newest.from.email);
    await sheet.locator('[data-close]').click();
    await t.page.waitForFunction(() => !document.querySelector('dialog[open]'));
    assert.equal(await input.inputValue(),'');
    await t.page.waitForFunction(() => T.toasts.includes('Draft saved'));
    const save = t.mail.log.find(r => r.method === 'POST' && r.path === '/api/drafts');
    assert.ok(save.body.text.startsWith(words));
    assert.equal(save.body.quote.of,newest.id);
    await t.clean();
  } finally {await t.ctx.close();}
});

async function openReplyReview() {
  const t = await open({ width: 390, paneWidth: 390, origin: 'https://kit.test' });
  await t.page.setViewportSize({ width: 390, height: 844 });
  const message = t.mail.msgs.find(m => m.from.name === 'Leo Martins' && m.folder === 'inbox');
  Object.assign(message, { subject: 'Workshop agenda', text: 'When is the workshop?', html: '', snippet: 'When is the workshop?' });
  await t.ctx.route('https://email.kit.test/body/', r => r.fulfill({ contentType: 'text/plain', body: message.text }));
  await t.ctx.route(url => url.origin === 'https://kit.test' && url.pathname === '/api/status-banner', r => r.fulfill({ json: {} }));
  const { jsBlock } = await import('../../georgefarrowgreen/.tools/iflmenu.mjs');
  await t.page.addScriptTag({ content: jsBlock('today') + '\nwindow.IFL = IFL;' });
  await t.page.evaluate(() => {
    T.hiveAvailable = true;
    T.fw.workspace.handoffs = { can: (app, kind) => T.hiveAvailable && app === 'hive' && kind === 'mail-context' };
    return T.setPane(false);
  });
  await t.page.locator(`.ml-row[data-thread="${message.threadId}"]`).click();
  const quick = t.page.getByRole('textbox', { name: 'Reply to Leo' });
  await quick.waitFor();
  const options = async () => {
    await t.page.getByRole('button', { name: 'Reply options', exact: true }).click();
    return t.page.getByRole('dialog', { name: 'Reply options' });
  };
  return { ...t, message, quick, options, review: t.page.getByRole('dialog', { name: 'Reply check' }) };
}

const replyAnalysis = {
  coverage: [{ text: 'Does Friday work for you?', status: 'addressed', draftExcerpt: 'Friday works for me.' }],
  newPromises: [{ text: 'I’ll send the agenda tomorrow.', due: 'Tomorrow' }],
  partial: true, limitations: 'Only the selected conversation was checked.',
};
const reviewButton = sheet => sheet.getByRole('button', { name: 'Check reply with Hive' });
const replyOwner = require('node:crypto').createHash('sha256').update('atlas-owner:owner-a').digest('hex').slice(0, 32);

test('Mail checks only the selected thread and current draft from Quick Reply and full Compose', async () => {
  const t = await openReplyReview(), requests = [];
  try {
    const { reviewReply } = await import('../today/src/hive-follow-through-analysis.js');
    const source = { kind: 'mail', id: t.message.threadId, entries: [{ role: 'other', text: t.message.text }] };
    await t.page.route('**/hive/api/**', async route => {
      const req = route.request();
      requests.push({ path: new URL(req.url()).pathname, method: req.method(), owner: req.headers()['x-hive-owner'], inflite: req.headers()['x-inflite'], body: req.postDataJSON() });
      await route.fulfill({ headers: { 'X-Hive-Owner': replyOwner }, json: reviewReply([source], req.postDataJSON().draft) });
    });
    let menu = await t.options();
    assert.equal(await reviewButton(menu).count(), 0, 'an empty quick reply cannot be checked');
    await menu.locator('[data-close]').click();
    const original = 'The workshop is on Friday. I’ll send the agenda tomorrow.';
    await t.quick.fill(original);
    await t.page.evaluate(() => { T.hiveAvailable = false; });
    menu = await t.options();
    assert.equal(await reviewButton(menu).count(), 0, 'an account without Hive cannot submit its draft');
    await menu.locator('[data-close]').click();
    await t.page.evaluate(() => { T.hiveAvailable = true; });
    await reviewButton(await t.options()).click();
    const status = t.review.getByText('Addressed', { exact: true });
    await status.waitFor();
    assert.equal(await status.evaluate(el => {
      const word = document.createRange();
      word.selectNodeContents(el);
      return word.getClientRects().length;
    }), 1, 'the status word fits on a single line on mobile');
    assert.equal(await t.review.getByText(reviewReply([source], original).limitations).count(), 1);
    assert.equal(await t.review.getByText(replyAnalysis.newPromises[0].text).count(), 1);
    if (process.env.MAIL_REPLY_SCREENSHOT) await t.page.screenshot({ path: process.env.MAIL_REPLY_SCREENSHOT });
    await t.review.locator('[data-close]').click();
    assert.equal(await t.quick.inputValue(), original);
    menu = await t.options();
    await menu.getByRole('button', { name: 'Expand reply' }).click();
    const compose = t.page.getByRole('dialog', { name: 'Reply', exact: true });
    const field = compose.getByRole('textbox', { name: 'Message', exact: true });
    assert.equal(await field.inputValue(), original);
    await field.fill('');
    assert.equal(await reviewButton(compose).isDisabled(), true);
    const edited = 'The workshop is on Friday. I’ll send the agenda on Thursday instead.';
    await field.fill(edited);
    await reviewButton(compose).click();
    await t.review.getByText('Addressed', { exact: true }).waitFor();
    await t.review.locator('[data-close]').click();
    assert.equal(await field.inputValue(), edited);
    assert.deepEqual(requests, [original, edited].map(draft => ({
      path: '/hive/api/project-briefs/reply', method: 'POST', owner: replyOwner, inflite: '1',
      body: { sources: [{ kind: 'mail', id: t.message.threadId }], draft, confirm: true },
    })));
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail ignores stale or unverified Hive reply checks and keeps the draft editable', async () => {
  const t = await openReplyReview();
  try {
    const draft = 'Friday works for me.';
    await t.quick.fill(draft);
    const start = async () => {
      const pending = new Promise(resolve => t.page.route('**/hive/api/project-briefs/reply', resolve, { times: 1 }));
      await reviewButton(await t.options()).click();
      await t.review.getByText('Checking this conversation against your draft…').waitFor();
      return pending;
    };
    const stale = await start();
    await t.quick.evaluate(input => { input.value += ' I will confirm the time.'; input.dispatchEvent(new Event('input', { bubbles: true })); });
    await stale.fulfill({ headers: { 'X-Hive-Owner': replyOwner }, json: replyAnalysis });
    await t.review.waitFor({ state: 'detached' });
    assert.equal(await t.quick.inputValue(), draft + ' I will confirm the time.');
    const foreign = await start();
    await foreign.fulfill({ headers: { 'X-Hive-Owner': 'different-account' }, json: replyAnalysis });
    await t.review.getByText(/couldn’t check this reply/).waitFor();
    assert.equal(await t.review.getByText(replyAnalysis.coverage[0].text).count(), 0);
    await t.review.locator('[data-close]').click();
    const failed = await start();
    await failed.fulfill({ status: 503, json: {} });
    await t.review.getByText(/couldn’t check this reply/).waitFor();
    await t.review.locator('[data-close]').click();
    const closing = await start();
    await t.review.locator('[data-close]').click();
    await closing.fulfill({ headers: { 'X-Hive-Owner': replyOwner }, json: replyAnalysis }).catch(() => {});
    const switching = await start();
    t.mail.set({ access: 'reauth' });
    await t.page.evaluate(() => T.emit('visible'));
    await t.page.getByRole('button', { name: 'Confirm It’s You' }).waitFor();
    await switching.fulfill({ headers: { 'X-Hive-Owner': replyOwner }, json: replyAnalysis }).catch(() => {});
    await t.review.waitFor({ state: 'detached' });
    assert.equal(await t.page.getByText(replyAnalysis.coverage[0].text).count(), 0);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Contact cards transfer chosen People fields and review incoming changes before saving', async () => {
  const t=await open({width:390,paneWidth:390});
  const person={id:'b'.repeat(32),version:3,title:'Sam Taylor',email:'sam@example.com',phone:'07700 900123',organisation:'Northline'};
  const saves=[];
  try {
    await t.ctx.route('**/api/people-cards/*',async route=>{
      const save=route.request().url().endsWith('/save');
      if(save)saves.push(route.request().postDataJSON());
      await route.fulfill({json:save?{record:person}:{records:[person],cursor:null,owner:'owner-a'}});
    });
    const msg=t.mail.msgs.find(m=>m.from.name==='Leo Martins' && m.folder==='inbox');
    msg.attachments.push({id:'vcard1',filename:'Sam Taylor.vcf',type:'text/vcard',size:128});
    await t.ctx.route('**/api/attachments/vcard1/export',r=>r.fulfill({contentType:'application/octet-stream',body:'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Sam Taylor\r\nEMAIL:sam@example.com\r\nTEL:07700 900321\r\nEND:VCARD\r\n'}));
    await t.page.locator('.ml-row[data-thread="'+msg.threadId+'"]').click();
    await t.page.getByRole('button',{name:'Save to People'}).click();
    const card=t.page.locator('.ifl-contact-card');
    await card.getByRole('button',{name:'Update contact'}).waitFor();
    assert.equal(await card.getByLabel('Save destination').inputValue(),person.id);
    assert.ok((await card.innerText()).includes('Currently 07700 900123'));
    assert.equal(saves.length,0);
    await card.getByRole('button',{name:'Update contact'}).click();
    await card.getByRole('button',{name:'Done'}).click();
    assert.deepEqual(saves[0].fields,{phone:'07700 900321'});
    assert.equal(saves[0].version,3);
    await t.page.getByRole('button',{name:'Reply options',exact:true}).click();
    await t.page.getByRole('dialog',{name:'Reply options',exact:true}).getByRole('button',{name:'Expand reply',exact:true}).click();
    await t.page.getByRole('button',{name:'Add Files',exact:true}).click();
    await card.getByRole('button',{name:'Share contact'}).click();
    await card.getByLabel('Contact from People').selectOption({label:'Sam Taylor · sam@example.com'});
    await card.getByLabel(/Phone/).check();
    await card.getByRole('button',{name:'Attach contact card'}).click();
    const sheet=t.page.locator('[data-sheet=mail-compose]');
    await sheet.getByRole('button',{name:'Edit shared details'}).click();
    assert.ok(await card.getByLabel(/Phone/).isChecked());
    assert.equal(await card.getByLabel(/Organisation/).isChecked(),false);
    await card.getByRole('button',{name:'Close contact card'}).click();
    await sheet.locator('[data-close]').click();
    await t.page.waitForFunction(()=>T.toasts.includes('Draft saved'));
    const payload=t.mail.log.find(r=>r.path==='/api/drafts' && r.method==='POST').body;
    const vcf=Buffer.from(payload.attachments[0].content,'base64').toString();
    assert.match(vcf,/FN:Sam Taylor\r\n/);assert.match(vcf,/TEL:07700 900123\r\n/);
    assert.doesNotMatch(vcf,/ORG:|NOTE:|Northline/);
    await t.clean();
  } finally {await t.ctx.close();}
});

test('scrolling a coloured message under the mobile reply bar and dock changes the glass pixels', async () => {
  const t = await open({ width:390 });
  try {
    await t.ctx.route('**/body/**', r => r.fulfill({contentType:'text/html', body:`<!doctype html>
      <style>body{margin:0;color:white;font:24px system-ui}section{height:650px;background:#ec392b}section:nth-child(even){background:#187be2}p{margin:0;padding:48px 18px}</style>
      ${Array.from({length:5},()=>'<section><p>Sample receipt</p><p>Order summary</p><p>Thank you for your order.</p></section>').join('')}
      <script>const q=new URLSearchParams(location.hash.slice(1));parent.postMessage({ifl:'mailbody',v:1,id:q.get('m'),h:3250,designed:true},q.get('p'));</script>`}));
    await t.page.addScriptTag({url:'/theme.js'});
    for (const url of ['/roof/workspace.css','/roof/launcher.css']) await t.page.addStyleTag({url});
    // Use the shell's real filter definition and a contrasting wallpaper beneath
    // the real cross-origin Mail frame, as on the phone.
    const optics = readFileSync(resolve(PUBLIC,'index.html'),'utf8').match(/<svg class="ifl-optics"[\s\S]*?<\/svg>/)[0];
    await t.page.evaluate(async optics => {
      await T.setPane(false);
      document.body.insertAdjacentHTML('afterbegin', optics+'<div class="sky"><canvas></canvas></div>');
      document.documentElement.dataset.midnightLava = 'opal';
      const sky = document.querySelector('.sky > canvas');
      sky.width = innerWidth; sky.height = innerHeight;
      const ink = sky.getContext('2d');
      ink.fillStyle='#35f93f'; ink.fillRect(0,0,sky.width,sky.height);
      await import('/roof/refractor.js');
      document.getElementById('slot').hidden = true;
      document.documentElement.classList.add('ifl-os');
      document.documentElement.dataset.app = 'mail';
      const {createWorkspaceView} = await import('/roof/workspace-view.js');
      const view = createWorkspaceView(document.createElement('main'));
      view.update({mode:'app',activeApp:'mail',apps:['Weather','Markets','Fitness','Mail'].map(name=>({id:name.toLowerCase(),name,available:true})),workspaces:[]});
      document.body.append(view.dock);
    }, optics);
    await t.page.locator('.ml-row[data-thread]').first().click();
    await t.page.locator('.mr-msgs iframe.mail-body.designed').waitFor();
    const {PNG} = require('playwright-core/lib/utilsBundle');
    async function swatches(offset) {
      await t.page.waitForFunction(offset => {
        const frame = document.querySelector('.mr-msgs iframe'), dock = document.querySelector('.ws-dock');
        const delta = frame.getBoundingClientRect().top + offset - dock.getBoundingClientRect().top;
        if (Math.abs(delta) < 1) return true;
        scrollBy({top:delta, behavior:'instant'});
        return false;
      }, offset);
      const points = await t.page.evaluate(async () => {
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const frame = document.querySelector('.mr-msgs iframe'), dock = document.querySelector('.ws-dock'), reply = document.querySelector('.mr-qr');
        return [dock,reply].flatMap(n => [5, n.offsetHeight-3].map(inset => {
          const box = n.getBoundingClientRect(), photo = frame.getBoundingClientRect();
          const x = Math.round(box.x + box.width*.55), y = Math.round(box.y + inset);
          if (x < photo.x || x > photo.right || y < photo.y || y > photo.bottom || y < 0 || y >= innerHeight) throw Error('Mail body must be visible behind '+n.className);
          return {x,y};
        }));
      });
      const png = PNG.sync.read(await t.page.screenshot({caret:'hide'}));
      return points.map(({x,y})=>Array.from(png.data.subarray(4*(y*png.width+x),4*(y*png.width+x)+3)));
    }
    for (const appearance of ['dark','light']) {
      await t.page.evaluate(appearance=>InFliteAppearance.accept({appearance,palette:'coast',glass:true,glassStrength:70}),appearance);
      const red = await swatches(1760), blue = await swatches(2410);
      for (let i=0;i<red.length;i++) {
        assert.ok(red[i][0]-blue[i][0]>32 && blue[i][2]-red[i][2]>32,
          appearance+' '+['dock','dock edge','reply','reply edge'][i]+' must transmit both hues '+JSON.stringify({red:red[i],blue:blue[i]}));
      }
      await t.page.evaluate(()=>InFliteAppearance.setGlass({glass:false}));
      const first = await swatches(1760), second = await swatches(2410);
      for(let i=0;i<first.length;i++) assert.ok(first[i].every((v,c)=>Math.abs(v-second[i][c])<=2),'glass off is opaque');
    }
    assert.equal(t.mail.sends.length,0);
  } finally { await t.ctx.close(); }
});

test('Mail composer rejects excess attachments from the file picker, InFlite Files and a drop without editing the draft', async () => {
  const t = await open();
  try {
    const { page } = t;
    await page.evaluate(() => {
      const pair = () => [new File(['1'], 'extra-1.txt'), new File(['2'], 'extra-2.txt')];
      T.fw.workspace.files = { open: async () => pair(), fromDrop: async () => pair() };
      return T.provider.run('compose', null, { current: () => true });
    });
    const sheet = page.locator('dialog[data-sheet="mail-compose"]');
    const body = sheet.locator('textarea');
    const pick = sheet.locator('input[type="file"]');
    const chips = sheet.locator('.mc-file');
    const file = i => ({ name: `file-${i}.txt`, mimeType: 'text/plain', buffer: Buffer.from('sample') });
    await body.fill('Keep this draft and its files.');
    await pick.setInputFiles(Array.from({ length: 19 }, (_, i) => file(i)));
    assert.equal(await chips.count(), 19);

    await pick.setInputFiles([file(19), file(20)]);
    assert.equal(await chips.count(), 19);
    await sheet.getByRole('button', { name: 'Attach from InFlite Files' }).click();
    await page.waitForFunction(() => T.toasts.filter(message => /20 files/.test(message)).length === 2);
    assert.equal(await chips.count(), 19);
    await sheet.locator('.mc').evaluate(node => {
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('application/x-inflite-files-token', 'fixture');
      node.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(() => T.toasts.filter(message => /20 files/.test(message)).length === 3);
    assert.equal(await chips.count(), 19);

    await pick.setInputFiles([file(19)]);
    assert.equal(await chips.count(), 20);
    assert.equal(await body.inputValue(), 'Keep this draft and its files.');
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Everyday Mail combines refinements, keeps quoted text and clears with Escape',async()=>{
 const t=await open({width:390,paneWidth:390});
 try{
  const {page}=t;
  await page.evaluate(()=>T.setPane(false));
  await page.locator('.ml-row').first().waitFor();
  await page.evaluate(()=>T.headers.at(-1).acts.find(a=>a.icon==='search').run(document.getElementById('focus')));
  const search=page.getByRole('searchbox',{name:'Search Mail'});
  await search.fill('"is:unread" project');
  for(const [name,query] of [['Unread','is:unread'],['Files','is:unread has:attachment'],['PDFs','is:unread has:pdf'],['Unread','has:pdf']]){
   const r=page.waitForRequest(req=>req.url().endsWith('/api/threads/search')&&req.postDataJSON()?.q&&!req.postDataJSON().count);
   await page.locator('.ml-refine').getByRole('button',{name,exact:true}).click();
   assert.equal((await r).postDataJSON().q,'"is:unread" project '+query);
   assert.equal(await search.inputValue(),'"is:unread" project');
  }
  assert.equal(await page.locator('.ml-refine [aria-pressed=true]').innerText(),'PDFs');
  if(process.env.APP_SHOTS)await page.screenshot({path:process.env.APP_SHOTS+'/mail.png'});
  await search.press('Escape');
  assert.ok(await search.isHidden());
  await t.clean();
 }finally{await t.ctx.close()}
});

test('Mail restores the confirmed delivery option when changing Unknown Addresses fails', async () => {
  const t = await open({ width: 375, paneWidth: 375 });
  try {
    await t.page.evaluate(() => { void T.openSettings(); });
    await t.page.locator('[data-act=unknown]').click();
    const keep = t.page.getByRole('radio', {name:'Keep',exact:true});
    const reject = t.page.getByRole('radio', {name:'Turn Away',exact:true});
    t.mail.set({fail:{'PATCH /api/settings':503}});
    await reject.click();
    await t.page.waitForFunction(()=>T.toasts.length);
    assert.equal(await keep.isChecked(),true);
    assert.equal(await reject.isChecked(),false);
    assert.equal(t.mail.settings.catchall,'keep');
    t.mail.set({fail:{}});
    await reject.click();
    await t.page.waitForFunction(()=>document.querySelector('[data-act=unknown] .ifl-val')?.textContent==='Turn Away');
    assert.equal(t.mail.settings.catchall,'reject');
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail address colours support keyboard selection and restore the saved colour on error', async () => {
  const t = await open();
  try {
    await t.page.evaluate(() => { void T.openSettings(); });
    await t.page.locator('[data-address="support@inflite.ai"]').click();
    const group = t.page.getByRole('radiogroup',{name:'Colour'});
    const green = group.getByRole('radio',{name:'Green'});
    await green.focus();
    assert.equal(await group.locator('[tabindex="0"]').count(),1);
    t.mail.set({fail:{'PATCH /api/addresses/support%40inflite.ai':503}});
    await green.press('ArrowRight');
    await t.page.waitForFunction(()=>T.toasts.length);
    assert.equal(await green.isChecked(),true);
    assert.equal(await green.evaluate(node=>node.tabIndex),0);
    assert.equal(await group.locator('[aria-checked=true]').count(),1);
    t.mail.set({fail:{}});
    await green.press('ArrowRight');
    const orange = group.getByRole('radio',{name:'Orange'});
    await t.page.waitForFunction(()=>document.activeElement?.dataset.colour==='orange');
    assert.equal(await orange.isChecked(),true);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail blocks remote images for this session and warns if the device cannot store the opt-out', async () => {
  const t = await open();
  try {
    await t.page.evaluate(() => { void T.openSettings(); });
    const toggle = t.page.getByRole('switch',{name:'Remote Images'});
    await toggle.check();
    await t.page.evaluate(()=>{
      const remove = Storage.prototype.removeItem;
      Storage.prototype.removeItem = function(key) {
        if (key === 'mail:remote-images') throw new Error('Read-only storage');
        return remove.call(this,key);
      };
    });
    await toggle.uncheck();
    assert.equal(await toggle.isChecked(),false);
    assert.ok(await t.page.evaluate(()=>T.toasts.some(msg=>/remote images/i.test(msg))));
    assert.equal(await t.page.evaluate(async()=> (await import('/mail/roof/mailsettings.js')).remoteImages()),false);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail serializes rapid delivery changes and restores the confirmed value after two failures', async () => {
  const t = await open({width:375, paneWidth:375});
  try {
    const {page}=t;
    await page.evaluate(async () => {
      const {openSettings}=await import('/mail/roof/mailsettings.js');
      T.writes=[];
      const api={
        settings:async()=>({catchall:'keep',addresses:[]}),
        saveSettings:({catchall})=>new Promise((resolve,reject)=>{
          T.writes.push({catchall,fail:()=>reject(new Error('Save unavailable')),save:()=>resolve({catchall})});
        }),
      };
      openSettings({fw:T.fw,api,icon:()=>null},'unknown');
    });
    const keep=page.getByRole('radio',{name:'Keep',exact:true});
    const reject=page.getByRole('radio',{name:'Turn Away',exact:true});
    const pending=()=>page.evaluate(()=>T.writes.map(w=>w.catchall));
    await reject.click();
    await keep.click();
    assert.deepEqual(await pending(),['reject']);
    await page.evaluate(()=>T.writes[0].fail());
    await page.waitForFunction(()=>T.writes.length===2);
    assert.deepEqual(await pending(),['reject','keep']);
    await page.evaluate(()=>T.writes[1].fail());
    await page.waitForFunction(()=>T.toasts.includes('Save unavailable'));
    assert.equal(await keep.isChecked(),true);
    assert.equal(await reject.isChecked(),false);

    await reject.click();
    await reject.click();
    await keep.click();
    assert.deepEqual(await pending(),['reject','keep','reject']);
    await page.evaluate(()=>T.writes[2].save());
    await page.waitForFunction(()=>T.writes.length===4);
    assert.equal(await keep.isChecked(),true);
    await page.evaluate(()=>T.writes[3].save());
    assert.deepEqual(await pending(),['reject','keep','reject','keep']);
    assert.equal(await keep.isChecked(),true);

    await reject.click();
    await keep.click();
    await page.evaluate(()=>T.writes[4].save());
    await page.waitForFunction(()=>T.writes.length===6);
    await page.evaluate(()=>T.writes[5].fail());
    await page.waitForFunction(()=>T.toasts.filter(s=>s==='Save unavailable').length===2);
    assert.equal(await reject.isChecked(),true);
    assert.equal(await keep.isChecked(),false);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('Mail detection switches save independently and roll back just the field that failed', async () => {
  const t=await open();
  try {
    const {page}=t;
    await page.evaluate(async()=>{
      const {openSettings}=await import('/mail/roof/mailsettings.js');
      T.writes=[];
      const api={
        settings:async()=>({addresses:[],spot:{trips:false,parcels:false}}),
        saveSettings:({spot})=>new Promise((resolve,reject)=>{
          T.writes.push({spot,fail:()=>reject(new Error('Save unavailable')),save:()=>resolve({spot})});
        }),
      };
      openSettings({fw:T.fw,api,icon:()=>null});
    });
    const trips=page.getByRole('switch',{name:'Trips and bookings'});
    const parcels=page.getByRole('switch',{name:'Parcels and returns'});
    await trips.check();
    await trips.uncheck();
    await parcels.check();
    assert.equal(await page.evaluate(()=>T.writes.length),2);
    await page.evaluate(()=>{ T.writes[1].save(); T.writes[0].fail(); });
    await page.waitForFunction(()=>T.writes.length===3);
    await page.evaluate(()=>T.writes[2].fail());
    await page.waitForFunction(()=>T.toasts.includes('Save unavailable'));
    assert.equal(await trips.isChecked(),false);
    assert.equal(await parcels.isChecked(),true);
    await t.clean();
  } finally { await t.ctx.close(); }
});
