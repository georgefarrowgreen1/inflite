import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hive } from '../today/src/hive.js';
import { bindHiveDatabase } from '../tools/hive-bind.mjs';

const admin = { signedIn: true, user: { id: 'owner' }, apps: { mail: true } };
const request = (path = '/hive', { method = 'GET', cookie = true, headers = {}, body } = {}) => new Request('https://inflite.ai' + path, { method, headers: { ...(cookie ? { Cookie: 'account=abcdefghijklmnopqrstuvwxyz' } : {}), ...(method === 'GET' ? {} : { Origin: 'https://inflite.ai', 'X-Inflite': '1', 'Content-Type': 'application/json' }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

for (const [name, view] of [['standard', { signedIn: true, user: { id: 'other' }, apps: { mail: false } }], ['signed out', { signedIn: false }], ['missing entitlement', { signedIn: true, user: { id: 'owner' } }]]) {
  test(name + ' cannot access any Hive surface or contact another service', async () => {
    let calls = 0;
    for (const path of ['/hive', '/hive/assets/app.js', '/hive/local/engine.js', '/hive/local/download.js', '/hive/api/health', '/hive/api/conversations', '/hive/api/activity', '/hive/api/briefs', '/hive/api/ride-watch', '/hive/api/project-briefs']) {
      const response = await hive(request(path), {}, { account: async () => Response.json(view), send: async () => { calls++; } });
      assert.equal(response.status, view.signedIn === false ? 401 : 403); assert.equal((await response.json()).code, view.signedIn === false ? 'sign_in_required' : 'access_denied');
      assert.match(response.headers.get('Cache-Control'), /no-store/);
    }
    assert.equal(calls, 0);
  });
}

test('missing cookie and account outage fail closed', async () => {
  assert.equal((await hive(request('/hive', { cookie: false }), {})).status, 401);
  for (const account of [async () => null, async () => { throw Error('private failure'); }, async () => new Response('invalid'), async () => Response.json({}, { status: 503 }), async () => Response.json({})]) {
    const response = await hive(request(), {}, { account });
    assert.equal(response.status, 503); assert.equal((await response.json()).code, 'account_unavailable');
  }
});

test('ride watch proposals and writes cross the authenticated account boundary with the captured owner', async () => {
  const calls = [];
  const account = async (_env, _request, options) => {
    if (options.path === 'today/me') return Response.json(admin);
    calls.push(options);
    return Response.json({watch:{revision:3}});
  };
  const response = await hive(request('/hive/api/ride-watch'), {}, {account});
  const marker = response.headers.get('X-Hive-Owner');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  assert.equal(calls[0].headers['X-Inflite-Ride-Owner'], 'owner');
  for (const options of [{}, {'X-Hive-Owner':'other'}, {'X-Hive-Owner':marker, Origin:'https://unrelated.test'}]) {
    const denied = await hive(request('/hive/api/ride-watch/confirm', {method:'POST', headers:options, body:{}}), {}, {account});
    assert.ok([403,409].includes(denied.status));
  }
  assert.equal(calls.length, 1);
  const stop = await hive(request('/hive/api/ride-watch/stop', {method:'POST', headers:{'X-Hive-Owner':marker}, body:{expectedRevision:2}}), {}, {account});
  assert.deepEqual(await stop.json(), {watch:{revision:3}});
  assert.equal(calls[1].path, 'today/hive-ride/stop');
  assert.deepEqual(JSON.parse(calls[1].body), {expectedRevision:2});
  const standard = await hive(request('/hive/api/ride-watch'), {}, {account:async () => Response.json({...admin, apps:{mail:false}})});
  assert.equal(standard.status,403);
});

test('session and confirmed identity are owner-bound without touching storage or a provider', async () => {
  const env = { HIVE_DB: { prepare() { assert.fail('identity does not depend on storage'); } } };
  const send = async () => assert.fail('identity does not contact providers');
  const account = async (_env, _request, options) => Response.json(options.path === 'hive/fresh' ? { fresh: true, owner: 'owner' } : admin);
  const session = await hive(request('/hive/api/session'), env, { account, send });
  assert.equal(session.status, 200);
  const value = await session.json(); assert.equal(value.signedIn, true); assert.equal(value.available, true); assert.match(value.owner, /^[a-f0-9]{32}$/);
  const identity = await hive(request('/hive/api/identity', { headers: { 'X-Hive-Owner': value.owner } }), env, { account, send });
  assert.equal(identity.status, 200); assert.deepEqual(await identity.json(), { confirmed: true, owner: value.owner });
  const switched = await hive(request('/hive/api/identity', { headers: { 'X-Hive-Owner': '0'.repeat(32) } }), env, { account, send });
  assert.equal(switched.status, 409);
});

test('identity confirmation distinguishes expiry and account-switch from a transient outage', async () => {
  for (const [proof, expected, code] of [
    [() => Response.json({ fresh: false }), 403, 'identity_confirmation_required'],
    [() => new Response('', { status: 403 }), 403, 'identity_confirmation_required'],
    [() => Response.json({ fresh: true, owner: 'another-owner' }), 409, 'session_changed'],
    [() => null, 503, 'account_unavailable'],
    [() => new Response('', { status: 502 }), 503, 'account_unavailable'],
    [() => new Response('bad json'), 503, 'account_unavailable'],
    [() => Response.json({}), 503, 'account_unavailable'],
  ]) {
    const result = await hive(request('/hive/api/identity'), {}, { account: async (_env, _request, options) => options.path === 'hive/fresh' ? proof() : Response.json(admin) });
    assert.equal(result.status, expected); assert.equal((await result.json()).code, code);
  }
});

test('Hive forwards only authoritative account cookie renewals and preserves cookies on an outage', async () => {
  const headers = new Headers();
  headers.append('Set-Cookie', '__Secure-account=renewedabcdefghijklmnopqrstuvwxyz; Domain=.inflite.ai; Path=/; Secure; HttpOnly');
  headers.append('Set-Cookie', 'ifl_rw=1; Path=/; Secure');
  headers.append('Set-Cookie', 'unrelated=private; Path=/');
  const response = await hive(request('/hive/api/session'), {}, { account: async () => Response.json(admin, { headers }) });
  assert.equal(response.headers.getSetCookie().length, 2);
  assert.ok(response.headers.getSetCookie().some(cookie => cookie.startsWith('__Secure-account=renewed')));
  assert.ok(response.headers.getSetCookie().every(cookie => !cookie.startsWith('unrelated=')));
  const failed = await hive(request('/hive/api/session'), {}, { account: async () => new Response('', { status: 503, headers: { 'Set-Cookie': 'account=; Max-Age=0; Path=/' } }) });
  assert.equal(failed.status, 503); assert.equal(failed.headers.has('Set-Cookie'), false);
  const malformed = await hive(request('/hive/api/session'), {}, { account: async () => Response.json({}, { headers: { 'Set-Cookie': 'account=; Max-Age=0; Path=/' } }) });
  assert.equal(malformed.status, 503); assert.equal(malformed.headers.has('Set-Cookie'), false);
});

test('admin page is private, nonce-protected and initializes the shared theme correctly', async () => {
  const response = await hive(request(), {}, { account: async () => Response.json(admin) });
  assert.equal(response.status, 200); assert.match(response.headers.get('Cache-Control'), /private, no-store/);
  assert.match(response.headers.get('X-Hive-Owner'), /^[a-f0-9]{32}$/);
  const csp = response.headers.get('Content-Security-Policy'), html = await response.text();
  const nonce = /script-src 'self' 'nonce-([^']+)'/.exec(csp)[1];
  assert.match(csp, /frame-ancestors 'none'/); assert.ok(!csp.includes('unsafe-inline'));
  assert.ok(html.includes('<script nonce="' + nonce + '">globalThis.__iflSessionStarted=true;</script><script src="/theme.js"></script>'));
  assert.match(html, /src="\/roof\/wallpaper.js"/); assert.match(html, /src="\/hive\/assets\/app.js"/);
  assert.ok(!html.includes('onclick='));
});

test('authenticated assets are private and never forwarded for unauthenticated users', async () => {
  let calls = 0;
  const env = { ASSETS: { fetch: async () => { calls++; return new Response('fixture', { headers: { 'Cache-Control': 'public, max-age=31536000' } }); } } };
  const response = await hive(request('/hive/assets/app.js'), env, { account: async () => Response.json(admin) });
  assert.equal(response.status, 200); assert.equal(calls, 1); assert.match(response.headers.get('Cache-Control'), /no-store/);
  assert.equal((await hive(request('/hive/assets/app.js', { cookie: false }), env)).status, 401); assert.equal(calls, 1);
});

test('every mutation checks origin and header before touching storage', async () => {
  for (const headers of [{ Origin: 'https://evil.example' }, { 'X-Inflite': '0' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    const response = await hive(request('/hive/api/setup', { method: 'POST', body: { confirm: true }, headers }), { HIVE_DB: { prepare() { assert.fail('must not touch storage'); } } }, { account: async () => Response.json(admin) });
    assert.equal(response.status, 403); assert.equal((await response.json()).code, 'invalid_origin');
  }
});

test('private reads check browser provenance before account lookup; account denials release the response body',async()=>{
  let lookups=0,cancelled=false;
  const account=async()=>{lookups++;return new Response(new ReadableStream({cancel(){cancelled=true;}}),{status:403});};
  for(const headers of [{Origin:'https://another.example'},{'Sec-Fetch-Site':'same-site'}]){
    const rejected=await hive(request('/hive/api/session',{headers}),{},{account});
    assert.equal(rejected.status,403);
    assert.equal((await rejected.json()).code,'invalid_origin');
  }
  assert.equal(lookups,0);
  const denied=await hive(request('/hive/api/session',{headers:{'Sec-Fetch-Site':'none'}}),{},{account});
  assert.equal((await denied.json()).code,'access_denied');
  assert.equal(lookups,1);
  assert.equal(cancelled,true);
});

test('an old account marker cannot submit data under a newly signed-in owner', async () => {
  const response = await hive(request('/hive/api/conversations', { method: 'POST', headers: { 'X-Hive-Owner': '0'.repeat(32) }, body: { title: 'Private old-owner title' } }), { HIVE_DB: { prepare() { assert.fail('must not touch storage'); } } }, { account: async () => Response.json(admin) });
  assert.equal(response.status, 409); assert.equal((await response.json()).code, 'session_changed');
});

test('health reports storage and thread readiness only, without contacting another service', async () => {
  const response = await hive(request('/hive/api/health'), {}, { account: async () => Response.json(admin), send: async () => assert.fail('health is local') });
  assert.equal(response.status, 200);
  const value = await response.json();
  assert.deepEqual(Object.keys(value).sort(), ['owner', 'storage', 'thread']);
  assert.equal(value.storage.ready, false); assert.equal(value.storage.code, 'storage_missing');
  assert.deepEqual(value.thread, { ready: false, receiptsReady: false });
});

test('the retired Web routes answer route_not_found without touching storage or the network', async () => {
  const storage = { prepare(sql) { if (!/atlas_schema/.test(sql)) assert.fail('must not read Hive data: ' + sql); return { bind: () => ({ first: async () => ({ version: 16, tables_present: 12 }) }), first: async () => ({ version: 16, tables_present: 12 }) }; } };
  const send = async () => assert.fail('no network request');
  const account = async (_env, _request, options) => options.path === 'hive/fresh' ? Response.json({ fresh: true, owner: 'owner' }) : Response.json(admin);
  const session = await hive(request('/hive/api/session'), {}, { account });
  const owner = session.headers.get('X-Hive-Owner');
  const retired = [
    ['POST', '/hive/api/context/resolve'], ['GET', '/hive/api/alerts'], ['GET', '/hive/api/runs'], ['POST', '/hive/api/runs'],
    ['GET', '/hive/api/runs/answer/abc'], ['POST', '/hive/api/runs/background/abc/stop'], ['GET', '/hive/api/runs/coding/abc/draft'],
    ['GET', '/hive/api/provider'], ['POST', '/hive/api/provider'], ['DELETE', '/hive/api/provider'], ['POST', '/hive/api/provider/test'],
    ['GET', '/hive/api/models'], ['GET', '/hive/api/settings'], ['PATCH', '/hive/api/settings'],
    ['GET', '/hive/api/environments'], ['POST', '/hive/api/environments'], ['GET', '/hive/api/environments/abc'],
    ['GET', '/hive/api/conversations/abc/workspace-context'], ['POST', '/hive/api/conversations/abc/workspace-context'],
    ['POST', '/hive/api/conversations/abc/summary'], ['POST', '/hive/api/chat'],
    ['GET', '/hive/api/coding/inbox'], ['GET', '/hive/api/coding/runs'], ['POST', '/hive/api/coding/runs'], ['POST', '/hive/api/coding/runs/abc/publish'],
    ['POST', '/hive/api/requests/abc/cancel'], ['GET', '/hive/api/usage'], ['POST', '/hive/api/briefs'],
    ['GET', '/hive/api/github'], ['POST', '/hive/api/github'], ['DELETE', '/hive/api/github'],
    ['GET', '/hive/api/repositories'], ['GET', '/hive/api/repositories/tree'], ['GET', '/hive/api/repositories/context'],
    ['GET', '/hive/api/patches'], ['POST', '/hive/api/patches/prepare'], ['POST', '/hive/api/patches/abc/publish'],
    ['GET', '/hive/api/tasks'], ['POST', '/hive/api/tasks'], ['PATCH', '/hive/api/tasks'], ['POST', '/hive/api/tasks/abc/run'], ['GET', '/hive/api/tasks/abc/runs'],
    ['POST', '/hive/api/stop'],
  ];
  for (const [method, path] of retired) {
    const response = await hive(request(path, { method, headers: { 'X-Hive-Owner': owner }, ...(method === 'GET' ? {} : { body: { confirm: true } }) }), { HIVE_DB: storage }, { account, send });
    assert.equal(response.status, 404, method + ' ' + path);
    assert.equal((await response.json()).code, 'route_not_found', method + ' ' + path);
  }
});

test('provisioning binds only the requested database and refuses conflicts', () => {
  const config = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8').replace(/^\s*database_id\s*=.*$/gm, '');
  const stage = '12345678-1234-1234-1234-123456789abc', prod = 'abcdefab-1234-1234-1234-123456789abc';
  const next = bindHiveDatabase(config, 'next', stage);
  assert.ok(next.includes('database_name = "inflite-atlas-next"\ndatabase_id = "' + stage + '"'));
  assert.ok(!next.includes('database_name = "inflite-atlas-production"\ndatabase_id'));
  assert.equal(bindHiveDatabase(next, 'next', stage), next);
  assert.throws(() => bindHiveDatabase(next, 'next', prod), /differs/);
  assert.ok(bindHiveDatabase(next, 'production', prod).includes('database_name = "inflite-atlas-production"\ndatabase_id = "' + prod + '"'));
  assert.throws(() => bindHiveDatabase(config, 'next', 'bad'), /Invalid D1 UUID/);
  assert.throws(() => bindHiveDatabase(config + '\n[[env.next.d1_databases]]\nbinding = "HIVE_DB"\n', 'next', stage), /exactly one/);
});

test('Hive Local keeps downloads and inference in workers with separate policies', async () => {
  const env = { ASSETS: { fetch: async () => new Response('/* worker */') } };
  const auth = { account: async () => Response.json(admin) };
  for (const script of ['engine', 'download']) {
    const path = '/hive/local/' + script + '.js';
    const r = await hive(request(path), env, auth);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('Cache-Control'), /no-store/);
    assert.match(r.headers.get('Content-Type'), /javascript/);
    const csp = r.headers.get('Content-Security-Policy');
    assert.match(csp, /default-src 'none'/);
    if (script === 'engine') {
      assert.match(csp, /'wasm-unsafe-eval'/);
      assert.match(csp, /connect-src 'self'$/);
      assert.doesNotMatch(csp, /https:|huggingface/);
    } else {
      assert.match(csp, /connect-src 'self' https:\/\/huggingface\.co https:\/\/\*\.hf\.co$/);
      assert.doesNotMatch(csp, /unsafe-eval|blob:/);
    }
    assert.equal((await hive(request(path, { method:'HEAD' }), env, auth)).body, null);
    assert.equal((await hive(request(path), { ASSETS: { fetch: async () => new Response('Missing', { status:404 }) } }, auth)).status, 503);
  }
});

test('Local reads only the requested app for the verified administrator, even without Hive storage', async () => {
  const calls = [];
  const account = async (_env, _request, options) => {
    if (options.path === 'today/me') return Response.json(admin);
    calls.push(options);
    if (options.path==='today/hive-ride/performance') return Response.json({history:[{days:30,recent:{rides:4},previous:{rides:3}}]});
    const fitness = { state:'ok', trend:{high:true,rising:true}, day:'2026-12-13', kind:'session', session:{ name:'Recovery', secs:2400, id:'private', steps:['private'] } };
    const markets = { state:'ok', owned:2, traded:false, value:123, leftOut:['private'], isa:{paid:3000} };
    return Response.json({ cards:{ fitness, markets, mail:{ subject:'private' } } });
  };
  const services = { account, send: async () => assert.fail('No hosted inference') };
  const marker = (await hive(request('/hive/api/session'), {}, services)).headers.get('X-Hive-Owner');
  const lookup = (body, headers = { 'X-Hive-Owner':marker }, deps = services) =>
    hive(request('/hive/api/local/data', { method:'POST', headers, body }), {}, deps);
  assert.equal((await lookup({app:'fitness'}, {})).status,409);
  assert.equal((await lookup({app:'fitness'}, {'X-Hive-Owner':'another'})).status,409);
  assert.equal((await lookup({app:'markets'}, {}, {account:async () => Response.json({...admin, apps:{mail:false}})})).status,403);
  for (const body of [{app:'mail'}, {app:'weather',prompt:'private'}, {app:'weather',location:{latitude:500,longitude:0}},
    {app:'calendar', from:0, to:400, date:'1970-01-01'}, {app:'fitness', owner:'other'}, {app:'markets',path:'some/route'}]) {
    assert.equal((await lookup(body)).status,400);
  }
  assert.deepEqual(calls, []);
  for (const app of ['fitness','markets']) {
    const response = await lookup({app});
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.equal(response.headers.get('X-Hive-Owner'), marker);
    const data = await response.json();
    assert.doesNotMatch(JSON.stringify(data), /private|mail|isa|steps/);
    assert.equal(data.state,'ready');
    if (app === 'fitness') assert.deepEqual(data.session, {name:'Recovery',secs:2400});
    else assert.equal(data.missing,1);
    assert.equal(calls.at(-1).path,'today/cards');
    assert.equal(calls.at(-1).query.toString(),'only='+app);
    assert.equal(calls.at(-1).headers['X-Inflite-Owner'],'owner');
  }
  calls.length=0;
  const date=new Date().toISOString().slice(0,10);
  const performance={app:'fitness',view:'performance',date};
  assert.equal((await lookup({...performance,prompt:'private'})).status,400);
  assert.equal((await lookup(performance,{})).status,409);
  assert.deepEqual(calls,[]);
  const report=await (await lookup(performance)).json();
  assert.equal(report.history[0].recent.rides,4);
  assert.deepEqual(report.trend,{high:true,rising:true});
  assert.equal(calls.find(c=>c.path==='today/cards').query.toString(),'only=fitness&date='+date+'&weather=off');
  assert.equal(calls.find(c=>c.path==='today/hive-ride/performance').headers['X-Inflite-Ride-Owner'],'owner');
  const review=await (await lookup({app:'markets',view:'allocation'})).json();
  assert.equal(review.missing,1);
  assert.equal(calls.at(-1).query.toString(),'only=markets&analysis=allocation');
});

test('Local Weather requires the selected forecast and current Hive session to have the same account', async () => {
  const services = {account:async()=>Response.json(admin)};
  const get = headers => hive(request('/hive/api/session',{headers}), {}, services);
  const marker = (await get({})).headers.get('X-Hive-Owner');
  const check = id => get({'X-Hive-Owner':marker, 'X-Inflite-Owner':id});
  assert.equal((await check(admin.user.id)).status,200);
  const stale = await check('previous-user');
  assert.equal(stale.status,409);
  assert.equal((await stale.json()).code,'session_changed');
});

test('Local Weather uses the synced place and returns a dated forecast without exposing coordinates', async () => {
  let place = null;
  const urls = [];
  const services = {
    account: async (_env, _request, options) => {
      if (options.path === 'today/me') return Response.json(admin);
      assert.equal(options.path,'today/cards');
      assert.equal(options.query.toString(), 'only=weather');
      return Response.json({cards:{weather:place ? {state:'ok',place} : {state:'empty'}}});
    },
    send: async (url, options) => {
      urls.push(new URL(url));
      assert.equal(options.headers.Cookie, undefined);
      const now = Math.floor(Date.now()/1000);
      return Response.json({ timezone:'Europe/London', current:{ time:now, temperature_2m:6, weather_code:3 },
        daily:{ time:[now,now+86400], temperature_2m_max:[9,11], temperature_2m_min:[1,6], weather_code:[3,80], precipitation_probability_max:[0,70] } });
    }
  };
  const marker = (await hive(request('/hive/api/session'), {}, services)).headers.get('X-Hive-Owner');
  const read = async () => (await hive(request('/hive/api/local/data', {method:'POST', headers:{'X-Hive-Owner':marker},body:{app:'weather'}}), {}, services)).json();
  assert.deepEqual(await read(), {state:'location_required'});
  assert.equal(urls.length,0);
  place = {name:'Norwich', lat:52.63082, lon:1.29733};
  const data = await read();
  assert.equal(data.place,'Norwich');
  assert.equal(data.days[1].condition,'Rain showers');
  assert.equal(data.days[1].highC,11);
  assert.doesNotMatch(JSON.stringify(data), /52\.63|1\.29|lat[i"]|lon[g"]/);
  assert.equal(urls.length,1);
  assert.equal(urls[0].origin,'https://api.open-meteo.com');
  assert.equal(urls[0].searchParams.get('latitude'),'52.63');
  assert.equal(urls[0].searchParams.get('longitude'),'1.30');
});

test('Local Mail checks the owner and returns selected HTML mail as partial text with no Web call',async()=>{
  const calls=[],account=async()=>Response.json(admin);
  let mailOwner='owner';
  const env={MAIL:{fetch:async req=>{
    const {pathname,searchParams}=new URL(req.url);
    calls.push(pathname);
    const item={id:'thread',messageId:'item',subject:'Ride',sender:'Alex',date:Date.now(),excerpt:'Please confirm.'};
    if(pathname==='/api/session')return Response.json({access:'ok',user:{id:mailOwner}});
    if(pathname==='/api/threads/search'){
      assert.equal(req.method,'POST');
      assert.equal(searchParams.size,0);
      assert.deepEqual(await req.json(),{projection:'inbox-check',limit:30,view:'sender',q:'Alex'});
      return Response.json({projection:'inbox-check',threads:[item]});
    }
    if(pathname==='/api/threads'){
      assert.equal(searchParams.get('thread'),item.id);
      return Response.json({projection:'inbox-check',threads:[item]});
    }
    assert.equal(pathname,'/api/messages/item');
    return Response.json({id:'item',folder:'inbox',threadId:'thread',text:'',
      html:'<style>hidden</style><p>Meet at 09:30.</p><img src="hidden">',attachments:[{filename:'hidden'}]});
  }}};
  const deps={account,send:async()=>assert.fail('No hosted inference')};
  const marker=(await hive(request('/hive/api/session'),env,deps)).headers.get('X-Hive-Owner');
  const lookup=body=>hive(request('/hive/api/local/data',{method:'POST',headers:{'X-Hive-Owner':marker},body}),env,deps);
  const result=await lookup({app:'mail',view:'sender',query:'Alex'});
  assert.equal(result.status,200);
  assert.equal((await result.json()).items[0].sender,'Alex');
  const selection={app:'mail',view:'message',threadId:'thread',messageId:'item'};
  const message=await lookup(selection);
  assert.match(message.headers.get('cache-control'),/no-store/);
  const details=await message.json();
  assert.equal(details.text,'Meet at 09:30.');
  assert.equal(details.partial,true);
  assert.doesNotMatch(JSON.stringify(details),/hidden/);
  mailOwner='another';
  assert.equal((await lookup(selection)).status,409);
  assert.deepEqual(calls,['/api/session','/api/threads/search','/api/session','/api/threads','/api/messages/item','/api/session']);
});
