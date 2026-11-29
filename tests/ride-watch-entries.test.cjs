const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync,existsSync} = require('node:fs');
const {resolve} = require('node:path');
const {chromium} = require('playwright');
let browser;
before(async () => { browser = await chromium.launch({executablePath:process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),args:['--no-sandbox']}); });
after(async () => { await browser?.close(); });

async function open(options={}) {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route('**/*',r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/' )return r.fulfill({contentType:'text/html',body:'<!doctype html><main></main>'});
  if(['/atlas/roof/ride-watch-entries.js','/roof/ui.js','/atlas/roof/activity.js','/roof/router.js'].includes(path))return r.fulfill({contentType:'text/javascript',body:readFileSync(resolve(__dirname,'../today/public'+path))});
  return r.fulfill({status:404,body:''});
 });
 await page.goto('https://in.test/');
 await page.evaluate(async options=>{
  const {connectRideWatch}=await import('/atlas/roof/ride-watch-entries.js'),ui=await import('/roof/ui.js');
  const now=Date.now(),events=new Map,gate=new Promise(resolve=>window.release=resolve),life=new AbortController();
  window.logs=[];window.nav=[];
  const F=window.F={signal:life.signal,session:{apps:{atlas:true},view:{user:{id:'rider'},apps:{mail:!options.standard}}},
   route:{kind:'tab',tab:'workspace'},ui,toast:()=>{},nav:{go:path=>nav.push(path)},on:(event,fn)=>{events.set(event,fn);return()=>events.delete(event)}};
  const watch=window.watch={routeName:'Richmond loop',revision:5,status:options.status||'watching',timezone:'Europe/London',mode:'suggest',calendarId:'1'.repeat(32),
    start:now+3600000,end:options.past?now-5000:now+7200000,expiresAt:options.past?now-3600000:now+3600000};
  window.emit=e=>events.get(e)?.();
  window.entries=connectRideWatch(F,document.querySelector('main'),{now:()=>now,send:async(path,req)=>{
   logs.push([path,req.method,req.body,req.headers['X-Atlas-Owner']]);
   if(options.pending)await gate;
   if(req.method==='POST')watch.status='stopped';
   return Response.json({watch},{headers:{'X-Atlas-Owner':options.mismatch?'wrong':req.headers['X-Atlas-Owner']}});
  }});
 },options);
 return page;
}
test('Today follows the same ride in Atlas, Fitness and Calendar and stops the captured revision',async()=>{
 const page=await open();try{
  await page.getByRole('heading',{name:'Watched ride'}).waitFor();
  await page.getByRole('button',{name:/Richmond loop/}).click();
  await page.getByRole('button',{name:'Route in Fitness'}).click();
  await page.getByRole('button',{name:'Event in Calendar'}).click();
  assert.deepEqual(await page.evaluate(()=>nav),['/atlas/#ride-watch','/fitness/#routes','/calendar/#item='+'1'.repeat(32)]);
  await page.getByRole('button',{name:'Stop watching'}).click();
  await page.getByRole('heading',{name:'Watched ride'}).waitFor({state:'detached'});
  const logs=await page.evaluate(()=>logs);const writes=logs.filter(a=>a[1]==='POST');
  assert.equal(writes.length,1);assert.equal(writes[0][0],'/atlas/api/ride-watch/stop');
  assert.deepEqual(JSON.parse(writes[0][2]),{expectedRevision:5});assert.match(writes[0][3],/^[a-f0-9]{32}$/);
 } finally {await page.close()}
});
test('standard accounts, account switches and mismatched markers cannot display a private ride',async()=>{
 for(const options of [{standard:true},{pending:true},{mismatch:true}]){
  const page=await open(options);try{
   if(!options.standard)await page.waitForFunction(()=>logs.length===1);
   if(options.pending)await page.evaluate(()=>{F.session.view.user.id='new-owner';release()});
   await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,30)));
   assert.equal(await page.getByRole('heading',{name:'Watched ride'}).count(),0);
   if(options.standard)assert.equal(await page.evaluate(()=>logs.length),0);
  }finally{await page.close()}
 }
});
test('finished ride receipt opens review, and a Calendar entry matches only its actual event',async()=>{
 const page=await open({past:true,status:'expired'});try{
  await page.getByRole('button',{name:/Review your ride/}).click();
  const result=await page.evaluate(async()=>{
   const id=watch.calendarId;F.route={kind:'app',app:'calendar',key:'item',arg:id};emit('route');
   return [await entries.matchesCalendarEvent(id),await entries.matchesCalendarEvent('2'.repeat(32)),nav[0]];
  });assert.deepEqual(result,[true,false,'/atlas/#ride-watch']);
 }finally{await page.close()}
});
