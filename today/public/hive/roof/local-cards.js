import {goalBook, visibleRows, findContext, collectWeek, today, dateAt, slots, trainingWeek, timeTrial, weeklyReview, optional} from "./local-goals.js";
import {memoryVault} from "./local-private.js";
import {allocation,performance,rankWindows} from "./local-intelligence.js";
import {names} from "./local-actions.js";

const finite=Number.isFinite;
const clock=t=>new Date(t).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
const day=t=>new Date(t).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"});
const duration=s=>Math.floor(s/60)+":"+String(Math.round(s)%60).padStart(2,"0");
const work=(kind,fields={},apps=[])=>({app:"hive",action:"workspace",kind,...fields,apps});
const coach=id=>work("coach",{id},["fitness","calendar","weather"]);
const metric=(n,unit)=>finite(n)?n+unit:"Unavailable";

export async function workspaceData(input,{owner,current,signal,data,preview,allowed,find,answer}) {
  const kind=input.kind||input.action;
  const reply=(text,fields={})=>({text,render:drawCard,kind,...fields});
  const readRows=async()=>visibleRows(await goalBook(owner,current).read(),allowed);
  if(kind==="route") {
    const range=today(dateAt(new Date(),input.period==="tomorrow"?1:0));
    const {routeMap}=await import("./ride-watch.js");
    const result=await preview(range.date);
    return reply(result.state==="ready"?"Saved route · "+day(range.from):"No verified route times. Check your saved route, forecast and Calendar.",{result,routeMap,range});
  }
  if(kind==="late") {
    const mail=await data({app:"mail",view:"waiting"});
    return reply(mail.items.length?"Waiting at least 48 hours · latest message incoming":"No starred threads waiting 48 hours.",{items:mail.items});
  }
  if(kind==="allocation") {
    const report=await data({app:"markets",view:"allocation"});
    return reply(allocation(report),{report});
  }
  if(kind==="performance") {
    const report=await data({app:"fitness",view:"performance",date:today().date});
    return reply(performance(report,input.days),{report});
  }
  if(kind==="free") {
    const range=today(dateAt(new Date(),input.period==="tomorrow"?1:0));
    const calendar=await data(range);
    return reply("Free time · "+day(range.from),{range,calendar});
  }
  if(kind==="person") {
    const rows=await Promise.allSettled(input.apps.map(app=>find(app,input.query)));
    const matches=rows.flatMap((batch,index)=>batch.status==="fulfilled"?
      batch.value.slice(0,3).map(r=>({...r,app:input.apps[index]})):[]);
    signal.throwIfAborted();
    for(const r of rows) if(r.status==="rejected") optional(r.reason,signal);
    const missing=input.apps.filter((_,i)=>rows[i].status==="rejected").map(k=>names[k]);
    return reply("Matches for "+input.query+". Check names before following up."+(missing.length?" Couldn’t check "+missing.join(", ")+".":""),{matches});
  }
  if(kind==="coach") {
    const rows=await readRows().catch(e=>optional(e,signal)||[]);
    const target=rows.find(r=>r.kind==="goal" && r.target && r.progress<100 && (!input.id || r.id===input.id));
    if(input.id && !target) throw Error("changed");
    const prefs=await memoryVault(owner,current).edit().catch(e=>optional(e,signal)||[]);
    const period=rankWindows([8,13,18].map(hour=>({start:new Date().setHours(hour)})),prefs).period;
    const result=await collectWeek(data,signal);
    const plan=trainingWeek(result.stats,result.days,period);
    return reply(target?target.title+" · target "+duration(target.target.seconds):"Your next seven days",{...result,target,period,plan});
  }
  if(kind==="newGoal") return reply("Review your goal. It stays on this device.");
  let rows;
  try { rows=await readRows(); }
  catch(e) {
    signal.throwIfAborted();
    return reply("I couldn’t unlock this device’s goals and saved context. Try again or reset this notebook.",{kind:"locked"});
  }
  if(kind==="changes") {
    const changed=rows.filter(r=>r.updated>=Date.now()-7*86400000).sort((a,b)=>b.updated-a.updated);
    return reply(changed.length?"Saved changes · last seven days":"No goals or excerpts updated in the last seven days.",{rows:changed});
  }
  const related=async(items,query)=>{
    const {selectLocalLines}=await import("./local-tool.js");
    return findContext(items,query.slice(0,120),signal,selectLocalLines);
  };
  if(kind==="pin") {
    const active=rows.filter(r=>r.kind==="goal" && r.progress<100);
    const suggested=input.title && (await related(active,input.title)).rows[0];
    return reply("Review this excerpt before saving it on this device.",{rows,suggested});
  }
  if(kind==="grounded") {
    const active=rows.filter(r=>r.kind==="goal" && r.progress<100);
    const result=await related(input.goals?active:rows,input.question);
    const best=result.rows.length?result.rows:input.goals?active:[];
    const linked=rows.filter(r=>r.project && best.slice(0,2).some(g=>g.id===r.project));
    const matches=[...new Set([...best.slice(0,2),...linked,...best])].slice(0,4);
    if(!matches.length)return reply("I couldn’t match this question to saved context. Try a project name.");
    const evidence=matches.map(r=>[r.source||"Goal "+r.progress+"%",r.title,r.history[0]?.note].filter(Boolean).join(" · ").slice(0,165));
    const text=await answer?.(evidence,input.question);
    return reply(text||"Here’s the closest saved context I could verify.",{evidence});
  }
  if(kind==="library" && input.query) {
    const results=await related(rows,input.query);
    return reply(results.rows.length?(results.semantic?"Related saved context · ranked on device":"Matching words in your saved context"):"No matching saved context.",results);
  }
  const goals=rows.filter(r=>r.kind==="goal");
  const count=goals.filter(r=>r.progress<100).length;
  return reply(kind==="library"?"Saved context · this device":count?count+" active "+(count===1?"goal":"goals"):"Goals and projects",{rows});
}

function el(tag,cls,text) {
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text!=null)e.textContent=text;
  return e;
}
function field(label,value,type="text",max=160) {
  const box=el("label","h6-field",label),input=el(type==="textarea"?"textarea":"input");
  if(type!=="textarea")input.type=type;
  input.maxLength=max;
  input.value=value;
  box.append(input);
  return {box,input};
}
function details(parent,label,lines=[]) {
  const box=el("details","h6-details");
  box.append(el("summary","",label));
  for(const line of lines.filter(Boolean))box.append(el("p","",line));
  parent.append(box);
  return box;
}
function progress(parent,value,max,label) {
  const bar=el("progress","h6-bar");
  bar.max=Math.max(1,max);
  bar.value=Math.max(0,value);
  bar.setAttribute("aria-label",label);
  parent.append(bar);
}
function panel(parent,label,title) {
  const section=el("div","h6-panel");
  if(label)section.append(el("small","h6-label",label));
  if(title)section.append(el("strong","h6-title",title));
  parent.append(section);
  return section;
}
function selectField(parent,label,options) {
  const box=el("label","h6-field",label),select=el("select");
  for(const [value,name] of options)select.add(new Option(name,value));
  box.append(select);
  parent.append(box);
  return select;
}
function twoStep(control,label,confirm,run) {
  const button=control(label,()=>{
    if(button.textContent===confirm)return run();
    button.textContent=confirm;
  });
  return button;
}
function trialPanel(card,goal,stats,log) {
  const latest=stats?.history?.find(r=>r.days===30)?.recent;
  const reference=latest?.estimatedCriticalPowerW||stats?.ftpWatts;
  const box=panel(card,"Time trial · flat course",goal.title);
  const settings=el("div","h6-fields");
  const number=(label,value,min,max,step)=>{
    const f=field(label,value,"number");
    Object.assign(f.input,{min,max,step,required:true});
    settings.append(f.box);
    return f.input;
  };
  const watts=number("Power (W)",goal.setup?.watts??reference??"",30,1200,1);
  watts.required=false;
  const drag=number("CdA (m²)",goal.setup?.cda??.25,.15,.60,.001);
  const mass=number("Total kg",goal.setup?.mass??85,35,200,.1);
  const readout=el("div","h6-readout");
  readout.setAttribute("aria-live","polite");
  let prediction,setup;
  const save=log?.(()=>prediction);
  const update=()=>{
    prediction=setup=null;
    if(save)save.disabled=true;
    readout.replaceChildren();
    const r=timeTrial(goal.target,watts.valueAsNumber,drag.valueAsNumber,mass.valueAsNumber);
    if(!r || ![watts,drag,mass].every(f=>f.validity.valid)){
      readout.textContent="Check power, mass, drag and goal speed.";return;
    }
    setup={watts:watts.value?watts.valueAsNumber:null,cda:drag.valueAsNumber,mass:mass.valueAsNumber};
    readout.append(el("strong","h6-number",r.required+" W"),el("span","",r.speed+" km/h · target "+duration(goal.target.seconds)));
    if(r.estimate) {
      const delta=r.estimate-goal.target.seconds;
      prediction={note:"Estimate "+duration(r.estimate)+" at "+watts.value+" W · CdA "+drag.value+" m² · "+mass.value+" kg",setup};
      if(save)save.disabled=false;
      readout.append(el("strong","","Estimated "+duration(r.estimate)+" · "+(delta===0?"on target":Math.abs(delta)+"s "+(delta>0?"over":"under"))));
      if(r.cda>0)readout.append(el("span","","Target CdA at this power · "+r.cda.toFixed(3)+" m²"));
      progress(readout,Math.min(100,100*watts.valueAsNumber/r.required),100,"Share of required power");
    } else readout.append(el("span","","Enter sustainable power for an estimated finish."));
  };
  settings.addEventListener("input",update);
  box.append(readout,settings);
  update();
  details(box,"How this estimate works",[
    goal.setup?.watts?"Power saved with this goal."+(reference?" Current Fitness reference · "+reference+" W.":""):reference?"Starting power from "+(latest?.estimatedCriticalPowerW?"30-day estimated critical power":"Fitness FTP")+". Adjust for the effort you can sustain.":"Power is optional. No measured power available here.",
    "Illustrative steady speed, no wind or climbing. CdA starts at 0.250 m² and combined mass at 85 kg. Air density 1.225 kg/m³, rolling resistance 0.004 and drivetrain efficiency 97.5%.",
    "Check your actual course in Race Centre. The estimate is sensitive to position and wind."
  ]);
  if(save)box.append(save);
  const history=goal.history?.filter(h=>h.note?.startsWith("Estimate "));
  if(history?.length)details(box,"Past estimates",history.map(h=>day(h.at)+" · "+h.note));
  return ()=>setup;
}

function reports(ctx) {
  const {card,control,input,extra,next,open}=ctx;
  const r=extra.report;
  if(extra.kind==="performance"){
    const area=panel(card,"Fitness · recorded rides","Compare periods");
    const size=selectField(area,"Days",[[30,"30 days"],[60,"60 days"],[90,"90 days"]]);
    size.value=String(input.days);
    const chart=el("div","h6-chart");
    const paint=()=>{
      const period=r.history.find(h=>h.days===+size.value);
      chart.replaceChildren();
      if(!period)return chart.append(el("span","","No history for this period."));
      for(const [key,label,suffix] of [["hours","Time"," h"],["best20minWatts","Best 20 min"," W"],["steadyWattsPerBpm","Efficiency"," W/bpm"]]) {
        const values=[period.recent[key],period.previous[key]];
        if(!values.some(finite))continue;
        const max=Math.max(...values.filter(finite));
        chart.append(el("strong","",label));
        values.forEach((value,i)=>{
          const title=(i?"Previous":"Recent")+" · "+metric(value,suffix);
          chart.append(el("small","",title));
          if(finite(value))progress(chart,value,max,title);
        });
      }
    };
    size.addEventListener("change",paint);
    area.append(chart);paint();
    details(area,"Sources and confidence",[weeklyReview(r),"Fitness · recorded activities and synced race predictions. Missing measurements are excluded. Training load is an estimate."]);
    card.append(control("Plan my training week",()=>next(coach(),"Plan my training week")),control("Open Fitness",()=>open("fitness")));
  } else {
    if(!r.missing && !r.stale && r.largest && finite(r.value)) {
      const box=panel(card,"Markets · largest holding",r.largest.name);
      progress(box,r.largest.percent,100,"Weight including cash");
      const fieldBox=field("What if the holding moves by −5%?",-5,"range");
      Object.assign(fieldBox.input,{min:-30,max:30,step:1});
      fieldBox.input.value="-5";
      const result=el("strong","h6-number");
      const update=()=>{
        const amount=+fieldBox.input.value;
        fieldBox.box.firstChild.data="What if the holding moves by "+amount+"%?";
        result.textContent=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",signDisplay:"exceptZero"}).format(r.value*r.largest.percent*amount/10000);
      };
      fieldBox.input.addEventListener("input",update);update();
      box.append(fieldBox.box,result,el("small","","Approximate effect on portfolio value, holding all other prices and exchange rates constant."));
      details(box,"How this is calculated",["Markets value × the holding’s rounded weight × your chosen change. Includes cash. This scenario is illustrative."]);
    }
    card.append(control("Open Markets",()=>open("markets")));
  }
}

function calendarPreview(ctx,d,defaults) {
  const {control,card,next}=ctx;
  const {range,choices,title,minutes,weather,inside,detail}=d;
  const box=panel(card,day(range.from)+(inside?" · indoors":""),title);
  if(weather)box.append(el("small","",[weather.condition,metric(weather.precipitationChance,"% rain"),metric(weather.gustKmh," km/h gusts")].filter(Boolean).join(" · ")));
  if(defaults.training && !d.fitness?.kind)box.append(el("small","","Provisional · check your Fitness plan for this day."));
  if(detail)box.append(el("span","",detail));
  const form=details(box,"Choose a time · "+minutes+" min");
  const name=field("Calendar title",title);
  form.append(name.box);
  const option=selectField(form,"Available starts",choices.map(w=>[w.start,clock(w.start)+" – "+clock(w.end)]));
  const draft=control("Review event",()=>{
    const selected=choices.find(w=>w.start===+option.value);
    if(!selected || !name.input.value.trim())return false;
    return next({app:"calendar",action:"event",title:name.input.value.trim(),body:detail||"",minutes,dueAt:selected.start,
      checkDate:range.date,...defaults},"Review "+name.input.value.trim());
  });
  form.append(draft);
  if(ctx.extra.kind==="free")form.open=true;
}

export function drawCard(ctx) {
  const {input,extra,card,status,control,next,owner,current,open,go,replace,refresh}=ctx;
  const jump=(app,id)=>go("/"+app+"/#"+(app==="mail"?"thread":"item")+"="+encodeURIComponent(id));
  const pin=(title,source,apps=[])=>next(work("pin",{title:title.slice(0,600),source},apps),"Review saved context");
  const {kind,rows=[]}=extra;
  const book=()=>goalBook(owner,current);
  const mutate=async(fn,destination)=>{
    try {
      await fn();
      if(!current())return;
      refresh();
      const sent=next(work(destination),destination==="library"?"Show my knowledge":"Show my goals");
      replace();
      return sent;
    } catch(error) {
      status.textContent=({full:"Storage is full. Remove an older item.",duplicate:"This item is already saved.",changed:"This item changed. Open it again.",invalid:"Check the details and try again."})[error.message] || "Couldn’t save securely on this device.";
    }
  };
  card.classList.add("h6-card");
  if(kind==="locked") {
    card.append(twoStep(control,"Reset notebook","Delete all goals and saved context",()=>mutate(()=>book().clear(),"goals")));
  } else if(kind==="newGoal" || kind==="pin") {
    const goal=kind==="newGoal";
    const title=field(goal?"Goal":"Excerpt",input.title,goal?"text":"textarea",goal?160:600);
    card.append(title.box);
    let project;
    if(!goal){
      project=selectField(card,"Link to a goal",[[ "", "Keep separately" ],...rows.filter(r=>r.kind==="goal" && r.progress<100).map(r=>[r.id,r.title])]);
      if(extra.suggested) {
        project.value=extra.suggested.id;
        card.append(el("small","","Suggested link · check the selected goal before saving."));
      }
      card.append(el("small","",input.source||"Personal note"));
    }
    const trial=input.target && trialPanel(card,input);
    const save=control(goal?"Save goal":"Save context",()=>{
      const setup=trial?.();
      if(trial && !setup){status.textContent="Check the time trial details before saving.";return;}
      return mutate(()=>book().create({setup,
      title:title.input.value,target:input.target,source:goal?undefined:input.source||"Personal note",apps:input.apps,project:project?.value||undefined
      }),goal?"goals":"library");
    });
    save.classList.add("local-confirm");
    card.append(el("small","","Encrypted here for a year from the last edit. Remove it at any time."),save);
  } else if(kind==="changes") {
    for(const r of rows) {
      const progress=r.kind==="goal"?" · "+(r.before?r.before.progress+"% → ":"")+r.progress+"%":"";
      const item=panel(card,day(r.updated)+" · "+(r.source||"Goal")+progress,r.title);
      if(r.history[0]?.note)item.append(el("span","",r.history[0].note));
    }
    card.append(control("Review goals",()=>next(work("goals"),"Show my goals")));
  } else if(kind==="grounded") {
    if(extra.evidence?.length)details(card,"Saved sources · "+extra.evidence.length,extra.evidence).open=true;
    card.append(control("Review goals",()=>next(work("goals"),"Show my goals")),
      control("Saved context",()=>next(work("library"),"Show my knowledge")));
  } else if(kind==="library" || kind==="goals") {
    const goals=kind==="goals";
    const list=goals?rows.filter(r=>r.kind==="goal"):input.query?rows:rows.filter(r=>r.kind==="pin");
    if(!list.length && !input.query)card.append(el("span","",goals?"Set a target or start a project. Hive can keep your progress between conversations.":"Save excerpts from your files, search results and local answers here."));
    for(const row of list) {
      const goal=row.kind==="goal";
      const section=panel(card,(goal?(row.progress===100?"Complete":"Goal · "+row.progress+"%"):row.source)+" · "+day(row.updated),row.title);
      if(goal) {
        progress(section,row.progress,100,row.title);
        if(row.target) {
          section.append(el("span","","Target "+duration(row.target.seconds)));
          if(row.progress<100) section.append(control("Review training and power",()=>next(coach(row.id),"Review "+row.title)));
        }
        const pins=rows.filter(p=>p.project===row.id);
        if(pins.length)details(section,"Linked context · "+pins.length,pins.map(p=>p.source+" · "+p.title));
        if(row.history.length)details(section,"Progress history",row.history.map(h=>day(h.at)+" · "+h.progress+"%"+(h.note?" · "+h.note:"")));
        if(row.progress<100) section.append(control("Review next reminder",()=>next({app:"reminders",action:"reminder",title:row.title.slice(0,160)},"Review reminder")));
      }
      const editor=details(section,goal?"Update progress":"Edit excerpt");
      const title=field(goal?"Goal":"Excerpt",row.title,goal?"text":"textarea",goal?160:600);
      editor.append(title.box);
      const percent=field("Progress (%)",row.progress,"number"),note=field("What changed?","","text");
      Object.assign(percent.input,{min:0,max:100});
      if(goal)editor.append(percent.box,note.box);
      const destination=goal?"goals":"library";
      if(row.before)editor.append(control("Undo last edit",()=>mutate(()=>book().update(row,{done:"undo"}),destination)));
      editor.append(control("Save changes",()=>mutate(()=>book().update(row,{title:title.input.value,progress:percent.input.valueAsNumber,note:note.input.value}),destination)),
        twoStep(control,"Remove",goal?"Delete goal and linked context":"Delete excerpt",()=>mutate(()=>book().update(row,{done:"delete"}),destination)));
    }
    card.append(control(goals?"New goal":"New project note",()=>next(work(goals?"newGoal":"pin",{title:""}),goals?"New goal":"New project note")));
    if(goals)card.append(control("Saved context",()=>next(work("library"),"Show my knowledge")));
    else {
      const query=field("Search saved context",input.query||"","search",100);
      card.append(query.box,control("Search on device",()=>query.input.value.trim().length>=2 && next(work("library",{query:query.input.value.trim()}),"Find saved context")));
    }
  } else if(kind==="coach") {
    const {target,stats,plan,days,place,period}=extra;
    if(target) {
      const matches=stats.syncedTimeTrials?.filter(t=>finite(t.distanceMetres) && Math.abs(t.distanceMetres-target.target.metres)<target.target.metres*.02);
      trialPanel(card,target,stats,read=>control("Log estimate",()=>{
        const prediction=read();
        if(!prediction)return false;
        return mutate(()=>book().update(target,{title:target.title,progress:target.progress,...prediction}),"goals");
      }));
      for(const race of matches||[]) {
        const actual=race.estimatedBeforeRide && race.actualSeconds;
        const secs=actual || race.predictedSeconds;
        if(secs)card.append(el("span","",(actual?"Recorded":"Predicted")+" · "+duration(secs)+" · "+Math.abs(secs-target.target.seconds)+"s "+(secs<=target.target.seconds?"inside":"over")+" target"));
      }
    }
    const week=panel(card,"Next seven days",plan.high?"Recovery first":plan.cautious?"Easy week":"Training plan");
    week.append(el("span","",weeklyReview(stats)||"Weekly totals unavailable."));
    week.append(el("span","",plan.sessions.length?plan.sessions.length+" sessions to review. Keep the other days free for rest or existing plans.":plan.booked?"Check existing workouts in Fitness before adding more.":"No verified slots. Check Calendar and planned rest days."));
    week.append(el("small","","Data coverage · "+plan.coverage+" of "+plan.total+" checks"));
    progress(week,plan.coverage,plan.total,"Data coverage");
    details(week,"Why these sessions?",[
      "Fitness plan "+plan.schedule+"/7 days · Weather "+plan.forecast+"/7 days · "+(plan.sample?.rides?"ride history available":"limited ride history")+" · "+(stats.loadKnown?"load available":"load unavailable")+".",
      plan.power && !plan.cautious?"Tempo targets use 80–85% of the lower available reference from FTP and estimated critical power.":"",
      plan.high?"Fitness indicates high load. Rest tomorrow.":plan.cautious?"Recent training or load data is limited. Start with short easy sessions.":"Duration reflects the last 30 days. Leave at least one rest day between sessions.",
      period?"Your saved "+period+" preference is prioritised where possible.":"",
      "Calendar checked "+plan.checked+"/7 days. All-day events and partial days are excluded.",
      "Weather"+(place?" · "+place:"")+" · daily forecast. Indoor option at 50% rain, gusts of 40 km/h, storm risk or missing data. Check daylight and route conditions before leaving."
    ]);
    for(const d of plan.sessions)calendarPreview(ctx,d,{apps:input.apps,training:true,scheduled:!!d.fitness?.kind,conditions:!d.inside?{place,rain:d.weather.precipitationChance,gust:d.weather.gustKmh,condition:d.weather.condition}:null});
    card.append(control("Refresh plan",()=>next(input,"Refresh my training week")),control("Open Fitness",()=>open("fitness")));
  } else if(kind==="free") {
    const choices=slots(extra.calendar,extra.range,60);
    if(choices.length) calendarPreview(ctx,{range:extra.range,choices,title:"Focus time",minutes:60},{apps:input.apps});
    else card.append(el("span","","No verified one-hour slots. Check all-day events or missing calendars."));
  } else if(kind==="route") {
    const {result,routeMap}=extra;
    if(result.state==="ready" && result.route) {
      const route=panel(card,"Fitness · Weather · Calendar",result.route.name);
      const map=routeMap(result.route);
      if(map)route.append(map);
      if(result.route.provider==="BRouter / OpenStreetMap"){
        const osm=el("a","","© OpenStreetMap contributors");
        osm.href="https://www.openstreetmap.org/copyright";osm.target="_blank";osm.rel="noopener noreferrer";
        route.append(el("small","","BRouter"),osm);
      } else if(result.route.provider)route.append(el("small","",result.route.provider));
      const choices=(result.choices||[]).filter(c=>finite(c.start) && c.start>Date.now() && c.end>c.start).slice(0,12);
      if(choices.length){
        const choice=selectField(route,"Departure",choices.map((c,i)=>[i,day(c.start)+" · "+clock(c.start)+" – "+clock(c.end)]));
        const report=el("div","h6-readout");
        const paint=()=>{
          const c=choices[+choice.value];
          report.replaceChildren(el("strong","",metric(c.rainChance,"% rain")+" · "+metric(c.gust," km/h gusts")),
            el("span","",c.forecastPartial?"Partial route forecast":c.daylight===true?"In daylight":"Check daylight"));
          if(finite(c.rainChance))progress(report,c.rainChance,100,"Rain chance");
          for(const w of c.warnings||[])report.append(el("span","",w.event||"Weather warning"));
        };
        choice.addEventListener("change",paint);paint();route.append(report);
      }
    }
    card.append(control("Review in Ride Watch",()=>ctx.ride(extra.range.date)),control("Open routes",()=>open("fitness","routes")));
  } else if(kind==="late") {
    for(const t of extra.items) card.append(control(t.title,()=>jump("mail",t.id)));
    card.append(control("Open Mail",()=>open("mail")));
  } else if(kind==="person") {
    for(const m of extra.matches) {
      const section=panel(card,names[m.app],m.title);
      section.append(control("Open in "+names[m.app],m.run),control("Link to project",()=>pin(m.title,names[m.app],[m.app])));
    }
    if(!extra.matches.length) card.append(el("span","","No matching records were returned."));
    card.append(control("Review follow-up",()=>next({app:"reminders",action:"reminder",title:"Follow up with "+input.query,apps:input.apps},"Review follow-up")));
  } else reports(ctx);
}
