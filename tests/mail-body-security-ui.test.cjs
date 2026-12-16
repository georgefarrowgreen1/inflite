// The production body shell, headers and source against separate HTTP origins.
// Hostile HTML must remain inert and remote content requires an explicit load.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {chromium}=require('playwright');
const PUBLIC=resolve(__dirname,'../email/public');
const listen=async handler=>{const server=createServer(handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));return {server,origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(r=>server.close(r))};};
test('hostile Mail HTML cannot execute, navigate, submit or fetch remote resources before explicit image loading',async()=>{
 const hits=[],messages=[];let mail,hub,browser;
 const evil=await listen((req,res)=>{hits.push(req.url);res.writeHead(200,{'Content-Type':'image/png'});res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64'));});
 try{
  const hostile=`<p id="safe">PRIVATE-MESSAGE</p><script>parent.parent.__pwned=1;fetch('${evil.origin}/script')</script>
   <img src="x" onerror="parent.parent.__pwned=2"><a id="js" href="javascript:parent.parent.__pwned=3">Script</a>
   <svg onload="parent.parent.__pwned=4"><a href="javascript:parent.parent.__pwned=5">SVG</a></svg>
   <meta http-equiv="refresh" content="0;url=${evil.origin}/refresh"><base href="${evil.origin}/base/">
   <link rel="stylesheet" href="${evil.origin}/sheet.css"><link rel="preconnect" href="${evil.origin}">
   <iframe src="${evil.origin}/frame"></iframe><object data="${evil.origin}/object"></object>
   <form action="${evil.origin}/form"><input name="private" value="PRIVATE-MESSAGE"><button id="submit">Submit</button></form>
   <div style="background:url(${evil.origin}/css.png)">Background</div><img src="${evil.origin}/pic.png">
   <a id="mailto" href="mailto:friend@example.com?subject=Hello">Write</a>`;
  const {serveBody}=await import('../email/src/body.js');
  const {personalMessage}=await import('../email/src/quote.js');
  const personal=personalMessage('A quick reply.\n\nSent from iPhone',
   {name:'Fixture Sender',from:'sender@example.com',signature:'Sent from iPhone'},
   {quote:{header:'Alex wrote:',text:'See you soon.'}});
  const env={ASSETS:{fetch:async req=>{const p=new URL(req.url).pathname,file=p==='/body/'?'body/index.html':p.slice(1);return new Response(readFileSync(resolve(PUBLIC,file)),{headers:{'Content-Type':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html'}});}}};
  mail=await listen(async(req,res)=>{
   if(req.url.startsWith('/api/messages/')){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(req.url.endsWith('/personal')?personal:{html:hostile,text:''}));return;}
   const out=await serveBody(new Request(mail.origin+req.url),env,[hub.origin]);res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));
  });
  hub=await listen((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Private hub</title><iframe id="mail" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe>');});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
  const page=await browser.newPage();await page.exposeFunction('heard',d=>messages.push(d));await page.goto(hub.origin);
  await page.evaluate(({mail,hub})=>{window.__pwned=0;addEventListener('message',e=>{if(e.origin===mail&&e.source===document.getElementById('mail').contentWindow)window.heard(e.data);});document.getElementById('mail').src=mail+'/body/#'+new URLSearchParams({m:'message1',t:'light',img:'0',p:hub});},{mail:mail.origin,hub:hub.origin});
  const shell=page.frameLocator('#mail'),inner=shell.frameLocator('#b iframe');await inner.locator('#safe').waitFor();
  await page.waitForTimeout(250);
  assert.deepEqual(hits,[],'remote images, CSS, scripts, frame, object and metadata must remain blocked');
  assert.equal(await page.evaluate(()=>window.__pwned),0);assert.equal(page.url(),hub.origin+'/');
  assert.equal(await page.locator('#mail').evaluate(el=>el.contentDocument),null,'hub cannot read Mail DOM');
  const frame=await shell.locator('#b iframe').getAttribute('sandbox');assert.doesNotMatch(frame,/allow-scripts/);
  await inner.locator('#submit').click();await inner.locator('#js').click();await page.waitForTimeout(100);
  assert.deepEqual(hits,[]);assert.equal(await page.evaluate(()=>window.__pwned),0);
  assert.ok(messages.some(d=>d.ifl==='mailbody'&&d.id==='message1'&&typeof d.h==='number'));
  assert.ok(messages.every(d=>!JSON.stringify(d).includes('PRIVATE-MESSAGE')),'only metadata crosses the Mail boundary');
  const shellFrame=page.frames().find(f=>f.url().startsWith(mail.origin+'/body/'));
  await shellFrame.evaluate(mail=>window.postMessage({ifl:'mailbody',v:1,t:'dark'},mail),mail.origin);
  await page.evaluate(()=>{const rogue=document.createElement('iframe');rogue.name='rogue';document.body.append(rogue);});
  const rogue=page.frame({name:'rogue'});assert.ok(rogue);
  await rogue.evaluate(mail=>parent.document.getElementById('mail').contentWindow.postMessage({ifl:'mailbody',v:1,t:'dark'},mail),mail.origin);
  await page.waitForTimeout(100);assert.equal(await shell.locator('html').getAttribute('data-t'),'light','forged window/sibling messages cannot change the shell');
  await page.evaluate(({mail})=>document.getElementById('mail').contentWindow.postMessage({ifl:'mailbody',v:1,t:'dark'},mail),{mail:mail.origin});
  await shell.locator('html[data-t="dark"]').waitFor();
  await page.evaluate(()=>{const el=document.getElementById('mail'),u=new URL(el.src),q=new URLSearchParams(u.hash.slice(1));q.set('img','1');u.hash=q;el.src=u.href;});
  await inner.locator('#safe').waitFor();await page.waitForFunction(()=>document.getElementById('mail').src.includes('img=1'));
  await page.waitForTimeout(300);
  assert.ok(hits.includes('/pic.png'));assert.ok(hits.includes('/css.png'));assert.ok(hits.every(p=>p==='/pic.png'||p==='/css.png'),JSON.stringify(hits));
  assert.equal(await page.evaluate(()=>window.__pwned),0);

  // A personal message uses Mail's selected appearance, even when the system differs.
  await page.emulateMedia({colorScheme:'dark'});
  await page.locator('#mail').evaluate(el=>{
   const url=new URL(el.src);
   const params=new URLSearchParams(url.hash.slice(1));
   params.set('m','personal');params.set('t','light');params.set('img','0');
   url.hash=params;el.src=url.href;
  });
  const surface=inner.locator('.ifl-personal-column');
  await surface.waitFor();
  assert.equal(await surface.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
  await page.emulateMedia({colorScheme:'light'});
  await page.locator('#mail').evaluate((el,origin)=>el.contentWindow.postMessage({ifl:'mailbody',v:1,t:'dark'},origin),mail.origin);
  await inner.locator('html[data-ifl-mail-theme="dark"] .ifl-personal-column').waitFor();
  assert.equal(await surface.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(23, 27, 36)');
  assert.equal(await surface.locator('img').evaluate(img=>img.naturalWidth),0);
  await surface.getByText('Fixture Sender',{exact:true}).waitFor();
  await surface.getByText('Sent with InFlite',{exact:true}).waitFor();
  await surface.getByText('Sent from iPhone',{exact:true}).waitFor();
  await inner.locator('blockquote').waitFor({state:'hidden'});
  await shell.getByRole('button',{name:'Show Quoted Text'}).click();
  await inner.locator('blockquote').getByText('Alex wrote:',{exact:true}).waitFor();
 }finally{await browser?.close();await hub?.close();await mail?.close();await evil.close();}
});

test('Mail in Trash confirms permanent deletion and keeps the conversation on dismissal',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='https://mail.test')return route.abort();
   const path=resolve(PUBLIC,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!path.startsWith(PUBLIC+'/')||!require('node:fs').existsSync(path))return route.fulfill({status:404,body:''});
   return route.fulfill({path});
  });
  await page.goto('https://mail.test/?demo');
  const item=name=>page.locator('.menu:not(.closing)').getByRole('menuitem',{name});
  await page.getByRole('button',{name:/filters and more/}).click();
  await item(/^Trash/).click();
  const row=page.locator('.row').filter({hasText:'Rate your delivery'});
  await row.click();
  for(const action of ['Escape','Cancel','Delete Forever']){
   await page.getByRole('button',{name:'Conversation actions',exact:true}).click();
   await item('Delete Forever').click();
   await page.getByText(/This conversation will be deleted/).waitFor();
   assert.ok(await item('Cancel').evaluate(el=>el===document.activeElement));
   if(action==='Escape')await page.keyboard.press('Escape');
   else await item(action).click();
   await page.waitForFunction(()=>!document.querySelector('.menu-layer'));
   await row.waitFor({state:action==='Delete Forever'?'detached':'visible'});
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
