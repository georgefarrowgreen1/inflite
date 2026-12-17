import { openOfflineStore } from "./roof/offline-store.js";
import { createSystemClient } from "./roof/system-client.js";
import { UNITS, CONTRACT } from "./settings-index.js";

const sessions = new WeakMap();
const domains = Object.keys(UNITS);
const event = "inflite:settings-change";
export const pendingKey = owner => "ifl:settings-pending:"+owner;
const stamp = record => record?.journalStamp ? {journalStamp:record.journalStamp} : null;
const conflict = () => Object.assign(Error("Settings changed elsewhere. Check the current values before trying again."),{status:409});
export function validated(app,owner,value) {
  if (value?.id!==owner || value?.app!==app || value?.contract!==CONTRACT ||
      !Number.isSafeInteger(value.revision) || value.revision<0 || !value.options || !value.overrides ||
      !Object.hasOwn(UNITS,app)) return false;
  for (const [key,[,allowed]] of Object.entries(UNITS[app])) {
    const selected=value.overrides[key]??value.defaults?.[key];
    if (!Object.hasOwn(allowed,value.defaults?.[key]) || !Object.hasOwn(allowed,selected) || selected!==value.values?.[key]) return false;
  }
  return app==="weather" ? typeof value.options.tune==="boolean" :
    typeof value.options.ask==="boolean" && ["tap","always"].includes(value.options.maps);
}
export function settingsService(frame) {
  if (!sessions.has(frame)) sessions.set(frame,createService(frame));
  return sessions.get(frame);
}

function createService(frame) {
  const client=createSystemClient(frame,{prefix:"/account/api/account/settings/",responseLimit:8192});
  const {owner,live}=client, signal=frame.signal;
  const reads=new Map(),cache=new Map(),writes=new Set(),health=new Map(),pending=new Map();
  let store,opening,syncing;
  const check=app=>{
    if(!domains.includes(app)||!live()||!frame.session.apps?.[app]) throw new DOMException("Settings closed","AbortError");
  };
  function notify(app,local=false,confirmed=false) {
    // A queued change or a discard is a UI update only. Never make mounted
    // apps pull private records for a preference that hasn't been saved.
    window.dispatchEvent(new CustomEvent(confirmed?event:"inflite:settings-status",{detail:{app,owner}}));
    if (local) {
      // Publish only a topic and a nonce, never values, drafts or profile data.
      try {localStorage.setItem("ifl:changed:"+owner,JSON.stringify([app,crypto.randomUUID()]));}catch{}
    }
  }
  window.addEventListener("storage",e=>{
    if(!live()||e.key!=="ifl:changed:"+owner)return;
    try{const [app]=JSON.parse(e.newValue);if(domains.includes(app)){reads.delete(app);cache.delete(app);notify(app,false,true)}}catch{}
  },{signal});
  async function read(app,fresh=false) {
    check(app);
    if (reads.has(app)) return reads.get(app);
    const last=cache.get(app);
    if (!fresh && last && (last.expires>Date.now()||!navigator.onLine)) return last.value;
    const request=client.request(app).then(value=>{
      check(app);
      if(!validated(app,owner,value)) throw Error("InFlite needs the latest settings service. Try again shortly.");
      if(reads.get(app)!==request)return read(app);
      cache.set(app,{value,expires:Date.now()+15000});
      health.set(app,"Connected");
      return value;
    }).catch(e=>{
      health.set(app,e.status===401?"Sign in again":"Unavailable");
      throw e;
    }).finally(()=>{if(reads.get(app)===request)reads.delete(app)});
    reads.set(app,request);
    return request;
  }
  function journal(){
    if(!opening)opening=openOfflineStore(owner,{signal}).then(db=>store=db)
      .catch(e=>{opening=null;throw e});
    return opening;
  }
  // The wake-up flag belongs to the account, while pending only describes this
  // tab. A different tab may still have a queued change in the shared journal.
  async function mark(){
    const active=pending.size || (await store.list("settings-v2")).length;
    if(!live())return;
    try{
      if(active)localStorage.setItem(pendingKey(owner),"1");
      else localStorage.removeItem(pendingKey(owner));
    }catch{}
  }
  async function discard(app) {
    check(app);
    if(writes.has(app))throw conflict();
    const record=pending.get(app);
    if(!record)return;
    await store.remove(record.id,stamp(record));
    pending.delete(app);await mark();notify(app);
  }
  async function queue(app,change) {
    // Only reversible unit choices can wait. Privacy, connections, provider
    // changes and actions always require an online, interactive decision.
    if (change.scope==="option")throw Error("Reconnect to change this preference.");
    const db=await journal();check(app);
    const record={kind:"settings-v2",id:"settings-"+app,journalStamp:crypto.randomUUID(),app,change};
    if (!await db.put(record,null))throw conflict();
    pending.set(app,record);await mark();notify(app);
    return null;
  }
  async function save(app,change,replay=false) {
    check(app);
    if(writes.has(app)||(!replay&&pending.has(app)))throw conflict();
    writes.add(app);
    try{
      if(!replay && navigator.onLine===false)return await queue(app,change);
      const value=await client.request(app,{method:"PATCH",body:change});
      check(app);
      if(!validated(app,owner,value)||value.revision!==change.revision+1) throw Error("Reload to check your saved choice.");
      if(replay) {
        const record=pending.get(app);
        await store.remove(record.id,stamp(record));pending.delete(app);await mark();
      }
      reads.delete(app);
      health.set(app,"Connected");
      cache.set(app,{value,expires:Date.now()+15000});
      notify(app,true,true);
      return value;
    }catch(e){
      cache.delete(app);reads.delete(app);
      health.set(app,e.status===409?"Review changes":"Unavailable");
      if(e.status===409)throw conflict();
      throw e;
    }finally{writes.delete(app)}
  }
  async function resume() {
    if(!live())return;
    if(syncing)return syncing;
    syncing=(async()=>{
      const db=await journal();
      const rows=await db.list("settings-v2");
      if(!live())return;
      pending.clear();
      for(const row of rows){
        if(!domains.includes(row.app)||row.id!=="settings-"+row.app)continue;
        const {scope,key,value,revision}=row.change||{};
        const field=UNITS[row.app][key];
        if(!["default","override"].includes(scope)||!Array.isArray(field)||!Number.isSafeInteger(revision)||
          !(scope==="override"&&value===null)&&!Object.hasOwn(field[1],value))continue;
        pending.set(row.app,row);
      }
      await mark();
      for(const [app,row] of pending){
        if(!live())return;
        if(!frame.session.apps?.[app])continue;
        if(!navigator.onLine){notify(app);continue;}
        try{
          const state=await read(app,true);
          if (!live() || pending.get(app)!==row)continue;
          // A discard or replacement in another tab can race the network read.
          // Only submit the exact journal entry whose revision we just checked.
          const current=(await db.list("settings-v2")).find(entry=>entry.id===row.id);
          if(!live() || pending.get(app)!==row)continue;
          if(!current || current.journalStamp!==row.journalStamp){
            pending.delete(app);
            notify(app);
            continue;
          }
          const {scope,key,value,revision}=row.change;
          if(state.revision!==revision){
            if(((scope==="override"?state.overrides:state.defaults)[key]??null)===value)await discard(app);
            else {row.conflict=true;notify(app);}
          } else await save(app,row.change,true);
        }catch(error){
          if(!live())return;
          if(error.status===409)row.conflict=true;
          notify(app);
        }
      }
    })().finally(()=>syncing=null);
    return syncing;
  }
  const wake=()=>{try{if(localStorage.getItem(pendingKey(owner)))resume().catch(()=>{});}catch{}};
  window.addEventListener("online",wake,{signal});
  signal.addEventListener("abort",()=>{cache.clear();reads.clear();pending.clear();health.clear()},{once:true});
  wake();
  return {read,save,discard,resume,pending:app=>pending.get(app),health:app=>health.get(app),busy:app=>writes.has(app)};
}
