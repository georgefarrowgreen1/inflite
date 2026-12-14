// Data supplied by apps, models and the user's notebook is never routed as a command.
import {encryptedRows} from "./local-private.js";
import {semanticOrder, deviceBudget} from "./local-intelligence.js";
import {lookupBody} from "./local-data.js";

export const bookPrefix="ifl:hive:goals:1:";
const day=86400000;
const finite=Number.isFinite;
export const today=(date=new Date())=>lookupBody({app:"calendar"},null,date);
export const dateAt=(date,offset)=>new Date(date.getFullYear(),date.getMonth(),date.getDate()+offset,12);
const validText=(text,max)=>typeof text==="string" && text.trim() && text.length<=max && !/[\u0000-\u0008\u202a-\u202e\u2066-\u2069]/.test(text);
function trialSetup(target,setup) {
  if(!setup)return;
  const {watts,cda,mass}=setup;
  if(!target || !finite(cda) || !finite(mass) || (watts!=null && (!finite(watts) || watts<30 || watts>1200)) ||
    !timeTrial(target,watts,cda,mass))throw Error("invalid");
  return {watts,cda,mass};
}
export function goalBook(owner,current,keyFor,storage) {
  const store=encryptedRows(bookPrefix,owner,current,keyFor,storage);
  // Mutations run under the same account lock as reads. A second tab may have
  // completed or removed a project while the first tab was showing a draft.
  const change=mutate=>store.edit({mutate});
  return {
    read:()=>store.edit(),
    clear:()=>store.edit({clear:true}),
    create:({title,target,source,project,setup,apps=[]})=>change((rows,now)=>{
      const kind=source?"pin":"goal";
      if(!validText(title,source?600:160) || (project && !rows.some(r=>r.id===project && r.kind==="goal" && r.progress<100))) throw Error("invalid");
      if(target && !(finite(target.metres) && target.metres>=1000 && target.metres<=250000 && finite(target.seconds) && target.seconds>=60 && target.seconds<=43200)) throw Error("invalid");
      if(rows.some(r=>r.title===title.trim() && r.kind===kind && r.project===project && r.target?.seconds===target?.seconds && r.target?.metres===target?.metres)) throw Error("duplicate");
      if(rows.filter(r=>r.kind===kind).length>=(source?40:12)) throw Error("full");
      return [{id:crypto.randomUUID(),title:title.trim(),kind,source,apps,project,target,setup:trialSetup(target,setup),progress:0,history:[],version:1,updated:now,until:now+365*day},...rows];
    }),
    update:(old,values)=>change((rows,now)=>{
      const row=rows.find(r=>r.id===old.id && r.version===old.version);
      if(!row) throw Error("changed");
      const {title,progress,note,done}=values;
      if(done==="delete") return rows.filter(r=>r.id!==row.id && r.project!==row.id);
      if(done==="undo") {
        if(!row.before)throw Error("changed");
        const next={...row,setup:undefined,...row.before,before:undefined,history:row.history.slice(1),version:row.version+1};
        return [next,...rows.filter(r=>r.id!==row.id)];
      }
      if(!validText(title,row.kind==="pin"?600:160) || !Number.isInteger(progress) || progress<0 || progress>100 || (note && !validText(note,160))) throw Error("invalid");
      const history=[{at:now,progress,note},...row.history].slice(0,12);
      const before={setup:row.setup,title:row.title,progress:row.progress,updated:row.updated,until:row.until};
      const next={...row,before,setup:trialSetup(row.target,values.setup)||row.setup,title:title.trim(),progress,history,version:row.version+1,updated:now,until:now+365*day};
      return [next,...rows.filter(r=>r.id!==row.id)];
    }),
  };
}

export function visibleRows(rows,allowed) {
  return rows.filter(r=>(r.apps||[]).every(allowed) && (!r.project || rows.some(p=>p.id===r.project)));
}
export async function findContext(rows,query,signal,select) {
  const terms=query.toLowerCase().split(/[^\p{L}\d]+/u).filter(t=>t.length>1 && !/^(the|my|in|is|of|an|and|for|at|on|to|what|when|how|do|can|me|it|about|should|are|this|that|from|with)$/.test(t));
  const limits=await deviceBudget();
  const scored=rows.map(r=>{
    const title=[r.title,...r.history.slice(0,2).map(h=>h.note)].join(" ").trim();
    return {row:r,title,score:terms.filter(t=>title.toLowerCase().includes(t)).length};
  }).sort((a,b)=>b.score-a.score);
  const hits=[];
  // Reuse one installed specialist per request. No downloads or remote search.
  if (!limits.low && select && scored.length>1) {
    const ranked=await semanticOrder(scored,query,select,signal,limits.lines,true);
    if (ranked) hits.push(...ranked);
  }
  return {semantic:!!hits.length,rows:[...new Set([...hits,...scored.filter(item=>item.score)])].slice(0,10).map(r=>r.row)};
}

export function timeTrial(target,watts,cda=.25,mass=85) {
  // Flat, still air. Power at cranks includes rolling and drivetrain losses.
  const v=target.metres/target.seconds, rolling=mass*9.80665*.004;
  const required=speed=>(.5*1.225*cda*speed**3+rolling*speed)/.975;
  if (!finite(v) || v<2 || v>25 || !(cda>=.15 && cda<=.6 && mass>=35 && mass<=200)) return null;
  const result={required:Math.ceil(required(v)),speed:+(v*3.6).toFixed(1)};
  if (!finite(watts) || watts<30 || watts>1200) return result;
  let lo=0,hi=40;
  for(let n=0;n<32;n++) {
    const mid=(lo+hi)/2;
    if(required(mid)>watts) hi=mid; else lo=mid;
  }
  const needed=(watts*.975-rolling*v)/(.5*1.225*v**3);
  return {...result,estimate:Math.round(target.metres/hi),cda:needed>0?+needed.toFixed(3):null};
}

export function slots(calendar,range,minutes,now=Date.now(),period) {
  if(!calendar || calendar.partial || !Array.isArray(calendar.events) ||
    calendar.events.some(e=>e.allDay || !finite(e.start) || !finite(e.end) || e.start>=e.end)) return [];
  if(!Number.isInteger(minutes) || minutes<1 || minutes>840 || !finite(range.from) || !finite(range.to))return [];
  const choices=[],cutoff=new Date(range.from).setHours(21,0,0,0);
  for(let i=0;i<28;i++) {
    const date=new Date(range.from);
    date.setHours(7,30*i,0,0);
    const start=+date,end=start+minutes*60000;
    if(start<=now || end>range.to || end>cutoff || calendar.events.some(e=>start<e.end && end>e.start)) continue;
    const block=date.getHours()<12?"morning":date.getHours()<17?"afternoon":"evening";
    if(!choices.some(c=>c.block===block)) choices.push({start,end,block});
  }
  return choices.sort((a,b)=>+(b.block===period)-+(a.block===period));
}
const occupied=kind=>["session","event","done","rest"].includes(kind);
const weatherKnown=w=>finite(w?.precipitationChance) && finite(w.gustKmh) && !!w.condition;
function trainingLevel(stats) {
  const sample=stats.history?.find(r=>r.days===30)?.recent;
  const high=stats.trend?.high===true;
  const cautious=high || stats.truncated || !stats.loadKnown || !sample || sample.rides<6 || !finite(sample.hours) || sample.hours<5;
  const powers=[sample?.estimatedCriticalPowerW,stats.ftpWatts].filter(w=>finite(w) && w>=30 && w<=1200);
  return {sample,cautious,high,power:powers.length?Math.min(...powers):null};
}
export function trainingWeek(stats,days,period,now=Date.now()) {
  const {sample,cautious,high,power}=trainingLevel(stats);
  const sessions=[];
  const checked=days.filter(d=>d.calendar && !d.calendar.partial && Array.isArray(d.calendar.events)).length;
  const forecast=days.filter(d=>weatherKnown(d.weather)).length;
  const schedule=days.filter(d=>d.fitness?.kind).length;
  const coverage=checked+forecast+schedule+Number(!!sample?.rides)+Number(!!stats.loadKnown);
  const total=3*days.length+2;
  const booked=days.filter(d=>occupied(d.fitness?.kind) && d.fitness.kind!=="rest").length;
  const busy=d=>occupied(d?.fitness?.kind) && d.fitness.kind!=="rest";
  let last=-2;
  const max=cautious?2:Math.min(4,Math.max(2,Math.round(sample.rides*7/30)));
  for(const [i,d] of days.entries()) {
    if(i-last<2 || (high && i===0) || sessions.length+booked>=max || !d.calendar || occupied(d.fitness?.kind) || busy(days[i-1]) || busy(days[i+1])) continue;
    const quality=!cautious && sessions.length===1;
    const minutes=cautious?30:quality?45:Math.max(30,Math.min(90,Math.round(sample.hours*12/sample.rides)*5));
    const choices=slots(d.calendar,d.range,minutes,now,period);
    if (!choices.length) continue;
    const w=d.weather;
    const inside=!weatherKnown(w) || w.precipitationChance>=50 || w.gustKmh>=40 || /thunder|snow|ice/i.test(w.condition);
    const title=(inside?"Indoor · ":"")+(cautious?"Easy spin":quality?"Tempo intervals":"Endurance ride");
    const zone=power?" (about "+Math.round(.8*power)+"–"+Math.round(.85*power)+" W)":"";
    const detail=quality?"10 min easy, 3 × 5 min comfortably hard"+zone+" with 5 min easy after each, 5 min cool-down.":"Keep a conversational pace. Rest if you feel unwell or unusually tired.";
    sessions.push({...d,choices,title,minutes,inside,detail});
    last=i;
  }
  return {sessions,cautious,high,sample,checked,forecast,schedule,coverage,total,booked,power};
}

export async function collectWeek(data,signal,now=new Date()) {
  const [stats,forecast]=await Promise.all([
    data({app:"fitness",view:"performance",date:today(now).date}),
    data({app:"weather"}).catch(error=>optional(error,signal))
  ]);
  const days=[];
  for(let n=1;n<=7;n+=2) {
    const group=[n,n+1].filter(i=>i<=7);
    days.push(...await Promise.all(group.map(async offset=>{
      const range=today(dateAt(now,offset));
      // Fitness projects through day six. The seventh day can only be provisional.
      const [calendar,fitness]=await Promise.all([
        data(range).catch(error=>optional(error,signal)),
        offset<=6 ? data({app:"fitness",date:range.date,weather:false}).catch(error=>optional(error,signal)) : null
      ]);
      return {range,calendar,fitness,weather:forecast?.days?.find(d=>d.date===range.date)};
    })));
  }
  return {stats,days,place:forecast?.place};
}
export function optional(error,signal) {
  signal.throwIfAborted();
  if(error.accountChanged || [401,403,409].includes(error.status) || ["session","session_changed","permission"].includes(error.message)) throw error;
  return null;
}
export async function checkEvent(input,data) {
  const range=today(new Date(input.dueAt));
  if(range.date!==input.checkDate || input.dueAt<=Date.now() || !Number.isInteger(input.minutes) ||
    input.minutes<1 || input.dueAt+input.minutes*60000>range.to) return false;
  const schedule=await data(range);
  if(schedule.state!=="ready" || schedule.partial || !Array.isArray(schedule.events) || schedule.events.some(e=>e.allDay || !finite(e.start) || !finite(e.end) || e.start>=e.end ||
    (input.dueAt<e.end && input.dueAt+input.minutes*60000>e.start))) return false;
  if(input.training) {
    const fit=await data({app:"fitness",date:range.date,weather:false});
    if(!["empty","ready"].includes(fit?.state) || occupied(fit?.kind) || (input.scheduled && (fit.state!=="ready" || fit.kind!=="none")))return false;
  }
  if(input.conditions) {
    const forecast=await data({app:"weather"});
    const w=forecast.days?.find(d=>d.date===range.date);
    if(forecast.state!=="ready" || !w || forecast.place!==input.conditions.place || w.gustKmh!==input.conditions.gust || w.precipitationChance!==input.conditions.rain ||
      w.condition!==input.conditions.condition) return false;
  }
  return true;
}

export function weeklyReview(stats) {
  const recent=stats?.week?.recent,previous=stats?.week?.previous;
  if(!recent || !finite(recent.hours) || !finite(recent.rides)) return "";
  const {cautious,high}=trainingLevel(stats);
  const advice=high?"Prioritise recovery next week.":cautious?"Next week, start with a short easy spin.":"Next week, space endurance and tempo days apart.";
  return recent.rides+(recent.rides===1?" ride · ":" rides · ")+recent.hours+" h in 7 days"+(finite(previous?.hours)?" vs "+previous.hours+" h previously":"")+
    " · "+advice;
}
