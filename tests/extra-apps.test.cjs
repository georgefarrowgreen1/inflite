const { test } = require('node:test');
const assert = require('node:assert/strict');
const mod = import('../today/src/extra-apps.js');
const req = (path, options = {}) => new Request('https://inflite.ai' + path, { ...options, headers: { Origin: 'https://inflite.ai', 'Sec-Fetch-Site':'same-origin', ...options.headers } });
const env = fetch => ({ HUB_KEY:'proof', APPS:{fetch} });
test('Status uses its fixed service route, strips private identity and scopes its manifest', async () => {
 const { extraApp } = await mod; let sent;
 const out = await extraApp(req('/status/manifest.webmanifest', {headers:{Cookie:'private=1',Authorization:'Bearer secret'}}), env(async r => { sent=r; return Response.json({start_url:'/',icons:[{src:'/icon.svg'}]}, {headers:{'Set-Cookie':'secret=1','Service-Worker-Allowed':'/'}}); }));
 assert.equal(sent.url,'https://status.inflite.ai/manifest.webmanifest'); assert.equal(sent.headers.get('cookie'),null); assert.equal(sent.headers.get('authorization'),null); assert.equal(sent.headers.get('x-hub-key'),'proof');
 assert.deepEqual(await out.json(),{start_url:'/status/',scope:'/status/',icons:[{src:'/status/icon.svg'}]}); assert.equal(out.headers.get('set-cookie'),null); assert.equal(out.headers.get('service-worker-allowed'),null);
});
test('Status denies operational endpoints, cross-site writes, unrelated paths and oversized payloads before dispatch', async () => {
 const { extraApp,isExtraPath } = await mod; let calls=0; const e=env(()=>{calls++; return Response.json({});});
 for(const [r,status] of [[req('/api/status/report',{method:'POST',body:'{}'}),404],[req('/status/../../api/status/outside',{method:'POST',body:'{}'}),404],[req('/status/private.js'),404],[req('/api/status/subscribe',{method:'POST',body:'{}',headers:{Origin:'https://evil.test'}}),403],[req('/api/status/subscribe',{method:'POST',body:'{}',headers:{'Sec-Fetch-Site':'same-site'}}),403],[req('/api/status/subscribe',{method:'POST',body:'x'.repeat(8193)}),413]]) assert.equal((await extraApp(r,e)).status,status);
 assert.equal(calls,0); assert.equal(isExtraPath('/status.evil'),false); assert.equal(isExtraPath('/api/status/report'),true);
});
test('Status writes are explicit once, canonical document redirect preserves query, and external redirects are refused', async () => {
 const { extraApp } = await mod; let calls=0;
 const out=await extraApp(req('/api/status/subscribe',{method:'POST',body:'{}'}),env(async r=>{calls++;assert.equal(r.headers.get('origin'),'https://status.inflite.ai');assert.deepEqual(await r.json(),{});return Response.json({ok:true});})); assert.equal(out.status,200); assert.equal(calls,1);
 assert.equal((await extraApp(req('/status?detail=a'),env(()=>{}))).headers.get('location'),'/status/?detail=a');
 assert.equal((await extraApp(req('/status/'),env(()=>Response.redirect('https://evil.test',302)))).status,502);
});

test('malformed Status manifest responses degrade to a private gateway error', async () => {
  const {extraApp} = await mod;
  const out = await extraApp(req('/status/manifest.webmanifest'),env(()=>new Response('Temporarily unavailable')));
  assert.equal(out.status,502);
  assert.equal(out.headers.get('cache-control'),'no-store');
  assert.equal(await out.text(),'Couldn’t open Status.');
  const redirect = await extraApp(req('/api/status'),env(()=>new Response(null,{status:302,headers:{Location:'/api/status/day'}})));
  assert.equal(redirect.headers.get('location'),'/api/status/day');
});

test('the London weather preview uses its fixed provider and returns unavailable when the provider fails', async t => {
  const { default: worker } = await import('../today/src/index.js');
  let failing = false;
  t.mock.method(globalThis, 'fetch', async (address, options) => {
    const url = new URL(address);
    assert.equal(url.origin + url.pathname, 'https://api.open-meteo.com/v1/forecast');
    assert.equal(new Headers(options.headers).get('Cookie'), null);
    if (failing) return new Response('Provider unavailable', { status: 503 });
    return Response.json({ current: { time: Math.floor(Date.now() / 1000), temperature_2m: 11, weather_code: 3, is_day: 1 } });
  });
  const request = req('/api/about/weather', { headers: { Cookie: 'private=1' } });
  const ready = await worker.fetch(request, {});
  assert.equal(ready.status, 200);
  assert.equal((await ready.json()).temperature, 11);
  failing = true;
  assert.equal((await worker.fetch(request, {})).status, 503);
});

test('the public weather preview repairs an unreadable cached forecast and reuses its replacement', async t => {
  const { londonWeather } = await import('../today/src/london-weather.js');
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  let saved = '{', calls = 0;
  const cache = { match: async () => new Response(saved), put: async (_, response) => { saved = await response.text(); } };
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: { default: cache } });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'caches', previous); else delete globalThis.caches; });
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return Response.json({ current: { time: Math.floor(Date.now() / 1000), temperature_2m: 12, weather_code: 3, is_day: 1 } });
  });
  const writes = [], ctx = { waitUntil(promise) { writes.push(promise); } };
  assert.equal((await londonWeather(req('/api/about/weather'), ctx)).temperature, 12);
  await Promise.all(writes);
  assert.equal((await londonWeather(req('/api/about/weather'), ctx)).temperature, 12);
  assert.equal(calls, 1);
});

test('a slow cache lookup leaves time for the public forecast provider and releases its late response', async t => {
  const { londonWeather } = await import('../today/src/london-weather.js');
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  let reply, cancelled = false;
  const cache = { match: () => new Promise(resolve => { reply = resolve; }) };
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: { default: cache } });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'caches', previous); else delete globalThis.caches; });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ current: { time: Math.floor(Date.now() / 1000), temperature_2m: 15, weather_code: 2, is_day: 1 } }));
  const pending = londonWeather(req('/api/about/weather'));
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(751);
  assert.equal((await pending).temperature, 15);
  reply(new Response(new ReadableStream({ cancel() { cancelled = true; } })));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(cancelled, true);
});
