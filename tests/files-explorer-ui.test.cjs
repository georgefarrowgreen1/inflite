// Isolated draft harness: real InFlite components/sheets; synthetic account and
// service boundary. No production account, app mount or network write is used.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync, mkdirSync } = require('node:fs');
const { resolve, extname } = require('node:path');
const ROOT = process.env.INFLITE_ROOT || resolve(__dirname, '..');
const PUBLIC = resolve(ROOT, 'today/public'), ORIGIN = 'http://files-next.test';
const CSP = /Content-Security-Policy: (.*)/.exec(readFileSync(resolve(PUBLIC, '_headers'), 'utf8'))[1];
const { chromium, webkit } = require('playwright');
let browser;
before(async () => { browser = process.env.WEB_UI_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] }); });
after(async () => browser?.close());

const fixture = `
import * as ui from '/roof/ui.js';import {createSheets} from '/roof/sheet.js';import {createFilesExplorer} from '/roof/files-explorer.js';
window.IFL={glyph:()=>'<svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>'};
const ac=new AbortController(),root=document.getElementById('explorer'),listeners=new Set(),folder='A'.repeat(32),file='B'.repeat(32);
const actions=[{id:'preview',label:'Preview'},{id:'download',label:'Download'},{id:'rename',label:'Rename'},{id:'move',label:'Move'},{id:'delete',label:'Delete',destructive:true}];
const T=window.T={calls:[],reads:[],uploads:[],toasts:[],delays:{},pending:{},ac,folder,file,items:new Map(),transfer:[],created:[],revoked:[]};
const item=(id,name,extra={})=>({key:'drive:'+id,id,source:{kind:'drive',id:'drive'},kind:'file',name,parentId:null,mime:'text/plain',size:48,modifiedAt:1000,version:1,sourceLabel:'My Drive',actions:actions.map(a=>({...a})),...extra});
T.items.set(null,[item(folder,'Cycling',{kind:'folder',mime:undefined,size:undefined,actions:[{id:'open',label:'Open'},{id:'rename',label:'Rename'},{id:'move',label:'Move'},{id:'delete',label:'Delete',destructive:true}]}),item(file,'Training notes.txt'),item('C'.repeat(32),'<img onerror=alert(1)>.txt')]);T.items.set(folder,[]);
const originalCreate=URL.createObjectURL.bind(URL),originalRevoke=URL.revokeObjectURL.bind(URL);URL.createObjectURL=blob=>{const value=originalCreate(blob);T.created.push(value);return value};URL.revokeObjectURL=value=>{T.revoked.push(value);originalRevoke(value)};
const F=T.F={ui,signal:ac.signal,session:{view:{user:{id:'owner-a'}}},toast:text=>T.toasts.push(text)};F.sheet=createSheets(F);
const locationName=loc=>loc.kind==='apps'?'From apps':loc.folderId===folder?'Cycling':loc.view==='recent'?'Recent':'My Drive';
const service=T.service={
 locations:loc=>[{name:'My Drive',icon:'cloud',selected:loc.kind==='drive'&&loc.view!=='recent',location:{kind:'drive'}},{name:'Recent',icon:'clock',selected:loc.view==='recent',location:{kind:'drive',view:'recent'}},{name:'From apps',kind:'apps',icon:'apps',selected:loc.kind==='apps',location:{kind:'apps'}}],
 subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},transfers:()=>T.transfer,
 async browse(loc,options){T.reads.push({loc:{...loc},query:options.query,sort:options.sort,cursor:options.cursor,foldersOnly:!!options.foldersOnly});const key=loc.kind==='apps'?'apps':loc.folderId||'root';if(T.delays[key])await new Promise(r=>T.pending[key]=r);if(loc.kind==='apps')return{status:'ready',name:'From apps',items:[{key:'app:chats:photo',id:'photo',name:'Photo from Chats',mime:'application/octet-stream',source:{kind:'app',id:'chats'},kind:'file',sourceLabel:'Chats',actions:[{id:'open-file',label:'Open in Chats',primary:true},{id:'download-file',label:'Download'}]}],capabilities:{}};const all=(T.items.get(loc.folderId)||[]).filter(f=>(!options.foldersOnly||f.kind==='folder')&&(!options.query||f.name.toLowerCase().includes(options.query.toLowerCase())));const offset=T.pages&&options.cursor?Number(options.cursor.split(':')[1]):0;return{status:'ready',folder:loc.folderId?{id:loc.folderId,name:locationName(loc)}:null,ancestors:[],items:T.pages?all.slice(offset,offset+100):all,cursor:T.pages&&all.length>offset+100?'1:'+(offset+100):null,capabilities:{upload:loc.view!=='recent',newFolder:loc.view!=='recent'},usage:{used:96,reserved:0,limit:1073741824}};},
 async run(key,action,options){T.calls.push({key,action,input:options.input,current:options.current()});if(T.delayAction)await new Promise(r=>T.finishAction=r);if(!options.current())return{ok:false,cancelled:true};if(key?.startsWith('app:')){T.explorer.hide();await Promise.resolve();T.handoffCurrent=options.current();return{ok:true};}const rows=[...T.items.values()].flat(),resource=rows.find(f=>f.key===key);if(action==='preview'){if(T.delayPreview)await new Promise(r=>T.finishPreview=r);return{ok:true,blob:T.previewBlob||new Blob(['<script>window.previewExecuted=true</script>\\nActual notes'],{type:'application/octet-stream'})};}if(action==='create-folder'){const id='N'.repeat(32);T.items.get(options.input.parentId).push(item(id,options.input.name,{kind:'folder',parentId:options.input.parentId,actions:[{id:'open',label:'Open'}]}));T.items.set(id,[]);}if(action==='rename'){resource.name=options.input.name;resource.version++;}if(action==='move'){T.items.set(resource.parentId,T.items.get(resource.parentId).filter(f=>f!==resource));resource.parentId=options.input.parentId;resource.version++;T.items.get(resource.parentId).push(resource);}if(action==='delete'){if(resource.kind==='folder'&&T.items.get(resource.id)?.length)return{ok:false,error:'This folder isn’t empty.'};T.items.set(resource.parentId,T.items.get(resource.parentId).filter(f=>f!==resource));}return{ok:true};},
 async upload(files,options){if(!options.current())return;T.uploads.push({folderId:options.folderId,names:files.map(f=>f.name)});},cancelTransfer(id){T.calls.push({cancel:id})}
};
T.explorer=createFilesExplorer(root,F,{service});T.explorer.show();T.emit=change=>{for(const fn of listeners)fn(change)};T.listeners=()=>listeners.size;
`;

async function open(width = 1440) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), page = await ctx.newPage(), errors = [], unknown = [];
  page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => { window.rejections = []; window.violations=[]; addEventListener('unhandledrejection', event => rejections.push(String(event.reason)));document.addEventListener('securitypolicyviolation',event=>violations.push(event.violatedDirective+' '+event.blockedURI)); });
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (url.protocol === 'blob:' && url.origin === ORIGIN) return route.continue();
    if (url.origin !== ORIGIN) { unknown.push(url.href); return route.abort(); }
    if (path === '/') return route.fulfill({ contentType: 'text/html', headers:{'Content-Security-Policy':CSP}, body: '<!doctype html><html data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/roof/roof.css"><link rel="stylesheet" href="/roof/files-view.css"><link rel="stylesheet" href="/fixture.css"><script type="module" src="/fixture.js"></script></head><body><main id="explorer"></main></body></html>' });
    if (path === '/fixture.js') return route.fulfill({ contentType: 'text/javascript', body: fixture });
    if (path === '/fixture.css') return route.fulfill({ contentType: 'text/css', body: 'html,body{height:100%;margin:0}body{padding:16px;background:#f2f4f1}#explorer{height:calc(100dvh - 32px)}@media(max-width:600px){body{padding:0}#explorer{height:100dvh;border-radius:0}}' });
    if (path === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    const directory = PUBLIC, filename = resolve(directory, '.' + path);
    if (!filename.startsWith(directory + '/') || !existsSync(filename)) { unknown.push(path); return route.fulfill({ status: 404, body: 'Unexpected draft fixture resource' }); }
    return route.fulfill({ contentType: ({ '.js': 'text/javascript', '.mjs':'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[extname(filename)] || 'application/octet-stream', body: readFileSync(filename) });
  });
  await page.goto(ORIGIN); await page.getByRole('button', { name: 'Select Training notes.txt', exact: true }).waitFor();
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); await settle();
  const clean = async () => { assert.deepEqual(errors, []); assert.deepEqual(unknown, []); assert.deepEqual(await page.evaluate(() => [rejections,violations]), [[],[]]); };
  return { ctx, page, settle, clean };
}
// WebKit's screenshot helper injects an inline stylesheet, which the real CSP
// correctly refuses. Collect visual artifacts in Chromium; keep WebKit strict.
async function screenshot(page,name){if(process.env.EXPLORER_SCREENSHOTS&&process.env.WEB_UI_BROWSER!=='webkit'){mkdirSync(process.env.EXPLORER_SCREENSHOTS,{recursive:true});await page.screenshot({path:resolve(process.env.EXPLORER_SCREENSHOTS,name+'.png'),caret:'initial'});}}

test('desktop list/grid retains real selection/focus and exposes only actual file actions', async () => {
  const t = await open(); try {
    const row = t.page.getByRole('button', { name: 'Select Training notes.txt', exact: true }); await row.click();
    await row.focus(); await t.page.evaluate(() => { window.originalRow = document.activeElement; T.emit({kind:'transfers'}); });
    assert.equal(await t.page.evaluate(() => document.activeElement === originalRow), true);
    await t.page.evaluate(()=>{T.delays.root=true;T.explorer.refresh()});
    await t.page.locator('.ifx-results[aria-busy="true"]').waitFor();
    assert.equal(await row.isEnabled(),false,'refresh exposes the unavailable row without blurring it');
    assert.equal(await t.page.getByRole('button',{name:'Actions for Training notes.txt',exact:true}).isEnabled(),false);
    assert.equal(await t.page.locator('.ifx-inspector').getByRole('button',{name:'Preview',exact:true}).isEnabled(),false);
    assert.equal(await t.page.evaluate(()=>document.activeElement===originalRow),true);
    await t.page.evaluate(()=>{originalRow.click();document.querySelector('.ifx-file-menu[aria-label="Actions for Training notes.txt"]').click();document.querySelector('.ifx-inspector [data-file-action="preview"]').click()});
    assert.equal(await t.page.getByRole('dialog').count(),0);assert.equal(await t.page.evaluate(()=>T.calls.length),0);
    await t.page.waitForFunction(()=>!!T.pending.root);await t.page.evaluate(()=>{delete T.delays.root;T.pending.root()});
    await t.page.locator('.ifx-results[aria-busy="false"]').waitFor();
    assert.equal(await row.isEnabled(),true);assert.equal(await t.page.locator('.ifx-inspector').getByRole('button',{name:'Preview',exact:true}).isEnabled(),true);
    assert.equal(await t.page.evaluate(()=>document.activeElement===originalRow),true,'the same focused node survives loading and readiness');

    await t.page.evaluate(()=>{T.transfer=[{id:'upload-1',name:'Training.fit',status:'uploading',label:'Uploading',progress:.5,cancelable:true}];T.emit({kind:'transfers'})});
    const transfer=t.page.locator('.ifx-transfer');assert.equal(await transfer.locator('svg[data-icon="upload"]').count(),1);assert.equal(await transfer.getByRole('button',{name:'Cancel upload of Training.fit',exact:true}).count(),1);
    await t.page.evaluate(()=>{T.transfer=[{...T.transfer[0],status:'done',label:'Uploaded',progress:1,cancelable:false}];T.emit({kind:'transfers'})});
    assert.equal(await transfer.locator('svg[data-icon="check"]').count(),1,'service done status renders the completed check icon');assert.equal(await transfer.getByText('Uploaded',{exact:true}).count(),1);assert.equal(await transfer.locator('progress').evaluate(node=>node.value),1);assert.equal(await transfer.getByRole('button').count(),0);assert.equal(await t.page.evaluate(()=>document.activeElement===originalRow),true);
    await t.page.getByRole('button', { name: 'Grid view', exact: true }).click(); assert.equal(await t.page.locator('#explorer').getAttribute('data-file-view'), 'grid');
    assert.equal(await t.page.getByRole('button', { name: 'Select <img onerror=alert(1)>.txt', exact: true }).count(), 1); assert.equal(await t.page.locator('#explorer img').count(), 0);
    await screenshot(t.page,'desktop-grid');
    await t.page.getByRole('button', { name: 'Actions for Training notes.txt', exact: true }).click();
    const menu = t.page.getByRole('dialog', { name: 'Training notes.txt', exact: true }); assert.equal(await menu.locator('button button').count(), 0);
    for (const label of ['Preview', 'Download', 'Rename', 'Move', 'Delete']) assert.equal(await menu.getByRole('button', { name: label, exact: true }).count(), 1);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('mobile details use the native sheet and text preview stays escaped', async () => {
  const t = await open(390); try {
    await t.page.getByRole('button', { name: 'Select Training notes.txt', exact: true }).click();
    const details = t.page.getByRole('dialog', { name: 'File details', exact: true }); await details.waitFor();
    await screenshot(t.page,'mobile-details');
    await details.getByRole('button', { name: 'Preview', exact: true }).click(); await details.locator('pre').waitFor();
    assert.equal(await t.page.evaluate(()=>T.calls.find(call=>call.action==='preview').input.version),1,'preview is fenced to the version observed by the Explorer');
    assert.match(await details.locator('pre').innerText(), /<script>/); assert.equal(await t.page.evaluate(() => !!window.previewExecuted), false);
    assert.equal(await details.locator('script').count(), 0);
    assert.equal(await details.locator('button button').count(), 0);
    assert.equal(await t.page.locator('#explorer').evaluate(node => node.scrollWidth <= node.clientWidth + 1), true);
    assert.equal(await t.page.locator('.ifx-file-main,.ifx-file-menu').evaluateAll(nodes => nodes.filter(n=>n.getClientRects().length).every(n=>n.getBoundingClientRect().height>=44)), true);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('new folder, rename and move call actual service actions; app sources hide Drive controls', async () => {
  const t = await open(); try {
    await t.page.getByRole('button', { name: 'New folder', exact: true }).click(); await t.page.getByRole('textbox', { name: 'Folder name', exact: true }).fill('Travel');
    await t.page.getByRole('button', { name: 'Create folder', exact: true }).click(); await t.page.getByRole('button', { name: 'Select Travel', exact: true }).waitFor();
    await t.page.getByRole('button', { name: 'Select Training notes.txt', exact: true }).click(); await t.page.locator('.ifx-inspector').getByRole('button', { name: 'Rename', exact: true }).click();
    await t.page.getByRole('textbox', { name: 'File name', exact: true }).fill('Updated notes.txt'); await t.page.getByRole('button', { name: 'Save name', exact: true }).click();
    await t.page.getByRole('button', { name: 'Select Updated notes.txt', exact: true }).waitFor();
    await t.page.locator('.ifx-inspector').getByRole('button', { name: 'Move', exact: true }).click(); const move = t.page.getByRole('dialog', { name: 'Move Updated notes.txt', exact: true });
    await move.getByRole('button', { name: 'Cycling', exact: true }).click(); await move.getByRole('button', { name: 'Move here', exact: true }).click();
    await t.page.waitForFunction(() => T.calls.some(call => call.action==='move'&&call.input.parentId===T.folder));
    await t.page.getByRole('button', { name: 'Select Updated notes.txt', exact: true }).waitFor({state:'hidden'});
    await t.page.getByRole('button', { name: 'From apps', exact: true }).click(); await t.page.getByRole('button', { name: 'Select Photo from Chats', exact: true }).waitFor();
    assert.equal(await t.page.getByRole('button', { name: 'Upload', exact: true }).count(), 0); assert.equal(await t.page.getByRole('button', { name: 'New folder', exact: true }).count(), 0);
    await t.page.getByRole('button', { name: 'Select Photo from Chats', exact: true }).click(); assert.equal(await t.page.locator('.ifx-inspector').getByRole('button', { name: 'Rename', exact: true }).count(), 0);
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('the native file chooser captures its original Drive folder and does not auto-import after account teardown', async () => {
  const t = await open(); try {
    const pending = t.page.waitForEvent('filechooser'); await t.page.getByRole('button', { name: 'Upload', exact: true }).click(); const chooser = await pending;
    await t.page.evaluate(() => T.explorer.show({kind:'drive',folderId:T.folder}));
    await chooser.setFiles([{ name: 'Training.fit', mimeType: 'application/octet-stream', buffer: Buffer.from('fixture') }]);
    await t.page.waitForFunction(() => T.uploads.length===1); assert.deepEqual(await t.page.evaluate(() => T.uploads), [{folderId:null,names:['Training.fit']}]);
    const again = t.page.waitForEvent('filechooser'); await t.page.getByRole('button', { name: 'Upload', exact: true }).click(); const retired = await again;
    await t.page.evaluate(() => {T.F.session.view.user.id='owner-b';T.ac.abort()});
    await retired.setFiles([{ name: 'Retired.fit', mimeType: 'application/octet-stream', buffer: Buffer.from('fixture') }]);
    assert.equal(await t.page.evaluate(() => T.uploads.length),1);assert.equal(await t.page.evaluate(() => T.listeners()),0);assert.equal(await t.page.locator('#explorer').innerText(),'');
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('closing preview retires delayed bytes and native app handoff remains live across Explorer hide', async () => {
  const t = await open(390); try {
    await t.page.evaluate(() => T.delayPreview=true); await t.page.getByRole('button', { name:'Select Training notes.txt',exact:true }).click();
    const details=t.page.getByRole('dialog',{name:'File details',exact:true});await details.getByRole('button',{name:'Preview',exact:true}).click();await t.page.waitForFunction(()=>!!T.finishPreview);
    await details.getByRole('button',{name:'Close',exact:true}).click();await t.page.evaluate(()=>T.finishPreview());await t.settle();assert.equal(await t.page.locator('dialog[open]').count(),0);assert.equal(await t.page.locator('pre').count(),0);
    await t.page.evaluate(()=>T.explorer.show({kind:'apps'}));await t.page.getByRole('button',{name:'Select Photo from Chats',exact:true}).click();
    await t.page.getByRole('dialog',{name:'File details',exact:true}).getByRole('button',{name:'Open in Chats',exact:true}).click();
    await t.page.waitForFunction(()=>T.handoffCurrent===true);assert.equal(await t.page.locator('dialog[open]').count(),0);
    assert.equal(await t.page.evaluate(()=>T.calls.at(-1).action),'open-file');await t.clean();
  } finally { await t.ctx.close(); }
});

test('image preview is owner-scoped, revokes its URL on close, and unsupported active content is rejected',async()=>{
 const t=await open(390);try{
  await t.page.evaluate(()=>{T.items.get(null).find(item=>item.id===T.file).mime='image/png';T.previewBlob=new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMouW/2HwAF3QKJUpbpuAAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0))],{type:'application/octet-stream'});T.explorer.refresh()});
  await t.page.getByRole('button',{name:'Select Training notes.txt',exact:true}).click();const details=t.page.getByRole('dialog',{name:'File details',exact:true});
  await details.getByRole('button',{name:'Preview',exact:true}).click();const viewer=t.page.getByRole('dialog',{name:'Training notes.txt',exact:true});await viewer.locator('.fv350-stage img').waitFor();await t.page.waitForFunction(()=>T.created.length===1);
  await viewer.getByRole('button',{name:'Close',exact:true}).click();await details.getByRole('button',{name:'Close',exact:true}).click();assert.deepEqual(await t.page.evaluate(()=>T.revoked),await t.page.evaluate(()=>T.created));
  await t.page.evaluate(()=>{T.items.get(null).find(item=>item.id===T.file).mime='text/html';T.explorer.refresh()});await t.page.getByRole('button',{name:'Select Training notes.txt',exact:true}).click();
  const unsupported=t.page.getByRole('dialog',{name:'File details',exact:true});await unsupported.getByRole('button',{name:'Preview',exact:true}).click();await unsupported.getByText('Preview isn’t supported for this file. Download it to open it.',{exact:true}).waitFor();
  assert.equal(await t.page.evaluate(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/pdf/preview.js')||e.name.includes('/vendor/pdfjs/'))),false);
  assert.equal(await unsupported.locator('iframe,object,embed,script').count(),0);assert.equal(await t.page.evaluate(()=>T.created.length),1);await t.clean();
 }finally{await t.ctx.close();}
});

test('narrow phone and tablet layouts keep details reachable, targets padded and query prefill ephemeral',async()=>{
 for(const width of [320,768,980,1200,1280,1440]){
  const t=await open(width);try{
   await t.page.evaluate(()=>T.explorer.show({kind:'drive'},{query:'Training'}));await t.page.waitForFunction(()=>T.reads.at(-1).query==='Training'&&document.querySelector('.ifx-results').getAttribute('aria-busy')==='false');
   assert.equal(await t.page.getByRole('searchbox').inputValue(),'Training');assert.equal(await t.page.evaluate(()=>location.href.includes('Training')||JSON.stringify(history.state).includes('Training')),false);
   await t.page.getByRole('button',{name:'Select Training notes.txt',exact:true}).click();
   if(width<1032)await t.page.getByRole('dialog',{name:'File details',exact:true}).waitFor();else await t.page.locator('.ifx-inspector').getByRole('button',{name:'Preview',exact:true}).waitFor();
   assert.equal(await t.page.locator('#explorer').evaluate(node=>node.scrollWidth<=node.clientWidth+1),true,'root overflow at '+width);
   assert.equal(await t.page.locator('.ifx-toolbar button').evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length).every(n=>n.getBoundingClientRect().height>=44)),true,'toolbar targets at '+width);
   await t.clean();
  }finally{await t.ctx.close();}
 }
});

test('real pages keep all entries reachable, restore per-page selection/focus, and reset cursors for search/sort',async()=>{
 const t=await open();try{
  await t.page.evaluate(()=>{const template=T.items.get(null).find(item=>item.id===T.file);T.pages=true;T.items.set(null,Array.from({length:201},(_,index)=>{const id=String(index).padStart(32,'0');return{...template,key:'drive:'+id,id,name:'File '+String(index).padStart(3,'0')+'.txt'}}));T.explorer.refresh({reset:true})});
  await t.page.getByRole('button',{name:'Select File 050.txt',exact:true}).click();await t.page.getByRole('button',{name:'Next page',exact:true}).click();
  await t.page.getByRole('button',{name:'Select File 150.txt',exact:true}).waitFor();assert.equal(await t.page.getByRole('button',{name:'Select File 050.txt',exact:true}).count(),0);
  await t.page.getByRole('button',{name:'Select File 150.txt',exact:true}).click();await t.page.getByRole('button',{name:'Next page',exact:true}).click();
  await t.page.getByRole('button',{name:'Select File 200.txt',exact:true}).waitFor();assert.equal(await t.page.getByRole('button',{name:'Next page',exact:true}).isDisabled(),true);
  await t.page.getByRole('button',{name:'Previous page',exact:true}).click();await t.page.getByRole('button',{name:'Select File 150.txt',exact:true}).waitFor();
  assert.equal(await t.page.getByRole('button',{name:'Select File 150.txt',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await t.page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Select File 150.txt');
  await t.page.getByRole('button',{name:'Previous page',exact:true}).click();await t.page.getByRole('button',{name:'Select File 050.txt',exact:true}).waitFor();assert.equal(await t.page.getByRole('button',{name:'Select File 050.txt',exact:true}).getAttribute('aria-pressed'),'true');
  await t.page.getByRole('button',{name:'Next page',exact:true}).click();await t.page.getByRole('button',{name:'Select File 100.txt',exact:true}).waitFor();
  await t.page.getByRole('combobox',{name:'Sort files',exact:true}).selectOption('modified');await t.page.waitForFunction(()=>T.reads.at(-1).sort==='modified'&&T.reads.at(-1).cursor===null);await t.page.getByRole('button',{name:'Select File 000.txt',exact:true}).waitFor();
  await t.page.getByRole('searchbox').fill('File 200');await t.page.getByRole('button',{name:'Select File 200.txt',exact:true}).waitFor();assert.equal(await t.page.evaluate(()=>T.reads.at(-1).cursor),null);assert.equal(await t.page.locator('.ifx-file').count(),1);
  await t.clean();
 }finally{await t.ctx.close();}
});

test('Move can choose destinations beyond the first folder page without replacing the Explorer listing',async()=>{
 const t=await open();try{
  await t.page.getByRole('button',{name:'Select Training notes.txt',exact:true}).click();
  await t.page.evaluate(()=>{const base=T.items.get(null)[0];const folders=Array.from({length:201},(_,index)=>{const id=String(index).padStart(32,'0');T.items.set(id,[]);return{...base,key:'drive:'+id,id,name:'Folder '+String(index).padStart(3,'0'),kind:'folder'}});T.items.set(null,[...T.items.get(null),...folders]);T.pages=true;});
  await t.page.locator('.ifx-inspector').getByRole('button',{name:'Move',exact:true}).click();const move=t.page.getByRole('dialog',{name:'Move Training notes.txt',exact:true});
  await move.getByRole('button',{name:'Folder 050',exact:true}).waitFor();await move.getByRole('button',{name:'Next folder page',exact:true}).click();
  await move.getByRole('button',{name:'Folder 150',exact:true}).click();await move.getByRole('button',{name:'Move here',exact:true}).click();
  await t.page.waitForFunction(()=>T.calls.some(call=>call.action==='move'&&call.input.parentId===String(150).padStart(32,'0')));
  assert.equal(await t.page.evaluate(()=>T.reads.some(read=>read.foldersOnly&&read.cursor==='1:100')),true);await t.clean();
 }finally{await t.ctx.close();}
});

test('multi-selection preserves observed versions and reports partial batch outcomes without discarding successes',async()=>{
 const t=await open(390);try{
  await t.page.evaluate(()=>{for(const item of T.items.get(null))if(item.kind==='file')item.actions.push({id:'trash',label:'Move to Trash',destructive:true});T.service.batch=async(refs,action,input,lease)=>{T.batch={refs,action,input,current:lease.current()};return{ok:false,results:refs.map((value,index)=>({key:value.key,ok:index===0,...(index?{error:'Changed elsewhere. Refresh this file.'}:{})}))};};T.emit({kind:'resources'});});
  await t.page.getByRole('button',{name:'Select files',exact:true}).click();
  await t.page.getByRole('checkbox',{name:'Include Training notes.txt in selection',exact:true}).check();
  await t.page.getByRole('checkbox',{name:'Include <img onerror=alert(1)>.txt in selection',exact:true}).check();
  const bulk=t.page.getByRole('group',{name:'Selected files',exact:true});await bulk.getByRole('button',{name:'Move to Trash',exact:true}).click();
  const confirm=t.page.locator('dialog[data-sheet=files-batch][open]');await confirm.getByRole('button',{name:'Move to Trash',exact:true}).click();
  const result=t.page.getByRole('dialog',{name:'Some items need attention',exact:true});await result.waitFor();assert.match(await result.innerText(),/1 updated\. 1 need attention/);assert.match(await result.innerText(),/Changed elsewhere/);
  assert.deepEqual(await t.page.evaluate(()=>T.batch),{refs:[{key:'drive:'+'B'.repeat(32),version:1},{key:'drive:'+'C'.repeat(32),version:1}],action:'trash',input:{},current:true});
  assert.equal(await result.locator('img[onerror]').count(),0);assert.equal(await t.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await t.clean();
 }finally{await t.ctx.close();}
});

test('Copy selects an independent destination and name while keeping the original observed version',async()=>{
 const t=await open();try{
  await t.page.evaluate(()=>{const file=T.items.get(null).find(item=>item.kind==='file');file.actions.push({id:'copy',label:'Copy'});T.emit({kind:'resources'});});
  await t.page.getByRole('button',{name:'Select Training notes.txt',exact:true}).click();await t.page.locator('.ifx-inspector').getByRole('button',{name:'Copy',exact:true}).click();
  const copy=t.page.getByRole('dialog',{name:'Copy Training notes.txt',exact:true});await copy.getByRole('textbox',{name:'Copy name',exact:true}).fill('Ride notes copy.txt');
  await copy.getByRole('button',{name:'Cycling',exact:true}).click();await copy.getByRole('button',{name:'Copy here',exact:true}).click();
  await t.page.waitForFunction(()=>T.calls.some(call=>call.action==='copy'));
  const call=await t.page.evaluate(()=>T.calls.find(call=>call.action==='copy'));assert.deepEqual(call.input,{parentId:'A'.repeat(32),version:1,name:'Ride notes copy.txt'});assert.equal(call.current,true);await t.clean();
 }finally{await t.ctx.close();}
});

test('internal drag emits only an opaque account token and real folder-drop batches keep observed references',async()=>{
 const t=await open();try{
  const payload=await t.page.evaluate(()=>{
   T.service.prepareDrag=refs=>{T.dragRefs=refs;return'd'.repeat(32)};T.service.resolveDrag=token=>token==='d'.repeat(32)?[T.items.get(null).find(item=>item.id===T.file)]:[];
   T.service.batch=async(refs,action,input,lease)=>{T.dropped={refs,action,input,current:lease.current()};return{ok:true,results:refs.map(value=>({key:value.key,ok:true}))}};
   const data=new DataTransfer(),source=document.querySelector('[data-file-key="drive:'+T.file+'"]'),target=document.querySelector('[data-file-key="drive:'+T.folder+'"]');
   source.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:data}));target.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}));return{types:[...data.types],token:data.getData('application/x-inflite-files-token'),plain:data.getData('text/plain')};
  });
  assert.deepEqual(payload,{types:['application/x-inflite-files-token'],token:'d'.repeat(32),plain:''});
  await t.page.waitForFunction(()=>!!T.dropped);assert.deepEqual(await t.page.evaluate(()=>T.dropped),{refs:[{key:'drive:'+'B'.repeat(32),version:1}],action:'move',input:{parentId:'A'.repeat(32)},current:true});await t.clean();
 }finally{await t.ctx.close();}
});

test('selection controls retain focus through a held refresh and shift-click selects a real bounded range',async()=>{
 const t=await open();try{
  await t.page.getByRole('button',{name:'Select files',exact:true}).click();const checkbox=t.page.getByRole('checkbox',{name:'Include Training notes.txt in selection',exact:true});await checkbox.check();
  await t.page.evaluate(()=>{T.delays.root=true;T.emit({kind:'resources'});});await t.page.waitForFunction(()=>!!T.pending.root);
  assert.equal(await checkbox.evaluate(node=>node===document.activeElement),true);assert.equal(await checkbox.getAttribute('aria-disabled'),'true');
  await checkbox.evaluate(node=>node.click());assert.equal(await checkbox.isChecked(),true);
  const bulk=t.page.getByRole('group',{name:'Selected files',exact:true}),move=bulk.getByRole('button',{name:'Move',exact:true});await move.evaluate(node=>{node.focus();node.click();});assert.equal(await t.page.locator('dialog[open]').count(),0);
  await t.page.evaluate(()=>{delete T.delays.root;T.pending.root();});await t.page.waitForFunction(()=>document.querySelector('.ifx-select-check[aria-label="Include Training notes.txt in selection"]')?.getAttribute('aria-disabled')==='false');
  assert.equal(await move.evaluate(node=>node===document.activeElement),true);
  await t.page.getByRole('button',{name:'Finish selection',exact:true}).click();await t.page.getByRole('button',{name:'Select Cycling',exact:true}).click();
  await t.page.getByRole('button',{name:'Select <img onerror=alert(1)>.txt',exact:true}).click({modifiers:['Shift']});assert.equal(await t.page.getByRole('checkbox',{checked:true}).count(),3);await t.clean();
 }finally{await t.ctx.close();}
});


for (const [width, theme] of [[320, 'dark'], [390, 'dark'], [1440, 'light']]) test(`folder action sheets keep icons bounded and labels readable at ${width}px ${theme}`, async () => {
  const t = await open(width);
  try {
    await t.page.evaluate(theme => { document.documentElement.dataset.theme = theme; const folder = T.items.get(null)[0]; folder.name = 'Documents'; folder.actions[0].icon = 'folder'; T.explorer.refresh(); }, theme);
    const more = t.page.getByRole('button', { name: 'Actions for Documents', exact: true }); await more.click();
    const menu = t.page.getByRole('dialog', { name: 'Documents', exact: true });
    for (const label of ['Open', 'Rename', 'Move', 'Delete']) {
      const row = menu.getByRole('button', { name: label, exact: true });
      const box = await row.boundingBox(), glyph = await row.locator('svg').boundingBox(), text = await row.locator('span').boundingBox();
      assert.ok(box.height >= 44 && box.height <= 64, `${label} is one comfortable row`);
      assert.deepEqual([glyph.width, glyph.height], [20, 20]);
      assert.ok(Math.abs(glyph.y + glyph.height / 2 - box.y - box.height / 2) < 1, 'the icon is vertically centred');
      assert.ok(text.x - glyph.x - glyph.width >= 11, 'label has space beside the icon');
      assert.ok(text.height <= 24, `${label} fits on one line`);
      const style = await row.evaluate(n => ({ round: parseFloat(getComputedStyle(n).borderRadius), inset: parseFloat(getComputedStyle(n).paddingLeft) }));
      assert.ok(style.round >= 16 && style.inset >= 16);
    }
    assert.equal(await menu.evaluate(n => n.scrollWidth > n.clientWidth + 1), false);
    assert.ok((await menu.boundingBox()).height < 500, 'actions do not turn into oversized panels');
    await screenshot(t.page, `folder-actions-${width}-${theme}`);
    await menu.getByRole('button', { name: 'Rename', exact: true }).click();
    const rename = t.page.getByRole('dialog', { name: 'Rename', exact: true });
    assert.equal(await rename.getByRole('textbox', { name: 'File name', exact: true }).inputValue(), 'Documents');
    await rename.getByRole('button', { name: 'Close', exact: true }).click();
    await more.click(); await t.page.getByRole('dialog', { name: 'Documents', exact: true }).getByRole('button', { name: 'Open', exact: true }).click();
    await t.page.getByText('This folder is empty.', { exact: true }).waitFor();
    await t.clean();
  } finally { await t.ctx.close(); }
});

test('favourites and multi-selection stay legible in compact grid cards while progress keeps row icons stable',async()=>{
 const t=await open(390);try{
  await t.page.evaluate(()=>{const file=T.items.get(null).find(item=>item.id===T.file);file.favourite=true;file.name='A long coastal training route with a descriptive filename.gpx';T.emit({kind:'resources'});});
  const row=t.page.getByRole('button',{name:'Select A long coastal training route with a descriptive filename.gpx',exact:true});await row.waitFor();
  assert.equal(await row.getAttribute('aria-description'),'Favourite');
  await row.evaluate(node=>window.heldFileIcon=node.querySelector('.ifx-file-symbol svg'));
  await t.page.evaluate(()=>T.emit({kind:'transfers'}));assert.equal(await row.evaluate(node=>node.querySelector('.ifx-file-symbol svg')===heldFileIcon),true);
  await t.page.getByRole('button',{name:'Grid view',exact:true}).click();
  assert.equal(await row.locator('.ifx-file-name').evaluate(node=>getComputedStyle(node).webkitLineClamp),'2');
  assert.equal(await t.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await t.page.getByRole('button',{name:'Select files',exact:true}).click();
  await t.page.getByRole('checkbox',{name:'Include A long coastal training route with a descriptive filename.gpx in selection',exact:true}).check();await t.page.getByRole('checkbox',{name:'Include <img onerror=alert(1)>.txt in selection',exact:true}).check();
  assert.equal(await t.page.locator('.ifx-file[data-selected=true]').count(),2);assert.equal(await row.getAttribute('aria-pressed'),'true');
  assert.ok(await row.evaluate(node=>getComputedStyle(node).transitionDuration.split(',').every(value=>parseFloat(value)<.001)),'reduced motion keeps controls still');await screenshot(t.page,'phone390-refined-grid-selection');await t.clean();
 }finally{await t.ctx.close();}
});

test('upload progress preserves the focused cancel control and retires it safely when a transfer finishes',async()=>{
 const t=await open();try{
  await t.page.evaluate(()=>{T.transfer=[{id:'stable-upload',name:'Private route.gpx',status:'uploading',label:'Uploading',progress:.2,cancelable:true}];T.emit({kind:'transfers'});});
  const cancel=t.page.getByRole('button',{name:'Cancel upload of Private route.gpx',exact:true});await cancel.focus();await cancel.evaluate(node=>window.heldCancel=node);
  await t.page.evaluate(()=>{T.transfer[0]={...T.transfer[0],progress:.7};T.emit({kind:'transfers'});});
  assert.equal(await cancel.evaluate(node=>node===heldCancel&&node===document.activeElement),true);assert.equal(await t.page.locator('.ifx-transfer progress').evaluate(node=>node.value),.7);
  await t.page.evaluate(()=>{T.transfer[0]={...T.transfer[0],status:'done',label:'Uploaded',progress:1,cancelable:false};T.emit({kind:'transfers'});heldCancel.click();});
  assert.equal(await cancel.count(),0);assert.equal(await t.page.locator('.ifx-main').evaluate(node=>node===document.activeElement),true);assert.equal(await t.page.evaluate(()=>T.calls.some(call=>call.cancel==='stable-upload')),false);await t.clean();
 }finally{await t.ctx.close();}
});

test('rename from a contextual menu returns focus to the same updated row action control',async()=>{
 const t=await open();try{
  const menu=t.page.getByRole('button',{name:'Actions for Training notes.txt',exact:true});await menu.click();
  await t.page.locator('dialog[data-sheet=files-actions][open]').getByRole('button',{name:'Rename',exact:true}).click();
  const rename=t.page.locator('dialog[data-sheet=files-rename][open]');await rename.getByRole('textbox',{name:'File name',exact:true}).fill('Renamed route notes.txt');await rename.getByRole('button',{name:'Save name',exact:true}).click();await rename.waitFor({state:'detached'});
  const updated=t.page.getByRole('button',{name:'Actions for Renamed route notes.txt',exact:true});await updated.waitFor();assert.equal(await updated.evaluate(node=>node===document.activeElement),true);await t.clean();
 }finally{await t.ctx.close();}
});


test('an explicit Files refresh consumes pending query and resource invalidations without disabling its fresh rows again',async()=>{
 const t=await open();try{
  const search=t.page.getByRole('searchbox').first();await search.fill('Training');
  const count=await t.page.evaluate(()=>{const n=T.reads.length;T.emit({kind:'resources',source:{kind:'drive'}});T.explorer.refresh();return n});
  await t.page.waitForFunction(()=>T.reads.at(-1).query==='Training'&&document.querySelector('.ifx-results').getAttribute('aria-busy')==='false');
  // Both former deadlines (80ms invalidation, 250ms query) must pass without
  // another read. This checks timer cancellation, not visual settling.
  await t.page.waitForTimeout(320);
  assert.equal(await t.page.evaluate(()=>T.reads.length),count+1);
  assert.equal(await t.page.locator('.ifx-results').getAttribute('aria-busy'),'false');
  assert.equal(await search.inputValue(),'Training');await t.clean();
 }finally{await t.ctx.close()}
});
test('touch hold selects once and keeps selection mode for a second file',async()=>{
 const t=await open(390);try{const first=t.page.getByRole('button',{name:'Select Training notes.txt',exact:true});await first.dispatchEvent('pointerdown',{pointerType:'touch',clientX:100,clientY:300});await t.page.waitForTimeout(600);await first.dispatchEvent('pointerup',{pointerType:'touch',clientX:100,clientY:300});await first.dispatchEvent('click');assert.equal(await t.page.getByRole('checkbox',{name:'Include Training notes.txt in selection'}).isChecked(),true);const next=t.page.getByRole('button',{name:'Select Cycling',exact:true});await next.dispatchEvent('pointerdown',{pointerType:'touch',clientX:100,clientY:200});await t.page.waitForTimeout(600);await next.dispatchEvent('pointerup',{pointerType:'touch',clientX:100,clientY:200});await next.dispatchEvent('click');assert.equal(await t.page.locator('.ifx-select-check:checked').count(),2);await t.clean()}finally{await t.ctx.close()}
});

test('PDF preview recovers a failed first render and keeps rapid page changes within the document',async()=>{
 const t=await open(390);
 try{
  await t.page.route('**/roof/vendor/pdfjs/pdf.mjs',route=>route.fulfill({contentType:'text/javascript',body:`
   export const GlobalWorkerOptions={};
   export function getDocument(){
    const document={numPages:2,async getPage(n){
     T.pagesRequested.push(n);
     if(n<1||n>2)throw Error('Invalid page');
     if(T.failFirstPage){T.failFirstPage=false;throw Error('The page could not be read')}
     return {getViewport:()=>({width:240,height:320}),cleanup(){},render(){
      let rejectRender;
      const promise=new Promise((resolve,reject)=>{rejectRender=reject;if(T.holdRender)T.completeRender=resolve;else resolve()});
      return {promise,cancel(){rejectRender(Error('Rendering cancelled'))}};
     }};
    }};
    return {promise:Promise.resolve(document),destroy(){T.destroyed=true}};
   }`}));
  await t.page.evaluate(()=>{
   T.items.get(null).find(item=>item.id===T.file).mime='application/pdf';
   T.pagesRequested=[];T.failFirstPage=true;T.explorer.refresh();
  });
  await t.page.getByRole('button',{name:'Select Training notes.txt',exact:true}).click();
  await t.page.getByRole('dialog',{name:'File details'}).getByRole('button',{name:'Preview',exact:true}).click();
  const viewer=t.page.getByRole('dialog',{name:'Training notes.txt'});
  await viewer.getByText('The page could not be read',{exact:true}).waitFor();
  await viewer.getByRole('button',{name:'Retry',exact:true}).click();
  await viewer.getByText('Page 1 of 2',{exact:true}).waitFor();
  await t.page.evaluate(()=>{T.holdRender=true});
  const next=viewer.getByRole('button',{name:'Next page',exact:true});
  await next.evaluate(button=>{button.click();button.click()});
  await t.page.waitForFunction(()=>typeof T.completeRender==='function');
  assert.equal(await next.isDisabled(),true);
  await t.page.evaluate(()=>{T.holdRender=false});
  const zoom=viewer.getByRole('button',{name:'Zoom in',exact:true});
  await zoom.focus();
  await zoom.press('Enter');
  await viewer.getByText('Page 2 of 2',{exact:true}).waitFor();
  assert.deepEqual(await t.page.evaluate(()=>T.pagesRequested),[1,1,2,2]);
  assert.equal(await zoom.evaluate(button=>button===document.activeElement),true);
  await viewer.getByRole('button',{name:'Close',exact:true}).click();
  await t.page.waitForFunction(()=>T.destroyed===true);
  await t.clean();
 }finally{await t.ctx.close()}
});

test('password-protected PDF explains a rejected password and cancels the pending preview on dismissal',async()=>{
 const t=await open(390);
 try{
  await t.page.route('**/roof/vendor/pdfjs/pdf.mjs',route=>route.fulfill({contentType:'text/javascript',body:`
   export const GlobalWorkerOptions={},PasswordResponses={NEED_PASSWORD:1,INCORRECT_PASSWORD:2};
   export function getDocument(){
    let reject;
    const task={promise:new Promise((_,r)=>{reject=r}),destroy(){T.destroyed=true;reject(Error('Closed'))}};
    function submit(){task.onPassword(submit,PasswordResponses.INCORRECT_PASSWORD)}
    queueMicrotask(()=>task.onPassword(submit,PasswordResponses.NEED_PASSWORD));
    return task;
   }`}));
  await t.page.evaluate(()=>{
   T.items.get(null).find(item=>item.id===T.file).mime='application/pdf';
   T.explorer.refresh();
  });
  await t.page.getByRole('button',{name:'Select Training notes.txt',exact:true}).click();
  const details=t.page.getByRole('dialog',{name:'File details'});
  await details.getByRole('button',{name:'Preview',exact:true}).click();
  const prompt=t.page.getByRole('dialog',{name:'PDF password'});
  await prompt.getByLabel('PDF password',{exact:true}).fill('wrong');
  await prompt.getByRole('button',{name:'Open',exact:true}).click();
  await prompt.getByText('Incorrect password. Try again.',{exact:true}).waitFor();
  assert.equal(await prompt.getByLabel('PDF password',{exact:true}).inputValue(),'');
  await prompt.getByRole('button',{name:'Close',exact:true}).click();
  await t.page.waitForFunction(()=>T.destroyed===true);
  assert.equal(await t.page.getByRole('dialog',{name:'Training notes.txt'}).count(),0);
  assert.equal(await details.isVisible(),true);
  await t.clean();
 }finally{await t.ctx.close()}
});

test('an opened PDF can turn pages offline without retaining private file bytes in Cache Storage',async()=>{
 const t=await open(390);
 try{
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>',
   '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 320] /Resources <<>> >>',
   '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 320] /Resources <<>> >>'];
  let pdf='%PDF-1.4\n';const offsets=[0];
  for(const [index,value] of objects.entries()){offsets.push(pdf.length);pdf+=(index+1)+' 0 obj\n'+value+'\nendobj\n';}
  const xref=pdf.length;
  pdf+='xref\n0 5\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('');
  pdf+='trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  await t.page.evaluate(pdf=>{
   T.items.get(null).find(item=>item.id===T.file).mime='application/pdf';
   T.previewBlob=new Blob([pdf],{type:'application/pdf'});T.explorer.refresh();
  },pdf);
  await t.page.getByRole('button',{name:'Select Training notes.txt',exact:true}).click();
  await t.page.getByRole('dialog',{name:'File details'}).getByRole('button',{name:'Preview',exact:true}).click();
  const viewer=t.page.getByRole('dialog',{name:'Training notes.txt'});
  await viewer.getByText('Page 1 of 2',{exact:true}).waitFor();
  await t.ctx.setOffline(true);
  const requests=[];
  await t.page.route('**/*',route=>{requests.push(route.request().url());return route.abort()});
  await viewer.getByRole('button',{name:'Next page',exact:true}).click();
  await viewer.getByText('Page 2 of 2',{exact:true}).waitFor();
  assert.equal(await viewer.locator('canvas[aria-label="PDF page 2"]').count(),1);
  assert.deepEqual(requests,[]);
  assert.equal(await t.page.evaluate(async()=>!globalThis.caches||(await caches.keys()).length===0),true);
  await t.clean();
 }finally{await t.ctx.close()}
});

for(const width of [320,390,1440])test('Everyday Files limits bulk actions to the type on screen at '+width,async()=>{
 const t=await open(width);
 try{
  const {page}=t, type=page.getByLabel('Filter by file type');
  await type.selectOption('documents');
  await page.getByRole('button',{name:'Select Cycling',exact:true}).waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Select files',exact:true}).click();
  await page.getByRole('button',{name:'Select this page',exact:true}).click();
  const count=page.locator('.ifx-bulk [role=status]');
  await page.waitForFunction(()=>document.querySelector('.ifx-bulk [role=status]')?.textContent.startsWith('2 selected'));
  assert.match(await count.textContent(),/2 selected · 96/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await t.clean();
  if(process.env.APP_SHOTS&&width===390)await page.screenshot({path:process.env.APP_SHOTS+'/files.png'});
  await type.selectOption('folder');
  await page.getByRole('button',{name:'Select Cycling',exact:true}).waitFor();
  assert.match(await count.textContent(),/^0 selected/);
  assert.equal(await page.getByRole('button',{name:'Select Training notes.txt',exact:true}).count(),0);
 }finally{await t.ctx.close()}
});
