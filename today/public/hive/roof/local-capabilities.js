// Routes are derived solely from the user's command or a reviewed card control.
// A previous response may supply identifiers, never executable instructions.
export const workflows = {
  morning:{title:"Morning briefing",apps:["calendar","weather","reminders","mail","fitness"],weekday:-1,minute:420},
  inbox:{title:"Inbox review",apps:["mail","chats","reminders"],weekday:-1,minute:540},
  training:{title:"Training week",apps:["fitness","calendar","weather"],weekday:0,minute:1080},
  markets:{title:"Portfolio review",apps:["markets"],weekday:5,minute:1020},
  race:{title:"Race preparation",apps:["fitness","calendar","weather","rides"],weekday:5,minute:1080},
};
const scopes={threads:["mail"],attachment:["mail"],chat:["chats"],drive:["files"],edit:["notes"],move:["calendar"],alerts:["notifications"],contact:["people"]};
export const assistant=(kind,fields={})=>({app:"hive",action:"assistant",kind,apps:scopes[kind]||[],...fields});
export const reviewed=(kind,allowed,fields={})=>assistant(kind,{...fields,apps:workflows[kind].apps.filter(allowed)});
const days="sunday monday tuesday wednesday thursday friday saturday".split(" ");
export function capabilityRequest(raw,prior,allowed=()=>true) {
  if(typeof raw!=="string" || raw.length>360 || /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(raw))return;
  const text=raw.trim().replace(/[?!\.]+$/,"").replace(/’/g,"'").replace(/\s+/g," ").replace(/^please /i,"");
  const s=text.toLowerCase(), p=prior?.input;
  const run=Object.keys(workflows).find(kind=>s==="run "+workflows[kind].title.toLowerCase());
  if(run)return reviewed(run,allowed);
  if(/^(?:show (?:my )?|review (?:my )?|what are my )(?:pending actions|open commitments|saved commitments|pending commitments)$/.test(s))return assistant("recall",{pending:true});
  if(/^(?:save|export|turn) (?:that|it|this|the (?:answer|review)) (?:as a file|into a file|to files)$/.test(s) && prior?.answer && prior.answer.length<=30000 && !p?.action && !p?.app)
    return assistant("drive",{body:prior.answer});
  if(/^(?:hive assistant|hive 7|show (?:my )?(?:workflows|routines)|manage (?:my )?(?:workflows|routines)|routines|workflows|what's new in hive)$/.test(s))return assistant("routines");
  const schedule=/^(?:schedule |set up |create (?:a )?(?:routine|workflow) |every (?:day|morning|evening|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b|daily |weekly )/.test(s);
  if(schedule && !/\b(?:cancel|delete|send|pay|buy|sell|forward|remind|reminder|meeting|event)\b/.test(s)) {
    const kind=/training|train |workout/.test(s)?"training":/race|time trial/.test(s)?"race":/market|portfolio|financ/.test(s)?"markets":/inbox|mail/.test(s)?"inbox":/morning|brief/.test(s)?"morning":null;
    if(kind){
      const day=days.findIndex(d=>s.includes(d)),time=s.match(/\bat ([01]?\d|2[0-3])(?::([0-5]\d))?\s*(am|pm)?\b/);
      const minute=time?((time[3]?+time[1]%12+12*(time[3]==="pm"):+time[1])*60+Number(time[2]||0)):/evening/.test(s)?1080:workflows[kind].minute;
      return assistant("routines",{schedule:kind,weekday:day>=0?day:/daily|every (day|morning|evening)/.test(s)?-1:workflows[kind].weekday,minute});
    }
  }
  if(/^(?:when|what|which|compare|plan|prepare|find|review|race prep|best time).*\b(?:time trial|tt|race|racing|ride)\b.*(?:weekend|saturday|sunday)|^(?:weekend (?:race|ride|time trial)|race (?:prep|preparation)|prepare (?:me )?for (?:my )?race)$/.test(s))
    return reviewed("race",allowed);
  if(/^(?:give me |run |show |prepare )?(?:my |a )?(?:morning brief(?:ing)?|daily briefing|start my day|brief me for today|plan my day across inflite)$/.test(s))return reviewed("morning",allowed);
  if(/^(?:run |give me |show )?(?:my |a )?(?:inbox review|communication review|review my inbox and chats|catch me up on messages)$/.test(s))return reviewed("inbox",allowed);
  if(/^(?:review|show|check|summari[sz]e|read|prioriti[sz]e|manage|snooze|dismiss|reply to) (?:my |the )?(?:unread |waiting |recent |new )?(?:chat messages|chats?|conversations in chats)$/.test(s))return assistant("chat");
  if(/^(?:manage|prioriti[sz]e|triage|snooze|dismiss|sort|clear|review and manage) (?:my |the )?(?:unread )?(?:notifications|alerts)$/.test(s))return assistant("alerts");
  if(/^(?:manage|edit|show|change|review) (?:my )?(?:hive settings|hive preferences|alert settings|watch settings)$/.test(s))return assistant("settings");
  // Hive 9.4: Your voice. A sample is typed or pasted by the person; nothing is taken from an answer or an app.
  // (from the message as typed, so its own punctuation stays)
  const sample=raw.trim().match(/^(?:please )?(?:learn my voice from|learn how i write from|add (?:this )?to my voice|use this as my voice|save (?:this )?(?:as|to) my voice)[:\s]+(.{12,280})$/iu);
  if(sample)return assistant("voice",{sample:sample[1].trim()});
  if(/^(?:(?:show|manage|review|edit|set up|open|change) (?:my )?(?:writing )?(?:voice|writing style)|(?:my|your) voice|write like me|learn how i write|learn my (?:voice|writing style))$/.test(s))return assistant("voice");
  if(/^(?:manage|compare|read|organise|organize|review|rename|summari[sz]e|generate|create|write) (?:my |the |a )?(?:recent |new |two |last two )?(?:drive |text )?(?:files?|documents in files)(?: in files)?$/.test(s))return assistant("drive");
  if(/^(?:consolidate|merge|edit|update|combine|append to|revise) (?:my |the )?(?:recent |two )?notes?$/.test(s))return assistant("edit");
  if(/^(?:move|reschedule|change|resolve|fix|show|review) (?:my |the |an? )?(?:calendar |today's |tomorrow's )?(?:events?|meetings?|conflicts?|clashes)(?: today| tomorrow)?$/.test(s))return assistant("move",{offset:+s.includes("tomorrow")});
  const person=text.match(/^(?:relationship (?:summary|brief) (?:for|with)|summari[sz]e my relationship with) ([\p{L} .'-]{2,64})$/iu);
  if(person)return assistant("contact",{query:person[1],apps:["people","mail","calendar","notes"].filter(allowed)});
  const recall=text.match(/^(?:(?:search|browse|manage|find|edit|review) (?:my |hive )?(?:memory|memories)(?: for)?|what do you remember about|what have i told you about|what am i waiting (?:for|on))(?: (.{1,120}))?$/i);
  if(recall)return assistant("recall",{query:recall[1]||"",pending:s.startsWith("what am i waiting")});
  // Hive 9.5: the personal index, searched by meaning ("What do I have about the Lisbon trip?").
  const find=text.match(/^(?:what do i (?:have|know) (?:about|on)|what have i (?:got|written|noted|saved|said) (?:about|on)|find (?:anything|everything|things|stuff|what i have) (?:about|on|related to)|search (?:my )?(?:index|everything) for|look through my (?:things|stuff|notes) for|where did i (?:write|note|put|mention|save)(?: about)?) (.{2,160})$/iu);
  if(find)return assistant("find",{query:find[1]});
  const fact=text.match(/^(?:remember|save) (?:a |my )?(preference|relationship|pending action|commitment|decision):?\s+(.{2,260})$/i);
  if(fact)return assistant("recall",{category:fact[1].toLowerCase(),fact:fact[2]});
  if(/^why (?:that|this|did you (?:pick|choose|suggest|recommend) (?:that|it|this))(?: time)?$/.test(s) && p?.action==="assistant" && !(prior.grounding && /^why (that|this)$/.test(s)))return assistant("explain",{reason:prior.extra?.reason,apps:p.apps});
  if(/^(?:read|show|review|summari[sz]e|reply to|open) (?:the |this |that )?(?:whole |full |email |mail )?(?:thread|conversation|attachments?|email thread)(?: (?:for )?(?:number )?([1-6]))?$/.test(s)) {
    const item=prior?.items?.[Number(s.match(/\d$/)?.[0]||1)-1];
    const threadId=p?.threadId||item?.id,messageId=p?.messageId||item?.messageId;
    if(threadId && messageId && (p.app==="mail" || p.kind==="threads"))return assistant("threads",{threadId,messageId});
  }
}

// Hive 9.5: memory you review. A plain personal statement in a message ("I prefer aisle seats", "My sister is called
// Anna") is offered as a memory with a "Remember this?" control; nothing is kept until you review and save it.
const relations="wife|husband|partner|girlfriend|boyfriend|sister|brother|mum|mom|mother|dad|father|son|daughter|boss|manager|friend|colleague|doctor|dentist|landlord|neighbour|neighbor|coach|cousin|aunt|uncle|grandma|grandpa|grandmother|grandfather";
export function memoryProposal(raw) {
  if(typeof raw!=="string" || raw.length<8 || raw.length>200 || /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(raw) || raw.includes("?"))return null;
  const text=raw.trim().replace(/’/g,"'").replace(/\s+/g," ").replace(/[.!]+$/,"");
  if(/^(?:remember|save|forget|don't|do not|please|can you|could you|would you|will you|hive)\b/i.test(text))return null;
  // (only the person's own lasting facts; "I need to…" and "I think…" are not)
  if(/^my (?:favou?rite [\p{L} ]{2,30}|preferred [\p{L} ]{2,30}) (?:is|are) .{2,80}$/iu.test(text) ||
    /^i(?: (?:always|never|usually|prefer|like|love|hate|dislike|can't stand|don't (?:like|eat|drink)|am (?:allergic|vegetarian|vegan|lactose|gluten))|'m (?:allergic|vegetarian|vegan|lactose|gluten))\b.{2,120}$/iu.test(text))
    return {category:"preference",fact:text};
  if(new RegExp("^[Mm]y (?:"+relations+")(?:'s name)? (?:is|is called|'s called|'s) [\\p{Lu}][\\p{L}'-]+(?: [\\p{Lu}][\\p{L}'-]+)?(?: .{0,60})?$","u").test(text))
    return {category:"relationship",fact:text};
  if(/^i(?: have)? (?:promised|agreed|committed) (?:to )?.{4,120}$/iu.test(text))return {category:"commitment",fact:text};
  if(/^(?:i|we)(?:'ve| have)? decided (?:to|on|that) .{4,120}$/iu.test(text))return {category:"decision",fact:text};
  return null;
}
