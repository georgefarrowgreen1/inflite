// One account-lived service connects explicit actions, Today and app discovery.
// Native modules keep ownership of content, unlock and send/confirm flows.
import {createSystemClient} from './system-client.js';
import {createActionsStore} from './actions-store.js';
import {loadStyles} from './modules.js';
import {deviceId} from './device-id.js';
import {hasRideOverview} from '../cards.js';
export async function createSystem350(F,options){
 const client=createSystemClient(F),live=client.live,ui=F.ui,el=ui.el;
 await loadStyles('/roof/system350.css');if(!live())return null;
 let actionsUI=null,uiLoad=null,readError='',refreshing=false,focusLoaded=false,dismissed=new Set(),gone=false;
 const root=options.today,panel=el('section',{class:'system350 s350-today','aria-label':'For your day',hidden:true});
 async function views(){if(actionsUI)return actionsUI;uiLoad||=import('./actions-ui.js').then(m=>live()?actionsUI=m.createActionsUI(F,{store,files:options.files,client,openSource:options.openSource}):null);return uiLoad}
 const store=await createActionsStore(F,client,{activity:options.activity,onReview:id=>views().then(v=>live()&&v?.queue(id)),onSaved:(intent,action)=>{if(!live())return;
   window.dispatchEvent(new Event('inflite:reminders-change'));const done=intent.body.status==='done',deleted=intent.body.status==='deleted';F.toast(done&&action.recurrence?'Completed · next reminder scheduled':done?'Reminder completed':deleted?'Reminder deleted':'Reminder saved',{action:done&&!action.recurrence||deleted?{label:'Undo',run:()=>{if(live())store.update(action,{status:'open'}).catch(e=>{if(live())F.toast(e.message)})}}:null})}});if(!live()||!store){panel.remove();return null}
 const openList=()=>views().then(v=>live()&&v?.list()),openTask=id=>views().then(v=>live()&&v?.detail(id)),capture=(source=null,{current=live,...options}={})=>views().then(v=>live()&&current()&&v?.form(null,{source,...options}));
 async function devices(){const m=await import('./devices-ui.js');return live()?m.openDevices(F,client):null}
 function recommendations(){
  const answer=options.day?.(),cards=answer?.cards||{},out=[],now=Date.now(),fresh=Number.isFinite(answer?.at)&&Math.abs(now-answer.at)<30*60000;
  if(!fresh)return out;
  const fitness=cards.fitness,best=fitness?.best,day=fitness?.day||new Date().toISOString().slice(0,10);
  if(hasRideOverview(fitness)&&best?.said){const id='ride:'+day,span=!best.poor&&typeof best.span==='string'&&best.span?best.span.replace(/\s*[–-]\s*/,' – '):'';out.push({id,app:'fitness',glyph:'ride',title:best.poor?'Review your ride conditions':'A weather window for your ride',kicker:best.poor?'Ride conditions':'Ride window'+(typeof best.rating==='string'&&best.rating?' · '+best.rating:''),headline:span||best.said,why:best.sub||'',hours:{grid:best.grid,start:best.start,end:best.end,poor:!!best.poor,tz:fitness.tz},label:'Review ride',run:()=>import('./ride-overview.js').then(m=>live()&&m.openRideOverview(F,options.day?.()?.cards||{},{planEvent:options.planEvent}))})}
  const dividend=cards.markets?.dividend;if(Number.isFinite(dividend?.at)&&dividend.at>=now-864e5&&dividend.at<=now+7*864e5)out.push({id:'income:'+new Date(dividend.at).toISOString().slice(0,10),app:'markets',glyph:'trend',title:'Income coming up',kicker:'Income coming up',headline:String(dividend.name||'A dividend'),why:'Expected around '+new Date(dividend.at).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'}),label:'Review in Markets',run:()=>options.openSource({app:'markets'})});
  const mail=options.snapshots?.().get('mail');if(mail?.status==='ready'&&(mail.availability?.draft||mail.drafts>0))out.push({id:'draft:mail',app:'mail',glyph:'compose',title:'Finish your draft in Mail',kicker:'Unfinished in Mail',headline:'Finish your draft',why:'Mail has unfinished work ready for review.',label:'Open Mail',run:()=>options.openSource({app:'mail',id:mail.draftId||null})});
  return out.filter(x=>!dismissed.has(x.id)).slice(0,2);
 }
 // A suggestion from an app: the whole card opens it; ✕ puts it away for today (at once, and back again if the account
 // can't keep that).
 function suggestion(item){
  const strip=item.hours?hours(item.hours):null;
  const main=el('button',{type:'button',class:'s350-sugg-main',data:{s350Focus:item.id+':open'},on:{click:item.run}},
   el('span',{class:'s350-sugg-top'},
    el('span',{class:'s350-sugg-ic','aria-hidden':'true'},ui.icon(item.glyph||'sparkle')),
    el('span',{class:'s350-sugg-tx'},el('span',{class:'s350-sugg-kicker',text:item.kicker||item.title}),el('strong',{class:'s350-sugg-headline',text:item.headline||item.title}),item.why?el('span',{class:'s350-sugg-why',text:item.why}):null)),
   strip,
   el('span',{class:'s350-sugg-go'},el('span',{text:item.label}),ui.icon('chev')));
  const close=ui.iconBtn('x',{label:'Dismiss '+item.title,run:()=>dismiss(item,card)});close.classList.add('s350-sugg-dismiss');close.dataset.s350Focus=item.id+':dismiss';
  const card=el('article',{class:'s350-suggestion',data:{app:item.app||null,poor:item.hours?.poor?'true':null},'aria-label':item.title},main,close);
  return card;
 }
 // (each daylight hour coloured by how good it is, Fitness's ratings as Today's ride card has them, the best window
 // outlined and now marked: a picture of what the words already say, so it's hidden from screen readers)
 function hours({grid,start,end,poor,tz}){
  const g=(Array.isArray(grid)?grid:[]).filter(x=>x&&Number.isFinite(x.t));if(g.length<3)return null;
  const HR=36e5,n=g.length,t0=g[0].t,pos=t=>Math.max(0,Math.min(100,(t-t0)/(n*HR)*100)),set=(node,k,v)=>(node.style.setProperty(k,String(v)),node);
  const cells=set(el('span',{class:'s350-hours-cells'}),'--n',n);for(const x of g){const r=String(x.rating||'').toLowerCase();cells.append(el('i',{class:['great','good','fair','poor'].includes(r)?r:'fair'}))}
  const bar=el('span',{class:'s350-hours-bar'},cells);
  if(!poor&&Number.isFinite(start)&&Number.isFinite(end)&&end>start){bar.append(set(set(el('span',{class:'s350-hours-win'}),'--x',pos(start)),'--w',pos(end)-pos(start)))}
  const p=(Date.now()-t0)/(n*HR)*100;if(p>0&&p<100)bar.append(set(el('span',{class:'s350-hours-now'}),'--x',p));
  let hm;try{hm=new Intl.DateTimeFormat(undefined,{hour:'2-digit',hourCycle:'h23',...(tz?{timeZone:tz}:{})})}catch(_){hm=new Intl.DateTimeFormat(undefined,{hour:'2-digit',hourCycle:'h23'})}
  const axis=el('span',{class:'s350-hours-axis'},el('span',{text:hm.format(t0)}),el('span',{text:hm.format(t0+Math.round(n/2)*HR)}),el('span',{text:hm.format(t0+n*HR)}));
  return el('span',{class:'s350-hours','aria-hidden':'true'},bar,axis);
 }
 async function dismiss(item,card){
  if(dismissed.has(item.id))return;dismissed.add(item.id);
  const next=card.nextElementSibling?.querySelector?.('.s350-sugg-main')||panel.querySelector('.s350-add');
  const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;card.classList.add('s350-leaving');
  setTimeout(()=>{if(!live()||!dismissed.has(item.id))return;paint();(panel.querySelector('[data-s350-focus="'+CSS.escape(next?.dataset?.s350Focus||'new')+'"]')||panel.querySelector('.s350-add'))?.focus({preventScroll:true})},quiet?0:200);
  try{await client.request('focus-dismiss',{method:'POST',body:{id:item.id}})}
  catch(e){if(!live())return;dismissed.delete(item.id);const back=panel.contains(document.activeElement)||document.activeElement===document.body;paint();if(back)panel.querySelector('[data-s350-focus="'+CSS.escape(item.id+':open')+'"]')?.focus({preventScroll:true});F.toast(e.message||'That suggestion could not be put away.')}
 }
 function paint(){
  if(!live()||gone)return;const focused=panel.contains(document.activeElement)?document.activeElement?.dataset?.s350Focus:null;
  const values=store.snapshot().filter(a=>a.status==='open'&&(a.dueAt==null||a.dueAt<Date.now()+2*864e5)).sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity)||b.createdAt-a.createdAt),queued=store.queued();
  if(!values.length&&!queued.length&&!recommendations().length){panel.remove();return}panel.hidden=false;if(panel.parentNode!==root)root.append(panel);
  const recs=recommendations(),overdue=values.filter(a=>a.dueAt!=null&&a.dueAt<Date.now()).length,shown=Math.min(values.length,3);
  const summary=[shown?shown+(shown===1?' reminder':' reminders'):'',overdue?overdue+' overdue':'',recs.length&&shown<3?Math.min(recs.length,3-shown)+(Math.min(recs.length,3-shown)===1?' suggestion':' suggestions'):''].filter(Boolean).join(' · ');
  const add=ui.iconBtn('plus',{label:'New reminder',run:()=>capture()});add.classList.add('s350-add');add.dataset.s350Focus='new';
  const header=el('header',{class:'s350-head'},el('div',{class:'s350-head-tx'},el('h2',{text:'For your day'}),summary?el('p',{class:'s350-head-sub',text:summary}):null),add);panel.replaceChildren(header);
  if(readError)panel.append(el('div',{class:'s350-inline-status',role:'status'},el('span',{text:readError}),ui.btn('Retry',{small:true,run:refresh})));
  if(queued.length)panel.append(ui.btn(queued.length+' changes kept on this device',{small:true,run:()=>views().then(v=>live()&&v?.queue())}));
  if(actionsUI){for(const a of values.slice(0,3)){const row=actionsUI.row(a);row.querySelector('.s350-row-main').dataset.s350Focus=a.id+':open';row.querySelector('.ifl-icon-btn')?.setAttribute('data-s350-focus',a.id+':complete');panel.append(row)}}else if(values.length)views().then(()=>paint());
  for(const item of recs.slice(0,Math.max(0,3-shown)))panel.append(suggestion(item));
  if(!values.length&&!recs.length&&!readError)panel.append(el('p',{class:'s350-muted',text:'Keep a reminder here, or make one from Mail, Chats, Fitness or Files.'}));
  const all=el('button',{type:'button',class:'s350-all',data:{s350Focus:'all'},on:{click:openList}},el('span',{text:'All reminders'}),values.length>shown?el('span',{class:'s350-all-n',text:String(values.length)}):null,ui.icon('chev'));
  panel.append(all);
  if(focused)panel.querySelector('[data-s350-focus="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
 }
 async function refresh(){if(!live()||refreshing)return;refreshing=true;try{await store.load({view:'today'});if(!live())return;readError='';if(!focusLoaded){try{const r=await client.request('focus');if(live()){dismissed=new Set(r.dismissed||[]);focusLoaded=true}}catch(_){}}}catch(e){if(live())readError=navigator.onLine===false?'Reminders are kept on this device. Connect to refresh.':'Reminders could not refresh.'}finally{refreshing=false;paint()}}
 const timer=setInterval(()=>{if(live()&&document.visibilityState==='visible'&&F.route?.tab==='today')refresh()},60000);timer.unref?.();
 let lastRead=Date.now();const offStore=store.subscribe(()=>{paint();options.onChange?.()}),offVisible=F.on('visible',()=>{if(Date.now()-lastRead>30000){lastRead=Date.now();refresh()}});
 const route=r=>{if(!live()||r?.kind!=='tab'||r.tab!=='you')return;if(r.arg==='reminders')openList();else if(r.arg==='remembered')devices();else if(/^action-[\w-]{32}$/.test(r.arg||''))openTask(r.arg.slice(7))};const offRoute=F.on('route',route);
 const searchProvider={id:'reminders350',group:'Reminders',order:12,search:async(q,lease={})=>{
  const text=q.trim();if(text.length<2||!live())return [];
  const entries=[...(/remind|task|todo/i.test(text)?[{title:'New reminder',sub:'Create a linked action',run:()=>live()&&capture()}]:[]),...(/device|privacy|remember/i.test(text)?[{title:'Remembered devices',sub:'Continuation and encrypted draft copies',run:()=>live()&&devices()}]:[])];
  try{const found=await store.search(text,lease);if(live())entries.push(...found.slice(0,8).map(a=>({title:a.title,sub:a.status==='done'?'Completed reminder':'Reminder',icon:'today',run:()=>live()&&openTask(a.id)})))}catch(_){if(live())entries.push({title:'Open reminders',sub:'Connect to search all saved reminders',run:openList})}return entries;
 }};
 const offTask=F.systemTasks?.register?.(store,{signal:F.signal})||(()=>{});F.signal.addEventListener('abort',()=>{gone=true;clearInterval(timer);offStore();offVisible();offRoute();offTask();panel.remove()},{once:true});
 paint();refresh();route(F.route);return {search:(q,lease)=>searchProvider.search(q,lease),capture,openList,openTask,devices,refresh,update:paint,store,client,device:()=>deviceId(client.owner)};
}
