import {assistant,workflows,reviewed} from "./local-capabilities.js";
import {plan,stamp,recall,changeMemory} from "./local-planner.js";
import {workspaceData as cards} from "./local-cards.js";
import {today,dateAt,timeTrial,optional} from "./local-goals.js";
import {memoryVault,analyseDocument,compareDocuments,readDocument} from "./local-private.js";
import {deviceBudget,watchLabels} from "./local-intelligence.js";
import {voiceBook,voiceText,voiceRows} from "./local-voice.js";

const names={mail:"Mail",chats:"Chats",weather:"Weather",calendar:"Calendar",fitness:"Fitness",markets:"Markets",reminders:"Reminders",rides:"Saved route"};
const prompts={morning:"Morning briefing",inbox:"Inbox review",training:"Plan my training week",markets:"Review my portfolio",race:"Compare race times this weekend"};
const two=n=>String(n).padStart(2,"0");
const time=m=>two(Math.floor(m/60))+":"+two(m%60);
const date=ms=>new Date(ms).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
const editors=ctx=>ctx.fw?.workspace?.localTools?.editors();
const validId=id=>typeof id==="string" && /^[\w-]{1,64}$/.test(id);
const thread=input=>({app:"mail",view:"conversation",threadId:input.threadId,messageId:input.messageId});
const highPriority=text=>/\b(?:overdue|due|warning|urgent|reply|deadline|cancelled|today|security)\b/i.test(text);

async function documentReview(file,ctx){
  const {text,partial}=await readDocument(file,await deviceBudget(),ctx.signal,ctx.fw?.readPdfText);
  const report=analyseDocument(text);
  const lines=report.lines.slice(0,8);
  const summary=await ctx.answer(lines,"Summarise the key points and any deadlines in this document.");
  return {name:file.name,partial,report,summary:summary||lines.slice(0,3).join("\n").slice(0,720)};
}

export async function workspaceData(input,ctx) {
  const {kind}=input,{data,signal,current,fw,allowed}=ctx;
  const result=(text,fields={})=>({text,kind,render:draw,ctx,...fields});
  const native=async(step)=>{
    const response=await cards(step,ctx);
    return {...response,render:options=>response.render({...options,input:step})};
  };
  if(kind==="training" && workflows.training.apps.every(allowed)){
    const week=await native({...input,action:"workspace",kind:"coach"});
    return {...week,render:o=>{
      week.render(o);
      o.card.append(o.control("Schedule weekly review",()=>o.next(assistant("routines",{schedule:"training"}),"Schedule weekly review")));
    }};
  }
  if(kind==="contact"){
    if(!allowed("people"))return result("Enable People to view a relationship summary.");
    const response=await native({...input,action:"workspace",kind:"person"});
    const facts=await recall(ctx,input.query).catch(e=>optional(e,signal));
    const saved=facts?.rows.filter(r=>r.kind==="memory" && r.title.toLowerCase().includes(input.query.toLowerCase()))||[];
    const source=response.matches.map(r=>r.title+(r.sub?" · "+r.sub:""));
    const summary=source.length?await ctx.answer(source,"Summarise the recent contact history. Flag uncertain name matches."):null;
    return {...response,text:[response.text,summary,saved.length?"Your saved context\n"+saved.map(r=>r.title).join("\n"):""].filter(Boolean).join("\n\n")};
  }
  if(Object.hasOwn(workflows,kind)) {
    const review=await plan(input,ctx);
    return result(review.text,{...review,at:Date.now()});
  }
  switch(kind) {
    case "explain":return result(input.reason||"I don’t have a verified reason for that choice.");
    case "routines":{
      const list=await ctx.schedules({op:"list"}).catch(e=>optional(e,signal));
      return result(input.schedule?"Review schedule":"Routines",{list});
    }
    case "recall":{
      const found=await recall(ctx,input.query);
      if(input.pending)found.rows=found.rows.filter(r=>["pending action","commitment"].includes(r.category));
      return result(input.fact?"Review this memory before saving it.":found.rows.length?found.rows.length+(found.semantic?" matches ranked by Meaning":" saved items"):"No saved matches.",found);
    }
    case "find":{
      // Hive 9.5: the personal index, read by meaning on this device; the answer only from what it found.
      let found;
      try { found=await ctx.index(input.query); }
      catch(e) {
        signal.throwIfAborted();
        if(e?.message==="index-off")return result("The index is off. Turn on “Index Notes, People, Calendar and History” in Hive settings.",{rows:[],off:true});
        if(e?.message==="missing")return result("Download Search & highlights in Hive settings, and Hive builds your index while it’s open.",{rows:[],off:true});
        throw e;
      }
      const lines=found.rows.map(r=>({notes:"Note",people:"Person",calendar:"Event",history:"Conversation"})[r.app]+": "+r.line);
      const summary=lines.length?await ctx.answer(lines,input.query).catch(e=>optional(e,signal)):null;
      const head=found.rows.length?found.rows.length+(found.rows.length===1?" match":" matches")+" from your index":
        found.count?"Nothing in your index matches that closely.":"Your index is still empty. Hive builds it while it’s open.";
      return result(summary?head+"\n\n"+summary:head,{rows:found.rows,partial:!found.complete,summary:!!summary});
    }
    case "voice":{
      const rows=await voiceBook(ctx.owner,current).list();
      return result(input.sample?"Review this example before Hive keeps it.":rows.length?rows.length+" of your messages show Hive how you write.":"Add a few messages you’ve written, and Hive writes drafts and rewrites the way you do.",{rows});
    }
    case "settings":{
      const settings=await Promise.all(Object.entries(watchLabels).map(async([key,title])=>({key,title,on:await fw?.hiveWatch?.(key)})));
      return result("Choose what Hive watches in Today on this device.",{settings:settings.filter(r=>typeof r.on==="boolean")});
    }
    case "threads":{
      const record=await data(thread(input));
      const summary=await ctx.answer(record.rows.map(r=>r.sender+" · "+r.text),"Summarise this email thread. What still needs an answer?");
      return result("Mail · "+record.rows.length+" of "+record.total+" messages, newest first.",{record,summary});
    }
    case "attachment":{
      const part=await data({...thread(input),view:"attachment",attachmentId:input.attachmentId});
      const bytes=Uint8Array.from(atob(part.encoded),ch=>ch.charCodeAt(0));
      if(!bytes.length || bytes.length!==part.ref.size)throw Error("changed");
      const doc=await documentReview(new File([bytes],part.ref.name),ctx);
      return result("Mail attachment · "+doc.name,{docs:[doc]});
    }
    case "chat":{
      const {items}=await data({app:"chats"});
      if(!items.length)return result("No unread direct chats were returned.");
      const chat=await fw?.hiveTools?.()?.chat();
      if(!current() || chat?.state!=="ready")return result("Unlock Chats on this device to read waiting messages.",{unlock:true});
      const digest=await chat.waiting({ids:items.map(i=>i.id).filter(validId).slice(0,6)});
      const rows=digest.filter(r=>r.said && items.some(i=>i.id===r.id)).map(r=>({...r,title:items.find(i=>i.id===r.id).title}));
      return result(rows.length?"Chats · Waiting message previews from "+rows.length+" of "+items.length+" conversations.":"No readable previews. Open Chats to review the messages.",{rows,chat,unlock:!rows.length});
    }
    case "alerts":{
      const notices=fw?.hiveTools?.()?.notices();
      if(!notices)throw Error("unavailable");
      const rows=notices.map(n=>({...n,priority:highPriority(n.title)})).sort((a,b)=>+b.priority-+a.priority || b.at-a.at);
      return result(rows.length?"Unread notifications · Urgent first":"No unread notifications in the current list.",{rows});
    }
    case "drive":{
      const editor=await editors(ctx);
      const files=await editor.recentFiles(signal,true).catch(e=>optional(e,signal));
      if(!files)return result("Recent files unavailable.",{files:[],editor});
      return result("Select up to two files.",{files,editor});
    }
    case "documents":{
      if(!allowed("files") || !input.files?.length || input.files.length>2)throw Error("permission");
      const editor=await editors(ctx),docs=[],limits=await deviceBudget();
      for(const item of input.files){
        if(!current() || !item.size || item.size>limits.bytes || !/\.(txt|md|csv|pdf)$/i.test(item.title))throw Error("size");
        docs.push(await documentReview(await editor.readFile(item,signal,current),ctx));
      }
      return result(docs.length===2?"Document comparison · lines unique to each file":"Document review",{docs,diff:docs.length===2?compareDocuments(...docs.map(d=>d.report)):null});
    }
    case "edit":{
      const {items}=await data({app:"notes"});
      return result(items.length?"Choose a note to edit, or select two to create a combined copy.":"No recent notes found.",{items});
    }
    case "move":{
      const range=today(dateAt(new Date(),input.offset||0)),list=await data(range);
      const rows=list.events.filter(e=>validId(e.id) && e.end>Date.now()).map(e=>({...e,overlaps:list.events.filter(b=>b!==e && (b.allDay || e.start<b.end && e.end>b.start))}));
      return result(date(range.from)+" · "+(rows.length?"Review times for your editable events.":"No upcoming timed events you can move.")+(list.partial?" Calendar coverage is incomplete.":""),{rows});
    }
    default:throw Error("unsupported");
  }
}

function el(tag,text,cls) {
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function panel(parent,title,sub,fold=false) {
  const box=el(fold?"details":"section",null,"h7-group");
  box.append(el(fold?"summary":"strong",title));
  if(sub)box.append(el("div",sub,"h7-detail"));
  parent.append(box);
  return box;
}
function field(parent,title,value,type="text") {
  const label=el("label",title,"h7-field");
  const input=el(type==="area"?"textarea":type==="select"?"select":"input");
  if(input.tagName==="INPUT")input.type=type;
  if(type!=="select")input.value=value??"";
  label.append(input);parent.append(label);
  return input;
}
function select(parent,title,choices,value){
  const input=field(parent,title,null,"select");
  for(const [key,name] of choices)input.add(new Option(name,String(key)));
  input.value=String(value);return input;
}
function actions(parent){
  const box=el("div",null,"h7-actions");parent.append(box);return box;
}
const error=(status,text)=>{status.textContent=text;return undefined;};
function review(o,parent,label,summary,apply,{send=false}={}) {
  parent.append(o.control(label,()=>{
    const preview=summary();
    if(!preview)return;
    o.card.querySelector(".h7-approval")?.remove();
    const box=panel(parent,"Awaiting approval",preview);
    box.classList.add("h7-approval");
    const cancel=()=>box.remove();
    const accept=o.control(send?"Confirm send":"Confirm change",async ev=>{
      if(!ev.isTrusted || !o.current() || !box.isConnected)return;
      if(summary()!==preview){cancel();return error(o.status,"The details changed. Review them again.");}
      try {
        const receipt=await apply();
        if(!o.current())return;
        if(!receipt)throw Error("unverified");
        o.done(receipt);
      }catch(err){
        cancel();
        if(err?.message==="clash")return error(o.status,"Calendar is incomplete or another event overlaps. Choose another time or check Calendar.");
        if(o.current())error(o.status,send?"Delivery unconfirmed. Check the conversation before retrying.":"Couldn’t verify this change. Refresh the review before trying again.");
      }
    });
    accept.classList.add("local-confirm");
    actions(box).append(accept,o.control("Cancel",cancel));
    accept.focus({preventScroll:true});
    box.scrollIntoView({block:"nearest"});
  }));
}
function draw(o) {
  const {input,extra:x,card,control,open,next,fw,status}=o;
  card.classList.add("h7");
  card.dataset.kind=input.kind;
  o.canWrite=()=>o.current() && fw?.localAllowed?.("drafts")!==false;
  const {kind}=input;
  if(x.at)card.append(el("small","Checked "+stamp(x.at)));
  if(kind==="routines")return scheduleCard(o);
  if(kind==="recall")return memories(o);
  if(kind==="voice")return voiceCard(o);
  if(kind==="find")return findCard(o);
  if(kind==="settings"){
    for(const row of x.settings) {
      const box=panel(card,row.title,row.on?"On":"Off");
      review(o,box,row.on?"Turn off":"Turn on",()=>row.title+" · "+(row.on?"Off":"On"),async()=>{
        if(await fw.hiveWatch(row.key)!==row.on)return;
        if(await fw.hiveWatch(row.key,!row.on)===!row.on)return row.title+" · "+(row.on?"Off":"On")+" on this device.";
      });
    }
    if(!x.settings.length)card.append(control("Open Settings",()=>open("settings")));
    return;
  }
  if(kind==="threads")return mailCard(o);
  if(kind==="drive")return driveCard(o);
  if(x.docs)return documentCard(o);
  if(kind==="edit")return noteCard(o);
  if(kind==="move")return calendarCard(o);
  if(kind==="chat"){
    if(x.unlock)card.append(control("Open Chats",()=>open("chats")));
    for(const row of x.rows||[]){
      const box=panel(card,row.title+" · "+stamp(row.at),row.said);
      if(o.canWrite()){
        const text=field(box,"Reply to "+row.title,"","area");text.maxLength=1800;
        review(o,box,"Review reply",()=>text.value.trim()?"To "+row.title+"\n"+text.value.trim():error(status,"Write your reply first."),async()=>{
          if(!o.canWrite() || x.chat.state!=="ready")return;
          const result=await x.chat.reply(row.id,text.value.trim());
          if(result?.ok)return "Chats accepted your reply to "+row.title+". Check delivery in Chats.";
        },{send:true});
      }
    }
  }
  if(kind==="alerts")for(const row of x.rows){
    const box=panel(card,row.app+" · "+stamp(row.at),row.title);
    const bar=actions(box);
    if(o.canWrite())for(const [key,label] of [["read","Mark read"],["snooze","Snooze 1 hour"],["dismiss","Dismiss"]]) {
      review(o,bar,label,()=>label+" · "+row.title,async()=>{
        if(!o.canWrite())return;
        const result=await row.apply(key);
        if(result==="queued")return "Dismissal requested. Use Undo in Notifications to restore it.";
        if(result===true)return (key==="read"?"Marked as read":"Snoozed for one hour")+" · "+row.title;
      });
    }
  }
  if(x.options)raceCard(o);
  if(x.checks){
    card.classList.add("routine-results");
    for(const check of x.checks)checkResult(o,check);
  }
  if(x.reason)panel(card,"Why this answer?",x.reason,true);
  if(kind==="explain")card.hidden=true;
  if(workflows[kind]){
    const bar=actions(card);
    bar.append(control("Check again",()=>next(reviewed(kind,x.ctx.allowed),prompts[kind])),
      control("Schedule",()=>next(assistant("routines",{schedule:kind}),"Schedule this review")));
  }
}

function routineGlyph(name) {
  const paths={
    play:"M6 5.6a1.6 1.6 0 0 1 2.4-1.4l11 6.4a1.6 1.6 0 0 1 0 2.8l-11 6.4A1.6 1.6 0 0 1 6 18.4Z",
    schedule:"M21 11a9 9 0 1 0-10 10 M12 7v5l2 1 M18 15v6m-3-3h6",
    scheduled:"M21 11a9 9 0 1 0-10 10 M12 7v5l2 1 M14 18l2.5 2.5L22 15",
    close:"m6 6 12 12M18 6 6 18",
    reminders:"M5 16c3-5 0-11 7-11s4 6 7 11H5zm5 3q2 3 4 0M12 3v2",
    rides:"M6 6h10a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h10M6 6a1 1 0 1 1-2 0 1 1 0 1 1 2 0m14 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0"
  };
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  path.setAttribute("d",paths[name]);
  path.setAttribute("fill",name==="play"?"currentColor":"none");
  if(name!=="play"){
    path.setAttribute("stroke","currentColor");
    path.setAttribute("stroke-width","1.8");
    path.setAttribute("stroke-linecap","round");
    path.setAttribute("stroke-linejoin","round");
  }
  svg.append(path);
  return svg;
}

function routineSources(apps) {
  const row=el("span",null,"routine-sources");
  row.setAttribute("role","img");
  row.setAttribute("aria-label",apps.map(app=>names[app]).join(", "));
  for(const app of apps){
    const tile=el("span");
    tile.title=names[app];
    tile.dataset.app=app;
    if(app==="reminders" || app==="rides")tile.append(routineGlyph(app));
    else {
      const image=el("img");
      image.alt="";
      image.src="/apps/"+(app==="chats"?"chat":app)+".svg";
      tile.append(image);
    }
    row.append(tile);
  }
  return row;
}

function checkResult(o,check) {
  const {card,control,next,open,fillMailPreview}=o;
  const {app,name,value,checked}=check;
  const box=el("section",null,"h7-group");
  const title=el("div",null,"routine-result-heading");
  card.append(box);
  box.append(title);
  const icon=routineSources([app]);
  icon.setAttribute("aria-hidden","true");
  title.append(icon,el("strong",name));
  const action=app==="chats"?control("Read waiting chats",()=>next(assistant("chat"),"Read waiting chats")):
    app==="calendar"?control("Check conflicts",()=>next(assistant("move"),"Check calendar conflicts")):
    control("Open "+names[app],()=>open(app));
  title.append(action);
  const items=checked && app==="mail" && value.items;
  const previews=items?.length;
  const text=checked?value.text:check.reason;
  box.append(el("div",previews?text.split("\n")[0]:text,"h7-detail"));
  if(!previews)return;
  for(const [i,item] of items.entries()){
    const row=el("div",null,"local-reference local-mail-item");
    const canRead=validId(item.id) && validId(item.messageId);
    const read=canRead?control("Read "+(i+1)+" · "+item.sender,()=>next(assistant("threads",{threadId:item.id,messageId:item.messageId}),"Read conversation")):el("div");
    read.classList.add("local-mail-read");
    if(canRead)read.replaceChildren(el("span","Read conversation","sr-only"));
    fillMailPreview(read,item);
    row.append(read);
    box.append(row);
  }
  if(value.review)box.append(el("small",value.review));
}

function scheduleCard(o) {
  const {card,extra:x,input,next,control,current}=o;
  const days=["Every day","Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const first=input.schedule||input.highlight;
  const all=Object.keys(workflows).sort((a,b)=>+(b===first)-+(a===first));
  let collapse;
  if(!x.list)card.append(el("small","Scheduling unavailable."));
  for(const kind of all) {
    const recipe=workflows[kind],existing=x.list?.find(r=>r.kind===kind);
    const box=el("section",null,"routine"),head=el("div",null,"routine-head");
    box.dataset.routine=kind;
    const label=el("div",null,"routine-label");
    label.append(el("h3",recipe.title));
    const sources=recipe.apps.map(app=>names[app]).join(" · ");
    if(existing){
      const when=(existing.weekday===-1?"Daily":days[existing.weekday+1].slice(0,3))+" · "+time(existing.minute);
      label.append(el("small",when+(existing.zone!==zone?" "+existing.zone:""),"routine-when"));
    }else label.append(routineSources(recipe.apps));
    const runLabel="Run "+recipe.title.toLowerCase();
    const run=control(runLabel,()=>next(reviewed(kind,x.ctx.allowed),prompts[kind]));
    run.classList.add("routine-play");
    run.title=runLabel;
    run.setAttribute("aria-label",runLabel);
    run.setAttribute("aria-description",sources);
    run.replaceChildren(routineGlyph("play"),el("span","Run","routine-control-label"));
    head.append(label,run);
    box.append(head);
    card.append(box);
    if(!x.list)continue;

    const details=el("div",null,"routine-editor");
    details.id="schedule-"+crypto.randomUUID();
    details.hidden=true;
    const toggle=el("button",null,"routine-schedule");
    toggle.type="button";
    toggle.setAttribute("aria-controls",details.id);
    head.insertBefore(toggle,run);
    box.append(details);
    const setOpen=open=>{
      if(open){
        collapse?.();
        collapse=()=>setOpen(false);
      }else if(!details.hidden)collapse=null;
      details.hidden=!open;
      if(!open)details.querySelector(".h7-approval")?.remove();
      toggle.title=(open?"Close schedule":existing?"Edit schedule":"Set schedule")+" for "+recipe.title;
      toggle.setAttribute("aria-label",toggle.title);
      toggle.setAttribute("aria-expanded",String(open));
      toggle.replaceChildren(routineGlyph(open?"close":existing?"scheduled":"schedule"),
        el("span",open?"Close":existing?"Edit schedule":"Schedule","routine-control-label"));
    };
    toggle.addEventListener("click",()=>{
      setOpen(details.hidden);
      box.scrollIntoView({block:"nearest"});
    });
    box.addEventListener("keydown",event=>{
      if(event.key!=="Escape" || details.hidden)return;
      event.stopPropagation();
      setOpen(false);
      toggle.focus();
    });
    setOpen(kind===first);
    details.append(el("small",sources,"routine-apps"));
    if(existing)details.append(el("small","Current schedule expires "+date(existing.expires)+"."));
    const fields=el("div",null,"routine-fields");
    details.append(fields);
    const day=select(fields,"Repeat",days.map((d,i)=>[i-1,d]),(kind===input.schedule?input.weekday:null)??existing?.weekday??recipe.weekday);
    const clock=field(fields,"Time",time((kind===input.schedule?input.minute:null)??existing?.minute??recipe.minute),"time");
    const schedule=()=>({op:"save",kind,version:existing?.version||"",weekday:+day.value,minute:Number(clock.value.slice(0,2))*60+Number(clock.value.slice(3,5)),zone});
    const source=kind==="markets"?"Markets":["training","race"].includes(kind)?"Fitness":"Mail";
    const permitted=()=>x.ctx.allowed(source.toLowerCase());
    details.append(el("small",zone+" · 90 days. Today notifications respect quiet hours. With previews on, Hive can check "+source+" and show a summary even when InFlite is closed."));
    const bar=actions(details);
    if(!permitted())details.append(el("small","Enable "+source+" access in Hive settings to schedule this review."));
    else review(o,bar,"Review schedule",()=>clock.value && clock.validity.valid?recipe.title+" · "+days[+day.value+1]+" at "+clock.value+" "+zone+" for 90 days. Allow "+source+" summaries in detailed notifications.":error(o.status,"Choose a valid time."),async()=>{
      if(!permitted())return;
      const body=schedule(),rows=await x.ctx.schedules(body);
      const saved=rows.find(r=>r.kind===kind && r.zone===zone && r.minute===body.minute && r.weekday===body.weekday);
      if(current() && saved)return recipe.title+" scheduled · "+days[body.weekday+1]+" at "+clock.value+" "+zone+". Expires "+date(saved.expires)+".";
    });
    if(existing)review(o,bar,"Stop routine",()=>"Stop "+recipe.title.toLowerCase()+" notifications.",async()=>{
      const rows=await x.ctx.schedules({op:"remove",kind,version:existing.version});
      if(!rows.some(r=>r.kind===kind))return recipe.title+" stopped.";
    });
  }
}

// Hive 9.4: Your voice. Each example is the person's own words, kept encrypted on this device for a year. Hive reads
// them for how they write (voiceStyle in local-model.js); the model gets that description, never the examples.
function findCard(o) {
  const {extra:x,card,control,go}=o;
  const names={notes:"Notes",people:"People",calendar:"Calendar",history:"History"};
  if(x.summary)card.append(el("small","Written by Hive from the matches below. Check them before you rely on it."));
  for(const row of x.rows||[]){
    const box=panel(card,row.title,names[row.app]+" · "+row.line);
    if(row.href)box.append(control("Open in "+names[row.app],()=>go(row.href)));
    else if(row.app==="history")box.append(control("Open conversation",()=>o.openLocal?.(row.ref)));
  }
  if(x.partial)card.append(el("small","Hive is still building your index, so some things may be missing."));
  if(x.off)card.append(control("Open Hive settings",()=>o.settings?.()));
  card.append(el("small","Found on this device by meaning. Nothing was sent anywhere."));
}
function voiceCard(o) {
  const {input,extra:x,card,current,owner,status}=o;
  const book=voiceBook(owner,current);
  card.append(el("small","Kept on this device, encrypted, and never sent anywhere. Hive reads them for how you write (your greeting, sign-off and tone) and gives the model only that, for drafts and rewrites."));
  for(const row of x.rows||[]){
    const box=panel(card,"Your words",row.text);
    box.append(el("small","Kept until "+date(row.until)));
    review(o,box,"Forget",()=>"Remove this example from this device.",async()=>{
      await book.remove(row);
      return "Forgot this example on this device.";
    });
  }
  if((x.rows||[]).length>=voiceRows){card.append(el("small","Hive keeps up to "+voiceRows+" examples. Forget one to add another."));return;}
  const box=panel(card,input.sample?"New example":"Add an example",null,!input.sample);
  const text=field(box,"A message you wrote",input.sample||"","area");
  text.maxLength=280;
  review(o,box,"Keep this example",()=>voiceText(text.value)||error(status,"Enter 12 to 280 characters you wrote."),async()=>{
    await book.add(text.value);
    return "Kept on this device. Hive will write more like this.";
  });
}

function memories(o) {
  const {input,extra:x,card,current,owner,next,control,status}=o;
  const form=(box,before)=>{
    const category=before?.category||input.category||"preference";
    const text=field(box,category[0].toUpperCase()+category.slice(1),before?.text||input.fact,"area");
    text.maxLength=280;
    const expires=select(box,"Keep on this device",[[1,"1 day"],[7,"7 days"],[30,"30 days"],[90,"90 days"]],30);
    review(o,box,"Review memory",()=>text.value.trim()?text.value.trim()+" · "+expires.value+" days":error(status,"Enter a memory."),async()=>{
      await changeMemory({owner,current},before,text.value,category,+expires.value);
      return "Saved on this device for "+expires.value+" days.";
    });
  };
  if(input.fact){form(card);return;}
  const search=field(card,"Search memory and goals",input.query,"search");
  search.maxLength=120;
  card.append(control("Search memory",()=>next(assistant("recall",{query:search.value.trim()}),"Search my memory")));
  for(const row of x.rows.filter(r=>r.until>Date.now())){
    const box=panel(card,row.category||row.source||row.kind,row.title);
    box.append(el("small","Approved on this device · expires "+date(row.until)));
    if(row.kind==="memory"){
      form(panel(box,"Edit memory",null,true),row);
      review(o,box,"Forget",()=>"Remove “"+row.title+"” from this device.",async()=>{
        await memoryVault(owner,current).edit({mutate:rows=>{
          if(!rows.some(r=>r.id===row.id && r.text===row.text && r.until===row.until))throw Error("changed");
          return rows.filter(r=>r.id!==row.id);
        }});
        return "Forgot this memory on this device.";
      });
      if(["commitment","pending action"].includes(row.category) && o.canWrite())box.append(control("Prepare reminder",()=>next({app:"reminders",action:"reminder",title:row.text.slice(0,160)},"Review reminder")));
    }else box.append(control("Manage "+(row.kind==="goal"?"goals":"saved context"),()=>next({app:"hive",action:"workspace",kind:row.kind==="goal"?"goals":"library"},"Manage saved context")));
  }
  form(panel(card,"Add a preference",null,true));
}

function raceCard(o) {
  const {card,extra:x,control,ride,next}=o;
  card.append(el("div",x.load,"h7-detail"));
  for(const [i,c] of x.options.entries()){
    const box=panel(card,(i?"Alternative":"First choice")+" · "+stamp(c.start),c.route.name+"\n"+c.rainChance+"% rain · "+Math.round(c.gust)+" km/h gusts\n"+(c.preferred?"Matches your "+c.preferred+" preference.":"Daylight · no reported warnings or clashes."));
    box.append(control("Review route & calendar hold",()=>ride(c.day)));
  }
  if(x.goal){
    const {target,setup,title}=x.goal;
    const box=panel(card,title,"Flat, still-air estimate. Route weather ranks the departure only.");
    const power=field(box,"Power in watts",setup?.watts||"","number");
    power.min=30;power.max=1200;
    const value=el("div",null,"h7-detail");
    value.setAttribute("aria-live","polite");box.append(value);
    const paint=()=>{
      const result=timeTrial(target,+power.value,setup?.cda,setup?.mass);
      value.textContent=result?result.required+" W needed for the goal"+(result.estimate?" · "+Math.floor(result.estimate/60)+"m "+two(result.estimate%60)+"s at "+power.value+" W":""):"Check the goal settings.";
    };
    power.addEventListener("input",paint);paint();
  }
  card.append(el("small",x.lines.join("\n")),control("Review training week",()=>next(reviewed("training",x.ctx.allowed),prompts.training)));
}

function mailCard(o) {
  const {extra:x,card,input,control,next,status,fw}=o;
  const {record,ctx}=x;
  if(x.summary)panel(card,"Local draft summary",x.summary);
  for(const [i,r] of record.rows.entries())panel(card,r.sender||"Message "+(i+1),r.text||"No plain text available.",i>0);
  if(record.attachments.length) {
    const box=panel(card,"Supported attachments","PDF, TXT, CSV and Markdown up to 2 MB.");
    for(const file of record.attachments)box.append(control("Review "+file.name,()=>next(assistant("attachment",{threadId:input.threadId,messageId:input.messageId,attachmentId:file.id}),"Review attachment")));
  }
  const reply=record.reply;
  if(!reply || !o.canWrite()){card.append(control("Open Mail",()=>o.open("mail")));return;}
  const box=panel(card,"Reply to "+reply.to,reply.subject);
  const text=field(box,"Message",input.draft,"area");
  text.maxLength=5000;
  const bar=actions(box);
  if(!input.draft)bar.append(control("Draft locally",()=>next({app:"mail",view:"message",reply:true,threadId:input.threadId,messageId:input.messageId},"Draft a reply")));
  const state=x.delivery??={id:crypto.randomUUID(),key:crypto.randomUUID()};
  review(o,bar,"Review send",()=>text.value.trim()?"To "+reply.to+"\n"+reply.subject+"\n\n"+text.value.trim():error(status,"Write a reply before sending."),async()=>{
    if(!o.canWrite() || state.attempted)return;
    const words=text.value.trim();
    const latest=await ctx.data(thread(input));
    if(!o.canWrite() || text.value.trim()!==words || JSON.stringify(latest.reply)!==JSON.stringify(reply))return;
    const api=await fw.hiveTools()?.mail();
    if(!api || !o.canWrite() || state.attempted || text.value.trim()!==words)return;
    state.attempted=true;
    text.readOnly=true;
    const draft=await api.saveDraft({id:state.id,to:[reply.to],subject:reply.subject,inReplyTo:reply.inReplyTo,text:words});
    if(!draft?.ok || draft.id!==state.id || !draft.revision || !o.canWrite())return;
    let sent;
    try {sent=await api.sendDraft(draft.id,state.key,{draftRevision:draft.revision});}
    catch {return;}
    if(sent?.ok && validId(sent.id))return "Sent to "+reply.to+" · "+reply.subject+". Mail confirmed the send.";
  },{send:true});
  bar.append(control("Open Mail",()=>o.open("mail")));
}

function driveCard(o) {
  const {card,extra:x,control,next,status,current}=o;
  const selected=[];
  for(const item of x.files){
    const box=panel(card,item.title,item.at?"Modified "+date(item.at):"");
    if(item.kind==="file" && /\.(md|csv|txt|pdf)$/i.test(item.title)){
      const label=el("label","Select document","h7-check"),check=el("input");
      check.type="checkbox";label.prepend(check);box.append(label);
      selected.push({check,item});
    }
    if(o.canWrite()){
      const edit=panel(box,"Rename",null,true),name=field(edit,"New name",item.title);
      name.maxLength=200;
      review(o,edit,"Review rename",()=>name.value.trim() && name.value.trim()!==item.title?item.title+" → "+name.value.trim():error(status,"Choose a different name."),async()=>{
        if(o.canWrite() && await x.editor.renameFile(item,name.value,x.ctx.signal,current))return "Renamed in Files · "+name.value.trim();
      });
    }
  }
  if(selected.length)card.append(control("Review selected files",()=>{
    const files=selected.filter(r=>r.check.checked).map(r=>r.item);
    if(!files.length || files.length>2)return error(status,"Choose one or two documents.");
    return next(assistant("documents",{apps:["files"],files}),files.length===1?"Review my document":"Compare these documents");
  }));
  const box=panel(card,"Create a document","Save to Files or download a copy.");
  const name=field(box,"File name","Review.md"),body=field(box,"Contents",o.input.body||"","area");
  name.maxLength=120;body.maxLength=30000;
  if(o.canWrite())review(o,box,"Review save to Files",()=>body.value.trim() && /^[^/\\\u0000-\u001f]+\.(txt|md|csv)$/i.test(name.value)?
    "Files · "+name.value+"\n"+body.value:error(status,"Add text and choose a .txt, .md or .csv file name."),async()=>{
      const title=name.value;
      if(await x.editor.createFile(title,body.value,current))return "Upload queued in Files · "+title+". Check Files for sync status.";
    });
  box.append(control("Download file",()=>{
    if(!o.current() || !body.value.trim() || !/^[^/\\\u0000-\u001f]+\.(txt|md|csv)$/i.test(name.value))return error(status,"Add text and choose a .txt, .md or .csv file name.");
    const a=el("a"),url=URL.createObjectURL(new Blob([body.value],{type:"text/plain;charset=utf-8"}));
    a.download=name.value;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    status.textContent="Passed to the browser for download.";
  }));
}
function documentCard({card,extra:x,control,next}) {
  for(const [i,doc] of x.docs.entries()){
    const box=panel(card,doc.name+(doc.partial?" · partial":""),doc.summary);
    if(x.diff)panel(box,"Only in this file",x.diff[i].join("\n")||"No unique lines found in the text reviewed.");
    if(doc.report.evidence.length)panel(box,"Extracted fields",doc.report.evidence.join("\n"));
    panel(box,"Read excerpt",doc.report.lines.slice(0,20).join("\n").slice(0,4000),true);
    box.append(control("Prepare note",()=>next({app:"notes",action:"note",title:doc.name.slice(0,120),body:doc.summary},"Review a new note")));
  }
}

function noteCard(o) {
  const {card,extra:x,control,current,next,status}=o,selected=[];
  for(const item of x.items) {
    const label=el("label",item.title,"h7-check"),check=el("input");
    check.type="checkbox";label.prepend(check);card.append(label);
    selected.push({item,check});
  }
  const area=el("div");
  if(!selected.length || !o.canWrite())return;
  card.append(control("Review selected notes",async()=>{
    area.replaceChildren();
    const items=selected.filter(r=>r.check.checked).map(r=>r.item);
    if(!items.length || items.length>2)return error(status,"Choose one or two notes.");
    const editor=await editors(x.ctx);
    const records=await Promise.all(items.map(i=>editor.record("notes",i.id,current)));
    if(!o.canWrite())return;
    if(records.some(r=>r.value.checklist.length))return error(status,"Open Notes to edit checklists and preserve their checked items.");
    const merge=items.length===2,first=records[0];
    const title=merge?items.map(r=>r.title).join(" + ").slice(0,130):first.value.title;
    const box=panel(area,title,merge?"Creates a new text note. Both originals stay unchanged.":"Replace the text of this note. Links stay in place.");
    const text=field(box,"Text",merge?records.map(r=>r.value.title+"\n"+r.value.text).join("\n\n"):first.value.text,"area");
    text.rows=7;
    if(merge)box.append(control("Review combined copy",()=>{
      if(!text.value.trim() || text.value.length>4000)return error(status,"Keep the new note between 1 and 4,000 characters.");
      return next({app:"notes",action:"note",title,body:text.value},"Review combined note");
    }));
    else review(o,box,"Review edit",()=>text.value.trim() && text.value!==first.value.text?title+"\n"+text.value:error(status,"Make a change first."),async()=>{
      if(o.canWrite() && await first.update({text:text.value}))return "Edit queued in Notes · "+title+". Check Notes for sync status.";
    });
  }),area);
}

function calendarCard(o) {
  const {card,extra:x,input,control,current,next,status}=o;
  for(const row of x.rows){
    const box=panel(card,row.title,stamp(row.start)+" · "+Math.round((row.end-row.start)/60000)+" min"+
      (row.overlaps.length?"\nOverlaps "+row.overlaps.map(e=>e.title).join(", "):""));
    if(!o.canWrite())continue;
    const dates=Array.from({length:7},(_,n)=>today(dateAt(new Date(),n)).date);
    const day=select(box,"Move to",dates.map(d=>[d,d]),dates[input.offset||0]);
    const clock=field(box,"Local time",time(new Date(row.start).getHours()*60+new Date(row.start).getMinutes()),"time");
    const start=()=>new Date(day.value+"T"+clock.value).getTime();
    review(o,box,"Review new time",()=>{
      const at=start(),local=new Date(at);
      if(!Number.isFinite(at) || at<=Date.now() || at===row.start || time(local.getHours()*60+local.getMinutes())!==clock.value)return error(status,"Choose a different valid future time.");
      return row.title+"\n"+stamp(row.start)+" → "+stamp(at)+"\nCalendar will be checked again before saving.";
    },async()=>{
      const at=start(),end=at+(row.end-row.start),range=today(new Date(at));
      const editor=await editors(x.ctx);
      const [record,list]=await Promise.all([editor.record("calendar",row.id,current),x.ctx.data(range)]);
      if(!o.canWrite() || start()!==at || record.value.title!==row.title || record.value.start!==row.start || record.value.end!==row.end)return;
      if(list.partial || end>range.to || list.events.some(b=>b.id!==row.id && (b.allDay || at<b.end && end>b.start))){
        throw Error("clash");
      }
      if(await record.update({start:at}))return "Move queued in Calendar · "+row.title+" · "+stamp(at)+". Check Calendar for sync status.";
    });
  }
  card.append(control(input.offset?"Today":"Tomorrow",()=>next(assistant("move",{offset:input.offset?0:1}),"Check calendar conflicts")));
  card.append(control("Find free time",()=>next({app:"hive",action:"workspace",kind:"free",period:input.offset?"tomorrow":"today",apps:["calendar"]},"Find free time")));
}
