import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { hive } from '../today/src/hive.js';
import { handleProjectBriefs } from '../today/src/hive-project-briefs.js';
import { listProjectSources, projectReferences, resolveProjectSource } from '../today/src/hive-project-sources.js';
import { upgradeStorage, createConversation } from '../today/src/hive-store.js';
import { createMessage, finishMessage } from './helpers/hive-history.mjs';

const origin = 'https://inflite.ai', base = '/project-briefs', noteId = 'a'.repeat(32), note = { kind: 'notes', id: noteId };
const cookie = '__Secure-account=' + 'a'.repeat(32);
const request = (path, method = 'GET', body, headers = {}) => new Request(origin + '/hive/api' + path, {
  method, headers: { Cookie: cookie, 'Content-Type': 'application/json', 'X-Inflite': '1', Origin: origin, ...headers },
  ...(body && { body: JSON.stringify(body) }),
});
async function fixture(t) {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default {fetch(){return new Response("fixture")}}', compatibilityDate: '2026-10-01', cf: false, d1Databases: ['HIVE_DB'] }));
  t.after(() => mf.dispose());
  const env = { HIVE_DB: await mf.getD1Database('HIVE_DB') };
  await upgradeStorage(env);
  return env;
}
function api(env, owner, account, path, method, body, now) {
  const req = request(path, method, body), url = new URL(req.url);
  return handleProjectBriefs({ env, owner, account, path: base + url.pathname.split(base)[1], method, request: req, url, now, input: r => r.json() });
}

test('selected projects isolate owners, capture real weekly changes, redact revoked sources, purge unlinked history and reject stale edits', async t => {
  const env = await fixture(t), start = Date.UTC(2026, 10, 1), week = 7 * 86400000;
  let text = 'First budget: 350.', updated = start, revoked = false;
  const calls = [];
  const account = async (_env, _request, opts) => {
    assert.equal(opts.headers['X-Inflite-Owner'], 'alice');
    calls.push(opts.path);
    if (revoked) return Response.json({}, { status: 403 });
    assert.equal(opts.path, 'today/organise/record');
    assert.equal(opts.query.get('id'), note.id);
    return Response.json({ record: { ...note, title: 'Budget', updatedAt: updated, text } });
  };
  const own = await createConversation(env, 'alice', { title: 'New launch' });
  const foreign = await createConversation(env, 'other', { title: 'Confidential' });
  const turn = crypto.randomUUID();
  await createMessage(env, 'alice', own.id, { id: turn, prompt: 'I will send the plan on Friday.' });
  await finishMessage(env, 'alice', turn, { answer: 'I will send an unapproved message.', status: 'completed' });
  const selected = [{ kind: 'hive', id: own.id }, note];
  const analyze = await api(env, 'alice', account, base + '/analyze', 'POST', { sources: selected, confirm: true });
  assert.deepEqual(analyze.commitments.map(c=>c.owner), ['You']);
  assert.equal(analyze.commitments[0].evidence.url, '/hive/#conversations=' + own.id);
  await assert.rejects(api(env, 'alice', account, base + '/analyze', 'POST', { sources: selected, confirm: false }), e => e.code === 'source_consent_required');
  await assert.rejects(api(env, 'alice', account, base + '/analyze', 'POST', { sources: [{kind:'hive',id:foreign.id}], confirm:true }), e=>e.status===404);
  const c = { title: 'Launch project', sources: selected, confirm: true };
  const { brief: initial } = await api(env, 'alice', account, base, 'POST', c, start);
  assert.equal(initial.week.baselineAt, null);
  assert.equal(initial.sources[1].url, '/notes/#item=' + noteId);
  const path = base + '/' + initial.id;
  assert.deepEqual((await api(env,'other',account,base,'GET')).briefs, []);
  await assert.rejects(api(env,'other',account,path,'GET'), e => e.status === 404);
  text = 'Revised budget: 425.'; updated = start + week;
  const { brief: refreshed } = await api(env,'alice',account,path+'/refresh','POST',{expectedRevision:1},updated);
  assert.equal(refreshed.revision,2);
  assert.equal(refreshed.week.baselineAt,start);
  assert.deepEqual(refreshed.week.changes.map(c=>[c.kind,c.type,c.previousSummary,c.summary]),[['notes','changed','First budget: 350.',text]]);
  await assert.rejects(api(env,'alice',account,path,'PUT',{...c,expectedRevision:1}), e => e.status === 409);
  revoked = true;
  const blocked = await api(env,'alice',account,path,'GET',undefined,updated);
  assert.equal(blocked.brief.sources[1].unavailable, true);
  assert.equal(blocked.brief.sources[1].title, 'Unavailable source');
  for (const value of ['Budget', 'First budget: 350.', 'Revised budget: 425.']) {
    assert.ok(!JSON.stringify(blocked).includes(value));
  }
  calls.length = 0;
  const trimmed = await api(env,'alice',account,path,'PUT',{...c,sources:[selected[0]],expectedRevision:2},updated+60000);
  assert.equal(calls.length,0);
  assert.doesNotMatch(JSON.stringify(trimmed), /Budget|budget|Unavailable source/);
  const persisted = await env.HIVE_DB.prepare('SELECT * FROM atlas_project_briefs WHERE id=?').bind(initial.id).first();
  assert.doesNotMatch(JSON.stringify(persisted), /Budget|budget|350\.|425\.|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/);
  assert.deepEqual(await api(env,'alice',account,path,'DELETE',{expectedRevision:3}), {deleted:true});
  await assert.rejects(api(env,'alice',account,path,'GET'), e=>e.status===404);
});

test('source discovery projects only titles and links, and Mail verifies the authenticated owner before fetching any selected text', async () => {
  const env = {}, req = request(base+'/sources'), calls = [], options = {request:req};
  options.account = async (_env,_req,opts)=>{
    assert.deepEqual(JSON.parse(opts.body), {kind:'notes',q:'budget',limit:30,projection:'reference'});
    return Response.json({records:[{...note,title:'Budget',preview:'private body',updatedAt:1}]});
  };
  const notes = await listProjectSources(env,'alice','notes','budget',options);
  assert.deepEqual(Object.keys(notes[0]), ['kind','id','title','url','updatedAt']);
  let owner = 'wrong';
  options.send = async (address, init)=>{
    const url=new URL(address); calls.push(url.pathname);
    if(url.pathname==='/api/session') return Response.json({access:'ok',user:{id:owner}});
    if (url.pathname === '/api/threads/search') {
      assert.equal(url.search, ''); assert.equal(init.method, 'POST');
      assert.equal(init.headers.get('X-Inflite'), '1');
      assert.deepEqual(JSON.parse(init.body), {q:'trip',limit:30,projection:'reference'});
      return Response.json({projection:'reference',threads:[{id:'thread',date:24,subject:'Trip'}]});
    }
    if (url.pathname === '/api/threads') {
      assert.equal(url.searchParams.has('q'),false);
      assert.equal(url.searchParams.get('projection'), 'reference');
      return Response.json({projection:'reference',threads:[{id:'sent',date:50,subject:'A sent message'}]});
    }
    const message=(id,folder,date)=>({id,threadId:'thread',folder,date,from:{name:'Alex'},text:id==='first'?'Can you send the ticket?':'I will send it on Friday.'});
    const messages=[message('second','sent',24),message('first','inbox',23)];
    if(url.pathname==='/api/threads/thread') return Response.json({id:'thread',subject:'Trip',messages});
    if(url.pathname.startsWith('/api/messages/')) return Response.json(messages.find(m=>url.pathname.endsWith('/'+m.id)));
    assert.fail(url.pathname);
  };
  await assert.rejects(listProjectSources(env,'alice','mail','trip',{...options}), e=>e.code==='session_changed');
  assert.deepEqual(calls,['/api/session']);
  calls.length=0; owner='alice';
  assert.deepEqual((await listProjectSources(env,'alice','mail','trip',{...options}))[0],{kind:'mail',id:'thread',title:'Trip',updatedAt:24,url:'/mail/#thread=thread'});
  assert.deepEqual(calls,['/api/session','/api/threads/search']);
  assert.deepEqual((await listProjectSources(env,'alice','mail','',{...options})).map(row=>row.id), ['sent']);
  const selected = await resolveProjectSource(env,'alice',{kind:'mail',id:'thread'},options);
  assert.deepEqual(selected.entries.map(e=>[e.messageId,e.speaker,e.role,e.url]),[
    ['first','Alex','other','/mail/#thread=thread'],['second','You','self','/mail/#thread=thread']
  ]);
  assert.equal(selected.truncated,false);
  assert.throws(()=>projectReferences([{kind:'__proto__',id:'thread'}]),e=>e.code==='source_invalid');
  assert.throws(()=>projectReferences([note,note]),e=>e.code==='sources_invalid');
  assert.throws(()=>projectReferences([{kind:'mail',id:'../../../api/session'}]),e=>e.code==='source_invalid');
});

test('normal Hive routes require admin, an owner marker, and same-origin writes before reading private sources', async t=>{
  const env=await fixture(t);
  let admin=false, queries=0;
  const account=async(_env,_req,opts)=>{
    if(opts.path==='today/me')return Response.json({signedIn:true,user:{id:'alice'},apps:{mail:admin}});
    queries++;
    if (opts.path === 'today/organise/list') {
      assert.equal(opts.query, undefined);
      assert.equal(JSON.parse(opts.body).q, 'private source query');
      return Response.json({records:[{...note,title:'Private',text:'Do not include body'}]});
    }
    return Response.json({record:{...note,title:'Private',text:'Please send the cost budget.',updatedAt:12}});
  };
  const call=(path,method,body,headers)=>hive(request(path,method,body,headers),env,{account});
  const body={sources:[note],confirm:true,draft:'The cost budget is £30.'};
  assert.equal((await call(base+'/reply','POST',body)).status,403);
  admin=true;
  const marker=(await call('/session','GET')).headers.get('X-Hive-Owner');
  assert.ok(marker);
  assert.equal((await call(base+'/reply','POST',body)).status,409);
  assert.equal((await call(base+'/reply','POST',body,{'X-Hive-Owner':marker,Origin:'https://evil.example'})).status,403);
  assert.equal(queries,0);
  const response=await call(base+'/reply','POST',body,{'X-Hive-Owner':marker});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.coverage.length,1);
  assert.match(result.coverage[0].evidence.url,/^\/notes\/#item=/);
  assert.equal(queries,1);
  const getSearch=await call(base+'/sources?kind=notes&q=private','GET',undefined,{'X-Hive-Owner':marker});
  assert.equal(getSearch.status,400);
  assert.equal(queries,1);
  const postSearch=await call(base+'/sources/search','POST',{kind:'notes',q:'private source query'},{'X-Hive-Owner':marker});
  assert.equal(postSearch.status,200);
  assert.doesNotMatch(await postSearch.text(),/Do not include|private source query/);
  assert.equal(queries,2);
  assert.equal((await env.HIVE_DB.prepare('SELECT count(*) n FROM atlas_project_briefs').first()).n,0);
});
