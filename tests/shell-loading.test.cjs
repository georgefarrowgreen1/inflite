const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{resolve}=require('node:path'),vm=require('node:vm');
const {pathToFileURL}=require('node:url');
const moduleURL=pathToFileURL(resolve(__dirname,'../today/public/roof/preload.js'));
const tick=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
async function scheduler(connection={effectiveType:'4g'}){
 const {createPreloader}=await import(moduleURL),controller=new AbortController(),scheduled=[],loaded=[],pending=[];
 let shown=true,connected=true;
 const value=createPreloader({signal:controller.signal,network:()=>connection,visible:()=>shown,online:()=>connected,eligible:()=>true,
 idle:fn=>{const task={fn};scheduled.push(task);return()=>task.cancelled=true},load:(app,options)=>{loaded.push(app);return new Promise(resolve=>pending.push({resolve,options}))}});
 return{...value,controller,connection,scheduled,loaded,pending,setShown:v=>shown=v,setOnline:v=>connected=v,async run(){const task=scheduled.shift();if(task&&!task.cancelled)task.fn();await tick()},async finish(v=true){pending.shift().resolve(v);await tick()}};
}
test('idle preloading is serial, bounded to two apps, deduplicated and prioritises intent',async()=>{
 const s=await scheduler();for(const app of ['weather','fitness','markets','chats'])s.request(app);await s.run();assert.deepEqual(s.loaded,['weather']);s.request('weather',{intent:true});assert.equal(s.scheduled.length,0);await s.finish();await s.run();assert.deepEqual(s.loaded,['weather','fitness']);await s.finish();await s.run();assert.equal(s.loaded.length,2);s.request('chats',{intent:true});await s.run();assert.deepEqual(s.loaded,['weather','fitness','chats']);await s.finish();s.dispose();
});
test('Save Data, slow networks, offline and hidden pages defer speculation, then recover',async()=>{
 for(const mode of ['saveData','slow-2g','2g','3g','downlink','offline','hidden']){
 const n={effectiveType:'4g'};if(mode==='saveData')n.saveData=true;else if(mode==='downlink')n.downlink=.7;else if(!['hidden','offline'].includes(mode))n.effectiveType=mode;
 const s=await scheduler(n);if(mode==='offline')s.setOnline(false);if(mode==='hidden')s.setShown(false);s.request('weather',{intent:true});assert.equal(s.scheduled.length,0,mode);Object.assign(n,{saveData:false,effectiveType:'4g',downlink:10});s.setOnline(true);s.setShown(true);s.wake();await s.run();assert.deepEqual(s.loaded,['weather']);await s.finish();s.dispose();
 }});
test('account teardown cancels deferred preloading and invalidates an in-flight import',async()=>{
 const s=await scheduler();s.request('weather');await s.run();assert.equal(s.pending[0].options.current(),true);s.controller.abort();assert.equal(s.pending[0].options.current(),false);await s.finish();s.request('fitness',{intent:true});assert.equal(s.loaded.length,1);assert.equal(s.scheduled.length,0);
});
function metrics(){
 let at=0;const doc=new EventTarget(),win=new EventTarget(),sent=[],frames=[];doc.visibilityState='visible';
 const ctx=vm.createContext({document:doc,navigator:{sendBeacon:(url,body)=>{sent.push({url,body});return true}},performance:{now:()=>at},Blob,matchMedia:()=>({matches:true}),requestAnimationFrame:fn=>frames.push(fn),addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win)});
 const source=readFileSync(resolve(__dirname,'../today/public/roof/performance.js'),'utf8').replace('export function','function');vm.runInContext(source+';globalThis.make=createShellPerformance',ctx);
 return{m:ctx.make(),sent,frames,at:v=>at=v,hide(){doc.visibilityState='hidden';doc.dispatchEvent(new Event('visibilitychange'))},show(){doc.visibilityState='visible';doc.dispatchEvent(new Event('visibilitychange'))},pagehide(){win.dispatchEvent(new Event('pagehide'))},async payloads(){return Promise.all(sent.map(async s=>JSON.parse(await s.body.text())))}};
}
test('shell telemetry batches only coarse app timing maxima and bounded failure flags',async()=>{
 const h=metrics();let done=h.m.begin('weather',{cold:true});h.at(240);done();done('failure');h.at(400);done=h.m.begin('weather');h.at(450);done();h.at(500);done=h.m.begin('weather');h.at(590);done();h.m.begin('weather')('failure');h.m.begin('private-message-id')();h.hide();h.pagehide();const payloads=await h.payloads();assert.deepEqual(payloads,[{app:'weather',dev:'phone',m:{open_fail:1,cold:240,warm:90}}]);assert.equal(h.sent[0].url,'/api/vitals');h.m.dispose();
});
test('cancelled, background and retired-account switches do not become failed loads',async()=>{
 const h=metrics(),a=new AbortController();const old=h.m.begin('mail',{signal:a.signal});a.abort();old('failure');h.m.begin('weather')('cancelled');const background=h.m.begin('fitness');h.hide();h.at(5000);h.show();background();h.hide();assert.equal(h.sent.length,0);h.m.dispose();h.m.begin('weather')('failure');h.pagehide();assert.equal(h.sent.length,0);
});
test('telemetry is bounded per app, and startup finishes after paint exactly once',async()=>{
 const h=metrics();h.m.startup();h.at(900);h.frames.shift()();h.frames.shift()();h.m.startup();assert.equal(h.frames.length,0);h.hide();h.show();h.m.begin('today')();h.hide();h.show();h.m.begin('today')();h.hide();assert.equal(h.sent.length,2);assert.equal((await h.payloads())[0].m.startup,900);h.m.dispose();
});

test('the Fitness shell never pins a stale copy of the shared Astra rider schedules', () => {
  const src = readFileSync(require.resolve('../today/public/sw.js'), 'utf8');
  const keep = vm.runInNewContext(src + '\n;keepList', {
    self: { location: new URL('https://inflite.ai/'), addEventListener() {} }, URL
  });
  const fitness = { app: 'fitness', build: '8.2.0', files: ['/fitness/roof/fitness.js'] };
  assert.deepEqual(Array.from(keep(fitness)), fitness.files);
  for (const file of ['astra-expeditions.js', 'astra-peloton.js', 'astra-regulars.js', 'astra-planner.js', 'astra-return.js', 'astra-timing.js', 'astra-journeys.js', 'astra-continent.js']) {
    assert.equal(keep({ ...fitness, files: [...fitness.files, '/fitness/' + file] }), null);
  }
});

test('the offline worker orders three-part builds numerically after the old series', () => {
  const src = readFileSync(require.resolve('../today/public/sw.js'), 'utf8');
  const { compareBuild, keepList } = vm.runInNewContext(src + '\n;({compareBuild,keepList})', {
    self: { location: new URL('https://inflite.ai/'), addEventListener() {} }, URL
  });
  const ordered = ['3.99', '4.01', '4.55', '4.6.1', '4.6.2', '4.6.10', '4.7.1', '5.0.1'];
  for (const [i, a] of ordered.entries()) for (const [j, b] of ordered.entries())
    assert.equal(Math.sign(compareBuild(a, b)), Math.sign(i - j));
  const files = ['/organise/releases/4.6.1/store.js'];
  assert.deepEqual(Array.from(keepList({ app: 'notes', build: '4.6.1', files })), files);
  assert.equal(keepList({ app: 'notes', build: '4.6.1.beta', files }), null);
});

test('notification reads, system taps, and Undo keep the worker history and unread count in step', async () => {
  const source = readFileSync(require.resolve('../today/public/sw.js'), 'utf8');
  const listeners = new Map();
  const navigations = [];
  const now = Date.now();
  const notifications = ['mail', 'weather', 'fitness'].map((app, index) => ({ id: app, app, title: app, at: now - index, seen: false }));
  const scope = { owner: 'fixture', epoch: 'a'.repeat(64) };
  let state = { ...scope, list: notifications, gone: [] };
  const self = {
    location: new URL('https://inflite.ai/'),
    addEventListener: (event, run) => listeners.set(event, run),
    registration: { getNotifications: async () => [] },
    clients: { matchAll: async () => [] },
  };
  const { notesAsked } = vm.runInNewContext(source + `
    noteTx = async change => transact(change);
    noteSession = async () => scope;
    openIn = async path => navigations.push(path);
    ({ notesAsked });`, { URL, self, scope, navigations, transact: change => state = change(state, now) });
  const send = async (ifl, values) => {
    let reply;
    await notesAsked({ ifl, ...scope, ...values }, { postMessage: data => { reply = structuredClone(data); } }, 'tab');
    return reply;
  };
  const first = await send('notes-seen', { ids: ['mail'] });
  assert.equal(first.unread, 2);
  assert.deepEqual(first.list.map(note => [note.id, note.seen]), [['mail', true], ['weather', false], ['fitness', false]]);

  let opening, closed = false;
  listeners.get('notificationclick')({
    notification: { data: { ...scope, id: 'weather', app: 'weather', url: '/weather/#warnings' }, close: () => { closed = true; } },
    waitUntil: work => { opening = work; },
  });
  await opening;
  assert.equal(closed, true);
  assert.deepEqual(navigations, ['/weather/#warnings']);
  assert.deepEqual((await send('notes')).list.map(note => [note.id, note.seen]), [['mail', true], ['weather', true], ['fitness', false]]);

  assert.equal((await send('notes-clear', { ids: ['fitness'] })).unread, 0);
  assert.equal((await send('notes-back', { list: [notifications[2]] })).unread, 1);
  assert.equal((await send('notes-seen')).unread, 0, 'older pages can still mark every notification read');
});

test('timed-out notification storage can retry and closes a late database connection', async () => {
  const source = readFileSync(require.resolve('../today/public/sw.js'), 'utf8');
  const opens = [];
  let expire, fail = true;
  const { noteDb } = vm.runInNewContext(source + '\n;({ noteDb })', {
    self: { location: new URL('https://inflite.ai/'), addEventListener() {} },
    indexedDB: { open() {
      if (fail) { fail = false; throw Error('storage unavailable'); }
      const request = {}; opens.push(request); return request;
    } },
    setTimeout(run) { expire = run; return 1; }, clearTimeout() {},
  });
  assert.equal(await noteDb(), null);
  const late = noteDb();
  assert.equal(opens.length, 1);
  expire();
  assert.equal(await late, null);
  const retry = noteDb();
  let closes = 0;
  opens[0].result = { close() { closes++; } };
  opens[0].onsuccess();
  assert.equal(closes, 1);
  opens[1].result = { close() {} };
  opens[1].onsuccess();
  assert.equal(await retry, opens[1].result);
  assert.equal(await noteDb(), opens[1].result);
  assert.equal(opens.length, 2);
});

test('a stalled hub response body releases the notification queue on timeout', async () => {
  const source = readFileSync(require.resolve('../today/public/sw.js'), 'utf8');
  const controller = new AbortController();
  let reading = false;
  const { runNotes, hubReady } = vm.runInNewContext(source + '\n;({ runNotes, hubReady })', {
    self: { location: new URL('https://inflite.ai/'), addEventListener() {} },
    AbortSignal: { timeout(ms) { assert.equal(ms, 2000); return controller.signal; } },
    fetch: async (_path, { signal }) => ({
      ok: true, status: 200, json() {
        reading = true;
        return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      },
    }),
  });
  const navigation = runNotes(hubReady), next = runNotes(() => 'inbox');
  await tick();
  assert.equal(reading, true);
  controller.abort();
  assert.equal(await navigation, true);
  assert.equal(await next, 'inbox');
});

test('the staged shell exposes one build to /version and the offline installer', async t => {
  const { mkdtempSync, rmSync } = require('node:fs');
  const { tmpdir } = require('node:os');
  const { createHash } = require('node:crypto');
  const { transformSync } = require('esbuild');
  const { buildShellAssets } = await import('../tools/build-shell-assets.mjs');
  const { default: worker } = await import('../today/src/index.js');
  const temp = mkdtempSync(resolve(tmpdir(), 'shell-delivery-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const destination = resolve(temp, 'assets');
  const { buildLocalRuntime } = await import('../tools/hive-local-assets.mjs');
  buildShellAssets(destination, transformSync, buildLocalRuntime);
  for (const file of ['wllama.wasm', 'compat.wasm', 'english.json', 'tone.json']) {
    assert.ok(readFileSync(resolve(destination, 'assets/hive-local/4.0.0', file)).length > 0, file);
  }
  const asset = path => readFileSync(resolve(destination, path === '/' ? 'index.html' : '.' + path));
  const origin = 'https://inflite.ai';
  const env = { ASSETS: { async fetch(request) {
    const pathname = new URL(request.url).pathname;
    const bytes = asset(pathname);
    if (request.headers.has('Range')) return new Response(bytes.subarray(0, 16384), { status: 206 });
    return new Response(bytes);
  } } };
  const sw = asset('/sw.js').toString();
  const release = /const RELEASE = "([^"]+)";/.exec(sw)[1];
  const version = await worker.fetch(new Request(origin + '/version'), env, {});
  assert.equal((await version.json()).build, release);
  assert.ok(asset('/app.js').includes('const BUILD = "' + release + '";'));
  const html = asset('/index.html').toString();
  const entries = [...html.matchAll(/"([^"]*\/assets\/[a-f0-9]{24}-app\.(?:js|css))"/g)].map(([, path]) => path);
  assert.equal(entries.length, 2);
  const integrity = JSON.parse(/^const INTEGRITY = (.*);$/m.exec(sw)[1]);
  assert.ok(integrity['/'], 'the entry document is verified along with its scripts');
  for (const path of entries) {
    const name = path.split('-').at(-1);
    assert.equal(path, '/assets/' + createHash('sha256').update(asset(path)).digest('hex').slice(0, 24) + '-' + name);
    assert.deepEqual(asset(path), asset('/' + name));
    assert.ok(integrity[path]);
  }
  for (const [path, hash] of Object.entries(integrity)) {
    assert.equal('sha256-' + createHash('sha256').update(asset(path)).digest('base64'), hash, path);
  }
  assert.notDeepEqual(asset('/roof/frame.js'), readFileSync(resolve(__dirname, '../today/public/roof/frame.js')));
});

test('notification delivery sync exchanges no content and reconciles two devices, including Undo and a timed return', async () => {
  const src=readFileSync(require.resolve('../today/public/sw.js'),'utf8');
  const owner='example', key='1'.repeat(32), ledger=new Map(), posted=[];
  let now=Date.parse('2026-10-24T21:45:00Z'), reachable=true;
  function device(letter) {
    const epoch=letter.repeat(64), id=letter+'-local',scope={owner,epoch};
    let state={...scope,list:[{id,app:'mail',title:'Private sender',body:'Private text',url:'/mail/#thread=private',tag:'private',event:key,at:now,seen:false}],gone:[]};
    const self={location:new URL('https://inflite.ai'),addEventListener(){},registration:{getNotifications:async()=>[]},clients:{matchAll:async()=>[]}};
    const fetch=async (path,opts)=>{
      assert.equal(path,'/api/notification-state');
      if (!reachable) throw Error('temporarily unavailable');
      const data=JSON.parse(opts.body);
      posted.push(data);
      for(const change of data.changes) {
        if(change.rev===(ledger.get(change.key)?.rev||0))
          ledger.set(change.key,{...change,rev:change.rev+1,changed:now});
      }
      return Response.json({...scope,states:[...ledger.values()]});
    };
    const {notesAsked}=vm.runInNewContext(src+`
      noteTx=async f=>tx(f);
      noteSession=async()=>scope;
      ({notesAsked});`,{URL,self,scope,fetch,AbortSignal,Date:class extends Date {static now(){return now}},tx:f=>state=f(state,now)});
    return async(ifl='notes',opts={})=>{
      let result;
      await notesAsked({...scope,ifl,ids:[id],...opts},{postMessage:x=>result=structuredClone(x)},'tab');
      return result;
    };
  }
  const a=device('a'),b=device('b');
  const pull=async client=>{await client(); return client();};
  assert.equal((await a('notes-seen')).unread,0);
  assert.equal((await pull(b)).unread,0);
  const until=now+3600000;
  await b('notes-defer',{until});
  assert.equal((await pull(a)).list[0].until,until);
  assert.equal((await a('notes-seen',{ids:undefined})).list[0].seen,false);
  now=until+1;
  const returned=await a();
  assert.equal(returned.unread,1);
  await a('notes-clear');
  assert.deepEqual((await pull(b)).list,[]);
  await a('notes-back',{list:returned.list});
  assert.equal((await pull(b)).unread,1);
  reachable=false;
  await b('notes-seen');
  reachable=true;
  await b();
  assert.equal((await pull(a)).unread,0);
  assert.equal(posted.every(d=>d.keys[0]===key),true);
  assert.doesNotMatch(JSON.stringify(posted),/private|mail|local/i);
  assert.equal((await a('notes-defer',{until:now-60000})).unread,0);
  ledger.set(key,{key,mode:'resolved',rev:10,changed:now});
  assert.deepEqual((await pull(b)).list,[]);
  assert.deepEqual((await pull(a)).list,[]);
});

test('notification expiry and snoozes cannot be revived by stale system banners', () => {
  const src=readFileSync(require.resolve('../today/public/sw.js'),'utf8');
  const self={location:new URL('https://inflite.ai'),addEventListener(){}};
  const {noteMerge,noteUnread}=vm.runInNewContext(src+';({noteMerge,noteUnread})',{self,URL});
  const now=Date.now(),scope={owner:'a',epoch:'e'.repeat(64)},id='weather';
  const log={...scope,list:[{id,at:now-3600000,expires:now-1},{id:'later',at:now,until:now+60000}],gone:[]};
  const pruned=noteMerge(log,[{data:{...scope,id,expires:now-1}}],now);
  assert.equal(pruned.list.length,1);
  assert.equal(noteUnread(pruned),0);
});

test('supported notification buttons mark read or snooze without navigating', async () => {
  const src=readFileSync(require.resolve('../today/public/sw.js'),'utf8');
  const listeners=new Map(), scope={owner:'phone',epoch:'2'.repeat(64)}, now=Date.now();
  const id='one', notification={data:{...scope,id,app:'weather',url:'/weather/'},close(){}};
  let state={...scope,list:[{id,at:now,seen:false}],gone:[]}, opened=0, options;
  const self={location:new URL('https://inflite.ai'),Notification:{maxActions:2},
    registration:{showNotification:async(t,opts)=>{options=opts}},clients:{matchAll:async()=>[]},
    addEventListener:(type,fn)=>listeners.set(type,fn)};
  const show=vm.runInNewContext(src+`
    noteTx=async f=>tx(f);
    noteAccess=async()=>scope;
    openIn=()=>open();
    showNote;`,{self,URL,scope,tx:f=>state=f(state,Date.now()),open:()=>opened++});
  await show('Rain','Later',notification);
  assert.deepEqual(Array.from(options.actions,a=>a.action),['later','seen']);
  const press=action=>new Promise(resolve=>listeners.get('notificationclick')({notification,action,waitUntil:resolve}));
  await press('later');
  assert.ok(state.list[0].until>=now+3600000);
  await press('seen');
  assert.ok(state.list[0].seen);
  assert.equal(state.list[0].until,null);
  assert.equal(opened,0);
});
