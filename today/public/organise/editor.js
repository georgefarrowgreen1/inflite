import {createSystemClient,operationId} from '/roof/system-client.js';
import {addDays,localDay,localInput,parseLocal,zone,pathOf,checkEventRange,allDayFields,timedFields,checkContact} from './model.js';

// The handoff is consumed before opening this review. Its delivery lease ends
// when the app opens; the review belongs to this account and native app episode.
export function openHiveDraft(F,kind,value,{current,create}){
 if(!['notes','calendar'].includes(kind)||value?.kind!==(kind==='notes'?'note-draft':'event-draft')||!current())return null;
 const {el,btn}=F.ui,owner=F.session.view?.user?.id||F.session.user?.id;
 if(!owner||F.signal.aborted)return null;
 let sheet,closed=false,saving=false;
 const active=()=>!closed&&!F.signal.aborted&&(F.session.view?.user?.id||F.session.user?.id)===owner&&current()&&!sheet?.closed&&!sheet?.el?.classList?.contains('closing');
 const form=el('form',{class:'org-form'}),message=el('p',{class:'org-status',role:'status'});
 const field=(label,type,initial,max,required=false)=>{
  const input=el(type==='textarea'?'textarea':'input',{...(type==='textarea'?{rows:kind==='notes'?10:4}:{type}),maxlength:max,required,'aria-label':label});
  input.value=initial??'';form.append(el('label',{class:'org-field'},el('span',{text:label}),input));return input;
 };
 const title=field('Title','text',value.title,160,true);
 const content=field(kind==='notes'?'Note':'Description','textarea',kind==='notes'?value.text:value.description,kind==='notes'?64000:4000);
 let start,end;
 if(kind==='calendar'){
  start=field('Starts','datetime-local',Number.isFinite(value.start)?localInput(value.start):'',null,true);
  end=field('Ends','datetime-local',Number.isFinite(value.end)?localInput(value.end):'',null,true);
  form.append(el('p',{class:'org-muted',text:'Times shown in '+zone()+'. Choose the date and time before creating this event.'}));
 }
 const links=value.source?.app==='mail'&&/^[A-Za-z0-9_-]{1,64}$/.test(value.source.threadId||'')?[{app:'mail',id:value.source.threadId}]:[];
 if(links.length)form.append(el('p',{class:'org-muted',text:'The original Mail conversation will be linked to this '+(kind==='notes'?'note.':'event.')}));
 const cancel=btn('Cancel',{run:()=>{closed=true;sheet?.now()}});
 const confirm=btn(kind==='notes'?'Create note':'Create event',{primary:true,run:submit});
 async function submit(){
  if(!active()||saving)return;
  message.textContent='';
  try{
   if(!form.checkValidity()||!title.value.trim()||title.value.length>160||content.value.length>(kind==='notes'?64000:4000)){
    form.reportValidity();throw Error('Check the required fields before creating this '+(kind==='notes'?'note.':'event.'));
   }
   const initial={title:title.value.trim(),links:structuredClone(links)};
   if(kind==='notes')Object.assign(initial,{text:content.value,checklist:[]});
   else{
    const starts=Number.isFinite(value.start)&&start.value===localInput(value.start)?value.start:parseLocal(start.value);
    const ends=Number.isFinite(value.end)&&end.value===localInput(value.end)?value.end:parseLocal(end.value);
    checkEventRange({start:starts,end:ends});
    Object.assign(initial,{description:content.value,allDay:false,start:starts,end:ends,timezone:starts===value.start&&ends===value.end?value.timezone||zone():zone()});
   }
   saving=true;confirm.disabled=cancel.disabled=true;sheet?.setBusy(true);
   const created=await create(initial,active);
   if(created&&active()){closed=true;sheet.now()}
  }catch(error){if(active())message.textContent=error.message}
  finally{saving=false;confirm.disabled=cancel.disabled=false;if(active())sheet?.setBusy(false)}
 }
 form.addEventListener('submit',event=>{event.preventDefault();submit()});
 const body=el('section',{class:'org'},el('p',{class:'org-muted',text:kind==='notes'?'Review the Hive draft. Creating it adds it to your Notes.':'Review the Hive draft. Creating it adds an event to your Calendar.'}),form,message,el('div',{class:'org-toolbar'},cancel,confirm));
 sheet=F.sheet.open({sheet:'hive-'+kind+'-draft',title:kind==='notes'?'Create a note from Hive':'Create an event from Hive',body,focus:title,onClose:()=>{closed=true}});
 return sheet;
}

export function renderPersonProfile(profile, F, {value, handle, chat, edit, saveState}) {
 const {avatar, btn, el} = F.ui;
 profile.classList.add('org-person');
 const identity = el('div', {class:'org-person-identity'}, avatar(value.title),
  el('div', {}, el('h2', {text:value.title}), saveState));
 const mail = F.workspace?.handoffs;
 const emailHref = value.email ? 'mailto:' + encodeURIComponent(value.email) : '';
 const actions = el('div', {class:'org-person-actions'},
  chat ? btn('Message', {icon:'bubble', primary:true, run:chat}) : null,
  emailHref ? btn('Email', {icon:'mail', ...(mail?.can('mail','text')
   ? {run:()=>mail.send('mail','text',{subject:'Hello '+value.title,text:'',to:value.email})}
   : {href:emailHref})}) : null,
  btn(edit.label, {icon:'pen', primary:!chat&&!saveState, run:edit.run}));
 const fields = [
  ['Email',value.email],
  ['Phone',value.phone ? el('a',{href:'tel:'+encodeURIComponent(value.phone),text:value.phone}) : null],
  ['Organisation',value.organisation],
  ['Chat handle',handle && value.title!=='@'+handle ? '@'+handle : null],
  ['Contact notes',value.details],
 ];
 const details = el('dl', {class:'org-person-details','aria-label':'Contact details'},
  fields.filter(([,content])=>content).map(([label,content])=>{
   const copy=['Email','Phone','Chat handle'].includes(label)&&navigator.clipboard?.writeText;
   const dd=el('dd',{},typeof content==='string'?el('span',{text:content}):content);
   if(copy){
    const action=el('button',{class:'org-contact-copy',type:'button',text:'Copy','aria-label':'Copy '+label.toLowerCase()});
    action.addEventListener('click',async()=>{
     try{
      await navigator.clipboard.writeText(label==='Phone'?value.phone:content);
      if(profile.isConnected)F.toast(label+' copied');
     }catch{if(profile.isConnected)F.toast('Select the text to copy it.')}
    });
    dd.classList.add('org-copyable');
    dd.append(action);
   }
   return el('div',{},el('dt',{text:label}),dd);
  }));
 profile.replaceChildren(identity, actions, details.childElementCount ? details :
  el('p', {class:'org-muted org-person-empty',text:'No contact details yet.'}));
}

export function openFriendProfile(F,{detail,id,current,store,go,findContact}){
 const ui=F.ui,el=ui.el,chat={id};
 const client=createSystemClient(F,{prefix:'/api/organise/'});
 let rendered;
 async function existingContact(active){
  const local=findContact();
  if(local)return local;
  const {records}=await client.request('list',{method:'POST',body:{kind:'people',related:{app:'chats',id},limit:1},current:active});
  return records.find(value=>value.links?.some(ref=>ref.app==='chats'&&ref.id===id))?.id;
 }
 return (friend,state,loaded)=>{
  if(!current())return;
  const key=friend?JSON.stringify([friend.name,friend.handle]):'missing:'+(loaded?'loaded':state);
  if(key===rendered)return;
  rendered=key;
  if(!friend){
   const waiting=!loaded&&(!state||state==='ready');
   detail.replaceChildren(waiting?el('p',{role:'status',text:'Opening contact…'}):
    ui.empty({title:state==='locked'?'Chats is locked':'Chat friend unavailable',
     body:state==='locked'?'Unlock Chats to view this profile.':'Open Chats to check your friends.',
     acts:[{label:'Open Chats',href:'/chats/#friends'}]}));
   return;
  }
  const profile=el('section',{class:'org-profile'}),extra=el('details',{class:'org-extra org-people-extra'},el('summary',{text:'More actions'}));
  const message=el('p',{class:'org-status',role:'status'}),active=()=>current()&&detail.contains(profile);
  let selecting=false;
  async function select(useExisting){
   if(!active()||selecting)return;
   selecting=true;profile.setAttribute('aria-busy','true');message.textContent='';
   try{
    const existing=await existingContact(active);
    if(!active())return;
    if(existing){go(existing,null,true);return}
    if(useExisting){
     const {chooseLink}=await import('./links.js');
     if(!active())return;
     const selected=await chooseLink(F,'chats',{contactsOnly:true});
     if(selected&&active())go(selected.id,{chat},true);
    }else{
     if(!store.ready())throw Error('Private device storage is unavailable. Try again before adding details.');
     const recordId=operationId();
     go(recordId,{chat,initial:{id:recordId,kind:'people',title:friend.name,links:[],version:0}},true);
    }
   }catch(error){if(active())message.textContent=error.message}
   finally{selecting=false;profile.removeAttribute('aria-busy')}
  }
  renderPersonProfile(profile,F,{value:{title:friend.name},handle:friend.handle,
   edit:{label:'Add details',run:()=>select(false)},chat:()=>{if(active())F.nav.go(pathOf({app:'chats',id}))}});
  extra.append(el('div',{class:'org-toolbar'},ui.btn('Link to existing contact',{icon:'link',run:()=>select(true)})));
  detail.replaceChildren(profile,message,extra);
 };
}

export function createEditor({F,kind,id,value,store,detail,home,onSaved,exportValue,linkPicker,prepareInvitation,chat,friendFor}){
 const ui=F.ui,el=ui.el,life=F.signal,editorBase=store.editBase(value);let dead=false,dirty=!!value.formDraft,formKept=!!value.formDraft,saveFailed=false,editEpoch=0,timer=0,writing=Promise.resolve(),links=structuredClone(value.links||[]),checklist=structuredClone(value.checklist||[]),labels=new Map((value.linkedLabels||[]).map(r=>[r.app+':'+r.id,r.unavailable?'Unavailable '+r.app:r.title||r.app]));
 if(chat&&!links.some(ref=>ref.app==='chats'&&ref.id===chat.id)){
  if(links.length>=12)throw Error('Remove a linked item before linking this Chat friend.');
  links.push({app:'chats',id:chat.id});dirty=true;formKept=false;
 }
 const owner=F.session.view?.user?.id||F.session.user?.id;
 const live=()=>!dead&&!life.aborted&&(F.session.view?.user?.id||F.session.user?.id)===owner,safe=fn=>()=>{try{Promise.resolve(fn()).catch(e=>{if(live())message.textContent=e.message})}catch(e){if(live())message.textContent=e.message}};
 const button=(text,fn,primary=false)=>ui.btn(text,{primary,run:safe(fn)}),message=el('p',{role:'status',class:'org-status'}),saved=el('span',{class:'org-save-state',role:'status'}),form=el('form',{class:'org-form'});
 const field=(name,type,initial,max,required=false)=>{const input=el(type==='textarea'?'textarea':'input',{...(type==='textarea'?{rows:name==='Note'?12:3}:{type}),maxlength:max,required,'aria-label':name});input.value=initial??'';form.append(el('label',{class:'org-field'},el('span',{text:name}),input));return input};
 const title=field(kind==='people'?'Name':'Title','text',value.title,160,true);title.autocomplete=kind==='people'?'name':'off';title.placeholder=kind==='people'?'Full name':kind==='notes'?'Title':'Event title';
 let text,email,phone,organisation,description,allDay,start,end,startDate,endDate,checks=null;
 let checkTools,checkStatus,hideButton,addItem,hideDone=false;
 if(kind==='notes'){
  text=field('Note','textarea',value.text||'',64000);text.classList.add('org-note-body');text.placeholder='Start writing…';
  checks=el('div',{class:'org-checklist'});
  checkStatus=el('span',{class:'org-muted',role:'status'});
  hideButton=button('Hide completed',()=>{hideDone=!hideDone;updateChecks()});
  checkTools=el('div',{class:'org-check-tools'},checkStatus,hideButton);
  addItem=button('Add checklist item',()=>insertItem(checklist.length));
  form.append(checkTools,checks,addItem);paintChecks();
 }
 if(kind==='people'){if(chat)form.append(el('p',{class:'org-muted',text:'These details are private to your InFlite account.'}));organisation=field('Organisation','text',value.organisation,160);email=field('Email','email',value.email,254);email.autocomplete='email';phone=field('Phone','tel',value.phone,40);phone.autocomplete='tel';text=field('Contact notes','textarea',value.details,4000);}
 if(kind==='calendar'){
  description=field('Description','textarea',value.description,4000);allDay=el('input',{type:'checkbox',checked:value.allDay,'aria-label':'All-day event'});form.append(el('label',{class:'org-check'},allDay,el('span',{text:'All day'})));
  const first=value.firstDay??(value.allDay?value.startDate:localDay(value.start));
  const last=value.lastDay??(value.allDay?addDays(value.endDate,-1):first);
  start=field('Starts','datetime-local',value.startLocal??(value.allDay?first+'T09:00':localInput(value.start)));
  end=field('Ends','datetime-local',value.endLocal??(value.allDay?last+'T10:00':localInput(value.end)));
  startDate=field('First day','date',first);
  endDate=field('Last day','date',last);
  form.append(description.closest('label'),el('p',{class:'org-muted',text:'Times shown in '+zone()+'. All-day dates stay on the selected days.'}));
  function dates(){
   for(const field of [start,end])field.disabled=field.closest('label').hidden=allDay.checked;
   for(const field of [startDate,endDate])field.disabled=field.closest('label').hidden=!allDay.checked;
  }
  allDay.addEventListener('change',()=>{
   if(allDay.checked)[startDate.value,endDate.value]=allDayFields(start.value,end.value);
   else [start.value,end.value]=timedFields(startDate.value,endDate.value,start.value,end.value);
   dates();
  });
  dates();
 }
 const linksBox=el('div',{class:'org-links'});form.append(el('div',{class:'org-toolbar'},el('h3',{text:'Linked items'}),button('Link an item',async()=>{const selected=await linkPicker();if(!live()||!selected)return;if(links.length>=12)throw Error('Link up to twelve items.');const {title,...ref}=selected;if(title)labels.set(ref.app+':'+ref.id,title);if(!links.some(r=>JSON.stringify(r)===JSON.stringify(ref)))links.push(ref);paintLinks();changed()})),linksBox);paintLinks();
 function updateChecks(){
  const done=checklist.filter(c=>c.done).length;
  checkTools.hidden=!checklist.length;
  text.rows=checklist.length?3:12;
  checkStatus.textContent=done+' of '+checklist.length+' complete';
  if(!done)hideDone=false;
  hideButton.hidden=!done;
  hideButton.textContent=hideDone?'Show completed':'Hide completed';
  for(let i=0;i<checklist.length;i++)checks.children[i].hidden=hideDone&&checklist[i].done;
 }
 function focusItem(index){
  const next=[...checks.children].find((row,i)=>i>=index&&!row.hidden);
  (next?.querySelector('input[type=text]')||addItem).focus();
 }
 function insertItem(index){
  if(checklist.length>=200){message.textContent='Use up to 200 items.';return}
  checklist.splice(index,0,{id:operationId(),text:'',done:false});
  paintChecks();changed();focusItem(index);
 }
 function paintChecks(){
  checks.replaceChildren();
  checklist.forEach((c,index)=>{
   const checkbox=el('input',{type:'checkbox',checked:c.done,'aria-label':'Complete checklist item'});
   const input=el('input',{type:'text',maxlength:500,'aria-label':'Checklist item'});
   input.value=c.text;
   checkbox.addEventListener('change',()=>{
    c.done=checkbox.checked;updateChecks();changed();
    if(hideDone&&c.done)focusItem(index+1);
   });
   input.setAttribute('aria-description','Item '+(index+1)+' of '+checklist.length);
   function updateLabels(){
    const item='checklist item '+(index+1)+(c.text.trim()?' · '+c.text.trim():'');
    checkbox.setAttribute('aria-label','Complete '+item);
    remove.setAttribute('aria-label','Remove '+item);
   }
   input.addEventListener('input',()=>{c.text=input.value;updateLabels();changed()});
   input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();insertItem(index+1)}
   });
   input.addEventListener('paste',e=>{
    const pasted=e.clipboardData?.getData('text/plain');
    if(!pasted||!/[\r\n]/.test(pasted))return;
    e.preventDefault();
    const lines=(input.value.slice(0,input.selectionStart)+pasted.replace(/(?:\r\n?|\n)+$/,'')+
     input.value.slice(input.selectionEnd)).split(/\r\n?|\n/);
    if(checklist.length+lines.length-1>200||lines.some(line=>line.length>500)){
     message.textContent='Paste up to 200 items in total, with 500 characters per line.';return;
    }
    c.text=lines[0];
    checklist.splice(index+1,0,...lines.slice(1).map(text=>({id:operationId(),text,done:false})));
    paintChecks();changed();focusItem(index+lines.length-1);
   });
   const remove=ui.iconBtn('x',{label:'Remove checklist item',run:()=>{
    checklist.splice(index,1);paintChecks();changed();focusItem(index);
    F.toast('Item removed',{action:{label:'Undo',run:()=>{
     if(!live()||!checks.isConnected||checklist.includes(c))return;
     if(checklist.length>=200){message.textContent='Use up to 200 items.';return}
     const position=Math.min(index,checklist.length);
     checklist.splice(position,0,c);paintChecks();changed();focusItem(position);
    }}});
   }});
   updateLabels();
   checks.append(el('div',{class:'org-check-row'},el('label',{class:'org-check-hit'},checkbox),input,remove));
  });
  updateChecks();
 }
 function paintLinks(){linksBox.replaceChildren();if(!links.length)linksBox.append(el('p',{class:'org-muted',text:'Link a file, note, person, event or app source.'}));for(const r of links){const label=el('span',{text:labels.get(r.app+':'+r.id)||r.app[0].toUpperCase()+r.app.slice(1)}),open=button('Open',()=>r.app==='files'?F.workspace?.openReference(r):F.nav.go(pathOf(r))),remove=ui.iconBtn('x',{label:'Remove link to '+r.app,run:()=>{links=links.filter(x=>x!==r);paintLinks();changed()}});linksBox.append(el('div',{class:'org-link'},ui.icon(r.app==='files'?'file':'open'),label,open,remove))}}
 function read(){const out={title:title.value.trim(),links:structuredClone(links)};if(kind==='notes')Object.assign(out,{text:text.value,checklist:structuredClone(checklist)});if(kind==='people')Object.assign(out,{email:email.value.trim(),phone:phone.value.trim(),organisation:organisation.value,details:text.value});if(kind==='calendar'){
   Object.assign(out,{description:description.value,allDay:allDay.checked,timezone:zone()});if(out.allDay){if(!startDate.value||!endDate.value||endDate.value<startDate.value)throw Error('Check the event dates.');out.startDate=startDate.value;out.endDate=addDays(endDate.value,1)}else{out.start=Number.isFinite(value.start)&&start.value===localInput(value.start)?value.start:parseLocal(start.value);out.end=Number.isFinite(value.end)&&end.value===localInput(value.end)?value.end:parseLocal(end.value);if(out.start===value.start&&out.end===value.end)out.timezone=value.timezone||zone();if(out.end<=out.start)throw Error('The end time must follow the start time.')}
  }return out;
 }
 function status(){if(!live())return;const r=store.view(id);remove.hidden=!editorBase.version;const p=r?.pending;saved.textContent=dirty?(saveFailed?'Changes kept in this tab':kind==='notes'?'Saving on this device…':formKept?'Draft kept on this device':'Unsaved changes'):p?(r.state==='conflict'?'Needs review':r.state==='failed'?'Kept on this device · retry needed':navigator.onLine===false?'Kept on this device':'Saving…'):editorBase.version?'Saved to your account':'Not saved yet';
  recovery.hidden=!p||!['failed','conflict'].includes(r.state);retry.hidden=r?.state==='conflict';review.hidden=r?.state!=='conflict';if(!saveFailed&&p&&r.error)message.textContent=r.error;
 }
 function checkedValue(){
  if(!title.value.trim()||!form.checkValidity()){
   if(kind!=='notes')form.reportValidity();
   throw Error('Check the required fields before saving.');
  }
  const data=read();
  if(kind==='calendar')checkEventRange(data);
  if(kind==='people')checkContact(data);
  return data;
 }
 async function save(){if(!live()||!dirty)return;clearTimeout(timer);const payload=checkedValue(),epoch=editEpoch;await store.save(id,payload,{version:editorBase.version,editorBase});if(kind!=='notes'){if(epoch===editEpoch)await store.dropForm(id);else await keepForm()}if(live()){dirty=epoch!==editEpoch;saveFailed=false;message.textContent='';onSaved();status();if(kind!=='notes'&&!dirty)setEditing(false)}}
 async function keepForm(){const epoch=editEpoch,raw={...value,title:title.value,links:structuredClone(links),...(kind==='people'?{email:email.value,phone:phone.value,organisation:organisation.value,details:text.value}:{description:description.value,allDay:allDay.checked,startLocal:start.value,endLocal:end.value,firstDay:startDate.value,lastDay:endDate.value})};await store.keepForm(id,raw,editorBase.version);if(live()&&epoch===editEpoch){formKept=true;saveFailed=false;status()}}
 const localWrite=()=>kind==='notes'?save():keepForm();
 function reportSaveError(error){if(live()){saveFailed=true;status();message.textContent=error.message}}
 function changed(){formKept=false;saveFailed=false;editEpoch++;dirty=true;message.textContent='';status();F.workspace?.changed();clearTimeout(timer);timer=setTimeout(()=>{writing=writing.catch(()=>{}).then(localWrite);writing.catch(reportSaveError)},250)}
 form.addEventListener('input',e=>{if(!e.target.closest('.org-checklist'))changed()});form.addEventListener('change',e=>{if(e.target===allDay)changed()});form.addEventListener('submit',e=>{e.preventDefault();safe(save)()});
 async function flush(){
  clearTimeout(timer);
  writing=writing.catch(()=>{}).then(async()=>{
   while(live()&&dirty&&(kind==='notes'||!formKept)){clearTimeout(timer);await localWrite()}
  });
  try{await writing}catch(error){reportSaveError(error);throw error}
 }
 function close(){if(kind==='notes'){flush().then(()=>{if(live()&&!dirty)home()},()=>{});return}if(!dirty)return home();const h=F.sheet.open({sheet:'organise-unsaved',title:'Keep editing?',body:el('p',{text:'This item has changes that have not been saved.'}),acts:[{label:'Keep editing',run:()=>h.now()},{label:'Keep draft & close',run:async()=>{h.setBusy(true);try{await flush();h.now();home()}catch(e){F.toast(e.message)}finally{h.setBusy(false)}}},{label:'Discard changes',destructive:true,run:async()=>{clearTimeout(timer);await writing.catch(()=>{});if(!live()||h.closed)return;await store.dropForm(id);dirty=false;h.now();home()}}]})}
 async function reviewConflict(){
  let remote=null;
  try{remote=await store.remote(id)}catch(error){if(error.status!==404)throw error}
  if(!live())return;
  const feedback=el('p',{class:'org-status',role:'status'});
  let resolving=false;
  const resolve=async action=>{
   if(resolving||!live()||h.closed)return;
   resolving=true;feedback.textContent='';h.setBusy(true);
   try{await action()}catch(error){if(live()&&!h.closed)feedback.textContent=error.message}
   finally{resolving=false;h.setBusy(false)}
  };
  const h=F.sheet.open({sheet:'organise-conflict',title:'Review conflicting changes',body:el('div',{class:'org'},
   el('p',{text:store.view(id)?.unpersisted?'Your edits are still open in this tab. Save a copy to keep them.':'Your local work is kept. Choose which copy to continue with.'}),
   el('h3',{text:'On this device'}),el('pre',{class:'org-conflict',text:JSON.stringify(read(),null,2)}),
   el('h3',{text:'In your account'}),el('pre',{class:'org-conflict',text:remote?JSON.stringify(remote,null,2):'This item was deleted.'}),feedback),acts:[
   {label:'Save my work as a new copy',run:()=>resolve(async()=>{
    clearTimeout(timer);
    await writing.catch(()=>{});
    if(!live()||h.closed)return;
    const payload=checkedValue(),epoch=editEpoch,current=()=>live()&&epoch===editEpoch;
    const next=await store.copy(id,payload,current);
    if(!current())return;
    dirty=saveFailed=false;message.textContent='';status();
    if(!h.closed){h.now();F.nav.go('/'+kind+'/#item='+next)}
   })},
   {label:'Use account version',run:()=>resolve(async()=>{clearTimeout(timer);await writing.catch(()=>{});if(!live()||h.closed)return;await store.discard(id);h.now();dirty=false;home()})},
  ]});
 }
 const retry=button('Retry save',()=>store.retry(id)),review=button('Review account version',reviewConflict),recovery=el('div',{class:'org-recovery',hidden:true},retry,review);
 const remove=button('Delete',()=>{const h=F.sheet.open({sheet:'organise-delete',title:'Delete this '+(kind==='notes'?'note':kind==='people'?'person':'event')+'?',body:el('p',{text:'Linked files and items in other apps will stay in place.'}),acts:[{label:'Cancel',run:()=>h.now()},{label:'Delete',destructive:true,run:async()=>{try{await flush();const r=store.view(id);if(r?.pending)throw Error('Finish or review the pending save before deleting.');if(editorBase.version){await store.save(id,read(),{version:editorBase.version,deleted:true})}dirty=false;h.now();home()}catch(e){F.toast(e.message)}}}]});});remove.hidden=!editorBase.version;
 const saveButton=button('Save',save,true),editButton=kind==='calendar'?button('Edit event',()=>setEditing(true)):null,tools=el('div',{class:'org-toolbar org-editor-tools'},saved,editButton,kind==='notes'?null:saveButton);
 const share=button('Use in another app',async()=>{await flush();if(live())await F.workspace?.life?.share({app:kind,id})});
 const profile=el('section',{class:'org-profile'});
 let profileHandle;
 function renderLinks(refs){
  if(!refs.length)return;
  const linked=el('div',{class:'org-profile-links org-related'},el('h3',{text:'Linked items'}));
  for(const r of refs)linked.append(button(labels.get(r.app+':'+r.id)||r.app[0].toUpperCase()+r.app.slice(1),()=>r.app==='files'?F.workspace?.openReference(r):F.nav.go(pathOf(r))));
  profile.append(linked);
 }
 // Show explicit links and reverse links together. Only the Mail button
 // asks the unlocked mailbox for conversations with an exact participant.
 let reverse=[],incomplete=false;
 function timeline() {
  const values=new Map();
  const add=(ref,title,at,detail)=>{
   const key=ref.app+':'+ref.id;
   const label=title||labels.get(key)||({chats:'Conversation',files:'Linked file',mail:'Conversation',notes:'Linked note',calendar:'Linked event'})[ref.app]||ref.app;
   values.set(key,{...ref,label,at,detail});
  };
  for (const ref of links)add(ref,ref.app==='chats'&&friendFor?.(ref.id)?.name);
  for (const record of reverse){
   const at=record.kind==='calendar'?(record.allDay?+new Date(record.startDate+'T00:00:00'):record.start):record.updatedAt;
   add({app:record.kind,id:record.id},record.title,at,record.allDay?'All day':'');
  }
  const panel=el('section',{class:'org-timeline'},el('h3',{text:'Together'}));
  const group=(name,rows)=>{
   if(!rows.length)return;
   panel.append(el('h4',{text:name}));
   for(const row of rows){
    const kind=({mail:'Mail',chats:'Chats',calendar:'Calendar',notes:'Notes',files:'Files'})[row.app]||row.app;
    const at=Number.isFinite(row.at)?new Date(row.at).toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',
      ...(!row.detail && row.app==='calendar'?{hour:'2-digit',minute:'2-digit'}:{})}):'';
    panel.append(ui.row({title:row.label,sub:[kind,at,row.detail].filter(Boolean).join(' · '),trail:'chevron',
     run:()=>{if(live())row.app==='files'?F.workspace?.openReference({app:'files',id:row.id}):F.nav.go(pathOf(row))}}));
   }
  };
  const rows=[...values.values()],today=+new Date(localDay()+'T00:00:00');
  const future=v=>v.app==='calendar' && v.at>=(v.detail?today:Date.now());
  group('Coming up',rows.filter(future).sort((a,b)=>a.at-b.at));
  group('Notes and past events',rows.filter(r=>r.at && !future(r)).sort((a,b)=>b.at-a.at));
  group('Linked items',rows.filter(r=>!r.at));
  if(incomplete)panel.append(el('p',{class:'org-muted',text:'Some notes or events could not be checked.'}));
  const address=email.value.trim();
  if (address && F.workspace?.contactMail) {
   const mail=button('Recent mail',()=>F.workspace.contactMail(address,{current:()=>live()&&panel.isConnected&&!profile.hidden&&email.value.trim()===address}));
   panel.append(mail);
  }
  if(panel.childElementCount>1)profile.append(panel);
 }
 function renderContact(){
  const ref=links.find(r=>r.app==='chats');
  profileHandle=ref&&friendFor?.(ref.id)?.handle;
  renderPersonProfile(profile,F,{value:read(),handle:profileHandle,saveState:saved,edit:{label:'Edit contact',run:()=>setEditing(true)},
   chat:ref?()=>F.nav.go(pathOf(ref)):null});
  timeline();
 }
 function setEditing(edit){
  form.hidden=!edit;profile.hidden=edit;saveButton.hidden=!edit;
  if(editButton)editButton.hidden=edit;
  if(kind==='people'){
   tools.hidden=!edit;
   if(edit)tools.prepend(saved);else renderContact();
  }
  if(!edit){
   if(kind==='people')return;
   const v=read(),fields=el('div',{class:'org-contact-details'});
    const date=v.allDay?new Date(v.startDate+'T12:00:00'):new Date(v.start),end=v.allDay?new Date(addDays(v.endDate,-1)+'T12:00:00'):new Date(v.end);
    fields.append(...[el('div',{},el('small',{text:v.allDay?'Date':'Starts'}),el('span',{text:date.toLocaleDateString([],{weekday:'long',day:'numeric',month:'long',year:'numeric'})+(v.allDay?' · All day':' · '+date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))})),(!v.allDay||v.endDate>addDays(v.startDate,1))?el('div',{},el('small',{text:'Ends'}),el('span',{text:end.toLocaleDateString([],{day:'numeric',month:'long'})+(v.allDay?'':' · '+end.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))})):null].filter(Boolean));
    if(v.description)fields.append(el('div',{},el('small',{text:'Details'}),el('span',{text:v.description})));
    profile.replaceChildren(el('span',{class:'org-empty-icon'},ui.icon('calendar')),el('h2',{text:v.title}),fields);
   renderLinks(links);
  }else{queueMicrotask(()=>{if(live()&&F.workspace?.active())title.focus({preventScroll:true})})}
 }
 const footer=el('div',{class:'org-toolbar org-editor-footer'},share,button('Save a copy to Files',()=>{if(!title.value.trim())throw Error('Add a title first.');return exportValue({...read(),id})}),remove);
 const extra=el('details',{class:kind==='people'?'org-extra org-people-extra':'org-extra'},el('summary',{text:kind==='notes'?'Linked items & actions':'More actions'}));
 if(kind==='notes'){const linksHead=linksBox.previousElementSibling;extra.append(linksHead,linksBox)}extra.append(footer);
 detail.replaceChildren(...[tools,profile,form,message,recovery,kind==='calendar'?button('Prepare invitation',()=>prepareInvitation({...checkedValue(),id})):null,extra].filter(Boolean));
 if(kind==='calendar'&&links.some(r=>r.app==='fitness'&&/^r-[\w-]{8,64}$/.test(r.id||''))&&F.workspace?.watchesCalendarEvent) {
  F.workspace.watchesCalendarEvent(id).then(matched=>{
   if(matched&&live()&&detail.contains(extra))
    extra.before(button('Open ride plan in Hive',()=>{if(live())F.nav.go('/hive/#ride-watch')}));
  }).catch(()=>{});
 }
 if(kind!=='notes')setEditing(!editorBase.version||dirty);else profile.hidden=true;
 if(kind==='people'&&editorBase.version){
  const c=createSystemClient(F,{prefix:'/api/organise/'});
  Promise.allSettled(['notes','calendar'].map(app=>c.request('list',{method:'POST',body:{kind:app,related:{app:'people',id},limit:12}}))).then(results=>{
   if(!live())return;
   incomplete=results.some(r=>r.status==='rejected'||r.value.cursor);
   reverse=results.flatMap(r=>r.value?.records||[]);
   if(!profile.hidden){profile.querySelector('.org-timeline')?.remove();timeline()}
  });
 }
status();queueMicrotask(()=>{if(live()&&F.workspace?.active()&&!form.hidden&&(!value.version||kind!=='notes')){title.focus({preventScroll:true});if(kind==='notes'&&title.value==='Untitled note')title.select()}});
 return{status,close,flush,dirty:()=>dirty,refreshFriend(){
  if(kind!=='people'||!live()||profile.hidden)return;
  const ref=links.find(r=>r.app==='chats');
  if(profileHandle!==(ref&&friendFor?.(ref.id)?.handle))renderContact();
 },destroy(){dead=true;clearTimeout(timer);detail.replaceChildren()}};
}
