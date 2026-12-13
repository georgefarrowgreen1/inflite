import {onConnectionResume} from '/roof/tasks.js';
import {createSystemClient,operationId} from '/roof/system-client.js';
import {openOfflineStore} from '/roof/offline-store.js';
// Encrypted, acknowledged per-record drafts. An uncertain request keeps its exact
// operation until acknowledged; newer typing follows it at the returned version.
const rejected=p=>p?.state==='failed' && p.status>=400 && p.status<500 && ![408,429].includes(p.status);
export async function createStore(F,kind){
 const client=createSystemClient(F,{prefix:'/api/organise/'}),items=new Map(),pending=new Map(),forms=new Map(),acknowledged=new WeakMap(),listeners=new Set();let local=null,running=false,again=false,serial=Promise.resolve(),sequence=0;
 const pendingBases=new Map(),recordBases=new WeakMap();
 const live=client.live,emit=()=>{if(live())for(const fn of listeners)fn()},clone=v=>structuredClone(v);
 const newerDraft='A newer draft was kept in another tab. Keep this edit open or copy it before reopening the item.';
 try{local=await openOfflineStore(client.owner,{signal:F.signal});for(const v of await local.list('organise-'+kind))pending.set(v.id,{...v,state:v.state==='conflict'||rejected(v)?v.state:'queued'});for(const v of await local.list('organise-form-'+kind))forms.set(v.recordId,v)}catch(_){}
 if(!live()){local?.close();throw new DOMException('Released','AbortError')}
 function project(value){
  if(kind!=='notes')return value;
  if(typeof value.text==='string')value.preview=value.text.slice(0,180);
  if(Array.isArray(value.checklist)){
   value.checkCount=value.checklist.length;
   value.doneCount=value.checklist.filter(item=>item.done).length;
  }
  return value;
 }
 function merge(record){
  if(!record||!/^[a-f0-9]{32}$/.test(record.id)||record.kind!==kind||!Number.isSafeInteger(record.version))return;
  const old=items.get(record.id);if(old&&old.version>record.version)return;
  const {matchPreview,...fields}=record;
  items.set(record.id,{...(old?.version===record.version?old:null),...project(fields)});sequence++;
 }
 function draftBase(id,version){
  if(!pendingBases.has(id))pendingBases.set(id,{version,editors:new Set()});
  return pendingBases.get(id);
 }
 // Only an acknowledgement of this local draft advances the editor's base.
 const withDraftBase=(record,p)=>{if(p&&record.version===p.version)recordBases.set(record,draftBase(record.id,p.version));return record};
 const editBase=record=>recordBases.get(record)||{version:record.version||0};
 const view=id=>{const p=pending.get(id);return p?withDraftBase({...items.get(id),id,kind,...project(clone(p.value)),version:p.version,deleted:p.deleted&&p.state!=='failed'&&p.state!=='conflict',pending:true,state:p.state,error:p.error,unpersisted:!!p.unpersisted,updatedAt:p.updatedAt},p):items.get(id)};
 async function list({q='',cursor=null,range=null,signal}={}){
  const start=sequence;
  const dates=range?{fromDate:range[0],toDate:range[1],...(await import('./model.js')).rangeTimes(range)}:{};
  const result=await client.request('list',{method:'POST',signal,body:{kind,q,cursor,...dates}});
  if(!live()||signal?.aborted)return null;
  for(const record of result.records)merge(record);
  emit();
  const records=result.records.map(record=>{
   const row=view(record.id);
   return q&&record.matchPreview&&row?.version===record.version&&!row.pending?{...row,matchPreview:record.matchPreview}:row;
  });
  return {...result,records,start};
 }
 async function get(id){if(pending.get(id)?.deleted){const row=view(id);if(row.deleted)throw Error('This item is being deleted.');return row}if(forms.has(id)){const f=forms.get(id);return withDraftBase({id,kind,...clone(f.value),version:f.version,formDraft:true},pending.get(id))}if(pending.has(id))return view(id);const r=await client.request('record',{query:{kind,id}});if(live())merge(r.record);return pending.has(id)?view(id):r.record}
 async function persist(v,expected){
  if(!local)throw Error('Private device storage is unavailable. Keep this page open and try again.');
  const journalStamp=operationId();
  if(!await local.put({...v,journalStamp},expected))return false;
  v.journalStamp=journalStamp;
  return true;
 }
 async function replacePending(previous,next){
  if(await persist(next,previous)){
   pending.set(next.id,next);
   return true;
  }
  pending.set(previous.id,{...previous,state:'conflict',error:newerDraft,unpersisted:true});
  return false;
 }
 function commit(fn){const p=serial.catch(()=>{}).then(()=>{if(!live())throw new DOMException('Released','AbortError');return fn()});serial=p;return p}
 async function save(id,value,{version=0,deleted=false,editorBase}={}){
  if(!live())throw new DOMException('Released','AbortError');
  // An acknowledgement may be removing the previous journal entry while typing
  // queues this save. Only inherit the version from that same local operation.
  const previous=pending.get(id)?.operation;
  return commit(async()=>{const old=pending.get(id),base=previous?.version===version?acknowledged.get(previous):null,p={...old,id,kind:'organise-'+kind,version:old?.version??base??version,value:clone(value),deleted,revision:(old?.revision||0)+1,updatedAt:Date.now(),state:old?.state==='conflict'?'conflict':'queued',error:old?.state==='conflict'?old.error:'',operation:old?.operation||null,unpersisted:false};
   if(rejected(old))p.operation=null;
   if(!await persist(p,old??null)){
    pending.set(id,{...p,state:'conflict',error:newerDraft,unpersisted:true});emit();throw Error(newerDraft);
   }
   if(live()){
    const draft=draftBase(id,p.version);
    if(editorBase&&draft!==editorBase)draft.editors.add(editorBase);
    pending.set(id,p);sequence++;emit();queueMicrotask(pump);
   }return view(id);
  });
 }
 async function pump(){
  if(!live()||navigator.onLine===false)return;
  if(running){again=true;return}
  running=true;again=false;
  try{for(const [id] of pending){while(live()&&navigator.onLine!==false){let p=pending.get(id);if(!p||p.state!=='queued')break;
   try{
    const op=await commit(async()=>{
     p=pending.get(id);
     if(!p||p.state!=='queued')return null;
     if(!p.operation){
      const next={...p,operation:{operationId:operationId(),version:p.version,value:clone(p.value),deleted:p.deleted,revision:p.revision}};
      if(!await replacePending(p,next))return null;
      p=next;
     }
     p.state='saving';emit();
     return p.operation;
    });
    if(!op)break;
    const r=await client.request('record',{method:'PUT',body:{kind,id,version:op.version,operationId:op.operationId,value:op.value,deleted:op.deleted}});
    await commit(async()=>{
     if(!live())return;
     merge(r.record);acknowledged.set(op,r.record.version);
     const draft=draftBase(id,op.version);
     draft.version=r.record.version;
     for(const editorBase of draft.editors)editorBase.version=draft.version;
     const form=forms.get(id);
     if(op.deleted&&form){
      await local.remove(form.id,form);forms.delete(id);
     }else if(form&&form.version===op.version){
      const next={...form,version:r.record.version};
      if(await persist(next,form))forms.set(id,next);
     }
     window.dispatchEvent(new CustomEvent('inflite:organise-change',{detail:{owner:client.owner,kind}}));
     const current=pending.get(id);
     if(!current)return;
     if(current.revision===op.revision){
      await local.remove(id,current);pending.delete(id);pendingBases.delete(id);
     }else{
      await replacePending(current,{...current,version:r.record.version,operation:null,state:'queued',error:''});
     }
     emit();
    });
   }catch(error){
    if(!live())break;
    const retryLatest=await commit(async()=>{
     const current=pending.get(id);if(!current)return false;
     // A definitive validation rejection cannot have committed. A correction
     // typed while that request ran gets its own operation at the same version.
     if([400,422].includes(error.status)&&current.operation&&current.revision>current.operation.revision){
      const replaced=await replacePending(current,{...current,operation:null,state:'queued',error:''});
      emit();return replaced;
     }
     const next={...current,state:[409,410].includes(error.status)?'conflict':'failed',status:error.status||0,error:error.message||'Retry when connected.'};
     await replacePending(current,next);emit();return false;
    }).catch(()=>false);
    if(!retryLatest)break;
   }
  }}}finally{running=false;emit();if(again)queueMicrotask(pump)}
 }
 async function retry(id){await commit(async()=>{const p=pending.get(id);if(!p||p.state==='conflict')return;await replacePending(p,{...p,state:'queued',error:''});emit()});pump()}
 async function discard(id,held){await commit(async()=>{
  const row=pending.get(id);
  if(held&&(!held.current()||row!==held.row||forms.get(id)!==held.form))return;
  if(row?.state==='saving')throw Error('Wait for the current save.');
  if(row)await local?.remove(id,row);
  const form=forms.get(id);if(form){await local?.remove(form.id,form);forms.delete(id)}
  pending.delete(id);pendingBases.delete(id);emit();
 })}
 async function copy(id,value,current){
  const held={row:pending.get(id),form:forms.get(id),current},fresh=operationId(),suffix=' (copy)';
  const title=value.title.length+suffix.length<=160?value.title+suffix:value.title;
  await save(fresh,{...value,title},{version:0});
  await discard(id,held);
  return fresh;
 }
 const online=()=>{for(const p of pending.values())if(p.state==='failed'&&!rejected(p))retry(p.id).catch(()=>{});pump()};onConnectionResume(F.signal,online);
 F.signal.addEventListener('abort',()=>{local?.close();items.clear();pending.clear();pendingBases.clear();forms.clear();listeners.clear()},{once:true});queueMicrotask(pump);
 async function keepForm(id,value,version){
  return commit(async()=>{
   const v={id:'form:'+id,recordId:id,kind:'organise-form-'+kind,value:clone(value),version,updatedAt:Date.now()};
   if(!await persist(v,forms.get(id)??null))throw Error(newerDraft);
   forms.set(id,v);emit();
  });
 }
 async function dropForm(id){return commit(async()=>{const row=forms.get(id);if(row)await local?.remove('form:'+id,row);forms.delete(id);emit()})}
 const unpersisted=()=>[...pending.values()].filter(row=>row.unpersisted).length;
 async function flush(){
  try{await serial}catch(error){if(!unpersisted())throw error}
  return{lost:unpersisted()};
 }
 return{list,get,save,retry,discard,copy,view,editBase,keepForm,dropForm,localForms:()=>[...forms.values()].filter(v=>!pending.get(v.recordId)?.deleted).map(v=>({id:v.recordId,kind,...clone(v.value),version:v.version,formDraft:true,updatedAt:v.updatedAt})),ready:()=>!!local,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},pending:()=>[...pending.keys()].map(view),snapshot:()=>[...new Set([...items.keys(),...pending.keys()])].map(view).filter(v=>!v.deleted),busy:()=>running||unpersisted()>0,flush,remote:async id=>(await client.request('record',{query:{kind,id}})).record};
}
