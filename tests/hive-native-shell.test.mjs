import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import worker from '../today/src/index.js';
import { createConversation, createMessage, finishMessage, getConversation, storageStatus } from '../today/src/hive-store.js';
import { parse, format, REGISTRY, hiveReference } from '../today/public/roof/router.js';
import { safeWorkspaceRoute } from '../today/public/roof/workspace-catalog.js';
import { resumeTarget } from '../today/public/roof/restore.js';
import { createActivityRegistry } from '../today/public/roof/workspace-activity-state.js';
import { createHiveActivityReader } from '../today/public/hive/roof/activity.js';
import { streamRunTimeline } from '../today/src/hive-run-timeline.js';
import { readHiveThread } from '../today/src/hive-thread.js';

test('a run stream follows its saved cursor and withholds new events after access is revoked', async () => {
  const initial = { run: { active: true }, events: [{ seq: 8 }], nextAfter: 8, hasMore: false };
  for (const permitted of [true, false]) {
    const response = streamRunTimeline(initial, {
      request: new Request('https://inflite.ai/hive/api/runs/background/r'),
      headers: { 'Cache-Control': 'private, no-store' },
      read: async after => {
        assert.equal(after, 8);
        return { run: { active: false }, events: [{ seq: 9 }], nextAfter: 9, hasMore: false };
      },
      allowed: async () => permitted,
    });
    assert.match(response.headers.get('Content-Type'), /^text\/event-stream/);
    const text = await response.text();
    assert.match(text, /"seq":8/);
    if (permitted) assert.match(text, /"seq":9/);
    else { assert.match(text, /event: access_denied/); assert.doesNotMatch(text, /"seq":9/); }
  }
});

const marker = owner => createHash('sha256').update('atlas-owner:' + owner).digest('hex').slice(0,32);
const deferred = () => { let resolve; const promise = new Promise(done => resolve = done); return {resolve,promise}; };
const tick = () => new Promise(resolve => setImmediate(resolve));

test('Hive cold links and legacy conversation links enter the existing shell', async () => {
  const assets = [];
  const env = {ASSETS:{async fetch(request) { assets.push(new URL(request.url).pathname); return new Response('current InFlite shell'); }}};
  for (const path of ['/hive/','/hive/index.html']) {
    const response = await worker.fetch(new Request('https://inflite.ai' + path),env,{});
    assert.equal(response.status,200); assert.equal(response.headers.get('X-InFlite-Shell'),'1');
    assert.equal(await response.text(),'current InFlite shell');
    assert.match(response.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  }
  assert.deepEqual(assets,['/','/']);
  const redirect = await worker.fetch(new Request('https://inflite.ai/hive?conversation=thread-123&secret=not-persisted'),env,{});
  assert.equal(redirect.headers.get('Location'),'/hive/#conversations=thread-123');
  assert.equal((await worker.fetch(new Request('https://inflite.ai/hive/api/session'),env,{})).status,401);
});

test('the Hive shell serves each routine illustration as a static asset', async () => {
  const env = { ASSETS: { fetch(request) {
    const path = new URL(request.url).pathname;
    return new Response(readFileSync(new URL('../today/public' + path, import.meta.url)), { headers: { 'Content-Type': 'image/svg+xml' } });
  } } };
  const {workflows} = await import('../today/public/hive/roof/local-capabilities.js');
  for (const kind of Object.keys(workflows)) {
    const response = await worker.fetch(new Request('https://inflite.ai/hive/assets/routines/' + kind + '.svg'), env, {});
    assert.equal(response.status, 200);
    assert.match(await response.text(), /^<svg /);
  }
});

test('the production tick installs the release schema on an existing database and publishes readiness', async t => {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default {fetch(){return new Response("fixture")}}', compatibilityDate: '2026-10-01', cf: false, d1Databases: ['HIVE_DB'] }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('HIVE_DB');
  const legacy = Array.from({ length: 9 }, (_, i) => readFileSync(new URL('../hive/migrations/' + String(i + 1).padStart(4, '0') + '.sql', import.meta.url), 'utf8')).join('\n');
  await db.batch(legacy.split(';').map(sql => sql.trim()).filter(Boolean).map(sql => db.prepare(sql)));
  const env = { HIVE_DB: db, ASSETS: { async fetch() { return new Response('export const BUILD = "2.0.1";'); } } };
  const created = await createConversation(env, 'alice', { title: 'Keep my saved conversation', mode: 'research' });
  await createMessage(env, 'alice', created.id, { id: 'existing-answer', prompt: 'Existing question' });
  await finishMessage(env, 'alice', 'existing-answer', { status: 'completed', answer: 'Existing research' });
  const conversation = await getConversation(env, 'alice', created.id);
  const health = async () => (await worker.fetch(new Request('https://inflite.ai/hive/version?check=runs'), env, {})).json();
  const parallel = async () => (await worker.fetch(new Request('https://inflite.ai/hive/version?check=parallel'), env, {})).json();
  assert.deepEqual(await health(), { build: '2.0.1', min: null, runsReady: false });
  assert.deepEqual(await parallel(), { build: '2.0.1', min: null, parallelReady: false });
  await worker.scheduled({}, env, {});
  assert.equal((await storageStatus(env)).schemaVersion, 9);
  const release = { ...env, HIVE_RELEASE_SCHEMA: '16' };
  await worker.scheduled({}, release, {});
  assert.equal((await storageStatus(env)).schemaVersion, 16);
  await worker.scheduled({}, release, {});
  assert.deepEqual(await health(), { build: '2.0.1', min: null, runsReady: true });
  assert.deepEqual(await parallel(), { build: '2.0.1', min: null, parallelReady: true });
  assert.deepEqual(await getConversation(env, 'alice', conversation.id), conversation);
  const thread = await readHiveThread(env, 'alice', conversation.id);
  assert.equal(thread.entries[0].message.answer, 'Existing research');
  assert.deepEqual((await readHiveThread(env, 'alice', conversation.id, { cursor: thread.cursor })).changes, []);
  assert.equal((await worker.fetch(new Request('https://inflite.ai/hive/api/runs'), env, {})).status, 401);
});

test('Hive routes retain only curated opaque references and respect native module availability', () => {
  assert.deepEqual(REGISTRY.hive.sections, [['conversations','Conversations']]);
  for (const section of ['conversations','tasks','environments','briefs','settings']) {
    const route = '/hive/#' + section;
    const canonical = section === 'conversations' ? '/hive/' : route;
    const parsed = parse(route,{roof:{hive:true}});
    assert.equal(parsed.section,'conversations');
    assert.equal(parsed.key,section);
    assert.equal(format(parsed),canonical);
    assert.equal(safeWorkspaceRoute('hive',route),route);
    assert.equal(parse(route,{roof:{hive:false}}),null);
    assert.equal(resumeTarget({path:canonical}).path,canonical);
  }
  for (const tool of ['settings', 'environments']) assert.equal(resumeTarget({path:'/hive/#'+tool+'=private-name'}),null);
  for (const key of ['conversations','tasks','briefs']) {
    const route = '/hive/#' + key + '=123e4567-e89b-12d3-a456-426614174000';
    assert.equal(resumeTarget({path:route}).path,route);
    assert.equal(safeWorkspaceRoute('hive',route),route);
  }
  assert.equal(safeWorkspaceRoute('hive','/hive/?token=private#tasks'),null);
  assert.equal(resumeTarget({path:'/hive/#conversations=private%20title'}),null);
  assert.equal(REGISTRY.hive.entry,'/hive/roof/module.js');
  const shell = readFileSync(new URL('../today/public/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(shell,/src=["'][^"']*hive/,'Hive must not add eager JavaScript to every shell boot');
});

test('migrated Hive conversations preserve exact bounded legacy IDs without widening other routes', () => {
  const owner = '123e4567-e89b-12d3-a456-426614174000';
  const hex = Buffer.from(owner).toString('hex');
  for (const mode of ['research','developer','personal','fitness','tasks']) {
    const id = 'legacy-' + hex + '-' + mode, path = '/hive/#conversations=' + id;
    assert.equal(hiveReference(id),id); assert.ok(id.length > 40);
    const route = parse(path,{roof:{hive:true}});
    assert.equal(route.arg,id); assert.equal(format(route),path);
    assert.equal(safeWorkspaceRoute('hive',path),path);
    assert.deepEqual(resumeTarget({path,y:42}),{path,y:42});
    assert.equal(parse(path,{roof:{hive:false}}),null);
    assert.equal(format(parse('/hive/?secret=not-persisted#conversations='+id,{roof:true})),path);
    assert.equal(resumeTarget({path:'/hive/?secret=not-persisted#conversations='+id}),null);
    assert.equal(safeWorkspaceRoute('hive','/hive/?secret=not-persisted#conversations='+id),null);
    for (const [app,key] of [['mail','thread'],['fitness','act'],['chats','open'],['hive','tasks'],['hive','briefs']]) {
      const other = '/'+app+'/#'+key+'='+id;
      assert.equal(parse(other,{roof:true}).arg,null,other);
      assert.equal(safeWorkspaceRoute(app,other),null,other);
      assert.equal(resumeTarget({path:other}),null,other);
    }
  }
  const longest = 'legacy-'+'ab'.repeat(60)+'-developer', path = '/hive/#conversations='+longest;
  assert.equal(path.length,158); assert.equal(safeWorkspaceRoute('hive',path),path);
  assert.equal(resumeTarget({path}).path,path);
  for (const id of ['x'.repeat(41),'legacy-'+'ab'.repeat(61)+'-developer','legacy-'+'a'.repeat(71)+'-research','legacy-'+hex.toUpperCase()+'-personal','legacy-'+hex+'-unknown','legacy-'+hex+'-research?token=private']) {
    assert.equal(hiveReference(id),null,id);
    const invalid = '/hive/#conversations='+id;
    assert.equal(safeWorkspaceRoute('hive',invalid),null,id);
    assert.equal(resumeTarget({path:invalid}),null,id);
  }
  assert.equal(hiveReference({toString:()=>longest}),null);
  assert.equal(resumeTarget({path:'/hive/#conversations=legacy-%61'+hex+'-research'}),null);
});

test('Hive run links restore only typed opaque references', () => {
  const path = '/hive/#runs=b_123e4567-e89b-12d3-a456-426614174000';
  const route = parse(path, { roof: { hive: true } });
  assert.equal(route.key, 'runs');
  assert.equal(route.section, 'conversations');
  assert.equal(format(route), path);
  assert.equal(safeWorkspaceRoute('hive', path), path);
  assert.equal(resumeTarget({ path }).path, path);
  assert.equal(parse(path, { roof: { hive: false } }), null);
  for (const suffix of ['private-title', 'b_private%20title', 'x_run', 'b_' + 'x'.repeat(39)]) {
    const invalid = '/hive/#runs=' + suffix;
    assert.equal(parse(invalid, { roof: true }).arg, null);
    assert.equal(resumeTarget({ path: invalid }), null);
    assert.equal(safeWorkspaceRoute('hive', invalid), null);
  }
});

function activityFixture(send) {
  const life = new AbortController(), opened = [];
  const F = {signal:life.signal,session:{view:{user:{id:'alice'},apps:{mail:true}},apps:{hive:true}}};
  const registry = createActivityRegistry(F);
  const reader = createHiveActivityReader(F,{registry,fetch:send,open:href=>opened.push(href)});
  return {F,life,registry,reader,opened};
}
const activity = (status='running') => ({ready:true,items:[{id:'run-one',kind:'coding',title:'Fix navigation',stage:'Running checks',status,updatedAt:123,href:'/hive/#tasks=run-one'}]});
const activityResponse = (data=activity(),owner='alice') => Response.json(data,{headers:{'X-Hive-Owner':marker(owner)}});

test('Activity does not interrupt the shell or send an unbound request when secure hashing is unavailable', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis,'crypto');
  let h, calls = 0;
  try {
    Object.defineProperty(globalThis,'crypto',{configurable:true,value:{}});
    assert.doesNotThrow(() => { h = activityFixture(async()=>{calls++;return activityResponse();}); });
    const result = await h.reader.refresh();
    assert.equal(result.ok,false); assert.match(result.error,/refresh/);
    assert.equal(calls,0); assert.deepEqual(h.registry.snapshot(),[]);
  } finally { h?.life.abort(); Object.defineProperty(globalThis,'crypto',descriptor); }
});

test('shared Activity deduplicates reads, opens native routes and never dispatches task writes', { timeout: 5000 }, async () => {
  const wait = deferred(), dispatched = deferred(), sent = [];
  const h = activityFixture(async(path,options)=>{sent.push({path,options});dispatched.resolve();return wait.promise;});
  const first = h.reader.refresh(), second = h.reader.refresh();
  await dispatched.promise; assert.equal(sent.length,1);
  assert.equal(sent[0].options.headers['X-Hive-Owner'],marker('alice'));
  assert.equal(sent[0].options.method,undefined);
  wait.resolve(activityResponse()); await Promise.all([first,second]);
  const entry = h.registry.snapshot()[0]; assert.equal(entry.status,'running'); assert.equal(entry.detail,'Hive · Running checks');
  assert.equal((await h.registry.invoke(entry.key,'open',entry.revision)).ok,true);
  assert.deepEqual(h.opened,['/hive/#tasks=run-one']);
  await h.reader.refresh(); assert.equal(sent.length,1);
  h.life.abort(); assert.deepEqual(h.registry.snapshot(),[]);
});

test('Activity preserves results across outages but discards an old account response and lost access', async () => {
  let answer = () => activityResponse();
  const h = activityFixture(async()=>answer());
  await h.reader.refresh();
  answer = () => new Response('',{status:503});
  assert.equal((await h.reader.refresh({force:true})).ok,false);
  assert.equal(h.registry.snapshot().length,1);
  answer = () => activityResponse(activity(),'bob');
  await h.reader.refresh({force:true}); assert.deepEqual(h.registry.snapshot(),[]);
  answer = () => activityResponse(); await h.reader.refresh({force:true});
  h.F.session.view.apps.mail = false;
  await h.reader.refresh(); assert.deepEqual(h.registry.snapshot(),[]);
  h.life.abort();
  const wait = deferred(), other = activityFixture(()=>wait.promise);
  const loading = other.reader.refresh(); await tick(); other.F.session.view.user.id='bob'; wait.resolve(activityResponse());
  await loading; assert.deepEqual(other.registry.snapshot(),[]); other.life.abort();
});

test('identity confirmation requires a matching authoritative proof, never a successful dialog mount', {timeout:2000}, async () => {
  const previous = {HTMLElement:globalThis.HTMLElement,customElements:globalThis.customElements,document:globalThis.document,fetch:globalThis.fetch};
  globalThis.HTMLElement = class {};
  globalThis.customElements = {define(){}};
  const mounted = deferred();
  let mount, closed, fetched=0, proof=false;
  const host = {remove(){},mount:async options=>{mount=options;options.sheets.openEl({});mounted.resolve();return true;}};
  globalThis.document = {createElement:()=>host};
  globalThis.fetch = async()=>{fetched++;return proof ? Response.json({confirmed:true,owner:marker('alice')},{headers:{'X-Hive-Owner':marker('alice')}}) : Response.json({code:'identity_confirmation_required'},{status:403});};
  const controller = new AbortController(), parent = {isConnected:true,append(){}};
  const F = {signal:controller.signal,session:{view:{user:{id:'alice'}}},sheet:{openEl(_dialog,options){closed=options.onClose;return {now(){}};}},toast(){}};
  try {
    const {confirmIdentity} = await import('../today/public/settings-account.js');
    let resolved=false;
    const operation=confirmIdentity(F,{parent,expectedOwner:marker('alice')}).then(result=>{resolved=true;return result;});
    await Promise.race([mounted.promise,operation.then(()=>{throw new Error('Confirmation ended before opening its review sheet');})]);
    assert.equal(mount.action,'confirm'); assert.equal(resolved,false); assert.equal(fetched,1);
    assert.equal(await confirmIdentity(F,{parent,expectedOwner:marker('bob')}),false);
    assert.equal(resolved,false, 'a second owner must not reuse an in-flight confirmation');
    proof=true; closed(); assert.equal(await operation,true); assert.equal(fetched,2);
    assert.equal(await confirmIdentity(F,{parent,expectedOwner:marker('bob')}),false);
    globalThis.fetch=async()=>new Response('',{status:503});
    assert.equal(await confirmIdentity(F,{parent}),false);
    assert.equal(F.session.view.user.id,'alice');
  } finally { controller.abort(); Object.assign(globalThis,previous); }
});
