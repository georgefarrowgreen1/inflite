import test from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import * as store from '../today/src/hive-store.js';
import {runHiveScheduled,runHiveTask,recoverHiveRuns} from '../today/src/hive-scheduler.js';

async function fixture(t,{owner='alice',enabled=true}={}){
  const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',compatibilityDate:'2026-10-01',cf:false,d1Databases:['HIVE_DB']}));
  t.after(()=>mf.dispose());
  const env={HIVE_DB:await mf.getD1Database('HIVE_DB'),HIVE_AUTONOMY:'1'};
  await store.upgradeStorage(env);
  const task=await store.createTask(env,owner,{title:'Briefing',prompt:'Summarize research',mode:'research',interval_minutes:60});
  const now=Date.now();
  if(enabled){await store.updateTask(env,owner,task.id,{enabled:true,confirm:true});await env.HIVE_DB.prepare('UPDATE atlas_schedules SET next_run=? WHERE owner=? AND id=?').bind(now-1000,owner,task.id).run();}
  return {env,task:await store.getTask(env,owner,task.id),now};
}
const answer={status:'completed',answer:'A scheduled answer',sources:[{url:'https://example.org/evidence',title:'Evidence'}]};

test('background work needs its master switch, verifier and owner-aware executor',async()=>{
  let touched=false;const env={HIVE_AUTONOMY:'1',HIVE_DB:{prepare(){touched=true;throw Error();}},OPENAI_API_KEY:'unused-worker-key',HIVE_MODEL:'unused-model'};
  assert.deepEqual(await runHiveScheduled(env,{verifyAdmin:async()=>true}),{ran:0,skipped:0});
  assert.deepEqual(await runHiveScheduled({...env,HIVE_AUTONOMY:'0'},{verifyAdmin:async()=>true,execute:async()=>answer}),{ran:0,skipped:0});
  assert.deepEqual(await runHiveScheduled(env,{execute:async()=>answer}),{ran:0,skipped:0});
  assert.equal(touched,false);
});

test('due runs use owner-scoped execution, real ledger and a stable results conversation',async t=>{
  const {env,task,now}=await fixture(t);let checks=0,executions=0;
  const result=await runHiveScheduled(env,{now,verifyAdmin:async owner=>{assert.equal(owner,'alice');checks++;return true;},execute:async spec=>{
    executions++;assert.equal(spec.owner,'alice');assert.equal(spec.task.conversation_id,task.conversation_id);assert.ok(spec.signal instanceof AbortSignal);
    await spec.beforeDispatch();
    await store.reserveRequest(env,spec.owner,{id:spec.requestId,operation:'schedule',model:'owner-selected-model',conversationId:spec.task.conversation_id});
    await store.markRequestDispatched(env,spec.owner,spec.requestId);
    await store.finishRequest(env,spec.owner,spec.requestId,{status:'completed',inputTokens:10,outputTokens:5,estimatedCostUsd:0.001});
    return {...answer,requestId:spec.requestId};
  }});
  assert.deepEqual(result,{ran:1,skipped:0});assert.equal(executions,1);assert.equal(checks,3);
  const runs=await store.taskRuns(env,'alice',task.id);assert.equal(runs.length,1);assert.equal(runs[0].status,'completed');assert.equal(runs[0].result,answer.answer);assert.deepEqual(runs[0].sources,answer.sources);assert.equal(runs[0].prompt_snapshot,task.prompt);
  const updated=await store.getTask(env,'alice',task.id);assert.equal(updated.lease_id,null);assert.ok(updated.next_run>now);assert.equal(updated.last_status,'completed');
  assert.equal((await store.usageSummary(env,'alice')).totals.requests,1);
});

test('concurrent sweeps claim a due occurrence exactly once',async t=>{
  const {env,task,now}=await fixture(t);let calls=0;
  const options={now,verifyAdmin:async()=>true,execute:async()=>{calls++;await new Promise(resolve=>setTimeout(resolve,30));return answer;}};
  const results=await Promise.all([runHiveScheduled(env,options),runHiveScheduled(env,options),runHiveScheduled(env,options)]);
  assert.equal(calls,1);assert.equal(results.reduce((n,r)=>n+r.ran,0),1);assert.equal((await store.taskRuns(env,'alice',task.id)).length,1);
});

test('current administrator denial creates an explainable skipped run and pauses future work',async t=>{
  const {env,task,now}=await fixture(t);let called=false;
  assert.deepEqual(await runHiveScheduled(env,{now,verifyAdmin:async()=>false,execute:async()=>{called=true;return answer;}}),{ran:0,skipped:1});
  assert.equal(called,false);const runs=await store.taskRuns(env,'alice',task.id);assert.equal(runs[0].status,'skipped');assert.equal(runs[0].error_code,'administrator_unavailable');
  assert.equal((await store.getTask(env,'alice',task.id)).enabled,false);assert.equal((await store.usageSummary(env,'alice')).totals.requests,0);
});

test('temporary account verification failures skip paid work without disabling recurring tasks',async t=>{
  for(const unavailable of [async()=>null,async()=>{throw Error('account temporarily offline');}]){
    await t.test('transient verifier',async tt=>{
      const {env,task,now}=await fixture(tt);let called=false;
      assert.deepEqual(await runHiveScheduled(env,{now,verifyAdmin:unavailable,execute:async()=>{called=true;return answer;}}),{ran:0,skipped:1});
      assert.equal(called,false);
      const run=(await store.taskRuns(env,'alice',task.id))[0];assert.equal(run.error_code,'account_unavailable');assert.equal(run.status,'skipped');
      const saved=await store.getTask(env,'alice',task.id);assert.equal(saved.enabled,true);assert.ok(saved.next_run>now);assert.equal(saved.lease_id,null);
    });
  }
});

test('an account outage immediately before dispatch leaves future occurrences enabled',async t=>{
  const {env,task,now}=await fixture(t);let checks=0,dispatched=false;
  await runHiveScheduled(env,{now,verifyAdmin:async()=>++checks<3?true:null,execute:async spec=>{await spec.beforeDispatch();dispatched=true;return answer;}});
  assert.equal(dispatched,false);assert.equal((await store.taskRuns(env,'alice',task.id))[0].error_code,'account_unavailable');assert.equal((await store.getTask(env,'alice',task.id)).enabled,true);
});

test('revocation and stop during preparation prevent provider dispatch',async t=>{
  for(const reason of ['revoked','stopped']){
    await t.test(reason,async tt=>{
      const {env,task,now}=await fixture(tt);let checks=0,dispatched=false;
      await runHiveScheduled(env,{now,verifyAdmin:async()=>{checks++;return reason==='revoked'?checks<3:true;},execute:async spec=>{
        if(reason==='stopped')await store.stopTasks(env,'alice');
        await spec.beforeDispatch();dispatched=true;return answer;
      }});
      assert.equal(dispatched,false);const run=(await store.taskRuns(env,'alice',task.id))[0];assert.ok(['failed','cancelled'].includes(run.status));assert.equal((await store.usageSummary(env,'alice')).totals.requests,0);
    });
  }
});

test('stopping an in-flight task retains its partial result with cancelled status',async t=>{
  const {env,task,now}=await fixture(t);
  await runHiveScheduled(env,{now,verifyAdmin:async()=>true,execute:async()=>{await store.stopTasks(env,'alice');return {status:'completed',answer:'Partial result',sources:answer.sources};}});
  const run=(await store.taskRuns(env,'alice',task.id))[0];assert.equal(run.status,'cancelled');assert.equal(run.result,'Partial result');assert.equal(run.error_code,'task_stopped');
  assert.equal((await store.getTask(env,'alice',task.id)).next_run,null);
});

test('interrupted leases are recorded as uncertain and never replayed',async t=>{
  const {env,task,now}=await fixture(t),requestId=crypto.randomUUID(),old=now-300000;
  await store.reserveRequest(env,'alice',{id:requestId,operation:'schedule',model:'fixture',conversationId:task.conversation_id});
  await store.markRequestDispatched(env,'alice',requestId);
  await store.createMessage(env,'alice',task.conversation_id,{id:requestId,prompt:task.prompt});
  await env.HIVE_DB.batch([
    env.HIVE_DB.prepare('UPDATE atlas_schedules SET lease_id=?,lease_until=? WHERE owner=? AND id=?').bind(requestId,old+180000,'alice',task.id),
    env.HIVE_DB.prepare("INSERT INTO atlas_schedule_runs(owner,id,task_id,request_id,occurrence_key,scheduled_for,status,started_at) VALUES(?,?,?,?,?,?,'running',?)").bind('alice',requestId,task.id,requestId,'scheduled:'+task.next_run,task.next_run,old)
  ]);
  let calls=0;assert.deepEqual(await runHiveScheduled(env,{now,verifyAdmin:async()=>true,execute:async()=>{calls++;return answer;}}),{ran:0,skipped:0});
  assert.equal(calls,0);const run=(await store.taskRuns(env,'alice',task.id))[0];assert.equal(run.status,'uncertain');assert.equal(run.error_code,'execution_interrupted');
  assert.equal((await store.getRequest(env,'alice',requestId)).status,'uncertain');assert.equal((await store.listMessages(env,'alice',task.conversation_id))[0].status,'uncertain');
  assert.ok((await store.getTask(env,'alice',task.id)).next_run>now);
});

test('explicit manual runs work with background disabled, remain paused and deduplicate retries',async t=>{
  const {env,task,now}=await fixture(t,{enabled:false});env.HIVE_AUTONOMY='0';let calls=0;const requestId=crypto.randomUUID();
  const options={now,requestId,verifyAdmin:async()=>true,execute:async()=>{calls++;return answer;}};
  const result=await runHiveTask(env,'alice',task.id,options);assert.equal(result.status,'completed');assert.equal(result.manual,true);
  const duplicate=await runHiveTask(env,'alice',task.id,options);assert.equal(duplicate.duplicate,true);assert.equal(calls,1);
  const current=await store.getTask(env,'alice',task.id);assert.equal(current.enabled,false);assert.equal(current.next_run,null);
  await assert.rejects(()=>runHiveTask(env,'bob',task.id,options),{code:'not_found'});
  const other=await store.createTask(env,'alice',{prompt:'Another task',mode:'research'});
  await assert.rejects(()=>runHiveTask(env,'alice',other.id,options),{code:'request_id_reused'});
});

test('concurrent manual retries dispatch once and editing a paused task does not cancel its explicit run',async t=>{
  const {env,task,now}=await fixture(t,{enabled:false});let calls=0;const requestId=crypto.randomUUID();
  const options={now,requestId,verifyAdmin:async()=>true,execute:async spec=>{
    calls++;await store.updateTask(env,'alice',task.id,{title:'Renamed during a manual run'});await spec.beforeDispatch();return answer;
  }};
  const results=await Promise.all([runHiveTask(env,'alice',task.id,options),runHiveTask(env,'alice',task.id,options),runHiveTask(env,'alice',task.id,options)]);
  assert.equal(calls,1);assert.equal(results.filter(r=>r.duplicate).length,2);assert.equal((await store.taskRuns(env,'alice',task.id))[0].status,'completed');assert.equal((await store.getTask(env,'alice',task.id)).enabled,false);
});

test('a stop committed while completion is being persisted cannot re-enable the schedule',async t=>{
  const {env,task,now}=await fixture(t),db=env.HIVE_DB;let stopAtCommit=false;
  env.HIVE_DB={prepare:sql=>db.prepare(sql),batch:async statements=>{
    if(stopAtCommit){stopAtCommit=false;await db.prepare('UPDATE atlas_schedules SET enabled=0,next_run=NULL WHERE owner=? AND id=?').bind('alice',task.id).run();}
    return db.batch(statements);
  }};
  await runHiveScheduled(env,{now,verifyAdmin:async()=>true,execute:async()=>{stopAtCommit=true;return answer;}});
  const after=await store.getTask(env,'alice',task.id);assert.equal(after.enabled,false);assert.equal(after.next_run,null);assert.equal(after.lease_id,null);
});

test('Pause All wins over an in-flight edit until a fresh activation is confirmed',async t=>{
  const {env,task}=await fixture(t),db=env.HIVE_DB;
  const racingEnv={...env,HIVE_DB:{prepare:sql=>db.prepare(sql),batch:async statements=>{
    await store.stopTasks(env,'alice');
    return db.batch(statements);
  }}};
  await assert.rejects(()=>store.updateTask(racingEnv,'alice',task.id,{title:'Renamed'}),{code:'task_changed'});
  const paused=await store.getTask(env,'alice',task.id);
  assert.equal(paused.title,task.title);
  assert.equal(paused.enabled,false);
  assert.equal(paused.next_run,null);
  const stopped=()=>db.prepare('SELECT stopped FROM atlas_controls WHERE owner=?').bind('alice').first('stopped');
  assert.equal(await stopped(),1);
  await store.updateTask(env,'alice',task.id,{title:'After pause'});
  assert.equal(await stopped(),1);
  await assert.rejects(()=>store.updateTask(env,'alice',task.id,{enabled:true}),{code:'confirmation_required'});
  await store.updateTask(env,'alice',task.id,{enabled:true,confirm:true});
  assert.equal(await stopped(),0);
});

test('deleting a schedule preserves a lease acquired at the point of deletion',async t=>{
  const {env,task}=await fixture(t),db=env.HIVE_DB;
  const racingEnv={...env,HIVE_DB:{prepare(sql){
    if(!sql.startsWith('DELETE FROM atlas_schedules'))return db.prepare(sql);
    return {bind(...args){
      const statement=db.prepare(sql).bind(...args);
      const execute=async method=>{
        await db.prepare("UPDATE atlas_schedules SET lease_id='active-run' WHERE owner=? AND id=?").bind('alice',task.id).run();
        return statement[method]();
      };
      return {first:()=>execute('first'),run:()=>execute('run')};
    }};
  }}};
  await assert.rejects(()=>store.deleteTask(racingEnv,'alice',task.id),{code:'task_running'});
  assert.equal((await store.getTask(env,'alice',task.id)).lease_id,'active-run');
});

test('manual run revisions advance through a skewed clock and reject a stale schedule edit',async t=>{
  const {env,task}=await fixture(t,{enabled:false}),db=env.HIVE_DB;
  const savedAt=task.updated_at+10000;
  await db.prepare('UPDATE atlas_schedules SET updated_at=? WHERE owner=? AND id=?').bind(savedAt,'alice',task.id).run();
  const racingEnv={...env,HIVE_DB:{prepare:sql=>db.prepare(sql),batch:async statements=>{
    await runHiveTask(env,'alice',task.id,{now:task.updated_at,requestId:crypto.randomUUID(),verifyAdmin:async()=>true,execute:async()=>{
      const claimed=await store.getTask(env,'alice',task.id);
      assert.ok(claimed.updated_at>savedAt);
      await store.updateTask(env,'alice',task.id,{title:'Intervening edit'});
      return answer;
    }});
    return db.batch(statements);
  }}};
  await assert.rejects(()=>store.updateTask(racingEnv,'alice',task.id,{prompt:'Stale edit'}),{code:'task_changed'});
  const saved=await store.getTask(env,'alice',task.id);
  assert.equal(saved.title,'Intervening edit');
  assert.equal(saved.prompt,task.prompt);
  assert.ok(saved.updated_at>=savedAt+3);
});

test('archived and deleted conversations do not dispatch manual or scheduled work',async t=>{
  const {env,task,now}=await fixture(t);
  let calls=0;
  const options={now,verifyAdmin:async()=>true,execute:async()=>{calls++;return answer;}};
  await store.updateConversation(env,'alice',task.conversation_id,{archived:true});
  assert.deepEqual(await runHiveScheduled(env,options),{ran:0,skipped:0});
  await assert.rejects(()=>runHiveTask(env,'alice',task.id,options),{code:'task_conversation_unavailable'});
  await store.updateConversation(env,'alice',task.conversation_id,{archived:false});
  assert.equal((await runHiveScheduled(env,options)).ran,1);
  await store.deleteConversation(env,'alice',task.conversation_id);
  await assert.rejects(()=>store.updateTask(env,'alice',task.id,{enabled:true,confirm:true}),{code:'task_conversation_unavailable'});
  await assert.rejects(()=>runHiveTask(env,'alice',task.id,options),{code:'task_conversation_unavailable'});
  assert.equal(calls,1);
});

test('claiming a run cannot dispatch a prompt or context changed before the lease was acquired',async t=>{
  const {env,task,now}=await fixture(t),db=env.HIVE_DB;
  let edited=false,calls=0;
  const racingEnv={...env,HIVE_DB:{prepare:sql=>db.prepare(sql),batch:async statements=>{
    if(!edited){edited=true;await store.updateTask(env,'alice',task.id,{prompt:'Use only the current notes'});}
    return db.batch(statements);
  }}};
  const options={now,verifyAdmin:async()=>true,execute:async()=>{calls++;return answer;}};
  await assert.rejects(()=>runHiveTask(racingEnv,'alice',task.id,options),{code:'task_changed'});
  assert.equal(calls,0);
  assert.equal((await store.taskRuns(env,'alice',task.id)).length,0);
  assert.equal((await runHiveTask(env,'alice',task.id,options)).status,'completed');
});

test('expired recovery is owner-scoped and respects a lease renewed after its initial scan',async t=>{
  const {env,task,now}=await fixture(t),db=env.HIVE_DB,requestId=crypto.randomUUID();
  await db.batch([
    db.prepare('UPDATE atlas_schedules SET lease_id=?,lease_until=? WHERE owner=? AND id=?').bind(requestId,now-1,'alice',task.id),
    db.prepare("INSERT INTO atlas_schedule_runs(owner,id,task_id,request_id,occurrence_key,status,started_at) VALUES(?,?,?,?,?,'running',?)").bind('alice',requestId,task.id,requestId,'scheduled:'+task.next_run,now-200000)
  ]);
  assert.deepEqual(await recoverHiveRuns(env,{now,owner:'bob'}),{recovered:0});
  let renew=true;
  env.HIVE_DB={prepare:sql=>db.prepare(sql),batch:async statements=>{
    if(renew){renew=false;await db.prepare('UPDATE atlas_schedules SET lease_until=? WHERE owner=? AND id=?').bind(now+180000,'alice',task.id).run();}
    return db.batch(statements);
  }};
  assert.deepEqual(await recoverHiveRuns(env,{now,owner:'alice'}),{recovered:0});assert.equal((await store.taskRuns(env,'alice',task.id))[0].status,'running');assert.equal((await store.getTask(env,'alice',task.id)).lease_id,requestId);
});

test('failed and empty provider results remain failures and do not expose raw errors',async t=>{
  for(const scenario of ['exception','empty'])await t.test(scenario,async tt=>{
    const {env,task,now}=await fixture(tt);
    await runHiveScheduled(env,{now,verifyAdmin:async()=>true,execute:async()=>{if(scenario==='exception')throw Error('private-key-and-upstream-body');return {status:'completed',answer:''};}});
    const runs=await store.taskRuns(env,'alice',task.id);assert.equal(runs[0].status,'failed');assert.equal(runs[0].error_code,scenario==='exception'?'execution_failed':'empty_response');assert.ok(!JSON.stringify(runs).includes('private-key'));
  });
});
