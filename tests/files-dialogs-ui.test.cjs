const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const{readFileSync,existsSync,mkdirSync}=require('node:fs');
const{resolve,extname}=require('node:path');
const{chromium,webkit}=require('playwright');
const PUBLIC=resolve(__dirname,'../today/public'),ORIGIN='http://dialogs.ifl.test';
const CSP=/Content-Security-Policy: (.*)/.exec(readFileSync(resolve(PUBLIC,'_headers'),'utf8'))[1];let browser;
before(async()=>{browser=process.env.WEB_UI_BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});});
after(async()=>browser?.close());
const fixture=`
import*as ui from'/roof/ui.js';import{createSheets}from'/roof/sheet.js';import{createFilesDialogs}from'/roof/files-dialogs.js';
window.IFL={glyph:()=>'<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z" fill="none" stroke="currentColor"/></svg>'};
const ac=new AbortController(),folder='a'.repeat(32),doc='b'.repeat(32),other='c'.repeat(32),listeners=new Set();
const item=(id,name,patch={})=>({key:'drive:'+id,id,parentId:null,kind:'file',name,mime:'text/plain',size:4,status:'ready',version:1,...patch});
const T=window.T={ownerCurrent:true,ac,folder,doc,reads:[],browse:[],saved:[],result:null,rows:[item(folder,'Trips',{kind:'folder',size:0}),item(doc,'Notes.txt'),item(other,'Photo.png',{mime:'image/png',size:8})]};
const F=T.F={ui,signal:ac.signal,session:{view:{user:{id:'ann'}}}};F.sheet=createSheets(F);
const service={subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},async browse(loc,options){T.browse.push({loc,query:options.query,cursor:options.cursor,foldersOnly:options.foldersOnly});if(T.failBrowse)throw new Error('Folder unavailable');let rows=T.rows.filter(r=>(r.parentId===loc.folderId)&&(!options.foldersOnly||r.kind==='folder')&&(!options.query||r.name.toLowerCase().includes(options.query.toLowerCase())));if(T.delayBrowse)await new Promise(r=>T.finishBrowse=r);const offset=options.cursor?Number(options.cursor.split(':')[1]):0;return{items:rows.slice(offset,offset+100),cursor:rows.length>offset+100?'1:'+(offset+100):null,folder:loc.folderId?{id:loc.folderId,name:'Trips'}:null,ancestors:[]};},async read(key,options){T.reads.push({key,version:options.version});if(T.delayRead)await new Promise(r=>T.finishRead=r);const row=T.rows.find(r=>r.key===key);return{file:new File(['data'],row.name,{type:row.mime}),item:row};},async save(file,options){T.saved.push({name:options.name,folderId:options.folderId,content:await file.text(),current:options.current()});if(T.delaySave)await new Promise(r=>T.finishSave=r);return{item:{id:'d'.repeat(32),name:options.name}};},async run(_,action,opts){if(action==='create-folder')T.rows.push(item('n'.repeat(32),opts.input.name,{kind:'folder',size:0,parentId:opts.input.parentId}));return{ok:true};}};
T.uploads=[];service.transfers=()=>[];service.upload=async(files,{folderId})=>T.uploads.push(folderId);
T.emit=event=>{for(const listener of listeners)listener(event)};T.dialogs=createFilesDialogs(F,{service});T.sdk=T.dialogs.forApp('mail',{current:()=>T.ownerCurrent});
T.open=options=>{T.result=null;T.promise=T.sdk.open(options||{multiple:true}).then(files=>T.result=files?.map(file=>({name:file.name,size:file.size}))||null);};
document.getElementById('open').onclick=()=>T.open();document.getElementById('save').onclick=()=>{T.result=null;T.promise=T.sdk.save(new File(['actual export'],'Export.csv',{type:'text/csv'})).then(result=>T.result=result);};
`;
async function open(width=1280){
 const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce',serviceWorkers:'block'}),page=await ctx.newPage(),errors=[],unknown=[];page.setDefaultTimeout(9000);page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{window.violations=[];window.rejections=[];document.addEventListener('securitypolicyviolation',event=>violations.push(event.violatedDirective+' '+event.blockedURI));addEventListener('unhandledrejection',event=>rejections.push(String(event.reason)));});
 await ctx.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==ORIGIN){unknown.push(url.href);return route.abort();}if(url.pathname==='/')return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':CSP},body:'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/roof/roof.css"><link rel="stylesheet" href="/roof/controls.css"><link rel="stylesheet" href="/roof/files-dialogs.css"><script type="module" src="/fixture.js"></script></head><body><button id="open">Attach from Files</button><button id="save">Save export</button></body></html>'});if(url.pathname==='/fixture.js')return route.fulfill({contentType:'text/javascript',body:fixture});if(url.pathname==='/favicon.ico')return route.fulfill({status:204,body:''});const file=resolve(PUBLIC,'.'+url.pathname);if(!file.startsWith(PUBLIC+'/')||!existsSync(file)){unknown.push(url.pathname);return route.fulfill({status:404,body:'Unknown fixture resource'});}return route.fulfill({contentType:{'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[extname(file)]||'application/octet-stream',body:readFileSync(file)});});
 await page.goto(ORIGIN);await page.waitForFunction(()=>!!window.T?.sdk);return{page,ctx,async clean(){assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.deepEqual(await page.evaluate(()=>[violations,rejections]),[[],[]]);}};
}
test('Open waits for explicit selection, reads the observed version and restores the invoker',async()=>{
 const t=await open();try{const{page}=t;await page.getByRole('button',{name:'Attach from Files',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Open from InFlite Files',exact:true});await dialog.getByRole('button',{name:'Select Notes.txt',exact:true}).waitFor();assert.equal(await page.evaluate(()=>T.reads.length),0);await dialog.getByRole('button',{name:'Select Notes.txt',exact:true}).click();assert.equal(await page.evaluate(()=>T.reads.length),0);await dialog.getByRole('button',{name:'Open',exact:true}).click();await dialog.waitFor({state:'detached'});await page.waitForFunction(()=>T.result?.[0]?.name==='Notes.txt');assert.deepEqual(await page.evaluate(()=>T.reads),[{key:'drive:'+'b'.repeat(32),version:1}]);assert.equal(await page.getByRole('button',{name:'Attach from Files',exact:true}).evaluate(n=>n===document.activeElement),true);await t.clean();}finally{await t.ctx.close();}
});
test('Save uses a separate folder/name choice and reports success only after the service commits',async()=>{
 const t=await open();try{const{page}=t;await page.evaluate(()=>T.delaySave=true);await page.getByRole('button',{name:'Save export',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Save to InFlite Files',exact:true});await dialog.getByRole('button',{name:'Open folder Trips',exact:true}).click();await page.waitForFunction(()=>T.browse.at(-1)?.loc.folderId===T.folder);await dialog.getByRole('textbox',{name:'File name',exact:true}).fill('My export.csv');await dialog.getByRole('button',{name:'Save here',exact:true}).click();await page.waitForFunction(()=>T.saved.length===1);assert.equal(await dialog.isVisible(),true);assert.equal(await page.evaluate(()=>T.result),null);assert.deepEqual(await page.evaluate(()=>T.saved[0]),{name:'My export.csv',folderId:'a'.repeat(32),content:'actual export',current:true});await page.evaluate(()=>T.finishSave());await dialog.waitFor({state:'detached'});assert.deepEqual(await page.evaluate(()=>T.result),{id:'d'.repeat(32),name:'My export.csv'});await t.clean();}finally{await t.ctx.close();}
});
test('formats and real page cursors keep every file reachable without losing the search caret',async()=>{
 const t=await open();try{const{page}=t;await page.evaluate(()=>{T.rows=Array.from({length:105},(_,i)=>({key:'drive:'+String(i).padStart(32,'0'),id:String(i).padStart(32,'0'),parentId:null,kind:'file',name:'Route '+String(i).padStart(3,'0')+'.gpx',mime:'application/gpx+xml',status:'ready',size:4,version:1}));T.open({accept:'.gpx'});});const dialog=page.getByRole('dialog',{name:'Open from InFlite Files',exact:true});await dialog.getByRole('button',{name:'Select Route 099.gpx',exact:true}).waitFor();await dialog.getByRole('button',{name:'Next page',exact:true}).click();await dialog.getByRole('button',{name:'Select Route 104.gpx',exact:true}).waitFor();const search=dialog.getByRole('searchbox',{name:'Find files',exact:true});await search.fill('Route 103');await dialog.getByRole('button',{name:'Select Route 103.gpx',exact:true}).waitFor();assert.equal(await search.evaluate(n=>n===document.activeElement),true);assert.equal(await dialog.getByRole('button',{name:'Next page',exact:true}).isEnabled(),false);assert.equal((await page.evaluate(()=>T.browse.at(-1))).cursor,null);await t.clean();}finally{await t.ctx.close();}
});
test('cancel and account replacement cannot deliver a late file or leave a dialog open',async()=>{
 for(const mode of ['cancel','account']){const t=await open();try{const{page}=t;await page.evaluate(()=>T.delayRead=true);await page.getByRole('button',{name:'Attach from Files',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Open from InFlite Files',exact:true});await dialog.getByRole('button',{name:'Select Notes.txt',exact:true}).click();await dialog.getByRole('button',{name:'Open',exact:true}).click();await page.waitForFunction(()=>typeof T.finishRead==='function');if(mode==='cancel')await dialog.getByRole('button',{name:'Cancel',exact:true}).click();else await page.evaluate(()=>{T.F.session.view.user.id='bea';T.ac.abort();});await dialog.waitFor({state:'detached'});await page.evaluate(()=>T.finishRead());await page.evaluate(()=>T.promise);assert.equal(await page.evaluate(()=>T.result),null);await t.clean();}finally{await t.ctx.close();}}
});
test('320px keyboard-sized Save keeps safe name entry, padded targets and no horizontal overflow',async()=>{
 const t=await open(320);try{const{page}=t;await page.getByRole('button',{name:'Save export',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Save to InFlite Files',exact:true}),name=dialog.getByRole('textbox',{name:'File name',exact:true});await name.fill('../private.csv');assert.equal(await dialog.getByRole('button',{name:'Save here',exact:true}).isEnabled(),false);await name.fill('My file.csv');await page.setViewportSize({width:320,height:540});assert.equal(await name.evaluate(n=>n===document.activeElement),true);const box=await name.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=321);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.doesNotMatch(await dialog.locator('.ifd-path').textContent(),/null/);const saveBox=await dialog.getByRole('button',{name:'Save here',exact:true}).boundingBox();assert.ok(saveBox.y>=0&&saveBox.y+saveBox.height<=541,'Save remains visible above the keyboard viewport');if(process.env.WEB_UI_BROWSER!=='webkit'&&process.env.FILES_DIALOG_SCREENSHOTS){mkdirSync(process.env.FILES_DIALOG_SCREENSHOTS,{recursive:true});await page.screenshot({path:resolve(process.env.FILES_DIALOG_SCREENSHOTS,'phone-save.png'),caret:'initial'});}await t.clean();}finally{await t.ctx.close();}
});

test('a held folder refresh preserves row focus, exposes unavailable actions and blocks stale reads',async()=>{
 const t=await open();try{const{page}=t;await page.getByRole('button',{name:'Attach from Files',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Open from InFlite Files',exact:true}),row=dialog.getByRole('button',{name:'Select Notes.txt',exact:true});await row.focus();await page.evaluate(()=>{T.focused=document.activeElement;T.delayBrowse=true;T.emit({kind:'resources',source:{kind:'drive'}})});await dialog.locator('[role=list][aria-busy=true]').waitFor();assert.equal(await row.isEnabled(),false);assert.equal(await page.evaluate(()=>document.activeElement===T.focused),true);await row.evaluate(n=>n.click());assert.equal(await page.evaluate(()=>T.reads.length),0);await page.waitForFunction(()=>!!T.finishBrowse);await page.evaluate(()=>{T.delayBrowse=false;T.finishBrowse()});await dialog.locator('[role=list][aria-busy=false]').waitFor();assert.equal(await page.getByRole('button',{name:'Select Notes.txt',exact:true}).evaluate(n=>n===document.activeElement),true);await t.clean();}finally{await t.ctx.close();}
});

test('Files waits for composition to finish before searching, creating folders or saving names', async () => {
 const t=await open();
 try {
  const {page}=t;
  await page.getByRole('button',{name:'Save export',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Save to InFlite Files',exact:true});
  const search=dialog.getByRole('searchbox');
  await dialog.getByRole('button',{name:'Open folder Trips'}).waitFor();
  const initialReads=await page.evaluate(()=>T.browse.length);
  await search.evaluate(input=>{
   input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
   input.value='旅';
   input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
  });
  await dialog.locator('[role=list][aria-busy=true]').waitFor();
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>T.browse.length),initialReads);
  await search.evaluate(input=>{
   input.value='旅行';
   input.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
   input.dispatchEvent(new InputEvent('input',{bubbles:true}));
  });
  await dialog.getByText('No matching files.',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(count=>T.browse.slice(count).map(r=>r.query),initialReads),['旅行']);
  await search.fill('');
  await dialog.getByRole('button',{name:'New folder',exact:true}).click();
  const folder=page.getByRole('dialog',{name:'New folder',exact:true}), field=folder.getByRole('textbox',{name:'Folder name'});
  await field.fill('旅行');
  await field.dispatchEvent('keydown',{key:'Enter',isComposing:true});
  assert.equal(await folder.isVisible(),true);
  assert.equal(await page.evaluate(()=>T.rows.some(row=>row.name==='旅行')),false);
  await field.press('Enter');
  await folder.waitFor({state:'detached'});
  const name=dialog.getByRole('textbox',{name:'File name'});
  await name.fill('旅行.csv');
  await name.dispatchEvent('keydown',{key:'Enter',isComposing:true});
  await name.dispatchEvent('keydown',{key:'Enter',keyCode:229});
  assert.equal(await dialog.isVisible(),true);
  assert.equal(await page.evaluate(()=>T.saved.length),0);
  await name.press('Enter');
  await dialog.waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>T.saved.map(r=>r.name)),['旅行.csv']);
  await t.clean();
 } finally { await t.ctx.close(); }
});

test('sheet keyboard navigation respects text composition, rich text and excluded tab stops',async()=>{
 const t=await open();
 try{
  await t.page.evaluate(()=>{
   const body=document.createElement('div');
   function append(tag,attributes){const node=document.createElement(tag);for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);body.append(node);return node}
   const input=append('input',{'aria-label':'Title'});
   append('div',{contenteditable:'true',role:'textbox','aria-label':'Body'});
   append('button',{tabindex:'-1','aria-label':'Pointer action'});
   append('button',{inert:'','aria-label':'Inactive action'});
   T.F.sheet.open({title:'Compose',body,focus:input});
  });
  const dialog=t.page.getByRole('dialog',{name:'Compose'}),input=dialog.getByRole('textbox',{name:'Title'});
  await input.dispatchEvent('keydown',{key:'Escape',isComposing:true});
  assert.equal(await dialog.isVisible(),true);
  const editor=dialog.getByRole('textbox',{name:'Body'}),close=dialog.getByRole('button',{name:'Close'});
  await editor.focus();await editor.press('Tab');
  assert.equal(await close.evaluate(node=>node===document.activeElement),true);
  await close.press('Shift+Tab');
  assert.equal(await editor.evaluate(node=>node===document.activeElement),true);
  await editor.evaluate(field=>{
   const details=document.createElement('details'),summary=document.createElement('summary');
   summary.textContent='Details';details.append(summary);field.after(details);
  });
  await close.focus();await close.press('Shift+Tab');
  assert.equal(await dialog.locator('summary').evaluate(node=>node===document.activeElement),true);
  await dialog.locator('summary').press('Escape');
  await dialog.waitFor({state:'detached'});
  await t.clean();
 }finally{await t.ctx.close()}
});

test('a failed folder change blocks Save by click and Enter until the destination loads', async () => {
 const t=await open(375);
 try {
  const {page}=t;
  await page.locator('#save').click();
  const button=name=>page.getByRole('button',{name,exact:true});
  const folder=button('Open folder Trips');
  await folder.waitFor();
  await page.evaluate(()=>{T.failBrowse=true});
  await folder.click();
  await button('Try again').waitFor();
  assert.equal(await button('Save here').isDisabled(),true);
  assert.equal(await button('New folder').isDisabled(),true);
  const name=page.getByRole('textbox',{name:'File name'});
  await name.fill('Route.csv');
  await name.press('Enter');
  assert.equal(await page.evaluate(()=>T.saved.length),0);
  await page.evaluate(()=>{T.failBrowse=false});
  await button('Try again').press('Enter');
  await page.getByText('Trips',{exact:true}).waitFor();
  assert.equal(await name.evaluate(node=>node===document.activeElement),true);
  await name.press('Enter');
  await page.evaluate(()=>T.promise);
  assert.deepEqual(await page.evaluate(()=>T.saved.map(s=>[s.name,s.folderId])),[['Route.csv','a'.repeat(32)]]);
  await t.clean();
 } finally {await t.ctx.close()}
});

test('a failed refresh clears unseen file selections even after retry', async () => {
 const t=await open();
 try {
  const {page}=t;
  await page.locator('#open').click();
  const button=name=>page.getByRole('button',{name,exact:true});
  const notes=button('Select Notes.txt');
  await notes.click();
  assert.equal(await button('Open').isEnabled(),true);
  await page.evaluate(()=>{T.failBrowse=true; T.emit({kind:'resources',source:{kind:'drive'}})});
  await button('Try again').waitFor();
  assert.equal(await button('Open').isDisabled(),true);
  const upload=button('Upload to Drive');
  await upload.waitFor();
  assert.equal(await upload.isDisabled(),true);
  await page.locator('.ifd-tools input[type=file]').setInputFiles({name:'Test.txt',mimeType:'text/plain',buffer:Buffer.from('test')});
  assert.deepEqual(await page.evaluate(()=>T.uploads),[]);
  await page.evaluate(()=>{T.failBrowse=false});
  await button('Try again').click();
  await notes.waitFor();
  assert.equal(await upload.isEnabled(),true);
  assert.equal(await notes.getAttribute('aria-pressed'),'false');
  assert.equal(await button('Open').isDisabled(),true);
  assert.equal(await page.evaluate(()=>T.reads.length),0);
  await t.clean();
 } finally {await t.ctx.close()}
});
