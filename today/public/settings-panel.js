import { APPS, UNITS, DEVICE, devicePreference } from "./settings-index.js";
import { settingsService } from "./settings-service.js";
import { esc,G } from "./cards.js";

const tx=(title,sub)=>'<span class="tx"><b>'+esc(title)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':"")+"</span>";
const chev='<span class="chev">'+G.chev+'</span>';
const icon=app=>'<img class="sp-icon" width="32" height="32" alt="" src="'+(app==="hive"?"/hive.svg":"/apps/"+APPS[app].icon+".svg")+'">';
const target=id=>'/#settings='+id;
const link=(id,title,hint,app)=>'<a class="row go" href="'+target(id)+'">'+(app?icon(app):"")+tx(title,hint)+chev+'</a>';
const group=(title,html,sub="",action="",id="")=>html?'<section class="you-sec sp-block"><div class="sp-title"><h3>'+esc(title)+'</h3>'+
  (action?'<a href="'+target(id)+'">'+esc(action)+chev+'</a>':"")+'</div><div class="group glass">'+html+'</div>'+
  (sub?'<p class="you-foot">'+esc(sub)+'</p>':"")+'</section>':"";
const select=(attrs,title,sub,options,selected,label,inherit)=>'<label class="row pick">'+tx(title,sub)+
  '<span class="val" aria-hidden="true">'+esc(options[label])+G.down+'</span><select '+attrs+' aria-label="'+esc(title)+'">'+
  (inherit?'<option value=""'+(selected===""?' selected':'')+'>Use InFlite default ('+esc(options[inherit])+')</option>':'')+
  Object.entries(options).map(([v,t])=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(t)+'</option>').join("")+'</select></label>';
const toggle=(attrs,title,sub,value,app)=>'<label class="row">'+(app?icon(app):"")+tx(title,sub)+
  '<input type="checkbox" role="switch" class="switch" '+attrs+(value?" checked":"")+' aria-label="'+esc(title)+'"></label>';

function linksFor(id,enabled) {
  return Object.keys(DEVICE.links).filter(key=>{
    if(["events","rides"].includes(key)) {
      const dest=key==="events"?"calendar":"fitness";
      return enabled("weather") && enabled(dest) && ["connections","weather",dest].includes(id);
    }
    return enabled("hive") && (key!=="mailContext" || enabled("mail")) && ["connections","hive","mail"].includes(id);
  });
}
function localGroup(ctx,app,keys) {
  const rows=keys.map(key=>{
    const [name,opts,sub,source]=DEVICE[app][key];
    const value=devicePreference(ctx.view.user.id,app,key).get();
    const attrs='data-device="'+app+'" data-choice="'+key+'"';
    return typeof opts==="boolean"?toggle(attrs,name,sub,value,source):select(attrs,name,"",opts,value,value);
  });
  return rows.join("");
}
const slot=(app)=>'<div data-domain="'+app+'" aria-busy="true"><div class="sp-loading" role="status">Loading preferences…</div></div>';
const action=(key,title,sub)=>'<button type="button" class="row go" data-setting="'+key+'">'+tx(title,sub)+chev+'</button>';
const editor=(id,[page,title,hint])=>'<button type="button" class="row go" data-editor="'+id+'" data-page="'+page+'">'+tx(title,hint)+chev+'</button>';
export function panelHTML(id,ctx,available) {
  const enabled=app=>available.some(([name])=>name===app);
  const app=enabled(id)?APPS[id]:null;
  let html="",more="";
  if (id==="units") {
    html=Object.keys(UNITS).filter(enabled).map(slot).join("");
    if(enabled("calendar"))html+=group("Calendar",localGroup(ctx,"calendar",["week","time"]),"Applies to Calendar on this device.","Calendar settings","calendar");
    if(enabled("markets"))html+=group("Markets",editor("markets",["","Portfolio currency","Pounds · other currencies use today’s exchange rate."]));
    if(!html)html='<p class="you-foot">No apps with measurement preferences are available.</p>';
  } else if (id==="connections") {
    html=group("Services",(enabled("fitness")?editor("fitness",APPS.fitness.editors.find(([page])=>page==="devices")):"")+
      (ctx.life?action("calendars","Connected calendars","Subscriptions and imports"):"")+
      (enabled("hive")?editor("hive",APPS.hive.editors[0]):""));
  } else if (app) {
    if (app.account) html+=slot(id);
    if (id==="hive") {
      const keys=Object.keys(DEVICE.hive);
      html+=group("Today on this device",localGroup(ctx,id,["briefing"]))+
        group("Watch while using InFlite",localGroup(ctx,id,keys.filter(k=>k.startsWith("monitor"))))+
        group("Allow Hive Local to check",localGroup(ctx,id,keys.filter(k=>k!=="briefing"&&!k.startsWith("monitor"))));
    } else if (DEVICE[id]) html+=group("On this device",localGroup(ctx,id,Object.keys(DEVICE[id])));
    if (app.editors?.length) more+=group(app.account?"Preferences":"Settings",app.editors.map(e=>editor(id,e)).join(""));
    if (id==="calendar" && ctx.life) html+=group("Accounts",action("calendars","Connected calendars","Subscriptions and imports"));
    const alert={weather:["notify-weather","Rain, warnings and briefings"],fitness:["notifications","Morning briefing"],
      markets:["notifications","Price alerts and evening wrap"],chats:["notifications","New messages"],mail:["notify-mail","Incoming mail"]}[id];
    if(alert) {
      const inline=["weather","chats","markets"].includes(id);
      html+=group("Notifications",(inline?'<div data-alerts="'+id+'"></div>':"")+
        (id==="weather"?link(alert[0],"All places and briefings"):inline?"":link(alert[0],alert[1])),"","All alerts","notifications");
    }
  }
  const links=linksFor(id,enabled);
  if(links.length)html+=group(id==="connections"?"On this device":"Use with other apps",localGroup(ctx,"links",links),
    "Applies on this device. Changes to your plans and drafts still need your approval.",id==="connections"?"":"Connections","connections");
  if(id==="connections"){
    const sync=Object.keys(UNITS).filter(enabled);
    if(sync.length)html+=group("Preference sync",sync.map(key=>
      '<a class="row go" data-status="'+key+'" href="'+target(key)+'">'+icon(key)+tx(APPS[key].name,"Checking…")+chev+'</a>').join(""),
      "Checks your account preferences. Open an app’s settings to review any changes waiting to sync.");
  }
  if(id==="connections" && !html) html='<p class="you-foot">No connections are available on this device.</p>';
  return html+more;
}

function domainHTML(state,defaults,pending) {
  const {app,options}=state;
  let rows="";
  for (const [key,[name,choices]] of Object.entries(UNITS[app])) {
    const custom=Object.hasOwn(state.overrides,key);
    const selected=defaults?state.defaults[key]:custom?state.values[key]:"";
    const label=defaults?selected:state.values[key];
    const hint=defaults?(custom?APPS[app].name+" uses "+choices[state.values[key]]:""):(custom?APPS[app].name+" only":"InFlite default");
    rows+=select('data-choice="'+key+'" data-scope="'+(defaults?"default":"override")+'"',name,hint,choices,selected,label,!defaults&&state.defaults[key]);
  }
  const name=APPS[app].name;
  let content=group(defaults?(app==="weather"?"Weather & time":"Distance"):"Units",rows,
    defaults?"Defaults apply unless you choose an override in "+name+".":"Choose a value to override your InFlite default.",
    defaults?name:"Edit defaults",defaults?app:"units");
  if(!defaults)content+=app==="weather"?
    group("Forecast",toggle('data-scope="option" data-choice="tune"',"Local tuning","Adjust forecasts using local observations.",options.tune)):
    group("Training",toggle('data-scope="option" data-choice="ask"',"Morning check-in","Ask how I feel on Today.",options.ask)+
      select('data-scope="option" data-choice="maps"',"Ride maps","OpenFreeMap receives the area shown.",{tap:"On tap",always:"Always"},options.maps,options.maps));
  if (!pending)return content;
  const {key,scope,value}=pending.change;
  const [title,units]=UNITS[app][key];
  const line=title+" · "+(value===null?"Use InFlite default":units[value]+(scope==="default"?" by default":" in "+name));
  return '<div class="sp-notice" role="status"><b>'+esc(line)+'</b><p>'+(pending.conflict?
    'Your saved settings changed. Discard this request and review the current values.':'Waiting to sync. The last confirmed values are shown below.')+
    '</p><button type="button" data-discard>Discard</button>'+(pending.conflict?'':'<button type="button" data-sync>Try again</button>')+'</div>'+content;
}

// Draw quick controls from the same account snapshot as Notifications.
// Only the field being edited is submitted. Coordinates never enter the DOM.
async function quickAlerts(slot,ctx,live) {
  const id=slot.dataset.alerts;
  const failed=()=>{
    if(live())slot.innerHTML='<button type="button" class="row go" data-retry>'+tx("Reload alerts","Couldn’t check notification preferences.")+chev+'</button>';
  };
  let changes;
  function show(snapshot,restore) {
    if(!live())return;
    const rows=[];
    changes=[];
    const add=(label,hint,on,body)=>{
      rows.push(toggle('data-alert="'+changes.length+'"',label,hint,on));
      changes.push(body);
    };
    if(id==="weather"){
      for(const p of (snapshot.weather?.places||[]).slice(0,2)){
        for(const [key,label] of [["rain","Rain starting soon"],["warn","Official warnings"]]){
          add(label,p.name,p[key],on=>({weather:{place:{
            lat:p.lat,lon:p.lon,name:p.name,rain:!!p.rain,warn:!!p.warn,[key]:on
          }}}));
        }
      }
    }else if(id==="markets" && snapshot.markets){
      add("Price alerts","When a price you watch moves",!snapshot.markets.off,on=>({markets:{alerts:on}}));
      add("Evening wrap","Your holdings each weekday",snapshot.markets.wrap!==false,on=>({markets:{wrap:on}}));
    }else if(id==="chats" && snapshot.chat?.kinds){
      add("New messages","Show who wrote, never the words",snapshot.chat.kinds.messages,on=>({chat:{messages:on}}));
    }
    slot.innerHTML=rows.join("")||(id==="weather"?"":link("notifications","Manage notifications"));
    slot.hidden=!slot.innerHTML;
    for(const field of slot.querySelectorAll("[data-alert]")){
      const hint=field.closest("label").querySelector("small")?.textContent;
      if(id==="weather"&&hint)field.setAttribute("aria-label",field.getAttribute("aria-label")+" for "+hint);
      if(field.dataset.alert===restore)field.focus({preventScroll:true});
    }
  }
  async function load() {
    slot.innerHTML='<div class="sp-loading" role="status">Checking alerts…</div>';
    try{show(await ctx.call("/api/notify"));}catch{failed();}
  }
  slot.addEventListener("click",e=>{if(e.target.closest("[data-retry]")&&live())load()});
  slot.addEventListener("change",async e=>{
    const key=e.target.dataset.alert,change=changes?.[key];
    if(!live()||!change)return;
    for(const field of slot.querySelectorAll("input"))field.disabled=true;
    try{
      const result=await ctx.call("/api/notify",{method:"PATCH",body:change(e.target.checked)});
      if(!live())return;
      ctx.alertsSaved(result);
      show(result,key);
    }catch{failed();}
  });
  await load();
}

export function bindPanel(panel,ctx) {
  const {frame}=ctx,owner=ctx.view.user.id,signal=ctx.signal||frame.signal;
  const live=()=>panel.isConnected && !signal.aborted && ctx.active() && frame.session.view?.user?.id===owner;
  for(const row of panel.querySelectorAll("[data-status]")){
    const app=row.dataset.status,service=settingsService(frame);
    function status(){
      const pending=service.pending(app);
      if(live())row.querySelector("small").textContent=pending?.conflict?"Review a change":pending?"Waiting to sync":
        !navigator.onLine?"Offline":service.health(app)||"Unavailable";
    }
    const check=()=>navigator.onLine?service.read(app).then(status,status):status();
    window.addEventListener("online",check,{signal});
    window.addEventListener("offline",status,{signal});
    for(const event of ["inflite:settings-change","inflite:settings-status"])window.addEventListener(event,e=>{
      if(e.detail?.owner===owner&&e.detail.app===app)check();
    },{signal});
    check();
  }
  const alerts=panel.querySelector("[data-alerts]");
  if(alerts)quickAlerts(alerts,ctx,live);
  function local(field,value,undo=true) {
    if(!live())return;
    const {device:app,choice:key}=field.dataset;
    const pref=devicePreference(owner,app,key),before=pref.get();
    if(value===before)return;
    try{
      pref.set(value);
      if(field.type==="checkbox")field.checked=value;
      else {field.value=value;field.parentElement.querySelector(".val").firstChild.textContent=DEVICE[app][key][1][value];}
      if(undo)ctx.toast("Preference saved",{app:"settings",action:{label:"Undo",run:()=>{
        if(!live()||pref.get()!==value)return ctx.toast("Open Settings to review this preference.");
        local(field,before,false);
      }}});
    }catch{
      if(field.type==="checkbox")field.checked=before; else field.value=before;
      ctx.toast("This browser can’t save that choice.");
    }
  }
  panel.addEventListener("change",e=>{
    const el=e.target;
    if(el.dataset.device)local(el,el.type==="checkbox"?el.checked:el.value);
  });
  for(const node of panel.querySelectorAll("[data-domain]")){
    const app=node.dataset.domain,service=settingsService(frame),defaults=panel.dataset.panel==="units";
    let state,sequence=0,saving=false;
    function busy(on){
      node.setAttribute("aria-busy",String(on));
      for(const field of node.querySelectorAll("select,input,button"))field.disabled=on||!!(field.dataset.scope && service.pending(app));
    }
    function problem(error) {
      if(!live())return;
      node.innerHTML='<div class="sp-notice" role="alert"><b>'+esc(APPS[app].name)+'</b><p>'+
        esc(error.status===409?"Preferences changed elsewhere. Reload to review the latest values.":error.status===401?
          "Your account changed. Open Settings again.":navigator.onLine?"Couldn’t confirm your preferences. Check the saved values before trying again.":"Reconnect to load your preferences.")+
        '</p><button type="button" data-reload>Reload preferences</button></div>';
      busy(false);
    }
    function show(value,key) {
      if(!live())return;
      state=value;
      node.innerHTML=domainHTML(state,defaults,service.pending(app));
      busy(false);
      if(key)node.querySelector('[data-choice="'+key+'"]')?.focus({preventScroll:true});
    }
    async function refresh(fresh){
      const ticket=++sequence;
      busy(true);
      try{const value=await service.read(app,fresh);if(ticket===sequence)show(value);}
      catch(error){if(ticket===sequence)problem(error);}
    }
    async function change(key,scope,value,undo=true) {
      if(!live()||saving||!state)return;
      const old=scope==="option"?state.options[key]:scope==="default"?state.defaults[key]:state.overrides[key]??null;
      if(value===old)return;
      const revision=state.revision;
      saving=true;sequence++;busy(true);
      try{
        const result=await service.save(app,{revision,key,value,scope});
        if(!live())return;
        if(!result){show(state);ctx.toast("Saved on this device. Waiting to sync.");return;}
        show(result,key);
        if(undo)ctx.toast("Preference saved",{app:"settings",action:{label:"Undo",run:()=>{
          if(!live()||state?.revision!==result.revision)return ctx.toast("Open Settings to review the latest values.");
          change(key,scope,old,false);
        }}});
      }catch(error){problem(error);}
      finally{saving=false;}
    }
    node.addEventListener("change",e=>{
      const field=e.target,{scope,choice}=field.dataset;
      if(scope)change(choice,scope,field.type==="checkbox"?field.checked:field.value||null);
    });
    node.addEventListener("click",async e=>{
      const b=e.target.closest("button");if(!b||!live())return;
      try{
        if(service.busy(app))return;
        if(b.hasAttribute("data-discard"))await service.discard(app);
        if(b.hasAttribute("data-sync")){
          if(!navigator.onLine)return ctx.toast("Reconnect to sync this change.");
          busy(true);
          try{await service.resume();}finally{if(live())busy(false);}
        }
        if(b.hasAttribute("data-reload"))refresh(true);
      }catch(error){problem(error)}
    });
    for(const event of ["inflite:settings-change","inflite:settings-status"])window.addEventListener(event,e=>{
      if(live()&&!saving&&e.detail?.owner===owner&&e.detail.app===app)refresh(false);
    },{signal});
    refresh(false);
  }
}
