import {onConnectionResume} from './tasks.js';
import {createSystemClient} from './system-client.js';
import {openOfflineStore} from './offline-store.js';
// Today layout is a versioned intent, never a blind offline replay. A conflicting
// account layout needs an explicit choice before the saved intent can be sent.
export async function createOfflinePrefs(F,{owner,root,cloud,apply,ack}={}){
 const live=()=>!F.signal.aborted&&F.session.view?.user?.id===owner;
 const panel=F.ui.el('aside',{class:'continuation-card',hidden:true,'aria-label':'Today layout status'});root.prepend(panel);
 F.signal.addEventListener('abort',()=>panel.remove(),{once:true});
 let store,records;
 try{
  store=await openOfflineStore(owner,{signal:F.signal});
  records=await store.list('preferences');
 }catch(error){
  store?.close();panel.remove();
  return {busy:()=>false,change(){if(live())F.toast(error.message)}};
 }
 if(!live()){store.close();panel.remove();return null}
 const layout=rows=>rows.find(record=>record.id==='today-prefs'&&record.kind==='preferences')||null;
 let stored=layout(records),deviceConflict=null,reviewSheet=null;
 let pending=stored,base=cloud(),conflict=null,busy=false,serial=Promise.resolve(),persisted=0,sequence=0;
 const account=createSystemClient(F,{prefix:'/api/files/',ownerHeader:'X-Inflite-Files-Owner',responseLimit:10000});
 const request=async(method,body)=>(await account.request('preferences',{method,body,current:live})).prefs;
 function paint(message){
  if(!live())return;
  panel.hidden=!pending;if(!pending)return;
  const needsReview=!!(deviceConflict||conflict);
  const status=message||(deviceConflict?'Another tab saved a different layout. Your edit stays in this tab until you choose which to keep.':conflict?'Today changed on another device. Choose which layout to keep.':navigator.onLine===false?'Today layout kept on this device. Waiting for a connection.':'Today layout kept on this device. Waiting to sync.');
  panel.replaceChildren(F.ui.el('p',{role:'status',text:status}),F.ui.btn(needsReview?'Review layouts':'Retry',{small:true,run:()=>needsReview?review():persisted===sequence?pump():save()}));
 }
 function save(){
  const value=structuredClone(pending), generation=sequence;
  serial=serial.catch(()=>{}).then(async()=>{
   if(!live()||deviceConflict)return;
   if(!await store.put(value,stored)){
    // A completed sync may have removed our previous edit. A different edit
    // still on the device requires a choice before we replace it.
    const latest=layout(await store.list('preferences'));if(!live())return;
    if(latest){reviewSheet?.now();deviceConflict=latest;paint();return}
    stored=null;
    if(!await store.put(value,null))throw Error('The saved layout changed again. Try again.');
   }
   if(!live())return;
   stored=value;persisted=generation;paint();queueMicrotask(pump);
  }).catch(error=>{if(live())paint('Could not keep this layout on your device. '+error.message)});
  return serial;
 }
 function review(){
  if(!live()||(!deviceConflict&&!conflict)||!pending||reviewSheet&&!reviewSheet.closed)return;
  const local=deviceConflict, account=conflict, generation=sequence, record=pending;
  let sheet;
  const current=()=>live()&&!sheet.closed&&pending===record&&sequence===generation&&conflict===account&&deviceConflict===local;
  sheet=reviewSheet=F.sheet.open({
   title:'Today layout changed',
   body:F.ui.el('p',{text:local?'A different layout was saved in another tab. Keep your current edit or use the layout saved on this device.':'Another device updated your layout while this device had changes waiting. Choose the layout to use across your devices.'}),
   onClose(){if(reviewSheet===sheet)reviewSheet=null},
   acts:[
    {label:local?'Use saved layout':'Use account layout',run:async()=>{
     if(!current())return;
     sheet.setBusy(true);
     try{
      await serial;
      if(!current())return;
      if(local){
       const latest=layout(await store.list('preferences'));
       if(!current())return;
       if(latest){
        stored=pending=latest;deviceConflict=conflict=null;persisted=++sequence;
        apply(latest.value);paint();sheet.now();queueMicrotask(pump);
       }else{
        // The other tab synced before this choice. Read the version now
        // held by the account before acknowledging or applying anything.
        const value=await request('GET');if(!current())return;
        stored=pending=deviceConflict=conflict=null;base=value;ack(value);apply(value);paint();sheet.now();
       }
       return;
      }
      await store.remove(record.id,record);
      if(!current())return;
      stored=pending=null;conflict=null;base=account;ack(account);apply(account);paint();sheet.now();
     }catch(error){if(current()){sheet.setBusy(false);F.toast(error.message)}}
    }},
    {label:'Keep this layout',primary:true,run:()=>{
     if(!current())return;
     sheet.now();
     if(local){stored=local;deviceConflict=null;save()}
     else{base=account;conflict=null;change(record.value,account)}
    }}
   ]
  });
 }
 async function pump(){
  if(!live()||!pending||deviceConflict||conflict||busy||persisted!==sequence||navigator.onLine===false)return;busy=true;const sent=structuredClone(pending),generation=sequence;
  try{
   const value=await request('PUT',{...sent.value,expected:sent.expected});if(!live())return;base=value;ack(value);
   if(sequence===generation){
    pending.expected=value;
    await store.remove(sent.id,sent);
    if(stored?.journalStamp===sent.journalStamp)stored=null;
    if(live()&&sequence===generation){pending=null;paint()}
   }else await change(pending.value,value)
  }catch(error){if(live()){if(error.status===409){try{const latest=await request('GET');if(!live())return;reviewSheet?.now();conflict=latest;paint()}catch(_){paint('Could not check the account layout. Retry when connected.')}}else paint(error.status===401?'Sign in again to sync your saved layout.':'Today layout is kept on this device. Retry when connected.')}}finally{busy=false;if(live()&&pending&&!conflict&&sequence!==generation)queueMicrotask(pump)}
 }
 if(pending){sequence=persisted=1;apply(pending.value);paint();queueMicrotask(pump)}
 F.systemTasks?.register?.({async flush(){await serial;return {lost:pending&&persisted!==sequence?1:0}}},{signal:F.signal});
 onConnectionResume(F.signal,pump);
 function change(value,expected=pending?.expected||base){
  if(!live())return;
  reviewSheet?.now();
  pending={id:'today-prefs',kind:'preferences',journalStamp:crypto.randomUUID(),value:structuredClone(value),expected};sequence++;
  return save();
 }
 return {busy:()=>live()&&!!pending,change,review};
}
