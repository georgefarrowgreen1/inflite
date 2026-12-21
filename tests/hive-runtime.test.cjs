const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

test('Hive routes, owner isolation, saved history and the release cron integrate in workerd with real D1', { timeout: 60000 }, async t => {
  const entry = `
    import { hive } from ${JSON.stringify(path.resolve(__dirname, '../today/src/hive.js'))};
    import worker from ${JSON.stringify(path.resolve(__dirname, '../today/src/index.js'))};
    export default { scheduled(controller, env, ctx) {
      return worker.scheduled(controller, { ...env, HIVE_RELEASE_SCHEMA: '17', HIVE_VERIFY_KEY: 'retired-verifier', HIVE_AUTONOMY: '1', APPS: { fetch: req => fetch(req) } }, ctx);
    }, async fetch(request, env, ctx) {
      const owner = request.headers.get('X-Fixture-Owner') || 'alice';
      const config = { ...env, HIVE_ENCRYPTION_KEY: btoa('k'.repeat(32)), OPENAI_API_KEY: 'must-never-use-global-key', APPS: { fetch: req => fetch(req) } };
      const account = async (_env, _request, { path }) => {
        if (path === 'today/me') return Response.json({ signedIn: true, user: { id: owner }, apps: { mail: request.headers.get('X-Fixture-Admin') !== 'false' } });
        if (path === 'hive/fresh') return Response.json({ fresh: request.headers.get('X-Fixture-Fresh') !== 'false', owner });
        return new Response(null, { status: 404 });
      };
      return hive(request, config, { account, ctx });
    } };
  `;
  const bundled = await build({ stdin: { contents: entry, resolveDir: path.resolve(__dirname, '..') }, bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', write: false, logLevel: 'silent' });
  const calls = [];
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: bundled.outputFiles[0].text, compatibilityDate: '2026-10-01', cf: false, d1Databases: ['HIVE_DB'],
    outboundService: async request => {
      calls.push(new URL(request.url).hostname);
      return new Response(null, { status: 500 });
    }
  }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('HIVE_DB');
  async function raw(route, { method = 'GET', body, owner = 'alice', headers = {} } = {}) {
    return mf.dispatchFetch('https://inflite.ai/hive/api' + route, { method, headers: { Cookie: 'account=abcdefghijklmnopqrstuvwxyz', Origin: 'https://inflite.ai', 'X-Inflite': '1', 'Content-Type': 'application/json', 'X-Fixture-Owner': owner, ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  }
  async function call(route, options) {
    const response = await raw(route, options), text = await response.text();
    assert.ok(!text.includes('must-never-use-global-key'), 'keys never appear in API responses');
    return { status: response.status, value: JSON.parse(text), headers: response.headers };
  }
  const post = (route, body, extra = {}) => call(route, { ...extra, method: 'POST', body });
  let conversation, second, ownerMarker;

  await t.test('health works before migration and setup needs explicit confirmation plus fresh auth', async () => {
    const health = await call('/health'); ownerMarker = health.value.owner;
    assert.equal(health.status, 200); assert.equal(health.value.storage.ready, false);
    assert.deepEqual(Object.keys(health.value).sort(), ['owner', 'storage', 'thread']);
    assert.equal((await call('/conversations')).status, 409);
    assert.equal((await post('/setup', {})).status, 409);
    assert.equal((await post('/setup', { confirm: true }, { headers: { 'X-Fixture-Fresh': 'false' } })).status, 403);
    assert.equal((await post('/setup', { confirm: true })).value.schemaVersion, health.value.storage.requiredVersion);
    assert.equal((await post('/setup', { confirm: true })).value.ready, true);
    assert.deepEqual((await call('/health')).value.thread, { ready: true, receiptsReady: true });
    assert.equal(calls.length, 0);
  });

  await t.test('conversations reach only the intended owner, and saved answers survive brief, export and reload', async () => {
    conversation = (await post('/conversations', { mode: 'research', title: 'Research one' })).value.conversation;
    second = (await post('/conversations', { mode: 'personal', title: 'Personal two' })).value.conversation;
    // An answer and brief saved by an earlier release, before Hive became local only.
    await db.batch([
      db.prepare("INSERT INTO atlas_turns(owner,id,conversation_id,prompt,answer,status,sources_json,created_at,updated_at) VALUES('alice','saved-turn',?,'First thread question','Fixture answer','completed',?,10,10)")
        .bind(conversation.id, JSON.stringify([{ url: 'https://example.org/evidence', title: 'Fixture evidence' }])),
      db.prepare("INSERT INTO atlas_briefs(owner,id,conversation_id,message_id,title,answer,sources_json,created_at) SELECT owner,'saved-brief',conversation_id,id,'Saved evidence',answer,sources_json,11 FROM atlas_turns WHERE id='saved-turn'"),
    ]);
    assert.equal((await call('/conversations/' + conversation.id, { owner: 'bob' })).status, 404);
    assert.equal((await call('/briefs/saved-brief', { owner: 'bob' })).status, 404);
    assert.match(await (await raw('/briefs/saved-brief/export')).text(), /https:\/\/example.org\/evidence/);
    const exportResult = await raw('/conversations/' + conversation.id + '/export');
    assert.match(exportResult.headers.get('Content-Disposition'), /attachment/);
    assert.match(await exportResult.text(), /Status: completed[\s\S]*Fixture evidence/);
    assert.equal((await call('/conversations/' + conversation.id)).value.messages[0].id, 'saved-turn');
    assert.deepEqual((await call('/conversations/' + conversation.id + '/thread')).value.entries.map(entry => entry.id), ['saved-turn']);
    const changed = await post('/conversations', { mode: 'personal' }, { owner: 'bob', headers: { 'X-Hive-Owner': ownerMarker } });
    assert.equal(changed.value.code, 'session_changed');
    assert.equal((await call('/conversations', { owner: 'bob' })).value.conversations.length, 0);
    for (const [method, route] of [['POST', '/chat'], ['POST', '/provider'], ['GET', '/settings'], ['GET', '/tasks'], ['POST', '/runs'], ['GET', '/usage'], ['POST', '/briefs']]) {
      const removed = await call(route, { method, ...(method === 'POST' ? { body: { conversationId: conversation.id, messageId: 'saved-turn', prompt: 'Retired', requestId: crypto.randomUUID() } } : {}) });
      assert.equal(removed.status, 404, route); assert.equal(removed.value.code, 'route_not_found', route);
    }
    assert.equal(calls.length, 0);
  });

  await t.test('the cron only applies the release schema and never contacts another service', async () => {
    await db.prepare("INSERT INTO atlas_schedules(owner,id,conversation_id,title,prompt,enabled,schedule_kind,interval_minutes,next_run,created_at,updated_at) VALUES('alice','old-task',?,'Old','Old prompt',1,'interval',60,0,1,1)").bind(second.id).run();
    const runtime = await mf.getWorker();
    assert.equal((await runtime.scheduled({ cron: '* * * * *' })).outcome, 'ok');
    assert.equal((await db.prepare("SELECT COUNT(*) AS count FROM atlas_schedule_runs").first()).count, 0);
    assert.equal(calls.length, 0);
  });

  await t.test('archiving fixes context boundaries and deleting a conversation removes its messages and briefs', async () => {
    assert.equal((await call('/conversations/' + conversation.id, { method: 'PATCH', body: { mode: 'personal' } })).value.code, 'conversation_context_fixed');
    await call('/conversations/' + conversation.id, { method: 'PATCH', body: { title: 'Renamed', archived: true } });
    assert.equal((await call('/conversations?archived=1')).value.conversations[0].title, 'Renamed');
    assert.equal((await call('/conversations/' + conversation.id, { method: 'DELETE' })).value.deleted, true);
    assert.equal((await call('/briefs')).value.briefs.length, 0);
    assert.equal((await call('/conversations/' + conversation.id)).status, 404);
    assert.equal((await call('/conversations/' + second.id, { method: 'DELETE' })).value.deleted, true);
  });
});

test('Hive Local resolves a named town and tomorrow through workerd fetch without following redirects', async t => {
  const { localDataRequest } = await import('../today/public/hive/roof/local-data.js');
  const { localAppAnswer } = await import('../today/public/hive/roof/local-answers.js');
  // Exercise the runtime's Request implementation, including redirect support.
  // Mock only the provider on the far side of fetch.
  const bundle = await build({ stdin: { resolveDir: path.resolve(__dirname, '..'), contents: `
    import { localAppData } from './today/src/hive-local-data.js';
    export default { async fetch(request) {
      return Response.json(await localAppData(await request.json(), {signal:request.signal}));
    }};
  ` }, bundle:true, format:'esm', platform:'neutral', write:false });
  const calls = [];
  let redirect = false;
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules:true, script:bundle.outputFiles[0].text, compatibilityDate:'2026-10-01', cf:false,
    outboundService: async request => {
      const url = new URL(request.url);
      calls.push(url.hostname);
      if (redirect) return Response.redirect('https://other.invalid/', 302);
      if (url.hostname === 'geocoding-api.open-meteo.com') {
        assert.equal(url.searchParams.get('name'),'Norwich');
        return Response.json({ results:[
          { name:'Norwich', country:'United States', latitude:41.52, longitude:-72.07, population:39899 },
          { name:'Norwich', country:'United Kingdom', admin1:'England', latitude:52.628, longitude:1.298, population:143135 },
        ] });
      }
      assert.equal(url.hostname,'api.open-meteo.com');
      assert.equal(url.searchParams.get('latitude'),'52.63');
      assert.equal(url.searchParams.get('longitude'),'1.30');
      const noon = Math.floor(Date.now()/86400000)*86400+43200;
      return Response.json({timezone:'Europe/London',daily:{
        time:[noon,noon+86400,noon+172800], weather_code:[0,51,51],
        temperature_2m_max:[16,11,11], temperature_2m_min:[10,6,6],
      }});
    },
  }));
  t.after(() => mf.dispose());
  const input = localDataRequest('What is the weather like in Norwich tomorrow');
  const read = async body => {
    assert.deepEqual(body,{app:'weather',place:'Norwich'});
    const response = await mf.dispatchFetch('https://inflite.ai/hive/api/local/data',{method:'POST',body:JSON.stringify(body)});
    return response.json();
  };
  const result = await localAppAnswer(input,{signal:new AbortController().signal,read});
  assert.match(result.text,/Norwich, England, United Kingdom · Tomorrow, .*\nDrizzle with a high of 11°C and a low of 6°C/);
  redirect = true;
  assert.deepEqual(await read({app:'weather',place:'Norwich'}),{state:'unavailable'});
  assert.deepEqual(calls,['geocoding-api.open-meteo.com','api.open-meteo.com','geocoding-api.open-meteo.com']);
});
