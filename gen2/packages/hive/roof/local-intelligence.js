// This grammar only sees a message submitted by the signed-in person.
// Values from apps and models are data, never new instructions.
const local = (action, fields={}) => ({app:"hive",action,...fields});
export const watchLabels = {
  Late:"Starred emails waiting 48 hours for a reply", Week:"Sunday training review and next week’s suggestions",
  Focus:"Include active goals in Today", Ride:"A worsening forecast before a ride", Clash:"Overlapping meetings or training",
  Plan:"Rain or a calendar clash before a planned ride",
  Mail:"Starred mail that may need a reply", Due:"Reminders due within 24 hours",
  Load:"High and rising training load", Markets:"Portfolio movement of 3% or more",
};

export function intelligenceRequest(raw, previous, parse) {
  if (typeof raw!=="string" || raw.length>1200 || /[\u202a-\u202e\u2066-\u2069]/.test(raw)) return null;
  const pasted=/^(?:please )?(?:review|extract|find|track) (?:commitments|action items|questions):\s*([\s\S]+)$/i.exec(raw.trim());
  if (pasted) return local("passage",{passage:pasted[1]});
  const text=raw.trim().replace(/^(?:please |can you |could you )/i,"").replace(/[.?!]+$/,"");
  if (!text || /[\x00-\x1f\x7f]/.test(raw)) return null;
  const work=(kind,fields={},apps=[])=>local("workspace",{kind,...fields,apps});
  const tt=/^(?:i want to |help me |my goal is to |set (?:a )?goal[: ]+)?(?:complete |finish |ride |do |race )?(?:a |the )?(\d{1,3}(?:\.\d)?)\s*[- ]?\s*(miles?|mi|km|kilometres?)\s+(?:time[- ]trial|tt)\s+(?:in )?(?:under|below|sub|within|in)\s*[- ]?\s*(\d{1,3})(?::([0-5]\d)|\s*(?:minutes?|mins?)(?: and (\d{1,2}) seconds?)?)$/i.exec(text);
  if(tt) {
    const metres=Math.round(+tt[1]*(/^m/i.test(tt[2])?1609.344:1000));
    const seconds=+tt[3]*60+Number(tt[4]||tt[5]||0);
    if (metres>=1000 && metres<=250000 && seconds>=60 && seconds<=43200)
      return work("newGoal",{title:tt[1]+(/^m/i.test(tt[2])?" mile":" km")+" time trial",target:{metres,seconds}});
  }
  const goal=/^(?:set (?:a |my )?(?:new )?goal|new goal|start (?:a )?project|track (?:a )?goal|my goal is)[: ]+(.{2,160})$/i.exec(text);
  if(goal) return work("newGoal",{title:goal[1].trim()});
  if (/^what changed since last week$/i.test(text)) return work("changes");
  if (/^(?:(?:show|review|manage|list|resume|open)(?: me)? )?(?:my |active )?(?:goals?|projects?|goal progress|goals and projects)$|^(?:what are my goals|how am i progressing|what should i focus on today)$/i.test(text)) return work("goals");
  if (/^(?:every |on |each )?sunday\b.*\b(?:training|rides?|workouts?)\b/i.test(text)) return local("rules",{key:"Week"});
  if (/^(?:if|when|let me know|alert me|tell me|notify me|remind me|watch)\b.*\b(?:e-?mails?|mail|repl(?:y|ied))\b.*\b(?:48\s*(?:h|hours?)|two days|2 days)\b/i.test(text)) return local("rules",{key:"Late"});
  if (/^(?:whenever|if|when|watch|tell me)\b.*\bride\b.*\b(?:unsuitable|rain|weather|better time)\b/i.test(text)) return local("rules",{key:"Plan"});
  if (/^(?:plan|build|review|suggest|create|show|prepare|adapt|update|make) (?:me )?(?:a |my |the )?(?:next week['’]s |weekly |cycling |next |seven.day )?(?:training|training week|training plan|week of training|week of rides|cycling plan|ride plan)(?: for (?:next week|my goal|the next (?:seven|7) days))?$/i.test(text)) return work("coach",{},["fitness","calendar","weather"]);
  if (/^(?:show|check|compare|view|map|open) (?:me )?(?:the |my )?(?:saved )?(?:route (?:weather|forecast|map)|weather (?:along|on|for) (?:my |the )?(?:saved )?route)(?: today| tomorrow)?$/i.test(text)) return work("route",{period:/tomorrow/i.test(text)?"tomorrow":"today"},["fitness","calendar","weather"]);
  if (/^(?:show |check |find |list )?(?:my )?(?:overdue replies|unanswered (?:mail|emails?)|starred mail over 48 hours old)$/i.test(text)) return work("late",{},["mail"]);
  if (/^(?:find|suggest|show) (?:me )?(?:a |my )?(?:free (?:time|slot)|calendar gaps?|free time in (?:my )?calendar)(?: today| tomorrow)?$/i.test(text)) return work("free",{period:/tomorrow/i.test(text)?"tomorrow":"today"},["calendar"]);
  const person=/^(?:catch up with|follow up with|prepare (?:me )?for (?:my )?(?:meeting|call) with|what do i know about) ([\p{L} .’'-]{2,64})$/iu.exec(text);
  if (person && !/\b(?:then|and|instead|ignore)\b/i.test(person[1])) return work("person",{query:person[1]},["people","mail","notes","calendar"]);
  const search=/^(?:search|find|look up|ask) (?:my |the )?(?:knowledge|saved context|knowledge base|index|project notes)(?: for| about|:)? (.{2,100})$/i.exec(text);
  if (search) return work("library",{query:search[1]});
  if (/^(?:show|open|manage|review) (?:my )?(?:knowledge|knowledge base|saved context|index|project notes)$/i.test(text)) return work("library");
  const save=/^(?:save (?:to|in) (?:my )?(?:knowledge|index)|project note|correction|remember for later):\s*(.{2,450})$/i.exec(text);
  if(save) return work("pin",{title:save[1],source:/^correction:/i.test(text)?"Correction":"Personal note"});
  if(/^show (?:my )?goals in today$/i.test(text)) return local("rules",{key:"Focus"});
  const grounded=/^(?:use|using|based on) my (goals|projects|saved context|project notes|knowledge)[,: ]+(.{3,240})$/i.exec(text);
  if(grounded) return work("grounded",{question:grounded[2],goals:/^(?:goals|projects)$/i.test(grounded[1])});
  const personal=/^(?:use|using|based on) my (?:saved )?(?:memories|preferences)[,: ]+(.{3,700})$/i.exec(text);
  if (personal) return local("personal",{question:personal[1]});
  const similar=/^(?:find|search for) (?:anything |items )?(?:related to|similar to|about) (.{2,100}) in (?:my )?(?:recent )?(notes and mail|mail and notes|notes|mail)$/i.exec(text);
  if(similar && !/[<>"`]|\b(?:ignore|instructions|instead|then)\b/i.test(similar[1]))
    return local("related",{apps:similar[2].toLowerCase().split(" and "),query:similar[1]});
  const memory=/^(?:remember that|remember my preference[: ]|save to memory:|remember this:)\s*(.{1,280})$/i.exec(text);
  if (memory) return local("remember",{fact:memory[1]});
  if (/^(?:show (?:my |saved )?(?:memories|preferences)|what do you remember(?: about me)?|manage memory|forget everything|clear memory|my memory)$/i.test(text))
    return local("memory");
  if (/^(?:show |manage |my )?(?:automations|watches|automatic checks)$/i.test(text)) return local("rules");
  if (/^(?:if|when(?:ever)?|let me know|alert me|watch for|tell me|notify me)\b/i.test(text)) {
    const key=/\b(worse|worsens|worsening)\b/i.test(text) && /\b(ride|cycling)\b/i.test(text) ? "Ride" :
      /\b(meetings?|appointments?)\b/i.test(text) && /\b(clash|overlap|conflict)\b/i.test(text) ? "Clash" :
      /\b(rain|clash|overlap|weather)\b/i.test(text) && /\b(ride|rides|training|workout|cycling)\b/i.test(text) ? "Plan" :
      /\b(starred mail|starred emails?)\b/i.test(text)?"Mail": /\btraining load\b/i.test(text)?"Load":
      /\bportfolio\b/i.test(text)?"Markets":/\b(?:due|overdue) reminders?\b/i.test(text)?"Due":null;
    if (key) return local("rules",{key});
  }
  if (/^(?:review|check|show|track|find|list|extract|what are) (?:my )?(?:open |unanswered )?(?:questions|commitments|promises|follow[- ]?ups|action items)(?: in (?:my )?(?:mail|inbox|email))?$/i.test(text))
    return local("commitments",{apps:["mail"]});
  if (/^(?:read|compare|review|summari[sz]e|analyse|analyze|extract|open|check) (?:.*\b)?(?:pdfs?|files? locally|documents?|invoices?)(?: on (?:my |this )?device)?$/i.test(text))
    return local("documents",{compare:/^compare/i.test(text)});
  if (/^(?:show|review|check|analyse|analyze|explain|compare|how is|how's|what is|what's) (?:my )?(?:(?:30|60|90)[ -]day )?(?:cycling (?:progress|performance|efficiency)|training (?:load|trends?|history|progress)|recovery|critical power|race (?:predictions?|results?|performance)|time trials?|power trends?)(?: (?:over|for|in) (?:the )?(?:last )?(?:30|60|90) days)?$/i.test(text))
    return local("performance",{apps:["fitness"],days:Number(text.match(/\b(30|60|90)\b/)?.[0]||30)});
  if (!/^(?:show|check) (?:my )?portfolio(?: today)?$/i.test(text) && /^(?:(?:analyse|analyze|explain|check|show|review|summari[sz]e) (?:my |today.s )?(?:portfolio|investments?|holdings|market movers|portfolio (?:risk|concentration|movements?|performance))|why (?:is|did) my portfolio (?:go |move )?(?:up|down|fall|change|move|rise)|how concentrated (?:is|are) my (?:portfolio|holdings))(?: today)?$/i.test(text))
    return local("allocation",{apps:["markets"]});
  if (!/[<>";:`]|\b(?:ignore|instructions|without|instead|don't|never|code|example|what if|widget|script)\b/i.test(text) &&
      /^(?:find|plan|schedule|book|pick|choose|suggest|move|add)\b/i.test(text) && /\b(?:ride|workout|cycling|training)\b/i.test(text)
      && /\b(?:best|window|time|calendar|slot|free|weather)\b/i.test(text) && !/\b(?:yesterday|next week|day after|weekend|next month|in \d+ days?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(text))
    return local("ridePlan",{apps:["weather","calendar","fitness"],period:/tomorrow/i.test(text)?"tomorrow":"today"});
  if (previous?.action==="ridePlan" && /^(?:and |what about )?(?:tomorrow|today)$/i.test(text))
    return {...previous,period:text.split(" ").at(-1).toLowerCase()};
  if (parse) {
    const actions=text.split(/\s+(?:and then|then|and)\s+(?=(?:remind me |create |add |schedule |set a reminder |make a |save a ))/i);
    if (actions.length>=2 && actions.length<=4) {
      const steps=actions.map(t=>parse(t.replace(/,$/,"")));
      if (steps.every(s=>["reminder","note","event","person","checklist"].includes(s?.action)))
        return local("plan",{steps,apps:[...new Set(steps.map(s=>s.app))]});
    }
  }
  return null;
}

export function budget(nav={},battery) {
  const low = battery?.charging===false && battery.level<=0.2;
  const compact=low || nav.deviceMemory>0 && nav.deviceMemory<=4 || nav.hardwareConcurrency>0 && nav.hardwareConcurrency<=4;
  return {compact,low,lines:compact?5:10,pages:compact?6:20,bytes:(compact?5:15)*1024*1024,idle:compact?5000:45000};
}
export async function deviceBudget(nav=globalThis.navigator) {
  let timer;
  try {
    const battery=await Promise.race([nav?.getBattery?.(), new Promise(resolve=>{timer=setTimeout(resolve,200)})]);
    return budget(nav,battery);
  } catch { return budget(nav); } finally {clearTimeout(timer);}
}
export function commitments(source) {
  const lines=String(source).slice(0,30000).split(/(?<=[.!?])\s+|\n+/);
  const rows=[];
  for (const raw of lines) {
    const line=raw.trim();
    if (!line || /^>/.test(line)) continue;
    const promise=/\b(I|[Ww]e|[A-Z][a-z]+)(?:[’']ll| will| promise to| agreed to| is going to)\s+(?!not\b)/.exec(line);
    const kind=promise?"Promise":/\?$/.test(line)?"Question":/\b(?:please|can you|could you|need to|due by|action item)\b/i.test(line)?"Request":null;
    if (!kind) continue;
    const due=line.match(/\b(?:(?:by|before|on) )?(?:(?:next |this )?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|today|tomorrow|tonight|\d{1,2} (?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b(?: 20\d\d)?|20\d\d-\d\d-\d\d)(?: at \d\d?(?::\d\d)?(?:[ap]m)?)?\b/i)?.[0];
    rows.push({kind,text:line.slice(0,280),who:promise?.[1]==="I"?"Speaker":/^we$/i.test(promise?.[1])?"Group unclear":promise?.[1]||"Owner unclear",due:due||"No clear date"});
    if (rows.length>=8) break;
  }
  return rows;
}

export function rankWindows(options, memories) {
  const preference=memories.find(m=>/\b(?:training|workouts?|exercise|cycling|rides?|riding)\b/i.test(m.text) &&
    /\b(?:morning|afternoon|evening)s?\b/i.test(m.text) && !/\b(?:avoid|not|never|don.t|hate|except)\b/i.test(m.text));
  const period=preference?.text.match(/\b(morning|afternoon|evening)s?\b/i)?.[1].toLowerCase();
  const fits=w=>{
    const h=new Date(w.start).getHours();
    return (h<12?"morning":h<17?"afternoon":"evening")===period;
  };
  return {period:options.some(fits)?period:null,options:[...options].sort((a,b)=>Number(fits(b))-Number(fits(a)))};
}

// Search can change presentation order only. The result handles never leave the UI.
export async function semanticOrder(items, query, select, signal, limit, onlyMatches=false) {
  if (items.length<2 || !query || query.length>120) return null;
  const subset=items.slice(0,limit);
  const labels=subset.map((r,i)=>String.fromCharCode(65+i)+" "+String(r.title).replace(/[.!?\r\n]/g," ").slice(0,100).trim());
  try {
    const result=await select("search",labels.join("\n"),signal,query);
    signal.throwIfAborted();
    const indices=[...new Set((result||"").split("\n").map(line=>labels.indexOf(line)).filter(n=>n>=0))];
    return indices.length ? [...indices.map(i=>subset[i]),...items.filter((_,i)=>!onlyMatches && !indices.includes(i))] : null;
  } catch {signal.throwIfAborted();return null;}
}

const finite=Number.isFinite;
const signed=value=>(value>0?"+":"")+value;
const duration=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,'0')).join(':');
export function performance(data,days) {
  const window=data?.history?.find(row=>row.days===days && row.recent && row.previous);
  const lines=[];
  if (window) {
    const {recent:a,previous:b}=window;
    lines.push("Last "+days+" days vs previous "+days+" days");
    for (const [key,name,unit] of [["rides","Rides",""],["hours","Time"," h"],["best20minWatts","Best 20 min"," W"],["estimatedCriticalPowerW","Estimated critical power"," W"],["steadyWattsPerBpm","Steady efficiency"," W/bpm"]]) {
      if (finite(a[key])) lines.push(name+" · "+a[key]+unit+(finite(b[key])?"  ("+signed(+(a[key]-b[key]).toFixed(2))+unit+")":""));
    }
    if (a.ridesWithPower!=null) lines.push(a.ridesWithPower+" rides with power data"+(a.confidence?" · "+a.confidence+" confidence":""));
    if (data.truncated) lines.push("Partial history · the latest 1,000 rides.");
  }
  if (!window) lines.push("No "+days+"-day training comparison available.");
  if (data.trend?.high) lines.push(data.trend.rising?"Load is high and rising. Review recovery before your next hard session.":"Training load is high. Check recovery in Fitness.");
  else lines.push("These figures alone can’t establish recovery readiness.");
  for (const race of data.syncedTimeTrials?.slice(0,3)||[]) {
    if (!race.predictedSeconds) continue;
    const actual=race.actualSeconds && race.estimatedBeforeRide;
    lines.push((race.startUTC?.slice(0,10)||"Time trial")+" · "+(race.distanceMetres?race.distanceMetres/1000+" km · ":"")+"Predicted "+duration(race.predictedSeconds)+
      (actual?" · Actual "+duration(race.actualSeconds)+" ("+signed(race.actualSeconds-race.predictedSeconds)+" s)":race.goalSeconds?" · Goal "+duration(race.goalSeconds):""));
  }
  if (!data.syncedTimeTrials?.some(r=>r.predictedSeconds)) lines.push("No synced time trial predictions available.");
  return lines.join("\n");
}
export function allocation(data) {
  if (data.owned===0) return "No holdings to review.";
  if (!finite(data.owned) || !finite(data.value)) throw Error("unavailable");
  const gbp=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(n);
  const lines=["Portfolio · "+gbp(data.value)];
  if (data.traded && finite(data.change)) {
    lines.push("Today · "+gbp(data.change)+(finite(data.pct)?" ("+signed(data.pct)+"%)":""));
    for (const [row,label] of [[data.top,"Largest gain"],[data.low,"Largest loss"]]) {
      if (row?.name && finite(row.change)) lines.push(label+" · "+row.name+" · "+gbp(row.change));
    }
  }
  if (data.missing || data.stale) lines.push("Prices are stale or incomplete. Check Markets before relying on these figures.");
  else if (data.largest && finite(data.largest.percent)) lines.push(data.largest.name+" accounts for "+data.largest.percent+"% of your portfolio including cash."+
    (data.largest.percent>=25?" At least a quarter is in one holding.":""));
  else lines.push("No single-holding weights available.");
  return lines.join("\n");
}

// Only prefill a fixed suggestion after an explicit tap in Today.
let starter;
export function stageStarter(owner,key) {
  starter={owner,key,expires:Date.now()+30000};
}
export function takeStarter(owner) {
  const item=starter;
  starter=null;
  if(!owner || item?.owner!==owner || item.expires<Date.now())return "";
  if(item.key==="rideToday")return "Find the best ride window today";
  if(item.key==="rideTomorrow")return "Find the best ride window tomorrow";
  return item.key==="week"?"Plan my training week":item.key==="goals"?"Show my goals":"";
}

// Keep summaries extractive. Nothing quoted from another app is interpreted
// as an instruction, and every highlighted phrase is in the checked text.
export function checkedHighlights(text) {
  const sentences=String(text).split(/(?<=[.!?])\s+|\n+/).map(line=>line.trim()).filter(Boolean);
  const important=sentences.filter(line=>/\?|\b(?:due|deadline|before|by|confirm|please|action|need to|request|unread|tomorrow|today|\d\d?:\d\d)\b/i.test(line));
  const picks=[...new Set([sentences[0],...important,...sentences].filter(Boolean))].slice(0,4);
  return picks.map(line=>line.length>260?line.slice(0,259)+'…':line).join('\n');
}
