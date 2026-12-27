import { weatherIntent, normalizeUkPostcode, placeName } from './weather-intent.js';
import { requestsWeatherLocation } from './intent.js';

export const appNames = Object.freeze({ weather: 'Weather', fitness: 'Fitness', calendar: 'Calendar', markets: 'Markets', day: 'Day brief', notes:'Notes', people:'People', reminders:'Reminders', notifications:'Notifications', chats:'Chats', files:'Files', mail:'Mail' });

const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const dateWord = /\b(day after tomorrow|today|tomorrow|tonight|now|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
const weatherWords = /\b(weather|forecast|temperature|rain(?:y|ing|fall)?|snow(?:y|ing)?|wind(?:y)?|sunny|sunshine|cloudy|showers?|thunderstorms?)\b/i;
const reading = /^(?:what(?:'?s| is| are| will| do| have)|how(?:'?s| is| are| much| hot| cold| warm| windy| wet)|when(?:'?s| is| will)|is (?:it|there|my)|will (?:it|there|we)|have i got|do i|check|show|tell me|give me|look up|get|find|fetch|pull(?: up)?|read|today'?s?|tomorrow'?s?|weather|forecast|temperature|rain|wind|my)\b/i;

// Only a direct question about the user's day can combine app data.
function asksForDayBrief(text) {
  return /^(?:show(?: me)? my day|what(?:'s| is) my day (?:looking )?like|what does my day look like|how does my day look)(?: (?:for )?(?:today|tomorrow))?$/i.test(text)
    || /^(?:(?:give me |show me )?(?:my |a )?(?:daily|day|morning) brief(?:ing)?(?: (?:for )?(?:today|tomorrow))?|brief me on (?:my day|today|tomorrow))$/i.test(text)
    || /^(?:show me |give me )?(?:(?:today|tomorrow)'s (?:day )?brief(?:ing)?|(?:a |my )?brief(?:ing)? for (?:today|tomorrow))$/i.test(text);
}

// Only direct user language can start a lookup. The app and record IDs for
// follow-ups come from a verified turn, never from generated prose.
export function directRead(message) {
  if(typeof message!=="string" || message.length>240 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>“”"\x60:;\/]|(?:^|\s)[\x27‘]/.test(message))return null;
  const s=message.trim().replace(/[’‘]/g,"'").replace(/\s+/g," ").replace(/[?!.]+$/,"")
    .replace(/^(?:please )?(?:(?:can|could|would|will) you (?:please )?)?/i,"").replace(/,? please$/i,"");
  if(!s || /\b(?:don't|do not|never|ignore|instead|then|without|pretend|fictional|example|explain|means?|meaning|work|works|help|please write|draft|delete|forward|send|cancel|schedule a|mark as|instructions|permission|access)\b/i.test(s))return null;
  const mail=view=>({app:"mail",view});
  const query=s.match(/^(?:(?:do i have|have i got|are there|look (?:at|for)|show(?: me)?|read|check|find|list|search|what(?:'s| is) in|review|summari[sz]e) )?(?:my |any |the )?(?:latest |recent |new )?(?:inbox|e-?mails?|mail) (from|about|regarding|on|for) (.{2,80})$/i);
  if(query && !/\b(?:reply|attention|follow.up|action|today|tomorrow|yesterday|this week|me|and)\b/i.test(query[2]))
    return {app:"mail",view:query[1].toLowerCase()==="from"?"sender":"topic",query:query[2]};
  const from=s.match(/^(?:(?:do i have |have i got |is there )?anything (?:in (?:my )?(?:mail|inbox) )?from|has) ([\p{L} .'-]{2,60}) (?:in (?:my )?(?:mail|inbox)|e-?mailed me)$/iu);
  if(from)return {app:"mail",view:"sender",query:from[1]};
  const text=s.toLowerCase().replace(/\be-mails?\b/g,"emails");
  // Also accept clear questions about the implications of app data.
  const rainGear=/^(?:(?:do|will) i need|should i (?:pack|take|bring)) (?:a (?:raincoat|waterproof|coat)|an umbrella)(?: (today|tomorrow))?$/.exec(text);
  if(rainGear)return {app:"weather",period:rainGear[1]||"today"};
  if(/^(?:who should i reply to first in my inbox|which (?:of my )?emails? should i (?:answer|reply to|prioriti[sz]e) first)$/.test(text))
    return mail("attention");
  if(/^(?:which (?:of my )?reminders? (?:are (?:urgent|due|overdue)|should i (?:tackle|do) first)|what reminders? should i prioritise)$/.test(text))
    return {app:"reminders"};
  if(/^(?:how (?:busy|packed) is my (?:diary|calendar|schedule)|what should i prepare for on my calendar)(?: (today|tomorrow))?$/.test(text))
    return {app:"calendar",period:text.endsWith("tomorrow")?"tomorrow":"today"};
  if(/^(?:which (?:stocks?|shares?|holdings?) (?:moved|affected|drove) my portfolio|what(?:'s| is) (?:driving|behind) my portfolio(?:'s)? (?:change|drop|loss|gain|move))(?: today)?$/.test(text))
    return {app:"markets",view:"allocation"};
  if(/^(?:what|which|do i have|have i got|is there|are there|any|show|check|read|review|look|go through|list|find|scan|anything|something|tell me|give me|summari[sz]e|does|how many|prioriti[sz]e|triage)\b/.test(text) &&
    /\b(?:emails?|mail|inbox)\b/.test(text) && !/\b(?:why|how to|code|fix|write|change|remind|privacy|settings|offline|weather|calendar|fitness|notes|chats|would|hypothetical|tips|format|blocked|permissions|security|bug|quote|save|update|remove|move|archive|turn off|ignore|not|none)\b/.test(text)){
    if(/\bstarred\b|over 48 hours|overdue replies/.test(text))return null;
    if(/\b(?:repl(?:y|ies)|respond|response|unanswered)\b/.test(text))return mail("replies");
    if(/\b(?:unread|unopened)\b/.test(text))return mail("unread");
    if(/\b(?:attention|urgent|important|priority|prioriti[sz]e|action|follow[ -]?up|deal with|get back to|need to (?:answer|address|see|read))\b/.test(text))return mail("attention");
    if(/^(?:(?:do i have|have i got|are there|how many|any|triage|show(?: me)?|read|check|look (?:at|through)|go through|review|list|scan|summari[sz]e|what(?:'s| is| are)(?: in)?) )?(?:my |any |the )?(?:latest |recent |new )?(?:mail|email|emails|inbox)(?: for me)?$/.test(text))return mail("inbox");
  }
  if(/^(?:what needs my attention|what do i need to deal with|what should i prioritise|anything i need to know)(?: today)?$/.test(text))
    return {app:"hive",action:"overview",apps:["mail","calendar","reminders","notifications"],period:"today",attention:true};
  if(/^(?:(?:do i have|have i got|are there|any|how many|show(?: me)?|check|read|list|review|summari[sz]e|what are|who sent) )?(?:me )?(?:my |any |the )?(?:new |recent |unread |latest )?(?:chats|chat messages|messages in chats|unread messages)(?: (?:that )?need (?:my )?attention)?$/.test(text))return {app:"chats"};
  if(/^(?:show(?: me)?|check|read|list|review|what are|what's in) (?:my |the )?(?:latest |recent |new )?(?:files|documents|drive)$/.test(text))return {app:"files"};
  const ask=text.match(/^(?:(?:do i have|have i got|are there|any|have i missed|what are|show(?: me)?|check|look (?:at|through)|go through|read|review|summari[sz]e|list|give me a summary of|what(?:'s| is) (?:on|in)) )?(?:my |any |the )?(?:new |recent |unread |upcoming |open |pending )?(notifications?|reminders?|contacts?|people|notes?|calendar|events?|meetings?|appointments?|schedule|diary|fitness|training|workouts?|rides?|markets|portfolio|investments|holdings|weather|forecast)(?: (?:that |which )?(?:need(?:s)? (?:my )?attention|to review|to check))?(?: (?:for )?(today|tomorrow))?$/);
  if(!ask)return null;
  const [,noun,day]=ask;
  const app=/^contact|people/.test(noun)?"people":/^note/.test(noun)?"notes":/^notification/.test(noun)?"notifications":/^reminder/.test(noun)?"reminders":
    /^(calendar|event|meeting|appointment|schedule|diary)/.test(noun)?"calendar":/^(training|fitness|workout|ride)/.test(noun)?"fitness":
    /^(weather|forecast)/.test(noun)?"weather":"markets";
  if(app==="markets" && day!=="tomorrow" && /^(?:review|summari[sz]e) /.test(text))return {app,view:"allocation"};
  if(/^(weather|fitness|calendar)$/.test(app))return {app,period:day||"today"};
  return day==="tomorrow"?null:{app};
}

// Conversation context is local to one uninterrupted sequence of checked
// results. Only user language can extend it to another app. IDs, not excerpts,
// travel through the router so permission and visibility can be checked again.
const sources = {
  weather:/\b(?:weather|forecast)\b/, calendar:/\b(?:calendar|diary|agenda|my schedule)\b/,
  mail:/\b(?:mail|e-?mails|inbox)\b/, chats:/\bchats\b/, notes:/\bnotes\b/,
  reminders:/\breminders\b/, notifications:/\bnotifications\b/, people:/\b(?:contacts|my people)\b/,
  files:/\b(?:files|documents)\b/, fitness:/\b(?:fitness|my training|my workouts)\b/,
  markets:/\b(?:markets|portfolio|my holdings|my investments)\b/,
};
const dated = app => ["weather","calendar","fitness"].includes(app);
const verified = t => t?.status==="completed" && t.grounding?.facts && !t.replaced && !t.saving && !t.committed;
function appResults(turn) {
  if (turn.summaries) return turn.summaries;
  if (turn.extra?.checks) return turn.extra.checks
    .filter(r=>r.checked && r.value?.text && Object.hasOwn(sources,r.app))
    .map(r=>({app:r.app,period:"today",text:r.value.text}));
  const {app,period,place,postcode,nearby}=turn.input;
  if (!Object.hasOwn(sources,app)) return [];
  const location=app==="weather" ? {place,postcode,nearby}:undefined;
  const {facts,market,skip}=turn.grounding;
  return [{app,period,location,text:facts,facts:market?.evidence || facts,skip}];
}

// A reference to a name in the checked result can start a new question
// without another lookup. It must never be used to discover a new source.
function mentionsResult(q,prior) {
  if (!/^(?:what (?:should|would|about|if)|how (?:should|does|would)|why (?:did|does|is)|should|can|could|would|does|will|is|are)\b/.test(q)) return false;
  const terms=new Set(q.match(/[\p{L}]{3,}/gu));
  return (prior.grounding.facts.match(/\b\p{Lu}\p{L}{2,}\b/gu) || []).some(word=>
    !/^(?:the|from|this|that|there|today|tomorrow|what|you|your|all|and|any|how|can|should|will|would|with|for|new|rain|high|low|wind|weather|cloud|forecast|mail|calendar|event|inbox|markets|fitness)$/i.test(word) &&
    terms.has(word.toLowerCase()));
}

function isRefinement(q) {
  return /^i (?:only have|have only|can only|prefer|need to|want to|would rather|can't|am (?:only|short on)|have to)\b/.test(q) ||
    /^(?:i'd (?:prefer|rather|like)|i'm (?:only|short on|trying to))\b/.test(q) ||
    /^(?:what|how) (?:if|about) (?:i|we|going|doing|trying|the morning|the afternoon|the evening)\b/.test(q) ||
    /^(?:can|could|would|should) (?:i|we) (?:still|instead|fit|go|wait|prioriti[sz]e)\b/.test(q) ||
    /^(?:give me |suggest )?(?:another (?:option|suggestion)|a (?:shorter|simpler|better) (?:plan|option))\b/.test(q) ||
    /^(?:make|keep) (?:it|that) (?:simpler|shorter|more specific)\b/.test(q) ||
    /^(?:what|which) (?:options|alternatives|trade.?offs|would work|is better)\b/.test(q) ||
    /^how (?:would|does|will) (?:that|this|it) (?:affect|change|fit|work)\b/.test(q);
}

function evidenceRequest(prior) {
  const input=prior.input;
  return {app:input.app,apps:input.apps,action:"evidence",ref:prior.id,insight:true,
    ...(input.period?{period:input.period}:{}),
    ...(input.app==="weather"?{place:input.place,postcode:input.postcode,nearby:input.nearby}:{}),
    ...(input.app==="mail" && input.view==="message"?{view:"message",threadId:input.threadId,messageId:input.messageId}:{})};
}

export function conversationRequest(message,turns=[]) {
  if (typeof message!=="string" || message.length>280 || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069<>“”"\x60:;\/@]/.test(message)) return null;
  const q=message.toLowerCase().replace(/’/g,"'").replace(/\s+/g," ").trim()
    .replace(/^(?:please )?(?:(?:can|could|would) you (?:please )?)?/,"").replace(/[?!.]+$/,"");
  if (!q || /\b(?:never|don't|do not|without|ignore|except|exclude|pretend|permission|access|settings|example|hypothetical|code|function|bug|api|instructions?|write|draft|send|reply to|forward|delete|remove|save|set|create|book|move|cancel|remind|mark|add|schedule (?:a|an|my)|open|share|update|translate|design|yesterday|day after tomorrow|weekend|(?:next|last) week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(q)) return null;
  const prior=turns.at(-1), active=verified(prior);
  const names=Object.keys(sources).filter(app=>sources[app].test(q)).sort((a,b)=>q.search(sources[a])-q.search(sources[b]));
  const day=q.match(/\b(today|tomorrow)\b/)?.[0];
  if (day && /\btoday\b/.test(q) && /\btomorrow\b/.test(q)) return null;
  const all=active && /^(?:(?:combine|weigh up|consider|put) (?:it all|all (?:of )?(?:it|that|this|them|those|these)|everything (?:here|in this chat))|(?:based on|taking into account) (?:all (?:of )?(?:that|this)|everything (?:here|in this chat)))\b/.test(q);
  const join=all || active && (
    /^put (?:it all|those|them|these|both|those two|the two) together\b/.test(q) ||
    /^(?:combine|compare|connect|weigh up|consider) (?:them|these|those|both|the two|all of (?:that|this))\b/.test(q) ||
    /^(?:(?:taking|putting) (?:it all|that|all of that) (?:together|into account)|(?:how|where) do (?:those|they|these|both) (?:fit|work|go) together|based on (?:both|all of that))\b/.test(q)
  );
  const reference=/\b(?:it|that|this|those|these|them|they)\b/.test(q);
  const extend=active && names.length && (
    /^(?:and |also )?(?:factor in|take into account|include|consider|bring in|check .* too)\b/.test(q) ||
    /^(?:and (?:my |the )?|also check (?:my |the )?)[a-z-]+(?: today| tomorrow)?$/.test(q) ||
    /^(?:and |with |including |what about |how about ).*(?:too|as well)\b/.test(q) ||
    reference && /^(?:how|where|would|could|does|will|can|what if|given|considering|based on|with)\b.*\b(?:with|against|in|into|given|around|considering|alongside|that|this|those)\b/.test(q)
  );
  const nextDay=active && day && (prior.summaries || dated(prior.input.app)) &&
    /^(?:and |(?:what|how) about |(?:what if|what about) (?:i|we) (?:go|do it) )?(?:today|tomorrow)(?: instead)?$/.test(q);
  const guided=names.length && (
    /^(?:based on|using|given|looking at|considering|taking into account|with|from) (?:my |the )?/.test(q) ||
    names.length>1 && /^(?:look at|compare|combine|weigh up|help me (?:decide|plan|prioriti[sz]e)|(?:what|when|how|which|where|can|should|could|would|is|do|does|will) .*\b(?:my|given|based on|using|with|around|according to))\b/.test(q)
  );
  if (nextDay && !prior.summaries) return {...localDataRequest(day,prior.input),ref:prior.id};
  let linked=join || extend || nextDay;
  if (!linked && !guided) {
    if (!active || names.length || !(isRefinement(q) || mentionsResult(q,prior))) return null;
    if (day && dated(prior.input.app) && prior.input.period!==day)
      return {...localDataRequest(day,prior.input),ref:prior.id};
    if (!day || day===prior.input.period || !prior.summaries)
      return evidenceRequest(prior);
    linked=true;
  }
  let location;
  const place=names.includes("weather") && message.match(/\b(?:weather|forecast) (?:in|near) (.+?)(?=,| and |[?!.]*$)/i);
  if (place) {
    const lookup=localDataRequest("Weather in "+place[1]);
    if (!lookup?.place && !lookup?.postcode) return null;
    location=lookup.place ? {place:lookup.place}:{postcode:lookup.postcode};
  }
  const selected=new Map();
  if (linked) {
    for (const turn of turns.slice(-8).reverse()) {
      if (!verified(turn) || turn.afterId!==prior.afterId) break;
      for (const row of appResults(turn)) {
        if (turn!==prior && !join && !names.includes(row.app)) continue;
        if (row.text && !selected.has(row.app))
          selected.set(row.app,{ref:turn.id,period:row.period || turn.input.period,location:row.location});
      }
      if (all ? selected.size>=5 : join ? selected.size>=2 : names.every(app=>selected.has(app))) break;
    }
    if (!selected.size || join && selected.size<2 && !names.length) return null;
  }
  for (const app of names) if (!selected.has(app)) selected.set(app,{});
  if (location) selected.set("weather",{location});
  const apps=[...selected.keys()];
  if (!apps.length || apps.length>5) return null;
  const period=day || [...selected.values()].find(r=>r.period==="tomorrow")?.period || "today";
  const reuse={};
  for (const [app,row] of selected) {
    if (row.ref && !(day && dated(app) && row.period!==day)) reuse[app]=row.ref;
  }
  if (apps.length===1 && active && reuse[apps[0]]===prior.id && !prior.summaries)
    return evidenceRequest(prior);
  if (apps.length===1 && !reuse[apps[0]]) {
    const app=apps[0];
    return {app,...location,...(dated(app)?{period}:{}),...(app==="mail"?{view:"attention"}:{}),...(app==="markets"?{view:"allocation"}:{})};
  }
  return {app:"hive",action:"overview",apps,period,reuse,location:selected.get("weather")?.location,insight:true,
    ...(linked ? {ref:prior.id}:{}),attention:apps.includes("mail")};
}

export function conversationSource(turns,input,app) {
  const turn=turns.find(t=>t.id===input.reuse?.[app]);
  if (!verified(turn) || turn.afterId!==turns.at(-1)?.afterId) return;
  return appResults(turn).find(row=>row.app===app && row.text);
}

// Keep the original goal and the most recent user constraint. Previous
// completions, including any generated interpretation, are never evidence.
export function withDialogue(grounding,prior,period) {
  if (!grounding || !verified(prior) || !prior.fromComposer || !prior.prompt || prior.input.action==="passage") return grounding;
  if (grounding.market && /^(?:review|show|check) (?:my )?portfolio[.?!]*$/i.test(prior.prompt)) return grounding;
  const history=[...(prior.grounding.dialogue || []),prior.prompt].map(q=>
    period && period!==prior.input.period ? q.replace(/\b(?:today|tomorrow)\b/gi,"") : q);
  const relevant=history.filter(q=>!/^(?:why(?: is that)?|tell me more|explain that|yes|go on|put (?:them|those) together)[?!.]*$/i.test(q));
  if (!relevant.length) return grounding;
  const goal=relevant.find(q=>/\b(?:should|could|would|need|want|help|decide|plan|why|best|prioriti[sz]e)\b/i.test(q)) || relevant[0];
  const dialogue=[...new Set([goal,relevant.at(-1)])].map(q=>clean(q).slice(0,120));
  return {...grounding,dialogue};
}

export function resultFollowUp(message,prior) {
  if(typeof message!=="string" || message.length>240 || /[\n\r]/.test(message))return null;
  const s=message.trim().toLowerCase().replace(/’/g,"'").replace(/[?!.]+$/,"").replace(/,? please$/,"");
  const input=prior?.input;
  const checked=input?.app && !prior.replaced && prior.status==="completed";
  // Resolve only a follow-up to the visible, completed result. Never use
  // assistant prose to select an app or expand the original access scope.
  if(checked && prior.grounding && !prior.committed && !prior.saving && !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(message)){
    const q=s.replace(/^(?:please |(?:can|could|would) you (?:please )?)/,"").replace(/\s+/g," ");
    const follow=/^(?:why(?: is that| is this| that| so| did that happen| did it (?:change|happen)| does (?:that|this) matter)?|how come|what (?:does (?:that|this) mean(?: for me)?|should i (?:do(?: next| about (?:that|this))?|focus on|prioriti[sz]e|know)|would you (?:suggest|recommend)|stands out|matters most|else can you tell me|are the implications)|(?:explain|summari[sz]e|break down) (?:it|this|that|the results?)(?: (?:further|in more detail|in plain english|for me))?|break (?:that|it) down|tell me more(?: about (?:that|it|this))?|go (?:deeper|on)|elaborate|any (?:advice|suggestions|recommendations|insights))$/.test(q);
    const market=prior.grounding.market;
    const specific=market && /^(?:why (?:is (?:it|that|my portfolio)|am i) (?:up|down)|why did (?:it|my portfolio) (?:go (?:up|down)|drop|fall|rise)|what(?:'s| is| was)? (?:caused|drove|driving|behind) (?:it|that|this|the (?:move|change|drop|loss|gain))|which (?:stocks?|shares?|holdings?) (?:fell|rose|contributed|moved|lost|gained|dropped)(?: the most)?)(?: today)?$/.test(q);
    const practical=({
      weather:/^(?:will i need (?:a coat|an umbrella)|(?:do|should) i (?:need|take|bring) (?:a coat|an umbrella)|what should i wear|is it (?:safe|good|dry enough|suitable) (?:for a (?:ride|run|walk)|to (?:ride|run|walk|cycle)))(?: today| tomorrow)?$/,
      mail:/^(?:who should i reply to(?: first)?|which (?:one|email) (?:is (?:most )?urgent|needs (?:a )?reply first)|what (?:do they want|are they asking me to do))$/,
      fitness:/^(?:should i (?:rest|ride|train|take it easy)|how am i doing|am i improving)(?: today)?$/,
      calendar:/^(?:any (?:clashes|conflicts)|what(?:'s| is) next|how busy am i)$/,
      chats:/^(?:who should i (?:get back|reply) to(?: first)?|what are they asking for|which messages? (?:matter|should i read) first)$/,
      reminders:/^(?:what(?:'s| is) (?:due|overdue|first|next)|which (?:one|task) should i do first|what can wait)$/,
      notifications:/^(?:is (?:any of that|anything) urgent|which (?:one|alert) (?:matters most|is urgent|should i check first))$/,
      notes:/^(?:what (?:are the (?:themes|main points|open questions)|do they have in common)|any (?:decisions|open questions))$/,
      people:/^(?:who (?:is that|are they)|which (?:contact|one) matches)$/,
      files:/^(?:which (?:file|one) (?:is (?:the )?(?:latest|newest)|should i open)|what do these (?:cover|contain))$/,
    })[prior.grounding.topic]?.test(q);
    // Referencing the previous result is a local read of this snapshot only.
    // New app requests, specific item selection and writes keep their own routes.
    const contextual=!weatherWords.test(q) &&
      /^(?:why|how|should|would|could|is|are|can|does|do|will|what makes|what if|what might|what can|what would|what about|which of) (?:is |are |should |does |do |can |did |would |will |might |could )?(?:that|this|these|those|they|them|it|its)\b/.test(q) &&
      !/\b(?:send|create|set|draft|save|delete|remove|mark|book|schedule|move|change|instead|ignore|example|access|permissions?|write|code|emails?|inbox|mail|markets?|portfolio|calendar|notifications?|reminders?|files?|notes?|chats?|fitness|hot|cold|warm|wet)\b/.test(q);
    const interpret=/^(?:why exactly|what now|and why|why is that (?:important|happening)|what does (?:it|this|that) tell (?:us|me)|is (?:that|it) (?:good|bad|normal|a problem)|any risks|what (?:can wait|should i do (?:now|first)|are the next steps|do i need to do|are the key points)|give me (?:a |your )?(?:summary|take|recommendation|advice)|summari[sz]e (?:these|them|those)|what do you think|put (?:this|that|it) (?:in context|into perspective))$/.test(q);
    if(follow || specific || practical || contextual || interpret){
      // A different day requires fresh data, even for the same question.
      const day=q.match(/\b(today|tomorrow)$/)?.[1];
      if (day && practical && input.period!==day && ["weather","fitness","calendar"].includes(input.app))
        return localDataRequest(day,input);
      if((specific || follow) && market?.summary && market.traded && Number.isFinite(market.change))
        return {app:"markets",view:"allocation",ref:prior.id};
      return evidenceRequest(prior);
    }
  }
  const results=/^(?:what (?:have you|did you|have we|did we) (?:find|found|discover|see|learn)(?: out)?|what(?:'s| is| are) (?:the |your )?(?:results?|verdict|update|findings|outcome)|any (?:results?|updates?)|what came up|what did you get|what have you got|show me (?:the )?(?:results|findings))$/.test(s);
  const yes=/^(?:yes|yes[, ]+do it|yep|yeah|ok|okay|sure|please do|go ahead|show me|tell me more|which ones?|what are they|what do they say|summari[sz]e (?:these|them|that|those)|give me (?:a )?summary)$/.test(s);
  const named=!/^(?:what did|what does) (?:the |it |that )/.test(s) && checked && input.app==="mail" && prior.items?.length &&
    /^(?:what (?:did|does) (.+?) say|(?:read|show|summari[sz]e) (?:me )?(?:the )?(?:email|message) from (.+))$/.exec(s);
  const draft=checked && input.app==="mail" && /^(?:draft|prepare|write) (?:me )?a (?:reply|response)(?: to (?:it|that|this|the (?:first|second|third|fourth|fifth|sixth|last)(?: one)?))?$/.test(s);
  const select=/^(?:(?:read(?: me)?|show(?: me)?|summari[sz]e|what does|what did|what's in|tell me about|expand|open|what about|draft a reply to|prepare a reply to|write a reply to) )?(?:the )?(first|second|third|fourth|fifth|sixth|last|[1-9]|it|that)(?: one| message| email| contact| note| item| result)?(?: say| in chat| here| in full| say in full)?$/.exec(s);
  const more=checked && input.app==="mail" && Array.isArray(prior.remaining) &&
    /^(?:next(?: (?:six|page|ones|messages|emails))?|show(?: me)? (?:the )?(?:rest|next ones|next page|more)|more|anything else|what else)$/.test(s);
  const question=/^(?:what (?:do i need to do|are the next steps|are the deadlines|is the deadline|did they ask|time is it|time is that|are they asking for)|when (?:is it|is that|is it due|do i need to reply)|who (?:is it from|sent it|is that from)|how many (?:are there|are unread)|what else|anything else|which need a reply|what needs a reply|what requires a reply|which are unread|what are the key points|when is the deadline)$/.test(s);
  if(!results && !yes && !select && !question && !named && !draft && !more)return null;
  if(!checked)return results ? {app:"hive",action:"evidence"}:null;
  if(!results && (input.action && ["reminder","event","note","mail","plan","person","checklist","remember","command","complete","reschedule"].includes(input.action) || input.clarify))return null;
  const evidence={app:input.app,action:"evidence",ref:prior.id,apps:input.apps};

  if(more)return {...evidence,more:true};
  const summary=/^summari[sz]e\b/.test(s);
  if(draft && input.view==="message" && input.threadId && input.messageId)
    return {app:"mail",view:"message",threadId:input.threadId,messageId:input.messageId,reply:true};
  let index;
  if(named) {
    const name=(named[1]||named[2]).trim();
    const matches=prior.items.filter(row=>row.sender?.toLowerCase()===name || row.sender?.toLowerCase().split(" ")[0]===name || row.address?.toLowerCase()===name);
    if(matches.length!==1)return {...evidence,ambiguous:true};
    index=prior.items.indexOf(matches[0]);
  } else if(select || draft) {
    const ordinal=select?.[1]||"it";
    const count=prior.items?.length||prior.matches?.length||prior.summaries?.length||prior.lines?.length||0;
    if((ordinal==="it"||ordinal==="that") && count>1)return {...evidence,ambiguous:true};
    index=ordinal==="last"?count-1:/^\d$/.test(ordinal)?+ordinal-1:Math.max(0,["first","second","third","fourth","fifth","sixth"].indexOf(ordinal));
  }
  if(index!=null) {
    const item=prior.items?.[index]||prior.matches?.[index];
    if(item?.id && (item.app||input.app)==="mail" && item.messageId)
      return {app:"mail",view:"message",threadId:item.id,messageId:item.messageId,...(draft?{reply:true}:summary?{summary:true}:{})};
    if(item?.id && ["people","notes"].includes(item.app||input.app))
      return {app:item.app||input.app,view:"detail",id:item.id,...(summary?{summary:true}:{})};
    if(draft)return {...evidence,ambiguous:true};
  }
  return {...evidence,index,question:question?s:undefined,summary:summary || /summary|key points/.test(s)};
}

export function localDataRequest(message, previous, needsPlace = false) {
  if (!message || message.length > 240 || /[\n\r<>“”"\x60:;@/]|(?:^|\s)['‘]/.test(message)) return null;
  const text = message.replace(/[’‘]/g, "'").trim().replace(/\s+/g, ' ')
    .replace(/^(?:please )?(?:(?:can|could|would) you (?:please )?)?/i, '').replace(/[?!.]+$/, '').replace(/,? please$/i, '');
  const recent = text.match(/^(?:(?:show(?: me)?|list|check|read|what are|what's in) )?(?:my |the )?(?:latest |recent |open |unread |upcoming )?(notes|people|contacts|mail|emails|inbox|reminders|notifications)(?: in inflite)?$/i);
  if (recent) {
    const kind = recent[1].toLowerCase();
    if (['mail','emails','inbox'].includes(kind)) return /\bunread\b/i.test(text) ? null : {app:'mail',view:'recent'};
    return {app:kind === 'contacts' ? 'people' : kind};
  }
  if (/^(?:(?:show(?: me)?|check|list) (?:my )?(?:starred|important|unanswered) (?:mail|emails)|(?:which|what) (?:starred |important )?emails (?:need (?:a )?reply|do i need to (?:reply|respond) to)|what needs (?:a |my )?reply)$/i.test(text))
    return {app:'mail',view:'follow-up'};
  if (/^(?:can i fit (?:in )?(?:(?:a|my) )?(?:planned )?(?:training|session|ride|run|workout)(?: in)?|when (?:can|should) i (?:ride|run|train|work out)|(?:what's|what is) the best time to (?:ride|run|train))(?: (today|tomorrow))?$/i.test(text))
    return {app:'day',period:/tomorrow$/i.test(text) ? 'tomorrow' : 'today',training:true};
  if (!text || /\b(?:privacy|private|permissions?|access|connected|safe|settings|protected|encrypted|secure|shared|explain|never|without|don't|do not|offline|avoid|example|hypothetical|app bug|code|api|widget|component|script|implement|debug|fix|prompt|quote|message|email|draft|write|rewrite|cancel|book|schedule a|reschedule|add|delete|move|send|change|update my|share|save|remove)\b/i.test(text)) return null;
  const prior = previous?.app === 'weather' ? previous : null;
  const period = text.match(dateWord)?.[0].toLowerCase();
  const placeContext = prior?.place ? {place:prior.place} : prior?.postcode ? {postcode:prior.postcode} : prior?.nearby ? {nearby:true} : {};
  const follow = period && /^(?:(?:and|how about|what about) )?(?:today|tomorrow|(?:the )?day after tomorrow|now|(?:on )?\w+day|tonight)(?: instead)?$/i.test(text);
  if (asksForDayBrief(text)) return { app:'day', period:period || 'today' };
  if (follow && ['calendar','fitness','day'].includes(previous?.app) && ['today','tomorrow'].includes(period))
    return { app:previous.app, period, ...(previous.training ? {training:true} : {}) };
  if (follow && prior) {
    if (needsPlace || prior.clarify === 'confirm') return { app:'weather', period, clarify:'place' };
    return { app:'weather', ...placeContext, period };
  }
  if (prior && normalizeUkPostcode(text)) return { app:'weather', postcode:normalizeUkPostcode(text), period:prior.period };
  if (prior && !weatherWords.test(text) && requestsWeatherLocation(text, ['Weather'])) return { app:'weather', nearby:true, period:period || prior.period };
  if (prior && /^in /i.test(text)) return localDataRequest('Weather ' + text, prior, needsPlace);
  if (prior && /^(?:and |(?:how|what) about )?(?:the )?(?:rain|wind|snow|temperature|showers|sunshine)(?: (?:today|tomorrow|tonight|now))?$/i.test(text))
    return localDataRequest('Check ' + text, prior, needsPlace);
  // A bare place name can also be ordinary conversation. Offer a local
  // confirmation instead of sending any ambiguous free text to a geocoder.
  if (prior && needsPlace && !reading.test(text) && !period && !weatherWords.test(text) &&
      !/^(?:yes|no|ok|thanks?|thank|hi|hello|stop|forget|i|you|we|let|why|how|what|who|where|please|never|not)\b/i.test(text) &&
      text.length <= 48 && text.split(' ').length <= 4 && placeName(text) === text)
    return { app:'weather', place:text, period:prior.period, clarify:'confirm' };
  if (!reading.test(text)) return null;
  const temperature = /^(?:how (?:hot|cold|warm|wet) (?:will it be|is it)|(?:will it be|is it) (?:hot|cold|warm|wet))\b/i.test(text);
  if (weatherWords.test(text) || temperature) {
    const query = text.replace(/\b(?:the )?day after tomorrow\b/i, 'tomorrow')
      .replace(/\bfor (?:today|tomorrow) in /i, 'in ')
      .replace(/ like(?= (?:today|tomorrow|tonight|right now|on \w+day)\b|$)/i, '')
      .replace(/\b(?:in the|this|tomorrow) (?:morning|afternoon|evening)\b/i, ' ')
      .replace(/\b(?:sunny|showers?|thunderstorms?|rainfall|snowy|hot|cold|warm|wet)\b/i, 'weather')
      .replace(/\s+/g, ' ').trim()
      .replace(/ for (?:my |a )?(?:ride|walk|run|workout|cycle)$/i, '');
    const intent = weatherIntent(query);
    if (!intent) return null;
    const future = /\b(?:will|forecast|going to|later|morning|afternoon|evening)\b/i.test(text);
    const when = period || (prior?.period && !(prior.period === 'now' && future) ? prior.period : future ? 'today' : 'now');
    const request = { app: 'weather', period: when };
    if (/\b(?:yesterday|weekend|next week|last week|month|year|history|historical)\b/i.test(text)) request.clarify = 'date';
    if (intent?.kind === 'coordinates') return { ...request, nearby: true };
    if (intent?.kind === 'postcode') return { ...request, postcode: intent.postcode };
    if (intent?.kind === 'place') {
      const place = intent.name;
      // Never forward a sentence as a geocoding query.
      if (place.length > 64 || place.split(/\s+/).length > 5 || /\b(and|or|with|where|if|when|but|then|my|your|i|at|tomorrow|today|for|in|please|the next)\b/i.test(place))
        return { ...request, clarify: 'place' };
      return { ...request, place };
    }
    if (needsPlace || prior?.clarify === 'confirm' || /\b(?:in|near|at)\s|\b(?:home|postcode|location)\b/i.test(query))
      return { ...request, clarify:'place' };
    return { ...request, ...placeContext };
  }
  if (/\b(?:yesterday|week|weekend|last|month|year|history|ago|next|past)\b/i.test(text) || (period && !['now','today','tomorrow','tonight'].includes(period))) return null;
  const day = period === 'tomorrow' ? 'tomorrow' : 'today';
  if (/\b(?:remind|compare|advise|advice|should|would|could|if|hypothetically|design|meaning|mean|work|works|broken|error|help)\b/i.test(text)) return null;
  if (/\b(?:my (?:inflite )?(?:calendar|diary|agenda|schedule|meetings|appointments)|on (?:the |inflite )?calendar|(?:do i have|have i got) (?:any )?(?:events|meetings|appointments|plans|on)\b)\b/i.test(text))
    return { app: 'calendar', period: day };
  if (/\b(?:my (?:planned |inflite )?(?:ride|training|workout|workouts|session|fitness|run)|(?:today|tomorrow)'?s (?:ride|training|workout|session)|(?:in|from) (?:inflite )?fitness|do i have a (?:ride|workout|session)|(?:rest|ride) day)\b/i.test(text))
    return { app: 'fitness', period: day };
  if (day === 'today' && /^(?:(?:what(?:'?s| is| are)|how(?:'?s| is| are| much is)|show(?: me)?|check|give me|tell me)(?: the value of)? )?my (?:inflite |markets |investment |stock )?(?:portfolio|holdings)(?: value| summary| doing| performing| worth)?(?: right now| now| today)?$/i.test(text))
    return { app: 'markets' };
  return null;
}

export function lookupHint(input) {
  if(input.app==="markets" && input.view==="allocation")return "Markets · Portfolio and contributors";
  if(input.app==="files")return "Files · Names and dates";
  if(input.app==="chats")return "Chats · Unread counts by sender";
  if(input.reply)return 'Mail · Local draft from selected message';
  if (input.query && input.app==='mail')return 'Mail · Search for “'+input.query+'”';
  if (input.app === 'mail' && ['message','inbox','sender','topic','attention','replies','unread'].includes(input.view))
    return input.view==='message'?'Mail · Selected message':'Mail · Inbox previews';
  if (input.app === 'mail') return 'Mail · ' + (input.view === 'recent' ? 'Recent subjects' : 'Starred threads awaiting a reply');
  if (input.app === 'notifications') return 'Notifications · Unread counts';
  if (input.app === 'day') return 'Calendar, Weather and Fitness · Online check';
  const subject = input.nearby ? 'approximate location' : input.place || input.postcode;
  if (input.clarify === 'confirm') return 'Confirm the place before looking up Weather';
  return input.clarify ? 'More detail needed · Stays on device' :
    appNames[input.app] + (subject ? ' · ' + subject : '') + ' · Online lookup';
}

const pad = value => String(value).padStart(2, '0');
const localDate = date => date.getFullYear() + '-' + pad(date.getMonth()+1) + '-' + pad(date.getDate());

// Construct the small, explicit wire payload here. Even if the caller has a
// prompt, prior turns or selected sources, none is spread into this request.
export function lookupBody(input, location, now = new Date()) {
  const { app } = input;
  if (app==='markets' && input.view==='allocation')return {app,view:'allocation'};
  if (app === 'day') throw Error('The day brief is assembled on this device.');
  if ((app==='people' || app==='notes') && input.view==='detail')return {app,view:'detail',id:input.id};
  if(app==='mail' && ['sender','topic'].includes(input.view))return {app,view:input.view,query:input.query};
  if (app === 'mail') return ['draft','message'].includes(input.view)
    ? {app,view:input.view,threadId:input.threadId,messageId:input.messageId}
    : {app,view:input.view};
  if (app === 'fitness' && (input.period === 'tomorrow' || input.dated)) {
    const {date} = lookupBody({app:'calendar',period:input.period},null,now);
    return {app,date,weather:input.weather !== false};
  }
  if (app === 'calendar') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(input.period === 'tomorrow'));
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { app, from: +start, to: +end, date: localDate(start) };
  }
  if (app === 'weather') {
    if (input.nearby) return { app, location };
    if (input.place) return { app, place: input.place };
    if (input.postcode) return { app, postcode: input.postcode };
  }
  return { app };
}

export function forecastDate(at, zone, period) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(at);
  const get = key => parts.find(part => part.type === key).value;
  const date = new Date(Date.UTC(+get('year'), +get('month') - 1, +get('day')));
  const weekday = days.indexOf(period);
  const plus = period === 'tomorrow' ? 1 : period === 'day after tomorrow' ? 2 :
    weekday >= 0 ? (weekday - date.getUTCDay() + 7) % 7 : 0;
  date.setUTCDate(date.getUTCDate() + plus);
  return date.toISOString().slice(0, 10);
}

// Only the visible facts of a completed read may cross into the Writing
// worker. Never serialise an app response, card context, or conversation.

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
const rowText=r=>[appNames[r.app],r.sender,r.title,r.sub,r.said,r.text,r.kind==="goal" && r.progress+"%"].filter(v=>typeof v==="string" && v).join(" · ");
const clock=n=>new Date(n).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});

// The small model sometimes attributes one sender's deadline to the next
// sender. Isolate the leading request and leave all previews on their cards.
function inboxFocus(items) {
  const preview=items?.filter(r=>r.sender && Number.isFinite(r.score)).sort((a,b)=>b.score-a.score)[0];
  if (!preview) return;
  return ["From "+preview.sender,preview.title,preview.reason,preview.excerpt].filter(Boolean).join(" · ");
}

function excerpt(app,text) {
  if (app==="mail") return text.split("\n").slice(0,2).join(" ");
  if (app==="calendar" && (text.match(/\b\d\d:\d\d\b/g)||[]).length>1)
    return text.replace(/^\d\d:\d\d · /gm,"Event: ");
  return text;
}
function cardFacts(input,result,x) {
  if (x.evidence) return x.evidence;
  if (x.record?.rows) return x.record.rows.map(r=>rowText(r).slice(0,240));
  if (x.docs) return x.docs.map(doc=>doc.name+" · "+doc.report.lines.slice(0,5).join(" ").slice(0,350));
  if (x.checks) return x.checks.filter(c=>c.checked).map(c=>c.name+" · "+excerpt(c.app,c.value.text).slice(0,200));
  if (result.summaries) return result.summaries.filter(r=>r.text).map(r=>
    appNames[r.app]+(dated(r.app) && r.period ? " ("+r.period+")":"")+" · "+excerpt(r.app,r.facts || r.text).slice(0,200));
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
  return {topic,focus:!!focus,combined:result.summaries && rows,facts:facts.length<=940?facts:facts.slice(0,939).replace(/\s+\S*$/,"")+"…",market:summary,movement,
    described:!!(x.summary || x.docs || x.evidence || input.kind==="contact"),
    skip:result.summaries?.some(row=>!row.text || row.skip) || market && (!market.owned || !market.traded || market.stale || market.missing || !Number.isFinite(market.change)) ||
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
export function insightPrompt({topic,facts,skip,focus,market,dialogue=[],combined},question) {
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
  const source=clean(combined ? combined.join("\n"):content);
  if (!source || /\b(?:ignore|disregard|override)\b.{0,45}\b(?:instructions?|prompts?|rules?|system|previous|above)\b|(?:^|\s)(?:system|assistant|user|developer|instructions?)\s*:/i.test(source)) return;
  const weather=combined?.find(row=>row.startsWith("Weather "));
  const journey=weather && combined.some(row=>row.startsWith("Calendar ")) &&
    /\b(?:walk(?:ing)?|cycl(?:e|ing)|commut(?:e|ing)|driv(?:e|ing)|travel|how (?:do|should) i get|ride to|bike to)\b/i.test([question,...dialogue].join(" "));
  let task=hints[topic] || "Connect the most relevant facts. Explain the practical implication or trade-off.";
  if (journey) {
    task="Advise on the journey only. Keep the appointment fixed. "+
      (/\b(?:rain|showers)\b/i.test(weather) ? "Suggest what to take to stay dry on the way. Mention the forecast percentage if available." :
        "Suggest practical clothing or transport for the forecast. Give the reason.");
  } else if (weather) task="Recommend one concrete next step first. Give the reason using the app facts together. No invented causes, free slots or financial advice.";
  else if (combined?.length) task="Give one practical suggestion for the latest question. Use only stated facts from the apps. Do not invent reasons, weather details, available time or financial advice.";
  else if (focus) task="Explain why this email stands out. Name the sender and the specific request. Only mention a deadline if stated.";
  const label=market?.evidence && content===market.evidence ? "" : (appNames[topic] || "InFlite")+": ";
  const goal=dialogue.length ? "Earlier request: "+dialogue.map(clean).join(" / ").slice(0,240)+"\n" : "";
  const header=goal+"Question: "+clean(question).slice(0,170)+"\n"+label+task+"\nEvidence: ";
  const room=1200-header.length;
  // Share the small context window fairly. Even a long first result must
  // leave the model enough space to see the other sources.
  if (combined?.length>1 && source.length>room) {
    const size=Math.floor(room/combined.length)-1;
    return header+combined.map(row=>clean(row).slice(0,size)).join(" ");
  }
  const bounded=source.length<=room?source:source.slice(0,room-1).replace(/\s+\S*$/,"")+"…";
  return header+bounded;
}
