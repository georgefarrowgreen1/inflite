// A plan is a fixed set of authenticated reads. Local inference may describe
// their results, but only a separate UI approval can reach a write adapter.
import {goalBook,visibleRows,findContext,optional,today,dateAt,weeklyReview} from "./local-goals.js";
import {memoryVault} from "./local-private.js";
import {allocation,rankWindows} from "./local-intelligence.js";
import {workflows} from "./local-capabilities.js";

const finite=Number.isFinite;
export const stamp=at=>new Date(at).toLocaleString("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
export async function gather(steps,signal) {
  const settled=await Promise.allSettled(steps.map(s=>Promise.resolve().then(s.run)));
  signal.throwIfAborted();
  return settled.map((r,i)=>{
    const {app,name}=steps[i];
    if(r.status==="rejected")optional(r.reason,signal);
    const value=r.status==="fulfilled"?r.value:null;
    return {name,app,value,checked:!!value && !value.needsPlace,reason:value?.needsPlace?value.text:"Unavailable. Try again or check access."};
  });
}
export async function recall({owner,current,signal,allowed},query="") {
  const prefs=await memoryVault(owner,current).edit();
  const goals=visibleRows(await goalBook(owner,current).read(),allowed);
  const all=[...prefs.map(r=>({...r,kind:"memory",title:r.text,history:[]})),...goals];
  if(!query)return {rows:all};
  const {selectLocalLines}=await import("./local-tool.js");
  return findContext(all,query,signal,selectLocalLines);
}
export async function changeMemory({owner,current},before,text,category,days=90) {
  const clean=text.trim();
  if(!clean || clean.length>280 || /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(clean) || ![1,7,30,90].includes(days))throw Error("invalid");
  return memoryVault(owner,current).edit({mutate(rows,now){
    const row=before && rows.find(r=>r.id===before.id);
    if(before && (!row || row.text!==before.text || row.until!==before.until))throw Error("changed");
    if(!before && rows.length>=24)throw Error("full");
    if(rows.some(r=>r.text===clean && r.id!==before?.id))throw Error("duplicate");
    return [{id:before?.id||crypto.randomUUID(),text:clean,category,until:now+days*86400000},...rows.filter(r=>r.id!==before?.id)];
  }});
}

// A saved ride is only recommended when both route coverage and daylight
// are known. Rank the two days on identical criteria, never fill missing data.
export function raceOptions(reviews,prefs,now=Date.now()) {
  const candidates=[];
  for(const {value} of reviews) {
    if(value?.state!=="ready" || !value.route || value.warningCoverage!=="complete")continue;
    for(const c of value.choices||[]) {
      if(!finite(c.start) || c.start<=now || !finite(c.end) || c.end<=c.start || c.daylight!==true ||
        c.forecastPartial!==false || !Array.isArray(c.warnings) || c.warnings.length || c.calendarConflict!==false || c.afterReturnBy ||
        !finite(c.rainChance) || !finite(c.gust) || c.rainChance<0 || c.rainChance>=50 || c.gust<0 || c.gust>=40)continue;
      const preferred=rankWindows([c],prefs).period;
      candidates.push({...c,route:value.route,day:value.day,preferred,score:c.gust+c.rainChance/2-(preferred?3:0)});
    }
  }
  candidates.sort((a,b)=>a.score-b.score || a.start-b.start);
  const days=[...new Set(candidates.map(c=>c.day))];
  return days.map(day=>candidates.find(c=>c.day===day));
}
async function weekend(ctx) {
  const {data,signal,preview,allowed,owner,current}=ctx;
  if(!workflows.race.apps.every(allowed))return {text:"Enable Fitness, ride planning, Weather and Calendar to compare race times."};
  const now=new Date(),sat=now.getDay()===0?-1:6-now.getDay();
  const dates=[sat,sat+1].filter(n=>n>=0).map(n=>today(dateAt(now,n)).date);
  const checks=await gather([
    ...dates.map(day=>({app:"fitness",name:day,run:async()=>{
      const result=await preview(day);
      return result.day===day?result:null;
    }})),
    {name:"Training load",app:"fitness",run:()=>data({app:"fitness",view:"performance",date:today(now).date})}
  ],signal);
  const {value:stats}=checks.pop();
  const prefs=await memoryVault(owner,current).edit().catch(e=>optional(e,signal)||[]);
  const goals=await goalBook(owner,current).read().catch(e=>optional(e,signal)||[]);
  const goal=visibleRows(goals,allowed).find(g=>g.kind==="goal" && g.target && g.progress<100);
  const options=raceOptions(checks,prefs);
  const reason="I checked your saved route against Calendar, daylight and weather warnings. I excluded incomplete forecasts, rain chances of 50% or more and gusts of 40 km/h or more. I ranked the remaining times by gust speed plus half the rain percentage. A matching training preference subtracts three points. Lower scores rank first.";
  const lines=checks.map(({name,value})=>name+" · "+(options.some(c=>c.day===name)?"Window found":value?.state==="ready"?"No window met all checks":value?.state?.replaceAll("-"," ")||"Route or forecast unavailable"));
  const load=stats?.week?.recent?weeklyReview(stats):"Training load unavailable. Check recovery before racing.";
  const high=stats?.loadKnown && stats?.trend?.high===true;
  return {text:options.length?(high?"High training load. Consider recovery before a hard effort. ":"")+"Best conditions checked · "+stamp(options[0].start):"I couldn’t verify a suitable race window this weekend.",options,goal,reason,lines,load};
}

export async function plan(input,ctx) {
  const {kind}=input,recipe=workflows[kind];
  if(kind==="race")return weekend(ctx);
  const spec=recipe.apps.filter(app=>input.apps.includes(app) && ctx.allowed(app));
  const steps=spec.map(app=>({app,name:app[0].toUpperCase()+app.slice(1),run:()=>ctx.read({app,...(app==="mail"?{view:"attention"}:{period:"today"})})}));
  if(kind==="markets" && spec.includes("markets"))steps[0].run=async()=>{
    const market=await ctx.data({app:"markets",view:"allocation"});
    return {text:allocation(market),market};
  };
  const checks=await gather(steps,ctx.signal);
  const skipped=recipe.apps.filter(a=>!spec.includes(a));
  const count=checks.filter(c=>c.checked).length;
  const reason=checks.length?"I checked "+checks.map(c=>c.name).join(", ")+" for this review."+(spec.includes("mail")?" Mail ranks the latest 30 inbox previews. Open a conversation to read the messages.":""):"No sources enabled for this review.";
  const detail=count+" of "+checks.length+" checks returned data."+(skipped.length?" Access off for "+skipped.join(", ")+".":"");
  return {text:recipe.title+" · "+detail,checks,reason,routineReport:{title:recipe.title,detail}};
}
