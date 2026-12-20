import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import * as store from '../today/src/hive-store.js';
import {createMessage,finishMessage,seedBrief} from './helpers/hive-history.mjs';

async function fixture(t,{upgrade=true}={}){
  const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',compatibilityDate:'2026-10-01',cf:false,d1Databases:['HIVE_DB']}));
  t.after(()=>mf.dispose());
  const env={HIVE_DB:await mf.getD1Database('HIVE_DB')};
  if(upgrade)await store.upgradeStorage(env);
  return env;
}
const id=()=>crypto.randomUUID();
async function addMessage(env,owner,conversationId,{answer='A sourced answer',sources=[]}={}){
  const messageId=id();await createMessage(env,owner,conversationId,{id:messageId,prompt:'A question'});
  await finishMessage(env,owner,messageId,{answer,status:'completed',sources});
  return {id:messageId,answer,sources};
}
const messages=async(env,owner,conversationId)=>(await store.getMessagePage(env,owner,conversationId)).messages;

test('real D1 migration creates fresh storage and matches the checked-in migrations',async t=>{
  const sql=(await Promise.all(Array.from({length:store.SCHEMA_VERSION},(_,i)=>readFile(new URL('../hive/migrations/'+String(i+1).padStart(4,'0')+'.sql',import.meta.url),'utf8')))).join('\n');
  assert.equal(store.SCHEMA_SQL,sql);
  const env=await fixture(t,{upgrade:false});assert.equal((await store.storageStatus(env)).ready,false);
  assert.deepEqual(await store.upgradeStorage(env),{ready:true,schemaVersion:store.SCHEMA_VERSION,requiredVersion:store.SCHEMA_VERSION});
  assert.deepEqual(await store.upgradeStorage(env),{ready:true,schemaVersion:store.SCHEMA_VERSION,requiredVersion:store.SCHEMA_VERSION});
  assert.equal((await store.storageStatus({})).code,'storage_missing');
});

test('legacy import is idempotent, leaves original records intact and never reactivates old schedules',async t=>{
  const env=await fixture(t,{upgrade:false}),db=env.HIVE_DB;
  const old=(await Promise.all(Array.from({length:5},(_,i)=>readFile(new URL('../hive/migrations/'+String(i+1).padStart(4,'0')+'.sql',import.meta.url),'utf8')))).join('\n');
  await db.batch(old.split(';').map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
  await db.batch([
    db.prepare("INSERT INTO atlas_messages(owner,mode,prompt,answer,created_at) VALUES('alice','research','Old question','Old answer',100)"),
    db.prepare("INSERT INTO atlas_messages(owner,mode,prompt,answer,created_at) VALUES('bob','research','Another owner question','Another owner answer',100)"),
    db.prepare("INSERT INTO atlas_tasks(id,owner,prompt,interval_minutes,enabled,next_run,created_at) VALUES('old-task','alice','Old task',60,1,200,100)"),
    db.prepare("INSERT INTO atlas_controls(owner,stopped) VALUES('alice',0)"),
    db.prepare("INSERT INTO atlas_task_runs(id,task_id,owner,started_at,status) VALUES('old-run','old-task','alice',150,'running')")
  ]);
  await store.upgradeStorage(env);await store.upgradeStorage(env);
  const conversations=await store.listConversations(env,'alice');assert.equal(conversations.length,2);
  const imported=conversations.find(c=>c.title==='Imported research history');
  assert.equal((await messages(env,'alice',imported.id)).length,1);
  const task=await db.prepare("SELECT enabled,next_run FROM atlas_schedules WHERE owner='alice' AND id='old-task'").first();assert.equal(task.enabled,0);assert.equal(task.next_run,null);
  assert.equal((await db.prepare("SELECT status FROM atlas_schedule_runs WHERE owner='alice' AND task_id='old-task'").first()).status,'uncertain');
  assert.equal((await db.prepare('SELECT enabled FROM atlas_tasks WHERE id=?').bind('old-task').first()).enabled,1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS count FROM atlas_messages WHERE owner='alice'").first()).count,1);
  await store.deleteConversation(env,'alice',imported.id);await store.upgradeStorage(env);
  assert.equal(await store.getConversation(env,'alice',imported.id),null);
  assert.equal((await db.prepare("SELECT COUNT(*) AS count FROM atlas_messages WHERE owner='alice'").first()).count,0);
  assert.equal((await db.prepare("SELECT COUNT(*) AS count FROM atlas_messages WHERE owner='bob'").first()).count,1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS count FROM atlas_imports WHERE owner='alice' AND kind='message'").first()).count,1);
});

test('conversations isolate owners and threads, keep saved citations and briefs readable, and delete owned data',async t=>{
  const env=await fixture(t),db=env.HIVE_DB,a=await store.createConversation(env,'alice',{title:'Research A',mode:'research'}),b=await store.createConversation(env,'alice',{title:'Research B',mode:'research'});
  const msg=await addMessage(env,'alice',a.id,{sources:[{url:'https://example.org/source',title:'Evidence',start_index:0,end_index:3}]});
  assert.equal((await messages(env,'alice',b.id)).length,0);
  assert.equal(await store.getConversation(env,'bob',a.id),null);
  await assert.rejects(()=>store.getMessagePage(env,'bob',a.id),{code:'not_found'});
  await assert.rejects(()=>store.createConversation(env,'alice',{mode:'research',repository:'owner/project'}),{code:'invalid_repository'});
  await assert.rejects(()=>store.updateConversation(env,'alice',a.id,{mode:'developer'}),{code:'conversation_context_fixed'});
  assert.deepEqual((await messages(env,'alice',a.id))[0].sources,msg.sources);
  const briefId=await seedBrief(env,'alice',a.id,msg.id,{title:'Saved research'});
  assert.equal((await store.getBrief(env,'alice',briefId)).answer,msg.answer);
  assert.deepEqual((await store.getBrief(env,'alice',briefId)).sources,msg.sources);
  assert.deepEqual((await store.listBriefs(env,'alice')).map(brief=>brief.id),[briefId]);
  assert.equal(await store.getBrief(env,'bob',briefId),null);
  await assert.rejects(()=>store.deleteBrief(env,'bob',briefId),{code:'not_found'});
  await store.updateConversation(env,'alice',a.id,{title:'Renamed',archived:true});
  assert.equal((await store.listConversations(env,'alice')).length,1);
  assert.equal((await store.listConversations(env,'alice',{archived:true}))[0].title,'Renamed');
  // A schedule saved by an earlier release references the conversation without a cascade.
  await db.prepare("INSERT INTO atlas_schedules(owner,id,conversation_id,title,prompt,schedule_kind,interval_minutes,created_at,updated_at) VALUES('alice','old-schedule',?,'Old','Old prompt','interval',60,1,1)").bind(a.id).run();
  assert.deepEqual(await store.deleteConversation(env,'alice',a.id),{deleted:true});
  assert.equal(await store.getConversation(env,'alice',a.id),null);
  assert.equal(await store.getBrief(env,'alice',briefId),null);
  assert.equal((await db.prepare("SELECT COUNT(*) AS count FROM atlas_turns WHERE owner='alice' AND conversation_id=?").bind(a.id).first()).count,0);
  assert.equal((await store.listConversations(env,'alice')).length,1);
  const other=await addMessage(env,'alice',b.id),otherBrief=await seedBrief(env,'alice',b.id,other.id);
  assert.deepEqual(await store.deleteBrief(env,'alice',otherBrief),{deleted:true});
  assert.equal((await messages(env,'alice',b.id)).length,1);
});

test('concurrent conversation edits preserve both archive state and title',async t=>{
  const env=await fixture(t);
  const thread=await store.createConversation(env,'alice',{});
  await Promise.all([
    store.updateConversation(env,'alice',thread.id,{archived:true}),
    store.updateConversation(env,'alice',thread.id,{title:'Renamed'})
  ]);
  const saved=await store.getConversation(env,'alice',thread.id);
  assert.equal(saved.archived,true);
  assert.equal(saved.title,'Renamed');
});

test('history pagination and exports preserve every turn past 1000 without crossing conversations',async t=>{
  const env=await fixture(t),c=await store.createConversation(env,'alice',{mode:'research'}),other=await store.createConversation(env,'alice',{mode:'research'}),db=env.HIVE_DB;
  await db.prepare("WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<1205) INSERT INTO atlas_turns(owner,id,conversation_id,prompt,answer,status,created_at,updated_at) SELECT 'alice','turn-'||printf('%05d',x),?,'Question '||x,'Answer '||x,'completed',CAST(x/3 AS INTEGER),CAST(x/3 AS INTEGER) FROM n").bind(c.id).run();
  const foreign=await addMessage(env,'alice',other.id);
  await assert.rejects(()=>store.getMessagePage(env,'alice',c.id,{beforeId:foreign.id}),{code:'not_found'});
  await assert.rejects(()=>store.getMessagePage(env,'bob',c.id),{code:'not_found'});
  const latest=await store.getMessagePage(env,'alice',c.id,{limit:400});assert.equal(latest.messages.length,400);assert.equal(latest.hasMore,true);assert.equal(latest.messages[399].id,'turn-01205');
  const middle=await store.getMessagePage(env,'alice',c.id,{limit:400,beforeId:latest.nextBeforeId}),oldest=await store.getMessagePage(env,'alice',c.id,{limit:400,beforeId:middle.nextBeforeId}),first=await store.getMessagePage(env,'alice',c.id,{limit:400,beforeId:oldest.nextBeforeId});
  assert.equal(first.messages.length,5);assert.equal(first.hasMore,false);assert.equal(first.nextBeforeId,null);
  assert.equal(new Set([...latest.messages,...middle.messages,...oldest.messages,...first.messages].map(m=>m.id)).size,1205);
  const exported=[];
  for await(const message of store.iterateMessages(env,'alice',c.id,{pageSize:137}))exported.push(message);
  assert.equal(exported.length,1205);assert.equal(exported[0].id,'turn-00001');assert.equal(exported[1204].answer,'Answer 1205');
});

test('compact history reaches all conversations with tied dates and isolates owners and archives',async t=>{
  const env=await fixture(t),db=env.HIVE_DB;
  await db.prepare("WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<500) INSERT INTO atlas_conversations(owner,id,title,mode,summary,created_at,updated_at) SELECT 'alice',printf('item-%03d',x),'Plan','research','Private summary',1,2 FROM n").run();
  await store.createConversation(env,'bob',{title:'Other owner'});
  await store.updateConversation(env,'alice','item-500',{archived:true});
  let cursor=null;const conversations=[];
  do {
    const page=await store.listConversationIndex(env,'alice',{before:cursor});
    assert.ok(page.conversations.length<=200);
    conversations.push(...page.conversations);cursor=page.nextCursor;
  }while(cursor);
  assert.equal(conversations.length,499);
  assert.equal(new Set(conversations.map(c=>c.id)).size,499);
  assert.equal(conversations.at(-1).id,'item-499');
  assert.equal('summary' in conversations[0],false);
  assert.equal((await store.listConversationIndex(env,'alice',{archived:true})).conversations[0].id,'item-500');
  await db.prepare("UPDATE atlas_conversations SET title='ÉTAPE',mode='fitness' WHERE owner='alice' AND id='item-499'").run();
  assert.deepEqual((await store.listConversationIndex(env,'alice',{query:'cycling étape'})).conversations.map(c=>c.id),['item-499']);
  await assert.rejects(()=>store.listConversationIndex(env,'alice',{before:'invalid'}),{code:'invalid_cursor'});
  await assert.rejects(()=>store.createConversation(env,'alice',{title:'One too many'}),{code:'conversation_limit'});
});

test('history reads settle turns an earlier release left running without touching fresh records or other owners',async t=>{
  const env=await fixture(t),db=env.HIVE_DB,a=await store.createConversation(env,'alice',{mode:'research'}),b=await store.createConversation(env,'bob',{mode:'research'}),now=Date.now(),old=now-601000;
  const pending=id(),dispatched=id(),recent=id(),settled=id(),otherOwner=id();
  for(const [owner,conversationId,requestId,dispatch,stale] of [['alice',a.id,pending,false,true],['alice',a.id,dispatched,true,true],['alice',a.id,recent,true,false],['alice',a.id,settled,true,true],['bob',b.id,otherOwner,true,true]]){
    const at=stale?old:now,status=requestId===settled?'completed':dispatch?'running':'pending';
    await db.prepare("INSERT INTO atlas_requests(owner,id,conversation_id,operation,model,day,status,dispatched,created_at) VALUES(?,?,?,'chat','fixture','2026-01-01',?,?,?)").bind(owner,requestId,conversationId,status,Number(dispatch),at).run();
    await createMessage(env,owner,conversationId,{id:requestId,prompt:'Fixture interrupted request',createdAt:at});
    if(stale&&dispatch)await db.prepare('UPDATE atlas_turns SET answer=? WHERE owner=? AND id=?').bind('Retained partial answer',owner,requestId).run();
  }
  const request=async(owner,requestId)=>(await db.prepare('SELECT status FROM atlas_requests WHERE owner=? AND id=?').bind(owner,requestId).first()).status;
  const page=await store.getMessagePage(env,'alice',a.id),byId=new Map(page.messages.map(m=>[m.id,m]));
  assert.equal(byId.get(pending).status,'failed');assert.equal(await request('alice',pending),'failed');
  assert.equal(byId.get(dispatched).status,'uncertain');assert.equal(byId.get(dispatched).answer,'Retained partial answer');assert.equal(await request('alice',dispatched),'uncertain');
  assert.equal(byId.get(settled).status,'uncertain');assert.equal(await request('alice',settled),'completed');
  assert.equal(byId.get(recent).status,'running');assert.equal(await request('alice',recent),'running');
  assert.equal(await request('bob',otherOwner),'running');assert.equal((await db.prepare('SELECT status FROM atlas_turns WHERE owner=? AND id=?').bind('bob',otherOwner).first()).status,'running');
  assert.deepEqual(await store.recoverStaleRequests(env,'alice',{now}),{messagesRecovered:0,requestsRecovered:0});
  const exported=[];for await(const message of store.iterateMessages(env,'bob',b.id))exported.push(message);
  assert.equal(exported[0].status,'uncertain');
});

test('the store no longer carries the Web request ledger, settings, tasks or message writes',()=>{
  for(const name of ['createMessage','finishMessage','listMessages','getMessage','setConversationSummary','createBrief','getSettings','saveSettings','reserveRequest','markRequestDispatched','extendRequestReservation','finishRequest','cancelRequest','getRequest','usageSummary','getProviderHealth','recordProviderHealth','nextTaskRun','listTasks','getTask','createTask','updateTask','stopTasks','taskRuns','deleteTask','validTimeZone','workspaceMode'])
    assert.equal(name in store,false,name);
});
