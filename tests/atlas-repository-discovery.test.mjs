import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { atlas } from '../today/src/atlas.js';
import * as store from '../today/src/atlas-store.js';
import { connectGithub } from '../today/src/atlas-repository.js';
import { connectProvider } from '../today/src/atlas-provider.js';
import { resolveChatWorkspace, verifyCodingRepository } from '../today/src/atlas-repository-context.js';

const account = async () => Response.json({ signedIn:true, user:{ id:'alice' }, apps:{ mail:true } });
const origin = 'https://inflite.ai';
const target = 'acme/atlas';
const other = 'acme/ledger';
const token = 'fixture-token-for-owner-alice';

async function fixture(t) {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules:true, script:'export default { fetch() { return new Response() } }', compatibilityDate:'2026-10-01', cf:false, d1Databases:['ATLAS_DB'] }));
  t.after(() => mf.dispose());
  const env = { ATLAS_DB:await mf.getD1Database('ATLAS_DB'), ATLAS_ENCRYPTION_KEY:btoa('d'.repeat(32)) };
  await store.upgradeStorage(env);
  await connectGithub(env, 'alice', token, { send:async () => Response.json({ login:'fixture-alice' }) });
  const github = { calls:[], allowed:true, pages:null };
  const send = async (input, init) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://api.github.com');
    assert.equal(init.method, 'GET');
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer ' + token);
    github.calls.push(url.pathname);
    if (url.pathname === '/user/repos') return Response.json(github.pages ? github.pages[Number(url.searchParams.get('page') || 1)-1] || [] : [target, other].map(full_name => ({ full_name, private:true })));
    if (url.pathname === '/repos/' + target || url.pathname === '/repos/' + other) {
      if (!github.allowed) return Response.json({ message:'not found' }, { status:404 });
      return Response.json({ full_name:url.pathname.slice(7), permissions:{ pull:true } });
    }
    if (/^\/repos\/[^/]+\/[^/]+$/.test(url.pathname)) return Response.json({message:'not found'},{status:404});
    assert.fail('Unexpected request to ' + url.pathname);
  };
  const headers = {Cookie:'account=abcdefghijklmnopqrstuvwxyz', Origin:origin, 'Content-Type':'application/json', 'X-Inflite':'1'};
  const session = await atlas(new Request(origin + '/atlas/api/session', { headers }), env, { account, send });
  headers['X-Atlas-Owner'] = session.headers.get('X-Atlas-Owner');
  const post = (path, body, overrides = {}, identity = account) => atlas(new Request(origin + '/atlas/api/' + path, {
    method:'POST', headers:{ ...headers, ...overrides }, body:JSON.stringify(body)
  }), env, { account:identity, send });
  const preview = (body, ...args) => post('context/resolve', body, ...args);
  return { env, send, github, post, preview };
}

test('repository discovery preview enforces origin, owner and admin privileges before making a bounded read', async t => {
  const { env, github, preview } = await fixture(t);
  const prompt = 'Review acme/ATLAS.';
  const stranger = await store.createConversation(env, 'bob', { mode:'personal' });
  assert.equal((await preview({ prompt }, { Origin:'https://untrusted.example' })).status, 403);
  assert.equal((await preview({ prompt }, { 'X-Atlas-Owner':'' })).status, 409);
  assert.equal((await preview({ prompt }, { 'X-Atlas-Owner':'wrong' })).status, 409);
  assert.equal((await preview({ prompt }, {}, async () => Response.json({ signedIn:true, user:{id:'alice'}, apps:{mail:false} }))).status, 403);
  assert.equal((await preview({ prompt, conversationId:stranger.id })).status, 404);
  assert.equal((await preview({ prompt, confirm:true })).status, 400);
  const note = await preview({ prompt:'Read my note titled "acme/atlas".' });
  assert.equal((await note.json()).resolution.status, 'none');
  assert.deepEqual(github.calls, []);

  const found = await preview({ prompt });
  assert.equal(found.status, 200);
  assert.match(found.headers.get('Cache-Control'), /no-store/);
  const { resolution } = await found.json();
  assert.equal(resolution.status, 'found');
  assert.equal(resolution.repository, target);
  assert.deepEqual(github.calls.splice(0), ['/user/repos', '/repos/' + target]);

  const ambiguous = (await (await preview({ prompt:'Inspect my repository.' })).json()).resolution;
  assert.equal(ambiguous.status, 'ambiguous');
  assert.deepEqual(ambiguous.candidates, [target, other]);
  assert.deepEqual(github.calls.splice(0), ['/user/repos']);
  for (const name of ['acme/unavailable', target]) {
    github.allowed = false;
    const missing = (await (await preview({ prompt:'Inspect ' + name })).json()).resolution;
    assert.equal(missing.status, 'missing');
    assert.equal(missing.repository, null);
    assert.deepEqual(missing.requested, []);
    assert.deepEqual(missing.candidates, []);
  }
  assert.equal(await env.ATLAS_DB.prepare('SELECT count(*) FROM atlas_requests').first('count(*)'), 0);
  assert.equal(await env.ATLAS_DB.prepare('SELECT count(*) FROM atlas_coding_runs').first('count(*)'), 0);
});

test('ordinary chat uses only the most recent same-thread repository on a relevant follow-up', async t => {
  const { env, send, github, post } = await fixture(t);
  const thread = await store.createConversation(env, 'alice', { mode:'personal' });
  const resolve = (prompt, properties = {}) => resolveChatWorkspace(env, 'alice', thread, { mode:'developer', send, prompt, ...properties });
  const message = (id, turn) => store.createMessage(env,'alice',thread.id,{ id, prompt:'Previous turn',status:'completed',turn });
  await message('first', { mode:'developer',repository:target });
  assert.deepEqual(await resolve('What about the tests?'), { mode:'developer', repository:target });
  assert.deepEqual(github.calls.splice(0), ['/user/repos','/repos/' + target]);
  assert.deepEqual(await resolve('Explain what a function is.'), { mode:'developer', repository:null });
  assert.deepEqual(github.calls, []);
  await assert.rejects(() => resolve('Inspect my repository.'), { code:'repository_ambiguous', status:409 });
  await assert.rejects(() => resolve('Review acme/unavailable.'), { code:'repository_context_missing', status:404 });
  await message('next', { mode:'personal',repository:null });
  github.calls.length = 0;
  assert.deepEqual(await resolve('What about the tests?'), { mode:'developer', repository:null });
  assert.deepEqual(github.calls, []);

  await connectProvider(env,'alice',{ key:'sk-' + 'fixture'.repeat(8),model:'gpt-6.2-sol' }, { send:async () => Response.json({id:'gpt-6.2-sol'}) });
  const chat = await post('chat',{ prompt:'Inspect my repository.',mode:'developer',requestId:crypto.randomUUID(),conversationId:thread.id });
  assert.equal(chat.status, 409);
  assert.equal((await chat.json()).code, 'repository_ambiguous');
  assert.deepEqual(github.calls, ['/user/repos']);
  assert.equal(await env.ATLAS_DB.prepare('SELECT count(*) FROM atlas_requests').first('count(*)'), 0);
});

test('older clients retain managed repo preparation, and manual attachments keep their live target', async t => {
  const { env, send, github } = await fixture(t);
  const bound = await store.createConversation(env, 'alice', { mode:'developer', repository:target });
  const resolve = (properties = {}) => resolveChatWorkspace(env,'alice',bound,{ send,prompt:'Explain the example.',...properties });
  assert.deepEqual(await resolve(), { mode:'developer',repository:target });
  assert.deepEqual(github.calls, []);
  assert.deepEqual(await resolve({ mode:'developer',context:[{type:'file'}] }), {mode:'developer',repository:target});
  assert.deepEqual(github.calls.splice(0), ['/repos/' + target]);
  assert.deepEqual(await resolve({ mode:'developer',context:[{type:'file'}], prompt:'Do not inspect the repository.' }), {mode:'developer',repository:null});
  assert.deepEqual(github.calls, []);
  github.allowed = false;
  await assert.rejects(() => resolve({mode:'developer',context:[{type:'file'}]}), {code:'github_not_found'});
  await assert.rejects(() => resolve({mode:'personal',repository:target}), {code:'turn_repository_invalid'});
});

test('transitional installs without per-turn repository columns keep generic follow-ups available', async t => {
  const { env, send, github } = await fixture(t);
  const conversation = await store.createConversation(env, 'alice', { mode:'personal' });
  await env.ATLAS_DB.batch(['ALTER TABLE atlas_turns DROP COLUMN turn_mode','ALTER TABLE atlas_turns DROP COLUMN turn_repository','UPDATE atlas_schema SET version=13 WHERE id=1'].map(sql => env.ATLAS_DB.prepare(sql)));
  const result = await resolveChatWorkspace(env,'alice',conversation,{prompt:'What about the tests?',mode:'developer',send});
  assert.deepEqual(result, {mode:'developer',repository:null});
  assert.deepEqual(github.calls, []);
});

test('coding keeps a selected repository for ordinary short requests and blocks an actual conflicting short name', async t => {
  const { env, send, github } = await fixture(t);
  assert.equal(await verifyCodingRepository(env,'alice',target,'Fix login',{send}), target);
  assert.deepEqual(github.calls.splice(0), ['/user/repos','/repos/' + target]);
  await assert.rejects(() => verifyCodingRepository(env,'alice',target,'Fix ledger',{send}), {code:'coding_repository_mismatch'});
  assert.deepEqual(github.calls.splice(0), ['/user/repos']);
  await assert.rejects(() => verifyCodingRepository(env,'alice',target,'Fix the ledger repo',{send}), {code:'coding_repository_mismatch'});
  assert.deepEqual(github.calls, []);
  assert.equal(await env.ATLAS_DB.prepare('SELECT count(*) FROM atlas_requests').first('count(*)'), 0);
});


test('repository discovery reads later pages before declaring a short name unique', async t => {
  const { env, github, preview } = await fixture(t);
  github.pages = [Array.from({length:100},(_,index)=>({full_name:index ? 'acme/filler-'+index : target})),[{full_name:'another/atlas'}]];
  const resolution=(await(await preview({prompt:'Review the Atlas repository',mode:'developer'})).json()).resolution;
  assert.equal(resolution.status,'ambiguous');assert.deepEqual(resolution.candidates,[target,'another/atlas']);
  assert.deepEqual(github.calls,['/user/repos','/user/repos']);
  assert.equal(await env.ATLAS_DB.prepare('SELECT count(*) FROM atlas_requests').first('count(*)'),0);
});

test('a bounded incomplete catalog cannot auto-select a short name or sole visible repository', async t => {
  const { env, github, preview, send } = await fixture(t);
  github.pages=Array.from({length:3},()=>Array.from({length:100},()=>({full_name:target})));
  for(const prompt of ['Review the Atlas repository','Inspect my repository.']){
    github.calls.length=0;
    const resolution=(await(await preview({prompt,mode:'developer'})).json()).resolution;
    assert.equal(resolution.status,'ambiguous');assert.equal(resolution.evidence,'catalog-incomplete');assert.equal(resolution.repository,null);
    assert.deepEqual(github.calls,['/user/repos','/user/repos','/user/repos']);
  }
  const conversation=await store.createConversation(env,'alice',{mode:'personal'});
  await assert.rejects(()=>resolveChatWorkspace(env,'alice',conversation,{prompt:'Review the Atlas repository',mode:'developer',send}),{code:'repository_ambiguous',status:409});
  assert.equal(await env.ATLAS_DB.prepare('SELECT count(*) FROM atlas_requests').first('count(*)'),0);
});

test('pinned, manual and fully qualified repositories outside the bounded catalog remain access verified', async t => {
  const { env, github, send, preview }=await fixture(t);
  github.pages=Array.from({length:3},(_,page)=>Array.from({length:100},(_,index)=>({full_name:'acme/filler-'+(page*100+index)})));
  const bound=await store.createConversation(env,'alice',{mode:'developer',repository:target});
  for(const prompt of ['Inspect the README.','Review the Atlas repository']){
    github.calls.length=0;
    assert.deepEqual(await resolveChatWorkspace(env,'alice',bound,{prompt,mode:'developer',send}),{mode:'developer',repository:target});
    assert.deepEqual(github.calls,['/user/repos','/user/repos','/user/repos','/repos/'+target]);
  }
  for(const body of [{prompt:'Review acme/atlas',mode:'developer'},{prompt:'Inspect my repository.',mode:'developer',repository:target}]){
    github.calls.length=0;const resolution=(await(await preview(body)).json()).resolution;
    assert.equal(resolution.status,'found');assert.equal(resolution.repository,target);
    assert.deepEqual(github.calls,['/user/repos','/user/repos','/user/repos','/repos/'+target]);
  }
  const thread=await store.createConversation(env,'alice',{mode:'personal'});
  await store.createMessage(env,'alice',thread.id,{id:'outside-catalog-context',prompt:'Prior review',status:'completed',turn:{mode:'developer',repository:target}});
  assert.deepEqual(await resolveChatWorkspace(env,'alice',thread,{prompt:'What about the tests?',mode:'developer',send}),{mode:'developer',repository:target});
  assert.equal(await verifyCodingRepository(env,'alice',target,'Fix login',{send}),target,'a manually chosen coding target remains verified despite the catalog cap');
  await assert.rejects(()=>verifyCodingRepository(env,'alice',target,'Fix the ledger repo',{send}),{code:'coding_repository_mismatch'});
  github.allowed=false;
  const missing=(await(await preview({prompt:'Review acme/atlas',mode:'developer'})).json()).resolution;
  assert.equal(missing.status,'missing');assert.deepEqual(missing.candidates,[]);assert.deepEqual(missing.requested,[]);
  github.calls.length=0;assert.deepEqual(await resolveChatWorkspace(env,'alice',bound,{prompt:'Explain the example.',send}),{mode:'developer',repository:target});assert.deepEqual(github.calls,[]);
});
