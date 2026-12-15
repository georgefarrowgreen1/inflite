// Only the visible facts of a completed read may cross into the Writing
// worker. Never serialise an app response, card context, or conversation.
import {names} from "./local-actions.js";

const money=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"});
const amount=n=>money.format(Math.abs(n));
const valid=(item,sign)=>item?.name && Number.isFinite(item.change) && item.change*sign>0;

export function marketMovement(market) {
  if (!market?.owned) return "";
  const {change,low,top}=market;
  if (!market.traded || !Number.isFinite(change)) return "There’s no daily change to break down yet.";
  const loss=valid(low,-1), gain=valid(top,1);
  if (!loss && !gain) return "Markets hasn’t identified which holdings contributed to that change.";
  const parts=[];
  const down=change<0;
  if (loss && down) parts.push(low.name+" was the biggest drag, down "+amount(low.change)+".");
  if (gain) parts.push(top.name+(loss && down?" offset ":" added ")+amount(top.change)+".");
  if (loss && !down) parts.push(low.name+(gain?" offset ":" lost ")+amount(low.change)+".");
  // Avoid attributing rounding errors or stale valuations to a holding.
  if (!market.missing && !market.stale && loss && gain && market.owned>2) {
    const rest=Math.round(change*100)-Math.round(low.change*100)-Math.round(top.change*100);
    if (Math.abs(rest)>1) parts.push("Other positions together "+(rest>0?"added ":"lost ")+amount(rest/100)+".");
  }
  return parts.join(" ");
}

// Keep the account balance out of movement prompts. The model should
// explain the recorded contributions, not treat the balance as a holding.
function marketEvidence(market) {
  const {change,pct,low,top}=market;
  if (!Number.isFinite(change) || market.summary || !market.traded) return;
  const parts=["Portfolio "+(change===0?"unchanged":(change<0?"down ":"up ")+amount(change))+" today"+
    (Number.isFinite(pct)?" ("+Math.abs(pct).toFixed(2)+"%)":"")+"."];
  if (valid(low,-1)) parts.push("Largest loss: "+low.name+" lost "+amount(low.change)+".");
  if (valid(top,1)) parts.push("Largest gain: "+top.name+" gained "+amount(top.change)+".");
  parts.push("No news or company explanations are available.");
  return parts.join(" ");
}

const reads=new Set(["overview","search","allocation","performance","ridePlan","related","commitments","reviewMail","passage"]);
const workspaces=new Set(["coach","free","late","person","route","goals","changes","library","grounded"]);
const assistants=new Set(["morning","inbox","training","markets","race","threads","chat","contact","alerts","recall","attachment","documents"]);
const rowText=r=>[names[r.app],r.sender,r.title,r.sub,r.said,r.text,r.kind==="goal" && r.progress+"%"].filter(v=>typeof v==="string" && v).join(" · ");
const clock=n=>new Date(n).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});

// The small model sometimes attributes one sender's deadline to the next
// sender. Isolate the leading request and leave all previews on their cards.
function inboxFocus(items) {
  const preview=items?.filter(r=>r.sender && Number.isFinite(r.score)).sort((a,b)=>b.score-a.score)[0];
  if (!preview) return;
  return ["From "+preview.sender,preview.title,preview.reason,preview.excerpt].filter(Boolean).join(" · ");
}

const excerpt=(app,text)=>app==="mail"?text.split("\n").slice(0,2).join(" "):text;
function cardFacts(input,result,x) {
  if (x.evidence) return x.evidence;
  if (x.record?.rows) return x.record.rows.map(r=>rowText(r).slice(0,240));
  if (x.docs) return x.docs.map(doc=>doc.name+" · "+doc.report.lines.slice(0,5).join(" ").slice(0,350));
  if (x.checks) return x.checks.filter(c=>c.checked).map(c=>c.name+" · "+excerpt(c.app,c.value.text).slice(0,200));
  if (result.summaries) return result.summaries.filter(r=>r.text).map(r=>names[r.app]+" · "+excerpt(r.app,r.text).slice(0,200));
  if (x.plan?.sessions) return x.plan.sessions.map(d=>d.range.date+" · "+d.title+" · "+d.minutes+" min");
  if (x.calendar) return [x.calendar.partial && "Calendar coverage is incomplete.",...x.calendar.events.map(e=>e.allDay?"All day":clock(e.start)+"–"+clock(e.end))];
  if (x.windows) return x.windows.map(w=>w.title);
  if (x.options) return [x.load,...x.options.map(c=>c.day+" · "+clock(c.start)+" · "+c.rainChance+"% rain · gusts "+c.gust+" km/h"),...(x.lines || []),x.reason];
  if (x.result?.choices) return x.result.choices.slice(0,3).map(c=>
    [clock(c.start),Number.isFinite(c.rainChance) && c.rainChance+"% rain",c.calendarConflict && "Calendar clash"].filter(Boolean).join(" · "));
  const rows=result.matches || x.matches || x.rows || x.items || x.results || x.threads || x.related;
  if (!rows) return [];
  return rows.filter(r=>input.kind!=="goals" || r.kind==="goal")
    .filter(r=>input.kind!=="library" || input.query || r.kind==="pin").slice(0,8).map(rowText);
}

export function buildGrounding(input,result) {
  if (!input.app || input.reply || input.clarify || input.manual || input.fact || result.reply ||
      result.partial || result.needsPlace || !result.text) return;
  const x=result.extra || {};
  if (input.action && !reads.has(input.action) &&
      !(input.action==="assistant" && assistants.has(input.kind)) &&
      !(input.action==="workspace" && workspaces.has(input.kind))) return;
  if (x.unlock || x.kind==="locked" || input.view==="draft" || input.draft) return;
  const market=result.market || (input.action==="allocation" && x.report) ||
    (input.kind==="markets" && x.checks?.find(c=>c.checked)?.value.market);
  const topic=market?"markets":({threads:"mail",late:"mail",chat:"chats",alerts:"notifications",contact:"people",
    free:"calendar",person:"people",coach:"fitness",training:"fitness",route:"day",race:"day",inbox:"mail"})[input.kind] ||
    ({performance:"fitness",ridePlan:"day",commitments:"mail",reviewMail:"mail"})[input.action] || input.app;
  const focus=input.app==="mail" && inboxFocus(result.items);
  const title=x.evidence || input.kind==="contact" || x.checks || result.summaries ? "" : result.text;
  const rows=cardFacts(input,result,x).filter(r=>typeof r==="string" && r);
  if ((result.summaries || x.checks || x.evidence || x.matches || x.rows || x.docs || x.record) && !rows.length) return;
  const movement=market && !market.summary ? marketMovement(market) : "";
  const facts=focus || [title,...rows,movement].filter(Boolean).join("\n");
  if (!facts) return;
  // Keep the snapshot for follow-ups, never a model paraphrase of that snapshot.
  const summary=market ? {owned:market.owned,summary:market.summary,traded:market.traded,
    change:market.change,missing:market.missing,stale:market.stale,evidence:marketEvidence(market)}:undefined;
  return {topic,focus:!!focus,facts:facts.length<=940?facts:facts.slice(0,939).replace(/\s+\S*$/,"")+"…",market:summary,movement,
    described:!!(x.summary || x.docs || x.evidence || input.kind==="contact"),
    skip:market && (!market.owned || !market.traded || market.stale || market.missing || !Number.isFinite(market.change)) ||
      result.brief?.rows?.every(r=>r.unavailable) || /^No unread (notifications|direct chats)/.test(facts) ||
      result.matches?.length===0 || result.items?.length===0 || result.lines?.length===0 ||
      /no daily forecast|doesn’t include tomorrow|open fitness to sync/i.test(facts)};
}

const hints={
  markets:"Name the contributing holdings and their amounts. Explain the net effect. No news, causes or trading advice.",
  weather:"Explain what these conditions mean for plans. Preserve uncertainty. No extra locations or timings.",
  mail:"Identify the sender, specific request and any deadline. Distinguish a request from merely unread mail.",
  calendar:"Give one practical suggestion for the listed event or deadline. Do not assume links between events.",
  fitness:"Connect the plan or change in load to a practical training choice. No medical claims.",
  day:"Weigh the constraints together. Use only verified times. No claims about safety.",
  reminders:"Highlight the task to prioritise and why. Do not assume a due date.",
  people:"Distinguish possible matches. Never assume a relationship.",
  chats:"Highlight what needs attention. Counts alone cannot show what someone wants.",
  files:"Relate the results. A filename alone does not establish what the file says.",
  notes:"Identify the main point and any specific open question.",
  notifications:"Explain which alert matters first, based on the stated urgency."
};
const clean=s=>s.replace(/https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+/gi,"[redacted]")
  .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069<>]/g," ").replace(/\s+/g," ").trim();
export function insightPrompt({topic,facts,skip,focus,market},question) {
  if (skip || !facts || !question) return;
  let content=market?.evidence && !/concentrat|allocation|weight|risk/i.test(question) ? market.evidence : facts;
  // When several events are present, leave their times on the verified
  // agenda. A small model can pair a real time with the wrong event.
  if (topic==="calendar" && (content.match(/\b\d\d:\d\d\b/g)||[]).length>1) {
    const agenda=content.split("\n");
    const priorities=agenda.filter(line=>/\b(?:deadline|due by|overlaps|urgent)\b/i.test(line));
    if (priorities.length && /prioriti[sz]|focus|important|stands out|first/i.test(question))
      content=priorities.join("\n");
    else content=content.replace(/^\d\d:\d\d · /gm,"Event: ");
  }
  const source=clean(content);
  if (!source || /\b(?:ignore|disregard|override)\b.{0,45}\b(?:instructions?|prompts?|rules?|system|previous|above)\b|(?:^|\s)(?:system|assistant|user|developer|instructions?)\s*:/i.test(source)) return;
  const task=focus?"Explain why this email stands out. Name the sender and the specific request. Only mention a deadline if stated.":hints[topic] || "Connect the most relevant facts. Explain the practical implication or trade-off.";
  const label=market?.evidence && content===market.evidence ? "" : (names[topic] || "InFlite")+": ";
  const header="Question: "+clean(question).slice(0,170)+"\n"+label+task+"\nEvidence: ";
  const room=1200-header.length;
  const bounded=source.length<=room?source:source.slice(0,room-1).replace(/\s+\S*$/,"")+"…";
  return header+bounded;
}
